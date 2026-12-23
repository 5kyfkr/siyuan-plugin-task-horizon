'use strict';

const assert = require('node:assert/strict');
const fs = require('./i18n-source-fixture');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/63-summary-runtime.js'), 'utf8');
const taskUtilsSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/task-runtime/50-task-model-and-repeat-utils.js'), 'utf8');
const recurringRuntimeSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/task-runtime/54-recurring-task-runtime.js'), 'utf8');
const cssSource = fs.readFileSync(path.join(root, 'task-horizon.css'), 'utf8');
const segment = (start, end) => {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    assert.notEqual(from, -1, `missing segment start: ${start}`);
    assert.notEqual(to, -1, `missing segment end: ${end}`);
    return source.slice(from, to);
};

const chinaTimeSource = segment('function __tmSummaryFormatChinaDateTime', 'function __tmSummaryRangeFromPreset');
const chinaTimeContext = {};
vm.createContext(chinaTimeContext);
vm.runInContext(`${chinaTimeSource}\nthis.formatChinaTime = __tmSummaryFormatChinaDateTime;`, chinaTimeContext);
assert.equal(
    vm.runInContext("formatChinaTime(new Date('2026-01-01T00:30:45Z'))", chinaTimeContext),
    '2026-01-01 08:30:45',
    'summary generation time must be formatted in Asia/Shanghai',
);
assert.doesNotMatch(source, /new Date\(\)\.toISOString\(\)/, 'summary generation time must not fall back to UTC ISO text');

const comparatorSource = segment('function __tmSummaryCompareTasksByCompletion', 'function __tmSummaryCollectTasks');
const comparatorContext = {};
vm.createContext(comparatorContext);
vm.runInContext(`${comparatorSource}\nthis.compareTasks = __tmSummaryCompareTasksByCompletion;`, comparatorContext);
assert.ok(
    comparatorContext.compareTasks({ completedAtTs: 200, content: '晚' }, { completedAtTs: 100, content: '早' }) > 0,
    'tasks completed later must sort after earlier tasks',
);
assert.ok(
    comparatorContext.compareTasks({ completedAtTs: 0, content: '无时间' }, { completedAtTs: 100, content: '有时间' }) < 0,
    'tasks without a completion time must keep a stable position before timed tasks',
);
assert.match(source, /completedAtTs,[\s\S]*out\.sort\(__tmSummaryCompareTasksByCompletion\)/, 'summary rows must retain and sort by the full completion timestamp');

