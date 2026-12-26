'use strict';

// Exercise the production save methods with file API failures and a virtual clock.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/10-stores-rules-and-cache.js'), 'utf8').replace(/\r\n/g, '\n');
const storeStart = source.indexOf('    const SettingsStore =');
const method = name => {
    const match = new RegExp(`        (?:async )?${name}\\(`).exec(source.slice(storeStart));
    assert.ok(match, name);
    const start = storeStart + match.index;
    return source.slice(start, source.indexOf('\n        },', start) + 11);
};
const clone = value => JSON.parse(JSON.stringify(value));
const response = body => ({ ok: true, status: 200, json: async () => body });
const idle = () => new Promise(resolve => setImmediate(resolve));

function fixture(mode = 'success') {
    let now = 0;
    let timerId = 0;
    const timers = new Map();
    const h = { mode, attempts: [], signals: [], delays: [], lateResponses: [], refreshes: 0, cached: null };
    const hang = signal => new Promise((resolve, reject) => {
        h.release = resolve;
        signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    });
    const context = vm.createContext({
        console, JSON, Math, Number, String, Object, Array, Promise, FormData, Blob, AbortController,
        Date: class extends Date { static now() { return now + 1000; } },
        setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, delay, at: now + delay }); return id; },
        clearTimeout(id) { timers.delete(id); },
        PLUGIN_STORAGE_DIR: '/fixture', SETTINGS_FILE_PATH: '/fixture/task-settings.json',
        __tmGetWhiteboardSettingsFingerprint: () => 'stable',
        __tmBuildDocGroupSyncFingerprint: () => 'stable',
        __tmGetCustomFieldDefsFingerprint: () => 'stable',
        __tmGetCollapsedSessionStateFingerprint: () => 'stable',
        __tmGetCollapsedSessionUpdatedAt: () => 0,
        __tmGetSharedSettingsContentFingerprint: value => JSON.stringify({ ...value, settingsUpdatedAt: 0 }),
        __tmParseVersionNumber: value => Number(value) || 0,
        __tmParseUpdatedAtNumber: value => Number(value) || 0,
        __tmMarkMobileCloseSyncDirty() {},
        __tmEmitSettingsSaveFailure() {},
        fetch: async (_url, options) => {
            h.signals.push(options.signal);
            if (!options.body.get('file')) {
                if (h.mode === 'directoryHang') return hang(options.signal);
                return response({ code: 0 });
            }
            h.attempts.push(JSON.parse(await options.body.get('file').text()));
            if (h.mode === 'network') throw new TypeError('Failed to fetch');
            if (h.mode === 'http503') return { ok: false, status: 503 };
            if (h.mode === 'http403') return { ok: false, status: 403 };
            if (h.mode === 'api') return response({ code: -1, msg: 'permission denied' });
            if (h.mode === 'invalid') return { ok: true, status: 200, json: async () => { throw new SyntaxError('bad JSON'); } };
            if (h.mode === 'null') return response(null);
            if (h.mode === 'missingCode') return response({ data: null });
            if (h.mode === 'hang') return hang(options.signal);
            if (h.mode === 'bodyHang') return { ok: true, status: 200, json: () => hang(options.signal) };
            if (h.mode === 'lateSuccess') return new Promise(resolve => h.lateResponses.push(() => resolve(response({ code: 0 }))));
            if (h.mode === 'hold') await hang(options.signal);
            return response({ code: 0 });
        },
    });
    context.window = context;
    h.store = context.store = {
        data: { value: 1, customFieldDefs: [], whiteboardStateVersion: 0, collapseStateUpdatedAt: 0 },
        saving: false, saveDirty: false, saveTimer: null, savePromise: null, saveRetryCount: 0,
        lastWhiteboardFingerprint: 'stable', loadedDocGroupFingerprint: 'stable',
        lastCustomFieldDefsFingerprint: 'stable', loadedCollapseFingerprint: 'stable',
        syncToLocal() { h.cached = clone(this.data); },
        buildCloudPayload() { return clone(this.data); },
        normalizeColumns() {},
        refreshDocGroupSyncState() { h.refreshes++; },
        refreshCustomFieldSyncState() {}, refreshCollapsedStateSyncState() {},
    };
    Object.assign(h.store, vm.runInContext(`({${['save', 'saveNow', 'flushSave'].map(method).join('\n')}})`, context));
    h.next = async () => {
        await idle();
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        assert.ok(next, 'expected a pending save timer');
        timers.delete(next[0]);
        now = next[1].at;
        h.delays.push(next[1].delay);
        next[1].callback();
        await idle();
    };
    h.track = promise => {
        const result = { status: 'pending' };
        promise.then(value => Object.assign(result, { status: 'resolved', value }), error => Object.assign(result, { status: 'rejected', error }));
        return result;
    };
    h.finish = async result => {
        await idle();
        for (let i = 0; result.status === 'pending' && i < 12; i++) await h.next();
        // The shared caller promise is rejected before flushSave finishes its finally block.
        // Let that cleanup complete before asserting store state or starting a retry.
        await idle();
        assert.notEqual(result.status, 'pending', 'save must finish after bounded retries');
        return result;
    };
    h.timerCount = () => timers.size;
    return h;
}

