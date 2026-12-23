'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
runtime = runtime.slice(0, startup) + `
    window.kanbanLoadingTest = {
        state, SettingsStore, render,
        showPending: __tmShowViewSwitchPendingShell,
        clearPending: () => __tmClearViewSwitchPendingShell(state.modal),
        loading: __tmSetInlineLoading,
        open: openManager,
        startProgressive: __tmStartProgressiveViewRender,
        cancelProgressive: __tmCancelProgressiveViewRender,
    };
    SettingsStore.loaded = true;
    WhiteboardStore.loaded = true;
    MetaStore.loaded = true;
    __tmEnsureSettingsLoaded = async () => SettingsStore.data;
    __tmPromptInitialNotebookGroupImportIfNeeded = async () => {};
    checkAnyGroupHasDocs = async () => kanbanLoadingTest.hasDocs !== false;
    showSettings = () => { kanbanLoadingTest.settingsShown = true; };
    __tmShortcuts.restoreSession = async () => false;
    __tmRefreshNotebookCache = async force => {
        if (force && !kanbanLoadingTest.notebookReady) await new Promise(resolve => {
            kanbanLoadingTest.releaseNotebook = () => { kanbanLoadingTest.notebookReady = true; resolve(); };
        });
        return state.notebooks;
    };
    loadSelectedDocuments = async options => {
        kanbanLoadingTest.loadOptions = options;
        if (options.source === 'custom-board-view-switch') {
            const mode = state.viewMode;
            const loaded = await new Promise(resolve => { kanbanLoadingTest.releaseRead = resolve; });
            if (!loaded || state.viewMode !== mode) return false;
            state.filteredTasks = Object.values(state.flatTasks);
            if (mode === 'comboBoard') {
                state.__tmCustomBoardLoading = false;
                state.customBoardProjection = state.customBoardProjection.map(board => ({
                    ...board, tasks: board.hideWhenEmpty ? [] : state.filteredTasks,
                }));
                if (state.modal.querySelector('[data-tm-board-loading]')) return __tmRerenderKanbanInPlace(state.modal);
            }
            __tmStartProgressiveViewRender(mode);
            render();
            return true;
        }
        __tmSetInlineLoading(true, { token: state.openToken, styleKind: options.loadingStyleKind, delayMs: options.loadingDelayMs });
        await new Promise(resolve => { kanbanLoadingTest.releaseLoad = resolve; });
        __tmSetInlineLoading(false);
        render();
        return true;
    };
})();`;

