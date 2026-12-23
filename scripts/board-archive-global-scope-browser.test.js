'use strict';

// Exercise the actual document loader, board projections, workspace search and calendar.
// The only documents and task rows are generated here; no SiYuan requests leave the page.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const calendar = read('calendar-view.js');
const close = calendar.lastIndexOf('})();');
assert.ok(close > 0);
const calendarFixture = calendar.slice(0, close) + `
    window.linkedSchedules = { setScheduleCache, settings: getSettings(), events: __tmBuildScheduleSourceEvents };
})();`;
const fixture = source.slice(0, startup) + `
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => {};
    globalThis.__tmSuppressStorageWrites = true;
    __tmEnsureFilterRulesLoaded = async () => [];
    __tmFlushSqlTransactionsSafe = async () => { window.board.flushes++; return true; };
    __tmRefreshNotebookCache = async () => {};
    __tmScheduleWarmDocScopeCache = () => {};
    __tmApplyCurrentContextViewProfile = async () => {};
    window.board = { flushes: 0, state, settings: SettingsStore.data, API, loadSelectedDocuments, applyFilters,
        emit(docId, taskId) {
            __tmBindSqlCacheInvalidation();
            __tmSqlCacheEventBusHandler({ detail: { cmd: 'transactions', data: [{ doOperations: [
                { action: 'update', rootID: docId, id: taskId },
            ] }] } });
        },
        calendar: __tmLoadAllTasksForCalendarCache, invalidate: __tmInvalidateTaskSources,
        ai: __tmNs.aiBridge, summaryScope: __tmSummaryBuildGroupScope, summaryTasks: __tmSummaryLoadTasksByDocs,
        refreshSummary: __tmSummaryEnsureTasksForFilter,
        probe: __tmVerifyUnloadedTaskIndex,
        seedIndex(entries) { __tmTaskIndexStoreCache = { docs: Object.fromEntries(entries.map(entry => [entry.id, entry])) }; },
        readIndex: __tmReadTaskIndexForScope,
        async diskIndex(entries) {
            const raw = { version: __TM_TASK_INDEX_VERSION, docs: Object.fromEntries(entries.map(e => [e.id, e])) };
            const text = JSON.stringify(raw);
            __tmTaskIndexStoreCache = await __tmPruneTaskIndexStoreToLimits(__tmNormalizeTaskIndexStore(JSON.parse(text)));
            return [Object.keys(__tmTaskIndexStoreCache.docs).length, text.length];
        },
        async verifySessionCheckpoint() {
            const docIds = this.ids;
            const options = {
                forceFreshTasks: true, forceRefreshScope: true, skipTaskIndexWarmup: true, skipStorageWrites: true,
            };
            const id = docIds[0];
            const taskId = this.rows[0][0].id;
            const groupEntries = () => [...__tmGroupSessionTaskCache.values()];
            const reconcile = __tmReconcileRecurringTasksOnLoad;
            const counts = () => [__tmDocSessionTaskCache.has(id), groupEntries().length];
            const clear = () => {
                __tmDocSessionTaskCache.clear();
                __tmGroupSessionTaskCache.clear();
            };
            clear();
            try {
                // Simulate a field being settled after the initial tree commit.
                // Both indexes must retain the same final, isolated checkpoint.
                __tmReconcileRecurringTasksOnLoad = async () => {
                    state.flatTasks[taskId].customFieldValues = { project: ['Settled'] };
                };
                await loadSelectedDocuments(options);
                const group = groupEntries()[0];
                const document = __tmDocSessionTaskCache.get(id);
                const shared = group?.taskTree[0]?.tasks === document?.tasks && !!document;
                const cachedTask = document?.tasks[0];
                const liveTask = state.flatTasks[taskId];
                liveTask.customFieldValues.project.push('Live');
                const isolated = cachedTask?.customFieldValues.project.join(',') === 'Settled';
                __tmRestoreDocSessionTaskState({ docIds, groupId: 'all' });
                state.flatTasks[taskId].customFieldValues.project.push('Restored');
                const restored = cachedTask?.customFieldValues.project.join(',') === 'Settled';
                const groupRestored = !!__tmRestoreGroupSessionTaskState({ docIds, groupId: 'all', viewMode: 'kanban' });
                state.flatTasks[taskId].customFieldValues.project.push('Group');
                const groupIsolated = groupRestored && cachedTask?.customFieldValues.project.join(',') === 'Settled';
                clear();
                let unblock;
                let entered;
                const waiting = new Promise(resolve => { entered = resolve; });
                __tmReconcileRecurringTasksOnLoad = () => new Promise(resolve => { unblock = resolve; entered(); });
                const load = loadSelectedDocuments(options);
                await Promise.race([waiting, load]);
                if (!unblock) throw new Error('Load did not reach the session checkpoint barrier');
                const before = counts();
                __tmInvalidateTaskSources([id]);
                unblock();
                await load;
                return { shared, isolated, restored, groupIsolated, before, after: counts() };
            } finally {
                __tmReconcileRecurringTasksOnLoad = reconcile;
            }
        },
        async verifySwitchDefersRecurring() {
            const task = this.rows[0][0];
            const previousRepeatState = task.repeatState;
            const previousReconcile = __tmReconcileRecurringTasksOnLoad;
            const previousRefresh = __tmRefreshViewsAfterTaskMutation;
            const waiting = new Promise(resolve => { this.resolveReconcileStarted = resolve; });
            let releaseReconcile;
            let refreshCount = 0;
            task.repeatState = { lastCompletionId: 'deferred-first-paint-test' };
            state.viewMode = 'kanban';
            state.modal.innerHTML = '';
            __tmReconcileRecurringTasksOnLoad = ids => {
                this.resolveReconcileStarted(ids.length);
                return new Promise(resolve => { releaseReconcile = resolve; });
            };
            __tmRefreshViewsAfterTaskMutation = () => { refreshCount++; return true; };
            const options = { source: 'custom-board-view-switch', forceFreshTasks: true, forceRefreshScope: true,
                skipTaskIndexWarmup: true, skipStorageWrites: true, skipSnapshotFirstPaint: true, skipSessionRestoreFirstPaint: true };
            let loadSettled = false;
            const load = loadSelectedDocuments(options).finally(() => { loadSettled = true; });
            const delay = ms => new Promise(resolve => setTimeout(() => resolve(null), ms));
            try {
                const paintedBeforeReconcile = await Promise.race([load.then(() => true), delay(1500).then(() => false)]);
                const count = await Promise.race([waiting, delay(1500)]);
                const cardsPainted = !!state.modal.querySelector('.tm-kanban-card');
                if (releaseReconcile) releaseReconcile(1);
                await load;
                for (let i = 0; i < 100 && refreshCount === 0; ++i) await new Promise(resolve => setTimeout(resolve, 10));
                return { paintedBeforeReconcile, count, cardsPainted, refreshCount, loadSettled };
            } finally {
                if (releaseReconcile) releaseReconcile(0);
                __tmReconcileRecurringTasksOnLoad = previousReconcile;
                __tmRefreshViewsAfterTaskMutation = previousRefresh;
                if (previousRepeatState === undefined) delete task.repeatState;
                else task.repeatState = previousRepeatState;
                delete this.resolveReconcileStarted;
            }
        },
        async prepareTransition(kind) {
            const group = kind.startsWith('group');
            const combo = kind === 'startup' || kind === 'comboBoard';
            const settings = this.settings;
            if (group) {
                const [target, prev] = this.ids;
                settings.docGroups = [{ id: 'work', name: 'Work', entries: [] }];
                settings.showCompletedTasksByGroup.work = false;
                settings.docTabsManualArchivedByGroup = {};
                resolveDocIdsFromGroups = async ({ groupId }) => groupId === 'work' ? [prev] : [target];
                state.taskTree = state.taskTree.filter(doc => doc.id === target);
                state.flatTasks = __tmBuildFlatTasksFromTaskSnapshotTree(state.taskTree);
                state.__tmLoadedDocIdsForTasks = [target];
            }
            if (combo) {
                state.viewMode = 'comboBoard';
                state.__tmCustomBoardSourceDocIdsByBoard = { one: [this.ids[0]] };
                settings.customBoardSets[0].showCompletedTasks = false;
            }
            this.prepareSingle(kind === 'startup' ? 'cold' : kind);
            if (kind === 'startup') {
                state.customBoardProjection = [];
                state.__tmCustomBoardSourceDocIdsByBoard = null;
                this.clear();
                return;
            }
            if (group) {
                settings.currentGroupId = 'work';
                state.activeDocId = 'all';
                if (kind === 'group-miss') __tmTaskSnapshotStoreCache = __tmCreateEmptyTaskSnapshotStore();
                await loadSelectedDocuments({ forceFreshTasks: true, forceRefreshScope: true, skipRender: true,
                    skipStorageWrites: true, skipTaskIndexWarmup: true, deferProjection: true });
            } else state.viewMode = kind;
            applyFilters();
            render();
            this.reads.length = 0;
            this.hiddenProjections = this.snapshotDocs = 0;
        },
        async prepareSingle(kind) {
            const id = state.taskTree[0].id;
            state.activeDocId = id;
            applyFilters();
            __tmGroupSessionTaskCache.clear();
            __tmDocSessionTaskCache.clear();
            if (kind === 'index' || kind === 'cold') {
                await this.diskIndex(state.taskTree.map(doc => this.makeIndex(doc)));
            } else {
                const payload = __tmBuildTaskSnapshotPayload({ docIds: [id], groupId: 'all', activeDocId: id,
                    queryLimit: __TM_TASK_INDEX_QUERY_LIMIT });
                // Supply a matching legacy filtered order, even if new saves omit it.
                payload.viewState = __tmBuildTaskSnapshotViewState();
                const store = __tmCreateEmptyTaskSnapshotStore();
                store.order = [payload.scopeKey];
                store.snapshots[payload.scopeKey] = __tmBuildTaskSnapshotRecordForStore(payload, store);
                __tmTaskSnapshotStoreCache = __tmBuildTaskSnapshotStore(JSON.parse(JSON.stringify(store)));
                __tmTaskSnapshotStoreLoadedAt = Date.now();
            }
            if (['index', 'cold', 'tab', 'switch', 'snapshot'].includes(kind)) {
                if (kind === 'tab' || kind === 'switch') {
                    if (kind === 'tab') state.activeDocId = 'all';
                    else state.viewMode = 'checklist';
                    applyFilters();
                    render();
                } else {
                    globalThis.__tmTaskStore.clearFlat({ mergeOtherBlocks: false, authoritative: true });
                    state.taskTree = [];
                    state.filteredTasks = [];
                    state.__tmLoadedDocIdsForTasks = [];
                    recalcStats();
                    // Exercise the real manager entry (including its empty shell and frame waits).
                    // No live modal, host startup delay, or actual storage/network in this fixture.
                    state.modal.remove();
                    state.modal = null;
                    globalThis.siyuan = { isReady: true };
                    globalThis.__taskHorizonMobileColdStartPending = kind === 'cold';
                    __tmEnsureSettingsLoaded = async () => SettingsStore.data;
                    __tmPromptInitialNotebookGroupImportIfNeeded = async () => {};
                    checkAnyGroupHasDocs = async () => true;
                    __tmShortcuts.restoreSession = async () => false;
                    this.open = () => openManager({ preserveViewMode: true, awaitInitialLoad: true,
                        skipEnsureTabOpened: !this.mobile, source: kind === 'cold' ? 'mobile-startup-auto-open' : 'openManager' });
                }
            }
            this.reads.length = 0;
            this.signatures = this.snapshotDocs = this.hiddenProjections = 0;
            const signature = __tmBuildTaskProjectionDataSignature;
            __tmBuildTaskProjectionDataSignature = (...args) => { this.signatures++; return signature(...args); };
            const materialize = __tmMaterializeTaskSnapshotRecord;
            __tmMaterializeTaskSnapshotRecord = (...args) => { this.snapshotDocs++; return materialize(...args); };
            const project = globalThis.__tmTaskStore.getProjected;
            globalThis.__tmTaskStore.getProjected = taskId => {
                if (state.flatTasks[taskId]?.done) this.hiddenProjections++;
                return project(taskId);
            };
        },
        projectBoard() {
            state.viewMode = 'comboBoard';
            state.__tmCustomBoardSourceDocIdsByBoard = { one: state.__tmLoadedDocIdsForTasks.slice() };
            applyFilters();
            state.viewMode = 'kanban';
            return __tmCustomBoardProjectionCache.has('set');
        },
        makeIndex: __tmBuildTaskIndexDocEntry, usable: __tmIsUsableTaskIndexDoc,
        valid: __tmValidateTaskSnapshotForScope, snapshotVersion: __TM_TASK_SNAPSHOT_VERSION,
        scopeKey: __tmBuildTaskSnapshotScopeKey,
        cancel: __tmCancelProgressiveViewRender, reset: __tmResetViewRenderWindow, render: __tmBuildRenderSceneKanbanBodyHtml,
        tabs: __tmGetVisibleDocTabsForCurrentGroup, homepage: __tmCollectHomepageTasks, search: __tmRunSearchWorkspace,
        restore: __tmTryRestoreCachedCustomBoardProjection, clear: () => __tmCustomBoardProjectionCache.clear(),
        changes: () => __tmGetChangedCachedCustomBoardDocIds(__tmCustomBoardProjectionCache.get('set')),
        fingerprintCount: () => Object.values(__tmCustomBoardProjectionCache.get('set').docFingerprints).filter(Boolean).length };
})();`;

