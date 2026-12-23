'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map((file) => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0, 'missing runtime startup boundary');
runtime = runtime.slice(0, startup) + `
    window.boardArchiveScopeTest = {
        state, SettingsStore,
        project: () => __tmBuildCustomBoardProjection(),
        cacheSignature: () => __tmBuildCustomBoardProjectionCacheSignature(),
    };
    SettingsStore.loaded = true;
    SettingsStore.save = async () => {};
    WhiteboardStore.loaded = true;
    WhiteboardStore.scheduleSave = () => {};
})();`;

(async () => {
    const server = http.createServer((_req, res) => {
        res.setHeader('Content-Type', 'text/html');
        res.end('<!doctype html><html><body></body></html>');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.route('**/api/**', (route) => route.fulfill({ json: { code: 0, data: [] } }));
        await page.addStyleTag({ content: read('task-horizon.css') });
        await page.addScriptTag({ content: runtime });
        const result = await page.evaluate(() => {
            const t = window.boardArchiveScopeTest;
            const { state, SettingsStore: store } = t;
            const host = document.createElement('main');
            host.className = 'tm-modal';
            host.style.cssText = 'position:relative;inset:0;width:1100px;height:760px;';
            document.body.append(host);
            state.modal = host;
            const docs = {
                active: '20261224000000-aaaaaaa',
                manualArchived: '20261224000000-bbbbbbb',
                autoArchived: '20261224000000-ccccccc',
                manualUnarchived: '20261224000000-ddddddd',
                explicitArchived: '20261224000000-eeeeeee',
            };
            const docIds = Object.values(docs);
            const makeTask = (id, docId, done) => ({
                id, root_id: docId, docId, content: id, markdown: '- [' + (done ? 'x' : ' ') + '] ' + id,
                done, customStatus: done ? 'done' : 'todo', taskMarker: done ? 'X' : ' ',
                children: [], startDate: '', completionTime: '', updated: '20261224100000',
            });
            const tasks = [
                makeTask('task-active', docs.active, false),
                makeTask('task-manual-archived', docs.manualArchived, false),
                makeTask('task-auto-archived', docs.autoArchived, true),
                makeTask('task-manual-unarchived', docs.manualUnarchived, true),
                makeTask('task-explicit-archived', docs.explicitArchived, false),
            ];
            state.taskTree = docIds.map((id) => ({
                id, name: id, tasks: tasks.filter((task) => task.root_id === id),
            }));
            state.allDocuments = state.taskTree.slice();
            state.flatTasks = Object.fromEntries(tasks.map((task) => [task.id, task]));
            state.__tmLoadedDocIdsForTasks = docIds.slice();
            Object.assign(state, {
                viewMode: 'comboBoard', activeDocId: 'all', showCompletedTasks: true,
                groupByDocName: false, groupByTime: false, groupByTaskName: false,
                quadrantEnabled: false, currentRule: null, rule: {}, filterRules: [],
                otherBlocks: [], searchKeyword: '', collapsedGroups: new Set(),
                __tmCustomBoardSourceDocIdsByBoard: {
                    groups: docIds.slice(),
                    docs: [docs.explicitArchived],
                    all: docIds.slice(),
                },
                __tmCustomBoardSequenceScopesByBoard: {
                    groups: [{ kind: 'docGroup', boardKey: 'group-x', docIds: docIds.slice() }],
                    docs: [{ kind: 'docGroup', boardKey: 'group-x', docIds: [docs.explicitArchived] }],
                    all: [{ kind: 'docGroup', boardKey: 'all', docIds: docIds.slice() }],
                },
            });
            Object.assign(store.data, {
                currentGroupId: 'all', newTaskDocId: '', taskHeadingLevel: 'h2', columnOrder: [],
                kanbanBoardMode: 'status', kanbanAppearance: 'lanes', kanbanFillColumns: false,
                docH2SubgroupEnabled: false, completedTasksInlineInGroups: true,
                completedTasksTodayOnly: false, enableTomatoIntegration: false,
                docGroups: [{ id: 'group-x', name: 'Group X', entries: [] }],
                docTabCustomGroups: [],
                docTabsManualArchivedByGroup: {
                    'group-x': [docs.manualArchived, docs.explicitArchived],
                    all: [docs.manualArchived, docs.explicitArchived],
                },
                docTabsManualUnarchivedByGroup: {
                    'group-x': [docs.manualUnarchived],
                    all: [docs.manualUnarchived],
                },
                docTabsManualArchiveOnly: false,
                docTabsOnlyWithTasksByGroup: { 'group-x': docIds.slice(), all: docIds.slice() },
                docTabsAlwaysVisibleByGroup: {},
                customBoardSets: [{
                    id: 'archive-scope-set', name: 'Archive scope',
                    boards: [
                        { id: 'groups', name: '文档分组', groupMode: 'doc', scope: { mode: 'groups', groupIds: ['group-x'] } },
                        { id: 'docs', name: '指定文档', groupMode: 'doc', scope: { mode: 'docs', docIds: [docs.explicitArchived] } },
                        { id: 'all', name: '全部文档', groupMode: 'doc', scope: { mode: 'all' } },
                    ],
                }],
                activeCustomBoardSetId: 'archive-scope-set',
            });
            __tmTaskStore.acceptAuthoritative(tasks, {
                replaceAll: true, replaceDocuments: true, docIds: docIds.slice(), replaceStructure: true,
            });
            window.boardArchiveScopeTest.docs = docs;
            const columns = t.project();
            const taskIds = (id) => (columns.find((column) => column.id === id)?.tasks || [])
                .map((task) => task.id).sort();
            const signatureBefore = t.cacheSignature();
            store.data.docTabsManualArchivedByGroup = { 'group-x': [docs.explicitArchived] };
            const signatureAfterArchiveChange = t.cacheSignature();
            t.project();
            const groupsAfterUnarchive = (state.customBoardProjection.find((column) => column.id === 'groups')?.tasks || [])
                .map((task) => task.id).sort();
            return {
                groups: taskIds('groups'),
                docs: taskIds('docs'),
                all: taskIds('all'),
                groupsAfterUnarchive,
                signatureChanged: signatureBefore !== signatureAfterArchiveChange,
            };
        });
        assert.deepEqual(result.groups, ['task-active', 'task-manual-unarchived'],
            'document-group scope must exclude manually and automatically archived docs, but keep manually unarchived docs');
        assert.deepEqual(result.docs, ['task-explicit-archived'],
            'explicitly selected documents keep their tasks even when the document is archived');
        assert.deepEqual(result.all, ['task-active', 'task-manual-unarchived'],
            'all-documents scope follows the active document tabs too');
        assert.deepEqual(result.groupsAfterUnarchive, ['task-active', 'task-manual-archived', 'task-manual-unarchived'],
            'unarchiving a document immediately re-includes it in a document-group scope');
        assert.equal(result.signatureChanged, true,
            'archive changes must invalidate the combination-board projection cache');
        assert.deepEqual(errors, [], 'archived-document filtering must not throw browser errors');
        console.log('combination-board archived document scope browser test passed');
    } finally {
        await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
})().catch((error) => { console.error(error); process.exitCode = 1; });
