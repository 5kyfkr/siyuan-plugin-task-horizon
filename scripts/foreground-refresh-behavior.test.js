'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
const services = fs.readFileSync(path.join(root, 'src/task-horizon/main/20-api-and-runtime-services.js'), 'utf8');
const stores = fs.readFileSync(path.join(root, 'src/task-horizon/main/10-stores-rules-and-cache.js'), 'utf8');

function segment(source, start, end) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, `missing segment: ${start}`);
    return source.slice(from, to);
}

function pluginHarness() {
    const handlers = new Map();
    const reloads = [];
    const context = vm.createContext({
        console: { warn: () => {} },
        document: { visibilityState: 'visible' },
        window: { dispatchEvent: () => {} },
        CustomEvent: class {},
        setTimeout, clearTimeout,
        SYNCED_DATA_RELOAD_DEBOUNCE_MS: 1,
        SIYUAN_SYNC_STATUS_EVENT: 'sync-status',
        hasTaskMainRuntime: () => true,
        __taskHorizonMountToken: 'test',
        __taskHorizonReloadSyncedData: async (options) => { reloads.push(options); return true; },
    });
    vm.runInContext(`class TestPlugin {
        ${segment(index, '    registerDocumentSyncReloadListener()', '    waitForMobileStartupPoll(')}
    }; this.plugin = new TestPlugin();`, context);
    const plugin = context.plugin;
    plugin.eventBus = {
        on: (name, handler) => handlers.set(name, handler),
        off: (name, handler) => { if (handlers.get(name) === handler) handlers.delete(name); },
    };
    plugin._taskMobileStartupAutoOpenEnabled = false;
    plugin.registerDocumentSyncReloadListener();
    plugin.registerSiyuanSyncStatusListeners();
    const emit = (name, detail) => handlers.get(name)?.({ detail });
    const settled = async () => {
        if (plugin._taskDataChangedScheduledPromise) await plugin._taskDataChangedScheduledPromise;
        if (plugin._taskDataChangedPromise) await plugin._taskDataChangedPromise;
    };
    return { context, plugin, handlers, reloads, emit, settled };
}

test('sync hooks do not run recurring transition reconciliation', () => {
    assert.doesNotMatch(index, /reconcileSyncedRecurringTransitions|taskHorizonReconcileRecurringTransitions|_recurringSyncFlight/);
});

test('foreground sync with no incoming changes never loads documents', async () => {
    const h = pluginHarness();
    h.emit('sync-start');
    h.emit('sync-end');
    await h.settled();
    assert.equal(h.reloads.length, 0);
});

test('sync retries only failed reminder deletions, without replaying task edits or reloading documents', async () => {
    const { createHarness, IDS } = require('./kernel-contract.test.js');
    const options = { failReminderMarker: true, setTimeout: () => 1 };
    const host = createHarness(options);
    await host.start();
    await host.startMaintenance();
    const taskID = IDS.firstTask;
    const attr = 'custom-tomato-reminder';
    host.blocks.get(taskID).box = 'box';
    host.attrs.set(taskID, { ...host.attrs.get(taskID), [attr]: JSON.stringify({ reminderGeneration: 'old' }) });
    const cleared = await host.call('taskHorizonConfigureTaskReminder', { action: 'apply', operation: 'clear', taskID });
    assert.equal(cleared.ok, true);
    const outbox = `reminder-deletion-outbox-v1/${taskID}--old.json`;
    const { at } = JSON.parse(host.storage.get(outbox));
    assert.ok(Number.isFinite(at));
    const storageKeys = [...host.storage.keys()];
    const replacement = JSON.stringify({ reminderGeneration: 'replacement' });
    host.attrs.set(taskID, { ...host.attrs.get(taskID), [attr]: replacement });
    const h = pluginHarness();
    const retries = [];
    const taskHorizonRetryReminderDeletions = (...args) => {
        const retry = host.call('taskHorizonRetryReminderDeletions', ...args);
        retries.push(retry);
        return retry;
    };
    h.plugin.kernel = { rpc: { call: { taskHorizonRetryReminderDeletions } } };
    const uploads = () => host.apiCalls.filter(c => c.pathname === '/api/file/putFile');
    const before = host.apiCalls.length;
    options.failReminderMarker = false;
    h.emit('sync-start');
    h.emit('sync-fail');
    assert.equal(retries.length, 0);
    h.emit('sync-end');
    h.emit('sync-end');
    await Promise.all(retries);
    assert.deepEqual(JSON.parse(host.storage.get(outbox)), {}, 'retry must finish without a restart');
    assert.equal(uploads().length, 2, 'one failure and one successful delivery');
    assert.ok(uploads()[1].body.path.endsWith(`/${taskID}--old.json`));
    assert.deepEqual(JSON.parse(uploads()[1].body.text), { deleted: true, at });
    assert.deepEqual([...host.storage.keys()], storageKeys);
    assert.deepEqual(host.apiCalls.slice(before).map(c => c.pathname), ['/api/file/putFile']);
    assert.equal(h.reloads.length, 0);

    const incoming = `reminder-deletion-outbox-v1/${taskID}--incoming.json`;
    const late = `reminder-deletion-outbox-v1/${taskID}--late.json`;
    host.storage.set(incoming, JSON.stringify({ at }));
    const firstSync = h.plugin.onDataChanged('sync');
    host.storage.set(late, JSON.stringify({ at })); // arrived after the first directory listing
    await Promise.all([firstSync, h.plugin.onDataChanged('sync')]);
    await Promise.all(retries);
    assert.deepEqual(JSON.parse(host.storage.get(incoming)), {}, 'newly synced outbox entries are retried too');
    assert.deepEqual(JSON.parse(host.storage.get(late)), {}, 'a sync during a retry must not strand a newer deletion');
    const keys = host.storage.keys.bind(host.storage);
    let scans = 0;
    host.storage.keys = () => { scans++; return keys(); };
    h.emit('sync-end');
    await Promise.all(retries);
    assert.equal(scans, 0, 'an idle sync must not rescan the cleared outbox');
    assert.equal(uploads().length, 4, 'successful deliveries must not be replayed');
    assert.equal(host.attrs.get(taskID)[attr], replacement, 'an obsolete deletion must not clear a new reminder');
    assert.equal(h.reloads.length, 1);
    assert.equal(h.reloads[0].suppressStorageWrites, true);
});

