'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const test = require('node:test');
const { createHash } = require('node:crypto');
// Keep hashing deterministic under the fake clock. Native WebCrypto runs on a
// worker and is not drained by setImmediate; the core has its own hash tests.
const core = {
    ...require('../calendar-subscription-core'),
    hashText: async (value) => createHash('sha256').update(String(value ?? '')).digest('hex'),
};

const source = fs.readFileSync(path.join(__dirname, '..', 'calendar-view.js'), 'utf8');
function between(start, end) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, start);
    return source.slice(from, to);
}
const publisherCode = between('    const calendarSubscriptionPublisher =', '    async function pickCalendarIndependentScheduleTaskDoc');
const fileReadCode = between('    async function postJSON(', '    async function putFileText(');
const constants = between('    const STORAGE =', '    const CN_HOLIDAY_CACHE_VERSION');
const flush = () => new Promise((resolve) => setImmediate(resolve));
async function drain() {
    for (let index = 0; index < 8; index += 1) await flush();
}

test('clearing the ICS calendar name saves the localized default', async () => {
    const key = 'calendarIcsCalendarName';
    const savedNames = [];
    const store = { data: {}, flushSave: async () => { savedNames.push(store.data[key]); } };
    let onChange;
    vm.runInNewContext(between(
        "        containerEl.addEventListener('change', async (e) => {",
        "        containerEl.addEventListener('click', async (event) => {",
    ), {
        state: { settingsStore: store },
        abort: new AbortController(),
        containerEl: { addEventListener: (_, handler) => { onChange = handler; } },
        reconcileCalendarSubscriptionPublisher() {},
        renderSettings() {},
    });
    for (const value of ['  Personal calendar  ', '', '   ']) {
        await onChange({ target: { type: 'text', value, getAttribute: () => key } });
    }
    const defaultName = require('../i18n/zh-CN.json')['common.taskManager'];
    assert.deepEqual(savedNames, ['Personal calendar', defaultName, defaultName]);
});

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
    return { promise, resolve, reject };
}
function response(data = null) {
    return { ok: true, status: 200, json: async () => ({ code: 0, data }), text: async () => '{}' };
}

