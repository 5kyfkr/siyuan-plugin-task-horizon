'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const field = { id: 'delivery', attrKey: 'ship-day', type: 'date', options: [], enabled: true };
const state = { quickAdd: { docId: 'project' } };
const data = { columnOrder: ['cf:delivery'] };
const context = vm.createContext({
    state, SettingsStore: { data }, __tmMetaAttrMap: {},
    __TM_CUSTOM_FIELD_COLUMN_PREFIX: 'cf:', __TM_CUSTOM_FIELD_ATTR_PREFIX: 'custom-tm-',
    __TM_SUBTASK_INHERIT_DEFAULT_FIELDS: [], __TM_SUBTASK_INHERIT_FIELD_OPTIONS: [],
    __tmGetCustomFieldDefs: () => [field], __tmGetCustomFieldDefMap: () => new Map([[field.id, field]]),
    __tmIsCustomFieldApplicableToDoc: (_, doc) => doc === 'project',
    __tmResolveCustomFieldScopeDocId: task => task.root_id,
});
function load(file, names) {
    const source = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main', file), 'utf8');
    for (const name of names) {
        const start = source.indexOf(`    function __tm${name}(`);
        const end = source.indexOf('\n    }', start);
        assert.ok(start >= 0 && end > start, `missing ${name}`);
        vm.runInContext(source.slice(start, end + 6), context);
    }
}
load('10-stores-rules-and-cache.js', [
    'NormalizeCustomFieldId', 'NormalizeCustomFieldAttrName', 'BuildCustomFieldAttrStorageKey',
    'BuildCustomFieldColumnKey', 'ParseCustomFieldColumnKey', 'IsCustomDateValue',
    'NormalizeCustomFieldValue', 'SerializeCustomFieldValue', 'IsCustomFieldApplicableToTask',
    'NormalizeSubtaskInheritedFields', 'HasSubtaskInheritedValue', 'NormalizeSubtaskInheritedPatch',
    'BuildSubtaskInheritedPatch', 'HasExternalSubtaskInheritedValue', 'ExternalSubtaskHasInheritedFieldValue',
    'BuildMissingExternalSubtaskInheritedPatch',
]);
load('20-api-and-runtime-services.js', ['SafeAttrName', 'NormalizeCreateTaskCustomFieldValues', 'BuildAttrPayloadFromPatch']);
load('task-runtime/53b-task-create-and-quick-add-runtime.js', ['GetQuickAddVisibleOptionCustomFieldDefs', 'NormalizeQuickAddCustomFieldValues']);

const date = '2028-02-29';
const values = { delivery: date };
const patch = { customFieldValues: values };
const plain = value => JSON.parse(JSON.stringify(value));
const draft = () => plain(context.__tmNormalizeQuickAddCustomFieldValues(values));
const attrs = value => plain(context.__tmBuildAttrPayloadFromPatch({ customFieldValues: { delivery: value } }));
assert.deepEqual(draft(), values);
assert.deepEqual(attrs(draft().delivery), { 'custom-tm-ship-day': date });
assert.deepEqual(attrs(''), { 'custom-tm-ship-day': '' });
for (const invalid of ['2026-02-29', '2028-02-29T12:00', [date], 123]) {
    assert.throws(() => context.__tmNormalizeCreateTaskCustomFieldValues({ delivery: invalid }));
    assert.throws(() => attrs(invalid));
}
state.quickAdd.docId = 'other';
assert.deepEqual(draft(), {});
state.quickAdd.docId = 'project';
data.columnOrder = [];
assert.deepEqual(draft(), {});

const parent = { root_id: 'project', ...patch };
const inherited = (child = {}, source = parent) => plain(context.__tmBuildMissingExternalSubtaskInheritedPatch(child, source));
assert.deepEqual(inherited(), {});
data.subtaskInheritedFields = ['customField:delivery'];
assert.deepEqual(inherited(), patch);
assert.deepEqual(inherited({ customFieldValues: { delivery: '2028-03-01' } }), {});
assert.deepEqual(inherited({ __customFieldRawValues: { delivery: 'legacy' } }), {});
assert.deepEqual(inherited({}, { ...parent, root_id: 'other' }), {});
assert.deepEqual(inherited({}, { ...parent, customFieldValues: { delivery: 'bad' } }), {});
console.log('PASS custom date creation, scoped drafts, attribute writes and opt-in inheritance');
