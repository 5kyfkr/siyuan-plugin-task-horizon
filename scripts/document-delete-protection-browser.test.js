'use strict';

// Exercise the production fetch guard and shared document picker with isolated note data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'src/task-horizon/main', file), 'utf8');
function section(source, from, to) {
    const start = source.indexOf(from), end = source.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start, from);
    return source.slice(start, end);
}
const services = read('20-api-and-runtime-services.js');
const dialogs = read('30-dialogs-and-ui-foundation.js');
const create = read('task-runtime/53b-task-create-and-quick-add-runtime.js');
const nativeHooks = read('shell/72-shell-entrances-and-native-doc-hooks.js').replace(/\r\n/g, '\n');
const protectionSource = nativeHooks.slice(nativeHooks.indexOf('    (function __tmInitDocumentDeleteProtection() {'));
assert.ok(protectionSource.startsWith('    (function __tmInitDocumentDeleteProtection() {'));
const production = [
    section(services, '    const __tmModalStack = [];', '    function __tmGetTodayDateKey('),
    section(dialogs, '    function showConfirm(', '    function __tmNormalizeDurationInputValue('),
    section(dialogs, '    function __tmNormalizeLucideIconName(', '    function __tmRenderInlineIcon('),
    section(create, '    window.tmQuickAddOpenDocPicker =', '    window.tmQuickAddUseDefaultDoc ='),
    protectionSource,
].join('\n');
const [source, child, inbox, other, second] = ['source1', 'child01', 'inbox01', 'other01', 'source2']
    .map(name => `20261225000000-${name}`);
const ids = { source, child, inbox, other, second };
const prompt = '#tm-document-delete-protection';
const englishMessages = require('../i18n/en.json');

async function assertPromptLayout(page) {
    const layout = await page.locator(`${prompt} .tm-prompt-box`).evaluate(box => ({
        rect: box.getBoundingClientRect().toJSON(),
        viewport: { width: innerWidth, height: innerHeight },
        touchSized: matchMedia('(max-width: 520px), (pointer: coarse)').matches,
        padding: parseFloat(getComputedStyle(box).paddingTop),
        overflow: box.scrollWidth - box.clientWidth,
        buttons: [...box.querySelectorAll('button')].map(button => ({
            rect: button.getBoundingClientRect().toJSON(),
            overflow: button.scrollWidth - button.clientWidth,
            fontSize: parseFloat(getComputedStyle(button).fontSize),
            minHeight: parseFloat(getComputedStyle(button).minHeight),
        })),
    }));
    const { rect, viewport } = layout;
    assert.ok(rect.width <= 420 && rect.x >= 0 && rect.right <= viewport.width + 1);
    assert.equal(layout.padding, 16);
    assert.ok(rect.y >= 0 && rect.bottom <= viewport.height + 1);
    assert.ok(layout.overflow <= 1, 'the dialog has no horizontal overflow');
    for (const [index, button] of layout.buttons.entries()) {
        assert.ok(button.rect.x >= rect.x && button.rect.right <= rect.right + 1);
        const minHeight = layout.touchSized ? 44 : index === 0 ? 36 : 32;
        assert.equal(button.minHeight, minHeight);
        assert.ok(button.rect.height >= minHeight && button.fontSize >= (layout.touchSized ? 14 : 13));
        assert.ok(button.overflow <= 1, 'button labels fit without clipping');
    }
}

