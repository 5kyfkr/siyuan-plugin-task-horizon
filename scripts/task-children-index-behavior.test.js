'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const state = { flatTasks: {}, pendingInsertedTasks: {}, pendingDeletedTasks: {}, doneOverrides: {}, taskTree: [], filteredTasks: [], otherBlocks: [] };
const context = vm.createContext({ state, console, SettingsStore: { data: {} }, MetaStore: { set() {}, remapId() {} }, setTimeout, clearTimeout });
vm.runInContext(read('src/task-horizon/main/32-runtime-state-and-events.js'), context);
const store = context.__tmTaskStore;
store.rememberIdentity({ clientId: 'client-parent', tempId: 'temp-parent', blockId: 'real-parent' });
const tasks = {
    'real-parent': { id: 'real-parent', children: [{ id: 'nested' }] },
    nested: { id: 'nested' },
    b: { id: 'b', parentTaskId: 'temp-parent', content: 'base' },
    c: { id: 'c', parent_task_id: 'real-parent' },
    p2: { id: 'p2', children: [] },
};
store.replaceFlat(tasks, { authoritative: true, mergeOtherBlocks: false });
assert.deepEqual(Array.from(store.listProjectedDirectChildren('real-parent', { scanFlat: false }), task => task.id), ['nested'],
    'legacy nested children without explicit parent metadata remain structural children');
const matches = store.createProjectedFieldMatcher();
assert.equal(matches(tasks.p2, ['parentTaskId', 'children']), true, 'empty cloned child arrays agree');
assert.equal(matches({ id: 'b' }, ['parentTaskId']), false, 'missing parent in the flat mirror is not authoritative');
assert.equal(matches({ id: 'real-parent', children: [] }, ['children']), false, 'nested-only children must survive');
assert.equal(matches({ id: 'unknown' }, ['done']), false);
store.upsertLocal({ id: 'pending', parentTaskId: 'real-parent' }, { pending: true });
function parity() {
    const reader = store.createDirectChildrenReader();
    for (const parent of ['real-parent', 'temp-parent', 'client-parent', 'p2', 'missing']) {
        assert.deepEqual(plain(reader(parent)), plain(store.listProjectedDirectChildren(parent)), parent);
    }
}
parity();
store.applyMutation({ type: 'taskPatch', phase: 'optimistic', opId: 'edit-b', taskId: 'b', patch: { content: 'optimistic' } }, { applyLocal: false });
assert.equal(store.getProjected('b').content, 'optimistic');
parity();
assert.equal(store.createProjectedFieldMatcher()(tasks.b, ['content']), false, 'queued edits require full projection');
store.markPendingDeleted('c');
assert.equal(store.createProjectedFieldMatcher()(tasks.c, ['done']), false, 'deletion checks cannot be skipped');
parity();
store.patchLocal('b', { parentTaskId: 'p2' });
parity();
store.removePending('pending');
parity();

// Calendar sources retain their original merge precedence, visibility filters,
// and raw hasChildren behavior, but scan each source once for a render.
const calendar = read('calendar-view.js');
const begin = calendar.indexOf('            const protoListTaskParentId =');
const end = calendar.indexOf('            const protoListTaskFieldEnabled =', begin);
const cached = [
    { id: 'cached', parentId: 'parent' },
    { id: 'duplicate', parentTaskId: 'parent', content: 'cache' },
    { id: 'cancelled', parent_id: 'parent', cancelled: true },
    { id: 'hidden', parent_task_id: 'parent', hidden: true },
];
const runtime = { r: { id: 'runtime', parentTaskId: 'parent' } };
const local = { l: { id: 'local', parentTaskId: 'parent' } };
const bridge = {
    isCanceled: task => !!task.cancelled,
    createChildrenReader: () => parent => parent === 'parent' ? [{ id: 'projected' }, { id: 'duplicate', content: 'projection' }] : [],
};
const calendarContext = vm.createContext({ state: { flatTasks: local }, window: { __tmCalendarAllTasksCache: { tasks: cached } },
    __tmRuntimeState: { getFlatTasks: () => runtime }, __tmCalendarKanbanCardHelpers: bridge,
    __tmProjectVisibility: { isTaskHidden: task => task.hidden }, getCalendarTaskSnapshotById: () => null });
vm.runInContext(calendar.slice(calendar.indexOf('    const calendarTaskIndexes ='), calendar.indexOf('    globalThis.__tmCalendarGetCachedTask =')), calendarContext);
vm.runInContext(calendar.slice(begin, end) + '\nthis.children = protoListTaskChildren; this.has = protoListTaskHasChildren; this.reset = () => { protoListChildContext = null; };', calendarContext);
const parent = { id: 'parent', children: [{ id: 'nested' }, { id: 'duplicate', content: 'nested' }] };
assert.deepEqual(plain(calendarContext.children(parent)), [
    { id: 'nested' }, { id: 'duplicate', content: 'nested' }, { id: 'projected' }, cached[0], runtime.r, local.l,
]);
assert.equal(calendarContext.has({ id: 'parent' }), true);
cached.push({ id: 'new', parentTaskId: 'new-parent' });
calendarContext.reset();
assert.equal(calendarContext.has({ id: 'new-parent' }), true, 'the next render must rebuild its index');

