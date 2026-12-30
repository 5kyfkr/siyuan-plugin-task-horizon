'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');

// Load the actual date query, completion queue and task store without starting
// the app shell. Only the document scope and persistence are simulated.
const read = file => fs.readFileSync(path.resolve(__dirname, '../src/task-horizon', file), 'utf8');
const source = JSON.parse(read('manifest.main.json')).scripts.map(read).join('\n');
const boot = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(boot > 0);
const runtime = source.slice(0, boot) + `
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => {};
    __tmFlushSqlTransactionsSafe = async () => true;
    __tmResolveCalendarTaskDocIdsShared = async () => [window.row.root_id];
    state.viewMode = 'calendar';
    API.getTasksByDocuments = async () => ({ tasks: [structuredClone(window.row)] });
    API.getTaskById = async () => structuredClone(window.row);
    API.getBlockKramdown = async () => String(window.row.markdown || '');
    API.batchGetBlockAttrs = async ids => Object.fromEntries((ids || []).map(id => [id, {
        'custom-start-date': String(window.row.startDate || ''),
        'custom-completion-time': String(window.row.completionTime || ''),
        'custom-task-complete-at': String(window.row.taskCompleteAt || ''),
        'custom-task-repeat-rule': JSON.stringify(window.row.repeatRule || null),
        'custom-task-repeat-state': JSON.stringify(window.row.repeatState || null),
        'custom-task-repeat-history': JSON.stringify(window.row.repeatHistory || []),
    }]));
    window.seedStore = __tmCacheTaskInState;
    window.normalizeRows = __tmNormalizeCalendarTaskRows;
})();`;

const taskId = '20261116090000-test001';
const current = 'taskdate:' + taskId;

