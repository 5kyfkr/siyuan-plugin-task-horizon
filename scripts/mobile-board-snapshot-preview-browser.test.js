'use strict';

// Real host entry, snapshot restore, task loader and write gates; only SiYuan I/O is mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const forbiddenLogPath = '/data/storage/petal/siyuan-plugin-task-horizon/mobile-board-load-log.json';
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const fixture = source.slice(0, startup) + `
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => {};
    __tmEnsureSettingsLoaded = async () => window.previewTest?.settingsWait || SettingsStore.data;
    __tmEnsureFilterRulesLoaded = async () => [];
    __tmRefreshNotebookCache = async () => {};
    __tmPromptInitialNotebookGroupImportIfNeeded = async () => {};
    __tmApplyCurrentContextViewProfile = async () => {};
    __tmShortcuts.restoreSession = async () => false;
    __tmFlushSqlTransactionsSafe = async () => true;
    globalThis.__tmSuppressStorageWrites = true;
    globalThis.siyuan = { isReady: true };
    window.previewTest = { state, API, groupCache: __tmGroupSessionTaskCache, openManager, refreshCore: __tmRefreshCore, seed(mode, miss, separateScopes, regularMiss, addEmptyBoard, docOrderCase) {
        const docId = '20261220000000-aaaaaaa', id = '20261220000000-bbbbbbb';
        const doc = { id: docId, name: 'Test doc', updated: '20261220000000' };
        const nextDoc = { ...doc, id: '20261220000000-ccccccc', name: 'Next doc' };
        const task = { id, root_id: docId, block_sort: 1, updated: doc.updated, hash: 'test',
            content: 'Cached task', markdown: '- [ ] Cached task', done: false, children: [] };
        Object.assign(SettingsStore.data, { currentGroupId: 'all', selectedDocIds: [docId], newTaskDocId: '', docGroups: [],
            defaultViewModeMobile: mode, enabledViews: ['kanban', 'comboBoard', 'checklist', 'list'], enableTomatoIntegration: false,
            kanbanAppearance: 'lanes', customBoardSets: [{ id: 'set', name: 'Test boards', boards: [{ id: 'one', name: 'Test board', scope: { mode: 'all' }, groupMode: 'doc' }] }],
            activeCustomBoardSetId: 'set' });
        if (this.verifyFields) {
            task.customFieldValues = { stage: 'first' };
            SettingsStore.data.kanbanCardFields = ['customField:stage', 'priority'];
            SettingsStore.data.priorityScoreConfig = { base: 100, customFieldDelta: { stage: { first: 0, next: 70 } },
                titleOpacityEnabled: true, titleOpacityRanges: [
                    { minScore: 0, maxScore: 150, opacity: 0.7, color: '#2222aa' },
                    { minScore: 151, maxScore: 999, opacity: 1, color: '#aa0000' },
                ] };
        }
        if (addEmptyBoard) SettingsStore.data.customBoardSets[0].boards.push({ id: 'empty', name: 'Unchanged column',
            scope: { mode: 'all' }, groupMode: 'none', ruleId: 'missing-rule', hideWhenEmpty: false });
        if (separateScopes) {
            SettingsStore.data.docTabsAutoHideEnabled = false;
            SettingsStore.data.selectedDocIds = [nextDoc.id];
            SettingsStore.data.customBoardSets[0].boards[0].scope = { mode: 'docs', docIds: [docId] };
        }
        Object.assign(state, { allDocuments: [doc], viewMode: mode, viewModeInitialized: true, activeDocId: 'all',
            taskTree: [{ ...doc, tasks: [task] }], selectedDocIds: [docId], __tmLoadedDocIdsForTasks: [docId] });
        const docs = docOrderCase ? [docId, nextDoc.id] : [docId];
        const nextTask = { ...task, id: '20261220000000-ddddddd', root_id: nextDoc.id, content: 'Second cached task' };
        if (docOrderCase) {
            SettingsStore.data.selectedDocIds = docs;
            SettingsStore.data.docTabSortMode = 'name_asc';
            if (docOrderCase === 'local-order') __tmGetVisibleDocTabsForCurrentGroup = () => [doc];
            state.selectedDocIds = state.__tmLoadedDocIdsForTasks = docs;
            state.allDocuments.push(nextDoc);
            state.taskTree.push({ ...nextDoc, tasks: [nextTask] });
            state.__tmDocTabOrderByGroup = { all: [nextDoc.id, '20261220000000-eeeeeee', docId] };
            state.__tmDocTabOrderKey = __tmGetDocTabOrderSettingsKey();
        }
        __tmTaskStore.replaceFlat(Object.fromEntries(state.taskTree.flatMap(doc => doc.tasks.map(t => [t.id, t]))), { authoritative: true, docIds: docs });
        const store = __tmCreateEmptyTaskSnapshotStore();
        if (!miss) {
            const payload = __tmBuildTaskSnapshotPayload({ docIds: docs, groupId: 'all', queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                docTabOrderGroupIds: docOrderCase && docOrderCase !== 'local-order' && docOrderCase !== 'legacy-authoritative-order' ? ['all'] : [] });
            store.order = [payload.scopeKey];
            store.snapshots[payload.scopeKey] = __tmBuildTaskSnapshotRecordForStore(payload, store);
            if (this.legacyFields) delete store.snapshots[payload.scopeKey].fieldReadKey;
            if (separateScopes && !regularMiss) {
                const regular = __tmBuildTaskSnapshotPayload({ docIds: [nextDoc.id], groupId: 'all', queryLimit: __TM_TASK_INDEX_QUERY_LIMIT });
                regular.taskTree = [{ ...nextDoc, tasks: [{ ...task, id: '20261220000000-ddddddd', root_id: nextDoc.id,
                    content: 'Cached Kanban task', markdown: '- [ ] Cached Kanban task' }] }];
                store.snapshots[regular.scopeKey] = __tmBuildTaskSnapshotRecordForStore(regular, store);
                store.order.push(regular.scopeKey);
            }
        }
        __tmTaskSnapshotStoreCache = __tmBuildTaskSnapshotStore(JSON.parse(JSON.stringify(store)));
        __tmTaskSnapshotStoreLoadedAt = Date.now();
        if (addEmptyBoard) {
            this.diskSnapshot = __tmTaskSnapshotStoreCache;
            __tmTaskSnapshotStoreCache = null;
        }
        if (docOrderCase) {
            state.__tmDocTabOrderByGroup = docOrderCase === 'memory-order' ? { all: docs } : {};
            if (docOrderCase === 'stale-order') SettingsStore.data.docPinnedByGroup = { all: [docId] };
            if (docOrderCase === 'legacy-authoritative-order' || docOrderCase === 'repair-preview-order') {
                const resolveOrder = __tmResolveCurrentGroupAllDocEntries;
                __tmResolveCurrentGroupAllDocEntries = async (options = {}) => {
                    if (String(options.groupId || 'all') === 'all') {
                        return [{ id: docId, name: 'Test doc' }, { id: nextDoc.id, name: 'Next doc' }];
                    }
                    return resolveOrder(options);
                };
            }
        }
        __tmTaskStore.clearFlat({ authoritative: true });
        Object.assign(state, { taskTree: [], __tmLoadedDocIdsForTasks: [], filteredTasks: [] });
        globalThis.__taskHorizonMobileColdStartPending = true;
        this.id = id;
        this.counts = 0;
        this.writes = [];
        __tmCallTaskHorizonKernelRpc = async (method, command) => {
            if (method !== 'taskHorizonMutateTask') return { available: false };
            if (command.action !== 'reconcileDates') this.writes.push(command);
            return { available: true, data: { outcome: 'committed' } };
        };
        this.reads = [];
        this.releases = [];
        this.nextDoc = nextDoc;
        const resolveTabOrder = __tmResolveCurrentGroupAllDocEntries;
        this.tabOrderReads = [];
        __tmResolveCurrentGroupAllDocEntries = (...args) => {
            this.tabOrderReads.push(!!state.modal?.querySelector('.tm-kanban-card'));
            return resolveTabOrder(...args);
        };
        API.getAllDocuments = async () => [doc, nextDoc];
        // Exercise the full-read fallback explicitly. An empty SQL response would
        // instead simulate a deleted document and dispatch an incremental repair.
        API.getTaskFreshnessByDocuments = async () => ({ unavailable: true });
        API.getTaskContentBlockId = async () => id;
        API.getTaskCountsByDocuments = async docIds => { this.counts++; return { map: new Map(docIds.map(id => [id, 1])) }; };
        // The host reports a covered task outside any heading with an explicit empty context.
        API.getDocEnhanceSnapshot = async () => ({ flowRankMap: new Map([[id, 1]]),
            headingContextMap: new Map([[id, { id: '', content: '' }]]) });
        API.getTasksByDocuments = async (docIds, limit, options) => {
            this.reads.push({ docIds, fresh: options.forceFresh === true, boardPainted: !!state.modal?.querySelector('.tm-kanban-card'),
                checklistPainted: !!state.modal?.querySelector('.tm-checklist-item') });
            const next = docIds.includes(nextDoc.id);
            const fresh = { ...task, ...(next ? { id: '20261220000000-ddddddd', root_id: nextDoc.id } : {}),
                content: next ? 'Next task' : 'Fresh task', markdown: next ? '- [ ] Next task' : '- [ ] Fresh task', hash: 'fresh' };
            return await new Promise(resolve => this.releases.push(result => resolve(result || { tasks: [fresh] })));
        };
        if (this.verifyFields) {
            this.expectedScore = __tmComputePriorityScore;
            this.redraw = render;
            this.recheckStage = async stage => {
                const t = state.flatTasks[id];
                this.stage = stage;
                t.__tmLoadedCustomFieldIds = [];
                t.__tmLoadedAllCustomFields = false;
                await __tmStartBoardSnapshotPreview().refresh();
                return [t.customFieldValues.stage, __tmTaskStore.getProjected(id).priorityScore, this.expectedScore(t)];
            };
            API.getTaskFreshnessByDocuments = async ids => ({ map: new Map(ids.map(i => [i, { exists: true,
                docUpdated: doc.updated, taskUpdated: doc.updated, taskCount: 1,
                taskFingerprint: (i === docId ? id + ':test' : nextTask.id + ':changed') + ':1' }])) });
            __tmQueryCustomFieldAttrRowsByTaskIds = async ids => ({ queryComplete: true,
                valueMapByTaskId: new Map(ids.map(i => [i, { stage: this.stage || 'next' }])) });
        }
    }, coldIndex(mode, scenario) {
        this.seed(mode, true);
        const doc = state.allDocuments[0];
        const task = { id: this.id, root_id: doc.id, updated: doc.updated, block_sort: 1, hash: 'verified',
            content: 'Verified task', markdown: '- [ ] Verified task', done: false, docSeq: 1, children: [] };
        if (mode === 'timeline') SettingsStore.data.enabledViews.push(mode);
        if (scenario === 'cold-manual' || mode === 'timeline') globalThis.__taskHorizonMobileColdStartPending = false;
        if (scenario === 'cold-index') {
            task.repeatState = { pendingNativeDoneReset: true };
            __tmReconcileRecurringTasksOnLoad = async ids => { this.checkedRepeat = ids; return 0; };
        }
        if (scenario === 'cold-dates') {
            API.batchGetBlockAttrs = async () => ({ [task.id]: { 'custom-start-date': '2026-12-24' } });
        }
        const entry = __tmBuildTaskIndexDocEntry({ ...doc, tasks: [task] });
        const steps = this.coldSteps = [];
        __tmTaskIndexStoreCache = null;
        __tmReadDerivedCacheFile = async path => {
            if (path !== TASK_INDEX_FILE_PATH) return null;
            steps.push('index');
            return { version: __TM_TASK_INDEX_VERSION, docs: { [doc.id]: entry } };
        };
        __tmFlushSqlTransactionsSafe = async () => { steps.push('flush'); return scenario !== 'cold-flush' || steps.length > 2; };
        API.getTaskFreshnessByDocuments = async ids => {
            steps.push('probe:' + ids.length);
            if (scenario === 'cold-unavailable') return { unavailable: true };
            if (scenario === 'cold-race') __tmTaskStore.invalidateSource([doc.id]);
            return { map: new Map(ids.map(id => [id, { exists: true, docUpdated: doc.updated, taskCount: id === doc.id ? 1 : 0,
                taskUpdated: id === doc.id ? doc.updated : '', taskFingerprint: id === doc.id ? task.id + ':verified:1' : '' }])) };
        };
        if (scenario === 'cold-scope') {
            SettingsStore.data.selectedDocIds = [doc.id, this.nextDoc.id];
            const old = __tmGetCachedDocScope;
            __tmGetCachedDocScope = key => old(key) || { docIds: [doc.id] };
        }
        if (scenario === 'cold-dirty') state.__tmPendingCustomFieldFreshOpenAt = Date.now();
        if (scenario === 'cold-pending') state.pendingDeletedTasks = new Set([task.id]);
        if (scenario === 'cold-sync') this.sync('syncing');
        const schedule = __tmSchedulePersistTaskSnapshot;
        __tmSchedulePersistTaskSnapshot = opts => {
            this.coldCheckpoint = opts.docIds.length;
            if (scenario === 'cold-manual') return schedule(opts);
        };
        this.open = openManager({ source: mode === 'kanban' && scenario !== 'cold-manual' ? 'mobile-startup-auto-open' : 'openManager',
            preserveViewMode: true, awaitInitialLoad: true });
    }, holdIndexProof() {
        const doc = this.nextDoc;
        const task = { id: '20261220000000-ddddddd', root_id: doc.id, updated: doc.updated, block_sort: 1, hash: 'verified',
            content: 'Verified task', markdown: '- [ ] Verified task', done: false, docSeq: 1, children: [] };
        __tmRememberDocSessionTaskEntries([{ ...doc, tasks: [task] }], {
            docIds: [doc.id], readPlan: { h2Ready: true, flowReady: true },
        });
        API.getTaskFreshnessByDocuments = async () => {
            await new Promise(resolve => { this.confirmIndex = resolve; });
            return { map: new Map([[doc.id, { exists: true, docUpdated: doc.updated, taskCount: 1,
                taskUpdated: doc.updated, taskFingerprint: task.id + ':verified:1' }]]) };
        };
    }, seedStaleScope(mode) {
        this.seed(mode);
        const docId = SettingsStore.data.selectedDocIds[0];
        SettingsStore.data.selectedDocIds = [docId, this.nextDoc.id];
        if (mode === 'kanban') {
            __tmGetCachedDocScope = () => ({ docIds: [docId] });
        } else {
            const key = __tmBuildCustomBoardScopeCacheKey(__tmGetActiveCustomBoardSet());
            __tmRememberCustomBoardSetDocumentScopes(key, { docIds: [docId], boardDocIds: { one: [docId] },
                boardSequenceScopes: { one: [] } }, { verifiedAt: 0, persist: false });
        }
        API.getTaskFreshnessByDocuments = async () => ({ map: new Map([[docId, { exists: true,
            docUpdated: '20261220000000', taskUpdated: '20261220000000', taskCount: 1, taskFingerprint: this.id + ':test:1' }]]) });
    }, sync(status) {
        const detail = globalThis.__taskHorizonSiyuanSyncStatus = { status, timestamp: Date.now() };
        window.dispatchEvent(new CustomEvent('tm:task-horizon-siyuan-sync-status', { detail }));
    }, failSettingsOnce() {
        const read = __tmEnsureSettingsLoaded;
        __tmEnsureSettingsLoaded = async () => {
            SettingsStore.loaded = false;
            SettingsStore.loadError = 'temporary';
            __tmEnsureSettingsLoaded = async () => {
                SettingsStore.loaded = true;
                SettingsStore.loadError = '';
                return read();
            };
        };
    }, restoreCheckpointForReplay() {
        const clone = __tmBuildTaskSnapshotPayload({ docIds: state.__tmLoadedDocIdsForTasks, groupId: 'all',
            queryLimit: __TM_TASK_INDEX_QUERY_LIMIT });
        const store = __tmCreateEmptyTaskSnapshotStore();
        const record = __tmBuildTaskSnapshotRecordForStore(clone, store);
        const data = __tmMaterializeTaskSnapshotRecord(record, JSON.parse(JSON.stringify(store)));
        if (!globalThis.__tmTaskSnapshotService.restore(data, { docIds: state.__tmLoadedDocIdsForTasks, groupId: 'all' })) {
            throw new Error('test snapshot must round trip through its packed record');
        }
        __tmRecomputeTaskProjection({ reason: 'test-preview' });
        render();
    }, replayBoard(nextContent = '', touchOnly = false, repeat = '') {
        if (state.viewMode === 'comboBoard') state.__tmDocTabOrderByGroup = {};
        const current = state.flatTasks[this.id];
        // An explicitly disabled rule can retain an old anchor in the live row.
        // The packed snapshot drops disabled rules and rebuilds the default.
        if (repeat === 'disabled') current.repeatRule = __tmNormalizeTaskRepeatRule({ enabled: false, anchorDate: '2040-04-17' });
        this.restoreCheckpointForReplay();
        const modal = state.modal;
        const body = modal.querySelector('.tm-body--kanban');
        const cards = Array.from(body.querySelectorAll('.tm-kanban-card[data-id]'));
        const untouched = body.querySelector('.tm-kanban-col:not(:has(.tm-kanban-card)) .tm-kanban-col-header');
        const host = __tmStartBoardSnapshotPreview();
        const dataToRead = { ...current, children: [] };
        if (touchOnly) dataToRead.updated = '20261220000001';
        if (repeat === 'enabled') dataToRead.repeatRule = { enabled: true, type: 'daily', anchorDate: '2040-04-17' };
        if (repeat === 'rescheduled') dataToRead.repeatRule = { ...current.repeatRule, anchorDate: '2040-04-18' };
        if (nextContent) Object.assign(dataToRead, { content: nextContent, markdown: '- [ ] ' + nextContent });
        return { modal, body, cards, untouched, dataToRead, read: host.refresh() };
    }, scoreMountedRow(id) {
        __tmEnsureTaskPriorityScore(state.flatTasks[id], { force: true });
    }, setupRowFields() {
        Object.assign(SettingsStore.data, {
            customFieldDefs: [{ id: 'stage', name: 'Stage', type: 'single', options: [
                { id: 'first', name: 'First stage' }, { id: 'next', name: 'Next stage' },
            ] }],
            columnOrder: ['content', __tmBuildCustomFieldColumnKey('stage')],
            dockChecklistCompactMetaFields: ['customField:stage'],
            desktopChecklistCompactMetaFields: ['customField:stage'],
            mobileChecklistCompactMetaFields: ['customField:stage'],
        });
    }, replayRows() {
        const task = state.flatTasks['20261220000000-ddddddd'];
        const data = { ...task, children: [], start_date: null, completion_time: null, custom_time: null };
        delete data.priorityScore;
        this.dateReads = [];
        API.batchGetBlockAttrs = async ids => { this.dateReads.push(ids.length); return {}; };
        this.restoreCheckpointForReplay();
        const readCount = this.reads.length;
        this.rowReplay = { data, read: __tmStartBoardSnapshotPreview().refresh() };
        return { generation: state.__tmDocumentLoadGeneration, readCount };
    }, async releaseMixedDates() {
        const { data, read } = this.rowReplay;
        const tasks = Array.from({ length: 5 }, (_, i) => ({ ...data, id: '20261220000001-000000' + i,
            attrHostId: '', attr_host_id: '', children: [], startDate: '', markdown: '- [ ] Mixed ' + i }));
        tasks[0].start_date = '2040-04-11';
        delete tasks[2].completion_time;
        tasks[3].attrHostId = '20261220000001-host000';
        __tmMarkVisibleDateFallbackTask(tasks[4].id);
        const queried = [];
        API.batchGetBlockAttrs = async ids => {
            queried.push(...ids);
            return { [tasks[2].id]: { 'custom-start-date': '2040-04-12' },
                [tasks[3].attrHostId]: { 'custom-start-date': '2040-04-13' } };
        };
        this.release({ tasks });
        await read;
        return { dates: tasks.map(t => state.flatTasks[t.id].startDate),
            queried: [...tasks.map(t => t.id), tasks[3].attrHostId].map(id => queried.includes(id)) };
    }, sharedRowCheckpoint() {
        const doc = __tmDocSessionTaskCache.get(this.nextDoc.id);
        const group = Array.from(__tmGroupSessionTaskCache.values()).find(entry => entry.source === 'board-snapshot-refresh'
            && entry.taskTree.some(d => d.id === this.nextDoc.id && d.tasks === doc?.tasks));
        return !!group && doc.tasks[0] !== state.flatTasks[doc.tasks[0].id];
    }, checkReturnCheckpoint() {
        const doc = state.taskTree.find(item => item.id === this.nextDoc.id);
        const copied = () => __tmDocSessionTaskCache.get(doc.id)?.tasks;
        const initial = copied();
        const reused = __tmRememberCustomBoardReturnScope() && initial === copied() && this.sharedRowCheckpoint();
        const scope = state.__tmLoadedDocIdsForTasks;
        state.__tmLoadedDocIdsForTasks = scope.concat('20261220000000-empty00');
        const save = () => __tmRememberGroupSessionTaskState({ groupId: 'all', viewMode: state.viewMode, rememberDocuments: true });
        save();
        const withEmpty = __tmRememberCustomBoardReturnScope();
        __tmDocSessionTaskCache.delete(doc.id);
        const evicted = !__tmRememberCustomBoardReturnScope() && !!copied();
        state.__tmLoadedDocIdsForTasks = scope;
        save();
        const previous = copied();
        __tmTaskStore.invalidateSource([doc.id]);
        const refreshed = !__tmRememberCustomBoardReturnScope() && previous !== copied();
        return { reused, withEmpty, evicted, refreshed, privateCopy: copied()[0] !== doc.tasks[0] };
    }, release(result, index = this.releases.length - 1) {
        this.releases[index](result);
    }, switchGroup() {
        SettingsStore.data.docGroups = [{ id: 'next', name: 'Next group', docs: [{ id: this.nextDoc.id }] }];
        return tmSwitchDocGroup('next');
    }, switchToCachedSet() {
        SettingsStore.data.customBoardSets.unshift({ id: 'alternate', name: 'Alternate', boards: [{ id: 'two', name: 'Next board',
            scope: { mode: 'docs', docIds: [this.nextDoc.id] }, groupMode: 'doc' }] });
        __tmTaskStore.invalidateSource([this.nextDoc.id]);
        return tmSelectCustomBoardSetFromTopbar('alternate');
    }, switchBoard() {
        SettingsStore.data.docGroups = [{ id: 'next', name: 'Next group', notebookId: '20261220000000-eeeeeee' }];
        SettingsStore.data.customBoardSets.unshift({ id: 'next', name: 'Next set', boards: [{ id: 'two', name: 'Next board',
            scope: { mode: 'groups', groupIds: ['next'] }, groupMode: 'doc' }] });
        API.getNotebookDocuments = async () => {
            if (!this.emptyScope) throw new Error('test scope unavailable');
            return [];
        };
        return tmSelectCustomBoardSet('next');
    }, async rejectedWrites(id = this.id) {
        const mutations = globalThis.__tmTaskMutations;
        const docId = state.flatTasks[id]?.root_id || state.allDocuments[0].id;
        const p = [mutations.patchTask(id, { priority: 'high' }), mutations.patchContent(id, 'Edited'),
            mutations.setDone(id, true), mutations.deleteTask(id),
            mutations.moveTask(id, { targetDocId: docId }),
            mutations.createTaskInDoc({ docId, content: 'New task', wait: false }), API.updateBlock(id, 'Edited')];
        return (await Promise.allSettled(p)).map(result => result.reason?.code || result.status);
    } };
})();`;

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        for (const [mode, scenario] of [['kanban', 'cold-manual'], ['comboBoard', 'cold-index'], ['kanban', 'cold-scope'], ['checklist', 'cold-dates'], ['timeline', 'cold-dates'],
            ['kanban', 'cold-flush'], ['comboBoard', 'cold-unavailable'], ['kanban', 'cold-dirty'],
            ['comboBoard', 'cold-pending'], ['kanban', 'cold-sync'], ['comboBoard', 'cold-race'], ['kanban', 'stale-scope'], ['comboBoard', 'stale-scope'],
            ['kanban', 'fields'], ['comboBoard', 'mixed-fields'], ['kanban', 'retry'], ['comboBoard', 'success'], ['kanban', 'miss'],
            ['kanban', 'sync-miss'], ['kanban', 'sync-settings'], ['kanban', 'sync-preview'], ['kanban', 'sync-close'],
            ['comboBoard', 'sync-switch'], ['kanban', 'sync-fail'],
            ['comboBoard', 'close'], ['kanban', 'switch-group'], ['comboBoard', 'switch-board'], ['comboBoard', 'switch-kanban'],
            ['comboBoard', 'switch-index'], ['comboBoard', 'switch-index-sync'], ['comboBoard', 'switch-back'], ['comboBoard', 'switch-board-preview'], ['comboBoard', 'switch-checklist'], ['comboBoard', 'switch-checklist-miss'],
            ['comboBoard', 'saved-order'], ['comboBoard', 'memory-order'], ['comboBoard', 'stale-order'], ['comboBoard', 'local-order'],
            ['checklist', 'direct-date-reuse'], ['kanban', 'session-cross-view'], ['comboBoard', 'legacy-authoritative-order'],
            ['comboBoard', 'repair-wrong-preview']]) {
            const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
            page.setDefaultTimeout(6000);
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            let snapshotReads = 0, diagnosticRequests = 0;
            await page.route('**/*', async route => {
                const request = route.request();
                if (request.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' });
                if (scenario === 'success' && request.url().endsWith('/api/file/getFile')
                    && request.postDataJSON()?.path.endsWith('/task-snapshot.json')) {
                    snapshotReads++;
                    return route.fulfill({ json: await page.evaluate(() => previewTest.diskSnapshot) });
                }
                if (request.url().endsWith('/api/file/getFile') && request.postDataJSON()?.path === forbiddenLogPath
                    || request.url().endsWith('/api/file/putFile') && request.postData()?.includes(forbiddenLogPath)) {
                    diagnosticRequests++;
                    return route.fulfill({ json: { code: -1 } });
                }
                return route.fulfill({ json: { code: 0, data: [] } });
            });
            await page.addInitScript(() => { globalThis.__taskHorizonRuntimeClientKind = 'android-app'; });
            await page.goto('http://127.0.0.1/');
            await page.addStyleTag({ content: read('task-horizon.css') });
            await page.addScriptTag({ content: fixture });
            if (scenario.startsWith('cold-')) {
                await page.evaluate(() => { globalThis.__tmSuppressStorageWrites = false; });
            }
            if (scenario.startsWith('cold-')) {
                await page.evaluate(({ mode, scenario }) => previewTest.coldIndex(mode, scenario), { mode, scenario });
                const hit = ['cold-manual', 'cold-index', 'cold-scope', 'cold-dates'].includes(scenario);
                await page.waitForFunction(() => previewTest.reads.length || Object.keys(previewTest.state.flatTasks).length);
                const detail = await page.evaluate(() => ({ reads: previewTest.reads, steps: previewTest.coldSteps,
                    counts: previewTest.counts, docs: previewTest.state.__tmLoadedDocIdsForTasks.length }));
                const info = scenario + ': ' + JSON.stringify(detail);
                if (hit) {
                    const n = scenario === 'cold-scope' ? 2 : 1;
                    assert.deepEqual(detail.steps, ['index', 'flush', 'probe:' + n, 'probe:' + n], info);
                    assert.deepEqual([detail.docs, detail.counts, detail.reads.length], [n, 0, 0], info);
                    if (scenario === 'cold-index') await page.waitForFunction(() => previewTest.checkedRepeat?.includes(previewTest.id));
                    if (scenario === 'cold-dates') {
                        await page.locator(mode === 'timeline' ? '.tm-gantt-row[data-id]' : '.tm-checklist-item').first().waitFor();
                        assert.equal(await page.evaluate(() => previewTest.state.flatTasks[previewTest.id].startDate), '2026-12-24');
                    } else await page.locator('.tm-kanban-card').filter({ hasText: 'Verified task' }).first().waitFor();
                    await page.waitForFunction(n => previewTest.coldCheckpoint === n, n);
                    assert.deepEqual(await page.evaluate(() => [previewTest.coldCheckpoint, !!__tmGetBoardSnapshotWriteError(),
                        !!previewTest.state.__tmCacheFirstPaintNeedsVerify]), [n, false, false]);
                } else {
                    const bypass = ['cold-dirty', 'cold-pending', 'cold-sync'].includes(scenario);
                    assert.equal(detail.steps.includes('index'), !bypass, info);
                    assert.deepEqual(detail.reads.map(r => [r.fresh, r.boardPainted]), [[true, false]], info);
                    await page.evaluate(() => previewTest.release());
                    await page.evaluate(() => previewTest.open);
                }
                await page.close();
                assert.deepEqual(errors, [], info);
                continue;
            }
            if (scenario === 'stale-scope') {
                await page.evaluate(mode => {
                    previewTest.seedStaleScope(mode);
                    previewTest.open = previewTest.openManager({ source: 'mobile-startup-auto-open', preserveViewMode: true, awaitInitialLoad: true });
                }, mode);
                await page.waitForFunction(() => previewTest.reads.length === 1);
                assert.deepEqual(await page.evaluate(() => [previewTest.reads[0].docIds.length, previewTest.reads[0].boardPainted,
                    __tmGetBoardSnapshotWriteError()?.code]), [2, true, 'BOARD_SNAPSHOT_READ_ONLY']);
                await page.evaluate(() => previewTest.release({ tasks: previewTest.reads[0].docIds.map((root_id, i) => ({
                    root_id, id: i ? '20261220000000-ddddddd' : previewTest.id, markdown: '- [ ] Task ' + i,
                })) }));
                await page.waitForFunction(() => !__tmGetBoardSnapshotWriteError());
                assert.equal(await page.evaluate(() => previewTest.state.__tmLoadedDocIdsForTasks.length), 2);
                await page.close();
                assert.deepEqual(errors, []);
                continue;
            }
            if (scenario.endsWith('fields')) {
                await page.evaluate(mode => {
                    const p = previewTest;
                    p.verifyFields = true;
                    p.setupRowFields();
                    p.seed(mode, false, false, false, false, mode === 'comboBoard' ? 'saved-order' : '');
                    p.open = p.openManager({ source: 'mobile-startup-auto-open', preserveViewMode: true, awaitInitialLoad: true });
                }, mode);
                if (scenario === 'mixed-fields') {
                    await page.waitForFunction(() => previewTest.reads.length === 1);
                    await page.evaluate(() => previewTest.release({ tasks: [{ id: '20261220000000-ddddddd',
                        root_id: previewTest.nextDoc.id, markdown: '- [ ] Changed task', hash: 'changed', block_sort: 1,
                        custom_priority: 'high', start_date: '2026-12-18', completion_time: '2026-12-22',
                        custom_status: 'doing', task_date_color: '#123456', date_mode: 'rollup',
                        __tmLoadedCustomFieldIds: ['stage'], __customFieldRawValues: { stage: 'next' } }] }));
                }
                await page.waitForFunction(() => previewTest.state.modal?.querySelector('.tm-kanban-card') && !__tmGetBoardSnapshotWriteError());
                const result = await page.evaluate(() => {
                    const { state, id, reads, expectedScore } = previewTest;
                    const t = state.flatTasks[id];
                    const card = state.modal.querySelector('.tm-kanban-card[data-id="' + id + '"]');
                    return [t.customFieldValues.stage, __tmTaskStore.getProjected(id)?.customFieldValues?.stage,
                        card.textContent.includes('Next stage'), t.priorityScore === expectedScore(t), reads.length];
                });
                assert.deepEqual(result, ['next', 'next', true, true, mode === 'kanban' ? 0 : 1], scenario);
                if (mode === 'kanban') {
                    for (const [view, stage, label] of [['checklist', 'first', 'First stage'], ['list', 'next', 'Next stage']]) {
                        await page.evaluate(view => tmSwitchViewMode(view), view);
                        assert.equal(await page.evaluate(() => previewTest.state.modal.dataset.tmRenderMode), view,
                            'await must settle after the scheduled body commit, not on the outgoing row');
                        const cell = page.locator('[data-tm-custom-field-cell="stage"]').first();
                        await cell.waitFor();
                        const [actual, projectedScore, score] = await page.evaluate(stage => previewTest.recheckStage(stage), stage);
                        assert.equal(actual, stage);
                        assert.equal(projectedScore, score, 'store projection score after field receipt');
                        assert.ok((await cell.textContent()).includes(label), view + ': update visible field after in-place hydration');
                    }
                }
                if (scenario === 'mixed-fields') {
                    const order = await page.evaluate(() => {
                        const first = () => previewTest.state.modal.querySelector('.tm-kanban-group-title')?.dataset.groupKey;
                        const before = first();
                        previewTest.redraw();
                        return [before, first(), previewTest.state.__tmDocTabOrderByGroup?.all];
                    });
                    assert.deepEqual(order, ['custom:one:doc:20261220000000-ccccccc', 'custom:one:doc:20261220000000-ccccccc',
                        ['20261220000000-ccccccc', '20261220000000-aaaaaaa']]);
                    const fields = await page.evaluate(async () => {
                        const id = '20261220000000-ddddddd';
                        await __tmTaskMutations.patchTask(id, { duration: '30' });
                        const t = __tmTaskStore.getProjected(id);
                        return [t.priority, t.customStatus, t.startDate, t.completionTime, t.taskDateColor, t.dateMode];
                    });
                    assert.deepEqual(fields, ['high', 'doing', '2026-12-18', '2026-12-22', '#123456', 'rollup']);
                }
                await page.close();
                assert.deepEqual(errors, []);
                continue;
            }
            await page.evaluate(({ mode, scenario }) => {
                previewTest.legacyFields = scenario === 'success';
                const dateReuseScenario = scenario === 'direct-date-reuse' || scenario === 'session-cross-view';
                previewTest.seed(mode, scenario === 'miss' || scenario === 'sync-miss' || dateReuseScenario,
                    ['sync-switch', 'switch-kanban', 'switch-back', 'switch-board-preview', 'switch-checklist', 'switch-checklist-miss', 'switch-index', 'switch-index-sync'].includes(scenario),
                    ['sync-switch', 'switch-checklist-miss', 'switch-index', 'switch-index-sync'].includes(scenario), scenario === 'success',
                    scenario === 'repair-wrong-preview' ? 'repair-preview-order' : (scenario.endsWith('-order') ? scenario : ''));
                if (dateReuseScenario) {
                    previewTest.dateHydrateCalls = 0;
                    const readTasks = previewTest.API.getTasksByDocuments;
                    previewTest.API.getTasksByDocuments = async function (...args) {
                        const result = await readTasks.apply(this, args);
                        for (const task of result.tasks || []) {
                            if (task.start_date === undefined) task.start_date = null;
                            if (task.completion_time === undefined) task.completion_time = null;
                            if (task.custom_time === undefined) task.custom_time = null;
                        }
                        return result;
                    };
                    const readAttrs = previewTest.API.batchGetBlockAttrs;
                    previewTest.API.batchGetBlockAttrs = async function (...args) {
                        if (new Error().stack?.includes('__tmHydrateChecklistVisibleDateAttrs')) previewTest.dateHydrateCalls++;
                        return readAttrs.apply(this, args);
                    };
                }
                if (['sync-settings', 'sync-miss'].includes(scenario)) previewTest.sync('syncing');
                if (scenario === 'sync-settings') previewTest.failSettingsOnce();
                // A source invalidation before open leaves a structurally valid but stale checkpoint.
                if (scenario === 'retry') __tmTaskStore.invalidateSource();
                previewTest.open = previewTest.openManager({ source: 'mobile-startup-auto-open', preserveViewMode: true, awaitInitialLoad: true });
            }, { mode, scenario });
            if (scenario === 'sync-settings') {
                await page.waitForTimeout(300);
                assert.deepEqual(await page.evaluate(() => [previewTest.reads.length, previewTest.state.__tmOpenManagerInFlight?.active]), [0, true]);
                await page.evaluate(() => previewTest.sync('synced'));
            }
            const loading = page.locator('.tm-inline-loading-overlay--topbar');
            const clickRefresh = async () => {
                // The outgoing non-interactive shell remains mounted for the soft swap.
                // Require its cleanup and a single live button, not the first DOM match.
                await page.waitForFunction(() => {
                    const buttons = document.querySelectorAll('.tm-mobile-topbar-refresh');
                    return buttons.length === 1 && previewTest.state.modal.contains(buttons[0]);
                });
                await page.locator('.tm-mobile-topbar-refresh').click();
            };
            const miss = scenario === 'miss' || scenario === 'sync-miss'
                || scenario === 'direct-date-reuse' || scenario === 'session-cross-view';
            if (!miss) {
                await page.locator('.tm-kanban-card').filter({ hasText: 'Cached task' }).first().waitFor();
                await loading.locator('.tm-inline-loading-spinner').waitFor();
                assert.equal(await page.locator('.tm-board-snapshot-status, .tm-inline-loading-overlay--skeleton').count(), 0);
                assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                assert.deepEqual(await page.evaluate(() => [__tmTaskMutations.hasPending(), previewTest.writes]), [false, []]);
            }
            await page.waitForFunction(() => previewTest.reads.length === 1);
            assert.deepEqual(await page.evaluate(() => {
                const { fresh, boardPainted } = previewTest.reads[0];
                return [fresh, boardPainted, previewTest.counts];
            }), [true, !miss, 0]);
            if (mode === 'comboBoard') assert.equal((await page.evaluate(() => previewTest.tabOrderReads)).at(-1), true,
                'a legacy checkpoint may resolve tab order before paint, but refresh must reuse the loaded order after paint');
            const rememberShell = () => page.evaluate(() => {
                const { modal } = previewTest.state;
                previewTest.shell = [modal, ...['.tm-filter-rule-bar', '.tm-manager-brand-icon', '.tm-mobile-topbar-refresh',
                    '.tm-mobile-bottom-viewbar'].map(selector => modal.querySelector(selector))];
            });
            const checkShell = async mode => {
                const combo = mode === 'comboBoard';
                const actual = await page.evaluate(() => {
                    const { modal } = previewTest.state;
                    return {
                        retained: previewTest.shell[0] === modal && previewTest.shell.every(node => node?.isConnected && modal.contains(node)),
                        mode: modal.dataset.tmRenderMode, pending: modal.hasAttribute('data-tm-board-scope-pending') || modal.hasAttribute('data-tm-view-switch-pending'),
                        combo: modal.getAttribute('data-tm-combo-board-shell'),
                        active: modal.querySelector('.tm-mobile-bottom-viewbar [aria-selected="true"]')?.dataset.tmViewMode,
                        sets: modal.querySelectorAll('#tmTopbarCustomBoardSetSelect').length,
                        groups: modal.querySelectorAll('#tmTopbarDocQuickSelect').length,
                        kanbanMenu: !!modal.querySelector('#tmMobileKanbanModeSelect'),
                        tabsHidden: modal.querySelector('.tm-doc-tabs').classList.contains('tm-doc-tabs--hidden'),
                        docs: [...modal.querySelectorAll('.tm-doc-tabs:not(.tm-doc-tabs--hidden) [data-tm-doc-id]')].map(tab => tab.dataset.tmDocId),
                    };
                });
                assert.deepEqual(actual, { retained: true, mode, pending: false, combo: combo ? '1' : null, active: mode,
                    sets: combo ? 1 : 0, groups: combo ? 0 : 1, kanbanMenu: mode === 'kanban', tabsHidden: combo,
                    docs: combo ? [] : ['20261220000000-ccccccc'] }, scenario + ': ' + mode);
            };
            if (scenario.endsWith('-order')) {
                const { first, order } = await page.evaluate(() => ({
                    first: previewTest.state.modal.querySelector('.tm-kanban-group-title')?.dataset.groupKey,
                    order: previewTest.state.__tmBoardSnapshotPreview?.docTabOrder?.byGroup.all,
                }));
                const firstId = '20261220000000-aaaaaaa', secondId = '20261220000000-ccccccc';
                assert.deepEqual(order, ['stale-order', 'legacy-authoritative-order'].includes(scenario) ? [firstId, secondId] : [secondId, firstId],
                    'use a scoped saved order or recompute it locally with current settings');
                const secondFirst = scenario === 'saved-order' || scenario === 'local-order';
                if (scenario === 'legacy-authoritative-order') {
                    assert.equal(await page.evaluate(() => !!previewTest.state.__tmDocTabOrderKey
                        && previewTest.state.__tmDocTabOrderKey === previewTest.state.__tmBoardSnapshotPreview?.docTabOrder?.key), true,
                        'the authoritative order used for first paint is installed as the current tab-order cache');
                }
                assert.equal(first, 'custom:one:doc:' + (secondFirst ? secondId : firstId), 'use saved order only where no current order exists');
                if (scenario === 'local-order') {
                    assert.deepEqual(await page.evaluate(() => previewTest.state.__tmDocTabOrderByGroup.all), order,
                        'local preview order must agree with live order even if a document is absent from visible tabs');
                }
                await page.close();
                assert.deepEqual(errors, []);
                continue;
            }
            if (scenario === 'repair-wrong-preview') {
                const firstId = '20261220000000-aaaaaaa', nextId = '20261220000000-ccccccc';
                const groupKey = id => 'custom:one:doc:' + id;
                const firstGroup = () => page.evaluate(() => previewTest.state.modal.querySelector('.tm-kanban-group-title')?.dataset.groupKey);
                assert.equal(await firstGroup(), groupKey(nextId), 'the legacy saved order paints first');
                await page.evaluate(() => {
                    const tasks = Object.values(previewTest.state.flatTasks).map(task => {
                        const copy = JSON.parse(JSON.stringify(task));
                        copy.children = [];
                        return copy;
                    });
                    previewTest.release({ tasks });
                });
                await page.waitForFunction(expected => previewTest.state.modal.querySelector('.tm-kanban-group-title')?.dataset.groupKey === expected
                    && !previewTest.state.__tmBoardSnapshotPreview && !__tmGetBoardSnapshotWriteError(), groupKey(firstId));
                const repaired = await page.evaluate(() => ({ first: previewTest.state.modal.querySelector('.tm-kanban-group-title')?.dataset.groupKey,
                    order: previewTest.state.__tmDocTabOrderByGroup?.all, preview: !!previewTest.state.__tmBoardSnapshotPreview }));
                assert.equal(repaired.first, groupKey(firstId), 'automatic verification must reorder the open board without manual refresh');
                assert.deepEqual(repaired.order, [firstId, nextId]);
                assert.equal(repaired.preview, false);
                assert.deepEqual(errors, []);
                await page.close();
                continue;
            }
            if (scenario === 'direct-date-reuse') {
                await page.evaluate(() => previewTest.release());
                await page.locator('[data-tm-render-mode="checklist"] .tm-checklist-item')
                    .filter({ hasText: 'Fresh task' }).first().waitFor();
                const info = await page.evaluate(() => ({ reads: previewTest.reads.length,
                    dateHydrateCalls: previewTest.dateHydrateCalls, flat: Object.keys(previewTest.state.flatTasks).length,
                    writeError: __tmGetBoardSnapshotWriteError() }));
                assert.equal(info.reads, 1);
                assert.equal(info.flat, 1);
                assert.equal(info.dateHydrateCalls, 0, 'a complete fresh checklist query owns all three visible-date attributes');
                assert.equal(info.writeError, null);
                assert.deepEqual(errors, []);
                await page.close();
                continue;
            }
            if (scenario === 'session-cross-view') {
                await page.evaluate(() => previewTest.release());
                await page.locator('.tm-kanban-card').filter({ hasText: 'Fresh task' }).first().waitFor();
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                await page.waitForFunction(() => Array.from(previewTest.groupCache.values()).some(entry =>
                    entry.viewMode === 'kanban' && entry.readPlan?.h2Ready && entry.readPlan?.flowReady
                    && entry.visibleDateCoveredIds?.includes(previewTest.id)));
                const before = await page.evaluate(() => ({ reads: previewTest.reads.length,
                    dateHydrateCalls: previewTest.dateHydrateCalls }));
                await page.evaluate(() => { tmSwitchViewMode('checklist'); });
                await page.locator('[data-tm-render-mode="checklist"] .tm-checklist-item')
                    .filter({ hasText: 'Fresh task' }).first().waitFor();
                const after = await page.evaluate(() => ({ reads: previewTest.reads.length,
                    dateHydrateCalls: previewTest.dateHydrateCalls, mode: previewTest.state.viewMode,
                    flat: Object.keys(previewTest.state.flatTasks).length, writeError: __tmGetBoardSnapshotWriteError(),
                    task: previewTest.state.flatTasks[previewTest.id] ? {
                        content: previewTest.state.flatTasks[previewTest.id].content,
                        startDate: previewTest.state.flatTasks[previewTest.id].startDate,
                    } : null }));
                assert.equal(after.reads, before.reads, 'checklist reuses the live scope without a second task query');
                assert.equal(after.dateHydrateCalls, before.dateHydrateCalls, 'covered date attributes are not re-read');
                assert.equal(after.mode, 'checklist');
                assert.equal(after.flat, 1);
                assert.equal(after.task.content, 'Fresh task');
                assert.equal(after.writeError, null);
                assert.deepEqual(errors, []);
                await page.close();
                continue;
            }
            if (scenario === 'success') {
                assert.equal(await page.evaluate(() => previewTest.refreshCore({ silent: true, reason: 'auto' })), false);
            }
            if (scenario === 'sync-switch') {
                await page.evaluate(() => previewTest.release());
                await page.locator('.tm-kanban-card').filter({ hasText: 'Fresh task' }).first().waitFor();
                await page.evaluate(() => { tmSwitchViewMode('checklist'); });
                await page.waitForFunction(() => previewTest.reads.length === 2);
                await page.evaluate(() => { previewTest.sync('syncing'); previewTest.release({ readFailure: true }); });
                await page.waitForFunction(() => previewTest.state.__tmSyncRetryGeneration);
                await page.evaluate(() => { tmSwitchViewMode('kanban'); });
                await page.waitForTimeout(350);
                assert.equal(await page.evaluate(() => previewTest.reads.length), 3,
                    'switching to another regular view cancels the old load and starts a new one for the target view');
                assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                await page.evaluate(() => previewTest.sync('synced'));
                await page.waitForTimeout(100);
                assert.equal(await page.evaluate(() => previewTest.reads.length), 3,
                    'the cancelled load must not retry after sync; only the target view load remains');
                await page.evaluate(() => previewTest.release());
                await page.locator('[data-tm-render-mode="kanban"] .tm-kanban-card').filter({ hasText: 'Next task' }).first().waitFor();
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
            } else if (['sync-preview', 'sync-miss', 'sync-close', 'sync-fail'].includes(scenario)) {
                await page.evaluate(() => {
                    previewTest.sync('syncing');
                    previewTest.release({ readFailure: true });
                });
                await page.waitForFunction(() => previewTest.state.__tmSyncRetryGeneration);
                assert.equal(await page.evaluate(() => tmRefresh()), false);
                if (!miss) {
                    await loading.locator('.tm-inline-loading-spinner').waitFor();
                    assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                    assert.equal(await page.evaluate(() => previewTest.state.__tmBoardSnapshotPreview.failed), false);
                }
                await page.waitForTimeout(300);
                assert.equal(await page.evaluate(() => previewTest.reads.length), 1);
                if (scenario === 'sync-close') {
                    await page.evaluate(() => { tmClose(); previewTest.sync('synced'); });
                    await page.waitForTimeout(650);
                    assert.equal(await page.evaluate(() => previewTest.reads.length), 1);
                    assert.equal(await page.locator('.tm-kanban-card').count(), 0);
                } else {
                    await page.evaluate(() => previewTest.sync('synced'));
                    await page.waitForFunction(() => previewTest.reads.length === 2);
                    assert.equal(await page.evaluate(() => previewTest.reads[1].fresh), true);
                    if (scenario === 'sync-fail') {
                        await page.evaluate(() => { previewTest.sync('syncing'); previewTest.release({ readFailure: true }); });
                        await loading.waitFor({ state: 'detached' });
                        await page.evaluate(() => previewTest.sync('synced'));
                        await page.waitForTimeout(650);
                        assert.equal(await page.evaluate(() => previewTest.reads.length), 2);
                        assert.equal(await page.evaluate(() => previewTest.state.__tmBoardSnapshotPreview.failed), true);
                        assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                    } else {
                        await page.evaluate(() => previewTest.release());
                        await page.locator('.tm-kanban-card').filter({ hasText: 'Fresh task' }).first().waitFor();
                        assert.equal(await page.evaluate(() => previewTest.open), true);
                        assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                    }
                }
            } else if (scenario === 'close') {
                await page.evaluate(() => { tmClose(); previewTest.release(); });
                await page.locator('.tm-kanban-card').waitFor({ state: 'detached' });
                assert.equal(await loading.count(), 0);
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                assert.equal(await page.evaluate(() => previewTest.state.flatTasks[previewTest.id]?.content), 'Cached task');
            } else if (scenario === 'switch-group') {
                await page.evaluate(() => {
                    window.__groupShellProbe = { old: previewTest.state.modal, events: [] };
                    window.__groupShellObserver = new MutationObserver(() => {
                        window.__groupShellProbe.events.push({
                            modals: document.querySelectorAll('.tm-modal').length,
                            oldConnected: window.__groupShellProbe.old.isConnected,
                        });
                    });
                    window.__groupShellObserver.observe(document.body, { childList: true });
                    previewTest.switchGroup();
                });
                await page.waitForFunction(() => previewTest.reads.length === 2);
                assert.deepEqual(await page.evaluate(() => previewTest.reads[1].docIds), ['20261220000000-ccccccc']);
                await page.evaluate(async () => {
                    previewTest.release(undefined, 0);
                    await new Promise(requestAnimationFrame);
                });
                assert.equal(await loading.count(), 1, 'old load cannot remove the current indicator');
                assert.equal(await page.evaluate(() => previewTest.state.__tmBoardSnapshotPreview.failed), false);
                assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                await page.evaluate(() => previewTest.release());
                await page.locator('.tm-kanban-card').filter({ hasText: 'Next task' }).first().waitFor();
                assert.equal(await loading.count(), 0);
                const groupSwap = await page.evaluate(() => {
                    window.__groupShellObserver.disconnect();
                    return window.__groupShellProbe.events;
                });
                assert.ok(groupSwap.some(event => event.modals >= 2 && event.oldConnected),
                    'group switches must keep the outgoing shell mounted until the replacement has painted');
            } else if (scenario === 'switch-board') {
                await page.evaluate(async () => {
                    await previewTest.switchBoard();
                    tmCloseCustomBoardDialog();
                });
                await loading.waitFor({ state: 'detached' });
                assert.equal(await page.evaluate(() => previewTest.state.__tmBoardSnapshotPreview.failed), true);
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()?.code), 'BOARD_SNAPSHOT_READ_ONLY');
                await page.evaluate(() => { previewTest.emptyScope = true; });
                await clickRefresh();
                await page.waitForFunction(() => __tmGetBoardSnapshotWriteError() === null);
                await loading.waitFor({ state: 'detached' });
                await page.evaluate(async () => {
                    previewTest.release(undefined, 0);
                    await new Promise(requestAnimationFrame);
                });
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                assert.equal(await page.evaluate(() => Object.keys(previewTest.state.flatTasks).length), 0);
                assert.equal(await page.locator('.tm-kanban-card').count(), 0);
            } else if (scenario === 'switch-board-preview') {
                await page.evaluate(() => previewTest.release());
                await page.waitForFunction(() => !__tmGetBoardSnapshotWriteError());
                await loading.waitFor({ state: 'detached' });
                const firstFrame = await page.evaluate(() => {
                    const { state } = previewTest;
                    const initial = state.modal.querySelector('.tm-kanban-card');
                    void previewTest.switchToCachedSet();
                    return new Promise(resolve => {
                        const check = () => {
                            if (state.modal.contains(initial) && previewTest.reads.length < 2) return requestAnimationFrame(check);
                            const board = state.modal.querySelector('[data-col-key="custom:two"]');
                            resolve(!!board?.querySelector('.tm-kanban-card')?.textContent.includes('Cached Kanban task'));
                        };
                        requestAnimationFrame(check);
                    });
                });
                assert.equal(firstFrame, true, 'a stale matching snapshot replaces the old board without an empty frame');
                await page.waitForFunction(() => previewTest.reads.length === 2);
                assert.deepEqual(await page.evaluate(() => previewTest.reads[1]), {
                    docIds: ['20261220000000-ccccccc'], fresh: true, boardPainted: true, checklistPainted: false,
                });
                assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites('20261220000000-ddddddd')), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                await loading.locator('.tm-inline-loading-spinner').waitFor();
                await page.evaluate(() => previewTest.release());
                await page.locator('.tm-kanban-card').filter({ hasText: 'Next task' }).first().waitFor();
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
            } else if (scenario === 'switch-index' || scenario === 'switch-index-sync') {
                await rememberShell();
                await page.evaluate(() => { previewTest.holdIndexProof(); tmSwitchViewMode('kanban'); });
                await page.waitForFunction(() => previewTest.confirmIndex);
                assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                const sync = scenario === 'switch-index-sync';
                await page.evaluate(sync => {
                    if (sync) {
                        const visibility = globalThis.__tmProjectVisibility;
                        const prepare = visibility.prepareTaskHeadings;
                        visibility.prepareTaskHeadings = async tasks => {
                            await prepare(tasks);
                            visibility.prepareTaskHeadings = prepare;
                            previewTest.sync('syncing');
                        };
                    }
                    previewTest.confirmIndex();
                }, sync);
                if (sync) {
                    await page.waitForFunction(() => previewTest.state.__tmSyncRetryGeneration);
                    assert.equal(await page.evaluate(() => previewTest.reads.length), 1);
                    assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites('20261220000000-ddddddd')), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                    await page.evaluate(() => previewTest.sync('synced'));
                    await page.waitForFunction(() => previewTest.reads.length === 2);
                    assert.equal(await page.evaluate(() => previewTest.reads[1].fresh), true);
                    await page.evaluate(() => previewTest.release());
                }
                const card = page.locator('[data-tm-render-mode="kanban"] .tm-kanban-card').filter({ hasText: sync ? 'Next task' : 'Verified task' });
                await card.first().waitFor();
                await checkShell('kanban');
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                await page.evaluate(() => previewTest.release(undefined, 0)); // old combo response arrives last
                assert.equal(await page.evaluate(() => previewTest.reads.length), sync ? 2 : 1);
                assert.equal(await card.count(), 1);
                assert.equal(await loading.count(), 0);
            } else if (scenario === 'switch-back') {
                await rememberShell();
                await page.evaluate(() => { tmSwitchViewMode('kanban'); });
                const regular = page.locator('[data-tm-render-mode="kanban"] .tm-kanban-card');
                await regular.filter({ hasText: 'Cached Kanban task' }).first().waitFor();
                await page.waitForFunction(() => previewTest.reads.length === 2);
                await checkShell('kanban');
                const firstComboFrame = await page.evaluate(() => new Promise(resolve => {
                    const check = () => {
                        const modal = previewTest.state.modal;
                        if (modal.dataset.tmRenderMode !== 'comboBoard') return requestAnimationFrame(check);
                        const card = modal.querySelector('.tm-kanban-card');
                        const column = card?.closest('.tm-kanban-col');
                        resolve({ cards: !!card, background: !!column && (!!modal.querySelector('.tm-kanban-lane-background canvas')
                            || getComputedStyle(column).backgroundImage !== 'none') });
                    };
                    requestAnimationFrame(check);
                    tmSwitchViewMode('comboBoard');
                }));
                assert.deepEqual(firstComboFrame, { cards: true, background: true }, 'the new board must have content and lane color on the first frame');
                await checkShell('comboBoard');
                const combo = page.locator('[data-tm-render-mode="comboBoard"] .tm-kanban-card');
                await combo.filter({ hasText: 'Cached task' }).first().waitFor();
                await page.waitForFunction(() => previewTest.reads.length === 3);
                assert.equal(await page.evaluate(() => {
                    const board = previewTest.state.modal.querySelector('.tm-body--custom-board');
                    return !!board.querySelector('.tm-kanban-lane-background canvas')
                        && getComputedStyle(board.querySelector('.tm-kanban-col')).backgroundImage === 'none';
                }), true, 'the measured canvas must replace the temporary tint');
                assert.deepEqual(await page.evaluate(() => previewTest.reads.map(read => read.docIds[0])),
                    ['20261220000000-aaaaaaa', '20261220000000-ccccccc', '20261220000000-aaaaaaa']);
                await page.evaluate(async () => {
                    previewTest.release(undefined, 1);
                    previewTest.release(undefined, 0);
                    await new Promise(requestAnimationFrame);
                });
                assert.equal(await combo.filter({ hasText: 'Cached task' }).count(), 1);
                assert.equal(await loading.count(), 1);
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()?.code), 'BOARD_SNAPSHOT_READ_ONLY');
                await page.evaluate(() => previewTest.release());
                await combo.filter({ hasText: 'Fresh task' }).first().waitFor();
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
            } else if (scenario === 'switch-checklist-miss') {
                // Start with a live board, so the read-only protection cannot
                // accidentally come from the previous board's snapshot.
                await page.evaluate(() => previewTest.release());
                const combo = page.locator('[data-tm-render-mode="comboBoard"] .tm-kanban-card');
                await combo.filter({ hasText: 'Fresh task' }).first().waitFor();
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                await rememberShell();
                await page.evaluate(() => { tmSwitchViewMode('checklist'); });
                await page.waitForFunction(() => previewTest.reads.length === 2);
                await loading.locator('.tm-inline-loading-spinner').waitFor();
                const parked = page.locator('.tm-modal[data-tm-board-scope-pending]');
                await page.waitForTimeout(220);
                assert.equal(await parked.getAttribute('data-tm-render-mode'), 'comboBoard',
                    'keep the outgoing full-screen shell mounted instead of swapping in a blank/loading shell');
                assert.equal(await parked.locator('[data-tm-board-loading]').count(), 0);
                assert.equal(await parked.locator('.tm-kanban-card').filter({ hasText: 'Fresh task' }).count(), 1);
                assert.equal(await page.evaluate(() => tmRefresh()), false, 'keep a single foreground read during the switch');
                for (const next of ['kanban', 'checklist']) {
                    await page.evaluate(next => { tmSwitchViewMode(next); }, next);
                    await page.locator('.tm-modal[data-tm-board-scope-pending][data-tm-view-switch-pending="' + next + '"]').waitFor();
                }
                assert.equal(await parked.locator('.tm-kanban-card').filter({ hasText: 'Fresh task' }).count(), 1);
                assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                await page.waitForFunction(() => previewTest.reads.length >= 4);
                assert.equal(await page.evaluate(() => previewTest.reads.length), 4,
                    'each regular view switch supersedes the pending missing-snapshot load with one owned by the target view');
                assert.equal(await page.locator('.tm-inline-loading-overlay--skeleton').count(), 0);
                await page.evaluate(() => { for (const resolve of previewTest.releases) resolve(undefined); });
                const checklist = page.locator('[data-tm-render-mode="checklist"] .tm-checklist-item');
                await checklist.filter({ hasText: 'Next task' }).first().waitFor();
                await parked.waitFor({ state: 'detached' });
                await checkShell('checklist');
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                await page.evaluate(() => { tmSwitchViewMode('comboBoard'); });
                await combo.first().waitFor();
                await checkShell('comboBoard');
                const readsBeforeReturn = await page.evaluate(() => {
                    tmSwitchViewMode('checklist');
                    return previewTest.reads.length;
                });
                await checklist.filter({ hasText: 'Next task' }).first().waitFor();
                await checkShell('checklist');
                assert.equal(await page.evaluate(() => previewTest.reads.length), readsBeforeReturn,
                    'restore the previously loaded regular scope without another foreground query');
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
            } else if (scenario === 'switch-checklist') {
                await page.evaluate(() => { tmSwitchViewMode('checklist'); });
                const checklist = page.locator('[data-tm-render-mode="checklist"] .tm-checklist-item');
                const regular = page.locator('[data-tm-render-mode="kanban"] .tm-kanban-card');
                await checklist.filter({ hasText: 'Cached Kanban task' }).first().waitFor();
                await page.waitForFunction(() => previewTest.reads.length === 2);
                assert.equal(await page.evaluate(() => previewTest.reads[1].checklistPainted), true, 'paint the checklist before the live SQL');
                for (let i = 0; i < 2; i++) {
                    await page.evaluate(() => { tmSwitchViewMode('kanban'); });
                    await regular.filter({ hasText: 'Cached Kanban task' }).first().waitFor();
                    await loading.locator('.tm-inline-loading-spinner').waitFor();
                    await page.evaluate(() => { tmSwitchViewMode('checklist'); });
                    await checklist.filter({ hasText: 'Cached Kanban task' }).first().waitFor();
                    assert.equal(await loading.count(), 1);
                    assert.equal(await page.evaluate(() => previewTest.reads.length), 2);
                    assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()?.code), 'BOARD_SNAPSHOT_READ_ONLY');
                }
                await page.evaluate(() => { tmSwitchViewMode('list'); });
                const list = page.locator('[data-tm-render-mode="list"] #tmTaskTable tr[data-id]');
                await list.filter({ hasText: 'Cached Kanban task' }).first().waitFor();
                assert.equal(await loading.count(), 1);
                assert.equal(await page.evaluate(() => previewTest.reads.length), 2);
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()?.code), 'BOARD_SNAPSHOT_READ_ONLY');
                await page.evaluate(() => previewTest.release());
                await list.filter({ hasText: 'Next task' }).first().waitFor();
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                await page.evaluate(() => { tmSwitchViewMode('kanban'); });
                await regular.filter({ hasText: 'Next task' }).first().waitFor();
                assert.equal(await page.evaluate(() => previewTest.reads.length), 2);
                await page.evaluate(() => previewTest.setupRowFields());
                for (const [view, switchDuringRead, updatedTitle, stage] of [
                    ['checklist', true], ['list', true], ['checklist', false], ['list', false],
                    ['checklist', true, '', 'first'], ['list', true, '', 'next'],
                    ['list', true, 'Updated during switch'],
                ]) {
                    const startMode = switchDuringRead ? 'kanban' : view;
                    await page.evaluate(mode => { tmSwitchViewMode(mode); }, startMode);
                    const rows = view === 'checklist' ? checklist : list;
                    await (switchDuringRead ? regular : rows).filter({ hasText: 'Next task' }).first().waitFor();
                    const selector = view === 'checklist' ? '.tm-checklist-item[data-id]' : '#tmTaskTable tbody tr[data-id]';
                    const { readCount } = await page.evaluate(() => previewTest.replayRows());
                    await page.waitForFunction(readCount => previewTest.reads.length > readCount, readCount);
                    if (switchDuringRead) {
                        if (view === 'list' && !updatedTitle) {
                            await page.evaluate(() => { tmSwitchViewMode('checklist'); });
                            await checklist.filter({ hasText: 'Next task' }).first().waitFor();
                        }
                        await page.evaluate(mode => { tmSwitchViewMode(mode); }, view);
                    }
                    await rows.filter({ hasText: 'Next task' }).first().waitFor();
                    await loading.locator('.tm-inline-loading-spinner').waitFor();
                    assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()?.code), 'BOARD_SNAPSHOT_READ_ONLY');
                    const missingDates = view === 'checklist' && !switchDuringRead;
                    const unchanged = await page.evaluate(async ({ selector, updatedTitle, missingDates, stage }) => {
                        const { data, read } = previewTest.rowReplay;
                        const row = previewTest.state.modal.querySelector(selector);
                        previewTest.scoreMountedRow(data.id);
                        if (missingDates) delete data.start_date;
                        if (stage) Object.assign(data, { __tmLoadedCustomFieldIds: ['stage'], __customFieldRawValues: { stage }, customFieldValues: { stage } });
                        if (updatedTitle) Object.assign(data, { content: updatedTitle, markdown: '- [ ] ' + updatedTitle });
                        previewTest.release({ tasks: [data] });
                        await read;
                        return [!!row && row === previewTest.state.modal.querySelector(selector), __tmGetBoardSnapshotWriteError(),
                            previewTest.sharedRowCheckpoint()];
                    }, { selector, updatedTitle, missingDates, stage });
                    await page.waitForFunction(() => previewTest.sharedRowCheckpoint());
                    if (stage) {
                        assert.equal(await page.evaluate(() => previewTest.state.flatTasks['20261220000000-ddddddd'].customFieldValues.stage), stage);
                        await rows.locator('[data-tm-custom-field-cell="stage"]').filter({ hasText: stage === 'first' ? 'First stage' : 'Next stage' }).first().waitFor();
                    }
                    assert.deepEqual(await page.evaluate(() => previewTest.dateReads), missingDates ? [1] : []);
                    assert.equal(await page.evaluate(() => previewTest.sharedRowCheckpoint()), true);
                    assert.deepEqual(unchanged, [!updatedTitle, null, false], view + ': unlock before copying the checkpoint');
                    if (updatedTitle) await rows.filter({ hasText: updatedTitle }).first().waitFor();
                    await loading.waitFor({ state: 'detached' });
                }
                assert.deepEqual(await page.evaluate(() => previewTest.checkReturnCheckpoint()),
                    { reused: true, withEmpty: true, evicted: true, refreshed: true, privateCopy: true },
                    'reuse the verified private copy only until the store changes');
                await page.evaluate(() => { tmSwitchViewMode('checklist'); });
                await checklist.filter({ hasText: 'Updated during switch' }).first().waitFor();
                const pending = await page.evaluate(() => previewTest.replayRows());
                await page.waitForFunction(count => previewTest.reads.length > count, pending.readCount);
                assert.equal(await page.evaluate(async () => {
                    const { data, read } = previewTest.rowReplay;
                    previewTest.release({ tasks: [data] });
                    await read;
                    __tmTaskStore.invalidateSource([data.root_id]);
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    return previewTest.sharedRowCheckpoint();
                }), false, 'a newer source revision must cancel the deferred checkpoint');
                const { readCount } = await page.evaluate(() => previewTest.replayRows());
                await page.waitForFunction(count => previewTest.reads.length > count, readCount);
                assert.deepEqual(await page.evaluate(() => previewTest.releaseMixedDates()), {
                    dates: ['2040-04-11', '', '2040-04-12', '2040-04-13', ''],
                    queried: [false, false, true, true, true, true],
                }, 'only hydrate incomplete, separately hosted or recently edited rows');
            } else {
                if (scenario === 'retry') {
                    assert.equal(await page.evaluate(() => __tmTaskStore.getConfirmed(previewTest.id)), null,
                        'a stale snapshot must not seed the confirmed task base');
                    await page.evaluate(() => previewTest.release({ readFailure: true }));
                    await loading.waitFor({ state: 'detached' });
                    assert.equal(await page.evaluate(() => previewTest.state.__tmBoardSnapshotPreview.failed), true);
                    assert.equal(await page.locator('.tm-kanban-card').filter({ hasText: 'Cached task' }).count(), 1);
                    assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites()), Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                    await clickRefresh();
                    await page.waitForFunction(() => previewTest.reads.length === 2);
                    await loading.locator('.tm-inline-loading-spinner').waitFor();
                }
                await page.evaluate(() => previewTest.release());
                await page.locator('.tm-kanban-card').filter({ hasText: 'Fresh task' }).first().waitFor();
                assert.equal(await loading.count(), 0);
                assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                if (scenario === 'retry') assert.equal(await page.evaluate(() => __tmTaskStore.getConfirmed(previewTest.id)?.content), 'Fresh task');
                if (scenario === 'success') assert.ok(snapshotReads >= 1, 'the cold disk snapshot must be read for first paint');
                if (scenario === 'switch-kanban') {
                    await rememberShell();
                    const countBefore = await page.evaluate(() => {
                        __tmTaskStore.invalidateSource([previewTest.nextDoc.id]);
                        tmSwitchViewMode('kanban');
                        return previewTest.counts;
                    });
                    const kanban = page.locator('.tm-modal[data-tm-render-mode="kanban"]');
                    await kanban.locator('.tm-kanban-card').filter({ hasText: 'Cached Kanban task' }).first().waitFor();
                    await checkShell('kanban');
                    assert.equal(await kanban.locator('.tm-kanban-card').filter({ hasText: 'Fresh task' }).count(), 0);
                    await kanban.locator('.tm-inline-loading-overlay--topbar .tm-inline-loading-spinner').waitFor();
                    await page.waitForFunction(() => previewTest.reads.length === 2);
                    assert.deepEqual(await page.evaluate(() => {
                        const { fresh, boardPainted, docIds } = previewTest.reads[1];
                        return [fresh, boardPainted, previewTest.counts, docIds];
                    }), [true, true, countBefore, ['20261220000000-ccccccc']], 'show the snapshot before verifying counts or querying tasks');
                    assert.deepEqual(await page.evaluate(() => previewTest.rejectedWrites('20261220000000-ddddddd')),
                        Array(7).fill('BOARD_SNAPSHOT_READ_ONLY'));
                    assert.equal(await page.evaluate(() => __tmTaskStore.getConfirmed(previewTest.id)?.content), 'Fresh task',
                        'a stale snapshot for another scope must not replace the confirmed base');
                    assert.equal(await kanban.locator('.tm-kanban-lane-background canvas').count(), 1);
                    await page.evaluate(() => previewTest.release());
                    await kanban.locator('.tm-kanban-card').filter({ hasText: 'Next task' }).first().waitFor();
                    await loading.waitFor({ state: 'detached' });
                    assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()), null);
                    assert.deepEqual(await page.evaluate(() => previewTest.writes), []);
                }
                if (scenario === 'success' || scenario === 'retry') {
                    for (const [title, touchOnly, changed, repeat] of [
                        ['', false, false], ['', true, false], ['Changed by refresh', false, true],
                        ['', false, false, 'disabled'], ['', false, true, 'enabled'],
                        ['', false, true, 'rescheduled'],
                    ]) {
                        const readStart = await page.evaluate(({ title, touchOnly, repeat }) => {
                            const start = previewTest.reads.length;
                            previewTest.replay = previewTest.replayBoard(title, touchOnly, repeat);
                            return start;
                        }, { title, touchOnly, repeat });
                        await page.waitForFunction(start => previewTest.reads.some((read, i) => i >= start && read.fresh), readStart);
                        assert.equal(await page.evaluate(() => __tmGetBoardSnapshotWriteError()?.code), 'BOARD_SNAPSHOT_READ_ONLY');
                        const reconciled = await page.evaluate(async start => {
                            const { modal, body, cards, untouched, dataToRead, read } = previewTest.replay;
                            const column = cards[0].closest('.tm-kanban-col');
                            const readIndex = previewTest.reads.findIndex((request, i) => i >= start && request.fresh);
                            previewTest.release({ tasks: [dataToRead] }, readIndex);
                            await read;
                            return [modal === previewTest.state.modal, body.isConnected, column.isConnected,
                                cards[0].isConnected, untouched?.isConnected ?? false, __tmGetBoardSnapshotWriteError()];
                        }, readStart);
                        const label = mode + ': ' + (repeat || String(changed));
                        assert.deepEqual(reconciled.slice(0, 3), [true, true, true], label);
                        assert.equal(reconciled[4], true, label);
                        assert.equal(reconciled[5], null, label);
                        if (!changed) assert.equal(reconciled[3], true, label + ' keeps unchanged cards');
                        else if (title || repeat === 'enabled') assert.equal(reconciled[3], false, label + ' replaces visibly changed cards');
                        if (repeat === 'disabled') assert.equal(await page.evaluate(() => previewTest.state.flatTasks[previewTest.id].repeatRule.anchorDate),
                            '2040-04-17', 'skipping a repaint must still accept the live anchor');
                        if (repeat === 'enabled') assert.equal(await page.evaluate(() => previewTest.state.flatTasks[previewTest.id].repeatRule.enabled), true);
                        if (repeat === 'rescheduled') assert.equal(await page.evaluate(() => previewTest.state.flatTasks[previewTest.id].repeatRule.anchorDate), '2040-04-18');
                        await loading.waitFor({ state: 'detached' });
                        if (title) await page.locator('.tm-kanban-card .tm-task-content-clickable').getByText(title, { exact: true }).waitFor();
                        if (touchOnly) assert.equal(await page.evaluate(() => previewTest.state.flatTasks[previewTest.id].updated), '20261220000001');
                        if (mode === 'comboBoard') assert.ok(await page.evaluate(() => previewTest.state.__tmDocTabOrderByGroup.all?.length),
                            'populating document order without reordering visible groups must not replace the board');
                    }
                }
                if (scenario === 'success') {
                    const edited = await page.evaluate(async () => {
                        await __tmTaskMutations.patchContent(previewTest.id, 'Edited after refresh', { wait: true });
                        return previewTest.state.flatTasks[previewTest.id]?.content;
                    });
                    assert.equal(edited, 'Edited after refresh');
                    assert.equal(await page.evaluate(() => previewTest.writes.length), 1);
                }
            }
            assert.equal(diagnosticRequests, 0, 'board loading must not write or read the retired PETAL diagnostic log');
            assert.deepEqual(errors, []);
            await page.close();
        }
        console.log('Mobile board snapshot: in-place confirmation, snapshot handoff, in-flight switches to checklist/list, write barrier, retry and cancellation passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