async function setup({ mobile, mode, decade, count = 3, single = false }) {
    const { state, settings, API, loadSelectedDocuments } = window.board;
    const docs = Array.from({ length: decade ? 520 : count }, (_, i) => {
        const id = '20261212000000-' + String(i).padStart(7, '0');
        return { id, name: 'Doc ' + i, updated: '20261212120000', notebook: 'box', path: '/' + id + '.sy' };
    });
    const ids = docs.map(doc => doc.id);
    const rows = docs.map((doc, i) => {
        return Array.from({ length: single ? (i ? 2 : 1200) : decade ? 30 : 1 }, (_, j) => {
            const done = single ? j >= 30 : decade ? i >= 4 : i >= 2;
            const content = (i ? 'Archive ' : 'Active ') + i + '-' + j;
            return { id: '20261212120000-' + String(i * (single ? 1200 : 30) + j).padStart(7, '0'), root_id: doc.id, block_sort: j,
                content, done, hash: 'row' + i + '-' + j, markdown: '- [' + (done ? 'x' : ' ') + '] ' + content, updated: doc.updated, children: [],
                startDate: i ? '2025-01-07' : '2026-12-19' };
        });
    });
    const byDoc = new Map(ids.map((id, i) => [id, rows[i]]));
    const reads = [];
    API.getAllDocuments = async () => docs;
    API.getDocEnhanceSnapshot = async id => ({ flowRankMap: new Map(byDoc.get(id).map((t, j) => [t.id, j + 1])), headingContextMap: new Map() });
    API.getTaskCountsByDocuments = async scope => ({ map: new Map(scope.map(id => [id, byDoc.get(id).length])) });
    API.getTaskFreshnessByDocuments = async scope => ({ map: new Map(scope.map(id => {
        const tasks = byDoc.get(id);
        return [id, { exists: true, docUpdated: docs[ids.indexOf(id)].updated, taskCount: tasks.length,
            taskUpdated: tasks.map(t => t.updated).sort().pop() || '',
            taskFingerprint: tasks.map(t => `${t.id}:${t.hash}:${t.block_sort}`).sort().join(',') }];
    })) });
    API.getTasksByDocuments = async scope => {
        reads.push(scope.slice());
        return { tasks: structuredClone(scope.flatMap(id => byDoc.get(id))) };
    };
    const call = API.call.bind(API);
    API.call = async (url, data) => {
        if (url !== '/api/search/fullTextSearchBlock') return call(url, data);
        const blocks = docs.flatMap((doc, i) => data.paths.includes('box' + doc.path) ? rows[i] : [])
            .filter(t => t.content.includes(data.query));
        return { code: 0, data: { pageCount: 1, blocks } };
    };
    const modal = document.getElementById('manager');
    modal.className = 'tm-modal' + (mobile ? ' tm-modal--mobile' : '');
    modal.setAttribute('data-tm-render-mode', mode);
    const boards = [{ id: 'one', name: 'Board', groupMode: 'doc', scope: { mode: 'all' } }];
    Object.assign(settings, { currentGroupId: 'all', selectedDocIds: ids, newTaskDocId: '', docGroups: [], enabledViews: ['kanban', 'comboBoard', 'calendar', 'list', 'checklist', 'timeline', 'whiteboard'],
        docTabsOnlyWithTasksByGroup: { all: ids }, docTabsManualArchivedByGroup: { all: decade ? [] : [ids[1]] }, docTabsManualArchiveOnly: false,
        kanbanBoardMode: 'heading', kanbanAppearance: 'lanes', kanbanShowDoneColumn: false, kanbanFillColumns: false,
        showCompletedTasksByGroup: { all: false }, enableTomatoIntegration: false, taskSearchIncludeSchedules: false,
        customBoardSets: [{ id: 'set', name: 'Test', boards }], activeCustomBoardSetId: 'set' });
    Object.assign(state, { modal, allDocuments: docs, viewMode: mode, viewModeInitialized: true, activeDocId: 'all', openToken: 1,
        currentRule: null, filterRules: [], otherBlocks: [], searchKeyword: '', taskTree: [], flatTasks: {}, selectedDocIds: ids, docTabsArchiveMode: false });
    await loadSelectedDocuments({ forceFreshTasks: true, forceRefreshScope: true, skipRender: true, skipStorageWrites: true,
        skipTaskIndexWarmup: true, deferProjection: true });
    Object.assign(state, { groupByDocName: true, groupByTime: false, groupByTaskName: false, quadrantEnabled: false, showCompletedTasks: false });
    Object.assign(window.board, { ids, rows, reads, mobile });
    return [reads[0].length, state.__tmLoadedDocIdsForTasks.length, Object.keys(state.flatTasks).length];
}

