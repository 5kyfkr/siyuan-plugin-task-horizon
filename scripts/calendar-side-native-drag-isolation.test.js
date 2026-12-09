'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'calendar-view.js'), 'utf8');
const start = source.indexOf('    function bindSideDayNativeDrop(');
const end = source.indexOf('    function bindSideDayExternalDraggable(', start);
assert.ok(start >= 0 && end > start, 'native side calendar drop binding must exist');
const bindingSource = source.slice(start, end);
assert.match(bindingSource, /document\.addEventListener\('dragover', acceptSideDayExternalDrag/, 'the sidebar must accept dragover through the shared transfer gate');
assert.match(bindingSource, /document\.addEventListener\('dragenter', acceptSideDayExternalDrag/, 'the sidebar must accept dragenter through the same gate: the prototype repaint under the pointer restarts the native drag with a fresh dragenter');

class FakeElement {
    constructor(className = '') { this.listeners = new Map(); this.className = className; this.tagName = 'DIV'; }
    addEventListener(type, handler, options = {}) {
        const entries = this.listeners.get(type) || [];
        entries.push({ handler, signal: options.signal });
        this.listeners.set(type, entries);
    }
    async emit(type, event) {
        for (const entry of this.listeners.get(type) || []) {
            if (!entry.signal?.aborted) await entry.handler(event);
        }
    }
    querySelectorAll() { return []; }
    closest(selector) {
        const classes = String(this.className || '').split(/\s+/);
        return String(selector || '').split(',').some((part) => {
            const className = part.trim().replace(/^\./, '');
            return className && classes.includes(className);
        }) ? this : null;
    }
    getBoundingClientRect() { return { left: 600, right: 900, top: 0, bottom: 800 }; }
    contains(element) { return element === this || element instanceof FakeElement; }
}

function createHarness() {
    const root = new FakeElement();
    const document = new FakeElement();
    const window = new FakeElement();
    const frames = new Map();
    const timers = new Map();
    const payload = { taskId: 'task-1', title: 'Task', durationMin: 90, durationExplicit: true };
    const fallbackPayload = { ...payload, durationMin: 60 };
    const state = { sideDay: { rootEl: root, previewKey: '' }, allowTaskPayload: true };
    const counts = { globalClears: 0, payloadReads: 0, hitTests: 0, previews: 0 };
    const previews = [];
    const drops = [];
    const previewDurations = [];
    let highlighted = true;
    let nextId = 0;
    const context = {
        state, document, window, AbortController,
        Element: FakeElement,
        HTMLElement: FakeElement,
        requestAnimationFrame(callback) { frames.set(++nextId, callback); return nextId; },
        cancelAnimationFrame(id) { frames.delete(id); },
        setInterval(callback) { timers.set(++nextId, callback); return nextId; },
        clearInterval(id) { timers.delete(id); },
        buildDraggingTaskPayload() { counts.payloadReads += 1; return state.allowTaskPayload ? (state.useFallbackDuration ? fallbackPayload : payload) : null; },
        parseTaskDropPayload() { counts.payloadReads += 1; return state.allowTaskPayload ? payload : null; },
        resolveCalendarExternalDragPointTarget(x, y, fallbackTarget) { return fallbackTarget || root; },
        resolveSideDayDropHitFromPoint(host, target, clientX, clientY) {
            counts.hitTests += 1;
            return { start: new Date(2026, 8, 8, 0, clientY), allDay: false, clientY };
        },
        renderSideDayDropPreview(host, task, hit) {
            counts.previews += 1;
            previews.push(hit.clientY);
            previewDurations.push(task.durationMin);
            state.sideDay.previewKey = String(hit.clientY);
        },
        clearSideDayDropPreview() { state.sideDay.previewKey = ''; },
        updateSideDayCalendarDragPreview(options) {
            const hit = context.resolveSideDayDropHitFromPoint(root, root, options.clientX, options.clientY);
            context.renderSideDayDropPreview(root, options.payload, hit);
        },
        calendarExternalDragPreviewController: {
            clear() {
                counts.globalClears += 1;
                highlighted = false;
                context.clearSideDayDropPreview();
            },
            resolvePayload(options) { return options.payload; },
        },
        getCalendarView() { return { type: 'timeGridDay' }; },
        async addTaskScheduleFromCalendarDropPayload(task, hit) { drops.push({ task, hit }); },
    };
    const bind = vm.runInNewContext(`(${bindingSource.trim()})`, context);
    bind(root, () => payload);
    return {
        root, document, window, state, counts, previews, previewDurations, drops, frames, timers,
        bind: () => bind(root, () => payload),
        isHighlighted: () => highlighted,
        flushFrame() {
            const callbacks = Array.from(frames.values());
            frames.clear();
            callbacks.forEach((callback) => callback());
        },
    };
}

function dragEvent(clientX, clientY, types = ['application/x-tm-task'], targetClass = 'tm-proto-time-col') {
    return {
        clientX, clientY, target: new FakeElement(targetClass),
        dataTransfer: { types },
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
    };
}

async function main() {
    const outside = createHarness();
    for (let index = 0; index < 60; index += 1) {
        const event = dragEvent(200, 200 + index);
        await outside.document.emit('dragover', event);
        await outside.document.emit('drag', event);
        assert.equal(event.defaultPrevented, false, 'the sidebar must not claim list drags');
    }
    console.log('Outside-sidebar drag counts:', outside.counts);
    assert.equal(outside.counts.globalClears, 0, 'sidebar listeners must not clear task-row or main-calendar indicators');
    assert.equal(outside.isHighlighted(), true, 'hovered task highlight must remain stable');
    assert.equal(outside.counts.payloadReads, 0, 'outside drags must not resolve task metadata');
    assert.equal(outside.counts.hitTests, 0, 'outside drags must not hit-test calendar slots');

    for (const types of [[], ['application/x-tm-task-link']]) {
        const event = dragEvent(200, 250, types);
        await outside.document.emit('dragover', event);
        assert.equal(event.defaultPrevented, false, 'protected transfers and whiteboard links outside the sidebar must stay untouched');
    }
    assert.equal(outside.counts.payloadReads, 0);
    assert.equal(outside.frames.size, 0);
    assert.equal(outside.timers.size, 0);

    const inside = createHarness();
    for (let index = 0; index < 60; index += 1) {
        const event = dragEvent(700, 200 + index);
        await inside.document.emit('dragover', event);
        await inside.root.emit('dragover', event);
        assert.equal(event.defaultPrevented, true, 'valid sidebar drops must be accepted synchronously');
    }
    assert.equal(inside.frames.size, 1, 'all native drag events in a frame must share one preview update');
    assert.equal(inside.counts.hitTests, 0, 'slot geometry must wait for the preview frame');
    inside.flushFrame();
    assert.deepEqual(inside.previews, [259], 'only the latest position must be rendered');
    assert.equal(inside.counts.hitTests, 1, 'the preview must not repeat hit-testing through the shared controller');
    console.log('Inside-sidebar drag counts after one frame:', inside.counts);

    const flicker = createHarness();
    const accepted = dragEvent(700, 320);
    await flicker.document.emit('dragover', accepted);
    assert.equal(accepted.defaultPrevented, true);
    flicker.state.allowTaskPayload = false;
    const rejected = dragEvent(700, 321, []);
    await flicker.document.emit('dragover', rejected);
    assert.equal(rejected.defaultPrevented, true, 'the current drag must retain its accepted payload when transfer data is temporarily unavailable');
    flicker.state.allowTaskPayload = true;
    const acceptedAgain = dragEvent(700, 322);
    await flicker.document.emit('dragover', acceptedAgain);
    assert.equal(acceptedAgain.defaultPrevented, true);

    const stablePayload = createHarness();
    await stablePayload.document.emit('dragover', dragEvent(700, 220));
    stablePayload.state.useFallbackDuration = true;
    const payloadReadsBeforeDrag = stablePayload.counts.payloadReads;
    await stablePayload.document.emit('drag', dragEvent(700, 333));
    stablePayload.flushFrame();
    assert.equal(stablePayload.counts.payloadReads, payloadReadsBeforeDrag, 'drag events must not rebuild the payload from a competing task snapshot');
    assert.deepEqual(stablePayload.previews, [333]);
    assert.deepEqual(stablePayload.previewDurations, [90], 'the drag preview must retain the initial manual estimate payload');

    const invalidLane = createHarness();
    const resizerDrag = dragEvent(700, 250, ['application/x-tm-task'], 'tm-calendar-side-dock-resizer');
    await invalidLane.document.emit('dragover', resizerDrag);
    assert.equal(resizerDrag.defaultPrevented, false, 'the dock resizer must not be accepted as a calendar drop lane');
    assert.equal(invalidLane.counts.payloadReads, 0, 'invalid drop lanes must be rejected before resolving task metadata');

    // The side prototype surface is repainted for every preview position, which
    // removes the node under the pointer. Chromium restarts the native drag on
    // the fresh node with dragenter; without accepting it the drop cursor flips
    // to forbidden and a release right after the repaint is rejected.
    const dragEnter = createHarness();
    const dragEnterAccepted = dragEvent(700, 260);
    await dragEnter.document.emit('dragenter', dragEnterAccepted);
    assert.equal(dragEnterAccepted.defaultPrevented, true, 'dragenter on a valid sidebar lane must accept the transfer');
    assert.equal(dragEnter.counts.payloadReads, 1, 'dragenter must resolve the drag payload once');
    assert.equal(dragEnter.counts.hitTests, 0, 'dragenter must reuse the deferred preview path');
    assert.equal(dragEnter.frames.size, 1, 'dragenter must schedule exactly one preview frame');
    assert.equal(dragEnter.counts.globalClears, 0, 'dragenter must not clear unrelated drag indicators');
    dragEnter.state.allowTaskPayload = false;
    const dragEnterAfterRepaint = dragEvent(700, 261, []);
    await dragEnter.document.emit('dragenter', dragEnterAfterRepaint);
    assert.equal(dragEnterAfterRepaint.defaultPrevented, true, 'dragenter after a repaint must keep the accepted drag payload');

    const dragEnterOutside = createHarness();
    const dragEnterOutsideEvent = dragEvent(200, 260);
    await dragEnterOutside.document.emit('dragenter', dragEnterOutsideEvent);
    assert.equal(dragEnterOutsideEvent.defaultPrevented, false, 'dragenter outside the sidebar must stay untouched');
    assert.equal(dragEnterOutside.counts.payloadReads, 0, 'dragenter outside the sidebar must not resolve task metadata');
    assert.equal(dragEnterOutside.counts.globalClears, 0, 'dragenter outside the sidebar must not clear task-row or calendar indicators');

    const dragEnterResizer = createHarness();
    const dragEnterResizerEvent = dragEvent(700, 250, ['application/x-tm-task'], 'tm-calendar-side-dock-resizer');
    await dragEnterResizer.document.emit('dragenter', dragEnterResizerEvent);
    assert.equal(dragEnterResizerEvent.defaultPrevented, false, 'the dock resizer must not accept dragenter');

    await inside.root.emit('scroll', {});
    await inside.root.emit('scroll', {});
    assert.equal(inside.frames.size, 1, 'scroll updates must coalesce');
    inside.flushFrame();
    assert.deepEqual(inside.previews, [259, 259], 'scroll must refresh the stationary drag preview');
    await inside.document.emit('dragover', dragEvent(200, 270));
    assert.equal(inside.state.sideDay.previewKey, '', 'leaving the sidebar must remove its preview');
    assert.equal(inside.isHighlighted(), true, 'leaving the sidebar must preserve task-row highlights');
    assert.equal(inside.frames.size, 0);
    assert.equal(inside.timers.size, 0);

    const drop = createHarness();
    await drop.document.emit('dragover', dragEvent(700, 300, []));
    const released = dragEvent(700, 345);
    await drop.document.emit('drop', released);
    await drop.root.emit('drop', released);
    assert.equal(drop.drops.length, 1, 'one native drop must commit exactly once');
    assert.equal(drop.drops[0].hit.clientY, 345, 'drop must resolve final coordinates, not a queued preview');
    assert.equal(drop.frames.size, 0, 'drop must cancel stale preview frames');
    assert.equal(drop.timers.size, 0, 'drop must stop preview refresh timers');
    assert.equal(drop.counts.globalClears, 0, 'drop cleanup must remain scoped to the side calendar');

    const lifecycle = createHarness();
    await lifecycle.document.emit('dragover', dragEvent(700, 400));
    lifecycle.bind();
    assert.equal(lifecycle.frames.size, 0, 'rebinding must cancel the old drag frame');
    assert.equal(lifecycle.timers.size, 0, 'rebinding must cancel the old drag timer');
    const readsBefore = lifecycle.counts.payloadReads;
    await lifecycle.document.emit('dragover', dragEvent(700, 410));
    assert.equal(lifecycle.counts.payloadReads - readsBefore, 1, 'rebinding must leave only one active document listener');
    await lifecycle.window.emit('dragend', {});
    assert.equal(lifecycle.frames.size, 0, 'drag cancellation must cancel the preview frame');
    assert.equal(lifecycle.timers.size, 0, 'drag cancellation must cancel the preview timer');
    assert.equal(lifecycle.isHighlighted(), true);

    console.log('calendar side native drag isolation tests passed');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
