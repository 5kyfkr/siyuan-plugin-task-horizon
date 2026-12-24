'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'calendar-view.js'), 'utf8');
const extract = (startMarker, endMarker) => {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    assert.ok(start >= 0 && end > start, `${startMarker} must remain inspectable`);
    return source.slice(start, end);
};

class FakeElement {
    constructor() {
        this.attributes = new Map();
        this.style = {};
        this.parentElement = null;
        this.isConnected = true;
    }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    remove() {
        this.isConnected = false;
        if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
    }
    replaceWith(next) {
        const children = this.parentElement?.children;
        if (!children) return;
        const index = children.indexOf(this);
        if (index < 0) return;
        next.parentElement = this.parentElement;
        next.isConnected = true;
        children[index] = next;
        this.isConnected = false;
        this.parentElement = null;
    }
}

class FakeRow extends FakeElement {
    constructor(weekIndex, value) {
        super();
        this.weekIndex = weekIndex;
        this.value = value;
    }
}

class FakeHolder {
    set innerHTML(markup) {
        const [weekIndex, value] = String(markup).split('|');
        this.firstElementChild = new FakeRow(Number(weekIndex), value);
    }
}

const callbacks = new Map();
let nextRafId = 0;
let clockValue = 0;
const fakeDocument = { createElement: () => new FakeHolder() };
const context = vm.createContext({
    Date,
    Map,
    Set,
    WeakMap,
    HTMLElement: FakeElement,
    Element: FakeElement,
    FakeRow,
    callbacks,
    document: fakeDocument,
    performance: { now: () => (clockValue += 0.1) },
    requestAnimationFrame(callback) {
        const id = ++nextRafId;
        callbacks.set(id, callback);
        return id;
    },
    cancelAnimationFrame(id) { callbacks.delete(id); },
});

