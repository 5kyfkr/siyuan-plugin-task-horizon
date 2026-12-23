'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');

const source = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/10-stores-rules-and-cache.js'), 'utf8');
const extract = (name) => {
    const start = source.search(new RegExp(`    (?:async )?function ${name}\\(`));
    assert.ok(start >= 0, `missing function ${name}`);
    const end = source.indexOf('\n    }', start);
    assert.ok(end > start, `missing end of ${name}`);
    return source.slice(start, end + 6);
};
const clone = (value) => JSON.parse(JSON.stringify(value));
const context = vm.createContext({
    console, Date, Map, Set, WeakMap, WeakSet, TextEncoder, Uint8Array,
    __TM_TASK_SNAPSHOT_VERSION: 4, __TM_TASK_SNAPSHOT_MAX_AGE_MS: 3 * 86400000,
    __TM_TASK_SNAPSHOT_MAX_ENTRIES: 20, __TM_TASK_SNAPSHOT_MAX_BYTES: 20 * 1024 * 1024,
    __TM_TASK_SNAPSHOT_MAX_SINGLE_BYTES: 20 * 1024 * 1024,
    __TM_TASK_SNAPSHOT_CAPTURE_MAX_DOCS: 512, __TM_TASK_SNAPSHOT_CAPTURE_MAX_TASKS: 12000,
    __TM_TASK_REPEAT_RULE_ATTR: 'custom-repeat-rule', __TM_TASK_REPEAT_STATE_ATTR: 'custom-repeat-state',
    __TM_TASK_REPEAT_HISTORY_ATTR: 'custom-repeat-history',
    __tmIsLikelyBlockId: (value) => /^\d{14}-[a-z0-9]{7}$/.test(value),
    __tmGetTaskMetaAttrReadKeys: () => [],
    __tmNormalizeTaskBackgroundColor: (value) => ['pink', 'amber', 'teal', 'blue', 'purple'].includes(String(value || '')) ? String(value) : '',
    __tmNormalizeTaskRepeatRule: (value) => value || { enabled: false, type: 'none' },
    __tmNormalizeTaskRepeatState: (value) => value || {}, __tmNormalizeTaskRepeatHistory: (value) => value || [],
    __tmNormalizeTaskCustomFieldValues: (definition, values) => values,
});
const helperStart = source.indexOf('    function __tmCloneTaskSnapshotValue(');
const helperEnd = source.indexOf('    function __tmRememberSmallCache(', helperStart);
const helpers = source.slice(helperStart, helperEnd);
const functions = ['__tmEstimateJsonByteSize', '__tmParseUpdatedAtNumber', '__tmNormalizeTaskSnapshotDocIds',
    '__tmBuildTaskSnapshotScopeKey', '__tmIsUsableTaskSnapshot', '__tmIsPreservedTaskSnapshot',
    '__tmGetPreservedTaskSnapshotBucket', '__tmSelectPreservedTaskSnapshotCandidates',
    '__tmGetExpectedTaskCountFromMap', '__tmGetExpectedTaskCountMapFromOptions', '__tmGetExpectedTaskTotalForDocs',
    '__tmIsTaskSnapshotRecurringInstance', '__tmGetTaskSnapshotPhysicalTaskCount',
    '__tmGetTaskSnapshotTaskCountCoverage',
    '__tmCanPersistTaskSnapshotProjection',
    '__tmCreateEmptyTaskSnapshotStore', '__tmGetTaskSnapshotStoreUpdatedAt', '__tmBuildTaskSnapshotStore',
    '__tmValidateTaskSnapshotForScope', '__tmIsTaskSessionFresh', '__tmLoadTaskSnapshotForScope', '__tmBuildTaskSnapshotPersistSignature',
    '__tmTaskSnapshotStoreNeedsCompaction', '__tmCancelTaskSnapshotPendingSave', '__tmWithDerivedCacheWriteLock',
    '__tmWithTaskSnapshotWriteLock', '__tmSchedulePersistTaskSnapshot', '__tmLoadTaskSnapshotStore',
    '__tmRestoreTaskIndexInstances', '__tmFetchTaskSnapshotDocEntryForCreatedTask'];
vm.runInContext(helpers + functions.map(extract).join('\n'), context);

