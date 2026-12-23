'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../src/task-horizon/main', name), 'utf8');
const api = read('20-api-and-runtime-services.js');
const ui = read('30-dialogs-and-ui-foundation.js');
function section(source, start, end) {
    const from = source.indexOf(`function ${start}(`);
    const to = source.indexOf(`function ${end}(`, from);
    assert.ok(from >= 0 && to > from, `missing section: ${start}`);
    return source.slice(source.lastIndexOf('\n', from), source.lastIndexOf('\n', to));
}
const code = [
    section(ui, '__tmResolveTaskMovePlacementMeta', '__tmClearTaskRowDropIndicators'),
    section(ui, '__tmBuildTaskRowMovePayload', '__tmBuildMoveManualRelationships'),
    section(api, '__tmExecuteQueuedOp', '__tmGetQueuedTaskPatchForVerification'),
    section(api, '__tmNormalizeQueuedTaskPlacement', '__tmMoveTaskToPlacement'),
    section(api, '__tmCreateQueuedMoveScaffoldId', '__tmPrepareMoveOutdentMutationData'),
    section(api, '__tmBuildQueuedBatchMoveItemOp', '__tmApplyQueuedOpOptimistic'),
    section(api, '__tmCommitQueuedOp', '__tmRemapQueuedOpTaskReferences'),
].join('\n');
const scaffold = '20261219000000-request';
function setup({ blocks = [], confirmed = 'live-list', legacy = false } = {}) {
    const calls = { reads: 0, lookups: 0, commands: [], published: [] };
    const context = vm.createContext({
        Lute: legacy ? undefined : { NewNodeID: () => scaffold },
        API: {
            async getChildBlocks() { calls.reads++; return blocks; },
            async getChildListIdOfTask() { calls.lookups++; return confirmed; },
        },
        __tmT: key => key,
        __tmIsMutationTaskPendingDeleted: () => false,
        __tmEnsureTaskRowDropTaskById: async id => ({ id, docId: 'doc', children: [{ id: 'first' }, { id: 'last' }] }),
        __tmNormalizeQueuedKernelTaskSnapshot: () => null,
        __tmMarkDocsPreferSiblingOrder: () => {},
        __tmPublishQueuedOpMutation: op => calls.published.push(op.data.targetChildListId),
        async __tmExecuteTaskCommandGateway(input) {
            calls.commands.push(input);
            const item = taskID => ({ placement: { taskID, documentID: 'doc', parentListID: confirmed, parentTaskID: 'parent' } });
            return { value: input.taskIDs ? { results: input.taskIDs.map(item) } : item(input.taskID) };
        },
    });
    vm.runInContext(code, context);
    return { context, calls };
}

test('child drop keeps the existing list and sibling hints without a second read', async () => {
    const { context, calls } = setup({ blocks: [{ type: 'l', subtype: 't', id: 'known-list' }] });
    const data = await context.__tmBuildTaskRowMovePayload('task', 'parent', 'child-top');
    assert.equal(data.targetFirstDirectChildId, 'first');
    assert.equal(data.targetLastDirectChildId, 'last');
    await context.__tmExecuteQueuedOp({ type: 'moveTask', data });
    assert.equal(calls.reads, 1);
    assert.equal(calls.lookups, 0);
    assert.equal(calls.commands[0].requestedListID, 'known-list');
    assert.equal(data.targetChildListId, 'live-list');
});

test('empty child read delegates once, reuses a retry ID and trusts only the receipt', async () => {
    const { context, calls } = setup();
    const data = await context.__tmBuildTaskRowMovePayload('task', 'parent', 'child');
    const op = { id: 'move', type: 'moveTask', data };
    await context.__tmPrepareQueuedMoveChildTarget(op, data);
    assert.equal(data.targetChildListId, '');
    context.Lute = undefined;
    const result = await context.__tmExecuteQueuedOp(op);
    context.__tmCommitQueuedOp(op, result);
    assert.equal(calls.reads, 1);
    assert.equal(calls.lookups, 0);
    assert.equal(calls.commands[0].requestedListID, scaffold);
    assert.deepEqual(calls.published, ['live-list']);
});

test('batch commits use confirmed list IDs, not the requested scaffold', async () => {
    const { context, calls } = setup();
    const data = { mode: 'child', taskIds: ['a', 'b'], targetTaskId: 'parent', targetDocId: 'doc' };
    const op = { type: 'batchMoveTasks', data };
    const result = await context.__tmExecuteQueuedOp(op);
    context.__tmCommitQueuedOp(op, result);
    assert.equal(calls.lookups, 0);
    assert.equal(calls.commands[0].requestedListID, scaffold);
    assert.deepEqual(calls.published, ['live-list', 'live-list']);
});

test('invalid receipt never promotes a requested list to an actual placement', async () => {
    const { context } = setup({ confirmed: '' });
    const data = { mode: 'child', taskId: 'a', targetTaskId: 'parent', targetDocId: 'doc' };
    await assert.rejects(context.__tmExecuteQueuedOp({ type: 'moveTask', data }), /invalidPosition/i);
    assert.equal(data.targetChildListId, undefined);
});

test('a client without node ID generation can still use an existing list', async () => {
    const { context, calls } = setup({ legacy: true });
    const data = { mode: 'child', taskId: 'a', targetTaskId: 'parent', targetDocId: 'doc' };
    await context.__tmExecuteQueuedOp({ type: 'moveTask', data });
    assert.equal(calls.lookups, 1);
    assert.equal(calls.commands[0].requestedListID, 'live-list');
});

test('a content-only parent keeps the anchor and accepts a newly created list', async () => {
    const { context, calls } = setup({ blocks: [{ id: 'paragraph', type: 'p' }], confirmed: scaffold });
    const data = await context.__tmBuildTaskRowMovePayload('task', 'parent', 'child');
    assert.equal(data.targetContentAnchorId, 'paragraph');
    const op = { type: 'moveTask', data };
    const result = await context.__tmExecuteQueuedOp(op);
    context.__tmCommitQueuedOp(op, result);
    assert.equal(calls.reads, 1);
    assert.equal(calls.lookups, 0);
    assert.deepEqual(calls.published, [scaffold]);
});

test('legacy clients without an existing list reject before dispatch', async () => {
    const { context, calls } = setup({ legacy: true, confirmed: '' });
    const data = { mode: 'child', taskId: 'a', targetTaskId: 'parent', targetDocId: 'doc' };
    await assert.rejects(context.__tmExecuteQueuedOp({ type: 'moveTask', data }), /generatingStableBlock/i);
    assert.equal(calls.commands.length, 0);
});
