'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('./i18n-browser-fixture');

const source = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/30-dialogs-and-ui-foundation.js'), 'utf8');
function section(start, end) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from);
    assert.ok(from >= 0 && to > from, start);
    return source.slice(from, to);
}

test('move search defaults to all groups, distinguishes same names, and ignores a stale scope read', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
        await page.goto('about:blank');
        await page.addScriptTag({ content: [
            section('    function __tmOpenDocSearchPrompt(', '    function showChoiceButtonsPrompt('),
            section('    function __tmGetCurrentGroupSourceEntries(', '    function __tmGetCurrentDocTabSwitcherItems('),
        ].join('\n') });
        await page.evaluate(() => {
            const shared = { id: 'shared', name: '共享', path: '/共享', notebook: 'b' };
            const alpha = { id: 'alpha', name: '计划', path: '/甲/计划', notebook: 'a' };
            const beta = { id: 'beta', name: '计划', path: '/乙/计划', notebook: 'b' };
            const groupA = { id: 'A', name: '甲组', docs: ['alpha', 'shared'] };
            const groupB = { id: 'B', name: '乙组', docs: ['beta', 'shared', 'source'] };
            const empty = { id: 'empty', name: '空组', docs: [] };
            Object.assign(window, {
                state: { allDocuments: [shared, alpha, beta, { id: 'legacy', name: '旧配置文档' }], taskTree: [alpha] },
                SettingsStore: { data: { currentGroupId: 'A', docGroups: [groupA, groupB, empty], selectedDocIds: ['legacy'] } },
                esc: (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
                __tmGetDocRawName: (id) => id,
                __tmGetDocDisplayName: (doc) => doc.name,
                __tmGetDocAliasValue: (doc) => doc.alias,
                __tmGetNotebookDisplayName: (id) => id === 'a' ? '笔记本甲' : '笔记本乙',
                __tmRenderLucideIcon: () => '',
                __tmRenderDocIcon: () => '',
                __tmModalStackBind: () => () => {},
                __tmApplyPopupOpenAnimation: () => {},
                __tmGetGroupSourceEntries: (group) => group.docs.map((id) => ({ id })),
                __tmExpandSourceEntryDocIds: (entry, push) => push(entry.id),
                __tmNormalizeDocAliasValue: (value) => value || '',
                __tmNormalizeDocIconValue: (value) => value || '',
                __tmSortDocEntriesForTabs: (docs) => docs,
            });
            window.moveSelection = window.__tmOpenDocSearchPrompt('选择目标文档', [], {
                groups: [groupA, groupB, empty],
                async loadDocs(groupId) {
                    const docs = await __tmResolveCurrentGroupAllDocEntries({ groupId, excludeDocId: 'source', strictScope: true });
                    if (groupId === 'A') await new Promise((resolve) => { window.finishGroupA = resolve; });
                    return docs;
                },
            });
        });
        const group = page.getByRole('combobox', { name: '文档分组' });
        const input = page.locator('[data-tm-doc-search-input]');
        const results = page.locator('[data-tm-doc-search-list]');
        assert.equal(await group.inputValue(), 'all');
        await results.getByText('笔记本甲/甲/计划').waitFor();
        assert.equal(await results.getByText('笔记本乙/乙/计划').count(), 1);
        assert.equal(await results.getByText('共享', { exact: true }).count(), 1);
        assert.equal(await results.getByText('旧配置文档', { exact: true }).count(), 1);
        assert.equal(await results.getByRole('button').count(), 4);
        await group.selectOption('A');
        await group.selectOption('empty');
        await results.getByText('此范围内没有其他可移动到的文档').waitFor();
        await page.evaluate(async () => { window.finishGroupA(); await new Promise(requestAnimationFrame); });
        assert.equal(await results.getByRole('button').count(), 0);
        await group.selectOption('B');
        await input.fill('/乙/');
        await results.getByText('笔记本乙/乙/计划').waitFor();
        assert.equal(await results.getByRole('button').count(), 1);
        await input.press('Enter');
        const selection = await page.evaluate(() => window.moveSelection);
        assert.equal(selection.id, 'beta');
        assert.equal(selection.groupId, 'B');
        assert.equal(await page.evaluate(() => SettingsStore.data.currentGroupId), 'A');
        await page.evaluate(() => {
            window.legacySelection = window.__tmOpenDocSearchPrompt('选择文档', [{ id: 'old', name: '旧文档' }]);
        });
        await results.getByRole('button', { name: /旧文档/ }).click();
        assert.equal(await page.evaluate(() => window.legacySelection), 'old');
    } finally {
        await browser.close();
    }
});