async function main() {
    const nested = { __tmPendingInserted: true, __tmLoadedCustomFieldIds: ['project'],
        children: [{ customFieldValues: { project: ['alpha'] }, __tmTaskDetailPendingSave: true }] };
    nested.children[0].parent = nested;
    const copied = context.__tmCloneTaskSnapshotValue(nested);
    assert.deepEqual(clone(copied), { __tmLoadedCustomFieldIds: ['project'], children: [{ customFieldValues: { project: ['alpha'] } }] });
    copied.children[0].customFieldValues.project.push('beta');
    assert.deepEqual(nested.children[0].customFieldValues.project, ['alpha']);
    const fieldValues = {
        content: '任务正文', markdown: '* [X] 任务正文', done: true, priority: 'high', customStatus: 'doing',
        startDate: '2026-09-11', completionTime: '2026-09-12', customTime: '2026-09-13',
        taskCompleteAt: '2026-09-11 10:00:00', taskDateColor: '#00ff00', taskBackgroundColor: 'teal', duration: '45', remark: '备注',
        pinned: true, milestone: true, allDayBottom: true,
        tomatoMinutes: '30', tomatoHours: '0.5', tomatoCount: '2', tomatoEstimateCount: '4',
        repeatRule: { enabled: true, type: 'daily' }, repeatState: { nextDate: '2026-09-12' },
        repeatHistory: [{ completedAt: '2026-09-11' }], customFieldValues: { project: 'alpha' },
        attachments: ['assets/test.png'], attachmentMeta: [{ path: 'assets/test.png', name: 'Test' }],
        parentTaskId: '20260905000000-0000099', taskMarker: 'X', root_id: '20260905000000-0000001',
        docId: '20260905000000-0000001', h2: 'Heading', h2Id: 'heading-1', h2Path: 'Heading',
        h2Sort: '1', h2Created: '20260911090000', h2Rank: 1, docSeq: 2, blockPath: '0001', blockSort: '001',
    };
    const fieldTask = { id: '20260905000000-0000002', ...fieldValues };
    const fieldTaskBefore = clone(fieldTask);
    const fieldRoundTrip = context.__tmHydrateTaskSnapshotTaskForRuntime(
        context.__tmCompactTaskSnapshotTaskForStore(fieldTask));
    for (const [field, value] of Object.entries(fieldValues)) {
        assert.deepEqual(clone(fieldRoundTrip[field]), value, 'snapshot round-trip must preserve ' + field);
    }
    assert.deepEqual(fieldTask, fieldTaskBefore, 'snapshot packing must not mutate live fields');
    const headingRoundTrip = context.__tmHydrateTaskSnapshotTaskForRuntime(clone(
        context.__tmCompactTaskSnapshotTaskForStore({ id: fieldTask.id, h2Sort: NaN, h2Rank: NaN,
            children: [{ id: '20260905000000-0000003', h2Sort: 0, h2Rank: 0 }] })));
    assert.equal(headingRoundTrip.h2Sort, NaN, 'JSON null restores the missing sort');
    assert.equal(headingRoundTrip.h2Rank, NaN, 'JSON null restores the missing rank');
    assert.equal(headingRoundTrip.children[0].h2Sort, 0, 'a real zero sort is retained');
    assert.equal(headingRoundTrip.children[0].h2Rank, 0, 'a real zero rank is retained');
    for (const [field, alias, cleared, old] of [
        ['priority', 'custom_priority', '', 'high'], ['priority', 'customPriority', '', 'high'],
        ['duration', 'custom_duration', '', '45'], ['remark', 'custom_remark', '', 'old'],
        ['startDate', 'custom_start_date', '', '2026-09-11'], ['completionTime', 'custom_completion_time', '', '2026-09-12'],
        ['taskDateColor', 'custom_task_date_color', '', '#ff0000'], ['taskBackgroundColor', 'task_background_color', '', 'pink'], ['taskCompleteAt', 'task_complete_at', '', '2026-09-11 10:00'],
        ['customTime', 'custom_time', '', '2026-09-13'], ['customStatus', 'custom_status', '', 'doing'],
        ['pinned', 'customPinned', false, true], ['milestone', 'customMilestone', false, true],
        ['allDayBottom', 'customAllDayBottom', false, true],
    ]) {
        const packedClear = context.__tmCompactTaskSnapshotTaskForStore({ id: fieldTask.id, [field]: cleared, [alias]: old });
        const restoredClear = context.__tmHydrateTaskSnapshotTaskForRuntime(packedClear);
        assert.equal(restoredClear[field], cleared, 'snapshot must retain explicit clearing of ' + field);
        assert.equal(restoredClear[alias], undefined, 'snapshot must discard the stale alias ' + alias);
        const legacyAlias = context.__tmHydrateTaskSnapshotTaskForRuntime(context.__tmCompactTaskSnapshotTaskForStore({ id: fieldTask.id, [alias]: old }));
        assert.equal(legacyAlias[field], old, 'alias-only legacy records must still restore ' + field);
    }
    const now = Date.now();
    const repeatSnapshotTasks = {
        physicalA: { id: 'physical-a', root_id: '20260905000000-0000001' },
        repeatA1: { id: 'repeatinst:source-a:one', root_id: '20260905000000-0000001', isRecurringInstance: true },
        repeatA2: { id: 'repeatinst:source-a:two', root_id: '20260905000000-0000001' },
        physicalB: { id: 'physical-b', root_id: '20260905000000-0000010' },
    };
    const repeatTaskCountMap = new Map([
        ['20260905000000-0000001', 1],
        ['20260905000000-0000010', 1],
    ]);
    const repeatCoverage = context.__tmGetTaskSnapshotTaskCountCoverage([
        '20260905000000-0000001', '20260905000000-0000010',
    ], repeatSnapshotTasks, { taskCountMap: repeatTaskCountMap });
    assert.equal(repeatCoverage.physicalTaskCount, 2);
    assert.equal(repeatCoverage.coverage.ok, true,
        'virtual recurring instances must not count as extra physical tasks during coverage validation');
    const incompleteSnapshotTasks = { ...repeatSnapshotTasks };
    delete incompleteSnapshotTasks.physicalB;
    const incompleteCoverage = context.__tmGetTaskSnapshotTaskCountCoverage([
        '20260905000000-0000001', '20260905000000-0000010',
    ], incompleteSnapshotTasks, { taskCountMap: repeatTaskCountMap });
    assert.equal(incompleteCoverage.coverage.ok, false,
        'virtual recurring instances must not hide missing physical tasks');
    Object.assign(context, {
        SettingsStore: { data: { currentGroupId: 'group-0' } },
        state: { taskTree: [{ id: '20260905000000-0000001' }] },
    });
    assert.equal(context.__tmCanPersistTaskSnapshotProjection([
        '20260905000000-0000001', '20260905000000-0000010',
    ], repeatSnapshotTasks, { taskCountMap: repeatTaskCountMap }), true,
    'snapshot persistence must use the same physical-task coverage semantics');

    const document = {
        id: '20260905000000-0000001', name: '任务文档', tasks: [{
            id: '20260905000000-0000002', content: '检查任务', custom_priority: 'high',
            start_date: '2026-09-05', children: [],
        }],
    };
    const legacy = {
        version: 4, createdAt: now, updatedAt: now, groupId: 'group-0', docIds: [document.id],
        scopeKey: context.__tmBuildTaskSnapshotScopeKey([document.id], 'group-0'),
        taskTree: [document], otherBlocks: [{ id: '20260905000000-0000003', content: '辅助块' }],
    };
    const legacyBefore = clone(legacy);
    vm.runInContext(extract('__tmRestoreTaskSnapshotIntoState'), context);
    context.__tmMergeLocalTaskPatchIntoTaskTree = () => {};
    const legacyTree = { groupId: legacy.groupId, taskTree: legacy.taskTree };
    const restoreLegacy = (docId, expected) => context.__tmRestoreTaskSnapshotIntoState(legacyTree, {
        groupId: legacy.groupId, docIds: [docId], consumeMaterialized: true,
        taskCountMap: new Map([[docId, expected]]),
    });
    assert.equal(restoreLegacy('20260905000000-0000099', 1), null, 'reject a mismatched tree without a scope list');
    assert.equal(restoreLegacy(document.id, 2), null, 'apply task coverage to inferred document IDs');
    assert.equal(restoreLegacy(document.id, 1).reusedDocCount, 0, 'legacy trees still need a private copy');
    assert.deepEqual(clone(context.state.__tmLoadedDocIdsForTasks), [document.id]);
    assert.notEqual(context.state.taskTree[0], document);
    const packed = context.__tmBuildTaskSnapshotStore(legacy);
    assert.equal(packed.order.length, 1);
    assert.equal(packed.snapshots[legacy.scopeKey].taskTree, undefined);
    assert.deepEqual(clone(legacy), legacyBefore, 'packing must not mutate runtime data');
    const docKey = packed.snapshots[legacy.scopeKey].docDataKeys[0];
    const pooledDoc = packed.docs[docKey];
    for (let index = 1; index < 20; index += 1) {
        const groupId = `group-${index}`;
        const scopeKey = context.__tmBuildTaskSnapshotScopeKey([document.id], groupId);
        packed.snapshots[scopeKey] = { ...packed.snapshots[legacy.scopeKey], groupId, scopeKey };
    }
    const packedBefore = clone(packed);
    let clonedValues = 0;
    let compactedTasks = 0;
    let pooledDocEstimates = 0;
    const originalClone = context.__tmCloneTaskSnapshotValue;
    const originalCompact = context.__tmCompactTaskSnapshotTaskForStore;
    const originalEstimate = context.__tmEstimateJsonByteSize;
    context.__tmCloneTaskSnapshotValue = (...args) => { clonedValues += 1; return originalClone(...args); };
    context.__tmCompactTaskSnapshotTaskForStore = (...args) => { compactedTasks += 1; return originalCompact(...args); };
    context.__tmEstimateJsonByteSize = (value) => {
        if (value === pooledDoc) pooledDocEstimates += 1;
        return originalEstimate(value);
    };
    const restored = context.__tmBuildTaskSnapshotStore(packed);
    assert.equal(restored.order.length, 20);
    assert.equal(clonedValues, 0, 'startup must not hydrate or clone every scope');
    assert.equal(compactedTasks, 0, 'current-format pools must not be repacked on startup');
    assert.equal(pooledDocEstimates, 1, 'shared document bytes must only be measured once per store build');
    assert.equal(restored.docs[docKey], pooledDoc);
    assert.equal(Object.keys(restored.docs).length, 1);
    assert.deepEqual(clone(packed), packedBefore);

    context.__tmTaskSnapshotPendingDocSaves = new Map();
    context.__tmTaskSnapshotStoreCache = restored;
    const scope = await context.__tmLoadTaskSnapshotForScope({ cachedOnly: true, docIds: [document.id], groupId: 'group-0' });
    assert.ok(scope);
    const otherScope = 'group-0|20261111000000-aaaaaaa';
    const selection = {};
    restored.snapshots[otherScope] = { updatedAt: Date.now() + 5000 };
    const exact = await context.__tmLoadTaskSnapshotForScope({ cachedOnly: true, docIds: [document.id], groupId: 'group-0',
        groupSelection: selection });
    assert.equal(exact.scopeKey, scope.scopeKey);
    assert.equal(selection.needsFreshness, true, 'a different newer scope must flag the exact candidate for live verification');
    delete restored.snapshots[otherScope];
    const repairSelection = {};
    const repairCandidate = await context.__tmLoadTaskSnapshotForScope({ cachedOnly: true, docIds: [document.id], groupId: 'group-0',
        allowIncrementalDocRepair: true, groupSelection: repairSelection });
    assert.ok(repairCandidate);
    assert.equal(repairSelection.needsFreshness, true, 'checklist repair must validate even when no newer sibling scope exists');
    assert.equal(repairSelection.repairBase, restored.snapshots[repairCandidate.scopeKey]);
    const miss = await context.__tmLoadTaskSnapshotForScope({ cachedOnly: true, docIds: ['20261111000000-aaaaaaa'],
        groupId: 'group-0', groupSelection: selection });
    assert.equal(miss, null);
    assert.equal(selection.needsFreshness, false);
    context.__tmTaskSnapshotPendingDocSaves.set(otherScope + '|all', { firstDirtyAt: Date.now() });
    const pendingSelection = {};
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ cachedOnly: true, docIds: ['20261111000000-aaaaaaa'],
        groupId: 'group-0', boardPreview: true, kanbanSwitch: true, groupSelection: pendingSelection }), null);
    assert.equal(pendingSelection.pendingCheckpoint, true, 'preview distinguishes a pending save from a cold miss');
    context.__tmTaskSnapshotPendingDocSaves.clear();
    const checkpoint = { cachedOnly: true, docIds: [document.id], groupId: 'group-0' };
    context.__tmTaskStore = { isSourceCurrent: () => false };
    assert.equal(await context.__tmLoadTaskSnapshotForScope(checkpoint), null);
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ ...checkpoint, boardPreview: true, groupSelection: {} }), null);
    const stale = await context.__tmLoadTaskSnapshotForScope({ ...checkpoint, boardPreview: true });
    assert.ok(stale);
    assert.equal(context.__tmRestoreTaskSnapshotIntoState(stale, checkpoint), null);
    assert.equal(context.__tmRestoreTaskSnapshotIntoState(stale, { ...checkpoint, boardPreview: true }), null);
    const boardPreview = {};
    context.state.__tmBoardSnapshotPreview = boardPreview;
    context.state.modal = { isConnected: true };
    const restoreOptions = { ...checkpoint, boardPreview };
    assert.equal(context.__tmRestoreTaskSnapshotIntoState(stale, { ...restoreOptions, groupId: 'another' }), null);
    assert.equal(context.__tmRestoreTaskSnapshotIntoState({ ...stale, taskTree: [{ id: '20260905000000-0000099', tasks: [] }] }, restoreOptions), null);
    assert.ok(context.__tmRestoreTaskSnapshotIntoState(stale, restoreOptions));
    const combo = { ...checkpoint, groupId: 'new-group', boardPreview: true, comboBoardPreview: true };
    assert.equal(await context.__tmLoadTaskSnapshotForScope(combo), null, 'never borrow auxiliary blocks from another group');
    const donor = restored.snapshots[legacy.scopeKey];
    restored.snapshots[legacy.scopeKey] = { ...donor, otherBlockDataKey: '', viewState: { from: 'donor' }, docTabOrder: { key: 'other' } };
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ ...combo, comboBoardPreview: false }), null);
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ ...combo, boardPreview: false }), null);
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ ...combo, groupSelection: {} }), null);
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ ...combo, docIds: [document.id, '20261111000000-aaaaaaa'] }), null);
    context.__tmTaskStore.isSourceCurrent = () => true;
    const borrowed = await context.__tmLoadTaskSnapshotForScope(combo);
    assert.equal(borrowed.groupId, combo.groupId);
    assert.equal(borrowed.viewState, undefined);
    assert.equal(borrowed.docTabOrder, undefined);
    assert.equal(context.__tmRestoreTaskSnapshotIntoState(borrowed, combo), null, 'requires the active preview token');
    let published;
    context.__tmTaskStore.replaceFlat = (_, opts) => { published = opts; };
    assert.ok(context.__tmRestoreTaskSnapshotIntoState(borrowed, { ...combo, boardPreview }));
    assert.equal(published.previewOnly, true);
    assert.equal(published.authoritative, false);
    assert.equal(restored.snapshots[borrowed.scopeKey], undefined);
    restored.snapshots[legacy.scopeKey] = donor;
    delete context.state.__tmBoardSnapshotPreview;
    delete context.state.modal;
    delete context.__tmTaskStore;
    assert.equal(scope.taskTree[0].tasks[0].priority, 'high');
    assert.equal(scope.taskTree[0].tasks[0].start_date, '2026-09-05');
    scope.taskTree[0].tasks[0].content = 'local edit';
    scope.otherBlocks[0].content = 'local auxiliary edit';
    assert.deepEqual(clone(restored.docs[docKey]), packedBefore.docs[docKey], 'materialized tasks must not alias the packed cache');
    assert.deepEqual(clone(restored.otherBlockSets), packedBefore.otherBlockSets);
    assert.equal(compactedTasks, 0);

    const corrupt = clone(packed);
    corrupt.snapshots[legacy.scopeKey].docDataKeys.push('missing');
    const rejected = context.__tmBuildTaskSnapshotStore(corrupt);
    assert.equal(rejected.snapshots[legacy.scopeKey], undefined, 'a missing pooled doc must reject the whole scope, not restore a partial tree');
    const missingOther = clone(packed);
    missingOther.snapshots[legacy.scopeKey].otherBlockDataKey = 'missing';
    assert.equal(context.__tmBuildTaskSnapshotStore(missingOther).snapshots[legacy.scopeKey], undefined);
    const preserved = clone(packed);
    preserved.snapshots[legacy.scopeKey].preserve = true;
    preserved.snapshots.newer = {
        ...preserved.snapshots[legacy.scopeKey], scopeKey: 'newer', updatedAt: now + 1, docDataKeys: ['missing'],
    };
    assert.ok(context.__tmBuildTaskSnapshotStore(preserved).snapshots[legacy.scopeKey],
        'an invalid newer record must not displace the last valid preserved scope in the group');

    context.__TM_TASK_SNAPSHOT_MAX_BYTES = originalEstimate(restored) + 512;
    assert.equal(context.__tmBuildTaskSnapshotStore(packed).order.length, 20, 'shared payloads must not be charged repeatedly to the total budget');
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = 1400;
    const bounded = context.__tmBuildTaskSnapshotStore(packed);
    assert.ok(originalEstimate(bounded) <= 1400, 'UTF-8 encoded store size must respect the total byte budget');
    assert.ok(bounded.order.length > 0 && bounded.order.length < 20);
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = 20 * 1024 * 1024;
    exerciseGroupRetention(legacy, now);
    context.__TM_TASK_SNAPSHOT_MAX_SINGLE_BYTES = 700;
    const oversized = clone(legacy);
    oversized.taskTree[0].tasks[0].content = '大'.repeat(2000);
    const rejectedLarge = context.__tmBuildTaskSnapshotStore(oversized);
    assert.equal(rejectedLarge.order.length, 0, 'single-scope limits must include pooled document bytes');
    assert.equal(Object.keys(rejectedLarge.docs).length, 0, 'rejected scopes must not leave orphaned pool payloads');
    context.__TM_TASK_SNAPSHOT_MAX_SINGLE_BYTES = 20 * 1024 * 1024;

    const expired = clone(legacy);
    expired.createdAt = now - 4 * 86400000;
    assert.equal(context.__tmBuildTaskSnapshotStore(expired).order.length, 0);
    expired.preserve = true;
    assert.equal(context.__tmBuildTaskSnapshotStore(expired).order.length, 1, 'preserved groups retain existing lifetime semantics');
    expired.version = 3;
    assert.equal(context.__tmBuildTaskSnapshotStore(expired).order.length, 0);
    const persistedSignature = context.__tmBuildTaskSnapshotPersistSignature(packed.snapshots[legacy.scopeKey], packed);
    const changedPool = clone(packed);
    changedPool.docs[docKey].tasks[0].taskDateColor = 'red';
    assert.notEqual(context.__tmBuildTaskSnapshotPersistSignature(changedPool.snapshots[legacy.scopeKey], changedPool), persistedSignature,
        'a field or pool change must affect the signature even if the timestamp and pool key do not change');
    await exerciseDocumentPatches(legacy);
    exerciseDeletedDocumentPatches(legacy);
    await exercisePersistence(legacy, packed);
    await exerciseDetachedSnapshotHandoff(legacy);
    await exerciseDocumentReadFailures(legacy.taskTree[0].id);
    await exerciseLoadCost(legacy);
    console.log('task snapshot pool behavioral tests passed');
}

