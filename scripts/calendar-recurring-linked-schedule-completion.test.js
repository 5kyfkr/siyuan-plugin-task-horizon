'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const source = fs.readFileSync(path.join(__dirname, '..', 'calendar-view.js'), 'utf8');
const extract = name => {
    const match = source.match(new RegExp(`    (?:async )?function ${name}\\(`));
    assert.ok(match, name);
    return source.slice(match.index, source.indexOf('\n    }', match.index) + 6);
};
const between = (start, end) => {
    const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
};
const taskId = '20260929090000-repeat';
let liveDone = false, advances = 0, writes = 0, failNext = false, refreshCalls = 0, snapshotAvailable = true, snapshotHistory = [];
const painted = new Map();
const settings = { showCompletedAllDaySchedules: true };
const items = Array.from({ length: 5 }, (_, index) => ({
    id: `schedule-${index}`, taskId,
    start: `2026-09-29T${String(9 + index).padStart(2, '0')}:00:00`,
    end: `2026-09-29T${String(10 + index).padStart(2, '0')}:00:00`,
}));
let stored = JSON.stringify(items);
const events = items.map(item => ({
    id: item.id, allDay: true,
    extendedProps: {
        __tmSource: 'schedule', __tmScheduleId: item.id, __tmTaskId: taskId,
        __tmRepeatType: 'none', __tmLinkedTaskRecurring: true,
        __tmScheduleCompletionIndependent: false, __tmScheduleOccurrenceDone: false,
        __tmOccurrenceStartMs: Date.parse(item.start),
    },
}));
const context = vm.createContext({
    console, Date, Map, Set, Promise, HTMLElement: class {}, HTMLInputElement: class {}, __tmCalendar: {},
    window: { tmIsTaskDone: () => liveDone, tmGetTaskRepeatRule: async () => ({ enabled: true, type: 'daily' }) },
    state: { calendar: { events }, sideDay: { calendar: { events: [] } } },
    getSettings: () => settings,
    normalizeScheduleRepeatType: value => value || 'none',
    normalizeScheduleCompletedOccurrenceKey: value => String(value || ''),
    getCalendarTaskSnapshotById: id => snapshotAvailable && id === taskId
        ? { id, repeatRule: { enabled: true, type: 'daily' }, repeatHistory: snapshotHistory } : null,
    findCalendarEventsByTaskId: (cal, id) => cal.events.filter(event => event.extendedProps.__tmTaskId === id),
    getCalendarView: () => ({ type: 'timeGridDay' }),
    isCalendarListViewType: () => false,
    applyRenderedEventDoneStateById: (id, done) => { painted.set(id, done); return true; },
    applyTaskDoneVisual() {}, queueTaskDateCalendarRender() {},
    collectCalendarsForTaskSync: () => [],
    loadScheduleAll: async () => JSON.parse(stored),
    getScheduleRepeatType: item => item.repeat || 'none',
    getScheduleLinkedTaskId: item => item.taskId,
    saveScheduleAll: async list => { stored = JSON.stringify(list); },
    scheduleCalendarRefresh() {},
});
vm.runInContext([
    between('    function isRecurringScheduleEventExt(', '    async function setCalendarReminderOccurrenceDone('),
    extract('isTaskRepeatRuleEnabled'), extract('isLinkedTaskRecurringTask'),
    extract('isRecurringTaskDateReadOnlyOccurrence'), extract('isCalendarTaskRecurringSnapshot'),
    extract('shouldHideCompletedAllDayCalendarEvent'),
    extract('__tmRefreshAfterRecurringTaskCompletion'), extract('__tmRecurringCompletionContinues'),
    extract('__tmFinalizeRecurringTaskScheduleCompletion'), extract('__tmPersistLinkedScheduleOccurrenceState'),
    extract('handleCalendarEventCheckboxToggle'),
    between('    function isOtherBlockCalendarEvent(', '    function getCalendarCompactEventLeadingLayoutVars('),
    extract('isCalendarForegroundEvent'), extract('syncTaskDoneInPlace'), extract('withScheduleCompletionMutation'),
    extract('readTaskCompletionSchedules'), extract('reassignScheduleLinkedTask'), extract('persistScheduleLinkedTaskCompletion'),
    extract('syncLinkedScheduleCompletionInPlace'), extract('saveScheduleCompletionChanges'), extract('restoreTaskCompletion'), extract('persistRestoredTaskCompletion'),
].join('\n'), context);
context.__tmCalendar.reassignScheduleLinkedTask = (scheduleId, nextTaskId, options) => {
    return context.reassignScheduleLinkedTask(scheduleId, nextTaskId, options);
};
context.__tmCalendar.refreshTaskDateSources = (options) => {
    refreshCalls++;
    assert.equal(options.main, true);
    assert.equal(options.side, true);
    assert.equal(options.allowPendingLocal, true);
    return { main: true, side: true };
};
const checked = () => events.map(event => context.resolveCalendarEventDoneState(event.extendedProps));