test('the inline menu switches groups and only offers documents with unfinished tasks', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
        await page.goto('about:blank');
        await page.addStyleTag({ path: path.join(__dirname, '../task-horizon.css') });
        const picker = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/task-runtime/51-whiteboard-and-link-runtime.js'), 'utf8');
        const start = picker.indexOf('    window.tmPickTaskDocInline =');
        const end = picker.indexOf('    window.tmEditPriority =', start);
        assert.ok(start >= 0 && end > start);
        await page.addScriptTag({ content: [
            section('    function __tmGetDocTaskStateForTabs(', '    function __tmDocHasUndoneTasks('),
            section('    function __tmNormalizeLucideIconName(', '    function __tmRenderInlineIcon('),
            section('    function __tmOpenDocSearchPrompt(', '    function showChoiceButtonsPrompt('),
            picker.slice(start, end),
        ].join('\n') });
        await page.evaluate(() => {
            const groups = [{ id: 'A', name: '甲组' }, { id: 'B', name: '乙组' }, { id: 'empty', name: '空组' }];
            const currentDoc = { id: 'source', name: '来源文档', tasks: [{ id: 'task', done: false }] };
            const activeDoc = { id: 'active', name: '甲组待办', tasks: [{ id: 'a1', done: false }] };
            const doneDoc = { id: 'done', name: '甲组已完成', tasks: [{ id: 'a2', done: true }] };
            const foreignDocs = [{ id: 'todo-b', name: '乙组待办' }, { id: 'done-b', name: '乙组已完成' }, { id: 'empty-b', name: '乙组空文档' }];
            Object.assign(window, {
                state: { taskTree: [currentDoc, activeDoc, doneDoc] },
                SettingsStore: { data: { currentGroupId: 'A', docGroups: groups } },
                __tmTaskStateKernel: { getTask: () => ({ id: 'task', docId: 'source' }) },
                __tmEnsureEditableTaskLike: () => true,
                __tmGetVisibleDocTabsForCurrentGroup: () => [currentDoc, activeDoc, doneDoc],
                __tmResolveDocGroupName: (group) => group.name,
                __tmGetDocGroupById: (id) => groups.find((group) => group.id === id),
                __tmGetDocDisplayName: (doc) => doc.name,
                __tmIsDocInCurrentTaskScope: (id) => state.taskTree.some((doc) => doc.id === id),
                __tmResolveCurrentGroupAllDocEntries: async ({ groupId }) => groupId === 'B' ? foreignDocs : [],
                __tmOpenInlineEditor: (anchor, build) => {
                    const editor = document.createElement('div');
                    editor.id = 'editor';
                    editor.className = 'tm-inline-editor';
                    document.body.append(editor);
                    build({ editor, close: () => editor.remove() });
                },
                __tmRenderDocIcon: () => '',
                __tmModalStackBind: () => () => {},
                __tmApplyPopupOpenAnimation: () => {},
                esc: String,
                __tmEscAttr: String,
                __TM_TASK_INDEX_QUERY_LIMIT: 10,
                API: { getTasksByDocuments: async () => ({ tasks: [
                    { id: 'b1', root_id: 'todo-b', done: false },
                    { id: 'b2', root_id: 'done-b', done: true },
                    { id: 'b3', root_id: 'done-b', parentTaskId: 'b2', done: false },
                ] }) },
                __tmRequireTaskMutation: () => (id, payload) => { window.movePayload = payload; },
            });
            void tmPickTaskDocInline('task', document.body);
        });
        const editor = page.locator('#editor');
        const group = editor.getByRole('combobox', { name: '文档分组' });
        const search = editor.getByRole('button', { name: '搜索文档', exact: true });
        assert.equal(await search.count(), 1);
        assert.equal(await search.textContent(), '');
        const groupBounds = await group.boundingBox();
        const searchBounds = await search.boundingBox();
        assert.ok(groupBounds && searchBounds);
        assert.equal(searchBounds.y, groupBounds.y);
        assert.equal(groupBounds.height, 32);
        assert.equal(searchBounds.height, 32);
        assert.ok(searchBounds.x >= groupBounds.x + groupBounds.width, 'search button sits to the right of the group selector');
        const icon = search.locator(':scope > [aria-hidden="true"]:first-child [data-tm-lucide="search"] svg');
        await icon.waitFor();
        const chevron = editor.locator('.tm-task-doc-picker__chevron');
        await chevron.locator('svg.tm-inline-icon__svg path').waitFor();
        assert.equal(await chevron.evaluate((element) => getComputedStyle(element).transition), 'transform 0.12s');
        const waitForChevron = (open, transform) => page.waitForFunction(({ open, transform }) => {
            const select = document.querySelector('#editor select');
            return select.matches(':open') === open && getComputedStyle(select.nextElementSibling).transform === transform;
        }, { open, transform });
        await waitForChevron(false, 'none');
        await group.click();
        await waitForChevron(true, 'matrix(-1, 0, 0, -1, 0, 0)');
        await page.keyboard.press('Escape');
        await waitForChevron(false, 'none');
        assert.equal(await group.inputValue(), 'A');
        assert.equal(await editor.getByRole('button', { name: '甲组待办' }).count(), 1);
        assert.equal(await editor.getByRole('button', { name: '甲组已完成' }).count(), 0);
        await group.selectOption('empty');
        await editor.getByText('当前分组暂无其他含未完成任务的文档').waitFor();
        await search.waitFor();
        await group.selectOption('B');
        const target = editor.getByRole('button', { name: '乙组待办' });
        await target.waitFor();
        assert.equal(await editor.getByRole('button', { name: '乙组已完成' }).count(), 0);
        assert.equal(await editor.getByRole('button', { name: '乙组空文档' }).count(), 0);
        await target.click();
        assert.equal(await page.evaluate(() => window.movePayload.targetDocId), 'todo-b');
        assert.equal(await page.evaluate(() => SettingsStore.data.currentGroupId), 'A');
        await page.evaluate(() => { void tmPickTaskDocInline('task', document.body); });
        await group.selectOption('B');
        await search.click();
        assert.equal(await editor.count(), 0);
        assert.equal(await page.locator('[data-tm-doc-search-group]').inputValue(), 'all');
    } finally {
        await browser.close();
    }
});