async function verify(browser, view, mode = 'stale') {
    const label = view + '/' + mode;
    const host = { newPage: opts => browser.newPage({ ...opts, hasTouch: true, timezoneId: 'Asia/Shanghai' }) };
    const { page, errors } = await fixture(host, view === 'side' ? 'side' : 'main', view === 'dayGridWeek' ? 390 : 1260);
    page.setDefaultTimeout(5000);
    try {
        await page.clock.setFixedTime(new Date('2026-11-16T10:00:00+08:00'));
        await page.addScriptTag({ content: runtime });
        await page.addStyleTag({ content: '.tm-hint{pointer-events:none!important}' });
        await page.evaluate(({ taskId, view, mode }) => {
            window.row = {
                id: taskId, root_id: '20261116090000-doc0001', content: 'Daily', markdown: '- [ ] Daily',
                taskMarker: ' ', customStatus: 'todo', done: false, startDate: '2026-11-16', completionTime: '2026-11-16',
                repeatRule: { enabled: true, type: 'daily', trigger: 'complete', every: 1, anchorDate: '2026-11-16' },
                repeatState: { occurrenceCount: 2, occurrenceId: 'r-1' },
                repeatHistory: [{ id: 'c-0', occurrenceId: 'r-0', completedAt: '2026-11-15T10:00:00+08:00',
                    sourceStart: '2026-11-15', sourceDue: '2026-11-15', nextStart: '2026-11-16', nextDue: '2026-11-16' }],
            };
            window.writes = 0;
            window.saved = [];
            if (mode === 'timed' || mode === 'allDay' || mode === 'dateThenSchedule') {
                const allDay = mode === 'allDay';
                saved.push({ id: 'linked', taskId, title: 'Linked', completionMode: 'linked', allDay, calendarId: 'default',
                    start: new Date(2026, 10, 16, allDay ? 0 : 10).toISOString(),
                    end: new Date(2026, 10, 16, allDay ? 24 : 11).toISOString() });
                __railHosts.state.scheduleCache.list = null;
            }
            __taskHorizonHostBridge.kernel = { rpc: { call: {
                taskHorizonLoadSchedules: async () => ({ ok: true, data: structuredClone(saved) }),
                taskHorizonSaveSchedules: async list => ({ ok: true, data: { items: saved = structuredClone(list) } }),
                taskHorizonGetTask: async () => ({ ok: true, data: structuredClone(row) }),
                taskHorizonMutateTask: async input => {
                    writes++;
                    Object.assign(row, structuredClone(input.patch));
                    row.taskMarker = row.done ? 'X' : ' ';
                    row.markdown = '- [' + row.taskMarker + '] Daily';
                    return { ok: true, data: { outcome: 'committed', task: structuredClone(row) } };
                },
            } } };
            const projected = structuredClone(row);
            if (mode !== 'current') {
                projected.startDate = projected.completionTime = '2026-11-15';
                projected.repeatState = { occurrenceId: 'r-0', occurrenceCount: 1 };
                projected.repeatHistory = [];
                if (mode === 'staleDone') Object.assign(projected, { done: true, taskMarker: 'X', markdown: '- [X] Daily', customStatus: 'done' });
            }
            seedStore(projected);
            window.__tmCalendarAllTasksCache = { complete: true, ts: Date.now(), tasks: normalizeRows([structuredClone(row)]) };
            Object.assign(hostStore.data, { calendarLinkDockTomato: false, calendarShowTaskDates: true,
                calendarMonthAggregate: false, calendarListShowCompletedTasks: true });
            window.grid = view === 'side' ? __railHosts.state.sideDay.calendar : __railHosts.state.calendar;
            if (view === 'side') grid.refetchEvents();
            else if (view === 'dayGridMonth') { grid.gotoDate(new Date(2026, 10, 16)); grid.refetchEvents(); }
            else grid.changeView(view, new Date(2026, 10, 16));
        }, { taskId, view, mode });

        const checkbox = id => page.locator(view === 'listMonth'
            ? `.tm-proto-list-task-card[data-tm-proto-event="${id}"] .tm-kanban-card-main input[type=checkbox]`
            : `[data-tm-proto-check="${id}"]`).first();
        const linked = mode === 'timed' || mode === 'allDay';
        const first = checkbox(linked ? 'linked' : current);
        assert.equal(await first.isChecked(), false, label);
        await first.tap();
        await page.waitForFunction(() => row.repeatHistory.length === 2);
        const entry = await page.evaluate(() => row.repeatHistory.find(item => item.occurrenceId === 'r-1'));
        assert.ok(entry?.id, label);
        const historyId = 'taskdate:repeatinst:' + taskId + ':' + entry.id;
        if (linked) {
            await page.waitForFunction(id => saved[0]?.completionId === id, entry.id);
            assert.equal(await page.evaluate(() => saved[0].taskId), historyId.slice('taskdate:'.length), label);
        }
        const history = checkbox(linked ? 'linked' : historyId);
        await history.waitFor();
        assert.equal(await history.isChecked(), true, label);
        const hasNext = view !== 'timeGridDay' && view !== 'side';
        if (hasNext) {
            await page.waitForFunction(id => grid.getEventById(id)?.extendedProps.__tmTaskOccurrenceId === row.repeatState.occurrenceId, current);
            await checkbox(current).waitFor();
            assert.equal(await checkbox(current).isChecked(), false, label);
            assert.equal(await page.evaluate(id => grid.getEventById(id).extendedProps.__tmCompletionId, current), '', label);
        }
        assert.deepEqual(await page.evaluate(() => [writes, row.completionTime, row.done,
            row.repeatHistory.some(item => item.id === 'c-0'), __tmTaskStore.getProjected(row.id).done, tmIsTaskDone(row.id)]),
            [1, '2026-11-17', false, true, false, false], label);

        if (mode === 'dateThenSchedule') {
            const nextId = await page.evaluate(() => row.repeatState.occurrenceId);
            assert.equal(await checkbox('linked').isChecked(), false, label);
            await page.clock.setFixedTime(new Date('2026-11-16T10:01:00+08:00'));
            await checkbox('linked').tap();
            await page.waitForFunction(() => !!saved[0].completionId);
            assert.deepEqual(await page.evaluate(() => [writes, row.repeatHistory.length,
                row.repeatHistory.find(item => item.id === saved[0].completionId)?.occurrenceId]), [2, 3, nextId], label);
        } else if (mode === 'current') {
            const nextId = await page.evaluate(() => row.repeatState.occurrenceId);
            await page.clock.setFixedTime(new Date('2026-11-17T10:00:00+08:00'));
            await checkbox(current).tap();
            await page.waitForFunction(() => row.repeatHistory.length === 3);
            assert.deepEqual(await page.evaluate(id => [writes, row.repeatHistory.some(item => item.occurrenceId === id),
                row.completionTime], nextId), [2, true, '2026-11-18'], label);
        } else if (!linked && (view === 'dayGridWeek' || view === 'listMonth')) {
            await page.clock.setFixedTime(new Date('2026-11-16T10:01:00+08:00'));
            await history.tap();
            await page.waitForFunction(() => row.repeatHistory.length === 1);
            await history.waitFor({ state: 'detached' });
            assert.deepEqual(await page.evaluate(() => [writes, row.repeatHistory[0].id, row.completionTime]),
                [2, 'c-0', '2026-11-16'], label);
            assert.equal(await checkbox(current).isChecked(), false, label);
        }
        assert.deepEqual(errors, [], label);
    } catch (error) {
        console.error(label, errors, await page.evaluate(() => ({ writes: window.writes, history: window.row?.repeatHistory })));
        throw error;
    } finally {
        await page.close();
    }
}

(async () => {
    const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    try {
        for (const view of ['dayGridWeek', 'timeGridDay', 'timeGridWeek', 'timeGrid3Day', 'timeGridWorkdays', 'dayGridMonth', 'listMonth', 'side']) {
            await verify(browser, view);
        }
        for (const view of ['dayGridWeek', 'listMonth']) {
            await verify(browser, view, 'current');
            await verify(browser, view, 'staleDone');
        }
        await verify(browser, 'dayGridWeek', 'allDay');
        await verify(browser, 'timeGridWeek', 'timed');
        await verify(browser, 'timeGridWeek', 'dateThenSchedule');
        await verify(browser, 'listMonth', 'timed');
        console.log('calendar recurring views browser tests passed');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
