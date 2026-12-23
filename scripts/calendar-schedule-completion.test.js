'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'calendar-view.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'calendar-view.css'), 'utf8');
const support = fs.readFileSync(path.join(root, 'src/task-horizon/main/render/48-render-calendar-support-runtime.js'), 'utf8');
const taskDoneReader = support.match(/    window\.tmIsTaskDone = function\(id, options = \{\}\) \{[\s\S]+?\r?\n    \};/)[0];
assert.match(source, /class="b3-switch fn__flex-center" type="checkbox" data-tm-schedule-completion-linked/, 'completion linkage uses the standard settings switch');
assert.ok(source.indexOf('tm-calendar-completion-setting') < source.indexOf('data-tm-cal-field="deviceScheduleSummary"'), 'completion linkage setting is before device reservation status');
const slice = (start, end) => {
    const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
};
const fn = (name) => {
    const match = source.match(new RegExp(`    (?:async )?function ${name}\\(`));
    assert.ok(match, name);
    return source.slice(match.index, source.indexOf('\n    }', match.index) + 6);
};
const common = [
    slice('    function normalizeScheduleCompletedOccurrenceKey(', '    function normalizeScheduleSkippedOccurrenceKey('),
    slice('    function isTaskDateRecurringExceptionScheduleItem(', '    async function isLinkedTaskRecurringTask('),
    slice('    function withScheduleCompletionMutation(', '    function showScheduleRecurringEditScopeDialog('),
    slice('    function isRecurringScheduleEventExt(', '    async function setCalendarReminderOccurrenceDone('),
    slice('    function shouldHideCompletedAllDayCalendarEvent(', '    function getCalendarCompactEventLeadingLayoutVars('),
    fn('buildEventsFromSchedule'), fn('dedupeMonthScheduleEvents'), fn('__tmApplyScheduleExtendedPropsInPlace'),
    fn('getScheduleLinkedTaskId'), fn('getScheduleLinkedBlockId'), fn('isVirtualRecurringTaskScheduleItem'),
    fn('saveScheduleAll'), fn('applyTaskDoneVisual'),
    fn('addTaskScheduleCore'), fn('createScheduleFromTaskDateDrop'), fn('createScheduleFromProtectedTaskDateDrop'),
    fn('persistScheduleEventTimeChange'),
    fn('buildSharedPrototypeEventMarkup'), fn('buildCalendarMergedReminderMarkup'),
].join('\n');
const setup = `
const settings = {newScheduleCompletionMode:'linked',showSchedule:true,showCompletedAllDaySchedules:true};
const tasks = {task:false};
const checkinHistory = new Map();
const checkinWrites = [];
const __tmIsTaskCheckinChecked = (_task, date) => checkinHistory.get(date) === true;
window.tmSetTaskCheckin = async (taskId, date, done) => {checkinWrites.push({taskId,date,done});checkinHistory.set(date,done);return true};
let fixtureId = 0;
const uuid = () => 'fixture-' + ++fixtureId;
const addTaskSchedule = input => addTaskScheduleCore(input);
const isScheduleColorExplicit = () => false;
const clampNewScheduleDurationMin = minutes => minutes || 60;
const pickDefaultCalendarId = () => 'default';
const syncTaskDatesAfterScheduleMutation = async () => ({synced:false});
const getScheduleIdFromCalendarEvent = event => event.extendedProps.__tmScheduleId;
const refreshScheduleAfterMutationResult = () => {};
const toast = (message, level) => {if(level === 'error') throw Error(message)};
let persisted = JSON.stringify(['a','b','c'].map((id,index)=>({id,taskId:'task',title:'日程 '+id,start:'2026-09-28T'+String(8+index).padStart(2,'0')+':00:00',end:'2026-09-28T'+String(9+index).padStart(2,'0')+':00:00',repeatRule:{type:'none'}})));
let storedModes = '{}', failNext = false, taskWrites = 0, historyWrites = 0, scheduleWrites = 0, patchedSchedules = [], prototypeRenders = 0;
const state = {settingsStore:{data:{calendarTaskCompletionModes:{}},async save(){storedModes=JSON.stringify(this.data.calendarTaskCompletionModes)}},sideDay:{},scheduleCache:{},queuePrototypeSurfaceRender(){prototypeRenders++}};
const getSettings = ()=>settings;
const getScheduleRepeatRule = item=>item.repeatRule||{type:item.repeatType||'none'};
const getScheduleRepeatType = item=>getScheduleRepeatRule(item).type;
const normalizeScheduleRepeatType = value=>value||'none';
const normalizeScheduleSkippedOccurrenceKey = value=>String(value||'');
const loadScheduleAll = async()=>JSON.parse(persisted);
const cloneScheduleList = items=>JSON.parse(JSON.stringify(items));
const performScheduleSaveAll = async items=>{await Promise.resolve();if(failNext){failNext=false;throw Error('disk failed')}persisted=JSON.stringify(items);state.scheduleCache.list=JSON.parse(persisted);scheduleWrites++};
const isLinkedTaskRecurringTask = async()=>true;
const syncTaskDateRecurringExceptionHistory = async()=>{historyWrites++;return '2026-09-28'};
const refetchAllCalendars = ()=>{};
const __tmPatchVisibleSingleScheduleInPlace = item=>{patchedSchedules.push(String(item?.id||''));return {touchedMain:true}};
const __tmSchedulePostMutationRefresh = ()=>{};
const scheduleCalendarRefresh = ()=>{};
const collectCalendarsForTaskSync = () => state.calendar ? [state.calendar] : [];
const findCalendarEventsByTaskId = (calendar, taskId) => calendar.events.filter(event => event.extendedProps.__tmTaskId === taskId);
const queueTaskDateCalendarRender = ()=>{};
const toMs = value=>new Date(value).getTime();
const safeISO = value=>new Date(value).toISOString();
const isAllDayRange = ()=>false;
const getCalendarDefs = ()=>[{id:'default',color:'#527acc'}];
const shouldPreferDeviceNotificationBackend = ()=>false;
const getCalendarTaskSnapshotById = id=>({id,done:tasks[id]===true});
const isCalendarTaskRecurringSnapshot = ()=>false;
const normalizeCalendarScheduleTitleText = (title,fallback)=>title||fallback;
const isCalendarEnabled = ()=>true;
const getCalendarConfigEntry = ()=>({});
const getScheduleLinkedDocId = ()=>'';
const isCalendarDocVisibleForEvent = ()=>true;
const getScheduleInheritedColorContext = ()=>({});
const isScheduleColorExplicitValue = ()=>false;
const getScheduleRepeatEvery = ()=>1, getScheduleRepeatUntil = ()=>'', getScheduleRepeatMonthlyMode = ()=>'', getScheduleRepeatCalendarMode = ()=>'';
const isScheduleAllDayBottom = ()=>false;
const buildScheduleNotificationSchedulesView = ()=>({});
const joinCalendarClassName = names=>names.join(' ');
const collectScheduleOccurrencesInRange = item=>(item.occurrences||[item.start]).map(start=>({start:new Date(start),end:new Date(new Date(start).getTime()+3600000),startMs:new Date(start).getTime(),endMs:new Date(start).getTime()+3600000,isRecurring:getScheduleRepeatType(item)!=='none'}));
const esc = value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const getCalendarEventColor = ()=>'#527acc';
const pad2 = value=>String(value).padStart(2,'0');
const buildCalendarRecurringTaskIconMarkup = ()=>'';
const __tmGetCalendarFlatTaskByIdSync = getCalendarTaskSnapshotById;
const __tmIsCalendarTaskDoneSync = task=>task.done === true;
${taskDoneReader}
window.tmSetDone = async(id,done)=>{tasks[id]=done;taskWrites++;return true};
`;
const context = vm.createContext({console,Date,Map,Set,Promise,HTMLInputElement:class {},HTMLElement:class {},window:{}});
vm.runInContext(setup + common + `
globalThis.__tmCalendar={setScheduleOccurrenceDone};
globalThis.api={state,tasks,settings,loadScheduleAll,getSettings,buildEventsFromSchedule,checkinWrites,
 get counters(){return {taskWrites,historyWrites,scheduleWrites,patchedSchedules:patchedSchedules.slice(),prototypeRenders}},
 fail(){failNext=true},seed(items){persisted=JSON.stringify(items)},
 restart(){state.settingsStore.data.calendarTaskCompletionModes=JSON.parse(storedModes)},
 events(){return buildEventsFromSchedule(JSON.parse(persisted),new Date('2026-09-01'),new Date('2026-10-31'),settings)},
 resetModes(){state.settingsStore.data.calendarTaskCompletionModes={}},
};`, context);
const {api} = context;
const eventExt = id => api.events().find(e=>e.id===id).extendedProps;
const equal = (actual, expected) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected);
const stamp = Date.parse('2026-09-28T08:00:00');

