'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const model = read('src/task-horizon/main/task-runtime/50-task-model-and-repeat-utils.js');
const runtime = read('src/task-horizon/main/task-runtime/54-recurring-task-runtime.js');
const stores = read('src/task-horizon/main/10-stores-rules-and-cache.js');
const fn = (source, name) => {
    const found = source.match(new RegExp('    (?:async )?function ' + name + '\\('));
    assert.ok(found, name);
    return source.slice(found.index, source.indexOf('\n    }', found.index) + 6);
};
const clone = value => JSON.parse(JSON.stringify(value));
let operationSequence = 0;
const day = value => value instanceof Date ? [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-') : String(value || '').slice(0, 10);
const context = vm.createContext({ Date, Intl, Math, Number, String, JSON, Set, Map, WeakMap, WeakSet, Array, Object, TextEncoder,
    __tmNormalizeTaskCompleteAtValue: value => String(value || ''),
    __tmGetTaskBackgroundColor: task => String(task?.taskBackgroundColor || task?.task_background_color || ''),
    __tmCreateMutationOperationId: () => 'generated-' + (++operationSequence),
    __tmIsTaskDoneEffective: task => task.done === true && !task.repeatState?.pendingNativeDoneReset,
});
vm.runInContext(model.slice(model.indexOf('    function __tmNormalizeDateOnly('), model.indexOf('    function __tmRenderRecurringInstanceBadge(')), context);
vm.runInContext(['__tmGetTaskRepeatRule', '__tmBuildTaskTomatoBaselinePatch', '__tmPlanTaskRepeatSkip', '__tmBuildTaskCompletionPlan', '__tmBuildRecurringTaskRollbackPatch', '__tmGetTaskRepeatScheduleSignature', '__tmBuildTaskRepeatRuleMetaPatch'].map(name => fn(runtime, name)).join('\n'), context);
const task = (patch = {}) => ({ id: '20261021120000-abcdefg', root_id: '20261021120000-doc0001', content: 'Daily task',
    done: false, customStatus: 'todo', taskCompleteAt: '', startDate: '2026-09-10', completionTime: '2026-09-12',
    repeatRule: { enabled: true, trigger: 'complete', type: 'daily', every: 1, anchorDate: '2026-09-12' },
    repeatState: { occurrenceCount: 1 }, repeatHistory: [], ...patch });
const settings = id => ({ operationId: id, now: '2026-09-11T09:00:00.123+08:00', completedAt: '2026-09-11T09:00:00.123+08:00',
    doneStatus: { customStatus: 'done' }, undoneStatus: { customStatus: 'todo' }, targetClosed: true, previousDone: false });
const plan = (value, intent, id = 'operation-1', extra = {}) => context.__tmBuildTaskCompletionPlan(value, intent, { ...settings(id), ...extra });

// Completed rows are grouped by completion time, but identify their original deadline.
context.__tmRememberSmallCache = (cache, key, value) => value;
vm.runInContext('const __tmTaskTimeFormatCache = new Map();' + ['__tmFormatTaskTime', '__tmFormatTaskTimeCompact', '__tmRenderRecurringInstanceBadge'].map(name => fn(model, name)).join('\n'), context);
const historyBadge = (fields, rule = {}) => {
    const source = task();
    Object.assign(source.repeatRule, rule);
    const row = context.__tmBuildRecurringInstanceTask(source, {
        id: 'record', completedAt: '2026-12-15T12:00:00', occurrenceNumber: 2, ...fields,
    });
    assert.equal(row.taskCompleteAt, '2026-12-15T12:00:00');
    return context.__tmRenderRecurringInstanceBadge(row).replace(/<[^>]+>/g, '');
};
assert.equal(historyBadge({ sourceStart: '2026-12-10', sourceDue: '2026-12-16' }), '循环记录 · 截止 12-16');
assert.equal(historyBadge({ sourceDue: '2026-12-17' }), '循环记录 · 截止 12-17');
assert.equal(historyBadge({ sourceDue: '2026-12-15' }), '循环记录 · 截止 12-15');
assert.equal(historyBadge({ sourceStart: '2026-12-12' }), '循环记录 · 开始 12-12');
assert.equal(historyBadge({}), '循环记录');
assert.equal(historyBadge({ sourceDue: '2026-12-16', totalOccurrences: 10 }), '循环记录 · 第 2/10 次');
assert.equal(historyBadge({ sourceDue: '2026-12-16' }, { maxOccurrences: 8 }), '循环记录 · 第 2/8 次');

const longHistory = context.__tmNormalizeTaskRepeatHistory(Array.from({ length: 365 }, (_, i) => ({
    id: 'record-' + i, completedAt: new Date(Date.UTC(2026, 11, 30 - i)).toISOString(), tomatoMinutes: String(365 - i),
})));
assert.equal(context.__tmNormalizeTaskRepeatHistory(longHistory, { readOnly: true }), longHistory);
const writableHistory = context.__tmNormalizeTaskRepeatHistory(longHistory);
writableHistory[0].tomatoMinutes = '0';
assert.equal(longHistory[0].tomatoMinutes, '365', 'mutations do not share history entries');
const guardedHistory = new Proxy(longHistory, { get(target, key) {
    if (key === '1') throw Error('focus must not read older rounds');
    return Reflect.get(target, key);
} });
assert.equal(context.__tmGetTaskTomatoFocusValues(task({ tomatoMinutes: '380', repeatHistory: guardedHistory })).tomatoMinutes, 15);
const initial = task();
const first = plan(initial, { done: true });
assert.equal(first.patch.done, false);
assert.equal(first.patch.completionTime, '2026-09-12', 'early completion may keep the planned date for another round');
assert.equal(first.patch.startDate, '2026-09-10');
assert.equal(first.patch.repeatState.occurrenceCount, 2);
assert.equal(first.receipt.completedOccurrence, true, 'completion is independent of the final checkbox');
assert.equal(first.patch.repeatHistory[0].id, 'operation-1');
const advanced = { ...initial, ...clone(first.patch) };
const duplicate = plan(advanced, { done: true, occurrenceId: first.receipt.occurrenceId }, 'duplicate-request');
assert.equal(duplicate.receipt.outcome, 'alreadyApplied');
assert.deepEqual(clone(duplicate.patch), {});
const second = plan(advanced, { done: true }, 'operation-2');
assert.equal(second.patch.repeatState.occurrenceCount, 3);
assert.notEqual(context.__tmBuildRecurringInstanceTask(advanced, first.patch.repeatHistory[0]).id,
    context.__tmBuildRecurringInstanceTask(advanced, second.patch.repeatHistory[0]).id, 'same-second records must have different stable IDs');
assert.equal(context.__tmBuildRecurringInstanceTask(advanced, first.patch.repeatHistory[0]).id,
    context.__tmBuildRecurringInstanceTask(advanced, first.patch.repeatHistory[0], 99).id, 'render order must not change identity');

const restored = plan(advanced, { done: false, restoreCompletionId: 'operation-1' }, 'undo-1');
assert.equal(restored.patch.completionTime, initial.completionTime);
assert.equal(restored.patch.startDate, initial.startDate);
assert.equal(restored.patch.repeatState.occurrenceCount, 1);
assert.equal(restored.patch.repeatHistory.length, 0);
assert.equal(restored.patch.done, false);
const restoredTask = { ...advanced, ...clone(restored.patch) };
assert.equal(plan(restoredTask, { done: false, restoreCompletionId: 'operation-1' }, 'undo-retry').receipt.outcome, 'alreadyApplied');
const replay = plan(restoredTask, { done: false, restoreState: {
    patch: first.patch, historyEntry: first.patch.repeatHistory[0], expectedOccurrenceId: restored.patch.repeatState.occurrenceId,
} }, 'undo-uncheck');
assert.equal(replay.patch.repeatHistory.length, 1);
assert.equal(replay.receipt.completedOccurrence, false, 'undoing an uncheck must not dispatch another completion reward');
assert.throws(() => plan({ ...advanced, completionTime: '2026-10-01' }, { done: false, restoreCompletionId: 'operation-1' }), /改期/);
assert.throws(() => plan({ ...advanced, ...clone(second.patch) }, { done: false, restoreCompletionId: 'operation-1' }), /后续完成/);
for (const keepNativeDone of [false, true]) {
    const result = plan(initial, { done: true }, 'held-' + keepNativeDone, { keepNativeDone });
    assert.equal(result.patch.done, keepNativeDone);
    assert.equal(result.patch.repeatState.pendingNativeDoneReset, keepNativeDone);
    assert.equal(plan({ ...initial, ...clone(result.patch) }, { done: false, restoreCompletionId: result.receipt.completionId }).patch.repeatHistory.length, 0);
}

// Inherit the latest open status, never the completion marker or a previous round's values.
const statusOptions = [
    { id: 'todo', marker: ' ' }, { id: 'blocked', marker: ' ' }, { id: 'doing', marker: '/' },
    { id: 'done', marker: 'X' }, { id: 'cancelled', marker: '-' }, { id: 'closed', marker: '?' },
];
const blocked = task({ customStatus: 'blocked', priority: 'high', remark: 'round one' });
const advance = (value, id, extra = {}, intent = {}) => plan(value, { done: true, ...intent }, id, { statusOptions, ...extra }).patch;
const blockedNext = advance(blocked, 'blocked');
assert.equal(blockedNext.customStatus, 'blocked');
assert.equal(blockedNext.done, false);
assert.equal(blockedNext.taskCompleteAt, '');
const edited = { ...blocked, ...clone(blockedNext), customStatus: 'doing', priority: 'low', remark: '', customFieldValues: { client: 'B' } };
const editedNext = advance(edited, 'edited');
assert.equal(editedNext.customStatus, 'doing');
for (const field of ['priority', 'remark', 'customFieldValues']) assert.ok(!Object.hasOwn(editedNext, field));
assert.equal(editedNext.repeatHistory[0].before.customStatus, 'doing');
assert.equal(editedNext.repeatHistory[1].before.customStatus, 'blocked');
assert.equal(plan({ ...edited, ...clone(editedNext) }, { done: false, restoreCompletionId: 'edited' }, 'undo-edit', { statusOptions }).patch.customStatus, 'doing');
for (const customStatus of ['done', 'cancelled', 'closed', 'removed', '']) {
    assert.equal(advance({ ...edited, customStatus }, 'fallback-' + customStatus, { undoneStatus: { customStatus: 'blocked' } }).customStatus, 'blocked');
}
assert.equal(advance({ ...blocked, customStatus: 'done' }, 'native', {}, {
    nativeObserved: { previousDone: false, done: false, customStatus: 'blocked', targetMarker: 'X' },
}).customStatus, 'blocked');
assert.equal(advance({ ...blocked, repeatRule: { ...blocked.repeatRule, maxOccurrences: 1 } }, 'final').customStatus, 'done');
assert.equal(plan(blocked, { done: false }, 'normal-uncheck', { statusOptions }).patch.customStatus, 'todo');
const hold = source => ({ ...source, ...clone(advance(source, 'hold-' + source.repeatHistory.length, { keepNativeDone: true })), taskMarker: 'X' });
const release = (source, extra = {}) => plan(source, { done: false, source: 'task-repeat-native-reset' }, 'release',
    { statusOptions, previousDone: true, keepNativeDone: false, ...extra }).patch;
const heldDoing = hold(edited);
assert.equal(heldDoing.customStatus, 'done');
assert.equal(release(heldDoing).customStatus, 'doing');
assert.equal(release({ ...heldDoing, customStatus: 'blocked' }).customStatus, 'blocked', 'a new open status outranks an old hold');
assert.equal(release({ ...heldDoing, repeatState: { ...heldDoing.repeatState, lastCompletionId: '' } }).customStatus, 'doing', 'legacy hold without a completion ID');
assert.equal(release(hold(heldDoing)).customStatus, 'doing', 'completing early twice must not inherit the held X');
assert.equal(release(heldDoing, { statusOptions: statusOptions.filter(o => o.id !== 'doing') }).customStatus, 'todo');
assert.equal(release({ ...heldDoing, repeatHistory: [blockedNext.repeatHistory[0]] }).customStatus, 'todo', 'unrelated history cannot supply the next status');
assert.equal(plan(heldDoing, { done: false, source: 'detail-repeat-history-delete', restoreCompletionId: 'hold-1' },
    'delete-record', { statusOptions }).patch.customStatus, 'doing');

// A due-based daily task advances one occurrence per click, even when several are late.
for (const keepNativeDone of [false, true]) {
    for (const fromNote of [false, true]) {
        let current = task({ startDate: '', completionTime: '2026-09-08',
            repeatRule: { ...initial.repeatRule, anchorDate: '2026-09-08', trigger: 'due', maxOccurrences: 5 } });
        for (let i = 1; i <= 5; i++) {
            const held = keepNativeDone && i === 4;
            const terminal = i === 5;
            const nativeObserved = fromNote ? { previousDone: false, done: false, targetMarker: 'X' } : null;
            const result = plan(current, { done: true, nativeObserved }, 'catch-up-' + i, { keepNativeDone });
            assert.equal(result.patch.done, terminal || held);
            assert.equal(result.patch.customStatus, terminal || held ? 'done' : 'todo');
            assert.equal(result.patch.repeatState.pendingNativeDoneReset, held);
            assert.equal(result.patch.repeatHistory.length, i);
            assert.equal(result.patch.repeatState.occurrenceCount, Math.min(i + 1, 5));
            if (!terminal) assert.equal(result.patch.completionTime, '2026-09-' + String(8 + i).padStart(2, '0'));
            current = { ...current, ...clone(result.patch) };
        }
    }
}
const noStatus = plan(initial, { done: true }, 'same-status', { undoneStatus: {} });
assert.equal(noStatus.patch.customStatus, undefined, 'an omitted todo status must not inherit the completed status');
const heldRound = { ...initial, ...clone(plan(initial, { done: true }, 'native-hold', { keepNativeDone: true }).patch), taskMarker: 'X' };
const manualUndo = plan(heldRound, { done: false, nativeObserved: { previousDone: true, targetMarker: ' ' } }, 'manual-undo');
assert.equal(manualUndo.receipt.restoredCompletionId, 'native-hold');
assert.equal(manualUndo.patch.repeatHistory.length, 0);
assert.equal(plan(heldRound, { source: 'task-repeat-native-reset', done: false }, 'keep-on', { keepNativeDone: true }).receipt.outcome, 'alreadyApplied');
const released = plan(heldRound, { source: 'task-repeat-native-reset', done: false }, 'switch-off', { keepNativeDone: false });
assert.equal(released.patch.done, false);
assert.equal(released.patch.repeatState.pendingNativeDoneReset, false);
assert.equal(released.patch.repeatHistory, undefined);
assert.equal(released.patch.completionTime, undefined);
assert.equal(released.receipt.restoredCompletionId, undefined);

// A row rendered by normalizeTaskFields keeps the stored rule but rewrites
// repeatRule.anchorDate to the view date. That display default must not split one
// legacy round into two identities, or an overdue recurring row cannot complete.
const storedOverdueRule = { enabled: true, trigger: 'due', type: 'daily', every: 1, anchorDate: '2026-09-10' };
const overdueState = { occurrenceCount: 2, lastCompletedAt: '2026-09-10T09:00:00+08:00', lastAdvancedAt: '2026-09-10T09:00:00+08:00' };
const overdueBase = {
    id: '20260910120000-overdue', root_id: '20260910120000-doc0002', content: 'Overdue daily',
    done: false, customStatus: 'todo', taskCompleteAt: '', startDate: '2026-09-10', completionTime: '2026-09-12',
    repeatState: { ...overdueState }, repeatHistory: [],
};
const rowTask = { ...overdueBase, repeatRule: context.__tmNormalizeTaskRepeatRule(storedOverdueRule, { anchorDate: '2026-11-05' }) };
const kernelTask = { ...overdueBase, repeatRule: context.__tmNormalizeTaskRepeatRule(storedOverdueRule) };
const rowOccurrenceId = context.__tmGetTaskOccurrenceId(rowTask);
assert.notEqual(rowTask.repeatRule.anchorDate, kernelTask.repeatRule.anchorDate, 'the fixture must reproduce the view-date anchor rewrite');
assert.equal(rowOccurrenceId, context.__tmGetTaskOccurrenceId(kernelTask), 'one round must keep one identity in both copies');
const overdueClick = plan(kernelTask, { done: true, occurrenceId: rowOccurrenceId }, 'overdue-row');
assert.equal(overdueClick.receipt.completedOccurrence, true, 'an overdue row click must commit');
assert.equal(overdueClick.patch.repeatState.occurrenceCount, 3);
const shippedOccurrenceId = 'legacy-' + encodeURIComponent(JSON.stringify([
    overdueBase.id, overdueState.occurrenceCount, overdueState.lastAdvancedAt, overdueState.lastCompletedAt, '2026-11-05',
]));
const shippedClick = plan(kernelTask, { done: true, occurrenceId: shippedOccurrenceId }, 'overdue-shipped-row');
assert.equal(shippedClick.patch.repeatState.occurrenceCount, 3, 'an id written before the anchor removal must still name this round');
const overdueDone = { ...kernelTask, ...clone(overdueClick.patch) };
assert.equal(plan(overdueDone, { done: true, occurrenceId: shippedOccurrenceId }, 'overdue-duplicate').receipt.outcome, 'alreadyApplied',
    'a repeated click from the same rendered row must stay idempotent');
assert.equal(plan(overdueDone, { done: true, occurrenceId: overdueDone.repeatState.occurrenceId }, 'overdue-next').patch.repeatState.occurrenceCount, 4,
    'the next round still advances once per completion');
assert.throws(() => plan({ ...kernelTask, repeatState: { ...overdueState, occurrenceCount: 3 } }, { done: true, occurrenceId: shippedOccurrenceId }),
    /轮次已变化/, 'a round that really moved on must still be rejected');
assert.equal(context.__tmIsSameTaskOccurrenceRound(shippedOccurrenceId, rowOccurrenceId), true);
assert.equal(context.__tmIsSameTaskOccurrenceRound('round-a', 'round-b'), false);
assert.equal(context.__tmIsSameTaskOccurrenceRound('round-a', 'round-a'), true);

const terminal = plan(task({ repeatRule: { ...initial.repeatRule, maxOccurrences: 1 } }), { done: true });
assert.equal(terminal.patch.done, true);
assert.equal(terminal.patch.repeatHistory.length, 1, 'the last occurrence must also have a record');
assert.equal(terminal.receipt.advanced, false);
assert.equal(context.__tmBuildRecurringInstanceTask({ ...initial, ...clone(terminal.patch) }, terminal.patch.repeatHistory[0]), null, 'the completed source row represents the final occurrence without a duplicate virtual row');
const native = plan(task({ done: true }), { done: true, nativeObserved: { previousDone: false, done: false, targetMarker: 'X' } });
assert.equal(native.receipt.completedOccurrence, true);
assert.equal(native.patch.repeatHistory.length, 1);
const cancel = plan(task(), { done: false }, 'cancel', { targetClosed: true, undoneStatus: { customStatus: 'cancelled' } });
assert.equal(cancel.receipt.completedOccurrence, false);
assert.equal(cancel.patch.taskCompleteAt, settings('cancel').completedAt, 'cancelled markers keep their closed timestamp without successful completion');

const annual = Array.from(context.tmRepeatCore.iterate({ enabled: true, trigger: 'due', type: 'yearly', anchorDate: '2024-02-29' }, { fromDateKey: '2024-02-29', toDateKey: '2032-03-01' }), item => item.dateKey);
assert.equal(annual[4], '2028-02-29');
assert.equal(annual[8], '2032-02-29');
for (const type of ['monthly', 'yearly']) {
    const range = context.__tmBuildTaskRepeatAdvancePatch({ startDate: '2026-02-17', completionTime: '2026-02-22' },
        { enabled: true, trigger: 'due', type, calendarMode: 'lunar', every: 1, anchorDate: '2026-02-22' }, { completedAt: settings('lunar').completedAt });
    assert.equal((new Date(range.completionTime + 'T12:00:00') - new Date(range.startDate + 'T12:00:00')) / 86400000, 5);
}
assert.ok(context.__tmAdvanceTaskRepeatDateKey('2025-07-25', { enabled: true, type: 'monthly', calendarMode: 'lunar', anchorDate: '2025-07-25' }), 'a leap-month seed must have a following regular month');
const checkin = task({ repeatRule: { enabled: true, trigger: 'checkin', type: 'daily', anchorDate: '2026-09-10', maxOccurrences: 2 },
    repeatState: { checkinHistory: ['2026-09-10', '2026-09-11', '2026-09-12'].map(scheduledDate => ({ scheduledDate, checkedAt: scheduledDate + 'T09:00:00Z' })) } });
assert.equal(context.__tmGetTaskRepeatProgressText(checkin), '计划打卡 2/2 · 额外 1 次');
vm.runInContext(read('src/task-horizon/vendor/ts-fsrs-5.4.1.umd.js') + '\n' + read('src/task-horizon/main/task-runtime/50a-fsrs-runtime.js'), context);
for (const rating of [2, 3, 4]) {
    const review = plan(task({ repeatRule: { enabled: true, type: 'fsrs' } }), { done: true, fsrsRating: rating }, 'review-' + rating);
    assert.ok(review.patch.completionTime > '2026-09-11');
    assert.equal(review.patch.repeatHistory[0].rating, rating);
    assert.equal(review.patch.repeatState.fsrsCard.reps, 1);
}
assert.throws(() => plan(task({ repeatRule: { enabled: true, type: 'fsrs' } }), { done: true, fsrsRating: 1 }), /FSRS/);
const focused = task({ tomatoMinutes: '120', tomatoHours: '2', tomatoCount: '4', repeatState: {
    tomatoBaselineMinutes: 100, tomatoBaselineHours: 1.67, tomatoBaselineCount: 3, tomatoBaselineSet: true,
} });
const focusPlan = plan(focused, { done: true }, 'focus');
assert.equal(focusPlan.patch.repeatHistory[0].tomatoOccurrenceMinutes, '20');
assert.equal(focusPlan.patch.repeatState.tomatoBaselineMinutes, 120);
const focusUndo = plan({ ...focused, ...clone(focusPlan.patch) }, { done: false, restoreCompletionId: 'focus' });
assert.equal(focusUndo.patch.repeatState.tomatoBaselineMinutes, 100, 'undo restores the occurrence baseline without deleting real focus totals');

Object.assign(context, { SettingsStore: { data: {} }, __tmIsLikelyBlockId: () => true,
    __tmGetTaskAttachmentPaths: () => [], __tmGetTaskAttachmentMetaMap: () => new Map(), __tmNormalizeTomatoCountValue: value => value,
    __tmHasTaskAttachmentAttrSnapshot: () => false });
vm.runInContext(['__tmEstimateJsonByteSize', '__tmCloneTaskSnapshotValue', '__tmCompactTaskIndexText', '__tmCompactTaskIndexValue', '__tmBuildTaskIndexBlockEntry', '__tmIsUsableTaskIndexDoc'].map(name => fn(stores, name)).join('\n'), context);
const large = context.__tmBuildTaskIndexBlockEntry(task({ repeatHistory: [{ content: 'x'.repeat(40000) }] }));
assert.equal(large.incomplete, true);
assert.equal(context.__tmIsUsableTaskIndexDoc({ id: initial.root_id, blocks: [large], updatedAt: Date.now() }), false);

async function testExecutor() {
    let stored = task();
    let failWrite = false;
    let failSettlement = false;
    const calls = { writes: 0, locals: 0, undos: [] };
    Object.assign(context, { state: {}, MetaStore: { set() {} }, __tmUndoState: { applying: false },
        __tmReadTaskMutationBaseline: async () => clone(stored),
        __tmSettleTomatoAfterTaskDone: async () => { if (failSettlement) throw new Error('settlement failed'); },
        __tmBuildCheckboxStatusPatch: (_task, done) => ({ customStatus: done ? 'done' : 'todo' }),
        __tmFindStatusOptionById: id => ({ marker: id === 'done' ? 'X' : ' ' }), __tmIsTaskMarkerClosed: marker => marker === 'X',
        __tmExecuteTaskCommandGateway: async input => { calls.writes++; if (failWrite) throw new Error('disk failed'); stored = { ...stored, ...clone(input.patch), taskMarker: input.patch.done ? 'X' : ' ' }; return { task: clone(stored) }; },
        __tmGetActiveTaskMutationLaneId: id => id, __tmNormalizeQueuedKernelTaskSnapshot: value => value,
        __tmResolveTaskMarker: value => value.taskMarker || (value.done ? 'X' : ' '),
        __tmTaskStore: { upsertLocal: () => calls.locals++ }, __tmApplyTaskFieldPatchToLocalMirrors() {},
        __tmMarkLocalTaskPatchWatermark() {},
        __tmSyncRecurringInstanceTasks() {}, __tmPushUndoRecord: record => calls.undos.push(record),
        __tmDispatchTaskAttrPatchUpdated() {}, __tmScheduleViewRefresh() {},
    });
    vm.runInContext(fn(runtime, '__tmExecuteTaskCompletion'), context);
    const execute = id => context.__tmExecuteTaskCompletion({ id, data: { taskId: initial.id, done: true, previousDone: false, completedAt: settings(id).completedAt } });
    const result = await execute('commit-once');
    assert.equal(calls.writes, 1, 'marker, history, dates and state must share one kernel command');
    assert.equal(result.task.done, false);
    assert.equal(result.completion.completionId, 'commit-once');
    assert.ok(result.task.repeatState.occurrenceId.startsWith('generated-'));
    assert.equal(calls.undos[0].completionId, 'commit-once');
    const before = clone(stored), localCount = calls.locals, undoCount = calls.undos.length;
    failSettlement = true;
    await assert.rejects(execute('failed-settlement'), /settlement failed/);
    assert.equal(calls.writes, 1, 'failed focus settlement must not submit an incomplete occurrence snapshot');
    failSettlement = false;
    failWrite = true;
    await assert.rejects(execute('failed'), /disk failed/);
    assert.deepEqual(stored, before);
    assert.equal(calls.locals, localCount, 'failed persistence must not publish a final state');
    assert.equal(calls.undos.length, undoCount);

    // Detail deletion keeps the schedule. Only the record owning the active
    // checkbox is allowed to clear the marker, in the same write as its history.
    failWrite = false;
    const source = 'detail-repeat-history-delete';
    vm.runInContext(fn(runtime, '__tmDeleteTaskRepeatHistoryEntry'), context);
    Object.assign(context, {
        __tmResolveTaskForRepeat: async () => clone(stored),
        __tmRequireTaskMutation: name => {
            assert.equal(name, 'setDone');
            return (_id, done, opts) => context.__tmExecuteTaskCompletion({ id: 'delete-current',
                data: { taskId: stored.id, done, previousDone: stored.done, ...opts } });
        },
        __tmApplyTaskMetaPatchWithUndo: async (_id, patch) => {
            assert.deepEqual(Object.keys(patch), ['repeatHistory']);
            stored = { ...stored, ...clone(patch) };
        },
        __tmPurgeRecurringInstanceTasks() {},
    });
    const remove = key => context.__tmDeleteTaskRepeatHistoryEntry(stored.id, key, { source });
    for (const final of [false, true]) {
        const base = task({ repeatRule: { ...initial.repeatRule, trigger: 'due', maxOccurrences: final ? 1 : 0 } });
        stored = { ...base, ...clone(plan(base, { done: true }, 'latest', { keepNativeDone: true }).patch), taskMarker: 'X' };
        assert.equal(stored.repeatState.pendingNativeDoneReset, !final);
        const latest = stored.repeatHistory[0];
        stored.repeatHistory.push({ ...latest, id: 'older', occurrenceId: 'older-round' });
        const writes = calls.writes;
        await assert.rejects(remove(latest.completedAt), /同一|相同|多条/);
        assert.equal(await remove('older'), true);
        assert.equal(stored.done, true);
        assert.equal(stored.taskMarker, 'X');
        assert.equal(calls.writes, writes);
        assert.equal(await remove('older'), false);
        const checked = clone(stored);
        assert.equal(await remove('latest'), true);
        assert.equal(calls.writes, writes + 1);
        assert.deepEqual([stored.done, stored.taskMarker, stored.customStatus, stored.taskCompleteAt], [false, ' ', 'todo', '']);
        assert.equal(stored.repeatHistory.length, 0);
        assert.equal(stored.repeatState.pendingNativeDoneReset, false);
        assert.ok(!stored.repeatState.lastCompletionId);
        assert.equal(stored.repeatState.occurrenceCount, checked.repeatState.occurrenceCount);
        assert.equal(stored.repeatState.occurrenceId, checked.repeatState.occurrenceId);
        assert.deepEqual([stored.startDate, stored.completionTime], [checked.startDate, checked.completionTime]);
        const undo = calls.undos.at(-1);
        assert.equal(undo.removedCompletion.id, 'latest');
        const reapplied = plan(stored, { done: true, restoreState: { patch: undo.inversePatch,
            historyEntry: undo.removedCompletion, expectedOccurrenceId: undo.expectedOccurrenceId } }, 'undo-delete');
        assert.equal(reapplied.patch.done, true);
        assert.equal(reapplied.patch.repeatHistory[0].id, 'latest');
        assert.equal(reapplied.patch.repeatState.pendingNativeDoneReset, !final);
        assert.throws(() => plan({ ...checked, repeatState: { ...checked.repeatState, lastCompletionId: 'newer' } },
            { source, done: false, restoreCompletionId: 'latest' }, 'stale-delete'), /刷新/);
    }
}
async function testRestoredEffects() {
    const notifications = [], rewards = [];
    let links = 0;
    const ordinary = task({ done: true, repeatRule: { enabled: false, type: 'none' } });
    Object.assign(context, { __tmTaskBoundary: { getTask: () => ordinary },
        __tmTaskLifecycle: { notifyCompletion: (_id, done) => notifications.push(done) },
        __tmDispatchTaskCompletedForReward: value => rewards.push(value),
        __tmSynchronizeCompletionLinks: async () => { links++; return { ok: true }; },
        __tmSyncParentDoneStateFromSubtasks: async () => null,
    });
    vm.runInContext(fn(runtime, '__tmApplyCompletionReceiptEffects'), context);
    const api = read('src/task-horizon/main/20-api-and-runtime-services.js');
    vm.runInContext(fn(api, '__tmBuildSetDoneEffectsOp'), context);
    const completion = { recurring: false, restoredState: true, completedOccurrence: false, outcome: 'committed' };
    const effects = context.__tmBuildSetDoneEffectsOp({ id: 'undo-uncheck', type: 'setDone', data: {
        taskId: ordinary.id, done: false, previousDone: false, completion,
    } });
    assert.ok(effects, 'restoring an uncheck must run lifecycle effects even without a new completion');
    await context.__tmApplyCompletionReceiptEffects(ordinary.id, effects.data);
    assert.deepEqual(notifications, [true], 'archive/restore must follow the restored final task state');
    assert.deepEqual(rewards, [], 'undo must not issue a second completion reward');
    const retry = { ...completion, restoredState: false, recurring: true, outcome: 'alreadyApplied', completionId: 'old-completion' };
    assert.ok(context.__tmBuildSetDoneEffectsOp({ id: 'retry', type: 'setDone', data: { taskId: ordinary.id, done: true, previousDone: true, completion: retry } }));
    await context.__tmApplyCompletionReceiptEffects(ordinary.id, { completion: retry, rewardPriorityScore: 10 });
    assert.equal(links, 2, 'retry repairs completion links without another task transition');
    assert.deepEqual(notifications, [true]);
    assert.deepEqual(rewards, []);
}

async function testRecoveredCompletionDoesNotReward() {
    const api = read('src/task-horizon/main/20-api-and-runtime-services.js');
    const recoveredTask = task({ id: '20260718214658-b69t9a7', content: 'FSRS review', repeatRule: { enabled: true, type: 'fsrs' } });
    const events = [], links = [];
    let dedupeChecks = 0;
    const effects = vm.createContext({
        SettingsStore: { data: { enablePointsRewardIntegration: true } },
        __tmTaskBoundary: { getTask: () => recoveredTask },
        __tmIsTaskDoneEffective: value => value.done === true,
        __tmIsTaskInPointsRewardExcludedGroup: () => false,
        __tmGetTaskAttrHostId: value => value.id,
        __tmNormalizeTaskRewardContent: value => value.content,
        __tmShouldSkipTaskRewardDispatch: () => { dedupeChecks++; return false; },
        __tmSynchronizeCompletionLinks: async (_task, receipt) => { links.push(receipt.operationId); return { ok: true }; },
        __tmSyncParentDoneStateFromSubtasks: async () => null,
        window: { dispatchEvent: event => events.push(event) },
        CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    });
    vm.runInContext(fn(api, '__tmDispatchTaskCompletedForReward') + '\n' + fn(runtime, '__tmApplyCompletionReceiptEffects'), effects);
    const receipt = { outcome: 'committed', recurring: true, completedOccurrence: true,
        operationId: 'recover-' + recoveredTask.id, completedAt: '2026-07-25T23:41:36.685+08:00' };
    const recovered = await effects.__tmApplyCompletionReceiptEffects(recoveredTask.id, {
        completion: receipt, rewardPriorityScore: 1270, source: 'task-repeat-load-reconcile',
    });
    assert.equal(events.length, 0, 'recovering a historical FSRS completion on load must not dispatch a reward');
    assert.equal(dedupeChecks, 0, 'background recovery must not suppress the next manual completion reward');
    assert.equal(recovered.completed, true);
    assert.equal(recovered.linkage.ok, true);
    assert.deepEqual(links, [receipt.operationId], 'suppressing recovery rewards must retain completion link repair');

    await effects.__tmApplyCompletionReceiptEffects(recoveredTask.id, {
        completion: { ...receipt, operationId: 'manual-completion', completedAt: '2026-10-22T19:42:48+08:00' },
        rewardPriorityScore: 1270, source: 'task-checkbox',
    });
    assert.equal(events.length, 1, 'a new manual completion must still dispatch its reward');
    assert.equal(events[0].type, 'task-horizon:task-completed');
    assert.equal(events[0].detail.priorityScore, 1270);
    assert.equal(events[0].detail.idempotencyKey, 'manual-completion:reward');
    assert.equal(links.length, 2);
}

async function testHeldOccurrenceResetPreservesCompletion() {
    const completed = plan(task(), { done: true }, 'held-completion', { keepNativeDone: true });
    const held = { ...task(), ...clone(completed.patch), taskMarker: 'X' };
    const history = clone(held.repeatHistory);
    const nextDates = [held.startDate, held.completionTime];
    const hints = [], requests = [];
    Object.assign(context, {
        state: { viewMode: '' }, window: {}, Element: class {},
        __tmTaskBoundary: { getTask: () => held },
        __tmRuntimeState: { getViewMode: () => '' },
        __tmResolveTaskForRepeat: async () => held,
        __tmIsTaskNativeDone: value => value.taskMarker === 'X',
        __tmIsCollectedOtherBlockTask: () => false,
        __tmRestoreChecklistRenderRestore: () => {},
        hint: message => hints.push(message),
        __tmIsTaskDoneEffective: value => value.done === true && !context.__tmIsRecurringNativeDoneHeld(value),
        __tmRequireTaskMutation: () => async (_id, done, options) => {
            requests.push(options);
            const result = plan(held, { ...options, done }, 'reset-request', {
                previousDone: context.__tmIsTaskDoneEffective(held), targetClosed: done,
                previousMarker: held.taskMarker, targetMarker: done ? 'X' : ' ',
                now: '2026-09-12T09:00:00+08:00',
            });
            Object.assign(held, clone(result.patch), { taskMarker: result.patch.done ? 'X' : ' ' });
            if (options.suppressHint !== true) hints.push('unexpected completion hint');
            return { completion: result.receipt };
        },
    });
    const list = read('src/task-horizon/main/task-runtime/53-list-render-and-document-loader.js');
    vm.runInContext(fn(runtime, '__tmDeleteTaskRepeatHistoryEntry') + '\n'
        + fn(list, '__tmSetDoneFromUi') + '\n'
        + 'const __tmRecurringNativeDoneResetInFlight = new Map();\n'
        + fn(runtime, '__tmResetRecurringNativeDoneIfDue'), context);
    context.window.tmSetDone = (...args) => context.__tmSetDoneFromUi(...args);
    assert.equal(await context.__tmResetRecurringNativeDoneIfDue(held, { todayKey: '2026-09-12' }), true);
    assert.deepEqual(held.repeatHistory, history, 'starting the next round must retain the completed occurrence');
    assert.deepEqual([held.startDate, held.completionTime], nextDates, 'resetting the native marker must retain the next dates');
    assert.equal(held.repeatState.lastCompletionId, 'held-completion');
    assert.equal(held.repeatState.pendingNativeDoneReset, false);
    assert.equal(held.done, false);
    assert.equal(held.taskCompleteAt, '');
    assert.deepEqual(hints, [], 'an automatic next-round reset must not announce cancellation');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].suppressHint, true);
    assert.equal(requests[0].restoreCompletionId, undefined);
    const nextCompleted = plan(held, { done: true }, 'newer-completion', { keepNativeDone: true });
    const newerTask = { ...held, ...clone(nextCompleted.patch), taskMarker: 'X' };
    const staleReset = plan(newerTask, { done: false, source: 'task-repeat-native-reset',
        occurrenceId: requests[0].occurrenceId }, 'stale-reset', { now: '2026-09-13T09:00:00+08:00' });
    assert.deepEqual(clone(staleReset.patch), {}, 'a queued reset must not undo a newer completion');
    assert.equal(staleReset.receipt.outcome, 'alreadyApplied');
    const postponed = { ...newerTask, startDate: '2026-09-20', completionTime: '2026-09-20' };
    const earlyReset = plan(postponed, { done: false, source: 'task-repeat-native-reset' }, 'early-reset', {
        now: '2026-09-13T09:00:00+08:00',
    });
    assert.deepEqual(clone(earlyReset.patch), {}, 'a task postponed while waiting must retain its held checkbox');
}

