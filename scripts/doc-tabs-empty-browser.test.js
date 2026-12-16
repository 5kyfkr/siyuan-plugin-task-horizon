'use strict';

// Load the actual manager, document loader, settings and composer against an isolated notebook.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const ids = ['parent1', 'child01', 'child02', 'autodoc', 'outside', 'legacy1', 'newdoc1'].map(key => `20261104000000-${key}`);
const [parentId, child, other, auto, outside, legacy, fresh] = ids;
const runtime = source.slice(0, startup) + `
    const [parentId, child, other, auto, outside, legacy, fresh] = ${JSON.stringify(ids)};
    const group = {id:'work', name:'Project', docs:[{id:parentId, recursive:true}]};
    const docs = [parentId,child,other,auto,outside,legacy,fresh].map((id,index) => ({
        id, name:['Parent','Child','Other','Auto','Outside','Legacy','Fresh'][index],
        notebook: id === auto ? 'book' : 'files',
        path:['/Parent','/Parent/Child','/Parent/Other','/Auto','/Outside','/Legacy','/Fresh'][index],
        storagePath: '/' + ([child,other].includes(id) ? parentId + '/' : '') + id + '.sy',
    }));
    Object.assign(SettingsStore.data, {currentGroupId:'work',docGroups:[group],selectedDocIds:[legacy],
        filterRules:[],currentRule:null,docTabsAutoHideEnabled:false,recursiveDocLimit:1,newTaskDocId:''});
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => {
        if (window.tabTest?.failSave) throw new Error('Save failed');
        SettingsStore.syncToLocal();
    };
    WhiteboardStore.scheduleSave = () => {};
    Object.assign(state, {allDocuments:docs.slice(), notebooks:[{id:'book', name:'Book'}, {id:'files',name:'Files'}],
        notebooksFetchedAt:Date.now(), filterRules:[], viewMode:'checklist', activeDocId:'all', openToken:1});
    API.getAllDocuments = async () => docs.slice();
    API.lsNotebooks = async () => state.notebooks;
    API.getDocMetaByIds = async ids => new Map(docs.filter(d => ids.includes(d.id)).map(d => [d.id,d]));
    API.getSubDocIds = async (id, options) => {
        const descendants = docs.filter(d => d.storagePath.includes('/' + id + '/')).map(d => d.id);
        return options?.limit === 0 ? descendants : descendants.slice(0, SettingsStore.data.recursiveDocLimit);
    };
    API.getNotebookDocuments = async () => docs.filter(d => d.notebook === 'book');
    API.getTasksByDocuments = async () => ({tasks:[],totalCount:0,queryTime:1});
    API.getTaskCountsByDocuments = async () => new Map();
    __tmEnsureFilterRulesLoaded = async () => [];
    window.tabTest = { state, data: SettingsStore.data, docs, render, applyFilters, load:loadSelectedDocuments,
        syncSnapshot:__tmBuildDocGroupSyncSnapshot, applySync:__tmApplyDocGroupSyncSnapshot,
        visible:__tmDocShouldShowInDocTabs, scope:resolveDocIdsFromGroups, signature:__tmBuildTaskSnapshotViewSignature,
        addDocs:__tmAddDocsToGroup, setKeep:__tmSetPersistentDocTabs, exclude:__tmSetDocExcludedForGroup, measure:__tmSyncDocTabsOverflowToggle };
    __tmSetMount(document.querySelector('#host'));
    __tmApplyAppearanceThemeVars();applyFilters();render();
})();`;

