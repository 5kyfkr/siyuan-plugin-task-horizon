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
    window.headingSettingsTest = {
        state, SettingsStore, applyFilters,
        rows() { return __tmBuildTaskRowModel(); },
        mountKanban() {
            __tmKanbanColsHtmlCache = null;
            state.viewMode = 'kanban';
            applyFilters();
            state.modal.innerHTML = __tmBuildRenderSceneKanbanBodyHtml();
        },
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
        await page.evaluate(() => {
            const t = window.headingSettingsTest;
            const { state, SettingsStore: store } = t;
            const host = document.createElement('main');
            host.className = 'tm-modal';
            host.style.cssText = 'position:relative;inset:0;transform:none;width:100%;height:760px;background:var(--tm-bg-color);color:var(--tm-text-color);--tm-font-size:14px;--tm-bg-color:#f8fafb;--tm-header-bg:#eef2f4;--tm-text-color:#29353b;--tm-secondary-text:#64747b;--tm-primary-color:#307baa;--tm-border-color:#d6dfe3;font:14px/1.5 sans-serif;';
            document.body.append(host);
            state.modal = host;
            const docId = '20261104000000-aaaaaaa';
            const otherDocId = '20261104000000-bbbbbbb';
            const tasks = [
                { id: '20261104000000-ddddddd', root_id: docId, docId, content: '有任务', markdown: '- [ ] 有任务',
                    h2: '有任务', h2Id: 'h-active', h2Rank: 0, headingLevel: 'h2', done: false,
                    customStatus: 'todo', children: [] },
                { id: '20261104000000-eeeeeee', root_id: docId, docId, content: '已完成任务', markdown: '- [x] 已完成任务',
                    h2: '已完成任务', h2Id: 'h-hidden', h2Rank: 2, headingLevel: 'h2', done: true,
                    customStatus: 'done', taskMarker: 'X', children: [] },
            ];
            state.taskTree = [{ id: docId, name: '设置验证文档', tasks }, { id: otherDocId, name: '空白文档', tasks: [] }];
            state.allDocuments = state.taskTree.slice();
            state.flatTasks = Object.fromEntries(tasks.map((task) => [task.id, task]));
            state.__tmLoadedDocIdsForTasks = [docId, otherDocId];
            Object.assign(state, {
                activeDocId: 'all', showCompletedTasks: false, rule: {}, filterRules: [], currentRule: null,
                groupByDocName: true, groupByTime: false, groupByTaskName: false,
                quadrantEnabled: false, searchKeyword: '', otherBlocks: [], collapsedGroups: new Set(),
                kanbanDocHeadingsByDocId: {
                    [docId]: [
                        { id: 'h-active', content: '有任务', rank: 0 },
                        { id: 'h-empty', content: '空标题', rank: 1 },
                        { id: 'h-hidden', content: '已完成任务', rank: 2 },
                    ],
                    [otherDocId]: [{ id: 'h-other-empty', content: '另一篇的空标题', rank: 0 }],
                },
                kanbanDocHeadingsLevel: 'h2',
                kanbanDocHeadingsLoadedAt: Date.now(),
            });
            Object.assign(store.data, {
                currentGroupId: 'all', newTaskDocId: '', selectedDocIds: [docId, otherDocId],
                docH2SubgroupEnabled: true, taskHeadingLevel: 'h2',
                alwaysShowTaskDocHeadingGroups: false, showTasklessDocHeadingGroups: false,
                kanbanBoardMode: 'heading', kanbanAppearance: 'lanes',
                completedTasksInlineInGroups: true, pinTasksWithinGroups: false,
            });
            __tmTaskStore.acceptAuthoritative(tasks, {
                replaceAll: true, replaceDocuments: true, docIds: [docId, otherDocId], replaceStructure: true,
            });
            t.docId = docId;
        });
        const result = await page.evaluate(() => {
            const t = window.headingSettingsTest;
            const { state, SettingsStore: store } = t;
            const headingGroups = () => t.rows().filter((row) => row.type === 'group' && row.kind === 'h2')
                .map((row) => ({ label: row.label, count: row.count }));
            const docGroups = () => t.rows().filter((row) => row.type === 'group' && row.kind === 'doc')
                .map((row) => row.docId);
            const inventory = () => (state.taskDocHeadingGroupTasks || []).map((task) => task.id).sort();
            const run = (alwaysShow, showTaskless) => {
                store.data.alwaysShowTaskDocHeadingGroups = alwaysShow;
                store.data.showTasklessDocHeadingGroups = showTaskless;
                t.applyFilters();
                return { groups: headingGroups(), docs: docGroups(), inventory: inventory() };
            };
            const off = run(false, false);
            const withTasks = run(true, false);
            const withTaskless = run(false, true);
            state.activeDocId = t.docId;
            t.mountKanban();
            const kanbanKeys = Array.from(state.modal.querySelectorAll('.tm-kanban-col'), (el) => el.dataset.colKey);
            state.activeDocId = 'all';
            const both = run(true, true);
            return { off, withTasks, withTaskless, both, kanbanKeys };
        });
        assert.deepEqual(result.off, {
            groups: [{ label: '有任务', count: 1 }],
            docs: ['20261104000000-aaaaaaa'],
            inventory: [],
        }, 'both switches off keep only the visible task heading');
        assert.deepEqual(result.withTasks.groups, [
            { label: '有任务', count: 1 },
            { label: '已完成任务', count: 0 },
        ], 'the persistent setting keeps headings that still own hidden tasks');
        assert.deepEqual(result.withTaskless.groups, [
            { label: '另一篇的空标题', count: 0 },
            { label: '有任务', count: 1 },
            { label: '空标题', count: 0 },
        ], 'the taskless-heading setting adds only original headings with no task at all');
        assert.deepEqual(result.withTaskless.docs, ['20261104000000-bbbbbbb', '20261104000000-aaaaaaa'],
            'documents with only taskless headings are visible while the setting is on');
        assert.deepEqual(result.withTaskless.inventory, [
            '20261104000000-ddddddd',
            '20261104000000-eeeeeee',
        ], 'the inventory must also be built for the taskless-heading setting');
        assert.deepEqual(result.kanbanKeys, [
            'heading:20261104000000-aaaaaaa:h-active',
            'heading:20261104000000-aaaaaaa:h-empty',
        ], 'single-document heading kanban columns include the taskless heading only after enabling the setting');
        assert.deepEqual(result.both.groups, [
            { label: '另一篇的空标题', count: 0 },
            { label: '有任务', count: 1 },
            { label: '空标题', count: 0 },
            { label: '已完成任务', count: 0 },
        ], 'both settings compose in document heading order');
        assert.deepEqual(errors, [], 'taskless heading rendering must not throw browser errors');
        console.log('taskless document heading settings browser behavior passed');
    } finally {
        await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
})().catch((error) => { console.error(error); process.exitCode = 1; });
