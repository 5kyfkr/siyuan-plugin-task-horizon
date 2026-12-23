'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const storeSource = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/10-stores-rules-and-cache.js'), 'utf8');
const start = storeSource.indexOf('    function __tmClearGroupSessionTaskCache(');
const end = storeSource.indexOf('    function __tmNormalizeShowCompletedTasksByGroup(', start);
assert.ok(start >= 0 && end > start, 'missing group session cache implementation');
const sessionCode = storeSource.slice(start, end);
const plain = value => JSON.parse(JSON.stringify(value));
const docs = ['20261222000000-aaaaaaa', '20261222000000-bbbbbbb'];
const makeTask = (id, docId) => ({ id, root_id: docId, content: 'Session task', children: [] });

function harness() {
    const cache = new Map();
    const state = { viewMode: 'kanban', activeDocId: 'all', taskTree: [], flatTasks: {}, allDocuments: [],
        __tmLoadedDocIdsForTasks: docs.slice() };
    const settings = { data: { currentGroupId: 'all', showCompletedTasks: true, columnOrder: ['content'] } };
    const context = vm.createContext({
        console, Map, Set, WeakMap, WeakSet, Date, Promise, structuredClone,
        state, SettingsStore: settings, __tmGroupSessionTaskCache: cache,
        __tmDocSessionTaskCache: new Map(), __tmDocSessionCheckpoints: new WeakMap(),
        __tmVerifiedIndexFields: new WeakMap(), __tmTaskIndexStoreCache: { docs: {} },
        __TM_TASK_INDEX_MAX_DOCS: 1200, __TM_TASK_INDEX_QUERY_LIMIT: 20000,
        __tmLocalTaskPatchWatermarkRevision: 0,
        __tmTaskStore: {
            fieldReadKey: () => 'fields-v1',
            revision: () => 1,
            sourceVersion: () => 'source-v1',
        },
        __tmNormalizeTaskSnapshotDocIds: ids => Array.from(new Set((ids || []).map(id => String(id || '').trim()).filter(Boolean))).sort(),
        __tmIsLikelyBlockId: id => /^\d{14}-[a-z0-9]{7}$/.test(String(id || '')),
        __tmNormalizeDocAliasValue: value => value || '', __tmNormalizeDocIconValue: value => value || '',
        __tmBuildTaskSnapshotScopeKey: (ids, groupId) => `${groupId || 'all'}|${(ids || []).join(',')}`,
        __tmT: (_key, fallback) => fallback || _key,
        __tmGetEffectiveGroupModeValue: () => 'doc',
        __tmNormalizeDateOnly: () => '2026-12-22', __tmGetDocDisplayNameMode: () => 'title',
        __tmGetShowCompletedTasksFromSettings: data => data.showCompletedTasks !== false,
        __tmNormalizeCompletedTasksGroupBy: value => value || '',
        __tmGetTimelineColumnOrder: () => [],
        __tmGetKanbanBoardMode: () => 'status',
        __tmCloneTaskSnapshotValue: value => structuredClone(value),
        __tmMergeLocalTaskPatchIntoTaskTree: () => {},
        __tmBuildFlatTasksFromTaskSnapshotTree: tree => {
            const flat = {};
            const walk = tasks => (tasks || []).forEach(task => {
                flat[task.id] = task;
                walk(task.children);
            });
            (tree || []).forEach(doc => walk(doc.tasks));
            return flat;
        },
        __tmIsTaskSnapshotRecurringInstance: task => !!task.isRecurringInstance,
        __tmGetTaskSnapshotPhysicalTaskCount: flat => Object.keys(flat || {}).length,
        __tmHasExpectedTaskCountCoverage: (docIds, physicalCount, options = {}) => {
            if (!(options.taskCountMap instanceof Map)) return true;
            return docIds.reduce((sum, id) => sum + Number(options.taskCountMap.get(id) || 0), 0) === physicalCount;
        },
        __tmSortDocEntriesByPinned: entries => entries,
        __tmReplaceFlatTasksThroughTaskStore: flat => { state.flatTasks = flat; return flat; },
        __tmRememberSmallCache: (map, key, value, limit = 400) => {
            if (map.has(key)) map.delete(key);
            map.set(key, value);
            while (map.size > limit) map.delete(map.keys().next().value);
            return value;
        },
    });
    vm.runInContext(sessionCode, context);
    return { context, cache, state, settings };
}