let parentReads = 0;
const many = {};
for (let i = 0; i < 2000; i++) {
    many[`task-${i}`] = { id: `task-${i}`, get parentTaskId() { parentReads++; return ''; } };
}
store.replaceFlat(many, { authoritative: true, mergeOtherBlocks: false });
parentReads = 0;
const reader = store.createDirectChildrenReader();
for (let i = 0; i < 2000; i++) assert.equal(reader(`task-${i}`).length, 0);
assert.ok(parentReads < 20000, `TaskStore reads must scale linearly (${parentReads})`);
calendarContext.state.flatTasks = {};
calendarContext.__tmRuntimeState.getFlatTasks = () => ({});
calendarContext.window.__tmCalendarAllTasksCache.tasks = Object.values(many);
bridge.createChildrenReader = () => reader;
calendarContext.reset();
parentReads = 0;
for (let i = 0; i < 2000; i++) assert.equal(calendarContext.has(many[`task-${i}`]), false);
assert.ok(parentReads < 20000, `calendar relation reads must scale linearly (${parentReads})`);
const familyTasks = {};
for (let i = 0; i < 2000; i++) {
    familyTasks[`parent-${i}`] = { id: `parent-${i}` };
    familyTasks[`child-${i}`] = { id: `child-${i}`, get parentTaskId() { parentReads++; return `parent-${i}`; } };
}
store.replaceFlat(familyTasks, { authoritative: true, mergeOtherBlocks: false });
parentReads = 0;
const familyReader = store.createDirectChildrenReader();
for (let i = 0; i < 2000; i++) assert.deepEqual(Array.from(familyReader(`parent-${i}`), task => task.id), [`child-${i}`]);
assert.ok(parentReads < 20000, `non-empty child lookups must also scale linearly (${parentReads})`);
// Exercise the actual board index against the real store, without constructing a DOM.
const renderer = read('src/task-horizon/main/render/43-render-timeline-kanban-calendar-body.js');
vm.runInContext(renderer.slice(renderer.indexOf('function __tmResolveKanbanTaskAlias('),
    renderer.indexOf('function __tmBuildRenderSceneKanbanBodyHtml(')), context);
const indexStart = renderer.indexOf('const filteredRaw = Array.isArray(state.filteredTasks)');
const indexEnd = renderer.indexOf('const isKanbanTaskCompleted =', indexStart);
assert.ok(indexStart >= 0 && indexEnd > indexStart);
const index = vm.runInContext('() => { ' + renderer.slice(indexStart, indexEnd)
    + 'return { children: getKanbanChildTasksByParentId, projected: kanbanProjectedTaskById, reused: !!reuseRelations }; }', context);
store.forgetPendingDeleted('c');
store.applyMutation({ type: 'taskPatch', phase: 'rollback', opId: 'edit-b', taskId: 'b' }, { applyLocal: false });
state.filteredTasks = [familyTasks['parent-1']];
let board = index();
assert.equal(board.projected.size, 0, 'indexing 2,000 families must not clone any task records');
assert.equal(board.children('parent-1')[0].id, 'child-1');
assert.equal(board.projected.size, 2, 'only the selected family is projected');
state.filteredTasks = [familyTasks['parent-2']];
board = index();
assert.equal(board.reused, true);
assert.equal(board.projected.size, 0, 'a different filter reuses IDs but not stale card data');
const preview = { p: { id: 'p', children: [{ id: 'nested' }, { id: 'hidden', done: false }] },
    hidden: { id: 'hidden', parent_task_id: 'p', done: true }, other: { id: 'other' } };
store.replaceFlat(preview, { previewOnly: true, mergeOtherBlocks: false });
state.filteredTasks = [preview.p];
board = index();
assert.equal(board.projected.size, 0, 'preview-only mirrors avoid a full store projection');
assert.deepEqual(Array.from(board.children('p'), t => [t.id, !!t.done]), [['nested', false], ['hidden', true]]);
state.filteredTasks = [preview.p, { id: 'extra', parentTaskId: 'p' }];
assert.deepEqual(Array.from(index().children('p'), t => t.id), ['nested', 'hidden', 'extra']);
state.filteredTasks = [preview.p];
assert.deepEqual(Array.from(index().children('p'), t => t.id), ['nested', 'hidden'], 'view-only rows must not leak across filters');
store.replaceFlat(preview, { authoritative: true, mergeOtherBlocks: false });
state.flatTasks.hidden = { ...preview.hidden, parent_task_id: 'other' };
assert.equal(index().children('other').length, 0, 'confirmed placement wins over a stale flat mirror');
store.applyMutation({ type: 'taskPatch', phase: 'optimistic', opId: 'reparent', taskId: 'hidden',
    patch: { parent_task_id: 'other' } }, { applyLocal: false });
board = index();
assert.equal(board.reused, false);
assert.deepEqual(Array.from(board.children('p'), t => t.id), ['nested']);
assert.deepEqual(Array.from(board.children('other'), t => t.id), ['hidden']);
store.applyMutation({ type: 'deleteTask', phase: 'optimistic', opId: 'remove', taskId: 'hidden' }, { applyLocal: false });
board = index();
assert.equal(board.children('other').length, 0);
assert.deepEqual(Array.from(board.children('p'), t => t.id), ['nested']);
console.log('task/calendar children index: projection parity, refresh invalidation, and 2k-task linear scan checks passed');
