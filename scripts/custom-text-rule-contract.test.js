'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');

const source = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'task-horizon', 'main', '10-stores-rules-and-cache.js'),
    'utf8',
);

function sliceSource(startMarker, endMarker, sourceText = source) {
    const start = sourceText.indexOf(startMarker);
    assert.ok(start >= 0, `missing source marker: ${startMarker}`);
    const end = sourceText.indexOf(endMarker, start);
    assert.ok(end > start, `missing source marker: ${endMarker}`);
    return sourceText.slice(start, end);
}

const customFieldDefs = [
    { id: 'delivery', name: 'Delivery', type: 'date', options: [] },
    { id: 'notes', name: '说明', type: 'text', options: [] },
    {
        id: 'stage',
        name: '阶段',
        type: 'single',
        options: [
            { id: 'later', name: '稍后' },
            { id: 'now', name: '当前' },
        ],
    },
    {
        id: 'tags',
        name: '标签',
        type: 'multi',
        options: [
            { id: 'red', name: '红色' },
            { id: 'blue', name: '蓝色' },
        ],
    },
];

const context = vm.createContext({
    console,
    Date,
    Intl,
    Map,
    Set,
    WeakMap,
    SettingsStore: {
        data: {
            taskHeadingLevel: 'h2',
            settingsUpdatedAt: 1,
            customFieldDefsVersion: 1,
            customStatusOptions: [],
            columnOrder: [],
        },
    },
    state: {},
    __TM_CUSTOM_ORDER_SORT_FIELD: '__customOrder',
    __tmParseVersionNumber: (value) => Number(value) || 0,
    __tmGetCustomFieldDefs: () => customFieldDefs,
    __TM_CUSTOM_FIELD_COLUMN_PREFIX: 'cf:',
    __tmGetTaskCustomFieldValue: (task, fieldId) => task?.customFieldValues?.[fieldId],
    __tmGetStatusOptions: (options) => Array.isArray(options) ? options : [],
    __tmGetDefaultUndoneStatusId: (options) => String(options?.[0]?.id || ''),
    __tmRuleUsesDocFlowSort: () => false,
    __tmRuleUsesCustomOrderSort: () => false,
    __tmGetNormalizedRuleSorts: (rule) => Array.isArray(rule?.sort) ? rule.sort : [],
    __tmShouldUseBestSubtaskTimeForSort: () => false,
    __tmGetTaskEffectiveCompletionTimeSortValue: () => 0,
    __tmEnsureTaskPriorityScore: (task) => Number(task?.priorityScore || 0),
    __tmParseDurationMinutes: (value) => Number(value) || 0,
    __tmIsTaskDoneEffective: (task) => task?.done === true,
    __tmIsTaskCanceled: (task) => task?.taskMarker === '-',
    __tmCompareTasksByDocFlow: (a, b) => Number(a?.resolvedFlowRank) - Number(b?.resolvedFlowRank),
});

const model = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/task-runtime/50-task-model-and-repeat-utils.js'), 'utf8');
vm.runInContext(sliceSource('function __tmParseTimeToTs(', 'function __tmShouldUseBestSubtaskTimeForSort(', model), context);
vm.runInContext(sliceSource('function __tmNormalizeCustomFieldId(', 'function __tmNormalizeCustomFieldAttrName('), context);
vm.runInContext(sliceSource('function __tmBuildCustomFieldColumnKey(', 'function __tmNormalizePriorityCustomFieldDelta('), context);
vm.runInContext(sliceSource('function __tmIsCustomDateValue(', 'function __tmNormalizeCustomFieldDef('), context);
const ruleManagerSource = sliceSource(
    'const RuleManager = {',
    '    const __tmTasksQueryCache',
);
vm.runInContext(`${ruleManagerSource}\nglobalThis.ruleManager = RuleManager;`, context);
const RuleManager = context.ruleManager;

const fieldMap = new Map(
    Array.from(RuleManager.getAvailableFields(), (field) => [field.value, field]),
);
assert.equal(fieldMap.get('cf:notes')?.type, 'text');
assert.equal(fieldMap.get('cf:notes')?.customFieldId, 'notes');
assert.equal(fieldMap.get('cf:stage')?.type, 'select');
assert.equal(fieldMap.get('cf:tags')?.type, 'select');
assert.equal(fieldMap.get('cf:tags')?.multi, true);
assert.equal(fieldMap.get('pinned')?.type, 'boolean');

