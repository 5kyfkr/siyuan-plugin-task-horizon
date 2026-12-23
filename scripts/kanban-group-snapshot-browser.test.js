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
            fieldReadKey: __tmTaskStore.fieldReadKey(),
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
    const scheduleGroupVerify = __tmScheduleDocGroupSwitchVerifyAfterFirstPaint;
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
            API.getTaskCountsByDocuments = async () => { phases.push('counts'); countReads++; return { map: counts }; };
            if (scenario === 'loader-fallback') window.changeDuringRead = true;
            await window.tmSwitchDocGroup('all');
            return { count: Object.keys(state.flatTasks).length, reads, countReads, readOrder: phases.filter(p => p === 'tasks' || p === 'counts'), rendered: !!state.modal.querySelector('.tm-kanban-card[data-id="' + target.id + '"]'),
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
        task.dateMode = 'rollup';
        const attachments = Array.from({ length: 350 }, (_, i) => 'assets/' + 'long-file-name-'.repeat(5) + i + '.png');
        const oversized = __tmBuildTaskIndexBlockEntry({ ...task, attachments, attachmentCount: attachments.length });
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
            sessionChecks, dateMode: state.flatTasks[task.id].dateMode, incomplete: oversized.incomplete,
            occurrences: instances.map(t => t.recurringCompletionId).sort(), readOnly: instances.every(t => t.isRecurringInstanceReadOnly),
            first: sourceDoc.tasks[0].content, repacked: __tmBuildTaskIndexDocEntry(sourceDoc).taskCount,
            moved: state.taskTree.find(d => d.id === empty)?.tasks[0]?.recurringCompletionId };
    };
    window.testMobileGroupPreview = async (mode, scenario) => {
        const info = __tmRuntimeHost.getInfo;
        __tmRuntimeHost.getInfo = () => ({ ...info(), runtimeMobileClient: true });
        state.viewMode = mode;
        SettingsStore.data.enabledViews = [mode];
        loadSelectedDocuments = realLoader;
        __tmScheduleDocGroupSwitchVerifyAfterFirstPaint = scheduleGroupVerify;
        const saved = [];
        __tmSchedulePersistTaskSnapshot = opts => saved.push([opts.groupId, !!state.__tmBoardSnapshotPreview]);
        let release, started;
        const probing = new Promise(resolve => { started = resolve; });
        const wait = new Promise(resolve => { release = resolve; });
        const read = API.getTaskFreshnessByDocuments;
        API.getTaskFreshnessByDocuments = async docs => {
            started(); await wait;
            return read(docs);
        };
        if (scenario === 'unchanged') {
            // Same task in the outgoing group, different revision. Never promote
            // the target's row until the read-only preview is verified.
            __tmTaskStore.acceptAuthoritative([{ ...target, content: 'Outgoing' }]);
            target.hash = 'old';
            const fetch = API.getTaskFreshnessByDocuments;
            API.getTaskFreshnessByDocuments = async docs => {
                const result = await fetch(docs);
                result.map.get(ids[0]).docUpdated = '20261212120010';
                return result;
            };
        }
        const switching = window.testSwitch('all');
        await Promise.race([probing, new Promise((_, reject) => setTimeout(() => reject(Error('group probe did not start')), 5000))]);
        const preview = state.__tmBoardSnapshotPreview;
        const initial = { title: state.flatTasks[target.id]?.content, locked: __tmGetBoardSnapshotWriteError()?.code,
            spinner: state.uiInlineLoadingVisible, reads: reads.length, mounted: !!state.modal.querySelector(
                '.tm-kanban-card, .tm-checklist-item, #tmTaskTable tbody tr[data-id]') };
        if (!preview) { release(); return { initial }; }
        const old = state.flatTasks;
        const confirmed = __tmTaskStore.getConfirmed(target.id)?.content;
        const shown = state.modal.querySelector('.tm-kanban-card[data-id="' + target.id + '"]');
        if (scenario === 'switch') await window.testSwitch('work');
        if (scenario === 'race') {
            window.changeDuringRead = true;
            // Fail the strict fallback after a concurrent edit invalidates the repair.
            __tmReadViewSettings = async () => { throw Error('unavailable'); };
        }
        release(); await switching;
        for (let i = 0; i < 250 && state.__tmBoardSnapshotPreview && !state.__tmBoardSnapshotPreview.failed; i++) {
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        return { initial, saved, oldTitle: old[target.id]?.content, title: state.flatTasks[target.id]?.content,
            confirmed, final: __tmTaskStore.getConfirmed(target.id)?.content, retained: shown?.isConnected && shown.textContent.includes('Task 0'),
            reads: reads.length, group: SettingsStore.data.currentGroupId, probes: probes.map(p => p.status),
            locked: !!__tmGetBoardSnapshotWriteError(), spinner: state.uiInlineLoadingVisible };
    };
    const prepareCombo = () => {
        loadSelectedDocuments = realLoader;
        Object.assign(SettingsStore.data, { currentGroupId: 'all', enabledViews: ['comboBoard'], activeCustomBoardSetId: 'combo',
            customBoardSets: [{ id: 'combo', name: 'Board', boards: [
                { id: 'one', name: 'Column', scope: { mode: 'docs', docIds: work }, groupMode: 'none' },
            ] }] });
        state.viewMode = 'comboBoard';
        state.__tmCustomBoardLoading = true;
        __tmResolveCustomBoardSetDocumentScopes = async () => ({ docIds: work, boardDocIds: { one: work }, boardSequenceScopes: {} });
    };
    window.testScopeChange = async ({ mode, scenario }) => {
        const combo = mode === 'comboBoard';
        if (combo) prepareCombo();
        loadSelectedDocuments = realLoader;
        SettingsStore.data.currentGroupId = 'all';
        __tmEnsureFilterRulesLoaded = async () => [];
        __tmRefreshNotebookCache = async () => {};
        __tmScheduleSilentCacheVerifyAfterFirstPaint = () => true;
        const added = ids[3], empty = ids[100];
        const next = scenario === 'order' ? [...work].reverse() : scenario === 'remove' ? [work[1]]
            : scenario === 'swap' ? [added, work[1]] : ['column', 'canonical'].includes(scenario) ? work : [...work, added, empty];
        SettingsStore.data.selectedDocIds = next;
        if (scenario === 'canonical') state.taskTree.reverse(); // snapshot IDs are sorted even if its stored tree is not
        const payload = __tmBuildTaskSnapshotPayload({ docIds: work, groupId: 'all', queryLimit: __TM_TASK_INDEX_QUERY_LIMIT });
        const pool = __tmCreateEmptyTaskSnapshotStore();
        pool.snapshots[payload.scopeKey] = __tmBuildTaskSnapshotRecordForStore(payload, pool);
        pool.order = [payload.scopeKey];
        __tmTaskSnapshotStoreCache = __tmBuildTaskSnapshotStore(pool);
        __tmTaskIndexStoreCache = scenario === 'swap' ? null : {
            docs: Object.fromEntries(tree.slice(1, 3).map(doc => [doc.id, __tmBuildTaskIndexDocEntry(doc)])),
        };
        let strict = 0, counts = 0, saved, diskReads = 0;
        const readIndex = __tmLoadTaskIndexStore;
        __tmLoadTaskIndexStore = opts => {
            if (!__tmTaskIndexStoreCache) diskReads++;
            return readIndex(opts);
        };
        const resolveScope = opts => {
            if (opts.scopeProof && !strict) { opts.scopeProof.stale = true; return work; }
            if (opts.strictScope) strict++;
            return next;
        };
        resolveDocIdsFromGroups = async opts => resolveScope(opts);
        if (combo) __tmResolveCustomBoardSetDocumentScopes = async (set, opts) => {
            const docIds = resolveScope(opts);
            const column = scenario === 'column' && opts.strictScope ? [work[1]] : docIds;
            return { docIds, boardDocIds: { one: column }, boardSequenceScopes: { one: [{ kind: 'docGroup', boardKey: 'all', docIds: column }] } };
        };
        API.getTaskCountsByDocuments = async docIds => {
            counts++;
            return { map: new Map(docIds.map(id => [id, tree.find(d => d.id === id)?.tasks.length || 0])) };
        };
        if (scenario === 'add') state.__tmCacheFirstPaintNeedsVerify = true; // superseded first paint
        __tmSchedulePersistTaskSnapshot = opts => {
            if (__tmCanPersistTaskSnapshotProjection(opts.docIds, state.flatTasks, opts)) saved = opts.docIds;
        };
        const query = API.getTasksByDocuments, locked = [], observedScopes = [];
        API.getTasksByDocuments = async (...args) => {
            locked.push(!!__tmGetBoardSnapshotWriteError());
            observedScopes.push([state.__tmLoadedDocIdsForTasks, state.__tmCustomBoardSourceDocIdsByBoard?.one]);
            const result = await query(...args);
            if (scenario === 'race' && reads.length === 1) {
                Object.assign(tree[1].tasks[0], { content: 'New title', markdown: '- [ ] New title', hash: 'new' });
                __tmTaskStore.invalidateSource([work[0]]);
            }
            return result;
        };
        const source = combo ? 'shortcut-combo-board' : 'shortcut';
        const options = { source, preferFastFirstPaint: true, boardSnapshotFirstPaint: true, skipSessionRestoreFirstPaint: true };
        await realLoader(options);
        const preview = !!__tmGetBoardSnapshotWriteError();
        for (let i = 0; i < 200 && state.__tmBoardSnapshotPreview && !state.__tmBoardSnapshotPreview.failed; i++) {
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        if (scenario === 'repeat') {
            __tmTaskSnapshotStoreCache = __tmCreateEmptyTaskSnapshotStore();
            await realLoader({ ...options, skipDocSessionRestoreFirstPaint: true });
        }
        return { reads, strict, counts, saved, locked, preview, added, next, probes, observedScopes, work, diskReads,
            unlocked: !__tmGetBoardSnapshotWriteError() && !state.uiInlineLoadingActive,
            scope: state.__tmLoadedDocIdsForTasks, tree: state.taskTree.filter(d => d.tasks.length).map(d => d.id), empty,
            column: state.__tmCustomBoardSourceDocIdsByBoard?.one,
            projected: combo && [...new Set(state.customBoardProjection.flatMap(c => c.tasks.map(t => t.root_id)))],
            title: state.flatTasks[tree[1].tasks[0].id]?.content,
            count: Object.keys(state.flatTasks).length,
            expected: tree.filter(d => next.includes(d.id)).reduce((sum, d) => sum + d.tasks.length, 0) };
    };
    window.testRecurringAfterPaint = async ({ source, supersede, changed }) => {
        prepareCombo();
        __tmTaskSnapshotStoreCache = __tmCreateEmptyTaskSnapshotStore();
        __tmTaskIndexStoreCache = { docs: {} };
        API.getTaskCountsByDocuments = async () => ({ map: new Map(work.map(id => [id, tree.find(d => d.id === id).tasks.length])) });
        tree[1].tasks[0].repeatState = { lastCompletionId: 'earlier' };
        const calls = [], refreshes = [];
        __tmRefreshViewsAfterTaskMutation = opts => refreshes.push(opts.taskIds.length);
        __tmReconcileRecurringTasksOnLoad = async ids => {
            calls.push({ count: ids.length, card: !!state.modal.querySelector('.tm-kanban-card'),
                combo: state.modal.dataset.tmRenderMode === 'comboBoard' });
            return changed;
        };
        const afterPaint = __tmScheduleAfterNextPaint, jobs = [];
        __tmScheduleAfterNextPaint = fn => jobs.push(fn);
        await realLoader({ source, preferFastFirstPaint: true, boardSnapshotFirstPaint: true });
        const before = calls.length;
        __tmScheduleAfterNextPaint = afterPaint;
        if (supersede) state.__tmDocumentLoadGeneration++;
        for (const fn of jobs) await fn();
        return { before, calls, refreshes, reads: reads.length };
    };
    window.testBorrowedBoard = async (source = 'shortcut-combo-board') => {
        prepareCombo();
        let release;
        const wait = new Promise(resolve => { release = resolve; });
        const read = API.getTaskFreshnessByDocuments;
        API.getTaskFreshnessByDocuments = async docs => { await wait; return read(docs); };
        await realLoader({ source, preferFastFirstPaint: true, boardSnapshotFirstPaint: true });
        const first = { group: SettingsStore.data.currentGroupId, readOnly: !!__tmGetBoardSnapshotWriteError(), reads: reads.length,
            docs: state.__tmLoadedDocIdsForTasks.length, card: !!state.modal.querySelector('.tm-kanban-card'),
            borrowed: !!state.__tmBoardSnapshotPreview?.previewFlat };
        release();
        for (let i = 0; i < 250 && state.__tmBoardSnapshotPreview && !state.__tmBoardSnapshotPreview.failed; i++) {
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        return { first, unlocked: !__tmGetBoardSnapshotWriteError(), reads: reads.length };
    };
    window.testVerifiedReturn = async (laterEdit) => {
        // The phone changes boards before the delayed disk checkpoint. Repair six
        // documents, not just the one/two covered by the overlapping-doc shortcut.
        for (const doc of tree.slice(1, 6)) doc.tasks[0].hash = 'also-new';
        await testMobileGroupPreview('kanban', 'repair');
        const repaired = reads[0]?.ids.length;
        state.flatTasks[target.id].content = 'Only in this view';
        await testBorrowedBoard('custom-board-change');
        SettingsStore.data.enabledViews = ['kanban', 'comboBoard'];
        state.viewMode = 'kanban';
        if (laterEdit) Object.assign(target, { hash: 'later', content: 'New edit', markdown: '- [ ] New edit' });
        reads.length = probes.length = 0;
        await realLoader({ source: 'custom-board-view-switch', preferFastFirstPaint: true, boardSnapshotFirstPaint: true });
        const first = state.flatTasks[target.id]?.content;
        const locked = !!state.__tmBoardSnapshotPreview?.previewFlat;
        for (let i = 0; i < 250 && state.__tmBoardSnapshotPreview && !state.__tmBoardSnapshotPreview.failed; i++) {
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        const opts = { groupId: 'all', docIds: ids, boardPreview: true, repairPreviewMode: 'kanban' };
        const session = await loadScope(opts);
        const unguarded = !!__tmRestoreTaskSnapshotIntoState(session, opts);
        __tmTaskStore.invalidateSource([target.root_id]);
        const invalidated = await loadScope(opts);
        return { repaired, first, locked, reads: reads.map(r => r.ids.length), probes: probes.map(p => p.status),
            title: state.flatTasks[target.id]?.content, unlocked: !__tmGetBoardSnapshotWriteError(),
            verified: !!session?.verifiedPreview, unguarded, staleReuse: !!invalidated?.verifiedPreview };
    };
    window.testPreviewBatch = async (mismatch = false) => {
        const doc = tree[1];
        doc.tasks = tree.flatMap(d => d.tasks).slice(0, 1305).map(t => ({ ...t, root_id: doc.id }));
        state.taskTree = structuredClone([doc]); state.__tmLoadedDocIdsForTasks = [doc.id];
        __tmReplaceFlatTasksThroughTaskStore(__tmBuildFlatTasksFromTaskSnapshotTree(state.taskTree), { authoritative: true });
        __tmRecomputeTaskProjection({ reason: 'test' });
        const old = state.flatTasks, id = doc.tasks[0].id, removed = doc.tasks.pop().id;
        __tmStartBoardSnapshotPreview();
        Object.assign(doc.tasks[0], { markdown: '- [ ] New title', hash: 'changed' });
        const { map } = await API.getTaskFreshnessByDocuments([doc.id]);
        if (mismatch) map.get(doc.id).taskCount++;
        const ok = await __tmRefreshAffectedDocsIncrementally({ docIds: [doc.id], docFreshnessMap: map,
            forceDocRefresh: true, forcePositionRank: true, commitView: false, persistCaches: false,
            withFilters: false, reason: 'board-snapshot-refresh' });
        if (mismatch) return { ok, retained: old === state.flatTasks, confirmed: !!__tmTaskStore.getConfirmed(removed) };
        return { ok, phases: phases.slice(), title: state.flatTasks[id].content, oldTitle: old[id].content,
            removed: !!old[removed] && !state.flatTasks[removed] && !__tmTaskStore.getConfirmed(removed) };
    };
    // Hold the original freshness read until the next group has rendered its own preview.
    window.testInterruptedGroup = async useIndex => {
        loadSelectedDocuments = realLoader;
        __tmScheduleDocGroupSwitchVerifyAfterFirstPaint = scheduleGroupVerify;
        if (useIndex) SettingsStore.data.currentGroupId = 'all';
        const saved = [];
        __tmSchedulePersistTaskSnapshot = opts => { saved.push([opts.groupId, !!state.__tmBoardSnapshotPreview]); };
        let releaseOld, releaseNew;
        const check = __tmProbeCurrentGroupTaskFreshness;
        __tmProbeCurrentGroupTaskFreshness = () => new Promise(resolve => { releaseOld = resolve; });
        const previous = __tmStartBoardSnapshotPreview();
        const oldRead = previous.refresh();
        __tmProbeCurrentGroupTaskFreshness = check;
        const result = useIndex ? await testColdGroupIndex('match') : await testSwitch('all');
        const current = state.__tmBoardSnapshotPreview;
        const scope = state.__tmLoadedDocIdsForTasks;
        const card = state.modal.querySelector('.tm-kanban-card');
        __tmProbeCurrentGroupTaskFreshness = () => new Promise(resolve => { releaseNew = resolve; });
        releaseOld({ status: 'unchanged' });
        await oldRead;
        const transferred = !!current && current !== previous && !current.failed && current === state.__tmBoardSnapshotPreview;
        const painted = !!card && scope.length === (useIndex ? work.length : ids.length);
        if (!transferred) return { transferred, painted, reads: result.reads };
        let verify;
        const refresh = current.refresh;
        current.refresh = () => (verify = refresh());
        await new Promise(resolve => __tmScheduleAfterNextPaint(resolve));
        const locked = __tmGetBoardSnapshotWriteError()?.code === 'BOARD_SNAPSHOT_READ_ONLY';
        const spinner = !!state.modal.querySelector('.tm-inline-loading-overlay--topbar .tm-inline-loading-spinner');
        releaseNew({ status: 'unchanged' });
        await verify;
        return { transferred, painted, reads: result.reads, locked, spinner, saved,
            unlocked: !__tmGetBoardSnapshotWriteError() && !state.uiInlineLoadingActive,
            retained: scope === state.__tmLoadedDocIdsForTasks && card === state.modal.querySelector('.tm-kanban-card') };
    };
    // Neither the pending session nor the persisted index covers this group alone.
    window.testOverlappingGroup = async (scenario) => {
        const selected = [ids[1], ids[3], ids[4], ids[100]];
        const [shared, indexed, added] = [tree[1], tree[3], tree[4]];
        const row = shared.tasks[0];
        Object.assign(row, { priority: 'high', start_date: '2026-12-14', startDate: '2026-12-14',
            taskDateColor: '#223344', customStatus: 'todo', customFieldValues: { project: 'Blue' } });
        const counts = new Map(ids.map(id => [id, tree.find(doc => doc.id === id)?.tasks.length || 0]));
        resolveDocIdsFromGroups = async ({ groupId = SettingsStore.data.currentGroupId } = {}) => groupId === 'work' ? work : selected;
        __tmTaskSnapshotStoreCache = { snapshots: {} };
        __tmTaskSnapshotPendingDocSaves.clear();
        __tmEnsureFilterRulesLoaded = async () => [];
        __tmRefreshNotebookCache = async () => {};
        API.getTaskCountsByDocuments = async () => ({ map: counts });
        __tmTaskIndexStoreCache = { docs: scenario === 'memory' ? {} : { [indexed.id]: __tmBuildTaskIndexDocEntry(indexed) } };
        loadSelectedDocuments = realLoader;
        const checkpoint = { docIds: work, groupId: 'work', viewMode: 'kanban', rememberDocuments: true,
            readPlan: { h2Ready: true, flowReady: true } };
        __tmRememberGroupSessionTaskState(checkpoint);
        const cached = __tmDocSessionTaskCache.get(shared.id);
        if (scenario.startsWith('return-gap')) {
            SettingsStore.data.currentGroupId = 'all';
            SettingsStore.data.enabledViews = ['kanban', 'checklist', 'list', 'comboBoard'];
            state.__tmLoadedDocIdsForTasks = selected.filter(id => id !== added.id);
            state.taskTree = [shared]; // nonempty indexed document evicted, empty document pruned
            state.flatTasks = __tmBuildFlatTasksFromTaskSnapshotTree(state.taskTree);
            __tmRememberGroupSessionTaskState({ ...checkpoint, groupId: 'all', docIds: state.__tmLoadedDocIdsForTasks });
            if (!__tmRememberCustomBoardReturnScope()) throw new Error('expected reusable checkpoint');
            state.viewMode = 'comboBoard';
            state.modal.dataset.tmRenderMode = 'comboBoard';
            const stale = scenario === 'return-gap-stale';
            if (stale) resolveDocIdsFromGroups = async opts => {
                if (opts.strictScope && opts.forceRefreshScope && opts.skipPersistedScope && opts.skipResolvedDocIdsCache) return selected;
                if (opts.scopeProof) opts.scopeProof.stale = true;
                return selected.filter(id => id !== added.id);
            };
            let countsRead = 0, sessions = 0, locked = false;
            const snapshots = [];
            API.getTaskCountsByDocuments = async () => { countsRead++; return { map: counts }; };
            const snapshot = __tmLoadTaskSnapshotForScope;
            __tmLoadTaskSnapshotForScope = opts => { snapshots.push(!!opts.boardPreview); return snapshot(opts); };
            const session = __tmRestoreDocSessionTaskState;
            __tmRestoreDocSessionTaskState = opts => { sessions++; return session(opts); };
            const query = API.getTasksByDocuments;
            API.getTasksByDocuments = async (...args) => {
                locked = __tmIsBoardScopePending() && state.modal.dataset.tmRenderMode === 'comboBoard';
                return query(...args);
            };
            await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error('missing return load')), 4000);
                loadSelectedDocuments = opts => realLoader(opts).then(value => { clearTimeout(timer); resolve(value); return value; }, reject);
                window.tmSwitchViewMode(stale ? 'checklist' : 'kanban');
            });
            return { reads, countsRead, sessions, snapshots, locked, selected, added: added.id,
                scope: state.__tmLoadedDocIdsForTasks, count: Object.keys(state.flatTasks).length,
                expected: selected.reduce((sum, id) => sum + counts.get(id), 0) };
        }
        if (scenario.startsWith('navigate-')) {
            SettingsStore.data.currentGroupId = 'all';
            const shortcut = scenario.includes('shortcut');
            if (scenario === 'navigate-shortcut-timeline') {
                state.viewMode = 'timeline';
                SettingsStore.data.enabledViews = ['timeline'];
                __tmQueryTaskMetaAttrRowsByBlockIds = async () => [{ block_id: row.id, name: 'custom-start-date', value: '2026-12-19' }];
            }
            const preview = (!shortcut || scenario.endsWith('-preview')) && __tmStartBoardSnapshotPreview();
            if (scenario === 'navigate-shortcut-stale') {
                resolveDocIdsFromGroups = async opts => {
                    if (opts.strictScope && opts.forceRefreshScope && opts.skipPersistedScope
                        && opts.skipResolvedDocIdsCache && !opts.preferFastScope) return selected;
                    if (opts.scopeProof) opts.scopeProof.stale = true;
                    return selected.filter(id => id !== added.id);
                };
            }
            if (preview) preview.docTabOrder = { scope: work };
            const read = API.getTasksByDocuments;
            const locks = [];
            API.getTasksByDocuments = async (...args) => {
                locks.push(!!__tmGetBoardSnapshotWriteError());
                return read(...args);
            };
            if (scenario === 'navigate-offline') API.getTaskFreshnessByDocuments = async () => ({ unavailable: true });
            if (['navigate-source', 'navigate-store', 'navigate-sync'].includes(scenario)) {
                const probe = API.getTaskFreshnessByDocuments;
                API.getTaskFreshnessByDocuments = async (...args) => {
                    API.getTaskFreshnessByDocuments = probe;
                    const meta = await probe(...args);
                    if (scenario === 'navigate-source') __tmTaskStore.invalidateSource([shared.id]);
                    if (scenario === 'navigate-store') __tmTaskStore.acceptAuthoritative([row]);
                    if (scenario === 'navigate-sync') state.__tmSyncEpoch = (state.__tmSyncEpoch || 0) + 1;
                    return meta;
                };
            }
            if (scenario === 'navigate-hit' || scenario === 'navigate-late-edit') {
                __tmTaskIndexStoreCache.docs[added.id] = __tmBuildTaskIndexDocEntry(added);
            }
            if (scenario === 'navigate-late-edit') {
                const visibility = globalThis.__tmProjectVisibility;
                const prepare = visibility.prepareTaskHeadings;
                visibility.prepareTaskHeadings = async tasks => {
                    await prepare(tasks);
                    visibility.prepareTaskHeadings = prepare;
                    Object.assign(row, { hash: 'external', content: 'External edit', markdown: '- [ ] External edit' });
                    __tmTaskStore.invalidateSource([shared.id]);
                };
            }
            await realLoader({ source: shortcut ? 'shortcut' : 'custom-board-view-switch', boardSnapshotFirstPaint: true,
                preferFastFirstPaint: true, forceFreshTasks: scenario === 'navigate-forced',
                skipSessionRestoreFirstPaint: shortcut, skipDocSessionRestoreFirstPaint: shortcut });
            return { reads, locks, title: state.flatTasks[row.id]?.content, date: state.flatTasks[row.id]?.startDate,
                scope: state.__tmLoadedDocIdsForTasks, selected, added: added.id,
                count: Object.keys(state.flatTasks).length, expected: selected.reduce((sum, id) => sum + counts.get(id), 0),
                unlocked: !__tmGetBoardSnapshotWriteError() && !state.uiInlineLoadingActive && !state.__tmCustomBoardScopedOrder };
        }
        if (scenario === 'changed') Object.assign(row, { hash: 'same-second', content: 'Updated', markdown: '- [ ] Updated' });
        if (scenario === 'invalid') __tmTaskStore.invalidateSource([shared.id]);
        if (scenario === 'expired') cached.t -= 11 * 60 * 1000;
        if (scenario === 'fields') cached.fieldReadKey = 'old';
        if (scenario === 'unproven') __tmRememberDocSessionTaskEntries([shared]);
        const old = state.flatTasks;
        if (scenario === 'visible') {
            state.viewMode = 'list';
            SettingsStore.data.enabledViews = ['list'];
            SettingsStore.data.columnOrder = ['content', 'customField:project'];
            __tmGetCustomFieldDefs = () => [{ id: 'project', name: 'Project', type: 'text' }];
            let visibleIds = [];
            __tmQueryCustomFieldAttrRowsByTaskIds = async ids => {
                visibleIds.push(...ids);
                return { queryComplete: true, valueMapByTaskId: new Map(ids.map(id => [id, { project: 'Green' }])) };
            };
            await window.testSwitch('all');
            return { reads, visible: visibleIds.length, total: Object.keys(state.flatTasks).length,
                sample: state.flatTasks[visibleIds[0]]?.customFieldValues?.project, added: added.id };
        }
        const result = await window.testSwitch('all');
        const first = structuredClone(reads);
        const order = () => state.taskTree.flatMap(doc => doc.tasks.map(t => [t.id, t.content, !!t.done]));
        const expected = order();
        const actual = state.flatTasks[row.id];
        const info = { first, title: actual?.content, count: expected.length, changed: old !== state.flatTasks,
            expected: selected.reduce((n, id) => n + counts.get(id), 0), observations: result.observed.slice(),
            shared: shared.id, indexed: indexed.id, added: added.id, scope: state.__tmLoadedDocIdsForTasks, selected };
        if (scenario === 'mixed') {
            actual.content = 'mutated in target';
            info.isolated = cached.tasks[0].content === row.content;
            reads.length = 0;
            await realLoader({ source: 'switch-doc-group', skipSnapshotFirstPaint: true, skipSessionRestoreFirstPaint: true });
            info.repeat = structuredClone(reads);
            info.stable = JSON.stringify(expected) === JSON.stringify(order());
            info.back = structuredClone((await window.testSwitch('work')).reads);
            info.workOnly = state.__tmLoadedDocIdsForTasks.join() === work.join() && !state.flatTasks[added.tasks[0].id];
            info.forward = structuredClone((await window.testSwitch('all')).reads);
            info.roundTrip = JSON.stringify(expected) === JSON.stringify(order());
            await realLoader({ forceFreshTasks: true, source: 'comparison' });
            info.equal = JSON.stringify(expected) === JSON.stringify(order());
        }
        return info;
    };
    window.testReturnScopeFailure = scenario => {
        const old = state.flatTasks;
        __tmRememberCustomBoardReturnScope();
        const entry = __tmDocSessionTaskCache.get(work[0]);
        if (scenario === 'group-changed') SettingsStore.data.currentGroupId = 'all';
        if (scenario === 'scope-changed') state.__tmCustomBoardReturnScope.key = 'obsolete';
        if (scenario === 'session-missing') {
            __tmDocSessionTaskCache.delete(work[0]);
            __tmTaskIndexStoreCache = { docs: { [work[0]]: __tmBuildTaskIndexDocEntry(tree[1]) } };
            state.__tmCustomBoardReturnScope.docIds.push(ids[100]); // no known rows, not necessarily empty
        }
        if (scenario === 'missing-last') state.__tmCustomBoardReturnScope.docIds.push(ids[100]);
        let copies = 0;
        const clone = __tmCloneTaskSnapshotValue;
        __tmCloneTaskSnapshotValue = (...args) => {
            if (args[0] === entry.tasks) copies++;
            return clone(...args);
        };
        if (scenario === 'session-expired') entry.t -= 11 * 60 * 1000;
        if (scenario === 'source-changed') __tmTaskStore.invalidateSource([work[0]]);
        if (scenario === 'field-map-changed') entry.fieldReadKey = 'old';
        if (scenario === 'doc-updated') entry.docUpdated = '20260101000000';
        const restored = __tmTryRestoreCustomBoardReturnScope();
        return { restored: restored.restored === true, missingDocs: restored.missingDocs, copies,
            untouched: old === state.flatTasks, cached: __tmDocSessionTaskCache.has(work[0]) };
    };
    window.testMissingIndexCheckpoint = async () => {
        // A shortcut was opened again before the previous save could run.
        SettingsStore.data.currentGroupId = 'all';
        loadSelectedDocuments = realLoader;
        __tmEnsureFilterRulesLoaded = async () => [];
        __tmRefreshNotebookCache = async () => {};
        resolveDocIdsFromGroups = async () => ids;
        disk = __tmTaskSnapshotStoreCache = __tmCreateEmptyTaskSnapshotStore();
        __tmTaskIndexStoreCache = { docs: Object.fromEntries(tree.map(doc => [doc.id, __tmBuildTaskIndexDocEntry(doc)])) };
        const key = __tmBuildTaskSnapshotScopeKey(ids, 'all') + '|all';
        __tmTaskSnapshotPendingDocSaves.set(key, { firstDirtyAt: Date.now() - 46000, changedDocIds: null });
        await realLoader({ source: 'shortcut', preferFastFirstPaint: true, boardSnapshotFirstPaint: true,
            skipSessionRestoreFirstPaint: true, skipDocSessionRestoreFirstPaint: true });
        for (let i = 0; i < 250 && !snapshotWritten; i++) await new Promise(resolve => setTimeout(resolve, 20));
        __tmTaskSnapshotStoreCache = null;
        const snapshot = await loadScope({ docIds: ids, groupId: 'all', boardPreview: true });
        return { saved: !!snapshotWritten, pending: __tmTaskSnapshotPendingDocSaves.has(key),
            docs: snapshot?.docIds?.length, tree: snapshot?.taskTree?.length, rows: Object.keys(state.flatTasks).length,
            details: reads.length, verified: !state.__tmCacheFirstPaintNeedsVerify, probes: probes.map(p => p.status) };
    };
    window.testVerifiedFieldReuse = async () => {
        const [indexed, added] = tree.slice(1, 3), row = indexed.tasks[0];
        const defs = [{ id: 'stage', name: 'Stage', type: 'text' }, { id: 'notes', name: 'Notes', type: 'text' }];
        __tmGetCustomFieldDefs = () => defs;
        row.customFieldValues = { stage: 'Old' };
        const entry = __tmBuildTaskIndexDocEntry(indexed);
        __tmTaskIndexStoreCache = { version: __TM_TASK_INDEX_VERSION, docs: { [indexed.id]: entry } };
        const clone = data => JSON.parse(JSON.stringify(data));
        let indexDisk = clone(__tmTaskIndexStoreCache);
        __tmReadDerivedCacheFile = async () => clone(indexDisk);
        __tmWriteJsonFile = async (path, store) => {
            if (path === TASK_INDEX_FILE_PATH) indexDisk = clone(store);
            return true;
        };
        const saveNeighbor = () => __tmPersistTaskIndexEntries([__tmBuildTaskIndexDocEntry(tree[4])]);
        let error = false, change = false, value = 'Blue', fields = ['stage'];
        const queries = [];
        __tmQueryCustomFieldAttrRowsByTaskIds = async (ids, opts) => {
            queries.push(ids.length);
            if (change) row.hash = 'changed';
            return { queryComplete: !error, valueMapByTaskId: new Map(ids.map(id => [id, { stage: value, notes: 'Text' }])) };
        };
        const read = async (docIds = [indexed.id]) => {
            const queryCount = queries.length;
            const result = await __tmLoadTaskIndexForScope({ docIds, groupId: 'all', loadIndexOnDemand: true,
                sessionRead: { needFlowRank: true, customFieldIds: fields }, isCurrent: () => true,
                docUpdatedMap: __tmBuildDocUpdatedFingerprintMap() });
            const task = state.flatTasks[row.id];
            return { hit: !!result, queried: queries.length > queryCount, taskCount: result?.taskCount || 0,
                stage: task?.customFieldValues?.stage || '',
                loaded: task?.__tmLoadedCustomFieldIds?.includes('stage') === true };
        };
        // Failed reads and superseded final proofs cannot seed reuse or change the outgoing projection.
        const old = state.flatTasks;
        error = true;
        const failed = await read();
        error = false; change = true;
        const raced = await read();
        const isolated = state.flatTasks === old && entry.blocks[0].customFieldValues.stage === 'Old';
        change = false; row.hash = 'old';
        const first = await read(work);
        state.flatTasks[row.id].customFieldValues.stage = 'Detached edit';
        state.viewMode = 'checklist';
        // A real disk merge during the first probe must neither repeat it nor
        // discard verified fields. The disk's older display hint stays isolated.
        const probe = API.getTaskFreshnessByDocuments;
        let probes = 0;
        API.getTaskFreshnessByDocuments = async ids => {
            if (++probes === 1) await saveNeighbor();
            return probe(ids);
        };
        const second = await read(work);
        API.getTaskFreshnessByDocuments = probe;
        const concurrent = { probeCalls: probes, diskStage: indexDisk.docs[indexed.id].blocks[0].customFieldValues.stage };
        const score = state.flatTasks[row.id].priorityScore === __tmComputePriorityScore(state.flatTasks[row.id]);
        const repaired = reads.map(r => r.ids);
        fields = ['stage', 'notes']; value = '';
        const extended = await read();
        const cleared = await read();
        // Another window wrote a different task without advancing either timestamp.
        indexDisk.docs[indexed.id].blocks[0].priority = 'high';
        await saveNeighbor();
        const replaced = await read();
        const priority = state.flatTasks[row.id].priority;
        defs[0].attrKey = 'remapped'; value = 'Remapped';
        const remapped = await read();
        let times = 0;
        API.getTaskFreshnessByDocuments = async ids => {
            if (++times === 2) __tmInvalidateTasksQueryCacheByDocId(indexed.id);
            return probe(ids);
        };
        const invalidated = await read();
        // Invalidate a second time while there is no receipt yet. This fresh
        // query must not grant coverage to a newer document revision either.
        times = 0;
        const invalidatedFirstRead = await read();
        API.getTaskFreshnessByDocuments = probe;
        const refreshed = await read();
        __tmTaskIndexStoreCache = __tmNormalizeTaskIndexStore(JSON.parse(JSON.stringify({ version: __TM_TASK_INDEX_VERSION,
            docs: __tmTaskIndexStoreCache.docs })));
        const restarted = await read();
        row.hash = 'new-version'; value = 'Changed';
        const changed = await read();
        return { count: indexed.tasks.length, added: added.tasks.length, addedId: added.id, failed, raced, isolated, first,
            second, concurrent, score, repaired, extended, cleared, remapped, replaced, priority, invalidated, invalidatedFirstRead, refreshed, restarted, changed, queries };
    };
    window.testFencedEmpty = async scenario => {
        const old = state.flatTasks, empty = ids.slice(tree.length), added = empty[0];
        const counts = new Map(ids.map((id, i) => [id, tree[i]?.tasks.length || 0]));
        // Sync invalidated all previous sources. Only physical rows got new checkpoints.
        __tmTaskStore.invalidateSource();
        __tmTaskIndexStoreCache = { docs: Object.fromEntries(tree.map(d => [d.id, __tmBuildTaskIndexDocEntry(d)])) };
        const probe = API.getTaskFreshnessByDocuments;
        API.getTaskFreshnessByDocuments = async scope => {
            phases.push('probe');
            const result = await probe(scope);
            if (scenario === 'deleted') result.map.get(added).exists = false;
            if (scenario === 'race') __tmTaskStore.invalidateSource([added]);
            if (scenario === 'new-during-read' && probes.length) result.map.get(added).taskCount = 1;
            return result;
        };
        __tmFlushSqlTransactionsSafe = async () => {
            phases.push('flush');
            if (scenario === 'new') tree.push({ ...tree[1], id: added, tasks: [
                { ...tree[1].tasks[0], id: '20261212120000-zzzzzzz', root_id: added }] });
            return scenario !== 'flush-error';
        };
        const result = await __tmLoadTaskIndexForScope({ docIds: ids, groupId: 'all',
            taskCountMap: scenario === 'counted' ? counts : undefined, loadIndexOnDemand: true,
            sessionRead: { needFlowRank: true }, isCurrent: () => true, docUpdatedMap: __tmBuildDocUpdatedFingerprintMap() });
        return { hit: !!result, same: state.flatTasks === old, phases,
            counts: [state.__tmLoadedDocIdsForTasks.length, Object.keys(state.flatTasks).length],
            reads: reads.map(r => r.ids), added, probes: probes.map(p => p.count) };
    };
    window.testSessionPlan = async scenario => {
        const shared = tree[1], row = shared.tasks[0], added = tree[3], empty = ids[100];
        const selected = scenario === 'history' ? [shared.id, empty] : scenario.startsWith('disk') ? work : [shared.id, added.id];
        const old = state.flatTasks;
        const history = { id: 'once', completedAt: '2026-12-10 10:30:00' };
        if (scenario === 'history') row.repeatHistory = [history, history, { ...history, id: 'moved', docId: empty },
            { ...history, id: 'outside', docId: work[1] }];
        const fields = scenario.startsWith('field');
        if (scenario === 'field-timestamp-columns') {
            state.viewMode = 'list';
            SettingsStore.data.columnOrder = ['content'];
        }
        if (fields) {
            __tmGetCustomFieldDefs = () => [{ id: 'project', name: 'Project', type: 'text' }];
            row.customFieldValues = { project: 'Old' };
            shared.tasks[1].__tmLoadedCustomFieldIds = ['project'];
            shared.tasks[1].customFieldValues = { project: 'Known' };
        }
        __tmRememberDocSessionTaskEntries(state.taskTree, { docIds: work, readPlan: { flowReady: true, h2Ready: true } });
        const cached = __tmDocSessionTaskCache.get(shared.id);
        if (scenario === 'history') cached.tasks.push(__tmBuildRecurringInstanceTask(row, history));
        let diskReads = 0, queried = [], fresh = false;
        __tmTaskIndexStoreCache = null;
        __tmReadDerivedCacheFile = async path => {
            if (path === TASK_INDEX_FILE_PATH) diskReads++;
            return { version: __TM_TASK_INDEX_VERSION, docs: { [shared.id]: __tmBuildTaskIndexDocEntry(shared) } };
        };
        if (scenario === 'disk-expired') cached.t -= 11 * 60 * 1000;
        const probe = API.getTaskFreshnessByDocuments;
        let probeCount = 0, conflicts = 0;
        API.getTaskFreshnessByDocuments = async (...args) => {
            const meta = await probe(...args);
            probeCount++;
            if (scenario === 'disk-clear' || scenario === 'probe-clear-save') __tmInvalidateTaskIndexStoreCache();
            if (scenario.startsWith('probe-') && (probeCount === 1 || scenario === 'probe-repeat')) {
                await __tmPersistTaskIndexEntries([__tmBuildTaskIndexDocEntry(added)]);
                if (scenario === 'probe-source') __tmTaskStore.invalidateSource([shared.id]);
                if (scenario === 'probe-settings') SettingsStore.data.taskHeadingLevel = 'h3';
                if (scenario === 'probe-load') await __tmLoadTaskIndexStore({ force: true });
            }
            if (scenario === 'field-recheck' && probeCount === 2) SettingsStore.data.settingsUpdatedAt = Date.now();
            return meta;
        };
        if (fields) __tmQueryCustomFieldAttrRowsByTaskIds = async (ids, opts) => {
            queried = ids; fresh = opts.forceFresh;
            if (scenario.startsWith('field-timestamp')) SettingsStore.data.settingsUpdatedAt = Date.now();
            if (scenario === 'field-timestamp-heading') SettingsStore.data.taskHeadingLevel = 'h3';
            if (scenario === 'field-timestamp-store') __tmTaskStore.acceptAuthoritative([row]);
            if (scenario === 'field-timestamp-scope') SettingsStore.data.selectedDocIds = work;
            if (scenario === 'field-timestamp-tomato') SettingsStore.data.enableTomatoIntegration = true;
            if (scenario === 'field-timestamp-columns') SettingsStore.data.columnOrder.push(__tmBuildCustomFieldColumnKey('project'));
            if (scenario === 'field-settings') __tmGetCustomFieldDefs = () => [];
            if (scenario === 'field-generation') __tmTaskReadGeneration++;
            return { queryComplete: scenario !== 'field-error', valueMapByTaskId: new Map([
                [row.id, { project: '' }], [added.tasks[0].id, { project: 'Green' }],
            ]) };
        };
        const sync = __tmCaptureLoadSync();
        const fetch = API.getTasksByDocuments;
        API.getTasksByDocuments = async (...args) => {
            const result = await fetch(...args);
            if (scenario === 'sync') state.__tmSyncEpoch = (state.__tmSyncEpoch || 0) + 1;
            if (scenario === 'checkpoint' && reads.length === 1) await __tmPersistTaskIndexEntries([__tmBuildTaskIndexDocEntry(added)]);
            if (scenario === 'pending') globalThis.__tmTaskMutations = { hasPending: () => true };
            return result;
        };
        if (scenario === 'missing-order' || scenario === 'missing-heading') {
            API.fetchTaskEnhanceBundle = async ids => {
                const taskFlowRankMap = new Map(ids.map((id, i) => [id, i + 1]));
                const h2ContextMap = new Map(ids.map(id => [id, { id: '', content: '' }]));
                (scenario === 'missing-order' ? taskFlowRankMap : h2ContextMap).delete(ids[0]);
                return { taskFlowRankMap, h2ContextMap };
            };
        }
        const result = await __tmLoadTaskIndexForScope({ docIds: selected, groupId: 'all', loadIndexOnDemand: true,
            onIndexConflict: () => conflicts++,
            sessionRead: { needFlowRank: true, needH2: scenario === 'missing-heading', customFieldIds: fields ? ['project'] : [] },
            isCurrent: () => !sync.overlapped(), docUpdatedMap: __tmBuildDocUpdatedFingerprintMap() });
        return { hit: !!result, count: result?.docCount || 0, reads, diskReads, unchanged: state.flatTasks === old,
            probeCount, conflicts,
            addedCached: __tmDocSessionTaskCache.has(added.id), cachedValue: cached.tasks[0].customFieldValues?.project,
            fresh, queried: queried.length, skipped: !queried.includes(shared.tasks[1].id),
            values: [row, shared.tasks[1], added.tasks[0]].map(t => state.flatTasks[t.id]?.customFieldValues?.project || ''),
            history: state.taskTree.flatMap(doc => doc.tasks.filter(t => t.isRecurringInstance).map(t => t.root_id)),
            expected: [shared.id, empty] };
    };
    window.testColdGroupIndex = async scenario => {
        SettingsStore.data.currentGroupId = 'all';
        resolveDocIdsFromGroups = async ({ groupId = SettingsStore.data.currentGroupId } = {}) => groupId === 'work' ? work : ids;
        const doc = tree[1];
        const counts = new Map(work.map(id => [id, tree.find(d => d.id === id).tasks.length]));
        API.getTaskCountsByDocuments = async () => ({ map: counts });
        __tmEnsureFilterRulesLoaded = async () => [];
        __tmRefreshNotebookCache = async () => {};
        __tmTaskSnapshotStoreCache = null;
        __tmTaskSnapshotPendingDocSaves.clear();
        const docs = scenario === 'missing' || scenario.startsWith('dates-') ? {} : Object.fromEntries(tree.slice(1, 3).map(d => [d.id, __tmBuildTaskIndexDocEntry(d)]));
        __tmTaskIndexStoreCache = { docs };
        let snapshotReads = 0;
        const read = __tmReadDerivedCacheFile;
        __tmReadDerivedCacheFile = async path => {
            if (path === TASK_SNAPSHOT_FILE_PATH) snapshotReads++;
            return read(path);
        };
        loadSelectedDocuments = realLoader;
        Object.assign(doc.tasks[0], { content: 'Live group task', markdown: '- [ ] Live group task' });
        if (scenario === 'match') __tmTaskIndexStoreCache.docs[doc.id] = __tmBuildTaskIndexDocEntry(doc);
        else doc.tasks[0].hash = 'edited-within-same-second';
        if (scenario === 'offline') API.getTaskFreshnessByDocuments = async () => ({ unavailable: true });
        const dateQueries = [];
        if (scenario.startsWith('dates-')) {
            SettingsStore.data.columnOrder = ['startDate'];
            const readTasks = API.getTasksByDocuments;
            API.getTasksByDocuments = async (...args) => {
                const result = await readTasks(...args);
                result.tasks.forEach(t => Object.assign(t, { start_date: null, completion_time: '', custom_time: '' }));
                const [first, missing, hosted, pending] = result.tasks;
                first.start_date = '2040-04-01';
                delete missing.completion_time;
                hosted.attrHostId = '20261220000001-host000';
                __tmMarkVisibleDateFallbackTask(pending.id);
                if (scenario === 'dates-cache') result.cacheHit = 1;
                return result;
            };
            API.batchGetBlockAttrs = async ids => {
                dateQueries.push(...ids);
                if (scenario === 'dates-stale') state.openToken++;
                return { [doc.tasks[1].id]: { 'custom-start-date': '2040-04-02' },
                    '20261220000001-host000': { 'custom-start-date': '2040-04-03' } };
            };
        }
        const result = await window.testSwitch('work');
        return { dates: doc.tasks.slice(0, 3).map(t => state.flatTasks[t.id]?.startDate), dateReads: dateQueries.length,
            lookup: result.diagnostics.lookup, snapshotReads, reads: result.reads, probe: observed.length,
            title: result.workTask, total: Object.keys(state.flatTasks).length, expected: [...counts.values()].reduce((a, n) => a + n, 0),
            scope: state.__tmLoadedDocIdsForTasks, work };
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
        let palettes = 0, normalized = 0, corrections = 0;
        const readable = __tmGetReadablePriorityTitleColor;
        __tmGetReadablePriorityTitleColor = (...args) => { corrections++; return readable(...args); };
        __tmBuildEffectiveThemePalette = (...args) => { palettes++; return palette(...args); };
        __tmGetPriorityTitleOpacityRanges = (...args) => { normalized++; return ranges(...args); };
        const measure = batched => {
            palettes = normalized = corrections = 0;
            const start = performance.now(), batch = batched ? {} : null;
            const styles = tasks.map(t => __tmBuildTaskTitleOpacityStyle(t, null, batch));
            return { ms: performance.now() - start, palettes, normalized, corrections, styles };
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
                if (i === 8) results.push({ mode, before: plain.palettes, after: batch.palettes, ranges: batch.normalized, corrections: batch.corrections,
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
            firstCheckpoint: selection?.firstCheckpoint,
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
        {
            const r = await page.evaluate(() => testVerifiedFieldReuse());
            const detail = JSON.stringify(r);
            assert.ok(!r.failed.hit && r.failed.queried && !r.raced.hit && r.raced.queried && r.isolated, detail);
            assert.deepEqual(r.first, { hit: true, queried: true, taskCount: r.count + r.added, stage: 'Blue', loaded: true }, detail);
            assert.deepEqual(r.second, { hit: true, queried: false, taskCount: r.count + r.added, stage: 'Blue', loaded: true }, detail);
            assert.deepEqual(r.concurrent, { probeCalls: 2, diskStage: 'Old' }, detail);
            assert.deepEqual(r.replaced, r.extended, detail);
            assert.equal(r.priority, 'high', detail);
            assert.ok(r.score, detail);
            assert.deepEqual(r.repaired, [[r.addedId]], detail);
            assert.deepEqual(r.extended, { hit: true, queried: true, taskCount: r.count, stage: '', loaded: true }, detail);
            assert.deepEqual(r.cleared, { hit: true, queried: false, taskCount: r.count, stage: '', loaded: true }, detail);
            assert.deepEqual(r.remapped, { hit: true, queried: true, taskCount: r.count, stage: 'Remapped', loaded: true }, detail);
            assert.equal(r.invalidated.hit, false, detail);
            assert.equal(r.invalidatedFirstRead.hit, false, detail);
            assert.deepEqual(r.refreshed, r.remapped, detail);
            assert.deepEqual(r.restarted, r.remapped, detail);
            assert.deepEqual(r.changed, { hit: true, queried: true, taskCount: r.count, stage: 'Changed', loaded: true }, detail);
            assert.deepEqual(r.queries, Array(10).fill(r.count).map((count, index) => index === 2 ? r.count + r.added : count), detail);
        }
        await resetFixture();
        assert.deepEqual(await page.evaluate(() => testMissingIndexCheckpoint()), {
            saved: true, pending: false, docs: 287, tree: 35, rows: 3107, details: 0,
            verified: true, probes: ['unchanged', 'unchanged'],
        });
        for (const scenario of ['empty', 'counted', 'new', 'flush-error', 'deleted', 'race', 'new-during-read']) {
            await resetFixture();
            const r = await page.evaluate(s => testFencedEmpty(s), scenario);
            const detail = scenario + ': ' + JSON.stringify(r);
            const ok = ['empty', 'counted', 'new'].includes(scenario), added = scenario === 'new';
            assert.equal(r.hit, ok, detail);
            assert.equal(r.same, !ok, detail);
            assert.deepEqual(r.reads, added ? [[r.added]] : [], detail);
            assert.equal(r.phases[0], 'flush', detail);
            assert.equal(r.phases.filter(x => x === 'flush').length, 1, detail);
            if (ok) {
                assert.deepEqual(r.probes, [287, 287], detail);
                assert.deepEqual(r.counts, [287, added ? 3108 : 3107], detail);
            }
        }
        for (const mode of ['kanban', 'comboBoard']) {
            for (const scenario of ['add', 'swap', 'remove', 'order', 'canonical', 'race', ...(mode === 'comboBoard' ? ['column', 'repeat'] : [])]) {
                await resetFixture();
                const r = await page.evaluate(opts => testScopeChange(opts), { mode, scenario });
                const detail = mode + '/' + scenario + ': ' + JSON.stringify(r);
                assert.ok(r.preview && r.unlocked && r.locked.every(Boolean), detail);
                const expected = ['remove', 'order', 'column', 'canonical'].includes(scenario) ? [] : [[r.added]];
                if (scenario === 'race') expected.push(r.next);
                assert.deepEqual(r.reads, expected.map(ids => ({ ids, fresh: true })), detail);
                assert.equal(r.strict, 1, detail);
                assert.equal(r.diskReads, 0, detail);
                if (scenario !== 'race') assert.equal(r.counts, 0, detail);
                if (scenario === 'race') assert.equal(r.title, 'New title', detail);
                if (scenario === 'add') assert.deepEqual(r.saved, r.next, detail);
                assert.deepEqual(r.scope, r.next, detail);
                assert.deepEqual(r.tree, r.next.filter(id => id !== r.empty), detail);
                assert.equal(r.count, r.expected, detail);
                assert.ok(r.probes.length && r.probes.every(p => p.count === r.next.length), detail);
                if (mode === 'comboBoard') {
                    for (const pair of r.observedScopes) assert.deepEqual(pair, [r.work, r.work], detail);
                    assert.deepEqual(r.column, scenario === 'column' ? [r.next[1]] : r.next, detail);
                    if (scenario === 'column') assert.deepEqual(r.projected, r.column, detail);
                }
            }
        }
        await resetFixture();
        const gap = await page.evaluate(() => testReturnScopeFailure('missing-last'));
        assert.equal(gap.restored, false);
        assert.equal(gap.missingDocs, 1);
        assert.equal(gap.copies, 0, 'reject incomplete coverage before copying earlier documents');
        assert.equal(gap.untouched, true);
        for (const scenario of ['group-changed', 'scope-changed', 'session-missing', 'session-expired', 'source-changed', 'field-map-changed', 'doc-updated']) {
            await resetFixture();
            const r = await page.evaluate(s => testReturnScopeFailure(s), scenario);
            assert.ok(!r.restored && r.untouched, scenario);
            assert.equal(r.missingDocs, scenario === 'session-missing' ? 2 : 0, scenario);
            assert.equal(r.copies, 0, scenario);
            assert.equal(r.cached, ['group-changed', 'scope-changed'].includes(scenario), scenario);
        }
        for (const scenario of ['return-gap', 'return-gap-stale']) {
            await resetFixture();
            const r = await page.evaluate(s => testOverlappingGroup(s), scenario);
            const detail = scenario + ': ' + JSON.stringify(r);
            assert.equal(r.countsRead, 0, detail);
            assert.equal(r.sessions, 1, detail);
            assert.deepEqual(r.snapshots, [true], detail);
            assert.deepEqual(r.reads, [{ ids: [r.added], fresh: true }], detail);
            assert.deepEqual(r.scope, r.selected, detail);
            assert.equal(r.count, r.expected, detail);
            assert.ok(r.locked, detail);
        }
        for (const scenario of ['source', 'store', 'sync']) {
            await resetFixture();
            const r = await page.evaluate(s => testOverlappingGroup('navigate-' + s), scenario);
            assert.deepEqual(r.reads, [{ ids: r.selected, fresh: true }]);
            assert.ok(r.unlocked && r.locks.every(Boolean));
        }
        for (const scenario of ['return', 'hit', 'shortcut', 'shortcut-timeline', 'shortcut-stale', 'shortcut-preview', 'forced', 'offline', 'late-edit']) {
            await resetFixture();
            const r = await page.evaluate(s => testOverlappingGroup('navigate-' + s), scenario);
            const detail = scenario + ': ' + JSON.stringify(r);
            if (scenario === 'late-edit') assert.equal(r.title, 'External edit', detail);
            if (scenario === 'shortcut-timeline') assert.equal(r.date, '2026-12-19', detail);
            const fallback = scenario === 'offline' || scenario === 'forced' || scenario === 'late-edit';
            assert.deepEqual(r.reads, scenario === 'hit' ? [] : [{ ids: fallback ? r.selected : [r.added], fresh: true }], detail);
            assert.deepEqual(r.scope, r.selected, detail);
            assert.equal(r.count, r.expected, detail);
            const hadPreview = !scenario.startsWith('shortcut') || scenario === 'shortcut-preview';
            assert.ok(r.unlocked && r.locks.every(x => x === hadPreview), detail);
        }
        for (const scenario of ['mixed', 'memory', 'changed', 'invalid', 'expired', 'fields', 'unproven']) {
            await resetFixture();
            const r = await page.evaluate(s => testOverlappingGroup(s), scenario);
            const missing = scenario === 'mixed' ? [r.added] : scenario === 'memory' ? [r.indexed, r.added] : [r.shared, r.added];
            assert.deepEqual(r.first, [{ ids: missing, fresh: true }], scenario + ': ' + JSON.stringify(r));
            assert.deepEqual(r.scope, r.selected);
            assert.equal(r.count, r.expected);
            assert.ok(r.changed && r.observations.length >= 2 && r.observations.every(x => x.groupSize === 2));
            if (scenario === 'changed') assert.equal(r.title, 'Updated');
            if (scenario === 'mixed') {
                assert.deepEqual(r.repeat, [], 'the repaired document should be reusable before a delayed checkpoint');
                assert.ok(r.isolated && r.stable && r.equal && r.roundTrip && r.workOnly, JSON.stringify(r));
                assert.deepEqual([r.back, r.forward], [[], []]);
            }
        }
        await resetFixture();
        const visible = await page.evaluate(() => testOverlappingGroup('visible'));
        assert.deepEqual(visible.reads, [{ ids: [visible.added], fresh: true }]);
        assert.ok(visible.visible > 0 && visible.visible < visible.total && visible.sample === 'Green', JSON.stringify(visible));
        for (const scenario of ['probe-save', 'probe-basic', 'checkpoint', 'probe-repeat', 'probe-source', 'probe-settings', 'probe-load', 'probe-clear-save', 'disk-clear']) {
            await resetFixture();
            const r = await page.evaluate(s => testSessionPlan(s), scenario);
            const detail = scenario + ': ' + JSON.stringify(r);
            const hit = ['probe-save', 'probe-basic', 'checkpoint'].includes(scenario);
            const retry = hit || scenario === 'probe-repeat';
            assert.equal(r.hit, hit, detail);
            assert.equal(r.unchanged, !hit, detail);
            assert.equal(r.conflicts, hit ? 0 : 1, detail);
            assert.equal(r.probeCount, retry ? 2 : 1, detail);
            assert.equal(r.reads.length, scenario === 'checkpoint' ? 1 : 0, detail);
        }
        const stale = { 'field-settings': 'read-settings', 'field-generation': 'read-generation',
            'field-timestamp-heading': 'read-settings', 'field-timestamp-scope': 'read-settings',
            'field-timestamp-store': 'store-revision', 'field-timestamp-tomato': 'read-settings',
            'field-timestamp-columns': 'read-settings', pending: 'pending-writes' };
        for (const scenario of ['disk', 'disk-expired', 'history', 'field', 'field-timestamp', 'field-recheck', 'field-error', 'sync', ...Object.keys(stale), 'missing-order', 'missing-heading']) {
            await resetFixture();
            const r = await page.evaluate(s => testSessionPlan(s), scenario);
            const detail = scenario + ': ' + JSON.stringify(r);
            if (scenario.startsWith('disk')) {
                assert.equal(r.diskReads, scenario === 'disk' ? 0 : 1, detail);
                assert.equal(r.hit, true, detail);
                assert.equal(r.count, 2, detail);
                assert.deepEqual(r.reads, [], detail);
            } else if (scenario === 'history') {
                assert.deepEqual(r.history, r.expected, detail);
                assert.deepEqual(r.reads, [], detail);
            } else if (['field', 'field-timestamp', 'field-recheck'].includes(scenario)) {
                assert.equal(r.probeCount, 2, detail);
                assert.equal(r.reads.length, 1, detail);
                assert.ok(r.hit && r.fresh && r.queried > 0, detail);
                assert.deepEqual(r.values, ['', 'Known', 'Green'], detail);
                assert.equal(r.cachedValue, 'Old');
            } else {
                assert.ok(!r.hit && r.unchanged && !r.addedCached && r.reads.length === 1, detail);
                if (scenario === 'field-error') assert.ok(r.queried && r.values[0] === 'Old', detail);
            }
        }
        for (const source of ['openManager', 'mobile-startup-auto-open', 'shortcut-combo-board', 'custom-board-change', 'custom-board-view-switch']) {
            await resetFixture();
            assert.deepEqual(await page.evaluate(source => testBorrowedBoard(source), source), {
                first: { group: 'all', readOnly: true, reads: 0, docs: 2, card: true, borrowed: true }, unlocked: true, reads: 1,
            }, source);
        }
        for (const source of ['openManager', 'mobile-startup-auto-open', 'custom-board-change']) {
            for (const [supersede, changed] of [[false, 0], [false, 1], [true, 1]]) {
                await resetFixture();
                assert.deepEqual(await page.evaluate(opts => testRecurringAfterPaint(opts), { source, supersede, changed }), {
                    before: 0, calls: supersede ? [] : [{ count: 1, card: true, combo: true }], reads: 1,
                    refreshes: changed && !supersede ? [1] : [],
                }, source);
            }
        }
        for (const laterEdit of [false, true]) {
            await resetFixture();
            assert.deepEqual(await page.evaluate(edit => testVerifiedReturn(edit), laterEdit), {
                repaired: 6, first: 'Repaired title', locked: true, unlocked: true, verified: true, unguarded: false, staleReuse: false,
                reads: laterEdit ? [1] : [], probes: [laterEdit ? 'changed' : 'unchanged'], title: laterEdit ? 'New edit' : 'Repaired title',
            });
        }
        await resetFixture();
        assert.deepEqual(await page.evaluate(() => testPreviewBatch(true)), { ok: false, retained: true, confirmed: true });
        await resetFixture();
        assert.deepEqual(await page.evaluate(() => testPreviewBatch()), {
            ok: true, phases: ['flush', 'prefetch', 'tasks'], title: 'New title', oldTitle: 'Repaired title',
            removed: true,
        });
        for (const [mode, scenario] of [['kanban', 'repair'], ['checklist', 'repair'], ['list', 'repair'],
            ['kanban', 'switch'], ['kanban', 'unchanged'], ['kanban', 'race']]) {
            await resetFixture();
            const result = await page.evaluate(([mode, scenario]) => testMobileGroupPreview(mode, scenario), [mode, scenario]);
            assert.deepEqual(result.initial, { title: 'Task 0', locked: 'BOARD_SNAPSHOT_READ_ONLY', spinner: true,
                reads: 0, mounted: true }, mode + ': show the target group before freshness resolves');
            if (scenario === 'race') {
                assert.deepEqual(result.probes, ['changed', 'changed']);
                assert.equal(result.locked, true);
                assert.equal(result.spinner, false);
                assert.equal(result.title, 'Task 0');
                assert.equal(result.final, result.confirmed);
                assert.deepEqual(result.saved, []);
                continue;
            }
            assert.equal(result.locked || result.spinner, false, JSON.stringify(result));
            assert.equal(result.oldTitle, 'Task 0');
            if (scenario === 'unchanged') {
                assert.equal(result.confirmed, 'Outgoing');
                assert.equal(result.final, 'Task 0');
                assert.equal(result.retained, true);
                assert.equal(result.reads, 0);
                assert.deepEqual(result.saved, []);
                continue;
            }
            assert.equal(result.group, scenario === 'switch' ? 'work' : 'all');
            assert.equal(result.title, scenario === 'switch' ? undefined : 'Repaired title');
            assert.deepEqual(result.saved, [[result.group, false]]);
            assert.equal(result.reads, 1);
            assert.equal(result.probes.at(-1), 'unchanged');
        }
        for (const useIndex of [false, true]) {
            await resetFixture();
            const result = await page.evaluate(index => testInterruptedGroup(index), useIndex);
            // The snapshot fixture has one edited document. Only that document may be repaired.
            const reads = useIndex ? [] : [{ ids: ['20261212000000-0000000'], fresh: true }];
            assert.deepEqual(result, { transferred: true, painted: true, reads, locked: true, spinner: true,
                unlocked: true, retained: true, saved: [[useIndex ? 'work' : 'all', false]] }, useIndex ? 'interrupted preview -> index' : 'interrupted preview -> snapshot');
        }
        for (const scenario of ['dates-fresh', 'dates-cache', 'dates-stale']) {
            await resetFixture();
            const result = await page.evaluate(s => testColdGroupIndex(s), scenario);
            assert.equal(result.dateReads, scenario === 'dates-cache' ? result.expected + 1 : 4, scenario);
            assert.deepEqual(result.dates, scenario === 'dates-stale'
                ? ['2040-04-01', '', ''] : ['2040-04-01', '2040-04-02', '2040-04-03']);
        }
        for (const scenario of ['match', 'changed', 'missing', 'offline']) {
            await resetFixture();
            const result = await page.evaluate(s => testColdGroupIndex(s), scenario);
            assert.equal(result.lookup, 'verified-index', JSON.stringify(result));
            assert.equal(result.snapshotReads, 0, 'cold group switch must not decode the pooled snapshot');
            assert.equal(result.title, 'Live group task', JSON.stringify(result));
            assert.equal(result.total, result.expected, JSON.stringify({ scenario, result }));
            assert.deepEqual(result.scope, result.work);
            assert.deepEqual(result.reads, scenario === 'match' ? [] : [{
                ids: scenario === 'changed' ? [result.work[0]] : result.work, fresh: true,
            }]);
        }
        await resetFixture();
        const titleMetrics = await page.evaluate(() => testTitleBatch());
        console.log('Title batches', titleMetrics);
        for (const row of titleMetrics) {
            assert.equal(row.after, row.mode === 'disabled' ? 0 : 1);
            assert.equal(row.before, row.mode === 'disabled' ? 0 : 75);
            assert.equal(row.ranges, 1);
            assert.equal(row.corrections, row.mode === 'disabled' ? 0 : 3, 'correct each matched range only once');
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
        assert.equal(viaLoader.countReads, 0, 'the verified index includes its own counts');
        assert.equal(fallback.countReads, 1);
        assert.deepEqual(fallback.readOrder, ['tasks', 'tasks', 'counts'], 'count again after falling back to fresh rows, never before the repair');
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
        assert.equal(history.dateMode, 'rollup');
        assert.equal(history.incomplete, true, 'truncated attachment paths cannot be used as an empty field');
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