vm.runInContext([
    extract('        let prototypeMonthFrame = null;', '        let prototypeMonthScrollEndTimer ='),
    `const calendar = { type: 'dayGridMonth' }; const getCalendarView = () => calendar;`,
    `let prototypeMonthVirtualRows = new Map();`,
    `let prototypeMonthVirtualCanvas;`,
    `let prototypeMonthPendingScrollRestore = null;`,
    `let prototypeMonthVirtualRenderRevision = 1;`,
    `let prototypeMonthVirtualRenderContextKey = 'ctx';`,
    `const prototypeMonthVirtualRowRevisions = new WeakMap();`,
    `let prototypeMonthVirtualEvents = [];`,
    `let prototypeMonthVirtualWeekEventIndex = null;`,
    `let prototypeMonthVirtualWeekEventIndexSource = null;`,
    `let prototypeMonthVirtualWeekEventIndexGeometryKey = '';`,
    `const prototypeSurface = { style: { getPropertyValue: () => '' } };`,
    `const prototypeEventDrag = null;`,
    `const isMobileDevice = false;`,
    `const geometry = { rowHeight: 100, totalWeeks: 80, geometryKey: 'test' };`,
    `const scroller = new HTMLElement(); Object.assign(scroller, { scrollTop: 500, clientHeight: 100, scrollHeight: 10000, querySelector: () => ({ getBoundingClientRect: () => ({ height: 0 }) }) });`,
    `const canvas = new HTMLElement(); Object.assign(canvas, { children: [], appendChild(row) { row.parentElement = this; this.children.push(row); } }); prototypeMonthVirtualCanvas = canvas;`,
    `let eventValue = 'old';`,
    `let rowBuilds = 0;`,
    `let changedWeekIndexes = new Set();`,
    `let syncReasons = [];`,
    `let selectedStateScopes = [];`,
    `let settingsReads = 0; const getSettings = () => ({ version: ++settingsReads });`,
    `const getPrototypeMonthCanvasGeometry = (settings) => { if (settings.version !== settingsReads) throw Error('stale geometry settings'); return geometry; };`,
    `const applyPrototypeMonthCanvasGeometry = () => false;`,
    `const restorePrototypeMonthPendingScroll = () => {};`,
    `const getPrototypeMonthVirtualRowRenderContextKey = () => 'ctx';`,
    `const getPrototypeMonthVirtualWeekEvents = () => [];`,
    `const getPrototypeMonthVirtualRowRenderKey = (_geometry, weekIndex) => 'ctx||' + weekIndex + '=' + (changedWeekIndexes.has(weekIndex) ? eventValue : 'stable');`,
    `const getPrototypeMonthVirtualRowRevisions = () => prototypeMonthVirtualRenderRevision;`,
    `const getPrototypeMonthWeekDate = (_geometry, index) => new Date(2026, 0, 1 + index * 7);`,
    `const protoAddDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);`,
    `const getPrototypeMonthFixedCapacity = () => 3;`,
    `const buildPrototypeMonthWeekRowMarkup = (_geometry, index, settings) => { if (settings.version !== settingsReads) throw Error('stale markup settings'); rowBuilds += 1; return index + '|' + (changedWeekIndexes.has(index) ? eventValue : 'stable'); };`,
    `const getPrototypeMonthVirtualEvents = () => prototypeMonthVirtualEvents;`,
    `const getPrototypeMonthVirtualRenderRevision = () => prototypeMonthVirtualRenderRevision;`,
    `const applyPrototypeSelectedEventState = (scope) => { selectedStateScopes.push(scope); }; const syncPrototypeDragElement = () => {}; const syncPrototypeDayPanelDragGeometry = () => {};`,
    `const getPrototypeMonthWeekEventsForTest = getPrototypeMonthVirtualWeekEvents;`,
    `const setPrototypeMonthVirtualEvents = (events) => { prototypeMonthVirtualEvents = events; prototypeMonthVirtualWeekEventIndex = null; prototypeMonthVirtualWeekEventIndexSource = null; prototypeMonthVirtualWeekEventIndexGeometryKey = ''; prototypeMonthVirtualRenderRevision += 1; };`,
    `const setPrototypeMonthVirtualRenderRevision = (value) => { prototypeMonthVirtualRenderRevision = value; };`,
    extract('        const markPrototypeMonthVirtualRowRenderKey =', '        // One bounded background retry'),
    extract('        const schedulePrototypeMonthFrame =', '        const getPrototypeMonthScrollCueDate ='),
    `const syncPrototypeMonthScrollAnchor = (target, rebuild) => syncPrototypeMonthVirtualWindow(target, { reason: 'scroll-sync', rebuild, skipCoverage: true });`,
    `const seedRows = (indexes) => { for (const index of indexes) { const row = new FakeRow(index, 'stable'); row.setAttribute('data-tm-proto-month-row-render-key', 'ctx||' + index + '=' + (changedWeekIndexes.has(index) ? 'old' : 'stable')); prototypeMonthVirtualRowRevisions.set(row, prototypeMonthVirtualRenderRevision); canvas.appendChild(row); prototypeMonthVirtualRows.set(index, row); } };`,
    `const getRow = (index) => prototypeMonthVirtualRows.get(index);`,
    `const getRevision = (row) => prototypeMonthVirtualRowRevisions.get(row);`,
    `const getCurrentRevision = () => prototypeMonthVirtualRenderRevision;`,
    `const getPendingRaf = () => prototypeMonthFrame?.id || 0;`,
    `const runRaf = () => { const id = getPendingRaf(); const callback = callbacks.get(id); callbacks.delete(id); if (callback) callback(); };`,
    `globalThis.queueScroll = () => schedulePrototypeMonthScrollSync(scroller);`,
    `globalThis.countSettingsReads = () => settingsReads;`,
    `const disconnectScroller = () => { scroller.isConnected = false; };`,
    `const reconnectScroller = () => { scroller.isConnected = true; };`,
    `const scrollTo = (top) => { scroller.scrollTop = top; };`,
    `const updateEvent = (value, changed = changedWeekIndexes) => { eventValue = value; changedWeekIndexes = changed; setPrototypeMonthVirtualEvents([{ id: value }]); };`,
    `const syncWindow = (reason) => { syncReasons.push(reason); return syncPrototypeMonthVirtualWindow(scroller, { reason, skipCoverage: true }); };`,
    `globalThis.testApi = { seedRows, getRow, getRevision, getCurrentRevision, getPendingRaf, runRaf, disconnectScroller, reconnectScroller, scrollTo, updateEvent, syncWindow, get rowBuilds() { return rowBuilds; }, get syncReasons() { return syncReasons; }, get selectedStateScopes() { return selectedStateScopes; }, get rows() { return prototypeMonthVirtualRows; } };`,
].join('\n'), context);

const api = context.testApi;
api.seedRows([4, 5, 6, 7, 8, 9, 10, 15]);
const stableRow = api.getRow(7);
const firstChangedRow = api.getRow(5);
api.updateEvent('first', new Set([4, 5, 6, 15]));
api.syncWindow('partial-refresh-month');
assert.equal(api.rowBuilds, 0, 'partial refresh must not build row markup synchronously');
assert.equal(api.getRow(5), firstChangedRow, 'partial refresh must preserve rows until its RAF executes');
assert.ok(api.getPendingRaf(), 'partial refresh must schedule background row work');

