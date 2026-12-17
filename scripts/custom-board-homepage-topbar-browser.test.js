'use strict';

// A homepage opened from the combination board still belongs to the
// combination-board shell. Its topbar must keep showing the board-set switch
// (and its manager button) instead of the document-group, rule and grouping
// selectors used by ordinary task views.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const ids = ['doc0001', 'doc0002'].map(key => `20261216000000-${key}`);
const runtime = source.slice(0, startup) + `
    window.__homeTopbarDocs = ${JSON.stringify(ids)}.map((id, index) => ({
        id, name: 'Existing ' + (index + 1), notebook: 'files',
        path: '/Existing ' + (index + 1), storagePath: '/' + id + '.sy',
    }));
    window.homeTopbarTest = { state, SettingsStore, render, applyFilters, loadSelectedDocuments,
        switchView: tmSwitchViewMode, open: openManager, buildShell: __tmBuildCustomBoardProjectionShell,
        applyAppearance: __tmApplyAppearanceThemeVars, setMount: __tmSetMount, settingsCalls: 0 };
    const __homeTopbarRealShowSettings = showSettings;
    showSettings = (...args) => {
        window.homeTopbarTest.settingsCalls++;
        return __homeTopbarRealShowSettings.apply(null, args);
    };
    const __homeTopbarDocs = window.__homeTopbarDocs;
    const __homeTopbarGroup = { id: 'work', name: 'Project', docs: [{ id: __homeTopbarDocs[0].id }] };
    Object.assign(SettingsStore.data, { currentGroupId: 'all', docGroups: [__homeTopbarGroup],
        selectedDocIds: [__homeTopbarDocs[1].id], filterRules: [], currentRule: null,
        docTabsAutoHideEnabled: false, recursiveDocLimit: 1, newTaskDocId: '',
        customBoardSets: [
            { id: 'set-one', name: '工作看板', boards: [{ id: 'board-one', name: '待办', ruleId: '', groupMode: 'none', scope: { mode: 'all' } }] },
            { id: 'set-two', name: '生活看板', boards: [{ id: 'board-two', name: '生活', ruleId: '', groupMode: 'none', scope: { mode: 'all' } }] },
        ], activeCustomBoardSetId: 'set-one',
        enabledViews: ['list', 'checklist', 'timeline', 'kanban', 'comboBoard', 'calendar', 'whiteboard'] });
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => { SettingsStore.syncToLocal(); };
    WhiteboardStore.scheduleSave = () => {};
    Object.assign(state, { allDocuments: __homeTopbarDocs.slice(), notebooks: [{ id: 'files', name: 'Files' }],
        notebooksFetchedAt: Date.now(), filterRules: [], viewMode: 'checklist', activeDocId: 'all', openToken: 1 });
    API.getAllDocuments = async () => __homeTopbarDocs.slice();
    API.lsNotebooks = async () => state.notebooks;
    API.getDocMetaByIds = async ids => new Map(__homeTopbarDocs.filter(d => ids.includes(d.id)).map(d => [d.id, d]));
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

const waitForOneModal = page => page.waitForFunction(() => document.querySelectorAll('.tm-modal').length === 1);
const waitForHome = page => page.waitForFunction(() => {
    const { state } = window.homeTopbarTest;
    return state.homepageOpen === true
        && state.modal?.getAttribute('data-tm-render-mode') === 'home'
        && !!state.modal.querySelector('.tm-body--homepage');
});
const waitForView = async (page, mode) => {
    await page.waitForFunction(expected => {
        const { state } = window.homeTopbarTest;
        return state.viewMode === expected
            && state.modal?.getAttribute('data-tm-render-mode') === expected
            && state.__tmCustomBoardLoading !== true
            && !!state.modal?.querySelector('.tm-body');
    }, mode);
    await waitForOneModal(page);
};

const readTopbar = page => page.evaluate(() => {
    const { state, SettingsStore } = window.homeTopbarTest;
    const root = state.modal || document;
    const visible = selector => {
        const element = root.querySelector(selector);
        if (!(element instanceof HTMLElement)) return false;
        const rect = element.getBoundingClientRect();
        return getComputedStyle(element).display !== 'none' && rect.width > 0 && rect.height > 0;
    };
    const box = selector => {
        const element = root.querySelector(selector);
        if (!(element instanceof HTMLElement)) return null;
        const rect = element.getBoundingClientRect();
        return [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)];
    };
    const text = selector => String(root.querySelector(selector)?.textContent || '').replace(/\s+/g, ' ').trim();
    const title = root.querySelector('.tm-title');
    const topbar = root.querySelector('.tm-filter-rule-bar');
    return {
        viewMode: state.viewMode,
        homepageOpen: state.homepageOpen,
        renderMode: state.modal?.getAttribute('data-tm-render-mode'),
        shellFlag: state.modal?.getAttribute('data-tm-combo-board-shell'),
        activeSet: SettingsStore.data.activeCustomBoardSetId,
        customTopbar: visible('.tm-custom-board-topbar'),
        customSelect: text('#tmTopbarCustomBoardSetSelect .bc-select-trigger__value'),
        manageVisible: visible('.tm-custom-board-manage-btn'),
        docSelect: !!root.querySelector('#tmTopbarDocSelect, #tmTopbarDocQuickSelect'),
        ruleSelect: !!root.querySelector('#tmTopbarRuleSelect'),
        groupSelect: !!root.querySelector('#tmTopbarGroupModeSelect'),
        ruleSelectorCount: root.querySelectorAll('.tm-rule-selector').length,
        titleLabel: !!root.querySelector('.tm-manager-title-label'),
        titleDisplay: title ? getComputedStyle(title).display : null,
        titleGrid: title ? getComputedStyle(title).gridTemplateColumns : null,
        titleBox: box('.tm-title'),
        customBox: box('.tm-custom-board-topbar'),
        topbarBox: box('.tm-filter-rule-bar'),
        rightBox: box('.tm-topbar-right'),
        docTabsDisplay: root.querySelector('.tm-doc-tabs') ? getComputedStyle(root.querySelector('.tm-doc-tabs')).display : null,
        mobileMenuDisclosure: !!root.querySelector('#tmMobileMenu .tm-topbar-menu__disclosure'),
        mobileMenuDocSelect: !!root.querySelector('#tmMobileMenu #tmMobileDocSelect'),
        topbarOverflow: !!topbar && topbar.scrollWidth > topbar.clientWidth + 1,
        pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
});

const openFixture = async (browser, mobile) => {
    const page = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
        isMobile: mobile,
        hasTouch: mobile,
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().isNavigationRequest()
        ? route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><main id="host" style="height:100vh;width:100%"></main>',
        })
        : route.fulfill({ json: { code: 0, data: [] } }));
    await page.goto('http://fixture.invalid/');
    if (mobile) await page.evaluate(() => { globalThis.__taskHorizonRuntimeClientKind = 'mobile-browser'; });
    await page.addStyleTag({ content: read('src/basecoat/basecoat.css') + '\n' + read('task-horizon.css') + `
        body{margin:0} #host{height:100vh;width:100%;position:relative}
        .tm-modal--tab{position:relative;inset:auto;width:100%;height:100%;}` });
    await page.addScriptTag({ content: runtime });
    return { page, errors };
};

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        // Desktop: combo board -> homepage -> switch board set while staying on homepage.
        const desktop = await openFixture(browser, false);
        const { page } = desktop;
        assert.equal(await page.locator('#tmTopbarDocSelect').count(), 1,
            'an ordinary task view must keep its document-group selector');
        await page.evaluate(() => window.homeTopbarTest.switchView('comboBoard'));
        await waitForView(page, 'comboBoard');
        const board = await readTopbar(page);
        assert.equal(board.customTopbar, true);
        assert.equal(board.customSelect, '工作看板');
        assert.equal(board.docSelect, false);

        await page.locator('.tm-modal .tm-homepage-entry-btn').click();
        await waitForHome(page);
        const home = await readTopbar(page);
        assert.equal(home.viewMode, 'comboBoard', 'opening the homepage must retain the combination-board view context');
        assert.equal(home.shellFlag, '1', 'the homepage must keep the combination-board shell marker');
        assert.equal(home.customTopbar, true, 'the homepage topbar must show the combination-board set selector');
        assert.equal(home.customSelect, '工作看板');
        assert.equal(home.manageVisible, true, 'the homepage topbar must keep the board-set manager action');
        assert.equal(home.docSelect, false, 'the homepage must not fall back to the document-group selector');
        assert.equal(home.ruleSelect, false, 'the homepage must not fall back to the rule selector');
        assert.equal(home.groupSelect, false, 'the homepage must not fall back to the grouping selector');
        assert.equal(home.ruleSelectorCount, 0, 'no legacy rule selector labels may appear on the combination-board homepage');
        assert.equal(home.titleLabel, false, 'the manager title must stay compact like the combination-board view');
        assert.equal(home.mobileMenuDisclosure, false, 'the menu selectors must follow the same combination-board shell context');
        assert.equal(home.mobileMenuDocSelect, false);
        assert.equal(home.docTabsDisplay, 'none', 'document tabs must stay hidden for the combination-board homepage');
        assert.deepEqual(home.titleBox, board.titleBox, 'the homepage topbar title must keep the combination-board geometry');
        assert.deepEqual(home.customBox, board.customBox, 'the board-set switcher must stay in its combination-board position');
        assert.deepEqual(home.topbarBox, board.topbarBox);
        assert.equal(home.topbarOverflow, false);
        assert.equal(home.pageOverflow, false);

        // The fixture has no signed-in SiYuan account, so skip the license identity wait.
        await page.evaluate(() => { window.tmLicenseLoad = async () => null; });
        await page.locator('#tmTopbarCustomBoardSetSelect .bc-select-trigger').click();
        await page.locator('#tmTopbarFloatingMenu .bc-select-option', { hasText: '生活看板' }).click();
        await page.waitForFunction(() => {
            const { state, SettingsStore } = window.homeTopbarTest;
            return SettingsStore.data.activeCustomBoardSetId === 'set-two'
                && state.homepageOpen === true
                && state.__tmCustomBoardLoading !== true;
        });
        await page.waitForFunction(() => window.homeTopbarTest.state.modal
            ?.querySelector('#tmTopbarCustomBoardSetSelect .bc-select-trigger__value')
            ?.textContent?.trim() === '生活看板');
        const switched = await readTopbar(page);
        assert.equal(switched.activeSet, 'set-two');
        assert.equal(switched.renderMode, 'home', 'switching board sets from the homepage must stay on the homepage');
        assert.equal(switched.homepageOpen, true);
        assert.equal(switched.customTopbar, true);
        assert.equal(switched.customSelect, '生活看板', 'the dropdown must show the newly selected board set');
        assert.equal(switched.docSelect, false);
        assert.equal(switched.ruleSelect, false);
        assert.equal(switched.groupSelect, false);
        assert.equal(switched.shellFlag, '1');

        // An ordinary view homepage must keep the document-group, rule and grouping controls.
        await page.locator('.tm-modal .tm-homepage-entry-btn').click();
        await page.waitForFunction(() => window.homeTopbarTest.state.homepageOpen === false
            && window.homeTopbarTest.state.modal?.getAttribute('data-tm-render-mode') === 'comboBoard');
        await page.evaluate(() => window.homeTopbarTest.switchView('checklist'));
        await waitForView(page, 'checklist');
        await page.locator('.tm-modal .tm-homepage-entry-btn').click();
        await waitForHome(page);
        const normalHome = await readTopbar(page);
        assert.equal(normalHome.shellFlag, null, 'ordinary view homepages must not inherit the combination-board shell marker');
        assert.equal(normalHome.customTopbar, false);
        assert.equal(normalHome.ruleSelect, true, 'ordinary view homepages must keep their rule selector');
        assert.equal(normalHome.groupSelect, true, 'ordinary view homepages must keep their grouping selector');
        assert.equal(normalHome.docSelect, true, 'ordinary view homepages must keep their document-group selector');
        assert.deepEqual(desktop.errors, [], 'the desktop homepage flow must not throw');

        // Mobile: the narrow topbar must use the same shell layout as the combo board itself.
        const mobile = await openFixture(browser, true);
        const mobilePage = mobile.page;
        await mobilePage.evaluate(() => window.homeTopbarTest.switchView('comboBoard'));
        await waitForView(mobilePage, 'comboBoard');
        const mobileBoard = await readTopbar(mobilePage);
        assert.equal(mobileBoard.customTopbar, true);
        assert.equal(mobileBoard.titleDisplay, 'grid', 'the narrow combo-board topbar reserves explicit brand/home/selector tracks');
        assert.equal(mobileBoard.docSelect, false);
        await mobilePage.locator('.tm-modal .tm-homepage-entry-btn').click();
        await waitForHome(mobilePage);
        const mobileHome = await readTopbar(mobilePage);
        assert.equal(mobileHome.shellFlag, '1');
        assert.equal(mobileHome.customTopbar, true);
        assert.equal(mobileHome.customSelect, '工作看板');
        assert.equal(mobileHome.manageVisible, true);
        assert.equal(mobileHome.docSelect, false);
        assert.equal(mobileHome.ruleSelect, false);
        assert.equal(mobileHome.groupSelect, false);
        assert.equal(mobileHome.ruleSelectorCount, 0);
        assert.equal(mobileHome.mobileMenuDisclosure, false);
        assert.equal(mobileHome.docTabsDisplay, 'none');
        assert.equal(mobileHome.titleDisplay, 'grid', 'the mobile combo-board homepage must reuse the combo-board title grid');
        assert.equal(mobileHome.titleGrid, mobileBoard.titleGrid, 'brand, home and selector tracks must not shift on the homepage');
        assert.deepEqual(mobileHome.titleBox, mobileBoard.titleBox);
        assert.deepEqual(mobileHome.customBox, mobileBoard.customBox);
        assert.deepEqual(mobileHome.rightBox, mobileBoard.rightBox);
        assert.equal(mobileHome.topbarOverflow, false, 'the mobile homepage topbar must not overflow');
        assert.equal(mobileHome.pageOverflow, false, 'the mobile homepage must not create horizontal page overflow');
        assert.deepEqual(mobile.errors, [], 'the mobile homepage flow must not throw');

        console.log('custom board homepage topbar browser tests passed');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