test('actual document sync reloads once with startup auto-open disabled', async () => {
    const h = pluginHarness();
    h.emit('sync-start');
    h.emit('ws-main', { cmd: 'syncMergeResult', data: { upsertRootIDs: ['doc1'], removeRootIDs: [] } });
    h.emit('ws-main', { cmd: 'syncMergeResult', data: { upsertRootIDs: [], removeRootIDs: ['doc2'] } });
    h.emit('sync-end');
    await h.settled();
    assert.equal(h.reloads.length, 1);
    assert.equal(h.reloads[0].reason, 'sync-merge-result');
    assert.equal(h.reloads[0].suppressStorageWrites, true);
});

test('empty or malformed sync notifications do not reload', async () => {
    const h = pluginHarness();
    for (const data of [undefined, {}, { upsertRootIDs: [], removeRootIDs: [] }, { upsertRootIDs: 'doc1' }]) {
        h.emit('ws-main', { cmd: 'syncMergeResult', data });
    }
    h.emit('ws-main', { cmd: 'unrelated', data: { upsertRootIDs: ['doc1'] } });
    await h.settled();
    assert.equal(h.reloads.length, 0);
});

test('plugin storage changes and overwrite still reload through the coordinator', async () => {
    const h = pluginHarness();
    await h.plugin.onDataChanged('overwrite');
    assert.equal(h.reloads.length, 1);
    assert.equal(h.reloads[0].suppressStorageWrites, true);
    await h.plugin.onDataChanged();
    assert.equal(h.reloads.length, 2);
});

test('document sync and status listeners are removed on unload', () => {
    const h = pluginHarness();
    h.plugin.unregisterDocumentSyncReloadListener();
    h.plugin.unregisterSiyuanSyncStatusListeners();
    assert.equal(h.handlers.size, 0);
});

test('cloud plugin-storage sync suppresses cache writeback, including coalesced legacy notifications', async () => {
    const h = pluginHarness();
    await h.plugin.onDataChanged('sync');
    assert.equal(h.reloads.length, 1);
    assert.equal(h.reloads[0].reason, 'sync');
    assert.equal(h.reloads[0].suppressStorageWrites, true);
    await Promise.all([h.plugin.onDataChanged('sync'), h.plugin.onDataChanged()]);
    assert.equal(h.reloads.length, 2);
    assert.equal(h.reloads[1].suppressStorageWrites, true);
    await h.plugin.onDataChanged();
    assert.equal(h.reloads[2].suppressStorageWrites, false, 'legacy notifications retain local-save behavior');
});

test('resume keeps unchanged or unavailable documents intact, then commits a real change once', async () => {
    let freshness = { status: 'unchanged', changed: false };
    let loads = 0;
    let commits = 0;
    const context = vm.createContext({
        state: { modal: {}, viewRefreshPending: null },
        SettingsStore: { data: { currentGroupId: 'all' } },
        document: { visibilityState: 'visible' },
        __tmCalendarTxRefreshPending: false,
        __tmIsPluginVisibleNow: () => true,
        __tmHasAutoRefreshPendingSync: () => false,
        __tmProbeCurrentGroupTaskFreshness: async () => freshness,
        __tmRefreshCore: async () => { loads++; return true; },
        __tmSyncRemoteCollapsedSessionStateIfNeeded: async () => false,
        __tmCommitVisibleResumeView: () => { commits++; return true; },
        __tmScheduleReminderTaskNameMarksRefresh: () => {},
    });
    vm.runInContext(segment(services, 'async function __tmRunVisibleResumeSync(', 'function __tmScheduleVisibleResumeSync('), context);
    for (const status of ['unchanged', 'unknown']) {
        freshness = { status, changed: false };
        await context.__tmRunVisibleResumeSync('visibilitychange');
        await context.__tmRunVisibleResumeSync('focus');
    }
    assert.equal(loads, 0);
    assert.equal(commits, 0);
    freshness = { status: 'changed', changed: true };
    await context.__tmRunVisibleResumeSync('visibilitychange');
    assert.equal(loads, 1);
    assert.equal(commits, 1);
});

