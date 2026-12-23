'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const root = path.join(__dirname, '../src/task-horizon/main');
const dialog = fs.readFileSync(path.join(root, '30-dialogs-and-ui-foundation.js'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'task-runtime/53c-document-loader-runtime.js'), 'utf8');
const apiSource = fs.readFileSync(path.join(root, '20-api-and-runtime-services.js'), 'utf8');
const refreshSource = fs.readFileSync(path.join(root, 'render/39-render-doc-group-sync-and-refresh.js'), 'utf8');
const guardStart = refreshSource.indexOf('    function __tmCaptureRefreshLoadGuard(');
const guardEnd = refreshSource.indexOf('    const __TM_MANUAL_REFRESH_WRITE_PROTECT_FIELDS', guardStart);
assert.ok(guardStart >= 0 && guardEnd > guardStart);
const refreshGuards = refreshSource.slice(guardStart, guardEnd);
const probeStart = dialog.indexOf('    async function __tmProbeCurrentGroupTaskFreshness(');
const verifyStart = dialog.indexOf('    async function __tmVerifyCachedTaskScope(');
const verifyEnd = dialog.indexOf('    function __tmScheduleDocGroupSwitchVerifyAfterFirstPaint(');
assert.ok(probeStart > 0 && verifyStart > probeStart && verifyEnd > verifyStart);
const previewRetryStart = loader.indexOf('    async function __tmVerifyPreviewScopeWithViewRetry(');
const previewRetryEnd = loader.indexOf('\n    }', previewRetryStart) + 6;
assert.ok(previewRetryStart > 0 && previewRetryEnd > previewRetryStart);
const id = (n) => `20260925000000-${String(n).padStart(7, '0')}`;
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function deferred() { let resolve; const promise = new Promise((yes) => { resolve = yes; }); return { promise, resolve }; }
function harness(overrides = {}) {
    const calls = { probe: 0, batches: [], full: 0, projection: 0, index: [], snapshot: [] };
    const context = vm.createContext({ Map, Set, console, Date, setTimeout,
        state: { openToken: 1, __tmLoadedDocIdsForTasks: Array.from({ length: 697 }, (_, i) => id(i)), taskTree: [], allDocuments: [] },
        SettingsStore: { data: { currentGroupId: 'all' } },
        __TM_TASK_INDEX_QUERY_LIMIT: 100000,
        __tmIsLikelyBlockId: (value) => /^\d{14}-[a-z0-9]{7}$/.test(String(value || '')),
        __tmProbeCurrentGroupTaskFreshness: async () => { calls.probe++; return { status: 'unchanged' }; },
        __tmRefreshAffectedDocsIncrementally: async (options) => { calls.batches.push(options); return true; },
        loadSelectedDocuments: async () => { calls.full++; return true; },
        __tmRecomputeTaskProjection: () => { calls.projection++; },
        __tmSchedulePersistTaskIndex: (options) => calls.index.push(options),
        __tmSchedulePersistTaskSnapshot: (options) => calls.snapshot.push(options),
        ...overrides,
    });
    vm.runInContext(dialog.slice(verifyStart, verifyEnd), context);
    return { context, calls, verify: (options) => context.__tmVerifyCachedTaskScope(options) };
}

test('quickbar refresh discards cancelled or superseded reads and projects a successful load once', async () => {
    const start = apiSource.indexOf('    async function __tmSilentRefreshAfterQuickbarUpdate(');
    const end = apiSource.indexOf('    function __tmIsPluginVisibleNow(', start);
    assert.ok(start >= 0 && end > start);
    for (const scenario of ['cancel', 'switch', 'board', 'generation', 'during-sync', 'view', 'doc', 'rule', 'success']) {
        const events = [];
        const state = { openToken: 1, __tmDocumentLoadGeneration: 2, modal: {}, activeDocId: 'doc', viewMode: scenario === 'board' ? 'comboBoard' : 'list' };
        const data = { currentGroupId: 'first', activeCustomBoardSetId: 'a' };
        const pending = deferred();
        const ctx = vm.createContext({
            state, SettingsStore: { data }, window: {}, document: { body: { contains: () => true } },
            __tmCaptureRefreshUiState: () => ({ viewMode: state.viewMode, activeDocId: state.activeDocId,
                session: { currentGroupId: data.currentGroupId, currentRule: null } }),
            __tmCaptureActiveDocBeforeBackgroundRefresh: () => ({ activeDocId: state.activeDocId }),
            __tmGetBusyTaskDetailBarrier: () => false, __tmInvalidateAllSqlCaches: () => {},
            loadSelectedDocuments: () => pending.promise,
            __tmRestoreRefreshUiState: () => events.push('restore'),
            __tmRestoreActiveDocAfterBackgroundRefresh: () => events.push('restore-doc'),
            __tmSyncWhiteboardFrozenTasksWithLiveTasks: async () => {
                events.push('sync');
                if (scenario === 'during-sync') state.openToken++;
            },
            __tmRecomputeTaskProjection: () => events.push('project'),
            __tmRerenderCurrentViewInPlace: () => events.push('render'),
            __tmFlushDeferredViewRefreshAfterTaskFieldWork: () => events.push('cleanup'),
        });
        vm.runInContext(refreshGuards + apiSource.slice(start, end), ctx);
        const refresh = ctx.__tmSilentRefreshAfterQuickbarUpdate();
        assert.equal(state.isRefreshing, true);
        if (scenario === 'switch') data.currentGroupId = 'second';
        if (scenario === 'board') data.activeCustomBoardSetId = 'b';
        if (scenario === 'generation') state.__tmDocumentLoadGeneration++;
        if (scenario === 'view') state.viewMode = 'checklist';
        if (scenario === 'doc') state.activeDocId = 'other';
        if (scenario === 'rule') data.currentRule = 'today';
        pending.resolve(scenario === 'cancel' ? false : undefined);
        await refresh;
        assert.equal(state.isRefreshing, false);
        const expected = scenario === 'success' ? ['restore', 'sync', 'project', 'render']
            : scenario === 'during-sync' ? ['restore', 'sync']
            : ['view', 'doc', 'rule'].includes(scenario) ? ['sync', 'project', 'render'] : [];
        assert.deepEqual(events, [...expected, 'cleanup'], scenario);
    }
});

