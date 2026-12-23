'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');

async function verifyResize(browser, { view, scale, visibleRange, edge, initial, targets, release, scrollDuringDrag = false, touch = false }) {
    const main = view === 'main';
    const { page, errors } = await fixture(browser, view === 'calendar' ? 'month' : view === 'main' ? 'main' : 'side', touch ? 390 : 1280);
    const label = `${main ? 'main calendar' : `${view} sidebar`} at ${scale}x, ${edge} edge${touch ? ', touch' : ''}`;
    let touchSession;
    try {
        if (view === 'calendar') {
            assert.equal(await page.evaluate(() => {
                releaseHistory();
                const root = document.createElement('div');
                root.id = 'tmCalendarSideDockTimeline';
                root.style.cssText = 'position:absolute;right:0;top:0;width:360px;height:900px;z-index:5';
                document.body.appendChild(root);
                return __tmCalendar.mountSideDayTimeline(root, {
                    settingsStore: hostStore, date: '2026-11-16', enableExternalDrag: false,
                });
            }), true);
        }
        const grid = page.locator(main ? '#root .tm-proto-main-view' : '#tmCalendarSideDockTimeline');
        if (!main) await grid.locator('.tm-proto-tomato-rail').first().waitFor();
        await page.evaluate(({ view, scale, visibleRange, initial }) => {
            if (!!__railHosts.state.calendar !== (view !== 'list')) throw new Error('Unexpected calendar host');
            const [calendarVisibleStartTime, calendarVisibleEndTime] = visibleRange;
            Object.assign(hostStore.data, { calendarVisibleStartTime, calendarVisibleEndTime });
            localStorage.setItem('tm_calendar_desktop_timeline_scale', String(scale));
            localStorage.setItem('tm_calendar_mobile_timeline_scale', String(scale));
            const calendar = view === 'main' ? __railHosts.state.calendar : __railHosts.state.sideDay.calendar;
            if (view === 'main') calendar.changeView('timeGridDay', new Date(2026, 10, 16));
            const [start, end] = initial.map(minute => new Date(2026, 10, 16, 0, minute));
            calendar.addEvent({ id: 'resize-probe', title: 'Resize probe', start, end, editable: true, allDay: false,
                extendedProps: { __tmSource: 'schedule' } });
            window.resizeSubmissions = [];
            calendar.dispatchEventResize = (id, start, end) => {
                resizeSubmissions.push([start, end].map(date => date.getHours() * 60 + date.getMinutes()));
                calendar.getEventById(id).setDates(start, end);
                return true;
            };
        }, { view, scale, visibleRange, initial });

        const canvas = grid.locator('.tm-proto-time-canvas').first();
        const card = canvas.locator('.tm-proto-time-col > [data-tm-proto-event="resize-probe"]');
        await card.waitFor();
        await canvas.evaluate(canvas => {
            const morning = canvas.querySelector('.tm-proto-time-label[data-tm-proto-minute="540"]');
            canvas.closest('.tm-proto-time-scroll').scrollTop = morning.getBoundingClientRect().top - canvas.getBoundingClientRect().top - 60;
        });
        const bounds = await card.boundingBox();
        const dispatchTouch = async (type, x, y) => touchSession.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }],
        });
        if (touch) {
            touchSession = await page.context().newCDPSession(page);
            await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
            // Mobile requires a completed tap to select the card before its resize handles can engage.
            await dispatchTouch('touchStart', bounds.x + bounds.width - 24, bounds.y + bounds.height / 2);
            await dispatchTouch('touchEnd');
            await card.waitFor({ state: 'visible' });
            await page.waitForFunction(() => document.querySelector('[data-tm-proto-event="resize-probe"]')?.classList.contains('tm-proto-event--resize-selected'));
        } else {
            await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        }
        const handle = await card.locator(`[data-tm-proto-resize="${edge}"]`).boundingBox();
        const x = handle.x + handle.width / 2;
        const handleY = handle.y + handle.height / 2;
        if (touch) await dispatchTouch('touchStart', x, handleY);
        else {
            await page.mouse.move(x, handleY);
            await page.mouse.down();
        }

        const gridY = minute => canvas.evaluate((canvas, minute) => {
            const lineY = slot => canvas.querySelector(`.tm-proto-time-lines [data-tm-proto-minute="${slot}"]`).getBoundingClientRect().top;
            const slot = Math.floor(minute / 30) * 30;
            return slot === minute ? lineY(slot) : (lineY(slot) + lineY(slot + 30)) / 2;
        }, minute);
        const scroller = grid.locator('.tm-proto-time-scroll');
        let scrolledTop;
        const startEdge = edge === 'start';
        const rangeAt = minute => startEdge
            ? [Math.min(minute, initial[1] - 30), initial[1]]
            : [initial[0], Math.max(minute, initial[0] + 30)];
        for (const minute of targets) {
            const y = await gridY(minute);
            if (touch) await dispatchTouch('touchMove', x, y);
            else await page.mouse.move(x, y);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const preview = await card.evaluate((card, startEdge) => ({
                range: [+card.dataset.tmProtoMinute, +card.dataset.tmProtoEndMinute],
                y: card.getBoundingClientRect()[startEdge ? 'top' : 'bottom'],
            }), startEdge);
            const expected = rangeAt(minute);
            assert.deepEqual(preview.range, expected, `${label} preview at minute ${minute}`);
            const expectedY = expected[startEdge ? 0 : 1] === minute ? y : await gridY(expected[startEdge ? 0 : 1]);
            assert.ok(Math.abs(preview.y - expectedY) < 2, `${label} preview edge follows the snapped target`);
            const resizeFeedback = await canvas.locator('.tm-proto-resize-time-label').textContent();
            const feedbackMinute = expected[startEdge ? 0 : 1];
            assert.equal(resizeFeedback, `${String(Math.floor(feedbackMinute / 60)).padStart(2, '0')}:${String(feedbackMinute % 60).padStart(2, '0')}`, `${label} axis shows the resized minute`);
            const feedbackGeometry = await canvas.locator('.tm-proto-resize-time-label').evaluate(node => {
                const rect = node.getBoundingClientRect();
                return { centerY: rect.top + rect.height / 2 };
            });
            assert.ok(Math.abs(feedbackGeometry.centerY - preview.y) < 2, `${label} axis minute aligns with the resized edge`);
            assert.equal(await canvas.locator('.tm-proto-resize-time-line').count(), 0, `${label} keeps the time grid free of a resize guide`);
            assert.deepEqual(await page.evaluate(() => resizeSubmissions), [], `${label} saves only on release`);
            if (scrolledTop !== undefined) {
                assert.equal(await scroller.evaluate(node => node.scrollTop), scrolledTop, `${label} preserves scrolling during preview`);
            }
            if (scrollDuringDrag && minute === targets[0]) {
                const previousTop = await scroller.evaluate(node => node.scrollTop);
                await page.mouse.wheel(0, 66);
                await page.waitForFunction(previousTop => document.querySelector('#tmCalendarSideDockTimeline .tm-proto-time-scroll').scrollTop > previousTop, previousTop);
                scrolledTop = await scroller.evaluate(node => node.scrollTop);
            }
        }

        if (release === targets.at(-1)) {
            if (touch) await dispatchTouch('touchEnd');
            else await page.mouse.up();
        } else if (touch) {
            await dispatchTouch('touchMove', x, await gridY(release));
            await dispatchTouch('touchEnd');
        } else {
            // Deliver a release at a new point without a preceding move event.
            const session = await page.context().newCDPSession(page);
            await session.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: await gridY(release), button: 'left', clickCount: 1 });
            await session.detach();
        }
        assert.deepEqual(await page.evaluate(() => resizeSubmissions), [rangeAt(targets.at(-1))], `${label} submits the last visible preview once`);
        await page.waitForFunction(() => !document.querySelector('.tm-proto-resize-time-label'));
        assert.deepEqual(errors, [], `${label} runtime errors`);
        console.log(`${label} passed`);
    } finally {
        await touchSession?.detach();
        await page.close();
    }
}