function paint(clearCache) {
    const api = window.board, { state, mobile } = api;
    const { viewMode, modal } = state;
    api.cancel();
    api.reset(viewMode);
    state.__tmKanbanRenderIndexCache = null;
    if (clearCache) api.clear();
    modal.innerHTML = '';
    void modal.offsetHeight;
    const start = performance.now();
    api.applyFilters();
    const filtered = performance.now();
    modal.innerHTML = api.render({ isMobile: mobile, fullShell: true,
        customBoardColumns: viewMode === 'kanban' ? undefined : state.customBoardProjection });
    void modal.offsetHeight;
    const end = performance.now();
    return { visible: state.filteredTasks.length, cards: [...modal.querySelectorAll('.tm-kanban-card')].map(c => c.dataset.id),
        fingerprints: viewMode === 'comboBoard' ? api.fingerprintCount() : 0,
        times: [filtered - start, end - start] };
}

async function demandRead(missing) {
    const { state, makeIndex, reads, loadSelectedDocuments, rows, ids } = window.board;
    const entries = state.taskTree.map(doc => makeIndex(doc));
    const size = await window.board.diskIndex(entries.filter(entry => !missing.includes(ids.indexOf(entry.id))));
    reads.length = 0;
    window.__tmTaskStore.clearFlat({ mergeOtherBlocks: false });
    state.taskTree = [];
    state.__tmLoadedDocIdsForTasks = [];
    const start = performance.now();
    await loadSelectedDocuments({ skipSnapshotFirstPaint: true, skipSessionRestoreFirstPaint: true,
        skipRender: true, skipStorageWrites: true, skipTaskIndexWarmup: true, deferProjection: true });
    // The following isolated calendar test deliberately discards this board's live tree.
    clearTimeout(state.__tmSilentCacheVerifyTimer);
    return { ms: Math.round(performance.now() - start), details: reads.flat().length, size,
        total: Object.keys(state.flatTasks).length, loaded: state.__tmLoadedDocIdsForTasks.length,
        batches: reads.map(batch => batch.length), requested: reads.flat().map(id => ids.indexOf(id)),
        covered: rows.every(doc => doc.every(row => state.flatTasks[row.id]?.hash === row.hash)) };
}

async function demandCalendar() {
    const { state, reads } = window.board;
    window.__tmTaskStore.clearFlat({ mergeOtherBlocks: false });
    state.__tmLoadedDocIdsForTasks = [];
    state.taskTree = [];
    state.filteredTasks = [];
    window.__tmCalendarAllTasksCache = null;
    reads.length = 0;
    const start = performance.now();
    const events = await window.tmQueryCalendarTaskDateEvents('1970-01-01', '2027-01-01', {
        viewType: 'listMonth', listHistoryBefore: '2026-12-01', requireCompleteCache: true, allowInactiveFullLoad: true,
    });
    return { ms: Math.round(performance.now() - start), details: reads.flat().length,
        events: events.length, path: events.__tmTaskDateQueryPath, complete: events.__tmTaskDateQueryComplete,
        cached: window.__tmCalendarAllTasksCache?.tasks.length || 0 };
}

// A real loader round-trip, including cancellation and fallback between batches.
async function verifyMultiBatch() {
    const { state, ids, rows, reads, API, loadSelectedDocuments, makeIndex, seedIndex } = window.board;
    const query = API.getTasksByDocuments, probe = API.getTaskFreshnessByDocuments;
    const counts = API.getTaskCountsByDocuments;
    let countReads = 0;
    API.getTaskCountsByDocuments = async scope => { countReads++; return counts(scope); };
    const entries = state.taskTree.map(doc => makeIndex(doc));
    const missing = new Set(ids.slice(4, 33));
    missing.delete(ids[31]); // old entry survives; the confirmed empty document must replace it
    const edit = (i, content) => Object.assign(rows[i][0], { hash: content, content, markdown: '- [x] ' + content });
    // 28 missing, one stale count, one more found by the revision probe; same-second update.
    edit(42, 'new-title');
    // Keep one nested task in a later batch and an empty document whose listing
    // lags the database. Neither may force a full read or flatten the subtree.
    rows[26].push({ ...rows[26][0], id: '20261110000000-0000001', parent_task_id: rows[26][0].id, block_sort: 1 });
    const removed = rows[31].pop();
    const result = {};
    const load = async (scenario, omit = missing) => {
        seedIndex(entries.filter(entry => !omit.has(entry.id)));
        const before = state.taskTree;
        const hashes = () => Object.values(state.flatTasks).map(row => row.hash).join();
        const previous = hashes();
        const probes = [];
        // The preparatory collection of non-task blocks may rebuild the flat map.
        // From the first proof through the final proof neither map may change.
        let flat;
        let isolated = true;
        window.board.flushes = 0;
        reads.length = 0;
        API.getTaskFreshnessByDocuments = async scope => {
            flat ??= state.flatTasks;
            probes.push(scope.length);
            isolated &&= before === state.taskTree && flat === state.flatTasks && hashes() === previous;
            const meta = await probe(scope);
            meta.map.get(ids[31]).docUpdated = '20261212120001';
            return meta;
        };
        API.getTasksByDocuments = async (...args) => {
            isolated &&= before === state.taskTree && flat === state.flatTasks && hashes() === previous;
            const data = await query(...args);
            if (scenario === 'race' && reads.length === 3) edit(4, 'edited-during-last-batch');
            if (scenario === 'offline' && reads.length === 2) data.readFailure = true;
            if (scenario === 'cancel' && reads.length === 2) state.__tmDocumentLoadGeneration = (state.__tmDocumentLoadGeneration || 0) + 1;
            return data;
        };
        await loadSelectedDocuments({ skipSnapshotFirstPaint: true, skipSessionRestoreFirstPaint: true,
            skipRender: true, skipStorageWrites: true, skipTaskIndexWarmup: true, deferProjection: true });
        clearTimeout(state.__tmSilentCacheVerifyTimer);
        result[scenario] = reads.map(batch => batch.length);
        if (scenario === 'ok') {
            result.verify = [probes, countReads, window.board.flushes, isolated, before !== state.taskTree, flat !== state.flatTasks];
            result.projectedTitle = window.__tmTaskStore.getProjected(rows[42][0].id)?.content;
            result.exact = reads.flat().sort().join() === [...omit, ids[31], ids[42]].sort().join();
            result.structure = [state.flatTasks[rows[26][0].id].children[0]?.id, !!state.flatTasks[removed.id]];
            result.coverage = [state.viewMode, state.__tmLoadedDocIdsForTasks.length, Object.keys(state.flatTasks).length,
                state.flatTasks[rows[42][0].id]?.content, rows.every(doc => doc.every(t => state.flatTasks[t.id]?.hash === t.hash))];
        }
        if (scenario === 'cancel') result.cancelled = isolated && before === state.taskTree && flat === state.flatTasks;
        if (scenario === 'race') result.raceLatest = [isolated, state.flatTasks[rows[4][0].id]?.content];
    };
    await load('ok');
    await load('race');
    await load('offline');
    await load('cancel');
    // A small number of large documents can outweigh the entire reusable index.
    for (let i = 1; i <= 70; i++) rows[4].push({ ...rows[4][0], id: '20261212132200-' + String(i).padStart(7, '0') });
    await load('skew', new Set(ids.slice(4, 17)));
    API.getTasksByDocuments = query;
    API.getTaskFreshnessByDocuments = probe;
    API.getTaskCountsByDocuments = counts;
    return result;
}