test('Quickbar only retries a superseded store read once, while its group still needs it', async () => {
    const start = apiSource.indexOf('    function __tmScheduleSilentRefreshAfterQuickbarUpdate(');
    const end = apiSource.indexOf('    function __tmIsPluginVisibleNow(', start);
    for (const scenario of ['success', 'second-conflict', 'switched', 'already-refreshed', 'newer-request', 'busy', 'failed']) {
        const state = { openToken: 1, viewMode: 'kanban', modal: {} };
        let dirty = true, loads = 0, renders = 0;
        const timers = new Set();
        const ctx = vm.createContext({
            state, SettingsStore: { data: { currentGroupId: 'group' } }, window: {}, document: { body: { contains: () => true } },
            __tmQuickbarSilentRefreshTimer: null, setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
            __tmHasQuickbarModificationsSync: () => dirty, __tmGetBusyTaskDetailBarrier: () => false,
            __tmCaptureActiveDocBeforeBackgroundRefresh: () => ({}), __tmInvalidateAllSqlCaches: () => {},
            loadSelectedDocuments: async ({ onStoreChanged }) => {
                loads++;
                if (loads === 1 || scenario === 'second-conflict') {
                    if (scenario !== 'failed') onStoreChanged();
                    return false;
                }
            },
            __tmSyncWhiteboardFrozenTasksWithLiveTasks: async () => 0, __tmRecomputeTaskProjection: () => {},
            __tmRerenderCurrentViewInPlace: () => { renders++; },
        });
        vm.runInContext(refreshGuards + apiSource.slice(start, end), ctx);
        await ctx.__tmSilentRefreshAfterQuickbarUpdate();
        assert.equal(renders, 0);
        assert.equal(timers.size, scenario === 'failed' ? 0 : 1);
        if (scenario === 'switched') state.openToken++;
        if (scenario === 'busy') state.isRefreshing = true;
        if (scenario === 'already-refreshed') dirty = false;
        if (scenario === 'newer-request') ctx.__tmScheduleSilentRefreshAfterQuickbarUpdate();
        for (const run of [...timers]) { timers.delete(run); run(); await tick(); }
        assert.equal(loads, ['switched', 'already-refreshed', 'busy', 'failed'].includes(scenario) ? 1 : 2, scenario);
        assert.equal(renders, ['success', 'newer-request'].includes(scenario) ? 1 : 0, scenario);
        assert.equal(timers.size, 0, 'no retry loop: ' + scenario);
    }
});

test('cancelled manual and foreground refresh cannot acknowledge dirty data or save stale snapshots', async () => {
    const start = refreshSource.indexOf('    async function __tmRefreshCore(');
    const end = refreshSource.indexOf('    window.tmRefreshCalendarInPlace', start);
    assert.ok(start >= 0 && end > start);
    for (const scenario of ['cancel', 'foreground-cancel', 'switch-before-read', 'switch-after-read', 'rule', 'success']) {
        const events = [];
        class HTMLElement {}
        const state = { openToken: 5, viewMode: 'list', activeDocId: 'all', modal: new HTMLElement() };
        const data = { currentGroupId: 'first', currentRule: null };
        const switchGroup = () => { state.uiInlineLoadingToken = ++state.openToken; data.currentGroupId = 'next'; };
        const ctx = vm.createContext({
            state, SettingsStore: { data }, HTMLElement, document: { body: { contains: () => true } }, window: {},
            __tmIsBoardScopePending: () => false,
            __tmCaptureRefreshUiState: () => ({ viewMode: 'list', activeDocId: 'all', session: { ...data } }),
            __tmT: key => key, hint: (_, kind) => { events.push(kind); return {}; }, __tmRemoveHint: () => events.push('dismiss'),
            __tmSetInlineLoading: (active, options) => { state.uiInlineLoadingToken = active ? options.token : 0; },
            __tmEnsureAllDocumentsLoaded: async () => { if (scenario === 'switch-before-read') switchGroup(); },
            loadSelectedDocuments: async () => {
                events.push('load');
                if (scenario === 'rule') data.currentRule = 'today';
                return scenario.endsWith('cancel') ? false : undefined;
            },
            __tmReconcileCurrentGlobalWhiteboardAuthoritative: async () => { if (scenario === 'switch-after-read') switchGroup(); },
            __tmApplyManualRefreshMutationProjection: () => events.push('merge'),
            __tmRestoreRefreshUiState: () => events.push('restore'),
            __tmRecomputeTaskProjection: () => events.push('project'),
            __tmRefreshMainViewInPlace: () => events.push('render'),
            __tmClearAutoRefreshDirtyFlags: () => events.push('clear'),
            __TM_TASK_INDEX_QUERY_LIMIT: 20000, __tmTaskSnapshotService: { schedulePersist: () => events.push('save') },
            __tmFlushDeferredViewRefreshAfterTaskFieldWork: () => events.push('cleanup'),
        });
        vm.runInContext(refreshGuards + refreshSource.slice(start, end), ctx);
        const silent = scenario === 'foreground-cancel';
        const result = await ctx.__tmRefreshCore({ silent, reason: silent ? 'auto:enter' : 'manual', skipSharedStateReload: true });
        const completed = scenario === 'success' || scenario === 'rule';
        assert.equal(result, completed, scenario);
        assert.equal(state.isRefreshing, false);
        assert.equal(state.uiInlineLoadingToken, scenario.startsWith('switch-') ? 7 : 0, scenario);
        const expected = silent ? [] : ['info'];
        if (scenario !== 'switch-before-read') expected.push('load');
        if (completed) {
            expected.push('merge');
            if (scenario !== 'rule') expected.push('restore');
            expected.push('project', 'render', 'clear', 'save', 'success');
        }
        if (!silent) expected.push('dismiss');
        assert.deepEqual(events, [...expected, 'cleanup'], scenario);
    }
});

test('697 unchanged cached documents require no task, DOM, projection or cache rewrite work', async () => {
    const h = harness();
    const result = await h.verify();
    assert.equal(result.complete, true);
    assert.equal(result.changed, false);
    assert.equal(h.calls.probe, 1);
    assert.equal(h.calls.full + h.calls.projection + h.calls.batches.length + h.calls.index.length + h.calls.snapshot.length, 0);
});

