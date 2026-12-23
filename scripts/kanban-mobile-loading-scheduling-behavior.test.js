'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const stateRuntime = fs.readFileSync(path.join(root, 'src/task-horizon/main/21-view-render-state.js'), 'utf8');

class FakeElement {
    constructor() {
        this.classList = { contains: () => false };
        this._query = new Map();
    }
    querySelector(selector) {
        return this._query.get(selector) || null;
    }
    querySelectorAll() {
        return [];
    }
    getBoundingClientRect() {
        return { left: 0, right: 390, top: 0, bottom: 800, width: 390, height: 800 };
    }
    getAttribute() {
        return '';
    }
}

function createHarness(options = {}) {
    const timers = new Map();
    let timerId = 0;
    const tasks = Array.from({ length: 40 }, (_, index) => ({ id: 'task-' + index }));
    const body = new FakeElement();
    const column = new FakeElement();
    const columnBody = new FakeElement();
    columnBody.clientHeight = 600;
    columnBody.scrollHeight = 1000;
    columnBody.scrollTop = 300;
    columnBody.hidden = false;
    column.getAttribute = () => 'status:todo';
    column.querySelector = () => columnBody;
    column.querySelectorAll = () => [];
    column.getBoundingClientRect = () => ({ left: 0, right: 390, top: 0, bottom: 800, width: 390, height: 800 });
    body.querySelector = selector => selector === '.tm-body.tm-body--kanban' ? body : null;
    body.querySelectorAll = () => [column];
    body.getBoundingClientRect = () => ({ left: 0, right: 390, top: 0, bottom: 800, width: 390, height: 800 });
    const modal = new FakeElement();
    modal.querySelector = selector => selector === '.tm-body.tm-body--kanban' ? body : null;
    let loadCount = 0;
    const wait = { value: options.waitMs || 0 };
    const context = vm.createContext({
        console,
        Element: FakeElement,
        HTMLElement: FakeElement,
        Date,
        setTimeout: (callback, ms) => {
            const id = ++timerId;
            timers.set(id, { callback, ms });
            return id;
        },
        clearTimeout: id => { timers.delete(id); },
        __tmIsMobileDevice: () => false,
        __tmIsRuntimeMobileClient: () => false,
        __tmHostUsesMobileUI: () => false,
        __tmGetHighPriorityInteractionWaitMs: () => wait.value,
        SettingsStore: { data: { currentGroupId: 'all', collapseStateUpdatedAt: 0 } },
        state: {
            viewMode: 'kanban',
            viewModeInitialized: true,
            filteredTasks: tasks,
            taskTree: [{ id: 'doc-one', tasks }],
            flatTasks: Object.fromEntries(tasks.map(task => [task.id, task])),
            activeDocId: 'all',
            openToken: 1,
            modal,
            isRefreshing: false,
        },
    });
    vm.runInContext(stateRuntime + '\nthis.__tmScheduleKanbanProgressiveViewportCheck = __tmScheduleKanbanProgressiveViewportCheck;', context);
    const job = context.__tmStartProgressiveViewRender('kanban');
    assert.ok(job, 'large kanban boards must create a progressive job');
    let loaded = 10;
    context.__tmRegisterKanbanProgressiveColumn(job, {
        key: 'status:todo',
        loaded: true,
        loadNextBatch: () => {
            loadCount += 1;
            loaded += 10;
            return { done: loaded >= 40 };
        },
    });
    const flushNext = () => {
        const next = timers.entries().next().value;
        assert.ok(next, 'an expected loading check must be scheduled');
        timers.delete(next[0]);
        next[1].callback();
    };
    return { context, job, body, column, columnBody, timers, wait, flushNext, loads: () => loadCount };
}

const waitHarness = createHarness({ waitMs: 500 });
waitHarness.context.__tmScheduleKanbanProgressiveViewportCheck(waitHarness.job, 0);
waitHarness.flushNext();
assert.equal(waitHarness.loads(), 0, 'the touch-end wait protects an untouched tail');
waitHarness.job.userScrollAt = Date.now();
waitHarness.flushNext();
assert.equal(waitHarness.loads(), 1, 'a recent user scroll may append near the tail despite the wait');
waitHarness.context.__tmCancelProgressiveViewRender();
assert.equal(waitHarness.timers.size, 0, 'cancelling must clear both the loading and layout timers');

// A neighbouring column can be prefetched before the two layout callbacks finish.
const pending = createHarness();
pending.column.getBoundingClientRect = () => ({ left: 400, right: 790, width: 390, height: 800 });
pending.job.columns[0].loaded = false;
pending.context.__tmScheduleKanbanProgressiveViewportCheck(pending.job, 0);
pending.flushNext();
assert.equal(pending.loads(), 1, 'a neighbour within the prefetch margin loads its initial batch');
assert.equal(pending.job.columns[0].loaded, true);
pending.flushNext();
assert.equal(pending.loads(), 2, 'continuation work keeps loading in bounded batches');
pending.context.__tmCancelProgressiveViewRender();

const motionHarness = createHarness({ waitMs: 500 });
let motionLayoutReads = 0;
const originalQueryAll = motionHarness.body.querySelectorAll;
motionHarness.body.querySelectorAll = (...args) => {
    motionLayoutReads += 1;
    return originalQueryAll(...args);
};
const originalColumnRect = motionHarness.column.getBoundingClientRect;
motionHarness.column.getBoundingClientRect = (...args) => {
    motionLayoutReads += 1;
    return originalColumnRect(...args);
};
motionHarness.body.__tmKanbanSnapPanActive = true;
motionHarness.job.userScrollAt = Date.now();
motionHarness.context.__tmScheduleKanbanProgressiveViewportCheck(motionHarness.job, 0);
motionHarness.flushNext();
assert.equal(motionHarness.loads(), 0, 'horizontal pan motion must defer card loading');
assert.equal(motionLayoutReads, 0, 'horizontal motion must skip column scanning and geometry reads');
motionHarness.body.__tmKanbanSnapPanActive = false;
motionHarness.flushNext();
assert.equal(motionHarness.loads(), 1, 'loading resumes after the horizontal motion even while the touch-end wait is active');
const layoutTimers = Array.from(motionHarness.timers.values()).filter(timer => timer.ms >= 180);
assert.equal(layoutTimers.length, 1, 'a successful visible batch must schedule a post-layout recheck');
assert.ok(motionHarness.job.viewportLayoutTimer > 0, 'the layout recheck must be owned by the active viewport job');
motionHarness.context.__tmCancelProgressiveViewRender();
assert.equal(motionHarness.timers.size, 0, 'layout rechecks must be cleaned with the viewport job');

console.log('kanban mobile loading scheduling behavior tests passed');