function exerciseGroupRetention(legacy, now) {
    const make = (groupId, n, age) => {
        const docId = `20260905000000-000000${n}`;
        const snapshot = clone(legacy);
        snapshot.taskTree[0].id = docId;
        snapshot.taskTree[0].tasks[0].content = `doc${n}`.repeat(300);
        return { ...snapshot, groupId, activeDocId: 'all', preserve: groupId !== 'all',
            docIds: [docId], scopeKey: context.__tmBuildTaskSnapshotScopeKey([docId], groupId),
            createdAt: now - age, updatedAt: now - age };
    };
    const first = make('group-a', 1, 1);
    const second = make('group-b', 2, 4);
    const all = make('all', 3, 0);
    const extra = [make('group-a', 4, 2), make('group-a', 5, 3), make('all', 6, 5)];
    const pack = (...snapshots) => context.__tmBuildTaskSnapshotStore({ snapshots });
    const required = pack(first, second, all);
    const full = pack(...extra, first, second, all);
    const before = clone(full);
    assert.equal(full.order.length, 6, 'spare capacity must still keep alternate view scopes');
    const originalLimit = context.__TM_TASK_SNAPSHOT_MAX_BYTES;
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = context.__tmEstimateJsonByteSize(required) + 128;
    const bounded = context.__tmBuildTaskSnapshotStore(full);
    assert.deepEqual(Array.from(bounded.order), [first.scopeKey, second.scopeKey, all.scopeKey],
        'keep one scope per group including all before extra scopes of the same group');
    assert.deepEqual(clone(context.__tmBuildTaskSnapshotStore(clone(bounded))), clone(bounded));
    assert.deepEqual(clone(full), before, 'retention must not mutate the previous store');
    // A more recent combination board uses only part of the ordinary all scope.
    const subset = { ...all, otherBlocks: [] };
    const docIds = [...subset.docIds, ...extra[2].docIds];
    const complete = { ...subset, docIds, scopeKey: context.__tmBuildTaskSnapshotScopeKey(docIds, 'all'),
        updatedAt: now - 10, createdAt: now - 10, taskTree: [...subset.taskTree, ...extra[2].taskTree] };
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = originalLimit;
    const withBoard = pack(first, second, subset, complete);
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = context.__tmEstimateJsonByteSize(pack(first, second, complete)) + 128;
    assert.deepEqual(Array.from(context.__tmBuildTaskSnapshotStore(withBoard).order),
        [first.scopeKey, second.scopeKey, complete.scopeKey], 'a newer subset should not evict its full all-documents scope');
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = context.__tmEstimateJsonByteSize(required) + 128;
    assert.deepEqual(Array.from(context.__tmBuildTaskSnapshotStore(withBoard).order),
        [first.scopeKey, second.scopeKey, subset.scopeKey], 'keep the subset if the complete scope cannot fit');
    const expired = make('all', 7, 4 * 86400000);
    expired.updatedAt = now + 1;
    const broken = { ...make('all', 8, -2), taskTree: null, docDataKeys: ['missing'] };
    const tab = { ...make('all', 9, -3), activeDocId: first.docIds[0] };
    assert.ok(pack(expired, broken, tab, first, second, all).snapshots[all.scopeKey],
        'expired, broken or single-tab records must not take priority over all documents');
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = context.__tmEstimateJsonByteSize(pack(first, second)) + 128;
    const tiny = context.__tmBuildTaskSnapshotStore(full);
    assert.deepEqual(Array.from(tiny.order), [first.scopeKey, second.scopeKey]);
    context.__TM_TASK_SNAPSHOT_MAX_BYTES = originalLimit;
}