test('only changed documents refresh; sequential batches merge persistence and projection', async () => {
    const h = harness();
    const changedDocIds = Array.from({ length: 25 }, (_, i) => id(i));
    const map = new Map();
    let active = 0, peak = 0;
    h.context.__tmRefreshAffectedDocsIncrementally = async (options) => {
        h.calls.batches.push(options);
        peak = Math.max(peak, ++active);
        await tick();
        active--;
        assert.equal(options.commitView, false);
        assert.equal(options.persistCaches, false);
        assert.equal(options.docFreshnessMap, map);
        assert.equal(options.isCurrent(), true);
        return true;
    };
    const result = await h.verify({ freshness: { status: 'changed', changedDocIds, docFreshnessMap: map } });
    assert.equal(result.complete, true);
    assert.equal(peak, 1);
    assert.deepEqual(h.calls.batches.map((batch) => batch.docIds.length), [12, 12, 1]);
    assert.deepEqual(h.calls.batches.flatMap((batch) => Array.from(batch.docIds)), changedDocIds);
    assert.equal(h.calls.full, 0);
    assert.equal(h.calls.projection, 1);
    assert.equal(h.calls.index.length, 1);
    assert.equal(h.calls.snapshot.length, 1);
    assert.deepEqual(Array.from(h.calls.snapshot[0].changedDocIds), changedDocIds);
});

test('two simultaneous verifications share the same pending metadata request', async () => {
    const pending = deferred();
    const h = harness();
    h.context.__tmProbeCurrentGroupTaskFreshness = () => { h.calls.probe++; return pending.promise; };
    const a = h.verify(), b = h.verify();
    await tick();
    assert.equal(h.calls.probe, 1);
    pending.resolve({ status: 'unchanged' });
    assert.equal((await a).complete, true);
    assert.equal((await b).complete, true);
    assert.equal(h.context.state.__tmCachedScopeVerifyInFlight, null);
});

test('precomputed freshness still rejects a task-store write that overlaps verification', async () => {
    const readToken = {};
    const h = harness({
        __tmTaskStore: {
            captureRead: () => readToken,
            isReadCurrent: () => false,
        },
    });
    const result = await h.verify({
        freshness: { status: 'changed', changedDocIds: [id(0)] },
        readToken,
    });
    assert.equal(result.complete, false);
    assert.equal(h.calls.batches.length, 0);
    assert.equal(h.calls.full, 0);
});

test('group index paint schedules the shared verifier; a superseded probe cannot refresh or persist', async () => {
    const loader = fs.readFileSync(path.join(root, 'task-runtime/53c-document-loader-runtime.js'), 'utf8');
    const start = loader.indexOf('        const scheduleSilentVerifyAfterCacheFirstPaint =');
    const end = loader.indexOf('        let inlineLoadingWatchdogTimer', start);
    const scheduleEnd = dialog.indexOf('    function __tmScheduleListAutoLoadMoreHydration(', verifyEnd);
    assert.ok(start > 0 && end > start && scheduleEnd > verifyEnd);
    for (const superseded of [false, true]) {
        const pending = deferred(), work = [], saved = [];
        const h = harness({
            activeBoardPreview: null, isSwitchDocGroupLoad: true, skipRender: false, isTokenCurrent: () => true,
            __tmGetBackgroundRefreshGateMeta: () => ({ allowRun: true }),
            __tmSyncRemoteDocGroupSettingsIfNeeded: async () => {},
            __tmProbeCurrentGroupTaskFreshness: () => { h.calls.probe++; return pending.promise; },
            __tmTaskSnapshotService: { schedulePersist: opts => saved.push(opts) },
            setTimeout: fn => work.push(fn), __tmScheduleIdleTask: fn => work.push(fn),
        });
        vm.runInContext(dialog.slice(verifyEnd, scheduleEnd) + '\n' + loader.slice(start, end)
            + '\nthis.schedule = scheduleSilentVerifyAfterCacheFirstPaint;', h.context);
        assert.equal(h.context.schedule('task-index-cache'), true);
        assert.equal(h.calls.probe, 0);
        work.shift()();
        const verify = work.shift()();
        await tick();
        assert.equal(h.calls.probe, 1);
        if (superseded) h.context.SettingsStore.data.currentGroupId = 'other';
        pending.resolve(superseded ? { status: 'changed', changedDocIds: [id(1)] } : { status: 'unchanged' });
        await verify;
        assert.equal(h.calls.batches.length, 0);
        assert.equal(saved.length, superseded ? 0 : 1);
        if (!superseded) {
            assert.equal(saved[0].source, 'switch-doc-group:task-index-verify');
        }
    }
});

test('a definite session miss overlaps snapshot and count reads; neither can bypass coverage or scope guards', async () => {
    const loader = fs.readFileSync(path.join(root, 'task-runtime/53c-document-loader-runtime.js'), 'utf8');
    const counts = loader.slice(loader.indexOf('        const restoreEmptyTabs ='), loader.indexOf('        let snapshotFirstRenderCommitted ='));
    const paths = loader.slice(loader.indexOf('        const cacheRead = globalThis.__tmTaskStore'), loader.indexOf('        const canUseTaskIndex ='));
    for (const scenario of ['cold', 'partial', 'group', 'documents', 'superseded']) {
        const ids = [id(1), id(2)], result = deferred(), events = [];
        const map = new Map([[ids[0], 4], [ids[1], 0]]);
        let current = true;
        const context = vm.createContext({
            Map, Date, allDocIds: ids, sourceLabel: 'openManager', currentGroupId: 'all', bulkCustomFieldPlan: { bulkFieldIds: [] },
            getCurrentViewMode: () => 'kanban', isTokenCurrent: () => current,
            skipRender: false, forceFreshTasks: false, forceFullLoadBudget: false, preferFastFirstPaint: true,
            skipSessionRestoreFirstPaint: false, skipDocSessionRestoreFirstPaint: false, stableSwitchNeedsCompleteLoad: false,
            boardSnapshotFirstPaint: false, skipSnapshotFirstPaint: false, snapshotFirstPaintCachedOnly: false, __tmBuildDocUpdatedFingerprintMap: () => new Map(),
            __tmGroupSessionTaskCache: new Map([[scenario === 'group' ? 'all' : 'other', {}]]),
            __tmBuildGroupSessionTaskCacheKey: options => options.groupId,
            __tmDocSessionTaskCache: new Map((scenario === 'documents' ? ids : scenario === 'partial' ? ids.slice(0, 1) : []).map(key => [key, {}])),
            API: { getTaskCountsByDocuments: () => { events.push('count'); return result.promise; } },
            __tmRestoreGroupSessionTaskState: options => {
                if (scenario === 'group' && options.taskCountMap === map) { events.push('group'); return {}; }
            },
            __tmRestoreDocSessionTaskState: options => {
                if (scenario === 'documents' && options.taskCountMap === map) { events.push('documents'); return {}; }
            },
            keepInScope: [ids[1]], __tmFindKnownDocById: (_, id) => id === ids[1] ? { name: 'Empty' } : null,
            state: { flatTasks: {}, taskTree: [{id:ids[0]}] }, prepareSwitchGroupFirstPaintWindow: () => {}, deferProjection: true,
            getActiveModal: () => ({}), showInlineLoading: false, renderLoadedState: () => events.push('paint'),
            scheduleDeferredPostLoadWork: () => {}, scheduleSilentVerifyAfterCacheFirstPaint: () => true,
            __tmTaskSnapshotService: {
                refreshCache: async () => { events.push('refresh'); }, load: async () => { events.push('read'); return {}; },
                restore: (_, options) => { events.push(options.taskCountMap === map ? 'checked' : 'unchecked'); return null; },
            },
        });
        const loading = vm.runInContext(`(async () => { ${counts}\n${paths} })()`, context);
        await tick();
        const session = scenario === 'group' || scenario === 'documents';
        assert.deepEqual(events, session ? ['count'] : ['count', 'refresh', 'read'], scenario);
        current = scenario !== 'superseded';
        result.resolve({ map, queryTime: 421 });
        await loading;
        if (session) assert.equal(context.state.taskTree.find(doc => doc.id === ids[1])?.name, 'Empty');
        assert.deepEqual(events, session ? ['count', scenario, 'paint'] : ['count', 'refresh', 'read', ...(current ? ['checked'] : [])]);
    }
});

