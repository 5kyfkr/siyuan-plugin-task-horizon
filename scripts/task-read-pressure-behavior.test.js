'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../src/task-horizon/main');
const apiSource = fs.readFileSync(path.join(root, '20-api-and-runtime-services.js'), 'utf8');
const stores = fs.readFileSync(path.join(root, '10-stores-rules-and-cache.js'), 'utf8');
const siblingSource = fs.readFileSync(path.join(root, 'task-runtime/53b-task-create-and-quick-add-runtime.js'), 'utf8');
const helpers = stores.slice(stores.indexOf('    function __tmRunReadQueued('), stores.indexOf('    function __tmInvalidateTasksQueryCacheByDocId('));
const readHelpers = apiSource.slice(apiSource.indexOf('    const __tmReadApiPaths'), apiSource.indexOf('    const API ='));
const sibling = siblingSource.slice(siblingSource.indexOf('    async function __tmResolveTaskSiblingOrderRanks('), siblingSource.indexOf('    function __tmCompareTasksBySiblingRankMap('));
function method(name) {
    const start = apiSource.indexOf(`        async ${name}(`);
    const end = apiSource.indexOf('\n        },', start) + 11;
    assert.ok(start >= 0 && end > start, name);
    return apiSource.slice(start, end);
}
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}
function harness(fetchImpl = async () => ({ ok: true, status: 200, text: async () => '{"code":0}' })) {
    const timers = new Set();
    const context = vm.createContext({ console, Map, Set, Date, AbortController, fetch: fetchImpl,
        __tmSqlQueue: { max: 3, active: 0, q: [] }, __tmSqlInFlight: new Map(), __tmTaskReadGeneration: 0,
        __tmDocEnhanceSnapshotCache: new Map(), SettingsStore: { data: {} },
        __tmHashIds: (ids) => ids.join(','), __tmGetAuxCache: () => null, __tmSetAuxCache: () => {},
        __tmGetPerfTuningOptions: () => ({ docEnhanceFetchConcurrency: 99 }),
        setTimeout(fn, delay) {
            if (delay < 30000) return setTimeout(fn, 0);
            const timer = { fn };
            timers.add(timer);
            return timer;
        },
        clearTimeout(timer) { if (!timers.delete(timer)) clearTimeout(timer); },
    });
    vm.runInContext(helpers + readHelpers + `globalThis.API = {${['call', 'getBlockDOM', 'getBlockKramdown', 'getDocEnhanceSnapshot', 'fetchTaskEnhanceBundle'].map(method).join('\n')}};`, context);
    return { context, api: context.API, timers, async expire() {
        for (const timer of Array.from(timers)) if (timers.delete(timer)) timer.fn();
        await tick();
    } };
}

test('modern mode skips the obsolete per-document H2 warm queue', () => {
    const start = stores.indexOf('    function __tmDrainDocEnhanceWarmQueue(');
    const end = stores.indexOf('\n    function __tmCollectPrefetchDocIdsByGroups(', start);
    const warmQueue = stores.slice(start, end);
    assert.match(warmQueue, /legacyWin7CompatMode !== true[\s\S]*items\.length = 0[\s\S]*set\.clear\(\)/,
        'queued modern H2 snapshots must be discarded instead of read one document at a time');
    assert.match(warmQueue, /function __tmEnqueueDocEnhanceWarm[\s\S]*legacyWin7CompatMode !== true\) return/,
        'modern mode must not enqueue per-document H2 prewarm work');
});

