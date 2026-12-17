'use strict';

// Regression: dragging a task from the calendar sidebar onto a time slot
// creates a schedule and patches it into the mounted calendar in place. That
// optimistic patch only had the schedule record, had no linked document id for
// a drop-created record, and therefore painted the temporary schedule with the
// group/schedule color. The next full source refresh resolved the task's
// document and repainted it with the document color. The drop paths now carry
// the payload documentID and the in-place builder resolves the linked document
// the same way the full source does.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');

const source = fs.readFileSync(process.env.CALENDAR_TEST_SOURCE || path.resolve(__dirname, '..', 'calendar-view.js'), 'utf8');

function extract(startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start + startMarker.length);
    assert.ok(start >= 0 && end > start, `missing source range: ${startMarker}`);
    return source.slice(start, end);
}

function harness() {
    const docColor = '#4f6ef7';
    const groupColor = '#33aa66';
    const settings = {
        showSchedule: true,
        calendarsConfig: { 'group:work': { color: groupColor } },
        scheduleColor: '#556677',
        scheduleFollowDocColor: true,
    };
    const store = { data: { docGroups: [{ id: 'work', name: '工作' }] }, save: async () => {} };
    const snapshot = {
        id: '20260923090000-task001',
        root_id: '20260923090000-doc0001',
        content: '跨年活动策划',
    };
    const items = [];
    let taskSnapshot = snapshot;
    let docColorResolverCalls = 0;
    const context = vm.createContext({
        Date, Map, Set,
        Element: class {}, HTMLElement: class {},
        window: { __tmCalendarAllTasksCache: { tasks: [snapshot] } },
        state: { settingsStore: store, linkedDocIdCache: new Map() },
        __tmT: (key) => key,
        getSettings: () => settings,
        getScheduleLinkedTaskId: (item) => item?.taskId || '',
        scheduleTaskPageRender: () => {},
        scheduleCalendarRefresh: () => {},
        pickDefaultCalendarId: () => 'group:work',
        resolveCalendarDocColor: (docId) => {
            docColorResolverCalls += 1;
            return docId === snapshot.root_id ? docColor : '';
        },
        getCalendarTaskSnapshotById: (id) => (taskSnapshot && id === taskSnapshot.id ? taskSnapshot : null),
        getCalendarView: () => ({ type: 'timeGridWeek' }),
        isCalendarDocVisibleForEvent: () => true,
        shouldPreferDeviceNotificationBackend: () => false,
        isVirtualRecurringTaskScheduleItem: () => false,
        isCalendarTaskRecurringSnapshot: () => false,
        isTaskDateRecurringExceptionScheduleItem: () => false,
        isDetachedScheduleOccurrenceItem: () => false,
        isTaskDateRecurringExceptionDone: () => false,
        shouldHideCompletedAllDayCalendarEvent: () => false,
        getScheduleRepeatType: (item) => item.repeatType || 'none',
        getScheduleRepeatEvery: () => 1,
        getScheduleRepeatUntil: () => '',
        getScheduleRepeatMonthlyMode: () => 'date',
        getScheduleRepeatCalendarMode: () => 'solar',
        getScheduleRepeatRule: () => ({}),
        getScheduleCompletedOccurrenceSet: () => new Set(),
        isScheduleAllDayBottom: () => false,
        buildScheduleNotificationSchedulesView: () => ({}),
        collectScheduleOccurrencesInRange: (item) => [{ start: new Date(item.start), end: new Date(item.end) }],
        normalizeCalendarScheduleTitleText: (value, fallback) => value || fallback,
        joinCalendarClassName: (names) => names.join(' '),
        toMs: (value) => new Date(value).getTime(),
        safeISO: (value) => value.toISOString(),
        isAllDayRange: () => false,
        uuid: () => `schedule-${items.length}`,
        loadScheduleAll: async () => items,
        saveScheduleAll: async () => {},
        syncTaskDatesAfterScheduleMutation: async () => {},
        __tmSchedulePostMutationRefresh: () => {},
        // addTaskScheduleFromCalendarDropPayload dependencies for the forwarding case.
        buildCalendarExternalDropCommitKey: () => 'drop-key',
        maybeUpdateEmptyTaskDueDateFromAllDayDrop: async () => false,
        resolveManualDragDurationMin: async () => 60,
        toast: () => {},
        lastCreated: null,
    });
    vm.runInContext([
        extract('    function getCalendarTaskCompletionMode(', '    function setCalendarTaskCompletionMode('),
        extract('    function getScheduleLinkedDocId(', '    function getCalendarTaskRelationMeta('),
        extract('    function getScheduleLinkedBlockId(', '    function getScheduleRepeatCore('),
        extract('    function getCalendarDefColorById(', '    function buildTaskScheduleDragPayload('),
        extract('    function hashColor(', '    function isCalendarDocEnabled('),
        extract('    async function addTaskScheduleCore(', '    async function upsertTaskScheduleTime('),
        extract('    function buildEventsFromSchedule(', '    function isMonthScheduleEventRange('),
        extract('    function __tmGetCalendarVisibleRange(', '    function __tmSetCalendarEventDatesIfChanged('),
        extract('    function __tmBuildTaskTitleIndexFromCalendarCache(', '    async function __tmBuildScheduleLinkedMetadataMaps('),
        extract('    async function addTaskScheduleFromCalendarDropPayload(', '    async function finalizeMainCalendarTouchDrop('),
    ].join('\n'), context);
    const range = { start: new Date('2026-09-23T00:00:00Z'), end: new Date('2026-09-24T00:00:00Z') };
    context.__tmGetCalendarVisibleRange = () => range;
    const optimistic = (item) => context.__tmBuildSingleScheduleEventsForCalendar(item, {}, settings)[0] || null;
    const fullSource = (item, docMap = new Map([[item.taskId, snapshot.root_id]])) => (
        context.buildEventsFromSchedule([item], range.start, range.end, settings, new Map(), docMap)[0] || null
    );
    const createSchedule = (input) => context.addTaskScheduleCore(input);
    return {
        context, settings, items, snapshot, groupColor, docColor, optimistic, fullSource, createSchedule,
        setTaskSnapshot: (next) => { taskSnapshot = next; },
        resolverCalls: () => docColorResolverCalls,
    };
}