async function testCompletionLinkRepairUsesCommittedProjection() {
    const staleTask = task({ repeatHistory: [] });
    const committedTask = task({
        repeatHistory: [{ id: 'completion-link', completedAt: '2026-12-22T09:00:00+08:00' }],
    });
    const links = [];
    const effects = vm.createContext({
        console,
        SettingsStore: { data: { enableTomatoIntegration: false } },
        __tmTaskStore: { getProjected: id => id === committedTask.id ? committedTask : null },
        __tmTaskBoundary: { getTask: () => staleTask },
        __tmPublicApiRuntime: { notifyCompleted() {} },
        __tmReassignCompletedScheduleToRecurringInstance: async (...args) => {
            links.push(args);
            return true;
        },
        __tmSyncParentDoneStateFromSubtasks: async () => null,
    });
    vm.runInContext(
        fn(runtime, '__tmSynchronizeCompletionLinks') + '\n'
        + fn(runtime, '__tmApplyCompletionReceiptEffects'),
        effects,
    );
    const receipt = {
        outcome: 'alreadyApplied', recurring: true, completedOccurrence: false,
        completionId: 'completion-link', origin: { scheduleId: 'all-day-schedule' },
    };
    const result = await effects.__tmApplyCompletionReceiptEffects(committedTask.id, { completion: receipt });
    assert.equal(result.linkage.ok, true);
    assert.equal(links.length, 1, 'retrying or first-time link repair must use the committed repeat history');
    assert.equal(links[0][0], 'all-day-schedule');
    assert.equal(links[0][1].repeatHistory[0].id, 'completion-link',
        'a stale compatibility boundary must not hide the newly committed history instance');
}

