'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');

const source = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'task-horizon', 'main', '10-stores-rules-and-cache.js'),
    'utf8',
);

function sliceSource(startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    assert.ok(start >= 0 && end > start, `missing source range: ${startMarker}`);
    return source.slice(start, end);
}

function deferred() {
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
}

function createRuntime(options = {}) {
    const writes = [];
    const localWrites = [];
    const pendingHistoryKey = 'task-horizon:task-history-pending:v1:/workspace';
    const localStorage = new Map();
    if (options.localHistory) localStorage.set(pendingHistoryKey, JSON.stringify(options.localHistory));
    const disk = options.disk || { data: null };
    const fileUploadGate = options.fileUploadGate || null;
    let firstFileUploadStartedResolve;
    const firstFileUploadStarted = new Promise((resolve) => { firstFileUploadStartedResolve = resolve; });

    class FormDataStub {
        constructor() { this.values = new Map(); }
        append(key, value) { this.values.set(key, value); }
        get(key) { return this.values.get(key); }
    }
    class BlobStub {
        constructor(parts) { this.parts = parts; }
    }

    const context = vm.createContext({
        console,
        Date,
        Map,
        Set,
        Promise,
        setTimeout,
        clearTimeout,
        FormData: FormDataStub,
        Blob: BlobStub,
        META_FILE_PATH: '/meta.json',
        PLUGIN_STORAGE_DIR: '/plugin',
        __TM_TASK_HISTORY_META_KEY: 'taskHistory',
        __TM_TASK_HISTORY_LIMIT: 100,
        window: { siyuan: { config: { system: { workspaceDir: '/workspace' } } }, localStorage: {
            getItem: (key) => localStorage.get(key) ?? null,
            setItem: (key, value) => localStorage.set(key, value),
            removeItem: (key) => localStorage.delete(key),
        } },
        __TM_CUSTOM_TASK_ORDER_META_KEY: '__tmCustomTaskOrder',
        __TM_META_ORPHAN_CLEANUP_INTERVAL_MS: 10 * 60 * 1000,
        __TM_META_ORPHAN_CLEANUP_MIN_AGE_MS: 24 * 60 * 60 * 1000,
        __TM_META_ORPHAN_CLEANUP_MAX_IDS: 1000,
        __TM_META_ORPHAN_CLEANUP_BATCH_SIZE: options.orphanBatchSize || 250,
        __TM_TASK_ATTACHMENT_BLOCK_ID_PATTERN: /^[0-9]{14}-[A-Za-z0-9]+$/,
        API: { call: options.apiCall || (async () => ({ code: 0, data: [] })) },
        Storage: {
            get: () => options.initialData || {},
            setSerialized: (key, value) => localWrites.push({ key, value }),
        },
        __tmGetSettingsFieldFingerprint: (value) => JSON.stringify(value || {}),
        __tmGetCustomFieldDefMap: () => new Map(),
        __tmNormalizeCustomFieldValue: (_field, value) => value,
        __tmGetTaskBackgroundColor: () => '',
        __tmReadJsonFile: async () => {
            if (disk.failRead) throw new Error('meta-read-failed');
            return disk.data ? structuredClone(disk.data) : null;
        },
        __tmMergeCustomTaskOrderStore: (local) => local || {},
        __tmGetTaskAttachmentPaths: () => [],
        __tmGetTaskAttachmentMetaMap: () => new Map(),
        __tmMarkMobileCloseSyncDirty: () => {},
        fetch: async (url) => url === '/api/file/getFile'
            ? { ok: disk.data !== null, text: async () => JSON.stringify(disk.data) }
            : { ok: true },
        __tmWriteJsonFile: async (_path, value) => {
            const text = JSON.stringify(value);
            writes.push(text);
            if (writes.length === 1) {
                firstFileUploadStartedResolve();
                if (fileUploadGate) await fileUploadGate.promise;
            }
            if (disk.failWrite) return false;
            disk.data = JSON.parse(text);
            return true;
        },
    });

    const runtimeSource = sliceSource(
        'function __tmNormalizeMetaPriorityForStore',
        '    function __tmCreateEmptyCustomTaskOrderStore',
    );
    vm.runInContext(`${runtimeSource}\nglobalThis.MetaStoreForTest = MetaStore;`, context);
    return { store: context.MetaStoreForTest, writes, localWrites, firstFileUploadStarted, localStorage, pendingHistoryKey };
}

