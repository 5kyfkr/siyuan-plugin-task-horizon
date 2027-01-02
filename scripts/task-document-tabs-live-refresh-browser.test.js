'use strict';

// Mount the manager with synthetic documents. Only SiYuan's data and event transport are mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '../src/task-horizon', file), 'utf8');
const source = JSON.parse(read('manifest.main.json')).scripts.map(read).join('\n');
const runtime = source.slice(0, source.lastIndexOf("    if (document.readyState === 'loading') {")) + `
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    globalThis.__tmSuppressStorageWrites = true;
    window.tmTaskHorizonPerf = { disableTaskIndexPrewarm: true };
    __tmScheduleResolvedDocIdsPrewarm = () => false;
    SettingsStore.save = async () => {};
    WhiteboardStore.scheduleSave = () => {};
    __tmEnsureFilterRulesLoaded = async () => [];
    __tmFlushSqlTransactionsSafe = async () => true;
    window.live = { state, API, settings: SettingsStore.data, load: loadSelectedDocuments, applyFilters: () => applyFilters(), render: () => render(),
        emit: msg => __tmSqlCacheEventBusHandler({ detail: msg }),
        idle: () => !__tmWsTaskTxBatch && !__tmTxTaskRefreshTimer && !__tmTxTaskRefreshInFlight
            && !__tmDeletedTaskDocRefreshTimer && !__tmDeletedTaskDocRefreshInFlight && !state.viewRefreshTimer };
    __tmSetMount(document.querySelector('#host'));
    __tmApplyAppearanceThemeVars();
    applyFilters();
    render();
})();`;

const id = key => '20261223120000-' + key;
const [parent, empty, fresh, excluded, other, copied, child, kept, direct, taskDoc] =
    ['parent1', 'empty01', 'fresh01', 'exclude', 'other01', 'copied1', 'child01', 'kept001', 'direct1', 'taskdoc'].map(id);

