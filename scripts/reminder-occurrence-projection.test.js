'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(
    path.resolve(__dirname, '..', 'src', 'task-horizon', 'main', '20-api-and-runtime-services.js'),
    'utf8'
);
const start = source.indexOf('function __tmReminderToDateSafe');
const end = source.indexOf('function __tmGetLastDueReminderDateTime', start);
assert.ok(start >= 0 && end > start, 'Task Horizon reminder projection block must remain extractable');

const context = {
    Date,
    Intl,
    JSON,
    Math,
    Number,
    Set,
    String,
    __TM_REMINDER_REPEAT_MODE_FOLLOW_TASK: 'followTaskRepeat',
};
context.globalThis = context;
vm.createContext(context);
const model = fs.readFileSync(path.resolve(__dirname, '../src/task-horizon/main/task-runtime/50-task-model-and-repeat-utils.js'), 'utf8');
vm.runInContext(model.slice(model.indexOf('    function __tmNormalizeDateOnly('), model.indexOf('    function __tmIsRecurringInstanceTask(')), context);
vm.runInContext(`${source.slice(start, end)}\nthis.__test = { __tmNormalizeReminderRecord, __tmGetNextReminderDateTime };`, context);

const rawReminder = {
    enabled: true,
    repeatMode: 'followTaskRepeat',
    interval: 'once',
    times: ['09:00'],
    startDate: '2026-07-18',
    taskCompletionTime: '2026-07-18',
    taskRepeatRule: {
        enabled: true,
        type: 'daily',
        every: 1,
        monthlyMode: 'date',
        calendarMode: 'solar',
        until: '',
        maxOccurrences: 0,
        anchorDate: '2026-07-18',
    },
    taskRepeatState: { occurrenceCount: 1 },
    excludedOccurrences: [{ date: '2026-07-18', time: '09:00' }],
};

const normalized = context.__test.__tmNormalizeReminderRecord(rawReminder, 'task-id');
assert.equal(normalized.excludedOccurrences.length, 1, 'normalization must preserve deleted occurrence exceptions');
// Live reminders must wait for the task to advance.
const from = new Date('2026-07-18T08:00:00');
assert.equal(context.__test.__tmGetNextReminderDateTime(normalized, from), null);
const sameDate = { ...normalized, taskRepeatState: { occurrenceCount: 5, occurrenceId: 'new-round' },
    excludedOccurrences: [{ date: '2026-07-18', time: '09:00', taskOccurrenceId: 'old-round' }],
    completedOccurrences: [{ date: '2026-07-18', time: '09:00', taskOccurrenceId: 'old-round' }] };
assert.equal(context.__test.__tmGetNextReminderDateTime(sameDate, from)?.getDate(), 18, 'a reused date belongs to a new round');
assert.equal(context.__test.__tmGetNextReminderDateTime({ ...sameDate,
    excludedOccurrences: [{ date: '2026-07-18', time: '09:00', taskOccurrenceId: 'new-round' }] }, from), null);
assert.equal(context.__test.__tmGetNextReminderDateTime({ ...sameDate,
    excludedOccurrences: rawReminder.excludedOccurrences }, from)?.getDate(), 18, 'legacy exclusions do not suppress a new round');
assert.equal(context.__test.__tmGetNextReminderDateTime({ ...sameDate, taskEnded: true }, from), null);

const advanced = { ...sameDate, taskRepeatState: { ...sameDate.taskRepeatState, lastAdvancedAt: '2026-07-18T08:00:00+08:00' } };
const afterLegacyDelete = excludedAt => context.__test.__tmGetNextReminderDateTime({ ...advanced,
    excludedOccurrences: [{ date: '2026-07-18', time: '09:00', excludedAt }] }, from);
assert.equal(afterLegacyDelete('2026-07-18T00:01:00Z'), null, 'current legacy exclusion is retained');
assert.equal(afterLegacyDelete('2026-07-18T00:00:00Z'), null);
assert.equal(afterLegacyDelete('2026-07-17T23:59:59.999Z')?.getHours(), 9, 'same-day advance releases old exclusions');
assert.equal(afterLegacyDelete('invalid')?.getHours(), 9);

const firstRound = { ...normalized, taskRepeatState: { occurrenceCount: 1, occurrenceId: 'first' },
    excludedOccurrences: [{ date: '2026-07-18', time: '09:00', excludedAt: '2026-07-17T22:00:00Z' }] };
assert.equal(context.__test.__tmGetNextReminderDateTime(firstRound, from), null,
    'the first round may have an ID without an advance timestamp');
assert.equal(context.__test.__tmGetNextReminderDateTime({ ...advanced, excludedOccurrences: [{
    ...firstRound.excludedOccurrences[0], taskOccurrenceId: 'new-round' }] }, from), null,
    'a matching explicit ID wins over timestamps');

const severalDeleted = context.__test.__tmNormalizeReminderRecord({
    ...rawReminder,
    excludedOccurrences: Array.from({ length: 10 }, (_, offset) => ({
        date: `2026-07-${String(18 + offset).padStart(2, '0')}`,
        time: '09:00',
    })),
}, 'task-id');
assert.equal(context.__test.__tmGetNextReminderDateTime(severalDeleted, from), null);

const finalOccurrence = context.__test.__tmNormalizeReminderRecord({
    ...rawReminder,
    taskRepeatRule: { ...rawReminder.taskRepeatRule, maxOccurrences: 1 },
}, 'task-id');
assert.equal(
    context.__test.__tmGetNextReminderDateTime(finalOccurrence, new Date('2026-07-18T08:00:00')),
    null,
    'deleting the final count-limited occurrence must not invent another reminder'
);

const weeklyFollow = context.__test.__tmNormalizeReminderRecord({
    ...rawReminder,
    startDate: '2026-07-20',
    taskCompletionTime: '2026-07-20',
    taskRepeatRule: {
        ...rawReminder.taskRepeatRule,
        type: 'weekly',
        anchorDate: '2026-07-20',
        weekdays: [1, 3, 5],
    },
    excludedOccurrences: [{ date: '2026-07-20', time: '09:00' }],
}, 'task-id');
assert.equal(context.__test.__tmGetNextReminderDateTime(weeklyFollow, new Date('2026-07-20T08:00:00')), null);

const emptyWeeklyFollow = context.__test.__tmNormalizeReminderRecord({
    ...rawReminder,
    startDate: '2026-07-20',
    taskCompletionTime: '2026-07-20',
    taskRepeatRule: {
        ...rawReminder.taskRepeatRule,
        type: 'weekly',
        anchorDate: '2026-07-20',
        weekdays: [],
    },
    excludedOccurrences: [{ date: '2026-07-20', time: '09:00' }],
}, 'task-id');
assert.deepEqual(Array.from(emptyWeeklyFollow.taskRepeatRule.weekdays), [], 'reminder projection must preserve an empty weekday selection');
assert.equal(context.__test.__tmGetNextReminderDateTime(emptyWeeklyFollow, new Date('2026-07-20T08:00:00')), null);

const weeklyIndependent = context.__test.__tmNormalizeReminderRecord({
    enabled: true,
    interval: 'weekly',
    every: 2,
    weekdays: [1, 3],
    times: ['09:00'],
    startDate: '2026-07-20',
}, 'task-id');
const weeklyIndependentNext = context.__test.__tmGetNextReminderDateTime(weeklyIndependent, new Date('2026-07-22T10:00:00'));
assert.equal(weeklyIndependentNext?.getDate(), 3, 'independent every-two-week reminders must use Monday-based active weeks');
assert.equal(weeklyIndependentNext?.getMonth(), 7);