async function exerciseDocumentReadFailures(docId) {
    let result = { tasks: [] };
    let rejectRead = true;
    let revision = 0;
    let built = 0;
    let changeDuringBuild = false;
    Object.assign(context, {
        API: { getTasksByDocument: async () => { if (rejectRead) throw new Error('read failed'); return result; } },
        __tmTaskStore: { captureRead: () => ({ revision }), isReadCurrent: (token) => token.revision === revision },
        __tmBuildTaskIndexEntriesFromRows: async () => {
            built += 1;
            if (changeDuringBuild) revision += 1;
            return [{ id: docId }];
        },
        __tmBuildTaskTreeFromTaskIndexBlocks: () => [],
        __tmNormalizeDocAliasValue: (value) => value || '', __tmNormalizeDocIconValue: (value) => value || '',
    });
    assert.equal(await context.__tmFetchTaskSnapshotDocEntryForCreatedTask(docId), null);
    assert.equal(built, 0, 'failed reads must not create an empty authoritative document');
    rejectRead = false;
    result = { tasks: [], limitReached: 1 };
    assert.equal(await context.__tmFetchTaskSnapshotDocEntryForCreatedTask(docId), null);
    assert.equal(built, 0, 'truncated reads must not replace complete pooled documents');
    result = { tasks: [] };
    changeDuringBuild = true;
    assert.equal(await context.__tmFetchTaskSnapshotDocEntryForCreatedTask(docId), null, 'document enrichment must retain the original read token');
    changeDuringBuild = false;
    assert.equal((await context.__tmFetchTaskSnapshotDocEntryForCreatedTask(docId)).id, docId, 'confirmed empty documents remain valid');
}

function exerciseDeletedDocumentPatches(legacy) {
    const document = { ...clone(legacy.taskTree[0]), docUpdated: '20261023120000', tasks: [
        { id: '20261023120000-0000001', updated: '20261023120000', children: [] },
        { id: '20261023122910-0000002', updated: '20261023122910', children: [
            { id: '20261023122911-0000003', updatedAt: Date.now(), children: [] },
        ] },
    ] };
    const scope = { ...clone(legacy), queryLimit: 20000, taskTree: [document] };
    const packed = context.__tmBuildTaskSnapshotStore(scope);
    const secondScopeKey = context.__tmBuildTaskSnapshotScopeKey(scope.docIds, 'another-group');
    packed.snapshots[secondScopeKey] = { ...packed.snapshots[scope.scopeKey],
        groupId: 'another-group', scopeKey: secondScopeKey };
    const original = clone(packed);
    const options = { scopeKey: scope.scopeKey, queryLimit: 20000, readStartedAt: Date.now() };
    // Deleting the newest task lowers MAX(task.updated), while the document
    // revision can stay equal because host timestamps have second precision.
    const afterDelete = { ...document, tasks: [document.tasks[0]] };
    const patched = context.__tmPatchTaskSnapshotDocuments(packed, [afterDelete], options);
    assert.notEqual(patched?.stale, true, 'deleting the newest task must not look like an older document');
    assert.equal(patched.affectedScopes.length, 2, 'deletion must update every group sharing the document');
    for (const record of Object.values(patched.store.snapshots)) {
        const restored = context.__tmMaterializeTaskSnapshotRecord(record, patched.store);
        assert.deepEqual(Array.from(restored.taskTree[0].tasks, (task) => task.id), [document.tasks[0].id]);
    }
    const empty = context.__tmPatchTaskSnapshotDocuments(patched.store, [{ ...document, tasks: [] }], {
        ...options, readStartedAt: Date.now(),
    });
    assert.notEqual(empty?.stale, true, 'deleting the final task must persist an empty document');
    for (const record of Object.values(empty.store.snapshots)) {
        assert.equal(context.__tmMaterializeTaskSnapshotRecord(record, empty.store).taskTree[0].tasks.length, 0);
    }
    const older = context.__tmPatchTaskSnapshotDocuments(packed, [{ ...afterDelete, docUpdated: '20261023115959' }], options);
    assert.equal(older.stale, true, 'an older document revision must still be rejected');
    assert.equal(older.staleReason, 'doc-revision-newer');
    assert.equal(older.conflictScope, 'current');
    const missing = context.__tmPatchTaskSnapshotDocuments(packed, [{ ...afterDelete, updated: '', docUpdated: '' }], options);
    assert.equal(missing.staleReason, 'doc-revision-missing');
    const concurrent = clone(packed);
    concurrent.snapshots[scope.scopeKey].updatedAt = options.readStartedAt + 1000;
    const newer = context.__tmPatchTaskSnapshotDocuments(concurrent, [afterDelete], options);
    assert.equal(newer.stale, true, 'a snapshot written after the read started must still be rejected');
    assert.equal(newer.staleReason, 'record-updated-during-read');
    assert.equal(newer.conflictScope, 'current');
    assert.deepEqual(clone(packed), original, 'deletion patches must not mutate the source store');
}

