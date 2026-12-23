'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/task-horizon/main/10-stores-rules-and-cache.js'), 'utf8');
const start = source.indexOf('    function __tmComputeTaskIndexCheckpointDelay(');
const end = source.indexOf('\n    }', start) + '\n    }'.length;
assert.ok(start >= 0 && end > start, 'task-index checkpoint delay helper must exist');

const context = vm.createContext({});
vm.runInContext(`${source.slice(start, end)}
this.delay = __tmComputeTaskIndexCheckpointDelay;`, context);

assert.equal(context.delay({ now: 1000, firstDirtyAt: 1000, lastCheckpointAt: 0, requestedDelay: 700 }), 5000,
    'the first index checkpoint must wait for the quiet window');
assert.equal(context.delay({ now: 4000, firstDirtyAt: 1000, lastCheckpointAt: 0, requestedDelay: 700 }), 5000,
    'continuous edits must not reset the original dirty timestamp');
assert.equal(context.delay({ now: 19000, firstDirtyAt: 1000, lastCheckpointAt: 0, requestedDelay: 700 }), 2000,
    'the soft deadline must bound indefinite debounce');
assert.equal(context.delay({ now: 22000, firstDirtyAt: 1000, lastCheckpointAt: 0, requestedDelay: 700 }), 120,
    'an expired soft deadline must checkpoint promptly');
assert.equal(context.delay({ now: 31000, firstDirtyAt: 31000, lastCheckpointAt: 30000, requestedDelay: 700 }), 14000,
    'a successful checkpoint must impose a minimum gap');
assert.equal(context.delay({ now: 31000, firstDirtyAt: 31000, lastCheckpointAt: 24000, requestedDelay: 20000 }), 20000,
    'an explicit longer delay may exceed the quiet window but not ignore the deadline');

const { test } = require('node:test');
const clone = (value) => JSON.parse(JSON.stringify(value));
const tick = async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); };
const docA = '20261115000000-a000001';
const docB = '20261115000000-b000001';
const docC = '20261115000000-c000001';
const entry = (id, content = 'new') => ({ id, docUpdated: '20261115000001', updatedAt: 200, taskCount: 1, content });
function extract(name) {
    const start = source.search(new RegExp(`    (?:async )?function ${name}\\(`));
    assert.ok(start >= 0, name);
    return source.slice(start, source.indexOf('\n    }', start) + 6);
}

