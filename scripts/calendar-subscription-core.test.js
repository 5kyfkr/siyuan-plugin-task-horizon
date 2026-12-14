'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const core = require(path.resolve(__dirname, '..', 'calendar-subscription-core.js'));

assert.equal(core.escapeText('a,b;c\\d\nnext'), 'a\\,b\\;c\\\\d\\nnext');

const folded = core.foldLine(`SUMMARY:${'日程标题'.repeat(40)}`);
const foldedLines = folded.split('\r\n');
assert.ok(foldedLines.length > 1, 'long UTF-8 lines must be folded');
for (const line of foldedLines) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `physical line exceeds 75 octets: ${Buffer.byteLength(line, 'utf8')}`);
}
assert.ok(foldedLines.slice(1).every((line) => line.startsWith(' ')), 'continuation lines must start with one space');

const generatedAt = Date.UTC(2026, 6, 24, 12, 0, 0);
const empty = core.serializeCalendar({ generatedAt, events: [] });
assert.match(empty, /X-WR-CALNAME:任务管理器\r\n/);
assert.doesNotMatch(empty, /\r\nMETHOD:/, 'subscription feeds must not declare an incomplete iTIP method');
const timed = core.serializeCalendar({
    calendarName: '任务,日历',
    generatedAt,
    events: [{
        uidSeed: 'schedule:s1:100',
        source: 'schedule',
        title: '评审;会议',
        description: '备注第一行\n备注,第二行;\\第三行',
        startAt: Date.UTC(2026, 6, 25, 1, 0, 0),
        endAt: Date.UTC(2026, 6, 25, 2, 0, 0),
        alarm: { trigger: '-PT15M' },
    }],
});
assert.ok(timed.endsWith('\r\n'));
assert.equal(timed.replaceAll('\r\n', '').includes('\n'), false, 'ICS output must not contain bare LF');
assert.match(timed, /X-WR-CALNAME:任务\\,日历\r\n/);
assert.match(timed, /X-WR-TIMEZONE:Asia\/Shanghai\r\n/);
assert.match(timed, /BEGIN:VTIMEZONE\r\nTZID:Asia\/Shanghai\r\n/);
assert.match(timed, /DTSTAMP:20260724T120000Z/);
assert.match(timed, /DTSTART;TZID=Asia\/Shanghai:20260725T090000/);
assert.match(timed, /DTEND;TZID=Asia\/Shanghai:20260725T100000/);
assert.doesNotMatch(timed, /DTSTART:.*Z|DTEND:.*Z/, 'event times must not be serialized as UTC');
assert.match(timed, /TRIGGER:-PT15M/);
assert.match(timed, /SUMMARY:评审\\;会议/);
assert.match(timed, /DESCRIPTION:备注第一行\\n备注\\,第二行\\;\\\\第三行/);

const pointInTime = core.serializeCalendar({
    generatedAt,
    events: [{
        uidSeed: 'tomato:t1:100',
        source: 'tomato',
        title: '任务提醒',
        startAt: Date.UTC(2026, 6, 25, 3, 0, 0),
        alarm: { trigger: 'PT0M' },
    }],
});
assert.match(pointInTime, /DTSTART;TZID=Asia\/Shanghai:20260725T110000\r\nDTEND;TZID=Asia\/Shanghai:20260725T110100/);
assert.match(pointInTime, /TRIGGER:PT0M/);

const allDay = core.serializeCalendar({
    generatedAt,
    events: [{
        uidSeed: 'schedule:s2:200',
        source: 'schedule',
        title: '全天日程',
        allDay: true,
        startDate: '2026-07-25',
        endDate: '2026-07-27',
        alarm: { absoluteAt: Date.UTC(2026, 6, 25, 1, 0, 0) },
    }],
});
assert.match(allDay, /DTSTART;VALUE=DATE:20260725/);
assert.match(allDay, /DTEND;VALUE=DATE:20260727/);
assert.match(allDay, /TRIGGER;VALUE=DATE-TIME:20260725T010000Z/);

