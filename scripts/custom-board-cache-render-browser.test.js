'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
runtime = runtime.slice(0, startup) + `
    window.comboTest = { state, SettingsStore, render, setMount: __tmSetMount, project: __tmBuildCustomBoardProjection,
        async loadBoardShell(docIds, forceShellRender = false) {
            const project = __tmBuildCustomBoardProjection;
            let columnsBuilt = 0, restores = 0;
            const load = this.load;
            __tmBuildCustomBoardProjection = (...args) => {
                const columns = project(...args);
                if (!state.__tmCustomBoardLoading || args[0]?.allowWhileLoading) columnsBuilt += columns.length;
                return columns;
            };
            __tmEnsureFilterRulesLoaded = async () => [];
            __tmResolveCustomBoardSetDocumentScopes = async () => ({ docIds, boardDocIds: state.__tmCustomBoardSourceDocIdsByBoard, boardSequenceScopes: {} });
            __tmRestoreGroupSessionTaskState = () => { restores++; return { docCount: docIds.length }; };
            API.getTaskCountsByDocuments = async () => ({ map: new Map() });
            state.__tmCustomBoardLoading = true;
            state.customBoardProjection = __tmBuildCustomBoardProjectionShell();
            state.filteredTasks = [];
            render();
            const shell = state.modal;
            const wasLoading = !!shell.querySelector('.tm-body--custom-board-loading');
            const opts = { source: 'custom-board-change', preferFastFirstPaint: true, showInlineLoading: false, forceShellRender };
            let release, started;
            const pending = new Promise(resolve => { release = resolve; });
            const reading = new Promise(resolve => { started = resolve; });
            API.getTaskCountsByDocuments = async () => { started(); return pending; };
            const superseded = load(opts);
            await Promise.race([reading, superseded.then(() => { throw Error('first load never requested counts'); })]);
            API.getTaskCountsByDocuments = async () => ({ map: new Map() });
            const latest = load(opts);
            release({ map: new Map() });
            await Promise.all([superseded, latest]);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            __tmBuildCustomBoardProjection = project;
            return { wasLoading, shellPreserved: shell === state.modal, restores,
                columnsBuilt,
                cards: state.modal.querySelectorAll('.tm-kanban-card').length, loading: !!state.modal.querySelector('.tm-body--custom-board-loading'),
                };
        },
        realIncremental: __tmRefreshAffectedDocsIncrementally,
        async testScopeCommit() {
            const ids = Array.from({ length: 189 }, (_, i) => '20261212000000-' + String(i).padStart(7, '0'));
            const oldIds = Array.from({ length: 61 }, (_, i) => '20261211000000-' + String(i).padStart(7, '0'));
            const reads = [], indices = [];
            const rows = ids.slice(0, 14).map((root_id, i) => ({
                id: '20261212110000-' + String(i).padStart(7, '0'), root_id, updated: '20261212110000',
                content: 'Fresh ' + i, markdown: '- [ ] Fresh ' + i, hash: 'new', children: [],
            }));
            state.viewMode = 'comboBoard';
            state.otherBlocks = [];
            state.__tmLoadedDocIdsForTasks = oldIds;
            state.taskTree = [{ id: oldIds[0], name: 'Old', tasks: [{ id: 'old', root_id: oldIds[0] }] }];
            __tmTaskStore.replaceFlat({ old: state.taskTree[0].tasks[0] }, { authoritative: true });
            state.allDocuments = ids.map(id => ({ id, name: id, updated: '20261212110000' }));
            __tmRefreshAffectedDocsIncrementally = this.realIncremental;
            __tmFlushSqlTransactionsSafe = async () => true;
            API.fetchTaskEnhanceBundle = async () => ({});
            API.getTasksByDocuments = async (batch, limit, opts) => {
                reads.push([batch.length, state.__tmLoadedDocIdsForTasks.length, state.taskTree.length, opts.forceFresh]);
                return { tasks: structuredClone(rows.filter(row => batch.includes(row.root_id))) };
            };
            __tmSchedulePersistTaskIndex = opts => indices.push(opts.docIds.length);
            // Use real snapshot validation, packing and hydration with an in-memory file.
            let file = null;
            __tmReadDerivedCacheFile = async () => structuredClone(file);
            __tmWriteJsonFile = async (name, data) => { if (name === TASK_SNAPSHOT_FILE_PATH) file = structuredClone(data); return true; };
            const groupId = SettingsStore.data.currentGroupId || 'all';
            const key = __tmBuildTaskSnapshotScopeKey(ids, groupId);
            __tmTaskSnapshotLastCheckpointAt = 0;
            __tmTaskSnapshotPendingDocSaves.set(key + '|' + (state.activeDocId || 'all'), {
                firstDirtyAt: Date.now() - 46000, changedDocIds: null,
            });
            const ok = await __tmRefreshCustomBoardDocuments({ docIds: ids, refreshDocIds: ids.slice(0, 14),
                reason: 'custom-board-cache-refresh', isCurrent: () => true });
            // A repeated license notification must not restore the previous 25-document session.
            window.dispatchEvent(new CustomEvent('tm:task-horizon-license-changed'));
            for (let i = 0; i < 100 && !file; i++) await new Promise(resolve => setTimeout(resolve, 50));
            const saved = file && __tmMaterializeTaskSnapshotRecord(file.snapshots[key], file);
            return { ok, reads, indices, savedScope: saved?.docIds.length,
                savedTree: saved?.taskTree.length, savedLast: saved?.taskTree.find(doc => doc.id === ids[13])?.tasks[0]?.content,
                scope: state.__tmLoadedDocIdsForTasks.length, tree: state.taskTree.length,
                flat: Object.keys(state.flatTasks).length, stale: !!state.flatTasks.old,
                current: __tmTaskStore.getProjected(rows[13].id)?.content };
        },
        load: loadSelectedDocuments,
        restore: __tmTryRestoreCachedCustomBoardProjection,
        changed: () => __tmGetChangedCachedCustomBoardDocIds(__tmCustomBoardProjectionCache.get('set-test')),
        tryRefresh: globalThis.__tmTryRefreshKanbanColumns,
        refreshFields: __tmRefreshTaskFieldsAcrossViews,
        async testRepeat(row, field) {
            const taskId = row.dataset.id || row.dataset.taskId;
            const enqueue = __tmEnqueueQueuedOp;
            let serial = 0, lastOp;
            __tmEnqueueQueuedOp = op => {
                lastOp = { ...op, id: 'repeat-test-' + state.viewMode + '-' + ++serial };
                return __tmApplyQueuedOpOptimistic(lastOp);
            };
            const host = document.getElementById('host');
            const opts = { source: 'task-repeat-dialog', allowMountedInactive: true, recordUndo: false };
            const today = __tmNormalizeDateOnly(new Date());
            const rule = { enabled: true, type: 'daily', trigger: 'checkin', anchorDate: today };
            const read = () => {
                const task = __tmTaskStore.getProjected(taskId);
                const date = row.querySelector('[data-tm-task-time-field="' + field + '"]');
                return { enabled: task.repeatRule?.enabled, alias: task.repeat_rule?.enabled,
                    icons: row.querySelectorAll('.tm-recurring-task-icon').length,
                    date: date?.style.display === 'none' || date?.classList.contains('tm-kanban-chip--date-empty') ? '' : date?.textContent || '',
                    hint: row.querySelector('.tm-task-checkbox')?.title || '', connected: row.isConnected };
            };
            try {
                host.style.display = 'none';
                await tmSetTaskRepeatRule(taskId, rule, opts);
                const on = read();
                await tmClearTaskRepeatRule(taskId, opts);
                const off = read();
                __tmRollbackQueuedOp(lastOp);
                await Promise.resolve();
                const rollback = read();
                await tmClearTaskRepeatRule(taskId, opts);
                await tmSetTaskRepeatRule(taskId, { ...rule, trigger: 'completion' }, { ...opts, datePatch: { completionTime: today } });
                const daily = read();
                await tmClearTaskRepeatRule(taskId, opts);
                return { on, off, rollback, daily, cleared: read() };
            } finally {
                __tmEnqueueQueuedOp = enqueue;
                host.style.display = '';
            }
        },
        async testQuickbar(taskId) {
            const pending = [];
            const enqueue = __tmEnqueueQueuedOp;
            const schedule = globalThis.__taskHorizonScheduleQuickbarRefresh;
            globalThis.__taskHorizonScheduleQuickbarRefresh = opts => { pending.push(opts.attrKey); return true; };
            let serial = 0, lastOp;
            __tmEnqueueQueuedOp = op => {
                lastOp = { ...op, id: 'quickbar-test-' + state.viewMode + '-' + ++serial };
                return __tmApplyQueuedOpOptimistic(lastOp);
            };
            try {
                const host = document.getElementById('host');
                const find = () => state.modal.querySelector('.tm-kanban-card[data-id="' + taskId + '"]');
                const card = find();
                const priority = () => !!card.querySelector('.tm-kanban-priority-chip .tm-priority-jira--high');
                const time = key => card.querySelector('[data-tm-task-time-field="' + key + '"]')?.textContent;
                const custom = id => card.querySelector('[data-tm-custom-field-cell="' + id + '"]')?.textContent;
                const status = () => card.querySelector('.tm-kanban-card-meta > .tm-status-tag')?.textContent;
                host.style.display = 'none';
                const before = card && [priority(), time('startDate'), time('date'), status()];
                const edit = async (attrKey, value) => {
                    const opts = { allowMountedInactive: true, source: 'quickbar-attr', background: true, wait: false,
                        skipInteractionGate: true, renderOptimistic: true, recordUndo: false, attrTargetId: taskId };
                    if (attrKey === 'custom-start-date' || attrKey === 'custom-completion-time') {
                        const patch = __tmBuildMetaPatchFromAttrUpdate(attrKey, value).patch;
                        await window.tmUpdateTaskDates(taskId, patch, opts);
                        // Background date edits can still be queued behind a previous date write.
                        // This case exercises an echo of an already projected value.
                        const settled = await __tmWaitForPendingTaskWrites(taskId);
                        if (!settled.ok) throw Error(settled.message || settled.code);
                        const task = globalThis.__tmTaskStore.getProjected(taskId);
                        if (Object.keys(patch).some(key => task[key] !== patch[key])) throw Error('Date not projected: ' + attrKey);
                    } else {
                        await __tmApplyTaskAttrUpdateWithUndo(taskId, attrKey, value, opts);
                    }
                    await Promise.resolve();
                    __tmNs.quickbarBridge.notifyAttrUpdated({ taskId, attrKey, value, source: 'quickbar' });
                };
                const team = __tmBuildCustomFieldAttrKey('team');
                if (['list', 'timeline', 'whiteboard'].includes(state.viewMode)) {
                    const cell = () => state.modal.querySelector('[data-tm-custom-field-cell="team"]').textContent;
                    await edit(team, 'Design');
                    const selected = cell();
                    await edit(team, '');
                    const cleared = cell();
                    __tmRollbackQueuedOp(lastOp);
                    await Promise.resolve();
                    const restored = cell();
                    // Even a matching echo must not suppress a reload outside the loaded scope.
                    const ids = state.__tmLoadedDocIdsForTasks;
                    try {
                        state.__tmLoadedDocIdsForTasks = [];
                        __tmNs.quickbarBridge.notifyAttrUpdated({ taskId, attrKey: team, value: 'Design', source: 'quickbar' });
                    } finally { state.__tmLoadedDocIdsForTasks = ids; }
                    return { pending, selected, cleared, restored };
                }
                if (state.viewMode === 'checklist') {
                    const row = () => __tmViewControllers.checklist.findItem(taskId);
                    const tag = () => row()?.querySelector('[data-tm-custom-field-cell="team"]')?.textContent || '';
                    const getStatus = () => row()?.querySelector('.tm-status-tag')?.textContent;
                    if (!row()) throw Error('test checklist item missing');
                    await edit(team, 'Design');
                    const selected = tag();
                    await edit('custom-status', 'in_progress');
                    const statusText = getStatus();
                    await edit(team, '');
                    const cleared = tag();
                    __tmRollbackQueuedOp(lastOp);
                    await Promise.resolve();
                    const restored = tag();
                    await edit('custom-status', 'done');
                    const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    await settle();
                    const filtered = !state.filteredTasks.some(task => task.id === taskId);
                    __tmRollbackQueuedOp(lastOp);
                    // The filtered task can return before its checklist row is mounted.
                    // Inspect the first mounted row immediately, without waiting for a field value.
                    for (let frame = 0; !row() && frame < 8; frame++) await new Promise(requestAnimationFrame);
                    return { pending, selected, cleared, restored, statusText, filtered,
                        expected: __tmFindStatusOptionById('in_progress').name, afterRollback: tag() };
                }
                const tags = __tmBuildCustomFieldAttrKey('tags');
                for (const [key, value] of [
                    ['custom-priority', 'high'], ['custom-start-date', '2031-04-18'],
                    ['custom-completion-time', '2031-04-23'], ['custom-remark', 'Quickbar note'],
                    ['custom-duration', '45'], [__tmGetTomatoEstimateAttrKey(), '3'], [__tmGetTomatoCountAttrKey(), '2'],
                    ['custom-status', 'in_progress'], [team, 'Design'], [tags, 'Red, Green'],
                ]) await edit(key, value);
                const task = globalThis.__tmTaskStore.getProjected(taskId);
                const after = [priority(), time('startDate'), time('date'), status()];
                const expected = [true, __tmFormatTaskDateFieldDisplayValue(task, 'startDate', true),
                    __tmFormatTaskCardDateValue(task, 'kanban'), __tmFindStatusOptionById('in_progress').name];
                const fields = { team: custom('team'), tags: custom('tags'), text: card.textContent,
                    duration: time('tomatoSummary'), estimate: time('tomatoEstimateCount'), actual: time('tomatoCount') };
                SettingsStore.data.tomatoActualCountBySpentEnabled = true;
                await edit(__tmGetTomatoSpentMinutesAttrKey(), String(4 * __tmGetDefaultTomatoTimeMinutes()));
                fields.fromSpent = time('tomatoCount');
                await edit(tags, '');
                await edit('custom-remark', '');
                const cleared = { team: custom('team'), tags: custom('tags'), text: card.textContent };
                await edit('custom-priority', 'medium');
                await edit('custom-priority', 'low');
                const low = !!card.querySelector('.tm-priority-jira--low');
                __tmRollbackQueuedOp(lastOp);
                await Promise.resolve();
                const rolledBack = !!card.querySelector('.tm-priority-jira--medium');
                const mounted = card.isConnected;
                const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                await settle();
                const afterProjection = !!find()?.querySelector('.tm-priority-jira--medium');
                await edit('custom-status', 'done');
                await settle();
                const filteredOut = !state.filteredTasks.some(t => t.id === taskId);
                const completed = globalThis.__tmTaskStore.getProjected(taskId);
                const offscreen = __tmViewControllers.kanban.patchTask('20261107000000-absent0', { priority: 'low' });
                const completion = { filteredOut, shown: !!find(), showCompleted: state.showCompletedTasks,
                    done: completed.done, status: completed.customStatus, marker: completed.taskMarker,
                    effectiveDone: __tmIsTaskCompletedForProjection(completed), visible: __tmIsPluginVisibleNow(),
                    filteredDone: state.filteredTasks.find(t => t.id === taskId)?.done, view: state.viewMode };
                __tmRollbackQueuedOp(lastOp);
                await settle();
                host.style.display = '';
                const restored = state.filteredTasks.some(t => t.id === taskId)
                    && !!find()?.querySelector('.tm-priority-jira--medium');
                __tmNs.quickbarBridge.notifyAttrUpdated({ taskId, attrKey: 'custom-priority', value: 'low', source: 'quickbar' });
                return { pending, before, after, expected, mounted, fields, cleared, offscreen,
                    low, rolledBack, afterProjection, completion, restored };
            } finally {
                document.getElementById('host').style.display = '';
                __tmEnqueueQueuedOp = enqueue;
                globalThis.__taskHorizonScheduleQuickbarRefresh = schedule;
            }
        },
        cardFields: () => __tmGetTaskCardFieldList('kanban'),
        returnScope: __tmRememberCustomBoardReturnScope, cancel: __tmCancelProgressiveViewRender,
        html: () => __tmBuildRenderSceneKanbanBodyHtml({ customBoardColumns: state.customBoardProjection }),
        checkOrderPatch(mode, scenario) {
            const saved = { viewMode: state.viewMode, filteredTasks: state.filteredTasks,
                customBoardProjection: state.customBoardProjection, groupByDocName: state.groupByDocName,
                currentRule: state.currentRule, filterRules: state.filterRules };
            const previousMode = __tmGetKanbanBoardMode();
            try {
                __tmSetKanbanBoardModeState('heading');
                state.viewMode = mode;
                state.groupByDocName = false;
                state.currentRule = scenario === 'doc-flow' ? null : 'sequence';
                state.filterRules = [{ id: 'sequence', sort: [{ field: 'priority', order: 'asc' }] }];
                const first = [window.tasks[0], window.tasks[25]], second = [window.tasks[2], window.tasks[27]];
                state.filteredTasks = [...first, ...second];
                state.customBoardProjection = saved.customBoardProjection.slice(0, 2).map((col, i) => ({ ...col, tasks: i ? second : first }));
                __tmStartBoardSnapshotPreview();
                render();
                const preview = __tmCaptureBoardRefreshView(state.modal);
                const body = state.modal.querySelector('.tm-kanban');
                const untouched = body.querySelector('[data-id="' + second[0].id + '"]');
                const firstId = () => body.querySelector('.tm-kanban-card')?.dataset.id;
                const original = firstId();
                if (mode === 'comboBoard') state.customBoardProjection[0].tasks = first.slice().reverse();
                else state.filteredTasks = scenario === 'interleave' ? [first[0], ...second, first[1]] : [first[1], first[0], ...second];
                const result = __tmConfirmBoardRefreshView(preview, state.modal);
                return { result, kept: body.isConnected && untouched?.isConnected, moved: firstId() !== original };
            } finally {
                __tmSetKanbanBoardModeState(previousMode);
                Object.assign(state, saved, { __tmBoardSnapshotPreview: null });
                render();
            }
        },
        checkSnapshotLanes(scenario) {
            const saved = { viewMode: state.viewMode, flatTasks: state.flatTasks, filteredTasks: state.filteredTasks,
                groupByDocName: state.groupByDocName, currentRule: state.currentRule, filterRules: state.filterRules };
            const previousMode = __tmGetKanbanBoardMode();
            const publish = tasks => {
                state.flatTasks = { ...saved.flatTasks, ...Object.fromEntries(tasks.map(task => [task.id, task])) };
                __tmTaskStore.acceptAuthoritative(tasks);
                state.filteredTasks = [tasks[0], tasks[1], window.tasks[2]];
            };
            try {
                __tmSetKanbanBoardModeState('heading');
                Object.assign(state, { viewMode: 'kanban', groupByDocName: false, filterRules: [], currentRule: null });
                const rows = [0, 25, 50].map((index, i) => ({ ...window.tasks[index], docSeq: i + 1 }));
                if (scenario === 'child') rows[2].parentTaskId = rows[0].id;
                publish(rows);
                __tmStartBoardSnapshotPreview();
                render();
                const preview = __tmCaptureBoardRefreshView(state.modal);
                if (scenario === 'tabs') {
                    const tabs = JSON.parse(preview.shell['doc-tabs']);
                    tabs[0][1] = 'Sensitive title';
                    tabs[0][5].hasUndone = !tabs[0][5].hasUndone;
                    tabs.pop();
                    tabs.push(['private-id', 'Secret document']);
                    preview.shell['doc-tabs'] = JSON.stringify(tabs.reverse());
                    const result = __tmConfirmBoardRefreshView(preview, state.modal);
                    return { result };
                }
                const board = state.modal.querySelector('.tm-kanban');
                const firstCard = () => board.querySelector('.tm-kanban-card');
                const progress = () => Number(board.querySelector('.tm-kanban-col-progress')?.dataset.progressDone);
                const card = firstCard(), done = progress();
                const next = rows.map(t => ({ ...t, docSeq: t.docSeq + 100 }));
                if (scenario === 'move') next[1].docSeq = 10;
                if (scenario === 'hidden') next[2].content = 'Filtered edit';
                if (scenario === 'progress' || scenario === 'child') Object.assign(next[2], { done: true, markdown: '- [x] Done' });
                publish(next);
                const result = __tmConfirmBoardRefreshView(preview, state.modal);
                return { result, kept: board.isConnected, sameCard: card === firstCard(),
                    moved: firstCard().dataset.id !== card.dataset.id, progress: progress() - done };
            } finally {
                __tmSetKanbanBoardModeState(previousMode);
                Object.assign(state, saved, { __tmBoardSnapshotPreview: null });
                __tmTaskStore.acceptAuthoritative(Object.values(saved.flatTasks), {
                    replaceDocuments: true, replaceStructure: true, docIds: window.docs });
                render();
            }
        },
        checkDeferredRemoval(mode) {
            const saved = { viewMode: state.viewMode, flatTasks: state.flatTasks, filteredTasks: state.filteredTasks,
                customBoardProjection: state.customBoardProjection, taskTree: state.taskTree };
            try {
                state.viewMode = mode;
                __tmStartBoardSnapshotPreview();
                render();
                const preview = __tmCaptureBoardRefreshView(state.modal);
                const hidden = { ...preview, flat: { ...saved.flatTasks, hidden: { id: 'hidden' } } };
                const invisible = __tmConfirmBoardRefreshView(hidden, state.modal);
                state.flatTasks = { ...saved.flatTasks, hidden: { id: 'hidden', content: 'Not visible' } };
                const ignored = __tmConfirmBoardRefreshView(hidden, state.modal);
                const card = state.modal.querySelector('.tm-kanban-card[data-id]');
                const header = '.tm-kanban-col-title .tm-badge--count';
                const counts = () => Array.from(state.modal.querySelectorAll(header), node => Number(node.textContent));
                const before = counts();
                const id = saved.filteredTasks.findLast(t => !state.modal.querySelector('.tm-kanban-card[data-id="' + t.id + '"]')).id;
                const keep = task => task.id !== id;
                const remove = group => ({ ...group, tasks: group.tasks.filter(keep) });
                state.flatTasks = { ...saved.flatTasks };
                delete state.flatTasks[id];
                state.filteredTasks = saved.filteredTasks.filter(keep);
                state.taskTree = saved.taskTree.map(remove);
                if (mode === 'comboBoard') state.customBoardProjection = saved.customBoardProjection.map(remove);
                const result = __tmConfirmBoardRefreshView(preview, state.modal);
                return { result, invisible, ignored, kept: card.isConnected,
                    decremented: counts().filter((n, i) => n === before[i] - 1).length };
            } finally {
                Object.assign(state, saved, { __tmBoardSnapshotPreview: null });
                render();
            }
        },
        checkFieldDiffs() {
            const original = state.flatTasks;
            const preview = __tmCaptureBoardRefreshView(state.modal);
            preview.flat = { ...original };
            state.flatTasks = { ...original };
            try {
                const scores = [[null, 3], [__tmComputePriorityScore(Object.values(original)[1]) + 1, null], ['5', 5], [6, 7]];
                const ids = Object.keys(original).slice(0, scores.length);
                ids.forEach((id, i) => {
                    preview.flat[id] = { ...original[id], priorityScore: scores[i][0] };
                    state.flatTasks[id] = { ...original[id], priorityScore: scores[i][1] };
                });
                Object.assign(preview.flat[ids[0]], { taskBackgroundColor: '', taskDateColor: '#123456', dateMode: 'manual', hash: 'secret-hash', customFieldValues: { privateA: 'sensitive', privateB: [] },
                    __tmLoadedCustomFieldIds: ['privateA', 'privateB'] });
                Object.assign(state.flatTasks[ids[0]], { taskBackgroundColor: 'blue', taskDateColor: '', dateMode: 'rollup', hash: 'secret-hash', customFieldValues: { privateA: 'updated', privateC: 0 },
                    __tmLoadedAllCustomFields: true });
                __tmTaskStore.acceptAuthoritative(ids.map(id => state.flatTasks[id]), { replaceDocuments: true, replaceStructure: true });
                state.customBoardProjection = state.customBoardProjection.map(column => ({
                    ...column, tasks: column.tasks.map(task => state.flatTasks[task.id] || task),
                }));
                const result = __tmConfirmBoardRefreshView(preview, state.modal);
                const card = state.modal.querySelector('[data-id="' + ids[0] + '"]');
                return { result, background: card?.getAttribute('data-tm-task-background') || '' };
            } finally {
                state.flatTasks = original;
                render();
            }
        },
        checkScopedPreviewOrder() {
            const previous = state.__tmCustomBoardSequenceScopesByBoard;
            const pinned = SettingsStore.data.docPinnedByGroup;
            try {
                const [a, b, c] = window.docs;
                SettingsStore.data.docPinnedByGroup = { work: [c], all: [a] };
                state.__tmCustomBoardSequenceScopesByBoard = { board: [
                    { kind: 'docGroup', boardKey: 'all', docIds: [b] },
                    { kind: 'docGroup', boardKey: 'work', docIds: [a, c] },
                    { kind: 'tabGroup', boardKey: 'work', docIds: [b] },
                ] };
                const saved = { key: __tmGetDocTabOrderSettingsKey(), byGroup: { home: [b, a] } };
                const { byGroup } = __tmBuildComboBoardPreviewDocOrder(saved, ['all', 'work', 'home'], [a, b, c]);
                return { all: byGroup.all.length === 3 && byGroup.all[0] === a,
                    local: byGroup.work.join() === [c, a].join(), saved: byGroup.home.join() === [b, a].join() };
            } finally {
                state.__tmCustomBoardSequenceScopesByBoard = previous;
                SettingsStore.data.docPinnedByGroup = pinned;
            }
        },
        checkSeparateDocGroups() {
            const saved = { showCompletedTasks: state.showCompletedTasks, customBoardProjection: state.customBoardProjection,
                __tmDocTabOrderByGroup: state.__tmDocTabOrderByGroup };
            const settings = { customBoardSets: SettingsStore.data.customBoardSets, pinTasksWithinGroups: SettingsStore.data.pinTasksWithinGroups,
                completedTasksInlineInGroups: SettingsStore.data.completedTasksInlineInGroups };
            try {
                const [a, b, pinned, done, child] = window.tasks;
                const tasks = [a, b, { ...pinned, pinned: true }, { ...done, done: true, markdown: '- [x] Done' }, { ...child, parentTaskId: a.id }];
                const ids = tasks.map(t => t.root_id);
                state.customBoardProjection = [{ ...state.customBoardProjection[0], groupMode: 'doc', tasks }];
                Object.assign(SettingsStore.data, { pinTasksWithinGroups: false, completedTasksInlineInGroups: false });
                state.showCompletedTasks = true;
                SettingsStore.data.customBoardSets = settings.customBoardSets.map(set => ({ ...set, showCompletedTasks: true }));
                state.__tmDocTabOrderByGroup = { all: ids };
                render();
                const preview = __tmCaptureBoardRefreshView(state.modal);
                const title = state.modal.querySelector('.tm-kanban-group-title');
                state.__tmDocTabOrderByGroup = { all: [...ids.slice(2).reverse(), ...ids.slice(0, 2)] };
                const result = __tmConfirmBoardRefreshView(preview, state.modal);
                Object.assign(SettingsStore.data, { pinTasksWithinGroups: true, completedTasksInlineInGroups: true });
                const inline = __tmGetComboBoardRefreshDocOrders()[0];
                return { result, kept: title.isConnected,
                    grouped: preview.docOrders[0].map(id => ids.indexOf(id)), inline: inline.map(id => ids.indexOf(id)) };
            } finally {
                Object.assign(state, saved);
                Object.assign(SettingsStore.data, settings);
                render();
            }
        },
        checkDocOrderRefresh() {
            const column = state.customBoardProjection[0];
            const previousMode = column.groupMode;
            const previousOrders = state.__tmDocTabOrderByGroup;
            try {
                column.groupMode = 'doc';
                state.__tmDocTabOrderByGroup = {};
                render();
                const firstGroup = () => state.modal.querySelector('[data-col-key="custom:a"] .tm-kanban-group-title')?.dataset.groupKey;
                const untouched = state.modal.querySelector('[data-col-key="custom:b"] .tm-kanban-col-header');
                const preview = __tmCaptureBoardRefreshView(state.modal);
                const baselineOrder = preview.docOrders[0];
                const original = firstGroup();
                state.__tmDocTabOrderByGroup = { all: baselineOrder };
                const equivalent = __tmConfirmBoardRefreshView(preview, state.modal);
                const reversed = baselineOrder.slice().reverse();
                state.__tmDocTabOrderByGroup = { all: reversed };
                const changed = __tmConfirmBoardRefreshView(preview, state.modal);
                return { equivalent, changed, docs: reversed.length,
                    visible: original === 'custom:a:doc:' + baselineOrder[0] && firstGroup() === 'custom:a:doc:' + reversed[0],
                    untouched: untouched.isConnected && preview.modal === state.modal };
            } finally {
                column.groupMode = previousMode;
                state.__tmDocTabOrderByGroup = previousOrders;
                render();
            }
        },
        snapshotView: __tmBuildTaskSnapshotViewState, restoreSnapshotView: __tmRestoreTaskSnapshotViewState,
        refreshCache: () => __tmScheduleCustomBoardProjectionRefresh('set-test'),
        fullLoads: 0, batches: [], verifies: 0,
    };
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => {};
    __tmScheduleSilentCacheVerifyAfterFirstPaint = () => { comboTest.verifies++; return true; };
    loadSelectedDocuments = async () => { comboTest.fullLoads++; return false; };
    __tmRefreshAffectedDocsIncrementally = async options => { comboTest.batches.push(options.docIds); return true; };
})();`;

