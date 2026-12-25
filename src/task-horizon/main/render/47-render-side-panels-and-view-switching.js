    function __tmShouldShowCalendarSideDock() {
        if (state.homepageOpen) return false;
        // Prefer this module's live state. A stale runtime facade during a
        // dev reload can otherwise report the previous task view.
        const mode = String(state.viewMode || '').trim()
            || globalThis.__tmRuntimeState?.getViewMode?.('')
            || '';
        if (!SettingsStore.data.calendarSideDockEnabled) return false;
        return __tmCalendarSideDockSupportsViewMode(mode);
    }

    const __TM_CALENDAR_SIDE_DOCK_VIEW_MODES = new Set([
        'list',
        'checklist',
        'timeline',
        'kanban',
        'comboBoard',
        'whiteboard',
    ]);

    function __tmCalendarSideDockSupportsViewMode(modeInput) {
        return __TM_CALENDAR_SIDE_DOCK_VIEW_MODES.has(String(modeInput || '').trim());
    }

    function __tmHasMountedCalendarSideDock() {
        const modal = state.modal instanceof Element ? state.modal : null;
        if (!modal || !document.body.contains(modal) || !__tmShouldShowCalendarSideDock()) return false;
        return !!modal.querySelector('.tm-calendar-side-dock #tmCalendarSideDockTimeline');
    }

    function __tmCalendarDockGetDateKey() {
        const raw = String(state.calendarDockDate || '').trim();
        if (raw) return __tmNormalizeDateOnly(raw) || raw;
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const key = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        state.calendarDockDate = key;
        return key;
    }

    function __tmCalendarDockLabel(dateKey) {
        const ts = __tmParseTimeToTs(String(dateKey || '').trim());
        if (!ts) return String(dateKey || '');
        const d = new Date(ts);
        const week = [__tmT('date.weekday.short.0'), __tmT('date.weekday.short.1'), __tmT('date.weekday.short.2'), __tmT('date.weekday.short.3'), __tmT('date.weekday.short.4'), __tmT('date.weekday.short.5'), __tmT('date.weekday.short.6')];
        return __tmT("date.monthDayWeekday", { value1: d.getMonth() + 1, value2: d.getDate(), value3: week[d.getDay()] });
    }

    function __tmSetCalendarSideDockDragHidden(hidden) {
        const next = !!hidden;
        state.calendarSideDockDragHidden = next;
        const layout = state.modal?.querySelector?.('.tm-main-body-with-cal-dock');
        if (!(layout instanceof HTMLElement)) return false;
        if (!layout.querySelector('.tm-calendar-side-dock')) return false;
        try {
            layout.classList.toggle('tm-main-body-with-cal-dock--calendar-dock-hidden', next);
        } catch (e) {
            return false;
        }
        if (!next) {
            try {
                requestAnimationFrame(() => {
                    try { globalThis.__tmCalendar?.refreshSideDayLayout?.(); } catch (e2) {}
                });
            } catch (e) {}
        }
        return true;
    }

    function __tmSetCalendarSideDockEnabledInPlace(enabled) {
        const next = !!enabled;
        const layout = state.modal?.querySelector?.('.tm-main-body-with-cal-dock');
        const dock = layout?.querySelector?.('.tm-calendar-side-dock');
        const timelineRoot = layout?.querySelector?.('#tmCalendarSideDockTimeline');
        if (!(layout instanceof HTMLElement) || !(dock instanceof HTMLElement) || !(timelineRoot instanceof HTMLElement)) return false;
        try { layout.classList.toggle('tm-main-body-with-cal-dock--calendar-dock-disabled', !next); } catch (e) { return false; }
        if (next) {
            try { globalThis.__tmCalendar?.refreshSideDayLayout?.(); } catch (e) {}
        }
        return true;
    }

    function __tmCalendarDockBuildPanelHtml() {
        return `
            <div id="tmCalendarSideDockTimeline" class="tm-calendar-side-dock-timeline"></div>
        `;
    }

    function __tmCalendarDockMountTimeline(timelineRoot) {
        if (!(timelineRoot instanceof HTMLElement)) return false;
        if (!globalThis.__tmCalendar || typeof globalThis.__tmCalendar.mountSideDayTimeline !== 'function') return false;
        const modal = state.modal;
        const viewMode = globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
        const dragHost = (() => {
            if (!(modal instanceof Element)) return null;
            if (viewMode === 'timeline') return modal.querySelector('#tmTimelineLeftTable tbody');
            if (viewMode === 'kanban') return modal.querySelector('.tm-body.tm-body--kanban');
            if (viewMode === 'checklist') return modal.querySelector('.tm-checklist-items');
            return modal.querySelector('#tmTaskTable tbody');
        })();
        return globalThis.__tmCalendar.mountSideDayTimeline(timelineRoot, {
            settingsStore: SettingsStore,
            date: __tmCalendarDockGetDateKey(),
            onDateChange: (date) => { if (date) state.calendarDockDate = date; },
            resolveTask: (taskId) => {
                const tid = String(taskId || '').trim();
                return globalThis.__tmTaskBoundary?.getTask?.(tid) || null;
            },
            dragHost: dragHost || modal,
            enableExternalDrag: true,
            allowInactiveFullLoad: true,
        });
    }

    function __tmCalendarDockMount(attempt = 0, mountToken = '') {
        const root = state.modal?.querySelector?.('#tmCalendarSideDockPanel');
        if (!(root instanceof HTMLElement)) return;
        const openingAnimationModal = state.modal;
        if (state.calendarSideDockOpeningAnimation === true) {
            try {
                requestAnimationFrame(() => {
                    if (state.modal !== openingAnimationModal) return;
                    if (state.calendarSideDockOpeningAnimation !== true || !__tmShouldShowCalendarSideDock()) return;
                    const layout = openingAnimationModal?.querySelector?.('.tm-main-body-with-cal-dock');
                    if (!(layout instanceof HTMLElement)) return;
                    layout.classList.remove('tm-main-body-with-cal-dock--calendar-dock-disabled');
                    state.calendarSideDockOpeningAnimation = false;
                });
            } catch (e) {
                try {
                    const layout = openingAnimationModal?.querySelector?.('.tm-main-body-with-cal-dock');
                    layout?.classList?.remove?.('tm-main-body-with-cal-dock--calendar-dock-disabled');
                } catch (e2) {}
                state.calendarSideDockOpeningAnimation = false;
            }
        }
        const token = mountToken || `${Date.now()}:${Math.random()}`;
        if (!mountToken) state.calendarSideDockMountToken = token;
        let timelineRoot = root.querySelector('#tmCalendarSideDockTimeline');
        if (!(timelineRoot instanceof HTMLElement) || attempt <= 0) {
            root.innerHTML = __tmCalendarDockBuildPanelHtml();
            timelineRoot = root.querySelector('#tmCalendarSideDockTimeline');
        }
        if (!(timelineRoot instanceof HTMLElement)) return;
        const ensureCalendarAssets = globalThis.__taskHorizonEnsureCalendarAssets;
        if (!globalThis.__tmCalendar && typeof ensureCalendarAssets === 'function') {
            timelineRoot.innerHTML = `<div class="tm-calendar-dock-message">${__tmT("task.calendarModuleLoading")}</div>`;
            Promise.resolve().then(() => ensureCalendarAssets()).then(() => {
                if (state.calendarSideDockMountToken !== token) return;
                if (!root.isConnected || (state.modal && !state.modal.contains(root))) return;
                if (!__tmShouldShowCalendarSideDock()) return;
                __tmCalendarDockMount(0, token);
            }).catch(() => {
                if (timelineRoot.isConnected) timelineRoot.innerHTML = `<div class="tm-calendar-dock-message">${__tmT("task.failedToLoadTheCalendarModule")}</div>`;
            });
            return;
        }
        if (!globalThis.__tmCalendar || typeof globalThis.__tmCalendar.mountSideDayTimeline !== 'function') {
            timelineRoot.innerHTML = `<div class="tm-calendar-dock-message">${__tmT("task.calendarModuleLoading")}</div>`;
            if (attempt < 80) {
                try {
                    setTimeout(() => {
                        try {
                            if (state.calendarSideDockMountToken !== token) return;
                            if (!root.isConnected || (state.modal && !state.modal.contains(root))) return;
                            if (!__tmShouldShowCalendarSideDock()) return;
                            __tmCalendarDockMount(attempt + 1, token);
                        } catch (e2) {}
                    }, attempt < 8 ? 80 : 160);
                } catch (e) {}
            } else {
                timelineRoot.innerHTML = `<div class="tm-calendar-dock-message">${__tmT("task.calendarModuleIsNotLoaded")}</div>`;
            }
            return;
        }
        const ok = __tmCalendarDockMountTimeline(timelineRoot);
        if (!ok) {
            timelineRoot.innerHTML = `<div class="tm-calendar-dock-message">${__tmT("task.calendarInitializationFailed")}</div>`;
            return;
        }
        if (state.calendarSideDockMountToken === token) state.calendarSideDockMountToken = '';
        // The engine already owns the initial date. Navigating to it again
        // while its sources are loading would restart the same range query.
        try {
            requestAnimationFrame(() => {
                if (!root.isConnected || !__tmShouldShowCalendarSideDock()) return;
                try { globalThis.__tmCalendar?.refreshSideDayLayout?.(); } catch (e) {}
            });
        } catch (e) {}
    }

    window.tmCalendarDockShiftDay = function(delta) {
        const d = Number(delta) || 0;
        if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.shiftSideDay === 'function') {
            const ok = globalThis.__tmCalendar.shiftSideDay(d);
            if (ok && typeof globalThis.__tmCalendar.getSideDayDate === 'function') {
                state.calendarDockDate = String(globalThis.__tmCalendar.getSideDayDate() || '').trim() || __tmCalendarDockGetDateKey();
            }
        } else {
            const baseTs = __tmParseTimeToTs(__tmCalendarDockGetDateKey());
            const base = baseTs ? new Date(baseTs) : new Date();
            base.setDate(base.getDate() + d);
            const pad = (n) => String(n).padStart(2, '0');
            state.calendarDockDate = `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
        }
        try { globalThis.__tmCalendar?.refreshSideDayLayout?.(); } catch (e) {}
    };

    window.tmCalendarDockToday = function() {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        state.calendarDockDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.setSideDayDate === 'function') {
            globalThis.__tmCalendar.setSideDayDate(state.calendarDockDate);
        }
        try { globalThis.__tmCalendar?.refreshSideDayLayout?.(); } catch (e) {}
    };

    window.tmStartCalendarSideDockResize = function(ev) {
        try { ev?.preventDefault?.(); } catch (e) {}
        const aside = state.modal?.querySelector?.('.tm-calendar-side-dock');
        if (!(aside instanceof HTMLElement)) return;
        const startX = Number(ev?.clientX) || 0;
        const startW = Math.max(260, Math.min(760, Math.round(aside.getBoundingClientRect().width || Number(SettingsStore.data.calendarSideDockWidth) || 340)));
        const layout = aside.closest('.tm-main-body-with-cal-dock');
        layout?.classList.add('tm-main-body-with-cal-dock--no-transition');
        const onMove = (e2) => {
            const x = Number(e2?.clientX) || 0;
            const delta = startX - x;
            const nextW = Math.max(260, Math.min(760, Math.round(startW + delta)));
            aside.style.width = `${nextW}px`;
            aside.style.minWidth = `${nextW}px`;
            aside.style.setProperty('--tm-calendar-side-dock-content-width', `${nextW}px`);
            SettingsStore.data.calendarSideDockWidth = nextW;
        };
        const onUp = async () => {
            layout?.classList.remove('tm-main-body-with-cal-dock--no-transition');
            try { globalThis.__tmRuntimeEvents?.off?.(document, 'mousemove', onMove, true); } catch (e2) {}
            try { globalThis.__tmRuntimeEvents?.off?.(document, 'mouseup', onUp, true); } catch (e2) {}
            try { await SettingsStore.save(); } catch (e2) {}
        };
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'mousemove', onMove, true); } catch (e2) {}
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'mouseup', onUp, true); } catch (e2) {}
    };

    window.tmToggleCalendarSideDock = async function(enabled) {
        const next = (typeof enabled === 'boolean') ? enabled : !SettingsStore.data.calendarSideDockEnabled;
        SettingsStore.data.calendarSideDockEnabled = !!next;
        const persist = () => {
            try {
                const pendingSave = SettingsStore.save();
                Promise.resolve(pendingSave).catch(() => {});
            } catch (e) {}
        };
        // Keep the mounted side-day calendar alive while toggling visibility. A full shell
        // render destroys/recreates the calendar engine and makes reopening the dock look like a reload.
        // Apply the visual state first, then persist without blocking the interaction.
        const viewMode = globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
        const layout = state.modal?.querySelector?.('.tm-main-body-with-cal-dock');
        const suppressTransition = viewMode === 'checklist' && layout instanceof HTMLElement;
        if (suppressTransition) layout.classList.add('tm-main-body-with-cal-dock--no-transition');
        if (__tmSetCalendarSideDockEnabledInPlace(next)) {
            state.calendarSideDockOpeningAnimation = false;
            // Checklist detail layout depends on whether the calendar dock is
            // shown: with the dock it uses a sheet, without it a right drawer.
            // Rebuild only the checklist body so closing the dock restores the
            // previously selected task in the correct detail surface.
            if (viewMode === 'checklist' && typeof __tmRerenderChecklistInPlace === 'function') {
                try {
                    state.listDomRenderSignature = '';
                    __tmRerenderChecklistInPlace(state.modal, { reason: 'calendar-side-dock-toggle' });
                } catch (e) {}
            }
            if (suppressTransition) {
                try { requestAnimationFrame(() => layout.classList.remove('tm-main-body-with-cal-dock--no-transition')); } catch (e) { layout.classList.remove('tm-main-body-with-cal-dock--no-transition'); }
            }
            persist();
            return next;
        }
        if (suppressTransition) layout.classList.remove('tm-main-body-with-cal-dock--no-transition');
        // The dock was not mounted (for example, it was disabled before this view opened).
        // In that case a normal render is still required to create its host.
        state.calendarSideDockOpeningAnimation = next;
        render();
        persist();
        return next;
    };

    function __tmShouldShowAiSidebar() {
        if (!__tmIsAiFeatureEnabled()) return false;
        if (typeof window.tmLicenseHasFeature === 'function' && !window.tmLicenseHasFeature('pro')) return false;
        if (!SettingsStore.data.aiSideDockEnabled) return false;
        if (state.homepageOpen) return true;
        const mode = globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
        return mode === 'list' || mode === 'checklist' || mode === 'timeline' || mode === 'kanban' || mode === 'comboBoard' || mode === 'whiteboard' || mode === 'calendar';
    }

    function __tmAiUsesOverlayPanel() {
        return __tmIsMobileDevice() || __tmIsDockHost();
    }

    async function __tmMountAiSidebarHost(payload) {
        const useOverlayPanel = __tmAiUsesOverlayPanel();
        const selector = useOverlayPanel ? '#tmAiMobileSidebarPanel' : '#tmAiSidebarPanel';
        let host = state.modal?.querySelector?.(selector);
        if (!(host instanceof HTMLElement)) return false;
        const ready = await __tmEnsureAiRuntimeLoaded();
        if (!ready) return false;
        host = state.modal?.querySelector?.(selector);
        if (!(host instanceof HTMLElement) || !host.isConnected) return false;
        if (globalThis.__tmAI?.mountSidebar) {
            try { await globalThis.__tmAI.mountSidebar(host, { mobile: useOverlayPanel }); } catch (e) {}
        }
        if (payload && !payload.__tmAiPendingOpen && globalThis.__tmAI?.openSidebar) {
            try { await globalThis.__tmAI.openSidebar(payload); } catch (e) {}
        }
        return true;
    }

    window.tmStartAiSideDockResize = function(ev) {
        try { ev?.preventDefault?.(); } catch (e) {}
        const aside = state.modal?.querySelector?.('.tm-ai-side-dock');
        if (!(aside instanceof HTMLElement)) return;
        const startX = Number(ev?.clientX) || 0;
        const startW = Math.max(320, Math.min(720, Math.round(aside.getBoundingClientRect().width || Number(state.aiSidebarWidth) || 380)));
        const onMove = (e2) => {
            const x = Number(e2?.clientX) || 0;
            const delta = startX - x;
            const nextW = Math.max(320, Math.min(720, Math.round(startW + delta)));
            state.aiSidebarWidth = nextW;
            aside.style.width = `${nextW}px`;
            aside.style.minWidth = `${nextW}px`;
        };
        const onUp = () => {
            try { globalThis.__tmRuntimeEvents?.off?.(document, 'mousemove', onMove, true); } catch (e2) {}
            try { globalThis.__tmRuntimeEvents?.off?.(document, 'mouseup', onUp, true); } catch (e2) {}
            try { Storage.set('tm_ai_sidebar_width', Number(state.aiSidebarWidth) || 380); } catch (e2) {}
        };
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'mousemove', onMove, true); } catch (e2) {}
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'mouseup', onUp, true); } catch (e2) {}
    };

    window.tmCloseAiSidebar = function() {
        SettingsStore.data.aiSideDockEnabled = false;
        try { SettingsStore.save()?.catch?.(() => {}); } catch (e) {}
        if (__tmAiUsesOverlayPanel()) {
            state.aiMobilePanelOpen = false;
        } else {
            state.aiSidebarOpen = false;
            try { Storage.set('tm_ai_sidebar_open', false); } catch (e) {}
        }
        render();
    };

    window.tmToggleAiSideDock = async function(enabled) {
        const next = (typeof enabled === 'boolean') ? enabled : !SettingsStore.data.aiSideDockEnabled;
        if (next && typeof window.tmRequireFullFeature === 'function' && !window.tmRequireFullFeature('ai-workbench', __tmT("ai.aiWorkbench"))) return false;
        SettingsStore.data.aiSideDockEnabled = !!next;
        try { await SettingsStore.save(); } catch (e) {}
        if (!next) {
            if (__tmAiUsesOverlayPanel()) {
                state.aiMobilePanelOpen = false;
            } else {
                state.aiSidebarOpen = false;
                try { Storage.set('tm_ai_sidebar_open', false); } catch (e) {}
            }
            render();
            return false;
        }
        return await window.tmOpenAiSidebar({ __tmAiPendingOpen: true });
    };

    window.tmToggleAiSidebar = async function(payload) {
        if (__tmAiUsesOverlayPanel()) {
            if (state.aiMobilePanelOpen) return window.tmCloseAiSidebar();
            return await window.tmOpenAiSidebar(payload);
        }
        if (state.aiSidebarOpen) return window.tmCloseAiSidebar();
        return await window.tmOpenAiSidebar(payload);
    };

    async function __tmPrepareChecklistDetailForAiSidebar() {
        if (__tmAiUsesOverlayPanel() || state.homepageOpen) return true;
        const mode = globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
        if (mode !== 'checklist') return true;
        let panel = null;
        try { panel = __tmResolveChecklistDetailPanel(state.modal).panel; } catch (e) { panel = null; }
        if (panel instanceof HTMLElement) {
            const saved = await __tmFlushTaskDetailBeforeClose(panel, { consumeHandoff: false });
            if (!saved) return false;
            try { panel.__tmTaskDetailCloseInlinePopover?.(); } catch (e) {}
        }
        state.checklistDetailSheetOpen = false;
        state.checklistDetailSheetFullscreen = false;
        return true;
    }

    window.tmMultiSelectSendToAi = async function() {
        const taskIds = __tmGetMultiSelectedTaskIds();
        if (!taskIds.length) {
            try { hint(__tmT("task.selectTasksFirst"), 'info'); } catch (e) {}
            return false;
        }
        return await window.tmOpenAiSidebar({
            selectedTaskIds: taskIds,
            draft: __tmT("task.continueWithTheseSelectedTasks", { length: taskIds.length }),
        });
    };

    window.tmOpenAiSidebar = async function(payload) {
        if (typeof window.tmRequireFullFeature === 'function' && !window.tmRequireFullFeature('ai-workbench', __tmT("ai.aiWorkbench"))) return false;
        if (SettingsStore.data.aiSideDockEnabled !== true) {
            SettingsStore.data.aiSideDockEnabled = true;
            try { await SettingsStore.save(); } catch (e) {}
        }
        try {
            if (!await __tmPrepareChecklistDetailForAiSidebar()) return false;
        } catch (e) {
            return false;
        }
        if (__tmAiUsesOverlayPanel()) {
            state.aiMobilePanelOpen = true;
        } else {
            state.aiSidebarOpen = true;
            try { Storage.set('tm_ai_sidebar_open', true); } catch (e) {}
        }
        const canRenderInCurrentHost = __tmIsPluginVisibleNow();
        if (!canRenderInCurrentHost) {
            await openManager({ preserveViewMode: true, skipLoadingHint: true });
        }
        try { render(); } catch (e) {}
        try { await __tmMountAiSidebarHost(payload); } catch (e) {}
        return true;
    };

    window.tmOpenHomepage = async function() {
        if (typeof __tmShortcuts !== 'undefined') __tmShortcuts.updateContext({ viewId: 'home' });
        state.attachmentLibraryOpen = false;
        state.homepageOpen = true;
        try { Storage.set('tm_homepage_open', true); } catch (e) {}
        const canRenderInCurrentDockHost = __tmIsDockHost()
            && (globalThis.__tmRuntimeState?.hasLiveModal?.() ?? (state.modal && document.body.contains(state.modal)));
        if (!canRenderInCurrentDockHost) {
            await openManager({ preserveViewMode: true, skipLoadingHint: true });
        }
        try { render(); } catch (e) {}
        return true;
    };

    window.tmCloseHomepage = function() {
        if (typeof __tmShortcuts !== 'undefined') __tmShortcuts.updateContext({ viewId: state.viewMode });
        state.homepageOpen = false;
        try { __tmInvalidateHomepageMount(); } catch (e) {}
        try { Storage.set('tm_homepage_open', false); } catch (e) {}
        render();
        return false;
    };

    window.tmOpenAttachmentLibrary = async function(ev) {
        try { ev?.preventDefault?.(); } catch (e) {}
        try { ev?.stopPropagation?.(); } catch (e) {}
        state.attachmentLibraryOpen = true;
        state.homepageOpen = false;
        try { __tmInvalidateHomepageMount(); } catch (e) {}
        try { Storage.set('tm_homepage_open', false); } catch (e) {}
        const canRenderInCurrentDockHost = __tmIsDockHost()
            && (globalThis.__tmRuntimeState?.hasLiveModal?.() ?? (state.modal && document.body.contains(state.modal)));
        if (!canRenderInCurrentDockHost) {
            await openManager({ preserveViewMode: true, skipLoadingHint: true });
        }
        try {
            await __tmRefreshAttachmentLibraryRealAttrs({ saveMetaNow: true });
        } catch (e) {}
        try { render(); } catch (e) {}
        return true;
    };

    window.tmCloseAttachmentLibrary = function(ev) {
        try { ev?.preventDefault?.(); } catch (e) {}
        try { ev?.stopPropagation?.(); } catch (e) {}
        state.attachmentLibraryOpen = false;
        render();
        return false;
    };

    window.tmToggleAttachmentLibrary = async function(ev) {
        try { ev?.preventDefault?.(); } catch (e) {}
        try { ev?.stopPropagation?.(); } catch (e) {}
        if (state.attachmentLibraryOpen) return window.tmCloseAttachmentLibrary();
        return await window.tmOpenAttachmentLibrary();
    };

    window.tmToggleHomepage = async function(ev) {
        try { ev?.preventDefault?.(); } catch (e) {}
        try { ev?.stopPropagation?.(); } catch (e) {}
        if (state.homepageOpen) return window.tmCloseHomepage();
        return await window.tmOpenHomepage();
    };

    const __TM_BODY_ONLY_VIEW_SWITCH_MODES = new Set(['list', 'checklist', 'timeline', 'kanban', 'comboBoard', 'calendar', 'whiteboard']);

    function __tmGetCalendarScrollHost(rootEl) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!root) return null;
        const monthScroller = root.querySelector('[data-tm-proto-month-scroll]');
        if (monthScroller instanceof HTMLElement) return monthScroller;
        const prototypeTimeScroller = root.querySelector('.tm-proto-time-scroll');
        if (prototypeTimeScroller instanceof HTMLElement) return prototypeTimeScroller;
        const preferred = root.querySelector('.fc-timegrid-body .fc-scroller');
        if (preferred instanceof HTMLElement && preferred.scrollHeight > preferred.clientHeight + 1) return preferred;
        const candidates = Array.from(root.querySelectorAll('.fc-scroller'));
        return candidates.find((item) => item instanceof HTMLElement && item.scrollHeight > item.clientHeight + 1)
            || (preferred instanceof HTMLElement ? preferred : null)
            || candidates.find((item) => item instanceof HTMLElement)
            || null;
    }

    function __tmCaptureBodyOnlyViewScroll(modeInput, modalEl) {
        const mode = String(modeInput || '').trim();
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return;
        state.viewScroll = state.viewScroll && typeof state.viewScroll === 'object' ? state.viewScroll : {};
        if (mode === 'timeline') {
            const globalScrollHost = __tmGetTimelineGlobalScrollHost(modal);
            const leftBody = modal.querySelector('#tmTimelineLeftBody');
            const ganttBody = modal.querySelector('#tmGanttBody');
            state.viewScroll.timeline = {
                top: Number(globalScrollHost?.scrollTop ?? leftBody?.scrollTop) || 0,
                left: Number(globalScrollHost?.scrollLeft ?? ganttBody?.scrollLeft) || 0,
            };
            return;
        }
        if (mode === 'kanban' || mode === 'comboBoard') {
            const body = modal.querySelector('.tm-body.tm-body--kanban');
            const cols = {};
            modal.querySelectorAll('.tm-kanban-col').forEach((col) => {
                const key = __tmGetKanbanColScrollKey(col);
                const colBody = col.querySelector?.('.tm-kanban-col-body');
                if (key && colBody instanceof HTMLElement) cols[key] = Number(colBody.scrollTop) || 0;
            });
            state.viewScroll[mode] = { groupId: body?.dataset?.tmBoardGroup || '', left: Number(body?.scrollLeft) || 0, cols };
            return;
        }
        if (mode === 'calendar') {
            const scroller = __tmGetCalendarScrollHost(modal.querySelector('#tmCalendarRoot'));
            state.viewScroll.calendar = {
                top: Number(scroller?.scrollTop) || 0,
                left: Number(scroller?.scrollLeft) || 0,
            };
            return;
        }
        if (mode === 'whiteboard') return;
        const pane = mode === 'checklist'
            ? modal.querySelector('.tm-checklist-scroll')
            : modal.querySelector('.tm-body.tm-body--list');
        state.viewScroll.list = {
            top: Number(pane?.scrollTop) || 0,
            left: Number(pane?.scrollLeft) || 0,
        };
    }

    function __tmRestoreBodyOnlyViewScroll(modeInput, modalEl) {
        const mode = String(modeInput || '').trim();
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return;
        const generation = state.__tmViewSwitchCommitGeneration;
        const apply = () => {
            if (!modal.isConnected || state.modal !== modal || state.viewMode !== mode
                || state.__tmViewSwitchCommitGeneration !== generation) return;
            if (mode === 'timeline') {
                const saved = state.viewScroll?.timeline || {};
                const top = Number(saved.top) || 0;
                const left = Number(saved.left) || 0;
                const globalScrollHost = __tmGetTimelineGlobalScrollHost(modal);
                const leftBody = modal.querySelector('#tmTimelineLeftBody');
                const ganttBody = modal.querySelector('#tmGanttBody');
                if (globalScrollHost instanceof HTMLElement) {
                    globalScrollHost.scrollTop = top;
                    globalScrollHost.scrollLeft = left;
                } else {
                    if (leftBody instanceof HTMLElement) leftBody.scrollTop = top;
                    if (ganttBody instanceof HTMLElement) {
                        ganttBody.scrollTop = top;
                        ganttBody.scrollLeft = left;
                    }
                }
                return;
            }
            if (mode === 'kanban' || mode === 'comboBoard') {
                const saved = __tmGetKanbanGroupScroll(mode);
                const body = modal.querySelector('.tm-body.tm-body--kanban');
                if (body instanceof HTMLElement) {
                    const left = Number(saved.left) || 0;
                    if (left) __tmSyncKanbanSnapMetrics(body);
                    body.scrollLeft = left;
                }
                const cols = saved.cols && typeof saved.cols === 'object' ? saved.cols : {};
                modal.querySelectorAll('.tm-kanban-col').forEach((col) => {
                    const key = __tmGetKanbanColScrollKey(col);
                    const colBody = col.querySelector?.('.tm-kanban-col-body');
                    if (key && colBody instanceof HTMLElement) colBody.scrollTop = Number(cols[key]) || 0;
                });
                return;
            }
            if (mode === 'calendar') {
                const saved = state.viewScroll?.calendar || {};
                const scroller = __tmGetCalendarScrollHost(modal.querySelector('#tmCalendarRoot'));
                if (scroller instanceof HTMLElement) {
                    scroller.scrollTop = Number(saved.top) || 0;
                    scroller.scrollLeft = Number(saved.left) || 0;
                }
                return;
            }
            if (mode === 'whiteboard') return;
            const saved = state.viewScroll?.list || {};
            const pane = mode === 'checklist'
                ? modal.querySelector('.tm-checklist-scroll')
                : modal.querySelector('.tm-body.tm-body--list');
            if (pane instanceof HTMLElement) {
                pane.scrollTop = Number(saved.top) || 0;
                pane.scrollLeft = Number(saved.left) || 0;
                try { pane.__tmChecklistScrollUpdateThumb?.(); } catch (e) {}
                try { pane.__tmTableScrollUpdateThumb?.(); } catch (e) {}
            }
        };
        try { apply(); } catch (e) {}
        try { requestAnimationFrame(() => requestAnimationFrame(apply)); } catch (e) {}
    }

    function __tmRenderBodyOnlyViewToolbarExtra(modeInput, scene) {
        const mode = String(modeInput || '').trim();
        if (mode === 'timeline') return scene?.showTopbarTimelineToolbar ? String(scene.timelineCompactToolbarGroupHtml || '') : '';
        // Calendar owns its sidebar trigger in the calendar toolbar on desktop;
        // mobile and dock hosts use the reusable topbar compact button instead.
        if (mode === 'calendar') return '';
        if (mode === 'whiteboard' && scene?.showWhiteboardAllTabsModeToggle) {
            return __tmRenderTopbarSelect({
                id: 'tmTopbarWhiteboardLayoutSelect',
                label: __tmT("task.whiteboardMode"),
                className: 'tm-kanban-mode-select tm-topbar-select--narrow',
                tooltip: __tmT("task.switchToWhiteboardMode"),
                options: __tmBuildWhiteboardLayoutMenuOptions(scene.whiteboardAllTabsLayoutMode),
            });
        }
        if (mode !== 'kanban') return '';
        return __tmRenderTopbarSelect({
            id: 'tmTopbarKanbanModeSelect',
            label: __tmT("task.kanbanMode"),
            className: 'tm-kanban-mode-select tm-topbar-select--narrow',
            tooltip: __tmT("task.switchToKanbanMode"),
            options: __tmBuildKanbanModeMenuOptions(),
        });
    }

    // Keep the fullscreen shell and its gestures mounted. Only the scope controls
    // and, on return, the documents behind the tabs depend on the board scope.
    function __tmSyncMobileBoardScope(modal, mode) {
        const title = modal.querySelector('.tm-topbar-row--brand .tm-title');
        const selectors = modal.querySelector('.tm-header-selectors');
        const tabs = modal.querySelector('.tm-doc-tabs-scroll');
        if (!title || !selectors || !tabs) return false;
        if (mode === __TM_CUSTOM_BOARD_VIEW_MODE) {
            const boardSet = __tmRenderCustomBoardSetTopbar();
            modal.querySelector('#tmTopbarDocQuickSelect')?.remove();
            title.querySelector('.tm-manager-title-label')?.remove();
            title.insertAdjacentHTML('beforeend', boardSet);
            selectors.replaceChildren();
            modal.setAttribute('data-tm-combo-board-shell', '1');
        } else {
            const items = __tmRenderDocTabItems(mode);
            const quickSelect = __tmRenderDocQuickSelect(__tmBuildDocGroupMenuOptions());
            const fields = __tmRenderRuleAndGroupSelectors(__tmBuildRuleMenuOptions(), __tmBuildGroupModeMenuOptions());
            title.querySelector('.tm-custom-board-topbar')?.remove();
            if (!__tmShouldUseCompactTopbarBrand()) {
                title.insertAdjacentHTML('beforeend', `<span class="tm-manager-title-label" data-tm-click-action="brand-title">${__tmT("common.taskManager")}</span>`);
            }
            title.insertAdjacentHTML('afterend', quickSelect);
            selectors.innerHTML = fields;
            tabs.innerHTML = items;
            modal.removeAttribute('data-tm-combo-board-shell');
        }
        __tmApplyDocTabsVisibilityClasses(modal);
        return true;
    }

    function __tmSyncCalendarTopbarActionForView(modeInput, modalEl) {
        const mode = String(modeInput || '').trim();
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return false;
        const actionNodes = Array.from(modal.querySelectorAll('[data-tm-topbar-action-id="calendarSidebar"]'));
        const compactToggleNodes = Array.from(modal.querySelectorAll('[data-tm-calendar-compact-toggle="1"]'));
        const hostUsesMobileUI = !!__tmHostUsesMobileUI()
            || modal.classList.contains('tm-modal--host-mobile-ui');
        const isMobile = !!__tmIsMobileDevice()
            || modal.classList.contains('tm-modal--mobile')
            || modal.classList.contains('tm-modal--runtime-mobile')
            || hostUsesMobileUI
            || !!modal.closest?.('[data-tm-ui-mode="mobile"]');
        const isRuntimeMobile = !!__tmIsRuntimeMobileClient()
            || modal.classList.contains('tm-modal--runtime-mobile');
        const isDockHost = !!__tmIsDockHost()
            || modal.classList.contains('tm-modal--dock')
            || !!modal.closest?.('[data-tm-host-mode="dock"]');
        const isDesktopCalendarHost = !isRuntimeMobile && (!isMobile || isDockHost);
        const show = __tmIsTopbarButtonVisible('calendarSidebar')
            && isDesktopCalendarHost
            && __tmCalendarSideDockSupportsViewMode(mode);
        const showCompact = mode === 'calendar'
            && __tmIsTopbarButtonVisible('calendarSidebar')
            && (isMobile || isRuntimeMobile || hostUsesMobileUI || isDockHost);
        // A hidden topbar action is intentionally absent when the user disabled it;
        // only require a fallback render when the target mode needs a visible action
        // but the current shell has no reusable placeholder.
        actionNodes.forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            node.style.display = show ? 'inline-flex' : 'none';
            node.setAttribute('aria-hidden', show ? 'false' : 'true');
        });
        compactToggleNodes.forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            node.classList.toggle('tm-calendar-sidebar-toggle-compact--visible', showCompact);
            // The shell keeps one reusable placeholder across body-only view
            // switches. Set the inline display state as well as the class so
            // a stale visible class or host stylesheet cannot leak the toggle
            // into non-calendar mobile views.
            node.style.display = showCompact ? 'inline-flex' : 'none';
            node.setAttribute('aria-hidden', showCompact ? 'false' : 'true');
        });
        return actionNodes.length > 0 || compactToggleNodes.length > 0 || (!show && !showCompact);
    }

    function __tmSyncBodyOnlyViewSwitcherButtons(modalEl, activeMode) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return;
        modal.querySelectorAll('[data-tm-view-mode]').forEach((button) => {
            const active = String(button.getAttribute('data-tm-view-mode') || '').trim() === activeMode;
            button.classList.toggle('tm-view-seg-item--active', active);
            button.setAttribute('data-state', active ? 'active' : 'inactive');
            button.setAttribute('aria-selected', active ? 'true' : 'false');
        });
    }

    function __tmShowViewSwitchPendingShell(nextMode, keepTaskLoading = false) {
        const modal = state.modal instanceof HTMLElement ? state.modal : null;
        if (!modal || !modal.isConnected) return null;
        __tmSyncBodyOnlyViewSwitcherButtons(modal, nextMode);
        modal.setAttribute('data-tm-view-switch-pending', String(nextMode || '').trim());
        const stage = modal.querySelector('.tm-main-stage');
        if (stage instanceof HTMLElement) {
            stage.classList.add('tm-main-stage--view-switch-pending');
            stage.setAttribute('aria-busy', 'true');
        }
        // Leave the current view visible until the next stage is ready.
        if (!keepTaskLoading || state.uiInlineLoadingOwner !== 'task-load') {
            try { __tmSetInlineLoading(true, { owner: 'view-switch', styleKind: 'topbar', delayMs: 180 }); } catch (e) {}
        }
        return modal;
    }

    function __tmClearViewSwitchPendingShell(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : null;
        if (!modal) return;
        modal.removeAttribute('data-tm-view-switch-pending');
        modal.removeAttribute('data-tm-board-scope-pending');
        globalThis.__tmScheduleDateRollupReconcile?.();
        const stage = modal.querySelector('.tm-main-stage');
        if (stage instanceof HTMLElement) {
            stage.classList.remove('tm-main-stage--view-switch-pending');
            if (state.modal !== modal || state.uiInlineLoadingOwner !== 'task-load') stage.removeAttribute('aria-busy');
        }
        try {
            if (state.modal === modal) __tmSetInlineLoading(false, { owner: 'view-switch' });
            else modal.querySelector('.tm-inline-loading-overlay')?.remove();
        } catch (e) {}
    }

    function __tmScheduleAfterNextPaint(callback) {
        if (typeof callback !== 'function') return false;
        // Observe the existing two callbacks, not a separately scheduled paint probe.
        const run = () => {
            try { callback(); } catch (e) {}
        };
        try {
            requestAnimationFrame(() => requestAnimationFrame(run));
        } catch (e) {
            try { setTimeout(run, 0); } catch (e2) { run(); }
        }
        return true;
    }

    function __tmScheduleViewSwitchCommit(generation, nextMode, callback) {
        // Awaiters must not read a same-named field from the outgoing body.
        // This covers the scheduled commit only, not subsequent background loads.
        return new Promise(resolve => {
            const run = () => {
                try {
                    if (Number(state.__tmViewSwitchCommitGeneration || 0) !== generation
                        || String(state.viewMode || '').trim() !== nextMode) {
                        return;
                    }
                    callback();
                } finally { resolve(); }
            };
            const scheduleAfterFeedbackPaint = () => {
                try { setTimeout(run, 0); } catch (e) { run(); }
            };
            try {
                requestAnimationFrame(scheduleAfterFeedbackPaint);
            } catch (e) {
                try { setTimeout(scheduleAfterFeedbackPaint, 0); } catch (e2) { run(); }
            }
        });
    }

    function __tmScheduleTimelineDateHydrationAfterViewSwitch(generation) {
        if (typeof __tmHydrateChecklistVisibleDateAttrs !== 'function') return false;
        const tasks = Array.isArray(state.filteredTasks) ? state.filteredTasks.slice() : [];
        if (!tasks.length) return false;
        const groupId = String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
        const activeDocId = String(state.activeDocId || 'all').trim() || 'all';
        Promise.resolve(__tmHydrateChecklistVisibleDateAttrs(tasks, {
            reason: 'view-switch-timeline',
            force: true,
        })).then((meta) => {
            if (!meta?.changed) return;
            if (Number(state.__tmViewSwitchCommitGeneration || 0) !== generation) return;
            if (String(state.viewMode || '').trim() !== 'timeline') return;
            if ((String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all') !== groupId) return;
            if ((String(state.activeDocId || 'all').trim() || 'all') !== activeDocId) return;
            __tmScheduleRender({
                withFilters: true,
                reason: 'view-switch-timeline-date-hydrated',
            });
        }).catch(() => null);
        return true;
    }

    function __tmMountCalendarViewRoot(modalEl, options = {}) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        const opts = (options && typeof options === 'object') ? options : {};
        const root = modal?.querySelector?.('#tmCalendarRoot');
        if (!(root instanceof HTMLElement)) return false;
        const ensureCalendarAssets = globalThis.__taskHorizonEnsureCalendarAssets;
        if (!globalThis.__tmCalendar && typeof ensureCalendarAssets === 'function') {
            root.innerHTML = `<div style="padding:12px;color:var(--tm-secondary-text);">${__tmT("task.calendarModuleLoading")}</div>`;
            Promise.resolve().then(() => ensureCalendarAssets()).then(() => {
                if (!root.isConnected || (state.modal && !state.modal.contains(root))) return;
                __tmMountCalendarViewRoot(modal, opts);
            }).catch(() => {
                if (root.isConnected) root.innerHTML = `<div style="padding:12px;color:var(--tm-secondary-text);">${__tmT("task.failedToLoadTheCalendarModule")}</div>`;
            });
            return true;
        }
        const mount = (attempt = 0) => {
            if (!root.isConnected || (state.modal && !state.modal.contains(root))) return;
            if (!SettingsStore.data.calendarEnabled) {
                root.innerHTML = `<div style="padding:12px;color:var(--tm-secondary-text);">${__tmT("task.theCalendarViewIsDisabledEnableItInSettings")}</div>`;
                return;
            }
            if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.mount === 'function') {
                const ok = globalThis.__tmCalendar.mount(root, { settingsStore: SettingsStore });
                if (!ok) {
                    root.innerHTML = `<div style="padding:12px;color:var(--tm-secondary-text);">${__tmT("task.calendarInitializationFailedMakeSureTheCalendarEngineIs")}</div>`;
                    return;
                }
                try { opts.onMounted?.(modal.querySelector('#tmCalendarRoot')); } catch (e) {}
                return;
            }
            if (attempt >= 80) {
                root.innerHTML = `<div style="padding:12px;color:var(--tm-secondary-text);">${__tmT("task.calendarModuleIsNotLoaded")}</div>`;
                return;
            }
            if (attempt === 0) {
                root.innerHTML = `<div style="padding:12px;color:var(--tm-secondary-text);">${__tmT("task.calendarModuleLoading")}</div>`;
            }
            try { setTimeout(() => mount(attempt + 1), attempt < 8 ? 80 : 160); } catch (e) {}
        };
        mount(0);
        return true;
    }

    function __tmBindBodyOnlyViewAfterSwitch(modeInput, modalEl, sceneInput = null) {
        const mode = String(modeInput || '').trim();
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        const scene = (sceneInput && typeof sceneInput === 'object') ? sceneInput : null;
        if (!(modal instanceof Element)) return false;
        if (mode === 'list') {
            if (!(modal.querySelector('.tm-body.tm-body--list') instanceof HTMLElement)) return false;
            try { __tmBindListScrollVisibility(modal); } catch (e) {}
            try { __tmBindAutoLoadMoreOnScroll(modal, 'list'); } catch (e) {}
        } else if (mode === 'checklist') {
            if (!(modal.querySelector('.tm-checklist-scroll') instanceof HTMLElement)) return false;
            try { __tmBindChecklistScrollVisibility(modal); } catch (e) {}
            try { __tmBindChecklistSheetTouchFallback(modal); } catch (e) {}
            try { __tmBindAutoLoadMoreOnScroll(modal, 'checklist'); } catch (e) {}
            try { __tmRefreshChecklistSelectionInPlace(modal, 'view-switch-body-only', { forceRebuild: true }); } catch (e) {}
        } else if (mode === 'timeline') {
            if (!__tmRerenderTimelineInPlace(modal, {
                rowModel: scene?.timelineRowModel,
                rangeRowModel: scene?.timelineFullRowModel,
                reuseLeftRows: true,
            })) return false;
            if (!__tmBindTimelineStageInteractions(modal)) return false;
        } else if (mode === 'kanban' || mode === __TM_CUSTOM_BOARD_VIEW_MODE) {
            if (!(modal.querySelector('.tm-body.tm-body--kanban') instanceof HTMLElement)) return false;
            try { __tmNormalizeKanbanDetailFloatHost(modal); } catch (e) {}
            try { __tmBindKanbanPan(modal); } catch (e) {}
            try { globalThis.__tmEnsureKanbanSubtaskWrapAutoSync?.(modal); } catch (e) {}
            try { __tmRefreshKanbanDetailInPlace(modal, { source: 'view-switch-body-only' }); } catch (e) {}
            try { __tmSyncKanbanHeadingModeSegmentedUi(modal); } catch (e) {}
        } else if (mode === 'calendar') {
            if (!__tmMountCalendarViewRoot(modal, {
                onMounted: () => __tmRestoreBodyOnlyViewScroll('calendar', modal),
            })) return false;
        } else if (mode === 'whiteboard') {
            if (!(modal.querySelector('.tm-body.tm-body--whiteboard') instanceof HTMLElement)) return false;
            try { __tmBindWhiteboardViewportInput(modal); } catch (e) {}
            try { __tmApplyWhiteboardTransform(); } catch (e) {}
            try { __tmScheduleWhiteboardEdgeRedraw(); } catch (e) {}
            try { __tmUpdateWhiteboardNavigator(); } catch (e) {}
        } else {
            return false;
        }
        try { __tmBindMobileDockHorizontalTouchScroll(modal); } catch (e) {}
        __tmScheduleAfterNextPaint(() => {
            if (state.modal !== modal || String(modal.getAttribute('data-tm-render-mode') || '').trim() !== mode) return;
            try { __tmBindMobileDockHorizontalTouchScroll(modal); } catch (e) {}
            try { __tmBindResponsiveTableResize(modal); } catch (e) {}
            try { __tmApplySearchHighlights(modal, state.searchKeyword); } catch (e) {}
            try { __tmApplyReminderTaskNameMarks(modal); } catch (e) {}
            try { __tmScheduleReminderTaskNameMarksRefresh(modal); } catch (e) {}
            try { __tmMarkFreshTaskTitles(modal); } catch (e) {}
            try { __tmBindFloatingTooltips(modal); } catch (e) {}
            try { __tmBindTopbarOverflowTooltips(modal); } catch (e) {}
            try { __tmSyncCurrentViewDomRenderSignature(mode); } catch (e) {}
        });
        return true;
    }

    function __tmReleaseDetachedViewStage(stageEl) {
        const stage = stageEl instanceof HTMLElement ? stageEl : null;
        if (!stage) return;
        const clear = () => {
            try { stage.replaceChildren(); } catch (e) {}
        };
        try {
            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(clear, { timeout: 500 });
                return;
            }
        } catch (e) {}
        try { setTimeout(clear, 48); } catch (e) { clear(); }
    }

    const __TM_PERSISTENT_SIDE_DOCKS = Object.freeze([
        Object.freeze({ key: 'calendar', selector: '.tm-calendar-side-dock', hostSelector: '#tmCalendarSideDockPanel', scrollSelector: '#tmCalendarSideDockTimeline', sceneKey: 'showCalendarSideDock' }),
        Object.freeze({ key: 'ai', selector: '.tm-ai-side-dock', hostSelector: '#tmAiSidebarPanel', scrollSelector: '.tm-agent-messages', sceneKey: 'showAiSideDock' }),
    ]);

    function __tmGetPersistentSideDockScrollHost(key, dockNode, scrollSelector) {
        const root = dockNode instanceof HTMLElement ? dockNode : null;
        if (!root) return null;
        const candidate = root.querySelector(scrollSelector);
        if (key === 'calendar') return __tmGetCalendarScrollHost(candidate);
        return candidate instanceof HTMLElement ? candidate : null;
    }

    function __tmCapturePersistentSideDockScroll(config, dockNode) {
        const scrollHost = __tmGetPersistentSideDockScrollHost(config.key, dockNode, config.scrollSelector);
        if (!(scrollHost instanceof HTMLElement)) return null;
        return {
            top: Number(scrollHost.scrollTop) || 0,
            left: Number(scrollHost.scrollLeft) || 0,
        };
    }

    function __tmRestorePersistentSideDockScroll(transfers) {
        const list = Array.isArray(transfers) ? transfers : [];
        const apply = () => {
            for (const transfer of list) {
                if (!transfer?.scrollSnapshot || !(transfer.currentNode instanceof HTMLElement) || !transfer.currentNode.isConnected) continue;
                const scrollHost = __tmGetPersistentSideDockScrollHost(transfer.key, transfer.currentNode, transfer.scrollSelector);
                if (!(scrollHost instanceof HTMLElement)) continue;
                scrollHost.scrollTop = Number(transfer.scrollSnapshot.top) || 0;
                scrollHost.scrollLeft = Number(transfer.scrollSnapshot.left) || 0;
            }
        };
        try { apply(); } catch (e) {}
        try { requestAnimationFrame(apply); } catch (e) {}
    }

    function __tmPreparePersistentSideDockTransfers(currentStage, nextStage, scene) {
        if (!(currentStage instanceof HTMLElement) || !(nextStage instanceof HTMLElement) || !scene) return null;
        const transfers = [];
        for (const config of __TM_PERSISTENT_SIDE_DOCKS) {
            const currentNodes = Array.from(currentStage.querySelectorAll(config.selector));
            const nextNodes = Array.from(nextStage.querySelectorAll(config.selector));
            const expectedCount = scene[config.sceneKey] === true ? 1 : 0;
            if (currentNodes.length !== expectedCount || nextNodes.length !== expectedCount) return null;
            if (!expectedCount) continue;
            const currentNode = currentNodes[0];
            const placeholderNode = nextNodes[0];
            if (!(currentNode instanceof HTMLElement) || !(placeholderNode instanceof HTMLElement)) return null;
            if (!(currentNode.querySelector(config.hostSelector) instanceof HTMLElement)) return null;
            transfers.push({
                key: config.key,
                currentNode,
                placeholderNode,
                scrollSelector: config.scrollSelector,
                scrollSnapshot: __tmCapturePersistentSideDockScroll(config, currentNode),
            });
        }
        return transfers;
    }

    function __tmCommitPersistentSideDockTransfers(transfers) {
        const list = Array.isArray(transfers) ? transfers : [];
        for (const transfer of list) {
            transfer.placeholderNode.replaceWith(transfer.currentNode);
        }
        return list;
    }

    function __tmPrepareCalendarSideDockFullRenderTransfer(modalEl) {
        if (state.__tmPreserveCalendarSideDockDuringRender !== true || !(modalEl instanceof HTMLElement)) return null;
        const config = __TM_PERSISTENT_SIDE_DOCKS.find((item) => item.key === 'calendar');
        const nodes = config ? Array.from(modalEl.querySelectorAll(config.selector)) : [];
        if (!config || nodes.length !== 1) return null;
        const currentNode = nodes[0];
        if (!(currentNode instanceof HTMLElement) || !(currentNode.querySelector(config.hostSelector) instanceof HTMLElement)) return null;
        const transfer = {
            key: config.key,
            currentNode,
            placeholderNode: null,
            scrollSelector: config.scrollSelector,
            scrollSnapshot: __tmCapturePersistentSideDockScroll(config, currentNode),
        };
        currentNode.remove();
        return transfer;
    }

    function __tmCommitCalendarSideDockFullRenderTransfer(transfer, modalEl, showCalendarSideDock) {
        if (!transfer || showCalendarSideDock !== true || !(modalEl instanceof HTMLElement)) return false;
        const placeholders = Array.from(modalEl.querySelectorAll('.tm-calendar-side-dock'));
        if (placeholders.length !== 1 || !(placeholders[0] instanceof HTMLElement)) return false;
        transfer.placeholderNode = placeholders[0];
        __tmCommitPersistentSideDockTransfers([transfer]);
        return true;
    }

    function __tmRenderPreservingCalendarSideDock() {
        const previous = state.__tmPreserveCalendarSideDockDuringRender === true;
        const previousShell = state.__tmPreserveShellDuringViewSwitchRender === true;
        state.__tmPreserveCalendarSideDockDuringRender = true;
        // Group switches and deferred verification also replace the whole
        // shell. Keep the visible shell until the replacement is mounted so
        // these paths do not flash a blank white frame like a hard re-render.
        state.__tmPreserveShellDuringViewSwitchRender = true;
        try {
            render();
        } finally {
            state.__tmPreserveCalendarSideDockDuringRender = previous;
            state.__tmPreserveShellDuringViewSwitchRender = previousShell;
        }
    }

    function __tmSyncPersistentSideDocksAfterViewSwitch(transfers, modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        const keys = new Set((Array.isArray(transfers) ? transfers : []).map((item) => String(item?.key || '').trim()));
        if (keys.has('calendar')) {
            const timelineRoot = modal?.querySelector?.('#tmCalendarSideDockTimeline');
            if (timelineRoot instanceof HTMLElement) {
                try { __tmCalendarDockMountTimeline(timelineRoot); } catch (e) {}
            }
        }
        __tmRestorePersistentSideDockScroll(transfers);
        if (keys.has('ai')) {
            __tmScheduleAfterNextPaint(() => {
                try { globalThis.__tmAI?.notifyTaskViewChanged?.(); } catch (e) {}
            });
        }
    }

    function __tmTrySwitchViewBodyInPlace(prevModeInput, nextModeInput) {
        const prevMode = String(prevModeInput || '').trim();
        const nextMode = String(nextModeInput || '').trim();
        if (!__TM_BODY_ONLY_VIEW_SWITCH_MODES.has(prevMode) || !__TM_BODY_ONLY_VIEW_SWITCH_MODES.has(nextMode)) return false;
        if (state.homepageOpen || state.attachmentLibraryOpen) return false;
        const modal = state.modal instanceof HTMLElement ? state.modal : null;
        if (!modal || !modal.isConnected) return false;
        if (modal.querySelector('.tm-ai-mobile-shell,.tm-checklist-sheet--open,.tm-task-detail-inline-popover')) return false;
        const activeDetailPanel = modal.querySelector('#tmChecklistDetailPanel,#tmKanbanDetailPanel,#tmTaskDetailSheetPanel');
        if (activeDetailPanel?.__tmTaskDetailPendingSave === true || activeDetailPanel?.__tmTaskDetailActiveInlinePopover || activeDetailPanel?.__tmTaskDetailNoteActive === true) return false;
        const stage = modal.querySelector('.tm-main-stage');
        const toolbarExtra = modal.querySelector('[data-tm-view-toolbar-extra="1"]');
        if (!(stage instanceof HTMLElement) || !(toolbarExtra instanceof HTMLElement) || modal.querySelectorAll('.tm-main-stage').length !== 1) return false;

        try {
            const isMobile = !!__tmIsMobileDevice();
            const isRuntimeMobile = !!__tmIsRuntimeMobileClient();
            const isDockHost = !!__tmIsDockHost();
            const isLandscape = !!(isMobile && window.matchMedia?.('(orientation: landscape)')?.matches);
            const isDesktopNarrow = !!(!isMobile && window.matchMedia?.('(max-width: 768px)')?.matches);
            const switchScope = (prevMode === __TM_CUSTOM_BOARD_VIEW_MODE) !== (nextMode === __TM_CUSTOM_BOARD_VIEW_MODE);
            if (switchScope && (!isMobile || !modal.classList.contains('tm-modal--mobile')
                || prevMode === 'calendar' || nextMode === 'calendar'
                || (isLandscape && (prevMode === 'timeline' || nextMode === 'timeline'))
                || state.whiteboardPluginFullscreen)) return false;
            const scene = __tmBuildRenderSceneContext({
                bodyAnimClass: '',
                tableAvailableWidth: Number(state.tableAvailableWidth) || 0,
                isMobile,
                isDockHost,
                isRuntimeMobile,
                isLandscape,
                isDesktopNarrow,
                mountEl: modal.classList.contains('tm-modal--tab') ? modal.parentElement : null,
            });
            if (String(scene?.renderMode || '').trim() !== nextMode || scene.showMultiSelectBar) return false;
            const bodyHtml = String(scene.mainBodyHtml || '').trim();
            if (!bodyHtml) return false;
            const nextStage = document.createElement('div');
            nextStage.className = [
                'tm-main-stage',
                scene.showMobileBottomViewBar ? 'tm-main-stage--with-bottom-viewbar' : '',
                scene.showTimelineFloatingToolbar ? 'tm-main-stage--timeline-floating-toolbar' : '',
            ].filter(Boolean).join(' ');
            nextStage.style.setProperty('--tm-view-bottom-inset', String(scene.mainStageBottomInset || '0px'));
            nextStage.innerHTML = `${scene.timelineFloatingToolbarHtml || ''}${scene.bodyWithSideDockHtml || bodyHtml}${scene.multiSelectBarHtml || ''}${scene.taskDetailSheetHtml || ''}`;
            const persistentDockTransfers = __tmPreparePersistentSideDockTransfers(stage, nextStage, scene);
            if (!persistentDockTransfers) return false;
            __tmCaptureBodyOnlyViewScroll(prevMode, modal);
            try { __tmHideFloatingTooltip(); } catch (e) {}
            if (prevMode === 'timeline') {
                try { __tmClearTimelineTodayIndicatorTimer(); } catch (e) {}
                try { modal.__tmTimelineStageInteractionsCleanup?.(); } catch (e) {}
            }
            if (prevMode === 'kanban' || prevMode === __TM_CUSTOM_BOARD_VIEW_MODE) {
                try { __tmClearKanbanDetailFloatingHandlers(); } catch (e) {}
                try { __tmCleanupKanbanLaneAppearance({ preserveBackground: true }); } catch (e) {}
            }
            state.listDomRenderSignature = '';
            toolbarExtra.innerHTML = __tmRenderBodyOnlyViewToolbarExtra(nextMode, scene);
            if (!__tmSyncCalendarTopbarActionForView(nextMode, modal)) return false;
            if (switchScope && !__tmSyncMobileBoardScope(modal, nextMode)) return false;
            __tmCommitPersistentSideDockTransfers(persistentDockTransfers);
            stage.replaceWith(nextStage);
            const cleanupPreviousView = () => {
                if (prevMode === 'calendar') {
                    try { globalThis.__tmCalendar?.unmount?.({ preserveInstance: true }); } catch (e) {}
                }
            };
            cleanupPreviousView();
            __tmReleaseDetachedViewStage(stage);
            modal.setAttribute('data-tm-render-mode', nextMode);
            __tmSyncMobileMenuForView(nextMode, scene, modal);
            __tmSyncBodyOnlyViewSwitcherButtons(modal, nextMode);
            if (!__tmBindBodyOnlyViewAfterSwitch(nextMode, modal, scene)) return false;
            __tmSyncInlineLoadingOverlay(modal);
            __tmSyncPersistentSideDocksAfterViewSwitch(persistentDockTransfers, modal);
            __tmRestoreBodyOnlyViewScroll(nextMode, modal);
            if (switchScope && nextMode !== __TM_CUSTOM_BOARD_VIEW_MODE) {
                __tmScheduleAfterNextPaint(() => {
                    if (state.modal !== modal || !nextStage.isConnected) return;
                    __tmSyncDocTabsOverflowToggle(modal);
                    __tmEnsureActiveDocTabVisible(modal);
                });
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    window.tmHandleCalendarViewButtonContextMenu = async function(ev) {
        try { ev?.preventDefault?.(); } catch (e) {}
        try { ev?.stopPropagation?.(); } catch (e) {}
        try { await window.tmToggleCalendarSideDock(); } catch (e) {}
        return false;
    };

    let __tmRegularViewSwitchLoad = null;

    window.tmSwitchViewMode = function(mode) {
        const next = __tmGetSafeViewMode(mode);
        if (typeof __tmShortcuts !== 'undefined') __tmShortcuts.updateContext({ viewId: next });
        const prev = globalThis.__tmRuntimeState?.getViewMode?.('') || String(state.viewMode || '').trim();
        if (state.whiteboardClickLinkMode === true) {
            state.whiteboardClickLinkMode = false;
            state.whiteboardLinkFromTaskId = '';
            state.whiteboardLinkFromDocId = '';
            state.whiteboardLinkPreview = null;
        }
        let forceFullRender = false;
        state.viewModeInitialized = true;
        if (state.homepageOpen) {
            state.homepageOpen = false;
            forceFullRender = true;
            try { __tmInvalidateHomepageMount(); } catch (e) {}
            try { Storage.set('tm_homepage_open', false); } catch (e) {}
        } else if (state.attachmentLibraryOpen) {
            state.attachmentLibraryOpen = false;
            forceFullRender = true;
        } else if (prev === next) {
            return;
        }
        let customBoardProjectionRestored = false;
        const enteringCustomBoard = prev !== __TM_CUSTOM_BOARD_VIEW_MODE && next === __TM_CUSTOM_BOARD_VIEW_MODE;
        const leavingCustomBoard = prev === __TM_CUSTOM_BOARD_VIEW_MODE && next !== __TM_CUSTOM_BOARD_VIEW_MODE;
        const openToken = state.openToken;
        if (__tmRegularViewSwitchLoad?.openToken !== openToken) __tmRegularViewSwitchLoad = null;
        const mobile = __tmIsRuntimeMobileClient() || __tmIsMobileDevice();
        const pendingRegularLoad = __tmRegularViewSwitchLoad;
        const activeDocumentLoad = state.__tmActiveDocumentLoad?.generation === state.__tmDocumentLoadGeneration
            && state.__tmActiveDocumentLoad?.openToken === openToken ? state.__tmActiveDocumentLoad : null;
        const pendingForegroundLoad = pendingRegularLoad || !!activeDocumentLoad;
        // The desktop topbar action catalog and persistent side-dock shell
        // change with the calendar view, so do a full shell render at this
        // boundary instead of carrying the task-view dock through a body swap.
        if (prev === 'calendar' || next === 'calendar' || (!mobile && (enteringCustomBoard || leavingCustomBoard))) forceFullRender = true;
        try { __tmRememberViewSwitchWindow(prev); } catch (e) {}
        if (enteringCustomBoard && !__tmRegularViewSwitchLoad
            && state.modal?.getAttribute('data-tm-render-mode') !== __TM_CUSTOM_BOARD_VIEW_MODE
            && !state.modal?.querySelector?.('[data-tm-board-loading]')) {
            try { __tmRememberCustomBoardReturnScope(); } catch (e) {}
        }
        // A snapshot preview is shared by all non-combo task views, so its
        // verification may continue while the user switches between them.
        // Every other view change cancels the previous document load immediately,
        // including regular checklist/list/timeline switches that share a shell.
        const keepPreviewVerification = !!state.__tmBoardSnapshotPreview
            && !enteringCustomBoard && !leavingCustomBoard;
        if (!keepPreviewVerification) {
            state.__tmDocumentLoadGeneration = (Number(state.__tmDocumentLoadGeneration) || 0) + 1;
            __tmRegularViewSwitchLoad = null;
            // A cancelled task-load owns its old loading token and can no longer
            // clear it (the generation changed). Release that old owner now so
            // the new view's own loading state or completion can take over.
            try {
                if (state.uiInlineLoadingOwner === 'task-load') __tmSetInlineLoading(false, { owner: 'task-load' });
            } catch (e) {}
        }
        state.viewMode = next;
        if (!keepPreviewVerification && pendingForegroundLoad && !enteringCustomBoard && !leavingCustomBoard
            && next !== __TM_CUSTOM_BOARD_VIEW_MODE) {
            // The old regular load is now stale. Keep its outgoing shell and
            // read-only guard under a fresh load owned by the target view.
            __tmRegularViewSwitchLoad = { openToken, started: false, missingDocs: pendingRegularLoad?.missingDocs };
        }
        try { void __tmShortcuts?.persistSession?.(); } catch (e) {}
        if (prev === __TM_CUSTOM_BOARD_VIEW_MODE || next === __TM_CUSTOM_BOARD_VIEW_MODE) {
            __tmApplyCompletedVisibilityToRuntime();
            if (next === __TM_CUSTOM_BOARD_VIEW_MODE) {
                try { customBoardProjectionRestored = __tmTryRestoreCachedCustomBoardProjection(null) === true; } catch (e) {}
                if (!customBoardProjectionRestored) {
                    state.customBoardProjection = __tmBuildCustomBoardProjectionShell();
                    state.__tmCustomBoardLoading = true;
                    state.__tmCustomBoardLoadingToken = Number(state.openToken) || 0;
                    state.filteredTasks = [];
                    state.filteredDocIdsForTabs = [];
                    state.__tmCustomBoardSourceDocIdsByBoard = null;
                    try { __tmUpdateFilteredTaskRenderWindowState([]); } catch (e) {}
                }
            } else {
                state.customBoardProjection = [];
                state.__tmCustomBoardLoading = false;
                state.__tmCustomBoardLoadingToken = 0;
                state.filteredTasks = [];
                state.filteredDocIdsForTabs = [];
                state.__tmCustomBoardSourceDocIdsByBoard = null;
                try { __tmUpdateFilteredTaskRenderWindowState([]); } catch (e) {}
                let restoreResult = { restored: false, missingDocs: 0 };
                try { restoreResult = __tmTryRestoreCustomBoardReturnScope() || restoreResult; } catch (e) {}
                if (!restoreResult.restored) {
                    __tmRegularViewSwitchLoad = { openToken, started: false, missingDocs: restoreResult.missingDocs };
                }
            }
        }
        if (next !== 'whiteboard' && state.whiteboardTraversal) window.tmWhiteboardExitTraversal?.();
        state.uiAnimKind = '';
        state.uiAnimTs = 0;
        try {
            const mobileLike = !!(__tmIsMobileDevice() || __tmIsRuntimeMobileClient() || __tmHostUsesMobileUI());
            __tmMarkHighPriorityInteraction('view-switch', mobileLike ? 460 : 240);
        } catch (e) {}
        try { __tmHideMobileMenu(); } catch (e) {}
        if (next === 'whiteboard') {
            try { __tmCalendarFloatingDragEnd(); } catch (e) {}
            state.whiteboardBottomMoreOpen = false;
        }
        try { __tmCancelProgressiveViewRender(); } catch (e) {}
        const generation = Math.max(0, Math.round(Number(state.__tmViewSwitchCommitGeneration) || 0)) + 1;
        state.__tmViewSwitchCommitGeneration = generation;
        const pendingModal = __tmShowViewSwitchPendingShell(next, !enteringCustomBoard && !leavingCustomBoard);
        const loadCustomBoard = next === __TM_CUSTOM_BOARD_VIEW_MODE && !customBoardProjectionRestored;
        if (mobile && (loadCustomBoard || (__tmRegularViewSwitchLoad && next === 'kanban'))) {
            globalThis.__tmTaskSnapshotService?.warm?.(0);
        }
        const boardLoadPending = loadCustomBoard || __tmRegularViewSwitchLoad;
        // Keep the outgoing view mounted and read-only until target data can replace it.
        // A temporary shell flashes on slow reads and rebuilds the full topbar.
        const retainBody = boardLoadPending && pendingModal;
        if (retainBody) pendingModal.setAttribute('data-tm-board-scope-pending', '');
        return __tmScheduleViewSwitchCommit(generation, next, () => {
            if (pendingModal && (!pendingModal.isConnected || state.modal !== pendingModal)) {
                __tmClearViewSwitchPendingShell(pendingModal);
                return;
            }
            const regularLoad = __tmRegularViewSwitchLoad;
            // Fast snapshots replace the read-only outgoing view in one commit.
            const loadingBoard = loadCustomBoard || (regularLoad && next === 'kanban');
            const showBoardHeaders = false;
            const renderShell = (headersOnly) => {
                state.__tmPreserveShellDuringViewSwitchRender = true;
                state.__tmRenderBoardHeadersOnly = headersOnly;
                try { render(); } finally {
                    state.__tmRenderBoardHeadersOnly = false;
                    state.__tmPreserveShellDuringViewSwitchRender = false;
                }
            };
            let progressiveJob = null;
            let restoredWindow = null;
            let committed = false;
            let inPlace = false;
            try {
                const liveModal = state.modal instanceof HTMLElement ? state.modal : null;
                const renderedMode = String(liveModal?.getAttribute('data-tm-render-mode') || prev || '').trim();
                if (!retainBody && (forceFullRender || renderedMode !== next)) {
                    const needRefilter = !!SettingsStore.data.whiteboardSequenceMode && (renderedMode === 'whiteboard' || next === 'whiteboard');
                    if (needRefilter) {
                        try { __tmRecomputeTaskProjection({ reason: 'whiteboard-view-switch' }); } catch (e) {}
                    }
                    progressiveJob = __tmStartProgressiveViewRender(next);
                    try { __tmResetViewRenderWindow(next); } catch (e) {}
                    try { restoredWindow = __tmRestoreViewSwitchWindow(next, progressiveJob); } catch (e) {}
                    inPlace = !forceFullRender && __tmTrySwitchViewBodyInPlace(renderedMode, next);
                    if (!inPlace) renderShell(showBoardHeaders);
                    committed = true;
                    if (restoredWindow?.scroll) {
                        const scrollKey = __tmIsListLikeViewMode(next) && next !== 'timeline' ? 'list' : next;
                        state.viewScroll = state.viewScroll || {};
                        state.viewScroll[scrollKey] = restoredWindow.scroll;
                        __tmRestoreBodyOnlyViewScroll(next, state.modal);
                    }
                }
            } catch (e) {
                return;
            } finally {
                if (!retainBody) {
                    __tmClearViewSwitchPendingShell(pendingModal);
                    if (state.modal !== pendingModal) __tmClearViewSwitchPendingShell(state.modal);
                }
            }
            if (committed && !regularLoad && !enteringCustomBoard && !leavingCustomBoard) {
                state.__tmBoardSnapshotPreview?.rememberViewSwitch?.();
            }
            try { __tmScheduleProgressiveViewRender(next, progressiveJob); } catch (e) {}
            try { __tmShortcutSidebar.refresh(); } catch (e) {}
            if (loadCustomBoard || (regularLoad && !regularLoad.started)) {
                let shell = showBoardHeaders && state.modal?.querySelector('[data-tm-board-loading]');
                const current = () => state.openToken === openToken && (regularLoad
                    ? __tmRegularViewSwitchLoad === regularLoad
                    : state.__tmViewSwitchCommitGeneration === generation && state.viewMode === next);
                const load = async () => {
                    if (!current() || (shell && !state.modal?.contains(shell)) || regularLoad?.started) return;
                    if (regularLoad) regularLoad.started = true;
                    // Keep the outgoing shell visible for the whole read; the loader
                    // commits the target view once its snapshot/live projection is ready.
                    try {
                        await loadSelectedDocuments({
                            source: 'custom-board-view-switch', preferFastFirstPaint: true,
                            incompleteReturnScope: !!regularLoad?.missingDocs,
                            boardSnapshotFirstPaint: (mobile && (loadingBoard || __tmIsListLikeViewMode(state.viewMode)))
                                || (!!regularLoad?.missingDocs && ['kanban', 'checklist', 'list'].includes(next)),
                            retryEmptyDocScope: loadCustomBoard, showInlineLoading: !shell,
                            ...(retainBody ? { loadingStyleKind: 'topbar', loadingDelayMs: 180 } : {}),
                        });
                    } catch (error) {
                        console.error('[Kanban] Failed to load board tasks:', error);
                    } finally {
                        if (loadCustomBoard && current() && state.modal === pendingModal && __tmIsBoardScopePending()) {
                            // A failed read must not strand the outgoing view behind a read-only gate.
                            __tmClearViewSwitchPendingShell(pendingModal);
                            state.__tmCustomBoardLoading = false;
                            state.__tmCustomBoardLoadingToken = 0;
                            window.tmSwitchViewMode(prev);
                        }
                        if (regularLoad && current()) {
                            __tmRegularViewSwitchLoad = null;
                            const scopePending = __tmIsBoardScopePending();
                            if (state.viewMode === 'kanban' && (scopePending || (shell && state.modal?.contains(shell)))) {
                                // A failed read must not expose another scope's tasks as regular Kanban.
                                __tmClearViewSwitchPendingShell(state.modal);
                                window.tmSwitchViewMode(__TM_CUSTOM_BOARD_VIEW_MODE);
                            } else if (scopePending) {
                                __tmClearViewSwitchPendingShell(state.modal);
                                try { renderShell(false); } catch (e) {}
                            }
                        }
                    }
                };
                // Give the read a head start without waiting for the header frame.
                Promise.resolve().then(load);
            }
            if (next === 'timeline') {
                try { __tmScheduleTimelineDateHydrationAfterViewSwitch(generation); } catch (e) {}
            }
            if (next === 'whiteboard' && !restoredWindow) {
                try {
                    requestAnimationFrame(() => {
                        if (state.viewMode !== next || state.__tmViewSwitchCommitGeneration !== generation) return;
                        try {
                            if (typeof __tmFitWhiteboardToVisibleCards === 'function' && __tmFitWhiteboardToVisibleCards()) return;
                            if (typeof __tmSetWhiteboardView === 'function') __tmSetWhiteboardView({ x: 64, y: 40, zoom: 1 }, { persist: false });
                            if (typeof __tmApplyWhiteboardTransform === 'function') __tmApplyWhiteboardTransform();
                            if (typeof __tmScheduleWhiteboardViewSave === 'function') __tmScheduleWhiteboardViewSave();
                        } catch (e) {}
                    });
                } catch (e) {}
            }
        });
    };