test('mixed SQL/content/attribute reads share three slots; writes bypass read backlog', async () => {
    const requests = [];
    let active = 0, peak = 0;
    const h = harness(async (url, options) => {
        if (url === '/api/block/updateBlock') {
            assert.equal(options.signal, undefined, 'write cancellation semantics stay unchanged');
            return { ok: true, status: 200, text: async () => '{"code":0}' };
        }
        const job = deferred();
        active++;
        peak = Math.max(peak, active);
        requests.push({ url, options, finish: () => { active--; job.resolve({ ok: true, status: 200, text: async () => '{"code":0}' }); } });
        return job.promise;
    });
    const paths = ['/api/query/sql', '/api/block/getBlockDOM', '/api/block/getBlockKramdown', '/api/block/getDocBlocksOrders', '/api/attr/batchGetBlockAttrs'];
    const jobs = Array.from({ length: 60 }, (_, i) => h.api.call(paths[i % paths.length], { id: i, stmt: `SELECT ${i}` }));
    await tick();
    assert.equal(requests.length, 3);
    assert.equal((await h.api.call('/api/block/updateBlock', { id: 'task', data: 'changed' })).code, 0);
    let done = 0;
    while (done < 60) {
        const batch = requests.slice(done);
        assert.ok(batch.length > 0);
        batch.forEach((request) => request.finish());
        done += batch.length;
        await tick();
    }
    assert.ok((await Promise.all(jobs)).every((result) => result.code === 0));
    assert.equal(peak, 3);
    assert.equal(h.context.__tmSqlQueue.active, 0);
    assert.equal(h.context.__tmSqlQueue.q.length, 0);
    assert.equal(h.timers.size, 0);
});

for (const phase of ['headers', 'body']) test(`read deadline aborts a stalled ${phase} request and releases its slot`, async () => {
    let signal, aborted = 0;
    const h = harness(async (url, options) => {
        signal = options.signal;
        const pending = new Promise((resolve, reject) => signal.addEventListener('abort', () => {
            aborted++;
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        }, { once: true }));
        if (phase === 'headers') return pending;
        return { ok: true, status: 200, text: () => pending };
    });
    const job = h.api.call('/api/block/getBlockDOM', { id: 'doc' });
    await tick();
    await h.expire();
    const result = await job;
    assert.equal(signal.aborted, true);
    assert.equal(aborted, 1);
    assert.equal(result.code, -1);
    assert.equal(result.readFailure, true);
    assert.equal(result.errorCode, 'TM_READ_TIMEOUT');
    assert.equal(h.context.__tmSqlQueue.active, 0);
    assert.equal(h.timers.size, 0);
    h.context.fetch = async () => ({ ok: true, status: 200, text: async () => '{"code":0}' });
    assert.equal((await h.api.call('/api/block/getBlockDOM', { id: 'next' })).code, 0);
});

test('overload bounds the waiting queue, expires queued reads without sending them', async () => {
    let sent = 0;
    const h = harness(async (url, { signal }) => {
        sent++;
        return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
    });
    const jobs = Array.from({ length: 200 }, (_, id) => h.api.call('/api/block/getBlockDOM', { id }));
    await tick();
    assert.equal(sent, 3);
    assert.equal(h.context.__tmSqlQueue.q.length, 128);
    await h.expire();
    const results = await Promise.all(jobs);
    assert.equal(results.filter((r) => r.errorCode === 'TM_READ_OVERLOAD').length, 69);
    assert.equal(results.filter((r) => r.errorCode === 'TM_READ_TIMEOUT').length, 131);
    assert.equal(sent, 3, 'expired jobs must not later hit the backend');
    assert.equal(h.context.__tmSqlQueue.active, 0);
    assert.equal(h.context.__tmSqlQueue.q.length, 0);
});

test('bounded mapper preserves order and stops dispatching when a view becomes stale', async () => {
    const h = harness();
    let active = 0, peak = 0;
    const ids = Array.from({ length: 1000 }, (_, i) => i);
    const results = await h.context.__tmMapReadLimited(ids, async (id) => {
        active++; peak = Math.max(peak, active);
        await Promise.resolve(); active--;
        return id * 2;
    }, 100);
    assert.equal(peak, 3);
    assert.deepEqual(Array.from(results), ids.map((i) => i * 2));
    let current = true, started = 0;
    await h.context.__tmMapReadLimited(ids, async () => { started++; current = false; }, 3, () => current);
    assert.equal(started, 1);
});

function siblingHarness(readSnapshot) {
    const h = harness();
    h.api.getDocEnhanceSnapshot = readSnapshot;
    h.api.getDirectChildTaskIdsOfTask = h.api.getTaskIdsInList = () => { throw new Error('per-block request is forbidden'); };
    Object.assign(h.context, {
        __tmGetTaskSiblingRankEntry: (ranks, id) => ranks.get(id),
        __tmIsRecurringInstanceTask: (task) => task.recurring === true,
        __tmShouldUseResolvedFlowRankForDoc: () => false,
    });
    vm.runInContext(sibling, h.context);
    return h;
}