test('debounced saves coalesce edits and acknowledge the latest payload', async () => {
    const h = fixture();
    const first = h.track(h.store.save());
    h.store.data.value = 2;
    const latest = h.track(h.store.save());
    await h.finish(latest);
    assert.equal(first.status, 'resolved');
    assert.equal(latest.status, 'resolved');
    assert.equal(h.attempts.length, 1);
    assert.equal(h.attempts[0].value, 2);
    assert.equal(h.store.savePromise, null);
    assert.equal(h.store.saveDirty, false);
    assert.equal(h.timerCount(), 0);
});

for (const mode of ['http503', 'network']) {
    test(`${mode} failures stop after two retries and reject all waiting callers`, async () => {
        const h = fixture(mode);
        const first = h.track(h.store.save());
        const second = h.track(h.store.save());
        await h.finish(second);
        assert.equal(first.status, 'rejected');
        assert.equal(second.status, 'rejected');
        assert.match(second.error.message, mode === 'http503' ? /503/ : /Failed to fetch/);
        assert.equal(h.attempts.length, 3);
        assert.deepEqual(h.delays, [350, 500, 1000]);
        assert.equal(h.timerCount(), 0);
        assert.equal(h.store.saveDirty, true);
        assert.equal(h.store.savePromise, null);
        assert.equal(h.store.savePromiseReject, null);
        assert.equal(h.refreshes, 0, 'a failed write must not acknowledge synchronization fingerprints');
        assert.equal(h.cached.value, 1, 'the existing local cache retains the pending value');
    });
}

for (const mode of ['http403', 'api', 'invalid', 'null', 'missingCode']) {
    test(`${mode} responses fail explicitly without repeated writes`, async () => {
        const h = fixture(mode);
        const result = h.track(h.store.save());
        await h.finish(result);
        assert.equal(result.status, 'rejected');
        assert.match(result.error.message, mode === 'http403' ? /403/ : mode === 'api' ? /-1.*permission denied/ : /invalid-response/);
        assert.equal(h.attempts.length, 1);
        assert.equal(h.store.lastSaveResult.ok, false);
        assert.equal(h.store.loadedSharedSettingsFingerprint, undefined);
        assert.equal(h.timerCount(), 0);
    });
}

for (const mode of ['hang', 'bodyHang', 'directoryHang']) {
    test(`${mode} is timed out and aborted with bounded retries`, async () => {
        const h = fixture(mode);
        const result = h.track(h.store.save());
        await h.finish(result);
        assert.equal(result.status, 'rejected');
        assert.match(result.error.message, /timeout/);
        assert.deepEqual(h.delays, [350, 10000, 500, 10000, 1000, 10000]);
        assert.ok(h.signals.every(signal => signal.aborted));
        assert.equal(h.timerCount(), 0);
        assert.equal(h.store.saveDirty, true);
    });
}

