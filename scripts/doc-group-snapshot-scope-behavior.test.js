'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const main = path.join(__dirname, '../src/task-horizon/main');
const dialog = fs.readFileSync(path.join(main, '30-dialogs-and-ui-foundation.js'), 'utf8');
const store = fs.readFileSync(path.join(main, '10-stores-rules-and-cache.js'), 'utf8');
const extract = (name) => {
    const start = store.indexOf(`    function ${name}(`);
    const end = store.indexOf('\n    }', start);
    assert.ok(start >= 0 && end > start, `missing ${name}`);
    return store.slice(start, end + 6);
};
const start = dialog.indexOf('    window.tmSwitchDocGroup =');
const end = dialog.indexOf('\n    };', start);
assert.ok(start >= 0 && end > start, 'missing group switch handler');
const switchSource = dialog.slice(start, end + 7);
const snapshotStart = dialog.indexOf('    async function __tmLoadValidatedDocGroupSnapshot(');
const snapshotSource = dialog.slice(snapshotStart, dialog.indexOf('\n    }', snapshotStart) + 6);
assert.ok(snapshotStart >= 0, 'missing shared snapshot scope loader');
const docA = '20260901000000-aaaaaaa';
const docB = '20260901000000-bbbbbbb';
const sharedDoc = '20260901000000-ccccccc';
const noop = () => {};
const makeSnapshot = (docIds, treeIds = docIds) => ({
    version: 4, groupId: 'group-b', createdAt: Date.now(),
    scopeKey: `group-b|${docIds.slice().sort().join(',')}`,
    docIds,
    taskTree: treeIds.map(id => ({id, tasks: []})),
});

function createRuntime(snapshot, expectedDocIds = [docB], resolveScope) {
    const events = [];
    const restores = [];
    const loads = [];
    const state = {openToken: 1, activeDocId: 'all', viewMode: 'kanban', filteredTasks: [], taskTree: [{id: docA}], __tmLoadedDocIdsForTasks: [docA]};
    const context = vm.createContext({
        window: {}, console, state, Set, Map, Date,
        SettingsStore: {data: {currentGroupId: 'group-a'}, save: async () => {}},
        __TM_TASK_SNAPSHOT_VERSION: 4,
        __TM_TASK_SNAPSHOT_MAX_AGE_MS: 3 * 86400000,
        __tmIsLikelyBlockId: value => /^\d{14}-[a-z0-9]{7}$/.test(value),
        __tmGetDocTabKeepIds: () => ({ persistent: new Set() }),
        __tmApplyCompletedVisibilityToRuntime: noop,
        __tmIsRuntimeMobileClient: () => false,
        __tmHideMobileMenu: noop,
        __tmMarkContextInteractionQuiet: noop,
        __tmApplyCurrentContextViewProfile: async () => {},
        resolveDocIdsFromGroups: async options => {
            assert.equal(options.groupId, 'group-b');
            assert.equal(options.skipPersistedScope, true);
            return resolveScope ? resolveScope() : expectedDocIds;
        },
        __tmTaskSnapshotService: {
            loadLatestForGroup: async () => snapshot,
            restore: (value, options) => {
                if (!value) return null;
                restores.push({value, options});
                state.taskTree = value.taskTree;
                state.__tmLoadedDocIdsForTasks = value.docIds;
                return {docCount: value.taskTree.length};
            },
            restoreViewState: () => null,
        },
        loadSelectedDocuments: async options => {
            loads.push(options);
            state.taskTree = expectedDocIds.map(id => ({id, tasks: []}));
            state.__tmLoadedDocIdsForTasks = expectedDocIds;
            return true;
        },
        recalcStats: noop, __tmRecomputeTaskProjection: noop, __tmSetInlineLoading: noop,
        __tmRenderPreservingCalendarSideDock: noop,
        __tmScheduleTaskIndexPrewarmForDocIds: noop, __tmScheduleTaskIndexPrewarm: noop,
        __tmScheduleDocGroupSwitchVerifyAfterFirstPaint: noop, __tmSchedulePersistTaskSnapshot: noop,
        setTimeout: () => 1, clearTimeout: noop,
        hint: message => events.push({stage: 'hint', message}),
    });
    vm.runInContext([
        '__tmNormalizeTaskSnapshotDocIds', '__tmBuildTaskSnapshotScopeKey',
        '__tmIsPreservedTaskSnapshot', '__tmIsUsableTaskSnapshot', '__tmValidateTaskSnapshotForScope',
    ].map(extract).join('\n') + '\n' + snapshotSource + '\n' + switchSource, context);
    return {context, state, events, restores, loads};
}