(async () => {
    {
        const runtime = createRuntime();
        runtime.store.set('task-a', { remark: 'one' });
        await runtime.store.saveNow();
        await new Promise((resolve) => setTimeout(resolve, 550));
        assert.equal(runtime.writes.length, 1, 'set plus saveNow must cancel the pending debounce write');
        assert.equal(runtime.localWrites.length, 1, 'one committed revision must update localStorage once');
    }

    {
        const uploadGate = deferred();
        const runtime = createRuntime({ fileUploadGate: uploadGate });
        runtime.store.set('task-a', { remark: 'first' });
        const pendingSave = runtime.store.saveNow();
        await runtime.firstFileUploadStarted;
        runtime.store.set('task-b', { remark: 'trailing' });
        uploadGate.resolve();
        await pendingSave;
        assert.equal(runtime.writes.length, 2, 'a mutation during upload must produce one trailing flush');
        assert.deepEqual(JSON.parse(runtime.writes.at(-1)), {
            'task-a': { remark: 'first' },
            'task-b': { remark: 'trailing' },
        });
    }

    {
        const runtime = createRuntime();
        runtime.store.set('task-compact', {
            priority: 'none',
            remark: '',
            done: false,
            attachments: [],
        });
        assert.deepEqual(JSON.parse(JSON.stringify(runtime.store.get('task-compact'))), { done: false, attachments: [] },
            'compaction must retain explicit false and empty attachment state');
        const seeded = runtime.store.mergeFromTaskIfMissing({ id: 'task-default', priority: 'none' }, { save: false });
        assert.equal(seeded, undefined);
        assert.equal(runtime.store.get('task-default'), null, 'default priority must not create a MetaStore entry');
    }

    {
        const customOrder = { version: 1, updatedAt: 1, rules: {} };
        const runtime = createRuntime({
            orphanBatchSize: 1,
            initialData: {
                '20000101000000-existing': { remark: 'keep' },
                '20000101000001-stale': { remark: 'remove' },
                '20000101000002-queryfail': { remark: 'keep-on-error' },
                'temporary-task-key': { remark: 'keep-non-block-key' },
                __tmCustomTaskOrder: customOrder,
            },
            apiCall: async (_url, body) => {
                const stmt = String(body?.stmt || '');
                if (stmt.includes('20000101000000-existing')) {
                    return { code: 0, data: [{ id: '20000101000000-existing' }] };
                }
                if (stmt.includes('20000101000002-queryfail')) return { code: -1, data: [] };
                return { code: 0, data: [] };
            },
        });
        runtime.store.loaded = true;
        const removed = await runtime.store.cleanupOrphans();
        assert.equal(removed, 1, 'orphan cleanup must remove only SQL-confirmed missing block IDs');
        assert.equal(runtime.store.get('20000101000001-stale'), null);
        assert.ok(runtime.store.get('20000101000000-existing'));
        assert.ok(runtime.store.get('20000101000002-queryfail'), 'a failed SQL batch must not delete metadata');
        assert.ok(runtime.store.get('temporary-task-key'), 'non-block metadata keys must not be queried or deleted');
        assert.deepEqual(JSON.parse(JSON.stringify(runtime.store.data.__tmCustomTaskOrder)), customOrder);
        await runtime.store.saveNow();
    }

    {
        const queryGate = deferred();
        let queryStartedResolve;
        const queryStarted = new Promise((resolve) => { queryStartedResolve = resolve; });
        const taskId = '20000101000003-restored';
        const runtime = createRuntime({
            initialData: { [taskId]: { remark: 'old' } },
            apiCall: async () => {
                queryStartedResolve();
                await queryGate.promise;
                return { code: 0, data: [] };
            },
        });
        runtime.store.loaded = true;
        const cleanupPromise = runtime.store.cleanupOrphans();
        await queryStarted;
        runtime.store.set(taskId, { remark: 'restored-during-query' });
        queryGate.resolve();
        assert.equal(await cleanupPromise, 0, 'cleanup must not delete metadata replaced while its SQL query is in flight');
        assert.equal(runtime.store.get(taskId)?.remark, 'restored-during-query');
        await runtime.store.saveNow();
    }

    {
        const history = (id, time) => ({ id, time, taskId: 'deleted-task', kind: 'delete' });
        const older = Array.from({ length: 100 }, (_item, time) => history(`remote-${time}`, time));
        const pending = { id: 'pending', time: 101, taskId: 'other-task', from: 'Todo', to: 'Done' };
        const disk = { data: { 'other-task': { remark: 'Latest remote metadata' }, taskHistory: older } };
        const runtime = createRuntime({ disk, localHistory: [pending], initialData: { 'other-task': { remark: 'Stale cache' } } });
        assert.equal((await runtime.store.readTaskHistory())[0].id, pending.id, 'pending history is visible before the save finishes');
        await runtime.store.saveNow();
        assert.equal(runtime.localStorage.has(runtime.pendingHistoryKey), false, 'a successful save clears pending history');
        assert.equal(disk.data['other-task'].remark, 'Latest remote metadata', 'history-only save preserves the latest task metadata');
        assert.equal(disk.data.taskHistory.length, 100);
        assert.equal(disk.data.taskHistory[0].id, pending.id);
        assert.equal(disk.data.taskHistory.at(-1).id, 'remote-1');

        assert.equal(runtime.store.get('other-task').remark, 'Latest remote metadata');
        runtime.store.set('new-task', { remark: 'Next edit on the same device' });
        await runtime.store.saveNow();
        assert.equal(disk.data['other-task'].remark, 'Latest remote metadata', 'a later metadata save must not bring back the stale cache');

        const otherClient = createRuntime({ disk });
        const oldHistoryKey = 'task-horizon:status-history:v1:/workspace';
        const oldHistory = JSON.stringify([{ ...pending, id: 'legacy-local-only', time: 103 }]);
        otherClient.localStorage.set(oldHistoryKey, oldHistory);
        await otherClient.store.load();
        assert.equal(otherClient.store.data.taskHistory[0].id, pending.id, 'MetaStore compaction retains history');
        const next = history('after-sync', 102);
        disk.data.taskHistory = [next, ...disk.data.taskHistory];
        assert.equal((await otherClient.store.readTaskHistory())[0].id, next.id, 'opening again reads a newly synced history and ignores the old local key');
        assert.equal(otherClient.store.saveDirty, false, 'the old local key must not schedule a save');
        otherClient.store.set('other-task', { remark: 'Edited after sync' });
        await otherClient.store.saveNow();
        assert.equal(disk.data.taskHistory[0].id, next.id, 'ordinary metadata saves preserve the newer disk history');
        assert.equal(otherClient.localStorage.get(oldHistoryKey), oldHistory, 'the old local history is left alone');
        assert.equal(otherClient.store.deleteTaskIds('taskHistory'), false, 'task removal cannot delete the history field');
    }

    {
        const entry = { id: 'pending', time: 1, taskId: 'task', kind: 'delete' };
        const disk = { data: null, failRead: true };
        const runtime = createRuntime({ disk, localHistory: [entry] });
        await runtime.store.load();
        await runtime.store.saveNow();
        assert.equal(runtime.writes.length, 0, 'a failed read must not overwrite the existing file');
        assert.equal((await runtime.store.readTaskHistory())[0].id, entry.id, 'pending history stays available when the file cannot be read');
        disk.failRead = false;
        disk.failWrite = true;
        await runtime.store.saveNow();
        assert.equal(runtime.store.saveDirty, true);
        assert.equal(runtime.localStorage.has(runtime.pendingHistoryKey), true, 'failed writes keep staged history for retry');
        disk.failWrite = false;
        await runtime.store.readTaskHistory();
        await runtime.store.saveNow();
        assert.equal(runtime.localStorage.has(runtime.pendingHistoryKey), false, 'opening history retries a staged write');
        const uploadGate = deferred();
        const retryDisk = { data: null };
        const retry = createRuntime({ disk: retryDisk, localHistory: [entry], fileUploadGate: uploadGate });
        await retry.store.load();
        const saving = retry.store.saveNow();
        await retry.firstFileUploadStarted;
        retry.localStorage.set(retry.pendingHistoryKey, JSON.stringify([entry, { ...entry, id: 'during-upload', time: 2 }]));
        retry.store.scheduleSave({ historyOnly: true });
        uploadGate.resolve();
        await saving;
        assert.deepEqual(retryDisk.data.taskHistory.map((item) => item.id), ['during-upload', 'pending']);
        assert.equal(retry.localStorage.has(retry.pendingHistoryKey), false);
    }

    console.log('MetaStore save state machine contract tests passed');
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
