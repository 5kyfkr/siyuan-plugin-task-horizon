'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('./i18n-vm-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const runtime = read('src/task-horizon/main/task-runtime/50b-parent-date-rollup-runtime.js');
const services = read('src/task-horizon/main/20-api-and-runtime-services.js');
const views = read('src/task-horizon/main/render/47-render-side-panels-and-view-switching.js');
const loader = read('src/task-horizon/main/task-runtime/53c-document-loader-runtime.js');
function section(source, from, to) {
    const start = source.indexOf(from), end = source.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start, from);
    return source.slice(start, end);
}
const writeGuard = section(services, '    function __tmIsBoardScopePending()', '    function __tmEnqueueQueuedOp(');
const clearPending = section(views, '    function __tmClearViewSwitchPendingShell(', '    function __tmScheduleAfterNextPaint(');
const finishPreview = section(loader, '        const finishBoardSnapshotRefresh =', '        state.__tmGlobalWhiteboardAuthoritativeScope =');
class Modal {
    constructor() { this.isConnected = true; this.attributes = new Set(); }
    hasAttribute(name) { return this.attributes.has(name); }
    removeAttribute(name) { this.attributes.delete(name); }
    querySelector() { return null; }
}
const plain = value => JSON.parse(JSON.stringify(value));
async function flush() {
    for (let index = 0; index < 16; index++) await Promise.resolve();
}
function harness() {
    const calls = [], warnings = [];
    const context = vm.createContext({
        window: {}, state: { modal: new Modal() }, Element: Modal, HTMLElement: Modal,
        console: { warn: (...args) => warnings.push(args) },
        __tmSetInlineLoading() {},
        __tmExecuteTaskCommandGateway: async command => { calls.push(plain(command)); },
    });
    vm.runInContext(runtime + '\n' + writeGuard + '\n' + clearPending, context);
    return { context, calls, warnings, schedule: context.__tmScheduleDateRollupReconcile };
}

test('authoritative refreshes coalesce document IDs and drain changes arriving during a write', async () => {
    const h = harness();
    let release;
    h.context.__tmExecuteTaskCommandGateway = async command => {
        h.calls.push(plain(command));
        if (h.calls.length === 1) await new Promise(resolve => { release = resolve; });
    };
    h.schedule(['first', 'first', 'second']);
    h.schedule(['second']);
    await flush();
    h.schedule(['third', 'third']);
    assert.equal(h.calls.length, 1);
    release();
    await flush();
    assert.deepEqual(h.calls.map(call => call.documentIDs), [['first', 'second'], ['third']]);
    assert.deepEqual(h.warnings, []);
});

test('view switching defers rollup silently and resumes queued documents when the pending scope clears', async () => {
    const h = harness();
    h.context.state.modal.attributes.add('data-tm-board-scope-pending');
    h.schedule(['first']);
    h.schedule(['first', 'second']);
    await flush();
    assert.deepEqual(h.calls, [], 'the read-only gateway must never be invoked');
    assert.deepEqual(h.warnings, [], 'expected view-switch protection stays silent');
    h.context.__tmClearViewSwitchPendingShell(h.context.state.modal);
    await flush();
    assert.deepEqual(h.calls.map(call => call.documentIDs), [['first', 'second']]);
    assert.deepEqual(h.warnings, []);
});

test('snapshot verification resumes rollup only after both read-only barriers have cleared', async () => {
    const h = harness();
    const preview = { docTabOrder: null };
    Object.assign(h.context, {
        activeBoardPreview: preview, isTokenCurrent: () => true, markScopeVerified() {},
        getCurrentViewMode: () => 'list',
    });
    h.context.state.__tmBoardSnapshotPreview = preview;
    h.context.state.modal.attributes.add('data-tm-board-scope-pending');
    h.schedule(['preview-doc']);
    await flush();
    h.context.__tmClearViewSwitchPendingShell(h.context.state.modal);
    await flush();
    assert.deepEqual(h.calls, []);
    vm.runInContext(finishPreview + '\nfinishBoardSnapshotRefresh();', h.context);
    await flush();
    assert.equal(h.context.state.__tmBoardSnapshotPreview, null);
    assert.deepEqual(h.calls.map(call => call.documentIDs), [['preview-doc']]);
    assert.deepEqual(h.warnings, []);
});

test('a scope becoming read-only after scheduling retains every queued document', async () => {
    const h = harness();
    h.schedule(['first']);
    h.context.state.modal.attributes.add('data-tm-board-scope-pending');
    await flush();
    assert.deepEqual(h.calls, []);
    assert.deepEqual(h.warnings, []);
    h.context.__tmClearViewSwitchPendingShell(h.context.state.modal);
    await flush();
    assert.deepEqual(h.calls.map(call => call.documentIDs), [['first']]);
});

test('a gateway read-only rejection is silent and retries after the scope unlocks', async () => {
    const h = harness();
    let blocked = true;
    h.context.__tmExecuteTaskCommandGateway = async command => {
        if (blocked) {
            h.context.state.modal.attributes.add('data-tm-board-scope-pending');
            throw h.context.__tmGetBoardSnapshotWriteError();
        }
        h.calls.push(plain(command));
    };
    h.schedule(['first']);
    await flush();
    h.schedule(['second']);
    await flush();
    assert.deepEqual(h.calls, []);
    assert.deepEqual(h.warnings, []);
    blocked = false;
    h.context.__tmClearViewSwitchPendingShell(h.context.state.modal);
    await flush();
    assert.deepEqual(h.calls.map(call => call.documentIDs), [['first', 'second']]);
});

test('a gateway rejection arriving after unlock still resumes without another refresh', async () => {
    const h = harness();
    let reject;
    h.context.__tmExecuteTaskCommandGateway = command => {
        h.calls.push(plain(command));
        if (h.calls.length === 1) return new Promise((_resolve, rejectWrite) => { reject = rejectWrite; });
        return Promise.resolve();
    };
    h.schedule(['first']);
    await flush();
    reject(Object.assign(new Error('refreshing'), { code: 'BOARD_SNAPSHOT_READ_ONLY' }));
    await flush();
    assert.deepEqual(h.calls.map(call => call.documentIDs), [['first'], ['first']]);
    assert.deepEqual(h.warnings, []);
});

test('genuine reconciliation failures remain visible and later refreshes can run', async () => {
    const h = harness();
    const failure = new Error('kernel unavailable');
    h.context.__tmExecuteTaskCommandGateway = async () => { throw failure; };
    h.schedule(['first']);
    await flush();
    assert.equal(h.warnings.length, 1);
    assert.equal(h.warnings[0][0], '[task-horizon] date-rollup-refresh-failed');
    assert.equal(h.warnings[0][1], failure);
    h.context.__tmExecuteTaskCommandGateway = async command => { h.calls.push(plain(command)); };
    h.schedule(['second']);
    await flush();
    assert.deepEqual(h.calls.map(call => call.documentIDs), [['second']]);
});
