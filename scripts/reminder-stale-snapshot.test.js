'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const apiSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/20-api-and-runtime-services.js'), 'utf8').replace(/\r\n/g, '\n');
const renderSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/task-runtime/53-list-render-and-document-loader.js'), 'utf8').replace(/\r\n/g, '\n');
const repeatSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/task-runtime/54-recurring-task-runtime.js'), 'utf8').replace(/\r\n/g, '\n');

function between(source, from, to) {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start, from);
    return source.slice(start, end);
}

test('mutation fallback replaces a stale task snapshot with canonical recurrence state', async () => {
    const staleTask = {
        id: 'task-1', done: false, completionTime: '2026-12-30',
        markdown: '- [ ] 清理猫砂', repeatRule: { enabled: true, type: 'daily', every: 3 },
        repeatState: { occurrenceCount: 1, occurrenceId: 'round-old' }, repeatHistory: [],
    };
    const canonicalAttrs = {
        'custom-completion-time': '2027-01-02',
        'custom-start-date': '',
        'custom-task-complete-at': '2026-12-31T02:10:32.000+08:00',
        'custom-task-repeat-rule': JSON.stringify({ enabled: true, trigger: 'due', type: 'daily', every: 3 }),
        'custom-task-repeat-state': JSON.stringify({ occurrenceCount: 2, occurrenceId: 'round-current' }),
        'custom-task-repeat-history': JSON.stringify([{ id: 'completion-1', occurrenceId: 'round-old' }]),
    };
    const context = vm.createContext({
        __TM_TASK_REPEAT_RULE_ATTR: 'custom-task-repeat-rule',
        __TM_TASK_REPEAT_STATE_ATTR: 'custom-task-repeat-state',
        __TM_TASK_REPEAT_HISTORY_ATTR: 'custom-task-repeat-history',
        __tmCallTaskHorizonKernelRpc: async () => ({ available: false, data: null }),
        __tmNormalizeQueuedKernelTaskSnapshot: task => task ? { ...task, repeatState: { ...(task.repeatState || {}) } } : null,
        __tmGetTaskRepeatRule: source => source?.repeatRule || { enabled: false },
        __tmNormalizeTaskRepeatState: value => ({ version: 1, ...(typeof value === 'string' ? JSON.parse(value || '{}') : value || {}) }),
        __tmNormalizeTaskRepeatHistory: value => typeof value === 'string' ? JSON.parse(value || '[]') : value || [],
        __tmNormalizeTaskCompleteAtValue: value => String(value || ''),
        __tmResolveTaskMarkdownMarker: ({ markdown }) => ({ marker: /\[([^\]])\]/.exec(markdown)?.[1] || ' ' }),
        __tmIsTaskMarkerDone: marker => ![' ', '/', '-', '['].includes(marker?.marker || ' '),
        __tmResolveTaskStatusId: task => task.done ? 'finish' : 'todo',
        __tmReadTaskMetaAttrValue: (attrs, field) => {
            const keys = { startDate: 'custom-start-date', completionTime: 'custom-completion-time', taskCompleteAt: 'custom-task-complete-at' };
            return String(attrs?.[keys[field]] || '').trim();
        },
        API: {
            getTaskById: async () => ({ ...staleTask }),
            batchGetBlockAttrs: async () => ({ 'task-1': canonicalAttrs }),
            getBlockKramdown: async () => '- [X] 清理猫砂',
        },
    });
    vm.runInContext(
        between(apiSource, '    async function __tmReadTaskMutationBaseline(', '    async function __tmPrepareSetDoneMutationData(')
        + '\nthis.readBaseline = __tmReadTaskMutationBaseline;',
        context);
    const task = await context.readBaseline('task-1', { directMarker: true });
    assert.equal(task.completionTime, '2027-01-02', 'the due date must come from canonical block attributes');
    assert.equal(task.repeatState.occurrenceId, 'round-current', 'the stale snapshot round must not survive');
    assert.equal(task.repeatState.occurrenceCount, 2);
    assert.equal(task.repeatHistory.length, 1);
    assert.equal(task.done, true, 'the direct block marker must also be refreshed');
});

test('setDone marks a task-store-derived occurrence for replacement before execution', async () => {
    let captured = null;
    const context = vm.createContext({
        __tmRejectBoardSnapshotWrite: () => null,
        __tmQueueSetDoneTask: async (_id, _done, _task, options) => {
            captured = { ...options };
            return { completion: null };
        },
        __tmMutationGetTask: () => ({ id: 'task-1', repeatState: { occurrenceId: 'round-stale' } }),
        __tmGetTaskOccurrenceId: task => task?.repeatState?.occurrenceId || '',
        __tmWaitForPendingTaskWrites: async () => ({ ok: true }),
        __tmIsCheckinTask: () => false,
        __tmT: key => key,
        window: { tmSetTaskCheckin: async () => true },
    });
    vm.runInContext(
        between(apiSource, '    function __tmMutationSetDone(', '    function __tmMutationCreateTaskInDoc(')
        + '\nthis.setDone = __tmMutationSetDone;',
        context);
    await context.setDone('task-1', false, { wait: true, restoreCompletionId: 'completion-1' });
    assert.equal(captured.occurrenceId, 'round-stale');
    assert.equal(captured.occurrenceIdDerived, true, 'an occurrence read from the UI snapshot must be refreshed before execution');
});