test('checklist, kanban and combination boards await index reload before verification and cancel stale waiters', async () => {
    const loader = fs.readFileSync(path.join(root, 'task-runtime/53c-document-loader-runtime.js'), 'utf8');
    const schedule = loader.slice(loader.indexOf('        const scheduleSilentVerifyAfterCacheFirstPaint ='), loader.indexOf('        let inlineLoadingWatchdogTimer'));
    const reloadStart = loader.indexOf('        const schedulePartialIndexReloads =');
    const reload = loader.slice(reloadStart, loader.indexOf('\n        };', reloadStart) + '\n        };'.length);
    for (const mode of ['kanban', 'checklist', 'comboBoard']) for (const superseded of [false, true]) {
        let current = true;
        const pending = deferred(), work = [], events = [], batches = [];
        const h = harness({
            isSwitchDocGroupLoad: false, customBoardMode: mode === 'comboBoard', stabilizeSwitchGroupView: false,
            isTokenCurrent: () => current, sourceLabel: 'custom-board-change',
            __tmRefreshAffectedDocsIncrementally: async ({ docIds }) => {
                batches.push([...docIds]); events.push('reload'); await pending.promise; events.push('done');
            },
            __tmShouldDeferMainViewRefreshForActiveScroll: () => false, __tmGetVisibleTaskFingerprint: () => 'same',
            __tmProbeCurrentGroupTaskFreshness: async () => { events.push('probe'); return { status: 'unchanged' }; },
            setTimeout: (fn, delay) => delay === 60 ? fn() : work.push(fn), __tmScheduleIdleTask: fn => work.push(fn),
        });
        h.context.state.viewMode = mode;
        h.context.__tmRememberGroupRepairCandidate = () => { events.push('session'); return true; };
        vm.runInContext(dialog.slice(dialog.indexOf('    function __tmScheduleSilentCacheVerifyAfterFirstPaint('), probeStart)
            + schedule + reload + '\nthis.start = meta => scheduleSilentVerifyAfterCacheFirstPaint("task-index-cache", { indexReload: schedulePartialIndexReloads(meta) });', h.context);
        assert.equal(h.context.start({ partial: true, reloadDocIds: [id(1)], softReloadDocIds: [id(1), id(2)] }), true);
        const loading = work.shift()();
        work.shift()();
        const verifying = work.shift()();
        await tick();
        assert.deepEqual(events, ['reload']);
        assert.deepEqual(batches, [[id(1), id(2)]]);
        current = !superseded;
        pending.resolve();
        await Promise.all([loading, verifying]);
        assert.deepEqual(events, superseded ? ['reload', 'done'] : ['reload', 'done', 'probe', ...(mode === 'comboBoard' ? [] : ['session'])]);
        assert.equal(h.context.state.__tmCacheFirstPaintNeedsVerify, superseded);
    }
});

test('silent verification can fill a missing index checkpoint only for the original complete scope', async () => {
    for (const scenario of ['unchanged', 'incomplete', 'superseded', 'new-scope', 'other-tab', 'no-request']) {
        const work = [], saved = [];
        const { context: c } = harness({
            __tmShouldDeferMainViewRefreshForActiveScroll: () => false, __tmGetVisibleTaskFingerprint: () => 'same',
            __tmTaskSnapshotService: { schedulePersist: opts => saved.push(opts) },
            setTimeout: fn => work.push(fn), __tmScheduleIdleTask: fn => work.push(fn),
        });
        vm.runInContext(dialog.slice(dialog.indexOf('    function __tmScheduleSilentCacheVerifyAfterFirstPaint('), probeStart), c);
        c.state.activeDocId = 'all';
        const docIds = c.state.__tmLoadedDocIdsForTasks;
        c.__tmVerifyCachedTaskScope = async () => {
            if (scenario === 'superseded') c.state.openToken++;
            if (scenario === 'new-scope') c.state.__tmLoadedDocIdsForTasks = [...docIds];
            if (scenario === 'other-tab') c.state.activeDocId = docIds[0];
            return { complete: scenario !== 'incomplete', changed: false };
        };
        c.__tmScheduleSilentCacheVerifyAfterFirstPaint({ source: 'shortcut:task-index-cache',
            indexCheckpoint: scenario === 'no-request' ? null : { docIds, activeDocId: 'all' } });
        work.shift()();
        await work.shift()();
        assert.equal(saved.length, scenario === 'unchanged' ? 1 : 0, scenario);
        if (saved.length) {
            assert.equal(saved[0].onlyIfMissing, true);
            assert.equal(saved[0].docIds, docIds);
        }
    }
});

