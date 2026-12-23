const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'quickbar.js'), 'utf8');

const main = file => fs.readFileSync(path.join(root, 'src/task-horizon/main', file), 'utf8');
const services = main('20-api-and-runtime-services.js');

function segment(startMarker, endMarker, sourceText = source) {
    const start = sourceText.indexOf(startMarker);
    assert.notEqual(start, -1, `${startMarker} must exist`);
    const end = sourceText.indexOf(endMarker, start + startMarker.length);
    assert.notEqual(end, -1, `${endMarker} must exist after ${startMarker}`);
    return sourceText.slice(start, end);
}

require('node:test')('Quickbar applies the same field patch locally and remotely, without echo or task reloads', async () => {
    const vm = require('node:vm');
    const sent = [], applied = [], renders = [], reminders = [];
    const context = vm.createContext({
        quickbarDisposed: false, inlineMetaStarted: false, quickbarStarted: true,
        floatBar: { style: { display: 'flex' } }, currentProps: {}, currentBlockId: 'host', currentTaskId: 'a',
        currentFloatBarLoadToken: 1, resolveCurrentTaskId: () => 'a',
        normalizeTaskHorizonAttrKeyForDisplay: key => key === 'custom-rank' ? 'custom-priority' : key,
        quickbarInlineFieldAllowSet: new Set(['custom-priority', 'custom-start-date', 'custom-status', 'taskCompleteAt']),
        getStatusOptionsSnapshot: () => [{ id: 'done', marker: 'X' }, { id: 'cancelled', marker: '-' }, { id: 'todo', marker: ' ' }],
        mirrorQuickbarTaskMetaStableProps: patch => patch,
        collectInlineMetaAttrUpdateIds: detail => new Set([detail.taskId, detail.resolvedTaskId, detail.attrHostId]),
        syncInlineMetaCacheFromAttrUpdate: (ids, patch, current) => { if (current) applied.push(patch); },
        normalizeCustomProps: props => props, renderFloatBar: () => renders.push(context.currentProps), updatePosition() {},
        isReminderRelatedAttrKey: key => key === 'custom-start-date',
        getQuickbarVisibleSettings: () => ({ items: ['action-reminder'] }),
        refreshCurrentReminderSnapshot: async force => reminders.push(force), rerenderFloatBarIfCurrent() {},
        sent,
    });
    vm.runInContext(services.split('    const __tmReadApiPaths =')[0]
        + segment('function normalizeQuickbarStatusMarker(', 'function isQuickbarPropsDone(')
        + segment('function getInlineMetaAttrPatch(', 'function syncInlineMetaCacheFromAttrUpdate(')
        + segment('let inlineAttrChannel = null;', 'function refreshInlineMetaByTaskId')
        + '\ninlineAttrChannel = { postMessage: detail => sent.push(detail) };', context);
    const field = { taskId: 'a', attrKey: 'custom-rank', value: 'high', phase: 'commit' };
    context.onInlineTaskAttrUpdated({ detail: field });
    context.syncQuickbarAttrUpdate({ ...field, taskId: 'other', value: 'none' }, true);
    context.syncQuickbarAttrUpdate({ ...field, taskId: 'other', resolvedTaskId: 'a', value: 'low' }, true);
    context.syncQuickbarAttrUpdate({ attrHostId: 'host', attrKey: 'custom-start-date', value: '' }, true);
    assert.equal(sent.length, 1);
    assert.deepEqual(renders.map(props => props['custom-priority']), ['high', 'low', 'low']);
    assert.deepEqual(applied.map(patch => Object.values(patch)[0]), ['high', 'low', '']);
    assert.deepEqual(reminders, [true]);
    const update = (attrKey, value) => context.syncQuickbarAttrUpdate({ taskId: 'a', attrKey, value }, true);
    update('custom-status', 'done');
    update('taskCompleteAt', '2026-12-21 09:25');
    assert.equal(context.currentProps.done, true);
    update('custom-status', 'cancelled');
    assert.equal(context.currentProps.done, false);
    assert.equal(context.currentProps.taskCompleteAt, '2026-12-21 09:25');
    update('custom-status', 'todo');
    assert.equal(applied.at(-1).taskCompleteAt, '', 'reopening clears the inline completion time without a second event');
    assert.equal(renders.at(-1).taskCompleteAt, '');
    assert.equal(sent.length, 1);
});