async function testCapturedIntent() {
    const api = read('src/task-horizon/main/20-api-and-runtime-services.js');
    let latest = { id: 'task', occurrence: 'old-round' }, sessionId = 'old-timer', release, queued;
    const pending = new Promise(resolve => { release = resolve; });
    const captured = vm.createContext({ Promise,
        __tmMutationGetTask: () => latest, __tmGetTaskOccurrenceId: value => value.occurrence,
        __tmWaitForPendingTaskWrites: () => pending,
        __tomatoTimerV2: { getSettlementContext: () => ({ sessionId }) },
        __tmQueueSetDoneTask: (_id, _done, _task, options) => { queued = options; return true; },
    });
    vm.runInContext(fn(api, '__tmMutationSetDone'), captured);
    const request = captured.__tmMutationSetDone('task', true, { wait: true });
    latest = { id: 'task', occurrence: 'new-round' }; sessionId = 'new-timer';
    release({ ok: true }); await request;
    assert.equal(queued.occurrenceId, 'old-round', 'waiting for writes cannot retarget a click to a newer round');
    assert.equal(queued.timerContext.sessionId, 'old-timer');
}

async function testRepeatRuleClearsStartDate() {
    const api = read('src/task-horizon/main/20-api-and-runtime-services.js');
    const writes = [];
    const original = task({ repeatRule: '', repeatState: {} });
    Object.assign(context, {
        SettingsStore: { data: {} },
        __tmNormalizeCreateTaskCustomFieldValues: () => ({}),
        __tmResolveTaskForRepeat: async () => clone(original),
        __tmApplyTaskMetaPatchWithUndo: async (taskId, patch, options) => {
            writes.push({ taskId, patch: clone(patch), options });
            return { task: { ...original, ...clone(patch) } };
        },
    });
    vm.runInContext(fn(api, '__tmBuildCreateTaskInDocAttrPatchFromPayload') + '\n'
        + fn(runtime, '__tmApplyTaskRepeatRule'), context);
    for (const type of ['daily', 'workday', 'weekly', 'monthly', 'yearly', 'fsrs']) {
        for (const trigger of ['due', 'complete', 'checkin']) {
            const rule = { enabled: true, type, trigger, anchorDate: original.completionTime };
            for (const current of [original, task({ repeatRule: rule })]) {
                const before = clone(current);
                const patch = context.__tmBuildTaskRepeatRuleMetaPatch(current, rule);
                assert.equal(patch.startDate, '', `${type}/${trigger} clears the start date when setting or editing recurrence`);
                assert.equal(patch.repeatState.lastInstanceStart, '');
                assert.equal(patch.completionTime ?? current.completionTime, patch.repeatRule.trigger === 'checkin' ? '' : current.completionTime);
                assert.deepEqual(current, before, 'building a patch must not mutate the task');
            }
            const created = context.__tmBuildCreateTaskInDocAttrPatchFromPayload({ ...original, repeatRule: rule });
            assert.equal(created.startDate, '', 'task creation persists the cleared start date');
            assert.equal(created.completionTime, created.repeatRule.trigger === 'checkin' ? '' : original.completionTime);
        }
    }
    for (const rule of [{ enabled: false, type: 'daily' }, { type: 'none' }]) {
        const patch = context.__tmBuildTaskRepeatRuleMetaPatch(original, rule);
        assert.equal(Object.hasOwn(patch, 'startDate'), false, 'disabled recurrence preserves ordinary task dates');
        const created = context.__tmBuildCreateTaskInDocAttrPatchFromPayload({ ...original, repeatRule: rule });
        assert.equal(created.startDate, original.startDate);
        assert.equal(created.completionTime, original.completionTime);
    }
    await context.__tmApplyTaskRepeatRule(original.id, { enabled: true, type: 'daily' }, {
        datePatch: { startDate: '2026-10-24', completionTime: '2026-10-25' },
    });
    assert.equal(writes.length, 1, 'the recurrence and date clearing share one undoable write');
    assert.equal(writes[0].patch.startDate, '', 'an accompanying date patch cannot retain the start date');
    assert.equal(writes[0].patch.completionTime, '2026-10-25');
    assert.equal(writes[0].patch.repeatState.lastInstanceStart, '');
    assert.equal(writes[0].options.label, '循环规则');
}