function harness() {
    const timers = new Map();
    let timerId = 0;
    const revisions = new Map();
    const writes = [];
    const builds = [];
    const rewarm = [];
    const ctx = vm.createContext({
        Date, Map, Set, Promise,
        SettingsStore: { data: { currentGroupId: 'all' } },
        state: { taskTree: [entry(docA), entry(docB)], allDocuments: [], __tmLoadedDocIdsForTasks: [docA, docB] },
        __tmTaskIndexSaveTimer: null, __tmTaskIndexSaveInFlight: false, __tmTaskIndexSaveGeneration: 0, __tmTaskIndexStoreRevision: 0,
        __tmTaskIndexFirstDirtyAt: 0, __tmTaskIndexLastCheckpointAt: 0,
        __tmTaskIndexPendingDocs: new Map(), __tmTaskIndexStoreCache: { docs: {} },
        __tmTaskIndexStoreLoadPromise: null,
        __TM_TASK_INDEX_MAX_DOCS: 1200, __TM_TASK_INDEX_MAX_SINGLE_DOC_BYTES: 100000,
        __TM_TASK_INDEX_VERSION: 8,
        TASK_INDEX_FILE_PATH: 'index.json', disk: { docs: {} }, writeError: false, readHook: null,
        setTimeout(fn) { const id = ++timerId; timers.set(id, fn); return id; },
        clearTimeout(id) { timers.delete(id); },
        __tmIsLikelyBlockId: (id) => /^\d{14}-[a-z0-9]{7}$/.test(id),
        __tmNormalizeTaskSnapshotDocIds: (ids) => [...new Set(ids)],
        __tmNormalizeDocAliasValue: (v) => v || '', __tmNormalizeDocIconValue: (v) => v || '',
        __tmGetHighPriorityInteractionWaitMs: () => 0, __tmGetExternalTaskTxQuietWaitMs: () => 0,
        __tmGetExpectedTaskCountMapFromOptions: (opts) => opts.taskCountMap || new Map(),
        __tmGetExpectedTaskCountFromMap: (map, id) => map.get(id),
        __tmTaskHasLocalPatchWatermark: () => false,
        __tmBuildTaskIndexDocEntry(doc, options) {
            builds.push({ id: doc.id, options });
            return { ...clone(doc), queryLimit: options.queryLimit };
        },
        __tmEstimateJsonByteSize: () => 1, __tmScheduleIdleTask: (fn) => fn(),
        __tmScheduleTaskIndexPrewarmForDocIds: (ids) => rewarm.push(...ids),
        __tmWithTaskIndexWriteLock: (fn) => fn(),
        __tmReadDerivedCacheFile: async () => { ctx.readHook?.(); return clone(ctx.disk); },
        __tmNormalizeTaskIndexStore: (value) => clone(value),
        __tmPruneTaskIndexStoreToLimits: (value) => value,
        __tmWriteJsonFile: async (_path, value) => {
            if (ctx.writeError) return false;
            ctx.disk = clone(value);
            writes.push(clone(value));
            return true;
        },
    });
    ctx.__tmTaskStore = {
        captureRead: (ids) => Object.fromEntries(ids.map((id) => [id, revisions.get(id) || 0])),
        isReadCurrent: (token) => Object.entries(token).every(([id, revision]) => (revisions.get(id) || 0) === revision),
    };
    vm.runInContext([
        '__tmComputeTaskIndexCheckpointDelay', '__tmTaskIndexEntryIsNewerOrEqual',
        '__tmRememberTaskIndexEntriesForCheckpoint', '__tmCaptureTaskIndexFallback', '__tmSchedulePersistTaskIndex',
        '__tmMergeTaskIndexEntries', '__tmPublishTaskIndexStore', '__tmPublishVerifiedTaskIndexRepairs',
        '__tmPersistTaskIndexEntries', '__tmInvalidateTaskIndexStoreCache',
    ].map(extract).join('\n'), ctx);
    return {
        ctx, timers, writes, builds, rewarm,
        change(id) { revisions.set(id, (revisions.get(id) || 0) + 1); },
        async flush() {
            const callbacks = [...timers.values()];
            timers.clear();
            callbacks.forEach((fn) => fn());
            await tick();
        },
    };
}

test('prewarm and projection requests share one checkpoint without losing documents or options', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA], queryLimit: 500, taskCountMap: new Map([[docA, 1]]) });
    await h.ctx.__tmMergeTaskIndexEntries([entry(docC)]);
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docB], queryLimit: 20000 });
    assert.equal(h.builds.length, 0, 'scheduling stays outside document serialization');
    assert.deepEqual(h.ctx.__tmTaskIndexStoreCache.docs, {}, 'pending entries are not published as confirmed cache');
    h.ctx.state.taskTree[0].content = 'latest at checkpoint';
    await h.flush();
    assert.equal(h.writes.length, 1);
    assert.deepEqual(Object.keys(h.ctx.disk.docs).sort(), [docA, docB, docC]);
    assert.equal(h.ctx.disk.docs[docA].content, 'latest at checkpoint');
    assert.equal(h.ctx.disk.docs[docA].queryLimit, 500);
    assert.equal(h.ctx.disk.docs[docB].queryLimit, 20000);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
});

test('prewarm cannot replace an already queued rebuild of the same loaded document', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA] });
    const initialTimer = [...h.timers.keys()];
    await h.ctx.__tmMergeTaskIndexEntries([entry(docA, 'old prewarm')]);
    assert.deepEqual([...h.timers.keys()], initialTimer, 'a discarded prewarm must not reset a queued save');
    await h.flush();
    assert.equal(h.ctx.disk.docs[docA].content, 'new');
});