const pinTasks = [
    { id: 'pinned', pinned: true, done: false },
    { id: 'done-pinned', pinned: true, done: true },
    { id: 'attr-pinned', custom_pinned: '1', done: false },
    { id: 'string-pinned', pinned: '1', done: false },
    { id: 'numeric-pinned', pinned: 1, done: false },
    { id: 'normal', pinned: false, done: false },
    { id: 'cleared', pinned: '', custom_pinned: '1', done: false },
    { id: 'string-false', pinned: 'false', done: false },
    { id: 'unset', done: false },
];
const pinRule = { conditions: [{ field: 'pinned', operator: '=', value: 'true' }] };
const pinnedIds = ['pinned', 'done-pinned', 'attr-pinned', 'string-pinned', 'numeric-pinned'];
const unpinnedIds = ['normal', 'cleared', 'string-false', 'unset'];
const applyIds = (rule) => Array.from(RuleManager.applyRuleFilter(pinTasks, rule), task => task.id);
for (const value of [true, 'true', '']) {
    assert.deepEqual(applyIds({ conditions: [{ field: 'pinned', operator: '=', value }] }), pinnedIds);
    assert.deepEqual(applyIds({ conditions: [{ field: 'pinned', operator: '!=', value }] }), unpinnedIds);
}
for (const value of [false, 'false']) {
    assert.deepEqual(applyIds({ conditions: [{ field: 'pinned', operator: '=', value }] }), unpinnedIds);
    assert.deepEqual(applyIds({ conditions: [{ field: 'pinned', operator: '!=', value }] }), pinnedIds);
}
assert.deepEqual(applyIds({ conditions: [
    ...pinRule.conditions,
    { field: 'done', operator: '=', value: false, join: 'and' },
] }), pinnedIds.filter(id => id !== 'done-pinned'), 'pin filters must compose with completion conditions');
assert.deepEqual(applyIds({ conditions: [
    ...pinRule.conditions,
    { field: 'done', operator: '=', value: true, join: 'or' },
] }), pinnedIds, 'pin filters must support OR conditions');
pinTasks[0].pinned = false;
assert.deepEqual(applyIds(pinRule), pinnedIds.slice(1), 'unpinning must remove tasks from the filter');
pinTasks[5].pinned = true;
assert.deepEqual(applyIds(pinRule), [...pinnedIds.slice(1), 'normal'], 'pinning must add tasks to the filter');

const sortFieldIds = new Set(Array.from(RuleManager.getSortFields(), (field) => field.value));
assert.equal(sortFieldIds.has('cf:notes'), true);
assert.equal(sortFieldIds.has('cf:stage'), true);
assert.equal(sortFieldIds.has('cf:tags'), true);

assert.deepEqual(
    Array.from(RuleManager.getOperators('text'), (operator) => operator.value),
    ['=', '!=', 'in', 'not_in', 'contains', 'not_contains', 'is_empty', 'is_not_empty'],
);

const tasks = [
    { id: 'alpha10', customFieldValues: { notes: 'Alpha 10' } },
    { id: 'alpha2', customFieldValues: { notes: 'alpha 2' } },
    { id: 'project10', customFieldValues: { notes: '项目10' } },
    { id: 'project2', customFieldValues: { notes: '项目2' } },
    { id: 'empty', customFieldValues: { notes: '' } },
];
const filterIds = (operator, value, field = 'cf:notes') => Array.from(
    RuleManager.applyRuleFilter(tasks, {
        id: 'custom-text-filter',
        conditions: [{ field, operator, value }],
    }),
    (task) => task.id,
);

assert.deepEqual(filterIds('=', 'ALPHA 10'), ['alpha10']);
assert.deepEqual(filterIds('!=', 'ALPHA 10'), ['alpha2', 'project10', 'project2', 'empty']);
assert.deepEqual(filterIds('contains', 'ALPHA'), ['alpha10', 'alpha2']);
assert.deepEqual(filterIds('not_contains', 'ALPHA'), ['project10', 'project2', 'empty']);
assert.deepEqual(filterIds('in', 'Alpha 10,项目2'), ['alpha10', 'project2']);
assert.deepEqual(filterIds('not_in', 'Alpha 10,项目2'), ['alpha2', 'project10', 'empty']);
assert.deepEqual(filterIds('=', ''), ['empty']);
assert.deepEqual(filterIds('is_empty', ''), ['empty']);
assert.deepEqual(filterIds('is_not_empty', ''), ['alpha10', 'alpha2', 'project10', 'project2']);

// Cleared fields and packed snapshots omit the key rather than storing ''.
for (const values of [{}, undefined, { notes: null }]) {
    tasks.at(-1).customFieldValues = values;
    assert.deepEqual(filterIds('contains', 'ALPHA', 'customField:notes'), ['alpha10', 'alpha2']);
    assert.deepEqual(filterIds('contains', 'ALPHA'), ['alpha10', 'alpha2']);
    assert.deepEqual(filterIds('not_contains', 'ALPHA'), ['project10', 'project2', 'empty']);
    assert.deepEqual(filterIds('=', ''), ['empty']);
    assert.deepEqual(filterIds('!=', ''), ['alpha10', 'alpha2', 'project10', 'project2']);
    assert.deepEqual(filterIds('is_empty', ''), ['empty']);
}
tasks.at(-1).customFieldValues = { notes: '' };