async function verifyDemand() {
    const { state, API, ids, rows, reads, loadSelectedDocuments, makeIndex, seedIndex } = window.board;
    const result = {};
    const original = state.taskTree.map(doc => makeIndex(doc));
    const query = API.getTasksByDocuments, probe = API.getTaskFreshnessByDocuments;
    const load = async (entries, opts = {}) => {
        seedIndex(entries);
        reads.length = 0;
        await loadSelectedDocuments({ skipSnapshotFirstPaint: true, skipSessionRestoreFirstPaint: true,
            skipRender: true, skipStorageWrites: true, skipTaskIndexWarmup: true, deferProjection: true, ...opts });
        clearTimeout(state.__tmSilentCacheVerifyTimer);
        return reads.map(batch => batch.map(id => ids.indexOf(id)).sort((a,b) => a - b));
    };
    const edit = (i, label) => Object.assign(rows[i][0], { hash: label, content: label, markdown: '- [x] ' + label });
    result.hit = await load(original);
    edit(8, 'same-second');
    const truncated = structuredClone(original);
    truncated.find(doc => doc.id === ids[9]).blocks[0].incomplete = true;
    const empty = rows[10].pop();
    result.mixed = await load(truncated.filter(doc => doc.id !== ids[7]));
    result.merged = [state.flatTasks[rows[8][0].id]?.content, !!state.flatTasks[empty.id], Object.keys(state.flatTasks).length];
    rows[10].push(empty);
    const fresh = state.taskTree.map(doc => makeIndex(doc)).filter(e => e.id !== ids[10]);
    result.add = await load(fresh);
    result.added = !!state.flatTasks[empty.id];
    const valid = state.taskTree.map(doc => makeIndex(doc));
    const missing = valid.filter(e => e.id !== ids[11]);
    const previous = state.taskTree;
    API.getTasksByDocuments = async (...args) => {
        const res = await query(...args);
        if (args[0].length === 1) {
            result.staged = previous === state.taskTree;
            edit(12, 'second-edit');
        }
        return res;
    };
    result.race = (await load(missing)).map(batch => batch.length);
    result.latest = state.flatTasks[rows[12][0].id]?.content;
    API.getTasksByDocuments = query;
    API.getTaskFreshnessByDocuments = async scope => ({ ...await probe(scope), readFailure: true });
    result.offline = (await load(valid)).flat().length;
    API.getTaskFreshnessByDocuments = probe;
    result.largeMiss = (await load(valid.slice(13))).flat().length;
    result.force = (await load(valid, { forceFreshTasks: true })).flat().length;
    const live = state.taskTree;
    API.getTasksByDocuments = async (...args) => {
        const res = await query(...args);
        state.__tmDocumentLoadGeneration = (state.__tmDocumentLoadGeneration || 0) + 1;
        return res;
    };
    await load(missing);
    result.abandoned = live === state.taskTree;
    API.getTasksByDocuments = query;
    // Round-trip v8 JSON in memory, with an overdue task, span and recurrence in separate docs.
    rows[4][0].completionTime = '2026-12-20';
    rows[5][0].repeatHistory = [{ id: 'hist', completedAt: '2026-12-15 10:00:00', sourceStart: '2026-12-15' }];
    await load(valid, { forceFreshTasks: true });
    const dateEntries = state.taskTree.map(doc => makeIndex(doc));
    await window.board.diskIndex(dateEntries.filter(doc => doc.id !== ids[6]));
    // A formerly invisible task moves into the window without a count or timestamp change.
    edit(18, 'moved');
    rows[18][0].startDate = '2026-12-24';
    result.window = await window.runDemandCalendar();
    const dates = async (opts = {}) => window.tmQueryCalendarTaskDateEvents('1970-01-01', '2027-01-01', {
        viewType: 'listMonth', listHistoryBefore: '2026-12-01', requireCompleteCache: true, allowInactiveFullLoad: true, ...opts,
    });
    const compact = await dates();
    const readWindow = window.__tmGetCalendarTaskDateWindow;
    result.details = window.__tmResolveCalendarCachedTaskForDetail(rows[18][0].id)?.content;
    result.visible = readWindow().tasks.length;
    const full = await dates({ forceFresh: true });
    const events = list => list.map(t => [t.id, t.title, t.start, t.endExclusive, t.done]);
    result.equivalent = JSON.stringify(events(compact)) === JSON.stringify(events(full));
    result.history = compact.some(t => t.isRecurringInstance);
    result.global = window.__tmCalendarAllTasksCache.tasks.length;
    window.__tmCalendarAllTasksCache = null;
    result.cleared = readWindow() === null;
    await dates();
    rows[17][0].startDate = '2026-12-25';
    window.__tmTaskStore.invalidateSource([ids[17]]);
    result.invalidated = readWindow() === null && (await dates()).some(t => t.id === rows[17][0].id);
    API.getTasksByDocuments = async (...args) => {
        const res = await query(...args);
        if (args[0].length < ids.length) {
            edit(19, 'concurrent');
            rows[19][0].startDate = '2026-12-22';
        }
        return res;
    };
    const late = await dates();
    result.retried = [late.__tmTaskDateQueryPath, late.some(t => t.id === rows[19][0].id)];
    return result;
}