async function mainTest() {
    const traced = createRuntime(makeSnapshot([docB]));
    let rendered = 0, verifyOptions = null;
    traced.state.modal = { isConnected: true, querySelector: selector => selector === '.tm-kanban-card' };
    traced.context.__tmRenderPreservingCalendarSideDock = () => { rendered++; };
    traced.context.__tmScheduleDocGroupSwitchVerifyAfterFirstPaint = options => { verifyOptions = options; };
    await traced.context.window.tmSwitchDocGroup('group-a');
    assert.equal(traced.restores.length + traced.loads.length + rendered, 0, 'selecting the current group is not a switch');
    await traced.context.window.tmSwitchDocGroup('group-b');
    assert.equal(traced.restores.length, 1);
    assert.equal(traced.loads.length, 0);
    assert.equal(rendered, 1);
    assert.equal(traced.state.openToken, 2);
    assert.deepEqual(Array.from(traced.state.__tmLoadedDocIdsForTasks), [docB]);
    assert.equal(verifyOptions.source, 'switch-doc-group:snapshot-verify');
    assert.equal(traced.events.length, 0);

    for (const [label, snapshot, expectedDocIds] of [
        ['same-sized scope from another group', makeSnapshot([docA]), [docB]],
        ['tree outside its declared scope', makeSnapshot([docB], [docA]), [docB]],
        ['now-empty group', makeSnapshot([docA]), []],
    ]) {
        const runtime = createRuntime(snapshot, expectedDocIds);
        await runtime.context.window.tmSwitchDocGroup('group-b');
        assert.equal(runtime.restores.length, 0, `${label}: stale tasks must never reach restore`);
        assert.equal(runtime.loads.length, 1, `${label}: reload the target group`);
        assert.equal(runtime.events.length, 0, `${label}: switching must not report an error`);
        assert.deepEqual(runtime.state.__tmLoadedDocIdsForTasks, expectedDocIds);
    }
    const valid = createRuntime(makeSnapshot([docB, sharedDoc], [sharedDoc]), [sharedDoc, docB]);
    await valid.context.window.tmSwitchDocGroup('group-b');
    assert.equal(valid.loads.length, 0, 'a valid snapshot retains the fast path, including shared documents');
    assert.equal(valid.restores.length, 1);
    assert.deepEqual(Array.from(valid.restores[0].options.docIds), [docB, sharedDoc]);
    assert.equal(valid.events.length, 0);

    const missing = createRuntime(makeSnapshot([docB, sharedDoc], [sharedDoc]), [sharedDoc, docB]);
    missing.context.__tmGetDocTabKeepIds = () => ({ persistent: new Set([docB]) });
    await missing.context.window.tmSwitchDocGroup('group-b');
    assert.equal(missing.restores.length, 0, 'a snapshot missing a newly requested empty tab is not a valid fast path');
    assert.equal(missing.loads.length, 1);
    assert.ok(missing.state.taskTree.some(doc => doc.id === docB));

    for (const status of ['unchanged', 'changed', 'unknown']) {
        const runtime = createRuntime(makeSnapshot([docA]));
        let probes = 0;
        runtime.context.__tmTaskSnapshotService.load = async options => {
            assert.equal(options.groupId, 'group-b');
            assert.deepEqual(Array.from(options.docIds), [docB]);
            options.groupSelection.needsFreshness = true;
            return makeSnapshot([docB]);
        };
        runtime.context.__tmProbeCurrentGroupTaskFreshness = async scope => {
            probes++;
            assert.equal(scope.taskTree[0].id, docB);
            assert.equal(runtime.state.taskTree[0].id, docA, 'the candidate must not be committed for verification');
            return { status, docFreshnessMap: new Map([[docB, { taskCount: 0 }]]) };
        };
        await runtime.context.window.tmSwitchDocGroup('group-b');
        assert.equal(probes, 1);
        assert.equal(runtime.restores.length, Number(status === 'unchanged'));
        assert.equal(runtime.loads.length, Number(status !== 'unchanged'));
        if (status === 'unchanged') assert.equal(runtime.restores[0].options.taskCountMap.get(docB), 0);
    }

    for (const scenario of ['deleted-document', 'pending-move', 'pending-write', 'failed-read', 'stale-read', 'failed-recheck', 'superseded', 'too-many-docs', 'checklist-repair']) {
        const docIds = scenario === 'too-many-docs'
            ? Array.from({ length: 13 }, (_, i) => '20260901000000-' + String(i).padStart(7, '0')) : [docB];
        const candidate = makeSnapshot(docIds);
        const runtime = createRuntime(candidate, docIds);
        if (scenario === 'checklist-repair') runtime.state.viewMode = 'checklist';
        let revision = 1, probes = 0, repairs = 0;
        runtime.context.__tmTaskSnapshotService.load = async options => {
            assert.equal(options.kanbanSwitch, scenario !== 'checklist-repair');
            assert.equal(options.allowIncrementalDocRepair, scenario === 'checklist-repair');
            options.groupSelection.needsFreshness = true;
            return candidate;
        };
        runtime.context.__tmTaskMutations = { hasPending: () => scenario === 'pending-write' };
        runtime.context.__tmTaskStore = {
            captureRead: () => revision, isReadCurrent: read => read === revision,
            listPendingStructural: () => scenario === 'pending-move' ? [{ previousDocId: docB }] : [],
        };
        runtime.context.__tmProbeCurrentGroupTaskFreshness = async () => {
            probes++;
            const docFreshnessMap = new Map(docIds.map(id => [id, { exists: scenario !== 'deleted-document', taskCount: 1 }]));
            if (probes > 1) return { status: scenario === 'checklist-repair' ? 'unchanged' : 'unknown', docFreshnessMap };
            return { status: 'changed', changedDocIds: docIds, docFreshnessMap };
        };
        runtime.context.__tmRefreshAffectedDocsIncrementally = async options => {
            assert.equal(options.snapshotTree, candidate.taskTree);
            assert.equal(options.commitView, false);
            assert.equal(options.persistCaches, false);
            repairs++;
            if (scenario === 'failed-read') throw new Error('read failed');
            if (scenario === 'stale-read') revision++;
            if (scenario === 'superseded') runtime.state.openToken++;
            return { taskTree: candidate.taskTree };
        };
        await runtime.context.window.tmSwitchDocGroup('group-b');
        assert.equal(repairs, Number(['failed-read', 'stale-read', 'failed-recheck', 'superseded', 'checklist-repair'].includes(scenario)), scenario);
        assert.equal(runtime.restores.length, Number(scenario === 'checklist-repair'), scenario);
        if (scenario === 'checklist-repair') assert.equal(runtime.restores[0].value.taskTree, candidate.taskTree);
        assert.equal(runtime.loads.length, Number(!['superseded', 'checklist-repair'].includes(scenario)), scenario);
        if (runtime.loads.length) assert.equal(runtime.loads[0].forceFreshTasks, true, scenario);
    }
    // Give freshness validation a full budget after the snapshot lookup.
    // The checklist case reproduces the observed 139 ms read plus 87 ms probe.
    for (const scenario of ['slow-success', 'slow-checklist', 'freshness', 'recheck', 'read']) {
        const candidate = makeSnapshot([docB]);
        const runtime = createRuntime(candidate);
        if (scenario === 'slow-checklist') runtime.state.viewMode = 'checklist';
        const timers = new Map();
        let clock = 0, probes = 0;
        const advance = ms => {
            clock += ms;
            for (const [fn, at] of timers) if (at <= clock) { timers.delete(fn); fn(); }
        };
        Object.assign(runtime.context, {
            performance: { now: () => clock },
            setTimeout: (fn, ms) => { timers.set(fn, clock + ms); return fn; },
            clearTimeout: fn => timers.delete(fn),
            __tmProbeCurrentGroupTaskFreshness: async () => {
                const changed = scenario === 'recheck' && probes === 0;
                probes++;
                const probeMs = scenario === 'slow-success' ? 220 : scenario === 'slow-checklist' ? 87 : 410;
                advance(changed ? 30 : probeMs);
                return { status: changed ? 'changed' : 'unchanged', changedDocIds: changed ? [docB] : [],
                    docFreshnessMap: new Map([[docB, { exists: true, taskCount: 0 }]]) };
            },
            __tmRefreshAffectedDocsIncrementally: async () => { advance(500); return candidate; },
        });
        runtime.context.__tmTaskSnapshotService.load = async options => {
            options.groupSelection.needsFreshness = true;
            advance(scenario === 'read' ? 230 : scenario === 'slow-checklist' ? 139 : 53);
            return candidate;
        };
        await runtime.context.window.tmSwitchDocGroup('group-b');
        const slowSuccess = scenario === 'slow-success' || scenario === 'slow-checklist';
        assert.equal(probes, scenario === 'read' ? 0 : scenario === 'recheck' ? 2 : 1, scenario);
        assert.equal(runtime.restores.length, Number(slowSuccess));
        assert.equal(runtime.loads.length, Number(!slowSuccess));
        if (scenario === 'freshness' || scenario === 'recheck') assert.equal(runtime.loads[0].forceFreshTasks, true);
        assert.equal(runtime.events.length, 0, `${scenario}: timeout fallback should not surface an error`);
        assert.equal(timers.size, 0);
    }
    const writeDuringRead = createRuntime(makeSnapshot([docB]));
    let revision = 1;
    writeDuringRead.context.__tmTaskStore = { captureRead: () => revision, isReadCurrent: read => read === revision };
    writeDuringRead.context.__tmTaskSnapshotService.load = async () => { revision++; return makeSnapshot([docB]); };
    await writeDuringRead.context.window.tmSwitchDocGroup('group-b');
    assert.equal(writeDuringRead.restores.length, 0, 'a task write during the snapshot read invalidates the candidate');
    assert.equal(writeDuringRead.loads.length, 1);
    assert.equal(writeDuringRead.loads[0].forceFreshTasks, true, 'do not fall through into another stale cache');

    const board = createRuntime(makeSnapshot([docB]));
    board.state.viewMode = 'comboBoard';
    await board.context.window.tmSwitchDocGroup('group-b');
    assert.equal(board.restores.length, 0, 'a group scope is not a combination-board scope');
    assert.equal(board.loads.length, 1);

    const failedScope = createRuntime(makeSnapshot([docB]), [docB], () => {throw new Error('scope unavailable');});
    await failedScope.context.window.tmSwitchDocGroup('group-b');
    assert.equal(failedScope.restores.length, 0);
    assert.equal(failedScope.loads.length, 1, 'an unverified scope must fall back to normal loading');

    let releaseScope;
    let markScopeStarted;
    const scopeStarted = new Promise(resolve => {markScopeStarted = resolve;});
    const pendingScope = new Promise(resolve => {releaseScope = resolve;});
    const stale = createRuntime(makeSnapshot([docB]), [docB], () => {markScopeStarted(); return pendingScope;});
    const switching = stale.context.window.tmSwitchDocGroup('group-b');
    await scopeStarted;
    stale.context.SettingsStore.data.currentGroupId = 'group-c';
    stale.state.openToken += 1;
    releaseScope([docB]);
    await switching;
    assert.equal(stale.restores.length, 0, 'a superseded scope query must not restore an old group');
    assert.equal(stale.loads.length, 0, 'a superseded switch must not start a fallback load');
    assert.equal(stale.context.SettingsStore.data.currentGroupId, 'group-c');
    console.log('doc group snapshot scope behavioral tests passed');
}

mainTest().catch(error => {console.error(error); process.exitCode = 1;});
