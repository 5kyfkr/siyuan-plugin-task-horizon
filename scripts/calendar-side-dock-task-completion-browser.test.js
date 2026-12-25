'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');

async function run() {
    const browser = await chromium.launch({ headless: true });
    const { page, errors } = await fixture(browser, 'side');
    try {
        await page.evaluate(() => {
            window.sideTasks = { linked: false, normal: false, popup: false, recurring: false };
            window.sideReceipts = [];
            window.sideOccurrenceWrites = [];
            window.sideRefreshes = [];
            window.__sideHostBackCalls = 0;
            window.goBack = () => { window.__sideHostBackCalls += 1; };
            window.tmIsTaskDone = id => window.sideTasks[id] === true;
            window.tmGetTaskRepeatRule = async () => ({ enabled: false, type: 'none' });
            window.tmSetDone = async (id, done, _event, options) => {
                if (id !== 'recurring') window.sideTasks[id] = done === true;
                const receipt = {
                    taskId: id, recurring: id === 'recurring', completedOccurrence: done === true,
                    completedAt: done ? '2026-11-16T10:00:00+08:00' : '',
                };
                if (receipt.recurring && done) {
                    Object.assign(receipt, {
                        completionId: 'completion-side-1', advanced: true,
                        nextDates: { startDate: '2026-11-17', completionTime: '2026-11-17' },
                    });
                }
                if (receipt.recurring && !done) {
                    Object.assign(receipt, { restoredCompletionId: 'completion-side-1' });
                }
                window.sideReceipts.push({ id, done: done === true, options: { ...options } });
                return options.returnReceipt === true ? receipt : true;
            };
            window.__tmCalendar.refreshTaskDateSources = options => {
                window.sideRefreshes.push({ ...options });
                return { main: false, side: true };
            };
            window.__tmCalendar.setScheduleOccurrenceDone = async (scheduleId, occurrenceStartMs, done, options) => {
                window.sideOccurrenceWrites.push({ scheduleId, occurrenceStartMs, done: done === true, options: { ...options } });
                const calendar = __railHosts.state.sideDay.calendar;
                for (const event of calendar.getEvents()) {
                    const ext = event.extendedProps || {};
                    if (ext.__tmScheduleId === scheduleId && Number(ext.__tmOccurrenceStartMs) === occurrenceStartMs) {
                        event.setExtendedProp?.('__tmScheduleOccurrenceDone', done === true);
                    }
                }
                return true;
            };

            const calendar = __railHosts.state.sideDay.calendar;
            const start = new Date(2026, 10, 16, 0, 0, 0, 0);
            const end = new Date(2026, 10, 17, 0, 0, 0, 0);
            const addTaskDate = (id, taskId, title) => calendar.addEvent({
                id, title, start: new Date(start), end: new Date(end), allDay: true,
                extendedProps: {
                    __tmSource: 'taskdate', __tmTaskId: taskId, __tmTaskDone: false,
                    __tmTaskDateStartKey: '2026-11-16', __tmTaskDateEndExclusiveKey: '2026-11-17',
                },
            });
            const occurrenceStartMs = start.getTime();
            calendar.addEvent({
                id: 'linked-repeat-all-day', title: '普通任务关联重复日程',
                start: new Date(start), end: new Date(end), allDay: true,
                extendedProps: {
                    __tmSource: 'schedule', __tmScheduleId: 'ordinary-task-repeat-schedule',
                    __tmTaskId: 'linked', __tmRepeatType: 'daily',
                    __tmOccurrenceStartMs: occurrenceStartMs, __tmScheduleOccurrenceDone: false,
                    __tmScheduleCompletionIndependent: false, __tmLinkedTaskRecurring: false,
                    __tmStandaloneSingleSchedule: false, __tmDetachedTaskOccurrence: false,
                    __tmDetachedScheduleOccurrence: false, __tmVirtualTaskSchedule: false,
                },
            });
            addTaskDate('normal-date', 'normal', '普通任务日期');
            addTaskDate('popup-date', 'popup', '侧栏弹窗普通任务');
            addTaskDate('recurring-date', 'recurring', '循环任务日期');
            __railHosts.state.sideDay.prototypeRender();
        });

        const surface = page.locator('[data-tm-side-proto-surface]');
        const normalCard = surface.locator('[data-tm-proto-event="normal-date"]');
        await normalCard.waitFor();

        await normalCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideTasks.normal === true
            && window.sideReceipts.filter(item => item.id === 'normal').length === 1);
        assert.equal(await normalCard.locator('.tm-proto-event-check').isChecked(), true,
            'the ordinary task date remains checked after the side-dock completion is committed');
        assert.equal(await page.evaluate(() => {
            const receipt = window.sideReceipts[0];
            const ext = __railHosts.state.sideDay.calendar.getEventById('normal-date').extendedProps;
            return receipt.options.returnReceipt === true && receipt.options.wait === true && ext.__tmTaskDone === true;
        }), true, 'the side dock uses the same confirmed completion receipt path as the main calendar');

        await normalCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideTasks.normal === false
            && window.sideReceipts.filter(item => item.id === 'normal').length === 2);
        assert.equal(await normalCard.locator('.tm-proto-event-check').isChecked(), false,
            'unchecking an ordinary side-dock task date is persisted and redrawn');

        const linkedCard = surface.locator('[data-tm-proto-event="linked-repeat-all-day"]');
        await linkedCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideTasks.linked === true && window.sideOccurrenceWrites.length === 1);
        assert.equal(await linkedCard.locator('.tm-proto-event-check').isChecked(), true,
            'a non-recurring task linked to a repeating all-day schedule stays checked in the side dock');
        assert.deepEqual(await page.evaluate(() => ({
            task: window.sideTasks.linked,
            write: window.sideOccurrenceWrites[0].done,
            scheduleId: window.sideOccurrenceWrites[0].scheduleId,
        })), { task: true, write: true, scheduleId: 'ordinary-task-repeat-schedule' });

        await linkedCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideTasks.linked === false && window.sideOccurrenceWrites.length === 2);
        assert.equal(await linkedCard.locator('.tm-proto-event-check').isChecked(), false,
            'undo persists both the side-dock task and schedule occurrence state');

        const recurringCard = surface.locator('[data-tm-proto-event="recurring-date"]');
        await recurringCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideRefreshes.length === 1);
        assert.equal(await recurringCard.locator('.tm-proto-event-check').isChecked(), true,
            'a recurring task date keeps the completed historical occurrence checked in the side dock');
        assert.equal(await page.evaluate(() => {
            const ext = __railHosts.state.sideDay.calendar.getEventById('recurring-date').extendedProps;
            const refresh = window.sideRefreshes[0];
            return ext.__tmCompletionId === 'completion-side-1'
                && refresh.side === true && refresh.allowPendingLocal === true
                && window.sideTasks.recurring === false;
        }), true, 'the side-only host runs the same fresh task-date refresh after the task advances to its next round');
        await recurringCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideRefreshes.length === 2);
        assert.equal(await recurringCard.locator('.tm-proto-event-check').isChecked(), false,
            'undoing the recurring occurrence is redrawn in the side dock');
        assert.equal(await page.evaluate(() => __railHosts.state.sideDay.calendar
            .getEventById('recurring-date').extendedProps.__tmCompletionId), '',
        'an open side-dock popup clears the restored completion id before another click');

        await surface.locator('[data-tm-side-day-action="toggleAllDay"]').click();
        const collapsedCount = surface.locator('.tm-proto-allday-collapsed-count');
        await collapsedCount.waitFor();
        await collapsedCount.click();
        const popover = page.locator('.tm-proto-more-popover');
        await popover.waitFor();
        const popupCard = popover.locator('.tm-proto-event--chip[data-tm-proto-event="popup-date"]');
        await popupCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideTasks.popup === true
            && window.sideReceipts.filter(item => item.id === 'popup').length === 1);
        assert.equal(await popupCard.locator('.tm-proto-event-check').isChecked(), true,
            'the side-dock +N popover keeps the completed checkbox checked');
        assert.equal(await page.evaluate(() => __railHosts.state.sideDay.calendar
            .getEventById('popup-date').extendedProps.__tmTaskDone), true,
        'the popup writes the confirmed task state to the side calendar EventApi');
        const recurringPopupCard = popover.locator('.tm-proto-more-popover-event[data-tm-proto-event="recurring-date"]');
        await recurringPopupCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideRefreshes.length === 3);
        assert.equal(await recurringPopupCard.locator('.tm-proto-event-check').isChecked(), true,
            'the side-dock +N popover advances a recurring task and keeps its completed occurrence checked');
        await recurringPopupCard.locator('.tm-proto-event-check').click();
        await page.waitForFunction(() => window.sideRefreshes.length === 4);
        assert.equal(await recurringPopupCard.locator('.tm-proto-event-check').isChecked(), false,
            'the recurring task occurrence can be restored while the +N popover remains open');
        await page.evaluate(() => window.goBack());
        await popover.waitFor({ state: 'detached' });
        assert.equal(await page.evaluate(() => window.__sideHostBackCalls), 0,
            'Android Back closes the side-dock +N popover without navigating the host');
        await surface.locator('[data-tm-side-day-action="toggleAllDay"]').click();
        const expandedPopupCard = surface.locator('[data-tm-proto-event="popup-date"]');
        await expandedPopupCard.waitFor();
        assert.equal(await expandedPopupCard.locator('.tm-proto-event-check').isChecked(), true,
            'expanding the side-dock all-day lane shows the same completed state');
        assert.deepEqual(errors, [], 'the side-only host has no runtime errors');
        console.log('calendar side-dock ordinary, linked repeating-schedule and recurring task completion passed without a main calendar');
    } finally {
        await page.close();
        await browser.close();
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