async function exerciseDocumentPatches(legacy) {
    const firstDoc = clone(legacy.taskTree[0]);
    const secondDoc = { id: '20260905000000-0000010', name: 'unaffected', tasks: [] };
    const docIds = [firstDoc.id, secondDoc.id];
    const current = { ...clone(legacy), docIds, queryLimit: 20000, taskTree: [firstDoc, secondDoc],
        scopeKey: context.__tmBuildTaskSnapshotScopeKey(docIds, legacy.groupId),
        viewState: { ready: true }, viewStates: { list: {} }, customTaskOrderView: { ids: [] } };
    const packed = context.__tmBuildTaskSnapshotStore(current);
    for (let index = 1; index < 20; index += 1) {
        const groupId = `group-${index}`;
        const scopeKey = context.__tmBuildTaskSnapshotScopeKey(docIds, groupId);
        packed.snapshots[scopeKey] = { ...packed.snapshots[current.scopeKey], groupId, scopeKey };
    }
    const before = clone(packed);
    const untouchedKey = packed.snapshots[current.scopeKey].docDataKeys[1];
    const originalPack = context.__tmBuildTaskSnapshotRecordForStore;
    let packedDocs = 0;
    context.__tmBuildTaskSnapshotRecordForStore = (record, ...args) => {
        packedDocs += record.taskTree?.length || 0;
        return originalPack(record, ...args);
    };
    firstDoc.tasks[0].done = true;
    const options = { scopeKey: current.scopeKey, queryLimit: 20000 };
    const result = context.__tmPatchTaskSnapshotDocuments(packed, [firstDoc], options);
    assert.equal(result.affectedScopes.length, 20);
    assert.equal(packedDocs, 1, 'a changed document shared by twenty scopes is packed once');
    assert.equal(result.store.docs[untouchedKey], packed.docs[untouchedKey], 'untouched pool objects must retain identity');
    for (const record of Object.values(result.store.snapshots)) {
        assert.equal(record.docDataKeys[1], untouchedKey);
        assert.equal(record.createdAt, current.createdAt, 'a partial update must not renew the whole scope freshness');
        assert.equal(record.viewState, undefined);
        assert.equal(record.viewStates, undefined);
        assert.equal(record.customTaskOrderView, undefined);
    }
    assert.deepEqual(clone(packed), before, 'patching must not mutate the disk or memory source');
    const unchanged = context.__tmPatchTaskSnapshotDocuments(result.store, [firstDoc], options);
    assert.equal(unchanged.affectedScopes.length, 0);
    assert.equal(context.__tmPatchTaskSnapshotDocuments(packed, [firstDoc], { ...options, queryLimit: 500 }), null);
    const broken = clone(packed);
    delete broken.docs[untouchedKey];
    assert.equal(context.__tmPatchTaskSnapshotDocuments(broken, [firstDoc], options), null, 'missing pool references require full-scope recovery');
    const newer = clone(packed);
    newer.docs[newer.snapshots[current.scopeKey].docDataKeys[0]].docUpdated = '20260906000000';
    assert.equal(context.__tmPatchTaskSnapshotDocuments(newer, [firstDoc], options).stale, true, 'older documents must not overwrite newer disk data');
    const mismatch = clone(packed);
    const differentScope = Object.keys(mismatch.snapshots).find((key) => key !== current.scopeKey);
    mismatch.snapshots[differentScope].queryLimit = 500;
    const partial = context.__tmPatchTaskSnapshotDocuments(mismatch, [firstDoc], options);
    assert.equal(partial.store.snapshots[differentScope], mismatch.snapshots[differentScope], 'different query coverage must remain isolated');
    context.__tmBuildTaskSnapshotRecordForStore = originalPack;

    let disk = packed;
    let writes = 0;
    let failWrite = false;
    let onWrite = null;
    const timers = [];
    const idle = [];
    Object.assign(context, {
        SettingsStore: { data: { currentGroupId: current.groupId } },
        state: { taskTree: [firstDoc, secondDoc], activeDocId: 'all', __tmLoadedDocIdsForTasks: docIds },
        __TM_TASK_INDEX_QUERY_LIMIT: 20000, TASK_SNAPSHOT_FILE_PATH: 'snapshot.json',
        __tmDerivedCacheWriteTails: new Map(), __tmTaskSnapshotSaveGeneration: 0,
        __tmTaskSnapshotSaveTimer: null, __tmTaskSnapshotSaveInFlight: false,
        __tmTaskSnapshotLastCheckpointAt: 0,
        __tmTaskSnapshotPendingDocSaves: new Map(), __tmTaskSnapshotStoreCache: packed,
        setTimeout: (callback) => { timers.push(callback); return timers.length; }, clearTimeout: () => {},
        __tmScheduleIdleTask: (callback) => idle.push(callback),
        __tmGetHighPriorityInteractionWaitMs: () => 0, __tmGetExternalTaskTxQuietWaitMs: () => 0,
        __tmCanPersistTaskSnapshotProjection: () => true,
        __tmTaskStore: { captureRead: () => ({}), isReadCurrent: () => true },
        __tmBuildTaskSnapshotPayload: () => assert.fail('incremental save must not clone the full scope'),
        __tmReadDerivedCacheFile: async () => clone(disk),
        __tmWriteJsonFile: async (file, store) => {
            writes += 1;
            if (onWrite) { const callback = onWrite; onWrite = null; callback(); }
            if (failWrite) return false;
            disk = clone(store);
            return true;
        },
    });
    assert.equal(context.__tmSchedulePersistTaskSnapshot({ onlyIfMissing: true }), false,
        'an unchanged verification must not rewrite an existing exact checkpoint');
    assert.equal(timers.length, 0);
    const schedule = (ids) => context.__tmSchedulePersistTaskSnapshot({ changedDocIds: ids, mergeLocalPatchesBeforeSave: false });
    const flush = async () => {
        const deadline = Date.now() + 5000;
        do {
            while (timers.length) timers.shift()();
            while (idle.length) idle.shift()();
            while (context.__tmTaskSnapshotSaveInFlight) {
                assert.ok(Date.now() < deadline);
                await new Promise((resolve) => setImmediate(resolve));
            }
        } while (timers.length || idle.length);
        while (context.__tmTaskSnapshotSaveInFlight) {
            assert.ok(Date.now() < deadline);
            await new Promise((resolve) => setImmediate(resolve));
        }
    };
    secondDoc.name = 'also changed';
    schedule([firstDoc.id]);
    schedule([secondDoc.id]);
    assert.equal(context.__tmSchedulePersistTaskSnapshot({ onlyIfMissing: true }), true,
        'returning to a pending scope resumes its document patch, not a full rebuild');
    await flush();
    assert.equal(writes, 1, 'rapid changes to two documents must share one save');
    const saved = context.__tmMaterializeTaskSnapshotRecord(disk.snapshots[current.scopeKey], disk);
    assert.equal(saved.taskTree[0].tasks[0].done, true);
    assert.equal(saved.taskTree[1].name, 'also changed');
    assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 0);
    firstDoc.tasks[0].done = false;
    failWrite = true;
    const lastDisk = clone(disk);
    const lastCache = context.__tmTaskSnapshotStoreCache;
    schedule([firstDoc.id]);
    await flush();
    assert.deepEqual(disk, lastDisk);
    assert.equal(context.__tmTaskSnapshotStoreCache, lastCache);
    assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 1, 'failed saves retain dirty document IDs');
    failWrite = false;
    secondDoc.name = 'retry together';
    schedule([secondDoc.id]);
    await flush();
    const recovered = context.__tmMaterializeTaskSnapshotRecord(disk.snapshots[current.scopeKey], disk);
    assert.equal(recovered.taskTree[0].tasks[0].done, false);
    assert.equal(recovered.taskTree[1].name, 'retry together');
    assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 0);
    firstDoc.tasks[0].done = true;
    let overlappedPending = 0;
    onWrite = () => {
        secondDoc.name = 'arrived during write';
        schedule([secondDoc.id]);
        overlappedPending = context.__tmTaskSnapshotPendingDocSaves.size;
    };
    schedule([firstDoc.id]);
    await flush();
    assert.equal(overlappedPending, 1, 'successful old saves cannot clear newer pending versions');
    const latest = context.__tmMaterializeTaskSnapshotRecord(disk.snapshots[current.scopeKey], disk);
    assert.equal(latest.taskTree[0].tasks[0].done, true);
    assert.equal(latest.taskTree[1].name, 'arrived during write');
    assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 0);
    const shared = disk.snapshots[differentScope];
    const sharedKey = shared.docDataKeys[0];
    disk.docs.newer = { ...disk.docs[sharedKey], docUpdated: '20260907000000' };
    shared.docDataKeys[0] = 'newer';
    firstDoc.docUpdated = '20260906000000';
    const beforeConflict = clone(disk);
    const previousWrites = writes;
    schedule([firstDoc.id]);
    await flush();
    assert.equal(writes, previousWrites, 'one newer shared scope must block the entire patch');
    assert.deepEqual(disk, beforeConflict);
    assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 1);

    const diskStamp = '20261212120010';
    const liveStamp = '20261212120000';
    disk = clone(context.__tmBuildTaskSnapshotStore({ ...current, taskTree: [
        { ...firstDoc, updated: diskStamp, docUpdated: diskStamp }, secondDoc,
    ] }));
    Object.assign(firstDoc, { updated: liveStamp, docUpdated: liveStamp, name: 'verified' });
    const repairBase = clone(disk.snapshots[current.scopeKey]);
    const repair = () => context.__tmSchedulePersistTaskSnapshot({ changedDocIds: [firstDoc.id],
        repairedDocIds: [firstDoc.id], repairBase, mergeLocalPatchesBeforeSave: false });
    let revision = 0;
    let probes = 0;
    let onProbe;
    context.__tmTaskStore = { captureRead: () => ({ revision }), isReadCurrent: token => token.revision === revision };
    context.__tmFlushSqlTransactionsSafe = async () => true;
    context.__tmProbeCurrentGroupTaskFreshness = async ({ docIds: ids, taskTree }) => {
        probes++;
        assert.deepEqual(clone(ids), [firstDoc.id]);
        assert.equal(taskTree[0], firstDoc);
        const meta = { status: 'unchanged', docFreshnessMap: new Map([[firstDoc.id, { exists: true, docUpdated: liveStamp }]]) };
        onProbe?.(meta);
        return meta;
    };
    const expectBlocked = async (expected, hook) => {
        onProbe = hook;
        repair();
        await flush();
        onProbe = null;
        assert.equal(writes, previousWrites, expected);
        assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 1);
    };
    schedule([firstDoc.id]);
    await flush();
    assert.equal(probes, 0, 'an ordinary checkpoint must not authorize revision rollback');
    context.__tmFlushSqlTransactionsSafe = async () => false;
    await expectBlocked('flush-failed');
    context.__tmFlushSqlTransactionsSafe = async () => true;
    await expectBlocked('changed', meta => { meta.status = 'changed'; });
    await expectBlocked('unavailable', meta => { meta.readFailure = true; });
    await expectBlocked('revision-mismatch', meta => { meta.docFreshnessMap.get(firstDoc.id).docUpdated = diskStamp; });
    await expectBlocked('superseded', () => { revision++; });
    await expectBlocked('superseded', () => { context.state.__tmDocumentLoadGeneration = 1; });
    await expectBlocked('base-changed', () => { disk.snapshots[current.scopeKey].updatedAt--; });
    disk.snapshots[current.scopeKey] = clone(repairBase);
    await expectBlocked('base-changed', () => { disk.snapshots[current.scopeKey].docDataKeys[0] = 'replaced'; });
    disk.snapshots[current.scopeKey] = clone(repairBase);
    disk.snapshots[differentScope] = { ...clone(repairBase), groupId: 'group-1', scopeKey: differentScope };
    const sharedBase = clone(disk.snapshots[differentScope]);
    const sharedDoc = clone(disk.docs[sharedBase.docDataKeys[0]]);
    await expectBlocked('unchanged', () => { disk.snapshots[differentScope].updatedAt = Date.now() + 1000; });
    disk.snapshots[differentScope] = clone(sharedBase);
    await expectBlocked('unchanged', () => { disk.docs[sharedBase.docDataKeys[0]].name = 'corrupt'; });
    disk.docs[sharedBase.docDataKeys[0]] = clone(sharedDoc);
    const countBefore = probes;
    repair();
    schedule([firstDoc.id]);
    await flush();
    assert.equal(probes, countBefore, 'an intervening normal edit must drop repair authorization');
    assert.equal(writes, previousWrites);
    repair();
    context.__tmSchedulePersistTaskSnapshot({ changedDocIds: [firstDoc.id], repairBase, sessionHit: true, mergeLocalPatchesBeforeSave: false });
    await flush();
    const deferredBase = { ...sharedBase, sharedRecheckDocIds: [firstDoc.id] };
    assert.deepEqual(disk.snapshots[differentScope], deferredBase, 'only a recheck marker may change in a conflicting scope');
    assert.deepEqual(disk.docs[sharedBase.docDataKeys[0]], sharedDoc);
    assert.equal(writes, previousWrites + 1);
    assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 0);
    const restored = context.__tmMaterializeTaskSnapshotRecord(disk.snapshots[current.scopeKey], disk);
    assert.equal(restored.taskTree[0].docUpdated, liveStamp);
    assert.equal(restored.taskTree[0].name, 'verified');
    const selection = {};
    assert.ok(await context.__tmLoadTaskSnapshotForScope({ cachedOnly: true, kanbanSwitch: true,
        groupId: 'group-1', docIds, groupSelection: selection }));
    assert.equal(selection.needsFreshness, true, 'a deferred group needs live verification before reuse');
    firstDoc.name = 'shared conflict only';
    context.__tmSchedulePersistTaskSnapshot({ changedDocIds: [firstDoc.id], repairedDocIds: [firstDoc.id],
        repairBase: clone(disk.snapshots[current.scopeKey]), mergeLocalPatchesBeforeSave: false });
    await flush();
    assert.deepEqual(disk.snapshots[differentScope], deferredBase);
    assert.equal(disk.docs[disk.snapshots[current.scopeKey].docDataKeys[0]].name, firstDoc.name);
    const unrelated = context.__tmPatchTaskSnapshotDocuments(disk, [{ ...secondDoc, name: 'other edit' }], options);
    const later = context.__tmBuildTaskSnapshotStore(unrelated.store);
    assert.deepEqual(clone(later.snapshots[differentScope].sharedRecheckDocIds), [firstDoc.id]);
    const resolved = context.__tmPatchTaskSnapshotDocuments(later, [{ ...firstDoc, updated: diskStamp, docUpdated: diskStamp }], options);
    assert.equal(resolved.store.snapshots[differentScope].sharedRecheckDocIds, undefined, 'a new revision of the conflicting document clears the marker');
    delete disk.snapshots[differentScope];
    schedule([firstDoc.id]);
    await flush();
    assert.equal(probes, countBefore + 2);
    assert.equal(writes, previousWrites + 2, 'reconciled documents must not need repeated writes');
    console.log('incremental snapshot: 20 scopes, changed document packs=1, merged multi-document save=1');
}

