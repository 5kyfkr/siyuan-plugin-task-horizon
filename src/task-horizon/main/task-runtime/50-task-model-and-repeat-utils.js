    function __tmFormatDate(value) {
        if (!value) return '';
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString();
    }

    const __tmTaskTimeFormatCache = new Map();

    function __tmFormatTaskTime(value) {
        const s = String(value || '').trim();
        if (!s) return '';
        if (__tmTaskTimeFormatCache.has(s)) return __tmTaskTimeFormatCache.get(s) || '';
        let out = s;
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) out = s;
        else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) out = s.slice(0, 10);
        else if (/^\d{14}$/.test(s)) out = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
        else if (/^\d{8}$/.test(s)) out = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
        else if (/^\d+$/.test(s)) {
            const n = Number(s);
            if (Number.isFinite(n) && n > 0) {
                const ts = n < 1e12 ? n * 1000 : n;
                const d0 = new Date(ts);
                if (!Number.isNaN(d0.getTime())) {
                    const pad = (n) => String(n).padStart(2, '0');
                    out = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`;
                }
            }
        } else {
            const d = new Date(s);
            if (!Number.isNaN(d.getTime())) {
                const pad = (n) => String(n).padStart(2, '0');
                out = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            }
        }
        return __tmRememberSmallCache(__tmTaskTimeFormatCache, s, out, 1600);
    }

    function __tmFormatTaskTimeCompact(value) {
        const full = __tmFormatTaskTime(value);
        if (/^\d{4}-\d{2}-\d{2}$/.test(full)) return full.slice(5);
        return full;
    }

    function __tmFormatTaskCardDateValueFromValue(value) {
        const full = __tmFormatTaskTime(value);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(full)) return full;
        const year = Number(full.slice(0, 4));
        const currentYear = new Date().getFullYear();
        return year === currentYear ? __tmT("date.monthDayNumbers", { value1: Number(full.slice(5, 7)), value2: Number(full.slice(8, 10)) }) : full;
    }

    const __tmTaskCompletedAtFormatCache = new Map();

    function __tmResolveTaskCompletedAtRaw(task, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (!(task && typeof task === 'object')) return '';
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) return '';
        if (opts.completedOnly !== false && !task.done
            && !(typeof __tmIsTaskCanceled === 'function' && __tmIsTaskCanceled(task))) return '';
        const taskCompleteAtAttrValue = typeof __tmReadTaskMetaAttrValue === 'function'
            ? __tmReadTaskMetaAttrValue(task, 'taskCompleteAt')
            : '';
        return String(
            taskCompleteAtAttrValue
            || task?.['custom-task-complete-at']
            || task?.['task-complete-at']
            || task?.taskCompleteAt
            || task?.task_complete_at
            || task?.completedAt
            || ''
        ).trim();
    }

    function __tmFormatTaskCompletedAtTime(value) {
        const raw = String(value || '').trim();
        if (!raw) return '';
        if (__tmTaskCompletedAtFormatCache.has(raw)) return __tmTaskCompletedAtFormatCache.get(raw) || '';
        const hasTimePart = /^\d{14}$/.test(raw)
            || /^\d{10,13}$/.test(raw)
            || /(?:T|\s)\d{2}:\d{2}/.test(raw);
        const ts = __tmParseTimeToTs(raw);
        if (!Number.isFinite(ts) || ts <= 0) return __tmRememberSmallCache(__tmTaskCompletedAtFormatCache, raw, __tmFormatTaskTime(raw), 1600);
        const d = new Date(ts);
        if (Number.isNaN(d.getTime())) return __tmRememberSmallCache(__tmTaskCompletedAtFormatCache, raw, __tmFormatTaskTime(raw), 1600);
        const pad = (n) => String(n).padStart(2, '0');
        const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const out = hasTimePart ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
        return __tmRememberSmallCache(__tmTaskCompletedAtFormatCache, raw, out, 1600);
    }

    function __tmGetTaskCompletedAtDateKey(task) {
        const raw = __tmResolveTaskCompletedAtRaw(task, { completedOnly: false });
        if (!raw || /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
        // A timestamp is read as the user's local day; its text is written in UTC+8.
        const ts = __tmParseTimeToTs(raw);
        return Number.isFinite(ts) && ts > 0 ? __tmFormatDateKeyFromDate(new Date(ts)) : __tmNormalizeDateOnly(raw);
    }

    function __tmIsTaskCompletedToday(task, todayKey = '') {
        if (!(task && typeof task === 'object')) return false;
        let done = task.done === true;
        try {
            if (typeof __tmIsTaskDoneEffective === 'function') done = __tmIsTaskDoneEffective(task);
            if (!done && typeof __tmIsTaskCanceled === 'function') done = __tmIsTaskCanceled(task);
        } catch (e) {}
        if (!done) return false;
        const targetKey = String(todayKey || '').trim() || __tmNormalizeDateOnly(new Date());
        return !!targetKey && __tmGetTaskCompletedAtDateKey(task) === targetKey;
    }

    function __tmRenderCompletedTodayBadge(task, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.inCompletedRootGroup !== true && !__tmIsRecurringInstanceTask(task)) return '';
        if (!__tmIsTaskCompletedToday(task, opts.todayKey || '')) return '';
        const label = String(opts.label || __tmT("common.today")).trim() || __tmT("common.today");
        return `<span class="tm-task-completed-today-badge">${esc(label)}</span>`;
    }

    const __TM_TASK_CARD_FIELD_OPTIONS = [
        { key: 'priority', label: __tmT("kernel.importance") },
        { key: 'status', label: __tmT("kernel.status") },
        { key: 'startDate', label: __tmT("kernel.startDate") },
        { key: 'date', label: __tmT("kernel.dueDate") },
        { key: 'scheduleTime', label: __tmT("calendar.scheduleTime") },
        { key: 'remainingTime', label: __tmT("task.remainingTime") },
        { key: 'tomatoSummary', label: __tmT("calendar.focus") },
        { key: 'tomatoEstimateCount', label: __tmT("quickbar.estimatedPomodoros") },
        { key: 'tomatoCount', label: __tmT("task.actualPomodoros") },
        { key: 'remark', label: __tmT("kernel.note") },
    ];

    const __TM_TASK_CARD_ALWAYS_SHOW_FIELD_OPTIONS = [
        { key: 'priority', label: __tmT("kernel.importance") },
        { key: 'status', label: __tmT("kernel.status") },
        { key: 'startDate', label: __tmT("kernel.startDate") },
        { key: 'date', label: __tmT("kernel.dueDate") },
    ];

    function __tmNormalizeTaskCardFieldList(input, fallback = ['priority', 'status', 'date', 'scheduleTime']) {
        const allow = new Set(__TM_TASK_CARD_FIELD_OPTIONS.map((item) => item.key));
        const source = Array.isArray(input) ? input : fallback;
        const seen = new Set();
        const out = [];
        source.forEach((item) => {
            const rawKey = String(item || '').trim();
            const customFieldId = __tmParseCustomFieldColumnKey(rawKey);
            const key = customFieldId ? `customField:${customFieldId}` : rawKey;
            if ((!allow.has(key) && !customFieldId) || seen.has(key)) return;
            seen.add(key);
            out.push(key);
        });
        return out;
    }

    function __tmRenderTaskCardCustomFieldChips(task, fields, editable = true) {
        const defs = __tmGetCustomFieldDefMap();
        const canEdit = editable && !task?.readOnly && !task?.__tmGhost && !task?.__tmGlobalFrozen && !task?.__tmGlobalCollectionOverlay;
        return Array.from(fields || []).map((key) => {
            const fieldId = __tmParseCustomFieldColumnKey(key);
            const field = fieldId ? defs.get(fieldId) : null;
            if (!field || field.enabled === false || String(field.type || '').trim() === 'text'
                || !__tmIsCustomFieldApplicableToTask(field, task)) return '';
            const name = String(field.name || fieldId).trim() || fieldId;
            const html = __tmBuildCustomFieldDisplayHtml(field, __tmGetTaskCustomFieldValue(task, fieldId), {
                emptyText: name,
                withFieldName: true, compactDate: true,
                maxTags: String(field.type || '').trim() === 'multi' ? 2 : 1,
            });
            const action = canEdit
                ? `onclick="tmOpenCustomFieldSelect('${escSq(task.id)}', '${escSq(fieldId)}', event, this)"`
                : 'disabled';
            return `<button type="button" class="tm-task-card-custom-field${field.type === 'date' ? ' tm-task-card-custom-field--date' : ''}" data-tm-custom-field-cell="${esc(fieldId)}" title="${esc(canEdit ? __tmT("task.clickToEdit", { name: name }) : name)}" aria-label="${esc(name)}" onpointerdown="event.stopPropagation()" onmousedown="event.stopPropagation()" ${action}>${html}</button>`;
        }).join('');
    }

    function __tmNormalizeTaskCardAlwaysShowFields(input, fallback = ['priority', 'status', 'date']) {
        const allow = new Set(__TM_TASK_CARD_ALWAYS_SHOW_FIELD_OPTIONS.map((item) => item.key));
        const source = Array.isArray(input) ? input : fallback;
        const seen = new Set();
        const out = [];
        source.forEach((item) => {
            const key = String(item || '').trim();
            if (!allow.has(key) || seen.has(key)) return;
            seen.add(key);
            out.push(key);
        });
        return out;
    }

    function __tmGetTaskCardFieldList(view) {
        const key = String(view || '').trim() === 'whiteboard' ? 'whiteboardCardFields' : 'kanbanCardFields';
        return __tmNormalizeTaskCardFieldList(SettingsStore.data?.[key]);
    }

    function __tmTaskCardFieldEnabled(view, field) {
        return __tmGetTaskCardFieldList(view).includes(String(field || '').trim());
    }

    let __tmTaskScheduleTimeSource = null;
    const __tmTaskSchedulesByTaskId = new Map();

    function __tmGetTaskScheduleTimeInfo(task, nowMs = Date.now()) {
        const taskId = String(task?.id || task?.blockId || '').trim();
        if (!taskId) return null;
        const schedules = globalThis.__tmCalendar?.getCachedTaskSchedules?.();
        if (!Array.isArray(schedules)) return null;
        if (schedules !== __tmTaskScheduleTimeSource) {
            __tmTaskScheduleTimeSource = schedules;
            __tmTaskSchedulesByTaskId.clear();
            schedules.forEach((item) => {
                const id = String(item?.taskId || item?.task_id || item?.linkedTaskId || item?.linked_task_id || '').trim();
                if (!id || item.allDay === true) return;
                const startMs = new Date(item.start).getTime();
                const endMs = new Date(item.end).getTime();
                if (!Number.isFinite(startMs)) return;
                if (!__tmTaskSchedulesByTaskId.has(id)) __tmTaskSchedulesByTaskId.set(id, []);
                __tmTaskSchedulesByTaskId.get(id).push({ startMs, endMs: Number.isFinite(endMs) ? endMs : startMs });
            });
            __tmTaskSchedulesByTaskId.forEach((items) => items.sort((a, b) => a.startMs - b.startMs));
        }
        const nearest = (__tmTaskSchedulesByTaskId.get(taskId) || []).find((item) => item.endMs >= nowMs);
        if (!nearest) return null;
        const date = new Date(nearest.startMs);
        return {
            text: `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`,
            isToday: date.toDateString() === new Date(nowMs).toDateString(),
        };
    }

    function __tmGetTaskScheduleTime(task, nowMs = Date.now()) {
        return __tmGetTaskScheduleTimeInfo(task, nowMs)?.text || '';
    }

    function __tmRenderTaskScheduleTimeHtml(task, options = {}) {
        const info = __tmGetTaskScheduleTimeInfo(task);
        if (!info) return '';
        const compact = options.compact === true;
        const className = (compact ? 'tm-checklist-meta-compact-time' : `tm-kanban-chip${info.isToday ? '' : ' tm-kanban-chip--muted'}`)
            + (info.isToday ? ' tm-task-schedule-time--today' : '');
        return `<span class="${className}"${compact ? ' data-tm-checklist-compact-field="scheduleTime"' : ''} data-tm-task-time-field="${compact ? 'scheduleTimeCompact' : 'scheduleTime'}" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.scheduleStartTime")}">${esc(info.text)}</span>`;
    }

    function __tmGetTaskCardAlwaysShowFieldList() {
        return __tmNormalizeTaskCardAlwaysShowFields(SettingsStore.data?.taskCardAlwaysShowFields, ['priority', 'status', 'date']);
    }

    function __tmTaskCardAlwaysShowFieldEnabled(field) {
        return __tmGetTaskCardAlwaysShowFieldList().includes(String(field || '').trim());
    }

    function __tmTaskCardPriorityHasValue(task) {
        return String(__tmGetPriorityJiraInfo(task?.priority)?.key || 'none').trim() !== 'none';
    }

    function __tmTaskCardStatusHasValue(task) {
        if (!(task && typeof task === 'object')) return false;
        const taskDone = typeof __tmIsTaskDoneEffective === 'function'
            ? __tmIsTaskDoneEffective(task)
            : task.done === true;
        if (taskDone) return true;
        const statusId = String(task?.customStatus ?? task?.custom_status ?? '').trim();
        if (!statusId) return false;
        const statusOptions = Array.isArray(SettingsStore?.data?.customStatusOptions) ? SettingsStore.data.customStatusOptions : [];
        const defaultUndoneId = String(__tmGetDefaultUndoneStatusId(statusOptions) || '').trim();
        const checkboxUndoneId = String(__tmResolveCheckboxLinkedStatusId(false, statusOptions) || '').trim();
        if (statusId === defaultUndoneId || statusId === checkboxUndoneId) return false;
        return true;
    }

    function __tmShouldRenderTaskCardPriority(task) {
        return __tmTaskCardAlwaysShowFieldEnabled('priority') || __tmTaskCardPriorityHasValue(task);
    }

    function __tmShouldRenderTaskCardStatus(task) {
        return __tmTaskCardAlwaysShowFieldEnabled('status') || __tmTaskCardStatusHasValue(task);
    }

    function __tmGetTaskCardDateValue(task, view = '') {
        if (__tmIsCheckinTask(task)) return __tmGetTaskCheckinCurrentDate(task);
        const completionTime = String(task?.completionTime || '').trim();
        if (completionTime) return completionTime;
        if (String(view || '').trim() && __tmTaskCardFieldEnabled(view, 'startDate')) return '';
        return String(task?.startDate || '').trim();
    }

    function __tmGetTaskDateFieldDisplayValue(task, field) {
        if (__tmIsCheckinTask(task)) return field === 'completionTime' ? __tmGetTaskCheckinCurrentDate(task) : '';
        return String(field === 'startDate'
            ? (task?.startDate || task?.start_date || '')
            : (task?.completionTime || task?.completion_time || '')).trim();
    }

    function __tmFormatTaskDateFieldDisplayValue(task, field, compact = false) {
        const value = __tmGetTaskDateFieldDisplayValue(task, field);
        const text = compact ? __tmFormatTaskCardDateValueFromValue(value) : __tmFormatTaskTime(value);
        return value && __tmIsCheckinTask(task) ? __tmT("task.checkIn", { text: text }) : text;
    }

    function __tmRenderTaskCardStartDateHtml(task, view, editable = true) {
        const value = __tmGetTaskDateFieldDisplayValue(task, 'startDate');
        if (!value && (__tmIsCheckinTask(task) || !__tmTaskCardAlwaysShowFieldEnabled('startDate'))) return '';
        const canEdit = editable && !task?.__tmGhost && !task?.__tmGlobalFrozen && !task?.__tmGlobalCollectionOverlay;
        const action = String(view || '').trim() === 'whiteboard' ? 'tmWhiteboardEditDate' : 'tmKanbanPickDate';
        const clickAttr = canEdit ? ` onclick="${action}('${escSq(task.id)}', event)"` : '';
        const dateClass = value ? 'tm-kanban-chip--date-has-value' : 'tm-kanban-chip--date-empty';
        return `<span class="tm-kanban-chip tm-kanban-chip--muted tm-kanban-chip--date ${dateClass}" data-tm-task-time-field="startDate" style="cursor:${canEdit ? 'pointer' : 'default'};"${clickAttr} title="${globalThis.__taskHorizonHostBridge.i18n.html("kernel.startDate")}">${esc(value ? __tmFormatTaskDateFieldDisplayValue(task, 'startDate', true) : __tmT("calendar.start"))}</span>`;
    }

    function __tmHasTaskCardDate(task) {
        if (!(task && typeof task === 'object')) return false;
        if (__tmIsCheckinTask(task)) return !!__tmGetTaskCheckinCurrentDate(task);
        return !!String(
            task?.startDate
            || task?.start_date
            || task?.completionTime
            || task?.completion_time
            || ''
        ).trim();
    }

    function __tmBuildWhiteboardDependencyAffectedTaskIdSet(tasks, links, todayKey = '') {
        const taskList = Array.isArray(tasks) ? tasks : [];
        const taskById = new Map();
        taskList.forEach((task) => {
            const id = String(task?.id || task?.blockId || '').trim();
            if (id && task && typeof task === 'object') taskById.set(id, task);
        });
        if (!taskById.size) return new Set();
        const adjacency = new Map();
        (Array.isArray(links) ? links : []).forEach((link) => {
            const from = String(link?.from || '').trim();
            const to = String(link?.to || '').trim();
            if (!from || !to || from === to || !taskById.has(from) || !taskById.has(to)) return;
            if (!adjacency.has(from)) adjacency.set(from, new Set());
            adjacency.get(from).add(to);
        });
        const queue = [];
        const visited = new Set();
        taskById.forEach((task, id) => {
            if (__tmIsTaskCardDateOverdue(task, todayKey)) {
                visited.add(id);
                queue.push(id);
            }
        });
        const affected = new Set();
        let cursor = 0;
        while (cursor < queue.length) {
            const current = queue[cursor];
            cursor += 1;
            (adjacency.get(current) || []).forEach((next) => {
                if (visited.has(next)) return;
                visited.add(next);
                const nextTask = taskById.get(next);
                let nextDone = nextTask?.done === true;
                try {
                    if (typeof __tmIsTaskDoneEffective === 'function') nextDone = __tmIsTaskDoneEffective(nextTask);
                } catch (e) {}
                if (nextDone) return;
                affected.add(next);
                queue.push(next);
            });
        }
        return affected;
    }

    function __tmIsTaskCardDateOverdue(task, todayKey = '') {
        if (!(task && typeof task === 'object')) return false;
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) return false;
        let done = task.done === true;
        try {
            if (typeof __tmIsTaskDoneEffective === 'function') done = __tmIsTaskDoneEffective(task);
        } catch (e) {}
        if (done || __tmIsTaskCanceled(task)) return false;
        const dueKey = __tmNormalizeDateOnly(task?.completionTime || task?.completion_time || '');
        if (!dueKey) return false;
        const targetKey = String(todayKey || '').trim() || __tmNormalizeDateOnly(new Date());
        return !!targetKey && dueKey < targetKey;
    }

    function __tmFormatTaskCardDateValue(task, view = '', date = __tmGetTaskCardDateValue(task, view)) {
        if (__tmIsCheckinTask(task)) {
            if (!date) return __tmT("settings.checkInScheduleEnded");
            if (date === __tmNormalizeDateOnly(new Date())) {
                return __tmIsTaskCheckinChecked(task, date) ? __tmT("settings.checkedInToday") : __tmT("settings.checkInDueToday");
            }
            return __tmT("task.nextCheckIn", { value1: __tmFormatTaskCardDateValueFromValue(date) });
        }
        return __tmFormatTaskCardDateValueFromValue(date);
    }

    function __tmShouldRenderTaskCardDate(task, view = '', date = __tmGetTaskCardDateValue(task, view)) {
        return __tmTaskCardAlwaysShowFieldEnabled('date') || !!String(date || '').trim();
    }

    function __tmShouldRenderTaskCardRemainingTime(task, dateVisible = false) {
        if (dateVisible && __tmIsCheckinTask(task)) return false;
        return !!String(__tmGetTaskCardDateValue(task) || '').trim();
    }

    function __tmRenderTaskCardRemark(task) {
        const raw = task?.remark ?? task?.custom_remark ?? task?.customRemark ?? '';
        const text = typeof __tmNormalizeRemarkMarkdown === 'function'
            ? __tmNormalizeRemarkMarkdown(raw)
            : String(raw || '').replace(/\r\n?/g, '\n').trim();
        if (!text) return '';
        return `<div class="tm-task-card-remark" title="${esc(text)}">${esc(text)}</div>`;
    }

    function __tmRenderChecklistTaskRemark(task) {
        const raw = task?.remark ?? task?.custom_remark ?? task?.customRemark ?? '';
        const text = __tmNormalizeRemarkMarkdown(raw);
        if (!text) return '';
        const id = String(task?.id || task?.blockId || '');
        const expanded = state.checklistExpandedRemarks?.has(id) === true;
        const contentId = `tm-checklist-remark-${id}`;
        return `<div class="tm-task-card-remark tm-checklist-remark${expanded ? ' tm-checklist-remark--expanded' : ''}"><div class="tm-checklist-remark-text" id="${esc(contentId)}" title="${esc(text)}">${esc(text)}</div><button type="button" class="tm-checklist-remark-toggle" aria-controls="${esc(contentId)}" aria-expanded="${expanded}" onclick="tmChecklistToggleRemark('${esc(id.replace(/\\/g, '\\\\').replace(/'/g, "\\'"))}', event)"${expanded ? '' : ' hidden'}>${expanded ? __tmT("task.collapseNote") : __tmT("task.expandNote")}</button></div>`;
    }

    function __tmBuildChecklistTitleContentHtml(task, titleHtml, completedTodayBadgeHtml = '') {
        return `<span class="tm-checklist-title-text">${titleHtml}</span>${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${completedTodayBadgeHtml}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderPinnedTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}`;
    }

    function __tmRenderChecklistSubtaskProgress(taskId, completed, total) {
        if (total <= 0) return '';
        const percent = Math.round(completed / total * 100);
        return `<span class="tm-checklist-subtask-progress${completed === total ? ' tm-checklist-subtask-progress--complete' : ''}" role="progressbar" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.subtasksprogress")}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${completed}"><span class="tm-checklist-progress-track"><i data-tm-subtask-progress-owner="${esc(taskId)}" data-tm-subtask-progress-kind="inline" style="width:${percent}%"></i></span><span data-tm-subtask-count-owner="${esc(taskId)}" class="tm-checklist-progress-count">${completed}/${total}</span></span>`;
    }

    function __tmShouldRenderChecklistTaskStatus(task, statusOption, statusOptions = null) {
        if (__tmIsTaskClosedForDisplay(task)) return true;
        return String(statusOption?.id || '').trim() !== String(__tmGetDefaultUndoneStatusId(statusOptions) || '').trim();
    }

    function __tmGetTableWidthLayout(columnOrder, widthMap, availableWidth = 0) {
        const defaultOrder = __tmGetDefaultColumnOrder();
        const defaultWidths = __tmGetColumnWidthDefaults();
        const order = Array.isArray(columnOrder) ? columnOrder.filter((col) => Object.prototype.hasOwnProperty.call(defaultWidths, col)) : defaultOrder;
        const baseWidths = {};
        let fixedTotal = 0;
        let total = 0;
        order.forEach((col) => {
            const isFixedDate = __tmIsFixedDateColumn(col);
            const raw = Number(widthMap?.[col]);
            const width = isFixedDate
                ? __tmGetFixedDateColumnWidth(col)
                : (Number.isFinite(raw) ? Math.max(10, Math.min(800, Math.round(raw))) : (defaultWidths[col] || 120));
            baseWidths[col] = width;
            if (isFixedDate) fixedTotal += width;
            total += width;
        });
        const safeTotal = Math.max(1, total);
        const usableWidthRaw = Number(availableWidth);
        const usableWidth = Number.isFinite(usableWidthRaw) ? Math.max(0, Math.round(usableWidthRaw)) : 0;
        const lastFlexibleIndex = order.reduce((last, col, index) => __tmIsFixedDateColumn(col) ? last : index, -1);
        const shouldStretch = usableWidth > safeTotal && lastFlexibleIndex >= 0;
        const flexibleTotal = Math.max(1, safeTotal - fixedTotal);
        const stretchableWidth = Math.max(0, usableWidth - fixedTotal);
        const scale = shouldStretch ? (stretchableWidth / flexibleTotal) : 1;
        const widths = {};
        let resolvedTotal = 0;
        let resolvedFlexibleTotal = 0;
        order.forEach((col, index) => {
            const base = baseWidths[col] || defaultWidths[col] || 120;
            let width = base;
            if (shouldStretch && !__tmIsFixedDateColumn(col)) {
                width = Math.max(base, Math.round(base * scale));
                if (index === lastFlexibleIndex) {
                    width = Math.max(base, stretchableWidth - resolvedFlexibleTotal);
                }
                resolvedFlexibleTotal += width;
            }
            widths[col] = width;
            resolvedTotal += width;
        });
        const finalTableWidth = resolvedTotal;
        return {
            order,
            baseWidths,
            widths,
            total: safeTotal,
            resolvedTotal: finalTableWidth,
            shouldStretch,
            tableStyle: `width:${finalTableWidth}px;min-width:${finalTableWidth}px;`,
            cellStyle: (col, extra = '') => {
                const width = widths[col] || defaultWidths[col] || 120;
                return `width:${width}px; min-width:${width}px; max-width:${width}px;${extra ? ` ${extra}` : ''}`;
            },
        };
    }

    function __tmGetTaskSpentMinutes(task) {
        if (!SettingsStore.data.enableTomatoIntegration) return null;
        const mode = String(SettingsStore.data.tomatoSpentAttrMode || 'minutes').trim() || 'minutes';
        if (mode === 'hours') return null;
        const m = __tmParseNumber(__tmGetTaskTomatoFocusValues(task).tomatoMinutes);
        if (!Number.isFinite(m) || m <= 0) return null;
        return Math.round(m);
    }

    function __tmGetTaskTimerSliderOptions(task) {
        const estimate = __tmParseDurationMinutes(task?.duration);
        if (Number.isFinite(estimate) && estimate > 0) {
            const focus = __tmGetTaskTomatoFocusValues(task);
            const useHours = SettingsStore.data.tomatoSpentAttrMode === 'hours';
            const spent = useHours ? focus.tomatoHours * 60 : focus.tomatoMinutes;
            const remaining = estimate - spent;
            if (remaining > 0) {
                const minutes = Math.max(1, Math.round(remaining));
                return { min: 1, max: Math.max(180, minutes), step: 1, value: minutes };
            }
        }
        let minutes = 30;
        try {
            const configured = Number(globalThis.__tomatoTimer?.getDefaultDurationMinutes?.());
            if (Number.isFinite(configured) && configured > 0) minutes = configured;
        } catch (e) {}
        return { min: 5, max: 180, step: 5, value: Math.max(5, Math.min(180, Math.round(minutes / 5) * 5)) };
    }

    function __tmFormatSpentHours(hours) {
        const n = Number(hours);
        if (!Number.isFinite(n) || n <= 0) return '';
        const rounded = Math.round(n * 100) / 100;
        return `${rounded}h`;
    }

    function __tmFormatSpentMinutes(minutes) {
        const n = Number(minutes);
        if (!Number.isFinite(n) || n <= 0) return '';
        const total = Math.round(n);
        const h = Math.floor(total / 60);
        const m = total % 60;
        if (h > 0 && m > 0) return `${h}h${m}m`;
        if (h > 0) return `${h}h`;
        return `${m}m`;
    }

    function __tmGetTaskSpentDisplay(task) {
        try {
            if (!SettingsStore.data.enableTomatoIntegration) return '';
            const useHours = String(SettingsStore.data.tomatoSpentAttrMode || 'minutes').trim() === 'hours';
            if (useHours) return String(__tmFormatSpentHours(__tmGetTaskTomatoFocusValues(task).tomatoHours) || '').trim();
            return String(__tmFormatSpentMinutes(__tmGetTaskSpentMinutes(task)) || '').trim();
        } catch (e) {
            return '';
        }
    }

    function __tmGetTaskDurationSource(task) {
        const raw = String(task?.durationSource || task?.duration_source || '').trim().toLowerCase();
        return raw === 'schedule' ? 'schedule' : '';
    }

    function __tmGetTaskTomatoSummaryParts(task) {
        const actual = typeof __tmGetTaskTomatoCount === 'function'
            ? __tmGetTaskTomatoCount(task)
            : __tmNormalizeTomatoCountValue(task?.tomatoCount ?? task?.tomato_count ?? '');
        const estimate = typeof __tmGetTaskTomatoEstimateCount === 'function'
            ? __tmGetTaskTomatoEstimateCount(task)
            : __tmNormalizeTomatoCountValue(task?.tomatoEstimateCount ?? task?.tomato_estimate_count ?? '');
        const spent = __tmGetTaskSpentDisplay(task);
        // A task has one focus estimate mode. Legacy rows that contain both
        // values stay in duration mode and are never rendered as mixed values.
        const duration = __tmFormatDurationDisplayValue(task?.duration || '');
        const plannedMinutes = duration && typeof __tmParseDurationMinutes === 'function'
            ? Number(__tmParseDurationMinutes(task?.duration))
            : 0;
        let percent = '';
        if (duration && SettingsStore.data.enableTomatoIntegration && Number.isFinite(plannedMinutes) && plannedMinutes > 0) {
            const focus = __tmGetTaskTomatoFocusValues(task);
            const amount = String(SettingsStore.data.tomatoSpentAttrMode || 'minutes').trim() === 'hours'
                ? Number(focus.tomatoHours || 0) * 60
                : Number(focus.tomatoMinutes || 0);
            if (Number.isFinite(amount)) percent = ` ${Math.round(amount / plannedMinutes * 100)}%`;
        } else if (!duration && SettingsStore.data.enableTomatoIntegration && estimate) {
            const target = Number(estimate);
            const amount = Number(actual || 0);
            if (Number.isFinite(target) && target > 0 && Number.isFinite(amount)) percent = ` ${Math.round(amount / target * 100)}%`;
        }
        return {
            actual,
            actualNumber: Number(actual || 0),
            actualText: actual || '',
            estimate,
            spent,
            duration,
            durationSource: __tmGetTaskDurationSource(task),
            percent,
        };
    }

    function __tmGetTaskTomatoSummaryText(task) {
        const parts = __tmGetTaskTomatoSummaryParts(task);
        const actualForPlan = parts.actual || '0';
        const durationProgress = parts.duration ? `${parts.spent || '0'}/${parts.duration}` : '';
        const tomatoPlanText = parts.estimate ? __tmT("quickbar.pomodoro2", { actualForPlan: actualForPlan, estimate: parts.estimate }) : '';
        if (parts.duration) return `${durationProgress}${parts.percent}`;
        if (parts.estimate) return `${tomatoPlanText}${parts.percent}`.trim();
        return parts.spent || '';
    }

    // Keep the shape and theme colors aligned with Dock Tomato's tomato.js icon.
    function __tmRenderTomatoIconHtml() {
        return '<svg class="tm-focus-tomato-icon" width="16" height="16" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="var(--tomato-ui-red,#ef705e)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"> <path fill="none" stroke-width="1.9" d="M7.1 7.1C3.8 7.7 2.5 10.1 2.5 13.15c0 4.42 4.2 7.65 9.5 7.65s9.5-3.23 9.5-7.65c0-2.98-1.5-5.44-4.7-6.05"/> <path fill="none" stroke="var(--tomato-ui-leaf,#8acb77)" transform="translate(-1.2 .15) scale(1.1)" d="M10.7 5.5C9.6 4.4 8.4 4.7 7.5 4c.1 1.3.7 2 1.9 2.4-.8.4-1.4 1.1-2 2 1.6.5 2.8.3 3.8-.6-.2 1.5.5 2.4 1.6 3 .9-1.2 1-2.2.6-3.4 1.2.9 2.4 1 3.7.5-.6-.9-1.4-1.4-2.3-1.7 1.2-.5 1.7-1.1 1.8-1.9-1.5-.1-2.3.5-3.1 1 .1-1 .5-1.8 1.1-2.4-1.5-.2-2.6.7-2.7 2.3-.4 0-.8.1-1.2.3Z"/> </svg>';
    }

    function __tmGetTomatoCountDisplayHtml(value) {
        const count = __tmNormalizeActualTomatoCountValue(value);
        return count ? `${__tmRenderTomatoIconHtml()} ${esc(count)}` : '';
    }

    function __tmRenderFocusActualValueHtml(value) {
        const text = String(value ?? '').trim();
        return text ? `<span class="tm-focus-summary-actual">${esc(text)}</span>` : '';
    }

    function __tmGetTaskTomatoSummaryHtml(task) {
        const parts = __tmGetTaskTomatoSummaryParts(task);
        const actualForPlan = parts.actual || '0';
        const actualHtml = (value) => __tmRenderFocusActualValueHtml(value);
        const spentHtml = (value) => esc(String(value ?? '').trim());
        const durationProgress = parts.duration ? `${spentHtml(parts.spent || '0')}/${esc(parts.duration)}` : '';
        const tomatoPlanHtml = parts.estimate ? `${__tmRenderTomatoIconHtml()} ${actualHtml(actualForPlan)}/${esc(parts.estimate)}` : '';
        if (parts.duration) return `${durationProgress}${esc(parts.percent)}`;
        if (parts.estimate) return `${tomatoPlanHtml}${esc(parts.percent)}`.trim();
        if (parts.spent) return spentHtml(parts.spent);
        return '';
    }

    function __tmGetActualTomatoCountDisplayHtml(value) {
        const count = __tmNormalizeActualTomatoCountValue(value);
        return count ? `${__tmRenderTomatoIconHtml()} ${__tmRenderFocusActualValueHtml(count)}` : '';
    }

    function __tmGetTaskSpentDisplayHtml(task) {
        const text = __tmGetTaskSpentDisplay(task);
        return text ? esc(text) : '';
    }

    function __tmNormalizeDateOnly(value) {
        const s = String(value || '').trim();
        if (!s) return '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}\s/.test(s)) return s.slice(0, 10);
        const d = new Date(s);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    function __tmParseTaskRepeatJson(value) {
        if (!value) return null;
        if (typeof value === 'string') {
            const raw = String(value || '').trim();
            if (!raw) return null;
            try { return JSON.parse(raw); } catch (e) { return null; }
        }
        return (typeof value === 'object' && !Array.isArray(value)) ? value : null;
    }

    function __createMonthRepeatCore() {
        const normalizeDays = (value) => Array.from(new Set((Array.isArray(value) ? value : [])
            .map(Number).filter((day) => Number.isInteger(day) && (day === -1 || (day >= 1 && day <= 31)))))
            .sort((left, right) => (left === -1 ? 32 : left) - (right === -1 ? 32 : right));
        const monthLength = (year, month) => month === 2
            ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28)
            : ([4, 6, 9, 11].includes(month) ? 30 : 31);
        const dateKey = (year, month, day) => [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
        const parseKey = (value) => {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
            if (!match) return null;
            const [year, month, day] = match.slice(1).map(Number);
            if (year < 1 || month < 1 || month > 12 || day < 1 || day > monthLength(year, month)) return null;
            return { year, month, day, index: year * 12 + month - 1, key: dateKey(year, month, day) };
        };
        const weekdayRule = (value, anchorKey = '') => {
            const anchor = parseKey(anchorKey);
            const date = anchor ? new Date(anchor.key + 'T12:00:00') : new Date();
            const ordinal = Number(value?.ordinal);
            const weekday = Number(value?.weekday);
            return {
                ordinal: Number.isInteger(ordinal) && (ordinal === -1 || (ordinal >= 1 && ordinal <= 5)) ? ordinal : Math.ceil(date.getDate() / 7),
                weekday: Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 ? weekday : date.getDay(),
            };
        };
        const isExplicit = (rule) => rule?.type === 'monthly' && rule.enabled !== false && rule.trigger !== 'complete' && rule.calendarMode !== 'lunar'
            && (rule.monthlyMode === 'weekday' ? !!rule.monthWeek && typeof rule.monthWeek === 'object' : Array.isArray(rule.monthDays));
        const interval = (rule) => Math.max(1, Math.min(3650, Math.trunc(Number(rule?.every) || 1)));
        const candidates = (rule, monthIndex) => {
            const anchor = parseKey(rule?.anchorDate);
            if (!isExplicit(rule) || !anchor || monthIndex < anchor.index || (monthIndex - anchor.index) % interval(rule) !== 0) return [];
            const year = Math.floor(monthIndex / 12);
            const month = monthIndex % 12 + 1;
            if (year < 1 || year > 9999) return [];
            const last = monthLength(year, month);
            if (rule.monthlyMode === 'weekday') {
                const pattern = weekdayRule(rule.monthWeek, anchor.key);
                const firstWeekday = new Date(dateKey(year, month, 1) + 'T12:00:00').getDay();
                const lastWeekday = (firstWeekday + last - 1) % 7;
                const day = pattern.ordinal === -1 ? last - (lastWeekday - pattern.weekday + 7) % 7
                    : 1 + (pattern.weekday - firstWeekday + 7) % 7 + (pattern.ordinal - 1) * 7;
                const key = dateKey(year, month, day);
                return day <= last && key >= anchor.key && (!rule.until || key <= rule.until) ? [key] : [];
            }
            return Array.from(new Set(normalizeDays(rule.monthDays).map((day) => day === -1 ? last : day)
                .filter((day) => day <= last))).sort((left, right) => left - right)
                .map((day) => dateKey(year, month, day))
                .filter((key) => key >= anchor.key && (!rule.until || key <= rule.until));
        };
        const seek = (rule, cursorKey, direction, inclusive = false) => {
            const anchor = parseKey(rule?.anchorDate);
            let cursor = parseKey(cursorKey);
            if (!isExplicit(rule) || !anchor || !cursor || (rule.monthlyMode !== 'weekday' && normalizeDays(rule.monthDays).length === 0)) return '';
            if (direction > 0 && cursor.key < anchor.key) { cursor = anchor; inclusive = true; }
            if (direction < 0 && rule.until && cursor.key > rule.until) { cursor = parseKey(rule.until); inclusive = true; }
            if (!cursor || (direction > 0 && rule.until && cursor.key > rule.until) || (direction < 0 && cursor.key < anchor.key)) return '';
            const every = interval(rule);
            const delta = (cursor.index - anchor.index) / every;
            let monthIndex = anchor.index + (direction > 0 ? Math.ceil(delta) : Math.floor(delta)) * every;
            for (let guard = 0; guard <= 4800; guard += 1, monthIndex += direction * every) {
                if (monthIndex < anchor.index || monthIndex > 119999) return '';
                if (direction > 0 && rule.until && monthIndex > (parseKey(rule.until)?.index ?? 119999)) return '';
                const keys = candidates(rule, monthIndex);
                if (direction < 0) keys.reverse();
                const found = keys.find((key) => direction > 0
                    ? (inclusive ? key >= cursor.key : key > cursor.key)
                    : (inclusive ? key <= cursor.key : key < cursor.key));
                if (found) return found;
            }
            return '';
        };
        const nextDateKey = (rule, cursor, inclusive = false) => seek(rule, cursor, 1, inclusive);
        const previousDateKey = (rule, cursor, inclusive = false) => seek(rule, cursor, -1, inclusive);
        const ordinal = (rule, key) => {
            const target = parseKey(key);
            const anchor = parseKey(rule?.anchorDate);
            if (!target || !anchor || !candidates(rule, target.index).includes(key)) return 0;
            let count = 0;
            for (let monthIndex = anchor.index; monthIndex <= target.index; monthIndex += interval(rule)) {
                count += candidates(rule, monthIndex).filter((candidate) => candidate <= key).length;
            }
            return count;
        };
        const iterate = (rule, options = {}) => {
            const from = String(options.fromDateKey || rule?.anchorDate || '');
            const to = String(options.toDateKey || from);
            if (!parseKey(from) || !parseKey(to) || to < from) return [];
            const limit = Math.max(1, Math.min(2400, Math.trunc(Number(options.limit) || 2400)));
            let current = nextDateKey(rule, from, true);
            let number = current ? ordinal(rule, current) : 0;
            const result = [];
            while (current && current <= to && result.length < limit && (!rule.maxOccurrences || number <= rule.maxOccurrences)) {
                result.push({ dateKey: current, ordinal: number });
                current = nextDateKey(rule, current);
                number += 1;
            }
            return result;
        };
        const afterCompletion = (rule, completedKey) => {
            const completed = parseKey(completedKey);
            if (!completed || rule?.enabled === false) return '';
            const every = interval(rule);
            let nextKey = '';
            if (rule.type === 'monthly' || rule.type === 'yearly') {
                const monthIndex = completed.index + every * (rule.type === 'yearly' ? 12 : 1);
                const year = Math.floor(monthIndex / 12);
                const month = monthIndex % 12 + 1;
                if (year > 9999) return '';
                nextKey = dateKey(year, month, Math.min(completed.day, monthLength(year, month)));
            } else if (['daily', 'weekly', 'workday'].includes(rule.type)) {
                const next = new Date(completed.key + 'T12:00:00');
                if (rule.type === 'workday') {
                    let remaining = every;
                    while (remaining > 0) {
                        next.setDate(next.getDate() + 1);
                        if (next.getDay() !== 0 && next.getDay() !== 6) remaining -= 1;
                    }
                } else {
                    next.setDate(next.getDate() + every * (rule.type === 'weekly' ? 7 : 1));
                }
                nextKey = dateKey(next.getFullYear(), next.getMonth() + 1, next.getDate());
            }
            return parseKey(nextKey) && nextKey > completed.key && (!rule.until || nextKey <= rule.until) ? nextKey : '';
        };
        const label = (value) => {
            const days = normalizeDays(value);
            const dates = days.filter((day) => day > 0);
            return [dates.length ? dates.join('、') + '日' : '', days.includes(-1) ? __tmT("task.lastDay") : ''].filter(Boolean).join('、');
        };
        const weekdayLabel = (value, anchorKey = '') => {
            const pattern = weekdayRule(value, anchorKey);
            return (pattern.ordinal === -1 ? __tmT("task.last") : [__tmT("task.first2"), __tmT("task.second"), __tmT("task.third"), __tmT("task.fourth"), __tmT("task.fifth")][pattern.ordinal - 1])
                + [__tmT("calendar.sunday"), __tmT("calendar.monday"), __tmT("calendar.tuesday"), __tmT("calendar.wednesday"), __tmT("calendar.thursday"), __tmT("calendar.friday"), __tmT("calendar.saturday")][pattern.weekday];
        };
        const weekdayPickerHTML = (value, anchorKey = '') => {
            const pattern = weekdayRule(value, anchorKey);
            const ordinals = [[1, __tmT("task.first2")], [2, __tmT("task.second")], [3, __tmT("task.third")], [4, __tmT("task.fourth")], [5, __tmT("task.fifth")], [-1, __tmT("task.last")]];
            const weekdays = [[0, __tmT("calendar.sunday")], [1, __tmT("calendar.monday")], [2, __tmT("calendar.tuesday")], [3, __tmT("calendar.wednesday")], [4, __tmT("calendar.thursday")], [5, __tmT("calendar.friday")], [6, __tmT("calendar.saturday")]];
            const select = (field, label, values, selected) => '<select data-tm-month-week="' + field + '" aria-label="' + label + '" style="flex:1;min-width:0;height:36px;padding:0 10px;border:1px solid var(--tm-border-color,var(--b3-theme-surface-light));border-radius:6px;background:var(--tm-bg-color,var(--b3-theme-background));color:var(--tm-text-color,var(--b3-theme-on-background));font:inherit;">'
                + values.map(([key, text]) => '<option value="' + key + '"' + (key === selected ? ' selected' : '') + '>' + text + '</option>').join('') + '</select>';
            return '<div style="display:flex;gap:8px;width:100%;min-width:0;">' + select('ordinal', __tmT("task.weekdayOfTheMonth"), ordinals, pattern.ordinal) + select('weekday', __tmT("task.weekday"), weekdays, pattern.weekday) + '</div>';
        };
        const pickerHTML = (value, anchorKey = '') => {
            const days = value === undefined ? [parseKey(anchorKey)?.day || 1] : normalizeDays(value);
            const buttons = Array.from({ length: 32 }, (_, index) => index < 31 ? index + 1 : -1).map((day) => {
                const selected = days.includes(day);
                const title = day === -1 ? __tmT("task.lastDay") : String(day);
                return '<button type="button" class="tm-repeat-month-day' + (selected ? ' is-selected' : '') + '" data-tm-month-day="' + day + '" aria-pressed="' + selected + '" aria-label="' + __tmT('task.repeatMonthDay', { day: day === -1 ? title : String(day) }) + '">' + title + '</button>';
            }).join('');
            return `<style>.tm-repeat-month-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;width:100%;min-width:0}.tm-repeat-month-day{position:relative;z-index:0;min-width:0;height:36px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--tm-text-color,var(--b3-theme-on-background));font:inherit;font-size:12px;font-weight:750;cursor:pointer}.tm-repeat-month-day::after{content:"";position:absolute;z-index:-1;pointer-events:none;width:28px;height:28px;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:999px}.tm-repeat-month-day:hover::after{background:var(--tm-hover-bg,var(--b3-theme-surface-light))}.tm-repeat-month-day.is-selected{color:var(--tm-primary-color,var(--b3-theme-primary))}.tm-repeat-month-day.is-selected::after{background:color-mix(in srgb,var(--tm-primary-color,var(--b3-theme-primary)) 20%,var(--tm-card-bg,var(--b3-theme-background)) 80%)}.tm-repeat-month-day:focus-visible{outline:2px solid var(--tm-primary-color,var(--b3-theme-primary));outline-offset:1px}.tm-repeat-month-day[data-tm-month-day="-1"]{grid-column:span 2;font-weight:500}.tm-repeat-month-day[data-tm-month-day="-1"]::after{width:calc(100% - 8px);border-radius:6px}.tm-repeat-month-days-note{margin:6px 0 0;color:var(--tm-secondary-text,var(--b3-theme-on-surface-light));font-size:12px;line-height:1.5}@media(pointer:coarse){.tm-repeat-month-day{height:44px}.tm-repeat-month-day::after{width:32px;height:32px}}</style><div class="tm-repeat-month-days" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.monthlyDatesMultiSelect")}">` + buttons + '</div><p class="tm-repeat-month-days-note">' + (value === undefined ? __tmT("task.multiSelectKeepsTheOriginalMonthEndRuleWhen") : __tmT("task.datesThatDoNotExistInTheMonthAre")) + '</p>';
        };
        return Object.freeze({ version: 1, normalizeDays, weekdayRule, weekdayLabel, weekdayPickerHTML, isExplicit, candidates, nextDateKey, previousDateKey, ordinal, iterate, afterCompletion, label, pickerHTML });
    }
    const __tmMonthRepeatCore = __createMonthRepeatCore();

    function __tmNormalizeTaskRepeatTrigger(value) {
        const raw = String(value || '').trim().toLowerCase();
        if (raw === 'checkin' || raw === 'check-in' || raw === 'check_in' || raw === '打卡') return 'checkin';
        return raw === 'complete' ? 'complete' : 'due';
    }

    function __tmNormalizeTaskRepeatType(value) {
        const raw = String(value || '').trim().toLowerCase();
        if (!raw || raw === 'none' || raw === 'once') return 'none';
        if (raw === 'weekday' || raw === 'weekdays') return 'workday';
        if (raw === 'everyday') return 'daily';
        if (raw === 'daily' || raw === 'workday' || raw === 'weekly' || raw === 'monthly' || raw === 'yearly' || raw === 'fsrs') return raw;
        return 'none';
    }

    function __tmNormalizeTaskRepeatEvery(value, repeatType) {
        if (__tmNormalizeTaskRepeatType(repeatType) === 'none') return 1;
        const n = parseInt(value, 10);
        if (!Number.isFinite(n) || n <= 0) return 1;
        return Math.min(3650, Math.max(1, n));
    }

    function __tmNormalizeTaskRepeatMonthlyMode(value, repeatType) {
        if (__tmNormalizeTaskRepeatType(repeatType) !== 'monthly') return 'date';
        return String(value || '').trim().toLowerCase() === 'weekday' ? 'weekday' : 'date';
    }

    function __tmNormalizeTaskRepeatCalendarMode(value, repeatType) {
        const type = __tmNormalizeTaskRepeatType(repeatType);
        if (type !== 'monthly' && type !== 'yearly') return 'solar';
        const raw = String(value || '').trim().toLowerCase();
        return raw === 'lunar' || raw === '农历' ? 'lunar' : 'solar';
    }

    function __tmNormalizeTaskRepeatUntil(value) {
        return __tmNormalizeDateOnly(value);
    }

    function __tmNormalizeTaskRepeatMaxOccurrences(value) {
        const parsed = parseInt(value, 10);
        if (!Number.isFinite(parsed) || parsed <= 0) return 0;
        return Math.max(1, Math.min(200, parsed));
    }

    function __tmNormalizeFsrsCardState(value) {
        const raw = (value && typeof value === 'object' && !Array.isArray(value)) ? value : null;
        if (!raw) return null;
        const due = new Date(raw.due || '');
        if (Number.isNaN(due.getTime())) return null;
        const lastReview = raw.last_review ? new Date(raw.last_review) : null;
        return {
            due: due.toISOString(),
            stability: Math.max(0, Number(raw.stability) || 0),
            difficulty: Math.max(0, Number(raw.difficulty) || 0),
            elapsed_days: Math.max(0, parseInt(raw.elapsed_days, 10) || 0),
            scheduled_days: Math.max(0, parseInt(raw.scheduled_days, 10) || 0),
            reps: Math.max(0, parseInt(raw.reps, 10) || 0),
            lapses: Math.max(0, parseInt(raw.lapses, 10) || 0),
            state: Math.max(0, Math.min(3, parseInt(raw.state, 10) || 0)),
            last_review: lastReview && !Number.isNaN(lastReview.getTime()) ? lastReview.toISOString() : '',
        };
    }

    function __tmNormalizeTaskRepeatState(value) {
        const raw = __tmParseTaskRepeatJson(value) || {};
        const fsrsCard = __tmNormalizeFsrsCardState(raw.fsrsCard || raw.fsrs_card || null);
        const checkinHistory = (Array.isArray(raw.checkinHistory) ? raw.checkinHistory : (Array.isArray(raw.checkin_history) ? raw.checkin_history : []))
            .map((entry) => ({
                scheduledDate: __tmNormalizeDateOnly(entry?.scheduledDate || entry?.scheduled_date || entry?.date || ''),
                checkedAt: String(entry?.checkedAt || entry?.checked_at || '').trim(),
                source: String(entry?.source || '').trim(),
            }))
            .filter((entry) => entry.scheduledDate && entry.checkedAt)
            .reduce((out, entry) => {
                const previous = out.byDate.get(entry.scheduledDate);
                if (!previous || String(entry.checkedAt) >= String(previous.checkedAt)) {
                    out.byDate.set(entry.scheduledDate, entry);
                }
                return out;
            }, { byDate: new Map() });
        const normalizedCheckinHistory = Array.from(checkinHistory.byDate.values())
            .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
        const hasBaselineFlag = Object.prototype.hasOwnProperty.call(raw, 'tomatoBaselineSet')
            || Object.prototype.hasOwnProperty.call(raw, 'tomato_baseline_set');
        const tomatoBaselineSet = hasBaselineFlag
            ? (raw.tomatoBaselineSet === true || raw.tomato_baseline_set === true)
            : (Object.prototype.hasOwnProperty.call(raw, 'tomatoBaselineMinutes')
                || Object.prototype.hasOwnProperty.call(raw, 'tomato_baseline_minutes')
                || Object.prototype.hasOwnProperty.call(raw, 'tomatoBaselineHours')
                || Object.prototype.hasOwnProperty.call(raw, 'tomato_baseline_hours')
                || Object.prototype.hasOwnProperty.call(raw, 'tomatoBaselineCount')
                || Object.prototype.hasOwnProperty.call(raw, 'tomato_baseline_count'));
        return {
            version: fsrsCard ? 2 : 1,
            ...(raw.occurrenceId ? { occurrenceId: String(raw.occurrenceId) } : {}),
            ...(raw.lastCompletionId ? { lastCompletionId: String(raw.lastCompletionId) } : {}),
            ...(raw.lastRestoredCompletionId ? { lastRestoredCompletionId: String(raw.lastRestoredCompletionId) } : {}),
            ...(raw.planOverride && typeof raw.planOverride === 'object' ? { planOverride: {
                startDate: __tmNormalizeDateOnly(raw.planOverride.startDate || ''),
                completionTime: __tmNormalizeDateOnly(raw.planOverride.completionTime || ''),
            } } : {}),
            occurrenceCount: Math.max(1, parseInt(raw.occurrenceCount, 10) || 1),
            lastCompletedAt: String(raw.lastCompletedAt || '').trim(),
            lastAdvancedAt: String(raw.lastAdvancedAt || '').trim(),
            lastInstanceStart: __tmNormalizeDateOnly(raw.lastInstanceStart || ''),
            lastInstanceDue: __tmNormalizeDateOnly(raw.lastInstanceDue || ''),
            pendingNativeDoneReset: raw.pendingNativeDoneReset === true || raw.pending_native_done_reset === true,
            tomatoBaselineMinutes: __tmNormalizeTaskTomatoAmount(raw.tomatoBaselineMinutes ?? raw.tomato_baseline_minutes),
            tomatoBaselineHours: __tmNormalizeTaskTomatoAmount(raw.tomatoBaselineHours ?? raw.tomato_baseline_hours),
            tomatoBaselineCount: __tmNormalizeTaskTomatoCount(raw.tomatoBaselineCount ?? raw.tomato_baseline_count),
            tomatoBaselineSet,
            checkinHistory: normalizedCheckinHistory,
            fsrsCard,
        };
    }

    // Round identity is the stored round state only. Older rendered task copies
    // rewrote the rule anchor to the view date, so including it could make the
    // same round read as two different rounds between the row and kernel baseline.
    function __tmGetTaskOccurrenceId(taskLike) {
        const task = taskLike || {};
        const repeatState = __tmNormalizeTaskRepeatState(task.repeatState || task.repeat_state);
        return repeatState.occurrenceId || 'legacy-' + encodeURIComponent(JSON.stringify([
            String(task.id || ''), repeatState.occurrenceCount,
            repeatState.lastAdvancedAt, repeatState.lastCompletedAt,
        ]));
    }

    // Older legacy ids also appended the rendered anchor. Compare the stable round
    // part so an id captured by that format still names the same round.
    function __tmBuildTaskOccurrenceRoundKey(value) {
        const raw = String(value || '').trim();
        if (!raw.startsWith('legacy-')) return '';
        try {
            const parsed = JSON.parse(decodeURIComponent(raw.slice('legacy-'.length)));
            if (!Array.isArray(parsed) || parsed.length < 4) return '';
            return JSON.stringify(parsed.slice(0, 4).map((part) => String(part ?? '')));
        } catch (e) {
            return '';
        }
    }

    function __tmIsSameTaskOccurrenceRound(left, right) {
        const a = String(left || '').trim();
        const b = String(right || '').trim();
        if (!a || !b) return false;
        if (a === b) return true;
        const leftKey = __tmBuildTaskOccurrenceRoundKey(a);
        return !!leftKey && leftKey === __tmBuildTaskOccurrenceRoundKey(b);
    }

    function __tmFindTaskRepeatHistoryEntryByOccurrence(history, occurrenceId) {
        const target = String(occurrenceId || '').trim();
        if (!target || !Array.isArray(history)) return null;
        return history.find((entry) => !!entry && __tmIsSameTaskOccurrenceRound(entry.occurrenceId, target)) || null;
    }

    function __tmIsCheckinTask(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const rawRule = task.repeatRule || task.repeat_rule || '';
        // Completion checks call this for every task; most have no repeat rule,
        // which normalizes to a disabled rule anyway.
        if (!rawRule || (typeof rawRule === 'string' && !rawRule.trim())) return false;
        // Loaded tasks also carry a normalized, disabled rule. Its dates and
        // interval cannot turn it into a check-in.
        if (rawRule.enabled === false) return false;
        const rule = __tmNormalizeTaskRepeatRule(rawRule, {
            startDate: task?.startDate,
            completionTime: task?.completionTime,
        });
        return rule.enabled === true && rule.type !== 'none' && rule.trigger === 'checkin';
    }

    function __tmGetTaskCheckinHistory(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        return __tmNormalizeTaskRepeatState(task.repeatState || task.repeat_state || '').checkinHistory;
    }

    function __tmGetTaskCheckinScheduledDate(taskLike, dateLike = '') {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        if (!__tmIsCheckinTask(task)) return '';
        const target = __tmNormalizeDateOnly(dateLike || new Date());
        if (!target) return '';
        const rule = __tmNormalizeTaskRepeatRule(task.repeatRule || task.repeat_rule || '', {
            startDate: task?.startDate,
            completionTime: task?.completionTime,
        });
        return __tmRepeatCoreOrdinal(rule, target) > 0 ? target : '';
    }

    function __tmIsTaskCheckinChecked(taskLike, dateLike = '') {
        const scheduledDate = __tmNormalizeDateOnly(dateLike || new Date());
        if (!scheduledDate) return false;
        return __tmGetTaskCheckinHistory(taskLike).some((entry) => entry.scheduledDate === scheduledDate);
    }

    function __tmGetTaskCheckinNextDate(taskLike, fromDate = '') {
        if (!__tmIsCheckinTask(taskLike)) return '';
        const from = __tmNormalizeDateOnly(fromDate || new Date());
        const rule = __tmNormalizeTaskRepeatRule(taskLike?.repeatRule || taskLike?.repeat_rule || '', {
            startDate: taskLike?.startDate,
            completionTime: taskLike?.completionTime,
        });
        return __tmRepeatCoreIterate(rule, {
            fromDateKey: from, toDateKey: '9999-12-31', limit: 1,
        })[0]?.dateKey || '';
    }

    // A view date, never a stored start/due date. Keep today's check-in visible
    // until midnight, including an extra check-in outside the planned schedule.
    function __tmGetTaskCheckinCurrentDate(taskLike, todayLike = '') {
        if (!__tmIsCheckinTask(taskLike)) return '';
        const today = __tmNormalizeDateOnly(todayLike || new Date());
        if (__tmIsTaskCheckinChecked(taskLike, today)) return today;
        return __tmGetTaskCheckinNextDate(taskLike, today);
    }

    function __tmGetTaskCheckinTodayHint(taskLike) {
        const today = __tmNormalizeDateOnly(new Date());
        if (__tmIsTaskCheckinChecked(taskLike, today)) return __tmT("settings.checkedInToday");
        const next = __tmGetTaskCheckinNextDate(taskLike, today);
        if (next === today) return __tmT("settings.checkInDueToday");
        return next ? __tmT("task.extraCheckInAvailableTodayNext", { next: next }) : __tmT("task.checkInPlanFinishedExtraCheckInAvailableToday");
    }

    function __tmIsRecurringNativeDoneHeld(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) return false;
        const rawState = task?.repeatState || task?.repeat_state || '';
        // Without stored repeat state there is no pending native reset to hold.
        if (!rawState || (typeof rawState === 'string' && !rawState.trim())) return false;
        // Avoid rebuilding the whole history for the default state. Serialized
        // states still need parsing, and either spelling can request a reset.
        if (typeof rawState === 'object' && rawState.pendingNativeDoneReset !== true
            && rawState.pending_native_done_reset !== true) return false;
        const repeatState = __tmNormalizeTaskRepeatState(rawState);
        if (repeatState.pendingNativeDoneReset !== true) return false;
        const marker = typeof __tmResolveTaskMarker === 'function' ? __tmResolveTaskMarker(task) : (task.taskMarker ?? task.task_marker);
        if (marker === '/' || marker === '-') return false;
        const completedAt = __tmNormalizeTaskCompleteAtValue(
            task.taskCompleteAt
            ?? task.task_complete_at
            ?? __tmResolveTaskCompletedAtRaw(task, { completedOnly: false })
        );
        return !!completedAt && completedAt === __tmNormalizeTaskCompleteAtValue(repeatState.lastCompletedAt);
    }

    function __tmResolveRecurringOpenStatus(task, statusOptions) {
        if (!Array.isArray(statusOptions)) return null;
        const findOpen = id => (id && statusOptions.find(item => item?.id === id && (item.marker === ' ' || item.marker === '/'))) || null;
        const current = findOpen(task.customStatus ?? task.custom_status);
        if (current) return current;

        // Only a held checkbox hides the current round's status. Never reuse
        // a previous round's values for an ordinary task or a cleared field.
        const state = __tmParseTaskRepeatJson(task.repeatState || task.repeat_state);
        if (state?.pendingNativeDoneReset !== true && state?.pending_native_done_reset !== true) return null;
        const raw = task.repeatHistory || task.repeat_history;
        const history = Array.isArray(raw) ? raw : __tmNormalizeTaskRepeatHistory(raw, { readOnly: true });
        const owner = history.find(entry => state.lastCompletionId
            ? entry?.id === state.lastCompletionId
            : state.lastCompletedAt && entry?.completedAt === state.lastCompletedAt);
        // Completing early twice: before retains the physical X for undo,
        // while the entry itself records the logical status of that round.
        return findOpen(owner?.before?.done ? owner.customStatus : (owner?.before?.customStatus ?? owner?.customStatus));
    }

    function __tmRepeatEntryOwnsCheckbox(task, entry) {
        if (!entry || task?.isRecurringInstance || __tmIsCheckinTask(task)) return false;
        const state = __tmNormalizeTaskRepeatState(task.repeatState || task.repeat_state);
        if (state.pendingNativeDoneReset) {
            if (!__tmIsRecurringNativeDoneHeld(task)) return false;
        } else if (task.done !== true || entry.nextDue || entry.nextStart) return false;
        if (state.lastCompletionId) return state.lastCompletionId === entry.id;
        // Older records used only the completion timestamp.
        const completedAt = __tmNormalizeTaskCompleteAtValue(state.lastCompletedAt || task.taskCompleteAt || task.task_complete_at);
        return !!completedAt && completedAt === __tmNormalizeTaskCompleteAtValue(entry.completedAt);
    }

    function __tmGetRecurringOccurrenceDateKey(task) {
        return __tmNormalizeDateOnly(task?.completionTime) || __tmNormalizeDateOnly(task?.startDate);
    }

    function __tmGetRecurringNativeDoneResetDateKey(task) {
        if (!__tmIsRecurringNativeDoneHeld(task)) return '';
        const nextDate = __tmGetRecurringOccurrenceDateKey(task);
        if (nextDate) return nextDate;
        // Older held tasks may have no scheduled date left.
        const repeatState = __tmNormalizeTaskRepeatState(task.repeatState || task.repeat_state);
        return __tmShiftTaskRepeatDateKey(__tmGetTaskCompletionDateKey(repeatState.lastCompletedAt), 1);
    }

    function __tmNormalizeTaskTomatoAmount(value) {
        const number = Number(value);
        return Number.isFinite(number) && number > 0 ? Math.round(number * 100) / 100 : 0;
    }

    function __tmNormalizeTaskTomatoCount(value) {
        const number = Number(value);
        return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
    }

    function __tmSubtractTaskTomatoValue(total, baseline, normalizer) {
        const current = normalizer(total);
        const start = normalizer(baseline);
        return current >= start ? normalizer(current - start) : current;
    }

    // Only reuse arrays produced here, and only for readers. Edits and rollback still get independent copies.
    const __tmNormalizedRepeatHistories = new WeakSet();
    function __tmNormalizeTaskRepeatHistory(value, options = {}) {
        if (options.readOnly && __tmNormalizedRepeatHistories.has(value)) return value;
        const raw = (() => {
            if (Array.isArray(value)) return value;
            if (typeof value === 'string') {
                const text = String(value || '').trim();
                if (!text) return [];
                try {
                    const parsed = JSON.parse(text);
                    return Array.isArray(parsed) ? parsed : [];
                } catch (e) {
                    return [];
                }
            }
            return [];
        })();
        const normalized = raw.map((item) => {
            const entry = (item && typeof item === 'object' && !Array.isArray(item)) ? item : {};
            return {
                ...(entry.id ? { id: String(entry.id) } : {}),
                ...(entry.occurrenceId ? { occurrenceId: String(entry.occurrenceId) } : {}),
                ...(entry.ruleSignature ? { ruleSignature: String(entry.ruleSignature) } : {}),
                ...(entry.before && typeof entry.before === 'object' ? { before: {
                    done: entry.before.done === true,
                    customStatus: String(entry.before.customStatus || ''),
                    taskCompleteAt: String(entry.before.taskCompleteAt || ''),
                    startDate: __tmNormalizeDateOnly(entry.before.startDate || ''),
                    completionTime: __tmNormalizeDateOnly(entry.before.completionTime || ''),
                    repeatState: __tmNormalizeTaskRepeatState(entry.before.repeatState),
                } } : {}),
                ...(entry.origin && typeof entry.origin === 'object' ? { origin: { ...entry.origin } } : {}),
                completedAt: String(entry.completedAt || '').trim(),
                occurrenceNumber: Math.max(0, parseInt(entry.occurrenceNumber, 10) || 0),
                totalOccurrences: __tmNormalizeTaskRepeatMaxOccurrences(entry.totalOccurrences),
                sourceStart: __tmNormalizeDateOnly(entry.sourceStart || ''),
                sourceDue: __tmNormalizeDateOnly(entry.sourceDue || ''),
                nextStart: __tmNormalizeDateOnly(entry.nextStart || ''),
                nextDue: __tmNormalizeDateOnly(entry.nextDue || ''),
                content: String(entry.content || '').trim(),
                docId: String(entry.docId || '').trim(),
                docName: String(entry.docName || '').trim(),
                h2: String(entry.h2 || '').trim(),
                h2Id: String(entry.h2Id || '').trim(),
                h2Path: String(entry.h2Path || '').trim(),
                priority: String(entry.priority || '').trim(),
                customStatus: String(entry.customStatus || '').trim(),
                duration: String(entry.duration || '').trim(),
                tomatoMinutes: String(entry.tomatoMinutes ?? entry.tomato_minutes ?? '').trim(),
                tomatoHours: String(entry.tomatoHours ?? entry.tomato_hours ?? '').trim(),
                tomatoCount: String(entry.tomatoCount ?? entry.tomato_count ?? '').trim(),
                tomatoOccurrenceMinutes: String(entry.tomatoOccurrenceMinutes ?? entry.tomato_occurrence_minutes ?? '').trim(),
                tomatoOccurrenceHours: String(entry.tomatoOccurrenceHours ?? entry.tomato_occurrence_hours ?? '').trim(),
                tomatoOccurrenceCount: String(entry.tomatoOccurrenceCount ?? entry.tomato_occurrence_count ?? '').trim(),
                remark: String(entry.remark || '').trim(),
                docSeq: Number.isFinite(Number(entry.docSeq)) ? Number(entry.docSeq) : Number.NaN,
                rating: Math.max(0, Math.min(4, parseInt(entry.rating, 10) || 0)),
                fsrsBefore: __tmNormalizeFsrsCardState(entry.fsrsBefore || null),
                fsrsAfter: __tmNormalizeFsrsCardState(entry.fsrsAfter || null),
            };
        }).filter((item) => item.completedAt || item.sourceStart || item.sourceDue || item.nextStart || item.nextDue);
        normalized.forEach((item, index) => {
            const previous = normalized[index + 1] || null;
            if (!item.tomatoOccurrenceMinutes) {
                item.tomatoOccurrenceMinutes = String(__tmSubtractTaskTomatoValue(
                    item.tomatoMinutes,
                    previous?.tomatoMinutes,
                    __tmNormalizeTaskTomatoAmount,
                ));
            }
            if (!item.tomatoOccurrenceHours) {
                item.tomatoOccurrenceHours = String(__tmSubtractTaskTomatoValue(
                    item.tomatoHours,
                    previous?.tomatoHours,
                    __tmNormalizeTaskTomatoAmount,
                ));
            }
            if (!item.tomatoOccurrenceCount) {
                item.tomatoOccurrenceCount = String(__tmSubtractTaskTomatoValue(
                    item.tomatoCount,
                    previous?.tomatoCount,
                    __tmNormalizeTaskTomatoCount,
                ));
            }
        });
        __tmNormalizedRepeatHistories.add(normalized);
        return normalized;
    }

    function __tmGetTaskTomatoCumulativeValues(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        return {
            tomatoMinutes: __tmNormalizeTaskTomatoAmount(task?.tomatoMinutes ?? task?.tomato_minutes),
            tomatoHours: __tmNormalizeTaskTomatoAmount(task?.tomatoHours ?? task?.tomato_hours),
            tomatoCount: __tmNormalizeTaskTomatoCount(task?.tomatoCount ?? task?.tomato_count),
        };
    }

    function __tmGetTaskTomatoFocusValues(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const cumulative = __tmGetTaskTomatoCumulativeValues(task);
        if (task.isRecurringInstance === true || String(task?.id || '').startsWith('repeatinst:')) {
            return {
                tomatoMinutes: __tmNormalizeTaskTomatoAmount(task?.tomatoOccurrenceMinutes ?? task?.tomato_occurrence_minutes ?? cumulative.tomatoMinutes),
                tomatoHours: __tmNormalizeTaskTomatoAmount(task?.tomatoOccurrenceHours ?? task?.tomato_occurrence_hours ?? cumulative.tomatoHours),
                tomatoCount: __tmNormalizeTaskTomatoCount(task?.tomatoOccurrenceCount ?? task?.tomato_occurrence_count ?? cumulative.tomatoCount),
            };
        }
        const rule = __tmNormalizeTaskRepeatRule(task?.repeatRule || task?.repeat_rule || '', {
            startDate: task?.startDate,
            completionTime: task?.completionTime,
        });
        if (!rule.enabled || rule.type === 'none') return cumulative;
        const state = __tmNormalizeTaskRepeatState(task?.repeatState || task?.repeat_state);
        let baseline = state;
        if (!state.tomatoBaselineSet) {
            const rawHistory = task.repeatHistory || task.repeat_history;
            const head = Array.isArray(rawHistory) && rawHistory[0];
            // Legacy tasks without a baseline only need the latest cumulative totals, never all prior deltas.
            const latestHistory = head && (head.completedAt || head.sourceDue || head.sourceStart || head.nextStart || head.nextDue)
                ? __tmGetTaskTomatoCumulativeValues(head)
                : (rawHistory?.length ? __tmNormalizeTaskRepeatHistory(rawHistory, { readOnly: true })[0] : null);
            if (latestHistory) {
                baseline = {
                    tomatoBaselineMinutes: latestHistory.tomatoMinutes,
                    tomatoBaselineHours: latestHistory.tomatoHours,
                    tomatoBaselineCount: latestHistory.tomatoCount,
                };
            }
        }
        return {
            tomatoMinutes: __tmSubtractTaskTomatoValue(cumulative.tomatoMinutes, baseline.tomatoBaselineMinutes, __tmNormalizeTaskTomatoAmount),
            tomatoHours: __tmSubtractTaskTomatoValue(cumulative.tomatoHours, baseline.tomatoBaselineHours, __tmNormalizeTaskTomatoAmount),
            tomatoCount: __tmSubtractTaskTomatoValue(cumulative.tomatoCount, baseline.tomatoBaselineCount, __tmNormalizeTaskTomatoCount),
        };
    }

    function __tmGetTaskRepeatCompletedCount(taskLike, ruleInput = null) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const rule = __tmNormalizeTaskRepeatRule(
            ruleInput || task?.repeatRule || task?.repeat_rule || '',
            { startDate: task?.startDate, completionTime: task?.completionTime }
        );
        const state = __tmNormalizeTaskRepeatState(task?.repeatState || task?.repeat_state);
        if (rule.trigger === 'checkin') return state.checkinHistory.filter((entry) => __tmGetTaskCheckinScheduledDate(task, entry.scheduledDate)).length;
        const history = __tmNormalizeTaskRepeatHistory(task.repeatHistory || task.repeat_history, { readOnly: true });
        let completed = history.length;
        let done = task?.done === true;
        try {
            if (typeof __tmIsTaskDoneEffective === 'function') done = __tmIsTaskDoneEffective(task);
        } catch (e) {}
        if (done && !history.some(entry => entry.id === state.lastCompletionId || entry.completedAt === task.taskCompleteAt)) completed += 1;
        return completed;
    }

    function __tmGetTaskRepeatProgressText(taskLike, ruleInput = null) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const rule = __tmNormalizeTaskRepeatRule(
            ruleInput || task?.repeatRule || task?.repeat_rule || '',
            { startDate: task?.startDate, completionTime: task?.completionTime }
        );
        if (!rule.enabled || rule.type === 'none') return '';
        const repeatState = __tmNormalizeTaskRepeatState(task.repeatState);
        if (repeatState.lastCompletionId && task.done === true && !repeatState.pendingNativeDoneReset) return __tmT("task.scheduleEnded");
        if (rule.maxOccurrences <= 0) return '';
        if (rule.trigger === 'checkin') {
            const completed = __tmGetTaskRepeatCompletedCount(task, rule);
            const extra = __tmGetTaskCheckinHistory(task).length - completed;
            return __tmT("task.scheduledCheckIns", { completed: completed, maxOccurrences: rule.maxOccurrences, value3: extra > 0 ? __tmT("task.extraOccurrences", { extra: extra }) : '' });
        }
        return __tmT("task.cycle", { value1: Math.min(rule.maxOccurrences, __tmNormalizeTaskRepeatState(task.repeatState).occurrenceCount), maxOccurrences: rule.maxOccurrences });
    }

    function __tmResolveTaskRepeatHistoryOccurrenceNumber(taskLike, historyItem, orderIndex = 0) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const history = (historyItem && typeof historyItem === 'object') ? historyItem : {};
        const explicit = Math.max(0, parseInt(history.occurrenceNumber, 10) || 0);
        if (explicit > 0) return explicit;
        return Math.max(1, __tmGetTaskRepeatCompletedCount(task) - Math.max(0, Number(orderIndex) || 0));
    }

    function __tmNormalizeTaskRepeatWeekdays(value, fallbackDate = '') {
        let values = [];
        if (Array.isArray(value)) {
            values = value;
        } else if (typeof value === 'number') {
            values = [value];
        } else if (typeof value === 'string' && String(value || '').trim()) {
            const text = String(value || '').trim();
            try {
                const parsed = JSON.parse(text);
                values = Array.isArray(parsed) ? parsed : [parsed];
            } catch (e) {
                values = text.split(',');
            }
        }
        const normalized = Array.from(new Set(values
            .map((item) => Number(item))
            .filter((item) => Number.isInteger(item) && item >= 0 && item <= 6)))
            .sort((left, right) => left - right);
        return normalized;
    }

    function __tmNormalizeTaskRepeatRule(value, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const valueText = typeof value === 'string' ? String(value || '').trim() : '';
        if (!value || (typeof value === 'string' && !valueText)) {
            return {
                version: 1,
                enabled: false,
                trigger: __tmNormalizeTaskRepeatTrigger(opts.trigger || ''),
                type: 'none',
                every: 1,
                weekdays: [],
                monthlyMode: 'date',
                calendarMode: 'solar',
                until: '',
                maxOccurrences: 0,
                anchorDate: __tmNormalizeDateOnly(
                    opts.anchorDate
                    || opts.startDate
                    || opts.completionTime
                    || new Date()
                ),
            };
        }
        const raw = __tmParseTaskRepeatJson(value) || {};
        const type = __tmNormalizeTaskRepeatType(raw.type || raw.repeatType || raw.interval || '');
        const enabledRaw = raw.enabled;
        const enabled = enabledRaw === undefined
            ? (type !== 'none')
            : !!enabledRaw;
        const fallbackAnchor = __tmNormalizeDateOnly(
            opts.anchorDate
            || raw.anchorDate
            || opts.startDate
            || opts.completionTime
            || new Date()
        );
        const maxOccurrences = enabled && type !== 'fsrs' ? __tmNormalizeTaskRepeatMaxOccurrences(raw.maxOccurrences) : 0;
        const trigger = type === 'fsrs' ? 'complete' : __tmNormalizeTaskRepeatTrigger(raw.trigger || opts.trigger || '');
        const completionBased = trigger === 'complete';
        return {
            version: 1,
            enabled: enabled && type !== 'none',
            trigger,
            type: enabled ? type : 'none',
            every: __tmNormalizeTaskRepeatEvery(raw.every, type),
            weekdays: enabled && !completionBased && type === 'weekly'
                ? __tmNormalizeTaskRepeatWeekdays(raw.weekdays ?? raw.weekDays ?? raw.weekday, fallbackAnchor)
                : [],
            monthlyMode: completionBased ? 'date' : __tmNormalizeTaskRepeatMonthlyMode(raw.monthlyMode, type),
            ...(!completionBased && type === 'monthly' && __tmNormalizeTaskRepeatMonthlyMode(raw.monthlyMode, type) === 'date'
                && __tmNormalizeTaskRepeatCalendarMode(raw.calendarMode || raw.repeatCalendarMode, type) !== 'lunar'
                && raw.monthDays !== undefined ? { monthDays: __tmMonthRepeatCore.normalizeDays(raw.monthDays) } : {}),
            ...(!completionBased && type === 'monthly' && raw.monthlyMode === 'weekday' && raw.monthWeek && raw.calendarMode !== 'lunar'
                ? { monthWeek: __tmMonthRepeatCore.weekdayRule(raw.monthWeek, fallbackAnchor) } : {}),
            calendarMode: completionBased ? 'solar' : __tmNormalizeTaskRepeatCalendarMode(raw.calendarMode || raw.repeatCalendarMode, type),
            until: enabled && type !== 'fsrs' && maxOccurrences === 0 ? __tmNormalizeTaskRepeatUntil(raw.until || raw.repeatUntil || '') : '',
            maxOccurrences,
            anchorDate: fallbackAnchor,
        };
    }

    function __tmFormatDateKeyFromDate(date) {
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
        const pad = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    // Completion-based repeats count from the local calendar day of the completion. The stored
    // timestamp is written in UTC+8, so its date part is only right in that zone.
    // A date-only value is used as written.
    function __tmGetTaskCompletionDateKey(value) {
        const raw = String(value || '').trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
        const normalized = __tmNormalizeTaskCompleteAtValue(raw);
        const date = /^\d{4}-\d{2}-\d{2}[T\s]/.test(normalized) ? new Date(normalized) : null;
        return date && !Number.isNaN(date.getTime()) ? __tmFormatDateKeyFromDate(date) : __tmNormalizeDateOnly(normalized);
    }

    function __tmBuildLocalNoonDateFromKey(value) {
        const key = __tmNormalizeDateOnly(value);
        if (!key) return null;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
        if (!m) return null;
        const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
        return Number.isNaN(dt.getTime()) ? null : dt;
    }

    function __tmGetTaskRepeatMondayStart(dateLike) {
        const date = dateLike instanceof Date ? new Date(dateLike.getTime()) : __tmBuildLocalNoonDateFromKey(dateLike);
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
        date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
        date.setHours(12, 0, 0, 0);
        return date;
    }

    function __tmGetTaskRepeatLocalDayOrdinal(dateLike) {
        const date = dateLike instanceof Date ? dateLike : __tmBuildLocalNoonDateFromKey(dateLike);
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return Number.NaN;
        return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    }

    function __tmShiftTaskRepeatDateKey(dateKey, days) {
        const date = __tmBuildLocalNoonDateFromKey(dateKey);
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
        date.setDate(date.getDate() + Number(days || 0));
        return __tmFormatDateKeyFromDate(date);
    }

    function __tmFindTaskRepeatNextWeeklyDate(baseDate, rule) {
        const base = baseDate instanceof Date ? new Date(baseDate.getTime()) : __tmBuildLocalNoonDateFromKey(baseDate);
        if (!(base instanceof Date) || Number.isNaN(base.getTime())) return null;
        const anchor = __tmBuildLocalNoonDateFromKey(rule?.anchorDate) || base;
        const baseWeek = __tmGetTaskRepeatMondayStart(base);
        const anchorWeek = __tmGetTaskRepeatMondayStart(anchor);
        if (!baseWeek || !anchorWeek) return null;
        const weekdays = __tmNormalizeTaskRepeatWeekdays(rule?.weekdays, rule?.anchorDate || __tmFormatDateKeyFromDate(anchor));
        const every = Math.max(1, Number(rule?.every) || 1);
        if (!weekdays.length) {
            const next = new Date(base.getTime());
            next.setDate(next.getDate() + every * 7);
            return next;
        }
        const offsets = weekdays.map((weekday) => (weekday + 6) % 7).sort((left, right) => left - right);
        const diffWeeks = Math.round((__tmGetTaskRepeatLocalDayOrdinal(baseWeek) - __tmGetTaskRepeatLocalDayOrdinal(anchorWeek)) / 7);
        let candidateWeek = diffWeeks < 0 ? new Date(anchorWeek.getTime()) : new Date(baseWeek.getTime());
        if (diffWeeks >= 0) {
            const remainder = diffWeeks % every;
            if (remainder !== 0) candidateWeek.setDate(candidateWeek.getDate() + (every - remainder) * 7);
        }
        for (let guard = 0; guard < 2; guard += 1) {
            for (const dayOffset of offsets) {
                const candidate = new Date(candidateWeek.getTime());
                candidate.setDate(candidate.getDate() + dayOffset);
                if (candidate.getTime() > base.getTime() && candidate.getTime() >= anchor.getTime()) return candidate;
            }
            candidateWeek.setDate(candidateWeek.getDate() + every * 7);
        }
        return null;
    }

    function __tmGetTaskRepeatMonthWeekOrdinal(dateLike) {
        const dt = (dateLike instanceof Date) ? dateLike : __tmBuildLocalNoonDateFromKey(dateLike);
        if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return 1;
        return Math.max(1, Math.min(5, Math.floor((dt.getDate() - 1) / 7) + 1));
    }

    function __tmBuildTaskRepeatMonthlyWeekdayDate(baseDate, deltaMonths) {
        const base = (baseDate instanceof Date) ? new Date(baseDate.getTime()) : __tmBuildLocalNoonDateFromKey(baseDate);
        if (!(base instanceof Date) || Number.isNaN(base.getTime())) return null;
        const months = Number(deltaMonths) || 0;
        const total = base.getFullYear() * 12 + base.getMonth() + months;
        const year = Math.floor(total / 12);
        const month = ((total % 12) + 12) % 12;
        const weekday = base.getDay();
        const ordinal = __tmGetTaskRepeatMonthWeekOrdinal(base);
        const firstDay = new Date(year, month, 1, 12, 0, 0, 0);
        const firstWeekday = firstDay.getDay();
        const offset = (weekday - firstWeekday + 7) % 7;
        const day = 1 + offset + (ordinal - 1) * 7;
        const lastDay = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate();
        if (day > lastDay) return null;
        return new Date(year, month, day, 12, 0, 0, 0);
    }

    function __tmBuildTaskRepeatMonthlyDate(baseDate, deltaMonths, anchorDateLike = '') {
        const base = (baseDate instanceof Date) ? new Date(baseDate.getTime()) : __tmBuildLocalNoonDateFromKey(baseDate);
        if (!(base instanceof Date) || Number.isNaN(base.getTime())) return null;
        const anchor = __tmBuildLocalNoonDateFromKey(anchorDateLike);
        const months = Number(deltaMonths) || 0;
        const total = base.getFullYear() * 12 + base.getMonth() + months;
        const year = Math.floor(total / 12);
        const month = ((total % 12) + 12) % 12;
        const lastDay = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate();
        const preferredDay = (anchor instanceof Date && !Number.isNaN(anchor.getTime()))
            ? anchor.getDate()
            : base.getDate();
        const day = Math.min(preferredDay, lastDay);
        return new Date(year, month, day, 12, 0, 0, 0);
    }

    function __tmBuildTaskRepeatYearlyDate(baseDate, deltaYears, anchorDateLike = '') {
        const base = (baseDate instanceof Date) ? new Date(baseDate.getTime()) : __tmBuildLocalNoonDateFromKey(baseDate);
        if (!(base instanceof Date) || Number.isNaN(base.getTime())) return null;
        const anchor = __tmBuildLocalNoonDateFromKey(anchorDateLike) || base;
        const year = base.getFullYear() + (Number(deltaYears) || 0);
        const month = anchor.getMonth();
        const lastDay = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate();
        const day = Math.min(anchor.getDate(), lastDay);
        return new Date(year, month, day, 12, 0, 0, 0);
    }

    const __TM_LUNAR_MONTH_TEXT_MAP = {
        '正': 1, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6,
        '七': 7, '八': 8, '九': 9, '十': 10, '十一': 11, '冬': 11,
        '十二': 12, '腊': 12,
    };

    function __tmParseLunarChineseNumber(text) {
        const raw = String(text || '').trim();
        if (!raw) return 0;
        if (/^\d+$/.test(raw)) return parseInt(raw, 10) || 0;
        const s = raw.replace(/[月日号]/g, '').replace(/^初/, '');
        const digitMap = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
        if (s.startsWith('廿')) return 20 + (digitMap[s.slice(1)] || 0);
        if (s.startsWith('卅')) return 30 + (digitMap[s.slice(1)] || 0);
        if (s === '十') return 10;
        if (s.startsWith('十')) return 10 + (digitMap[s.slice(1)] || 0);
        if (s.includes('十')) {
            const parts = s.split('十');
            return (digitMap[parts[0]] || 0) * 10 + (digitMap[parts[1]] || 0);
        }
        return digitMap[s] || 0;
    }

    function __tmParseLunarMonthText(text) {
        const raw = String(text || '').trim().replace(/^闰/, '').replace(/月$/u, '');
        if (!raw) return 0;
        if (/^\d+$/.test(raw)) return parseInt(raw, 10) || 0;
        return __TM_LUNAR_MONTH_TEXT_MAP[raw] || __tmParseLunarChineseNumber(raw);
    }

    // ICU's Chinese calendar data is not reliable for every future year (for
    // example, it places 2027 lunar New Year's Day one day late). Keep the
    // established 1900-2049 table as the authoritative local conversion and
    // use ICU only outside the table's range.
    const __TM_LUNAR_INFO_1900_2049 = Object.freeze([
        0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
        0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
        0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
        0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
        0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
        0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5d0, 0x14573, 0x052d0, 0x0a9a8, 0x0e950, 0x06aa0,
        0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
        0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b5a0, 0x195a6,
        0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
        0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0,
        0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
        0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
        0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
        0x05aa0, 0x076a3, 0x096d0, 0x04bd7, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
        0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
    ]);

    const __TM_LUNAR_YEAR_MONTHS = new Map();

    // Months of a table year in calendar order; a leap month follows its regular month.
    function __tmGetLunarYearMonths(lunarYear) {
        if (__TM_LUNAR_YEAR_MONTHS.has(lunarYear)) return __TM_LUNAR_YEAR_MONTHS.get(lunarYear);
        const value = __TM_LUNAR_INFO_1900_2049[lunarYear - 1900];
        const leapMonth = value & 0xf;
        const months = [];
        for (let month = 1; Number.isFinite(value) && month <= 12; month += 1) {
            months.push({ month, isLeap: false, days: (value & (0x10000 >> month)) ? 30 : 29 });
            if (month === leapMonth) months.push({ month, isLeap: true, days: (value & 0x10000) ? 30 : 29 });
        }
        __TM_LUNAR_YEAR_MONTHS.set(lunarYear, months);
        return months;
    }

    // Length of a lunar month; 0 when the table has no such month (or no such leap month).
    function __tmGetLunarMonthDays(lunarYear, month, isLeap) {
        return __tmGetLunarYearMonths(lunarYear).find((item) => item.month === month && item.isLeap === !!isLeap)?.days || 0;
    }

    function __tmGetTableLunarDateInfo(date) {
        // Count calendar days rather than elapsed time: local UTC offsets differ between 1900 and today.
        let offset = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(1900, 0, 31)) / 86400000);
        if (offset < 0) return null;
        for (let relatedYear = 1900; relatedYear <= 2049; relatedYear += 1) {
            for (const { month, isLeap, days } of __tmGetLunarYearMonths(relatedYear)) {
                if (offset < days) return { relatedYear, month, day: offset + 1, isLeap };
                offset -= days;
            }
        }
        return null;
    }

    let __tmChineseCalendarFormatter = null;
    function __tmGetChineseCalendarFormatter() {
        if (__tmChineseCalendarFormatter) return __tmChineseCalendarFormatter;
        try {
            __tmChineseCalendarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
            });
        } catch (e) {
            __tmChineseCalendarFormatter = null;
        }
        return __tmChineseCalendarFormatter;
    }

    function __tmGetLunarDateInfo(dateLike) {
        const dt = (dateLike instanceof Date) ? new Date(dateLike.getTime()) : __tmBuildLocalNoonDateFromKey(dateLike);
        if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return null;
        dt.setHours(12, 0, 0, 0);
        const tableInfo = __tmGetTableLunarDateInfo(dt);
        if (tableInfo) return tableInfo;
        const formatter = __tmGetChineseCalendarFormatter();
        if (!formatter) return null;
        try {
            const parts = formatter.formatToParts(dt);
            const getPart = (type) => String((parts.find((part) => part.type === type) || {}).value || '').trim();
            const monthText = getPart('month');
            const dayText = getPart('day');
            const relatedYearText = getPart('relatedYear') || getPart('year');
            const relatedYear = parseInt(relatedYearText, 10);
            const month = __tmParseLunarMonthText(monthText);
            const day = __tmParseLunarChineseNumber(dayText);
            const isLeap = /^闰/.test(monthText);
            if (!Number.isFinite(relatedYear) || !month || !day) return null;
            return { relatedYear, month, day, isLeap };
        } catch (e) {
            return null;
        }
    }

    try { globalThis.__tmGetChineseLunarDateInfo = __tmGetLunarDateInfo; } catch (e) {}

    function __tmGetLunarMonthIndex(info) {
        if (!info || !Number.isFinite(Number(info.relatedYear)) || !Number.isFinite(Number(info.month))) return Number.NaN;
        return Number(info.relatedYear) * 12 + Number(info.month) - 1;
    }

    // Leap months only count when the anchor is in a leap month; an anchor on day 30
    // falls on the last day of a 29-day month instead of skipping it.
    function __tmIsLunarMonthlyRepeatDay(info, anchorInfo) {
        if (!info || (info.isLeap && !anchorInfo.isLeap)) return false;
        return info.day === Math.min(anchorInfo.day, __tmGetLunarMonthDays(info.relatedYear, info.month, info.isLeap) || anchorInfo.day);
    }

    function __tmFindTaskRepeatNextLunarMonthlyDate(baseDate, rule) {
        const base = (baseDate instanceof Date) ? new Date(baseDate.getTime()) : __tmBuildLocalNoonDateFromKey(baseDate);
        const anchor = __tmBuildLocalNoonDateFromKey(rule?.anchorDate) || base;
        const anchorInfo = __tmGetLunarDateInfo(anchor);
        if (!(base instanceof Date) || Number.isNaN(base.getTime()) || !anchorInfo) return null;
        const anchorIndex = __tmGetLunarMonthIndex(anchorInfo);
        if (!Number.isFinite(anchorIndex)) return null;
        const every = Math.max(1, Number(rule?.every) || 1);
        const cursor = new Date(base.getTime());
        cursor.setDate(cursor.getDate() + 1);
        cursor.setHours(12, 0, 0, 0);
        const guardLimit = Math.min(130000, Math.max(800, (every + 2) * 34 + 400));
        for (let i = 0; i < guardLimit; i += 1) {
            const info = __tmGetLunarDateInfo(cursor);
            if (__tmIsLunarMonthlyRepeatDay(info, anchorInfo)) {
                const diffMonths = __tmGetLunarMonthIndex(info) - anchorIndex;
                if (diffMonths > 0 && diffMonths % every === 0) return new Date(cursor.getTime());
            }
            cursor.setDate(cursor.getDate() + 1);
        }
        return null;
    }

    function __tmFindTaskRepeatLunarYearDate(relatedYear, anchorInfo) {
        const year = Math.trunc(Number(relatedYear));
        if (!Number.isFinite(year) || !anchorInfo) return null;
        // A leap-month anchor uses the regular month in years without that leap month,
        // and day 30 uses the last day of a 29-day month, so no year is skipped.
        const isLeap = anchorInfo.isLeap && __tmGetLunarMonthDays(year, anchorInfo.month, true) > 0;
        const day = Math.min(anchorInfo.day, __tmGetLunarMonthDays(year, anchorInfo.month, isLeap) || anchorInfo.day);
        const start = new Date(year, 0, 1, 12, 0, 0, 0);
        for (let i = 0; i < 430; i += 1) {
            const info = __tmGetLunarDateInfo(start);
            if (info
                && info.relatedYear === year
                && info.month === anchorInfo.month
                && info.day === day
                && info.isLeap === isLeap) {
                return new Date(start.getTime());
            }
            start.setDate(start.getDate() + 1);
        }
        return null;
    }

    function __tmFindTaskRepeatNextLunarYearlyDate(baseDate, rule) {
        const base = (baseDate instanceof Date) ? new Date(baseDate.getTime()) : __tmBuildLocalNoonDateFromKey(baseDate);
        const anchor = __tmBuildLocalNoonDateFromKey(rule?.anchorDate) || base;
        const anchorInfo = __tmGetLunarDateInfo(anchor);
        if (!(base instanceof Date) || Number.isNaN(base.getTime()) || !anchorInfo) return null;
        const baseInfo = __tmGetLunarDateInfo(base) || anchorInfo;
        const every = Math.max(1, Number(rule?.every) || 1);
        let diffYears = Math.max(0, Number(baseInfo.relatedYear) - Number(anchorInfo.relatedYear));
        const mod = diffYears % every;
        if (mod !== 0) diffYears += (every - mod);
        let relatedYear = Number(anchorInfo.relatedYear) + diffYears;
        for (let i = 0; i < 30; i += 1) {
            const candidate = __tmFindTaskRepeatLunarYearDate(relatedYear, anchorInfo);
            if (candidate && candidate.getTime() > base.getTime()) return candidate;
            relatedYear += every;
        }
        return null;
    }

    function __tmAdvanceTaskRepeatDateKey(dateKey, ruleInput) {
        const key = __tmNormalizeDateOnly(dateKey);
        if (!key) return '';
        const rule = __tmNormalizeTaskRepeatRule(ruleInput, {
            startDate: key,
            completionTime: key,
        });
        if (!rule.enabled || rule.type === 'none') return key;
        if (rule.trigger === 'complete') return __tmMonthRepeatCore.afterCompletion(rule, key);
        const base = __tmBuildLocalNoonDateFromKey(key);
        if (!(base instanceof Date) || Number.isNaN(base.getTime())) return key;
        let next = null;
        if (rule.type === 'daily') {
            next = new Date(base.getTime());
            next.setDate(next.getDate() + rule.every);
        } else if (rule.type === 'workday') {
            next = new Date(base.getTime());
            let remaining = rule.every;
            while (remaining > 0) {
                next.setDate(next.getDate() + 1);
                const weekday = next.getDay();
                if (weekday !== 0 && weekday !== 6) remaining -= 1;
            }
        } else if (rule.type === 'weekly') {
            next = __tmFindTaskRepeatNextWeeklyDate(base, rule);
        } else if (rule.type === 'monthly') {
            if (__tmMonthRepeatCore?.isExplicit(rule)) return __tmMonthRepeatCore.nextDateKey(rule, key);
            next = rule.calendarMode === 'lunar'
                ? __tmFindTaskRepeatNextLunarMonthlyDate(base, rule)
                : rule.monthlyMode === 'weekday'
                ? (() => {
                    // A month may not contain the requested fifth weekday. Skip
                    // that interval and continue to the next scheduled month.
                    for (let step = Math.max(1, Number(rule.every) || 1), guard = 0; guard < 120; guard += 1, step += Math.max(1, Number(rule.every) || 1)) {
                        const candidate = __tmBuildTaskRepeatMonthlyWeekdayDate(base, step);
                        if (candidate) return candidate;
                    }
                    return null;
                })()
                : __tmBuildTaskRepeatMonthlyDate(base, rule.every, rule.anchorDate);
        } else if (rule.type === 'yearly') {
            next = rule.calendarMode === 'lunar'
                ? __tmFindTaskRepeatNextLunarYearlyDate(base, rule)
                : __tmBuildTaskRepeatYearlyDate(base, rule.every, rule.anchorDate);
        }
        const nextKey = __tmFormatDateKeyFromDate(next);
        // A missing calendar occurrence must terminate the sequence. Returning
        // the current key here makes monthly weekday rules loop forever when a
        // target month has no matching ordinal weekday.
        if (!nextKey || nextKey <= key) return '';
        if (rule.until && nextKey > rule.until) return '';
        return nextKey;
    }

    function __tmRepeatCoreNormalizeRule(value, options = {}) {
        return __tmNormalizeTaskRepeatRule(value, options);
    }

    function __tmRepeatCoreNext(ruleInput, cursorInput = {}) {
        const cursor = (cursorInput && typeof cursorInput === 'object') ? cursorInput : {};
        const rule = __tmNormalizeTaskRepeatRule(ruleInput, {
            anchorDate: cursor.anchorDate,
            startDate: cursor.dateKey,
        });
        const dateKey = __tmNormalizeDateOnly(cursor.dateKey || rule.anchorDate);
        if (!dateKey || !rule.enabled || rule.type === 'none' || rule.type === 'fsrs') return null;
        const completionKey = rule.trigger === 'complete' ? __tmGetTaskCompletionDateKey(cursor.completedAt || '') : '';
        if (rule.trigger === 'complete' && !completionKey) return null;
        const nextDateKey = __tmAdvanceTaskRepeatDateKey(completionKey || dateKey, rule);
        if (!nextDateKey || (rule.trigger !== 'complete' && nextDateKey === dateKey)) return null;
        const ordinal = __tmMonthRepeatCore?.isExplicit(rule)
            ? __tmMonthRepeatCore.ordinal(rule, nextDateKey)
            : Math.max(1, Math.trunc(Number(cursor.ordinal) || 1)) + 1;
        if (rule.maxOccurrences > 0 && ordinal > rule.maxOccurrences) return null;
        return { dateKey: nextDateKey, ordinal };
    }

    function __tmSeekTaskRepeatCursor(rule, current, fromDateKey) {
        if (fromDateKey <= current.dateKey) return current;
        const base = __tmBuildLocalNoonDateFromKey(current.dateKey);
        const from = __tmBuildLocalNoonDateFromKey(fromDateKey);
        const baseDay = __tmGetTaskRepeatLocalDayOrdinal(base);
        const fromDay = __tmGetTaskRepeatLocalDayOrdinal(from);
        if (!Number.isFinite(baseDay) || !Number.isFinite(fromDay)) return current;
        let steps = 0;
        let date = new Date(base.getTime());
        if (rule.type === 'daily') {
            steps = Math.ceil((fromDay - baseDay) / rule.every);
            date.setDate(date.getDate() + steps * rule.every);
        } else if (rule.type === 'workday') {
            // Count weekdays strictly between the seed and the requested day.
            // A due-trigger seed may itself be a weekend; check-in seeds have
            // already been moved to Monday by the iterator.
            const daysBefore = fromDay - baseDay - 1;
            let workdaysBefore = Math.floor(daysBefore / 7) * 5;
            for (let day = 1; day <= daysBefore % 7; day += 1) {
                const weekday = (base.getDay() + day) % 7;
                if (weekday !== 0 && weekday !== 6) workdaysBefore += 1;
            }
            steps = Math.floor(workdaysBefore / rule.every) + 1;
            let remaining = steps * rule.every;
            if (date.getDay() === 0 || date.getDay() === 6) {
                date.setDate(date.getDate() + (date.getDay() === 6 ? 2 : 1));
                remaining -= 1;
            }
            date.setDate(date.getDate() + Math.floor(remaining / 5) * 7);
            remaining %= 5;
            while (remaining > 0) {
                date.setDate(date.getDate() + 1);
                if (date.getDay() !== 0 && date.getDay() !== 6) remaining -= 1;
            }
        } else if (rule.type === 'weekly') {
            const before = new Date(from.getTime());
            before.setDate(before.getDate() - 1);
            date = __tmFindTaskRepeatNextWeeklyDate(before, rule);
            if (!date) return current;
            const candidateDay = __tmGetTaskRepeatLocalDayOrdinal(date);
            const anchorWeek = __tmGetTaskRepeatLocalDayOrdinal(__tmGetTaskRepeatMondayStart(__tmBuildLocalNoonDateFromKey(rule.anchorDate)));
            const period = rule.every * 7;
            rule.weekdays.forEach((weekday) => {
                const firstDay = anchorWeek + (weekday + 6) % 7;
                const firstPeriod = Math.max(0, Math.floor((baseDay - firstDay) / period) + 1);
                const lastPeriod = Math.floor((candidateDay - firstDay) / period);
                steps += Math.max(0, lastPeriod - firstPeriod + 1);
            });
        } else {
            return current;
        }
        const dateKey = __tmFormatDateKeyFromDate(date);
        return dateKey ? { dateKey, ordinal: current.ordinal + steps } : current;
    }

    function __tmRepeatCoreIterate(ruleInput, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const rule = __tmNormalizeTaskRepeatRule(ruleInput, {
            anchorDate: opts.anchorDate,
            startDate: opts.anchorDate || opts.fromDateKey,
        });
        if (!rule.enabled || rule.type === 'none' || rule.type === 'fsrs' || rule.trigger === 'complete') return [];
        const anchorDate = __tmNormalizeDateOnly(opts.anchorDate || rule.anchorDate);
        if (!anchorDate) return [];
        if (rule.until && anchorDate > rule.until) return [];
        const fromDateKey = __tmNormalizeDateOnly(opts.fromDateKey || opts.from || anchorDate) || anchorDate;
        const toDateKey = __tmNormalizeDateOnly(opts.toDateKey || opts.to || fromDateKey) || fromDateKey;
        if (toDateKey < anchorDate || toDateKey < fromDateKey) return [];
        if (__tmMonthRepeatCore?.isExplicit(rule)) {
            return __tmMonthRepeatCore.iterate(rule, { fromDateKey, toDateKey, limit: opts.limit });
        }
        const limit = Math.max(1, Math.min(2400, Math.trunc(Number(opts.limit) || 2400)));
        let current = { dateKey: anchorDate, ordinal: 1 };
        if (rule.trigger === 'checkin') {
            const firstDate = __tmBuildLocalNoonDateFromKey(anchorDate);
            if (rule.type === 'weekly' && !rule.weekdays.includes(firstDate.getDay())) {
                current.dateKey = __tmAdvanceTaskRepeatDateKey(anchorDate, rule);
            } else if (rule.type === 'workday') {
                while (firstDate.getDay() === 0 || firstDate.getDay() === 6) firstDate.setDate(firstDate.getDate() + 1);
                current.dateKey = __tmFormatDateKeyFromDate(firstDate);
            }
            if (!current.dateKey) return [];
        }
        current = __tmSeekTaskRepeatCursor(rule, current, fromDateKey);
        const out = [];
        const guardLimit = rule.trigger === 'checkin' ? 200000 : Math.max(2400, Math.min(200000, limit * 16));
        for (let guard = 0; guard < guardLimit && out.length < limit; guard += 1) {
            if (rule.maxOccurrences > 0 && current.ordinal > rule.maxOccurrences) break;
            if (rule.until && current.dateKey > rule.until) break;
            if (current.dateKey >= fromDateKey && current.dateKey <= toDateKey) out.push({ ...current });
            if (current.dateKey >= toDateKey) break;
            const next = __tmRepeatCoreNext(rule, current);
            if (!next || next.dateKey <= current.dateKey) break;
            current = next;
        }
        return out;
    }

    function __tmRepeatCoreOrdinal(ruleInput, dateInput) {
        const rule = __tmNormalizeTaskRepeatRule(ruleInput);
        const target = __tmNormalizeDateOnly(dateInput);
        if (!rule.enabled || rule.trigger === 'complete' || rule.type === 'none' || rule.type === 'fsrs' || !target || target < rule.anchorDate) return 0;
        if (rule.until && target > rule.until) return 0;
        if (__tmMonthRepeatCore?.isExplicit(rule)) {
            const number = __tmMonthRepeatCore.ordinal(rule, target);
            return rule.maxOccurrences > 0 && number > rule.maxOccurrences ? 0 : number;
        }
        if (rule.trigger === 'checkin' && rule.type !== 'daily') {
            return __tmRepeatCoreIterate(rule, { fromDateKey: target, toDateKey: target, limit: 1 })[0]?.ordinal || 0;
        }
        if (rule.type === 'daily') {
            const delta = __tmGetTaskRepeatLocalDayOrdinal(target) - __tmGetTaskRepeatLocalDayOrdinal(rule.anchorDate);
            const number = delta / rule.every + 1;
            return Number.isInteger(number) && (rule.maxOccurrences <= 0 || number <= rule.maxOccurrences) ? number : 0;
        }
        let current = rule.anchorDate;
        let number = 1;
        while (current && current < target && (rule.maxOccurrences <= 0 || number < rule.maxOccurrences)) {
            const next = __tmAdvanceTaskRepeatDateKey(current, rule);
            if (!next || next <= current) return 0;
            current = next;
            number += 1;
        }
        return current === target ? number : 0;
    }

    function __tmRepeatCoreIsWorkday(dateLike) {
        const date = dateLike instanceof Date ? dateLike : __tmBuildLocalNoonDateFromKey(dateLike);
        if (!(date instanceof Date) || Number.isNaN(date.getTime())) return false;
        const weekday = date.getDay();
        return weekday !== 0 && weekday !== 6;
    }

    function __tmRepeatCoreLunarInfo(dateLike) {
        const info = __tmGetLunarDateInfo(dateLike);
        return info ? { ...info } : null;
    }

    // Public, versioned facade. Calendar code must depend on this facade rather
    // than the private recurrence helpers above.
    try {
        const host = typeof globalThis !== 'undefined' ? globalThis : null;
        if (host) {
            host.tmRepeatCore = Object.freeze({
                version: 1,
                monthDates: __tmMonthRepeatCore,
                normalizeRule: __tmRepeatCoreNormalizeRule,
                next: __tmRepeatCoreNext,
                nextDateKey: __tmAdvanceTaskRepeatDateKey,
                nextWeekly: __tmFindTaskRepeatNextWeeklyDate,
                monthlyDate: __tmBuildTaskRepeatMonthlyDate,
                monthlyWeekday: __tmBuildTaskRepeatMonthlyWeekdayDate,
                yearlyDate: __tmBuildTaskRepeatYearlyDate,
                iterate: __tmRepeatCoreIterate,
                ordinal: __tmRepeatCoreOrdinal,
                isWorkday: __tmRepeatCoreIsWorkday,
                lunarInfo: __tmRepeatCoreLunarInfo,
            });
        }
    } catch (e) {}

    function __tmBuildTaskRepeatAdvancePatch(taskLike, ruleInput, options = {}) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const rule = __tmNormalizeTaskRepeatRule(ruleInput, {
            startDate: task?.startDate,
            completionTime: task?.completionTime,
        });
        if (!rule.enabled || rule.type === 'none' || rule.type === 'fsrs' || rule.trigger === 'checkin') return null;
        const currentState = __tmNormalizeTaskRepeatState(task?.repeatState);
        if (rule.maxOccurrences > 0 && currentState.occurrenceCount >= rule.maxOccurrences) return null;
        const prevStart = __tmNormalizeDateOnly(task?.startDate || '');
        const prevDue = __tmNormalizeDateOnly(task?.completionTime || '');
        const plannedAnchor = currentState.planOverride
            ? (currentState.planOverride.completionTime || currentState.planOverride.startDate)
            : '';
        const planStart = plannedAnchor ? currentState.planOverride.startDate : prevStart;
        const planDue = plannedAnchor ? currentState.planOverride.completionTime : prevDue;
        const fallbackBase = prevDue || prevStart || rule.anchorDate || __tmNormalizeDateOnly(new Date());
        let nextStart = '';
        let nextDue = '';
        {
            const previousAnchor = prevDue || prevStart || fallbackBase;
            const completionKey = rule.trigger === 'complete'
                ? __tmGetTaskCompletionDateKey(options.completedAt || task.taskCompleteAt || task.task_complete_at || '')
                : '';
            if (rule.trigger === 'complete' && !completionKey) return null;
            const nextAnchor = __tmAdvanceTaskRepeatDateKey(completionKey || plannedAnchor || previousAnchor, rule);
            if (nextAnchor) {
                const deltaDays = __tmGetTaskRepeatLocalDayOrdinal(nextAnchor) - __tmGetTaskRepeatLocalDayOrdinal(plannedAnchor || previousAnchor);
                if (Number.isFinite(deltaDays)) {
                    nextStart = planStart ? __tmShiftTaskRepeatDateKey(planStart, deltaDays) : '';
                    nextDue = planDue ? __tmShiftTaskRepeatDateKey(planDue, deltaDays) : '';
                    if (!prevStart && !prevDue) nextDue = nextAnchor;
                }
            }
        }
        if (rule.trigger !== 'complete' && !nextDue && !prevStart && !prevDue && fallbackBase) {
            nextDue = __tmAdvanceTaskRepeatDateKey(fallbackBase, rule);
        }
        if (!nextStart && !nextDue) return null;
        if (planStart && !nextStart) return null;
        if (planDue && !nextDue) return null;
        const nowIso = String(options.advancedAt || new Date().toISOString()).trim();
        const repeatState = __tmNormalizeTaskRepeatState({
            ...currentState,
            planOverride: null,
            occurrenceCount: currentState.occurrenceCount + 1,
            lastCompletedAt: String(options.completedAt || task.taskCompleteAt || task.task_complete_at || '').trim() || String(task?.repeatState?.lastCompletedAt || '').trim(),
            lastAdvancedAt: nowIso,
            lastInstanceStart: nextStart,
            lastInstanceDue: nextDue,
        });
        return {
            startDate: nextStart,
            completionTime: nextDue,
            repeatState,
        };
    }

    function __tmGetTaskRepeatUnitLabel(type, every) {
        const repeatType = __tmNormalizeTaskRepeatType(type);
        const n = __tmNormalizeTaskRepeatEvery(every, repeatType);
        if (repeatType === 'daily') return n > 1 ? __tmT("task.everyDays", { n: n }) : __tmT("calendar.daily");
        if (repeatType === 'workday') return n > 1 ? __tmT("task.everyWorkdays", { n: n }) : __tmT("task.everyWorkday");
        if (repeatType === 'weekly') return n > 1 ? __tmT("task.everyWeeks", { n: n }) : __tmT("calendar.weekly");
        if (repeatType === 'monthly') return n > 1 ? __tmT("task.everyMonths", { n: n }) : __tmT("calendar.monthly2");
        if (repeatType === 'yearly') return n > 1 ? __tmT("task.everyYears", { n: n }) : __tmT("calendar.yearly");
        if (repeatType === 'fsrs') return __tmT("task.fsrsSpacedRepetition");
        return __tmT("calendar.noRepeat");
    }

    function __tmGetTaskRepeatCalendarUnitLabel(type, every, calendarMode) {
        const repeatType = __tmNormalizeTaskRepeatType(type);
        const mode = __tmNormalizeTaskRepeatCalendarMode(calendarMode, repeatType);
        const n = __tmNormalizeTaskRepeatEvery(every, repeatType);
        if (mode !== 'lunar') return __tmGetTaskRepeatUnitLabel(repeatType, n);
        if (repeatType === 'monthly') return n > 1 ? __tmT("task.everyLunarMonths", { n: n }) : __tmT("calendar.lunarMonthly");
        if (repeatType === 'yearly') return n > 1 ? __tmT("task.everyLunarYears", { n: n }) : __tmT("calendar.lunarYearly");
        return __tmGetTaskRepeatUnitLabel(repeatType, n);
    }

    function __tmGetTaskRepeatSummary(ruleInput, options = {}) {
        const rule = __tmNormalizeTaskRepeatRule(ruleInput, options);
        if (!rule.enabled || rule.type === 'none') return '';
        if (rule.type === 'fsrs') return __tmT("task.fsrsSpacedRepetition");
        const triggerText = options.omitTrigger === true ? '' : rule.trigger === 'complete' ? __tmT("task.afterCompletion") : (rule.trigger === 'checkin' ? __tmT("task.checkIn2") : __tmT("task.whenDue"));
        const unitText = __tmGetTaskRepeatCalendarUnitLabel(rule.type, rule.every, rule.calendarMode);
        const untilText = rule.until ? __tmT("task.until2", { until: rule.until }) : '';
        const countText = rule.maxOccurrences > 0 ? __tmT("task.timesTotal", { maxOccurrences: rule.maxOccurrences }) : '';
        const weekdayText = rule.type === 'weekly' && rule.weekdays.length > 0
            ? `（${[1, 2, 3, 4, 5, 6, 0].filter((weekday) => rule.weekdays.includes(weekday)).map((weekday) => [__tmT("calendar.sunday"), __tmT("calendar.monday"), __tmT("calendar.tuesday"), __tmT("calendar.wednesday"), __tmT("calendar.thursday"), __tmT("calendar.friday"), __tmT("calendar.saturday")][weekday]).join('、')}）`
            : '';
        const monthDayText = __tmMonthRepeatCore?.isExplicit(rule)
            ? `（${rule.monthlyMode === 'weekday' ? __tmMonthRepeatCore.weekdayLabel(rule.monthWeek, rule.anchorDate) : __tmMonthRepeatCore.label(rule.monthDays)}）` : '';
        return `${triggerText}${unitText}${weekdayText}${monthDayText}${untilText}${countText}`;
    }

    function __tmGetTaskRepeatWeekdayLabel(dateLike) {
        const dt = (dateLike instanceof Date) ? dateLike : __tmBuildLocalNoonDateFromKey(dateLike);
        if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return __tmT("date.unknownWeekday");
        return [__tmT("calendar.sunday"), __tmT("calendar.monday"), __tmT("calendar.tuesday"), __tmT("calendar.wednesday"), __tmT("calendar.thursday"), __tmT("calendar.friday"), __tmT("calendar.saturday")][dt.getDay()] || __tmT("date.unknownWeekday");
    }

    function __tmGetTaskRepeatMonthlyModeCaption(mode, anchorDateLike) {
        const anchorDate = __tmBuildLocalNoonDateFromKey(anchorDateLike);
        if (!(anchorDate instanceof Date) || Number.isNaN(anchorDate.getTime())) {
            return mode === 'weekday' ? __tmT("calendar.byWeekday") : __tmT("calendar.byDate");
        }
        if (String(mode || '').trim() === 'weekday') {
            return __tmT("task.byWeekdayThe", { value1: __tmGetTaskRepeatMonthWeekOrdinal(anchorDate), value2: __tmGetTaskRepeatWeekdayLabel(anchorDate) });
        }
        return __tmT("task.byDate", { value1: anchorDate.getDate() });
    }

    function __tmFormatTaskRepeatLunarDay(day) {
        const n = Math.max(1, Math.min(30, Number(day) || 1));
        const digits = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
        if (n <= 10) return ['初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十'][n - 1];
        if (n < 20) return `十${digits[n - 10]}`;
        if (n === 20) return '二十';
        if (n < 30) return `廿${digits[n - 20]}`;
        return '三十';
    }

    function __tmGetTaskRepeatLunarCaption(type, anchorDateLike) {
        const repeatType = __tmNormalizeTaskRepeatType(type);
        const info = __tmGetLunarDateInfo(anchorDateLike);
        if (!info) return repeatType === 'yearly' ? __tmT("calendar.lunarYearly") : __tmT("calendar.lunarMonthly");
        const monthText = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'][info.month - 1] || __tmT("date.monthSuffix", { month: info.month });
        const dayText = __tmFormatTaskRepeatLunarDay(info.day);
        const leap = info.isLeap ? '闰' : '';
        return repeatType === 'yearly'
            ? __tmT("calendar.lunarYearly2", { leap: leap, monthText: monthText, dayText: dayText })
            : __tmT("calendar.lunarMonthly2", { dayText: dayText });
    }

    function __tmIsRecurringInstanceTask(task) {
        return !!(task && typeof task === 'object' && task.isRecurringInstance === true);
    }

    function __tmResolveRecurringInstanceSourceTaskId(rawId, taskLike = null) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        const fromTask = String(task?.sourceTaskId || task?.recurringSourceTaskId || '').trim();
        if (fromTask) return fromTask;
        const value = String(rawId || '').trim();
        if (!value) return '';
        const match = value.match(/^repeatinst:([^:]+):/);
        return match ? String(match[1] || '').trim() : '';
    }

    function __tmBuildRecurringInstanceTask(sourceTask, historyItem, orderIndex = 0) {
        const source = (sourceTask && typeof sourceTask === 'object') ? sourceTask : null;
        const history = __tmNormalizeTaskRepeatHistory([historyItem])[0] || null;
        if (!source || !history) return null;
        if (history.id && source.repeatState?.lastCompletionId === history.id
            && source.done === true && source.repeatState?.pendingNativeDoneReset !== true) return null;
        const completedAt = String(history.completedAt || '').trim();
        const completedStamp = history.id ? encodeURIComponent(history.id)
            : (completedAt ? completedAt.replace(/[^0-9]/g, '').slice(0, 14) : `${Date.now()}_${orderIndex}`);
        const taskId = String(source.id || '').trim();
        if (!taskId) return null;
        const occurrenceNumber = __tmResolveTaskRepeatHistoryOccurrenceNumber(source, history, orderIndex);
        const totalOccurrences = __tmNormalizeTaskRepeatMaxOccurrences(
            history.totalOccurrences || __tmNormalizeTaskRepeatRule(
                source?.repeatRule || source?.repeat_rule || '',
                { startDate: source?.startDate, completionTime: source?.completionTime }
            ).maxOccurrences
        );
        const virtualId = `repeatinst:${taskId}:${completedStamp || orderIndex}`;
        const doneStatusId = String(
            typeof __tmResolveCheckboxLinkedStatusId === 'function'
                ? (__tmResolveCheckboxLinkedStatusId(true, SettingsStore?.data?.customStatusOptions || []) || 'done')
                : 'done'
        ).trim() || 'done';
        const next = {
            ...source,
            id: virtualId,
            attrHostId: '',
            attr_host_id: '',
            sourceTaskId: taskId,
            recurringSourceTaskId: taskId,
            recurringCompletedAt: completedAt,
            recurringCompletionId: history.id || completedAt,
            recurringOccurrenceNumber: occurrenceNumber,
            recurringTotalOccurrences: totalOccurrences,
            recurringSourceStart: __tmNormalizeDateOnly(history.sourceStart || ''),
            recurringSourceDue: __tmNormalizeDateOnly(history.sourceDue || ''),
            isRecurringInstance: true,
            isRecurringInstanceReadOnly: true,
            done: true,
            content: String(history.content || source.content || '').trim() || String(source.content || '').trim() || __tmT("kernel.noContent"),
            raw_content: String(history.content || source.content || '').trim() || String(source.content || '').trim() || __tmT("kernel.noContent"),
            markdown: `- [x] ${String(history.content || source.content || '').trim() || __tmT("kernel.noContent")}`,
            root_id: String(history.docId || source.root_id || source.docId || '').trim(),
            docId: String(history.docId || source.root_id || source.docId || '').trim(),
            docName: String(history.docName || source.docName || '').trim() || __tmT("kernel.untitledDocument"),
            h2: String(history.h2 || source.h2 || '').trim(),
            h2Id: String(history.h2Id || source.h2Id || '').trim(),
            h2Path: String(history.h2Path || source.h2Path || '').trim(),
            priority: String(history.priority || source.priority || '').trim(),
            custom_priority: String(history.priority || source.priority || '').trim(),
            customStatus: doneStatusId,
            custom_status: doneStatusId,
            taskMarker: 'X',
            task_marker: 'X',
            duration: String(history.duration || source.duration || '').trim(),
            custom_duration: String(history.duration || source.duration || '').trim(),
            tomatoMinutes: String(history.tomatoMinutes || '').trim(),
            tomato_minutes: String(history.tomatoMinutes || '').trim(),
            tomatoHours: String(history.tomatoHours || '').trim(),
            tomato_hours: String(history.tomatoHours || '').trim(),
            tomatoCount: String(history.tomatoCount || '').trim(),
            tomato_count: String(history.tomatoCount || '').trim(),
            tomatoOccurrenceMinutes: String(history.tomatoOccurrenceMinutes || '').trim(),
            tomato_occurrence_minutes: String(history.tomatoOccurrenceMinutes || '').trim(),
            tomatoOccurrenceHours: String(history.tomatoOccurrenceHours || '').trim(),
            tomato_occurrence_hours: String(history.tomatoOccurrenceHours || '').trim(),
            tomatoOccurrenceCount: String(history.tomatoOccurrenceCount || '').trim(),
            tomato_occurrence_count: String(history.tomatoOccurrenceCount || '').trim(),
            remark: String(history.remark || source.remark || '').trim(),
            custom_remark: String(history.remark || source.remark || '').trim(),
            startDate: __tmNormalizeDateOnly(history.sourceStart || ''),
            start_date: __tmNormalizeDateOnly(history.sourceStart || ''),
            completionTime: completedAt || __tmNormalizeDateOnly(history.sourceDue || ''),
            completion_time: completedAt || __tmNormalizeDateOnly(history.sourceDue || ''),
            taskCompleteAt: completedAt,
            task_complete_at: completedAt,
            ['custom-task-complete-at']: completedAt,
            ...(() => {
                const key = typeof __tmGetTaskMetaAttrKey === 'function' ? __tmGetTaskMetaAttrKey('taskCompleteAt') : '';
                return key && key !== 'custom-task-complete-at' ? { [key]: completedAt } : {};
            })(),
            parentTaskId: '',
            parent_id: '',
            children: [],
            level: 0,
            created: completedAt || String(source.created || '').trim(),
            updated: completedAt || String(source.updated || '').trim(),
            docSeq: Number.isFinite(history.docSeq) ? (history.docSeq + ((orderIndex + 1) / 1000)) : (Number(source.docSeq) || Number.POSITIVE_INFINITY),
            repeatHistory: [],
            repeatRule: { enabled: false, type: 'none' },
            repeatState: __tmNormalizeTaskRepeatState(null),
        };
        try { normalizeTaskFields(next, next.docName || source.docName || __tmT("kernel.untitledDocument")); } catch (e) {}
        return next;
    }

    function __tmRenderRecurringInstanceBadge(task, options = {}) {
        if (!__tmIsRecurringInstanceTask(task)) return '';
        const cls = String(options?.className || '').trim();
        const classes = ['tm-recurring-instance-badge'];
        if (cls) classes.push(cls);
        const occurrenceNumber = Math.max(0, parseInt(task?.recurringOccurrenceNumber, 10) || 0);
        const totalOccurrences = __tmNormalizeTaskRepeatMaxOccurrences(task?.recurringTotalOccurrences);
        let progressText = '';
        if (totalOccurrences > 0 && occurrenceNumber > 0) {
            progressText = __tmT("task.repeatOccurrenceSuffix", { occurrenceNumber, value2: `/${totalOccurrences}` });
        } else {
            // The virtual row's completionTime is the actual completion, not the scheduled date.
            const due = __tmNormalizeDateOnly(task.recurringSourceDue);
            const start = __tmNormalizeDateOnly(task.recurringSourceStart);
            if (due) progressText = ' · ' + __tmT("task.due", { value1: __tmFormatTaskTimeCompact(due) });
            else if (start) progressText = ' · ' + __tmT("task.start", { value1: __tmFormatTaskTimeCompact(start) });
        }
        return `<span class="${classes.join(' ')}">${__tmT("task.recurring", { progressText })}</span>`;
    }

    function __tmRenderRecurringTaskInlineIcon(task, options = {}) {
        if (!task || typeof task !== 'object' || __tmIsRecurringInstanceTask(task)) return '';
        const rule = __tmGetTaskRepeatRule(task, {
            startDate: task?.startDate,
            completionTime: task?.completionTime,
        });
        if (!rule.enabled || rule.type === 'none') return '';
        const cls = String(options?.className || '').trim();
        const classes = ['tm-recurring-task-icon'];
        if (cls) classes.push(cls);
        const summary = __tmGetTaskRepeatSummary(rule, {
            startDate: task?.startDate,
            completionTime: task?.completionTime,
        });
        const checkinHint = rule.trigger === 'checkin' ? ` · ${__tmGetTaskCheckinTodayHint(task)}` : '';
        const tooltip = summary ? __tmT("task.recurringTask", { summary: summary, checkinHint: checkinHint }) : __tmT("task.recurringTask2", { checkinHint: checkinHint });
        return `<span class="${classes.join(' ')}"${__tmBuildTooltipAttrs(tooltip, { side: String(options?.tooltipSide || 'bottom').trim() || 'bottom', ariaLabel: false })}>${__tmRenderLucideIcon('repeat')}</span>`;
    }

    function __tmRenderPinnedTaskInlineIcon(task, options = {}) {
        if (!__tmIsTaskPinned(task)) return '';
        const cls = String(options?.className || '').trim();
        const classes = ['tm-pinned-task-icon'];
        if (cls) classes.push(cls);
        return `<span class="${classes.join(' ')}" data-tm-inline-field="pinned"${__tmBuildTooltipAttrs(__tmT("task.pinnedTask"), { side: String(options?.tooltipSide || 'bottom').trim() || 'bottom', ariaLabel: false })}>${__tmRenderLucideIcon('pin')}</span>`;
    }

    function __tmIsGlobalCollectDocTask(task) {
        if (!task || typeof task !== 'object') return false;
        const collectDocId = String(SettingsStore?.data?.newTaskDocId || '').trim();
        if (!collectDocId || collectDocId === '__dailyNote__') return false;
        const taskDocId = String(task.docId || task.root_id || task.doc_id || '').trim();
        if (!taskDocId || taskDocId !== collectDocId) return false;
        if (Array.isArray(task.children) && task.children.length > 0) return true;
        const parentTaskId = String(task.parentTaskId || task.parent_task_id || '').trim();
        if (parentTaskId) return false;
        return Math.max(0, Number(task.level) || 0) === 0;
    }

    function __tmRenderGlobalCollectDocTaskInlineIcon(task, options = {}) {
        if (!__tmIsGlobalCollectDocTask(task)) return '';
        const cls = String(options?.className || '').trim();
        const classes = ['tm-global-collect-task-icon'];
        if (cls) classes.push(cls);
        return `<span class="${classes.join(' ')}" data-tm-inline-field="global-collect"${__tmBuildTooltipAttrs(__tmT("task.globalInboxDocumentTasks"), { side: String(options?.tooltipSide || 'bottom').trim() || 'bottom', ariaLabel: false })}>${__tmPhosphorBoldSvg('tray-arrow-down', { size: Number(options?.size) || 14, className: 'tm-inline-icon__svg' })}</span>`;
    }

    function __tmPurgeRecurringInstanceTasks(sourceTaskId, completedAtList = []) {
        const sid = String(sourceTaskId || '').trim();
        if (!sid) return 0;
        const completedSet = new Set((Array.isArray(completedAtList) ? completedAtList : [completedAtList])
            .map((item) => String(item || '').trim())
            .filter(Boolean));
        const shouldRemove = (task) => {
            if (!__tmIsRecurringInstanceTask(task)) return false;
            const sourceId = String(task?.sourceTaskId || task?.recurringSourceTaskId || '').trim();
            if (sourceId !== sid) return false;
            if (!completedSet.size) return true;
            return completedSet.has(String(task?.recurringCompletionId || task?.recurringCompletedAt || '').trim());
        };
        let removed = 0;
        const storeRemovedIds = new Set();
        try {
            Object.keys(state.flatTasks || {}).forEach((taskId) => {
                const task = state.flatTasks?.[taskId];
                if (!shouldRemove(task)) return;
                if (globalThis.__tmTaskStore?.removeLocal?.(taskId, { source: 'purge-recurring-instance' })) {
                    storeRemovedIds.add(taskId);
                    removed += 1;
                }
            });
            Object.keys(state.pendingInsertedTasks || {}).forEach((taskId) => {
                if (storeRemovedIds.has(taskId)) return;
                const task = state.pendingInsertedTasks?.[taskId];
                if (!shouldRemove(task)) return;
                if (globalThis.__tmTaskStore?.removeLocal?.(taskId, { source: 'purge-recurring-instance' })) {
                    storeRemovedIds.add(taskId);
                    removed += 1;
                }
            });
        } catch (e) {}
        try {
            Object.keys(state.flatTasks || {}).forEach((taskId) => {
                if (storeRemovedIds.has(taskId)) return;
                const task = state.flatTasks?.[taskId];
                if (!shouldRemove(task)) return;
                if (globalThis.__tmTaskStore?.removeLocal?.(taskId, { source: 'purge-recurring-instance-fallback' })) {
                    removed += 1;
                }
            });
        } catch (e) {}
        try {
            Object.keys(state.pendingInsertedTasks || {}).forEach((taskId) => {
                if (storeRemovedIds.has(taskId)) return;
                const task = state.pendingInsertedTasks?.[taskId];
                if (!shouldRemove(task)) return;
                globalThis.__tmTaskStore?.removePending?.(taskId, { source: 'purge-recurring-instance-fallback' });
            });
        } catch (e) {}
        const filterTree = (list) => (Array.isArray(list) ? list : []).reduce((acc, item) => {
            if (!item || shouldRemove(item)) return acc;
            const next = { ...item };
            if (Array.isArray(next.children) && next.children.length > 0) {
                next.children = filterTree(next.children);
            }
            acc.push(next);
            return acc;
        }, []);
        try {
            state.taskTree = (Array.isArray(state.taskTree) ? state.taskTree : []).map((doc) => ({
                ...doc,
                tasks: filterTree(doc.tasks),
            }));
        } catch (e) {}
        try {
            state.otherBlocks = filterTree(state.otherBlocks);
        } catch (e) {}
        try {
            state.filteredTasks = (Array.isArray(state.filteredTasks) ? state.filteredTasks : []).filter((task) => !shouldRemove(task));
        } catch (e) {}
        return removed;
    }

    function __tmSyncRecurringInstanceTasks(sourceTaskInput) {
        const sourceTask = (sourceTaskInput && typeof sourceTaskInput === 'object') ? sourceTaskInput : null;
        const sourceTaskId = String(sourceTask?.id || '').trim();
        if (!sourceTaskId) return 0;
        __tmPurgeRecurringInstanceTasks(sourceTaskId);
        const history = __tmNormalizeTaskRepeatHistory(sourceTask.repeatHistory || sourceTask.repeat_history || '', { readOnly: true });
        let inserted = 0;
        history.forEach((historyItem, historyIndex) => {
            const virtualTask = __tmBuildRecurringInstanceTask(sourceTask, historyItem, historyIndex);
            if (!virtualTask?.id) return;
            const docId = String(virtualTask.root_id || virtualTask.docId || '').trim();
            const loadedDoc = (Array.isArray(state.taskTree) ? state.taskTree : [])
                .find((doc) => String(doc?.id || '').trim() === docId);
            if (!loadedDoc) return;
            if (!Array.isArray(loadedDoc.tasks)) loadedDoc.tasks = [];
            loadedDoc.tasks.push(virtualTask);
            let stored = false;
            try {
                const taskStore = globalThis.__tmTaskStore;
                if (typeof taskStore?.upsertLocal === 'function') {
                    taskStore.upsertLocal(virtualTask, { status: 'sync-recurring-instance' });
                    stored = true;
                }
            } catch (e) {}
            if (!stored) {
                if (!state.flatTasks || typeof state.flatTasks !== 'object') state.flatTasks = {};
                state.flatTasks[virtualTask.id] = virtualTask;
            }
            inserted += 1;
        });
        try { __tmInvalidateFilteredTaskDerivedStateCache(); } catch (e) {}
        return inserted;
    }

    function __tmCollectTaskRepeatPreviewDates(taskLike, options = {}) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const opts = (options && typeof options === 'object') ? options : {};
        const rule = __tmGetTaskRepeatRule(task, {
            startDate: task?.startDate,
            completionTime: task?.completionTime,
        });
        if (!rule.enabled || rule.type === 'none') return [];
        if (rule.type === 'fsrs' || rule.trigger === 'complete') return [];
        const limit = Math.max(1, Math.min(4096, Number(opts.limit) || 5));
        const untilDate = __tmNormalizeDateOnly(opts.until || '');
        // Keep the original recurrence anchor, but skip historical instances
        // for a "next" preview. This matters for dates such as birthdays
        // whose anchor is earlier in the current year.
        const getOrdinal = typeof __tmGetTaskRepeatLocalDayOrdinal === 'function'
            ? __tmGetTaskRepeatLocalDayOrdinal
            : () => Number.NaN;
        const requestedFromDate = __tmNormalizeDateOnly(opts.fromDateKey || opts.fromDate || '');
        const fromDate = typeof __tmGetTaskRepeatLocalDayOrdinal === 'function'
            ? (requestedFromDate || __tmNormalizeDateOnly(new Date()))
            : '';
        if (rule.trigger === 'checkin') {
            return __tmRepeatCoreIterate(rule, {
                fromDateKey: fromDate || rule.anchorDate,
                toDateKey: untilDate || rule.until || '9999-12-31',
                limit,
            }).map((occurrence) => occurrence.dateKey);
        }
        const out = [];
        let cursorTask = {
            ...task,
            startDate: __tmNormalizeDateOnly(task?.startDate || ''),
            completionTime: __tmNormalizeDateOnly(task?.completionTime || ''),
            repeatState: __tmNormalizeTaskRepeatState(task?.repeatState),
        };
        const initialDate = __tmNormalizeDateOnly(cursorTask.completionTime || cursorTask.startDate || rule.anchorDate || '');
        const initialOrdinal = initialDate ? getOrdinal(initialDate) : Number.NaN;
        const fromOrdinal = fromDate ? getOrdinal(fromDate) : Number.NaN;
        const untilOrdinal = untilDate ? getOrdinal(untilDate) : Number.NaN;
        const catchUpGuardLimit = Number.isFinite(initialOrdinal) && Number.isFinite(fromOrdinal) && fromOrdinal > initialOrdinal
            ? Math.min(100000, Math.max(64, fromOrdinal - initialOrdinal + limit + 8))
            : Math.max(64, limit + 8);
        let guard = 0;
        while (out.length < limit && guard < catchUpGuardLimit) {
            guard += 1;
            const patch = __tmBuildTaskRepeatAdvancePatch(cursorTask, rule, {
                advancedAt: String(opts.advancedAt || new Date().toISOString()).trim() || new Date().toISOString(),
                completedAt: String(cursorTask?.repeatState?.lastCompletedAt || '').trim(),
            });
            if (!patch) break;
            const nextDate = __tmNormalizeDateOnly(patch.completionTime || patch.startDate || '');
            if (!nextDate) break;
            if (untilDate && nextDate > untilDate) break;
            cursorTask = {
                ...cursorTask,
                startDate: __tmNormalizeDateOnly(patch.startDate || ''),
                completionTime: __tmNormalizeDateOnly(patch.completionTime || ''),
                repeatState: __tmNormalizeTaskRepeatState(patch.repeatState),
            };
            const nextOrdinal = getOrdinal(nextDate);
            if (!fromDate || !Number.isFinite(fromOrdinal) || !Number.isFinite(nextOrdinal) || nextOrdinal >= fromOrdinal) {
                out.push(nextDate);
            }
            if (untilDate && nextDate === untilDate) break;
            if (untilDate && Number.isFinite(nextOrdinal) && Number.isFinite(untilOrdinal) && nextOrdinal >= untilOrdinal) break;
        }
        return out;
    }

    function __tmGetPriorityJiraInfo(value) {
        const p = String(value || '').trim().toLowerCase();
        if (p === 'a') return { key: 'high', label: __tmT("common.high"), iconType: 'high' };
        if (p === 'b') return { key: 'medium', label: __tmT("common.medium"), iconType: 'medium' };
        if (p === 'c') return { key: 'low', label: __tmT("common.low"), iconType: 'low' };
        if (p === 'high') return { key: 'high', label: __tmT("common.high"), iconType: 'high' };
        if (p === 'medium') return { key: 'medium', label: __tmT("common.medium"), iconType: 'medium' };
        if (p === 'low') return { key: 'low', label: __tmT("common.low"), iconType: 'low' };
        return { key: 'none', label: __tmT("common.none"), iconType: 'none' };
    }

    function __tmNormalizePriorityIconStyle(value) {
        return String(value || '').trim().toLowerCase() === 'flag' ? 'flag' : 'jira';
    }

    function __tmRenderPriorityJiraIcon(iconType) {
        const t = String(iconType || '').trim();
        const iconStyle = __tmNormalizePriorityIconStyle(SettingsStore.data?.priorityIconStyle);
        if (iconStyle === 'flag') {
            return __tmPhosphorBoldSvg('flag', { size: 16, className: 'tm-priority-jira__icon-svg' });
        }
        if (t === 'high') {
            return `<svg viewBox="0 0 18 18" aria-hidden="true"><polyline points="2.5,10.1 9,6.1 15.5,10.1" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        }
        if (t === 'medium') {
            return `<svg viewBox="0 0 18 18" aria-hidden="true"><line x1="2.5" y1="6.5" x2="15.5" y2="6.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><line x1="2.5" y1="11.5" x2="15.5" y2="11.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`;
        }
        if (t === 'low') {
            return `<svg viewBox="0 0 18 18" aria-hidden="true"><polyline points="2.5,7.1 9,11.1 15.5,7.1" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        }
        return `<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="5.2" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>`;
    }

    function __tmRenderPriorityJira(value, withLabel = true) {
        const info = __tmGetPriorityJiraInfo(value);
        const label = withLabel ? `<span class="tm-priority-jira__label">${esc(info.label)}</span>` : '';
        return `<span class="tm-priority-jira tm-priority-jira--${info.key}"><span class="tm-priority-jira__icon">${__tmRenderPriorityJiraIcon(info.iconType)}</span>${label}</span>`;
    }

    function __tmGetPriorityAccentColor(value) {
        const key = String(__tmGetPriorityJiraInfo(value)?.key || 'none').trim();
        if (key === 'high') return '#de350b';
        if (key === 'medium') return '#ff991f';
        if (key === 'low') return '#1d7afc';
        return '';
    }

    function __tmResolveTaskPriorityValue(taskOrPriority) {
        if (taskOrPriority && typeof taskOrPriority === 'object') {
            const candidates = [
                taskOrPriority.priority,
                taskOrPriority.custom_priority,
                taskOrPriority.customPriority,
            ];
            for (const candidate of candidates) {
                const s = String(candidate ?? '').trim();
                if (s) return s;
            }
            return '';
        }
        return String(taskOrPriority ?? '').trim();
    }

    function __tmBuildTaskCheckboxStyle(taskOrPriority) {
        const accent = __tmGetPriorityAccentColor(__tmResolveTaskPriorityValue(taskOrPriority));
        const neutral = '#a9afb8';
        const color = accent || neutral;
        return ` style="--tm-checklist-checkbox-color:${color};border-color:${color};"`;
    }

    function __tmRenderTaskCheckbox(taskId, task, options = {}) {
        const tid = String(taskId || task?.id || '').trim();
        if (!tid) return '';
        const readOnly = __tmIsCollectedOtherBlockTask(task);
        const checkinTask = typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task);
        const todayKey = checkinTask ? __tmNormalizeDateOnly(new Date()) : '';
        const jsTid = tid.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const extraClass = String(options?.extraClass || '').trim();
        let checked = !!options?.checked;
        let canceled = false;
        try {
            const liveTask = globalThis.__tmTaskStore?.getProjected?.(tid)
                || globalThis.__tmTaskBoundary?.getTask?.(tid)
                || task;
            canceled = typeof __tmIsTaskCanceled === 'function' && __tmIsTaskCanceled(liveTask);
            // A calendar card can represent a different round from the live task.
            if (canceled) checked = true;
            else if (!options?.useEventState) {
                checked = checkinTask
                    ? __tmIsTaskCheckinChecked(liveTask, todayKey)
                    : (typeof __tmIsTaskClosedForDisplay === 'function'
                        ? __tmIsTaskClosedForDisplay(liveTask)
                        : !!liveTask?.done);
            }
        } catch (e) {}
        const checkedAttr = checked ? ' checked' : '';
        const disabledAttr = options?.disabled ? ' disabled' : '';
        const taskIdAttr = ` data-task-id="${esc(tid)}"`;
        const title = String(options?.title || (checkinTask
            ? __tmGetTaskCheckinTodayHint(task)
            : (readOnly ? __tmT("task.theCompletionStateOnlyAppliesInsideThePluginAnd") : ''))).trim();
        const titleAttr = (title ? ` title="${esc(title)}"` : '')
            + (checkinTask && !options?.title ? ' data-tm-checkin-hint="1"' : '');
        const stopAttr = (type) => options.bindManagerActions
            ? ` data-tm-${type}-action="stop"`
            : ` on${type}="event.stopPropagation()"`;
        const mouseDownAttr = options?.stopMouseDown ? stopAttr('mousedown') : '';
        const pointerDownAttr = options?.stopPointerDown ? stopAttr('pointerdown') : '';
        const clickAttr = options?.stopClick ? stopAttr('click') : '';
        const changeAttr = String(options?.onchange || '').trim()
            ? ` onchange="${String(options.onchange).trim()}"`
            : options.bindManagerActions
                ? ' data-tm-change-action="complete-task"'
                : ` onchange="tmSetDone('${jsTid}', this.checked, event)"`;
        const baseStyle = __tmBuildTaskCheckboxStyle(options?.priority ?? task).replace(/^ style="|"$|^$/g, '');
        const extraStyle = String(options?.style || '').trim().replace(/;+\s*$/, '');
        const mergedStyle = [baseStyle, extraStyle].filter(Boolean).join(';');
        const styleAttr = mergedStyle ? ` style="${mergedStyle};"` : '';
        return `<input class="tm-task-checkbox${canceled ? ' tm-task-checkbox--canceled' : ''}${extraClass ? ` ${extraClass}` : ''}" type="checkbox"${taskIdAttr}${checkedAttr}${disabledAttr}${titleAttr}${mouseDownAttr}${pointerDownAttr}${clickAttr}${changeAttr}${styleAttr}>`;
    }

    function __tmRenderTaskCheckboxWrap(taskId, task, options = {}) {
        const collapsed = !!options?.collapsed;
        return `<span class="tm-task-checkbox-wrap${collapsed ? ' tm-task-checkbox-wrap--collapsed' : ''}">${collapsed ? '<span class="tm-task-leading-ring" aria-hidden="true"></span>' : ''}${__tmRenderTaskCheckbox(taskId, task, options)}</span>`;
    }

    function __tmParseTimeToTs(value) {
        const s = String(value || '').trim();
        if (!s) return 0;
        if (/^\d{14}$/.test(s)) {
            const y = Number(s.slice(0, 4));
            const mon = Number(s.slice(4, 6)) - 1;
            const d = Number(s.slice(6, 8));
            const hh = Number(s.slice(8, 10));
            const mm = Number(s.slice(10, 12));
            const ss = Number(s.slice(12, 14));
            const dt = new Date(y, mon, d, hh, mm, ss, 0);
            return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
        }
        if (/^\d{8}$/.test(s)) {
            const y = Number(s.slice(0, 4));
            const mon = Number(s.slice(4, 6)) - 1;
            const d = Number(s.slice(6, 8));
            const dt = new Date(y, mon, d, 12, 0, 0, 0);
            return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
        }
        if (/^\d+$/.test(s)) {
            const n = Number(s);
            if (!Number.isFinite(n) || n <= 0) return 0;
            const ts = n < 1e12 ? n * 1000 : n;
            return ts;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
            const y = Number(m[1]);
            const mon = Number(m[2]) - 1;
            const d = Number(m[3]);
            const dt = new Date(y, mon, d, 12, 0, 0, 0);
            return Number.isNaN(dt.getTime()) ? 0 : dt.getTime();
        }
        const t = new Date(s).getTime();
        return Number.isNaN(t) ? 0 : t;
    }

    function __tmShouldUseBestSubtaskTimeForSort(field) {
        const key = String(field || '').trim();
        if (!SettingsStore.data.groupSortByBestSubtaskTimeInTimeQuadrant) return false;
        return key === 'completionTime' || key === 'priorityScore';
    }

    function __tmGetTaskTimePriorityInfo(task, options = {}) {
        const t = task || {};
        const memo = (options && options.memo instanceof Map) ? options.memo : null;
        const taskId = String(t?.id || '').trim();
        if (memo && taskId && memo.has(taskId)) return memo.get(taskId);

        const now = new Date();
        const todayStartTs = Number.isFinite(Number(options?.todayStartTs))
            ? Number(options.todayStartTs)
            : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
        const preferChild = options?.useBestSubtaskTime === true
            ? true
            : (options?.useBestSubtaskTime === false
                ? false
                : !!SettingsStore.data.groupSortByBestSubtaskTimeInTimeQuadrant);

        const parseToLocalDayStartTs = (value) => {
            const s0 = __tmNormalizeDateOnly(value);
            if (s0 && /^\d{4}-\d{2}-\d{2}$/.test(s0)) {
                const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s0);
                const y = Number(m[1]);
                const mon = Number(m[2]) - 1;
                const d = Number(m[3]);
                const dt = new Date(y, mon, d, 0, 0, 0, 0);
                const ts = dt.getTime();
                return Number.isFinite(ts) ? ts : 0;
            }
            const ts0 = __tmParseTimeToTs(value);
            if (!Number.isFinite(ts0) || ts0 <= 0) return 0;
            const dt0 = new Date(ts0);
            const dt = new Date(dt0.getFullYear(), dt0.getMonth(), dt0.getDate(), 0, 0, 0, 0);
            return Number.isFinite(dt.getTime()) ? dt.getTime() : 0;
        };
        const calcLocalDayDiff = (targetDayStartTs) => {
            if (!Number.isFinite(targetDayStartTs) || targetDayStartTs <= 0) return Infinity;
            // 使用 round 抵消夏令时 23/25 小时带来的日差抖动
            return Math.round((targetDayStartTs - todayStartTs) / (1000 * 60 * 60 * 24));
        };

        const toInfo = (srcTask, sourceTaskId, fromChild) => {
            const checkinTask = __tmIsCheckinTask(srcTask);
            // Incremental confirmations keep SQL aliases in nested children.
            // An explicit canonical clear still overrides an older alias.
            const date = checkinTask
                ? __tmGetTaskCheckinCurrentDate(srcTask, new Date(todayStartTs))
                : (srcTask?.completionTime ?? srcTask?.completion_time);
            const dayTs = parseToLocalDayStartTs(date);
            const rawTs = checkinTask ? dayTs : __tmParseTimeToTs(date);
            const out = {
                ts: Number.isFinite(rawTs) && rawTs > 0 ? rawTs : 0,
                dayTs: Number.isFinite(dayTs) && dayTs > 0 ? dayTs : 0,
                diffDays: Infinity,
                hasDate: false,
                sourceTaskId: String(sourceTaskId || '').trim(),
                fromChild: !!fromChild,
            };
            if (out.dayTs > 0) {
                out.hasDate = true;
                out.diffDays = calcLocalDayDiff(out.dayTs);
                if (!(out.ts > 0)) out.ts = out.dayTs;
            }
            return out;
        };

        const toRank = (info) => {
            const diff = Number(info?.diffDays);
            if (!Number.isFinite(diff)) return { bucket: 2, rank: Infinity };
            if (diff < 0) return { bucket: 0, rank: diff }; // 已过期越久优先
            return { bucket: 1, rank: diff }; // 未过期越近优先
        };

        const isBetter = (a, b) => {
            if (!a) return false;
            if (!b) return true;
            const ar = toRank(a);
            const br = toRank(b);
            if (ar.bucket !== br.bucket) return ar.bucket < br.bucket;
            if (ar.rank !== br.rank) return ar.rank < br.rank;
            return Number(a.ts || 0) < Number(b.ts || 0);
        };

        let best = toInfo(t, taskId || String(t?.id || ''), false);
        if (preferChild && !__tmIsCheckinTask(t)) {
            const stack = Array.isArray(t?.children) ? [...t.children] : [];
            const visited = new Set();
            let bestChild = null;
            while (stack.length > 0) {
                const cur = stack.pop();
                if (!cur) continue;
                const cid = String(cur?.id || '').trim();
                if (cid) {
                    if (visited.has(cid)) continue;
                    visited.add(cid);
                }
                const kids = Array.isArray(cur?.children) ? cur.children : [];
                for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
                if (!__tmIsTaskActive(cur)) continue;
                const info = toInfo(cur, cid, true);
                if (info.hasDate && isBetter(info, bestChild)) bestChild = info;
            }
            if (bestChild) best = bestChild;
        }

        if (memo && taskId) memo.set(taskId, best);
        return best;
    }

    function __tmGetTaskEffectiveCompletionTimeInfo(task, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const field = String(opts.field || '').trim();
        const useBestSubtaskTime = opts.useBestSubtaskTime === true
            ? true
            : (opts.useBestSubtaskTime === false
                ? false
                : __tmShouldUseBestSubtaskTimeForSort(field));
        return __tmGetTaskTimePriorityInfo(task, {
            memo: opts.memo,
            todayStartTs: opts.todayStartTs,
            useBestSubtaskTime,
        });
    }

    function __tmGetTaskEffectiveCompletionTimeSortValue(task, options = {}) {
        const info = __tmGetTaskEffectiveCompletionTimeInfo(task, options);
        const ts = Number(info?.ts || 0);
        return ts > 0 ? ts : '';
    }

    function __tmParseDurationMinutes(value) {
        const fmt = String(SettingsStore?.data?.durationFormat || 'hours').trim() === 'minutes' ? 'minutes' : 'hours';
        if (typeof globalThis.__tmDuration?.parse === 'function') {
            return globalThis.__tmDuration.parse(value, fmt);
        }
        const s = String(value || '').trim();
        if (!s) return null;
        const numberToMinutes = (n) => {
            if (!Number.isFinite(n) || n < 0) return null;
            if (fmt === 'hours') return n * 60;
            return n;
        };
        if (/^\d+(\.\d+)?$/.test(s)) {
            const n = Number(s);
            return numberToMinutes(n);
        }
        let total = 0;
        let matched = false;
        const re = /(\d+(?:\.\d+)?)\s*([dhm])/ig;
        let m;
        while ((m = re.exec(s))) {
            matched = true;
            const n = Number(m[1]);
            const unit = String(m[2] || '').toLowerCase();
            if (!Number.isFinite(n)) continue;
            if (unit === 'd') total += n * 1440;
            else if (unit === 'h') total += n * 60;
            else total += n;
        }
        if (matched) return total;
        const n0 = Number.parseFloat(s);
        return numberToMinutes(n0);
    }

    function __tmGetTaskDocIdById(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return '';
        const t = globalThis.__tmTaskBoundary?.getTask?.(id) || null;
        if (t) return String(t?.root_id || t?.docId || '').trim();
        const snap = WhiteboardStore.getTask(id);
        if (!snap) return '';
        return String(snap?.docId || '').trim();
    }

    // 白板快照缓存（避免每次调用都进行归一化处理）
    let __tmWhiteboardCardSnapshotCache = null;
    let __tmWhiteboardCardSnapshotCacheTime = 0;
    const __tmWhiteboardCardSnapshotCacheTTL = 5000; // 缓存5秒

    // Read the visible linked tasks as a batch, independently of which task view was opened first.
    async function __tmReadCalendarFieldTasks(ids, fields) {
        const tasks = new Map();
        const missing = new Set(ids);
        for (const id of ids) {
            const task = globalThis.__tmTaskStore?.getProjected?.(id);
            if (task) { tasks.set(id, task); missing.delete(id); }
        }
        if (missing.size) {
            for (const task of (window.__tmCalendarAllTasksCache?.tasks || [])) {
                if (missing.delete(task.id)) tasks.set(task.id, task);
            }
        }
        if (missing.size) {
            for (const task of await API.getTasksByIds([...missing])) {
                MetaStore.applyToTask(task);
                tasks.set(task.id, task);
            }
        }
        const fieldIds = fields.map(__tmParseCustomFieldColumnKey).filter(id => {
            const def = id && __tmGetCustomFieldDefMap().get(id);
            return def && def.enabled !== false && def.type !== 'text';
        });
        const needsValues = fieldIds.length ? [...tasks.values()].filter(task => !task.__tmLoadedAllCustomFields &&
            fieldIds.some(id => !task.__tmLoadedCustomFieldIds?.includes(id))) : [];
        const rows = needsValues.length ? await __tmQueryCustomFieldAttrRowsByTaskIds(needsValues.map(task => task.id), { fieldIds }) : null;
        const result = new Map();
        for (const [id, task] of tasks) {
            const raw = rows?.valueMapByTaskId?.get(id) || {};
            const values = {};
            for (const fid of fieldIds) values[fid] = task.customFieldValues?.[fid] ?? raw[fid];
            result.set(id, { id, root_id: __tmResolveCustomFieldScopeDocId(task), priority: task.priority ?? task.custom_priority,
                customStatus: task.customStatus ?? task.custom_status, taskMarker: task.taskMarker ?? task.task_marker ?? __tmResolveTaskMarkdownMarker(task),
                repeatRule: task.repeatRule ?? task.repeat_rule, repeatState: task.repeatState ?? task.repeat_state,
                taskCompleteAt: task.taskCompleteAt ?? task.task_complete_at, repeatHistory: task.repeatHistory ?? task.repeat_history,
                done: task.done, customFieldValues: values });
        }
        return result;
    }

    function __tmCalendarFieldChips(task, fields, preview = false) {
        if (!task && !preview) return [];
        const chips = [];
        for (const key of fields) {
            let label, html;
            if (key === 'priority') {
                const value = preview ? 'high' : task.priority;
                const info = __tmGetPriorityJiraInfo(value);
                if (info.key === 'none') continue;
                label = `${__tmT('kernel.importance')}: ${info.label}`;
                html = `<span role="img" aria-label="${esc(label)}">${__tmRenderPriorityJira(value, false)}</span>`;
            } else if (key === 'status') {
                label = __tmT('kernel.status');
                const defaultId = __tmGetDefaultUndoneStatusId();
                let statusTask = task;
                if (preview) {
                    const options = __tmGetStatusOptions();
                    const sample = options.find(opt => opt.marker === '/' && opt.id !== defaultId) || options.find(opt => opt.id !== defaultId);
                    if (!sample) continue;
                    statusTask = { customStatus: sample.id, taskMarker: sample.marker };
                }
                if (!statusTask.done && !statusTask.customStatus && !String(statusTask.taskMarker || '').trim()) continue;
                const status = __tmResolveTaskStatusDisplayOption(statusTask);
                if (status.id === defaultId) continue;
                html = `<span class="tm-status-tag" style="${__tmBuildStatusChipStyle(status.color)}">${esc(status.name)}</span>`;
            } else {
                const field = __tmGetCustomFieldDefMap().get(__tmParseCustomFieldColumnKey(key));
                if (!field || field.enabled === false || field.type === 'text' || (!preview && !__tmIsCustomFieldApplicableToTask(field, task))) continue;
                label = field.name;
                if (field.type === 'date') {
                    html = __tmBuildCustomFieldDisplayHtml(field, preview ? '' : task.customFieldValues?.[field.id], {
                        allowEmpty: preview, emptyText: label, withFieldName: true,
                    });
                    if (html) chips.push({ key, label, html });
                    continue;
                }
                const value = preview ? (field.options || []).filter(opt => !opt.archived).slice(0, field.type === 'multi' ? 2 : 1).map(opt => opt.id) : task.customFieldValues?.[field.id];
                html = __tmBuildCustomFieldTagsHtml(field, preview && field.type !== 'multi' ? value[0] : value, { maxTags: 2, allowEmpty: preview, emptyText: label });
            }
            if (html) chips.push({ key, label, html });
        }
        return chips;
    }

    globalThis.__tmCalendarKanbanCardHelpers = {
        readFieldTasks: __tmReadCalendarFieldTasks,
        fieldChips: __tmCalendarFieldChips,
        calendarFieldOptions: () => [{ key: 'status', label: __tmT('kernel.status') }, { key: 'priority', label: __tmT('kernel.importance') },
            ...__tmGetCustomFieldDefs().filter(field => field.enabled !== false && field.type !== 'text').map(field => ({ key: `customField:${field.id}`, label: field.name }))],
        getFields: () => __tmGetTaskCardFieldList('kanban'),
        isFieldEnabled: (field) => __tmTaskCardFieldEnabled('kanban', field),
        isDone: (task) => __tmIsTaskDoneEffective(task),
        isCanceled: (task) => __tmIsTaskCanceled(task),
        showCompletedTasks: () => __tmGetShowCompletedTasksFromSettings(),
        getCollapsedTaskIds: () => state.collapsedTaskIds,
        setTaskCollapsed: (taskId, collapsed) => {
            const id = String(taskId || '').trim();
            if (!id) return;
            if (collapsed) state.collapsedTaskIds.add(id);
            else state.collapsedTaskIds.delete(id);
            SettingsStore.data.collapsedTaskIds = Array.from(state.collapsedTaskIds);
            __tmMarkCollapseStateChanged();
            try { Storage.set('tm_collapsed_task_ids', SettingsStore.data.collapsedTaskIds); } catch (e) {}
            try {
                const pending = SettingsStore.save();
                if (pending && typeof pending.catch === 'function') pending.catch(() => null);
            } catch (e) {}
            if (__tmHasCalendarSidebarChecklist(state.modal)) {
                __tmRefreshCalendarSidebarChecklistPreserveScroll();
            }
        },
        renderCheckboxWrap: (taskId, task, options = {}) => __tmRenderTaskCheckboxWrap(taskId, task, options),
        updateCheckboxPriority: (container, task) => __tmUpdateTaskCheckboxPriorityInDOM(container, task),
        getChildren: (taskId) => globalThis.__tmRuntimeState?.listProjectedDirectChildren?.(taskId, { scanFlat: true }) || [],
        createChildrenReader: () => globalThis.__tmTaskStore?.createDirectChildrenReader?.(),
        renderPriority: (value, withLabel = false) => __tmRenderPriorityJira(value, withLabel),
        buildPriorityStyle: (value) => __tmBuildPriorityChipStyle(value),
        resolveStatus: (task, options = {}) => __tmResolveTaskStatusDisplayOption(task, SettingsStore.data?.customStatusOptions || [], options),
        buildStatusStyle: (color) => __tmBuildStatusChipStyle(color),
        getDateValue: (task) => __tmGetTaskCardDateValue(task),
        formatDate: (task) => __tmFormatTaskCardDateValue(task),
        shouldRenderDate: (task) => __tmShouldRenderTaskCardDate(task),
        shouldRenderPriority: (task) => __tmShouldRenderTaskCardPriority(task),
         shouldRenderStatus: (task) => __tmShouldRenderTaskCardStatus(task),
         keepCompletedStatus: () => __tmTaskCardAlwaysShowFieldEnabled('status'),
        shouldRenderRemainingTime: (task, showDate = __tmTaskCardFieldEnabled('kanban', 'date')) => __tmShouldRenderTaskCardRemainingTime(task, showDate),
        getRemainingTime: (task) => __tmGetTaskRemainingTimeInfo(task),
        renderRemainingTime: (info) => __tmRenderTaskRemainingTimeInfoHtml(info),
        renderRemark: (task) => __tmRenderTaskCardRemark(task),
        renderDocIcon: (docId, options = {}) => __tmRenderDocIcon(docId, options),
        renderBadgeIcon: (name, size) => __tmRenderBadgeIcon(name, size),
    };
