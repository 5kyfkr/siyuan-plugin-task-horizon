'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, [path.join(__dirname, 'shortcut-sidebar-browser-fixture.js')], { cwd: root });
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const fixture = read('output/playwright/shortcut-sidebar-plugin.html');
const boot = '__tmApplyAppearanceThemeVars();load();applyFilters();render();';
const html = fixture.replace(boot, `
    Object.assign(rows[0], {h2:'工作', h2Id:'heading-a'});
    Object.assign(rows[2], {h2:' ## **工作** ', h2Id:'heading-b'});
    rows.push({id:'extra', root_id:docA, content:'其他任务', h2:"Bob's", h2Id:'extra-heading', done:false, children:[]});
    Object.assign(SettingsStore.data, {docH2SubgroupEnabled:false, kanbanBoardMode:'heading', newTaskDocId:''});
    Object.assign(window.shortcutTest, {
        menu:__tmBuildGroupModeMenuOptions, model:__tmBuildTaskRowModel, plan:__tmBuildTaskEnhanceLoadPlan,
        table:renderTaskList,
        selectGroup:__tmBuildDocTabCustomGroupActiveId,
        board(mode) {
            state.viewMode = 'kanban';
            SettingsStore.data.kanbanBoardMode = mode;
            const el = document.createElement('div');
            el.innerHTML = __tmBuildRenderSceneKanbanBodyHtml();
            return el;
        },
    });
    ${boot}
`);

(async () => {
    const browser = await chromium.launch({ headless:true });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.route('**/*', route => route.request().isNavigationRequest()
            ? route.fulfill({ contentType:'text/html', body:html })
            : route.fulfill({ json:{ code:0, data:[] } }));
        await page.goto('http://localhost/');
        await page.evaluate(async () => {
            await shortcutTest.applyProfile();
            shortcutTest.render();
        });
        const option = page.locator('[data-tm-option-value="headingName"]').first();
        await option.evaluate(button => button.click(), null, { timeout:3000 });
        await page.waitForFunction(() => shortcutTest.groupMode() === 'headingName', null, {timeout:3000});
        const summary = await page.evaluate(() => {
            const t = shortcutTest;
            t.applyFilters();
            const groups = t.model().filter(r => r.type === 'group');
            return {
                menu: t.menu().slice(0, 4).map(o => o.value), selected:t.menu().filter(o => o.selected).map(o => o.label),
                saved:t.SettingsStore.data.viewProfiles.global.groupMode, needH2:t.plan().needH2,
                labels:groups.map(g => [g.label, g.count]), keys:groups.map(g => g.key),
                tasks:t.model().filter(r => r.type === 'task').length,
            };
        });
        assert.deepEqual(summary.menu, ['none', 'doc', 'headingName', 'time']);
        assert.deepEqual(summary.selected, ['按标题']);
        assert.equal(summary.saved, 'headingName');
        assert.equal(summary.needH2, true);
        assert.equal(summary.tasks, 4);
        assert.equal(summary.labels.length, 3);
        assert.ok(summary.labels.some(([label, count]) => label === '工作' && count === 2));
        assert.ok(summary.keys.every(key => key.startsWith('heading_name_') && !key.includes("'")));

        const table = await page.evaluate(() => {
            const t = shortcutTest;
            const body = document.createElement('tbody');
            body.innerHTML = t.table();
            const merged = t.model().find(row => row.label === '工作');
            t.state.collapsedGroups.add(merged.key);
            const remaining = t.model().filter(row => row.type === 'task').length;
            t.state.collapsedGroups.delete(merged.key);
            return { groups:body.querySelectorAll('[data-group-kind="heading-name"]').length, remaining };
        });
        assert.deepEqual(table, {groups:3, remaining:2});

        const tabs = await page.evaluate(async () => {
            const t = shortcutTest;
            const shape = () => t.model().map(r => r.kind || r.id);
            await tmSwitchDoc(t.docA);
            t.applyFilters();
            const single = shape(), selected = t.menu().filter(o => o.selected).map(o => o.value);
            await tmSwitchGroupMode('doc');
            const doc = shape();
            await tmSwitchGroupMode('headingName');
            await tmSwitchDoc('all');
            t.applyFilters();
            return { single, doc, selected, all:shape(), mode:t.groupMode() };
        });
        assert.deepEqual(tabs.selected, ['headingName']);
        assert.deepEqual(tabs.single, tabs.doc);
        assert.ok(tabs.single.includes('doc') && !tabs.single.includes('heading-name'));
        assert.equal(tabs.mode, 'headingName');
        assert.equal(tabs.all.filter(v => v === 'heading-name').length, 3);

        const boards = await page.evaluate(() => {
            const t = shortcutTest;
            const lanes = t.board('heading').querySelectorAll('.tm-kanban-col[data-kind="heading-name"]');
            const count = el => el.querySelectorAll('.tm-kanban-card[data-id]').length;
            const groups = t.board('status').querySelectorAll('.tm-kanban-group-title[data-group-key*="heading_name_"]');
            return { lanes:[...lanes].map(count).sort(), sources:[...lanes].map(l => l.querySelectorAll('.tm-kanban-chip--doc').length).sort(), groups:[...groups].map(g => count(g.parentElement)).sort() };
        });
        assert.deepEqual(boards.lanes, [1,1,2]);
        assert.deepEqual(boards.groups, [1,1,2]);
        assert.deepEqual(boards.sources, [1,1,2]);

        await page.evaluate(async () => {
            const t = shortcutTest;
            t.state.viewMode = 'checklist';
            await tmSwitchGroupMode('doc');
            await t.sidebar.edit();
        });
        const popup = page.locator('.tm-shortcut-backdrop');
        await popup.locator('[data-field="name"]').fill('日记汇总');
        await popup.locator('[data-field="groupId"]').selectOption('work');
        await popup.locator('[data-field="tabGroupId"]').selectOption('iteration');
        assert.equal(await popup.locator('[data-field="docId"]').inputValue(), 'all');
        await popup.locator('[data-field="groupMode"]').selectOption({ label:'按标题' });
        await popup.locator('[data-save]').click();
        await page.waitForFunction(() => shortcutTest.shortcuts.context()?.groupMode === 'headingName', null, {timeout:3000});
        const shortcut = await page.evaluate(async () => {
            const t = shortcutTest;
            await t.reload();
            return { saved:t.shortcuts.items()[0].groupMode, current:t.groupMode(), global:t.SettingsStore.data.viewProfiles.global.groupMode,
                custom:t.state.activeDocId === t.selectGroup('iteration'), counts:t.model().filter(r => r.kind === 'heading-name').map(r => r.count).sort() };
        });
        assert.deepEqual(shortcut, {saved:'headingName', current:'headingName', global:'doc', custom:true, counts:[1,1,2]});
        const scoped = await page.evaluate(async () => {
            const t = shortcutTest;
            t.shortcuts.clearContext();
            const profiles = t.SettingsStore.data.viewProfiles;
            profiles.docTabGroupAllTabs.iteration = { groupMode:'headingName', ruleId:null };
            await t.applyProfile();
            const custom = t.groupMode();
            await tmSwitchDoc(t.docA);
            const doc = t.groupMode();
            await tmSwitchDoc('all');
            return { custom, doc, all:t.groupMode() };
        });
        assert.deepEqual(scoped, { custom:'headingName', doc:'doc', all:'doc' });
        assert.deepEqual(errors, []);
        console.log('Heading grouping: toolbar, tabs, daily notes, kanban and shortcut restore passed.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
