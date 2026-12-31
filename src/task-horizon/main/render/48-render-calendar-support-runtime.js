    function __tmGetCalendarDocsToGroupMapSync() {
        const cachedMap = window.__tmCalendarDocsToGroupCache?.map;
        if (cachedMap instanceof Map) return new Map(cachedMap);
        const docsToGroup = new Map();
        try {
            const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
            groups.forEach((g) => {
                const gid = String(g?.id || '').trim();
                const docs = __tmNormalizeGroupDocEntries(g);
                if (!gid) return;
                docs.forEach((d) => {
                    const did = String((typeof d === 'object' ? d?.id : d) || '').trim();
                    if (!did) return;
                    if (!docsToGroup.has(did)) docsToGroup.set(did, gid);
                });
            });
        } catch (e) {}
        return docsToGroup;
    }

    function __tmFlattenCalendarTaskTreeSync() {
        const out = [];
        const seen = new Set();
        const walk = (tasks) => {
            const list = Array.isArray(tasks)
                ? tasks.slice().sort((a, b) => {
                    try { return __tmCompareTasksByDocFlow(a, b); } catch (e) { return 0; }
                })
                : [];
            list.forEach((task) => {
                if (!task || typeof task !== 'object') return;
                const id = String(task?.id || '').trim();
                if (!id || seen.has(id)) return;
                seen.add(id);
                out.push(task);
                if (Array.isArray(task?.children) && task.children.length > 0) walk(task.children);
            });
        };
        (Array.isArray(state.taskTree) ? state.taskTree : []).forEach((doc) => walk(doc?.tasks || []));
        return out;
    }

    function __tmGetCalendarFlatTaskByIdSync(id) {
        const tid = String(id || '').trim();
        if (!tid) return null;
        return globalThis.__tmTaskStore?.getProjected?.(tid)
            || globalThis.__tmTaskBoundary?.getTask?.(tid)
            || null;
    }

    // A calendar query may already contain the completion of the round still
    // projected by the task store. Only prefer the row with that evidence.
    function __tmCalendarHasNewerOccurrence(row, live) {
        return !!(live && row?.repeatState?.occurrenceId
            && row.repeatState.occurrenceId !== live.repeatState?.occurrenceId
            && row.repeatHistory?.length
            && __tmFindTaskRepeatHistoryEntryByOccurrence(row.repeatHistory, __tmGetTaskOccurrenceId(live)));
    }

    window.__tmGetCalendarLinkedTaskOccurrenceId = function(id) {
        const live = __tmGetCalendarFlatTaskByIdSync(id);
        const row = globalThis.__tmCalendarGetCachedTask?.(id);
        const task = !live || __tmCalendarHasNewerOccurrence(row, live) ? row : live;
        return task?.repeatState?.occurrenceId || '';
    };

    function __tmIsCalendarTaskDoneSync(task) {
        if (!(task && typeof task === 'object')) return false;
        try {
            const resolver = globalThis.__tmTaskBoundary?.isTaskCompleted;
            if (typeof resolver === 'function') return resolver(task) === true;
        } catch (e) {}
        try {
            if (typeof __tmIsTaskDoneEffective === 'function') return __tmIsTaskDoneEffective(task) === true;
        } catch (e) {}
        return task.done === true;
    }

    function __tmIsCalendarTaskPendingDeletedSync(id) {
        const tid = String(id || '').trim();
        if (!tid) return false;
        try {
            const runtime = globalThis.__tmRuntimeState;
            if (typeof runtime?.isPendingDeletedTaskId === 'function') {
                return runtime.isPendingDeletedTaskId(tid) === true;
            }
        } catch (e) {}
        const pending = state.pendingDeletedTasks?.[tid];
        if (!pending) return false;
        const expiresAt = Number(pending?.expiresAt) || 0;
        return expiresAt <= 0 || expiresAt >= Date.now();
    }

    function __tmGetCalendarFlatTasksSync() {
        const values = (state.flatTasks && typeof state.flatTasks === 'object')
            ? Object.values(state.flatTasks).map((task) => {
                const tid = String(task?.id || '').trim();
                if (__tmIsCalendarTaskPendingDeletedSync(tid)) return null;
                return __tmGetCalendarFlatTaskByIdSync(tid) || task;
            }).filter(Boolean)
            : [];
        try {
            Object.values(state.pendingInsertedTasks || {}).forEach((task) => {
                if (!task || typeof task !== 'object') return;
                const tid = String(task?.id || '').trim();
                if (!tid || __tmIsCalendarTaskPendingDeletedSync(tid)
                    || values.some((item) => String(item?.id || '').trim() === tid)) return;
                values.push(task);
            });
        } catch (e) {}
        return values.sort((a, b) => {
            try { return __tmCompareTasksByDocFlow(a, b); } catch (e) { return 0; }
        });
    }

    function __tmGetCalendarTaskCandidatesSync() {
        const docsToGroup = __tmGetCalendarDocsToGroupMapSync();

        const pickFrom = (source) => {
            const list = Array.isArray(source) ? source : [];
            const out = [];
            const seen = new Set();
            list.forEach((task) => {
                if (!task || typeof task !== 'object') return;
                const id = String(task?.id || '').trim();
                if (!id || seen.has(id) || __tmIsCalendarTaskPendingDeletedSync(id)) return;
                if (__tmIsInboxHiddenFromAllTab(task.root_id || task.docId)) return;
                seen.add(id);
                out.push(task);
            });
            return globalThis.__tmProjectVisibility?.filterTasks(out) || out;
        };

        const filteredTasks = pickFrom(state.filteredTasks);
        if (globalThis.__tmDateFilter?.active()) return { tasks: filteredTasks, docsToGroup };
        if (filteredTasks.length > 0) return { tasks: filteredTasks, docsToGroup };

        const treeTasks = pickFrom(__tmFlattenCalendarTaskTreeSync());
        if (treeTasks.length > 0) return { tasks: treeTasks, docsToGroup };

        const cachedTasks = pickFrom(window.__tmCalendarAllTasksCache?.tasks);
        if (cachedTasks.length > 0) return { tasks: cachedTasks, docsToGroup };

        const flatTasks = pickFrom(__tmGetCalendarFlatTasksSync());
        return { tasks: flatTasks, docsToGroup };
    }

    function __tmResolveCalendarTaskDisplayTitle(task, fallback = '') {
        const t = (task && typeof task === 'object') ? task : {};
        const fb = String(fallback || '').trim();
        try {
            if (API && typeof API.getTaskTitlePresentation === 'function') {
                return API.getTaskTitlePresentation(
                    t?.markdown,
                    t?.content || t?.title || t?.raw_content || fb || __tmT("calendar.untitled")
                ).text;
            }
        } catch (e) {}
        let title = String(t?.content || t?.title || t?.raw_content || '').trim();
        if (!title) title = fb;
        if (!title) return __tmT("calendar.untitled");
        try {
            if (API && typeof API.normalizeTaskContent === 'function') {
                const normalized = String(API.normalizeTaskContent(title) || '').trim();
                if (normalized) title = normalized;
            }
        } catch (e) {}
        title = title.split(/\r?\n/, 1)[0].replace(/\s+/g, ' ').trim();
        return title || fb || __tmT("calendar.untitled");
    }

    function __tmBuildCalendarRepeatHistoryTask(sourceTask, historyItem, orderIndex = 0) {
        const source = (sourceTask && typeof sourceTask === 'object') ? sourceTask : null;
        const taskId = String(source?.id || '').trim();
        if (!source || !taskId) return null;
        const history = (() => {
            try {
                if (typeof __tmNormalizeTaskRepeatHistory === 'function') {
                    return __tmNormalizeTaskRepeatHistory([historyItem])[0] || null;
                }
            } catch (e) {}
            const raw = (historyItem && typeof historyItem === 'object') ? historyItem : {};
            return {
                id: String(raw.id || '').trim(),
                completedAt: String(raw.completedAt || '').trim(),
                sourceStart: __tmNormalizeDateOnly(raw.sourceStart || ''),
                sourceDue: __tmNormalizeDateOnly(raw.sourceDue || ''),
                content: String(raw.content || '').trim(),
            };
        })();
        if (!history) return null;
        const sourceStart = __tmNormalizeDateOnly(history.sourceStart || history.sourceDue || '');
        const sourceDue = __tmNormalizeDateOnly(history.sourceDue || history.sourceStart || '');
        if (!sourceStart && !sourceDue) return null;
        const completedAt = String(history.completedAt || '').trim();
        const historyStamp = completedAt || `${sourceStart}_${sourceDue}_${orderIndex}`;
        const completedStamp = historyStamp.replace(/[^0-9A-Za-z_-]/g, '').slice(0, 32) || String(orderIndex);
        const fallbackId = `repeatinst:${taskId}:${completedStamp || orderIndex}`;
        let virtualTask = null;
        try {
            if (typeof __tmBuildRecurringInstanceTask === 'function') {
                virtualTask = __tmBuildRecurringInstanceTask(source, history, orderIndex);
            }
        } catch (e) {
            virtualTask = null;
        }
        const title = String(history.content || source.content || source.raw_content || '').trim() || __tmT("kernel.noContent");
        const next = {
            ...source,
            ...(virtualTask && typeof virtualTask === 'object' ? virtualTask : {}),
            id: String(virtualTask?.id || fallbackId).trim() || fallbackId,
            sourceTaskId: taskId,
            recurringSourceTaskId: taskId,
            recurringCompletedAt: completedAt,
            recurringCompletionId: history.id || completedAt,
            isRecurringInstance: true,
            isRecurringInstanceReadOnly: true,
            done: true,
            content: title,
            raw_content: title,
            markdown: `- [x] ${title}`,
            startDate: sourceStart,
            start_date: sourceStart,
            completionTime: sourceDue,
            completion_time: sourceDue,
            repeatHistory: [],
            repeat_history: [],
        };
        try { normalizeTaskFields(next, next.docName || next.doc_name || source.docName || __tmT("kernel.untitledDocument")); } catch (e) {}
        return next;
    }

    function __tmAppendCalendarTaskAndRepeatHistory(out, task) {
        const list = Array.isArray(out) ? out : null;
        if (!list || !task || typeof task !== 'object') return;
        list.push(task);
        let repeatHistory = [];
        try {
            repeatHistory = typeof __tmNormalizeTaskRepeatHistory === 'function'
                ? __tmNormalizeTaskRepeatHistory(task.repeatHistory || task.repeat_history || '')
                : (Array.isArray(task.repeatHistory) ? task.repeatHistory : []);
        } catch (e) {
            repeatHistory = Array.isArray(task.repeatHistory) ? task.repeatHistory : [];
        }
        repeatHistory.forEach((historyItem, historyIndex) => {
            const virtualTask = __tmBuildCalendarRepeatHistoryTask(task, historyItem, historyIndex);
            if (virtualTask?.id) list.push(virtualTask);
        });
    }

    function __tmResolveCalendarCachedTaskForDetail(taskId, options = {}) {
        const rawId = String(taskId || '').trim();
        if (!rawId) return null;
        const cacheTasks = globalThis.__tmGetCalendarTaskDateWindow?.()?.tasks || window.__tmCalendarAllTasksCache?.tasks || [];
        if (!cacheTasks.length) return null;
        const opts = (options && typeof options === 'object') ? options : {};
        const aliases = new Set([rawId]);
        try {
            const resolvedId = typeof __tmResolveOptimisticTaskId === 'function'
                ? String(__tmResolveOptimisticTaskId(rawId) || '').trim()
                : '';
            if (resolvedId) aliases.add(resolvedId);
        } catch (e) {}
        (Array.isArray(opts.aliases) ? opts.aliases : []).forEach((id) => {
            const tid = String(id || '').trim();
            if (tid) aliases.add(tid);
        });

        const byId = new Map();
        const childrenByParent = new Map();
        cacheTasks.forEach((task) => {
            if (!task || typeof task !== 'object') return;
            const tid = String(task.id || '').trim();
            if (!tid) return;
            if (!byId.has(tid)) byId.set(tid, task);
            const isRecurringInstance = task.isRecurringInstance === true || String(tid || '').startsWith('repeatinst:');
            if (isRecurringInstance) return;
            const parentId = String(task.parentTaskId || task.parent_task_id || '').trim();
            if (!parentId) return;
            if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
            childrenByParent.get(parentId).push(task);
        });

        let sourceTask = null;
        for (const alias of aliases) {
            sourceTask = byId.get(alias) || null;
            if (sourceTask) break;
        }
        if (!sourceTask) return null;

        const cloneSubtree = (task, visiting = new Set()) => {
            if (!task || typeof task !== 'object') return null;
            const tid = String(task.id || '').trim();
            if (!tid || visiting.has(tid)) return null;
            visiting.add(tid);
            const childMap = new Map();
            (Array.isArray(task.children) ? task.children : []).forEach((child) => {
                const cid = String(child?.id || '').trim();
                if (cid) childMap.set(cid, child);
            });
            (childrenByParent.get(tid) || []).forEach((child) => {
                const cid = String(child?.id || '').trim();
                if (cid && !childMap.has(cid)) childMap.set(cid, child);
            });
            const children = Array.from(childMap.values()).sort((a, b) => {
                try { return __tmCompareTasksByDocFlow(a, b); } catch (e) { return 0; }
            }).map((child) => cloneSubtree(child, visiting)).filter(Boolean);
            visiting.delete(tid);
            const parentTaskId = String(task.parentTaskId || task.parent_task_id || '').trim();
            return {
                ...task,
                parentTaskId,
                parent_task_id: parentTaskId,
                children,
            };
        };

        return cloneSubtree(sourceTask);
    }
    globalThis.__tmResolveCalendarCachedTaskForDetail = __tmResolveCalendarCachedTaskForDetail;

    let __tmCalendarTaskCacheWarmPromise = null;
    let __tmCalendarTaskFullLoadPromise = null;
    let __tmCalendarTaskFullLoadRequireComplete = false;

    // The calendar can be mounted more than once (main view, dock, hot-reload).
    // Keep the in-flight full-load handle on the stable window object so those
    // runtime closures share one SQL request instead of each loading all tasks.
    const __tmCalendarTaskLoadHost = (() => {
        try { return window; } catch (e) {}
        try { return globalThis; } catch (e) {}
        return null;
    })();
    function __tmGetCalendarTaskSharedLoadState(requestedKey = '') {
        const key = String(requestedKey || '').trim();
        try {
            const direct = __tmCalendarTaskLoadHost?.__tmCalendarTaskFullLoadState;
            if (direct && typeof direct === 'object'
                && (!key || direct.key === key || direct.scopeKey === key)) return direct;
        } catch (e) {}
        try {
            const direct = globalThis.__tmCalendarTaskFullLoadState;
            if (direct && typeof direct === 'object'
                && (!key || direct.key === key || direct.scopeKey === key)) return direct;
        } catch (e) {}
        // Document-scope expansion can finish with a slightly different
        // ordering/fingerprint in parallel startup callers. All calendar
        // callers still request the same authoritative "all documents"
        // snapshot, so keep one stable any-scope lock while that read is in
        // flight instead of allowing duplicate 20k-row SQL reads.
        try {
            const any = __tmCalendarTaskLoadHost?.__tmCalendarTaskFullLoadAnyState;
            if (any && typeof any === 'object' && any.promise) return any;
        } catch (e) {}
        try {
            const any = globalThis.__tmCalendarTaskFullLoadAnyState;
            if (any && typeof any === 'object' && any.promise) return any;
        } catch (e) {}
        return null;
    }
    function __tmSetCalendarTaskSharedLoadState(value) {
        try {
            if (__tmCalendarTaskLoadHost) __tmCalendarTaskLoadHost.__tmCalendarTaskFullLoadState = value;
            if (__tmCalendarTaskLoadHost) __tmCalendarTaskLoadHost.__tmCalendarTaskFullLoadAnyState = value;
        } catch (e) {}
        try {
            globalThis.__tmCalendarTaskFullLoadState = value;
            globalThis.__tmCalendarTaskFullLoadAnyState = value;
        } catch (e) {}
    }
    function __tmClearCalendarTaskSharedLoadState(promise) {
        const current = __tmGetCalendarTaskSharedLoadState();
        if (!current || current.promise !== promise) return;
        try {
            if (__tmCalendarTaskLoadHost) delete __tmCalendarTaskLoadHost.__tmCalendarTaskFullLoadState;
            if (__tmCalendarTaskLoadHost?.__tmCalendarTaskFullLoadAnyState?.promise === promise) {
                delete __tmCalendarTaskLoadHost.__tmCalendarTaskFullLoadAnyState;
            }
        } catch (e) {}
        try {
            if (globalThis.__tmCalendarTaskFullLoadState?.promise === promise) delete globalThis.__tmCalendarTaskFullLoadState;
            if (globalThis.__tmCalendarTaskFullLoadAnyState?.promise === promise) delete globalThis.__tmCalendarTaskFullLoadAnyState;
        } catch (e) {}
    }

    // Multiple calendar sources can ask for the same document scope during a
    // cold mount. Keep scope expansion on the stable host as well, because a
    // hot-reloaded runtime may have a different closure but the same window.
    function __tmResolveCalendarTaskDocIdsShared(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const forceRefreshScope = opts.forceRefreshScope === true;
        const includeQuickAddDoc = opts.includeQuickAddDoc !== false;
        // Use the same complete, read-only scope for both date windows and full
        // fallback. The board's persisted scope may intentionally omit old tabs.
        const resolve = () => __tmResolveCompleteTaskDocIds('all', includeQuickAddDoc, false);
        if (forceRefreshScope) return resolve();
        const key = `all|quick:${includeQuickAddDoc ? 1 : 0}`;
        const host = __tmCalendarTaskLoadHost;
        let current = null;
        try { current = host?.__tmCalendarTaskDocIdsResolveState || null; } catch (e) {}
        if (current?.promise && current.key === key) return current.promise;
        const run = Promise.resolve().then(resolve);
        const tracked = run.finally(() => {
            try {
                if (host?.__tmCalendarTaskDocIdsResolveState?.promise === tracked) {
                    delete host.__tmCalendarTaskDocIdsResolveState;
                }
            } catch (e) {}
        });
        try { if (host) host.__tmCalendarTaskDocIdsResolveState = { key, promise: tracked }; } catch (e) {}
        return tracked;
    }

    function __tmGetCalendarTaskDateIndex(tasks) {
        const list = Array.isArray(tasks) ? tasks : [];
        const cache = window.__tmCalendarAllTasksCache;
        const storeRevision = Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0;
        const key = `${String(cache?.key || '').trim()}|${Number(cache?.ts || 0) || 0}|${storeRevision}|${list.length}`;
        const previous = globalThis.__tmCalendarTaskDateIndex;
        if (previous && previous.key === key && previous.tasks === list && Array.isArray(previous.maxEnds) && Array.isArray(previous.entries)) {
            return { ...previous, hit: true };
        }
        const toTs = (value) => {
            const key0 = __tmNormalizeDateOnly(value);
            if (!key0) return 0;
            const date = new Date(`${key0}T12:00:00`);
            return Number.isNaN(date.getTime()) ? 0 : date.getTime();
        };
        const entries = [];
        list.forEach((task) => {
            if (!task || typeof task !== 'object') return;
            if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) {
                entries.push({ task, startTs: 0, endTs: Number.MAX_SAFE_INTEGER });
                return;
            }
            const startKey = __tmNormalizeDateOnly(task.startDate);
            const endKey = __tmNormalizeDateOnly(task.completionTime);
            if (!startKey && !endKey) return;
            const startTs = toTs(startKey);
            const endBaseTs = toTs(endKey || startKey) || startTs || toTs(endKey);
            const intervalStartTs = Math.min(startTs || endBaseTs, endBaseTs || startTs);
            const endTs = Math.max(startTs || endBaseTs, endBaseTs || startTs) + 86400000;
            entries.push({ task, startTs: intervalStartTs, endTs });
        });
        entries.sort((a, b) => a.startTs - b.startTs);
        // Old rows dominate multi-year calendars. Skip whole runs by end
        // date without dropping spanning tasks or unbounded check-ins.
        const blockSize = 128;
        const maxEnds = [];
        for (let i = 0; i < entries.length; i += blockSize) {
            let maxEnd = 0;
            for (let j = i; j < Math.min(entries.length, i + blockSize); j++) maxEnd = Math.max(maxEnd, entries[j].endTs);
            maxEnds.push(maxEnd);
        }
        const index = { key, tasks: list, entries, blockSize, maxEnds };
        globalThis.__tmCalendarTaskDateIndex = index;
        return { ...index, hit: false };
    }

    function __tmGetCalendarTaskDateCandidates(tasks, rangeStartTs, rangeEndTs) {
        const indexed = __tmGetCalendarTaskDateIndex(tasks);
        const { entries, maxEnds, blockSize } = indexed;
        if (!rangeEndTs) return { tasks: indexed.tasks, hit: indexed.hit, indexedCount: entries.length };
        let low = 0;
        let high = entries.length;
        while (low < high) {
            const mid = (low + high) >> 1;
            if (entries[mid].startTs < rangeEndTs) low = mid + 1;
            else high = mid;
        }
        const out = [];
        for (let i = 0; i < low; i += blockSize) {
            if (maxEnds[i / blockSize] <= rangeStartTs) continue;
            for (let j = i; j < Math.min(low, i + blockSize); j++) {
                if (entries[j].endTs > rangeStartTs) out.push(entries[j].task);
            }
        }
        return { tasks: out, hit: indexed.hit, indexedCount: entries.length };
    }

    function __tmGetCalendarTaskStoreRowsSync() {
        const store = globalThis.__tmTaskStore;
        if (!store || typeof store.listFlat !== 'function') return [];
        const byId = new Map();
        const add = (task) => {
            if (!task || typeof task !== 'object') return;
            const id = String(task?.id || '').trim();
            if (!id || __tmIsCalendarTaskPendingDeletedSync(id)) return;
            let live = task;
            try { live = store.getProjected?.(id) || store.get?.(id) || task; } catch (e) {}
            if (live && typeof live === 'object') byId.set(id, live);
        };
        try { store.listFlat().forEach(add); } catch (e) {}
        try { store.listPending?.().forEach(add); } catch (e) {}
        return Array.from(byId.values());
    }

    function __tmCalendarTaskStoreScopeMatches(docIds = []) {
        const expected = new Set((Array.isArray(docIds) ? docIds : [])
            .map((id) => String(id || '').trim()).filter(Boolean));
        if (!expected.size) return false;
        const loaded = new Set((Array.isArray(state.__tmLoadedDocIdsForTasks) ? state.__tmLoadedDocIdsForTasks : [])
            .map((id) => String(id || '').trim()).filter(Boolean));
        if (loaded.size !== expected.size || Array.from(expected).some((id) => !loaded.has(id))) return false;
        const scope = state.__tmGlobalWhiteboardAuthoritativeScope;
        if (scope && scope.complete === false) return false;
        const lastScope = state.__tmLastDocGroupScopeLoad;
        if (lastScope && String(lastScope.source || '').trim() && String(lastScope.source || '').trim() !== 'fresh') return false;
        return true;
    }

    function __tmNormalizeCalendarTaskRows(tasks = []) {
        const out = [];
        for (const task of (Array.isArray(tasks) ? tasks : [])) {
            if (!task || typeof task !== 'object') continue;
            if (__tmIsCalendarTaskPendingDeletedSync(task.id)) continue;
            const prevTask = __tmGetCalendarFlatTaskByIdSync(task.id);
            let parsedDone = !!task.done;
            try {
                const parsed = API.parseTaskStatus(task.markdown);
                parsedDone = !!parsed.done;
                task.done = parsedDone;
                task.content = parsed.content;
            } catch (e) {}
            try { MetaStore.applyToTask?.(task); } catch (e) {}
            try { __tmMergeVisibleDateFieldsFromPrevTask(task, prevTask); } catch (e) {}
            task.done = parsedDone;
            try { normalizeTaskFields(task, task.docName || __tmT("kernel.untitledDocument")); } catch (e) {}
            try { __tmMergeLocalTaskPatchIntoTask(task); } catch (e) {}
            __tmAppendCalendarTaskAndRepeatHistory(out, task);
        }
        return out;
    }

    function __tmIsCalendarMainViewActiveForTaskCache() {
        try {
            if (String(state.viewMode || '').trim() !== 'calendar') return false;
            const root = state.modal?.querySelector?.('#tmCalendarRoot');
            return root instanceof HTMLElement && root.isConnected;
        } catch (e) {
            return false;
        }
    }

    function __tmIsCalendarSideDockActiveForTaskCache() {
        try {
            const root = state.modal?.querySelector?.('#tmCalendarSideDockTimeline');
            return root instanceof HTMLElement && root.isConnected;
        } catch (e) {
            return false;
        }
    }

    function __tmIsAnyCalendarSurfaceActiveForTaskCache() {
        return __tmIsCalendarMainViewActiveForTaskCache() || __tmIsCalendarSideDockActiveForTaskCache();
    }

    function __tmShouldAllowCalendarTaskCacheFullLoad(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.allowInactiveFullLoad === true || opts.allowInactiveView === true) return true;
        return __tmIsCalendarMainViewActiveForTaskCache();
    }

    function __tmRequestCalendarTaskCacheWarmRefresh(options = {}, tasks = []) {
        const opts = (options && typeof options === 'object') ? options : {};
        const reason = String(opts.source || opts.reason || 'taskdate-cache-warm').trim() || 'taskdate-cache-warm';
        const taskCount = Array.isArray(tasks) ? tasks.length : 0;
        const previousTaskCount = Number(opts.__tmPreviousTaskCount);
        const previousCacheComplete = opts.__tmPreviousTaskCacheComplete === true;
        const cacheComplete = window.__tmCalendarAllTasksCache?.complete === true;
        const cacheChanged = Number.isFinite(previousTaskCount)
            ? previousTaskCount !== taskCount || previousCacheComplete !== cacheComplete
            : true;
        if (!__tmIsAnyCalendarSurfaceActiveForTaskCache()) {
            return false;
        }
        if (!cacheChanged) {
            return false;
        }
        // A fast-first calendar query may paint from a partial task snapshot.
        // Once the shared full snapshot is ready, update only the task-date
        // source in place so the all-day lane reflects the complete index
        // without rebuilding the calendar engine or touching schedule sources.
        let requested = false;
        try {
            const refresh = window.__tmCalendar?.refreshTaskDateSources;
            if (typeof refresh === 'function') {
                const result = refresh({
                    main: true,
                    side: true,
                    allowInactiveFullLoad: true,
                });
                requested = !!(result?.main || result?.side || result?.skipped === 'pending-local-date-patch');
            }
        } catch (e) {}
        if (!requested) {
            try {
                window.dispatchEvent(new CustomEvent('tm:calendar-task-cache-ready', {
                    detail: { reason, taskCount, previousTaskCount: Number.isFinite(previousTaskCount) ? previousTaskCount : 0 },
                }));
            } catch (e) {}
        }
        return requested;
    }

    async function __tmLoadAllTasksForCalendarCache(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const limit = __TM_TASK_INDEX_QUERY_LIMIT;
        const maxAgeMs = Number.isFinite(Number(opts.maxAgeMs)) ? Math.max(0, Math.floor(Number(opts.maxAgeMs))) : 8000;
        const forceFresh = opts.force === true || opts.forceFresh === true;
        const requireComplete = opts.requireCompleteCache === true;
        // Check before document-scope expansion. Main and dock mounts can enter
        // this loader within the same frame; once an authoritative full read is
        // already in flight, waiting for scope resolution only adds duplicate
        // work before the caller eventually reuses the same promise.
        const earlySharedLoad = __tmGetCalendarTaskSharedLoadState();
        if (earlySharedLoad?.promise
            && (!requireComplete || earlySharedLoad.requireComplete === true)) {
            opts.__tmCalendarTaskLoadReused = true;
            opts.__tmCalendarTaskLoadCachePath = 'inflight';
            opts.__tmCalendarTaskLoadCacheStatus = 'reuse';
            return earlySharedLoad.promise;
        }
        if (__tmCalendarTaskFullLoadPromise) {
            if (!requireComplete || __tmCalendarTaskFullLoadRequireComplete === true) {
                opts.__tmCalendarTaskLoadReused = true;
                opts.__tmCalendarTaskLoadCachePath = 'inflight';
                opts.__tmCalendarTaskLoadCacheStatus = 'reuse';
                return __tmCalendarTaskFullLoadPromise;
            }
        }
        // A store hydration alone does not invalidate SQL results. An external
        // source change does, including one during scope or heading resolution.
        const version = globalThis.__tmTaskStore?.sourceVersion?.();
        const changed = () => version !== globalThis.__tmTaskStore?.sourceVersion?.();
        const retry = () => {
            if (opts.retriedSourceChange) throw new Error(__tmT("calendar.failedToReadTaskDates"));
            return __tmLoadAllTasksForCalendarCache({ ...opts, forceFresh: true, forceRefreshScope: true, retriedSourceChange: true });
        };
        const allDocIds = await __tmResolveCalendarTaskDocIdsShared({
            includeQuickAddDoc: true,
            forceRefreshScope: opts.forceRefreshScope === true,
        });
        if (changed()) return retry();
        const docKey = allDocIds.slice().sort().join(',');
        const key = `${limit}|${docKey}`;
        const prev = window.__tmCalendarAllTasksCache;
        const storeRevision = Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0;
        const storeScopeMatch = !forceFresh && __tmCalendarTaskStoreScopeMatches(allDocIds);
        try {
            const expectedDocCount = new Set((Array.isArray(allDocIds) ? allDocIds : []).map((id) => String(id || '').trim()).filter(Boolean)).size;
            const loadedDocCount = new Set((Array.isArray(state.__tmLoadedDocIdsForTasks) ? state.__tmLoadedDocIdsForTasks : []).map((id) => String(id || '').trim()).filter(Boolean)).size;
            window.__tmCalendarTaskLastStoreScope = {
                match: storeScopeMatch,
                expectedDocCount,
                loadedDocCount,
                storeRevision,
            };
        } catch (e) {}
        // A SQL snapshot is authoritative for its short TTL. The task store
        // revision can advance while startup hydration is still running, and
        // that must not make the same complete SQL result run again.
        const cacheRevisionMatches = prev?.source !== 'task-store'
            || !Number.isFinite(Number(prev.storeRevision))
            || Number(prev.storeRevision) === storeRevision;
        if (!forceFresh && prev && prev.key === key && Array.isArray(prev.tasks)
            && (opts.requireCompleteCache !== true || prev.complete === true)
            && cacheRevisionMatches
            && (Date.now() - (Number(prev.ts) || 0) < maxAgeMs)) {
            return prev.tasks;
        }
        if (!allDocIds.length) {
            window.__tmCalendarAllTasksCache = { key, ts: Date.now(), tasks: [], complete: true, source: 'store', storeRevision };
            return [];
        }
        const sharedLoad = __tmGetCalendarTaskSharedLoadState(key);
        if (sharedLoad?.promise
            && (sharedLoad.key === key
                || sharedLoad.scopeKey === key
                || sharedLoad.anyScope === true)
            && (!requireComplete || sharedLoad.requireComplete === true)) {
            opts.__tmCalendarTaskLoadReused = true;
            opts.__tmCalendarTaskLoadCachePath = 'inflight';
            opts.__tmCalendarTaskLoadCacheStatus = 'reuse';
            try {
                window.__tmCalendarTaskLastLoadMeta = {
                    key,
                    cachePath: 'inflight',
                    cacheStatus: 'reuse',
                    reused: true,
                };
            } catch (e) {}
            return sharedLoad.promise;
        }
        if (__tmCalendarTaskFullLoadPromise) {
            if (!requireComplete || __tmCalendarTaskFullLoadRequireComplete === true) {
                opts.__tmCalendarTaskLoadReused = true;
                opts.__tmCalendarTaskLoadCachePath = 'inflight';
                opts.__tmCalendarTaskLoadCacheStatus = 'reuse';
                return __tmCalendarTaskFullLoadPromise;
            }
        }
        opts.__tmCalendarTaskLoadReused = false;
        opts.__tmCalendarTaskLoadCachePath = 'sql';
        opts.__tmCalendarTaskLoadCacheStatus = 'miss';
        try {
            window.__tmCalendarTaskLastLoadMeta = {
                key,
                cachePath: 'sql',
                cacheStatus: 'miss',
                reused: false,
            };
        } catch (e) {}
        const run = (async () => {
            if (storeScopeMatch) {
                const storeTasks = __tmGetCalendarTaskStoreRowsSync();
                // A document reload can leave the scope metadata intact while the
                // flat store only contains one group. Verify coverage before publishing
                // a complete result. SQL also resolves legitimately empty documents.
                const representedDocs = new Set(storeTasks.map(task => task.root_id || task.docId));
                if (storeTasks.length > 0 && allDocIds.every(id => representedDocs.has(id))) {
                    await globalThis.__tmProjectVisibility?.prepareTaskHeadings(storeTasks);
                    if (changed() || storeRevision !== (Number(globalThis.__tmTaskStore?.revision?.()) || 0)) return null;
                    const out = [];
                    storeTasks.forEach((task) => __tmAppendCalendarTaskAndRepeatHistory(out, task));
                    window.__tmCalendarAllTasksCache = {
                        key,
                        ts: Date.now(),
                        tasks: out,
                        complete: true,
                        source: 'task-store',
                        storeRevision: Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0,
                    };
                    return out;
                }
            }
            try { await MetaStore.load?.(); } catch (e) {}
            if (changed()) return null;
            if (version && !prev && !await __tmFlushSqlTransactionsSafe('calendar-source-change')) {
                throw new Error(__tmT("calendar.failedToReadTaskDates"));
            }
            const res = await API.getTasksByDocuments(allDocIds, limit, {
                doneOnly: false,
                forceFresh,
                // Calendar projection does not need parent aggregates or
                // custom-field hydration. Keep the canonical task query, but
                // use its lightweight options to avoid work for the list UI.
                skipParentTaskJoin: false,
                customFieldIds: [],
                // The calendar already resolves the complete document scope;
                // one SQL query is materially cheaper than the API's default
                // serial 24-document chunk loop for a cold all-scope read.
                disableChunkedQuery: true,
            });
            if (changed()) return null;
            const truncated = !!(res?.truncated || res?.queryLimit?.truncated || res?.limitReached || res?.limitReachedDocIds?.length);
            if (opts.failOnTruncation === true && truncated) {
                throw new Error(__tmT("calendar.taskCountExceedsTheReadLimit"));
            }
            if (res?.stale || res?.cancelled || res?.readFailure || !Array.isArray(res?.tasks)) {
                throw new Error(__tmT("calendar.failedToReadTaskDates"));
            }
            const tasks = res.tasks;
            await globalThis.__tmProjectVisibility?.prepareTaskHeadings(tasks);
            if (changed()) return null;
            const out = __tmNormalizeCalendarTaskRows(tasks);
            window.__tmCalendarAllTasksCache = {
                key,
                ts: Date.now(),
                tasks: out,
                complete: !truncated,
                source: 'sql',
                storeRevision: Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0,
            };
            return out;
        })();
        // Release both shared locks before retrying, or the retry awaits itself.
        let tracked = run.finally(() => {
            if (__tmCalendarTaskFullLoadPromise === tracked) {
                __tmCalendarTaskFullLoadPromise = null;
                __tmCalendarTaskFullLoadRequireComplete = false;
            }
            __tmClearCalendarTaskSharedLoadState(tracked);
        }).then(tasks => tasks === null || changed() ? retry() : tasks);
        __tmCalendarTaskFullLoadPromise = tracked;
        __tmCalendarTaskFullLoadRequireComplete = requireComplete;
        __tmSetCalendarTaskSharedLoadState({ key, scopeKey: key, anyScope: true, promise: tracked });
        try {
            const sharedState = __tmGetCalendarTaskSharedLoadState();
            if (sharedState && sharedState.promise === tracked) sharedState.requireComplete = requireComplete;
        } catch (e) {}
        return tracked;
    }

    function __tmCalendarTaskCacheIsFresh(maxAgeMs = 8000) {
        const prev = window.__tmCalendarAllTasksCache;
        if (!prev || !Array.isArray(prev.tasks)) return false;
        // A partial task snapshot is useful for the first paint, but it is
        // never authoritative. Treat it as stale so a mounted calendar can
        // continue the full index warm-up instead of getting stuck on the
        // partial candidate list.
        if (prev.complete !== true) return false;
        return (Date.now() - (Number(prev.ts) || 0)) < maxAgeMs;
    }

    window.tmEnsureCalendarTaskCache = async function(options) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (!__tmShouldAllowCalendarTaskCacheFullLoad(opts)) {
            const cachedTasks = Array.isArray(window.__tmCalendarAllTasksCache?.tasks) ? window.__tmCalendarAllTasksCache.tasks : [];
            return cachedTasks;
        }
        if (__tmCalendarTaskCacheWarmPromise) return __tmCalendarTaskCacheWarmPromise;
        const run = Promise.resolve().then(async () => {
            try { await window.tmCalendarWarmDocsToGroupCache?.(); } catch (e) {}
            const previousCache = window.__tmCalendarAllTasksCache;
            const previousTaskCount = Array.isArray(previousCache?.tasks) ? previousCache.tasks.length : NaN;
            const previousTaskCacheComplete = previousCache?.complete === true;
            const tasks = await __tmLoadAllTasksForCalendarCache(opts);
            if (opts.refresh !== false) {
                try {
                    __tmRequestCalendarTaskCacheWarmRefresh({
                        ...opts,
                        __tmPreviousTaskCount: previousTaskCount,
                        __tmPreviousTaskCacheComplete: previousTaskCacheComplete,
                    }, tasks);
                } catch (e) {}
            }
            return tasks;
        });
        let tracked = null;
        tracked = run.finally(() => {
            if (__tmCalendarTaskCacheWarmPromise === tracked) __tmCalendarTaskCacheWarmPromise = null;
        });
        __tmCalendarTaskCacheWarmPromise = tracked;
        return tracked;
    };

    window.tmWarmCalendarTaskCacheIfStale = function(options) {
        const opts = (options && typeof options === 'object') ? options : {};
        const maxAgeMs = Number.isFinite(Number(opts.maxAgeMs)) ? Math.max(0, Math.floor(Number(opts.maxAgeMs))) : 8000;
        if (__tmCalendarTaskCacheWarmPromise) return false;
        if (__tmCalendarTaskCacheIsFresh(maxAgeMs)) return false;
        if (!__tmShouldAllowCalendarTaskCacheFullLoad(opts)) {
            return false;
        }
        try {
            const warmOptions = opts.refresh === true && opts.requireCompleteCache !== false
                ? { ...opts, requireCompleteCache: true }
                : opts;
            Promise.resolve().then(() => window.tmEnsureCalendarTaskCache?.(warmOptions)).catch(() => null);
            return true;
        } catch (e) {
            return false;
        }
    };

    function __tmBuildCalendarTaskRowsSync(limit = 0) {
        const hasLimit = Number.isFinite(Number(limit)) && Number(limit) > 0;
        const max = hasLimit ? Math.max(1, Math.min(500, Math.floor(Number(limit)))) : Number.POSITIVE_INFINITY;
        const { tasks, docsToGroup } = __tmGetCalendarTaskCandidatesSync();
        const map = new Map(tasks.map((t) => [String(t?.id || '').trim(), t]).filter(([k]) => !!k));
        const depthMemo = new Map();
        const getDepth = (id) => {
            const tid = String(id || '').trim();
            if (!tid) return 0;
            if (depthMemo.has(tid)) return depthMemo.get(tid);
            const task = map.get(tid);
            if (!task) return 0;
            const pid = String(task.parentTaskId || '').trim();
            const depth = pid ? Math.min(20, getDepth(pid) + 1) : 0;
            depthMemo.set(tid, depth);
            return depth;
        };

        const out = [];
        for (const task of tasks) {
            if (!task || __tmIsCalendarTaskDoneSync(task) || __tmIsTaskCanceled(task)) continue;
            const id = String(task.id || '').trim();
            if (!id) continue;
            const title = __tmResolveCalendarTaskDisplayTitle(task, __tmT("calendar.untitled"));
            const docId = String(task.root_id || '').trim();
            const gid = docId ? docsToGroup.get(docId) : '';
            const calendarId = gid ? `group:${gid}` : 'default';
            out.push({
                id,
                task,
                title,
                duration: String(task?.duration || '').trim(),
                tomatoSummary: __tmGetTaskTomatoSummaryText(task),
                tomatoSummaryHtml: __tmGetTaskTomatoSummaryHtml(task),
                tomatoEstimateCount: __tmGetTomatoCountDisplay(__tmGetTaskTomatoEstimateCount(task)),
                tomatoCount: __tmGetTomatoCountDisplay(__tmGetTaskTomatoCount(task)),
                spent: __tmGetTaskSpentDisplay(task),
                spentHtml: __tmGetTaskSpentDisplayHtml(task),
                calendarId,
                depth: getDepth(id),
            });
            if (out.length >= max) break;
        }
        return out;
    }

    function __tmBuildCalendarTaskTableFallbackHtml() {
        const titleStyleBatch = {};
        const rawColOrder = Array.isArray(SettingsStore.data.columnOrder) && SettingsStore.data.columnOrder.length
            ? SettingsStore.data.columnOrder
            : ['content', 'tomatoSummary'];
        const knownColumnKeys = typeof __tmGetKnownColumnKeys === 'function' ? __tmGetKnownColumnKeys() : null;
        const colOrder = rawColOrder
            .map((col) => String(col || '').trim())
            .filter((col, index, arr) => col && (!knownColumnKeys || knownColumnKeys.has(col)) && arr.indexOf(col) === index);
        if (!colOrder.length) colOrder.push('content', 'tomatoSummary');
        const widths = SettingsStore.data.columnWidths || SettingsStore.data.calendarColumnWidths || {};
        const tableLayout = __tmGetTableWidthLayout(colOrder, widths, state.tableAvailableWidth);
        const headers = {
            content: `<th data-col="content" style="${tableLayout.cellStyle('content', 'white-space: nowrap; overflow: hidden;')}">${__tmT("task.taskContent")}<span class="tm-col-resize" onmousedown="startColResize(event, 'content')"></span></th>`,
            tomatoSummary: `<th data-col="tomatoSummary" style="${tableLayout.cellStyle('tomatoSummary', 'text-align: center; white-space: nowrap; overflow: hidden;')}">${__tmT("calendar.focus")}<span class="tm-col-resize" onmousedown="startColResize(event, 'tomatoSummary')"></span></th>`,
        };
        const buildCell = (item, col) => {
            if (col === 'content') {
                let contentHtml = '';
                try {
                    contentHtml = `${API.renderTaskContentHtml(item.task?.markdown, item.title)}${__tmRenderGlobalCollectDocTaskInlineIcon(item.task)}`;
                } catch (e) {
                    contentHtml = esc(item.title);
                }
                const depthPad = 8 + Math.min(6, Math.max(0, Number(item.depth) || 0)) * 14;
                return `
                        <td style="${tableLayout.cellStyle('content')}">
                            <div class="tm-task-cell" style="padding-left:${depthPad}px;">
                                <span class="tm-task-text">
                                    <span class="tm-task-content-clickable" onclick="tmTaskTitleClick('${escSq(item.id)}', event, { surface: 'calendar' })"${__tmBuildTooltipAttrs(API.getTaskTitlePresentation(item.task?.markdown, item.title || __tmT("kernel.noContent")).text, { side: 'bottom', ariaLabel: false })} style="${__tmBuildTaskTitleOpacityStyle(item.task, null, titleStyleBatch)}">${contentHtml}</span>
                                </span>
                            </div>
                        </td>`;
            }
            if (col === 'tomatoSummary') return `<td class="tm-cell-editable tm-task-meta-cell" data-tm-task-time-field="tomatoSummary" style="${tableLayout.cellStyle('tomatoSummary', 'text-align: center; font-variant-numeric: inherit;')}" onclick="tmBeginCellEdit('${escSq(item.id)}','tomatoSummary',this,event)">${item.tomatoSummaryHtml || esc(item.tomatoSummary || '')}</td>`;
            return '';
        };
        const rows = __tmBuildCalendarTaskRowsSync(300);
        const tbody = rows.length
            ? rows.map((item) => {
                return `
                    <tr data-id="${esc(item.id)}" data-calendar-id="${esc(item.calendarId)}">
                        ${colOrder.map((col) => buildCell(item, col)).join('')}
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="${Math.max(1, colOrder.length || 3)}" style="text-align: center; padding: 40px; color: var(--tm-secondary-text);">${__tmT("calendar.noTasks")}${__tmEmptyDocActionHtml()}</td></tr>`;
        const thead = colOrder.map((col) => headers[col] || '').join('');
        return `
            <div class="tm-calendar-task-list" style="height:100%; display:flex; flex-direction:column;">
                <table class="tm-table" id="tmTaskTable" data-tm-table="calendar" style="${tableLayout.tableStyle}">
                    <thead><tr>${thead}</tr></thead>
                    <tbody>${tbody}</tbody>
                </table>
            </div>
        `;
    }

    window.tmGetCalendarDragTasks = function(limit) {
        const max = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(500, Math.floor(Number(limit)))) : 200;
        const { tasks, docsToGroup } = __tmGetCalendarTaskCandidatesSync();

        const mode = String(SettingsStore.data.tomatoSpentAttrMode || 'minutes').trim() || 'minutes';
        const useHours = !!(SettingsStore.data.enableTomatoIntegration && mode === 'hours');

        const out = [];
        for (const t of tasks) {
            if (!t) continue;
            if ((typeof __tmIsTaskDoneEffective === 'function' ? __tmIsTaskDoneEffective(t) : t.done) && !(typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(t))) continue;
            const id = String(t.id || '').trim();
            if (!id) continue;
            const title = __tmResolveCalendarTaskDisplayTitle(t, '');
            const docId = String(t.root_id || '').trim();
            const gid = docId ? docsToGroup.get(docId) : '';
            const calendarId = gid ? `group:${gid}` : 'default';

            const mins = __tmParseDurationMinutes(t?.duration);
            const durationExplicit = Number.isFinite(Number(mins)) && Number(mins) > 0;
            const durationMin = durationExplicit ? Math.round(Number(mins)) : 60;

            let spent = '';
            try {
                if (useHours) spent = __tmFormatSpentHours(__tmGetTaskTomatoFocusValues(t).tomatoHours) || '';
                else spent = __tmFormatSpentMinutes(__tmGetTaskSpentMinutes(t)) || '';
            } catch (e) {}

            out.push({
                id,
                title: title || __tmT("calendar.untitled"),
                content: String(t?.content || t?.raw_content || title || '').trim(),
                markdown: String(t?.markdown || '').trim(),
                spent,
                durationMin,
                durationExplicit,
                documentID: docId,
                calendarId,
            });
            if (out.length >= max) break;
        }
        return out;
    };

    window.tmQueryCalendarTasks = function(params) {
        const p = (params && typeof params === 'object') ? params : {};
        const size = Number.isFinite(Number(p.pageSize)) ? Math.max(20, Math.min(500, Math.floor(Number(p.pageSize)))) : 200;
        const page = Number.isFinite(Number(p.page)) ? Math.max(1, Math.floor(Number(p.page))) : 1;
        const q = String(p.query || '').trim().toLowerCase();

        const { tasks, docsToGroup } = __tmGetCalendarTaskCandidatesSync();
        const map = new Map(tasks.map((t) => [String(t?.id || '').trim(), t]).filter(([k]) => !!k));
        const childSet = new Set();
        for (const t of tasks) {
            const pid = String(t?.parentTaskId || '').trim();
            if (pid) childSet.add(pid);
        }
        const depthMemo = new Map();
        const getDepth = (id) => {
            if (!id) return 0;
            if (depthMemo.has(id)) return depthMemo.get(id);
            const t = map.get(id);
            if (!t) return 0;
            const pid = String(t.parentTaskId || '').trim();
            const d = pid ? Math.min(20, getDepth(pid) + 1) : 0;
            depthMemo.set(id, d);
            return d;
        };

        const mode = String(SettingsStore.data.tomatoSpentAttrMode || 'minutes').trim() || 'minutes';
        const useHours = !!(SettingsStore.data.enableTomatoIntegration && mode === 'hours');

        const all = [];
        for (const t of tasks) {
            if (!t) continue;
            if ((typeof __tmIsTaskDoneEffective === 'function' ? __tmIsTaskDoneEffective(t) : t.done) && !(typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(t))) continue;
            const id = String(t.id || '').trim();
            if (!id) continue;
            const title = __tmResolveCalendarTaskDisplayTitle(t, __tmT("calendar.untitled"));
            if (q && !title.toLowerCase().includes(q)) continue;
            const docId = String(t.root_id || '').trim();
            const gid = docId ? docsToGroup.get(docId) : '';
            const calendarId = gid ? `group:${gid}` : 'default';

            const mins = __tmParseDurationMinutes(t?.duration);
            const durationExplicit = Number.isFinite(Number(mins)) && Number(mins) > 0;
            const durationMin = durationExplicit ? Math.round(Number(mins)) : 60;

            let spent = '';
            try {
                if (useHours) spent = __tmFormatSpentHours(__tmGetTaskTomatoFocusValues(t).tomatoHours) || '';
                else spent = __tmFormatSpentMinutes(__tmGetTaskSpentMinutes(t)) || '';
            } catch (e) {}

            all.push({
                id,
                title,
                content: String(t?.content || t?.raw_content || title || '').trim(),
                markdown: String(t?.markdown || '').trim(),
                spent,
                durationMin,
                durationExplicit,
                documentID: docId,
                calendarId,
                depth: getDepth(id),
                hasChildren: childSet.has(id),
            });
        }

        const total = all.length;
        if (total === 0) {
            try { window.tmWarmCalendarTaskCacheIfStale?.({ refresh: true }); } catch (e) {}
        }
        const start = (page - 1) * size;
        const items = all.slice(start, start + size);
        return { total, page, pageSize: size, items };
    };

    function __tmBuildCalendarCheckinTaskDateEvents(task, rangeStart, rangeEnd, docsToGroup = null) {
        if (typeof __tmIsCheckinTask !== 'function' || !__tmIsCheckinTask(task)) return null;
        const id = String(task?.id || '').trim();
        if (!id || __tmIsCalendarTaskPendingDeletedSync(id)) return [];
        const startKey = __tmNormalizeDateOnly(rangeStart);
        const endKey = __tmNormalizeDateOnly(rangeEnd);
        if (!startKey || !endKey || endKey < startKey) return [];
        const dates = __tmRepeatCoreIterate(task.repeatRule || task.repeat_rule || {}, {
            fromDateKey: startKey,
            toDateKey: endKey,
            limit: 2400,
        });
        const title = __tmResolveCalendarTaskDisplayTitle(task, __tmT("calendar.untitled"));
        const docId = String(task.root_id || '').trim();
        const groupMap = docsToGroup instanceof Map ? docsToGroup : __tmGetCalendarDocsToGroupMapSync();
        const gid = docId ? groupMap.get(docId) : '';
        const calendarId = gid ? `group:${gid}` : 'default';
        const itemColor = typeof __tmReadTaskMetaAttrValue === 'function'
            ? __tmReadTaskMetaAttrValue(task, 'taskDateColor')
            : '';
        const taskDateColor = String(task.taskDateColor || task.task_date_color || itemColor || '').trim();
        const todayKey = __tmNormalizeDateOnly(new Date());
        const history = __tmGetTaskCheckinHistory(task);
        const checkedDates = new Set(history.map((entry) => entry.scheduledDate));
        const dateMap = new Map(dates.map((occurrence) => [occurrence.dateKey, occurrence]));
        history.forEach((entry) => {
            const day = entry.scheduledDate;
            if (day >= startKey && day <= endKey && day) dateMap.set(day, { dateKey: day, historical: true });
        });
        return Array.from(dateMap.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey)).map((occurrence) => {
            const day = occurrence.dateKey;
            const future = !!todayKey && day > todayKey;
            return {
                id: `checkin:${id}:${day}`,
                taskId: id,
                title,
                titleMarkdown: String(task.markdown || task.content || title || '').trim(),
                remark: String(task.remark || '').trim(),
                start: day,
                endExclusive: __tmShiftTaskRepeatDateKey(day, 1),
                calendarId,
                docId,
                taskDateColor,
                color: taskDateColor,
                sourceStart: day,
                sourceCompletion: day,
                milestone: true,
                sourceTaskId: '',
                recurringSourceTaskId: '',
                recurringCompletedAt: '',
                isRecurringInstance: false,
                isRecurringInstanceReadOnly: future,
                checkin: true,
                checkinDate: day,
                checkinHistorical: occurrence.historical === true,
                checkinFuture: future,
                allDayBottom: false,
                done: checkedDates.has(day),
            };
        });
    }

    window.tmBuildCalendarCheckinTaskDateEvents = __tmBuildCalendarCheckinTaskDateEvents;

    // Only the last main calendar window holds detail rows. Its documents are
    // complete (including undated children), but it is never a global task source.
    let __tmCalendarTaskDateWindow = null;
    let __tmCalendarTaskDateWindowRequest = 0;
    globalThis.__tmGetCalendarTaskDateWindow = () => {
        const current = __tmCalendarTaskDateWindow;
        if (!current) return null;
        if (window.__tmCalendarAllTasksCache?.complete || Date.now() - current.ts > 300000
            || current.revision !== globalThis.__tmTaskStore?.revision?.()
            || current.settings !== SettingsStore.data.settingsUpdatedAt || current.generation !== __tmTaskReadGeneration) {
            __tmCalendarTaskDateWindow = null;
            return null;
        }
        return current;
    };

    // A compact row can rule out a document, never stand in for its task details.
    // Unbounded recurrence, rollups and local overlays may contribute dates that
    // are not apparent from the two stored endpoints. Keep those documents.
    function __tmCalendarIndexMayMatch(row, start, end, historyBefore, pendingDates) {
        if (row.repeatHistory || (row.repeatRule && row.repeatRule.enabled !== false)
            || row.dateMode === 'rollup' || pendingDates.has(row.id)) return true;
        const meta = MetaStore.get(row.id);
        if (meta?.repeatHistory?.length || (meta?.repeatRule && meta.repeatRule.enabled !== false)) return true;
        const from = __tmNormalizeDateOnly(row.startDate);
        const to = __tmNormalizeDateOnly(row.completionTime);
        if ((!from && row.startDate) || (!to && row.completionTime)) return true;
        if (!from && !to) return false;
        const first = from && to ? (from < to ? from : to) : from || to;
        const last = from && to ? (from > to ? from : to) : from || to;
        if (first >= end || last < start) return false;
        // The list requests history for outstanding tasks, not just this month.
        if (historyBefore && last < historyBefore && row.done && __tmIsCalendarTaskDoneSync(row)) {
            const live = __tmGetCalendarFlatTaskByIdSync(row.id);
            return !!live && !__tmIsCalendarTaskDoneSync(live);
        }
        return true;
    }

    async function __tmReadCalendarTaskDateWindow(start, end, historyBefore) {
        // Don't wait for a cold index file or compete with the shared full reader.
        const store = __tmTaskIndexStoreCache;
        if (!store || !start || !end || start >= end || __tmTaskIndexReadBusy()
            || window.__tmCalendarAllTasksCache?.complete || __tmGetCalendarTaskSharedLoadState()?.promise) return null;
        const scopeToken = __tmCaptureTaskReadToken();
        const ids = await __tmResolveCalendarTaskDocIdsShared({ includeQuickAddDoc: true });
        if (!__tmIsTaskReadTokenCurrent(scopeToken)) throw new Error('calendar scope changed');
        if (ids.length <= __TM_TASK_INDEX_REPAIR_BATCH_SIZE || __tmCalendarTaskStoreScopeMatches(ids)) return null;
        const token = __tmCaptureTaskReadToken(ids);
        const current = () => store === __tmTaskIndexStoreCache
            && __tmIsTaskReadTokenCurrent(token) && !__tmTaskIndexReadBusy();
        const plan = __tmPlanTaskIndexRead(store, ids, { queryLimit: __TM_TASK_INDEX_QUERY_LIMIT });
        if (!plan) return null;
        await MetaStore.load?.();
        const pending = __tmBuildVisibleDateFallbackTaskIdSet();
        for (const [id, doc] of plan.docs) {
            if (doc.tasks.some(row => __tmCalendarIndexMayMatch(row, start, end, historyBefore, pending))) plan.reload.add(id);
        }
        // Broad windows are cheaper as one ordinary full read, reusable by other consumers.
        if (plan.reload.size * 2 >= ids.length) return null;
        const revisions = await __tmVerifyTaskIndexRead(plan);
        if (!revisions || !current()) throw new Error('calendar index changed');
        const selected = [];
        for (const id of plan.reload) {
            const meta = revisions.get(id);
            if (meta.taskCount) selected.push(id);
            else plan.docs.set(id, { id, docUpdated: meta.docUpdated, tasks: [] });
        }
        if (!selected.length) return [];
        if (selected.length * 2 >= ids.length) return null;
        const result = await API.getTasksByDocuments(selected, __TM_TASK_INDEX_QUERY_LIMIT, {
            doneOnly: false, forceFresh: true, skipParentTaskJoin: false, customFieldIds: [], disableChunkedQuery: true,
        });
        if (!current() || !Array.isArray(result?.tasks) || result.readFailure || result.stale || result.cancelled
            || result.truncated || result.queryLimit?.truncated || result.limitReached || result.limitReachedDocIds?.length) {
            throw new Error('calendar index read failed');
        }
        // Verify the exact physical rows AND the excluded documents before projecting.
        const replacements = new Map(selected.map(id => [id, { id, docUpdated: revisions.get(id).docUpdated, tasks: [] }]));
        for (const row of result.tasks) {
            const doc = replacements.get(row?.root_id);
            if (!doc || !row.hash || !row.updated) throw new Error('calendar index row incomplete');
            doc.tasks.push(row);
        }
        for (const [id, doc] of replacements) {
            if (doc.tasks.length !== revisions.get(id).taskCount) throw new Error('calendar index count changed');
        }
        await globalThis.__tmProjectVisibility?.prepareTaskHeadings(result.tasks);
        const proof = await __tmCheckTaskIndexRevisions(ids, ids.map(id => replacements.get(id) || plan.docs.get(id)), 1500);
        if (!current() || proof.status !== 'unchanged') throw new Error('calendar index changed');
        return __tmNormalizeCalendarTaskRows(result.tasks);
    }

    window.tmQueryCalendarTaskDateEvents = async function(rangeStart, rangeEnd, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const mainWindow = opts.viewType && opts.calendar !== 'side' && !Array.isArray(opts.docIds);
        const request = mainWindow ? ++__tmCalendarTaskDateWindowRequest : 0;
        // Keep cache completeness alongside the projected array. Calendar
        // source refreshes must not treat a partial first-paint snapshot as an
        // authoritative replacement for events already on screen.
        const markTaskDateQueryResult = (events, complete, path = '') => {
            const list = globalThis.__tmDateFilter?.filterCalendarEvents(Array.isArray(events) ? events : [], opts)
                || (Array.isArray(events) ? events : []);
            try {
                Object.defineProperties(list, {
                    __tmTaskDateQueryComplete: {
                        value: complete === true,
                        writable: true,
                        configurable: true,
                    },
                    __tmTaskDateQueryPath: {
                        value: String(path || '').trim(),
                        writable: true,
                        configurable: true,
                    },
                });
            } catch (e) {
                try { list.__tmTaskDateQueryComplete = complete === true; } catch (e2) {}
                try { list.__tmTaskDateQueryPath = String(path || '').trim(); } catch (e2) {}
            }
            return list;
        };
        const startKey = __tmNormalizeDateOnly(rangeStart);
        const endKey = __tmNormalizeDateOnly(rangeEnd);
        const forceFreshUntil = Number(globalThis.__tmCalendarTaskDateForceFreshUntil || 0) || 0;
        const forceFresh = opts.forceFresh === true || opts.force === true || (forceFreshUntil > Date.now());
        const toTs = (k) => {
            const kk = String(k || '').trim();
            if (!kk) return 0;
            const d = new Date(`${kk}T12:00:00`);
            return Number.isNaN(d.getTime()) ? 0 : d.getTime();
        };
        const rangeStartTs = toTs(startKey) || 0;
        const rangeEndTs = toTs(endKey) || 0;
        const nextDay = (k) => {
            const ts = toTs(k);
            if (!ts) return '';
            const d = new Date(ts + 86400000);
            const pad = (n) => String(n).padStart(2, '0');
            return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        };
        const scheduleTaskDateCacheWarm = (reason = 'taskdate-fast-first') => {
            const runtimeMobile = (() => {
                try {
                    return !!(globalThis.__tmRuntimeHost?.getInfo?.()?.runtimeMobileClient
                        ?? (typeof __tmIsRuntimeMobileClient === 'function' && __tmIsRuntimeMobileClient()));
                } catch (e) {
                    return false;
                }
            })();
            const jobStartedAt = Date.now();
            const maxPostponeMs = runtimeMobile ? 18000 : 8000;
            const allowInactiveFullLoad = opts.allowInactiveFullLoad === true || opts.allowInactiveView === true;
            const getWarmWaitMeta = () => {
                const reasons = [];
                let waitMs = 0;
                const now = Date.now();
                try {
                    if (typeof __tmGetHighPriorityInteractionWaitMs === 'function') {
                        const highPriorityWait = __tmGetHighPriorityInteractionWaitMs(runtimeMobile ? 160 : 80);
                        if (highPriorityWait > 0) {
                            waitMs = Math.max(waitMs, highPriorityWait);
                            reasons.push('high-priority-interaction');
                        }
                    }
                } catch (e) {}
                try {
                    if (typeof __tmShouldDeferMainViewRefreshForActiveScroll === 'function'
                        && __tmShouldDeferMainViewRefreshForActiveScroll({ mode: 'current', reason })) {
                        const scrollWait = typeof __tmGetDeferredMainViewRefreshDelay === 'function'
                            ? __tmGetDeferredMainViewRefreshDelay({ mode: 'current', reason })
                            : (runtimeMobile ? 2200 : 900);
                        waitMs = Math.max(waitMs, scrollWait);
                        reasons.push('main-scroll-active');
                    }
                } catch (e) {}
                try {
                    const modal = state.modal instanceof Element ? state.modal : document;
                    const activeScroll = modal?.querySelector?.('.tm-scroll-active');
                    if (activeScroll) {
                        waitMs = Math.max(waitMs, runtimeMobile ? 2200 : 900);
                        reasons.push('scroll-active');
                    }
                } catch (e) {}
                try {
                    const body = state.modal?.querySelector?.('.tm-body.tm-body--kanban');
                    if (body instanceof HTMLElement) {
                        const lastScrollTs = Number(body.__tmKanbanSnapLastScrollTs || body.__tmLastUserScrollTs || 0) || 0;
                        const panActive = body.classList.contains('tm-body--kanban-pan-active')
                            || body.__tmKanbanSnapPanActive
                            || body.__tmKanbanSnapPointerActive
                            || Number(body.__tmKanbanSnapAnimRaf || 0) > 0
                            || Number(body.__tmKanbanSnapSettleTimer || 0) > 0;
                        if (panActive || (lastScrollTs > 0 && now - lastScrollTs < 1600)) {
                            waitMs = Math.max(waitMs, runtimeMobile ? 2200 : 900);
                            reasons.push('kanban-scroll-active');
                        }
                    }
                } catch (e) {}
                try {
                    const bodies = Array.from(state.modal?.querySelectorAll?.('.tm-kanban-col-body') || []);
                    if (bodies.some((item) => {
                        const lastScrollTs = Number(item?.__tmLastUserScrollTs || 0) || 0;
                        return item?.classList?.contains?.('tm-scroll-active') || (lastScrollTs > 0 && now - lastScrollTs < 1600);
                    })) {
                        waitMs = Math.max(waitMs, runtimeMobile ? 2200 : 900);
                        reasons.push('kanban-col-scroll-active');
                    }
                } catch (e) {}
                return {
                    waitMs: Math.max(0, Math.min(runtimeMobile ? 5200 : 2600, Math.round(waitMs || 0))),
                    reason: Array.from(new Set(reasons)).join(','),
                };
            };
            const run = () => {
                const waitMeta = getWarmWaitMeta();
                const elapsedMs = Date.now() - jobStartedAt;
                if (waitMeta.waitMs > 0 && elapsedMs < maxPostponeMs) {
                    try { setTimeout(run, waitMeta.waitMs); } catch (e) {}
                    return;
                }
                try {
                    window.tmWarmCalendarTaskCacheIfStale?.({
                        refresh: true,
                        source: reason,
                        maxAgeMs: 8000,
                        allowInactiveFullLoad,
                        allowInactiveView: allowInactiveFullLoad,
                    });
                } catch (e) {}
            };
            try {
                const delayMs = runtimeMobile ? 1800 : 700;
                setTimeout(() => {
                    try {
                        if (typeof __tmScheduleIdleTask === 'function') {
                            __tmScheduleIdleTask(run, runtimeMobile ? 1800 : 900);
                            return;
                    }
                } catch (e2) {}
                    run();
                }, delayMs);
            } catch (e) {
                window.tmWarmCalendarTaskCacheIfStale?.({
                    refresh: true,
                    source: reason,
                    maxAgeMs: 8000,
                    allowInactiveFullLoad,
                    allowInactiveView: allowInactiveFullLoad,
                });
            }
        };
        const buildTaskDateEventsFromTasks = (tasks, docsToGroup = new Map()) => {
            const filtered = Array.isArray(tasks) ? tasks : [];
            const groupMap = docsToGroup instanceof Map ? docsToGroup : new Map();
            const out = [];
            for (const t of filtered) {
                if (!t) continue;
                const id = String(t.id || '').trim();
                if (!id || __tmIsCalendarTaskPendingDeletedSync(id)) continue;
                const checkinEvents = __tmBuildCalendarCheckinTaskDateEvents(t, startKey, endKey, groupMap);
                if (checkinEvents) {
                    out.push(...checkinEvents);
                    continue;
                }
                let done = __tmIsCalendarTaskDoneSync(t);
                try {
                    const liveTask = __tmGetCalendarFlatTaskByIdSync(id);
                    if (liveTask && !__tmCalendarHasNewerOccurrence(t, liveTask)) done = __tmIsCalendarTaskDoneSync(liveTask);
                } catch (e) {}
                if (opts.excludeCompleted === true && (done || __tmIsTaskCanceled(t))) continue;
                const s0 = __tmNormalizeDateOnly(t?.startDate);
                const e0 = __tmNormalizeDateOnly(t?.completionTime);
                if (!s0 && !e0) continue;
                // Historical rows are requested solely for today's overdue
                // section. Never discard an open task or a visible span.
                if (opts.listHistoryBefore && done && s0 < opts.listHistoryBefore && e0 < opts.listHistoryBefore) continue;
                const milestoneRaw = t?.milestone;
                const isMilestone = typeof milestoneRaw === 'boolean'
                    ? milestoneRaw
                    : ['1', 'true'].includes(String(milestoneRaw || '').trim().toLowerCase());
                const hasBothDates = !!s0 && !!e0;
                const start = (isMilestone && hasBothDates) ? e0 : (s0 || e0);
                let end = e0 || s0 || start;
                if (start && end && start > end) end = start;
                const startTs = toTs(start);
                const endExKey = nextDay(end);
                const endExTs = toTs(endExKey);
                if (rangeStartTs && endExTs && endExTs <= rangeStartTs) continue;
                if (rangeEndTs && startTs && startTs >= rangeEndTs) continue;

                const title = __tmResolveCalendarTaskDisplayTitle(t, __tmT("calendar.untitled"));
                const docId = String(t.root_id || '').trim();
                const gid = docId ? groupMap.get(docId) : '';
                const calendarId = gid ? `group:${gid}` : 'default';
                const taskDateColorAttrValue = typeof __tmReadTaskMetaAttrValue === 'function'
                    ? __tmReadTaskMetaAttrValue(t, 'taskDateColor')
                    : '';
                const taskDateColor = String(t?.taskDateColor || t?.task_date_color || t?.custom_task_date_color || taskDateColorAttrValue || t?.['custom-task-date-color'] || '').trim();
                const allDayBottomRaw = t?.allDayBottom ?? t?.custom_all_day_bottom ?? t?.customAllDayBottom;
                const allDayBottom = allDayBottomRaw === true
                    || allDayBottomRaw === 1
                    || ['1', 'true'].includes(String(allDayBottomRaw || '').trim().toLowerCase());
                const repeatRule = t.repeatRule || t.repeat_rule;
                const recurring = !t.isRecurringInstance && (repeatRule?.enabled
                    || (typeof repeatRule === 'string' && repeatRule && __tmGetTaskRepeatRule(t).enabled));
                out.push({
                    id,
                    title,
                    titleMarkdown: String(t?.markdown || t?.content || title || '').trim(),
                    remark: String(t?.remark || t?.custom_remark || t?.customRemark || '').trim(),
                    start,
                    endExclusive: endExKey || nextDay(start),
                    calendarId,
                    docId,
                    taskDateColor,
                    color: taskDateColor,
                    h2Id: String(t?.h2Id || ''),
                    sourceStart: s0 || '',
                    sourceCompletion: e0 || '',
                    dateMode: globalThis.__tmIsTaskDateRollup?.(t) ? 'rollup' : 'manual',
                    milestone: isMilestone,
                    sourceTaskId: String(t?.sourceTaskId || '').trim(),
                    recurringSourceTaskId: String(t?.recurringSourceTaskId || '').trim(),
                    recurringCompletedAt: String(t?.recurringCompletedAt || '').trim(),
                    recurringCompletionId: String(t?.recurringCompletionId || '').trim(),
                    // Capture the round from the same row as the visible dates.
                    // The task store may still describe the previous occurrence.
                    occurrenceId: recurring ? (t.repeatState?.occurrenceId || __tmGetTaskOccurrenceId(t)) : '',
                    isRecurringInstance: t?.isRecurringInstance === true,
                    isRecurringInstanceReadOnly: t?.isRecurringInstanceReadOnly === true,
                    allDayBottom,
                    done,
                });
            }
            return out;
        };
        if (Array.isArray(opts.docIds)) {
            // Publication owns this scope; never replace the shared view cache with a subset.
            if (!opts.docIds.length) return markTaskDateQueryResult([], true, 'scoped');
            try { await MetaStore.load?.(); } catch (e) {}
            const result = await API.getTasksByDocuments(opts.docIds, __TM_TASK_INDEX_QUERY_LIMIT, {
                doneOnly: false, forceFresh: true, customFieldIds: [], disableChunkedQuery: true,
            });
            if (result?.limitReached) throw new Error(__tmT("calendar.taskCountExceedsTheReadLimit"));
            if (!Array.isArray(result?.tasks)) throw new Error(__tmT("calendar.failedToReadTaskDates"));
            await globalThis.__tmProjectVisibility?.prepareTaskHeadings(result.tasks);
            return markTaskDateQueryResult(buildTaskDateEventsFromTasks(__tmNormalizeCalendarTaskRows(result.tasks)), true, 'scoped');
        }
        if (!__tmShouldAllowCalendarTaskCacheFullLoad(opts)) {
            try {
                const cache = window.__tmCalendarAllTasksCache;
                const cachedTasks = Array.isArray(cache?.tasks) ? cache.tasks : [];
                const cacheAgeMs = Date.now() - (Number(cache?.ts) || 0);
                if (cachedTasks.length > 0 && (opts.requireCompleteCache !== true || cache?.complete === true)) {
                    const indexed = __tmGetCalendarTaskDateCandidates(cachedTasks, rangeStartTs, rangeEndTs);
                    const events = buildTaskDateEventsFromTasks(indexed.tasks, __tmGetCalendarDocsToGroupMapSync());
                    return markTaskDateQueryResult(events, cache?.complete === true, 'inactive-cache');
                }
                const candidateMeta = __tmGetCalendarTaskCandidatesSync();
                const candidateTasks = Array.isArray(candidateMeta?.tasks) ? candidateMeta.tasks : [];
                if (candidateTasks.length > 0 && opts.requireCompleteCache !== true) {
                    const indexed = __tmGetCalendarTaskDateCandidates(candidateTasks, rangeStartTs, rangeEndTs);
                    const events = buildTaskDateEventsFromTasks(indexed.tasks, candidateMeta?.docsToGroup);
                    return markTaskDateQueryResult(events, false, 'inactive-memory');
                }
            } catch (e) {}
            return markTaskDateQueryResult([], false, 'skip-inactive-view');
        }
        if (!forceFresh && opts.fastFirst !== false) {
            try {
                const cache = window.__tmCalendarAllTasksCache;
                const cachedTasks = Array.isArray(cache?.tasks) ? cache.tasks : [];
                const cacheAgeMs = Date.now() - (Number(cache?.ts) || 0);
                const cacheComplete = cache?.complete === true;
                const fastMaxStaleMs = Number.isFinite(Number(opts.fastMaxStaleMs))
                    ? Math.max(8000, Math.round(Number(opts.fastMaxStaleMs)))
                    : 300000;
                if (cachedTasks.length > 0
                    && (opts.requireCompleteCache !== true || cache?.complete === true)
                    && cacheAgeMs >= 0 && cacheAgeMs <= fastMaxStaleMs) {
                    const docsToGroup = __tmGetCalendarDocsToGroupMapSync();
                    const indexed = __tmGetCalendarTaskDateCandidates(cachedTasks, rangeStartTs, rangeEndTs);
                    const events = buildTaskDateEventsFromTasks(indexed.tasks, docsToGroup);
                    // The partial snapshot is intentionally allowed to paint
                    // first, but it must also trigger the full index warm-up.
                    // Previously a fresh-looking partial cache skipped this
                    // call forever, leaving the dock on its initial subset.
                    if (cacheAgeMs > 8000 || !cacheComplete) {
                        scheduleTaskDateCacheWarm(cacheComplete ? 'taskdate-stale-cache-first' : 'taskdate-incomplete-cache-first');
                    }
                    return markTaskDateQueryResult(events, cacheComplete, cacheComplete ? 'cache' : 'partial-cache');
                }
                const candidateMeta = __tmGetCalendarTaskCandidatesSync();
                const candidateTasks = Array.isArray(candidateMeta?.tasks) ? candidateMeta.tasks : [];
                if (candidateTasks.length > 0 && opts.requireCompleteCache !== true) {
                    const indexed = __tmGetCalendarTaskDateCandidates(candidateTasks, rangeStartTs, rangeEndTs);
                    const events = buildTaskDateEventsFromTasks(indexed.tasks, candidateMeta?.docsToGroup);
                    scheduleTaskDateCacheWarm('taskdate-memory-first');
                    return markTaskDateQueryResult(events, false, 'memory');
                }
            } catch (e) {}
        }

        if (!forceFresh && opts.deferFullLoad === true) {
            // A side dock can paint an empty viewport and let the shared task
            // cache warm in the background. Waiting here turns a cold index
            // read into a visible calendar freeze.
            scheduleTaskDateCacheWarm('taskdate-side-deferred');
            return markTaskDateQueryResult([], false, 'side-deferred');
        }

        const getDocsToGroupMap = async () => {
            const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
            const parts = [];
            for (const g of groups) {
                const gid = String(g?.id || '').trim();
                if (!gid) continue;
                const ds = __tmGetGroupSourceEntries(g).map((d) => {
                    const did = String(d?.id || '').trim();
                    if (!did) return '';
                    return did + (d.kind === 'notebook' ? '#nb' : (d.recursive ? '*' : ''));
                }).filter(Boolean);
                parts.push(`${gid}:${ds.join(',')}`);
            }
            const key = parts.join('|');
            const prev = window.__tmCalendarDocsToGroupCache;
            if (prev && prev.key === key && prev.map instanceof Map) return prev.map;

            const map = new Map();
            for (const g of groups) {
                const gid = String(g?.id || '').trim();
                if (!gid) continue;
                const entries = __tmGetGroupSourceEntries(g);
                for (const entry of entries) {
                    await __tmExpandSourceEntryDocIds(entry, (did0) => {
                        const did = String(did0 || '').trim();
                        if (!did || map.has(did)) return;
                        map.set(did, gid);
                    });
                }
            }

            window.__tmCalendarDocsToGroupCache = { key, map };
            return map;
        };

        let docsToGroup = new Map();
        try {
            docsToGroup = await getDocsToGroupMap();
        } catch (e) {}

        let filtered = [];
        let fullLoadError = '';
        try {
            Object.assign(opts, { forceFresh, maxAgeMs: 8000 });
            // Completeness here is for the requested event window only. Never publish
            // a range as the global task cache used by the sidebar or search.
            if (!forceFresh && mainWindow && !opts.forceRefreshScope && (!opts.requireCompleteCache || opts.listHistoryBefore)) {
                try {
                    const rows = await __tmReadCalendarTaskDateWindow(startKey, endKey, opts.listHistoryBefore);
                    if (rows) {
                        if (request === __tmCalendarTaskDateWindowRequest) {
                            __tmCalendarTaskDateWindow = { tasks: rows, ts: Date.now(), generation: __tmTaskReadGeneration,
                                revision: globalThis.__tmTaskStore?.revision?.(), settings: SettingsStore.data.settingsUpdatedAt };
                        }
                        const indexed = __tmGetCalendarTaskDateCandidates(rows, rangeStartTs, rangeEndTs);
                        return markTaskDateQueryResult(buildTaskDateEventsFromTasks(indexed.tasks, docsToGroup), true, 'index-window');
                    }
                } catch (e) {
                    opts.forceFresh = true;
                    opts.forceRefreshScope = true;
                }
            }
            filtered = await __tmLoadAllTasksForCalendarCache(opts);
            if (request && request === __tmCalendarTaskDateWindowRequest) __tmCalendarTaskDateWindow = null;
        } catch (e) {
            fullLoadError = String(e?.message || e || '').trim();
            if (opts.throwOnError === true) {
                throw e;
            }
            filtered = [];
        }
        const indexed = __tmGetCalendarTaskDateCandidates(filtered, rangeStartTs, rangeEndTs);
        const out = buildTaskDateEventsFromTasks(indexed.tasks, docsToGroup);
        return markTaskDateQueryResult(
            out,
            !fullLoadError && window.__tmCalendarAllTasksCache?.complete === true,
            fullLoadError ? 'full-error' : 'full',
        );
    };

    window.tmRenderCalendarTaskTableHtml = function() {
        const originalOrder = SettingsStore.data.columnOrder;
        const originalWidths = SettingsStore.data.columnWidths;
        const originalTableAvailableWidth = state.tableAvailableWidth;
        const originalFilteredTasks = state.filteredTasks;
        let patchedFilteredTasks = false;
        try {
            // Ensure calendarColumnWidths is initialized with defaults if missing or empty
            if (!SettingsStore.data.calendarColumnWidths || Object.keys(SettingsStore.data.calendarColumnWidths).length === 0) {
                SettingsStore.data.calendarColumnWidths = { content: 140, tomatoSummary: 112 };
            }
            if (!globalThis.__tmDateFilter?.active() && !(Array.isArray(state.filteredTasks) && state.filteredTasks.length > 0)) {
                const fallbackTasks = __tmGetCalendarTaskCandidatesSync().tasks;
                if (Array.isArray(fallbackTasks) && fallbackTasks.length > 0) {
                    state.filteredTasks = fallbackTasks;
                    patchedFilteredTasks = true;
                } else {
                    try { window.tmWarmCalendarTaskCacheIfStale?.({ refresh: true }); } catch (e) {}
                }
            }

            SettingsStore.data.columnOrder = ['content', 'tomatoSummary'];
            SettingsStore.data.columnWidths = SettingsStore.data.calendarColumnWidths;

            const colOrder = SettingsStore.data.columnOrder;
            const widths = SettingsStore.data.columnWidths || {};
            const tableFillColumns = SettingsStore.data.kanbanFillColumns === true;
            const tableAvailableWidth = tableFillColumns ? (() => {
                const values = [];
                try {
                    const el = state.modal?.querySelector?.('.tm-body.tm-body--calendar');
                    if (el) values.push(Number(el.clientWidth) || 0);
                } catch (e) {}
                try {
                    const root = __tmGetMountRoot?.();
                    if (root instanceof Element && root !== document.body && root !== document.documentElement) {
                        values.push(Number(root.clientWidth) || 0);
                    }
                } catch (e) {}
                try {
                    const vw = Number(window.innerWidth || document.documentElement?.clientWidth || 0);
                    if (vw > 0) values.push(Math.max(0, vw - 48));
                } catch (e) {}
                return values.find((n) => Number.isFinite(n) && n > 0) || 0;
            })() : 0;
            state.tableAvailableWidth = tableAvailableWidth;
            const tableLayout = __tmGetTableWidthLayout(colOrder, widths, tableAvailableWidth);
            const headers = {
                content: `<th data-col="content" style="${tableLayout.cellStyle('content', 'white-space: nowrap; overflow: hidden;')}">${__tmT("task.taskContent")}<span class="tm-col-resize" onmousedown="startColResize(event, 'content')"></span></th>`,
                tomatoSummary: `<th data-col="tomatoSummary" style="${tableLayout.cellStyle('tomatoSummary', 'text-align: center; white-space: nowrap; overflow: hidden;')}">${__tmT("calendar.focus")}<span class="tm-col-resize" onmousedown="startColResize(event, 'tomatoSummary')"></span></th>`,
            };
            const thead = colOrder.map((col) => headers[col] || __tmBuildTableHeaderCellHtml(col, tableLayout)).join('');
            return `
                <div class="tm-calendar-task-list" style="height:100%; display:flex; flex-direction:column;">
                    <table class="tm-table" id="tmTaskTable" data-tm-table="calendar" style="${tableLayout.tableStyle}">
                        <thead><tr>${thead}</tr></thead>
                        <tbody>${renderTaskList(null, { titleSurface: 'calendar' })}</tbody>
                    </table>
                </div>
            `;
        } catch (e) {
            try { console.error('[tmRenderCalendarTaskTableHtml] render failed', e); } catch (e2) {}
            try { return __tmBuildCalendarTaskTableFallbackHtml(); } catch (e2) {}
            return '';
        } finally {
            if (patchedFilteredTasks) state.filteredTasks = originalFilteredTasks;
            state.tableAvailableWidth = originalTableAvailableWidth;
            SettingsStore.data.columnOrder = originalOrder;
            SettingsStore.data.columnWidths = originalWidths;
        }
    };

    window.tmCalendarApplyCollapseDom = function() {
        try { __tmApplyVisibilityFromState(state.modal); } catch (e) {}
    };

    window.tmCalendarGetTaskDragMeta = function(id) {
        const tid = String(id || '').trim();
        if (!tid) return null;
        const t = __tmGetCalendarFlatTaskByIdSync(tid);
        if (!t) return null;

        const buildDocsToGroupKey = () => {
            const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
            const parts = [];
            for (const g of groups) {
                const gid = String(g?.id || '').trim();
                if (!gid) continue;
                const ds = __tmGetGroupSourceEntries(g).map((d) => {
                    const did = String(d?.id || '').trim();
                    if (!did) return '';
                    return did + (d.kind === 'notebook' ? '#nb' : (d.recursive ? '*' : ''));
                }).filter(Boolean);
                parts.push(`${gid}:${ds.join(',')}`);
            }
            return parts.join('|');
        };

        const key = buildDocsToGroupKey();
        let docsToGroup = null;
        const cached = window.__tmCalendarDocsToGroupCache;
        if (cached && cached.key === key && cached.map instanceof Map) {
            docsToGroup = cached.map;
        } else {
            docsToGroup = new Map();
            try {
                const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
                groups.forEach((g) => {
                    const gid = String(g?.id || '').trim();
                    const docs = __tmNormalizeGroupDocEntries(g);
                    if (!gid) return;
                    docs.forEach((d) => {
                        const did = String((typeof d === 'object' ? d?.id : d) || '').trim();
                        if (!did) return;
                        if (!docsToGroup.has(did)) docsToGroup.set(did, gid);
                    });
                });
            } catch (e) {}
            try { Promise.resolve().then(() => window.tmCalendarWarmDocsToGroupCache?.()).catch(() => null); } catch (e) {}
        }
        const docId = String(t.root_id || t.docId || '').trim();
        let gid = docId ? String(docsToGroup.get(docId) || '').trim() : '';
        if (!gid && docId) {
            try {
                const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
                for (const g of groups) {
                    const gId = String(g?.id || '').trim();
                    if (!gId) continue;
                    const docs = __tmNormalizeGroupDocEntries(g);
                    const hit = docs.some((d) => String((typeof d === 'object' ? d?.id : d) || '').trim() === docId);
                    if (hit) {
                        gid = gId;
                        break;
                    }
                }
            } catch (e) {}
        }
        const calendarId = gid ? `group:${gid}` : 'default';

        const mins = __tmParseDurationMinutes(t?.duration);
        const durationSource = String(t?.durationSource || t?.duration_source || '').trim().toLowerCase();
        const durationExplicit = durationSource !== 'schedule' && Number.isFinite(Number(mins)) && Number(mins) > 0;
        const durationMin = durationExplicit ? Math.round(Number(mins)) : 60;
        const title = __tmResolveCalendarTaskDisplayTitle(t, __tmT("calendar.untitled"));
        return {
            title,
            durationMin,
            durationExplicit,
            documentID: docId,
            calendarId,
            priority: String(t.priority || '').trim(),
            startDate: String(t.startDate || '').trim(),
            completionTime: String(t.completionTime || '').trim(),
            allDayBottom: t.allDayBottom === true || t.allDayBottom === '1' || String(t.custom_all_day_bottom || '').trim() === '1',
        };
    };

    function __tmCalendarFloatingDragDetach() {
        const cleanup = state.__tmCalendarFloatingDragCleanup;
        if (typeof cleanup !== 'function') return;
        try { cleanup(); } catch (e) {}
        state.__tmCalendarFloatingDragCleanup = null;
    }

    function __tmShouldSuppressCalendarFloatingMiniPanel() {
        const viewMode = String(state.viewMode || '').trim();
        if (viewMode === 'whiteboard') return true;
        if (viewMode !== 'calendar') return false;
        return __tmIsRuntimeMobileClient() || __tmHostUsesMobileUI();
    }

    function __tmIsWhiteboardFloatingMiniSource(el) {
        const node = el instanceof Element ? el : null;
        if (!node) return false;
        return !!node.closest?.([
            '.tm-whiteboard-pool-item',
            '.tm-whiteboard-pool-h2',
            '.tm-whiteboard-node',
            '.tm-whiteboard-stream-task-head',
            '.tm-whiteboard-stream-task-node',
            '.tm-whiteboard-doc-body',
            '.tm-whiteboard-sidebar',
            '.tm-whiteboard-layout',
            '.tm-body--whiteboard',
        ].join(','));
    }

    function __tmCalendarFloatingDragStart(taskId, meta, ev, opts = {}) {
        if (__tmShouldSuppressCalendarFloatingMiniPanel()) return false;
        const sourceEl = ev?.target instanceof Element
            ? ev.target
            : (ev?.currentTarget instanceof Element ? ev.currentTarget : null);
        const currentEl = ev?.currentTarget instanceof Element ? ev.currentTarget : null;
        if (__tmIsWhiteboardFloatingMiniSource(sourceEl) || __tmIsWhiteboardFloatingMiniSource(currentEl)) return false;
        if (state.whiteboardPoolDragStart || state.whiteboardNodeDrag) return false;
        const id = String(taskId || '').trim();
        if (!id) return false;
        const calendar = globalThis.__tmCalendar;
        if (!calendar || typeof calendar.showFloatingMiniCalendar !== 'function') return false;
        const options = (opts && typeof opts === 'object') ? opts : {};
        const nextMeta = (meta && typeof meta === 'object') ? meta : (
            (typeof window.tmCalendarGetTaskDragMeta === 'function')
                ? window.tmCalendarGetTaskDragMeta(id)
                : null
        );
        let shown = false;
        try {
            shown = !!calendar.showFloatingMiniCalendar({
                taskId: id,
                meta: nextMeta,
                dragPayload: nextMeta,
                clientX: Number(ev?.clientX),
                clientY: Number(ev?.clientY),
                mode: options.mode,
                containerRect: options.containerRect,
            });
        } catch (e) {}
        if (!shown) return false;
        if (options.html5 === false) return true;
        __tmCalendarFloatingDragDetach();
        const onDocDragOver = (e2) => {
            try {
                calendar.updateFloatingMiniCalendarDrag?.({
                    clientX: Number(e2?.clientX),
                    clientY: Number(e2?.clientY),
                    target: e2?.target,
                });
            } catch (e3) {}
        };
        const onDocDragEnd = () => {
            __tmCalendarFloatingDragEnd();
        };
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'dragover', onDocDragOver, true); } catch (e) {}
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'dragend', onDocDragEnd, true); } catch (e) {}
        state.__tmCalendarFloatingDragCleanup = () => {
            try { globalThis.__tmRuntimeEvents?.off?.(document, 'dragover', onDocDragOver, true); } catch (e2) {}
            try { globalThis.__tmRuntimeEvents?.off?.(document, 'dragend', onDocDragEnd, true); } catch (e2) {}
        };
        return true;
    }

    function __tmCalendarFloatingDragMove(ev, opts = {}) {
        if (__tmShouldSuppressCalendarFloatingMiniPanel()) return null;
        const calendar = globalThis.__tmCalendar;
        if (!calendar || typeof calendar.updateFloatingMiniCalendarDrag !== 'function') return null;
        const options = (opts && typeof opts === 'object') ? opts : {};
        try {
            return calendar.updateFloatingMiniCalendarDrag({
                clientX: Number(ev?.clientX),
                clientY: Number(ev?.clientY),
                target: ev?.target,
                mode: options.mode,
            });
        } catch (e) {
            return null;
        }
    }

    function __tmCalendarFloatingDragEnd() {
        __tmCalendarFloatingDragDetach();
        try { globalThis.__tmCalendar?.hideFloatingMiniCalendar?.(); } catch (e) {}
    }

    window.tmCalendarGetDraggingTaskId = function() {
        return String(state.draggingTaskId || '').trim();
    };

    // A background publication can run before any task view opens, or while
    // the active view excludes completed tasks. Read only the linked IDs.
    window.tmReadCalendarScheduleTasks = async function(ids) {
        const rows = await API.getTasksByIds(ids);
        return new Map(__tmNormalizeCalendarTaskRows(rows).map(task => [task.id, task]));
    };

    window.tmIsTaskDone = function(id, options = {}) {
        const tid = String(id || '').trim();
        if (!tid) return false;
        let task = options?.taskSnapshot || __tmGetCalendarFlatTaskByIdSync(tid);
        if (!task) {
            try {
                task = typeof globalThis.__tmCalendarGetCachedTask === 'function'
                    ? globalThis.__tmCalendarGetCachedTask(tid)
                    : window.__tmCalendarAllTasksCache?.tasks?.find((item) => String(item?.id || '').trim() === tid);
            } catch (e) {}
        }
        if (task) {
            if (options?.occurrenceId && !__tmIsSameTaskOccurrenceRound(options.occurrenceId,
                task.repeatState?.occurrenceId || __tmGetTaskOccurrenceId(task))) return options.unknownValue;
            return options?.scheduledDate
                ? __tmIsTaskCheckinChecked(task, options.scheduledDate)
                : __tmIsCalendarTaskDoneSync(task);
        }
        return Object.prototype.hasOwnProperty.call(options || {}, 'unknownValue') ? options.unknownValue : false;
    };

    window.tmUpdateTaskDates = async function(taskId, patch = {}, options = {}) {
        const requestedId = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const opts = (options && typeof options === 'object') ? options : {};
        if (!requestedId) {
            throw new Error(__tmT("plugin.missingTaskId"));
        }
        const hasStartDate = Object.prototype.hasOwnProperty.call(nextPatch, 'startDate');
        const hasCompletionTime = Object.prototype.hasOwnProperty.call(nextPatch, 'completionTime');
        const hasTaskDateColor = Object.prototype.hasOwnProperty.call(nextPatch, 'taskDateColor')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'color');
        if (!hasStartDate && !hasCompletionTime && !hasTaskDateColor) {
            throw new Error(__tmT("calendar.missingDateField"));
        }
        let resolvedId = requestedId;
        let task = __tmGetCalendarFlatTaskByIdSync(requestedId);
        if (opts.requireTaskIdentity === true) {
            let strictResolvedId = '';
            try { strictResolvedId = String(await __tmResolveTaskIdFromAnyBlockId(requestedId, { preferLocal: false }) || '').trim(); } catch (e) {}
            if (!strictResolvedId) {
                if (opts.ignoreMissingTask === true) {
                    return { id: '', requestedId, skipped: true, reason: 'not-task' };
                }
                throw new Error(__tmT("kernel.noTaskFound"));
            }
            resolvedId = strictResolvedId;
            task = __tmGetCalendarFlatTaskByIdSync(resolvedId);
        }
        if (!task) {
            try {
                const nextResolved = await __tmResolveTaskIdFromAnyBlockId(requestedId);
                if (nextResolved) resolvedId = String(nextResolved || '').trim() || requestedId;
            } catch (e) {}
        }
        if (!task && resolvedId && resolvedId !== requestedId) {
            task = __tmGetCalendarFlatTaskByIdSync(resolvedId);
        }
        if (!task) {
            try { task = await __tmEnsureTaskInStateById(resolvedId || requestedId); } catch (e) { task = null; }
        }
        if (!task && resolvedId && resolvedId !== requestedId) {
            try { task = await __tmBuildTaskLikeFromBlockId(resolvedId); } catch (e) { task = null; }
        }
        if (!task) {
            try { task = await __tmBuildTaskLikeFromBlockId(requestedId); } catch (e) { task = null; }
        }
        const persistId = String(task?.id || resolvedId || requestedId).trim();
        if (!persistId) {
            throw new Error(__tmT("kernel.noTaskFound"));
        }
        // An earlier click may still be resolving its attribute host, before the
        // optimistic store sees its adjusted range or recurrence rule.
        if (task && (hasStartDate || hasCompletionTime) && typeof __tmGetPendingDateWrites === 'function') {
            for (const { datePatch } of __tmGetPendingDateWrites(persistId)) task = { ...task, ...datePatch };
        }
        if ((hasStartDate || hasCompletionTime) && globalThis.__tmIsTaskDateRollup?.(task)) {
            if (String(opts.source || '').trim() === 'calendar-schedule-dates-follow') {
                return { id: persistId, requestedId, skipped: true, reason: 'date-rollup' };
            }
            throw new Error(__tmT("kernel.datesAreRolledUpFromSubtasksSwitchToManual2"));
        }
        if ((hasStartDate || hasCompletionTime) && typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) {
            throw new Error(__tmT("task.theCheckInDateIsDeterminedByTheRecurrence"));
        }

        const normalizeDate = (value) => {
            const raw = String(value || '').trim();
            if (!raw) return '';
            try { return __tmNormalizeDateOnly(raw); } catch (e) { return raw; }
        };

        const prevStart = String(task?.startDate || '').trim();
        const prevEnd = String(task?.completionTime || '').trim();
        const taskDateColorAttrValue = typeof __tmReadTaskMetaAttrValue === 'function'
            ? __tmReadTaskMetaAttrValue(task, 'taskDateColor')
            : '';
        const prevColor = String(task?.taskDateColor || task?.task_date_color || task?.custom_task_date_color || taskDateColorAttrValue || task?.['custom-task-date-color'] || '').trim();
        let nextStart = hasStartDate ? normalizeDate(nextPatch.startDate) : prevStart;
        let nextEnd = hasCompletionTime ? normalizeDate(nextPatch.completionTime) : prevEnd;
        const nextColor = hasTaskDateColor
            ? String((Object.prototype.hasOwnProperty.call(nextPatch, 'taskDateColor') ? nextPatch.taskDateColor : nextPatch.color) ?? '').trim()
            : prevColor;

        if (nextStart && nextEnd && nextStart > nextEnd) {
            if (hasStartDate && hasCompletionTime) nextEnd = nextStart;
            else if (hasStartDate) nextEnd = nextStart;
            else nextStart = nextEnd;
        }

        const shouldPersistStartDate = hasStartDate || nextStart !== prevStart;
        const shouldPersistCompletionTime = hasCompletionTime || nextEnd !== prevEnd;
        const attrPatch = {};
        if (shouldPersistStartDate) attrPatch.startDate = nextStart;
        if (shouldPersistCompletionTime) attrPatch.completionTime = nextEnd;
        if (hasTaskDateColor) attrPatch.taskDateColor = nextColor;
        const repeatRule = __tmNormalizeTaskRepeatRule(task?.repeatRule || task?.repeat_rule || '', {
            startDate: nextStart || prevStart,
            completionTime: nextEnd || prevEnd,
        });
        if (hasCompletionTime && !nextEnd && repeatRule.enabled && repeatRule.trigger !== 'checkin') {
            throw new Error(__tmT("task.recurringDueDateRequired"));
        }
        if ((shouldPersistStartDate || shouldPersistCompletionTime) && repeatRule.enabled) {
            const state = __tmNormalizeTaskRepeatState(task?.repeatState || task?.repeat_state);
            const planOverride = state.planOverride || { startDate: prevStart, completionTime: prevEnd };
            // A manual due date anchors the series, even after a completion or a previous one-off edit.
            const alignToDue = !opts.repeatScope && hasCompletionTime && !!nextEnd && repeatRule.trigger === 'due';
            attrPatch.repeatState = __tmNormalizeTaskRepeatState({
                ...state,
                occurrenceId: __tmGetTaskOccurrenceId(task),
                planOverride,
                lastInstanceStart: nextStart,
                lastInstanceDue: nextEnd,
            });
            if (repeatRule.type === 'fsrs' && attrPatch.repeatState.fsrsCard && nextEnd) {
                attrPatch.repeatState.fsrsCard.due = __tmBuildLocalNoonDateFromKey(nextEnd).toISOString();
            }
            if (alignToDue || opts.repeatScope === 'future' || opts.repeatScope === 'all') {
                const plan = __tmPlanFutureRepeatDates(task, nextEnd || nextStart, { alignToDue });
                if (!plan) throw new Error(__tmT("calendar.editTheMultiDateRuleInRepeatSettingsOr"));
                if (opts.repeatDateBaseline && plan.baseline !== opts.repeatDateBaseline) {
                    throw new Error(__tmT("kernel.theTaskHasChangedRefreshAndTryAgain"));
                }
                attrPatch.repeatRule = plan.after;
                delete attrPatch.repeatState.planOverride;
            }
        }
        const refreshReason = String(opts.source || 'calendar-dates').trim() || 'calendar-dates';
        const taskDocId = String(task?.root_id || task?.docId || '').trim();
        let attrTargetId = String(opts.attrTargetId || '').trim();
        if (!attrTargetId) {
            try {
                if (typeof __tmGetTaskAttrHostId === 'function') {
                    attrTargetId = String(__tmGetTaskAttrHostId(task) || '').trim();
                }
            } catch (e) {
                attrTargetId = '';
            }
        }
        if (!attrTargetId) attrTargetId = persistId;
        const skipSnapshotPersist = opts.skipSnapshotPersist === true;
        const skipTaskIndexPersist = opts.skipTaskIndexPersist === true;
        const persistSkipFlush = opts.skipFlush === true;
        const inversePatch = {};
        if (shouldPersistStartDate) inversePatch.startDate = prevStart;
        if (shouldPersistCompletionTime) inversePatch.completionTime = prevEnd;
        if (hasTaskDateColor) inversePatch.taskDateColor = prevColor;
        if (attrPatch.repeatRule) inversePatch.repeatRule = task.repeatRule;
        if (Object.prototype.hasOwnProperty.call(attrPatch, 'repeatState')) {
            inversePatch.repeatState = __tmNormalizeTaskRepeatState(task?.repeatState || task?.repeat_state || '');
        }
        const persistWait = opts.wait === true;
        const recordBackgroundUndo = opts.background === true && opts.recordUndo !== false;
        let persistPromise;
        try {
            persistPromise = __tmApplyTaskMetaPatchWithUndo(persistId, attrPatch, {
                source: refreshReason,
                orderDateWrites: shouldPersistStartDate || shouldPersistCompletionTime,
                label: __tmBuildUndoLabelFromMetaPatch(attrPatch, __tmT("calendar.date")),
                skipNoopCheck: opts.skipNoopCheck === true || opts.background === true,
                hard: opts.hard === true,
                broadcast: opts.broadcast !== false,
                queued: true,
                background: opts.background === true,
                wait: persistWait,
                skipFlush: persistSkipFlush,
                docId: taskDocId,
                skipSnapshotPersist,
                skipTaskIndexPersist,
                skipInteractionGate: opts.background === true || opts.skipInteractionGate === true,
                attrTargetId,
                mirrorTaskAttrs: opts.mirrorTaskAttrs === true,
                syncMirrorTaskAttrs: opts.syncMirrorTaskAttrs === true,
                deferProjection: opts.deferProjection === true,
                deferSnapshot: opts.deferSnapshot,
                persistSnapshot: opts.persistSnapshot,
                recordUndo: recordBackgroundUndo ? false : opts.recordUndo !== false,
                renderOptimistic: true,
                showErrorHint: opts.showErrorHint !== false,
                skipDetailPatch: opts.skipDetailPatch === true,
                allowMountedInactive: opts.allowMountedInactive === true,
            });
        } catch (error) {
            throw error;
        }
        if (recordBackgroundUndo) {
            try {
                if (!__tmUndoState?.applying && typeof __tmPushUndoRecord === 'function') {
                    __tmPushUndoRecord({
                        type: 'taskPatch',
                        taskId: persistId,
                        requestedTaskId: requestedId,
                        attrTargetId,
                        patch: attrPatch,
                        inversePatch,
                        label: __tmBuildUndoLabelFromMetaPatch(attrPatch, __tmT("calendar.date")),
                        source: refreshReason,
                    });
                }
            } catch (e) {}
        }
        const resultPatch = {
            id: persistId,
            startDate: nextStart,
            completionTime: nextEnd,
            taskDateColor: nextColor,
            color: nextColor,
            ...(attrPatch.repeatState ? { repeatState: attrPatch.repeatState } : {}),
            ...(attrPatch.repeatRule ? { repeatRule: attrPatch.repeatRule } : {}),
        };
        // The picker can display the exact plan being saved even when it waits for confirmation.
        try { opts.onDatePlan?.(resultPatch); } catch (e) {}
        const finishAfterPersist = async () => {
            try {
                await persistPromise;
            } catch (error) {
                throw error;
            }
            try {
                const recordReschedule = globalThis.__tmRecordTaskProcrastinationDateReschedule;
                if (hasCompletionTime && typeof recordReschedule === 'function') {
                    const recorded = recordReschedule(task, { completionTime: nextEnd }, { completionTime: prevEnd }, {
                        taskId: persistId,
                        docId: String(task?.root_id || task?.docId || '').trim(),
                        source: refreshReason,
                    });
                    if (recorded && state.homepageOpen) {
                        try { __tmScheduleHomepageRefresh('procrastination-task-reschedule'); } catch (e2) {}
                    }
                }
            } catch (e) {}
            return resultPatch;
        };
        if (opts.background === true && !persistWait) {
            finishAfterPersist().then(() => {
                return null;
            }).catch((error) => {
                try { opts.onError?.(error); } catch (e) {}
                return null;
            });
            return resultPatch;
        }
        await finishAfterPersist();
        return resultPatch;
    };

    const __tmUpdateTaskDatesCore = window.tmUpdateTaskDates;
    window.tmUpdateTaskDates = function(taskId, patch = {}, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.timelineMutation !== true) {
            return __tmUpdateTaskDatesCore(taskId, patch, opts);
        }
        return __tmEnqueueTimelineMutation(
            () => __tmUpdateTaskDatesCore(taskId, patch, { ...opts, timelineMutation: false }),
            { label: String(opts.source || 'timeline-date').trim() || 'timeline-date' }
        );
    };