async function setup([parent, empty, excluded, other, direct, taskDoc]) {
    const { API, state, settings, load } = live;
    const docs = live.docs = [];
    const rows = live.rows = {};
    const reads = live.reads = { scope: 0, tasks: 0, counts: 0 };
    live.add = (id, notebook = 'book', ancestor = '') => {
        docs.push({ id, notebook, name: id.split('-')[1], path: '/' + id, storagePath: '/' + (ancestor ? ancestor + '/' : '') + id + '.sy' });
    };
    live.edit = (id, action = 'insert') => {
        const task = { id: id.replace('120000-', '130000-'), root_id: id, doc_name: id.split('-')[1], content: 'Work', markdown: '- [ ] Work', children: [] };
        if (action === 'delete') delete rows[id];
        else rows[id] = task;
        if (action === 'create') live.emit({ cmd: 'create', data: { path: '/' + id + '.sy' } });
        else live.emit({ cmd: 'transactions', context: { rootIDs: [id] }, data: [{ doOperations: [
            { id: task.id, action, data: '<div data-type="NodeListItem" data-subtype="t"></div>' },
        ] }] });
    };
    live.notifyRemove = ids => {
        const removed = new Set(Array.isArray(ids) ? ids : [ids]);
        live.emit({ cmd: 'removeDoc', data: { ids: [...removed] } });
    };
    live.finishRemove = ids => {
        const removed = new Set(Array.isArray(ids) ? ids : [ids]);
        for (let index = docs.length - 1; index >= 0; index--) {
            if (removed.has(docs[index]?.id)) docs.splice(index, 1);
        }
        removed.forEach(id => delete rows[id]);
    };
    live.add(parent, 'files');
    live.add(direct);
    live.add(taskDoc, 'files', parent);
    rows[taskDoc] = { id: taskDoc + '-task', root_id: taskDoc, doc_name: 'taskdoc', content: 'Existing task', markdown: '- [ ] Existing task', children: [] };
    live.add(empty);
    live.add(excluded);
    live.add(other, 'unrelated');
    Object.assign(settings, { currentGroupId: 'work', selectedDocIds: [], newTaskDocId: '', recursiveDocLimit: 50,
        docGroups: [{ id: 'work', name: 'Work', notebookId: 'book', docs: [{ id: parent, recursive: true }, { id: direct }], excludedDocIds: [excluded] }],
        currentRule: null, filterRules: [], docTabsAutoHideEnabled: false });
    Object.assign(state, { allDocuments: docs.slice(), filterRules: [], viewMode: 'checklist', activeDocId: parent, openToken: 1 });
    API.lsNotebooks = async () => [];
    API.getAllDocuments = async () => structuredClone(docs);
    API.getDocMetaByIds = async ids => new Map(docs.filter(d => ids.includes(d.id)).map(d => [d.id, structuredClone(d)]));
    API.getNotebookDocuments = async box => { reads.scope++; return docs.filter(d => d.notebook === box); };
    API.getSubDocIds = async id => docs.filter(d => d.storagePath.includes('/' + id + '/')).map(d => d.id);
    API.getTaskCountsByDocuments = async ids => {
        reads.counts++;
        return { map: new Map(ids.map(id => [id, Number(!!rows[id])])) };
    };
    API.getTaskFreshnessByDocuments = async ids => ({ map: new Map(ids.map(id => [id, { exists: true, taskCount: Number(!!rows[id]) }])) });
    API.getTasksByDocuments = async ids => {
        reads.tasks++;
        return { tasks: structuredClone(ids.map(id => rows[id]).filter(Boolean)), limitReachedDocIds: [] };
    };
    API.getDocEnhanceSnapshot = async () => ({ flowRankMap: new Map(), headingContextMap: new Map() });
    API.resolveTaskChangeImpacts = async () => [];
    await load({ forceRefreshScope: true, forceFreshTasks: true });
}

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.request().isNavigationRequest()
            ? route.fulfill({ contentType: 'text/html', body: '<main id="host" data-tm-host-mode="tab" style="height:100vh"></main>' })
            : route.fulfill({ json: { code: 0, data: [] } }));
        await page.goto('http://fixture.invalid/');
        await page.addScriptTag({ content: runtime });
        await page.evaluate(setup, [parent, empty, excluded, other, direct, taskDoc]);
        const tab = id => page.locator(`.tm-doc-tab[data-tm-doc-id="${id}"]`);
        const idle = () => page.waitForFunction(() => live.idle());
        const edit = async (id, action) => {
            await page.evaluate(([id, action]) => live.edit(id, action), [id, action]);
            await idle();
        };
        const counts = () => page.evaluate(() => live.reads);
        assert.equal(await tab(parent).count(), 1);
        assert.equal(await tab(taskDoc).count(), 1, 'a task-bearing child document is initially visible');
        assert.equal(await tab(direct).count(), 1, 'direct source documents keep an empty tab');
        assert.equal(await tab(empty).count(), 0);
        await page.evaluate((docId) => {
            live.emit({ cmd: 'rename', data: { id: docId, title: 'Renamed task document' } });
        }, taskDoc);
        await idle();
        assert.match(await tab(taskDoc).innerText(), /Renamed task document/, 'rename updates an existing tab immediately');
        assert.equal(await page.evaluate(docId => live.state.flatTasks[docId + '-task']?.docName, taskDoc), 'Renamed task document', 'rename updates task document fields');
        const metadataReadsBeforeIcon = await counts();
        await page.evaluate((docId) => {
            live.emit({ cmd: 'transactions', data: [{ doOperations: [{
                id: docId,
                rootID: docId,
                action: 'updateAttrs',
                data: { old: { icon: '1f4c4' }, new: { icon: '1f600' } },
            }] }] });
        }, taskDoc);
        await idle();
        assert.equal(await page.evaluate(docId => live.state.taskTree.find(doc => doc.id === docId)?.icon, taskDoc), '1f600', 'document icon metadata is updated');
        assert.match(await tab(taskDoc).locator('.tm-doc-icon').innerText(), /😀/, 'document tab icon updates without switching tabs');
        assert.deepEqual(await counts(), metadataReadsBeforeIcon, 'icon-only metadata changes do not reload task rows');
        await page.evaluate((docId) => {
            live.emit({ cmd: 'transactions', data: [{ doOperations: [{
                id: docId,
                rootID: docId,
                action: 'updateAttrs',
                data: { old: { icon: '1f600' }, new: {} },
            }] }] });
        }, taskDoc);
        await idle();
        assert.equal(await page.evaluate(docId => live.state.taskTree.find(doc => doc.id === docId)?.icon, taskDoc), '', 'removing a document icon clears metadata');
        assert.equal(await tab(taskDoc).locator('.tm-doc-icon').count(), 0, 'removing a document icon does not restore the old icon');
        await page.evaluate(() => { live.settings.docDisplayNameMode = 'alias'; });
        const metadataReadsBeforeAlias = await counts();
        await page.evaluate((docId) => {
            live.emit({ cmd: 'transactions', data: [{ doOperations: [{
                id: docId,
                rootID: docId,
                action: 'updateAttrs',
                data: { old: { alias: '' }, new: { alias: 'Alias task document' } },
            }] }] });
        }, taskDoc);
        await idle();
        assert.match(await tab(taskDoc).innerText(), /Alias task document/, 'alias mode uses the updated alias');
        assert.equal(await page.evaluate(docId => live.state.flatTasks[docId + '-task']?.docName, taskDoc), 'Alias task document', 'alias changes update task display names');
        assert.deepEqual(await counts(), metadataReadsBeforeAlias, 'alias-only metadata changes do not reload task rows');
        await page.evaluate(() => {
            live.settings.docDisplayNameMode = 'name';
            live.state.viewMode = 'list';
            live.state.activeDocId = 'all';
            live.settings.columnOrder = ['content', 'doc'];
            live.applyFilters();
            live.render();
        });
        await page.locator(`tr[data-id="${taskDoc}-task"] td[data-tm-click-action="pick-document"]`).waitFor();
        const documentCell = page.locator(`tr[data-id="${taskDoc}-task"] td[data-tm-click-action="pick-document"]`);
        assert.ok((await documentCell.innerText()).trim(), 'the table renders the document name cell');
        await page.evaluate((docId) => {
            live.emit({ cmd: 'rename', data: { id: docId, title: 'List refreshed document' } });
        }, taskDoc);
        await idle();
        assert.equal(await page.evaluate(docId => live.state.flatTasks[docId + '-task']?.docName, taskDoc), 'List refreshed document', 'list/table task data uses the refreshed name');
        await page.waitForFunction((id) => document.querySelector(`tr[data-id="${id}-task"] td[data-tm-click-action="pick-document"]`)?.textContent.includes('List refreshed document'), taskDoc);
        assert.match(await documentCell.innerText(), /List refreshed document/, 'the table cell refreshes without switching views');
        await page.evaluate((taskId) => window.tmOpenTaskDetail(taskId), taskDoc + '-task');
        await page.locator('[data-tm-detail="location-doc"]').first().waitFor();
        assert.match(await page.locator('[data-tm-detail="location-doc"]').first().innerText(), /List refreshed document/, 'task detail shows the current document name');
        await page.evaluate((docId) => {
            live.emit({ cmd: 'rename', data: { id: docId, title: 'Detail refreshed document' } });
        }, taskDoc);
        await idle();
        await page.waitForFunction(() => document.querySelector('[data-tm-detail="location-doc"]')?.textContent.includes('Detail refreshed document'));
        assert.match(await page.locator('[data-tm-detail="location-doc"]').first().innerText(), /Detail refreshed document/, 'open task detail refreshes its document location');
        await page.evaluate(() => { live.state.detailTaskId = ''; document.querySelector('#tm-task-detail-overlay [data-tm-detail="close"]')?.click(); });
        await page.evaluate((id) => { live.state.activeDocId = id; live.state.viewMode = 'checklist'; live.applyFilters(); live.render(); }, parent);
        const before = await counts();
        await page.evaluate(([fresh, other, excluded]) => {
            live.add(fresh);
            live.emit({ cmd: 'create', data: { path: '/' + fresh + '.sy' } });
            live.edit(other);
            live.edit(excluded);
        }, [fresh, other, excluded]);
        await idle();
        assert.deepEqual(await counts(), { ...before, counts: before.counts + 1 }, 'one probe, no group reload for empty or unrelated roots');
        await edit(fresh, 'update');
        assert.equal(await tab(fresh).count(), 1, 'paragraph converted to first task');
        assert.match(await tab(fresh).innerText(), /fresh01/);
        assert.equal(await tab(other).count() + await tab(excluded).count(), 0);
        assert.equal(await page.evaluate(() => live.state.activeDocId), parent);
        const loaded = await counts();
        await edit(empty, 'insert');
        assert.equal(await tab(empty).count(), 1, 'first task in a loaded empty root');
        await edit(empty, 'delete');
        assert.equal(await tab(empty).count(), 0, 'last task removed');
        assert.equal((await counts()).scope, loaded.scope, 'existing roots stay incremental');
        await page.evaluate(([parent, copied, child, kept]) => {
            live.add(copied);
            live.add(child, 'files', parent);
            live.add(kept);
            live.settings.docTabsAlwaysVisibleByGroup = { work: [kept] };
            live.edit(copied, 'create');
            live.edit(child);
            live.emit({ cmd: 'create', data: { path: '/' + kept + '.sy' } });
        }, [parent, copied, child, kept]);
        await idle();
        for (const doc of [parent, fresh, copied, child, kept]) assert.equal(await tab(doc).count(), 1, doc);
        assert.equal((await counts()).scope, loaded.scope + 1, 'one scope refresh for the batch');
        await edit(kept, 'insert');
        await edit(kept, 'delete');
        assert.equal(await tab(kept).count(), 1, 'always-visible empty tab survives');
        await page.evaluate(id => live.notifyRemove(id), direct);
        await idle();
        assert.equal(await tab(direct).count(), 0, 'the deletion notification hides an explicit source while the old index still contains it');
        assert.equal(await tab(kept).count(), 1, 'unrelated always-visible tab remains');
        await page.evaluate(id => live.finishRemove(id), direct);
        await page.evaluate(id => live.emit({ cmd: 'databaseindexcommit', data: { rootIDs: [id] } }), direct);
        await idle();
        assert.equal(await tab(direct).count(), 0, 'the later index commit does not restore the deleted tab');
        await page.evaluate(id => live.notifyRemove(id), taskDoc);
        await idle();
        assert.equal(await tab(taskDoc).count(), 0, 'a task-bearing document disappears without selecting its tab');
        await page.evaluate(id => live.finishRemove(id), taskDoc);
        await page.evaluate(id => live.emit({ cmd: 'databaseindexcommit', data: { rootIDs: [id] } }), taskDoc);
        await idle();
        assert.equal(await tab(taskDoc).count(), 0, 'the later index commit leaves the deleted task document hidden');
        assert.deepEqual(errors, []);
        console.log('Document tabs follow new and existing task documents');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