test('1000 tasks across 20 documents need 20 order reads; parent order spans child lists', async () => {
    const docs = new Map(), flow = new Map();
    for (let d = 0; d < 20; d++) {
        const docId = `doc-${d}`;
        const tasks = Array.from({ length: 50 }, (_, i) => ({ id: `${docId}-${i}`, root_id: docId, parent_id: `list-${d}-${Math.floor(i / 5)}`, parentTaskId: `parent-${d}-${Math.floor(i / 10)}` }));
        tasks.forEach((task, i) => flow.set(task.id, i));
        docs.set(docId, tasks.reverse());
    }
    let calls = 0, active = 0, peak = 0;
    const h = siblingHarness(async (docId, level, options) => {
        calls++; active++; peak = Math.max(peak, active);
        assert.equal(options.needH2, false);
        assert.equal(options.forceFresh, true);
        await Promise.resolve(); active--;
        return { flowRankMap: flow };
    });
    const ranks = await h.context.__tmResolveTaskSiblingOrderRanks(docs);
    assert.equal(calls, 20);
    assert.ok(peak <= 3);
    assert.equal(ranks.size, 1000);
    for (let d = 0; d < 20; d++) for (let i = 0; i < 50; i++) {
        assert.equal(ranks.get(`doc-${d}-${i}`).localRank, i % 5);
        assert.equal(ranks.get(`doc-${d}-${i}`).parentRank, i % 10);
    }
    calls = 0;
    await h.context.__tmResolveTaskSiblingOrderRanks(docs, { flowRankMap: flow });
    assert.equal(calls, 0, 'reuse the authoritative flow ranks already fetched for this load');
});

test('incomplete document ranks preserve the whole sibling group; virtual tasks do not trigger reads', async () => {
    let calls = 0;
    const h = siblingHarness(async () => { calls++; return { flowRankMap: new Map([['b', 1]]) }; });
    const tasks = [{ id: 'a', parent_id: 'list' }, { id: 'b', parent_id: 'list' }, { id: 'repeat', recurring: true, parent_id: 'virtual' }];
    const ranks = await h.context.__tmResolveTaskSiblingOrderRanks(new Map([['doc', tasks]]));
    assert.equal(calls, 1);
    assert.equal(ranks.get('a').localRank, 0);
    assert.equal(ranks.get('b').localRank, 1);
    assert.equal(ranks.has('repeat'), false);
});

test('documents without siblings to compare need no order reads', async () => {
    let calls = 0;
    const h = siblingHarness(async () => { calls++; return { flowRankMap: new Map() }; });
    const docs = new Map(Array.from({ length: 1000 }, (_, i) => [`doc-${i}`, [{ id: `task-${i}`, parent_id: `list-${i}` }]]));
    const ranks = await h.context.__tmResolveTaskSiblingOrderRanks(docs);
    assert.equal(ranks.size, 1000);
    assert.equal(calls, 0);
});

test('speculative document order never replaces or evicts a shared cache entry', async () => {
    const h = harness();
    const opts = { needH2: false, needFlow: true };
    h.api.getBlockDOM = async () => '';
    const initial = await h.api.getDocEnhanceSnapshot('doc', 'h2', opts);
    const transient = { ...opts, forceFresh: true, transient: true };
    assert.notEqual(await h.api.getDocEnhanceSnapshot('doc', 'h2', transient), initial);
    assert.equal(await h.api.getDocEnhanceSnapshot('doc', 'h2', opts), initial);
    h.api.getBlockDOM = async () => { throw Object.assign(new Error('timeout'), { readFailure: true }); };
    await assert.rejects(h.api.getDocEnhanceSnapshot('doc', 'h2', transient), /timeout/);
    assert.equal(await h.api.getDocEnhanceSnapshot('doc', 'h2', opts), initial);
});

