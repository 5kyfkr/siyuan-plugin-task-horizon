'use strict';

const assert = require('node:assert/strict');
const fs = require('./i18n-source-fixture');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const { test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');

const main = path.join(__dirname, '../src/task-horizon/main');
const read = (file) => fs.readFileSync(path.join(main, file), 'utf8');
const stores = read('10-stores-rules-and-cache.js');
const services = read('20-api-and-runtime-services.js');
const runtime = read('32-runtime-state-and-events.js');
const coordinator = read('task-runtime/51-whiteboard-and-link-runtime.js');
const detail = read('task-runtime/52-task-detail-runtime.js');
const list = read('task-runtime/53-list-render-and-document-loader.js');
const foundation = read('30-dialogs-and-ui-foundation.js');
const loader = read('task-runtime/53c-document-loader-runtime.js');
const clone = (value) => JSON.parse(JSON.stringify(value));
const extract = (source, name) => {
    const start = source.search(new RegExp(`    (?:async )?function ${name}\\(`));
    const end = source.indexOf('\n    }', start);
    assert.ok(start >= 0 && end > start, `missing function: ${name}`);
    return source.slice(start, end + 6);
};

function createHarness(taskOverrides = {}) {
    const defs = [
        { id: 'stage', type: 'single', options: [{ id: 'old', name: '旧阶段' }, { id: 'new', name: '新阶段' }] },
        { id: 'labels', type: 'multi', options: [{ id: 'a', name: '标签甲' }, { id: 'b', name: '标签乙' }] },
        { id: 'notes', type: 'text' },
        { id: 'delivery', type: 'date' },
    ];
    const original = {
        id: 'task-a', root_id: 'doc-a', content: 'Task', children: [],
        customFieldValues: { stage: 'old', labels: ['a'], notes: '原备注' },
        __customFieldRawValues: { stage: '旧阶段', labels: '标签甲', notes: '原备注' },
        __tmLoadedAllCustomFields: true,
        ...taskOverrides,
    };
    const mirrors = Array.from({ length: 3 }, () => clone(original));
    const context = vm.createContext({
        console, Map, Set, queueMicrotask: () => {},
        state: {
            flatTasks: { 'task-a': mirrors[0] },
            taskTree: [{ id: 'doc-a', tasks: [mirrors[1]] }],
            filteredTasks: [mirrors[2]], otherBlocks: [],
        },
        SettingsStore: { data: {} },
        MetaStore: { set() {} },
        __tmNormalizeTaskBackgroundColor: (value) => ['pink', 'amber', 'teal', 'blue', 'purple'].includes(String(value || '')) ? String(value) : '',
        __tmGetTaskBackgroundColor: (task) => String(task?.taskBackgroundColor || task?.task_background_color || ''),
        __tmGetCustomFieldDefs: () => defs,
        __tmGetCustomFieldDefMap: () => new Map(defs.map((field) => [field.id, field])),
        __tmBuildCustomFieldOptionRuntime: () => ({ pathById: new Map() }),
    });
    for (const name of [
        '__tmHashTaskSnapshotText', '__tmFindCustomFieldOption', '__tmNormalizeCustomFieldValue', '__tmSerializeCustomFieldValue',
        '__tmGetTaskCustomFieldRawValues', '__tmNormalizeTaskCustomFieldValues',
    ]) vm.runInContext(extract(stores, name), context);
    for (const name of ['__tmNormalizeQueueTaskValue', '__tmApplyQueuedTaskFieldPatchToTask']) {
        vm.runInContext(extract(services, name), context);
    }
    vm.runInContext(runtime, context);
    const store = context.__tmTaskStore;
    store.replaceFlat(context.state.flatTasks, { authoritative: true, mergeOtherBlocks: false });
    const mutate = (phase, patch, extra = {}) => store.applyMutation({
        type: 'taskPatch', taskId: original.id, opId: 'edit-custom-field', phase, patch, ...extra,
    });
    const readAfterNormalization = (task) => clone(context.__tmNormalizeTaskCustomFieldValues(
        context.__tmGetTaskCustomFieldRawValues(task), task.customFieldValues,
    ));
    return { context, store, mirrors, original, mutate, readAfterNormalization };
}

function createHydrationHarness() {
    const h = createHarness({ customFieldValues: {}, __customFieldRawValues: {}, __tmLoadedAllCustomFields: false });
    const saves = [];
    Object.assign(h.context, {
        MetaStore: { get: () => null, applyToTask() {} },
        __tmCollectVisibleListTasks: () => [h.mirrors[0]],
        __tmMergeLocalTaskPatchIntoTask() {},
        __tmInvalidateFilteredTaskDerivedStateCache() {},
        __tmTaskSnapshotService: { schedulePersist: (options) => saves.push({ options, tree: clone(h.context.state.taskTree) }) },
        __tmAttachCustomFieldAttrsToTasks: async (tasks) => {
            for (const task of tasks) {
                task.__customFieldRawValues = { stage: '新阶段', labels: '标签乙', notes: '补读的备注' };
                task.__tmLoadedCustomFieldIds = ['stage', 'labels', 'notes'];
            }
            return { queryComplete: true, cacheMissCount: tasks.length, hostAssignedCount: tasks.length };
        },
    });
    h.context.state.viewMode = 'list';
    for (const name of ['__tmStableSettingsJsonValue', '__tmNormalizeCustomFieldIdList', '__tmHasLoadedCustomFields', '__tmHydrateMissingRuntimeCustomFields', '__tmHydrateVisibleListCustomFields']) {
        vm.runInContext(extract(stores, name), h.context);
    }
    return { ...h, saves };
}

function createAggregateHarness() {
    const h = createHydrationHarness();
    const database = new DatabaseSync(':memory:');
    database.exec('CREATE TABLE attributes (block_id TEXT, name TEXT, value TEXT)');
    const insert = database.prepare('INSERT INTO attributes VALUES (?, ?, ?)');
    const docs = Array.from({ length: 3 }, (_, i) => ({ id: `20261028000000-doc000${i}`, tasks: [] }));
    const tasks = Array.from({ length: 450 }, (_, i) => {
        const task = { id: `20261028000000-${String(i).padStart(7, '0')}`, root_id: docs[i % 3].id, children: [], customFieldValues: {} };
        docs[i % 3].tasks.push(task);
        insert.run(task.id, 'custom-stage', '新阶段');
        insert.run(task.id, 'custom-labels', '标签乙');
        insert.run(task.id, 'custom-notes', `任务备注 ${i}`);
        return task;
    });
    h.context.state.taskTree = docs;
    h.context.state.filteredTasks = tasks;
    h.context.state.activeDocId = '__tm_doc_tab_group__:project';
    h.context.state.openToken = 1;
    h.context.state.__tmLoadedDocIdsForTasks = docs.map((doc) => doc.id);
    h.store.replaceFlat(Object.fromEntries(tasks.map((task) => [task.id, task])), { authoritative: true, mergeOtherBlocks: false });
    const queries = [];
    Object.assign(h.context, {
        API: { call: async (_url, { stmt }) => {
            queries.push(stmt);
            // SiYuan adds its configured search limit when SQL has no outer LIMIT.
            const hasLimit = /\bLIMIT\s+\d+\s*$/i.test(stmt);
            return { code: 0, data: database.prepare(hasLimit ? stmt : `${stmt} LIMIT 64`).all() };
        } },
        __tmCustomFieldAttrValueCache: new Map(),
        __tmParseVersionNumber: (value) => Number(value) || 0,
        __tmBuildCustomFieldAttrStorageKey: (value) => `custom-${value}`,
    });
    for (const name of ['__tmQueryCustomFieldAttrRowsByTaskIds', '__tmAttachCustomFieldAttrsToTasks']) {
        vm.runInContext(extract(stores, name), h.context);
    }
    return { ...h, tasks, docs, queries, database };
}

test('all tabs reads every custom value across 450 tasks despite the host default SQL row limit', async () => {
    const h = createAggregateHarness();
    try {
        const result = await h.context.__tmAttachCustomFieldAttrsToTasks(h.tasks, { fieldIds: ['stage', 'labels', 'notes'], forceFresh: true });
        assert.equal(result.queryComplete, true);
        for (const [i, task] of h.tasks.entries()) {
            assert.deepEqual(clone(task.__customFieldRawValues), { stage: '新阶段', labels: '标签乙', notes: `任务备注 ${i}` });
        }
    } finally { h.database.close(); }
});

test('a forced subset does not renew the full-read receipt for other fields', async () => {
    const h = createAggregateHarness();
    try {
        const id = h.tasks[0].id;
        const read = opts => h.context.__tmQueryCustomFieldAttrRowsByTaskIds([id], opts);
        await read();
        h.database.prepare("UPDATE attributes SET value = '' WHERE block_id = ? AND name = 'custom-notes'").run(id);
        await read({ fieldIds: ['stage'], forceFresh: true });
        const stage = await read({ fieldIds: ['stage'] });
        assert.equal(stage.cacheHitCount, 1);
        assert.deepEqual(clone(stage.valueMapByTaskId.get(id)), { stage: '新阶段' });
        const notes = await read({ fieldIds: ['notes'] });
        assert.equal(notes.hostQueryCount, 1);
        assert.equal(notes.valueMapByTaskId.get(id).notes, '');
        const all = await read();
        assert.equal(all.hostQueryCount, 1);
        assert.equal(all.valueMapByTaskId.get(id).notes, '');
        assert.equal((await read()).cacheHitCount, 1);
    } finally { h.database.close(); }
});

test('an expired or different-version full read cannot cover a new partial read', async () => {
    for (const reset of ['expire', 'version']) {
        const h = createAggregateHarness();
        try {
            const id = h.tasks[0].id;
            const read = opts => h.context.__tmQueryCustomFieldAttrRowsByTaskIds([id], opts);
            await read();
            if (reset === 'expire') h.context.__tmCustomFieldAttrValueCache.get(id).t -= 21000;
            else h.context.SettingsStore.data.customFieldDefsVersion = 2;
            await read({ fieldIds: ['stage'] });
            const rest = await read({ fieldIds: ['notes'] });
            assert.equal(rest.hostQueryCount, 1, reset);
            assert.equal(rest.valueMapByTaskId.get(id).notes, '任务备注 0');
        } finally { h.database.close(); }
    }
});

test('missing field coverage with identical values updates receipts without another projection', async () => {
    const h = createAggregateHarness();
    try {
        let projections = 0;
        h.context.state.viewMode = 'checklist';
        Object.assign(h.context, {
            __tmBuildRuntimeCustomFieldLoadPlan: () => ({ bulkFieldIds: ['stage'] }),
            __tmProbeCurrentGroupTaskFreshness: async () => ({ status: 'unchanged' }),
            __tmRecomputeTaskProjection() { projections++; },
        });
        vm.runInContext(extract(foundation, '__tmVerifyCachedTaskScope'), h.context);
        await h.context.__tmVerifyCachedTaskScope();
        assert.equal(projections, 1);
        for (const task of h.tasks) task.__tmLoadedCustomFieldIds = [];
        const repaired = await h.context.__tmVerifyCachedTaskScope();
        assert.equal(repaired.complete, true);
        assert.equal(repaired.changed, false);
        assert.ok(h.tasks.every(task => task.__tmLoadedCustomFieldIds.includes('stage')));
        assert.equal(projections, 1);
        assert.equal(h.saves.length, 1);
    } finally { h.database.close(); }
});

test('an empty custom field round-trips through a compact snapshot and bulk repair without a visible change', async () => {
    const h = createAggregateHarness();
    try {
        const c = h.context;
        Object.assign(c, {
            __tmGetTaskMetaAttrReadKeys: () => [],
            __tmNormalizeTaskRepeatRule: () => ({}), __tmNormalizeTaskRepeatState: () => ({}),
            __tmNormalizeTaskRepeatHistory: () => [],
            __TM_TASK_REPEAT_RULE_ATTR: 'rule', __TM_TASK_REPEAT_STATE_ATTR: 'state', __TM_TASK_REPEAT_HISTORY_ATTR: 'history',
        });
        vm.runInContext(stores.slice(stores.indexOf('    function __tmCloneTaskSnapshotValue('),
            stores.indexOf('    function __tmHydrateTaskSnapshotDocForRuntime(')), c);
        vm.runInContext(read('09-task-field-schema.js'), c);
        vm.runInContext(extract(stores, '__tmStableSettingsJsonValue'), c);
        vm.runInContext(extract(loader, 'buildVerifyTaskFieldSignature'), c);
        vm.runInContext(extract(foundation, '__tmGetVisibleTaskFingerprint'), c);
        h.database.exec('DELETE FROM attributes');
        const task = h.tasks[0];
        const packed = c.__tmCompactTaskSnapshotTaskForStore(task);
        assert.equal(packed.customFieldValues, undefined);
        delete task.customFieldValues;
        Object.assign(task, c.__tmHydrateTaskSnapshotTaskForRuntime(clone(packed)));
        c.state.filteredTasks = [task];
        const before = c.__tmGetVisibleTaskFingerprint();
        assert.ok(before);
        const result = await c.__tmHydrateMissingRuntimeCustomFields(['stage'], { tasks: [task] });
        assert.equal(result.changedTaskCount, 0);
        assert.deepEqual(clone(task.customFieldValues), {});
        assert.equal(c.__tmGetVisibleTaskFingerprint(), before);
        assert.equal(h.saves.length, 0);
        const rawOnly = { ...task, customFieldValues: undefined, __customFieldRawValues: { stage: 'old' } };
        assert.notEqual(c.buildVerifyTaskFieldSignature(rawOnly), c.buildVerifyTaskFieldSignature(task));
        assert.equal(c.buildVerifyTaskFieldSignature({ ...rawOnly, customFieldValues: {} }), c.buildVerifyTaskFieldSignature(task));
    } finally { h.database.close(); }
});

test('a stale visible copy is repaired and counted once even when the flat index already has the right values', async () => {
    const h = createHydrationHarness();
    h.context.__tmAttachCustomFieldAttrsToTasks = async ([task]) => {
        task.__customFieldRawValues = { stage: 'new', labels: ['b'] };
        return { queryComplete: true };
    };
    h.mirrors[0].customFieldValues = { labels: ['b'], stage: 'new' };
    h.mirrors[1].customFieldValues = { stage: 'new', labels: ['b'] };
    h.mirrors[2].customFieldValues = { stage: 'old' };
    const result = await h.context.__tmHydrateMissingRuntimeCustomFields(['stage', 'labels']);
    assert.equal(result.changedTaskCount, 1);
    assert.deepEqual(clone(h.mirrors[2].customFieldValues), { stage: 'new', labels: ['b'] });
    assert.equal(h.saves.length, 1);
    h.mirrors[0].customFieldValues = { labels: ['b'], stage: 'new' };
    const retry = await h.context.__tmHydrateMissingRuntimeCustomFields(['stage', 'labels'], { forceFresh: true });
    assert.equal(retry.changedTaskCount, 0, 'key order must not cause another refresh');
    assert.equal(h.saves.length, 1);
});

test('invalidated bulk repairs stop after the active SQL chunk and cannot populate the field cache', async () => {
    for (const change of ['switch', 'write']) {
        const h = createAggregateHarness();
        try {
            const call = h.context.API.call;
            let current = true;
            h.context.API.call = async (...args) => {
                const result = await call(...args);
                if (change === 'switch') current = false;
                else h.store.acceptAuthoritative([{ id: h.tasks[0].id, root_id: h.tasks[0].root_id, priority: 'high' }]);
                return result;
            };
            const result = await h.context.__tmHydrateMissingRuntimeCustomFields(['stage'], { isCurrent: () => current });
            assert.equal(result.queryComplete, false);
            assert.equal(h.queries.length, 1);
            assert.equal(h.context.__tmCustomFieldAttrValueCache.size, 0);
            assert.equal(h.saves.length, 0);
            assert.ok(h.tasks.every(task => !task.__tmLoadedCustomFieldIds));
        } finally { h.database.close(); }
    }
});

test('all tabs repairs an unchanged but incomplete cached scope without clicking a task row', async () => {
    const h = createAggregateHarness();
    try {
        h.context.state.viewMode = 'checklist';
        Object.assign(h.context, {
            __tmBuildRuntimeCustomFieldLoadPlan: () => ({ bulkFieldIds: ['stage', 'labels', 'notes'], deferredListFieldIds: [] }),
            __tmProbeCurrentGroupTaskFreshness: async () => ({ status: 'unchanged' }),
            __tmRecomputeTaskProjection() {},
        });
        vm.runInContext(extract(foundation, '__tmVerifyCachedTaskScope'), h.context);
        const result = await h.context.__tmVerifyCachedTaskScope();
        assert.equal(result.complete, true);
        assert.equal(result.changed, true, 'unchanged block timestamps do not prove cached fields are complete');
        assert.equal(h.tasks.filter((task) => h.store.getProjected(task.id).customFieldValues.stage === 'new').length, 450);
        assert.equal(h.saves.length, 1);
        const reads = h.queries.length;
        assert.equal((await h.context.__tmVerifyCachedTaskScope()).changed, false);
        assert.equal(h.queries.length, reads, 'a complete scope must not repeat the bulk read');
    } finally { h.database.close(); }
});

test('custom field hydration compares against pre-read values if authoritative acceptance updates live tasks', async () => {
    const h = createAggregateHarness();
    try {
        let invalidations = 0;
        h.context.__tmInvalidateFilteredTaskDerivedStateCache = () => { invalidations++; };
        const accept = h.store.acceptAuthoritative;
        h.store.acceptAuthoritative = (patches, options) => {
            patches.forEach((patch) => {
                const task = h.context.state.flatTasks[patch.id];
                if (task) task.customFieldValues = { ...patch.customFieldValues };
            });
            return accept(patches, options);
        };
        const result = await h.context.__tmHydrateMissingRuntimeCustomFields(['stage', 'labels', 'notes']);
        assert.equal(result.changedTaskCount, 450);
        assert.deepEqual(Array.from(result.changedDocIds).sort(), h.docs.map(doc => doc.id).sort());
        assert.equal(invalidations, 1);
        assert.equal(h.saves.length, 1);
    } finally { h.database.close(); }
});

for (const [scope, viewMode] of ['all', 'document-group', 'tab-group'].flatMap((scope) =>
    ['checklist', 'list', 'timeline', 'kanban', 'whiteboard'].map((mode) => [scope, mode]))) {
test(`${scope} all-tabs ${viewMode} repairs cached fields without row clicks`, async () => {
    const h = createAggregateHarness();
    try {
        const work = [];
        let repaints = 0;
        class Element {}
        Object.assign(h.context, {
            Element, HTMLElement: Element, window: {},
            setTimeout: (run) => { work.push(run); return work.length; }, clearTimeout() {},
            __tmScheduleIdleTask: (run) => work.push(run),
            __tmFindDocTabCustomGroupById: () => ({ id: 'project' }),
            __tmGetDocTabCustomGroupDocIdSet: () => new Set(h.docs.map((doc) => doc.id)),
            __TM_DOC_TAB_CUSTOM_GROUP_ACTIVE_PREFIX: '__tm_doc_tab_group__:',
            __TM_CUSTOM_FIELD_COLUMN_PREFIX: 'cf:',
            __tmResolveDocTabSwitchTarget: (docId) => docId,
            __tmMarkContextInteractionQuiet() {}, recalcStats() {},
            __tmApplyCurrentContextViewProfile: async () => ({ customFieldReloadNeeded: false }),
            __tmCollectVisibleListTasks: () => h.tasks,
            __tmNormalizePriorityCustomFieldDelta: () => ({}),
            __tmNormalizeCompactChecklistMetaFields: (values) => values || [],
            __tmGetTaskCardFieldList: () => ['customField:stage', 'customField:labels', 'customField:notes'],
            __tmGetTimelineColumnOrder: () => ['customField:stage', 'customField:labels', 'customField:notes'],
            __tmProbeCurrentGroupTaskFreshness: async () => ({ status: 'unchanged' }),
            __tmRecomputeTaskProjection() {},
            __tmScheduleRender() {},
            __tmTryRestoreCurrentDocTabViewSnapshot: async () => ({ restored: true }),
            __tmShouldDeferMainViewRefreshForActiveScroll: () => false,
            __tmRerenderCurrentViewInPlace: () => { repaints += 1; return true; },
        });
        h.context.__tmClearChecklistDetailOutsideCurrentDocumentScope = () => {};
        h.context.state.viewMode = viewMode;
        h.context.state.activeDocId = h.docs[0].id;
        h.context.state.__tmCacheFirstPaintNeedsVerify = false;
        h.context.SettingsStore.data.currentGroupId = scope === 'all' ? 'all' : 'project';
        h.context.SettingsStore.data.columnOrder = viewMode === 'list' ? ['customField:stage', 'customField:labels', 'customField:notes'] : [];
        h.context.SettingsStore.data.desktopChecklistCompactMetaFields = ['customField:stage', 'customField:labels'];
        h.context.state.modal = new Element();
        vm.runInContext(read('09-task-field-schema.js'), h.context);
        vm.runInContext(extract(stores, '__tmStableSettingsJsonValue'), h.context);
        vm.runInContext(extract(loader, 'buildVerifyTaskFieldSignature'), h.context);
        for (const name of ['__tmNormalizeCustomFieldId', '__tmParseCustomFieldColumnKey', '__tmCollectCustomFieldLoadPlan', '__tmBuildRuntimeCustomFieldLoadPlan']) {
            vm.runInContext(extract(stores, name), h.context);
        }
        for (const name of ['__tmGetVisibleTaskFingerprint', '__tmBuildDocTabCustomGroupActiveId', '__tmVerifyCachedTaskScope', '__tmScheduleSilentCacheVerifyAfterFirstPaint']) {
            vm.runInContext(extract(foundation, name), h.context);
        }
        const method = scope === 'tab-group' ? 'tmSwitchDocTabCustomGroup' : 'tmSwitchDoc';
        const start = foundation.indexOf(`    window.${method} =`);
        const end = foundation.indexOf('\n    };', start);
        vm.runInContext(foundation.slice(start, end + 7), h.context);
        await h.context.window[method](scope === 'tab-group' ? 'project' : 'all');
        assert.ok(work.length, 'snapshot-only tab switches must schedule a coverage check');
        while (work.length) await work.shift()();
        assert.equal(h.tasks.filter((task) => h.store.getProjected(task.id).customFieldValues.stage === 'new').length, 450);
        assert.equal(repaints, 1);
        assert.equal(h.context.state.__tmCacheFirstPaintNeedsVerify, false);
        const reads = h.queries.length;
        await h.context.window[method](scope === 'tab-group' ? 'project' : 'all');
        while (work.length) await work.shift()();
        assert.equal(h.queries.length, reads, 'returning to a complete aggregate must not reread custom attributes');
        assert.equal(repaints, 1, 'an unchanged aggregate must not repaint during verification');
    } finally { h.database.close(); }
});
}

test('document group snapshot verification repairs custom fields even when all document stamps match', async () => {
    const h = createAggregateHarness();
    try {
        const work = [];
        let repaints = 0;
        class Element {}
        Object.assign(h.context, {
            Element, HTMLElement: Element,
            setTimeout: (run) => { work.push(run); return work.length; }, clearTimeout() {},
            __tmScheduleIdleTask: (run) => work.push(run),
            __tmGetBackgroundRefreshGateMeta: () => ({ allowRun: true }),
            __tmSyncRemoteDocGroupSettingsIfNeeded: async () => false,
            __tmProbeCurrentGroupTaskFreshness: async () => ({ status: 'unchanged' }),
            __tmBuildRuntimeCustomFieldLoadPlan: () => ({ bulkFieldIds: ['stage', 'labels', 'notes'], deferredListFieldIds: [] }),
            __tmRecomputeTaskProjection() {}, recalcStats() {},
            __tmRerenderCurrentViewInPlace: () => { repaints += 1; return true; },
        });
        h.context.state.viewMode = 'checklist';
        h.context.state.activeDocId = 'all';
        h.context.state.modal = new Element();
        h.context.SettingsStore.data.currentGroupId = 'project';
        for (const name of ['__tmVerifyCachedTaskScope', '__tmScheduleDocGroupSwitchVerifyAfterFirstPaint']) {
            vm.runInContext(extract(foundation, name), h.context);
        }
        h.context.__tmScheduleDocGroupSwitchVerifyAfterFirstPaint();
        while (work.length) await work.shift()();
        assert.equal(h.tasks.filter((task) => h.store.getProjected(task.id).customFieldValues.stage === 'new').length, 450);
        assert.equal(repaints, 1);
    } finally { h.database.close(); }
});

test('switch verification checkpoints only repaired index documents and never a failed or superseded read', async () => {
    const h = createAggregateHarness();
    try {
        const work = [];
        const writes = [];
        const fresh = new Map(h.docs.map(doc => [doc.id, { exists: true, taskCount: doc.tasks.length }]));
        Object.assign(h.context, {
            setTimeout: run => work.push(run), clearTimeout() {}, __tmScheduleIdleTask: run => work.push(run),
            __tmGetBackgroundRefreshGateMeta: () => ({ allowRun: true }),
            __tmSyncRemoteDocGroupSettingsIfNeeded: async () => false,
            __tmProbeCurrentGroupTaskFreshness: async () => ({ status: 'unchanged', docFreshnessMap: fresh }),
            __tmBuildRuntimeCustomFieldLoadPlan: () => ({ bulkFieldIds: ['stage'], deferredListFieldIds: [] }),
            __tmRecomputeTaskProjection() {}, recalcStats() {}, __tmRenderPreservingCalendarSideDock() {},
            __tmSchedulePersistTaskIndex: opts => writes.push(opts),
        });
        h.context.state.activeDocId = 'all';
        h.context.state.viewMode = 'kanban';
        h.context.SettingsStore.data.currentGroupId = 'project';
        for (const name of ['__tmVerifyCachedTaskScope', '__tmScheduleDocGroupSwitchVerifyAfterFirstPaint']) {
            vm.runInContext(extract(foundation, name), h.context);
        }
        // One document has an older index with missing values. The other two already display the right stage.
        for (const task of h.tasks) {
            if (task.root_id !== h.docs[1].id) task.customFieldValues = { stage: 'new' };
        }
        const run = async () => {
            h.context.__tmScheduleDocGroupSwitchVerifyAfterFirstPaint({ persistVerifiedIndex: true });
            while (work.length) await work.shift()();
        };
        const attach = h.context.__tmAttachCustomFieldAttrsToTasks;
        h.context.__tmAttachCustomFieldAttrsToTasks = async () => ({ queryComplete: false });
        await run();
        assert.equal(writes.length, 0);
        h.context.__tmAttachCustomFieldAttrsToTasks = async (...args) => {
            const result = await attach(...args);
            h.context.state.openToken++;
            return result;
        };
        await run();
        assert.equal(writes.length, 0);
        h.context.__tmAttachCustomFieldAttrsToTasks = attach;
        await run();
        assert.equal(writes.length, 1);
        assert.deepEqual(Array.from(writes[0].docIds), [h.docs[1].id]);
        assert.equal(writes[0].taskCountMap.get(h.docs[1].id), 150);
        await run();
        assert.equal(writes.length, 1, 'unchanged fields must not trigger another index save');
    } finally { h.database.close(); }
});

test('truncated attribute queries never mark omitted task fields as loaded', async () => {
    const h = createAggregateHarness();
    try {
        const call = h.context.API.call;
        h.context.API.call = async (...args) => ({ ...(await call(...args)), truncated: true });
        const result = await h.context.__tmAttachCustomFieldAttrsToTasks(h.tasks, { fieldIds: ['stage', 'labels', 'notes'] });
        assert.equal(result.queryComplete, false);
        assert.equal(h.tasks.some((task) => task.__tmLoadedCustomFieldIds?.length), false);
        assert.equal(h.context.__tmCustomFieldAttrValueCache.size, 0);
    } finally { h.database.close(); }
});

test('switching the all-tabs context during field repair discards the old result', async () => {
    const h = createAggregateHarness();
    try {
        Object.assign(h.context, {
            __tmBuildRuntimeCustomFieldLoadPlan: () => ({ bulkFieldIds: ['stage'], deferredListFieldIds: [] }),
            __tmProbeCurrentGroupTaskFreshness: async () => ({ status: 'unchanged' }),
            __tmRecomputeTaskProjection() {},
        });
        vm.runInContext(extract(foundation, '__tmVerifyCachedTaskScope'), h.context);
        const attach = h.context.__tmAttachCustomFieldAttrsToTasks;
        h.context.__tmAttachCustomFieldAttrsToTasks = async (...args) => {
            const result = await attach(...args);
            h.context.state.activeDocId = h.docs[0].id;
            return result;
        };
        const result = await h.context.__tmVerifyCachedTaskScope();
        assert.equal(result.complete, false);
        assert.equal(h.tasks.some((task) => h.store.getProjected(task.id).customFieldValues.stage), false);
        assert.equal(h.saves.length, 0);
    } finally { h.database.close(); }
});

test('deferred table fields reach projected reads, every task mirror and the next snapshot', async () => {
    const h = createHydrationHarness();
    await h.context.__tmHydrateVisibleListCustomFields(['stage', 'labels', 'notes']);
    const expected = { stage: 'new', labels: ['b'], notes: '补读的备注' };
    assert.deepEqual(clone(h.store.getProjected('task-a').customFieldValues), expected);
    for (const task of h.mirrors) assert.deepEqual(clone(task.customFieldValues), expected);
    assert.equal(h.saves.length, 1, 'a read after the initial snapshot save must schedule another save');
    assert.deepEqual(h.saves[0].tree[0].tasks[0].customFieldValues, expected);
    await h.context.__tmHydrateVisibleListCustomFields(['stage', 'labels', 'notes']);
    assert.equal(h.saves.length, 1, 'unchanged cache reads must not keep rewriting the snapshot');
});

test('failed and superseded table field reads cannot publish partial fields or schedule snapshots', async () => {
    for (const superseded of [false, true]) {
        const h = createHydrationHarness();
        h.context.__tmAttachCustomFieldAttrsToTasks = async (tasks) => {
            tasks[0].__customFieldRawValues = { stage: 'new' };
            if (superseded) h.mutate('local', { customFieldValues: { stage: 'old' } });
            return { queryComplete: superseded, cacheMissCount: 1 };
        };
        const result = await h.context.__tmHydrateVisibleListCustomFields(['stage']);
        assert.equal(result.queryComplete, false);
        assert.equal(h.mirrors[0].__customFieldRawValues.stage, superseded ? '旧阶段' : undefined);
        assert.equal(h.saves.length, 0);
    }
});

test('a deferred field read retries once after a concurrent task update invalidates its result', async () => {
    const h = createHydrationHarness();
    const timers = [];
    let refreshed = 0;
    Object.assign(h.context, {
        setTimeout: (callback) => { timers.push(callback); return timers.length; },
        clearTimeout() {},
        __tmShouldDeferTaskFieldRefreshWork: () => false,
        __tmShouldDeferMainViewRefreshForActiveScroll: () => false,
        __tmScheduleViewRefresh: () => { refreshed += 1; },
    });
    h.context.state.deferredListCustomFieldIds = ['stage', 'labels', 'notes'];
    vm.runInContext(extract(foundation, '__tmScheduleListAutoLoadMoreHydration'), h.context);
    const attach = h.context.__tmAttachCustomFieldAttrsToTasks;
    let reads = 0;
    h.context.__tmAttachCustomFieldAttrsToTasks = async (...args) => {
        const result = await attach(...args);
        if (++reads === 1) h.mutate('local', { priority: 'high' });
        return result;
    };
    assert.equal(h.context.__tmScheduleListAutoLoadMoreHydration(), true);
    await timers.shift()();
    assert.equal(h.saves.length, 0);
    assert.equal(timers.length, 1, 'a superseded read must get another chance without requiring a click');
    await timers.shift()();
    assert.equal(h.store.getProjected('task-a').customFieldValues.stage, 'new');
    assert.equal(refreshed, 1);
});

test('a freshly cleared custom field stays cleared in projected reads and snapshots', async () => {
    const h = createHydrationHarness();
    h.mutate('local', { customFieldValues: { stage: 'old' } });
    h.context.__tmAttachCustomFieldAttrsToTasks = async (tasks, options) => {
        assert.equal(options.forceFresh, true, 'an explicit refresh must bypass the attribute cache');
        tasks[0].__customFieldRawValues = { stage: '' };
        tasks[0].__tmLoadedCustomFieldIds = ['stage'];
        return { queryComplete: true, cacheMissCount: 1 };
    };
    await h.context.__tmHydrateVisibleListCustomFields(['stage'], { forceFresh: true });
    assert.equal(h.readAfterNormalization(h.store.getProjected('task-a')).stage, undefined);
    assert.equal(h.saves[0].tree[0].tasks[0].customFieldValues.stage, undefined);
});

test('checklist detail attribute hydration updates the confirmed data used on the next render', async () => {
    for (const useProjected of [true, false]) {
        const h = createHydrationHarness();
        h.context.state.viewMode = 'checklist';
        Object.assign(h.context, {
            __tmIsTaskDetailWhiteboardSnapshotTask: () => false,
            __tmGetTaskDetailRemarkRaw: (task) => task.remark || '',
            __tmTaskHasOwnHeadingContextFields: () => true,
            normalizeTaskFields: (task) => {
                task.customFieldValues = h.context.__tmNormalizeTaskCustomFieldValues(h.context.__tmGetTaskCustomFieldRawValues(task));
            },
        });
        loadFieldDiff(h.context);
        const fieldPatch = {}, notifications = [];
        h.context.__tmRefreshTaskFieldsAcrossViews = (id, patch) => notifications.push([id, clone(patch)]);
        vm.runInContext(extract(list, '__tmCacheTaskInState'), h.context);
        vm.runInContext(extract(detail, '__tmEnsureTaskDetailFieldAttrs'), h.context);
        const sourceTask = useProjected ? h.store.getProjected('task-a') : h.mirrors[0];
        await h.context.__tmEnsureTaskDetailFieldAttrs(sourceTask, { force: true, fieldPatch });
        assert.equal(fieldPatch.customFieldValues.stage, 'new');
        assert.deepEqual(notifications, [['task-a', clone(fieldPatch)]]);
        assert.equal(h.store.getProjected('task-a').customFieldValues.stage, 'new');
        assert.equal(h.saves.length, 1);
        assert.equal(h.saves[0].tree[0].tasks[0].customFieldValues.stage, 'new');
    }
});

test('saved custom fields survive JSON storage and replace the old baseline when reopened', async () => {
    const h = createHydrationHarness();
    Object.assign(h.context, {
        __TM_TASK_REPEAT_RULE_ATTR: 'custom-repeat-rule',
        __TM_TASK_REPEAT_STATE_ATTR: 'custom-repeat-state',
        __TM_TASK_REPEAT_HISTORY_ATTR: 'custom-repeat-history',
        __tmGetTaskMetaAttrReadKeys: () => [],
        __tmNormalizeTaskRepeatRule: (value) => value || { enabled: false, type: 'none' },
        __tmNormalizeTaskRepeatState: (value) => value || {},
        __tmNormalizeTaskRepeatHistory: (value) => value || [],
        __tmNormalizeTaskSnapshotDocIds: (ids) => [...new Set(ids)].sort(),
        __tmGetTaskCountCoverageStatus: () => ({ ok: true }),
        __tmGetTaskSnapshotTaskCountCoverage: (_docIds, flatTasks) => ({
            physicalTaskCount: Object.keys(flatTasks || {}).length,
            coverage: { ok: true },
        }),
        __tmMergeLocalTaskPatchIntoTaskTree() {},
    });
    for (const name of [
        '__tmCloneTaskSnapshotValue', '__tmIsTaskSnapshotMeaningfulValue',
        '__tmSnapshotPickFirstValue', '__tmSnapshotPickBooleanTrue',
        '__tmSnapshotNormalizeTaskRepeatRuleForStore', '__tmSnapshotNormalizeTaskRepeatStateForStore',
        '__tmSnapshotNormalizeTaskRepeatHistoryForStore', '__tmSnapshotNormalizeTaskCustomFieldsForStore',
        '__tmCompactTaskSnapshotTaskForStore', '__tmHydrateTaskSnapshotTaskForRuntime',
        '__tmBuildFlatTasksFromTaskSnapshotTree', '__tmReplaceFlatTasksThroughTaskStore',
        '__tmRestoreTaskSnapshotIntoState',
    ]) vm.runInContext(extract(stores, name), h.context);
    await h.context.__tmHydrateVisibleListCustomFields(['stage', 'labels', 'notes']);
    const saved = clone({ fieldReadKey: h.store.fieldReadKey(), docIds: ['doc-a'], taskTree: [{ id: 'doc-a', tasks: [
        h.context.__tmCompactTaskSnapshotTaskForStore(h.saves[0].tree[0].tasks[0]),
    ] }] });
    h.store.replaceFlat({ 'task-a': clone(h.original) }, { authoritative: true, mergeOtherBlocks: false });
    assert.deepEqual(clone(h.store.getProjected('task-a').customFieldValues), {});
    saved.taskTree[0].tasks.forEach(h.context.__tmHydrateTaskSnapshotTaskForRuntime);
    assert.ok(h.context.__tmRestoreTaskSnapshotIntoState(saved));
    assert.deepEqual(clone(h.store.getProjected('task-a').customFieldValues), {
        stage: 'new', labels: ['b'], notes: '补读的备注',
    });
    h.context.SettingsStore.data.taskMetaAttrKeys = { priority: 'custom-other-priority' };
    assert.equal(h.context.__tmRestoreTaskSnapshotIntoState(saved), null, 'same blocks no longer prove mapped attributes');
});

test('a date edit and clear survive refresh without changing the schedule or other fields', () => {
    const h = createHarness({ startDate: '2026-12-20' });
    for (const delivery of ['2026-12-15', '']) {
        const patch = { customFieldValues: { delivery } };
        h.mutate('optimistic', patch);
        h.mutate('commit', patch);
        for (const task of h.mirrors) {
            assert.equal(h.readAfterNormalization(task).delivery || '', delivery);
            assert.equal(task.__customFieldRawValues.delivery || '', delivery);
            assert.equal(task.startDate, '2026-12-20');
            assert.equal(task.customFieldValues.stage, 'old');
        }
    }
});

test('custom edits merge into every mounted task mirror and survive view normalization', () => {
    const h = createHarness();
    h.mutate('optimistic', { customFieldValues: { stage: 'new' } });
    for (const task of h.mirrors) {
        assert.deepEqual(clone(task.customFieldValues), { stage: 'new', labels: ['a'], notes: '原备注' });
        assert.equal(h.readAfterNormalization(task).stage, 'new', 'view switches must not restore the old raw attribute');
    }
});

test('projected custom values and raw attributes advance together without mutating the confirmed baseline', () => {
    const h = createHarness();
    h.mutate('optimistic', { customFieldValues: { stage: 'new', labels: ['a', 'b'], notes: '新备注' } });
    assert.deepEqual(h.readAfterNormalization(h.store.getProjected('task-a')), {
        stage: 'new', labels: ['a', 'b'], notes: '新备注',
    });
    h.mutate('rollback', {}, { inversePatch: h.original });
    assert.deepEqual(h.readAfterNormalization(h.store.getProjected('task-a')), h.original.customFieldValues);
});

test('confirmed field edits remain fresh when another view normalizes the task', () => {
    const h = createHarness();
    const patch = { customFieldValues: { stage: 'new', notes: '保存后的备注' } };
    h.mutate('optimistic', patch);
    h.mutate('commit', patch);
    assert.deepEqual(h.readAfterNormalization(h.store.getProjected('task-a')), {
        stage: 'new', labels: ['a'], notes: '保存后的备注',
    });
});

test('clearing custom fields does not resurrect old values during the next view render', () => {
    const h = createHarness();
    const patch = { customFieldValues: { stage: '', labels: [], notes: '' } };
    h.mutate('optimistic', patch);
    assert.deepEqual(h.readAfterNormalization(h.store.getProjected('task-a')), {});
    h.mutate('commit', patch);
    assert.deepEqual(h.readAfterNormalization(h.store.getProjected('task-a')), {});
    for (const task of h.mirrors) assert.deepEqual(h.readAfterNormalization(task), {});
});

test('checklist detail updates custom fields locally while preserving the active text draft', () => {
    const h = createHarness();
    class Element {}
    class TextArea extends Element {}
    const selectValue = new Element();
    const textarea = Object.assign(new TextArea(), { value: '正在编辑的草稿' });
    const panel = Object.assign(new Element(), {
        id: 'tmChecklistDetailPanel', dataset: { tmDetailTaskId: 'task-a' },
        querySelector: (selector) => {
            if (selector === '[data-tm-detail-custom-field="stage"] .tm-task-detail-custom-field-value') return selectValue;
            if (selector === 'textarea[data-tm-detail-custom-text-field="notes"]') return textarea;
            return null;
        },
    });
    Object.assign(h.context, {
        Element, HTMLElement: Element, HTMLTextAreaElement: TextArea,
        document: { activeElement: textarea },
        __tmTaskBoundary: { getTask: (id) => h.store.getProjected(id) },
        __tmIsTaskDetailRootUsable: () => true,
        __tmAreTaskDetailIdsEquivalent: (a, b) => a === b,
        __tmIsCustomFieldApplicableToTask: () => true,
        __tmBuildCustomFieldDisplayHtml: (_field, value) => value || '未设置',
    });
    vm.runInContext(extract(stores, '__tmGetTaskCustomFieldValue'), h.context);
    vm.runInContext(extract(detail, '__tmGetTaskDetailLocationDocName'), h.context);
    vm.runInContext(extract(detail, '__tmGetChecklistDetailTaskById'), h.context);
    vm.runInContext(extract(detail, '__tmPatchTaskDetailPanelInPlace'), h.context);
    const patch = { customFieldValues: { stage: 'new', notes: '其他视图的新备注' } };
    h.mutate('local', patch);
    assert.equal(h.context.__tmPatchTaskDetailPanelInPlace(panel, 'task-a', patch), true);
    assert.equal(selectValue.innerHTML, 'new');
    assert.equal(textarea.value, '正在编辑的草稿');
    h.context.document.activeElement = null;
    h.context.__tmPatchTaskDetailPanelInPlace(panel, 'task-a', patch);
    assert.equal(textarea.value, '其他视图的新备注');
    h.mutate('local', { customFieldValues: { stage: '' } });
    h.context.__tmPatchTaskDetailPanelInPlace(panel, 'task-a', { customFieldValues: { stage: '' } });
    assert.equal(selectValue.innerHTML, '未设置');
    h.mutate('local', { customFieldValues: { stage: 'new', notes: '' } });
    const applyAll = () => h.context.__tmPatchTaskDetailPanelInPlace(panel, 'task-a', { customFieldValues: true });
    assert.equal(applyAll(), true);
    assert.equal(selectValue.innerHTML, 'new');
    assert.equal(textarea.value, '', 'the cleared field is absent from the new values but is still mounted');
    h.context.document.activeElement = textarea;
    textarea.value = '保留草稿';
    applyAll();
    assert.equal(textarea.value, '保留草稿');
});

test('timeline custom field cells receive the same local patch as other views', () => {
    class Element {}
    const row = new Element();
    const modal = Object.assign(new Element(), { querySelector: () => row });
    const calls = [];
    const task = { id: 'task-a', customFieldValues: { stage: 'new' } };
    const context = vm.createContext({
        Element, HTMLElement: Element, CSS: { escape: (value) => value },
        state: { modal, viewMode: 'timeline' },
        __tmTaskStore: { getProjected: () => task },
        __tmDoesPatchAffectPriorityScore: () => false,
        __tmUpdateTaskCustomFieldsInDOM: (...args) => { calls.push(args); return true; },
    });
    const start = coordinator.indexOf('    const __tmViewControllers = {');
    const end = coordinator.indexOf('\n    };', start);
    assert.ok(start >= 0 && end > start);
    vm.runInContext(coordinator.slice(start, end + 7) + '\nthis.controllers = __tmViewControllers;', context);
    const patch = { customFieldValues: { stage: 'new' } };
    assert.equal(context.controllers.timeline.patchTask('task-a', patch), true);
    assert.deepEqual(calls, [[row, task, patch]]);
});

function loadFieldDiff(c) {
    vm.runInContext(read('09-task-field-schema.js'), c);
    for (const name of [
        '__tmTaskBlockScalarValue', '__tmTaskBlockStringValue', '__tmTaskBlockJsonValue',
        '__tmNormalizeTaskBlockMarkdownWithoutMarker', '__tmBuildTaskBlockVisibleDomPatch', '__tmCanApplyTaskBlockDomPatch',
    ]) vm.runInContext(extract(stores, name), c);
    c.__tmGetTaskAttachmentPaths = task => task.attachments || [];
}

test('single-block refresh detects field changes and clears before choosing a DOM-only update', () => {
    const { context: c } = createHarness();
    loadFieldDiff(c);
    c.state.viewMode = 'list';
    c.__tmDoesPatchAffectCurrentGroupOrOrder = () => false;
    const diff = c.__tmBuildTaskBlockVisibleDomPatch;
    const canPatch = patch => c.__tmCanApplyTaskBlockDomPatch('task-a', patch);
    const changes = {
        priority: 'high', customStatus: 'doing', milestone: true, pinned: true, allDayBottom: true,
        startDate: '2026-12-01', completionTime: '2026-12-15', customTime: '15:30', taskCompleteAt: '2026-12-15 15:30',
        taskDateColor: '#112233', taskBackgroundColor: 'pink', dateMode: 'rollup', duration: '45m', durationSource: 'manual',
        tomatoMinutes: 0, tomatoHours: 1, tomatoCount: 2, tomatoEstimateCount: 3, taskMarker: '/', remark: 'note',
        attachments: ['file'], attachmentMeta: { file: { title: 'renamed' } }, customFieldValues: { stage: 'new' },
    };
    for (const [field, value] of Object.entries(changes)) {
        const task = { [field]: value };
        assert.deepEqual(clone(diff({}, task)), task, field);
        assert.deepEqual(Object.keys(diff(task, {})), [field], 'clear ' + field);
        assert.deepEqual(clone(diff(task, clone(task))), {}, 'same ' + field);
    }
    assert.deepEqual(clone(diff({ custom_priority: 'high' }, { priority: 'high' })), {});
    assert.deepEqual(clone(diff({}, { pinned: false, milestone: false, allDayBottom: false })), {});
    assert.equal(diff({}, { repeatState: { count: 1 } }), null);
    assert.equal(canPatch({ customFieldValues: { stage: 'new' } }), false);
    assert.equal(canPatch({ priority: 'high' }), true);
    c.__tmDoesPatchAffectCurrentGroupOrOrder = () => true;
    assert.equal(canPatch({ priority: 'high' }), false);
});

test('reading a different custom field cannot confirm a pending edit, even when the host returns no row for it', async () => {
    const h = createHydrationHarness();
    const c = h.context;
    vm.runInContext(read('09-task-field-schema.js'), c);
    c.__tmMergeLocalTaskPatchIntoTask = task => Object.assign(task, h.store.projectRead(task));
    c.__tmAttachCustomFieldAttrsToTasks = async ([task]) => {
        task.__customFieldRawValues = { ...task.__customFieldRawValues, notes: '已确认' };
        task.__tmLoadedCustomFieldIds = ['notes'];
        return { queryComplete: true };
    };
    h.mutate('optimistic', { customFieldValues: { stage: 'new' } });
    await c.__tmHydrateMissingRuntimeCustomFields(['notes']);
    assert.deepEqual(clone(h.store.getProjected('task-a').customFieldValues), { stage: 'new', notes: '已确认' });
    assert.deepEqual(clone(h.store.getConfirmed('task-a').customFieldValues), { notes: '已确认' });
    h.mutate('rollback', {}, { inversePatch: { customFieldValues: { stage: '' } } });
    assert.deepEqual(clone(h.store.getProjected('task-a').customFieldValues), { notes: '已确认' });
});

test('field remapping during a freshness probe invalidates verification without publishing old values', async () => {
    const { context: c } = createHydrationHarness();
    vm.runInContext(extract(foundation, '__tmVerifyCachedTaskScope'), c);
    c.__tmProbeCurrentGroupTaskFreshness = async () => {
        c.SettingsStore.data.taskMetaAttrKeys = { priority: 'custom-new-importance' };
        return { status: 'unchanged' };
    };
    assert.equal((await c.__tmVerifyCachedTaskScope()).complete, false);
    assert.equal((await c.__tmVerifyCachedTaskScope()).complete, true);
});

test('deferred list fields are chosen after bulk fields determine the visible order', async () => {
    const { context: c, tasks, database } = createAggregateHarness();
    try {
        vm.runInContext(extract(foundation, '__tmVerifyCachedTaskScope'), c);
        c.__tmBuildRuntimeCustomFieldLoadPlan = () => ({ bulkFieldIds: ['stage'], deferredListFieldIds: ['notes'] });
        c.__tmProbeCurrentGroupTaskFreshness = async () => ({ status: 'unchanged' });
        c.__tmRecomputeTaskProjection = () => { c.state.filteredTasks = [tasks[1]]; };
        c.__tmCollectVisibleListTasks = () => c.state.filteredTasks.slice(0, 1);
        const verified = await c.__tmVerifyCachedTaskScope();
        assert.equal(verified.complete, true);
        assert.equal(tasks[0].customFieldValues.notes, undefined);
        assert.equal(tasks[1].customFieldValues.notes, '任务备注 1');
    } finally { database.close(); }
});