const filterFieldIds = (sourceTasks, field, operator) => Array.from(
    RuleManager.applyRuleFilter(sourceTasks, {
        id: `empty-${field}`,
        conditions: [{ field, operator, value: '' }],
    }),
    (task) => task.id,
);
assert.deepEqual(filterFieldIds([
    { id: 'unset', customFieldValues: {} },
    { id: 'selected', customFieldValues: { stage: 'now' } },
], 'customField:stage', 'is_empty'), ['unset']);
assert.deepEqual(filterFieldIds([
    { id: 'zero', level: 0 },
    { id: 'unset' },
    { id: 'positive', level: 2 },
], 'level', 'is_empty'), ['unset']);
assert.deepEqual(filterFieldIds([
    { id: 'unset' },
    { id: 'dated', startDate: '2026-08-01' },
], 'startDate', 'is_not_empty'), ['dated']);

const today = new Date(2026, 8, 13, 12, 0, 0, 0);
const dateTasks = [
    { id: 'spanning', startDate: '2026-09-01', completionTime: '2026-09-20' },
    { id: 'start-only', startDate: '2026-09-13', completionTime: '' },
    { id: 'due-only', startDate: '', completionTime: '2026-09-13' },
    { id: 'past-start-only', startDate: '2026-09-12', completionTime: '' },
    { id: 'future-due-only', startDate: '', completionTime: '2026-09-14' },
    { id: 'future', startDate: '2026-09-14', completionTime: '2026-09-20' },
    { id: 'past', startDate: '2026-09-01', completionTime: '2026-09-12' },
    { id: 'undated', startDate: '', completionTime: '' },
];
assert.deepEqual(
    Array.from(RuleManager.applyRuleFilter(dateTasks, {
        id: 'date-overlap-filter',
        conditions: [{ field: 'completionTime', operator: 'range_overlap_today', value: '' }],
    }, { nowDate: today }), (task) => task.id),
    ['spanning', 'start-only', 'due-only'],
    'today overlap must include spanning and open-ended tasks but exclude undated tasks',
);

const sortIds = (sourceTasks, field, order) => Array.from(
    RuleManager.applyRuleSort(sourceTasks, {
        id: 'custom-field-sort',
        sort: [{ field, order }],
    }),
    (task) => task.id,
);
const delivery = 'cf:delivery';
const deliveries = [
    { id: 'A', startDate: '2026-12-22', customFieldValues: { delivery: '2026-12-15' } },
    { id: 'B', startDate: '2026-12-10', completionTime: '2026-12-21', customFieldValues: { delivery: '2026-12-20' } },
    { id: 'C', customFieldValues: {} },
];
const matchDate = (operator, value = '', rows = deliveries, nowDate = new Date(2026, 11, 15, 12)) => Array.from(
    RuleManager.applyRuleFilter(rows, { id: 'delivery', conditions: [{ field: delivery, operator, value }] }, { nowDate }), t => t.id,
);
const dateInfo = fieldMap.get(delivery);
assert.equal(dateInfo.dateOnly, true);
const ops = RuleManager.getOperators(dateInfo.type, dateInfo.dateOnly).map(item => item.value);
for (const op of ['range_overlap_today', 'range_contains_relative_days', 'overdue', 'contains']) {
    assert.equal(ops.includes(op), false);
    assert.deepEqual(matchDate(op), []);
}
assert.deepEqual(matchDate('range_today'), ['A']);
assert.deepEqual(matchDate('range_next_days', 5), ['A', 'B']);
assert.deepEqual(matchDate('range_week'), ['A', 'B']);
assert.deepEqual(matchDate('between', { from: '2026-12-15', to: '2026-12-20' }), ['A', 'B']);
assert.deepEqual(matchDate('=', '2026-12-15'), ['A']);
assert.deepEqual(matchDate('after', '2026-12-15'), ['B']);
assert.deepEqual(matchDate('before', '2026-12-20'), ['A']);
assert.deepEqual(matchDate('is_empty'), ['C']);
assert.deepEqual(matchDate('is_not_empty'), ['A', 'B']);
assert.deepEqual(sortIds(deliveries, delivery, 'asc'), ['A', 'B', 'C']);
assert.deepEqual(sortIds(deliveries, delivery, 'desc'), ['B', 'A', 'C']);
const dst = ['2026-03-08', '2026-03-09', '2026-02-30', '20260308', '1970-01-01'].map(id => ({ id, customFieldValues: { delivery: id } }));
const march8 = new Date(2026, 2, 8, 12);
assert.deepEqual(matchDate('range_today', '', dst, march8), ['2026-03-08']);
assert.deepEqual(matchDate('after_today', '', dst, march8), ['2026-03-09']);
assert.deepEqual(matchDate('=', '1970-01-01', dst), ['1970-01-01']);