test('returning to a cached board skips only confirmed empty documents, preserving edits, deletions and unknowns', async () => {
    const board = fs.readFileSync(path.join(root, '35-custom-board-runtime.js'), 'utf8');
    const start = board.indexOf('    async function __tmGetEmptyBoardRefreshDocs(');
    const end = board.indexOf('    async function __tmReloadCustomBoardTasks(', start);
    const ids = Array.from({ length: 189 }, (_, i) => id(i));
    for (const scenario of ['normal', 'switched', 'edited', 'late-edit', 'scope-replaced', 'error', 'flush-failed']) {
        const batches = [], work = [], pending = deferred();
        const cached = { docFingerprints: Object.fromEntries(ids.map((key, i) => [key, i < 14 ? 'nonempty' : 'empty'])) };
        let current = true, valid = true, queryCount = 0, fullLoads = 0;
        const context = vm.createContext({
            Map, Set, Date, state: { __tmLoadedDocIdsForTasks: [], taskTree: [{ id: id(15) }], flatTasks: { task: { root_id: id(16) } } },
            __tmCustomBoardProjectionCache: new Map([['a', cached]]), __tmCustomBoardProjectionRefreshTimer: 0,
            __tmCaptureCustomBoardRefresh: () => () => current,
            loadSelectedDocuments: async () => { fullLoads++; return true; },
            __tmGetCachedCustomBoardSourceDocIds: () => ids,
            __tmGetChangedCachedCustomBoardDocIds: () => [id(14)], __tmGetMissingCachedCustomBoardTaskDocIds: () => ids,
            __tmBuildTaskProjectionDataSignature: () => 'empty', __tmFlushSqlTransactionsSafe: async () => scenario !== 'flush-failed',
            __tmTaskStore: { captureRead: () => ({ valid }), isReadCurrent: token => token.valid === valid },
            __tmMergeLocalTaskPatchIntoTaskTree() {}, __tmBuildFlatTasksFromTaskSnapshotTree: () => ({}),
            __tmReplaceFlatTasksThroughTaskStore() {}, __tmInvalidateFilteredTaskDerivedStateCache() {},
            __tmSchedulePersistTaskIndex() {}, recalcStats() {},
            API: { getTaskCountsByDocuments: () => { queryCount++; return pending.promise; } },
            __tmRefreshAffectedDocsIncrementally: async ({ docIds, snapshotTree }) => {
                batches.push([...docIds]); return { taskTree: snapshotTree };
            },
            __tmBuildCustomBoardProjection: () => {}, render: () => {},
            setTimeout: (fn, delay) => delay ? work.push(fn) : fn(),
        });
        vm.runInContext(board.slice(start, end) + '\n__tmScheduleCustomBoardProjectionRefresh("a");', context);
        const loading = work.shift()();
        await tick();
        assert.equal(queryCount, scenario === 'flush-failed' ? 0 : 1);
        current = scenario !== 'switched'; valid = scenario !== 'edited';
        const map = new Map(ids.map(key => [key, 0]));
        map.set(id(17), 1); map.delete(id(18));
        if (scenario === 'scope-replaced') context.state.__tmLoadedDocIdsForTasks = [id(0)];
        if (scenario === 'late-edit') {
            // Change the revision between the count helper's last check and the caller's await continuation.
            map.get = key => {
                if (key === ids.at(-1)) queueMicrotask(() => { valid = false; });
                return Map.prototype.get.call(map, key);
            };
        }
        pending.resolve({ map, readFailure: scenario === 'error' });
        await loading;
        assert.equal(fullLoads, scenario === 'scope-replaced' ? 1 : 0, scenario);
        if (!current || scenario === 'scope-replaced') { assert.equal(batches.length, 0); continue; }
        const kept = scenario === 'normal' ? ids.slice(0, 19) : ids;
        assert.deepEqual(batches.flat().sort(), kept, scenario);
        assert.ok(batches.every(batch => batch.length <= 12));
    }
});

test('cached board replaces the entire scope once, never publishing a failed, edited or superseded batch', async () => {
    const board = fs.readFileSync(path.join(root, '35-custom-board-runtime.js'), 'utf8');
    const stores = fs.readFileSync(path.join(root, '10-stores-rules-and-cache.js'), 'utf8');
    const extract = (source, name) => {
        const start = source.search(new RegExp(`    (?:async )?function ${name}\\(`));
        assert.ok(start >= 0, name);
        return source.slice(start, source.indexOf('\n    }', start) + 6);
    };
    const target = Array.from({ length: 189 }, (_, i) => id(i));
    const before = Array.from({ length: 61 }, (_, i) => id(i + 300));
    const doc = key => ({ id: key, tasks: [{ id: 'task-' + key, root_id: key, children: [] }] });
    for (const scenario of ['success', 'later-batch-failure', 'switched', 'quickbar', 'unexpected', 'pending', 'shrink']) {
        const oldTree = [doc(before[0]), doc(before[1])];
        const state = { taskTree: oldTree, __tmLoadedDocIdsForTasks: before, flatTasks: {} };
        let current = true, revision = 0;
        const batches = [], snapshots = [], indices = [], receipts = [];
        const ctx = vm.createContext({
            state, Set, Map, setTimeout: fn => fn(),
            __tmTaskStore: {
                captureRead: () => ({ revision }), isReadCurrent: t => t.revision === revision,
                listPendingStructural: () => scenario === 'pending' ? [{}] : [],
                replaceFlat(flat, opts) { receipts.push(opts.authoritative); state.flatTasks = flat; },
            },
            __tmTaskSnapshotService: { schedulePersist: opts => snapshots.push(opts.docIds) },
            __tmSchedulePersistTaskIndex: opts => indices.push(opts.docIds),
            __tmInvalidateFilteredTaskDerivedStateCache() {}, __tmMergeLocalTaskPatchIntoTaskTree() {}, recalcStats() {},
            __tmRefreshAffectedDocsIncrementally: async opts => {
                assert.equal(opts.persistCaches, false);
                assert.equal(opts.forceDocRefresh, true);
                assert.equal(state.taskTree, oldTree);
                assert.equal(state.__tmLoadedDocIdsForTasks, before);
                batches.push(opts.docIds.length);
                if (batches.length === 2) {
                    if (scenario === 'later-batch-failure') return false;
                    if (scenario === 'switched') current = false;
                    if (scenario === 'quickbar') revision++;
                    if (scenario === 'unexpected') return { taskTree: oldTree };
                }
                return { taskTree: opts.snapshotTree.concat(opts.docIds.map(doc)) };
            },
        });
        vm.runInContext(extract(stores, '__tmBuildFlatTasksFromTaskSnapshotTree')
            + extract(stores, '__tmReplaceFlatTasksThroughTaskStore')
            + extract(board, '__tmCustomBoardScopeIsLoaded')
            + extract(board, '__tmRefreshCustomBoardDocuments'), ctx);
        const shrink = scenario === 'shrink';
        const docIds = shrink ? before.slice(0, 1) : target;
        const refreshDocIds = shrink ? [] : target.slice(0, 14);
        const result = await ctx.__tmRefreshCustomBoardDocuments({ docIds, refreshDocIds, isCurrent: () => current });
        assert.deepEqual(batches, shrink || scenario === 'pending' ? [] : [12, 2]);
        if (shrink || scenario === 'success') {
            assert.equal(result, true);
            assert.deepEqual(receipts, [true]);
            assert.deepEqual([...state.__tmLoadedDocIdsForTasks], docIds);
            assert.deepEqual(Array.from(state.taskTree, d => d.id), shrink ? docIds : refreshDocIds);
            assert.deepEqual(Object.values(state.flatTasks).map(task => task.root_id), shrink ? docIds : refreshDocIds);
            assert.deepEqual(snapshots, [docIds]);
            assert.deepEqual(indices, shrink ? [] : [refreshDocIds]);
        } else {
            assert.equal(result, false);
            assert.equal(state.taskTree, oldTree);
            assert.equal(state.__tmLoadedDocIdsForTasks, before);
            assert.equal(receipts.length + snapshots.length + indices.length, 0);
        }
    }
});