test('prewarm entries retain their source token across the checkpoint delay', async () => {
    const h = harness();
    const token = h.ctx.__tmTaskStore.captureRead([docC]);
    await h.ctx.__tmMergeTaskIndexEntries([entry(docC)], { readToken: token });
    h.change(docC);
    await h.flush();
    assert.equal(h.writes.length, 0);
    assert.deepEqual(h.rewarm, [docC]);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
    assert.equal(await h.ctx.__tmMergeTaskIndexEntries([entry(docC)], { readToken: token }), false,
        'a read invalidated before enqueue must also be rejected');
});

test('the persistence token covers prewarm documents while waiting on file reads', async () => {
    const h = harness();
    await h.ctx.__tmMergeTaskIndexEntries([entry(docC)]);
    h.ctx.readHook = () => h.change(docC);
    await h.flush();
    assert.equal(h.writes.length, 0);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 1);
});

test('switching groups does not save an unloaded document as an empty document', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA] });
    h.ctx.state.taskTree = [entry(docB)];
    h.ctx.state.__tmLoadedDocIdsForTasks = [docB];
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docB] });
    await h.flush();
    assert.deepEqual(Object.keys(h.ctx.disk.docs), [docB]);
});

test('a loaded document with no tasks can still checkpoint its zero-task entry', async () => {
    const h = harness();
    h.ctx.state.taskTree = [];
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA], taskCountMap: new Map([[docA, 0]]) });
    await h.flush();
    assert.equal(h.ctx.disk.docs[docA].tasks.length, 0);
    assert.equal(h.ctx.disk.docs[docA].inTaskTree, undefined);
    assert.equal(h.builds[0].options.inTaskTree, false);
});

test('failed writes retain requests and do not publish unconfirmed values', async () => {
    const h = harness();
    const cache = h.ctx.__tmTaskIndexStoreCache;
    await h.ctx.__tmMergeTaskIndexEntries([entry(docC)]);
    h.ctx.writeError = true;
    await h.flush();
    assert.equal(h.ctx.__tmTaskIndexStoreCache, cache);
    assert.equal(h.ctx.__tmTaskIndexStoreRevision, 0, 'failed writes must not interrupt readers');
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 1);
    h.ctx.writeError = false;
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA] });
    await h.flush();
    assert.deepEqual(Object.keys(h.ctx.disk.docs).sort(), [docA, docC]);
    assert.equal(h.ctx.__tmTaskIndexStoreRevision, 1);
    assert.equal(h.ctx.__tmTaskIndexStoreOrigin, 'save');
});

test('a failed index read preserves pending documents without writing', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA] });
    h.ctx.readHook = () => { throw new Error('private-path/' + docA); };
    await h.flush();
    assert.equal(h.writes.length, 0);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 1);
});

test('a new request while reading is reported separately from a failed write', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA] });
    h.ctx.readHook = () => h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docB] });
    await h.flush();
    assert.equal(h.writes.length, 0);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 2);
});

test('a newer request arriving during a write survives the previous completion', async () => {
    const h = harness();
    let release;
    h.ctx.__tmWriteJsonFile = async () => new Promise((resolve) => { release = resolve; });
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA] });
    await h.flush();
    assert.equal(typeof release, 'function');
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA, docB] });
    release(true);
    await tick();
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 2);
    assert.equal(h.timers.size, 1);
});

test('a verified repair is reusable in memory before the delayed disk checkpoint', () => {
    const h = harness();
    const repaired = { ...entry(docC), inTaskTree: true, taskCount: 1,
        blocks: [{ id: '20261115000000-c000002', root_id: docC, updated: '20261115000002', hash: 'proof', blockSort: '1' }] };
    assert.equal(h.ctx.__tmPublishVerifiedTaskIndexRepairs(new Map([[docC, repaired]])), true);
    assert.equal(h.ctx.__tmTaskIndexStoreCache.docs[docC], repaired);
    assert.equal(h.ctx.__tmTaskIndexStoreRevision, 1);
    assert.equal(h.ctx.__tmTaskIndexStoreOrigin, 'save');
    assert.equal(h.writes.length, 0, 'memory reuse must not wait for or perform the disk write');

    assert.equal(h.ctx.__tmPublishVerifiedTaskIndexRepairs(new Map([[docC, { ...repaired, docUpdated: '20261115000000' }]])), false,
        'a late older repair cannot roll back the verified entry');
    assert.equal(h.ctx.__tmTaskIndexStoreCache.docs[docC], repaired);
});