(async()=>{
    assert.equal(api.events().length,3);
    assert.equal(context.isScheduleCompletionIndependent({id:'unlinked'}),false);
    assert.equal(context.shouldShowCalendarEventCheckbox({...eventExt('a'),__tmBlockId:'task'},{viewType:'timeGridDay'}),true);
    assert.equal(context.shouldShowCalendarEventCheckbox({...eventExt('a'),__tmScheduleCompletionIndependent:false,__tmBlockId:'other'},{viewType:'timeGridDay'}),true);
    for(const ext of api.events().map(e=>e.extendedProps)) {
        assert.equal(ext.__tmScheduleCompletionIndependent,false,'new linked schedules default to task completion');
        assert.equal(context.resolveCalendarEventDoneState(ext),false);
    }
    api.tasks.task=true;
    equal(api.events().map(e=>context.resolveCalendarEventDoneState(e.extendedProps)),[true,true,true]);
    api.tasks.task=false;
    // An explicit task override switches all of its schedules to independent
    // completion without changing the default for other tasks.
    await context.setCalendarTaskCompletionMode('task',false);
    api.restart();
    for(const ext of api.events().map(e=>e.extendedProps)) assert.equal(ext.__tmScheduleCompletionIndependent,true);
    equal(api.counters.patchedSchedules.slice(0,3),['a','b','c']);
    assert.ok(api.counters.patchedSchedules.length >= 3,'visible schedules are patched immediately when separation is enabled');
    assert.ok(api.counters.prototypeRenders > 0,'prototype surface is queued for an immediate style refresh');
    assert.match(styles,/\.tm-proto-event--completion-independent input\.tm-proto-event-check\[type="checkbox"\]:not\(\.b3-switch\),[\s\S]*\.tm-proto-span-bar\.tm-proto-event--completion-independent input\.tm-proto-event-check\[type="checkbox"\]:not\(\.b3-switch\),[\s\S]*\.tm-cal-task-event--completion-independent input\.tm-cal-task-event-check\[type="checkbox"\]:not\(\.b3-switch\)\{\s*border: 2px dashed /,'separation restores the original dashed checkbox rule');
    assert.doesNotMatch(styles,/repeating-conic-gradient|tm-proto-event-check-wrap::after/,'separation does not use a custom checkbox ring');
    assert.match(styles,/\.tm-calendar-completion-toggle > span\{ font-weight: 650; \}/,'completion linkage label is emphasized');
    assert.doesNotMatch(styles,/\.tm-proto-event--completion-independent[^}]*box-shadow:\s*none|\.tm-proto-event--completion-independent::after/,'separated events keep the standard associated schedule styling');
    // Concurrent clicks on separate records must all survive a fresh read.
    await Promise.all(['a','b','c'].map(id=>context.setScheduleOccurrenceDone(id,stamp,true)));
    equal((await api.loadScheduleAll()).map(x=>x.scheduleDone),[true,true,true]);
    await context.setScheduleOccurrenceDone('b',stamp,false);
    api.restart();
    equal(api.events().map(e=>context.resolveCalendarEventDoneState(e.extendedProps)),[true,false,true]);
    for(const done of [true,false]) {
        api.tasks.task=done;
        equal(api.events().map(e=>context.resolveCalendarEventDoneState(e.extendedProps,{taskDoneOverride:done})),[true,false,true]);
    }
    assert.equal(api.counters.taskWrites,0);
    assert.equal(api.counters.historyWrites,0);
    assert.equal(context.isScheduleOccurrenceDone((await api.loadScheduleAll())[0],stamp),true);

    // The task-scoped control updates currently saved schedules.
    await context.setCalendarTaskCompletionMode('task',true);
    api.restart();
    assert.equal(context.isScheduleCompletionIndependent((await api.loadScheduleAll())[0]),false);
    equal(api.events().map(e=>context.resolveCalendarEventDoneState(e.extendedProps)),[false,false,false]);
    api.tasks.task=true;
    assert.ok(api.events().every(e=>context.resolveCalendarEventDoneState(e.extendedProps)));
    await context.setCalendarTaskCompletionMode('task',false);
    equal(api.events().map(e=>context.resolveCalendarEventDoneState(e.extendedProps)),[true,false,true]);
    const independent = eventExt('b');
    assert.equal(context.shouldHideCompletedAllDayCalendarEvent({allDay:true,extendedProps:independent},{showCompletedAllDaySchedules:false}),false);
    // Real checkbox ingress must never call tmSetDone in independent mode.
    const check = new context.HTMLInputElement(); check.checked=true;
    await context.handleCalendarEventCheckboxToggle(check,null,null,independent,'task');
    assert.equal(api.counters.taskWrites,0);
    assert.equal(context.resolveCalendarEventDoneState(independent),true);
    check.checked=false;api.fail();
    await assert.rejects(context.handleCalendarEventCheckboxToggle(check,null,null,independent,'task'),/disk failed/);
    assert.equal(check.checked,true,'failed save rolls checkbox back');
    assert.equal(context.resolveCalendarEventDoneState(eventExt('b')),true);
    await context.setScheduleOccurrenceDone('b',stamp,false);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('b')),false,'queue recovers after rejection');

    const base = (await api.loadScheduleAll())[0];
    api.seed([{...base,id:'repeat',repeatRule:{type:'daily'},scheduleDone:undefined,occurrences:[base.start,'2026-09-29T08:00:00']},
        {...base,id:'detached',scheduleDone:true,completed:true,detachedScheduleOccurrence:true},
        {...base,id:'plain',taskId:'',scheduleDone:undefined},
        {...base,id:'unlinked-repeat',taskId:'',repeatRule:{type:'daily'},completedOccurrences:[String(stamp)]}]);
    await Promise.all([context.setScheduleOccurrenceDone('repeat',stamp,true),context.setScheduleOccurrenceDone('repeat',stamp+86400000,true)]);
    await context.setScheduleOccurrenceDone('repeat',stamp,false);
    const repeating=api.events().filter(e=>e.extendedProps.__tmScheduleId==='repeat');
    equal(repeating.map(e=>context.resolveCalendarEventDoneState(e.extendedProps)),[false,true]);
    await context.setScheduleOccurrenceDone('detached',stamp,false);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('detached')),false,'explicit uncheck beats detached aliases');
    assert.equal(api.counters.historyWrites,0,'detached schedule must not write task recurrence history');
    assert.equal(context.shouldShowCalendarEventCheckbox(eventExt('plain'),{viewType:'timeGridDay'}),false);
    const unlinked=api.events().find(e=>e.extendedProps.__tmScheduleId==='unlinked-repeat');
    assert.equal(context.resolveCalendarEventDoneState(unlinked.extendedProps),true,'unlinked recurring completion stays intact');
    const standalone = () => api.events().find(event => event.id === 'plain');
    const standaloneMarkup = (mode, viewType = 'timeGridDay', compactMonth = false) =>
        context.buildSharedPrototypeEventMarkup(standalone(), mode, false, '', api.settings, { viewType, compactMonth });
    const standaloneCheckbox = /<input[^>]*data-tm-proto-check="plain"/;
    const standaloneRecord = async () => (await api.loadScheduleAll()).find(item => item.id === 'plain');
    assert.doesNotMatch(standaloneMarkup('list', 'listWeek'), standaloneCheckbox);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('plain')), false, 'existing schedules without a completion flag start unchecked');
    assert.equal(context.shouldShowCalendarEventCheckbox(unlinked.extendedProps), true, 'recurring standalone schedules already have checkboxes');
    assert.equal(context.isStandaloneSingleScheduleItem({ ...base, taskId: '', block_id: 'paragraph' }), false);
    assert.equal(context.isStandaloneSingleScheduleItem({ ...base, taskId: '', detachedScheduleOccurrence: true }), false);

    api.settings.showStandaloneScheduleCheckbox = true;
    for (const mode of ['chip', 'block', 'allday', 'list']) {
        assert.match(standaloneMarkup(mode, mode === 'list' ? 'listWeek' : 'timeGridDay'), standaloneCheckbox);
    }
    assert.doesNotMatch(standaloneMarkup('chip', 'dayGridMonth', true), standaloneCheckbox);
    check.checked = true;
    assert.equal(await context.handleCalendarEventCheckboxToggle(check, null, null, eventExt('plain'), ''), true);
    assert.equal(api.counters.taskWrites, 0, 'standalone completion must never write a task');
    assert.equal((await standaloneRecord()).scheduleDone, true);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('plain')), true, 'rebuilding events reads the persisted status');
    assert.equal(context.shouldHideCompletedAllDayCalendarEvent({ allDay: true, extendedProps: eventExt('plain') }, { showCompletedAllDaySchedules: false }), true);
    assert.equal(context.isScheduleOccurrenceDone(await standaloneRecord(), stamp), true, 'export filtering must read the persisted status');

    api.settings.showStandaloneScheduleCheckbox = false;
    assert.doesNotMatch(standaloneMarkup('list', 'listWeek'), standaloneCheckbox);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('plain')), true, 'hiding the checkbox retains completion');
    api.settings.showStandaloneScheduleCheckbox = true;
    assert.match(standaloneMarkup('list', 'listWeek'), /data-tm-proto-check="plain" checked/);
    check.checked = false;
    api.fail();
    await assert.rejects(context.handleCalendarEventCheckboxToggle(check, null, null, eventExt('plain'), ''), /disk failed/);
    assert.equal(check.checked, true, 'a failed write restores the checkbox');
    assert.equal((await standaloneRecord()).scheduleDone, true);
    check.checked = false;
    assert.equal(await context.handleCalendarEventCheckboxToggle(check, null, null, eventExt('plain'), ''), true);
    assert.equal((await standaloneRecord()).scheduleDone, false);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('plain')), false);
    assert.equal(context.isScheduleOccurrenceDone(await standaloneRecord(), stamp), false);
    assert.equal(api.counters.taskWrites, 0);
    assert.equal(api.counters.historyWrites, 0);
    const patchedExt = { ...eventExt('plain') };
    const eventApi = { setExtendedProp(key, value) { patchedExt[key] = value; } };
    context.__tmApplyScheduleExtendedPropsInPlace(eventApi, api.events().find(event => event.id === 'detached'));
    assert.equal(patchedExt.__tmStandaloneSingleSchedule, false, 'an in-place update must clear the old standalone classification');
    context.__tmApplyScheduleExtendedPropsInPlace(eventApi, standalone());
    assert.equal(patchedExt.__tmStandaloneSingleSchedule, true, 'an in-place update must also restore the standalone classification');
    api.settings.showStandaloneScheduleCheckbox = false;
    assert.equal(context.isScheduleCompletionIndependent({...base,taskDateRecurringException:true}),false);
    assert.equal(context.isScheduleCompletionIndependent({...base,virtualTask:true}),false);
    await context.setCalendarTaskCompletionMode('task',true);
    check.checked=false;
    await context.handleCalendarEventCheckboxToggle(check,null,null,repeating[0].extendedProps={...repeating[0].extendedProps,__tmScheduleCompletionIndependent:false},'task');
    assert.equal(api.counters.taskWrites,1,'explicit linked mode writes the task even for a recurring schedule');
    check.checked=true;
    await context.handleCalendarEventCheckboxToggle(check,null,null,repeating[0].extendedProps,'task');
    assert.equal(api.tasks.task,true,'the ordinary task is still completed in linked mode');
    assert.equal(api.counters.taskWrites,2);
    assert.equal(context.resolveCalendarEventDoneState(repeating[0].extendedProps),true,
        'the checked occurrence must survive the task-completion refresh');
    assert.equal(context.isScheduleOccurrenceDone((await api.loadScheduleAll()).find(item=>item.id==='repeat'),stamp),true,
        'a non-recurring task linked to a repeating schedule must persist the clicked occurrence');
    const completedLinkedOccurrence=api.events().find(event=>event.extendedProps.__tmScheduleId==='repeat'
        && Number(event.extendedProps.__tmOccurrenceStartMs)===stamp);
    for(const [mode,viewType] of [['chip','dayGridMonth'],['allday','timeGridWeek'],['allday','timeGridDay'],['chip','timeGridWeek']]){
        const markup=context.buildSharedPrototypeEventMarkup(completedLinkedOccurrence,mode,false,'',api.settings,{viewType});
        assert.match(markup,/tm-proto-event-check[^>]*\bchecked\b/,
            `the persisted linked occurrence stays checked in ${mode}/${viewType}`);
    }
    check.checked=false;
    await context.handleCalendarEventCheckboxToggle(check,null,null,repeating[0].extendedProps,'task');
    assert.equal(api.tasks.task,false);
    assert.equal(context.resolveCalendarEventDoneState(repeating[0].extendedProps),false);
    assert.equal(context.isScheduleOccurrenceDone((await api.loadScheduleAll()).find(item=>item.id==='repeat'),stamp),false,
        'unchecking persists both the task and the occurrence undo');
    api.seed([{...base,id:'oneoff',completionMode:'linked',scheduleDone:undefined}]);
    api.tasks.task=false;
    check.checked=true;
    const oneoffExt=eventExt('oneoff');
    await context.handleCalendarEventCheckboxToggle(check,null,null,oneoffExt,'task');
    assert.equal(api.tasks.task,true);
    assert.equal(oneoffExt.__tmTaskDone,true,'a linked one-off all-day schedule records the confirmed task state');
    assert.equal(context.resolveCalendarEventDoneState(oneoffExt),true);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('oneoff')),true,'a fresh source rebuild also reads the completed task');
    check.checked=false;
    await context.handleCalendarEventCheckboxToggle(check,null,null,oneoffExt,'task');
    assert.equal(api.tasks.task,false);
    assert.equal(context.resolveCalendarEventDoneState(eventExt('oneoff')),false);
    const ordinaryTaskDate={__tmSource:'taskdate',__tmTaskId:'task',__tmTaskDone:false,__tmTaskDateReadOnly:false};
    check.checked=true;
    await context.handleCalendarEventCheckboxToggle(check,null,null,ordinaryTaskDate,'task');
    assert.equal(ordinaryTaskDate.__tmTaskDone,true,'a non-recurring task date records its confirmed checked state');
    assert.equal(context.resolveCalendarEventDoneState(ordinaryTaskDate),true);
    check.checked=false;
    await context.handleCalendarEventCheckboxToggle(check,null,null,ordinaryTaskDate,'task');
    assert.equal(ordinaryTaskDate.__tmTaskDone,false);
    assert.equal(context.resolveCalendarEventDoneState(ordinaryTaskDate),false);
    assert.equal(api.counters.taskWrites,7);
    await context.setCalendarTaskCompletionMode('task',false);
    const savedModes = Array.from(await api.loadScheduleAll(), item => item.completionMode);
    api.fail();
    await assert.rejects(context.setCalendarTaskCompletionMode('task',true),/disk failed/);
    equal((await api.loadScheduleAll()).map(item => item.completionMode), savedModes);

    for(const mode of ['chip','block','allday','list']) {
        const markup=context.buildSharedPrototypeEventMarkup(api.events()[0],mode,false,'',api.settings,{viewType:'timeGridDay'});
        assert.match(markup,/tm-proto-event--completion-independent/);
        assert.match(markup,/aria-label="完成日程"/);
        assert.doesNotMatch(markup,/独立完成|分离日程/);
    }
    const plainMarkup=context.buildSharedPrototypeEventMarkup(api.events().find(e=>e.extendedProps.__tmScheduleId==='plain'),'chip',false,'',api.settings,{viewType:'timeGridDay'});
    assert.doesNotMatch(plainMarkup,/tm-proto-event--completion-independent/,'unlinked schedules do not receive the separated marker');
    assert.equal(context.dedupeMonthScheduleEvents(api.events()).length,api.events().length);
    const legacy = {...base, id:'legacy', scheduleDone:undefined};
    delete legacy.completionMode;
    api.seed([legacy]);
    api.settings.newScheduleCompletionMode = 'independent';
    const created = {...legacy, id:'new'};
    context.initializeNewScheduleCompletionMode(created);
    api.seed([legacy, created]);
    equal(api.events().map(e => e.extendedProps.__tmScheduleCompletionIndependent), [false, true]);
    assert.equal((await api.loadScheduleAll())[0].completionMode, undefined);

    const createAfterBatch = {...legacy, id:'after-batch'};
    await context.setCalendarTaskCompletionMode('task', true);
    context.initializeNewScheduleCompletionMode(createAfterBatch);
    const afterBatch = await api.loadScheduleAll();
    equal(afterBatch.map(item => context.isScheduleCompletionIndependent(item)), [false, false]);
    assert.equal(context.isScheduleCompletionIndependent(createAfterBatch), true);

    api.state.settingsStore.data.calendarTaskCompletionModes = {task:'independent'};
    api.settings.newScheduleCompletionMode = 'linked';
    const createdLinked = {...legacy, id:'new-linked'};
    context.initializeNewScheduleCompletionMode(createdLinked);
    assert.equal(context.isScheduleCompletionIndependent(legacy), true);
    assert.equal(context.isScheduleCompletionIndependent(createdLinked), false);
    assert.equal(context.isScheduleCompletionIndependent(created), true);
    const createdUnlinked = {...createdLinked, taskId:'', completionMode:undefined};
    context.initializeNewScheduleCompletionMode(createdUnlinked);
    assert.equal(createdUnlinked.completionMode, undefined);

    vm.runInContext(`
        const buildCalendarSubscriptionRange = () => ({start:new Date(2026,8,1),end:new Date(2026,10,1),startAt:Date.UTC(2026,8,1),endAt:Date.UTC(2026,10,1)});
        window.tmReadCalendarScheduleTasks = async ids => new Map(ids.map(id => [id, getCalendarTaskSnapshotById(id)]));
        const formatDateKey = date => date.toISOString().slice(0,10);
        const getScheduleSubscriptionAlarm = () => null, isDockTomatoPluginLoaded = () => false;
        const CALENDAR_SUBSCRIPTION_EVENT_LIMIT = 20000;
        ${fn('buildCalendarSubscriptionEvents')}
    `, context);
    const projected = async () => (await context.buildCalendarSubscriptionEvents({}, {wait: (_, read) => read()})).events;
    const taskCard = {title:'Plan',allDay:true,extendedProps:{__tmSource:'taskdate',__tmTaskId:'task'}};
    api.resetModes();
    for (const mode of ['independent', 'linked']) {
        api.seed([]);
        api.tasks.task = false;
        api.settings.icsExcludeCompletedSchedules = true;
        api.settings.newScheduleCompletionMode = mode;
        await context.createScheduleFromProtectedTaskDateDrop(taskCard, new Date(2026,8,30,19), new Date(2026,8,30,20));
        const [schedule] = await api.loadScheduleAll();
        assert.equal(schedule.allDay, false);
        assert.equal(schedule.completionMode, mode);
        const toggle = checked => context.handleCalendarEventCheckboxToggle(Object.assign(new context.HTMLInputElement(), {checked}),null,null,eventExt(schedule.id),'task');
        const [before] = await projected();
        await toggle(true);
        assert.equal(api.tasks.task, mode === 'linked');
        assert.equal((await projected()).length, 0, `${mode} completed timed drop must leave the subscription`);
        api.settings.icsExcludeCompletedSchedules = false;
        assert.equal((await projected()).length, 1);
        api.settings.icsExcludeCompletedSchedules = true;
        await toggle(false);
        if (mode === 'independent') api.tasks.task = true;
        assert.equal((await projected())[0].uidSeed, before.uidSeed, `${mode} uncheck must restore the same event`);
    }

    const [linked] = await api.loadScheduleAll();
    api.tasks.task = true;
    api.state.settingsStore.data.calendarTaskCompletionModes = {task:'independent'};
    api.seed([
        {...linked, id:'legacy', completionMode:undefined, scheduleDone:false, done:true},
        {...linked, id:'history', taskId:'repeatinst:20260930000000-aaaaaaa:01'},
        {...linked, id:'repeat', repeatType:'daily', occurrences:[stamp,stamp+86400000,stamp+172800000],
            completedOccurrences:[stamp], completionRefs:{[stamp+86400000]:{completionId:'completed'}}},
    ]);
    equal((await projected()).map(event=>event.uidSeed), [`schedule:legacy:${Date.parse(linked.start)}`,`schedule:repeat:${stamp+172800000}`]);
    api.resetModes();
    api.tasks.task = false;

    const planDay = '2026-09-30';
    const allDay = {title:'??',allDay:true,extendedProps:{__tmSource:'taskdate',__tmTaskId:'task',__tmCheckin:true,__tmCheckinDate:planDay}};
    const nextDayCard = {extendedProps:{...allDay.extendedProps,__tmCheckinDate:'2026-10-01',__tmTaskDone:false}};
    const checkinCard = {extendedProps:allDay.extendedProps};
    api.seed([]);
    for (const mode of ['linked', 'independent']) {
        api.settings.newScheduleCompletionMode = mode;
        await context.createScheduleFromProtectedTaskDateDrop(allDay, new Date(2026,8,30,19), new Date(2026,8,30,20));
        const createdSchedule = (await api.loadScheduleAll()).at(-1);
        assert.equal(createdSchedule.taskCheckinDate, planDay);
        assert.equal(createdSchedule.completionMode, mode);
        const beforeMove = api.events().find(event => event.id === createdSchedule.id);
        await context.persistScheduleEventTimeChange({event:{...beforeMove,start:new Date(2026,9,1,19),end:new Date(2026,9,1,20)}}, 'test-cross-day-move');
        const moved = (await api.loadScheduleAll()).find(item => item.id === createdSchedule.id);
        assert.equal(moved.taskCheckinDate, planDay);
        assert.equal(new Date(moved.start).getDate(), 1);
        const scheduleEvent = api.events().find(event => event.id === moved.id);
        assert.equal(scheduleEvent.extendedProps.__tmScheduleCheckinDate, planDay);
        api.state.calendar = {events:[checkinCard,nextDayCard,scheduleEvent]};
        await context.handleCalendarEventCheckboxToggle(Object.assign(new context.HTMLInputElement(), {checked:true}),null,null,scheduleEvent.extendedProps,'task');
        assert.equal(context.resolveCalendarEventDoneState(eventExt(moved.id)), true, 'completed state survives reload');
        assert.equal((await projected()).some(event => event.uidSeed.startsWith(`schedule:${moved.id}:`)), false, 'check-in drop uses its original plan day or independent completion');
        assert.equal(context.resolveCalendarEventDoneState(allDay.extendedProps), mode === 'linked');
        assert.equal(nextDayCard.extendedProps.__tmTaskDone, false);
        if (mode === 'linked') {
            await context.handleCalendarEventCheckboxToggle(Object.assign(new context.HTMLInputElement(), {checked:false}),null,null,allDay.extendedProps,'task');
            assert.equal(context.resolveCalendarEventDoneState(eventExt(moved.id)), false, 'unchecking the plan day clears the linked schedule');
        } else {
            await context.handleCalendarEventCheckboxToggle(Object.assign(new context.HTMLInputElement(), {checked:false}),null,null,eventExt(moved.id),'task');
            assert.equal(context.resolveCalendarEventDoneState(eventExt(moved.id)), false);
        }
    }
    equal(api.checkinWrites,[{taskId:'task',date:planDay,done:true},{taskId:'task',date:planDay,done:false}]);
    console.log('calendar schedule completion tests passed');
})().catch(error=>{console.error(error);process.exitCode=1});