function tomatoHarness(initialMinutes = 30) {
    const handlers = new Map();
    const loads = [];
    const views = [];
    const markers = [];
    const quickbars = [];
    const homepages = [];
    let minutes = initialMinutes;
    const context = vm.createContext({
        state: { modal: {}, homepageOpen: true, viewMode: 'kanban' },
        SettingsStore: { data: { tomatoActualCountBySpentEnabled: true } },
        document: { visibilityState: 'visible', body: { contains: () => true } },
        window: {},
        __dockTomato: { getDefaultTomatoTimeMinutes: () => minutes },
        __tmRuntimeEvents: { on: (target, name, handler) => handlers.set(name, handler) },
        __tmRestoreTomatoFocusAfterReload: () => {},
        __tmMarkDocTitleMarkersDirty: () => markers.push(true),
        __taskHorizonQuickbarRefreshInline: () => quickbars.push(true),
        __tmScheduleHomepageRefresh: () => homepages.push(true),
        loadSelectedDocuments: async (options) => loads.push(options),
        __tmScheduleViewRefresh: (detail) => views.push({
            ...detail, count: context.__tmGetTaskTomatoCount({ tomatoMinutes: 90 }),
        }),
    });
    vm.runInContext(
        segment(stores, 'function __tmNormalizeTomatoCountValue(', 'function __tmGetMeasureFontFromStyle(')
        + segment(services, 'let __tmTomatoAssociationListenerAdded', "const __TM_TOMATO_FOCUS_SESSION_KEY")
        + segment(services, 'function __tmListenTomatoAssociationCleared()', 'function __tmClearTomatoFocusRowClasses()')
        + '\n__tmListenTomatoAssociationCleared();', context,
    );
    const emit = (nextMinutes = minutes, source = 'load') => {
        minutes = nextMinutes;
        handlers.get('tomato:default-duration-changed')({ detail: { minutes, source } });
    };
    return { context, emit, loads, views, markers, quickbars, homepages };
}

test('Tomato settings reannounced on startup and foreground leave every task view intact', () => {
    const h = tomatoHarness(45);
    for (const viewMode of ['kanban', 'calendar', 'checklist', 'list', 'timeline']) {
        h.context.state.viewMode = viewMode;
        h.emit();
        h.context.document.visibilityState = 'hidden';
        h.emit();
        h.context.document.visibilityState = 'visible';
        h.emit();
    }
    assert.equal(h.loads.length, 0);
    assert.equal(h.views.length, 0);
    assert.equal(h.markers.length + h.quickbars.length + h.homepages.length, 0);
});

test('a real Tomato duration change updates derived counts once without reloading documents', () => {
    const h = tomatoHarness();
    assert.equal(h.context.__tmGetTaskTomatoCount({ tomatoMinutes: 90 }), '3');
    h.emit(45, 'settings');
    h.emit(45, 'load');
    assert.equal(h.loads.length, 0);
    assert.equal(h.views.length, 1);
    assert.equal(h.views[0].mode, 'current');
    assert.equal(h.views[0].withFilters, true);
    assert.equal(h.views[0].count, '2');
    assert.equal(h.markers.length, 1);
    assert.equal(h.quickbars.length, 1);
    assert.equal(h.homepages.length, 1);
});

test('disabled derived Tomato counts ignore settings changes without retaining a stale duration', () => {
    const h = tomatoHarness();
    h.context.SettingsStore.data.tomatoActualCountBySpentEnabled = false;
    h.emit(45);
    h.context.SettingsStore.data.tomatoActualCountBySpentEnabled = true;
    h.emit(45);
    assert.equal(h.loads.length + h.views.length + h.markers.length + h.quickbars.length + h.homepages.length, 0);
    h.emit(60);
    assert.equal(h.views.length, 1);
    assert.equal(h.views[0].count, '1.5');
});

test('unavailable Tomato duration uses the same fallback as task counts and reacts when available', () => {
    const h = tomatoHarness(undefined);
    delete h.context.__dockTomato;
    h.emit(30);
    h.context.__dockTomato = { getDefaultTomatoTimeMinutes: () => 25 };
    h.emit(25);
    h.emit(25);
    assert.equal(h.loads.length, 0);
    assert.equal(h.views.length, 1);
    assert.equal(h.views[0].count, '3.6');
});