test('a full read checkpoint can serve another board/list view of the same scope without changing exact-view keys', () => {
    const h = harness();
    const tree = [{ id: docs[0], tasks: [makeTask('task-a', docs[0])] }];
    h.state.taskTree = tree;
    h.state.flatTasks = { 'task-a': tree[0].tasks[0] };
    assert.equal(h.context.__tmRememberGroupSessionTaskState({
        docIds: docs, groupId: 'all', viewMode: 'kanban', customFieldIds: ['kanban-only-field'], source: 'unit',
        readPlan: { needH2: true, needFlowRank: true, h2Ready: true, flowReady: true },
        visibleDateCoveredIds: ['task-a'],
    }), true);
    const entry = Array.from(h.cache.values())[0];
    assert.equal(entry.viewMode, 'kanban');
    assert.deepEqual(plain(entry.readPlan), { needH2: true, needFlowRank: true, h2Ready: true, flowReady: true,
        level: 'h2', display: 'title', day: '2026-12-22' });
    assert.deepEqual(plain(entry.visibleDateCoveredIds), ['task-a']);
    assert.equal(entry.reuseKey, h.context.__tmBuildGroupSessionTaskCacheKey({
        docIds: docs, groupId: 'all', viewMode: 'checklist', customFieldIds: ['checklist-only-field'],
    }, undefined, true));
    assert.notEqual(h.context.__tmBuildGroupSessionTaskCacheKey({ docIds: docs, groupId: 'all', viewMode: 'kanban' }),
        h.context.__tmBuildGroupSessionTaskCacheKey({ docIds: docs, groupId: 'all', viewMode: 'checklist' }));

    const reset = () => {
        h.state.viewMode = 'checklist';
        h.state.taskTree = [];
        h.state.flatTasks = {};
        h.state.__tmLoadedDocIdsForTasks = [];
    };
    reset();
    assert.equal(h.context.__tmRestoreGroupSessionTaskState({ docIds: docs, groupId: 'all', viewMode: 'checklist' }), null,
        'cross-view reuse is opt-in and the checklist key does not alias the kanban entry');

    const restored = h.context.__tmRestoreGroupSessionTaskState({
        docIds: docs, groupId: 'all', viewMode: 'checklist', allowCrossView: true,
        readRequirements: { needH2: true, needFlowRank: true }, taskCountMap: new Map([[docs[0], 1], [docs[1], 0]]),
    });
    assert.ok(restored);
    assert.equal(restored.reusedAcrossViews, true);
    assert.equal(restored.sourceViewMode, 'kanban');
    assert.deepEqual(plain(restored.visibleDateCoveredIds), ['task-a']);
    assert.equal(Object.keys(h.state.flatTasks).length, 1);
    assert.notEqual(h.state.flatTasks['task-a'], tree[0].tasks[0], 'restored tasks stay private copies of the cached tree');

    h.state.viewMode = 'kanban';
    const exactOptions = { docIds: docs, groupId: 'all', viewMode: 'kanban', customFieldIds: ['kanban-only-field'] };
    assert.equal(h.context.__tmRestoreGroupSessionTaskState(exactOptions), null, 'missing fields cannot be used by a direct restore');
    entry.taskTree[0].tasks[0].__tmLoadedCustomFieldIds = ['kanban-only-field'];
    const exact = h.context.__tmRestoreGroupSessionTaskState(exactOptions);
    assert.ok(exact);
    assert.equal(exact.reusedAcrossViews, false);
});