const fieldSave = segment(
    'async function saveTaskAttrWithUndo',
    '// 格式化日期'
);
assert.match(fieldSave, /applyTaskAttrUpdateWithUndo/,
    'Quickbar task fields must use the shared task command');
assert.match(fieldSave, /background: true,[\s\S]*wait: false,[\s\S]*renderOptimistic: true/,
    'Quickbar field updates must publish an immediate optimistic patch');
assert.match(fieldSave, /await updater\(apiTaskId,[\s\S]*?allowMountedInactive: true/);
for (const writer of ['quickbar-attr', 'quickbar-status', 'quickbar-raw-attr', 'quickbar-focus-summary']) {
    const block = source.slice(source.indexOf(`source: '${writer}'`)).split('});')[0];
    assert.match(block, /allowMountedInactive: true/, `${writer}: update mounted views when the document owns focus`);
}
assert.match(source, /tmOpenTaskTimeHub\(blockIdAtOpen,[\s\S]*?allowMountedInactive: true/);
const detail = fs.readFileSync(path.join(root, 'src/task-horizon/main/task-runtime/52-task-detail-runtime.js'), 'utf8');
assert.match(detail, /tmUpdateTaskDates\(getEffectiveTaskId\(\) \|\| taskId, patch, \{\s*source,\s*allowMountedInactive: opts\.allowMountedInactive === true/);
assert.doesNotMatch(fieldSave, /setBlockCustomAttrs|\/api\/attr\/setBlockAttrs/,
    'Quickbar must not fall back to a raw attribute write after a task command failure');
assert.doesNotMatch(source, /\/api\/attr\/setBlockAttrs/,
    'Quickbar must not retain a second task field writer');

require('node:test')('Quickbar saves and notifies with the configured Tomato attribute name', async () => {
    const vm = require('node:vm');
    const calls = [];
    const api = {
        applyTaskAttrUpdateWithUndo: async (id, key, value, opts) => {
            calls.push(['save', id, key, value, opts.allowMountedInactive]);
            return { taskId: id };
        },
        quickbarBridge: { notifyAttrUpdated: ({ taskId, attrKey, value }) => calls.push(['notify', taskId, attrKey, value]) },
    };
    const context = vm.createContext({
        getTaskHorizonSharedApi: () => api, currentBlockId: 'a', currentTaskBinding: { taskId: 'a' }, currentBlockEl: null,
        getTaskListElById: () => null, getBlockElById: () => null, suppressTaskHorizonMobileTopbarOpen() {},
        normalizeTomatoCountValue: String, resolveQuickbarTaskMetaFieldByAttrKey: () => '',
        localStorage: { getItem: key => key === 'tm_tomato_estimate_attr_key' ? '"custom-plan-count"' : null },
    });
    vm.runInContext([
        segment('function getConfiguredTomatoCountAttrKey(', 'function readQuickbarJsonStorage('),
        segment('function normalizeTaskHorizonAttrKeyForSave(', 'function isQuickbarTomatoSpentAttrKey('),
        segment('function dispatchTaskAttrUpdated(', 'function getTaskHorizonSharedApi('), fieldSave,
    ].join('\n'), context);
    const key = 'custom-tomato-estimate-count';
    const result = await context.saveTaskAttrWithUndo('a', key, '3');
    assert.equal(result.success, true);
    context.dispatchTaskAttrUpdated('a', key, '3', result);
    assert.deepEqual(calls, [['save', 'a', 'custom-plan-count', '3', true], ['notify', 'a', 'custom-plan-count', '3']]);
});

require('node:test')('Quickbar reads detached rows, projects pending edits and keeps the time of day', async () => {
    const vm = require('node:vm');
    const stores = main('10-stores-rules-and-cache.js');
    const id = '20261221080000-taskone', child = '20261221080001-para';
    const local = Object.freeze({ id, priority: 'high', customStatus: 'todo' });
    const row = Object.freeze({ id, priority: 'low', startDate: '2026-12-23 18:30', completionTime: '2026-12-25T12:15', root_id: 'doc' });
    let stage = 'old', fieldReads = 0, writes = 0;
    const context = vm.createContext({
        API: {
            async call(_, { stmt }) {
                if (stmt.includes('FROM attributes')) {
                    fieldReads++;
                    return { code: 0, data: [{ block_id: id, name: 'custom-tm-stage', value: stage }] };
                }
                return { code: 0, data: stmt.includes(child) ? [] : [row] };
            },
            getBlocksByIds: async ([key]) => [key === child ? { id: child, type: 'p', parent_id: id } : { id, type: 'i', subtype: 't' }],
        },
        SettingsStore: { data: { customFieldDefsVersion: 1 } }, __tmParseVersionNumber: Number,
        __tmBuildTaskInlineAttrScalarSelectSql: () => '1', __tmApplyTaskAttrHostOverrides() {},
        __tmCustomFieldAttrValueCache: new Map(), __tmGetCustomFieldDefs: () => [{ id: 'stage' }, { id: 'note' }],
        __tmBuildCustomFieldAttrStorageKey: key => 'custom-tm-' + key,
        __tmNormalizeCustomFieldValue: (_, value) => value ?? '', __tmSerializeCustomFieldValue: (_, value) => value,
        __tmGetTaskCustomFieldValue: (task, key) => task.customFieldValues?.[key],
        __tmGetTaskAttrHostId: task => task.id,
        __tmCacheTaskInState() { writes++; },
        __tmTaskStore: {
            getProjected: () => local,
            projectRead: task => ({ ...task, custom_status: 'blocked', remark: 'not persisted yet',
                __customFieldRawValues: { ...task.__customFieldRawValues, note: 'pending' } }),
        },
        normalizeTaskFields(task, name, opts) {
            assert.equal(opts.receiptOnly, true);
            task.customStatus = task.custom_status;
            task.customFieldValues = context.__tmNormalizeTaskCustomFieldValues(context.__tmGetTaskCustomFieldRawValues(task));
        },
        __tmResolveTaskStatusId: task => task.customStatus,
        __tmIsTaskDoneEffective: () => false, __tmIsTaskCanceled: () => false,
        __tmGetTaskTomatoCount: () => '', __tmGetTaskTomatoEstimateCount: () => '',
        __tmGetTaskTomatoSummaryText: () => '', __tmGetTaskSpentDisplay: () => '',
    });
    vm.runInContext([
        segment('function __tmGetTaskCustomFieldRawValues(', 'function __tmGetTaskCustomFieldValue(', stores),
        segment('async function __tmQueryCustomFieldAttrRowsByTaskIds(', 'async function __tmQueryAttrRowsByName(', stores),
        'Object.assign(API, {' + segment('async getTaskById(', 'async getTasksHierarchy(', services) + '});',
        segment('async function __tmResolveTaskBindingFromAnyBlockId(', 'async function __tmResolveTaskAttrHostIdFromAnyBlockId(', main('task-runtime/53-list-render-and-document-loader.js')),
        segment('function __tmBuildQuickbarTaskCustomProps(', 'async function __tmGetQuickbarApplicableCustomFieldIdsForDoc(', main('shell/81-ai-bridge-runtime.js')),
    ].join('\n'), context);
    const read = context.__tmGetQuickbarTaskCustomPropsByAnyId;
    assert.equal((await read(id)).props['custom-priority'], 'high');
    assert.equal(fieldReads, 0);
    await context.API.getTaskById(id);
    stage = 'new';
    assert.equal((await context.API.getTaskById(id)).__customFieldRawValues.stage, 'old', 'normal reads reuse cached fields');
    assert.equal(fieldReads, 1);
    const { props } = await read(id, { forceFresh: true });
    assert.equal(props['custom-tm-stage'], 'new');
    assert.equal(props['custom-tm-note'], 'pending');
    assert.equal(props['custom-priority'], 'low');
    assert.equal(props['custom-status'], 'blocked');
    assert.equal(props['custom-remark'], 'not persisted yet');
    assert.equal(props['custom-start-date'], row.startDate);
    assert.equal(props['custom-completion-time'], row.completionTime);
    stage = '';
    assert.equal((await read(child, { forceFresh: true })).props['custom-tm-stage'], '', 'a paragraph binding sees a cleared field');
    assert.equal(fieldReads, 3);
    context.__tmTaskStore.projectRead = () => null;
    assert.equal(await read(id, { forceFresh: true }), null, 'pending deletion must not revive the SQL row');
    assert.equal(local.priority, 'high');
    assert.equal(writes, 0);
});

console.log('quickbar field live update contract tests passed');