if(process.argv.includes('--browser-fixture')) {
    const dir=path.join(root,'output','playwright');fs.mkdirSync(dir,{recursive:true});
    const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>日程独立完成验证</title>
<link rel="stylesheet" href="../../calendar-view.css"><style>
body{font:14px system-ui;margin:28px;background:var(--tm-cal-panel);color:var(--tm-text-color);--tm-cal-panel:#fff;--tm-cal-border:#dce0e7;--tm-primary-color:#527acc;--tm-text-color:#273242;--b3-theme-background:var(--tm-cal-panel)}
body.dark{--tm-cal-panel:#24272e;--tm-cal-border:#535965;--tm-text-color:#edf0f5}
main{max-width:800px;margin:auto}.cards{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr));padding:16px 0}.cards>div{min-width:0;position:relative}.tm-proto-event--block{height:85px}.tm-proto-event--list{min-height:36px}button{margin:6px;padding:7px 12px}#status{white-space:pre-wrap;font-size:12px}.tm-calendar-completion-setting{margin:16px 0}@media(max-width:500px){body{margin:16px}.cards{grid-template-columns:1fr}}
</style><main><label><input id="task" type="checkbox">关联任务</label><button id="theme">切换主题</button><button id="fail">下次保存失败</button><div data-tm-schedule-completion></div><div id="cards"></div><div id="status" role="status"></div></main><script>
${setup}${common}
persisted=localStorage.getItem('completion-fixture-schedules')||persisted;
storedModes=localStorage.getItem('completion-fixture-modes')||'{}';state.settingsStore.data.calendarTaskCompletionModes=JSON.parse(storedModes);
state.settingsStore.save=async function(){storedModes=JSON.stringify(this.data.calendarTaskCompletionModes);localStorage.setItem('completion-fixture-modes',storedModes)};
globalThis.__tmCalendar={setScheduleOccurrenceDone};
const control=bindScheduleCompletionControl(document,()=> 'task','a');
document.querySelector('[data-tm-schedule-completion-linked]').addEventListener('change',async()=>{await control.save();render()});
const events=()=>buildEventsFromSchedule(JSON.parse(persisted),new Date('2026-09-01'),new Date('2026-10-31'),settings);
function render(){const all=events();document.querySelector('#cards').innerHTML=['chip','block','allday','list'].map(mode=>'<div class="cards">'+all.map(event=>buildSharedPrototypeEventMarkup(event,mode,false,'',settings,{viewType:'timeGridDay'})).join('')+'</div>').join('');
const plain={...all[0],id:'plain',title:'普通日程',extendedProps:{__tmSource:'schedule',__tmScheduleId:'plain',__tmRepeatType:'none'}};
document.querySelector('#cards').innerHTML+='<div class="cards">'+buildSharedPrototypeEventMarkup(plain,'chip',false,'',settings,{viewType:'timeGridDay'})+'</div>';
document.querySelector('#status').textContent=JSON.stringify({task:tasks.task,checks:all.map(e=>resolveCalendarEventDoneState(e.extendedProps)),taskWrites,scheduleWrites});}
document.querySelector('#cards').addEventListener('change',async event=>{if(!event.target.matches('[data-tm-proto-check]'))return;const e=events().find(e=>e.id===event.target.dataset.tmProtoCheck);try{await handleCalendarEventCheckboxToggle(event.target,event.target.closest('.tm-proto-event'),null,e.extendedProps,'task');localStorage.setItem('completion-fixture-schedules',persisted);render()}catch(error){document.querySelector('#status').textContent=error.message}});
document.querySelector('#task').onchange=event=>{tasks.task=event.target.checked;render()};
document.querySelector('#theme').onclick=()=>document.body.classList.toggle('dark');document.querySelector('#fail').onclick=()=>{failNext=true};render();
</script></html>`;
    new vm.Script(html.split('<script>')[1].split('</script>')[0]);
    fs.writeFileSync(path.join(dir,'calendar-schedule-completion.html'),html);
}