api.updateEvent('latest', new Set([4, 5, 6, 15]));
context.queueScroll();
context.queueScroll();
assert.equal(callbacks.size, 1, 'scroll and queued row work share a frame');
const readsBeforeFrame = context.countSettingsReads();
api.runRaf();
assert.equal(context.countSettingsReads() - readsBeforeFrame, 1, 'the merged frame must only read settings once');
assert.equal(api.rowBuilds, 1, 'merging a scroll must preserve the background row budget');
let frames = 0;
while (api.getPendingRaf() && frames < 30) {
    const buildsBeforeFrame = api.rowBuilds;
    api.runRaf();
    assert.ok(api.rowBuilds - buildsBeforeFrame <= 1, 'each background frame must limit row creation and replacement together');
    frames += 1;
}
assert.ok(frames > 1, 'background rebuild should spread work across bounded frames');
assert.ok(api.rowBuilds >= 3, 'the rebuild must create buffered rows and replace changed rows');
assert.ok(api.selectedStateScopes.length > 0, 'rebuilt rows must apply selected-event state');
assert.ok(api.selectedStateScopes.every((scope) => scope instanceof FakeRow), 'single-row background rebuilds must scope selected-state work to the changed row');
assert.equal(api.getRow(7), stableRow, 'unchanged retained rows must keep DOM identity');
assert.equal(api.getRow(5).value, 'latest', 'multiple pending updates must converge to the latest event snapshot');
assert.equal(api.getRow(6).value, 'latest', 'each changed visible row must converge to the latest event snapshot');
assert.equal(api.getRevision(api.getRow(5)), api.getCurrentRevision(), 'rebuilt row must carry the current revision');
assert.notEqual(api.getRevision(api.getRow(15)), api.getCurrentRevision());
api.syncWindow('scroll-sync');
assert.equal(api.getPendingRaf(), 0, 'offscreen stale rows alone should not schedule empty frames');

// Row 15 remains just outside the background build window and inside the
// retained DOM range, so scrolling to it must still detect its stale revision.
api.scrollTo(1500);
api.syncWindow('scroll-sync');
assert.ok(api.getPendingRaf(), 'scrolling to a retained stale row must schedule validation');
let retainedFrames = 0;
while (api.getPendingRaf() && retainedFrames < 30) {
    const buildsBeforeFrame = api.rowBuilds;
    api.runRaf();
    assert.ok(api.rowBuilds - buildsBeforeFrame <= 1, 'retained-row background work must also stay bounded');
    retainedFrames += 1;
}
assert.equal(api.getRow(15).value, 'latest', 'retained stale rows must update when they re-enter the viewport');

api.updateEvent('detached', new Set([15]));
api.scrollTo(1500);
api.syncWindow('partial-refresh-month');
assert.ok(api.getPendingRaf());
api.disconnectScroller();
api.runRaf();
assert.equal(api.getPendingRaf(), 0, 'detached scrollers must release the pending RAF handle');
api.reconnectScroller();
api.syncWindow('scroll-sync');
assert.ok(api.getPendingRaf(), 'reattached stale rows must schedule a new refresh');
while (api.getPendingRaf() && retainedFrames < 60) {
    const buildsBeforeFrame = api.rowBuilds;
    api.runRaf();
    assert.ok(api.rowBuilds - buildsBeforeFrame <= 1, 'reattached-row work must remain bounded');
    retainedFrames += 1;
}
assert.equal(api.getRow(15).value, 'detached', 'work canceled during detachment must still converge after reattachment');

context.queueScroll();
api.updateEvent('jump', new Set([15, 50, 51]));
api.syncWindow('partial-refresh-month');
api.scrollTo(5000);
assert.equal(callbacks.size, 1, 'a pending scroll should also absorb later rebuilds');
api.runRaf();
for (const index of [49, 50, 51]) {
    assert.ok(api.getRow(index), 'fast jumps must fill all missing viewport rows in the scroll frame');
}
assert.equal(api.getRow(50).value, 'jump');
assert.equal(api.getRow(51).value, 'jump');
assert.ok(api.syncReasons.includes('scroll-sync'), 'scroll synchronization should remain observable through behavior');

console.log('calendar month virtual row rebuild tests passed');