async function exercisePersistence(legacy, packed) {
    let disk = clone(packed);
    let writes = 0;
    let failWrite = false;
    let failRead = false;
    let onRead = null;
    let revision = 0;
    let builds = 0;
    const buildStore = context.__tmBuildTaskSnapshotStore;
    context.__tmBuildTaskSnapshotStore = (...args) => { builds += 1; return buildStore(...args); };
    const timers = [];
    const idle = [];
    Object.assign(context, {
        SettingsStore: { data: { currentGroupId: legacy.groupId } },
        state: { taskTree: clone(legacy.taskTree), activeDocId: 'all', __tmLoadedDocIdsForTasks: legacy.docIds },
        __TM_TASK_INDEX_QUERY_LIMIT: 20000, TASK_SNAPSHOT_FILE_PATH: 'snapshot.json',
        __tmDerivedCacheWriteTails: new Map(), __tmTaskSnapshotSaveGeneration: 0,
        __tmTaskSnapshotSaveTimer: null, __tmTaskSnapshotSaveInFlight: false,
        __tmTaskSnapshotLastCheckpointAt: 0,
        __tmTaskSnapshotPendingDocSaves: new Map(),
        __tmTaskSnapshotStoreCache: null, __tmTaskSnapshotStoreLoadPromise: null, __tmTaskSnapshotStoreLoadedAt: 0,
        setTimeout: (callback) => { timers.push(callback); return timers.length; }, clearTimeout: () => {},
        __tmScheduleIdleTask: (callback) => idle.push(callback),
        __tmGetHighPriorityInteractionWaitMs: () => 0, __tmGetExternalTaskTxQuietWaitMs: () => 0,
        __tmCanPersistTaskSnapshotProjection: () => true,
        __tmTaskStore: { captureRead: () => ({ revision }), isReadCurrent: (token) => token.revision === revision },
        __tmBuildTaskSnapshotPayload: () => ({ ...clone(legacy), taskTree: clone(context.state.taskTree) }),
        __tmAttachTaskSnapshotViewState: (payload) => payload,
        __tmReadDerivedCacheFile: async () => {
            if (failRead) throw new Error('read failed');
            if (onRead) onRead();
            return clone(disk);
        },
        __tmWriteJsonFile: async (file, store) => {
            writes += 1;
            if (failWrite) return false;
            disk = clone(store);
            return true;
        },
        __tmPeekTaskSnapshotFileMeta: async () => null, __tmRememberTaskSnapshotFileMeta: () => {},
    });
    const persist = async () => {
        context.__tmTaskSnapshotLastCheckpointAt = 0;
        assert.equal(context.__tmSchedulePersistTaskSnapshot({ mergeLocalPatchesBeforeSave: false }), true);
        const deadline = Date.now() + 5000;
        do {
            while (timers.length) timers.shift()();
            while (idle.length) idle.shift()();
            while (context.__tmTaskSnapshotSaveInFlight) {
                assert.ok(Date.now() < deadline, 'snapshot persistence did not settle');
                await new Promise((resolve) => setImmediate(resolve));
            }
        } while (timers.length || idle.length);
    };
    await persist();
    assert.equal(writes, 0, 'an unchanged disk scope must also deduplicate after restart without a window-local signature cache');
    assert.equal(builds, 0, 'unchanged scope persistence must skip whole-store validation and packing');
    context.state.taskTree[0].tasks[0].taskDateColor = 'red';
    await persist();
    assert.equal(writes, 1);
    assert.equal(builds, 1, 'changed scope persistence must build the store only once');
    await persist();
    assert.equal(writes, 1, 'unchanged payload and unchanged disk record should skip a duplicate write');
    context.state.taskTree[0].tasks[0].taskDateColor = 'blue';
    await persist();
    assert.equal(writes, 2, 'changing only task date color must be persisted');
    delete disk.snapshots[legacy.scopeKey];
    await persist();
    assert.equal(writes, 3, 'deduplication must not suppress recreation of a missing disk scope');
    assert.ok(disk.snapshots[legacy.scopeKey]);
    disk.snapshots[legacy.scopeKey].viewState = { externalChange: true };
    await persist();
    assert.equal(writes, 4, 'changed disk records must prevent deduplication');
    const changedKey = disk.snapshots[legacy.scopeKey].docDataKeys[0];
    disk.docs[changedKey].tasks[0].taskDateColor = 'external';
    await persist();
    assert.equal(writes, 5, 'deduplication must compare actual pooled data, not just its key');

    const buildPayload = context.__tmBuildTaskSnapshotPayload;
    let savedGroups;
    context.__tmBuildTaskSnapshotPayload = opts => {
        savedGroups = opts.docTabOrderGroupIds;
        return buildPayload(opts);
    };
    context.__tmSchedulePersistTaskSnapshot({ docTabOrderGroupIds: ['all', 'work'] });
    timers.shift(); // The following edit replaces this delayed callback.
    await persist();
    assert.deepEqual(savedGroups, ['all', 'work'], 'a coalesced save must keep the live board order sources');
    context.__tmBuildTaskSnapshotPayload = buildPayload;

    const beforeRevisionChange = writes;
    context.state.taskTree[0].tasks[0].taskDateColor = 'stale';
    onRead = () => {
        revision += 1;
        context.state.taskTree[0].tasks[0].taskDateColor = 'blue';
    };
    await persist();
    onRead = null;
    assert.equal(writes, beforeRevisionChange, 'a projection captured before an intervening task change must not be persisted');

    const scopeBeforeRead = {
        groupId: context.SettingsStore.data.currentGroupId,
        openToken: Number(context.state.openToken) || 0,
        docIds: context.state.__tmLoadedDocIdsForTasks,
    };
    for (const [label, changeScope] of [
        ['group', () => { context.SettingsStore.data.currentGroupId = 'another-group'; }],
        ['documents', () => { context.state.__tmLoadedDocIdsForTasks = ['20260905000000-0000099']; }],
        ['switch token', () => { context.state.openToken = scopeBeforeRead.openToken + 1; }],
    ]) {
        const writesBeforeScopeChange = writes;
        context.state.taskTree[0].tasks[0].taskDateColor = `stale-${label}`;
        onRead = changeScope;
        await persist();
        onRead = null;
        context.SettingsStore.data.currentGroupId = scopeBeforeRead.groupId;
        context.state.openToken = scopeBeforeRead.openToken;
        context.state.__tmLoadedDocIdsForTasks = scopeBeforeRead.docIds;
        context.state.taskTree[0].tasks[0].taskDateColor = 'blue';
        assert.equal(writes, writesBeforeScopeChange,
            `changing ${label} during the disk read must reject the save even when task revisions stay unchanged`);
    }

    const cached = context.__tmTaskSnapshotStoreCache;
    const cachedBefore = clone(cached);
    const diskBefore = clone(disk);
    context.state.taskTree[0].tasks[0].content = 'new content';
    failWrite = true;
    await persist();
    assert.equal(context.__tmTaskSnapshotStoreCache, cached);
    assert.deepEqual(clone(cached), cachedBefore, 'failed snapshot writes must preserve the existing cache including pooled docs');
    assert.deepEqual(disk, diskBefore);
    failWrite = false;
    failRead = true;
    const beforeReadFailure = writes;
    await persist();
    assert.equal(writes, beforeReadFailure);
    assert.equal(await context.__tmLoadTaskSnapshotStore({ force: true }), cached);
    assert.deepEqual(clone(cached), cachedBefore);
    failRead = false;
    context.__TM_TASK_SNAPSHOT_MAX_SINGLE_BYTES = 100;
    await persist();
    assert.equal(writes, beforeReadFailure, 'an oversized replacement must not remove the last usable disk snapshot');
    assert.deepEqual(disk, diskBefore);
    context.__TM_TASK_SNAPSHOT_MAX_SINGLE_BYTES = 20 * 1024 * 1024;

    disk.docs.unused = { id: legacy.docIds[0], tasks: [], padding: 'x'.repeat(4096) };
    await context.__tmLoadTaskSnapshotStore({ force: true });
    assert.equal(idle.length, 1);
    disk.snapshots[legacy.scopeKey].viewState = { externalChangeWithoutTimestamp: true };
    await idle.shift()();
    assert.equal(disk.snapshots[legacy.scopeKey].viewState.externalChangeWithoutTimestamp, true,
        'delayed snapshot compaction must preserve changes even when updatedAt is unchanged');
    assert.equal(disk.docs.unused, undefined);
    context.__tmTaskSnapshotStoreCache = null;
    onRead = () => { context.__tmTaskSnapshotSaveGeneration += 1; };
    await context.__tmLoadTaskSnapshotStore({ force: true });
    onRead = null;
    assert.equal(context.__tmTaskSnapshotStoreCache, null, 'superseded loads must not publish old cache state');
    assert.equal(context.__tmTaskSnapshotStoreLoadPromise, null, 'superseded loads must release their in-flight promise');
    context.__tmBuildTaskSnapshotStore = buildStore;

    failRead = true;
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ docIds: legacy.docIds, groupId: legacy.groupId }), null);
    const invalid = { ...disk.snapshots[legacy.scopeKey], version: 0 };
    context.__tmReadDerivedCacheFile = async () => ({ ...disk, snapshots: { [legacy.scopeKey]: invalid } });
    assert.equal(await context.__tmLoadTaskSnapshotForScope({ docIds: legacy.docIds, groupId: legacy.groupId }), null);
}

