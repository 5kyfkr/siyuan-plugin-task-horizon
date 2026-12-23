    const __tmManagerActionRoots = new WeakSet();

    function __tmBindManagerActions(root) {
        if (__tmManagerActionRoots.has(root)) return;
        __tmManagerActionRoots.add(root);
        const taskRow = (element) => element.closest('tr[data-id], .tm-checklist-item[data-id]');
        const taskId = (element) => taskRow(element)?.dataset.id;
        const docGroupId = (element) => element.closest('[data-tm-doc-tab-group-id]')?.dataset.tmDocTabGroupId;
        const closeMenuAfter = (action) => (event, element) => {
            action(element, event);
            if (element.closest('#tmMobileMenu')) window.tmHideMobileMenu();
            else window.tmCloseDesktopMenu();
        };
        const stop = (event) => event.stopPropagation();
        const openSearchResult = (event, element) => window.tmOpenSearchWorkspaceResult(event, element.dataset.tmSearchWorkspaceTask);
        const openSearchSchedule = (event, element) => window.tmOpenSearchWorkspaceSchedule(event, Number(element.dataset.tmSearchResultIndex));
        const onActivationKey = (action) => (event, element) => {
            if (event.key === 'Enter' || event.key === ' ') return action(event, element);
        };
        const handlers = {
            click: {
                add: () => window.tmAdd(),
                search: () => window.tmShowSearchModal(),
                'search-scope': (event) => window.tmToggleSearchScope(event),
                'search-reset-fields': (event) => window.tmResetSearchFields(event),
                'search-workspace': (event) => window.tmToggleSearchWorkspace(event),
                'search-close': (event) => window.tmCloseInlineSearch(event),
                'search-retry': (event) => window.tmSearchWorkspaceRetry(event),
                'search-result': openSearchResult,
                'search-schedule': openSearchSchedule,
                refresh: () => window.tmRefresh(),
                ai: () => window.tmToggleAiSidebar(),
                'calendar-side-dock': () => window.tmToggleCalendarSideDock(),
                'calendar-sidebar': () => window.tmCalendarToggleSidebar(),
                brand: (event) => window.tmHandleManagerIconClick(event),
                'brand-title': (event) => window.tmHandleManagerTitleClick(event),
                homepage: (event) => window.tmToggleHomepage(event),
                'desktop-menu': (event, element) => window.tmToggleDesktopMenu(event, element),
                'mobile-menu': (event, element) => window.tmToggleMobileMenu(event, element),
                close: (event) => window.tmClose(event),
                view: (_event, element) => window.tmSwitchViewMode(element.dataset.tmViewMode),
                'mobile-view': (event, element) => window.tmSwitchViewModeFromMobileBottomNav(element.dataset.tmViewMode, event),
                'touch-viewbar': (event) => window.tmTouchMobileBottomViewbar(event),
                'topbar-select': (event, element) => window.tmToggleTopbarSelect(element.closest('.tm-topbar-select')?.id, event),
                'topbar-option': (event, element) => window.tmHandleTopbarSelectOption(element.dataset.tmSelectId, element.dataset.tmOptionValue, event),
                'all-docs': (event) => window.tmHandleAllDocTabClick(event),
                document: (_event, element) => window.tmSwitchDoc(element.dataset.tmDocId),
                'document-tab-group': (event, element) => window.tmHandleDocTabCustomGroupClick(event, docGroupId(element)),
                'document-tab-group-menu': (event, element) => window.tmShowDocTabCustomGroupMenu(event, docGroupId(element)),
                'toggle-archive': (event) => window.tmToggleDocTabsArchiveMode(event),
                'collapse-doc-tabs': (event) => window.tmToggleDocTabsCollapsed(event),
                'add-doc-tabs': () => window.tmAddDocTabs(),
                'add-in-doc': (_event, element) => window.tmQuickAddOpenForDoc(element.dataset.tmDocId),
                'pin-doc-tabs': (event) => window.tmToggleDocTabsPinned(event),
                'menu-search': closeMenuAfter(() => window.tmShowSearchModal()),
                settings: closeMenuAfter(() => window.showSettings()),
                summary: closeMenuAfter(() => window.tmShowSummaryModal()),
                'task-history': (_event, element) => {
                    const mobile = Boolean(element.closest('#tmMobileMenu'));
                    const origin = state.modal?.querySelector(mobile ? '.tm-mobile-menu-btn button' : '.tm-desktop-menu-btn');
                    if (mobile) window.tmHideMobileMenu();
                    else window.tmCloseDesktopMenu();
                    void __tmShowTaskHistory(origin);
                },
                attachments: closeMenuAfter(() => window.tmToggleAttachmentLibrary()),
                'menu-ai': closeMenuAfter(() => window.tmToggleAiSidebar()),
                'export-excel': closeMenuAfter(() => window.tmExportCurrentTableExcel()),
                'clear-search': closeMenuAfter(() => window.tmSearch('')),
                'collapse-all': closeMenuAfter(() => window.tmCollapseAllTasks()),
                'expand-all': closeMenuAfter(() => window.tmExpandAllTasks()),
                'add-to-time-group': (event, element) => {
                    event.preventDefault();
                    event.stopPropagation();
                    window.tmQuickAddOpenForPreset(element.dataset.tmDocId, '', element.dataset.tmCompletionTime);
                },
                'collapse-group': (event, element) => window.tmToggleGroupCollapse(element.closest('[data-group-key]')?.dataset.groupKey, event),
                'collapse-task': (event, element) => window.tmToggleCollapse(taskId(element), event),
                'checklist-row': (event, element) => window.tmChecklistSelectTask(taskId(element), event),
                'checklist-title': (event, element) => window.tmChecklistTitleClick(taskId(element), event),
                'focus-summary': (_event, element) => window.tmEditFocusSummaryInline(taskId(element), element),
                'checklist-load-more': (event) => window.tmChecklistLoadMoreRows(event),
                'checklist-close-sheet': (event) => window.tmChecklistCloseSheet(event),
                'table-row': (event, element) => window.tmRowClick(event, taskId(element)),
                'table-title': (event, element) => window.tmTaskTitleClick(taskId(element), event, { surface: element.dataset.tmTitleSurface }),
                'create-subtask': (event, element) => window.tmCreateSubtask(taskId(element), event),
                'pick-document': (event, element) => window.tmPickTaskDocInline(taskId(element), element, event),
                'pick-heading': (event, element) => window.tmPickHeadingInline(taskId(element), element, event),
                'pick-priority': (event, element) => window.tmPickPriority(taskId(element), element, event),
                'pick-status': (event, element) => window.tmOpenStatusSelect(taskId(element), event),
                'task-detail': (event, element) => window.tmOpenTaskDetail(taskId(element), event),
                'edit-cell': (event, element) => window.tmBeginCellEdit(taskId(element), element.dataset.tmEditField, element, event),
                'custom-field': (event, element) => window.tmOpenCustomFieldSelect(taskId(element), element.dataset.tmCustomFieldCell, event, element),
                'table-load-more': (event) => window.tmListLoadMoreRows(event),
                stop,
            },
            submit: { 'search-apply': (event) => window.tmApplyInlineSearch(event) },
            input: { 'search-input': (event) => window.tmInputInlineSearch(event) },
            keydown: {
                'search-input': (event) => window.tmHandleInlineSearchKeydown(event),
                'search-scope': (event) => {
                    if (event.key === 'Escape') window.tmToggleSearchScope(event, false);
                },
                'toggle-archive': onActivationKey(event => window.tmToggleDocTabsArchiveMode(event)),
                'search-result': onActivationKey(openSearchResult),
                'search-schedule': onActivationKey(openSearchSchedule),
            },
            change: {
                'search-schedules': (event) => window.tmToggleSearchSchedules(event),
                'search-field': (event) => window.tmToggleSearchField(event),
                'multi-select': closeMenuAfter(element => window.tmToggleMultiSelectMode(element.checked)),
                'show-completed': closeMenuAfter(element => window.tmToggleShowCompletedTasks(element.checked)),
                'completed-inline': closeMenuAfter(element => window.tmToggleCompletedTasksInlineInGroups(element.checked)),
                'show-calendar-side-dock': closeMenuAfter(element => window.tmToggleCalendarSideDock(element.checked)),
                'whiteboard-sequence': closeMenuAfter(element => window.tmToggleWhiteboardSequenceMode(element.checked)),
                'pin-task': (event, element) => window.tmSetPinned(taskId(element), element.checked, event),
                'complete-task': (event, element) => window.tmSetDone(element.dataset.taskId, element.checked, event),
            },
            contextmenu: {
                brand: (event) => window.tmHandleManagerIconContextMenu(event),
                'all-docs': (event) => window.tmShowAllDocTabContextMenu(event),
                document: (event, element) => window.tmShowDocTabContextMenu(event, element.dataset.tmDocId),
                'document-tab-group': (event, element) => window.tmShowDocTabCustomGroupAllContextMenu(event, docGroupId(element)),
                'doc-tabs-blank': (event) => window.tmShowDocTabsBlankContextMenu(event),
                'calendar-view': (event) => window.tmHandleCalendarViewButtonContextMenu(event),
                task: (event, element) => window.tmShowTaskContextMenu(event, taskId(element)),
                'block-context-menu': (event) => { event.preventDefault(); event.stopPropagation(); },
            },
            mousedown: { stop },
            pointerdown: {
                'touch-viewbar': (event) => window.tmTouchMobileBottomViewbar(event),
                'task-drag': (event, element) => { window.tmTaskTouchDragStart(event, taskId(element), element); },
                stop,
            },
            touchend: {
                'mobile-menu': (event, element) => window.tmToggleMobileMenu(event, element),
                close: (event) => window.tmClose(event),
            },
        };
        for (const [type, actions] of Object.entries(handlers)) {
            const attribute = `data-tm-${type}-action`;
            root.addEventListener(type, (event) => {
                // A floating panel may be mounted inside another bound container.
                const path = event.composedPath();
                if (path.find(element => __tmManagerActionRoots.has(element)) !== root) return;
                // Follow DOM bubbling order when an interactive control is inside a task row.
                for (const element of path) {
                    if (element === root) break;
                    if (!(element instanceof Element)) continue;
                    const action = element.getAttribute(attribute);
                    if (!Object.hasOwn(actions, action)) continue;
                    if (actions[action](event, element) === false) event.preventDefault();
                    if (event.cancelBubble) break;
                }
            });
        }
    }