async function verifyConsumers() {
    const { state, settings, applyFilters, restore, ids, tabs, homepage, search, reads, rows, cancel } = window.board;
    const combo = state.viewMode === 'comboBoard';
    const result = {};
    cancel();
    const docNumbers = tasks => tasks.map(t => ids.indexOf(t.root_id || t.docId)).sort();
    if (combo) {
        result.restored = restore();
        result.source = state.__tmCustomBoardSourceDocIdsByBoard.one.length;
    } else {
        result.tabs = tabs().map(doc => ids.indexOf(doc.id));
        state.docTabsArchiveMode = true;
        applyFilters();
        result.archive = docNumbers(state.filteredTasks);
        state.docTabsArchiveMode = false;
    }
    state.showCompletedTasks = true;
    applyFilters();
    result.completed = docNumbers(state.filteredTasks);
    state.showCompletedTasks = false;
    applyFilters();
    result.homepage = docNumbers(homepage());
    const schedules = window.linkedSchedules;
    schedules.setScheduleCache(rows.slice(1).map(([t], i) => ({ id: 's-' + i, taskId: t.id, title: '',
        start: '2025-01-07T09:00:00', end: '2025-01-07T10:00:00', repeatRule: { type: 'none' } })));
    settings.taskSearchIncludeSchedules = true;
    Object.assign(state, { searchKeyword: 'Archive', searchWorkspaceStatus: 'all', searchWorkspaceExpanded: true });
    await search();
    const byType = type => state.searchWorkspaceResults.filter(t => t.type === type);
    result.search = byType('task').map(t => [ids.indexOf(t.docId), t.archived, t.done]).sort();
    result.scheduleSearch = byType('schedule').map(t => t.content).sort();
    state.searchKeyword = '';
    state.viewMode = 'calendar';
    const events = await schedules.events(new Date(2025, 0, 1), new Date(2025, 1, 1),
        { ...schedules.settings, showSchedule: true, showCompletedAllDaySchedules: true, eventFields: [] }, 'listMonth');
    result.schedules = events.map(event => event.title).sort();
    const dates = async excludeCompleted => {
        const events = await window.tmQueryCalendarTaskDateEvents('2025-01-01', '2025-02-01',
            { excludeCompleted, allowInactiveFullLoad: true, requireCompleteCache: true, throwOnError: true });
        if (!events.__tmTaskDateQueryComplete) throw Error('incomplete calendar');
        return docNumbers(events);
    };
    result.calendar = await dates(false);
    result.openDates = await dates(true);
    result.cache = [window.__tmCalendarAllTasksCache.tasks.length, window.__tmCalendarAllTasksCache.complete];
    result.fromStore = window.__tmCalendarAllTasksCache.source === 'task-store';
    const beforeFallback = reads.length;
    // A board that only loaded part of the scope cannot publish it as the full calendar.
    window.__tmCalendarAllTasksCache = null;
    state.__tmLoadedDocIdsForTasks = [ids[0]];
    result.fallbackCalendar = await dates(false);
    result.fallbackDocs = reads.slice(beforeFallback).map(ids => ids.length);
    state.__tmLoadedDocIdsForTasks = ids.slice();
    state.viewMode = combo ? 'comboBoard' : 'kanban';
    const task = state.flatTasks[rows[2][0].id];
    const reopened = { done: false, taskMarker: ' ', task_marker: ' ', markdown: '- [ ] Archive 2-0' };
    Object.assign(task, reopened);
    Object.assign(rows[2][0], reopened);
    window.__tmTaskStore.replaceFlat(state.flatTasks, { authoritative: true });
    applyFilters();
    result.reopened = docNumbers(state.filteredTasks);
    if (!combo) result.reopenedTabs = tabs().map(doc => ids.indexOf(doc.id)).sort();
    settings.docTabsManualArchivedByGroup = {};
    state.searchKeyword = 'Archive';
    await search();
    result.afterReopen = byType('task').map(t => [ids.indexOf(t.docId), t.archived, t.done]).sort();
    return result;
}

async function verifyDecadeScope() {
    const { state, rows, reads, search, cancel, tabs } = window.board;
    cancel();
    const activeTabs = tabs().length;
    const last = rows.at(-1).at(-1);
    Object.assign(state, { searchKeyword: last.content, searchWorkspaceStatus: 'all', searchWorkspaceExpanded: true });
    await search();
    const found = state.searchWorkspaceResults.some(item => item.id === last.id && item.archived && item.done);
    Object.assign(state, { viewMode: 'calendar', searchKeyword: '' });
    const events = await window.tmQueryCalendarTaskDateEvents('2025-01-01', '2027-01-01', {
        allowInactiveFullLoad: true, requireCompleteCache: true, throwOnError: true,
    });
    return { activeTabs, found, dateIds: new Set(events.map(e => e.id)).size, done: events.filter(e => e.done).length,
        complete: events.__tmTaskDateQueryComplete, source: window.__tmCalendarAllTasksCache.source, reads: reads.length };
}

async function verifySummaryAndAI() {
    const { state, settings, ids, rows, API, ai, summaryScope, summaryTasks, refreshSummary, emit } = window.board;
    const last = rows.at(-1).at(-1);
    const original = API.getTasksByDocuments;
    const scopeBefore = state.__tmLastDocGroupScopeLoad;
    const result = {};
    state.activeDocId = ids[0];
    state.filteredTasks = Object.values(state.flatTasks);
    const excluded = '20261212000000-8888888';
    const parent = ids[1];
    Object.assign(settings, { selectedDocIds: [ids[0], excluded], newTaskDocId: parent,
        allDocsExcludedDocIds: [excluded], recursiveDocLimit: 1,
        docGroups: [{ id: 'history', name: 'History', docs: [{ id: parent, recursive: true }],
            calendarSearchOptimization: { enabled: true, days: 1 } }] });
    API.getSubDocIds = async (id, opts) => {
        if (id !== parent || opts?.limit !== 0) throw Error('scope was clipped');
        return ids.slice(2);
    };
    const scope = await summaryScope();
    const tasks = await summaryTasks(scope.allDocIds);
    const group = await ai.getCurrentGroupTasks(0, { includeDone: true });
    const history = await ai.getDocumentGroupSnapshot();
    const whole = await ai.getCurrentViewContext({ wholeGroup: true });
    const view = await ai.getCurrentViewContext();
    result.all = [scope.allDocIds.length, tasks.length, group.length, whole.documentIDs.length];
    result.last = [tasks, group].every(list => list.some(t => t.id === last.id));
    if (rows.at(-1).length > 1) {
        const archived = rows.at(-1)[0];
        if (![tasks, group].every(list => list.some(t => t.id === archived.id && t.done))) throw Error('completed archive task missing');
    }
    result.view = [view.documentIDs.length, state.__tmLoadedDocIdsForTasks.length, scopeBefore === state.__tmLastDocGroupScopeLoad];
    settings.currentGroupId = 'history';
    const configured = await ai.getConfiguredDocIds({ completeScope: true });
    const narrow = await ai.getCurrentGroupDocIds();
    result.docs = [history.groups[0].documentIDs.length, narrow.length, configured.length, configured.includes(excluded)];
    const explicit = await ai.getDocumentTaskReadScope([ids.at(-1)]);
    result.focus = explicit.taskIDs.includes(last.id) && !explicit.taskIDs.includes(rows[0][0].id);
    const ctx = { ...scope, summaryTasks: tasks, summaryH2ResolvedIds: new Set() };
    await refreshSummary(ctx, {});
    let filterQueries = 0;
    API.getTasksByDocuments = async () => { filterQueries++; return { tasks: [] }; };
    await refreshSummary(ctx, { docId: ids[0] });
    if (filterQueries || ctx.summaryTasks.length !== tasks.length) throw Error('unexpected reload when switching filters');
    emit(ids[0], rows[0][0].id);
    await refreshSummary(ctx, { docId: ids[0] });
    result.empty = ctx.summaryTasks.some(t => t.id === rows[0][0].id);
    let calls = 0;
    API.getTasksByDocuments = async (...args) => {
        const stale = await original(...args);
        if (!calls++) {
            last.markdown = '- [ ] Changed during summary read';
            emit(ids.at(-1), last.id);
        }
        return stale;
    };
    const reloaded = await ai.getSummaryTasksByDocIds([ids.at(-1)]);
    result.race = [calls, reloaded.find(t => t.id === last.id)?.content];
    API.getTasksByDocuments = async () => ({ tasks: [], limitReached: 1, limitReachedDocIds: [parent] });
    API.getTasksByDocument = async (id, limit, options) => options.fullTree ? original([id]) : { tasks: [] };
    result.oversized = (await summaryTasks([parent])).length;
    API.getTasksByDocuments = async () => ({ tasks: [], readFailure: true });
    result.failure = await ai.getDocumentTaskReadScope([parent]).then(() => false, () => true);
    API.getSubDocIds = async () => { throw Error('unavailable'); };
    result.scopeError = await summaryScope().then(() => false, () => true);
    return result;
}

