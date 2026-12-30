    function __tmOrderWhiteboardRoots(rootIds, links, getOrder) {
        const rootSet = new Set(rootIds);
        const indeg = new Map(rootIds.map(id => [id, 0]));
        const adj = new Map(rootIds.map(id => [id, []]));
        const seenEdge = new Set();
        links.forEach((link) => {
            const from = String(link?.from || '').trim();
            const to = String(link?.to || '').trim();
            if (!rootSet.has(from) || !rootSet.has(to) || from === to) return;
            const key = `${from}->${to}`;
            if (seenEdge.has(key)) return;
            seenEdge.add(key);
            adj.get(from).push(to);
            indeg.set(to, indeg.get(to) + 1);
        });
        // Stable priority queue: equal-order roots retain their enqueue order,
        // including roots released by an edge after traversal has begun.
        const queue = [];
        let sequence = 0;
        const compare = (a, b) => (a.order - b.order) || (a.sequence - b.sequence);
        const enqueue = (id) => {
            const entry = { id, order: getOrder(id), sequence: sequence++ };
            let index = queue.length;
            queue.push(entry);
            while (index > 0) {
                const parent = (index - 1) >> 1;
                if (compare(queue[parent], entry) <= 0) break;
                queue[index] = queue[parent];
                index = parent;
            }
            queue[index] = entry;
        };
        const dequeue = () => {
            const first = queue[0];
            const last = queue.pop();
            if (queue.length) {
                let index = 0;
                while (index * 2 + 1 < queue.length) {
                    let child = index * 2 + 1;
                    if (child + 1 < queue.length && compare(queue[child + 1], queue[child]) < 0) child += 1;
                    if (compare(last, queue[child]) <= 0) break;
                    queue[index] = queue[child];
                    index = child;
                }
                queue[index] = last;
            }
            return first.id;
        };
        rootIds.filter(id => indeg.get(id) === 0).forEach(enqueue);
        const ordered = [];
        const seen = new Set();
        while (queue.length) {
            const id = dequeue();
            if (!id || seen.has(id)) continue;
            seen.add(id);
            ordered.push(id);
            adj.get(id).forEach((to) => {
                indeg.set(to, indeg.get(to) - 1);
                if (indeg.get(to) === 0) enqueue(to);
            });
        }
        rootIds.filter(id => !seen.has(id)).sort((a, b) => getOrder(a) - getOrder(b))
            .forEach(id => ordered.push(id));
        return ordered;
    }

    function __tmBuildWhiteboardStreamGroupCards(tasks, mode, isDark) {
        const taskById = new Map();
        (Array.isArray(tasks) ? tasks : []).forEach((task) => {
            const id = String(task?.id || '').trim();
            if (id && !taskById.has(id)) taskById.set(id, task);
        });
        const childMap = new Map();
        const orderById = new Map(Array.from(taskById.keys()).map((id, index) => [id, index]));
        const roots = [];
        taskById.forEach((task, id) => {
            const parentId = String(task?.parentTaskId || '').trim();
            if (!parentId || !taskById.has(parentId)) roots.push(task);
            else {
                if (!childMap.has(parentId)) childMap.set(parentId, []);
                childMap.get(parentId).push(id);
            }
        });
        const { getTimeGroup, getTimeGroupLabelColor, quadrantRules, quadrantOrder, quadrantColorMap, resolveQuadrantRule } = __tmCreateTaskCardGroupingContext(isDark);
        const split = __tmSplitTasksByDoneState(roots);
        const pinWithinGroups = SettingsStore.data.pinTasksWithinGroups === true;
        const pinned = pinWithinGroups ? [] : split.active.filter(__tmIsTaskPinned);
        const normal = pinWithinGroups ? split.active : split.active.filter((task) => !__tmIsTaskPinned(task));
        const groups = new Map();
        normal.concat(split.done).forEach((task) => {
            let info;
            if (mode === 'headingName') {
                info = { key: __tmGetHeadingNameKey(task), label: __tmGetHeadingNameLabel(task), color: 'var(--tm-primary-color)' };
            } else if (mode === 'time') {
                info = getTimeGroup(task);
                info = { ...info, color: getTimeGroupLabelColor(info) };
            } else if (mode === 'quadrant') {
                const rule = resolveQuadrantRule(task);
                info = {
                    key: String(rule?.id || '__unmatched__'),
                    label: rule ? globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', rule) : __tmT("task.noMatchingQuadrant"),
                    color: quadrantColorMap[String(rule?.color || '')] || 'var(--tm-text-color)',
                };
            } else {
                const label = String(task?.content || '').trim() || __tmT("kernel.noContent");
                info = { key: label, label, color: 'var(--tm-primary-color)' };
            }
            if (!groups.has(info.key)) groups.set(info.key, { ...info, roots: [] });
            groups.get(info.key).roots.push(task);
        });
        const cards = Array.from(groups.values());
        if (mode === 'time') cards.sort((a, b) => a.sortValue - b.sortValue);
        else if (mode === 'quadrant') {
            const order = [...quadrantOrder, ...quadrantRules.map((rule) => String(rule?.id || '')).filter((id) => id && !quadrantOrder.includes(id)), '__unmatched__'];
            cards.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
        } else cards.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
        if (pinned.length) cards.unshift({ key: '__pinned__', label: __tmT("task.pinnedTask"), color: 'var(--tm-pinned-color)', roots: pinned, pinned: true });
        // Group roots first, then bring their entire visible subtree into the same card.
        return cards.map((card) => {
            const ids = new Set();
            const stack = card.roots.map((task) => String(task.id));
            while (stack.length) {
                const id = stack.pop();
                if (ids.has(id)) continue;
                ids.add(id);
                (childMap.get(id) || []).forEach((childId) => stack.push(childId));
            }
            return { ...card, tasks: Array.from(ids).sort((a, b) => orderById.get(a) - orderById.get(b)).map((id) => taskById.get(id)) };
        });
    }

    // Preserve first-seen precedence across live, placed and snapshot rows.
    function __tmIndexWhiteboardDocTask(index, docId, id, task) {
        if (!index.has(docId)) index.set(docId, new Map());
        const rows = index.get(docId);
        if (!rows.has(id)) rows.set(id, task);
    }

    function __tmBuildRenderSceneWhiteboardBodyHtml(options = {}) {
        const titleStyleBatch = {};
        const opts = (options && typeof options === 'object') ? options : {};
        const bodyAnimClass = String(opts.bodyAnimClass || '');
        const isMobile = !!opts.isMobile;
        const isDockHost = !!opts.isDockHost;
        const compactSidebarHost = !!(isMobile || isDockHost);
        if (compactSidebarHost && typeof state.whiteboardCompactSidebarCollapsed !== 'boolean') {
            state.whiteboardCompactSidebarCollapsed = true;
        }
        const sidebarCollapsed = compactSidebarHost
            ? state.whiteboardCompactSidebarCollapsed !== false
            : !!SettingsStore.data.whiteboardSidebarCollapsed;

        const __tmRenderWhiteboardBodyHtml = () => {
            const filtered = Array.isArray(state.filteredTasks) ? state.filteredTasks : [];
            const alwaysVisibleHeadingTasks = __tmGetAlwaysVisibleTaskDocHeadingTasks();
            try { __tmUpsertWhiteboardTaskSnapshots(filtered, { persist: false }); } catch (e) {}
            const orderMap = new Map(filtered.map((t, i) => [String(t?.id || '').trim(), i]));
            const getOrder = (taskId) => orderMap.get(String(taskId || '').trim()) ?? 999999;
            const isDark = __tmIsDarkMode();
            const escSq = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const whiteboardCardFields = new Set(__tmGetTaskCardFieldList('whiteboard'));
            const keepCompletedStatusChip = __tmTaskCardAlwaysShowFieldEnabled('status');
            const isKanbanCompact = !!SettingsStore.data.kanbanCompactMode;
            const todayKey = __tmNormalizeDateOnly(new Date());
            const tomatoFocusTaskId = SettingsStore.data.enableTomatoIntegration ? String(state.timerFocusTaskId || '').trim() : '';
            const tomatoFocusModeEnabled = tomatoFocusTaskId ? __tmIsTomatoFocusModeEnabled() : false;
            const showDoneTasks = !!state.showCompletedTasks;
            const showCanceledTasks = showDoneTasks;
            const statusOptionsRaw = Array.isArray(SettingsStore.data.customStatusOptions) ? SettingsStore.data.customStatusOptions : [];
            const statusOptions = __tmGetStatusOptions(statusOptionsRaw);
            const todoOpt = statusOptions.find(o => o.id === 'todo') || { id: 'todo', name: '待办', color: '#757575' };
            const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
            const docsInOrder0 = __tmSortDocEntriesForTabs(state.taskTree || [], currentGroupId).map(d => String(d?.id || '').trim()).filter(Boolean);
            const visibleDocIds = (typeof __tmGetVisibleDocTabsForCurrentGroup === 'function'
                ? __tmGetVisibleDocTabsForCurrentGroup()
                : docsInOrder0).map((doc) => String(doc?.id || doc || '').trim()).filter(Boolean);
            const visibleDocIdSet = new Set(visibleDocIds);
            const docNameById = new Map((state.taskTree || []).map(d => [String(d?.id || '').trim(), String(d?.name || '').trim() || __tmT("kernel.untitledDocument")]));
            const snapMap = __tmGetWhiteboardCardSnapshotMap();
            // 仅使用当前分组已加载文档，避免把其他分组/历史快照文档混入“全部页签”白板
            const docsInOrder = docsInOrder0;
            let detachedMap = __tmGetDetachedChildrenMap();
            const enableDocH2Subgroup = SettingsStore.data.docH2SubgroupEnabled !== false;
            const headingLevel = String(SettingsStore.data.taskHeadingLevel || 'h2').trim() || 'h2';
            const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
            const noHeadingLabel = __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") });
            let notes = Array.isArray(SettingsStore.data.whiteboardNotes) ? SettingsStore.data.whiteboardNotes : [];
            let drawings = Array.isArray(SettingsStore.data.whiteboardDrawings) ? SettingsStore.data.whiteboardDrawings : [];
            let frames = Array.isArray(SettingsStore.data.whiteboardFrames) ? SettingsStore.data.whiteboardFrames : [];
            const drawingConfig = (typeof __tmNormalizeWhiteboardDrawingConfig === 'function')
                ? __tmNormalizeWhiteboardDrawingConfig(SettingsStore.data.whiteboardDrawingConfig)
                : (SettingsStore.data.whiteboardDrawingConfig || {});
            const noteColorOptions = ['#1f2937', '#2f6fed', '#16a34a', '#d97706', '#b91c1c', '#7c3aed'];
            const frameColorOptions = ['#dbeafe', '#dcfce7', '#fef3c7', '#fee2e2', '#ede9fe', '#e0f2fe'];
            const stickyThemeOptions = __tmGetWhiteboardStickyThemes();
            let view = __tmGetWhiteboardView();
            let posMap = { ...__tmGetWhiteboardNodePosMap() };
            let placedMap = { ...__tmGetWhiteboardPlacedTaskMap() };
            let posDirty = false;
            let placedDirty = false;
            const isDetachedTask = (taskId) => {
                const v = detachedMap[String(taskId || '').trim()];
                return !!(v && typeof v === 'object' && v.detached === true);
            };
            const whiteboardChildStatsByParentId = (typeof __tmKanbanBuildChildTasksByParentId === 'function')
                ? __tmKanbanBuildChildTasksByParentId()
                : null;
            const whiteboardDirectChildStatsMemo = new Map();
            const getWhiteboardDirectChildStats = (task, fallbackChildren = []) => {
                const id = String(task?.id || '').trim();
                if (id && whiteboardDirectChildStatsMemo.has(id)) return whiteboardDirectChildStatsMemo.get(id);
                let allChildren = [];
                if (id && typeof __tmKanbanGetChildTasksByParentId === 'function') {
                    allChildren = __tmKanbanGetChildTasksByParentId(id, whiteboardChildStatsByParentId);
                }
                if (!allChildren.length && Array.isArray(task?.children)) allChildren = task.children;
                if (!allChildren.length && Array.isArray(fallbackChildren)) allChildren = fallbackChildren;
                const seen = new Set();
                const uniqueChildren = (Array.isArray(allChildren) ? allChildren : []).filter((child) => {
                    const cid = String(child?.id || '').trim();
                    if (!cid || seen.has(cid)) return false;
                    seen.add(cid);
                    return true;
                });
                const stats = {
                    total: uniqueChildren.length,
                    completed: uniqueChildren.reduce((sum, child) => sum + ((isWhiteboardTaskDone(child)
                        || (typeof __tmIsTaskCanceled === 'function' && __tmIsTaskCanceled(child))) ? 1 : 0), 0),
                };
                stats.remaining = Math.max(0, stats.total - stats.completed);
                if (id) whiteboardDirectChildStatsMemo.set(id, stats);
                return stats;
            };
            const isWhiteboardTaskDone = (task) => {
                try {
                    return typeof __tmIsTaskDoneEffective === 'function'
                        ? !!__tmIsTaskDoneEffective(task, statusOptions)
                        : !!task?.done;
                } catch (e) {
                    return !!task?.done;
                }
            };

            const whiteboardScope = __tmResolveWhiteboardScope();
            const whiteboardBackground = __tmGetWhiteboardBackground(whiteboardScope);
            if (state.whiteboardTraversal && state.whiteboardTraversal.scopeKey !== __tmGetWhiteboardTraversalScopeKey()) {
                state.whiteboardTraversal = null;
            }
            const selectedDocIds = whiteboardScope.docId
                ? [whiteboardScope.docId]
                : docsInOrder.filter((id) => whiteboardScope.docIds.has(id) && visibleDocIdSet.has(id)
                    && !__tmIsInboxHiddenFromAllTab(id));
            const isAllTabsView = __tmIsWhiteboardAggregateTab();
            const allTabsLayoutMode = __tmGetWhiteboardAllTabsLayoutMode();
            const isGlobalBoardMode = isAllTabsView && allTabsLayoutMode === 'global';
            const globalWhiteboardGroupId = whiteboardScope.boardKey || currentGroupId;
            const globalWhiteboardProjection = isGlobalBoardMode && typeof __tmProjectGlobalWhiteboard === 'function'
                ? __tmProjectGlobalWhiteboard(globalWhiteboardGroupId)
                : null;
            const globalWhiteboardBoard = isGlobalBoardMode
                ? (globalWhiteboardProjection?.board || __tmGetWhiteboardGlobalBoardState(globalWhiteboardGroupId))
                : null;
            const globalWhiteboardTaskMap = globalWhiteboardProjection?.taskMap instanceof Map
                ? globalWhiteboardProjection.taskMap
                : new Map();
            const globalCollectionDocId = String(globalWhiteboardProjection?.collectionDocId || '').trim();
            const globalHistoricalDocIds = Array.from(globalWhiteboardTaskMap.values())
                .filter((task) => task?.__tmGlobalFrozen || task?.__tmGlobalRetained)
                .map((task) => String(task?.root_id || task?.docId || '').trim())
                .filter(Boolean);
            const globalCanvasSourceDocIds = Array.from(new Set(selectedDocIds
                .concat(globalCollectionDocId ? [globalCollectionDocId] : [])
                .concat(globalHistoricalDocIds))).filter((id) => !__tmIsInboxHiddenFromAllTab(id));
            if (globalCollectionDocId && !docNameById.has(globalCollectionDocId)) {
                const collectionDoc = (Array.isArray(state.allDocuments) ? state.allDocuments : [])
                    .find((doc) => String(doc?.id || '').trim() === globalCollectionDocId);
                docNameById.set(globalCollectionDocId, String(collectionDoc?.name || '').trim() || __tmT("task.globalInboxDocument"));
            }
            const globalCollectionVisibleTaskIds = (() => {
                if (!isGlobalBoardMode || !globalCollectionDocId) return new Set();
                let tasks = Array.from(globalWhiteboardTaskMap.values()).filter((task) => (
                    !task?.__tmGlobalFrozen
                    && String(task?.root_id || task?.docId || '').trim() === globalCollectionDocId
                ));
                try {
                    const currentRule = typeof __tmGetCurrentRule === 'function' ? __tmGetCurrentRule() : null;
                    const rule = typeof __tmGetArchiveModeFilterRule === 'function'
                        ? __tmGetArchiveModeFilterRule(currentRule, state.docTabsArchiveMode === true)
                        : currentRule;
                    const ruleActsAsAll = typeof __tmIsAllRuleLike === 'function' ? __tmIsAllRuleLike(rule) : !rule;
                    if (!ruleActsAsAll && Array.isArray(rule?.conditions) && rule.conditions.length > 0) {
                        tasks = RuleManager.applyRuleFilter(tasks, rule, {
                            fieldInfoCache: new Map(),
                            valueMemo: new WeakMap(),
                            selectValueMemo: new WeakMap(),
                            timeValueMemo: new WeakMap(),
                            timeSortMemo: new Map(),
                        });
                    }
                } catch (e) {}
                const keyword = String(state.searchKeyword || '').trim();
                if (keyword && typeof __tmTaskMatchesSearch === 'function') {
                    const searchFields = __tmGetTaskSearchFields();
                    tasks = tasks.filter((task) => __tmTaskMatchesSearch(task, keyword, searchFields));
                }
                return new Set(tasks.map((task) => String(task?.id || '').trim()).filter(Boolean));
            })();
            if (isGlobalBoardMode && globalWhiteboardBoard) {
                notes = Array.isArray(globalWhiteboardBoard.notes) ? globalWhiteboardBoard.notes : [];
                drawings = Array.isArray(globalWhiteboardBoard.drawings) ? globalWhiteboardBoard.drawings : [];
                frames = Array.isArray(globalWhiteboardBoard.frames) ? globalWhiteboardBoard.frames : [];
                posMap = { ...((globalWhiteboardBoard.nodePos && typeof globalWhiteboardBoard.nodePos === 'object') ? globalWhiteboardBoard.nodePos : {}) };
                placedMap = { ...((globalWhiteboardBoard.placedTaskIds && typeof globalWhiteboardBoard.placedTaskIds === 'object') ? globalWhiteboardBoard.placedTaskIds : {}) };
                detachedMap = { ...((globalWhiteboardBoard.detachedChildren && typeof globalWhiteboardBoard.detachedChildren === 'object') ? globalWhiteboardBoard.detachedChildren : {}) };
                view = __tmGetWhiteboardView();
            }
            const docIdSet = new Set(isGlobalBoardMode ? globalCanvasSourceDocIds : selectedDocIds);
            const byDoc = new Map();
            const pushDocTask = (taskLike) => {
                if (!taskLike || typeof taskLike !== 'object') return;
                if (globalThis.__tmProjectVisibility?.isTaskHidden(taskLike, globalWhiteboardTaskMap)) return;
                const docId = String(taskLike?.root_id || taskLike?.docId || '').trim();
                const id = String(taskLike?.id || '').trim();
                if (!docId || !id || !docIdSet.has(docId)) return;
                if (isGlobalBoardMode && !globalWhiteboardTaskMap.has(id)) return;
                if (!showDoneTasks && !(__tmIsTaskActive(taskLike) || (showCanceledTasks && __tmIsTaskCanceled(taskLike)))) return;
                __tmIndexWhiteboardDocTask(byDoc, docId, id, taskLike);
            };
            filtered.forEach((task) => {
                pushDocTask(task);
            });
            if (isGlobalBoardMode) {
                globalWhiteboardTaskMap.forEach((task) => {
                    const docId = String(task?.root_id || task?.docId || '').trim();
                    const id = String(task?.id || '').trim();
                    const historical = task?.__tmGlobalFrozen || task?.__tmGlobalRetained;
                    if (!historical && (docId !== globalCollectionDocId || !globalCollectionVisibleTaskIds.has(id))) return;
                    pushDocTask(task);
                });
            }
            Object.keys(snapMap || {}).forEach((id) => {
                const snap = snapMap[id];
                if (!snap || typeof snap !== 'object') return;
                const docId = String(snap.docId || '').trim();
                if (!docId || !docIdSet.has(docId)) return;
                if (state.flatTasks?.[id]) return;
                const snapHeadingLevel = String(snap.headingLevel || '').trim();
                const useSnapHeading = snapHeadingLevel ? (snapHeadingLevel === headingLevel) : (headingLevel === 'h2');
                pushDocTask({
                    id: String(id || '').trim(),
                    content: String(snap.content || '').trim() || __tmT("kernel.noContent"),
                    root_id: docId,
                    docId,
                    parentTaskId: String(snap.parentTaskId || '').trim(),
                    h2: useSnapHeading ? String(snap.h2 || '').trim() : '',
                    h2Id: useSnapHeading ? String(snap.h2Id || '').trim() : '',
                    h2Path: useSnapHeading ? String(snap.h2Path || '').trim() : '',
                    h2Sort: useSnapHeading ? Number(snap.h2Sort) : Number.NaN,
                    h2Created: useSnapHeading ? String(snap.h2Created || '').trim() : '',
                    h2Rank: useSnapHeading ? Number(snap.h2Rank) : Number.NaN,
                    startDate: String(snap.startDate || '').trim(),
                    completionTime: String(snap.completionTime || '').trim(),
                    dateMode: snap.dateMode,
                    done: !!snap.done,
                    __tmGhost: true,
                });
            });
            Object.keys(placedMap).forEach((taskId) => {
                const id = String(taskId || '').trim();
                if (!id || !placedMap[id]) return;
                if (isGlobalBoardMode && globalWhiteboardTaskMap.has(id)) {
                    pushDocTask(globalWhiteboardTaskMap.get(id));
                    return;
                }
                if (state.flatTasks?.[id]) {
                    pushDocTask(state.flatTasks[id]);
                    return;
                }
                const snap = snapMap[id];
                if (!snap || typeof snap !== 'object') return;
                const snapHeadingLevel = String(snap.headingLevel || '').trim();
                const useSnapHeading = snapHeadingLevel ? (snapHeadingLevel === headingLevel) : (headingLevel === 'h2');
                pushDocTask({
                    id,
                    content: String(snap.content || '').trim() || __tmT("kernel.noContent"),
                    root_id: String(snap.docId || '').trim(),
                    docId: String(snap.docId || '').trim(),
                    parentTaskId: String(snap.parentTaskId || '').trim(),
                    h2: useSnapHeading ? String(snap.h2 || '').trim() : '',
                    h2Id: useSnapHeading ? String(snap.h2Id || '').trim() : '',
                    h2Path: useSnapHeading ? String(snap.h2Path || '').trim() : '',
                    h2Sort: useSnapHeading ? Number(snap.h2Sort) : Number.NaN,
                    h2Created: useSnapHeading ? String(snap.h2Created || '').trim() : '',
                    h2Rank: useSnapHeading ? Number(snap.h2Rank) : Number.NaN,
                    startDate: String(snap.startDate || '').trim(),
                    completionTime: String(snap.completionTime || '').trim(),
                    dateMode: snap.dateMode,
                    done: !!snap.done,
                    __tmGhost: true,
                });
            });
            Object.keys(placedMap).forEach((id) => {
                const tid = String(id || '').trim();
                if (tid) return;
                delete placedMap[id];
                placedDirty = true;
            });
            if (state.whiteboardSelectedTaskId) {
                const selId = String(state.whiteboardSelectedTaskId || '').trim();
                // 子任务通常不会单独标记为 placed，不应因此丢失选中；仅在任务不存在时清理选中态
                if (selId && !state.flatTasks?.[selId] && !snapMap?.[selId] && !globalWhiteboardTaskMap.has(selId)) {
                    state.whiteboardSelectedTaskId = '';
                }
            }
            // 不在这里按完成状态强制清空选中，避免点击已完成卡片后选中态立即丢失。
            // 仅当任务真实不存在时（见上方分支）才清理选中态。

            const allView = isAllTabsView;
            if (allView && allTabsLayoutMode === 'stream') {
                const streamGroupMode = __tmGetDisplayGroupModeValue();
                const useSemanticGroups = ['time', 'quadrant', 'task', 'headingName'].includes(streamGroupMode);
                const streamDocIds = selectedDocIds.slice();
                const streamDocIdSet = new Set(streamDocIds);
                const streamByDoc = new Map();
                filtered.forEach((task) => {
                    if (!task || typeof task !== 'object') return;
                    const docId = String(task?.root_id || task?.docId || '').trim();
                    const id = String(task?.id || '').trim();
                    if (!docId || !id || !streamDocIdSet.has(docId)) return;
                    __tmIndexWhiteboardDocTask(streamByDoc, docId, id, task);
                });
                const alwaysVisibleHeadingDocIds = new Set(alwaysVisibleHeadingTasks
                    .map((task) => String(task?.root_id || task?.docId || '').trim())
                    .filter(Boolean));
                const visibleDocIds0 = streamDocIds.filter((docId) => {
                    const did = String(docId || '').trim();
                    return streamByDoc.has(did) || alwaysVisibleHeadingDocIds.has(did);
                });
                const orderedVisibleDocIds = __tmGetWhiteboardAllTabsOrderedDocIds(whiteboardScope.boardKey, visibleDocIds0);
                state.whiteboardAllTabsVisibleDocIds = orderedVisibleDocIds.slice();
                state.whiteboardAllTabsBaseDocIds = selectedDocIds.slice();
                if (!orderedVisibleDocIds.includes(String(state.whiteboardAllTabsDocDragId || '').trim())) {
                    state.whiteboardAllTabsDocDragId = '';
                }
                const streamCards = useSemanticGroups
                    ? __tmBuildWhiteboardStreamGroupCards(
                        filtered.filter((task) => streamDocIdSet.has(String(task?.root_id || task?.docId || '').trim())),
                        streamGroupMode,
                        isDark
                    )
                    : orderedVisibleDocIds.map((docId) => ({ docId, tasks: Array.from(streamByDoc.get(docId)?.values() || []) }));
                const streamGap = isMobile ? 10 : 16;
                const streamMinCardWidth = Math.max(220, Math.min(520, Number(SettingsStore.data.whiteboardAllTabsCardMinWidth) || 320));
                const mobileTwoCols = SettingsStore.data.whiteboardStreamMobileTwoColumns !== false;
                const modalWidth = Math.round(Number(state.modal?.getBoundingClientRect?.().width) || Number(state.modal?.clientWidth) || 0);
                const bodyWidth = Math.max(320, modalWidth || Number(window.innerWidth) || 1280);
                const availableWidth = Math.max(isMobile ? 280 : 220, bodyWidth - (isMobile ? 20 : 40));
                const colCount = Math.max(
                    1,
                    Math.min(
                        4,
                        streamCards.length || 1,
                        isMobile
                            ? (mobileTwoCols ? 2 : 1)
                            : Math.max(1, Math.floor((availableWidth + streamGap) / (streamMinCardWidth + streamGap)))
                    )
                );
                const showMobileStreamDocCount = !(isMobile && colCount >= 2);
                const cols = Array.from({ length: colCount }, () => ({ score: 0, items: [] }));
                streamCards.forEach((card, idx) => {
                    const docId = String(card.docId || '');
                    const groupKey = useSemanticGroups
                        ? `wb_stream_${streamGroupMode}_${encodeURIComponent(whiteboardScope.boardKey)}_${card.pinned ? 'pinned' : `group_${encodeURIComponent(card.key)}`}`.replace(/'/g, '%27')
                        : '';
                    const groupCollapsed = useSemanticGroups && state.collapsedGroups?.has(groupKey);
                    const docTasks = card.tasks.slice();
                    const alwaysVisibleDocHeadingTasks = useSemanticGroups ? [] : __tmGetAlwaysVisibleTaskDocHeadingTasks(docId);
                    const headingOrderSource = docTasks.concat(alwaysVisibleDocHeadingTasks);
                    const taskById = new Map(docTasks.map((task) => [String(task?.id || '').trim(), task]).filter(([id]) => !!id));
                    const childMap = new Map();
                    const orderById = new Map(docTasks.map((task, order) => [String(task?.id || '').trim(), order]));
                    docTasks.forEach((task) => {
                        const tid = String(task?.id || '').trim();
                        const pid = String(task?.parentTaskId || '').trim();
                        if (!tid || !pid || !taskById.has(pid)) return;
                        if (!childMap.has(pid)) childMap.set(pid, []);
                        childMap.get(pid).push(tid);
                    });
                    childMap.forEach((ids) => ids.sort((a, b) => (orderById.get(a) ?? 999999) - (orderById.get(b) ?? 999999)));
                    const rootTasks = docTasks.filter((task) => {
                        const tid = String(task?.id || '').trim();
                        if (!tid) return false;
                        const parentId = String(task?.parentTaskId || '').trim();
                        return !parentId || !taskById.has(parentId);
                    });
                    const rootSplit = __tmSplitTasksByDoneState(rootTasks);
                    if (useSemanticGroups && SettingsStore.data.pinTasksWithinGroups === true) {
                        __tmSortPinnedTasksFirst(rootSplit.active, (a, b) => (orderById.get(String(a?.id)) ?? 999999) - (orderById.get(String(b?.id)) ?? 999999));
                    }
                    const rootIds = rootSplit.active
                        .map((task) => String(task?.id || '').trim())
                        .filter(Boolean);
                    const getTaskDocOrder = (task) => orderById.get(String(task?.id || '').trim()) ?? 999999;
                    const completedRootTasks = rootSplit.done
                        .slice()
                        .sort((a, b) => __tmCompareCompletedTasksRecentFirst(a, b, (x, y) => getTaskDocOrder(x) - getTaskDocOrder(y)));
                    const completedRootIds = completedRootTasks
                        .map((task) => String(task?.id || '').trim())
                        .filter(Boolean);
                    const useDocH2Subgroup = !useSemanticGroups && enableDocH2Subgroup && __tmDocHasAnyHeading(docId, headingOrderSource);
                    const headingBuckets = useDocH2Subgroup ? __tmBuildDocHeadingBuckets(headingOrderSource, noHeadingLabel) : [];
                    const alwaysVisibleHeadingBucketKeys = new Set(alwaysVisibleDocHeadingTasks
                        .map((task) => String(__tmGetDocHeadingBucket(task, noHeadingLabel)?.key || '').trim())
                        .filter(Boolean));
                    const rootIdsByHeading = new Map();
                    const headingCountMap = new Map();
                    if (useDocH2Subgroup) {
                        rootIds.forEach((tid) => {
                            const task = taskById.get(tid);
                            const bucket = __tmGetDocHeadingBucket(task, noHeadingLabel);
                            const key = String(bucket?.key || '').trim() || `label:${noHeadingLabel}`;
                            if (!rootIdsByHeading.has(key)) rootIdsByHeading.set(key, []);
                            rootIdsByHeading.get(key).push(tid);
                        });
                        const countActiveTreeTask = (tid) => {
                            const task = taskById.get(String(tid || '').trim());
                            if (!task) return;
                            const bucket = __tmGetDocHeadingBucket(task, noHeadingLabel);
                            const key = String(bucket?.key || '').trim();
                            if (key) headingCountMap.set(key, (headingCountMap.get(key) || 0) + 1);
                            (childMap.get(String(task?.id || '').trim()) || []).forEach(countActiveTreeTask);
                        };
                        rootIds.forEach(countActiveTreeTask);
                    }
                    const renderTaskTree = (taskId, inheritedHideCompleted = false, depth = 0, inCompletedRootGroup = false) => {
                        const task = taskById.get(String(taskId || '').trim());
                        if (!task) return '';
                        const tid = String(task?.id || '').trim();
                        const hideCompletedDescendants = __tmResolveHideCompletedDescendantsFlag(task, inheritedHideCompleted);
                        const childIds = (childMap.get(tid) || []).filter((id) => {
                            const cid = String(id || '').trim();
                            const childTask = taskById.get(cid);
                            return !!cid && !!childTask && __tmShouldKeepChildTaskVisible(task, childTask, inheritedHideCompleted);
                        });
                        const collapsed = childIds.length ? __tmKanbanGetCollapsedSet().has(tid) : false;
                        const content = String(task?.content || '').trim() || __tmT("kernel.noContent");
                        const toggleHtml = childIds.length
                            ? `<button class="tm-kanban-toggle" onclick="tmWhiteboardToggleTaskCollapse('${escSq(tid)}', event)" title="${collapsed ? __tmT("calendar.expandSubtasks") : __tmT("calendar.collapseSubtasks")}"><svg class="tm-tree-toggle-icon" viewBox="0 0 16 16" width="10" height="10" style="transform:translate(-50%, -50%) rotate(${collapsed ? '0deg' : '90deg'});"><path d="M4.75 3.25l6.5 4.75-6.5 4.75" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
                            : '';
                        const childrenHtml = childIds.length && !collapsed
                            ? `<div class="tm-whiteboard-stream-children"><div class="tm-whiteboard-stream-subtasks">${childIds.map((id) => renderTaskTree(id, hideCompletedDescendants, depth + 1, inCompletedRootGroup)).join('')}</div></div>`
                            : '';
                        const multiSelectCls = __tmIsTaskMultiSelected(tid) ? ' tm-task-row--multi-selected' : '';
                        const parentTaskTitleCls = depth === 0 ? ' tm-parent-task-title' : '';
                        const completedTodayBadgeHtml = __tmRenderCompletedTodayBadge(task, {
                            todayKey,
                            inCompletedRootGroup: inCompletedRootGroup === true,
                        });
                        const sourceDocId = String(task?.root_id || task?.docId || '').trim();
                        const sourceDocHtml = useSemanticGroups && depth === 0 && sourceDocId
                            ? `<button type="button" class="tm-whiteboard-stream-task-doc" title="${esc(docNameById.get(sourceDocId) || __tmT("task.openDocument"))}" aria-label="${esc(__tmT("task.openDocument2", { value1: docNameById.get(sourceDocId) || __tmT("task.unknownDocument") }))}" onclick="event.preventDefault();event.stopPropagation();tmOpenDocById('${escSq(sourceDocId)}');">${__tmRenderDocIcon(sourceDocId, { fallbackText: '📄', size: 12 })}</button>`
                            : '';
                        return `
                            <div class="tm-whiteboard-stream-task-node" data-task-id="${esc(tid)}" data-id="${esc(tid)}">
                                <div class="tm-whiteboard-stream-task">
                                    <div class="tm-whiteboard-stream-task-head${multiSelectCls}" data-task-id="${esc(tid)}"${globalThis.__tmTaskBackgroundAttrs(task, tid)} data-id="${esc(tid)}" draggable="true" ondragstart="tmDragTaskStart(event, '${escSq(tid)}')" ondragend="tmDragTaskEnd(event)" oncontextmenu="tmShowTaskContextMenu(event, '${escSq(tid)}')" onclick="tmWhiteboardStreamTaskHeadClick('${escSq(tid)}', event)">
                                        ${__tmRenderTaskCheckboxWrap(tid, task, { checked: __tmIsTaskClosedForDisplay(task), stopMouseDown: true, stopPointerDown: true, stopClick: true, title: __tmT("task.completionStatus"), onchange: `tmWhiteboardSetDone('${escSq(tid)}', this.checked, event)` })}
                                        <span class="tm-whiteboard-stream-task-title${parentTaskTitleCls}${__tmIsTaskClosedForDisplay(task) ? ' tm-task-done' : ''}" onpointerdown="tmWhiteboardStreamTaskTitlePointerDown(event)" onmousedown="tmWhiteboardStreamTaskTitleMouseDown(event)" onclick="tmWhiteboardStreamTaskTitleClick('${escSq(tid)}', event)"${__tmBuildTooltipAttrs(API.getTaskTitlePresentation(task?.markdown, content || __tmT("kernel.noContent")).text, { side: 'bottom', ariaLabel: false })} style="${__tmBuildTaskTitleOpacityStyle(task, null, titleStyleBatch)}">${API.renderTaskContentHtml(task?.markdown, content)}${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${completedTodayBadgeHtml}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}</span>
                                        ${sourceDocHtml}
                                        ${toggleHtml}
                                    </div>
                                </div>
                                ${childrenHtml}
                            </div>
                        `;
                    };
                    const renderCompletedRootGroup = () => {
                        if (!completedRootIds.length) return '';
                        const doneGroupKey = __tmBuildCompletedRootGroupKey(`whiteboard-stream:${useSemanticGroups ? groupKey : docId}`);
                        const doneCollapsed = __tmIsCompletedRootGroupCollapsed(doneGroupKey);
                        const renderCompletedGroups = (groups) => groups.map((group) => {
                            const collapsed = state.collapsedGroups?.has(group.key) === true;
                            const label = group.kind === 'done-doc' ? __tmRenderDocGroupLabel(group.docId, group.label)
                                : (group.kind === 'done-h2' ? __tmRenderHeadingLevelIconLabel(group.label, group.headingLevel) : esc(group.label));
                            const body = group.groups ? renderCompletedGroups(group.groups)
                                : group.items.map((task) => renderTaskTree(task.id, false, 0, true)).join('');
                            return `<div class="tm-whiteboard-stream-heading" data-group-key="${esc(group.key)}" onclick="tmToggleGroupCollapse('${escSq(group.key)}', event)"><div class="tm-whiteboard-stream-heading-main"><span class="tm-group-toggle${collapsed ? ' tm-group-toggle--collapsed' : ''}">${__tmRenderToggleIcon(16, collapsed ? 0 : 90, 'tm-group-toggle-icon')}</span><span class="tm-whiteboard-stream-heading-label">${label}</span></div><span class="tm-badge tm-badge--count">${group.count}</span></div>${collapsed ? '' : body}`;
                        }).join('');
                        const completedGroups = __tmBuildCompletedTaskGroups(completedRootTasks, {
                            parentKey: doneGroupKey, aggregate: useSemanticGroups,
                            fallbackCompare: (a, b) => getTaskDocOrder(a) - getTaskDocOrder(b),
                        });
                        return `
                            <div class="tm-whiteboard-stream-heading tm-whiteboard-stream-heading--done" onclick="tmToggleGroupCollapse('${escSq(doneGroupKey)}', event)">
                                <div class="tm-whiteboard-stream-heading-main">
                                    <span class="tm-group-toggle${doneCollapsed ? ' tm-group-toggle--collapsed' : ''}" style="cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:16px;">${__tmRenderToggleIcon(16, doneCollapsed ? 0 : 90, 'tm-group-toggle-icon')}</span>
                                    <span class="tm-whiteboard-stream-heading-label" style="color:var(--tm-secondary-text);">${__tmT("calendar.completedTasks")}</span>
                                </div>
                                <span class="tm-badge tm-badge--count">${completedRootIds.length}</span>
                            </div>
                            ${doneCollapsed ? '' : renderCompletedGroups(completedGroups)}
                        `;
                    };
                    const headingSectionsHtml = useDocH2Subgroup
                        ? headingBuckets.map((bucket) => {
                            const key = String(bucket?.key || '').trim();
                            const rootIdsInBucket = (rootIdsByHeading.get(key) || []).slice().sort((a, b) => (orderById.get(a) ?? 999999) - (orderById.get(b) ?? 999999));
                            if (!rootIdsInBucket.length && !alwaysVisibleHeadingBucketKeys.has(key)) return '';
                            const groupKey = `wb_stream_h2_${docId}_${key}`;
                            const groupCollapsed = state.collapsedGroups?.has(groupKey);
                            const headingCount = Number(headingCountMap.get(key) || rootIdsInBucket.length);
                            return `
                                <div class="tm-whiteboard-stream-heading" onclick="tmToggleGroupCollapse('${escSq(groupKey)}', event)">
                                    <div class="tm-whiteboard-stream-heading-main">
                                        <span class="tm-group-toggle" style="cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:16px;"><svg class="tm-group-toggle-icon" viewBox="0 0 16 16" width="16" height="16" style="transform:${groupCollapsed ? 'rotate(0deg)' : 'rotate(90deg)'};"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                                        <span class="tm-whiteboard-stream-heading-label">${esc(String(bucket?.label || noHeadingLabel).trim() || noHeadingLabel)}</span>
                                    </div>
                                    <span class="tm-badge tm-badge--count">${headingCount}</span>
                                </div>
                                ${groupCollapsed ? '' : rootIdsInBucket.map((id) => renderTaskTree(id)).join('')}
                            `;
                        }).join('')
                        : rootIds.map((id) => renderTaskTree(id)).join('');
                    const streamSectionsHtml = groupCollapsed ? '' : `${headingSectionsHtml}${renderCompletedRootGroup()}`;
                    const docAccent = useSemanticGroups ? card.color : (__tmGetDocColorHex(docId, isDark) || 'var(--tm-primary-color)');
                    const docHeadBg = (() => {
                        const rgba = __tmParseCssColorToRgba(String(docAccent || '').trim());
                        if (!rgba) return '';
                        const a = isDark ? 0.30 : 0.20;
                        return `rgba(${Math.round(rgba.r)}, ${Math.round(rgba.g)}, ${Math.round(rgba.b)}, ${a})`;
                    })();
                    const semanticHeaderHtml = useSemanticGroups ? `
                        <header class="tm-whiteboard-stream-doc-head">
                            <button type="button" class="tm-whiteboard-stream-group-toggle tm-whiteboard-stream-doc-meta" aria-expanded="${!groupCollapsed}" onclick="tmToggleGroupCollapse('${escSq(groupKey)}', event)">
                                <span class="tm-group-toggle${groupCollapsed ? ' tm-group-toggle--collapsed' : ''}">${__tmRenderToggleIcon(16, groupCollapsed ? 0 : 90, 'tm-group-toggle-icon')}</span>
                                ${card.pinned ? __tmRenderInlineIcon('pin') : ''}
                                <span class="tm-whiteboard-stream-doc-title" title="${esc(card.label)}">${card.labelHtml || esc(card.label)}</span>
                                ${showMobileStreamDocCount ? `<span class="tm-badge tm-badge--count">${rootIds.length + completedRootIds.length}</span>` : ''}
                            </button>
                        </header>` : '';
                    const cardAttrs = useSemanticGroups
                        ? `data-group-key="${esc(groupKey)}" data-group-mode="${esc(streamGroupMode)}"`
                        : `data-doc-id="${esc(docId)}" data-doc-order="${idx}" ondragover="tmWhiteboardAllTabsDocDragOver(event, '${escSq(docId)}')" ondrop="tmWhiteboardAllTabsDocDrop(event, '${escSq(docId)}')"`;
                    const docHtml = `
                        <section class="tm-whiteboard-stream-doc${useSemanticGroups ? ' tm-whiteboard-stream-doc--group' : ''}" ${cardAttrs} style="--tm-whiteboard-stream-doc-accent:${docAccent};--tm-whiteboard-stream-doc-title-color:${docAccent};${docHeadBg ? `--tm-whiteboard-stream-doc-head-bg:${docHeadBg};` : ''}">
                            ${semanticHeaderHtml || `
                            <header class="tm-whiteboard-stream-doc-head">
                                <div class="tm-whiteboard-stream-doc-meta">
                                    ${__tmRenderDocIcon(docId, { fallbackText: '📄', className: 'tm-whiteboard-stream-doc-icon', size: 14 })}
                                    <span class="tm-whiteboard-stream-doc-title" onclick="event.preventDefault(); event.stopPropagation(); tmOpenDocById('${escSq(docId)}');" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.openDocument")}">${API.renderTaskContentHtml('', docNameById.get(docId) || __tmT("task.unknownDocument"))}</span>
                                    ${showMobileStreamDocCount ? `<span class="tm-badge tm-badge--count">${docTasks.length}</span>` : ''}
                                </div>
                                <div class="tm-whiteboard-stream-doc-actions" onclick="event.stopPropagation()">
                                    <button class="tm-group-create-btn tm-whiteboard-stream-doc-add-btn"
                                            type="button"
                                            title="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                            aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                            onpointerdown="event.stopPropagation()"
                                            onclick="event.preventDefault(); event.stopPropagation(); tmQuickAddOpenForDoc('${escSq(docId)}');">
                                        ${__tmRenderLucideIcon('plus')}
                                    </button>
                                    <span class="tm-whiteboard-stream-doc-grip" draggable="true" ondragstart="tmWhiteboardAllTabsDocDragStart(event, '${escSq(docId)}')" ondragend="tmWhiteboardAllTabsDocDragEnd(event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToReorderDocumentCards")}">⋮⋮</span>
                                </div>
                            </header>
                            `}
                            <div class="tm-whiteboard-stream-doc-list"${groupCollapsed ? ' hidden' : ''}>
                                ${streamSectionsHtml || (groupCollapsed ? '' : `<div class="tm-whiteboard-stream-empty">${__tmT("task.noTasksInTheCurrent", { value1: useSemanticGroups ? __tmT("task.group") : __tmT("kernel.documents") })}</div>`)}
                            </div>
                        </section>
                    `;
                    const estHeight = groupCollapsed ? 48 : 86 + docTasks.length * 38 + (useDocH2Subgroup ? headingBuckets.length * 26 : 0);
                    let colIndex = 0;
                    for (let i = 1; i < cols.length; i++) {
                        if (cols[i].score < cols[colIndex].score) colIndex = i;
                    }
                    cols[colIndex].score += estHeight;
                    cols[colIndex].items.push(docHtml);
                });
                const streamColsHtml = cols.map((col) => `<div class="tm-whiteboard-stream-col">${col.items.join('') || ''}</div>`).join('');
                return `
                    <div class="tm-body tm-body--whiteboard tm-body--whiteboard-stream${bodyAnimClass}" id="tmWhiteboardBody" data-tm-whiteboard-background="${whiteboardBackground}">
                        ${streamCards.length
                            ? `<div class="tm-whiteboard-stream" style="--tm-whiteboard-stream-gap:${streamGap}px;">${streamColsHtml}</div>`
                            : `<div class="tm-whiteboard-stream-empty">${__tmT("task.noTasksAvailableForTheCardStream")}</div>`}
                    </div>
                `;
            }

            const ensureNodePos = (task, docId, idx) => {
                const id = String(task?.id || '').trim();
                const did = String(docId || '').trim();
                if (!id || !did) return { x: 24, y: 56 };
                const existing = posMap[id];
                if (existing && typeof existing === 'object' && String(existing.docId || '').trim() === did) {
                    const ex = Number(existing.x);
                    const ey = Number(existing.y);
                    if (Number.isFinite(ex) && Number.isFinite(ey)) return { x: ex, y: ey };
                }
                const x = 24 + (Number(idx) % 10) * 300;
                const y = 56 + Math.floor(Number(idx) / 10) * 220;
                posMap[id] = { docId: did, x, y, updatedAt: String(Date.now()) };
                posDirty = true;
                return { x, y };
            };

            const globalCanvasDocId = '__tm_global_whiteboard__';
            const renderDocIds = isGlobalBoardMode ? [globalCanvasDocId] : selectedDocIds;
            const placedByDoc = new Map();
            Object.keys(placedMap).forEach((id) => {
                if (!placedMap[id]) return;
                const docId = isGlobalBoardMode ? globalCanvasDocId : String(posMap[id]?.docId || '').trim();
                if (!docId) return;
                if (!placedByDoc.has(docId)) placedByDoc.set(docId, []);
                placedByDoc.get(docId).push(id);
            });
            const docsHtml = renderDocIds.map((docIdRaw) => {
                const docId = String(docIdRaw || '').trim();
                if (!docId) return '';
                const isGlobalCanvasDoc = isGlobalBoardMode && docId === globalCanvasDocId;
                const sourceDocIdsForCanvas = isGlobalCanvasDoc ? globalCanvasSourceDocIds : [docId];
                const sourceDocSetForCanvas = new Set(sourceDocIdsForCanvas.map((id) => String(id || '').trim()).filter(Boolean));
                const docTasks0 = sourceDocIdsForCanvas
                    .flatMap((did) => Array.from(byDoc.get(did)?.values() || []))
                    .sort((a, b) => getOrder(a?.id) - getOrder(b?.id));
                const seenDocTask = new Set();
                const docTasks = docTasks0.filter((t) => {
                    const id = String(t?.id || '').trim();
                    if (!id || seenDocTask.has(id)) return false;
                    seenDocTask.add(id);
                    return true;
                });
                (placedByDoc.get(docId) || []).forEach((taskId) => {
                    const tid = String(taskId || '').trim();
                    if (!tid || !placedMap[tid] || (!isGlobalCanvasDoc && seenDocTask.has(tid))) return;
                    const pos = posMap?.[tid];
                    const posDocId = String(pos?.docId || '').trim();
                    const taskObj = isGlobalCanvasDoc ? globalWhiteboardTaskMap.get(tid) : (state.flatTasks?.[tid] || (snapMap?.[tid] ? {
                        id: tid,
                        content: String(snapMap[tid]?.content || '').trim() || __tmT("kernel.noContent"),
                        root_id: String(snapMap[tid]?.docId || '').trim(),
                        docId: String(snapMap[tid]?.docId || '').trim(),
                        parentTaskId: String(snapMap[tid]?.parentTaskId || '').trim(),
                        h2: String(snapMap[tid]?.h2 || '').trim(),
                        h2Id: String(snapMap[tid]?.h2Id || '').trim(),
                        startDate: String(snapMap[tid]?.startDate || '').trim(),
                        completionTime: String(snapMap[tid]?.completionTime || '').trim(),
                        dateMode: snapMap[tid]?.dateMode,
                        done: !!snapMap[tid]?.done,
                        __tmGhost: true,
                    } : null));
                    if (!taskObj || globalThis.__tmProjectVisibility?.isTaskHidden(taskObj, globalWhiteboardTaskMap)) return;
                    const taskDocId = String(taskObj?.root_id || taskObj?.docId || posDocId).trim();
                    if (__tmIsInboxHiddenFromAllTab(taskDocId)) return;
                    let effectivePosDocId = posDocId;
                    if (isGlobalCanvasDoc && taskDocId && pos && typeof pos === 'object' && taskDocId !== posDocId) {
                        posMap[tid] = {
                            ...pos,
                            docId: taskDocId,
                            updatedAt: String(Date.now()),
                        };
                        effectivePosDocId = taskDocId;
                        posDirty = true;
                    }
                    if (!effectivePosDocId || (!isGlobalCanvasDoc && effectivePosDocId !== docId)) return;
                    if (seenDocTask.has(tid)) return;
                    seenDocTask.add(tid);
                    docTasks.push(taskObj);
                });
                const taskById = new Map(docTasks.map(t => [String(t?.id || '').trim(), t]).filter(([k]) => !!k));
                const childMap = new Map();
                docTasks.forEach((t) => {
                    const id = String(t?.id || '').trim();
                    const pid = String(t?.parentTaskId || '').trim();
                    if (!id || !pid || !taskById.has(pid) || isDetachedTask(id)) return;
                    if (!childMap.has(pid)) childMap.set(pid, []);
                    childMap.get(pid).push(id);
                });
                childMap.forEach((arr) => arr.sort((a, b) => getOrder(a) - getOrder(b)));
                const rootIds = docTasks
                    .map(t => String(t?.id || '').trim())
                    .filter((id) => {
                        if (!id || !placedMap[id]) return false;
                        const t = taskById.get(id);
                        if (!t) return false;
                        const pid = String(t?.parentTaskId || '').trim();
                        if (isDetachedTask(id)) return true;
                        return !pid || !taskById.has(pid) || !placedMap[pid];
                    })
                    .sort((a, b) => getOrder(a) - getOrder(b));
                const rootSet = new Set(rootIds);
                const links = isGlobalCanvasDoc ? [] : __tmGetAllTaskLinks({ docId, includeAuto: true });
                const manualNodeLinks = isGlobalCanvasDoc && typeof __tmGetWhiteboardGlobalTaskLinks === 'function'
                    ? __tmGetWhiteboardGlobalTaskLinks(globalWhiteboardGroupId)
                    : __tmGetAllTaskLinks({ docId, includeAuto: false });
                const dependencyAffectedTaskIds = typeof __tmBuildWhiteboardDependencyAffectedTaskIdSet === 'function'
                    ? __tmBuildWhiteboardDependencyAffectedTaskIdSet(docTasks, manualNodeLinks, todayKey)
                    : new Set();
                const linkedTaskIdSet = new Set();
                const linkedTaskAnchorMap = new Map();
                manualNodeLinks.forEach((link) => {
                    const fromId = String(link?.from || '').trim();
                    const toId = String(link?.to || '').trim();
                    if (fromId) linkedTaskIdSet.add(fromId);
                    if (toId) linkedTaskIdSet.add(toId);
                    if (fromId) {
                        if (!linkedTaskAnchorMap.has(fromId)) linkedTaskAnchorMap.set(fromId, new Set());
                        linkedTaskAnchorMap.get(fromId).add(String(link?.fromAnchor || '').trim().toLowerCase() === 'bottom' ? 'bottom' : 'right');
                    }
                    if (toId) {
                        if (!linkedTaskAnchorMap.has(toId)) linkedTaskAnchorMap.set(toId, new Set());
                        linkedTaskAnchorMap.get(toId).add(String(link?.toAnchor || '').trim().toLowerCase() === 'top' ? 'top' : 'left');
                    }
                });
                const linkedDescendantParentInIdSet = new Set();
                const linkedDescendantParentOutIdSet = new Set();
                const markLinkedDescendantParents = (taskId, targetSet) => {
                    let currentId = String(taskId || '').trim();
                    const seenParents = new Set();
                    while (currentId && !seenParents.has(currentId)) {
                        seenParents.add(currentId);
                        const taskLike = taskById.get(currentId);
                        const parentId = String(taskLike?.parentTaskId || __tmResolveWhiteboardTaskParentId(currentId) || '').trim();
                        if (!parentId) break;
                        targetSet.add(parentId);
                        currentId = parentId;
                    }
                };
                manualNodeLinks.forEach((link) => {
                    markLinkedDescendantParents(link?.from, linkedDescendantParentOutIdSet);
                    markLinkedDescendantParents(link?.to, linkedDescendantParentInIdSet);
                });
                const orderedRoots = __tmOrderWhiteboardRoots(rootIds, links, getOrder);

                orderedRoots.forEach((id, idx) => {
                    const t = taskById.get(id);
                    const posDocId = isGlobalCanvasDoc ? String(t?.root_id || t?.docId || '').trim() : docId;
                    ensureNodePos(t, posDocId, idx);
                });
                const docNotes = isGlobalCanvasDoc
                    ? notes
                    : notes.filter(n => String(n?.docId || '').trim() === docId);
                const drawingEnabledForCanvas = !allView || isGlobalCanvasDoc;
                const docDrawings = drawingEnabledForCanvas
                    ? (isGlobalCanvasDoc
                        ? drawings
                        : drawings.filter((stroke) => String(stroke?.docId || '').trim() === docId))
                    : [];
                const docFrames = isGlobalCanvasDoc
                    ? frames
                    : frames.filter((frame) => String(frame?.docId || '').trim() === docId);
                const framePlan = (() => {
                    if (!allView || isGlobalCanvasDoc) return { offsetX: 0, offsetY: 0, w: 0, h: 0, empty: false };
                    const CARD_W = 320;
                    const CARD_H = 220;
                    const NOTE_W = 280;
                    const NOTE_H = 120;
                    const PAD = 32;
                    let minX = Infinity;
                    let minY = Infinity;
                    let maxX = -Infinity;
                    let maxY = -Infinity;
                    orderedRoots.forEach((rid) => {
                        const p = posMap[rid];
                        if (!p || String(p?.docId || '').trim() !== docId) return;
                        const x = Number(p.x);
                        const y = Number(p.y);
                        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
                        minX = Math.min(minX, x);
                        minY = Math.min(minY, y);
                        maxX = Math.max(maxX, x + CARD_W);
                        maxY = Math.max(maxY, y + CARD_H);
                    });
                    docNotes.forEach((n, idx) => {
                        const x = Number.isFinite(Number(n?.x)) ? Number(n.x) : 24;
                        const y = Number.isFinite(Number(n?.y)) ? Number(n.y) : (24 + idx * 42);
                        const noteW = __tmIsWhiteboardStickyNote(n)
                            ? (__tmNormalizeWhiteboardNoteWidth(n?.width) || 260)
                            : NOTE_W;
                        const noteH = __tmIsWhiteboardStickyNote(n)
                            ? (__tmNormalizeWhiteboardNoteHeight(n?.height) || 190)
                            : NOTE_H;
                        minX = Math.min(minX, x);
                        minY = Math.min(minY, y);
                        maxX = Math.max(maxX, x + noteW);
                        maxY = Math.max(maxY, y + noteH);
                    });
                    docFrames.forEach((frame) => {
                        const x = Number(frame?.x);
                        const y = Number(frame?.y);
                        const w = Number(frame?.w);
                        const h = Number(frame?.h);
                        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return;
                        minX = Math.min(minX, x);
                        minY = Math.min(minY, y);
                        maxX = Math.max(maxX, x + Math.max(80, w));
                        maxY = Math.max(maxY, y + Math.max(60, h));
                    });
                    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
                        return { offsetX: 0, offsetY: 0, w: 1000, h: 1000, empty: true };
                    }
                    // Always normalize doc-local coordinates to its own frame,
                    // so historical large absolute positions won't inflate frame size.
                    const offsetX = PAD - minX;
                    const offsetY = PAD - minY;
                    const spanW = Math.max(0, maxX - minX);
                    const spanH = Math.max(0, maxY - minY);
                    const w = Math.max(520, Math.ceil(spanW + PAD * 2));
                    const h = Math.max(220, Math.ceil(spanH + PAD * 2));
                    return { offsetX, offsetY, w, h, empty: false };
                })();

                const renderWhiteboardFrame = (frame) => {
                    const frameId = String(frame?.id || '').trim();
                    if (!frameId) return '';
                    const localX = Number.isFinite(Number(frame?.x)) ? Number(frame.x) : 24;
                    const localY = Number.isFinite(Number(frame?.y)) ? Number(frame.y) : 24;
                    const w = Math.max(80, Math.round(Number(frame?.w) || 80));
                    const h = Math.max(60, Math.round(Number(frame?.h) || 60));
                    const fx = Math.round(localX + ((allView && !isGlobalCanvasDoc) ? framePlan.offsetX : 0));
                    const fy = Math.round(localY + ((allView && !isGlobalCanvasDoc) ? framePlan.offsetY : 0));
                    const name = (typeof __tmNormalizeWhiteboardFrameName === 'function')
                        ? __tmNormalizeWhiteboardFrameName(frame?.name)
                        : (String(frame?.name || '').trim() || __tmT("task.group")).slice(0, 48);
                    const backgroundColor = (typeof __tmNormalizeWhiteboardFrameBackgroundColor === 'function')
                        ? __tmNormalizeWhiteboardFrameBackgroundColor(frame?.backgroundColor)
                        : (/^#[0-9a-fA-F]{6}$/.test(String(frame?.backgroundColor || '').trim()) ? String(frame.backgroundColor).trim() : '');
                    const selected = String(state.whiteboardSelectedFrameId || '').trim() === frameId;
                    const frameStyle = `left:${fx}px;top:${fy}px;width:${w}px;height:${h}px;${backgroundColor ? `--tm-whiteboard-frame-bg:${esc(backgroundColor)};` : ''}`;
                    const toolsHtml = selected ? `
                        <div class="tm-whiteboard-frame-tools" onclick="event.stopPropagation()" onpointerdown="event.stopPropagation()" onmousedown="event.stopPropagation()">
                            <input class="tm-whiteboard-frame-name-input" value="${esc(name)}" maxlength="48" onkeydown="tmWhiteboardFrameNameKeyDown(event, '${escSq(frameId)}')" onblur="tmWhiteboardUpdateFrameName('${escSq(frameId)}', this.value, event)" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.groupname")}">
                            <div class="tm-whiteboard-frame-swatches" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.backgroundcolor")}">
                                ${frameColorOptions.map((color) => `<button type="button" class="tm-whiteboard-frame-swatch${backgroundColor.toLowerCase() === color ? ' is-active' : ''}" style="--tm-whiteboard-frame-swatch:${esc(color)};" onclick="tmWhiteboardSetFrameBackground('${escSq(frameId)}', '${escSq(color)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.backgroundcolor")}"></button>`).join('')}
                            </div>
                            <button type="button" class="tm-whiteboard-frame-tool-btn" onclick="tmWhiteboardSetFrameBackground('${escSq(frameId)}', '', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.clearbackground")}">${__tmT("task.clear")}</button>
                            <button type="button" class="tm-whiteboard-frame-tool-btn tm-whiteboard-frame-tool-btn--danger" onclick="tmWhiteboardDeleteFrame('${escSq(frameId)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.deleteFrame")}">${__tmT("common.delete")}</button>
                        </div>
                    ` : '';
                    const resizeHtml = selected
                        ? `<span class="tm-whiteboard-frame-resize tm-whiteboard-frame-resize--nw" onpointerdown="tmWhiteboardFrameResizeStart(event, '${escSq(frameId)}', '${escSq(docId)}', 'nw')" onmousedown="tmWhiteboardFrameResizeStart(event, '${escSq(frameId)}', '${escSq(docId)}', 'nw')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToResizeFrame")}"></span><span class="tm-whiteboard-frame-resize tm-whiteboard-frame-resize--se" onpointerdown="tmWhiteboardFrameResizeStart(event, '${escSq(frameId)}', '${escSq(docId)}', 'se')" onmousedown="tmWhiteboardFrameResizeStart(event, '${escSq(frameId)}', '${escSq(docId)}', 'se')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToResizeFrame")}"></span>`
                        : '';
                    return `<div class="tm-whiteboard-frame${selected ? ' tm-whiteboard-frame--selected' : ''}" data-frame-id="${esc(frameId)}" data-doc-id="${esc(docId)}" data-x="${Math.round(fx)}" data-y="${Math.round(fy)}" data-local-x="${Math.round(localX)}" data-local-y="${Math.round(localY)}" data-w="${w}" data-h="${h}" style="${frameStyle}" onclick="tmWhiteboardSelectFrame('${escSq(frameId)}', event)" onpointerdown="tmWhiteboardFramePointerDown(event, '${escSq(frameId)}', '${escSq(docId)}')" onmousedown="tmWhiteboardFrameMouseDown(event, '${escSq(frameId)}', '${escSq(docId)}')" title="${selected ? __tmT("task.dragTheGroupFrame") : __tmT("task.clickToSelectTheGroupFrameThenMoveIt")}"><div class="tm-whiteboard-frame-title">${esc(name)}</div>${toolsHtml}${resizeHtml}</div>`;
                };

                const renderWhiteboardNote = (n, idx) => {
                    const nid = String(n?.id || '').trim();
                    const nx0 = Number.isFinite(Number(n?.x)) ? Number(n.x) : 24;
                    const ny0 = Number.isFinite(Number(n?.y)) ? Number(n.y) : (24 + idx * 42);
                    const nx = Math.round(nx0 + ((allView && !isGlobalCanvasDoc) ? framePlan.offsetX : 0));
                    const ny = Math.round(ny0 + ((allView && !isGlobalCanvasDoc) ? framePlan.offsetY : 0));
                    const selected = String(state.whiteboardSelectedNoteId || '').trim() === nid;
                    if (__tmIsWhiteboardStickyNote(n)) {
                        const stickyTheme = __tmNormalizeWhiteboardStickyTheme(n?.theme);
                        const stickyTitle = String(n?.title || '').trim();
                        const stickyText = __tmNormalizeRemarkMarkdown(n?.text || '');
                        const stickyWidth = __tmNormalizeWhiteboardNoteWidth(n?.width) || 260;
                        const stickyHeight = __tmNormalizeWhiteboardNoteHeight(n?.height);
                        const stickySizeStyle = `width:${stickyWidth}px;${stickyHeight > 0 ? `height:${stickyHeight}px;` : ''}`;
                        const stickyBodyHtml = stickyText
                            ? __tmRenderRemarkMarkdown(stickyText)
                            : `<div class="tm-whiteboard-sticky-empty">${__tmT("task.doubleClickToEdit")}</div>`;
                        const stickyToolsHtml = selected
                            ? `<div class="tm-whiteboard-note-tools tm-whiteboard-sticky-tools">
                                ${stickyThemeOptions.map((item) => {
                                    const value = String(item?.value || '').trim();
                                    const label = String(item?.label || value).trim();
                                    if (!value) return '';
                                    return `<button class="tm-whiteboard-sticky-swatch tm-whiteboard-sticky-swatch--${esc(value)}${stickyTheme === value ? ' is-active' : ''}" onclick="tmWhiteboardSetStickyTheme('${escSq(nid)}', '${escSq(value)}', event)" title="${esc(label)}"></button>`;
                                }).join('')}
                                <button class="tm-btn tm-btn-info" style="padding:2px 8px;font-size:12px;" onclick="tmWhiteboardEditNote('${escSq(nid)}', '${escSq(docId)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.editstickyNote")}">${__tmT("calendar.edit")}</button>
                                <button class="tm-btn tm-btn-danger" style="padding:2px 8px;font-size:12px;" onclick="tmWhiteboardDeleteNote('${escSq(nid)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.removestickyNote")}">${__tmT("task.remove")}</button>
                            </div>`
                            : '';
                        const stickyResizeHtml = selected ? `<span class="tm-whiteboard-note-width-resize" onmousedown="tmWhiteboardNoteResizeWidthStart(event, '${escSq(nid)}', '${escSq(docId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToResizeStickyNoteWidth")}"></span><span class="tm-whiteboard-note-height-resize" onmousedown="tmWhiteboardNoteResizeHeightStart(event, '${escSq(nid)}', '${escSq(docId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragDownToResizeStickyNoteHeight")}"></span>` : '';
                        return `<div class="tm-whiteboard-note tm-whiteboard-sticky tm-whiteboard-sticky--${esc(stickyTheme)}${selected ? ' tm-whiteboard-note--selected' : ''}" data-note-id="${esc(nid)}" data-note-kind="sticky" data-doc-id="${esc(docId)}" style="position:absolute;left:${nx}px;top:${ny}px;z-index:4;${stickySizeStyle}" onclick="tmWhiteboardNoteClick('${escSq(nid)}', event)" onmousedown="tmWhiteboardNoteMouseDown(event, '${escSq(nid)}', '${escSq(docId)}')" ondblclick="tmWhiteboardEditNote('${escSq(nid)}', '${escSq(docId)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToMoveStickyNoteDoubleClickToEdit")}">${stickyToolsHtml}<div class="tm-whiteboard-sticky-title">${esc(stickyTitle || __tmT("task.stickyNote"))}</div><div class="tm-whiteboard-sticky-body">${stickyBodyHtml}</div>${stickyResizeHtml}</div>`;
                    }
                    const noteColor = __tmNormalizeWhiteboardNoteColor(n?.color) || '';
                    const noteFont = __tmNormalizeWhiteboardNoteFontSize(n?.fontSize);
                    const noteBold = __tmNormalizeWhiteboardNoteBold(n?.bold);
                    const noteWidth = __tmNormalizeWhiteboardNoteWidth(n?.width);
                    const noteStyle = `${noteColor ? `color:${noteColor};` : ''}font-size:${noteFont}px;font-weight:${noteBold ? '700' : '400'};${noteWidth > 0 ? `width:${noteWidth}px;white-space:pre-wrap;overflow-wrap:anywhere;` : 'white-space:pre;overflow-wrap:normal;'}`;
                    const toolsHtml = selected
                        ? `<div class="tm-whiteboard-note-tools">
                            <button class="tm-btn ${noteBold ? 'tm-btn-primary' : 'tm-btn-secondary'}" style="padding:2px 8px;font-size:12px;font-weight:700;" onclick="tmWhiteboardToggleNoteBold('${escSq(nid)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.bold")}">B</button>
                            <button class="tm-btn tm-btn-info" style="padding:2px 6px;font-size:12px;" onclick="tmWhiteboardAdjustNoteFontSize('${escSq(nid)}', -1, event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.decreaseFontSize")}">A-</button>
                            <button class="tm-btn tm-btn-info" style="padding:2px 6px;font-size:12px;" onclick="tmWhiteboardAdjustNoteFontSize('${escSq(nid)}', 1, event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.increaseFontSize")}">A+</button>
                            ${noteColorOptions.map((c) => `<button class="tm-btn" style="padding:0;width:16px;height:14px;min-width:16px;border-radius:50%;background:${c};border:${noteColor === c ? '2px solid var(--tm-primary-color)' : '1px solid var(--tm-border-color)'};" onclick="tmWhiteboardSetNoteColor('${escSq(nid)}', '${escSq(c)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.textcolor")}"></button>`).join('')}
                            <button class="tm-btn tm-btn-danger" style="padding:2px 8px;font-size:12px;" onclick="tmWhiteboardDeleteNote('${escSq(nid)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.removetext")}">${__tmT("task.remove")}</button>
                        </div>`
                        : '';
                    const resizeHtml = selected ? `<span class="tm-whiteboard-note-resize" onmousedown="tmWhiteboardNoteResizeStart(event, '${escSq(nid)}', '${escSq(docId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToResizeText")}"></span><span class="tm-whiteboard-note-width-resize" onmousedown="tmWhiteboardNoteResizeWidthStart(event, '${escSq(nid)}', '${escSq(docId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToResizeTextBoxWidth")}"></span>` : '';
                    return `<div class="tm-whiteboard-note${selected ? ' tm-whiteboard-note--selected' : ''}" data-note-id="${esc(nid)}" data-doc-id="${esc(docId)}" style="position:absolute;left:${nx}px;top:${ny}px;z-index:4;${noteStyle}" onclick="tmWhiteboardNoteClick('${escSq(nid)}', event)" onmousedown="tmWhiteboardNoteMouseDown(event, '${escSq(nid)}', '${escSq(docId)}')" ondblclick="tmWhiteboardEditNote('${escSq(nid)}', '${escSq(docId)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToMoveNoteDoubleClickToEdit")}">${toolsHtml}${esc(String(n?.text || '').trim())}${resizeHtml}</div>`;
                };

                const renderTaskNode = (id, depth = 0, inheritedHideCompleted = false) => {
                    const task = taskById.get(String(id || '').trim());
                    if (!task) return '';
                    const tid = String(task.id || '').trim();
                    const taskDocId = isGlobalCanvasDoc
                        ? (String(task?.root_id || task?.docId || '').trim() || docId)
                        : docId;
                    const hideCompletedDescendants = __tmResolveHideCompletedDescendantsFlag(task, inheritedHideCompleted);
                    const children = (childMap.get(tid) || []).filter((cid) => {
                        const c = String(cid || '').trim();
                        const childTask = taskById.get(c);
                        return !!c && !!childTask && !isDetachedTask(c) && __tmShouldKeepChildTaskVisible(task, childTask, inheritedHideCompleted);
                    });
                    const isFrozen = !!task.__tmGlobalFrozen;
                    const isRetained = !!task.__tmGlobalRetained;
                    const isCollectionOverlay = !!task.__tmGlobalCollectionOverlay;
                    const isGhost = !!task.__tmGhost;
                    const selected = String(state.whiteboardSelectedTaskId || '').trim() === tid;
                    const content = String(task?.content || '').trim();
                    const taskDone = isWhiteboardTaskDone(task);
                    const dateValue = __tmGetTaskCardDateValue(task, 'whiteboard');
                    const dateTxt = dateValue ? __tmFormatTaskCardDateValue(task, 'whiteboard') : '';
                    const childTasks = children.map((cid) => taskById.get(cid)).filter(Boolean);
                    const directChildStats = getWhiteboardDirectChildStats(task, childTasks);
                    const totalChildren = Number(directChildStats.total) || 0;
                    const completedChildren = Number(directChildStats.completed) || 0;
                    const childProgressPercent = totalChildren > 0 ? Math.round((completedChildren / totalChildren) * 100) : 0;
                    const collapsed = totalChildren ? __tmKanbanGetCollapsedSet().has(tid) : false;
                    const hasTaskLinks = linkedTaskIdSet.has(tid);
                    const linkedAnchors = linkedTaskAnchorMap.get(tid) || new Set();
                    const linkDotActiveClass = (anchor) => linkedAnchors.has(anchor) ? ' tm-task-link-dot--linked' : '';
                    const hasVisibleChildren = children.length > 0;
                    const toggleTitle = collapsed ? __tmT("calendar.expandSubtasks") : __tmT("calendar.collapseSubtasks");
                    const toggleIconPathHtml = '<path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
                    const toggleButtonIconHtml = `<svg class="tm-tree-toggle-icon" viewBox="0 0 16 16" width="12" height="12" style="transform:translate(-50%, -50%) rotate(${collapsed ? '0deg' : '90deg'});">${toggleIconPathHtml}</svg>`;
                    const toggleChevronIconHtml = `<svg class="tm-tree-toggle-icon" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12">${toggleIconPathHtml}</svg>`;
                    const toggleHtml = totalChildren
                        ? `<button class="tm-kanban-toggle" onclick="tmWhiteboardToggleTaskCollapse('${escSq(tid)}', event)" title="${toggleTitle}">${toggleButtonIconHtml}</button>`
                        : '';
                    const collapseProxyHasInLinks = collapsed && linkedDescendantParentInIdSet.has(tid);
                    const collapseProxyHasOutLinks = collapsed && linkedDescendantParentOutIdSet.has(tid);
                    const collapseProxyDot = (collapsed && totalChildren)
                        ? `<span class="tm-task-link-dot tm-whiteboard-collapse-proxy-dot tm-whiteboard-collapse-proxy-dot--in${collapseProxyHasInLinks ? ' tm-whiteboard-collapse-proxy-dot--has-links' : ''}" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.collapsedSubtaskInputJunction")}"></span><span class="tm-task-link-dot tm-whiteboard-collapse-proxy-dot tm-whiteboard-collapse-proxy-dot--out${collapseProxyHasOutLinks ? ' tm-whiteboard-collapse-proxy-dot--has-links' : ''}" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.collapsedSubtaskOutputJunction")}"></span>`
                        : '';
                    const verticalLinkDots = depth === 0
                        ? `<span class="tm-task-link-dot tm-task-link-dot--in tm-task-link-dot--top${linkDotActiveClass('top')}${state.whiteboardLinkFromTaskId === tid ? ' tm-task-link-dot--active' : ''}" draggable="true" onpointerdown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" onmousedown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" ondragstart="tmTaskLinkDotDragStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" ondragend="tmTaskLinkDotDragEnd(event)" ondragover="tmTaskLinkDotDragOver(event, '${escSq(tid)}', '${escSq(taskDocId)}')" ondrop="tmTaskLinkDotDrop(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'top')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.connectInput")}"></span><span class="tm-task-link-dot tm-task-link-dot--out tm-task-link-dot--bottom${linkDotActiveClass('bottom')}${state.whiteboardLinkFromTaskId === tid ? ' tm-task-link-dot--active' : ''}" draggable="true" onpointerdown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" onmousedown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" ondragstart="tmTaskLinkDotDragStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" ondragend="tmTaskLinkDotDragEnd(event)" ondragover="tmTaskLinkDotDragOver(event, '${escSq(tid)}', '${escSq(taskDocId)}')" ondrop="tmTaskLinkDotDrop(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'bottom')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.connectOutput")}"></span>`
                        : '';
                    const childrenListHtml = hasVisibleChildren && !collapsed
                        ? children.map(cid => renderTaskNode(cid, depth + 1, hideCompletedDescendants)).join('')
                        : '';
                    const parentCls = totalChildren ? ' tm-whiteboard-node--parent' : '';
                    const linkCls = hasTaskLinks ? ' tm-whiteboard-node--has-links' : '';
                    const taskBackgroundAttrs = globalThis.__tmTaskBackgroundAttrs(task, task.sourceTaskId || task.recurringSourceTaskId || tid);
                    const rootPos = depth === 0 ? (posMap[tid] || { x: 24, y: 56 }) : null;
                    const rootStyle = depth === 0
                        ? (() => {
                            const px = Math.round((Number(rootPos.x) || 24) + ((allView && !isGlobalCanvasDoc) ? framePlan.offsetX : 0));
                            const py = Math.round((Number(rootPos.y) || 56) + ((allView && !isGlobalCanvasDoc) ? framePlan.offsetY : 0));
                            return ` data-x="${px}" data-y="${py}" style="left:${px}px;top:${py}px;"`;
                        })()
                        : '';
                    const nodeMouse = isFrozen ? '' : ` onpointerdown="tmWhiteboardCardPointerDown(event, '${escSq(tid)}', '${escSq(taskDocId)}')" onmousedown="tmWhiteboardCardMouseDown(event, '${escSq(tid)}', '${escSq(taskDocId)}')"`;
                    const nodeContextMenu = isFrozen ? '' : ` oncontextmenu="return tmWhiteboardCardContextMenu(event, '${escSq(tid)}')"`;
                    const selectClick = ` onclick="tmWhiteboardSelectTask('${escSq(tid)}', event)"`;
                    const deleteTitle = isGhost ? __tmT("task.removeTheSnapshotCardAndDeleteItsRecordEntirely") : __tmT("task.removeTheCardAndReturnItToTheSidebar");
                    const parentId = __tmResolveWhiteboardTaskParentId(tid);
                    const parentTask = parentId ? (state.flatTasks?.[parentId] || (snapMap?.[parentId] ? { content: String(snapMap[parentId]?.content || '') } : null)) : null;
                    const parentText = String(parentTask?.content || '').trim();
                    const detachedOrDetachedLike = !!parentId && (
                        isDetachedTask(tid)
                        || (!!placedMap[tid] && !!placedMap[parentId] && rootSet.has(tid))
                    );
                    const remarkHtml = whiteboardCardFields.has('remark') ? __tmRenderTaskCardRemark(task) : '';
                    const multiSelectCls = __tmIsTaskMultiSelected(tid) ? ' tm-task-row--multi-selected' : '';
                    const isTaskOverdue = __tmIsTaskCardDateOverdue(task, todayKey);
                    const hasTaskDate = typeof __tmHasTaskCardDate === 'function'
                        ? __tmHasTaskCardDate(task)
                        : !!String(task?.startDate || task?.start_date || task?.completionTime || task?.completion_time || '').trim();
                    const isDependencyAffected = dependencyAffectedTaskIds.has(tid);
                    const tomatoFocusCls = tomatoFocusTaskId
                        ? (tomatoFocusTaskId === tid ? ' tm-timer-focus' : (tomatoFocusModeEnabled ? ' tm-timer-dim' : ''))
                        : '';
                    const kanbanCardCls = `tm-kanban-card${depth > 0 ? ' tm-kanban-card--sub tm-kanban-subtask-row' : ''}${(depth === 0 && detachedOrDetachedLike) ? ' tm-kanban-card--childroot' : ''}${totalChildren ? ' tm-kanban-card--parent' : ''}${__tmIsTaskClosedForDisplay(task) ? ' tm-kanban-card--done' : ''}${isTaskOverdue ? ' tm-kanban-card--overdue' : ''}${isDependencyAffected ? ' tm-kanban-card--dependency-affected' : ''}${hasTaskDate ? ' tm-kanban-card--has-date' : ''}${remarkHtml ? ' tm-kanban-card--has-remark' : ''}${multiSelectCls}${tomatoFocusCls}`;
                    const frozenCls = isFrozen ? ' tm-whiteboard-card--frozen' : '';
                    const taskClickLinkMode = state.whiteboardClickLinkMode === true && !isFrozen;
                    const clickLinkCls = taskClickLinkMode ? ' tm-whiteboard-node--click-link' : '';
                    const clickLinkSourceCls = taskClickLinkMode && state.whiteboardLinkFromTaskId === tid
                        ? ' tm-whiteboard-node--click-link-source'
                        : '';
                    const cls = depth === 0
                        ? `tm-whiteboard-card tm-whiteboard-node tm-whiteboard-node--root ${kanbanCardCls}${parentCls}${linkCls}${selected ? ' tm-whiteboard-card--selected' : ''}${isGhost ? ' tm-whiteboard-card--ghost' : ''}${frozenCls}${clickLinkCls}${clickLinkSourceCls}`
                        : `tm-whiteboard-subcard tm-whiteboard-node tm-whiteboard-node--sub ${kanbanCardCls}${parentCls}${linkCls}${selected ? ' tm-whiteboard-card--selected' : ''}${frozenCls}${clickLinkCls}${clickLinkSourceCls}`;
                    const canMoveBack = selected && !!parentId && detachedOrDetachedLike;
                    const toolsHtml = selected && !isFrozen ? `
                        <div class="tm-whiteboard-card-tools">
                            ${__tmBuildWhiteboardTraversalButtonHtml(tid)}
                            <button class="tm-btn tm-btn-danger" style="padding:2px 8px;font-size:12px;" onclick="tmWhiteboardDeleteCard('${escSq(tid)}', '${escSq(taskDocId)}', event)" title="${esc(deleteTitle)}">${__tmT("task.remove")}</button>
                            ${canMoveBack ? `<button class="tm-btn tm-btn-info" style="padding:2px 8px;font-size:12px;" onclick="tmWhiteboardMoveBackToParent('${escSq(tid)}', '${escSq(taskDocId)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.moveBackToParentTask")}">${__tmT("task.moveBackToParentTask")}</button>` : ''}
                        </div>
                    ` : '';
                    const ghostTip = isFrozen
                        ? `<span class="tm-whiteboard-frozen-indicator" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.theTaskLeftTheCurrentGroupKeepingItsContent")}">${__tmRenderLucideIcon('lock', '', { size: 12 })}<span>${__tmT("task.frozen")}</span></span>`
                        : (isGhost ? `<span class="tm-kanban-chip tm-kanban-chip--muted" style="cursor:default;">${__tmT("task.snapshot")}</span>` : '');
                    const opt = __tmResolveTaskStatusDisplayOption(task, statusOptions, {
                        fallbackColor: taskDone ? '#9e9e9e' : '#757575',
                        fallbackName: taskDone ? __tmT("quickbar.done") : (todoOpt?.name || __tmT("homepage.toDo")),
                    });
                    const editableMeta = !isGhost && !isCollectionOverlay;
                    const statusChipStyle = __tmBuildStatusChipStyle(opt.color || '#757575');
                    let statusChip = '';
                    if (!taskDone) {
                        statusChip = `<span class="tm-status-tag" style="${statusChipStyle};cursor:${editableMeta ? 'pointer' : 'default'};" ${editableMeta ? `onclick="tmWhiteboardEditStatus('${escSq(tid)}', this, event)"` : ''}>${esc(opt.name || '')}</span>`;
                    } else if (keepCompletedStatusChip) {
                        statusChip = `<span class="tm-status-tag" style="${statusChipStyle};cursor:default;">${esc(opt.name || __tmT("quickbar.done"))}</span>`;
                    }
                    const priorityChipStyle = __tmBuildPriorityChipStyle(task?.priority);
                    const priorityChip = `<span class="tm-kanban-priority-chip" style="${priorityChipStyle};cursor:${editableMeta ? 'pointer' : 'default'};" ${editableMeta ? `onclick="tmWhiteboardEditPriority('${escSq(tid)}', this, event)"` : ''}>${__tmRenderPriorityJira(task?.priority, false)}</span>`;
                    const metaParts = [];
                    if (whiteboardCardFields.has('priority') && __tmShouldRenderTaskCardPriority(task)) metaParts.push(priorityChip);
                    if (whiteboardCardFields.has('status') && __tmShouldRenderTaskCardStatus(task) && statusChip) metaParts.push(statusChip);
                    if (whiteboardCardFields.has('startDate')) {
                        const startDate = __tmRenderTaskCardStartDateHtml(task, 'whiteboard', editableMeta);
                        if (startDate) metaParts.push(startDate);
                    }
                    if (whiteboardCardFields.has('date') && __tmShouldRenderTaskCardDate(task, 'whiteboard')) {
                        const dateChipClass = `${dateValue ? ' tm-kanban-chip--date-has-value' : ' tm-kanban-chip--date-empty'}${isTaskOverdue ? ' tm-kanban-chip--date-overdue' : ''}`;
                        metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted tm-kanban-chip--date${dateChipClass}" data-tm-task-time-field="date" style="cursor:${editableMeta ? 'pointer' : 'default'};" ${editableMeta ? `onclick="tmWhiteboardEditDate('${escSq(tid)}', event)"` : ''} title="${editableMeta ? __tmT("calendar.clickToPickADate") : ''}">${esc(dateTxt || __tmT("calendar.due"))}</span>`);
                    }
                    if (whiteboardCardFields.has('scheduleTime')) {
                        const scheduleTime = __tmRenderTaskScheduleTimeHtml(task);
                        if (scheduleTime) metaParts.push(scheduleTime);
                    }
                    if (whiteboardCardFields.has('remainingTime') && __tmShouldRenderTaskCardRemainingTime(task, whiteboardCardFields.has('date'))) {
                        const remainingInfo = __tmGetTaskRemainingTimeInfo(task);
                        const remainingLabel = String(remainingInfo?.label || '').trim();
                        metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="remainingTime" title="${esc(remainingLabel)}">${__tmRenderTaskRemainingTimeInfoHtml(remainingInfo)}</span>`);
                    }
                    if (whiteboardCardFields.has('tomatoSummary')) {
                        const text = __tmGetTaskTomatoSummaryText(task);
                        if (text) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoSummary" style="cursor:${editableMeta ? 'pointer' : 'default'};" ${editableMeta ? `onclick="tmEditFocusSummaryInline('${escSq(tid)}', this)"` : ''} title="${editableMeta ? __tmT("quickbar.durationPomodoro") : ''}">${__tmGetTaskTomatoSummaryHtml(task)}</span>`);
                    }
                    if (whiteboardCardFields.has('tomatoEstimateCount')) {
                        const text = __tmGetTomatoCountDisplay(__tmGetTaskTomatoEstimateCount(task));
                        if (text) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoEstimateCount">${__tmGetTomatoCountDisplayHtml(__tmGetTaskTomatoEstimateCount(task))}</span>`);
                    }
                    if (whiteboardCardFields.has('tomatoCount')) {
                        const text = __tmGetTomatoCountDisplay(__tmGetTaskTomatoCount(task));
                        if (text) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoCount">${__tmGetActualTomatoCountDisplayHtml(__tmGetTaskTomatoCount(task))}</span>`);
                    }
                    const customFieldChips = __tmRenderTaskCardCustomFieldChips(task, whiteboardCardFields, editableMeta);
                    if (customFieldChips) metaParts.push(customFieldChips);
                    if (isGhost) metaParts.push(ghostTip);
                    const dateModeClass = globalThis.__tmIsTaskDateRollup?.(task) ? ' tm-task-date-rollup' : '';
                    const cardMetaHtml = metaParts.length ? `<div class="tm-kanban-card-meta${dateModeClass}">${metaParts.join('')}</div>` : '';
                    const subtaskMetaHtml = metaParts.length ? `<div class="tm-kanban-subtask-meta${dateModeClass}">${metaParts.join('')}</div>` : '';
                    const checkboxHtml = __tmRenderTaskCheckboxWrap(tid, task, {
                        checked: __tmIsTaskClosedForDisplay(task),
                        disabled: isGhost || isCollectionOverlay,
                        extraClass: GlobalLock.isLocked() ? 'tm-operating' : '',
                        title: isGhost ? __tmT("task.snapshotTaskCannotBeCheckedDirectly") : (isCollectionOverlay ? __tmT("task.openTheOriginalDocumentToChangeTheTaskStatus") : ''),
                        stopMouseDown: true,
                        stopClick: true,
                        onchange: `tmWhiteboardSetDone('${escSq(tid)}', this.checked, event)`,
                        collapsed: !!(collapsed && totalChildren),
                    });
                    const titleInnerHtml = `${API.renderTaskContentHtml(task?.markdown, content || __tmT("kernel.noContent"))}${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}`;
                    const titleAction = taskClickLinkMode
                        ? `onclick="tmWhiteboardSelectTask('${escSq(tid)}', event)"`
                        : (isFrozen || isRetained || isCollectionOverlay
                            ? `onclick="event.preventDefault();event.stopPropagation();tmOpenDocById('${escSq(tid)}')"`
                            : `onclick="tmTaskTitleClick('${escSq(tid)}', event, { surface: 'whiteboard' })"`);
                    const titleAttrs = `${titleAction}${__tmBuildTooltipAttrs(API.getTaskTitlePresentation(task?.markdown, content || __tmT("kernel.noContent")).text, { side: 'bottom', ariaLabel: false })} style="${__tmBuildTaskTitleOpacityStyle(task, null, titleStyleBatch)}"`;
                    const parentTaskTitleCls = depth === 0 ? ' tm-parent-task-title' : '';
                    const subtaskToggleAttrs = `type="button" aria-expanded="${!collapsed}" onclick="tmWhiteboardToggleTaskCollapse('${escSq(tid)}', event)" title="${toggleTitle}"`;
                    const subtaskToggleControlHtml = totalChildren
                        ? `<button class="tm-kanban-subtask-toggle-control" ${subtaskToggleAttrs}><span class="tm-badge tm-badge--count tm-kanban-subtasks-count" data-tm-subtask-count-owner="${esc(tid)}">${completedChildren}/${totalChildren}</span><span class="tm-kanban-subtasks-chevron" aria-hidden="true">${toggleChevronIconHtml}</span></button>`
                        : '';
                    const useInlineActions = depth > 0 || totalChildren > 0;
                    const detailButtonHtml = !isGhost && !isCollectionOverlay
                        ? `<button class="tm-kanban-more${useInlineActions ? ' tm-kanban-subtask-more' : ''}" onclick="tmOpenTaskDetail('${escSq(tid)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.taskDetails")}">${__tmRenderLucideIcon('dots-three')}</button>`
                        : '';
                    const inlineActionsHtml = `<div class="tm-kanban-subtask-actions">${detailButtonHtml}${subtaskToggleControlHtml}</div>`;
                    const hiddenSubtasksNoteHtml = hideCompletedDescendants && !collapsed && !hasVisibleChildren && totalChildren > 0 && completedChildren === totalChildren
                        ? `<div class="tm-kanban-subtasks-hidden-note">${__tmT("task.completedSubtasksHiddenInCard")}</div>`
                        : '';
                    const subtasksContentHtml = `<div class="tm-kanban-subtasks-progress" role="presentation"><span data-tm-subtask-progress-owner="${esc(tid)}" style="width:${childProgressPercent}%"></span></div>${childrenListHtml || hiddenSubtasksNoteHtml ? `<div class="tm-kanban-subtasks-list">${childrenListHtml || hiddenSubtasksNoteHtml}</div>` : ''}`;
                    const nestedSubtasksHtml = totalChildren
                        ? `<div class="tm-kanban-subtasks">${subtasksContentHtml}</div>`
                        : '';
                    const subtasksSectionHtml = totalChildren
                        ? `<section class="tm-kanban-subtasks" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.subtasks")}">${subtasksContentHtml}</section>`
                        : '';
                    const parentLineHtml = (detachedOrDetachedLike && parentText)
                        ? `<div class="tm-kanban-parent-line" style="font-size:12px;color:var(--tm-secondary-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:6px;" title="${esc(parentText)}"><span>${__tmT("calendar.parentTask")}</span><span style="font-weight:${SettingsStore.data.parentTaskNameBoldEnabled === false ? '400' : '800'};color:var(--card-foreground);">${esc(parentText)}</span></div>`
                        : '';
                    if (depth > 0) {
                        return `
                        <div class="${cls}" data-task-id="${esc(tid)}"${taskBackgroundAttrs} data-doc-id="${esc(taskDocId)}"${isFrozen ? ' data-tm-whiteboard-frozen="1" aria-readonly="true"' : ''}${nodeMouse}${selectClick}${nodeContextMenu}>
                                ${toolsHtml}
                                <span class="tm-task-link-dot tm-task-link-dot--in${linkDotActiveClass('left')}${state.whiteboardLinkFromTaskId === tid ? ' tm-task-link-dot--active' : ''}" draggable="true" onpointerdown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" onmousedown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" ondragstart="tmTaskLinkDotDragStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" ondragend="tmTaskLinkDotDragEnd(event)" ondragover="tmTaskLinkDotDragOver(event, '${escSq(tid)}', '${escSq(taskDocId)}')" ondrop="tmTaskLinkDotDrop(event, '${escSq(tid)}', '${escSq(taskDocId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.connectInput")}"></span>
                                <span class="tm-task-link-dot tm-task-link-dot--out${linkDotActiveClass('right')}${state.whiteboardLinkFromTaskId === tid ? ' tm-task-link-dot--active' : ''}" draggable="true" onpointerdown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" onmousedown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" ondragstart="tmTaskLinkDotDragStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" ondragend="tmTaskLinkDotDragEnd(event)" ondragover="tmTaskLinkDotDragOver(event, '${escSq(tid)}', '${escSq(taskDocId)}')" ondrop="tmTaskLinkDotDrop(event, '${escSq(tid)}', '${escSq(taskDocId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.connectOutput")}"></span>
                                ${verticalLinkDots}
                                ${collapseProxyDot}
                                <div class="tm-kanban-subtask-row-main">
                                    ${checkboxHtml}
                                    <div class="tm-kanban-subtask-text">
                                        <span class="tm-kanban-subtask-title tm-task-content-clickable" ${titleAttrs}>${titleInnerHtml}</span>
                                        ${subtaskMetaHtml}
                                    </div>
                                    ${inlineActionsHtml}
                                </div>
                                ${remarkHtml}
                                ${nestedSubtasksHtml}
                            </div>
                        `;
                    }
                    return `
                        <div class="${cls}" data-task-id="${esc(tid)}"${taskBackgroundAttrs} data-doc-id="${esc(taskDocId)}"${isFrozen ? ' data-tm-whiteboard-frozen="1" aria-readonly="true"' : ''}${rootStyle}${nodeMouse}${selectClick}${nodeContextMenu}>
                            ${toolsHtml}
                            <span class="tm-task-link-dot tm-task-link-dot--in${linkDotActiveClass('left')}${state.whiteboardLinkFromTaskId === tid ? ' tm-task-link-dot--active' : ''}" draggable="true" onpointerdown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" onmousedown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" ondragstart="tmTaskLinkDotDragStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'in')" ondragend="tmTaskLinkDotDragEnd(event)" ondragover="tmTaskLinkDotDragOver(event, '${escSq(tid)}', '${escSq(taskDocId)}')" ondrop="tmTaskLinkDotDrop(event, '${escSq(tid)}', '${escSq(taskDocId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.connectInput")}"></span>
                            <span class="tm-task-link-dot tm-task-link-dot--out${linkDotActiveClass('right')}${state.whiteboardLinkFromTaskId === tid ? ' tm-task-link-dot--active' : ''}" draggable="true" onpointerdown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" onmousedown="tmTaskLinkDotPressStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" ondragstart="tmTaskLinkDotDragStart(event, '${escSq(tid)}', '${escSq(taskDocId)}', 'out')" ondragend="tmTaskLinkDotDragEnd(event)" ondragover="tmTaskLinkDotDragOver(event, '${escSq(tid)}', '${escSq(taskDocId)}')" ondrop="tmTaskLinkDotDrop(event, '${escSq(tid)}', '${escSq(taskDocId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.connectOutput")}"></span>
                            ${verticalLinkDots}
                            ${collapseProxyDot}
                            <div class="tm-kanban-card-top tm-kanban-card-main">
                                <div class="tm-kanban-card-head">
                                    ${!totalChildren ? (toggleHtml || '') : ''}
                                    ${checkboxHtml}
                                    <div class="tm-kanban-card-text">
                                        <div class="tm-kanban-card-title-row">
                                            <span class="tm-kanban-card-title-inline tm-task-content-clickable${parentTaskTitleCls}" ${titleAttrs}>${titleInnerHtml}</span>
                                            ${totalChildren ? inlineActionsHtml : ''}
                                        </div>
                                        ${cardMetaHtml}
                                    </div>
                                </div>
                                ${totalChildren ? '' : detailButtonHtml}
                            </div>
                            ${parentLineHtml}
                            ${remarkHtml}
                            ${subtasksSectionHtml}
                        </div>
                    `;
                };

                const cardsHtml = orderedRoots.map((rid) => renderTaskNode(rid, 0)).join('');
                let maxX = 0;
                let maxY = 0;
                orderedRoots.forEach((rid) => {
                    const p = posMap[rid];
                    const posDocId = String(p?.docId || '').trim();
                    if (!p || (!isGlobalCanvasDoc && posDocId !== docId)) return;
                    const x = Number(p.x);
                    const y = Number(p.y);
                    if (Number.isFinite(x)) maxX = Math.max(maxX, x);
                    if (Number.isFinite(y)) maxY = Math.max(maxY, y);
                });
                docFrames.forEach((frame) => {
                    const x = Number(frame?.x);
                    const y = Number(frame?.y);
                    const w = Number(frame?.w);
                    const h = Number(frame?.h);
                    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
                    maxX = Math.max(maxX, x + (Number.isFinite(w) ? Math.max(80, w) : 80));
                    maxY = Math.max(maxY, y + (Number.isFinite(h) ? Math.max(60, h) : 60));
                });
                const frameSize = __tmGetWhiteboardDocFrameSize(docId);
                const hasManualSize = false;
                const autoBoardH = isGlobalCanvasDoc ? (maxY + 230) : (allView ? framePlan.h : (maxY + 230));
                const autoBoardW = isGlobalCanvasDoc ? (maxX + 340) : (allView ? framePlan.w : (maxX + 340));
                let boardH = hasManualSize
                    ? Math.max(220, Number(frameSize?.h) || 0)
                    : (allView && !isGlobalCanvasDoc ? Math.max(220, autoBoardH) : Math.max(300, autoBoardH));
                let boardW = hasManualSize
                    ? Math.max(520, Number(frameSize?.w) || 0)
                    : (allView && !isGlobalCanvasDoc ? Math.max(520, autoBoardW) : Math.max(1000, autoBoardW));
                const noCardsAndNotes = !!framePlan.empty;
                if (allView && !isGlobalCanvasDoc && noCardsAndNotes) {
                    boardW = 500;
                    boardH = 100;
                }
                // 单文档白板不应受文档框尺寸限制：统一扩展为大画布，避免形成“方框限制区域”
                if (!allView || isGlobalCanvasDoc) {
                    boardW = Math.max(boardW, 12000);
                    boardH = Math.max(boardH, 8000);
                }
                const renderWhiteboardDrawingLayer = () => {
                    if (!drawingEnabledForCanvas) return '';
                    const selectedStrokeId = String(state.whiteboardSelectedStrokeId || '').trim();
                    const multiSelectedStrokeIds = new Set((Array.isArray(state.whiteboardMultiSelectedStrokeIds) ? state.whiteboardMultiSelectedStrokeIds : [])
                        .map((id) => String(id || '').trim())
                        .filter(Boolean));
                    const hiddenCls = drawingConfig.hidden ? ' tm-whiteboard-drawing-layer--hidden' : '';
                    const pathHtml = docDrawings.map((stroke) => {
                        const sid = String(stroke?.id || '').trim();
                        const did = String(stroke?.docId || docId).trim();
                        const d = String(stroke?.d || '').trim();
                        if (!sid || !did || !d) return '';
                        const color = /^#[0-9a-fA-F]{6}$/.test(String(stroke?.color || '').trim()) ? String(stroke.color).trim() : '#1f2937';
                        const displayColor = color.toLowerCase() === '#1f2937' ? 'var(--tm-text-color)' : color;
                        const width = Math.round(Math.max(1, Math.min(64, Number(stroke?.width) || 4)) * 10) / 10;
                        const opacity = Math.max(0.05, Math.min(1, Number(stroke?.opacity) || 1));
                        const selected = selectedStrokeId === sid || multiSelectedStrokeIds.has(sid);
                        const cls = `tm-whiteboard-drawing-stroke${String(stroke?.type || '').trim() === 'highlighter' ? ' tm-whiteboard-drawing-stroke--highlighter' : ''}${selected ? ' tm-whiteboard-drawing-stroke--selected' : ''}`;
                        return `<path class="${cls}" data-stroke-id="${esc(sid)}" data-doc-id="${esc(did)}" d="${esc(d)}" stroke="${esc(displayColor)}" stroke-width="${width}" stroke-opacity="${opacity}" fill="none" stroke-linecap="round" stroke-linejoin="round" onpointerdown="tmWhiteboardDrawingPointerDown(event, '${escSq(sid)}', '${escSq(did)}')"></path>`;
                    }).join('');
                    return `<svg class="tm-whiteboard-drawing-layer${hiddenCls}" data-doc-id="${esc(docId)}" width="${Math.round(boardW)}" height="${Math.round(boardH)}" viewBox="0 0 ${Math.round(boardW)} ${Math.round(boardH)}" aria-hidden="true">${pathHtml}</svg>`;
                };
                const cardEmptyHtml = cardsHtml || `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--tm-secondary-text);font-size:14px;">${__tmT("task.noTasks")}</div>`;
                if (isGlobalCanvasDoc) {
                    return `
                        <section class="tm-whiteboard-doc tm-whiteboard-doc--global" data-doc-id="${esc(globalCanvasDocId)}" data-tm-whiteboard-scope="global" style="border:none;background:transparent;">
                            <div class="tm-whiteboard-doc-body" data-doc-id="${esc(globalCanvasDocId)}" data-tm-whiteboard-scope="global" style="height:${Math.round(boardH)}px;width:${Math.round(boardW)}px;" ondragover="tmWhiteboardBoardDragOver(event)" ondrop="tmWhiteboardBoardDrop(event, '${escSq(globalCanvasDocId)}')">
                                <svg class="tm-whiteboard-edges" aria-hidden="true"></svg>
                                <svg class="tm-whiteboard-edges tm-whiteboard-edges--subtask" aria-hidden="true"></svg>
                                ${docFrames.map((frame) => renderWhiteboardFrame(frame)).join('')}
                                ${renderWhiteboardDrawingLayer()}
                                ${docNotes.map((n, idx) => renderWhiteboardNote(n, idx)).join('')}
                                ${cardEmptyHtml}
                            </div>
                        </section>
                    `;
                }
                if (!allView) {
                    return `
                        <section class="tm-whiteboard-doc" data-doc-id="${esc(docId)}" style="border:none;background:transparent;">
                            <div class="tm-whiteboard-doc-body" data-doc-id="${esc(docId)}" style="height:${Math.round(boardH)}px;width:${Math.round(boardW)}px;" ondragover="tmWhiteboardBoardDragOver(event)" ondrop="tmWhiteboardBoardDrop(event, '${escSq(docId)}')">
                                <svg class="tm-whiteboard-edges" aria-hidden="true"></svg>
                                <svg class="tm-whiteboard-edges tm-whiteboard-edges--subtask" aria-hidden="true"></svg>
                                ${docFrames.map((frame) => renderWhiteboardFrame(frame)).join('')}
                                ${renderWhiteboardDrawingLayer()}
                                ${docNotes.map((n, idx) => renderWhiteboardNote(n, idx)).join('')}
                                ${cardEmptyHtml}
                            </div>
                        </section>
                    `;
                }
                return `
                    <section class="tm-whiteboard-doc" data-doc-id="${esc(docId)}" style="width:${Math.round(boardW)}px;min-width:${Math.round(boardW)}px;">
                        <header class="tm-whiteboard-doc-head" onclick="tmSwitchDoc('${escSq(docId)}')"${__tmBuildTooltipAttrs(__tmT("task.switchToThisDocumentTab"), { side: 'bottom', ariaLabel: false })} style="cursor:pointer;">
                            <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;">${__tmRenderDocIcon(docId, { fallbackText: '📄', size: 14 })}<span>${API.renderTaskContentHtml('', docNameById.get(docId) || __tmT("task.unknownDocument"))}</span></span>
                            <span class="tm-badge tm-badge--count">${docTasks.length}</span>
                        </header>
                        <div class="tm-whiteboard-doc-body" data-doc-id="${esc(docId)}" data-frame-offset-x="${allView ? Math.round(framePlan.offsetX) : 0}" data-frame-offset-y="${allView ? Math.round(framePlan.offsetY) : 0}" style="height:${Math.round(boardH)}px;min-height:${Math.round(boardH)}px;width:${Math.round(boardW)}px;min-width:${Math.round(boardW)}px;" ondragover="tmWhiteboardBoardDragOver(event)" ondrop="tmWhiteboardBoardDrop(event, '${escSq(docId)}')">
                            <svg class="tm-whiteboard-edges" aria-hidden="true"></svg>
                            <svg class="tm-whiteboard-edges tm-whiteboard-edges--subtask" aria-hidden="true"></svg>
                            ${docFrames.map((frame) => renderWhiteboardFrame(frame)).join('')}
                            ${docNotes.map((n, idx) => renderWhiteboardNote(n, idx)).join('')}
                            ${cardEmptyHtml}
                        </div>
                    </section>
                `;
            }).join('');

            const poolSourceDocIds0 = isGlobalBoardMode
                ? globalCanvasSourceDocIds
                : (allView
                    ? selectedDocIds.filter((id) => /inbox/i.test(String(docNameById.get(String(id || '').trim()) || ''))
                        || /收件箱|收集箱|收件/.test(String(docNameById.get(String(id || '').trim()) || ''))
                    )
                    : selectedDocIds);
            const poolSourceDocIds = (isGlobalBoardMode && globalCollectionDocId)
                ? [globalCollectionDocId].concat(poolSourceDocIds0.filter((id) => String(id || '').trim() !== globalCollectionDocId))
                : poolSourceDocIds0;
            const poolSelectedSet = new Set((Array.isArray(state.whiteboardPoolSelectedTaskIds) ? state.whiteboardPoolSelectedTaskIds : []).map((x) => String(x || '').trim()).filter(Boolean));
            const poolCollapsedSectionKeys = new Set((Array.isArray(state.whiteboardPoolCollapsedSectionKeys) ? state.whiteboardPoolCollapsedSectionKeys : []).map((x) => String(x || '').trim()).filter(Boolean));
            const poolGroupMode = __tmGetDisplayGroupModeValue();
            const poolPinWithinGroups = !!SettingsStore.data.pinTasksWithinGroups && poolGroupMode !== 'none';
            const separateCompletedPoolRootGroup = typeof __tmShouldSeparateCompletedRootGroup === 'function'
                ? __tmShouldSeparateCompletedRootGroup()
                : SettingsStore.data.completedTasksInlineInGroups !== true;
            const poolSortContext = (() => {
                try {
                    return typeof __tmBuildRuleSortContext === 'function'
                        ? (__tmBuildRuleSortContext() || {})
                        : {};
                } catch (e) {
                    return {};
                }
            })();
            const poolHasExplicitSort = poolSortContext.hasExplicitSort === true;
            const isPoolActivePinnedTask = (task) => __tmIsTaskPinned(task) && __tmIsTaskActive(task);
            const whiteboardPoolSubtaskIndent = 14;
            const sortPoolTasksLikeChecklist = (tasks, fallbackCompare = null) => {
                const list = Array.isArray(tasks) ? tasks : [];
                if (list.length <= 1) return list;
                if (poolHasExplicitSort) {
                    const sorted = RuleManager.applyRuleSort(list, poolSortContext.rule, poolSortContext.runtime);
                    list.splice(0, list.length, ...sorted);
                    return list;
                }
                if (poolPinWithinGroups) {
                    list.sort((a, b) => {
                        const aPinned = isPoolActivePinnedTask(a);
                        const bPinned = isPoolActivePinnedTask(b);
                        if (aPinned !== bPinned) return aPinned ? -1 : 1;
                        return typeof fallbackCompare === 'function' ? fallbackCompare(a, b) : 0;
                    });
                    return list;
                }
                if (typeof fallbackCompare === 'function') list.sort(fallbackCompare);
                return list;
            };
            const poolDocRankMap = new Map(poolSourceDocIds.map((id, idx) => [String(id || '').trim(), idx]));
            const poolTimePriorityMemo = new Map();
            const getPoolTimePriorityInfo = (task) => __tmGetTaskTimePriorityInfo(task, { memo: poolTimePriorityMemo });
            const comparePoolByTimePriority = (a, b) => {
                const ai = getPoolTimePriorityInfo(a);
                const bi = getPoolTimePriorityInfo(b);
                const ad = Number(ai?.diffDays);
                const bd = Number(bi?.diffDays);
                const aBucket = Number.isFinite(ad) ? (ad < 0 ? 0 : 1) : 2;
                const bBucket = Number.isFinite(bd) ? (bd < 0 ? 0 : 1) : 2;
                if (aBucket !== bBucket) return aBucket - bBucket;
                const aRank = Number.isFinite(ad) ? ad : Infinity;
                const bRank = Number.isFinite(bd) ? bd : Infinity;
                if (aRank !== bRank) return aRank - bRank;
                const ats = Number(ai?.ts || 0);
                const bts = Number(bi?.ts || 0);
                if (ats !== bts) return ats - bts;
                return getOrder(a?.id) - getOrder(b?.id);
            };
            const poolTimeBaseColor = isDark
                ? __tmNormalizeHexColor(SettingsStore.data.timeGroupBaseColorDark, '#6ba5ff')
                : __tmNormalizeHexColor(SettingsStore.data.timeGroupBaseColorLight, '#1a73e8');
            const poolTimeOverdueColor = isDark
                ? __tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorDark, '#ff6b6b')
                : __tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorLight, '#d93025');
            const getPoolTimeGroupLabelColor = (groupInfo) => {
                const key = String(groupInfo?.key || '');
                const sortValue = Number(groupInfo?.sortValue);
                if (key === 'pending' || !Number.isFinite(sortValue)) return 'var(--tm-secondary-text)';
                if (sortValue < 0) return poolTimeOverdueColor || 'var(--tm-danger-color)';
                const minA = isDark ? 0.52 : 0.42;
                const step = isDark ? 0.085 : 0.11;
                const alpha = __tmClamp(1 - sortValue * step, minA, 1);
                return __tmWithAlpha(poolTimeBaseColor || 'var(--tm-primary-color)', alpha);
            };
            const getPoolTimeGroupInfo = (task) => {
                const info = getPoolTimePriorityInfo(task);
                const diffDays = Number(info?.diffDays);
                const buildTimeGroupLabelHtml = (label, daysInput) => {
                    const safeLabel = esc(String(label || '').trim());
                    const days = Number(daysInput);
                    if (!Number.isFinite(days) || days < 0 || days > 15) return safeLabel;
                    const target = new Date();
                    target.setHours(12, 0, 0, 0);
                    target.setDate(target.getDate() + days);
                    const weekday = __tmGetTaskRepeatWeekdayLabel(target);
                    return `<span class="tm-time-group-label-wrap"><span class="tm-time-group-label-text">${safeLabel}</span><span class="tm-time-group-weekday-chip">${esc(weekday)}</span></span>`;
                };
                if (!Number.isFinite(diffDays)) return { key: 'pending', label: __tmT("task.unscheduled"), labelHtml: __tmT("task.unscheduled"), sortValue: Infinity };
                if (diffDays < 0) return { key: 'overdue', label: __tmT("homepage.overdue3"), labelHtml: __tmT("homepage.overdue3"), sortValue: diffDays };
                if (diffDays === 0) return { key: 'today', label: __tmT("common.today"), labelHtml: buildTimeGroupLabelHtml(__tmT("common.today"), diffDays), sortValue: 0 };
                if (diffDays === 1) return { key: 'tomorrow', label: __tmT("calendar.tomorrow"), labelHtml: buildTimeGroupLabelHtml(__tmT("calendar.tomorrow"), diffDays), sortValue: 1 };
                if (diffDays === 2) return { key: 'after_tomorrow', label: __tmT("task.dayAfterTomorrow"), labelHtml: buildTimeGroupLabelHtml(__tmT("task.dayAfterTomorrow"), diffDays), sortValue: 2 };
                if (diffDays >= 16) return { key: 'farther', label: __tmT("task.later"), labelHtml: __tmT("task.later"), sortValue: 16 };
                const label = __tmT("task.daysLeft2", { diffDays: diffDays });
                return { key: `days_${diffDays}`, label, labelHtml: buildTimeGroupLabelHtml(label, diffDays), sortValue: diffDays };
            };
            const poolQuadrantRules = (SettingsStore.data.quadrantConfig && Array.isArray(SettingsStore.data.quadrantConfig.rules))
                ? SettingsStore.data.quadrantConfig.rules
                : [];
            const poolQuadrantOrder = ['urgent-important', 'not-urgent-important', 'urgent-not-important', 'not-urgent-not-important'];
            const poolQuadrantColorMap = {
                red: 'var(--tm-quadrant-red)',
                yellow: 'var(--tm-quadrant-yellow)',
                blue: 'var(--tm-quadrant-blue)',
                green: 'var(--tm-quadrant-green)',
            };
            const getPoolQuadrantGroupInfo = (task) => {
                const priority = String(task?.priority || '').toLowerCase();
                const importance = (priority === 'a' || priority === '高' || priority === 'high')
                    ? 'high'
                    : ((priority === 'b' || priority === '中' || priority === 'medium')
                        ? 'medium'
                        : ((priority === 'c' || priority === '低' || priority === 'low') ? 'low' : 'none'));
                const diffDays = Number(__tmGetTaskTimePriorityInfo(task)?.diffDays);
                const timeRange = !Number.isFinite(diffDays)
                    ? 'nodate'
                    : (diffDays < 0 ? 'overdue' : (diffDays <= 7 ? 'within7days' : (diffDays <= 15 ? 'within15days' : (diffDays <= 30 ? 'within30days' : 'beyond30days'))));
                for (const rule of poolQuadrantRules) {
                    const importanceMatch = Array.isArray(rule?.importance) && rule.importance.includes(importance);
                    let timeRangeMatch = Array.isArray(rule?.timeRanges) && rule.timeRanges.includes(timeRange);
                    if (!timeRangeMatch && Array.isArray(rule?.timeRanges)) {
                        for (const range of rule.timeRanges) {
                            if (!String(range || '').startsWith('beyond') || range === 'beyond30days') continue;
                            const days = parseInt(String(range).replace('beyond', '').replace('days', ''), 10);
                            if (!Number.isNaN(days) && diffDays > days) {
                                timeRangeMatch = true;
                                break;
                            }
                        }
                    }
                    if (!importanceMatch || !timeRangeMatch) continue;
                    const ruleId = String(rule?.id || '').trim();
                    const orderIndex = poolQuadrantOrder.indexOf(ruleId);
                    return {
                        key: `quadrant_${ruleId || 'other'}`,
                        label: globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', rule) || __tmT("task.uncategorized"),
                        sortValue: orderIndex >= 0 ? orderIndex : (poolQuadrantOrder.length + 1),
                        labelColor: poolQuadrantColorMap[String(rule?.color || '').trim()] || 'var(--tm-text-color)',
                    };
                }
                return null;
            };
            const buildWhiteboardPoolDocData = (docIdRaw) => {
                const docId = String(docIdRaw || '').trim();
                if (!docId) return null;
                const docName = String(docNameById.get(docId) || __tmT("task.unknownDocument"));
                const sourceTasks = Array.from(byDoc.get(docId)?.values() || [])
                    .filter((task) => !task?.__tmGhost)
                    .sort((a, b) => getOrder(a?.id) - getOrder(b?.id));
                const sourceTaskMap = new Map();
                sourceTasks.forEach((task) => {
                    const id = String(task?.id || '').trim();
                    if (!id || sourceTaskMap.has(id)) return;
                    sourceTaskMap.set(id, task);
                });
                const getTaskLike = (taskId) => {
                    const id = String(taskId || '').trim();
                    if (!id) return null;
                    return sourceTaskMap.get(id) || state.flatTasks?.[id] || null;
                };
                const hasPlacedAncestor = (taskId) => {
                    let cur = String(taskId || '').trim();
                    const seen = new Set();
                    while (cur && !seen.has(cur)) {
                        seen.add(cur);
                        const task = getTaskLike(cur);
                        const pid = String(task?.parentTaskId || '').trim();
                        if (!pid) return false;
                        if (placedMap[pid]) return true;
                        cur = pid;
                    }
                    return false;
                };
                const hasDoneAncestor = (taskId) => {
                    let cur = String(taskId || '').trim();
                    const seen = new Set();
                    while (cur && !seen.has(cur)) {
                        seen.add(cur);
                        const task = getTaskLike(cur);
                        const pid = String(task?.parentTaskId || '').trim();
                        if (!pid) return false;
                        const parentTask = getTaskLike(pid);
                        if (isWhiteboardTaskDone(parentTask)) return true;
                        cur = pid;
                    }
                    return false;
                };
                const listMap = new Map();
                const addToList = (task, locked = false) => {
                    if (globalThis.__tmProjectVisibility?.isTaskHidden(task, sourceTaskMap)) return;
                    const id = String(task?.id || '').trim();
                    if (!id) return;
                    if (!showDoneTasks && !(__tmIsTaskActive(task) || (showCanceledTasks && __tmIsTaskCanceled(task)))) return;
                    if (separateCompletedPoolRootGroup && __tmIsTaskDoneForTailGroup(task) && typeof __tmShouldShowTaskInCompletedRootGroup === 'function' && !__tmShouldShowTaskInCompletedRootGroup(task)) return;
                    if (hasDoneAncestor(id)) return;
                    const prev = listMap.get(id);
                    if (prev) {
                        if (!prev.__tmPoolLocked && locked) return;
                        if (prev.__tmPoolLocked && !locked) {
                            listMap.set(id, { ...(prev || {}), __tmPoolLocked: false });
                        }
                        return;
                    }
                    listMap.set(id, { ...(task || {}), __tmPoolLocked: !!locked });
                };
                Array.from(sourceTaskMap.values()).forEach((task) => {
                    const id = String(task?.id || '').trim();
                    if (!id) return;
                    const placed = !!placedMap[id];
                    const detached = isDetachedTask(id);
                    const hiddenByPlacedAncestor = hasPlacedAncestor(id);
                    if (!placed && !hiddenByPlacedAncestor) {
                        addToList(task, false);
                        return;
                    }
                    if (!placed && hiddenByPlacedAncestor) {
                        if (!detached) return;
                        addToList(task, false);
                        let cur = id;
                        const seen = new Set();
                        while (cur && !seen.has(cur)) {
                            seen.add(cur);
                            const current = sourceTaskMap.get(cur);
                            const pid = String(current?.parentTaskId || '').trim();
                            if (!pid) break;
                            const parentTask = sourceTaskMap.get(pid);
                            if (parentTask && placedMap[pid]) addToList(parentTask, true);
                            cur = pid;
                        }
                    }
                });
                const list = Array.from(listMap.values());
                if (!list.length) return null;
                const taskMap = new Map();
                list.forEach((task) => {
                    const id = String(task?.id || '').trim();
                    if (!id || taskMap.has(id)) return;
                    taskMap.set(id, task);
                });
                const childrenMap = new Map();
                list.forEach((task) => {
                    const id = String(task?.id || '').trim();
                    const pid = String(task?.parentTaskId || '').trim();
                    if (!id || !pid || !taskMap.has(pid)) return;
                    if (!childrenMap.has(pid)) childrenMap.set(pid, []);
                    childrenMap.get(pid).push(id);
                });
                childrenMap.forEach((arr) => arr.sort((a, b) => getOrder(a) - getOrder(b)));
                const rootIds = Array.from(taskMap.keys())
                    .filter((id) => {
                        const task = taskMap.get(id);
                        if (!task) return false;
                        const pid = String(task?.parentTaskId || '').trim();
                        return !pid || !taskMap.has(pid);
                    })
                    .sort((a, b) => getOrder(a) - getOrder(b));
                const countMemo = new Map();
                const countTreeNodes = (taskId) => {
                    const id = String(taskId || '').trim();
                    if (!id || !taskMap.has(id)) return 0;
                    if (countMemo.has(id)) return countMemo.get(id);
                    const total = 1 + (childrenMap.get(id) || []).reduce((sum, childId) => sum + countTreeNodes(childId), 0);
                    countMemo.set(id, total);
                    return total;
                };
                const renderPoolTaskNode = (taskId, depth = 0, options = {}) => {
                    const task = taskMap.get(String(taskId || '').trim());
                    if (!task) return '';
                    const tid = String(task?.id || '').trim();
                    if (!tid) return '';
                    const childIds = (childrenMap.get(tid) || []).filter((cid) => taskMap.has(cid));
                    const collapsed = childIds.length ? __tmKanbanGetCollapsedSet().has(tid) : false;
                    const toggleHtml = childIds.length
                        ? `<button type="button" class="tm-whiteboard-pool-toggle${collapsed ? ' tm-whiteboard-pool-toggle--collapsed' : ''}" onclick="tmWhiteboardToggleTaskCollapse('${escSq(tid)}', event)" onmousedown="event.stopPropagation()" aria-expanded="${collapsed ? 'false' : 'true'}" title="${collapsed ? __tmT("calendar.expandSubtasks") : __tmT("calendar.collapseSubtasks")}">${__tmRenderToggleIcon(10, 0, 'tm-whiteboard-pool-toggle-icon', `transform:translate(-50%, -50%) rotate(${collapsed ? 0 : 90}deg);`)}</button>`
                        : '';
                    const indent = depth > 0 ? whiteboardPoolSubtaskIndent : 0;
                    const doneCls = __tmIsTaskClosedForDisplay(task) ? ' tm-whiteboard-pool-item--done' : '';
                    const parentCls = childIds.length ? ' tm-whiteboard-pool-item--parent' : '';
                    const topCls = depth === 0 ? ' tm-whiteboard-pool-item--top' : '';
                    const lockedCls = task?.__tmPoolLocked ? ' tm-whiteboard-pool-item--locked' : '';
                    const selectedCls = poolSelectedSet.has(tid) ? ' tm-whiteboard-pool-item--selected' : '';
                    const parentTaskTitleCls = depth === 0 ? ' tm-parent-task-title' : '';
                    const draggableAttr = task?.__tmPoolLocked ? 'false' : 'true';
                    const dragStartAttr = task?.__tmPoolLocked ? '' : ` ondragstart="tmWhiteboardPoolDragStart(event, '${escSq(tid)}', '${escSq(docId)}')"`;
                    const dragEndAttr = task?.__tmPoolLocked ? '' : ' ondragend="tmWhiteboardPoolDragEnd(event)"';
                    const mouseDownAttr = ` onmousedown="tmWhiteboardPoolItemMouseDown(event, '${escSq(tid)}', '${escSq(docId)}', ${task?.__tmPoolLocked ? 'true' : 'false'})"`;
                    const titleDragAttr = task?.__tmPoolLocked ? '' : ` draggable="true"${mouseDownAttr} ondragstart="tmWhiteboardPoolDragStart(event, '${escSq(tid)}', '${escSq(docId)}')" ondragend="tmWhiteboardPoolDragEnd(event)"`;
                    const itemTitle = task?.__tmPoolLocked ? __tmT("task.theParentTaskIsAlreadyOnTheWhiteboardAnd") : __tmT("task.dragToWhiteboard");
                    const docBadgeHtml = (options.showDocBadge && depth === 0)
                        ? `<span class="tm-whiteboard-pool-item-prefix" title="${esc(docName)}">${__tmRenderDocIcon(docId, { fallbackText: '📄', size: 12 })}</span>`
                        : '';
                    const kidsHtml = (!collapsed && childIds.length)
                        ? childIds.map((cid) => renderPoolTaskNode(cid, depth + 1, options)).join('')
                        : '';
                    return `
                        <div class="tm-whiteboard-pool-node" style="padding-left:${indent}px;">
                            <div class="tm-whiteboard-pool-item${doneCls}${parentCls}${topCls}${lockedCls}${selectedCls}" data-task-id="${esc(tid)}" draggable="${draggableAttr}"${mouseDownAttr}${dragStartAttr}${dragEndAttr} oncontextmenu="tmShowTaskContextMenu(event, '${escSq(tid)}')" title="${itemTitle}">
                                ${__tmRenderTaskCheckboxWrap(tid, task, { checked: __tmIsTaskClosedForDisplay(task), stopMouseDown: true, stopPointerDown: true, stopClick: true, title: __tmT("task.completionStatus"), onchange: `tmWhiteboardSetDone('${escSq(tid)}', this.checked, event)`, collapsed: !!collapsed })}
                                ${docBadgeHtml}
                                <span class="tm-whiteboard-pool-item-title${parentTaskTitleCls}"${titleDragAttr}><span class="tm-task-content-clickable" onclick="tmWhiteboardPoolTitleClick('${escSq(tid)}', event)"${__tmBuildTooltipAttrs(API.getTaskTitlePresentation(task?.markdown, String(task?.content || '').trim() || __tmT("kernel.noContent")).text, { side: 'bottom', ariaLabel: false })} style="${__tmBuildTaskTitleOpacityStyle(task, null, titleStyleBatch)}">${API.renderTaskContentHtml(task?.markdown, String(task?.content || '').trim() || __tmT("kernel.noContent"))}${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}</span></span>
                                ${toggleHtml}
                            </div>
                            ${kidsHtml}
                        </div>
                    `;
                };
                return {
                    docId,
                    docName,
                    list,
                    taskMap,
                    childrenMap,
                    rootIds,
                    countTreeNodes,
                    renderPoolTaskNode,
                };
            };
            const renderWhiteboardPoolSectionHead = ({ sectionKey, titleHtml, count, label }) => {
                const key = String(sectionKey || '').trim();
                const collapsed = !!key && poolCollapsedSectionKeys.has(key);
                return {
                    collapsed,
                    html: `
                        <button type="button" class="tm-whiteboard-pool-doc-head tm-whiteboard-pool-doc-head--toggle" onclick="tmWhiteboardTogglePoolSection('${escSq(key)}', event)" aria-expanded="${collapsed ? 'false' : 'true'}" data-pool-section-label="${esc(label || __tmT("task.group"))}" title="${collapsed ? __tmT("quickbar.expand") : __tmT("task.collapse")}${esc(label || __tmT("task.group"))}">
                            <span class="tm-whiteboard-pool-doc-title"><span class="tm-whiteboard-pool-doc-chevron" aria-hidden="true">${__tmRenderToggleIcon(12, collapsed ? 0 : 90, 'tm-whiteboard-pool-doc-chevron-icon')}</span><span class="tm-whiteboard-pool-doc-identity">${titleHtml}</span></span>
                            <span class="tm-whiteboard-pool-doc-count">· ${Number(count) || 0}</span>
                        </button>
                    `,
                };
            };
            const renderWhiteboardPoolDocSection = (docData, options = {}) => {
                if (!docData) return '';
                const docId = String(docData.docId || '').trim();
                if (!docId) return '';
                const excludedTaskIds = options?.excludedTaskIds instanceof Set ? options.excludedTaskIds : null;
                const list = (Array.isArray(docData.list) ? docData.list : [])
                    .filter((task) => !excludedTaskIds?.has(String(task?.id || '').trim()));
                if (!list.length) return '';
                const docName = String(docData.docName || __tmT("task.unknownDocument"));
                const sectionKey = `doc:${docId}`;
                const sectionHead = renderWhiteboardPoolSectionHead({
                    sectionKey,
                    titleHtml: `${__tmRenderDocIcon(docId, { fallbackText: '📄', size: 14 })}<span class="tm-whiteboard-pool-doc-name">${API.renderTaskContentHtml(docName, docName)}</span>`,
                    count: list.length,
                    label: docName,
                });
                const collapsed = sectionHead.collapsed;
                const useDocH2Subgroup = enableDocH2Subgroup && __tmDocHasAnyHeading(docId, list);
                const groups = new Map();
                if (useDocH2Subgroup) {
                    list.forEach((task) => {
                        const bucket = __tmGetDocHeadingBucket(task, noHeadingLabel);
                        if (!groups.has(bucket.key)) groups.set(bucket.key, { label: bucket.label, items: [] });
                        groups.get(bucket.key).items.push(task);
                    });
                } else {
                    groups.set('__all__', { label: '', items: list.slice() });
                }
                const groupKeys0 = useDocH2Subgroup ? __tmBuildDocHeadingBuckets(list, noHeadingLabel).map((bucket) => bucket.key) : ['__all__'];
                const groupKeys = groupKeys0.concat(Array.from(groups.keys()).filter((key) => !groupKeys0.includes(key)));
                return `
                    <section class="tm-whiteboard-pool-doc${collapsed ? ' tm-whiteboard-pool-doc--collapsed' : ''}" data-doc-id="${esc(docId)}" data-pool-section-key="${esc(sectionKey)}">
                        ${sectionHead.html}
                        <div class="tm-whiteboard-pool-list"${collapsed ? ' hidden' : ''}>
                            ${groupKeys.map((groupKey) => {
                                const group = groups.get(groupKey) || { label: noHeadingLabel, items: [] };
                                const items = (Array.isArray(group.items) ? group.items : []).slice().sort((a, b) => getOrder(a?.id) - getOrder(b?.id));
                                const groupLabel = String(group.label || noHeadingLabel);
                                const groupTaskMap = new Map();
                                items.forEach((task) => {
                                    const id = String(task?.id || '').trim();
                                    if (!id || groupTaskMap.has(id)) return;
                                    groupTaskMap.set(id, task);
                                });
                                const groupChildrenMap = new Map();
                                items.forEach((task) => {
                                    const id = String(task?.id || '').trim();
                                    const pid = String(task?.parentTaskId || '').trim();
                                    if (!id || !pid || !groupTaskMap.has(pid)) return;
                                    if (!groupChildrenMap.has(pid)) groupChildrenMap.set(pid, []);
                                    groupChildrenMap.get(pid).push(id);
                                });
                                groupChildrenMap.forEach((arr) => arr.sort((a, b) => getOrder(a) - getOrder(b)));
                                const groupRootTasks = Array.from(groupTaskMap.keys())
                                    .filter((id) => {
                                        const task = groupTaskMap.get(id);
                                        if (!task) return false;
                                        const pid = String(task?.parentTaskId || '').trim();
                                        return !pid || !groupTaskMap.has(pid);
                                    })
                                    .map((id) => groupTaskMap.get(id))
                                    .filter(Boolean);
                                sortPoolTasksLikeChecklist(groupRootTasks);
                                const groupRootIds = groupRootTasks.map((task) => String(task?.id || '').trim()).filter(Boolean);
                                const h2DragTaskIds = items
                                    .map((task) => String(task?.id || '').trim())
                                    .filter((tid) => {
                                        if (!tid) return false;
                                        return !groupTaskMap.get(tid)?.__tmPoolLocked;
                                    });
                                const renderGroupTaskNode = (taskId, depth = 0) => {
                                    const task = groupTaskMap.get(String(taskId || '').trim());
                                    if (!task) return '';
                                    const tid = String(task?.id || '').trim();
                                    if (!tid) return '';
                                    const childIds = (groupChildrenMap.get(tid) || []).filter((cid) => groupTaskMap.has(cid));
                                    const collapsed = childIds.length ? __tmKanbanGetCollapsedSet().has(tid) : false;
                                    const toggleHtml = childIds.length
                                        ? `<button type="button" class="tm-whiteboard-pool-toggle${collapsed ? ' tm-whiteboard-pool-toggle--collapsed' : ''}" onclick="tmWhiteboardToggleTaskCollapse('${escSq(tid)}', event)" onmousedown="event.stopPropagation()" aria-expanded="${collapsed ? 'false' : 'true'}" title="${collapsed ? __tmT("calendar.expandSubtasks") : __tmT("calendar.collapseSubtasks")}">${__tmRenderToggleIcon(10, 0, 'tm-whiteboard-pool-toggle-icon', `transform:translate(-50%, -50%) rotate(${collapsed ? 0 : 90}deg);`)}</button>`
                                        : '';
                                    const indent = depth > 0 ? whiteboardPoolSubtaskIndent : 0;
                                    const doneCls = __tmIsTaskClosedForDisplay(task) ? ' tm-whiteboard-pool-item--done' : '';
                                    const parentCls = childIds.length ? ' tm-whiteboard-pool-item--parent' : '';
                                    const topCls = depth === 0 ? ' tm-whiteboard-pool-item--top' : '';
                                    const lockedCls = task?.__tmPoolLocked ? ' tm-whiteboard-pool-item--locked' : '';
                                    const selectedCls = poolSelectedSet.has(tid) ? ' tm-whiteboard-pool-item--selected' : '';
                                    const parentTaskTitleCls = depth === 0 ? ' tm-parent-task-title' : '';
                                    const draggableAttr = task?.__tmPoolLocked ? 'false' : 'true';
                                    const dragStartAttr = task?.__tmPoolLocked ? '' : ` ondragstart="tmWhiteboardPoolDragStart(event, '${escSq(tid)}', '${escSq(docId)}')"`;
                                    const dragEndAttr = task?.__tmPoolLocked ? '' : ' ondragend="tmWhiteboardPoolDragEnd(event)"';
                                    const mouseDownAttr = ` onmousedown="tmWhiteboardPoolItemMouseDown(event, '${escSq(tid)}', '${escSq(docId)}', ${task?.__tmPoolLocked ? 'true' : 'false'})"`;
                                    const titleDragAttr = task?.__tmPoolLocked ? '' : ` draggable="true"${mouseDownAttr} ondragstart="tmWhiteboardPoolDragStart(event, '${escSq(tid)}', '${escSq(docId)}')" ondragend="tmWhiteboardPoolDragEnd(event)"`;
                                    const itemTitle = task?.__tmPoolLocked ? __tmT("task.theParentTaskIsAlreadyOnTheWhiteboardAnd") : __tmT("task.dragToWhiteboard");
                                    const kidsHtml = (!collapsed && childIds.length)
                                        ? childIds.map((cid) => renderGroupTaskNode(cid, depth + 1)).join('')
                                        : '';
                                    return `
                                        <div class="tm-whiteboard-pool-node" style="padding-left:${indent}px;">
                                            <div class="tm-whiteboard-pool-item${doneCls}${parentCls}${topCls}${lockedCls}${selectedCls}" data-task-id="${esc(tid)}" draggable="${draggableAttr}"${mouseDownAttr}${dragStartAttr}${dragEndAttr} oncontextmenu="tmShowTaskContextMenu(event, '${escSq(tid)}')" title="${itemTitle}">
                                                ${__tmRenderTaskCheckboxWrap(tid, task, { checked: __tmIsTaskClosedForDisplay(task), stopMouseDown: true, stopPointerDown: true, stopClick: true, title: __tmT("task.completionStatus"), onchange: `tmWhiteboardSetDone('${escSq(tid)}', this.checked, event)`, collapsed: !!collapsed })}
                                                <span class="tm-whiteboard-pool-item-title${parentTaskTitleCls}"${titleDragAttr}><span class="tm-task-content-clickable" onclick="tmWhiteboardPoolTitleClick('${escSq(tid)}', event)"${__tmBuildTooltipAttrs(API.getTaskTitlePresentation(task?.markdown, String(task?.content || '').trim() || __tmT("kernel.noContent")).text, { side: 'bottom', ariaLabel: false })} style="${__tmBuildTaskTitleOpacityStyle(task, null, titleStyleBatch)}">${API.renderTaskContentHtml(task?.markdown, String(task?.content || '').trim() || __tmT("kernel.noContent"))}${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}</span></span>
                                                ${toggleHtml}
                                            </div>
                                            ${kidsHtml}
                                        </div>
                                    `;
                                };
                                if (!useDocH2Subgroup) {
                                    return groupRootIds.map((rid) => renderGroupTaskNode(rid, 0)).join('');
                                }
                                return `
                                    <div class="tm-whiteboard-pool-h2"
                                        draggable="${h2DragTaskIds.length ? 'true' : 'false'}"
                                        data-doc-id="${esc(docId)}"
                                        data-h2="${esc(groupLabel)}"
                                        data-task-ids="${esc(h2DragTaskIds.join(','))}"
                                        ${h2DragTaskIds.length ? `ondragstart="tmWhiteboardPoolH2DragStart(event, '${escSq(docId)}', '${escSq(groupLabel)}')" ondragend="tmWhiteboardPoolDragEnd(event)"` : ''}
                                        title="${h2DragTaskIds.length ? __tmT("task.dragThisSubheadingAndItsTasksToTheWhiteboard") : ''}">${__tmRenderHeadingLevelIconLabel(groupLabel, SettingsStore.data.taskHeadingLevel || 'h2', { size: 14, className: 'tm-whiteboard-pool-h2-text' })}<span> · ${items.length}</span></div>
                                    ${groupRootIds.map((rid) => renderGroupTaskNode(rid, 0)).join('')}
                                `;
                            }).join('')}
                        </div>
                    </section>
                `;
            };
            // The compact sidebar starts closed. Opening it or changing its
            // search mode triggers a render, so build only the active view.
            const whiteboardPoolSearchOpen = !!state.whiteboardPoolSearchOpen;
            const poolDocDataList = sidebarCollapsed || whiteboardPoolSearchOpen ? [] : poolSourceDocIds
                .map((docId) => buildWhiteboardPoolDocData(docId))
                .filter(Boolean);
            const showPoolRootDocBadge = poolGroupMode !== 'doc' && poolDocDataList.length > 1;
            const comparePoolRootEntries = (left, right) => {
                const lOrder = getOrder(left?.rootId);
                const rOrder = getOrder(right?.rootId);
                if (lOrder !== rOrder) return lOrder - rOrder;
                const lDocRank = poolDocRankMap.has(String(left?.docId || '').trim()) ? poolDocRankMap.get(String(left?.docId || '').trim()) : 999999;
                const rDocRank = poolDocRankMap.has(String(right?.docId || '').trim()) ? poolDocRankMap.get(String(right?.docId || '').trim()) : 999999;
                if (lDocRank !== rDocRank) return lDocRank - rDocRank;
                return __tmCompareTasksByDocFlow(left?.task || null, right?.task || null);
            };
            const poolRootEntries = poolDocDataList
                .flatMap((docData) => docData.rootIds.map((rootId) => ({
                    docId: docData.docId,
                    docData,
                    rootId,
                    task: docData.taskMap.get(rootId) || null,
                })))
                .filter((entry) => !!entry?.task && !!String(entry?.rootId || '').trim())
                .sort(comparePoolRootEntries);
            const completedPoolRootEntries = separateCompletedPoolRootGroup
                ? poolRootEntries.filter((entry) => __tmIsTaskDoneForTailGroup(entry?.task))
                : [];
            const groupedPoolRootEntries = separateCompletedPoolRootGroup
                ? poolRootEntries.filter((entry) => !__tmIsTaskDoneForTailGroup(entry?.task))
                : poolRootEntries;
            const pinnedPoolRootEntries = poolPinWithinGroups
                ? []
                : groupedPoolRootEntries.filter((entry) => isPoolActivePinnedTask(entry?.task));
            const regularPoolRootEntries = poolPinWithinGroups
                ? groupedPoolRootEntries.slice()
                : groupedPoolRootEntries.filter((entry) => !isPoolActivePinnedTask(entry?.task));
            const completedPoolTaskIds = new Set(completedPoolRootEntries.map((entry) => String(entry?.rootId || '').trim()).filter(Boolean));
            const pinnedPoolTaskIds = new Set();
            pinnedPoolRootEntries.forEach((entry) => {
                const visit = (taskId) => {
                    const id = String(taskId || '').trim();
                    if (!id || pinnedPoolTaskIds.has(id)) return;
                    pinnedPoolTaskIds.add(id);
                    (entry?.docData?.childrenMap?.get(id) || []).forEach((childId) => visit(childId));
                };
                visit(entry?.rootId);
            });
            const buildPoolSectionTitleHtml = (section) => {
                const label = String(section?.label || '').trim();
                const labelColor = String(section?.labelColor || '').trim();
                if (section?.kind === 'pinned') {
                    return __tmRenderIconLabel('pin', label || __tmT("kernel.pin"), {
                        style: labelColor ? `color:${labelColor};` : 'color:var(--tm-pinned-color);',
                    });
                }
                if (section?.kind === 'headingName') {
                    return __tmRenderHeadingLevelIconLabel(label, SettingsStore.data.taskHeadingLevel || 'h2');
                }
                if (section?.kind === 'task') {
                    return __tmRenderIconLabel('puzzle', label || __tmT("kernel.untitledTask"), {
                        style: labelColor ? `color:${labelColor};` : '',
                    });
                }
                if (section?.kind === 'completed') {
                    return `<span style='color:var(--tm-secondary-text);'>${esc(label || __tmT("calendar.completedTasks"))}</span>`;
                }
                if (section?.kind === 'none') {
                    return `<span>${esc(label || __tmT("task.allTasks"))}</span>`;
                }
                if (section?.kind === 'time') {
                    const rawHtml = String(section?.labelHtml || '').trim();
                    const safeHtml = rawHtml || esc(label);
                    return `<span${labelColor ? ` style="color:${esc(labelColor)};"` : ''}>${safeHtml}</span>`;
                }
                return `<span${labelColor ? ` style="color:${esc(labelColor)};"` : ''}>${esc(label)}</span>`;
            };
            const renderWhiteboardPoolGroupedSection = (section, options = {}) => {
                if (!section || !Array.isArray(section.rootEntries) || !section.rootEntries.length) return '';
                const entryByTaskId = new Map(section.rootEntries.map((entry) => [String(entry?.rootId || '').trim(), entry]));
                const preferTimeGroupSort = !!SettingsStore.data.groupSortByBestSubtaskTimeInTimeQuadrant
                    && (section?.kind === 'time' || section?.kind === 'quadrant');
                const sectionTasks = section.rootEntries.map((entry) => entry?.task).filter(Boolean);
                const sortedTasks = sortPoolTasksLikeChecklist(
                    sectionTasks,
                    preferTimeGroupSort ? comparePoolByTimePriority : null
                );
                if (section?.kind === 'completed') {
                    sortedTasks.sort((left, right) => __tmCompareCompletedTasksRecentFirst(left, right, (a, b) => getOrder(a?.id) - getOrder(b?.id)));
                }
                const rootEntries = sortedTasks
                    .map((task) => entryByTaskId.get(String(task?.id || '').trim()))
                    .filter(Boolean);
                const taskCount = section?.kind === 'completed'
                    ? rootEntries.length
                    : rootEntries.reduce((sum, entry) => {
                        const count = Number(entry?.docData?.countTreeNodes?.(entry?.rootId)) || 0;
                        return sum + count;
                    }, 0);
                const showDocBadge = typeof options?.showDocBadge === 'boolean'
                    ? options.showDocBadge
                    : showPoolRootDocBadge;
                const kind = String(section?.kind || 'group').trim() || 'group';
                const key = String(section?.key || section?.label || 'all').trim() || 'all';
                const label = String(section?.label || '').trim() || __tmT("task.group");
                const sectionKey = `${kind}:${key}`;
                const sectionHead = renderWhiteboardPoolSectionHead({
                    sectionKey,
                    titleHtml: buildPoolSectionTitleHtml(section),
                    count: taskCount,
                    label,
                });
                const collapsed = sectionHead.collapsed;
                const renderCompletedGroups = (groups) => groups.map((group) => {
                    const titleHtml = group.kind === 'done-doc' ? __tmRenderDocGroupLabel(group.docId, group.label)
                        : (group.kind === 'done-h2' ? __tmRenderHeadingLevelIconLabel(group.label, group.headingLevel) : esc(group.label));
                    const head = renderWhiteboardPoolSectionHead({ sectionKey: group.key, titleHtml, count: group.count, label: group.label });
                    const body = group.groups ? renderCompletedGroups(group.groups) : group.items.map((task) => {
                        const entry = entryByTaskId.get(String(task.id));
                        return entry?.docData.renderPoolTaskNode(entry.rootId, 0, { showDocBadge }) || '';
                    }).join('');
                    return `${head.html}<div class="tm-whiteboard-pool-list"${head.collapsed ? ' hidden' : ''}>${body}</div>`;
                }).join('');
                const bodyHtml = section.kind === 'completed'
                    ? renderCompletedGroups(__tmBuildCompletedTaskGroups(sortedTasks, { parentKey: __tmBuildCompletedRootGroupKey('whiteboard-pool'), fallbackCompare: (a, b) => getOrder(a.id) - getOrder(b.id) }))
                    : rootEntries.map((entry) => entry.docData.renderPoolTaskNode(entry.rootId, 0, { showDocBadge })).join('');
                return `
                    <section class="tm-whiteboard-pool-doc${collapsed ? ' tm-whiteboard-pool-doc--collapsed' : ''}" data-pool-section-key="${esc(sectionKey)}">
                        ${sectionHead.html}
                        <div class="tm-whiteboard-pool-list"${collapsed ? ' hidden' : ''}>
                            ${bodyHtml}
                        </div>
                    </section>
                `;
            };
            const whiteboardPoolSearchKeyword = String(state.whiteboardPoolSearchKeyword || '').trim();
            const poolSearchDocRankMap = new Map((isGlobalBoardMode ? poolSourceDocIds : selectedDocIds).map((id, idx) => [String(id || '').trim(), idx]));
            const poolSearchTaskMap = new Map();
            const indexPoolSearchTasks = () => {
                (isGlobalBoardMode ? globalCanvasSourceDocIds : selectedDocIds).forEach((docIdRaw) => {
                    const docId = String(docIdRaw || '').trim();
                    if (!docId) return;
                    byDoc.get(docId)?.forEach((task) => {
                        const id = String(task?.id || '').trim();
                        if (!id || task?.__tmGhost || poolSearchTaskMap.has(id)) return;
                        poolSearchTaskMap.set(id, { ...(task || {}), __tmSearchDocId: docId });
                    });
                });
                Object.keys(placedMap || {}).forEach((taskId) => {
                    const id = String(taskId || '').trim();
                    if (!id || !placedMap[id] || poolSearchTaskMap.has(id)) return;
                    const posDocId = String(posMap?.[id]?.docId || '').trim();
                    const live = (isGlobalBoardMode ? globalWhiteboardTaskMap.get(id) : null) || state.flatTasks?.[id];
                    if (!live || typeof live !== 'object') return;
                    if (globalThis.__tmProjectVisibility?.isTaskHidden(live, globalWhiteboardTaskMap)) return;
                    const docId = String(live?.root_id || live?.docId || posDocId).trim();
                    if (!docId) return;
                    if (__tmIsInboxHiddenFromAllTab(docId)) return;
                    if (!isGlobalBoardMode && !docIdSet.has(docId)) return;
                    const task = live;
                    if (!task || (!showDoneTasks && !(__tmIsTaskActive(task) || (showCanceledTasks && __tmIsTaskCanceled(task))))) return;
                    poolSearchTaskMap.set(id, { ...(task || {}), __tmSearchDocId: docId });
                });
            };
            const getPoolSearchTaskLike = (taskId) => {
                const id = String(taskId || '').trim();
                if (!id) return null;
                const live = (isGlobalBoardMode ? globalWhiteboardTaskMap.get(id) : null) || state.flatTasks?.[id];
                if (live && typeof live === 'object') return live;
                const fromSearch = poolSearchTaskMap.get(id);
                if (fromSearch && typeof fromSearch === 'object') return fromSearch;
                const snap = snapMap?.[id];
                if (!snap || typeof snap !== 'object') return null;
                return {
                    id,
                    root_id: String(snap.docId || '').trim(),
                    docId: String(snap.docId || '').trim(),
                    parentTaskId: String(snap.parentTaskId || '').trim(),
                    done: !!snap.done,
                };
            };
            const isPoolSearchTaskOnWhiteboard = (taskId) => {
                let cur = String(taskId || '').trim();
                if (!cur) return false;
                if (placedMap[cur]) return true;
                const seen = new Set();
                while (cur && !seen.has(cur)) {
                    seen.add(cur);
                    if (isDetachedTask(cur)) return false;
                    const task = getPoolSearchTaskLike(cur);
                    const pid = String(task?.parentTaskId || '').trim();
                    if (!pid) return false;
                    if (placedMap[pid]) return true;
                    cur = pid;
                }
                return false;
            };
            const getPoolSearchText = (task) => {
                const docId = String(task?.__tmSearchDocId || task?.root_id || task?.docId || '').trim();
                return [
                    task?.content,
                    task?.markdown,
                    task?.remark,
                    task?.custom_remark,
                    task?.h2,
                    task?.h2Path,
                    docNameById.get(docId) || '',
                ].map((x) => String(x || '')).join('\n').toLowerCase();
            };
            const buildWhiteboardPoolSearchResults = (keywordRaw = '') => {
                const query = String(keywordRaw || '').trim().toLowerCase();
                if (query && !poolSearchTaskMap.size) indexPoolSearchTasks();
                return query ? Array.from(poolSearchTaskMap.values())
                    .filter((task) => showDoneTasks || __tmIsTaskActive(task) || (showCanceledTasks && __tmIsTaskCanceled(task)))
                    .filter((task) => getPoolSearchText(task).includes(query))
                    .sort((a, b) => {
                        const ad = String(a?.__tmSearchDocId || a?.root_id || a?.docId || '').trim();
                        const bd = String(b?.__tmSearchDocId || b?.root_id || b?.docId || '').trim();
                        const ar = poolSearchDocRankMap.has(ad) ? poolSearchDocRankMap.get(ad) : 999999;
                        const br = poolSearchDocRankMap.has(bd) ? poolSearchDocRankMap.get(bd) : 999999;
                        if (ar !== br) return ar - br;
                        const ao = getOrder(a?.id);
                        const bo = getOrder(b?.id);
                        if (ao !== bo) return ao - bo;
                        return __tmCompareTasksByDocFlow(a, b);
                    })
                    : [];
            };
            const renderWhiteboardPoolSearchResults = (keywordRaw = '') => {
                const keyword = String(keywordRaw || '').trim();
                const poolSearchResults = buildWhiteboardPoolSearchResults(keyword);
                if (!keyword) {
                    return `<div class="tm-whiteboard-pool-empty">${__tmT("task.typeKeywordsToSearchTasks")}</div>`;
                }
                if (!poolSearchResults.length) {
                    return `<div class="tm-whiteboard-pool-empty">${__tmT("task.noMatchingTasks")}</div>`;
                }
                return `
                    <section class="tm-whiteboard-pool-doc tm-whiteboard-pool-search-results">
                        <header class="tm-whiteboard-pool-doc-head">${__tmT("task.searchResults", { length: poolSearchResults.length })}</header>
                        <div class="tm-whiteboard-pool-list">
                            ${poolSearchResults.map((task) => {
                                const tid = String(task?.id || '').trim();
                                if (!tid) return '';
                                const docId = String(task?.__tmSearchDocId || task?.root_id || task?.docId || '').trim();
                                const placed = isPoolSearchTaskOnWhiteboard(tid);
                                const selectedCls = poolSelectedSet.has(tid) ? ' tm-whiteboard-pool-item--selected' : '';
                                const taskDone = __tmIsTaskClosedForDisplay(task);
                                const doneCls = taskDone ? ' tm-whiteboard-pool-item--done' : '';
                                const placedCls = placed ? ' tm-whiteboard-pool-item--placed' : '';
                                const draggableAttr = placed ? 'false' : 'true';
                                const blockedPressAttr = placed ? ' onpointerdown="tmWhiteboardPoolSearchPressGuard(event)" onmousedown="tmWhiteboardPoolSearchPressGuard(event)"' : '';
                                const mouseDownAttr = placed ? '' : ` onmousedown="tmWhiteboardPoolItemMouseDown(event, '${escSq(tid)}', '${escSq(docId)}', false)"`;
                                const blockedDragStartAttr = ' ondragstart="event.preventDefault();event.stopPropagation();return false"';
                                const dragStartAttr = placed ? blockedDragStartAttr : ` ondragstart="tmWhiteboardPoolDragStart(event, '${escSq(tid)}', '${escSq(docId)}')"`;
                                const dragEndAttr = placed ? '' : ' ondragend="tmWhiteboardPoolDragEnd(event)"';
                                const titleDragAttr = placed
                                    ? ` draggable="false"${blockedDragStartAttr}`
                                    : ` draggable="true"${mouseDownAttr} ondragstart="tmWhiteboardPoolDragStart(event, '${escSq(tid)}', '${escSq(docId)}')" ondragend="tmWhiteboardPoolDragEnd(event)"`;
                                const contentDragAttr = placed
                                    ? ` draggable="false"${blockedDragStartAttr}`
                                    : ` draggable="true"${mouseDownAttr} ondragstart="tmWhiteboardPoolDragStart(event, '${escSq(tid)}', '${escSq(docId)}')" ondragend="tmWhiteboardPoolDragEnd(event)"`;
                                const itemTitle = placed ? __tmT("task.clickToLocateTheWhiteboardCard") : __tmT("task.clickToOpenTheOriginalDocumentDragToThe");
                                return `
                                    <div class="tm-whiteboard-pool-item tm-whiteboard-pool-search-item${doneCls}${placedCls}${selectedCls}" data-task-id="${esc(tid)}" data-doc-id="${esc(docId)}" data-tm-pool-search-result="1" data-tm-pool-placed="${placed ? '1' : '0'}" draggable="${draggableAttr}" onclick="tmWhiteboardSearchResultClick('${escSq(tid)}', event)" oncontextmenu="tmShowTaskContextMenu(event, '${escSq(tid)}')"${blockedPressAttr}${mouseDownAttr}${dragStartAttr}${dragEndAttr} title="${esc(itemTitle)}">
                                        ${__tmRenderTaskCheckboxWrap(tid, task, { checked: taskDone, stopMouseDown: true, stopPointerDown: true, stopClick: true, title: __tmT("task.completionStatus"), onchange: `tmWhiteboardSetDone('${escSq(tid)}', this.checked, event)` })}
                                        <span class="tm-whiteboard-pool-item-prefix" title="${esc(docNameById.get(docId) || __tmT("task.unknownDocument"))}">${__tmRenderDocIcon(docId, { fallbackText: '📄', size: 12 })}</span>
                                        <span class="tm-whiteboard-pool-item-title"${titleDragAttr}><span class="tm-task-content-clickable"${contentDragAttr}${__tmBuildTooltipAttrs(API.getTaskTitlePresentation(task?.markdown, String(task?.content || '').trim() || __tmT("kernel.noContent")).text, { side: 'bottom', ariaLabel: false })} style="${__tmBuildTaskTitleOpacityStyle(task, null, titleStyleBatch)}">${API.renderTaskContentHtml(task?.markdown, String(task?.content || '').trim() || __tmT("kernel.noContent"))}${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}</span></span>
                                        <span class="tm-badge tm-badge--count tm-whiteboard-pool-search-status${placed ? ' tm-whiteboard-pool-search-status--placed' : ''}">${placed ? __tmT("task.onWhiteboard") : __tmT("task.notAdded")}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </section>
                `;
            };
            state.__tmRenderWhiteboardPoolSearchResultsHtml = () => renderWhiteboardPoolSearchResults(state.whiteboardPoolSearchKeyword);
            const pinnedPoolHtml = !sidebarCollapsed && pinnedPoolRootEntries.length
                ? renderWhiteboardPoolGroupedSection({
                    kind: 'pinned',
                    key: 'pinned_root_tasks',
                    label: __tmT("kernel.pin"),
                    labelColor: 'var(--tm-pinned-color)',
                    rootEntries: pinnedPoolRootEntries,
                }, { showDocBadge: poolDocDataList.length > 1 })
                : '';
            const completedPoolHtml = !sidebarCollapsed && completedPoolRootEntries.length
                ? renderWhiteboardPoolGroupedSection({
                    kind: 'completed',
                    key: 'whiteboard-pool',
                    label: __tmT("calendar.completedTasks"),
                    rootEntries: completedPoolRootEntries,
                }, { showDocBadge: poolDocDataList.length > 1 })
                : '';
            let poolHtml = '';
            if (!sidebarCollapsed && poolGroupMode === 'doc') {
                poolHtml = poolDocDataList
                    .map((docData) => renderWhiteboardPoolDocSection(docData, { excludedTaskIds: new Set([...pinnedPoolTaskIds, ...completedPoolTaskIds]) }))
                    .join('');
            } else if (!sidebarCollapsed && poolGroupMode === 'time') {
                const groups = new Map();
                regularPoolRootEntries.forEach((entry) => {
                    const info = getPoolTimeGroupInfo(entry.task);
                    if (!groups.has(info.key)) {
                        groups.set(info.key, {
                            kind: 'time',
                            key: info.key,
                            label: info.label,
                            labelHtml: info.labelHtml,
                            labelColor: getPoolTimeGroupLabelColor(info),
                            sortValue: Number(info.sortValue),
                            rootEntries: [],
                        });
                    }
                    groups.get(info.key).rootEntries.push(entry);
                });
                poolHtml = Array.from(groups.values())
                    .sort((a, b) => Number(a?.sortValue) - Number(b?.sortValue))
                    .map((section) => renderWhiteboardPoolGroupedSection(section))
                    .join('');
            } else if (!sidebarCollapsed && poolGroupMode === 'quadrant') {
                const groups = new Map();
                regularPoolRootEntries.forEach((entry) => {
                    const info = getPoolQuadrantGroupInfo(entry.task);
                    if (!info) return;
                    if (!groups.has(info.key)) {
                        groups.set(info.key, {
                            kind: 'quadrant',
                            key: info.key,
                            label: info.label,
                            labelColor: info.labelColor,
                            sortValue: Number(info.sortValue),
                            rootEntries: [],
                        });
                    }
                    groups.get(info.key).rootEntries.push(entry);
                });
                poolHtml = Array.from(groups.values())
                    .sort((a, b) => Number(a?.sortValue) - Number(b?.sortValue))
                    .map((section) => renderWhiteboardPoolGroupedSection(section))
                    .join('');
            } else if (!sidebarCollapsed && (poolGroupMode === 'task' || poolGroupMode === 'headingName')) {
                const groups = new Map();
                regularPoolRootEntries.forEach((entry) => {
                    const byHeading = poolGroupMode === 'headingName';
                    const content = byHeading ? __tmGetHeadingNameLabel(entry.task) : String(entry?.task?.content || '').trim();
                    if (!content) return;
                    const safeContent = String(content).replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
                    const key = byHeading ? __tmGetHeadingNameKey(entry.task) : `task_${safeContent}`;
                    if (!groups.has(key)) {
                        groups.set(key, {
                            kind: poolGroupMode,
                            key,
                            label: content,
                            labelColor: 'var(--tm-primary-color)',
                            rootEntries: [],
                        });
                    }
                    groups.get(key).rootEntries.push(entry);
                });
                poolHtml = Array.from(groups.values())
                    .map((section) => renderWhiteboardPoolGroupedSection(section))
                    .join('');
            } else if (!sidebarCollapsed) {
                const hasSeparatePinnedGroup = pinnedPoolRootEntries.length > 0;
                poolHtml = regularPoolRootEntries.length
                    ? renderWhiteboardPoolGroupedSection({
                        kind: hasSeparatePinnedGroup ? 'normal' : 'none',
                        key: hasSeparatePinnedGroup ? 'normal_root_tasks' : 'all',
                        label: hasSeparatePinnedGroup ? __tmT("ai.normal") : __tmT("task.allTasks"),
                        rootEntries: regularPoolRootEntries,
                    })
                    : '';
            }
            poolHtml = `${pinnedPoolHtml}${poolHtml}`;
            poolHtml = poolHtml + completedPoolHtml;
            const poolContentHtml = sidebarCollapsed
                ? '<div class="tm-whiteboard-pool-deferred" data-tm-whiteboard-pool-deferred="1" aria-hidden="true"></div>'
                : (whiteboardPoolSearchOpen
                    ? renderWhiteboardPoolSearchResults(whiteboardPoolSearchKeyword)
                    : (poolHtml || `<div class="tm-whiteboard-pool-empty">${__tmT("task.noTasksAvailableToDragOut")}</div>`));

            let whiteboardLayoutStateDirty = false;
            if (posDirty) {
                if (isGlobalBoardMode) {
                    __tmPatchWhiteboardGlobalBoardState(globalWhiteboardGroupId, { nodePos: posMap }, { keepEmpty: true });
                } else {
                    SettingsStore.data.whiteboardNodePos = posMap;
                    try { SettingsStore.syncToLocal(); } catch (e) {}
                }
                whiteboardLayoutStateDirty = true;
            }
            if (placedDirty) {
                if (isGlobalBoardMode) {
                    __tmPatchWhiteboardGlobalBoardState(globalWhiteboardGroupId, { placedTaskIds: placedMap }, { keepEmpty: true });
                } else {
                    SettingsStore.data.whiteboardPlacedTaskIds = placedMap;
                    try { SettingsStore.syncToLocal(); } catch (e) {}
                }
                whiteboardLayoutStateDirty = true;
            }
            if (whiteboardLayoutStateDirty) {
                try { WhiteboardStore?.syncFromSettings?.(SettingsStore.data, 'render-layout-normalize'); } catch (e) {}
                try { SettingsStore.save().catch(() => null); } catch (e) {}
            }

            const whiteboardTool = String(SettingsStore.data.whiteboardTool || 'pan').trim();
            const whiteboardDrawingToolsEnabled = !isAllTabsView || isGlobalBoardMode;
            const whiteboardDrawingModeActive = whiteboardDrawingToolsEnabled && !drawingConfig.hidden && (whiteboardTool === 'pen' || whiteboardTool === 'highlighter' || whiteboardTool === 'eraser');
            const compactWhiteboardToolbar = !!(isMobile || isDockHost);
            const whiteboardClickLinkMode = state.whiteboardClickLinkMode === true;
            const baseViewportToolClass = whiteboardTool === 'pan'
                ? ' tm-whiteboard-viewport--tool-pan'
                : (whiteboardDrawingModeActive ? ` tm-whiteboard-viewport--tool-${whiteboardTool}` : (whiteboardTool === 'frame' ? ' tm-whiteboard-viewport--tool-frame' : ''));
            const viewportToolClass = `${baseViewportToolClass}${whiteboardClickLinkMode ? ' tm-whiteboard-viewport--click-link' : ''}`;
            const sidebarWidth = Math.max(220, Math.min(520, Math.round(Number(SettingsStore.data.whiteboardSidebarWidth) || 300)));
            const layoutClass = sidebarCollapsed ? ' tm-whiteboard-layout--sidebar-collapsed' : '';
            const navigatorHidden = !!SettingsStore.data.whiteboardNavigatorHidden;
            const navigatorReadyAttr = (!navigatorHidden && state.whiteboardNavigatorModel) ? ' data-tm-ready="1"' : '';
            const sidebarToggleLabel = sidebarCollapsed ? __tmT("task.expandSidebar") : __tmT("task.collapseSidebar2");
            const sidebarToggleGlyph = sidebarCollapsed ? '☰' : '⟨';
            const compactSidebarToggleHtml = compactSidebarHost
                ? `<button type="button" class="tm-btn tm-btn-info bc-btn bc-btn--sm tm-whiteboard-sidebar-title-toggle" onclick="tmWhiteboardToggleSidebar(event)"${__tmBuildTooltipAttrs(__tmT("task.collapseTaskPool"), { side: 'bottom' })}>⟨</button>`
                : '';
            const whiteboardPluginFullscreen = !!state.whiteboardPluginFullscreen;
            const whiteboardBottomMoreOpen = !!state.whiteboardBottomMoreOpen;
            const renderWhiteboardBackgroundPicker = () => `<div class="tm-whiteboard-background-picker" role="group" aria-label="${esc(__tmT('task.whiteboardBackground'))}" onpointerdown="event.stopPropagation()" onclick="event.stopPropagation()" ondblclick="event.stopPropagation()">
                <div class="tm-whiteboard-background-picker__title">${esc(__tmT('task.whiteboardBackground'))}</div>
                <div class="tm-whiteboard-background-picker__options">${__tmWhiteboardBackgroundPresets.map(preset => {
                    const label = __tmT(preset.labelKey);
                    const title = preset.id === 'gray' ? __tmT('task.whiteboardBackgroundDefault', { name: label }) : label;
                    return `<button type="button" class="tm-whiteboard-background-option" data-tm-whiteboard-background="${preset.id}" data-tm-whiteboard-background-option="${preset.id}" aria-pressed="${whiteboardBackground === preset.id ? 'true' : 'false'}" aria-label="${esc(title)}" title="${esc(title)}" onclick="tmWhiteboardSetBackground('${preset.id}', event)"><span class="tm-whiteboard-background-option__swatch" aria-hidden="true"></span><span>${esc(label)}</span></button>`;
                }).join('')}</div>
            </div>`;
            const renderWhiteboardToolbarButton = ({ label, icon, onclick, active = false, pressed = null, extraClass = '', createTool = '' }) => {
                const cls = `tm-btn tm-btn-info bc-btn bc-btn--sm tm-whiteboard-toolbar-btn${active ? ' tm-whiteboard-toolbar-btn--active' : ''}${extraClass ? ` ${extraClass}` : ''}`;
                const ariaPressed = pressed == null ? '' : ` aria-pressed="${pressed ? 'true' : 'false'}"`;
                const dragAttrs = createTool ? ` data-tm-whiteboard-create-tool="${createTool}" onpointerdown="tmWhiteboardToolPointerDown(event, '${createTool}')"` : '';
                return `<button type="button" class="${cls}" onclick="${onclick}"${dragAttrs}${ariaPressed}${__tmBuildTooltipAttrs(createTool ? __tmT("task.dragOntoTheWhiteboardToCreate", { label: label }) : label, { side: 'top' })}>${__tmPhosphorBoldSvg(icon, { size: 20, className: 'tm-whiteboard-toolbar-btn__icon', style: 'width:20px;height:20px;min-width:20px;min-height:20px;max-width:20px;max-height:20px;' })}</button>`;
            };
            const renderWhiteboardToolbarSeparator = () => '<span class="tm-whiteboard-toolbar-separator" aria-hidden="true"></span>';
            const renderWhiteboardBottomMoreItem = ({ label, icon, onclick, danger = false, disabled = false }) => {
                const cls = `tm-whiteboard-bottom-more-item${danger ? ' tm-whiteboard-bottom-more-item--danger' : ''}`;
                return `<button type="button" class="${cls}" onclick="${onclick}"${disabled ? ' disabled' : ''}>${__tmPhosphorBoldSvg(icon, { size: 16, className: 'tm-whiteboard-bottom-more-item__icon' })}<span>${esc(label)}</span></button>`;
            };
            const renderDrawingToolButton = ({ label, icon, onclick, active = false, danger = false, disabled = false, extraClass = '' }) => {
                const cls = `tm-btn ${danger ? 'tm-btn-danger' : 'tm-btn-info'} bc-btn bc-btn--sm tm-whiteboard-drawing-tool-btn${active ? ' tm-whiteboard-drawing-tool-btn--active' : ''}${disabled ? ' tm-whiteboard-drawing-tool-btn--disabled' : ''}${extraClass ? ` ${extraClass}` : ''}`;
                return `<button type="button" class="${cls}" onclick="${onclick}" aria-pressed="${active ? 'true' : 'false'}"${disabled ? ' disabled' : ''}${__tmBuildTooltipAttrs(label, { side: 'left' })}>${__tmPhosphorBoldSvg(icon, { size: 20, className: 'tm-whiteboard-drawing-tool-btn__icon', style: 'width:20px;height:20px;min-width:20px;min-height:20px;max-width:20px;max-height:20px;' })}</button>`;
            };
            const renderWhiteboardDrawingToolbar = () => {
                if (!whiteboardDrawingModeActive) return '';
                const cfg = drawingConfig;
                const activeColor = whiteboardTool === 'highlighter' ? cfg.highlighterColor : cfg.penColor;
                const activeWidth = whiteboardTool === 'highlighter'
                    ? cfg.highlighterWidth
                    : (whiteboardTool === 'eraser' ? cfg.eraserWidth : cfg.penWidth);
                const activeWidthValue = Math.round(Math.max(1, Math.min(64, Number(activeWidth) || 4)) * 10) / 10;
                const widthRange = whiteboardTool === 'highlighter'
                    ? { min: 4, max: 48 }
                    : (whiteboardTool === 'eraser' ? { min: 6, max: 64 } : { min: 1, max: 24 });
                const selectedStrokeCount = Math.max(
                    String(state.whiteboardSelectedStrokeId || '').trim() ? 1 : 0,
                    Array.isArray(state.whiteboardMultiSelectedStrokeIds) ? state.whiteboardMultiSelectedStrokeIds.length : 0
                );
                const drawingUndoStack = Array.isArray(state.whiteboardDrawingUndoStack) ? state.whiteboardDrawingUndoStack : [];
                const drawingUndoKey = isGlobalBoardMode
                    ? `global:${String(globalWhiteboardGroupId || '').trim() || 'all'}`
                    : (String(state.activeDocId || '').trim() ? `doc:${String(state.activeDocId || '').trim()}` : '');
                const canUndoDrawing = !!drawingUndoKey && drawingUndoStack.some((entry) => String(entry?.key || '').trim() === drawingUndoKey);
                const customColors = ['#1f2937', '#2f6fed', '#ef4444', '#64748b', '#0f766e', '#0891b2', '#16a34a', '#f59e0b', '#db2777', '#7c3aed'];
                const activeColorLower = String(activeColor || '').toLowerCase();
                const currentColor = /^#[0-9a-fA-F]{6}$/.test(activeColorLower) ? activeColorLower : '#1f2937';
                const moreColorsOpen = !!state.whiteboardDrawingMoreColorsOpen;
                const actionsOpen = !!state.whiteboardDrawingActionsOpen;
                const renderColorSwatch = (color) => `<button type="button" class="tm-whiteboard-drawing-swatch${activeColorLower === color ? ' is-active' : ''}" style="--tm-whiteboard-drawing-swatch:${esc(color)};" onclick="tmWhiteboardSetDrawingColor('${escSq(color)}', event)"${__tmBuildTooltipAttrs(__tmT("task.color", { color: color }), { side: 'left' })}></button>`;
                const renderCustomColorButton = () => {
                    const cls = `tm-whiteboard-drawing-custom-color is-active${moreColorsOpen ? ' is-open' : ''}`;
                    return `<button type="button" class="${cls}" style="--tm-whiteboard-drawing-custom-color:${esc(currentColor)};" onclick="tmWhiteboardToggleDrawingMoreColors(event)" aria-pressed="${moreColorsOpen ? 'true' : 'false'}"${__tmBuildTooltipAttrs(moreColorsOpen ? __tmT("task.hideColors") : __tmT("task.pickAColor"), { side: 'left' })}></button>`;
                };
                return `
                    <div class="tm-whiteboard-drawing-toolbar" data-tm-whiteboard-drawing-toolbar="1">
                        <div class="tm-whiteboard-drawing-toolbar__group">
                            ${renderDrawingToolButton({ label: __tmT("task.pen"), icon: 'pencil', onclick: "tmWhiteboardSetTool('pen')", active: whiteboardTool === 'pen' })}
                            ${renderDrawingToolButton({ label: __tmT("task.highlighter"), icon: 'highlighter', onclick: "tmWhiteboardSetTool('highlighter')", active: whiteboardTool === 'highlighter' })}
                            ${renderDrawingToolButton({ label: __tmT("task.eraser"), icon: 'eraser', onclick: "tmWhiteboardSetTool('eraser')", active: whiteboardTool === 'eraser' })}
                        </div>
                        <div class="tm-whiteboard-drawing-toolbar__group">
                            ${renderDrawingToolButton({ label: __tmT("task.undoHandwritingCtrlZ"), icon: 'arrow-counter-clockwise', onclick: 'tmWhiteboardUndoDrawing(event)', disabled: !canUndoDrawing })}
                        </div>
                        <div class="tm-whiteboard-drawing-toolbar__group tm-whiteboard-drawing-toolbar__colors">
                            ${renderCustomColorButton()}
                            ${moreColorsOpen ? `<div class="tm-whiteboard-drawing-color-panel" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.morecolor")}">${customColors.map(renderColorSwatch).join('')}</div>` : ''}
                        </div>
                        <div class="tm-whiteboard-drawing-toolbar__group tm-whiteboard-drawing-toolbar__widths">
                            <input class="tm-whiteboard-drawing-width-slider" type="range" min="${widthRange.min}" max="${widthRange.max}" step="0.1" value="${activeWidthValue}" oninput="tmWhiteboardSetDrawingWidth(this.value, event, { persist: false, render: false })" onchange="tmWhiteboardSetDrawingWidth(this.value, event)" aria-label="${whiteboardTool === 'eraser' ? __tmT("task.eraserSize") : __tmT("task.strokeWidth")}"${__tmBuildTooltipAttrs(`${activeWidthValue}px`, { side: 'left' })}>
                            <span class="tm-whiteboard-drawing-width-value">${activeWidthValue}</span>
                        </div>
                        <div class="tm-whiteboard-drawing-toolbar__group tm-whiteboard-drawing-toolbar__actions">
                            ${renderDrawingToolButton({ label: __tmT("task.moreHandwritingActions"), icon: 'dots-three', onclick: 'tmWhiteboardToggleDrawingActions(event)', active: actionsOpen })}
                            ${actionsOpen ? `<div class="tm-whiteboard-drawing-actions-panel">
                                ${renderDrawingToolButton({ label: __tmT("task.clearCurrentHandwriting"), icon: 'trash', onclick: 'tmWhiteboardClearDrawings(event)', danger: true })}
                            </div>` : ''}
                        </div>
                    </div>
                `;
            };
            const poolSearchBarHtml = whiteboardPoolSearchOpen ? `
                <div class="tm-whiteboard-pool-searchbar" role="search">
                    <input id="tmWhiteboardPoolSearchInput" class="b3-text-field tm-whiteboard-pool-searchbar__input" type="search" value="${esc(whiteboardPoolSearchKeyword)}" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("task.searchTaskPool")}" autocomplete="off" spellcheck="false" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.searchTaskPool")}" oncompositionstart="tmWhiteboardPoolSearchCompositionStart(event)" oncompositionend="tmWhiteboardPoolSearchCompositionEnd(event)" oninput="tmWhiteboardPoolSearchInput(event)" onmousedown="event.stopPropagation()" onclick="event.stopPropagation()" onkeydown="if(event.key==='Escape'){tmWhiteboardTogglePoolSearch(event)}">
                    <button type="button" class="tm-btn tm-btn-info bc-btn bc-btn--sm tm-whiteboard-pool-searchbar__btn" onclick="tmWhiteboardClearPoolSearch(event)"${__tmBuildTooltipAttrs(__tmT("task.clearSearch2"), { side: 'bottom' })}>${__tmPhosphorBoldSvg('x-circle', { size: 15, className: 'tm-whiteboard-pool-searchbar__btn-icon' })}</button>
                    <button type="button" class="tm-btn tm-btn-info bc-btn bc-btn--sm tm-whiteboard-pool-searchbar__btn" onclick="tmWhiteboardTogglePoolSearch(event)"${__tmBuildTooltipAttrs(__tmT("task.closeSearch"), { side: 'bottom' })}>${__tmPhosphorBoldSvg('x', { size: 15, className: 'tm-whiteboard-pool-searchbar__btn-icon' })}</button>
                </div>
            ` : '';
            return `
                <div class="tm-body tm-body--whiteboard${bodyAnimClass}" id="tmWhiteboardBody" data-tm-whiteboard-background="${whiteboardBackground}">
                    <div class="tm-whiteboard-layout${layoutClass}" style="--tm-wb-sidebar-width:${sidebarWidth}px;">
                        <aside class="tm-whiteboard-sidebar">
                            <div class="tm-whiteboard-sidebar-scroll" onscroll="tmWhiteboardSidebarScroll(event)">
                                <div class="tm-whiteboard-sidebar-title-row">
                                    <div class="tm-whiteboard-sidebar-title-wrap">
                                        ${compactSidebarToggleHtml}
                                        <div class="tm-whiteboard-sidebar-title">${__tmT("task.taskPool")}</div>
                                    </div>
                                    <div class="tm-whiteboard-sidebar-actions">
                                        <label class="tm-whiteboard-sidebar-switch" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.showCompletedTasks")}">
                                            <input type="checkbox" ${showDoneTasks ? 'checked' : ''} onchange="tmWhiteboardToggleShowDone(this.checked)">
                                            <span>${__tmT("ai.completed")}</span>
                                        </label>
                                        <button type="button" class="tm-btn tm-btn-info bc-btn bc-btn--sm tm-whiteboard-pool-search-toggle${whiteboardPoolSearchOpen ? ' tm-whiteboard-pool-search-toggle--active' : ''}" onclick="tmWhiteboardTogglePoolSearch(event)" aria-pressed="${whiteboardPoolSearchOpen ? 'true' : 'false'}"${__tmBuildTooltipAttrs(whiteboardPoolSearchOpen ? __tmT("task.closeSearch") : __tmT("task.searchTaskPool"), { side: 'bottom' })}>${__tmPhosphorBoldSvg('magnifying-glass', { size: 15, className: 'tm-whiteboard-pool-search-toggle__icon' })}</button>
                                    </div>
                                </div>
                                ${poolSearchBarHtml}
                                <div id="tmWhiteboardPoolContent">${poolContentHtml}</div>
                            </div>
                            <div class="tm-whiteboard-sidebar-scrollbar" aria-hidden="true"><div class="tm-whiteboard-sidebar-scrollbar-thumb"></div></div>
                        </aside>
                        <div class="tm-whiteboard-sidebar-resizer" onmousedown="tmStartWhiteboardSidebarResize(event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.dragToResizeSidebar")}"></div>
                        <div class="tm-whiteboard-main">
                            <button class="tm-btn tm-btn-info tm-whiteboard-sidebar-toggle" onclick="tmWhiteboardToggleSidebar(event)" title="${sidebarToggleLabel}">${sidebarToggleGlyph}</button>
                            <div id="tmWhiteboardViewport" class="tm-whiteboard-viewport${viewportToolClass}" onpointerdown="tmWhiteboardViewportMouseDown(event)" oncontextmenu="return tmWhiteboardViewportContextMenu(event)" onclick="tmWhiteboardBoardClick(event)" ondblclick="tmWhiteboardBoardDblClick(event)" ondragover="tmWhiteboardBoardDragOver(event)" ondrop="tmWhiteboardBoardDrop(event)">
                                <button type="button" class="tm-btn tm-btn-info tm-whiteboard-traversal-exit" hidden onclick="tmWhiteboardExitTraversal(event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.exitLinkTraversalEsc")}">${__tmT("task.exitTraversal")}</button>
                                ${whiteboardClickLinkMode ? `<div class="tm-whiteboard-click-link-hint" role="status" aria-live="polite"><span>${esc(state.whiteboardLinkFromTaskId ? __tmT("task.chooseSuccessorCard") : __tmT("task.choosePredecessorCard"))}</span><button type="button" class="tm-whiteboard-click-link-hint__close" onclick="event.stopPropagation();tmWhiteboardToggleClickLinkMode(event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.exitCardLinkMode")}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.exitCardLinkMode")}">${__tmPhosphorBoldSvg('x', { size: 14 })}</button></div>` : ''}
                                <div id="tmWhiteboardWorld" class="tm-whiteboard-world" style="transform:translate(${view.x}px, ${view.y}px) scale(${view.zoom});">
                                    <div class="tm-whiteboard tm-kanban--clean${isKanbanCompact ? ' tm-kanban--compact' : ''}">
                                        ${docsHtml || `<div style="padding:18px;color:var(--tm-secondary-text);">${__tmT("task.noTasksAvailableForTheWhiteboardView")}</div>`}
                                    </div>
                                </div>
                                <div id="tmWhiteboardNavigator" class="tm-whiteboard-navigator${navigatorHidden ? ' tm-whiteboard-navigator--hidden' : ''}"${navigatorReadyAttr} aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.whiteboardOverview")}">
                                    <button type="button" class="tm-whiteboard-navigator__hide" onclick="tmWhiteboardSetNavigatorHidden(true, event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.hideOverview")}">${__tmRenderLucideIcon('corners-in')}</button>
                                    <div class="tm-whiteboard-navigator__surface" onpointerdown="tmWhiteboardNavigatorSurfacePointerDown(event)">
                                        <div class="tm-whiteboard-navigator__content"></div>
                                        <div class="tm-whiteboard-navigator__viewport" onpointerdown="tmWhiteboardNavigatorViewportPointerDown(event)"></div>
                                    </div>
                                </div>
                                <button id="tmWhiteboardNavigatorReveal" type="button" class="tm-whiteboard-navigator-reveal${navigatorHidden ? ' tm-whiteboard-navigator-reveal--visible' : ''}" onclick="tmWhiteboardSetNavigatorHidden(false, event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.showOverview")}">${__tmRenderLucideIcon('map')}</button>
                                ${renderWhiteboardDrawingToolbar()}
                                <div class="tm-whiteboard-bottom-toolbar${compactWhiteboardToolbar ? ' tm-whiteboard-bottom-toolbar--compact' : ''}">
                                    ${renderWhiteboardToolbarButton({ label: __tmT("task.panMode"), icon: 'hand', onclick: "tmWhiteboardSetTool('pan')", active: whiteboardTool === 'pan', pressed: whiteboardTool === 'pan' })}
                                    ${renderWhiteboardToolbarButton({ label: __tmT("task.multiSelectMode"), icon: 'selection-plus', onclick: "tmWhiteboardSetTool('select')", active: whiteboardTool === 'select', pressed: whiteboardTool === 'select' })}
                                    ${(!isAllTabsView || isGlobalBoardMode) ? `${renderWhiteboardToolbarButton({ label: __tmT("task.cardLinkMode"), icon: 'flow-arrow', onclick: 'tmWhiteboardToggleClickLinkMode(event)', active: whiteboardClickLinkMode, pressed: whiteboardClickLinkMode, extraClass: 'tm-whiteboard-toolbar-btn--card-link' })}${renderWhiteboardToolbarSeparator()}` : ''}
                                    ${renderWhiteboardToolbarButton({ label: __tmT("task.textMode"), icon: 'cursor-text', onclick: "tmWhiteboardSetTool('text', event)", createTool: 'text', active: whiteboardTool === 'text', pressed: whiteboardTool === 'text' })}
                                    ${renderWhiteboardToolbarButton({ label: __tmT("task.stickyNoteMode"), icon: 'note-pencil', onclick: "tmWhiteboardSetTool('sticky', event)", createTool: 'sticky', active: whiteboardTool === 'sticky', pressed: whiteboardTool === 'sticky' })}
                                    ${renderWhiteboardToolbarButton({ label: __tmT("task.groupFrame"), icon: 'bounding-box', onclick: "tmWhiteboardSetTool('frame', event)", createTool: 'frame', active: whiteboardTool === 'frame', pressed: whiteboardTool === 'frame' })}
                                    ${whiteboardDrawingToolsEnabled ? `${renderWhiteboardToolbarButton({ label: __tmT("task.handwritingMode"), icon: 'pencil', onclick: "tmWhiteboardSetTool('pen')", active: whiteboardDrawingModeActive, pressed: whiteboardDrawingModeActive, extraClass: 'tm-whiteboard-toolbar-btn--handwriting' })}${renderWhiteboardToolbarSeparator()}` : ''}
                                    ${compactWhiteboardToolbar ? '' : `${renderWhiteboardToolbarButton({ label: __tmT("task.zoomOut2"), icon: 'minus', onclick: 'tmWhiteboardZoomOut()' })}${renderWhiteboardToolbarButton({ label: __tmT("task.zoomIn2"), icon: 'plus', onclick: 'tmWhiteboardZoomIn()' })}${renderWhiteboardToolbarButton({ label: whiteboardPluginFullscreen ? __tmT("task.exitFullscreen") : __tmT("task.fullscreen"), icon: whiteboardPluginFullscreen ? 'corners-in' : 'corners-out', onclick: 'tmWhiteboardTogglePluginFullscreen(event)', active: whiteboardPluginFullscreen, pressed: whiteboardPluginFullscreen })}`}
                                    <div class="tm-whiteboard-bottom-more">
                                        ${renderWhiteboardToolbarButton({ label: __tmT("task.moreWhiteboardActions"), icon: 'dots-three', onclick: 'tmWhiteboardToggleBottomMore(event)', active: whiteboardBottomMoreOpen, pressed: whiteboardBottomMoreOpen })}
                                    </div>
                                </div>
                                ${whiteboardBottomMoreOpen ? `<div class="tm-whiteboard-bottom-more-panel">
                                    ${renderWhiteboardBackgroundPicker()}
                                    ${renderWhiteboardBottomMoreItem({ label: state.whiteboardPngExportPending ? __tmT("task.exporting") : __tmT("task.exportPng"), icon: 'export', onclick: 'tmWhiteboardExportPng(event)', disabled: !!state.whiteboardPngExportPending })}
                                    ${compactWhiteboardToolbar ? `${renderWhiteboardBottomMoreItem({ label: __tmT("task.zoomOut2"), icon: 'minus', onclick: 'tmWhiteboardZoomOut()' })}${renderWhiteboardBottomMoreItem({ label: __tmT("task.zoomIn2"), icon: 'plus', onclick: 'tmWhiteboardZoomIn()' })}${renderWhiteboardBottomMoreItem({ label: whiteboardPluginFullscreen ? __tmT("task.exitFullscreen") : __tmT("task.fullscreen"), icon: whiteboardPluginFullscreen ? 'corners-in' : 'corners-out', onclick: 'tmWhiteboardTogglePluginFullscreen(event)' })}` : ''}
                                    ${whiteboardDrawingToolsEnabled ? renderWhiteboardBottomMoreItem({ label: drawingConfig.hidden ? __tmT("task.showHandwriting") : __tmT("task.hideHandwriting"), icon: drawingConfig.hidden ? 'eye' : 'eye-slash', onclick: 'tmWhiteboardToggleDrawingLayer(event)' }) : ''}
                                    ${renderWhiteboardBottomMoreItem({ label: __tmT("task.backToCanvasCenter"), icon: 'arrows-clockwise', onclick: 'tmWhiteboardResetView(event)' })}
                                    ${renderWhiteboardBottomMoreItem({ label: __tmT("task.clearCardConnections"), icon: 'link-simple-break', onclick: 'tmWhiteboardClearLinks(event)', danger: true })}
                                </div>` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        };


        return __tmRenderWhiteboardBodyHtml();
    }