test('switching group while metadata is pending prevents stale task reads', async () => {
    const pending = deferred();
    const h = harness({ __tmProbeCurrentGroupTaskFreshness: () => pending.promise });
    const result = h.verify();
    await tick();
    h.context.SettingsStore.data.currentGroupId = 'other';
    pending.resolve({ status: 'changed', changedDocIds: [id(1)] });
    assert.equal((await result).complete, false);
    assert.equal(h.calls.batches.length + h.calls.full, 0);
});

test('a new scope on the same open tab gets a separate verification and rejects late metadata', async () => {
    const pending = deferred();
    const h = harness({ __tmProbeCurrentGroupTaskFreshness: () => pending.promise });
    const first = h.verify();
    await tick();
    h.context.state.__tmLoadedDocIdsForTasks = [id(8)];
    const second = h.verify({ freshness: { status: 'unchanged' } });
    pending.resolve({ status: 'changed', changedDocIds: [id(9)] });
    assert.equal((await first).complete, false);
    assert.equal((await second).complete, true);
    assert.equal(h.calls.batches.length, 0);
});

test('closing the view during a batch stops dispatch and stale cache persistence', async () => {
    const h = harness();
    h.context.__tmRefreshAffectedDocsIncrementally = async (options) => {
        h.calls.batches.push(options);
        h.context.state.openToken++;
        return true;
    };
    const result = await h.verify({ freshness: { status: 'changed', changedDocIds: Array.from({ length: 25 }, (_, i) => id(i)) } });
    assert.equal(result.complete, false);
    assert.equal(h.calls.batches.length, 1);
    assert.equal(h.calls.projection + h.calls.index.length + h.calls.snapshot.length, 0);
});

test('a regular-view switch reports a retryable abort without publishing or escalating', async () => {
    for (const committed of [false, true]) {
        const h = harness();
        h.context.state.viewMode = 'checklist';
        h.context.__tmRefreshAffectedDocsIncrementally = async (options) => {
            h.calls.batches.push(options);
            await tick();
            h.context.state.viewMode = 'kanban';
            return committed;
        };
        const result = await h.verify({
            source: 'board-snapshot-refresh',
            freshness: { status: 'changed', changedDocIds: [id(1)], docFreshnessMap: new Map() },
        });
        assert.equal(result.complete, false);
        assert.equal(result.reason, 'view-changed');
        assert.equal(result.changed === true, committed, 'a committed repair must request a repaint after retry');
        if (committed) assert.deepEqual(Array.from(result.changedDocIds), [id(1)]);
        assert.equal(h.calls.batches.length, 1);
        assert.equal(h.calls.projection + h.calls.full + h.calls.index.length + h.calls.snapshot.length, 0);
    }
});

test('preview verification retries in the new view and repaints a committed repair', async () => {
    const context = vm.createContext({ setTimeout, Promise });
    vm.runInContext(loader.slice(previewRetryStart, previewRetryEnd), context);
    const seen = [], probes = [];
    let reads = 0, canContinue = true;
    const result = await context.__tmVerifyPreviewScopeWithViewRetry({
        freshness: { status: 'changed', changedDocIds: [id(1)] }, readToken: 'read-1',
        verify: async ({ freshness, readToken }) => {
            seen.push([freshness.status, readToken]);
            if (seen.length === 1) return { complete: false, reason: 'view-changed', changed: true };
            return { complete: true, changed: false, incremental: true };
        },
        probe: async () => { probes.push(true); return { status: 'unchanged' }; },
        captureRead: () => `read-${++reads + 1}`,
        canContinue: () => canContinue,
    });
    assert.deepEqual(seen, [['changed', 'read-1'], ['unchanged', 'read-2']]);
    assert.deepEqual(probes, [true]);
    assert.equal(result.attempts, 2);
    assert.equal(result.verified.complete, true);
    assert.equal(result.verified.changed, true, 'a row already committed before the switch still needs a diff/repaint');
    assert.equal(result.verified.incremental, true);

    let retryCalls = 0;
    const failed = await context.__tmVerifyPreviewScopeWithViewRetry({
        verify: async () => { retryCalls += 1; return { complete: false, reason: 'read-token-stale' }; },
        probe: async () => { throw new Error('a non-view failure must not probe again'); },
        canContinue: () => true,
    });
    assert.equal(failed.attempts, 1);
    assert.equal(failed.verified.complete, false);
    assert.equal(retryCalls, 1);

    let canContinueChecks = 0;
    const cancelled = await context.__tmVerifyPreviewScopeWithViewRetry({
        verify: async () => ({ complete: false, reason: 'view-changed' }),
        canContinue: () => ++canContinueChecks === 1,
        probe: async () => { throw new Error('a cancelled retry must not probe again'); },
    });
    assert.equal(cancelled.cancelled, true);
    assert.equal(cancelled.attempts, 1);
});

test('a failed metadata transport keeps the snapshot without amplifying reads', async () => {
    const h = harness();
    const result = await h.verify({ freshness: { status: 'unknown', readFailure: true } });
    assert.equal(result.complete, false);
    assert.equal(h.calls.full + h.calls.batches.length, 0);
    assert.equal(h.context.state.__tmDocGroupFreshnessFallbackAtByGroup, undefined);
});