function harness(overrides = {}) {
    let now = Date.UTC(2026, 8, 27, 12);
    let nextTimer = 1;
    const timers = new Map();
    const storage = new Map();
    const requests = [];
    const taskReads = [];
    const notices = [];
    const uiStates = [];
    const topbarStates = [];
    const eventListeners = new Map();
    const syncListeners = new Map();
    const mutationListeners = new Set();
    const settings = {
        icsEnabled: true, icsPublishMode: 'auto', icsProvider: 'webdav',
        icsWebdavUrl: 'https://calendar.example.test/dav/',
        icsWebdavUsername: 'test', icsWebdavPassword: 'test',
        icsCalendarName: 'Test', icsIncludeTaskDates: false,
        icsIncludeTomatoReminders: false, icsIncludeTaskNotes: false,
        icsChainPublicConfirmed: true,
        icsS3Endpoint: 'https://s3.example.test', icsS3Region: 'us-east-1', icsS3Bucket: 'calendar',
        icsS3AccessKeyId: 'fixture-access-key', icsS3SecretAccessKey: 'fixture-secret-key',
        icsS3StoragePath: 'calendars', icsS3ForcePathStyle: true,
        icsS3PublicBaseUrl: 'https://calendar.example.test', icsS3Transport: 'auto',
        ...overrides.settings,
    };
    let remoteText = '';
    const data = {};
    for (const key of Object.keys(settings)) {
        Object.defineProperty(data, `calendar${key[0].toUpperCase()}${key.slice(1)}`, {
            enumerable: true,
            get: () => settings[key],
            set: (value) => { settings[key] = value; },
        });
    }
    const state = { scheduleCache: {}, settingsStore: { data, loaded: true, saveDirty: false } };
    state.settingsStore.applySharedDocGroupSettings = shared => {
        const changed = JSON.stringify(data.docGroups) !== JSON.stringify(shared.docGroups);
        data.docGroups = shared.docGroups;
        return changed;
    };
    class ClockDate extends Date {
        constructor(...args) { super(...(args.length ? args : [now])); }
        static now() { return now; }
    }
    const sandbox = {
        Date: ClockDate, console, AbortController, URL, TextEncoder, Uint8Array, FormData, Blob,
        btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
        localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
        setTimeout(fn, ms) { const id = nextTimer++; timers.set(id, { fn, at: now + ms, ms }); return id; },
        clearTimeout(id) { timers.delete(id); },
        state,
        Element: class {}, HTMLButtonElement: class {}, HTMLInputElement: class {},
        document: { contains: () => false },
        getSettings: () => settings,
        __tmCalendarSubscriptionCore: core,
        __tmCalendarS3Signer: overrides.signer || { presignPut: async (target) => `${target.endpoint}/${target.bucket}/${target.key}?X-Amz-Signature=fixture` },
        __taskHorizonSyncCalendarSubscriptionTopBar: (meta) => { uiStates.push(meta.running); topbarStates.push(meta); },
        toast: (message, kind) => notices.push({ message, kind }),
        loadScheduleAll: async () => [],
        formatDateKey: (date) => date.toISOString().slice(0, 10),
        parseDateOnly: (value) => new ClockDate(`${value}T00:00:00Z`),
        addEventListener(type, listener) {
            if (!eventListeners.has(type)) eventListeners.set(type, new Set());
            eventListeners.get(type).add(listener);
        },
        removeEventListener(type, listener) { eventListeners.get(type)?.delete(listener); },
        __tmTaskMutationBus: {
            subscribe(listener) { mutationListeners.add(listener); return () => mutationListeners.delete(listener); },
        },
        __taskHorizonHostBridge: { eventBus: {
            on(type, listener) {
                if (!syncListeners.has(type)) syncListeners.set(type, new Set());
                syncListeners.get(type).add(listener);
            },
            off(type, listener) { syncListeners.get(type)?.delete(listener); },
        } },
        tmQueryCalendarTaskDateEvents: async (start, end, options) => { taskReads.push(options); return []; },
        siyuan: { user: { userId: 'test-user', userSiYuanSubscriptionStatus: 0, userSiYuanProExpireTime: -1 } },
    };
    sandbox.window = sandbox;
    const defaultFetch = async (url, init) => {
        if (url === '/api/file/getFile') return { ...response(), text: async () => JSON.stringify(state.settingsStore.data) };
        if (url === '/api/setting/getCloudUser') return response(sandbox.siyuan.user);
        if (url === '/api/network/forwardProxy') {
            const body = JSON.parse(init.body);
            if (body.method === 'PUT') remoteText = Buffer.from(body.payload, 'base64').toString('utf8');
            return response({ status: 200, body: body.method === 'GET' ? remoteText : '' });
        }
        if (url === '/api/file/putFile') {
            if (init.body.get('path')?.startsWith('/data/assets/') && init.body.get('file')) {
                remoteText = await init.body.get('file').text();
            }
            return response();
        }
        if (url === '/api/asset/uploadCloudByAssetsPaths') return response();
        if (/^http:\/\/192\.168\.1\.10:9000\//.test(url)) {
            if (init.method === 'PUT') remoteText = init.body;
            return { ...response(), text: async () => init.method === 'GET' ? remoteText : '' };
        }
        throw new Error(`Unexpected fetch ${url}`);
    };
    sandbox.fetch = async (url, init) => {
        requests.push({ url, init });
        return overrides.fetch ? overrides.fetch(url, init, defaultFetch) : defaultFetch(url, init);
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(constants + fileReadCode + publisherCode + `
        calendarSubscriptionPublisher.bound = true;
        globalThis.publisher = calendarSubscriptionPublisher;
        globalThis.api = calendarSubscriptionApi;
    `, context);
    return {
        context, settings, state, requests, notices, taskReads, uiStates, topbarStates, timers, mutationListeners,
        api: context.api, publisher: context.publisher,
        bind() {
            context.publisher.bound = false;
            context.bindCalendarSubscriptionPublisher();
            context.publisher.startupPending = false;
            sandbox.clearTimeout(context.publisher.startupTimer);
            sandbox.clearTimeout(context.publisher.dailyTimer);
            context.publisher.startupTimer = null;
            context.publisher.dailyTimer = null;
        },
        dispatch(type, detail = {}) { for (const listener of eventListeners.get(type) || []) listener({ type, detail }); },
        sync() { for (const listener of syncListeners.get('sync-end') || []) listener({ detail: { code: 1 } }); },
        mutate(mutation) { for (const listener of mutationListeners) listener(mutation); },
        async advance(ms) {
            const end = now + ms;
            while (true) {
                const next = [...timers].filter(([, item]) => item.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
                if (!next) break;
                now = next[1].at;
                timers.delete(next[0]);
                next[1].fn();
                await drain();
            }
            now = end;
            await drain();
        },
    };
}

for (const [icsEnabled, caldavEnabled] of [[false, false], [true, false], [false, true], [true, true]]) {
    test(`shared topbar uploads only enabled channels (ICS=${icsEnabled}, CalDAV=${caldavEnabled})`, async () => {
        const h = harness({ settings: { icsEnabled, icsPublishMode: 'manual' } });
        h.state.settingsStore.data.calendarCaldav = { enabled: caldavEnabled, mode: 'manual' };
        const caldavCalls = [];
        h.context.__tmCalendarCaldav = {
            uploadNow: async options => { caldavCalls.push(options); return { created: 1 }; },
            isRunning: () => false,
            getStatus: () => ({}),
        };
        h.context.syncCalendarSubscriptionTopBar();
        assert.equal(h.topbarStates.at(-1).enabled, icsEnabled || caldavEnabled);
        assert.equal(h.topbarStates.at(-1).title.includes('CalDAV'), caldavEnabled);
        assert.equal(h.topbarStates.at(-1).title.includes('ICS'), icsEnabled);
        const options = { source: 'topbar', force: true, interactive: true };
        const results = await h.api.uploadNow(options);
        assert.equal(results.length, Number(icsEnabled) + Number(caldavEnabled));
        assert.ok(results.every(result => result.status === 'fulfilled'));
        assert.equal(caldavCalls.length, Number(caldavEnabled));
        if (caldavEnabled) assert.equal(caldavCalls[0], options);
        const icsWrites = h.requests.filter(request => request.url === '/api/network/forwardProxy' && JSON.parse(request.init.body).method === 'PUT');
        assert.equal(icsWrites.length, Number(icsEnabled));
        assert.equal(h.state.settingsStore.data.calendarCaldav.mode, 'manual');
    });
}

test('shared topbar stays busy until both upload channels finish and ignores disabled channel errors', () => {
    const h = harness({ settings: { icsEnabled: false } });
    h.state.settingsStore.data.calendarCaldav = { enabled: true };
    let caldavRunning = true;
    h.context.__tmCalendarCaldav = { isRunning: () => caldavRunning, getStatus: () => ({ lastError: 'CalDAV fixture failure' }) };
    h.context.syncCalendarSubscriptionTopBar();
    assert.equal(h.topbarStates.at(-1).running, true);
    h.publisher.running = true;
    caldavRunning = false;
    h.context.syncCalendarSubscriptionTopBar();
    assert.equal(h.topbarStates.at(-1).running, true);
    h.publisher.running = false;
    h.context.syncCalendarSubscriptionTopBar();
    assert.equal(h.topbarStates.at(-1).running, false);
    assert.equal(h.topbarStates.at(-1).title, 'CalDAV fixture failure');
    h.state.settingsStore.data.calendarCaldav.enabled = false;
    h.settings.icsEnabled = true;
    h.context.syncCalendarSubscriptionTopBar();
    assert.equal(h.topbarStates.at(-1).enabled, true);
    assert.doesNotMatch(h.topbarStates.at(-1).title, /CalDAV fixture failure/);
});

test('a failed CalDAV upload does not prevent the shared topbar from completing ICS upload', async () => {
    const h = harness();
    h.state.settingsStore.data.calendarCaldav = { enabled: true };
    h.context.__tmCalendarCaldav = {
        uploadNow: async () => { throw new Error('CalDAV fixture failure'); },
        isRunning: () => false,
        getStatus: () => ({}),
    };
    const results = await h.api.uploadNow({ force: true });
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[0].value.skipped, false);
    assert.equal(results[1].status, 'rejected');
    assert.equal(h.publisher.running, false);
});

test('CalDAV reads the same complete event snapshot with ICS disabled and waits for task writes', async () => {
    const h = harness({ settings: { icsEnabled: false, icsIncludeTaskDates: true } });
    let host, waited = false;
    h.context.__tmCalendarCaldav = { configure(value) { host = value; } };
    h.context.__tmTaskMutations = { waitIdle: async () => { waited = true; } };
    h.context.tmQueryCalendarTaskDateEvents = async () => [{ id: 'task-a', title: 'Fixture task', start: '2026-09-27', endExclusive: '2026-09-28' }];
    h.context.configureCalendarCaldav();
    const run = { check() { this.assertCurrent?.(); }, async wait(phase, operation) { return await operation(); } };
    const snapshot = await host.collect(run);
    assert.equal(waited, true);
    assert.equal(snapshot.events.length, 1);
    assert.equal(snapshot.events[0].title, 'Fixture task');
    assert.equal(snapshot.events[0].allDay, true);
    assert.equal(h.taskReads.length, 0);
    assert.equal(h.requests.filter(request => request.url === '/api/network/forwardProxy').length, 0, 'snapshot reading does not publish an ICS file');
    assert.equal(h.state.settingsStore.data.calendarIcsEnabled, false);
    const reference = await h.context.buildCalendarSubscriptionEvents({ force: true }, run);
    assert.equal(JSON.stringify(snapshot.events), JSON.stringify(reference.events));
});

test('CalDAV snapshot rejects data that changed during collection', async () => {
    const h = harness({ settings: { icsEnabled: false } });
    let host;
    h.context.__tmCalendarCaldav = { configure(value) { host = value; } };
    h.context.__tmCalendarSubscriptionCore = { ...core, caldav: { ...core.caldav, fail: code => Object.assign(new Error(code), { code }) } };
    h.context.loadScheduleAll = async () => { h.publisher.dirtySeq++; return []; };
    h.context.configureCalendarCaldav();
    const run = { check() { this.assertCurrent?.(); }, async wait(phase, operation) { return await operation(); } };
    await assert.rejects(host.collect(run), error => error.code === 'changed');
});

test('shared settings preserve the active CalDAV target without blocking ICS or idle CalDAV settings refresh', async () => {
    const sharedTarget = { enabled: true, calendarUrl: '' };
    const h = harness({ fetch: (url, init, next) => url === '/api/file/getFile'
        ? { ...response(), text: async () => JSON.stringify({ calendarCaldav: sharedTarget, calendarIcsCalendarName: 'Synced calendar' }) }
        : next(url, init) });
    const activeTarget = { enabled: true, calendarUrl: 'https://calendar.example.test/calendars/current/' };
    const data = h.state.settingsStore.data;
    data.calendarCaldav = activeTarget;
    let running = true;
    h.context.__tmCalendarCaldav = { isRunning: () => running, reconcile() {}, getStatus: () => ({}) };
    const run = { check() {}, wait: (phase, operation) => operation() };
    await h.context.refreshCalendarSubscriptionSharedSettings(run);
    assert.equal(data.calendarCaldav, activeTarget);
    assert.equal(h.settings.icsCalendarName, 'Synced calendar');
    running = false;
    await h.context.refreshCalendarSubscriptionSharedSettings(run);
    assert.equal(data.calendarCaldav.calendarUrl, sharedTarget.calendarUrl);
});

test('sync completion and task-list repaints recheck CalDAV without invalidating it', () => {
    const h = harness({ settings: { icsEnabled: false, icsIncludeTaskDates: true } });
    h.state.settingsStore.data.calendarCaldav = { enabled: true };
    const calls = [];
    h.context.__tmCalendarCaldav = {
        scheduleContentCheck: () => calls.push('recheck'),
        markDirty: (source) => calls.push(source),
    };
    h.bind();
    h.sync();
    h.dispatch('tm:filtered-tasks-updated');
    h.dispatch('tm:calendar-schedule-updated');
    assert.deepEqual(calls, ['recheck', 'recheck', 'schedule-updated']);
});

test('a pending settings response times out, aborts its request and cannot affect a later publication', async () => {
    const lateBody = deferred();
    let first = true;
    const h = harness({ fetch: async (url, init, next) => {
        if (url === '/api/file/getFile' && first) {
            first = false;
            return { ok: true, text: () => lateBody.promise };
        }
        return next(url, init);
    } });
    const job = h.api.publishNow({ automatic: true, source: 'startup' });
    await flush();
    assert.equal(h.api.isRunning(), true);
    assert.equal(h.api.getStatus().phase, '读取上传设置');
    await h.advance(180000);
    assert.equal((await job).ok, false);
    assert.equal(h.api.isRunning(), false);
    assert.equal(h.uiStates.at(-1), false);
    assert.equal(h.requests[0].init.signal.aborted, true);
    assert.match(h.api.getStatus().lastError, /读取上传设置超时/);
    assert.equal(h.requests.length, 1);
    assert.equal(h.timers.size, 0);
    assert.equal((await h.api.publishNow({ force: true })).skipped, false);
    const status = h.api.getStatus();
    const requestCount = h.requests.length;
    lateBody.resolve('{"calendarIcsEnabled":false}');
    await flush();
    assert.equal(h.requests.length, requestCount);
    assert.equal(h.state.settingsStore.data.calendarIcsEnabled, true);
    assert.deepEqual(h.api.getStatus(), status);
});

for (const provider of ['chain', 's3', 'webdav']) {
    test(`${provider} replaces legacy random filenames and cached URLs with the shared fixed target`, async () => {
        const h = harness({ settings: {
            icsProvider: provider,
            icsChainFileName: 'task-horizon-old-random-id.ics',
            icsS3FileName: 'task-horizon-old-random-id.ics',
            icsWebdavUrl: 'https://calendar.example.test/dav/task-horizon-old-random-id.ics',
        } });
        h.context.saveCalendarSubscriptionRuntimeStatus({
            url: 'https://assets.b3logfile.com/siyuan/test-user/assets/task-horizon-old-random-id.ics',
            targetKey: 'legacy-random-target', contentHash: 'legacy-content',
        });
        const expected = provider === 'chain'
            ? 'https://assets.b3logfile.com/siyuan/test-user/assets/task-horizon.ics'
            : provider === 's3'
                ? 'https://calendar.example.test/calendars/task-horizon.ics'
                : 'https://calendar.example.test/dav/task-horizon.ics';
        assert.equal(h.context.getCalendarSubscriptionDisplayUrl(), expected);
        const result = await h.api.publishNow();
        assert.equal(result.skipped, false);
        assert.equal(result.url, expected);
        assert.equal(h.api.getStatus().url, expected);
        assert.ok(!JSON.stringify(h.requests).includes('old-random-id.ics'));
        assert.equal((await h.api.publishNow()).skipped, true);
    });
}

test('S3 publishes through the proxy, verifies the fixed public URL and deduplicates unchanged snapshots', async () => {
    const h = harness({ settings: { icsProvider: 's3' } });
    const first = await h.api.publishNow({ force: true });
    assert.equal(first.skipped, false);
    const remote = h.requests.filter(item => item.url === '/api/network/forwardProxy').map(item => JSON.parse(item.init.body));
    assert.deepEqual(remote.map(item => item.method), ['PUT', 'GET']);
    assert.match(remote[0].url, /X-Amz-Signature=fixture/);
    assert.equal(remote[0].contentType, 'text/calendar; charset=utf-8');
    assert.equal(remote[1].url, 'https://calendar.example.test/calendars/task-horizon.ics');
    assert.equal(new URL(first.url).search, '');
    assert.ok(Buffer.from(remote[0].payload, 'base64').toString('utf8').includes('BEGIN:VCALENDAR'));
    assert.ok(!JSON.stringify(h.api.getStatus()).includes('fixture-access-key'));
    assert.ok(!JSON.stringify(h.api.getStatus()).includes('fixture-secret-key'));
    assert.equal((await h.api.publishNow()).skipped, true);
    assert.equal(h.requests.filter(item => item.url === '/api/network/forwardProxy' && JSON.parse(item.init.body).method === 'PUT').length, 1);
    h.settings.icsS3SecretAccessKey = 'rotated-secret';
    assert.equal((await h.api.publishNow()).skipped, false, 'credential rotation must trigger a fresh upload and verification');
    h.settings.icsS3PublicBaseUrl = 'https://new-calendar.example.test';
    assert.match((await h.api.publishNow()).url, /^https:\/\/new-calendar\.example\.test\//);
});

test('local MinIO uploads and reads back directly without using the kernel proxy', async () => {
    const h = harness({ settings: {
        icsProvider: 's3', icsS3Endpoint: 'http://192.168.1.10:9000', icsS3PublicBaseUrl: '',
    } });
    const result = await h.api.publishNow({ force: true });
    assert.equal(result.skipped, false);
    assert.equal(result.url, 'http://192.168.1.10:9000/calendar/calendars/task-horizon.ics');
    assert.equal(h.requests.some(item => item.url === '/api/network/forwardProxy'), false);
    assert.deepEqual(h.requests.filter(item => item.url.startsWith('http://192.168.1.10:9000')).map(item => item.init.method), ['PUT', 'GET']);
});

test('S3 configuration changes during signing discard the old target before writing', async () => {
    let h;
    let signed = 0;
    h = harness({ settings: { icsProvider: 's3' }, signer: { presignPut: async target => {
        if (++signed === 1) {
            h.settings.icsS3Bucket = 'new-calendar';
            h.api.markDirty('settings:calendarIcsS3Bucket');
        }
        return `${target.endpoint}/${target.bucket}/${target.key}?X-Amz-Signature=fixture`;
    } } });
    await h.api.publishNow({ force: true });
    const puts = h.requests.filter(item => item.url === '/api/network/forwardProxy' && JSON.parse(item.init.body).method === 'PUT');
    assert.equal(signed, 2);
    assert.equal(puts.length, 1);
    assert.match(JSON.parse(puts[0].init.body).url, /\/new-calendar\//);
});

test('S3 verification failure preserves the previous successful subscription', async () => {
    let failRead = false;
    const h = harness({ settings: { icsProvider: 's3' }, fetch: (url, init, next) => {
        if (failRead && url === '/api/network/forwardProxy' && JSON.parse(init.body).method === 'GET') return response({ status: 403, body: '' });
        return next(url, init);
    } });
    await h.api.publishNow({ force: true });
    const previous = h.api.getStatus();
    failRead = true;
    const job = h.api.publishNow({ force: true });
    await drain();
    await h.advance(1200);
    assert.equal((await job).ok, false);
    const status = h.api.getStatus();
    assert.match(status.lastError, /403/);
    assert.equal(status.lastSuccessAt, previous.lastSuccessAt);
    assert.equal(status.url, previous.url);
});

test('a lost direct MinIO upload acknowledgement stops queued retries and hides credentials', async () => {
    const h = harness({ settings: { icsProvider: 's3', icsS3Endpoint: 'http://192.168.1.10:9000', icsS3PublicBaseUrl: '' }, fetch: (url, init, next) => {
        if (init.method === 'PUT') throw new TypeError('Failed to fetch fixture-secret-key');
        return next(url, init);
    } });
    const result = await h.api.publishNow({ force: true });
    assert.equal(result.ok, false);
    assert.match(result.error, /MinIO/);
    assert.ok(!result.error.includes('fixture-secret-key'));
    assert.equal(h.publisher.pendingRequest, null);
    assert.equal(h.api.getStatus().lastSuccessAt, undefined);
    assert.equal(h.timers.size, 0);
});

test('shared schedule reads remain reusable after the publisher stops waiting', async () => {
    const read = deferred();
    const h = harness();
    h.state.scheduleCache.inflight = read.promise;
    const job = h.api.publishNow({ automatic: true });
    await flush();
    await h.advance(180000);
    assert.equal((await job).ok, false);
    assert.match(h.api.getStatus().lastError, /等待日程读取超时/);
    read.resolve([]);
    assert.deepEqual(await h.state.scheduleCache.inflight, []);
    await flush();
    assert.equal(h.requests.length, 1, 'late read must not advance to an upload');
});

for (const provider of ['webdav', 'chain', 's3']) {
    test(`${provider} upload timeout discards queued retries and late responses cannot write success`, async () => {
        const upload = deferred();
        let uploadRequest;
        const h = harness({ settings: { icsProvider: provider }, fetch: (url, init, next) => {
            if (url === '/api/asset/uploadCloudByAssetsPaths'
                || (url === '/api/network/forwardProxy' && JSON.parse(init.body).method === 'PUT')) {
                uploadRequest = { url, init };
                return upload.promise;
            }
            return next(url, init);
        } });
        const job = h.api.publishNow({ automatic: true, source: 'startup' });
        await drain();
        assert.ok(uploadRequest);
        h.api.markDirty('task-list-updated');
        await h.advance(180000);
        assert.equal((await job).ok, false);
        assert.equal(h.api.isRunning(), false);
        assert.match(h.api.getStatus().lastError, /远端结果未确认/);
        assert.equal(uploadRequest.init.signal.aborted, true);
        assert.equal(h.publisher.pendingRequest, null);
        assert.equal(h.timers.size, 0, 'timeout must not immediately retry a possibly ongoing server write');
        const count = h.requests.length;
        upload.resolve(response({ status: 200, body: '' }));
        await drain();
        assert.equal(h.requests.length, count, 'no verification or local snapshot write after timeout');
        assert.equal(h.api.getStatus().lastSuccessAt, undefined);
    });
}

test('continuous mutations stop after three attempts and reuse the debounce timer', async () => {
    const h = harness();
    let reads = 0;
    h.context.loadScheduleAll = async () => { reads++; h.api.markDirty('schedule-updated'); return []; };
    const result = await h.api.publishNow({ automatic: true });
    assert.equal(result.stale, true);
    assert.equal(reads, 3);
    assert.equal(h.api.isRunning(), false);
    assert.equal(h.timers.size, 1);
    assert.equal([...h.timers.values()][0].ms, 30000);
    h.context.loadScheduleAll = async () => [];
    await h.advance(30000);
    assert.equal(h.api.isRunning(), false);
    assert.ok(h.api.getStatus().lastSuccessAt);
    assert.equal(h.timers.size, 0);
});

test('all attempts share a deadline instead of restarting the timeout on each retry', async () => {
    const h = harness();
    let reads = 0;
    h.context.loadScheduleAll = () => {
        reads++;
        return new Promise((resolve) => h.context.setTimeout(() => {
            h.api.markDirty('schedule-updated');
            resolve([]);
        }, 70000));
    };
    const job = h.api.publishNow({ automatic: true });
    await drain();
    await h.advance(180000);
    assert.equal((await job).ok, false);
    assert.equal(reads, 3);
    assert.equal(h.api.isRunning(), false);
    assert.equal(h.publisher.debounceTimer, null);
    h.context.loadScheduleAll = async () => [];
});

test('queued mutations refresh task dates while unchanged content still skips the upload', async () => {
    const h = harness({ settings: { icsIncludeTaskDates: true } });
    await h.api.publishNow({ force: true });
    const putsBefore = h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT').length;
    h.taskReads.length = 0;
    h.context.tmQueryCalendarTaskDateEvents = async (start, end, options) => {
        h.taskReads.push(options);
        if (h.taskReads.length === 1) h.api.markDirty('task-list-updated');
        return [];
    };
    const result = await h.api.publishNow({ automatic: true, source: 'schedule-updated' });
    assert.equal(h.taskReads.length, 2);
    assert.equal(h.taskReads[0].forceFresh, false);
    assert.equal(h.taskReads[1].forceFresh, true);
    assert.equal(h.taskReads[1].fastFirst, false);
    assert.equal(result.skipped, true);
    const putsAfter = h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT').length;
    assert.equal(putsAfter, putsBefore);
});

test('switching to manual stops automatic follow-ups and still accepts an explicit manual request', async () => {
    const read = deferred();
    const h = harness();
    h.context.loadScheduleAll = () => read.promise;
    const auto = h.api.publishNow({ automatic: true });
    await drain();
    h.api.markDirty('task-list-updated');
    h.settings.icsPublishMode = 'manual';
    h.api.reconcile();
    assert.equal(h.publisher.pendingRequest, null);
    read.resolve([]);
    await auto;
    assert.equal(h.requests.filter((r) => r.url === '/api/network/forwardProxy').length, 0);
    assert.equal(h.timers.size, 0);
    assert.equal((await h.api.publishNow({ force: true, interactive: true })).skipped, false);
    assert.equal(h.notices.at(-1).kind, 'success');
});

test('an explicit request queued immediately after start is not lost or downgraded by automatic changes', async () => {
    const h = harness();
    const first = h.api.publishNow({ automatic: true });
    const manual = h.api.publishNow({ force: true, interactive: true, source: 'topbar' });
    h.api.markDirty('task-list-updated');
    assert.equal(h.publisher.pendingRequest.automatic, false);
    assert.equal(h.publisher.pendingRequest.force, true);
    await Promise.all([first, manual]);
    assert.equal(h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT').length, 2);
    assert.equal(h.notices.at(-1).kind, 'success');
});

test('normal remote verification failures report their stage and release the publisher', async () => {
    const h = harness({ fetch: (url, init, next) => {
        if (url === '/api/network/forwardProxy' && JSON.parse(init.body).method === 'GET') {
            return response({ status: 200, body: 'old-content' });
        }
        return next(url, init);
    } });
    const job = h.api.publishNow({ force: true, interactive: true });
    await drain();
    await h.advance(1200);
    const result = await job;
    assert.equal(result.ok, false);
    assert.match(result.error, /校验远端 ICS/);
    assert.equal(h.api.isRunning(), false);
    assert.equal(h.api.getStatus().lastSuccessAt, undefined);
    assert.equal(h.notices.at(-1).kind, 'error');
    assert.equal(h.timers.size, 0);
});

test('unchanged filter refreshes do not invalidate any publication attempt', async () => {
    const h = harness({ settings: { icsIncludeTaskDates: true } });
    h.bind();
    h.context.tmQueryCalendarTaskDateEvents = async () => {
        h.taskReads.push({});
        h.dispatch('tm:filtered-tasks-updated');
        return [];
    };
    const result = await h.api.publishNow({ force: true, interactive: true });
    assert.equal(result.skipped, false);
    assert.equal(h.taskReads.length, 1);
    assert.equal(h.notices.some((notice) => notice.kind === 'warning'), false);
    assert.equal(h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT').length, 1);
    h.context.tmQueryCalendarTaskDateEvents = async (start, end, options) => { h.taskReads.push(options); return []; };
    await h.advance(30000);
    assert.equal(h.taskReads.at(-1).forceFresh, true);
    assert.equal(h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT').length, 1);
    assert.equal(h.timers.size, 0);
});

test('ICS labels checked dates, hides future check-ins and retains ordinary future tasks', async () => {
    const h = harness({ settings: { icsIncludeTaskDates: true } });
    const rows = [
        { id: 'checkin:habit:2026-09-26', title: 'Past habit', start: '2026-09-26', endExclusive: '2026-09-27', checkin: true },
        { id: 'checkin:habit:2026-09-27', title: 'Today habit', start: '2026-09-27', endExclusive: '2026-09-28', checkin: true },
        { id: 'checkin:habit:2026-09-28', title: 'Future habit', start: '2026-09-28', endExclusive: '2026-09-29', checkin: true, checkinFuture: true },
        { id: 'checkin:checked:2026-09-27', title: 'Checked habit', start: '2026-09-27', endExclusive: '2026-09-28', checkin: true, done: true },
        { id: 'ordinary', title: 'Future ordinary task', start: '2026-09-28', endExclusive: '2026-09-29' },
    ];
    h.context.tmQueryCalendarTaskDateEvents = async (start, end, options) => {
        h.taskReads.push(options);
        return rows;
    };
    const result = await h.api.publishNow({ force: true });
    assert.equal(result.skipped, false);
    assert.equal(result.eventCount, 4);
    const uploaded = () => {
        const put = h.requests.filter(request => request.url === '/api/network/forwardProxy' && JSON.parse(request.init.body).method === 'PUT').at(-1);
        return Buffer.from(JSON.parse(put.init.body).payload, 'base64').toString('utf8');
    };
    assert.match(uploaded(), /SUMMARY:Today habit/);
    assert.match(uploaded(), /SUMMARY:Past habit/);
    assert.match(uploaded(), /SUMMARY:Future ordinary task/);
    assert.doesNotMatch(uploaded(), /SUMMARY:Future habit/);
    assert.match(uploaded(), /SUMMARY:Checked habit（已打卡）/);
    const ordinaryUid = uploaded().split('BEGIN:VEVENT').find(event => event.includes('SUMMARY:Future ordinary task')).match(/UID:([^\r\n]+)/)[1];
    const todayUid = uploaded().split('BEGIN:VEVENT').find(event => event.includes('SUMMARY:Today habit')).match(/UID:([^\r\n]+)/)[1];

    // A cached future flag must not hide a date after midnight.
    await h.advance(12 * 60 * 60 * 1000 + 1);
    rows[1].done = true;
    const next = await h.api.publishNow({ force: true, source: 'day-boundary' });
    assert.equal(next.skipped, false);
    assert.equal(next.eventCount, 5);
    assert.match(uploaded(), /SUMMARY:Future habit/);
    assert.match(uploaded(), /SUMMARY:Today habit（已打卡）/);
    assert.match(uploaded(), /SUMMARY:Checked habit（已打卡）/);
    assert.ok(uploaded().split('BEGIN:VEVENT').find(event => event.includes('SUMMARY:Today habit')).includes(`UID:${todayUid}`), 'checking a day updates the existing event');
    assert.ok(uploaded().includes(`UID:${ordinaryUid}`), 'ordinary event identity stays stable');
    assert.equal(h.taskReads.at(-1).forceFresh, true);
    rows[1].done = false;
    await h.api.publishNow({ force: true });
    assert.match(uploaded(), /SUMMARY:Today habit\r\n/);
    assert.doesNotMatch(uploaded(), /SUMMARY:Today habit（已打卡）/);
    assert.ok(uploaded().split('BEGIN:VEVENT').find(event => event.includes('SUMMARY:Today habit')).includes(`UID:${todayUid}`), 'undo keeps the date and event identity');
});

test('checked reminder occurrences keep their event without an alarm and undo restores the normal title', async () => {
    const h = harness({ settings: { icsIncludeTomatoReminders: true } });
    let checked = true;
    h.context.siyuan.plugins = [{ name: 'siyuan-plugin-docktomato' }];
    h.context.__tomatoReminder = { version: 2, listOccurrences: async () => ({ occurrences: [{
        blockId: 'habit', occurrenceKey: '2026-09-27:18:00', startAt: Date.parse('2026-09-27T18:00:00Z'),
        title: 'Habit reminder', checkin: true, completed: checked,
    }] }) };
    const uploaded = () => {
        const put = h.requests.filter(request => request.url === '/api/network/forwardProxy' && JSON.parse(request.init.body).method === 'PUT').at(-1);
        return Buffer.from(JSON.parse(put.init.body).payload, 'base64').toString('utf8');
    };
    assert.equal((await h.api.publishNow({ force: true })).eventCount, 1);
    assert.match(uploaded(), /SUMMARY:Habit reminder（已打卡）/);
    assert.doesNotMatch(uploaded(), /BEGIN:VALARM/);
    const uid = uploaded().match(/UID:([^\r\n]+)/)[1];
    checked = false;
    assert.equal((await h.api.publishNow({ force: true })).eventCount, 1);
    assert.match(uploaded(), /SUMMARY:Habit reminder\r\n/);
    assert.doesNotMatch(uploaded(), /已打卡/);
    assert.match(uploaded(), /BEGIN:VALARM/);
    assert.ok(uploaded().includes(`UID:${uid}`));
});

function enableAllSubscriptionSources(h) {
    Object.assign(h.settings, {
        icsExcludeCompletedSchedules: true,
        icsIncludeTaskDates: true,
        icsIncludeTaskNotes: true,
        icsIncludeTomatoReminders: true,
        icsIncludeCustomHolidays: true,
        customHolidayOverrides: { '2026-09-28': { type: 'holiday', name: 'Personal holiday' } },
        scheduleReminderEnabled: true,
        scheduleReminderWechatEnabled: true,
        scheduleReminderDefaultMode: 15,
    });
    const schedules = [
        { id: 'schedule-1', title: 'Meeting', taskId: 'task-1', note: 'Schedule note', start: '2026-09-28T10:00:00Z', end: '2026-09-28T11:00:00Z' },
        { id: 'schedule-done', title: 'Completed meeting', done: true, start: '2026-09-28T12:00:00Z', end: '2026-09-28T13:00:00Z' },
    ];
    const scheduleReads = [];
    Object.assign(h.context, {
        loadScheduleAll: async (options) => { scheduleReads.push(options); return schedules; },
        toMs: (value) => Date.parse(value),
        isAllDayRange: () => false,
        getScheduleLinkedTaskId: (item) => item.taskId || '',
        getScheduleLinkedBlockId: (item) => item.blockId || '',
        normalizeCalendarScheduleTitleText: (title, fallback) => title || fallback,
        collectScheduleOccurrencesInRange: (item) => [{ startMs: Date.parse(item.start), endMs: Date.parse(item.end) }],
        isScheduleOccurrenceDone: (item) => item.done === true,
        tmReadCalendarScheduleTasks: async () => new Map(),
        tmIsTaskDone: () => null,
        getScheduleCompletionTaskId: (item) => item.taskId || '',
        isScheduleCompletionIndependent: (item) => item.completionMode === 'independent',
        getScheduleRepeatType: () => 'none',
        isVirtualRecurringTaskScheduleItem: () => false,
        getScheduleSingleCompletionDone: (item) => item.scheduleDone ?? item.done === true,
        isCalendarTaskRecurringSnapshot: () => false,
        getCalendarTaskSnapshotById: () => null,
        __tmCalendarAllTasksCache: { tasks: [{ id: 'task-1', remark: 'Task note' }] },
        normalizeCalendarCustomHolidayOverrides: (value) => value || {},
        getCalendarCustomHolidaySignature: (value) => JSON.stringify(value || {}),
        tmQueryCalendarTaskDateEvents: async (start, end, options) => {
            h.taskReads.push(options);
            return [{ id: 'task-1', title: 'Dated task', start: '2026-09-28', endExclusive: '2026-09-29' }];
        },
        __tomatoReminder: { version: 2, listOccurrences: async () => ({ occurrences: [{
            blockId: 'task-1', occurrenceKey: '2026-09-28:09:00', title: 'Tomato reminder', startAt: Date.parse('2026-09-28T09:00:00Z'),
        }] }) },
    });
    h.context.siyuan.plugins = [{ name: 'siyuan-plugin-docktomato' }];
    return { schedules, scheduleReads };
}

for (const stage of ['schedule-read', 'tomato-read', 'webdav-upload', 'local-snapshot']) {
    test(`all subscription options tolerate sync completion during ${stage}`, async () => {
        let syncing = true;
        const h = harness({ fetch: (url, init, next) => {
            if (syncing && ((stage === 'webdav-upload' && url === '/api/network/forwardProxy' && JSON.parse(init.body).method === 'PUT')
                || (stage === 'local-snapshot' && url === '/api/file/putFile'))) h.sync();
            return next(url, init);
        } });
        const { scheduleReads } = enableAllSubscriptionSources(h);
        h.bind();
        const loadSchedules = h.context.loadScheduleAll;
        h.context.loadScheduleAll = async (options) => {
            if (syncing && stage === 'schedule-read') h.sync();
            return loadSchedules(options);
        };
        const listOccurrences = h.context.__tomatoReminder.listOccurrences;
        h.context.__tomatoReminder.listOccurrences = async () => {
            if (syncing && stage === 'tomato-read') h.sync();
            return listOccurrences();
        };
        const result = await h.api.publishNow({ force: true, interactive: true });
        assert.equal(result.skipped, false);
        assert.equal(result.eventCount, 4);
        assert.equal(scheduleReads.length, 1, 'sync completion must not consume publication retries');
        assert.equal(h.notices.some((notice) => notice.kind === 'warning'), false);
        const puts = () => h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT');
        assert.equal(puts().length, 1);
        const ics = Buffer.from(JSON.parse(puts()[0].init.body).payload, 'base64').toString('utf8');
        for (const text of ['Meeting', 'Schedule note', 'Task note', 'Dated task', 'Tomato reminder', 'Personal holiday', 'BEGIN:VALARM']) {
            assert.ok(ics.includes(text), text);
        }
        assert.doesNotMatch(ics, /Completed meeting/);
        syncing = false;
        await h.advance(30000);
        assert.equal(scheduleReads.length, 2, 'coalesced sync notifications must recheck source content');
        assert.ok(scheduleReads.every((options) => options?.force === true), 'sync rechecks must bypass the local schedule shadow');
        assert.equal(puts().length, 1, 'unchanged reminder bookkeeping must not upload another ICS');
        assert.equal(h.timers.size, 0);
    });
}

test('a remote schedule change during upload is included by the deferred sync check', async () => {
    const upload = deferred();
    let uploads = 0;
    const h = harness({ fetch: async (url, init, next) => {
        if (url === '/api/network/forwardProxy' && JSON.parse(init.body).method === 'PUT' && ++uploads === 1) await upload.promise;
        return next(url, init);
    } });
    const { schedules } = enableAllSubscriptionSources(h);
    h.bind();
    const job = h.api.publishNow({ force: true, interactive: true });
    await drain();
    assert.equal(uploads, 1);
    schedules[0] = { ...schedules[0], title: 'Synced meeting', start: '2026-09-28T14:00:00Z', end: '2026-09-28T15:00:00Z' };
    h.sync();
    upload.resolve();
    assert.equal((await job).skipped, false);
    assert.equal(uploads, 1, 'sync completion must defer the content check until after this publication');
    await h.advance(30000);
    const puts = h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT');
    assert.equal(puts.length, 2);
    const latest = Buffer.from(JSON.parse(puts.at(-1).init.body).payload, 'base64').toString('utf8');
    assert.match(latest, /SUMMARY:Synced meeting/);
    assert.match(latest, /DTSTART;TZID=Asia\/Shanghai:20260928T220000/);
    assert.equal(h.timers.size, 0);
});

test('the first sync completion during a manual publication releases startup without invalidating it', async () => {
    const h = harness();
    h.publisher.bound = false;
    h.context.bindCalendarSubscriptionPublisher();
    h.context.loadScheduleAll = async () => { h.sync(); return []; };
    const result = await h.api.publishNow({ force: true, interactive: true });
    assert.equal(result.skipped, false);
    assert.equal(h.publisher.startupPending, false);
    assert.equal(h.publisher.startupTimer, null);
    assert.equal(h.notices.some((notice) => notice.kind === 'warning'), false);
    h.settings.icsPublishMode = 'manual';
    h.api.reconcile();
    assert.equal(h.timers.size, 0);
});

test('schedule exclusion alone observes task completion and undo without enabling task dates', async () => {
    const h = harness({ settings: { icsExcludeCompletedSchedules: true } });
    const { schedules } = enableAllSubscriptionSources(h);
    Object.assign(h.settings, { icsIncludeTaskDates: false, icsIncludeTaskNotes: false, icsIncludeTomatoReminders: false, icsIncludeCustomHolidays: false });
    schedules.push({ ...schedules[0], id: 'second' },
        { ...schedules[0], id: 'independent', title: 'Separate', taskId: 'task-2', completionMode: 'independent' });
    const support = fs.readFileSync(path.join(__dirname, '..', 'src/task-horizon/main/render/48-render-calendar-support-runtime.js'), 'utf8');
    vm.runInContext(support.slice(support.indexOf('    window.tmReadCalendarScheduleTasks ='), support.indexOf('    window.tmUpdateTaskDates =')), h.context);
    let done = false;
    const reads = [];
    Object.assign(h.context, {
        API: { getTasksByIds: async ids => { reads.push(Array.from(ids)); return [{ id: 'task-1', done }]; } },
        __tmNormalizeCalendarTaskRows: rows => rows,
        __tmGetCalendarFlatTaskByIdSync: () => ({ done: !done }), // stale view
        __tmIsCalendarTaskDoneSync: task => task.done,
    });
    const uploaded = () => {
        const put = h.requests.findLast(r => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT');
        return Buffer.from(JSON.parse(put.init.body).payload, 'base64').toString('utf8');
    };
    h.bind();
    await h.api.publishNow({ force: true });
    assert.match(uploaded(), /SUMMARY:Meeting/);
    const initial = h.publisher.dirtySeq;
    done = true;
    h.dispatch('task-horizon:task-completed');
    assert.equal(h.publisher.dirtySeq, initial + 1);
    await h.advance(30000);
    assert.doesNotMatch(uploaded(), /SUMMARY:Meeting/);
    assert.match(uploaded(), /SUMMARY:Separate/);
    done = false;
    h.mutate({ phase: 'commit', type: 'setDone', patch: { done: false } });
    assert.equal(h.publisher.dirtySeq, initial + 2);
    h.mutate({ phase: 'commit', type: 'taskPatch', patch: { title: 'Rename' } });
    assert.equal(h.publisher.dirtySeq, initial + 2, 'unrelated edits do not republish schedules');
    await h.advance(30000);
    assert.match(uploaded(), /SUMMARY:Meeting/);
    assert.deepEqual(reads, [['task-1'], ['task-1'], ['task-1']]);
    assert.equal(h.taskReads.length, 0);
    h.settings.icsExcludeCompletedSchedules = false;
    h.dispatch('task-horizon:task-completed');
    h.mutate({ phase: 'commit', type: 'setDone' });
    assert.equal(h.publisher.dirtySeq, initial + 2);
});

test('unavailable linked task state must not replace a successful subscription', async () => {
    const h = harness();
    enableAllSubscriptionSources(h);
    const first = await h.api.publishNow({ force: true });
    assert.equal(first.eventCount, 4);
    const puts = () => h.requests.filter(r => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT');
    h.context.tmReadCalendarScheduleTasks = async () => { throw new Error('task read failed'); };
    assert.equal((await h.api.publishNow({ force: true })).ok, false);
    delete h.context.tmReadCalendarScheduleTasks;
    assert.equal((await h.api.publishNow({ force: true })).ok, false);
    assert.equal(puts().length, 1);
    h.settings.icsExcludeCompletedSchedules = false;
    assert.equal((await h.api.publishNow({ force: true })).eventCount, 5);
});

test('real task mutations invalidate the old snapshot and publish the latest task date', async () => {
    const h = harness({ settings: { icsIncludeTaskDates: true } });
    h.bind();
    h.context.tmQueryCalendarTaskDateEvents = async (start, end, options) => {
        h.taskReads.push(options);
        if (h.taskReads.length === 1) {
            h.mutate({ type: 'taskPatch', phase: 'commit', taskId: 'task-1', patch: { startDate: '2026-09-28' } });
            return [{ id: 'task-1', title: 'Old date', start: '2026-09-27', endExclusive: '2026-09-28' }];
        }
        return [{ id: 'task-1', title: 'New date', start: '2026-09-28', endExclusive: '2026-09-29' }];
    };
    const result = await h.api.publishNow({ force: true, interactive: true });
    assert.equal(result.skipped, false);
    assert.equal(h.taskReads.length, 2);
    assert.equal(h.taskReads[1].forceFresh, true);
    const puts = h.requests.filter((r) => r.url === '/api/network/forwardProxy' && JSON.parse(r.init.body).method === 'PUT');
    assert.equal(puts.length, 1);
    const ics = Buffer.from(JSON.parse(puts[0].init.body).payload, 'base64').toString('utf8');
    assert.match(ics, /DTSTART;VALUE=DATE:20260928/);
    assert.doesNotMatch(ics, /Old date/);
    h.settings.icsPublishMode = 'manual';
    h.api.reconcile();
    assert.equal(h.mutationListeners.size, 0);
});

for (const shape of ['bom', 'object-envelope', 'text-envelope', 'content-envelope', 'setting-named-content']) {
    test(`settings reader accepts ${shape} without losing synchronized settings`, async () => {
        const shared = { calendarIcsEnabled: true, calendarIcsCalendarName: 'Synced calendar' };
        let raw = JSON.stringify(shared);
        if (shape === 'bom') raw = '\uFEFF' + raw;
        if (shape === 'object-envelope') raw = JSON.stringify({ code: 0, msg: '', data: shared });
        if (shape === 'text-envelope') raw = JSON.stringify({ code: 0, msg: '', data: raw });
        if (shape === 'content-envelope') raw = JSON.stringify({ code: 0, msg: '', data: { content: raw } });
        if (shape === 'setting-named-content') raw = JSON.stringify({ ...shared, content: 'ordinary setting', data: 'another setting' });
        const h = harness({ fetch: (url, init, next) => url === '/api/file/getFile'
            ? { ...response(), text: async () => raw } : next(url, init) });
        const result = await h.api.publishNow({ force: true });
        assert.equal(result.skipped, false);
        assert.equal(h.settings.icsCalendarName, 'Synced calendar');
    });
}

test('transient incomplete settings are retried once before publication', async () => {
    let reads = 0;
    const h = harness({ fetch: (url, init, next) => {
        if (url === '/api/file/getFile' && ++reads === 1) return { ...response(), text: async () => '{' };
        return next(url, init);
    } });
    const job = h.api.publishNow({ force: true });
    await drain();
    await h.advance(220);
    assert.equal((await job).skipped, false);
    assert.equal(reads, 2);
});

for (const [kind, settingsResponse, expected] of [
    ['missing', { ok: true, status: 202, text: async () => '{"code":404,"msg":"missing"}' }, /尚未同步/],
    ['forbidden', { ok: false, status: 403 }, /HTTP 403/],
    ['corrupt', { ok: true, status: 200, text: async () => '{"calendarIcsEnabled":' }, /JSON 格式不完整/],
    ['empty', { ok: true, status: 200, text: async () => '{}' }, /缺少日历 ICS 配置/],
]) {
    test(`${kind} settings report the cause and never upload with cached credentials`, async () => {
        const h = harness({ fetch: (url, init, next) => url === '/api/file/getFile' ? settingsResponse : next(url, init) });
        const job = h.api.publishNow({ force: true });
        await drain();
        await h.advance(220);
        const result = await job;
        assert.equal(result.ok, false);
        assert.match(result.error, expected);
        assert.equal(h.requests.length, 2);
        assert.equal(h.api.isRunning(), false);
        assert.equal(h.timers.size, 0);
    });
}

test('a synchronized disabled setting prevents publication', async () => {
    const h = harness({ fetch: (url, init, next) => url === '/api/file/getFile'
        ? { ...response(), text: async () => '{"calendarIcsEnabled":false}' } : next(url, init) });
    const result = await h.api.publishNow({ force: true });
    assert.equal(result.stale, true);
    assert.equal(h.settings.icsEnabled, false);
    assert.equal(h.requests.length, 1);
});

test('publication waits for an existing settings save before reading the file', async () => {
    const saved = deferred();
    const h = harness();
    h.state.settingsStore.saving = true;
    h.state.settingsStore.saveNow = () => saved.promise;
    const job = h.api.publishNow({ force: true });
    await drain();
    assert.equal(h.requests.length, 0);
    h.state.settingsStore.saving = false;
    saved.resolve();
    assert.equal((await job).skipped, false);
});

test('publication refreshes synchronized group selection and membership before resolving its scope', async () => {
    const shared = { calendarIcsEnabled: true, calendarIcsScope: 'selected', calendarIcsDocGroupIds: ['new-group'],
        docGroups: [{ id: 'new-group', docs: [{ id: 'new-document' }] }] };
    const h = harness({ settings: { icsScope: 'selected', icsDocGroupIds: ['old-group'] },
        fetch: (url, init, next) => url === '/api/file/getFile'
            ? { ...response(), text: async () => JSON.stringify(shared) } : next(url, init) });
    h.state.settingsStore.data.docGroups = [{ id: 'old-group', docs: [] }];
    h.context.tmResolveCalendarSubscriptionScope = async ids => {
        assert.deepEqual(Array.from(ids), ['new-group']);
        assert.equal(h.state.settingsStore.data.docGroups[0].docs[0].id, 'new-document');
        return { groupIds: ['new-group'], docIds: [], blockDocIds: {} };
    };
    assert.equal((await h.api.publishNow({ force: true })).skipped, false);
});

test('incomplete synchronized scope settings never produce an unrestricted upload', async () => {
    const h = harness({ settings: { icsScope: 'selected', icsDocGroupIds: ['work'] },
        fetch: (url, init, next) => url === '/api/file/getFile'
            ? { ...response(), text: async () => JSON.stringify({ calendarIcsEnabled: true, calendarIcsScope: 'selected' }) } : next(url, init) });
    const result = await h.api.publishNow({ force: true });
    assert.equal(result.ok, false);
    assert.match(result.error, /配置不完整/);
    assert.equal(h.requests.length, 1);
});

test('group membership and task moves invalidate scoped publication even without task date synchronization', () => {
    const h = harness({ settings: { icsScope: 'selected' } });
    h.bind();
    const seq = h.publisher.dirtySeq;
    h.dispatch('tm:doc-groups-updated');
    assert.equal(h.publisher.dirtySeq, seq + 1);
    h.mutate({ type: 'moveTask', phase: 'commit' });
    assert.equal(h.publisher.dirtySeq, seq + 2);
    h.context.unbindCalendarSubscriptionPublisher();
    h.dispatch('tm:doc-groups-updated');
    assert.equal(h.publisher.dirtySeq, seq + 2);
});

for (const provider of ['webdav', 'chain']) {
    for (const failure of ['kernel-timeout', 'lost-response']) {
        test(`${provider} ${failure} stops queued uploads and marks the result unconfirmed`, async () => {
            let uploads = 0;
            let h;
            h = harness({ settings: { icsProvider: provider }, fetch: (url, init, next) => {
                if (url === '/api/asset/uploadCloudByAssetsPaths'
                    || (url === '/api/network/forwardProxy' && JSON.parse(init.body).method === 'PUT')) {
                    uploads++;
                    h.api.markDirty('task-list-updated');
                    if (failure === 'lost-response') throw new TypeError('Failed to fetch');
                    return { ...response(), json: async () => ({ code: -1, msg: 'context deadline exceeded' }) };
                }
                return next(url, init);
            } });
            const result = await h.api.publishNow({ automatic: true });
            assert.equal(result.ok, false);
            assert.match(result.error, /结果未确认/);
            assert.equal(uploads, 1);
            assert.equal(h.timers.size, 0);
            assert.equal(h.publisher.pendingRequest, null);
            assert.equal(h.api.getStatus().lastSuccessAt, undefined);
        });
    }
}
