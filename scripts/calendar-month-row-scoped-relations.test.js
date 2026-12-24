'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'calendar-view.js'), 'utf8');
const start = source.indexOf('    function calendarTomatoRelationTarget(');
const end = source.indexOf('    function highlightCalendarTomatoRelations(', start);
assert.ok(start >= 0 && end > start, 'tomato relation helpers must remain inspectable');

class FakeElement {
    constructor({ eventId = '', dayKey = '', classes = [] } = {}) {
        this.attributes = new Map();
        this.children = [];
        this.parentElement = null;
        this.isConnected = true;
        this.dayKey = dayKey;
        this.classNames = new Set(classes);
        this.classList = {
            add: (name) => this.classNames.add(name),
            remove: (name) => this.classNames.delete(name),
            contains: (name) => this.classNames.has(name),
            toggle: (name, force) => {
                const enabled = force === undefined ? !this.classNames.has(name) : !!force;
                if (enabled) this.classNames.add(name);
                else this.classNames.delete(name);
                return enabled;
            },
        };
        if (eventId) this.attributes.set('data-tm-proto-event', eventId);
        if (dayKey) this.attributes.set('data-tm-proto-day', dayKey);
    }

    append(child) {
        child.parentElement = this;
        this.children.push(child);
        return child;
    }

    getAttribute(name) { return this.attributes.get(name) ?? null; }
    closest(selector) {
        if (selector === '[data-tm-proto-day]') {
            for (let node = this; node; node = node.parentElement) {
                if (node.dayKey) return node;
            }
        }
        if (selector === '[data-tm-proto-event]') {
            for (let node = this; node; node = node.parentElement) {
                if (node.getAttribute('data-tm-proto-event')) return node;
            }
        }
        return null;
    }

    contains(target) {
        for (let node = target; node; node = node.parentElement) if (node === this) return true;
        return false;
    }

    querySelectorAll(selector) {
        const result = [];
        const visit = (node) => {
            for (const child of node.children) {
                const isEvent = !!child.getAttribute('data-tm-proto-event');
                const selectedOnly = selector.includes('tm-proto-event--resize-selected');
                if (isEvent && (!selectedOnly || child.classList.contains('tm-proto-event--resize-selected'))) result.push(child);
                visit(child);
            }
        };
        visit(this);
        return result;
    }

    disconnect() {
        this.isConnected = false;
        if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
        this.parentElement = null;
    }
}

const document = { activeElement: new FakeElement() };
const state = { __tmPrototypeEventPopover: null };
const context = vm.createContext({
    Date,
    Element: FakeElement,
    document,
    state,
    formatDateKey: () => '',
    getCalendarEventById: (calendar, id) => calendar.get(String(id || '')),
});
vm.runInContext(`${source.slice(start, end)}\nglobalThis.refreshRelations = refreshCalendarTomatoRelations;`, context);

const makeEvent = (id, taskId, sourceName) => ({
    id,
    extendedProps: { taskBlockId: taskId, __tmSource: sourceName, mode: 'focus' },
});
const makeNode = (event, dayKey, classes = []) => {
    const node = new FakeElement({ eventId: event.id, dayKey, classes });
    return node;
};
const runRefresh = (surface, calendar, relations, scope) => {
    surface.__tmTomatoRelations = relations;
    context.refreshRelations(surface, calendar, scope);
};

const hoveredEvent = makeEvent('hovered-tomato', 'task-1', 'tomato');
const relatedEvent = makeEvent('related-schedule', 'task-1', 'schedule');
const unrelatedEvent = makeEvent('unrelated-schedule', 'task-2', 'schedule');
const dayKey = '2026-12-24';
const calendar = new Map([
    [hoveredEvent.id, hoveredEvent],
    [relatedEvent.id, relatedEvent],
    [unrelatedEvent.id, unrelatedEvent],
]);

{
    const surface = new FakeElement();
    const retainedRow = surface.append(new FakeElement());
    const changedRow = surface.append(new FakeElement());
    const hoveredNode = retainedRow.append(makeNode(hoveredEvent, dayKey));
    const retainedUnrelatedNode = retainedRow.append(makeNode(unrelatedEvent, dayKey, ['tm-proto-tomato-related']));
    const changedRelatedNode = changedRow.append(makeNode(relatedEvent, dayKey));
    const relations = { hovered: { eventId: hoveredEvent.id, taskId: 'task-1', dayKey, source: 'tomato' }, hoveredNode, selectedDay: '' };

    runRefresh(surface, calendar, relations, changedRow);

    assert.equal(changedRelatedNode.classList.contains('tm-proto-tomato-related'), true, 'the changed row must receive current relation highlighting');
    assert.equal(retainedUnrelatedNode.classList.contains('tm-proto-tomato-related'), true, 'a scoped refresh must leave other rows untouched');
}

{
    const surface = new FakeElement();
    const oldRow = surface.append(new FakeElement());
    const changedRow = surface.append(new FakeElement());
    const oldHoveredNode = oldRow.append(makeNode(hoveredEvent, dayKey));
    const replacementHoveredNode = changedRow.append(makeNode(hoveredEvent, dayKey));
    const relations = { hovered: { eventId: hoveredEvent.id, taskId: 'task-1', dayKey, source: 'tomato' }, hoveredNode: oldHoveredNode, selectedDay: '' };
    oldHoveredNode.disconnect();

    runRefresh(surface, calendar, relations, changedRow);

    assert.equal(relations.hoveredNode, replacementHoveredNode, 'a replaced hovered event must reconnect its hover anchor');
    assert.equal(relations.hovered?.eventId, hoveredEvent.id, 'a replaced hovered event must retain relation state');
}

{
    const surface = new FakeElement();
    const retainedRow = surface.append(new FakeElement());
    const changedRow = surface.append(new FakeElement());
    const oldHoveredNode = retainedRow.append(makeNode(hoveredEvent, dayKey));
    const staleRelatedNode = retainedRow.append(makeNode(relatedEvent, dayKey, ['tm-proto-tomato-related']));
    changedRow.append(makeNode(unrelatedEvent, dayKey));
    const relations = { hovered: { eventId: hoveredEvent.id, taskId: 'task-1', dayKey, source: 'tomato' }, hoveredNode: oldHoveredNode, selectedDay: '' };
    oldHoveredNode.disconnect();

    runRefresh(surface, calendar, relations, changedRow);

    assert.equal(relations.hovered, null, 'a removed hovered event must clear its relation state');
    assert.equal(staleRelatedNode.classList.contains('tm-proto-tomato-related'), false, 'removing the hovered event must clear stale highlighting on retained rows');
}

console.log('calendar month row-scoped relation tests passed');
