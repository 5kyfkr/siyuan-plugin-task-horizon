'use strict';

// Cache-first paint: the task index and the snapshot store must stay usable for
// groups where most documents have no tasks, and for groups opened by several views.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');

const main = path.join(__dirname, '../src/task-horizon/main');
const store = fs.readFileSync(path.join(main, '10-stores-rules-and-cache.js'), 'utf8');
const api = fs.readFileSync(path.join(main, '20-api-and-runtime-services.js'), 'utf8');
const extract = (name) => {
    const start = store.search(new RegExp(`    (?:async )?function ${name}\\(`));
    assert.ok(start >= 0, `missing function ${name}`);
    const end = store.indexOf('\n    }', start);
    assert.ok(end > start, `missing end of ${name}`);
    return store.slice(start, end + 6);
};
const plain = (value) => JSON.parse(JSON.stringify(value));
const docId = (index) => `20261111${String(100000 + index)}-aaaaaaa`;

async function run() {
    // 1. Documents without tasks are never stored in the index. A current count of
    //    zero must not make them "missing"; an unknown or non-zero count still must.
    const indexContext = vm.createContext({
        console, Map, Set,
        __tmIsLikelyBlockId: (value) => /^\d{14}-[a-z0-9]{7}$/.test(String(value)),
        __tmBuildTaskTreeFromTaskIndexBlocks: (entry) => (entry.blocks || []).map((block) => ({ id: block.id, children: [] })),
        __tmNormalizeDocAliasValue: (value) => String(value || ''),
        __tmNormalizeDocIconValue: (value) => String(value || ''),
    });
    vm.runInContext(['__tmNormalizeTaskSnapshotDocIds', '__tmBuildFlatTasksFromTaskSnapshotTree',
        '__tmGetExpectedTaskCountFromMap', '__tmGetExpectedTaskCountMapFromOptions',
        '__tmIsUsableTaskIndexDoc', '__tmBuildTaskIndexTaskTreeForDocs'].map(extract).join('\n')
        + '\nthis.build = __tmBuildTaskIndexTaskTreeForDocs;', indexContext);
    const [indexed, empty, unindexed, unknown] = [1, 2, 3, 4].map(docId);
    const indexStore = { docs: { [indexed]: {
        id: indexed, name: 'Indexed', updatedAt: 1, queryLimit: 20000, taskCount: 2, inTaskTree: true,
        blocks: [{ id: 'task-1' }, { id: 'task-2' }],
    } } };
    const scope = [indexed, empty, unindexed, unknown];
    const counts = new Map([[indexed, 2], [empty, 0], [unindexed, 3]]);
    vm.runInContext(extract('__tmLoadTaskIndexForScope'), indexContext);
    let restored = 0;
    indexContext.__tmLoadTaskIndexStore = async () => indexStore;
    indexContext.__tmRestoreTaskIndexIntoState = () => ++restored;
    let current = true;
    const indexRead = indexContext.__tmLoadTaskIndexForScope({ docIds: scope,
        taskCountMapPromise: Promise.resolve({ map: counts }), isCurrent: () => current });
    current = false;
    assert.equal(await indexRead, null);
    assert.equal(restored, 0, 'a late index read must not mutate state before checking its owner');
    assert.equal(await indexContext.__tmLoadTaskIndexForScope({ docIds: scope, isCurrent: () => true }), 1);
    for (const optionName of ['taskCountMap', 'expectedTaskCountMap']) {
        const built = indexContext.build(indexStore, scope, { queryLimit: 20000, [optionName]: counts });
        assert.deepEqual(plain(built.missingDocIds), [unindexed, unknown],
            `${optionName}: only documents that have tasks, or whose count is unknown, are missing`);
        assert.deepEqual(plain(built.taskTree.map((doc) => doc.id)), [indexed]);
        assert.equal(built.staleDocIds.length, 0);
    }
    assert.deepEqual(plain(indexContext.build(indexStore, scope, { queryLimit: 20000 }).missingDocIds),
        [empty, unindexed, unknown], 'without current counts every unindexed document stays missing');
    const outdated = indexContext.build(indexStore, scope, { queryLimit: 20000, taskCountMap: new Map([[indexed, 5], [empty, 0]]) });
    assert.deepEqual(plain(outdated.staleDocIds), [indexed], 'an indexed document with fewer tasks than the current count stays stale');
    for (const docUpdated of ['20261111100000', '20261111120000', 'unknown']) {
        const store = { docs: { [indexed]: { ...indexStore.docs[indexed], docUpdated } } };
        const mismatch = indexContext.build(store, [indexed], {
            strictDocUpdated: true, docUpdatedMap: new Map([[indexed, '20261111110000']]),
        });
        assert.deepEqual(plain(mismatch.staleDocIds), [indexed]);
        assert.equal(mismatch.taskTree.length, 0, 'no mismatched revision can bypass strict validation');
    }

    // Reproduce a delayed document list. The real host probe must agree with
    // every candidate, and its result is scoped to this strict restore only.
    const foundation = fs.readFileSync(path.join(main, '30-dialogs-and-ui-foundation.js'), 'utf8');
    const begin = foundation.indexOf('    async function __tmProbeCurrentGroupTaskFreshness(');
    vm.runInContext(foundation.slice(begin, foundation.indexOf('\n    }', begin) + 6)
        + '\n' + ['__tmTaskIndexReadBusy', '__tmCheckTaskIndexRevisions', '__tmStageTaskIndexRepairs'].map(extract).join('\n')
        + '\n' + extract('__tmRecheckNewerTaskIndexDocs') + '\n' + extract('__tmRestoreTaskIndexIntoState'), indexContext);
    const listed = '20261111110000', newer = '20261111120000';
    const group = Array.from({ length: 287 }, (_, i) => docId(i + 1));
    const conflicts = group.slice(0, 3);
    const currentCounts = new Map(group.map((id, i) => [id, i < 35 ? 1 : 0]));
    const docUpdatedMap = new Map(group.map(id => [id, listed]));
    const currentStore = { docs: Object.fromEntries(group.slice(0, 35).map((id, i) => [id, {
        id, name: id, updatedAt: 1, docUpdated: i < 3 ? newer : listed,
        blocks: [{ id: docId(i + 400), root_id: id, updated: newer, hash: 'abc', blockSort: '5' }],
    }])) };
    let atProbe, pending, remoteChange;
    const probes = [];
    Object.assign(indexContext, {
        state: {}, SettingsStore: { data: {} }, setTimeout, clearTimeout,
        __tmTaskIndexStoreCache: currentStore,
        __tmTaskMutations: { hasPending: () => pending },
        __tmHasExpectedTaskCountCoverage: (_ids, count) => count === 35,
        __tmRestoreTaskIndexInstances: () => 0, __tmSortDocEntriesByPinned: docs => docs,
        __tmReplaceFlatTasksThroughTaskStore: () => { restored++; },
        API: { getTaskFreshnessByDocuments: async ids => {
            probes.push(Array.from(ids));
            atProbe?.();
            if (remoteChange === 'offline') throw new Error('offline');
            if (remoteChange === 'timeout') return new Promise(() => {});
            return { map: new Map(ids.map((id, i) => [id, {
                exists: true, docUpdated: newer, taskCount: 1, taskUpdated: newer,
                taskFingerprint: `${docId(i + 400)}:abc:5`, ...(i === 1 ? remoteChange : {}),
            }])) };
        } },
    });
    const readStrict = (overrides = {}) => indexContext.__tmLoadTaskIndexForScope({
        docIds: group, cachedOnly: true, strictDocUpdated: true, recheckNewerIndexDocs: true,
        allowPartial: false, docUpdatedMap, taskCountMap: currentCounts, isCurrent: () => current,
        ...overrides,
    });
    current = true;
    assert.equal((await readStrict()).taskCount, 35);
    assert.deepEqual(probes, [conflicts]);
    assert.equal(docUpdatedMap.get(indexed), listed, 'the shared list must never be advanced by a probe');
    assert.equal(restored, 2);
    pending = true;
    assert.equal(await readStrict(), null);
    pending = false;
    assert.equal(await readStrict({ recheckNewerIndexDocs: false }), null);
    assert.equal(await readStrict({ taskCountMap: new Map(currentCounts).set(indexed, 2) }), null);
    assert.equal(await readStrict({ docUpdatedMap: new Map(docUpdatedMap).set(indexed, '20261111130000') }), null);
    assert.equal(probes.length, 1, 'older indices, missing coverage and pending edits must bypass the probe');
    for (remoteChange of [{ exists: false }, { taskCount: 2 }, { taskUpdated: listed }, { docUpdated: listed },
        { taskFingerprint: `${docId(401)}:xyz:5` }, { taskFingerprint: `${docId(401)}:abc:6` }, 'offline', 'timeout']) {
        assert.equal(await readStrict(), null);
    }
    remoteChange = undefined;
    atProbe = () => { pending = true; };
    assert.equal(await readStrict(), null);
    pending = false;
    atProbe = () => { current = false; };
    assert.equal(await readStrict(), null);
    current = true;
    atProbe = () => { indexContext.__tmTaskIndexStoreCache = { docs: {} }; };
    assert.equal(await readStrict(), null);
    assert.equal(restored, 2, 'no failed probe can publish stale or partial state');

    // 2. Zero now means "no tasks", so a failed count read must report unknown.
    const start = api.indexOf('        async getTaskCountsByDocuments(');
    const end = api.indexOf('        async getTaskFreshnessByDocuments(', start);
    assert.ok(start >= 0 && end > start, 'missing getTaskCountsByDocuments');
    const apiContext = vm.createContext({ console, Map, Set, Date, Promise, setTimeout, SettingsStore: { data: {} } });
    const API = vm.runInContext(`({ ${api.slice(start, end)} })`, apiContext);
    const statements = [];
    let responses = [];
    API.call = async (url, body) => { statements.push(body.stmt); return responses.shift(); };

    responses = [{ code: 0, data: [{ root_id: docId(1), task_count: 4 }] }];
    let result = await API.getTaskCountsByDocuments([docId(1), docId(2), docId(3)]);
    assert.deepEqual(Array.from(result.map), [[docId(1), 4], [docId(2), 0], [docId(3), 0]],
        'a successful read reports zero for documents without task rows');
    assert.match(statements[0], /LIMIT 3\s*$/, 'the count query must carry an explicit row limit');

    for (const failure of [{ code: -1, msg: 'HTTP 500' }, { code: 0, data: [], truncated: true }, null]) {
        responses = [failure];
        result = await API.getTaskCountsByDocuments([docId(1), docId(2)]);
        assert.equal(result.map.size, 0, 'a failed or truncated read must leave every document unknown');
    }
    API.call = async () => { throw new Error('offline'); };
    result = await API.getTaskCountsByDocuments([docId(1)]);
    assert.equal(result.map.size, 0, 'a thrown read must leave every document unknown');

    const many = Array.from({ length: 221 }, (_, index) => docId(index));
    responses = [{ code: 0, data: [] }, { code: -1 }];
    API.call = async () => responses.shift();
    result = await API.getTaskCountsByDocuments(many);
    assert.equal(result.map.size, 220, 'only the failed chunk becomes unknown');
    assert.equal(result.map.has(many[220]), false);
    assert.equal(result.map.get(many[0]), 0);

    // 3. One group is saved with several document scopes (list views include the
    //    quick-add document, the combination board does not). They must coexist.
    const snapshotContext = vm.createContext({ console, Map, Set });
    vm.runInContext(['__tmGetPreservedTaskSnapshotBucket', '__tmSelectPreservedTaskSnapshotCandidates'].map(extract).join('\n')
        + '\nthis.select = __tmSelectPreservedTaskSnapshotCandidates;', snapshotContext);
    const snap = (groupId, name) => ({ groupId, scopeKey: `${groupId}|${name}`, preserve: true });
    const newestFirst = [
        snap('group-a', 'list'), snap('group-b', 'list'), snap('group-a', 'board-1'),
        snap('group-a', 'board-2'), snap('group-a', 'oldest'), snap('all', 'x'), snap('all', 'y'),
    ];
    assert.deepEqual(plain(snapshotContext.select(newestFirst)).map((item) => item.scopeKey), [
        'group-a|list', 'group-b|list', 'group-a|board-1', 'group-a|board-2', 'all|x', 'all|y',
    ], 'the three newest scopes of a group are kept; older ones are dropped');

    // 4. A first paint must not wait for the "did the snapshot file change" check
    //    when a store is already in memory; the check still runs in the background.
    let releasePeek;
    let peeks = 0;
    let loads = 0;
    const refreshContext = vm.createContext({
        console, Date, Promise,
        __tmTaskSnapshotStoreCache: { updatedAt: 1 },
        __tmTaskSnapshotStoreLoadPromise: null, __tmTaskSnapshotSaveGeneration: 0,
        __tmTaskSnapshotStoreLoadedAt: 0,
        __tmGetTaskSnapshotStoreVersionSignature: () => 'v1',
        __tmGetTaskSnapshotFileMetaSignatureCached: () => 'same',
        __tmScheduleTaskSnapshotFileMetaCacheRefresh: () => {},
        __tmRememberTaskSnapshotFileMeta: () => {},
        __tmPeekTaskSnapshotFileMeta: () => { peeks += 1; return new Promise((resolve) => { releasePeek = () => resolve({ signature: 'same' }); }); },
        __tmPeekTaskSnapshotStoreVersionMeta: async () => ({ updatedAt: 2, versionSignature: 'v1' }),
        TASK_SNAPSHOT_FILE_PATH: 'snapshot.json', __tmWithTaskSnapshotWriteLock: fn => fn(),
        __tmReadDerivedCacheFile: async () => { loads += 1; return { updatedAt: 2 }; },
        __tmBuildTaskSnapshotStore: raw => raw, __tmCreateEmptyTaskSnapshotStore: () => ({}),
        __tmTaskSnapshotStoreNeedsCompaction: () => false,
    });
    vm.runInContext(extract('__tmLoadTaskSnapshotStore') + '\n' + extract('__tmRefreshTaskSnapshotStoreCacheIfChanged')
        + '\nthis.refresh = __tmRefreshTaskSnapshotStoreCacheIfChanged;', refreshContext);
    const deferred = await refreshContext.refresh({ source: 'snapshot-first-paint', background: true });
    assert.equal(deferred.deferred, true, 'with a store in memory the check must return without waiting');
    assert.equal(peeks, 1, 'the check must still run in the background');
    const blocking = refreshContext.refresh({ source: 'other' });
    let settled = false;
    blocking.then(() => { settled = true; });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(settled, false, 'other callers keep waiting for the check');
    releasePeek();
    assert.equal((await blocking).fileMetaUnchanged, true);
    refreshContext.__tmPeekTaskSnapshotFileMeta = async () => null;
    refreshContext.__tmTaskSnapshotStoreCache = null;
    vm.runInContext(extract('__tmWarmTaskSnapshotStore') + '\n' + extract('__tmScheduleWarmTaskSnapshotStore'), refreshContext);
    const loader = fs.readFileSync(path.join(main, 'task-runtime/53c-document-loader-runtime.js'), 'utf8');
    const warmStart = loader.indexOf("        if (boardSnapshotFirstPaint || (sourceLabel === 'openManager' && preferFastFirstPaint");
    assert.ok(warmStart > 0 && warmStart < loader.indexOf('        const strictPreviewRefresh ='));
    const warm = loader.slice(warmStart, loader.indexOf('        const strictPreviewRefresh =', warmStart));
    Object.assign(refreshContext, {
        sourceLabel: 'openManager', boardSnapshotFirstPaint: false, preferFastFirstPaint: true, skipSnapshotFirstPaint: false, skipRender: false,
        forceFullLoadBudget: false, forceFreshTasks: false, state: {},
        __tmGroupSessionTaskCache: new Map(), __tmDocSessionTaskCache: new Map(),
        __tmTaskSnapshotService: { warm: refreshContext.__tmScheduleWarmTaskSnapshotStore },
    });
    for (const [key, value] of Object.entries({ forceFreshTasks: true, skipRender: true, skipSnapshotFirstPaint: true,
        sourceLabel: 'switch-doc-group', __tmDocSessionTaskCache: new Map([['doc', {}]]) })) {
        const previous = refreshContext[key];
        refreshContext[key] = value;
        vm.runInContext(warm, refreshContext);
        assert.equal(refreshContext.__tmTaskSnapshotStoreLoadPromise, null, key);
        refreshContext[key] = previous;
    }
    vm.runInContext(warm, refreshContext);
    const warming = refreshContext.__tmTaskSnapshotStoreLoadPromise;
    assert.ok(warming, 'cold open must start the locked read synchronously before awaiting the scope');
    assert.equal(refreshContext.__tmScheduleWarmTaskSnapshotStore(0), false, 'another warm-up must share the read');
    const initial = await refreshContext.refresh({ source: 'snapshot-first-paint', background: true });
    assert.equal(initial.initialized, true, 'without a store in memory the first read is still awaited');
    assert.equal(initial.sharedRead, true);
    assert.equal(await warming, refreshContext.__tmTaskSnapshotStoreCache);
    assert.equal(loads, 1, 'a concurrent warm-up and initial paint must read the file only once');
    assert.equal((await refreshContext.refresh({ force: true })).changed, true);
    assert.equal(loads, 2, 'explicit force must still read the file');
    refreshContext.__tmPeekTaskSnapshotStoreVersionMeta = async () => ({ updatedAt: 3, versionSignature: 'v2' });
    assert.equal((await refreshContext.refresh()).changed, true);
    assert.equal(loads, 3, 'a changed remote signature must still force a reload');
    refreshContext.__tmTaskSnapshotStoreCache = null;
    refreshContext.__tmReadDerivedCacheFile = async () => { throw new Error('offline'); };
    const failedWarm = refreshContext.__tmLoadTaskSnapshotStore();
    const failed = await refreshContext.refresh({ background: true });
    await failedWarm;
    assert.equal(failed.sharedRead, true);
    assert.equal(failed.error, 'store-not-initialized');
    assert.equal(refreshContext.__tmTaskSnapshotStoreCache, null);
    refreshContext.__tmReadDerivedCacheFile = async () => { refreshContext.__tmTaskSnapshotSaveGeneration++; return { updatedAt: 4 }; };
    assert.equal((await refreshContext.refresh()).error, 'store-not-initialized');
    assert.equal(refreshContext.__tmTaskSnapshotStoreCache, null);
    refreshContext.__tmReadDerivedCacheFile = async () => ({ updatedAt: 5 });
    assert.equal((await refreshContext.refresh()).initialized, true, 'the next read can recover after failure or invalidation');
    assert.equal(refreshContext.__tmTaskSnapshotStoreCache.updatedAt, 5);

    await checkIdleSnapshotSync(refreshContext);
    console.log('cache first-paint behavior tests passed');
}

