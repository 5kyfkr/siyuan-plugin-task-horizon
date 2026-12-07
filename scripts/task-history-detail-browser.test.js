'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const messages = require('../i18n/zh-CN.json');
const manifest = require('../src/task-horizon/manifest.main.json');

const root = path.resolve(__dirname, '..');
const source = manifest.scripts.map(file => fs.readFileSync(path.join(root, 'src/task-horizon', file), 'utf8')).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const runtime = source.slice(0, startup) + `
    window.historyTest = {
        open: __tmShowTaskHistory,
        seed(task) {
            state.modal = document.querySelector('main');
            __tmCacheTaskInState(task);
        },
        leave() {
            state.modal.remove();
            state.modal = null;
        },
        stack: __tmModalStackBind,
        holdDetailRead() {
            const read = __tmEnsureTaskDetailFieldAttrs;
            __tmEnsureTaskDetailFieldAttrs = async (...args) => {
                historyTest.readStarted = true;
                await new Promise(resolve => { historyTest.release = resolve; });
                __tmEnsureTaskDetailFieldAttrs = read;
                return args[0];
            };
        },
    };
})();`;

async function main() {
    const taskId = '20261207120000-taskabc';
    const docId = '20261207120001-docabcd';
    const missingId = '20261207120002-missing';
    const entries = [
        { id: 'moved', taskId, title: 'Title at time of move', kind: 'move' },
        { id: 'missing', taskId: missingId, title: 'Unavailable task', kind: 'recycle' },
        { id: 'deleted', taskId: '20261207120003-deleted', title: 'Deleted permanently', kind: 'delete' },
    ].map((entry, index) => ({ ...entry, time: Date.now() - index }));
    const additionalEntries = Array.from({ length: 24 }, (_, index) => ({
        ...entries[2], id: `earlier-${index}`, title: `Earlier entry ${index}`, time: entries[0].time + (index % 2 ? -1 : 1) * (100 + index),
    }));
    const server = http.createServer((_req, res) => res.end('<!doctype html><meta name="viewport" content="width=device-width"><main><button id="origin">History</button></main>'));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true,
            ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
        for (const mobile of [false, true]) {
            const page = await browser.newPage({ viewport: { width: mobile ? 390 : 1280, height: 800 },
                isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
            page.setDefaultTimeout(5000);
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            let blockChecks = 0;
            let historyReads = 0;
            await page.route('**/api/**', route => route.fulfill({ json: { code: 0, data: [] } }));
            await page.route('**/api/file/getFile', route => {
                if (!route.request().postDataJSON().path.endsWith('/task-meta.json')) return route.fulfill({ json: {} });
                historyReads += 1;
                return route.fulfill({ json: { taskHistory: [...entries, ...additionalEntries] } });
            });
            await page.route('**/api/block/getBlockInfo', route => {
                blockChecks += 1;
                return route.fulfill({ json: route.request().postDataJSON().id === missingId
                    ? { code: -1 } : { code: 0, data: { rootID: docId } } });
            });
            await page.goto(`http://127.0.0.1:${server.address().port}`);
            await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
            await page.addScriptTag({ content: runtime });
            await page.evaluate(({ taskId, docId }) => {
                historyTest.seed({ id: taskId, root_id: docId, doc_name: 'Current document', content: 'Current task title', done: false });
                document.querySelector('#origin').onclick = event => void historyTest.open(event.currentTarget);
                window.tmJumpToTask = async id => { historyTest.jumped = id; return true; };
            }, { taskId, docId });
            const dialog = page.locator('dialog.tm-task-history');
            const rowAction = dialog.getByRole('button', { name: messages['task.historyOpenDetails'].replace('{name}', entries[0].title) });
            const row = dialog.locator('li').filter({ hasText: entries[0].title });
            const timestamp = row.locator('time');
            const deletedRow = dialog.locator('li').filter({ hasText: entries[2].title });
            const background = element => element.evaluate(node => getComputedStyle(node).backgroundColor);
            const locate = dialog.getByRole('button', { name: messages['task.historyLocateTask'].replace('{name}', entries[0].title) });
            const historyBody = dialog.locator('.tm-task-history__body');
            const detail = page.locator('#tm-task-detail-overlay');
            const closeDetail = detail.locator('[data-tm-detail="close"]');
            const activate = button => mobile ? button.tap() : button.click();
            const openHistory = async () => {
                await activate(page.locator('#origin'));
                await rowAction.waitFor();
            };

            await openHistory();
            assert.equal(await deletedRow.getByRole('button').count(), 0);
            await activate(dialog.getByRole('button', { name: messages['task.historyOpenDetails'].replace('{name}', entries[1].title) }));
            await dialog.getByText(messages['task.historyTaskUnavailable']).waitFor();
            assert.equal(await detail.count(), 0);
            if (!mobile) {
                const normalBackground = await background(row);
                await timestamp.hover();
                assert.notEqual(await background(row), normalBackground, 'hovering the timestamp highlights the whole row');
                await deletedRow.hover();
                assert.equal(await background(deletedRow), normalBackground, 'a deleted row does not highlight on hover');
            }
            await rowAction.evaluate(button => button.scrollIntoView({ block: 'center' }));
            const scrollBeforeDetail = await historyBody.evaluate(body => body.scrollTop);
            assert.ok(scrollBeforeDetail > 0, 'history must be scrolled before opening details');
            const readsBeforeDetail = historyReads;
            if (mobile) {
                const bounds = await rowAction.boundingBox();
                assert.ok(bounds.height >= 44, 'the mobile detail button needs a touch target');
                await timestamp.tap();
            } else {
                await rowAction.focus();
                await page.keyboard.press('Enter');
            }
            await dialog.waitFor({ state: 'detached' });
            await closeDetail.waitFor();
            assert.ok((await detail.textContent()).includes('Current task title')
                || await detail.locator('[value="Current task title"]').count() > 0);
            assert.equal(await closeDetail.evaluate(button => document.activeElement === button), true);
            await activate(closeDetail);
            await detail.waitFor({ state: 'detached' });
            await dialog.waitFor({ state: 'visible' });
            assert.equal(await historyBody.evaluate(body => body.scrollTop), scrollBeforeDetail);
            assert.equal(await rowAction.evaluate(button => document.activeElement === button), true);
            assert.equal(historyReads, readsBeforeDetail, 'restoring the existing list does not reload history');

            await page.evaluate(() => { historyTest.removeLower = historyTest.stack(() => { historyTest.lowerClosed = true; }); });
            await activate(rowAction);
            await closeDetail.waitFor();
            await page.keyboard.press('Escape');
            await detail.waitFor({ state: 'detached' });
            await dialog.waitFor({ state: 'visible' });
            assert.equal(await page.evaluate(() => historyTest.lowerClosed), undefined);
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'detached' });
            assert.equal(await page.evaluate(() => historyTest.lowerClosed), undefined);
            await page.evaluate(() => historyTest.removeLower());

            await openHistory();
            await activate(locate);
            await dialog.waitFor({ state: 'detached' });
            assert.equal(await page.evaluate(() => historyTest.jumped), taskId);

            await page.evaluate(() => historyTest.holdDetailRead());
            await openHistory();
            const bounds = await rowAction.boundingBox();
            const blankArea = { position: { x: Math.floor(bounds.width) - 3, y: 3 } };
            if (mobile) await rowAction.tap(blankArea);
            else await rowAction.click(blankArea);
            await page.waitForFunction(() => historyTest.readStarted);
            const checksWhileOpening = blockChecks;
            await activate(locate);
            assert.equal(blockChecks, checksWhileOpening, 'a pending detail open prevents a second navigation');
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'detached' });
            await page.evaluate(() => historyTest.release());
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
            assert.equal(await detail.count(), 0, 'a late detail read must not open a dialog after history is dismissed');
            await openHistory();
            await activate(rowAction);
            await closeDetail.waitFor();
            await page.evaluate(() => historyTest.leave());
            await activate(closeDetail);
            await detail.waitFor({ state: 'detached' });
            assert.equal(await dialog.count(), 0, 'closing details after leaving the manager does not restore history');
            assert.deepEqual(errors, []);
        }
        console.log('Task history detail handoff passed on desktop and mobile');
    } finally {
        await browser?.close();
        server.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
