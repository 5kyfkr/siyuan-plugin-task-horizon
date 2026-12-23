    async function init() {
        const bindShellEntrances = !(globalThis.__tmRuntimeHost?.getInfo?.()?.isDockHost ?? __tmIsDockHost());
        try { __tmBindUndoShortcut(); } catch (e) {}
        try { __tmBindTabEnterAutoRefresh(); } catch (e) {}
        try { __tmBindDockSidebarCurrentDocumentFollow(); } catch (e) {}
        try {
            __tmBindWakeReload();
        } catch (e) {
        }
        try { void globalThis.__tmScheduleRecurringNativeDoneResetSweep?.('startup'); } catch (e) {}
        if (bindShellEntrances) {
            try { __tmBindNativeDocCheckboxStatusSync(); } catch (e) {}
        }
        try { __tmBindNativeDocTaskContentSync(); } catch (e) {}
        try { __tmBindCalendarScheduleUpdated(); } catch (e) {}
        try { __tmInitPointsPenaltyRuntime?.(); } catch (e) {}
        if (bindShellEntrances) {
            try { __tmBindDocGroupMenuEntry(); } catch (e) {}
        }

        // 监听悬浮条修改任务事件
        try {
            if (__tmQuickbarTaskUpdateHandler) {
                try { globalThis.__tmRuntimeEvents?.off?.(window, 'tm-task-attr-updated', __tmQuickbarTaskUpdateHandler); } catch (e) {}
            }
            if (__tmQuickbarRelayStorageHandler) {
                try { globalThis.__tmRuntimeEvents?.off?.(window, 'storage', __tmQuickbarRelayStorageHandler); } catch (e) {}
            }
            __tmQuickbarTaskUpdateHandler = (e) => {
                if (!e || !e.detail || !e.detail.taskId) return;
                const taskId = String(e.detail.taskId || '').trim();
                if (!taskId) return;
                const requestedTaskId = String(e.detail.requestedTaskId || '').trim();
                const attrKey = String(e.detail.attrKey || '').trim();
                const attrValue = String(e.detail.value ?? '');
                const attrHostId = String(e.detail.attrHostId || '').trim();
                const localMutationEvent = e.detail.localMutation === true;
                const customFieldDef = __tmGetCustomFieldDefByAttrStorageKey(attrKey);
                const customFieldId = String(customFieldDef?.id || '').trim();
                const isCustomFieldAttr = !!customFieldId;
                try { __tmMirrorNativeDocTaskPriorityAttr(e.detail); } catch (e2) {}
                if (!localMutationEvent
                    && isCustomFieldAttr
                    && !(typeof __tmIsPluginVisibleNow === 'function' && __tmIsPluginVisibleNow())) {
                    state.__tmPendingCustomFieldFreshOpenAt = Date.now();
                    state.__tmPendingCustomFieldFreshTaskId = taskId;
                }
if (__tmIsVisibleDateAttrKey(attrKey)) {
                    __tmMarkVisibleDateFallbackTask(taskId);
                }
                let handledInline = false;
                if (localMutationEvent) {
                    // State and projection are already owned by MutationService.
                    // This event only notifies quickbar, calendar and reminder consumers.
                    handledInline = true;
                } else if (attrKey) {
                    handledInline = __tmChangeFeed.handleAttrUpdate(taskId, attrKey, attrValue, {
                        reason: 'quickbar-attr-update',
                    });
                    if (!handledInline) {
                        Promise.resolve(__tmResolveTaskIdFromAnyBlockId(taskId))
                            .then((resolvedTaskId) => {
                                const nextTaskId = String(resolvedTaskId || '').trim();
                                if (!nextTaskId || nextTaskId === taskId) {
return;
                                }
                                const resolvedHandledInline = !!__tmChangeFeed.handleAttrUpdate(nextTaskId, attrKey, attrValue, {
                                    reason: 'quickbar-attr-update',
                                });
                                handledInline = resolvedHandledInline || handledInline;
})
                            .catch((error) => {
return null;
                            });
                    }
                }
                const shouldDeferToAutoRefresh = !localMutationEvent
                    && __tmChangeFeed.shouldDeferToAutoRefresh(taskId, attrKey, attrValue);
                const shouldMarkDirty = !localMutationEvent && (!handledInline || shouldDeferToAutoRefresh);
if (shouldMarkDirty) {
                    __tmMarkQuickbarModifiedTask(taskId);
                }
                if (attrKey === 'bookmark') {
                    try { __tmClearReminderSnapshotCache(taskId); } catch (ex) {}
                    try { __tmSetTaskReminderMark(taskId, attrValue.includes('⏰')); } catch (ex) {}
                    try {
                        const liveModal = globalThis.__tmRuntimeState?.getModal?.() || state.modal;
                        if (globalThis.__tmRuntimeState?.hasLiveModal?.(liveModal) ?? (state.modal && document.body.contains(state.modal))) {
                            __tmApplyReminderTaskNameMarks(liveModal);
                        }
                    } catch (ex) {}
                    try { __tmRefreshReminderMarkForTask(taskId, 240); } catch (ex) {}
                } else if (
                    attrKey === 'custom-reminder'
                    || attrKey === 'custom-tomato-reminder'
                    || (typeof __tmResolveTaskMetaFieldByAttrKey === 'function'
                        && __tmResolveTaskMetaFieldByAttrKey(attrKey) === 'startDate')
                    || attrKey === __TM_TASK_REPEAT_RULE_ATTR
                    || attrKey === __TM_TASK_REPEAT_STATE_ATTR
                    || !attrKey
                ) {
                    try { __tmClearReminderSnapshotCache(taskId); } catch (ex) {}
                    try { __tmRefreshReminderMarkForTask(taskId, 240); } catch (ex) {}
                }
            };
            globalThis.__tmRuntimeEvents?.on?.(window, 'tm-task-attr-updated', __tmQuickbarTaskUpdateHandler);
            __tmQuickbarRelayStorageHandler = (e) => {
                const storageKey = String(e?.key || '').trim();
                if (!storageKey || !String(e?.newValue || '').trim()) return;
                try {
                    __tmConsumeQuickbarRelayStorageEntry(storageKey, e.newValue, 'storage');
                } catch (e2) {}
            };
            globalThis.__tmRuntimeEvents?.on?.(window, 'storage', __tmQuickbarRelayStorageHandler);
            try { __tmPollQuickbarRelayStorage(); } catch (e) {}
        } catch (e) {}

        // 检查是否有悬浮条修改的任务需要刷新（从 localStorage 恢复）
        try {
            __tmLoadQuickbarModifiedTasksFromStorage(true);
        } catch (ex) {}

        // 1. 先加载设置（包括文档ID）
        try {
            await __tmEnsureSettingsLoaded();
            try { globalThis['siyuan-plugin-task-horizon']?.scheduledEvents?.init?.(); } catch (e) {}
            try {
                if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.setSettingsStore === 'function') {
                    globalThis.__tmCalendar.setSettingsStore(SettingsStore);
                }
            } catch (e) {}
            try {
                const runtimeMobile = __tmIsRuntimeMobileClient();
                if (runtimeMobile && globalThis.__taskHorizonMobileColdStartPending === true) {
                    // requestIdleCallback's timeout isn't a delay. Give immediate opens priority.
                    if (['kanban', 'comboBoard'].includes(__tmGetConfiguredDefaultViewMode(true))) {
                        const timer = setTimeout(() => {
                            __tmIdleTaskTimeoutHandles.delete(timer);
                            if (!state.__tmOpenManagerInFlight && !state.modal?.isConnected) globalThis.__tmTaskSnapshotService?.warm?.();
                        }, 2200);
                        __tmIdleTaskTimeoutHandles.add(timer);
                    }
                } else {
                    globalThis.__tmTaskSnapshotService?.warm?.(runtimeMobile ? 2200 : 1800);
                    __tmScheduleWarmTaskIndexStore(runtimeMobile ? 2400 : 1200);
                }
                __tmScheduleWarmDocScopeCache(runtimeMobile ? 2600 : 1600);
            } catch (e) {}
            try { __tmScheduleIdleTask(() => WhiteboardStore.load(), 200); } catch (e) {}

            // 初始化状态
            state.selectedDocIds = SettingsStore.data.selectedDocIds;
            state.queryLimit = __TM_TASK_INDEX_QUERY_LIMIT;
            state.recursiveDocLimit = SettingsStore.data.recursiveDocLimit;
            __tmApplyGroupModeToRuntime(__tmGetEffectiveGroupModeValue());
            state.collapsedTaskIds = new Set(SettingsStore.data.collapsedTaskIds || []);
            state.collapsedGroups = new Set(SettingsStore.data.collapsedGroups || []);
            state.expandedCompletedGroups = new Set(SettingsStore.data.expandedCompletedGroups || []);
            state.__tmKanbanCollapsedColumnKeys = new Set(SettingsStore.data.kanbanCollapsedColumnKeys || []);
            const shortcutContext = typeof __tmShortcuts !== 'undefined' ? __tmShortcuts.context() : null;
            state.currentRule = shortcutContext ? shortcutContext.ruleId || null : SettingsStore.data.currentRule;
            state.columnWidths = SettingsStore.data.columnWidths;
            state.docTabsHidden = !!Storage.get('tm_doc_tabs_hidden', false);
            state.docTabsCollapsed = Storage.get('tm_doc_tabs_collapsed', true) !== false;

            // 加载筛选规则
            state.filterRules = await __tmEnsureFilterRulesLoaded();
        } catch (e) {
            console.error('[初始化] 加载设置失败:', e);
        }
        if (bindShellEntrances) {
            try { __tmBindDocTitleMarkers(); } catch (e) {}
        }

        try {
            if (__tmThemeModeObserver) {
                __tmThemeModeObserver.disconnect();
                __tmThemeModeObserver = null;
            }
            if (__tmThemeHeadObserver) {
                __tmThemeHeadObserver.disconnect();
                __tmThemeHeadObserver = null;
            }
            if (__tmThemeModeRefreshRaf) {
                try { cancelAnimationFrame(__tmThemeModeRefreshRaf); } catch (e) {}
                __tmThemeModeRefreshRaf = null;
            }
            __tmThemeAppearanceRefreshTimers.forEach(timer => clearTimeout(timer));
            __tmThemeAppearanceRefreshTimers.clear();
            if (__tmThemeStylesheetLoadHandler) {
                try { document.removeEventListener('load', __tmThemeStylesheetLoadHandler, true); } catch (e) {}
                __tmThemeStylesheetLoadHandler = null;
            }
            const readThemeAppearanceState = () => {
                const root = document.documentElement;
                return ['data-theme-mode', 'data-light-theme', 'data-dark-theme', 'data-mode', 'class']
                    .map(name => {
                        const value = String(root.getAttribute(name) || '');
                        return name === 'class' ? value.split(/\s+/).filter(Boolean).sort().join(' ') : value;
                    });
            };
            const themeStyleNodes = new WeakSet();
            const isThemeStylesheet = (target) => {
                if (!target) return false;
                const tag = String(target.tagName || '').toLowerCase();
                if (tag === 'style') {
                    if (themeStyleNodes.has(target)) return true;
                    // Follow palette definitions, not plugin styles that merely reference host tokens.
                    if (!/--b3-(?:theme-[\w-]+|border-color|menu-background|list-hover)\s*:/i.test(target.textContent || '')) return false;
                    themeStyleNodes.add(target);
                    return true;
                }
                if (tag !== 'link') return false;
                const id = String(target.id || '');
                const href = String(target.href || target.getAttribute?.('href') || '');
                return id === 'themeDefaultStyle'
                    || id === 'themeStyle'
                    || /\/appearance\/themes\/[^/]+\/theme\.css(?:[?#]|$)/i.test(href);
            };
            const readThemeStylesheetState = () => JSON.stringify(
                Array.from(document.head?.querySelectorAll('link, style') || [])
                    .filter(isThemeStylesheet)
                    .map(node => [node.href || node.textContent || '', node.media || '', !!node.disabled])
            );
            const readThemePaletteState = () => {
                if (typeof getComputedStyle !== 'function' || !SettingsStore.data.enableSiyuanThemeColors) return '';
                const css = getComputedStyle(document.body || document.documentElement);
                return JSON.stringify([
                    '--b3-theme-background', '--b3-menu-background', '--b3-theme-on-background',
                    '--b3-theme-surface', '--b3-theme-surface-light', '--b3-theme-on-surface',
                    '--b3-theme-on-surface-light', '--b3-list-hover', '--b3-theme-primary',
                    '--b3-border-color', '--b3-theme-error', '--b3-card-success-color',
                    '--b3-card-warning-color', '--b3-card-info-color'
                ].map(key => css.getPropertyValue(key).trim()));
            };
            let appliedThemeState = readThemeAppearanceState();
            let appliedThemeStylesheets = readThemeStylesheetState();
            let appliedThemePalette = readThemePaletteState();
            let forceThemeStylesheetRefresh = false;
            const refreshThemeAppearance = () => {
                __tmThemeModeRefreshRaf = null;
                const nextThemeState = readThemeAppearanceState();
                const forced = forceThemeStylesheetRefresh;
                forceThemeStylesheetRefresh = false;
                const sameThemeState = JSON.stringify(nextThemeState) === JSON.stringify(appliedThemeState);
                if (!forced && sameThemeState) return;
                const nextThemePalette = readThemePaletteState();
                if (sameThemeState && nextThemePalette && nextThemePalette === appliedThemePalette) {
                    appliedThemeStylesheets = readThemeStylesheetState();
                    return;
                }
                // Commit before applying CSS: a theme may rewrite the same root classes in response.
                appliedThemeState = nextThemeState;
                appliedThemeStylesheets = readThemeStylesheetState();
                appliedThemePalette = nextThemePalette;
                try { __tmClearThemeColorRuntimeCaches(); } catch (e) {}
                try { __tmApplyAppearanceThemeVars(); } catch (e) {}
                try { if (state.modal) render(); } catch (e) {}
                // CSSOM updates and delayed theme effects need not emit a DOM mutation or load.
                // Recheck only during this switch, and rebuild only if the host palette changed.
                if (typeof setTimeout === 'function') {
                    __tmThemeAppearanceRefreshTimers.forEach(timer => clearTimeout(timer));
                    __tmThemeAppearanceRefreshTimers.clear();
                    [32, 120, 500, 1200].forEach(delay => {
                        const timer = setTimeout(() => {
                            __tmThemeAppearanceRefreshTimers.delete(timer);
                            const palette = readThemePaletteState();
                            if (palette && palette !== appliedThemePalette) {
                                scheduleThemeAppearanceRefresh(true);
                            }
                        }, delay);
                        __tmThemeAppearanceRefreshTimers.add(timer);
                    });
                }
            };
            const scheduleThemeAppearanceRefresh = (force = false) => {
                forceThemeStylesheetRefresh ||= force;
                // MutationObserver also reports setAttribute/classList calls that leave the value unchanged.
                if (!forceThemeStylesheetRefresh
                    && JSON.stringify(readThemeAppearanceState()) === JSON.stringify(appliedThemeState)) {
                    return;
                }
                if (__tmThemeModeRefreshRaf) return;
                try {
                    __tmThemeModeRefreshRaf = requestAnimationFrame(refreshThemeAppearance);
                } catch (e) {
                    refreshThemeAppearance();
                }
            };
            __tmThemeModeObserver = new MutationObserver(() => scheduleThemeAppearanceRefresh());
            __tmThemeModeObserver.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['data-theme-mode', 'data-light-theme', 'data-dark-theme', 'data-mode', 'class']
            });
            __tmThemeStylesheetLoadHandler = (event) => {
                const target = event?.target;
                if (String(target?.tagName || '').toLowerCase() === 'link' && isThemeStylesheet(target)) {
                    scheduleThemeAppearanceRefresh(true);
                }
            };
            document.addEventListener('load', __tmThemeStylesheetLoadHandler, true);
            __tmThemeHeadObserver = new MutationObserver((records) => {
                const paletteChanged = records.some(record => isThemeStylesheet(record.target)
                    || isThemeStylesheet(record.target?.parentElement)
                    || Array.from(record.addedNodes || []).some(isThemeStylesheet)
                    || Array.from(record.removedNodes || []).some(isThemeStylesheet));
                if (paletteChanged && readThemeStylesheetState() !== appliedThemeStylesheets) {
                    scheduleThemeAppearanceRefresh(true);
                }
            });
            if (document.head) __tmThemeHeadObserver.observe(document.head, {
                childList: true, subtree: true, characterData: true,
                attributes: true, attributeFilter: ['href', 'media', 'disabled']
            });
        } catch (e) {}
        try { __tmApplyAppearanceThemeVars(); } catch (e) {}

        // 2. 获取所有文档列表
        try {
            if (Array.isArray(state.allDocuments) && state.allDocuments.length > 0) {
                __tmEnsureAllDocumentsLoaded(false).catch(() => null);
            } else {
                try { __tmScheduleIdleTask(() => __tmEnsureAllDocumentsLoaded(false), 200); } catch (e) {}
            }
        } catch (e) {
            console.error('[初始化] 加载文档列表失败:', e);
        }
        try {
            __tmScheduleIdleTask(() => {
                try {
                    const currentDocIds = Array.isArray(SettingsStore?.data?.selectedDocIds) ? SettingsStore.data.selectedDocIds : [];
                    __tmScheduleTaskIndexPrewarm({
                        currentDocIds,
                        currentGroupId: SettingsStore?.data?.currentGroupId || 'all',
                        delayMs: 240,
                    });
                } catch (e) {}
            }, 360);
        } catch (e) {}

        // 3. 创建浮动按钮 (已禁用)
        /*
        const fab = document.createElement('button');
        fab.className = 'tm-fab';
        fab.innerHTML = '📋 任务管理';
        fab.onclick = openManager;
        document.body.appendChild(fab);

        // 显示已选文档数量
        if (state.selectedDocIds.length > 0) {
            fab.title = `任务管理 (已选 ${state.selectedDocIds.length} 个文档)`;
        }
        */

        // 启动面包屑按钮观察者
        if (bindShellEntrances) {
            observeBreadcrumb();
        }
        try { __tmBootstrapCalendarBackgroundRefresh(0); } catch (e) {}
        try { __tmArmMobileCloseSyncDirtyTracker(); } catch (e) {}
        try { globalThis.__tmTaskCountBadge?.configure?.(); } catch (e) {}
    }

    async function __tmEnsureTabOpened(maxWaitMs = 1500) {
        if (typeof globalThis.__taskHorizonOpenTabView !== 'function') return;
        try {
            if (globalThis.__tmHost?.isMobileRuntime?.()) return;
        } catch (e) {}
        if (__tmIsRuntimeMobileClient()) return;
        __tmEnsureMount();
        // Removed aggressive openTabView call if mount exists, relying on findExistingModel logic instead

        try {
            const custom = __tmFindExistingTaskHorizonCustomModel();
            if (custom) {
                try {
                    const tab = custom.tab || custom;
                    if (tab && globalThis.__tmCompat?.switchTabLegacy?.(tab)) {
                    } else if (tab?.headElement?.click) {
                        tab.headElement.click();
                    }
                } catch (e2) {}
                try {
                    const el = await __tmWaitForTaskHorizonTabRoot(900) || custom.element;
                    if (el && document.body.contains(el)) {
                        try { globalThis.__taskHorizonTabElement = el; } catch (e3) {}
                        __tmSetMount(el);
                    }
                } catch (e2) {}
                return;
            }
        } catch (e) {}
        try {
            const existingTab = __tmFindExistingTaskManagerTab?.();
            if (existingTab) {
                try { __tmSwitchToTab(existingTab); } catch (e) {}
                try {
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                } catch (e) {}
                const best = await __tmWaitForTaskHorizonTabRoot(900);
                if (best && document.body.contains(best)) {
                    try { globalThis.__taskHorizonTabElement = best; } catch (e) {}
                    __tmSetMount(best);
                }
                return;
            }
        } catch (e) {}

        // 尝试查找并点击标签页标题 (Fallback)
        try {
            const headers = document.querySelectorAll('.layout-tab-bar__item');
            for (const h of headers) {
                if (__tmIsTaskHorizonTabHeaderEl(h)) {
                    h.click();

                    const resolved = await __tmWaitForTaskHorizonTabRoot(2000);
                    if (resolved && document.body.contains(resolved)) {
                        try { globalThis.__taskHorizonTabElement = resolved; } catch (e) {}
                        __tmSetMount(resolved);
                        return;
                    }
                    // 即使超时，只要找到了 header，我们也认为不需要新建，避免重复
                    return;
                }
            }
        } catch(e) {}

        if (__tmEnsureTabPromise) return __tmEnsureTabPromise;
        __tmEnsureTabPromise = (async () => {
            try {
                try { globalThis.__taskHorizonOpenTabView(); } catch (e) {}
                const resolved = await __tmWaitForTaskHorizonTabRoot(maxWaitMs);
                if (resolved && document.body.contains(resolved)) {
                    try { globalThis.__taskHorizonTabElement = resolved; } catch (e) {}
                    __tmSetMount(resolved);
                }
            } finally {
                __tmEnsureTabPromise = null;
            }
        })();
        return __tmEnsureTabPromise;
    }

    // 检查是否有任何分组包含文档（支持全部文档和自定义分组）
    async function checkAnyGroupHasDocs() {
        // 检查全部文档分组
        if (SettingsStore.data.selectedDocIds && SettingsStore.data.selectedDocIds.length > 0) {
            return true;
        }

        // 检查自定义分组
        const groups = SettingsStore.data.docGroups || [];
        for (const group of groups) {
            if ((group.docs && group.docs.length > 0) || String(group?.notebookId || '').trim()) {
                return true;
            }
        }

        return false;
    }

    // 查找已打开的任务管理器标签页
    function __tmFindExistingTaskManagerTab() {
        try {
            const custom = __tmFindExistingTaskHorizonCustomModel?.();
            if (custom?.tab) return custom.tab;
            if (custom?.headElement instanceof Element) return custom.headElement;
            if (custom) return custom;
        } catch (e) {}
        try {
            const tabId = String(globalThis.__taskHorizonCustomTabId || '').trim();
            if (!tabId) return null;
            return document.querySelector(`.layout-tab-bar [data-id="${tabId}"], .layout-tab-bar [data-key="${tabId}"]`);
        } catch (e) {}
        return null;
    }

    // 切换到指定标签页
    function __tmSwitchToTab(tab) {
        try {
            if (!(tab instanceof Element) && globalThis.__tmCompat?.switchTabLegacy?.(tab)) {
                return true;
            }
        } catch (e) {
        }
        try {
            const header = tab instanceof Element ? tab : (tab?.headElement instanceof Element ? tab.headElement : null);
            if (header) {
                try {
                    header.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                } catch (e) {
                    try { header.click(); } catch (e2) {}
                }
                return true;
            }
        } catch (e) {}
        try {
            if (typeof globalThis.__taskHorizonOpenTabView === 'function') {
                globalThis.__taskHorizonOpenTabView();
                return true;
            }
        } catch (e) {}
        return false;
    }

    function __tmReadCurrentViewMode() {
        try {
            return globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
        } catch (e) {}
        return String(state.viewMode || '').trim();
    }

    function __tmScheduleCalendarDefaultViewForCurrentHost(reason, options = {}) {
        try {
            const currentMode = String(__tmReadCurrentViewMode() || '').trim();
            if (currentMode !== 'calendar') {
                return false;
            }
            const api = globalThis.__tmCalendar;
            if (!api || typeof api.scheduleDefaultViewForCurrentHost !== 'function') {
                return false;
            }
            const scheduled = api.scheduleDefaultViewForCurrentHost({
                reason: String(reason || 'host-switch').trim() || 'host-switch',
                preserveCurrentView: options?.preserveCurrentView === true,
            }) === true;
            return scheduled;
        } catch (e) {}
        return false;
    }

    function __tmGetExpectedManagerRenderMode() {
        try {
            if (state.attachmentLibraryOpen) return 'attachments';
            if (state.homepageOpen) return 'home';
            return String(state.viewMode || 'list').trim() || 'list';
        } catch (e) {}
        return 'list';
    }

    function __tmReadManagerModalRenderMode(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : null;
        if (!modal) return '';
        try {
            const explicit = String(modal.getAttribute?.('data-tm-render-mode') || '').trim();
            if (explicit) return explicit;
        } catch (e) {}
        try {
            if (modal.querySelector?.('.tm-body.tm-body--list')) return 'list';
            if (modal.querySelector?.('.tm-body.tm-body--checklist')) return 'checklist';
            if (modal.querySelector?.('.tm-body.tm-body--timeline')) return 'timeline';
            if (modal.querySelector?.('.tm-body.tm-body--kanban')) return 'kanban';
            if (modal.querySelector?.('.tm-body.tm-body--calendar')) return 'calendar';
            if (modal.querySelector?.('.tm-body.tm-body--whiteboard')) return 'whiteboard';
        } catch (e) {}
        return '';
    }

    async function openManager(options) {
        const openOptions = (options && typeof options === 'object') ? options : {};
        const existingOpenGate = state.__tmOpenManagerInFlight;
        if (existingOpenGate?.active === true) {
            const waitOutStartupGate = openOptions.source === 'mobile-startup-auto-open'
                && state.__tmStartupOpenWaitingGate !== true;
            if (waitOutStartupGate) {
                // Adopting an in-flight open would let the cold-start auto-open report
                // success while the manager stays in another (possibly hidden) host,
                // so wait for it to settle and then open into the intended host.
                state.__tmStartupOpenWaitingGate = true;
                return Promise.resolve(existingOpenGate.promise)
                    .catch(() => undefined)
                    .then(() => {
                        state.__tmStartupOpenWaitingGate = false;
                        return openManager(openOptions);
                    });
            }
            return openOptions.awaitInitialLoad === true
                ? existingOpenGate.promise
                : undefined;
        }
        let resolveOpenGate = null;
        const openGatePromise = new Promise((resolve) => { resolveOpenGate = resolve; });
        const openGate = { active: true, promise: openGatePromise };
        state.__tmOpenManagerInFlight = openGate;
        const settleOpenGate = (value) => {
            if (!openGate.active) return;
            openGate.active = false;
            try { resolveOpenGate?.(value); } catch (e) {}
            if (state.__tmOpenManagerInFlight === openGate) state.__tmOpenManagerInFlight = null;
            // No configuration, failed read or empty load: don't leave a temporary
            // shell in place. A dismissed or superseded manager must stay gone.
            if (state.openToken === token && state.modal?.isConnected && state.modal.querySelector('[data-tm-opening-kanban]')) {
                try { render(); } catch (e) {}
            }
        };
        const awaitInitialLoad = openOptions.awaitInitialLoad === true;
        const mobileStartupOpen = openOptions.source === 'mobile-startup-auto-open';
        const token = globalThis.__tmRuntimeState?.nextOpenToken?.() ?? (() => {
            state.openToken = (Number(state.openToken) || 0) + 1;
            return Number(state.openToken) || 0;
        })();
        __tmMarkContextInteractionQuiet('open-manager', 2200);
        const runtimeMobile = globalThis.__tmRuntimeHost?.getInfo?.()?.runtimeMobileClient ?? __tmIsRuntimeMobileClient();
        const openSync = __tmCaptureLoadSync();
        const hardenMobileStartupLoad = mobileStartupOpen
            || (runtimeMobile && globalThis.__taskHorizonMobileColdStartPending === true);
        const markMobileStartupLoadSettled = () => {
            if (!hardenMobileStartupLoad) return;
            try {
                if (!(globalThis.__tmRuntimeState?.isCurrentOpenToken?.(token)
                    ?? token === (Number(state.openToken) || 0))) return;
                const loadedDocs = Array.isArray(state.__tmLoadedDocIdsForTasks)
                    && state.__tmLoadedDocIdsForTasks.length > 0;
                const hasTasks = typeof __tmHasTaskDataReadyForUi === 'function'
                    && __tmHasTaskDataReadyForUi();
                if (loadedDocs || hasTasks) globalThis.__taskHorizonMobileColdStartPending = false;
            } catch (e) {}
        };
        try { __tmListenPinnedChanged(); } catch (e) {}
        let reusedExistingModal = false;
        let desktopOverlayActive = false;
        const fromTaskHorizonMount = !!(options && options.fromTaskHorizonMount);
        // 先按本地设置选宿主以保留默认页签的首屏速度，设置载入后再按最终值校正。
        const desktopOverlayAllowed = () => !runtimeMobile
            && !(fromTaskHorizonMount && __tmIsDockHost())
            && typeof __tmIsDesktopOverlayEnabled === 'function'
            && __tmIsDesktopOverlayEnabled();
        const desktopOverlayPreferred = desktopOverlayAllowed();
        const shouldEnsureDesktopTab = !!(options && options.forceOpenTab) || !runtimeMobile;
        if (shouldEnsureDesktopTab) {
            if (!options || !options.skipEnsureTabOpened) {
                if (desktopOverlayPreferred) {
                    // Dock 打开主界面入口时先切到悬浮宿主，后续会话恢复才按桌面主界面而不是 Dock 取值。
                    if (__tmIsDockHost()) {
                        desktopOverlayActive = true;
                        __tmActivateDesktopOverlayHost();
                    }
                } else {
                    await __tmEnsureTabOpened();
                }
            } else {
                __tmEnsureMount();
            }
            if (!desktopOverlayPreferred) {
                try {
                    setTimeout(() => { try { __tmPatchTaskHorizonTabIcon(); } catch (e) {} }, 0);
                    setTimeout(() => { try { __tmPatchTaskHorizonTabIcon(); } catch (e) {} }, 250);
                    setTimeout(() => { try { __tmPatchTaskHorizonTabIcon(); } catch (e) {} }, 900);
                } catch (e) {}
            }
        }
        const currentOpen = () => state.openToken === token && openGate.active;
        let restoredShortcut = false;
        try {
            try {
                await __tmReadViewSettings();
            } catch (error) {
                if (!openSync.overlapped()) throw error;
                if (!await __tmWaitForLoadSync(currentOpen)) {
                    settleOpenGate(false);
                    return false;
                }
                await __tmReadViewSettings();
            }
            if (!currentOpen()) return false;
            if (typeof __tmShortcuts !== 'undefined') restoredShortcut = await __tmShortcuts.restoreSession({ isCurrent: currentOpen });
        } catch (error) {
            settleOpenGate(false);
            throw error;
        } finally {
            if (!currentOpen()) settleOpenGate(false);
        }
        if (!currentOpen()) return false;
        const desktopOverlayWanted = desktopOverlayAllowed();
        if (desktopOverlayWanted) {
            if (!desktopOverlayActive) __tmActivateDesktopOverlayHost();
            desktopOverlayActive = true;
        } else if (shouldEnsureDesktopTab && desktopOverlayPreferred && (!options || !options.skipEnsureTabOpened)) {
            desktopOverlayActive = false;
            await __tmEnsureTabOpened();
            try {
                setTimeout(() => { try { __tmPatchTaskHorizonTabIcon(); } catch (e) {} }, 0);
                setTimeout(() => { try { __tmPatchTaskHorizonTabIcon(); } catch (e) {} }, 250);
                setTimeout(() => { try { __tmPatchTaskHorizonTabIcon(); } catch (e) {} }, 900);
            } catch (e) {}
        }
        if (!currentOpen()) {
            settleOpenGate(false);
            return false;
        }
        const existingModalBeforeOpen = state.modal instanceof HTMLElement ? state.modal : null;
        let forceRenderForHostHandoff = false;
        try {
            const allow = new Set(['list', 'checklist', 'timeline', 'kanban', 'calendar', 'whiteboard', 'comboBoard']);
            const isMobileDevice = __tmIsMobileDevice();
            const preserve = restoredShortcut || !!(options && options.preserveViewMode);
            const current = globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
            const preserveByHostHandoff = state.__tmPreserveViewModeOnNextOpen === true;
            forceRenderForHostHandoff = preserveByHostHandoff;
            const hasLiveManagerView = state.viewModeInitialized === true
                || !!(state.modal && document.body.contains(state.modal))
                || preserveByHostHandoff;
            let nextViewMode = '';
            if (preserve && hasLiveManagerView && allow.has(current)) {
                nextViewMode = __tmGetSafeViewMode(current);
            } else {
                nextViewMode = __tmGetConfiguredDefaultViewMode(isMobileDevice);
            }
            state.viewMode = nextViewMode;
            state.viewModeInitialized = true;
            state.__tmPreserveViewModeOnNextOpen = false;
        } catch (e) {
            try { state.__tmPreserveViewModeOnNextOpen = false; } catch (e2) {}
            state.viewMode = 'list';
            state.viewModeInitialized = true;
        }
        __tmApplyCompletedVisibilityToRuntime();
        if (mobileStartupOpen && runtimeMobile) {
            // The mobile Dock (side panel) can claim the mount while this cold-start
            // open still waits for the first task load. Startup auto-open must always
            // land in the full-screen host, otherwise the manager renders into the
            // side panel and the auto-open looks broken.
            try { __tmSetMount(null); } catch (e) {}
            try { globalThis.__taskHorizonTabElement = null; } catch (e2) {}
        }
        // 仅在必要时重渲染，避免页签切换返回时闪烁和滚动位置丢失
        let profileRequiresTaskReload = false;
        let fullscreenCloseProjectionReady = false;
        try {
            if (!forceRenderForHostHandoff) {
                try { __tmTryReattachExistingModalToMount(__tmMountEl || document.body); } catch (e) {}
            }
            const modalEl = state.modal;
            const currentMount = __tmMountEl || document.body;
            try { __tmPruneMountedManagerShells(currentMount, modalEl instanceof HTMLElement ? modalEl : null); } catch (e) {}
            const mounted = !!(modalEl && modalEl instanceof HTMLElement && document.body.contains(modalEl));
            const inCurrentMount = !!(currentMount && modalEl && modalEl.parentElement === currentMount);
            reusedExistingModal = !forceRenderForHostHandoff && mounted && inCurrentMount;
            const renderedMode = __tmReadManagerModalRenderMode(modalEl);
            const expectedRenderMode = __tmGetExpectedManagerRenderMode();
            if (reusedExistingModal && renderedMode && expectedRenderMode && renderedMode !== expectedRenderMode) {
                reusedExistingModal = false;
            }
            if (reusedExistingModal) {
                try { __tmScheduleCalendarDefaultViewForCurrentHost('open-manager-reuse-host', { preserveCurrentView: true }); } catch (e) {}
            }
            if (!reusedExistingModal) {
                try {
                    state.activeDocId = String(state.activeDocId || 'all').trim() || 'all';
                    const appliedProfile = await __tmApplyCurrentContextViewProfile({
                        applyDefaultViewMode: !forceRenderForHostHandoff,
                    });
                    profileRequiresTaskReload = appliedProfile?.customFieldReloadNeeded === true || appliedProfile?.headingContextReloadNeeded === true;
                } catch (e) { profileRequiresTaskReload = true; }
                __tmApplyCompletedVisibilityToRuntime();
                try {
                    // Closing removes the mobile shell but retains task data.
                    // Apply the restored context before its first visible render.
                    // Filtering an empty tree would discard the selected document before the read.
                    if (runtimeMobile && !__tmIsDockHost() && !existingModalBeforeOpen && !profileRequiresTaskReload
                        && __tmHasTaskDataReadyForUi()) {
                        __tmRecomputeTaskProjection({ reason: 'fullscreen-close-reuse' });
                        fullscreenCloseProjectionReady = true;
                    }
                    if (runtimeMobile && !__tmIsDockHost() && ['kanban', 'comboBoard'].includes(__tmGetExpectedManagerRenderMode())
                        && !__tmHasTaskDataReadyForUi()) {
                        globalThis.__tmTaskSnapshotService?.warm?.(0);
                    }
                    render();
                } catch (e) {
                    console.error('[OpenManager] Render failed:', e);
                }
            }
        } catch (e) {
            try { render(); } catch (e2) {
                console.error('[OpenManager] Render failed:', e2);
            }
        }
        if (desktopOverlayActive) {
            try { __tmCloseDesktopTaskTabsSoon(); } catch (e) {}
            try { __tmNotifyDesktopOverlayLifecycle('overlay-rendered'); } catch (e) {}
        }
        const hasPendingLocalTaskWritesForOpen = () => {
            try {
                const deleted = state.pendingDeletedTasks;
                if (deleted instanceof Set && deleted.size > 0) return true;
                if (deleted && typeof deleted === 'object' && Object.keys(deleted).some((id) => !!String(id || '').trim())) return true;
            } catch (e) {}
            try {
                if (typeof __tmHasPendingQueuedOps === 'function' && __tmHasPendingQueuedOps()) return true;
            } catch (e) {}
            try {
                return !!globalThis.__tmTaskMutations?.hasPending?.();
            } catch (e) {}
            return false;
        };

        let hasDataReadyForSoftReuse0 = false;
        try {
            const treeReady = Array.isArray(state.taskTree) && state.taskTree.length > 0;
            const flatReady = state.flatTasks && Object.keys(state.flatTasks).length > 0;
            hasDataReadyForSoftReuse0 = !!(treeReady || flatReady);
        } catch (e) {
            hasDataReadyForSoftReuse0 = false;
        }
        const quickbarDirty0 = __tmHasQuickbarModificationsSync();
        const hasPendingLocalTaskWrites0 = hasPendingLocalTaskWritesForOpen();
        const forceShellRenderOnOpen = !!state.__tmForceShellRenderOnOpen;
        state.__tmForceShellRenderOnOpen = false;
        const shouldShowInlineLoading = !state.wasHidden
            && !(options && options.skipLoadingHint)
            && !(options && options.skipEnsureTabOpened)
            && !(reusedExistingModal && hasDataReadyForSoftReuse0 && !quickbarDirty0 && !hasPendingLocalTaskWrites0 && !forceShellRenderOnOpen);
        state.wasHidden = false;
        const showMobileKanbanSkeleton = runtimeMobile && shouldShowInlineLoading
            && !hasDataReadyForSoftReuse0
            && !state.homepageOpen && !state.attachmentLibraryOpen
            && ['kanban', 'comboBoard'].includes(String(state.viewMode || '').trim());
        if (showMobileKanbanSkeleton) {
            // The opening shell is intentionally empty. Reveal its skeleton on
            // the first mount instead of waiting 140 ms (during which a white
            // page would flash before the loader adds the overlay).
            __tmSetInlineLoading(true, { token, styleKind: 'skeleton', delayMs: 0 });
        }

        if (hardenMobileStartupLoad) {
            const readyDeadline = Date.now() + 10000;
            while (globalThis?.siyuan?.isReady !== true && Date.now() < readyDeadline) {
                if (!(globalThis.__tmRuntimeState?.isCurrentOpenToken?.(token) ?? token === (Number(state.openToken) || 0))) {
                    if (showMobileKanbanSkeleton && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false);
                    settleOpenGate(false);
                    return false;
                }
                try { await new Promise((resolve) => setTimeout(resolve, 80)); } catch (e) {}
            }
            try { await __tmRefreshNotebookCache(true); } catch (e) {}
        } else {
            try { __tmRefreshNotebookCache().catch(() => null); } catch (e) {}
        }
        try {
            if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.setSettingsStore === 'function') {
                globalThis.__tmCalendar.setSettingsStore(SettingsStore);
            }
        } catch (e) {}
        try {
            const ids = Array.isArray(SettingsStore.data.kanbanCollapsedTaskIds) ? SettingsStore.data.kanbanCollapsedTaskIds : [];
            state.__tmKanbanCollapsedIds = new Set(ids.map(x => String(x || '').trim()).filter(Boolean));
            const colKeys = Array.isArray(SettingsStore.data.kanbanCollapsedColumnKeys) ? SettingsStore.data.kanbanCollapsedColumnKeys : [];
            state.__tmKanbanCollapsedColumnKeys = new Set(colKeys.map(x => String(x || '').trim()).filter(Boolean));
        } catch (e) {
            state.__tmKanbanCollapsedIds = new Set();
            state.__tmKanbanCollapsedColumnKeys = new Set();
        }
        if (SettingsStore.data.enableTomatoIntegration) {
            try { __tmHookTomatoTimer(); } catch (e) {}
            try { __tmListenTomatoAssociationCleared(); } catch (e) {}
        }
        state.selectedDocIds = SettingsStore.data.selectedDocIds;

        try {
            if (typeof __tmPromptInitialNotebookGroupImportIfNeeded === 'function') {
                await __tmPromptInitialNotebookGroupImportIfNeeded();
            }
        } catch (e) {}

        // 检查是否至少有一个分组包含文档
        const hasDocs = await checkAnyGroupHasDocs();
        if (!hasDocs) {
            if (showMobileKanbanSkeleton && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false);
            hint(__tmT("task.addDocumentsToDisplayInTheSettingsFirst"), 'warning');
            const activeModal = globalThis.__tmRuntimeState?.getModal?.() || state.modal;
            if (activeModal && (globalThis.__tmRuntimeState?.isCurrentOpenToken?.(token) ?? token === (Number(state.openToken) || 0))) showSettings();
            settleOpenGate(false);
            return;
        }

        if (!(globalThis.__tmRuntimeState?.getModal?.() || state.modal)
            || !(globalThis.__tmRuntimeState?.isCurrentOpenToken?.(token) ?? token === (Number(state.openToken) || 0))) {
            if (showMobileKanbanSkeleton && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false);
            settleOpenGate(false);
            return;
        }
        try {
            await new Promise(resolve => {
                requestAnimationFrame(() => requestAnimationFrame(resolve));
            });
        } catch (e) {}
        __tmWakeSemanticDatePromptsOnPluginEnter();
        const hasDataReadyForSoftReuse = (() => {
            try {
                const treeReady = Array.isArray(state.taskTree) && state.taskTree.length > 0;
                const flatReady = state.flatTasks && Object.keys(state.flatTasks).length > 0;
                return !!(treeReady || flatReady);
            } catch (e) {
                return false;
            }
        })();
        const quickbarDirty = __tmHasQuickbarModificationsSync();
        const hasPendingAutoRefreshDirty = (() => {
            try {
                return typeof __tmHasAutoRefreshPendingSync === 'function'
                    ? __tmHasAutoRefreshPendingSync()
                    : false;
            } catch (e) {
                return false;
            }
        })();
        const hasPendingHiddenCustomFieldFreshOpen = Number(state.__tmPendingCustomFieldFreshOpenAt || 0) > 0;
        const hadBoardPreview = !!state.__tmBoardSnapshotPreview;
        const shouldForceFreshOpenLoad = quickbarDirty || hasPendingAutoRefreshDirty || hasPendingHiddenCustomFieldFreshOpen || hadBoardPreview;
        const hasPendingLocalTaskWrites = hasPendingLocalTaskWritesForOpen();
        const canSkipRenderOnReuse = reusedExistingModal
            && !hadBoardPreview
            && hasDataReadyForSoftReuse
            && !quickbarDirty
            && !hasPendingLocalTaskWrites
            && !forceShellRenderOnOpen;
        const canReuseMobileFullscreenData = runtimeMobile
            && !__tmIsDockHost()
            && (reusedExistingModal || fullscreenCloseProjectionReady)
            && hasDataReadyForSoftReuse
            && !hardenMobileStartupLoad
            && !shouldForceFreshOpenLoad
            && !profileRequiresTaskReload
            && !hasPendingLocalTaskWrites
            && !forceShellRenderOnOpen;
        if (canReuseMobileFullscreenData) {
            settleOpenGate(true);
            return awaitInitialLoad ? true : undefined;
        }
        const runtimeMobileFastPath = globalThis.__tmRuntimeHost?.getInfo?.()?.runtimeMobileClient ?? __tmIsRuntimeMobileClient();
        const warmDelayMs = runtimeMobileFastPath ? 1500 : 240;
        // Idle timeouts are deadlines, not delays: callbacks can run during
        // the first SQL await. Cold opens request only the files they need.
        const warmTaskStores = () => {
            try { globalThis.__tmTaskSnapshotService?.warm?.(warmDelayMs); } catch (e) {}
            try { __tmScheduleWarmTaskIndexStore(warmDelayMs); } catch (e) {}
        };
        if (!hardenMobileStartupLoad) warmTaskStores();
        if (canSkipRenderOnReuse) {
            try { __tmScheduleReminderTaskNameMarksRefresh(state.modal, true); } catch (e) {}
            try {
                if ((globalThis.__tmRuntimeState?.isViewMode?.('calendar') ?? String(state.viewMode || '').trim() === 'calendar')
                    && (globalThis.__tmCalendar?.requestRefresh || globalThis.__tmCalendar?.refreshInPlace)) {
                    __tmRequestCalendarRefresh({
                        reason: 'open-manager-soft-reuse-layout',
                        main: true,
                        side: true,
                        flushTaskPanel: true,
                        layoutOnly: true,
                        hard: false,
                    }, { layoutOnly: true, hard: false });
                }
            } catch (e) {}
            const softReuseLoadPromise = loadSelectedDocuments({
                skipRender: true,
                preferFastFirstPaint: false,
                showInlineLoading: false,
                waitNotebookCache: hardenMobileStartupLoad,
                waitForDocScopeResolve: hardenMobileStartupLoad,
                retryEmptyDocScope: hardenMobileStartupLoad,
                emptyDocScopeRetryCount: 3,
                source: 'openManager-soft-reuse',
            }).then((loadResult) => {
                if (hardenMobileStartupLoad && loadResult === false) {
                    settleOpenGate(false);
                    return false;
                }
                markMobileStartupLoadSettled();
                if (!(globalThis.__tmRuntimeState?.isCurrentOpenToken?.(token) ?? token === (Number(state.openToken) || 0))) {
                    settleOpenGate(false);
                    return;
                }
                try {
                    __tmRefreshMainViewInPlace({
                        withFilters: false,
                        reason: 'open-manager-soft-reuse-after-load',
                    });
                } catch (e) {
                    try { render(); } catch (e2) {}
                }
                try {
                    if ((globalThis.__tmRuntimeState?.isViewMode?.('calendar') ?? String(state.viewMode || '').trim() === 'calendar')
                        && (globalThis.__tmCalendar?.requestRefresh || globalThis.__tmCalendar?.refreshInPlace)) {
                        __tmRequestCalendarRefresh({
                            reason: 'open-manager-soft-reuse-after-load',
                            main: true,
                            side: true,
                            flushTaskPanel: true,
                            hard: false,
                        }, { hard: false });
                    }
                } catch (e) {}
                settleOpenGate(loadResult !== false);
                return loadResult !== false;
            }).catch((e) => {
                settleOpenGate(false);
                if (awaitInitialLoad) {
                    try { hint(__tmT("task.failedToLoad", { value1: e?.message || e }), 'error'); } catch (e2) {}
                    return false;
                }
                return null;
            });
            if (awaitInitialLoad) return await softReuseLoadPromise;
            return;
        }
        if (quickbarDirty) {
            __tmClearQuickbarModifications();
            try { await new Promise(resolve => setTimeout(resolve, 200)); } catch (e) {}
            try { window.__tmCalendarAllTasksCache = null; } catch (e) {}
        }
        // A manual first open can happen after SiYuan is ready. It still has no
        // confirmed projection, even if a background warmup loaded both files.
        const retryInitialDocScope = hardenMobileStartupLoad || !hasDataReadyForSoftReuse;
        const coldOpen = hardenMobileStartupLoad || (runtimeMobile && !hasDataReadyForSoftReuse
            && state.activeDocId === 'all' && __tmSupportsDocSessionRead(state.viewMode));
        const forceFreshOpenLoad = coldOpen || shouldForceFreshOpenLoad;
        const verifyColdIndex = coldOpen && runtimeMobile && !shouldForceFreshOpenLoad
            && !hasPendingLocalTaskWrites && !openSync.overlapped();
        const initialLoadPromise = loadSelectedDocuments({
            skipRender: canSkipRenderOnReuse,
            boardSnapshotFirstPaint: runtimeMobile && !shouldForceFreshOpenLoad && !hasPendingLocalTaskWrites,
            preferFastFirstPaint: !canSkipRenderOnReuse && !forceFreshOpenLoad,
            verifyColdIndex,
            forceFreshTasks: forceFreshOpenLoad && !verifyColdIndex,
            skipSnapshotFirstPaint: forceFreshOpenLoad,
            snapshotFirstPaintCachedOnly: false,
            taskIndexFirstPaintCachedOnly: false,
            skipTaskIndexFirstPaint: forceFreshOpenLoad && !verifyColdIndex,
            skipTaskIndexWarmup: hardenMobileStartupLoad,
            skipSessionRestoreFirstPaint: forceFreshOpenLoad,
            skipDocSessionRestoreFirstPaint: forceFreshOpenLoad,
            allowPartialTaskIndexFirstPaint: false,
            refreshAfterTaskIndexFirstPaint: false,
            skipFullLoadAfterFastFirstPaint: forceFreshOpenLoad ? false : true,
            showInlineLoading: shouldShowInlineLoading,
            loadingStyleKind: canSkipRenderOnReuse ? 'topbar' : 'skeleton',
            loadingDelayMs: canSkipRenderOnReuse ? undefined : (showMobileKanbanSkeleton ? 0 : 900),
            waitNotebookCache: hardenMobileStartupLoad,
            waitForDocScopeResolve: hardenMobileStartupLoad,
            retryEmptyDocScope: retryInitialDocScope,
            emptyDocScopeRetryCount: 3,
            source: mobileStartupOpen ? 'mobile-startup-auto-open' : 'openManager',
        }).then((loadResult) => {
            if (hardenMobileStartupLoad && loadResult === false) {
                settleOpenGate(false);
                return false;
            }
            markMobileStartupLoadSettled();
            if (hardenMobileStartupLoad && state.openToken === token && !state.__tmBoardSnapshotPreview) {
                __tmScheduleAfterNextPaint(warmTaskStores);
            }
            if (forceFreshOpenLoad) {
                try { state.__tmPendingCustomFieldFreshOpenAt = 0; } catch (e) {}
                try { state.__tmPendingCustomFieldFreshTaskId = ''; } catch (e) {}
            }
            if (canSkipRenderOnReuse) {
                try {
                    if ((globalThis.__tmRuntimeState?.isViewMode?.('calendar') ?? String(state.viewMode || '').trim() === 'calendar')
                        && (globalThis.__tmCalendar?.requestRefresh || globalThis.__tmCalendar?.refreshInPlace)) {
                        __tmRequestCalendarRefresh({
                            reason: 'open-manager-soft-reuse-after-load',
                            main: true,
                            side: true,
                            flushTaskPanel: true,
                            layoutOnly: true,
                            hard: false,
                        }, { layoutOnly: true, hard: false });
                    }
                } catch (e) {}
            }
            settleOpenGate(loadResult !== false);
            return loadResult !== false;
        }).catch(e => {
            try {
                if (Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false);
            } catch (e2) {}
            if (forceFreshOpenLoad) {
                try { state.__tmPendingCustomFieldFreshOpenAt = Date.now(); } catch (e2) {}
            }
            hint(__tmT("task.failedToLoad2", { message: e.message }), 'error');
            settleOpenGate(false);
            return false;
        });
        if (awaitInitialLoad) return await initialLoadPromise;
    }

    // ... 保留原有的 loadSelectedDocuments 和其他函数 ...

    // 插件卸载清理
    function __tmCleanup() {
        try { __tmPublicApiRuntime.cleanup(); } catch (e) {}
        try { __tmCleanupKanbanLaneAppearance(); } catch (e) {}
        try {
            if (state.__tmCalendarTopbarSyncTimer) clearTimeout(state.__tmCalendarTopbarSyncTimer);
            state.__tmCalendarTopbarSyncTimer = null;
        } catch (e) {}
        try { window.removeEventListener(__TM_SIYUAN_SYNC_STATUS_EVENT, __tmSiyuanSyncStatusHandler); } catch (e) {}
        try {
            const pendingMutations = globalThis.__tmTaskMutations?.pendingRefs?.({ limit: 20 }) || [];
            if (pendingMutations.length > 0) {
                console.warn('[task-horizon] mutation-pending-on-unload', {
                    count: pendingMutations.length,
                    mutations: pendingMutations,
                });
            }
        } catch (e) {}
        try { __tmShortcutSidebar.dispose();__tmShortcuts.clearContext({ preserveSession: true }); } catch (e) {}
        try { __tmMarkRuntimeCleanupRequested?.(); } catch (e) {}
        try { __tmCleanupAgentMcpStartupSync?.(); } catch (e) {}
        try { __tmDisposeDocTabsRuntime?.(state.modal, { clearHoverTimer: true }); } catch (e) {}
        try { globalThis['siyuan-plugin-task-horizon']?.scheduledEvents?.dispose?.(); } catch (e) {}
        try { __tmCancelBackgroundStorageTimers?.(); } catch (e) {}
        try { globalThis.__tmDisposeRecurringNativeDoneResetSweep?.(); } catch (e) {}
        try { __tmCleanupTaskTitleBlockRefJumpDelegation?.(); } catch (e) {}
        try { __tmCleanupChecklistSheetSuppressClick?.(); } catch (e) {}
        try { globalThis.__tmFocusStatisticsService?.dispose?.(); } catch (e) {}
        try { globalThis.__tmTaskCountBadge?.dispose?.(); } catch (e) {}
        try { globalThis.__tmDisposeTaskDetailRuntime?.(); } catch (e) {}
        try { delete globalThis.__tmFocusStatisticsService; } catch (e) {}
        try { delete globalThis.__tmDisposeTaskDetailRoot; } catch (e) {}
        try { delete globalThis.__tmDisposeTaskDetailRuntime; } catch (e) {}
        try { globalThis.__tmHomepage?.unmount?.(); } catch (e) {}
        try {
            if (__tmModalStackEscHandler) {
                if (typeof __tmUnbindModalStackEscHandler === 'function') {
                    __tmUnbindModalStackEscHandler(__tmModalStackEscHandler);
                } else {
                    try { globalThis.__tmRuntimeEvents?.off?.(document, 'keydown', __tmModalStackEscHandler, true); } catch (e2) {}
                    try { document.removeEventListener('keydown', __tmModalStackEscHandler, true); } catch (e2) {}
                }
                __tmModalStackEscHandler = null;
            }
        } catch (e) {}
        try {
            if (__tmVisibilityHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'visibilitychange', __tmVisibilityHandler);
                if (__tmVisibilityNativeFallbackBound) {
                    try { document.removeEventListener('visibilitychange', __tmVisibilityHandler); } catch (e2) {}
                }
                __tmVisibilityHandler = null;
            }
            __tmVisibilityNativeFallbackBound = false;
        } catch (e) {}
        try {
            if (__tmVisibleResumeSyncCancel) __tmVisibleResumeSyncCancel();
        } catch (e) {}
        try {
            if (__tmVisibleResumeSyncTimer) {
                clearTimeout(__tmVisibleResumeSyncTimer);
                __tmVisibleResumeSyncTimer = null;
            }
            if (__tmVisibleResumeIdleHandle) {
                if (__tmVisibleResumeIdleHandleKind === 'idle' && typeof cancelIdleCallback === 'function') {
                    cancelIdleCallback(__tmVisibleResumeIdleHandle);
                } else {
                    clearTimeout(__tmVisibleResumeIdleHandle);
                }
                __tmVisibleResumeIdleHandle = null;
                __tmVisibleResumeIdleHandleKind = '';
            }
        } catch (e) {}
        try {
            if (__tmFocusHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'focus', __tmFocusHandler);
                if (__tmFocusNativeFallbackBound) {
                    try { window.removeEventListener('focus', __tmFocusHandler); } catch (e2) {}
                }
                __tmFocusHandler = null;
            }
            __tmFocusNativeFallbackBound = false;
        } catch (e) {}
        try {
            if (__tmBlurHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'blur', __tmBlurHandler);
                if (__tmBlurNativeFallbackBound) {
                    try { window.removeEventListener('blur', __tmBlurHandler); } catch (e2) {}
                }
                __tmBlurHandler = null;
            }
            __tmBlurNativeFallbackBound = false;
        } catch (e) {}
        try {
            if (__tmGlobalClickHandler) {
                try { window.removeEventListener('click', __tmGlobalClickHandler); } catch (e2) {}
                globalThis.__tmRuntimeEvents?.off?.(window, 'click', __tmGlobalClickHandler);
                __tmGlobalClickHandler = null;
            }
        } catch (e) {}
        try {
            if (state.__tmTimelineGroupRangeTouchOpenHandler) {
                document.removeEventListener('touchend', state.__tmTimelineGroupRangeTouchOpenHandler, true);
                state.__tmTimelineGroupRangeTouchOpenHandler = null;
            }
            state.__tmTimelineGroupRangeTouchOpenBound = false;
        } catch (e) {}
        try {
            state.__settingsUnstack?.();
            state.__settingsUnstack = null;
        } catch (e) {}
        try {
            globalThis.__tmRuntimeEvents?.off?.(document, 'pointerdown', __tmRememberFocusedProtyleOnPointerDown, true);
            globalThis.__tmRuntimeEvents?.off?.(document, 'focusin', __tmRememberFocusedProtyleOnFocusIn, true);
            __tmLastFocusedProtyle = null;
        } catch (e) {}
        try {
            if (__tmQuickbarTaskUpdateHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tm-task-attr-updated', __tmQuickbarTaskUpdateHandler);
                __tmQuickbarTaskUpdateHandler = null;
            }
            if (__tmQuickbarRelayStorageHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'storage', __tmQuickbarRelayStorageHandler);
                __tmQuickbarRelayStorageHandler = null;
            }
            if (__tmQuickbarSilentRefreshTimer) {
                clearTimeout(__tmQuickbarSilentRefreshTimer);
                __tmQuickbarSilentRefreshTimer = null;
            }
            __tmQuickbarRelayLastTokenByKey.clear();
        } catch (e) {}
        try { __tmDestroyDocTitleMarkers(); } catch (e) {}
        try { __tmDestroyDockSidebarCurrentDocumentFollow(); } catch (e) {}
        try {
            if (__tmNativeDocTaskContentInputHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'input', __tmNativeDocTaskContentInputHandler, true);
                globalThis.__tmRuntimeEvents?.off?.(document, 'compositionend', __tmNativeDocTaskContentInputHandler, true);
                globalThis.__tmRuntimeEvents?.off?.(document, 'focusout', __tmNativeDocTaskContentInputHandler, true);
                __tmNativeDocTaskContentInputHandler = null;
            }
            __tmNativeDocTaskContentSyncTimers.forEach((entry) => {
                try { if (entry?.timer) clearTimeout(entry.timer); } catch (e2) {}
            });
            __tmNativeDocTaskContentSyncTimers.clear();
        } catch (e) {}
        try {
            if (__tmNativeDocCheckboxSyncClickHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'click', __tmNativeDocCheckboxSyncClickHandler, true);
                globalThis.__tmRuntimeEvents?.off?.(document, 'pointerup', __tmNativeDocCheckboxSyncClickHandler, true);
                globalThis.__tmRuntimeEvents?.off?.(document, 'keydown', __tmNativeDocCheckboxSyncClickHandler, true);
                globalThis.__tmRuntimeEvents?.off?.(document, 'contextmenu', __tmNativeDocCheckboxSyncClickHandler, true);
                __tmNativeDocCheckboxSyncClickHandler = null;
            }
            if (__tmNativeDocCheckboxSyncObserver) {
                __tmNativeDocCheckboxSyncObserver.disconnect();
                __tmNativeDocCheckboxSyncObserver = null;
            }
            __tmNativeDocCheckboxObserverRoots.clear();
            __tmNativeDocProtyleEventBuses.forEach((bus) => {
                if (__tmNativeDocProtyleLoadedHandler) {
                    ['loaded-protyle-static', 'loaded-protyle-dynamic', 'switch-protyle'].forEach((name) => {
                        globalThis.__tmRuntimeEvents?.offEventBus?.(name, __tmNativeDocProtyleLoadedHandler, bus);
                    });
                }
                if (__tmNativeDocProtyleDestroyedHandler) {
                    globalThis.__tmRuntimeEvents?.offEventBus?.('destroy-protyle', __tmNativeDocProtyleDestroyedHandler, bus);
                }
            });
            __tmNativeDocProtyleLoadedHandler = null;
            __tmNativeDocProtyleDestroyedHandler = null;
            __tmNativeDocProtyleEventBuses = [];
            if (__tmNativeDocCheckboxBatchTimer) {
                try { clearTimeout(__tmNativeDocCheckboxBatchTimer); } catch (e2) {}
                __tmNativeDocCheckboxBatchTimer = null;
            }
            __tmNativeDocCheckboxPendingBatch.clear();
            __tmNativeDocCheckboxReconcileTimers.forEach((timers) => {
                try {
                    (Array.isArray(timers) ? timers : []).forEach((timer) => clearTimeout(timer));
                } catch (e2) {}
            });
            __tmNativeDocCheckboxReconcileTimers.clear();
            __tmNativeDocCheckboxReconcileVersions.clear();
            __tmNativeDocCheckboxInsertedBlockMap.clear();
            __tmNativeDocCheckboxSyncQueue.length = 0;
            __tmNativeDocCheckboxSyncQueuedIds.clear();
            __tmNativeDocCheckboxSyncRunningIds.clear();
            __tmNativeDocCheckboxSyncDirtyIds.clear();
            __tmNativeDocCheckboxSyncQueueRunning = false;
            __tmNativeDocCheckboxBatchSeq = 0;
        } catch (e) {}
        try {
            if (__tmSqlCacheInvalidationHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tm:sql-cache-invalidate', __tmSqlCacheInvalidationHandler);
                __tmSqlCacheInvalidationHandler = null;
            }
            if (__tmSqlCacheEventBusHandler) {
                const seen = new Set();
                const buses = Array.isArray(__tmSqlCacheEventBuses) && __tmSqlCacheEventBuses.length
                    ? __tmSqlCacheEventBuses
                    : (globalThis.__tmHost?.getEventBuses?.() || []);
                buses.forEach((eb) => {
                    if (!eb || seen.has(eb) || typeof eb.off !== 'function') return;
                    seen.add(eb);
                    try { globalThis.__tmRuntimeEvents?.offEventBus?.('ws-main', __tmSqlCacheEventBusHandler, eb); } catch (e2) {}
                });
                __tmSqlCacheEventBusHandler = null;
            }
            __tmSqlCacheEventBuses = [];
            __tmSqlCacheInvalidationBound = false;
        } catch (e) {}
        try {
            globalThis.__tmCompat?.restoreSwitchTabObserver?.(__tmOriginalCenterSwitchTab, '__tmTaskHorizonWrapped');
            __tmOriginalCenterSwitchTab = null;
            __tmTabEnterAutoRefreshBound = false;
            if (__tmTabEnterAutoRefreshTimer) {
                clearTimeout(__tmTabEnterAutoRefreshTimer);
                __tmTabEnterAutoRefreshTimer = null;
            }
            __tmTabEnterAutoRefreshTryCount = 0;
            if (__tmTabHeaderAutoRefreshHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'click', __tmTabHeaderAutoRefreshHandler, true);
                __tmTabHeaderAutoRefreshHandler = null;
            }
            if (__tmTaskHorizonHostLifecycleHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tm:task-horizon-host-lifecycle', __tmTaskHorizonHostLifecycleHandler);
                __tmTaskHorizonHostLifecycleHandler = null;
            }
            if (__tmTabActivationObserver) {
                __tmTabActivationObserver.disconnect();
                __tmTabActivationObserver = null;
            }
            if (__tmTabActivationObserverTimer) {
                clearTimeout(__tmTabActivationObserverTimer);
                __tmTabActivationObserverTimer = 0;
            }
            if (__tmTabActivationObserverRaf) {
                cancelAnimationFrame(__tmTabActivationObserverRaf);
                __tmTabActivationObserverRaf = 0;
            }
            __tmTaskHorizonTabWasActive = false;
        } catch (e) {}
        try {
            if (__tmTopBarClickCaptureHandler) {
                try { __tmTopBarEl?.removeEventListener?.('click', __tmTopBarClickCaptureHandler, true); } catch (e2) {}
                __tmTopBarClickCaptureHandler = null;
            }
            try {
                if (__tmIsMobileTopBarRegistrationHost?.()) __tmRemoveTopBarIcon();
            } catch (e2) {}
            try {
                if (__tmTopBarDocumentCaptureHandler) {
                    globalThis.__tmRuntimeEvents?.off?.(document, 'click', __tmTopBarDocumentCaptureHandler, true);
                    __tmTopBarDocumentCaptureHandler = null;
                }
            } catch (e2) {}
            __tmTopBarEl = null;
            __tmTopBarClickInFlight = false;
        } catch (e) {}
        try {
            if (__tmQuickAddGlobalClickHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'click', __tmQuickAddGlobalClickHandler);
                __tmQuickAddGlobalClickHandler = null;
            }
            try { if (window.tmQuickAddEventsBound) window.tmQuickAddEventsBound = false; } catch (e2) {}
        } catch (e) {}
        try {
            if (__tmWakeReloadTimer) {
                clearTimeout(__tmWakeReloadTimer);
                __tmWakeReloadTimer = null;
            }
            __tmWakeReloadInFlight = false;
            __tmWakeReloadBound = false;
            __tmWasHiddenAt = 0;
            __tmWasPluginVisibleBeforeHide = false;
            __tmVisibleResumeLastRunAt = 0;
        } catch (e) {}
        try {
            globalThis.__tmRuntimeEvents?.off?.(window, 'tm:calendar-schedule-cache-updated', __tmRefreshVisibleTaskScheduleTimes);
            if (__tmCalendarScheduleUpdatedHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tm:calendar-schedule-updated', __tmCalendarScheduleUpdatedHandler);
                globalThis.__tmRuntimeEvents?.off?.(window, 'tm:calendar-schedule-cache-updated', __tmCalendarScheduleUpdatedHandler);
                __tmCalendarScheduleUpdatedHandler = null;
            }
            if (__tmCalendarTxRefreshTimer) {
                clearTimeout(__tmCalendarTxRefreshTimer);
                __tmCalendarTxRefreshTimer = null;
            }
            __tmCalendarTxRefreshPending = false;
            if (__tmTodayScheduleRefreshTimer) {
                clearTimeout(__tmTodayScheduleRefreshTimer);
                __tmTodayScheduleRefreshTimer = null;
            }
            if (__tmCalendarBootstrapRetryTimer) {
                clearTimeout(__tmCalendarBootstrapRetryTimer);
                __tmCalendarBootstrapRetryTimer = null;
            }
            try { __tmDisposePointsPenaltyRuntime?.(); } catch (e2) {}
        } catch (e) {}
        try {
            if (__tmTxTaskRefreshTimer) {
                clearTimeout(__tmTxTaskRefreshTimer);
                __tmTxTaskRefreshTimer = null;
            }
            if (state.listAutoLoadMoreHydrateTimer) {
                clearTimeout(state.listAutoLoadMoreHydrateTimer);
                state.listAutoLoadMoreHydrateTimer = 0;
            }
            state.listAutoLoadMoreHydrateToken = 0;
            if (state.scrollDeferredRefreshTimer) {
                clearTimeout(state.scrollDeferredRefreshTimer);
                state.scrollDeferredRefreshTimer = 0;
            }
            __tmTxTaskRefreshInFlight = false;
            __tmClearPendingTxRefreshTargets();
            __tmRecentVisibleDateFallbackTasks.clear();
            state.inheritedSubtaskPatchQueuedIds = {};
            __tmClearExternalTaskTxDirty();
        } catch (e) {}
        try { __tmClearTimelineTodayIndicatorTimer(); } catch (e) {}
        try { __tmSetInlineLoading(false); } catch (e) {}
        try {
            if (__tmHomepageRefreshTimer) {
                clearTimeout(__tmHomepageRefreshTimer);
                __tmHomepageRefreshTimer = 0;
            }
        } catch (e) {}
        try {
            if (__tmQuickbarScheduledRefreshTimer) {
                clearTimeout(__tmQuickbarScheduledRefreshTimer);
                __tmQuickbarScheduledRefreshTimer = 0;
            }
        } catch (e) {}
        try {
            [
                'floatingTooltipGuardTimer',
                'floatingTooltipHideTimer',
                'mobileViewportRefreshTimer',
                'uiInlineLoadingTimer',
                '__tmSilentCacheVerifyTimer',
                'searchBarLiveSearchTimer',
                'viewRefreshTimer',
                'listAutoLoadMoreHydrateTimer',
                'scrollDeferredRefreshTimer',
                '__docTopbarSelectSyncTimer',
                'mobileBottomViewbarSwitchingTimer',
                'mobileBottomViewbarTimer',
                'mobileBottomViewbarDismissCloseTimer',
                'mobileBottomViewSwitchTimer',
                'mobileMenuCloseTimer',
                'whiteboardNoteClickTimer',
                'whiteboardPoolSearchRenderTimer',
                'settingsSearchHighlightTimer',
                '__tmChecklistProjectionRefreshTimer',
                'busyDetailViewRefreshTimer',
                'listProjectionRefreshTimer',
                'desktopMenuCloseTimer',
                'ganttContextMenuCloseBindTimer',
                'docTabLongPressTimer',
                'docTabsAutoHideHoverTimer',
                'allDocTabLongPressTimer',
                'topbarManagerIconLongPressTimer',
            ].forEach((key) => {
                try {
                    const timer = state?.[key];
                    if (timer) clearTimeout(timer);
                    if (state) state[key] = 0;
                } catch (e2) {}
            });
            [
                '__tmCollapseRafId',
                'tableResponsiveResizeRaf',
                '__tmKanbanMomentumRaf',
                'whiteboardEdgeRafId',
                'whiteboardNavigatorRafId',
            ].forEach((key) => {
                try {
                    const rafId = Number(state?.[key]) || 0;
                    if (rafId) cancelAnimationFrame(rafId);
                    if (state) state[key] = 0;
                } catch (e2) {}
            });
            [
                'topbarOverflowTooltipResizeObserver',
                'tableResponsiveResizeObserver',
            ].forEach((key) => {
                try {
                    state?.[key]?.disconnect?.();
                    if (state) state[key] = null;
                } catch (e2) {}
            });
            if (state) {
                state.viewRefreshPending = null;
                state.busyDetailViewRefreshPending = null;
                state.listProjectionRefreshPending = null;
                state.__tmChecklistProjectionRefreshPending = null;
                state.__tmSilentCacheVerifyInFlight = false;
            }
        } catch (e) {}
        try {
            const roots = [
                state.modal,
                state.settingsModal,
                state.rulesModal,
                state.priorityModal,
                state.semanticDateConfirmModal,
            ].filter((root) => root instanceof Element);
            const observerKeys = [
                '__tmKanbanBottomNavAvoidanceResizeObserver',
                '__tmChecklistScrollResizeObserver',
                '__tmTableScrollResizeObserver',
                '__tmDocTabsOverflowResizeObserver',
                '__tmWhiteboardNavigatorResizeObserver',
            ];
            const timerKeys = [
                '__tmKanbanBottomNavAvoidanceRecheckTimer',
                '__tmKanbanSnapSettleTimer',
                '__tmKanbanWheelResetTimer',
                '__tmKanbanStartupDeferredTimer',
                '__tmKanbanBoardNavStartupDeferredTimer',
                '__tmChecklistScrollFxTimer',
                '__tmChecklistScrollStateTimer',
                '__tmTableScrollFxTimer',
                '__tmTableScrollStateTimer',
                '__tmActiveTimer',
                '__tmDeferredCellEditTimer',
            ];
            const rafKeys = [
                '__tmKanbanBottomNavAvoidanceRaf',
                '__tmKanbanSnapAnimRaf',
                '__tmKanbanScrollLeftRaf',
                '__tmKanbanBoardNavSyncRaf',
                '__tmChecklistScrollFxRaf',
                '__tmTableScrollFxRaf',
            ];
            const listenerKeys = [
                ['__tmAutoLoadMoreScrollHandler', 'scroll'],
                ['__tmDocTabScrollHandler', 'scroll'],
                ['__tmDocTabVerticalWheelHandler', 'wheel'],
                ['__tmDocTabWheelHandler', 'wheel'],
                ['__tmBottomViewbarWheelHandler', 'wheel'],
                ['__tmHorizontalWheelHandler', 'wheel'],
                ['__tmVerticalWheelHandler', 'wheel'],
            ];
            const cleanupNode = (node) => {
                if (!(node instanceof Element)) return;
                observerKeys.forEach((key) => {
                    try {
                        node[key]?.disconnect?.();
                        node[key] = null;
                    } catch (e2) {}
                });
                timerKeys.forEach((key) => {
                    try {
                        const timer = node[key];
                        if (timer) clearTimeout(timer);
                        node[key] = 0;
                    } catch (e2) {}
                });
                try {
                    const bootTimer = node.__tmKanbanBootTimer;
                    if (bootTimer) {
                        if (String(node.__tmKanbanBootTimerType || '') === 'idle' && typeof cancelIdleCallback === 'function') {
                            cancelIdleCallback(bootTimer);
                        } else {
                            clearTimeout(bootTimer);
                        }
                    }
                    node.__tmKanbanBootTimer = 0;
                    node.__tmKanbanBootTimerType = '';
                } catch (e2) {}
                rafKeys.forEach((key) => {
                    try {
                        const rafId = Number(node[key]) || 0;
                        if (rafId) cancelAnimationFrame(rafId);
                        node[key] = 0;
                    } catch (e2) {}
                });
                listenerKeys.forEach(([key, eventName]) => {
                    try {
                        const handler = node[key];
                        if (typeof handler === 'function') node.removeEventListener(eventName, handler);
                        node[key] = null;
                    } catch (e2) {}
                });
            };
            roots.forEach((root) => {
                cleanupNode(root);
                try { root.querySelectorAll?.('*')?.forEach?.(cleanupNode); } catch (e2) {}
            });
        } catch (e) {}
        try {
            const dragGuard = window.__tmWhiteboardPoolSearchDragGuard;
            if (typeof dragGuard === 'function') {
                document.removeEventListener('dragstart', dragGuard, true);
            }
            const pressGuard = window.__tmWhiteboardPoolSearchPressCaptureGuard;
            if (typeof pressGuard === 'function') {
                document.removeEventListener('pointerdown', pressGuard, true);
                document.removeEventListener('mousedown', pressGuard, true);
            }
            try { delete window.__tmWhiteboardPoolSearchDragGuard; } catch (e2) { window.__tmWhiteboardPoolSearchDragGuard = undefined; }
            try { delete window.__tmWhiteboardPoolSearchPressCaptureGuard; } catch (e2) { window.__tmWhiteboardPoolSearchPressCaptureGuard = undefined; }
        } catch (e) {}
        try {
            if (__tmTomatoFocusRestoreRetryTimer) {
                clearTimeout(__tmTomatoFocusRestoreRetryTimer);
                __tmTomatoFocusRestoreRetryTimer = null;
            }
        } catch (e) {}
        try {
            if (__tmTomatoAssociationHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:association-cleared', __tmTomatoAssociationHandler);
                __tmTomatoAssociationHandler = null;
            }
            if (__tmTomatoAssociationChangedHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:association-changed', __tmTomatoAssociationChangedHandler);
                __tmTomatoAssociationChangedHandler = null;
            }
            if (__tmTomatoFocusModeChangedHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:focus-mode-changed', __tmTomatoFocusModeChangedHandler);
                __tmTomatoFocusModeChangedHandler = null;
            }
            if (__tmTomatoFocusEndedHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:focus-ended', __tmTomatoFocusEndedHandler);
                __tmTomatoFocusEndedHandler = null;
            }
            if (__tmTomatoFocusRestoredHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:focus-restored', __tmTomatoFocusRestoredHandler);
                __tmTomatoFocusRestoredHandler = null;
            }
            if (__tmTomatoHistoryUpdatedHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:history-updated', __tmTomatoHistoryUpdatedHandler);
                __tmTomatoHistoryUpdatedHandler = null;
            }
            if (__tmTomatoStatsAvailabilityHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:stats-availability-changed', __tmTomatoStatsAvailabilityHandler);
                __tmTomatoStatsAvailabilityHandler = null;
            }
            if (__tmTomatoDefaultDurationChangedHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tomato:default-duration-changed', __tmTomatoDefaultDurationChangedHandler);
                __tmTomatoDefaultDurationChangedHandler = null;
            }
        } catch (e) {}
        try {
            const timer = globalThis.__tomatoTimer;
            if (timer && typeof timer === 'object' && __tmTomatoOriginalTimerFns) {
                Object.entries(__tmTomatoOriginalTimerFns).forEach(([k, fn]) => {
                    if (typeof fn === 'function') {
                        try { timer[k] = fn; } catch (e) {}
                    }
                });
            }
            __tmTomatoOriginalTimerFns = null;
            __tmTomatoTimerHooked = false;
        } catch (e) {}
        try {
            const procrastinationHandler = globalThis.__tmProcrastinationScheduleUpdatedHandler;
            if (typeof procrastinationHandler === 'function') {
                window.removeEventListener('tm:calendar-schedule-updated', procrastinationHandler);
            }
            try { delete globalThis.__tmProcrastinationScheduleUpdatedHandler; } catch (e2) { globalThis.__tmProcrastinationScheduleUpdatedHandler = undefined; }
        } catch (e) {}
        try {
            const taskDateFollowHandler = window.__tmTaskDateFollowUpdatedRefreshHandler;
            if (typeof taskDateFollowHandler === 'function') {
                globalThis.__tmRuntimeEvents?.off?.(window, 'tm:task-date-follow-updated', taskDateFollowHandler);
                window.removeEventListener('tm:task-date-follow-updated', taskDateFollowHandler);
            }
            try { delete window.__tmTaskDateFollowUpdatedRefreshHandler; } catch (e2) { window.__tmTaskDateFollowUpdatedRefreshHandler = undefined; }
            try { delete window.__tmTaskDateFollowUpdatedRefreshBound; } catch (e2) { window.__tmTaskDateFollowUpdatedRefreshBound = false; }
        } catch (e) {}
        try {
            if (globalThis.__taskHorizonOnTomatoAssociationChanged) delete globalThis.__taskHorizonOnTomatoAssociationChanged;
            if (globalThis.__taskHorizonOnTomatoAssociationCleared) delete globalThis.__taskHorizonOnTomatoAssociationCleared;
            if (globalThis.__taskHorizonOnTomatoFocusEnded) delete globalThis.__taskHorizonOnTomatoFocusEnded;
            if (globalThis.__taskHorizonOnTomatoFocusRestored) delete globalThis.__taskHorizonOnTomatoFocusRestored;
            __tmTomatoAssociationListenerAdded = false;
        } catch (e) {}
        try {
            if (globalThis.__taskHorizonOnPinnedChanged) delete globalThis.__taskHorizonOnPinnedChanged;
            __tmPinnedListenerAdded = false;
        } catch (e) {}
        try { delete globalThis.__taskHorizonBuildTaskLikeFromBlockId; } catch (e) {}

        try {
            if (__tmDomReadyHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'DOMContentLoaded', __tmDomReadyHandler);
                __tmDomReadyHandler = null;
            }
        } catch (e) {}
        try {
            globalThis.__tmRuntimeEvents?.off?.(window, 'resize', __tmOnTopbarOverflowTooltipWindowResize);
            try { delete window.__tmTopbarOverflowTooltipWindowBound; } catch (e2) { window.__tmTopbarOverflowTooltipWindowBound = false; }
        } catch (e) {}
        try {
            globalThis.__tmRuntimeEvents?.off?.(window, 'resize', __tmOnFloatingTooltipWindowResize);
            globalThis.__tmRuntimeEvents?.off?.(window, 'scroll', __tmOnFloatingTooltipWindowScroll, true);
            globalThis.__tmRuntimeEvents?.off?.(window, 'blur', __tmOnFloatingTooltipWindowBlur);
            globalThis.__tmRuntimeEvents?.off?.(document, 'visibilitychange', __tmOnFloatingTooltipDocumentVisibilityChange);
            globalThis.__tmRuntimeEvents?.off?.(document, 'pointerdown', __tmOnFloatingTooltipDocumentPointerDown, true);
            globalThis.__tmRuntimeEvents?.off?.(document, 'mousedown', __tmOnFloatingTooltipDocumentPointerDown, true);
            try { delete window.__tmFloatingTooltipWindowBound; } catch (e2) { window.__tmFloatingTooltipWindowBound = false; }
        } catch (e) {}
        try {
            globalThis.__tmRuntimeEvents?.off?.(document, 'pointerdown', __tmOnTopbarSelectOutsideClick, true);
            globalThis.__tmRuntimeEvents?.off?.(document, 'mousedown', __tmOnTopbarSelectOutsideClick, true);
            globalThis.__tmRuntimeEvents?.off?.(document, 'touchstart', __tmOnTopbarSelectOutsideClick, true);
            globalThis.__tmRuntimeEvents?.off?.(document, 'click', __tmOnTopbarSelectOutsideClick, true);
            try { delete window.__tmTopbarSelectOutsideBound; } catch (e2) { window.__tmTopbarSelectOutsideBound = false; }
        } catch (e) {}
        try {
            const eb = __tmDocMenuEventBus || globalThis.__tmHost?.getEventBus?.() || null;
            if (eb && typeof eb.off === 'function') {
                if (__tmEditorTitleIconMenuHandler) {
                    globalThis.__tmRuntimeEvents?.offEventBus?.('click-editortitleicon', __tmEditorTitleIconMenuHandler, eb);
                    __tmEditorTitleIconMenuHandler = null;
                }
                if (__tmDocTreeMenuHandler) {
                    globalThis.__tmRuntimeEvents?.offEventBus?.('open-menu-doctree', __tmDocTreeMenuHandler, eb);
                    __tmDocTreeMenuHandler = null;
                }
                if (__tmContentMenuHandler) {
                    globalThis.__tmRuntimeEvents?.offEventBus?.('open-menu-content', __tmContentMenuHandler, eb);
                    __tmContentMenuHandler = null;
                }
                if (__tmBlockIconMenuHandler) {
                    globalThis.__tmRuntimeEvents?.offEventBus?.('click-blockicon', __tmBlockIconMenuHandler, eb);
                    __tmBlockIconMenuHandler = null;
                }
            }
            __tmDocMenuEventBus = null;
        } catch (e) {}
        try {
            __tmLastRightClickedTitleProtyle = null;
            __tmLastRightClickedTitleAtMs = 0;
        } catch (e) {}
        try {
            if (breadcrumbTimer != null) {
                clearTimeout(breadcrumbTimer);
                breadcrumbTimer = null;
            }
        } catch (e) {}

        try {
            if (__tmTopBarTimer != null) {
                clearTimeout(__tmTopBarTimer);
                __tmTopBarTimer = null;
            }
        } catch (e) {}
        try {
            if (__tmShellEntrancesRefreshRaf != null) {
                cancelAnimationFrame(__tmShellEntrancesRefreshRaf);
                __tmShellEntrancesRefreshRaf = null;
            }
            if (__tmShellEntrancesRefreshTimer != null) {
                clearTimeout(__tmShellEntrancesRefreshTimer);
                __tmShellEntrancesRefreshTimer = null;
            }
            __tmShellEntrancesLastSignature = '';
        } catch (e) {}
        try {
            if (__tmMountRetryTimer != null) {
                clearTimeout(__tmMountRetryTimer);
                __tmMountRetryTimer = null;
            }
        } catch (e) {}

        try {
            if (__tmBreadcrumbObserver) {
                __tmBreadcrumbObserver.disconnect();
                __tmBreadcrumbObserver = null;
            }
            __tmBreadcrumbObserverTarget = null;
        } catch (e) {}
        try { delete window.__tmTaskHorizonBreadcrumbObserver; } catch (e) {
            try { window.__tmTaskHorizonBreadcrumbObserver = undefined; } catch (e2) {}
        }

        try {
            if (__tmThemeModeObserver) {
                __tmThemeModeObserver.disconnect();
                __tmThemeModeObserver = null;
            }
            if (__tmThemeHeadObserver) {
                __tmThemeHeadObserver.disconnect();
                __tmThemeHeadObserver = null;
            }
            if (__tmThemeModeRefreshRaf) {
                try { cancelAnimationFrame(__tmThemeModeRefreshRaf); } catch (e2) {}
                __tmThemeModeRefreshRaf = null;
            }
            if (__tmThemeAppearanceRefreshTimers instanceof Set) {
                __tmThemeAppearanceRefreshTimers.forEach((timer) => {
                    try { clearTimeout(timer); } catch (e2) {}
                });
                __tmThemeAppearanceRefreshTimers.clear();
            }
            if (__tmThemeStylesheetLoadHandler) {
                try { document.removeEventListener('load', __tmThemeStylesheetLoadHandler, true); } catch (e2) {}
                __tmThemeStylesheetLoadHandler = null;
            }
        } catch (e) {}

        try {
            if (__tmResizeState) {
                document.removeEventListener('mousemove', __tmOnResize);
                document.removeEventListener('mouseup', __tmStopResize);
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
                __tmResizeState = null;
            }
        } catch (e) {}
        try {
            if (__tmTimelineSplitResizeOnMove) document.removeEventListener('mousemove', __tmTimelineSplitResizeOnMove);
            if (__tmTimelineSplitResizeOnUp) document.removeEventListener('mouseup', __tmTimelineSplitResizeOnUp);
            __tmTimelineSplitResizeOnMove = null;
            __tmTimelineSplitResizeOnUp = null;
            __tmTimelineSplitResizeState = null;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        } catch (e) {}
        try {
            if (__tmTimelineContentResizeOnMove) document.removeEventListener('mousemove', __tmTimelineContentResizeOnMove);
            if (__tmTimelineContentResizeOnUp) document.removeEventListener('mouseup', __tmTimelineContentResizeOnUp);
            __tmTimelineContentResizeOnMove = null;
            __tmTimelineContentResizeOnUp = null;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        } catch (e) {}
        try {
            if (__tmWhiteboardSidebarResizeOnMove) document.removeEventListener('mousemove', __tmWhiteboardSidebarResizeOnMove);
            if (__tmWhiteboardSidebarResizeOnUp) document.removeEventListener('mouseup', __tmWhiteboardSidebarResizeOnUp);
            __tmWhiteboardSidebarResizeOnMove = null;
            __tmWhiteboardSidebarResizeOnUp = null;
            __tmWhiteboardSidebarResizeState = null;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        } catch (e) {}

        try { __tmHideMobileMenu?.(); } catch (e) {}
        try {
            if (state.desktopMenuCloseTimer) {
                clearTimeout(state.desktopMenuCloseTimer);
                state.desktopMenuCloseTimer = null;
            }
            if (state.desktopMenuCloseHandler) {
                __tmClearOutsideCloseHandler(state.desktopMenuCloseHandler);
                state.desktopMenuCloseHandler = null;
            }
        } catch (e) {}
        try {
            if (state.taskContextMenuCloseHandler) {
                __tmClearOutsideCloseHandler(state.taskContextMenuCloseHandler);
                state.taskContextMenuCloseHandler = null;
            }
        } catch (e) {}
        try {
            if (state.ganttContextMenuCloseBindTimer) {
                clearTimeout(state.ganttContextMenuCloseBindTimer);
                state.ganttContextMenuCloseBindTimer = null;
            }
            if (state.ganttContextMenuCloseHandler) {
                __tmClearOutsideCloseHandler(state.ganttContextMenuCloseHandler);
                state.ganttContextMenuCloseHandler = null;
            }
        } catch (e) {}
        try { __tmCloseInlineEditor(); } catch (e) {}
        try { __tmCloseCellEditor(false); } catch (e) {}
        document.querySelector('dialog.tm-task-history')?.close();
        try { globalThis.__tmCalendar?.cleanup?.(); } catch (e) {}
        state.checklistExpandedRemarks?.clear();
        try { delete globalThis.__tmCalendar; } catch (e) {}
        try { __tmUnbindMobileViewportAutoRefresh(); } catch (e) {}
        try {
            const fullscreenKeydown = window.__tmWhiteboardFullscreenKeydownHandler;
            if (typeof fullscreenKeydown === 'function') {
                try { globalThis.__tmRuntimeEvents?.off?.(document, 'keydown', fullscreenKeydown, false); } catch (e2) {}
                try { document.removeEventListener('keydown', fullscreenKeydown, false); } catch (e2) {}
            }
            window.__tmWhiteboardFullscreenKeydownHandler = null;
        } catch (e) {}
        try { state.dockTaskPointerGestureCleanup?.(); } catch (e) {}
        try { state.dockTaskPointerDragAbort?.abort?.(); } catch (e) {}
        try { state.dockHorizontalTouchScrollCleanup?.(); } catch (e) {}
        try { state.mobileBottomViewbarSwipeCleanup?.(); } catch (e) {}
        try { state.multiSelectPointerGestureCleanup?.(); } catch (e) {}
        try { state.multiSelectPointerSweepAbort?.abort?.(); } catch (e) {}
        try { __tmCloseMultiSelectMoreMenu(); } catch (e) {}
        state.dockTaskPointerGestureCleanup = null;
        state.dockTaskPointerDragAbort = null;
        state.dockHorizontalTouchScrollCleanup = null;
        state.mobileBottomViewbarSwipeCleanup = null;
        state.mobileBottomViewbarDismissDragging = false;
        state.mobileBottomViewbarDismissClosing = false;
        state.dockTaskPointerSuppressClickUntil = 0;
        state.multiSelectPointerGestureCleanup = null;
        state.multiSelectPointerSweepAbort = null;

        try {
            if (state.modal) {
                try { state.modal.__tmTimelineStageInteractionsCleanup?.(); } catch (e) {}
                try { globalThis.__tmCleanupTitleWrapObservers?.(state.modal); } catch (e) {}
                try { __tmCollapseMotion.cancel(state.modal); } catch (e2) {}
                state.modal.remove();
                state.modal = null;
            }
            if (state.settingsModal) {
                state.settingsModal.remove();
                state.settingsModal = null;
            }
            if (state.rulesModal) {
                state.rulesModal.remove();
                state.rulesModal = null;
            }
            if (state.priorityModal) {
                state.priorityModal.remove();
                state.priorityModal = null;
            }
            __tmSemanticDatePendingTasks.clear();
            document.removeEventListener('focusout', __tmScheduleSemanticDatePrompt, true);
            if (__tmSemanticDatePromptTimer !== null) clearTimeout(__tmSemanticDatePromptTimer);
            __tmSemanticDatePromptTimer = null;
            if (state.semanticDateConfirmModal) {
                state.semanticDateConfirmModal.remove();
                state.semanticDateConfirmModal = null;
            }
        } catch (e) {}

        try {
            const promptModal = document.querySelector('.tm-prompt-modal');
            if (promptModal) promptModal.remove();
        } catch (e) {}

        try {
            const ctxMenu = document.getElementById('tm-task-context-menu');
            if (ctxMenu) ctxMenu.remove();
        } catch (e) {}
        try {
            const desktopMenu = document.getElementById('tmDesktopMenu');
            if (desktopMenu) __tmAnimatePopupOutAndRemove(desktopMenu);
        } catch (e) {}
        try { __tmHideDocTabMenu?.(); } catch (e) {}
        try {
            const h = state.docTabTouchDelegationHandlers;
            if (h) {
                try { document.removeEventListener('touchstart', h.start); } catch (e2) {}
                try { document.removeEventListener('touchmove', h.move); } catch (e2) {}
                try { document.removeEventListener('touchend', h.end); } catch (e2) {}
                try { document.removeEventListener('touchcancel', h.end); } catch (e2) {}
            }
            state.docTabTouchDelegationHandlers = null;
            state.docTabTouchDelegationBound = false;
            state.docTabTouchActive = false;
            state.docTabTouchActiveDocId = null;
            if (state.docTabLongPressTimer) {
                clearTimeout(state.docTabLongPressTimer);
                state.docTabLongPressTimer = null;
            }
            state.docTabTouchMoved = false;
        } catch (e) {}

        try {
            const h = state.allDocTabTouchDelegationHandlers;
            if (h) {
                try { document.removeEventListener('touchstart', h.start); } catch (e2) {}
                try { document.removeEventListener('touchmove', h.move); } catch (e2) {}
                try { document.removeEventListener('touchend', h.end); } catch (e2) {}
                try { document.removeEventListener('touchcancel', h.end); } catch (e2) {}
            }
            state.allDocTabTouchDelegationHandlers = null;
            state.allDocTabTouchDelegationBound = false;
        } catch (e) {}

        try {
            const h = state.docTabsAutoHideTouchDelegationHandlers;
            if (h) {
                try { document.removeEventListener('touchstart', h.start, true); } catch (e2) {}
                try { document.removeEventListener('touchmove', h.move, true); } catch (e2) {}
                try { document.removeEventListener('touchend', h.end, true); } catch (e2) {}
                try { document.removeEventListener('touchcancel', h.end, true); } catch (e2) {}
                try { document.removeEventListener('touchstart', h.start); } catch (e2) {}
                try { document.removeEventListener('touchmove', h.move); } catch (e2) {}
                try { document.removeEventListener('touchend', h.end); } catch (e2) {}
                try { document.removeEventListener('touchcancel', h.end); } catch (e2) {}
                try { document.removeEventListener('click', h.click, true); } catch (e2) {}
            }
            state.docTabsAutoHideTouchDelegationHandlers = null;
            state.docTabsAutoHideTouchDelegationBound = false;
            state.docTabsAutoHideTouch = null;
            state.docTabsAutoVisible = false;
            state.docTabsAutoHideSuppressClickUntil = 0;
            if (state.docTabsAutoHideHoverTimer) {
                clearTimeout(state.docTabsAutoHideHoverTimer);
                state.docTabsAutoHideHoverTimer = null;
            }
        } catch (e) {}

        try {
            __tmClearAllDocTabLongPressTimer();
            state.allDocTabLongPressFired = false;
            state.allDocTabLongPressMoved = false;
            state.allDocTabLongPressTrigger = null;
            state.allDocTabLongPressStartX = 0;
            state.allDocTabLongPressStartY = 0;
            state.allDocTabSuppressClickUntil = 0;
            state.allDocTabIgnoreContextMenuUntil = 0;
        } catch (e) {}

        try {
            const h = state.topbarManagerIconTouchDelegationHandlers;
            if (h) {
                try { document.removeEventListener('touchstart', h.start); } catch (e2) {}
                try { document.removeEventListener('touchmove', h.move); } catch (e2) {}
                try { document.removeEventListener('touchend', h.end); } catch (e2) {}
                try { document.removeEventListener('touchcancel', h.end); } catch (e2) {}
            }
            state.topbarManagerIconTouchDelegationHandlers = null;
            state.topbarManagerIconTouchDelegationBound = false;
        } catch (e) {}

        try {
            __tmClearTopbarManagerIconLongPressTimer();
            state.topbarManagerIconLongPressFired = false;
            state.topbarManagerIconLongPressMoved = false;
            state.topbarManagerIconTrigger = null;
            state.topbarManagerIconLongPressStartX = 0;
            state.topbarManagerIconLongPressStartY = 0;
            state.topbarManagerIconSuppressClickUntil = 0;
            state.topbarManagerIconIgnoreContextMenuUntil = 0;
            state.__tmPluginIconLongPressing = false;
        } catch (e) {}

        try { __tmRemoveBreadcrumbButton({ destroy: true }); } catch (e) {}

        try {
            const shouldFlushMetaStore = !!(MetaStore.saveDirty || MetaStore.saveTimer);
            if (MetaStore.saveTimer) {
                clearTimeout(MetaStore.saveTimer);
                MetaStore.saveTimer = null;
            }
            try {
                if (shouldFlushMetaStore) {
                    void MetaStore.saveNow?.();
                }
            } catch (e2) {}
        } catch (e) {}
        try {
            if (SemanticDateRecognizedStore?.saveTimer) {
                clearTimeout(SemanticDateRecognizedStore.saveTimer);
                SemanticDateRecognizedStore.saveTimer = null;
            }
            try {
                if (SemanticDateRecognizedStore?.saveDirty) {
                    void SemanticDateRecognizedStore.saveNow?.();
                }
            } catch (e2) {}
        } catch (e) {}
        try {
            if (__tmWhiteboardViewSaveTimer) {
                clearTimeout(__tmWhiteboardViewSaveTimer);
                __tmWhiteboardViewSaveTimer = null;
            }
        } catch (e) {}
        try {
            if (WhiteboardStore?.saveTimer) {
                clearTimeout(WhiteboardStore.saveTimer);
                WhiteboardStore.saveTimer = null;
            }
            try {
                if (WhiteboardStore?.saveDirty) {
                    void WhiteboardStore.saveNow?.();
                }
            } catch (e2) {}
        } catch (e) {}
        try {
            if (SettingsStore?.saveTimer) {
                clearTimeout(SettingsStore.saveTimer);
                SettingsStore.saveTimer = null;
            }
            try {
                if (SettingsStore?.saveDirty && typeof SettingsStore.syncToLocal === 'function') {
                    SettingsStore.syncToLocal();
                }
            } catch (e2) {}
            try {
                if (SettingsStore?.saveDirty) {
                    void SettingsStore.saveNow?.();
                }
            } catch (e2) {}
        } catch (e) {}

        try {
            if (__tmUndoState.keydownHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'keydown', __tmUndoState.keydownHandler, true);
                __tmUndoState.keydownHandler = null;
            }
            __tmUndoState.undoStack = [];
            __tmUndoState.redoStack = [];
            __tmUndoState.applying = false;
        } catch (e) {}

        try { __tmStyleEl?.remove?.(); } catch (e) {}
        try { document.getElementById('sy-custom-props-floatbar-style')?.remove?.(); } catch (e) {}
        try { document.querySelectorAll('.sy-custom-props-floatbar, .sy-custom-props-floatbar__select, .sy-custom-props-floatbar__input-editor').forEach(el => el.remove()); } catch (e) {}

        try { delete globalThis.__taskHorizonMount; } catch (e) {}
        try { delete globalThis.__taskHorizonOpenManagerFromTopbarEntry; } catch (e) {}
        try { delete globalThis.__taskHorizonOpenManagerEntry; } catch (e) {}
        try {
            const keys = Array.isArray(__tmExplicitWindowExportKeys) ? __tmExplicitWindowExportKeys : [];
            keys.forEach((k) => {
                if (!k) return;
                const snapshot = __tmExplicitWindowExportSnapshot instanceof Map
                    ? (__tmExplicitWindowExportSnapshot.get(k) || null)
                    : null;
                if (snapshot?.hasOwn && snapshot.descriptor) {
                    try {
                        Object.defineProperty(window, k, snapshot.descriptor);
                        return;
                    } catch (e) {}
                    try {
                        if (Object.prototype.hasOwnProperty.call(snapshot.descriptor, 'value')) {
                            window[k] = snapshot.descriptor.value;
                            return;
                        }
                    } catch (e) {}
                }
                try { delete window[k]; } catch (e) {
                    try { window[k] = undefined; } catch (e2) {}
                }
            });
        } catch (e) {}
        try { delete window[__tmNsKey]; } catch (e) {
            try { window[__tmNsKey] = undefined; } catch (e2) {}
        }
        try { delete globalThis.__TaskHorizonLoaded; } catch (e) {}
        try { delete globalThis.__TaskManagerCleanup; } catch (e) {}
    }

    // 暴露清理函数给插件卸载调用
    globalThis.__TaskManagerCleanup = __tmCleanup;
    // 暴露挂载函数供自定义 Tab 使用
    globalThis.__taskHorizonMount = (el) => {
        try {
            if (el instanceof Element) __tmClearKeepaliveSnapshots(el);
        } catch (e) {}
        __tmSetMount(el);
        const forceRenderForHostHandoff = state.__tmPreserveViewModeOnNextOpen === true;
        let reusedModal = (() => {
            if (forceRenderForHostHandoff) return false;
            try { return __tmTryReattachExistingModalToMount(el); } catch (e) { return false; }
        })();
        const liveModalForReuseCheck = globalThis.__tmRuntimeState?.getModal?.() || state.modal;
        const renderedModeForReuse = __tmReadManagerModalRenderMode(liveModalForReuseCheck);
        const expectedModeForReuse = __tmGetExpectedManagerRenderMode();
        if (reusedModal && renderedModeForReuse && expectedModeForReuse && renderedModeForReuse !== expectedModeForReuse) {
            reusedModal = false;
        }
        if (reusedModal) {
            try {
                const liveModal = globalThis.__tmRuntimeState?.getModal?.() || state.modal;
                if (globalThis.__tmRuntimeState?.hasLiveModal?.(liveModal) ?? (state.modal && document.body.contains(state.modal))) {
                    try { __tmScheduleReminderTaskNameMarksRefresh(liveModal, true); } catch (e) {}
                    try { __tmScheduleTodayScheduledTaskNameMarksRefresh(liveModal, true); } catch (e) {}
                }
            } catch (e) {}
            try { __tmScheduleCalendarDefaultViewForCurrentHost('task-horizon-mount-reattach', { preserveCurrentView: true }); } catch (e) {}
            return;
        }
        openManager({ skipEnsureTabOpened: true, preserveViewMode: true, fromTaskHorizonMount: true }).catch((e) => {
            try { console.error('[task-horizon] openManager failed:', e); } catch (e2) {}
            try { hint(__tmT("task.failedToLoad", { value1: e?.message || String(e) }), 'error'); } catch (e3) {}
            try {
                try { if (__tmMountRetryTimer) { clearTimeout(__tmMountRetryTimer); __tmMountRetryTimer = null; } } catch (e4) {}
                __tmMountRetryTimer = setTimeout(() => {
                    if (document.visibilityState === 'hidden') return;
                    __tmSafeOpenManager('mount-retry');
                }, 900);
            } catch (e4) {}
        });
    };
