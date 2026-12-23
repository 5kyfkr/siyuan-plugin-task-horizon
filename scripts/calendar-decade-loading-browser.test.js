'use strict';

// Ten years at 30 tasks/week. Check work and results rather than machine-dependent timings.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const runtime = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
const calendar = read('calendar-view.js');
const close = calendar.lastIndexOf('})();');
assert.ok(startup > 0 && close > 0);

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
        await page.goto('http://127.0.0.1/');
        await page.addScriptTag({ content: runtime.slice(0, startup) + `
            SettingsStore.loaded = true;
            SettingsStore.save = async () => {};
            window.installTasks = tasks => {
                state.flatTasks = Object.fromEntries(tasks.map(task => [task.id, task]));
                __tmTaskStore.replaceFlat(state.flatTasks, { authoritative: true, mergeOtherBlocks: false });
            };
        })();` });
        await page.addScriptTag({ content: calendar.slice(0, close) + `
            const missing = [];
            loadBlockLinkedMetadataMapShared = async ids => {
                missing.push(...ids);
                return new Map(ids.map(id => [id, { docId: 'updated', title: 'server' }]));
            };
            window.calendarTest = {
                state, setScheduleCache, loadScheduleForRange, hasScheduleOccurrenceInRange, missing,
                settings: getSettings(), schedules: __tmBuildScheduleSourceEvents, dates: __tmBuildTaskDateSourceEvents,
            };
        })();` });
        const result = await page.evaluate(async () => {
            const api = window.calendarTest;
            const today = new Date();
            const day = n => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
            const key = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
            const settings = { ...api.settings, showSchedule: true, showTaskDates: true, showCompletedAllDaySchedules: true, eventFields: [] };
            const tasks = Array.from({ length: 30 * 52 * 10 }, (_, i) => {
                const age = Math.floor(i * 7 / 30);
                const date = key(day(-age));
                const done = age >= 28;
                return { id: '20261219000000-' + String(i).padStart(7, '0'), content: 'Task ' + i,
                    root_id: '20261218000000-0000000', done, taskMarker: done ? 'x' : ' ',
                    startDate: date, completionTime: date, children: [] };
            });
            // An old outstanding task and a completed span crossing the left boundary must both survive.
            Object.assign(tasks.at(-1), { done: false, taskMarker: ' ' });
            tasks.at(-2).completionTime = key(day(-2));
            window.installTasks(tasks);
            let idReads = 0, unrelatedTitles = 0, oldScheduleReads = 0;
            const cache = tasks.map((task, i) => ({ ...task,
                get id() { idReads++; return task.id; },
                get content() { if (i > 120) unrelatedTitles++; return task.content; },
            }));
            window.__tmCalendarAllTasksCache = { tasks: cache, ts: Date.now(), complete: true };
            const list = tasks.map((task, i) => ({ id: 'schedule-' + i, taskId: task.id, title: '',
                start: task.startDate + 'T09:00:00', end: task.startDate + 'T10:00:00', repeatRule: { type: 'none' } }));
            const schedules = (start, opts = settings) => api.schedules(start, day(1), opts, 'timeGridWeek');
            api.setScheduleCache([{ ...list[0], taskId: '', title: 'standalone' }]);
            await schedules(day(0), { ...settings, showSchedule: false });
            const hiddenRanges = api.state.scheduleRangeCache.size;
            const standalone = await schedules(day(0));
            const standaloneReads = idReads;
            api.setScheduleCache(list);
            Object.defineProperty(api.state.scheduleCache.list.at(-1), 'start', {
                get() { oldScheduleReads++; return list.at(-1).start; },
            });
            const weekly = await schedules(day(-6));
            const monthly = await schedules(day(-27));
            const work = { idReads, unrelatedTitles, oldScheduleReads };
            const dates = (from, to, view) => api.dates(day(from), day(to), settings, view, { allowInactiveFullLoad: true });
            const weekDates = await dates(-6, 1, 'timeGridWeek');
            const history = await dates(-27, 1, 'listMonth');
            const ids = new Set(history.map(event => event.extendedProps.__tmTaskId));
            const past = await dates(-700, -672, 'listMonth');
            const missingId = '20261219000000-unknown';
            api.setScheduleCache([0, 1].map(i => ({ ...list[i], taskId: missingId, docId: 'old' })));
            const resolved = await schedules(day(0));
            // Compare the index with the full recurrence evaluator, including legacy rules and exact edges.
            const mixed = list.slice(0, 400);
            mixed[300] = { id: 'legacy', start: day(-14), end: day(-13), repeat_type: 'weekly' };
            mixed[301] = { id: 'span', start: day(-900), end: day(2) };
            mixed[302] = { id: 'exclusive', start: day(-8), end: day(-6) };
            mixed[303] = { id: 'future', start: day(1), end: day(2) };
            const expected = mixed.filter(item => api.hasScheduleOccurrenceInRange(item, day(-6), day(1))).map(item => item.id);
            api.setScheduleCache(mixed);
            const actual = (await api.loadScheduleForRange(day(-6), day(1))).map(item => item.id);
            return { hiddenRanges, standaloneReads, standalone: standalone.length, work,
                counts: [weekly.length, monthly.length, weekDates.length], firstTitle: weekly[0].title,
                history: history.length, overdue: ids.has(tasks.at(-1).id), spanning: ids.has(tasks.at(-2).id),
                oldCompleted: ids.has(tasks.at(-3).id), past: past.length,
                missing: api.missing, titles: resolved.map(event => event.title), expected, actual };
        });
        assert.equal(result.hiddenRanges, 0);
        assert.equal(result.standalone, 1);
        assert.equal(result.standaloneReads, 0);
        assert.deepEqual(result.counts, [30, 120, 31]);
        assert.equal(result.firstTitle, 'Task 0');
        assert.ok(result.work.idReads < 2 * 15600, 'linked tasks share the ID index');
        assert.equal(result.work.unrelatedTitles, 0);
        assert.equal(result.work.oldScheduleReads, 1, 'a date switch reuses parsed schedule intervals');
        assert.ok(result.history >= 120 && result.history < 130 && result.overdue && result.spanning && !result.oldCompleted);
        assert.ok(result.past >= 120 && result.past < 130, 'other months do not load overdue history');
        assert.deepEqual(result.missing, ['20261219000000-unknown']);
        assert.deepEqual(result.titles, ['server', 'server']);
        assert.deepEqual(result.actual, result.expected);
        console.log('calendar decade: 15,600 tasks/schedules, range parity and batch lookup passed', result.work);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
