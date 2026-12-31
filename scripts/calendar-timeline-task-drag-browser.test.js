'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('./i18n-browser-fixture');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
execFileSync(process.execPath, [path.join(__dirname, 'shortcut-sidebar-browser-fixture.js')], { cwd: root });
const boot = '__tmApplyAppearanceThemeVars();load();applyFilters();render();';
const html = read('output/playwright/shortcut-sidebar-plugin.html').replace(boot, `
    if (location.search === '?dock') {
        host.dataset.tmHostMode = 'dock';
        host.dataset.tmUiMode = 'mobile';
        state.timelineMobileSidebarExpanded = true;
    }
    state.viewMode = 'timeline';
    SettingsStore.data.calendarSideDockEnabled = false;
    SettingsStore.data.durationFormat = 'minutes';
    rows[0].duration = '45';
    rows[0].completionTime = '2026-12-10';
    ${boot}
    window.titleClicks = [];
    window.tmJumpToTask = window.tmOpenTaskDetail = id => titleClicks.push(id);
    window.dateUpdates = [];
    window.tmUpdateTaskDates = async (id, patch) => {
        dateUpdates.push({ id, patch });
        return { id, ...patch };
    };
`);

async function beginDrag(page, source) {
    const box = await source.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 25, y, { steps: 4 });
}

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.pathname.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: read(url.pathname.slice(1)) });
            return route.request().isNavigationRequest() ? route.fulfill({ contentType: 'text/html', body: html })
                : route.fulfill({ json: { code: 0, data: [] } });
        });
        const id = '20261014000000-taskaaa';
        const row = page.locator(`#tmTimelineLeftTable tr[data-id="${id}"]`);
        const title = row.locator('.tm-task-content-clickable');
        for (const host of ['dock', 'tab']) {
            await page.goto('http://127.0.0.1:54321/?' + host);
            await page.addStyleTag({ content: read('calendar-view.css') });
            for (const name of ['date', 'store', 'layout', 'renderer', 'interaction', 'engine']) {
                await page.addScriptTag({ content: read(`src/calendar/calendar-${name}.js`) });
            }
            await page.addScriptTag({ content: read('calendar-view.js') });

            assert.equal(await row.evaluate(el => el.draggable), host === 'tab');
            await title.click();
            assert.deepEqual(await page.evaluate(() => titleClicks), [id], host + ' keeps title clicks');
            await beginDrag(page, title);
            assert.equal(await page.evaluate(() => tmCalendarGetDraggingTaskId()), id, host + ' starts a task drag');
            const mini = page.locator('.tm-floating-mini-cal');
            const completionTime = '2026-12-17';
            const date = mini.locator(`[data-tm-mini-date="${completionTime}"]`);
            await date.waitFor();
            await mini.locator('.tm-floating-mini-cal__panel').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
            const day = await date.boundingBox();
            await page.mouse.move(day.x + day.width / 2, day.y + day.height / 2, { steps: 12 });
            await page.mouse.up();
            await mini.waitFor({ state: 'detached' });
            assert.deepEqual(await page.evaluate(() => dateUpdates), [{ id, patch: { completionTime } }]);
            assert.deepEqual(await page.evaluate(() => titleClicks), [id], host + ' suppresses clicks after dragging');
            assert.equal(await page.evaluate(() => tmCalendarGetDraggingTaskId()), '');
        }

        await page.evaluate(() => tmToggleCalendarSideDock(true));
        const dock = page.locator('.tm-calendar-side-dock');
        const grid = dock.locator('.tm-proto-time-col').first();
        await grid.waitFor();
        await dock.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
        const scroller = await dock.locator('.tm-proto-time-scroll').boundingBox();
        const column = await grid.boundingBox();
        await beginDrag(page, row.locator('.tm-task-content-cell'));
        await page.mouse.move(column.x + column.width / 2, scroller.y + scroller.height / 2, { steps: 18 });
        // The pointer hover sync and the side-panel repaint each run on a
        // separate animation frame. Wait for both so slower CI runners do not
        // sample an intermediate preview while the final drop uses the last pointer position.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const preview = grid.locator('[data-tm-proto-event="__tm-cal-drag-preview-main__"]');
        await preview.waitFor();
        const startMinute = Number(await preview.getAttribute('data-tm-proto-minute'));
        await page.mouse.up();
        await preview.waitFor({ state: 'detached' });
        await page.waitForFunction(() => __tmCalendar.getCachedTaskSchedules()?.length);
        const schedules = await page.evaluate(() => __tmCalendar.getCachedTaskSchedules().map(item => {
            const start = new Date(item.start);
            return {
                taskId: item.taskId,
                startMinute: start.getHours() * 60 + start.getMinutes(),
                duration: (new Date(item.end) - start) / 60000,
            };
        }));
        assert.deepEqual(schedules, [{ taskId: id, startMinute, duration: 45 }]);
        assert.equal(await page.evaluate(() => tmCalendarGetDraggingTaskId()), '');
        assert.deepEqual(errors, []);
        console.log('timeline task drag to floating date and calendar sidebar passed');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