test('cross-view reuse requires matching scope settings and proven H2/flow coverage', () => {
    const h = harness();
    const tree = [{ id: docs[0], tasks: [makeTask('task-a', docs[0])] }];
    h.state.taskTree = tree;
    h.state.flatTasks = { 'task-a': tree[0].tasks[0] };
    h.context.__tmRememberGroupSessionTaskState({
        docIds: docs, groupId: 'all', viewMode: 'kanban', source: 'unit',
        readPlan: { needH2: true, needFlowRank: true, h2Ready: true, flowReady: true },
    });
    const entry = Array.from(h.cache.values())[0];
    const reset = () => {
        h.state.viewMode = 'checklist'; h.state.taskTree = []; h.state.flatTasks = {};
        h.state.__tmLoadedDocIdsForTasks = [];
    };
    const restore = (requirements = { needH2: true, needFlowRank: true }) => {
        reset();
        return h.context.__tmRestoreGroupSessionTaskState({
            docIds: docs, groupId: 'all', viewMode: 'checklist', allowCrossView: true, readRequirements: requirements,
        });
    };
    h.settings.data.taskHeadingLevel = 'h3';
    assert.equal(restore(), null, 'old heading levels are not valid grouping data');
    h.settings.data.taskHeadingLevel = 'h2';
    entry.readPlan.day = '2026-12-21';
    assert.equal(restore(), null, 'an overnight checkpoint cannot supply the new day');
    entry.readPlan.day = '2026-12-22';
    entry.readPlan.h2Ready = false;
    assert.equal(restore({ needH2: true, needFlowRank: true }), null, 'a source without H2 coverage cannot fill heading grouping');
    assert.ok(restore({ needH2: false, needFlowRank: true }), 'the same data is still valid when H2 is not required');
    entry.readPlan.h2Ready = true;
    entry.readPlan.flowReady = false;
    assert.equal(restore({ needH2: true, needFlowRank: true }), null, 'a source without flow coverage cannot fill ordering');
    assert.ok(restore({ needH2: true, needFlowRank: false }));
    entry.readPlan.flowReady = true;
    entry.requiresFreshness = true;
    assert.equal(restore(), null, 'a checkpoint that requires freshness must stay on the strict path');
    entry.requiresFreshness = false;
    delete entry.reuseKey;
    assert.equal(restore(), null, 'legacy payloads without reuse metadata stay exact-view only');
    entry.reuseKey = h.context.__tmBuildGroupSessionTaskCacheKey({
        docIds: docs, groupId: 'all', viewMode: 'checklist',
    }, undefined, true);
    h.settings.data.showCompletedTasks = false;
    assert.equal(restore(), null, 'changing loaded visibility settings invalidates cross-view reuse');
    h.settings.data.showCompletedTasks = true;
    h.context.__tmTaskStore.fieldReadKey = () => 'fields-v2';
    assert.equal(restore(), null, 'changing the field read key invalidates cross-view reuse');
});

test('source invalidation and incomplete ordering prevent direct and cross-view session restores', () => {
    for (const viewMode of ['kanban', 'checklist']) {
        const h = harness();
        const store = h.context.__tmTaskStore;
        store.isSourceCurrent = (entry, scope) => entry.sourceVersion === store.sourceVersion(scope);
        const task = makeTask('task-a', docs[0]);
        h.state.taskTree = [{ id: docs[0], tasks: [task] }];
        const scope = { docIds: docs, groupId: 'all', viewMode: 'kanban' };
        h.context.__tmRememberGroupSessionTaskState({ ...scope, readPlan: { h2Ready: true, flowReady: false } });
        const restore = () => h.context.__tmRestoreGroupSessionTaskState({ ...scope, viewMode, allowCrossView: true,
            readRequirements: { needFlowRank: true } });
        const entry = Array.from(h.cache.values())[0];
        assert.equal(restore(), null, 'cannot sort by incomplete document order');
        entry.readPlan.flowReady = true;
        assert.ok(restore(), 'matching source is reusable');
        store.sourceVersion = () => 'source-v2';
        const old = h.state.flatTasks;
        assert.equal(restore(), null, 'a source fence invalidates the full scope, including empty documents');
        assert.equal(h.state.flatTasks, old);
    }
});

test('a complete read checkpoints proven empty documents without treating unknown cache misses as empty', () => {
    const h = harness();
    const task = makeTask('task-a', docs[0]);
    h.state.taskTree = [{ id: docs[0], tasks: [task] }];
    h.state.flatTasks = { 'task-a': task };
    h.context.__tmRememberGroupSessionTaskState({
        docIds: docs, groupId: 'all', viewMode: 'timeline', rememberDocuments: true,
        readPlan: { needH2: false, needFlowRank: true, flowReady: true }, emptyDocIds: [docs[1]],
    });
    assert.equal(h.context.__tmDocSessionTaskCache.get(docs[0]).taskCount, 1);
    assert.equal(h.context.__tmDocSessionTaskCache.get(docs[1]).taskCount, 0);
    assert.equal(h.context.__tmDocSessionTaskCache.get(docs[1]).inTaskTree, false);

    h.state.taskTree = [];
    h.state.flatTasks = {};
    h.state.__tmLoadedDocIdsForTasks = [];
    const restored = h.context.__tmRestoreDocSessionTaskState({
        docIds: docs, groupId: 'all', viewMode: 'timeline',
        readRequirements: { needH2: false, needFlowRank: true },
    });
    assert.ok(restored);
    assert.equal(restored.docCount, 1);
    assert.equal(restored.taskCount, 1);
    assert.deepEqual(plain(h.state.__tmLoadedDocIdsForTasks), docs);
});