test('unsupported metadata gets one compatibility fallback per group per minute', async () => {
    let now = 100000;
    const h = harness({ Date: { now: () => now } });
    assert.equal((await h.verify({ freshness: { status: 'unknown' } })).complete, true);
    assert.equal((await h.verify({ freshness: { status: 'unknown' } })).complete, false);
    assert.equal(h.calls.full, 1);
    now += 60001;
    assert.equal((await h.verify({ freshness: { status: 'unknown' } })).complete, true);
    assert.equal(h.calls.full, 2);
});

test('a failed later batch preserves successful updates without clearing verification or launching a full load', async () => {
    const h = harness();
    h.context.__tmRefreshAffectedDocsIncrementally = async (options) => {
        h.calls.batches.push(options);
        return h.calls.batches.length === 1;
    };
    const result = await h.verify({ freshness: { status: 'changed', changedDocIds: Array.from({ length: 25 }, (_, i) => id(i)) } });
    assert.equal(result.complete, false);
    assert.equal(result.changed, true);
    assert.equal(h.calls.full, 0);
    assert.equal(h.calls.projection, 1);
    assert.equal(h.calls.snapshot[0].changedDocIds.length, 12);
});

test('metadata probe compares count and update stamps, deduplicates shared children and terminates cycles', async () => {
    const h = harness();
    const task = { id: id(10), updated: '20260925182000', hash: 'abc1234', block_sort: 1, children: [] };
    task.children.push(task);
    const emptyId = id(2), docId = id(1);
    const doc = { id: docId, updated: '20260925182100', tasks: [task, task] };
    h.context.state.__tmLoadedDocIdsForTasks = [docId, emptyId];
    h.context.state.taskTree = [doc];
    h.context.state.allDocuments = [doc, { id: emptyId, updated: '20260925182100' }];
    const map = new Map([
        [docId, { exists: true, docUpdated: doc.updated, taskCount: 1, taskUpdated: task.updated, taskFingerprint: `${task.id}:abc1234:1` }],
        [emptyId, { exists: true, docUpdated: doc.updated, taskCount: 0, taskUpdated: '' }],
    ]);
    h.context.API = { getTaskFreshnessByDocuments: async () => ({ map }) };
    vm.runInContext(dialog.slice(probeStart, verifyStart), h.context);
    assert.equal((await h.context.__tmProbeCurrentGroupTaskFreshness()).status, 'unchanged');
    map.get(docId).taskCount = 2;
    const result = await h.context.__tmProbeCurrentGroupTaskFreshness();
    assert.deepEqual(Array.from(result.changedDocIds), [docId]);
    assert.equal(result.docFreshnessMap, map);
    map.get(docId).taskCount = 1;
    map.get(docId).taskFingerprint = `${task.id}:def5678:1`;
    assert.equal((await h.context.__tmProbeCurrentGroupTaskFreshness()).status, 'changed', 'hash-only changes must refresh even when all timestamps and counts match');
    map.get(docId).taskFingerprint = `${task.id}:abc1234:2`;
    assert.equal((await h.context.__tmProbeCurrentGroupTaskFreshness()).status, 'changed', 'sort-only changes must refresh too');
});

test('a fast freshness scan avoids timer delays and a busy scan yields without dropping changes', async () => {
    const docId = id(0);
    const tasks = Array.from({ length: 3072 }, (_, i) => ({ id: id(i + 1), hash: 'a' }));
    const map = new Map([[docId, { exists: true, taskCount: tasks.length,
        taskFingerprint: tasks.map(task => task.id + ':a:0').join(',') }]]);
    let now = 0, pauses = 0;
    const h = harness({ performance: { now: () => now },
        setTimeout: fn => { pauses++; now += 15; fn(); },
        API: { getTaskFreshnessByDocuments: async () => ({ map }) } });
    vm.runInContext(dialog.slice(probeStart, verifyStart), h.context);
    const scan = () => h.context.__tmProbeCurrentGroupTaskFreshness({ docIds: [docId], taskTree: [{ id: docId, tasks }] });
    const fast = await scan();
    assert.equal(fast.status, 'unchanged');
    assert.equal(pauses, 0);
    Object.defineProperty(tasks[3000], 'hash', { get() { now += 8; return 'b'; } });
    const busy = await scan();
    assert.equal(busy.status, 'changed');
    assert.equal(pauses, 1);
});

function metadataApi(call) {
    const start = apiSource.indexOf('        async getTaskFreshnessByDocuments(');
    const end = apiSource.indexOf('\n        },', start) + 11;
    const context = vm.createContext({ Map, Set, Date, setTimeout, SettingsStore: { data: {} } });
    vm.runInContext(`globalThis.API = { ${apiSource.slice(start, end)} };`, context);
    context.API.call = call;
    return context.API;
}

