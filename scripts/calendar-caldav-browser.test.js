'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const resources = new Map();
const requests = [];
let rejectMethod = '';
let version = 0, incomplete = false, conflict = false, lostAck = false;
const escapeXML = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const multi = body => `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${body}</d:multistatus>`;
const row = (href, properties, status = '200 OK') => `<d:response><d:href>${escapeXML(href)}</d:href><d:propstat><d:prop>${properties}</d:prop><d:status>HTTP/1.1 ${status}</d:status></d:propstat></d:response>`;
function dav(request) {
    const target = new URL(request.url).pathname;
    const headers = Object.assign({}, ...request.headers);
    const body = Buffer.from(request.payload, 'base64').toString('utf8');
    requests.push({ method: request.method, target, headers, body });
    assert.equal(headers.Authorization, `Basic ${Buffer.from('fixture-user:fixture-password').toString('base64')}`);
    assert.equal(request.payloadEncoding, 'base64');
    if (request.method === rejectMethod) return { code: 0, data: { status: 400, body: '<html>private detail</html>' } };
    let status = 200, result = '';
    if (request.method === 'PROPFIND') {
        status = 207;
        if (target === '/dav/') result = multi(row(target, '<d:current-user-principal><d:href>/principal/</d:href></d:current-user-principal>'));
        else if (target === '/principal/') result = multi(row(target, '<c:calendar-home-set><d:href>/calendars/</d:href></c:calendar-home-set>'));
        else result = multi(['main', 'readonly', 'todo'].map(name => row(`/calendars/${name}/`, `<d:resourcetype><d:collection/><c:calendar/></d:resourcetype><d:displayname>${name}</d:displayname><c:supported-calendar-component-set><c:comp name="${name === 'todo' ? 'VTODO' : 'VEVENT'}"/></c:supported-calendar-component-set><d:current-user-privilege-set><d:privilege><d:${name === 'readonly' ? 'read' : 'write'}/></d:privilege></d:current-user-privilege-set>`)).join(''));
    } else if (request.method === 'REPORT') {
        assert.match(body, /calendar-query/);
        result = multi([...resources].map(([href, item]) => row(href, `<d:getetag>${escapeXML(item.etag)}</d:getetag><c:calendar-data>${escapeXML(item.ics)}</c:calendar-data>`)).join('')
            + (incomplete ? row('/calendars/main/missing.ics', '<c:calendar-data/>', '404 Not Found') : ''));
        status = 207;
    } else if (request.method === 'PUT') {
        assert.equal(request.contentType, 'text/calendar; charset=utf-8');
        assert.match(body, /BEGIN:VCALENDAR\r\n/);
        assert.equal((body.match(/BEGIN:VEVENT/g) || []).length, 1);
        const previous = resources.get(target);
        if ((headers['If-None-Match'] === '*' && previous) || (headers['If-Match'] && headers['If-Match'] !== previous?.etag) || conflict) status = 412;
        else {
            resources.set(target, { ics: body, etag: `"${++version}"` });
            status = previous ? 204 : 201;
            if (lostAck) { lostAck = false; status = 599; }
        }
    } else if (request.method === 'DELETE') {
        const previous = resources.get(target);
        assert.ok(headers['If-Match'], 'deletion must be conditional');
        if (!previous) status = 404;
        else if (headers['If-Match'] !== previous.etag) status = 412;
        else { resources.delete(target); status = 204; }
    } else throw new Error(`Unexpected method ${request.method}`);
    return { code: 0, data: { status, body: result, headers: {} } };
}
const server = http.createServer(async (req, res) => {
    if (req.url === '/api/network/forwardProxy') {
        let body = '';
        for await (const chunk of req) body += chunk;
        try { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(dav(JSON.parse(body)))); }
        catch (error) { res.statusCode = 500; res.end(String(error.stack)); }
    } else { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body></body>'); }
});
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    try {
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'calendar-subscription-core.js'), 'utf8') });
        await page.evaluate(() => {
            window.store = { data: { calendarIcsEnabled: false, calendarCaldav: { enabled: true, url: `${location.origin}/dav/`,
                username: 'fixture-user', password: 'fixture-password', calendarUrl: `${location.origin}/calendars/main/`, namespace: 'fixture-owner', mode: 'manual' } },
                saveDirty: false,
                async saveNow() { if (this.saveDirty) await this.flushSave(); },
                async flushSave() {
                    if (!this.saveDirty) return;
                    window.diskCaldav = structuredClone(this.data.calendarCaldav);
                    this.saveDirty = false;
                },
            };
            window.diskCaldav = structuredClone(store.data.calendarCaldav);
            window.events = [
                { uidSeed: 'task-date:a', source: 'task', title: '全天任务', allDay: true, startDate: '2026-11-03', endDate: '2026-11-04' },
                { uidSeed: 'schedule:b:100', caldavKey: 'schedule:b:single', source: 'schedule', title: '会议', description: '中文备注\n第二行', startAt: Date.UTC(2026, 10, 3, 1), endAt: Date.UTC(2026, 10, 3, 2), alarm: { trigger: '-PT15M' } },
            ];
            window.sourceFailure = false;
            window.statusUpdates = [];
            window.notifications = [];
            window.host = {
                getStore: () => store,
                statusChanged: () => statusUpdates.push(__tmCalendarCaldav.isRunning()),
                notify: (message, kind) => notifications.push({ message, kind }),
                async collect() { if (sourceFailure) throw new Error('fixture read failure'); return { events, calendarName: 'Fixture' }; },
                request: (url, method, options, run) => run.wait('', async signal => {
                    const response = await fetch('/api/network/forwardProxy', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url, method, contentType: options.contentType, payloadEncoding: 'base64',
                            payload: btoa(Array.from(new TextEncoder().encode(options.body), byte => String.fromCharCode(byte)).join('')),
                            headers: [{ Authorization: options.authorization }, ...Object.entries(options.headers).map(([key, value]) => ({ [key]: value }))] }) });
                    if (!response.ok) throw new Error(await response.text());
                    return (await response.json()).data;
                }),
            };
            __tmCalendarCaldav.configure(host);
            window.upload = () => __tmCalendarCaldav.uploadNow();
        });
        const discovered = await page.evaluate(() => __tmCalendarCaldav.discover());
        assert.deepEqual(discovered.map(item => item.name), ['main'], 'discovery follows principal/home and excludes todo-only and read-only calendars');
        for (const [method, stage] of [['REPORT', '读取日程'], ['PUT', '新建日程']]) {
            rejectMethod = method;
            const beforeRejection = requests.length;
            assert.equal(await page.evaluate(() => upload().catch(error => error.status)), 400);
            const { lastError, counts } = await page.evaluate(() => __tmCalendarCaldav.getStatus());
            assert.ok(lastError.includes(stage) && lastError.includes(method) && lastError.includes('HTTP 400'), lastError);
            assert.doesNotMatch(lastError, /private detail|fixture-user|fixture-password|\.ics/);
            assert.equal(counts, null);
            assert.deepEqual(requests.slice(beforeRejection).map(r => r.method), method === 'PUT' ? ['REPORT', 'PUT'] : ['REPORT'],
                'a rejected request stops the upload without retries or cleanup');
            assert.equal(resources.size, 0);
        }
        rejectMethod = '';
        resources.set('/calendars/main/foreign.ics', { etag: '"foreign"', ics: 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:foreign\r\nSUMMARY:Personal\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n' });
        assert.deepEqual(await page.evaluate(() => upload()), { created: 2, updated: 0, deleted: 0, unchanged: 0 });
        assert.equal(resources.size, 3);
        const original = [...resources].find(([, item]) => item.ics.includes('SUMMARY:会议'));
        assert.ok(original);
        assert.match(original[1].ics, /DESCRIPTION:中文备注\\n第二行/);
        assert.match(original[1].ics, /TRIGGER:-PT15M/);
        assert.match(original[1].ics, /X-TASK-HORIZON-OWNER:fixture-owner\r\nX-TASK-HORIZON-KEY:[a-f0-9]+\r\nBEGIN:VALARM\r\n/);
        assert.match(original[1].ics, /END:VALARM\r\nEND:VEVENT\r\n/);
        assert.deepEqual(await page.evaluate(() => upload()), { created: 0, updated: 0, deleted: 0, unchanged: 2 });
        assert.deepEqual(await page.evaluate(() => __tmCalendarCaldav.uploadNow({ interactive: true })), { created: 0, updated: 0, deleted: 0, unchanged: 2 });
        assert.equal(await page.evaluate(() => notifications.at(-1).kind), 'success');
        assert.equal(await page.evaluate(() => statusUpdates.includes(true) && statusUpdates.at(-1) === false), true, 'headless uploads notify the shared topbar when starting and finishing');
        await page.evaluate(() => { events[1].startAt += 3600000; events[1].endAt += 3600000; events[1].uidSeed = 'schedule:b:200'; events[1].title = '改期会议'; });
        assert.deepEqual(await page.evaluate(() => upload()), { created: 0, updated: 1, deleted: 0, unchanged: 1 });
        assert.ok(resources.get(original[0]).ics.includes('SUMMARY:改期会议'), 'rescheduling preserves the resource URL');
        assert.equal(resources.get(original[0]).ics.match(/UID:(.*)/)[1], original[1].ics.match(/UID:(.*)/)[1], 'rescheduling preserves UID');
        await page.evaluate(() => events.shift());
        assert.deepEqual(await page.evaluate(() => upload()), { created: 0, updated: 0, deleted: 1, unchanged: 1 });
        assert.ok(resources.has('/calendars/main/foreign.ics'), 'foreign events survive cleanup');
        incomplete = true;
        const beforeIncomplete = requests.length;
        assert.equal(await page.evaluate(() => upload().then(() => '', error => error.code)), 'incompleteResponse');
        assert.deepEqual(requests.slice(beforeIncomplete).map(item => item.method), ['REPORT'], 'incomplete multistatus performs no writes');
        incomplete = false;
        conflict = true;
        await page.evaluate(() => { events[0].title = 'Local edit'; });
        assert.equal(await page.evaluate(() => __tmCalendarCaldav.uploadNow({ interactive: true }).then(() => 0, error => error.status)), 412);
        assert.equal(await page.evaluate(() => notifications.at(-1).kind), 'error');
        assert.match(await page.evaluate(() => notifications.at(-1).message), /更新日程.*PUT.*HTTP 412/);
        assert.ok(!requests.some(item => item.method === 'PUT' && !item.headers['If-Match'] && !item.headers['If-None-Match']), 'conflicts never trigger unconditional PUT');
        conflict = false;
        lostAck = true;
        const beforeLost = requests.filter(item => item.method === 'PUT').length;
        assert.equal(await page.evaluate(() => upload().then(() => 0, error => error.status)), 599);
        assert.deepEqual(await page.evaluate(() => upload()), { created: 0, updated: 0, deleted: 0, unchanged: 1 });
        assert.equal(requests.filter(item => item.method === 'PUT').length, beforeLost + 1, 'retry reconciles a lost acknowledgement instead of creating or writing again');
        await page.evaluate(() => { sourceFailure = true; });
        const beforeFailure = requests.length;
        assert.equal(await page.evaluate(() => upload().then(() => false, () => true)), true);
        assert.equal(requests.length, beforeFailure, 'source failure never reaches remote deletion');
        await page.evaluate(() => {
            sourceFailure = false;
            host.collect = () => new Promise(resolve => { window.releaseSource = () => resolve({ events, calendarName: 'Fixture' }); });
            window.pendingUpload = upload().then(() => '', error => error.code);
        });
        await page.waitForFunction(() => typeof releaseSource === 'function');
        assert.equal(await page.evaluate(() => __tmCalendarCaldav.isRunning()), true);
        await page.evaluate(() => { __tmCalendarCaldav.markDirty(); releaseSource(); });
        assert.equal(await page.evaluate(() => pendingUpload), 'changed', 'a changed snapshot cannot publish or delete');
        assert.equal(await page.evaluate(() => __tmCalendarCaldav.isRunning()), false);
        await page.evaluate(() => {
            host.collect = async () => ({ events, calendarName: 'Fixture' });
            store.data.calendarCaldav.mode = 'auto'; store.data.calendarCaldav.writerDevice = 'another-device';
            __tmCalendarCaldav.reconcile();
        });
        assert.equal(await page.evaluate(() => __tmCalendarCaldav.automatic()), false, 'synced config does not enable automatic uploads on a second device');
        await page.evaluate(() => {
            document.body.innerHTML = __tmCalendarCaldav.renderSettings(store);
            window.binding = new AbortController();
            __tmCalendarCaldav.bind(document.body, store, binding.signal);
            store.saveTimer = setTimeout(() => { void store.flushSave(); }, 60000);
        });
        assert.equal(await page.locator('[data-tm-caldav-field="mode"]').inputValue(), 'manual');
        assert.equal(await page.locator('[data-tm-caldav-field="password"]').getAttribute('type'), 'password');
        await page.locator('[data-tm-caldav-field="url"]').fill(`${new URL(page.url()).origin}/dav/`);
        await page.locator('[data-tm-caldav-field="url"]').dispatchEvent('change');
        assert.equal(await page.evaluate(() => store.data.calendarCaldav.calendarUrl), '', 'changing a connection clears the old target');
        assert.equal(await page.evaluate(() => diskCaldav.calendarUrl), '', 'a clean settings store must persist the cleared target');
        assert.equal(await page.evaluate(() => store.saveTimer), null, 'immediate persistence clears the pending debounce');
        await page.locator('[data-tm-caldav-action="discover"]').click();
        await page.waitForFunction(() => store.data.calendarCaldav.calendarUrl.endsWith('/main/'));
        assert.equal(await page.locator('[data-tm-caldav-field="calendarUrl"]').inputValue(), discovered[0].url);
        assert.equal(await page.evaluate(() => diskCaldav.calendarUrl), discovered[0].url, 'the discovered target is persisted');
        await page.locator('[data-tm-caldav-field="mode"]').selectOption('auto');
        assert.equal(await page.evaluate(() => diskCaldav.mode), 'auto', 'automatic mode is persisted');
        await page.evaluate(() => {
            store.data.calendarCaldav = structuredClone(diskCaldav);
            __tmCalendarCaldav.reconcile();
        });
        assert.equal(await page.evaluate(() => __tmCalendarCaldav.automatic()), true);
        await page.evaluate(() => {
            window.rechecks = 0;
            host.collect = () => {
                const snapshot = { events, calendarName: 'Fixture' };
                if (++rechecks > 1) return snapshot;
                return new Promise(resolve => { window.releaseSource = () => resolve(snapshot); });
            };
            window.pendingUpload = upload();
        });
        await page.waitForFunction(() => rechecks === 1);
        await page.evaluate(() => {
            __tmCalendarCaldav.scheduleContentCheck();
            __tmCalendarCaldav.scheduleContentCheck();
            releaseSource();
        });
        assert.deepEqual(await page.evaluate(() => pendingUpload), { created: 0, updated: 0, deleted: 0, unchanged: 1 });
        await page.waitForFunction(() => rechecks === 2 && !__tmCalendarCaldav.isRunning());
        await page.evaluate(() => { __tmCalendarCaldav.cleanup(); });
        assert.equal(await page.evaluate(() => __tmCalendarCaldav.automatic()), false);
        const rebuild = page.locator('[data-tm-caldav-field="dingTalkRebuild"]');
        assert.equal(await rebuild.isVisible(), false);
        await page.evaluate(() => {
            store.data.calendarCaldav.mode = 'manual';
            store.data.calendarCaldav.calendarUrl = 'https://calendar.dingtalk.com/dav/fixture/primary/';
            document.body.innerHTML = __tmCalendarCaldav.renderSettings(store);
        });
        assert.equal(await rebuild.isVisible(), true);
        assert.equal(await rebuild.isChecked(), true, 'DingTalk defaults to compatibility updates');
        await rebuild.uncheck();
        assert.equal(await page.evaluate(() => diskCaldav.dingTalkRebuild), false);
        await page.evaluate(() => { document.body.innerHTML = __tmCalendarCaldav.renderSettings(store); });
        assert.equal(await rebuild.isChecked(), false, 'an explicit opt-out persists');
        await page.evaluate(() => {
            const select = document.querySelector('[data-tm-caldav-field="calendarUrl"]');
            select.add(new Option('second', 'https://calendar.dingtalk.com/dav/fixture/second/'));
            select.selectedIndex = 1;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        assert.equal(await rebuild.isChecked(), true);
        assert.equal(await page.evaluate(() => diskCaldav.dingTalkRebuild), true);
        await page.locator('[data-tm-caldav-field="username"]').fill('other');
        await page.locator('[data-tm-caldav-field="username"]').dispatchEvent('change');
        assert.equal(await page.evaluate(() => diskCaldav.dingTalkRebuild), undefined, 'switching accounts clears the old preference');
        assert.equal(await rebuild.isVisible(), false);
        const confirmations = [];
        page.on('dialog', async dialog => {
            confirmations.push(dialog.message());
            if (confirmations.length === 2) await dialog.accept();
            else await dialog.dismiss();
        });
        // Offline provider fixture: all I/O is handled by this in-memory transport.
        const dingTalk = await page.evaluate(async () => {
            const core = window.__tmCalendarSubscriptionCore;
            const target = 'https://calendar.dingtalk.com/dav/fixture/primary/';
            const range = { startAt: Date.UTC(2026, 10, 1), endAt: Date.UTC(2026, 11, 1) };
            const event = { uidSeed: 's', title: 'Test', startAt: Date.UTC(2026, 10, 3, 1) };
            const make = (owner, events = [event]) => core.caldav.resources({ events }, owner, core, undefined, target);
            const desired = await make('owner');
            const changed = await make('owner', [{ ...event, title: 'New', description: 'Edited', startAt: event.startAt + 600000 }]);
            const resources = new Map(), writes = [], counts = [], reports = [], methods = [];
            let version = 0, mode, stale, activate;
            const uidOf = ics => ics.match(/^UID:(.+)$/m)[1];
            const seed = ics => {
                const uid = uidOf(ics);
                const data = ics.replace(/^(?:CATEGORIES|X-TASK-HORIZON-[A-Z]+):.*\r\n/gm, '')
                    .replace('END:VEVENT', 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Test\r\nTRIGGER:-PT15M\r\nEND:VALARM\r\nEND:VEVENT');
                resources.set(uid, { ics: data, etag: `"v${++version}"` });
                return uid;
            };
            const original = [...desired.values()][0].ics, uid = uidOf(original);
            const foreign = seed([...(await make('other')).values()][0].ics);
            const transport = async (url, method, { body, headers }) => {
                methods.push(method);
                if (method === 'REPORT') {
                    const ids = Array.from(body.matchAll(/<d:href>\/dav\/fixture\/primary\/([\da-f-]+)<\/d:href>/g), m => m[1]);
                    const metadata = !body.includes('<c:calendar-data/>');
                    if (metadata && !body.includes('<c:time-range start="20261101T000000Z" end="20261201T000000Z"/>')) throw Error('wrong range');
                    if (!metadata && (!ids.length || ids.length > 50 || !body.includes('calendar-multiget'))) throw Error('unexpected full read');
                    reports.push(metadata ? 'index' : ids);
                    const rows = (metadata ? [...resources.keys()] : ids).map(key => {
                        if (mode === 'partial') return '';
                        const item = resources.get(key);
                        const href = `<d:href>/dav/fixture/primary/${key}</d:href>`;
                        if (!item) return `<d:response>${href}<d:status>HTTP/1.1 404</d:status></d:response>`;
                        const data = metadata ? '' : `<c:calendar-data>${item.ics.replaceAll('\r', '&#13;')}</c:calendar-data>`;
                        return `<d:response>${href}<d:propstat><d:prop><d:getetag>${item.etag}</d:getetag>${data}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
                    }).reverse().join('');
                    return { status: 207, body: `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${rows}</d:multistatus>` };
                }
                const name = url.slice(target.length), prev = resources.get(name);
                if (method === 'GET') {
                    if (!prev || mode === 'missingGet') return { status: 404 };
                    const extra = mode === 'invite' ? 'ATTENDEE:mailto:other@example.org\r\n' : mode === 'repeat' ? 'RRULE:FREQ=WEEKLY\r\n' : '';
                    return { status: 200, headers: { Etag: [prev.etag] }, body: prev.ics.replace('END:VEVENT',
                        `ORGANIZER:mailto:self@example.org\r\nATTENDEE:mailto:self@example.org\r\n${extra}END:VEVENT`) };
                }
                if (name === foreign || name === foreign + '.ics') throw Error('foreign event touched');
                writes.push([method, name, headers]);
                if (headers['If-Match']) {
                    if (headers['If-Match'] !== prev?.etag) return { status: 412 };
                    if (method === 'DELETE') {
                        if (mode === 'conflict') return { status: 412 };
                        if (mode === 'delete404') return { status: 404 };
                        resources.delete(name);
                    } else {
                        if (uidOf(body) !== name) throw Error('changed UID on native PUT');
                        if (mode !== 'noop') seed(body);
                    }
                    return { status: 204, headers: { Etag: [`W/${resources.get(name)?.etag || prev.etag}`] } };
                }
                if (method !== 'PUT' || headers['If-None-Match'] !== '*' || name !== uidOf(body) + '.ics') throw Error('unsafe request');
                if (mode === 'fail' || resources.has(uidOf(body))) return { status: 412 };
                if (mode === 'ambiguous') return { status: 204 };
                if (mode === 'delay') activate = () => seed(body);
                else seed(body);
                if (mode === 'cancel') stale = true;
                if (mode === 'race') resources.get(uid).etag = '"another-version"';
                return { status: mode === 'lost' ? 599 : 201 };
            };
            const client = core.caldav.createClient({ url: target }, transport);
            const sync = async (items, behavior = '', rebuild, extra = {}) => {
                mode = behavior;
                stale = false;
                const start = writes.length, reads = reports.length, offset = methods.length;
                const result = await core.caldav.upload(client, target, 'owner', items, () => {
                    if (stale) throw core.caldav.fail('changed');
                }, status => counts.push(status), range, { ...extra, dingTalkRebuild: rebuild })
                    .catch(error => error.status || error.code);
                return { result, methods: methods.slice(offset), writes: writes.slice(start), reports: reports.slice(reads) };
            };
            const missingRange = await client.list(target, 'owner').catch(error => error.code);
            const ambiguousCreate = await sync(desired, 'ambiguous');
            const created = await sync(desired);
            const unchanged = await sync(desired);
            const obsolete = seed([...(await make('owner', [{ ...event, uidSeed: 'outdated' }])).values()][0].ics);
            const before = counts.length;
            const noop = await sync(changed, 'noop', false);
            const falseCounts = counts.slice(before);
            const declined = await sync(desired, '', true, { confirmOrphan: () => false });
            const repaired = await sync(desired, '', true, { confirmOrphan: body => uidOf(body) === obsolete });
            const native = await sync(changed, '', false);
            const partial = await sync(desired, 'partial');
            const protectedCases = {};
            for (const behavior of ['invite', 'repeat', 'missingGet', 'fail', 'ambiguous', 'cancel', 'race', 'conflict']) {
                for (const key of resources.keys()) if (key !== foreign) resources.delete(key);
                for (const name of Object.keys(localStorage)) if (name.startsWith('tm-caldav-index-v1:')) localStorage.removeItem(name);
                seed(original);
                const initial = await sync(desired);
                if (initial.result.unchanged !== 1) throw Error(`reset failed: ${initial.result}`);
                const attempt = await sync(changed, behavior, true);
                protectedCases[behavior] = [attempt.result, attempt.writes.map(w => w[0]), resources.has(uid)];
            }
            const disabled = await sync(changed, '', false);
            const mismatched = await sync(desired, '', true);
            const resumed = await sync(changed, '', true);
            const replaced = await sync(desired, 'delay', true);
            const stable = await sync(desired, '', true);
            const earlyDelete = await sync(new Map());
            const earlyEdit = await sync(changed);
            activate();
            const lost = await sync(changed, 'lost', true);
            const retried = await sync(changed, '', true);
            const third = await sync(desired, '', true);
            for (const name of Object.keys(localStorage)) if (name.startsWith('tm-caldav-index-v1:')) localStorage.removeItem(name);
            const upgrade = await sync(desired, '', true, { importExisting: true });
            const refusedDelete = await sync(new Map(), 'delete404');
            const queuedRepair = await sync(new Map(), '', true, { confirmOrphan: () => { throw Error('already tracked'); } });
            const deleted = await sync(new Map());
            // Exercise the manual-mode timer with an index from the early v6 build.
            const runtime = window.__tmCalendarCaldav;
            const cfg = { enabled: true, mode: 'manual', calendarUrl: target, namespace: 'owner', url: target };
            let snapshot = [event], missing, retry;
            const realTimer = window.setTimeout;
            window.setTimeout = (fn, ms, ...rest) => {
                if (ms !== 75000) return realTimer(fn, ms, ...rest);
                retry = fn;
                return -1;
            };
            runtime.configure({ getStore: () => ({ data: { calendarCaldav: cfg } }), collect: async () => ({ events: snapshot, range }),
                request: async (url, method, opts) => {
                    if (method === 'PUT') {
                        missing = opts.body;
                        return { status: 201 };
                    }
                    if (method === 'REPORT') {
                        const result = resources.get(uid);
                        const status = result ? `<d:propstat><d:prop><d:getetag>${result.etag}</d:getetag><c:calendar-data>${result.ics}</c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>` : '<d:status>HTTP/1.1 404</d:status>';
                        return { status: 207, body: `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:response><d:href>${target}${uid}</d:href>${status}</d:response></d:multistatus>` };
                    }
                    if (method === 'GET') return { status: 200, body: resources.get(uid).ics, headers: { ETag: resources.get(uid).etag } };
                    if (method !== 'DELETE' || url !== target + uid || opts.headers['If-Match'] !== resources.get(uid).etag) throw Error('unexpected retry write');
                    resources.delete(uid);
                    return { status: 204 };
                } });
            const pendingTests = [];
            for (const restore of [true, false]) {
                await runtime.uploadNow();
                const storageKey = Object.keys(localStorage).find(name => name.startsWith('tm-caldav-index-v1:'));
                const entries = JSON.parse(localStorage.getItem(storageKey));
                // Each scenario starts with the same transient multiget miss.
                if (resources.has(uid)) { missing = original; resources.delete(uid); }
                entries[0][1].length = 2;
                localStorage.setItem(storageKey, JSON.stringify(entries));
                snapshot = [];
                const error = await runtime.uploadNow().catch(e => e.code);
                const kept = JSON.parse(localStorage.getItem(storageKey)).length;
                if (missing) seed(missing);
                missing = null;
                snapshot = restore ? [event] : [{ ...event, uidSeed: 'unsynced' }];
                retry();
                while (runtime.isRunning()) await new Promise(resolve => realTimer(resolve, 0));
                const after = JSON.parse(localStorage.getItem(storageKey));
                pendingTests.push([error, kept, resources.has(uid), runtime.getStatus().counts?.deleted, !!missing, after[0]?.[1]?.[3] ?? 0]);
            }
            runtime.cleanup();
            window.setTimeout = realTimer;
            // A genuinely absent event requires a second miss and a separate GET, even on the next manual upload.
            await sync(desired);
            resources.delete(uid);
            const firstMiss = await sync(new Map());
            const immediateMiss = await sync(new Map());
            const now = Date.now;
            Date.now = () => now() + 75001;
            const confirmedMissing = await sync(new Map());
            Date.now = now;
            const cleared = await sync(new Map());
            const misses = [firstMiss, immediateMiss, confirmedMissing, cleared].map(run => [run.result.deleted ?? run.result, run.methods]);
            // Use the actual repair button and dialogs against an untracked event from an older build.
            seed(original);
            binding.abort();
            const repairStore = { data: { calendarCaldav: cfg } };
            runtime.configure({ getStore: () => repairStore, collect: async () => ({ events: [], range }), request: transport });
            document.body.innerHTML = runtime.renderSettings(repairStore);
            const controller = new AbortController();
            runtime.bind(document.body, repairStore, controller.signal);
            const repairUi = [];
            for (let n = 0; n < 2; n++) {
                const offset = writes.length;
                document.querySelector('[data-tm-caldav-action="repair"]').click();
                while (runtime.isRunning()) await new Promise(resolve => realTimer(resolve, 0));
                repairUi.push([resources.has(uid), writes.slice(offset).map(w => w[0]), runtime.getStatus().counts?.deleted]);
            }
            controller.abort();
            runtime.cleanup();
            const many = Array.from({ length: 1000 }, (_, n) => ({ ...event, uidSeed: `scale:${n}` }));
            const batch = await make('owner', many);
            const first = await sync(batch);
            const repeat = await sync(batch);
            many[521].title = 'Just one change';
            const single = await sync(await make('owner', many));
            const sizes = [first, repeat, single].map(run => [run.result, run.writes.length, run.reports.map(ids => ids.length)]);
            const singleUid = [...batch.values()][521].name.slice(0, -4);
            const replacementUid = single.writes[0][1].slice(0, -4);
            const targeted = single.reports.every(ids => ids.every(id => id === singleUid || id === replacementUid))
                && single.writes[1][1] === singleUid;
            return { uid, missingRange, ambiguousCreate, created, unchanged, noop, falseCounts, native, protectedCases, disabled, mismatched, earlyDelete, earlyEdit,
                resumed, replaced, stable, lost, retried, third, partial, upgrade, declined, repaired, refusedDelete, queuedRepair, pendingTests, misses, repairUi, deleted, sizes, targeted, onlyForeign: resources.size === 1001 && resources.has(foreign) };
        });
        assert.equal(dingTalk.missingRange, 'incompleteResponse');
        assert.equal(dingTalk.ambiguousCreate.result, 'dingTalkUnconfirmed');
        assert.deepEqual(dingTalk.ambiguousCreate.methods, ['PUT']);
        assert.equal(dingTalk.created.result.created, 1);
        assert.deepEqual(dingTalk.created.reports, []);
        assert.deepEqual(dingTalk.unchanged.reports, []);
        assert.equal(dingTalk.partial.result, 'incompleteResponse');
        assert.deepEqual(dingTalk.partial.writes, []);
        assert.deepEqual(dingTalk.declined.writes, []);
        assert.equal(dingTalk.repaired.result.deleted, 1);
        assert.deepEqual(dingTalk.repaired.methods, ['REPORT', 'REPORT', 'GET', 'DELETE']);
        assert.equal(dingTalk.refusedDelete.result, 'dingTalkDeletePending');
        assert.deepEqual(dingTalk.queuedRepair.methods, ['REPORT'], 'manual repair must not interfere with pending deletions');
        assert.deepEqual(dingTalk.pendingTests, [
            ['dingTalkDeleteScheduled', 1, true, 0, false, 0],
            ['dingTalkDeleteScheduled', 1, false, 1, false, 0],
        ], 'retry only still-missing schedules without publishing unrelated local changes');
        assert.deepEqual(dingTalk.misses, [
            ['dingTalkDeletePending', ['REPORT']], ['dingTalkDeletePending', ['REPORT']],
            [0, ['REPORT', 'GET']], [0, []],
        ], 'only forget an absent item after two spaced misses and a GET 404');
        assert.equal(confirmations.length, 2);
        for (const text of confirmations) assert.match(text, /Test\n.*2026/);
        assert.deepEqual(dingTalk.repairUi, [[true, [], 0], [false, ['DELETE'], 1]]);
        assert.equal(dingTalk.upgrade.result.unchanged, 1);
        assert.equal(dingTalk.upgrade.reports[0], 'index');
        assert.deepEqual(dingTalk.upgrade.writes, []);
        assert.deepEqual(dingTalk.sizes, [
            [{ created: 1000, updated: 0, deleted: 0, unchanged: 0 }, 1000, []],
            [{ created: 0, updated: 0, deleted: 0, unchanged: 1000 }, 0, []],
            [{ created: 0, updated: 1, deleted: 0, unchanged: 999 }, 2, [1]],
        ]);
        assert.equal(dingTalk.targeted, true);
        assert.deepEqual(dingTalk.created.writes, [['PUT', `${dingTalk.uid}.ics`, { 'If-None-Match': '*' }]]);
        assert.equal(dingTalk.unchanged.result.unchanged, 1);
        assert.equal(dingTalk.noop.result, 'dingTalkUnconfirmed');
        assert.deepEqual(dingTalk.falseCounts, [], 'an unchanged 204 cannot count as successful or trigger cleanup');
        assert.deepEqual(dingTalk.noop.writes, [['PUT', dingTalk.uid, { 'If-Match': '"v2"' }]]);
        assert.equal(dingTalk.native.result.updated, 1);
        assert.deepEqual(dingTalk.native.methods, ['REPORT', 'PUT']);
        assert.deepEqual(dingTalk.noop.methods, ['REPORT', 'PUT']);
        assert.deepEqual(dingTalk.deleted.methods, ['REPORT', 'GET', 'DELETE']);
        assert.deepEqual(dingTalk.protectedCases, {
            invite: ['dingTalkProtected', [], true], repeat: ['dingTalkProtected', [], true],
            missingGet: [404, [], true], fail: [412, ['PUT'], true], ambiguous: ['dingTalkUnconfirmed', ['PUT'], true],
            cancel: ['changed', ['PUT'], true], race: [412, ['PUT', 'DELETE'], true],
            conflict: [412, ['PUT', 'DELETE'], true],
        });
        for (const conflict of [dingTalk.disabled, dingTalk.mismatched]) {
            assert.equal(conflict.result, 'dingTalkConflict');
            assert.deepEqual(conflict.writes, []);
        }
        for (const recovery of [dingTalk.resumed, dingTalk.retried]) {
            assert.equal(recovery.result.updated, 1);
            assert.deepEqual(recovery.writes.map(w => w[0]), ['DELETE'], 'recover the verified pair without a second create');
        }
        assert.equal(dingTalk.lost.result, 599);
        assert.deepEqual(dingTalk.stable.methods, [], 'a 201 is committed even before the new event is visible');
        assert.equal(dingTalk.earlyDelete.result, 'dingTalkDeletePending');
        assert.deepEqual(dingTalk.earlyDelete.methods, ['REPORT']);
        assert.equal(dingTalk.earlyEdit.result, 'dingTalkNotVisible');
        assert.deepEqual(dingTalk.earlyEdit.methods, ['REPORT'], 'a missing event is never polled or recreated');
        for (const result of [dingTalk.replaced, dingTalk.third]) {
            assert.equal(result.result.updated, 1);
            assert.deepEqual(result.methods, ['REPORT', 'GET', 'PUT', 'DELETE'], 'no readback after PUT or DELETE');
            assert.deepEqual(result.writes.map(w => w[0]), ['PUT', 'DELETE']);
            assert.notEqual(result.writes[0][1], result.writes[1][1] + '.ics');
        }
        assert.equal(dingTalk.stable.result.unchanged, 1);
        assert.deepEqual(dingTalk.stable.writes, []);
        assert.equal(dingTalk.deleted.result.deleted, 1);
        assert.equal(dingTalk.onlyForeign, true);
        assert.deepEqual(errors, []);
        console.log('CalDAV browser behavior passed: discovery, Unicode/alarms, create/update/delete, stable identity, dedupe, partial reads, conflicts, lost responses, stale snapshots, device isolation and settings.');
    } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