async function checkIdleSnapshotSync(ctx) {
    const idle = [], reads = [];
    const serviceFunction = name => {
        const start = api.indexOf('    function ' + name + '(');
        assert.ok(start > 0);
        return api.slice(start, api.indexOf('\n    }', start) + 6);
    };
    Object.assign(ctx, {
        AbortController, HTMLElement: class {}, setTimeout, clearTimeout, __tmRuntimeCleanupRequested: false,
        __tmTaskSnapshotStoreCache: null, __tmScheduleIdleTask: task => idle.push(task),
        TASK_INDEX_FILE_PATH: 'index.json', DOC_SCOPE_CACHE_FILE_PATH: 'scope.json',
        __TM_TASK_SNAPSHOT_MAX_BYTES: 10000, __TM_TASK_INDEX_MAX_BYTES: 10000, __TM_DOC_SCOPE_CACHE_MAX_BYTES: 10000,
        fetch: async (_, { signal }) => {
            reads.push(signal);
            return { ok: true, status: 200, text: async () => '{"updatedAt":123}' };
        },
    });
    vm.runInContext([extract('__tmSnapshotWarmSyncing'), extract('__tmReadDerivedCacheFile'), extract('__tmReadJsonFile'),
        serviceFunction('__tmNormalizeSiyuanSyncStatus'), serviceFunction('__tmApplySiyuanSyncStatus')].join('\n'), ctx);
    const sync = status => ctx.__tmApplySiyuanSyncStatus({ status });
    ctx.__tmScheduleWarmTaskSnapshotStore();
    sync('syncing');
    await idle.shift()();
    assert.equal(reads.length, 0, 'sync started after idle scheduling');
    sync('synced');
    const first = idle.shift()();
    sync('syncing');
    await first;
    assert.equal(reads.length, 0, 'sync can also start while waiting for the snapshot lock');
    sync('failed');
    await idle.shift()();
    assert.equal(reads.length, 1, 'a terminal sync event resumes one deferred warm-up');
    assert.equal(ctx.__tmTaskSnapshotStoreCache.updatedAt, 123);
    assert.equal(Object.hasOwn(ctx.__tmTaskSnapshotStoreCache, 'timing'), false);

    ctx.__tmTaskSnapshotStoreCache = null;
    ctx.document = { querySelector: () => ({}) };
    await ctx.__tmWarmTaskSnapshotStore(true);
    assert.equal(reads.length, 1, 'detect a sync that began before plugin registration');
    ctx.document = null;
    sync('synced');
    const fetch = ctx.fetch;
    let started;
    const waiting = new Promise(resolve => { started = resolve; });
    ctx.fetch = (_, { signal }) => new Promise((resolve, reject) => {
        started(signal);
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    });
    const pending = idle.shift()();
    const signal = await waiting;
    const foreground = ctx.__tmLoadTaskSnapshotStore();
    ctx.fetch = fetch;
    sync('syncing');
    assert.equal(signal.aborted, true, 'an in-flight idle read must release the request');
    await pending;
    assert.equal((await foreground).updatedAt, 123, 'foreground lookup retries an interrupted shared read');
    sync('synced');
    assert.equal(idle.length, 0, 'do not schedule another read after a foreground hit');
    assert.equal(reads.length, 2);
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