const dropInput = () => ({
    taskId: '20260923090000-task001',
    title: '跨年活动策划',
    start: new Date('2026-09-23T18:30:00'),
    end: new Date('2026-09-23T19:30:00'),
    calendarId: 'group:work',
    durationMin: 60,
    durationExplicit: true,
    allDay: false,
    externalDropKey: 'drop-key',
});

(async () => {
    // 1. The custom pointer/drop and both CalendarEngine eventReceive handlers
    //    must forward the documentID carried by the task drag payload.
    const dropCreate = extract('    async function addTaskScheduleFromCalendarDropPayload(', '    async function finalizeMainCalendarTouchDrop(');
    assert.match(dropCreate, /const docId = String\(source\.documentID \|\| source\.docId \|\| ''\)\.trim\(\);/, 'the drop payload document id must be resolved');
    assert.match(dropCreate, /await addTaskSchedule\(\{[\s\S]*?docId,[\s\S]*?\}\)/, 'the drop path must pass docId to the schedule writer');
    const receiveCreateBlocks = source.match(/await addTaskSchedule\(\{[\s\S]*?docId: String\(payload\?\.documentID \|\| payload\?\.docId \|\| ''\)\.trim\(\),[\s\S]*?\}\);/g) || [];
    assert.equal(receiveCreateBlocks.length, 2, 'main and side eventReceive paths must both forward the payload documentID');

    // 2. Dropping onto the side calendar creates the schedule through the same
    //    helper. Capture its addTaskSchedule input to prove documentID survives.
    const h = harness();
    const captured = [];
    h.context.addTaskSchedule = async (input) => { captured.push(input); return { ...input, id: 'captured' }; };
    h.context.__tmCalendarAllTasksCache = { tasks: [h.snapshot] };
    await h.context.addTaskScheduleFromCalendarDropPayload({
        taskId: h.snapshot.id,
        title: '跨年活动策划',
        calendarId: 'group:work',
        documentID: h.snapshot.root_id,
        durationMin: 60,
        durationExplicit: true,
    }, { start: new Date('2026-09-23T18:30:00'), allDay: false }, { source: 'side-calendar-drop-task-schedule' });
    assert.equal(captured.length, 1);
    assert.equal(captured[0].docId, h.snapshot.root_id, 'the drop must keep the linked document id');

    // 3. The created record stores the document id and the in-place optimistic
    //    build resolves the document color exactly like the full source build.
    const created = await h.createSchedule(dropInput());
    assert.equal(created.docId, h.snapshot.root_id, 'a drop-created schedule must keep its linked document');
    const optimisticCreated = h.optimistic(created);
    const sourceCreated = h.fullSource(created);
    assert.equal(optimisticCreated.color, h.docColor, 'the in-place created event must use the linked document color');
    assert.equal(optimisticCreated.color, sourceCreated.color, 'optimistic and source colors must match immediately');
    assert.equal(
        h.context.getScheduleDragPreviewColor({ taskId: h.snapshot.id, calendarId: 'group:work' }, h.settings),
        h.docColor,
        'the drag preview must show the linked document color instead of a temporary group color',
    );
    assert.equal(
        h.context.getScheduleDragPreviewColor({ taskId: h.snapshot.id, calendarId: 'group:work', documentID: h.snapshot.root_id }, h.settings),
        h.docColor,
    );
    assert.equal(optimisticCreated.extendedProps.__tmDocId, h.snapshot.root_id);
    assert.equal(optimisticCreated.extendedProps.calendarId, 'group:work');

    // 4. Even when the create input carries no docId/documentID (older cached
    //    drag meta, reclaimed payload, etc.) the linked task resolves it.
    const h2 = harness();
    const resolved = await h2.createSchedule(dropInput());
    assert.equal(resolved.docId, h2.snapshot.root_id, 'creation must backfill docId from the linked task snapshot');
    assert.equal(h2.optimistic(resolved).color, h2.fullSource(resolved).color);
    assert.equal(h2.optimistic(resolved).color, h2.docColor);

    // 5. A legacy stored record with no docId still paints the correct color
    //    during an in-place update instead of falling back to the group color.
    const legacy = {
        ...resolved,
        id: 'legacy-no-doc-id',
        docId: '',
        color: '',
        colorMode: 'inherited',
    };
    const legacyOptimistic = h2.optimistic(legacy);
    const legacySource = h2.fullSource(legacy);
    assert.equal(legacyOptimistic.color, h2.docColor, 'legacy records must resolve the linked document for in-place patches');
    assert.equal(legacyOptimistic.color, legacySource.color);

    // 6. A stored (older) document id still works when the task snapshot is not
    //    loaded, and a moved task's current document wins over the stored id.
    const h3 = harness();
    const storedOnly = { ...resolved, docId: h3.snapshot.root_id };
    h3.setTaskSnapshot(null);
    assert.equal(h3.optimistic(storedOnly).color, h3.docColor, 'stored docId remains the fallback when no snapshot is available');
    const h4 = harness();
    const moved = { ...resolved, docId: '20260923090000-olddoc01' };
    assert.equal(h4.optimistic(moved).extendedProps.__tmDocId, h4.snapshot.root_id, 'the task current document overrides the stale stored id');
    assert.equal(h4.optimistic(moved).color, h4.docColor);

    // 7. Without document-follow mode the group color is unchanged on both paths.
    const h5 = harness();
    h5.settings.scheduleFollowDocColor = false;
    const groupOnly = await h5.createSchedule(dropInput());
    assert.equal(h5.optimistic(groupOnly).color, h5.groupColor);
    assert.equal(h5.fullSource(groupOnly).color, h5.groupColor);
    assert.ok(h5.optimistic(groupOnly).color !== h5.docColor);
    assert.equal(
        h5.context.getScheduleDragPreviewColor({ taskId: h5.snapshot.id, calendarId: 'group:work' }, h5.settings),
        h5.groupColor,
        'without document-follow mode the drag preview keeps the group color',
    );

    console.log('calendar schedule drop document color tests passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