async function run() {
    const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    try {
        await verifyResize(browser, { view: 'list', scale: 1.5, visibleRange: ['08:00', '18:00'], edge: 'end', initial: [540, 660], targets: [720, 780], release: 810, scrollDuringDrag: true });
        await verifyResize(browser, { view: 'calendar', scale: 0.75, visibleRange: ['08:00', '18:00'], edge: 'start', initial: [720, 907], targets: [660, 600], release: 600 });
        await verifyResize(browser, { view: 'list', scale: 1.5, visibleRange: ['08:00', '18:00'], edge: 'end', initial: [540, 660], targets: [720, 780], release: 780, touch: true });
        await verifyResize(browser, { view: 'calendar', scale: 0.75, visibleRange: ['08:00', '18:00'], edge: 'start', initial: [720, 907], targets: [660, 600], release: 600, touch: true });
        const sameGesture = { scale: 1.5, visibleRange: ['08:00', '18:00'], edge: 'end', initial: [540, 660], targets: [600, 555, 630], release: 660 };
        for (const view of ['main', 'list', 'calendar']) await verifyResize(browser, { view, ...sameGesture });
        if (process.env.TM_TEST_SMOKE !== '1') {
            await verifyResize(browser, { view: 'list', scale: 0.75, visibleRange: ['00:00', '24:00'], edge: 'start', initial: [727, 907], targets: [660, 600], release: 600 });
            await verifyResize(browser, { view: 'calendar', scale: 1.5, visibleRange: ['00:00', '24:00'], edge: 'end', initial: [547, 667], targets: [720, 780], release: 780, scrollDuringDrag: true });
        }
    } finally {
        await browser.close();
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
