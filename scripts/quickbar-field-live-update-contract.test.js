const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'quickbar.js'), 'utf8');

function segment(startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    assert.notEqual(start, -1, `${startMarker} must exist`);
    const end = source.indexOf(endMarker, start + startMarker.length);
    assert.notEqual(end, -1, `${endMarker} must exist after ${startMarker}`);
    return source.slice(start, end);
}

const patchHelper = segment(
    'function patchCurrentFloatbarPropsFromAttrUpdate',
    'function refreshInlineMetaByTaskId'
);
assert.match(patchHelper, /getInlineFieldConfig\(attrKey\)/);
assert.match(patchHelper, /currentProps = normalizeCustomProps/);
assert.match(patchHelper, /\[cacheKey\]: detail\?\.value/);

const handler = segment(
    'taskAttrUpdatedHandler = async',
    "window.addEventListener('tm-task-attr-updated'"
);
assert.match(handler, /patchCurrentFloatbarPropsFromAttrUpdate\(e\.detail, normalizedAttrKey\)/);
assert.match(handler, /if \(!isReminderRelatedAttrKey\(normalizedAttrKey\)\)[\s\S]*renderFloatBar\(\)[\s\S]*updatePosition\(\)/,
    'non-reminder fields such as priority must repaint the visible float bar');
assert.match(handler, /currentIds\.has\(incomingTaskId\)[\s\S]*currentIds\.has\(incomingResolvedTaskId\)[\s\S]*currentIds\.has\(incomingAttrHostId\)/,
    'unrelated task updates must not repaint the current float bar');
assert.match(handler, /await refreshCurrentReminderSnapshot\(true\)/,
    'reminder-derived values must retain their authoritative refresh');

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

console.log('quickbar field live update contract tests passed');