function testRepeatRuleSeedsMissingDueDate() {
    const noDates = task({ startDate: '', completionTime: '', repeatRule: '', repeatState: {} });
    const today = day(new Date());
    const date = new Date();
    const tomorrowWeekday = (date.getDay() + 1) % 7;
    const weeklyRule = { type: 'weekly', trigger: 'due', weekdays: [tomorrowWeekday], anchorDate: today };
    const monthlyDay = date.getDate() === 31 ? 1 : date.getDate() + 1;
    const monthlyRule = { type: 'monthly', trigger: 'due', monthlyMode: 'date', monthDays: [monthlyDay], anchorDate: today };
    const weeklyTomorrow = new Date(date.getTime());
    weeklyTomorrow.setDate(weeklyTomorrow.getDate() + 1);
    const weeklyFirst = day(weeklyTomorrow);
    const monthlyFirstDate = new Date(date.getFullYear(), date.getMonth(), monthlyDay, 12, 0, 0, 0);
    if (monthlyFirstDate <= date) monthlyFirstDate.setMonth(monthlyFirstDate.getMonth() + 1);
    const monthlyFirst = day(monthlyFirstDate);
    for (const [rule, expected] of [
        [{ type: 'daily', trigger: 'due' }, today],
        [weeklyRule, weeklyFirst],
        [monthlyRule, monthlyFirst],
        [{ type: 'fsrs' }, today],
    ]) {
        const patch = context.__tmBuildTaskRepeatRuleMetaPatch(noDates, rule);
        const created = context.__tmBuildCreateTaskInDocAttrPatchFromPayload({ ...noDates, repeatRule: rule });
        for (const result of [patch, created]) {
            assert.equal(result.completionTime, expected, rule.type + ' uses the correct first planned date');
            assert.equal(result.repeatState.lastInstanceDue, expected);
        }
    }
    const daily = { type: 'daily', trigger: 'due', anchorDate: '2026-12-31' };
    const build = (dates, rule = daily) => context.__tmBuildTaskRepeatRuleMetaPatch({ ...noDates, ...dates }, rule);
    assert.equal(build({}).completionTime, daily.anchorDate, 'respect an explicit cycle start');
    assert.equal(build({ startDate: '2027-01-03' }, { type: 'daily' }).completionTime, '2027-01-03');
    const existing = build({ completionTime: '2027-01-05' });
    assert.equal(existing.completionTime, undefined, 'an existing due date is preserved');
    assert.equal(existing.repeatState.lastInstanceDue, '2027-01-05');
    assert.equal(build({}, { ...daily, trigger: 'checkin' }).completionTime, '');
    assert.equal(build({}, { ...daily, enabled: false }).completionTime, undefined);
}