﻿    function __tmClearTimelineTodayIndicatorTimer() {
        try {
            if (__tmTimelineTodayIndicatorTimer != null) {
                clearTimeout(__tmTimelineTodayIndicatorTimer);
                __tmTimelineTodayIndicatorTimer = null;
            }
        } catch (e) {
            __tmTimelineTodayIndicatorTimer = null;
        }
    }

    function __tmRefreshTimelineTodayIndicatorInPlace() {
        if (state.viewMode !== 'timeline') return false;
        const modal = state.modal;
        if (!(modal instanceof Element) || !document.body.contains(modal)) return false;
        const body = modal.querySelector('#tmGanttBody');
        if (!(body instanceof HTMLElement)) return false;
        const todayLine = body.querySelector('.tm-gantt-today');
        if (!(todayLine instanceof HTMLElement)) return false;
        const startTs = Number(body.dataset.tmGanttStartTs);
        const dayWidth = Number(body.dataset.tmGanttDayWidth);
        const totalWidth = Number(body.dataset.tmGanttTotalWidth);
        const dayMs = Number(globalThis.__TaskHorizonGanttView?.DAY_MS) || 86400000;
        if (!Number.isFinite(startTs) || !Number.isFinite(dayWidth) || dayWidth <= 0 || !Number.isFinite(totalWidth) || totalWidth < 0) return false;
        const nextLeftRaw = ((Date.now() - startTs) / dayMs) * dayWidth;
        const nextLeft = Math.max(0, Math.min(totalWidth, nextLeftRaw));
        try { todayLine.style.left = `${nextLeft}px`; } catch (e) { return false; }
        return true;
    }

    function __tmGetTimelineTodayIndicatorDelayMs() {
        const intervalMs = __TM_TIMELINE_TODAY_REFRESH_MS;
        const now = Date.now();
        const remainder = now % intervalMs;
        const delay = remainder === 0 ? intervalMs : (intervalMs - remainder);
        return Math.max(1000, delay);
    }

    function __tmScheduleTimelineTodayIndicatorRefresh() {
        __tmClearTimelineTodayIndicatorTimer();
        if (!__tmRefreshTimelineTodayIndicatorInPlace()) return;
        const tick = () => {
            if (!__tmRefreshTimelineTodayIndicatorInPlace()) {
                __tmClearTimelineTodayIndicatorTimer();
                return;
            }
            __tmTimelineTodayIndicatorTimer = setTimeout(tick, __tmGetTimelineTodayIndicatorDelayMs());
        };
        __tmTimelineTodayIndicatorTimer = setTimeout(tick, __tmGetTimelineTodayIndicatorDelayMs());
    }

    function __tmShouldShowTopbarSelectorsInDesktopMenu() {
        const modal = state.modal instanceof HTMLElement ? state.modal : null;
        if (!(modal instanceof HTMLElement)) return false;
        const toolbar = modal.querySelector('.tm-header-selectors');
        if (!(toolbar instanceof HTMLElement)) return false;
        try {
            const computed = window.getComputedStyle(toolbar);
            if (!computed) return false;
            if (computed.display === 'none' || computed.visibility === 'hidden') return true;
        } catch (e) {}
        try {
            if (toolbar.getClientRects().length === 0) return true;
        } catch (e) {}
        return (Number(toolbar.offsetWidth) || 0) <= 0 || (Number(toolbar.offsetHeight) || 0) <= 0;
    }

    function __tmBuildDocGroupMenuOptions() {
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const docGroups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        return [
            {
                value: 'all',
                label: __tmT("task.allDocuments"),
                selected: currentGroupId === 'all',
                action: `tmSwitchDocGroup('all')`
            },
            ...docGroups.map((group) => {
                const groupId = String(group?.id || '').trim();
                return {
                    value: groupId,
                    label: __tmResolveDocGroupName(group),
                    selected: currentGroupId === groupId,
                    action: `tmSwitchDocGroup('${escSq(groupId)}')`
                };
            })
        ];
    }

    function __tmRenderTopbarSelectMenuItems(options = [], id = '') {
        const selectId = String(id || '').trim();
        return (Array.isArray(options) ? options : []).map((item) => {
            const itemValue = String(item?.value || '');
            const itemLabel = String(item?.label || itemValue);
            const action = String(item?.action || '').trim();
            const selected = item?.selected === true;
            return `<button class="bc-select-option ${selected ? 'is-selected' : ''}" type="button" role="option" aria-selected="${selected ? 'true' : 'false'}" data-tm-option-value="${__tmEscAttr(itemValue)}" data-tm-option-label="${__tmEscAttr(itemLabel)}" data-tm-option-action="${__tmEscAttr(action)}" data-tm-click-action="topbar-option" data-tm-select-id="${__tmEscAttr(selectId)}"><span>${esc(itemLabel)}</span><span class="bc-select-option__check tm-selection-check" aria-hidden="true"></span></button>`;
        }).join('');
    }

    function __tmGetDocGroupSelectLabel(groupId) {
        const gid = String(groupId || 'all').trim() || 'all';
        if (gid === 'all') return __tmT("task.allDocuments");
        const group = (Array.isArray(SettingsStore?.data?.docGroups) ? SettingsStore.data.docGroups : [])
            .find((item) => String(item?.id || '').trim() === gid);
        return String(__tmResolveDocGroupName(group) || gid).trim() || gid;
    }

    function __tmRefreshDocGroupTopbarSelectsInPlace(groupId) {
        const gid = String(groupId || 'all').trim() || 'all';
        const label = __tmGetDocGroupSelectLabel(gid);
        const options = __tmBuildDocGroupMenuOptions();
        const menuHtmlById = new Map();
        const selectIds = [
            'tmTopbarDocQuickSelect',
            'tmTopbarDocSelect',
            'tmMobileDocSelect',
            'tmDesktopDocSelect',
        ];
        const updateRoot = (root, id) => {
            if (!(root instanceof HTMLElement)) return;
            try {
                const valueEl = root.querySelector('.bc-select-trigger__value');
                if (valueEl) valueEl.textContent = label;
            } catch (e) {}
            try {
                const sourceMenu = root.querySelector('.bc-select-menu');
                if (sourceMenu instanceof HTMLElement) {
                    const selectId = String(id || root.id || '').trim();
                    let menuHtml = menuHtmlById.get(selectId);
                    if (menuHtml == null) {
                        menuHtml = __tmRenderTopbarSelectMenuItems(options, selectId);
                        menuHtmlById.set(selectId, menuHtml);
                    }
                    sourceMenu.innerHTML = menuHtml;
                }
            } catch (e) {}
            try {
                root.querySelectorAll('.bc-select-option').forEach((option) => {
                    const selected = String(option?.dataset?.tmOptionValue || '').trim() === gid;
                    option.classList.toggle('is-selected', selected);
                    option.setAttribute('aria-selected', selected ? 'true' : 'false');
                });
            } catch (e) {}
        };
        selectIds.forEach((id) => {
            try { updateRoot(document.getElementById(id), id); } catch (e) {}
        });
        try {
            const floating = document.getElementById('tmTopbarFloatingMenu');
            if (floating instanceof HTMLElement) {
                const openRoot = document.querySelector('.tm-topbar-select[data-open="true"]');
                const openId = String(openRoot?.id || '').trim();
                if (__tmIsDocTopbarSelectId(openId)) {
                    let menuHtml = menuHtmlById.get(openId);
                    if (menuHtml == null) {
                        menuHtml = __tmRenderTopbarSelectMenuItems(options, openId);
                        menuHtmlById.set(openId, menuHtml);
                    }
                    floating.innerHTML = menuHtml;
                }
                floating.querySelectorAll('.bc-select-option').forEach((option) => {
                    const selected = String(option?.dataset?.tmOptionValue || '').trim() === gid;
                    option.classList.toggle('is-selected', selected);
                    option.setAttribute('aria-selected', selected ? 'true' : 'false');
                });
            }
        } catch (e) {}
    }

    function __tmUpdateDocGroupTopbarSelectsInPlace(groupId) {
        __tmRefreshDocGroupTopbarSelectsInPlace(groupId);
    }

    window.tmRefreshDocGroupTopbarSelects = function(groupId) {
        try { __tmRefreshDocGroupTopbarSelectsInPlace(groupId); } catch (e) {}
    };

    function __tmUpdateTopbarSelectValueInPlace(id, value, label = '', options = null) {
        const selectId = String(id || '').trim();
        const nextValue = String(value || '').trim();
        const nextLabel = String(label || nextValue).trim();
        if (!selectId) return false;
        const hasOptions = Array.isArray(options);
        const nextMenuHtml = hasOptions ? __tmRenderTopbarSelectMenuItems(options, selectId) : '';
        const updateRoot = (root) => {
            if (!(root instanceof HTMLElement)) return;
            try {
                const valueEl = root.querySelector('.bc-select-trigger__value');
                if (valueEl && nextLabel && valueEl.textContent !== nextLabel) valueEl.textContent = nextLabel;
            } catch (e) {}
            try {
                const sourceMenu = root.querySelector('.bc-select-menu');
                if (hasOptions && sourceMenu instanceof HTMLElement && sourceMenu.innerHTML !== nextMenuHtml) {
                    sourceMenu.innerHTML = nextMenuHtml;
                } else {
                    root.querySelectorAll('.bc-select-option').forEach((option) => {
                        const selected = String(option?.dataset?.tmOptionValue || '').trim() === nextValue;
                        option.classList.toggle('is-selected', selected);
                        option.setAttribute('aria-selected', selected ? 'true' : 'false');
                    });
                }
            } catch (e) {}
        };
        try { updateRoot(document.getElementById(selectId)); } catch (e) {}
        try {
            const floating = document.getElementById('tmTopbarFloatingMenu');
            const openRoot = document.querySelector('.tm-topbar-select[data-open="true"]');
            if (floating instanceof HTMLElement && (!hasOptions || String(openRoot?.id || '').trim() === selectId)) {
                if (hasOptions && floating.innerHTML !== nextMenuHtml) floating.innerHTML = nextMenuHtml;
                updateRoot(floating);
            }
        } catch (e) {}
        return true;
    }

    function __tmRunTopbarSelectAction(action) {
        const code = String(action || '').trim();
        if (!code) return;
        setTimeout(() => {
            try { (0, eval)(code); } catch (e) {}
        }, 0);
    }

    window.tmHandleTopbarSelectOption = function(id, value, event) {
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        const selectId = String(id || '').trim();
        const option = event?.target instanceof Element ? event.target.closest('.bc-select-option') : null;
        const nextValue = String(value || option?.dataset?.tmOptionValue || '').trim();
        const nextLabel = String(option?.dataset?.tmOptionLabel || nextValue).trim();
        const action = String(option?.dataset?.tmOptionAction || '').trim();
        if (__tmIsDocTopbarSelectId(selectId)) {
            try { __tmUpdateDocGroupTopbarSelectsInPlace(nextValue || 'all'); } catch (e) {}
        } else {
            try { __tmUpdateTopbarSelectValueInPlace(selectId, nextValue, nextLabel); } catch (e) {}
        }
        try { __tmCloseTopbarSelects(); } catch (e) {}
        if (__tmIsDocTopbarSelectId(selectId)) {
            setTimeout(() => {
                try { window.tmSwitchDocGroup?.(nextValue || 'all'); } catch (e) {}
            }, 0);
            return false;
        }
        __tmRunTopbarSelectAction(action);
        return false;
    };

    function __tmBuildRuleMenuOptions() {
        return [
            {
                value: '',
                label: __tmT("calendar.all"),
                selected: !state.currentRule,
                action: `applyFilterRule('')`
            },
            ...state.filterRules
                .filter((rule) => rule.enabled && !['default_all', 'high_priority', 'default_completed'].includes(rule.id))
                .map((rule) => {
                    const ruleId = String(rule?.id || '').trim();
                    return {
                        value: ruleId,
                        label: globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', rule) || __tmT("task.untitledRule"),
                        selected: state.currentRule === rule.id,
                        action: `applyFilterRule('${escSq(ruleId)}')`
                    };
                })
        ];
    }

    const __TM_RULE_TOPBAR_SELECT_IDS = new Set(['tmTopbarRuleSelect', 'tmMobileRuleSelect', 'tmDesktopRuleSelect']);
    function __tmRefreshRuleTopbarSelectsInPlace() {
        const options = __tmBuildRuleMenuOptions();
        const label = (options.find((option) => option.selected) || options[0]).label;
        __TM_RULE_TOPBAR_SELECT_IDS.forEach((id) => {
            const root = document.getElementById(id);
            if (!(root instanceof HTMLElement)) return;
            const value = root.querySelector('.bc-select-trigger__value');
            if (value) value.textContent = label;
            const menu = root.querySelector('.bc-select-menu');
            if (menu) menu.innerHTML = __tmRenderTopbarSelectMenuItems(options, id);
            const summary = root.closest('.tm-topbar-menu__disclosure')?.querySelector('.tm-topbar-menu__summary-text');
            const summaryRule = summary?.querySelector('b:last-of-type');
            if (summaryRule) {
                summaryRule.textContent = label;
                summary.title = __tmT("task.groupRule", { value1: summary.querySelector('b')?.textContent || __tmT("task.noGrouping"), label: label });
            }
            if (root.dataset.open === 'true') {
                const floating = document.getElementById('tmTopbarFloatingMenu');
                if (floating) floating.innerHTML = __tmRenderTopbarSelectMenuItems(options, id);
            }
        });
    }

    function __tmBuildGroupModeMenuOptions() {
        const hasTaskModeOption = !!(SettingsStore.data.groupByTaskName || state.groupByTaskName);
        const quadrantBoardMode = state.viewMode === 'kanban' && __tmGetKanbanBoardMode() === 'quadrant';
        const options = [
            {
                value: 'none',
                label: __tmT("task.noGrouping"),
                selected: (!state.groupByDocName && !state.groupByTaskName && !state.groupByTime && (!state.quadrantEnabled || quadrantBoardMode)),
                action: `tmSwitchGroupMode('none')`
            },
            {
                value: 'doc',
                label: __tmT("task.byDocument"),
                selected: state.groupByDocName && !state.groupByHeadingName,
                action: `tmSwitchGroupMode('doc')`
            },
            {
                value: 'headingName',
                label: __tmT("task.byHeading"),
                selected: !!state.groupByHeadingName,
                action: `tmSwitchGroupMode('headingName')`
            },
            {
                value: 'time',
                label: __tmT("task.byTime"),
                selected: state.groupByTime,
                action: `tmSwitchGroupMode('time')`
            },
            ...(hasTaskModeOption ? [{
                value: 'task',
                label: __tmT("task.byTaskName"),
                selected: state.groupByTaskName,
                action: `tmSwitchGroupMode('task')`
            }] : [])
        ];
        if (!quadrantBoardMode) {
            options.splice(4, 0, {
                value: 'quadrant',
                label: __tmT("task.quadrants"),
                selected: state.quadrantEnabled,
                action: `tmSwitchGroupMode('quadrant')`
            });
        }
        return options;
    }

    function __tmBuildKanbanModeMenuOptions() {
        const mode = __tmGetKanbanBoardMode();
        return [['status', __tmT("kernel.status")], ['heading', __tmT("calendar.title")], ['time', __tmT("task.time")], ['quadrant', __tmT("task.quadrants")]].map(([value, label]) => ({
            value, label, selected: mode === value, action: `tmSetKanbanBoardMode('${value}')`,
        }));
    }

    function __tmBuildWhiteboardLayoutMenuOptions(modeValue, fromMobileMenu = false) {
        const mode = __tmNormalizeWhiteboardAllTabsLayoutMode(modeValue);
        const action = fromMobileMenu ? 'tmSetWhiteboardLayoutModeFromMobileMenu' : 'tmSetWhiteboardAllTabsLayoutMode';
        return [['global', __tmT("task.globalWhiteboard")], ['board', __tmT("task.documentOverview")], ['stream', __tmT("task.cardStream")]].map(([value, label]) => ({
            value, label, selected: mode === value, action: `${action}('${value}')`,
        }));
    }

    function __tmSyncMobileMenuForView(mode, scene, modal) {
        const menu = modal?.querySelector?.('#tmMobileMenu');
        if (!(menu instanceof HTMLElement)) return;
        menu.innerHTML = __tmRenderTopbarMenuContent({
            mobile: true,
            viewMode: mode,
            showViews: !scene.showMobileBottomViewBar,
            showDoc: !scene.showInlineDocGroupQuickSelect,
        });
    }

    function __tmRenderTopbarMenuContent(opts = {}) {
        const mobile = opts.mobile === true;
        const prefix = mobile ? 'tmMobile' : 'tmDesktop';
        const viewMode = String(opts.viewMode || state.viewMode || '').trim();
        const customBoardMode = typeof __tmIsCustomBoardShellContext === 'function'
            ? __tmIsCustomBoardShellContext(viewMode)
            : viewMode === __TM_CUSTOM_BOARD_VIEW_MODE;
        const docOptions = opts.docOptions || __tmBuildDocGroupMenuOptions();
        const ruleOptions = opts.ruleOptions || __tmBuildRuleMenuOptions();
        const groupOptions = opts.groupOptions || __tmBuildGroupModeMenuOptions();
        const selectedLabel = (options, fallback) => String(options.find((item) => item.selected)?.label || fallback);
        const renderField = (suffix, label, options) => `
            <div class="tm-topbar-menu__field" role="group" aria-label="${__tmEscAttr(label)}">
                <span class="tm-topbar-menu__field-label">${esc(label)}</span>
                ${__tmRenderTopbarSelect({ id: prefix + suffix, label, options, autoWidth: false })}
            </div>`;
        const renderCommand = (label, icon, action, extraClass = '', pressed = null) => `
            <button type="button" class="tm-btn bc-btn bc-btn--sm tm-topbar-menu__command ${extraClass}"
                title="${__tmEscAttr(label)}"${pressed === null ? '' : ` aria-pressed="${pressed ? 'true' : 'false'}"`} data-tm-click-action="${action}">
                ${__tmRenderLucideIcon(icon)}<span>${esc(label)}</span>
            </button>`;
        const renderToggle = (label, checked, action) => `
            <label class="tm-topbar-menu__toggle">
                <span>${esc(label)}</span>
                <input class="b3-switch fn__flex-center" type="checkbox" ${checked ? 'checked' : ''}
                    data-tm-change-action="${action}">
            </label>`;
        const keyword = String(state.searchKeyword || '').trim();
        const aiWorkbenchOpen = __tmAiUsesOverlayPanel() ? !!state.aiMobilePanelOpen : !!state.aiSidebarOpen;
        const whiteboardMenuLayoutMode = __tmIsWhiteboardAggregateTab()
            ? __tmGetWhiteboardAllTabsLayoutMode()
            : 'board';
        return `
            <div class="tm-topbar-menu__body">
                ${opts.showViews ? `
                <div class="tm-topbar-menu__views">
                    <div class="tm-view-segmented bc-tabs-list tm-mobile-view-switcher" role="tablist" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.views")}"
                        style="--tm-menu-view-count:${Math.max(1, __tmGetEnabledViews().length)}">
                        ${__tmRenderViewSwitcherButtons({ compact: true })}
                    </div>
                </div>` : ''}
                ${mobile && viewMode === 'kanban' ? renderField('KanbanModeSelect', __tmT("task.kanbanMode"), __tmBuildKanbanModeMenuOptions()) : ''}
                ${mobile && viewMode === 'whiteboard' ? renderField('WhiteboardLayoutSelect', __tmT("task.whiteboardMode"), __tmBuildWhiteboardLayoutMenuOptions(whiteboardMenuLayoutMode, true)) : ''}
                ${opts.showSelectors !== false && !customBoardMode ? `
                <details class="tm-topbar-menu__disclosure">
                    <summary>
                        ${customBoardMode
                            ? `<span class="tm-topbar-menu__summary-text" title="${__tmEscAttr(selectedLabel(groupOptions, __tmT("task.noGrouping")))}">${__tmT("task.grouping")}<b>${esc(selectedLabel(groupOptions, __tmT("task.noGrouping")))}</b></span>`
                            : `<span class="tm-topbar-menu__summary-text" title="${__tmEscAttr(__tmT("task.groupRule2", { value1: selectedLabel(groupOptions, __tmT("task.noGrouping")), value2: selectedLabel(ruleOptions, __tmT("calendar.all")) }))}">${__tmT("task.group2")}<b>${esc(selectedLabel(groupOptions, __tmT("task.noGrouping")))}</b><span class="tm-topbar-menu__summary-sep">·</span>${__tmT("task.rule")}<b>${esc(selectedLabel(ruleOptions, __tmT("calendar.all")))}</b></span>`}
                        ${__tmRenderLucideIcon('caret-down')}
                    </summary>
                    <div class="tm-topbar-menu__fields">
                        ${!customBoardMode && opts.showDoc !== false ? renderField('DocSelect', __tmT("kernel.documents"), docOptions) : ''}
                        ${renderField('GroupModeSelect', __tmT("task.group"), groupOptions)}
                        ${!customBoardMode ? renderField('RuleSelect', __tmT("task.filterSortRules"), ruleOptions) : ''}
                    </div>
                </details>` : ''}
                <div class="tm-topbar-menu__commands" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.taskactions")}">
                    ${renderCommand(keyword ? __tmT("task.search3", { keyword: keyword }) : __tmT("task.search"), 'search', 'menu-search')}
                    ${renderCommand(__tmT("common.settings"), 'settings', 'settings')}
                    ${renderCommand(__tmT("ai.summary3"), 'file-text', 'summary')}
                    ${renderCommand(__tmT("task.history"), 'clock-counter-clockwise', 'task-history')}
                    ${renderCommand(state.attachmentLibraryOpen ? __tmT("task.backToWorkspace") : __tmT("task.attachmentLibrary"), 'paperclip', 'attachments')}
                    ${__tmIsAiFeatureEnabled() ? renderCommand(__tmT("ai.aiWorkbench"), 'bot', 'menu-ai', aiWorkbenchOpen ? 'is-active' : '', aiWorkbenchOpen) : ''}
                    ${viewMode === 'list' ? renderCommand(__tmT("task.exportExcel"), 'chart-column', 'export-excel') : ''}
                    ${keyword ? renderCommand(__tmT("task.clearSearch"), 'x', 'clear-search', 'tm-topbar-menu__command--clear') : ''}
                </div>
                <div class="tm-topbar-menu__preferences" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.displayAndInteraction")}">
                    ${renderToggle(__tmT("task.multiSelectMode"), !!state.multiSelectModeEnabled, 'multi-select')}
                    ${!customBoardMode || __tmGetActiveCustomBoardSet(SettingsStore.data)
                        ? renderToggle(__tmT("task.showCompletedTasks"), !!state.showCompletedTasks, 'show-completed') : ''}
                    ${renderToggle(__tmT("task.donTGroupCompletedTasks"), !!SettingsStore.data.completedTasksInlineInGroups, 'completed-inline')}
                    ${opts.showCalendarSideDock ? renderToggle(__tmT("task.calendarSidebar"), !!SettingsStore.data.calendarSideDockEnabled, 'show-calendar-side-dock') : ''}
                    ${renderToggle(__tmT("task.whiteboardOrderMode"), !!SettingsStore.data.whiteboardSequenceMode, 'whiteboard-sequence')}
                </div>
                <div class="tm-topbar-menu__commands tm-topbar-menu__tree-actions" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.taskexpandstatus")}">
                    ${renderCommand(__tmT("task.collapseAll"), 'chevrons-down-up', 'collapse-all')}
                    ${renderCommand(__tmT("task.expandAll"), 'chevrons-up-down', 'expand-all')}
                </div>
            </div>`;
    }

    let __desktopMenuUnstack = null;
    let __mobileMenuUnstack = null;

    window.tmToggleDesktopMenu = function(e, anchor) {
        if (e) { e.stopPropagation(); e.preventDefault(); }

        // 移除现有的菜单
        const existing = document.getElementById('tmDesktopMenu');
        if (existing) {
            try { if (state.desktopMenuCloseTimer) { clearTimeout(state.desktopMenuCloseTimer); state.desktopMenuCloseTimer = null; } } catch (e2) {}
            if (state.desktopMenuCloseHandler) {
                try { __tmClearOutsideCloseHandler(state.desktopMenuCloseHandler); } catch (e2) {}
                state.desktopMenuCloseHandler = null;
            }
            __desktopMenuUnstack?.();
            __desktopMenuUnstack = null;
            __tmAnimatePopupOutAndRemove(existing);
            return;
        }

        const menu = document.createElement('div');
        menu.id = 'tmDesktopMenu';
        menu.className = 'tm-popup-menu bc-dropdown-menu tm-topbar-menu tm-topbar-menu--desktop';
        menu.setAttribute('role', 'dialog');
        menu.setAttribute('aria-label', __tmT("task.taskManagerMenu"));
        menu.style.cssText = `
            position: fixed;
            background: var(--tm-ui-popover);
            border: var(--tm-topbar-control-border-width) solid var(--tm-input-border);
            border-radius: calc(var(--tm-topbar-control-radius) + 2px);
            box-shadow: 0 10px 26px rgba(15,23,42,0.16);
            padding: 0;
            z-index: 10000;
            display: flex;
            flex-direction: column;
            gap: 0;
            min-width: 0;
            width: min(312px, calc(100vw - 16px));
            max-width: calc(100vw - 16px);
        `;
        const showTopbarSelectorsInMenu = __tmShouldShowTopbarSelectorsInDesktopMenu();
        const docGroupMenuOptions = showTopbarSelectorsInMenu ? __tmBuildDocGroupMenuOptions() : [];
        const ruleMenuOptions = showTopbarSelectorsInMenu ? __tmBuildRuleMenuOptions() : [];
        const groupModeMenuOptions = showTopbarSelectorsInMenu ? __tmBuildGroupModeMenuOptions() : [];
        const showCalendarSideDockMenuToggle = (() => {
            const modal = state.modal instanceof HTMLElement ? state.modal : null;
            if (!(modal instanceof HTMLElement)) return false;
            if (modal.classList.contains('tm-modal--mobile') || modal.classList.contains('tm-modal--dock')) return false;
            try {
                if (window.matchMedia?.('(max-width: 768px)')?.matches) return false;
            } catch (e) {}
            try {
                const rect = modal.getBoundingClientRect();
                if ((Number(rect.width) || 0) > 0 && Number(rect.width) <= 768) return false;
            } catch (e) {}
            return true;
        })();
        if (showTopbarSelectorsInMenu) menu.classList.add('tm-desktop-menu--with-selects');

        menu.innerHTML = __tmRenderTopbarMenuContent({
            showSelectors: showTopbarSelectorsInMenu,
            docOptions: docGroupMenuOptions,
            ruleOptions: ruleMenuOptions,
            groupOptions: groupModeMenuOptions,
            showCalendarSideDock: showCalendarSideDockMenuToggle,
        });

        // 点击外部关闭
        const closeHandler = (ev) => {
            if (!menu.contains(ev.target) && ev.target !== e?.target && !ev.target?.closest?.('#tmTopbarFloatingMenu')) {
                __desktopMenuUnstack?.();
                __desktopMenuUnstack = null;
                try { __tmAnimatePopupOutAndRemove(menu); } catch (e2) { try { menu.remove(); } catch (e3) {} }
                try { __tmClearOutsideCloseHandler(closeHandler); } catch (e2) {}
                if (state.desktopMenuCloseHandler === closeHandler) state.desktopMenuCloseHandler = null;
            }
        };
        state.desktopMenuCloseHandler = closeHandler;
        try { if (state.desktopMenuCloseTimer) { clearTimeout(state.desktopMenuCloseTimer); state.desktopMenuCloseTimer = null; } } catch (e2) {}
        try { __tmScheduleBindOutsideCloseHandler(closeHandler, { ignoreSelector: '#tmDesktopMenu, .tm-desktop-menu-btn', capture: true }); } catch (e2) {}

        const trigger = anchor || (e?.currentTarget instanceof Element
            ? e.currentTarget
            : e?.target?.closest?.('.tm-desktop-menu-btn'));
        const rect = trigger instanceof Element ? trigger.getBoundingClientRect() : null;
        menu.style.zIndex = String(__tmResolveFloatingTooltipZIndex(trigger || state.modal, 10000));
        const fallbackWidth = 312;
        const left0 = rect ? Math.round(rect.right - fallbackWidth) : Math.max(8, window.innerWidth - fallbackWidth - 16);
        const top0 = rect ? Math.round(rect.bottom + 8) : 56;
        menu.style.left = `${Math.max(8, left0)}px`;
        menu.style.top = `${Math.max(8, top0)}px`;
        __tmBindManagerActions(menu);
        document.body.appendChild(menu);
        try {
            const menuRect = menu.getBoundingClientRect();
            const nextLeft = Math.min(
                Math.max(8, rect ? Math.round(rect.right - menuRect.width) : left0),
                Math.max(8, window.innerWidth - menuRect.width - 8)
            );
            const nextTop = Math.min(
                Math.max(8, top0),
                Math.max(8, window.innerHeight - menuRect.height - 8)
            );
            menu.style.left = `${nextLeft}px`;
            menu.style.top = `${nextTop}px`;
            menu.style.setProperty('--tm-menu-max-height', `${Math.max(0, window.innerHeight - nextTop - 10)}px`);
        } catch (e2) {}
        __tmAnimatePopupIn(menu, { origin: 'top-right' });
        __desktopMenuUnstack = __tmModalStackBind(window.tmCloseDesktopMenu);
    };

    window.tmCloseDesktopMenu = function() {
        __desktopMenuUnstack?.();
        __desktopMenuUnstack = null;
        try {
            if (state.desktopMenuCloseTimer) {
                clearTimeout(state.desktopMenuCloseTimer);
                state.desktopMenuCloseTimer = null;
            }
        } catch (e) {}
        if (state.desktopMenuCloseHandler) {
            try { __tmClearOutsideCloseHandler(state.desktopMenuCloseHandler); } catch (e) {}
            state.desktopMenuCloseHandler = null;
        }
        try { __tmAnimatePopupOutAndRemove(document.getElementById('tmDesktopMenu')); } catch (e) {}
    };

    window.tmToggleWhiteboardSequenceMode = async function(enabled) {
        const next = (typeof enabled === 'boolean') ? enabled : !SettingsStore.data.whiteboardSequenceMode;
        SettingsStore.data.whiteboardSequenceMode = !!next;
        try { await SettingsStore.save(); } catch (e) {}
        try { __tmRecomputeTaskProjection({ reason: 'whiteboard-sequence-mode' }); } catch (e) {}
        render();
    };

    window.tmToggleShowCompletedTasks = async function(enabled, { documentGroup = false } = {}) {
        const customBoardMode = state.viewMode === 'comboBoard';
        const saveToBoard = customBoardMode && !documentGroup;
        const groupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const boardSet = saveToBoard ? __tmGetActiveCustomBoardSet() : null;
        if (saveToBoard && !boardSet) return;
        const next = (typeof enabled === 'boolean') ? enabled
            : !__tmGetShowCompletedTasksFromSettings(null, groupId, saveToBoard ? state.viewMode : '');
        if (boardSet) boardSet.showCompletedTasks = next;
        else __tmSetShowCompletedTasksInSettings(next, SettingsStore.data, groupId);
        __tmApplyCompletedVisibilityToRuntime();
        try { await SettingsStore.save(); } catch (e) {}
        if (customBoardMode !== (state.viewMode === 'comboBoard')) return;
        if (boardSet) {
            if (boardSet.id !== __tmGetActiveCustomBoardSet(SettingsStore.data)?.id) return;
        } else if (groupId !== (String(SettingsStore.data.currentGroupId || 'all').trim() || 'all')) return;
        __tmApplyCompletedVisibilityToRuntime();
        try { __tmRecomputeTaskProjection({ reason: 'show-completed-toggle' }); } catch (e) {}
        try { globalThis.__tmCalendar?.refreshTaskListState?.(); } catch (e) {}
        if (state.modal && document.body.contains(state.modal)) {
            try { if (!__tmRerenderCurrentViewInPlace(state.modal)) render(); } catch (e) { try { render(); } catch (e2) {} }
        }
        if (state.settingsModal) showSettings();
    };

    window.tmToggleCompletedTasksInlineInGroups = async function(enabled) {
        const next = (typeof enabled === 'boolean') ? enabled : !SettingsStore.data.completedTasksInlineInGroups;
        SettingsStore.data.completedTasksInlineInGroups = !!next;
        try { await SettingsStore.save(); } catch (e) {}
        try { state.listRenderSignature = ''; } catch (e) {}
        try { state.listDomRenderSignature = ''; } catch (e) {}
        try { __tmRecomputeTaskProjection({ reason: 'render-density-change' }); } catch (e) {}
        if (state.modal && document.body.contains(state.modal)) {
            try { render(); } catch (e) {}
        }
    };

    function __tmHideMobileMenu() {
        __mobileMenuUnstack?.();
        __mobileMenuUnstack = null;
        const menu = document.getElementById('tmMobileMenu');
        if (menu instanceof HTMLElement) {
            try {
                if (menu.__tmHideAnim && typeof menu.__tmHideAnim.cancel === 'function') {
                    menu.__tmHideAnim.cancel();
                }
            } catch (e) {}
            if (__tmPopupMotionDisabled() || typeof menu.animate !== 'function') {
                try {
                    menu.style.display = 'none';
                    menu.style.opacity = '';
                    menu.style.transform = '';
                    delete menu.dataset.tmClosing;
                } catch (e) {}
            } else if (menu.style.display !== 'none') {
                if (menu.dataset.tmClosing !== 'true') {
                    try { menu.dataset.tmClosing = 'true'; } catch (e) {}
                    try {
                        const anim = menu.animate([
                            { opacity: 1, transform: 'translateY(0) scale(1)' },
                            { opacity: 0, transform: 'translateY(-4px) scale(0.985)' }
                        ], {
                            duration: 120,
                            easing: 'ease-out',
                            fill: 'forwards'
                        });
                        menu.__tmHideAnim = anim;
                        const finalize = () => {
                            try { menu.style.display = 'none'; } catch (e2) {}
                            try { menu.style.opacity = ''; } catch (e2) {}
                            try { menu.style.transform = ''; } catch (e2) {}
                            try { delete menu.dataset.tmClosing; } catch (e2) {}
                            try { menu.__tmHideAnim = null; } catch (e2) {}
                        };
                        anim.onfinish = finalize;
                        anim.oncancel = finalize;
                    } catch (e) {
                        try {
                            menu.style.display = 'none';
                            menu.style.opacity = '';
                            menu.style.transform = '';
                            delete menu.dataset.tmClosing;
                        } catch (e2) {}
                    }
                }
            }
        }
        try { if (state.mobileMenuCloseTimer) { clearTimeout(state.mobileMenuCloseTimer); state.mobileMenuCloseTimer = null; } } catch (e) {}
        if (state.mobileMenuCloseHandler) {
            try { __tmClearOutsideCloseHandler(state.mobileMenuCloseHandler); } catch (e) {}
            state.mobileMenuCloseHandler = null;
        }
    }

    window.tmToggleMobileMenu = function(e, anchor) {
        const menu = document.getElementById('tmMobileMenu');
        if (!menu) return;

        const now = Date.now();
        const type = String(e?.type || '');
        if (type.startsWith('touch')) {
            state.mobileMenuLastTouchTs = now;
        } else {
            const lastTouchTs = Number(state.mobileMenuLastTouchTs) || 0;
            if (lastTouchTs && now - lastTouchTs < 500) return;
        }
        if (e) {
            try { e.stopPropagation?.(); } catch (e2) {}
            try { e.preventDefault?.(); } catch (e2) {}
        }

        const open = menu.style.display !== 'none';
        if (!open) {
            try {
                if (menu.__tmHideAnim && typeof menu.__tmHideAnim.cancel === 'function') {
                    menu.__tmHideAnim.cancel();
                }
            } catch (e2) {}
            try { delete menu.dataset.tmClosing; } catch (e2) {}
            menu.style.display = 'block';
            try { __tmAnimatePopupIn(menu, { origin: 'top-right' }); } catch (e2) {}
            try {
                const host = menu.closest('.tm-filter-rule-bar');
                const hostRect = host instanceof HTMLElement ? host.getBoundingClientRect() : null;
                const hostWidth = hostRect ? hostRect.width : window.innerWidth;
                const nextWidth = Math.max(0, Math.min(320, window.innerWidth - 16, hostWidth - 8));
                menu.style.width = `${nextWidth}px`;
                menu.style.maxWidth = `${nextWidth}px`;
                menu.style.right = '4px';
                const trigger = anchor || (e?.currentTarget instanceof Element
                    ? e.currentTarget
                    : e?.target?.closest?.('.tm-mobile-menu-btn button'));
                const triggerRect = trigger instanceof Element ? trigger.getBoundingClientRect() : null;
                const top = Math.max(0, triggerRect && hostRect ? triggerRect.bottom - hostRect.top + 8 : 45);
                menu.style.top = `${Math.round(top)}px`;
                const menuTop = hostRect ? hostRect.top + top : top;
                const viewport = window.visualViewport;
                const viewportBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
                menu.style.setProperty('--tm-menu-max-height', `${Math.max(0, viewportBottom - menuTop - 10)}px`);
            } catch (e2) {}
            try {
                requestAnimationFrame(() => {
                    try { __tmSyncTopbarOverflowTooltips(state.modal); } catch (e3) {}
                });
            } catch (e2) {}

            if (state.mobileMenuCloseHandler) {
                try { __tmClearOutsideCloseHandler(state.mobileMenuCloseHandler); } catch (e2) {}
                state.mobileMenuCloseHandler = null;
            }
            const closeHandler = (ev) => {
                const target = ev?.target instanceof Element ? ev.target : null;
                if (target && menu.contains(target)) return;
                if (target?.closest?.('.tm-mobile-menu-btn, #tmTopbarFloatingMenu')) return;
                __tmHideMobileMenu();
            };
            state.mobileMenuCloseHandler = closeHandler;

            try { if (state.mobileMenuCloseTimer) { clearTimeout(state.mobileMenuCloseTimer); state.mobileMenuCloseTimer = null; } } catch (e2) {}
            try { __tmScheduleBindOutsideCloseHandler(closeHandler, { ignoreSelector: '#tmMobileMenu, .tm-mobile-menu-btn', capture: true }); } catch (e2) {}
            __mobileMenuUnstack?.();
            __mobileMenuUnstack = __tmModalStackBind(__tmHideMobileMenu);
        } else {
            __tmHideMobileMenu();
        }
    };

    window.tmHideMobileMenu = function() {
        try { __tmHideMobileMenu(); } catch (e) {}
    };

    window.tmTouchMobileBottomViewbar = function(event) {
        try { event?.stopPropagation?.(); } catch (e) {}
        const target = event?.target instanceof Element ? event.target : null;
        const bar = target?.closest?.('.tm-mobile-bottom-viewbar');
        if (!(bar instanceof HTMLElement)) return;
        try { state.mobileBottomViewbarActiveUntil = Date.now() + 3000; } catch (e) {}
        try { bar.classList.add('tm-mobile-bottom-viewbar--active'); } catch (e) {}
        try {
            if (bar.__tmActiveTimer) clearTimeout(bar.__tmActiveTimer);
            if (state.mobileBottomViewbarTimer) clearTimeout(state.mobileBottomViewbarTimer);
        } catch (e) {}
        try {
            const clearActive = () => {
                try { state.mobileBottomViewbarActiveUntil = 0; } catch (e2) {}
                try { bar.classList.remove('tm-mobile-bottom-viewbar--active'); } catch (e2) {}
                try { state.modal?.querySelector?.('.tm-mobile-bottom-viewbar')?.classList?.remove?.('tm-mobile-bottom-viewbar--active'); } catch (e2) {}
                try { bar.__tmActiveTimer = 0; } catch (e2) {}
                try { state.mobileBottomViewbarTimer = 0; } catch (e2) {}
            };
            bar.__tmActiveTimer = setTimeout(clearActive, 3000);
            state.mobileBottomViewbarTimer = bar.__tmActiveTimer;
        } catch (e) {}
        try {
            const currentBar = state.modal?.querySelector?.('.tm-mobile-bottom-viewbar');
            if (currentBar && currentBar !== bar) {
                try { currentBar.classList.add('tm-mobile-bottom-viewbar--active'); } catch (e2) {}
                try { currentBar.__tmActiveTimer = state.mobileBottomViewbarTimer; } catch (e2) {}
            }
        } catch (e) {}
        try {
            if (target && target.closest?.('.tm-mobile-bottom-view-switcher')) {
                setTimeout(() => {
                    try {
                        const rerenderedBar = state.modal?.querySelector?.('.tm-mobile-bottom-viewbar');
                        if (rerenderedBar && Date.now() < (Number(state.mobileBottomViewbarActiveUntil) || 0)) {
                            rerenderedBar.classList.add('tm-mobile-bottom-viewbar--active');
                        }
                    } catch (e2) {}
                }, 0);
            }
        } catch (e) {}
    };

    // A full-screen mobile manager can be dismissed directly from its bottom
    // view bar. Keep Dock hosts out of this gesture: their bar is embedded in
    // SiYuan and must continue yielding vertical movement to the host shell.
    function __tmBindMobileFullscreenBottomViewbarSwipe(modalEl) {
        try { state.mobileBottomViewbarSwipeCleanup?.(); } catch (e) {}
        state.mobileBottomViewbarSwipeCleanup = null;
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof HTMLElement)
            || !modal.classList.contains('tm-modal--mobile')
            || modal.classList.contains('tm-modal--dock')) return false;
        const bar = modal.querySelector('.tm-mobile-bottom-viewbar');
        if (!(bar instanceof HTMLElement)) return false;

        let inputSource = '';
        let activePointerId = null;
        let startX = NaN;
        let startY = NaN;
        let lastX = NaN;
        let lastY = NaN;
        let axis = '';
        let tracking = false;
        let gestureStartedAt = 0;
        let touchStreamActive = false;
        let closing = false;
        let suppressClickUntil = 0;
        let settleAnimation = null;
        let dismissTransitionEndHandler = null;
        let pointerCancelSettleTimer = 0;
        let pageScrollLockSnapshot = null;
        let pageScrollUnlockTimer = 0;

        const setPageScrollLock = (locked) => {
            const html = document.documentElement;
            const body = document.body;
            if (!(html instanceof HTMLElement) || !(body instanceof HTMLElement)) return;
            if (locked) {
                if (pageScrollUnlockTimer) {
                    try { clearTimeout(pageScrollUnlockTimer); } catch (e) {}
                    pageScrollUnlockTimer = 0;
                }
                if (pageScrollLockSnapshot) return;
                pageScrollLockSnapshot = {
                    htmlOverflow: html.style.overflow,
                    htmlOverscrollBehavior: html.style.overscrollBehavior,
                    htmlTouchAction: html.style.touchAction,
                    bodyOverflow: body.style.overflow,
                    bodyOverscrollBehavior: body.style.overscrollBehavior,
                    bodyTouchAction: body.style.touchAction,
                };
                try { html.style.setProperty('overflow', 'hidden', 'important'); } catch (e) {}
                try { html.style.setProperty('overscroll-behavior', 'none', 'important'); } catch (e) {}
                try { html.style.setProperty('touch-action', 'none', 'important'); } catch (e) {}
                try { body.style.setProperty('overflow', 'hidden', 'important'); } catch (e) {}
                try { body.style.setProperty('overscroll-behavior', 'none', 'important'); } catch (e) {}
                try { body.style.setProperty('touch-action', 'none', 'important'); } catch (e) {}
                return;
            }
            const snapshot = pageScrollLockSnapshot;
            pageScrollLockSnapshot = null;
            if (pageScrollUnlockTimer) {
                try { clearTimeout(pageScrollUnlockTimer); } catch (e) {}
                pageScrollUnlockTimer = 0;
            }
            if (!snapshot) return;
            try { html.style.overflow = snapshot.htmlOverflow; } catch (e) {}
            try { html.style.overscrollBehavior = snapshot.htmlOverscrollBehavior; } catch (e) {}
            try { html.style.touchAction = snapshot.htmlTouchAction; } catch (e) {}
            try { body.style.overflow = snapshot.bodyOverflow; } catch (e) {}
            try { body.style.overscrollBehavior = snapshot.bodyOverscrollBehavior; } catch (e) {}
            try { body.style.touchAction = snapshot.bodyTouchAction; } catch (e) {}
        };

        const reducedMotion = () => {
            try { return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches; } catch (e) { return false; }
        };
        const getPoint = (event, touchId = null) => {
            if (String(event?.type || '').startsWith('pointer')) {
                const x = Number(event?.clientX);
                const y = Number(event?.clientY);
                return Number.isFinite(x) && Number.isFinite(y) ? { x, y, id: event.pointerId } : null;
            }
            const touches = event?.changedTouches || event?.touches;
            if (!touches?.length) return null;
            const touch = touchId === null
                ? touches[0]
                : Array.from(touches).find((item) => item.identifier === touchId) || touches[0];
            const x = Number(touch?.clientX);
            const y = Number(touch?.clientY);
            return Number.isFinite(x) && Number.isFinite(y) ? { x, y, id: touch.identifier } : null;
        };
        const isBarTarget = (event) => {
            const target = event?.target instanceof Element ? event.target : null;
            if (!target) return false;
            try { return !!target.closest?.('.tm-mobile-bottom-viewbar'); } catch (e) { return false; }
        };
        const viewportHeightOf = () => Math.max(1, Number(modal.clientHeight || 0), Number(window.innerHeight || 0));
        // A large viewport percentage is too long for a gesture that starts on
        // a small bar at the bottom of the screen - normal swipes rarely reach it,
        // which made dismissal feel nearly impossible. Use a much shorter base
        // distance so an ordinary upward swipe qualifies.
        const baseDismissDistance = () => {
            const viewportHeight = viewportHeightOf();
            return Math.max(24, Math.min(44, Math.round(viewportHeight * 0.04)));
        };
        // The fullscreen shell is dismissed only by an upward swipe. Keep one
        // direction-independent threshold so downward movement can never sneak
        // through a special "room below" or velocity path.
        const resolveDismissThreshold = () => baseDismissDistance();
        const isVerticalIntent = (dx, dy) => {
            const absX = Math.abs(Number(dx) || 0);
            const absY = Math.abs(Number(dy) || 0);
            // Allow a natural diagonal start, but keep horizontal tab scrolling
            // from being mistaken for a dismiss gesture.
            return absY >= 6 && absY >= absX * 0.8;
        };
        const clearMotionStyles = () => {
            try { modal.style.removeProperty('transform'); } catch (e) {}
            try { modal.style.removeProperty('will-change'); } catch (e) {}
            try { modal.style.removeProperty('transition'); } catch (e) {}
            try { modal.classList.remove('tm-modal--mobile-bottom-dismiss-drag', 'tm-modal--mobile-bottom-dismiss-closing'); } catch (e) {}
            settleAnimation = null;
        };
        const cancelSettleAnimation = () => {
            if (!settleAnimation) return;
            try { settleAnimation.cancel?.(); } catch (e) {}
            settleAnimation = null;
        };
        const clearCloseFallbackTimer = () => {
            const timer = Number(state.mobileBottomViewbarDismissCloseTimer) || 0;
            if (!timer) return;
            try { clearTimeout(timer); } catch (e) {}
            state.mobileBottomViewbarDismissCloseTimer = 0;
        };
        const clearPointerCancelSettleTimer = () => {
            if (!pointerCancelSettleTimer) return;
            try { clearTimeout(pointerCancelSettleTimer); } catch (e) {}
            pointerCancelSettleTimer = 0;
        };
        const setDismissSurfaceLock = (locked) => {
            try { document.documentElement?.classList?.toggle?.('tm-task-horizon-mobile-dismiss-drag', !!locked); } catch (e) {}
        };
        const resetTracking = (options = {}) => {
            if (!closing) setGestureListeners(false);
            const releasePointerCapture = options?.releasePointerCapture !== false;
            const releasePageScrollLock = options?.releasePageScrollLock !== false && !closing;
            const pointerId = activePointerId;
            if (releasePointerCapture && Number.isFinite(Number(pointerId))) {
                try { bar.releasePointerCapture?.(Number(pointerId)); } catch (e) {}
            }
            inputSource = '';
            activePointerId = null;
            startX = NaN;
            startY = NaN;
            lastX = NaN;
            lastY = NaN;
            axis = '';
            tracking = false;
            gestureStartedAt = 0;
            touchStreamActive = false;
            try { bar.classList.remove('tm-mobile-bottom-viewbar--gesture-active'); } catch (e) {}
            state.mobileBottomViewbarDismissDragging = false;
            if (releasePageScrollLock) setPageScrollLock(false);
        };
        const settleBack = () => {
            const currentY = Number.isFinite(lastY) && Number.isFinite(startY)
                ? Math.min(0, lastY - startY)
                : 0;
            resetTracking();
            if (reducedMotion() || typeof modal.animate !== 'function') {
                setDismissSurfaceLock(false);
                clearMotionStyles();
                return;
            }
            cancelSettleAnimation();
            try {
                modal.style.setProperty('will-change', 'transform');
                settleAnimation = modal.animate([
                    { transform: `translate3d(0, ${Math.round(currentY)}px, 0)` },
                    { transform: 'translate3d(0, 0, 0)' },
                ], {
                    duration: 180,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    fill: 'forwards',
                });
                settleAnimation.onfinish = () => { setDismissSurfaceLock(false); clearMotionStyles(); };
                settleAnimation.oncancel = () => { setDismissSurfaceLock(false); clearMotionStyles(); };
            } catch (e) {
                setDismissSurfaceLock(false);
                clearMotionStyles();
            }
        };
        const finishDismiss = (direction) => {
            // This guard is intentionally inside the finalizer as well as at
            // each recognition site. It keeps future callers from re-enabling
            // the old downward-close behavior by passing a positive direction.
            if (Number(direction) !== -1) return;
            if (closing) return;
            const currentY = Number.isFinite(lastY) && Number.isFinite(startY) ? lastY - startY : 0;
            closing = true;
            state.mobileBottomViewbarDismissClosing = true;
            clearCloseFallbackTimer();
            // Keep the active pointer captured until tmClose() removes the
            // modal. Otherwise the tail of the dismiss animation can retarget
            // the touch to SiYuan's page and start native vertical scrolling.
            resetTracking({ releasePointerCapture: false, releasePageScrollLock: false });
            cancelSettleAnimation();
            suppressClickUntil = Date.now() + 700;
            setDismissSurfaceLock(true);
            const transientTaskDetailSelectors = [
                '#tmTaskDetailSheetBackdrop',
                '#tmTaskDetailSheet',
                '#tmChecklistSheetBackdrop',
                '#tmChecklistSheet',
                '.tm-checklist-sheet-backdrop',
                '.tm-checklist-sheet',
                '#tm-task-detail-overlay',
                '.tm-task-detail-overlay',
                '#tmKanbanDetailFloat',
                '.tm-checklist-side',
                '.tm-checklist-detail-wrap',
                '.tm-checklist-sheet-body',
                '.tm-task-detail-shell',
                '.tm-task-detail',
                '.tm-checklist-detail-card',
                '.tm-task-detail-note-view',
                '.tm-task-detail-note-mount',
                '.tm-task-detail-note-loading',
                '.tm-checklist-empty-detail',
            ].join(',');
            const removeTransientTaskDetailSurface = (root) => {
                if (!(root instanceof Element)) return;
                try { globalThis.__tmDisposeTaskDetailRuntime?.(root); } catch (e) {}
                const isLiveModal = root === modal;
                const concealOrRemove = (el) => {
                    try {
                        if (isLiveModal) {
                            el.style.setProperty('display', 'none', 'important');
                            el.style.setProperty('visibility', 'hidden', 'important');
                            el.style.setProperty('pointer-events', 'none', 'important');
                        } else {
                            el.remove();
                        }
                    } catch (e) {}
                };
                try {
                    if (root.matches?.(transientTaskDetailSelectors)) concealOrRemove(root);
                    root.querySelectorAll(transientTaskDetailSelectors).forEach(concealOrRemove);
                } catch (e) {}
            };
            // A Dock keepalive snapshot can contain the task-detail sheet that
            // was open during the host handoff. It is temporary and must not
            // be exposed underneath the full-screen dismiss animation.
            try {
                removeTransientTaskDetailSurface(modal);
                document.querySelectorAll('[data-task-horizon-dock-snapshot="1"], .tm-modal--dock-snapshot, .tm-modal--dock')
                    .forEach((shell) => {
                        if (!(shell instanceof HTMLElement) || shell === modal) return;
                        try {
                            shell.style.setProperty('display', 'none', 'important');
                            shell.style.setProperty('visibility', 'hidden', 'important');
                            shell.style.setProperty('pointer-events', 'none', 'important');
                        } catch (e) {}
                        removeTransientTaskDetailSurface(shell);
                    });
                // Standalone task details are mounted on body rather than the
                // modal stage; remove them before the host is revealed too.
                document.querySelectorAll('#tm-task-detail-overlay, .tm-task-detail-overlay, #tmKanbanDetailFloat')
                    .forEach(removeTransientTaskDetailSurface);
            } catch (e) {}
            try { bar.setAttribute('aria-hidden', 'true'); } catch (e) {}
            try {
                modal.classList.remove('tm-modal--mobile-bottom-dismiss-drag');
                modal.classList.add('tm-modal--mobile-bottom-dismiss-closing');
            } catch (e) {}
            const height = Math.max(
                1,
                Number(modal.clientHeight || 0),
                Number(window.innerHeight || 0),
                Number(document.documentElement?.clientHeight || 0),
            );
            const targetY = -height;
            const close = () => {
                clearCloseFallbackTimer();
                if (dismissTransitionEndHandler) {
                    try { modal.removeEventListener('transitionend', dismissTransitionEndHandler); } catch (e) {}
                    dismissTransitionEndHandler = null;
                }
                try {
                    if (typeof window.tmClose === 'function') window.tmClose();
                    else {
                        try { modal.remove(); } catch (e) {}
                        if (state.modal === modal) state.modal = null;
                    }
                } catch (e) {
                } finally {
                    // tmClose() removes the modal synchronously. Clear the
                    // animation styles after removal so table/list content
                    // cannot flash back to its original position for one frame.
                    try {
                        if (document.body.contains(modal)) {
                            modal.style.setProperty('visibility', 'hidden', 'important');
                            modal.style.setProperty('pointer-events', 'none', 'important');
                        }
                    } catch (e) {}
                    clearMotionStyles();
                    state.mobileBottomViewbarDismissClosing = false;
                    setDismissSurfaceLock(false);
                    setPageScrollLock(false);
                }
            };
            const runCssDismiss = () => {
                try {
                    modal.style.setProperty('will-change', 'transform');
                    modal.style.setProperty('transition', 'none');
                    modal.style.transform = `translate3d(0, ${Math.round(currentY)}px, 0)`;
                    // Force the starting position to be committed before the
                    // target is applied, otherwise WebView may coalesce both
                    // writes and skip the visible slide animation.
                    void modal.offsetHeight;
                    modal.style.setProperty('transition', 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)');
                    const applyTarget = () => {
                        try { modal.style.transform = `translate3d(0, ${targetY}px, 0)`; } catch (e) {}
                    };
                    if (typeof requestAnimationFrame === 'function') {
                        requestAnimationFrame(() => requestAnimationFrame(applyTarget));
                    } else {
                        setTimeout(applyTarget, 16);
                    }
                    dismissTransitionEndHandler = (event) => {
                        if (event?.target !== modal || String(event?.propertyName || '') !== 'transform') return;
                        close();
                    };
                    modal.addEventListener('transitionend', dismissTransitionEndHandler);
                    state.mobileBottomViewbarDismissCloseTimer = setTimeout(close, 360);
                } catch (e) {
                    close();
                }
            };
            runCssDismiss();
        };
        const finishInput = (event, source, cancelled = false) => {
            if (closing) {
                try { event?.preventDefault?.(); } catch (e) {}
                try { event?.stopPropagation?.(); } catch (e) {}
                try { event?.stopImmediatePropagation?.(); } catch (e) {}
                return;
            }
            if (!tracking || inputSource !== source) return;
            if (source === 'pointer' && event?.pointerId !== activePointerId) return;
            const point = getPoint(event);
            if (point) {
                lastX = point.x;
                lastY = point.y;
            }
            const dx = Number.isFinite(lastX) && Number.isFinite(startX) ? lastX - startX : 0;
            const dy = Number.isFinite(lastY) && Number.isFinite(startY) ? lastY - startY : 0;
            const viewportHeight = viewportHeightOf();
            const threshold = resolveDismissThreshold();
            const elapsedMs = Math.max(1, Date.now() - (Number(gestureStartedAt) || Date.now()));
            const averageVelocity = Math.abs(dy) / elapsedMs;
            // Re-evaluate the final axis from the complete displacement. Some
            // mobile WebViews drop an intermediate move, leaving `axis` empty
            // even though the release is clearly a vertical swipe. Vertical only
            // needs to dominate - real swipes rarely stay perfectly axis-aligned.
            const verticalIntent = isVerticalIntent(dx, dy);
            // A fast swipe can be cancelled by the WebView before a final
            // pointerup/touchend is delivered. Accept a shorter, high-velocity
            // vertical stream so it still enters the same animated dismissal.
            const quickVerticalIntent = dy < 0
                && Math.abs(dy) >= Math.max(16, Math.min(32, Math.round(viewportHeight * 0.045)))
                && verticalIntent
                && averageVelocity >= 0.3
                && elapsedMs <= 420;
            // A cancelled stream (touchcancel / pointercancel with no follow-up)
            // means the WebView already took the gesture away; by then the user has
            // clearly attempted a vertical drag on the bar, so accept a shorter
            // travel than a normal release would need.
            const cancelledShortDismiss = !!cancelled
                && dy < 0
                && verticalIntent
                && Math.abs(dy) >= Math.max(12, Math.min(26, Math.round(viewportHeight * 0.035)));
            const didDismiss = dy < 0
                && Math.abs(dy) >= threshold
                && (axis === 'y' || verticalIntent);
            const shouldDismiss = didDismiss || quickVerticalIntent || cancelledShortDismiss;
            if (shouldDismiss) {
                try { event.preventDefault?.(); } catch (e) {}
                try { event.stopPropagation?.(); } catch (e) {}
                try { event.stopImmediatePropagation?.(); } catch (e) {}
                finishDismiss(-1);
                return;
            }
            if (axis !== 'y') {
                setDismissSurfaceLock(false);
                resetTracking();
                clearMotionStyles();
                return;
            }
            setDismissSurfaceLock(true);
            if (axis === 'y' && Math.abs(dy) >= 6) suppressClickUntil = Date.now() + 260;
            settleBack();
        };
        const beginInput = (event, source) => {
            if (closing) return;
            clearPointerCancelSettleTimer();
            setDismissSurfaceLock(false);
            if (source === 'pointer') {
                const pointerType = String(event?.pointerType || '').trim().toLowerCase();
                if (pointerType && pointerType !== 'touch' && pointerType !== 'pen') return;
                if (inputSource === 'pointer') return;
            } else {
                if (inputSource === 'pointer' || event?.touches?.length > 1) return;
            }
            const point = getPoint(event);
            if (!point) return;
            cancelSettleAnimation();
            clearMotionStyles();
            inputSource = source;
            activePointerId = source === 'pointer' ? point.id : null;
            if (source === 'pointer' && Number.isFinite(Number(point.id))) {
                try { bar.setPointerCapture?.(Number(point.id)); } catch (e) {}
            }
            startX = point.x;
            startY = point.y;
            lastX = point.x;
            lastY = point.y;
            axis = '';
            tracking = true;
            setGestureListeners(true);
            gestureStartedAt = Date.now();
            state.mobileBottomViewbarDismissDragging = true;
            try { bar.classList.add('tm-mobile-bottom-viewbar--gesture-active'); } catch (e) {}
        };
        const moveInput = (event, source) => {
            if (closing) {
                try { event?.preventDefault?.(); } catch (e) {}
                try { event?.stopPropagation?.(); } catch (e) {}
                try { event?.stopImmediatePropagation?.(); } catch (e) {}
                return;
            }
            if (!tracking || inputSource !== source) return;
            if (source === 'pointer' && event?.pointerId !== activePointerId) return;
            const point = getPoint(event);
            if (!point) return;
            lastX = point.x;
            lastY = point.y;
            const dx = point.x - startX;
            const dy = point.y - startY;
            if (!axis && Math.hypot(dx, dy) >= 6 && isVerticalIntent(dx, dy)) {
                // Do not lock onto the horizontal axis on the first move. A
                // diagonal start can become a vertical swipe a few frames later.
                axis = 'y';
            }
            if (axis !== 'y') return;
            setDismissSurfaceLock(true);
            setPageScrollLock(true);
            try { event.preventDefault?.(); } catch (e) {}
            try { event.stopPropagation?.(); } catch (e) {}
            try { event.stopImmediatePropagation?.(); } catch (e) {}
            try {
                modal.classList.add('tm-modal--mobile-bottom-dismiss-drag');
                modal.style.setProperty('will-change', 'transform');
                // Downward movement is tracked only to reject it. Keep the
                // shell pinned instead of visibly dropping over the table.
                modal.style.transform = `translate3d(0, ${Math.round(Math.min(0, dy))}px, 0)`;
            } catch (e) {}
            // Commit as soon as the drag is clearly vertical and has covered the
            // same distance used on release. Committing mid-stream also covers
            // WebViews that stop delivering the release event after a move.
            if (dy < 0 && Math.abs(dy) >= resolveDismissThreshold() && axis === 'y') {
                finishDismiss(-1);
            }
        };
        const onPointerDown = (event) => beginInput(event, 'pointer');
        const onPointerMove = (event) => moveInput(event, 'pointer');
        const onPointerUp = (event) => finishInput(event, 'pointer');
        const onPointerCancel = (event) => {
            // Hybrid WebViews can cancel the Pointer stream as native touch
            // events continue. Hand the same gesture to the Touch path instead
            // of resetting it before the final release can trigger dismissal.
            const pointerType = String(event?.pointerType || '').trim().toLowerCase();
            if (pointerType === 'touch' && tracking) {
                // Native pan cancellation can report (0, 0), not the finger's
                // position. Keep the last move so a horizontal scroll cannot
                // become a large upward dismiss during the touch handoff.
                const dx = Number.isFinite(lastX) && Number.isFinite(startX) ? lastX - startX : 0;
                const dy = Number.isFinite(lastY) && Number.isFinite(startY) ? lastY - startY : 0;
                const viewportHeight = viewportHeightOf();
                const threshold = resolveDismissThreshold();
                const elapsedMs = Math.max(1, Date.now() - (Number(gestureStartedAt) || Date.now()));
                const verticalIntent = isVerticalIntent(dx, dy);
                const quickVerticalIntent = dy < 0
                    && Math.abs(dy) >= Math.max(16, Math.min(32, Math.round(viewportHeight * 0.045)))
                    && verticalIntent
                    && Math.abs(dy) / elapsedMs >= 0.3
                    && elapsedMs <= 420;
                // When the WebView claims the pan it may stop delivering the whole
                // input stream (no continuing touch events, no release). A drag that
                // already shows clear vertical intent should dismiss from the
                // distance it covered instead of bouncing back to the settled state.
                const cancelledVerticalDrag = verticalIntent
                    && dy < 0
                    && Math.abs(dy) >= Math.max(12, Math.min(26, Math.round(viewportHeight * 0.035)));
                if (dy < 0
                    && (axis === 'y' || verticalIntent)
                    && (Math.abs(dy) >= threshold || quickVerticalIntent || cancelledVerticalDrag)) {
                    try { event?.preventDefault?.(); } catch (e) {}
                    try { event?.stopPropagation?.(); } catch (e) {}
                    try { event?.stopImmediatePropagation?.(); } catch (e) {}
                    finishDismiss(-1);
                    return;
                }
                clearPointerCancelSettleTimer();
                try { event?.preventDefault?.(); } catch (e) {}
                try { event?.stopPropagation?.(); } catch (e) {}
                try { event?.stopImmediatePropagation?.(); } catch (e) {}
                inputSource = 'touch';
                activePointerId = null;
                if (!touchStreamActive) {
                    pointerCancelSettleTimer = setTimeout(() => {
                        pointerCancelSettleTimer = 0;
                        if (!closing && tracking && inputSource === 'touch' && !touchStreamActive) settleBack();
                    }, 320);
                }
                return;
            }
            finishInput(event, 'pointer', true);
        };
        const onTouchStart = (event) => {
            clearPointerCancelSettleTimer();
            touchStreamActive = !(event?.touches?.length > 1);
            beginInput(event, 'touch');
        };
        const onTouchMove = (event) => moveInput(event, 'touch');
        const onTouchEnd = (event) => {
            touchStreamActive = false;
            finishInput(event, 'touch');
        };
        const onTouchCancel = (event) => {
            touchStreamActive = false;
            finishInput(event, 'touch', true);
        };
        // Start listeners at window capture as well as on the bar: a host shell
        // may stop propagation inside its own capture phase before the event ever
        // reaches the bar element. The bar-target filter keeps other touches out.
        const onWindowPointerDown = (event) => { if (!isBarTarget(event)) return; beginInput(event, 'pointer'); };
        const onWindowTouchStart = (event) => { if (!isBarTarget(event)) return; onTouchStart(event); };
        const onDocumentMove = (event) => {
            // A host-level listener may sit outside the modal subtree. Once a
            // vertical dismiss is recognized, cancel that stream at document
            // capture as a second barrier against native page scrolling.
            if (!closing && axis !== 'y') return;
            try { event?.preventDefault?.(); } catch (e) {}
            try { event?.stopPropagation?.(); } catch (e) {}
            try { event?.stopImmediatePropagation?.(); } catch (e) {}
        };
        const onClickCapture = (event) => {
            if (Date.now() >= suppressClickUntil) return;
            try { event.preventDefault?.(); } catch (e) {}
            try { event.stopPropagation?.(); } catch (e) {}
            try { event.stopImmediatePropagation?.(); } catch (e) {}
        };

        // Non-passive document/window touchmove listeners make every card swipe
        // wait for the main thread to start, even when their handlers return.
        // Install them only for an input that actually starts on the bottom bar.
        let gestureListenersBound = false;
        const gestureListeners = [
            [window, 'pointermove', onPointerMove],
            [window, 'pointerup', onPointerUp],
            [window, 'pointercancel', onPointerCancel],
            [window, 'touchmove', onTouchMove],
            [window, 'touchend', onTouchEnd],
            [window, 'touchcancel', onTouchCancel],
            [document, 'pointermove', onDocumentMove],
            [document, 'touchmove', onDocumentMove],
        ];
        const setGestureListeners = (bound) => {
            if (gestureListenersBound === bound) return;
            gestureListenersBound = bound;
            gestureListeners.forEach(([target, type, handler]) => {
                if (bound) target.addEventListener(type, handler, { capture: true, passive: false });
                else target.removeEventListener(type, handler, true);
            });
        };
        try { bar.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true }); } catch (e) {}
        try { bar.addEventListener('touchstart', onTouchStart, { capture: true, passive: true }); } catch (e) {}
        try { window.addEventListener('pointerdown', onWindowPointerDown, { capture: true, passive: true }); } catch (e) {}
        try { window.addEventListener('touchstart', onWindowTouchStart, { capture: true, passive: true }); } catch (e) {}
        try { bar.addEventListener('click', onClickCapture, { capture: true, passive: false }); } catch (e) {}
        const cleanup = () => {
            setGestureListeners(false);
            try { bar.removeEventListener('pointerdown', onPointerDown, true); } catch (e) {}
            try { bar.removeEventListener('touchstart', onTouchStart, true); } catch (e) {}
            try { window.removeEventListener('pointerdown', onWindowPointerDown, true); } catch (e) {}
            try { window.removeEventListener('touchstart', onWindowTouchStart, true); } catch (e) {}
            try { bar.removeEventListener('click', onClickCapture, true); } catch (e) {}
            if (!closing) clearCloseFallbackTimer();
            if (dismissTransitionEndHandler) {
                try { modal.removeEventListener('transitionend', dismissTransitionEndHandler); } catch (e) {}
                dismissTransitionEndHandler = null;
            }
            clearPointerCancelSettleTimer();
            setDismissSurfaceLock(false);
            cancelSettleAnimation();
            resetTracking();
            if (closing) {
                const release = () => {
                    pageScrollUnlockTimer = setTimeout(() => {
                        pageScrollUnlockTimer = 0;
                        setPageScrollLock(false);
                    }, 420);
                };
                try {
                    requestAnimationFrame(() => requestAnimationFrame(release));
                } catch (e) {
                    release();
                }
            } else {
                setPageScrollLock(false);
            }
            // During an active upward-dismiss, tmClose() removes the modal
            // immediately after this cleanup. Keep its offscreen transform
            // until removal so table view cannot flash back for one frame.
            if (!closing) clearMotionStyles();
            try { bar.removeAttribute('aria-hidden'); } catch (e) {}
            if (state.mobileBottomViewbarSwipeCleanup === cleanup) state.mobileBottomViewbarSwipeCleanup = null;
        };
        state.mobileBottomViewbarSwipeCleanup = cleanup;
        return true;
    }

    function __tmMarkMobileBottomViewbarSwitching(bar, durationMs = 520) {
        const duration = Math.max(180, Math.min(1000, Math.round(Number(durationMs) || 520)));
        const until = Date.now() + duration;
        try { state.mobileBottomViewbarSwitchingUntil = until; } catch (e) {}
        try { bar?.classList?.add?.('tm-mobile-bottom-viewbar--switching'); } catch (e) {}
        try { state.modal?.classList?.add?.('tm-modal--mobile-view-switching'); } catch (e) {}
        try {
            if (state.mobileBottomViewbarSwitchingTimer) clearTimeout(state.mobileBottomViewbarSwitchingTimer);
            state.mobileBottomViewbarSwitchingTimer = setTimeout(() => {
                try { state.mobileBottomViewbarSwitchingTimer = 0; } catch (e2) {}
                if (Date.now() < (Number(state.mobileBottomViewbarSwitchingUntil) || 0)) return;
                try { state.mobileBottomViewbarSwitchingUntil = 0; } catch (e2) {}
                try { bar?.classList?.remove?.('tm-mobile-bottom-viewbar--switching'); } catch (e2) {}
                try { state.modal?.classList?.remove?.('tm-modal--mobile-view-switching'); } catch (e2) {}
                try { state.modal?.querySelector?.('.tm-mobile-bottom-viewbar')?.classList?.remove?.('tm-mobile-bottom-viewbar--switching'); } catch (e2) {}
            }, duration + 40);
        } catch (e) {}
    }

    function __tmOptimisticSelectMobileBottomView(target, mode) {
        const next = String(mode || '').trim();
        if (!next) return;
        const button = target instanceof Element
            ? (target.matches?.('[data-tm-view-mode]') ? target : target.closest?.('[data-tm-view-mode]'))
            : null;
        const switcher = button?.closest?.('.tm-mobile-bottom-view-switcher');
        if (!(switcher instanceof Element)) return;
        try {
            switcher.querySelectorAll('[data-tm-view-mode]').forEach((item) => {
                const active = String(item.getAttribute('data-tm-view-mode') || '').trim() === next;
                try { item.classList.toggle('tm-view-seg-item--active', active); } catch (e2) {}
                try { item.setAttribute('data-state', active ? 'active' : 'inactive'); } catch (e2) {}
                try { item.setAttribute('aria-selected', active ? 'true' : 'false'); } catch (e2) {}
            });
        } catch (e) {}
    }

    function __tmScheduleMobileBottomViewSwitch(mode) {
        const next = String(mode || '').trim();
        if (!next) return false;
        try { window.tmSwitchViewMode(next); } catch (e) {}
        return true;
    }

    window.tmSwitchViewModeFromMobileBottomNav = function(mode, event) {
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        const next = String(mode || '').trim();
        if (!next) return false;
        const currentTarget = event?.currentTarget instanceof Element ? event.currentTarget : null;
        const target = event?.target instanceof Element ? event.target : currentTarget;
        const bar = target?.closest?.('.tm-mobile-bottom-viewbar');
        try { window.tmTouchMobileBottomViewbar(event); } catch (e) {}
        try { __tmOptimisticSelectMobileBottomView(target, next); } catch (e) {}
        const current = globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
        if (!state.homepageOpen && !state.attachmentLibraryOpen && current === next) {
            return false;
        }
        try { __tmMarkMobileBottomViewbarSwitching(bar); } catch (e) {}
        __tmScheduleMobileBottomViewSwitch(next);
        return false;
    };

    window.tmTouchTimelineMobileToolbarButton = function(event) {
        const target = event?.target instanceof Element ? event.target : null;
        const btn = target?.closest?.('.tm-timeline-floating-toolbar__btn');
        if (!(btn instanceof HTMLElement)) return;
        try {
            try { btn.blur?.(); } catch (e2) {}
            btn.classList.add('tm-timeline-floating-toolbar__btn--active');
            if (btn.__tmActiveTimer) clearTimeout(btn.__tmActiveTimer);
            btn.__tmActiveTimer = setTimeout(() => {
                try { btn.classList.remove('tm-timeline-floating-toolbar__btn--active'); } catch (e2) {}
                try { btn.blur?.(); } catch (e2) {}
                try { btn.__tmActiveTimer = 0; } catch (e2) {}
            }, 220);
        } catch (e) {}
    };

    function __tmCloseTopbarSelects() {
        try {
            if (state.__docTopbarSelectSyncTimer) {
                clearTimeout(state.__docTopbarSelectSyncTimer);
                state.__docTopbarSelectSyncTimer = null;
            }
        } catch (e) {}
        state.__topbarSelectUnstack?.();
        state.__topbarSelectUnstack = null;
        try {
            document.querySelectorAll('.tm-topbar-select[data-open="true"]').forEach((el) => {
                try { el.dataset.open = 'false'; } catch (e) {}
                try { el.querySelector('.bc-select-trigger')?.setAttribute('aria-expanded', 'false'); } catch (e) {}
            });
        } catch (e) {}
        try { __tmAnimatePopupOutAndRemove(document.getElementById('tmTopbarFloatingMenu')); } catch (e) {}
    }

    window.tmCloseTopbarSelects = function() {
        try { __tmCloseTopbarSelects(); } catch (e) {}
    };

    function __tmPopupMotionDisabled() {
        try {
            return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        } catch (e) {
            return false;
        }
    }

    function __tmAnimatePopupIn(el, opts = {}) {
        if (!(el instanceof HTMLElement)) return;
        try { el.classList.add('tm-popup-surface'); } catch (e) {}
        const origin = String(opts.origin || 'top-center').trim() || 'top-center';
        try { el.dataset.popupOrigin = origin; } catch (e) {}
        if (__tmPopupMotionDisabled() || typeof el.animate !== 'function') {
            try {
                el.style.opacity = '1';
                el.style.transform = 'translateY(0) scale(1)';
            } catch (e) {}
            return;
        }
        try {
            el.style.opacity = '0';
            el.style.transform = 'translateY(-6px) scale(0.97)';
            const anim = el.animate([
                { opacity: 0, transform: 'translateY(-6px) scale(0.97)' },
                { opacity: 1, transform: 'translateY(0) scale(1)' }
            ], {
                duration: Number(opts.duration) || 170,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'forwards'
            });
            anim.onfinish = () => {
                try {
                    el.style.opacity = '1';
                    el.style.transform = 'translateY(0) scale(1)';
                } catch (e2) {}
            };
        } catch (e) {
            try {
                el.style.opacity = '1';
                el.style.transform = 'translateY(0) scale(1)';
            } catch (e2) {}
        }
    }

    function __tmAnimatePopupOutAndRemove(el, opts = {}) {
        if (!(el instanceof HTMLElement)) return;
        if (el.dataset.tmClosing === 'true') return;
        try { el.dataset.tmClosing = 'true'; } catch (e) {}
        if (__tmPopupMotionDisabled() || typeof el.animate !== 'function') {
            try { el.remove(); } catch (e) {}
            return;
        }
        try {
            const anim = el.animate([
                { opacity: 1, transform: 'translateY(0) scale(1)' },
                { opacity: 0, transform: 'translateY(-4px) scale(0.985)' }
            ], {
                duration: Number(opts.duration) || 120,
                easing: 'ease-out',
                fill: 'forwards'
            });
            anim.onfinish = () => {
                try { el.remove(); } catch (e2) {}
            };
            anim.oncancel = () => {
                try { el.remove(); } catch (e2) {}
            };
        } catch (e) {
            try { el.remove(); } catch (e2) {}
        }
    }

    function __tmScheduleDocTopbarSelectSync(id, root) {
        try {
            if (state.__docTopbarSelectSyncTimer) {
                clearTimeout(state.__docTopbarSelectSyncTimer);
                state.__docTopbarSelectSyncTimer = null;
            }
        } catch (e) {}
        if (!__tmIsDocTopbarSelectId(id) || !(root instanceof HTMLElement)) return;
        state.__docTopbarSelectSyncTimer = setTimeout(async () => {
            state.__docTopbarSelectSyncTimer = null;
            if (!document.body.contains(root)) return;
            if (String(root.dataset.open || '') !== 'true') return;
            try { await __tmSyncRemoteDocGroupSettingsIfNeeded(); } catch (e) {}
        }, 3200);
    }

    window.tmToggleTopbarSelect = async function(id, event) {
        try { event?.stopPropagation?.(); } catch (e) {}
        try { event?.preventDefault?.(); } catch (e) {}
        const root = document.getElementById(String(id || '').trim());
        if (!(root instanceof HTMLElement)) return;
        const open = String(root.dataset.open || '') === 'true';
        __tmCloseTopbarSelects();
        if (!open) {
            if (__TM_RULE_TOPBAR_SELECT_IDS.has(root.id)) __tmRefreshRuleTopbarSelectsInPlace();
            try { root.dataset.open = 'true'; } catch (e) {}
            const trigger = root.querySelector('.bc-select-trigger');
            const sourceMenu = root.querySelector('.bc-select-menu');
            try { trigger?.setAttribute('aria-expanded', 'true'); } catch (e) {}
            if (trigger instanceof HTMLElement && sourceMenu instanceof HTMLElement) {
                const rect = trigger.getBoundingClientRect();
                const menu = document.createElement('div');
                menu.id = 'tmTopbarFloatingMenu';
                menu.className = 'bc-select-menu';
                menu.style.display = 'flex';
                menu.style.position = 'fixed';
                menu.style.zIndex = String(__tmResolveFloatingTooltipZIndex(trigger));
                menu.style.left = `${Math.max(8, Math.round(rect.left))}px`;
                menu.style.top = `${Math.round(rect.bottom + 8)}px`;
                menu.style.minWidth = `${Math.max(Math.round(rect.width), 160)}px`;
                menu.style.maxWidth = `min(${Math.max(Math.round(rect.width), 160)}px, calc(100vw - 16px))`;
                menu.innerHTML = sourceMenu.innerHTML;
                __tmBindManagerActions(menu);
                document.body.appendChild(menu);
                const menuRect = menu.getBoundingClientRect();
                const maxLeft = Math.max(8, window.innerWidth - menuRect.width - 8);
                const maxTop = Math.max(8, window.innerHeight - menuRect.height - 8);
                menu.style.left = `${Math.min(Math.max(8, Math.round(rect.left)), maxLeft)}px`;
                menu.style.top = `${Math.min(Math.round(rect.bottom + 8), maxTop)}px`;
                __tmAnimatePopupIn(menu, { origin: 'top-left' });
            }
            __tmScheduleDocTopbarSelectSync(id, root);
            state.__topbarSelectUnstack = __tmModalStackBind(() => __tmCloseTopbarSelects());
        }
    };

    function __tmOnTopbarSelectOutsideClick(event) {
        if (event?.target instanceof Element && event.target.closest('.tm-topbar-select')) return;
        if (event?.target instanceof Element && event.target.closest('#tmTopbarFloatingMenu')) return;
        __tmCloseTopbarSelects();
    }

    if (window.__tmTopbarSelectOutsideBound !== 'pointer-v2') {
        window.__tmTopbarSelectOutsideBound = 'pointer-v2';
        document.addEventListener('pointerdown', __tmOnTopbarSelectOutsideClick, true);
        document.addEventListener('mousedown', __tmOnTopbarSelectOutsideClick, true);
        document.addEventListener('touchstart', __tmOnTopbarSelectOutsideClick, { capture: true, passive: true });
        document.addEventListener('click', __tmOnTopbarSelectOutsideClick, true);
    }

    window.tmClose = function(event) {
        const desktopOverlayRequested = (() => {
            try { return __tmIsOverlayHost() || (__tmIsTabHost() && SettingsStore?.data?.desktopOpenInOverlay === true); } catch (e) { return false; }
        })();
        try { state.whiteboardToolDragCleanup?.(); } catch (e) {}
        if (state.whiteboardTraversal) window.tmWhiteboardExitTraversal?.();
        try { __tmCleanupKanbanLaneAppearance(); } catch (e) {}
        if (event) {
            event.stopPropagation();
            event.preventDefault();
        }
        try { __tmSyncOnMobileCloseIfDirty('topbar-close'); } catch (e) {}
        state.openToken = (Number(state.openToken) || 0) + 1;
        try { __tmHideMobileMenu(); } catch (e) {}
        try {
            if (state.desktopMenuCloseTimer) {
                clearTimeout(state.desktopMenuCloseTimer);
                state.desktopMenuCloseTimer = null;
            }
            if (state.desktopMenuCloseHandler) {
                try { __tmClearOutsideCloseHandler(state.desktopMenuCloseHandler); } catch (e2) {}
                state.desktopMenuCloseHandler = null;
            }
            __tmAnimatePopupOutAndRemove(document.getElementById('tmDesktopMenu'));
        } catch (e) {}
        try {
            if (state.taskContextMenuCloseHandler) {
                __tmClearOutsideCloseHandler(state.taskContextMenuCloseHandler);
                state.taskContextMenuCloseHandler = null;
            }
            document.getElementById('tm-task-context-menu')?.remove?.();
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
        try { state.dockTaskPointerGestureCleanup?.(); } catch (e) {}
        try { state.dockTaskPointerDragAbort?.abort?.(); } catch (e) {}
        try { state.multiSelectPointerGestureCleanup?.(); } catch (e) {}
        try { state.multiSelectPointerSweepAbort?.abort?.(); } catch (e) {}
        try { state.mobileBottomViewbarSwipeCleanup?.(); } catch (e) {}
        try {
            const timer = Number(state.mobileBottomViewbarDismissCloseTimer) || 0;
            if (timer) clearTimeout(timer);
            state.mobileBottomViewbarDismissCloseTimer = 0;
            state.mobileBottomViewbarDismissDragging = false;
            state.mobileBottomViewbarDismissClosing = false;
        } catch (e) {}
        try { __tmCloseMultiSelectMoreMenu(); } catch (e) {}
        state.dockTaskPointerGestureCleanup = null;
        state.dockTaskPointerDragAbort = null;
        state.dockTaskPointerSuppressClickUntil = 0;
        state.multiSelectPointerGestureCleanup = null;
        state.multiSelectPointerSweepAbort = null;
        try { __tmResetDocTabsAutoHideTouchState({ resetVisible: true, unbind: true }); } catch (e) {}
        try {
            __tmClearTopbarManagerIconLongPressTimer?.();
            state.topbarManagerIconLongPressFired = false;
            state.topbarManagerIconLongPressMoved = false;
            state.topbarManagerIconTrigger = null;
            state.topbarManagerIconSuppressClickUntil = 0;
            state.topbarManagerIconIgnoreContextMenuUntil = 0;
            state.__tmPluginIconLongPressing = false;
        } catch (e) {}
        try { __tmUnbindMobileViewportAutoRefresh(); } catch (e) {}
        __tmClearTimelineTodayIndicatorTimer();
        // Calendar +N popovers are portaled to document.body. Tear down the
        // page-owned calendar instances before removing the host modal so no
        // detached popover or calendar listener survives closing the page.
        try { globalThis.__tmCalendar?.unmountSideDayTimeline?.(); } catch (e) {}
        try { globalThis.__tmCalendar?.unmount?.(); } catch (e) {}
        try {
            state.searchBarOpen = false;
            window.__tmRemoveInlineSearchBarPortal?.();
        } catch (e) {}
        try { __tmSetInlineLoading(false); } catch (e) {}

        // 关闭后必须移除主面板；残留的 state.modal 会被主题/恢复刷新重新渲染为可见面板。
        if (state.summaryModal) __tmCloseSummaryModal();
        const modals = document.querySelectorAll('.tm-modal, .tm-settings-modal, .tm-rules-modal, .tm-prompt-modal');
        modals.forEach(el => {
            try { globalThis.__tmCleanupTitleWrapObservers?.(el); } catch (e) {}
            try { globalThis.__tmDisposeTaskDetailRuntime?.(el); } catch (e) {}
            try { el.remove(); } catch (e) {}
        });

        // 清理状态引用
        state.modal = null;
        state.settingsModal = null;
        state.summaryModal = null;
        state.rulesModal = null;
        state.priorityModal = null;
        state.quickAddModal = null;
        state.exportModal = null;
        if (desktopOverlayRequested) {
            try { __tmSetMount(null); } catch (e) {}
            try { __tmCloseDesktopTaskTabsSoon(); } catch (e) {}
            try { __tmNotifyDesktopOverlayLifecycle('overlay-close'); } catch (e) {}
        }
        try { __tmRemoveDesktopOverlayHost(); } catch (e) {}
    };

    // 列宽调整功能
    let __tmResizeState = null;
    let __tmTimelineSplitResizeState = null;
    let __tmTimelineSplitResizeOnMove = null;
    let __tmTimelineSplitResizeOnUp = null;
    let __tmTimelineContentResizeOnMove = null;
    let __tmTimelineContentResizeOnUp = null;
    let __tmWhiteboardSidebarResizeState = null;
    let __tmWhiteboardSidebarResizeOnMove = null;
    let __tmWhiteboardSidebarResizeOnUp = null;

    function __tmApplyTimelinePaneLayout(leftEl, splitterEl, layout) {
        if (!leftEl || !layout) return;
        leftEl.style.width = `${layout.width}px`;
        leftEl.style.minWidth = `${layout.minWidth}px`;
        leftEl.style.maxWidth = `${layout.maxWidth}px`;
        try {
            splitterEl?.setAttribute?.('aria-valuemin', String(layout.minWidth));
            splitterEl?.setAttribute?.('aria-valuemax', String(layout.maxWidth));
            splitterEl?.setAttribute?.('aria-valuenow', String(layout.width));
        } catch (e) {}
    }

    function __tmGetTimelinePaneConstraintWidth(splitEl) {
        const modal = splitEl?.closest?.('.tm-modal');
        if (modal?.classList?.contains('tm-modal--dock') || modal?.classList?.contains('tm-modal--mobile')) return 0;
        return Number(splitEl?.getBoundingClientRect?.().width) || 0;
    }

    window.startColResize = function(event, colName) {
        event.preventDefault();
        event.stopPropagation();
        if (__tmIsFixedDateColumn(colName)) return;
        const th = event.target.closest('th');
        const startX = event.clientX;
        const startWidth = th.offsetWidth;
        const isCalendar = !!th.closest('.tm-calendar-task-list');
        const timelineTable = th.closest('#tmTimelineLeftTable');
        const isTimeline = !!timelineTable;
        const timelineCol = isTimeline
            ? Array.from(timelineTable.querySelectorAll('col[data-col]')).find((item) => item.getAttribute('data-col') === colName)
            : null;

        __tmResizeState = {
            colName,
            startX,
            startWidth,
            th,
            isCalendar,
            isTimeline,
            timelineTable,
            timelineCol,
            timelineTableWidth: isTimeline
                ? (Number(timelineTable.dataset?.tmTableWidth) || Number.parseFloat(timelineTable.style.width) || startWidth)
                : 0,
        };

        document.addEventListener('mousemove', __tmOnResize);
        document.addEventListener('mouseup', __tmStopResize);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };

    function __tmOnResize(event) {
        if (!__tmResizeState) return;
        const deltaX = event.clientX - __tmResizeState.startX;
        const newWidth = Math.max(10, Math.min(800, Math.round(__tmResizeState.startWidth + deltaX)));
        __tmResizeState.th.style.width = newWidth + 'px';
        __tmResizeState.th.style.minWidth = newWidth + 'px';
        __tmResizeState.th.style.maxWidth = newWidth + 'px';
        if (__tmResizeState.isTimeline && __tmResizeState.timelineTable) {
            if (__tmResizeState.timelineCol) __tmResizeState.timelineCol.style.width = `${newWidth}px`;
            const total = Math.round(__tmResizeState.timelineTableWidth - __tmResizeState.startWidth + newWidth);
            const table = __tmResizeState.timelineTable;
            table.dataset.tmTableWidth = String(total);
            table.style.width = `${total}px`;
            table.style.minWidth = `${total}px`;
            table.style.maxWidth = `${total}px`;
            const leftEl = table.closest?.('.tm-timeline-left');
            const splitEl = leftEl?.closest?.('.tm-timeline-split');
            if (leftEl && splitEl) {
                const layout = __tmResolveTimelinePaneLayout(
                    leftEl.getBoundingClientRect().width,
                    total,
                    __tmGetTimelinePaneConstraintWidth(splitEl)
                );
                __tmApplyTimelinePaneLayout(leftEl, splitEl.querySelector?.('.tm-timeline-splitter'), layout);
            }
        }
    }

    function __tmStopResize(event) {
        if (!__tmResizeState) return;

        const deltaX = event.clientX - __tmResizeState.startX;
        const newWidth = Math.max(10, Math.min(800, Math.round(__tmResizeState.startWidth + deltaX)));
        const isTimeline = __tmResizeState.isTimeline;

        if (__tmResizeState.isCalendar) {
            if (!SettingsStore.data.calendarColumnWidths) SettingsStore.data.calendarColumnWidths = {};
            SettingsStore.data.calendarColumnWidths[__tmResizeState.colName] = newWidth;
            SettingsStore.save();
        } else {
            SettingsStore.updateColumnWidth(__tmResizeState.colName, newWidth);
        }

        // 清理
        document.removeEventListener('mousemove', __tmOnResize);
        document.removeEventListener('mouseup', __tmStopResize);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        __tmResizeState = null;
        if (isTimeline) render();
    };

    window.tmStartTimelineSplitResize = function(event) {
        try { event.preventDefault(); } catch (e) {}
        try { event.stopPropagation(); } catch (e) {}
        const leftEl = state.modal?.querySelector?.('.tm-timeline-left');
        const splitEl = leftEl?.closest?.('.tm-timeline-split');
        const tableEl = leftEl?.querySelector?.('#tmTimelineLeftTable');
        const splitterEl = splitEl?.querySelector?.('.tm-timeline-splitter');
        if (!leftEl || !splitEl || !tableEl) return;
        try {
            if (__tmTimelineSplitResizeOnMove) document.removeEventListener('mousemove', __tmTimelineSplitResizeOnMove);
            if (__tmTimelineSplitResizeOnUp) document.removeEventListener('mouseup', __tmTimelineSplitResizeOnUp);
        } catch (e) {}
        __tmTimelineSplitResizeOnMove = null;
        __tmTimelineSplitResizeOnUp = null;
        const startX = event.clientX;
        const startWidth = leftEl.getBoundingClientRect().width;
        const tableWidth = Number(tableEl.dataset?.tmTableWidth) || Number.parseFloat(tableEl.style.width) || startWidth;
        const containerWidth = __tmGetTimelinePaneConstraintWidth(splitEl);
        __tmTimelineSplitResizeState = { startX, startWidth, leftEl, tableWidth, containerWidth, splitterEl };

        const resolveNext = (preferredWidth) => __tmResolveTimelinePaneLayout(
            preferredWidth,
            __tmTimelineSplitResizeState?.tableWidth,
            __tmTimelineSplitResizeState?.containerWidth
        );
        const applyNext = (layout) => {
            if (!__tmTimelineSplitResizeState || !layout) return;
            __tmApplyTimelinePaneLayout(
                __tmTimelineSplitResizeState.leftEl,
                __tmTimelineSplitResizeState.splitterEl,
                layout
            );
        };

        const onMove = (ev) => {
            if (!__tmTimelineSplitResizeState) return;
            const dx = ev.clientX - __tmTimelineSplitResizeState.startX;
            applyNext(resolveNext(__tmTimelineSplitResizeState.startWidth + dx));
        };
        const onUp = async (ev) => {
            if (!__tmTimelineSplitResizeState) return;
            const dx = ev.clientX - __tmTimelineSplitResizeState.startX;
            const next = resolveNext(__tmTimelineSplitResizeState.startWidth + dx).width;
            __tmTimelineSplitResizeState = null;
            try { document.removeEventListener('mousemove', onMove); } catch (e) {}
            try { document.removeEventListener('mouseup', onUp); } catch (e) {}
            __tmTimelineSplitResizeOnMove = null;
            __tmTimelineSplitResizeOnUp = null;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            SettingsStore.data.timelineLeftWidth = next;
            try { await SettingsStore.save(); } catch (e) {}
        };

        __tmTimelineSplitResizeOnMove = onMove;
        __tmTimelineSplitResizeOnUp = onUp;
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };

    window.tmTimelineSplitResizeKeydown = function(event) {
        if (event?.key !== 'ArrowLeft' && event?.key !== 'ArrowRight') return;
        try { event.preventDefault(); } catch (e) {}
        try { event.stopPropagation(); } catch (e) {}
        const splitterEl = event?.currentTarget;
        const splitEl = splitterEl?.closest?.('.tm-timeline-split');
        const leftEl = splitEl?.querySelector?.('.tm-timeline-left');
        const tableEl = leftEl?.querySelector?.('#tmTimelineLeftTable');
        if (!splitEl || !leftEl || !tableEl) return;

        const currentWidth = leftEl.getBoundingClientRect().width;
        const tableWidth = Number(tableEl.dataset?.tmTableWidth) || Number.parseFloat(tableEl.style.width) || currentWidth;
        const step = event.shiftKey ? 64 : 16;
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const layout = __tmResolveTimelinePaneLayout(
            currentWidth + direction * step,
            tableWidth,
            __tmGetTimelinePaneConstraintWidth(splitEl)
        );
        __tmApplyTimelinePaneLayout(leftEl, splitterEl, layout);
        SettingsStore.data.timelineLeftWidth = layout.width;
        try { SettingsStore.save().catch(() => {}); } catch (e) {}
    };

    window.tmStartTimelineContentResize = function(event) {
        try { event.preventDefault(); } catch (e) {}
        try { event.stopPropagation(); } catch (e) {}
        const th = event.target.closest('th');
        if (!th) return;
        try {
            if (__tmTimelineContentResizeOnMove) document.removeEventListener('mousemove', __tmTimelineContentResizeOnMove);
            if (__tmTimelineContentResizeOnUp) document.removeEventListener('mouseup', __tmTimelineContentResizeOnUp);
        } catch (e) {}
        __tmTimelineContentResizeOnMove = null;
        __tmTimelineContentResizeOnUp = null;
        const startX = event.clientX;
        const table = state.modal?.querySelector?.('#tmTimelineLeftTable');
        const col = state.modal?.querySelector?.('#tmTimelineColContent');
        const startWidth = th.getBoundingClientRect().width;
        const startW = Number.isFinite(startWidth) ? startWidth : th.offsetWidth;
        const initialTableWidth = Number(table?.dataset?.tmTableWidth) || Number.parseFloat(table?.style?.width) || startW;

        const onMove = (ev) => {
            const dx = ev.clientX - startX;
            const next = Math.max(10, Math.min(800, Math.round(startW + dx)));
            if (col) col.style.width = `${next}px`;
            th.style.width = `${next}px`;
            th.style.minWidth = `${next}px`;
            th.style.maxWidth = `${next}px`;
            const total = Math.round(initialTableWidth - startW + next);
            if (table) {
                table.dataset.tmTableWidth = String(total);
                table.style.width = `${total}px`;
                table.style.minWidth = `${total}px`;
                table.style.maxWidth = `${total}px`;
            }
            const leftEl = table?.closest?.('.tm-timeline-left');
            const splitEl = leftEl?.closest?.('.tm-timeline-split');
            if (leftEl && splitEl) {
                const layout = __tmResolveTimelinePaneLayout(
                    leftEl.getBoundingClientRect().width,
                    total,
                    __tmGetTimelinePaneConstraintWidth(splitEl)
                );
                const splitterEl = splitEl.querySelector?.('.tm-timeline-splitter');
                __tmApplyTimelinePaneLayout(leftEl, splitterEl, layout);
            }
        };

        const onUp = async (ev) => {
            const dx = ev.clientX - startX;
            const next = Math.max(10, Math.min(800, Math.round(startW + dx)));
            try { document.removeEventListener('mousemove', onMove); } catch (e) {}
            try { document.removeEventListener('mouseup', onUp); } catch (e) {}
            __tmTimelineContentResizeOnMove = null;
            __tmTimelineContentResizeOnUp = null;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';

            SettingsStore.data.timelineContentWidth = next;
            try { await SettingsStore.save(); } catch (e) {}
            render();
        };

        __tmTimelineContentResizeOnMove = onMove;
        __tmTimelineContentResizeOnUp = onUp;
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };

    window.tmStartWhiteboardSidebarResize = function(event) {
        try { event.preventDefault(); } catch (e) {}
        try { event.stopPropagation(); } catch (e) {}
        if (SettingsStore.data.whiteboardSidebarCollapsed) return;
        const layout = state.modal?.querySelector?.('.tm-whiteboard-layout');
        const sidebar = layout?.querySelector?.('.tm-whiteboard-sidebar');
        if (!layout || !sidebar) return;
        try {
            if (__tmWhiteboardSidebarResizeOnMove) document.removeEventListener('mousemove', __tmWhiteboardSidebarResizeOnMove);
            if (__tmWhiteboardSidebarResizeOnUp) document.removeEventListener('mouseup', __tmWhiteboardSidebarResizeOnUp);
        } catch (e) {}
        __tmWhiteboardSidebarResizeOnMove = null;
        __tmWhiteboardSidebarResizeOnUp = null;
        const startX = event.clientX;
        const startWidth = sidebar.getBoundingClientRect().width;
        __tmWhiteboardSidebarResizeState = { startX, startWidth, layout };

        const onMove = (ev) => {
            if (!__tmWhiteboardSidebarResizeState) return;
            const dx = ev.clientX - __tmWhiteboardSidebarResizeState.startX;
            const next = Math.max(220, Math.min(520, Math.round(__tmWhiteboardSidebarResizeState.startWidth + dx)));
            const el = __tmWhiteboardSidebarResizeState.layout;
            el.style.setProperty('--tm-wb-sidebar-width', `${next}px`);
        };
        const onUp = async (ev) => {
            if (!__tmWhiteboardSidebarResizeState) return;
            const dx = ev.clientX - __tmWhiteboardSidebarResizeState.startX;
            const next = Math.max(220, Math.min(520, Math.round(__tmWhiteboardSidebarResizeState.startWidth + dx)));
            __tmWhiteboardSidebarResizeState = null;
            try { document.removeEventListener('mousemove', onMove); } catch (e) {}
            try { document.removeEventListener('mouseup', onUp); } catch (e) {}
            __tmWhiteboardSidebarResizeOnMove = null;
            __tmWhiteboardSidebarResizeOnUp = null;
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            SettingsStore.data.whiteboardSidebarWidth = next;
            try { await SettingsStore.save(); } catch (e) {}
        };

        __tmWhiteboardSidebarResizeOnMove = onMove;
        __tmWhiteboardSidebarResizeOnUp = onUp;
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };

    window.tmWhiteboardSidebarScroll = function(event) {
        const scroller = event?.currentTarget;
        if (!(scroller instanceof HTMLElement)) return;
        const sidebar = scroller.closest('.tm-whiteboard-sidebar');
        const scrollbar = sidebar?.querySelector('.tm-whiteboard-sidebar-scrollbar');
        const thumb = scrollbar?.querySelector('.tm-whiteboard-sidebar-scrollbar-thumb');
        if (!(sidebar instanceof HTMLElement)) return;
        const scrollingClass = 'tm-whiteboard-sidebar--scrolling';
        const viewportHeight = Number(scroller.clientHeight) || 0;
        const contentHeight = Number(scroller.scrollHeight) || 0;
        const hasOverflow = contentHeight > viewportHeight + 1;
        sidebar.classList.toggle(scrollingClass, hasOverflow);
        try { clearTimeout(scroller.__tmWhiteboardScrollHideTimer); } catch (e) {}
        if (!hasOverflow) return;
        if (thumb instanceof HTMLElement && scrollbar instanceof HTMLElement) {
            const trackHeight = Math.max(0, Number(scrollbar.clientHeight) || viewportHeight - 6);
            const thumbHeight = Math.min(trackHeight, Math.max(28, Math.round(trackHeight * viewportHeight / contentHeight)));
            const travel = Math.max(0, trackHeight - thumbHeight);
            const progress = Math.min(1, Math.max(0, Number(scroller.scrollTop) / Math.max(1, contentHeight - viewportHeight)));
            thumb.style.height = `${thumbHeight}px`;
            thumb.style.transform = `translateY(${Math.round(travel * progress)}px)`;
        }
        scroller.__tmWhiteboardScrollHideTimer = setTimeout(() => {
            try { sidebar.classList.remove(scrollingClass); } catch (e) {}
            scroller.__tmWhiteboardScrollHideTimer = 0;
        }, 650);
    };