// Legacy receipts without planned dates carry only the explicitly clicked schedule.
context.window.tmSetDone = async (id, done, event, options) => {
    assert.equal(id, taskId);
    assert.equal(done, true);
    writes++;
    if (failNext) { failNext = false; return false; }
    liveDone = true;
    context.syncTaskDoneInPlace(taskId, true, { flushTaskPanel: false });
    for (const item of events) {
        if (item.id !== options.scheduleId && !item.extendedProps.__tmVirtualTaskSchedule) {
            assert.equal(painted.get(item.id), false, 'completing one occurrence must not check its pending peers');
        }
    }
    advances++;
    // A cache gap after advancement must not preserve the optimistic true
    // value on all the schedules still linked to the source task.
    liveDone = null;
    assert.equal(options.returnReceipt, true, 'calendar completion must wait for a committed recurrence receipt');
    const receipt = {
        outcome: 'committed', taskId: id, recurring: true, completedOccurrence: true,
        advanced: true, completionId: `completion-${advances}`,
        occurrenceId: options.occurrenceId || 'round-1',
        nextDates: { startDate: '2026-09-30', completionTime: '2026-09-30' },
    };
    return options.returnReceipt === true ? receipt : true;
};

(async () => {
    const checkbox = new context.HTMLInputElement();
    for (const index of [0, 1]) {
        checkbox.checked = true;
        const jsEvent = {};
        assert.equal(await context.handleCalendarEventCheckboxToggle(checkbox, null, null, events[index].extendedProps, taskId, { jsEvent }), true);
        await context.handleCalendarEventCheckboxToggle(checkbox, null, null, events[index].extendedProps, taskId, { jsEvent });
        assert.equal(advances, index + 1, 'each deliberate click advances once');
        assert.equal(writes, index + 1, 'duplicate dispatch must not write twice');
        assert.deepEqual(checked(), events.map((_, i) => i <= index));
        assert.deepEqual(JSON.parse(stored).map(item => item.taskId.startsWith('repeatinst:')), events.map((_, i) => i <= index),
            'the calendar must finish history reassignment even when the task runtime reports only the committed receipt');
        assert.ok(refreshCalls >= index + 1, 'recurring completion must invalidate stale task-date caches');
    }
    const pending = events[2].extendedProps;
    delete pending.__tmLinkedTaskRecurring;
    liveDone = true;
    assert.equal(context.resolveCalendarEventDoneState(pending), false, 'live recurrence metadata covers an older event snapshot');
    for (const allDay of [false, true]) {
        events[2].allDay = allDay;
        assert.equal(context.shouldHideCompletedAllDayCalendarEvent(events[2], { showCompletedAllDaySchedules: false }, { taskDoneOverride: true }), false);
    }
    failNext = true; checkbox.checked = true;
    await assert.rejects(context.handleCalendarEventCheckboxToggle(checkbox, null, null, pending, taskId), /未保存/);
    assert.equal(checkbox.checked, false);
    assert.equal(context.resolveCalendarEventDoneState(pending), false);
    assert.equal(advances, 2);
    assert.equal(context.__tmRecurringCompletionContinues({
        outcome: 'committed', advanced: false,
        nextDates: { completionTime: '2026-09-29' },
    }), false, 'a finished repeat series must not be remapped to a virtual next round');
    snapshotHistory = [{ id: 'retry-completion', nextDue: '2026-09-30' }];
    assert.equal(context.__tmRecurringCompletionContinues({
        outcome: 'alreadyApplied', taskId, completionId: 'retry-completion',
        nextDates: { completionTime: '2026-09-30' },
    }), true, 'an idempotent retry repairs a continued series from its committed history');
    snapshotHistory = [];

    // Old all-day snapshots may not carry either cached "linked to a recurring
    // task" flag. They must still complete the task round, never be mistaken
    // for a detached exception that only appends history.
    delete pending.__tmScheduleCompletionIndependent;
    pending.__tmLinkedAllDayTaskSchedule = true;
    snapshotAvailable = false;
    checkbox.checked = true;
    assert.equal(await context.handleCalendarEventCheckboxToggle(checkbox, null, null, pending, taskId, { jsEvent: {} }), true);
    assert.equal(advances, 3, 'a stale all-day card must advance the live recurring task');
    assert.equal(JSON.parse(stored)[2].taskId, `repeatinst:${taskId}:completion-3`);
    assert.equal(JSON.parse(stored)[2].sourceTaskId, taskId);

    // The same handler is used by full-week/month cards, the day all-day lane
    // and the +N/day popup. A recurring task-date completion must discard the
    // old fast snapshot because its unchecked "done" flag cannot reveal that
    // the round advanced to a different date.
    const taskDateExt = {
        __tmSource: 'taskdate', __tmTaskId: taskId, __tmTaskDone: false,
        __tmTaskDateStartKey: '2026-09-29', __tmTaskDateEndExclusiveKey: '2026-09-30',
    };
    for (const viewType of ['dayGridMonth', 'timeGridWeek', 'timeGridDay']) {
        assert.equal(context.shouldShowCalendarEventCheckbox(taskDateExt, { viewType }), true, `${viewType} keeps the recurring checkbox`);
    }
    context.window.__tmCalendarAllTasksCache = { tasks: [{ id: taskId, done: false }], complete: true };
    context.window.__tmCalendarTaskDateForceFreshUntil = 0;
    const refreshesBeforeTaskDate = refreshCalls;
    checkbox.checked = true;
    assert.equal(await context.handleCalendarEventCheckboxToggle(checkbox, null, null, taskDateExt, taskId, {
        allDay: true, viewType: 'dayGridMonth', jsEvent: {},
    }), true);
    assert.equal(context.window.__tmCalendarAllTasksCache, null);
    assert.ok(context.window.__tmCalendarTaskDateForceFreshUntil > Date.now());
    assert.equal(refreshCalls, refreshesBeforeTaskDate + 1);
    assert.equal(taskDateExt.__tmCompletionId, 'completion-4');

    stored = JSON.stringify(items);
    await Promise.all([0, 1].map(index => context.reassignScheduleLinkedTask(`schedule-${index}`, `history-${index}`, {
        sourceTaskId: taskId, completionId: `completion-${index}`, refetch: false,
    })));
    assert.deepEqual(JSON.parse(stored).slice(0, 2).map(item => item.completionId), ['completion-0', 'completion-1'], 'concurrent completion mappings must preserve both receipts');
    await Promise.all([
        context.restoreTaskCompletion(taskId, { restoredCompletionId: 'completion-0' }),
        context.reassignScheduleLinkedTask('schedule-2', 'history-2', { sourceTaskId: taskId, completionId: 'completion-2', refetch: false }),
    ]);
    assert.equal(JSON.parse(stored)[0].taskId, taskId);
    assert.equal(JSON.parse(stored)[2].completionId, 'completion-2', 'undo and a new completion must not overwrite each other');
    assert.equal(await context.reassignScheduleLinkedTask('schedule-3', 'stale-history', { sourceTaskId: 'other-task', completionId: 'stale' }), false);
    stored = JSON.stringify([{ ...items[0], repeat: 'daily' }]);
    await Promise.all([1, 2].map(index => context.reassignScheduleLinkedTask('schedule-0', `history-${index}`, {
        sourceTaskId: taskId, completionId: `completion-${index}`, occurrenceStartMs: index, refetch: false,
    })));
    assert.equal(Object.keys(JSON.parse(stored)[0].completionRefs).length, 2);
    await context.restoreTaskCompletion('other-task', { restoredCompletionId: 'completion-1' });
    assert.equal(Object.keys(JSON.parse(stored)[0].completionRefs).length, 2, 'restore must be scoped to its source task');
    await context.restoreTaskCompletion(taskId, { restoredCompletionId: 'completion-1' });
    assert.deepEqual(Object.keys(JSON.parse(stored)[0].completionRefs), ['2']);
    console.log('calendar recurring linked schedule completion tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