test('transport failure stops document enhancement without legacy fallback or caching empty success', async () => {
    const h = harness();
    const failure = Object.assign(new Error('timeout'), { readFailure: true });
    h.api.getBlockKramdown = async () => { throw failure; };
    await assert.rejects(h.api.getDocEnhanceSnapshot('doc'), /timeout/);
    assert.equal(h.context.__tmDocEnhanceSnapshotCache.size, 0);
    let calls = 0, fallback = 0;
    h.api.getDocEnhanceSnapshot = async () => { calls++; throw failure; };
    h.api.fetchTaskFlowRanksLegacy = h.api.fetchH2ContextsLegacy = async () => { fallback++; return new Map(); };
    const ids = Array.from({ length: 100 }, (_, i) => `task-${i}`);
    await assert.rejects(h.api.fetchTaskEnhanceBundle(ids, { taskDocMap: new Map(ids.map((id, i) => [id, `doc-${i}`])) }), /timeout/);
    assert.ok(calls <= 3);
    assert.equal(fallback, 0);
});

test('mobile document order keeps task-only ranks and heading context without parsing HTML', async () => {
    const h = harness();
    h.context.__tmNormalizeHeadingText = line => line.replace(/^#+\s*/, '');
    const calls = [];
    h.api.call = async (url, { id }) => {
        calls.push([url, id]);
        return { code: 0, data: ['heading', 'list', 'parent', 'p', 'nested-list', 'child', 'other', 'last'] };
    };
    h.api.getBlockKramdown = async () => '## A\n{: id="heading"}\n{: id="child"}\n{: id="parent"}\n{: id="last"}';
    const ids = ['last', 'child', 'parent'];
    const bundle = await h.api.fetchTaskEnhanceBundle(ids, {
        taskDocMap: new Map(ids.map(id => [id, 'doc'])), needH2: true, needFlow: true,
        preferBlockOrder: true, forceFresh: true,
    });
    assert.deepEqual(calls, [['/api/block/getDocBlocksOrders', 'doc']]);
    assert.deepEqual(ids.map(id => bundle.taskFlowRankMap.get(id)), [3, 2, 1]);
    assert.equal(bundle.h2ContextMap.get('child').id, 'heading');
    assert.equal(h.context.__tmDocEnhanceSnapshotCache.size, 0);
});

test('mobile order refresh retires stale whole-document ranks without evicting a newer read', async () => {
    const h = harness();
    const cache = h.context.__tmDocEnhanceSnapshotCache;
    const key = 'doc:h2:0:1';
    const old = { t: Date.now(), snapshot: { flowRankMap: new Map([['a', 4]]) } };
    const newer = { t: Date.now(), snapshot: { flowRankMap: new Map([['a', 2]]) } };
    for (const concurrent of [false, true]) {
        cache.set(key, old);
        h.api.call = async () => {
            if (concurrent) cache.set(key, newer);
            return { code: 0, data: ['a'] };
        };
        const bundle = await h.api.fetchTaskEnhanceBundle(['a'], { taskDocMap: new Map([['a', 'doc']]),
            needH2: false, needFlow: true, preferBlockOrder: true, forceFresh: true });
        assert.equal(bundle.taskFlowRankMap.get('a'), 1);
        assert.equal(cache.get(key), concurrent ? newer : undefined);
    }
});

test('incomplete, ambiguous or failed mobile order reads fall back to the entire DOM order', async () => {
    const h = harness();
    let reads = 0;
    const node = (id, children = []) => ({ children, getAttribute(key) {
        return { 'data-type': 'NodeListItem', 'data-subtype': 't', 'data-node-id': id }[key];
    } });
    h.context.DOMParser = class {
        parseFromString() { return { body: { firstElementChild: node('b', [node('a')]) } }; }
    };
    h.api.getBlockDOM = async () => { reads++; return '<div></div>'; };
    const ids = ['a', 'b'];
    const opts = { taskDocMap: new Map(ids.map(id => [id, 'doc'])), needH2: false, needFlow: true,
        preferBlockOrder: true, forceFresh: true };
    for (const result of [{ code: 0, data: ['a'] }, { code: 0, data: ['a', 'a', 'b'] },
        { code: 0, data: ['a', null, 'b'] }, { code: 0, data: ids, truncated: true }, { code: -1, readFailure: true }]) {
        h.api.call = async () => result;
        const { taskFlowRankMap } = await h.api.fetchTaskEnhanceBundle(ids, opts);
        assert.deepEqual(ids.map(id => taskFlowRankMap.get(id)), [2, 1]);
    }
    h.api.call = async () => { throw new Error('unavailable'); };
    const fallback = await h.api.fetchTaskEnhanceBundle(ids, opts);
    assert.deepEqual(ids.map(id => fallback.taskFlowRankMap.get(id)), [2, 1]);
    assert.equal(reads, 6);
    assert.equal(h.context.__tmDocEnhanceSnapshotCache.size, 0);
    let current = true;
    h.api.call = async () => { current = false; return { code: 0, data: ['a'] }; };
    const stale = await h.api.fetchTaskEnhanceBundle(ids, { ...opts, isCurrent: () => current });
    assert.equal(stale.taskFlowRankMap.size, 0);
    assert.equal(reads, 6, 'cancelled opens must not start another DOM read');
    h.api.getBlockDOM = async () => { throw Object.assign(new Error('unavailable'), { readFailure: true }); };
    await assert.rejects(h.api.fetchTaskEnhanceBundle(ids, opts), /unavailable/);
});

test('H2-only enhancement preserves higher-level heading boundaries and all tasks', async () => {
    const h = harness();
    h.context.__tmNormalizeHeadingText = (line) => line.replace(/^#+\s*/, '');
    const ids = Array.from({ length: 101 }, (_, index) => `20261115-task${index}`);
    const docId = '20261115-doc';
    let reads = 0;
    let legacyCalls = 0;
    h.api.getBlockKramdown = async () => {
        reads += 1;
        return [
            '## Section A', '{: id="heading-a"}',
            '- [ ] First', `{: id="${ids[0]}"}`,
            '# Chapter B', '{: id="chapter-b"}',
            ...ids.slice(1).flatMap((id) => ['- [ ] Task', `{: id="${id}"}`]),
        ].join('\n');
    };
    // A partial SQL answer must not bypass the complete document parser.
    h.api.fetchH2ContextsLegacy = async () => {
        legacyCalls += 1;
        return new Map(ids.slice(0, 100).map((id) => [id, { id: 'heading-a' }]));
    };
    const bundle = await h.api.fetchTaskEnhanceBundle(ids, {
        needH2: true, needFlow: false, forceFresh: true,
        taskDocMap: new Map(ids.map((id) => [id, docId])),
    });
    assert.equal(reads, 1, 'parse each document once for all of its tasks');
    assert.equal(legacyCalls, 0);
    assert.equal(bundle.h2ContextMap.size, ids.length);
    assert.equal(bundle.h2ContextMap.get(ids[0]).id, 'heading-a');
    for (const id of ids.slice(1)) {
        assert.equal(bundle.h2ContextMap.get(id).id, '', 'a higher-level heading ends the previous H2 scope');
    }
    assert.equal(bundle.taskFlowRankMap.size, 0);
});

test('failed batch transport does not fan out, while SQL compatibility fallback remains bounded and complete', async () => {
    const h = harness();
    let cached = 0;
    Object.assign(h.context, {
        console: { ...console, error() {} },
        __TM_TASK_INDEX_QUERY_LIMIT: 20000, __TM_SQL_MAX_TOTAL_LIMIT: 500000,
        __tmCaptureTaskReadToken: () => ({}), __tmShouldReadRepeatAttrsInline: () => false,
        __tmGetTaskQueryCache: () => null, __tmRememberTaskQueryCache: () => { cached++; },
        compatTaskAliasTypeCondition: () => "type = 'i'", compatTaskMarkdownCondition: () => '1 = 1',
        __tmGetTaskInlineAttrSpecs: () => [{ alias: 'custom_priority' }],
        __tmBuildTaskInlineAttrAggregateSql: () => '', __tmBuildTaskInlineAttrNamesSql: () => "'custom-priority'",
        __tmCloneTaskQueryResult: (value) => structuredClone(value), __tmCloneTaskQueryRows: (rows) => structuredClone(rows),
    });
    vm.runInContext(`API.getTasksByDocuments = ({${method('getTasksByDocuments')}}).getTasksByDocuments;`, h.context);
    const ids = Array.from({ length: 20 }, (_, i) => `20260925-doc${i}`);
    let fallback = 0, active = 0, peak = 0;
    h.api.getTasksByDocument = async (id) => {
        fallback++; active++; peak = Math.max(peak, active);
        await Promise.resolve(); active--;
        return { tasks: [{ id }] };
    };
    h.api.call = async () => ({ code: -1, msg: 'timeout', readFailure: true });
    await assert.rejects(h.api.getTasksByDocuments(ids), /timeout/);
    assert.equal(fallback, 0);
    assert.equal(cached, 0);
    h.api.call = async () => ({ code: -1, msg: 'SQL compatibility error' });
    const result = await h.api.getTasksByDocuments(ids);
    assert.deepEqual(Array.from(result.tasks, (task) => task.id).sort(), ids.slice().sort());
    assert.equal(fallback, 20);
    assert.equal(peak, 3);
    assert.equal(cached, 1);
    cached = 0; fallback = 0;
    h.api.getTasksByDocument = async () => { fallback++; throw Object.assign(new Error('timeout'), { readFailure: true }); };
    await assert.rejects(h.api.getTasksByDocuments(ids), /timeout/);
    assert.ok(fallback <= 3);
    assert.equal(cached, 0, 'partial fallback results must not be cached as an empty success');
    fallback = 0;
    h.context.SettingsStore.data.legacyWin7CompatMode = true;
    await assert.rejects(h.api.getTasksByDocuments(ids), /timeout/);
    assert.equal(fallback, 1, 'legacy sequential loading must stop on transport failure too');
    assert.equal(cached, 0);
});

test('a task read invalidated by SQL completion skips attribute and custom-field hydration', async () => {
    const h = harness();
    let current = true;
    let hostReads = 0;
    let customReads = 0;
    Object.assign(h.context, {
        SettingsStore: { data: { enableTomatoIntegration: false } },
        __TM_TASK_INDEX_QUERY_LIMIT: 5000,
        __TM_SQL_MAX_TOTAL_LIMIT: 500000,
        __tmCaptureTaskReadToken: () => ({}),
        __tmGetTaskQueryCache: () => null,
        __tmRememberTaskQueryCache: () => {},
        __tmCloneTaskQueryResult: (value) => structuredClone(value),
        __tmShouldReadRepeatAttrsInline: () => false,
        __tmBuildTaskInlineAttrNamesSql: () => "'custom-priority'",
        __tmGetTaskInlineAttrSpecs: () => ['custom_priority', 'date_mode', 'task_date_color', 'task_background_color', 'attachment_meta'].map(alias => ({ alias })),
        __tmBuildTaskInlineAttrAggregateSql: () => "'' AS custom_priority",
        compatTaskAliasTypeCondition: () => "type = 'i'",
        compatTaskMarkdownCondition: () => '1 = 1',
        __tmApplyTaskAttrHostOverrides: async () => { hostReads += 1; },
        __tmAttachCustomFieldAttrsToTasks: async () => { customReads += 1; return {}; },
    });
    vm.runInContext(`API.getTasksByDocuments = ({${method('getTasksByDocuments')}}).getTasksByDocuments;`, h.context);
    h.api.call = async (_, { stmt }) => {
        for (const { alias } of h.context.__tmGetTaskInlineAttrSpecs()) assert.ok(stmt.includes('attr.' + alias), alias);
        current = false;
        return { code: 0, data: [] };
    };
    const result = await h.api.getTasksByDocuments(['20261115000000-doc001'], 500, {
        forceFresh: true,
        isCurrent: () => current,
    });
    assert.equal(result.stale, true);
    assert.deepEqual(Array.from(result.tasks), []);
    assert.equal(hostReads, 0);
    assert.equal(customReads, 0);
});

// Run the batch reader, cache and in-flight wrapper with simulated SQL and attributes.
function queryHarness(count) {
    const { context, api } = harness();
    const ids = Array.from({ length: count }, (_, i) => `20261214000000-${String(i).padStart(7, '0')}`);
    Object.assign(context, {
        console: { ...console, error() {} }, structuredClone,
        __TM_TASK_INDEX_QUERY_LIMIT: 20000, __TM_SQL_MAX_TOTAL_LIMIT: 500000,
        __tmTaskReadInFlight: new Map(), __tmShouldReadRepeatAttrsInline: () => false,
        __tmGetTaskInlineAttrSpecs: () => [], __tmGetCustomFieldDefs: () => [],
        __tmBuildTaskInlineAttrAggregateSql: () => '', __tmBuildTaskInlineAttrNamesSql: () => "'custom-priority'",
        __tmDedupeTaskQueryRowsById: rows => rows, __tmApplyTaskAttrHostOverrides: async () => {},
        __tmBuildDocQueryInfoMapWithFallback: async () => new Map(), __tmApplyDocQueryInfoToTasks() {},
    });
    vm.runInContext(stores.slice(stores.indexOf('const __TM_TASK_QUERY_CACHE_MAX_ENTRIES'), stores.indexOf('    const __tmDocExpandCache'))
        + stores.slice(stores.indexOf('    function __tmCloneTaskQueryRows('), stores.indexOf('    function __tmBuildDocQueryInfoMap('))
        + `Object.assign(API, {${method('getTasksByDocument')}${method('getTasksByDocuments')}});`
        + apiSource.slice(apiSource.indexOf('    function __tmTaskReadSettingsSignature('), apiSource.indexOf('    globalThis.__tmGetTaskTitlePresentation')), context);
    const calls = [];
    api.call = async (url, { stmt }) => {
        assert.equal(url, '/api/query/sql');
        const batch = ids.filter(id => stmt.includes(`'${id}'`));
        calls.push(batch);
        return { code: 0, data: batch.map(id => ({ id, root_id: id })) };
    };
    const load = options => api.getTasksByDocuments(ids, 20000, { customFieldIds: [], ...options });
    return { api, ids, calls, load, context };
}

test('65 documents split into bounded SQL reads, concurrent reads share rows and cached results stay reusable', async () => {
    const { load, calls } = queryHarness(65);
    const options = { customFieldIds: ['private-field'], skipDocJoin: true, forceFresh: true };
    const [result, shared] = await Promise.all([load(options), load(options)]);
    assert.equal(result.tasks.length, 65);
    assert.deepEqual(result, shared);
    assert.deepEqual(calls.map(batch => batch.length), [24, 24, 17]);
    const cached = await load({ ...options, forceFresh: false });
    assert.equal(cached.cacheHit, 1);
    assert.equal(calls.length, 3);
});

test('cancelling the first, middle or final SQL batch cannot cache a partial document scope', async () => {
    for (const [count, cancelAt] of [[24, 1], [25, 1], [49, 2], [49, 3], [287, 1]]) {
        const { load, ids, calls } = queryHarness(count);
        const result = await load({ isCurrent: () => calls.length < cancelAt });
        assert.equal(result.stale, true, `${count} docs, batch ${cancelAt}`);
        assert.equal(result.tasks.length, 0);
        assert.equal(calls.length, cancelAt, 'no further SQL after cancellation');
        const next = await load();
        assert.deepEqual(Array.from(next.tasks, task => task.id), ids, 'reopening must recover the entire scope in order');
        assert.equal(calls.length, Math.ceil(count / 24) + 1, 'completed chunks remain reusable');
    }
});

test('A to B to A: an older forced read returning last cannot replace a complete newer result', async () => {
    const { load, ids, api, calls } = queryHarness(49);
    const oldSql = api.call, started = deferred(), finish = deferred();
    let generation = 1;
    api.call = async (...args) => {
        const reply = await oldSql(...args);
        if (calls.length === 2) { started.resolve(); await finish.promise; }
        return reply;
    };
    const old = load({ forceFresh: true, isCurrent: () => generation === 1 });
    await started.promise;
    generation++;
    const fresh = await load({ forceFresh: true, isCurrent: () => generation === 2 });
    assert.equal(fresh.tasks.length, ids.length);
    finish.resolve();
    assert.equal((await old).stale, true);
    assert.equal((await load({ isCurrent: () => false })).stale, true, 'stale consumers cannot accept a cache hit');
    const cached = await load();
    assert.equal(cached.cacheHit, 1);
    assert.deepEqual(Array.from(cached.tasks, task => task.id), ids);
    assert.equal(calls.length, 5);
});

test('cancelled attribute reads propagate even when the view stays current, while empty success remains cacheable', async () => {
    const { load, api, calls, context } = queryHarness(25);
    context.__tmApplyTaskAttrHostOverrides = async (tasks, opts) => { opts.readState.cancelled = true; };
    assert.equal((await load()).stale, true);
    assert.equal(calls.length, 1);
    context.__tmApplyTaskAttrHostOverrides = async () => {};
    api.call = async () => ({ code: 0, data: [] });
    assert.equal((await load()).tasks.length, 0);
    assert.equal((await load()).cacheHit, 1);
});

test('legacy and bounded SQL fallbacks stop dispatch and reject partial reads on cancellation', async () => {
    for (const legacy of [true, false]) {
        const { api, load, context } = queryHarness(10);
        context.SettingsStore.data.legacyWin7CompatMode = legacy;
        let singles = 0, current = true;
        api.call = async (url, { stmt }) => {
            if (stmt.includes('WITH parent_counts')) return { code: -1, msg: 'unsupported' };
            singles++;
            await Promise.resolve();
            current = false;
            return { code: 0, data: [] };
        };
        assert.equal((await load({ isCurrent: () => current })).stale, true);
        assert.equal(singles, legacy ? 1 : 3);
        api.call = async () => ({ code: -1, msg: 'unavailable' });
        await assert.rejects(load(), { readFailure: true }, 'a failed fallback must not become empty success');
        api.call = async () => ({ code: 0, data: [{ id: 'ok' }] });
        assert.ok((await load()).tasks.length > 0);
    }
});

test('document loader discards superseded batches, insertion retries and incomplete repairs before projection', async () => {
    const loader = fs.readFileSync(path.join(root, 'task-runtime/53c-document-loader-runtime.js'), 'utf8');
    const from = loader.indexOf('            const queryDoneOnly = false;');
    const to = loader.indexOf('            const limitReachedDocIds = Array.isArray(res?.limitReachedDocIds)', from);
    assert.ok(from >= 0 && to > from);
    const query = new vm.Script('(async () => { let cancelReason;\n' + loader.slice(from, to) + '\nreturn res.tasks; })()');
    for (const stage of ['batch', 'failed', 'retry', 'retried', 'repair', 'repair-failed', 'complete']) {
        const { api, context, ids, calls } = queryHarness(49);
        let current = true, invalidations = 0, repairs = 0;
        const sql = api.call;
        api.call = async (...args) => {
            const reply = await sql(...args);
            if (stage === 'batch') current = false;
            if (stage === 'failed') return { code: -1, readFailure: true, msg: 'transport failure' };
            return reply;
        };
        api.getTasksByDocument = async (docId, limit, opts) => {
            repairs++;
            if (stage === 'repair') current = false;
            return { tasks: [{ id: docId }, { id: 'extra' }], stale: !opts.isCurrent(), readFailure: stage === 'repair-failed' };
        };
        Object.assign(context, {
            allDocIds: ids, sourceLabel: 'switch-doc-group', effectiveQueryLimit: 20000, queryForceFresh: true,
            options: {}, activeBoardPreview: {}, compareBoardPreview: false, startedOnBoard: false, stabilizeSwitchGroupView: true,
            bulkCustomFieldPlan: { bulkFieldIds: [] }, forceSyncFlowRank: false, insertedBlockIds: [], deletedBlockIds: [],
            isTokenCurrent: () => current, abortSnapshotCacheVerifyIfContextChanged: () => false,
            __tmFlushSqlTransactionsSafe: async label => {
                if (stage === 'retry' && label.includes('retry')) current = false;
                return true;
            },
            __tmCollectMissingEditorTaskIds: () => (stage === 'retry' || (stage === 'retried' && !invalidations)) ? ['not-yet-indexed'] : [],
            __tmInvalidateTasksQueryCacheByDocId: () => { invalidations++; },
            __tmFilterDeletedTaskRowsForDocumentRefresh: rows => rows,
            ensureTaskCountMapForCacheRestore: async () => ({ map: new Map([[ids[0], 2]]) }),
        });
        const read = query.runInContext(context);
        const rows = stage === 'failed' ? await assert.rejects(read, /transport failure/) : await read;
        if (stage === 'failed') continue;
        assert.equal(calls.length, stage === 'batch' ? 1 : stage === 'retried' ? 6 : 3, stage);
        assert.equal(invalidations, stage === 'retried' ? ids.length : 0, 'only an active retry invalidates the cache');
        assert.equal(repairs, stage === 'batch' || stage === 'retry' ? 0 : 1, stage);
        if (stage === 'complete' || stage === 'retried') assert.equal(rows.length, 50);
        else assert.equal(rows, false, stage);
    }
});