async function setup(page, options = {}) {
    await page.goto('http://task-horizon.test/');
    await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
    await page.addStyleTag({ content: 'body{margin:0;font:14px system-ui}*{animation:none!important}' });
    await page.evaluate(({ ids, options }) => {
        document.documentElement.setAttribute('data-theme-mode', options.dark ? 'dark' : 'light');
        window.fixture = { ...ids, options, calls: [], moves: [], notices: [], reads: 0, scopeReads: 0 };
        const docs = [ids.source, ids.child, ids.inbox, ids.other, ids.second]
            .map((id, index) => ({ id, name: index === 2 && options.longName
                ? '项目资料与长期计划 / '.repeat(16) : ['Source', 'Child', 'Inbox', 'Destination', 'Second source'][index] }));
        window.SettingsStore = { data: {
            protectTasksBeforeDocumentDelete: options.enabled !== false,
            newTaskDocId: Object.hasOwn(options, 'inboxDocId') ? options.inboxDocId
                : options.noInbox ? '' : (options.deletedInbox ? ids.child : ids.inbox),
            docGroups: [{ id: 'work', name: 'Work', docs: [ids.source, ids.child, ids.other] }],
            quickAddLastLocation: Object.hasOwn(options, 'lastLocation') ? options.lastLocation
                : { mode: 'doc', docId: options.deletedLast ? ids.child : ids.other },
        } };
        window.state = { allDocuments: docs, taskTree: [] };
        window.tasks = options.empty ? [] : [
            { id: 'parent', root_id: ids.source },
            { id: 'nested', root_id: ids.source, parent_task_id: 'parent' },
            { id: 'completed-child', root_id: ids.source, parent_task_id: 'parent', done: true },
            { id: 'completed-parent', root_id: ids.source, done: true },
            { id: 'unfinished-child', root_id: ids.source, parent_task_id: 'completed-parent' },
            { id: 'subdoc-task', root_id: ids.child },
            { id: 'second-task', root_id: ids.second },
        ];
        if (options.completedOnly) tasks.forEach(task => { task.done = true; });
        if (options.singleCompleted) window.tasks = [{ id: 'completed-task', root_id: ids.source, done: true }];
        if (options.completedSubdocOnly) window.tasks = [{ id: 'completed-subdoc-task', root_id: ids.child, done: true }];
        window.hint = (message, kind) => fixture.notices.push({ message, kind });
        window.esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
        window.__tmEscAttr = window.esc;
        window.__tmIsTaskDoneEffective = task => !!task.done;
        window.__tmResolveQuickAddDocName = id => docs.find(doc => doc.id === id)?.name || id || 'Choose a document';
        window.__tmGetQuickAddLastLocation = () => SettingsStore.data.quickAddLastLocation;
        window.__tmGetQuickAddRecentDocs = () => docs.slice(0, 4);
        window.__tmRenderDocIcon = () => '';
        window.__tmApplyPopupOpenAnimation = () => {};
        window.__tmGetGroupSourceEntries = group => group.docs;
        window.__tmResolveDocGroupName = group => group.name;
        window.__tmGetDocTabKeepIds = () => ({ direct: new Set(docs.map(doc => doc.id)), automatic: new Set() });
        window.resolveDocIdsFromGroups = async () => docs.map(doc => doc.id);
        window.__tmFillDocHasTasksMap = async () => {};
        window.__tmEnsureDocTabMetadata = async () => {};
        window.__tmFindKnownDocById = (entries, id) => entries.find(doc => doc.id === id);
        window.__tmRememberQuickAddLocation = (mode, docId) => { fixture.remembered = { mode, docId }; };
        window.__tmRefreshQuickAddCustomFieldScope = async () => {};
        window.tmQuickAddRenderMeta = () => {};
        window.API = {
            call: async (url, body) => {
                fixture.calls.push({ url, body });
                if (url.endsWith('/getPathByID')) {
                    const id = body.id === 'block-in-source' ? ids.source : body.id;
                    return { code: 0, data: { notebook: 'notebook', path: `/${id}.sy` } };
                }
                if (url === '/api/query/sql') {
                    if (fixture.options.pauseTargetLookup) await new Promise(resolve => { fixture.resumeTargetLookup = resolve; });
                    if (fixture.options.failTargetLookup) throw new Error('Target lookup failed');
                    const id = body.stmt.match(/id = '([^']+)'/)[1];
                    const exists = docs.some(doc => doc.id === id) && !fixture.options.missingDocIds?.includes(id);
                    return { code: 0, data: exists && !fixture.options.invalidTarget ? [{ id }] : [] };
                }
                throw new Error(`Unexpected API ${url}`);
            },
            getSubDocIds: async (id, options) => {
                fixture.calls.push({ url: 'getSubDocIds', id, options });
                if (fixture.options.failScan) throw new Error('Scan failed');
                if (id === ids.source) {
                    fixture.scopeReads++;
                    if ((fixture.options.destinationMovedBefore && fixture.scopeReads > 1)
                        || (fixture.options.destinationMovedAfter && fixture.moves.length)) return [ids.child, ids.inbox];
                }
                return id === ids.source ? [ids.child] : [];
            },
            getTasksByDocuments: async (docIds, limit, options) => {
                fixture.reads++;
                fixture.calls.push({ url: 'getTasksByDocuments', docIds, limit, options });
                if (fixture.options.readFailure) return { readFailure: true, tasks: [] };
                if (fixture.options.stale) return { stale: true, tasks: [] };
                return { tasks: tasks.filter(task => docIds.includes(task.root_id)), limitReached: fixture.options.limitReached ? 1 : 0 };
            },
            getTasksByDocument: async (id, limit, options) => {
                fixture.calls.push({ url: 'verify', id, limit, options });
                if (fixture.options.failedVerification) return { tasks: [] };
                const result = { tasks: tasks.filter(task => task.root_id === id && !(fixture.options.omitCompletedFromVerification && task.done)) };
                if (fixture.options.newTaskDuringMove) tasks.push({ id: 'new-task', root_id: ids.source });
                if (fixture.options.newCompletedTaskDuringMove) tasks.push({ id: 'new-completed-task', root_id: ids.source, done: true });
                return result;
            },
        };
        window.__tmMoveTaskToPlacement = async (taskId, target, placement, options) => {
            fixture.moves.push({ taskId, target, placement, options });
            if (fixture.options.failMove === taskId) throw new Error('Move failed');
            const moved = new Set([taskId]);
            for (let pass = 0; pass < tasks.length; pass++) {
                for (const task of tasks) if (moved.has(task.parent_task_id)) moved.add(task.id);
            }
            for (const task of tasks) if (moved.has(task.id)) task.root_id = target;
        };
        window.originalFetch = window.fetch = async (input, init) => {
            fixture.calls.push({ url: 'delete', input: typeof input === 'string' ? input : input.url || input.href, init });
            return new Response(JSON.stringify({ code: 0, data: null }), { headers: { 'content-type': 'application/json' } });
        };
    }, { ids, options });
    await page.addScriptTag({ content: production });
}

