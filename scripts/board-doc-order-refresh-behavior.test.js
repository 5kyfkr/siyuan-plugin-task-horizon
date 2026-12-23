'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/task-runtime/53c-document-loader-runtime.js'), 'utf8');
const start = source.indexOf('    async function __tmRefreshBoardDocTabOrderForVerification(');
const end = source.indexOf('\n    function __tmGetComboBoardRefreshDocOrders(', start);
assert.ok(start >= 0 && end > start, 'missing board document-order verification helper');
const helperCode = source.slice(start, end);
const storeSource = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/10-stores-rules-and-cache.js'), 'utf8');
const groupIdsStart = storeSource.indexOf('    function __tmGetCurrentCustomBoardDocTabOrderGroupIds(');
const groupIdsEnd = storeSource.indexOf('\n    function __tmSelectTaskSnapshotDocTabOrders(', groupIdsStart);
assert.ok(groupIdsStart >= 0 && groupIdsEnd > groupIdsStart, 'missing custom-board tab-order group list helper');
const groupIdsCode = storeSource.slice(groupIdsStart, groupIdsEnd);
const plain = value => JSON.parse(JSON.stringify(value));

function harness({ actual, memory = {}, key = 'order-key', preview = null, current = true }) {
    const state = {
        viewMode: 'comboBoard',
        __tmDocTabOrderByGroup: memory,
        __tmDocTabOrderKey: key,
        __tmBoardSnapshotPreview: preview,
    };
    const calls = { recompute: [], invalidate: 0 };
    const effective = groupId => {
        const ordered = state.__tmDocTabOrderByGroup?.[groupId];
        if (state.__tmDocTabOrderKey === 'order-key' && ordered?.length) return ordered;
        return state.__tmBoardSnapshotPreview?.docTabOrder?.byGroup?.[groupId];
    };
    const context = vm.createContext({
        console, Map, Set, Date, Promise, state,
        SettingsStore: { data: { currentGroupId: 'g' } },
        __tmGetDocTabOrderSettingsKey: () => 'order-key',
        __tmGetCurrentCustomBoardDocTabOrderGroupIds: () => ['g', 'h'],
        __tmResolveCurrentGroupAllDocEntries: async ({ groupId }) => (actual[groupId] || []).map(id => ({ id })),
        __tmGetKanbanDocTabOrderForGroup: groupId => effective(groupId),
        __tmInvalidateFilteredTaskDerivedStateCache: () => { calls.invalidate++; },
        __tmRecomputeTaskProjection: ({ reason } = {}) => { calls.recompute.push(reason); },
    });
    vm.runInContext(helperCode + '\nthis.refresh = __tmRefreshBoardDocTabOrderForVerification;', context);
    return { state, calls, refresh: options => context.refresh({ ...options, isCurrent: () => current }), get current() { return current; } };
}

test('a stale saved preview order is replaced by the authoritative tab order and triggers one projection refresh', async () => {
    const h = harness({
        actual: { g: ['doc-a', 'doc-b'], h: ['doc-c'] },
        memory: { g: ['doc-b', 'doc-a'], h: ['doc-c'] }, key: 'order-key',
    });
    const first = await h.refresh();
    assert.deepEqual(plain(first), { changed: true, updated: true, groupIds: ['g', 'h'] });
    assert.deepEqual(plain(h.state.__tmDocTabOrderByGroup), { g: ['doc-a', 'doc-b'], h: ['doc-c'] });
    assert.equal(h.state.__tmDocTabOrderKey, 'order-key');
    assert.deepEqual(h.calls.recompute, ['doc-tab-order-verify']);
    assert.equal(h.calls.invalidate, 1);

    const second = await h.refresh();
    assert.deepEqual(plain(second), { changed: false, updated: false, groupIds: ['g', 'h'] });
    assert.equal(h.calls.recompute.length, 1, 'matching tab order must not re-project the board');
});

test('a correct local fallback is adopted into the shared cache and persisted without a visual change', async () => {
    const h = harness({
        actual: { g: ['doc-a', 'doc-b'], h: ['doc-c'] },
        memory: {}, key: null,
        preview: { docTabOrder: { key: 'order-key', byGroup: { g: ['doc-a', 'doc-b'], h: ['doc-c'] } } },
    });
    const result = await h.refresh();
    assert.deepEqual(plain(result), { changed: false, updated: true, groupIds: ['g', 'h'] });
    assert.deepEqual(plain(h.state.__tmDocTabOrderByGroup), { g: ['doc-a', 'doc-b'], h: ['doc-c'] });
    assert.equal(h.state.__tmDocTabOrderKey, 'order-key');
    assert.equal(h.calls.recompute.length, 0, 'the already displayed order was already correct');
});

test('an expired verification does not publish or clear an order, and empty group responses are not destructive', async () => {
    const stale = harness({
        actual: { g: ['doc-a'], h: [] }, memory: { g: ['doc-b'] }, key: 'order-key', current: false,
    });
    assert.deepEqual(plain(await stale.refresh()), { changed: false, updated: false, groupIds: ['g', 'h'], stale: true });
    assert.deepEqual(plain(stale.state.__tmDocTabOrderByGroup), { g: ['doc-b'] });

    const partial = harness({
        actual: { g: [], h: ['doc-c'] }, memory: { g: ['doc-b'], h: ['doc-c'] }, key: 'order-key',
    });
    const result = await partial.refresh();
    assert.equal(result.changed, false);
    assert.deepEqual(plain(partial.state.__tmDocTabOrderByGroup), { g: ['doc-b'], h: ['doc-c'] },
        'an empty/failed group read must not erase a known order');
});

test('comboBoard order persistence includes every document-grouped board and the current document group', () => {
    const context = vm.createContext({
        console, Map, Set,
        state: { viewMode: 'comboBoard' },
        SettingsStore: { data: { currentGroupId: 'g-current' } },
        __tmGetActiveCustomBoardSet: () => ({ boards: [
            { id: 'b1', groupMode: 'doc', scope: { mode: 'groups', groupIds: ['g-a', 'g-b'] } },
            { id: 'b2', groupMode: 'time', scope: { mode: 'groups', groupIds: ['g-not-needed'] } },
            { id: 'b3', groupMode: 'doc', scope: { mode: 'tabGroup', groupId: 'g-c' } },
            { id: 'b4', groupMode: 'doc', scope: { mode: 'all' } },
            { id: 'b5', groupMode: 'doc', scope: { mode: 'groups', groupIds: ['g-a'] } },
        ] }),
        __tmNormalizeCustomBoardGroupMode: value => value,
        __tmNormalizeCustomBoardScope: value => value,
    });
    vm.runInContext(groupIdsCode + '\nthis.groupIds = __tmGetCurrentCustomBoardDocTabOrderGroupIds;', context);
    assert.deepEqual(JSON.parse(JSON.stringify(context.groupIds())), ['g-current', 'g-a', 'g-b', 'g-c', 'all']);
    context.state.viewMode = 'kanban';
    assert.deepEqual(JSON.parse(JSON.stringify(context.groupIds())), ['g-current'],
        'ordinary Kanban only needs the active document group');
});