test('a task change during the file write cannot confirm or clear the older projection', async () => {
    const h = harness();
    const cache = h.ctx.__tmTaskIndexStoreCache;
    h.ctx.__tmWriteJsonFile = async () => { h.change(docA); return true; };
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA] });
    await h.flush();
    assert.equal(h.ctx.__tmTaskIndexStoreCache, cache);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.has(docA), true);
});

test('successful sibling writes do not clear a document rejected by coverage checks', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA], taskCountMap: new Map([[docA, 2]]) });
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docB] });
    await h.flush();
    assert.deepEqual(Object.keys(h.ctx.disk.docs), [docB]);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.has(docA), true);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.has(docB), false);
});

test('cache invalidation discards queued entries and cancels their timer', async () => {
    const h = harness();
    await h.ctx.__tmMergeTaskIndexEntries([entry(docC)]);
    h.ctx.__tmInvalidateTaskIndexStoreCache();
    await h.flush();
    assert.equal(h.writes.length, 0);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
    assert.equal(h.timers.size, 0);
});

function installPrewarm(h, stage = '') {
    const { ctx } = h;
    const schedule = ctx.setTimeout;
    ctx.setTimeout = (fn, delay) => delay <= 80 ? Promise.resolve().then(fn) : schedule(fn);
    Object.assign(ctx, {
        __TM_TASK_INDEX_QUERY_LIMIT: 20000,
        __tmTaskIndexPrewarmState: { running: false, timer: null, pendingDocIds: new Set([docC]) },
        __tmGetPerfTuningOptions: () => ({ taskIndexPrewarm: true }),
        __tmBuildRuntimeCustomFieldLoadPlan: () => ({ bulkFieldIds: [] }),
        __tmNormalizeCustomFieldIdList: (ids) => ids,
        __tmLoadTaskIndexStore: async () => ctx.__tmTaskIndexStoreCache,
        __tmBuildDocUpdatedFingerprintMap: () => new Map(),
        __tmIsUsableTaskIndexDoc: () => false,
        API: { async getTasksByDocuments() {
            if (stage === 'query') h.change(docC);
            if (stage === 'invalidate') ctx.__tmInvalidateTaskIndexStoreCache();
            return { tasks: [{ id: 'task', root_id: docC }] };
        } },
        __tmBuildTaskIndexEntriesFromRows: async () => {
            if (stage === 'build') h.change(docC);
            return [entry(docC)];
        },
    });
    vm.runInContext(extract('__tmRunTaskIndexPrewarm'), ctx);
}

for (const stage of ['query', 'build', 'invalidate']) {
    test(`prewarm invalidated during ${stage} keeps its document pending for a fresh read`, async () => {
        const h = harness();
        installPrewarm(h, stage);
        await h.ctx.__tmRunTaskIndexPrewarm();
        assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
        assert.equal(h.ctx.__tmTaskIndexPrewarmState.pendingDocIds.has(docC), true);
        assert.equal(h.writes.length, 0);
    });
}

test('prewarm passes the query token to the shared checkpoint instead of renewing it', async () => {
    const h = harness();
    installPrewarm(h);
    await h.ctx.__tmRunTaskIndexPrewarm();
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.has(docC), true);
    h.change(docC);
    await h.flush();
    assert.equal(h.writes.length, 0);
    assert.deepEqual(h.rewarm, [docC]);
});

function bulkPrewarm() {
    const h = harness();
    installPrewarm(h);
    const ids = Array.from({ length: 252 }, (_, i) => '20261115000000-' + String(i).padStart(7, '0'));
    const reads = [];
    h.ctx.__tmTaskIndexPrewarmState.pendingDocIds = new Set(ids);
    h.ctx.API.getTaskCountsByDocuments = async docs => ({ map: new Map(docs.map(id => [id, 0])) });
    h.ctx.API.getTasksByDocuments = async docs => {
        reads.push(...docs);
        return { tasks: docs.map(id => ({ root_id: id })) };
    };
    h.ctx.__tmBuildTaskIndexEntriesFromRows = async docs => docs.map(id => entry(id));
    return { ...h, ids, reads };
}

