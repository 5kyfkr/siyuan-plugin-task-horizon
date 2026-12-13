'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
execFileSync(process.execPath, [path.join(__dirname, 'shortcut-sidebar-browser-fixture.js')], { cwd: root });
const fixture = read('output/playwright/shortcut-sidebar-plugin.html');
const boot = '__tmApplyAppearanceThemeVars();load();applyFilters();render();';
assert.ok(fixture.includes(boot));
const html = fixture.replace(boot, `
    host.classList.add('tm-tab-root');
    state.viewMode = new URLSearchParams(location.search).get('mode');
    SettingsStore.data.showCompletedTasksByGroup = { all: false };
    state.showCompletedTasks = false;
    if (state.viewMode === 'comboBoard') {
        SettingsStore.data.enabledViews.push('comboBoard');
        SettingsStore.data.customBoardSets = [{ id: 'test', name: 'Test', showCompletedTasks: false, boards: [
            { id: 'a', name: 'A', groupMode: 'none', scope: { mode: 'docs', docIds: scope.all } },
        ] }];
        SettingsStore.data.activeCustomBoardSetId = 'test';
        state.__tmCustomBoardSourceDocIdsByBoard = { a: scope.all };
    }
    rows.forEach(task => Object.assign(task, { taskMarker: ' ', markdown: '- [ ] ' + task.content }));
    __tmApplyAppearanceThemeVars(); load();
    __tmTaskStore.acceptAuthoritative(rows, { replaceDocuments: true, replaceStructure: true, docIds: scope.all });
    applyFilters();
    if (state.viewMode === 'comboBoard') __tmBuildCustomBoardProjection();
    render();
    __tmIsTaskHorizonTabActiveNow = () => host.style.display !== 'none';
    __tmBindTabEnterAutoRefresh();
    const id = rows[0].id;
    // Real editor observer and TaskStore, with backend writes isolated.
    const editor = document.createElement('div');
    editor.className = 'protyle-wysiwyg';
    const items = rows.map(row => {
        const item = document.createElement('div');
        item.className = 'li';
        Object.assign(item.dataset, { type: 'NodeListItem', subtype: 't', nodeId: row.id, task: ' ' });
        item.innerHTML = '<div class="protyle-action--task"></div>';
        editor.appendChild(item);
        return item;
    });
    document.body.appendChild(editor);
    __tmScheduleNativeDocCheckboxStatusSync = () => {};
    __tmBindNativeDocCheckboxStatusSync();
    const rowSelector = { checklist: '.tm-checklist-item', list: 'tr', timeline: '.tm-timeline-row', kanban: '.tm-kanban-card', comboBoard: '.tm-kanban-card' }[state.viewMode];
    const check = () => ({
        done: __tmTaskStore.getProjected(id)?.done,
        visible: !!host.querySelector(rowSelector + '[data-id="' + id + '"]'),
        pending: !!state.viewRefreshPending,
        pendingIds: state.viewRefreshPending?.taskIds || [],
        shownIds: rows.filter(row => host.querySelector(rowSelector + '[data-id="' + row.id + '"]')).map(row => row.id),
        dirty: __tmHasAutoRefreshPendingSync(),
        loads: window.shortcutTest.loadCalls || 0,
    });
    window.tabTest = { check,
        toggle(done, index = 0) {
            host.style.display = 'none';
            items[index].dataset.task = done ? 'X' : ' ';
        },
        show() { host.style.display = ''; },
    };
`);
(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        for (const mode of ['checklist', 'list', 'kanban', 'comboBoard', 'timeline']) {
            const page = await browser.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.route('**/*', route => {
                const url = new URL(route.request().url());
                if (url.pathname.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: read(url.pathname.slice(1)) });
                return route.request().isNavigationRequest() ? route.fulfill({ contentType: 'text/html', body: html })
                    : route.fulfill({ json: { code: 0, data: [] } });
            });
            await page.goto('http://127.0.0.1:54321/?mode=' + mode);
            const check = () => page.evaluate(() => tabTest.check());
            assert.equal((await check()).visible, true, mode);
            for (const done of [true, false]) {
                await page.evaluate(value => tabTest.toggle(value), done);
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                const hidden = await check();
                assert.equal(hidden.done, done);
                assert.equal(hidden.dirty, false);
                assert.equal(hidden.pending, true, 'keep a redraw after the task has already been synchronized');
                await page.evaluate(() => tabTest.show());
                await page.waitForFunction(value => tabTest.check().visible === !value, done, { timeout: 1600 })
                    .catch(async () => assert.fail(JSON.stringify({ mode, hidden, shown: await check(), errors })));
                assert.equal((await check()).loads, 0);
            }
            // Coalesce several changes across frames, including an undo, before returning.
            await page.evaluate(async () => {
                tabTest.toggle(true);
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                tabTest.toggle(true, 1);
                tabTest.toggle(true, 2);
                tabTest.toggle(false);
            });
            await page.waitForFunction(() => tabTest.check().pendingIds.length === 3, null, { timeout: 1600 });
            await page.evaluate(() => tabTest.show());
            await page.waitForFunction(() => tabTest.check().shownIds.length === 1, null, { timeout: 1600 });
            const final = await check();
            assert.equal(final.visible, true, mode);
            assert.equal(final.pending, false);
            assert.equal(final.loads, 0);
            assert.deepEqual(errors, []);
            await page.close();
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
