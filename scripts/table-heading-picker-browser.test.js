'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('./i18n-browser-fixture');
const manifest = require('../src/task-horizon/manifest.main.json');
const root = path.resolve(__dirname, '..');
const source = manifest.scripts.map(file => fs.readFileSync(path.join(root, 'src/task-horizon', file), 'utf8')).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const runtime = source.slice(0, startup) + `
    const reference = "((20261201120002-refabcd 'Roadmap'))";
    const task = __tmCacheTaskInState({ id: '20261201120000-taskabc', root_id: '20261201120001-docabcd',
        content: 'Example', h2Id: 'heading-60', h2: reference });
    state.modal = document.querySelector('main');
    state.viewMode = 'list';
    state.groupByTime = false;
    state.taskTree = [{ id: task.root_id, name: 'Project' }];
    SettingsStore.data.docH2SubgroupEnabled = true;
    state.filteredTasks = [task];
    __tmBindManagerActions(state.modal);
    window.renderHeading = (text = reference, grouped = false) => {
        state.groupByDocName = grouped;
        task.h2 = text;
        document.querySelector('tbody').innerHTML = renderTaskList({ colOrder: ['h2'] });
    };
    window.timelineHeading = () => {
        const row = document.createElement('tr');
        row.innerHTML = __tmRenderTimelineTaskCellsHtml(task, { columnOrder: ['h2'] });
        return row.cells[0].innerHTML;
    };
    renderHeading();
    __tmWarmKanbanDocHeadings = async ([docId]) => {
        state.kanbanDocHeadingsByDocId = { [docId]: Array.from({ length: 90 }, (_, i) => ({
            id: 'heading-' + i, content: i === 60 ? task.h2 : 'Heading ' + i,
        })) };
    };
    window.moves = [];
    window.__tmRequireTaskMutation = () => (id, payload) => moves.push({ id, ...payload });
})();`;

test('table heading cells and inline picker', async t => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().isNavigationRequest()
        ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><main><table class="tm-table"><tbody></tbody></table></main>' })
        : route.fulfill({ json: { code: 0, data: [] } }));
    await page.goto('http://localhost/');
    await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
    await page.addScriptTag({ content: runtime });
    assert.deepEqual(errors, []);
    const cell = page.locator('[data-tm-click-action="pick-heading"]');
    await t.test('renders reference labels without changing ordinary headings', async () => {
        assert.equal(await cell.textContent(), 'Roadmap');
        await page.evaluate(() => renderHeading('Plan: ((20261201120002-refabcd "R&D"))'));
        assert.equal(await cell.textContent(), 'Plan: R&D');
        await page.evaluate(() => renderHeading('## Plain & simple'));
        assert.equal(await cell.textContent(), 'Plain & simple');
        await page.evaluate(() => renderHeading(''));
        assert.equal(await cell.textContent(), await page.evaluate(() => __tmT('common.none')));
    });
    await t.test('uses the group label formatting in both heading columns without the level icon', async () => {
        const label = page.locator('[data-group-kind="h2"] .tm-group-label .tm-icon-label');
        for (const [text, selector] of [
            ['## ==Milestone== & ++review++', 'mark'],
            ["Plan: ((20261201120002-refabcd 'Roadmap'))", '[data-tm-block-ref-id="20261201120002-refabcd"]'],
        ]) {
            await page.evaluate(value => renderHeading(value, true), text);
            const expected = await label.locator('> span:last-child').innerHTML();
            assert.equal(await label.locator(selector).count(), 1);
            assert.equal(await cell.innerHTML(), expected);
            assert.equal(await page.evaluate(() => timelineHeading()), expected);
        }
    });
    await t.test('fits above or below the cell and scrolls to both ends', async () => {
        await page.evaluate(() => renderHeading());
        const editor = page.locator('.tm-inline-editor');
        const buttons = editor.getByRole('button');
        const fullyVisible = el => {
            const rect = el.getBoundingClientRect();
            const list = el.parentElement.getBoundingClientRect();
            return rect.top >= list.top - 1 && rect.bottom <= list.bottom + 1;
        };
        for (const nearBottom of [false, true]) {
            const viewport = nearBottom ? { width: 320, height: 410 } : { width: 800, height: 600 };
            await page.setViewportSize(viewport);
            await page.locator('main').evaluate((el, bottom) => {
                el.style.cssText = 'position:fixed;right:8px;' + (bottom ? 'bottom:8px' : 'top:8px');
            }, nearBottom);
            await cell.click();
            await buttons.last().waitFor({ state: 'attached' });
            const box = await editor.boundingBox();
            const anchor = await cell.boundingBox();
            assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, JSON.stringify(box));
            assert.ok(box.x >= 0 && box.x + box.width <= viewport.width);
            assert.ok(nearBottom ? box.y + box.height <= anchor.y : box.y >= anchor.y + anchor.height);
            assert.equal(await buttons.count(), 91);
            const selected = editor.locator('[aria-current="true"]');
            assert.equal(await selected.textContent(), 'Roadmap');
            assert.ok(await selected.evaluate(fullyVisible), 'open at the current heading');
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await page.mouse.wheel(0, nearBottom ? 5000 : -5000);
            const target = nearBottom ? buttons.last() : buttons.first();
            await page.waitForFunction(fullyVisible, await target.elementHandle());
            await target.click();
            assert.equal(await editor.count(), 0);
        }
        assert.deepEqual(await page.evaluate(() => moves.map(({ mode, headingId }) => [mode, headingId || ''])),
            [['docTop', ''], ['heading', 'heading-89']]);
    });
    assert.deepEqual(errors, []);
});
