'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');

async function viewport(page) {
    return page.evaluate(() => {
        const scroller = document.querySelector('[data-tm-proto-month-scroll]');
        const top = scroller.querySelector('.tm-proto-month-scroll-head').getBoundingClientRect().bottom;
        const first = Array.from(scroller.querySelectorAll('.tm-proto-month-week-row'))
            .filter(row => row.getBoundingClientRect().bottom > top + 1)
            .sort((a, b) => a.offsetTop - b.offsetTop)[0];
        return {
            day: first.querySelector('[data-tm-proto-day]').dataset.tmProtoDay,
            top: scroller.scrollTop,
            height: first.getBoundingClientRect().height,
            title: document.querySelector('[data-tm-proto-title]').textContent,
        };
    });
}

async function settle(page) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

(async () => {
    const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    try {
        const { page, errors } = await fixture(browser, 'month');
        await page.evaluate(() => { releaseHistory(); });
        await page.locator('.tm-proto-month-cell[data-tm-proto-day="2026-11-16"]').waitFor();
        await settle(page);
        const initial = await viewport(page);
        const toggle = page.locator('[data-tm-proto-action="toggleDayPanel"]');
        const panel = page.locator('.tm-proto-day-panel');
        await toggle.click();
        await panel.waitFor();
        await toggle.click();
        await panel.waitFor({ state: 'detached' });
        await settle(page);
        assert.deepEqual(await viewport(page), initial, 'opening and closing the panel must preserve the month viewport');

        for (const count of [5, 3]) {
            await page.evaluate(value => {
                hostStore.data.calendarMonthMinVisibleEvents = value;
                __railHosts.state.queuePrototypeSurfaceRender();
            }, count);
            await settle(page);
            const current = await viewport(page);
            assert.equal(current.day, initial.day, 'a height change must preserve the first visible week');
            assert.equal(current.title, initial.title);
            assert.equal(current.top / current.height, initial.top / initial.height, 'the scroll offset must scale with row height');
            if (count === 5) assert.ok(current.height > initial.height);
            else assert.deepEqual(current, initial);
        }
        const targets = await page.evaluate(() => {
            const scroller = document.querySelector('[data-tm-proto-month-scroll]');
            const scrollTo = scroller.scrollTo;
            const targets = [];
            scroller.scrollTo = options => {
                targets.push(options.top);
                scrollTo.call(scroller, options);
            };
            try {
                for (const deltaY of [620, -240]) {
                    scroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY }));
                }
            } finally { delete scroller.scrollTo; }
            return targets;
        });
        assert.deepEqual(targets, [initial.top + 8 * initial.height, initial.top + 6 * initial.height],
            'each wheel event should request one target, preserving accumulated steps and direction changes');
        await page.waitForFunction(top => document.querySelector('[data-tm-proto-month-scroll]').scrollTop === top, targets[1]);
        assert.deepEqual(errors, []);
        console.log('calendar month scroll position, row height and panel transitions passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