test('252 confirmed empty, unindexed documents need no detail queries or checkpoints', async () => {
    const h = bulkPrewarm();
    await h.ctx.__tmRunTaskIndexPrewarm();
    assert.equal(h.ctx.__tmTaskIndexPrewarmState.pendingDocIds.size, 0);
    assert.deepEqual(h.reads, []);
    assert.equal(h.timers.size, 0);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
});

test('a queued full projection does not force detail reads for confirmed empty documents', async () => {
    const h = bulkPrewarm();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: h.ids, taskCountMap: new Map(h.ids.map(id => [id, 0])) });
    const initialTimer = [...h.timers.keys()];
    await h.ctx.__tmRunTaskIndexPrewarm();
    assert.equal(h.reads.length, 0);
    assert.deepEqual([...h.timers.keys()], initialTimer);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, h.ids.length, 'the projection still owns all pending documents');
});

test('a queued zero cannot hide a new task or an unknown live count during prewarm', async () => {
    const h = bulkPrewarm();
    const [added, unknown] = h.ids;
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: h.ids, taskCountMap: new Map(h.ids.map(id => [id, 0])) });
    const initialTimer = [...h.timers.keys()];
    h.ctx.API.getTaskCountsByDocuments = async docs => {
        const map = new Map(docs.map(id => [id, 0]));
        map.set(added, 1);
        map.delete(unknown);
        return { map };
    };
    await h.ctx.__tmRunTaskIndexPrewarm();
    assert.deepEqual(h.reads, [added, unknown]);
    assert.deepEqual([...h.timers.keys()], initialTimer);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.get(added).entry, undefined);
});

test('prewarm retains unknown counts, new tasks, old index entries and queued edits', async () => {
    const h = bulkPrewarm();
    const [unknown, hasTask, previous, queued] = h.ids;
    h.ctx.__tmTaskIndexStoreCache.docs[previous] = entry(previous);
    h.ctx.__tmTaskIndexPendingDocs.set(queued, { options: {} });
    h.ctx.API.getTaskCountsByDocuments = async docs => {
        const map = new Map(docs.map(id => [id, 0]));
        map.delete(unknown);
        map.set(hasTask, 1);
        return { map };
    };
    await h.ctx.__tmRunTaskIndexPrewarm();
    assert.deepEqual(h.reads, [unknown, hasTask, previous, queued]);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.get(queued).entry, undefined);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.has(hasTask), true);
});

test('a mutation during the prewarm count keeps the batch queued for a fresh read', async () => {
    const h = bulkPrewarm();
    const original = h.ctx.API.getTaskCountsByDocuments;
    h.ctx.API.getTaskCountsByDocuments = docs => { h.change(h.ids[0]); return original(docs); };
    await h.ctx.__tmRunTaskIndexPrewarm();
    assert.equal(h.ctx.__tmTaskIndexPrewarmState.pendingDocIds.size, h.ids.length);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
    assert.equal(h.timers.size, 1);
});

test('failed counts fall back to detail reads; failed detail reads cannot enqueue empty entries', async () => {
    const h = bulkPrewarm();
    h.ctx.API.getTaskCountsByDocuments = async () => { throw Error('offline'); };
    h.ctx.API.getTasksByDocuments = async docs => {
        h.reads.push(...docs);
        return { tasks: [], readFailure: true };
    };
    await h.ctx.__tmRunTaskIndexPrewarm();
    assert.deepEqual(h.reads, h.ids);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
    assert.equal(h.timers.size, 0);
});

function completeReads(h, ...docIds) {
    return new Map(docIds.map(id => {
        const doc = h.ctx.state.taskTree.find(d => d.id === id);
        const taskId = 'task-' + id;
        doc.blocks = [{ id: taskId, root_id: id, customFieldValues: { project: ['new'] } }];
        return [id, { doc, ids: new Set([taskId]), readToken: h.ctx.__tmTaskStore.captureRead([id]) }];
    }));
}

function leaveScope(h) {
    h.ctx.state.taskTree = [];
    h.ctx.state.__tmLoadedDocIdsForTasks = [];
}