async function testSkipCompletionBasedRound() {
    const writes = [];
    let current = null;
    Object.assign(context, {
        window: {},
        __tmResolveTaskForRepeat: async () => clone(current),
        __tmReadTaskMutationBaseline: async () => clone(current),
        __tmSettleTomatoAfterTaskDone: async () => false,
        __tmApplyTaskMetaPatchWithUndo: async (taskId, patch) => { writes.push(clone(patch)); return {}; },
    });
    const start = runtime.indexOf('    window.tmSkipRecurringTaskOccurrence = async function');
    assert.ok(start >= 0, 'skip entry must remain extractable');
    vm.runInContext(runtime.slice(start, runtime.indexOf('\n    };', start) + 7), context);
    const rule = { enabled: true, trigger: 'complete', type: 'daily', every: 7, anchorDate: '2026-11-01' };
    current = task({ startDate: '', completionTime: '2026-11-08', repeatRule: rule,
        repeatState: { occurrenceCount: 2, lastCompletedAt: '2026-11-01T09:00:00+08:00' } });
    const skipped = await context.window.tmSkipRecurringTaskOccurrence(current.id);
    assert.equal(skipped.nextDue, '2026-11-15', 'skipping a completion-based round moves one interval from its date');
    assert.equal(writes[0].repeatState.occurrenceCount, 3);
    assert.equal(writes[0].repeatState.lastCompletedAt, '2026-11-01T09:00:00+08:00', 'a skip is not a completion');
    current = task({ startDate: '', completionTime: '2026-11-08', repeatRule: rule, repeatState: { occurrenceCount: 1 } });
    assert.equal((await context.window.tmSkipRecurringTaskOccurrence(current.id)).nextDue, '2026-11-15', 'a round that was never completed can be skipped');
    assert.equal(writes[1].repeatState.lastCompletedAt, '');
    current = task({ startDate: '', completionTime: '2026-11-09', repeatState: { occurrenceCount: 1 },
        repeatRule: { enabled: true, trigger: 'due', type: 'weekly', every: 1, weekdays: [1], anchorDate: '2026-11-02' } });
    assert.equal((await context.window.tmSkipRecurringTaskOccurrence(current.id)).nextDue, '2026-11-16', 'due-based skipping is unchanged');
    current = task({ startDate: '', completionTime: '2026-11-08', tomatoMinutes: '70',
        repeatState: { occurrenceCount: 1, tomatoBaselineSet: true, tomatoBaselineMinutes: 50 } });
    context.__tmSettleTomatoAfterTaskDone = async (id, opts) => {
        assert.equal(opts.timerOnly, true);
        current.tomatoMinutes = '75';
        return true;
    };
    const jump = await context.window.tmSkipRecurringTaskOccurrence(current.id, { after: '2026-11-11' });
    assert.equal(jump.nextDue, '2026-11-12');
    assert.equal(writes.length, 4, 'jump performs just one write');
    const patch = writes.at(-1);
    assert.equal(patch.repeatState.occurrenceCount, 5);
    assert.equal(patch.repeatState.lastCompletedAt, '');
    assert.equal(patch.repeatState.tomatoBaselineMinutes, 75);
    assert.equal(context.__tmGetTaskTomatoFocusValues({ ...current, ...patch }).tomatoMinutes, 0);
    assert.equal(patch.repeatHistory, undefined);
    await assert.rejects(context.window.tmSkipRecurringTaskOccurrence(current.id, { occurrenceId: 'stale' }), /循环或日期已变更/);
    current.repeatRule.maxOccurrences = 3;
    await assert.rejects(context.window.tmSkipRecurringTaskOccurrence(current.id, { after: '2026-11-11' }), /没有可跳过/);
    context.__tmSettleTomatoAfterTaskDone = async () => { throw Error('pending'); };
    await assert.rejects(context.window.tmSkipRecurringTaskOccurrence(current.id), /pending/);
    assert.equal(writes.length, 4, 'invalid or unsettled skips never advance');
    const lunar = task({ startDate: '', completionTime: '2027-11-30', repeatRule: {
        enabled: true, trigger: 'due', type: 'yearly', calendarMode: 'lunar', anchorDate: '2026-12-11',
    } });
    const nextLunar = context.__tmPlanTaskRepeatSkip(lunar, context.__tmGetTaskRepeatRule(lunar), { after: '2029-12-07' });
    assert.equal(nextLunar.completionTime, '2030-11-27');
    assert.equal(nextLunar.repeatState.occurrenceCount, 4);
    const untilRule = { ...lunar.repeatRule, until: '2029-12-07' };
    assert.equal(context.__tmPlanTaskRepeatSkip(lunar, untilRule, { after: '2029-12-07' }), null);
    const range = task({ startDate: '2026-12-01', completionTime: '2026-12-03', repeatRule: { enabled: true, type: 'daily', trigger: 'due' } });
    const future = context.__tmPlanTaskRepeatSkip(range, range.repeatRule, { after: '2026-12-14' });
    assert.equal(future.completionTime, '2026-12-15');
    assert.equal(future.startDate, '2026-12-13');
}

testRepeatRuleClearsStartDate().then(testRepeatRuleSeedsMissingDueDate).then(testSkipCompletionBasedRound).then(testExecutor).then(testRestoredEffects).then(testRecoveredCompletionDoesNotReward).then(testHeldOccurrenceResetPreservesCompletion).then(testCompletionLinkRepairUsesCommittedProjection).then(testCapturedIntent).then(() => console.log('recurring transition, dates, identity, undo, index and single-write behavior passed')).catch(error => { console.error(error); process.exitCode = 1; });
