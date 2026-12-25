'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');

async function run() {
    const browser = await chromium.launch({ headless: true });
    const { page, errors } = await fixture(browser, 'month');
    try {
        await page.evaluate(() => {
            window.moreTasks = { recurring: false };
            window.moreReceipts = [];
            window.moreRefreshes = [];
            window.tmGetTaskRepeatRule = async () => ({ enabled: false, type: 'none' });
            window.tmSetDone = async (id, done, _event, options) => {
                window.moreTasks[id] = done === true;
                const recurring = String(id).startsWith('recurring-');
                const receipt = {
                    taskId: id, recurring, completedOccurrence: done === true,
                    completedAt: done ? '2026-11-16T10:00:00+08:00' : '',
                };
                if (recurring && done) Object.assign(receipt, {
                    completionId: `completion-${id}`, advanced: true,
                    nextDates: { startDate: '2026-11-17', completionTime: '2026-11-17' },
                });
                if (recurring && !done) receipt.restoredCompletionId = `completion-${id}`;
                window.moreReceipts.push({ id, done: done === true, options: { ...options } });
                return options.returnReceipt === true ? receipt : true;
            };
            window.__tmCalendar.refreshTaskDateSources = options => {
                window.moreRefreshes.push({ ...options });
                return { main: true, side: false };
            };
            const calendar = __railHosts.state.calendar;
        });
        for (const [viewType, label] of [['dayGridMonth', 'month'], ['timeGridWeek', 'week'], ['timeGridDay', 'day']]) {
            const eventId = `main-more-${label}`;
            const taskId = `recurring-${label}`;
            await page.evaluate(({ viewType, label, eventId, taskId }) => {
                const calendar = __railHosts.state.calendar;
                calendar.changeView(viewType, new Date('2026-11-16T00:00:00'));
                calendar.addEvent({
                    id: eventId, title: `${label} 更多循环任务`,
                    start: new Date('2026-11-16T00:00:00'), end: new Date('2026-11-17T00:00:00'), allDay: true,
                    extendedProps: {
                        __tmSource: 'taskdate', __tmTaskId: taskId, __tmTaskDone: false,
                        __tmTaskDateStartKey: '2026-11-16', __tmTaskDateEndExclusiveKey: '2026-11-17',
                    },
                });
                window.moreTasks[taskId] = false;
                window.moreTasks[`_${taskId}`] = false;
                const anchor = document.createElement('button');
                anchor.textContent = '+N';
                anchor.dataset.testMoreView = viewType;
                document.body.appendChild(anchor);
                __railHosts.state.__tmShowPrototypeMorePopover(anchor, '2026-11-16', calendar);
            }, { viewType, label, eventId, taskId });
            const popover = page.locator('.tm-proto-more-popover');
            await popover.waitFor();
            const card = popover.locator(`.tm-proto-more-popover-event[data-tm-proto-event="${eventId}"]`);
            await card.locator('.tm-proto-event-check').click();
            await page.waitForFunction(id => window.moreTasks[id] === true
                && window.moreReceipts.some(item => item.id === id && item.done), taskId);
            assert.equal(await card.locator('.tm-proto-event-check').isChecked(), true,
                `the main ${label} +N popover keeps a recurring task checked after completion`);
            assert.equal(await page.evaluate(({ eventId, taskId }) => {
                const ext = __railHosts.state.calendar.getEventById(eventId).extendedProps;
                return ext.__tmCompletionId === `completion-${taskId}`
                    && window.moreReceipts.some(item => item.id === taskId && item.options.returnReceipt === true);
            }, { eventId, taskId }), true, `the main ${label} +N popover uses the confirmed recurring completion receipt`);
            await card.locator('.tm-proto-event-check').click();
            await page.waitForFunction(id => window.moreTasks[id] === false
                && window.moreReceipts.some(item => item.id === id && !item.done), taskId);
            assert.equal(await card.locator('.tm-proto-event-check').isChecked(), false,
                `the main ${label} +N popover restores the recurring occurrence`);
            await page.mouse.click(5, 5);
            await popover.waitFor({ state: 'detached' });
        }
        assert.deepEqual(errors, [], 'the main +N popover has no runtime errors');
        console.log('calendar main day, week and month +N popover recurring completion passed');
    } finally {
        await page.close();
        await browser.close();
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
