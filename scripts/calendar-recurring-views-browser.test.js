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
    window.renderTaskInput = (mode, history) => {
        state.viewMode = mode;
        const task = history ? __tmBuildRecurringInstanceTask(window.row, history) : window.row;
        if (history) __tmCacheTaskInState(task);
        const host = document.getElementById('task-input') || document.body.appendChild(document.createElement('div'));
        host.id = 'task-input';
        host.className = mode === 'checklist' ? 'tm-checklist-item' : 'tm-kanban-card-main';
        host.dataset.id = task.id;
        host.innerHTML = __tmRenderTaskCheckbox(task.id, task);
    };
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
            if (['timed', 'allDay', 'dateThenSchedule', 'kanban', 'checklist', 'repeating'].includes(mode)) {
                const allDay = mode === 'allDay';
                saved.push({ id: 'linked', taskId, title: 'Linked', completionMode: 'linked', allDay, calendarId: 'default',
                    start: new Date(2026, 10, 16, allDay ? 0 : 10).toISOString(),
                    end: new Date(2026, 10, 16, allDay ? 24 : 11).toISOString() });
                saved.push({ id: 'peer', taskId, title: 'Peer', completionMode: 'linked', allDay, calendarId: 'default',
                    start: new Date(2026, 10, 16, allDay ? 0 : 14).toISOString(),
                    end: new Date(2026, 10, 16, allDay ? 24 : 15).toISOString() });
                if (mode === 'repeating') {
                    saved[0].repeatRule = { enabled: true, type: 'daily', trigger: 'due', anchorDate: '2026-11-16' };
                }
                __railHosts.state.scheduleCache.list = null;
                __railHosts.state.scheduleRangeCache.clear();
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
            if (!['current', 'kanban', 'checklist'].includes(mode)) {
                projected.startDate = projected.completionTime = '2026-11-15';
                projected.repeatState = { occurrenceId: 'r-0', occurrenceCount: 1 };
                projected.repeatHistory = [];
                if (mode === 'staleDone') Object.assign(projected, { done: true, taskMarker: 'X', markdown: '- [X] Daily', customStatus: 'done' });
            }
            seedStore(projected);
            if (mode === 'kanban' || mode === 'checklist') renderTaskInput(mode);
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
        const fromTask = mode === 'kanban' || mode === 'checklist';
        const fromSchedule = ['timed', 'allDay', 'repeating'].includes(mode);
        const withSchedules = fromSchedule || fromTask || mode === 'dateThenSchedule';
        const start = Date.parse('2026-11-16T10:00:00+08:00');
        const linked = mode === 'repeating' ? 'linked:' + start : 'linked';
        const taskInput = page.locator('#task-input input');
        if (fromTask) {
            await checkbox('peer').waitFor();
            assert.equal(await checkbox('peer').isChecked(), false, label);
        }
        const first = fromTask ? taskInput : checkbox(fromSchedule ? linked : current);
        assert.equal(await first.isChecked(), false, label);
        if (mode === 'stale' && ['timeGridWeek', 'side'].includes(view)) {
            await page.locator(`[data-tm-proto-event="${current}"]`).first().click();
            await page.locator('[data-tm-proto-edit-date-card="end"]').click();
            await page.locator('[data-tm-proto-hub-clear-date="end"]').click();
            await page.getByText('请关闭循环后清空截止日期', { exact: true }).waitFor();
            assert.equal(await page.locator('[data-tm-proto-edit-field="end"]').inputValue(), '2026-11-16', label);
            assert.equal(await page.evaluate(() => writes), 0, label);
            await page.evaluate(() => __railHosts.closeTrackedPrototypeEventPopover());
        }
        await first.tap();
        await page.waitForFunction(() => row.repeatHistory.length === 2);
        const entry = await page.evaluate(() => row.repeatHistory.find(item => item.occurrenceId === 'r-1'));
        assert.ok(entry?.id, label);
        const historyId = 'taskdate:repeatinst:' + taskId + ':' + entry.id;
        const waitForLinkedState = async (done) => {
            await page.waitForFunction(({ ids, done, completionId }) => ids.every(id => {
                const ext = grid.getEventById(id)?.extendedProps;
                return ext && (ext.__tmCompletionId || '') === completionId && ext.__tmScheduleOccurrenceDone === done;
            }), { ids: [linked, 'peer'], done, completionId: done ? entry.id : '' });
            for (const id of [linked, 'peer']) {
                await checkbox(id).and(page.locator(done ? ':checked' : ':not(:checked)')).waitFor();
                assert.equal(await checkbox(id).isChecked(), done, label + '/' + id);
            }
        };
        if (withSchedules) {
            await waitForLinkedState(true);
            assert.equal(await page.evaluate(() => saved[1].taskId), historyId.slice('taskdate:'.length), label);
            if (mode === 'repeating') {
                assert.deepEqual(await page.evaluate(() => Object.keys(saved[0].completionRefs)), [String(start)], label);
                assert.equal(entry.origin.scheduleId, 'linked', label);
            }
        }
        const history = checkbox(withSchedules ? linked : historyId);
        await history.waitFor();
        assert.equal(await history.isChecked(), true, label);
        const hasNext = view !== 'timeGridDay' && view !== 'side';
        if (hasNext) {
            await page.waitForFunction(id => grid.getEventById(id)?.extendedProps.__tmTaskOccurrenceId === row.repeatState.occurrenceId, current);
            // The list groups a task date with the concrete schedule on that day.
            const nextCard = mode === 'repeating' ? 'linked:' + Date.parse('2026-11-17T10:00:00+08:00') : current;
            await checkbox(nextCard).waitFor();
            assert.equal(await checkbox(nextCard).isChecked(), false, label);
            assert.equal(await page.evaluate(id => grid.getEventById(id).extendedProps.__tmCompletionId, current), '', label);
        }
        assert.deepEqual(await page.evaluate(() => [writes, row.completionTime, row.done,
            row.repeatHistory.some(item => item.id === 'c-0'), __tmTaskStore.getProjected(row.id).done, tmIsTaskDone(row.id)]),
            [1, '2026-11-17', false, true, false, false], label);

        if (withSchedules) {
            await page.clock.setFixedTime(new Date('2026-11-16T10:01:00+08:00'));
            if (mode === 'kanban') {
                await page.evaluate(entry => renderTaskInput('kanban', entry), entry);
                assert.equal(await taskInput.isChecked(), true, label);
                await taskInput.tap();
            } else {
                await checkbox(mode === 'timed' || mode === 'allDay' ? 'peer' : linked).tap();
            }
            await page.waitForFunction(() => row.repeatHistory.length === 1 && saved.every(item =>
                !item.completionId && !Object.keys(item.completionRefs || {}).length));
            await waitForLinkedState(false);
            assert.deepEqual(await page.evaluate(() => [writes, row.repeatHistory[0].id, row.completionTime,
                row.repeatState.occurrenceCount, saved.map(item => item.taskId)]),
                [2, 'c-0', '2026-11-16', 2, [taskId, taskId]], label);
        } else if (mode === 'current') {
            const nextId = await page.evaluate(() => row.repeatState.occurrenceId);
            await page.clock.setFixedTime(new Date('2026-11-17T10:00:00+08:00'));
            await checkbox(current).tap();
            await page.waitForFunction(() => row.repeatHistory.length === 3);
            assert.deepEqual(await page.evaluate(id => [writes, row.repeatHistory.some(item => item.occurrenceId === id),
                row.completionTime], nextId), [2, true, '2026-11-18'], label);
        } else if (view === 'dayGridWeek' || view === 'listMonth') {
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
        console.error(label, errors, await page.evaluate(() => ({
            writes, history: row.repeatHistory.map(item => item.id),
            schedules: saved.map(item => [item.id, item.completionId, item.completionRefs]),
            events: grid.getEvents().map(event => [event.id, event.extendedProps.__tmCompletionId]),
        })));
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
        await verify(browser, 'timeGridWeek', 'repeating');
        await verify(browser, 'listMonth', 'repeating');
        await verify(browser, 'side', 'checklist');
        await verify(browser, 'side', 'kanban');
        await verify(browser, 'side', 'timed');
        console.log('calendar recurring views browser tests passed');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