async function startDelete(page, mode = 'single') {
    await page.evaluate(mode => {
        const url = mode === 'bulk' ? '/api/filetree/removeDocs' : mode === 'byId' ? '/api/filetree/removeDocByID' : '/api/filetree/removeDoc';
        const body = mode === 'bulk' ? { paths: [`/notebook/${fixture.source}.sy`, `/notebook/${fixture.second}.sy`] }
            : mode === 'byId' ? { id: 'block-in-source' } : { notebook: 'notebook', path: `/${fixture.source}.sy` };
        const init = { method: 'POST', body: JSON.stringify(body) };
        if (mode === 'abort') {
            window.deletionController = new AbortController();
            init.signal = deletionController.signal;
        }
        const result = mode === 'request' ? fetch(new Request(new URL(url, location.href), init))
            : fetch(url, init);
        window.deletion = result.then(response => response.json()).then(result => ({ result }), error => ({ error: error.name }));
    }, mode);
}
async function startConfirmedDelete(page, id = source, confirm = true) {
    const reads = await page.evaluate(() => fixture.reads);
    await page.evaluate(id => {
        window.deletion = new Promise(resolve => {
            const dialog = document.createElement('div');
            dialog.id = 'host-delete-dialog';
            const confirmButton = document.createElement('button');
            confirmButton.id = 'host-delete-confirm';
            confirmButton.textContent = '删除';
            confirmButton.onclick = () => {
                dialog.remove();
                fetch('/api/filetree/removeDoc', {
                    method: 'POST',
                    body: JSON.stringify({ notebook: 'notebook', path: '/' + id + '.sy' }),
                }).then(response => response.json()).then(result => resolve({ result }), error => resolve({ error: error.name }));
            };
            const cancelButton = document.createElement('button');
            cancelButton.id = 'host-delete-cancel';
            cancelButton.onclick = () => { dialog.remove(); resolve({ canceledByHost: true }); };
            dialog.append(confirmButton, cancelButton);
            document.body.appendChild(dialog);
        });
    }, id);
    assert.equal(await page.locator(prompt).count(), 0, 'the host confirmation comes before the deletion request');
    assert.equal(await page.evaluate(() => fixture.reads), reads, 'no task scan until the host sends a deletion request');
    await page.locator(confirm ? '#host-delete-confirm' : '#host-delete-cancel').click();
}
async function startDeleteById(page, id) {
    await page.evaluate(id => {
        const result = fetch('/api/filetree/removeDocByID', { method: 'POST', body: JSON.stringify({ id }) });
        window.deletion = result.then(response => response.json()).then(result => ({ result }), error => ({ error: error.name }));
    }, id);
}
const deletedCount = page => page.evaluate(() => fixture.calls.filter(call => call.url === 'delete').length);
async function outcome(page, canceled) {
    const result = await page.evaluate(() => deletion);
    assert.deepEqual(result, canceled ? { error: 'AbortError' } : { result: { code: 0, data: null } });
    assert.equal(await deletedCount(page), canceled ? 0 : 1);
}

