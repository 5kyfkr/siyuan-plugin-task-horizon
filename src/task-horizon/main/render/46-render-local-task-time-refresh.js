    function __tmCanUpdateTimelineDatesInPlace(task) {
        if (String(state.viewMode || '').trim() !== 'timeline') return false;
        if (!(state.modal instanceof Element) || !document.body.contains(state.modal)) return false;
        if (state.currentRule) return false;
        if (state.groupByTime || state.quadrantEnabled) return false;
        if (SettingsStore.data.timelineForceSortByCompletionNearToday) return false;
        const ganttBody = state.modal.querySelector('#tmGanttBody');
        const view = globalThis.__TaskHorizonGanttView;
        if (!(ganttBody instanceof HTMLElement) || !view) return false;
        const startTs0 = Number(ganttBody.dataset?.tmGanttStartTs);
        const dayCount0 = Number(ganttBody.dataset?.tmGanttDayCount);
        if (!Number.isFinite(startTs0) || !Number.isFinite(dayCount0) || dayCount0 <= 0) return false;
        const rangeStart = view.startOfDayTs(startTs0);
        const rangeEnd = rangeStart + ((dayCount0 - 1) * view.DAY_MS);
        const sTs0 = view.parseDateOnlyToTs(task?.startDate);
        const eTs0 = view.parseDateOnlyToTs(task?.completionTime);
        const targets = [sTs0, eTs0].filter((ts) => Number.isFinite(ts));
        if (!targets.length) return true;
        return targets.every((ts) => {
            const dayTs = view.startOfDayTs(ts);
            return dayTs >= rangeStart && dayTs <= rangeEnd;
        });
    }

    function __tmUpdateTimelineTaskInDOM(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return false;
        const task = globalThis.__tmTaskBoundary?.getTask?.(id) || null;
        if (!task) return false;
        const modal = state.modal;
        if (!modal) return false;

        try {
            const row = modal.querySelector(`#tmTimelineLeftTable tbody tr[data-id="${id}"]`);
            if (row) {
                const startDateCell = row.querySelector('[data-tm-task-time-field="startDate"]');
                const completionTimeCell = row.querySelector('[data-tm-task-time-field="completionTime"]');
                if (startDateCell || completionTimeCell) {
                    const rollup = !!globalThis.__tmIsTaskDateRollup?.(task);
                    startDateCell?.classList.toggle('tm-task-date-rollup', rollup);
                    completionTimeCell?.classList.toggle('tm-task-date-rollup', rollup);
                    try { if (startDateCell) startDateCell.textContent = __tmFormatTaskDateFieldDisplayValue(task, 'startDate'); } catch (e) {}
                    try { if (completionTimeCell) completionTimeCell.textContent = __tmFormatTaskDateFieldDisplayValue(task, 'completionTime'); } catch (e) {}
                    try { __tmSyncTimelineDateColumnWidths(modal); } catch (e) {}
                }
            }
        } catch (e) {}

        try {
            const ganttBody = modal.querySelector('#tmGanttBody');
            if (!ganttBody) return false;
            const rowEl = ganttBody.querySelector(`.tm-gantt-row[data-id="${id}"]`);
            if (!rowEl) return false;

            const view = globalThis.__TaskHorizonGanttView;
            if (!view) return false;
            const startTs0 = Number(ganttBody.dataset?.tmGanttStartTs);
            const dayWidth0 = Number(ganttBody.dataset?.tmGanttDayWidth);
            const dayCount0 = Number(ganttBody.dataset?.tmGanttDayCount);
            if (!Number.isFinite(startTs0) || !Number.isFinite(dayWidth0) || !Number.isFinite(dayCount0) || dayWidth0 <= 0) return false;

            const sTs0 = view.parseDateOnlyToTs(task?.startDate);
            const eTs0 = view.parseDateOnlyToTs(task?.completionTime);
            const aTs = sTs0 || eTs0;
            const bTs = eTs0 || sTs0;
            const milestoneRaw = task?.milestone;
            const isMilestone = typeof milestoneRaw === 'boolean'
                ? milestoneRaw
                : ['1', 'true'].includes(String(milestoneRaw || '').trim().toLowerCase());

            const bar = rowEl.querySelector('.tm-gantt-bar');
            const marker = rowEl.querySelector('.tm-gantt-milestone');
            if (!aTs && !bTs) {
                if (bar) bar.remove();
                if (marker) marker.remove();
                try { state.__tmTimelineRenderDeps?.(); } catch (e) {}
                return true;
            }

            const displayStartTs = (isMilestone && bTs) ? bTs : aTs;
            const displayEndTs = bTs;
            const dayIdxOf = (ts) => Math.round((view.startOfDayTs(ts) - view.startOfDayTs(startTs0)) / view.DAY_MS);
            const startIdx = __tmClamp(dayIdxOf(displayStartTs), 0, dayCount0 - 1);
            const endIdx = __tmClamp(dayIdxOf(displayEndTs), 0, dayCount0 - 1);
            const left = Math.min(startIdx, endIdx) * dayWidth0;
            const width = (Math.abs(endIdx - startIdx) + 1) * dayWidth0;
            const milestoneLeft = endIdx * dayWidth0 + (dayWidth0 * 0.5);
            const isDark = __tmIsDarkMode();
            const barLayout = {
                left,
                width,
                dayWidth: dayWidth0,
                startTs: displayStartTs,
                endTs: displayEndTs,
                isDark,
            };

            if (isMilestone && bTs) {
                if (marker) marker.remove();
                const milestoneBarLayout = view.resolveTimelineMilestoneLayout?.({
                    ...barLayout,
                    left: milestoneLeft,
                    width: dayWidth0,
                    dayWidth: dayWidth0,
                    startTs: bTs,
                    endTs: bTs,
                });
                if (!milestoneBarLayout) return false;
                if (bar) {
                    view.applyTimelineTaskBarElement?.(bar, task, milestoneBarLayout);
                    try { state.__tmTimelineRenderDeps?.(); } catch (e) {}
                    return true;
                }
                const barEl = document.createElement('div');
                view.applyTimelineTaskBarElement?.(barEl, task, milestoneBarLayout);
                rowEl.appendChild(barEl);
                try { state.__tmTimelineRenderDeps?.(); } catch (e) {}
                return true;
            }

            if (marker) marker.remove();

            if (bar) {
                view.applyTimelineTaskBarElement?.(bar, task, barLayout);
                try { state.__tmTimelineRenderDeps?.(); } catch (e) {}
                return true;
            }

            const barEl = document.createElement('div');
            view.applyTimelineTaskBarElement?.(barEl, task, barLayout);
            rowEl.appendChild(barEl);
            try { state.__tmTimelineRenderDeps?.(); } catch (e) {}
            return true;
        } catch (e) {}
        return false;
    }

    function __tmCanUpdateTaskTimeInListLike(task) {
        if (!(task && typeof task === 'object')) return false;
        if (!(state.modal instanceof Element) || !document.body.contains(state.modal)) return false;
        if (state.groupByTime || state.quadrantEnabled) return false;
        return true;
    }

    function __tmUpdateListTaskTimeInDOM(taskId, rowEl = null, taskLike = null) {
        const id = String(taskId || '').trim();
        if (!id) return false;
        const task = (taskLike && typeof taskLike === 'object')
            ? taskLike
            : (
                globalThis.__tmTaskBoundary?.getTask?.(id) || null
            );
        const row = rowEl instanceof HTMLElement
            ? rowEl
            : ((state.modal instanceof Element)
                ? state.modal.querySelector(`#tmTaskTable tbody tr[data-id="${CSS.escape(id)}"]`)
                : null);
        if (!(row instanceof HTMLElement)) {
return false;
        }
        if (!task) return false;
        let touched = false;
        let sawNode = false;
        const setCell = (field, value, options = {}) => {
            const cell = row.querySelector(`[data-tm-task-time-field="${field}"]`);
            if (!(cell instanceof HTMLElement)) return null;
            if (field === 'startDate' || field === 'completionTime') {
                cell.classList.toggle('tm-task-date-rollup', !!globalThis.__tmIsTaskDateRollup?.(task));
            }
            sawNode = true;
            if (options.html === true) cell.innerHTML = String(value || '');
            else cell.textContent = String(value || '');
            if (typeof options.title === 'string') {
                try { cell.setAttribute('title', options.title); } catch (e) {}
            }
            touched = true;
            return true;
        };
        setCell('startDate', __tmFormatTaskDateFieldDisplayValue(task, 'startDate'));
        setCell('completionTime', __tmFormatTaskDateFieldDisplayValue(task, 'completionTime'));
        const taskCompleteAtText = __tmFormatTaskCompletedAtTime(__tmResolveTaskCompletedAtRaw(task));
        setCell('taskCompleteAt', taskCompleteAtText, { title: taskCompleteAtText });
        const completeAtCell = row.querySelector('[data-tm-task-time-field="taskCompleteAt"]');
        if (completeAtCell instanceof HTMLElement) {
            const completeAtEditable = typeof __tmIsTaskClosedForDisplay === 'function'
                ? __tmIsTaskClosedForDisplay(task)
                : task.done === true;
            completeAtCell.classList.toggle('tm-cell-editable', completeAtEditable);
            if (completeAtEditable) {
                completeAtCell.dataset.tmClickAction = 'edit-cell';
                completeAtCell.dataset.tmEditField = 'taskCompleteAt';
            } else {
                delete completeAtCell.dataset.tmClickAction;
                delete completeAtCell.dataset.tmEditField;
            }
        }
        setCell('duration', esc(__tmFormatDurationDisplayValue(task.duration || '')), { html: true });
        setCell('tomatoSummary', __tmGetTaskTomatoSummaryHtml(task), { html: true });
        setCell('tomatoEstimateCount', __tmGetTomatoCountDisplayHtml(__tmGetTaskTomatoEstimateCount(task)), { html: true });
        setCell('tomatoCount', __tmGetActualTomatoCountDisplayHtml(__tmGetTaskTomatoCount(task)), { html: true });
        const remainingInfo = __tmGetTaskRemainingTimeInfo(task);
        const remainingLabel = String(remainingInfo?.label || '').trim();
        const remainingHtml = __tmRenderTaskRemainingTimeInfoHtml(remainingInfo);
        setCell('remainingTime', remainingHtml, { html: true, title: remainingLabel });
        const ok = touched || !sawNode;
return ok;
    }

    function __tmUpdateChecklistTaskTimeInDOM(taskId, itemEl = null, taskLike = null) {
        const id = String(taskId || '').trim();
        if (!id) return false;
        const task = (taskLike && typeof taskLike === 'object')
            ? taskLike
            : (
                globalThis.__tmTaskBoundary?.getTask?.(id) || null
            );
        const item = itemEl instanceof HTMLElement
            ? itemEl
            : ((state.modal instanceof Element)
                ? state.modal.querySelector(`.tm-checklist-item[data-id="${CSS.escape(id)}"]`)
                : null);
        if (!task || !(item instanceof HTMLElement)) return false;
        const compactFieldMap = {
            startDateCompact: 'startDate',
            completionTimeCompact: 'completionTime',
            scheduleTimeCompact: 'scheduleTime',
            remainingTimeCompact: 'remainingTime',
            durationCompact: 'duration',
            tomatoSummaryCompact: 'tomatoSummary',
            tomatoEstimateCountCompact: 'tomatoEstimateCount',
            tomatoCountCompact: 'tomatoCount',
        };
        const enabledCompactFields = globalThis.__tmViewPolicy?.getCompactChecklistMetaFieldSetForCurrentHost?.() || new Set(__tmGetCompactChecklistMetaFieldsForCurrentHost());
        const taskStartDateValue = __tmGetTaskDateFieldDisplayValue(task, 'startDate');
        const taskCompletionTimeValue = __tmGetTaskDateFieldDisplayValue(task, 'completionTime');
        let touched = false;
        let sawNode = false;
        let valid = true;
        const syncNode = (field, content, options = {}) => {
            const compactFieldKey = compactFieldMap[field] || '';
            const shouldExist = options.shouldExist !== false
                && (!compactFieldKey || (enabledCompactFields instanceof Set && enabledCompactFields.has(compactFieldKey)));
            let nodes = Array.from(item.querySelectorAll(`[data-tm-task-time-field="${CSS.escape(field)}"]`))
                .filter((node) => node instanceof HTMLElement);
            if (shouldExist && !nodes.length) {
                const created = __tmEnsureChecklistTimeNode(item, field);
                if (created instanceof HTMLElement) nodes = [created];
            }
            if (!nodes.length) return !shouldExist;
            sawNode = true;
            nodes.forEach((node) => {
                if (!(node instanceof HTMLElement)) return;
                if (shouldExist) {
                    node.style.display = '';
                    if (options.html === true) node.innerHTML = String(content || '');
                    else node.textContent = String(content || '');
                    if (typeof options.title === 'string') {
                        try { node.setAttribute('title', options.title); } catch (e) {}
                    }
                } else {
                    node.style.display = 'none';
                    if (options.html === true) node.innerHTML = '';
                    else node.textContent = '';
                    try { node.removeAttribute('title'); } catch (e) {}
                }
                touched = true;
            });
            return true;
        };
        const syncCompactDateClass = (field, className, overdue = false) => {
            Array.from(item.querySelectorAll(`[data-tm-task-time-field="${CSS.escape(field)}"]`)).forEach((node) => {
                if (!(node instanceof HTMLElement)) return;
                node.classList.add('tm-checklist-meta-compact-date', className);
                node.classList.toggle('tm-checklist-meta-compact-date--overdue', !!overdue);
            });
        };
        const completionText = __tmFormatTaskDateFieldDisplayValue(task, 'completionTime');
        const durationText = __tmFormatDurationDisplayValue(task.duration || '');
        const focusSummaryText = __tmGetTaskTomatoSummaryText(task);
        const focusSummaryHtml = __tmGetTaskTomatoSummaryHtml(task);
        const tomatoEstimateText = __tmGetTomatoCountDisplay(__tmGetTaskTomatoEstimateCount(task));
        const tomatoCountText = __tmGetTomatoCountDisplay(__tmGetTaskTomatoCount(task));
        const tomatoCountHtml = __tmGetActualTomatoCountDisplayHtml(__tmGetTaskTomatoCount(task));
        const compactStartText = __tmFormatTaskDateFieldDisplayValue(task, 'startDate', true);
        const compactCompletionText = __tmFormatTaskDateFieldDisplayValue(task, 'completionTime', true);
        const compactRemainingInfo = __tmGetTaskRemainingTimeInfo(task);
        const compactRemainingText = String(compactRemainingInfo?.label || '').trim();
        const compactRemainingHtml = compactRemainingText ? __tmRenderTaskRemainingTimeInfoHtml(compactRemainingInfo) : '';
        const compactDurationText = __tmFormatDurationDisplayValue(task.duration || '');
        const compactFocusSummaryText = focusSummaryText;
        const compactFocusSummaryHtml = focusSummaryHtml;
        const compactTomatoEstimateText = tomatoEstimateText;
        const compactTomatoCountText = tomatoCountText;
        const compactTomatoCountHtml = tomatoCountHtml;

        if (!syncNode('completionTime', esc(completionText), { html: true, shouldExist: !!taskCompletionTimeValue })) valid = false;
        if (!syncNode('duration', `${__tmRenderLucideIcon('timer')} ${esc(durationText)}`, { html: true, shouldExist: !!durationText })) valid = false;
        if (!syncNode('tomatoSummary', `${__tmRenderLucideIcon('timer')} ${focusSummaryHtml}`, { html: true, shouldExist: !!focusSummaryText })) valid = false;
        if (!syncNode('tomatoEstimateCount', __tmGetTomatoCountDisplayHtml(__tmGetTaskTomatoEstimateCount(task)), { html: true, shouldExist: !!tomatoEstimateText })) valid = false;
        if (!syncNode('tomatoCount', tomatoCountHtml, { html: true, shouldExist: !!tomatoCountText })) valid = false;
        if (!syncNode('startDateCompact', compactStartText, { shouldExist: !!compactStartText })) valid = false;
        if (!syncNode('completionTimeCompact', compactCompletionText, { shouldExist: !!compactCompletionText })) valid = false;
        const scheduleTimeInfo = enabledCompactFields?.has('scheduleTime') ? __tmGetTaskScheduleTimeInfo(task) : null;
        const compactScheduleTime = scheduleTimeInfo?.text || '';
        if (!syncNode('scheduleTimeCompact', compactScheduleTime, { title: __tmT("task.scheduleStartTime"), shouldExist: !!compactScheduleTime })) valid = false;
        item.querySelectorAll('[data-tm-task-time-field="scheduleTimeCompact"]').forEach((node) => {
            node.classList.toggle('tm-task-schedule-time--today', scheduleTimeInfo?.isToday === true);
        });
        syncCompactDateClass('startDateCompact', 'tm-checklist-meta-compact-date--start');
        syncCompactDateClass('completionTimeCompact', 'tm-checklist-meta-compact-date--completion', !!taskCompletionTimeValue && __tmIsTaskCardDateOverdue(task));
        const compactDateVisible = (enabledCompactFields?.has('startDate') && !!taskStartDateValue)
            || (enabledCompactFields?.has('completionTime') && !!taskCompletionTimeValue);
        if (!syncNode('remainingTimeCompact', compactRemainingHtml, { html: true, title: compactRemainingText, shouldExist: !!compactRemainingText && __tmShouldRenderTaskCardRemainingTime(task, compactDateVisible) })) valid = false;
        if (!syncNode('durationCompact', compactDurationText, { shouldExist: !!compactDurationText })) valid = false;
        if (!syncNode('tomatoSummaryCompact', compactFocusSummaryHtml, { html: true, shouldExist: !!compactFocusSummaryText })) valid = false;
        if (!syncNode('tomatoEstimateCountCompact', __tmGetTomatoCountDisplayHtml(__tmGetTaskTomatoEstimateCount(task)), { html: true, shouldExist: !!compactTomatoEstimateText })) valid = false;
        if (!syncNode('tomatoCountCompact', compactTomatoCountHtml, { html: true, shouldExist: !!compactTomatoCountText })) valid = false;
        item.querySelector('.tm-checklist-meta-compact')?.classList.toggle('tm-task-date-rollup', !!globalThis.__tmIsTaskDateRollup?.(task));
        __tmSyncChecklistMetaContainerVisibility(item);
        return valid && (touched || !sawNode);
    }

    function __tmApplyTaskCardDateChipState(node, task, view) {
        if (!(node instanceof HTMLElement)) return;
        const hasDateValue = !!String(__tmGetTaskCardDateValue(task, view) || '').trim();
        node.classList.add('tm-kanban-chip--date');
        node.classList.toggle('tm-kanban-chip--date-has-value', hasDateValue);
        node.classList.toggle('tm-kanban-chip--date-empty', !hasDateValue);
        node.classList.toggle('tm-kanban-chip--date-overdue', hasDateValue && __tmIsTaskCardDateOverdue(task));
    }

    function __tmUpdateKanbanTaskTimeInDOM(taskId, options = {}) {
        const id = String(taskId || '').trim();
        if (!id) return false;
        const task = globalThis.__tmTaskBoundary?.getTask?.(id) || null;
        if (!task || !(state.modal instanceof Element)) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const patch = (opts.patch && typeof opts.patch === 'object') ? opts.patch : {};
        const taskForRender = Object.keys(patch).length ? { ...task } : task;
        if (taskForRender !== task) {
            if (Object.prototype.hasOwnProperty.call(patch, 'startDate')) {
                taskForRender.startDate = String(patch.startDate ?? '').trim();
                taskForRender.start_date = taskForRender.startDate;
            }
            if (Object.prototype.hasOwnProperty.call(patch, 'completionTime')) {
                taskForRender.completionTime = String(patch.completionTime ?? '').trim();
                taskForRender.completion_time = taskForRender.completionTime;
            }
            if (Object.prototype.hasOwnProperty.call(patch, 'taskDateColor') || Object.prototype.hasOwnProperty.call(patch, 'color')) {
                taskForRender.taskDateColor = String((Object.prototype.hasOwnProperty.call(patch, 'taskDateColor') ? patch.taskDateColor : patch.color) ?? '').trim();
                taskForRender.task_date_color = taskForRender.taskDateColor;
                taskForRender.custom_task_date_color = taskForRender.taskDateColor;
            }
        }
        const card = state.modal.querySelector(`.tm-kanban-card[data-id="${CSS.escape(id)}"]`);
        if (!(card instanceof HTMLElement)) return false;
        card.classList.toggle('tm-kanban-card--overdue', __tmIsTaskCardDateOverdue(taskForRender));
        try {
            if (typeof __tmSyncTaskCardMetaChipsInDOM === 'function'
                && __tmSyncTaskCardMetaChipsInDOM(card, taskForRender, 'kanban')) {
                return true;
            }
        } catch (e) {}
        let touched = false;
        const cardFields = (() => {
            try { return new Set(__tmGetTaskCardFieldList('kanban')); } catch (e) { return new Set(); }
        })();
        const syncExistingMetaNode = (field, html, options = {}) => {
            const node = card.querySelector(`[data-tm-task-time-field="${CSS.escape(field)}"]`);
            const shouldExist = options.shouldExist !== false;
            if (node instanceof HTMLElement) {
                if (!shouldExist) return false;
                if (options.html === true) node.innerHTML = String(html || '');
                else node.textContent = String(html || '');
                touched = true;
                return true;
            }
            return !shouldExist;
        };
        const dateNode = card.querySelector('[data-tm-task-time-field="date"]');
        const dateEnabled = cardFields.has('date');
        const dateShouldExist = dateEnabled && __tmShouldRenderTaskCardDate(taskForRender, 'kanban');
        if (dateNode instanceof HTMLElement) {
            if (!dateShouldExist) {
                dateNode.remove();
            } else {
                dateNode.textContent = __tmFormatTaskCardDateValue(taskForRender, 'kanban') || __tmT("calendar.due");
                __tmApplyTaskCardDateChipState(dateNode, taskForRender, 'kanban');
            }
            touched = true;
        } else if (dateShouldExist) {
            return false;
        }
        const focusText = __tmGetTaskTomatoSummaryText(taskForRender);
        if (!syncExistingMetaNode('tomatoSummary', __tmGetTaskTomatoSummaryHtml(taskForRender), {
            html: true,
            shouldExist: cardFields.has('tomatoSummary') && !!focusText,
        })) return false;
        const estimateText = __tmGetTomatoCountDisplay(__tmGetTaskTomatoEstimateCount(taskForRender));
        if (!syncExistingMetaNode('tomatoEstimateCount', __tmGetTomatoCountDisplayHtml(__tmGetTaskTomatoEstimateCount(taskForRender)), {
            html: true,
            shouldExist: cardFields.has('tomatoEstimateCount') && !!estimateText,
        })) return false;
        const countText = __tmGetTomatoCountDisplay(__tmGetTaskTomatoCount(taskForRender));
        if (!syncExistingMetaNode('tomatoCount', __tmGetActualTomatoCountDisplayHtml(__tmGetTaskTomatoCount(taskForRender)), {
            html: true,
            shouldExist: cardFields.has('tomatoCount') && !!countText,
        })) return false;
        return true;
    }

    function __tmUpdateWhiteboardTaskTimeInDOM(taskId) {
        const id = String(taskId || '').trim();
        if (!id || !(state.modal instanceof Element)) return false;
        const task = globalThis.__tmTaskBoundary?.getTask?.(id) || null;
        if (!task) return false;
        state.modal.querySelectorAll(`.tm-whiteboard-node[data-task-id="${CSS.escape(id)}"]`).forEach((node) => {
            if (node instanceof HTMLElement) node.classList.toggle('tm-kanban-card--overdue', __tmIsTaskCardDateOverdue(task));
        });
        const dateNodes = state.modal.querySelectorAll(
            `.tm-whiteboard-node[data-task-id="${CSS.escape(id)}"] [data-tm-task-time-field="date"], ` +
            `.tm-whiteboard-stream-task-head[data-id="${CSS.escape(id)}"] [data-tm-task-time-field="date"], ` +
            `.tm-whiteboard-stream-task-node[data-id="${CSS.escape(id)}"] [data-tm-task-time-field="date"]`
        );
        const focusNodes = state.modal.querySelectorAll(
            `.tm-whiteboard-node[data-task-id="${CSS.escape(id)}"] [data-tm-task-time-field="tomatoSummary"], ` +
            `.tm-whiteboard-stream-task-head[data-id="${CSS.escape(id)}"] [data-tm-task-time-field="tomatoSummary"], ` +
            `.tm-whiteboard-stream-task-node[data-id="${CSS.escape(id)}"] [data-tm-task-time-field="tomatoSummary"]`
        );
        const cardFields = (() => {
            try { return new Set(__tmGetTaskCardFieldList('whiteboard')); } catch (e) { return new Set(); }
        })();
        try {
            if (typeof __tmSyncTaskCardMetaChipsInDOM === 'function') {
                let synced = false;
                state.modal.querySelectorAll(`.tm-whiteboard-node[data-task-id="${CSS.escape(id)}"]`).forEach((node) => {
                    if (!(node instanceof HTMLElement)) return;
                    synced = !!__tmSyncTaskCardMetaChipsInDOM(node, task, 'whiteboard') || synced;
                });
                if (synced) {
                    try { __tmSyncWhiteboardDependencyClassesInDOM?.(); } catch (e) {}
                    return true;
                }
            }
        } catch (e) {}
        try { __tmSyncWhiteboardDependencyClassesInDOM?.(); } catch (e) {}
        const dateShouldExist = cardFields.has('date') && __tmShouldRenderTaskCardDate(task, 'whiteboard');
        if (dateNodes.length) {
            if (!dateShouldExist) return false;
        } else if (dateShouldExist) {
            return false;
        }
        const text = __tmFormatTaskCardDateValue(task, 'whiteboard') || __tmT("calendar.due");
        const focusHtml = __tmGetTaskTomatoSummaryHtml(task);
        dateNodes.forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            node.textContent = text;
            __tmApplyTaskCardDateChipState(node, task, 'whiteboard');
        });
        focusNodes.forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            node.innerHTML = focusHtml;
        });
        return true;
    }

    function __tmRefreshTaskTimeAcrossViews(taskId, options = {}) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const patch = (opts.patch && typeof opts.patch === 'object') ? opts.patch : {};
        const task = globalThis.__tmTaskBoundary?.getTask?.(tid) || null;
        if (!task) return false;
        const viewMode = String(state.viewMode || '').trim();
        const hasCalendarDatePatch = Object.prototype.hasOwnProperty.call(patch, 'startDate')
            || Object.prototype.hasOwnProperty.call(patch, 'completionTime');
        if (hasCalendarDatePatch && globalThis.__tmDateFilter?.active()) {
            __tmScheduleViewRefresh({ mode: 'current', withFilters: true, reason: 'date-filter-task-date-changed' });
            return false;
        }
        const taskForRefresh = hasCalendarDatePatch
            ? (() => {
                const next = { ...task };
                if (Object.prototype.hasOwnProperty.call(patch, 'startDate')) {
                    const startDate = String(patch.startDate || '').trim();
                    next.startDate = startDate;
                    next.start_date = startDate;
                }
                if (Object.prototype.hasOwnProperty.call(patch, 'completionTime')) {
                    const completionTime = String(patch.completionTime || '').trim();
                    next.completionTime = completionTime;
                    next.completion_time = completionTime;
                }
                return next;
            })()
            : task;
        const isKanbanTimeBoard = (() => {
            if (viewMode !== 'kanban') return false;
            try {
                return typeof __tmGetKanbanBoardMode === 'function' && __tmGetKanbanBoardMode() === 'time';
            } catch (e) {
                return false;
            }
        })();
        let refreshed = false;
        let shouldFallback = false;

        if (viewMode === 'timeline') {
            if (__tmCanUpdateTimelineDatesInPlace(task)) refreshed = !!__tmUpdateTimelineTaskInDOM(tid) || refreshed;
            else shouldFallback = true;
        } else if (viewMode === 'list') {
            if (__tmCanUpdateTaskTimeInListLike(taskForRefresh)) refreshed = !!__tmUpdateListTaskTimeInDOM(tid, null, taskForRefresh) || refreshed;
            else shouldFallback = true;
        } else if (viewMode === 'checklist') {
            if (__tmCanUpdateTaskTimeInListLike(taskForRefresh)) refreshed = !!__tmUpdateChecklistTaskTimeInDOM(tid, null, taskForRefresh) || refreshed;
            else shouldFallback = true;
        } else if (viewMode === 'kanban') {
            if (hasCalendarDatePatch) {
                refreshed = !!__tmUpdateKanbanTaskTimeInDOM(tid, { patch }) || refreshed;
                try { __tmMarkHighPriorityInteraction('kanban-date-local-update', 140); } catch (e) {}
                refreshed = true;
            } else {
                refreshed = !!__tmUpdateKanbanTaskTimeInDOM(tid) || refreshed;
                if (!refreshed) refreshed = !!__tmRerenderCurrentViewInPlace(state.modal) || refreshed;
            }
        } else if (viewMode === 'whiteboard') {
            refreshed = !!__tmUpdateWhiteboardTaskTimeInDOM(tid) || refreshed;
            if (!refreshed) refreshed = !!__tmRerenderCurrentViewInPlace(state.modal) || refreshed;
        }

        if (opts.skipDetailPatch !== true) {
            try {
                refreshed = !!__tmRefreshVisibleTaskDetailForTask(tid, {
                    patch,
                }) || refreshed;
            } catch (e) {}
        }
        // Calendar date-follow notifications are emitted after the calendar
        // mounted event has already been patched in place.  There is no view
        // DOM work left to do here; marking the refresh as handled prevents
        // the generic fallback from refetching the entire task-date source.
        if (hasCalendarDatePatch && opts.skipCalendarSync === true && viewMode === 'calendar') {
            refreshed = true;
        }
        if (hasCalendarDatePatch && opts.skipCalendarSync !== true && globalThis.__tmCalendar?.syncTaskDateInPlace) {
            Promise.resolve().then(async () => {
                const isCalendarView = viewMode === 'calendar';
                const requestTaskDateSourceFallback = () => {
                    if (typeof globalThis.__tmCalendar?.refreshTaskDateSources === 'function') {
                        try {
                            globalThis.__tmCalendar.refreshTaskDateSources({
                                main: isCalendarView,
                                side: __tmShouldShowCalendarSideDock(),
                                allowInactiveFullLoad: true,
                            });
                            return true;
                        } catch (e) {}
                    }
                    return false;
                };
                const syncResult = await globalThis.__tmCalendar.syncTaskDateInPlace(tid, {
                    main: isCalendarView,
                    side: __tmShouldShowCalendarSideDock(),
                    allowRefetch: false,
                }).catch(() => null);
                const sideVisible = __tmShouldShowCalendarSideDock();
                if (!syncResult) {
                    if (requestTaskDateSourceFallback()) return;
                    __tmRequestCalendarRefresh({
                        reason: String(opts.reason || 'task-time-calendar-fallback').trim() || 'task-time-calendar-fallback',
                        main: isCalendarView,
                        side: sideVisible,
                        flushTaskPanel: false,
                        hard: false,
                    }, { hard: false });
                    return;
                }
if ((syncResult.needsMainRefresh && isCalendarView) || syncResult.needsSideRefresh) {
                    if (requestTaskDateSourceFallback()) return;
                    __tmRequestCalendarRefresh({
                        reason: String(opts.reason || 'task-time-calendar-fallback').trim() || 'task-time-calendar-fallback',
                        main: isCalendarView && syncResult.needsMainRefresh,
                        side: syncResult.needsSideRefresh,
                        flushTaskPanel: false,
                        hard: false,
                    }, { hard: false });
                }
            }).catch(() => null);
            if (viewMode === 'calendar') refreshed = true;
        }

        if ((!refreshed && opts.skipDetailPatch !== true) || shouldFallback) {
            try {
                __tmScheduleViewRefresh({
                    mode: 'current',
                    withFilters: opts.withFilters !== false,
                    reason: String(opts.reason || 'task-time-local-refresh').trim() || 'task-time-local-refresh',
                });
            } catch (e) {}
            return false;
        }
        return true;
    }

    const __TM_TASK_PRIORITY_NORMALIZE_MAP = Object.freeze({
        a: 'high',
        b: 'medium',
        c: 'low',
        high: 'high',
        medium: 'medium',
        low: 'low',
        none: '',
        '高': 'high',
        '中': 'medium',
        '低': 'low',
        '无': '',
    });

    function __tmBindTaskDateFollowUpdatedRefresh() {
        try {
            if (window.__tmTaskDateFollowUpdatedRefreshBound && typeof window.__tmTaskDateFollowUpdatedRefreshHandler === 'function') return;
            window.__tmTaskDateFollowUpdatedRefreshBound = true;
            const onTaskDateFollowUpdated = (event) => {
                const detail = (event?.detail && typeof event.detail === 'object') ? event.detail : {};
                const taskId = String(detail.taskId || '').trim();
                const patch0 = (detail.patch && typeof detail.patch === 'object') ? detail.patch : {};
                if (!taskId) return;
                const patch = {};
                if (Object.prototype.hasOwnProperty.call(patch0, 'startDate')) patch.startDate = String(patch0.startDate || '').trim();
                if (Object.prototype.hasOwnProperty.call(patch0, 'completionTime')) patch.completionTime = String(patch0.completionTime || '').trim();
                if (!Object.keys(patch).length) return;
                const reason = String(detail.reason || 'calendar-schedule-dates-follow').trim() || 'calendar-schedule-dates-follow';
                const refreshed = __tmRefreshTaskTimeAcrossViews(taskId, {
                    patch,
                    withFilters: false,
                    reason,
                    skipCalendarSync: true,
                });
                if (!refreshed) {
                    try {
                        __tmScheduleViewRefresh({
                            mode: 'current',
                            withFilters: true,
                            reason,
                            taskIds: [taskId],
                        });
                    } catch (e) {}
                }
            };
            window.__tmTaskDateFollowUpdatedRefreshHandler = onTaskDateFollowUpdated;
            globalThis.__tmRuntimeEvents?.on?.(window, 'tm:task-date-follow-updated', onTaskDateFollowUpdated);
        } catch (e) {}
    }

    __tmBindTaskDateFollowUpdatedRefresh();

    function __tmRefreshVisibleTaskScheduleTimes() {
        document.querySelectorAll('.tm-checklist-item[data-id], .tm-kanban-card[data-id], .tm-whiteboard-node[data-task-id]').forEach((node) => {
            const id = String(node.getAttribute('data-task-id') || node.getAttribute('data-id') || '').trim();
            const task = globalThis.__tmTaskBoundary?.getTask?.(id);
            if (!task || !(node instanceof HTMLElement)) return;
            if (node.classList.contains('tm-checklist-item')) {
                __tmUpdateChecklistTaskTimeInDOM(id, node, task);
            } else if (!node.matches('.tm-whiteboard-card--ghost, .tm-whiteboard-card--frozen')) {
                const view = node.classList.contains('tm-whiteboard-node') ? 'whiteboard' : 'kanban';
                __tmSyncTaskCardMetaChipsInDOM(node, task, view);
            }
        });
    }

    globalThis.__tmRuntimeEvents?.on?.(window, 'tm:calendar-schedule-cache-updated', __tmRefreshVisibleTaskScheduleTimes);