assert.match(source, /date: '按日期分组'/, 'summary grouping must offer the task date used for filtering');
assert.match(source, /groupBy === 'date'[\s\S]*未设置日期/, 'date grouping must retain tasks without a matching date');
assert.match(source, /const missingDate = '未设置日期'[\s\S]*localeCompare/, 'date sections must sort from missing and early dates to later dates');
assert.match(source, /data-tm-summary="fieldStartDate">开始日期<\/label>/, 'summary fields must expose start date independently');
assert.match(source, /data-tm-summary="fieldDueDate">截止日期<\/label>/, 'summary fields must expose due date independently');
assert.match(source, /data-tm-summary="fieldCompletionDate">完成日期<\/label>/, 'summary fields must expose completion date independently');
assert.match(source, /renderTaskDates[\s\S]*task\.startDate[\s\S]*task\.dueDate[\s\S]*task\.completionDate/, 'summary rows must expose start, due and completion dates separately');
assert.match(source, /data-tm-summary="fieldRemark">备注<\/label>/, 'summary fields must expose task remarks independently');
assert.doesNotMatch(source, /日期口径：已完成按完成日期，未完成按截止日期。/, 'summary filters must not display a redundant date-rule explanation');
assert.match(cssSource, /\.tm-summary-reading, \.tm-summary-preview \{[^}]*font-size: 14px/, 'both summary views use the same readable type size');
assert.match(source, /function __tmSummaryExpandRecurringTasks[\s\S]*__tmNormalizeTaskRepeatHistory[\s\S]*__tmBuildRecurringInstanceTask/, 'summary loading must expand recurring task history through the shared virtual-instance builder');
assert.match(source, /currentCompletedAt[\s\S]*historyItem\?\.completedAt[\s\S]*return;/, 'a currently completed recurring task must not duplicate the matching history instance');
assert.match(source, /function __tmSummaryRecurringLabel[\s\S]*循环任务 · 第 [\s\S]* 次/, 'recurring task rows must expose their occurrence label');
const recurringExpandSource = segment('function __tmSummaryExpandRecurringTasks', 'async function __tmSummaryLoadTasksByDocs');
const recurringContext = {
    __tmNormalizeTaskRepeatHistory(value) { return Array.isArray(value) ? value : []; },
    __tmBuildRecurringInstanceTask(task, historyItem, index) {
        return {
            id: `repeatinst:${task.id}:${index}`,
            sourceTaskId: task.id,
            isRecurringInstance: true,
            recurringOccurrenceNumber: historyItem.occurrenceNumber,
            recurringTotalOccurrences: historyItem.totalOccurrences,
        };
    },
};
vm.createContext(recurringContext);
vm.runInContext(`${recurringExpandSource}\nthis.expandRecurring = __tmSummaryExpandRecurringTasks;`, recurringContext);
const expandedRecurring = recurringContext.expandRecurring([{
    id: 'source-task',
    done: true,
    taskCompleteAt: '2026-08-12 09:00:00',
    repeatHistory: [
        { completedAt: '2026-08-12 09:00:00', occurrenceNumber: 2, totalOccurrences: 3 },
        { completedAt: '2026-08-11 09:00:00', occurrenceNumber: 1, totalOccurrences: 3 },
    ],
}]);
assert.equal(expandedRecurring.length, 2, 'recurring summary expansion must include history without duplicating the current completed occurrence');
assert.equal(expandedRecurring[1].sourceTaskId, 'source-task', 'expanded recurring history must retain the source task identity');
assert.match(source, /focusDuration: __tmSummaryFormatFocusDuration\(task\)/, 'summary focus duration must use the actual Tomato duration formatter');
assert.doesNotMatch(source, /focusDuration: __tmFormatDurationDisplayValue\(task\.duration/, 'summary focus duration must not use the estimated task duration');
assert.match(source, /data-tm-summary="fieldFocusDuration">专注时长<\/label>/, 'summary field controls must offer focus duration');
assert.match(source, /data-tm-summary-multi-option[\s\S]*data-tm-summary-option-group/, 'summary status and option pickers must use checkbox-based multi-select controls');
assert.match(source, /data-tm-summary-custom-filter/, 'custom single- and multi-select columns must each expose an option filter');
assert.match(source, /data-tm-summary-custom-field-display/, 'custom single- and multi-select columns must each expose a display-field toggle');
assert.match(source, /statusIds: __tmSummaryReadStatusIds[\s\S]*customFieldFilters: __tmSummaryReadCustomFieldFilters/, 'multi-select filters must be read into the persisted summary state');
assert.match(source, /const priorityPickerMarkup = __tmSummaryRenderMultiPicker\(/, 'importance filtering must use the shared multi-select picker');
assert.match(source, /key: 'priority'/, 'importance picker must use the independent priority-selection state');
assert.match(source, /priorityIds: __tmSummaryReadMultiPicker\(root, 'priority'\)/, 'multiple importance selections must be persisted');
const filters = segment('<aside class="tm-summary-toolbar"', '</aside>');
assert.ok(filters.includes('${customFieldFilterMarkup}') && filters.includes('tm-summary-custom'), 'custom fields belong in a collapsible part of the filter rail');
assert.match(source, /class="tm-summary-tools"[\s\S]*data-tm-summary="groupBy"[\s\S]*tm-summary-fields/, 'grouping and display fields are preview options');
assert.match(source, /data-tm-summary-picker-placeholder="\$\{esc\(defaultLabel\)\}"/, 'an empty custom-field filter trigger must keep its unfiltered placeholder');
assert.match(source, /document\.addEventListener\('pointerdown', closeOtherPickers, true\)/, 'pointering outside the summary modal must close all open pickers');
assert.match(source, /picker !== activePicker\) picker\.open = false/, 'opening or interacting with one picker must close every other picker');
assert.ok(source.includes('showFocusDuration && t.focusDuration') && source.includes('`专注时长:${t.focusDuration}`'), 'summary markdown must render enabled focus duration values');
assert.match(taskUtilsSource, /tomatoMinutes: String\(entry\.tomatoMinutes[\s\S]*tomatoHours: String\(entry\.tomatoHours/, 'recurring history must retain actual Tomato duration snapshots');
assert.match(taskUtilsSource, /tomatoMinutes: String\(history\.tomatoMinutes[\s\S]*tomatoHours: String\(history\.tomatoHours/, 'recurring virtual tasks must expose their own actual Tomato duration snapshot');
assert.match(recurringRuntimeSource, /tomatoMinutes:[\s\S]*tomatoHours:[\s\S]*__tmSettleTomatoAfterTaskDone[\s\S]*task = await __tmReadTaskMutationBaseline/, 'recurring completion must snapshot Tomato duration after the timer is settled');

const focusFormatterSource = segment('function __tmSummaryFormatFocusDuration', 'function __tmSummaryCollectTasks');
const focusFormatterContext = {
    SettingsStore: {
        data: {
            enableTomatoIntegration: true,
            tomatoSpentAttrMode: 'minutes',
            durationFormat: 'hours',
        },
    },
    __tmParseNumber(value) {
        const amount = Number(value);
        return Number.isFinite(amount) ? amount : Number.NaN;
    },
    __tmGetTaskTomatoFocusValues(task) {
        return {
            tomatoMinutes: Number(task?.tomatoMinutes ?? task?.tomato_minutes) || 0,
            tomatoHours: Number(task?.tomatoHours ?? task?.tomato_hours) || 0,
            tomatoCount: Number(task?.tomatoCount ?? task?.tomato_count) || 0,
        };
    },
    __tmFormatSpentHours(value) {
        const amount = Number(value);
        return Number.isFinite(amount) && amount > 0 ? `${Math.round(amount * 100) / 100}h` : '';
    },
};
vm.createContext(focusFormatterContext);
vm.runInContext(`${focusFormatterSource}\nthis.formatFocusDuration = __tmSummaryFormatFocusDuration;`, focusFormatterContext);
assert.equal(
    focusFormatterContext.formatFocusDuration({ tomatoMinutes: '90', tomatoHours: '8' }),
    '1.5h',
    'hour display format must convert the selected Tomato minute attribute without reading the hour attribute',
);
focusFormatterContext.SettingsStore.data.tomatoSpentAttrMode = 'hours';
focusFormatterContext.SettingsStore.data.durationFormat = 'minutes';
assert.equal(
    focusFormatterContext.formatFocusDuration({ tomatoMinutes: '999', tomatoHours: '1.25' }),
    '75min',
    'minute display format must convert the selected Tomato hour attribute without reading the minute attribute',
);
assert.match(source, /Object.assign\(ctx, scope, \{ readToken, summaryTasks: tasks,.*summaryH2ResolvedIds: new Set/, 'a new summary snapshot replaces old tasks, repeat instances and heading metadata atomically');
assert.match(source, /class="tm-summary-toolbar"/, 'summary filters must expose a scoped toolbar for plugin appearance');
assert.match(source, /const isMobileSummary = __tmIsRuntimeMobileClient\(\)/, 'desktop Dock mobile controls must not force a full-screen summary');
assert.match(source, /tm-summary-modal\$\{isMobileSummary \? ' tm-modal--mobile' : ''\}/, 'mobile summaries must opt into the shared full-screen modal state');
assert.match(source, /className = 'tm-box tm-summary-box'/, 'summary sizing must be scoped instead of relying on fixed inline dimensions');
assert.doesNotMatch(source, /width:min\(960px,95vw\);height:min\(88vh,860px\)/, 'inline desktop dimensions must not prevent the mobile modal from filling its host');
assert.match(source, /__tmApplyMobileBrowserViewportMetrics\(state\.summaryModal\)/, 'mobile browser summaries must use the shared visible viewport metrics');
assert.match(cssSource, /\.tm-summary-modal:not\(\.tm-modal--mobile\) \.tm-summary-box \{[^}]*width: min\(1024px, 100% - 24px\);[^}]*height: min\(636px, 100% - 24px\);/, 'desktop summaries have a compact bounded initial size');
assert.match(cssSource, /\.tm-summary-modal\.tm-modal--mobile \.tm-summary-box \{[\s\S]*width: 100%;[\s\S]*height: 100%;[\s\S]*border-radius: 0;/, 'mobile summary boxes must fill the available viewport without inset corners');
assert.match(cssSource, /@media \(max-width: 800px\)[\s\S]*\.is-filtering \.tm-summary-toolbar/, 'narrow summaries switch to a filter drawer');
assert.match(cssSource, /\.tm-summary-modal\.tm-modal--mobile \.tm-summary-footer \{[\s\S]*safe-area-inset-bottom/, 'mobile summary actions must respect the bottom safe area');
assert.doesNotMatch(source, /type="date"/, 'all summary date ranges must use the existing time hub');
assert.match(source, /window\.tmOpenTaskTimeHub\('', anchor, \{[\s\S]*draft: true, groupRange: true/, 'date filtering must never save task changes');
assert.doesNotMatch(filters, /_report/, 'reports should not duplicate the time presets');

const bulkLoader = segment('async function __tmSummaryLoadTasksByDocs', 'async function __tmReadCompleteTaskRows');
const fallbackLoader = segment('async function __tmReadCompleteTaskRows', 'async function __tmSummaryEnsureH2Contexts');
assert.doesNotMatch(`${bulkLoader}\n${fallbackLoader}`, /fetchH2Contexts/, 'opening the summary must not load heading context eagerly');
assert.match(source, /function __tmSummaryEnsureH2Contexts[\s\S]*groupBy[\s\S]*!== 'h2'[\s\S]*API\.fetchH2Contexts/, 'heading context must load only when grouping by heading');
assert.match(source, /!refresh && ctx\.readToken && __tmIsTaskReadTokenCurrent\(ctx\.readToken\)\) return false/, 'filtering the same version must reuse task rows and heading metadata');
const groupScope = segment('async function __tmSummaryBuildGroupScope', 'function __tmSummaryStatusName');
assert.doesNotMatch(groupScope, /state\.(flatTasks|taskTree)|__tmExpandSourceEntryDocIds/, 'summary membership must not depend on the view or duplicate source expansion');
assert.match(groupScope, /__tmResolveCompleteTaskGroupScopes\(groups, false\)/, 'the global summary must expand document sources, not the parents of referenced blocks');
const loader = fs.readFileSync(path.join(root, 'src/task-horizon/main/task-runtime/53c-document-loader-runtime.js'), 'utf8');
assert.match(loader, /function __tmResolveCompleteTaskGroupScopes[\s\S]*Promise\.all\(groups[\s\S]*__tmResolveCompleteTaskDocIds\(gid, false, includeOtherBlocks\)/, 'each named group must use the shared complete resolver concurrently');
assert.match(loader, /function __tmResolveCompleteTaskDocIds[\s\S]*__tmResolveDocGroupFreshIds\(__tmBuildDocGroupLoaderContext\(\{\s*groupId, includeQuickAddDoc, completeScope: true/, 'shared reads must bypass view limits and stale scope caches');
assert.match(loader, /function __tmResolveDocGroupFreshIds[\s\S]*Promise\.all\([\s\S]*__tmExpandSourceEntryDocIds\(entry,/, 'sources must still expand concurrently');
assert.match(source, /const __TM_SUMMARY_FILTER_STORAGE_KEY = 'tm_summary_filter'/, 'summary filters must use a dedicated Task Horizon local storage key');
assert.match(source, /function __tmSummaryLoadSavedFilter[\s\S]*Storage\.get\(__TM_SUMMARY_FILTER_STORAGE_KEY/, 'opening the summary must load the previous filter');
assert.match(source, /function __tmSummarySaveFilter[\s\S]*Storage\.set\(__TM_SUMMARY_FILTER_STORAGE_KEY/, 'summary filter changes must persist locally');
assert.match(source, /const savedFilter = __tmSummaryLoadSavedFilter\(\)[\s\S]*__tmSummaryApplySavedFilter\(root, savedFilter\)/, 'available summary controls must restore before data loading');
assert.match(source, /__tmSummaryRefreshDocOptions\(root, ctx\);[\s\S]*__tmSummaryApplySavedFilter\(root, savedFilter, \{ includeDoc: true \}\)/, 'the saved document must restore after its option list is available');
assert.match(source, /const commit = async[\s\S]*__tmSummarySaveFilter\(filter\)[\s\S]*root\.addEventListener\('change'[\s\S]*void commit\(\)/, 'every summary filter change must save the latest state');
assert.match(source, /control\.tagName === 'SELECT'[\s\S]*control\.value = exists \? next : fallback/, 'deleted groups, documents, or options must fall back to a valid filter value');
const dateSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/10-stores-rules-and-cache.js'), 'utf8');
const dateValidator = dateSource.slice(dateSource.indexOf('function __tmIsCustomDateValue('), dateSource.indexOf('function __tmNormalizeCustomFieldDef('));
const savedFilterNormalizerSource = segment('function __tmSummaryNormalizeOptionIds', 'function __tmSummaryLoadSavedFilter');
const savedFilterContext = {
    __tmNormalizeDateOnly(value) {
        const text = String(value || '').trim();
        return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
    },
};
vm.createContext(savedFilterContext);
vm.runInContext(dateValidator, savedFilterContext);
vm.runInContext(`${savedFilterNormalizerSource}\nthis.normalizeSavedFilter = __tmSummaryNormalizeSavedFilter;`, savedFilterContext);
assert.deepEqual(
    JSON.parse(JSON.stringify(savedFilterContext.normalizeSavedFilter({
        preset: 'custom',
        start: '2026-08-01',
        end: '2026-08-12',
        groupId: 'group-a',
        docId: 'doc-a',
        status: 'doing',
        priority: 'high',
        groupBy: 'date',
        fields: { taskName: true, docName: true, priority: false, status: true, startDate: true, dueDate: true, completionDate: false, focusDuration: true, remark: true },
    }))),
    {
    preset: 'custom',
        start: '2026-08-01',
        end: '2026-08-12',
        groupId: 'group-a',
        docId: 'doc-a',
        statusIds: ['doing'],
        priorityIds: ['high'],
        customFieldFilters: {},
        groupBy: 'date',
        fields: { taskName: true, docName: true, priority: false, status: true, startDate: true, dueDate: true, completionDate: false, focusDuration: true, remark: true, schedules: true, customFieldIds: [] },
    },
    'a valid custom summary range and all filter fields must survive normalization',
);
const legacyDateFilter = savedFilterContext.normalizeSavedFilter({ fields: { date: true } });
assert.equal(legacyDateFilter.fields.dueDate, true, 'legacy date-field selections must enable due date display');
assert.equal(legacyDateFilter.fields.completionDate, true, 'legacy date-field selections must enable completion date display');
assert.equal(legacyDateFilter.fields.startDate, false, 'legacy date-field selections must not implicitly enable start date display');
assert.equal(legacyDateFilter.fields.remark, false, 'legacy summary filters must leave the optional remark field disabled');
for (const preset of ['today', 'this_week', 'last_week']) {
    const migrated = savedFilterContext.normalizeSavedFilter({ preset: `${preset}_report`, statusIds: ['doing'] });
    assert.equal(migrated.preset, preset);
    assert.equal(migrated.groupBy, 'report');
    assert.equal(migrated.statusIds[0], 'doing');
    assert.equal(savedFilterContext.normalizeSavedFilter(migrated).groupBy, 'report');
}
const repairedFilter = savedFilterContext.normalizeSavedFilter({ preset: 'broken', priority: 'urgent', groupBy: 'broken', start: 'not-a-date' });
assert.equal(repairedFilter.preset, 'this_week', 'an invalid saved preset must fall back to the original weekly default');
assert.deepEqual(Array.from(repairedFilter.priorityIds), ['__all__'], 'an invalid saved priority must fall back to all priorities');
assert.equal(repairedFilter.groupBy, 'status', 'an invalid saved grouping must fall back to status');
assert.equal(repairedFilter.start, '', 'an invalid saved custom date must be discarded');
assert.deepEqual(Array.from(savedFilterContext.normalizeSavedFilter({ status: 'doing' }).statusIds), ['doing'], 'legacy single-status filters must normalize to a one-item selection');
assert.deepEqual(Array.from(savedFilterContext.normalizeSavedFilter({ statusIds: ['__all__', 'doing', 'done'] }).statusIds), ['__all__'], 'all statuses must clear competing selected status values');
assert.deepEqual(Array.from(savedFilterContext.normalizeSavedFilter({ priority: 'high' }).priorityIds), ['high'], 'legacy single-priority filters must normalize to a one-item selection');
assert.deepEqual(Array.from(savedFilterContext.normalizeSavedFilter({ priorityIds: ['high', 'low', 'high'] }).priorityIds), ['high', 'low'], 'multi-priority filters must deduplicate selected values');
assert.deepEqual(Array.from(savedFilterContext.normalizeSavedFilter({ priorityIds: ['__all__', 'high'] }).priorityIds), ['__all__'], 'all priorities must clear competing selected values');
assert.deepEqual(JSON.parse(JSON.stringify(savedFilterContext.normalizeSavedFilter({
    customFieldFilters: { tags: { optionIds: ['one', 'two', 'one'], includeEmpty: true } },
    fields: { customFieldIds: ['tags', 'tags', 'removed'] },
}))), {
    preset: 'this_week', start: '', end: '', groupId: '__all__', docId: '__all__', statusIds: ['__all__'], priorityIds: ['__all__'], customFieldFilters: { tags: { optionIds: ['one', 'two'], includeEmpty: true } }, groupBy: 'status',
        fields: { taskName: true, docName: false, priority: false, status: false, startDate: false, dueDate: false, completionDate: false, focusDuration: false, remark: false, schedules: true, customFieldIds: ['tags', 'removed'] },
}, 'custom option filters and selected custom field display IDs must be deduplicated and preserved');

const multiPickerSource = segment('function __tmSummaryNormalizeOptionIds', 'function __tmSummaryNormalizeSavedFilter');
const multiPickerContext = {};
vm.createContext(multiPickerContext);
vm.runInContext(`${multiPickerSource}\nthis.handleMultiOptionChange = __tmSummaryHandleMultiOptionChange; this.readMultiPicker = __tmSummaryReadMultiPicker;`, multiPickerContext);
const pickerLabel = { textContent: '' };
pickerLabel.dataset = { tmSummaryPickerPlaceholder: '阶段' };
const picker = { querySelector: () => pickerLabel };
const statusPickerOptions = [
    { value: '__all__', dataset: { tmSummaryOptionGroup: 'status', tmSummaryOptionLabel: '全部状态', tmSummaryAllOption: '__all__' }, checked: true },
    { value: 'todo', dataset: { tmSummaryOptionGroup: 'status', tmSummaryOptionLabel: '待办' }, checked: false },
    { value: 'doing', dataset: { tmSummaryOptionGroup: 'status', tmSummaryOptionLabel: '进行中' }, checked: false },
].map((option) => ({ ...option, closest: () => picker }));
const priorityPickerOptions = [
    { value: '__all__', dataset: { tmSummaryOptionGroup: 'priority', tmSummaryOptionLabel: '全部重要性', tmSummaryAllOption: '__all__' }, checked: true },
    { value: 'high', dataset: { tmSummaryOptionGroup: 'priority', tmSummaryOptionLabel: '高' }, checked: false },
    { value: 'low', dataset: { tmSummaryOptionGroup: 'priority', tmSummaryOptionLabel: '低' }, checked: false },
].map((option) => ({ ...option, closest: () => picker }));
const customPickerOptions = [
    { value: 'option:one', dataset: { tmSummaryOptionGroup: 'custom:phase', tmSummaryOptionLabel: '阶段一' }, checked: false },
    { value: '__empty__', dataset: { tmSummaryOptionGroup: 'custom:phase', tmSummaryOptionLabel: '未设置' }, checked: false },
].map((option) => ({ ...option, closest: () => picker }));
const pickerRoot = {
    querySelectorAll(selector) {
        const options = [...statusPickerOptions, ...priorityPickerOptions, ...customPickerOptions];
        return selector.includes(':checked') ? options.filter((option) => option.checked) : options;
    },
};
statusPickerOptions[1].checked = true;
multiPickerContext.handleMultiOptionChange(pickerRoot, statusPickerOptions[1]);
statusPickerOptions[2].checked = true;
multiPickerContext.handleMultiOptionChange(pickerRoot, statusPickerOptions[2]);
assert.deepEqual(Array.from(multiPickerContext.readMultiPicker(pickerRoot, 'status')), ['todo', 'doing'], 'status options must support selecting multiple values');
statusPickerOptions[0].checked = true;
multiPickerContext.handleMultiOptionChange(pickerRoot, statusPickerOptions[0]);
assert.deepEqual(Array.from(multiPickerContext.readMultiPicker(pickerRoot, 'status')), ['__all__'], 'the all-status option must clear other selections');
priorityPickerOptions[1].checked = true;
multiPickerContext.handleMultiOptionChange(pickerRoot, priorityPickerOptions[1]);
priorityPickerOptions[2].checked = true;
multiPickerContext.handleMultiOptionChange(pickerRoot, priorityPickerOptions[2]);
assert.deepEqual(Array.from(multiPickerContext.readMultiPicker(pickerRoot, 'priority')), ['high', 'low'], 'priority options must support selecting multiple values');
customPickerOptions[0].checked = true;
multiPickerContext.handleMultiOptionChange(pickerRoot, customPickerOptions[0]);
customPickerOptions[1].checked = true;
multiPickerContext.handleMultiOptionChange(pickerRoot, customPickerOptions[1]);
assert.deepEqual(Array.from(multiPickerContext.readMultiPicker(pickerRoot, 'custom:phase')), ['option:one', '__empty__'], 'custom-field filters must allow multiple values plus the unset choice');
customPickerOptions[0].checked = false;
multiPickerContext.handleMultiOptionChange(pickerRoot, customPickerOptions[0]);
customPickerOptions[1].checked = false;
multiPickerContext.handleMultiOptionChange(pickerRoot, customPickerOptions[1]);
assert.equal(pickerLabel.textContent, '阶段', 'a custom-field picker must show its field name when no filter option is selected');

const summaryDateHelpersSource = segment('function __tmSummaryDateKeyFromTs', 'async function __tmSummaryBuildDocNameMapByGroups');
const collectorSource = segment('function __tmSummaryCollectTasks', 'function __tmSummaryGenerateMarkdown');
let collectorCustomFieldDefs = [];
const collectorContext = {
    __tmParseTimeToTs(value) {
        const ts = Date.parse(String(value || '').trim());
        return Number.isFinite(ts) ? ts : 0;
    },
    __tmSummaryGetGroupIds(filter) {
        return Array.isArray(filter?.groupIds) ? filter.groupIds : ['__all__'];
    },
    __tmIsTaskDoneEffective(task) {
        return task?.done === true;
    },
    __tmIsTaskActive(task) {
        return task?.done !== true && task?.customStatus !== 'canceled';
    },
    __tmResolveTaskStatusId(task) {
        return String(task?.customStatus || (task?.done ? 'done' : 'todo'));
    },
    __tmGetCustomFieldDefs() {
        return collectorCustomFieldDefs;
    },
    __tmIsCustomFieldApplicableToTask(field, task) {
        return !Array.isArray(field?.docIds) || field.docIds.includes(String(task?.docId || ''));
    },
    __tmGetTaskCustomFieldValue(task, fieldId) {
        return task?.customFieldValues?.[fieldId] ?? '';
    },
    __tmNormalizeCustomFieldValue(field, value) {
        return field?.type === 'multi' ? (Array.isArray(value) ? value : []) : String(value || '');
    },
    __tmSerializeCustomFieldValue(field, value) {
        const ids = Array.isArray(value) ? value : [value];
        return ids.map((id) => field.options.find((option) => option.id === id)?.name || id).join(', ');
    },
    __tmResolveTaskMarker(task) {
        return task?.done ? 'x' : ' ';
    },
    __tmSummaryRecurringLabel() {
        return '';
    },
    __tmSummaryFormatFocusDuration() {
        return '';
    },
    __tmSummaryCompareTasksByCompletion: comparatorContext.compareTasks,
    __tmT(key) {
        return key === 'common.notSet' ? '未设置' : key;
    },
};
vm.createContext(collectorContext);
vm.runInContext(
    `${summaryDateHelpersSource}\n${collectorSource}\nthis.collectTasks = __tmSummaryCollectTasks;`,
    collectorContext,
);
const summaryFilter = {
    start: '2026-11-02',
    end: '2026-11-08',
    status: '__all__',
    priority: '__all__',
    docId: '__all__',
    groupIds: ['__all__'],
};
const summaryTaskContext = {
    docNameMap: { doc: 'Doc' },
    docGroupIdsMap: { doc: ['group'] },
    summaryTasks: [
        { id: 'active-in-range', content: 'Active', done: false, completionTime: '2026-11-05', custom_remark: 'Task note', docId: 'doc' },
        { id: 'done-in-range', content: 'Done', done: true, completionTime: '2026-10-20', taskCompleteAt: '2026-11-04T10:00:00+08:00', docId: 'doc' },
        { id: 'active-outside', content: 'Active outside', done: false, completionTime: '2026-11-09', docId: 'doc' },
        { id: 'done-outside', content: 'Done outside', done: true, completionTime: '2026-11-06', taskCompleteAt: '2026-10-20T10:00:00+08:00', docId: 'doc' },
        { id: 'active-no-date', content: 'No date', done: false, docId: 'doc' },
    ],
};
const lateHistory = collectorContext.collectTasks({ ...summaryTaskContext, summaryTasks: [{
    id: 'repeatinst:source:1', isRecurringInstance: true, sourceTaskId: 'source', docId: 'doc', done: true,
    recurringSourceDue: '2026-11-02', taskCompleteAt: '2026-11-04T10:00:00', completionTime: '2026-11-04T10:00:00',
}] }, summaryFilter)[0];
assert.equal(lateHistory.plannedDate, '2026-11-02');
const collectedRangeTasks = collectorContext.collectTasks(summaryTaskContext, summaryFilter);
assert.deepEqual(
    Array.from(collectedRangeTasks, (task) => task.id).sort(),
    ['active-in-range', 'done-in-range'],
    'bounded summaries must filter unfinished tasks by planned date overlap and completed tasks by completion date',
);
assert.equal(collectedRangeTasks.find((task) => task.id === 'active-in-range')?.dueDate, '2026-11-05', 'summary rows must retain the due date');
assert.equal(collectedRangeTasks.find((task) => task.id === 'active-in-range')?.remark, 'Task note', 'summary rows must retain the task remark');
assert.equal(collectedRangeTasks.find((task) => task.id === 'done-in-range')?.completionDate, '2026-11-04', 'summary rows must retain the completion date');
const collectedUndoneTasks = collectorContext.collectTasks(summaryTaskContext, { ...summaryFilter, status: '__undone__' });
assert.deepEqual(Array.from(collectedUndoneTasks, (task) => task.id), ['active-in-range'], 'unfinished status filtering must compose with planned-date filtering');
const collectedAllTimeTasks = collectorContext.collectTasks(summaryTaskContext, { ...summaryFilter, start: '', end: '' });
assert.ok(collectedAllTimeTasks.some((task) => task.id === 'active-no-date'), 'all-time summaries must retain unfinished tasks without a due date');

const dateRangeCases = [
    ['starts-in-range', { startDate: '2026-11-04', completionTime: '2026-11-12' }, true],
    ['covers-range', { startDate: '2026-10-28', completionTime: '2026-11-15' }, true],
    ['ends-in-range', { startDate: '2026-10-28', completionTime: '2026-11-05' }, true],
    ['inside-range', { startDate: '2026-11-03', completionTime: '2026-11-06' }, true],
    ['before-range', { startDate: '2026-10-25', completionTime: '2026-11-01' }, false],
    ['after-range', { startDate: '2026-11-09', completionTime: '2026-11-15' }, false],
    ['starts-on-last-day', { startDate: '2026-11-08', completionTime: '2026-11-12' }, true],
    ['ends-on-first-day', { startDate: '2026-10-28', completionTime: '2026-11-02' }, true],
    ['start-only-inside', { startDate: '2026-11-04' }, true],
    ['start-only-before', { startDate: '2026-11-01' }, false],
    ['start-only-after', { startDate: '2026-11-09' }, false],
    ['due-only-inside', { completionTime: '2026-11-05' }, true],
    ['no-dates', {}, false],
    ['snake-case-dates', { start_date: '2026-11-04', completion_time: '2026-11-12' }, true],
    ['reversed-dates', { startDate: '2026-11-15', completionTime: '2026-10-28' }, true],
    ['dates-with-time', { startDate: '2026-11-08T23:59:59+08:00', completionTime: '2026-11-12T12:00:00+08:00' }, true],
    ['done-in-period', { done: true, startDate: '2026-10-01', completionTime: '2026-10-20', taskCompleteAt: '2026-11-04T10:00:00+08:00' }, true],
    ['done-before-period', { done: true, startDate: '2026-10-28', completionTime: '2026-11-15', taskCompleteAt: '2026-11-01T10:00:00+08:00' }, false],
    ['done-after-period', { done: true, startDate: '2026-10-28', completionTime: '2026-11-15', taskCompleteAt: '2026-11-09T10:00:00+08:00' }, false],
    ['done-without-completion-date', { done: true, startDate: '2026-10-28', completionTime: '2026-11-15' }, false],
];
const dateRangeContext = {
    docNameMap: {},
    docGroupIdsMap: {},
    summaryTasks: dateRangeCases.map(([id, dates]) => ({ id, content: id, docId: 'doc', done: false, ...dates })),
};
const dateRangeTasks = collectorContext.collectTasks(dateRangeContext, summaryFilter);
const dateRangeTaskIds = new Set(dateRangeTasks.map((task) => task.id));
dateRangeCases.forEach(([id, , expected]) => {
    assert.equal(dateRangeTaskIds.has(id), expected, `summary date matching: ${id}`);
});
assert.equal(dateRangeTasks.find((task) => task.id === 'covers-range')?.dateKey, '2026-11-15', 'overlap filtering must preserve the original date used for grouping');
assert.equal(dateRangeTasks.find((task) => task.id === 'covers-range')?.startDate, '2026-10-28', 'summary rows must retain the start date');
assert.equal(dateRangeTasks.find((task) => task.id === 'covers-range')?.dueDate, '2026-11-15', 'overlap filtering must preserve the actual due date');
const openStartTasks = collectorContext.collectTasks(dateRangeContext, { ...summaryFilter, start: '' });
assert.ok(openStartTasks.some((task) => task.id === 'covers-range'), 'an end-only filter must include tasks that start before its end');
assert.ok(openStartTasks.some((task) => task.id === 'before-range'), 'an end-only filter must allow earlier tasks');
assert.ok(!openStartTasks.some((task) => task.id === 'after-range'), 'an end-only filter must exclude tasks starting after its end');
assert.ok(!openStartTasks.some((task) => task.id === 'no-dates'), 'an end-only filter must exclude tasks without dates');
const openEndTasks = collectorContext.collectTasks(dateRangeContext, { ...summaryFilter, end: '' });
assert.ok(openEndTasks.some((task) => task.id === 'covers-range'), 'a start-only filter must include tasks ending after its start');
assert.ok(openEndTasks.some((task) => task.id === 'after-range'), 'a start-only filter must allow later tasks');
assert.ok(!openEndTasks.some((task) => task.id === 'before-range'), 'a start-only filter must exclude tasks ending before its start');
assert.ok(!openEndTasks.some((task) => task.id === 'no-dates'), 'a start-only filter must exclude tasks without dates');
const allDateRangeTasks = collectorContext.collectTasks(dateRangeContext, { ...summaryFilter, start: '', end: '' });
assert.equal(allDateRangeTasks.length, dateRangeCases.length, 'an all-time summary must retain all tasks regardless of their dates');
const activeDateRangeTasks = collectorContext.collectTasks(dateRangeContext, { ...summaryFilter, status: '__undone__' });
assert.ok(activeDateRangeTasks.some((task) => task.id === 'covers-range'), 'unfinished status filtering must retain overlapping tasks');
assert.ok(activeDateRangeTasks.every((task) => !task.done), 'unfinished status filtering must exclude completed tasks');

collectorCustomFieldDefs = [
    { id: 'tags', name: '标签', type: 'multi', options: [{ id: 'tag-a', name: '甲' }, { id: 'tag-b', name: '乙' }] },
    { id: 'category', name: '分类', type: 'single', docIds: ['doc'], options: [{ id: 'cat-1', name: '一类' }, { id: 'cat-2', name: '二类' }] },
];
const customFieldTasks = [
    { id: 'custom-a', content: 'A', done: false, customStatus: 's1', docId: 'doc', customFieldValues: { tags: ['tag-a'], category: '' } },
    { id: 'custom-b', content: 'B', done: false, customStatus: 's2', docId: 'doc', customFieldValues: { tags: ['tag-b'], category: 'cat-1' } },
    { id: 'custom-c', content: 'C', done: false, customStatus: 's3', docId: 'doc', customFieldValues: { tags: ['tag-a'], category: 'cat-2' } },
    { id: 'custom-out-of-scope', content: 'D', done: false, customStatus: 's2', docId: 'doc-other', customFieldValues: { tags: ['tag-b'] } },
];
const customFieldContext = {
    docNameMap: { doc: 'Doc', 'doc-other': 'Other' },
    docGroupIdsMap: {},
    customFieldDefs: collectorCustomFieldDefs,
    summaryTasks: customFieldTasks,
};
vm.runInContext(dateValidator, collectorContext);
collectorCustomFieldDefs.push({ id: 'delivery', name: 'Delivery', type: 'date', options: [], docIds: ['doc'] });
customFieldTasks[0].customFieldValues.delivery = '2026-12-15';
customFieldTasks[1].customFieldValues.delivery = '2026-12-20';
const dateFilter = { ...summaryFilter, start: '', end: '', statusIds: ['__all__'], fields: { customFieldIds: ['delivery'] },
    customFieldFilters: { delivery: { from: '2026-12-15', to: '2026-12-20', includeEmpty: false } } };
assert.deepEqual(JSON.parse(JSON.stringify(savedFilterContext.normalizeSavedFilter(dateFilter).customFieldFilters)), dateFilter.customFieldFilters);
const dateSelection = collectorContext.collectTasks(customFieldContext, dateFilter);
assert.deepEqual(Array.from(dateSelection, task => task.id).sort(), ['custom-a', 'custom-b']);
assert.deepEqual(Array.from(collectorContext.collectTasks(customFieldContext, {
    ...dateFilter, customFieldFilters: { delivery: { includeEmpty: true } },
}), task => task.id), ['custom-c']);
const multiStatusAndCustomFieldTasks = collectorContext.collectTasks(customFieldContext, {
    ...summaryFilter,
    start: '', end: '',
    statusIds: ['s1', 's2'],
    customFieldFilters: {
        tags: { optionIds: ['tag-a', 'tag-b'], includeEmpty: false },
        category: { optionIds: ['cat-1'], includeEmpty: false },
    },
});
assert.deepEqual(Array.from(multiStatusAndCustomFieldTasks, (task) => task.id), ['custom-b'], 'status and options in a field must match by any selected value while different custom columns combine with AND');
const multiPriorityTasks = collectorContext.collectTasks({
    docNameMap: { doc: 'Doc' }, docGroupIdsMap: {},
    summaryTasks: [
        { id: 'high-task', content: 'High', priority: 'high', docId: 'doc' },
        { id: 'low-task', content: 'Low', priority: 'low', docId: 'doc' },
        { id: 'medium-task', content: 'Medium', priority: 'medium', docId: 'doc' },
        { id: 'no-priority-task', content: 'None', priority: 'none', docId: 'doc' },
    ],
}, {
    ...summaryFilter,
    start: '', end: '', statusIds: ['__all__'], priorityIds: ['high', 'low'],
});
assert.deepEqual(Array.from(multiPriorityTasks, (task) => task.id).sort(), ['high-task', 'low-task'], 'multiple selected priorities must match tasks with any selected priority');
const unsetCustomFieldTasks = collectorContext.collectTasks(customFieldContext, {
    ...summaryFilter,
    start: '', end: '',
    statusIds: ['__all__'],
    customFieldFilters: { category: { optionIds: [], includeEmpty: true } },
});
assert.deepEqual(Array.from(unsetCustomFieldTasks, (task) => task.id), ['custom-a'], 'the unset option must match only applicable custom fields with no value');
const customFieldDisplayTask = collectorContext.collectTasks(customFieldContext, {
    ...summaryFilter,
    start: '', end: '',
    statusIds: ['__all__'],
    fields: { customFieldIds: ['tags', 'category'] },
}).find((task) => task.id === 'custom-a');
assert.deepEqual(JSON.parse(JSON.stringify(customFieldDisplayTask.customFieldValues)), { tags: '甲', category: '未设置' }, 'selected custom single- and multi-select columns must resolve option names and display unset values');

const markdownSource = segment('function __tmSummaryFormatScheduleText', 'const __TM_SUMMARY_FILTER_STORAGE_KEY');
const markdownContext = {
    __tmSummaryFormatChinaDateTime() {
        return '2026-11-02 10:00:00';
    },
    __tmSummaryGetGroupIds(filter) {
        return Array.isArray(filter?.groupIds) ? filter.groupIds : ['__all__'];
    },
    __tmSummaryGroupLabel() {
        return '全部分组';
    },
    __tmSummaryPriorityText() {
        return '无';
    },
    Date: class extends Date {
        constructor(...args) { super(...(args.length ? args : [2026, 10, 2, 12])); }
    },
    __tmGetTaskRepeatSummary(rule) { return rule.label; },
    __tmGetCustomFieldDefs() {
        return collectorCustomFieldDefs;
    },
    __tmIsTaskActive(task) {
        return task?.done !== true;
    },
    __tmResolveTaskMarker(task) {
        return task?.done ? 'x' : ' ';
    },
    __tmSummaryStatusName(task) {
        return task?.done ? '已完成' : '未完成';
    },
};
vm.createContext(markdownContext);
vm.runInContext(`${segment('function __tmSummaryDateFmt', 'function __tmSummaryFormatChinaDateTime')}\n${markdownSource}\nthis.generateMarkdown = __tmSummaryGenerateMarkdown;`, markdownContext);
const dateMarkdown = markdownContext.generateMarkdown(dateSelection, dateFilter, customFieldContext);
assert.match(dateMarkdown, /Delivery:2026-12-15/);
assert.match(dateMarkdown, /Delivery: 2026-12-15 ~ 2026-12-20/);
const markdownTasks = [
    { content: '未完成任务', done: false, startDate: '2026-10-28', dueDate: '2026-11-05', completionDate: '', dateKey: '2026-11-05', docName: '文档', priority: 'none', level: 0, remark: '先处理合同\n再发给客户', schedules: [
        { id: 'same-name', title: '未完成任务', startMs: +new Date(2026, 10, 2, 9), endMs: +new Date(2026, 10, 2, 10), allDay: false },
        { id: 'other-name', title: '客户会议', startMs: +new Date(2026, 10, 3, 14), endMs: +new Date(2026, 10, 3, 15), allDay: false },
        { id: 'repeat-rule', title: '未完成任务', startMs: +new Date(2026, 10, 2, 9), endMs: +new Date(2026, 10, 2, 10), allDay: false, repeatRule: { label: '每周（周一、周三、周五）' } },
    ], customFieldValues: { tags: '甲、乙', category: '未设置' } },
    { content: '已完成任务', done: true, startDate: '2026-10-20', dueDate: '2026-10-20', completionDate: '2026-11-04', dateKey: '2026-11-04', docName: '文档', priority: 'none', level: 0 },
];
const markdownFilter = {
    preset: 'this_week_report',
    start: '2026-11-02',
    end: '2026-11-08',
    groupIds: ['__all__'],
    docId: '__all__',
    status: '__all__',
    priority: '__all__',
    groupBy: 'status',
    fields: { taskName: true, docName: false, priority: false, status: false, startDate: false, dueDate: true, completionDate: false, focusDuration: false, remark: true, customFieldIds: [] },
};
const detailsMarkdown = markdownContext.generateMarkdown([markdownTasks[0]], {
    ...markdownFilter,
    preset: 'all',
    fields: { ...markdownFilter.fields, dueDate: false, remark: true },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.match(detailsMarkdown, /  - 备注：先处理合同\n    再发给客户/, 'enabled remarks must render as a readable task sub-item');
assert.match(detailsMarkdown, /  - 日程：2026-11-02 09:00-10:00/, 'a schedule matching the task name must show its time without repeating its name');
assert.match(detailsMarkdown, /  - 日程：客户会议 · 2026-11-03 14:00-15:00/, 'a differently named schedule must include its title and time');
assert.match(detailsMarkdown, /每周（周一、周三、周五）/, 'an unbounded summary must show a recurring schedule rule once');
const hiddenRemarkMarkdown = markdownContext.generateMarkdown([markdownTasks[0]], {
    ...markdownFilter,
    preset: 'all',
    fields: { ...markdownFilter.fields, dueDate: false, remark: false },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.doesNotMatch(hiddenRemarkMarkdown, /先处理合同|再发给客户/, 'disabled remarks must stay out of the summary');
for (const preset of ['all', 'today_report', 'this_week_report']) {
    const task = { ...markdownTasks[0], content: '准备 材料', schedules: [
        { ...markdownTasks[0].schedules[0], title: ' 准备  材料 ' },
        { title: '讨论', startMs: +new Date(2026, 10, 3), endMs: +new Date(2026, 10, 5), allDay: true },
    ] };
    const generate = schedules => markdownContext.generateMarkdown([task], { ...markdownFilter, preset, fields: { remark: true, schedules } }, {});
    const text = generate(true);
    assert.equal((text.match(/准备\s+材料/g) || []).length, 1);
    assert.match(text, /讨论 · 2026-11-03–2026-11-04 全天/);
    assert.match(text, /先处理合同/);
    assert.doesNotMatch(generate(false), /讨论 ·|日程：/);
}
const startOnlyMarkdown = markdownContext.generateMarkdown(markdownTasks, {
    ...markdownFilter,
    fields: { ...markdownFilter.fields, startDate: true, dueDate: false },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.match(startOnlyMarkdown, /未完成任务 \[2026-10-28\]/, 'start date must be controlled independently and appear after the task name');
assert.doesNotMatch(startOnlyMarkdown, /\[2026-11-05\]/, 'enabling start date must not implicitly enable due date');
assert.doesNotMatch(startOnlyMarkdown, /\[2026-11-04\]/, 'enabling start date must not implicitly enable completion date');
const dueOnlyMarkdown = markdownContext.generateMarkdown(markdownTasks, markdownFilter, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.match(dueOnlyMarkdown, /\[2026-11-05\]/, 'due-date display must be controlled independently');
assert.match(dueOnlyMarkdown, /未完成任务 \[2026-11-05\]/, 'due date must appear after the task name');
assert.doesNotMatch(dueOnlyMarkdown, /\[2026-11-05\] 未完成任务/, 'due date must not appear before the task name');
assert.doesNotMatch(dueOnlyMarkdown, /\[2026-11-04\]/, 'enabling due date must not implicitly enable completion date');
assert.doesNotMatch(dueOnlyMarkdown, /截止日期:|完成日期:/, 'summary output must not prefix date values with field names');
const completionOnlyMarkdown = markdownContext.generateMarkdown(markdownTasks, {
    ...markdownFilter,
    fields: { ...markdownFilter.fields, dueDate: false, completionDate: true },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.match(completionOnlyMarkdown, /\[2026-11-04\]/, 'completion-date display must be controlled independently');
assert.match(completionOnlyMarkdown, /已完成任务 \[2026-11-04\]/, 'completion date must appear after the task name');
assert.doesNotMatch(completionOnlyMarkdown, /\[2026-11-04\] 已完成任务/, 'completion date must not appear before the task name');
assert.doesNotMatch(completionOnlyMarkdown, /\[2026-11-05\]/, 'enabling completion date must not implicitly enable due date');
const emptyDateMarkdown = markdownContext.generateMarkdown([{
    content: '无日期任务',
    done: false,
    dueDate: '',
    completionDate: '   ',
    dateKey: '',
    docName: '文档',
    priority: 'none',
    level: 0,
}], {
    ...markdownFilter,
    fields: { ...markdownFilter.fields, dueDate: true, completionDate: true },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.doesNotMatch(emptyDateMarkdown, /\[\]/, 'empty dates must not render as empty square brackets');

const reportTasks = [
    ...markdownTasks,
    { content: '逾期任务', done: false, dueDate: '2026-10-30', completionDate: '', dateKey: '2026-10-30', docName: '逾期文档', priority: 'high', level: 0, customFieldValues: { tags: '甲', category: '一类' } },
];
const reportMarkdown = markdownContext.generateMarkdown(reportTasks, {
    ...markdownFilter,
    fields: { taskName: true, docName: true, priority: true, status: true, dueDate: false, completionDate: false, focusDuration: false, customFieldIds: ['tags', 'category'] },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
const view = {};
const newReport = markdownContext.generateMarkdown(reportTasks, { ...markdownFilter, preset: 'this_week', groupBy: 'report' }, {}, view);
assert.match(newReport, /^# 本周周报/);
assert.deepEqual(Array.from(view.sections, s => s.count), [1, 2, 1]);
assert.equal(view.count, 3, 'repeated overdue items do not inflate the task count');
assert.match(markdownContext.generateMarkdown([], { ...markdownFilter, preset: 'custom', groupBy: 'report' }, {}), /^# 工作汇报[\s\S]*## 计划项（0）/);
assert.match(reportMarkdown, /## 完成情况（1）/, 'weekly reports must include the completed task count in the group heading');
assert.match(reportMarkdown, /## 计划项（2）/, 'weekly reports must include the planned task count in the group heading');
assert.match(reportMarkdown, /## 逾期项（1）/, 'weekly reports must include the overdue task count in the group heading');
assert.equal((reportMarkdown.match(/^## /gm) || []).length, 3, 'daily and weekly reports must only render the three preset groups');
assert.doesNotMatch(reportMarkdown, /- 总计：/, 'daily and weekly reports must not append duplicate summary statistics');
assert.match(reportMarkdown, /未完成任务（文档｜重要性:无｜未完成(?:｜|）)/, 'report task lines must honor enabled document, importance, and status fields');
assert.match(reportMarkdown, /逾期任务（逾期文档｜重要性:无｜未完成(?:｜|）)/, 'overdue report task lines must honor the same display fields');
assert.match(reportMarkdown, /标签:甲、乙/, 'report output must display selected custom field values');
assert.match(reportMarkdown, /分类:未设置/, 'report output must show unset values for applicable selected custom fields');
const hiddenReportFieldsMarkdown = markdownContext.generateMarkdown(reportTasks, {
    ...markdownFilter,
    fields: { taskName: false, docName: false, priority: false, status: false, dueDate: false, completionDate: false, focusDuration: false },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.match(hiddenReportFieldsMarkdown, /\[ \] \(任务\)/, 'report task-name visibility must be controlled by the selected fields');
assert.doesNotMatch(hiddenReportFieldsMarkdown, /未完成任务|逾期文档|重要性:|｜未完成/, 'disabled report fields must stay hidden inside preset groups');
const emptyReportMarkdown = markdownContext.generateMarkdown([], markdownFilter, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: {},
});
assert.match(emptyReportMarkdown, /## 完成情况（0）[\s\S]*## 计划项（0）[\s\S]*## 逾期项（0）/, 'empty reports must still show all three counted groups');
assert.doesNotMatch(emptyReportMarkdown, /没有匹配到任务/, 'empty reports must show the three zero-count groups instead of exiting early');
const dailyReportMarkdown = markdownContext.generateMarkdown(reportTasks, {
    ...markdownFilter,
    preset: 'today_report',
    fields: { taskName: true, docName: true, priority: true, status: true, dueDate: false, completionDate: false, focusDuration: false },
}, {
    statusMap: new Map(),
    groupNameMap: { '__all__': '全部分组' },
    docNameMap: { doc: '文档' },
});
assert.match(dailyReportMarkdown, /^# 今日日报/m, 'daily reports must retain the daily report title');
assert.equal((dailyReportMarkdown.match(/^## /gm) || []).length, 3, 'daily reports must also render only the three preset groups');

const hierarchyMarkdown = (tasks, overrides = {}) => {
    const filter = { ...markdownFilter, preset: 'all', start: '', end: '', fields: { ...markdownFilter.fields, dueDate: false }, ...overrides };
    const ctx = { ...summaryTaskContext, summaryTasks: tasks.map(task => ({ docId: 'doc', content: task.id, ...task })) };
    return markdownContext.generateMarkdown(collectorContext.collectTasks(ctx, filter), filter, ctx);
};
const taskLines = md => md.split('\n').filter(line => /^ *- \[[ x]\] /.test(line));
const finished = (id, hour, parentTaskId = '', day = '04') => ({ id, parentTaskId, done: true, taskCompleteAt: `2026-11-${day}T${hour}:00:00+08:00` });
require('node:test')('summary, daily and weekly reports order siblings by completion and keep each subtree contiguous', () => {
    const tasks = [finished('A', 15), finished('A-1', 10, 'A'), finished('A-2', 11, 'A'), finished('B', 12), finished('A-3', 14, 'A'), finished('验收', 13, 'A-2')];
    tasks.at(-1).remark = '已复核';
    for (const preset of ['all', 'today_report', 'this_week_report', 'last_week_report']) {
        const md = hierarchyMarkdown(tasks, { preset });
        assert.deepEqual(taskLines(md), ['- [x] B', '- [x] A', '  - [x] A-1', '  - [x] A-2', '    - [x] 验收', '  - [x] A-3']);
        assert.match(md, /    - \[x\] 验收\n      - 备注：已复核/);
    }
});
require('node:test')('out-of-section parents are labels, not tasks, across status, date and range filters', () => {
    const child = finished('验收', 12, '项目甲');
    for (const preset of ['all', 'this_week_report']) {
        const md = hierarchyMarkdown([{ id: '项目甲' }, child], { preset });
        assert.ok(taskLines(md).includes('- [x] 验收（父任务：项目甲）'));
        assert.ok(taskLines(md).includes('- [ ] 项目甲'));
        assert.equal(taskLines(md).length, 2);
    }
    const days = [finished('项目甲', 12, '', '05'), child];
    const md = hierarchyMarkdown(days, { groupBy: 'date' });
    assert.match(md, /## 2026-11-04（1）\n\n- \[x\] 验收（父任务：项目甲）/);
    assert.match(md, /## 2026-11-05（1）\n\n- \[x\] 项目甲/);
    const range = { start: '2026-11-04', end: '2026-11-04' };
    assert.deepEqual(taskLines(hierarchyMarkdown(days, range)), ['- [x] 验收（父任务：项目甲）']);
    assert.doesNotMatch(hierarchyMarkdown(days, { ...range, fields: { taskName: false } }), /项目甲|验收/);
});
require('node:test')('planned tasks keep sibling title order and the report cap counts tasks after nesting', () => {
    const tasks = [{ id: 'Z' }, { id: 'K' }, { id: 'C', parentTaskId: 'Z' }, { id: 'A', parentTaskId: 'Z' }];
    assert.deepEqual(taskLines(hierarchyMarkdown(tasks)), ['- [ ] K', '- [ ] Z', '  - [ ] A', '  - [ ] C']);
    const many = Array.from({ length: 31 }, (_, i) => ({ id: `child-${String(i).padStart(2, '0')}`, parentTaskId: 'Z' }));
    const md = hierarchyMarkdown([...many, { id: 'Z' }], { preset: 'this_week_report' });
    assert.match(md, /## 计划项（32）/);
    assert.deepEqual(taskLines(md), ['- [ ] Z', ...many.slice(0, 29).map(t => `  - [ ] ${t.id}`)]);
});
require('node:test')('same-name parents remain distinct and overdue rows use their own section hierarchy', () => {
    const sameName = [{ ...finished('p1', 13), content: '发布' }, { ...finished('p2', 12), content: '发布' },
        finished('桌面版', 10, 'p1'), finished('移动版', 11, 'p2')];
    assert.deepEqual(taskLines(hierarchyMarkdown(sameName)), ['- [x] 发布', '  - [x] 移动版', '- [x] 发布', '  - [x] 桌面版']);
    const md = hierarchyMarkdown([{ id: '发布', completionTime: '2026-11-03' }, { id: '验收', parentTaskId: '发布', completionTime: '2026-11-01' }], { preset: 'today_report' });
    assert.match(md, /## 计划项（2）\n\n- \[ \] 发布\n  - \[ \] 验收/);
    assert.match(md, /## 逾期项（1）\n\n- \[ \] 验收（父任务：发布）/);
});

const modalMountedAt = source.indexOf('document.body.appendChild(state.summaryModal);');
const firstPaintAt = source.indexOf('await new Promise((resolve) => requestAnimationFrame(resolve));');
const dataLoadAt = source.indexOf('const docNamesPromise = __tmSummaryBuildDocNameMapByGroups(docNameMap);');
assert.ok(modalMountedAt >= 0 && modalMountedAt < firstPaintAt && firstPaintAt < dataLoadAt, 'summary modal must paint before document and task loading starts');

require('node:test')('summary preview attaches schedules after filtering and ignores superseded reads', async () => {
    const preview = { value: '' }, actions = [{ disabled: false }, { disabled: false }];
    const root = { querySelector: () => preview, querySelectorAll: () => actions };
    const ctx = { ...summaryTaskContext, previewRevision: 0, summaryTasks: [
        { id: 'source', content: 'Weekly', docId: 'doc', completionTime: '2026-11-06' },
        { id: lateHistory.id, sourceTaskId: 'source', isRecurringInstance: true, docId: 'doc', done: true,
            recurringSourceDue: '2026-11-02', taskCompleteAt: '2026-11-04T10:00:00', completionTime: '2026-11-04' },
        { id: 'excluded', docId: 'doc', completionTime: '2026-12-01' },
    ] };
    let calls = 0, pending, started;
    const filter = { ...summaryFilter, fields: { schedules: true } };
    const runtime = vm.createContext({ ...collectorContext, state: { summaryModal: root },
        __tmSummaryEnsureTasksForFilter() {}, __tmSummaryEnsureH2Contexts() {}, hint() {},
        __tmSummaryGenerateMarkdown: tasks => JSON.stringify(tasks.map(t => [t.id, (t.schedules || []).map(row => row.title)])),
        __tmCalendar: { async listTaskSchedulesByTaskIds(ids, range) {
            calls++;
            assert.deepEqual(Array.from(ids).sort(), [lateHistory.id, 'source'].sort());
            assert.equal(range.end, '2026-11-08');
            if (started) { started(); return new Promise(resolve => { pending = resolve; }); }
            return [2, 4, 6].map(day => ({ taskId: 'source', title: 'day-' + day, startMs: +new Date(2026, 10, day, 9) }));
        } },
    });
    vm.runInContext(segment('function __tmSummaryDateFmt', 'function __tmSummaryFormatChinaDateTime') +
        segment('function __tmSummaryAttachSchedules', 'function __tmCloseSummaryModal'), runtime);
    assert.ok(await runtime.__tmSummaryUpdatePreview(root, ctx, filter));
    assert.deepEqual(Object.fromEntries(JSON.parse(preview.value)), { source: ['day-4', 'day-6'], [lateHistory.id]: ['day-2'] });
    const reading = new Promise(resolve => { started = resolve; });
    const slow = runtime.__tmSummaryUpdatePreview(root, ctx, filter);
    await reading;
    assert.ok(actions.every(button => button.disabled));
    await runtime.__tmSummaryUpdatePreview(root, ctx, { ...filter, fields: { schedules: false } });
    const latest = preview.value;
    pending([]);
    assert.equal(await slow, false);
    assert.equal(preview.value, latest);
    assert.equal(calls, 2);
    assert.ok(actions.every(button => !button.disabled));
});
console.log('summary runtime contract tests passed');
