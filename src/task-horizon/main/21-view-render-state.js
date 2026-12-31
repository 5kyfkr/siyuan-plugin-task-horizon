    const __TM_VIEW_RENDER_WINDOW_POLICY = Object.freeze({
        list: Object.freeze({ desktopInitial: 36, mobileInitial: 24, desktopGrow: 24, mobileGrow: 20 }),
        checklist: Object.freeze({ desktopInitial: 48, mobileInitial: 24, desktopGrow: 24, mobileGrow: 20 }),
        timeline: Object.freeze({ desktopInitial: 40, mobileInitial: 24, desktopGrow: 24, mobileGrow: 20 }),
    });
    const __TM_KANBAN_PROGRESSIVE_BATCH_SIZE = 10;
    const __TM_VIEW_WINDOW_ADAPTERS = new Map();

    function __tmGetViewScrollGate(modeInput = '') {
        const mode = String(modeInput || state?.viewMode || '').trim();
        if (!mode) return null;
        const current = state.__tmViewScrollGate;
        if (current && current.mode === mode) return current;
        const gate = {
            mode,
            host: null,
            scrolling: false,
            lastTop: 0,
            lastLeft: 0,
            direction: 0,
            // Monotonically changes for every user scroll event. Async view
            // refreshes use this to reject a scroll restore captured before
            // the user moved to a different document.
            userScrollEpoch: 0,
            lastUserScrollTs: 0,
            endTimer: 0,
            pendingCommit: null,
            pendingCommitReason: '',
            pendingCommitPriority: 0,
            pendingCommitDedupeKey: '',
            dragRetryTimer: 0,
        };
        state.__tmViewScrollGate = gate;
        return gate;
    }

    function __tmIsViewDragActive() {
        try {
            if (String(state?.draggingTaskId || '').trim()) return true;
            if (Array.isArray(state?.draggingTaskIds) && state.draggingTaskIds.length) return true;
            if (String(state?.__tmKanbanDragId || '').trim()) return true;
            if (String(state?.__tmExternalKanbanDragId || '').trim()) return true;
        } catch (e) {}
        return false;
    }

    function __tmIsViewDomCommitBlocked(modeInput = '') {
        const gate = __tmGetViewScrollGate(modeInput);
        return !!(gate?.scrolling || __tmIsViewDragActive());
    }

    function __tmFlushViewDomCommit(modeInput = '') {
        const gate = __tmGetViewScrollGate(modeInput);
        if (!gate) return false;
        if (gate.scrolling || __tmIsViewDragActive()) {
            if (__tmIsViewDragActive() && gate.pendingCommit && !gate.dragRetryTimer) {
                gate.dragRetryTimer = setTimeout(() => {
                    gate.dragRetryTimer = 0;
                    if (gate.pendingCommit) __tmFlushViewDomCommit(modeInput);
                }, 160);
            }
            return false;
        }
        const pending = gate.pendingCommit;
        gate.pendingCommit = null;
        gate.pendingCommitReason = '';
        gate.pendingCommitPriority = 0;
        gate.pendingCommitDedupeKey = '';
        if (typeof pending !== 'function') return false;
        let result = false;
        try {
            result = pending() !== false;
        } catch (e) {}
        return result;
    }

    function __tmQueueViewDomCommit(modeInput = '', callback, options = {}) {
        const mode = String(modeInput || state?.viewMode || '').trim();
        if (typeof callback !== 'function') return false;
        const gate = __tmGetViewScrollGate(mode);
        if (!gate) return false;
        const allowDuringScroll = options?.allowDuringScroll === true
            && options?.appendOnly === true
            && options?.preparedOnly === true;
        if ((gate.scrolling && !allowDuringScroll) || __tmIsViewDragActive()) {
            const priority = Math.max(0, Number(options?.priority) || 0);
            const reason = String(options?.reason || '').trim();
            const dedupeKey = String(options?.dedupeKey || '').trim();
            if (dedupeKey && gate.pendingCommit && gate.pendingCommitDedupeKey === dedupeKey) {
                return true;
            }
            const shouldReplace = !gate.pendingCommit || priority >= gate.pendingCommitPriority;
            if (shouldReplace) {
                gate.pendingCommit = callback;
                gate.pendingCommitReason = reason;
                gate.pendingCommitPriority = priority;
                gate.pendingCommitDedupeKey = dedupeKey;
            }
            if (__tmIsViewDragActive() && !gate.dragRetryTimer) {
                gate.dragRetryTimer = setTimeout(() => {
                    gate.dragRetryTimer = 0;
                    if (__tmIsViewDragActive()) {
                        __tmQueueViewDomCommit(mode, gate.pendingCommit, {
                            reason: gate.pendingCommitReason,
                            priority: gate.pendingCommitPriority,
                            dedupeKey: gate.pendingCommitDedupeKey,
                        });
                    } else {
                        __tmFlushViewDomCommit(mode);
                    }
                }, 160);
            }
            return true;
        }
        let result = false;
        try {
            result = callback() !== false;
        } catch (e) {}
        return result;
    }

    function __tmTrackViewScroll(hostInput, modeInput = '') {
        const mode = String(modeInput || state?.viewMode || '').trim();
        const host = hostInput instanceof HTMLElement ? hostInput : null;
        const gate = __tmGetViewScrollGate(mode);
        if (!gate || !host) return false;
        const nextTop = Math.max(0, Number(host.scrollTop) || 0);
        const nextLeft = Math.max(0, Number(host.scrollLeft) || 0);
        gate.host = host;
        gate.direction = nextTop === gate.lastTop ? 0 : (nextTop > gate.lastTop ? 1 : -1);
        gate.lastTop = nextTop;
        gate.lastLeft = nextLeft;
        gate.userScrollEpoch = Math.max(0, Number(gate.userScrollEpoch) || 0) + 1;
        gate.lastUserScrollTs = Date.now();
        try {
            host.__tmViewScrollEpoch = gate.userScrollEpoch;
            host.__tmLastUserScrollTs = gate.lastUserScrollTs;
        } catch (e) {}
        if (gate.direction < 0 && String(gate.pendingCommitDedupeKey || '').startsWith('auto-load:')) {
            gate.pendingCommit = null;
            gate.pendingCommitReason = '';
            gate.pendingCommitPriority = 0;
            gate.pendingCommitDedupeKey = '';
        }
        gate.scrolling = true;
        try {
            if (gate.endTimer) clearTimeout(gate.endTimer);
            gate.endTimer = setTimeout(() => {
                gate.endTimer = 0;
                gate.scrolling = false;
                __tmFlushViewDomCommit(mode);
            }, 140);
        } catch (e) {
            gate.scrolling = false;
            __tmFlushViewDomCommit(mode);
        }
        return true;
    }

    function __tmRegisterViewWindowAdapter(modeInput, adapterInput = {}) {
        const mode = String(modeInput || '').trim();
        if (!mode) return false;
        const adapter = adapterInput && typeof adapterInput === 'object' ? adapterInput : {};
        __TM_VIEW_WINDOW_ADAPTERS.set(mode, {
            name: String(adapter.name || mode).trim() || mode,
            axis: String(adapter.axis || 'vertical').trim() || 'vertical',
            getScrollHost: typeof adapter.getScrollHost === 'function' ? adapter.getScrollHost : null,
        });
        return true;
    }

    function __tmGetViewWindowAdapter(modeInput = '') {
        const mode = String(modeInput || state?.viewMode || '').trim();
        return __TM_VIEW_WINDOW_ADAPTERS.get(mode) || {
            name: mode || 'unknown',
            axis: 'vertical',
            getScrollHost: null,
        };
    }

    function __tmGetViewWindowRevisionToken() {
        return {
            taskStoreRevision: Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0,
            projectionGeneration: Number(globalThis.__tmProjectionService?.getAppliedGeneration?.() || 0) || 0,
        };
    }

    function __tmCancelViewWindowJob(jobInput = null) {
        const job = jobInput || state?.__tmProgressiveViewRender;
        if (!job || typeof job !== 'object') return false;
        job.status = 'cancelled';
        const gate = state?.__tmViewScrollGate;
        if (gate && gate.mode === String(job.mode || '').trim()) {
            try { if (gate.endTimer) clearTimeout(gate.endTimer); } catch (e) {}
            try { if (gate.dragRetryTimer) clearTimeout(gate.dragRetryTimer); } catch (e) {}
            gate.endTimer = 0;
            gate.dragRetryTimer = 0;
            gate.host = null;
            gate.scrolling = false;
            gate.pendingCommit = null;
            gate.pendingCommitReason = '';
            gate.pendingCommitPriority = 0;
            gate.pendingCommitDedupeKey = '';
        }
        job.prepareInFlight = false;
        job.preparedBatch = null;
        if (job.checklistEntryWarmup) {
            const warmup = job.checklistEntryWarmup;
            warmup.done = true;
            try { if (warmup.timer) clearTimeout(warmup.timer); } catch (e) {}
            try { if (warmup.idleId) window.cancelIdleCallback?.(warmup.idleId); } catch (e) {}
            warmup.timer = 0;
            warmup.idleId = 0;
        }
        try { job.unsubscribeTaskStore?.(); } catch (e) {}
        job.unsubscribeTaskStore = null;
        try { __tmUnbindKanbanProgressiveViewport(job); } catch (e) {}
        // A queued callback may still hold this cancelled job until the next
        // frame. Release its task source and DOM-capturing loaders immediately.
        job.tasksRef = null;
        job.columns = [];
        job.initialColumnLimits = null;
        job.checklistEntryWarmup = null;
        if (state?.__tmProgressiveViewRender === job) state.__tmProgressiveViewRender = null;
        return true;
    }

    function __tmCreateViewWindowJob(modeInput = '', options = {}) {
        const mode = String(modeInput || state?.viewMode || '').trim();
        if (!mode) return null;
        const tasks = Array.isArray(state?.filteredTasks) ? state.filteredTasks : [];
        const adapter = __tmGetViewWindowAdapter(mode);
        const policy = __tmGetViewRenderWindowPolicy(mode);
        const revision = __tmGetViewWindowRevisionToken();
        const current = state?.__tmProgressiveViewRender;
        if (options?.reset !== true
            && current
            && current.status === 'active'
            && current.mode === mode
            && current.tasksRef === tasks
            && current.contextKey === __tmGetViewRenderWindowContextKey(mode)
            && current.taskStoreRevision === revision.taskStoreRevision
            && current.projectionGeneration === revision.projectionGeneration) {
            return current;
        }
        __tmCancelViewWindowJob(current);
        const sequence = Math.max(0, Math.round(Number(state?.__tmViewWindowSequence) || 0)) + 1;
        const job = {
            kind: 'view-window',
            sequence,
            mode,
            adapter: adapter.name,
            axis: adapter.axis,
            tasksRef: tasks,
            contextKey: __tmGetViewRenderWindowContextKey(mode),
            taskStoreRevision: revision.taskStoreRevision,
            projectionGeneration: revision.projectionGeneration,
            initialBatchSize: policy.initial,
            batchSize: policy.grow,
            cursor: Math.max(0, Math.round(Number(options?.cursor) || 0)),
            prepareInFlight: false,
            preparedBatch: null,
            status: 'active',
        };
        state.__tmViewWindowSequence = sequence;
        state.__tmProgressiveViewRender = job;
        return job;
    }

    function __tmIsViewWindowJobCurrent(jobInput, options = {}) {
        const job = jobInput;
        const mode = String(options?.mode || state?.viewMode || '').trim();
        if (!job
            || state?.__tmProgressiveViewRender !== job
            || job.status !== 'active'
            || String(job.mode || '').trim() !== mode
            || !Array.isArray(state?.filteredTasks)
            || state.filteredTasks !== job.tasksRef
            || job.contextKey !== __tmGetViewRenderWindowContextKey(mode)) return false;
        if (options?.requireRevision === true) {
            const revision = __tmGetViewWindowRevisionToken();
            if (job.taskStoreRevision !== revision.taskStoreRevision
                || job.projectionGeneration !== revision.projectionGeneration) return false;
        }
        return true;
    }

    function __tmRunViewWindowBatch(jobInput, callback, options = {}) {
        const job = jobInput;
        if (!__tmIsViewWindowJobCurrent(job, { mode: options?.mode, requireRevision: true })) {
            try { job.status = 'stale'; } catch (e) {}
            return { ok: false, stale: true };
        }
        if (typeof callback !== 'function') return { ok: false, stale: false };
        let value;
        try { value = callback(job); } catch (e) { return { ok: false, error: e }; }
        if (!__tmIsViewWindowJobCurrent(job, { mode: options?.mode, requireRevision: true })) {
            try { job.status = 'stale'; } catch (e) {}
            return { ok: false, stale: true };
        }
        return { ok: true, value };
    }

    function __tmEnsureViewWindowJob(modeInput = '', options = {}) {
        const mode = String(modeInput || state?.viewMode || '').trim();
        if (!mode) return null;
        const current = state?.__tmProgressiveViewRender;
        if (current && current.status === 'active') {
            return __tmCreateViewWindowJob(mode, options);
        }
        return __tmCreateViewWindowJob(mode, { ...options, reset: true });
    }

    try {
        globalThis.__tmRegisterViewWindowAdapter = __tmRegisterViewWindowAdapter;
        globalThis.__tmGetViewWindowAdapter = __tmGetViewWindowAdapter;
        globalThis.__tmCreateViewWindowJob = __tmCreateViewWindowJob;
        globalThis.__tmEnsureViewWindowJob = __tmEnsureViewWindowJob;
        globalThis.__tmCancelViewWindowJob = __tmCancelViewWindowJob;
        globalThis.__tmIsViewWindowJobCurrent = __tmIsViewWindowJobCurrent;
        globalThis.__tmRunViewWindowBatch = __tmRunViewWindowBatch;
        globalThis.__tmGetViewScrollGate = __tmGetViewScrollGate;
        globalThis.__tmIsViewDragActive = __tmIsViewDragActive;
        globalThis.__tmIsViewDomCommitBlocked = __tmIsViewDomCommitBlocked;
        globalThis.__tmFlushViewDomCommit = __tmFlushViewDomCommit;
        globalThis.__tmQueueViewDomCommit = __tmQueueViewDomCommit;
        globalThis.__tmTrackViewScroll = __tmTrackViewScroll;
    } catch (e) {}

    function __tmUnbindKanbanProgressiveViewport(job) {
        if (!job || typeof job !== 'object') return false;
        try {
            if (job.viewportTimer && typeof clearTimeout === 'function') clearTimeout(job.viewportTimer);
        } catch (e) {}
        job.viewportTimer = 0;
        try {
            if (job.viewportLayoutTimer && typeof clearTimeout === 'function') clearTimeout(job.viewportLayoutTimer);
        } catch (e) {}
        job.viewportLayoutTimer = 0;
        try {
            if (job.viewportObserver?.disconnect) job.viewportObserver.disconnect();
        } catch (e) {}
        try {
            if (Array.isArray(job.viewportListeners)) {
                job.viewportListeners.forEach(({ target, type, handler, capture }) => {
                    try { target?.removeEventListener?.(type, handler, capture === true); } catch (e) {}
                });
            }
        } catch (e) {}
        job.viewportObserver = null;
        job.viewportListeners = [];
        job.viewportBound = false;
        job.boundBody = null;
        return true;
    }

    function __tmCancelProgressiveViewRender() {
        const job = state?.__tmProgressiveViewRender;
        try {
            if (job?.viewportTimer && typeof clearTimeout === 'function') clearTimeout(job.viewportTimer);
        } catch (e) {}
        try { __tmUnbindKanbanProgressiveViewport(job); } catch (e) {}
        try { __tmCancelViewWindowJob(job); } catch (e) {}
        return true;
    }

    function __tmStartProgressiveViewRender(mode = '') {
        __tmCancelProgressiveViewRender();
        const value = String(mode || state?.viewMode || '').trim();
        const tasks = Array.isArray(state?.filteredTasks) ? state.filteredTasks : [];
        const listLike = __tmIsListLikeViewMode(value);
        const policy = listLike ? __tmGetViewRenderWindowPolicy(value) : null;
        if (listLike && tasks.length <= policy.initial) return null;
        const kanbanLike = value === 'kanban' || value === 'comboBoard';
        if (!kanbanLike && !listLike) return null;
        const loadingBoard = kanbanLike && state.modal?.querySelector?.('[data-tm-board-loading]');
        const mobileBoardSwitch = kanbanLike && tasks.length > 0 && (!!loadingBoard
            || (state.modal?.getAttribute?.('data-tm-view-switch-pending') === value
                && (__tmIsRuntimeMobileClient() || __tmIsMobileDevice())));
        if (kanbanLike && !mobileBoardSwitch && tasks.length <= __TM_KANBAN_PROGRESSIVE_BATCH_SIZE) return null;
        const viewWindowJob = __tmCreateViewWindowJob(value, { reset: true });
        if (!viewWindowJob) return null;
        if (value === 'timeline') return viewWindowJob;
        if (listLike) return viewWindowJob;
        const batchSize = __TM_KANBAN_PROGRESSIVE_BATCH_SIZE;
        viewWindowJob.restoreVisibleOnly = mobileBoardSwitch;
        if (loadingBoard) {
            viewWindowJob.loadingBoardKey = __tmGetLoadingBoardTabKey(loadingBoard);
            __tmRestoreViewSwitchWindow(value, viewWindowJob);
        }
        viewWindowJob.batchSize = batchSize;
        viewWindowJob.initialBatchSize = __TM_KANBAN_PROGRESSIVE_BATCH_SIZE;
        viewWindowJob.columns = [];
        viewWindowJob.openToken = state.openToken;
        viewWindowJob.viewportTimer = 0;
        viewWindowJob.viewportLayoutTimer = 0;
        viewWindowJob.userScrollAt = 0;
        viewWindowJob.viewportObserver = null;
        viewWindowJob.viewportListeners = [];
        viewWindowJob.viewportCursor = 0;
        viewWindowJob.viewportBound = false;
        viewWindowJob.boundBody = null;
        viewWindowJob.viewportProbeAttempts = 0;
        viewWindowJob.unsubscribeTaskStore = globalThis.__tmTaskStore?.subscribe?.((mutation) => {
            __tmSyncKanbanProgressiveFieldMutation(viewWindowJob, mutation);
        }) || null;
        return viewWindowJob;
    }

    function __tmSyncKanbanProgressiveFieldMutation(job, mutation = {}) {
        if (state?.viewMode !== job?.mode || !__tmIsViewWindowJobCurrent(job, { mode: job?.mode })) return false;
        if (!['taskPatch', 'contentPatch', 'setDone'].includes(String(mutation.type || ''))
            || mutation.data?.deferProjection === true || mutation.changeSet?.structural === true) return false;
        const revision = __tmGetViewWindowRevisionToken();
        if (job.projectionGeneration !== revision.projectionGeneration
            || revision.taskStoreRevision !== job.taskStoreRevision + 1) return false;
        const taskId = String(mutation.taskId || '').trim();
        const patch = {
            ...(mutation.patch || {}),
            ...(mutation.phase === 'rollback' ? mutation.inversePatch || {} : {}),
        };
        if (!taskId || !Object.keys(patch).length || typeof __tmAnalyzeTaskProjectionPatch !== 'function') return false;
        const analysis = __tmAnalyzeTaskProjectionPatch(taskId, patch);
        // Commit-only acknowledgements do not schedule another projection. A job
        // created after the optimistic/local projection already captured the
        // destination column, so keep its loader alive after the write commits.
        const projectionAlreadyApplied = String(mutation.phase || '').trim() === 'commit';
        if (!projectionAlreadyApplied
            && (analysis?.projection !== false || analysis?.requiresClosure === true)) return false;
        job.taskStoreRevision = revision.taskStoreRevision;
        return __tmScheduleKanbanProgressiveViewportCheck(job, 0);
    }

    // A custom-field receipt advances the store even when every live value was
    // identical. Only acknowledge that one revision on the same projection.
    function __tmResumeKanbanAfterFieldReceipt(job) {
        if (!['kanban', 'comboBoard'].includes(job.mode) || state.viewMode !== job.mode
            || state.openToken !== job.openToken || !__tmIsViewWindowJobCurrent(job)) return;
        const revision = __tmGetViewWindowRevisionToken();
        if (job.projectionGeneration !== revision.projectionGeneration
            || job.taskStoreRevision + 1 !== revision.taskStoreRevision) return;
        job.taskStoreRevision = revision.taskStoreRevision;
        __tmScheduleKanbanProgressiveViewportCheck(job);
    }

    function __tmGetKanbanGroupScroll(mode, body = null) {
        const group = String(SettingsStore.data.currentGroupId || 'all');
        const saved = state.viewScroll?.[mode];
        // During a group switch the old board is still mounted while the new HTML is built.
        if (body && (!body.dataset?.tmBoardGroup || body.dataset.tmBoardGroup === group)
            && (body.classList?.contains('tm-body--custom-board') === (mode === 'comboBoard'))) {
            return { left: body.scrollLeft };
        }
        return saved && (!saved.groupId || saved.groupId === group) ? saved : {};
    }

    function __tmCreateKanbanInitialColumnWindow(columnWidth, collapsedWidth = 56, columnKeys = [], collapsedKeys = null) {
        const modal = state?.modal;
        const body = modal?.querySelector?.('.tm-body--kanban');
        const stage = modal?.querySelector?.('.tm-main-stage');
        const width = Math.max(1, Number(body?.clientWidth || stage?.clientWidth || modal?.clientWidth || globalThis.innerWidth) || 960);
        const saved = __tmGetKanbanGroupScroll(state.viewMode, body);
        // Mobile snap columns fill the body between its two 10px insets; the
        // desktop width setting would also build the next, entirely offscreen lane.
        const snap = state.viewMode === 'comboBoard' && modal?.classList?.contains('tm-modal--mobile');
        const gap = snap ? 10 : 12;
        const viewport = snap ? Math.max(120, width - 20) : width;
        const expandedWidth = snap ? viewport : Math.max(220, Number(columnWidth) || 320);
        const foldedWidth = snap ? 52 : collapsedWidth;
        let left = Math.max(0, Number(saved.left) || 0);
        if (left && columnKeys.length) {
            const total = columnKeys.reduce((sum, key) => sum + (collapsedKeys?.has(key) ? foldedWidth : expandedWidth) + gap, -gap);
            left = Math.min(left, Math.max(0, total - viewport));
        }
        let cursor = 0;
        return (collapsed) => {
            const next = cursor + (collapsed ? foldedWidth : expandedWidth);
            const visible = !collapsed && next >= left && cursor <= left + viewport;
            cursor = next + gap;
            return visible;
        };
    }

    function __tmRegisterKanbanProgressiveColumn(job, column) {
        if (!__tmIsProgressiveViewRenderCurrent(job, job?.mode || 'kanban')) return false;
        if (!column || typeof column.loadNextBatch !== 'function') return false;
        const key = String(column.key || '').trim();
        if (!key) return false;
        if (!Array.isArray(job.columns)) job.columns = [];
        const entry = {
            key,
            loadNextBatch: column.loadNextBatch,
            done: false,
            loading: false,
            loaded: column.loaded === true,
            retryCount: 0,
            retryAt: 0,
        };
        const existingIndex = job.columns.findIndex((item) => String(item?.key || '').trim() === key);
        if (existingIndex >= 0) job.columns[existingIndex] = entry;
        else job.columns.push(entry);
        return true;
    }

    function __tmGetKanbanProgressiveNodeKey(node) {
        if (!(node instanceof Element)) return '';
        const reusedTaskId = node.getAttribute('data-tm-kanban-progressive-reuse');
        if (reusedTaskId) return `task:${reusedTaskId}`;
        if (node.classList.contains('tm-kanban-card')) {
            const taskId = String(node.getAttribute('data-id') || '').trim();
            return taskId ? `task:${taskId}` : '';
        }
        // A hidden document title leaves the items container itself at the column root.
        const docId = node.getAttribute('data-tm-kanban-doc-items');
        if (docId) return 'doc:' + docId;
        if (node.classList.contains('tm-kanban-group')) {
            const title = Array.from(node.children || [])
                .find((child) => child?.classList?.contains('tm-kanban-group-title'));
            const groupKey = String(title?.getAttribute?.('data-group-key') || '').trim();
            return groupKey ? `group:${groupKey}` : '';
        }
        return '';
    }

    function __tmGetKanbanProgressiveChildContainer(node, kind) {
        if (!(node instanceof Element)) return null;
        if (kind === 'group') {
            if (node.hasAttribute('data-tm-kanban-doc-items')) return node;
            return Array.from(node.children || [])
                .find((child) => child?.hasAttribute?.('data-tm-kanban-group-items')) || null;
        }
        if (kind === 'task') {
            return Array.from(node.querySelectorAll?.('[data-tm-kanban-subtasks-list]') || [])
                .find((child) => child?.closest?.('.tm-kanban-card') === node) || null;
        }
        return null;
    }

    function __tmMergeKanbanProgressiveChildren(liveParent, desiredParent, addedNodes, delta = false) {
        if (!(liveParent instanceof Element) || !(desiredParent instanceof Element)) return false;
        let liveCursor = liveParent.firstElementChild;
        const liveByKey = delta ? new Map(Array.from(liveParent.children)
            .map((child) => [__tmGetKanbanProgressiveNodeKey(child), child])) : null;
        const desiredChildren = Array.from(desiredParent.children || []);
        for (const desiredChild of desiredChildren) {
            const desiredKey = __tmGetKanbanProgressiveNodeKey(desiredChild);
            if (!desiredKey) return false;
            const liveKey = __tmGetKanbanProgressiveNodeKey(liveCursor);
            let liveChild = liveKey === desiredKey ? liveCursor : liveByKey?.get(desiredKey);
            if (!liveChild) {
                if (desiredChild.hasAttribute('data-tm-kanban-progressive-reuse')) return false;
                let laterMatch = null;
                for (let probe = liveCursor; probe; probe = probe.nextElementSibling) {
                    if (__tmGetKanbanProgressiveNodeKey(probe) === desiredKey) {
                        laterMatch = probe;
                        break;
                    }
                }
                if (laterMatch) return false;
                liveChild = desiredChild.cloneNode(true);
                liveParent.insertBefore(liveChild, liveCursor);
                addedNodes.push(liveChild);
            } else if (!desiredChild.hasAttribute('data-tm-kanban-progressive-reuse')) {
                const kind = desiredKey.startsWith('task:') ? 'task' : 'group';
                const desiredNested = __tmGetKanbanProgressiveChildContainer(desiredChild, kind);
                const liveNested = __tmGetKanbanProgressiveChildContainer(liveChild, kind);
                if (desiredNested && liveNested) {
                    if (delta && kind === 'group') {
                        // A skipped group can still contain an incomplete prefix. Remember
                        // to resume it even if the rest of this column finishes first.
                        liveNested.toggleAttribute('data-tm-kanban-deferred-group',
                            desiredNested.hasAttribute('data-tm-kanban-deferred-group'));
                        liveNested.toggleAttribute('data-tm-kanban-deferred-group-body',
                            !liveNested.firstElementChild && desiredNested.hasAttribute('data-tm-kanban-deferred-group-body'));
                    }
                    if (!__tmMergeKanbanProgressiveChildren(liveNested, desiredNested, addedNodes, delta)) return false;
                } else if (!!desiredNested !== !!liveNested) {
                    return false;
                }
            }
            liveCursor = liveChild.nextElementSibling;
        }
        return delta || !liveCursor;
    }

    function __tmCaptureKanbanProgressiveScrollAnchor(body) {
        if (!(body instanceof HTMLElement)) return null;
        const scrollTop = Math.max(0, Number(body.scrollTop) || 0);
        if (scrollTop <= 0) return { scrollTop, anchor: null, anchorTop: 0 };
        let bodyRect = null;
        try { bodyRect = body.getBoundingClientRect(); } catch (e) {}
        if (!bodyRect || !(bodyRect.width > 0 && bodyRect.height > 0)) {
            return { scrollTop, anchor: null, anchorTop: 0 };
        }
        const pointX = bodyRect.left + Math.min(Math.max(12, bodyRect.width * 0.5), Math.max(12, bodyRect.width - 12));
        const pointOffsets = [8, Math.min(48, bodyRect.height * 0.18), bodyRect.height * 0.5];
        let anchor = null;
        for (const offset of pointOffsets) {
            const pointY = Math.min(bodyRect.bottom - 2, bodyRect.top + Math.max(2, offset));
            let stack = [];
            try {
                stack = typeof document.elementsFromPoint === 'function'
                    ? document.elementsFromPoint(pointX, pointY)
                    : [document.elementFromPoint?.(pointX, pointY)].filter(Boolean);
            } catch (e) {}
            for (const item of stack) {
                const candidate = item?.closest?.('.tm-kanban-card[data-id], .tm-kanban-group-title[data-group-key]');
                if (candidate instanceof HTMLElement && body.contains(candidate)) {
                    anchor = candidate;
                    break;
                }
            }
            if (anchor) break;
        }
        let anchorTop = 0;
        if (anchor) {
            try { anchorTop = Number(anchor.getBoundingClientRect().top) || 0; } catch (e) { anchor = null; }
        }
        return { scrollTop, anchor, anchorTop };
    }

    function __tmRestoreKanbanProgressiveScrollAnchor(body, snapshot) {
        if (!(body instanceof HTMLElement) || !snapshot) return false;
        let anchor = snapshot.anchor instanceof HTMLElement ? snapshot.anchor : null;
        if (!(anchor && anchor.isConnected && body.contains(anchor))) anchor = null;
        if (anchor) {
            let nextAnchorTop = Number(snapshot.anchorTop) || 0;
            try { nextAnchorTop = Number(anchor.getBoundingClientRect().top) || 0; } catch (e) {}
            const delta = nextAnchorTop - (Number(snapshot.anchorTop) || 0);
            if (Math.abs(delta) <= 0.5) return true;
            const currentTop = Math.max(0, Number(body.scrollTop) || 0);
            const maxTop = Math.max(0, (Number(body.scrollHeight) || 0) - (Number(body.clientHeight) || 0));
            try { body.scrollTop = Math.min(maxTop, Math.max(0, currentTop + delta)); } catch (e) {}
            return true;
        }
        if ((Number(snapshot.scrollTop) || 0) <= 0) return true;
        const maxTop = Math.max(0, (Number(body.scrollHeight) || 0) - (Number(body.clientHeight) || 0));
        try { body.scrollTop = Math.min(maxTop, Math.max(0, Number(snapshot.scrollTop) || 0)); } catch (e) {}
        return true;
    }

    function __tmPatchKanbanProgressiveColumn(body, desiredHtml, options = {}) {
        if (!(body instanceof HTMLElement)) return { ok: false, addedNodes: [] };
        const template = document.createElement('template');
        try { template.innerHTML = String(desiredHtml || '').trim(); } catch (e) {
            return { ok: false, addedNodes: [] };
        }
        const desiredRoot = document.createElement('div');
        desiredRoot.appendChild(template.content.cloneNode(true));
        const scrollAnchor = __tmCaptureKanbanProgressiveScrollAnchor(body);
        const placeholders = Array.from(body.children || []).filter((child) => (
            child?.classList?.contains('tm-kanban-deferred')
            || child?.classList?.contains('tm-kanban-empty')
        ));
        placeholders.forEach((placeholder) => placeholder.remove());
        const addedNodes = [];
        if (__tmMergeKanbanProgressiveChildren(body, desiredRoot, addedNodes, options.delta === true)) {
            __tmRestoreKanbanProgressiveScrollAnchor(body, scrollAnchor);
            return { ok: true, addedNodes, replaced: false };
        }

        // A concurrent structural projection can invalidate the monotonic prefix. Replacing once
        // from the current render snapshot is safer than guessing an order and is not the normal path.
        if (options.delta === true) {
            if (typeof options.renderFallback !== 'function') return { ok: false, addedNodes };
            return __tmPatchKanbanProgressiveColumn(body, options.renderFallback());
        }
        const fallback = document.createDocumentFragment();
        Array.from(desiredRoot.children || []).forEach((child) => fallback.appendChild(child));
        try { body.replaceChildren(fallback); } catch (e) {
            return { ok: false, addedNodes: [] };
        }
        __tmRestoreKanbanProgressiveScrollAnchor(body, scrollAnchor);
        return { ok: true, addedNodes: [body], replaced: true };
    }

    try { globalThis.__tmPatchKanbanProgressiveColumn = __tmPatchKanbanProgressiveColumn; } catch (e) {}

    // View-local counts, never another task cache. Complete subtrees can be
    // represented by one cursor; only new cards need decoration and DOM parsing.
    function __tmCreateKanbanProgressiveTreeWindow() {
        const mounted = new Map();
        let pending = new Map();
        let delta = false;
        let collapseVersion = SettingsStore.data.collapseStateUpdatedAt;
        return {
            begin(append) {
                if (collapseVersion !== SettingsStore.data.collapseStateUpdatedAt) mounted.clear();
                collapseVersion = SettingsStore.data.collapseStateUpdatedAt;
                delta = append === true;
                pending = new Map();
            },
            reuse(id, remaining) {
                const count = delta ? mounted.get(id) : null;
                return count !== undefined && count <= remaining ? count : null;
            },
            remember(id, count) { pending.set(id, count); },
            commit() { pending.forEach((count, id) => mounted.set(id, count)); },
            marker(id) { return `<template data-tm-kanban-progressive-reuse="${id}"></template>`; },
            compact(html) {
                // Keep the last existing sibling as the insertion cursor.
                return String(html || '').replace(/(?:<template data-tm-kanban-progressive-reuse="[^"]+"><\/template>\s*){2,}/g,
                    (run) => run.slice(run.lastIndexOf('<template')));
            },
        };
    }

    function __tmGetKanbanProgressiveColumnElement(modal, key) {
        const wanted = String(key || '').trim();
        if (!wanted || !(modal instanceof Element)) return null;
        try {
            return Array.from(modal.querySelectorAll('.tm-kanban-col[data-col-key]'))
                .find((column) => String(column?.getAttribute?.('data-col-key') || '').trim() === wanted) || null;
        } catch (e) {
            return null;
        }
    }

    function __tmIsKanbanProgressiveColumnVisible(body, column, bodyRect = null, columnRect = null) {
        if (!(body instanceof HTMLElement) || !(column instanceof HTMLElement)) return false;
        try {
            bodyRect = bodyRect || body.getBoundingClientRect();
            columnRect = columnRect || column.getBoundingClientRect();
            if (!(bodyRect.width > 0 && bodyRect.height > 0 && columnRect.width > 0 && columnRect.height > 0)) return false;
            const margin = Math.max(24, Math.min(columnRect.width, bodyRect.width * 0.35));
            return columnRect.right >= bodyRect.left - margin && columnRect.left <= bodyRect.right + margin;
        } catch (e) {
            return false;
        }
    }

    function __tmIsKanbanProgressiveColumnNearBottom(columnBody) {
        if (!(columnBody instanceof HTMLElement)) return false;
        const viewport = Math.max(0, Number(columnBody.clientHeight) || 0);
        if (!viewport) return true;
        const remaining = Math.max(0, (Number(columnBody.scrollHeight) || 0) - (Number(columnBody.scrollTop) || 0) - viewport);
        return remaining <= Math.max(96, Math.min(280, Math.round(viewport * 0.35)));
    }

    function __tmIsKanbanProgressiveHorizontalMotion(bodyInput) {
        if (!bodyInput || typeof bodyInput !== 'object') return false;
        return Number(bodyInput.__tmKanbanSnapAnimRaf || 0) > 0
            || bodyInput.__tmKanbanSnapPanActive === true
            || !!bodyInput.classList?.contains?.('tm-body--kanban-pan-active');
    }

    // Card heights can change after the batch lands: content-visibility:auto
    // initially reports contain-intrinsic-size, then switches to the measured
    // height when the browser lays the cards out. Recheck once after layout so
    // a column that suddenly became short is not left without a pending load.
    function __tmScheduleKanbanLayoutRecheck(job, delay = 180) {
        if (!job || job.status !== 'active') return false;
        try {
            if (job.viewportLayoutTimer && typeof clearTimeout === 'function') clearTimeout(job.viewportLayoutTimer);
            job.viewportLayoutTimer = setTimeout(() => {
                job.viewportLayoutTimer = 0;
                if (!job || job.status !== 'active') return;
                __tmScheduleKanbanProgressiveViewportCheck(job, 0);
            }, Math.max(48, Math.round(Number(delay) || 180)));
        } catch (e) {
            return false;
        }
        return true;
    }

    function __tmScheduleKanbanProgressiveViewportCheck(job, delay = 0) {
        const ownsViewport = () => job && job === state.__tmProgressiveViewRender && job.status === 'active'
            && job.mode === state.viewMode && job.openToken === state.openToken
            && job.contextKey === __tmGetViewRenderWindowContextKey(job.mode);
        if (!ownsViewport()) return false;
        const due = Date.now() + delay;
        if (job.viewportTimer) {
            if (job.viewportDue <= due) return true;
            clearTimeout(job.viewportTimer);
        }
        job.viewportDue = due;
        const run = () => {
            job.viewportTimer = 0;
            if (!ownsViewport()) return;
            const modal = state?.modal instanceof Element ? state.modal : null;
            const body = modal?.querySelector?.('.tm-body.tm-body--kanban');
            if (!(body instanceof HTMLElement) || (job.boundBody && job.boundBody !== body)) return;
            const columns = Array.isArray(job.columns) ? job.columns : [];
            if (!columns.length) return;
            if (columns.every((entry) => entry?.done === true)) {
                __tmFinishProgressiveViewRender(job, job.mode);
                return;
            }
            // During a horizontal snap or pan nothing can be committed, so do
            // not scan every column and measure scroll geometry on each animation
            // frame. A short retry is enough to notice when the motion settles.
            if (__tmIsKanbanProgressiveHorizontalMotion(body)) {
                __tmScheduleKanbanProgressiveViewportCheck(job, 48);
                return;
            }
            const candidates = [];
            const bodyRect = body.getBoundingClientRect?.();
            const elements = body.querySelectorAll ? new Map(Array.from(body.querySelectorAll('.tm-kanban-col[data-col-key]'),
                el => [el.getAttribute('data-col-key'), el])) : null;
            let retryAt = Infinity;
            columns.forEach((entry, index) => {
                if (!entry || entry.done || entry.loading) return;
                if (entry.retryAt > Date.now()) { retryAt = Math.min(retryAt, entry.retryAt); return; }
                const column = elements ? elements.get(entry.key) : __tmGetKanbanProgressiveColumnElement(modal, entry.key);
                const columnBody = column?.querySelector?.(':scope > .tm-kanban-col-body');
                if (!(column instanceof HTMLElement) || !(columnBody instanceof HTMLElement)) return;
                if (column.classList.contains('tm-kanban-col--collapsed') || columnBody.hidden) return;
                const rect = column.getBoundingClientRect?.();
                if (!__tmIsKanbanProgressiveColumnVisible(body, column, bodyRect, rect)) return;
                const initialLoad = entry.loaded !== true;
                if (!initialLoad && !__tmIsKanbanProgressiveColumnNearBottom(columnBody)) return;
                const visible = rect && rect.left < bodyRect.right && rect.right > bodyRect.left;
                candidates.push({ entry, index, initialLoad, visible, priority: (visible ? 2 : 0) + Number(initialLoad) });
            });
            if (!candidates.length) {
                // A view switch can run before the new shell has measurable geometry. Retry a
                // bounded number of times so the first visible column is not left as a placeholder.
                // Once the shell is measurable, IntersectionObserver/scroll events take over.
                const pendingInitial = columns.some((entry) => entry && !entry.done && entry.loaded !== true);
                if (Number.isFinite(retryAt)) {
                    __tmScheduleKanbanProgressiveViewportCheck(job, Math.max(1, retryAt - Date.now()));
                } else if (pendingInitial && !(bodyRect?.width && bodyRect?.height)) {
                    const attempts = Math.max(0, Math.round(Number(job.viewportProbeAttempts) || 0)) + 1;
                    job.viewportProbeAttempts = attempts;
                    if (attempts <= 24) {
                        __tmScheduleKanbanProgressiveViewportCheck(job, Math.min(120, 24 + attempts * 4));
                    }
                }
                return;
            }
            job.viewportProbeAttempts = 0;
            candidates.sort((a, b) => {
                const ac = (a.index - (Number(job.viewportCursor) || 0) + columns.length) % columns.length;
                const bc = (b.index - (Number(job.viewportCursor) || 0) + columns.length) % columns.length;
                return b.priority - a.priority || ac - bc;
            });
            const target = candidates[0];
            job.viewportCursor = (target.index + 1) % columns.length;
            const waitMs = typeof __tmGetHighPriorityInteractionWaitMs === 'function'
                ? __tmGetHighPriorityInteractionWaitMs(24)
                : 0;
            const current = __tmIsProgressiveViewRenderCurrent(job, job.mode);
            // Never write through stale column closures. Rebuild from the active
            // projection only if this same mounted board needs more cards.
            if (!current && (!target.visible || !job.viewportBound)) return;
            const blocked = __tmIsViewDomCommitBlocked(job.mode);
            // A user scroll is asking for the tail. The append-only batch
            // preserves the scroll anchor, so the touch-end protection window
            // must not hold it back once horizontal motion has stopped.
            const scrollInteractionRecent = (Date.now() - (Number(job.userScrollAt) || 0)) <= 700;
            const allowNearBottomScroll = target.visible && target.initialLoad !== true && scrollInteractionRecent;
            if (blocked
                || (waitMs > 0 && !(current && target.visible && (target.initialLoad || allowNearBottomScroll)))
                || (!current && (state.isRefreshing || state.__tmSilentCacheVerifyInFlight))) {
                __tmScheduleKanbanProgressiveViewportCheck(job, Math.min(160, Math.max(48, waitMs)));
                return;
            }
            if (!current) {
                __tmRerenderKanbanInPlace(modal, { reason: 'kanban-viewport-recover' });
                return;
            }
            target.entry.loading = true;
            let result = null;
            try { result = target.entry.loadNextBatch(modal); } catch (e) { result = { done: false, retry: true }; }
            target.entry.loading = false;
            const retry = result?.retry === true;
            const nextDelay = target.initialLoad || retry ? 16 : 32;
            if (retry) {
                target.entry.loaded = false;
                target.entry.retryCount = Math.max(0, Math.round(Number(target.entry.retryCount) || 0)) + 1;
                const backoffMs = Math.min(1000, 32 * (2 ** Math.min(5, target.entry.retryCount - 1)));
                target.entry.retryAt = Date.now() + backoffMs;
                // Other visible columns need not wait for this column's backoff.
            } else {
                const saved = job.scrolledColumns?.get(target.entry.key);
                if (saved) {
                    const columnBody = elements?.get(target.entry.key)?.querySelector(':scope > .tm-kanban-col-body');
                    if (columnBody) columnBody.scrollTop = saved.top;
                    job.scrolledColumns.delete(target.entry.key);
                }
                target.entry.loaded = true;
                target.entry.retryCount = 0;
                target.entry.retryAt = 0;
                if (!result || result.done === true) target.entry.done = true;
            }
            if (!__tmIsProgressiveViewRenderCurrent(job, job?.mode || 'kanban')) return;
            // Give the browser a frame between column patches. This prevents a large completed board
            // from monopolizing the input frame budget while still filling a visible, short column.
            __tmScheduleKanbanProgressiveViewportCheck(job, nextDelay);
            // Only the column being read can expose the content-visibility
            // estimate problem without a gesture; offscreen columns recheck
            // when they enter the viewport instead of loading ahead.
            if (!retry && result && result.done !== true && target.visible) {
                __tmScheduleKanbanLayoutRecheck(job, 180);
            }
        };
        try { job.viewportTimer = setTimeout(run, Math.max(0, Math.round(Number(delay) || 0))); } catch (e) { run(); }
        return true;
    }

    function __tmBindKanbanProgressiveViewport(job) {
        if (!__tmIsProgressiveViewRenderCurrent(job, job?.mode || 'kanban')) return false;
        const modal = state?.modal instanceof Element ? state.modal : null;
        const nextBody = modal?.querySelector?.('.tm-body.tm-body--kanban');
        if (!(modal instanceof Element) || !(nextBody instanceof HTMLElement)) return false;
        if (job.viewportBound === true && job.boundBody === nextBody) {
            modal.querySelectorAll('.tm-kanban-col[data-col-key]').forEach((column) => job.viewportObserver?.observe(column));
            __tmScheduleKanbanProgressiveViewportCheck(job, 0);
            return true;
        }
        if (job.viewportBound === true) {
            try { __tmUnbindKanbanProgressiveViewport(job); } catch (e) {}
        }
        job.viewportBound = true;
        job.boundBody = nextBody;
        try {
            if (job.viewportObserver?.disconnect) job.viewportObserver.disconnect();
            if (typeof IntersectionObserver === 'function') {
                const observer = new IntersectionObserver(() => __tmScheduleKanbanProgressiveViewportCheck(job, 0), {
                    root: nextBody,
                    rootMargin: '0px 35% 0px 35%',
                    threshold: 0,
                });
                modal.querySelectorAll('.tm-kanban-col[data-col-key]').forEach((column) => observer.observe(column));
                job.viewportObserver = observer;
            }
        } catch (e) { job.viewportObserver = null; }
        const onHorizontalScroll = () => {
            job.userScrollAt = Date.now();
            __tmScheduleKanbanProgressiveViewportCheck(job, 16);
        };
        const onResize = () => __tmScheduleKanbanProgressiveViewportCheck(job, 96);
        try { nextBody.addEventListener('scroll', onHorizontalScroll, { passive: true }); job.viewportListeners.push({ target: nextBody, type: 'scroll', handler: onHorizontalScroll }); } catch (e) {}
        try { window.addEventListener('resize', onResize, { passive: true }); job.viewportListeners.push({ target: window, type: 'resize', handler: onResize }); } catch (e) {}
        // Scroll does not bubble. Capture on the stable body so replacement
        // columns keep loading after field, completion and structure refreshes.
        const onColumnScroll = (event) => {
            if (event.target?.classList?.contains('tm-kanban-col-body')) {
                job.userScrollAt = Date.now();
                __tmScheduleKanbanProgressiveViewportCheck(job, 96);
            }
        };
        try { nextBody.addEventListener('scroll', onColumnScroll, { passive: true, capture: true }); job.viewportListeners.push({ target: nextBody, type: 'scroll', handler: onColumnScroll, capture: true }); } catch (e) {}
        // The viewport observer watches columns, not their tails. Re-open the
        // tail check when content-visibility changes a card's measured height.
        const onContentVisibilityChange = (event) => {
            const targetEl = event?.target;
            if (!(targetEl instanceof Element) || !targetEl.closest?.('.tm-kanban-col-body')) return;
            __tmScheduleKanbanProgressiveViewportCheck(job, 0);
        };
        try {
            nextBody.addEventListener('contentvisibilityautostatechange', onContentVisibilityChange, { passive: true, capture: true });
            job.viewportListeners.push({ target: nextBody, type: 'contentvisibilityautostatechange', handler: onContentVisibilityChange, capture: true });
        } catch (e) {}
        __tmScheduleKanbanProgressiveViewportCheck(job, 0);
        return true;
    }

    function __tmRequestKanbanProgressiveColumnLoad(columnKey) {
        const job = state?.__tmProgressiveViewRender;
        if (!__tmIsProgressiveViewRenderCurrent(job, job?.mode || 'kanban')) return false;
        const key = String(columnKey || '').trim();
        const entry = Array.isArray(job.columns)
            ? job.columns.find((item) => String(item?.key || '').trim() === key)
            : null;
        if (!entry || entry.done) return false;
        entry.loaded = false;
        __tmScheduleKanbanProgressiveViewportCheck(job, 0);
        return true;
    }

    try { globalThis.__tmRequestKanbanProgressiveColumnLoad = __tmRequestKanbanProgressiveColumnLoad; } catch (e) {}

    function __tmIsProgressiveViewRenderCurrent(job, mode = '') {
        const current = state?.__tmProgressiveViewRender;
        const value = String(mode || state?.viewMode || '').trim();
        const revision = __tmGetViewWindowRevisionToken();
        return !!job
            && current === job
            && job.status !== 'cancelled'
            && String(job.mode || '').trim() === value
            && Array.isArray(state?.filteredTasks)
            && state.filteredTasks === job.tasksRef
            && job.contextKey === __tmGetViewRenderWindowContextKey(value)
            && job.taskStoreRevision === revision.taskStoreRevision
            && job.projectionGeneration === revision.projectionGeneration;
    }

    function __tmFinishProgressiveViewRender(job, mode = '') {
        if (!__tmIsProgressiveViewRenderCurrent(job, mode)) return false;
        __tmCancelProgressiveViewRender();
        const modal = state?.modal;
        try { __tmApplyReminderTaskNameMarks(modal); } catch (e) {}
        try { __tmScheduleReminderTaskNameMarksRefresh(modal); } catch (e) {}
        try { __tmMarkFreshTaskTitles(modal); } catch (e) {}
        try { __tmBindFloatingTooltipsAfterLocalRerender(modal); } catch (e) {}
        return true;
    }

    function __tmScheduleProgressiveViewRender(mode = '', job = null) {
        if (!__tmIsProgressiveViewRenderCurrent(job, mode)) return false;
        if (String(mode || '').trim() === 'timeline') return true;
        if (!['kanban', 'comboBoard'].includes(String(mode || '').trim())) return false;
        // Table, checklist, and timeline already share the near-bottom append-only loader.
        // Kanban needs a column-aware equivalent because each visible column scrolls independently.
        __tmBindKanbanProgressiveViewport(job);
        return true;
    }

    function __tmIsListLikeViewMode(mode) {
        const value = String(mode || state?.viewMode || '').trim();
        return value === 'list' || value === 'checklist' || value === 'timeline';
    }

    function __tmGetViewRenderViewportHeight() {
        const modal = state?.modal;
        const candidates = [
            modal?.querySelector?.('.tm-main-stage'),
            modal?.querySelector?.('.tm-body--list'),
            modal?.querySelector?.('.tm-body--checklist'),
            modal?.querySelector?.('.tm-body--timeline'),
            modal,
        ];
        for (const candidate of candidates) {
            const height = Number(candidate?.clientHeight || candidate?.getBoundingClientRect?.()?.height || 0);
            if (Number.isFinite(height) && height >= 240) return height;
        }
        const fallback = Number(globalThis?.innerHeight || 0);
        return Number.isFinite(fallback) && fallback >= 240 ? fallback * 0.68 : 0;
    }

    function __tmGetViewRenderWindowPolicy(mode = '') {
        const value = String(mode || state?.viewMode || 'list').trim() || 'list';
        const source = __TM_VIEW_RENDER_WINDOW_POLICY[value] || __TM_VIEW_RENDER_WINDOW_POLICY.list;
        let mobileLike = false;
        try {
            mobileLike = !!(__tmIsMobileDevice() || __tmIsRuntimeMobileClient() || __tmHostUsesMobileUI());
        } catch (e) {}
        const fallbackInitial = mobileLike ? source.mobileInitial : source.desktopInitial;
        const viewportHeight = __tmGetViewRenderViewportHeight();
        const rowHeight = value === 'checklist' ? 54 : 44;
        const bufferRows = mobileLike ? 6 : 8;
        const minInitial = mobileLike ? 16 : 20;
        const visibleInitial = viewportHeight > 0
            ? Math.ceil(viewportHeight / rowHeight) + bufferRows
            : fallbackInitial;
        return {
            mode: value,
            initial: Math.max(minInitial, Math.min(fallbackInitial, visibleInitial)),
            grow: mobileLike ? source.mobileGrow : source.desktopGrow,
        };
    }

    function __tmResetViewRenderWindow(mode = '', totalInput = null) {
        const value = String(mode || state?.viewMode || '').trim();
        if (!__tmIsListLikeViewMode(value)) return null;
        const policy = __tmGetViewRenderWindowPolicy(value);
        const total = totalInput != null && Number.isFinite(Number(totalInput))
            ? Math.max(0, Math.round(Number(totalInput)))
            : Math.max(0, Array.isArray(state?.filteredTasks) ? state.filteredTasks.length : 0);
        state.listRenderStep = policy.initial;
        state.listRenderLimit = total > 0 ? Math.min(total, policy.initial) : policy.initial;
        return {
            ...policy,
            total,
            limit: state.listRenderLimit,
        };
    }

    function __tmGetViewRenderWindow(mode = '', totalInput = null) {
        const value = String(mode || state?.viewMode || '').trim();
        if (!__tmIsListLikeViewMode(value)) return null;
        const policy = __tmGetViewRenderWindowPolicy(value);
        const total = totalInput != null && Number.isFinite(Number(totalInput))
            ? Math.max(0, Math.round(Number(totalInput)))
            : Math.max(0, Array.isArray(state?.filteredTasks) ? state.filteredTasks.length : 0);
        const currentLimit = Math.max(
            Math.min(total || policy.initial, policy.initial),
            Math.min(total || policy.initial, Number(state?.listRenderLimit) || policy.initial)
        );
        return {
            ...policy,
            total,
            limit: currentLimit,
            remaining: Math.max(0, total - currentLimit),
        };
    }

    function __tmGetViewRenderWindowContextKey(mode = '') {
        const value = String(mode || state?.viewMode || '').trim();
        const groupId = typeof SettingsStore !== 'undefined'
            ? String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all'
            : 'all';
        return [
            value,
            groupId,
            String(state?.activeDocId || 'all').trim() || 'all',
            String(state?.currentRule || '').trim(),
            String(state?.searchKeyword || '').trim(),
            globalThis.__tmDateFilter?.signature() || '',
        ].join('|');
    }

    function __tmGetViewSwitchWindowContextKey(mode) {
        return JSON.stringify([
            __tmGetViewRenderWindowContextKey(mode),
            typeof __tmBuildFilteredTaskRenderContextSignature === 'function'
                ? __tmBuildFilteredTaskRenderContextSignature() : '',
            mode === 'kanban' && typeof __tmGetKanbanBoardMode === 'function' ? __tmGetKanbanBoardMode() : '',
            mode === 'whiteboard' && typeof __tmGetWhiteboardAllTabsLayoutMode === 'function'
                ? __tmGetWhiteboardAllTabsLayoutMode() : '',
        ]);
    }

    function __tmRememberViewSwitchWindow(mode) {
        if (!__tmIsListLikeViewMode(mode) && mode !== 'kanban' && mode !== 'comboBoard' && mode !== 'whiteboard') return false;
        const modal = state?.modal;
        // Rapid switches may change state before the previous body is replaced.
        // Only record a window that actually belongs to the displayed view.
        if (!modal?.isConnected || modal.getAttribute('data-tm-render-mode') !== mode || state.viewMode !== mode) return false;
        if (modal.querySelector?.('[data-tm-board-loading]')) return false;
        const saved = { contextKey: __tmGetViewSwitchWindowContextKey(mode) };
        if (mode === 'kanban' || mode === 'comboBoard') {
            if (mode === 'kanban' && typeof __tmGetKanbanBoardMode === 'function' && __tmGetKanbanBoardMode() === 'heading') {
                // Heading columns depend on tasks. Retain labels only, scoped to this view.
                saved.headingScope = __tmGetViewRenderWindowContextKey(mode);
                saved.headingTabs = Array.from(modal.querySelectorAll('.tm-kanban-board-nav__item'), item => ({
                    key: item.dataset.tmKanbanColKey, label: item.textContent, color: item.style.getPropertyValue('--tm-kanban-board-nav-color'),
                }));
            }
            saved.scrolledColumns = new Map();
            saved.columnLimits = new Map();
            modal.querySelectorAll('.tm-body--kanban .tm-kanban-col[data-col-key]').forEach((column) => {
                let count = 0;
                column.querySelectorAll('.tm-kanban-card[data-id]').forEach((card) => {
                    if (!card.hidden && !card.closest('[data-tm-kanban-subtasks-list][hidden]')) count++;
                });
                const key = column.getAttribute('data-col-key');
                saved.columnLimits.set(key, count);
                const top = column.querySelector('.tm-kanban-col-body')?.scrollTop || 0;
                if (top > 0) saved.scrolledColumns.set(key, { count, top });
                if (saved.headingTabs && !saved.headingTabs.length) {
                    const label = column.querySelector('.tm-kanban-col-title-text')?.textContent;
                    if (label) saved.headingTabs.push({ key, label });
                }
            });
        } else if (__tmIsListLikeViewMode(mode)) {
            saved.window = __tmCaptureViewRenderWindow(mode);
        } else if (typeof __tmGetWhiteboardView === 'function') {
            saved.viewport = { ...__tmGetWhiteboardView() };
        }
        try { __tmCaptureBodyOnlyViewScroll(mode, modal); } catch (e) {}
        const scrollKey = __tmIsListLikeViewMode(mode) && mode !== 'timeline' ? 'list' : mode;
        const scroll = state.viewScroll?.[scrollKey];
        if (scroll) saved.scroll = { ...scroll, ...(scroll.cols ? { cols: { ...scroll.cols } } : {}) };
        // One window per view; no detached DOM, task arrays or old loaders.
        if (!(state.__tmViewSwitchWindows instanceof Map)) state.__tmViewSwitchWindows = new Map();
        state.__tmViewSwitchWindows.set(mode, saved);
        return true;
    }

    function __tmRestoreViewSwitchWindow(mode, job = null) {
        const saved = state.__tmViewSwitchWindows?.get?.(mode);
        if (!saved || state.viewMode !== mode || saved.contextKey !== __tmGetViewSwitchWindowContextKey(mode)) return null;
        if (mode === 'kanban' || mode === 'comboBoard') {
            // Restore each scrolled prefix only when its column becomes visible.
            if (job?.restoreVisibleOnly) job.scrolledColumns = new Map(saved.scrolledColumns);
            else if (job && saved.columnLimits instanceof Map) job.initialColumnLimits = new Map(saved.columnLimits);
        } else if (__tmIsListLikeViewMode(mode)) {
            if (!__tmRestoreViewRenderWindow(saved.window)) return null;
        } else if (mode === 'whiteboard' && saved.viewport && typeof __tmSetWhiteboardView === 'function') {
            __tmSetWhiteboardView(saved.viewport, { persist: false, syncLocal: false });
        }
        return saved;
    }

    function __tmCaptureViewRenderWindow(mode = '') {
        const value = String(mode || state?.viewMode || '').trim();
        if (!__tmIsListLikeViewMode(value)) return null;
        const total = Math.max(0, Array.isArray(state?.filteredTasks) ? state.filteredTasks.length : 0);
        const current = __tmGetViewRenderWindow(value, total);
        if (!current) return null;
        return {
            mode: value,
            contextKey: __tmGetViewRenderWindowContextKey(value),
            limit: current.limit,
            step: Math.max(1, Math.round(Number(state?.listRenderStep) || current.initial)),
        };
    }

    function __tmRestoreViewRenderWindow(snapshot, totalInput = null) {
        const saved = (snapshot && typeof snapshot === 'object') ? snapshot : null;
        const mode = String(saved?.mode || '').trim();
        if (!saved || !__tmIsListLikeViewMode(mode)) return false;
        if (String(state?.viewMode || '').trim() !== mode) return false;
        if (String(saved.contextKey || '') !== __tmGetViewRenderWindowContextKey(mode)) return false;
        const policy = __tmGetViewRenderWindowPolicy(mode);
        const total = totalInput != null && Number.isFinite(Number(totalInput))
            ? Math.max(0, Math.round(Number(totalInput)))
            : Math.max(0, Array.isArray(state?.filteredTasks) ? state.filteredTasks.length : 0);
        const savedLimit = Math.max(policy.initial, Math.round(Number(saved.limit) || policy.initial));
        state.listRenderStep = Math.max(1, Math.round(Number(saved.step) || policy.initial));
        state.listRenderLimit = total > 0 ? Math.min(total, savedLimit) : policy.initial;
        return true;
    }

    function __tmSliceTaskRowModelByTaskWindow(rowModelInput, startInput = 0, endInput = Number.POSITIVE_INFINITY) {
        const rowModel = Array.isArray(rowModelInput) ? rowModelInput : [];
        const start = Math.max(0, Math.round(Number(startInput) || 0));
        const endNumber = Number(endInput);
        const end = Number.isFinite(endNumber) ? Math.max(start, Math.round(endNumber)) : Number.POSITIVE_INFINITY;
        const rows = [];
        let pendingGroups = [];
        let taskIndex = 0;
        let stoppedAtWindowEnd = false;
        for (const row of rowModel) {
            if (row?.type === 'group') {
                pendingGroups.push(row);
                continue;
            }
            if (row?.type !== 'task') continue;
            if (taskIndex >= end) {
                stoppedAtWindowEnd = true;
                break;
            }
            if (taskIndex >= start) {
                if (pendingGroups.length) rows.push(...pendingGroups);
                rows.push(row);
            }
            pendingGroups = [];
            taskIndex += 1;
        }
        const ownsTrailingGroups = taskIndex === 0
            ? start === 0 && end > start
            : taskIndex > start && taskIndex <= end;
        if (!stoppedAtWindowEnd && pendingGroups.length && ownsTrailingGroups) {
            rows.push(...pendingGroups);
        }
        return {
            rows,
            start,
            end,
            visitedTaskCount: taskIndex,
            selectedTaskCount: rows.reduce((count, row) => count + (row?.type === 'task' ? 1 : 0), 0),
        };
    }

    function __tmGrowViewRenderWindow(mode = '', totalInput = null) {
        const current = __tmGetViewRenderWindow(mode, totalInput);
        if (!current) return null;
        const nextLimit = Math.min(current.total, current.limit + current.grow);
        state.listRenderStep = current.initial;
        state.listRenderLimit = nextLimit;
        return {
            ...current,
            previousLimit: current.limit,
            limit: nextLimit,
            remaining: Math.max(0, current.total - nextLimit),
        };
    }