test('a complete read survives unloading without keeping mutable fields or publishing early', async () => {
    const h = harness();
    h.ctx.disk.docs[docA] = { ...entry(docA, 'old'), updatedAt: 100 };
    const reads = completeReads(h, docA);
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA], queryLimit: 5000 }, reads);
    assert.ok(h.ctx.__tmTaskIndexPendingDocs.get(docA)?.fallback);
    assert.equal(h.ctx.disk.docs[docA].content, 'old');
    assert.deepEqual(h.ctx.__tmTaskIndexStoreCache.docs, {});
    reads.get(docA).doc.blocks[0].customFieldValues.project[0] = 'changed';
    leaveScope(h);
    await h.ctx.__tmMergeTaskIndexEntries([entry(docA, 'prewarm')]);
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docB] });
    await h.flush();
    assert.equal(h.writes.length, 1);
    assert.equal(h.ctx.disk.docs[docA].content, 'new');
    assert.equal(h.ctx.disk.docs[docA].queryLimit, 5000);
    assert.deepEqual(h.ctx.disk.docs[docA].blocks[0].customFieldValues.project, ['new']);
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
});

test('only the edited document loses its detached checkpoint and gets a fresh read', async () => {
    const h = harness();
    const reads = completeReads(h, docA, docB);
    reads.get(docB).staged = true;
    h.change(docB); // publication advances the staged scope revision
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA, docB] }, reads);
    h.change(docA);
    leaveScope(h);
    await h.flush();
    assert.deepEqual(Object.keys(h.ctx.disk.docs), [docB]);
    assert.deepEqual(h.rewarm, [docA]);
});

test('the loaded projection wins and a later ordinary edit cancels a detached fallback', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA, docB] }, completeReads(h, docA, docB));
    h.ctx.state.taskTree[0].content = 'latest';
    h.change(docA);
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docB] });
    h.ctx.state.taskTree.pop();
    h.ctx.state.__tmLoadedDocIdsForTasks = [docA];
    await h.flush();
    assert.equal(h.ctx.disk.docs[docA].content, 'latest');
    assert.equal(h.ctx.disk.docs[docB], undefined);
});

test('detached entries survive a write failure and never override a newer disk revision', async () => {
    const h = harness();
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA, docB] }, completeReads(h, docA, docB));
    leaveScope(h);
    h.ctx.writeError = true;
    await h.flush();
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 2);
    h.ctx.writeError = false;
    h.ctx.disk.docs[docB] = { ...entry(docB, 'external'), docUpdated: '20261116000000' };
    h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA, docB], pendingOnly: true });
    await h.flush();
    assert.equal(h.ctx.disk.docs[docA].content, 'new');
    assert.equal(h.ctx.disk.docs[docB].content, 'external');
    assert.equal(h.ctx.__tmTaskIndexPendingDocs.size, 0);
});

test('incomplete, stale, pending and empty reads never produce an unloaded entry', async () => {
    for (const reason of ['stale', 'pending', 'watermark', 'incomplete', 'wrong-id', 'oversize', 'empty', 'count', 'unknown-stamp']) {
        const h = harness();
        const reads = completeReads(h, docA), proof = reads.get(docA);
        if (reason === 'stale') h.change(docA);
        if (reason === 'pending') h.ctx.__tmTaskMutations = { hasPending: () => true };
        if (reason === 'watermark') h.ctx.__tmTaskHasLocalPatchWatermark = () => true;
        if (reason === 'incomplete') proof.doc.blocks[0].incomplete = true;
        if (reason === 'wrong-id') proof.doc.blocks[0].id = 'another';
        if (reason === 'oversize') h.ctx.__tmEstimateJsonByteSize = () => 100001;
        if (reason === 'empty') proof.ids.clear();
        if (reason === 'unknown-stamp') proof.doc.docUpdated = '';
        h.ctx.__tmSchedulePersistTaskIndex({ docIds: [docA], taskCountMap: new Map([[docA, reason === 'count' ? 2 : 1]]) }, reads);
        assert.ok(!h.ctx.__tmTaskIndexPendingDocs.get(docA)?.fallback, reason);
        h.ctx.__tmTaskMutations = null;
        leaveScope(h);
        await h.flush();
        assert.equal(h.writes.length, 0, reason);
    }
});