const ascending = sortIds(tasks, 'cf:notes', 'asc');
assert.deepEqual(sortIds(tasks, 'customField:notes', 'asc'), ascending);
assert.ok(ascending.indexOf('alpha2') < ascending.indexOf('alpha10'));
assert.ok(ascending.indexOf('project2') < ascending.indexOf('project10'));
assert.equal(ascending.at(-1), 'empty');

const descending = sortIds(tasks, 'customField:notes', 'desc');
assert.ok(descending.indexOf('alpha10') < descending.indexOf('alpha2'));
assert.ok(descending.indexOf('project10') < descending.indexOf('project2'));
assert.equal(descending.at(-1), 'empty');

assert.deepEqual(
    sortIds([
        { id: 'same-first', customFieldValues: { notes: 'Same' } },
        { id: 'same-second', customFieldValues: { notes: 'same' } },
    ], 'customField:notes', 'asc'),
    ['same-first', 'same-second'],
);
assert.deepEqual(
    sortIds([
        { id: 'normal', customFieldValues: { notes: 'A' } },
        { id: 'pinned-empty', pinned: true, customFieldValues: { notes: '' } },
    ], 'customField:notes', 'asc'),
    ['pinned-empty', 'normal'],
);

const staleSameValueTasks = [1, 5, 2, 3, 4].map((id) => ({
    id: String(id),
    root_id: 'doc-1',
    resolvedFlowRank: id,
    customFieldValues: { notes: 'same' },
}));
assert.deepEqual(
    sortIds(staleSameValueTasks, 'customField:notes', 'asc'),
    ['1', '2', '3', '4', '5'],
    'equal rule values must use authoritative document order instead of stale source order',
);
assert.deepEqual(
    Array.from(RuleManager.applyRuleSort(staleSameValueTasks, { id: 'all', sort: [] }), (task) => task.id),
    ['1', '2', '3', '4', '5'],
    'the default no-rule sort must use authoritative document order',
);
context.__tmRuleUsesDocFlowSort = () => true;
assert.deepEqual(
    Array.from(RuleManager.applyRuleSort(staleSameValueTasks, { id: 'all', sort: [] }), (task) => task.id),
    ['1', '2', '3', '4', '5'],
    'the explicit document-flow rule must use authoritative document order',
);
context.__tmRuleUsesDocFlowSort = () => false;

assert.deepEqual(
    sortIds([
        { id: 'stage-now', customFieldValues: { stage: 'now' } },
        { id: 'stage-later', customFieldValues: { stage: 'later' } },
    ], 'customField:stage', 'asc'),
    ['stage-later', 'stage-now'],
);
assert.deepEqual(
    sortIds([
        { id: 'tag-blue', customFieldValues: { tags: ['blue'] } },
        { id: 'tag-red', customFieldValues: { tags: ['red'] } },
    ], 'customField:tags', 'asc'),
    ['tag-red', 'tag-blue'],
);

vm.runInContext(sliceSource(
    'function __tmNormalizePriorityCustomFieldDelta',
    '    function __tmCollectCustomFieldLoadPlan',
), context);
vm.runInContext(sliceSource(
    'function __tmCollectCustomFieldLoadPlan',
    '    function __tmNormalizeCustomFieldIdList',
), context);
vm.runInContext(sliceSource(
    'function __tmNormalizeCustomFieldIdList',
    '    function __tmBuildRuntimeCustomFieldLoadPlan',
), context);
vm.runInContext(sliceSource(
    'function __tmDoesCustomFieldPlanNeedReload',
    '    async function __tmCommitCustomFieldLoadPlan',
), context);

const loadPlan = vm.runInContext(`__tmCollectCustomFieldLoadPlan({
    viewMode: 'list',
    colOrder: [],
    rule: {
        conditions: [{ field: 'customField:notes', operator: 'contains', value: '项目' }],
        sort: [{ field: 'customField:notes', order: 'asc' }],
    },
})`, context);
assert.deepEqual(Array.from(loadPlan.bulkFieldIds), ['notes']);
assert.equal(vm.runInContext(
    `__tmDoesCustomFieldPlanNeedReload({ bulkFieldIds: [] }, { bulkFieldIds: ['notes'] })`,
    context,
), true);

process.stdout.write('custom text rule contract tests passed\n');
