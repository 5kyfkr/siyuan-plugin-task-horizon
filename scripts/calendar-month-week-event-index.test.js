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

const context = {
    Date,
    Map,
    Set,
    parseDateOnly: (value) => new Date(`${String(value).slice(0, 10)}T00:00:00`),
    formatDateKey: (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
};
vm.runInNewContext([
    extract('    function resolveSharedPrototypeEventEnd(', '    function resolveSharedPrototypeEventStart('),
    extract('        const protoSafeDate =', '        const protoTimeMinutes ='),
    extract('        const protoRangeEventBounds =', '        const protoRangeEvents ='),
    extract('        const protoEventEnd =', '        const protoIsSpanEvent ='),
    extract('        const protoRangeEvents =', '        const protoEventEnd ='),
    extract('        const getPrototypeMonthWeekStart =', '        const getPrototypeMonthRowHeight ='),
    extract('        const getPrototypeMonthWeekIndex =', '        const getPrototypeMonthGeometryFromKey ='),
    'const PROTO_MONTH_WEEK_MS = 7 * 86400000;',
    "let prototypeMonthVirtualEvents = []; let prototypeMonthVirtualWeekEventIndex = null; let prototypeMonthVirtualWeekEventIndexSource = null; let prototypeMonthVirtualWeekEventIndexGeometryKey = ''; let prototypeMonthVirtualRenderRevision = 0;",
    extract('        const setPrototypeMonthVirtualEvents =', '        const getPrototypeMonthVirtualWeekEvents ='),
    extract('        const getPrototypeMonthVirtualWeekEvents =', '        const buildPrototypeMonthWeekRowMarkup ='),
    'globalThis.setEvents = setPrototypeMonthVirtualEvents;',
    'globalThis.getWeekEvents = getPrototypeMonthVirtualWeekEvents;',
    'globalThis.getWeekEventIndex = () => prototypeMonthVirtualWeekEventIndex;',
    'globalThis.getWeekIndex = getPrototypeMonthWeekIndex;',
    'globalThis.getGeometry = (firstDay) => { const epochStart = getPrototypeMonthWeekStart(new Date(1970, 0, 1), firstDay); const epochEnd = getPrototypeMonthWeekStart(new Date(2101, 0, 1), firstDay); return { firstDay, epochStart, totalWeeks: Math.round((epochEnd.getTime() - epochStart.getTime()) / PROTO_MONTH_WEEK_MS), geometryKey: `${firstDay}:130` }; };',
    'globalThis.getDirectWeekEvents = (events, geometry, weekIndex) => { const start = protoAddDays(geometry.epochStart, weekIndex * 7); return protoRangeEvents(events, start, protoAddDays(start, 7)); };',
].join('\n'), context);

const date = (value) => new Date(`${value}T00:00:00`);
const events = [
    { id: 'one-day', start: date('2026-09-08'), end: date('2026-09-09'), allDay: true, extendedProps: {} },
    { id: 'cross-week', start: date('2026-09-06'), end: date('2026-09-16'), allDay: true, extendedProps: {} },
    { id: 'exclusive-boundary', start: date('2026-09-13'), end: date('2026-09-14'), allDay: true, extendedProps: {} },
    { id: 'timed-overnight', start: new Date('2026-09-13T23:30:00'), end: new Date('2026-09-14T00:30:00'), allDay: false, extendedProps: {} },
    { id: 'configured-end', start: date('2026-09-20'), end: null, allDay: true, extendedProps: { endExclusive: '2026-09-23' } },
    { id: 'before-epoch', start: date('1969-12-20'), end: date('1969-12-22'), allDay: true, extendedProps: {} },
    { id: 'after-canvas', start: date('2101-01-02'), end: date('2101-01-04'), allDay: true, extendedProps: {} },
    { id: 'dst-boundary', start: date('2026-03-07'), end: date('2026-03-10'), allDay: true, extendedProps: {} },
];

for (const firstDay of [0, 1]) {
    const geometry = context.getGeometry(firstDay);
    context.setEvents(events);
    for (let weekIndex = 0; weekIndex < geometry.totalWeeks; weekIndex += 1) {
        const indexed = context.getWeekEvents(geometry, weekIndex);
        const direct = context.getDirectWeekEvents(events, geometry, weekIndex);
        assert.equal(
            indexed.map((event) => event.id).join('|'),
            direct.map((event) => event.id).join('|'),
            `indexed events must preserve overlap and source order for firstDay=${firstDay}, week=${weekIndex}`,
        );
    }
}

const reuseGeometry = context.getGeometry(1);
context.setEvents(events);
context.getWeekEvents(reuseGeometry, context.getWeekIndex(reuseGeometry, date('2026-09-08')));
const originalIndex = context.getWeekEventIndex();
context.setEvents(events.slice());
assert.equal(context.getWeekEventIndex(), null, 'new event collections must invalidate buckets without scanning every event for reuse');
context.getWeekEvents(reuseGeometry, context.getWeekIndex(reuseGeometry, date('2026-09-08')));
assert.notEqual(context.getWeekEventIndex(), originalIndex, 'invalidated buckets must rebuild for a fresh event collection');

events[0].title = 'Updated title';
context.setEvents(events.slice());
assert.equal(context.getWeekEventIndex(), null, 'event edits must invalidate the week index');
context.getWeekEvents(reuseGeometry, context.getWeekIndex(reuseGeometry, date('2026-09-08')));
const titleUpdatedIndex = context.getWeekEventIndex();
assert.notEqual(titleUpdatedIndex, originalIndex, 'event edits must rebuild week buckets before use');

events[0].start = date('2026-10-06');
context.setEvents(events.slice());
assert.equal(context.getWeekEventIndex(), null, 'mutated event ranges must invalidate the week index');
const movedWeek = context.getWeekIndex(reuseGeometry, date('2026-10-06'));
assert.ok(context.getWeekEvents(reuseGeometry, movedWeek).some((event) => event.id === 'one-day'), 'a moved event must enter its new week bucket');
assert.ok(!context.getWeekEvents(reuseGeometry, context.getWeekIndex(reuseGeometry, date('2026-09-08'))).some((event) => event.id === 'one-day'), 'a moved event must leave its former week bucket');

const movedIndex = context.getWeekEventIndex();
const replacementEvents = events.slice();
replacementEvents[0] = { ...events[0], title: 'Replacement event' };
context.setEvents(replacementEvents);
assert.equal(context.getWeekEventIndex(), null, 'replacing an event object must invalidate buckets even when its range is unchanged');
context.getWeekEvents(reuseGeometry, movedWeek);
assert.notEqual(context.getWeekEventIndex(), movedIndex, 'replacement event buckets must be rebuilt');

context.setEvents(replacementEvents.slice(1));
assert.equal(context.getWeekEventIndex(), null, 'removing an event must invalidate week buckets');

console.log('calendar month week event index tests passed (13,670 week windows)');