async function exerciseDetachedSnapshotHandoff(legacy) {
    const timers = [];
    const idle = [];
    let writes = 0;
    let payloadClock = Date.now() + 100000;
    let disk = context.__tmBuildTaskSnapshotStore(clone(legacy));
    const makeDoc = (id, color) => ({ id, name: color, docUpdated: '20261222100000', tasks: [{
        id: id.replace(/-[a-z]+$/, '-t000001'), root_id: id, content: color, taskDateColor: color, children: [],
    }] });
    const docA = makeDoc('20261222010000-aaaaaaa', 'alpha');
    const docB = makeDoc('20261222010000-bbbbbbb', 'beta');
    const docC = makeDoc('20261222010000-ccccccc', 'gamma');
    const buildPayload = opts => {
        const stamp = ++payloadClock;
        const ids = (opts.docIds || context.state.__tmLoadedDocIdsForTasks || []).slice();
        const groupId = opts.groupId || context.SettingsStore.data.currentGroupId || 'all';
        return {
            version: context.__TM_TASK_SNAPSHOT_VERSION, createdAt: stamp, updatedAt: stamp, fieldReadKey: 'fields',
            groupId, activeDocId: opts.activeDocId || 'all', preserve: groupId !== 'all', docIds: ids,
            scopeKey: context.__tmBuildTaskSnapshotScopeKey(ids, groupId), queryLimit: opts.queryLimit || 20000,
            taskTree: clone(context.state.taskTree), otherBlocks: [],
        };
    };
    const setScope = (group, ids, tree) => {
        context.SettingsStore = { data: { currentGroupId: group } };
        context.state = { taskTree: clone(tree), activeDocId: 'all', __tmLoadedDocIdsForTasks: ids.slice(),
            __tmDocumentLoadGeneration: 1, openToken: 1 };
    };
    Object.assign(context, {
        SettingsStore: { data: { currentGroupId: 'group-a' } },
        state: { taskTree: clone([docA]), activeDocId: 'all', __tmLoadedDocIdsForTasks: [docA.id],
            __tmDocumentLoadGeneration: 1, openToken: 1 },
        TASK_SNAPSHOT_FILE_PATH: 'snapshot.json', __tmDerivedCacheWriteTails: new Map(),
        __tmTaskSnapshotSaveGeneration: 0, __tmTaskSnapshotSaveTimer: null, __tmTaskSnapshotSaveInFlight: false,
        __tmTaskSnapshotLastCheckpointAt: 0,
        __tmTaskSnapshotPendingDocSaves: new Map(), __tmTaskSnapshotStoreCache: disk,
        __tmTaskSnapshotStoreLoadPromise: null, __tmTaskSnapshotStoreLoadedAt: 0,
        setTimeout: callback => { timers.push(callback); return timers.length; }, clearTimeout: () => {},
        __tmScheduleIdleTask: callback => { idle.push(callback); },
        __tmGetHighPriorityInteractionWaitMs: () => 0, __tmGetExternalTaskTxQuietWaitMs: () => 0,
        __tmCanPersistTaskSnapshotProjection: () => true,
        __tmTaskStore: { captureRead: () => ({}), isReadCurrent: () => true },
        __tmBuildTaskSnapshotPayload: buildPayload,
        __tmReadDerivedCacheFile: async () => clone(disk),
        __tmWriteJsonFile: async (_path, store) => { writes += 1; disk = clone(store); return true; },
    });
    const flush = async () => {
        const deadline = Date.now() + 5000;
        do {
            while (timers.length) timers.shift()();
            while (idle.length) await idle.shift()();
            while (context.__tmTaskSnapshotSaveInFlight) {
                assert.ok(Date.now() < deadline, 'detached snapshot persistence did not settle');
                await new Promise(resolve => setImmediate(resolve));
            }
        } while (timers.length || idle.length);
    };

    // Capture a complete scope while mounted, then navigate before its delayed
    // disk write. The next scope's request must not cancel the first.
    context.__tmSchedulePersistTaskSnapshot({ docIds: [docA.id], groupId: 'group-a', activeDocId: 'all',
        queryLimit: 20000, captureDelayMs: 200, delayMs: 12000, mergeLocalPatchesBeforeSave: false });
    assert.equal(timers.length, 2, 'a full checkpoint has one delayed save and one detached capture');
    timers.pop()();
    assert.equal(idle.length, 1);
    idle.shift()();
    const pendingA = Array.from(context.__tmTaskSnapshotPendingDocSaves.values())[0];
    assert.equal(pendingA.capturedPayload.taskTree[0].tasks[0].taskDateColor, 'alpha');

    setScope('group-b', [docB.id], [docB]);
    context.__tmSchedulePersistTaskSnapshot({ docIds: [docB.id], groupId: 'group-b', activeDocId: 'all',
        queryLimit: 20000, captureDelayMs: 200, delayMs: 12000, mergeLocalPatchesBeforeSave: false });
    assert.equal(context.__tmTaskSnapshotPendingDocSaves.size, 2, 'different scopes keep independent checkpoints');
    await flush();
    const keyA = context.__tmBuildTaskSnapshotScopeKey([docA.id], 'group-a');
    const keyB = context.__tmBuildTaskSnapshotScopeKey([docB.id], 'group-b');
    assert.ok(disk.snapshots[keyA] && disk.snapshots[keyB], 'leaving the first scope does not discard its complete snapshot');

    // A newer same-scope record from another writer is never rolled back by
    // an older detached capture.
    setScope('group-c', [docC.id], [docC]);
    context.__tmSchedulePersistTaskSnapshot({ docIds: [docC.id], groupId: 'group-c', activeDocId: 'all',
        queryLimit: 20000, captureDelayMs: 200, delayMs: 12000, mergeLocalPatchesBeforeSave: false });
    timers.pop()();
    idle.shift()();
    const keyC = context.__tmBuildTaskSnapshotScopeKey([docC.id], 'group-c');
    const newerAt = payloadClock + 5000;
    const newerDoc = makeDoc(docC.id, 'newer-on-disk');
    const newer = buildPayload({ docIds: [docC.id], groupId: 'group-c', activeDocId: 'all', queryLimit: 20000 });
    newer.createdAt = newerAt;
    newer.updatedAt = newerAt;
    newer.taskTree = [newerDoc];
    disk = context.__tmBuildTaskSnapshotStore({ ...disk, snapshots: { ...disk.snapshots, [keyC]: newer } });
    setScope('group-b', [docB.id], [docB]);
    context.__tmTaskSnapshotLastCheckpointAt = 0;
    const writesBeforeNewer = writes;
    await flush();
    assert.equal(writes, writesBeforeNewer, 'an older detached payload must not overwrite a newer record');
    assert.equal(context.__tmMaterializeTaskSnapshotRecord(disk.snapshots[keyC], disk).taskTree[0].name, 'newer-on-disk');
}