async function verifyExternalChange() {
    const b = window.board;
    const { state, settings, ids, rows, reads, API, emit, search, calendar } = b;
    const store = window.__tmTaskStore;
    const other = ids.at(-1), row = rows.at(-1).at(-1);
    const snap = { version: b.snapshotVersion, fieldReadKey: store.fieldReadKey(), scopeKey: b.scopeKey(ids, 'all'), docIds: ids,
        taskTree: state.taskTree, createdAt: Date.now() };
    const index = b.makeIndex(state.taskTree.find(doc => doc.id === other));
    const unchanged = b.makeIndex(state.taskTree.find(doc => doc.id === ids[0]));
    const result = { validBefore: b.valid(snap, { docIds: ids }) && b.usable(index) };
    result.boardCached = b.projectBoard();
    // Switch groups, leaving an archived document only in the global scope.
    state.selectedDocIds = settings.selectedDocIds = [ids[0]];
    const load = () => b.loadSelectedDocuments({ forceRefreshScope: true, skipRender: true, skipStorageWrites: true,
        skipTaskIndexWarmup: true, deferProjection: true });
    await load();
    state.selectedDocIds = settings.selectedDocIds = ids;
    const loaded = store.captureRead([ids[0]]), outside = store.captureRead([other]);
    Object.assign(state, { searchKeyword: row.content, searchWorkspaceStatus: 'all', searchWorkspaceExpanded: true });
    reads.length = 0;
    await search();
    result.archived = state.searchWorkspaceResults.find(t => t.id === row.id)?.archived;
    result.badgeReads = reads.map(scope => scope.length);
    const read = API.getTasksByDocuments;
    let start, resume;
    const started = new Promise(r => { start = r; });
    const gate = new Promise(r => { resume = r; });
    API.getTasksByDocuments = async (...args) => {
        const response = await read(...args);
        start();
        await gate;
        return response;
    };
    const options = { forceFresh: true, requireCompleteCache: true };
    const pending = calendar(options);
    await started;
    const before = store.revision();
    emit('20261212000000-9999999', row.id);
    result.unrelated = before === store.revision();
    Object.assign(row, { done: false, markdown: '- [ ] ' + row.content, startDate: '2026-12-20' });
    emit(other, row.id);
    result.tokens = [store.isReadCurrent(loaded), store.isReadCurrent(outside)];
    result.scope = [state.__tmLoadedDocIdsForTasks.length, !!state.flatTasks[row.id]];
    result.oldCaches = [b.valid({ ...snap, updatedAt: Date.now() }, { docIds: ids }), b.usable(index), b.restore()];
    b.seedIndex([unchanged, index]);
    result.partial = !!await b.readIndex({ docIds: [ids[0], other], cachedOnly: true, allowPartial: true, maxPartialMisses: 2 });
    resume();
    const fresh = (await pending).find(t => t.id === row.id);
    result.date = [fresh?.done, fresh?.startDate];
    for (let i = 0; i < 60 && (state.searchWorkspaceTimer || state.searchWorkspaceLoading); i++) {
        await new Promise(resolve => setTimeout(resolve, 25));
    }
    result.reopened = state.searchWorkspaceResults.find(t => t.id === row.id)?.archived;
    const current = window.__tmCalendarAllTasksCache;
    API.getTasksByDocuments = async () => ({ tasks: [], readFailure: true });
    result.failedRead = await calendar(options).then(() => false, () => window.__tmCalendarAllTasksCache === current);
    state.searchKeyword = '';
    // The group is still being read when another edit arrives. A single retry
    // must replace the late response, without a second click by the user.
    let attempts = 0;
    API.getTasksByDocuments = async (...args) => {
        const response = await read(...args);
        if (!attempts++) {
            row.startDate = '2026-12-21';
            emit(other, row.id);
        }
        return response;
    };
    await load();
    const updated = b.makeIndex(state.taskTree.find(doc => doc.id === other));
    result.reloaded = [state.flatTasks[row.id]?.startDate, b.usable(updated), attempts];
    API.getTasksByDocuments = read;
    state.selectedDocIds = settings.selectedDocIds = [ids[0]];
    await load();
    state.selectedDocIds = settings.selectedDocIds = ids;
    b.seedIndex([unchanged, updated]);
    const probes = [];
    API.getTaskFreshnessByDocuments = async targets => {
        probes.push(targets.length);
        const fingerprint = rows.at(-1).map(t => t.id + ':' + (t.id === row.id ? 'new-hash' : '') + ':' + t.block_sort).sort().join(',');
        return { map: new Map([[other, { exists: true, docUpdated: updated.docUpdated, taskUpdated: row.updated,
            taskCount: updated.taskCount, taskFingerprint: fingerprint }]]) };
    };
    reads.length = 0;
    await b.probe();
    await b.probe();
    result.probe = [probes, reads.length, b.usable(unchanged), b.usable(updated)];
    const token = store.captureRead([ids[0]]);
    b.invalidate();
    result.sync = [b.usable(unchanged), store.isReadCurrent(token), !!window.__tmCalendarAllTasksCache];
    return result;
}

function verifyHiddenDocumentRevisions() {
    const { state, settings, applyFilters, fingerprintCount, changes, clear, ids } = window.board;
    const documents = ids.slice();
    // Hidden documents have synchronous revision fingerprints, even before idle.
    for (let i = 3; i < 20; i++) {
        const root_id = '20261212000000-' + String(i).padStart(7, '0');
        const task = { id: '20261212120000-' + String(i).padStart(7, '0'), root_id,
            content: 'History', markdown: '- [x] History', done: true, taskMarker: 'X', children: [] };
        documents.push(root_id);
        state.flatTasks[task.id] = task;
        state.taskTree.push({ id: root_id, tasks: [task] });
    }
    const store = window.__tmTaskStore;
    const reload = () => store.replaceFlat(state.flatTasks, { authoritative: true });
    reload();
    Object.assign(state, { __tmLoadedDocIdsForTasks: documents, __tmCustomBoardSourceDocIdsByBoard: { one: documents }, searchKeyword: '' });
    clear();
    applyFilters();
    const result = { fingerprinted: fingerprintCount(), unchanged: changes().length };
    const last = documents.at(-1);
    const task = Object.values(state.flatTasks).find(t => t.root_id === last);
    Object.assign(task, { done: false, taskMarker: ' ', markdown: '- [ ] Reopened during idle' });
    store.acceptAuthoritative([task], { replaceDocuments: true, replaceStructure: true, docIds: [last] });
    result.stale = changes().map(id => documents.indexOf(id));
    applyFilters();
    result.visible = state.filteredTasks.some(t => t.id === task.id);
    result.remaining = changes().length;
    reload();
    result.identical = changes().length;
    const boards = settings.customBoardSets[0].boards;
    boards.push({ ...boards[0], id: 'done', ruleId: 'done' });
    state.__tmCustomBoardSourceDocIdsByBoard.done = documents;
    state.filterRules = [{ id: 'done', enabled: true, conditions: [{ field: 'done', operator: '=', value: true }] }];
    applyFilters();
    result.columns = state.customBoardProjection.map(col => col.tasks.length);
    return result;
}