(async () => {
    const server = http.createServer((_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end('<!doctype html><html><body><div id="host" style="height:850px;width:100%"></div></body></html>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.route('**/api/**', route => route.fulfill({ json: { code: 0, data: [] } }));
        await page.addStyleTag({ content: read('src/basecoat/basecoat.css') + read('task-horizon.css') });
        await page.addScriptTag({ content: runtime });
        const first = await page.evaluate(() => {
            const { state, SettingsStore: store } = comboTest;
            window.docs = Array.from({ length: 25 }, (_, i) => '20261107000000-' + String(i + 1).padStart(7, '0'));
            window.tasks = Array.from({ length: 180 }, (_, i) => ({
                id: '20261107100000-' + String(i + 1).padStart(7, '0'), root_id: docs[i % docs.length],
                content: 'Task ' + i, markdown: '- [ ] Task ' + i, done: false, children: [],
            }));
            tasks[26].parentTaskId = tasks[1].id;
            for (const [index, parent] of [tasks[0], tasks[1], tasks[26]].entries()) {
                tasks.push({ id: '20261107100000-' + String(181 + index).padStart(7, '0'),
                    root_id: parent.root_id, parentTaskId: parent.id, content: 'Completed task',
                    markdown: '- [x] Completed task', done: true, children: [] });
            }
            Object.assign(store.data, { currentGroupId: 'all', newTaskDocId: '', selectedDocIds: docs,
                enabledViews: ['checklist', 'kanban', 'comboBoard'], kanbanAppearance: 'lanes', kanbanFillColumns: false,
                kanbanCardFields: ['remark'], enableTomatoIntegration: false, docH2SubgroupEnabled: false,
                showCompletedTasksByGroup: { all: false } });
            Object.assign(state, { viewMode: 'checklist', viewModeInitialized: true, activeDocId: 'all',
                showCompletedTasks: false, otherBlocks: [], currentRule: null, filterRules: [], rule: {},
                searchKeyword: '', homepageOpen: false, attachmentLibraryOpen: false, groupByDocName: true });
            state.taskTree = docs.map(id => ({ id, name: id, tasks: tasks.filter(t => t.root_id === id) }));
            state.allDocuments = state.taskTree.slice();
            state.flatTasks = Object.fromEntries(tasks.map(t => [t.id, t]));
            state.__tmLoadedDocIdsForTasks = docs.slice();
            __tmTaskStore.acceptAuthoritative(tasks, { replaceDocuments: true, replaceStructure: true, docIds: docs });
            comboTest.returnScope();
            store.data.customBoardSets = [{ id: 'set-test', name: 'Test', showCompletedTasks: false, boards: [
                { id: 'a', name: 'A', color: '#ff0000', groupMode: 'none', scope: { mode: 'docs', docIds: docs } },
                { id: 'b', name: 'B', groupMode: 'none', scope: { mode: 'docs', docIds: docs } },
                { id: 'c', name: 'C', groupMode: 'none', scope: { mode: 'docs', docIds: docs.slice(1) } },
                { id: 'd', name: 'D', groupMode: 'none', scope: { mode: 'docs', docIds: docs } },
            ] }];
            store.data.activeCustomBoardSetId = 'set-test';
            state.__tmCustomBoardSourceDocIdsByBoard = Object.fromEntries(store.data.customBoardSets[0].boards.map(b => [b.id, b.scope.docIds]));
            state.viewMode = 'comboBoard';
            comboTest.project();
            comboTest.setMount(document.getElementById('host'));
            const startedAt = performance.now();
            comboTest.render();
            return { cards: document.querySelectorAll('.tm-kanban-card').length,
                columns: document.querySelectorAll('.tm-kanban-col').length, total: state.filteredTasks.length,
                renderMs: +(performance.now() - startedAt).toFixed(1) };
        });
        assert.equal(first.columns, 4);
        assert.equal(first.total, 180);
        assert.ok(first.cards > 0 && first.cards <= 40, 'initial render must bound cards rather than create all repeated occurrences: ' + JSON.stringify(first));
        console.log('combination-board initial paint:', first);
        await page.evaluate(() => {
            comboTest.SettingsStore.data.customBoardSets[0].boards[3].hideWhenEmpty = true;
            tmOpenCustomBoardSetManager();
        });
        const dedup = page.locator('#tmCustomBoardManager [data-field="deduplicateTaskTrees"]');
        const editPriority = page.locator('#tmCustomBoardManager .tm-custom-board-tree-controls button');
        const follow = page.locator('#tmCustomBoardPriority [data-field="followBoardOrder"]');
        const priorityNames = page.locator('#tmCustomBoardPriority .tm-custom-board-manager-row__main strong');
        const savePriority = page.locator('#tmCustomBoardPriority [data-action="save"]');
        const counts = () => page.locator('.tm-body--custom-board .tm-kanban-col-header-actions > .tm-badge').allTextContents();
        assert.equal(await dedup.isChecked(), false);
        await dedup.check();
        assert.deepEqual(await counts(), ['180', '0', '0'], 'hide empty columns and count each task only on its owner');
        assert.equal(await page.locator('[data-col-key="custom:b"] .tm-kanban-empty').count(), 1, 'a genuinely empty board keeps its empty state');
        await editPriority.click();
        assert.equal(await follow.isChecked(), true);
        await follow.uncheck();
        await page.locator('#tmCustomBoardPriority [data-index="1"][data-move="-1"]').click();
        assert.deepEqual(await priorityNames.allTextContents(), ['B', 'A', 'C', 'D']);
        await savePriority.click();
        assert.deepEqual(await counts(), ['0', '180', '0']);
        assert.deepEqual(await page.evaluate(() => comboTest.state.customBoardProjection.map(col => col.id)),
            ['a', 'b', 'c', 'd'], 'a priority move must not move a column');
        assert.equal(await page.locator('[data-col-key="custom:a"] .tm-kanban-card').count(), 0);
        assert.ok(await page.locator('[data-col-key="custom:b"] .tm-kanban-card').count() > 0);
        await page.setViewportSize({ width: 390, height: 740 });
        await editPriority.click();
        assert.equal(await follow.isChecked(), false);
        assert.equal(await priorityNames.first().textContent(), 'B');
        await follow.check();
        await page.locator('#tmCustomBoardPriority .tm-prompt-btn-secondary').click();
        assert.deepEqual(await counts(), ['0', '180', '0'], 'cancel leaves the saved priority intact');
        await page.setViewportSize({ width: 320, height: 568 });
        const manager = page.locator('#tmCustomBoardManager .tm-custom-board-manager');
        assert.ok(await manager.evaluate(el => el.clientWidth <= innerWidth
            && el.querySelector('.tm-custom-board-manager__list').clientHeight > 0), 'small screens must retain the board list');
        await editPriority.click();
        await follow.check();
        await savePriority.click();
        assert.deepEqual(await counts(), ['180', '0', '0']);
        await dedup.uncheck();
        await page.locator('#tmCustomBoardManager .tm-custom-board-manager__header button').click();
        const deferredBoard = await page.evaluate(() => {
            comboTest.project();
            comboTest.render();
            const { modal, __tmProgressiveViewRender: job } = comboTest.state;
            const body = modal.querySelector('[data-col-key="custom:d"] .tm-kanban-col-body');
            const before = {
                deferred: !!body.querySelector(':scope > .tm-kanban-deferred'),
                empty: !!body.querySelector('.tm-kanban-empty'),
            };
            job.columns.find(c => c.key === 'custom:d').loadNextBatch(modal);
            return { before, cards: body.querySelectorAll('.tm-kanban-card').length,
                leftover: !!body.querySelector('.tm-kanban-empty, .tm-kanban-deferred') };
        });
        assert.deepEqual(deferredBoard.before, { deferred: true, empty: false }, 'offscreen tasks are pending, not empty');
        assert.ok(deferredBoard.cards > 0 && !deferredBoard.leftover, 'the first batch must clear the placeholder without a refresh');
        await page.setViewportSize({ width: 1100, height: 850 });
        assert.deepEqual(await counts(), ['180', '180', '172', '180'], 'turning off dedup restores independent matches');
        assert.equal(await page.evaluate(() => comboTest.fullLoads), 0, 'changing priority reuses the loaded documents');
        await page.evaluate(() => {
            comboTest.SettingsStore.data.customBoardSets[0].boards[3].hideWhenEmpty = false;
            comboTest.project();
            comboTest.render();
        });
        for (const scenario of ['interleave', 'doc-flow']) {
            const result = await page.evaluate(s => comboTest.checkOrderPatch('kanban', s), scenario);
            assert.equal(result.kept, true, scenario);
            assert.equal(result.moved, false, `${scenario}: unchanged visible order must keep the live card nodes`);
        }
        assert.deepEqual(await page.evaluate(() => comboTest.checkSnapshotLanes('tabs')), { result: '' });
        for (const scenario of ['offset', 'move', 'hidden', 'progress', 'child']) {
            const lane = await page.evaluate(s => comboTest.checkSnapshotLanes(s), scenario);
            const label = scenario + ': ' + JSON.stringify(lane);
            assert.equal(lane.kept, true, label);
            assert.equal(lane.moved, scenario === 'move', label);
            if (scenario === 'progress' || scenario === 'child') {
                assert.equal(lane.progress, 1, label);
            }
            if (scenario === 'offset' || scenario === 'hidden') assert.equal(lane.sameCard, true, label);
        }
        for (const mode of ['kanban', 'comboBoard']) {
            assert.deepEqual(await page.evaluate(mode => comboTest.checkOrderPatch(mode, 'reorder'), mode),
                { result: 'columns', kept: true, moved: true }, mode);
        }
        assert.deepEqual(await page.evaluate(() => comboTest.checkDocOrderRefresh()),
            { equivalent: 'unchanged', changed: 'columns', docs: 25, visible: true, untouched: true });
        assert.deepEqual(await page.evaluate(() => comboTest.checkScopedPreviewOrder()), { all: true, local: true, saved: true });
        assert.deepEqual(await page.evaluate(() => comboTest.checkSeparateDocGroups()),
            { result: 'unchanged', kept: true, grouped: [0, 1], inline: [3, 2, 0, 1] });
        for (const mode of ['kanban', 'comboBoard']) {
            const removal = await page.evaluate(mode => comboTest.checkDeferredRemoval(mode), mode);
            assert.equal(removal.result, 'columns', mode + ': ' + JSON.stringify(removal));
            assert.ok(removal.invisible, 'a filtered-out task contributes no columns');
            assert.ok(removal.ignored, mode + ' ignores edits outside all visible and deferred columns');
            assert.equal(removal.kept, true);
            assert.equal(removal.decremented, mode === 'kanban' ? 1 : 4, 'counts must include unmounted tasks');
        }
        assert.deepEqual(await page.evaluate(() => comboTest.checkFieldDiffs()),
            { result: 'columns', background: 'blue' }, 'changed fields must patch affected cards without replacing the board');
        const laneSnapshots = await page.evaluate(async () => {
            const tab = document.getElementById('host');
            tab.classList.add('tm-tab-root');
            tab.dataset.tmHostMode = 'tab';
            const dock = document.createElement('div');
            Object.assign(dock.dataset, { taskHorizonDockRoot: '1', tmHostMode: 'dock', tmUiMode: 'mobile' });
            dock.style.cssText = 'width:380px;height:800px;position:relative;display:flex;flex-direction:column';
            document.body.append(dock);
            const results = [];
            for (const [from, to] of [[tab, dock], [dock, tab]]) {
                const selector = '.tm-body--custom-board .tm-kanban-lane-background > canvas';
                const canvas = from.querySelector(selector);
                const [red, green, , alpha] = canvas.getContext('2d').getImageData(60, 12, 1, 1).data;
                const pixels = canvas.toDataURL();
                // The old host can lose layout a frame before the new host mounts.
                const display = from.style.display;
                from.style.display = 'none';
                comboTest.state.__tmKanbanLaneAppearance.schedule();
                await new Promise(requestAnimationFrame);
                comboTest.setMount(to);
                comboTest.render();
                from.style.display = display;
                const snapshot = from.querySelector('[data-task-horizon-dock-snapshot]');
                const frozen = snapshot.querySelector(selector);
                results.push({ kind: snapshot.dataset.taskHorizonSnapshotKind, tinted: red > green && alpha > 0,
                    preserved: frozen.clientWidth > 0 && frozen.toDataURL() === pixels });
            }
            dock.remove();
            tab.classList.remove('tm-tab-root');
            delete tab.dataset.tmHostMode;
            return results;
        });
        assert.deepEqual(laneSnapshots, ['tab', 'dock'].map(kind => ({ kind, tinted: true, preserved: true })),
            'a temporarily hidden combination board must freeze its last visible lane colors in either host');
        const classicBoardTint = await page.evaluate(() => {
            const store = comboTest.SettingsStore;
            const previousAppearance = store.data.kanbanAppearance;
            store.data.kanbanAppearance = 'classic';
            comboTest.render();
            const column = document.querySelector('.tm-kanban-col[data-kind=custom]');
            const result = {
                tint: getComputedStyle(column).getPropertyValue('--tm-kanban-col-tint').trim(),
                background: getComputedStyle(column).backgroundImage,
            };
            store.data.kanbanAppearance = previousAppearance;
            comboTest.render();
            return result;
        });
        assert.match(classicBoardTint.tint, /255,\s*0,\s*0/, 'classic combination-board columns must use the configured sub-board color tint');
        assert.match(classicBoardTint.background, /linear-gradient/, 'classic combination-board columns must render the tinted card-style background');
        const firstCard = await page.locator('[data-col-key="custom:a"] .tm-kanban-card').first().elementHandle();
        const nextBatch = await page.evaluate(() => {
            const before = document.querySelector('[data-col-key="custom:a"]').querySelectorAll('.tm-kanban-card').length;
            const job = comboTest.state.__tmProgressiveViewRender;
            job.columns.find(c => c.key === 'custom:a').loadNextBatch(comboTest.state.modal);
            return { before, after: document.querySelector('[data-col-key="custom:a"]').querySelectorAll('.tm-kanban-card').length };
        });
        assert.equal(await firstCard.evaluate(el => el.isConnected), true, 'loading the next batch preserves live card nodes');
        assert.equal(nextBatch.after, nextBatch.before + 10);
        assert.equal(await page.locator('[data-col-key="custom:a"] .tm-kanban-card').evaluateAll(nodes => new Set(nodes.map(n => n.dataset.id)).size), nextBatch.after);

        const unchanged = await page.evaluate(() => {
            __tmTaskStore.acceptAuthoritative(tasks, { replaceDocuments: true, replaceStructure: true, docIds: docs });
            return { changed: comboTest.changed(), restored: comboTest.restore() };
        });
        assert.deepEqual(unchanged, { changed: [], restored: true }, 'identical authoritative data must not invalidate cached document contents');

        const remarkPatch = await page.evaluate(() => {
            const taskId = tasks[0].id;
            __tmTaskStore.applyMutation({
                type: 'taskPatch',
                taskId,
                opId: 'browser-remark',
                phase: 'commit',
                patch: { remark: '组合板即时备注' },
            });
            tasks[0].remark = '组合板即时备注';
            tasks[0].custom_remark = '组合板即时备注';
            __tmIsPluginVisibleNow = () => true;
            return {
                taskId,
                viewMode: comboTest.state.viewMode,
                visible: __tmIsPluginVisibleNow(),
                fields: comboTest.cardFields(),
                cards: comboTest.state.modal.querySelectorAll(`.tm-kanban-card[data-id="${CSS.escape(taskId)}"]`).length,
                remark: __tmTaskStore.getProjected?.(taskId)?.remark || '',
                patched: comboTest.refreshFields(taskId, { remark: '组合板即时备注' }, {
                    projectionManaged: true,
                    projectionRequired: false,
                    fallback: false,
                    skipDetailPatch: true,
                }),
            };
        });
        assert.equal(remarkPatch.patched, true, JSON.stringify(remarkPatch));
        for (const boardId of ['a', 'b']) {
            assert.match(
                await page.locator(`[data-col-key="custom:${boardId}"] [data-id="${remarkPatch.taskId}"]`).textContent(),
                /组合板即时备注/,
            );
        }

        await page.evaluate(() => {
            comboTest.project();
            comboTest.render();
            window.untouchedColumn = document.querySelector('[data-col-key="custom:c"]');
            window.untouchedCard = untouchedColumn.querySelector('.tm-kanban-card');
            __tmTaskStore.patchLocal(tasks[0].id, { content: 'Updated shared task', markdown: '- [ ] Updated shared task' });
            __tmRecomputeTaskProjection({ reason: 'test-combo-partial' });
            const rawHtml = comboTest.html();
            window.rawHtmlUpdated = rawHtml.includes('Updated shared task');
            window.rawDebug = { projection: comboTest.state.customBoardProjection.map(column => ({
                id: column.id, content: column.tasks.find(task => task.id === tasks[0].id)?.content,
            })), cards: Array.from(comboTest.state.modal.querySelectorAll('.tm-kanban-card')).slice(0, 8).map(card => card.textContent.trim()),
                generatedTasks: (rawHtml.match(/Task 0|Updated shared task/g) || []).slice(0, 10) };
            window.refreshResult = comboTest.tryRefresh(comboTest.state.modal, [tasks[0].id], {
                reason: 'test-combo-partial', __tmQueuedCommit: true,
            });
        });
        assert.equal(await page.evaluate(() => untouchedColumn === document.querySelector('[data-col-key="custom:c"]') && untouchedCard.isConnected), true,
            'changing a shared task must preserve an unrelated sub-board and its cards');
        assert.equal(await page.evaluate(() => refreshResult), true, 'changed shared cards must use the partial column refresh');
        assert.equal(await page.evaluate(() => rawHtmlUpdated), true,
            'the renderer must receive the updated combination-board projection: ' + JSON.stringify(await page.evaluate(() => rawDebug)));
        await page.waitForFunction(() => Array.from(document.querySelectorAll('[data-id="20261107100000-0000001"]'))
            .some(card => card.textContent.includes('Updated shared task')), null, { timeout: 3000 });
        assert.equal(await page.locator(`[data-col-key="custom:a"] [data-id="20261107100000-0000001"]`).count(), 1);
        assert.match(await page.locator(`[data-col-key="custom:a"] [data-id="20261107100000-0000001"]`).textContent(), /Updated shared task/);
        assert.match(await page.locator(`[data-col-key="custom:b"] [data-id="20261107100000-0000001"]`).textContent(), /Updated shared task/);

        for (const mode of ['checklist', 'comboBoard', 'kanban', 'comboBoard']) {
            await page.evaluate(mode => tmSwitchViewMode(mode), mode);
            await page.waitForFunction(mode => comboTest.state.modal.getAttribute('data-tm-render-mode') === mode, mode);
            assert.equal(await page.evaluate(() => comboTest.fullLoads), 0, 'unchanged scope round trips must use the existing memory cache');
        }
        assert.ok(await page.evaluate(() => comboTest.verifies) > 0, 'memory restores still schedule authoritative background checks');

        await page.evaluate(() => {
            // Keep this 25-document invalidation distinct from the later Quickbar
            // transition to high, even when this checkpoint wins the return race.
            const changed = tasks.map((task, index) => index < docs.length ? { ...task, priority: 'medium' } : task);
            __tmTaskStore.replaceFlat(Object.fromEntries(changed.map(task => [task.id, task])), {
                authoritative: true, docIds: docs,
            });
            window.changedBeforeRefresh = comboTest.changed();
            comboTest.refreshCache();
        });
        assert.equal(await page.evaluate(() => changedBeforeRefresh.length), 25,
            'all changed documents must be detected before incremental refresh');
        await page.waitForFunction(() => comboTest.batches.length === 3);
        assert.deepEqual(await page.evaluate(() => comboTest.batches.map(b => b.length)), [12, 12, 1],
            'more than twelve changed documents must refresh in bounded batches');
        assert.equal(await page.evaluate(() => comboTest.fullLoads), 0);

        const completedIsProjected = () => page.evaluate(() => comboTest.state.customBoardProjection[0].tasks
            .some(task => task.id === tasks.at(-1).id));
        assert.equal(await completedIsProjected(), false);
        const [parentId, mixedParentId, nestedParentId] = await page.evaluate(() => [tasks[0].id, tasks[1].id, tasks[26].id]);
        const customColumn = page.locator('[data-col-key="custom:a"]');
        const completedCards = customColumn.locator('.tm-kanban-card--done:visible');
        const assertSubtaskProgress = async (scope) => {
            for (const [id, count, width] of [[parentId, '1/1', '100%'], [mixedParentId, '1/2', '50%'], [nestedParentId, '1/1', '100%']]) {
                const card = scope.locator(`.tm-kanban-card[data-id="${id}"]`);
                assert.equal(await card.locator(`[data-tm-subtask-count-owner="${id}"]`).textContent(), count);
                assert.equal(await card.locator(`[data-tm-subtask-progress-owner="${id}"]`).evaluate(el => el.style.width), width);
            }
        };
        const hiddenNote = (scope, id) => scope.locator(`.tm-kanban-card[data-id="${id}"] > .tm-kanban-subtasks > .tm-kanban-subtasks-list > .tm-kanban-subtasks-hidden-note`);
        await assertSubtaskProgress(customColumn);
        assert.equal(await completedCards.count(), 0);
        const parentHiddenNote = hiddenNote(customColumn, parentId);
        await parentHiddenNote.waitFor({ state: 'visible' });
        assert.equal(await parentHiddenNote.textContent(), '已隐藏已完成子任务');
        assert.equal(await hiddenNote(customColumn, mixedParentId).isVisible(), false);
        assert.equal(await hiddenNote(customColumn, nestedParentId).isVisible(), true);
        const toggle = customColumn.locator(`[data-tm-kanban-collapse-owner="${parentId}"]`);
        await toggle.click();
        await parentHiddenNote.waitFor({ state: 'hidden' });
        await toggle.click();
        await parentHiddenNote.waitFor({ state: 'visible' });
        const desktopMenu = page.locator('[data-tm-render-mode="comboBoard"] [data-tm-click-action="desktop-menu"]');
        await desktopMenu.click();
        const showCompleted = page.locator('#tmDesktopMenu [data-tm-change-action="show-completed"]');
        assert.equal(await showCompleted.isChecked(), false);
        await showCompleted.check();
        await page.waitForFunction(() => comboTest.state.customBoardProjection[0]?.tasks.some(task => task.id === tasks.at(-1).id));
        assert.deepEqual(await page.evaluate(() => comboTest.SettingsStore.data.showCompletedTasksByGroup), { all: false });
        for (const [mode, visible] of [['checklist', false], ['kanban', false], ['comboBoard', true]]) {
            await page.evaluate(mode => tmSwitchViewMode(mode), mode);
            await page.waitForFunction(mode => comboTest.state.modal.getAttribute('data-tm-render-mode') === mode, mode);
            assert.equal(await page.evaluate(() => comboTest.state.showCompletedTasks), visible);
            if (mode === 'kanban') {
                const kanban = page.locator('[data-tm-render-mode="kanban"]');
                await assertSubtaskProgress(kanban);
                assert.equal(await kanban.locator('.tm-kanban-card--done:visible').count(), 0);
                assert.equal(await hiddenNote(kanban, parentId).isVisible(), true);
                assert.equal(await hiddenNote(kanban, nestedParentId).isVisible(), true);
            }
        }
        assert.equal(await completedIsProjected(), true);
        await assertSubtaskProgress(customColumn);
        await completedCards.nth(2).waitFor({ state: 'visible' });
        assert.equal(await completedCards.count(), 3);
        assert.equal(await parentHiddenNote.isVisible(), false);
        await desktopMenu.click();
        assert.equal(await showCompleted.isChecked(), true);
        await showCompleted.uncheck();
        await page.waitForFunction(() => comboTest.state.customBoardProjection[0]?.tasks.every(task => task.id !== tasks.at(-1).id));
        await assertSubtaskProgress(customColumn);
        await completedCards.first().waitFor({ state: 'hidden' });
        assert.equal(await completedCards.count(), 0);
        await parentHiddenNote.waitFor({ state: 'visible' });

        const viewRestore = await page.evaluate(() => {
            comboTest.cancel();
            comboTest.state.viewMode = 'checklist';
            const view = comboTest.snapshotView();
            const hit = !!comboTest.restoreSnapshotView({ viewState: view });
            __tmTaskStore.patchLocal(tasks[0].id, { priority: 'low' });
            return { hit, staleHit: !!comboTest.restoreSnapshotView({ viewState: view }) };
        });
        assert.deepEqual(viewRestore, { hit: true, staleHit: false }, 'cached filtered IDs are reusable only while their task content matches');
        const shell = await page.evaluate(() => {
            comboTest.state.viewMode = 'comboBoard';
            return comboTest.loadBoardShell(docs);
        });
        assert.equal(shell.wasLoading, true);
        assert.equal(shell.restores, 1, 'only the current load can publish');
        assert.equal(shell.columnsBuilt, 4, 'each column is projected only once for a successful load');
        assert.ok(shell.shellPreserved && shell.cards > 0 && !shell.loading, JSON.stringify(shell));
        const fallback = await page.evaluate(() => comboTest.loadBoardShell(docs, true));
        assert.equal(fallback.columnsBuilt, 4);
        assert.ok(fallback.cards > 0 && !fallback.loading, 'the full render fallback must also replace the skeleton');
        const quickbar = await page.evaluate(async () => {
            comboTest.SettingsStore.data.tomatoActualCountBySpentEnabled = false;
            comboTest.SettingsStore.data.customFieldDefs = [
                { id: 'team', name: 'Team', type: 'single', options: [{ id: 'design', name: 'Design' }] },
                { id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'r', name: 'Red' }, { id: 'g', name: 'Green' }] },
            ];
            comboTest.SettingsStore.data.kanbanCardFields = ['priority', 'startDate', 'date', 'status', 'remark',
                'tomatoSummary', 'tomatoEstimateCount', 'tomatoCount', 'customField:team', 'customField:tags'];
            await tmSwitchViewMode('kanban');
            // The first task was previously selected in the checklist. Its old
            // detail snapshot must never overwrite a later status or another field.
            return comboTest.testQuickbar(tasks[0].id);
        });
        assert.ok(quickbar.mounted && quickbar.after.every(Boolean), JSON.stringify(quickbar));
        quickbar.after.forEach((value, index) => assert.notEqual(value, quickbar.before[index]));
        assert.deepEqual(quickbar.after, quickbar.expected);
        assert.equal(quickbar.offscreen, false);
        assert.match(quickbar.fields.text, /Quickbar note/);
        assert.match(quickbar.fields.duration, /45/);
        assert.match(quickbar.fields.estimate, /3/);
        assert.match(quickbar.fields.actual, /2/);
        assert.match(quickbar.fields.fromSpent, /4/);
        assert.match(quickbar.fields.team, /Design/);
        assert.match(quickbar.fields.tags, /Red.*Green/);
        assert.match(quickbar.cleared.team, /Design/);
        assert.doesNotMatch(quickbar.cleared.tags, /Red|Green/);
        assert.doesNotMatch(quickbar.cleared.text, /Quickbar note/);
        assert.ok(quickbar.low && quickbar.rolledBack && quickbar.afterProjection, JSON.stringify(quickbar));
        assert.ok(quickbar.completion.filteredOut && !quickbar.completion.visible && quickbar.restored, JSON.stringify(quickbar.completion));
        assert.deepEqual(quickbar.pending, ['custom-priority'], 'only the mismatched notification should request another read');
        const checkRepeat = (mode, result) => {
            const { on, off, rollback, daily, cleared } = result;
            const label = mode + ' ' + JSON.stringify(result);
            assert.ok(on.enabled && on.alias && on.date && on.hint && on.icons === 1, label);
            assert.ok(!off.enabled && !off.alias && !off.date && !off.hint && off.icons === 0, label);
            assert.deepEqual(rollback, on, label);
            assert.ok(daily.enabled && daily.icons === 1 && daily.date && !daily.hint, label);
            assert.ok(!cleared.enabled && cleared.icons === 0 && cleared.date === daily.date, label);
            assert.ok(Object.values(result).every(snapshot => snapshot.connected), label);
        };
        checkRepeat('kanban', await page.evaluate(() => {
            const row = Array.from(comboTest.state.modal.querySelectorAll('.tm-kanban-card[data-id]'))
                .find(item => item.dataset.id !== tasks[0].id && !item.querySelector('.tm-kanban-card'));
            return comboTest.testRepeat(row, 'date');
        }));
        const checklist = await page.evaluate(async () => {
            const fields = ['status', 'customField:team', 'completionTime', 'remainingTime'];
            Object.assign(comboTest.SettingsStore.data, { checklistCompactMode: true,
                desktopChecklistCompactMetaFields: fields, dockChecklistCompactMetaFields: fields,
                mobileChecklistCompactMetaFields: fields });
            await tmSwitchViewMode('checklist');
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const row = Array.from(comboTest.state.modal.querySelectorAll('.tm-checklist-item[data-id]')).find(item => item.dataset.id !== tasks[0].id);
            if (!row) throw Error('missing checklist fixture');
            return comboTest.testQuickbar(row.dataset.id);
        });
        assert.match(checklist.selected, /Design/, JSON.stringify(checklist));
        assert.doesNotMatch(checklist.cleared, /Design/, JSON.stringify(checklist));
        assert.match(checklist.restored, /Design/);
        assert.equal(checklist.statusText, checklist.expected);
        assert.equal(checklist.filtered, true);
        assert.match(checklist.afterRollback, /Design/);
        assert.deepEqual(checklist.pending, [], JSON.stringify(checklist));
        checkRepeat('checklist', await page.evaluate(() => {
            const row = Array.from(comboTest.state.modal.querySelectorAll('.tm-checklist-item[data-id]'))
                .find(item => item.dataset.id !== tasks[0].id);
            return comboTest.testRepeat(row, 'completionTimeCompact');
        }));
        for (const mode of ['list', 'timeline', 'whiteboard']) {
            // Minimal host markup, real command, mutation, view controller and notification bridge.
            const changes = await page.evaluate(async mode => {
                const { state } = comboTest;
                const original = { viewMode: state.viewMode, modal: state.modal };
                const taskId = tasks[{ list: 3, timeline: 4, whiteboard: 5 }[mode]].id;
                const modal = document.createElement('div');
                modal.dataset.tmRenderMode = mode;
                const table = mode === 'list' ? 'tmTaskTable' : 'tmTimelineLeftTable';
                modal.innerHTML = mode === 'whiteboard'
                    ? '<div class="tm-whiteboard-node" data-task-id="' + taskId + '"><span class="tm-task-card-custom-field" data-tm-custom-field-cell="team"></span></div>'
                    : '<table id="' + table + '"><tbody><tr data-id="' + taskId + '"><td data-tm-custom-field-cell="team"><div class="tm-custom-field-cell"></div></td></tr></tbody></table>';
                document.getElementById('host').appendChild(modal);
                Object.assign(state, { viewMode: mode, modal });
                try {
                    const quickbar = await comboTest.testQuickbar(taskId);
                    const row = modal.querySelector('[data-id], .tm-whiteboard-node');
                    const whiteboard = mode === 'whiteboard';
                    if (whiteboard) comboTest.SettingsStore.data.whiteboardCardFields = ['date', 'customField:team'];
                    const title = '<input class="tm-task-checkbox" data-task-id="' + taskId + '" type="checkbox">'
                        + '<span class="tm-task-content-clickable">Test<span class="tm-pinned-task-icon"></span></span>';
                    row.insertAdjacentHTML('afterbegin', whiteboard
                        ? '<div class="tm-kanban-card-top"><div class="tm-kanban-card-text">' + title + '</div></div>'
                        : '<td>' + title + '</td><td data-tm-task-time-field="completionTime"></td>');
                    const repeat = await comboTest.testRepeat(row, whiteboard ? 'date' : 'completionTime');
                    if (!row.querySelector('.tm-pinned-task-icon')) throw Error('title replaced');
                    return { ...quickbar, repeat };
                }
                finally { Object.assign(state, original); modal.remove(); }
            }, mode);
            checkRepeat(mode, changes.repeat);
            assert.match(changes.selected, /Design/, JSON.stringify(changes));
            assert.doesNotMatch(changes.cleared, /Design/);
            assert.match(changes.restored, /Design/);
            assert.equal(changes.pending.length, 1);
        }
        const scope = await page.evaluate(() => comboTest.testScopeCommit());
        assert.deepEqual(scope, {
            ok: true, reads: [[12, 61, 1, true], [2, 61, 1, true]], indices: [14],
            scope: 189, tree: 14, flat: 14, stale: false, current: 'Fresh 13',
            savedScope: 189, savedTree: 14, savedLast: 'Fresh 13',
        });
        assert.deepEqual(errors, [], 'cache and progressive refresh paths must cause no browser errors');
        console.log('combination-board cache round trips, bounded rendering, partial refresh and batch validation passed');
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