async function exerciseLoadCost(legacy) {
    const heavy = clone(legacy);
    heavy.taskTree[0].tasks = Array.from({ length: 500 }, (_, index) => ({
        id: `20260905000000-${String(index + 100).padStart(7, '0')}`, content: '测试任务'.repeat(20), children: [],
    }));
    const disk = context.__tmBuildTaskSnapshotStore(heavy);
    for (let index = 1; index < 20; index += 1) {
        const groupId = `group-${index}`;
        const scopeKey = context.__tmBuildTaskSnapshotScopeKey(heavy.docIds, groupId);
        disk.snapshots[scopeKey] = { ...disk.snapshots[heavy.scopeKey], groupId, scopeKey };
    }
    let wholeStoreMeasurements = 0;
    let docMeasurements = 0;
    const estimate = context.__tmEstimateJsonByteSize;
    context.__tmEstimateJsonByteSize = (value) => {
        if (value?.snapshots && Object.keys(value.snapshots).length) wholeStoreMeasurements += 1;
        if (value?.id === heavy.docIds[0] && Array.isArray(value.tasks)) docMeasurements += 1;
        return estimate(value);
    };
    const pooled = context.__tmBuildTaskSnapshotStore(disk);
    assert.equal(docMeasurements, 1, 'full packing must measure a shared document once');
    docMeasurements = 0;
    const bytes = new TextEncoder().encode(JSON.stringify(pooled));
    Object.assign(context, { TextDecoder, setTimeout, clearTimeout, TASK_INDEX_FILE_PATH: 'index.json',
        DOC_SCOPE_CACHE_FILE_PATH: 'scope.json', __TM_TASK_INDEX_MAX_BYTES: 1024, __TM_DOC_SCOPE_CACHE_MAX_BYTES: 1024,
        fetch: async () => ({ ok: true, status: 200, arrayBuffer: async () => bytes.buffer }) });
    vm.runInContext(extract('__tmReadJsonFile') + '\n' + extract('__tmReadDerivedCacheFile'), context);
    const restored = await context.__tmLoadTaskSnapshotStore({ force: true });
    assert.deepEqual(clone(restored), clone(pooled));
    assert.equal(restored.order.length, 20);
    assert.equal(wholeStoreMeasurements, 0, 'loading must not stringify the full store just to decide whether to compact');
    assert.equal(docMeasurements, 0, 'a bounded pool read must not re-encode shared tasks');
    context.__tmEstimateJsonByteSize = estimate;

    const read = (raw) => {
        const readMeta = { fileBytes: Buffer.byteLength(JSON.stringify(raw)) };
        const store = context.__tmBuildTaskSnapshotStore(raw, readMeta);
        assert.deepEqual(clone(store), clone(context.__tmBuildTaskSnapshotStore(raw)));
        return store;
    };
    const bad = clone(pooled);
    bad.snapshots[heavy.scopeKey].docDataKeys = ['missing'];
    assert.equal(read(bad).order.length, 19);
    bad.snapshots[heavy.scopeKey] = { ...heavy };
    assert.equal(read(bad).order.length, 20, 'legacy inline records still migrate');
    bad.snapshots[heavy.scopeKey] = { ...pooled.snapshots[heavy.scopeKey], createdAt: 1 };
    assert.equal(read(bad).order.length, 19, 'expired records still drop');
    const extra = clone(pooled);
    extra.docs.unused = { ...heavy.taskTree[0], tasks: [] };
    assert.equal(read(extra).docs.unused, undefined);
    for (const key of ['__TM_TASK_SNAPSHOT_MAX_SINGLE_BYTES', '__TM_TASK_SNAPSHOT_MAX_BYTES']) {
        const limit = context[key];
        context[key] = 1024;
        assert.equal(read(pooled).order.length, 0, key);
        context[key] = limit;
    }
    console.log('snapshot load cost: 20 scopes / 500 tasks, whole-store measurements=0, shared-doc measurements=0');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
