'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');

(async () => {
    const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    try {
        const mobile = { newPage: options => browser.newPage({ ...options, hasTouch: true }) };
        const { page, errors } = await fixture(mobile, 'main', 390);
        await page.setViewportSize({ width: 390, height: 440 });
        await page.evaluate(() => {
            document.querySelector('#root').style.height = '440px';
            __railHosts.state.calendar.changeView('dayGridWeek', new Date(2026, 10, 16));
        });
        const grid = page.locator('.tm-proto-week-grid');
        await grid.waitFor({ timeout: 5000 });
        await page.evaluate(() => {
            const owner = __railHosts.state.calendar;
            owner.addEvent({
                id: 'scroll-card', title: 'Scroll', allDay: true,
                start: new Date(2026, 10, 20), end: new Date(2026, 10, 21),
                extendedProps: { __tmSource: 'schedule', __tmScheduleId: 'scroll-card' },
            });
            __railHosts.state.queuePrototypeSurfaceRender();
        });
        const card = grid.locator('[data-tm-proto-event="scroll-card"]');
        await card.waitFor({ timeout: 5000 });
        const bounds = await card.boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const point = delta => [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 - delta }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) });
        for (let dy = 20; dy <= 280; dy += 20) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(dy) });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForFunction(() => {
            const el = document.querySelector('.tm-proto-week-grid');
            return el.scrollTop > 0 && el.scrollTop >= el.scrollHeight - el.clientHeight - 1;
        }, null, { timeout: 3000 });
        const top = await grid.evaluate(el => el.scrollTop);
        await page.evaluate(() => {
            __railHosts.state.calendar.getEventById('scroll-card').setProp('title', 'Changed');
            __railHosts.state.queuePrototypeSurfaceRender();
        });
        await card.getByText('Changed').waitFor({ timeout: 3000 });
        assert.equal(await grid.evaluate(el => el.scrollTop), top, 'Editing the current week must keep the scroll position');
        await page.evaluate(() => __railHosts.state.calendar.gotoDate(new Date(2026, 10, 23)));
        await grid.locator('[data-tm-proto-day="2026-11-23"]').first().waitFor({ timeout: 3000 });
        assert.equal(await grid.evaluate(el => el.scrollTop), 0, 'A different week starts at the top');
        assert.deepEqual(errors, []);
        console.log('calendar short week grid touch scroll and edit tests passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
