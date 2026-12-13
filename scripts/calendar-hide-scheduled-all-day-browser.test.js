'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');

async function verify(browser, view, mode) {
    const { page, errors } = await fixture(browser, view === 'side' ? 'side' : 'main');
    const label = `${view}/${mode}`;
    try {
        await page.evaluate(({ view, mode }) => {
            const day = '2026-11-16';
            const task = { id: '20261116090000-test001', title: 'Scheduled task', startDate: day, completionTime: day,
                dateMode: mode === 'rollup' ? 'rollup' : 'manual' };
            const other = { ...task, id: '20261116090000-test002', title: 'Unrelated task' };
            const grid = view === 'side' ? __railHosts.state.sideDay.calendar : __railHosts.state.calendar;
            Object.assign(hostStore.data, { calendarLinkDockTomato: false, calendarShowTaskDates: true,
                calendarHideScheduledTaskDatesInAllDay: mode !== 'disabled',
                calendarScheduleDatesFollowSchedule: ['follow', 'rollup', 'repeat', 'stale'].includes(mode) });
            window.__tmCalendarAllTasksCache = { complete: true, tasks: [task, other] };
            let saved = [];
            window.__taskHorizonHostBridge.kernel = { rpc: { call: {
                taskHorizonLoadSchedules: async () => ({ ok: true, data: structuredClone(saved) }),
                taskHorizonSaveSchedules: async list => ({ ok: true, data: { items: saved = structuredClone(list) } }),
            } } };
            window.reads = 0;
            window.writes = 0;
            window.tmGetTaskRepeatRule = async () => mode === 'repeat' ? { enabled: true, type: 'daily' } : null;
            window.tmUpdateTaskDates = async (id, patch) => {
                writes++;
                // A committed write can arrive before the task query sees the new date.
                return mode === 'stale' ? { ...task, ...patch } : Object.assign(task, patch);
            };
            window.tmQueryCalendarTaskDateEvents = async () => {
                reads++;
                if (window.holdNext) {
                    window.holdNext = false;
                    await new Promise(resolve => { window.releaseRead = resolve; });
                }
                const rows = (window.partial ? [task] : [task, other]).map(item => ({ ...item,
                    sourceStart: item.startDate, sourceCompletion: item.completionTime, calendarId: 'default' }));
                if (window.partial) rows.__tmTaskDateQueryComplete = false;
                return rows;
            };
            const taskId = task.id;
            window.add = hour => __tmCalendar.addTaskSchedule({ taskId, title: task.title,
                start: new Date(2026, 10, 16, hour), end: new Date(2026, 10, 16, hour + 1) });
            window.move = dateKey => __tmCalendar.upsertTaskScheduleTime({ taskId, dateKey, timeKey: '11:00' });
            window.removeFirst = () => __tmCalendar.deleteScheduleById(saved[0].id, { closeModal: false });
            window.drag = () => grid.dispatchEventDrop(`taskdate:${taskId}`, new Date(2026, 10, 16, 10), new Date(2026, 10, 16, 11), { allDay: false });
            window.counts = () => {
                const cards = selector => Array.from(document.querySelectorAll(selector));
                const allDay = cards('.tm-proto-allday-cell [data-tm-proto-event]');
                const count = item => allDay.filter(el => el.dataset.tmProtoEvent === `taskdate:${item.id}`).length;
                return [count(task), cards('.tm-proto-time-col [data-tm-proto-event]').filter(el => el.textContent.includes(task.title)).length, count(other)];
            };
            if (view === 'side') grid.refetchEvents();
            else grid.changeView(view, new Date(2026, 10, 16));
        }, { view, mode });
        const expectCards = async (allDay, timed) => {
            const expected = [allDay, timed, 1];
            await page.waitForFunction(expected => counts().every((n, i) => n === expected[i]), expected, { timeout: 3000 });
            await page.evaluate(async () => {
                await Promise.all(Object.values(__railHosts.state.calendarTaskDateInPlaceRefreshPromises));
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            });
            assert.deepEqual(await page.evaluate(() => counts()), expected, label);
        };
        await expectCards(1, 0);
        const initialReads = await page.evaluate(() => reads);
        if (mode === 'race') {
            await page.evaluate(async () => {
                window.holdNext = true;
                await add(10);
                await removeFirst();
                releaseRead();
                await __railHosts.state.calendarTaskDateInPlaceRefreshPromises.main;
            });
            await expectCards(1, 0);
        } else {
            if (mode === 'partial') await page.evaluate(() => { window.partial = true; });
            if (mode === 'drag') await page.evaluate(() => drag());
            else await page.evaluate(() => add(10));
            await expectCards(mode === 'disabled' ? 1 : 0, 1);
            if (mode === 'disabled') assert.equal(await page.evaluate(() => reads), initialReads, label);
            if (mode === 'stale') {
                await page.evaluate(() => move('2026-11-17'));
                await expectCards(0, 1);
            }
            if (mode === 'move') {
                await page.evaluate(() => move('2026-11-17'));
                await expectCards(1, 1);
                await page.evaluate(() => move('2026-11-16'));
                await expectCards(0, 1);
            }
            if (mode === 'follow') {
                await page.evaluate(() => add(13));
                await expectCards(0, 2);
                await page.evaluate(() => removeFirst());
                await expectCards(0, 1);
            }
            await page.evaluate(() => removeFirst());
            await expectCards(1, 0);
        }
        assert.equal(await page.evaluate(() => writes > 0), mode === 'follow' || mode === 'stale', label);
        assert.deepEqual(errors, [], label);
        console.log(`${label} passed`);
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    try {
        await verify(browser, 'timeGridDay', 'drag');
        for (const mode of ['move', 'follow', 'stale', 'repeat', 'rollup', 'disabled', 'race']) await verify(browser, 'timeGridWeek', mode);
        await verify(browser, 'side', 'partial');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