test('setDone accepts the fresh bridge baseline when the task is absent from the task-store snapshot', async () => {
    let captured = null;
    let baselineReads = 0;
    const freshBaseline = { id: 'task-1', completionTime: '2027-01-01', repeatState: { occurrenceId: 'round-current' } };
    const context = vm.createContext({
        __tmRejectBoardSnapshotWrite: () => null,
        __tmMutationGetTask: () => null,
        __tmReadTaskMutationBaseline: async () => { baselineReads += 1; return freshBaseline; },
        __tmQueueSetDoneTask: async (_id, _done, task, options) => {
            captured = { task, options: { ...options } };
            return { completion: { occurrenceId: options.occurrenceId } };
        },
        __tmGetTaskOccurrenceId: task => task?.repeatState?.occurrenceId || '',
        __tmWaitForPendingTaskWrites: async () => ({ ok: true }),
        __tmIsCheckinTask: () => false,
        __tmT: key => key,
        window: { tmSetTaskCheckin: async () => true },
    });
    vm.runInContext(
        between(apiSource, '    function __tmMutationSetDone(', '    function __tmMutationCreateTaskInDoc(')
        + '\nthis.setDone = __tmMutationSetDone;',
        context);
    await context.setDone('task-1', true, {
        wait: true, occurrenceId: 'round-current', __taskBaseline: freshBaseline,
    });
    assert.equal(captured.task.id, 'task-1');
    assert.equal(captured.options.occurrenceId, 'round-current');
    assert.equal(captured.options.occurrenceIdDerived, false);
    assert.equal(captured.options.__taskBaseline, undefined, 'the internal baseline must not enter the queued definition');
    assert.equal(baselineReads, 0, 'a bridge-supplied baseline must bypass the empty snapshot without another read');
});

test('setDone loads a canonical baseline when both the task-store and caller baseline are absent', async () => {
    let captured = null;
    let baselineReads = 0;
    const freshBaseline = { id: 'task-1', completionTime: '2027-01-01', repeatState: { occurrenceId: 'round-current' } };
    const context = vm.createContext({
        __tmRejectBoardSnapshotWrite: () => null,
        __tmMutationGetTask: () => null,
        __tmReadTaskMutationBaseline: async () => { baselineReads += 1; return freshBaseline; },
        __tmQueueSetDoneTask: async (_id, _done, task, options) => {
            captured = { task, options: { ...options } };
            return { completion: { occurrenceId: options.occurrenceId } };
        },
        __tmGetTaskOccurrenceId: task => task?.repeatState?.occurrenceId || '',
        __tmWaitForPendingTaskWrites: async () => ({ ok: true }),
        __tmIsCheckinTask: () => false,
        __tmT: key => key,
        window: { tmSetTaskCheckin: async () => true },
    });
    vm.runInContext(
        between(apiSource, '    function __tmMutationSetDone(', '    function __tmMutationCreateTaskInDoc(')
        + '\nthis.setDone = __tmMutationSetDone;',
        context);
    await context.setDone('task-1', false, { wait: true });
    assert.equal(baselineReads, 1);
    assert.equal(captured.task.id, 'task-1');
    assert.equal(captured.options.occurrenceId, 'round-current');
    assert.equal(captured.options.occurrenceIdDerived, true);
});

test('queued setDone execution replaces derived occurrences and reminder restore supplies the canonical round', () => {
    const prepare = between(apiSource, '    async function __tmPrepareSetDoneMutationData(', '    function __tmDispatchQueuedTaskAttrPatch(');
    const builder = between(renderSource, '    function __tmBuildSetDoneQueuedDefinition(', '    async function __tmSyncParentDoneStateFromSubtasks(');
    assert.match(prepare, /data\.occurrenceIdDerived === true[\s\S]*?data\.occurrenceId = __tmGetTaskOccurrenceId\(task\)/,
        'derived occurrence IDs must be recomputed from the fresh mutation baseline');
    assert.match(builder, /occurrenceIdDerived:\s*opts\.occurrenceIdDerived === true/,
        'the queued definition must carry the derived-occurrence marker');
    const restore = between(repeatSource, '            async restoreCompletion(payload = {}) {', '            applyFollowDraft:');
    assert.match(restore, /__tmReadTaskMutationBaseline\(taskId,\s*\{\s*directMarker:\s*true\s*\}\)/,
        'restore must use a direct-marker fresh baseline');
    assert.match(restore, /occurrenceId:\s*__tmGetTaskOccurrenceId\(task\)/,
        'restore must pass the canonical current round to setDone');
    assert.match(restore, /__taskBaseline:\s*task/,
        'restore must pass its canonical baseline into the empty-snapshot-safe writer');
    const complete = between(repeatSource, '            async completeFromReminder(payload = {}) {', '            async restoreCompletion(payload = {}) {');
    assert.match(complete, /__taskBaseline:\s*task/,
        'completion must pass its canonical baseline into the empty-snapshot-safe writer');
});