// Measure the actual loader and full shell, not only detached card HTML.
// Measure the first frame with real, hit-testable cards. An attached DOM
// node beneath a loading layer or inside an off-screen lane does not count.
async function transitionFrames(kind) {
    const b = window.board, { state } = b;
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    await frame(); await frame();
    const previous = state.modal?.querySelector('.tm-main-stage');
    const expected = new Set(b.rows[0].slice(0, 30).map(t => t.id));
    const visible = el => {
        if (!el?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        const r = el.getBoundingClientRect();
        const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
        const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
        return r.width > 0 && r.height > 0 && el.contains(document.elementFromPoint(x, y));
    };
    const start = performance.now();
    const action = kind === 'startup' ? b.open() : kind.startsWith('group')
        ? window.tmSwitchDocGroup('all') : window.tmSwitchViewMode('kanban');
    let header = null, replaced = null, first = null, batch = 0;
    while (performance.now() - start < 6000) {
        await frame();
        const stage = state.modal?.querySelector('.tm-main-stage');
        if (!stage || stage === previous) continue;
        replaced ??= Math.round(performance.now() - start);
        if (header === null && visible(stage.querySelector('.tm-kanban-col-title-text'))) header = Math.round(performance.now() - start);
        const cards = [...stage.querySelectorAll('.tm-body--kanban .tm-kanban-card[data-id]')];
        if (!cards.some(el => expected.has(el.dataset.id) && visible(el))) continue;
        first = Math.round(performance.now() - start);
        batch = cards.length;
        break;
    }
    await action;
    await frame();
    const mounted = [...state.modal.querySelectorAll('.tm-body--kanban .tm-kanban-card[data-id]')];
    return { first, header, replaced, batch, reads: b.reads.map(ids => ids.length), snapshotDocs: b.snapshotDocs,
        hidden: b.hiddenProjections, total: Object.keys(state.flatTasks).length, filtered: state.filteredTasks.length,
        correct: mounted.length > 0 && mounted.every(el => expected.has(el.dataset.id))
            && state.filteredTasks.every(t => expected.has(t.id)), mode: state.modal.dataset.tmRenderMode };
}

async function firstCards(kind) {
    const b = window.board, { state, ids } = b;
    const before = state.modal;
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const start = performance.now();
    let first = null, batch = 0;
    const observe = () => {
        if (!state.modal || (kind === 'tab' && before === state.modal)) return;
        const cards = state.modal.querySelectorAll('.tm-body--kanban .tm-kanban-card[data-id]');
        if (cards.length && state.modal.isConnected && first === null) {
            batch = cards.length;
            first = Math.round(performance.now() - start);
        }
    };
    const observer = new MutationObserver(observe);
    observer.observe(document.body, { childList: true, subtree: true });
    if (kind === 'tab') await window.tmSwitchDoc(ids[0]);
    else if (kind === 'switch') window.tmSwitchViewMode('kanban');
    else await b.open();
    while (first === null && performance.now() - start < 8000) await frame();
    observer.disconnect();
    await frame();
    const bar = state.modal.querySelector('.tm-kanban-col-progress');
    const result = { first, batch, signatureScans: b.signatures, snapshotDocs: b.snapshotDocs,
        hiddenProjections: b.hiddenProjections, reads: b.reads.length, total: Object.keys(state.flatTasks).length,
        filtered: state.filteredTasks.length, active: state.activeDocId === ids[0],
        progress: [bar?.dataset.progressTotal, bar?.dataset.progressDone] };
    // Use the real viewport (including its scroll gate) to request the tail.
    const deadline = performance.now() + 5000;
    while (state.modal.querySelectorAll('.tm-body--kanban .tm-kanban-card[data-id]').length < 30 && performance.now() < deadline) {
        const body = state.modal.querySelector('.tm-kanban-col-body');
        body.scrollTop = body.scrollHeight;
        await new Promise(resolve => setTimeout(resolve, 80));
    }
    const mounted = [...state.modal.querySelectorAll('.tm-body--kanban .tm-kanban-card[data-id]')].map(c => c.dataset.id);
    result.exact = mounted.sort().join() === b.rows[0].slice(0, 30).map(task => task.id).sort().join();
    return result;
}

(async () => {
    const browser = await chromium.launch({ headless: true });
    const transitions = process.argv.includes('--transitions');
    const single = transitions || process.argv.includes('--single');
    const demand = process.argv.includes('--demand');
    const multi = process.argv.includes('--multi');
    const bench = multi || demand || process.argv.includes('--bench');
    const boards = ['kanban', 'comboBoard'];
    const modes = single ? ['kanban'] : bench && !multi ? boards : [...boards, 'list', 'checklist', 'timeline', 'whiteboard'];
    try {
        for (const mobile of [false, true]) for (const mode of modes) {
            const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile });
            await page.route('**/*', route => route.request().isNavigationRequest()
                ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="manager"></div>' })
                : route.fulfill({ json: { code: 0, data: [] } }));
            await page.goto('http://127.0.0.1/');
            await page.addStyleTag({ content: read('task-horizon.css') });
            if (single) {
                const cdp = await page.context().newCDPSession(page);
                if (transitions) {
                    for (const kind of ['checklist', 'list', 'timeline', 'comboBoard', 'group-hit', 'group-miss', ...(mobile ? ['startup'] : [])]) {
                        await page.reload();
                        await page.addStyleTag({ content: read('task-horizon.css') });
                        if (mobile) await page.evaluate(() => { window.__taskHorizonRuntimeClientKind = 'android-app'; });
                        await page.addScriptTag({ content: fixture });
                        await page.evaluate(setup, { mobile, mode, count: kind.startsWith('group') ? 2 : 1, single: true });
                        await page.evaluate(kind => window.board.prepareTransition(kind), kind);
                        if (mobile) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
                        const result = await page.evaluate(transitionFrames, kind);
                        if (mobile) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
                        console.log(mobile ? 'mobile' : 'desktop', kind, JSON.stringify(result));
                        assert.ok(result.first !== null && result.batch > 0);
                        assert.deepEqual([result.total, result.filtered, result.correct, result.mode], [1200, 30, true, kind === 'startup' ? 'comboBoard' : 'kanban']);
                    }
                    await page.close();
                    continue;
                }
                for (const kind of ['index', 'snapshot', 'tab', 'switch', ...(mobile ? ['cold'] : [])]) {
                    await page.reload();
                    await page.addStyleTag({ content: read('task-horizon.css') });
                    if (mobile) await page.evaluate(() => { window.__taskHorizonRuntimeClientKind = 'android-app'; });
                    await page.addScriptTag({ content: fixture });
                    await page.evaluate(setup, { mobile, mode, count: 1, single: true });
                    await page.evaluate(kind => window.board.prepareSingle(kind), kind);
                    if (mobile) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
                    const result = await page.evaluate(firstCards, kind);
                    if (mobile) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
                    console.log(mobile ? 'mobile' : 'desktop', kind, JSON.stringify(result));
                    assert.ok(result.first !== null && result.batch > 0);
                    assert.deepEqual([result.total, result.filtered, result.active, result.exact, result.reads], [1200, 30, true, true, kind === 'cold' ? 1 : 0]);
                    assert.deepEqual(result.progress, ['1200', '1170']);
                    assert.equal(result.signatureScans, 0);
                    assert.equal(result.snapshotDocs, kind === 'snapshot' ? 1 : 0);
                    if (mobile) assert.ok(result.batch <= 10);
                    assert.equal(result.hiddenProjections, 0);
                }
                await page.close();
                continue;
            }
            await page.addScriptTag({ content: fixture });
            if (!bench) {
                await page.evaluate(setup, { mobile, mode, count: 80 });
                assert.deepEqual(await page.evaluate(verifyMultiBatch), {
                    ok: [12, 12, 6], verify: [[80, 80], 0, 1, true, true, true], projectedTitle: 'new-title', exact: true,
                    structure: ['20261110000000-0000001', false],
                    coverage: [mode, 80, 80, 'new-title', true], race: [12, 12, 6, 80],
                    raceLatest: [true, 'edited-during-last-batch'], offline: [12, 12, 80],
                    cancel: [12, 12], cancelled: true, skew: [80],
                });
                console.log(mobile ? 'mobile' : 'desktop', mode, 'multi-batch atomicity and budget passed');
                if (!boards.includes(mode)) { await page.close(); continue; }
                await page.reload();
                await page.addScriptTag({ content: fixture });
            }
            const scope = await page.evaluate(setup, { mobile, mode, decade: bench });
            assert.deepEqual(scope, bench ? [520, 520, 15600] : [3, 3, 3]);
            if (multi) {
                const cdp = mobile ? await page.context().newCDPSession(page) : null;
                if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
                const sizes = mode === 'kanban' ? [0, 1, 12, 13, 30, 60, 100, 121, 300] : [0, 1, 30];
                for (const n of sizes) {
                    const missing = Array.from({ length: n }, (_, i) => i + 8);
                    const read = await page.evaluate(demandRead, missing);
                    const full = n > 120;
                    const batches = full ? [520] : Array.from({ length: Math.ceil(n / 12) }, (_, i) => Math.min(12, n - 12 * i));
                    console.log(mobile ? 'mobile' : 'desktop', mode, 'missing', n, 'docs', read.details, 'ms', read.ms, 'batches', read.batches.join(','));
                    assert.equal(read.covered, true);
                    assert.equal(read.total, 15600);
                    assert.equal(read.loaded, 520);
                    assert.deepEqual(read.batches, batches);
                    assert.deepEqual(read.requested, full ? Array.from({ length: 520 }, (_, i) => i) : missing);
                }
                if (mode === 'list') {
                    // 30 absent and four in December: the calendar must include
                    // both sets and must not publish its window as a global cache.
                    const dates = await page.evaluate(demandCalendar);
                    assert.deepEqual({ ...dates, ms: 0 }, {
                        ms: 0, details: 34, events: 120, path: 'index-window', complete: true, cached: 0,
                    });
                    console.log('calendar multi-miss', dates);
                }
                await page.close();
                continue;
            }
            if (bench) {
                const cdp = mobile ? await page.context().newCDPSession(page) : null;
                if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
                if (demand) {
                    const read = await page.evaluate(demandRead, [450]);
                    console.log(mobile ? 'mobile' : 'desktop', mode, read);
                    assert.equal(read.total, 15600);
                    assert.equal(read.loaded, 520);
                    assert.equal(read.details, 1);
                    assert.deepEqual(read.requested, [450]);
                    assert.equal(read.covered, true);
                    assert.equal(read.size[0], 519);
                    if (mode === 'kanban') {
                        const calendarRead = await page.evaluate(demandCalendar);
                        console.log('calendar', calendarRead);
                        assert.deepEqual({ ...calendarRead, ms: 0 }, {
                            ms: 0, details: 5, events: 120, path: 'index-window', complete: true, cached: 0,
                        });
                    }
                    await page.close();
                    continue;
                }
                const first = await page.evaluate(paint, true);
                assert.equal(first.visible, 120);
                // Only the combination board snaps. The next regular lane is partly visible at 390px.
                assert.equal(first.cards.length, mode === 'comboBoard' ? 10 : mobile ? 20 : 40);
                assert.equal(new Set(first.cards).size, first.cards.length);
                if (mode === 'comboBoard') assert.equal(first.fingerprints, 0, 'do not hash the archive during paint');
                const runs = [];
                for (let i = 0; i < 5; i++) {
                    const r = await page.evaluate(paint, false);
                    assert.equal(r.visible, 120);
                    assert.equal(r.cards.length, first.cards.length);
                    runs.push(r.times);
                }
                const median = runs[0].map((_, j) => runs.map(t => t[j]).sort((a, b) => a - b)[2]);
                console.log(mobile ? 'mobile' : 'desktop', mode, 'cards', first.cards.length, 'first / median filter,total ms:',
                    ...[...first.times, ...median].map(t => t.toFixed(1)));
                if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
                if (mode === 'comboBoard') {
                    await page.waitForFunction(() => window.board.fingerprintCount() === 520);
                    assert.deepEqual(await page.evaluate(() => window.board.changes()), []);
                }
                assert.deepEqual(await page.evaluate(verifyDecadeScope), {
                    activeTabs: 4, found: true, dateIds: 15600, done: 15480, complete: true, source: 'task-store', reads: 1,
                });
                console.log('Last archived task found, 15,600 calendar tasks from store, no second bulk query');
            } else {
                const first = await page.evaluate(paint, true);
                const combo = mode === 'comboBoard';
                assert.deepEqual(first.cards.map(id => Number(id.slice(-7))), [0],
                    'archived documents must not contribute cards to standard document-group scopes');
                await page.addScriptTag({ content: calendarFixture });
                const r = await page.evaluate(verifyConsumers);
                assert.deepEqual(r, {
                    ...(combo ? { restored: true, source: 3 } : { tabs: [0], archive: [1, 2], reopenedTabs: [0, 2] }),
                    completed: combo ? [0] : [0, 2], homepage: [0, 1, 2],
                    search: [[1, true, false], [2, true, true]], calendar: [1, 2], openDates: [1], cache: [3, true],
                    fromStore: true, fallbackCalendar: [1, 2], fallbackDocs: [3], reopened: combo ? [0, 2] : [0, 2],
                    scheduleSearch: ['Archive 1-0', 'Archive 2-0'], schedules: ['Archive 1-0', 'Archive 2-0'],
                    afterReopen: [[1, false, false], [2, false, false]],
                });
                if (combo) assert.deepEqual(await page.evaluate(verifyHiddenDocumentRevisions), {
                    fingerprinted: 20, unchanged: 0, stale: [19], visible: true, remaining: 0, identical: 0, columns: [4, 0],
                });
                console.log(mobile ? 'mobile' : 'desktop', mode, 'archive and global scope passed');
            }
            if (mode === 'kanban') {
                if (!bench) {
                    await page.reload();
                    await page.addStyleTag({ content: read('task-horizon.css') });
                    if (mobile) await page.evaluate(() => { window.__taskHorizonRuntimeClientKind = 'android-app'; });
                    await page.addScriptTag({ content: fixture });
                    await page.evaluate(setup, { mobile, mode, count: 1, single: true });
                    assert.deepEqual(await page.evaluate(() => window.board.verifySessionCheckpoint()), {
                        shared: true, isolated: true, restored: true, groupIsolated: true, before: [false, 0], after: [false, 0],
                    });
                    if (mobile) assert.deepEqual(await page.evaluate(() => window.board.verifySwitchDefersRecurring()), {
                        paintedBeforeReconcile: true, count: 1, cardsPainted: true, refreshCount: 1, loadSettled: true,
                    });
                }
                await page.reload();
                await page.addScriptTag({ content: fixture });
                await page.evaluate(setup, { mobile, mode, decade: bench });
                assert.deepEqual(await page.evaluate(verifyExternalChange), {
                    validBefore: true, archived: true, badgeReads: [1], unrelated: true, tokens: [true, false],
                    scope: [1, false], boardCached: true, oldCaches: [false, false, false], partial: false, date: [false, '2026-12-20'],
                    reopened: false, failedRead: true, reloaded: ['2026-12-21', true, 2],
                    probe: [[1], 0, true, false], sync: [false, false, false],
                });
                console.log('External archive edit, narrow search, calendar race and group reload passed');
                const docs = bench ? 520 : 3, total = bench ? 15600 : 3;
                assert.deepEqual(await page.evaluate(verifySummaryAndAI), {
                    all: [docs, total, total, docs], last: true, view: [1, 1, true], docs: [docs - 1, docs - 1, docs, false],
                    focus: true, empty: false, race: [2, 'Changed during summary read'], oversized: bench ? 30 : 1,
                    failure: true, scopeError: true,
                });
                console.log('Summary and AI read', total, 'tasks with only one document loaded');
            }
            if (!bench) {
                await page.reload();
                await page.addScriptTag({ content: fixture });
                await page.evaluate(setup, { mobile, mode, count: 24 });
                await page.addScriptTag({ content: `window.runDemandCalendar = ${demandCalendar};` });
                const result = await page.evaluate(verifyDemand);
                delete result.window.ms;
                assert.deepEqual(result, {
                    hit: [], mixed: [[7, 8, 9, 10]], merged: ['same-second', false, 23], add: [[10]], added: true,
                    staged: true, race: [1, 24], latest: 'second-edit', offline: 24, largeMiss: 24, force: 24, abandoned: true,
                    window: { details: 6, events: 5, path: 'index-window', complete: true, cached: 0 },
                    details: 'moved', visible: 7, cleared: true, invalidated: true,
                    history: true, equivalent: true, global: 25, retried: ['full', true],
                });
                console.log('Verified demand reads, atomic fallback and calendar history', mode);
            }
            await page.close();
        }
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
