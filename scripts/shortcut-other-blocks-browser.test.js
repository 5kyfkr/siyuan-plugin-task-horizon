'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, [path.join(__dirname, 'shortcut-sidebar-browser-fixture.js')], { cwd: root });
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const fixture = read('output/playwright/shortcut-sidebar-plugin.html');
const OTHER_BLOCKS = '__tm_other_blocks__';
const OTHER_BLOCK_ID = '20261014000000-otheraa';
const loadReset = 'state.__tmLoadedDocIdsForTasks=ids;state.otherBlocks=[];';
assert.ok(fixture.includes(loadReset), 'fixture must keep its existing document load boundary');
const html = fixture.replace(loadReset, `state.__tmLoadedDocIdsForTasks=ids;{
    const refs=(SettingsStore.data.docGroups.find(group=>group.id===SettingsStore.data.currentGroupId)?.otherBlockRefs)||[];
    state.otherBlocks=refs.map(ref=>({id:ref.id,root_id:docA,content:'其他块任务',done:false,children:[]}));
}`);

async function run() {
    const server = http.createServer((req, res) => {
        if (req.url.endsWith('.css')) {
            res.setHeader('content-type', 'text/css');
            res.end(read(req.url.includes('basecoat') ? 'src/basecoat/basecoat.css' : 'task-horizon.css'));
        } else if (req.url.startsWith('/api/')) {
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ code: 0, data: [] }));
        } else {
            res.setHeader('content-type', 'text/html; charset=utf-8');
            res.end(html);
        }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true,
            ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
        const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('http://127.0.0.1:' + server.address().port + '/');
        await page.evaluate(() => {
            const test = window.shortcutTest;
            test.SettingsStore.data.docGroups.find(group => group.id === 'work').otherBlockRefs = [{ id: '20261014000000-otheraa' }];
            test.SettingsStore.data.currentGroupId = 'work';
            test.state.activeDocId = '__tm_other_blocks__';
            test.state.otherBlocks = [{ id: '20261014000000-otheraa', root_id: test.docA, content: '其他块任务', done: false, children: [] }];
            test.applyFilters();
            test.render();
        });
        await page.evaluate(() => window.shortcutTest.sidebar.edit());
        await page.waitForFunction(() => {
            const popup = document.querySelector('.tm-shortcut-popup');
            return popup && !popup.querySelector('.tm-shortcut-status').textContent.includes('正在加载文档');
        });
        const initial = await page.evaluate(() => {
            const popup = document.querySelector('.tm-shortcut-popup');
            const docSelect = popup.querySelector('select[data-field="docId"]');
            return {
                groupId: popup.querySelector('select[data-field="groupId"]').value,
                docId: docSelect.value,
                optionLabels: Array.from(docSelect.options).map(option => option.textContent),
                status: popup.querySelector('.tm-shortcut-status').textContent,
                path: popup.querySelector('.tm-shortcut-path').textContent,
                saveDisabled: popup.querySelector('[data-save]').disabled,
            };
        });
        assert.equal(initial.groupId, 'work');
        assert.equal(initial.docId, OTHER_BLOCKS, 'a new shortcut opened from the Other Blocks tab starts on that tab');
        assert.ok(initial.optionLabels.some(label => label.includes('其他块')), 'the Other Blocks tab must be a real selectable option');
        assert.ok(initial.optionLabels.every(label => !label.includes('已失效')), 'the special tab id must not be misread as an invalid document');
        assert.equal(initial.status, '', 'the dialog must not report a deleted document');
        assert.match(initial.path, /工作项目 → 其他块 →/);
        assert.equal(initial.saveDisabled, true, 'an unnamed shortcut still cannot be saved');

        await page.locator('.tm-shortcut-popup select[data-field="groupId"]').selectOption('all');
        await page.waitForFunction(otherBlocksId => {
            const popup = document.querySelector('.tm-shortcut-popup');
            if (!popup || popup.querySelector('.tm-shortcut-status').textContent.includes('正在加载文档')) return false;
            const select = popup.querySelector('select[data-field="docId"]');
            return select.value === 'all' && !Array.from(select.options).some(option => option.value === otherBlocksId);
        }, OTHER_BLOCKS);
        await page.locator('.tm-shortcut-popup select[data-field="groupId"]').selectOption('work');
        await page.waitForFunction(otherBlocksId => {
            const popup = document.querySelector('.tm-shortcut-popup');
            if (!popup || popup.querySelector('.tm-shortcut-status').textContent.includes('正在加载文档')) return false;
            return Array.from(popup.querySelector('select[data-field="docId"]').options).some(option => option.value === otherBlocksId);
        }, OTHER_BLOCKS);
        await page.locator('.tm-shortcut-popup select[data-field="tabGroupId"]').selectOption('iteration');
        await page.waitForFunction(otherBlocksId => {
            const popup = document.querySelector('.tm-shortcut-popup');
            if (!popup || popup.querySelector('.tm-shortcut-status').textContent.includes('正在加载文档')) return false;
            const select = popup.querySelector('select[data-field="docId"]');
            return select.value === 'all' && !Array.from(select.options).some(option => option.value === otherBlocksId);
        }, OTHER_BLOCKS);
        await page.locator('.tm-shortcut-popup select[data-field="tabGroupId"]').selectOption('');
        await page.waitForFunction(otherBlocksId => {
            const popup = document.querySelector('.tm-shortcut-popup');
            if (!popup || popup.querySelector('.tm-shortcut-status').textContent.includes('正在加载文档')) return false;
            return Array.from(popup.querySelector('select[data-field="docId"]').options).some(option => option.value === otherBlocksId);
        }, OTHER_BLOCKS);
        await page.locator('.tm-shortcut-popup select[data-field="docId"]').selectOption(OTHER_BLOCKS);
        await page.locator('.tm-shortcut-popup input[data-field="name"]').fill('其他块快捷项');
        await page.waitForFunction(() => {
            const button = document.querySelector('.tm-shortcut-popup [data-save]');
            return button && !button.disabled;
        });
        const validState = await page.evaluate(() => {
            const popup = document.querySelector('.tm-shortcut-popup');
            return {
                docId: popup.querySelector('select[data-field="docId"]').value,
                status: popup.querySelector('.tm-shortcut-status').textContent,
            };
        });
        assert.equal(validState.docId, OTHER_BLOCKS);
        assert.equal(validState.status, '');
        await page.locator('.tm-shortcut-popup [data-save]').click();
        await page.waitForFunction(() => !document.querySelector('.tm-shortcut-popup'));
        const saved = await page.evaluate(() => {
            const test = window.shortcutTest;
            return {
                item: test.shortcuts.items().find(item => item.name === '其他块快捷项'),
                activeDocId: test.state.activeDocId,
                groupId: test.SettingsStore.data.currentGroupId,
                taskIds: (test.state.filteredTasks || []).map(task => String(task?.id || '')),
            };
        });
        assert.equal(saved.item?.groupId, 'work');
        assert.equal(saved.item?.tabGroupId, '');
        assert.equal(saved.item?.docId, OTHER_BLOCKS);
        assert.equal(saved.item?.targetNames?.doc, '其他块');
        assert.equal(saved.groupId, 'work');
        assert.equal(saved.activeDocId, OTHER_BLOCKS, 'opening the saved shortcut keeps the Other Blocks tab active');
        assert.ok(saved.taskIds.includes(OTHER_BLOCK_ID), 'the shortcut shows the collected Other Blocks task');
        assert.deepEqual(errors, []);
        console.log('Shortcut Other Blocks: selection, group/tab-group transitions, save and reopen passed.');
    } finally {
        await browser?.close();
        await new Promise(resolve => server.close(resolve));
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