test('a retry keeps its backoff and saves edits made after the failed attempt', async () => {
    const h = fixture('http503');
    const first = h.track(h.store.save());
    await h.next();
    assert.equal(first.status, 'pending');
    h.store.data.value = 2;
    const latest = h.track(h.store.save());
    h.mode = 'success';
    await h.finish(latest);
    assert.equal(first.status, 'resolved');
    assert.deepEqual(h.delays, [350, 500]);
    assert.deepEqual(h.attempts.map(value => value.value), [1, 2]);
    assert.equal(h.store.lastSaveResult.ok, true);
});

test('an edit made during a write is flushed before either caller completes', async () => {
    const h = fixture('hold');
    const first = h.track(h.store.save());
    await h.next();
    assert.equal(h.attempts.length, 1);
    h.store.data.value = 2;
    const latest = h.track(h.store.save());
    h.mode = 'success';
    h.release();
    await idle();
    assert.equal(first.status, 'pending');
    await h.finish(latest);
    assert.equal(first.status, 'resolved');
    assert.deepEqual(h.attempts.map(value => value.value), [1, 2]);
    assert.equal(h.timerCount(), 0);
});

test('saveNow shares completion and an explicit retry persists the current draft', async () => {
    const h = fixture('http403');
    const pending = h.track(h.store.save());
    const immediate = h.track(h.store.saveNow());
    await h.finish(immediate);
    assert.equal(immediate.status, 'rejected');
    assert.equal(pending.status, 'rejected');
    h.mode = 'success';
    h.store.data.value = 3;
    const retried = h.track(h.store.saveNow());
    await h.finish(retried);
    assert.equal(retried.status, 'resolved');
    assert.equal(h.attempts.at(-1).value, 3);
    assert.equal(h.store.saveDirty, false);
    assert.equal(h.store.lastSaveResult.ok, true);
});

test('ignored background saves do not produce unhandled promise rejections', async () => {
    const h = fixture('http403');
    h.store.save();
    h.store.saveNow();
    await idle();
    assert.equal(h.store.savePromise, null);
    assert.equal(h.store.lastSaveResult.ok, false);
    assert.equal(h.timerCount(), 0);
});

test('read failures reject saving while keeping defaults away from disk and cache', async () => {
    const h = fixture();
    h.store.loadError = 'settings-read-failed (500)';
    const result = h.track(h.store.save());
    await idle();
    assert.equal(result.status, 'rejected');
    assert.match(result.error.message, /settings-read-failed.*500/);
    assert.equal(h.attempts.length, 0);
    assert.equal(h.cached, null);
    assert.equal(h.timerCount(), 0);
});

test('a read failure before flushing rejects existing callers and cancels the timer', async () => {
    const h = fixture();
    const pending = h.track(h.store.save());
    h.store.loadError = 'settings-read-failed';
    const immediate = h.track(h.store.flushSave());
    await idle();
    assert.equal(pending.status, 'rejected');
    assert.equal(immediate.status, 'rejected');
    assert.equal(h.timerCount(), 0);
    assert.equal(h.store.saveDirty, false);
    assert.equal(h.attempts.length, 0);
});

test('a late timed-out response cannot acknowledge an older payload after a new save', async () => {
    const h = fixture('lateSuccess');
    const failed = h.track(h.store.save());
    await h.finish(failed);
    assert.equal(failed.status, 'rejected');
    h.mode = 'success';
    h.store.data.value = 2;
    const latest = h.track(h.store.saveNow());
    await h.finish(latest);
    const fingerprint = h.store.loadedSharedSettingsFingerprint;
    const receipt = h.store.lastSaveResult;
    for (const release of h.lateResponses) release();
    await idle();
    assert.equal(h.store.loadedSharedSettingsFingerprint, fingerprint);
    assert.equal(h.store.lastSaveResult, receipt);
    assert.equal(h.store.saveDirty, false);
    assert.equal(h.store.savePromise, null);
    assert.equal(h.timerCount(), 0);
});

test('saving unchanged settings preserves the existing write deduplication', async () => {
    const h = fixture();
    await h.finish(h.track(h.store.save()));
    await h.finish(h.track(h.store.save()));
    assert.equal(h.attempts.length, 1);
    assert.equal(h.store.lastSaveResult.skipped, true);
    assert.equal(h.timerCount(), 0);
});
