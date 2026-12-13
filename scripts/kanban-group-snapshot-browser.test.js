'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);

// Exercise the real pooled snapshot, document repair, projection and kanban renderer.
const fixture = source.slice(0, startup) + `
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => {};
    const ids = Array.from({ length: 287 }, (_, i) => '20261212000000-' + String(i).padStart(7, '0'));
    const work = ids.slice(1, 3);
    const tree = ids.slice(0, 35).map(id => ({ id, name: id, updated: '20261212120000', tasks: [] }));
    for (let i = 0; i < 3107; ++i) {
        const doc = tree[i % tree.length];
        const done = i >= 544;
        doc.tasks.push({ id: '20261212120000-' + String(i).padStart(7, '0'), root_id: doc.id,
            hash: 'old', updated: doc.updated, block_sort: i, children: [], content: 'Task ' + i,
            markdown: '- [' + (done ? 'x' : ' ') + '] Task ' + i, done });
    }
    Object.assign(SettingsStore.data, { currentGroupId: 'work', selectedDocIds: ids, newTaskDocId: '',
        docGroups: [{ id: 'work', name: 'Work', entries: [] }], enabledViews: ['kanban'],
        showCompletedTasksByGroup: { all: false, work: false }, enableTomatoIntegration: false });
    Object.assign(state, { allDocuments: ids.map(id => ({ id, name: id, updated: '20261212120000' })),
        viewMode: 'kanban', viewModeInitialized: true, activeDocId: 'all', openToken: 1,
        showCompletedTasks: false, currentRule: null, filterRules: [], otherBlocks: [], searchKeyword: '',
        taskTree: tree.slice(1, 3), __tmLoadedDocIdsForTasks: work, selectedDocIds: ids });
    state.flatTasks = __tmBuildFlatTasksFromTaskSnapshotTree(state.taskTree);
    const snapshots = {};
    // Work's checkpoint predates a change that the all-documents snapshot already contains.
    const oldWork = structuredClone(state.taskTree);
    oldWork[0].tasks[0].hash = 'outdated';
    tree[0].updated = tree[0].docUpdated = '20261212120010';
    __tmTaskSnapshotPendingDocSaves.set(__tmBuildTaskSnapshotScopeKey(work, 'work') + '|all',
        { firstDirtyAt: Date.now(), changedDocIds: [work[0]] });
    for (const [groupId, docIds, taskTree] of [['work', work, oldWork], ['all', ids, tree], ['other', [ids[0]], [tree[0]]]]) {
        const scopeKey = __tmBuildTaskSnapshotScopeKey(docIds, groupId);
        snapshots[scopeKey] = { version: __TM_TASK_SNAPSHOT_VERSION, groupId, scopeKey, docIds,
            taskTree, createdAt: Date.now() - 5000, queryLimit: __TM_TASK_INDEX_QUERY_LIMIT };
    }
    __tmTaskSnapshotStoreCache = __tmBuildTaskSnapshotStore({ version: __TM_TASK_SNAPSHOT_VERSION, snapshots });
    let disk = structuredClone(__tmTaskSnapshotStoreCache);
    __tmReadDerivedCacheFile = async () => structuredClone(disk);
    __tmWriteJsonFile = async (file, store) => {
        if (file === TASK_SNAPSHOT_FILE_PATH) {
            disk = structuredClone(store);
            snapshotWritten = true;
        }
        return true;
    };
    tree[0].updated = tree[0].docUpdated = '20261212120000';
    const target = tree[0].tasks[0];
    Object.assign(target, { hash: 'new', content: 'Repaired title', markdown: '- [ ] Repaired title' });
    const reads = [], loads = [], observed = [];
    let selection, restored, verification, published, repairCount, snapshotWritten;
    const probes = [];
    const probe = __tmProbeCurrentGroupTaskFreshness;
    __tmProbeCurrentGroupTaskFreshness = async (...args) => {
        const result = await probe(...args);
        probes.push({ status: result.status, count: result.docCount, changed: result.changedDocIds?.length });
        return result;
    };
    const loadScope = __tmLoadTaskSnapshotForScope;
    __tmLoadTaskSnapshotForScope = opts => {
        selection = opts.groupSelection;
        return loadScope(opts);
    };
    const restore = __tmRestoreTaskSnapshotIntoState;
    __tmRestoreTaskSnapshotIntoState = (...args) => (restored = restore(...args));
    const verify = __tmScheduleSilentCacheVerifyAfterFirstPaint;
    __tmScheduleSilentCacheVerifyAfterFirstPaint = opts => (verification = verify(opts));
    const repair = __tmProbeBoardSnapshotRepairs;
    __tmProbeBoardSnapshotRepairs = async (...args) => {
        const result = await repair(...args);
        repairCount = result?.size || 0;
        return result;
    };
    resolveDocIdsFromGroups = async ({ groupId }) => groupId === 'work' ? work : ids;
    __tmApplyCurrentContextViewProfile = async () => {};
    __tmScheduleTaskIndexPrewarmForDocIds = __tmScheduleDocGroupSwitchVerifyAfterFirstPaint = () => {};
    const phases = [];
    __tmFlushSqlTransactionsSafe = async () => { phases.push('flush'); return true; };
    API.getDocEnhanceSnapshot = async (docId, heading, opts) => {
        phases.push(opts.transient ? 'prefetch' : 'order');
        if (opts.transient && (window.orderFailure || (window.secondFailure && docId === ids[1]))) throw new Error('order unavailable');
        const tasks = tree.find(doc => doc.id === docId)?.tasks || [];
        const flowRankMap = new Map(tasks.map((t, i) => [t.id, i+1]));
        if (opts.transient && (window.orderMissing || (window.secondMissing && docId === ids[1]))) flowRankMap.delete(tasks[0]?.id);
        return { flowRankMap, headingContextMap: new Map(tasks.map(t => [t.id, { id: '', content: '' }])) };
    };
    API.getTaskFreshnessByDocuments = async docIds => {
        observed.push({ groupSize: state.__tmLoadedDocIdsForTasks.length, hasTarget: !!state.flatTasks[target.id] });
        const map = new Map();
        for (const id of docIds) {
            const rows = tree.find(doc => doc.id === id)?.tasks || [];
            map.set(id, { exists: true, docUpdated: '20261212120000', taskCount: rows.length,
                taskUpdated: rows[0]?.updated || '', taskFingerprint: rows.map(t => t.id + ':' + t.hash + ':' + t.block_sort).sort().join(',') });
        }
        return { map };
    };
    API.getTasksByDocuments = async (docIds, limit, opts) => {
        phases.push('tasks');
        reads.push({ ids: docIds, fresh: opts.forceFresh });
        if (window.retrySql && reads.length === 1) return { tasks: [], limitReachedDocIds: docIds };
        const tasks = structuredClone(tree.filter(doc => docIds.includes(doc.id)).flatMap(doc => doc.tasks));
        if (window.changeDuringRead) target.hash = 'concurrent';
        return { tasks };
    };
    const realLoader = loadSelectedDocuments;
    loadSelectedDocuments = async opts => { loads.push(opts.forceFreshTasks); return false; };
    __tmSetMount(document.getElementById('host'));
    SettingsStore.data.shortcutItems = Array.from({ length: 45 }, (_, i) => ({
        id: 'shortcut' + i, name: 'Shortcut ' + i, groupId: 'all', docId: 'all', viewId: 'kanban',
    }));
    applyFilters(); render();
    window.checkpoint = () => snapshotWritten && disk.snapshots[__tmBuildTaskSnapshotScopeKey(ids, 'all')]?.docDataKeys?.length;
    window.testSharedSession = (invalidate = false) => {
        const options = { docIds: ids, groupId: 'all', viewMode: 'kanban',
            customFieldIds: __tmBuildRuntimeCustomFieldLoadPlan().bulkFieldIds };
        if (invalidate) __tmInvalidateTasksQueryCacheByDocId(work[0]);
        const entry = __tmGroupSessionTaskCache.get(__tmBuildGroupSessionTaskCacheKey(options));
        return { retained: !!entry, fastRestore: !!__tmRestoreGroupSessionTaskState(options) };
    };
    window.testRecentRepair = async (scenario) => {
        // Leave only the shared document stale in the all-documents snapshot.
        target.hash = 'old';
        tree[0].updated = tree[0].docUpdated = '20261212120000';
        const fetchFreshness = API.getTaskFreshnessByDocuments;
        API.getTaskFreshnessByDocuments = async docIds => {
            const result = await fetchFreshness(docIds);
            if (result.map.has(ids[0])) result.map.get(ids[0]).docUpdated = '20261212120010';
            return result;
        };
        if (scenario.startsWith('switch-')) {
            SettingsStore.data.enabledViews = ['kanban', 'checklist'];
            state.viewMode = 'checklist';
            Object.assign(tree[1].tasks[0], { hash: 'confirmed', content: 'Confirmed edit', markdown: '- [ ] Confirmed edit' });
            const order = tree[1].tasks.slice(0, 3).map(t => t.id);
            if (scenario.startsWith('switch-editor')) __tmCaptureEditorDocumentTaskOrder = () => [
                { docId: work[0], matched: true, taskIds: order.slice() },
            ];
            const first = await window.testSwitch('all');
            if (first.reads.length !== 1 || first.diagnostics?.recheckStatus !== 'unchanged') throw Error('missing foreground repair');
            if (scenario === 'switch-editor-moved') order.reverse();
            if (scenario === 'switch-fields') {
                SettingsStore.data.customFieldDefs = [{ id: 'team', type: 'single', name: 'Team', options: [] }];
                SettingsStore.data.desktopChecklistCompactMetaFields = ['customField:team'];
            }
            if (scenario === 'switch-later') window.editWork();
            if (scenario === 'switch-heading') SettingsStore.data.taskHeadingLevel = 'h4';
            if (scenario === 'switch-board') state.viewMode = 'kanban';
            return window.testSwitch('work');
        }
        if (scenario === 'checklist') {
            SettingsStore.data.enabledViews = ['kanban', 'checklist'];
            state.viewMode = 'checklist';
        }
        const flush = __tmFlushSqlTransactionsSafe;
        if (scenario === 'flush-failed') __tmFlushSqlTransactionsSafe = async () => false;
        const verified = await window.verifyWork();
        __tmFlushSqlTransactionsSafe = flush;
        if (scenario === 'expired') for (const entry of __tmGroupSessionTaskCache.values()) entry.t -= 20000;
        if (!verified.complete || !verified.changed) throw Error('missing repair');
        if (scenario === 'later') window.editWork();
        if (scenario === 'write') __tmInvalidateTasksQueryCacheByDocId(work[0]);
        if (scenario === 'heading') SettingsStore.data.taskHeadingLevel = 'h4';
        if (scenario === 'race') __tmFlushSqlTransactionsSafe = async () => { window.editWork(); return true; };
        const result = await window.testSwitch('all');
        const liveTask = state.flatTasks[tree[1].tasks[0].id];
        if (liveTask) liveTask.content = 'Only in current view';
        const original = [...__tmGroupSessionTaskCache.values()].find(entry => entry.docIds.length === 2);
        result.privateCopy = original?.taskTree.find(doc => doc.id === work[0])?.tasks[0]?.content;
        return result;
    };
    window.verifyWork = async () => {
        // A first-paint verification finds a change to a document shared with All.
        state.taskTree = structuredClone(oldWork);
        __tmReplaceFlatTasksThroughTaskStore(__tmBuildFlatTasksFromTaskSnapshotTree(state.taskTree), { authoritative: true });
        Object.assign(tree[1].tasks[0], { hash: 'confirmed', content: 'Confirmed edit', markdown: '- [ ] Confirmed edit' });
        const result = await __tmVerifyCachedTaskScope({ source: 'custom-board-view-switch:snapshot-cache' });
        const options = { docIds: work, groupId: 'work', viewMode: 'kanban',
            customFieldIds: __tmBuildRuntimeCustomFieldLoadPlan().bulkFieldIds };
        return { complete: result.complete, changed: result.changed, task: state.flatTasks[tree[1].tasks[0].id]?.content,
            verifiedOnly: !!__tmGroupSessionTaskCache.get(__tmBuildGroupSessionTaskCacheKey(options))?.requiresFreshness,
            fastRestore: !!__tmRestoreGroupSessionTaskState(options) };
    };
    window.editWork = () => Object.assign(tree[1].tasks[0], { hash: 'later', content: 'Later edit', markdown: '- [ ] Later edit' });
    window.stageFirstCheckpoint = async (mode = 'kanban') => {
        state.viewMode = mode;
        SettingsStore.data.enabledViews = ['kanban', 'checklist'];
        const groupId = 'all', scopeKey = __tmBuildTaskSnapshotScopeKey(ids, groupId);
        // The full loader has rendered, but its first delayed checkpoint has no disk record yet.
        delete disk.snapshots[scopeKey];
        delete __tmTaskSnapshotStoreCache.snapshots[scopeKey];
        const before = state.taskTree;
        state.taskTree = tree;
        const opts = { groupId, docIds: ids, viewMode: mode, source: 'switch-doc-group',
            customFieldIds: __tmBuildRuntimeCustomFieldLoadPlan().bulkFieldIds };
        __tmRememberGroupSessionTaskState(opts);
        state.taskTree = before;
        const withoutPending = await __tmLoadTaskSnapshotForScope({ ...opts, kanbanSwitch: true, groupSelection: {} });
        __tmTaskSnapshotPendingDocSaves.set(scopeKey + '|all', { firstDirtyAt: Date.now() - 46000, changedDocIds: null });
        const otherScope = await __tmLoadTaskSnapshotForScope({ ...opts, docIds: ids.slice(1), kanbanSwitch: true, groupSelection: {} });
        const previous = globalThis.__tmTaskMutations;
        let busy;
        try {
            globalThis.__tmTaskMutations = { hasPending: () => true };
            busy = await __tmLoadTaskSnapshotForScope({ ...opts, kanbanSwitch: true, groupSelection: {} });
        } finally { globalThis.__tmTaskMutations = previous; }
        return { noPending: !withoutPending, otherScope: !otherScope, busy: !busy };
    };
    window.testIndexRepair = async (scenario = '') => {
        const docs = Object.fromEntries(tree.map(doc => [doc.id, __tmBuildTaskIndexDocEntry(doc)]));
        docs[target.root_id].blocks[0].hash = 'old';
        docs[target.root_id].blocks[0].content = 'Old title';
        const store = __tmTaskIndexStoreCache = { docs };
        const listed = new Map(ids.map((id, i) => [id, i < 4 ? '20261212115959' : '20261212120000']));
        const counts = new Map(ids.map(id => [id, docs[id]?.blocks.length || 0]));
        if (scenario === 'loader' || scenario === 'loader-fallback') {
            const key = __tmBuildTaskSnapshotScopeKey(ids, 'all');
            delete __tmTaskSnapshotStoreCache.snapshots[key];
            delete disk.snapshots[key];
            loadSelectedDocuments = realLoader;
            state.allDocuments.forEach(doc => { doc.updated = listed.get(doc.id); });
            let countReads = 0;
            API.getTaskCountsByDocuments = async () => { countReads++; return { map: counts }; };
            if (scenario === 'loader-fallback') window.changeDuringRead = true;
            await window.tmSwitchDocGroup('all');
            return { count: Object.keys(state.flatTasks).length, reads, countReads, rendered: !!state.modal.querySelector('.tm-kanban-card[data-id="' + target.id + '"]'),
                title: state.flatTasks[target.id]?.content, pending: [...__tmTaskIndexPendingDocs.keys()] };
        }
        let current = true;
        const read = API.getTasksByDocuments;
        API.getTasksByDocuments = async (...args) => {
            const result = await read(...args);
            if (scenario === 'other-edit') tree[10].tasks[0].hash = 'concurrent';
            if (scenario === 'missing-row') result.tasks.pop();
            if (scenario === 'stale') current = false;
            if (scenario === 'view') state.viewMode = 'list';
            if (scenario === 'offline') API.getTaskFreshnessByDocuments = async () => ({ unavailable: true });
            if (scenario === 'replaced') __tmTaskIndexStoreCache = { docs };
            if (scenario === 'pending') globalThis.__tmTaskMutations = { hasPending: () => true };
            return result;
        };
        if (scenario === 'flush-failed') __tmFlushSqlTransactionsSafe = async () => false;
        if (scenario === 'checklist') {
            state.viewMode = 'checklist';
            __tmGetCustomFieldDefs = () => [{ id: 'project', name: 'Project', type: 'text' }];
            Object.assign(target, { priority: 'high', startDate: '2026-12-14', bookmark: 'Review', taskDateColor: '#223344', remark: 'a'.repeat(1000),
                customFieldValues: { project: 'Blue' }, repeatHistory: [{ id: 'one', completedAt: '2026-12-10 10:30:00' }] });
        }
        const restored = await __tmLoadTaskIndexForScope({ docIds: ids, groupId: 'all', cachedOnly: true,
            strictDocUpdated: true, recheckNewerIndexDocs: true, repairChangedIndexDocs: true,
            allowPartial: false, docUpdatedMap: listed, taskCountMap: counts, isCurrent: () => current });
        const task = state.flatTasks[target.id];
        const fields = row => [row.priority, row.startDate, row.customFieldValues?.project, row.bookmark, row.taskDateColor, row.remark?.length];
        const packed = task && JSON.parse(JSON.stringify(__tmBuildTaskIndexBlockEntry(task)));
        return { probes, instances: Object.values(state.flatTasks).filter(t => t.isRecurringInstance).length, reads, observed, count: restored?.taskCount || 0, title: task?.content,
            fields: task && fields(task), reloaded: packed && fields(__tmRestoreTaskIndexBlockEntry(packed)),
            oversized: task && __tmBuildTaskIndexBlockEntry({ ...task, remark: 'z'.repeat(40000) }).incomplete,
            groupSize: state.__tmLoadedDocIdsForTasks.length, original: store.docs[target.root_id].blocks[0].hash,
            listed: listed.get(target.root_id), pending: __tmTaskIndexPendingDocs.size };
    };
    window.testIndexHistory = () => {
        const doc = tree[0], empty = ids[100];
        const history = { id: 'first', completedAt: '2026-12-10 10:30:00', docSeq: 1, content: 'Old occurrence' };
        const task = { ...doc.tasks[0], done: true, markdown: '- [x] Done', docSeq: 3,
            repeatState: { lastCompletionId: 'terminal' }, repeatHistory: [history, history,
                { ...history, id: 'moved', docId: empty }, { ...history, id: 'outside', docId: ids[101] },
                { ...history, id: 'terminal' }] };
        const entry = __tmBuildTaskIndexDocEntry({ ...doc, tasks: [task] });
        const store = JSON.parse(JSON.stringify({ docs: { [doc.id]: entry } }));
        const restored = __tmRestoreTaskIndexIntoState(store, { groupId: 'all', docIds: [doc.id, empty],
            taskCountMap: new Map([[doc.id, 1], [empty, 0]]) });
        const instances = Object.values(state.flatTasks).filter(t => t.isRecurringInstance);
        const sourceDoc = state.taskTree.find(d => d.id === doc.id);
        const scope = { groupId: 'all', docIds: [doc.id, empty], viewMode: 'kanban' };
        __tmRememberDocSessionTaskEntries(state.taskTree, scope);
        __tmRememberGroupSessionTaskState(scope);
        const sessionChecks = [__tmRestoreDocSessionTaskState, __tmRestoreGroupSessionTaskState].map(restore => ({
            missing: !!restore({ ...scope, taskCountMap: new Map([[doc.id, 2], [empty, 0]]) }),
            complete: restore({ ...scope, taskCountMap: new Map([[doc.id, 1], [empty, 0]]), taskCountOverageTolerance: 0 })?.taskCount,
        }));
        return { restored, indexed: entry.blocks.length, expanded: instances.length,
            sessionChecks,
            occurrences: instances.map(t => t.recurringCompletionId).sort(), readOnly: instances.every(t => t.isRecurringInstanceReadOnly),
            first: sourceDoc.tasks[0].content, repacked: __tmBuildTaskIndexDocEntry(sourceDoc).taskCount,
            moved: state.taskTree.find(d => d.id === empty)?.tasks[0]?.recurringCompletionId };
    };
    window.testSnapshotOwnership = async () => {
        const opts = { docIds: ids, groupId: 'all', cachedOnly: true };
        const snapshot = await __tmLoadTaskSnapshotForScope(opts);
        const restore = () => __tmRestoreTaskSnapshotIntoState(snapshot, { ...opts, consumeMaterialized: true });
        const first = restore(), firstTree = state.taskTree;
        const shared = firstTree[0] === snapshot.taskTree[0];
        const second = restore();
        const original = state.taskTree[0].tasks[0].content;
        firstTree[0].tasks[0].content = 'Changed in one view';
        const independent = state.taskTree[0].tasks[0].content === original;
        const next = await __tmLoadTaskSnapshotForScope(opts);
        return { first: first.reusedDocCount, second: second.reusedDocCount, shared, independent,
            intact: next.taskTree[0].tasks[0].content === original };
    };
    window.testChecklist = async () => {
        SettingsStore.data.enabledViews = ['kanban', 'checklist'];
        state.viewMode = 'checklist';
        tree[0].tasks.forEach(t => { t.parent_id = '20261212000000-parent0'; });
        return window.testSwitch('all');
    };
    window.testTitleBatch = () => {
        const tasks = Array.from({ length: 84 }, (_, i) => ({ id: 'card-' + i, priorityScore: i, done: i % 9 === 8 }));
        const palette = __tmBuildEffectiveThemePalette, ranges = __tmGetPriorityTitleOpacityRanges;
        const cfg = SettingsStore.data.priorityScoreConfig = { titleOpacityEnabled: true, titleOpacityRanges: [
            { minScore: '', maxScore: 23, opacity: 50, color: '#7e8ab9' },
            { minScore: 20, maxScore: 59, opacity: 70, color: '#44acd4' },
            { minScore: 60, maxScore: '', opacity: 90, color: '#d7592a' },
        ] };
        let palettes = 0, normalized = 0;
        __tmBuildEffectiveThemePalette = (...args) => { palettes++; return palette(...args); };
        __tmGetPriorityTitleOpacityRanges = (...args) => { normalized++; return ranges(...args); };
        const measure = batched => {
            palettes = normalized = 0;
            const start = performance.now(), batch = batched ? {} : null;
            const styles = tasks.map(t => __tmBuildTaskTitleOpacityStyle(t, null, batch));
            return { ms: performance.now() - start, palettes, normalized, styles };
        };
        const results = [];
        for (const mode of ['light', 'dark', 'disabled']) {
            document.documentElement.setAttribute('data-theme-mode', mode);
            cfg.titleOpacityEnabled = mode !== 'disabled';
            const samples = [[], []];
            for (let i = 0; i < 9; i++) {
                const plain = measure(false), batch = measure(true);
                if (plain.styles.some((style, j) => style !== batch.styles[j])) throw Error('title mismatch: ' + mode);
                samples[0].push(plain.ms);
                samples[1].push(batch.ms);
                if (i === 8) results.push({ mode, before: plain.palettes, after: batch.palettes, ranges: batch.normalized,
                    nonEmpty: batch.styles.filter(Boolean).length, medianMs: samples.map(t => +t.sort((a,b) => a-b)[4].toFixed(2)) });
            }
        }
        return results;
    };
    window.testIndexReload = async (scenario = '') => {
        const one = work[0], task = tree[1].tasks[0];
        SettingsStore.data.enabledViews = ['kanban', 'comboBoard'];
        SettingsStore.data.customBoardSets = [{ id: 'combo', name: 'Combo', showCompletedTasks: scenario === 'show', boards: [
            { id: 'one', name: 'One', groupMode: 'none', scope: { mode: 'docs', docIds: work } },
        ] }];
        SettingsStore.data.activeCustomBoardSetId = 'combo';
        state.__tmCustomBoardSourceDocIdsByBoard = { one: work };
        state.viewMode = 'comboBoard';
        __tmResolveCustomBoardSetDocumentScopes = async () => ({ docIds: work, boardDocIds: { one: work }, boardSequenceScopes: {} });
        __tmScheduleSilentCacheVerifyAfterFirstPaint = () => true;
        __tmSchedulePersistTaskSnapshot = () => {};
        resolveDocIdsFromGroups = async () => work;
        const docs = Object.fromEntries(tree.slice(1, 3).map(doc => [doc.id, __tmBuildTaskIndexDocEntry(doc)]));
        docs[one].docUpdated = '20261212115959';
        __tmTaskIndexStoreCache = { version: __TM_TASK_INDEX_VERSION, docs };
        let indexDisk = structuredClone(__tmTaskIndexStoreCache);
        const readOther = __tmReadDerivedCacheFile, writeOther = __tmWriteJsonFile;
        __tmReadDerivedCacheFile = file => file === TASK_INDEX_FILE_PATH ? structuredClone(indexDisk) : readOther(file);
        __tmWriteJsonFile = (file, value) => {
            if (file !== TASK_INDEX_FILE_PATH) return writeOther(file, value);
            indexDisk = structuredClone(value);
            return true;
        };
        API.getTaskCountsByDocuments = async () => ({ map: new Map(work.map(id => [id, docs[id].blocks.length])) });
        const query = API.getTasksByDocuments;
        API.getTasksByDocuments = async (...args) => {
            const result = await query(...args);
            const changed = result.tasks.find(item => item.id === task.id);
            Object.assign(changed, { done: true, markdown: '- [x] Task 1', priority: 'high' });
            if (scenario === 'error') result.readFailure = true;
            if (scenario === 'missing-row') result.tasks.pop();
            if (scenario === 'partial') result.truncated = true;
            if (scenario === 'switch') state.__tmDocumentLoadGeneration++;
            if (scenario !== 'unknown') result.limitReachedDocIds = [];
            return result;
        };
        if (scenario === 'flush-failed') __tmFlushSqlTransactionsSafe = async () => false;
        const refresh = __tmRefreshAffectedDocsIncrementally;
        __tmRefreshAffectedDocsIncrementally = async opts => (published = await refresh(opts));
        await realLoader({ source: 'shortcut-combo-board', preferFastFirstPaint: true, skipSnapshotFirstPaint: true,
            skipSessionRestoreFirstPaint: true, skipDocSessionRestoreFirstPaint: true });
        for (let i = 0; i < 120 && (published === undefined || (published && scenario !== 'show'
            && state.modal.querySelector('.tm-kanban-card[data-id="' + task.id + '"]'))); ++i) {
            await new Promise(resolve => setTimeout(resolve, 20));
        }
        const priority = state.flatTasks[task.id]?.priority;
        const card = !!state.modal.querySelector('.tm-kanban-card[data-id="' + task.id + '"]');
        const pending = __tmTaskIndexPendingDocs.get(one);
        if (!scenario && pending?.fallback) {
            state.taskTree = [tree[2]];
            state.__tmLoadedDocIdsForTasks = [work[1]];
            __tmReplaceFlatTasksThroughTaskStore(__tmBuildFlatTasksFromTaskSnapshotTree(state.taskTree), { authoritative: true });
            for (let i = 0; i < 240 && __tmTaskIndexPendingDocs.has(one); ++i) await new Promise(resolve => setTimeout(resolve, 50));
        }
        const reopened = !scenario && __tmRestoreTaskIndexIntoState(__tmTaskIndexStoreCache, {
            docIds: work, docUpdatedMap: __tmBuildDocUpdatedFingerprintMap(state.allDocuments),
        });
        return { card, reloadsOnReturn: reopened?.softReloadDocIds, doneOnReturn: state.flatTasks[task.id]?.done,
            priority, published, captured: !!pending?.fallback,
            saved: indexDisk.docs?.[one]?.blocks?.[0]?.done, savedStamp: indexDisk.docs?.[one]?.docUpdated };
    };
    window.testBoardRepair = async scenario => {
        const initialCombo = scenario !== 'to-combo';
        resolveDocIdsFromGroups = async () => work;
        SettingsStore.data.customFieldDefs = [{ id: 'team', name: 'Team', type: 'single', options: [{ id: 'blue', name: 'Blue' }] }];
        SettingsStore.data.kanbanCardFields = ['status', 'customField:team'];
        const query = API.getTasksByDocuments;
        API.getTasksByDocuments = async (...args) => ({ ...await query(...args), customFieldRequestedFieldCount: 1 });
        const task = tree[1].tasks[0];
        SettingsStore.data.enabledViews = ['kanban', 'checklist', 'comboBoard'];
        SettingsStore.data.customBoardSets = [{ id: 'combo', name: 'Combo', boards: [
            { id: 'one', name: 'One', groupMode: 'none', scope: { mode: 'docs', docIds: work } },
        ] }];
        SettingsStore.data.activeCustomBoardSetId = 'combo';
        state.__tmCustomBoardSourceDocIdsByBoard = { one: work };
        __tmResolveCustomBoardSetDocumentScopes = async () => ({ docIds: work, boardDocIds: { one: work }, boardSequenceScopes: {} });
        API.getTaskCountsByDocuments = async () => ({ map: new Map(work.map(id => [id, tree.find(d => d.id === id).tasks.length])) });
        state.viewMode = initialCombo ? 'comboBoard' : 'kanban';
        Object.assign(task, { customStatus: 'started', customFieldValues: { team: 'blue' }, __customFieldRawValues: { team: 'blue' }, __tmLoadedCustomFieldIds: ['team'] });
        const verified = await window.verifyWork();
        const source = [...__tmGroupSessionTaskCache.values()].find(entry => entry.recentRepairs?.has(work[0]));
        const record = source?.recentRepairs.get(work[0]);
        const readAt = record?.readAt;
        state.viewMode = initialCombo ? 'kanban' : 'comboBoard';
        if (scenario === 'heading') SettingsStore.data.taskHeadingLevel = 'h4';
        if (scenario === 'expired') source.t -= 20000;
        if (scenario === 'later') window.editWork();
        if (scenario === 'editor') __tmCaptureEditorDocumentTaskOrder = () => [{ docId: work[0], matched: true, taskIds: ['edited'] }];
        if (scenario === 'pending') globalThis.__tmTaskMutations = { hasPending: () => true };
        if (scenario === 'flush-failed') __tmFlushSqlTransactionsSafe = async () => false;
        if (scenario === 'offline') API.getTaskFreshnessByDocuments = async () => ({ unavailable: true });
        if (scenario === 'stale') __tmFlushSqlTransactionsSafe = async () => { state.__tmDocumentLoadGeneration++; return true; };
        if (scenario === 'timeout') __tmFlushSqlTransactionsSafe = () => new Promise(() => {});
        if (scenario === 'race') __tmFlushSqlTransactionsSafe = async () => { window.editWork(); return true; };
        phases.length = reads.length = 0; verification = false;
        await realLoader({ source: 'custom-board-view-switch', preferFastFirstPaint: true });
        const live = state.flatTasks[task.id];
        const card = state.modal.querySelector('.tm-kanban-card[data-id="' + task.id + '"]');
        const result = { verified, cachedDocs: source?.taskTree.length, readAtPreserved: readAt === record?.readAt,
            repairCount, verification,
            title: live?.content, status: live?.customStatus, team: live?.customFieldValues?.team, firstReads: reads.length,
            visible: !!card?.textContent.includes('Confirmed edit'), phases, reads };
        if (scenario === 'later' || scenario === 'to-combo') {
            if (scenario === 'to-combo') window.editWork();
            for (let i = 0; i < 100 && !state.modal.querySelector('.tm-kanban-card[data-id="' + task.id + '"]')?.textContent.includes('Later edit'); ++i) {
                await new Promise(resolve => setTimeout(resolve, 30));
            }
            result.updated = state.modal.querySelector('.tm-kanban-card[data-id="' + task.id + '"]')?.textContent.includes('Later edit');
        }
        if (scenario === 'from-combo') {
            state.viewMode = 'comboBoard';
            await realLoader({ source: 'custom-board-view-switch', preferFastFirstPaint: true });
            result.second = repairCount;
            result.readAtPreserved = readAt === record.readAt;
        }
        if (live) live.content = 'Only in this view';
        result.privateTitle = source?.taskTree.find(doc => doc.id === work[0])?.tasks[0].content;
        return result;
    };
    window.testTwoRepairs = async scenario => {
        SettingsStore.data.enabledViews = ['kanban', 'checklist'];
        window.changeSecondDoc();
        const order = tree[0].tasks.slice(0, 3).map(t => t.id);
        if (scenario === 'editor') __tmCaptureEditorDocumentTaskOrder = docs => docs.filter(id => id === ids[0])
            .map(docId => ({ docId, matched: true, taskIds: order.slice() }));
        await window.testSwitch('all');
        const shared = structuredClone(await window.testSwitch('work'));
        if (scenario === 'later' || scenario === 'race') window.editWork();
        if (scenario === 'race') window.changeDuringRead = true;
        if (scenario === 'expired') for (const entry of __tmGroupSessionTaskCache.values()) entry.t -= 20000;
        if (scenario === 'editor') order.reverse();
        if (scenario === 'heading') SettingsStore.data.taskHeadingLevel = 'h4';
        if (scenario === 'same') state.viewMode = 'kanban';
        else state.viewMode = 'checklist';
        return { shared, again: await window.testSwitch('all') };
    };
    window.changeSecondDoc = () => { tree[1].tasks[0].hash = 'second-change'; };
    window.testSwitch = async (group, change = false) => {
        restored = selection = undefined; probes.length = reads.length = loads.length = observed.length = phases.length = 0;
        if (change) { target.hash = 'intermediate'; window.changeDuringRead = true; }
        await window.tmSwitchDocGroup(group);
        return { phases, mode: state.viewMode, diagnostics: { lookup: selection?.lookup,
            sessionStatus: selection?.sessionStatus, firstCheckpoint: selection?.firstCheckpoint,
            pendingCheckpoint: selection?.pendingCheckpoint, freshnessStatus: probes[0]?.status,
            changedDocCount: probes[0]?.changed, recheckStatus: probes[1]?.status },
            restored: { reusedDocCount: restored?.reusedDocCount },
            reads, loads, observed,
            count: state.filteredTasks.length, task: state.flatTasks[target.id]?.content,
            workTask: state.flatTasks[tree[1].tasks[0].id]?.content,
            rendered: !!state.modal.querySelector('.tm-kanban-card[data-id="' + target.id + '"]') };
    };
})();`;

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1200, height: 850 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.fulfill(route.request().isNavigationRequest()
            ? { contentType: 'text/html', body: '<!doctype html><div id="host" style="height:850px"></div>' }
            : { json: { code: 0, data: [] } }));
        const resetFixture = async () => {
            await page.goto('http://127.0.0.1/');
            await page.addStyleTag({ content: read('src/basecoat/basecoat.css') + read('task-horizon.css') });
            await page.addScriptTag({ content: fixture });
        };
        await resetFixture();
        assert.deepEqual(errors, []);
        const titleMetrics = await page.evaluate(() => testTitleBatch());
        console.log('Title batches', titleMetrics);
        for (const row of titleMetrics) {
            assert.equal(row.after, row.mode === 'disabled' ? 0 : 1);
            assert.equal(row.before, row.mode === 'disabled' ? 0 : 75);
            assert.equal(row.ranges, 1);
            assert.equal(row.nonEmpty, row.mode === 'disabled' ? 0 : 84);
        }
        for (const scenario of ['', 'show', 'switch', 'partial', 'error', 'unknown', 'missing-row', 'flush-failed']) {
            await resetFixture();
            const result = await page.evaluate(s => testIndexReload(s), scenario);
            const diagnostics = JSON.stringify({ scenario, result });
            assert.equal(result.published, !['switch', 'partial', 'error'].includes(scenario), diagnostics);
            assert.equal(result.captured, !scenario || scenario === 'show', diagnostics);
            if (!result.published) {
                continue;
            }
            assert.equal(result.priority, 'high', diagnostics);
            assert.equal(result.card, scenario === 'show', diagnostics);
            if (!scenario) {
                assert.equal(result.saved, true, diagnostics);
                assert.equal(result.savedStamp, '20261212120000');
                assert.deepEqual(result.reloadsOnReturn, []);
                assert.equal(result.doneOnReturn, true);
            }
        }
        assert.deepEqual(errors, []);
        const expected = { 'from-combo': 'matched', 'to-combo': 'matched', later: 'revision-changed', race: 'revision-changed',
            heading: 'plan-changed', editor: 'editor-changed', expired: 'expired', pending: 'pending-write',
            'flush-failed': 'flush-failed', offline: 'probe-failed', timeout: 'timeout', stale: undefined };
        for (const [scenario, reason] of Object.entries(expected)) {
            await resetFixture();
            const board = await page.evaluate(s => testBoardRepair(s), scenario);
            assert.equal(board.repairCount, Number(reason === 'matched'), scenario);
            assert.equal(board.firstReads, 0, scenario);
            if (scenario === 'stale') {
                assert.equal(board.visible, false);
                assert.equal(board.verification, false);
                continue;
            }
            assert.equal(board.verification, true);
            assert.equal(board.visible, reason === 'matched', scenario);
            if (reason === 'matched') {
                assert.equal(board.readAtPreserved, true);
                assert.equal(board.visible, true);
                assert.equal(board.status, 'started');
                assert.equal(board.team, 'blue');
                assert.equal(board.privateTitle, 'Confirmed edit');
            }
            if (scenario === 'from-combo') {
                assert.equal(board.cachedDocs, 1);
                assert.equal(board.second, 1);
            }
            if (scenario === 'later' || scenario === 'to-combo') {
                assert.equal(board.updated, true);
            }
        }
        await resetFixture();
        for (const scenario of ['cross', 'later', 'race', 'same', 'editor', 'expired', 'heading']) {
            const { shared, again } = await page.evaluate(s => testTwoRepairs(s), scenario);
            const readIds = again.reads.flatMap(read => read.ids.map(id => Number(id.slice(-7))));
            assert.deepEqual(shared.reads, [], 'reuse shared document after a two-document repair');
            assert.deepEqual(readIds, ['expired', 'heading'].includes(scenario) ? [0, 1]
                : scenario === 'editor' ? [0] : ['later', 'race'].includes(scenario) ? [1] : [], scenario);
            if (scenario === 'same') assert.equal(again.diagnostics.lookup, 'session');
            if (scenario === 'race') {
                assert.equal(again.diagnostics.recheckStatus, 'changed');
                assert.deepEqual(again.loads, [true]);
                assert.equal(again.task, undefined);
            } else {
                assert.deepEqual(again.loads, []);
                assert.equal(again.task, 'Repaired title');
                if (scenario === 'later') assert.equal(again.workTask, 'Later edit');
                if (scenario !== 'same') assert.equal(again.diagnostics.recheckStatus, 'unchanged');
            }
            await resetFixture();
        }
        for (const scenario of ['checklist', 'kanban', 'race', 'later', 'write', 'heading', 'expired', 'flush-failed',
            'switch-back', 'switch-board', 'switch-later', 'switch-heading', 'switch-fields', 'switch-editor', 'switch-editor-moved']) {
            const recent = await page.evaluate(s => testRecentRepair(s), scenario);
            assert.equal(recent.diagnostics.changedDocCount, 1, JSON.stringify(recent.diagnostics));
            if (['checklist', 'kanban', 'switch-back', 'switch-board', 'switch-editor'].includes(scenario)) {
                assert.deepEqual(recent.reads, [], JSON.stringify(recent.diagnostics));
                assert.deepEqual(recent.phases, ['flush']);
                assert.equal(recent.diagnostics.recheckStatus, 'unchanged');
                assert.equal(recent.workTask, 'Confirmed edit');
                if (!scenario.startsWith('switch-')) assert.equal(recent.privateCopy, 'Confirmed edit');
            } else if (scenario === 'race') {
                assert.equal(recent.diagnostics.recheckStatus, 'changed');
                assert.deepEqual(recent.loads, [true]);
            } else {
                assert.deepEqual(recent.reads, [{ ids: ['20261212000000-0000001'], fresh: true }], scenario);
                assert.equal(recent.workTask, scenario.endsWith('later') ? 'Later edit' : 'Confirmed edit');
            }
            await resetFixture();
        }
        const viaLoader = await page.evaluate(() => testIndexRepair('loader'));
        assert.equal(viaLoader.count, 3107);
        assert.equal(viaLoader.title, 'Repaired title');
        assert.equal(viaLoader.rendered, true);
        assert.deepEqual(viaLoader.reads, [{ ids: ['20261212000000-0000000'], fresh: true }]);
        assert.deepEqual(viaLoader.pending, ['20261212000000-0000000']);
        await resetFixture();
        const fallback = await page.evaluate(() => testIndexRepair('loader-fallback'));
        assert.deepEqual(fallback.reads.map(read => [read.ids.length, read.fresh]), [[1, true], [287, true]]);
        assert.equal(fallback.countReads, 2);
        assert.equal(fallback.count, 3107);
        await resetFixture();
        for (const scenario of ['kanban', 'checklist', 'other-edit', 'missing-row', 'stale', 'view', 'offline', 'replaced', 'pending', 'flush-failed']) {
            const result = await page.evaluate(s => testIndexRepair(s), scenario);
            assert.equal(result.original, 'old');
            assert.equal(result.listed, '20261212115959');
            assert.equal(result.pending, 0);
            assert.ok(result.observed.every(row => row.groupSize === 2 && !row.hasTarget), 'no partial publication');
            if (scenario === 'kanban' || scenario === 'checklist') {
                if (scenario === 'checklist') {
                    assert.deepEqual(result.fields, ['high', '2026-12-14', 'Blue', 'Review', '#223344', 1000]);
                    assert.deepEqual(result.reloaded, result.fields);
                    assert.equal(result.oversized, true);
                    assert.equal(result.instances, 1);
                }
                assert.equal(result.count, scenario === 'checklist' ? 3108 : 3107, JSON.stringify(result));
                assert.equal(result.groupSize, 287);
                assert.equal(result.title, 'Repaired title');
                assert.deepEqual(result.probes.map(p => [p.count, p.changed, p.status]), [[4, 1, 'changed'], [287, 0, 'unchanged']]);
                assert.equal(result.observed.length, 2);
                assert.deepEqual(result.reads, [{ ids: ['20261212000000-0000000'], fresh: true }]);
            } else {
                assert.equal(result.count, 0, scenario);
                assert.equal(result.groupSize, 2, scenario);
                assert.equal(result.title, undefined, scenario);
                if (scenario === 'flush-failed') assert.deepEqual(result.reads, []);
            }
            await resetFixture();
        }
        // A background repair can finish before the user changes completed visibility.
        // The session stores the full tree. Recheck it and project with the new setting.
        await page.evaluate(() => verifyWork());
        await page.evaluate(() => tmToggleShowCompletedTasks(true));
        await page.evaluate(() => testSwitch('all'));
        const expandedWork = await page.evaluate(() => testSwitch('work'));
        assert.equal(expandedWork.diagnostics.sessionStatus, 'visibility-changed');
        assert.equal(expandedWork.diagnostics.lookup, 'session');
        assert.equal(expandedWork.diagnostics.freshnessStatus, 'unchanged');
        assert.equal(expandedWork.observed.length, 1);
        assert.deepEqual(expandedWork.reads, []);
        assert.deepEqual(expandedWork.loads, []);
        assert.equal(expandedWork.count, 178);
        assert.equal(expandedWork.workTask, 'Confirmed edit');
        await page.evaluate(() => testSwitch('all'));
        await page.evaluate(() => editWork());
        const changedWork = await page.evaluate(() => testSwitch('work'));
        assert.equal(changedWork.diagnostics.sessionStatus, 'visibility-changed');
        assert.equal(changedWork.diagnostics.freshnessStatus, 'changed');
        assert.equal(changedWork.diagnostics.recheckStatus, 'unchanged');
        assert.equal(changedWork.reads.length, 1);
        assert.equal(changedWork.workTask, 'Later edit');
        assert.deepEqual(errors, []);
        await resetFixture();
        await page.evaluate(() => stageFirstCheckpoint('checklist'));
        const listFirst = await page.evaluate(() => testSwitch('all'));
        assert.equal(listFirst.diagnostics.lookup, 'session', JSON.stringify(listFirst.diagnostics));
        assert.equal(listFirst.diagnostics.firstCheckpoint, true);
        assert.equal(listFirst.diagnostics.freshnessStatus, 'unchanged');
        assert.equal(listFirst.count, 544);
        assert.deepEqual(listFirst.reads, []);
        assert.deepEqual(listFirst.loads, []);
        await resetFixture();
        const shortcutList = page.locator('.tm-shortcut-list');
        await shortcutList.evaluate(list => { list.scrollTop = 272; });
        const first = await page.evaluate(() => testSwitch('all'));
        console.log('Repair:', first);
        assert.deepEqual(first.reads, [{ ids: ['20261212000000-0000000'], fresh: true }]);
        assert.deepEqual(first.loads, []);
        assert.equal(first.diagnostics.recheckStatus, 'unchanged');
        assert.equal(first.restored.reusedDocCount, 34, 'only unchanged pooled documents may skip the second copy');
        assert.deepEqual(first.phases, ['flush', 'prefetch', 'tasks']);
        assert.equal(first.observed.length, 2);
        assert.ok(first.observed.every(row => row.groupSize === 2 && !row.hasTarget));
        assert.equal(first.task, 'Repaired title');
        assert.equal(first.count, 544);
        assert.equal(first.rendered, true);
        assert.equal(await shortcutList.locator('.tm-shortcut-row').count(), 45);
        assert.equal(await shortcutList.evaluate(list => list.scrollTop), 272);
        assert.equal(await page.locator('.tm-shortcut-scroll-thumb').evaluate(thumb => thumb.hidden), false);
        const workRepair = await page.evaluate(() => testSwitch('work'));
        assert.equal(await shortcutList.evaluate(list => list.scrollTop), 272);
        assert.deepEqual(workRepair.reads, [{ ids: ['20261212000000-0000001'], fresh: true }]);
        assert.equal(workRepair.diagnostics.recheckStatus, 'unchanged');
        assert.deepEqual(await page.evaluate(() => testSharedSession()), { retained: true, fastRestore: false });
        const repeat = await page.evaluate(() => testSwitch('all'));
        console.log('Repeat:', repeat);
        assert.equal(repeat.diagnostics.lookup, 'session');
        assert.equal(repeat.diagnostics.freshnessStatus, 'unchanged');
        assert.equal(repeat.observed.length, 1);
        assert.deepEqual(repeat.reads, []);
        assert.deepEqual(repeat.loads, []);
        assert.equal(repeat.task, first.task);
        assert.equal(repeat.count, first.count);
        const saved = await (await page.waitForFunction(() => checkpoint(), null, { polling: 100, timeout: 22000 })).jsonValue();
        assert.equal(saved, 35);
        await page.evaluate(() => testSwitch('work'));
        const afterSave = await page.evaluate(() => testSwitch('all'));
        assert.equal(afterSave.restored.reusedDocCount, 35);
        assert.equal(afterSave.diagnostics.lookup, 'exact');
        assert.equal(afterSave.diagnostics.pendingCheckpoint, false);
        assert.equal(afterSave.diagnostics.freshnessStatus, 'unchanged');
        assert.deepEqual(afterSave.reads, []);
        assert.equal(afterSave.task, first.task);
        await page.evaluate(() => testSwitch('work'));
        const raced = await page.evaluate(() => testSwitch('all', true));
        assert.equal(raced.diagnostics.recheckStatus, 'changed');
        assert.deepEqual(raced.loads, [true]);
        assert.equal(raced.task, undefined);
        assert.deepEqual(await page.evaluate(() => testSharedSession(true)), { retained: false, fastRestore: false });
        const history = await page.evaluate(() => testIndexHistory());
        assert.equal(history.restored.taskCount, 3);
        assert.equal(history.indexed, 1);
        assert.equal(history.expanded, 2);
        assert.deepEqual(history.sessionChecks, [{ missing: false, complete: 3 }, { missing: false, complete: 3 }]);
        assert.equal(history.repacked, 1);
        assert.equal(history.first, 'Old occurrence');
        assert.equal(history.moved, 'moved');
        assert.deepEqual(history.occurrences, ['first', 'moved']);
        assert.equal(history.readOnly, true);
        assert.deepEqual(errors, []);
        await resetFixture();
        assert.deepEqual(await page.evaluate(() => verifyWork()), {
            complete: true, changed: true, task: 'Confirmed edit', verifiedOnly: true, fastRestore: false,
        });
        const shared = await page.evaluate(() => testSwitch('all'));
        assert.equal(shared.diagnostics.recheckStatus, 'unchanged');
        const back = await page.evaluate(() => testSwitch('work'));
        assert.equal(back.diagnostics.lookup, 'session');
        assert.equal(back.diagnostics.freshnessStatus, 'unchanged');
        assert.equal(back.observed.length, 1);
        assert.deepEqual(back.reads, []);
        assert.deepEqual(back.loads, []);
        assert.equal(back.workTask, 'Confirmed edit');
        await page.evaluate(() => testSwitch('all'));
        await page.evaluate(() => editWork());
        const later = await page.evaluate(() => testSwitch('work'));
        assert.equal(later.diagnostics.lookup, 'session');
        assert.equal(later.diagnostics.freshnessStatus, 'changed');
        assert.equal(later.diagnostics.recheckStatus, 'unchanged');
        assert.deepEqual(later.reads, [{ ids: ['20261212000000-0000001'], fresh: true }]);
        assert.equal(later.workTask, 'Later edit');
        assert.deepEqual(errors, []);
        await resetFixture();
        assert.deepEqual(await page.evaluate(() => stageFirstCheckpoint()), { noPending: true, otherScope: true, busy: true });
        const firstCheckpoint = await page.evaluate(() => testSwitch('all'));
        assert.equal(firstCheckpoint.restored.reusedDocCount, 0, 'a reusable session must keep its private task tree');
        assert.equal(firstCheckpoint.diagnostics.lookup, 'session', JSON.stringify(firstCheckpoint.diagnostics));
        assert.equal(firstCheckpoint.diagnostics.firstCheckpoint, true);
        assert.equal(firstCheckpoint.diagnostics.freshnessStatus, 'unchanged');
        assert.equal(firstCheckpoint.observed.length, 1);
        assert.equal(firstCheckpoint.count, 544);
        assert.equal(firstCheckpoint.task, 'Repaired title');
        assert.deepEqual(firstCheckpoint.reads, []);
        assert.deepEqual(firstCheckpoint.loads, []);
        const initialSave = await (await page.waitForFunction(() => checkpoint(), null, { timeout: 15000 })).jsonValue();
        assert.equal(initialSave, 35);
        await resetFixture();
        await page.evaluate(() => stageFirstCheckpoint());
        const firstRace = await page.evaluate(() => testSwitch('all', true));
        assert.equal(firstRace.diagnostics.firstCheckpoint, true);
        assert.equal(firstRace.diagnostics.recheckStatus, 'changed');
        assert.deepEqual(firstRace.loads, [true]);
        assert.equal(firstRace.task, undefined, 'a racing edit cannot publish the in-memory candidate');
        assert.deepEqual(errors, []);
        await resetFixture();
        assert.deepEqual(await page.evaluate(() => testSnapshotOwnership()), {
            first: 35, second: 0, shared: true, independent: true, intact: true,
        });
        assert.deepEqual(errors, []);
        await resetFixture();
        const checklist = await page.evaluate(() => testChecklist());
        assert.equal(checklist.mode, 'checklist');
        assert.equal(checklist.diagnostics.recheckStatus, 'unchanged');
        assert.deepEqual(checklist.phases, ['flush', 'prefetch', 'tasks']);
        assert.equal(checklist.task, 'Repaired title');
        assert.equal(checklist.count, 544);
        assert.deepEqual(checklist.loads, []);
        await page.evaluate(() => tmToggleShowCompletedTasks(true));
        await page.evaluate(() => testSwitch('work'));
        const backToChecklist = await page.evaluate(() => testSwitch('all'));
        assert.equal(backToChecklist.mode, 'checklist');
        assert.equal(backToChecklist.diagnostics.lookup, 'session');
        assert.equal(backToChecklist.diagnostics.sessionStatus, 'visibility-changed');
        assert.equal(backToChecklist.count, 3107);
        assert.equal(backToChecklist.diagnostics.freshnessStatus, 'unchanged');
        assert.deepEqual(backToChecklist.observed, [{ groupSize: 2, hasTarget: false }],
            'a late detail read must not add the outgoing group task to the new flat map');
        assert.deepEqual(backToChecklist.reads, []);
        assert.deepEqual(backToChecklist.loads, []);
        assert.equal(backToChecklist.task, 'Repaired title');
        await page.evaluate(() => testSwitch('work'));
        const checklistRace = await page.evaluate(() => testSwitch('all', true));
        assert.equal(checklistRace.diagnostics.lookup, 'session');
        assert.equal(checklistRace.diagnostics.recheckStatus, 'changed');
        assert.deepEqual(checklistRace.loads, [true]);
        assert.equal(checklistRace.task, undefined);
        for (const fault of ['', 'secondMissing', 'secondFailure', 'orderMissing', 'retrySql']) {
            await resetFixture();
            const repair = await page.evaluate(async flag => {
                changeSecondDoc();
                if (flag) window[flag] = true;
                return testSwitch('all');
            }, fault);
            assert.equal(repair.diagnostics.changedDocCount, 2);
            assert.deepEqual(repair.phases.slice(0, 4), ['flush', 'prefetch', 'prefetch', 'tasks']);
            const fallbackCount = fault.startsWith('second') ? 1 : (fault ? 2 : 0);
            assert.equal(repair.phases.filter(p => p === 'order').length, fallbackCount);
            assert.equal(repair.diagnostics.recheckStatus, 'unchanged');
            assert.equal(repair.task, 'Repaired title');
            assert.deepEqual(repair.loads, []);
        }
        for (const fault of ['orderFailure', 'orderMissing', 'retrySql']) {
            await resetFixture();
            const repair = await page.evaluate(async flag => { window[flag] = true; return testSwitch('all'); }, fault);
            assert.deepEqual(repair.phases, ['flush', 'prefetch', 'tasks', ...(fault === 'retrySql' ? ['tasks'] : []), 'order'], fault);
            assert.equal(repair.diagnostics.recheckStatus, 'unchanged');
            assert.equal(repair.task, 'Repaired title');
            assert.deepEqual(repair.loads, []);
        }
        assert.deepEqual(errors, []);
        console.log('Kanban group switch: shared repair, verified session, concurrent edit, isolated restore and order read fallbacks passed.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