(async () => {
    const server = http.createServer((_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body></body></html>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        page.setDefaultTimeout(4000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.route('**/api/**', route => route.fulfill({ json: { code: 0, data: [] } }));
        await page.addStyleTag({ content: read('src/basecoat/basecoat.css') + read('task-horizon.css') });
        await page.addScriptTag({ content: runtime });
        const openingSkeletonVisible = await page.evaluate(async () => {
            globalThis.__taskHorizonRuntimeClientKind = 'mobile-app';
            globalThis.__taskHorizonMobileColdStartPending = true;
            globalThis.siyuan = { isReady: true };
            const { state, SettingsStore: store } = kanbanLoadingTest;
            Object.assign(store.data, { defaultViewMode: 'kanban', defaultViewModeMobile: 'kanban',
                enabledViews: ['list', 'checklist', 'kanban'], currentGroupId: 'all', newTaskDocId: '',
                viewProfiles: { global: { groupMode: 'doc' } } });
            Object.assign(state, { viewMode: 'kanban', viewModeInitialized: true, homepageOpen: false,
                attachmentLibraryOpen: false, taskTree: [], flatTasks: {}, filteredTasks: [], activeDocId: 'all',
                notebooks: [{ id: 'fixture-notebook', name: 'Fixture' }], wasHidden: false });
            kanbanLoadingTest.openPromise = kanbanLoadingTest.open({ source: 'mobile-startup-auto-open', preserveViewMode: true, awaitInitialLoad: true })
                .then(() => { kanbanLoadingTest.openSettled = true; });
            await new Promise(resolve => {
                const waitForMount = () => state.modal?.isConnected ? resolve() : requestAnimationFrame(waitForMount);
                waitForMount();
            });
            return state.uiInlineLoadingVisible;
        });
        assert.equal(openingSkeletonVisible, true,
            'the empty opening shell must already show its skeleton in the first mount frame instead of flashing white');
        const skeleton = page.locator('.tm-inline-loading-overlay--skeleton[data-tm-loading-mode="kanban"]');
        await skeleton.waitFor({ state: 'visible' });
        assert.equal(await page.evaluate(() => typeof kanbanLoadingTest.releaseNotebook), 'function',
            'cold startup must show feedback while notebook discovery is still waiting');
        const card = skeleton.locator('.tm-inline-loading-kanban-card').first();
        assert.ok(await card.isVisible(), 'the mobile loading overlay must contain visible skeleton cards');
        const box = await card.boundingBox();
        assert.ok(box.width > 250 && box.height > 40, 'the skeleton must use the mobile single-column layout');
        assert.equal(await card.evaluate(el => getComputedStyle(el, '::after').animationName), 'tm-inline-loading-shimmer');
        assert.equal(await skeleton.locator('.tm-inline-loading-kanban-col:visible').count(), 1);
        const firstTransform = await card.evaluate(el => getComputedStyle(el, '::after').transform);
        await page.waitForFunction(transform => {
            const card = document.querySelector('.tm-inline-loading-kanban-card');
            return card && getComputedStyle(card, '::after').transform !== transform;
        }, firstTransform);
        const output = path.join(root, 'output/playwright');
        fs.mkdirSync(output, { recursive: true });
        await page.screenshot({ path: path.join(output, 'mobile-kanban-loading.png') });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        assert.equal(await card.evaluate(el => getComputedStyle(el, '::after').animationName), 'none',
            'loading motion must still respect reduced-motion settings');
        await page.evaluate(() => kanbanLoadingTest.releaseNotebook());
        await page.waitForFunction(() => typeof kanbanLoadingTest.releaseLoad === 'function');
        assert.equal(await skeleton.count(), 1, 'starting the task loader must preserve the visible skeleton');
        await page.evaluate(() => kanbanLoadingTest.releaseLoad());
        await page.waitForFunction(() => kanbanLoadingTest.openSettled === true);
        assert.equal(await page.locator('.tm-inline-loading-overlay').count(), 0, 'successful loads must remove the skeleton');

        await page.evaluate(() => kanbanLoadingTest.showPending('checklist'));
        await page.locator('.tm-inline-loading-overlay--topbar').waitFor({ state: 'attached' });
        await page.evaluate(() => kanbanLoadingTest.clearPending());
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const warmSwitch = await page.evaluate(() => {
            const { state, render } = kanbanLoadingTest;
            const task = { id: '20261215000000-aaaaaaa', root_id: '20261215000000-bbbbbbb', content: 'Existing task', done: false, children: [] };
            state.viewMode = 'checklist';
            state.taskTree = [{ id: task.root_id, name: 'Doc', tasks: [task] }];
            state.filteredTasks = [task];
            state.flatTasks = { [task.id]: task };
            render();
            const previous = state.modal.querySelector('.tm-body--checklist');
            const observeBoard = () => {
                const board = state.modal.querySelector('.tm-body--kanban');
                if (!board) return requestAnimationFrame(observeBoard);
                kanbanLoadingTest.firstFrame = {
                    tabs: !!board.querySelector('[role=tab]'),
                    headers: !!board.querySelector('.tm-kanban-col-title-text'),
                    cards: board.querySelectorAll('.tm-kanban-card').length,
                };
            };
            requestAnimationFrame(observeBoard);
            tmSwitchViewMode('kanban');
            return {
                previousVisible: !!previous?.isConnected && previous.getBoundingClientRect().height > 0,
                pending: state.modal.dataset.tmViewSwitchPending,
                skeleton: !!state.modal.querySelector('.tm-inline-loading-overlay--skeleton'),
            };
        });
        assert.deepEqual(warmSwitch, { previousVisible: true, pending: 'kanban', skeleton: false },
            'switching with loaded tasks must not cover the outgoing view with a skeleton');
        await page.locator('.tm-body--kanban .tm-kanban-card').first().waitFor({ state: 'visible' });
        assert.deepEqual(await page.evaluate(() => kanbanLoadingTest.firstFrame), { tabs: true, headers: true, cards: 1 },
            'a cached view must mount its first cards together with the navigation');
        assert.equal(await page.locator('.tm-inline-loading-overlay').count(), 0);
        await page.evaluate(() => {
            const { state, SettingsStore: store, render } = kanbanLoadingTest;
            const tasks = ['A', 'B', 'C'].map((name, i) => ({ id: `20261215000000-task00${i}`,
                root_id: `20261215000000-doc000${i}`, content: `Task ${name}`, done: false, children: [] }));
            state.taskTree = tasks.map((task, i) => ({ id: task.root_id, name: `Doc ${i}`, tasks: [task] }));
            state.flatTasks = Object.fromEntries(tasks.map(task => [task.id, task]));
            state.filteredTasks = tasks;
            store.data.enabledViews = ['checklist', 'kanban', 'comboBoard'];
            store.data.kanbanBoardMode = 'heading';
            store.data.customBoardSets = [{ id: 'set-test', name: 'Test', boards: ['A', 'B', 'C'].map(name => ({
                id: name, name, groupMode: 'none', hideWhenEmpty: name === 'A',
                scope: { mode: 'docs', docIds: tasks.map(t => t.root_id) },
            })) }];
            store.data.activeCustomBoardSetId = 'set-test';
            render();
        });
        const initialColumns = await page.evaluate(() => {
            const { state, SettingsStore: store } = kanbanLoadingTest;
            const mode = state.viewMode;
            const projection = state.customBoardProjection;
            state.viewMode = 'comboBoard';
            state.customBoardProjection = store.data.customBoardSets[0].boards.map(b => ({ ...b, tasks: state.filteredTasks }));
            state.modal.setAttribute('data-tm-view-switch-pending', 'comboBoard');
            const count = left => {
                state.viewScroll.comboBoard = { left };
                const host = document.createElement('div');
                host.innerHTML = state.renderKanbanBodyHtml();
                return Array.from(host.querySelectorAll('.tm-kanban-col:has(.tm-kanban-card)'), el => el.dataset.colKey);
            };
            const columns = [count(0), count(380), count(760)];
            delete state.viewScroll.comboBoard;
            state.modal.removeAttribute('data-tm-view-switch-pending');
            state.viewMode = mode;
            state.customBoardProjection = projection;
            return columns;
        });
        assert.deepEqual(initialColumns, [['custom:A'], ['custom:B'], ['custom:C']],
            'mobile full-width boards should only build the visible cards at each snap position');
        const emptyLeadingColumn = await page.evaluate(() => {
            const { state, SettingsStore: store } = kanbanLoadingTest;
            const mode = state.viewMode;
            const projection = state.customBoardProjection;
            const savedScroll = state.viewScroll.comboBoard;
            const previousJob = state.__tmProgressiveViewRender;
            state.viewMode = 'comboBoard';
            state.customBoardProjection = store.data.customBoardSets[0].boards.map((board, index) => ({ ...board, hideWhenEmpty: false,
                tasks: index === 0 ? [] : state.filteredTasks }));
            state.viewScroll.comboBoard = { left: 0 };
            state.modal.setAttribute('data-tm-view-switch-pending', 'comboBoard');
            kanbanLoadingTest.startProgressive('comboBoard');
            try {
                const host = document.createElement('div');
                host.innerHTML = state.renderKanbanBodyHtml();
                return {
                    cards: host.querySelectorAll('.tm-kanban-card').length,
                    active: Array.from(host.querySelectorAll('.tm-kanban-col:has(.tm-kanban-card)'), el => el.dataset.colKey),
                };
            } finally {
                kanbanLoadingTest.cancelProgressive();
                state.__tmProgressiveViewRender = previousJob;
                state.customBoardProjection = projection;
                if (savedScroll === undefined) delete state.viewScroll.comboBoard;
                else state.viewScroll.comboBoard = savedScroll;
                state.modal.removeAttribute('data-tm-view-switch-pending');
                state.viewMode = mode;
            }
        });
        assert.deepEqual(emptyLeadingColumn, { cards: 3, active: ['custom:B'] },
            'an empty visible board must include the nearest non-empty column before first paint instead of mounting a blank white shell');
        const startRead = async mode => {
            await page.evaluate(mode => {
                const { state } = kanbanLoadingTest;
                state.__tmLoadedDocIdsForTasks = [];
                state.__tmCustomBoardReturnScope = null;
                kanbanLoadingTest.releaseRead = null;
                tmSwitchViewMode(mode);
            }, mode);
            await page.waitForFunction(() => typeof kanbanLoadingTest.releaseRead === 'function');
            await page.waitForFunction(() => kanbanLoadingTest.state.modal.hasAttribute('data-tm-board-scope-pending'));
            await page.waitForTimeout(220);
            const retained = await page.evaluate(mode => {
                const modal = kanbanLoadingTest.state.modal;
                return {
                    mode: modal.dataset.tmRenderMode,
                    targetPending: modal.getAttribute('data-tm-view-switch-pending') === mode,
                    hasCards: !!modal.querySelector('.tm-kanban-card'),
                    hasBoardLoadingShell: !!modal.querySelector('[data-tm-board-loading]'),
                    readOnly: __tmGetBoardSnapshotWriteError()?.code,
                    topbarOnly: kanbanLoadingTest.loadOptions.loadingStyleKind === 'topbar',
                };
            }, mode);
            assert.notEqual(retained.mode, mode, 'the old full-screen shell must remain while the target read is pending');
            assert.equal(retained.targetPending, true);
            assert.equal(retained.hasCards, true, 'keep the outgoing board background/content visible during the read');
            assert.equal(retained.hasBoardLoadingShell, false, 'do not mount an empty intermediate board shell');
            assert.equal(retained.readOnly, 'BOARD_SNAPSHOT_READ_ONLY');
            assert.equal(retained.topbarOnly, true);
        };
        const finishOnThirdTab = async mode => {
            await page.evaluate(() => kanbanLoadingTest.releaseRead(true));
            await page.waitForFunction(mode => {
                const modal = kanbanLoadingTest.state.modal;
                return modal.dataset.tmRenderMode === mode && !!modal.querySelector('.tm-kanban-card')
                    && !modal.querySelector('[data-tm-board-loading]');
            }, mode);
            const key = await page.evaluate(() => {
                const modal = kanbanLoadingTest.state.modal;
                const tabs = modal.querySelectorAll('.tm-kanban-board-nav__item');
                const tab = tabs[Math.min(2, tabs.length - 1)];
                if (!tab) throw new Error('the loaded board must expose at least one navigation tab');
                tab.click();
                return tab.dataset.tmKanbanColKey;
            });
            await page.waitForFunction(key => {
                const body = kanbanLoadingTest.state.modal.querySelector('.tm-body--kanban');
                const rect = body.getBoundingClientRect();
                const center = rect.left + rect.width / 2;
                const visible = Array.from(body.querySelectorAll('.tm-kanban-col')).find(col => {
                    const box = col.getBoundingClientRect();
                    return box.left < center && box.right > center;
                });
                return body.querySelector('[aria-selected=true]')?.dataset.tmKanbanColKey === key
                    && visible?.dataset.colKey === key && !!visible.querySelector('.tm-kanban-card');
            }, key);
        };
        await startRead('comboBoard');
        await finishOnThirdTab('comboBoard');
        await startRead('kanban');
        await finishOnThirdTab('kanban');
        await startRead('comboBoard');
        await finishOnThirdTab('comboBoard');
        await startRead('kanban');
        await page.evaluate(() => {
            const release = kanbanLoadingTest.releaseRead;
            kanbanLoadingTest.releaseRead = null;
            release(false);
        });
        await page.waitForFunction(() => kanbanLoadingTest.state.modal.dataset.tmRenderMode === 'comboBoard'
            && typeof kanbanLoadingTest.releaseRead === 'function');
        await finishOnThirdTab('comboBoard');
        await page.evaluate(() => {
            kanbanLoadingTest.releaseRead = null;
            tmSwitchViewMode('kanban');
        });
        await page.waitForFunction(() => typeof kanbanLoadingTest.releaseRead === 'function', null, { polling: 10 });
        await page.evaluate(() => {
            const release = kanbanLoadingTest.releaseRead;
            kanbanLoadingTest.releaseRead = null;
            release(false);
        });
        await page.waitForFunction(() => kanbanLoadingTest.state.modal.dataset.tmRenderMode === 'comboBoard'
            && typeof kanbanLoadingTest.releaseRead === 'function');
        await finishOnThirdTab('comboBoard');
        await startRead('kanban');
        await finishOnThirdTab('kanban');
        await startRead('comboBoard');
        await page.evaluate(() => {
            const release = kanbanLoadingTest.releaseRead;
            kanbanLoadingTest.releaseRead = null;
            tmSwitchViewMode('kanban');
            release(true);
        });
        await page.waitForFunction(() => typeof kanbanLoadingTest.releaseRead === 'function');
        await page.evaluate(() => kanbanLoadingTest.releaseRead(true));
        await page.waitForFunction(() => kanbanLoadingTest.state.modal.dataset.tmRenderMode === 'kanban'
            && !!kanbanLoadingTest.state.modal.querySelector('.tm-kanban-card'));
        await page.evaluate(() => {
            Object.assign(kanbanLoadingTest.state, { viewMode: 'kanban', taskTree: [], filteredTasks: [], flatTasks: {}, customBoardProjection: [] });
            kanbanLoadingTest.hasDocs = false;
            kanbanLoadingTest.state.wasHidden = false;
            void kanbanLoadingTest.open({ preserveViewMode: true });
        });
        await page.waitForFunction(() => kanbanLoadingTest.settingsShown === true);
        assert.equal(await page.evaluate(() => kanbanLoadingTest.state.uiInlineLoadingActive), false,
            'an empty configuration must clear early loading before opening settings');
        assert.equal(await page.locator('.tm-inline-loading-overlay').count(), 0);
        assert.deepEqual(errors, [], 'mobile kanban feedback must produce no browser errors');
        console.log('mobile board startup and progressive switch browser tests passed');
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
