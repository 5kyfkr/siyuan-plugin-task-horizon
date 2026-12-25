'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

async function run() {
    const browser = await chromium.launch({ headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.stack || String(error)));
        await page.route('https://calendar.test/**', route => route.fulfill({
            contentType: 'text/html',
            body: '<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style><div id="root" data-tm-ui-mode="mobile" style="height:780px"></div>',
        }));
        await page.goto('https://calendar.test');
        await page.addStyleTag({ content: read('calendar-view.css') });
        await page.evaluate(() => {
            window.siyuan = {
                config: { system: { container: 'android' }, appearance: { mode: 0 } },
                languages: {},
                mobile: { tabs: { goBack: () => window.__calendarHostBackCalls += 1 } },
            };
            window.fetch = async () => ({ ok: true, status: 200, json: async () => ({ code: 0, data: [] }), text: async () => '' });
            window.__tmSuppressStorageWrites = true;
            window.__taskHorizonPluginIsMobile = true;
            window.__calendarHostBackCalls = 0;
            window.goBack = () => { window.__calendarHostBackCalls += 1; };
        });
        const model = read('src/task-horizon/main/task-runtime/50-task-model-and-repeat-utils.js');
        await page.addScriptTag({ content: model.slice(model.indexOf('function __tmParseTaskRepeatJson'), model.indexOf('function __tmGetTaskRepeatWeekdayLabel')) });
        for (const name of ['date', 'store', 'layout', 'renderer', 'interaction', 'engine']) {
            await page.addScriptTag({ content: read(`src/calendar/calendar-${name}.js`) });
        }
        await page.addScriptTag({ content: read('calendar-view.js').replace(
            '    globalThis.__tmCalendar = {',
            '    window.__calendarMobileBackTest = { state };\n    globalThis.__tmCalendar = {',
        ) });
        assert.equal(await page.evaluate(() => __tmCalendar.navigateToDate('2026-11-16')), true);
        assert.equal(await page.evaluate(() => __tmCalendar.mount(document.querySelector('#root'), {
            settingsStore: { loaded: true, data: { calendarDefaultViewMobile: 'timeGridDay' } },
        })), true);
        await page.locator('.tm-proto-time-col').waitFor();

        const point = await page.evaluate(() => {
            const column = document.querySelector('.tm-proto-time-col');
            const scroller = column.closest('.tm-proto-time-scroll');
            scroller.scrollTop = 200;
            const rect = column.getBoundingClientRect();
            const viewport = scroller.getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: viewport.top + Math.min(100, viewport.height / 2) };
        });
        await page.touchscreen.tap(point.x, point.y);
        const draft = page.locator('[data-tm-proto-draft] .tm-proto-schedule-draft-open');
        await draft.waitFor();
        await draft.tap();
        const editor = page.locator('.tm-proto-inline-schedule-editor.is-mobile-fullscreen');
        await editor.waitFor();

        await page.locator('[data-tm-proto-edit-date-card="start"]').tap();
        const timeHub = page.locator('.tm-proto-inline-time-hub');
        await timeHub.waitFor();
        await page.evaluate(() => window.goBack());
        await timeHub.waitFor({ state: 'detached' });
        assert.equal(await editor.count(), 1, 'Android Back closes the date picker before the schedule editor');
        assert.equal(await page.evaluate(() => window.__calendarHostBackCalls), 0,
            'closing the date picker consumes Back without leaving the plugin');

        await page.evaluate(() => window.goBack());
        await editor.waitFor({ state: 'detached' });
        assert.equal(await page.evaluate(() => window.__calendarHostBackCalls), 0,
            'Android Back closes the fullscreen cell editor without navigating the host');
        await page.evaluate(() => window.goBack());
        assert.equal(await page.evaluate(() => window.__calendarHostBackCalls), 1,
            'Back delegates to the host again after the plugin layer is closed');

        await page.evaluate(() => {
            const state = __calendarMobileBackTest.state;
            state.calendar.addEvent({
                id: 'android-back-more-event',
                title: 'Android 返回测试',
                start: new Date('2026-11-16T00:00:00'),
                end: new Date('2026-11-17T00:00:00'),
                allDay: true,
                extendedProps: { __tmSource: 'schedule', __tmScheduleId: 'android-back-more-schedule' },
            });
            const anchor = document.createElement('button');
            anchor.textContent = '+N';
            document.body.appendChild(anchor);
            state.__tmShowPrototypeMorePopover(anchor, '2026-11-16', state.calendar);
        });
        const morePopover = page.locator('.tm-proto-more-popover');
        await morePopover.waitFor();
        assert.ok(await morePopover.locator('[data-tm-proto-event="android-back-more-event"]').count() > 0);
        await page.evaluate(() => window.goBack());
        await morePopover.waitFor({ state: 'detached' });
        assert.equal(await page.evaluate(() => window.__calendarHostBackCalls), 1,
            'Android Back closes the +N more popover without navigating the host');
        assert.deepEqual(errors, [], errors.join('\n'));
        console.log('calendar mobile Android back closes date picker, cell editor and +N popover');
    } finally {
        await browser.close();
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