(async () => {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://task-horizon.test/**', route => route.fulfill({ contentType: 'text/html', body: '<button id="opener">Delete document</button>' }));
    try {
        for (const options of [{ enabled: false }, { empty: true }]) {
            await setup(page, options);
            await startDelete(page);
            await outcome(page, false);
            assert.equal(await page.locator(prompt).count(), 0);
        }
        for (const mode of ['single', 'bulk', 'byId', 'request']) {
            for (const completedOnly of [false, true]) {
                await setup(page, { completedOnly });
                const statuses = await page.evaluate(() => tasks.map(task => ({ id: task.id, done: !!task.done })));
                await startDelete(page, mode);
                await page.locator(prompt).waitFor();
                assert.match(await page.locator(`${prompt} .tm-document-delete-protection-message`).innerText(), mode === 'bulk' ? /7 项/ : /6 项/);
                await page.locator(`${prompt} [data-action="keep"]`).click();
                await outcome(page, false);
                assert.deepEqual(await page.evaluate(() => fixture.moves.map(move => move.taskId)), mode === 'bulk'
                    ? ['parent', 'completed-parent', 'subdoc-task', 'second-task']
                    : ['parent', 'completed-parent', 'subdoc-task']);
                assert.equal(await page.evaluate(() => tasks.find(task => task.id === 'nested').root_id), inbox);
                assert.equal(await page.evaluate(() => tasks.find(task => task.id === 'completed-child').root_id), inbox);
                assert.equal(await page.evaluate(() => tasks.find(task => task.id === 'completed-parent').root_id), inbox);
                assert.deepEqual(await page.evaluate(() => tasks.map(task => ({ id: task.id, done: !!task.done }))), statuses);
                assert.ok(await page.evaluate(() => fixture.calls.filter(call => call.url === 'getTasksByDocuments').every(call => call.options.forceFresh && call.options.ignoreExcludeCompleted)));
                assert.ok(await page.evaluate(() => fixture.calls.filter(call => call.url === 'verify').every(call => call.options.forceFresh && call.options.ignoreExcludeCompleted)));
            }
        }
        for (const options of [{ singleCompleted: true }, { completedSubdocOnly: true }]) {
            await setup(page, options);
            await startDelete(page);
            await page.locator(prompt).waitFor();
            assert.match(await page.locator(`${prompt} .tm-document-delete-protection-message`).innerText(), /1 项/);
            await page.locator(`${prompt} [data-action="keep"]`).click();
            await outcome(page, false);
            assert.deepEqual(await page.evaluate(() => tasks.map(task => ({ root_id: task.root_id, done: task.done }))), [{ root_id: inbox, done: true }]);
        }
        console.log('PASS disabled/empty documents, completed-only and mixed tasks across all deletion endpoints, nested tasks and status preservation');

        for (const [options, expectedTarget] of [
            [{}, inbox],
            [{ noInbox: true }, other],
            [{ noInbox: true, lastLocation: { mode: 'doc', docId: ` ${other} ` } }, other],
            [{ deletedInbox: true }, other],
            [{ missingDocIds: [inbox] }, other],
            [{ inboxDocId: '__dailyNote__' }, other],
            [{ noInbox: true, deletedLast: true }, ''],
            [{ noInbox: true, lastLocation: { mode: 'doc', docId: source } }, ''],
            [{ noInbox: true, lastLocation: null }, ''],
            [{ noInbox: true, lastLocation: { mode: 'dailyNote' } }, ''],
            [{ noInbox: true, lastLocation: { mode: 'doc', docId: 'invalid' } }, ''],
            [{ missingDocIds: [inbox, other] }, ''],
            [{ noInbox: true, missingDocIds: [other] }, ''],
            [{ noInbox: true, lastLocation: { mode: 'doc', docId: '20261225000000-missing' } }, ''],
            [{ failTargetLookup: true }, ''],
        ]) {
            await setup(page, options);
            const original = await page.evaluate(() => JSON.parse(JSON.stringify(SettingsStore.data)));
            await startDelete(page);
            await page.locator(prompt).waitFor();
            assert.equal(await page.locator(`${prompt} [data-action="keep"]`).isEnabled(), !!expectedTarget);
            assert.equal(await page.locator(`${prompt} [data-target-name]`).innerText(), expectedTarget
                ? `转移到 ${expectedTarget === inbox ? 'Inbox' : 'Destination'}` : '选择目标文档');
            if (expectedTarget) {
                await page.locator(`${prompt} [data-action="keep"]`).click();
                await outcome(page, false);
                assert.ok(await page.evaluate(target => fixture.moves.length === 3
                    && fixture.moves.every(move => move.target === target), expectedTarget));
            } else {
                await page.locator(`${prompt} [data-action="cancel"]`).click();
                await outcome(page, true);
                assert.equal(await page.evaluate(() => fixture.moves.length), 0);
            }
            assert.deepEqual(await page.evaluate(() => SettingsStore.data), original, 'default resolution does not change the inbox or quick-add history');
        }
        console.log('PASS inbox priority, last selected document fallback, missing/deleted destinations, daily-note exclusion and lookup failures');

        for (const width of [1000, 390, 320]) {
            await page.setViewportSize({ width, height: 800 });
            await setup(page, { deletedInbox: true, deletedLast: true });
            await startDelete(page);
            await page.locator(prompt).waitFor();
            const promptBox = await page.locator(`${prompt} .tm-prompt-box`).boundingBox();
            assert.ok(promptBox.x >= 0 && promptBox.x + promptBox.width <= width + 1, `protection prompt fits at ${width}px`);
            for (const button of await page.locator(`${prompt} .tm-prompt-buttons button`).all()) {
                const box = await button.boundingBox();
                assert.ok(box.x >= promptBox.x && box.x + box.width <= promptBox.x + promptBox.width, `actions fit at ${width}px`);
            }
            await page.locator(`${prompt} [data-action="target"]`).click();
            const picker = page.locator('.tm-quick-add-modal--doc-picker');
            await picker.waitFor();
            assert.equal(await picker.locator('[data-location="today"]').count(), 0);
            assert.ok(await picker.locator('[data-location="last"]').isDisabled());
            assert.equal(await picker.locator(`[data-doc-id="${source}"], [data-doc-id="${child}"]`).count(), 0);
            await picker.locator('.tm-quick-add-picker__group-toggle').click();
            await picker.locator(`#tmQuickAddDocList [data-doc-id="${other}"]`).waitFor();
            assert.equal(await picker.locator(`[data-doc-id="${source}"], [data-doc-id="${child}"]`).count(), 0);
            assert.ok(await page.evaluate(() => Number(getComputedStyle(state.quickAddDocPicker).zIndex) > Number(getComputedStyle(document.getElementById('tm-document-delete-protection')).zIndex)));
            const box = await picker.locator('.tm-quick-add-picker').boundingBox();
            assert.ok(box.x >= 0 && box.x + box.width <= width + 1, `picker fits at ${width}px`);
            if (width === 390 && process.env.TM_TEST_SCREENSHOTS === '1') {
                await page.screenshot({ path: path.join(root, 'output/document-delete-protection-picker.png') });
            }
            await picker.locator(`#tmQuickAddDocList [data-doc-id="${other}"]`).click();
            assert.match(await page.locator(`${prompt} [data-action="target"]`).innerText(), /Destination/);
            assert.equal(await page.evaluate(() => SettingsStore.data.newTaskDocId), child);
            await page.locator(`${prompt} [data-action="keep"]`).click();
            await outcome(page, false);
            assert.ok(await page.evaluate(() => fixture.moves.every(move => move.target === fixture.other)));
        }
        console.log('PASS shared grouped/recent picker, excluded documents, target changes and desktop/mobile layout');

        for (const [width, height] of [[1000, 800], [390, 844], [320, 568], [844, 390]]) {
            await page.setViewportSize({ width, height });
            for (const dark of [false, true]) {
                for (const english of [false, true]) {
                    await setup(page, { dark });
                    if (english) await page.evaluate(messages => {
                        window.__taskHorizonHostBridge.i18n = window.__taskHorizonHostBridge.i18nRuntime.createI18n(messages, { locale: 'en' });
                        window.__tmT = window.__taskHorizonHostBridge.i18n.t;
                    }, englishMessages);
                    await startDelete(page);
                    await page.locator(prompt).waitFor();
                    await assertPromptLayout(page);
                    assert.equal(await page.locator(`${prompt} .tm-document-delete-protection-icon svg`).count(), 3);
                    const dialog = page.getByRole('dialog');
                    assert.match(await dialog.getAttribute('aria-describedby'), /document-delete-protection-message/);
                    await page.locator(`${prompt} [data-action="keep"]`).focus();
                    await page.keyboard.press('Tab');
                    assert.ok(await page.locator(`${prompt} [data-action="target"]`).evaluate(button => button === document.activeElement));
                    await page.keyboard.press('Shift+Tab');
                    assert.ok(await page.locator(`${prompt} [data-action="keep"]`).evaluate(button => button === document.activeElement));
                    if (process.env.TM_TEST_SCREENSHOTS === '1' && !english && (width === 1000 || width === 390)) {
                        fs.mkdirSync(path.join(root, 'output'), { recursive: true });
                        await page.screenshot({ path: path.join(root, `output/document-delete-protection-${width}-${dark ? 'dark' : 'light'}.png`) });
                    }
                    await page.keyboard.press('Escape');
                    await outcome(page, true);
                }
            }
        }
        await page.setViewportSize({ width: 320, height: 568 });
        await setup(page, { longName: true });
        await startDelete(page);
        await page.locator(prompt).waitFor();
        await assertPromptLayout(page);
        await page.locator(`${prompt} [data-action="cancel"]`).click();
        await outcome(page, true);
        await page.setViewportSize({ width: 1000, height: 800 });
        console.log('PASS light/dark and Chinese/English layouts, long document names, keyboard focus and accessible dialog description');

        await setup(page, { noInbox: true, lastLocation: null });
        await startDelete(page);
        await page.locator(prompt).waitFor();
        assert.ok(await page.locator(`${prompt} [data-action="keep"]`).isDisabled());
        await page.locator(`${prompt} [data-action="target"]`).click();
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.tm-quick-add-modal--doc-picker').count(), 0);
        assert.equal(await page.locator(prompt).count(), 1);
        await page.locator(`${prompt} [data-action="delete"]`).click();
        await outcome(page, false);
        assert.equal(await page.evaluate(() => fixture.moves.length), 0);

        await setup(page, { completedOnly: true });
        await startDelete(page);
        await page.locator(`${prompt} [data-action="delete"]`).click();
        await outcome(page, false);
        assert.equal(await page.evaluate(() => fixture.moves.length), 0);
        assert.ok(await page.evaluate(() => tasks.every(task => task.done)));

        for (const options of [{}, { noInbox: true }, { completedOnly: true }]) {
            await setup(page, options);
            await startDelete(page);
            await page.locator(prompt).waitFor();
            await page.keyboard.press('Escape');
            await outcome(page, true);
        }
        for (const options of [{ failScan: true }, { readFailure: true }, { stale: true }, { limitReached: true }]) {
            await setup(page, options);
            await startDelete(page);
            await outcome(page, true);
        }
        for (const options of [{ invalidTarget: true }, { failMove: 'completed-parent' }, { failedVerification: true }, { newTaskDuringMove: true },
            { omitCompletedFromVerification: true }, { newCompletedTaskDuringMove: true },
            { destinationMovedBefore: true }, { destinationMovedAfter: true }]) {
            await setup(page, options.invalidTarget ? {} : options);
            await startDelete(page);
            if (options.invalidTarget) {
                await page.locator(prompt).waitFor();
                await page.evaluate(() => { fixture.options.invalidTarget = true; });
            }
            await page.locator(`${prompt} [data-action="keep"]`).click();
            await outcome(page, true);
            if (options.failMove) assert.equal(await page.evaluate(() => tasks.find(task => task.id === 'parent').root_id), inbox);
        }
        console.log('PASS direct delete/cancel without inbox, scan/read failures, partial moves, invalid destination and newly added tasks');

        for (const cancelMode of ['abort', 'unload']) {
            await setup(page, { pauseTargetLookup: true });
            await startDelete(page, cancelMode === 'abort' ? 'abort' : 'single');
            await page.waitForFunction(() => typeof fixture.resumeTargetLookup === 'function');
            await page.evaluate(cancelMode => {
                if (cancelMode === 'abort') deletionController.abort();
                else __tmCleanupDocumentDeleteProtection();
                fixture.resumeTargetLookup();
            }, cancelMode);
            await outcome(page, true);
            assert.equal(await page.locator(prompt).count(), 0, 'canceled default lookup does not open a protection prompt');
            assert.equal(await page.evaluate(() => fixture.moves.length), 0);
        }

        await setup(page);
        await startDelete(page);
        await page.locator(`${prompt} [data-action="target"]`).click();
        await page.evaluate(() => __tmCleanupDocumentDeleteProtection());
        await outcome(page, true);
        assert.equal(await page.locator(`${prompt}, .tm-quick-add-modal--doc-picker`).count(), 0);
        assert.ok(await page.evaluate(() => window.fetch === originalFetch));

        await setup(page);
        await startDelete(page, 'abort');
        await page.locator(`${prompt} [data-action="target"]`).click();
        await page.evaluate(() => deletionController.abort());
        await outcome(page, true);
        assert.equal(await page.locator(`${prompt}, .tm-quick-add-modal--doc-picker`).count(), 0);

        await setup(page);
        await startDelete(page);
        await page.locator(prompt).waitFor();
        await page.evaluate(() => document.getElementById('tm-document-delete-protection')?.remove());
        assert.deepEqual(await page.evaluate(() => deletion), { error: 'AbortError' });
        await startDeleteById(page, second);
        await page.locator(prompt).waitFor();
        await page.locator(`${prompt} [data-action="cancel"]`).click();
        assert.deepEqual(await page.evaluate(() => deletion), { error: 'AbortError' });

        await setup(page);
        await startDelete(page);
        await page.locator(prompt).waitFor();
        await page.evaluate(() => {
            window.duplicate = fetch('/api/filetree/removeDoc', { method: 'POST', body: JSON.stringify({ notebook: 'notebook', path: `/${fixture.source}.sy` }) }).catch(error => error.name);
            window.queued = fetch('/api/filetree/removeDocByID', { method: 'POST', body: JSON.stringify({ id: fixture.second }) }).catch(error => error.name);
        });
        assert.equal(await page.evaluate(() => duplicate), 'AbortError');
        assert.equal(await page.locator(prompt).count(), 1);
        await page.locator(`${prompt} [data-action="cancel"]`).click();
        await outcome(page, true);
        await page.locator(prompt).waitFor();
        await page.locator(`${prompt} [data-action="cancel"]`).click();
        assert.equal(await page.evaluate(() => queued), 'AbortError');

        await setup(page);
        await startDelete(page);
        await page.locator(prompt).waitFor();
        await page.locator(`${prompt} [data-action="delete"]`).click();
        await outcome(page, false);
        await startDeleteById(page, second);
        await page.locator(prompt).waitFor();
        assert.match(await page.locator(`${prompt} .tm-document-delete-protection-message`).innerText(), /1 项/);
        await page.locator(`${prompt} [data-action="delete"]`).click();
        assert.deepEqual(await page.evaluate(() => deletion), { result: { code: 0, data: null } });
        assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.url === 'delete').length), 2);

        for (const options of [{ enabled: false }, { empty: true }]) {
            await setup(page, options);
            await startConfirmedDelete(page);
            await outcome(page, false);
            assert.equal(await page.locator(prompt).count(), 0);
        }
        await setup(page);
        await startConfirmedDelete(page, source, false);
        assert.deepEqual(await page.evaluate(() => deletion), { canceledByHost: true });
        assert.equal(await deletedCount(page), 0);
        await startConfirmedDelete(page);
        await page.locator(prompt).waitFor();
        assert.equal(await deletedCount(page), 0, 'the native confirmation never bypasses task protection');
        await page.locator(`${prompt} [data-action="cancel"]`).click();
        await outcome(page, true);
        await startConfirmedDelete(page, second);
        await page.locator(prompt).waitFor();
        await page.locator(`${prompt} [data-action="keep"]`).click();
        await outcome(page, false);
        assert.deepEqual(await page.evaluate(() => fixture.moves.map(move => move.taskId)), ['second-task']);
        await startConfirmedDelete(page);
        await page.locator(prompt).waitFor();
        await page.locator(`${prompt} [data-action="delete"]`).click();
        assert.deepEqual(await page.evaluate(() => deletion), { result: { code: 0, data: null } });
        assert.equal(await deletedCount(page), 2);
        console.log('PASS native confirmation cancellation and repeated confirmed deletions with cancel, move and direct delete');

        await setup(page);
        await page.evaluate(async () => {
            await fetch('http://other-host.test/api/filetree/removeDoc', { method: 'POST' });
            fixture.calls.length = 0;
            state.quickAdd = { docId: fixture.inbox, docMode: 'doc' };
            tmQuickAddOpenDocPicker();
        });
        await page.locator(`.tm-quick-add-picker__recent [data-doc-id="${other}"]`).click();
        assert.equal(await page.evaluate(() => state.quickAdd.docId), other);
        assert.equal(await page.evaluate(() => SettingsStore.data.newTaskDocId), inbox);
        await page.evaluate(() => tmQuickAddOpenDocPicker());
        await page.locator('[data-location="today"]').click();
        assert.equal(await page.evaluate(() => state.quickAdd.docMode), 'dailyNote');
        assert.deepEqual(errors, []);
        console.log('PASS unload cancellation, fetch restoration, duplicate/concurrent requests and quick-add picker regression');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