const taskDate = core.serializeCalendar({
    generatedAt,
    events: [{
        uidSeed: 'task-date:t1',
        source: 'task',
        title: '任务日期',
        allDay: true,
        startDate: '2026-07-25',
        endDate: '2026-07-28',
        completed: true,
    }],
});
assert.match(taskDate, /DTSTART;VALUE=DATE:20260725\r\nDTEND;VALUE=DATE:20260728/);
assert.match(taskDate, /CATEGORIES:Task Horizon,Task Date/);
assert.match(taskDate, /X-TASK-HORIZON-SOURCE:TASK/);
assert.match(taskDate, /X-TASK-HORIZON-COMPLETED:TRUE/);
assert.doesNotMatch(taskDate, /BEGIN:VALARM/);

const customHoliday = core.serializeCalendar({
    generatedAt,
    events: [{
        uidSeed: 'custom-holiday:2026-10-01',
        source: 'holiday',
        title: '国庆节',
        allDay: true,
        startDate: '2026-10-01',
        endDate: '2026-10-02',
    }],
});
assert.match(customHoliday, /DTSTART;VALUE=DATE:20261001\r\nDTEND;VALUE=DATE:20261002/);
assert.match(customHoliday, /CATEGORIES:Task Horizon,Custom Holiday/);
assert.match(customHoliday, /X-TASK-HORIZON-SOURCE:HOLIDAY/);
assert.doesNotMatch(customHoliday, /BEGIN:VALARM/);

const completed = core.serializeCalendar({
    generatedAt,
    events: [{
        uidSeed: 'schedule:s3:300',
        source: 'schedule',
        title: '已完成',
        startAt: Date.UTC(2026, 6, 25, 3, 0, 0),
        completed: true,
        alarm: { trigger: 'PT0M' },
    }],
});
assert.match(completed, /X-TASK-HORIZON-COMPLETED:TRUE/);
assert.doesNotMatch(completed, /BEGIN:VALARM/);

const firstUid = timed.match(/UID:([^\r]+)/)?.[1];
const secondUid = core.serializeCalendar({
    generatedAt: generatedAt + 60000,
    events: [{
        uidSeed: 'schedule:s1:100',
        source: 'schedule',
        title: 'changed title',
        startAt: Date.UTC(2026, 6, 25, 5, 0, 0),
    }],
}).match(/UID:([^\r]+)/)?.[1];
assert.equal(firstUid, secondUid, 'UID must depend only on the stable seed');

