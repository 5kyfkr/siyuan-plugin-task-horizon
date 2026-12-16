'use strict';

// An empty combination-board view is a valid state: it must keep its own
// empty-state action instead of falling into the "no documents at all" flow
// that opens the plugin settings. A normal view with no documents configured
// must still open the settings.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const ids = ['doc0001', 'doc0002'].map(key => `20261216000000-${key}`);
const runtime = source.slice(0, startup) + `
    window.__emptyBoardDocs = ${JSON.stringify(ids)}.map((id, index) => ({
        id, name: 'Existing ' + (index + 1), notebook: 'files',
        path: '/Existing ' + (index + 1), storagePath: '/' + id + '.sy',
    }));
    window.emptyBoardTest = { state, SettingsStore, render, applyFilters, load: loadSelectedDocuments,
        switchView: tmSwitchViewMode, open: openManager, buildShell: __tmBuildCustomBoardProjectionShell,
        applyAppearance: __tmApplyAppearanceThemeVars, setMount: __tmSetMount, settingsCalls: 0 };
    const __emptyBoardRealShowSettings = showSettings;
    showSettings = (...args) => {
        window.emptyBoardTest.settingsCalls++;
        return __emptyBoardRealShowSettings.apply(null, args);
    };
    const __emptyBoardDocs = window.__emptyBoardDocs;
    const __emptyBoardGroup = { id: 'work', name: 'Project', docs: [{ id: __emptyBoardDocs[0].id }] };
    Object.assign(SettingsStore.data, { currentGroupId: 'all', docGroups: [__emptyBoardGroup],
        selectedDocIds: [__emptyBoardDocs[1].id], filterRules: [], currentRule: null,
        docTabsAutoHideEnabled: false, recursiveDocLimit: 1, newTaskDocId: '',
        customBoardSets: [], activeCustomBoardSetId: '',
        enabledViews: ['list', 'checklist', 'timeline', 'kanban', 'comboBoard', 'calendar', 'whiteboard'] });
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => { SettingsStore.syncToLocal(); };
    WhiteboardStore.scheduleSave = () => {};
    Object.assign(state, { allDocuments: __emptyBoardDocs.slice(), notebooks: [{ id: 'files', name: 'Files' }],
        notebooksFetchedAt: Date.now(), filterRules: [], viewMode: 'checklist', activeDocId: 'all', openToken: 1 });
    API.getAllDocuments = async () => __emptyBoardDocs.slice();
    API.lsNotebooks = async () => state.notebooks;
    API.getDocMetaByIds = async ids => new Map(__emptyBoardDocs.filter(d => ids.includes(d.id)).map(d => [d.id, d]));
    API.getSubDocIds = async () => [];
    API.getNotebookDocuments = async () => [];
    API.getTasksByDocuments = async () => ({ tasks: [], totalCount: 0, queryTime: 1 });
    API.getTaskCountsByDocuments = async () => new Map();
    __tmEnsureFilterRulesLoaded = async () => [];
    __tmSetMount(document.querySelector('#host'));
    __tmApplyAppearanceThemeVars();
    applyFilters();
    render();
})();`;

(async () => {
    const server = http.createServer((_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end('<!doctype html><html><head><meta charset="utf-8"></head><body><main id="host"></main></body></html>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', msg => { if (msg.type() === 'error') console.error('[page]', msg.text().slice(0, 300)); });
        await page.route('**/*', route => route.request().isNavigationRequest()
            ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><main id="host" style="height:800px;width:100%"></main>' })
            : route.fulfill({ json: { code: 0, data: [] } }));
        await page.goto('http://fixture.invalid/');
        await page.addStyleTag({ content: read('src/basecoat/basecoat.css') + '\n' + read('task-horizon.css') + `
            body{margin:0} #host{height:100vh;width:100%;position:relative}
            .tm-modal--tab{position:relative;inset:auto;width:100%;height:100%;}` });
        await page.addScriptTag({ content: runtime });
        assert.equal(await page.locator('.tm-body--checklist').count(), 1, 'initial checklist view must render');

        const waitForView = async mode => {
            await page.waitForFunction(mode => {
                const { state } = window.emptyBoardTest;
                return state.viewMode === mode
                    && state.modal?.getAttribute('data-tm-render-mode') === mode
                    && state.__tmCustomBoardLoading !== true
                    && !!state.modal?.querySelector('.tm-body');
            }, mode);
        };
        const snapshot = () => page.evaluate(() => {
            const { state } = window.emptyBoardTest;
            const body = state.modal?.querySelector('.tm-body--custom-board');
            return {
                mode: state.modal?.getAttribute('data-tm-render-mode'),
                settingsCalls: window.emptyBoardTest.settingsCalls,
                settingsModal: !!document.querySelector('.tm-settings-modal'),
                loading: state.__tmCustomBoardLoading === true,
                boardText: body ? body.innerText.replace(/\s+/g, ' ').trim() : '',
                boardColumns: state.modal?.querySelectorAll('.tm-kanban-col').length || 0,
            };
        });

        // 1. The reported case: the combination-board view without any board sets.
        await page.evaluate(() => window.emptyBoardTest.switchView('comboBoard'));
        await waitForView('comboBoard');
        let view = await snapshot();
        assert.equal(view.settingsCalls, 0, 'empty combination board must not open plugin settings');
        assert.equal(view.settingsModal, false, 'empty combination board must not show the settings modal');
        assert.equal(view.loading, false, 'the empty combination board must finish loading');
        assert.equal(view.boardColumns, 1, 'the empty-state column must be rendered');
        assert.match(view.boardText, /此组合板还没有子看板/, 'the empty state explains there are no sub-boards yet');
        assert.match(view.boardText, /添加子看板/, 'the empty state offers to create a sub-board');

        // 2. A board set with no sub-boards is an empty state too.
        await page.evaluate(() => {
            const { SettingsStore } = window.emptyBoardTest;
            SettingsStore.data.customBoardSets = [{ id: 'set-empty', name: '空组合板', boards: [] }];
            SettingsStore.data.activeCustomBoardSetId = 'set-empty';
            window.emptyBoardTest.settingsCalls = 0;
            window.emptyBoardTest.switchView('checklist');
        });
        await waitForView('checklist');
        assert.equal((await snapshot()).settingsCalls, 0, 'loading the normal view must not open settings');
        await page.evaluate(() => window.emptyBoardTest.switchView('comboBoard'));
        await waitForView('comboBoard');
        view = await snapshot();
        assert.equal(view.settingsCalls, 0, 'a board set without sub-boards must not open plugin settings');
        assert.equal(view.settingsModal, false);
        assert.match(view.boardText, /此组合板还没有子看板/);

        // 3. A normal view with no documents configured still opens settings.
        await page.evaluate(() => {
            const { SettingsStore, state } = window.emptyBoardTest;
            Object.assign(SettingsStore.data, { docGroups: [], selectedDocIds: [],
                customBoardSets: [], activeCustomBoardSetId: '' });
            state.__tmCustomBoardReturnScope = null;
            window.emptyBoardTest.settingsCalls = 0;
            window.emptyBoardTest.switchView('checklist');
        });
        await page.waitForFunction(() => window.emptyBoardTest.settingsCalls === 1);
        view = await snapshot();
        assert.equal(view.settingsCalls, 1, 'a normal view with no documents configured must still open settings');
        assert.equal(view.settingsModal, true, 'the settings modal must be shown for the empty configuration');

        assert.deepEqual(errors, [], 'the empty combination board must not throw');
        console.log('empty combination board settings browser test passed');
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