(async () => {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
    page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text().slice(0, 300)); });
    const tab = id => page.locator(`.tm-doc-tab[data-tm-doc-id="${id}"]`);
    const checkbox = id => page.locator(`.tm-document-location-picker input[value="${id}"]`);
    const add = page.locator('.tm-doc-tabs-add');
    try {
        await page.route('**/*', route => route.request().isNavigationRequest()
            ? route.fulfill({ contentType:'text/html', body:'<!doctype html><meta charset="utf-8"><main id="host" data-tm-host-mode="tab"></main>' })
            : route.fulfill({ json:{ code:0, data:[] } }));
        await page.goto('http://fixture.invalid/');
        await page.addStyleTag({ content: read('src/basecoat/basecoat.css') + '\n' + read('task-horizon.css') + `
            body{margin:0} #host{height:100vh;width:100%;position:relative}
            .tm-modal--tab{position:relative;inset:auto;width:100%;height:100%;}` });
        await page.addScriptTag({ content:runtime });
        await page.evaluate(() => tabTest.load({forceRefreshScope:true,forceFreshTasks:true}));
        assert.equal(await tab(parentId).count(), 1, 'manual recursive parent visible immediately');
        assert.equal(await tab(child).count() + await tab(auto).count(), 0, 'automatic empty tabs stay hidden');
        const sources = page.locator('.tm-doc-group-manager__pane > .tm-doc-group-manager__source-list');
        const excluded = page.locator('[data-tm-excluded-docs]');
        const docRow = (id, section = sources) => section.locator(`[data-tm-tab-doc-id="${id}"]`);
        const always = id => docRow(id).locator('[data-tm-tab-switch]');
        const expand = id => docRow(id).locator('[data-tm-source-toggle]');
        await page.evaluate(() => window.tmOpenSettingsV2Page('docs','t-src'));
        assert.equal(await page.locator('[data-tm-persistent-doc-tabs]').count(), 0, 'no duplicate settings list');
        assert.equal(await docRow(parentId).count(), 1);
        assert.equal(await docRow(child).count(), 0);
        assert.ok(await always(parentId).isChecked(), 'manual parent defaults to on');
        assert.ok(await always(parentId).evaluate(el => getComputedStyle(el.closest('.tm-doc-group-manager__source-actions')).opacity === '1'), 'the switch is visible without hover');
        assert.ok((await docRow(parentId).boundingBox()).height <= 38, 'compact desktop source row');
        await expand(parentId).click();
        await always(child).waitFor();
        assert.equal(await page.locator('.tm-document-location-picker').count(), 0, 'expanding a source stays inline');
        assert.equal(await docRow(legacy).count() + await docRow(outside).count(), 0);
        assert.ok(!await always(child).isChecked() && !await always(other).isChecked());
        await expand(parentId).click();
        await docRow(child).waitFor({state:'detached'});
        // A newly created grandchild outside the task scan limit is still selectable.
        const nested = '20261104000003-nested1';
        await page.evaluate(([id, parent, child]) => tabTest.docs.push({id, name:'Nested', notebook:'files',
            path:'/Parent/Child/Nested', storagePath:`/${parent}/${child}/${id}.sy`}), [nested, parentId, child]);
        await expand(parentId).click();
        await expand(child).click();
        await always(nested).waitFor();
        const x = async id => (await always(id).boundingBox()).x;
        assert.equal(await x(parentId), await x(nested), 'all switches share a right edge');
        await always(nested).click();
        await tab(nested).waitFor({state:'attached'});
        assert.match(await tab(nested).innerText(), /Nested/);
        assert.equal(await tab(parentId).count(), 1);
        assert.equal(await tab(child).count() + await tab(other).count(), 0);
        assert.deepEqual(await page.evaluate(() => tabTest.data.docGroups[0].docs), [{id:parentId, recursive:true}]);
        assert.deepEqual(await page.evaluate(() => tabTest.data.docTabsAlwaysVisibleByGroup.work), [nested]);
        assert.ok(await always(nested).isChecked());
        await always(parentId).click();
        await tab(parentId).waitFor({state:'detached'});
        assert.equal(await tab(nested).count(), 1, 'parent switch does not cascade');
        await page.setViewportSize({width:390,height:800});
        assert.ok(await docRow(parentId).evaluate(el => el.scrollWidth <= el.clientWidth && el.offsetHeight <= 60), 'narrow source actions stay on the same row');
        assert.equal(await x(parentId), await x(nested));
        await expand(child).click();
        await expand(child).click();
        assert.ok(await always(nested).isChecked(), 're-expanding reads the saved value');
        await always(nested).click();
        await tab(nested).waitFor({state:'detached'});
        await always(other).click();
        await tab(other).waitFor({state:'attached'});
        assert.equal(await tab(parentId).count() + await tab(nested).count() + await tab(child).count(), 0);
        assert.deepEqual(await page.evaluate(() => tabTest.data.docTabsAlwaysVisibleByGroup.work), [other]);
        await always(other).click();
        await tab(other).waitFor({state:'detached'});
        await always(parentId).click();
        await tab(parentId).waitFor({state:'attached'});
        await page.setViewportSize({width:1280,height:800});
        // Simulate a host theme targeting branches differently from leaves.
        await page.addStyleTag({ content: 'details summary label span {color: red !important; font-weight:700}' });
        await page.locator('[data-tm-action="tmOpenSettingsDocPicker"]').click();
        const picker = page.locator('[data-tm-doc-picker-dialog]');
        await picker.locator('[data-tm-doc-picker-notebook] > summary').filter({hasText:'Files'}).click();
        await picker.getByText('Parent', {exact:true}).click();
        const pickerRow = picker.locator('[data-tm-doc-picker-row]').filter({hasText:'Other'}).first();
        assert.ok((await pickerRow.boundingBox()).height <= 30, 'compact desktop picker');
        await page.evaluate(() => window.tmCloseSettingsDocPicker());
        await page.evaluate(() => window.closeSettings());
        const search = page.locator('.tm-document-location-picker [type=search]');
        const pin = page.locator('.tm-doc-tabs-pin-toggle');
        const toggle = page.locator('.tm-doc-tabs-toggle');
        const actions = page.locator('.tm-doc-tabs-actions');
        const checkActions = async (label, showPin, showAdd) => {
            assert.equal(await pin.isVisible(), showPin, label);
            for (const overflow of [false, true]) {
                await tab(parentId).evaluate((el, overflow) => {
                    if (overflow) el.style.setProperty('min-width', '1200px', 'important');
                    else el.style.removeProperty('min-width');
                    tabTest.measure();
                }, overflow);
                assert.equal(await toggle.isVisible(), overflow, label);
                assert.equal(await add.isVisible(), showAdd, label);
                assert.equal(await actions.isVisible(), showAdd || showPin || overflow, `no empty gutter: ${label}`);
                const pane = await page.locator('.tm-doc-tabs-scroll').boundingBox();
                let right = pane.x + pane.width;
                for (const button of [add, toggle]) {
                    if (!await button.isVisible()) continue;
                    await button.click({trial:true});
                    const box = await button.boundingBox();
                    assert.ok(right <= box.x, `tab controls must not overlap: ${label}`);
                    right = box.x + box.width;
                }
            }
            await tab(parentId).evaluate(el => { el.style.removeProperty('min-width'); tabTest.measure(); });
        };
        for (const width of [768, 450, 769, 960]) {
            await page.locator('#host').evaluate((host, width) => host.style.width = width + 'px', width);
            await checkActions(`panel width ${width}`, width > 768, width > 768);
        }
        for (const mode of ['mobile', 'runtime-mobile', 'host-mobile-ui', 'dock']) {
            const modal = page.locator('#host .tm-modal').first();
            await modal.evaluate((el, mode) => el.classList.add('tm-modal--' + mode), mode);
            await checkActions(mode, false, true);
            assert.equal((await add.boundingBox()).width, 28, mode);
            await modal.evaluate((el, mode) => el.classList.remove('tm-modal--' + mode), mode);
        }
        await page.locator('#host').evaluate(host => host.style.width = '100%');
        await page.setViewportSize({width:390,height:800});
        const checkPickerBars = async () => {
            await search.waitFor();
            const dialog = page.locator('.tm-document-location-picker');
            assert.ok(await dialog.locator('header').evaluate(el => el.offsetHeight <= 44), 'compact picker title');
            assert.ok(await dialog.locator('.tm-doc-group-manager__picker-footer').evaluate(el =>
                el.offsetHeight <= 54 && el.scrollWidth <= el.clientWidth), 'single-row picker footer');
        };
        await checkActions('mobile viewport', false, false);
        const menuItems = page.locator('#tm-doc-tab-switcher-menu [data-tm-all-doc-main-row]');
        await page.locator('[data-tm-contextmenu-action="doc-tabs-blank"]').click({button:'right', position:{x:360, y:12}});
        await menuItems.first().click();
        await checkPickerBars();
        await page.locator('[data-tm-location-close]').click();
        await search.waitFor({state:'detached'});
        await page.setViewportSize({width:1280,height:800});
        await page.locator('[data-tm-contextmenu-action="doc-tabs-blank"]').click({button:'right'});
        await menuItems.first().waitFor();
        const menuIcons = await menuItems.evaluateAll(items => items.map(item => item.querySelector('svg path')?.getAttribute('d')));
        assert.ok(menuIcons[0] && menuIcons[0] === menuIcons[1], 'add document and new group share the plus icon');
        await menuItems.first().click();
        await checkPickerBars();
        await search.fill('Parent');
        await checkbox(child).waitFor();
        await checkbox(other).waitFor();
        const statusStyle = id => checkbox(id).locator('xpath=..').locator('.tm-doc-group-manager__picker-status').evaluate(el => {
            const style = getComputedStyle(el);
            return [style.color,style.fontWeight];
        });
        assert.deepEqual(await statusStyle(child), await statusStyle(other), 'branch and leaf status text matches under host styles');
        assert.ok(await checkbox(parentId).isDisabled());
        await checkbox(other).check();
        await search.fill('Outside');
        await checkbox(outside).check();
        await page.locator('[data-tm-location-confirm]').click();
        await tab(other).waitFor();
        await tab(outside).waitFor();
        assert.deepEqual(await page.evaluate(() => tabTest.data.docGroups[0].docs.map(d => d.id)),[parentId,outside]);
        assert.deepEqual(await page.evaluate(() => tabTest.data.docTabsAlwaysVisibleByGroup.work),[other]);
        // A newly created document can be added from its menu before the local list has refreshed.
        const newId = '20261104000001-created';
        await page.evaluate(async id => {
            tabTest.docs.push({id, name:'Just created', notebook:'files', path:'/Just created', storagePath:'/' + id + '.sy'});
            await tabTest.addDocs([id], 'work');
        }, newId);
        await tab(newId).waitFor();
        assert.match(await tab(newId).innerText(), /Just created/);
        assert.equal(await page.evaluate(id => tabTest.state.allDocuments.filter(doc => doc.id === id).length, newId), 1);
        await add.click();
        await search.fill('Fresh');
        await checkbox(fresh).check();
        await page.locator('[data-tm-location-confirm]').click();
        await page.waitForFunction(id => tabTest.state.activeDocId === id, fresh);
        await page.locator('[data-tm-click-action="add-in-doc"]').first().click();
        await page.waitForFunction(id => tabTest.state.quickAdd?.docId === id, fresh);
        await page.evaluate(() => window.tmQuickAddOpenDocPicker());
        const groups = page.locator('.tm-quick-add-picker__group-toggle');
        await groups.first().click();
        const row = id => page.locator(`#tmQuickAddDocList [data-doc-id="${id}"]`);
        await row(parentId).waitFor();
        await row(other).waitFor();
        assert.equal(await row(child).count() + await row(auto).count(), 0);
        await groups.last().click();
        await row(legacy).waitFor();
        assert.match(await row(newId).innerText(), /Just created/);
        await row(newId).click();
        assert.equal(await page.evaluate(() => tabTest.state.quickAdd.docId), newId);
        // Binding a notebook replaces the add action, including when the tab bar overflows.
        await page.evaluate(async () => {
            window.tmQuickAddClose();
            tabTest.data.docGroups[0].notebookId = 'book';
            await tabTest.load({forceRefreshScope:true, forceFreshTasks:true});
        });
        await tab(parentId).waitFor();
        assert.equal(await add.count(), 0, 'notebook group on desktop');
        assert.ok(await pin.isVisible());
        assert.equal(await tab(auto).count(), 0, 'automatic notebook document stays hidden until kept');
        await page.setViewportSize({width:390,height:800});
        await tab(parentId).evaluate(el => { el.style.setProperty('min-width','1200px','important'); tabTest.measure(); });
        await toggle.click({trial:true});
        assert.equal(await add.count(), 0, 'notebook group on narrow screens with overflow');
        await tab(parentId).evaluate(el => { el.style.removeProperty('min-width'); tabTest.measure(); });
        await page.setViewportSize({width:1280,height:800});
        await page.evaluate(() => window.tmOpenSettingsV2Page('docs','t-src'));
        await expand(parentId).click();
        await always(other).waitFor();
        assert.ok(await always(other).isChecked());
        assert.ok(await always(fresh).isChecked(), 'manual documents without children also have an inline switch');
        await page.setViewportSize({width:390,height:800});
        assert.ok(await sources.evaluate(el => el.scrollWidth <= el.clientWidth), 'no horizontal scrolling in tab settings');
        const name = await docRow(parentId).locator('.tm-doc-group-manager__source-name').boundingBox();
        const control = await always(parentId).boundingBox();
        assert.ok(control.x >= name.x + name.width && control.y <= name.y + name.height + 10, 'the switch stays beside the document on mobile');
        await always(parentId).click();
        await tab(parentId).waitFor({state:'detached'});
        assert.ok(await always(other).isChecked(), 'a child remains enabled after disabling its parent');
        assert.equal(await always(parentId).isChecked(), false, 'manual opt-out is still editable');
        const offState = await page.evaluate(async id => {
            const {data, syncSnapshot, applySync, load, scope} = tabTest;
            const targetData = {};
            applySync(syncSnapshot(data), {targetData});
            await load({forceRefreshScope:true});
            return { persisted:targetData.docTabsOnlyWithTasksByGroup.work,
                source:data.docGroups[0].docs.some(d => d.id === id), inScope:(await scope()).includes(id) };
        },parentId);
        assert.deepEqual(offState, {persisted:[parentId],source:true,inScope:true});
        assert.equal(await tab(parentId).count(), 0, 'refresh must not restore a disabled tab');
        await page.setViewportSize({width:1280,height:800});
        await page.evaluate(() => { window.closeSettings(); tabTest.state.quickAdd = {docId:''}; window.tmQuickAddOpenDocPicker(); });
        await groups.first().click();
        await row(parentId).click();
        assert.equal(await page.evaluate(() => tabTest.state.quickAdd.docId),parentId,'manual opt-out is still a task destination');
        await page.evaluate(() => { window.tmQuickAddClose(); window.tmOpenSettingsV2Page('docs','t-src'); });
        assert.equal(await always(parentId).isChecked(), false);
        await always(parentId).click();
        await tab(parentId).waitFor({state:'attached'});
        assert.equal(await docRow(parentId).count(), 1, 'a manual document is listed once');
        assert.ok(await always(parentId).isChecked());
        assert.deepEqual(await page.evaluate(() => tabTest.data.docTabsOnlyWithTasksByGroup), {}, 're-enabling removes the exception');
        await page.evaluate(() => { tabTest.failSave = true; });
        await always(parentId).click();
        assert.equal(await always(parentId).isChecked(), true, 'the switch rolls back on save error');
        assert.deepEqual(await page.evaluate(() => tabTest.data.docTabsOnlyWithTasksByGroup), {});
        await page.evaluate(() => { tabTest.failSave = false; });
        await expand('book').click();
        await always(auto).waitFor();
        assert.ok(!await always(auto).isChecked(), 'notebook documents default to off');
        assert.equal(await always('book').count(), 0, 'notebook roots have no document switch');
        await always(auto).click();
        await tab(auto).waitFor({state:'attached'});
        assert.deepEqual(await page.evaluate(() => tabTest.data.docTabsAlwaysVisibleByGroup.work),[other,auto]);
        await always(auto).click();
        await tab(auto).waitFor({state:'detached'});
        assert.equal(await always(auto).isChecked(), false, 'automatic documents stay editable when off');
        await page.evaluate(id => tabTest.exclude(id, true, 'work'), other);
        await expand(parentId).click();
        await always(child).waitFor();
        assert.equal(await docRow(other).count(), 0, 'excluded documents are not duplicated in the tree');
        assert.equal(await docRow(other, excluded).count(), 1);
        await excluded.locator('summary').click();
        await docRow(other, excluded).locator('button').click();
        await tab(other).waitFor({state:'attached'});
        await docRow(other, excluded).waitFor({state:'detached'});
        await expand(parentId).click();
        await always(other).waitFor();
        assert.ok(await always(other).isChecked(), 'restoring a document retains its previous visibility setting');
        await page.evaluate(() => window.closeSettings());
        await tab(other).click();
        await page.waitForFunction(id => tabTest.state.activeDocId === id, other);
        await page.evaluate(id => tabTest.setKeep('work',[id],false), other);
        await tab(other).waitFor({state:'detached'});
        assert.equal(await page.evaluate(() => tabTest.state.activeDocId), 'all');
        const policy = await page.evaluate(async ([parentId, child, other, auto, outside, legacy]) => {
            const {data, visible, scope, signature} = tabTest;
            const before = signature();
            const done = {id:parentId,tasks:[{id:'done',done:true}]};
            const kept = visible(done);
            data.docTabsOnlyWithTasksByGroup = {work:[parentId]};
            const ordinary = visible(done);
            const changed = before !== signature();
            data.docTabsOnlyWithTasksByGroup = {};
            data.docTabsAlwaysVisibleByGroup = {work:[auto,legacy]};
            data.docTabsManualArchivedByGroup = {work:[parentId]};
            const archived = !visible(done) && visible(done,{archiveMode:true});
            data.docGroups[0].excludedDocIds = [auto];
            const actual = await scope({forceRefreshScope:true});
            const empty = {id:parentId,tasks:[]};
            return { ordinary, kept, changed, archived, hidden:!actual.includes(auto),
                stale:actual.includes(legacy), emptyArchived:!visible(empty) && visible(empty,{archiveMode:true}),
                otherGroup:visible({id:auto,tasks:[]},{groupId:'all'}) };
        },ids);
        assert.deepEqual(policy,{ordinary:false,kept:true,changed:true,archived:true,hidden:true,stale:false,emptyArchived:true,otherGroup:false});
        const rollback = await page.evaluate(async ([, child,,,, legacy]) => {
            const before = JSON.stringify(tabTest.data.docGroups);
            const beforeKeep = JSON.stringify(tabTest.data.docTabsAlwaysVisibleByGroup);
            tabTest.failSave = true;
            await tabTest.setKeep('work', [child], true, {add:[legacy]});
            tabTest.failSave = false;
            return before === JSON.stringify(tabTest.data.docGroups) && beforeKeep === JSON.stringify(tabTest.data.docTabsAlwaysVisibleByGroup);
        }, ids);
        assert.ok(rollback, 'failed mixed selection leaves no uncommitted changes');
        await page.evaluate(async () => {
            tabTest.data.currentGroupId = 'all';
            tabTest.state.activeDocId = 'all';
            await tabTest.load({forceRefreshScope:true,forceFreshTasks:true});
        });
        await tab(legacy).waitFor();
        await tab(parentId).waitFor();
        await add.click();
        await search.fill('Child');
        await checkbox(child).check();
        await page.locator('[data-tm-location-confirm]').click();
        await page.waitForFunction(id => tabTest.state.activeDocId === id, child);
        assert.deepEqual(await page.evaluate(() => tabTest.data.selectedDocIds), [legacy]);
        assert.deepEqual(await page.evaluate(() => tabTest.data.docTabsAlwaysVisibleByGroup.all), [child]);
        await page.evaluate(() => { tabTest.state.quickAdd = {docId:''}; window.tmQuickAddOpenDocPicker(); });
        await groups.last().click();
        await row(child).click();
        assert.equal(await page.evaluate(() => tabTest.state.quickAdd.docId), child);
        // An excluded parent remains a source for its descendants, even in large trees.
        await page.evaluate(parent => {
            window.tmQuickAddClose();
            tabTest.data.currentGroupId = 'work';
            tabTest.data.docGroups[0].excludedDocIds = [parent];
            for (let n = 0; n < 90; n++) {
                const id = '20261104000004-doc' + String(n).padStart(4, '0');
                tabTest.docs.push({id, name:`Item ${n}`, notebook:'files', path:`/Parent/Item ${n}`,
                    storagePath:`/${parent}/${id}.sy`});
            }
            window.tmOpenSettingsV2Page('docs','t-src');
        }, parentId);
        assert.equal(await always(parentId).count(), 0, 'no switch on a child-only source');
        await expand(parentId).click();
        const more = sources.locator('[data-tm-more-sources]');
        await more.waitFor();
        const descendants = sources.locator('[data-tm-source-tree] [data-tm-tab-switch]');
        assert.equal(await descendants.count(), 80);
        await more.click();
        assert.equal(await descendants.count(), 92);
        assert.equal(await more.count(), 0);
        const inlineSearch = sources.locator('input[type=search]');
        await inlineSearch.fill('Nested');
        assert.equal(await descendants.count(), 1, 'search reaches a collapsed grandchild');
        await always(nested).waitFor();
        await inlineSearch.fill('');
        assert.equal(await descendants.count(), 80);
        assert.equal(await always(nested).count(), 0, 'clearing search restores the collapsed branch');
        await page.evaluate(() => window.closeSettings());
        // No columns in heading/time mode; status/quadrant keep their original columns.
        const board = page.locator('.tm-body--kanban');
        const create = board.locator('[data-tm-click-action="add-in-doc"]');
        for (const mode of ['heading','time','quadrant','status']) {
            await page.evaluate(([mode, id]) => {
                tabTest.data.kanbanBoardMode = mode;
                Object.assign(tabTest.state, {viewMode:'kanban', activeDocId:id});
                tabTest.applyFilters();
                tabTest.render();
                tabTest.render(); // The cached shell needs the same action.
            }, [mode, fresh]);
            await create.waitFor();
            assert.equal(await create.count(), 1, mode);
            assert.equal(await create.getAttribute('data-tm-doc-id'), fresh);
            if (mode === 'heading' || mode === 'time') {
                assert.equal(await board.locator('.tm-kanban-col').count(), 0);
                assert.ok(await board.locator('.tm-kanban-empty').evaluate(el => Number(getComputedStyle(el).zIndex) > 0),
                    'the canvas does not cover the empty state');
            } else {
                assert.ok(await board.locator('.tm-kanban-col').count() > 1);
            }
            await create.click();
            await page.waitForFunction(id => tabTest.state.quickAdd?.docId === id, fresh);
            await page.evaluate(() => window.tmQuickAddClose());
        }
        await page.evaluate(id => {
            // A real task hidden by filters is not an empty document.
            tabTest.state.taskTree.find(d => d.id === id).tasks = [{id:'hidden',root_id:id,done:true}];
            tabTest.render();
        }, fresh);
        assert.equal(await create.count(), 0);
        // Removing sources must update the mounted tabs without closing settings or switching tabs.
        await page.evaluate(async ([parent, child, , , , legacy, fresh]) => {
            const {state, data} = tabTest;
            data.currentGroupId = 'work';
            data.docGroups = [{id:'work',name:'Work',docs:[{id:parent,recursive:true},{id:fresh}]}];
            data.selectedDocIds = [legacy];
            data.docTabsAlwaysVisibleByGroup = {work:[child]};
            state.activeDocId = child;
            await tabTest.load({forceRefreshScope:true,forceFreshTasks:true});
            window.tmOpenSettingsV2Page('docs','t-src');
        }, ids);
        const removeSource = id => docRow(id).locator('.tm-doc-group-manager__text-action').click();
        await tab(fresh).waitFor({state:'attached'});
        await tab(child).waitFor({state:'attached'});
        await removeSource(fresh);
        await tab(fresh).waitFor({state:'detached'});
        assert.equal(await page.evaluate(() => tabTest.state.activeDocId), child, 'other tab stays active');
        await removeSource(parentId);
        await tab(parentId).waitFor({state:'detached'});
        await tab(child).waitFor({state:'detached'});
        assert.equal(await page.evaluate(() => tabTest.state.activeDocId), 'all', 'removed branch leaves no stale active child');
        await page.evaluate(async id => {
            window.closeSettings();
            tabTest.data.currentGroupId = 'all';
            tabTest.state.activeDocId = id;
            await tabTest.load({forceRefreshScope:true,forceFreshTasks:true});
            window.tmOpenSettingsV2Page('docs','t-src');
        }, legacy);
        await tab(legacy).waitFor({state:'attached'});
        await removeSource(legacy);
        await tab(legacy).waitFor({state:'detached'});
        assert.equal(await page.evaluate(() => tabTest.state.activeDocId), 'all');
        assert.deepEqual(await page.evaluate(() => tabTest.state.selectedDocIds), []);
        assert.deepEqual(errors, []);
        console.log('Document tab picker, empty document creation and responsive layout passed');
    } catch (error) {
        console.error(await page.evaluate(() => ({ active:window.tabTest?.state.activeDocId, docs:window.tabTest?.state.taskTree.map(d=>d.id), text:document.body.innerText.slice(-230).replaceAll(String.fromCharCode(10), " ") })));
        throw error;
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