test('697 documents use four compact aggregate queries rather than individual task reads', async () => {
    const statements = [];
    const api = metadataApi(async (url, payload) => {
        assert.equal(url, '/api/query/sql');
        statements.push(payload.stmt);
        assert.match(payload.stmt, /COUNT\(DISTINCT t.id\)/);
        assert.match(payload.stmt, /GROUP_CONCAT\(t.id[\s\S]*t.hash[\s\S]*t.sort/);
        return { code: 0, data: [] };
    });
    const result = await api.getTaskFreshnessByDocuments(Array.from({ length: 697 }, (_, i) => id(i)));
    assert.equal(statements.length, 4);
    assert.equal(result.map.size, 697);
    assert.equal(result.unavailable, false);
});

test('only an explicit, complete count can certify an empty or populated document', async () => {
    const row = { doc_id: id(0), doc_updated: '20261212120000', task_count: '0', task_fingerprint: '' };
    const read = (data, extra = {}) => metadataApi(async () => ({ code: 0, data, ...extra }))
        .getTaskFreshnessByDocuments([row.doc_id]);
    const empty = await read([row]);
    assert.equal(empty.unavailable, false);
    assert.equal(empty.map.get(row.doc_id).taskCount, 0);
    const valid = { ...row, task_count: 2, task_fingerprint: `${id(2)}:b:1,${id(1)}:a:0` };
    assert.equal((await read([valid])).map.get(row.doc_id).taskFingerprint, `${id(1)}:a:0,${id(2)}:b:1`);
    for (const task_count of [null, undefined, '', -1, 1.5, 'NaN', 1]) {
        assert.equal((await read([{ ...row, task_count }])).unavailable, true);
    }
    assert.equal((await read([valid, valid])).unavailable, true);
    for (const flags of [{ readFailure: true }, { truncated: true }, { queryLimit: { truncated: true } }]) {
        assert.equal((await read([row], flags)).readFailure, true);
    }
});

test('metadata transport failure stops the remaining chunks immediately', async () => {
    let calls = 0;
    const api = metadataApi(async () => { calls++; return { code: -1, readFailure: true }; });
    const result = await api.getTaskFreshnessByDocuments(Array.from({ length: 697 }, (_, i) => id(i)));
    assert.equal(calls, 1);
    assert.equal(result.readFailure, true);
    assert.equal(result.unavailable, true);
});

test('a thrown transport error also stops metadata chunks without a compatibility retry', async () => {
    let calls = 0;
    const api = metadataApi(async () => { calls++; throw new TypeError('Failed to fetch'); });
    const result = await api.getTaskFreshnessByDocuments(Array.from({ length: 697 }, (_, i) => id(i)));
    assert.equal(calls, 1);
    assert.equal(result.readFailure, true);
});

test('task index round-trip retains title formatting and the update stamp needed to reuse unchanged snapshots', () => {
    const source = fs.readFileSync(path.join(root, '10-stores-rules-and-cache.js'), 'utf8');
    const names = ['__tmEstimateJsonByteSize', '__tmCloneTaskSnapshotValue', '__tmCompactTaskIndexValue',
        '__tmBuildTaskIndexBlockEntry', '__tmRestoreTaskIndexBlockEntry'];
    const functions = names.map((name) => {
        const start = source.indexOf(`    function ${name}(`);
        const end = source.indexOf('\n    }', start) + 6;
        assert.ok(start >= 0 && end > start);
        return source.slice(start, end);
    });
    const context = vm.createContext({ Map, Set,
        SettingsStore: { data: {} },
        __TM_TASK_ATTACHMENT_META_ATTR: 'custom-attachment-meta',
        __tmIsLikelyBlockId: (value) => /^\d{14}-[a-z0-9]{7}$/.test(value),
        __tmCompactTaskIndexText: (value) => String(value || ''),
        __tmGetTaskAttachmentMetaMap: () => new Map(), __tmGetTaskAttachmentPaths: () => [],
        __tmHasTaskAttachmentAttrSnapshot: () => false, __tmNormalizeTomatoCountValue: (value) => value,
        __tmGetTaskBackgroundColor: (task) => String(task?.taskBackgroundColor || task?.task_background_color || ''),
        __tmNormalizeTaskBackgroundColor: (value) => ['pink', 'amber', 'teal', 'blue', 'purple'].includes(String(value || '')) ? String(value) : '',
        __tmNormalizeTaskAttachmentMetaMap: () => new Map(), __tmSerializeTaskAttachmentMeta: () => '',
    });
    const helpersStart = apiSource.indexOf('    function __tmGetTaskListItemMarkerPrefixMatch(');
    const helpersEnd = apiSource.indexOf('    function __tmNormalizeTaskListItemMarkdownMarker(', helpersStart);
    vm.runInContext(apiSource.slice(helpersStart, helpersEnd) + functions.join('\n'), context);
    const title = '323232[链接111](baidu.com1111 "666")';
    const task = { id: id(10), root_id: id(1), updated: '20260925182000', hash: 'abc1234', content: '323232链接111', markdown: `- [ ] ${title}\n  - [ ] child task`, taskBackgroundColor: 'teal' };
    const entry = context.__tmBuildTaskIndexBlockEntry(task, { id: id(1) });
    const stored = JSON.parse(JSON.stringify(entry));
    const restored = context.__tmRestoreTaskIndexBlockEntry(stored, { id: id(1) });
    assert.equal(restored.updated, task.updated);
    assert.equal(restored.hash, task.hash);
    assert.equal(restored.id, task.id);
    assert.equal(restored.content, task.content);
    assert.equal(entry.taskBackgroundColor, 'teal');
    assert.equal(restored.taskBackgroundColor, 'teal', 'task colors must survive the fast task-index round trip used when switching views');
    const values = { stage: 'working', tags: ['one', 'two'], notes: 'custom note' };
    const indexed = context.__tmBuildTaskIndexBlockEntry({ ...task, customFieldValues: values,
        __customFieldRawValues: { stage: 'stale' }, __tmLoadedAllCustomFields: true, __tmLoadedCustomFieldIds: ['stage'] });
    const fromIndex = context.__tmRestoreTaskIndexBlockEntry(JSON.parse(JSON.stringify(indexed)), { id: id(1) });
    assert.deepEqual(JSON.parse(JSON.stringify(fromIndex.customFieldValues)), values, 'first paint retains custom values for cards and rules');
    assert.equal(fromIndex.__tmLoadedCustomFieldIds, undefined, 'a cached hint must still be verified');
    assert.equal(fromIndex.__tmLoadedAllCustomFields, undefined);
    assert.equal(indexed.__customFieldRawValues, undefined);
    fromIndex.customFieldValues.tags.pop();
    assert.equal(indexed.customFieldValues.tags.length, 2);
    assert.notEqual(indexed.customFieldValues.tags, values.tags);
    const cleared = context.__tmBuildTaskIndexBlockEntry({ ...task, customFieldValues: {}, __customFieldRawValues: values });
    assert.equal(cleared.customFieldValues, undefined, 'clears must not pull a stale raw value back into the index');
    assert.deepEqual(Object.keys(restored.customFieldValues), [], 'older entries without custom fields remain usable');
    assert.equal(restored.markdown, `- [ ] ${title}`, 'cached list titles retain their link target and tooltip without duplicating descendants');
    for (const sourceTitle of [
        `前 ((20260101000000-abcdefg "静态引用")) 后`,
        `前 ((20260101000000-abcdefg '动态引用')) 后`,
        '<span data-type="a strong" data-href="https://example.invalid" data-title="提示">链接</span>',
    ]) {
        const entry = context.__tmBuildTaskIndexBlockEntry({ ...task, markdown: `- [ ] ${sourceTitle}` }, { id: id(1) });
        const next = context.__tmRestoreTaskIndexBlockEntry(JSON.parse(JSON.stringify(entry)), { id: id(1) });
        assert.equal(next.markdown, `- [ ] ${sourceTitle}`);
    }
});