(async () => {
    const owner = 'fixture-owner';
    const event = { uidSeed: 'schedule:fixture', caldavKey: 'schedule:fixture:single', title: 'Review', startAt: generatedAt };
    const key = core.stableToken(event.caldavKey);
    const markers = `X-TASK-HORIZON-OWNER:${owner}\r\nX-TASK-HORIZON-KEY:${key}\r\n`;
    assert.doesNotMatch(timed, /X-TASK-HORIZON-(OWNER|KEY):/, 'ordinary ICS must not contain CalDAV metadata');
    for (const alarm of [{ trigger: '-PT5M' }, { absoluteAt: generatedAt - 300000 }, null]) {
        const items = await core.caldav.resources({ events: [{ ...event, alarm }] }, owner, core);
        const { name, ics } = items.get(key);
        assert.equal(name, `task-horizon-${owner}-${key}.ics`);
        assert.ok(ics.includes(`UID:${core.stableToken(`caldav:${owner}:${key}`)}@siyuan-task-horizon\r\n`));
        assert.equal(ics.split(markers).length, 2, 'each resource must have exactly one ownership pair');
        if (alarm) {
            assert.ok(ics.includes(`${markers}BEGIN:VALARM\r\n`), 'VEVENT properties must precede VALARM');
            assert.match(ics, /END:VALARM\r\nEND:VEVENT\r\n/);
            const legacy = ics.replace(markers, '').replace('END:VEVENT', `${markers}END:VEVENT`);
            assert.equal(core.caldav.semanticICS(legacy), core.caldav.semanticICS(ics), 'marker order alone must not cause re-uploads');
        } else {
            assert.ok(ics.includes(`${markers}END:VEVENT\r\n`));
        }
    }

    // Offline serialization checks only. The target is input to the provider selection logic.
    const provider = 'https://calendar.dingtalk.com/dav/fixture/primary/';
    const examples = { events: [
        { ...event, endAt: generatedAt + 3600000, alarm: { trigger: '-PT5M' }, description: 'Meeting notes' },
        { uidSeed: 'all-day', title: 'Trip', allDay: true, startDate: '2026-07-25', endDate: '2026-07-27' },
    ] };
    const compact = await core.caldav.resources(examples, owner, core, undefined, provider);
    const regular = await core.caldav.resources(examples, owner, core, undefined, 'https://calendar.dingtalk.com.example.org/');
    const { name, ics } = compact.get(key);
    const uid = ics.match(/^UID:(.+)$/m)[1];
    assert.match(uid, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-8[a-f0-9]{3}-[a-f0-9]{12}$/);
    assert.match(regular.get(key).ics, /^UID:[a-f0-9]{16}@siyuan-task-horizon$/m);
    const moved = await core.caldav.resources({ events: [{ ...event, startAt: generatedAt + 3600000, title: 'Moved' }] }, owner, core, undefined, provider);
    assert.equal(moved.get(key).name, name, 'rescheduling does not change the resource UUID');
    assert.notEqual((await core.caldav.resources(examples, 'other', core, undefined, provider)).get(key).name, name);
    assert.equal(name, `${uid}.ics`);
    assert.ok(ics.includes(`UID:${uid}\r\n`));
    assert.match(ics, /DTSTART:20260724T120000Z\r\nDTEND:20260724T130000Z/);
    assert.doesNotMatch(ics, /VTIMEZONE|TZID=|X-WR-/);
    assert.ok(ics.includes(`${markers}BEGIN:VALARM\r\n`));
    assert.match(ics, /TRIGGER:-PT5M/);
    assert.match(ics, /DESCRIPTION:Meeting notes/);
    assert.match(compact.get(core.stableToken('all-day')).ics, /DTSTART;VALUE=DATE:20260725\r\nDTEND;VALUE=DATE:20260727/);
    assert.equal(regular.get(key).name, `task-horizon-${owner}-${key}.ics`);
    assert.match(regular.get(key).ics, /DTSTART;TZID=Asia\/Shanghai:20260724T200000/);

    const fromServer = regular.get(key).ics.replace(/^UID:.+$/m, `UID:${uid}`)
        .replace(/^(?:CATEGORIES|X-TASK-HORIZON-[A-Z]+):.*\r\n/gm, '')
        .replace('TRIGGER:-PT5M', 'TRIGGER:-PT15M');
    const expected = core.caldav.semanticICS(ics, true);
    assert.equal(core.caldav.semanticICS(fromServer, true), expected, 'normalized time, server alarm and missing X fields do not trigger another PUT');
    assert.notEqual(core.caldav.semanticICS(fromServer), core.caldav.semanticICS(ics));
    for (const [before, after] of [['T120000Z', 'T123000Z'], ['Meeting notes', 'Edited'], ['SUMMARY:Review', 'SUMMARY:Later']]) {
        assert.notEqual(core.caldav.semanticICS(ics.replace(before, after), true), expected);
    }
    const noAlarm = ics.replace(/BEGIN:VALARM[\s\S]*?END:VALARM\r\n/, '');
    assert.equal(core.caldav.semanticICS(noAlarm, true), expected);
    assert.notEqual(core.caldav.semanticICS(noAlarm), core.caldav.semanticICS(ics));

    const left = await core.hashText(core.stableStringify({ b: 2, a: [1, { d: 4, c: 3 }] }));
    const right = await core.hashText(core.stableStringify({ a: [1, { c: 3, d: 4 }], b: 2 }));
    assert.equal(left, right, 'semantic hashing must be independent of object key order');
})().catch((error) => {
    process.nextTick(() => { throw error; });
});
