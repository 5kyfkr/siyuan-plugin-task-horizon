    function __tmIsKanbanDetailHostMode(value = state?.viewMode) {
        const mode = String(value || '').trim();
        return mode === 'kanban' || mode === 'comboBoard';
    }

    function __tmBuildTaskCompleteAtDetailChipHtml(task, detailTip = null) {
        const rawValue = __tmResolveTaskCompletedAtRaw(task);
        const text = __tmFormatTaskCompletedAtTime(rawValue);
        if (!text) return '';
        const editable = typeof __tmIsTaskClosedForDisplay === 'function'
            ? __tmIsTaskClosedForDisplay(task)
            : task?.done === true;
        const tag = editable ? 'button' : 'div';
        const typeAttr = editable ? ' type="button"' : '';
        const triggerAttr = editable ? ' data-tm-detail-complete-at-trigger' : '';
        const staticClass = editable ? '' : ' tm-task-detail-core-chip--static';
        const tipAttr = typeof detailTip === 'function'
            ? detailTip(__tmT("task.completionTime2", { text: text }), { ariaLabel: false })
            : ` title="${esc(__tmT('task.completionTime2', { text }))}" data-tm-floating-tooltip-label="${esc(__tmT('task.completionTime2', { text }))}"`;
        return `<${tag}${typeAttr} class="bc-btn bc-btn--sm tm-task-detail-core-chip${staticClass} has-value" data-tm-detail-complete-at-chip${triggerAttr}${tipAttr}>
                            <span class="tm-task-detail-core-chip__face" data-tm-detail-chip-face="taskCompleteAt">${__tmBuildTaskDetailCoreChipFace('taskCompleteAt', rawValue)}</span>
                        </${tag}>`;
    }

    function __tmTaskDetailTimeHubIcon(iconName, className = 'tm-task-time-hub__icon-svg', size = 15) {
        const name = String(iconName || '').trim();
        if (!name) return '';
        try {
            if (typeof __tmPhosphorBoldSvg === 'function') {
                return __tmPhosphorBoldSvg(name, { size, className });
            }
        } catch (e) {}
        try { return __tmRenderLucideIcon(name, className, { size }); } catch (e) {}
        return '';
    }

    function __tmTaskTimeHubShortcutDate(kind) {
        const key = String(kind || '').trim();
        const base = new Date();
        base.setHours(12, 0, 0, 0);
        if (key === 'tomorrow') base.setDate(base.getDate() + 1);
        else if (key === 'next-week') base.setDate(base.getDate() + 7);
        else if (key === 'next-month') {
            const target = new Date(base.getFullYear(), base.getMonth() + 1, 1, 12, 0, 0, 0);
            const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
            target.setDate(Math.min(base.getDate(), lastDay));
            return __tmNormalizeDateOnly(target);
        }
        return __tmNormalizeDateOnly(base);
    }

    function __tmRenderTaskTimeHubQuickDatesHtml(activeValue = '') {
        const current = __tmNormalizeDateOnly(activeValue);
        const shortcuts = [
            ['today', __tmT("common.today"), 'sun'],
            ['tomorrow', __tmT("calendar.tomorrow"), 'sun-horizon'],
            ['next-week', __tmT("calendar.nextWeek2"), 'calendar-plus'],
            ['next-month', __tmT("calendar.nextMonth"), 'calendar-star'],
        ];
        return `<div class="tm-task-time-hub__quick-dates" role="toolbar" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.quickDateSettings")}">
            ${shortcuts.map(([key, label, icon]) => {
                const value = __tmTaskTimeHubShortcutDate(key);
                const active = current && value === current;
                return `<button type="button" class="tm-task-time-hub__quick-date${active ? ' is-active' : ''}" data-tm-time-hub-quick-date="${esc(value)}" aria-label="${esc(label)}" aria-pressed="${active ? 'true' : 'false'}" title="${esc(label)} ${esc(value)}">
                    ${__tmTaskDetailTimeHubIcon(icon, 'tm-task-time-hub__quick-date-icon', 16)}
                </button>`;
            }).join('')}
        </div>`;
    }

    function __tmGetTaskTimeHubRepeatDates(taskLike, datePatch = {}, untilDate = '', fromDateKey = '') {
        const source = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const patch = (datePatch && typeof datePatch === 'object') ? datePatch : {};
        const task = {
            ...source,
            startDate: __tmNormalizeDateOnly(patch.startDate ?? source.startDate ?? source.start_date ?? ''),
            completionTime: __tmNormalizeDateOnly(patch.completionTime ?? source.completionTime ?? source.completion_time ?? ''),
        };
        try {
            const until = __tmNormalizeDateOnly(untilDate);
            if (!until) return [];
            const rule = __tmGetTaskRepeatRule(task, {
                startDate: task.startDate,
                completionTime: task.completionTime,
            });
            const fromDate = rule.trigger === 'checkin'
                ? (__tmNormalizeDateOnly(fromDateKey) || rule.anchorDate)
                : '';
            const base = fromDate || task.completionTime || task.startDate || rule.anchorDate;
            const span = __tmGetTaskRepeatLocalDayOrdinal(until) - __tmGetTaskRepeatLocalDayOrdinal(base);
            const limit = Math.max(42, Math.min(4096, (Number.isFinite(span) ? Math.max(0, span) : 35) + 7));
            const dates = Array.from(new Set(__tmCollectTaskRepeatPreviewDates(task, { limit, until, fromDateKey: fromDate })
                .map((value) => __tmNormalizeDateOnly(value))
                .filter(Boolean)));
            return dates;
        } catch (e) {
            return [];
        }
    }

    function __tmGetTaskTimeHubFsrsGoodDate(taskLike, reviewedAt = new Date()) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        try {
            const rule = __tmGetTaskRepeatRule(task);
            if (!rule.enabled || rule.type !== 'fsrs') return '';
            const good = __tmBuildFsrsReviewPreviews(task, { reviewedAt })
                .find((option) => option.rating === 3);
            return __tmNormalizeDateOnly(good?.completionTime || '');
        } catch (e) {
            return '';
        }
    }

    function __tmGetTaskTimeHubRepeatChoice(ruleInput) {
        const rule = __tmNormalizeTaskRepeatRule(ruleInput);
        if (!rule.enabled || rule.type === 'none') return 'none';
        if (rule.type === 'fsrs') return 'fsrs';
        if (rule.every !== 1 || rule.trigger !== 'due') return 'custom';
        if (rule.type === 'weekly') {
            const anchor = __tmBuildLocalNoonDateFromKey(rule.anchorDate);
            const weekdays = Array.isArray(rule.weekdays) ? rule.weekdays : [];
            if (weekdays.length > 0 && (!anchor || weekdays.length !== 1 || weekdays[0] !== anchor.getDay())) return 'custom';
        }
        if (rule.calendarMode === 'lunar' && (rule.type === 'monthly' || rule.type === 'yearly')) {
            return `lunar-${rule.type}`;
        }
        if (rule.type === 'monthly' && (rule.monthlyMode === 'weekday' || Array.isArray(rule.monthDays))) return 'custom';
        return rule.type;
    }

    function __tmRenderTaskTimeHubRepeatEditorHtml(ruleInput) {
        const rule = __tmNormalizeTaskRepeatRule(ruleInput);
        const currentChoice = __tmGetTaskTimeHubRepeatChoice(rule);
        const renderChoice = (type, label, custom = false) => {
            const selected = custom ? currentChoice === 'custom' && rule.trigger === type : currentChoice === type;
            return `<button type="button" class="tm-task-time-hub__choice ${selected ? 'is-selected' : ''}" ${custom ? `data-tm-time-hub-repeat-custom="${type}" aria-haspopup="dialog"` : `data-tm-time-hub-repeat="${type}"`} aria-pressed="${selected}"><span>${esc(label)}</span>${selected ? '<span class="tm-task-time-hub__choice-mark" aria-hidden="true">✓</span>' : ''}</button>`;
        };
        return `<div class="tm-task-time-hub__subpanel tm-task-time-hub__subpanel--repeat" data-tm-time-hub-editor-panel>
            <div class="tm-task-time-hub__subpanel-title">${__tmT("quickbar.repeat")}</div>
            ${renderChoice('none', __tmT("calendar.noRepeat"))}
            ${renderChoice('fsrs', __tmT("task.fsrsSpacedRepetition"))}
            <div class="tm-task-time-hub__repeat-group" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.customRepeat")}">
                <div class="tm-task-time-hub__repeat-group-title">${__tmT("task.customRepeat")}</div>
                ${renderChoice('due', __tmT("task.repeatAfterDueDate"), true)}
                ${renderChoice('complete', __tmT("task.repeatAfterCompletion"), true)}
                ${renderChoice('checkin', __tmT("task.checkInOnSchedule"), true)}
            </div>
            <div class="tm-task-time-hub__repeat-group" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.quickCycle")}">
                <div class="tm-task-time-hub__repeat-group-title">${__tmT("task.quickCycle")}</div>
                ${[['daily', __tmT("calendar.daily")], ['workday', __tmT("calendar.workdays")], ['weekly', __tmT("calendar.weekly")], ['monthly', __tmT("calendar.monthly2")], ['yearly', __tmT("calendar.yearly")], ['lunar-monthly', __tmT("calendar.lunarMonthly")], ['lunar-yearly', __tmT("calendar.lunarYearly")]].map(([type, label]) => renderChoice(type, label)).join('')}
            </div>
        </div>`;
    }

    function __tmBuildTaskTimeHubRepeatPresetRule(ruleInput, type, anchorDate) {
        const current = __tmNormalizeTaskRepeatRule(ruleInput);
        const lunar = type === 'lunar-monthly' || type === 'lunar-yearly';
        return __tmNormalizeTaskRepeatRule({
            ...current,
            enabled: true,
            type: lunar ? type.slice(6) : type,
            trigger: type === 'fsrs' ? 'complete' : 'due',
            every: 1,
            weekdays: [],
            monthlyMode: 'date',
            monthDays: undefined,
            monthWeek: undefined,
            calendarMode: lunar ? 'lunar' : 'solar',
            anchorDate,
        });
    }

    function __tmGetTaskTimeHubUnexpiredSchedule(schedules, nowMs = Date.now()) {
        const cutoff = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
        const unexpired = (Array.isArray(schedules) ? schedules : []).filter((item) => {
            const startMs = new Date(item?.start).getTime();
            const endMs = new Date(item?.end).getTime();
            const lastMs = Number.isFinite(endMs) ? endMs : startMs;
            return Number.isFinite(lastMs) && lastMs >= cutoff;
        });
        return unexpired.find((item) => item?.allDay !== true) || unexpired[0] || null;
    }

    function __tmRenderTaskTimeHubUntilControlHtml(value = '') {
        const normalized = __tmNormalizeDateOnly(value);
        return `<input class="tm-input tm-task-time-hub__until-date${normalized ? ' has-value' : ''}" type="date" value="${esc(normalized)}" data-tm-time-hub-repeat-until-input aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.repeatendDate")}">`;
    }

    function __tmRenderTaskTimeHubRepeatEndEditorHtml(ruleInput, stateInput = {}) {
        const rule = __tmNormalizeTaskRepeatRule(ruleInput);
        const state = (stateInput && typeof stateInput === 'object') ? stateInput : {};
        const mode = ['date', 'count'].includes(state.repeatEndMode)
            ? state.repeatEndMode
            : (rule.maxOccurrences > 0 ? 'count' : (rule.until ? 'date' : 'never'));
        const untilValue = __tmNormalizeDateOnly(state.untilDraft || rule.until || '');
        const countValue = __tmNormalizeTaskRepeatMaxOccurrences(state.repeatEndCountDraft || rule.maxOccurrences || 1) || 1;
        return `<div class="tm-task-time-hub__subpanel" data-tm-time-hub-editor-panel>
            <div class="tm-task-time-hub__subpanel-title">${__tmT("calendar.end")}</div>
            <button type="button" class="tm-task-time-hub__choice ${mode === 'never' ? 'is-selected' : ''}" data-tm-time-hub-repeat-end-mode="never">${__tmT("quickbar.neverEnds")}</button>
            <button type="button" class="tm-task-time-hub__choice ${mode === 'date' ? 'is-selected' : ''}" data-tm-time-hub-repeat-end-mode="date">${__tmT("task.endsOnDate")}</button>
            ${mode === 'date' ? `<div class="tm-task-time-hub__until-row">
                ${__tmRenderTaskTimeHubUntilControlHtml(untilValue)}
                <button type="button" class="tm-btn tm-btn-primary" data-tm-time-hub-repeat-until-apply>${__tmT("common.apply")}</button>
            </div>` : ''}
            <button type="button" class="tm-task-time-hub__choice ${mode === 'count' ? 'is-selected' : ''}" data-tm-time-hub-repeat-end-mode="count">${__tmT("task.endsAfterCount")}</button>
            ${mode === 'count' ? `<div class="tm-task-time-hub__until-row">
                <label class="tm-task-time-hub__count-field">
                    <input class="tm-input tm-task-time-hub__until-date" type="number" min="1" max="200" step="1" value="${esc(String(countValue))}" data-tm-time-hub-repeat-count-input aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.totalRepeatOccurrences")}">
                    <span>${__tmT("calendar.times")}</span>
                </label>
                <button type="button" class="tm-btn tm-btn-primary" data-tm-time-hub-repeat-count-apply>${__tmT("common.apply")}</button>
            </div>` : ''}
        </div>`;
    }

    function __tmRenderTaskDetailPhosphorIcon(iconName, size = 18) {
        const name = String(iconName || '').trim();
        if (!name) return '';
        try {
            if (typeof __tmPhosphorBoldSvg === 'function') {
                return `<span class="tm-task-detail-phosphor-icon">${__tmPhosphorBoldSvg(name, { size, className: 'tm-task-detail-phosphor-icon__svg' })}</span>`;
            }
        } catch (e) {}
        try { return __tmRenderLucideIcon(name, '', { size }); } catch (e) {}
        return '';
    }

    function __tmGetTaskDetailBlockId(task) {
        const item = (task && typeof task === 'object') ? task : null;
        if (!item) return '';
        const explicitId = String(item.blockId || item.block_id || item.realId || item.real_id || '').trim();
        if (explicitId) return explicitId;
        try {
            if (typeof __tmIsCollectedOtherBlockTask === 'function' && __tmIsCollectedOtherBlockTask(item)) return '';
        } catch (e) {}
        if (item.isOtherBlock === true) return '';
        return String(item.id || '').trim();
    }

    function __tmGetTaskDetailRootId(task) {
        return String(task?.rootId || task?.root_id || task?.docId || '').trim();
    }

    // 任务详情底部展示的创建时间来自思源块自身的 created（yyyyMMddHHmmss）。
    // 块索引与投影任务通常带 created；缓存恢复、其他块或快照任务缺失时按块 ID 回查 SQL。
    const __tmTaskDetailCreatedAtCache = new Map();

    function __tmNormalizeTaskDetailCreatedAtValue(value) {
        const raw = String(value || '').trim();
        if (!raw) return '';
        if (/^\d{14}$/.test(raw) || /^\d{8}$/.test(raw) || /^\d{13}$/.test(raw)) return raw;
        const ts = typeof __tmParseTimeToTs === 'function' ? Number(__tmParseTimeToTs(raw)) : 0;
        return Number.isFinite(ts) && ts > 0 ? raw : '';
    }

    function __tmReadTaskDetailCreatedAtRaw(taskLike) {
        const item = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!item) return '';
        const candidates = [item.created, item.created_at, item.blockCreated, item.block_created];
        for (let index = 0; index < candidates.length; index += 1) {
            const value = __tmNormalizeTaskDetailCreatedAtValue(candidates[index]);
            if (value) return value;
        }
        return '';
    }

    function __tmFormatTaskDetailCreatedAt(value) {
        const raw = __tmNormalizeTaskDetailCreatedAtValue(value);
        if (!raw) return '';
        if (typeof __tmFormatTaskCompletedAtTime === 'function') {
            const shared = String(__tmFormatTaskCompletedAtTime(raw) || '').trim();
            if (shared) return shared;
        }
        const ts = typeof __tmParseTimeToTs === 'function' ? Number(__tmParseTimeToTs(raw)) : 0;
        if (!Number.isFinite(ts) || ts <= 0) return '';
        const date = new Date(ts);
        if (Number.isNaN(date.getTime())) return '';
        const pad = (part) => String(part).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    function __tmRememberTaskDetailCreatedAt(blockId, value) {
        const id = String(blockId || '').trim();
        const raw = __tmNormalizeTaskDetailCreatedAtValue(value);
        if (!id || !raw) return raw;
        __tmTaskDetailCreatedAtCache.set(id, raw);
        if (__tmTaskDetailCreatedAtCache.size > 400) {
            const oldestKey = __tmTaskDetailCreatedAtCache.keys().next().value;
            if (oldestKey !== undefined) __tmTaskDetailCreatedAtCache.delete(oldestKey);
        }
        return raw;
    }

    async function __tmResolveTaskDetailCreatedAtRaw(taskLike) {
        const direct = __tmReadTaskDetailCreatedAtRaw(taskLike);
        if (direct) return direct;
        const blockId = typeof __tmGetTaskDetailBlockId === 'function'
            ? String(__tmGetTaskDetailBlockId(taskLike) || '').trim()
            : String(taskLike?.id || '').trim();
        if (!blockId) return '';
        if (__tmTaskDetailCreatedAtCache.has(blockId)) {
            return String(__tmTaskDetailCreatedAtCache.get(blockId) || '');
        }
        if (typeof API?.call !== 'function') return '';
        const safeId = blockId.replace(/'/g, "''");
        try {
            const res = await API.call('/api/query/sql', {
                stmt: `SELECT created FROM blocks WHERE id = '${safeId}' LIMIT 1`,
            });
            const row = (res && res.code === 0 && Array.isArray(res.data)) ? res.data[0] : null;
            return __tmRememberTaskDetailCreatedAt(blockId, row?.created);
        } catch (e) {
            return '';
        }
    }

    function __tmApplyTaskDetailCreatedAt(root, value) {
        const rootEl = (root instanceof Element) ? root : null;
        if (!rootEl) return false;
        const footer = rootEl.querySelector?.('[data-tm-detail-footer]');
        const valueEl = footer?.querySelector?.('[data-tm-detail-created-at-value]');
        const text = __tmFormatTaskDetailCreatedAt(value);
        if (!(footer instanceof HTMLElement) || !(valueEl instanceof HTMLElement) || !text) return false;
        if (valueEl.textContent !== text) valueEl.textContent = text;
        footer.hidden = false;
        footer.dataset.tmDetailCreatedAt = 'resolved';
        return true;
    }

    function __tmHydrateTaskDetailCreatedAt(root, taskLike) {
        const rootEl = (root instanceof Element) ? root : null;
        if (!rootEl) return false;
        const footer = rootEl.querySelector?.('[data-tm-detail-footer]');
        if (!(footer instanceof HTMLElement)) return false;
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!task) return false;
        if (__tmApplyTaskDetailCreatedAt(rootEl, __tmReadTaskDetailCreatedAtRaw(task))) return true;
        const taskId = String(task.id || '').trim();
        if (!taskId) return false;
        const requestId = `${taskId}:${Date.now()}`;
        footer.dataset.tmCreatedAtRequest = requestId;
        Promise.resolve()
            .then(() => __tmResolveTaskDetailCreatedAtRaw(task))
            .then((raw) => {
                if (!raw) return false;
                if (!footer.isConnected) return false;
                if (footer.dataset.tmCreatedAtRequest !== requestId) return false;
                return __tmApplyTaskDetailCreatedAt(rootEl, raw);
            })
            .catch(() => false);
        return true;
    }

    function __tmBuildTaskDetailCreatedAtFooterHtml(taskLike) {
        const createdAtText = __tmFormatTaskDetailCreatedAt(__tmReadTaskDetailCreatedAtRaw(taskLike));
        return `
                <div class="tm-task-detail-footer" data-tm-detail-footer${createdAtText ? '' : ' hidden'}>
                    <span class="tm-task-detail-footer__item" data-tm-detail-created-at>
                        <span class="tm-task-detail-footer__label">${__tmT("task.created")}</span>
                        <span class="tm-task-detail-footer__value" data-tm-detail-created-at-value>${esc(createdAtText)}</span>
                    </span>
                </div>
            `;
    }

    function __tmGetTaskDetailRemarkRaw(task) {
        return String(task?.remark ?? task?.custom_remark ?? task?.customRemark ?? '');
    }

    function __tmGetTaskDetailDisplayTitle(task) {
        const stripTaskSyntax = (input) => String(input || '')
            .replace(/^[\s>*]*(?:(?:[-*+]|\d+[.)])\s*)?\[[^\]]?\]\s*/, '')
            .trim();
        const candidates = [];
        try {
            const parsed = API?.parseTaskStatus?.(String(task?.markdown || ''));
            if (parsed?.content) candidates.push(parsed.content);
        } catch (e) {}
        candidates.push(task?.content, task?.raw_content, task?.markdown, task?.otherBlockRawContent);
        for (const item of candidates) {
            const text = stripTaskSyntax(item);
            if (text) return text;
        }
        return __tmT("kernel.task");
    }

    function __tmIsTaskDetailRecurringInstance(task, rawId = '') {
        if (!task || typeof task !== 'object') {
            return /^repeatinst:/.test(String(rawId || '').trim());
        }
        try {
            if (typeof __tmIsRecurringInstanceTask === 'function' && __tmIsRecurringInstanceTask(task)) return true;
        } catch (e) {}
        if (task.isRecurringInstance === true || task.isRecurringInstanceReadOnly === true) return true;
        const taskId = String(task.id || rawId || '').trim();
        return /^repeatinst:/.test(taskId);
    }

    function __tmGetTaskDetailRecurringSourceTaskId(task, rawId = '') {
        if (!__tmIsTaskDetailRecurringInstance(task, rawId)) return '';
        const fallbackId = String(task?.id || rawId || '').trim();
        try {
            if (typeof __tmResolveRecurringInstanceSourceTaskId === 'function') {
                const resolved = String(__tmResolveRecurringInstanceSourceTaskId(fallbackId, task) || '').trim();
                if (resolved) return resolved;
            }
        } catch (e) {}
        const fromTask = String(task?.sourceTaskId || task?.recurringSourceTaskId || '').trim();
        if (fromTask) return fromTask;
        const match = fallbackId.match(/^repeatinst:([^:]+):/);
        return match ? String(match[1] || '').trim() : '';
    }

    function __tmDestroyTaskDetailNoteViewForRoot(root, reason = 'manual') {
        if (!(root instanceof HTMLElement)) return false;
        let destroyed = false;
        try {
            const destroy = root.__tmTaskDetailDestroyNoteView;
            const flush = root.__tmTaskDetailFlushNoteView;
            if (typeof flush === 'function') {
                try { Promise.resolve(flush(reason)).catch(() => null); } catch (e) {}
            }
            if (typeof destroy === 'function') {
                destroy(reason);
                destroyed = true;
            }
        } catch (e) {}
        try { delete root.__tmTaskDetailDestroyNoteView; } catch (e) {}
        try { delete root.__tmTaskDetailNoteActive; } catch (e) {}
        try { delete root.__tmTaskDetailNoteBlockId; } catch (e) {}
        try { root.removeAttribute('data-tm-detail-view'); } catch (e) {}
        return destroyed;
    }

    function __tmIsTaskDetailNoteViewActive(root, expectedTaskId = '') {
        if (!(root instanceof HTMLElement)) return false;
        try {
            if (root.__tmTaskDetailNoteActive !== true && root.getAttribute('data-tm-detail-view') !== 'note') return false;
            if (!root.querySelector?.('[data-tm-detail-note-mount]')) return false;
            const currentId = String(root.__tmTaskDetailTaskId || root.dataset?.tmDetailTaskId || root.__tmTaskDetailTask?.id || '').trim();
            const expectedId = String(expectedTaskId || '').trim();
            if (expectedId && currentId && !__tmAreTaskDetailIdsEquivalent(currentId, expectedId)) return false;
            return true;
        } catch (e) {
            return false;
        }
    }

    function __tmKeepTaskDetailNoteViewDuringRefresh(root, task, taskId = '') {
        if (!__tmIsTaskDetailNoteViewActive(root, taskId)) return false;
        const nextTask = (task && typeof task === 'object') ? task : null;
        const prevLocationSignature = String(root.__tmTaskDetailLocationSignature || '').trim();
        const nextLocationSignature = __tmBuildTaskDetailLocationSignature(nextTask);
        if (nextLocationSignature && (!prevLocationSignature || prevLocationSignature !== nextLocationSignature)) return false;
        try {
            if (nextTask) root.__tmTaskDetailTask = nextTask;
        } catch (e) {}
        try { if (nextTask) __tmRememberTaskDetailLocationSignature(root, nextTask); } catch (e) {}
        const tid = String(taskId || nextTask?.id || root.__tmTaskDetailTaskId || root.dataset?.tmDetailTaskId || '').trim();
        if (tid) {
            try { root.__tmTaskDetailTaskId = tid; } catch (e) {}
            try { root.dataset.tmDetailTaskId = tid; } catch (e) {}
        }
        try {

        } catch (e) {}
        return true;
    }

    function __tmGetTaskDetailNoteViewScope(scope = '') {
        const raw = String(scope || '').trim();
        if (raw === 'kanban' || raw === 'kanban-detail' || raw === 'kanban-detail-float') return 'kanban';
        return 'sheet';
    }

    function __tmGetTaskDetailNoteViewScopeForRoot(root, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.floating === true) return 'kanban';
        try {
            if (root instanceof Element && String(root.id || '').trim() === 'tmKanbanDetailPanel') return 'kanban';
        } catch (e) {}
        return 'sheet';
    }

    function __tmGetTaskDetailNoteViewState(scope = '', taskId = '') {
        const noteState = (state?.taskDetailNoteView && typeof state.taskDetailNoteView === 'object')
            ? state.taskDetailNoteView
            : null;
        if (!noteState || String(noteState.mode || '').trim() !== 'note') return null;
        const expectedScope = scope ? __tmGetTaskDetailNoteViewScope(scope) : '';
        if (expectedScope && __tmGetTaskDetailNoteViewScope(noteState.scope) !== expectedScope) return null;
        const expectedId = String(taskId || '').trim();
        const storedId = String(noteState.taskId || '').trim();
        if (expectedId && storedId && !__tmAreTaskDetailIdsEquivalent(storedId, expectedId)) return null;
        return noteState;
    }

    function __tmSetTaskDetailNoteViewState(scope, task, blockId = '', options = {}) {
        const item = (task && typeof task === 'object') ? task : null;
        const tid = String(item?.id || options?.taskId || '').trim();
        const bid = String(blockId || __tmGetTaskDetailBlockId(item) || options?.blockId || '').trim();
        if (!tid || !bid) return false;
        state.taskDetailNoteView = {
            mode: 'note',
            scope: __tmGetTaskDetailNoteViewScope(scope),
            taskId: tid,
            blockId: bid,
            rootId: String(__tmGetTaskDetailRootId(item) || options?.rootId || '').trim(),
            updatedAt: Date.now(),
        };
        return true;
    }

    function __tmClearTaskDetailNoteViewState(scope = '', taskId = '', reason = '') {
        const noteState = __tmGetTaskDetailNoteViewState(scope, taskId);
        if (!noteState) return false;
        try {

        } catch (e) {}
        try { delete state.taskDetailNoteView; } catch (e) { state.taskDetailNoteView = null; }
        return true;
    }

    function __tmShouldRenderTaskDetailNoteView(scope, task) {
        const item = (task && typeof task === 'object') ? task : null;
        const tid = String(item?.id || '').trim();
        if (!item || !tid) return false;
        const noteState = __tmGetTaskDetailNoteViewState(scope, tid);
        if (!noteState) return false;
        const blockId = String(__tmGetTaskDetailBlockId(item) || noteState.blockId || '').trim();
        return !!blockId;
    }

    function __tmResolveTaskDetailEventElement(target) {
        if (target instanceof Element) return target;
        try {
            if (target?.parentElement instanceof Element) return target.parentElement;
        } catch (e) {}
        return null;
    }

    function __tmIsTaskDetailNoteViewLocalEventTarget(target) {
        const node = __tmResolveTaskDetailEventElement(target);
        if (!(node instanceof Element)) return false;
        try {
            return !!node.closest('[data-tm-detail-note-view],[data-tm-detail-note-mount],.tm-task-detail-note-view,.tm-task-detail-note-mount');
        } catch (e) {
            return false;
        }
    }

    function __tmIsTaskDetailNoteViewEventTarget(target) {
        const node = __tmResolveTaskDetailEventElement(target);
        if (!(node instanceof Element)) return false;
        try {
            if (__tmIsTaskDetailNoteViewLocalEventTarget(node)) return true;
            if (node.closest('.protyle,.protyle-content,.protyle-wysiwyg,.protyle-action,.protyle-attr,.protyle-gutter,.protyle-gutters,.protyle-toolbar,.protyle-util,.protyle-hint,.protyle-select,.protyle-menu,.protyle-icons,.protyle-scroll,.protyle-breadcrumb,.block__popover,.b3-menu,.b3-dialog')) return true;
        } catch (e) {}
        return false;
    }

    function __tmAreTaskDetailIdsEquivalent(left, right) {
        const a = String(left || '').trim();
        const b = String(right || '').trim();
        if (!a || !b) return false;
        if (a === b) return true;
        try {
            if (typeof __tmResolveOptimisticTaskId === 'function') {
                const ra = String(__tmResolveOptimisticTaskId(a) || a).trim();
                const rb = String(__tmResolveOptimisticTaskId(b) || b).trim();
                if (ra && rb && ra === rb) return true;
            }
        } catch (e) {}
        return false;
    }

    function __tmResolveTaskDetailEffectiveId(taskId) {
        const rawId = String(taskId || '').trim();
        if (!rawId) return '';
        try {
            if (typeof __tmResolveOptimisticTaskId === 'function') {
                const resolvedId = String(__tmResolveOptimisticTaskId(rawId) || rawId).trim();
                if (resolvedId) return resolvedId;
            }
        } catch (e) {}
        return rawId;
    }

    function __tmIsTaskDetailWhiteboardSnapshotTask(task) {
        return !!(task && typeof task === 'object' && (task.__tmWhiteboardSnapshot === true || task.__tmGhost === true));
    }

    function __tmIsTaskDetailPlaceholderTitle(value) {
        const text = String(value || '').trim();
        return !text || text === '(无内容)' || text === '无内容';
    }

    function __tmBuildTaskDetailWhiteboardSnapshotTask(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return null;
        let snap = null;
        try {
            snap = typeof __tmGetWhiteboardCardSnapshot === 'function'
                ? __tmGetWhiteboardCardSnapshot(id)
                : null;
        } catch (e) {
            snap = null;
        }
        if (!(snap && typeof snap === 'object')) {
            try { snap = WhiteboardStore.getTask(id); } catch (e) { snap = null; }
        }
        if (!(snap && typeof snap === 'object')) return null;
        const docId = String(snap.docId || '').trim();
        const content = String(snap.content || '').trim();
        if (!docId || !content) return null;
        const doc = (Array.isArray(state.taskTree) ? state.taskTree : [])
            .find((item) => String(item?.id || '').trim() === docId);
        const docName = String(doc?.name || '').trim() || __tmT("kernel.untitledDocument");
        const done = !!snap.done;
        return {
            id,
            markdown: `- [${done ? 'x' : ' '}] ${content}`,
            raw_content: content,
            content,
            done,
            root_id: docId,
            docId,
            doc_name: docName,
            docName,
            parentTaskId: String(snap.parentTaskId || '').trim(),
            parent_task_id: String(snap.parentTaskId || '').trim(),
            h2: String(snap.h2 || '').trim(),
            h2Name: String(snap.h2 || '').trim(),
            h2Id: String(snap.h2Id || '').trim(),
            h2Path: String(snap.h2Path || '').trim(),
            h2Sort: Number(snap.h2Sort),
            h2Created: String(snap.h2Created || '').trim(),
            h2Rank: Number(snap.h2Rank),
            headingLevel: String(snap.headingLevel || SettingsStore?.data?.taskHeadingLevel || 'h2').trim() || 'h2',
            startDate: String(snap.startDate || '').trim(),
            start_date: String(snap.startDate || '').trim(),
            completionTime: String(snap.completionTime || '').trim(),
            completion_time: String(snap.completionTime || '').trim(),
            dateMode: snap.dateMode,
            snapshot: true,
            __tmGhost: true,
            __tmWhiteboardSnapshot: true,
        };
    }

    function __tmPreferWhiteboardSnapshotForPlaceholderTask(task, taskId, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.includeWhiteboard !== true || !(task && typeof task === 'object')) return task || null;
        if (!__tmIsTaskDetailPlaceholderTitle(task.content) || !__tmIsTaskDetailPlaceholderTitle(task.raw_content)) return task;
        const snapTask = __tmBuildTaskDetailWhiteboardSnapshotTask(taskId);
        return snapTask || task;
    }

    function __tmGetTaskDetailTaskById(taskId, options = {}) {
        const rawId = String(taskId || '').trim();
        if (!rawId) return null;
        const opts = (options && typeof options === 'object') ? options : {};
        const resolvedId = __tmResolveTaskDetailEffectiveId(rawId) || rawId;
        const aliases = Array.from(new Set([rawId, resolvedId].map((id) => String(id || '').trim()).filter(Boolean)));
        const mergeCalendarTask = (task, id) => {
            let calendarTask = null;
            try {
                const resolver = globalThis.__tmResolveCalendarCachedTaskForDetail;
                if (typeof resolver === 'function') calendarTask = resolver(id, { aliases });
            } catch (e) {
                calendarTask = null;
            }
            if (!(calendarTask && typeof calendarTask === 'object')) return task || null;
            if (!(task && typeof task === 'object')) return calendarTask;
            const currentChildren = Array.isArray(task.children) ? task.children : [];
            const calendarChildren = Array.isArray(calendarTask.children) ? calendarTask.children : [];
            if (__tmCountTaskDetailRawSubtasks(calendarTask) <= __tmCountTaskDetailRawSubtasks(task)) return task;
            return {
                ...calendarTask,
                ...task,
                children: calendarChildren,
            };
        };
        for (const id of aliases) {
            const projectedTask = (opts.includePending !== false
                ? globalThis.__tmTaskStore?.getProjected?.(id)
                : null);
            let structuralTask = globalThis.__tmTaskBoundary?.getTask?.(id, {
                includePending: opts.includePending !== false,
                preferPending: opts.preferPending !== false,
            }) || null;
            if (structuralTask && opts.includePending !== false) {
                structuralTask = globalThis.__tmTaskStore?.projectRead?.(structuralTask) || structuralTask;
            }
            let task = projectedTask && structuralTask
                ? (() => {
                    const merged = {
                    ...structuralTask,
                    ...projectedTask,
                    children: typeof __tmGetTaskDetailProjectedDirectChildren === 'function'
                        ? __tmGetTaskDetailProjectedDirectChildren(projectedTask, { structuralTask })
                        : (Array.isArray(structuralTask.children) ? structuralTask.children : projectedTask.children),
                    };
                    [
                        'root_id', 'docId', 'doc_name', 'docName',
                        'h2', 'h2Name', 'h2Id', 'h2Path', 'h2Sort', 'h2Created', 'h2Rank', 'headingLevel',
                        'parentTaskId', 'parent_task_id',
                    ].forEach((key) => {
                        if (Object.prototype.hasOwnProperty.call(structuralTask, key)) merged[key] = structuralTask[key];
                    });
                    const projectedDocId = String(projectedTask.root_id || projectedTask.docId || '').trim();
                    const structuralDocId = String(structuralTask.root_id || structuralTask.docId || '').trim();
                    const projectedDocName = String(projectedTask.docName || projectedTask.doc_name || '').trim();
                    if (projectedDocName && projectedDocId && projectedDocId === structuralDocId) {
                        // Cross-document commits update the projected task before
                        // stale document refreshes replace the structural mirror.
                        merged.doc_name = projectedDocName;
                        merged.docName = projectedDocName;
                    }
                    const structuralCustomFieldValues = structuralTask.customFieldValues
                        && typeof structuralTask.customFieldValues === 'object'
                        && !Array.isArray(structuralTask.customFieldValues)
                        ? structuralTask.customFieldValues
                        : {};
                    const projectedCustomFieldValues = projectedTask.customFieldValues
                        && typeof projectedTask.customFieldValues === 'object'
                        && !Array.isArray(projectedTask.customFieldValues)
                        ? projectedTask.customFieldValues
                        : {};
                    const projectedLoadedAllCustomFields = projectedTask.__tmLoadedAllCustomFields === true;
                    const projectedLoadedCustomFieldIds = Array.isArray(projectedTask.__tmLoadedCustomFieldIds)
                        ? Array.from(new Set(projectedTask.__tmLoadedCustomFieldIds.map((fieldId) => String(fieldId || '').trim()).filter(Boolean)))
                        : [];
                    const mergedCustomFieldValues = projectedLoadedAllCustomFields
                        ? { ...projectedCustomFieldValues }
                        : { ...structuralCustomFieldValues, ...projectedCustomFieldValues };
                    if (!projectedLoadedAllCustomFields && projectedLoadedCustomFieldIds.length > 0) {
                        projectedLoadedCustomFieldIds.forEach((fieldId) => {
                            if (Object.prototype.hasOwnProperty.call(projectedCustomFieldValues, fieldId)) return;
                            delete mergedCustomFieldValues[fieldId];
                        });
                    }
                    if (Object.keys(mergedCustomFieldValues).length > 0 || projectedLoadedAllCustomFields || projectedLoadedCustomFieldIds.length > 0) {
                        merged.customFieldValues = mergedCustomFieldValues;
                    }
                    const structuralRawCustomFieldValues = structuralTask.__customFieldRawValues
                        && typeof structuralTask.__customFieldRawValues === 'object'
                        && !Array.isArray(structuralTask.__customFieldRawValues)
                        ? structuralTask.__customFieldRawValues
                        : {};
                    const projectedRawCustomFieldValues = projectedTask.__customFieldRawValues
                        && typeof projectedTask.__customFieldRawValues === 'object'
                        && !Array.isArray(projectedTask.__customFieldRawValues)
                        ? projectedTask.__customFieldRawValues
                        : {};
                    const mergedRawCustomFieldValues = projectedLoadedAllCustomFields
                        ? { ...projectedRawCustomFieldValues }
                        : { ...structuralRawCustomFieldValues, ...projectedRawCustomFieldValues };
                    if (!projectedLoadedAllCustomFields && projectedLoadedCustomFieldIds.length > 0) {
                        projectedLoadedCustomFieldIds.forEach((fieldId) => {
                            if (Object.prototype.hasOwnProperty.call(projectedRawCustomFieldValues, fieldId)) return;
                            delete mergedRawCustomFieldValues[fieldId];
                        });
                    }
                    if (Object.keys(mergedRawCustomFieldValues).length > 0 || projectedLoadedAllCustomFields || projectedLoadedCustomFieldIds.length > 0) {
                        merged.__customFieldRawValues = mergedRawCustomFieldValues;
                    }
                    return merged;
                })()
                : (projectedTask || structuralTask);
            if (task && typeof task === 'object') {
                return mergeCalendarTask(__tmPreferWhiteboardSnapshotForPlaceholderTask(task, id, opts), id);
            }
        }
        for (const id of aliases) {
            const task = mergeCalendarTask(null, id);
            if (task && typeof task === 'object') return __tmPreferWhiteboardSnapshotForPlaceholderTask(task, id, opts);
        }
        if (opts.includeWhiteboard === true) {
            for (const id of aliases) {
                try {
                    const task = __tmPreferWhiteboardSnapshotForPlaceholderTask(__tmTaskStateKernel.getTask(id) || null, id, opts);
                    if (task && typeof task === 'object') return mergeCalendarTask(task, id);
                } catch (e) {}
                try {
                    const task = __tmBuildTaskDetailWhiteboardSnapshotTask(id);
                    if (task && typeof task === 'object') return task;
                } catch (e) {}
            }
        }
        return null;
    }

    function __tmGetChecklistDetailTaskById(taskId, options = {}) {
        const rawId = String(taskId || '').trim();
        if (!rawId) return null;
        const projectDirectTask = (directTask) => {
            // Keep hydrated editor fields from the boundary, while applying the
            // latest queued move over receipts for an earlier document choice.
            const task = options?.includePending !== false
                ? (globalThis.__tmTaskStore?.projectRead?.(directTask) || directTask)
                : directTask;
            const docName = __tmGetTaskDetailLocationDocName(task);
            return docName ? { ...task, docName, doc_name: docName } : task;
        };
        try {
            const directTask = globalThis.__tmTaskBoundary?.getTask?.(rawId) || null;
            if (directTask && typeof directTask === 'object') return projectDirectTask(directTask);
        } catch (e) {}
        try {
            const resolvedId = __tmResolveTaskDetailEffectiveId(rawId);
            if (resolvedId && resolvedId !== rawId) {
                const directTask = globalThis.__tmTaskBoundary?.getTask?.(resolvedId) || null;
                if (directTask && typeof directTask === 'object') return projectDirectTask(directTask);
            }
        } catch (e) {}
        try {
            return __tmGetTaskDetailTaskById(rawId, options) || null;
        } catch (e) {
            return null;
        }
    }

    try { globalThis.__tmGetChecklistDetailTaskById = __tmGetChecklistDetailTaskById; } catch (e) {}

    function __tmGetTaskDetailProjectedDirectChildren(taskLike, options = {}) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!task) return [];
        const projectedChildrenArrays = __tmGetTaskDetailProjectedDirectChildren.__tmProjectedChildrenArrays
            || (__tmGetTaskDetailProjectedDirectChildren.__tmProjectedChildrenArrays = new WeakSet());
        if (Array.isArray(task.children) && projectedChildrenArrays.has(task.children)) return task.children;
        const opts = (options && typeof options === 'object') ? options : {};
        const taskStore = globalThis.__tmTaskStore;
        const normalizeTaskId = (value) => {
            const rawId = String(value || '').trim();
            if (!rawId) return '';
            try {
                const resolved = String(taskStore?.resolveId?.(rawId) || '').trim();
                if (resolved) return resolved;
            } catch (e) {}
            try {
                const resolved = String(__tmResolveTaskDetailEffectiveId(rawId) || '').trim();
                if (resolved) return resolved;
            } catch (e) {}
            return rawId;
        };
        const taskId = normalizeTaskId(task.id || task.blockId);
        if (!taskId) return [];
        const findStructuralTask = () => {
            const walk = (items) => {
                for (const item of (Array.isArray(items) ? items : [])) {
                    if (!(item && typeof item === 'object')) continue;
                    if (normalizeTaskId(item.id || item.blockId) === taskId) return item;
                    const nested = walk(item.children);
                    if (nested) return nested;
                }
                return null;
            };
            for (const doc of (Array.isArray(state.taskTree) ? state.taskTree : [])) {
                const found = walk(doc?.tasks);
                if (found) return found;
            }
            return null;
        };
        let structuralTask = (opts.structuralTask && typeof opts.structuralTask === 'object')
            ? opts.structuralTask
            : null;
        if (!structuralTask) {
            try {
                structuralTask = globalThis.__tmTaskBoundary?.getTask?.(taskId, {
                    includePending: true,
                    preferPending: true,
                }) || null;
            } catch (e) {}
        }
        if (!structuralTask || !Array.isArray(structuralTask.children)) {
            structuralTask = findStructuralTask() || structuralTask || task;
        }
        let pendingOverlays = null;
        const canUseStructuralFastPath = (() => {
            try {
                if (typeof taskStore?.listPendingOverlays !== 'function') return false;
                pendingOverlays = taskStore.listPendingOverlays() || [];
                if (pendingOverlays.length > 0) return false;
                const pendingMap = taskStore?.getPendingMap?.() || state.pendingInsertedTasks;
                return !Object.keys((pendingMap && typeof pendingMap === 'object') ? pendingMap : {}).length;
            } catch (e) {
                return false;
            }
        })();
        if (canUseStructuralFastPath) {
            const emittedIds = new Set([taskId]);
            const projectStructuralChildren = (parent) => {
                const parentId = normalizeTaskId(parent?.id || parent?.blockId);
                const children = [];
                (Array.isArray(parent?.children) ? parent.children : []).forEach((structuralChild) => {
                    if (!(structuralChild && typeof structuralChild === 'object')) return;
                    const childId = normalizeTaskId(structuralChild.id || structuralChild.blockId);
                    if (!childId || emittedIds.has(childId)) return;
                    let projectedChild = structuralChild;
                    try { projectedChild = taskStore?.getProjected?.(childId) || structuralChild; } catch (e) {}
                    const projectedParentId = normalizeTaskId(projectedChild?.parentTaskId || projectedChild?.parent_task_id) || parentId;
                    if (projectedParentId !== parentId) return;
                    emittedIds.add(childId);
                    const child = { ...structuralChild, ...projectedChild };
                    child.children = projectStructuralChildren(structuralChild);
                    children.push(child);
                });
                projectedChildrenArrays.add(children);
                return children;
            };
            return projectStructuralChildren(structuralTask);
        }

        const structuralById = new Map();
        const structuralChildrenByParent = new Map();
        const structuralParentByChild = new Map();
        const structuralOrder = [];
        const indexedStructuralIds = new Set();
        const indexStructuralTree = (parent) => {
            const parentId = normalizeTaskId(parent?.id || parent?.blockId);
            if (!parentId || indexedStructuralIds.has(parentId)) return;
            indexedStructuralIds.add(parentId);
            structuralById.set(parentId, parent);
            const orderedChildren = [];
            (Array.isArray(parent?.children) ? parent.children : []).forEach((child) => {
                if (!(child && typeof child === 'object')) return;
                const childId = normalizeTaskId(child.id || child.blockId);
                if (!childId || childId === parentId || structuralParentByChild.has(childId)) return;
                structuralParentByChild.set(childId, parentId);
                structuralById.set(childId, child);
                orderedChildren.push(child);
                structuralOrder.push(child);
                indexStructuralTree(child);
            });
            structuralChildrenByParent.set(parentId, orderedChildren);
        };
        indexStructuralTree(structuralTask);

        const candidates = [];
        const candidateIds = new Set();
        const appendCandidate = (candidate) => {
            if (!(candidate && typeof candidate === 'object')) return;
            const childId = normalizeTaskId(candidate.id || candidate.blockId);
            if (!childId || childId === taskId || candidateIds.has(childId)) return;
            candidateIds.add(childId);
            candidates.push(candidate);
        };
        structuralOrder.forEach(appendCandidate);
        const readTaskList = (listMethod, mapMethod, fallbackMap) => {
            try {
                const list = taskStore?.[listMethod]?.();
                if (Array.isArray(list)) return list;
            } catch (e) {}
            let taskMap = null;
            try { taskMap = taskStore?.[mapMethod]?.() || null; } catch (e) {}
            if (!(taskMap && typeof taskMap === 'object')) taskMap = fallbackMap;
            return Object.values((taskMap && typeof taskMap === 'object') ? taskMap : {});
        };
        readTaskList('listFlat', 'getFlatMap', state.flatTasks).forEach(appendCandidate);
        const pendingCandidates = readTaskList('listPending', 'getPendingMap', state.pendingInsertedTasks);
        pendingCandidates.forEach(appendCandidate);

        const projectedById = new Map();
        const projectedParentById = new Map();
        const hasProjectionReader = typeof taskStore?.getProjected === 'function';
        const earlyProjected = new Map();
        let projectionScopeIds = null;
        if (Array.isArray(pendingOverlays) && hasProjectionReader) {
            // Build a cheap parent index first. Only overlays/pending inserts can
            // differ from the local placement; do not clone every unrelated task
            // merely because a single create or move is waiting for confirmation.
            const changedIds = new Set(pendingCandidates.map((item) => normalizeTaskId(item?.id || item?.blockId)));
            pendingOverlays.forEach((entry) => {
                (Array.isArray(entry?.taskIds) ? entry.taskIds : []).forEach((id) => changedIds.add(normalizeTaskId(id)));
            });
            try {
                (taskStore.listPendingStructural?.() || []).forEach((entry) => changedIds.add(normalizeTaskId(entry?.taskId)));
            } catch (e) {}
            changedIds.forEach((id) => {
                if (!id || !candidateIds.has(id)) return;
                try { earlyProjected.set(id, taskStore.getProjected(id)); } catch (e) { earlyProjected.set(id, null); }
            });
            const candidateChildren = new Map();
            candidates.forEach((candidate) => {
                const id = normalizeTaskId(candidate.id || candidate.blockId);
                const projected = earlyProjected.has(id) ? earlyProjected.get(id) : candidate;
                if (!(projected && typeof projected === 'object')) return;
                const parentId = normalizeTaskId(projected.parentTaskId || projected.parent_task_id)
                    || structuralParentByChild.get(id) || '';
                if (!parentId || parentId === id) return;
                if (!candidateChildren.has(parentId)) candidateChildren.set(parentId, []);
                candidateChildren.get(parentId).push(id);
            });
            projectionScopeIds = new Set([taskId]);
            const queue = [taskId];
            for (let index = 0; index < queue.length; index++) {
                (candidateChildren.get(queue[index]) || []).forEach((id) => {
                    if (projectionScopeIds.has(id)) return;
                    projectionScopeIds.add(id);
                    queue.push(id);
                });
            }
        }
        candidates.forEach((candidate) => {
            const childId = normalizeTaskId(candidate.id || candidate.blockId);
            if (!childId || (projectionScopeIds && !projectionScopeIds.has(childId))) return;
            let projected = candidate;
            if (hasProjectionReader) {
                try { projected = earlyProjected.has(childId) ? earlyProjected.get(childId) : taskStore.getProjected(childId); } catch (e) { projected = null; }
                if (!(projected && typeof projected === 'object')) return;
            }
            const structuralChild = structuralById.get(childId);
            const child = structuralChild
                ? { ...structuralChild, ...projected }
                : { ...projected };
            const parentId = normalizeTaskId(child.parentTaskId || child.parent_task_id)
                || structuralParentByChild.get(childId)
                || '';
            if (!parentId || parentId === childId) return;
            projectedById.set(childId, child);
            projectedParentById.set(childId, parentId);
        });

        const extraChildrenByParent = new Map();
        candidates.forEach((candidate) => {
            const childId = normalizeTaskId(candidate.id || candidate.blockId);
            const parentId = projectedParentById.get(childId);
            if (!parentId) return;
            const structuralParentId = structuralParentByChild.get(childId) || '';
            if (structuralParentId && structuralParentId === parentId) return;
            if (!extraChildrenByParent.has(parentId)) extraChildrenByParent.set(parentId, []);
            extraChildrenByParent.get(parentId).push(childId);
        });

        const emittedIds = new Set([taskId]);
        const buildChildren = (parentId) => {
            const normalizedParentId = normalizeTaskId(parentId);
            const children = [];
            const appendChild = (childId) => {
                const normalizedChildId = normalizeTaskId(childId);
                if (!normalizedChildId || emittedIds.has(normalizedChildId)) return;
                if (projectedParentById.get(normalizedChildId) !== normalizedParentId) return;
                const projectedChild = projectedById.get(normalizedChildId);
                if (!(projectedChild && typeof projectedChild === 'object')) return;
                emittedIds.add(normalizedChildId);
                const child = { ...projectedChild };
                child.children = buildChildren(normalizedChildId);
                children.push(child);
            };
            (structuralChildrenByParent.get(normalizedParentId) || []).forEach((child) => {
                appendChild(child?.id || child?.blockId);
            });
            (extraChildrenByParent.get(normalizedParentId) || []).forEach(appendChild);
            projectedChildrenArrays.add(children);
            return children;
        };
        return buildChildren(taskId);
    }

    function __tmResolveTaskDetailParentTaskId(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!task) return '';
        const rawTaskId = String(task.id || task.blockId || '').trim();
        const taskId = rawTaskId ? (__tmResolveTaskDetailEffectiveId(rawTaskId) || rawTaskId) : '';
        let parentTaskId = String(task.parentTaskId || task.parent_task_id || '').trim();
        if (!parentTaskId) return '';
        try {
            if (typeof __tmResolveOptimisticTaskId === 'function') {
                parentTaskId = String(__tmResolveOptimisticTaskId(parentTaskId) || parentTaskId).trim();
            }
        } catch (e) {}
        if (!parentTaskId || (taskId && parentTaskId === taskId)) return '';
        return parentTaskId;
    }

    function __tmGetTaskDetailParentTitlePresentation(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!task) return { html: '', text: '' };
        const fallback = String(task.content || task.raw_content || task.title || '').trim();
        const markdown = String(task.markdown || fallback).trim();
        if (!markdown && !fallback) return { html: '', text: '' };
        return API.getTaskTitlePresentation(markdown, fallback);
    }

    function __tmGetTaskDetailParentInfo(taskLike, options = {}) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!task) return null;
        const opts = (options && typeof options === 'object') ? options : {};
        const parentTaskId = __tmResolveTaskDetailParentTaskId(task);
        if (!parentTaskId) return null;
        const parentTask = __tmGetTaskDetailTaskById(parentTaskId, {
            includePending: opts.includePending !== false,
            preferPending: opts.preferPending !== false,
            includeWhiteboard: opts.includeWhiteboard !== false,
        });
        if (!(parentTask && typeof parentTask === 'object')) return null;
        const resolvedParentId = String(parentTask.id || parentTaskId || '').trim();
        const childId = String(task.id || task.blockId || '').trim();
        if (resolvedParentId && childId && resolvedParentId === childId) return null;
        const titlePresentation = __tmGetTaskDetailParentTitlePresentation(parentTask);
        if (!titlePresentation.text) return null;
        return {
            id: resolvedParentId || parentTaskId,
            task: parentTask,
            title: titlePresentation.text,
            titleHtml: titlePresentation.html,
        };
    }

    function __tmBuildTaskDetailParentLineHtml(taskLike) {
        const parentInfo = __tmGetTaskDetailParentInfo(taskLike, { includeWhiteboard: true });
        if (!parentInfo?.title) return '';
        const parentTaskId = String(parentInfo.id || '').trim();
        if (!parentTaskId) return '';
        const title = String(parentInfo.title || '').trim();
        const titleHtml = String(parentInfo.titleHtml || esc(title));
        const nameWeight = SettingsStore.data.parentTaskNameBoldEnabled === false ? '400' : '800';
        return `<button type="button" class="tm-task-detail-parent-line tm-kanban-parent-line" data-tm-detail-parent-task="${esc(parentTaskId)}" style="display:block;width:fit-content;max-width:100%;border:0;background:transparent;padding:0;font:inherit;font-size:12px;color:var(--tm-secondary-text);text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:6px;cursor:pointer;" title="${esc(title)}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.openParentTaskDetails", { title: title })}"><span>${__tmT("calendar.parentTask")}</span><span style="font-weight:${nameWeight};color:var(--card-foreground);">${titleHtml}</span></button>`;
    }

    async function __tmEnsureTaskDetailFieldAttrs(taskLike, options = {}) {
        const sourceTask = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!sourceTask) return taskLike || null;
        if (__tmIsTaskDetailWhiteboardSnapshotTask(sourceTask)) return sourceTask;
        const opts = (options && typeof options === 'object') ? options : {};
        const tid = String(opts.taskId || sourceTask.id || '').trim();
        const store = globalThis.__tmTaskStore;
        // Read into a detached, unprojected task. Queue values belong only to the UI.
        const task = (store?.hasPendingOverlay?.(tid) && store.getConfirmed(tid)) || { ...sourceTask };
        const shouldForce = opts.force === true;
        const hasCustomFieldDefs = opts.skipCustomFields !== true && typeof __tmGetCustomFieldDefs === 'function'
            && __tmGetCustomFieldDefs().length > 0;
        const customFieldsComplete = !hasCustomFieldDefs || task.__tmLoadedAllCustomFields === true;
        const before = { ...sourceTask };
        const getQueuedPatch = () => {
            try {
                if (!tid || typeof __tmBuildQueuedTaskFieldPatchMap !== 'function') return null;
                const patchMap = __tmBuildQueuedTaskFieldPatchMap({ statuses: ['queued', 'running'] });
                const patch = patchMap instanceof Map ? patchMap.get(tid) : null;
                return (patch && typeof patch === 'object' && !Array.isArray(patch) && Object.keys(patch).length)
                    ? patch
                    : null;
            } catch (e) {
                return null;
            }
        };
        const queuedPatch = getQueuedPatch();
        const hasQueuedPatch = !!queuedPatch;
        try {
            if (!shouldForce
                && !hasQueuedPatch
                && typeof __tmHasTaskAttachmentAttrSnapshot === 'function'
                && __tmHasTaskAttachmentAttrSnapshot(task)
                && customFieldsComplete) {
                return sourceTask;
            }
        } catch (e) {}
        const readToken = globalThis.__tmTaskStore?.captureRead?.([task.root_id || task.docId].filter(Boolean));
        const isCurrent = () => (!opts.isCurrent || opts.isCurrent())
            && (!readToken || globalThis.__tmTaskStore?.isReadCurrent?.(readToken) !== false);
        try {
            if (typeof __tmApplyTaskAttrHostOverrides === 'function') {
                await __tmApplyTaskAttrHostOverrides([task], {
                    preferExistingSelf: shouldForce ? false : true,
                    applyBlankSelfAttrs: shouldForce,
                    isCurrent,
                });
            }
        } catch (e) {}
        try {
            if (typeof __tmAttachCustomFieldAttrsToTasks === 'function'
                && hasCustomFieldDefs && isCurrent()) {
                const customFieldResult = await __tmAttachCustomFieldAttrsToTasks([task], {
                    forceFresh: shouldForce, isCurrent,
                });
                if (shouldForce && customFieldResult?.queryComplete === false && isCurrent()) {
                    await new Promise((resolve) => setTimeout(resolve, 120));
                    if (isCurrent()) await __tmAttachCustomFieldAttrsToTasks([task], {
                        forceFresh: true, isCurrent,
                    });
                }
            }
        } catch (e) {}
        if (!isCurrent()) {
            return globalThis.__tmTaskStore?.getProjected?.(tid)
                || globalThis.__tmTaskBoundary?.getTask?.(tid) || sourceTask;
        }
        const latestQueuedPatch = getQueuedPatch();
        const receipt = { ...task };
        normalizeTaskFields(receipt, task.doc_name || task.docName || __tmT("kernel.untitledDocument"), { receiptOnly: true });
        receipt.customFieldValues = { ...__tmGetTaskCustomFieldRawValues(receipt), ...receipt.customFieldValues };
        // Replay every protected field, including recurrence and dates, after
        // the asynchronous reads. The queue may have changed while awaiting them.
        try { __tmMergeLocalTaskPatchIntoTask(task); } catch (e) {}
        if (latestQueuedPatch) {
            try {
                if (typeof __tmApplyQueuedTaskFieldPatchToTask === 'function') {
                    __tmApplyQueuedTaskFieldPatchToTask(task, latestQueuedPatch);
                }
            } catch (e) {}
        }
        let resolvedTask = task;
        if (tid) {
            try {
                if (typeof __tmCacheTaskInState === 'function') {
                    resolvedTask = __tmCacheTaskInState(task, {
                        docNameFallback: task.doc_name || task.docName || __tmT("kernel.untitledDocument"),
                    }) || task;
                }
            } catch (e) {}
        }
        // Detail reads must advance the confirmed base as well as the mounted
        // task mirrors; subsequent renders project from that base.
        if (tid) {
            const patch = __tmBuildTaskBlockVisibleDomPatch(before, resolvedTask, { includeRepeat: true });
            // File metadata affects the same mounted cells as the path list.
            if ('attachmentMeta' in patch) patch.attachments = __tmGetTaskAttachmentPaths(resolvedTask);
            const changed = Object.keys(patch).length > 0;
            if (changed && typeof __tmEnsureTaskPriorityScore === 'function') __tmEnsureTaskPriorityScore(resolvedTask, { force: true });
            store?.acceptAuthoritative?.([receipt], { changedFieldTaskIds: changed ? new Set([tid]) : null });
            if (changed) {
                if (opts.fieldPatch) Object.assign(opts.fieldPatch, patch);
                try {
                    globalThis.__tmTaskSnapshotService?.schedulePersist?.({
                        changedDocIds: [resolvedTask.root_id || resolvedTask.docId].filter(Boolean),
                    });
                } catch (e) {}
                try {
                    __tmRefreshTaskFieldsAcrossViews(tid, patch, {
                        reason: String(opts.source || 'detail-field-attrs'), fallback: false, skipDetailPatch: true,
                    });
                } catch (e) {}
            }
        }
        return resolvedTask;
    }

    async function __tmEnsureTaskDetailAttachmentAttrs(taskLike, options = {}) {
        return await __tmEnsureTaskDetailFieldAttrs(taskLike, options);
    }

    const __tmTaskDetailFieldAttrHydrateMarks = new Map();

    function __tmScheduleTaskDetailFieldAttrHydration(taskId, taskLike, options = {}) {
        const tid = String(taskId || taskLike?.id || '').trim();
        if (!tid || typeof __tmEnsureTaskDetailFieldAttrs !== 'function') return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const source = String(opts.source || 'visible-detail-field-attrs').trim() || 'visible-detail-field-attrs';
        const mode = String(opts.mode || '').trim();
        // A late detail read must never repopulate the next group's flat task map.
        const token = state.openToken;
        const generation = state.__tmDocumentLoadGeneration;
        const isCurrent = () => token === state.openToken && generation === state.__tmDocumentLoadGeneration;
        const key = `${mode || 'detail'}:${tid}:${source}:${token}:${generation}`;
        const now = Date.now();
        const last = Number(__tmTaskDetailFieldAttrHydrateMarks.get(key) || 0);
        if (opts.force !== true && now - last < 2500) return false;
        __tmTaskDetailFieldAttrHydrateMarks.set(key, now);
        if (__tmTaskDetailFieldAttrHydrateMarks.size > 160) {
            const oldestKey = __tmTaskDetailFieldAttrHydrateMarks.keys().next().value;
            if (oldestKey !== undefined) __tmTaskDetailFieldAttrHydrateMarks.delete(oldestKey);
        }
        Promise.resolve().then(async () => {
            if (!isCurrent()) return;
            const task = (taskLike && typeof taskLike === 'object')
                ? taskLike
                : ((mode === 'checklist'
                    ? __tmGetChecklistDetailTaskById(tid, { includePending: true, preferPending: true, includeWhiteboard: true })
                    : __tmGetTaskDetailTaskById(tid, { includePending: true, preferPending: true, includeWhiteboard: true })) || null);
            if (!task) return;
            const fieldPatch = {};
            await __tmEnsureTaskDetailFieldAttrs(task, { taskId: tid, source, force: true, isCurrent, fieldPatch });
            if (!isCurrent() || !Object.keys(fieldPatch).length) return;
            const repeatChanged = ['repeatRule', 'repeatState', 'repeatHistory'].some(field => field in fieldPatch);
            const detailStillVisible = mode === 'kanban'
                ? __tmAreTaskDetailIdsEquivalent(state.kanbanDetailTaskId, tid)
                : __tmAreTaskDetailIdsEquivalent(state.detailTaskId, tid);
            if (!detailStillVisible) return;
            try {
                __tmRefreshVisibleTaskDetailForTask(tid, {
                    forceRebuild: repeatChanged,
                    patch: repeatChanged ? null : fieldPatch,
                    source: `${source}:hydrated`,
                });
            } catch (e) {}
        }).catch(() => null);
        return true;
    }

    function __tmShouldDismissTaskTimeHubEditor(popover, editorKey, target) {
        if (!(popover instanceof HTMLElement) || !(target instanceof Element)) return false;
        const activeEditor = String(editorKey || '').trim();
        if (!activeEditor || !popover.contains(target)) return false;
        const editorPanel = target.closest('[data-tm-time-hub-editor-panel]');
        if (editorPanel instanceof Element && popover.contains(editorPanel)) return false;
        const activeCard = target.closest('[data-tm-time-hub-card]');
        if (activeCard instanceof Element && popover.contains(activeCard)) {
            return String(activeCard.getAttribute('data-tm-time-hub-card') || '').trim() !== activeEditor;
        }
        return true;
    }

    function __tmGetStableTaskTimeHubAnchorRect(element, fallbackRect = null) {
        if (!(element instanceof HTMLElement)) return fallbackRect;
        let rect = null;
        try { rect = element.getBoundingClientRect(); } catch (e) { return fallbackRect; }
        const usable = element.isConnected && rect && (
            rect.width > 0 ||
            rect.height > 0 ||
            rect.left !== 0 ||
            rect.top !== 0 ||
            rect.right !== 0 ||
            rect.bottom !== 0
        );
        if (!usable) return fallbackRect;
        return {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
        };
    }

    function __tmGetTaskTimeHubViewport() {
        const docEl = document.documentElement;
        const vv = window.visualViewport;
        const left = Number.isFinite(Number(vv?.offsetLeft)) ? Number(vv.offsetLeft) : 0;
        const top = Number.isFinite(Number(vv?.offsetTop)) ? Number(vv.offsetTop) : 0;
        const width = Math.max(240, Math.round(Number(vv?.width) || docEl?.clientWidth || window.innerWidth || 0));
        const height = Math.max(240, Math.round(Number(vv?.height) || docEl?.clientHeight || window.innerHeight || 0));
        return {
            left,
            top,
            width,
            height,
            right: left + width,
            bottom: top + height,
        };
    }

    function __tmPositionTaskTimeHubPopover(popover, anchorRect, options = {}) {
        if (!(popover instanceof HTMLElement) || !anchorRect) return;
        if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) {
            popover.style.width = '';
            popover.style.left = '';
            popover.style.top = '';
            popover.style.maxHeight = '';
            return;
        }
        const viewport = __tmGetTaskTimeHubViewport();
        const margin = Math.max(6, Number(options.margin) || 8);
        const gap = Math.max(4, Number(options.gap) || 8);
        const maxWidth = Math.max(220, Number(options.maxWidth) || 286);
        const minWidth = Math.max(180, Number(options.minWidth) || 260);
        const availableWidth = Math.max(180, Math.round(viewport.width - margin * 2));
        const targetWidth = Math.round(Math.min(maxWidth, Math.max(minWidth, availableWidth)));
        popover.style.width = `${targetWidth}px`;
        popover.style.maxHeight = '';

        const popRect = popover.getBoundingClientRect();
        const popWidth = Math.max(180, Math.round(popRect.width || targetWidth));
        const availableHeight = Math.max(180, Math.round(viewport.height - margin * 2));
        const heightForPlacement = Math.max(1, Math.round(popRect.height || Math.min(520, availableHeight)));
        const leftMin = Math.round(viewport.left + margin);
        const leftMax = Math.round(viewport.right - margin - popWidth);
        const placement = String(options.placement || '').trim();
        if (placement === 'right') {
            let left = Math.round(anchorRect.right + gap);
            if (left + popWidth > viewport.right - margin) {
                left = Math.round(anchorRect.left - popWidth - gap);
            }
            left = Math.max(leftMin, Math.min(left, Math.max(leftMin, leftMax)));
            const topMin = Math.round(viewport.top + margin);
            const topMax = Math.round(viewport.bottom - margin - Math.min(heightForPlacement, availableHeight));
            let top = Math.round(anchorRect.top);
            top = Math.max(topMin, Math.min(top, Math.max(topMin, topMax)));
            const maxHeight = Math.max(180, Math.round(viewport.bottom - margin - top));
            popover.style.left = `${left}px`;
            popover.style.top = `${top}px`;
            popover.style.maxHeight = `${Math.min(maxHeight, availableHeight)}px`;
            return;
        }
        let left = Math.round(anchorRect.left + (anchorRect.width || 0) / 2 - popWidth / 2);
        left = Math.max(leftMin, Math.min(left, Math.max(leftMin, leftMax)));

        const topMin = Math.round(viewport.top + margin);
        const topMax = Math.round(viewport.bottom - margin - Math.min(heightForPlacement, availableHeight));
        const belowTop = Math.round(anchorRect.bottom + gap);
        const aboveTop = Math.round(anchorRect.top - heightForPlacement - gap);
        const belowSpace = Math.round(viewport.bottom - margin - belowTop);
        const aboveSpace = Math.round(anchorRect.top - gap - topMin);
        let top;
        if (heightForPlacement <= belowSpace) {
            top = belowTop;
        } else if (heightForPlacement <= aboveSpace) {
            top = aboveTop;
        } else {
            top = Math.max(topMin, Math.min(belowTop, Math.max(topMin, topMax)));
        }

        const maxHeight = Math.max(180, Math.round(viewport.bottom - margin - top));
        popover.style.left = `${left}px`;
        popover.style.top = `${top}px`;
        popover.style.maxHeight = `${Math.min(maxHeight, availableHeight)}px`;
    }

    function __tmFormatTaskDetailShortDate(value, emptyText = __tmT("common.notSet")) {
        const key = __tmNormalizeDateOnly(value);
        if (!key) return emptyText;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
        if (!m) return key;
        const year = Number(m[1]);
        const now = new Date();
        return year === now.getFullYear()
            ? __tmT("date.monthDayNumbers", { value1: Number(m[2]), value2: Number(m[3]) })
            : key;
    }

    function __tmFormatTaskDetailReminderText(taskLike, snapshot) {
        const text = String(snapshot?.displayText || '').trim();
        const reminder = snapshot?.reminder;
        if (!text || !reminder || __tmGetReminderRepeatMode(reminder) !== __TM_REMINDER_REPEAT_MODE_FOLLOW_TASK) return text;
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const completionDate = __tmNormalizeDateOnly(task.completionTime ?? task.completion_time ?? '');
        const reminderDate = __tmNormalizeDateOnly(snapshot?.displayAt || '');
        const displayAt = snapshot?.displayAt instanceof Date ? snapshot.displayAt : new Date(snapshot?.displayAt || '');
        if (!completionDate || reminderDate !== completionDate || Number.isNaN(displayAt.getTime())) return text;
        const pad = (value) => String(value).padStart(2, '0');
        return `${pad(displayAt.getHours())}:${pad(displayAt.getMinutes())}`;
    }

    function __tmGetTaskTimeHubCalendarFirstDay() {
        try {
            return Number(SettingsStore?.data?.calendarFirstDay) === 0 ? 0 : 1;
        } catch (e) {
            return 1;
        }
    }

    function __tmGetTaskTimeHubWeekdayLabels(firstDay = __tmGetTaskTimeHubCalendarFirstDay()) {
        const labels = [__tmT('date.weekday.short.0'), __tmT('date.weekday.short.1'), __tmT('date.weekday.short.2'), __tmT('date.weekday.short.3'), __tmT('date.weekday.short.4'), __tmT('date.weekday.short.5'), __tmT('date.weekday.short.6')];
        const start = Number(firstDay) === 0 ? 0 : 1;
        return labels.slice(start).concat(labels.slice(0, start));
    }

    function __tmGetTaskTimeHubMonthGridStart(month, firstDay = __tmGetTaskTimeHubCalendarFirstDay()) {
        const first = new Date(month.getFullYear(), month.getMonth(), 1, 12, 0, 0, 0);
        const gridStart = new Date(first.getTime());
        const offset = (first.getDay() - (Number(firstDay) === 0 ? 0 : 1) + 7) % 7;
        gridStart.setDate(first.getDate() - offset);
        return gridStart;
    }

    function __tmNormalizeTaskTimeHubTitle(value, fallback = __tmT("kernel.task")) {
        const backup = String(fallback || '').trim() || __tmT("kernel.task");
        return API.getTaskTitlePresentation(value, backup).text || backup;
    }

    function __tmGetTaskDetailTimeHubParts(task, options = {}) {
        const source = (task && typeof task === 'object') ? task : {};
        const opts = (options && typeof options === 'object') ? options : {};
        const startValue = __tmNormalizeDateOnly(opts.startDate ?? source.startDate ?? source.start_date ?? '');
        const endValue = __tmNormalizeDateOnly(opts.completionTime ?? source.completionTime ?? source.completion_time ?? '');
        const reminderText = String(opts.reminderText || '').trim();
        const hasReminder = opts.hasReminder === true || !!reminderText;
        const scheduleText = String(opts.scheduleText || '').trim();
        let date = '';
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(source)) date = __tmFormatTaskCardDateValue(source);
        else if (endValue) date = __tmFormatTaskDetailShortDate(endValue);
        else if (startValue) date = __tmT("task.start", { value1: __tmFormatTaskDetailShortDate(startValue) });
        const reminder = hasReminder ? reminderText || __tmT("task.reminded") : '';
        return { date, extra: [scheduleText, reminder].filter(Boolean).join(' · ') };
    }

    function __tmTaskDetailTimeHubHasRepeat(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        return opts.hasRepeat === true || !!String(opts.repeatSummary || '').trim();
    }

    function __tmTaskDetailTimeHubHasValue(task, options = {}) {
        const { date, extra } = __tmGetTaskDetailTimeHubParts(task, options);
        return !!(date || extra) || __tmTaskDetailTimeHubHasRepeat(options);
    }

    function __tmGetTaskDetailTimeHubLabel(task, options = {}) {
        const { date, extra } = __tmGetTaskDetailTimeHubParts(task, options);
        const text = [date, extra].filter(Boolean).join(' · ');
        if (text) return text;
        return __tmTaskDetailTimeHubHasRepeat(options) ? __tmT("quickbar.repeat") : __tmT("kernel.dueDate");
    }

    function __tmBuildTaskDetailTimeHubFace(task, options = {}) {
        const { date, extra } = __tmGetTaskDetailTimeHubParts(task, options);
        const text = extra && globalThis.__tmIsTaskDateRollup?.(task)
            ? `${esc(date)}<span class="tm-task-detail-time-hub-extra">${date ? ' · ' : ''}${esc(extra)}</span>`
            : esc([date, extra].filter(Boolean).join(' · '));
        const icon = __tmRenderLucideIcon('calendar-check', 'tm-task-detail-core-chip__icon');
        const repeatIcon = __tmTaskDetailTimeHubHasRepeat(options)
            ? __tmRenderLucideIcon('repeat', 'tm-task-detail-core-chip__icon')
            : '';
        return `${icon}${text ? `<span class="tm-task-detail-core-chip__text">${text}</span>` : ''}${repeatIcon}`;
    }

    let __tmStandaloneTaskTimeHub = null;
    let __tmTimeHubRequestId = 0;

    function __tmRenderTaskTimeHubCheckinDateCardHtml(task) {
        const date = __tmGetTaskCheckinCurrentDate(task);
        const label = date === __tmNormalizeDateOnly(new Date()) ? __tmT("task.todaySCheckIn") : __tmT("task.nextCheckIn2");
        return `<div class="tm-task-time-hub__date-card tm-task-time-hub__checkin-card">
            <span>${date ? label : __tmT("task.checkInDates")}</span>
            <strong>${esc(date ? __tmFormatTaskDetailShortDate(date) : __tmT("task.scheduleEnded"))}</strong>
            <span>${__tmT("task.datesAreDeterminedByTheRepeatScheduleAdjustThem")}</span>
        </div>`;
    }

    function __tmRenderTaskTimeHubCheckinDayHtml(key, day, classes, checked, planned, today, readOnly = false) {
        const status = checked ? __tmT("task.checkedIn2") : (planned ? (key < today ? __tmT("task.notCheckedIn") : __tmT("task.plannedCheckIn")) : (key < today ? __tmT("task.canCatchUp") : (key === today ? __tmT("task.extraCheckInAvailable") : __tmT("task.noCheckInSchedule"))));
        const enabled = !readOnly && key <= today;
        const title = `${key} ${status}${enabled ? (checked ? __tmT("task.clickToUncheck") : __tmT("task.clickToCheckIn")) : ''}`;
        return `<button type="button" class="${classes} tm-task-time-hub__checkin-day${checked ? ' is-checkin-checked' : ''}" data-tm-checkin-date="${esc(key)}" title="${esc(title)}" aria-label="${esc(title)}" aria-pressed="${checked ? 'true' : 'false'}"${enabled ? '' : ' disabled'}>${day}${checked ? '<span class="tm-task-time-hub__checkin-mark" aria-hidden="true"></span>' : ''}</button>`;
    }

    function __tmRenderTaskRepeatPreview(task, allowSkip) {
        const rule = __tmGetTaskRepeatRule(task);
        if (!rule.enabled) return '';
        const today = __tmNormalizeDateOnly(new Date());
        // A past-due task advances one round at a time. Keep the calendar's range filter separate.
        const fromDateKey = rule.trigger === 'checkin' ? today : (task.completionTime || task.startDate || rule.anchorDate || today);
        const dates = __tmCollectTaskRepeatPreviewDates(task, { limit: 4, fromDateKey });
        const preview = dates.length ? `<div class="tm-task-time-hub__preview">
            <span>${__tmT('task.nextRepeat')}</span>
            <div>${dates.map(d => `<span>${esc(__tmFormatTaskDetailShortDate(d, d))}</span>`).join('')}</div>
        </div>` : '';
        if (!allowSkip || !task.id || task.readOnly || task.isRecurringInstance || task.isVirtual
            || task.repeatState?.pendingNativeDoneReset || task.done || __tmIsTaskDetailRecurringInstance(task, task.id)) return preview;
        const next = __tmPlanTaskRepeatSkip(task, rule);
        if (!next || (next.completionTime || next.startDate) >= today) return preview;
        const future = __tmPlanTaskRepeatSkip(task, rule, { after: today });
        if (!future) return preview;
        const date = future.completionTime || future.startDate;
        const label = __tmT('task.jumpToFuture', { date });
        return preview + `<button type="button" class="tm-btn tm-btn-secondary tm-task-time-hub__skip" data-tm-repeat-skip="${esc(date)}" data-after="${today}" data-round="${esc(__tmGetTaskOccurrenceId(task))}">${esc(label)}</button>`;
    }

    async function __tmApplyTimeHubRepeatAction(taskId, button) {
        const result = await window.tmSkipRecurringTaskOccurrence(taskId, {
            source: 'task-time-hub-skip', after: button.dataset.after, expectedDate: button.dataset.tmRepeatSkip,
            occurrenceId: button.dataset.round,
        });
        const message = __tmT('task.skippedToDate', { date: result.nextDue || result.nextStart });
        const latest = () => __tmUndoState.undoStack[__tmUndoState.undoStack.length - 1];
        const record = latest();
        if (record?.source === 'task-time-hub-skip' && record.patch?.repeatState?.occurrenceId === result.patch?.repeatState?.occurrenceId) {
            __tmShowActionHint(message, 'success', __tmT('quickbar.undo'), async () => {
                if (latest() !== record) return hint(__tmT('task.repeatChangedRefresh'), 'warning');
                await __tmUndoLastMutation();
            });
        } else hint(message, 'success');
        return result.patch;
    }

    async function __tmToggleTaskTimeHubCheckin(task, date) {
        const id = String(task?.id || '').trim();
        const current = globalThis.__tmTaskBoundary?.getTask?.(id) || task;
        await window.tmSetTaskCheckin(id, date, !__tmIsTaskCheckinChecked(current, date), { source: 'time-hub-checkin' });
        return globalThis.__tmTaskBoundary?.getTask?.(id) || await __tmResolveTaskForTimeHub(id, null) || current;
    }

    function __tmCloseStandaloneTaskTimeHub(reason = 'manual', options = {}) {
        // A close or replacement also cancels an open that is still reading attributes.
        __tmTimeHubRequestId++;
        const opts = (options && typeof options === 'object') ? options : {};
        const state0 = __tmStandaloneTaskTimeHub;
        if (!state0) return false;
        __tmStandaloneTaskTimeHub = null;
        try {
            if (typeof state0.onClose === 'function') {
                state0.onClose({
                    reason: String(reason || '').trim() || 'manual',
                    popover: state0.popover,
                    trigger: state0.trigger,
                });
            }
        } catch (e) {}
        try { state0.unstack?.(); } catch (e) {}
        try { state0.abort?.abort?.(); } catch (e) {}
        try { state0.trigger?.classList?.remove?.('is-open'); } catch (e) {}
        try { state0.trigger?.setAttribute?.('aria-expanded', 'false'); } catch (e) {}
        const popover = state0.popover;
        if (popover instanceof HTMLElement) {
            try { popover.style.pointerEvents = 'none'; } catch (e) {}
            try { popover.setAttribute('aria-hidden', 'true'); } catch (e) {}
            if (opts.immediate === true) {
                try { popover.remove(); } catch (e2) {}
            } else {
                try { __tmAnimatePopupOutAndRemove(popover, { duration: 110 }); } catch (e) {
                    try { popover.remove(); } catch (e2) {}
                }
            }
        }
        return true;
    }

    async function __tmResolveTaskForTimeHub(taskIdOrBlockId, taskLike = null, options = {}) {
        const requestedId = String(taskIdOrBlockId || taskLike?.id || taskLike?.blockId || '').trim();
        let task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        let resolvedId = requestedId;
        try {
            const optimisticResolvedId = typeof __tmResolveOptimisticTaskId === 'function'
                ? String(__tmResolveOptimisticTaskId(requestedId) || '').trim()
                : '';
            if (optimisticResolvedId) resolvedId = optimisticResolvedId;
        } catch (e) {}
        if (!task && requestedId) {
            try {
                task = __tmGetTaskDetailTaskById(requestedId, { includeWhiteboard: true });
            } catch (e) {}
        }
        let binding = null;
        if (!task && requestedId) {
            try {
                binding = await __tmResolveTaskBindingFromAnyBlockId(requestedId);
                const nextId = binding?.taskId;
                if (nextId && resolvedId === requestedId) resolvedId = String(nextId || '').trim() || requestedId;
            } catch (e) {}
        }
        if (!task && resolvedId) {
            try {
                task = __tmGetTaskDetailTaskById(resolvedId, { includeWhiteboard: true });
            } catch (e) {}
        }
        // A document or calendar snapshot can have dates but no recurrence yet.
        // Verify cached Quickbar tasks before rendering, using the same guarded read as detail.
        if (task && !taskLike && options.source === 'quickbar') {
            if (__tmIsTaskDetailWhiteboardSnapshotTask(task)) task = null;
            else task = await __tmEnsureTaskDetailFieldAttrs(task, {
                force: true, skipCustomFields: true, source: 'quickbar-time-hub', isCurrent: options.isCurrent,
            });
        }
        if (!task && resolvedId) {
            try { task = await __tmEnsureTaskInStateById(resolvedId, binding?.task); } catch (e) { task = null; }
        }
        if (!task && resolvedId) {
            try { task = await __tmBuildTaskLikeFromBlockId(resolvedId); } catch (e) { task = null; }
        }
        if (!task && requestedId && requestedId !== resolvedId) {
            try { task = await __tmBuildTaskLikeFromBlockId(requestedId); } catch (e) { task = null; }
        }
        if (task && typeof task === 'object') {
            const tid = String(task.id || resolvedId || requestedId).trim();
            if (tid && !task.id) {
                try { task = { ...task, id: tid }; } catch (e) {}
            }
        }
        return task || null;
    }

    function __tmTaskTimeHubAnchorFromInput(anchorOrEvent, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.anchorEl instanceof HTMLElement) return opts.anchorEl;
        if (anchorOrEvent instanceof HTMLElement) return anchorOrEvent;
        const ev = anchorOrEvent && typeof anchorOrEvent === 'object' ? anchorOrEvent : null;
        const anchorSelector = 'button,[data-tm-task-time-field],.tm-cell-editable,.tm-kanban-chip,.sy-custom-props-inline-chip,.sy-custom-props-floatbar__prop';
        const eventPath = typeof ev?.composedPath === 'function' ? ev.composedPath() : [];
        const pathAnchor = eventPath.find((node) => node instanceof Element && node.matches(anchorSelector));
        const targetAnchor = pathAnchor instanceof HTMLElement
            ? pathAnchor
            : (ev?.target instanceof Element ? ev.target.closest(anchorSelector) : null);
        if (targetAnchor instanceof HTMLElement) return targetAnchor;
        if (ev?.currentTarget instanceof HTMLElement) return ev.currentTarget;
        if (ev?.target instanceof Element) return ev.target;
        return null;
    }

    function __tmRenderTaskDateModeHtml(task, disabled = false) {
        const rollup = globalThis.__tmIsTaskDateRollup?.(task) === true;
        const next = rollup ? 'manual' : 'rollup';
        const inverted = rollup && task?.startDate && task?.completionTime && task.startDate > task.completionTime;
        const label = __tmT("task.dateMode", { value1: rollup ? __tmT("task.subtaskRollUpClickToSwitchToManualDates") : __tmT("task.manualDatesClickToSwitchToSubtaskRollUp") });
        const description = inverted ? __tmT("task.theSubtaskStartsAfterItsDueDateCheckThe")
            : (rollup ? __tmT("task.startsUseTheEarliestDateAndDueDatesThe") : __tmT("task.setStartAndDueDatesIndependently"));
        return `<button type="button" class="tm-task-time-hub__setting tm-task-time-hub__date-mode${rollup ? ' is-rollup' : ''}${inverted ? ' is-warning' : ''}"
            data-tm-time-hub-date-mode="${next}" aria-pressed="${rollup}" aria-label="${esc(label)}" title="${esc(`${label}。${description}`)}" ${disabled ? 'disabled' : ''}>
            <span class="tm-task-time-hub__setting-icon">${__tmTaskDetailTimeHubIcon(inverted ? 'flag' : (rollup ? 'stack-simple' : 'hand'), 'tm-task-time-hub__icon-svg', 16)}</span>
            <span class="tm-task-time-hub__setting-text"><span>${__tmT("kernel.dateMode")}</span><strong>${rollup ? __tmT("calendar.subtasks") : __tmT("task.manual")}</strong></span>
        </button>`;
    }

    function __tmBlockRecurringDueDateClear(task) {
        if (!__tmGetTaskRepeatRule(task).enabled) return false;
        hint(__tmT("task.recurringDueDateRequired"), 'info');
        return true;
    }

    function __tmHandleRollupDateClick(ev) {
        const fields = ev.target.closest('.tm-task-time-hub__date-fields:disabled');
        if (!fields || !ev.target.closest('.tm-task-time-hub__calendar, .tm-task-time-hub__calendar-head, [data-tm-time-hub-date-card]')) return false;
        ev.preventDefault();
        ev.stopPropagation();
        fields.__tmRollupHint?.remove();
        fields.__tmRollupHint = hint(__tmT("task.rollupDateEditHint"), 'info');
        return true;
    }

    function __tmBindTaskDateModeUpdates(popover, getTask, update) {
        return globalThis.__tmTaskMutationBus?.subscribe?.(mutation => {
            const task = getTask();
            const patch = mutation.patch || {};
            if (!popover.isConnected || String(task?.id || '') !== String(mutation.taskId || '')) return;
            if (!['dateMode', 'startDate', 'completionTime'].some(key => Object.prototype.hasOwnProperty.call(patch, key))) return;
            const next = { ...task, ...patch };
            for (const [field, alias] of [['dateMode', 'date_mode'], ['startDate', 'start_date'], ['completionTime', 'completion_time']]) {
                if (Object.prototype.hasOwnProperty.call(patch, field)) next[alias] = patch[field];
            }
            update(next);
        }) || (() => {});
    }

    async function __tmOpenStandaloneTaskTimeHub(taskIdOrBlockId, anchorOrEvent = null, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const trigger = __tmTaskTimeHubAnchorFromInput(anchorOrEvent, opts);
        if (!(trigger instanceof HTMLElement)) {
            hint(__tmT("task.timeSettingsEntryNotFound"), 'warning');
            return null;
        }
        if (__tmStandaloneTaskTimeHub?.trigger === trigger) {
            __tmCloseStandaloneTaskTimeHub('toggle');
            return null;
        }
        __tmCloseStandaloneTaskTimeHub('replace');

        const requestId = __tmTimeHubRequestId;
        const isCurrent = () => requestId === __tmTimeHubRequestId;
        // A single custom date uses this calendar without loading or changing a task schedule.
        const singleDate = opts.singleDate;
        let task = singleDate ? {} : await __tmResolveTaskForTimeHub(taskIdOrBlockId, opts.task, { source: opts.source, isCurrent });
        if (!isCurrent()) return null;
        const draftMode = opts.draft === true || opts.persist === false;
        if (!task && draftMode && opts.task && typeof opts.task === 'object') task = opts.task;
        const taskId = String(task?.id || taskIdOrBlockId || (draftMode ? '__tm_quick_add_draft__' : '')).trim();
        if (!taskId) {
            hint(__tmT("task.noTaskFound"), 'warning');
            return null;
        }
        const getEffectiveTaskId = () => {
            const rawId = String(task?.id || taskId || '').trim();
            if (!rawId) return '';
            try {
                if (typeof __tmResolveOptimisticTaskId === 'function') {
                    return String(__tmResolveOptimisticTaskId(rawId) || rawId).trim() || rawId;
                }
            } catch (e) {}
            return rawId;
        };
        const hideReminder = opts.hideReminder === true;
        const hideSchedule = opts.hideSchedule === true || draftMode;
        const hideRepeat = opts.hideRepeat === true;
        const updateDates = typeof opts.onUpdateDates === 'function' ? opts.onUpdateDates : null;
        const scheduleTabLabel = String(opts.scheduleTabLabel || __tmT("kernel.schedule")).trim() || __tmT("kernel.schedule");

        const todayKey = __tmNormalizeDateOnly(new Date());
        const pad2 = (n) => String(n).padStart(2, '0');
        const parseDateKey = (value) => {
            const key = __tmNormalizeDateOnly(value);
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
            if (!m) return null;
            const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
            return Number.isNaN(d.getTime()) ? null : d;
        };
        const toDateKey = (date) => {
            if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
            return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
        };
        const startOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0);
        const shiftMonth = (date, delta) => new Date(date.getFullYear(), date.getMonth() + (Number(delta) || 0), 1, 12, 0, 0, 0);
        const normalizeDate = (value) => value ? __tmNormalizeDateOnly(value) : '';
        const getTaskTitle = () => {
            const source = task && typeof task === 'object' ? task : {};
            return __tmNormalizeTaskTimeHubTitle(source.content || source.raw_content || source.markdown || '', __tmT("kernel.task"));
        };
        const readTaskDate = (field) => {
            if (singleDate) return field === 'singleDate' ? singleDate.value : '';
            const source = task && typeof task === 'object' ? task : {};
            return normalizeDate(field === 'startDate'
                ? (source.startDate || source.start_date || '')
                : (source.completionTime || source.completion_time || ''));
        };
        const isCheckin = () => typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task);
        const isDateRollup = () => globalThis.__tmIsTaskDateRollup?.(task) === true;
        const canSetDateMode = () => (!draftMode || opts.allowDateMode === true) && !updateDates && !opts.groupRange
            && !getRepeatRule().enabled && !task?.readOnly;
        const writeTaskDatesLocal = (patch = {}) => {
            task = {
                ...(task || {}),
                ...(Object.prototype.hasOwnProperty.call(patch, 'startDate') ? { startDate: normalizeDate(patch.startDate), start_date: normalizeDate(patch.startDate) } : {}),
                ...(Object.prototype.hasOwnProperty.call(patch, 'completionTime') ? { completionTime: normalizeDate(patch.completionTime), completion_time: normalizeDate(patch.completionTime) } : {}),
            };
        };
        const writeTaskRepeatLocal = (patch = {}) => {
            if (!Object.prototype.hasOwnProperty.call(patch, 'repeatRule') && !Object.prototype.hasOwnProperty.call(patch, 'repeatState')) return;
            const nextRule = Object.prototype.hasOwnProperty.call(patch, 'repeatRule')
                ? __tmNormalizeTaskRepeatRule(patch.repeatRule, {
                    startDate: readTaskDate('startDate'),
                    completionTime: readTaskDate('completionTime'),
                })
                : __tmGetTaskRepeatRule(task || {});
            const nextState = Object.prototype.hasOwnProperty.call(patch, 'repeatState')
                ? __tmNormalizeTaskRepeatState(patch.repeatState)
                : __tmNormalizeTaskRepeatState(task?.repeatState || task?.repeat_state);
            task = {
                ...(task || {}),
                repeatRule: nextRule,
                repeat_rule: nextRule,
                repeatState: nextState,
                repeat_state: nextState,
                ...(Object.prototype.hasOwnProperty.call(patch, 'startDate') ? { startDate: normalizeDate(patch.startDate), start_date: normalizeDate(patch.startDate) } : {}),
                ...(Object.prototype.hasOwnProperty.call(patch, 'completionTime') ? { completionTime: normalizeDate(patch.completionTime), completion_time: normalizeDate(patch.completionTime) } : {}),
            };
        };
        const refreshTask = async () => {
            const next = await __tmResolveTaskForTimeHub(getEffectiveTaskId() || taskId, null);
            if (next) task = next;
            return task;
        };
        const notifyChange = async (patch = {}, extra = {}) => {
            try {
                if (typeof opts.onChange === 'function') {
                    await opts.onChange({
                        taskId: getEffectiveTaskId() || taskId,
                        requestedTaskId: String(taskIdOrBlockId || taskId).trim(),
                        patch: { ...(patch || {}) },
                        task,
                        ...((extra && typeof extra === 'object') ? extra : {}),
                    });
                }
            } catch (e) {}
        };
        const makeDateTime = (dateKey, timeKey = '09:00') => {
            const d = parseDateKey(dateKey) || parseDateKey(todayKey) || new Date();
            const m = /^(\d{1,2}):(\d{2})$/.exec(String(timeKey || '').trim());
            const h = m ? Math.max(0, Math.min(23, Number(m[1]) || 0)) : 9;
            const min = m ? Math.max(0, Math.min(59, Number(m[2]) || 0)) : 0;
            return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, min, 0, 0);
        };
        const formatTime = (value) => {
            const d = value instanceof Date ? value : new Date(value);
            if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
            return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        };
        const formatScheduleDate = (value) => __tmFormatTaskDetailShortDate(__tmNormalizeDateOnly(value), '');
        const getRepeatRule = () => {
            try { return __tmGetTaskRepeatRule(task || {}); } catch (e) { return { enabled: false, type: 'none' }; }
        };
        const getRepeatSummary = () => {
            try {
                return __tmGetTaskRepeatSummary(getRepeatRule(), {
                    startDate: readTaskDate('startDate'),
                    completionTime: readTaskDate('completionTime'),
                });
            } catch (e) {
                return '';
            }
        };
        const readReminderSnapshot = () => {
            try { return __tmPeekTaskReminderSnapshotByAnyId(task || { id: getEffectiveTaskId() || taskId }); } catch (e) { return null; }
        };
        const readReminderValue = () => {
            if (draftMode && typeof opts.getReminderDraft === 'function') {
                try { return !!opts.getReminderDraft({ task }); } catch (e) { return false; }
            }
            const snap = readReminderSnapshot();
            try { return !!(snap?.hasReminder === true || __tmHasReminderMark(task || { id: getEffectiveTaskId() || taskId })); } catch (e) {}
            return snap?.hasReminder === true;
        };
        const readReminderDisplayValue = () => {
            if (draftMode) {
                if (!readReminderValue()) return '';
                return String(opts.reminderDraftLabel || __tmT("task.setAfterSubmitting")).trim() || __tmT("task.setAfterSubmitting");
            }
            return __tmFormatTaskDetailReminderText(task, readReminderSnapshot());
        };
        const reminderDisabled = () => {
            try {
                return typeof opts.isReminderDisabled === 'function'
                    ? opts.isReminderDisabled({ task }) === true
                    : opts.reminderDisabled === true;
            } catch (e) {
                return true;
            }
        };
        const reminderDisabledReason = () => {
            try {
                const value = typeof opts.getReminderDisabledReason === 'function'
                    ? opts.getReminderDisabledReason({ task })
                    : opts.reminderDisabledReason;
                return String(value || __tmT("task.remindersAreTemporarilyUnavailable")).trim() || __tmT("task.remindersAreTemporarilyUnavailable");
            } catch (e) {
                return __tmT("task.remindersAreTemporarilyUnavailable");
            }
        };
        const sortDateRange = (left, right) => {
            const a = normalizeDate(left);
            const b = normalizeDate(right);
            if (!a && !b) return { start: '', end: '' };
            if (!a) return { start: b, end: b };
            if (!b) return { start: a, end: a };
            return a <= b ? { start: a, end: b } : { start: b, end: a };
        };
        const isKeyInDateRange = (key, start, end) => {
            const k = normalizeDate(key);
            return !!(k && start && end && k >= start && k <= end);
        };

        const requestedField = String(opts.activeField || '').trim();
        const initialActiveField = singleDate ? 'singleDate' : (requestedField === 'startDate' ? 'startDate' : 'completionTime');
        const initialMonth = parseDateKey(isCheckin() ? (__tmGetTaskCheckinCurrentDate(task) || todayKey) : (readTaskDate(initialActiveField) || readTaskDate('completionTime') || readTaskDate('startDate') || todayKey)) || new Date();
        const hubState = {
            tab: !hideSchedule && String(opts.tab || '').trim() === 'schedule' ? 'schedule' : 'date',
            activeField: initialActiveField,
            monthDate: startOfMonth(initialMonth),
            editor: '',
            schedules: [],
            schedulesLoaded: false,
            schedulesLoading: false,
            scheduleExpanded: false,
            rangeDrag: null,
            untilDraft: hideRepeat ? '' : normalizeDate(getRepeatRule()?.until || ''),
            repeatEndMode: '',
            repeatEndCountDraft: 1,
        };
        const getHubMonthDate = () => {
            const current = hubState.monthDate instanceof Date ? hubState.monthDate : initialMonth;
            const normalized = startOfMonth(current instanceof Date ? current : initialMonth);
            if (!(normalized instanceof Date) || Number.isNaN(normalized.getTime())) {
                return startOfMonth(initialMonth);
            }
            return normalized;
        };
        const setHubMonthDate = (nextDate, options = {}) => {
            const date = nextDate instanceof Date ? nextDate : null;
            if (!(date instanceof Date) || Number.isNaN(date.getTime())) return false;
            const normalized = startOfMonth(date);
            if (!(normalized instanceof Date) || Number.isNaN(normalized.getTime())) return false;
            hubState.monthDate = normalized;
            if ((options && typeof options === 'object' ? options.close : true) !== false) {
                hubState.editor = '';
            }
            render();
            return true;
        };
        const setHubMonthYear = (yearValue, options = {}) => {
            const year = Math.trunc(Number(yearValue));
            if (!Number.isFinite(year) || year < 1000 || year > 9999) return false;
            const current = getHubMonthDate();
            const next = new Date(year, current.getMonth(), 1, 12, 0, 0, 0);
            if (!(next instanceof Date) || Number.isNaN(next.getTime())) return false;
            return setHubMonthDate(next, options);
        };
        let scheduleText = '';
        let suppressNextDayClick = false;
        let busy = false;
        const popover = document.createElement('div');
        popover.className = `tm-task-detail-inline-popover tm-task-time-hub-popover${draftMode ? ' tm-task-time-hub-popover--draft' : ''}${singleDate ? ' tm-task-time-hub-popover--single-date' : ''}${hideSchedule ? ' tm-task-time-hub-popover--date-only' : ''}${opts.contextDate === true ? ' tm-task-time-hub-popover--context-date' : ''}${opts.groupRange === true ? ' tm-task-time-hub-popover--group-range' : ''}`;
        popover.setAttribute('role', 'dialog');
        popover.setAttribute('aria-label', String(opts.ariaLabel || __tmT("task.taskTimeHub")).trim() || __tmT("task.taskTimeHub"));
        let lastTriggerRect = null;
        const abort = new AbortController();
        const on = (target, type, handler, opt = {}) => {
            try { target.addEventListener(type, handler, { ...(opt || {}), signal: abort.signal }); } catch (e) {}
        };
        const quickAddInput = typeof __tmGetQuickAddInputForPicker === 'function'
            ? __tmGetQuickAddInputForPicker(trigger) : null;
        const mobileQuickAdd = draftMode && !!trigger.closest('.tm-quick-add-modal--composer')
            && !!window.matchMedia?.('(max-width: 640px)')?.matches;
        if (quickAddInput || mobileQuickAdd) {
            popover.classList.add('tm-task-time-hub-popover--quick-add');
            const cleanupFocus = __tmBindQuickAddPickerInputFocus(popover, trigger);
            abort.signal.addEventListener('abort', cleanupFocus, { once: true });
        }
        const externalClose = mobileQuickAdd ? document.createElement('button') : null;
        if (externalClose) {
            externalClose.type = 'button';
            externalClose.className = 'tm-task-time-hub__external-close';
            externalClose.setAttribute('aria-label', __tmT("task.closeDateSettings"));
            externalClose.innerHTML = __tmTaskDetailTimeHubIcon('x', 'tm-task-time-hub__small-icon', 18);
            const cleanupFocus = __tmBindQuickAddPickerInputFocus(externalClose, trigger);
            abort.signal.addEventListener('abort', () => { cleanupFocus(); externalClose.remove(); }, { once: true });
            on(externalClose, 'click', ev => {
                ev.preventDefault();
                ev.stopPropagation();
                if (!busy) __tmCloseStandaloneTaskTimeHub('close-button');
            });
        }
        const position = () => {
            if (!popover.isConnected || !(trigger instanceof HTMLElement)) return;
            if (quickAddInput || externalClose) {
                const viewport = __tmGetTaskTimeHubViewport();
                popover.style.setProperty('--tm-quick-add-picker-bottom', `${Math.max(0, window.innerHeight - viewport.bottom) + 8}px`);
                popover.style.setProperty('--tm-quick-add-picker-height', `${Math.max(44, viewport.height - 16 - (externalClose ? 32 : 0))}px`);
            }
            lastTriggerRect = __tmGetStableTaskTimeHubAnchorRect(trigger, lastTriggerRect);
            const triggerRect = lastTriggerRect;
            if (!triggerRect) return;
            __tmPositionTaskTimeHubPopover(popover, triggerRect, {
                placement: opts.placement,
                minWidth: opts.minWidth,
                maxWidth: opts.maxWidth,
                margin: opts.margin,
                gap: opts.gap,
            });
            if (externalClose) {
                const rect = popover.getBoundingClientRect();
                const viewport = __tmGetTaskTimeHubViewport();
                externalClose.style.left = `${Math.max(viewport.left + 8, Math.min(rect.right - 28, viewport.right - 36))}px`;
                externalClose.style.top = `${Math.max(viewport.top + 8, rect.top - 32)}px`;
            }
        };
        const positionEditorPanel = () => {
            const panel = popover.querySelector('[data-tm-time-hub-editor-panel]');
            const card = hubState.editor === 'month'
                ? popover.querySelector('[data-tm-time-hub-month-open]')
                : (hubState.editor ? popover.querySelector(`[data-tm-time-hub-card="${hubState.editor}"]`) : null);
            if (!(panel instanceof HTMLElement) || !(card instanceof HTMLElement)) return;
            if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) {
                panel.style.left = '';
                panel.style.top = '';
                panel.style.maxHeight = '';
                return;
            }
            const popRect = popover.getBoundingClientRect();
            const baseEl = panel.offsetParent instanceof HTMLElement ? panel.offsetParent : popover;
            const baseRect = baseEl.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();
            const panelRect = panel.getBoundingClientRect();
            const baseWidth = Math.round(baseRect.width || popRect.width || 0);
            const maxLeft = Math.max(8, baseWidth - panelRect.width - 8);
            const rawLeft = hubState.editor === 'month'
                ? cardRect.left - baseRect.left + (cardRect.width / 2) - (panelRect.width / 2)
                : cardRect.left - baseRect.left;
            const left = Math.max(8, Math.min(maxLeft, Math.round(rawLeft)));
            let top = hubState.editor === 'month'
                ? Math.round(cardRect.bottom - baseRect.top + 4)
                : Math.round(cardRect.top - baseRect.top - panelRect.height - 8);
            if (top < 8) top = Math.round(cardRect.bottom - baseRect.top + 8);
            if (hubState.editor === 'repeat') {
                const viewport = __tmGetTaskTimeHubViewport();
                // The hub clips its children, so viewport bounds alone are insufficient.
                const visibleTop = Math.max(viewport.top, popRect.top + popover.clientTop) + 8;
                const visibleBottom = Math.min(viewport.bottom, popRect.top + popover.clientTop + popover.clientHeight) - 8;
                const panelStyle = getComputedStyle(panel);
                const extraHeight = panel.offsetHeight - panel.clientHeight
                    + (parseFloat(panelStyle.paddingTop) || 0) + (parseFloat(panelStyle.paddingBottom) || 0);
                panel.style.maxHeight = `${Math.max(0, Math.min(360, visibleBottom - visibleTop - extraHeight))}px`;
                const height = panel.getBoundingClientRect().height;
                const originTop = baseRect.top + baseEl.clientTop - baseEl.scrollTop;
                top = Math.round(Math.max(visibleTop, Math.min(cardRect.top - height - 8, visibleBottom - height)) - originTop);
            }
            panel.style.left = `${left}px`;
            panel.style.top = `${top}px`;
        };
        on(popover, 'scroll', positionEditorPanel, { passive: true });
        const setBusy = (nextBusy) => {
            busy = !!nextBusy;
            try { popover.classList.toggle('is-busy', busy); } catch (e) {}
        };
        const getTimeFromSchedules = () => {
            const item = Array.isArray(hubState.schedules) ? hubState.schedules.find((it) => it && it.allDay !== true) : null;
            return item ? formatTime(item.start) : '';
        };
        const renderPreviewHtml = () => draftMode ? '' : __tmRenderTaskRepeatPreview(task, !hideRepeat && !isDateRollup());
        const renderDateCards = () => {
            if (isCheckin()) return __tmRenderTaskTimeHubCheckinDateCardHtml(task);
            const cards = singleDate ? [['singleDate', opts.ariaLabel, singleDate.value]] : [
                ['startDate', __tmT("calendar.start"), readTaskDate('startDate')],
                ['completionTime', __tmT("calendar.due"), readTaskDate('completionTime')],
            ];
            return cards.map(([field, label, value]) => `
                <div class="tm-task-time-hub__date-card ${hubState.activeField === field ? 'is-active' : ''}" ${singleDate ? '' : `role="button" tabindex="0" data-tm-time-hub-date-card="${field}"`}>
                    <span>${esc(label)}</span>
                    <strong>${esc(__tmFormatTaskDetailShortDate(value))}</strong>
                    ${value || singleDate?.allowClear ? `<button type="button" class="tm-task-time-hub__date-clear" data-tm-time-hub-clear-date="${field}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.clearDate", { label: label })}">${__tmTaskDetailTimeHubIcon('x', 'tm-task-time-hub__small-icon', 13)}</button>` : ''}
                </div>
            `).join('');
        };
        const renderCalendarHtml = () => {
            const month = getHubMonthDate();
            const firstDay = __tmGetTaskTimeHubCalendarFirstDay();
            const gridStart = __tmGetTaskTimeHubMonthGridStart(month, firstDay);
            const gridEnd = new Date(gridStart.getTime());
            gridEnd.setDate(gridStart.getDate() + 41);
            const startValue = readTaskDate('startDate');
            const endValue = readTaskDate('completionTime');
            const calendarTask = { ...(task || {}), startDate: startValue, completionTime: endValue };
            const selectingUntil = hubState.editor === 'end' && hubState.repeatEndMode === 'date';
            const checkin = isCheckin();
            const checkedDates = new Set(checkin ? __tmGetTaskCheckinHistory(calendarTask).map(entry => entry.scheduledDate) : []);
            const activeValue = selectingUntil ? normalizeDate(hubState.untilDraft) : (checkin ? __tmGetTaskCheckinCurrentDate(calendarTask) : readTaskDate(hubState.activeField));
            const nextRepeatValues = selectingUntil || (draftMode && !checkin) ? [] : __tmGetTaskTimeHubRepeatDates(calendarTask, {}, toDateKey(gridEnd), toDateKey(gridStart));
            const fsrsGoodValue = selectingUntil || draftMode ? '' : __tmGetTaskTimeHubFsrsGoodDate(calendarTask);
            const savedRange = !checkin && !selectingUntil && startValue && endValue ? sortDateRange(startValue, endValue) : null;
            const dragRange = !selectingUntil && hubState.rangeDrag ? sortDateRange(hubState.rangeDrag.anchor, hubState.rangeDrag.current) : null;
            const days = [];
            for (let i = 0; i < 42; i += 1) {
                const d = new Date(gridStart.getTime());
                d.setDate(gridStart.getDate() + i);
                const key = toDateKey(d);
                const out = d.getMonth() !== month.getMonth();
                const classes = [
                    'tm-task-time-hub__day',
                    out ? 'is-outside' : '',
                    key === todayKey ? 'is-today' : '',
                    savedRange && isKeyInDateRange(key, savedRange.start, savedRange.end) ? 'is-range' : '',
                    savedRange && key === savedRange.start ? 'is-range-start' : '',
                    savedRange && key === savedRange.end ? 'is-range-end' : '',
                    key === activeValue ? 'is-active' : '',
                    nextRepeatValues.includes(key) && key !== activeValue ? 'is-next-repeat' : '',
                    key === fsrsGoodValue ? 'is-fsrs-good' : '',
                    !checkin && !selectingUntil && key === startValue ? 'is-start' : '',
                    !checkin && !selectingUntil && key === endValue ? 'is-due' : '',
                    dragRange && isKeyInDateRange(key, dragRange.start, dragRange.end) ? 'is-range-preview' : '',
                    dragRange && key === dragRange.start ? 'is-range-start-preview' : '',
                    dragRange && key === dragRange.end ? 'is-range-end-preview' : '',
                ].filter(Boolean).join(' ');
                days.push(checkin && !selectingUntil
                    ? __tmRenderTaskTimeHubCheckinDayHtml(key, d.getDate(), classes, checkedDates.has(key), nextRepeatValues.includes(key), todayKey, draftMode)
                    : `<button type="button" class="${classes}" data-tm-time-hub-date="${esc(key)}">${d.getDate()}</button>`);
            }
            return `
                <div class="tm-task-time-hub__calendar-head">
                    <button type="button" class="tm-task-time-hub__calendar-title${hubState.editor === 'month' ? ' is-active' : ''}" data-tm-time-hub-month-open aria-haspopup="dialog" aria-expanded="${hubState.editor === 'month' ? 'true' : 'false'}" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.selectYearAndMonth")}">
                        <strong>${__tmT("date.yearMonthNumbers", { value1: month.getFullYear(), value2: month.getMonth() + 1 })}</strong>
                    </button>
                    <div class="tm-task-time-hub__month-actions">
                        <button type="button" data-tm-time-hub-month="-1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.previousMonth")}">${__tmTaskDetailTimeHubIcon('chevron-left', 'tm-task-time-hub__small-icon', 14)}</button>
                        <button type="button" data-tm-time-hub-month="0" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.currentMonth")}">${__tmT("calendar.today")}</button>
                        <button type="button" data-tm-time-hub-month="1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.nextMonth2")}">${__tmTaskDetailTimeHubIcon('chevron-right', 'tm-task-time-hub__small-icon', 14)}</button>
                    </div>
                </div>
                <div class="tm-task-time-hub__weekdays">
                    ${__tmGetTaskTimeHubWeekdayLabels(firstDay).map((d) => `<span>${d}</span>`).join('')}
                </div>
                <div class="tm-task-time-hub__calendar">${days.join('')}</div>
            `;
        };
        const renderMonthEditorHtml = () => {
            if (hubState.editor !== 'month') return '';
            const month = getHubMonthDate();
            const year = month.getFullYear();
            const currentMonthIndex = month.getMonth();
            const today = new Date();
            const monthLabels = [__tmT("task.jan"), __tmT("task.feb"), __tmT("task.mar"), __tmT("task.apr"), __tmT("task.may"), __tmT("task.jun"), __tmT("task.jul"), __tmT("task.aug"), __tmT("task.sep"), __tmT("task.oct"), __tmT("task.nov"), __tmT("task.dec")];
            return `<div class="tm-task-time-hub__subpanel tm-task-time-hub__subpanel--month" data-tm-time-hub-editor-panel>
                <div class="tm-task-time-hub__month-year-row">
                    <button type="button" class="tm-task-time-hub__month-step-btn" data-tm-time-hub-year-step="-1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.previousYear")}">${__tmTaskDetailTimeHubIcon('chevron-left', 'tm-task-time-hub__small-icon', 14)}</button>
                    <input class="tm-input tm-task-time-hub__month-year-input" type="text" inputmode="numeric" autocomplete="off" maxlength="4" value="${esc(String(year))}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.year")}" data-tm-time-hub-year-input>
                    <button type="button" class="tm-task-time-hub__month-step-btn" data-tm-time-hub-year-step="1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.nextYear")}">${__tmTaskDetailTimeHubIcon('chevron-right', 'tm-task-time-hub__small-icon', 14)}</button>
                </div>
                <div class="tm-task-time-hub__month-grid">
                    ${monthLabels.map((label, index) => `
                        <button type="button" class="tm-task-time-hub__month-btn${index === currentMonthIndex ? ' is-active' : ''}${year === today.getFullYear() && index === today.getMonth() ? ' is-current' : ''}" data-tm-time-hub-month-pick="${index}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.goTo2", { label: label })}">${esc(label)}</button>
                    `).join('')}
                </div>
            </div>`;
        };
        const renderSettingCards = () => {
            if (hideRepeat && hideReminder) return '';
            const disabled = hubState.activeField === 'startDate' && !isCheckin();
            const reminderText = readReminderValue() ? (readReminderDisplayValue() || __tmT("task.reminded")) : __tmT("task.noReminder");
            const repeatText = getRepeatSummary() || __tmT("calendar.noRepeat");
            const rule = getRepeatRule();
            const repeatTask = task || {};
            const endText = rule?.enabled
                ? (rule.maxOccurrences > 0 ? __tmGetTaskRepeatProgressText(repeatTask, rule) : (rule.until ? __tmT("task.until3", { value1: __tmFormatTaskDetailShortDate(rule.until) }) : __tmT("quickbar.neverEnds")))
                : __tmT("common.notSet");
            const currentOccurrenceText = __tmT("task.occurrence", { occurrenceCount: __tmNormalizeTaskRepeatState(repeatTask?.repeatState || repeatTask?.repeat_state).occurrenceCount });
            const cards = [];
            if (!hideRepeat) {
                cards.push(['repeat', 'repeat', __tmT("quickbar.repeat"), repeatText]);
                if (rule.type === 'fsrs') cards.push(['progress', 'hash', __tmT("task.currentCycle"), currentOccurrenceText, true]);
                else cards.push(['end', 'calendar-check', __tmT("calendar.end"), endText]);
            }
            if (!hideReminder) cards.push(['reminder', 'alarm-clock', __tmT("ai.warnings"), reminderText]);
            if (!cards.length) return '';
            return cards.map(([key, icon, label, value, isStatic]) => {
                const tag = isStatic ? 'div' : 'button';
                const cardDisabled = disabled || (key === 'reminder' && reminderDisabled());
                const stateClass = isStatic ? 'is-static' : `${hubState.editor === key ? 'is-active' : ''} ${cardDisabled ? 'is-disabled' : ''}`;
                const disabledTitle = key === 'reminder' && cardDisabled && reminderDisabled() ? ` title="${esc(reminderDisabledReason())}"` : '';
                const attributes = isStatic
                    ? ' role="status"'
                    : ` type="button" data-tm-time-hub-card="${key}"${cardDisabled ? ' disabled aria-disabled="true"' : ''}${disabledTitle}`;
                return `
                <${tag} class="tm-task-time-hub__setting ${stateClass}"${attributes}>
                    <span class="tm-task-time-hub__setting-icon">${__tmTaskDetailTimeHubIcon(icon, 'tm-task-time-hub__icon-svg', 16)}</span>
                    <span class="tm-task-time-hub__setting-text"><span>${esc(label)}</span><strong>${esc(value)}</strong></span>
                </${tag}>
            `;
            }).join('');
        };
        const renderScheduleList = () => {
            if (hubState.schedulesLoading) return `<div class="tm-task-time-hub__empty">${__tmT("task.loadingSchedules")}</div>`;
            const list = Array.isArray(hubState.schedules) ? hubState.schedules : [];
            if (!list.length) return `<div class="tm-task-time-hub__empty">${__tmT("task.noSchedules")}</div>`;
            const visible = hubState.scheduleExpanded ? list : list.slice(0, 5);
            return visible.map((item) => {
                const id = String(item?.id || '').trim();
                const start = new Date(item?.start);
                const end = new Date(item?.end);
                const isAllDay = item?.allDay === true;
                const dateText = formatScheduleDate(item?.start) || __tmT("task.unscheduled2");
                const timeText = isAllDay ? __tmT("calendar.allDay") : `${formatTime(start)}${formatTime(end) ? `-${formatTime(end)}` : ''}`;
                const calendarName = String(item?.calendarName || item?.calendarTitle || item?.calendarId || __tmT("kernel.schedule")).trim();
                const repeatText = String(item?.repeatText || item?.repeatType || item?.rrule || '').trim();
                const reminderText = item?.reminderMode === 'inherit' ? __tmT("task.followTask") : (item?.reminderEnabled === true ? __tmT("task.reminded") : __tmT("task.noReminder"));
                return `
                    <div class="tm-task-time-hub__schedule-item" data-tm-time-hub-schedule-id="${esc(id)}">
                        <div class="tm-task-time-hub__schedule-main">
                            <strong>${esc(dateText)} ${esc(timeText)}</strong>
                            <span>${esc(calendarName)} · ${esc(reminderText)}${repeatText ? ` · ${esc(repeatText)}` : ''}</span>
                        </div>
                        <div class="tm-task-time-hub__schedule-actions">
                            <button type="button" data-tm-time-hub-edit-schedule="${esc(id)}">${__tmT("calendar.edit")}</button>
                            <button type="button" data-tm-time-hub-delete-schedule="${esc(id)}">${__tmT("common.delete")}</button>
                        </div>
                    </div>
                `;
            }).join('');
        };
        const renderEditorHtml = () => {
            const editor = String(hubState.editor || '').trim();
            if (!editor) return '';
            if (editor === 'reminder') {
                if (hideReminder) return '';
                return `<div class="tm-task-time-hub__subpanel" data-tm-time-hub-editor-panel>
                    <div class="tm-task-time-hub__subpanel-title">${__tmT("ai.warnings")}</div>
                    <button type="button" class="tm-task-time-hub__choice ${!readReminderValue() ? 'is-selected' : ''}" data-tm-time-hub-reminder-open>${__tmT("task.noReminder")}</button>
                    <button type="button" class="tm-task-time-hub__choice ${readReminderValue() ? 'is-selected' : ''}" data-tm-time-hub-reminder-open>${__tmT("task.openReminderSettings")}</button>
                </div>`;
            }
            if (editor === 'repeat') {
                if (hideRepeat) return '';
                const rule = getRepeatRule();
                return __tmRenderTaskTimeHubRepeatEditorHtml(rule);
            }
            if (editor === 'end') {
                if (hideRepeat) return '';
                return __tmRenderTaskTimeHubRepeatEndEditorHtml(getRepeatRule(), hubState);
            }
            return '';
        };
        const render = () => {
            popover.innerHTML = `
                ${draftMode ? '' : `<div class="tm-task-time-hub__top">
                    <div class="tm-task-time-hub__tabs" role="tablist" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.timeHub")}">
                        <button type="button" class="${hubState.tab === 'date' ? 'is-active' : ''}" data-tm-time-hub-tab="date" role="tab" aria-selected="${hubState.tab === 'date' ? 'true' : 'false'}">${__tmT("calendar.date")}</button>
                        ${hideSchedule ? '' : `<button type="button" class="${hubState.tab === 'schedule' ? 'is-active' : ''}" data-tm-time-hub-tab="schedule" role="tab" aria-selected="${hubState.tab === 'schedule' ? 'true' : 'false'}">${esc(scheduleTabLabel)}</button>`}
                    </div>
                    <button type="button" class="tm-task-time-hub__close" data-tm-time-hub-close aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.close")}">${__tmTaskDetailTimeHubIcon('x', 'tm-task-time-hub__small-icon', 16)}</button>
                </div>`}
                ${hubState.tab === 'date' ? `
                    <div class="tm-task-time-hub__panel tm-task-time-hub__panel--date">
                        <fieldset class="tm-task-time-hub__date-fields" ${isDateRollup() ? `disabled aria-label="${esc(__tmT('task.rollupDateFields'))}"` : ''}>
                        <div class="tm-task-time-hub__date-cards">${renderDateCards()}</div>
                        ${isCheckin() && hubState.editor !== 'end' ? '' : __tmRenderTaskTimeHubQuickDatesHtml(hubState.editor === 'end' && hubState.repeatEndMode === 'date' ? hubState.untilDraft : readTaskDate(hubState.activeField))}
                        ${renderCalendarHtml()}
                        ${renderMonthEditorHtml()}
                        </fieldset>
                        ${(() => {
                            const settingsHtml = renderSettingCards();
                            const modeHtml = canSetDateMode() ? __tmRenderTaskDateModeHtml(task, busy) : '';
                            return settingsHtml || modeHtml ? `<div class="tm-task-time-hub__settings${modeHtml ? ' has-date-mode' : ''}">${settingsHtml}${modeHtml}</div>` : '';
                        })()}
                        ${renderPreviewHtml()}
                        ${renderEditorHtml()}
                    </div>
                ` : `
                    <div class="tm-task-time-hub__panel tm-task-time-hub__panel--schedule">
                        <div class="tm-task-time-hub__schedule-toolbar">
                            <button type="button" class="tm-btn tm-btn-primary" data-tm-time-hub-add-schedule>${__tmT("task.newSchedule", { value1: __tmTaskDetailTimeHubIcon('plus', 'tm-task-time-hub__small-icon', 14) })}</button>
                            <button type="button" class="tm-btn tm-btn-secondary" data-tm-time-hub-toggle-schedules>${hubState.scheduleExpanded ? __tmT("ai.collapse") : __tmT("task.expandAll2")}</button>
                        </div>
                        <div class="tm-task-time-hub__schedule-list">${renderScheduleList()}</div>
                    </div>
                `}
            `;
            try { trigger.setAttribute('aria-expanded', 'true'); } catch (e) {}
            try { position(); } catch (e) {}
            try {
                requestAnimationFrame(() => {
                    position();
                    positionEditorPanel();
                    requestAnimationFrame(() => {
                        position();
                        positionEditorPanel();
                    });
                });
            } catch (e) {}
        };
        const loadHubSchedules = async (force = false) => {
            if (hideSchedule) return;
            if (hubState.schedulesLoading) return;
            if (hubState.schedulesLoaded && !force) return;
            hubState.schedulesLoading = true;
            // Background schedule loads must not replace date controls during a click.
            if (popover.isConnected && hubState.tab === 'schedule') render();
            try {
                let list = [];
                if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.listTaskSchedulesByTaskId === 'function') {
                    list = await globalThis.__tmCalendar.listTaskSchedulesByTaskId(getEffectiveTaskId() || taskId, { futureOnly: false });
                }
                hubState.schedules = (Array.isArray(list) ? list : []).sort((a, b) => {
                    const ta = new Date(a?.start).getTime();
                    const tb = new Date(b?.start).getTime();
                    return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
                });
                const first = __tmGetTaskTimeHubUnexpiredSchedule(hubState.schedules);
                scheduleText = first ? (first.allDay === true ? __tmT("calendar.allDay") : formatTime(first.start)) : '';
                hubState.schedulesLoaded = true;
            } catch (e) {
                hubState.schedules = [];
                scheduleText = '';
            } finally {
                hubState.schedulesLoading = false;
                if (popover.isConnected && hubState.tab === 'schedule') render();
            }
        };
        let dateRevision = 0;
        let savingDate = false;
        const updateDatePatch = async (patch, source = 'task-time-hub') => {
            if (isCheckin()) return null;
            if (updateDates) {
                const requestedPatch = {};
                if (Object.prototype.hasOwnProperty.call(patch, 'startDate')) requestedPatch.startDate = normalizeDate(patch.startDate);
                if (Object.prototype.hasOwnProperty.call(patch, 'completionTime')) requestedPatch.completionTime = normalizeDate(patch.completionTime);
                setBusy(true);
                try {
                    const result = await updateDates(requestedPatch, {
                        taskId: getEffectiveTaskId() || taskId,
                        requestedTaskId: String(taskIdOrBlockId || taskId).trim(),
                        task,
                        source,
                    });
                    const nextPatch = {
                        startDate: normalizeDate(result?.startDate ?? (Object.prototype.hasOwnProperty.call(requestedPatch, 'startDate') ? requestedPatch.startDate : readTaskDate('startDate'))),
                        completionTime: normalizeDate(result?.completionTime ?? (Object.prototype.hasOwnProperty.call(requestedPatch, 'completionTime') ? requestedPatch.completionTime : readTaskDate('completionTime'))),
                    };
                    writeTaskDatesLocal(nextPatch);
                    await notifyChange(nextPatch, { kind: 'date', source });
                    return nextPatch;
                } finally {
                    setBusy(false);
                }
            }
            if (draftMode) {
                const nextPatch = {};
                if (Object.prototype.hasOwnProperty.call(patch, 'startDate')) nextPatch.startDate = normalizeDate(patch.startDate);
                if (Object.prototype.hasOwnProperty.call(patch, 'completionTime')) nextPatch.completionTime = normalizeDate(patch.completionTime);
                writeTaskDatesLocal(nextPatch);
                await notifyChange(nextPatch, { kind: 'date', draft: true, source });
                return nextPatch;
            }
            if (!window.tmUpdateTaskDates) throw new Error(__tmT("task.dateUpdateInterfaceIsNotReady"));
            const backgroundDateCommit = opts.wait !== true && opts.background !== false;
            const revision = ++dateRevision;
            if (!backgroundDateCommit) {
                savingDate = true;
                setBusy(true);
            }
            try {
                const result = await window.tmUpdateTaskDates(getEffectiveTaskId() || taskId, patch, {
                    source,
                    allowMountedInactive: opts.allowMountedInactive === true,
                    refresh: opts.refresh !== false,
                    broadcast: opts.broadcast !== false,
                    skipNoopCheck: opts.skipNoopCheck === true,
                    background: backgroundDateCommit,
                    wait: !backgroundDateCommit,
                    onDatePlan: backgroundDateCommit ? undefined : plan => {
                        if (revision !== dateRevision) return;
                        writeTaskDatesLocal(plan);
                        if (plan.repeatState) writeTaskRepeatLocal(plan);
                        render();
                    },
                });
                if (revision !== dateRevision) return null;
                const nextPatch = {
                    startDate: normalizeDate(result?.startDate ?? (Object.prototype.hasOwnProperty.call(patch, 'startDate') ? patch.startDate : readTaskDate('startDate'))),
                    completionTime: normalizeDate(result?.completionTime ?? (Object.prototype.hasOwnProperty.call(patch, 'completionTime') ? patch.completionTime : readTaskDate('completionTime'))),
                };
                writeTaskDatesLocal(nextPatch);
                if (result?.repeatState) writeTaskRepeatLocal(result);
                await notifyChange(nextPatch, { kind: 'date' });
                return nextPatch;
            } finally {
                if (!backgroundDateCommit && revision === dateRevision) {
                    savingDate = false;
                    setBusy(false);
                }
            }
        };
        const reportDateUpdateError = (error) => {
            const label = String(opts.dateUpdateLabel || __tmT("calendar.date")).trim() || __tmT("calendar.date");
            try { hint(__tmT("task.updateFailed2", { label: label, value2: error?.message || error }), 'error'); } catch (e) {}
        };
        const updateDateField = async (field, value) => {
            if (isDateRollup()) return false;
            try {
                const key = value ? normalizeDate(value) : '';
                if (singleDate) {
                    if (value && (!key || !__tmIsCustomDateValue(key))) return false;
                    singleDate.pick(key);
                    __tmCloseStandaloneTaskTimeHub('pick', { immediate: true });
                    return true;
                }
                if (!await updateDatePatch({ [field]: key }, 'task-time-hub-date')) return false;
                render();
                return true;
            } catch (error) {
                reportDateUpdateError(error);
                render();
                return false;
            }
        };
        const updateDateRange = async (left, right) => {
            if (isDateRollup()) return false;
            try {
                const range = sortDateRange(left, right);
                if (!await updateDatePatch({ startDate: range.start, completionTime: range.end }, 'task-time-hub-range')) return false;
                hubState.activeField = 'completionTime';
                render();
                return true;
            } catch (error) {
                reportDateUpdateError(error);
                render();
                return false;
            }
        };
        const applyDraftRepeatRule = async (ruleInput, source = 'task-time-hub-repeat') => {
            const candidate = {
                ...(task || {}),
                startDate: readTaskDate('startDate'),
                completionTime: readTaskDate('completionTime'),
            };
            let patch = null;
            try {
                patch = typeof __tmBuildTaskRepeatRuleMetaPatch === 'function'
                    ? __tmBuildTaskRepeatRuleMetaPatch(candidate, ruleInput)
                    : {
                        repeatRule: __tmNormalizeTaskRepeatRule(ruleInput, candidate),
                        repeatState: __tmNormalizeTaskRepeatState(candidate.repeatState),
                    };
            } catch (e) {
                hint(__tmT("task.failedToSetUpTheRepeat", { value1: e.message || e }), 'error');
                return null;
            }
            writeTaskRepeatLocal(patch || {});
            if (patch?.repeatRule?.enabled && isDateRollup()) {
                task = { ...task, dateMode: 'manual', date_mode: 'manual' };
                patch.dateMode = 'manual';
            }
            await notifyChange(patch || {}, { kind: 'repeat', draft: true, source });
            hubState.editor = '';
            render();
            return patch;
        };
        const applyRepeatType = async (type) => {
            if (hideRepeat) return;
            const rawType = String(type || '').trim();
            const nextType = rawType === 'lunar-monthly' ? 'monthly' : (rawType === 'lunar-yearly' ? 'yearly' : rawType);
            if (draftMode) {
                const current = getRepeatRule();
                const anchorDate = readTaskDate('completionTime') || readTaskDate('startDate') || todayKey;
                const nextRule = !nextType || nextType === 'none'
                    ? { ...current, enabled: false, type: 'none', until: '', maxOccurrences: 0 }
                    : __tmBuildTaskTimeHubRepeatPresetRule(current, rawType, anchorDate);
                await applyDraftRepeatRule(nextRule, 'task-time-hub');
                return;
            }
            try {
                setBusy(true);
                if (!nextType || nextType === 'none') {
                    await window.tmClearTaskRepeatRule?.(getEffectiveTaskId() || taskId, { source: 'task-time-hub', allowMountedInactive: opts.allowMountedInactive });
                } else {
                    const current = getRepeatRule();
                    const anchorDate = readTaskDate('completionTime') || readTaskDate('startDate') || todayKey;
                    await window.tmSetTaskRepeatRule?.(getEffectiveTaskId() || taskId, __tmBuildTaskTimeHubRepeatPresetRule(current, rawType, anchorDate), { source: 'task-time-hub', allowMountedInactive: opts.allowMountedInactive });
                }
                await refreshTask();
                await notifyChange({}, { kind: 'repeat' });
                hubState.editor = '';
                render();
            } catch (e) {
                hint(__tmT("task.repeatUpdateFailed", { message: e.message }), 'error');
            } finally {
                setBusy(false);
            }
        };
        const applyRepeatEnd = async (modeInput, valueInput = '') => {
            if (hideRepeat) return;
            const current = getRepeatRule();
            if (!current?.enabled || current.type === 'none') {
                hint(__tmT("task.setUpARepeatRuleFirst"), 'warning');
                return;
            }
            const mode = modeInput === 'date' || modeInput === 'count' ? modeInput : 'never';
            const until = mode === 'date' ? normalizeDate(valueInput) : '';
            const maxOccurrences = mode === 'count' ? (__tmNormalizeTaskRepeatMaxOccurrences(valueInput) || 1) : 0;
            if (mode === 'date' && !until) {
                hint(__tmT("task.chooseTheRepeatEndDate"), 'warning');
                return;
            }
            if (draftMode) {
                await applyDraftRepeatRule({
                    ...current,
                    until,
                    maxOccurrences,
                    anchorDate: readTaskDate('completionTime') || readTaskDate('startDate') || todayKey,
                }, 'task-time-hub-until');
                return;
            }
            try {
                setBusy(true);
                await window.tmSetTaskRepeatRule?.(getEffectiveTaskId() || taskId, {
                    ...current,
                    until,
                    maxOccurrences,
                    anchorDate: readTaskDate('completionTime') || readTaskDate('startDate') || todayKey,
                }, { source: 'task-time-hub-until', allowMountedInactive: opts.allowMountedInactive });
                await refreshTask();
                await notifyChange({}, { kind: 'repeat' });
                hubState.editor = '';
                render();
            } catch (e) {
                hint(__tmT("task.endRuleUpdateFailed", { message: e.message }), 'error');
            } finally {
                setBusy(false);
            }
        };
        const openScheduleEditorFromHub = async () => {
            if (hideSchedule) return;
            const dateKey = readTaskDate('completionTime') || readTaskDate('startDate') || todayKey;
            const timeKey = getTimeFromSchedules() || '09:00';
            const start = makeDateTime(dateKey, timeKey);
            const end = new Date(start.getTime() + 60 * 60000);
            if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.openScheduleEditor === 'function') {
                await globalThis.__tmCalendar.openScheduleEditor({
                    taskId: getEffectiveTaskId() || taskId,
                    title: getTaskTitle(),
                    start: start.toISOString(),
                    end: end.toISOString(),
                    startDate: readTaskDate('startDate'),
                    completionTime: readTaskDate('completionTime'),
                    // Schedule refreshes replace the buttons, but keep this hub mounted.
                    anchorEl: popover,
                    forceNew: true,
                });
                await loadHubSchedules(true);
            } else {
                hint(__tmT("task.calendarModuleIsNotReady"), 'warning');
            }
        };

        document.body.appendChild(popover);
        if (externalClose) document.body.appendChild(externalClose);
        const unstack = typeof __tmModalStackBind === 'function'
            ? __tmModalStackBind(() => __tmCloseStandaloneTaskTimeHub('escape-stack'))
            : null;
        __tmStandaloneTaskTimeHub = { popover, trigger, abort, unstack, onClose: typeof opts.onClose === 'function' ? opts.onClose : null };
        try { trigger.classList.add('is-open'); } catch (e) {}
        render();
        try { __tmAnimatePopupIn(popover, { origin: 'top-left', duration: 150 }); } catch (e) {}
        void loadHubSchedules(false);

        on(popover, 'click', async (ev) => {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target || (busy && !(savingDate && target.closest('[data-tm-time-hub-date]')))) return;
            const repeatAction = target.closest('[data-tm-repeat-skip]');
            if (repeatAction && !draftMode) {
                ev.preventDefault();
                setBusy(true);
                try {
                    const patch = await __tmApplyTimeHubRepeatAction(getEffectiveTaskId() || taskId, repeatAction);
                    task = { ...task, ...patch };
                    hubState.monthDate = startOfMonth(parseDateKey(patch.completionTime || patch.startDate));
                    hubState.editor = '';
                    await notifyChange(patch, { kind: 'repeat' });
                } catch (error) { hint(error.message, 'error'); }
                finally { setBusy(false); if (popover.isConnected) render(); }
                return;
            }
            const checkinBtn = target.closest('[data-tm-checkin-date]');
            if (checkinBtn) {
                ev.preventDefault();
                ev.stopPropagation();
                if (checkinBtn.disabled || draftMode) return;
                setBusy(true);
                try {
                    task = await __tmToggleTaskTimeHubCheckin(task, checkinBtn.getAttribute('data-tm-checkin-date'));
                    await notifyChange({ repeatState: task.repeatState }, { kind: 'checkin' });
                } catch (error) { hint(__tmT("task.checkInFailed2", { value1: error.message || error }), 'error'); }
                finally { setBusy(false); render(); }
                return;
            }
            if (__tmHandleRollupDateClick(ev)) return;
            const monthOpenBtn = target.closest('[data-tm-time-hub-month-open]');
            if (monthOpenBtn) {
                try { ev.preventDefault(); } catch (e) {}
                hubState.editor = hubState.editor === 'month' ? '' : 'month';
                render();
                return;
            }
            const modeButton = target.closest('[data-tm-time-hub-date-mode]');
            if (modeButton) {
                ev.preventDefault();
                if (!canSetDateMode() || busy) return;
                setBusy(true);
                try {
                    const mode = modeButton.getAttribute('data-tm-time-hub-date-mode');
                    if (draftMode) {
                        task = { ...task, dateMode: mode, date_mode: mode };
                        if (mode === 'rollup') writeTaskDatesLocal({ startDate: '', completionTime: '' });
                    } else {
                        task = await window.tmSetTaskDateMode(getEffectiveTaskId() || taskId, mode);
                    }
                    hubState.rangeDrag = null;
                    await notifyChange({ dateMode: task.dateMode, startDate: task.startDate, completionTime: task.completionTime }, { kind: 'date-mode', draft: draftMode });
                } catch (error) { reportDateUpdateError(error); }
                finally { setBusy(false); render(); }
                return;
            }
            const selectingUntilFromCalendar = hubState.editor === 'end' && hubState.repeatEndMode === 'date'
                && !!target.closest('[data-tm-time-hub-date], [data-tm-time-hub-quick-date], [data-tm-time-hub-month]');
            if (!selectingUntilFromCalendar && __tmShouldDismissTaskTimeHubEditor(popover, hubState.editor, target)) {
                hubState.editor = '';
                render();
            }
            const closeBtn = target.closest('[data-tm-time-hub-close]');
            if (closeBtn) {
                try { ev.preventDefault(); } catch (e) {}
                __tmCloseStandaloneTaskTimeHub('close-button');
                return;
            }
            const tabBtn = target.closest('[data-tm-time-hub-tab]');
            if (tabBtn) {
                try { ev.preventDefault(); } catch (e) {}
                hubState.tab = String(tabBtn.getAttribute('data-tm-time-hub-tab') || 'date').trim() === 'schedule' ? 'schedule' : 'date';
                hubState.editor = '';
                render();
                if (hubState.tab === 'schedule') void loadHubSchedules(false);
                return;
            }
            const clearBtn = target.closest('[data-tm-time-hub-clear-date]');
            if (clearBtn) {
                try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
                const field = String(clearBtn.getAttribute('data-tm-time-hub-clear-date') || '').trim();
                if (field === 'completionTime' && __tmBlockRecurringDueDateClear(task)) return;
                if (singleDate || field === 'startDate' || field === 'completionTime') await updateDateField(field, '');
                return;
            }
            const quickDateBtn = target.closest('[data-tm-time-hub-quick-date]');
            if (quickDateBtn) {
                try { ev.preventDefault(); } catch (e) {}
                if (quickDateBtn.disabled || quickDateBtn.getAttribute('aria-disabled') === 'true') return;
                    const key = normalizeDate(quickDateBtn.getAttribute('data-tm-time-hub-quick-date') || '');
                    if (key && hubState.editor === 'end' && hubState.repeatEndMode === 'date') {
                        hubState.untilDraft = key;
                        hubState.monthDate = startOfMonth(parseDateKey(key) || new Date());
                        render();
                } else if (key) await updateDateField(hubState.activeField, key);
                return;
            }
            const monthStepBtn = target.closest('[data-tm-time-hub-year-step]');
            if (monthStepBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const delta = Number(monthStepBtn.getAttribute('data-tm-time-hub-year-step') || 0);
                const current = getHubMonthDate();
                const nextYear = Math.max(1000, Math.min(9999, current.getFullYear() + (delta || 0)));
                setHubMonthYear(nextYear, { close: false });
                return;
            }
            const monthPickBtn = target.closest('[data-tm-time-hub-month-pick]');
            if (monthPickBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const monthIndex = Number(monthPickBtn.getAttribute('data-tm-time-hub-month-pick') || 0);
                if (Number.isFinite(monthIndex) && monthIndex >= 0 && monthIndex <= 11) {
                    const current = getHubMonthDate();
                    setHubMonthDate(new Date(current.getFullYear(), monthIndex, 1, 12, 0, 0, 0));
                }
                return;
            }
            const dateCard = target.closest('[data-tm-time-hub-date-card]');
            if (dateCard) {
                try { ev.preventDefault(); } catch (e) {}
                const field = String(dateCard.getAttribute('data-tm-time-hub-date-card') || '').trim();
                if (field === 'startDate' || field === 'completionTime') {
                    hubState.activeField = field;
                    hubState.editor = '';
                    render();
                }
                return;
            }
            const monthBtn = target.closest('[data-tm-time-hub-month]');
            if (monthBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const delta = Number(monthBtn.getAttribute('data-tm-time-hub-month') || 0);
                hubState.monthDate = delta === 0 ? startOfMonth(parseDateKey(todayKey) || new Date()) : shiftMonth(getHubMonthDate(), delta);
                render();
                return;
            }
            const dayBtn = target.closest('[data-tm-time-hub-date]');
            if (dayBtn) {
                try { ev.preventDefault(); } catch (e) {}
                if (suppressNextDayClick) {
                    suppressNextDayClick = false;
                    return;
                }
                    const key = normalizeDate(dayBtn.getAttribute('data-tm-time-hub-date') || '');
                    if (key && hubState.editor === 'end' && hubState.repeatEndMode === 'date') {
                        hubState.untilDraft = key;
                        render();
                } else if (key) await updateDateField(hubState.activeField, key);
                return;
            }
            const cardBtn = target.closest('[data-tm-time-hub-card]');
            if (cardBtn) {
                try { ev.preventDefault(); } catch (e) {}
                if (cardBtn.disabled || cardBtn.getAttribute('aria-disabled') === 'true') return;
                const key = String(cardBtn.getAttribute('data-tm-time-hub-card') || '').trim();
                if (key === 'reminder') {
                    if (draftMode && typeof opts.onReminderDraftToggle === 'function') {
                        await opts.onReminderDraftToggle({ enabled: readReminderValue(), task });
                        render();
                        return;
                    }
                    try { await window.tmReminder?.(getEffectiveTaskId() || taskId); } finally {
                        await refreshTask();
                        await notifyChange({}, { kind: 'reminder' });
                        render();
                    }
                    return;
                }
                const nextEditor = hubState.editor === key ? '' : key;
                if (nextEditor === 'end') {
                    const rule = getRepeatRule();
                    hubState.untilDraft = normalizeDate(rule?.until || '');
                    hubState.repeatEndMode = rule?.maxOccurrences > 0 ? 'count' : (rule?.until ? 'date' : 'never');
                    hubState.repeatEndCountDraft = rule?.maxOccurrences || 1;
                    const untilMonth = parseDateKey(hubState.untilDraft || todayKey);
                    if (untilMonth) hubState.monthDate = startOfMonth(untilMonth);
                }
                hubState.editor = nextEditor;
                render();
                return;
            }
            const reminderBtn = target.closest('[data-tm-time-hub-reminder-open]');
            if (reminderBtn) {
                try { ev.preventDefault(); } catch (e) {}
                if (draftMode && typeof opts.onReminderDraftToggle === 'function') {
                    await opts.onReminderDraftToggle({ enabled: readReminderValue(), task });
                    hubState.editor = '';
                    render();
                    return;
                }
                try { await window.tmReminder?.(getEffectiveTaskId() || taskId); } finally {
                    await refreshTask();
                    await notifyChange({}, { kind: 'reminder' });
                    render();
                }
                return;
            }
            const repeatBtn = target.closest('[data-tm-time-hub-repeat]');
            if (repeatBtn) {
                try { ev.preventDefault(); } catch (e) {}
                await applyRepeatType(repeatBtn.getAttribute('data-tm-time-hub-repeat'));
                return;
            }
            const customRepeatBtn = target.closest('[data-tm-time-hub-repeat-custom]');
            if (customRepeatBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const initialTrigger = customRepeatBtn.getAttribute('data-tm-time-hub-repeat-custom');
                if (draftMode) {
                    if (typeof opts.onRepeatCustom === 'function') {
                        const result = await opts.onRepeatCustom({ task, rule: getRepeatRule(), initialTrigger, customOnly: true });
                        if (result) await applyDraftRepeatRule(result, 'task-time-hub-custom');
                    } else {
                        const result = await window.tmEditTaskRepeatRule?.(getEffectiveTaskId() || taskId, {
                            task,
                            draft: true,
                            title: __tmT("task.customRepeat"),
                            initialTrigger,
                            customOnly: true,
                        });
                        if (result) await applyDraftRepeatRule(result, 'task-time-hub-custom');
                    }
                    return;
                }
                const result = await window.tmEditTaskRepeatRule?.(getEffectiveTaskId() || taskId, { task, title: __tmT("task.customRepeat"), initialTrigger, customOnly: true, allowMountedInactive: opts.allowMountedInactive });
                if (result) {
                    await refreshTask();
                    await notifyChange({}, { kind: 'repeat' });
                    hubState.editor = '';
                    render();
                }
                return;
            }
            const endModeBtn = target.closest('[data-tm-time-hub-repeat-end-mode]');
            if (endModeBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const mode = String(endModeBtn.getAttribute('data-tm-time-hub-repeat-end-mode') || '').trim();
                if (mode === 'never') {
                    await applyRepeatEnd('never');
                } else {
                    hubState.repeatEndMode = mode === 'count' ? 'count' : 'date';
                    render();
                }
                return;
            }
            const untilApplyBtn = target.closest('[data-tm-time-hub-repeat-until-apply]');
            if (untilApplyBtn) {
                try { ev.preventDefault(); } catch (e) {}
                if (untilApplyBtn.disabled || untilApplyBtn.getAttribute('aria-disabled') === 'true') return;
                const input = popover.querySelector('[data-tm-time-hub-repeat-until-input]');
                await applyRepeatEnd('date', input instanceof HTMLInputElement ? input.value : '');
                return;
            }
            const countApplyBtn = target.closest('[data-tm-time-hub-repeat-count-apply]');
            if (countApplyBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const input = popover.querySelector('[data-tm-time-hub-repeat-count-input]');
                await applyRepeatEnd('count', input instanceof HTMLInputElement ? input.value : '1');
                return;
            }
            const addScheduleBtn = target.closest('[data-tm-time-hub-add-schedule]');
            if (addScheduleBtn) {
                try { ev.preventDefault(); } catch (e) {}
                await openScheduleEditorFromHub();
                return;
            }
            const toggleSchedulesBtn = target.closest('[data-tm-time-hub-toggle-schedules]');
            if (toggleSchedulesBtn) {
                try { ev.preventDefault(); } catch (e) {}
                hubState.scheduleExpanded = !hubState.scheduleExpanded;
                render();
                return;
            }
            const editScheduleBtn = target.closest('[data-tm-time-hub-edit-schedule]');
            if (editScheduleBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const sid = String(editScheduleBtn.getAttribute('data-tm-time-hub-edit-schedule') || '').trim();
                if (sid && globalThis.__tmCalendar?.openScheduleEditorById) await globalThis.__tmCalendar.openScheduleEditorById(sid);
                return;
            }
            const deleteScheduleBtn = target.closest('[data-tm-time-hub-delete-schedule]');
            if (deleteScheduleBtn) {
                try { ev.preventDefault(); } catch (e) {}
                const sid = String(deleteScheduleBtn.getAttribute('data-tm-time-hub-delete-schedule') || '').trim();
                if (sid && globalThis.__tmCalendar?.deleteScheduleById) {
                    await globalThis.__tmCalendar.deleteScheduleById(sid, { closeModal: false });
                    await loadHubSchedules(true);
                }
            }
        });
        on(popover, 'input', (ev) => {
            const target = ev.target instanceof Element ? ev.target : null;
            const input = target?.closest?.('[data-tm-time-hub-year-input]');
            if (!(input instanceof HTMLInputElement)) return;
            const raw = String(input.value || '').trim();
            if (/^\d{4}$/.test(raw)) {
                setHubMonthYear(raw, { close: false });
            }
        });
        on(popover, 'focusout', (ev) => {
            const target = ev.target instanceof Element ? ev.target : null;
            const input = target?.closest?.('[data-tm-time-hub-year-input]');
            if (!(input instanceof HTMLInputElement)) return;
            const raw = String(input.value || '').trim();
            if (/^\d{4}$/.test(raw)) return;
            input.value = String(getHubMonthDate().getFullYear());
        });
        on(popover, 'pointerdown', (ev) => {
            if (singleDate || hubState.editor === 'end' || isCheckin() || isDateRollup()) return;
            const target = ev.target instanceof Element ? ev.target : null;
            const dayBtn = target?.closest?.('[data-tm-time-hub-date]');
            if (!(dayBtn instanceof HTMLElement)) return;
            const key = normalizeDate(dayBtn.getAttribute('data-tm-time-hub-date') || '');
            if (!key) return;
            if (ev.button != null && ev.button !== 0) return;
            hubState.rangeDrag = { anchor: key, current: key, moved: false };
            suppressNextDayClick = false;
            try { dayBtn.setPointerCapture?.(ev.pointerId); } catch (e) {}
        });
        on(popover, 'pointermove', (ev) => {
            if (!hubState.rangeDrag) return;
            const hit = document.elementFromPoint(Number(ev.clientX) || 0, Number(ev.clientY) || 0);
            const dayBtn = hit instanceof Element ? hit.closest('[data-tm-time-hub-date]') : null;
            if (!(dayBtn instanceof HTMLElement)) return;
            const key = normalizeDate(dayBtn.getAttribute('data-tm-time-hub-date') || '');
            if (!key || key === hubState.rangeDrag.current) return;
            hubState.rangeDrag = { ...hubState.rangeDrag, current: key, moved: key !== hubState.rangeDrag.anchor };
            render();
        });
        on(window, 'pointerup', async () => {
            const drag = hubState.rangeDrag;
            hubState.rangeDrag = null;
            if (!drag || (busy && !savingDate)) return;
            suppressNextDayClick = true;
            try { setTimeout(() => { suppressNextDayClick = false; }, 250); } catch (e) {}
            if (!drag.moved) await updateDateField(hubState.activeField, drag.anchor);
            else await updateDateRange(drag.anchor, drag.current);
        });
        on(popover, 'keydown', async (ev) => {
            const target = ev.target instanceof Element ? ev.target : null;
            if (String(ev.key || '') !== 'Enter') return;
            const yearInput = target?.closest?.('[data-tm-time-hub-year-input]');
            if (yearInput instanceof HTMLInputElement) {
                try { ev.preventDefault(); } catch (e) {}
                const raw = String(yearInput.value || '').trim();
                if (/^\d{4}$/.test(raw)) {
                    setHubMonthYear(raw, { close: false });
                } else {
                    yearInput.value = String(getHubMonthDate().getFullYear());
                }
                return;
            }
            const card = target?.closest?.('[data-tm-time-hub-date-card]');
            if (card) {
                try { ev.preventDefault(); } catch (e) {}
                card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            }
        });
        const isTimeHubInside = (ev) => {
            const path = typeof ev?.composedPath === 'function' ? ev.composedPath() : [];
            if (path.includes(popover) || path.includes(trigger)) return true;
            if (externalClose && (path.includes(externalClose) || externalClose.contains(ev?.target))) return true;
            // Inline Quickbar chips can sit below the editor layer that receives the click.
            if (typeof opts.isAnchorInteraction === 'function' && opts.isAnchorInteraction(ev)) return true;
            const target = ev?.target;
            if (target instanceof Element && target.closest('.tm-repeat-modal')) return true;
            const targetIsNode = target instanceof Node;
            return (targetIsNode && popover.contains(target)) || (targetIsNode && trigger.contains(target));
        };
        const closeTimeHubFromOutside = (ev, reason) => {
            if (isTimeHubInside(ev)) return;
            if (busy) {
                if (reason === 'outside') {
                    try { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); } catch (e) {}
                }
                return;
            }
            __tmCloseStandaloneTaskTimeHub(reason);
        };
        // Opening can happen between pointerdown and click. Keep that gesture inside
        // even when the editor redraws its trigger or the pointer moves on release.
        const ignoreSyntheticOutsideClickUntil = mobileQuickAdd ? Date.now() + 400 : 0;
        let pointerStartedInside = true;
        on(window, 'pointerdown', (ev) => {
            pointerStartedInside = isTimeHubInside(ev);
            closeTimeHubFromOutside(ev, 'outside');
        }, { capture: true });
        on(window, 'click', (ev) => {
            const isInsideGesture = pointerStartedInside && ev.detail > 0;
            pointerStartedInside = false;
            const isOpeningSyntheticClick = mobileQuickAdd
                && ev.isTrusted === false
                && ev.detail === 0
                && Date.now() < ignoreSyntheticOutsideClickUntil;
            if (!isInsideGesture && !isOpeningSyntheticClick) closeTimeHubFromOutside(ev, 'outside-click');
        }, { capture: true });
        on(document, 'keydown', (ev) => {
            if (ev.key === 'Escape' && !ev.defaultPrevented && !document.querySelector('.tm-repeat-modal')) __tmCloseStandaloneTaskTimeHub('escape');
        });
        on(window, 'resize', () => {
            position();
            positionEditorPanel();
        }, { capture: true });
        if ((quickAddInput || externalClose) && window.visualViewport) {
            on(window.visualViewport, 'resize', position);
            on(window.visualViewport, 'scroll', position);
        }
        on(window, 'scroll', (ev) => {
            const target = ev?.target;
            if (target instanceof Node && popover.contains(target)) return;
            position();
            positionEditorPanel();
        }, { capture: true });
        if (singleDate) return popover;
        const unbindDateMode = __tmBindTaskDateModeUpdates(popover, () => task, updated => {
            task = updated;
            if (isDateRollup()) hubState.rangeDrag = null;
            render();
        });
        abort.signal.addEventListener('abort', unbindDateMode, { once: true });
        on(window, 'tm:calendar-schedule-updated', () => {
            void loadHubSchedules(true);
        });
        return popover;
    }

    // null cancels, an empty string explicitly clears the value (also for mixed selections).
    window.tmPickCustomDate = function(anchor, name, currentValue, options = {}) {
        const value = __tmIsCustomDateValue(currentValue) ? String(currentValue || '').trim() : '';
        return new Promise((resolve, reject) => {
            __tmOpenStandaloneTaskTimeHub('', anchor, {
                draft: true, hideReminder: true, hideRepeat: true,
                ariaLabel: name || __tmT("calendar.date"),
                singleDate: { value, allowClear: options.batch || !!currentValue, pick: resolve },
                isAnchorInteraction: options.isAnchorInteraction,
                onClose: () => resolve(null),
            }).then(popover => { if (!popover) resolve(null); }, reject);
        });
    };

    window.tmOpenTaskTimeHub = async function(taskIdOrBlockId, anchorOrEvent = null, options = {}) {
        return await __tmOpenStandaloneTaskTimeHub(taskIdOrBlockId, anchorOrEvent, options);
    };

    function __tmBuildTaskDetailWhiteboardOutlineChipHtml(model, detailTip, options = {}) {
        const item = (model && typeof model === 'object') ? model : null;
        if (!item || !Array.isArray(item.nodes) || !item.nodes.length) return '';
        const tip = typeof detailTip === 'function'
            ? detailTip
            : (label, tipOpts = {}) => __tmBuildTooltipAttrs(label, {
                side: 'bottom',
                ...((tipOpts && typeof tipOpts === 'object') ? tipOpts : {}),
            });
        const total = Math.max(0, Number(item.stats?.total || item.nodes.length) || 0);
        const done = Math.max(0, Math.min(total, Number(item.stats?.done || 0) || 0));
        const outlineLabel = __tmT("task.whiteboardPath");
        const doneLabel = __tmT("ai.completed");
        const open = !!(options && typeof options === 'object' && options.open === true);
        const label = total ? `${done}/${total}` : '';
        return `
            <button type="button"
                class="bc-btn bc-btn--sm tm-task-detail-core-chip tm-task-detail-core-chip--whiteboard-outline ${open ? 'is-open' : ''}"
                data-tm-detail-whiteboard-outline-toggle
                aria-haspopup="dialog"
                aria-expanded="${open ? 'true' : 'false'}"
                ${tip(total ? `${outlineLabel}: ${doneLabel} ${done}/${total}` : outlineLabel, { ariaLabel: false })}>
                <span class="tm-task-detail-core-chip__face" data-tm-detail-whiteboard-outline-toggle-face>
                    ${__tmRenderTaskDetailPhosphorIcon('target', 16)}
                    ${label ? `<span class="tm-task-detail-core-chip__text">${esc(label)}</span>` : ''}
                </span>
            </button>
        `;
    }

    function __tmBuildTaskDetailWhiteboardOutlineNodeHtml(node, detailTip) {
        const item = (node && typeof node === 'object') ? node : null;
        if (!item) return '';
        const id = String(item.id || '').trim();
        const docId = String(item.docId || '').trim();
        if (!id || !docId) return '';
        const tip = typeof detailTip === 'function'
            ? detailTip
            : (label, tipOpts = {}) => __tmBuildTooltipAttrs(label, {
                side: 'bottom',
                ...((tipOpts && typeof tipOpts === 'object') ? tipOpts : {}),
            });
        const titlePresentation = API.getTaskTitlePresentation(item.markdown || item.title, __tmT("kernel.task"));
        const title = titlePresentation.text;
        const x = Number(item.x) || 0;
        const y = Number(item.y) || 0;
        const w = Math.max(72, Number(item.w) || 156);
        const h = Math.max(24, Number(item.h) || 32);
        const displayTask = globalThis.__tmTaskStore?.getProjected?.(id)
            || globalThis.__tmTaskBoundary?.getTask?.(id) || item;
        const taskClosed = __tmIsTaskClosedForDisplay(displayTask);
        const classes = [
            'tm-task-detail-whiteboard-outline-node',
            taskClosed ? 'is-done' : '',
            item.current ? 'is-current' : '',
            item.next ? 'is-next' : '',
        ].filter(Boolean).join(' ');
        const checkboxHtml = __tmRenderTaskCheckbox(id, item, {
            checked: taskClosed,
            disabled: item.snapshot === true,
            stopMouseDown: true,
            stopPointerDown: true,
            stopClick: true,
            title: item.snapshot === true ? __tmT("task.snapshotTaskCannotBeCheckedDirectly") : __tmT("task.completionStatus"),
            onchange: "this.dispatchEvent(new CustomEvent('tm-outline-done-change', { bubbles: true, detail: { checked: this.checked } }))",
        });
        return `
            <div
                class="${esc(classes)}"
                role="button"
                tabindex="0"
                data-tm-detail-whiteboard-outline-node
                data-task-id="${esc(id)}"
                data-doc-id="${esc(docId)}"
                aria-label="${esc(__tmT("task.goToWhiteboard", { title: title }))}"
                style="left:${x.toFixed(2)}px;top:${y.toFixed(2)}px;width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;"
                ${tip(title, { ariaLabel: false })}>
                <span class="tm-task-detail-whiteboard-outline-node__check" data-tm-detail-whiteboard-outline-check onpointerdown="event.stopPropagation()" onmousedown="event.stopPropagation()" onclick="event.stopPropagation()">${checkboxHtml}</span>
                <span class="tm-task-detail-whiteboard-outline-node__title" title="${esc(title)}">${titlePresentation.html}</span>
            </div>
        `;
    }

    function __tmBuildTaskDetailWhiteboardOutlineBodyHtml(model, detailTip) {
        const item = (model && typeof model === 'object') ? model : null;
        if (!item || !Array.isArray(item.nodes) || !item.nodes.length) return '';
        const width = Math.max(160, Math.ceil(Number(item.width) || 0));
        const height = Math.max(80, Math.ceil(Number(item.height) || 0));
        const edgesHtml = (Array.isArray(item.edges) ? item.edges : []).map((edge) => {
            const d = String(edge?.d || '').trim();
            if (!d) return '';
            return `<path class="tm-task-detail-whiteboard-outline-edge" d="${esc(d)}" data-from="${esc(String(edge.from || '').trim())}" data-to="${esc(String(edge.to || '').trim())}"></path>`;
        }).join('');
        const nodesHtml = item.nodes.map((node) => __tmBuildTaskDetailWhiteboardOutlineNodeHtml(node, detailTip)).join('');
        return `
            <div class="tm-task-detail-whiteboard-outline-scroll" data-tm-detail-whiteboard-outline-scroll>
                <div class="tm-task-detail-whiteboard-outline-map" data-doc-id="${esc(String(item.docId || '').trim())}" style="width:${width}px;height:${height}px;">
                    <svg class="tm-task-detail-whiteboard-outline-edges" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">
                        ${edgesHtml}
                    </svg>
                    <div class="tm-task-detail-whiteboard-outline-nodes">${nodesHtml}</div>
                </div>
            </div>
        `;
    }

    function __tmBuildTaskDetailWhiteboardOutlineScopeSelectHtml(options, activeScope) {
        const items = Array.isArray(options) ? options : [];
        if (items.length <= 1) return '';
        const current = String(activeScope || '').trim();
        const currentItem = items.find((item) => String(item?.value || '').trim() === current) || items[0] || {};
        const currentLabel = String(currentItem?.label || currentItem?.value || current || '').trim();
        return `
            <div class="tm-task-detail-whiteboard-outline-scope-select" data-tm-detail-whiteboard-outline-scope-select data-value="${esc(current)}">
                <button type="button" class="bc-btn bc-btn--sm tm-task-detail-whiteboard-outline-scope-trigger" data-tm-detail-whiteboard-outline-scope-trigger aria-haspopup="listbox" aria-expanded="false" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.switchWhiteboardPath")}">
                    <span class="tm-task-detail-whiteboard-outline-scope-trigger__label" data-tm-detail-whiteboard-outline-scope-label>${esc(currentLabel)}</span>
                    <span class="tm-task-detail-whiteboard-outline-scope-trigger__chevron" aria-hidden="true">${__tmRenderLucideIcon('caret-down', '', { size: 12 })}</span>
                </button>
                <div class="bc-select-menu tm-task-detail-whiteboard-outline-scope-menu" data-tm-detail-whiteboard-outline-scope-menu role="listbox" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.switchWhiteboardPath")}" hidden>
                    ${items.map((item) => {
                    const value = String(item?.value || '').trim();
                    const label = String(item?.label || value).trim();
                    if (!value) return '';
                    const selected = value === current;
                    return `<button class="bc-select-option tm-task-detail-whiteboard-outline-scope-option ${selected ? 'is-selected' : ''}" type="button" role="option" aria-selected="${selected ? 'true' : 'false'}" data-tm-detail-whiteboard-outline-scope-option data-value="${esc(value)}" data-label="${esc(label)}"><span>${esc(label)}</span><span class="bc-select-option__check tm-selection-check" aria-hidden="true"></span></button>`;
                }).join('')}
                </div>
            </div>
        `;
    }

    function __tmBuildTaskDetailWhiteboardOutlineHtml(model, detailTip, options = {}) {
        const item = (model && typeof model === 'object') ? model : null;
        if (!item || !Array.isArray(item.nodes) || !item.nodes.length) return '';
        const opts = (options && typeof options === 'object') ? options : {};
        const total = Math.max(0, Number(item.stats?.total || item.nodes.length) || 0);
        const done = Math.max(0, Math.min(total, Number(item.stats?.done || 0) || 0));
        const outlineLabel = __tmT("task.whiteboardPath");
        const activeScope = String(item.scope || item.location?.scope || '').trim() || 'board';
        const scopeSelectHtml = __tmBuildTaskDetailWhiteboardOutlineScopeSelectHtml(opts.scopeOptions, activeScope);
        return `
            <div class="tm-task-detail-whiteboard-outline" data-tm-detail-whiteboard-outline-section>
                <div class="tm-task-detail-section-head">
                    <div class="tm-task-detail-section-title">${esc(outlineLabel)}</div>
                    <div class="tm-task-detail-section-tools">
                        ${scopeSelectHtml}
                        <span class="tm-task-detail-section-count" data-tm-detail-whiteboard-outline-count>${esc(`${done}/${total}`)}</span>
                    </div>
                </div>
                ${__tmBuildTaskDetailWhiteboardOutlineBodyHtml(item, detailTip)}
            </div>
        `;
    }

    function __tmSyncTaskDetailWhiteboardOutlineSection(root, task, detailTip, options = {}) {
        const panel = root instanceof HTMLElement ? root : null;
        const tid = String(task?.id || panel?.dataset?.tmDetailTaskId || panel?.__tmTaskDetailTaskId || '').trim();
        if (!panel || !tid) return false;
        const existingChip = panel.querySelector('[data-tm-detail-whiteboard-outline-toggle]');
        const open = !!(options && typeof options === 'object' && options.open === true);
        const model = (typeof __tmBuildWhiteboardTaskOutlineModel === 'function')
            ? __tmBuildWhiteboardTaskOutlineModel(tid)
            : null;
        if (!model) {
            try { existingChip?.remove?.(); } catch (e) {}
            return false;
        }
        const chipHtml = __tmBuildTaskDetailWhiteboardOutlineChipHtml(model, detailTip, { open });
        if (existingChip instanceof HTMLElement) {
            const wrap = document.createElement('div');
            wrap.innerHTML = chipHtml.trim();
            const nextChip = wrap.firstElementChild;
            if (nextChip instanceof HTMLElement) {
                try { Array.from(existingChip.attributes).forEach((attr) => existingChip.removeAttribute(attr.name)); } catch (e) {}
                try { Array.from(nextChip.attributes).forEach((attr) => existingChip.setAttribute(attr.name, attr.value)); } catch (e) {}
                existingChip.innerHTML = nextChip.innerHTML;
            } else existingChip.outerHTML = chipHtml;
        }
        else {
            const coreMeta = panel.querySelector('.tm-task-detail-core-meta');
            const focusSummaryBtn = panel.querySelector('[data-tm-detail-focus-summary-trigger]');
            if (focusSummaryBtn instanceof HTMLElement && chipHtml) focusSummaryBtn.insertAdjacentHTML('afterend', chipHtml);
            else if (coreMeta instanceof HTMLElement && chipHtml) coreMeta.insertAdjacentHTML('beforeend', chipHtml);
        }
        return true;
    }

    const __tmTaskDetailFocusRoots = new Set();

    function __tmDisposeTaskDetailRoot(root) {
        if (!(root instanceof Element)) return false;
        const section = root.querySelector?.('[data-tm-detail-focus-stats]');
        if (section instanceof HTMLElement) {
            try { section.dataset.tmFocusStatsRequest = `disposed:${Date.now()}`; } catch (e) {}
        }
        try { root.__tmTaskDetailFocusAbortController?.abort?.(); } catch (e) {}
        try { root.__tmTaskDetailAbortController?.abort?.(); } catch (e) {}
        root.__tmTaskDetailUnstack?.();
        delete root.dataset.tmDetailSubtaskReorder;
        const detailSheet = root.closest?.('#tmTaskDetailSheet');
        if (detailSheet instanceof HTMLElement) {
            detailSheet.removeAttribute('data-tm-detail-subtask-reorder-sheet');
            detailSheet.classList.remove('tm-task-detail-sheet--subtask-reordering');
        }
        delete root.__tmTaskDetailUnstack;
        __tmTaskDetailFocusRoots.delete(root);
        try { delete root.__tmTaskDetailAbortController; } catch (e) {}
        try { delete root.__tmTaskDetailFocusAbortController; } catch (e) {}
        try { delete root.__tmTaskDetailTask; } catch (e) {}
        try { delete root.__tmTaskDetailTaskId; } catch (e) {}
        return true;
    }

    function __tmDisposeTaskDetailRuntime(container = null) {
        const host = container instanceof Element ? container : null;
        let disposed = 0;
        Array.from(__tmTaskDetailFocusRoots).forEach((root) => {
            if (host && root !== host && !host.contains(root)) return;
            if (__tmDisposeTaskDetailRoot(root)) disposed += 1;
        });
        if (!host) __tmTaskDetailFocusRoots.clear();
        return disposed;
    }

    globalThis.__tmDisposeTaskDetailRoot = __tmDisposeTaskDetailRoot;
    globalThis.__tmDisposeTaskDetailRuntime = __tmDisposeTaskDetailRuntime;

    function __tmFormatTaskDetailFocusDuration(seconds) {
        const minutes = Math.max(0, Math.round((Number(seconds) || 0) / 60));
        if (minutes < 60) return __tmT("task.min2", { minutes: minutes });
        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;
        return rest ? __tmT("task.hMin", { hours: hours, rest: rest }) : __tmT("calendar.h", { hours: hours });
    }

    function __tmFormatTaskDetailFocusDayLabel(dateKey) {
        const key = String(dateKey || '').trim().slice(0, 10);
        const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
        if (!matched) return key || __tmT("homepage.dateUnknown");
        const today = new Date();
        const pad = (value) => String(value).padStart(2, '0');
        const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
        const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
        const yesterdayKey = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;
        if (key === todayKey) return __tmT("common.today");
        if (key === yesterdayKey) return __tmT("task.yesterday");
        const year = Number(matched[1]);
        const month = Number(matched[2]);
        const day = Number(matched[3]);
        return year === today.getFullYear() ? __tmT("date.monthDay", { month: month, day: day }) : __tmT("date.fullDate", { year: year, month: month, day: day });
    }

    function __tmBuildTaskDetailFocusRecordRows(buckets) {
        return (Array.isArray(buckets) ? buckets : [])
            .map((bucket) => {
                const key = String(bucket?.key || '').trim().slice(0, 10);
                const focusSec = Math.max(0, Number(bucket?.focusSec) || 0);
                if (!(focusSec > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
                return {
                    key,
                    focusSec,
                    countdownCount: Math.max(0, Math.round(Number(bucket?.countdownSessionCount) || 0)),
                    stopwatchCount: Math.max(0, Math.round(Number(bucket?.stopwatchSessionCount) || 0)),
                    focusSessionCount: Math.max(0, Math.round(Number(bucket?.focusSessionCount) || 0)),
                };
            })
            .filter(Boolean)
            .sort((a, b) => b.key.localeCompare(a.key));
    }

    function __tmRenderTaskDetailFocusRecordRows(rows) {
        const list = Array.isArray(rows) ? rows : [];
        if (!list.length) return `<div class="tm-focus-records-empty">${__tmT("task.noFocusRecordsYet")}</div>`;
        return list.map((row) => {
            const counts = [];
            if (row.countdownCount > 0) counts.push(__tmT("task.pomodoros", { countdownCount: row.countdownCount }));
            if (row.stopwatchCount > 0) counts.push(__tmT("task.stopwatchSessions", { stopwatchCount: row.stopwatchCount }));
            if (!counts.length && row.focusSessionCount > 0) counts.push(__tmT("task.focusSessions", { focusSessionCount: row.focusSessionCount }));
            return `
                <div class="tm-focus-records-row">
                    <span class="tm-focus-records-day">
                        <span class="tm-focus-records-date">${esc(__tmFormatTaskDetailFocusDayLabel(row.key))}</span>
                        ${counts.length ? `<span class="tm-focus-records-meta">· ${esc(counts.join(' · '))}</span>` : ''}
                    </span>
                    <span class="tm-focus-records-duration">${esc(__tmFormatTaskDetailFocusDuration(row.focusSec))}</span>
                </div>
            `;
        }).join('');
    }

    function __tmIsTaskDetailFocusStatisticsAvailable() {
        const service = globalThis.__tmFocusStatisticsService;
        return !!(service && typeof service.queryFocus === 'function'
            && (typeof service.isAvailable !== 'function' || service.isAvailable() === true));
    }

    function __tmRenderTaskDetailFocusStats(section, detail) {
        if (!(section instanceof HTMLElement)) return false;
        const self = detail?.self || {};
        const descendants = detail?.descendants || {};
        const combined = detail?.combined || {};
        const combinedFocusSec = Number(combined.focusSec);
        if (!Number.isFinite(combinedFocusSec) || combinedFocusSec <= 0) {
            section.hidden = true;
            section.innerHTML = '';
            return false;
        }
        const expanded = section.querySelector('[data-tm-detail-section-toggle]')?.getAttribute('aria-expanded') !== 'false';
        const taskId = String(detail?.taskID || section.dataset?.taskId || '').trim();
        const items = [
            [__tmT("task.self"), self.focusSec],
            [__tmT("calendar.subtasks"), descendants.focusSec],
            [__tmT("task.total2"), combinedFocusSec],
        ];
        const statsHtml = items.map(([label, seconds], index) => {
            const numericSeconds = Math.max(0, Number(seconds) || 0);
            const interactive = index === 0 && numericSeconds > 0 && !!taskId;
            const head = `<span class="tm-task-detail-focus-stat-head"><span class="tm-task-detail-focus-stat-label">${esc(label)}</span>${interactive ? '<span class="tm-task-detail-focus-stat-chevron" aria-hidden="true">›</span>' : ''}</span>`;
            const value = `<span class="tm-task-detail-focus-stat-value">${esc(__tmFormatTaskDetailFocusDuration(numericSeconds))}</span>`;
            if (interactive) {
                return `<button type="button" class="tm-task-detail-focus-stat tm-task-detail-focus-stat--records" data-tm-detail-focus-records="${esc(taskId)}" data-tm-detail-focus-records-target="${Math.round(numericSeconds)}" aria-haspopup="dialog" aria-expanded="false" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.viewFocusRecords")}">${head}${value}</button>`;
            }
            return `<div class="tm-task-detail-focus-stat">${head}${value}</div>`;
        }).join('');
        section.innerHTML = `
            <div class="tm-task-detail-section-head">
                <button type="button" class="tm-task-detail-section-toggle" data-tm-detail-section-toggle aria-expanded="${expanded ? 'true' : 'false'}">
                    <span class="tm-task-detail-section-title">${__tmT("kernel.focusStatistics")}</span>
                    <span class="tm-task-detail-section-chevron" aria-hidden="true">${__tmPhosphorBoldSvg('caret-down', { size: 14, className: 'tm-task-detail-section-chevron__svg' })}</span>
                </button>
            </div>
            <div class="tm-task-detail-focus-stats">${statsHtml}</div>
        `;
        section.hidden = false;
        section.classList.toggle('is-collapsed', !expanded);
        Array.from(section.children).forEach((child, index) => {
            if (child instanceof HTMLElement && index > 0) child.hidden = !expanded;
        });
        return true;
    }

    async function __tmLoadTaskDetailFocusStats(root, task) {
        const section = root?.querySelector?.('[data-tm-detail-focus-stats]');
        const taskId = String(task?.id || '').trim();
        if (!(section instanceof HTMLElement) || !taskId) return false;
        // 统计卡片会被整体重绘，旧的记录弹窗没有可用的锚点，先关闭再重新加载。
        try { root.__tmTaskDetailCloseFocusRecordsPopover?.(); } catch (e) {}
        const service = globalThis.__tmFocusStatisticsService;
        if (!__tmIsTaskDetailFocusStatisticsAvailable()) {
            return __tmRenderTaskDetailFocusStats(section, null);
        }
        const requestId = `${taskId}:${Date.now()}`;
        section.dataset.tmFocusStatsRequest = requestId;
        try { root.__tmTaskDetailFocusAbortController?.abort?.(); } catch (e) {}
        const queryController = new AbortController();
        try { root.__tmTaskDetailFocusAbortController = queryController; } catch (e) {}
        const rootSignal = root.__tmTaskDetailAbortController?.signal || null;
        const abortQuery = () => {
            try { queryController.abort(); } catch (e) {}
        };
        rootSignal?.addEventListener?.('abort', abortQuery, { once: true });
        const options = {
            // 迁移、重建任务前的容器记录也属于累计专注，不能按当前块创建时间截断。
            from: '1970-01-01T00:00:00.000Z',
            to: new Date().toISOString(),
            bucket: 'none',
            groupBy: 'task',
            rootTaskID: taskId,
        };
        try {
            const result = await service.queryFocus(options, {
                channel: `task-detail:${taskId}`,
                isCurrent: () => section.dataset.tmFocusStatsRequest === requestId,
                signal: queryController.signal,
            });
            if (section.dataset.tmFocusStatsRequest !== requestId) return false;
            return __tmRenderTaskDetailFocusStats(section, result?.parentDetail);
        } catch (e) {
            if (section.dataset.tmFocusStatsRequest !== requestId) return false;
            return __tmRenderTaskDetailFocusStats(section, null);
        } finally {
            rootSignal?.removeEventListener?.('abort', abortQuery);
            if (root.__tmTaskDetailFocusAbortController === queryController) {
                try { delete root.__tmTaskDetailFocusAbortController; } catch (e) {}
            }
        }
    }

    function __tmRefreshOpenTaskDetailFocusStats(options = {}) {
        const availabilityChanged = options?.availabilityChanged === true;
        const available = __tmIsTaskDetailFocusStatisticsAvailable();
        let refreshed = 0;
        const rebuildTaskIDs = new Set();
        __tmTaskDetailFocusRoots.forEach((root) => {
            if (!(root instanceof HTMLElement) || !root.isConnected) {
                __tmTaskDetailFocusRoots.delete(root);
                return;
            }
            const task = root.__tmTaskDetailTask || null;
            const taskId = String(task?.id || root.dataset?.tmDetailTaskId || root.__tmTaskDetailTaskId || '').trim();
            if (!taskId) return;
            const section = root.querySelector('[data-tm-detail-focus-stats]');
            if (section instanceof HTMLElement) {
                Promise.resolve(__tmLoadTaskDetailFocusStats(root, task || { id: taskId })).catch(() => {});
                refreshed += 1;
                return;
            }
            if (availabilityChanged && available) rebuildTaskIDs.add(taskId);
        });
        rebuildTaskIDs.forEach((taskId) => {
            try {
                if (__tmRefreshVisibleTaskDetailForTask(taskId, {
                    forceRebuild: true,
                    source: 'tomato-stats-availability-changed',
                })) refreshed += 1;
            } catch (e) {}
        });
        return refreshed;
    }

    globalThis.__tmRefreshOpenTaskDetailFocusStats = __tmRefreshOpenTaskDetailFocusStats;

    function __tmGetTaskDetailLocationDocName(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        const docId = String(task?.root_id || task?.docId || '').trim();
        let resolvedName = '';
        const taskId = String(task?.id || task?.blockId || '').trim();
        if (taskId) {
            try {
                const projectedTask = globalThis.__tmTaskStore?.getProjected?.(taskId) || null;
                const projectedDocId = String(projectedTask?.root_id || projectedTask?.docId || '').trim();
                const projectedDocName = String(projectedTask?.docName || projectedTask?.doc_name || '').trim();
                if (projectedDocName && (!docId || !projectedDocId || projectedDocId === docId)) {
                    resolvedName = projectedDocName;
                }
            } catch (e) {}
        }
        if (docId && typeof __tmGetDocDisplayName === 'function') {
            try { resolvedName = resolvedName || String(__tmGetDocDisplayName(docId, '') || '').trim(); } catch (e) {}
        }
        return resolvedName || String(task?.docName || task?.doc_name || '').trim();
    }

    function __tmSyncTaskDetailLocationInPlace(panelEl, taskLike) {
        const panel = panelEl instanceof Element ? panelEl : null;
        const location = panel?.querySelector?.('.tm-task-detail-location');
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!(location instanceof HTMLElement) || !task) return false;
        const docName = __tmGetTaskDetailLocationDocName(task);
        const docChip = location.querySelector('[data-tm-detail="location-doc"]');
        if (docName && docChip instanceof HTMLElement) {
            docChip.innerHTML = `${__tmRenderLucideIcon('file-text')} ${esc(docName)}`;
        } else if (!docName && docChip instanceof HTMLElement) {
            docChip.remove();
        } else if (docName) {
            return false;
        }
        const headingChip = location.querySelector('[data-tm-detail="location-heading"]');
        const docId = String(task?.root_id || task?.docId || '').trim();
        const showHeadingLocation = !!__tmIsCollectedOtherBlockTask(task) || __tmDocHasAnyHeading(docId);
        if (showHeadingLocation && headingChip instanceof HTMLElement) {
            const headingLevel = String(task?.headingLevel || SettingsStore?.data?.taskHeadingLevel || 'h2').trim() || 'h2';
            const headingName = __tmNormalizeHeadingText(task?.h2 || task?.h2Name);
            const headingRawText = String(task?.h2 || task?.h2Name || '').trim();
            headingChip.innerHTML = __tmRenderHeadingLevelIconLabel(headingRawText || headingName || __tmT("common.none"), headingLevel, { size: 14 });
            if (typeof headingChip.setAttribute === 'function'
                && typeof headingChip.hasAttribute === 'function'
                && headingChip.hasAttribute('data-tm-floating-tooltip-label')) {
                headingChip.setAttribute('data-tm-floating-tooltip-label',
                    __tmBuildTaskDetailHeadingLocationTooltipLabel(headingRawText || headingName));
            }
        } else if (!showHeadingLocation && headingChip instanceof HTMLElement) {
            headingChip.remove();
        } else if (showHeadingLocation) {
            return false;
        }
        return true;
    }

    function __tmBuildTaskDetailHeadingLocationTooltipLabel(rawHeadingText) {
        const headingText = String(rawHeadingText || '').trim();
        const actionLabel = __tmT("calendar.clickToSwitchHeading");
        return headingText ? `${headingText} · ${actionLabel}` : actionLabel;
    }

    function __tmApplyVisibleTaskDetailLocationOverride(taskId, location = {}) {
        const tid = String(taskId || '').trim();
        const nextLocation = location && typeof location === 'object' ? location : {};
        const docId = String(nextLocation.docId || '').trim();
        const roots = tid && typeof __tmCollectVisibleTaskDetailRoots === 'function'
            ? __tmCollectVisibleTaskDetailRoots()
            : [];
        if (!tid || !docId || !roots.length) return false;
        let touched = false;
        roots.forEach((root) => {
            if (!(root instanceof HTMLElement)) return;
            const rootTaskId = String(
                root.dataset?.tmDetailTaskId
                || root.__tmTaskDetailTaskId
                || root.__tmTaskDetailTask?.id
                || ''
            ).trim();
            const matched = !!rootTaskId && __tmAreTaskDetailIdsEquivalent(rootTaskId, tid);
            if (!matched) return;
            const currentTask = root.__tmTaskDetailTask && typeof root.__tmTaskDetailTask === 'object'
                ? root.__tmTaskDetailTask
                : { id: rootTaskId };
            const docName = String(nextLocation.docName || '').trim()
                || __tmGetTaskDetailLocationDocName({ ...currentTask, root_id: docId, docId });
            const nextTask = {
                ...currentTask,
                id: String(currentTask.id || rootTaskId).trim(),
                root_id: docId,
                docId,
                doc_name: docName,
                docName,
            };
            if (Object.prototype.hasOwnProperty.call(nextLocation, 'headingId')) {
                const headingId = String(nextLocation.headingId || '').trim();
                if (!headingId || headingId === '__none__') {
                    nextTask.h2Id = '';
                    nextTask.h2 = '';
                    nextTask.h2Name = '';
                    nextTask.headingLevel = '';
                } else {
                    nextTask.h2Id = headingId;
                    if (String(nextLocation.headingName || '').trim()) {
                        nextTask.h2 = String(nextLocation.headingName || '').trim();
                        nextTask.h2Name = nextTask.h2;
                    }
                }
            }
            try { root.__tmTaskDetailTask = nextTask; } catch (e) {}
            try { root.dataset.tmDetailTaskId = rootTaskId; } catch (e) {}
            const synced = __tmSyncTaskDetailLocationInPlace(root, nextTask);
            if (!synced) return;
            try { __tmRememberTaskDetailLocationSignature(root, nextTask); } catch (e) {}
            touched = true;
        });
        return touched;
    }

    try { globalThis.__tmApplyVisibleTaskDetailLocationOverride = __tmApplyVisibleTaskDetailLocationOverride; } catch (e) {}

    function __tmBuildTaskDetailInnerHtml(task, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const embedded = !!opts.embedded;
        const floating = !!opts.floating;
        const closeable = !!opts.closeable;
        const circleCheckboxClass = SettingsStore.data.taskCheckboxCircleStyleEnabled === true
            ? ' tm-task-detail--task-checkbox-circle'
            : '';
        const useCompactHeaderActions = embedded;
        const detailTip = (label, tipOpts = {}) => __tmBuildTooltipAttrs(label, {
            side: 'bottom',
            ...((tipOpts && typeof tipOpts === 'object') ? tipOpts : {})
        });
        const isOtherBlock = __tmIsCollectedOtherBlockTask(task);
        const isSnapshotTask = __tmIsTaskDetailWhiteboardSnapshotTask(task);
        const statusOptions = __tmGetTaskDetailStatusOptions();
        const curStatus = __tmResolveTaskStatusId(task, statusOptions);
        const curStatusOption = statusOptions.find((o) => o.id === curStatus) || { id: curStatus, name: curStatus || __tmT("homepage.toDo"), color: '#757575' };
        const curPriority = String(task?.priority || '').trim().toLowerCase();
        const curPinned = !!task?.pinned;
        const tomatoEnabled = !!SettingsStore.data.enableTomatoIntegration;
        const focusStatisticsEnabled = tomatoEnabled && __tmIsTaskDetailFocusStatisticsAvailable();
        const curReminderSnapshot = tomatoEnabled ? __tmPeekTaskReminderSnapshotByAnyId(task) : null;
        const curHasReminder = tomatoEnabled && (curReminderSnapshot?.hasReminder === true || __tmHasReminderMark(task));
        const curReminderText = curHasReminder ? __tmFormatTaskDetailReminderText(task, curReminderSnapshot) : '';
        const taskStartDateValue = String(task?.startDate || task?.start_date || '').trim();
        const taskCompletionTimeValue = String(task?.completionTime || task?.completion_time || '').trim();
        const curRepeatRule = __tmGetTaskRepeatRule(task);
        const curRepeatSummary = __tmGetTaskRepeatSummary(curRepeatRule, {
            startDate: taskStartDateValue,
            completionTime: taskCompletionTimeValue,
        });
        const timeHubOptions = {
            startDate: taskStartDateValue,
            completionTime: taskCompletionTimeValue,
            hasReminder: curHasReminder,
            reminderText: curReminderText,
            repeatSummary: curRepeatSummary,
        };
        const timeHubHasValue = __tmTaskDetailTimeHubHasValue(task, timeHubOptions);
        const timeHubTip = __tmGetTaskDetailTimeHubLabel(task, timeHubOptions);
        const startValue = __tmNormalizeDateOnly(taskStartDateValue);
        const endValue = __tmNormalizeDateOnly(taskCompletionTimeValue);
        const durationValue = String(task?.duration || '').trim();
        const tomatoEstimateValue = __tmGetTaskTomatoEstimateCount(task);
        const focusSummaryValue = __tmGetTaskTomatoSummaryText(task);
        const remarkValue = __tmNormalizeRemarkMarkdown(__tmGetTaskDetailRemarkRaw(task));
        const whiteboardOutlineTaskId = String(task?.id || '').trim();
        const whiteboardOutlineModel = (typeof __tmBuildWhiteboardTaskOutlineModel === 'function')
            ? __tmBuildWhiteboardTaskOutlineModel(whiteboardOutlineTaskId)
            : null;
        const whiteboardOutlineChipHtml = whiteboardOutlineModel
            ? __tmBuildTaskDetailWhiteboardOutlineChipHtml(whiteboardOutlineModel, detailTip, { open: false })
            : '';
        const titleReadonly = isOtherBlock || isSnapshotTask;
        const titleReadonlyTip = isOtherBlock
            ? __tmT("task.editOtherBlockContentInTheOriginalDocument")
            : (isSnapshotTask ? __tmT("task.snapshotTaskTheSourceTaskWasDeleted") : '');
        const fsrsReviewHtml = (() => {
            if (titleReadonly || task?.done === true || !curRepeatRule.enabled || curRepeatRule.type !== 'fsrs') return '';
            if (__tmIsRecurringInstanceTask(task)) return '';
            const reviewedAt = new Date();
            const options = __tmBuildFsrsReviewPreviews(task, { reviewedAt });
            const goodOption = options.find((option) => option.rating === 3) || null;
            const goodDate = __tmFormatFsrsPreviewDate(goodOption?.completionTime, reviewedAt);
            return `
                <div class="tm-task-detail-fsrs" data-tm-detail-fsrs-review>
                    <div class="tm-task-detail-fsrs__meta">
                        <span>${__tmT("task.reviewFeedback")}</span>
                        <span>${__tmT("task.goodByDefaultNext")}<strong>${esc(goodDate)}</strong></span>
                    </div>
                    <div class="tm-task-detail-fsrs__row" role="group" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.fsrsReviewFeedback")}">
                        ${options.map((option) => {
                            const dateText = __tmFormatFsrsPreviewDate(option.completionTime, reviewedAt);
                            return `<button type="button" class="tm-task-detail-fsrs__btn tm-task-detail-fsrs__btn--${esc(option.tone)}${option.rating === 3 ? ' is-default' : ''}" data-tm-detail-fsrs-rating="${option.rating}" aria-label="${esc(__tmT("task.nextDue", { label: option.label, value2: option.completionTime || dateText }))}" title="${esc(__tmT("task.due2", { label: option.label, value2: option.completionTime || dateText }))}">
                                <span class="tm-task-detail-fsrs__label">${esc(option.label)}</span>
                                <span class="tm-task-detail-fsrs__due">${esc(dateText)}</span>
                            </button>`;
                        }).join('')}
                    </div>
                </div>
            `;
        })();
        const parentLineHtml = __tmBuildTaskDetailParentLineHtml(task);
        const docName = String(task?.docName || task?.doc_name || '').trim();
        const docId = String(task?.root_id || task?.docId || '').trim();
        const headingName = __tmNormalizeHeadingText(task?.h2 || task?.h2Name);
        const showHeadingLocation = !!isOtherBlock
            || __tmDocHasAnyHeading(docId);
        const children = __tmGetTaskDetailProjectedDirectChildren(task);
        const completedChildren = children.filter((child) => __tmIsTaskCompletedForProjection(child)
            || __tmIsTaskCanceled(child)).length;
        const customFieldDefs = __tmGetCustomFieldDefs();
        const configuredColumnOrder = Array.isArray(SettingsStore?.data?.columnOrder)
            ? SettingsStore.data.columnOrder
            : null;
        const defaultColumnOrder = __tmGetDefaultColumnOrder();
        const knownColumnKeys = typeof __tmGetKnownColumnKeys === 'function'
            ? __tmGetKnownColumnKeys()
            : null;
        const visibleColumnOrder = [];
        const visibleColumnSeen = new Set();
        const appendVisibleColumn = (key) => {
            const normalizedKey = String(key || '').trim();
            if (!normalizedKey || visibleColumnSeen.has(normalizedKey)) return;
            if (knownColumnKeys instanceof Set && !knownColumnKeys.has(normalizedKey)) return;
            visibleColumnSeen.add(normalizedKey);
            visibleColumnOrder.push(normalizedKey);
        };
        (configuredColumnOrder && configuredColumnOrder.length ? configuredColumnOrder : defaultColumnOrder).forEach(appendVisibleColumn);
        if (!visibleColumnOrder.length) defaultColumnOrder.forEach(appendVisibleColumn);
        const visibleColumnSet = new Set(visibleColumnOrder);
        const visibleCustomFieldDefs = customFieldDefs.filter((field) => {
            const colKey = __tmBuildCustomFieldColumnKey(field?.id);
            return !!colKey
                && visibleColumnSet.has(colKey)
                && __tmIsCustomFieldApplicableToTask(field, task);
        });
        const visibleOptionCustomFieldDefs = visibleCustomFieldDefs.filter((field) => String(field?.type || '').trim() !== 'text');
        const visibleTextCustomFieldDefs = visibleCustomFieldDefs.filter((field) => String(field?.type || '').trim() === 'text');
        const priorityOptions = [
            { value: '', label: __tmT("common.none") },
            { value: 'low', label: __tmT("common.low") },
            { value: 'medium', label: __tmT("common.medium") },
            { value: 'high', label: __tmT("common.high") },
        ];
        const customFieldsHtml = visibleOptionCustomFieldDefs.length
            ? `
                <div class="tm-task-detail-custom-fields">
                    ${visibleOptionCustomFieldDefs.map((field) => {
                        const fieldId = String(field?.id || '').trim();
                        if (!fieldId) return '';
                        return `
                            <div class="tm-task-detail-custom-field">
                                <span class="tm-task-detail-custom-field-label">${esc(String(field?.name || fieldId).trim() || fieldId)}</span>
                                <button type="button" class="tm-task-detail-custom-field-btn" data-tm-custom-field-anchor data-tm-detail-custom-field="${esc(fieldId)}">
                                    <span class="tm-task-detail-custom-field-value${field.type === 'date' ? ' tm-custom-date-button' : ''}">${__tmBuildCustomFieldDisplayHtml(field, __tmGetTaskCustomFieldValue(task, fieldId), { compactDate: true, emptyText: __tmT("common.notSet"), maxTags: String(field?.type || '').trim() === 'multi' ? 3 : 1 })}</span>
                                </button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `
            : '';
        const textCustomFieldByColumnKey = new Map();
        visibleTextCustomFieldDefs.forEach((field) => {
            const fieldId = String(field?.id || '').trim();
            const columnKey = __tmBuildCustomFieldColumnKey(fieldId);
            if (fieldId && columnKey) textCustomFieldByColumnKey.set(columnKey, field);
        });
        const detailColumnSectionsHtml = visibleColumnOrder.map((columnKey) => {
            if (columnKey === 'remark') return __tmBuildTaskDetailRemarkSectionHtml(remarkValue, detailTip);
            const field = textCustomFieldByColumnKey.get(columnKey);
            if (!field) return '';
            const fieldId = String(field?.id || '').trim();
            if (!fieldId) return '';
            const fieldName = String(field?.name || fieldId).trim() || fieldId;
            const fieldValue = String(__tmNormalizeCustomFieldValue(field, __tmGetTaskCustomFieldValue(task, fieldId)) || '').trim();
            return `
                <section class="tm-task-detail-section" data-tm-detail-collapsible-section data-tm-detail-custom-field="${esc(fieldId)}">
                    <div class="tm-task-detail-section-head">
                        <button type="button" class="tm-task-detail-section-toggle" data-tm-detail-section-toggle aria-expanded="true">
                            <span class="tm-task-detail-section-title">${esc(fieldName)}</span>
                            <span class="tm-task-detail-section-chevron" aria-hidden="true">${__tmPhosphorBoldSvg('caret-down', { size: 14, className: 'tm-task-detail-section-chevron__svg' })}</span>
                        </button>
                    </div>
                    <textarea class="bc-textarea tm-task-detail-custom-textarea" data-tm-detail-custom-text-field="${esc(fieldId)}" rows="1">${esc(fieldValue)}</textarea>
                </section>
            `;
        }).join('');
        let docLocationHtml = '';
        if (docName) {
            docLocationHtml = isOtherBlock
                ? `<span class="tm-checklist-meta-chip" data-tm-detail="location-doc" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.sourceDocument")}">${__tmRenderLucideIcon('file-text')} ${esc(docName)}</span>`
                : `<button type="button" class="tm-checklist-meta-chip tm-task-detail-location-chip" data-tm-detail="location-doc"${detailTip(__tmT("task.clickToSwitchDocument"), { ariaLabel: false })}>${__tmRenderLucideIcon('file-text')} ${esc(docName)}</button>`;
        }
        let headingLocationHtml = '';
        if (showHeadingLocation) {
            const headingLevel = String(task?.headingLevel || SettingsStore?.data?.taskHeadingLevel || 'h2').trim() || 'h2';
            const headingRawText = String(task?.h2 || task?.h2Name || '').trim();
            const headingLabelHtml = (text) => __tmRenderHeadingLevelIconLabel(text, headingLevel, { size: 14 });
            headingLocationHtml = isOtherBlock
                ? `<span class="tm-checklist-meta-chip" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.sourceLocation")}">${headingLabelHtml(headingRawText || headingName || task?.otherBlockTypeLabel || __tmT("common.none"))}</span>`
                : `<button type="button" class="tm-checklist-meta-chip tm-task-detail-location-chip" data-tm-detail="location-heading"${detailTip(__tmBuildTaskDetailHeadingLocationTooltipLabel(headingRawText || headingName), { ariaLabel: false })}>${headingLabelHtml(headingRawText || headingName || __tmT("common.none"))}</button>`;
        }
        const jumpLocationHtml = `<button type="button" class="tm-checklist-meta-chip tm-task-detail-location-chip" data-tm-detail="jump"${detailTip(__tmT("task.goToTask"), { ariaLabel: false })}>${__tmT("task.go", { value1: __tmRenderLucideIcon('map-pin') })}</button>`;
        const locationHtml = `
                <div class="tm-task-detail-location">
                    <div class="tm-task-detail-location-docline">
                        ${docLocationHtml}
                        ${jumpLocationHtml}
                    </div>
                    ${headingLocationHtml}
                </div>
            `;
        const headerActionsHtml = `
                <div class="tm-task-detail-header-actions">
                    <button class="bc-btn bc-btn--sm tm-task-detail-icon-btn tm-task-detail-note-view-btn" type="button" data-tm-detail="note-view"${detailTip(__tmT("task.inNoteView"), { ariaLabel: __tmT("task.openInNoteView") })}>${__tmRenderTaskDetailPhosphorIcon('book-open-text')}</button>
                    <button class="bc-btn bc-btn--sm tm-task-detail-icon-btn" type="button" data-tm-detail="more"${detailTip(__tmT("settings.moreActions"), { ariaLabel: __tmT("task.moreTaskActions") })}>${__tmRenderLucideIcon('dots-three')}</button>
                    ${useCompactHeaderActions ? '' : `<button class="bc-btn bc-btn--sm tm-task-detail-icon-btn" type="button" data-tm-detail="save"${detailTip(__tmT("common.save"), { ariaLabel: __tmT("task.saveTaskDetails") })}>${__tmRenderLucideIcon('save')}</button>`}
                    ${useCompactHeaderActions ? '' : ((floating || closeable || !embedded) ? `<button class="bc-btn bc-btn--sm tm-task-detail-close-btn tm-task-detail-icon-btn" type="button" data-tm-detail="close"${detailTip(__tmT("common.close"), { ariaLabel: __tmT("task.closeTaskDetails") })}>${__tmRenderLucideIcon('x')}</button>` : '')}
                </div>
            `;
        return `
            <div class="${embedded ? 'tm-checklist-detail-card' : 'tm-task-detail'} tm-task-detail-shell${circleCheckboxClass}" data-tm-detail-mode="${embedded ? 'embedded' : 'standalone'}" role="dialog" aria-modal="${embedded ? 'false' : 'true'}">
                <div class="tm-task-detail-header">
                    <div class="tm-task-detail-header-top">
                        ${locationHtml}
                        ${headerActionsHtml}
                    </div>
                    <div class="tm-task-detail-header-main">
                        ${parentLineHtml}
                        ${__tmBuildTaskTitleEditorHtml(task, { attributes: 'data-tm-detail="content"', readOnly: titleReadonly, title: titleReadonlyTip })}
                        ${fsrsReviewHtml}
                    </div>
                </div>

                <div class="tm-task-detail-core">
                    <input type="hidden" data-tm-detail="priority" value="${esc(curPriority)}">
                    <div class="tm-task-detail-priority-select" data-tm-detail-priority-select>
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-icon-btn tm-task-detail-priority-trigger" data-tm-detail-priority-trigger aria-haspopup="listbox" aria-expanded="false"${detailTip(__tmT("kernel.importance"), { ariaLabel: false })} style="${__tmBuildPriorityChipStyle(curPriority || 'none')}">
                            <span class="tm-task-detail-priority-trigger__value">${__tmRenderPriorityJira(curPriority || 'none', false)}</span>
                        </button>
                        <div class="tm-task-detail-priority-menu" data-tm-detail-priority-menu role="listbox" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("kernel.importance")}" hidden>
                            ${priorityOptions.map((opt) => {
                                const optValue = String(opt.value || '').trim();
                                const selected = String(curPriority || '') === optValue;
                                const chipValue = optValue || 'none';
                                return `<button class="tm-task-detail-priority-menu-option ${selected ? 'is-selected' : ''}" type="button" role="option" aria-selected="${selected ? 'true' : 'false'}" data-tm-detail-priority-option data-value="${esc(opt.value)}"><span class="tm-task-detail-priority-menu-option__face" style="${__tmBuildPriorityChipStyle(chipValue)}">${__tmRenderPriorityJira(chipValue, true)}</span></button>`;
                            }).join('')}
                        </div>
                    </div>
                    <div class="tm-task-detail-status-select" data-tm-detail-status-select>
                        <input type="hidden" data-tm-detail="status" value="${esc(curStatusOption.id)}">
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-status-trigger" data-tm-detail-status-trigger aria-haspopup="listbox" aria-expanded="false"${detailTip(__tmT("kernel.status"), { ariaLabel: false })} style="${__tmBuildStatusChipStyle(curStatusOption.color)}">
                            <span class="tm-task-detail-status-trigger__value">${esc(curStatusOption.name || curStatusOption.id)}</span>
                        </button>
                        <div class="bc-select-menu tm-task-detail-status-menu" data-tm-detail-status-menu role="listbox" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("kernel.status")}" hidden>
                            ${statusOptions.map((o) => {
                                const selected = o.id === curStatusOption.id;
                                const label = globalThis.__taskHorizonHostBridge.i18n.builtinName('status', o);
                                return `<button class="bc-select-option tm-task-detail-status-option ${selected ? 'is-selected' : ''}" type="button" role="option" aria-selected="${selected ? 'true' : 'false'}" data-tm-detail-status-option data-value="${esc(o.id)}" data-label="${esc(label)}" data-color="${esc(o.color)}"><span class="tm-status-tag" style="${__tmBuildStatusChipStyle(o.color)}">${esc(label)}</span><span class="bc-select-option__check tm-selection-check" aria-hidden="true"></span></button>`;
                            }).join('')}
                        </div>
                    </div>
                    <div class="tm-task-detail-core-meta${globalThis.__tmIsTaskDateRollup?.(task) ? ' tm-task-date-rollup' : ''}">
                        <input type="hidden" data-tm-detail="startDate" value="${esc(startValue)}">
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-core-chip ${startValue ? 'has-value' : ''}" data-tm-detail-date-trigger="startDate"${detailTip(__tmT("kernel.startDate"), { ariaLabel: false })}${typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task) ? ' style="display:none"' : ''}>
                            <span class="tm-task-detail-core-chip__face" data-tm-detail-chip-face="startDate">${__tmBuildTaskDetailCoreChipFace('startDate', startValue)}</span>
                        </button>
                        <input type="hidden" data-tm-detail="completionTime" value="${esc(endValue)}">
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-core-chip tm-task-detail-time-hub-trigger ${timeHubHasValue ? 'has-value' : ''}" data-tm-detail-time-hub-trigger aria-haspopup="dialog" aria-expanded="false"${detailTip(timeHubTip, { ariaLabel: false })}>
                            <span class="tm-task-detail-core-chip__face" data-tm-detail-chip-face="timeHub">${__tmBuildTaskDetailTimeHubFace(task, timeHubOptions)}</span>
                        </button>
                        ${__tmBuildTaskCompleteAtDetailChipHtml(task, detailTip)}
                        <input type="hidden" data-tm-detail="duration" value="${esc(durationValue)}">
                        <input type="hidden" data-tm-detail="tomatoEstimateCount" value="${esc(tomatoEstimateValue)}">
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-core-chip ${focusSummaryValue ? 'has-value' : ''}" data-tm-detail-focus-summary-trigger${detailTip(__tmT("quickbar.durationPomodoro"), { ariaLabel: false })}>
                            <span class="tm-task-detail-core-chip__face" data-tm-detail-chip-face="tomatoSummary">${__tmBuildTaskDetailCoreChipFace('tomatoSummary', task)}</span>
                        </button>
                        ${whiteboardOutlineChipHtml}
                        <input type="hidden" data-tm-detail="pinned" value="${curPinned ? '1' : ''}">
                    </div>
                    ${customFieldsHtml}
                </div>
                ${focusStatisticsEnabled ? `<section class="tm-task-detail-section" data-tm-detail-focus-stats data-tm-detail-collapsible-section data-task-id="${esc(String(task?.id || ''))}" hidden></section>` : ''}
                <section class="tm-task-detail-section tm-task-detail-section--subtasks ${children.length ? '' : 'tm-task-detail-section--subtasks-empty'}" data-tm-detail-collapsible-section>
                    <div class="tm-task-detail-section-head">
                        <button type="button" class="tm-task-detail-section-toggle" data-tm-detail-section-toggle aria-expanded="true">
                            <span class="tm-task-detail-section-title">${__tmT("calendar.subtasks")}</span>
                            <span class="tm-task-detail-section-chevron" aria-hidden="true">${__tmPhosphorBoldSvg('caret-down', { size: 14, className: 'tm-task-detail-section-chevron__svg' })}</span>
                        </button>
                        <div class="tm-task-detail-section-tools">
                            ${children.length ? `<span class="tm-task-detail-section-count" data-tm-subtask-count-owner="${esc(String(task?.id || ''))}">${completedChildren}/${children.length}</span>` : ''}
                        </div>
                    </div>
                    <div class="tm-task-detail-subtasks" data-tm-detail-subtasks>${__tmBuildTaskDetailSubtasksHtml(task)}</div>
                    <div class="tm-task-detail-subtask-footer">
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-subtask-add-btn" data-tm-detail="create-subtask"${detailTip(__tmT("task.addSubtask"), { ariaLabel: false })}>${__tmRenderLucideIcon('plus')}<span>${__tmT("task.addSubtask")}</span></button>
                    </div>
                </section>

                ${detailColumnSectionsHtml}
                ${__tmBuildTaskDetailAttachmentSectionHtml(task, detailTip)}
                ${__tmBuildTaskRepeatHistorySectionHtml(task)}
                ${__tmBuildTaskCheckinHistorySectionHtml(task)}
                ${__tmBuildTaskDetailCreatedAtFooterHtml(task)}
            </div>
        `;
    }

    function __tmBuildTaskDetailNoteViewInnerHtml(task, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const embedded = !!opts.embedded;
        const floating = !!opts.floating;
        const closeable = !!opts.closeable;
        const circleCheckboxClass = SettingsStore.data.taskCheckboxCircleStyleEnabled === true
            ? ' tm-task-detail--task-checkbox-circle'
            : '';
        const useCompactHeaderActions = embedded;
        const detailTip = (label, tipOpts = {}) => __tmBuildTooltipAttrs(label, {
            side: 'bottom',
            ...((tipOpts && typeof tipOpts === 'object') ? tipOpts : {})
        });
        const docName = String(task?.docName || task?.doc_name || '').trim();
        const docId = String(task?.root_id || task?.docId || task?.rootId || '').trim();
        const headingName = __tmNormalizeHeadingText(task?.h2 || task?.h2Name);
        const showHeadingLocation = !!__tmDocHasAnyHeading(docId) || !!headingName;
        const locationItems = [];
        if (docName) {
            locationItems.push(`<span class="tm-checklist-meta-chip" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.sourceDocument")}">${__tmRenderLucideIcon('file-text')} ${esc(docName)}</span>`);
        }
        if (showHeadingLocation) {
            const headingLevel = String(task?.headingLevel || SettingsStore?.data?.taskHeadingLevel || 'h2').trim() || 'h2';
            const headingRawText = String(task?.h2 || task?.h2Name || '').trim();
            locationItems.push(`<span class="tm-checklist-meta-chip" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.sourceLocation")}">${__tmRenderHeadingLevelIconLabel(headingRawText || headingName || __tmT("common.none"), headingLevel, { size: 14 })}</span>`);
        }
        const locationHtml = `
                <div class="tm-task-detail-location">
                    ${locationItems.join('')}
                </div>
            `;
        const headerActionsHtml = `
                <div class="tm-task-detail-header-actions">
                    <button class="bc-btn bc-btn--sm tm-task-detail-icon-btn tm-task-detail-note-back-btn" type="button" data-tm-detail="detail-view"${detailTip(__tmT("task.backToDetails"), { ariaLabel: __tmT("task.backToTaskDetails") })}>${__tmRenderTaskDetailPhosphorIcon('arrow-left')}</button>
                    ${useCompactHeaderActions ? '' : ((floating || closeable || !embedded) ? `<button class="bc-btn bc-btn--sm tm-task-detail-close-btn tm-task-detail-icon-btn" type="button" data-tm-detail="close"${detailTip(__tmT("common.close"), { ariaLabel: __tmT("task.closeTaskDetails") })}>${__tmRenderLucideIcon('x')}</button>` : '')}
                </div>
            `;
        return `
            <div class="${embedded ? 'tm-checklist-detail-card' : 'tm-task-detail'} tm-task-detail-shell tm-task-detail-shell--note${circleCheckboxClass}" data-tm-detail-mode="${embedded ? 'embedded-note' : 'standalone-note'}" role="dialog" aria-modal="${embedded ? 'false' : 'true'}">
                <div class="tm-task-detail-header tm-task-detail-header--note">
                    <div class="tm-task-detail-header-top">
                        ${locationHtml}
                        ${headerActionsHtml}
                    </div>
                </div>
                <div class="tm-task-detail-note-view" data-tm-detail-note-view>
                    <div class="tm-task-detail-note-mount" data-tm-detail-note-mount>
                        <div class="tm-task-detail-note-loading">${__tmT("task.loading2")}</div>
                    </div>
                </div>
            </div>
        `;
    }

    // 文本输入类控件自己消化 Ctrl+V，附件粘贴逻辑不得抢占。
    const __TM_TASK_DETAIL_TEXT_PASTE_TARGET_SELECTOR = [
        'textarea',
        'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="range"]):not([type="file"])',
        '[contenteditable="true"]',
        '[contenteditable=""]',
        '[data-tm-detail="remark"]',
    ].join(', ');

    function __tmIsTaskDetailTextPasteTarget(target) {
        const element = target instanceof Element ? target : null;
        if (!element) return false;
        try {
            return !!element.closest(__TM_TASK_DETAIL_TEXT_PASTE_TARGET_SELECTOR);
        } catch (e) {
            return false;
        }
    }

    function __tmReadTaskDetailAttachmentPathsFromSection(section) {
        if (!(section instanceof Element)) return [];
        return __tmNormalizeTaskAttachmentPaths(Array.from(
            section.querySelectorAll('[data-tm-detail-attachment-context]'),
            (item) => item.getAttribute('data-tm-detail-attachment-context')
        ));
    }

    function __tmResolveTaskDetailAttachmentActionIndex(target, currentPaths) {
        if (!(target instanceof Element)) return -1;
        const paths = __tmNormalizeTaskAttachmentPaths(currentPaths);
        const card = target.closest('[data-tm-detail-attachment-context]');
        const actionPath = __tmNormalizeTaskAttachmentPath(
            card?.getAttribute('data-tm-detail-attachment-context')
        );
        if (actionPath) return paths.indexOf(actionPath);
        const rawIndex = target.getAttribute('data-index');
        if (rawIndex == null || String(rawIndex).trim() === '') return -1;
        const index = Number(rawIndex);
        return Number.isInteger(index) && index >= 0 && index < paths.length ? index : -1;
    }

    function __tmResolveTaskDetailSubtaskReorder(owner, sourceId, targetId, mode) {
        if (!sourceId || !targetId || sourceId === targetId || !['before', 'after'].includes(mode)) return null;
        let source = null;
        let target = null;
        const visit = (parent) => {
            const siblings = Array.isArray(parent?.children) ? parent.children : [];
            siblings.forEach((task, index) => {
                const parentId = __tmResolveTaskDetailParentTaskId(task) || String(parent.id || '').trim();
                // Validate model parent IDs as well as the rendered tree membership.
                if (parentId === String(parent.id || '').trim()) {
                    const entry = { task, parentId, siblings, index };
                    if (task.id === sourceId) source = entry;
                    if (task.id === targetId) target = entry;
                }
                if (!source || !target) visit(task);
            });
        };
        visit(owner);
        if (!source || !target || source.parentId !== target.parentId || source.siblings !== target.siblings) return null;
        if (!__tmTaskSupportsRowDrop(source.task) || !__tmTaskSupportsRowDrop(target.task)) return null;
        if (source.index === target.index + (mode === 'before' ? -1 : 1)) return null;
        return { sourceTask: source.task, parentTaskId: source.parentId };
    }

    function __tmBindTaskDetailSubtaskReorder(root, { getTask, on, signal }) {
        const ownerId = String(getTask()?.id || '').trim();
        let enabled = root.dataset.tmDetailSubtaskReorder === ownerId;
        let pending = false;
        let drag = null;
        let touchFallbackActive = false;
        const isActive = () => !signal.aborted && String(getTask()?.id || '').trim() === ownerId;
        const getDetailSheet = () => root.closest?.('#tmTaskDetailSheet');
        const syncDetailSheetReorderLock = () => {
            const sheet = getDetailSheet();
            if (!(sheet instanceof HTMLElement)) return;
            sheet.toggleAttribute('data-tm-detail-subtask-reorder-sheet', enabled);
            sheet.classList.toggle('tm-task-detail-sheet--subtask-reordering', enabled);
        };
        const sync = () => {
            if (!isActive()) return;
            const count = root.querySelector('.tm-task-detail-section--subtasks .tm-task-detail-section-count');
            const tools = count?.closest('.tm-task-detail-section-tools');
            let toggle = root.querySelector('[data-tm-detail-toggle-subtask-reorder]');
            if (tools) {
                if (!toggle) {
                    toggle = document.createElement('button');
                    toggle.type = 'button';
                    toggle.className = 'bc-btn bc-btn--sm tm-task-detail-subtask-visibility-btn tm-task-detail-subtask-reorder-btn';
                    toggle.setAttribute('data-tm-detail-toggle-subtask-reorder', '');
                    toggle.innerHTML = __tmRenderLucideIcon('grip-vertical');
                }
                const visibility = tools.querySelector('[data-tm-detail-toggle-completed-subtasks]');
                tools.insertBefore(toggle, visibility || count);
                toggle.disabled = false;
                toggle.classList.toggle('is-active', enabled);
                toggle.setAttribute('aria-pressed', String(enabled));
                const label = __tmT(enabled ? 'task.exitSubtaskReorderMode' : 'task.enterSubtaskReorderMode');
                __tmApplyTooltipAttrsToElement(toggle, label, { side: 'bottom' });
                toggle.setAttribute('aria-label', label);
            } else {
                toggle?.remove();
                enabled = false;
            }
            if (enabled) root.dataset.tmDetailSubtaskReorder = ownerId;
            else delete root.dataset.tmDetailSubtaskReorder;
            syncDetailSheetReorderLock();
            const visibility = root.querySelector('[data-tm-detail-toggle-completed-subtasks]');
            if (visibility) visibility.disabled = enabled;
            root.querySelectorAll('[data-tm-detail-subtask-action]').forEach((button) => {
                const id = button.getAttribute('data-tm-detail-subtask-action');
                const wasHandle = button.hasAttribute('data-tm-detail-subtask-reorder-handle');
                button.toggleAttribute('data-tm-detail-subtask-reorder-handle', enabled);
                if (enabled) button.removeAttribute('data-tm-detail-open-child');
                else button.setAttribute('data-tm-detail-open-child', id);
                const task = globalThis.__tmTaskBoundary?.getTask?.(id);
                button.disabled = enabled && (pending || !task || !__tmTaskSupportsRowDrop(task));
                if (enabled !== wasHandle) {
                    button.innerHTML = __tmRenderLucideIcon(enabled ? 'grip-vertical' : 'chevron-right');
                    const label = __tmT(enabled ? 'task.dragToReorderSubtask' : 'task.openSubtaskDetails');
                    __tmApplyTooltipAttrsToElement(button, label, { side: 'bottom' });
                    button.setAttribute('aria-label', label);
                }
            });
        };
        const createDragGhost = () => {
            if (!drag || drag.ghost || !drag.source?.isConnected) return;
            const sourceRow = drag.source.querySelector(':scope > .tm-task-detail-subtask-row');
            if (!(sourceRow instanceof HTMLElement)) return;
            const rect = sourceRow.getBoundingClientRect();
            const ghost = sourceRow.cloneNode(true);
            ghost.classList.add('tm-task-detail-subtask-ghost');
            const styleScope = drag.source.closest('.tm-modal--task-checkbox-circle, .tm-task-detail--task-checkbox-circle');
            ['tm-modal--task-checkbox-circle', 'tm-task-detail--task-checkbox-circle'].forEach((className) => {
                if (styleScope?.classList.contains(className)) ghost.classList.add(className);
            });
            ghost.setAttribute('aria-hidden', 'true');
            ghost.removeAttribute('data-tm-detail-subtask-menu');
            ghost.removeAttribute('tabindex');
            ghost.querySelectorAll('*').forEach((node) => {
                Array.from(node.attributes).forEach((attribute) => {
                    if (attribute.name.startsWith('data-tm-') || attribute.name === 'tabindex' || attribute.name.startsWith('on')) {
                        node.removeAttribute(attribute.name);
                    }
                });
                node.setAttribute('aria-hidden', 'true');
            });
            const sourceCheckboxes = sourceRow.querySelectorAll('input.tm-task-checkbox');
            const ghostCheckboxes = ghost.querySelectorAll('input.tm-task-checkbox');
            sourceCheckboxes.forEach((sourceCheckbox, index) => {
                const ghostCheckbox = ghostCheckboxes[index];
                if (!(ghostCheckbox instanceof HTMLInputElement)) return;
                const computed = getComputedStyle(sourceCheckbox);
                try {
                    ghostCheckbox.checked = sourceCheckbox.checked;
                    ghostCheckbox.indeterminate = sourceCheckbox.indeterminate;
                    ghostCheckbox.disabled = sourceCheckbox.disabled;
                } catch (e) {}
                ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'border-radius',
                    'border-width', 'border-style', 'border-color', 'background', 'background-color',
                    'background-image', 'box-sizing', 'margin', 'position', 'top', 'right', 'bottom', 'left',
                    'display', 'flex', 'flex-basis', 'align-self', 'opacity', 'box-shadow', 'transform',
                    'transform-origin', 'vertical-align', 'appearance', '-webkit-appearance', '-webkit-mask',
                    'mask', '-webkit-mask-image', 'mask-image', '-webkit-mask-repeat', 'mask-repeat',
                    '-webkit-mask-size', 'mask-size'].forEach((property) => {
                    const value = computed.getPropertyValue(property);
                    if (value) ghostCheckbox.style.setProperty(property, value, 'important');
                });
            });
            ghost.style.width = `${Math.max(1, rect.width)}px`;
            ghost.style.left = '0px';
            ghost.style.top = '0px';
            document.body.appendChild(ghost);
            drag.ghost = ghost;
            drag.ghostOffsetX = Math.max(0, Math.min(rect.width, drag.startX - rect.left));
            drag.ghostOffsetY = Math.max(0, Math.min(rect.height, drag.startY - rect.top));
            updateGhostPosition();
        };
        const updateGhostPosition = () => {
            if (!drag?.ghost) return;
            drag.ghost.style.left = `${Math.round(drag.x - (drag.ghostOffsetX || 0))}px`;
            drag.ghost.style.top = `${Math.round(drag.y - (drag.ghostOffsetY || 0))}px`;
        };
        const clearDrag = () => {
            if (!drag) return;
            const previous = drag;
            drag = null;
            cancelAnimationFrame(previous.frame);
            previous.source.classList.remove('is-subtask-dragging');
            previous.target?.classList.remove('is-subtask-drop-before', 'is-subtask-drop-after');
            try { previous.ghost?.remove(); } catch (e) {}
            root.classList.remove('is-subtask-reordering');
            try { previous.handle.releasePointerCapture(previous.pointerId); } catch (e) {}
        };
        const commit = async (sourceId, targetId, mode) => {
            if (!enabled || pending || !isActive() || !__tmResolveTaskDetailSubtaskReorder(getTask(), sourceId, targetId, mode)) return;
            pending = true;
            sync();
            try {
                if (await root.__tmTaskDetailFlushSave?.({ waitForCommit: true, showHint: false, preserveFocus: true, skipRerender: true }) === false) return;
                if (!enabled || !isActive()) return;
                const plan = __tmResolveTaskDetailSubtaskReorder(getTask(), sourceId, targetId, mode);
                if (!plan || !__tmEnsureEditableTaskLike(plan.sourceTask, __tmT('task.dragMove'))) return;
                const payload = await __tmBuildTaskRowMovePayload(sourceId, targetId, mode);
                if (!enabled || !isActive() || !__tmResolveTaskDetailSubtaskReorder(getTask(), sourceId, targetId, mode)) return;
                if (String(payload.targetParentTaskId || '').trim() !== plan.parentTaskId) return;
                const moveTask = globalThis.__tmRequireTaskMutation?.('moveTask');
                if (typeof moveTask !== 'function') throw new Error(__tmT('task.taskWriteQueueIsNotReadyMovetask'));
                await moveTask(sourceId, { ...payload, preserveRenderWindow: true, preserveTargetCollapse: true }, { wait: true, showErrorHint: false });
            } catch (error) {
                if (isActive()) hint(__tmT('task.moveFailed', { message: error?.message || error }), 'error');
            } finally {
                pending = false;
                sync();
            }
        };
        const updateTarget = () => {
            if (!drag || !drag.started) return;
            drag.target?.classList.remove('is-subtask-drop-before', 'is-subtask-drop-after');
            drag.target = null;
            const row = document.elementFromPoint(drag.x, drag.y)?.closest('[data-tm-detail-subtask-menu]');
            if (!row || !root.contains(row) || drag.source.contains(row)) return;
            const targetId = String(row.getAttribute('data-tm-detail-subtask-menu') || '').trim();
            const rect = row.getBoundingClientRect();
            const mode = drag.y < rect.top + rect.height / 2 ? 'before' : 'after';
            if (!__tmResolveTaskDetailSubtaskReorder(getTask(), drag.sourceId, targetId, mode)) return;
            drag.target = row.closest('.tm-task-detail-subtask');
            drag.targetId = targetId;
            drag.mode = mode;
            drag.target.classList.add(`is-subtask-drop-${mode}`);
        };
        const scrollDrag = () => {
            if (!drag) return;
            if (!isActive() || !drag.source.isConnected) { clearDrag(); return; }
            const rect = drag.scroller.getBoundingClientRect();
            const top = Math.max(0, rect.top);
            const bottom = Math.min(window.innerHeight, rect.bottom);
            if (drag.y >= top && drag.y <= bottom) {
                const delta = drag.y < top + 36 ? -10 : (drag.y > bottom - 36 ? 10 : 0);
                if (delta) { drag.scroller.scrollTop += delta; updateTarget(); }
            }
            drag.frame = requestAnimationFrame(scrollDrag);
        };
        const readTouchPoint = (event, identifier = null) => {
            const activeTouches = event?.touches?.length
                ? Array.from(event.touches)
                : Array.from(event?.changedTouches || []);
            const touch = activeTouches.find((item) => identifier == null || item.identifier === identifier) || activeTouches[0];
            if (!touch) return null;
            return {
                identifier: touch.identifier,
                x: Number(touch.clientX) || 0,
                y: Number(touch.clientY) || 0,
            };
        };
        const startDrag = ({ handle, pointerId, x, y, inputType, event }) => {
            if (!enabled || pending || !isActive() || !(handle instanceof HTMLElement) || handle.disabled) return false;
            if (root.querySelector('[data-composing="true"]')) return false;
            const sourceId = String(handle.getAttribute('data-tm-detail-subtask-action') || '').trim();
            if (!sourceId || !__tmEnsureEditableTaskLike(sourceId, __tmT('task.dragMove'))) return false;
            try { if (typeof __tmHideFloatingTooltip === 'function') __tmHideFloatingTooltip(); } catch (e) {}
            event?.preventDefault?.();
            event?.stopPropagation?.();
            clearDrag();
            const source = handle.closest('.tm-task-detail-subtask');
            if (!(source instanceof HTMLElement)) return false;
            let scroller = source.parentElement;
            while (scroller !== root && scroller instanceof HTMLElement && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) {
                scroller = scroller.parentElement;
            }
            if (!(scroller instanceof HTMLElement)) scroller = root;
            drag = {
                sourceId,
                source,
                handle,
                pointerId,
                inputType,
                x,
                y,
                startX: x,
                startY: y,
                scroller,
                frame: 0,
                started: false,
                target: null,
                ghost: null,
            };
            if (inputType === 'pointer') {
                try { handle.setPointerCapture(pointerId); } catch (e) {}
            }
            createDragGhost();
            drag.source.classList.add('is-subtask-dragging');
            root.classList.add('is-subtask-reordering');
            return true;
        };
        const moveDrag = (x, y, event) => {
            if (!drag) return;
            event?.preventDefault?.();
            drag.x = x;
            drag.y = y;
            updateGhostPosition();
            if (!drag.started) {
                if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 5) return;
                drag.started = true;
                try { if (typeof __tmHideFloatingTooltip === 'function') __tmHideFloatingTooltip(); } catch (e) {}
                drag.frame = requestAnimationFrame(scrollDrag);
            }
            updateTarget();
        };
        const finishDrag = () => {
            if (!drag) return;
            updateTarget();
            const { sourceId, targetId, mode, target } = drag;
            clearDrag();
            if (target) void commit(sourceId, targetId, mode);
        };
        on(root, 'click', (event) => {
            const toggle = event.target.closest?.('[data-tm-detail-toggle-subtask-reorder]');
            const handle = event.target.closest?.('[data-tm-detail-subtask-reorder-handle]');
            if (!toggle && !handle) return;
            event.preventDefault();
            event.stopPropagation();
            if (!toggle || !isActive()) return;
            clearDrag();
            enabled = !enabled;
            sync();
            if (isActive()) root.__tmTaskDetailProjectSubtasks?.();
            sync();
        });
        const suppressReorderContextMenu = (event) => {
            if (!enabled || !isActive()) return;
            const target = event?.target instanceof Element ? event.target : null;
            if (!(target && root.contains(target))) return;
            try { event.preventDefault(); } catch (e) {}
            try { event.stopPropagation(); } catch (e) {}
            try { event.stopImmediatePropagation?.(); } catch (e) {}
            try { if (typeof __tmHideFloatingTooltip === 'function') __tmHideFloatingTooltip(); } catch (e) {}
        };
        on(root, 'contextmenu', suppressReorderContextMenu, { capture: true });
        on(document, 'contextmenu', suppressReorderContextMenu, { capture: true });
        on(root, 'pointerdown', (event) => {
            if (touchFallbackActive) return;
            const handle = event.target.closest?.('[data-tm-detail-subtask-reorder-handle]');
            if (!enabled || pending || !isActive() || !handle || handle.disabled || event.button !== 0 || event.isPrimary === false) return;
            startDrag({ handle, pointerId: event.pointerId, x: event.clientX, y: event.clientY, inputType: 'pointer', event });
        });
        on(root, 'touchstart', (event) => {
            const handle = event.target.closest?.('[data-tm-detail-subtask-reorder-handle]');
            const point = readTouchPoint(event);
            if (!handle || !point) return;
            if (startDrag({ handle, pointerId: `touch:${point.identifier}`, x: point.x, y: point.y, inputType: 'touch', event })) {
                touchFallbackActive = true;
            }
        }, { capture: true, passive: false });
        on(document, 'pointermove', (event) => {
            if (!drag || drag.inputType !== 'pointer' || drag.pointerId !== event.pointerId) return;
            moveDrag(event.clientX, event.clientY, event);
        }, { capture: true, passive: false });
        on(document, 'pointerup', (event) => {
            if (!drag || drag.inputType !== 'pointer' || drag.pointerId !== event.pointerId) return;
            finishDrag();
        }, { capture: true });
        on(document, 'touchmove', (event) => {
            if (!drag || drag.inputType !== 'touch') return;
            const identifier = Number(String(drag.pointerId).replace(/^touch:/, ''));
            const point = readTouchPoint(event, identifier);
            if (!point) return;
            moveDrag(point.x, point.y, event);
        }, { capture: true, passive: false });
        on(document, 'touchend', (event) => {
            if (!drag || drag.inputType !== 'touch') {
                touchFallbackActive = false;
                return;
            }
            const identifier = Number(String(drag.pointerId).replace(/^touch:/, ''));
            const point = readTouchPoint(event, identifier);
            if (point) {
                drag.x = point.x;
                drag.y = point.y;
            }
            finishDrag();
            touchFallbackActive = false;
        }, { capture: true });
        on(document, 'touchcancel', () => {
            touchFallbackActive = false;
            if (drag?.inputType === 'touch') clearDrag();
        }, { capture: true });
        on(document, 'pointercancel', (event) => {
            if (!drag || drag.inputType !== 'pointer' || drag.pointerId !== event.pointerId) return;
            clearDrag();
        }, { capture: true });
        on(root, 'lostpointercapture', (event) => {
            if (drag?.inputType === 'pointer' && drag.pointerId === event.pointerId) clearDrag();
        });
        on(window, 'blur', () => { touchFallbackActive = false; clearDrag(); });
        on(document, 'keydown', (event) => {
            if (event.key === 'Escape' && drag) { event.preventDefault(); clearDrag(); }
        });
        signal.addEventListener('abort', () => {
            clearDrag();
            const sheet = getDetailSheet();
            if (sheet instanceof HTMLElement) {
                sheet.removeAttribute('data-tm-detail-subtask-reorder-sheet');
                sheet.classList.remove('tm-task-detail-sheet--subtask-reordering');
            }
        }, { once: true });
        return { sync };
    }

    function __tmBindTaskDetailEditor(root, taskId, options = {}) {
        if (!(root instanceof Element)) return;
        const opts = (options && typeof options === 'object') ? options : {};
        const embedded = !!opts.embedded;
        const bindSource = String(opts.source || '').trim() || 'unknown';
        const initialTask = (opts.task && typeof opts.task === 'object') ? opts.task : null;
        if (initialTask?.id) {
            try {
                root.__tmTaskDetailTask = initialTask;
                __tmRememberTaskDetailLocationSignature(root, initialTask);
            } catch (e) {}
        }
        const isPreRenderedNoteView = root.getAttribute?.('data-tm-detail-view') === 'note' || !!root.querySelector?.('[data-tm-detail-note-mount]');
        if (__tmIsTaskDetailNoteViewActive(root, taskId) || isPreRenderedNoteView) {
            try {
                if (initialTask) root.__tmTaskDetailTask = initialTask;
                if (initialTask) __tmRememberTaskDetailLocationSignature(root, initialTask);
                root.dataset.tmDetailTaskId = String(taskId || initialTask?.id || root.dataset?.tmDetailTaskId || '').trim();
                root.__tmTaskDetailTaskId = String(taskId || initialTask?.id || root.__tmTaskDetailTaskId || '').trim();
            } catch (e) {}
            if (root.__tmTaskDetailNoteActive === true && root.__tmTaskDetailDestroyNoteView) return;
        }
        if (!isPreRenderedNoteView) {
            try { __tmDestroyTaskDetailNoteViewForRoot(root, 'rebind'); } catch (e) {}
        }
        try { root.__tmTaskDetailAbortController?.abort?.(); } catch (e) {}
        const abortController = new AbortController();
        try { root.__tmTaskDetailAbortController = abortController; } catch (e) {}
        if (SettingsStore.data.enableTomatoIntegration) {
            __tmTaskDetailFocusRoots.add(root);
            try {
                abortController.signal.addEventListener('abort', () => {
                    __tmTaskDetailFocusRoots.delete(root);
                }, { once: true });
            } catch (e) {}
        } else {
            __tmTaskDetailFocusRoots.delete(root);
        }
        if (initialTask && SettingsStore.data.enableTomatoIntegration) {
            if (root.querySelector('[data-tm-detail-focus-stats]')) {
                Promise.resolve().then(() => __tmLoadTaskDetailFocusStats(root, initialTask)).catch(() => {});
            }
        }
        if (initialTask) {
            // 详情底部创建时间：任务对象自带块 created 时直接显示，缺失时回查思源块。
            try { __tmHydrateTaskDetailCreatedAt(root, initialTask); } catch (e) {}
        }
        const sessionId = __tmCreateTaskDetailSession(root, taskId);
        try { root.__tmTaskDetailPendingSave = false; } catch (e) {}
        const on = (target, type, handler, listenerOptions) => {
            if (!target?.addEventListener) return;
            const nextOptions = listenerOptions ? { ...listenerOptions } : {};
            try {
                target.addEventListener(type, handler, { ...nextOptions, signal: abortController.signal });
            } catch (e) {
                try { target.addEventListener(type, handler, nextOptions); } catch (e2) {}
            }
        };
        const setSectionExpanded = (section, expanded) => {
            if (!(section instanceof HTMLElement)) return;
            const head = section.querySelector(':scope > .tm-task-detail-section-head');
            const toggle = section.querySelector('[data-tm-detail-section-toggle]');
            const nextExpanded = !!expanded;
            if (!nextExpanded) {
                const active = document.activeElement;
                if (active instanceof HTMLElement && section.contains(active) && !(head instanceof HTMLElement && head.contains(active))) {
                    try { active.blur(); } catch (e) {}
                }
            }
            section.classList.toggle('is-collapsed', !nextExpanded);
            if (toggle instanceof HTMLButtonElement) toggle.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
            Array.from(section.children).forEach((child) => {
                if (!(child instanceof HTMLElement) || child === head) return;
                child.hidden = !nextExpanded;
            });
        };
        root.querySelectorAll('[data-tm-detail-collapsible-section]').forEach((section) => {
            const toggle = section.querySelector('[data-tm-detail-section-toggle]');
            setSectionExpanded(section, !(section.classList.contains('is-collapsed') || toggle?.getAttribute('aria-expanded') === 'false'));
        });
        on(root, 'click', (ev) => {
            const toggle = ev.target instanceof Element
                ? ev.target.closest('[data-tm-detail-section-toggle]')
                : null;
            if (!(toggle instanceof HTMLButtonElement) || !root.contains(toggle)) return;
            const section = toggle.closest('[data-tm-detail-collapsible-section]');
            if (!(section instanceof HTMLElement)) return;
            try { ev.preventDefault(); } catch (e) {}
            setSectionExpanded(section, toggle.getAttribute('aria-expanded') !== 'true');
        });
        const onClose = typeof opts.onClose === 'function' ? opts.onClose : null;
        const isSessionActive = (expectedTaskId = taskId, extraOptions = {}) => {
            const expectedId = String(expectedTaskId || taskId || '').trim();
            return __tmIsTaskDetailRootUsable(root, {
                ...((extraOptions && typeof extraOptions === 'object') ? extraOptions : {}),
                sessionId,
                taskId: expectedId,
            });
        };
        const resolveDetailTaskById = (id, options = {}) => {
            const useChecklistRead = embedded && (
                String(state.viewMode || '').trim() === 'checklist'
                || root.id === 'tmChecklistDetailPanel'
                || root.id === 'tmChecklistSheetPanel'
            );
            return useChecklistRead
                ? __tmGetChecklistDetailTaskById(id, options)
                : __tmGetTaskDetailTaskById(id, options);
        };
        let taskDetailNoteProtyle = null;
        let taskDetailNoteMount = null;
        let taskDetailNoteBlockId = '';
        let taskDetailNoteTxTimer = 0;
        const taskDetailNoteTxDocIds = new Set();
        const taskDetailNoteTxBlockIds = new Set();
        const taskDetailNoteTxBuses = [];
        let taskDetailNoteTxHandler = null;
        let taskDetailNoteTxIgnoreUntil = 0;
        let taskDetailNoteTxRefreshInFlight = false;
        let taskDetailNoteTxDirty = false;
        const taskDetailNoteScope = __tmGetTaskDetailNoteViewScopeForRoot(root, opts);
        const markTaskDetailNoteEditing = () => {
            taskDetailNoteTxIgnoreUntil = 0;
        };
        const addTaskDetailNoteTxId = (set, id) => {
            const value = String(id || '').trim();
            if (!value) return;
            try {
                if (typeof __tmIsLikelyBlockId === 'function' && !__tmIsLikelyBlockId(value)) return;
            } catch (e) {}
            set.add(value);
        };
        const getTaskDetailNoteTxTargets = (msg, fallbackDocId = '', fallbackBlockId = '') => {
            let targets = { docIds: new Set(), blockIds: new Set() };
            try {
                if (typeof __tmCollectTxRefreshTargets === 'function') {
                    targets = __tmCollectTxRefreshTargets(msg) || targets;
                }
            } catch (e) {}
            const docIds = targets?.docIds instanceof Set ? new Set(targets.docIds) : new Set(targets?.docIds || []);
            const blockIds = targets?.blockIds instanceof Set ? new Set(targets.blockIds) : new Set(targets?.blockIds || []);
            addTaskDetailNoteTxId(docIds, fallbackDocId);
            addTaskDetailNoteTxId(blockIds, fallbackBlockId);
            return { docIds, blockIds };
        };
        const taskDetailNoteTxTouchesSource = (targets, docId, blockId) => {
            const did = String(docId || '').trim();
            const bid = String(blockId || '').trim();
            const docIds = targets?.docIds instanceof Set ? targets.docIds : new Set(targets?.docIds || []);
            const blockIds = targets?.blockIds instanceof Set ? targets.blockIds : new Set(targets?.blockIds || []);
            if (did && docIds.has(did)) return true;
            if (did && blockIds.has(did)) return true;
            if (bid && blockIds.has(bid)) return true;
            // Some SiYuan transactions only expose newly-created block IDs. While a note
            // view is active, refresh its source doc when the operation has block targets
            // but no resolvable doc target yet.
            if (did && docIds.size === 0 && blockIds.size > 0) return true;
            return false;
        };
        const detachTaskDetailNoteTxBridge = () => {
            try {
                if (taskDetailNoteTxTimer) clearTimeout(taskDetailNoteTxTimer);
            } catch (e) {}
            taskDetailNoteTxTimer = 0;
            taskDetailNoteTxDocIds.clear();
            taskDetailNoteTxBlockIds.clear();
            taskDetailNoteTxIgnoreUntil = 0;
            taskDetailNoteTxRefreshInFlight = false;
            taskDetailNoteTxDirty = false;
            if (typeof taskDetailNoteTxHandler === 'function') {
                taskDetailNoteTxBuses.splice(0).forEach((bus) => {
                    try { globalThis.__tmRuntimeEvents?.offEventBus?.('ws-main', taskDetailNoteTxHandler, bus); } catch (e) {}
                });
            } else {
                taskDetailNoteTxBuses.length = 0;
            }
            taskDetailNoteTxHandler = null;
        };
        const refreshTaskDetailNoteFromNativeTx = async (taskForNote, blockId, reason = 'detail-note-view-native-tx') => {
            if (taskDetailNoteTxRefreshInFlight) return false;
            const bid = String(blockId || taskDetailNoteBlockId || __tmGetTaskDetailBlockId(taskForNote) || root.__tmTaskDetailNoteBlockId || '').trim();
            const sourceTask = (taskForNote && typeof taskForNote === 'object') ? taskForNote : (root.__tmTaskDetailTask || getBoundTask());
            const tid = String(sourceTask?.id || root.__tmTaskDetailTaskId || root.dataset?.tmDetailTaskId || taskId || '').trim();
            const rootId = String(__tmGetTaskDetailRootId(sourceTask) || root.__tmTaskDetailNoteRootId || '').trim();
            if (!root.isConnected || !__tmIsTaskDetailNoteViewActive(root, tid)) return false;
            taskDetailNoteTxRefreshInFlight = true;
            taskDetailNoteTxIgnoreUntil = Date.now() + 700;
            const docIds = Array.from(taskDetailNoteTxDocIds);
            const blockIds = Array.from(taskDetailNoteTxBlockIds);
            addTaskDetailNoteTxId(new Set(docIds), rootId);
            if (rootId && !docIds.includes(rootId)) docIds.push(rootId);
            if (bid && !blockIds.includes(bid)) blockIds.push(bid);
            if (tid && !blockIds.includes(tid)) blockIds.push(tid);
            taskDetailNoteTxDocIds.clear();
            taskDetailNoteTxBlockIds.clear();
            const refreshReason = String(reason || '').trim() || 'detail-note-view-native-tx';
            try {
                try { if (rootId) __tmInvalidateTasksQueryCacheByDocId(rootId); } catch (e) {}
                try { window.__tmCalendarAllTasksCache = null; } catch (e) {}
                try { await __tmFlushSqlTransactionsSafe?.(refreshReason); } catch (e) {}
                let refreshed = false;
                try {
                    if (typeof __tmRefreshAffectedDocsIncrementally === 'function') {
                        refreshed = await __tmRefreshAffectedDocsIncrementally({
                            docIds,
                            blockIds,
                            withFilters: false,
                            reason: refreshReason,
                            deferIfDetailBusy: false,
                            allowCalendar: true,
                            invalidateCalendarCache: true,
                            refreshView: false,
                        }) === true;
                    }
                } catch (e) {
                    refreshed = false;
                }
                try {
                    if (String(state.viewMode || '').trim() === 'calendar') {
                        globalThis.__tmCalendar?.requestRefresh?.({
                            reason: refreshReason,
                            main: true,
                            side: true,
                            flushTaskPanel: true,
                            hard: false,
                        });
                    }
                } catch (e) {}
                try {
                    let freshTask = tid ? resolveDetailTaskById(tid, { includeWhiteboard: true }) : null;
                    if (!freshTask && bid && typeof __tmBuildTaskLikeFromBlockId === 'function') {
                        try { freshTask = await __tmBuildTaskLikeFromBlockId(bid); } catch (e) { freshTask = null; }
                    }
                    if (freshTask) {
                        root.__tmTaskDetailTask = freshTask;
                        __tmSetTaskDetailNoteViewState(taskDetailNoteScope, freshTask, bid || __tmGetTaskDetailBlockId(freshTask), {
                            taskId: tid,
                            rootId,
                        });
                    }
                } catch (e) {}
                if (refreshed && root.isConnected && __tmIsTaskDetailNoteViewActive(root, tid)) {
                    try { if (typeof __tmRecomputeTaskProjection === 'function') __tmRecomputeTaskProjection({ reason: 'task-detail-visible-refresh' }); } catch (e) {}
                    try {
                        if (String(state.viewMode || '').trim() !== 'calendar'
                            && state.modal
                            && document.body.contains(state.modal)
                            && typeof __tmRerenderCurrentViewInPlace === 'function') {
                            __tmRerenderCurrentViewInPlace(state.modal);
                        }
                    } catch (e) {}
                }
                try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
                try { globalThis.__taskHorizonQuickbarRefresh?.(); } catch (e) {}
                return refreshed;
            } finally {
                taskDetailNoteTxRefreshInFlight = false;
                taskDetailNoteTxIgnoreUntil = Date.now() + 700;
            }
        };
        const scheduleTaskDetailNoteTxRefresh = (targets, taskForNote, blockId, reason = 'detail-note-view-native-tx') => {
            if (Date.now() < taskDetailNoteTxIgnoreUntil) return false;
            const sourceTask = (taskForNote && typeof taskForNote === 'object') ? taskForNote : (root.__tmTaskDetailTask || getBoundTask());
            const rootId = String(__tmGetTaskDetailRootId(sourceTask) || root.__tmTaskDetailNoteRootId || '').trim();
            const bid = String(blockId || taskDetailNoteBlockId || __tmGetTaskDetailBlockId(sourceTask) || root.__tmTaskDetailNoteBlockId || '').trim();
            (targets?.docIds instanceof Set ? targets.docIds : new Set(targets?.docIds || [])).forEach((id) => addTaskDetailNoteTxId(taskDetailNoteTxDocIds, id));
            (targets?.blockIds instanceof Set ? targets.blockIds : new Set(targets?.blockIds || [])).forEach((id) => addTaskDetailNoteTxId(taskDetailNoteTxBlockIds, id));
            addTaskDetailNoteTxId(taskDetailNoteTxDocIds, rootId);
            addTaskDetailNoteTxId(taskDetailNoteTxBlockIds, bid);
            taskDetailNoteTxDirty = true;
            try { __tmClearExternalTaskTxDirty?.(); } catch (e) {}
            try { __tmClearPendingTxRefreshTargets?.({ docIds: Array.from(taskDetailNoteTxDocIds), blockIds: Array.from(taskDetailNoteTxBlockIds) }); } catch (e) {}
            return true;
        };
        const flushTaskDetailNoteTxRefresh = async (taskForNote, blockId, reason = 'detail-note-view-commit') => {
            if (!taskDetailNoteTxDirty) return false;
            taskDetailNoteTxDirty = false;
            try {
                if (taskDetailNoteTxTimer) clearTimeout(taskDetailNoteTxTimer);
            } catch (e) {}
            taskDetailNoteTxTimer = 0;
            return await refreshTaskDetailNoteFromNativeTx(taskForNote, blockId, reason);
        };
        const installTaskDetailNoteTxBridge = (taskForNote, blockId) => {
            detachTaskDetailNoteTxBridge();
            const sourceTask = (taskForNote && typeof taskForNote === 'object') ? taskForNote : null;
            const rootId = String(__tmGetTaskDetailRootId(sourceTask) || '').trim();
            const bid = String(blockId || __tmGetTaskDetailBlockId(sourceTask) || '').trim();
            taskDetailNoteTxIgnoreUntil = Date.now() + 900;
            taskDetailNoteTxHandler = (msg) => {
                if (Date.now() < taskDetailNoteTxIgnoreUntil) return;
                const cmd = String(msg?.detail?.cmd || msg?.cmd || '').trim().toLowerCase();
                if (cmd && cmd !== 'transactions' && cmd !== 'savedoc') return;
                const targets = getTaskDetailNoteTxTargets(msg, '', '');
                if (!taskDetailNoteTxTouchesSource(targets, rootId, bid)) return;
                scheduleTaskDetailNoteTxRefresh(targets, sourceTask, bid, 'detail-note-view-native-tx');
            };
            const buses = Array.from(new Set(globalThis.__tmHost?.getEventBuses?.() || []));
            buses.forEach((bus) => {
                if (!bus || typeof bus.on !== 'function') return;
                try {
                    if (globalThis.__tmRuntimeEvents?.onEventBus?.('ws-main', taskDetailNoteTxHandler, bus)) {
                        taskDetailNoteTxBuses.push(bus);
                    }
                } catch (e) {}
            });
            return taskDetailNoteTxBuses.length > 0;
        };
        const destroyTaskDetailNoteView = (reason = 'manual') => {
            detachTaskDetailNoteTxBridge();
            if (taskDetailNoteProtyle) {
                try { taskDetailNoteProtyle.destroy?.(); } catch (e) {}
            }
            taskDetailNoteProtyle = null;
            taskDetailNoteMount = null;
            taskDetailNoteBlockId = '';
            try { delete root.__tmTaskDetailDestroyNoteView; } catch (e) {}
            try { delete root.__tmTaskDetailFlushNoteView; } catch (e) {}
            try { delete root.__tmTaskDetailNoteActive; } catch (e) {}
            try { delete root.__tmTaskDetailNoteBlockId; } catch (e) {}
            try { delete root.__tmTaskDetailNoteRootId; } catch (e) {}
            try { root.removeAttribute('data-tm-detail-view'); } catch (e) {}
            try { __tmClearTaskDetailNoteViewState(taskDetailNoteScope, '', reason); } catch (e) {}
            try {

            } catch (e) {}
        };
        const close = async () => {
            try { __tmCloseTaskDetailMoreMenu(); } catch (e) {}
            const skipFlush = root.__tmTaskDetailSkipCloseFlush === true;
            const hasDetailForm = __tmIsTaskTitleEditor(root.querySelector('[data-tm-detail="content"]'));
            if (!skipFlush && hasDetailForm && typeof root.__tmTaskDetailFlushSave === 'function') {
                const saved = await __tmFlushTaskDetailBeforeClose(root, { consumeHandoff: false });
                if (!saved) return false;
            }
            if (!skipFlush) {
                try { await flushTaskDetailNoteTxRefresh(root.__tmTaskDetailTask || getBoundTask(), taskDetailNoteBlockId, 'close'); } catch (e) {}
            }
            try { destroyTaskDetailNoteView('close'); } catch (e) {}
            if (onClose) {
                try { root.__tmTaskDetailFlushHandoffSessionId = sessionId; } catch (e) {}
            } else {
                __tmMarkTaskDetailRootClosing(root, { sessionId, holdMs: 900 });
            }
            let closed = false;
            try {
                if (onClose) {
                    const result = await onClose();
                    if (result === false) return false;
                    closed = true;
                    return result;
                }
                closed = true;
                return undefined;
            } finally {
                try {
                    if (Number(root.__tmTaskDetailFlushHandoffSessionId || 0) === sessionId) {
                        delete root.__tmTaskDetailFlushHandoffSessionId;
                    }
                } catch (e) {}
                if (closed) {
                    __tmMarkTaskDetailRootClosed(root, { sessionId });
                    try { abortController.abort(); } catch (e) {}
                }
            }
        };
        try { root.__tmTaskDetailClose = close; } catch (e) {}
        try {
            abortController.signal.addEventListener('abort', () => {
                try { if (root.__tmTaskDetailClose === close) delete root.__tmTaskDetailClose; } catch (e) {}
            }, { once: true });
        } catch (e) {}
        let autoSaveTimer = null;
        let saving = false;
        let savePromise = null;
        let activeSaveSerialized = '';
        let queuedSaveRequested = false;
        let queuedSaveOptions = null;
        let queuedSaveFormState = null;
        let pendingAutoSaveRequest = null;
        let lastSerialized = '';
        const pendingDetailCommitPromises = new Set();
        const pendingDetailCommitOpIds = new Set();
        const pendingDetailCommitGenerations = new Map();
        const pendingDetailCommitErrors = new Map();
        let pendingDetailCommitGeneration = 0;
        const trackDetailCommit = (commitPromise, fieldKeys = [], opId = '') => {
            const promise = Promise.resolve(commitPromise);
            const mutationOpId = String(opId || '').trim();
            const keys = Array.from(new Set((Array.isArray(fieldKeys) ? fieldKeys : [fieldKeys])
                .map((key) => String(key || '').trim())
                .filter(Boolean)));
            if (!keys.length) keys.push('detail');
            pendingDetailCommitGeneration += 1;
            const generation = pendingDetailCommitGeneration;
            keys.forEach((key) => pendingDetailCommitGenerations.set(key, generation));
            pendingDetailCommitPromises.add(promise);
            if (mutationOpId) pendingDetailCommitOpIds.add(mutationOpId);
            promise.then(() => {
                pendingDetailCommitPromises.delete(promise);
                if (mutationOpId) pendingDetailCommitOpIds.delete(mutationOpId);
                keys.forEach((key) => {
                    if (pendingDetailCommitGenerations.get(key) !== generation) return;
                    pendingDetailCommitErrors.delete(key);
                });
            }, (error) => {
                pendingDetailCommitPromises.delete(promise);
                if (mutationOpId) pendingDetailCommitOpIds.delete(mutationOpId);
                const normalizedError = error instanceof Error ? error : new Error(String(error || __tmT("task.taskWriteFailed")));
                keys.forEach((key) => {
                    if (pendingDetailCommitGenerations.get(key) !== generation) return;
                    pendingDetailCommitErrors.set(key, normalizedError);
                });
                lastSerialized = '';
            });
            return promise;
        };
        const waitForPendingDetailCommits = async () => {
            while (pendingDetailCommitPromises.size > 0) {
                await Promise.allSettled(Array.from(pendingDetailCommitPromises));
            }
            const failed = pendingDetailCommitErrors.values().next().value;
            if (failed) throw failed;
            return true;
        };
        let refreshStatusSelectUi = () => {};
        let refreshPrioritySelectUi = () => {};
        const bumpDetailRefreshHold = (ms = 0) => {
            try {
                const ttl = Math.max(0, Number(ms) || 0);
                if (!ttl) return;
                const nextUntil = Date.now() + ttl;
                const prevUntil = Math.max(0, Number(root.__tmTaskDetailRefreshHoldUntil) || 0);
                root.__tmTaskDetailRefreshHoldUntil = Math.max(prevUntil, nextUntil);
            } catch (e) {}
        };
        const setTaskDetailPendingSave = (active, holdMs = null) => {
            if (Number(root.__tmTaskDetailSessionId || 0) !== Number(sessionId || 0)) return;
            try { root.__tmTaskDetailPendingSave = !!active; } catch (e) {}
            bumpDetailRefreshHold(active ? (holdMs ?? 1800) : (holdMs ?? 420));
            try {

            } catch (e) {}
        };
        const setTaskDetailActivePopover = (popover = null, holdMs = null) => {
            try { root.__tmTaskDetailActiveInlinePopover = popover instanceof Element ? popover : null; } catch (e) {}
            bumpDetailRefreshHold(holdMs ?? 900);
            try {

            } catch (e) {}
        };
        try {
            root.__tmTaskDetailPendingSave = false;
            root.__tmTaskDetailActiveInlinePopover = null;
        } catch (e) {}
        try {

        } catch (e) {}
        const getBoundTask = () => {
            const tid = String(taskId || '').trim();
            const resolvedTid = tid && typeof __tmResolveOptimisticTaskId === 'function'
                ? String(__tmResolveOptimisticTaskId(tid) || tid).trim()
                : tid;
            const mountedTask = root.__tmTaskDetailTask || initialTask || null;
            if (mountedTask && typeof mountedTask === 'object') {
                const mountedId = String(mountedTask.id || '').trim();
                if (!tid || !mountedId || __tmAreTaskDetailIdsEquivalent(mountedId, tid) || __tmAreTaskDetailIdsEquivalent(mountedId, resolvedTid)) {
                    return mountedTask;
                }
            }
            const cached = resolvedTid
                ? resolveDetailTaskById(resolvedTid, { includePending: true, preferPending: true })
                : null;
            const rawCached = tid && resolvedTid !== tid
                ? resolveDetailTaskById(tid, { includePending: true, preferPending: true })
                : null;
            const taskCached = cached || rawCached;
            if (taskCached) {
                try { root.__tmTaskDetailTask = taskCached; } catch (e) {}
                return taskCached;
            }
            const fallback = root.__tmTaskDetailTask || initialTask || null;
            if (fallback && typeof fallback === 'object') {
                const fallbackId = String(fallback.id || '').trim();
                if (!tid || !fallbackId || __tmAreTaskDetailIdsEquivalent(fallbackId, tid) || __tmAreTaskDetailIdsEquivalent(fallbackId, resolvedTid)) {
                    if (__tmIsTaskDetailWhiteboardSnapshotTask(fallback)) {
                        try { root.__tmTaskDetailTask = fallback; } catch (e) {}
                        return fallback;
                    }
                    const rebound = __tmCacheTaskInState(fallback, {
                        docNameFallback: fallback.doc_name || fallback.docName || __tmT("kernel.untitledDocument")
                    }) || fallback;
                    try { root.__tmTaskDetailTask = rebound; } catch (e) {}
                    return rebound;
                }
            }
            return null;
        };
        const getBoundTaskId = () => {
            const task = getBoundTask();
            const rawId = String(task?.id || taskId || '').trim();
            return __tmResolveTaskDetailEffectiveId(rawId);
        };
        const buildDetailTip = (label, tipOpts = {}) => __tmBuildTooltipAttrs(label, {
            side: 'bottom',
            ...((tipOpts && typeof tipOpts === 'object') ? tipOpts : {}),
        });
        const syncSubtaskVisibilityToggle = (taskLike = null) => {
            const task = (taskLike && typeof taskLike === 'object') ? taskLike : getBoundTask();
            const children = __tmGetTaskDetailProjectedDirectChildren(task);
            const count = root.querySelector('.tm-task-detail-section--subtasks .tm-task-detail-section-count');
            const tools = count instanceof HTMLElement ? count.closest('.tm-task-detail-section-tools') : null;
            let btn = root.querySelector('[data-tm-detail-toggle-completed-subtasks]');
            if (!children.length || !(count instanceof HTMLElement) || !(tools instanceof HTMLElement)) {
                try { btn?.remove?.(); } catch (e) {}
                subtaskReorder.sync();
                return false;
            }
            const showCompletedSubtasks = root.dataset.tmDetailSubtaskReorder === String(task?.id || '').trim() || (typeof __tmShouldShowCompletedSubtasksForTask === 'function'
                ? __tmShouldShowCompletedSubtasksForTask(getBoundTaskId() || taskId)
                : true);
            const action = showCompletedSubtasks ? __tmT("task.hideCompletedTasks") : __tmT("task.showCompletedTasks");
            if (!(btn instanceof HTMLButtonElement)) {
                btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'bc-btn bc-btn--sm tm-task-detail-subtask-visibility-btn';
                btn.setAttribute('data-tm-detail-toggle-completed-subtasks', '');
            }
            tools.insertBefore(btn, count);
            btn.classList.remove('is-active');
            btn.setAttribute('aria-pressed', showCompletedSubtasks ? 'false' : 'true');
            btn.innerHTML = __tmRenderLucideIcon(showCompletedSubtasks ? 'check-circle-2' : 'circle');
            try { __tmApplyTooltipAttrsToElement(btn, action, { side: 'bottom' }); } catch (e) {}
            try { btn.setAttribute('aria-label', action); } catch (e) {}
            subtaskReorder.sync();
            return true;
        };
        const subtaskReorder = __tmBindTaskDetailSubtaskReorder(root, { getTask: getBoundTask, on, signal: abortController.signal });
        let activeInlinePopover = null;
        let activeInlinePopoverTrigger = null;
        let activeInlinePopoverTriggerRect = null;
        let inlinePopoverCommitting = false;
        const subtaskSaveTimers = new Map();
        const subtaskTextareaMinHeight = 30;
        let subtaskContentSaveDepth = 0;
        let refreshWhiteboardOutlinePopover = () => false;
        let openWhiteboardOutlinePopover = () => false;
        let whiteboardOutlinePanDrag = null;
        const isWhiteboardOutlineCheckboxTarget = (target) => {
            const el = target instanceof Element ? target : null;
            return !!el?.closest?.('[data-tm-detail-whiteboard-outline-check],.tm-task-checkbox,.tm-task-checkbox-wrap,input[type="checkbox"]');
        };
        const syncWhiteboardOutline = () => {
            try {
                const task = getBoundTask();
                if (!task) return false;
                const popoverOpen = activeInlinePopover instanceof HTMLElement
                    && activeInlinePopover.classList.contains('tm-task-detail-inline-popover--whiteboard-outline');
                const synced = __tmSyncTaskDetailWhiteboardOutlineSection(root, task, buildDetailTip, { open: popoverOpen });
                if (popoverOpen) refreshWhiteboardOutlinePopover(activeInlinePopover, { closeIfMissing: true });
                return synced;
            } catch (e) {
                return false;
            }
        };
        const getAttachmentSection = () => root.querySelector('[data-tm-detail-attachment-section]');
        const getCurrentAttachmentPaths = (taskLike = null) => {
            const section = getAttachmentSection();
            if (section instanceof HTMLElement) {
                const displayedPaths = __tmReadTaskDetailAttachmentPathsFromSection(section);
                const displayedCount = Math.max(0, Number(section.dataset.tmAttachmentCount || 0));
                if (displayedPaths.length === displayedCount) return displayedPaths;
            }
            const task = (taskLike && typeof taskLike === 'object') ? taskLike : getBoundTask();
            return __tmGetTaskAttachmentPaths(task || {});
        };
        const syncAttachmentSection = (taskLike = null) => {
            const task = (taskLike && typeof taskLike === 'object') ? taskLike : getBoundTask();
            const section = getAttachmentSection();
            if (!(task && typeof task === 'object') || !(section instanceof HTMLElement)) return false;
            const expanded = section.dataset.tmExpanded === 'true';
            section.outerHTML = __tmBuildTaskDetailAttachmentSectionHtml(task, buildDetailTip, { expanded });
            return true;
        };
        const syncAttachmentSectionPaths = (taskLike, nextPaths) => {
            const task = (taskLike && typeof taskLike === 'object') ? taskLike : getBoundTask();
            if (!(task && typeof task === 'object')) return false;
            const currentPaths = __tmGetTaskAttachmentPaths(task);
            const nextTask = { ...task };
            __tmApplyTaskAttachmentPathsToTask(nextTask, nextPaths, {
                meta: __tmBuildTaskAttachmentMetaForPaths(
                    nextPaths,
                    currentPaths,
                    __tmGetTaskAttachmentMetaMap(task)
                ),
                attrsLoaded: true,
            });
            return syncAttachmentSection(nextTask);
        };
        const setAttachmentSectionExpanded = (expanded) => {
            const section = getAttachmentSection();
            if (!(section instanceof HTMLElement)) return false;
            const attachmentCount = Math.max(0, Number(section.dataset.tmAttachmentCount || 0));
            const canCollapse = attachmentCount > __TM_TASK_ATTACHMENT_DETAIL_COLLAPSE_COUNT;
            const nextExpanded = canCollapse ? !!expanded : true;
            section.dataset.tmExpanded = nextExpanded ? 'true' : 'false';
            const toggleBtn = section.querySelector('[data-tm-detail-attachment-toggle]');
            if (toggleBtn instanceof HTMLButtonElement) {
                const hiddenCount = Math.max(0, attachmentCount - __TM_TASK_ATTACHMENT_DETAIL_COLLAPSE_COUNT);
                toggleBtn.textContent = nextExpanded ? __tmT("ai.collapse") : __tmT("task.showMore", { hiddenCount: hiddenCount });
            }
            return true;
        };
        const readHiddenInputValue = (field) => {
            const input = root.querySelector(`input[type="hidden"][data-tm-detail="${field}"]`);
            return (input instanceof HTMLInputElement) ? String(input.value || '').trim() : '';
        };
        const setHiddenInputValue = (field, value) => {
            const input = root.querySelector(`input[type="hidden"][data-tm-detail="${field}"]`);
            if (input instanceof HTMLInputElement) input.value = String(value || '').trim();
        };
        const readPinnedValue = () => {
            const input = root.querySelector('[data-tm-detail="pinned"]');
            if (!(input instanceof HTMLInputElement)) return false;
            return input.type === 'checkbox'
                ? !!input.checked
                : !!String(input.value || '').trim();
        };
        const readReminderValue = () => {
            const cached = __tmPeekTaskReminderSnapshotByAnyId(getBoundTask() || taskId);
            if (cached && typeof cached === 'object') return cached.hasReminder === true;
            const task = getBoundTask();
            return !!(task && __tmHasReminderMark(task));
        };
        const readReminderTaskWithDisplayedDeadline = () => {
            const task = getBoundTask() || { id: taskId };
            // The date picker updates this input before the task write finishes.
            const completionTime = root.querySelector('input[type="hidden"][data-tm-detail="completionTime"]');
            return completionTime instanceof HTMLInputElement ? { ...task, completionTime: completionTime.value } : task;
        };
        const readReminderDisplayValue = () => {
            const task = readReminderTaskWithDisplayedDeadline();
            return __tmFormatTaskDetailReminderText(task, __tmPeekTaskReminderSnapshotByAnyId(task));
        };
        const readReminderTooltipValue = () => {
            const cached = __tmPeekTaskReminderSnapshotByAnyId(readReminderTaskWithDisplayedDeadline());
            if (cached && cached.hasReminder === true) return String(cached.tooltip || '').trim() || __tmT("quickbar.reminderAdded");
            return readReminderValue() ? __tmT("quickbar.reminderAdded") : __tmT("ai.warnings");
        };
        const readRepeatSummaryValue = () => {
            const task = getBoundTask();
            if (!task) return '';
            return __tmGetTaskRepeatSummary(__tmGetTaskRepeatRule(task), {
                startDate: task?.startDate,
                completionTime: task?.completionTime,
            });
        };
        const readTimeHubScheduleText = () => String(root.__tmTaskDetailTimeHubScheduleText || '').trim();
        const formatTimeHubScheduleText = (item) => {
            if (!item || typeof item !== 'object') return '';
            const startMs = new Date(item.start).getTime();
            if (!Number.isFinite(startMs)) return '';
            const start = new Date(startMs);
            const pad = (n) => String(n).padStart(2, '0');
            const dateKey = __tmNormalizeDateOnly(start);
            const timeText = item.allDay === true ? __tmT("calendar.allDay") : `${pad(start.getHours())}:${pad(start.getMinutes())}`;
            const taskDate = readHiddenInputValue('completionTime') || readHiddenInputValue('startDate');
            if (dateKey && taskDate && dateKey === taskDate) return timeText;
            const dateText = __tmFormatTaskDetailShortDate(dateKey, '');
            return dateText ? `${dateText} ${timeText}` : timeText;
        };
        const refreshTimeHubScheduleSummary = async () => {
            const tid = String(taskId || getBoundTask()?.id || '').trim();
            if (!tid || !globalThis.__tmCalendar || typeof globalThis.__tmCalendar.listTaskSchedulesByTaskId !== 'function') {
                try { root.__tmTaskDetailTimeHubScheduleText = ''; } catch (e) {}
                syncTimeHubTriggerFace();
                return;
            }
            try {
                const list = await globalThis.__tmCalendar.listTaskSchedulesByTaskId(tid, { futureOnly: true });
                const first = __tmGetTaskTimeHubUnexpiredSchedule(list);
                try { root.__tmTaskDetailTimeHubScheduleText = formatTimeHubScheduleText(first); } catch (e) {}
            } catch (e) {
                try { root.__tmTaskDetailTimeHubScheduleText = ''; } catch (e2) {}
            }
            if (!root.isConnected) return;
            syncTimeHubTriggerFace();
        };
        const syncTimeHubTriggerFace = () => {
            const trigger = root.querySelector('[data-tm-detail-time-hub-trigger]');
            const face = root.querySelector('[data-tm-detail-chip-face="timeHub"]');
            if (!(trigger instanceof HTMLElement) && !(face instanceof HTMLElement)) return;
            const task = getBoundTask() || {};
            const startDate = readHiddenInputValue('startDate');
            const completionTime = readHiddenInputValue('completionTime');
            const options = {
                startDate,
                completionTime,
                hasReminder: readReminderValue(),
                reminderText: readReminderDisplayValue(),
                scheduleText: readTimeHubScheduleText(),
                repeatSummary: readRepeatSummaryValue(),
            };
            const taskLike = {
                ...task,
                startDate,
                start_date: startDate,
                completionTime,
                completion_time: completionTime,
            };
            const hasValue = __tmTaskDetailTimeHubHasValue(taskLike, options);
            const label = __tmGetTaskDetailTimeHubLabel(taskLike, options);
            if (face instanceof HTMLElement) {
                face.innerHTML = __tmBuildTaskDetailTimeHubFace(taskLike, options);
            }
            if (trigger instanceof HTMLElement) {
                trigger.classList.toggle('has-value', hasValue);
                try { __tmApplyTooltipAttrsToElement(trigger, label, { side: 'bottom' }); } catch (e) {}
                try { trigger.setAttribute('aria-label', label); } catch (e) {}
                try { trigger.removeAttribute('title'); } catch (e) {}
            }
        };
        const syncRepeatChipFace = () => {
            const summary = readRepeatSummaryValue();
            const repeatFace = root.querySelector('[data-tm-detail-chip-face="repeat"]');
            if (repeatFace instanceof HTMLElement) repeatFace.innerHTML = __tmBuildTaskDetailCoreChipFace('repeat', summary);
            const repeatBtn = root.querySelector('[data-tm-detail-repeat-trigger]');
            if (repeatBtn instanceof HTMLElement) {
                repeatBtn.classList.toggle('has-value', !!summary);
                const label = summary || __tmT("quickbar.repeat");
                try { __tmApplyTooltipAttrsToElement(repeatBtn, label, { side: 'bottom' }); } catch (e) {}
                try { repeatBtn.setAttribute('aria-label', label); } catch (e) {}
                try { repeatBtn.removeAttribute('title'); } catch (e) {}
            }
            syncTimeHubTriggerFace();
        };
        const syncReminderChipFace = () => {
            const reminder = readReminderValue();
            const reminderText = reminder ? readReminderDisplayValue() : '';
            const reminderFace = root.querySelector('[data-tm-detail-chip-face="reminder"]');
            if (reminderFace instanceof HTMLElement) reminderFace.innerHTML = __tmBuildTaskDetailCoreChipFace('reminder', reminderText);
            const reminderBtn = root.querySelector('[data-tm-detail-reminder-toggle]');
            if (reminderBtn instanceof HTMLElement) {
                const label = reminder ? readReminderTooltipValue() : __tmT("ai.warnings");
                reminderBtn.classList.toggle('is-active', reminder);
                reminderBtn.classList.toggle('has-value', !!reminderText);
                reminderBtn.classList.toggle('tm-task-detail-core-chip--icon', !reminderText);
                try { __tmApplyTooltipAttrsToElement(reminderBtn, label, { side: 'bottom' }); } catch (e) {}
                try { reminderBtn.setAttribute('aria-label', label); } catch (e) {}
                try { reminderBtn.removeAttribute('title'); } catch (e) {}
            }
            syncTimeHubTriggerFace();
        };
        const refreshReminderButtonState = async (force = false) => {
            const reminderBtn = root.querySelector('[data-tm-detail-reminder-toggle], [data-tm-detail-time-hub-trigger]');
            if (!(reminderBtn instanceof HTMLElement)) {
                syncTimeHubTriggerFace();
                return;
            }
            syncReminderChipFace();
            const task = getBoundTask();
            const tid = String(task?.id || taskId || '').trim();
            if (!tid) return;
            try {
                const snapshot = await __tmGetTaskReminderSnapshotByAnyId(task || root.__tmTaskDetailTask || taskId, { force: !!force });
                const hasReminder = snapshot?.hasReminder === true;
                __tmSetTaskReminderMark(tid, hasReminder);
                const boundTask = getBoundTask();
                if (boundTask && __tmAreTaskDetailIdsEquivalent(boundTask.id, tid)) {
                    boundTask.bookmark = hasReminder ? '⏰' : '';
                    try { root.__tmTaskDetailTask = boundTask; } catch (e) {}
                }
            } catch (e) {
                if (!__tmReminderMarkCache.has(tid)) __tmReminderMarkCache.set(tid, false);
            }
            if (!root.isConnected) return;
            syncReminderChipFace();
        };
        const scheduleReminderButtonStateRefresh = () => {
            [180, 900, 2200, 4200].forEach((ms) => {
                try {
                    setTimeout(() => {
                        if (!root.isConnected) return;
                        void refreshReminderButtonState(true);
                    }, ms);
                } catch (e) {}
            });
        };
        const collectCustomTextFieldValues = () => {
            const values = {};
            root.querySelectorAll('textarea[data-tm-detail-custom-text-field]').forEach((el) => {
                if (!(el instanceof HTMLTextAreaElement)) return;
                const fieldId = String(el.getAttribute('data-tm-detail-custom-text-field') || '').trim();
                if (!fieldId) return;
                const field = __tmGetCustomFieldDefMap().get(fieldId);
                if (!field || String(field?.type || '').trim() !== 'text') return;
                values[fieldId] = String(__tmNormalizeCustomFieldValue(field, el.value) || '').trim();
            });
            return values;
        };
        const findTaskInTreeById = (taskLike, expectedId) => {
            const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
            const tid = String(expectedId || '').trim();
            if (!task || !tid) return null;
            if (__tmAreTaskDetailIdsEquivalent(task.id, tid)) return task;
            const children = Array.isArray(task.children) ? task.children : [];
            for (const child of children) {
                const found = findTaskInTreeById(child, tid);
                if (found) return found;
            }
            return null;
        };
        const findLoadedTaskTreeTaskById = (expectedId) => {
            const tid = String(expectedId || '').trim();
            if (!tid) return null;
            const docs = Array.isArray(state.taskTree) ? state.taskTree : [];
            for (const doc of docs) {
                const found = findTaskInTreeById({ children: Array.isArray(doc?.tasks) ? doc.tasks : [] }, tid);
                if (found) return found;
            }
            return null;
        };
        const preserveTaskDetailChildren = (nextTask, fallbackTask = null) => {
            const next = (nextTask && typeof nextTask === 'object') ? nextTask : null;
            if (!next) return nextTask;
            const rawId = String(next.id || fallbackTask?.id || getBoundTaskId() || taskId || '').trim();
            const resolvedId = __tmResolveTaskDetailEffectiveId(rawId) || rawId;
            const aliases = Array.from(new Set([rawId, resolvedId].map((id) => String(id || '').trim()).filter(Boolean)));
            if (Array.isArray(next.children) && next.children.length > 0) return next;
            for (const id of aliases) {
                const treeTask = findLoadedTaskTreeTaskById(id);
                if (treeTask && treeTask !== next && Array.isArray(treeTask.children)) {
                    next.children = treeTask.children;
                    return next;
                }
            }
            const candidates = [
                root.__tmTaskDetailTask,
                fallbackTask,
                getBoundTask(),
                ...aliases.map((id) => resolveDetailTaskById(id, { includePending: true, preferPending: true, includeWhiteboard: true })),
            ];
            for (const candidate of candidates) {
                if (candidate === next) continue;
                const children = Array.isArray(candidate?.children) ? candidate.children : [];
                if (children.length > 0) {
                    next.children = children;
                    return next;
                }
            }
            return next;
        };
        const patchLoadedTaskBlockForDetail = (nextTask) => {
            const next = (nextTask && typeof nextTask === 'object') ? nextTask : null;
            if (!next || typeof __tmPatchLoadedTaskBlockInPlace !== 'function') return null;
            const tid = String(next.id || '').trim();
            if (!tid) return null;
            let docId = '';
            try { docId = __tmPatchLoadedTaskBlockInPlace(tid, next); } catch (e) { docId = ''; }
            if (!docId) return null;
            return findLoadedTaskTreeTaskById(tid) || next;
        };
        const cacheTaskTreeForDetail = (taskLike) => {
            const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
            if (!task) return null;
            try { __tmRestoreTaskFlatMap(task); } catch (e) {}
            try {
                return __tmCacheTaskInState(task, {
                    docNameFallback: task.doc_name || task.docName || __tmT("kernel.untitledDocument")
                }) || task;
            } catch (e) {
                return task;
            }
        };
        const resolveDetailNavigationTask = async (nextTaskId) => {
            const requestedId = String(nextTaskId || '').trim();
            if (!requestedId) return null;
            const resolveNavigationTask = (id) => (String(state.viewMode || '').trim() === 'checklist'
                ? __tmGetChecklistDetailTaskById(id, { includePending: true, preferPending: true, includeWhiteboard: true })
                : __tmGetTaskDetailTaskById(id, { includePending: true, preferPending: true, includeWhiteboard: true }));
            let resolvedId = __tmResolveTaskDetailEffectiveId(requestedId) || requestedId;
            let nextTask = resolveNavigationTask(resolvedId);
            if (!nextTask && resolvedId !== requestedId) {
                nextTask = resolveNavigationTask(requestedId);
            }
            if (!nextTask) {
                nextTask = findTaskInTreeById(getBoundTask(), resolvedId);
                if (!nextTask && resolvedId !== requestedId) nextTask = findTaskInTreeById(getBoundTask(), requestedId);
                if (nextTask) nextTask = cacheTaskTreeForDetail(nextTask);
            }
            if (!nextTask) {
                try {
                    const normalizedId = await __tmResolveTaskIdFromAnyBlockId(resolvedId);
                    if (normalizedId) resolvedId = normalizedId;
                } catch (e) {}
                nextTask = resolveNavigationTask(resolvedId);
            }
            if (!nextTask) {
                try { nextTask = await __tmEnsureTaskInStateById(resolvedId); } catch (e) { nextTask = null; }
            }
            if (!nextTask) {
                try { nextTask = await __tmBuildTaskLikeFromBlockId(resolvedId); } catch (e) { nextTask = null; }
                if (nextTask) nextTask = cacheTaskTreeForDetail(nextTask);
            }
            if (!nextTask && resolvedId !== requestedId) {
                nextTask = findTaskInTreeById(getBoundTask(), requestedId);
                if (nextTask) nextTask = cacheTaskTreeForDetail(nextTask);
            }
            return nextTask || null;
        };
        const captureInlineSubtaskDraftSnapshot = (nextTaskId = taskId) => {
            try { return __tmCaptureTaskDetailSubtaskDraftSnapshot(root, nextTaskId); } catch (e) { return null; }
        };
        const restoreInlineSubtaskDraftSnapshot = (snapshot) => {
            if (!snapshot || typeof snapshot !== 'object') return;
            try { __tmRestoreTaskDetailSubtaskDraftSnapshot(root, snapshot); } catch (e) {}
        };
        const captureRemarkDraftSnapshot = (nextTaskId = taskId) => {
            try { return __tmCaptureTaskDetailRemarkDraftSnapshot(root, nextTaskId); } catch (e) { return null; }
        };
        const restoreRemarkDraftSnapshot = (snapshot) => {
            if (!snapshot || typeof snapshot !== 'object') return;
            try { __tmRestoreTaskDetailRemarkDraftSnapshot(root, snapshot); } catch (e) {}
        };
        const refreshBoundDetail = async (nextTaskId = taskId) => {
            const requestedId = String(nextTaskId || '').trim();
            if (!requestedId) return;
            if (!isSessionActive()) return;
            try {
                const draftSnapshot = captureInlineSubtaskDraftSnapshot(requestedId);
                const remarkDraftSnapshot = captureRemarkDraftSnapshot(requestedId);
                const nextTask = await resolveDetailNavigationTask(requestedId);
                if (!nextTask || !isSessionActive()) {
                    try { hint(__tmT("task.taskDataNotFoundCannotOpenDetails"), 'warning'); } catch (e) {}
                    return;
                }
                const nextId = String(nextTask.id || requestedId).trim() || requestedId;
                const effectiveNextId = __tmResolveTaskDetailEffectiveId(nextId) || nextId;
                if (embedded && !root.isConnected) return;
                if (embedded && (String(root.id || '').trim() === 'tmTaskDetailSheetPanel' || String(state.viewMode || '').trim() === 'checklist' || String(state.viewMode || '').trim() === 'whiteboard')) {
                    const currentDetailId = String(state.detailTaskId || '').trim();
                    state.detailTaskId = effectiveNextId;
                    if (!__tmAreTaskDetailIdsEquivalent(effectiveNextId, currentDetailId)) {
                        state.checklistDetailDismissed = false;
                        state.checklistDetailSheetOpen = true;
                    }
                    let refreshed = false;
                    try { refreshed = !!__tmRefreshTaskDetailSheetInPlace(state.modal, `${bindSource}:open-child`); } catch (e) {}
                    try { refreshed = !!__tmRefreshChecklistSelectionInPlace(state.modal, 'detail-open-child') || refreshed; } catch (e) {}
                    if (!refreshed) render();
                    return;
                }
                if (embedded && __tmIsKanbanDetailHostMode()) {
                    state.kanbanDetailTaskId = effectiveNextId;
                    state.kanbanDetailAnchorTaskId = effectiveNextId;
                    if (!__tmRefreshKanbanDetailInPlace(state.modal, { source: `${bindSource}:open-child` })) render();
                    return;
                }
                try { root.__tmTaskDetailTask = nextTask; } catch (e) {}
                try { root.dataset.tmDetailTaskId = effectiveNextId; } catch (e) {}
                try { root.__tmTaskDetailTaskId = effectiveNextId; } catch (e) {}
                try { __tmCloseTaskDetailMoreMenu(); } catch (e) {}
                try {

                } catch (e) {}
                try { __tmDestroyTaskDetailNoteViewForRoot(root, `${bindSource}:open-child`); } catch (e) {}
                root.innerHTML = __tmBuildTaskDetailInnerHtml(nextTask, opts);
                __tmBindTaskDetailEditor(root, effectiveNextId, { ...options, source: `${bindSource}:open-child`, task: nextTask });
                restoreInlineSubtaskDraftSnapshot(draftSnapshot);
                restoreRemarkDraftSnapshot(remarkDraftSnapshot);
                try { __tmBindFloatingTooltips(root); } catch (e) {}
            } catch (e) {
                try { hint(__tmT("task.failedToOpenTaskDetails", { message: e.message }), 'error'); } catch (err) {}
            }
        };
        const rerenderChecklistPreserveScroll = () => {
            const modal = state.modal instanceof Element ? state.modal : null;
            const scroller = modal?.querySelector?.('.tm-checklist-scroll');
            const top = Number(scroller?.scrollTop || 0);
            const left = Number(scroller?.scrollLeft || 0);
            if (!state.viewScroll || typeof state.viewScroll !== 'object') state.viewScroll = {};
            state.viewScroll.list = { top, left };
            try { render(); } catch (e) { return; }
            const restore = () => {
                try {
                    const nextScroller = state.modal?.querySelector?.('.tm-checklist-scroll');
                    if (nextScroller) {
                        nextScroller.scrollTop = top;
                        nextScroller.scrollLeft = left;
                    }
                } catch (e) {}
            };
            try { restore(); } catch (e) {}
            try { requestAnimationFrame(restore); } catch (e) {}
            try { setTimeout(restore, 30); } catch (e) {}
        };
        const captureEmbeddedDetailScroll = () => {
            const modal = state.modal instanceof Element ? state.modal : null;
            if (!(modal instanceof Element) || !embedded) return null;
            if (String(state.viewMode || '').trim() !== 'checklist' && String(state.viewMode || '').trim() !== 'whiteboard') return null;
            const panel = __tmResolveChecklistDetailPanel(modal).panel;
            if (!(panel instanceof HTMLElement)) return null;
            return {
                top: Number(panel.scrollTop || 0),
                left: Number(panel.scrollLeft || 0),
            };
        };
        const restoreEmbeddedDetailScroll = (snapshot, options = {}) => {
            if (!snapshot || !embedded) return;
            const opts = (options && typeof options === 'object') ? options : {};
            const restore = () => {
                const modal = state.modal instanceof Element ? state.modal : null;
                if (!(modal instanceof Element)) return;
                const panel = __tmResolveChecklistDetailPanel(modal).panel;
                if (!(panel instanceof HTMLElement)) return;
                if (opts.onlyIfNear === true) {
                    const threshold = Math.max(0, Number(opts.threshold ?? 80) || 80);
                    if (Math.abs(Number(panel.scrollTop || 0) - Number(snapshot.top || 0)) > threshold) return;
                    if (Math.abs(Number(panel.scrollLeft || 0) - Number(snapshot.left || 0)) > threshold) return;
                }
                try {
                    panel.scrollTop = Number(snapshot.top || 0);
                    panel.scrollLeft = Number(snapshot.left || 0);
                } catch (e) {}
            };
            try { restore(); } catch (e) {}
            try { requestAnimationFrame(restore); } catch (e) {}
            try { setTimeout(restore, 30); } catch (e) {}
        };
        const syncMetaChipFaces = () => {
            root.querySelector('.tm-task-detail-core-meta')?.classList.toggle('tm-task-date-rollup', !!globalThis.__tmIsTaskDateRollup?.(getBoundTask()));
            const checkin = typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(getBoundTask());
            if (checkin) {
                for (const field of ['startDate', 'completionTime']) setHiddenInputValue(field, getBoundTask()?.[field] || '');
            }
            const startValue = readHiddenInputValue('startDate');
            const endValue = readHiddenInputValue('completionTime');
            const durationValue = readHiddenInputValue('duration');
            const tomatoEstimateValue = readHiddenInputValue('tomatoEstimateCount');
            const focusTaskLike = {
                ...(getBoundTask() || {}),
                duration: durationValue,
                tomatoEstimateCount: tomatoEstimateValue,
                tomato_estimate_count: tomatoEstimateValue,
            };
            const focusSummaryValue = __tmGetTaskTomatoSummaryText(focusTaskLike);
            const pinned = readPinnedValue();

            const startFace = root.querySelector('[data-tm-detail-chip-face="startDate"]');
            if (startFace instanceof HTMLElement) startFace.innerHTML = __tmBuildTaskDetailCoreChipFace('startDate', startValue);
            const startBtn = root.querySelector('[data-tm-detail-date-trigger="startDate"]');
            if (startBtn instanceof HTMLElement) {
                startBtn.classList.toggle('has-value', !!startValue);
                startBtn.style.display = checkin ? 'none' : '';
            }

            const endFace = root.querySelector('[data-tm-detail-chip-face="completionTime"]');
            if (endFace instanceof HTMLElement) endFace.innerHTML = __tmBuildTaskDetailCoreChipFace('completionTime', endValue);
            const endBtn = root.querySelector('[data-tm-detail-date-trigger="completionTime"]');
            if (endBtn instanceof HTMLElement) endBtn.classList.toggle('has-value', !!endValue);

            const focusSummaryFace = root.querySelector('[data-tm-detail-chip-face="tomatoSummary"]');
            if (focusSummaryFace instanceof HTMLElement) focusSummaryFace.innerHTML = __tmBuildTaskDetailCoreChipFace('tomatoSummary', focusTaskLike);
            const focusSummaryBtn = root.querySelector('[data-tm-detail-focus-summary-trigger]');
            if (focusSummaryBtn instanceof HTMLElement) focusSummaryBtn.classList.toggle('has-value', !!focusSummaryValue);

            syncRepeatChipFace();
            syncReminderChipFace();

            const pinnedFace = root.querySelector('[data-tm-detail-chip-face="pinned"]');
            if (pinnedFace instanceof HTMLElement) pinnedFace.innerHTML = __tmBuildTaskDetailCoreChipFace('pinned', pinned ? '1' : '');
            const pinnedBtn = root.querySelector('[data-tm-detail-pinned-toggle]');
            if (pinnedBtn instanceof HTMLElement) {
                pinnedBtn.classList.toggle('is-active', pinned);
                try { __tmApplyTooltipAttrsToElement(pinnedBtn, pinned ? __tmT("ai.unpin") : __tmT("kernel.pin"), { side: 'bottom' }); } catch (e) {}
                try { pinnedBtn.setAttribute('aria-label', pinned ? __tmT("ai.unpin") : __tmT("kernel.pin")); } catch (e) {}
                try { pinnedBtn.removeAttribute('title'); } catch (e) {}
            }
            syncWhiteboardOutline();
        };
        const serializeFormState = (formState = null) => {
            const s = (formState && typeof formState === 'object') ? formState : collectFormState();
            return JSON.stringify([s.nextContent, s.nextStatus, s.nextPriority, s.nextPinned, s.nextStart, s.nextEnd, s.nextDuration, s.nextTomatoEstimateCount, s.nextRemark, s.nextCustomFieldTextValues]);
        };
        const syncSerializedSnapshot = () => {
            try {
                const serialized = serializeFormState(collectFormState());
                if (saving && activeSaveSerialized && serialized !== activeSaveSerialized) return;
                lastSerialized = serialized;
            } catch (e) {}
        };
        const createSaveRequestOptions = (saveOptions = {}) => {
            const opts = (typeof saveOptions === 'object' && saveOptions !== null)
                ? saveOptions
                : { showHint: !!saveOptions };
            return {
                showHint: !!opts.showHint,
                closeAfterSave: !!opts.closeAfterSave,
                preserveFocus: opts.preserveFocus !== false,
                skipRerender: !!opts.skipRerender,
                waitForCommit: opts.waitForCommit === true,
            };
        };
        const mergeSaveRequestOptions = (base = null, next = null) => {
            const left = base && typeof base === 'object' ? base : createSaveRequestOptions();
            const right = next && typeof next === 'object' ? next : createSaveRequestOptions();
            return {
                showHint: !!(left.showHint || right.showHint),
                closeAfterSave: !!(left.closeAfterSave || right.closeAfterSave),
                preserveFocus: left.preserveFocus !== false && right.preserveFocus !== false,
                skipRerender: left.skipRerender === true && right.skipRerender === true,
                waitForCommit: left.waitForCommit === true || right.waitForCommit === true,
            };
        };
        const resetQueuedSaveRequest = () => {
            queuedSaveRequested = false;
            queuedSaveOptions = createSaveRequestOptions();
            queuedSaveFormState = null;
        };
        const queueSaveRequest = (saveOptions = {}, formState = null) => {
            queuedSaveRequested = true;
            queuedSaveOptions = mergeSaveRequestOptions(queuedSaveOptions, createSaveRequestOptions(saveOptions));
            if (formState && typeof formState === 'object') queuedSaveFormState = formState;
        };
        resetQueuedSaveRequest();
        const shouldDeferAutoSaveWhileFocused = () => {
            if (__tmTaskTitleHasOpenPopover(root)) return true;
            try {
                const active = document.activeElement;
                if (!(active instanceof Element) || !root.contains(active)) return false;
                return active.dataset?.composing === 'true';
            } catch (e) {
                return false;
            }
        };
        const getRemarkTextarea = () => {
            const textarea = root.querySelector('textarea[data-tm-detail=remark]');
            return textarea instanceof HTMLTextAreaElement ? textarea : null;
        };
        const syncRemarkSavedState = (savedValue, expectedTaskId = taskId) => {
            if (!isSessionActive(expectedTaskId)) return false;
            const textarea = getRemarkTextarea();
            if (!textarea) return false;
            try { return __tmSyncTaskDetailRemarkTextareaSavedState(textarea, savedValue); } catch (e) { return false; }
        };
        const isDetailEditorFocused = () => {
            try {
                const active = document.activeElement;
                return !!(active instanceof Element && root.contains(active) && active.closest?.('[data-tm-detail="content"], [data-tm-detail="remark"], [data-tm-detail-custom-text-field], [data-tm-detail-subtask-content], [data-tm-detail-subtask-draft-input]'));
            } catch (e) {
                return false;
            }
        };
        on(root.querySelector('[data-tm-detail="more"]'), 'click', (ev) => {
            try { ev.preventDefault(); } catch (e) {}
            try { ev.stopPropagation(); } catch (e) {}
            const boundTaskId = String(getBoundTaskId() || getBoundTask()?.id || taskId || '').trim();
            if (!boundTaskId) return;
            __tmOpenTaskDetailMoreMenu(
                ev.currentTarget instanceof Element ? ev.currentTarget : root.querySelector('[data-tm-detail="more"]'),
                boundTaskId,
                { pinned: readPinnedValue() }
            );
        });
        on(root, 'click', async (ev) => {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target) return;
            const parentTaskButton = target.closest('[data-tm-detail-parent-task]');
            if (parentTaskButton instanceof HTMLElement && root.contains(parentTaskButton)) {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const parentTaskId = String(parentTaskButton.getAttribute('data-tm-detail-parent-task') || '').trim();
                if (parentTaskId) {
                    if (embedded) await refreshBoundDetail(parentTaskId);
                    else await window.tmOpenTaskDetail?.(parentTaskId, ev);
                }
                return;
            }
            const toggle = target.closest('[data-tm-detail-whiteboard-outline-toggle]');
            if (toggle instanceof HTMLElement && root.contains(toggle)) {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (typeof window.tmRequireFullFeature === 'function' && !window.tmRequireFullFeature('whiteboard-detail-locate', __tmT("task.taskDetailsWhiteboardBackLink"))) return;
                openWhiteboardOutlinePopover(toggle);
                return;
            }
            const node = target.closest('[data-tm-detail-whiteboard-outline-node]');
            if (!(node instanceof HTMLElement) || !root.contains(node)) return;
            if (isWhiteboardOutlineCheckboxTarget(target)) return;
            try { ev.preventDefault(); } catch (e) {}
            try { ev.stopPropagation(); } catch (e) {}
            if (typeof window.tmRequireFullFeature === 'function' && !window.tmRequireFullFeature('whiteboard-detail-locate', __tmT("task.taskDetailsWhiteboardBackLink"))) return;
            const nodeTaskId = String(node.getAttribute('data-task-id') || '').trim();
            const jumped = await window.tmJumpToWhiteboardTask?.(nodeTaskId || getBoundTaskId() || taskId, ev);
            const keepChecklistSideDetailOpen = embedded && String(root.id || '').trim() === 'tmChecklistDetailPanel';
            if (jumped !== false && !keepChecklistSideDetailOpen) await close();
        });
        on(root.querySelector('[data-tm-detail="close"]'), 'click', close);
        on(root.querySelector('[data-tm-detail="cancel"]'), 'click', close);
        const jumpBtn = root.querySelector('[data-tm-detail="jump"]');
        on(jumpBtn, 'click', async (ev) => {
            try { ev.preventDefault(); } catch (e) {}
            try {
                const boundTaskId = String(getBoundTask()?.id || taskId || '').trim();
                if (typeof __tmIsOptimisticTempTaskId === 'function' && __tmIsOptimisticTempTaskId(boundTaskId)) {
                    try { hint(__tmT("task.theTaskIsBeingWrittenYouCanJumpTo2"), 'info'); } catch (e) {}
                    return;
                }
                const jumped = await tmJumpToTask(boundTaskId || taskId, ev);
                const keepChecklistSideDetailOpen = embedded && String(root.id || '').trim() === 'tmChecklistDetailPanel';
                if (jumped !== false && !keepChecklistSideDetailOpen) await close();
            } catch (e) {}
        });
        on(root.querySelector('[data-tm-detail="location-doc"]'), 'click', (ev) => {
            try { ev.preventDefault(); } catch (e) {}
            try { ev.stopPropagation(); } catch (e) {}
            try { tmPickTaskDocInline(getBoundTaskId() || taskId, ev.currentTarget, ev); } catch (e) {}
        });
        on(root.querySelector('[data-tm-detail="location-heading"]'), 'click', (ev) => {
            try { ev.preventDefault(); } catch (e) {}
            try { ev.stopPropagation(); } catch (e) {}
            try { tmPickHeadingInline(getBoundTaskId() || taskId, ev.currentTarget, ev); } catch (e) {}
        });
        on(root.querySelector('[data-tm-detail="editPrompt"]'), 'click', (ev) => {
            try { ev.preventDefault(); } catch (e) {}
            try { tmEdit(getBoundTaskId() || taskId); } catch (e) {}
        });
        __tmMountTaskTitleEditor(root.querySelector('[data-tm-detail="content"]'), getBoundTask(), { signal: abortController.signal });
        const collectFormState = () => {
            const task = getBoundTask();
            const normalize = (s) => {
                const v = String(s || '').trim();
                if (!v) return '';
                try { if (typeof __tmNormalizeDateOnly === 'function') return __tmNormalizeDateOnly(v); } catch (e) {}
                return v;
            };
            const contentEditor = root.querySelector('[data-tm-detail="content"]');
            const hasContentEditor = __tmIsTaskTitleEditor(contentEditor);
            const nextContent = hasContentEditor ? String(contentEditor.value || '').trim() : '';
            const nextStatus = String(root.querySelector('[data-tm-detail="status"]')?.value || '').trim()
                || __tmResolveTaskStatusId(task)
                || __tmGetDefaultUndoneStatusId(SettingsStore?.data?.customStatusOptions || []);
            const nextPriority = String(root.querySelector('[data-tm-detail="priority"]')?.value || '').trim();
            const pinnedInput = root.querySelector('[data-tm-detail="pinned"]');
            const nextPinned = (pinnedInput instanceof HTMLInputElement)
                ? (pinnedInput.type === 'checkbox' ? !!pinnedInput.checked : !!String(pinnedInput.value || '').trim())
                : false;
            const nextStart = normalize(root.querySelector('[data-tm-detail="startDate"]')?.value);
            const nextEnd = normalize(root.querySelector('[data-tm-detail="completionTime"]')?.value);
            const nextDuration = String(root.querySelector('[data-tm-detail="duration"]')?.value || '').trim();
            const nextTomatoEstimateCount = __tmNormalizeTomatoCountValue(root.querySelector('[data-tm-detail="tomatoEstimateCount"]')?.value || '');
            const nextRemark = __tmNormalizeRemarkMarkdown(root.querySelector('[data-tm-detail="remark"]')?.value || '');
            const nextCustomFieldTextValues = collectCustomTextFieldValues();
            return {
                task,
                hasContentEditor,
                nextContent,
                nextStatus,
                nextPriority,
                nextPinned,
                nextStart,
                nextEnd,
                nextDuration,
                nextTomatoEstimateCount,
                nextRemark,
                nextCustomFieldTextValues
            };
        };
        const captureFormStateSnapshot = (formState = null) => {
            const source = formState && typeof formState === 'object' ? formState : collectFormState();
            const sourceTask = source.task && typeof source.task === 'object' ? source.task : null;
            const task = sourceTask ? { ...sourceTask } : null;
            if (task && sourceTask.customFieldValues && typeof sourceTask.customFieldValues === 'object') {
                task.customFieldValues = { ...sourceTask.customFieldValues };
            }
            if (task && sourceTask.custom_field_values && typeof sourceTask.custom_field_values === 'object') {
                task.custom_field_values = { ...sourceTask.custom_field_values };
            }
            const nextCustomFieldTextValues = Object.freeze({ ...(source.nextCustomFieldTextValues || {}) });
            if (task) Object.freeze(task);
            return Object.freeze({
                ...source,
                task,
                nextCustomFieldTextValues,
            });
        };
        const isFormStateForBoundTask = (formState) => {
            const capturedTaskId = String(formState?.task?.id || '').trim();
            const expectedTaskId = String(taskId || '').trim();
            if (!capturedTaskId || !expectedTaskId) return false;
            return __tmAreTaskDetailIdsEquivalent(capturedTaskId, expectedTaskId);
        };
        const buildDetailDiff = (taskLike, formState) => {
            const task0 = (taskLike && typeof taskLike === 'object') ? taskLike : {};
            const currentContent = __tmGetTaskTitleMarkdown(task0);
            const currentStatus = __tmResolveTaskStatusId(task0);
            const currentPriority = String(task0.priority || task0.custom_priority || '').trim();
            const currentPinned = !!(task0.pinned === true || task0.pinned === '1' || task0.pinned === 1 || String(task0.custom_pinned || '').trim() === '1');
            const currentStart = String(task0.startDate || task0.start_date || '').trim();
            const currentEnd = String(task0.completionTime || task0.completion_time || '').trim();
            const currentDuration = String(task0.duration || '').trim();
            const currentTomatoEstimateCount = __tmGetTaskTomatoEstimateCount(task0);
            const currentRemark = __tmNormalizeRemarkMarkdown(__tmGetTaskDetailRemarkRaw(task0));

            const metaPatch = {};
            const timePatch = {};
            const changedKeys = [];
            const changedCustomFieldTextValues = {};

            const contentChanged = formState.nextContent !== currentContent;
            const statusChanged = formState.nextStatus !== currentStatus;

            if (formState.nextPriority !== currentPriority) {
                metaPatch.priority = formState.nextPriority;
                changedKeys.push('priority');
            }
            if (formState.nextPinned !== currentPinned) {
                metaPatch.pinned = formState.nextPinned ? '1' : '';
                changedKeys.push('pinned');
            }
            if (!globalThis.__tmIsTaskDateRollup?.(getBoundTask()) && formState.nextStart !== currentStart) {
                timePatch.startDate = formState.nextStart;
                changedKeys.push('startDate');
            }
            if (!globalThis.__tmIsTaskDateRollup?.(getBoundTask()) && formState.nextEnd !== currentEnd) {
                timePatch.completionTime = formState.nextEnd;
                changedKeys.push('completionTime');
            }
            if (formState.nextDuration !== currentDuration) {
                timePatch.duration = formState.nextDuration;
                changedKeys.push('duration');
            }
            if (formState.nextTomatoEstimateCount !== currentTomatoEstimateCount) {
                metaPatch.tomatoEstimateCount = formState.nextTomatoEstimateCount;
                changedKeys.push('tomatoEstimateCount');
            }
            if (formState.nextRemark !== currentRemark) {
                metaPatch.remark = formState.nextRemark;
                changedKeys.push('remark');
            }

            Object.entries(formState.nextCustomFieldTextValues || {}).forEach(([fieldId, fieldValue]) => {
                const customFieldId = String(fieldId || '').trim();
                const field = __tmGetCustomFieldDefMap().get(customFieldId);
                if (!field || String(field?.type || '').trim() !== 'text' || !__tmIsCustomFieldApplicableToTask(field, task0)) return;
                const normalizedNext = String(__tmNormalizeCustomFieldValue(field, fieldValue) || '').trim();
                const currentValue = String(__tmNormalizeCustomFieldValue(field, __tmGetTaskCustomFieldValue(task0, customFieldId)) || '').trim();
                if (normalizedNext === currentValue) return;
                changedCustomFieldTextValues[customFieldId] = normalizedNext;
                changedKeys.push(__tmBuildCustomFieldColumnKey(customFieldId));
            });
            if (Object.keys(changedCustomFieldTextValues).length > 0) {
                metaPatch.customFieldValues = changedCustomFieldTextValues;
            }

            const pureTimeOnly = !contentChanged
                && !statusChanged
                && changedKeys.length > 0
                && changedKeys.every((key) => key === 'startDate' || key === 'completionTime' || key === 'duration' || key === 'tomatoEstimateCount');

            return {
                contentChanged,
                statusChanged,
                metaPatch,
                timePatch,
                changedCustomFieldTextValues,
                changedKeys,
                pureTimeOnly,
            };
        };
        const runSaveOnce = async (saveOptions = true, capturedFormState = null) => {
            const opts = createSaveRequestOptions(saveOptions);
            const showHint = !!opts.showHint;
            const closeAfterSave = !!opts.closeAfterSave;
            const preserveFocus = opts.preserveFocus !== false;
            const skipRerender = !!opts.skipRerender;
            const waitForCommit = opts.waitForCommit === true;
            const formState = capturedFormState && typeof capturedFormState === 'object'
                ? capturedFormState
                : captureFormStateSnapshot();
            if (!isFormStateForBoundTask(formState)) {
                try {

                } catch (e) {}
                if (showHint) hint(__tmT("task.theTaskChangedDataThatDoesNotMatchWas"), 'warning');
                return false;
            }
            const {
                task,
                nextContent,
                nextStatus,
                nextPriority,
                nextPinned,
                nextStart,
                nextEnd,
                nextDuration,
                nextTomatoEstimateCount,
                nextRemark,
                nextCustomFieldTextValues
            } = formState;
            if (!task) {
                try {

                } catch (e) {}
                if (showHint) hint(__tmT("task.taskDataNotFoundCannotSave"), 'warning');
                return false;
            }
            if (formState.hasContentEditor === false) {
                try {

                } catch (e) {}
                return true;
            }
            if (!nextContent) {
                try {

                } catch (e) {}
                if (showHint) hint(__tmT("task.taskContentCannotBeEmpty"), 'warning');
                return false;
            }
            const serialized = serializeFormState(formState);
            if (serialized === lastSerialized && !showHint) {
                try {

                } catch (e) {}
                return true;
            }
            if (saving) {
                try {

                } catch (e) {}
                return false;
            }
            setTaskDetailPendingSave(true);
            saving = true;
            activeSaveSerialized = serialized;
            const detailScrollSnapshotForSave = (() => {
                try {
                    if (embedded) return __tmCaptureChecklistDetailScrollSnapshot(state.modal);
                    return __tmCaptureStandaloneTaskDetailScrollSnapshot();
                } catch (e) {
                    return null;
                }
            })();

            try {
                const diff = buildDetailDiff(task, formState);
                if (diff.changedKeys.length === 0) {
                    pendingDetailCommitErrors.delete('content');
                    Array.from(pendingDetailCommitErrors.keys()).forEach((key) => {
                        if (String(key || '').startsWith('field:')) pendingDetailCommitErrors.delete(key);
                    });
                }
                try {

                } catch (e) {}
                if (!__tmIsCollectedOtherBlockTask(task) && diff.contentChanged) {
                    try {

                    } catch (e) {}
                    const patchContent = globalThis.__tmRequireTaskMutation?.('patchContent');
                    if (typeof patchContent !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchcontent"));
                    const contentSavePromise = patchContent(task.id, nextContent, {
                        background: !waitForCommit,
                        wait: waitForCommit,
                        skipInteractionGate: true,
                        defer: false,
                        showErrorHint: !waitForCommit && showHint,
                        onPending: (pendingPromise, op) => {
                            const opId = String(op?.id || '').trim();
                            trackDetailCommit(pendingPromise, ['content'], opId);
                            Promise.resolve(pendingPromise).then(() => {
                                if (!isSessionActive(task.id)) return;
                                const editor = root.querySelector('[data-tm-detail="content"]');
                                if (__tmIsTaskTitleEditor(editor)) editor.dataset.savedValue = nextContent;
                            }).catch(() => null);
                        },
                    });
                    if (waitForCommit) {
                        await contentSavePromise;
                    } else {
                        Promise.resolve(contentSavePromise).catch((e) => {
                            try {

                            } catch (e2) {}
                            if (showHint) {
                                try { hint(__tmT("task.failedToSaveTheContent", { message: e.message }), 'error'); } catch (e2) {}
                            }
                        });
                    }
                }
                const fieldPatch = {
                    ...(diff.statusChanged ? { customStatus: nextStatus } : {}),
                    ...((diff.timePatch && typeof diff.timePatch === 'object') ? diff.timePatch : {}),
                    ...((diff.metaPatch && typeof diff.metaPatch === 'object') ? diff.metaPatch : {}),
                };
                if (Object.keys(fieldPatch).length > 0) {
                    try {

                    } catch (e) {}
                    const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                    if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
                    const fieldSavePromise = patchTask(task.id, fieldPatch, {
                        source: 'detail',
                        label: __tmT("task.taskFields"),
                        background: !waitForCommit,
                        wait: waitForCommit,
                        defer: false,
                        skipInteractionGate: true,
                        reason: diff.pureTimeOnly ? 'detail-time-save' : 'detail-save',
                        skipDetailPatch: true,
                        allowMountedInactive: true,
                        showErrorHint: !waitForCommit && showHint,
                        onPending: (pendingPromise, op) => {
                            const opId = String(op?.id || '').trim();
                            trackDetailCommit(pendingPromise, Object.keys(fieldPatch).map((key) => `field:${key}`), opId);
                            if (Object.prototype.hasOwnProperty.call(fieldPatch, 'remark')) {
                                Promise.resolve(pendingPromise).then(() => {
                                    syncRemarkSavedState(nextRemark, task.id);
                                }, () => null);
                            }
                        },
                    });
                    if (waitForCommit) {
                        const fieldResult = await fieldSavePromise;
                        if (fieldResult === false) throw new Error(__tmT("task.taskFieldWritesAreNotFinished"));
                    } else {
                        Promise.resolve(fieldSavePromise).then((result) => {
                            if (result !== false) return;
                            try {

                            } catch (e) {}
                        }).catch((e) => {
                            try {

                            } catch (e2) {}
                            if (showHint) {
                                try { hint(__tmT("task.failedToSaveTheTaskFields", { message: e.message }), 'error'); } catch (e2) {}
                            }
                        });
                    }
                }
                const latestTask = resolveDetailTaskById(task.id, { includePending: true, preferPending: true }) || task;
                if (diff.contentChanged) {
                    try { syncTaskContentInVisibleViews(latestTask); } catch (e) {}
                }
                if (!isSessionActive(task.id)) {
                    try { __tmInvalidateTasksQueryCacheByDocId(task.root_id || task.docId); } catch (e) {}
                    return true;
                }
                try { root.__tmTaskDetailTask = latestTask; } catch (e) {}
                refreshStatusSelectUi();
                refreshPrioritySelectUi();
                syncMetaChipFaces();
                try { __tmInvalidateTasksQueryCacheByDocId(task.root_id || task.docId); } catch (e) {}
                lastSerialized = serialized;
                try {

                } catch (e) {}
                if (showHint) hint(__tmT("calendar.saved"), 'success');
                if (!embedded && closeAfterSave) close();
                return true;
            } catch (e) {
                try {

                } catch (e2) {}
                if (showHint) hint(__tmT("task.saveFailed2", { message: e.message }), 'error');
                return false;
            } finally {
                try {
                    if (embedded) __tmRestoreChecklistDetailScrollSnapshot(detailScrollSnapshotForSave, state.modal);
                    else __tmRestoreStandaloneTaskDetailScrollSnapshot(detailScrollSnapshotForSave);
                } catch (e) {}
                activeSaveSerialized = '';
                saving = false;
                setTaskDetailPendingSave(false);
            }
        };
        const doSave = async (saveOptions = true, capturedFormState = null) => {
            const requestOptions = createSaveRequestOptions(saveOptions);
            const requestFormState = capturedFormState && typeof capturedFormState === 'object'
                ? capturedFormState
                : captureFormStateSnapshot();
            if (savePromise) {
                setTaskDetailPendingSave(true);
                const currentSerialized = (() => {
                    try {
                        return serializeFormState(requestFormState);
                    } catch (e) {
                        return '';
                    }
                })();
                const needsFollowUpSave = !!currentSerialized && currentSerialized !== activeSaveSerialized;
                try {

                } catch (e) {}
                if (needsFollowUpSave) {
                    queueSaveRequest(requestOptions, requestFormState);
                }
                const result = await savePromise;
                if (needsFollowUpSave && queuedSaveRequested && !savePromise) {
                    const nextOptions = queuedSaveOptions;
                    const nextFormState = queuedSaveFormState;
                    resetQueuedSaveRequest();
                    return await doSave(nextOptions, nextFormState);
                }
                if (!needsFollowUpSave) {
                    if (result && requestOptions.showHint) hint(__tmT("calendar.saved"), 'success');
                    if (result && !embedded && requestOptions.closeAfterSave) {
                        try { await close(); } catch (e) {}
                    }
                }
                return result;
            }
            let initialOptions = requestOptions;
            let initialFormState = requestFormState;
            if (queuedSaveRequested) {
                initialOptions = mergeSaveRequestOptions(queuedSaveOptions, initialOptions);
                initialFormState = requestFormState || queuedSaveFormState;
                resetQueuedSaveRequest();
            }
            setTaskDetailPendingSave(true);
            try {

            } catch (e) {}
            savePromise = (async () => {
                let nextOptions = initialOptions;
                let nextFormState = initialFormState;
                let result = true;
                while (nextOptions) {
                    try {

                    } catch (e) {}
                    result = await runSaveOnce(nextOptions, nextFormState);
                    if (result === false) return false;
                    if (!queuedSaveRequested) break;
                    nextOptions = queuedSaveOptions;
                    nextFormState = queuedSaveFormState;
                    resetQueuedSaveRequest();
                }
                return result;
            })();
            try {
                return await savePromise;
            } finally {
                savePromise = null;
                setTaskDetailPendingSave(false);
            }
        };
        on(root.querySelector('[data-tm-detail="save"]'), 'click', async () => {
            if (autoSaveTimer) {
                try { clearTimeout(autoSaveTimer); } catch (e) {}
                autoSaveTimer = null;
            }
            pendingAutoSaveRequest = null;
            await doSave({ showHint: true, closeAfterSave: true });
        });
        syncSerializedSnapshot();
        const firePendingAutoSave = () => {
            const request = pendingAutoSaveRequest;
            if (!request?.formState) {
                autoSaveTimer = null;
                return;
            }
            if (shouldDeferAutoSaveWhileFocused() && isSessionActive(request.formState.task?.id)) {
                autoSaveTimer = setTimeout(firePendingAutoSave, 1600);
                return;
            }
            autoSaveTimer = null;
            pendingAutoSaveRequest = null;
            doSave(request.options, request.formState).catch(() => null);
        };
        const scheduleAutoSave = (delayMs = 1600) => {
            if (autoSaveTimer) {
                try { clearTimeout(autoSaveTimer); } catch (e) {}
            }
            pendingAutoSaveRequest = {
                options: createSaveRequestOptions({ showHint: false, closeAfterSave: false, preserveFocus: true, skipRerender: true }),
                formState: captureFormStateSnapshot(),
            };
            autoSaveTimer = setTimeout(firePendingAutoSave, Math.max(200, Number(delayMs) || 1600));
        };
        const flushAutoSaveNow = async (saveOptions = {}) => {
            if (autoSaveTimer) {
                try { clearTimeout(autoSaveTimer); } catch (e) {}
                autoSaveTimer = null;
            }
            const pendingOptions = pendingAutoSaveRequest?.options || null;
            pendingAutoSaveRequest = null;
            const mergedOptions = mergeSaveRequestOptions(pendingOptions, createSaveRequestOptions(saveOptions));
            const formState = captureFormStateSnapshot();
            if (mergedOptions.waitForCommit === true) {
                for (const editor of root.querySelectorAll('[data-tm-detail-subtask-content]')) {
                    if (!__tmIsTaskTitleEditor(editor) || editor.readOnly || String(editor.value || '').trim() === String(editor.dataset.savedValue || '').trim()) continue;
                    const childId = editor.getAttribute('data-tm-detail-subtask-content');
                    clearSubtaskSaveTimer(childId);
                    if (await saveSubtaskContent(editor, childId, { showHint: mergedOptions.showHint }) === false) return false;
                }
            }
            const saved = await doSave(mergedOptions, formState);
            if (saved === false || mergedOptions.waitForCommit !== true) return saved;
            try {
                await waitForPendingDetailCommits();
                return true;
            } catch (error) {
                try {

                } catch (e) {}
                return false;
            }
        };
        try { root.__tmTaskDetailFlushSave = flushAutoSaveNow; } catch (e) {}
        try {
            abortController.signal.addEventListener('abort', () => {
                if (autoSaveTimer) {
                    try { clearTimeout(autoSaveTimer); } catch (e) {}
                    autoSaveTimer = null;
                }
                const request = pendingAutoSaveRequest;
                pendingAutoSaveRequest = null;
                if (request?.formState) {
                    Promise.resolve().then(() => doSave(request.options, request.formState)).catch(() => null);
                }
                try {
                    if (root.__tmTaskDetailFlushSave === flushAutoSaveNow) delete root.__tmTaskDetailFlushSave;
                } catch (e) {}
            }, { once: true });
        } catch (e) {}
        const isNoteViewCandidate = (candidate, repeatSeriesId = '') => {
            const item = (candidate && typeof candidate === 'object') ? candidate : null;
            if (!item) return false;
            if (!__tmGetTaskDetailBlockId(item)) return false;
            if (String(item.isVirtual || '').trim() === 'true' || item.isVirtual === true) return false;
            try {
                if (typeof __tmIsCollectedOtherBlockTask === 'function' && __tmIsCollectedOtherBlockTask(item)) return false;
            } catch (e) {}
            if (item.isOtherBlock === true) return false;
            if (__tmIsTaskDetailRecurringInstance(item)) return false;
            if (repeatSeriesId) {
                const itemSeries = String(item.repeatSeriesId || item.repeat_series_id || '').trim();
                if (itemSeries && itemSeries !== repeatSeriesId) return false;
            }
            return true;
        };
        const findRepeatTemplateTaskForNoteView = async (task) => {
            const sourceTask = (task && typeof task === 'object') ? task : null;
            if (!sourceTask) return null;
            const recurringSourceTaskId = __tmGetTaskDetailRecurringSourceTaskId(sourceTask);
            if (recurringSourceTaskId) {
                const sourceCandidate = resolveDetailTaskById(recurringSourceTaskId, { includePending: true, preferPending: true });
                if (isNoteViewCandidate(sourceCandidate)) return sourceCandidate;
                try {
                    const ensured = await __tmEnsureTaskInStateById(recurringSourceTaskId);
                    if (isNoteViewCandidate(ensured)) return ensured;
                } catch (e) {}
                try {
                    const blockTask = await __tmBuildTaskLikeFromBlockId(recurringSourceTaskId);
                    if (isNoteViewCandidate(blockTask)) return blockTask;
                } catch (e) {}
            }
            const repeatSeriesId = String(sourceTask.repeatSeriesId || sourceTask.repeat_series_id || '').trim();
            if (repeatSeriesId) {
                const containers = [
                    globalThis.__tmRuntimeState?.getTasks?.(),
                    state.flatTasks,
                    state.pendingInsertedTasks,
                ];
                for (const container of containers) {
                    const list = Array.isArray(container)
                        ? container
                        : Object.values((container && typeof container === 'object') ? container : {});
                    for (const candidate of list) {
                        if (isNoteViewCandidate(candidate, repeatSeriesId)) return candidate;
                    }
                }
            }
            const templateBlockId = String(
                sourceTask.templateBlockId
                || sourceTask.repeatTemplateBlockId
                || sourceTask.repeat_template_block_id
                || sourceTask.repeatState?.templateBlockId
                || ''
            ).trim();
            if (templateBlockId) {
                try {
                    const templateTask = await __tmBuildTaskLikeFromBlockId(templateBlockId);
                    if (isNoteViewCandidate(templateTask)) return templateTask;
                } catch (e) {}
            }
            try {
                if (typeof __tmResolveTaskForRepeat === 'function') {
                    const resolved = await __tmResolveTaskForRepeat(sourceTask.id);
                    if (isNoteViewCandidate(resolved, repeatSeriesId)) return resolved;
                }
            } catch (e) {}
            return null;
        };
        const resolveTaskForNoteView = async () => {
            const boundTask = getBoundTask();
            let task = (boundTask && typeof boundTask === 'object') ? boundTask : null;
            const requestedId = String(getBoundTaskId() || task?.id || taskId || '').trim();
            if (!task && requestedId) {
                task = await resolveDetailNavigationTask(requestedId);
            }
            if (!task) return null;
            if (__tmIsTaskDetailRecurringInstance(task)) {
                return await findRepeatTemplateTaskForNoteView(task);
            }
            if (isNoteViewCandidate(task)) return task;
            const templateTask = await findRepeatTemplateTaskForNoteView(task);
            if (templateTask) return templateTask;
            if (requestedId) {
                try {
                    const fromBlock = await __tmBuildTaskLikeFromBlockId(requestedId);
                    if (isNoteViewCandidate(fromBlock)) return fromBlock;
                } catch (e) {}
            }
            return null;
        };
        const mountTaskDetailNoteView = async (noteTask, blockId, reason = 'note-view-open') => {
            const taskForNote = (noteTask && typeof noteTask === 'object') ? noteTask : null;
            const bid = String(blockId || __tmGetTaskDetailBlockId(taskForNote) || '').trim();
            if (!taskForNote || !bid || !root.isConnected) return false;
            const ProtyleCtor = globalThis.__tmHost?.getProtyleCtor?.();
            const app = globalThis.__tmHost?.getApp?.();
            if (typeof ProtyleCtor !== 'function' || !app) return false;
            const noteTaskId = String(taskForNote.id || taskId || '').trim();
            try { root.__tmTaskDetailTask = taskForNote; } catch (e) {}
            try { root.dataset.tmDetailTaskId = noteTaskId; } catch (e) {}
            try { root.__tmTaskDetailTaskId = noteTaskId; } catch (e) {}
            try { root.__tmTaskDetailNoteActive = true; } catch (e) {}
            try { root.__tmTaskDetailNoteBlockId = bid; } catch (e) {}
            try { root.__tmTaskDetailNoteRootId = __tmGetTaskDetailRootId(taskForNote); } catch (e) {}
            try { root.setAttribute('data-tm-detail-view', 'note'); } catch (e) {}
            try { root.__tmTaskDetailDestroyNoteView = destroyTaskDetailNoteView; } catch (e) {}
            try { root.__tmTaskDetailFlushNoteView = (flushReason = 'manual') => flushTaskDetailNoteTxRefresh(taskForNote, bid, flushReason); } catch (e) {}
            try { __tmSetTaskDetailNoteViewState(taskDetailNoteScope, taskForNote, bid); } catch (e) {}
            let noteReturnPending = false;
            const returnToDetailView = async (event, reason = 'note-return') => {
                try { event.preventDefault(); } catch (e) {}
                try { event.stopPropagation(); } catch (e) {}
                try { event.stopImmediatePropagation(); } catch (e) {}
                if (noteReturnPending) return;
                noteReturnPending = true;
                try {
                    await rebuildDetailFromNoteView(taskForNote, reason);
                } finally {
                    if (root.isConnected && __tmIsTaskDetailNoteViewActive(root, noteTaskId)) {
                        noteReturnPending = false;
                    }
                }
            };
            const detailViewBtn = root.querySelector('[data-tm-detail="detail-view"]');
            on(detailViewBtn, 'pointerdown', (event) => {
                if (event?.button != null && event.button !== 0) return;
                returnToDetailView(event, 'note-return').catch(() => null);
            }, { capture: true });
            on(detailViewBtn, 'click', (event) => {
                returnToDetailView(event, 'note-return').catch(() => null);
            });
            on(root.querySelector('[data-tm-detail="close"]'), 'click', close);
            const mount = root.querySelector('[data-tm-detail-note-mount]');
            if (!(mount instanceof HTMLElement)) {
                await rebuildDetailFromNoteView(taskForNote, 'note-mount-missing');
                return false;
            }
            taskDetailNoteMount = mount;
            taskDetailNoteBlockId = bid;
            on(mount, 'pointerdown', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'keydown', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'beforeinput', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'input', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'paste', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'cut', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'compositionstart', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'compositionupdate', markTaskDetailNoteEditing, { capture: true });
            on(mount, 'compositionend', markTaskDetailNoteEditing, { capture: true });
            on(document, 'pointerdown', (event) => {
                const target = event?.target;
                if (!(target instanceof Element) || mount.contains(target)) return;
                if (target.closest?.('[data-tm-detail="detail-view"]')) return;
                flushTaskDetailNoteTxRefresh(taskForNote, bid, 'detail-note-view-outside-pointer').catch(() => null);
            }, { capture: true });
            const protyleOptions = {
                blockId: bid,
                action: [],
                mode: 'wysiwyg',
                render: {
                    title: false,
                    breadcrumb: false,
                    gutter: false,
                    scroll: false,
                },
            };
            const rootId = __tmGetTaskDetailRootId(taskForNote);
            if (rootId) protyleOptions.rootId = rootId;
            try {
                taskDetailNoteProtyle = new ProtyleCtor(app, mount, protyleOptions);
                try { installTaskDetailNoteTxBridge(taskForNote, bid); } catch (e) {}
                try { __tmBindFloatingTooltips(root); } catch (e) {}
                try {

                } catch (e) {}
                return true;
            } catch (e) {
                try { await rebuildDetailFromNoteView(taskForNote, 'note-open-failed'); } catch (e2) {}
                return false;
            }
        };
        const refreshTaskAfterNoteView = async (noteTask, reason = 'detail-note-view-return') => {
            const sourceTask = (noteTask && typeof noteTask === 'object') ? noteTask : getBoundTask();
            const blockId = __tmGetTaskDetailBlockId(sourceTask);
            const rootId = __tmGetTaskDetailRootId(sourceTask);
            let refreshedTask = null;
            if (blockId) {
                try { refreshedTask = await __tmBuildTaskLikeFromBlockId(blockId); } catch (e) { refreshedTask = null; }
            }
            if (!refreshedTask) {
                const tid = String(sourceTask?.id || getBoundTaskId() || taskId || '').trim();
                if (tid) {
                    try { refreshedTask = await __tmEnsureTaskInStateById(tid); } catch (e) { refreshedTask = null; }
                }
            }
            if (refreshedTask) {
                try { refreshedTask = patchLoadedTaskBlockForDetail(refreshedTask) || refreshedTask; } catch (e) {}
                try { refreshedTask = preserveTaskDetailChildren(refreshedTask, sourceTask) || refreshedTask; } catch (e) {}
                try { refreshedTask = cacheTaskTreeForDetail(refreshedTask) || refreshedTask; } catch (e) {}
                try { root.__tmTaskDetailTask = refreshedTask; } catch (e) {}
            }
            try { if (rootId) __tmInvalidateTasksQueryCacheByDocId(rootId); } catch (e) {}
            return refreshedTask || sourceTask || null;
        };
        const rebuildDetailFromNoteView = async (noteTask, reason = 'detail-note-view-return') => {
            const sourceTask = (noteTask && typeof noteTask === 'object') ? noteTask : getBoundTask();
            try { await flushTaskDetailNoteTxRefresh(sourceTask, taskDetailNoteBlockId || __tmGetTaskDetailBlockId(sourceTask), reason); } catch (e) {}
            destroyTaskDetailNoteView(reason);
            const nextTask = await refreshTaskAfterNoteView(sourceTask, reason);
            const nextId = String(nextTask?.id || sourceTask?.id || getBoundTaskId() || taskId || '').trim();
            if (!nextTask || !nextId || !root.isConnected) return;
            try { root.__tmTaskDetailTask = nextTask; } catch (e) {}
            try { root.dataset.tmDetailTaskId = nextId; } catch (e) {}
            try { root.__tmTaskDetailTaskId = nextId; } catch (e) {}
            root.innerHTML = __tmBuildTaskDetailInnerHtml(nextTask, opts);
            __tmBindTaskDetailEditor(root, nextId, {
                ...opts,
                source: `${bindSource}:${String(reason || '').trim() || 'note-return'}`,
                task: nextTask,
            });
            try { __tmBindFloatingTooltips(root); } catch (e) {}
        };
        if (isPreRenderedNoteView) {
            const noteTask = initialTask || getBoundTask();
            const noteBlockId = __tmGetTaskDetailBlockId(noteTask);
            Promise.resolve(mountTaskDetailNoteView(noteTask, noteBlockId, `${bindSource}:rendered-note`)).then((ok) => {
                if (ok || !root.isConnected || !root.querySelector?.('[data-tm-detail-note-mount]')) return;
                try { __tmClearTaskDetailNoteViewState(taskDetailNoteScope, String(noteTask?.id || taskId || '').trim(), `${bindSource}:rendered-note-fallback`); } catch (e) {}
                if (!(noteTask && typeof noteTask === 'object')) return;
                const nextId = String(noteTask.id || taskId || '').trim();
                if (!nextId) return;
                root.innerHTML = __tmBuildTaskDetailInnerHtml(noteTask, opts);
                __tmBindTaskDetailEditor(root, nextId, {
                    ...opts,
                    source: `${bindSource}:rendered-note-fallback`,
                    task: noteTask,
                });
            }).catch(() => null);
            return;
        }
        const enterTaskDetailNoteView = async (ev) => {
            try { ev?.preventDefault?.(); } catch (e) {}
            try { ev?.stopPropagation?.(); } catch (e) {}
            const requestedId = String(getBoundTaskId() || getBoundTask()?.id || taskId || '').trim();
            if (typeof __tmIsOptimisticTempTaskId === 'function' && __tmIsOptimisticTempTaskId(requestedId)) {
                try { hint(__tmT("task.theTaskIsBeingWrittenYouCanOpenThe"), 'info'); } catch (e) {}
                return;
            }
            await flushAutoSaveNow({ showHint: false, closeAfterSave: false, preserveFocus: true, skipRerender: true });
            if (!isSessionActive()) return;
            const currentTaskForNoteView = getBoundTask();
            const recurringSourceTaskId = __tmGetTaskDetailRecurringSourceTaskId(currentTaskForNoteView, requestedId);
            if (recurringSourceTaskId) {
                try { hint(__tmT("task.forRecurringRecordsTheDocumentOfTheOriginalTask"), 'info'); } catch (e) {}
                try { await tmJumpToTask(recurringSourceTaskId, ev); } catch (e) {}
                return;
            }
            const noteTask = await resolveTaskForNoteView();
            const blockId = __tmGetTaskDetailBlockId(noteTask);
            if (!isNoteViewCandidate(noteTask) || !blockId) {
                const boundTask = currentTaskForNoteView || getBoundTask();
                const isRecurringInstance = __tmIsTaskDetailRecurringInstance(boundTask, requestedId);
                try { hint((isRecurringInstance || noteTask?.isVirtual) ? __tmT("task.originalBlockOfTheRecurringTaskNotFound") : __tmT("task.theCurrentTaskHasNoSiyuanBlockThatCan"), 'warning'); } catch (e) {}
                return;
            }
            const ProtyleCtor = globalThis.__tmHost?.getProtyleCtor?.();
            const app = globalThis.__tmHost?.getApp?.();
            if (typeof ProtyleCtor !== 'function' || !app) {
                try { hint(__tmT("task.theInNoteViewIsUnavailableJumpedToThe"), 'warning'); } catch (e) {}
                try { await tmJumpToTask(String(noteTask.id || requestedId || blockId).trim(), ev); } catch (e) {}
                return;
            }
            try { __tmCloseTaskDetailMoreMenu(); } catch (e) {}
            try { __tmCloseStandaloneTaskTimeHub?.('note-view-enter', { immediate: true }); } catch (e) {}
            try { await flushTaskDetailNoteTxRefresh(root.__tmTaskDetailTask || getBoundTask(), taskDetailNoteBlockId, 'enter'); } catch (e) {}
            try { destroyTaskDetailNoteView('enter'); } catch (e) {}
            root.innerHTML = __tmBuildTaskDetailNoteViewInnerHtml(noteTask, opts);
            if (!await mountTaskDetailNoteView(noteTask, blockId, 'note-view-enter')) {
                try { hint(__tmT("task.failedToOpenTheInNoteViewJumpedTo"), 'warning'); } catch (e2) {}
                try { await tmJumpToTask(String(noteTask.id || requestedId || blockId).trim(), ev); } catch (e2) {}
            }
        };
        on(root.querySelector('[data-tm-detail="note-view"]'), 'click', enterTaskDetailNoteView);
        const commitDetailFieldPatch = (patch = {}, options = {}) => {
            const nextPatch = (patch && typeof patch === 'object' && !Array.isArray(patch)) ? patch : {};
            const opts = (options && typeof options === 'object') ? options : {};
            const commitKeys = Object.keys(nextPatch).map((key) => `field:${key}`);
            const callerOnPending = typeof opts.onPending === 'function' ? opts.onPending : null;
            const sessionTaskId = String(opts.taskId || taskId || '').trim();
            if (!sessionTaskId || !isSessionActive(sessionTaskId)) return Promise.resolve(false);
            const rawId = String(opts.taskId || getBoundTaskId() || taskId || '').trim();
            const tid = __tmResolveTaskDetailEffectiveId(rawId) || rawId;
            if (!tid || !Object.keys(nextPatch).length || !isSessionActive(tid)) return Promise.resolve(false);
            try {

            } catch (e) {}
            let patchTask = null;
            try {
                patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
            } catch (error) {
                if (typeof opts.onFailure === 'function') {
                    try { opts.onFailure(error); } catch (e) {}
                }
                if (opts.showErrorHint !== false) {
                    try { globalThis.__tmReportTaskMutationFailure?.(error, { action: __tmT("task.update") }); } catch (e) {}
                }
                return Promise.reject(error);
            }
            if (typeof patchTask !== 'function') {
                const error = new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
                if (typeof opts.onFailure === 'function') {
                    try { opts.onFailure(error); } catch (e) {}
                }
                if (opts.showErrorHint !== false) {
                    try { globalThis.__tmReportTaskMutationFailure?.(error, { action: __tmT("task.update") }); } catch (e) {}
                }
                return Promise.reject(error);
            }
            const request = patchTask(tid, nextPatch, {
                ...opts,
                source: String(opts.source || 'detail-field').trim() || 'detail-field',
                label: String(opts.label || __tmT("task.taskFields")).trim() || __tmT("task.taskFields"),
                background: true,
                wait: false,
                defer: false,
                skipInteractionGate: true,
                reason: String(opts.reason || opts.source || 'detail-field').trim() || 'detail-field',
                skipDetailPatch: opts.skipDetailPatch !== false,
                allowMountedInactive: true,
                showErrorHint: false,
                onPending: (pendingPromise, op) => {
                    trackDetailCommit(pendingPromise, commitKeys, String(op?.id || '').trim());
                    if (callerOnPending) {
                        try { callerOnPending(pendingPromise, op); } catch (e) {}
                    }
                },
            });
            try {
                const latestTask = resolveDetailTaskById(tid, { includePending: true, preferPending: true });
                if (latestTask) root.__tmTaskDetailTask = latestTask;
            } catch (e) {}
            Promise.resolve(request).then((result) => {
                if (result !== false) return;
                if (typeof opts.onFailure === 'function') {
                    try { opts.onFailure(new Error(__tmT("quickbar.taskFieldsWereNotWritten"))); } catch (e) {}
                }
            }).catch((error) => {
                try {

                } catch (e) {}
                if (typeof opts.onFailure === 'function') {
                    try { opts.onFailure(error); } catch (e) {}
                }
                if (opts.showErrorHint !== false) {
                    try { hint(__tmT("task.updateFailed3", { value1: error?.message || String(error) }), 'error'); } catch (e) {}
                }
            });
            return request;
        };
        const setSubtaskContentEditingHold = (textarea = null, holdMs = null) => {
            const ttl = Math.max(120, Number(holdMs ?? (__tmIsMobileDevice() ? 2400 : 900)) || 0);
            const until = Date.now() + ttl;
            try {
                const prevUntil = Math.max(0, Number(root.__tmTaskDetailSubtaskContentEditingUntil) || 0);
                root.__tmTaskDetailSubtaskContentEditingUntil = Math.max(prevUntil, until);
            } catch (e) {}
            if (__tmIsTaskTitleEditor(textarea)) {
                try { textarea.dataset.editing = 'true'; } catch (e) {}
            }
            bumpDetailRefreshHold(ttl);
        };
        const clearSubtaskContentEditingHold = (textarea = null) => {
            if (__tmIsTaskTitleEditor(textarea)) {
                try { delete textarea.dataset.editing; } catch (e) {}
            }
            try {
                root.__tmTaskDetailSubtaskContentEditingUntil = Math.max(
                    Math.max(0, Number(root.__tmTaskDetailSubtaskContentEditingUntil) || 0),
                    Date.now() + 240
                );
            } catch (e) {}
            bumpDetailRefreshHold(240);
        };
        const setSubtaskContentBusy = (active, holdMs = null) => {
            subtaskContentSaveDepth = active
                ? subtaskContentSaveDepth + 1
                : Math.max(0, subtaskContentSaveDepth - 1);
            try { root.__tmTaskDetailSubtaskContentSaving = subtaskContentSaveDepth > 0; } catch (e) {}
            bumpDetailRefreshHold(active ? (holdMs ?? 1800) : (holdMs ?? 420));
        };
        const supportsNativeTextareaAutoHeight = (() => {
            try { return CSS?.supports?.('field-sizing', 'content') === true; } catch (e) { return false; }
        })();
        const pendingAutoHeightTextareas = new Map();
        let pendingAutoHeightFrame = 0;
        const flushPendingAutoHeights = () => {
            pendingAutoHeightFrame = 0;
            const entries = Array.from(pendingAutoHeightTextareas.entries()).filter(([textarea]) => textarea instanceof HTMLTextAreaElement && textarea.isConnected);
            pendingAutoHeightTextareas.clear();
            entries.forEach(([textarea]) => {
                try { textarea.style.height = 'auto'; } catch (e) {}
            });
            const heights = entries.map(([textarea, minHeight]) => {
                try { return Math.max(minHeight, Math.ceil(Number(textarea.scrollHeight) || 0)); } catch (e) { return minHeight; }
            });
            entries.forEach(([textarea], index) => {
                try { textarea.style.height = `${heights[index]}px`; } catch (e) {}
            });
        };
        const syncAutoHeight = (textarea, minHeight = 34) => {
            if (!(textarea instanceof HTMLTextAreaElement)) return;
            const nextMinHeight = Math.max(0, Number(minHeight) || 0);
            if (supportsNativeTextareaAutoHeight) {
                try {
                    textarea.style.minHeight = `${nextMinHeight}px`;
                    textarea.style.height = '';
                    textarea.style.fieldSizing = 'content';
                } catch (e) {}
                return;
            }
            pendingAutoHeightTextareas.set(textarea, nextMinHeight);
            if (pendingAutoHeightFrame) return;
            try { pendingAutoHeightFrame = requestAnimationFrame(flushPendingAutoHeights); } catch (e) { flushPendingAutoHeights(); }
        };
        const setInlinePopoverBusyState = (busy, popover = activeInlinePopover) => {
            inlinePopoverCommitting = !!busy;
            if (!(popover instanceof HTMLElement)) return;
            popover.classList.toggle('is-busy', !!busy);
            try { popover.setAttribute('aria-busy', busy ? 'true' : 'false'); } catch (e) {}
            const input = popover.querySelector('[data-tm-detail-inline-popover-input]');
            const clearBtn = popover.querySelector('[data-tm-detail-inline-popover-clear]');
            const applyBtn = popover.querySelector('[data-tm-detail-inline-popover-apply]');
            if (input instanceof HTMLInputElement) input.disabled = !!busy;
            if (clearBtn instanceof HTMLButtonElement) clearBtn.disabled = !!busy;
            if (applyBtn instanceof HTMLButtonElement) {
                applyBtn.disabled = !!busy;
                applyBtn.textContent = busy ? __tmT("task.saving") : __tmT("common.ok");
            }
        };
        const closeInlinePopover = (force = false, reason = '') => {
            if (inlinePopoverCommitting && !force) return false;
            const popover = activeInlinePopover;
            const trigger = activeInlinePopoverTrigger;
            popover?.__tmDateModeUnsubscribe?.();
            popover?.__tmInlinePopoverDispose?.();
            try {

            } catch (e) {}
            setInlinePopoverBusyState(false, popover);
            activeInlinePopover = null;
            activeInlinePopoverTrigger = null;
            activeInlinePopoverTriggerRect = null;
            const panDrag = whiteboardOutlinePanDrag;
            if (panDrag?.popover === popover) {
                if (panDrag.panRaf) {
                    try { cancelAnimationFrame(panDrag.panRaf); } catch (e) {}
                }
                try { panDrag.scroll?.classList?.remove?.('is-panning'); } catch (e) {}
                whiteboardOutlinePanDrag = null;
            }
            setTaskDetailActivePopover(null, 420);
            try { trigger?.classList?.remove?.('is-open'); } catch (e) {}
            try { trigger?.setAttribute?.('aria-expanded', 'false'); } catch (e) {}
            if (popover instanceof HTMLElement) {
                try { __tmAnimatePopupOutAndRemove(popover, { duration: 110 }); } catch (e) {
                    try { popover.remove(); } catch (e2) {}
                }
            }
            return true;
        };
        try { root.__tmTaskDetailCloseInlinePopover = closeInlinePopover; } catch (e) {}
        try { abortController.signal.addEventListener('abort', () => closeInlinePopover(true, 'abort-signal'), { once: true }); } catch (e) {}
        const positionInlinePopover = () => {
            if (!(activeInlinePopover instanceof HTMLElement) || !(activeInlinePopoverTrigger instanceof HTMLElement)) return;
            activeInlinePopoverTriggerRect = __tmGetStableTaskTimeHubAnchorRect(activeInlinePopoverTrigger, activeInlinePopoverTriggerRect);
            const triggerRect = activeInlinePopoverTriggerRect;
            if (!triggerRect) return;
            if (activeInlinePopover.classList.contains('tm-task-time-hub-popover')) {
                __tmPositionTaskTimeHubPopover(activeInlinePopover, triggerRect);
                return;
            }
            const visualViewportObj = (window.visualViewport && typeof window.visualViewport === 'object') ? window.visualViewport : null;
            const viewportLeft = Number.isFinite(Number(visualViewportObj?.offsetLeft)) ? Number(visualViewportObj.offsetLeft) : 0;
            const viewportTop = Number.isFinite(Number(visualViewportObj?.offsetTop)) ? Number(visualViewportObj.offsetTop) : 0;
            const viewportW = Math.max(1, Number(visualViewportObj?.width) || window.innerWidth || 0);
            const viewportH = Math.max(1, Number(visualViewportObj?.height) || window.innerHeight || 0);
            const viewportRight = viewportLeft + viewportW;
            const viewportBottom = viewportTop + viewportH;
            const isWhiteboardOutlinePopover = activeInlinePopover.classList.contains('tm-task-detail-inline-popover--whiteboard-outline');
            const margin = isWhiteboardOutlinePopover ? 6 : 8;
            if (isWhiteboardOutlinePopover) {
                const maxWidth = Math.max(180, Math.floor(viewportW - margin * 2));
                activeInlinePopover.style.maxWidth = `${maxWidth}px`;
            }
            const popRect = activeInlinePopover.getBoundingClientRect();
            let left = isWhiteboardOutlinePopover
                ? Math.round(triggerRect.left + (triggerRect.width / 2) - (popRect.width / 2))
                : Math.round(triggerRect.left);
            let top = Math.round(triggerRect.bottom + 8);
            if (left < viewportLeft + margin) left = viewportLeft + margin;
            if (left + popRect.width > viewportRight - margin) left = Math.max(viewportLeft + margin, Math.round(viewportRight - popRect.width - margin));
            if (top + popRect.height > viewportBottom - margin) {
                top = Math.max(viewportTop + margin, Math.round(triggerRect.top - popRect.height - 8));
            }
            activeInlinePopover.style.left = `${left}px`;
            activeInlinePopover.style.top = `${top}px`;
        };
        const openInlinePopover = (trigger, config = {}) => {
            if (!(trigger instanceof HTMLElement)) return;
            if (inlinePopoverCommitting) return;
            if (activeInlinePopover && activeInlinePopoverTrigger === trigger) {
                closeInlinePopover(false, 'toggle-same-trigger');
                return;
            }
            closeInlinePopover(false, 'replace-before-open');
            const mode = String(config.mode || 'text').trim() || 'text';
            const title = String(config.title || '').trim();
            const value = String(config.value || '').trim();
            const placeholder = String(config.placeholder || '').trim();
            const isFocusSummary = mode === 'focus-summary';
            const durationPresets = (mode === 'duration' || isFocusSummary) ? __tmGetDurationPresetOptions() : [];
            const tomatoEstimateValue = __tmNormalizeTomatoCountValue(config.tomatoEstimateValue || '');
            const durationSource = String(config.durationSource || '').trim() === 'schedule' ? 'schedule' : 'manual';
            const actualTomatoValue = __tmNormalizeActualTomatoCountValue(config.actualTomatoValue || '');
            const spentValue = String(config.spentValue || '').trim();
            let focusSummaryMode = isFocusSummary
                ? (value ? 'duration' : (tomatoEstimateValue ? 'tomato' : 'duration'))
                : '';
            const shouldSkipFocusSummaryAutoFocus = () => (
                isFocusSummary
                && typeof __tmIsMobileDevice === 'function'
                && __tmIsMobileDevice()
            );
            const popover = document.createElement('div');
            popover.className = `tm-task-detail-inline-popover${mode === 'duration' && durationPresets.length ? ' tm-task-detail-inline-popover--duration' : ''}${isFocusSummary ? ' tm-task-detail-inline-popover--focus-summary' : ''}`;
            popover.innerHTML = `
                ${title ? `<div class="tm-task-detail-inline-popover__title">${esc(title)}</div>` : ''}
                ${mode === 'duration' && durationPresets.length ? `
                    <div class="tm-task-detail-inline-popover__section">
                        <div class="tm-duration-preset-list tm-duration-preset-list--compact">
                            ${__tmBuildDurationPresetOptionsHtml(value, durationPresets)}
                        </div>
                        <div class="tm-duration-preset-helper">${__tmT("quickbar.pickAPresetOrTypeAValue")}</div>
                    </div>
                ` : ''}
                ${isFocusSummary ? `
                    <div class="tm-focus-summary-editor__tabs" role="tablist" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.durationPomodoro")}">
                        <button type="button" class="${focusSummaryMode === 'duration' ? 'is-active' : ''}" data-tm-focus-summary-tab="duration" role="tab" aria-selected="${focusSummaryMode === 'duration' ? 'true' : 'false'}">${__tmT("quickbar.estimatedDuration")}</button>
                        <button type="button" class="${focusSummaryMode === 'tomato' ? 'is-active' : ''}" data-tm-focus-summary-tab="tomato" role="tab" aria-selected="${focusSummaryMode === 'tomato' ? 'true' : 'false'}">${__tmT("quickbar.estimatedPomodoros")}</button>
                    </div>
                    <div class="tm-focus-summary-editor__panel" data-tm-focus-summary-panel="duration" ${focusSummaryMode === 'duration' ? '' : 'hidden'}>
                        ${durationPresets.length ? `
                            <div class="tm-task-detail-inline-popover__section">
                                <div class="tm-duration-preset-list tm-duration-preset-list--compact">
                                    ${__tmBuildDurationPresetOptionsHtml(value, durationPresets)}
                                </div>
                            </div>
                        ` : ''}
                        <div class="tm-focus-summary-editor__field"><small class="tm-focus-estimate-source">${__tmT(durationSource === 'schedule' ? 'task.estimateSourceSchedule' : 'task.estimateSourceManual')}</small><div data-tm-duration-picker-slot></div></div>
                    </div>
                    <div class="tm-focus-summary-editor__panel" data-tm-focus-summary-panel="tomato" ${focusSummaryMode === 'tomato' ? '' : 'hidden'}>
                        <label class="tm-focus-summary-editor__field"><small class="tm-focus-estimate-source">${__tmT('task.estimateSourceManual')}</small><input class="bc-input tm-task-detail-inline-popover__input" data-tm-focus-estimate aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.estimatedPomodoros")}" type="number" min="0" step="1" inputmode="numeric" value="${esc(tomatoEstimateValue)}" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.emptyOrWholeNumber")}"></label>
                    </div>
                    <div class="tm-focus-summary-editor__readonly">
                        <span>${__tmT("task.actualPomodoros2")}<b class="tm-focus-summary-actual">${esc(actualTomatoValue || '0')}</b></span>
                        <span>${__tmT("task.actualTimeSpent")}<b>${esc(spentValue || '0m')}</b></span>
                    </div>
                ` : `<input class="tm-input tm-task-detail-inline-popover__input${mode === 'duration' ? ' tm-duration-editor-input' : ''}" data-tm-detail-inline-popover-input type="${mode === 'date' ? 'date' : 'text'}" value="${esc(value)}" ${placeholder ? `placeholder="${esc(placeholder)}"` : ''}>`}
                <div class="tm-task-detail-inline-popover__actions">
                    <button type="button" class="tm-btn tm-btn-secondary" data-tm-detail-inline-popover-clear>${__tmT("common.clear")}</button>
                    <button type="button" class="tm-btn tm-btn-primary" data-tm-detail-inline-popover-apply>${__tmT("common.ok")}</button>
                </div>
            `;
            document.body.appendChild(popover);
            activeInlinePopover = popover;
            activeInlinePopoverTrigger = trigger;
            setTaskDetailActivePopover(popover);
            try {

            } catch (e) {}
            try { trigger.classList.add('is-open'); } catch (e) {}
            positionInlinePopover();
            try { __tmAnimatePopupIn(popover, { origin: 'top-left', duration: 150 }); } catch (e) {}

            if (isFocusSummary) {
                const durationSlot = popover.querySelector('[data-tm-duration-picker-slot]');
                if (durationSlot) {
                    if (typeof globalThis.__tmCreateDurationPicker === 'function') {
                        const picker = globalThis.__tmCreateDurationPicker({
                            value,
                            storageAttributes: {
                                'data-tm-detail-inline-popover-input': '',
                                'data-tm-focus-duration': '',
                                class: 'tm-duration-editor-input',
                            },
                        });
                        durationSlot.appendChild(picker.root);
                    } else {
                        durationSlot.innerHTML = `<input class="bc-input tm-task-detail-inline-popover__input tm-duration-editor-input" data-tm-detail-inline-popover-input data-tm-focus-duration type="text" value="${esc(value)}" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.eGOrM")}">`;
                    }
                    try { positionInlinePopover(); } catch (e) {}
                }
            }
            const input = popover.querySelector('[data-tm-detail-inline-popover-input]');
            const estimateInput = popover.querySelector('[data-tm-focus-estimate]');
            const clearBtn = popover.querySelector('[data-tm-detail-inline-popover-clear]');
            const applyBtn = popover.querySelector('[data-tm-detail-inline-popover-apply]');
            const durationPanel = popover.querySelector('[data-tm-focus-summary-panel="duration"]');
            const tomatoPanel = popover.querySelector('[data-tm-focus-summary-panel="tomato"]');
            const durationSourceHint = durationPanel?.querySelector('.tm-focus-estimate-source');
            let durationPresetBinding = null;
            const setFocusSummaryMode = (nextMode, options = {}) => {
                if (!isFocusSummary) return;
                focusSummaryMode = nextMode === 'tomato' ? 'tomato' : 'duration';
                popover.querySelectorAll('[data-tm-focus-summary-tab]').forEach((btn) => {
                    if (!(btn instanceof HTMLButtonElement)) return;
                    const selected = String(btn.dataset.tmFocusSummaryTab || '').trim() === focusSummaryMode;
                    btn.classList.toggle('is-active', selected);
                    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
                });
                if (durationPanel instanceof HTMLElement) durationPanel.hidden = focusSummaryMode !== 'duration';
                if (tomatoPanel instanceof HTMLElement) tomatoPanel.hidden = focusSummaryMode !== 'tomato';
                positionInlinePopover();
                if (options?.focus === true && !shouldSkipFocusSummaryAutoFocus()) {
                    try {
                        requestAnimationFrame(() => {
                            const target = focusSummaryMode === 'tomato' ? estimateInput : input;
                            if (target instanceof HTMLInputElement) {
                            const picker = target.__tmDurationPicker;
                            if (picker && typeof picker.focus === 'function') {
                                picker.focus();
                            } else {
                                target.focus();
                                target.select?.();
                            }
                            }
                        });
                    } catch (e) {}
                }
            };
            if (isFocusSummary) {
                if (input instanceof HTMLInputElement) {
                    on(input, 'input', () => {
                        if (durationSourceHint) {
                            const currentSource = String(input.value || '').trim() === value ? durationSource : 'manual';
                            durationSourceHint.textContent = __tmT(currentSource === 'schedule' ? 'task.estimateSourceSchedule' : 'task.estimateSourceManual');
                        }
                    });
                }
                if (estimateInput instanceof HTMLInputElement) {
                    on(estimateInput, 'input', () => {
                        const hint = tomatoPanel?.querySelector('.tm-focus-estimate-source');
                        if (hint) hint.textContent = __tmT('task.estimateSourceManual');
                    });
                }
                popover.querySelectorAll('[data-tm-focus-summary-tab]').forEach((btn) => {
                    if (!(btn instanceof HTMLButtonElement)) return;
                    on(btn, 'click', (ev) => {
                        try { ev.preventDefault(); } catch (e) {}
                        try { ev.stopPropagation(); } catch (e) {}
                        setFocusSummaryMode(String(btn.dataset.tmFocusSummaryTab || '').trim(), { focus: true });
                    });
                });
            }
            if (mode === 'date' && input instanceof HTMLInputElement) {
                try {
                    input.focus();
                    if (typeof input.showPicker === 'function') input.showPicker();
                } catch (e) {}
            }
            const commit = async (rawValue = null) => {
                if (inlinePopoverCommitting) return;
                const inputValue = rawValue == null && input instanceof HTMLInputElement
                    ? input.value
                    : String(rawValue ?? '');
                const nextValue = isFocusSummary
                    ? (() => {
                        const durationDraft = input instanceof HTMLInputElement
                            ? String(input.value || '').trim()
                            : String(inputValue || '').trim();
                        const tomatoDraft = estimateInput instanceof HTMLInputElement
                            ? __tmNormalizeTomatoCountValue(estimateInput.value)
                            : '';
                        if (focusSummaryMode === 'duration') {
                            return durationDraft
                                ? { duration: durationDraft, tomatoEstimateCount: '' }
                                : { duration: '', tomatoEstimateCount: tomatoDraft };
                        }
                        return tomatoDraft
                            ? { duration: '', tomatoEstimateCount: tomatoDraft }
                            : { duration: durationDraft, tomatoEstimateCount: '' };
                    })()
                    : (typeof config.normalize === 'function'
                        ? config.normalize(inputValue)
                        : String(inputValue || '').trim());
                try {
                    try {

                    } catch (e) {}
                    setInlinePopoverBusyState(true, popover);
                    const commitResultPromise = typeof config.onCommit === 'function'
                        ? Promise.resolve(config.onCommit(nextValue))
                        : Promise.resolve(true);
                    closeInlinePopover(true, 'commit-start');
                    try { trigger.focus(); } catch (e) {}
                    const commitResult = await commitResultPromise;
                    if (commitResult === false) return;
                } catch (e) {
                    hint(__tmT("task.updateFailed", { message: e.message }), 'error');
                } finally {
                    setInlinePopoverBusyState(false, popover);
                }
            };
            if ((mode === 'duration' || isFocusSummary) && input instanceof HTMLInputElement && durationPresets.length) {
                durationPresetBinding = __tmBindDurationPresetSelection(popover, input, {
                    onSelect: async (nextValue) => {
                        if (isFocusSummary && estimateInput instanceof HTMLInputElement) estimateInput.value = '';
                        if (config.commitPresetOnSelect === true) {
                            await commit(nextValue);
                        }
                    },
                    focusInputOnSelect: config.commitPresetOnSelect !== true && !shouldSkipFocusSummaryAutoFocus(),
                    selectInput: config.commitPresetOnSelect !== true && !shouldSkipFocusSummaryAutoFocus(),
                });
            }
            if (input instanceof HTMLInputElement) {
                if (isFocusSummary) {
                    on(input, 'input', () => {
                        if (String(input.value || '').trim() && estimateInput instanceof HTMLInputElement) estimateInput.value = '';
                    });
                }
                on(input, 'keydown', async (ev) => {
                    if (ev.key === 'Escape') {
                        if (inlinePopoverCommitting) return;
                        try { ev.preventDefault(); } catch (e) {}
                        closeInlinePopover(false, 'input-escape');
                        try { trigger.focus(); } catch (e) {}
                        return;
                    }
                    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
                        try { ev.preventDefault(); } catch (e) {}
                        await commit();
                    }
                });
                if (mode === 'date') {
                    on(input, 'change', async () => {
                        await commit();
                    });
                }
                if (!shouldSkipFocusSummaryAutoFocus()) {
                    try {
                        requestAnimationFrame(() => {
                            const focusTarget = isFocusSummary && focusSummaryMode === 'tomato' && estimateInput instanceof HTMLInputElement
                                ? estimateInput
                                : input;
                            const picker = focusTarget.__tmDurationPicker;
                            if (picker && typeof picker.focus === 'function') {
                                picker.focus();
                            } else {
                                try { focusTarget.focus(); } catch (e) {}
                                if (mode === 'date') {
                                    try {
                                        if (typeof input.showPicker === 'function') input.showPicker();
                                        else input.click();
                                    } catch (e) {
                                        try { input.click(); } catch (e2) {}
                                    }
                                } else {
                                    try { focusTarget.select(); } catch (e) {}
                                }
                            }
                        });
                    } catch (e) {}
                }
            }
            if (estimateInput instanceof HTMLInputElement) {
                on(estimateInput, 'input', () => {
                    if (!isFocusSummary || !__tmNormalizeTomatoCountValue(estimateInput.value)) return;
                    if (input instanceof HTMLInputElement) {
                        input.value = '';
                        try { input.__tmDurationPicker?.sync?.(); } catch (e) {}
                        try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
                        try { durationPresetBinding?.sync?.(); } catch (e) {}
                    }
                });
                on(estimateInput, 'keydown', async (ev) => {
                    if (ev.key === 'Escape') {
                        if (inlinePopoverCommitting) return;
                        try { ev.preventDefault(); } catch (e) {}
                        closeInlinePopover(false, 'estimate-escape');
                        try { trigger.focus(); } catch (e) {}
                        return;
                    }
                    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
                        try { ev.preventDefault(); } catch (e) {}
                        await commit();
                    }
                });
            }
            on(clearBtn, 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (isFocusSummary && estimateInput instanceof HTMLInputElement) estimateInput.value = '';
                if (isFocusSummary && input instanceof HTMLInputElement) input.value = '';
                try { durationPresetBinding?.sync?.(); } catch (e) {}
                await commit('');
            });
            on(applyBtn, 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                await commit();
            });
        };
        const getWhiteboardOutlineAvailableWidth = (popover = activeInlinePopover) => {
            const targetPopover = popover instanceof HTMLElement ? popover : null;
            if (!(targetPopover instanceof HTMLElement)) return 0;
            const scroll = targetPopover.querySelector('[data-tm-detail-whiteboard-outline-scroll]');
            const source = scroll instanceof HTMLElement ? scroll : targetPopover;
            const rect = source.getBoundingClientRect();
            const width = Math.round(Number(source.clientWidth || rect.width || 0));
            return Math.max(220, width);
        };
        const buildWhiteboardOutlineModelForPopover = (tid, popover = activeInlinePopover) => {
            const id = String(tid || '').trim();
            if (!id || typeof __tmBuildWhiteboardTaskOutlineModel !== 'function') return null;
            const scope = popover instanceof HTMLElement
                ? String(popover.getAttribute('data-tm-whiteboard-outline-scope') || '').trim()
                : '';
            return __tmBuildWhiteboardTaskOutlineModel(id, {
                availableWidth: getWhiteboardOutlineAvailableWidth(popover),
                scope,
            });
        };
        const buildWhiteboardOutlineScopeOptions = (tid, activeScope = '') => {
            const id = String(tid || '').trim();
            if (!id || typeof __tmBuildWhiteboardTaskOutlineModel !== 'function') return [];
            const out = [];
            const add = (scope, label) => {
                const model = __tmBuildWhiteboardTaskOutlineModel(id, { scope, maxNodes: 4 });
                if (model) out.push({ value: scope, label });
            };
            add('global', __tmT("task.documentGroupGlobalWhiteboard"));
            add('board', __tmT("task.documentOverview"));
            __tmGetDocTabCustomGroupsForDocGroup().forEach((group) => {
                add(__tmBuildDocTabCustomGroupActiveId(group.id), __tmT("task.tabGroupGlobalWhiteboard2", { name: group.name }));
            });
            const current = String(activeScope || '').trim();
            if (current && !out.some((item) => item.value === current)) {
                out.unshift({ value: current, label: __tmIsDocTabCustomGroupActiveId(current)
                    ? __tmT("task.tabGroupGlobalWhiteboard") : (current === 'global' ? __tmT("task.documentGroupGlobalWhiteboard") : __tmT("task.documentOverview")) });
            }
            return out;
        };
        const renderWhiteboardOutlineHtmlForPopover = (model, tid) => {
            const activeScope = String(model?.scope || model?.location?.scope || '').trim() || 'board';
            return __tmBuildTaskDetailWhiteboardOutlineHtml(model, buildDetailTip, {
                popover: true,
                scopeOptions: buildWhiteboardOutlineScopeOptions(tid, activeScope),
            });
        };
        const centerWhiteboardOutlineCurrentNode = (popover = activeInlinePopover) => {
            const targetPopover = popover instanceof HTMLElement ? popover : null;
            if (!(targetPopover instanceof HTMLElement)) return false;
            const scroll = targetPopover.querySelector('[data-tm-detail-whiteboard-outline-scroll]');
            const current = targetPopover.querySelector('.tm-task-detail-whiteboard-outline-node.is-current');
            if (!(scroll instanceof HTMLElement) || !(current instanceof HTMLElement)) return false;
            const maxLeft = Math.max(0, Number(scroll.scrollWidth || 0) - Number(scroll.clientWidth || 0));
            const maxTop = Math.max(0, Number(scroll.scrollHeight || 0) - Number(scroll.clientHeight || 0));
            const left = Math.max(0, Math.min(maxLeft, Number(current.offsetLeft || 0) + Number(current.offsetWidth || 0) / 2 - Number(scroll.clientWidth || 0) / 2));
            const top = Math.max(0, Math.min(maxTop, Number(current.offsetTop || 0) + Number(current.offsetHeight || 0) / 2 - Number(scroll.clientHeight || 0) * 0.68));
            try {
                scroll.scrollTo({ left, top, behavior: 'auto' });
            } catch (e) {
                scroll.scrollLeft = left;
                scroll.scrollTop = top;
            }
            return true;
        };
        const syncWhiteboardOutlinePopoverFloatingTooltips = (popover = activeInlinePopover) => {
            const targetPopover = popover instanceof HTMLElement ? popover : null;
            if (!(targetPopover instanceof HTMLElement)) return false;
            try { __tmBindFloatingTooltips(targetPopover); return true; } catch (e) { return false; }
        };
        const syncWhiteboardOutlinePanState = (popover = activeInlinePopover) => {
            const targetPopover = popover instanceof HTMLElement ? popover : null;
            if (!(targetPopover instanceof HTMLElement)) return false;
            const scroll = targetPopover.querySelector('[data-tm-detail-whiteboard-outline-scroll]');
            if (!(scroll instanceof HTMLElement)) return false;
            const canPan = Number(scroll.scrollWidth || 0) > Number(scroll.clientWidth || 0) + 1
                || Number(scroll.scrollHeight || 0) > Number(scroll.clientHeight || 0) + 1;
            scroll.classList.toggle('can-pan', canPan);
            return canPan;
        };
        const bindWhiteboardOutlinePanDrag = (popover = activeInlinePopover) => {
            const targetPopover = popover instanceof HTMLElement ? popover : null;
            if (!(targetPopover instanceof HTMLElement)) return false;
            const scroll = targetPopover.querySelector('[data-tm-detail-whiteboard-outline-scroll]');
            if (!(scroll instanceof HTMLElement) || scroll.__tmWhiteboardOutlinePanBound) return false;
            const beginDrag = (ev) => {
                if (!(targetPopover instanceof HTMLElement) || activeInlinePopover !== targetPopover) return;
                if (ev?.button != null && ev.button !== 0) return;
                const target = ev.target instanceof Element ? ev.target : null;
                if (target?.closest?.('button,input,select,textarea,a,[data-tm-detail-whiteboard-outline-check],.tm-task-checkbox,.tm-task-checkbox-wrap')) return;
                const startNode = target?.closest?.('[data-tm-detail-whiteboard-outline-node]');
                const canScrollX = Number(scroll.scrollWidth || 0) > Number(scroll.clientWidth || 0) + 1;
                const canScrollY = Number(scroll.scrollHeight || 0) > Number(scroll.clientHeight || 0) + 1;
                if (!canScrollX && !canScrollY) return;
                whiteboardOutlinePanDrag = {
                    popover: targetPopover,
                    scroll,
                    pointerId: ev.pointerId,
                    startX: Number(ev.clientX) || 0,
                    startY: Number(ev.clientY) || 0,
                    scrollLeft: Number(scroll.scrollLeft || 0),
                    scrollTop: Number(scroll.scrollTop || 0),
                    latestX: Number(ev.clientX) || 0,
                    latestY: Number(ev.clientY) || 0,
                    panRaf: 0,
                    startNode: startNode instanceof HTMLElement ? startNode : null,
                    moved: false,
                };
                if (!(startNode instanceof HTMLElement)) {
                    try { scroll.setPointerCapture?.(ev.pointerId); } catch (e) {}
                }
                try {
                    if (typeof __tmHideFloatingTooltip === 'function') __tmHideFloatingTooltip();
                } catch (e) {}
            };
            on(scroll, 'pointerdown', beginDrag);
            try { scroll.__tmWhiteboardOutlinePanBound = true; } catch (e) {}
            return true;
        };
        refreshWhiteboardOutlinePopover = (popover = activeInlinePopover, options = {}) => {
            const targetPopover = popover instanceof HTMLElement ? popover : null;
            if (!(targetPopover instanceof HTMLElement) || !targetPopover.classList.contains('tm-task-detail-inline-popover--whiteboard-outline')) return false;
            const tid = String(getBoundTaskId() || getBoundTask()?.id || taskId || '').trim();
            const prevScroll = targetPopover.querySelector('[data-tm-detail-whiteboard-outline-scroll]');
            const prevScrollLeft = prevScroll instanceof HTMLElement ? Number(prevScroll.scrollLeft || 0) : 0;
            const prevScrollTop = prevScroll instanceof HTMLElement ? Number(prevScroll.scrollTop || 0) : 0;
            const model = buildWhiteboardOutlineModelForPopover(tid, targetPopover);
            if (!model) {
                if (options?.closeIfMissing !== false) closeInlinePopover(false, 'whiteboard-outline-missing');
                return false;
            }
            targetPopover.setAttribute('data-tm-whiteboard-outline-popover-for', tid);
            const modelScope = String(model?.scope || model?.location?.scope || '').trim() || 'board';
            targetPopover.setAttribute('data-tm-whiteboard-outline-scope', modelScope);
            targetPopover.innerHTML = renderWhiteboardOutlineHtmlForPopover(model, tid);
            positionInlinePopover();
            syncWhiteboardOutlinePopoverFloatingTooltips(targetPopover);
            syncWhiteboardOutlinePanState(targetPopover);
            bindWhiteboardOutlinePanDrag(targetPopover);
            if (options?.centerCurrent === true) {
                centerWhiteboardOutlineCurrentNode(targetPopover);
            } else {
                const nextScroll = targetPopover.querySelector('[data-tm-detail-whiteboard-outline-scroll]');
                if (nextScroll instanceof HTMLElement) {
                    nextScroll.scrollLeft = Math.max(0, prevScrollLeft);
                    nextScroll.scrollTop = Math.max(0, prevScrollTop);
                }
            }
            return true;
        };
        openWhiteboardOutlinePopover = (trigger) => {
            if (!(trigger instanceof HTMLElement)) return false;
            if (inlinePopoverCommitting) return false;
            if (activeInlinePopover && activeInlinePopoverTrigger === trigger) {
                closeInlinePopover(false, 'toggle-whiteboard-outline');
                return true;
            }
            const tid = String(getBoundTaskId() || getBoundTask()?.id || taskId || '').trim();
            let model = buildWhiteboardOutlineModelForPopover(tid, null);
            if (!model) {
                syncWhiteboardOutline();
                try { hint(__tmT("task.thisTaskHasNoWhiteboardPath"), 'warning'); } catch (e) {}
                return false;
            }
            closeInlinePopover(false, 'replace-before-whiteboard-outline');
            const popover = document.createElement('div');
            popover.className = 'tm-task-detail-inline-popover tm-task-detail-inline-popover--whiteboard-outline';
            popover.setAttribute('role', 'dialog');
            popover.setAttribute('aria-label', __tmT("task.whiteboardPath"));
            popover.setAttribute('data-tm-whiteboard-outline-popover-for', tid);
            popover.setAttribute('data-tm-whiteboard-outline-scope', String(model?.scope || model?.location?.scope || '').trim() || 'board');
            popover.innerHTML = renderWhiteboardOutlineHtmlForPopover(model, tid);
            document.body.appendChild(popover);
            activeInlinePopover = popover;
            activeInlinePopoverTrigger = trigger;
            setTaskDetailActivePopover(popover);
            const fittedModel = buildWhiteboardOutlineModelForPopover(tid, popover);
            if (fittedModel) {
                model = fittedModel;
                popover.setAttribute('data-tm-whiteboard-outline-scope', String(model?.scope || model?.location?.scope || '').trim() || 'board');
                popover.innerHTML = renderWhiteboardOutlineHtmlForPopover(model, tid);
            }
            try { trigger.classList.add('is-open'); } catch (e) {}
            try { trigger.setAttribute('aria-expanded', 'true'); } catch (e) {}
            try { __tmSyncTaskDetailWhiteboardOutlineSection(root, getBoundTask(), buildDetailTip, { open: true }); } catch (e) {}
            positionInlinePopover();
            centerWhiteboardOutlineCurrentNode(popover);
            syncWhiteboardOutlinePopoverFloatingTooltips(popover);
            syncWhiteboardOutlinePanState(popover);
            bindWhiteboardOutlinePanDrag(popover);
            try { __tmAnimatePopupIn(popover, { origin: 'top-left', duration: 150 }); } catch (e) {}
            on(popover, 'tm-outline-done-change', async (ev) => {
                const input = ev.target instanceof HTMLInputElement ? ev.target : null;
                const node = input?.closest?.('[data-tm-detail-whiteboard-outline-node]');
                if (!(input instanceof HTMLInputElement) || !(node instanceof HTMLElement) || !popover.contains(node)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const nodeTaskId = String(node.getAttribute('data-task-id') || '').trim();
                if (!nodeTaskId) return;
                const nextDone = !!input.checked;
                try { node.classList.add('is-updating'); } catch (e) {}
                const result = await window.tmSetDone?.(nodeTaskId, nextDone, ev, {
                    source: 'task-detail-whiteboard-outline',
                    wait: true,
                    skipInteractionGate: true,
                });
                if (result === false) input.checked = !nextDone;
                try { __tmSyncTaskDetailWhiteboardOutlineSection(root, getBoundTask(), buildDetailTip, { open: true }); } catch (e) {}
                refreshWhiteboardOutlinePopover(popover, { closeIfMissing: false });
                try { node.classList.remove('is-updating'); } catch (e) {}
            });
            on(popover, 'click', async (ev) => {
                const target = ev.target instanceof Element ? ev.target : null;
                if (isWhiteboardOutlineCheckboxTarget(target)) {
                    try { ev.stopPropagation(); } catch (e) {}
                    return;
                }
                const closeScopeMenus = (exceptRoot = null) => {
                    try {
                        popover.querySelectorAll('[data-tm-detail-whiteboard-outline-scope-select]').forEach((rootEl) => {
                            if (!(rootEl instanceof HTMLElement) || rootEl === exceptRoot) return;
                            const menuEl = rootEl.querySelector('[data-tm-detail-whiteboard-outline-scope-menu]');
                            const triggerEl = rootEl.querySelector('[data-tm-detail-whiteboard-outline-scope-trigger]');
                            if (menuEl instanceof HTMLElement) {
                                menuEl.hidden = true;
                                menuEl.style.display = 'none';
                            }
                            if (triggerEl instanceof HTMLElement) triggerEl.setAttribute('aria-expanded', 'false');
                        });
                    } catch (e) {}
                };
                const scopeRoot = target?.closest?.('[data-tm-detail-whiteboard-outline-scope-select]');
                if (scopeRoot instanceof HTMLElement && popover.contains(scopeRoot)) {
                    const menu = scopeRoot.querySelector('[data-tm-detail-whiteboard-outline-scope-menu]');
                    const trigger = scopeRoot.querySelector('[data-tm-detail-whiteboard-outline-scope-trigger]');
                    const option = target?.closest?.('[data-tm-detail-whiteboard-outline-scope-option]');
                    const triggerHit = target?.closest?.('[data-tm-detail-whiteboard-outline-scope-trigger]');
                    if (triggerHit instanceof HTMLElement && triggerHit === trigger && menu instanceof HTMLElement) {
                        try { ev.preventDefault(); } catch (e) {}
                        try { ev.stopPropagation(); } catch (e) {}
                        const nextOpen = !!menu.hidden;
                        closeScopeMenus(scopeRoot);
                        menu.hidden = !nextOpen;
                        menu.style.display = nextOpen ? 'flex' : 'none';
                        trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
                        return;
                    }
                    if (option instanceof HTMLElement && menu instanceof HTMLElement && trigger instanceof HTMLElement) {
                        try { ev.preventDefault(); } catch (e) {}
                        try { ev.stopPropagation(); } catch (e) {}
                        const nextScope = String(option.getAttribute('data-value') || '').trim();
                        if (!nextScope) return;
                        menu.hidden = true;
                        menu.style.display = 'none';
                        trigger.setAttribute('aria-expanded', 'false');
                        popover.setAttribute('data-tm-whiteboard-outline-scope', nextScope);
                        refreshWhiteboardOutlinePopover(popover, { closeIfMissing: false, centerCurrent: true });
                        return;
                    }
                } else {
                    closeScopeMenus();
                }
                const node = target?.closest?.('[data-tm-detail-whiteboard-outline-node]');
                if (!(node instanceof HTMLElement) || !popover.contains(node)) return;
                if (node.dataset.tmSuppressNextClick === 'true') {
                    try { delete node.dataset.tmSuppressNextClick; } catch (e) {}
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    return;
                }
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (typeof window.tmRequireFullFeature === 'function' && !window.tmRequireFullFeature('whiteboard-detail-locate', __tmT("task.taskDetailsWhiteboardBackLink"))) return;
                const nodeTaskId = String(node.getAttribute('data-task-id') || '').trim();
                const scope = String(popover.getAttribute('data-tm-whiteboard-outline-scope') || '').trim();
                const jumped = await window.tmJumpToWhiteboardTask?.(nodeTaskId || getBoundTaskId() || taskId, ev, { scope });
                if (jumped === false) return;
                closeInlinePopover(false, 'whiteboard-outline-node-jump');
                const keepChecklistSideDetailOpen = embedded && String(root.id || '').trim() === 'tmChecklistDetailPanel';
                if (!keepChecklistSideDetailOpen) await close();
            });
            on(popover, 'keydown', async (ev) => {
                const key = String(ev.key || '');
                const target = ev.target instanceof Element ? ev.target : null;
                const scopeRoot = target?.closest?.('[data-tm-detail-whiteboard-outline-scope-select]');
                if (scopeRoot instanceof HTMLElement && popover.contains(scopeRoot) && key === 'Escape') {
                    const menu = scopeRoot.querySelector('[data-tm-detail-whiteboard-outline-scope-menu]');
                    const trigger = scopeRoot.querySelector('[data-tm-detail-whiteboard-outline-scope-trigger]');
                    if (menu instanceof HTMLElement) {
                        try { ev.preventDefault(); } catch (e) {}
                        menu.hidden = true;
                        menu.style.display = 'none';
                    }
                    if (trigger instanceof HTMLElement) {
                        trigger.setAttribute('aria-expanded', 'false');
                        try { trigger.focus(); } catch (e) {}
                    }
                    return;
                }
                if (String(ev.key || '') !== 'Enter' && String(ev.key || '') !== ' ') return;
                if (isWhiteboardOutlineCheckboxTarget(target)) return;
                const node = target?.closest?.('[data-tm-detail-whiteboard-outline-node]');
                if (!(node instanceof HTMLElement) || !popover.contains(node)) return;
                try { ev.preventDefault(); } catch (e) {}
                node.click();
            });
            return true;
        };
        const openTaskDateSheetPopover = (trigger, field) => {
            if (!(trigger instanceof HTMLElement)) return;
            if (inlinePopoverCommitting) return;
            if (activeInlinePopover && activeInlinePopoverTrigger === trigger) {
                closeInlinePopover(false, 'toggle-date-sheet');
                return;
            }
            closeInlinePopover(false, 'replace-before-date-sheet');
            const popover = document.createElement('div');
            popover.className = 'tm-task-detail-inline-popover tm-task-detail-inline-popover--date-sheet';
            const title = field === 'startDate' ? __tmT("kernel.startDate") : __tmT("kernel.dueDate");
            const currentValue = readHiddenInputValue(field);
            const task = getBoundTask();
            const renderRepeatSummary = () => {
                const boundTask = getBoundTask() || task || {};
                const summary = __tmGetTaskRepeatSummary(__tmGetTaskRepeatRule(boundTask), {
                    startDate: boundTask?.startDate,
                    completionTime: boundTask?.completionTime,
                });
                return summary || __tmT("quickbar.noRepeat");
            };
            const renderRepeatUntilSummary = () => {
                const boundTask = getBoundTask() || task || {};
                const rule = __tmGetTaskRepeatRule(boundTask);
                if (!rule.enabled || rule.type === 'none') return __tmT("common.notSet");
                if (rule.maxOccurrences > 0) {
                    return __tmGetTaskRepeatProgressText(boundTask, rule);
                }
                return rule.until ? __tmT("task.ends2", { until: rule.until }) : __tmT("quickbar.neverEnds");
            };
            const renderRepeatPreviewHtml = () => {
                const boundTask = getBoundTask() || task || {};
                const list = __tmCollectTaskRepeatPreviewDates(boundTask, {
                    limit: 5,
                    fromDateKey: __tmNormalizeDateOnly(new Date()),
                });
                if (!list.length) return `<span class="tm-task-detail-inline-popover__preview-chip">${__tmT("task.noRepeatSet")}</span>`;
                return list.map((item) => `<span class="tm-task-detail-inline-popover__preview-chip">${esc(__tmFormatTaskTimeCompact(item))}</span>`).join('');
            };
            popover.innerHTML = `
                <div class="tm-task-detail-inline-popover__title">${esc(title)}</div>
                <div class="tm-task-detail-inline-popover__section">
                    <input class="tm-input tm-task-detail-inline-popover__input" data-tm-detail-inline-popover-input type="date" value="${esc(currentValue)}">
                </div>
                ${field === 'completionTime' ? `
                    <div class="tm-task-detail-inline-popover__section">
                        <button type="button" class="tm-task-detail-inline-popover__row-btn" data-tm-detail-date-repeat-open>
                            <span class="tm-task-detail-inline-popover__row-main">
                                <span class="tm-task-detail-inline-popover__row-icon">${__tmRenderLucideIcon('repeat')}</span>
                                <span class="tm-task-detail-inline-popover__row-text">
                                    <span class="tm-task-detail-inline-popover__row-title">${__tmT("quickbar.repeat")}</span>
                                    <span class="tm-task-detail-inline-popover__row-desc" data-tm-detail-date-repeat-summary>${esc(renderRepeatSummary())}</span>
                                </span>
                            </span>
                            <span class="tm-task-detail-inline-popover__row-trailing">${__tmRenderLucideIcon('chevron-right')}</span>
                        </button>
                        <button type="button" class="tm-task-detail-inline-popover__row-btn" data-tm-detail-date-repeat-until-open>
                            <span class="tm-task-detail-inline-popover__row-main">
                                <span class="tm-task-detail-inline-popover__row-icon">${__tmRenderLucideIcon('calendar-check')}</span>
                                <span class="tm-task-detail-inline-popover__row-text">
                                    <span class="tm-task-detail-inline-popover__row-title">${__tmT("quickbar.endMode")}</span>
                                    <span class="tm-task-detail-inline-popover__row-desc" data-tm-detail-date-repeat-until>${esc(renderRepeatUntilSummary())}</span>
                                </span>
                            </span>
                            <span class="tm-task-detail-inline-popover__row-trailing">${__tmRenderLucideIcon('chevron-right')}</span>
                        </button>
                        <div class="tm-task-detail-inline-popover__preview" data-tm-detail-date-repeat-preview>${renderRepeatPreviewHtml()}</div>
                    </div>
                ` : ''}
                <div class="tm-task-detail-inline-popover__actions">
                    <button type="button" class="tm-btn tm-btn-secondary" data-tm-detail-inline-popover-clear>${__tmT("common.clear")}</button>
                    <button type="button" class="tm-btn tm-btn-primary" data-tm-detail-inline-popover-apply>${__tmT("common.ok")}</button>
                </div>
            `;
            document.body.appendChild(popover);
            activeInlinePopover = popover;
            activeInlinePopoverTrigger = trigger;
            setTaskDetailActivePopover(popover);
            try {

            } catch (e) {}
            try { trigger.classList.add('is-open'); } catch (e) {}
            positionInlinePopover();
            try { __tmAnimatePopupIn(popover, { origin: 'top-left', duration: 150 }); } catch (e) {}
            const input = popover.querySelector('[data-tm-detail-inline-popover-input]');
            const clearBtn = popover.querySelector('[data-tm-detail-inline-popover-clear]');
            const applyBtn = popover.querySelector('[data-tm-detail-inline-popover-apply]');
            const repeatOpenBtn = popover.querySelector('[data-tm-detail-date-repeat-open]');
            const repeatUntilBtn = popover.querySelector('[data-tm-detail-date-repeat-until-open]');
            const syncRepeatRows = () => {
                const summaryEl = popover.querySelector('[data-tm-detail-date-repeat-summary]');
                const untilEl = popover.querySelector('[data-tm-detail-date-repeat-until]');
                const previewEl = popover.querySelector('[data-tm-detail-date-repeat-preview]');
                if (summaryEl instanceof HTMLElement) summaryEl.textContent = renderRepeatSummary();
                if (untilEl instanceof HTMLElement) untilEl.textContent = renderRepeatUntilSummary();
                if (previewEl instanceof HTMLElement) previewEl.innerHTML = renderRepeatPreviewHtml();
            };
            const commit = async (rawValue = null) => {
                if (inlinePopoverCommitting) return;
                const inputValue = rawValue == null && input instanceof HTMLInputElement
                    ? input.value
                    : String(rawValue ?? '');
                const nextValue = inputValue ? __tmNormalizeDateOnly(inputValue) : '';
                try {
                    try {

                    } catch (e) {}
                    setInlinePopoverBusyState(true, popover);
                    const prevValue = readHiddenInputValue(field);
                    setHiddenInputValue(field, nextValue);
                    syncMetaChipFaces();
                    const patch = { [field]: nextValue };
                    const boundId = getBoundTaskId() || taskId;
                    if (boundId && typeof window.tmUpdateTaskDates === 'function') {
                        Promise.resolve(window.tmUpdateTaskDates(boundId, patch, {
                            source: 'detail-date-sheet',
                            background: true,
                            skipInteractionGate: true,
                            skipTaskIndexPersist: true,
                            renderOptimistic: true,
                            skipDetailPatch: true,
                            allowMountedInactive: true,
                        })).catch(() => {
                            setHiddenInputValue(field, prevValue);
                            syncMetaChipFaces();
                        });
                    } else {
                        commitDetailFieldPatch(patch, {
                            source: 'detail-date-sheet',
                            reason: 'detail-date-sheet',
                            label: __tmT("calendar.date"),
                            onFailure: () => {
                                setHiddenInputValue(field, prevValue);
                                syncMetaChipFaces();
                            },
                        });
                    }
                    closeInlinePopover(true, 'date-sheet-commit-start');
                    try { trigger.focus(); } catch (e) {}
                } catch (e) {
                    hint(__tmT("task.updateFailed", { message: e.message }), 'error');
                } finally {
                    setInlinePopoverBusyState(false, popover);
                }
            };
            if (input instanceof HTMLInputElement) {
                try {
                    requestAnimationFrame(() => {
                        try { input.focus(); } catch (e) {}
                        try {
                            if (typeof input.showPicker === 'function') input.showPicker();
                        } catch (e) {}
                    });
                } catch (e) {}
                on(input, 'keydown', async (ev) => {
                    if (ev.key === 'Escape') {
                        try { ev.preventDefault(); } catch (e) {}
                        closeInlinePopover(false, 'date-sheet-escape');
                        try { trigger.focus(); } catch (e) {}
                        return;
                    }
                    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
                        try { ev.preventDefault(); } catch (e) {}
                        await commit();
                    }
                });
                on(input, 'change', async () => {
                    await commit();
                });
            }
            on(clearBtn, 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                await commit('');
            });
            on(applyBtn, 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                await commit();
            });
            on(repeatOpenBtn, 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const result = await window.tmEditTaskRepeatRule?.(getBoundTaskId() || taskId, { task: getBoundTask() });
                if (!result) return;
                const refreshedTask = await __tmResolveTaskForRepeat(getBoundTaskId() || taskId);
                if (refreshedTask) {
                    try { root.__tmTaskDetailTask = refreshedTask; } catch (e) {}
                }
                syncRepeatRows();
                syncMetaChipFaces();
                syncSerializedSnapshot();
                positionInlinePopover();
            });
            on(repeatUntilBtn, 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const currentTask = getBoundTask();
                const currentRule = __tmGetTaskRepeatRule(currentTask);
                if (!currentRule.enabled || currentRule.type === 'none') {
                    hint(__tmT("task.setUpARepeatRuleFirst"), 'warning');
                    return;
                }
                const result = await window.tmEditTaskRepeatRule?.(getBoundTaskId() || taskId, {
                    task: currentTask,
                    title: __tmT("task.repeatEndSettings"),
                });
                if (!result) return;
                const refreshedTask = await __tmResolveTaskForRepeat(getBoundTaskId() || taskId);
                if (refreshedTask) {
                    try { root.__tmTaskDetailTask = refreshedTask; } catch (e) {}
                }
                syncRepeatRows();
                syncMetaChipFaces();
                syncSerializedSnapshot();
                positionInlinePopover();
            });
        };
        const openTaskTimeHubPopover = (trigger, options = {}) => {
            if (!(trigger instanceof HTMLElement)) return;
            if (inlinePopoverCommitting) return;
            if (activeInlinePopover && activeInlinePopoverTrigger === trigger) {
                closeInlinePopover(false, 'toggle-time-hub');
                return;
            }
            closeInlinePopover(false, 'replace-before-time-hub');

            const isDateRollup = () => globalThis.__tmIsTaskDateRollup?.(getBoundTask()) === true;
            const canSetDateMode = () => !__tmGetTaskRepeatRule(getBoundTask()).enabled && !getBoundTask()?.readOnly;
            const todayKey = __tmNormalizeDateOnly(new Date());
            const parseDateKey = (value) => {
                const key = __tmNormalizeDateOnly(value);
                const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
                if (!m) return null;
                const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
                return Number.isNaN(d.getTime()) ? null : d;
            };
            const pad2 = (n) => String(n).padStart(2, '0');
            const toDateKey = (date) => {
                if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
                return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
            };
            const startOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0);
            const shiftMonth = (date, delta) => new Date(date.getFullYear(), date.getMonth() + (Number(delta) || 0), 1, 12, 0, 0, 0);
            const makeDateTime = (dateKey, timeKey = '09:00') => {
                const d = parseDateKey(dateKey) || parseDateKey(todayKey) || new Date();
                const m = /^(\d{1,2}):(\d{2})$/.exec(String(timeKey || '').trim());
                const h = m ? Math.max(0, Math.min(23, Number(m[1]) || 0)) : 9;
                const min = m ? Math.max(0, Math.min(59, Number(m[2]) || 0)) : 0;
                return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, min, 0, 0);
            };
            const formatTime = (value) => {
                const d = value instanceof Date ? value : new Date(value);
                if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
                return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
            };
            const formatScheduleDate = (value) => __tmFormatTaskDetailShortDate(__tmNormalizeDateOnly(value), '');
            const getTaskTitle = () => {
                const task = getBoundTask() || {};
                return __tmNormalizeTaskTimeHubTitle(task.content || task.raw_content || task.markdown || '', __tmT("kernel.task"));
            };
            const getTimeFromSchedules = () => {
                const item = Array.isArray(hubState.schedules) ? hubState.schedules.find((it) => it && it.allDay !== true) : null;
                return item ? formatTime(item.start) : '';
            };
            const getRepeatRule = () => __tmGetTaskRepeatRule(getBoundTask() || {});
            const getRepeatSummary = () => __tmGetTaskRepeatSummary(getRepeatRule(), {
                startDate: readHiddenInputValue('startDate'),
                completionTime: readHiddenInputValue('completionTime'),
            });
            const popover = document.createElement('div');
            popover.className = 'tm-task-detail-inline-popover tm-task-time-hub-popover';
            popover.setAttribute('role', 'dialog');
            popover.setAttribute('aria-label', __tmT("task.taskTimeHub"));
            const hideReminder = options?.hideReminder === true;
            const hideSchedule = options?.hideSchedule === true;
            const hideRepeat = options?.hideRepeat === true;
            const isCheckin = () => typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(getBoundTask());
            let checkinBusy = false;
            const requestedField = String(options?.activeField || '').trim();
            const initialActiveField = requestedField === 'startDate' ? 'startDate' : 'completionTime';
            const initialMonth = parseDateKey(isCheckin() ? (__tmGetTaskCheckinCurrentDate(getBoundTask()) || todayKey) : (readHiddenInputValue(initialActiveField) || readHiddenInputValue('completionTime') || readHiddenInputValue('startDate') || todayKey)) || new Date();
            const hubState = {
                tab: 'date',
                activeField: initialActiveField,
                monthDate: startOfMonth(initialMonth),
                editor: '',
                schedules: [],
                schedulesLoaded: false,
            schedulesLoading: false,
            scheduleExpanded: false,
            rangeDrag: null,
            untilDraft: __tmNormalizeDateOnly(getRepeatRule()?.until || ''),
            repeatEndMode: '',
            repeatEndCountDraft: 1,
        };
        const getHubMonthDate = () => {
            const current = hubState.monthDate instanceof Date ? hubState.monthDate : initialMonth;
            const normalized = startOfMonth(current instanceof Date ? current : initialMonth);
            if (!(normalized instanceof Date) || Number.isNaN(normalized.getTime())) {
                return startOfMonth(initialMonth);
            }
            return normalized;
        };
        const setHubMonthDate = (nextDate, options = {}) => {
            const date = nextDate instanceof Date ? nextDate : null;
            if (!(date instanceof Date) || Number.isNaN(date.getTime())) return false;
            const normalized = startOfMonth(date);
            if (!(normalized instanceof Date) || Number.isNaN(normalized.getTime())) return false;
            hubState.monthDate = normalized;
            if ((options && typeof options === 'object' ? options.close : true) !== false) {
                hubState.editor = '';
            }
            render();
            return true;
        };
        const setHubMonthYear = (yearValue, options = {}) => {
            const year = Math.trunc(Number(yearValue));
            if (!Number.isFinite(year) || year < 1000 || year > 9999) return false;
            const current = getHubMonthDate();
            const next = new Date(year, current.getMonth(), 1, 12, 0, 0, 0);
            if (!(next instanceof Date) || Number.isNaN(next.getTime())) return false;
            return setHubMonthDate(next, options);
        };
        let suppressNextDayClick = false;
            const sortDateRange = (left, right) => {
                const a = __tmNormalizeDateOnly(left);
                const b = __tmNormalizeDateOnly(right);
                if (!a && !b) return { start: '', end: '' };
                if (!a) return { start: b, end: b };
                if (!b) return { start: a, end: a };
                return a <= b ? { start: a, end: b } : { start: b, end: a };
            };
            const isKeyInDateRange = (key, start, end) => {
                const k = __tmNormalizeDateOnly(key);
                if (!k || !start || !end) return false;
                return k >= start && k <= end;
            };

            const renderPreviewHtml = () => __tmRenderTaskRepeatPreview({
                ...(getBoundTask() || {}),
                startDate: readHiddenInputValue('startDate'),
                completionTime: readHiddenInputValue('completionTime'),
            }, !hideRepeat && !isDateRollup());
            const renderDateCards = () => {
                if (isCheckin()) return __tmRenderTaskTimeHubCheckinDateCardHtml(getBoundTask());
                const cards = [
                    ['startDate', __tmT("calendar.start"), readHiddenInputValue('startDate')],
                    ['completionTime', __tmT("calendar.due"), readHiddenInputValue('completionTime')],
                ];
                return cards.map(([field, label, value]) => `
                    <div class="tm-task-time-hub__date-card ${hubState.activeField === field ? 'is-active' : ''}" role="button" tabindex="0" data-tm-time-hub-date-card="${field}">
                        <span>${esc(label)}</span>
                        <strong>${esc(__tmFormatTaskDetailShortDate(value))}</strong>
                        ${value ? `<button type="button" class="tm-task-time-hub__date-clear" data-tm-time-hub-clear-date="${field}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.clearDate", { label: label })}">${__tmTaskDetailTimeHubIcon('x', 'tm-task-time-hub__small-icon', 13)}</button>` : ''}
                    </div>
                `).join('');
            };
            const renderCalendarHtml = () => {
                const month = getHubMonthDate();
                const firstDay = __tmGetTaskTimeHubCalendarFirstDay();
                const gridStart = __tmGetTaskTimeHubMonthGridStart(month, firstDay);
                const gridEnd = new Date(gridStart.getTime());
                gridEnd.setDate(gridStart.getDate() + 41);
                const startValue = readHiddenInputValue('startDate');
                const endValue = readHiddenInputValue('completionTime');
                const calendarTask = { ...(getBoundTask() || {}), startDate: startValue, completionTime: endValue };
                const selectingUntil = hubState.editor === 'end' && hubState.repeatEndMode === 'date';
                const checkin = isCheckin();
                const checkedDates = new Set(checkin ? __tmGetTaskCheckinHistory(calendarTask).map(entry => entry.scheduledDate) : []);
                const activeValue = selectingUntil ? __tmNormalizeDateOnly(hubState.untilDraft) : (checkin ? __tmGetTaskCheckinCurrentDate(calendarTask) : readHiddenInputValue(hubState.activeField));
                const nextRepeatValues = selectingUntil ? [] : __tmGetTaskTimeHubRepeatDates(calendarTask, {}, toDateKey(gridEnd), toDateKey(gridStart));
                const fsrsGoodValue = selectingUntil ? '' : __tmGetTaskTimeHubFsrsGoodDate(calendarTask);
                const savedRange = !checkin && !selectingUntil && startValue && endValue ? sortDateRange(startValue, endValue) : null;
                const dragRange = !selectingUntil && hubState.rangeDrag
                    ? sortDateRange(hubState.rangeDrag.anchor, hubState.rangeDrag.current)
                    : null;
                const days = [];
                for (let i = 0; i < 42; i += 1) {
                    const d = new Date(gridStart.getTime());
                    d.setDate(gridStart.getDate() + i);
                    const key = toDateKey(d);
                    const out = d.getMonth() !== month.getMonth();
                    const classes = [
                        'tm-task-time-hub__day',
                        out ? 'is-outside' : '',
                        key === todayKey ? 'is-today' : '',
                        savedRange && isKeyInDateRange(key, savedRange.start, savedRange.end) ? 'is-range' : '',
                        savedRange && key === savedRange.start ? 'is-range-start' : '',
                        savedRange && key === savedRange.end ? 'is-range-end' : '',
                        key === activeValue ? 'is-active' : '',
                        nextRepeatValues.includes(key) && key !== activeValue ? 'is-next-repeat' : '',
                        key === fsrsGoodValue ? 'is-fsrs-good' : '',
                        !checkin && !selectingUntil && key === startValue ? 'is-start' : '',
                        !checkin && !selectingUntil && key === endValue ? 'is-due' : '',
                        dragRange && isKeyInDateRange(key, dragRange.start, dragRange.end) ? 'is-range-preview' : '',
                        dragRange && key === dragRange.start ? 'is-range-start-preview' : '',
                        dragRange && key === dragRange.end ? 'is-range-end-preview' : '',
                    ].filter(Boolean).join(' ');
                    days.push(checkin && !selectingUntil
                        ? __tmRenderTaskTimeHubCheckinDayHtml(key, d.getDate(), classes, checkedDates.has(key), nextRepeatValues.includes(key), todayKey)
                        : `<button type="button" class="${classes}" data-tm-time-hub-date="${esc(key)}">${d.getDate()}</button>`);
                }
                return `
                    <div class="tm-task-time-hub__calendar-head">
                        <button type="button" class="tm-task-time-hub__calendar-title${hubState.editor === 'month' ? ' is-active' : ''}" data-tm-time-hub-month-open aria-haspopup="dialog" aria-expanded="${hubState.editor === 'month' ? 'true' : 'false'}" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.selectYearAndMonth")}">
                            <strong>${__tmT("date.yearMonthNumbers", { value1: month.getFullYear(), value2: month.getMonth() + 1 })}</strong>
                        </button>
                        <div class="tm-task-time-hub__month-actions">
                            <button type="button" data-tm-time-hub-month="-1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.previousMonth")}">${__tmTaskDetailTimeHubIcon('chevron-left', 'tm-task-time-hub__small-icon', 14)}</button>
                            <button type="button" data-tm-time-hub-month="0" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.currentMonth")}">${__tmT("calendar.today")}</button>
                            <button type="button" data-tm-time-hub-month="1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.nextMonth2")}">${__tmTaskDetailTimeHubIcon('chevron-right', 'tm-task-time-hub__small-icon', 14)}</button>
                        </div>
                    </div>
                    <div class="tm-task-time-hub__weekdays">
                        ${__tmGetTaskTimeHubWeekdayLabels(firstDay).map((d) => `<span>${d}</span>`).join('')}
                    </div>
                    <div class="tm-task-time-hub__calendar">${days.join('')}</div>
                `;
            };
            const renderMonthEditorHtml = () => {
                if (hubState.editor !== 'month') return '';
                const month = getHubMonthDate();
                const year = month.getFullYear();
                const currentMonthIndex = month.getMonth();
                const today = new Date();
                const monthLabels = [__tmT("task.jan"), __tmT("task.feb"), __tmT("task.mar"), __tmT("task.apr"), __tmT("task.may"), __tmT("task.jun"), __tmT("task.jul"), __tmT("task.aug"), __tmT("task.sep"), __tmT("task.oct"), __tmT("task.nov"), __tmT("task.dec")];
                return `<div class="tm-task-time-hub__subpanel tm-task-time-hub__subpanel--month" data-tm-time-hub-editor-panel>
                    <div class="tm-task-time-hub__month-year-row">
                        <button type="button" class="tm-task-time-hub__month-step-btn" data-tm-time-hub-year-step="-1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.previousYear")}">${__tmTaskDetailTimeHubIcon('chevron-left', 'tm-task-time-hub__small-icon', 14)}</button>
                        <input class="tm-input tm-task-time-hub__month-year-input" type="text" inputmode="numeric" autocomplete="off" maxlength="4" value="${esc(String(year))}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.year")}" data-tm-time-hub-year-input>
                        <button type="button" class="tm-task-time-hub__month-step-btn" data-tm-time-hub-year-step="1" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.nextYear")}">${__tmTaskDetailTimeHubIcon('chevron-right', 'tm-task-time-hub__small-icon', 14)}</button>
                    </div>
                    <div class="tm-task-time-hub__month-grid">
                        ${monthLabels.map((label, index) => `
                            <button type="button" class="tm-task-time-hub__month-btn${index === currentMonthIndex ? ' is-active' : ''}${year === today.getFullYear() && index === today.getMonth() ? ' is-current' : ''}" data-tm-time-hub-month-pick="${index}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.goTo2", { label: label })}">${esc(label)}</button>
                        `).join('')}
                    </div>
                </div>`;
            };
            const renderSettingCards = () => {
                const disabled = hubState.activeField === 'startDate' && !isCheckin();
                const reminderText = readReminderValue() ? (readReminderDisplayValue() || __tmT("task.reminded")) : __tmT("task.noReminder");
                const repeatText = getRepeatSummary() || __tmT("calendar.noRepeat");
                const rule = getRepeatRule();
            const repeatTask = getBoundTask() || task || {};
            const endText = rule?.enabled
                ? (rule.maxOccurrences > 0 ? __tmGetTaskRepeatProgressText(repeatTask, rule) : (rule.until ? __tmT("task.until3", { value1: __tmFormatTaskDetailShortDate(rule.until) }) : __tmT("quickbar.neverEnds")))
                : __tmT("common.notSet");
            const currentOccurrenceText = __tmT("task.occurrence", { occurrenceCount: __tmNormalizeTaskRepeatState(repeatTask?.repeatState || repeatTask?.repeat_state).occurrenceCount });
            const cards = [];
            if (!hideRepeat) {
                cards.push(['repeat', 'repeat', __tmT("quickbar.repeat"), repeatText]);
                if (rule.type === 'fsrs') cards.push(['progress', 'hash', __tmT("task.currentCycle"), currentOccurrenceText, true]);
                else cards.push(['end', 'calendar-check', __tmT("calendar.end"), endText]);
            }
            if (!hideReminder) cards.push(['reminder', 'alarm-clock', __tmT("ai.warnings"), reminderText]);
            if (!cards.length) return '';
            return cards.map(([key, icon, label, value, isStatic]) => {
                const tag = isStatic ? 'div' : 'button';
                const stateClass = isStatic ? 'is-static' : `${hubState.editor === key ? 'is-active' : ''} ${disabled ? 'is-disabled' : ''}`;
                const attributes = isStatic
                    ? ' role="status"'
                    : ` type="button" data-tm-time-hub-card="${key}"${disabled ? ' disabled aria-disabled="true"' : ''}`;
                return `
                <${tag} class="tm-task-time-hub__setting ${stateClass}"${attributes}>
                        <span class="tm-task-time-hub__setting-icon">${__tmTaskDetailTimeHubIcon(icon, 'tm-task-time-hub__icon-svg', 16)}</span>
                        <span class="tm-task-time-hub__setting-text">
                            <span>${esc(label)}</span>
                            <strong>${esc(value)}</strong>
                        </span>
                    </${tag}>
                `;
            }).join('');
            };
            const renderScheduleList = () => {
                if (hubState.schedulesLoading) return `<div class="tm-task-time-hub__empty">${__tmT("task.loadingSchedules")}</div>`;
                const list = Array.isArray(hubState.schedules) ? hubState.schedules : [];
                if (!list.length) return `<div class="tm-task-time-hub__empty">${__tmT("task.noSchedules")}</div>`;
                const visible = hubState.scheduleExpanded ? list : list.slice(0, 5);
                return visible.map((item) => {
                    const id = String(item?.id || '').trim();
                    const start = new Date(item?.start);
                    const end = new Date(item?.end);
                    const isAllDay = item?.allDay === true;
                    const dateText = formatScheduleDate(item?.start) || __tmT("task.unscheduled2");
                    const timeText = isAllDay ? __tmT("calendar.allDay") : `${formatTime(start)}${formatTime(end) ? `-${formatTime(end)}` : ''}`;
                    const calendarName = String(item?.calendarName || item?.calendarTitle || item?.calendarId || __tmT("kernel.schedule")).trim();
                    const repeatText = String(item?.repeatText || item?.repeatType || item?.rrule || '').trim();
                    const reminderText = item?.reminderMode === 'inherit'
                        ? __tmT("task.followTask")
                        : (item?.reminderEnabled === true ? __tmT("task.reminded") : __tmT("task.noReminder"));
                    return `
                        <div class="tm-task-time-hub__schedule-item" data-tm-time-hub-schedule-id="${esc(id)}">
                            <div class="tm-task-time-hub__schedule-main">
                                <strong>${esc(dateText)} ${esc(timeText)}</strong>
                                <span>${esc(calendarName)} · ${esc(reminderText)}${repeatText ? ` · ${esc(repeatText)}` : ''}</span>
                            </div>
                            <div class="tm-task-time-hub__schedule-actions">
                                <button type="button" data-tm-time-hub-edit-schedule="${esc(id)}">${__tmT("calendar.edit")}</button>
                                <button type="button" data-tm-time-hub-delete-schedule="${esc(id)}">${__tmT("common.delete")}</button>
                            </div>
                        </div>
                    `;
                }).join('');
            };
            const renderEditorHtml = () => {
                const editor = String(hubState.editor || '').trim();
            if (!editor) return '';
            if (editor === 'reminder') {
                if (hideReminder) return '';
                return `<div class="tm-task-time-hub__subpanel" data-tm-time-hub-editor-panel>
                        <div class="tm-task-time-hub__subpanel-title">${__tmT("ai.warnings")}</div>
                        <button type="button" class="tm-task-time-hub__choice ${!readReminderValue() ? 'is-selected' : ''}" data-tm-time-hub-reminder-open>${__tmT("task.noReminder")}</button>
                        <button type="button" class="tm-task-time-hub__choice ${readReminderValue() ? 'is-selected' : ''}" data-tm-time-hub-reminder-open>${__tmT("task.openReminderSettings")}</button>
                    </div>`;
            }
            if (editor === 'repeat') {
                if (hideRepeat) return '';
                const rule = getRepeatRule();
                    return __tmRenderTaskTimeHubRepeatEditorHtml(rule);
            }
            if (editor === 'end') {
                if (hideRepeat) return '';
                return __tmRenderTaskTimeHubRepeatEndEditorHtml(getRepeatRule(), hubState);
                }
                return '';
            };
            const getRepeatSignature = () => {
                const task = getBoundTask();
                return JSON.stringify([task?.repeatRule || task?.repeat_rule, task?.repeatState || task?.repeat_state]);
            };
            let renderedRepeatSignature;
            const render = () => {
                renderedRepeatSignature = getRepeatSignature();
                popover.innerHTML = `
                    <div class="tm-task-time-hub__top">
                    <div class="tm-task-time-hub__tabs" role="tablist" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.timeHub")}">
                        <button type="button" class="${hubState.tab === 'date' ? 'is-active' : ''}" data-tm-time-hub-tab="date" role="tab" aria-selected="${hubState.tab === 'date' ? 'true' : 'false'}">${__tmT("calendar.date")}</button>
                        ${hideSchedule ? '' : `<button type="button" class="${hubState.tab === 'schedule' ? 'is-active' : ''}" data-tm-time-hub-tab="schedule" role="tab" aria-selected="${hubState.tab === 'schedule' ? 'true' : 'false'}">${__tmT("kernel.schedule")}</button>`}
                        </div>
                        <button type="button" class="tm-task-time-hub__close" data-tm-time-hub-close aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.close")}">${__tmTaskDetailTimeHubIcon('x', 'tm-task-time-hub__small-icon', 16)}</button>
                    </div>
                    ${hubState.tab === 'date' ? `
                        <div class="tm-task-time-hub__panel tm-task-time-hub__panel--date">
                        <fieldset class="tm-task-time-hub__date-fields" ${isDateRollup() ? `disabled aria-label="${esc(__tmT('task.rollupDateFields'))}"` : ''}>
                        <div class="tm-task-time-hub__date-cards">${renderDateCards()}</div>
                        ${isCheckin() && hubState.editor !== 'end' ? '' : __tmRenderTaskTimeHubQuickDatesHtml(hubState.editor === 'end' && hubState.repeatEndMode === 'date' ? hubState.untilDraft : readHiddenInputValue(hubState.activeField))}
                        ${renderCalendarHtml()}
                        ${renderMonthEditorHtml()}
                        </fieldset>
                        ${(() => {
                            const settingsHtml = renderSettingCards();
                            const modeHtml = canSetDateMode() ? __tmRenderTaskDateModeHtml(getBoundTask(), inlinePopoverCommitting) : '';
                            return settingsHtml || modeHtml ? `<div class="tm-task-time-hub__settings${modeHtml ? ' has-date-mode' : ''}">${settingsHtml}${modeHtml}</div>` : '';
                        })()}
                            ${renderPreviewHtml()}
                            ${renderEditorHtml()}
                        </div>
                    ` : `
                        <div class="tm-task-time-hub__panel tm-task-time-hub__panel--schedule">
                            <div class="tm-task-time-hub__schedule-toolbar">
                                <button type="button" class="tm-btn tm-btn-primary" data-tm-time-hub-add-schedule>${__tmT("task.newSchedule", { value1: __tmTaskDetailTimeHubIcon('plus', 'tm-task-time-hub__small-icon', 14) })}</button>
                                <button type="button" class="tm-btn tm-btn-secondary" data-tm-time-hub-toggle-schedules>${hubState.scheduleExpanded ? __tmT("ai.collapse") : __tmT("task.expandAll2")}</button>
                            </div>
                            <div class="tm-task-time-hub__schedule-list">${renderScheduleList()}</div>
                        </div>
                    `}
                `;
                try { trigger.setAttribute('aria-expanded', 'true'); } catch (e) {}
                try { positionInlinePopover(); } catch (e) {}
                try {
                    requestAnimationFrame(() => {
                        try {
                            positionInlinePopover();
                            positionEditorPanel();
                            requestAnimationFrame(() => {
                                try {
                                    positionInlinePopover();
                                    positionEditorPanel();
                                } catch (e) {}
                            });
                        } catch (e) {}
                    });
                } catch (e) {}
            };
            const positionEditorPanel = () => {
                const panel = popover.querySelector('[data-tm-time-hub-editor-panel]');
                const card = hubState.editor === 'month'
                    ? popover.querySelector('[data-tm-time-hub-month-open]')
                    : (hubState.editor ? popover.querySelector(`[data-tm-time-hub-card="${hubState.editor}"]`) : null);
                if (!(panel instanceof HTMLElement) || !(card instanceof HTMLElement)) return;
                if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) {
                    panel.style.left = '';
                    panel.style.top = '';
                    panel.style.maxHeight = '';
                    return;
                }
                const popRect = popover.getBoundingClientRect();
                const baseEl = panel.offsetParent instanceof HTMLElement ? panel.offsetParent : popover;
                const baseRect = baseEl.getBoundingClientRect();
                const cardRect = card.getBoundingClientRect();
                const panelRect = panel.getBoundingClientRect();
                const baseWidth = Math.round(baseRect.width || popRect.width || 0);
                const maxLeft = Math.max(8, baseWidth - panelRect.width - 8);
                const rawLeft = hubState.editor === 'month'
                    ? cardRect.left - baseRect.left + (cardRect.width / 2) - (panelRect.width / 2)
                    : cardRect.left - baseRect.left;
                const left = Math.max(8, Math.min(maxLeft, Math.round(rawLeft)));
                let top = hubState.editor === 'month'
                    ? Math.round(cardRect.bottom - baseRect.top + 4)
                    : Math.round(cardRect.top - baseRect.top - panelRect.height - 8);
                if (top < 8) top = Math.round(cardRect.bottom - baseRect.top + 8);
                if (hubState.editor === 'repeat') {
                    const viewport = __tmGetTaskTimeHubViewport();
                    // The hub clips its children, so viewport bounds alone are insufficient.
                    const visibleTop = Math.max(viewport.top, popRect.top + popover.clientTop) + 8;
                    const visibleBottom = Math.min(viewport.bottom, popRect.top + popover.clientTop + popover.clientHeight) - 8;
                    const panelStyle = getComputedStyle(panel);
                    const extraHeight = panel.offsetHeight - panel.clientHeight
                        + (parseFloat(panelStyle.paddingTop) || 0) + (parseFloat(panelStyle.paddingBottom) || 0);
                    panel.style.maxHeight = `${Math.max(0, Math.min(360, visibleBottom - visibleTop - extraHeight))}px`;
                    const height = panel.getBoundingClientRect().height;
                    const originTop = baseRect.top + baseEl.clientTop - baseEl.scrollTop;
                    top = Math.round(Math.max(visibleTop, Math.min(cardRect.top - height - 8, visibleBottom - height)) - originTop);
                }
                panel.style.left = `${left}px`;
                panel.style.top = `${top}px`;
            };
            try { popover.__tmTaskDetailPositionEditorPanel = positionEditorPanel; } catch (e) {}
            on(popover, 'scroll', positionEditorPanel, { passive: true });
            let dateRevision = 0;
            const syncSavedPlan = (id, revision, result) => {
                if (revision !== dateRevision || (getBoundTaskId() || taskId) !== id || activeInlinePopover !== popover) return;
                if (result && !result.skipped) {
                    // Changing one endpoint can also clamp the other. Use the same pair
                    // for the editor, the calendar and the recurrence preview.
                    const { startDate, completionTime, repeatState, repeatRule } = result;
                    setHiddenInputValue('startDate', startDate);
                    setHiddenInputValue('completionTime', completionTime);
                    root.__tmTaskDetailTask = {
                        ...getBoundTask(), startDate, completionTime,
                        ...(repeatState ? { repeatState } : {}),
                        ...(repeatRule ? { repeatRule } : {}),
                    };
                    syncMetaChipFaces();
                    syncSerializedSnapshot();
                    render();
                }
                void refreshTimeHubScheduleSummary();
            };
            const updateDateField = async (field, value) => {
                if (isCheckin() || isDateRollup()) return;
                const key = value ? __tmNormalizeDateOnly(value) : '';
                setHiddenInputValue(field, key);
                syncMetaChipFaces();
                const boundId = String(getBoundTaskId() || taskId || '').trim();
                const patch = { [field]: key };
                syncSerializedSnapshot();
                if (boundId && typeof window.tmUpdateTaskDates === 'function') {
                    const revision = ++dateRevision;
                    const commitPromise = window.tmUpdateTaskDates(boundId, patch, {
                        source: 'task-detail-time-hub-date',
                        refresh: true,
                        broadcast: true,
                        background: true,
                        skipDetailPatch: true,
                        allowMountedInactive: true,
                        skipNoopCheck: true,
                        skipTaskIndexPersist: true,
                    });
                    Promise.resolve(commitPromise)
                        .then(result => syncSavedPlan(boundId, revision, result))
                        .catch((e) => { try { hint(__tmT("task.dateUpdateFailed", { message: e.message }), 'error'); } catch (err) {} });
                } else {
                    flushAutoSaveNow({
                        showHint: false,
                        closeAfterSave: false,
                        preserveFocus: true,
                        skipRerender: true,
                    }).catch(() => null);
                    render();
                }
            };
            const updateDateRange = async (left, right) => {
                if (isCheckin() || isDateRollup()) return;
                const range = sortDateRange(left, right);
                setHiddenInputValue('startDate', range.start);
                setHiddenInputValue('completionTime', range.end);
                hubState.activeField = 'completionTime';
                syncMetaChipFaces();
                const boundId = String(getBoundTaskId() || taskId || '').trim();
                const patch = { startDate: range.start, completionTime: range.end };
                syncSerializedSnapshot();
                if (boundId && typeof window.tmUpdateTaskDates === 'function') {
                    const revision = ++dateRevision;
                    const commitPromise = window.tmUpdateTaskDates(boundId, patch, {
                        source: 'task-detail-time-hub-range',
                        refresh: true,
                        broadcast: true,
                        background: true,
                        skipDetailPatch: true,
                        allowMountedInactive: true,
                        skipNoopCheck: true,
                        skipTaskIndexPersist: true,
                    });
                    Promise.resolve(commitPromise)
                        .then(result => syncSavedPlan(boundId, revision, result))
                        .catch((e) => { try { hint(__tmT("task.dateRangeUpdateFailed", { message: e.message }), 'error'); } catch (err) {} });
                } else {
                    flushAutoSaveNow({
                        showHint: false,
                        closeAfterSave: false,
                        preserveFocus: true,
                        skipRerender: true,
                    }).catch(() => null);
                    render();
                }
            };
            const loadHubSchedules = async (force = false) => {
                if (hubState.schedulesLoading) return;
                if (hubState.schedulesLoaded && !force) return;
                hubState.schedulesLoading = true;
                // Background schedule loads must not replace date controls during a click.
                if (popover.isConnected && hubState.tab === 'schedule') render();
                try {
                    let list = [];
                    if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.listTaskSchedulesByTaskId === 'function') {
                        list = await globalThis.__tmCalendar.listTaskSchedulesByTaskId(getBoundTaskId() || taskId, { futureOnly: false });
                    } else {
                        const raw = String(localStorage.getItem('tm-calendar-events') || '').trim();
                        const parsed = raw ? JSON.parse(raw) : [];
                        list = Array.isArray(parsed) ? parsed.filter((x) => {
                            const tid = String(x?.taskId || x?.task_id || x?.linkedTaskId || x?.linked_task_id || '').trim();
                            return tid === String(getBoundTaskId() || taskId || '').trim();
                        }) : [];
                    }
                    hubState.schedules = (Array.isArray(list) ? list : []).sort((a, b) => {
                        const ta = new Date(a?.start).getTime();
                        const tb = new Date(b?.start).getTime();
                        return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
                    });
                    try {
                        const first = __tmGetTaskTimeHubUnexpiredSchedule(hubState.schedules);
                        root.__tmTaskDetailTimeHubScheduleText = formatTimeHubScheduleText(first);
                        syncTimeHubTriggerFace();
                    } catch (e) {}
                    hubState.schedulesLoaded = true;
                } catch (e) {
                    hubState.schedules = [];
                    try {
                        root.__tmTaskDetailTimeHubScheduleText = '';
                        syncTimeHubTriggerFace();
                    } catch (e2) {}
                } finally {
                    hubState.schedulesLoading = false;
                    if (popover.isConnected && hubState.tab === 'schedule') render();
                }
            };
            const applyRepeatType = async (type) => {
                const rawType = String(type || '').trim();
                const nextType = rawType === 'lunar-monthly' ? 'monthly' : (rawType === 'lunar-yearly' ? 'yearly' : rawType);
                const task = getBoundTask() || {};
                try {
                    setInlinePopoverBusyState(true, popover);
                    if (!nextType || nextType === 'none') {
                        await window.tmClearTaskRepeatRule?.(getBoundTaskId() || taskId, { source: 'task-detail-time-hub' });
                    } else {
                        const current = getRepeatRule();
                        const anchorDate = readHiddenInputValue('completionTime') || readHiddenInputValue('startDate') || todayKey;
                        await window.tmSetTaskRepeatRule?.(getBoundTaskId() || taskId, __tmBuildTaskTimeHubRepeatPresetRule(current, rawType, anchorDate), { source: 'task-detail-time-hub' });
                    }
                    const refreshed = await __tmResolveTaskForRepeat(getBoundTaskId() || taskId);
                    if (refreshed) {
                        try { root.__tmTaskDetailTask = refreshed; } catch (e) {}
                    } else {
                        try { root.__tmTaskDetailTask = task; } catch (e) {}
                    }
                    syncMetaChipFaces();
                    syncSerializedSnapshot();
                    hubState.editor = '';
                    render();
                } catch (e) {
                    hint(__tmT("task.repeatUpdateFailed", { message: e.message }), 'error');
                } finally {
                    setInlinePopoverBusyState(false, popover);
                }
            };
            const applyRepeatEnd = async (modeInput, valueInput = '') => {
                const current = getRepeatRule();
                if (!current?.enabled || current.type === 'none') {
                    hint(__tmT("task.setUpARepeatRuleFirst"), 'warning');
                    return;
                }
                const mode = modeInput === 'date' || modeInput === 'count' ? modeInput : 'never';
                const until = mode === 'date' ? __tmNormalizeDateOnly(valueInput) : '';
                const maxOccurrences = mode === 'count' ? (__tmNormalizeTaskRepeatMaxOccurrences(valueInput) || 1) : 0;
                if (mode === 'date' && !until) {
                    hint(__tmT("task.chooseTheRepeatEndDate"), 'warning');
                    return;
                }
                try {
                    setInlinePopoverBusyState(true, popover);
                    await window.tmSetTaskRepeatRule?.(getBoundTaskId() || taskId, {
                        ...current,
                        until,
                        maxOccurrences,
                        anchorDate: readHiddenInputValue('completionTime') || readHiddenInputValue('startDate') || todayKey,
                    }, { source: 'task-detail-time-hub-until' });
                    const refreshed = await __tmResolveTaskForRepeat(getBoundTaskId() || taskId);
                    if (refreshed) {
                        try { root.__tmTaskDetailTask = refreshed; } catch (e) {}
                    }
                    syncMetaChipFaces();
                    syncSerializedSnapshot();
                    hubState.editor = '';
                    render();
                } catch (e) {
                    hint(__tmT("task.endRuleUpdateFailed", { message: e.message }), 'error');
                } finally {
                    setInlinePopoverBusyState(false, popover);
                }
            };
            const openScheduleEditorFromHub = async () => {
                const dateKey = readHiddenInputValue('completionTime') || readHiddenInputValue('startDate') || todayKey;
                const timeKey = getTimeFromSchedules() || '09:00';
                const start = makeDateTime(dateKey, timeKey);
                const end = new Date(start.getTime() + 60 * 60000);
                if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.openScheduleEditor === 'function') {
                    await globalThis.__tmCalendar.openScheduleEditor({
                        taskId: getBoundTaskId() || taskId,
                        title: getTaskTitle(),
                        start: start.toISOString(),
                        end: end.toISOString(),
                        startDate: readHiddenInputValue('startDate'),
                        completionTime: readHiddenInputValue('completionTime'),
                        // Schedule refreshes replace the buttons, but keep this hub mounted.
                        anchorEl: popover,
                        forceNew: true,
                    });
                    await loadHubSchedules(true);
                } else {
                    hint(__tmT("task.calendarModuleIsNotReady"), 'warning');
                }
            };

            document.body.appendChild(popover);
            activeInlinePopover = popover;
            activeInlinePopoverTrigger = trigger;
            setTaskDetailActivePopover(popover);
            try { trigger.classList.add('is-open'); } catch (e) {}
            render();
            try { __tmAnimatePopupIn(popover, { origin: 'top-left', duration: 150 }); } catch (e) {}
            void loadHubSchedules(false);

            on(popover, 'click', async (ev) => {
                const target = ev.target instanceof Element ? ev.target : null;
                if (!target || checkinBusy || inlinePopoverCommitting) return;
                const repeatAction = target.closest('[data-tm-repeat-skip]');
                if (repeatAction) {
                    ev.preventDefault();
                    inlinePopoverCommitting = true;
                    setInlinePopoverBusyState(true, popover);
                    try {
                        const id = getBoundTaskId() || taskId;
                        const patch = await __tmApplyTimeHubRepeatAction(id, repeatAction);
                        if ((getBoundTaskId() || taskId) !== id) return;
                        root.__tmTaskDetailTask = { ...getBoundTask(), ...patch };
                        ['startDate', 'completionTime'].forEach(field => setHiddenInputValue(field, patch[field] || ''));
                        hubState.monthDate = startOfMonth(parseDateKey(patch.completionTime || patch.startDate));
                        hubState.editor = '';
                        syncMetaChipFaces();
                        syncSerializedSnapshot();
                    } catch (error) { hint(error.message, 'error'); }
                    finally {
                        inlinePopoverCommitting = false;
                        setInlinePopoverBusyState(false, popover);
                        if (activeInlinePopover === popover) render();
                    }
                    return;
                }
                const checkinBtn = target.closest('[data-tm-checkin-date]');
                if (checkinBtn) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    if (checkinBtn.disabled) return;
                    checkinBusy = true;
                    setInlinePopoverBusyState(true, popover);
                    try {
                        root.__tmTaskDetailTask = await __tmToggleTaskTimeHubCheckin(getBoundTask(), checkinBtn.getAttribute('data-tm-checkin-date'));
                        syncMetaChipFaces();
                        syncSerializedSnapshot();
                    } catch (error) { hint(__tmT("task.checkInFailed2", { value1: error.message || error }), 'error'); }
                    finally {
                        checkinBusy = false;
                        setInlinePopoverBusyState(false, popover);
                        if (activeInlinePopover === popover) render();
                    }
                    return;
                }
                if (__tmHandleRollupDateClick(ev)) return;
                const monthOpenBtn = target.closest('[data-tm-time-hub-month-open]');
                if (monthOpenBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    hubState.editor = hubState.editor === 'month' ? '' : 'month';
                    render();
                    return;
                }
                const modeButton = target.closest('[data-tm-time-hub-date-mode]');
                if (modeButton) {
                    ev.preventDefault();
                    if (!canSetDateMode() || inlinePopoverCommitting) return;
                    inlinePopoverCommitting = true;
                    render();
                    try {
                        const updated = await window.tmSetTaskDateMode(getBoundTaskId() || taskId, modeButton.getAttribute('data-tm-time-hub-date-mode'));
                        root.__tmTaskDetailTask = { ...getBoundTask(), ...updated };
                        ['startDate', 'completionTime'].forEach(field => setHiddenInputValue(field, updated[field] || ''));
                        hubState.rangeDrag = null;
                        syncMetaChipFaces();
                    } catch (error) { hint(__tmT("task.failedToSwitchDateMode", { message: error.message }), 'error'); }
                    finally { inlinePopoverCommitting = false; render(); }
                    return;
                }
                const selectingUntilFromCalendar = hubState.editor === 'end' && hubState.repeatEndMode === 'date'
                    && !!target.closest('[data-tm-time-hub-date], [data-tm-time-hub-quick-date], [data-tm-time-hub-month]');
                if (!selectingUntilFromCalendar && __tmShouldDismissTaskTimeHubEditor(popover, hubState.editor, target)) {
                    hubState.editor = '';
                    render();
                }
                const closeBtn = target.closest('[data-tm-time-hub-close]');
                if (closeBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    closeInlinePopover(false, 'time-hub-close');
                    return;
                }
                const tabBtn = target.closest('[data-tm-time-hub-tab]');
                if (tabBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    hubState.tab = String(tabBtn.getAttribute('data-tm-time-hub-tab') || 'date').trim() === 'schedule' ? 'schedule' : 'date';
                    hubState.editor = '';
                    render();
                    if (hubState.tab === 'schedule') void loadHubSchedules(false);
                    return;
                }
                const clearBtn = target.closest('[data-tm-time-hub-clear-date]');
                if (clearBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    const field = String(clearBtn.getAttribute('data-tm-time-hub-clear-date') || '').trim();
                    if (field === 'completionTime' && __tmBlockRecurringDueDateClear(getBoundTask())) return;
                    if (field === 'startDate' || field === 'completionTime') await updateDateField(field, '');
                    return;
                }
                const quickDateBtn = target.closest('[data-tm-time-hub-quick-date]');
                if (quickDateBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    if (quickDateBtn.disabled || quickDateBtn.getAttribute('aria-disabled') === 'true') return;
                    const key = __tmNormalizeDateOnly(quickDateBtn.getAttribute('data-tm-time-hub-quick-date') || '');
                    if (key && hubState.editor === 'end' && hubState.repeatEndMode === 'date') {
                        hubState.untilDraft = key;
                        hubState.monthDate = startOfMonth(parseDateKey(key) || new Date());
                        render();
                    } else if (key) await updateDateField(hubState.activeField, key);
                    return;
                }
                const monthStepBtn = target.closest('[data-tm-time-hub-year-step]');
                if (monthStepBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const delta = Number(monthStepBtn.getAttribute('data-tm-time-hub-year-step') || 0);
                    const current = getHubMonthDate();
                    const nextYear = Math.max(1000, Math.min(9999, current.getFullYear() + (delta || 0)));
                    setHubMonthYear(nextYear, { close: false });
                    return;
                }
                const monthPickBtn = target.closest('[data-tm-time-hub-month-pick]');
                if (monthPickBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const monthIndex = Number(monthPickBtn.getAttribute('data-tm-time-hub-month-pick') || 0);
                    if (Number.isFinite(monthIndex) && monthIndex >= 0 && monthIndex <= 11) {
                        const current = getHubMonthDate();
                        setHubMonthDate(new Date(current.getFullYear(), monthIndex, 1, 12, 0, 0, 0));
                    }
                    return;
                }
                const dateCard = target.closest('[data-tm-time-hub-date-card]');
                if (dateCard) {
                    try { ev.preventDefault(); } catch (e) {}
                    const field = String(dateCard.getAttribute('data-tm-time-hub-date-card') || '').trim();
                    if (field === 'startDate' || field === 'completionTime') {
                        hubState.activeField = field;
                        hubState.editor = '';
                        render();
                    }
                    return;
                }
                const monthBtn = target.closest('[data-tm-time-hub-month]');
                if (monthBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const delta = Number(monthBtn.getAttribute('data-tm-time-hub-month') || 0);
                    hubState.monthDate = delta === 0 ? startOfMonth(parseDateKey(todayKey) || new Date()) : shiftMonth(getHubMonthDate(), delta);
                    render();
                    return;
                }
                const dayBtn = target.closest('[data-tm-time-hub-date]');
                if (dayBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    if (suppressNextDayClick) {
                        suppressNextDayClick = false;
                        return;
                    }
                    const key = __tmNormalizeDateOnly(dayBtn.getAttribute('data-tm-time-hub-date') || '');
                    if (key && hubState.editor === 'end' && hubState.repeatEndMode === 'date') {
                        hubState.untilDraft = key;
                        render();
                    } else if (key) await updateDateField(hubState.activeField, key);
                    return;
                }
                const cardBtn = target.closest('[data-tm-time-hub-card]');
                if (cardBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    if (cardBtn.disabled || cardBtn.getAttribute('aria-disabled') === 'true') return;
                    const key = String(cardBtn.getAttribute('data-tm-time-hub-card') || '').trim();
                    if (key === 'reminder') {
                        try {
                            await tmReminder(getBoundTaskId() || taskId);
                        } finally {
                            scheduleReminderButtonStateRefresh();
                            render();
                        }
                        return;
                    }
                    const nextEditor = hubState.editor === key ? '' : key;
                    if (nextEditor === 'end') {
                        const rule = getRepeatRule();
                        hubState.untilDraft = __tmNormalizeDateOnly(rule?.until || '');
                        hubState.repeatEndMode = rule?.maxOccurrences > 0 ? 'count' : (rule?.until ? 'date' : 'never');
                        hubState.repeatEndCountDraft = rule?.maxOccurrences || 1;
                        const untilMonth = parseDateKey(hubState.untilDraft || todayKey);
                        if (untilMonth) hubState.monthDate = startOfMonth(untilMonth);
                    }
                    hubState.editor = nextEditor;
                    render();
                    return;
                }
                const reminderBtn = target.closest('[data-tm-time-hub-reminder-open]');
                if (reminderBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    try {
                        await tmReminder(getBoundTaskId() || taskId);
                    } finally {
                        scheduleReminderButtonStateRefresh();
                        render();
                    }
                    return;
                }
                const repeatBtn = target.closest('[data-tm-time-hub-repeat]');
                if (repeatBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    await applyRepeatType(repeatBtn.getAttribute('data-tm-time-hub-repeat'));
                    return;
                }
                const customRepeatBtn = target.closest('[data-tm-time-hub-repeat-custom]');
                if (customRepeatBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const initialTrigger = customRepeatBtn.getAttribute('data-tm-time-hub-repeat-custom');
                    const result = await window.tmEditTaskRepeatRule?.(getBoundTaskId() || taskId, { task: getBoundTask(), title: __tmT("task.customRepeat"), initialTrigger, customOnly: true });
                    if (result) {
                        const refreshed = await __tmResolveTaskForRepeat(getBoundTaskId() || taskId);
                        if (refreshed) {
                            try { root.__tmTaskDetailTask = refreshed; } catch (e) {}
                        }
                        syncMetaChipFaces();
                        syncSerializedSnapshot();
                        hubState.editor = '';
                        render();
                    }
                    return;
                }
                const endModeBtn = target.closest('[data-tm-time-hub-repeat-end-mode]');
                if (endModeBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const mode = String(endModeBtn.getAttribute('data-tm-time-hub-repeat-end-mode') || '').trim();
                    if (mode === 'never') {
                        await applyRepeatEnd('never');
                    } else {
                        hubState.repeatEndMode = mode === 'count' ? 'count' : 'date';
                        render();
                    }
                    return;
                }
                const untilApplyBtn = target.closest('[data-tm-time-hub-repeat-until-apply]');
                if (untilApplyBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    if (untilApplyBtn.disabled || untilApplyBtn.getAttribute('aria-disabled') === 'true') return;
                    const input = popover.querySelector('[data-tm-time-hub-repeat-until-input]');
                    await applyRepeatEnd('date', input instanceof HTMLInputElement ? input.value : '');
                    return;
                }
                const countApplyBtn = target.closest('[data-tm-time-hub-repeat-count-apply]');
                if (countApplyBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const input = popover.querySelector('[data-tm-time-hub-repeat-count-input]');
                    await applyRepeatEnd('count', input instanceof HTMLInputElement ? input.value : '1');
                    return;
                }
                const addScheduleBtn = target.closest('[data-tm-time-hub-add-schedule]');
                if (addScheduleBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    await openScheduleEditorFromHub();
                    return;
                }
                const toggleSchedulesBtn = target.closest('[data-tm-time-hub-toggle-schedules]');
                if (toggleSchedulesBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    hubState.scheduleExpanded = !hubState.scheduleExpanded;
                    render();
                    return;
                }
                const editScheduleBtn = target.closest('[data-tm-time-hub-edit-schedule]');
                if (editScheduleBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const sid = String(editScheduleBtn.getAttribute('data-tm-time-hub-edit-schedule') || '').trim();
                    if (sid && globalThis.__tmCalendar?.openScheduleEditorById) await globalThis.__tmCalendar.openScheduleEditorById(sid);
                    return;
                }
                const deleteScheduleBtn = target.closest('[data-tm-time-hub-delete-schedule]');
                if (deleteScheduleBtn) {
                    try { ev.preventDefault(); } catch (e) {}
                    const sid = String(deleteScheduleBtn.getAttribute('data-tm-time-hub-delete-schedule') || '').trim();
                    if (sid && globalThis.__tmCalendar?.deleteScheduleById) {
                        await globalThis.__tmCalendar.deleteScheduleById(sid, { closeModal: false });
                        await loadHubSchedules(true);
                    }
                }
            });
            on(popover, 'input', (ev) => {
                const target = ev.target instanceof Element ? ev.target : null;
                const input = target?.closest?.('[data-tm-time-hub-year-input]');
                if (!(input instanceof HTMLInputElement)) return;
                const raw = String(input.value || '').trim();
                if (/^\d{4}$/.test(raw)) {
                    setHubMonthYear(raw, { close: false });
                }
            });
            on(popover, 'focusout', (ev) => {
                const target = ev.target instanceof Element ? ev.target : null;
                const input = target?.closest?.('[data-tm-time-hub-year-input]');
                if (!(input instanceof HTMLInputElement)) return;
                const raw = String(input.value || '').trim();
                if (/^\d{4}$/.test(raw)) return;
                input.value = String(getHubMonthDate().getFullYear());
            });
            popover.__tmRefreshTaskTimeHubRepeat = () => {
                if (!popover.isConnected || hubState.tab !== 'date' || hubState.editor
                    || hubState.rangeDrag || inlinePopoverCommitting
                    || renderedRepeatSignature === getRepeatSignature()) return false;
                render();
                return true;
            };
            popover.__tmDateModeUnsubscribe = __tmBindTaskDateModeUpdates(popover, getBoundTask, updated => {
                root.__tmTaskDetailTask = updated;
                ['startDate', 'completionTime'].forEach(field => setHiddenInputValue(field, updated[field] || ''));
                if (isDateRollup()) hubState.rangeDrag = null;
                syncMetaChipFaces();
                render();
            });
            on(popover, 'pointerdown', (ev) => {
                if (hubState.editor === 'end' || isCheckin() || isDateRollup()) return;
                const target = ev.target instanceof Element ? ev.target : null;
                const dayBtn = target?.closest?.('[data-tm-time-hub-date]');
                if (!(dayBtn instanceof HTMLElement)) return;
                const key = __tmNormalizeDateOnly(dayBtn.getAttribute('data-tm-time-hub-date') || '');
                if (!key) return;
                if (ev.button != null && ev.button !== 0) return;
                hubState.rangeDrag = { anchor: key, current: key, moved: false };
                suppressNextDayClick = false;
                try { dayBtn.setPointerCapture?.(ev.pointerId); } catch (e) {}
            });
            on(popover, 'pointermove', (ev) => {
                if (!hubState.rangeDrag) return;
                const hit = document.elementFromPoint(Number(ev.clientX) || 0, Number(ev.clientY) || 0);
                const dayBtn = hit instanceof Element ? hit.closest('[data-tm-time-hub-date]') : null;
                if (!(dayBtn instanceof HTMLElement)) return;
                const key = __tmNormalizeDateOnly(dayBtn.getAttribute('data-tm-time-hub-date') || '');
                if (!key || key === hubState.rangeDrag.current) return;
                hubState.rangeDrag = {
                    ...hubState.rangeDrag,
                    current: key,
                    moved: key !== hubState.rangeDrag.anchor,
                };
                render();
            });
            on(window, 'pointerup', async () => {
                const drag = hubState.rangeDrag;
                if (!drag) return;
                hubState.rangeDrag = null;
                if (!drag.moved) {
                    suppressNextDayClick = true;
                    try { setTimeout(() => { suppressNextDayClick = false; }, 250); } catch (e) {}
                    await updateDateField(hubState.activeField, drag.anchor);
                    return;
                }
                suppressNextDayClick = true;
                try { setTimeout(() => { suppressNextDayClick = false; }, 250); } catch (e) {}
                await updateDateRange(drag.anchor, drag.current);
            });
            on(popover, 'keydown', async (ev) => {
                const target = ev.target instanceof Element ? ev.target : null;
                if (String(ev.key || '') === 'Enter') {
                    const yearInput = target?.closest?.('[data-tm-time-hub-year-input]');
                    if (yearInput instanceof HTMLInputElement) {
                        try { ev.preventDefault(); } catch (e) {}
                        const raw = String(yearInput.value || '').trim();
                        if (/^\d{4}$/.test(raw)) {
                            setHubMonthYear(raw, { close: false });
                        } else {
                            yearInput.value = String(getHubMonthDate().getFullYear());
                        }
                        return;
                    }
                    const card = target?.closest?.('[data-tm-time-hub-date-card]');
                    if (card) {
                        try { ev.preventDefault(); } catch (e) {}
                        card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
                    }
                }
            });
            on(window, 'tm:calendar-schedule-updated', () => {
                if (activeInlinePopover !== popover) return;
                void loadHubSchedules(true);
            });
        };
        on(document, 'pointerdown', (ev) => {
            if (!(activeInlinePopover instanceof HTMLElement)) return;
            const target = ev?.target;
            if (target instanceof Element && target.closest('.tm-repeat-modal')) return;
            if (target instanceof Node) {
                if (activeInlinePopover.contains(target)) return;
                if (activeInlinePopoverTrigger instanceof HTMLElement && activeInlinePopoverTrigger.contains(target)) return;
            }
            if (inlinePopoverCommitting) {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                try { ev.stopImmediatePropagation(); } catch (e) {}
                return;
            }
            closeInlinePopover(false, 'document-pointerdown');
        }, { capture: true });
        const applyWhiteboardOutlinePanFrame = (drag) => {
            const scroll = drag?.scroll instanceof HTMLElement ? drag.scroll : null;
            if (!(scroll instanceof HTMLElement)) return;
            const dx = Number(drag.latestX || 0) - Number(drag.startX || 0);
            const dy = Number(drag.latestY || 0) - Number(drag.startY || 0);
            scroll.scrollLeft = Math.max(0, Number(drag.scrollLeft || 0) - dx);
            scroll.scrollTop = Math.max(0, Number(drag.scrollTop || 0) - dy);
        };
        on(document, 'pointermove', (ev) => {
            const drag = whiteboardOutlinePanDrag;
            const popover = drag?.popover instanceof HTMLElement ? drag.popover : null;
            const scroll = drag?.scroll instanceof HTMLElement ? drag.scroll : null;
            if (!(popover instanceof HTMLElement) || !(scroll instanceof HTMLElement) || activeInlinePopover !== popover) return;
            if (drag.pointerId != null && ev.pointerId != null && drag.pointerId !== ev.pointerId) return;
            drag.latestX = Number(ev.clientX) || 0;
            drag.latestY = Number(ev.clientY) || 0;
            const dx = drag.latestX - Number(drag.startX || 0);
            const dy = drag.latestY - Number(drag.startY || 0);
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
                if (!drag.moved) {
                    drag.moved = true;
                    scroll.classList.add('is-panning');
                }
            }
            if (!drag.moved) return;
            try { ev.preventDefault(); } catch (e) {}
            try { ev.stopPropagation(); } catch (e) {}
            if (drag.panRaf) return;
            drag.panRaf = requestAnimationFrame(() => {
                drag.panRaf = 0;
                if (whiteboardOutlinePanDrag !== drag) return;
                applyWhiteboardOutlinePanFrame(drag);
            });
        }, { capture: true });
        const finishWhiteboardOutlinePan = (ev) => {
            const drag = whiteboardOutlinePanDrag;
            const scroll = drag?.scroll instanceof HTMLElement ? drag.scroll : null;
            if (!(scroll instanceof HTMLElement)) return;
            if (drag.pointerId != null && ev?.pointerId != null && drag.pointerId !== ev.pointerId) return;
            if (drag.panRaf) {
                try { cancelAnimationFrame(drag.panRaf); } catch (e) {}
                drag.panRaf = 0;
                applyWhiteboardOutlinePanFrame(drag);
            }
            whiteboardOutlinePanDrag = null;
            try { scroll.releasePointerCapture?.(drag.pointerId); } catch (e) {}
            scroll.classList.remove('is-panning');
            if (drag.moved && drag.startNode instanceof HTMLElement) {
                drag.startNode.dataset.tmSuppressNextClick = 'true';
                try { setTimeout(() => { try { delete drag.startNode.dataset.tmSuppressNextClick; } catch (e) {} }, 0); } catch (e) {}
            }
            if (drag.moved) {
                try { ev?.stopPropagation?.(); } catch (e) {}
            }
        };
        on(document, 'pointerup', finishWhiteboardOutlinePan, { capture: true });
        on(document, 'pointercancel', finishWhiteboardOutlinePan, { capture: true });
        on(document, 'keydown', (ev) => {
            if (String(ev?.key || '') !== 'Escape') return;
            if (ev.defaultPrevented) return;
            if (!activeInlinePopover || document.querySelector('.tm-repeat-modal')) return;
            if (inlinePopoverCommitting) {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                return;
            }
            closeInlinePopover(false, 'document-escape');
        }, { capture: true });
        on(window, 'resize', () => {
            if (!activeInlinePopover) return;
            if (activeInlinePopover instanceof HTMLElement
                && activeInlinePopover.classList.contains('tm-task-detail-inline-popover--whiteboard-outline')) {
                refreshWhiteboardOutlinePopover(activeInlinePopover, { closeIfMissing: false, centerCurrent: true });
                return;
            }
            positionInlinePopover();
            if (typeof activeInlinePopover.__tmTaskDetailPositionEditorPanel === 'function') {
                try { activeInlinePopover.__tmTaskDetailPositionEditorPanel(); } catch (e) {}
            }
        });
        on(window, 'scroll', (ev) => {
            if (!activeInlinePopover) return;
            if (inlinePopoverCommitting) return;
            const target = ev?.target;
            if (target instanceof Node && activeInlinePopover.contains(target)) return;
            // Saving check-in history may scroll the host while its layout updates.
            // Match the standalone time hub: keep the calendar open and anchored.
            if (activeInlinePopover.classList.contains('tm-task-time-hub-popover')) {
                positionInlinePopover();
                return;
            }
            closeInlinePopover(false, 'window-scroll');
        }, { capture: true, passive: true });
        const clearSubtaskSaveTimer = (subtaskId) => {
            const key = String(subtaskId || '').trim();
            const timer = subtaskSaveTimers.get(key);
            if (timer) {
                try { clearTimeout(timer); } catch (e) {}
                subtaskSaveTimers.delete(key);
            }
        };
        const syncTaskContentInVisibleViews = (taskLike) => {
            const tid = String(taskLike?.id || '').trim();
            if (!tid) return false;
            try { return !!__tmPatchVisibleTaskContentInDOM(tid, taskLike); } catch (e) { return false; }
        };
        try {
            abortController.signal.addEventListener('abort', () => {
                subtaskSaveTimers.forEach((timer) => {
                    try { clearTimeout(timer); } catch (e) {}
                });
                subtaskSaveTimers.clear();
                subtaskContentSaveDepth = 0;
                try { root.__tmTaskDetailSubtaskContentSaving = false; } catch (e) {}
                try { root.__tmTaskDetailSubtaskContentEditingUntil = 0; } catch (e) {}
            }, { once: true });
        } catch (e) {}
        const saveSubtaskContent = async (textarea, subtaskId, options = {}) => {
            if (!__tmIsTaskTitleEditor(textarea) || textarea.dataset.composing === 'true') return false;
            const currentAttrTaskId = String(textarea.getAttribute('data-tm-detail-subtask-content') || '').trim();
            const tid = String(currentAttrTaskId || subtaskId || '').trim();
            const task = resolveDetailTaskById(tid, { includePending: true, preferPending: true });
            if (!tid || !task) return false;
            const savedValue = String(textarea.dataset.savedValue ?? __tmGetTaskTitleMarkdown(task)).trim();
            const nextValue = String(textarea.value || '').trim();
            const commitKey = `subtask:${tid}:content`;
            if (!nextValue) {
                textarea.value = savedValue;
                syncAutoHeight(textarea, subtaskTextareaMinHeight);
                if (options.showHint !== false) hint(__tmT("task.subtaskContentCannotBeEmpty"), 'warning');
                return false;
            }
            if (nextValue === savedValue || nextValue === __tmGetTaskTitleMarkdown(task)) {
                pendingDetailCommitErrors.delete(commitKey);
                textarea.value = nextValue;
                syncAutoHeight(textarea, subtaskTextareaMinHeight);
                return true;
            }
            if (textarea.dataset.saving === 'true') return false;
            textarea.dataset.saving = 'true';
            setSubtaskContentBusy(true, 1800);
            try {
                const patchContent = globalThis.__tmRequireTaskMutation?.('patchContent');
                if (typeof patchContent !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchcontent"));
                const savePromise = patchContent(tid, nextValue, {
                    background: true,
                    skipInteractionGate: true,
                    defer: false,
                    renderOptimistic: true,
                    source: 'detail-subtask-content-save',
                    reason: 'detail-subtask-content-save',
                    suppressHint: true,
                    onPending: (pendingPromise, op) => {
                        trackDetailCommit(pendingPromise, [commitKey], String(op?.id || '').trim());
                        Promise.resolve(pendingPromise).then(() => {
                            textarea.dataset.savedValue = nextValue;
                        }).catch((error) => {
                            if (options.showHint !== false) hint(__tmT("task.subtaskUpdateFailed", { message: error.message }), 'error');
                        });
                    },
                });
                Promise.resolve(savePromise).catch((e) => {
                    if (options.showHint !== false) hint(__tmT("task.subtaskUpdateFailed", { message: e.message }), 'error');
                });
                try { __tmInvalidateTasksQueryCacheByDocId(task.root_id || task.docId); } catch (e) {}
                textarea.value = nextValue;
                syncAutoHeight(textarea, subtaskTextareaMinHeight);
                return true;
            } catch (e) {
                syncAutoHeight(textarea, subtaskTextareaMinHeight);
                if (options.showHint !== false) hint(__tmT("task.subtaskUpdateFailed", { message: e.message }), 'error');
                return false;
            } finally {
                try { delete textarea.dataset.saving; } catch (e) {}
                setSubtaskContentBusy(false, 420);
            }
        };
        const scheduleSubtaskSave = (textarea, subtaskId) => {
            const tid = String(subtaskId || '').trim();
            if (!tid) return;
            clearSubtaskSaveTimer(tid);
            setSubtaskContentEditingHold(textarea);
            const timer = setTimeout(() => {
                subtaskSaveTimers.delete(tid);
                saveSubtaskContent(textarea, tid, { showHint: false }).catch(() => null);
            }, 700);
            subtaskSaveTimers.set(tid, timer);
        };
        const bindSubtaskContentEditor = (el, subtaskId) => {
            if (!__tmIsTaskTitleEditor(el)) return;
            const tid = String(subtaskId || '').trim();
            if (!tid) return;
            __tmMountTaskTitleEditor(el, resolveDetailTaskById(tid, { includePending: true, preferPending: true }), { signal: abortController.signal });
            if (!el.dataset.savedValue) el.dataset.savedValue = String(el.value || '').trim();
            syncAutoHeight(el, subtaskTextareaMinHeight);
            on(el, 'focus', () => {
                setSubtaskContentEditingHold(el);
            });
            on(el, 'compositionstart', () => {
                try { el.dataset.composing = 'true'; } catch (e) {}
                setSubtaskContentEditingHold(el, 2600);
            });
            on(el, 'compositionend', () => {
                try { delete el.dataset.composing; } catch (e) {}
                syncAutoHeight(el, subtaskTextareaMinHeight);
                setSubtaskContentEditingHold(el);
                if (el.readOnly) return;
                scheduleSubtaskSave(el, tid);
            });
            on(el, 'input', () => {
                syncAutoHeight(el, subtaskTextareaMinHeight);
                setSubtaskContentEditingHold(el);
                if (el.readOnly) return;
                scheduleSubtaskSave(el, tid);
            });
            on(el, 'blur', (event) => {
                if (__tmTaskTitleOwnsFocus(el, event.relatedTarget) || __tmTaskTitleHasOpenPopover(root)) return;
                try { delete el.dataset.composing; } catch (e) {}
                clearSubtaskContentEditingHold(el);
                clearSubtaskSaveTimer(tid);
                if (el.readOnly) return;
                saveSubtaskContent(el, tid, { showHint: false }).catch(() => null);
            });
            on(el, 'keydown', async (ev) => {
                if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && el.dataset.composing !== 'true') {
                    try { ev.preventDefault(); } catch (e) {}
                    clearSubtaskSaveTimer(tid);
                    await saveSubtaskContent(el, tid, { showHint: true });
                    try { el.blur(); } catch (e) {}
                }
            });
        };
        const restoreSubtaskEmptyState = () => {
            const list = root.querySelector('[data-tm-detail-subtasks]');
            if (!(list instanceof HTMLElement)) return;
            const section = list.closest('.tm-task-detail-section--subtasks');
            const hasRealRows = Array.from(list.children).some((el) => el instanceof HTMLElement && el.classList.contains('tm-task-detail-subtask'));
            if (hasRealRows) {
                if (section instanceof HTMLElement) section.classList.remove('tm-task-detail-section--subtasks-empty');
                return;
            }
            list.innerHTML = '';
            if (section instanceof HTMLElement) section.classList.add('tm-task-detail-section--subtasks-empty');
        };
        let subtaskDraftVisibilityRaf = 0;
        let subtaskDraftVisibilityTimer = 0;
        const getSubtaskDraftScrollContainer = () => {
            if (root instanceof HTMLElement) return root;
            const standalone = root.closest?.('.tm-task-detail');
            return standalone instanceof HTMLElement ? standalone : null;
        };
        const ensureSubtaskDraftVisibleOnMobile = () => {
            if (!__tmIsMobileDevice()) return false;
            const input = root.querySelector('[data-tm-detail-subtask-draft-input]');
            const scroller = getSubtaskDraftScrollContainer();
            if (!(input instanceof HTMLTextAreaElement) || !(scroller instanceof HTMLElement) || !input.isConnected) return false;
            try {
                const viewport = window.visualViewport;
                const viewportTop = Number(viewport?.offsetTop) || 0;
                const viewportHeight = Math.max(1, Number(viewport?.height) || window.innerHeight || 0);
                const viewportBottom = viewportTop + viewportHeight;
                const scrollerRect = scroller.getBoundingClientRect();
                const inputRect = input.getBoundingClientRect();
                const visibleTop = Math.max(scrollerRect.top, viewportTop) + 12;
                const visibleBottom = Math.min(scrollerRect.bottom, viewportBottom) - 20;
                let delta = 0;
                if (inputRect.bottom > visibleBottom) delta = inputRect.bottom - visibleBottom;
                else if (inputRect.top < visibleTop) delta = inputRect.top - visibleTop;
                if (Math.abs(delta) < 1) return false;
                const before = Number(scroller.scrollTop || 0);
                const next = Math.max(0, before + delta);
                try { scroller.scrollTo({ top: next, behavior: 'auto' }); } catch (e) { scroller.scrollTop = next; }
                return true;
            } catch (e) {
                return false;
            }
        };
        const cancelSubtaskDraftVisibility = () => {
            try { if (subtaskDraftVisibilityRaf) cancelAnimationFrame(subtaskDraftVisibilityRaf); } catch (e) {}
            try { if (subtaskDraftVisibilityTimer) clearTimeout(subtaskDraftVisibilityTimer); } catch (e) {}
            subtaskDraftVisibilityRaf = 0;
            subtaskDraftVisibilityTimer = 0;
        };
        const scheduleSubtaskDraftVisibility = (options = {}) => {
            if (!__tmIsMobileDevice()) return;
            const opts = (options && typeof options === 'object') ? options : {};
            if (opts.frame !== false && !subtaskDraftVisibilityRaf) {
                try {
                    subtaskDraftVisibilityRaf = requestAnimationFrame(() => {
                        subtaskDraftVisibilityRaf = 0;
                        ensureSubtaskDraftVisibleOnMobile();
                    });
                } catch (e) {}
            }
            try { if (subtaskDraftVisibilityTimer) clearTimeout(subtaskDraftVisibilityTimer); } catch (e) {}
            subtaskDraftVisibilityTimer = setTimeout(() => {
                subtaskDraftVisibilityTimer = 0;
                ensureSubtaskDraftVisibleOnMobile();
            }, Math.max(80, Number(opts.settleMs) || 140));
        };
        if (window.visualViewport?.addEventListener) {
            on(window.visualViewport, 'resize', () => scheduleSubtaskDraftVisibility({ frame: false }), { passive: true });
            on(window.visualViewport, 'scroll', () => scheduleSubtaskDraftVisibility({ frame: false }), { passive: true });
        }
        on(window, 'resize', () => scheduleSubtaskDraftVisibility({ frame: false }), { passive: true });
        try {
            abortController.signal.addEventListener('abort', () => {
                cancelSubtaskDraftVisibility();
            }, { once: true });
        } catch (e) {}
        const bindSubtaskDraftRow = (draftRow) => {
            if (!(draftRow instanceof HTMLElement)) return;
            const input = draftRow.querySelector('[data-tm-detail-subtask-draft-input]');
            const cancelBtn = draftRow.querySelector('[data-tm-detail-subtask-draft-cancel]');
            const saveBtn = draftRow.querySelector('[data-tm-detail-subtask-draft-save]');
            if (!(input instanceof HTMLTextAreaElement)) return;
            const draftOwnerId = () => String(getBoundTaskId() || taskId || '').trim();
            const persistDraft = () => {
                try {
                    __tmSaveTaskDetailSubtaskDraft(draftOwnerId(), input.value, {
                        selectionStart: Number(input.selectionStart || 0),
                        selectionEnd: Number(input.selectionEnd || input.selectionStart || 0),
                    });
                } catch (e) {}
            };
            const removeDraft = (reason = 'manual') => {
                cancelSubtaskDraftVisibility();
                if (reason === 'cancel' || reason === 'escape' || reason === 'submitted' || reason === 'manual') {
                    try { __tmClearTaskDetailSubtaskDraft(draftOwnerId()); } catch (e) {}
                }
                try { draftRow.remove(); } catch (e) {}
                restoreSubtaskEmptyState();
            };
            const submitDraft = () => {
                const taskLines = __tmSplitTaskInputLines(input.value || '');
                if (taskLines.length === 0) {
                    hint(__tmT("task.enterTheSubtaskContent"), 'warning');
                    try { input.focus(); } catch (e) {}
                    return;
                }
                if (draftRow.dataset.saving === 'true') return;
                draftRow.dataset.saving = 'true';
                try { input.readOnly = true; } catch (e) {}
                try { if (saveBtn instanceof HTMLButtonElement) saveBtn.disabled = true; } catch (e) {}
                try { if (cancelBtn instanceof HTMLButtonElement) cancelBtn.disabled = true; } catch (e) {}
                try {
                    const detailScrollSnapshot = captureEmbeddedDetailScroll();
                    const parentForCreate = getBoundTaskId() || taskId;
                    const restoreDetailAfterSubtaskCommit = () => {
                        try { restoreEmbeddedDetailScroll(detailScrollSnapshot, { onlyIfNear: true }); } catch (e) {}
                    };
                    const createSubtask = globalThis.__tmRequireTaskMutation?.('createSubtask');
                    if (typeof createSubtask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyCreatesubtask"));
                    taskLines.forEach((line) => createSubtask(parentForCreate, line, {
                        silent: true,
                        wait: false,
                        skipInteractionGate: true,
                        onQueued: (tempId) => {
                            restoreEmbeddedDetailScroll(detailScrollSnapshot, { onlyIfNear: true });
                        },
                        onError: (err) => {
                            removeDraft('create-error');
                            hint(__tmT("task.failedToCreateSubtask", { value1: err?.message || err || __tmT("plugin.unknownError") }), 'error');
                        },
                        onSuccess: (realId, meta) => {
                            restoreDetailAfterSubtaskCommit(realId, meta);
                        }
                    }));
                    removeDraft('submitted');
                    restoreEmbeddedDetailScroll(detailScrollSnapshot, { onlyIfNear: true });
                    hint(taskLines.length > 1 ? __tmT("task.addedSubtasks", { length: taskLines.length }) : __tmT("task.added2"), 'success');
                } catch (e) {
                    hint(__tmT("task.failedToCreateSubtask2", { message: e.message }), 'error');
                    removeDraft('submit-error');
                }
            };
            syncAutoHeight(input, subtaskTextareaMinHeight);
            on(input, 'input', () => {
                syncAutoHeight(input, subtaskTextareaMinHeight);
                persistDraft();
                scheduleSubtaskDraftVisibility();
            });
            on(input, 'keydown', (ev) => {
                if (ev.key === 'Escape') {
                    try { ev.preventDefault(); } catch (e) {}
                    removeDraft('escape');
                    return;
                }
                if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
                    if (!ev.ctrlKey && !ev.metaKey) return;
                    try { ev.preventDefault(); } catch (e) {}
                    submitDraft();
                }
            });
            on(cancelBtn, 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                removeDraft('cancel');
            });
            on(saveBtn, 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                submitDraft();
            });
        };
        const openInlineSubtaskDraft = (draftOptions = {}) => {
            const draftOpts = (draftOptions && typeof draftOptions === 'object') ? draftOptions : {};
            const list = root.querySelector('[data-tm-detail-subtasks]');
            if (!(list instanceof HTMLElement)) return;
            const existing = list.querySelector('[data-tm-detail-subtask-draft]');
            if (existing instanceof HTMLElement) {
                try {
                    const existingInput = existing.querySelector('[data-tm-detail-subtask-draft-input]');
                    if (existingInput instanceof HTMLTextAreaElement) {
                        if (draftOpts.value != null) existingInput.value = String(draftOpts.value || '');
                        syncAutoHeight(existingInput, subtaskTextareaMinHeight);
                        existingInput.focus();
                        if (Number.isFinite(Number(draftOpts.selectionStart))) {
                            const start = Math.max(0, Number(draftOpts.selectionStart || 0));
                            const end = Math.max(start, Number(draftOpts.selectionEnd ?? start));
                            existingInput.setSelectionRange(start, end);
                        }
                        scheduleSubtaskDraftVisibility();
                    }
                } catch (e) {}
                return;
            }
            const empty = list.querySelector('.tm-task-detail-empty');
            if (empty) {
                try { empty.remove(); } catch (e) {}
            }
            const draftRow = document.createElement('div');
            draftRow.className = 'tm-task-detail-subtask tm-task-detail-subtask--draft';
            draftRow.setAttribute('data-tm-detail-subtask-draft', 'true');
            draftRow.innerHTML = `
                <div class="tm-task-detail-subtask-row">
                    <div class="tm-task-detail-subtask-main">
                        <span class="tm-task-detail-subtask-draft-marker" aria-hidden="true"></span>
                        <textarea class="tm-task-detail-subtask-title" data-tm-detail-subtask-draft-input rows="2" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("task.oneSubtaskPerLineEnterForANewLine")}" enterkeyhint="enter"></textarea>
                    </div>
                    <div class="tm-task-detail-subtask-trailing">
                        <div class="tm-task-detail-subtask-actions">
                            <button type="button" class="bc-btn bc-btn--sm tm-task-detail-subtask-action" data-tm-detail-subtask-draft-save${__tmBuildTooltipAttrs(__tmT("task.createSubtask"), { side: 'bottom' })}>${__tmRenderLucideIcon('check-circle-2')}</button>
                            <button type="button" class="bc-btn bc-btn--sm tm-task-detail-subtask-action" data-tm-detail-subtask-draft-cancel${__tmBuildTooltipAttrs(__tmT("common.cancel"), { side: 'bottom' })}>${__tmRenderLucideIcon('x')}</button>
                        </div>
                    </div>
                </div>
            `;
            list.appendChild(draftRow);
            const section = list.closest('.tm-task-detail-section--subtasks');
            if (section instanceof HTMLElement) section.classList.remove('tm-task-detail-section--subtasks-empty');
            bindSubtaskDraftRow(draftRow);
            try {
                const input = draftRow.querySelector('[data-tm-detail-subtask-draft-input]');
                if (input instanceof HTMLTextAreaElement && draftOpts.value != null) {
                    input.value = String(draftOpts.value || '');
                    syncAutoHeight(input, subtaskTextareaMinHeight);
                }
                if (input instanceof HTMLTextAreaElement && draftOpts.focus !== false) {
                    try {
                        input.focus({ preventScroll: true });
                        if (Number.isFinite(Number(draftOpts.selectionStart))) {
                            const start = Math.max(0, Number(draftOpts.selectionStart || 0));
                            const end = Math.max(start, Number(draftOpts.selectionEnd ?? start));
                            input.setSelectionRange(start, end);
                        }
                    } catch (e) {
                        try { input.focus(); } catch (e2) {}
                    }
                    scheduleSubtaskDraftVisibility();
                }
            } catch (e) {}
            try { __tmBindFloatingTooltips(draftRow); } catch (e) {}
        };
        try { root.__tmTaskDetailOpenInlineSubtaskDraft = openInlineSubtaskDraft; } catch (e) {}
        try {
            const pendingDraftSnapshot = root.__tmPendingSubtaskDraftSnapshot;
            if (pendingDraftSnapshot && typeof pendingDraftSnapshot === 'object') {
                delete root.__tmPendingSubtaskDraftSnapshot;
                __tmRestoreTaskDetailSubtaskDraftSnapshot(root, pendingDraftSnapshot);
            } else {
                const draftOwnerId = String(getBoundTaskId() || taskId || '').trim();
                const persistedDraft = typeof __tmGetTaskDetailSubtaskDraft === 'function'
                    ? __tmGetTaskDetailSubtaskDraft(draftOwnerId)
                    : null;
                if (persistedDraft && String(persistedDraft.value || '').trim()) {
                    __tmRestoreTaskDetailSubtaskDraftSnapshot(root, {
                        taskId: String(__tmResolveTaskDetailRootTaskId(root) || draftOwnerId).trim(),
                        value: String(persistedDraft.value || ''),
                        focused: false,
                        selectionStart: Number(persistedDraft.selectionStart || 0),
                        selectionEnd: Number(persistedDraft.selectionEnd || persistedDraft.selectionStart || 0),
                    });
                }
            }
        } catch (e) {}
        const bindSubtaskEditors = (scope = root) => {
            const host = scope instanceof Element ? scope : root;
            host.querySelectorAll('[data-tm-detail-subtask-content]').forEach((el) => {
                if (!__tmIsTaskTitleEditor(el)) return;
                const tid = String(el.getAttribute('data-tm-detail-subtask-content') || '').trim();
                if (!tid) return;
                bindSubtaskContentEditor(el, tid);
            });
        };
        const syncSubtaskEditorHeights = (scope = root) => {
            const host = scope instanceof Element ? scope : root;
            host.querySelectorAll('[data-tm-detail-subtask-content], [data-tm-detail-subtask-draft-input]').forEach((el) => {
                if (el instanceof HTMLTextAreaElement) syncAutoHeight(el, subtaskTextareaMinHeight);
            });
        };
        const buildSubtaskProjectionSignature = (task) => {
            const showCompletedSubtasks = root.dataset.tmDetailSubtaskReorder === String(task?.id || '').trim() || (typeof __tmShouldShowCompletedSubtasksForTask === 'function'
                ? __tmShouldShowCompletedSubtasksForTask(task?.id)
                : true);
            const children = typeof __tmBuildTaskDetailSubtaskTree === 'function'
                ? __tmBuildTaskDetailSubtaskTree(Array.isArray(task?.children) ? task.children : [], showCompletedSubtasks)
                : (Array.isArray(task?.children) ? task.children : []);
            const parts = [];
            const walk = (items, depth = 0) => {
                (Array.isArray(items) ? items : []).forEach((child) => {
                    const childId = String(child?.id || '').trim();
                    if (!childId) return;
                    parts.push(`${childId}@${depth}`);
                    walk(child?.children, depth + 1);
                });
            };
            walk(children, 0);
            return parts.join('|');
        };
        const readSubtaskDomProjectionSignature = (list) => {
            if (!(list instanceof Element)) return '';
            return Array.from(list.querySelectorAll('[data-tm-detail-subtask-menu]')).map((row) => {
                const childId = String(row.getAttribute('data-tm-detail-subtask-menu') || '').trim();
                const wrapper = row.closest('.tm-task-detail-subtask');
                const depth = wrapper instanceof HTMLElement
                    ? Math.max(0, Number(wrapper.style.getPropertyValue('--tm-task-detail-depth')) || 0)
                    : 0;
                return childId ? `${childId}@${depth}` : '';
            }).filter(Boolean).join('|');
        };
        const getSubtaskProjectionNodeId = (node) => {
            if (!(node instanceof HTMLElement) || !node.classList.contains('tm-task-detail-subtask')) return '';
            const row = node.querySelector(':scope > .tm-task-detail-subtask-row[data-tm-detail-subtask-menu]');
            return String(row?.getAttribute('data-tm-detail-subtask-menu') || '').trim();
        };
        const readSubtaskProjectionNodeSignature = (node) => {
            if (!(node instanceof HTMLElement)) return '';
            return Array.from(node.querySelectorAll('[data-tm-detail-subtask-menu]')).map((row) => {
                const childId = String(row.getAttribute('data-tm-detail-subtask-menu') || '').trim();
                const wrapper = row.closest('.tm-task-detail-subtask');
                const depth = wrapper instanceof HTMLElement
                    ? Math.max(0, Number(wrapper.style.getPropertyValue('--tm-task-detail-depth')) || 0)
                    : 0;
                return childId ? `${childId}@${depth}` : '';
            }).filter(Boolean).join('|');
        };
        const syncSubtaskSectionSummary = (task) => {
            const section = root.querySelector('.tm-task-detail-section--subtasks');
            if (!(section instanceof HTMLElement)) return;
            const children = __tmGetTaskDetailProjectedDirectChildren(task);
            const tools = section.querySelector('.tm-task-detail-section-tools');
            let count = section.querySelector('.tm-task-detail-section-count');
            section.classList.toggle('tm-task-detail-section--subtasks-empty', children.length === 0);
            if (!children.length) {
                try { count?.remove?.(); } catch (e) {}
                syncSubtaskVisibilityToggle(task);
                return;
            }
            if (!(count instanceof HTMLElement) && tools instanceof HTMLElement) {
                count = document.createElement('span');
                count.className = 'tm-task-detail-section-count';
                tools.appendChild(count);
            }
            if (count instanceof HTMLElement) {
                count.setAttribute('data-tm-subtask-count-owner', String(task?.id || '').trim());
                count.textContent = `${children.filter((child) => __tmIsTaskCompletedForProjection(child)
                    || __tmIsTaskCanceled(child)).length}/${children.length}`;
            }
            syncSubtaskVisibilityToggle(task);
        };
        const projectSubtasksInPlace = (affectedTaskIds = [], options = {}) => {
            const rawBoundId = String(__tmResolveTaskDetailRootTaskId(root) || taskId || '').trim();
            const boundId = __tmResolveTaskDetailEffectiveId(rawBoundId) || rawBoundId;
            if (!boundId || !isSessionActive(boundId)) return null;
            const affected = new Set((Array.isArray(affectedTaskIds) ? affectedTaskIds : [affectedTaskIds])
                .map((id) => String(id || '').trim())
                .filter(Boolean));
            const task = __tmGetTaskDetailTaskById(boundId, { includePending: true, preferPending: true });
            if (affected.size > 0) {
                let matched = affected.has(boundId) || affected.has(rawBoundId);
                const visit = (items) => {
                    (Array.isArray(items) ? items : []).some((child) => {
                        const childId = String(child?.id || '').trim();
                        if (childId && affected.has(childId)) {
                            matched = true;
                            return true;
                        }
                        visit(child?.children);
                        return matched;
                    });
                };
                if (!matched && task && typeof task === 'object') visit(task.children);
                if (!matched) return null;
            }
            if (!(task && typeof task === 'object')) {
                return false;
            }
            const list = root.querySelector('[data-tm-detail-subtasks]');
            if (!(list instanceof HTMLElement)) return false;
            if (options.expand && (affected.has(boundId) || affected.has(rawBoundId))) {
                setSectionExpanded(list.closest('.tm-task-detail-section--subtasks'), true);
            }
            const nextSignature = buildSubtaskProjectionSignature(task);
            const currentSignature = readSubtaskDomProjectionSignature(list);
            syncSubtaskSectionSummary(task);
            try { root.__tmTaskDetailTask = task; } catch (e) {}
            if (currentSignature === nextSignature) {
                return true;
            }

            const scrollTop = Number(root.scrollTop || 0);
            const draftRow = list.querySelector(':scope > [data-tm-detail-subtask-draft]');
            const template = document.createElement('template');
            template.innerHTML = __tmBuildTaskDetailSubtasksHtml(task, { showCompletedSubtasks: root.dataset.tmDetailSubtaskReorder === boundId });
            const nextElements = Array.from(template.content.children)
                .filter((node) => node instanceof HTMLElement);
            const nextTaskNodes = nextElements
                .filter((node) => getSubtaskProjectionNodeId(node));
            const currentTaskNodes = Array.from(list.children)
                .filter((node) => getSubtaskProjectionNodeId(node));
            const currentById = new Map(currentTaskNodes.map((node) => [getSubtaskProjectionNodeId(node), node]));
            const desiredNodes = [];
            const insertedNodes = [];

            nextTaskNodes.forEach((nextNode) => {
                const nextId = getSubtaskProjectionNodeId(nextNode);
                const currentNode = currentById.get(nextId);
                if (currentNode && readSubtaskProjectionNodeSignature(currentNode) === readSubtaskProjectionNodeSignature(nextNode)) {
                    desiredNodes.push(currentNode);
                    return;
                }
                desiredNodes.push(nextNode);
                insertedNodes.push(nextNode);
            });

            let cursor = list.firstElementChild;
            desiredNodes.forEach((node) => {
                if (node === cursor) {
                    cursor = cursor.nextElementSibling;
                    return;
                }
                list.insertBefore(node, cursor);
            });
            const desiredSet = new Set(desiredNodes);
            Array.from(list.children).forEach((node) => {
                if (node === draftRow || desiredSet.has(node)) return;
                try { node.remove(); } catch (e) {}
            });
            if (!desiredNodes.length && !draftRow) {
                nextElements
                    .filter((node) => !getSubtaskProjectionNodeId(node))
                    .forEach((node) => list.appendChild(node));
            }
            insertedNodes.forEach((node) => {
                bindSubtaskEditors(node);
                syncSubtaskEditorHeights(node);
                try { __tmBindFloatingTooltips(node); } catch (e) {}
            });
            if (draftRow instanceof HTMLElement) {
                const section = list.closest('.tm-task-detail-section--subtasks');
                if (section instanceof HTMLElement) section.classList.remove('tm-task-detail-section--subtasks-empty');
            }
            try { root.scrollTop = scrollTop; } catch (e) {}
            subtaskReorder.sync();
            return true;
        };
        try { root.__tmTaskDetailProjectSubtasks = projectSubtasksInPlace; } catch (e) {}
        try {
            abortController.signal.addEventListener('abort', () => {
                try {
                    if (root.__tmTaskDetailProjectSubtasks === projectSubtasksInPlace) {
                        delete root.__tmTaskDetailProjectSubtasks;
                    }
                } catch (e) {}
            }, { once: true });
        } catch (e) {}
        try {
            if (typeof ResizeObserver === 'function') {
                let resizeRaf = 0;
                const resizeObserver = new ResizeObserver(() => {
                    try { if (resizeRaf) cancelAnimationFrame(resizeRaf); } catch (e) {}
                    resizeRaf = requestAnimationFrame(() => {
                        resizeRaf = 0;
                        syncSubtaskEditorHeights();
                    });
                });
                resizeObserver.observe(root);
                abortController.signal.addEventListener('abort', () => {
                    try { if (resizeRaf) cancelAnimationFrame(resizeRaf); } catch (e) {}
                    try { resizeObserver.disconnect(); } catch (e) {}
                }, { once: true });
            }
        } catch (e) {}
        const bindCustomFieldEditors = () => {
            root.querySelectorAll('[data-tm-detail-custom-field]').forEach((button) => {
                if (!(button instanceof HTMLButtonElement)) return;
                on(button, 'click', (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    const fieldId = String(button.getAttribute('data-tm-detail-custom-field') || '').trim();
                    const currentTask = getBoundTask();
                    const currentTaskId = String(currentTask?.id || taskId || '').trim();
                    if (!fieldId || !currentTaskId) return;
                    window.tmOpenCustomFieldSelect(currentTaskId, fieldId, ev, button, {
                        refresh: false,
                        anchorEl: button,
                        skipDetailPatch: true,
                        allowMountedInactive: true,
                        // The picker owns its preview; document labels still need the field event.
                        broadcast: true,
                        onAfterSave: () => {}
                    });
                });
            });
        };
        const bindStatusSelect = () => {
            const selectRoot = root.querySelector('[data-tm-detail-status-select]');
            if (!(selectRoot instanceof HTMLElement)) return;
            const hiddenInput = selectRoot.querySelector('[data-tm-detail="status"]');
            const trigger = selectRoot.querySelector('[data-tm-detail-status-trigger]');
            const menu = selectRoot.querySelector('[data-tm-detail-status-menu]');
            const valueWrap = trigger?.querySelector('.tm-task-detail-status-trigger__value');
            if (!(hiddenInput instanceof HTMLInputElement) || !(trigger instanceof HTMLElement) || !(menu instanceof HTMLElement) || !(valueWrap instanceof HTMLElement)) return;
            const optionButtons = Array.from(menu.querySelectorAll('[data-tm-detail-status-option]')).filter((el) => el instanceof HTMLButtonElement);
            if (!optionButtons.length) return;
            const sheetBody = root.closest('.tm-checklist-sheet-body');

            const closeMenu = (reason = '') => {
                try {

                } catch (e) {}
                menu.hidden = true;
                menu.style.display = 'none';
                sheetBody?.classList.remove('tm-task-detail-sheet-body--popup-scroll');
                trigger.setAttribute('aria-expanded', 'false');
            };
            const openMenu = () => {
                try {

                } catch (e) {}
                menu.hidden = false;
                menu.style.display = 'flex';
                sheetBody?.classList.add('tm-task-detail-sheet-body--popup-scroll');
                trigger.setAttribute('aria-expanded', 'true');
            };
            const syncStatusUi = () => {
                let current = String(hiddenInput.value || '').trim();
                let matched = optionButtons.find((btn) => String(btn.getAttribute('data-value') || '').trim() === current) || optionButtons[0];
                if (!matched) return;
                current = String(matched.getAttribute('data-value') || '').trim();
                hiddenInput.value = current;
                const label = String(matched.getAttribute('data-label') || current).trim() || current;
                const color = String(matched.getAttribute('data-color') || '').trim();
                valueWrap.textContent = label;
                try { trigger.setAttribute('style', __tmBuildStatusChipStyle(color)); } catch (e) {}
                optionButtons.forEach((btn) => {
                    const selected = btn === matched;
                    btn.classList.toggle('is-selected', selected);
                    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
                });
            };
            refreshStatusSelectUi = syncStatusUi;

            on(trigger, 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (menu.hidden) openMenu();
                else closeMenu('toggle-trigger');
            });
            on(root, 'pointerdown', (ev) => {
                if (selectRoot.contains(ev.target)) return;
                closeMenu('root-pointerdown');
            });
            on(selectRoot, 'focusout', () => {
                try {
                    requestAnimationFrame(() => {
                        if (!selectRoot.contains(document.activeElement)) closeMenu('focusout');
                    });
                } catch (e) {}
            });
            on(selectRoot, 'keydown', (ev) => {
                if (ev.key !== 'Escape') return;
                try { ev.preventDefault(); } catch (e) {}
                closeMenu('escape');
                try { trigger.focus(); } catch (e) {}
            });
            optionButtons.forEach((btn) => {
                on(btn, 'click', async (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    const nextValue = String(btn.getAttribute('data-value') || '').trim();
                    const prevValue = String(hiddenInput.value || '').trim();
                    hiddenInput.value = nextValue;
                    syncStatusUi();
                    closeMenu('select-option');
                    try { trigger.focus(); } catch (e) {}
                    if (nextValue === prevValue) return;
                    try {

                    } catch (e) {}
                    commitDetailFieldPatch({ customStatus: nextValue }, {
                        source: 'detail-status',
                        reason: 'detail-status',
                        label: __tmT("kernel.status"),
                        onFailure: () => {
                            hiddenInput.value = prevValue;
                            syncStatusUi();
                            try { hint(__tmT("task.statusUpdateFailed2"), 'error'); } catch (e) {}
                        },
                    });
                });
            });
            syncStatusUi();
            closeMenu('init');
        };
        const bindPrioritySelect = () => {
            const selectRoot = root.querySelector('[data-tm-detail-priority-select]');
            if (!(selectRoot instanceof HTMLElement)) return;
            const hiddenInput = selectRoot.querySelector('input[type="hidden"][data-tm-detail="priority"]') || root.querySelector('input[type="hidden"][data-tm-detail="priority"]');
            const trigger = selectRoot.querySelector('[data-tm-detail-priority-trigger]');
            const menu = selectRoot.querySelector('[data-tm-detail-priority-menu]');
            const valueWrap = trigger?.querySelector('.tm-task-detail-priority-trigger__value');
            if (!(hiddenInput instanceof HTMLInputElement) || !(trigger instanceof HTMLElement) || !(menu instanceof HTMLElement) || !(valueWrap instanceof HTMLElement)) return;
            const optionButtons = Array.from(menu.querySelectorAll('[data-tm-detail-priority-option]')).filter((el) => el instanceof HTMLButtonElement);
            if (!optionButtons.length) return;

            const closeMenu = (reason = '') => {
                try {

                } catch (e) {}
                menu.hidden = true;
                menu.style.display = 'none';
                trigger.setAttribute('aria-expanded', 'false');
            };
            const openMenu = () => {
                try {

                } catch (e) {}
                menu.hidden = false;
                menu.style.display = 'flex';
                trigger.setAttribute('aria-expanded', 'true');
            };
            const syncPriorityUi = () => {
                let current = String(hiddenInput.value || '').trim();
                let matched = optionButtons.find((btn) => String(btn.getAttribute('data-value') || '').trim() === current) || optionButtons[0];
                if (!matched) return;
                current = String(matched.getAttribute('data-value') || '').trim();
                hiddenInput.value = current;
                valueWrap.innerHTML = __tmRenderPriorityJira(current || 'none', false);
                try { trigger.setAttribute('style', __tmBuildPriorityChipStyle(current || 'none')); } catch (e) {}
                optionButtons.forEach((btn) => {
                    const selected = btn === matched;
                    btn.classList.toggle('is-selected', selected);
                    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
                });
            };
            refreshPrioritySelectUi = syncPriorityUi;

            on(trigger, 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (menu.hidden) openMenu();
                else closeMenu('toggle-trigger');
            });
            on(root, 'pointerdown', (ev) => {
                if (selectRoot.contains(ev.target)) return;
                closeMenu('root-pointerdown');
            });
            on(selectRoot, 'focusout', () => {
                try {
                    requestAnimationFrame(() => {
                        if (!selectRoot.contains(document.activeElement)) closeMenu('focusout');
                    });
                } catch (e) {}
            });
            on(selectRoot, 'keydown', (ev) => {
                if (ev.key !== 'Escape') return;
                try { ev.preventDefault(); } catch (e) {}
                closeMenu('escape');
                try { trigger.focus(); } catch (e) {}
            });
            optionButtons.forEach((btn) => {
                on(btn, 'click', async (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    const nextValue = String(btn.getAttribute('data-value') || '').trim();
                    const prevValue = String(hiddenInput.value || '').trim();
                    hiddenInput.value = nextValue;
                    syncPriorityUi();
                    closeMenu('select-option');
                    if (nextValue === prevValue) return;
                    try {

                    } catch (e) {}
                    commitDetailFieldPatch({ priority: nextValue }, {
                        source: 'detail-priority',
                        reason: 'detail-priority',
                        label: __tmT("kernel.importance"),
                        onFailure: () => {
                            hiddenInput.value = prevValue;
                            syncPriorityUi();
                            try { hint(__tmT("task.priorityUpdateFailed"), 'error'); } catch (e) {}
                        },
                    });
                });
            });
            syncPriorityUi();
            closeMenu('init');
        };
        const FOCUS_RECORDS_INITIAL_LOOKBACK_DAYS = 365;
        const FOCUS_RECORDS_MAX_LOOKBACK_DAYS = 3650;
        const FOCUS_RECORDS_EXTEND_FACTOR = 4;
        const setFocusRecordsLoading = (popover, text) => {
            const body = popover?.querySelector?.('[data-tm-focus-records-body]');
            if (!(body instanceof HTMLElement)) return;
            body.innerHTML = `<div class="tm-focus-records-loading">${esc(text)}</div>`;
            positionInlinePopover();
        };
        const setFocusRecordsError = (popover, message) => {
            const body = popover?.querySelector?.('[data-tm-focus-records-body]');
            if (!(body instanceof HTMLElement)) return;
            body.innerHTML = `<div class="tm-focus-records-empty">${esc(message)}<button type="button" class="tm-focus-records-retry" data-tm-focus-records-retry>${__tmT("common.retry")}</button></div>`;
            positionInlinePopover();
        };
        const renderFocusRecords = (popover, data, rows, targetSec) => {
            const summary = popover?.querySelector?.('[data-tm-focus-records-summary]');
            const body = popover?.querySelector?.('[data-tm-focus-records-body]');
            if (!(body instanceof HTMLElement)) return;
            const totalSec = Math.max(0, Number(data?.totals?.focusSec) || rows.reduce((sum, row) => sum + row.focusSec, 0));
            if (summary instanceof HTMLElement) {
                summary.hidden = rows.length === 0;
                summary.textContent = rows.length ? __tmT("task.days4", { length: rows.length, value2: __tmFormatTaskDetailFocusDuration(totalSec) }) : '';
            }
            body.innerHTML = __tmRenderTaskDetailFocusRecordRows(rows);
            if (targetSec > 5 && totalSec + 5 < targetSec) {
                const note = document.createElement('div');
                note.className = 'tm-focus-records-note';
                note.textContent = __tmT("task.olderRecordsAreOutsideTheCurrentTimeRange");
                body.appendChild(note);
            }
            positionInlinePopover();
        };
        const loadFocusRecords = async (popover, tid, targetSec) => {
            const token = {};
            popover.__tmFocusRecordsToken = token;
            let lookbackDays = FOCUS_RECORDS_INITIAL_LOOKBACK_DAYS;
            while (activeInlinePopover === popover && popover.__tmFocusRecordsToken === token) {
                setFocusRecordsLoading(popover, lookbackDays > FOCUS_RECORDS_INITIAL_LOOKBACK_DAYS ? __tmT("task.loadingEarlierFocusRecords") : __tmT("task.loadingFocusRecords"));
                let gateway = null;
                try {
                    gateway = await __tmCallTaskHorizonKernelRpc('taskHorizonQueryFocusStatistics', {
                        from: new Date(Date.now() - lookbackDays * 86400000).toISOString(),
                        to: new Date().toISOString(),
                        bucket: 'day',
                        groupBy: 'task',
                        taskIDs: [tid],
                        dropEmptyBuckets: true,
                        deadlineAt: Date.now() + 8000,
                    });
                } catch (e) {
                    if (activeInlinePopover !== popover || popover.__tmFocusRecordsToken !== token) return;
                    setFocusRecordsError(popover, __tmT("task.failedToLoadFocusRecords"));
                    return;
                }
                if (activeInlinePopover !== popover || popover.__tmFocusRecordsToken !== token) return;
                if (!gateway?.available) {
                    setFocusRecordsError(popover, __tmT("task.pomodoroStatisticsAreTemporarilyUnavailable"));
                    return;
                }
                const data = gateway.data || {};
                const rows = __tmBuildTaskDetailFocusRecordRows(data?.totals?.buckets);
                const totalSec = Math.max(0, Number(data?.totals?.focusSec) || 0);
                if (totalSec + 5 >= targetSec || lookbackDays >= FOCUS_RECORDS_MAX_LOOKBACK_DAYS) {
                    renderFocusRecords(popover, data, rows, targetSec);
                    return;
                }
                lookbackDays = Math.min(FOCUS_RECORDS_MAX_LOOKBACK_DAYS, lookbackDays * FOCUS_RECORDS_EXTEND_FACTOR);
            }
        };
        const openFocusRecordsPopover = (trigger, tid) => {
            if (!(trigger instanceof HTMLElement) || !tid) return;
            if (!__tmIsTaskDetailFocusStatisticsAvailable()) {
                try { hint(__tmT("task.pomodoroStatisticsAreTemporarilyUnavailable2"), 'warning'); } catch (e) {}
                return;
            }
            if (activeInlinePopover && activeInlinePopoverTrigger === trigger) {
                closeInlinePopover(false, 'toggle-focus-records');
                return;
            }
            closeInlinePopover(false, 'replace-before-focus-records');
            const targetSec = Math.max(0, Number(trigger.getAttribute('data-tm-detail-focus-records-target')) || 0);
            const popover = document.createElement('div');
            popover.className = 'tm-task-detail-inline-popover tm-task-detail-inline-popover--focus-records';
            popover.setAttribute('role', 'dialog');
            popover.setAttribute('aria-label', __tmT("task.focusRecords"));
            popover.innerHTML = `
                <div class="tm-focus-records-head">
                    <div class="tm-focus-records-head-main">
                        <span class="tm-focus-records-title">${__tmT("task.focusRecords")}</span>
                        <span class="tm-focus-records-summary" data-tm-focus-records-summary hidden></span>
                    </div>
                    <button type="button" class="tm-focus-records-close" data-tm-focus-records-close aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.offfocusRecords")}">&times;</button>
                </div>
                <div class="tm-focus-records-body" data-tm-focus-records-body>
                    <div class="tm-focus-records-loading">${__tmT("task.loadingFocusRecords")}</div>
                </div>
            `;
            document.body.appendChild(popover);
            activeInlinePopover = popover;
            activeInlinePopoverTrigger = trigger;
            setTaskDetailActivePopover(popover);
            try { trigger.classList.add('is-open'); } catch (e) {}
            try { trigger.setAttribute('aria-expanded', 'true'); } catch (e) {}
            positionInlinePopover();
            try { __tmAnimatePopupIn(popover, { origin: 'top-left', duration: 150 }); } catch (e) {}
            popover.__tmInlinePopoverDispose = () => {
                popover.__tmFocusRecordsToken = null;
            };
            on(popover, 'click', (ev) => {
                const target = ev.target instanceof Element ? ev.target : null;
                if (!target) return;
                if (target.closest('[data-tm-focus-records-close]')) {
                    try { ev.preventDefault(); } catch (e) {}
                    closeInlinePopover(false, 'focus-records-close');
                    return;
                }
                if (target.closest('[data-tm-focus-records-retry]')) {
                    try { ev.preventDefault(); } catch (e) {}
                    void loadFocusRecords(popover, tid, targetSec);
                }
            });
            void loadFocusRecords(popover, tid, targetSec);
        };
        root.__tmTaskDetailCloseFocusRecordsPopover = () => {
            if (activeInlinePopover instanceof HTMLElement
                && activeInlinePopover.classList.contains('tm-task-detail-inline-popover--focus-records')) {
                closeInlinePopover(true, 'focus-stats-refresh');
            }
        };
        const bindCoreMetaControls = () => {
            on(root.querySelector('[data-tm-detail-time-hub-trigger]'), 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                openTaskTimeHubPopover(ev.currentTarget, { activeField: 'completionTime' });
            });
            root.querySelectorAll('[data-tm-detail-date-trigger]').forEach((btn) => {
                if (!(btn instanceof HTMLButtonElement)) return;
                on(btn, 'click', (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    const field = String(btn.getAttribute('data-tm-detail-date-trigger') || '').trim();
                    if (!field) return;
                    openTaskTimeHubPopover(btn, { activeField: field === 'startDate' ? 'startDate' : 'completionTime' });
                });
            });
            on(root, 'click', (ev) => {
                const trigger = ev.target instanceof Element
                    ? ev.target.closest('[data-tm-detail-complete-at-trigger]')
                    : null;
                if (!(trigger instanceof HTMLElement) || !root.contains(trigger)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (typeof window.tmEditTaskCompleteAt === 'function') {
                    window.tmEditTaskCompleteAt(getBoundTaskId() || taskId, trigger);
                }
            });
            on(root.querySelector('[data-tm-detail-focus-summary-trigger]'), 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                openInlinePopover(ev.currentTarget, {
                    mode: 'focus-summary',
                    title: __tmT("quickbar.durationPomodoro"),
                    value: readHiddenInputValue('duration'),
                    durationSource: __tmGetTaskDurationSource(getBoundTask()),
                    tomatoEstimateValue: readHiddenInputValue('tomatoEstimateCount'),
                    actualTomatoValue: __tmGetTaskTomatoCount(getBoundTask()),
                    spentValue: __tmGetTaskSpentDisplay(getBoundTask()),
                    onCommit: async (nextValue) => {
                        const nextPatch = (nextValue && typeof nextValue === 'object') ? nextValue : {};
                        const prevDuration = readHiddenInputValue('duration');
                        const prevTomatoEstimateCount = readHiddenInputValue('tomatoEstimateCount');
                        setHiddenInputValue('duration', String(nextPatch.duration || '').trim());
                        setHiddenInputValue('tomatoEstimateCount', __tmNormalizeTomatoCountValue(nextPatch.tomatoEstimateCount || ''));
                        syncMetaChipFaces();
                        commitDetailFieldPatch(nextPatch, {
                            source: 'detail-focus-summary',
                            reason: 'detail-focus-summary',
                            label: __tmT("quickbar.durationPomodoro"),
                            onFailure: () => {
                                setHiddenInputValue('duration', prevDuration);
                                setHiddenInputValue('tomatoEstimateCount', prevTomatoEstimateCount);
                                syncMetaChipFaces();
                            },
                        });
                        return true;
                    }
                });
            });
            on(root.querySelector('[data-tm-detail-reminder-toggle]'), 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                try {
                    await tmReminder(getBoundTaskId() || taskId);
                } finally {
                    scheduleReminderButtonStateRefresh();
                }
            });
            on(root.querySelector('[data-tm-detail-pinned-toggle]'), 'click', async (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const prevValue = readPinnedValue() ? '1' : '';
                const nextValue = prevValue ? '' : '1';
                setHiddenInputValue('pinned', nextValue);
                syncMetaChipFaces();
                commitDetailFieldPatch({ pinned: nextValue }, {
                    source: 'detail-pinned',
                    reason: 'detail-pinned',
                    label: __tmT("task.pinned2"),
                    onFailure: () => {
                        setHiddenInputValue('pinned', prevValue);
                        syncMetaChipFaces();
                        try { hint(__tmT("task.failedToUpdateThePinState"), 'error'); } catch (e) {}
                    },
                });
            });
            on(root, 'click', async (ev) => {
                const target = ev.target instanceof Element
                    ? ev.target.closest('[data-tm-detail-toggle-completed-subtasks]')
                    : null;
                if (!(target instanceof HTMLElement) || !root.contains(target)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const tid = getBoundTaskId() || taskId;
                const showCompletedSubtasks = typeof __tmShouldShowCompletedSubtasksForTask === 'function'
                    ? __tmShouldShowCompletedSubtasksForTask(tid)
                    : true;
                await window.tmToggleTaskDetailCompletedSubtasks?.(tid, !showCompletedSubtasks);
            });
            on(root, 'click', async (ev) => {
                const target = ev.target instanceof Element
                    ? ev.target.closest('[data-tm-detail-open-child]')
                    : null;
                if (!(target instanceof HTMLElement) || !root.contains(target)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const attrId = String(target.getAttribute('data-tm-detail-open-child') || '').trim();
                const nextId = __tmResolveTaskDetailEffectiveId(attrId) || attrId;
                if (!nextId) return;
                await refreshBoundDetail(nextId);
            });
            on(root, 'contextmenu', (ev) => {
                const row = ev.target instanceof Element
                    ? ev.target.closest('[data-tm-detail-subtask-menu]')
                    : null;
                if (!(row instanceof HTMLElement) || !root.contains(row)) return;
                const attrId = String(row.getAttribute('data-tm-detail-subtask-menu') || '').trim();
                const subtaskId = __tmResolveTaskDetailEffectiveId(attrId) || attrId;
                if (!subtaskId) return;
                try { tmShowTaskContextMenu(ev, subtaskId); } catch (e) {}
            });
            on(root, 'click', async (ev) => {
                    const more = ev.target instanceof Element ? ev.target.closest('[data-tm-repeat-history-more]') : null;
                    if (more && root.contains(more)) {
                        ev.preventDefault(); ev.stopPropagation();
                        if (more.disabled) return;
                        more.disabled = true;
                        try {
                            const current = await __tmResolveTaskForRepeat(getBoundTaskId() || taskId);
                            if (current) {
                                more.insertAdjacentHTML('beforebegin', __tmBuildTaskRepeatHistorySectionHtml(current, { offset: Number(more.dataset.tmRepeatHistoryMore), itemsOnly: true }));
                                more.remove();
                            }
                        } catch (error) { hint(__tmT("task.failedToLoadRecords", { value1: error?.message || error }), 'warning'); }
                        finally { more.disabled = false; }
                        return;
                    }
                    const btn = ev.target instanceof Element ? ev.target.closest('[data-tm-detail-repeat-history-delete]') : null;
                    if (!(btn instanceof HTMLButtonElement) || !root.contains(btn)) return;
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    const entryId = String(btn.getAttribute('data-tm-detail-repeat-history-delete') || '').trim();
                    const ownerId = getBoundTaskId() || taskId;
                    if (!entryId || !ownerId) return;
                    const ok = await showConfirm(__tmT("task.deleteRepeatRecords"), __tmT("task.deleteOnlyThisHistoryEntryWithoutRevertingTheCurrent"));
                    if (!ok || ownerId !== (getBoundTaskId() || taskId)) return;
                    try {
                        const deleted = await __tmDeleteTaskRepeatHistoryEntry(ownerId, entryId, { source: 'detail-repeat-history-delete' });
                        if (!deleted) throw new Error(__tmT('task.theRepeatRecordNoLongerExists'));
                        const refreshedTask = await __tmResolveTaskForRepeat(ownerId);
                        if (ownerId !== (getBoundTaskId() || taskId)) return;
                        if (refreshedTask) {
                            try { root.__tmTaskDetailTask = refreshedTask; } catch (e) {}
                        }
                        await refreshBoundDetail(ownerId);
                        try { hint(__tmT("task.recurringRecordDeleted"), 'success'); } catch (e) {}
                    } catch (e) {
                        try { hint(__tmT("task.deleteFailed3", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                    }
            });
            root.querySelectorAll('[data-tm-detail-checkin-toggle]').forEach((btn) => {
                if (!(btn instanceof HTMLButtonElement)) return;
                on(btn, 'click', async (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    const dateKey = String(btn.getAttribute('data-tm-detail-checkin-toggle') || '').trim();
                    if (!dateKey || typeof window.tmSetTaskCheckin !== 'function') return;
                    try {
                        await window.tmSetTaskCheckin(getBoundTaskId() || taskId, dateKey, false, { source: 'detail-checkin-undo' });
                        refreshBoundDetail(getBoundTaskId() || taskId);
                        try { hint(__tmT("task.checkInForThatDayCancelled"), 'success'); } catch (e) {}
                    } catch (e) {
                        try { hint(__tmT("task.failedToCancelTheCheckIn", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                    }
                });
            });
            on(root.querySelector('[data-tm-detail="create-subtask"]'), 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                openInlineSubtaskDraft();
            });
            let attachmentActionPending = false;
            let attachmentDragDepth = 0;
            const setAttachmentDropActive = (active) => {
                const section = getAttachmentSection();
                if (section instanceof HTMLElement) section.classList.toggle('tm-task-detail-attachment-dropzone--dragover', !!active);
            };
            const clearAttachmentDropActive = () => {
                attachmentDragDepth = 0;
                setAttachmentDropActive(false);
            };
            on(root, 'dragenter', (ev) => {
                const section = getAttachmentSection();
                const dropZone = ev.target instanceof Element ? ev.target.closest('[data-tm-detail-attachment-section]') : null;
                if (!(section instanceof HTMLElement) || dropZone !== section) return;
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                attachmentDragDepth += 1;
                setAttachmentDropActive(true);
            });
            on(root, 'dragover', (ev) => {
                const section = getAttachmentSection();
                const dropZone = ev.target instanceof Element ? ev.target.closest('[data-tm-detail-attachment-section]') : null;
                if (!(section instanceof HTMLElement) || dropZone !== section) return;
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                try { if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy'; } catch (e) {}
                setAttachmentDropActive(true);
            });
            on(root, 'dragleave', (ev) => {
                const section = getAttachmentSection();
                const dropZone = ev.target instanceof Element ? ev.target.closest('[data-tm-detail-attachment-section]') : null;
                if (!(section instanceof HTMLElement) || dropZone !== section) return;
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                attachmentDragDepth = Math.max(0, attachmentDragDepth - 1);
                if (!attachmentDragDepth) setAttachmentDropActive(false);
            });
            on(root, 'dragend', () => {
                clearAttachmentDropActive();
            });
            let attachmentPasteContextAt = 0;
            const markAttachmentPasteContext = () => {
                attachmentPasteContextAt = Date.now();
            };
            const isAttachmentPasteContextActive = (ev) => {
                if (ev?.__tmTaskDetailAttachmentPasteHandled === true) return false;
                if (!isSessionActive()) return false;
                const target = ev?.target instanceof Element ? ev.target : null;
                if (target && root.contains(target)) return true;
                const active = document.activeElement instanceof Element ? document.activeElement : null;
                if (active && root.contains(active)) return true;
                try {
                    if (root.matches?.(':hover')) return true;
                } catch (e) {}
                return Date.now() - attachmentPasteContextAt < 8000;
            };
            const handleDetailAttachmentPaste = async (ev) => {
                // 备注、标题等文本输入获得焦点时，粘贴应写入输入框，而不是被当作附件导入。
                if (__tmIsTaskDetailTextPasteTarget(ev?.target)) return;
                if (!isAttachmentPasteContextActive(ev)) return;
                const clipboardData = ev?.clipboardData || null;
                if (!clipboardData) return;
                const clipboardFiles = __tmBuildTaskAttachmentClipboardFiles(clipboardData);
                const text = clipboardFiles.length ? '' : String(clipboardData.getData?.('text/plain') || '').trim();
                const textLooksImportable = !clipboardFiles.length && (
                    __tmParseTaskAttachmentAssetPathsFromText(text).length > 0
                    || __tmParseTaskAttachmentLocalPathsFromText(text).length > 0
                    || __tmParseTaskAttachmentBlockIdsFromText(text).length > 0
                );
                if (!clipboardFiles.length && !textLooksImportable) return;
                try { ev.__tmTaskDetailAttachmentPasteHandled = true; } catch (e) {}
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (attachmentActionPending) return;
                const task = getBoundTask();
                if (!task?.id) return;
                try {
                    attachmentActionPending = true;
                    const resolvedPaths = clipboardFiles.length
                        ? await __tmUploadTaskAttachmentFiles(clipboardFiles, { assetsDirPath: '/assets/' })
                        : await __tmResolveTaskAttachmentTextItems(text);
                    if (!resolvedPaths.length) return;
                    const latestPaths = getCurrentAttachmentPaths(task);
                    const nextPaths = __tmNormalizeTaskAttachmentPaths(latestPaths.concat(resolvedPaths));
                    if (JSON.stringify(nextPaths) === JSON.stringify(latestPaths)) {
                        try { hint(__tmT("task.theClipboardContentIsAlreadyInThisTaskS"), 'warning'); } catch (e) {}
                        return;
                    }
                    await __tmUpdateTaskAttachmentsField(task.id, nextPaths, { source: 'detail-attachment-paste' });
                    syncAttachmentSectionPaths(task, nextPaths);
                    try { hint(__tmT("task.addedAttachmentS", { length: nextPaths.length - latestPaths.length }), 'success'); } catch (e) {}
                } catch (e) {
                    try { hint(__tmT("task.failedToAddAttachmentsFromTheClipboard", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                } finally {
                    attachmentActionPending = false;
                }
            };
            on(document, 'pointerdown', (ev) => {
                const target = ev?.target instanceof Element ? ev.target : null;
                if (target && root.contains(target)) markAttachmentPasteContext();
                else attachmentPasteContextAt = 0;
            }, { capture: true });
            on(root, 'focusin', markAttachmentPasteContext);
            on(root, 'mouseenter', markAttachmentPasteContext);
            on(root, 'paste', handleDetailAttachmentPaste);
            on(document, 'paste', handleDetailAttachmentPaste, { capture: true });
            on(root, 'drop', async (ev) => {
                const section = getAttachmentSection();
                const dropZone = ev.target instanceof Element ? ev.target.closest('[data-tm-detail-attachment-section]') : null;
                if (!(section instanceof HTMLElement) || dropZone !== section) return;
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                clearAttachmentDropActive();
                if (attachmentActionPending) return;
                const task = getBoundTask();
                if (!task?.id) return;
                try {
                    attachmentActionPending = true;
                    const uploadedPaths = await __tmUploadTaskAttachmentFiles(ev?.dataTransfer, { assetsDirPath: '/assets/' });
                    if (!uploadedPaths.length) return;
                    const latestPaths = getCurrentAttachmentPaths(task);
                    const nextPaths = __tmNormalizeTaskAttachmentPaths(latestPaths.concat(uploadedPaths));
                    if (JSON.stringify(nextPaths) === JSON.stringify(latestPaths)) return;
                    await __tmUpdateTaskAttachmentsField(task.id, nextPaths, { source: 'detail-attachment-drop' });
                    syncAttachmentSectionPaths(task, nextPaths);
                    try { hint(__tmT("task.addedAttachmentS", { length: nextPaths.length - latestPaths.length }), 'success'); } catch (e) {}
                } catch (e) {
                    try { hint(__tmT("task.failedToAddAttachmentsByDragDrop", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                } finally {
                    attachmentActionPending = false;
                }
            });
            on(root, 'contextmenu', (ev) => {
                const target = ev.target instanceof Element
                    ? ev.target.closest('[data-tm-detail-attachment-context]')
                    : null;
                if (!(target instanceof HTMLElement) || !root.contains(target)) return;
                const path = String(target.getAttribute('data-tm-detail-attachment-context') || '').trim();
                if (!path) return;
                try { __tmShowTaskAttachmentContextMenu(ev, path); } catch (e) {}
            });
            on(root, 'click', async (ev) => {
                const target = ev.target instanceof Element
                    ? ev.target.closest('[data-tm-detail-attachment-add], [data-tm-detail-attachment-open], [data-tm-detail-attachment-toggle], [data-tm-detail-attachment-remove], [data-tm-detail-attachment-move]')
                    : null;
                if (!(target instanceof HTMLElement) || !root.contains(target)) return;
                const task = getBoundTask();
                if (!task?.id) return;
                if (target.hasAttribute('data-tm-detail-attachment-open')) {
                    __tmOpenAssetPath(String(target.getAttribute('data-tm-detail-attachment-open') || '').trim(), ev, {
                        galleryPaths: getCurrentAttachmentPaths(task),
                    });
                    return;
                }
                if (target.hasAttribute('data-tm-detail-attachment-toggle')) {
                    const section = getAttachmentSection();
                    const expanded = section?.dataset?.tmExpanded === 'true';
                    setAttachmentSectionExpanded(!expanded);
                    return;
                }
                if (attachmentActionPending) return;
                const currentPaths = getCurrentAttachmentPaths(task);
                if (target.hasAttribute('data-tm-detail-attachment-add')) {
                    try {
                        attachmentActionPending = true;
                        const pickedPaths = await __tmOpenTaskAttachmentPicker({
                            existingPaths: currentPaths,
                            documentTitle: API.getTaskTitlePresentation(task.markdown || task.content || '', task.content || '').text,
                            parentDocId: task.root_id || task.docId || task.rootId || '',
                            onCreateDocument: async (draft) => {
                                const result = await __tmCreateTaskAttachmentDocument(task.id, draft);
                                if (getBoundTask()?.id === task.id) syncAttachmentSectionPaths(task, result.paths);
                                return result;
                            },
                        });
                        if (!Array.isArray(pickedPaths) || !pickedPaths.length) return;
                        const nextPaths = __tmNormalizeTaskAttachmentPaths(currentPaths.concat(pickedPaths));
                        if (JSON.stringify(nextPaths) === JSON.stringify(currentPaths)) return;
                        await __tmUpdateTaskAttachmentsField(task.id, nextPaths, { source: 'detail-attachment-add' });
                        syncAttachmentSectionPaths(task, nextPaths);
                        try { hint(__tmT("task.addedAttachmentS", { length: nextPaths.length - currentPaths.length }), 'success'); } catch (e) {}
                    } catch (e) {
                        try { hint(__tmT("task.failedToAddAttachments", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                    } finally {
                        attachmentActionPending = false;
                    }
                    return;
                }
                const index = __tmResolveTaskDetailAttachmentActionIndex(target, currentPaths);
                if (index < 0) return;
                if (target.hasAttribute('data-tm-detail-attachment-remove')) {
                    try {
                        attachmentActionPending = true;
                        const nextPaths = currentPaths.slice();
                        nextPaths.splice(index, 1);
                        await __tmUpdateTaskAttachmentsField(task.id, nextPaths, { source: 'detail-attachment-remove' });
                        syncAttachmentSectionPaths(task, nextPaths);
                        try { hint(__tmT("task.attachmentRemoved"), 'success'); } catch (e) {}
                    } catch (e) {
                        try { hint(__tmT("task.failedToRemoveTheAttachment", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                    } finally {
                        attachmentActionPending = false;
                    }
                    return;
                }
                if (target.hasAttribute('data-tm-detail-attachment-move')) {
                    try {
                        attachmentActionPending = true;
                        const offset = Number(target.getAttribute('data-tm-detail-attachment-move') || 0);
                        const nextIndex = index + offset;
                        if (!Number.isInteger(offset) || nextIndex < 0 || nextIndex >= currentPaths.length) return;
                        const nextPaths = currentPaths.slice();
                        const [moved] = nextPaths.splice(index, 1);
                        nextPaths.splice(nextIndex, 0, moved);
                        await __tmUpdateTaskAttachmentsField(task.id, nextPaths, { source: 'detail-attachment-move' });
                        syncAttachmentSectionPaths(task, nextPaths);
                    } catch (e) {
                        try { hint(__tmT("task.failedToSortAttachments", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                    } finally {
                        attachmentActionPending = false;
                    }
                }
            });
            on(root, 'click', (ev) => {
                const trigger = ev.target instanceof Element
                    ? ev.target.closest('[data-tm-detail-focus-records]')
                    : null;
                if (!(trigger instanceof HTMLElement) || !root.contains(trigger)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const tid = String(trigger.getAttribute('data-tm-detail-focus-records') || '').trim();
                if (!tid) return;
                openFocusRecordsPopover(trigger, tid);
            });
        };
        syncMetaChipFaces();
        void refreshReminderButtonState();
        void refreshTimeHubScheduleSummary();
        const titleTextarea = root.querySelector('[data-tm-detail="content"]');
        if (__tmIsTaskTitleEditor(titleTextarea)) {
            syncAutoHeight(titleTextarea, 36);
            on(titleTextarea, 'compositionstart', () => {
                try { titleTextarea.dataset.composing = 'true'; } catch (e) {}
            });
            on(titleTextarea, 'compositionend', () => {
                try { delete titleTextarea.dataset.composing; } catch (e) {}
                syncAutoHeight(titleTextarea, 36);
                if (titleTextarea.readOnly) return;
                scheduleAutoSave(500);
            });
            on(titleTextarea, 'input', () => {
                syncAutoHeight(titleTextarea, 36);
                if (titleTextarea.readOnly || titleTextarea.dataset.composing === 'true') return;
                scheduleAutoSave(500);
            });
            on(titleTextarea, 'blur', (event) => {
                if (__tmTaskTitleOwnsFocus(titleTextarea, event.relatedTarget) || __tmTaskTitleHasOpenPopover(root)) return;
                try { delete titleTextarea.dataset.composing; } catch (e) {}
                if (titleTextarea.readOnly) return;
                flushAutoSaveNow({
                    showHint: false,
                    closeAfterSave: false,
                    preserveFocus: true,
                    skipRerender: true,
                }).catch(() => null);
            });
            const blurTitleWhenPointerLeavesEditor = (ev) => {
                if (document.activeElement !== titleTextarea) return;
                const target = ev?.target instanceof Element ? ev.target : null;
                if (__tmTaskTitleOwnsFocus(titleTextarea, target)) return;
                try { titleTextarea.blur(); } catch (e) {}
            };
            // Touch presses may become scroll/sheet drags; dismiss only on a completed tap.
            on(document, __tmIsMobileDevice() ? 'click' : 'pointerdown', blurTitleWhenPointerLeavesEditor, { capture: true });
            try {
                requestAnimationFrame(() => syncAutoHeight(titleTextarea, 36));
            } catch (e) {}
        }
        const fsrsReviewButtons = Array.from(root.querySelectorAll('[data-tm-detail-fsrs-rating]'));
        fsrsReviewButtons.forEach((button) => {
            if (!(button instanceof HTMLButtonElement)) return;
            on(button, 'click', async (event) => {
                try { event.preventDefault(); } catch (e) {}
                try { event.stopPropagation(); } catch (e) {}
                const rating = __tmNormalizeFsrsRating(button.getAttribute('data-tm-detail-fsrs-rating'));
                if (!rating || button.disabled) return;
                fsrsReviewButtons.forEach((item) => {
                    if (item instanceof HTMLButtonElement) item.disabled = true;
                });
                try {
                    if (typeof window.tmReviewFsrsTask !== 'function') throw new Error(__tmT("task.fsrsFeedbackFeatureIsNotReady"));
                    await window.tmReviewFsrsTask(taskId, rating, { source: 'task-detail-inline-fsrs-review' });
                } catch (error) {
                    fsrsReviewButtons.forEach((item) => {
                        if (item instanceof HTMLButtonElement) item.disabled = false;
                    });
                    hint(__tmT("task.fsrsFeedbackFailed", { value1: error?.message || String(error) }), 'error');
                }
            });
        });
        const remarkShell = root.querySelector('[data-tm-detail-remark-shell]');
        const remarkPreview = root.querySelector('[data-tm-detail-remark-preview]');
        const remarkActivator = root.querySelector('[data-tm-detail-remark-activator]');
        const remarkTextarea = root.querySelector('[data-tm-detail="remark"]');
        const remarkToolbar = root.querySelector('[data-tm-detail-remark-toolbar]');
        const remarkToolbarToggle = root.querySelector('[data-tm-detail-remark-toolbar-toggle]');
        if (remarkShell instanceof HTMLElement && remarkPreview instanceof HTMLElement && remarkTextarea instanceof HTMLTextAreaElement) {
            const remarkFocusScope = remarkShell.closest('.tm-task-detail-section') || remarkShell.parentElement || remarkShell;
            const resolveRemarkTargetElement = (target) => {
                if (target instanceof Element) return target;
                if (target && typeof target === 'object' && target.parentElement instanceof Element) return target.parentElement;
                return null;
            };
            const resolveRemarkBlockRefElement = (target) => {
                const element = resolveRemarkTargetElement(target);
                if (!(element instanceof Element)) return null;
                return element.closest('[data-tm-remark-block-id]');
            };
            const jumpToRemarkBlockRef = async (blockRef, ev) => {
                if (!(blockRef instanceof HTMLElement)) return false;
                const blockId = String(blockRef.getAttribute('data-tm-remark-block-id') || '').trim();
                if (!blockId) return false;
                const jumped = await __tmOpenTaskAttachmentBlockRef(blockId, ev);
                const keepChecklistSideDetailOpen = embedded && String(root.id || '').trim() === 'tmChecklistDetailPanel';
                if (jumped !== false && !keepChecklistSideDetailOpen) await close();
                return jumped !== false;
            };
            let remarkEnterGuardUntil = 0;
            let remarkExitInFlight = false;
            let remarkCommitInFlight = null;
            let remarkCommitValue = '';
            const armRemarkInteractionGuard = (duration = null) => {
                const fallback = __tmIsMobileDevice() ? 900 : 360;
                const ttl = Math.max(0, Number(duration) || fallback);
                remarkEnterGuardUntil = Date.now() + ttl;
            };
            const isRemarkEditorScopedTarget = (target) => {
                if (!(target instanceof Element)) return false;
                if (remarkShell.contains(target)) return true;
                if (remarkToolbar instanceof HTMLElement && remarkToolbar.contains(target)) return true;
                if (remarkToolbarToggle instanceof HTMLElement && remarkToolbarToggle.contains(target)) return true;
                if (remarkActivator instanceof HTMLElement && remarkActivator.contains(target)) return true;
                return false;
            };
            const bindRemarkInteractionGuard = (target) => {
                if (!target?.addEventListener) return;
                on(target, 'pointerdown', () => {
                    armRemarkInteractionGuard();
                });
                on(target, 'touchstart', () => {
                    armRemarkInteractionGuard();
                }, { passive: true });
            };
            let remarkPendingInputScrollSnapshot = null;
            const captureDetailScrollSnapshot = () => {
                try {
                    const checklistSnapshot = __tmCaptureChecklistDetailScrollSnapshot(state.modal);
                    if (checklistSnapshot) return { kind: 'checklist', snapshot: checklistSnapshot };
                } catch (e) {}
                try {
                    const kanbanSnapshot = __tmCaptureKanbanDetailScrollSnapshot(state.modal);
                    if (kanbanSnapshot) return { kind: 'kanban', snapshot: kanbanSnapshot };
                } catch (e) {}
                try {
                    const standaloneSnapshot = __tmCaptureStandaloneTaskDetailScrollSnapshot();
                    if (standaloneSnapshot) return { kind: 'standalone', snapshot: standaloneSnapshot };
                } catch (e) {}
                return null;
            };
            const restoreDetailScrollSnapshot = (pack) => {
                if (!pack || !pack.snapshot) return;
                try {
                    if (pack.kind === 'checklist') {
                        __tmRestoreChecklistDetailScrollSnapshot(pack.snapshot, state.modal);
                        return;
                    }
                    if (pack.kind === 'kanban') {
                        __tmRestoreKanbanDetailScrollSnapshot(pack.snapshot, state.modal);
                        return;
                    }
                    if (pack.kind === 'standalone') {
                        __tmRestoreStandaloneTaskDetailScrollSnapshot(pack.snapshot);
                    }
                } catch (e) {}
            };
            const preserveDetailScroll = (fn, snapshotOverride = null) => {
                // Native keyboard/caret scrolling owns the mobile position. Replaying
                // an older snapshot after a viewport resize fights that adjustment.
                if (__tmIsMobileDevice()) return typeof fn === 'function' ? fn() : undefined;
                const snapshot = snapshotOverride || captureDetailScrollSnapshot();
                const result = typeof fn === 'function' ? fn() : undefined;
                restoreDetailScrollSnapshot(snapshot);
                try { requestAnimationFrame(() => restoreDetailScrollSnapshot(snapshot)); } catch (e) {}
                try { setTimeout(() => restoreDetailScrollSnapshot(snapshot), 30); } catch (e) {}
                try { setTimeout(() => restoreDetailScrollSnapshot(snapshot), 90); } catch (e) {}
                return result;
            };
            const getDetailScrollContainer = () => {
                if (embedded && root instanceof HTMLElement) return root;
                const standalone = root.closest?.('.tm-task-detail');
                if (standalone instanceof HTMLElement) return standalone;
                return root instanceof HTMLElement ? root : null;
            };
            const ensureRemarkVisibleOnMobile = () => {
                if (!__tmIsMobileDevice()) return;
                if (abortController.signal.aborted || !remarkTextarea.isConnected || !remarkShell.classList.contains('is-editing')) return;
                if (document.activeElement !== remarkTextarea) return;
                const scroller = getDetailScrollContainer();
                if (!(scroller instanceof HTMLElement)) return;
                try {
                    const viewport = window.visualViewport;
                    const viewportTop = Number(viewport?.offsetTop) || 0;
                    const viewportBottom = viewportTop + (Number(viewport?.height) || window.innerHeight || 0);
                    const scrollerRect = scroller.getBoundingClientRect();
                    const visibleTop = Math.max(scrollerRect.top + scroller.clientTop, viewportTop) + 12;
                    const visibleBottom = Math.min(scrollerRect.bottom, viewportBottom) - 12;
                    if (visibleBottom <= visibleTop) return;
                    // A long, auto-growing textarea must not make the browser pan
                    // the whole sheet to reveal its caret below the keyboard.
                    remarkTextarea.style.maxHeight = `${Math.max(80, Math.floor(visibleBottom - visibleTop))}px`;
                    remarkTextarea.style.overflowY = 'auto';
                    const inputRect = remarkTextarea.getBoundingClientRect();
                    let delta = 0;
                    if (inputRect.top < visibleTop) delta = inputRect.top - visibleTop;
                    else if (inputRect.bottom > visibleBottom) delta = inputRect.bottom - visibleBottom;
                    if (Math.abs(delta) < 1) return;
                    const targetTop = Math.max(0, Number(scroller.scrollTop || 0) + delta);
                    try { scroller.scrollTo({ top: targetTop, behavior: 'auto' }); } catch (e) { scroller.scrollTop = targetTop; }
                } catch (e) {}
            };
            let remarkVisibilityFrame = 0;
            let remarkVisibilityTimer = 0;
            const cancelRemarkVisibility = () => {
                if (remarkVisibilityFrame) cancelAnimationFrame(remarkVisibilityFrame);
                if (remarkVisibilityTimer) clearTimeout(remarkVisibilityTimer);
                remarkVisibilityFrame = 0;
                remarkVisibilityTimer = 0;
            };
            const scheduleEnsureRemarkVisibleOnMobile = () => {
                if (!__tmIsMobileDevice() || abortController.signal.aborted) return;
                if (!remarkVisibilityFrame) {
                    remarkVisibilityFrame = requestAnimationFrame(() => {
                        remarkVisibilityFrame = 0;
                        ensureRemarkVisibleOnMobile();
                    });
                }
                if (remarkVisibilityTimer) clearTimeout(remarkVisibilityTimer);
                remarkVisibilityTimer = setTimeout(() => {
                    remarkVisibilityTimer = 0;
                    ensureRemarkVisibleOnMobile();
                }, 140);
            };
            abortController.signal.addEventListener('abort', cancelRemarkVisibility, { once: true });
            const syncRemarkHeight = () => syncAutoHeight(remarkTextarea, 80);
            try { syncRemarkSavedState(__tmGetTaskDetailRemarkRaw(root.__tmTaskDetailTask)); } catch (e) {}
            const syncRemarkPreview = (force = false) => {
                if (!force && remarkShell.classList.contains('is-editing') && __tmIsMobileDevice()) return;
                remarkPreview.innerHTML = __tmRenderRemarkMarkdown(remarkTextarea.value || '', { blockRefs: true });
            };
            const commitRemarkValue = () => {
                const nextValue = __tmNormalizeRemarkMarkdown(remarkTextarea.value || '');
                const currentTaskId = String(getBoundTaskId() || taskId || '').trim();
                if (!currentTaskId || !isSessionActive(currentTaskId)) return Promise.resolve(false);
                const currentValue = __tmNormalizeRemarkMarkdown(__tmGetTaskDetailRemarkRaw(getBoundTask()));
                const savedValue = __tmNormalizeRemarkMarkdown(remarkTextarea.dataset.savedValue || '');
                if (nextValue === currentValue) {
                    if (nextValue === savedValue) {
                        pendingDetailCommitErrors.delete('field:remark');
                        syncRemarkSavedState(nextValue, currentTaskId);
                    }
                    return Promise.resolve(true);
                }
                if (remarkCommitInFlight && remarkCommitValue === nextValue) return remarkCommitInFlight;

                let pendingPromise = null;
                const request = commitDetailFieldPatch({ remark: nextValue }, {
                    taskId: currentTaskId,
                    source: 'detail-remark',
                    reason: 'detail-remark',
                    label: __tmT("kernel.note"),
                    onPending: (promise) => {
                        pendingPromise = Promise.resolve(promise);
                    },
                });
                const persistence = pendingPromise || Promise.resolve(request);
                const run = async () => {
                    try {
                        const result = await persistence;
                        if (result === false) throw new Error(__tmT("task.remarkWasNotWritten"));
                        syncRemarkSavedState(nextValue, currentTaskId);
                        return true;
                    } catch (error) {
                        try { remarkTextarea.dataset.dirty = 'true'; } catch (e) {}
                        throw error;
                    } finally {
                        if (remarkCommitInFlight === runPromise) {
                            remarkCommitInFlight = null;
                            remarkCommitValue = '';
                        }
                    }
                };
                const runPromise = run();
                remarkCommitInFlight = runPromise;
                remarkCommitValue = nextValue;
                return runPromise;
            };
            const setRemarkToolbarOpen = (open) => {
                if (!(remarkToolbar instanceof HTMLElement)) return;
                remarkToolbar.classList.toggle('is-open', !!open);
                remarkToolbar.hidden = !open;
                try { remarkShell.dataset.toolbarOpen = open ? 'true' : 'false'; } catch (e) {}
            };
            const focusRemarkTextarea = (selectAll = false) => {
                armRemarkInteractionGuard(260);
                preserveDetailScroll(() => {
                    try { syncRemarkHeight(); } catch (e) {}
                    try { remarkTextarea.focus({ preventScroll: true }); } catch (e) { try { remarkTextarea.focus(); } catch (e2) {} }
                    try {
                        const caret = selectAll ? 0 : String(remarkTextarea.value || '').length;
                        const end = selectAll ? String(remarkTextarea.value || '').length : caret;
                        remarkTextarea.setSelectionRange(caret, end);
                    } catch (e) {}
                });
                scheduleEnsureRemarkVisibleOnMobile();
            };
            const enterRemarkEditMode = (options = {}) => {
                armRemarkInteractionGuard(320);
                remarkPendingInputScrollSnapshot = null;
                preserveDetailScroll(() => {
                    remarkShell.classList.add('is-editing');
                    try { remarkShell.dataset.mode = 'edit'; } catch (e) {}
                    syncRemarkHeight();
                    if (options.openToolbar) setRemarkToolbarOpen(true);
                });
                focusRemarkTextarea(!!options.selectAll);
                try {
                    requestAnimationFrame(() => {
                        focusRemarkTextarea(!!options.selectAll);
                    });
                } catch (e) {}
                try {
                    setTimeout(() => focusRemarkTextarea(!!options.selectAll), 30);
                } catch (e) {}
            };
            const exitRemarkEditMode = (save = true) => {
                if (remarkExitInFlight) return;
                if (!remarkShell.classList.contains('is-editing')) return;
                remarkExitInFlight = true;
                const run = async () => {
                    syncRemarkHeight();
                    syncRemarkPreview(true);
                    if (save) {
                        await commitRemarkValue().catch(() => false);
                    }
                    setRemarkToolbarOpen(false);
                    cancelRemarkVisibility();
                    remarkTextarea.style.removeProperty('max-height');
                    remarkTextarea.style.removeProperty('overflow-y');
                    remarkShell.classList.remove('is-editing');
                    try { remarkShell.dataset.mode = 'preview'; } catch (e) {}
                };
                run().catch(() => null).finally(() => {
                    remarkExitInFlight = false;
                });
            };

            syncRemarkPreview();
            syncRemarkHeight();
            setRemarkToolbarOpen(false);
            try { __tmBindRemarkTextareaUndoHistory(remarkTextarea); } catch (e) {}
            try { remarkShell.dataset.mode = 'preview'; } catch (e) {}
            bindRemarkInteractionGuard(remarkShell);
            bindRemarkInteractionGuard(remarkToolbar);
            bindRemarkInteractionGuard(remarkToolbarToggle);
            bindRemarkInteractionGuard(remarkActivator);

            if (remarkActivator instanceof HTMLButtonElement) {
                on(remarkActivator, 'mousedown', (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    enterRemarkEditMode();
                });
                on(remarkActivator, 'click', (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    enterRemarkEditMode();
                });
            }
            on(remarkShell, 'mousedown', (ev) => {
                if (remarkShell.classList.contains('is-editing')) return;
                const target = resolveRemarkTargetElement(ev.target);
                if (!(target instanceof Element)) return;
                if (target.closest('[data-tm-detail-remark-toolbar-toggle], [data-tm-detail-remark-toolbar], [data-tm-detail-remark-activator], a')) return;
                if (!target.closest('[data-tm-detail-remark-preview], [data-tm-detail-remark-shell]')) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                enterRemarkEditMode();
            });
            on(remarkPreview, 'mousedown', (ev) => {
                const target = resolveRemarkTargetElement(ev.target);
                if (target instanceof Element && target.closest('a')) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                enterRemarkEditMode();
            });
            on(remarkPreview, 'click', (ev) => {
                const target = resolveRemarkTargetElement(ev.target);
                if (target instanceof Element && target.closest('a')) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                enterRemarkEditMode();
            });
            on(remarkPreview, 'click', (ev) => {
                const blockRef = resolveRemarkBlockRefElement(ev.target);
                if (!(blockRef instanceof HTMLElement)) return;
                void jumpToRemarkBlockRef(blockRef, ev);
            });
            on(remarkPreview, 'keydown', (ev) => {
                if (ev.key !== 'Enter' && ev.key !== ' ') return;
                const blockRef = resolveRemarkBlockRefElement(ev.target);
                if (blockRef instanceof HTMLElement) {
                    void jumpToRemarkBlockRef(blockRef, ev);
                    return;
                }
                try { ev.preventDefault(); } catch (e) {}
                enterRemarkEditMode();
            });
            on(remarkTextarea, 'beforeinput', () => {
                remarkPendingInputScrollSnapshot = captureDetailScrollSnapshot();
            });
            on(remarkTextarea, 'input', () => {
                try { remarkTextarea.dataset.dirty = 'true'; } catch (e) {}
                const inputScrollSnapshot = remarkPendingInputScrollSnapshot;
                remarkPendingInputScrollSnapshot = null;
                preserveDetailScroll(() => {
                    syncRemarkHeight();
                    syncRemarkPreview(false);
                }, inputScrollSnapshot);
                scheduleEnsureRemarkVisibleOnMobile();
                scheduleAutoSave();
            });
            on(remarkTextarea, 'compositionstart', () => {
                remarkPendingInputScrollSnapshot = captureDetailScrollSnapshot();
                try { remarkTextarea.dataset.composing = 'true'; } catch (e) {}
                try { remarkTextarea.dataset.dirty = 'true'; } catch (e) {}
            });
            on(remarkTextarea, 'compositionend', () => {
                try { delete remarkTextarea.dataset.composing; } catch (e) {}
                try { remarkTextarea.dataset.dirty = 'true'; } catch (e) {}
                scheduleAutoSave();
            });
            on(remarkTextarea, 'focus', () => {
                preserveDetailScroll(() => syncRemarkHeight());
            });
            on(remarkTextarea, 'focus', () => {
                scheduleEnsureRemarkVisibleOnMobile();
            });
            on(remarkTextarea, 'keydown', (ev) => {
                let handled = false;
                preserveDetailScroll(() => {
                    handled = __tmHandleRemarkTextareaKeydown(remarkTextarea, ev);
                    if (!handled) return;
                    syncRemarkHeight();
                    syncRemarkPreview(false);
                });
                if (handled) {
                    scheduleEnsureRemarkVisibleOnMobile();
                    scheduleAutoSave();
                    return;
                }
                if (ev.key === 'Escape') {
                    try { ev.preventDefault(); } catch (e) {}
                    if (remarkToolbar instanceof HTMLElement && remarkToolbar.classList.contains('is-open')) {
                        setRemarkToolbarOpen(false);
                    } else {
                        exitRemarkEditMode(true);
                    }
                }
            });
            on(remarkTextarea, 'blur', () => {
                remarkPendingInputScrollSnapshot = null;
                syncRemarkHeight();
                syncRemarkPreview(true);
                commitRemarkValue().catch(() => null);
            });
            if (remarkToolbarToggle instanceof HTMLButtonElement) {
                on(remarkToolbarToggle, 'mousedown', (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                });
                on(remarkToolbarToggle, 'click', (ev) => {
                    armRemarkInteractionGuard();
                    try { ev.preventDefault(); } catch (e) {}
                    try { ev.stopPropagation(); } catch (e) {}
                    if (!remarkShell.classList.contains('is-editing')) {
                        enterRemarkEditMode({ openToolbar: true });
                        return;
                    }
                    setRemarkToolbarOpen(!(remarkToolbar instanceof HTMLElement && remarkToolbar.classList.contains('is-open')));
                    focusRemarkTextarea(false);
                });
            }
            if (remarkToolbar instanceof HTMLElement) {
                try {
                    __tmBindHorizontalWheelScroll(remarkToolbar, {
                        boundKey: '__tmDetailRemarkToolbarWheelBound',
                        handlerKey: '__tmDetailRemarkToolbarWheelHandler',
                    });
                } catch (e) {}
                __tmBindRemarkMarkdownToolbar(remarkToolbar, remarkTextarea, {
                    on,
                    toolAttribute: 'data-tm-detail-remark-tool',
                    apply: (fn) => preserveDetailScroll(fn),
                    onBeforeApply: () => {
                        armRemarkInteractionGuard();
                    },
                    onAfterApply: () => {
                        preserveDetailScroll(() => {
                            syncRemarkHeight();
                            syncRemarkPreview(false);
                        });
                        scheduleAutoSave();
                        focusRemarkTextarea(false);
                    },
                });
            }
            on(remarkFocusScope, 'focusout', () => {
                try {
                    requestAnimationFrame(() => {
                        if (!remarkShell.classList.contains('is-editing')) return;
                        const active = document.activeElement;
                        if (Date.now() < remarkEnterGuardUntil) {
                            if (__tmIsMobileDevice() && isRemarkEditorScopedTarget(active) && active !== remarkTextarea) {
                                focusRemarkTextarea(false);
                            }
                            return;
                        }
                        if (isRemarkEditorScopedTarget(active)) return;
                        exitRemarkEditMode(true);
                    });
                } catch (e) {}
            });
            const exitRemarkWhenPointerLeavesEditor = (ev) => {
                if (!remarkShell.classList.contains('is-editing')) return;
                const target = resolveRemarkTargetElement(ev?.target);
                if (target instanceof Element && isRemarkEditorScopedTarget(target)) return;
                try {
                    if (document.activeElement === remarkTextarea) remarkTextarea.blur();
                } catch (e) {}
                exitRemarkEditMode(true);
            };
            on(document, __tmIsMobileDevice() ? 'click' : 'pointerdown', exitRemarkWhenPointerLeavesEditor, { capture: true });
            if (window.visualViewport?.addEventListener) {
                on(window.visualViewport, 'resize', () => {
                    scheduleEnsureRemarkVisibleOnMobile();
                }, { passive: true });
                on(window.visualViewport, 'scroll', () => {
                    scheduleEnsureRemarkVisibleOnMobile();
                }, { passive: true });
            }
            on(window, 'resize', scheduleEnsureRemarkVisibleOnMobile, { passive: true });
            try {
                requestAnimationFrame(() => {
                    syncRemarkHeight();
                    syncRemarkPreview();
                });
            } catch (e) {}
            try {
                const pendingRemarkDraftSnapshot = root.__tmPendingRemarkDraftSnapshot;
                if (pendingRemarkDraftSnapshot && typeof pendingRemarkDraftSnapshot === 'object') {
                    delete root.__tmPendingRemarkDraftSnapshot;
                    __tmRestoreTaskDetailRemarkDraftSnapshot(root, pendingRemarkDraftSnapshot);
                }
            } catch (e) {}
        }
        root.querySelectorAll('textarea[data-tm-detail-custom-text-field]').forEach((textarea) => {
            if (!(textarea instanceof HTMLTextAreaElement)) return;
            const syncTextHeight = () => syncAutoHeight(textarea, 34);
            syncTextHeight();
            on(textarea, 'input', () => {
                syncTextHeight();
                scheduleAutoSave();
            });
            on(textarea, 'focus', syncTextHeight);
            on(textarea, 'blur', () => {
                syncTextHeight();
                const fieldId = String(textarea.getAttribute('data-tm-detail-custom-text-field') || '').trim();
                const field = fieldId ? __tmGetCustomFieldDefMap().get(fieldId) : null;
                const currentTask = getBoundTask();
                const currentTaskId = String(currentTask?.id || getBoundTaskId() || taskId || '').trim();
                if (!field || !currentTask || !currentTaskId || !isSessionActive(currentTaskId) || !__tmIsCustomFieldApplicableToTask(field, currentTask)) return;
                const prevValue = String(__tmNormalizeCustomFieldValue(field, __tmGetTaskCustomFieldValue(currentTask, fieldId)) || '').trim();
                const nextValue = String(__tmNormalizeCustomFieldValue(field, textarea.value) || '').trim();
                if (nextValue === prevValue) return;
                commitDetailFieldPatch({ customFieldValues: { [fieldId]: nextValue } }, {
                    taskId: currentTaskId,
                    source: 'detail-custom-text',
                    reason: 'detail-custom-text',
                    label: __tmT("task.customFields"),
                    onFailure: () => {
                        textarea.value = prevValue;
                        syncTextHeight();
                    },
                });
            });
            try {
                requestAnimationFrame(syncTextHeight);
            } catch (e) {}
        });
        bindStatusSelect();
        bindPrioritySelect();
        bindCoreMetaControls();
        bindCustomFieldEditors();
        bindSubtaskEditors();
        syncSubtaskVisibilityToggle();
        if (root.dataset.tmDetailSubtaskReorder === getBoundTaskId()) projectSubtasksInPlace();
        try { syncWhiteboardOutline(); } catch (e) {}
        try { __tmBindFloatingTooltips(root); } catch (e) {}
        on(window, 'tm:calendar-schedule-updated', () => {
            void refreshTimeHubScheduleSummary();
        });
        on(window, 'tm-task-attr-updated', async (ev) => {
            const rawTaskId = String(ev?.detail?.taskId || '').trim();
            const key = String(ev?.detail?.attrKey || '').trim();
            if (!rawTaskId || !key || !isSessionActive()) return;
            const currentId = getBoundTaskId();
            if (!currentId || __tmMutationEngine.isTaskSuppressed(currentId)) return;
            let resolvedId = rawTaskId;
            if (!__tmAreTaskDetailIdsEquivalent(resolvedId, currentId)) {
                if (ev.detail.localMutation === true) return;
                try {
                    const nextId = await __tmResolveTaskIdFromAnyBlockId(rawTaskId);
                    if (nextId) resolvedId = nextId;
                } catch (e) {}
            }
            if (!isSessionActive(currentId) || !__tmAreTaskDetailIdsEquivalent(resolvedId, currentId)) return;
            // The mutation service / change feed owns the write. A detail panel
            // can hold an older snapshot; never upsert that snapshot on a field event.
            const patch = __tmBuildMetaPatchFromAttrUpdate(key, ev.detail.value, getBoundTask())?.patch;
            if (patch && (ev.detail.localMutation !== true || !embedded)) {
                __tmPatchTaskDetailPanelInPlace(root, currentId, patch);
            }
            if (key === 'bookmark' || key === 'custom-tomato-reminder' || key === 'custom-reminder'
                || patch && ['startDate', 'completionTime', 'repeatRule', 'repeatState'].some(field => field in patch)) {
                __tmClearReminderSnapshotCache(currentId);
                if (key === 'bookmark') syncReminderChipFace();
                scheduleReminderButtonStateRefresh();
            }
        });
        root.querySelectorAll('[data-tm-detail]').forEach((el) => {
            if (!(el instanceof HTMLElement)) return;
            const field = String(el.getAttribute('data-tm-detail') || '').trim();
            if (field === 'save') return;
            if (el.matches('textarea,input[type="text"],input[type="date"],select')) {
                if (field !== 'content' && field !== 'remark') {
                    on(el, 'input', scheduleAutoSave);
                }
                if (field !== 'remark') on(el, 'change', scheduleAutoSave);
                if (field !== 'content' && field !== 'remark') on(el, 'blur', scheduleAutoSave);
            } else if (el.matches('input[type="checkbox"]')) {
                on(el, 'change', scheduleAutoSave);
            }
        });
    }

    function __tmBuildTaskDetailLocationSignature(task) {
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!taskLike) return '';
        const parentInfo = __tmGetTaskDetailParentInfo(taskLike, { includeWhiteboard: true });
        return JSON.stringify({
            docId: String(taskLike?.root_id || taskLike?.docId || '').trim(),
            docName: String(taskLike?.docName || taskLike?.doc_name || '').trim(),
            headingName: __tmNormalizeHeadingText(taskLike?.h2 || taskLike?.h2Name),
            headingLevel: String(taskLike?.headingLevel || '').trim(),
            parentTaskId: String(parentInfo?.id || __tmResolveTaskDetailParentTaskId(taskLike) || '').trim(),
            parentTaskTitle: String(parentInfo?.title || '').trim(),
            otherBlockTypeLabel: String(taskLike?.otherBlockTypeLabel || '').trim(),
            isOtherBlock: !!(taskLike?.isOtherBlock || taskLike?.otherBlockId || taskLike?.sourceType === 'other-block'),
        });
    }

    function __tmRememberTaskDetailLocationSignature(rootEl, task) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!root) return '';
        const signature = __tmBuildTaskDetailLocationSignature(task);
        try {
            if (signature) root.__tmTaskDetailLocationSignature = signature;
            else delete root.__tmTaskDetailLocationSignature;
        } catch (e) {}
        return signature;
    }

    // A real repeat-history change requires rebuilding its section. Do not
    // flag it on every ordinary refresh: it would cancel all in-place updates.
    const defaultDetailPatch = Object.freeze({
        done: true, customStatus: true, priority: true, pinned: true,
        startDate: true, completionTime: true, taskCompleteAt: true, repeatRule: true, repeatState: true,
        duration: true, tomatoEstimateCount: true, tomatoCount: true,
        remark: true, attachments: true, customFieldValues: true, location: true,
    });

    function __tmBuildChecklistSelectionSignature(task, options = {}) {
        const taskLike = (task && typeof task === 'object') ? task : null;
        const opts = (options && typeof options === 'object') ? options : {};
        return JSON.stringify({
            selectedId: String(taskLike?.id || '').trim(),
            locationSignature: __tmBuildTaskDetailLocationSignature(taskLike),
            fields: taskLike ? buildVerifyTaskFieldSignature(taskLike) : '',
            taskCompleteAt: __tmResolveTaskCompletedAtRaw(taskLike),
            remark: __tmGetTaskDetailRemarkRaw(taskLike),
            sheetOpen: !!opts.sheetOpen,
            dismissed: !!opts.dismissed,
        });
    }

    function __tmCountTaskDetailRawSubtasks(task) {
        const seen = new Set();
        let count = 0;
        const walk = (items) => {
            (Array.isArray(items) ? items : []).forEach((child) => {
                if (!child || typeof child !== 'object') return;
                const id = String(child.id || '').trim();
                if (id && seen.has(id)) return;
                if (id) seen.add(id);
                count += 1;
                walk(child.children);
            });
        };
        walk(task?.children);
        return count;
    }

    function __tmCountTaskDetailRenderedSubtasks(task) {
        const children = __tmGetTaskDetailProjectedDirectChildren(task).slice();
        if (!children.length) return 0;
        try {
            const showCompletedSubtasks = typeof __tmShouldShowCompletedSubtasksForTask === 'function'
                ? __tmShouldShowCompletedSubtasksForTask(task?.id)
                : true;
            const visibleChildren = typeof __tmBuildTaskDetailSubtaskTree === 'function'
                ? __tmBuildTaskDetailSubtaskTree(children, showCompletedSubtasks)
                : children;
            return __tmCountTaskDetailRawSubtasks({ children: visibleChildren });
        } catch (e) {
            return __tmCountTaskDetailRawSubtasks(task);
        }
    }

    function __tmGetTaskDetailSubtaskDomCount(panelEl) {
        const list = panelEl instanceof Element ? panelEl.querySelector('[data-tm-detail-subtasks]') : null;
        if (!(list instanceof Element)) return 0;
        return list.querySelectorAll('.tm-task-detail-subtask:not(.tm-task-detail-subtask--draft)').length;
    }

    function __tmShouldPreserveTaskDetailEditorDuringRefresh(panelEl, taskId = '') {
        const panel = panelEl instanceof Element ? panelEl : null;
        const tid = String(taskId || '').trim();
        if (!(panel instanceof Element) || !tid) return false;
        const currentId = String(panel.dataset?.tmDetailTaskId || panel.__tmTaskDetailTaskId || panel.__tmTaskDetailTask?.id || '').trim();
        if (currentId && !__tmAreTaskDetailIdsEquivalent(currentId, tid)) return false;
        const popover = panel.__tmTaskDetailActiveInlinePopover;
        if (popover instanceof Element && popover.isConnected && popover.classList.contains('tm-task-time-hub-popover')) return true;
        if (panel.querySelector?.('[data-tm-detail-subtask-draft]')) return true;
        const active = document.activeElement;
        return active instanceof Element
            && panel.contains(active)
            && !!active.closest?.('input, textarea, select, [contenteditable="true"]');
    }

    function __tmRefreshChecklistSelectionInPlace(modalEl, source = '', options = {}) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return false;
        if (!__tmIsChecklistSelectionContext(modal)) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const forceRebuild = opts.forceRebuild === true;
        const selectedId = String(state.detailTaskId || '').trim();
        const multiSelectedSet = __tmGetMultiSelectedTaskIdSet();
        const itemsRoot = opts.itemsRoot instanceof Element ? opts.itemsRoot : modal;
        const itemSelector = '.tm-checklist-item[data-id]';
        const items = itemsRoot.matches?.(itemSelector) ? [itemsRoot] : itemsRoot.querySelectorAll(itemSelector);
        items.forEach((item) => {
            if (!(item instanceof HTMLElement)) return;
            const id = String(item.getAttribute('data-id') || '').trim();
            item.classList.toggle('tm-checklist-item--active', !!selectedId && __tmAreTaskDetailIdsEquivalent(id, selectedId));
            item.classList.toggle('tm-task-row--multi-selected', !!id && multiSelectedSet.has(id));
        });
        if (opts.onlyItems === true) return true;
        const panelState = __tmResolveChecklistDetailPanel(modal, { preferSheetMode: __tmChecklistUseSheetMode(modal) });
        const sheetMode = !!panelState.sheetMode;
        const panel = panelState.panel;
        if (!(panel instanceof HTMLElement)) {
            return false;
        }
        const prevTaskId = String(panel.dataset?.tmDetailTaskId || panel.__tmTaskDetailTaskId || panel.__tmTaskDetailTask?.id || '').trim();
        const detailScrollSnapshot = prevTaskId && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            ? {
                top: Number(panel.scrollTop || 0),
                left: Number(panel.scrollLeft || 0),
                selectedId,
            }
            : null;
        const providedTask = opts.task && typeof opts.task === 'object'
            && __tmAreTaskDetailIdsEquivalent(opts.task.id, selectedId)
            ? opts.task
            : null;
        const task = selectedId
            ? (providedTask || __tmGetChecklistDetailTaskById(selectedId, { includePending: true, preferPending: true, includeWhiteboard: true }) || null)
            : null;
        const nextSignature = __tmBuildChecklistSelectionSignature(task, {
            sheetOpen: state.checklistDetailSheetOpen,
            dismissed: state.checklistDetailDismissed,
        });
        if (task && selectedId && !forceRebuild && __tmShouldPreserveTaskDetailEditorDuringRefresh(panel, selectedId)) {
            try { panel.__tmTaskDetailTask = task; } catch (e) {}
            try { __tmSyncTaskDetailLocationInPlace(panel, task); } catch (e) {}
            try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
            const backdrop = modal.querySelector('#tmChecklistSheetBackdrop, #tmTaskDetailSheetBackdrop');
            const sheet = modal.querySelector('#tmChecklistSheet, #tmTaskDetailSheet');
            if (backdrop instanceof HTMLElement) backdrop.classList.toggle('tm-checklist-sheet-backdrop--open', !!(sheetMode && state.checklistDetailSheetOpen && task));
            if (sheet instanceof HTMLElement) __tmSyncDetailSheetVisualState(sheet, !!(sheetMode && state.checklistDetailSheetOpen && task));
            // Don't mark fields as rendered while the editor is deferring a refresh.
            return true;
        }
        if (task && selectedId && __tmKeepTaskDetailNoteViewDuringRefresh(panel, task, selectedId)) {
            const backdrop = modal.querySelector('#tmChecklistSheetBackdrop');
            const sheet = modal.querySelector('#tmChecklistSheet');
            if (backdrop instanceof HTMLElement) backdrop.classList.toggle('tm-checklist-sheet-backdrop--open', !!(sheetMode && state.checklistDetailSheetOpen && task));
            if (sheet instanceof HTMLElement) __tmSyncDetailSheetVisualState(sheet, !!(sheetMode && state.checklistDetailSheetOpen && task));
            try { modal.__tmChecklistSelectionSignature = nextSignature; } catch (e) {}
            return true;
        }
        const prevSignature = String(modal.__tmChecklistSelectionSignature || '').trim();
        const subtaskCountChanged = !!task
            && !!selectedId
            && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            && panel.childElementCount > 0
            && __tmGetTaskDetailSubtaskDomCount(panel) !== __tmCountTaskDetailRenderedSubtasks(task);
        const prevLocationSignature = String(panel.__tmTaskDetailLocationSignature || '').trim();
        const nextLocationSignature = __tmBuildTaskDetailLocationSignature(task);
        const locationChanged = !!task
            && !!selectedId
            && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            && panel.childElementCount > 0
            && nextLocationSignature
            && (!prevLocationSignature || prevLocationSignature !== nextLocationSignature);
        const canSkipPanelWork = !!task
            && !!selectedId
            && !forceRebuild
            && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            && panel.childElementCount > 0
            && prevSignature
            && prevSignature === nextSignature
            && !subtaskCountChanged
            && !locationChanged;
        const keepExistingDetail = !!task
            && !!selectedId
            && !forceRebuild
            && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            && panel.childElementCount > 0
            && !subtaskCountChanged
            && !locationChanged;
        if (canSkipPanelWork) {
            const backdrop = modal.querySelector('#tmChecklistSheetBackdrop');
            const sheet = modal.querySelector('#tmChecklistSheet');
            if (backdrop instanceof HTMLElement) backdrop.classList.toggle('tm-checklist-sheet-backdrop--open', !!(sheetMode && state.checklistDetailSheetOpen && task));
            if (sheet instanceof HTMLElement) __tmSyncDetailSheetVisualState(sheet, !!(sheetMode && state.checklistDetailSheetOpen && task));
            try { panel.__tmTaskDetailTask = task || null; } catch (e) {}
            try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
return true;
        }
        if (keepExistingDetail) {
            try {
                __tmPatchTaskDetailPanelInPlace(panel, selectedId, { content: true, ...defaultDetailPatch });
            } catch (e) {}
        } else {
            const detailDraftSnapshot = __tmCaptureTaskDetailSubtaskDraftSnapshot(panel, selectedId);
            const remarkDraftSnapshot = __tmCaptureTaskDetailRemarkDraftSnapshot(panel, selectedId);
            try {

            } catch (e) {}
            const renderNoteView = !!(task && __tmShouldRenderTaskDetailNoteView('sheet', task));
            if (!renderNoteView) {
                try { __tmDestroyTaskDetailNoteViewForRoot(panel, `checklist-selection-rebuild:${String(source || '').trim() || 'unknown'}`); } catch (e) {}
            }
            panel.innerHTML = task
                ? (renderNoteView
                    ? __tmBuildTaskDetailNoteViewInnerHtml(task, { embedded: true, closeable: true })
                    : __tmBuildTaskDetailInnerHtml(task, { embedded: true, closeable: true }))
                : `<div class="tm-checklist-empty-detail">${__tmT("task.selectATaskOnTheLeftToSeeEditable")}</div>`;
            try { panel.__tmTaskDetailTask = task || null; } catch (e) {}
            try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
            try {
                if (task) panel.dataset.tmDetailTaskId = selectedId;
                else delete panel.dataset.tmDetailTaskId;
            } catch (e) {}
            if (task) __tmBindTaskDetailEditor(panel, selectedId, {
                embedded: true,
                source: `checklist-selection-rebuild:${String(source || '').trim() || 'unknown'}`,
                task,
                onClose: () => {
                    state.detailTaskId = '';
                    state.checklistDetailDismissed = true;
                    state.checklistDetailSheetOpen = false;
                    state.checklistDetailSheetFullscreen = false;
                    if (!__tmRefreshChecklistSelectionInPlace(state.modal, 'detail-close')) render();
                }
            });
            try { __tmRestoreTaskDetailSubtaskDraftSnapshot(panel, detailDraftSnapshot); } catch (e) {}
            try { __tmRestoreTaskDetailRemarkDraftSnapshot(panel, remarkDraftSnapshot); } catch (e) {}
        }
        const backdrop = modal.querySelector('#tmChecklistSheetBackdrop');
        const sheet = modal.querySelector('#tmChecklistSheet');
        if (backdrop instanceof HTMLElement) backdrop.classList.toggle('tm-checklist-sheet-backdrop--open', !!(sheetMode && state.checklistDetailSheetOpen && task));
        if (sheet instanceof HTMLElement) __tmSyncDetailSheetVisualState(sheet, !!(sheetMode && state.checklistDetailSheetOpen && task));
        if (detailScrollSnapshot) {
            try { __tmRestoreChecklistDetailScrollSnapshot(detailScrollSnapshot, modal); } catch (e) {}
        }
        try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
        try { modal.__tmChecklistSelectionSignature = nextSignature; } catch (e) {}
return true;
    }

    function __tmResolveTaskDetailSheetPanel(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return null;
        const panel = modal.querySelector('#tmTaskDetailSheetPanel');
        return panel instanceof HTMLElement ? panel : null;
    }

    function __tmEnsureTaskDetailSheetMounted(modalEl, task, taskId, source = '') {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        const tid = String(taskId || task?.id || '').trim();
        const item = (task && typeof task === 'object') ? task : null;
        if (!(modal instanceof Element) || !tid || !item) return false;
        const existingPanel = __tmResolveTaskDetailSheetPanel(modal);
        if (existingPanel instanceof HTMLElement) return true;
        const stage = modal.querySelector('.tm-main-stage');
        if (!(stage instanceof HTMLElement)) return false;

        try { modal.querySelector('#tmTaskDetailSheetBackdrop')?.remove?.(); } catch (e) {}
        try { modal.querySelector('#tmTaskDetailSheet')?.remove?.(); } catch (e) {}

        const backdrop = document.createElement('div');
        backdrop.id = 'tmTaskDetailSheetBackdrop';
        backdrop.className = 'tm-checklist-sheet-backdrop';
        backdrop.setAttribute('onpointerdown', 'tmTaskDetailSheetClose(event)');
        backdrop.setAttribute('onclick', 'tmTaskDetailSheetClose(event)');

        const sheet = document.createElement('div');
        sheet.id = 'tmTaskDetailSheet';
        sheet.className = 'tm-checklist-sheet';
        sheet.setAttribute('onpointerdown', 'tmTaskDetailSheetDragStart(event)');

        const handle = document.createElement('div');
        handle.className = 'tm-checklist-sheet-handle';

        const panel = document.createElement('div');
        panel.id = 'tmTaskDetailSheetPanel';
        panel.className = 'tm-checklist-sheet-body';

        const renderNoteView = !!__tmShouldRenderTaskDetailNoteView('sheet', item);
        panel.innerHTML = renderNoteView
            ? __tmBuildTaskDetailNoteViewInnerHtml(item, { embedded: true, closeable: true })
            : __tmBuildTaskDetailInnerHtml(item, { embedded: true, closeable: true });
        try { panel.__tmTaskDetailTask = item; } catch (e) {}
        try { __tmRememberTaskDetailLocationSignature(panel, item); } catch (e) {}
        try { panel.__tmTaskDetailTaskId = tid; } catch (e) {}
        try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}

        sheet.appendChild(handle);
        sheet.appendChild(panel);
        stage.appendChild(backdrop);
        stage.appendChild(sheet);
        try { globalThis.__tmBindChecklistSheetTouchFallback?.(modal); } catch (e) {}

        __tmBindTaskDetailEditor(panel, tid, {
            embedded: true,
            source: `task-detail-sheet-mount:${String(source || '').trim() || 'unknown'}`,
            task: item,
            onClose: () => {
                return window.tmTaskDetailSheetClose?.();
            }
        });
        try { __tmBindFloatingTooltips(panel); } catch (e) {}
        __tmSyncTaskDetailSheetOpenState(modal, item);
        return true;
    }

    function __tmSyncTaskDetailSheetOpenState(modalEl, task = null) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return false;
        const open = !!(state.checklistDetailSheetOpen && task);
        const backdrop = modal.querySelector('#tmTaskDetailSheetBackdrop');
        const sheet = modal.querySelector('#tmTaskDetailSheet');
        if (backdrop instanceof HTMLElement) backdrop.classList.toggle('tm-checklist-sheet-backdrop--open', open);
        if (sheet instanceof HTMLElement) __tmSyncDetailSheetVisualState(sheet, open);
        return open;
    }

    function __tmClearKanbanDetailForTaskSheet(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        try { __tmClearTaskDetailNoteViewState('kanban', '', 'clear-kanban-for-task-sheet'); } catch (e) {}
        state.kanbanDetailTaskId = '';
        state.kanbanDetailAnchorTaskId = '';
        state.kanbanDetailAnchorColumnKey = '';
        try { __tmClearKanbanDetailFloatingHandlers(); } catch (e) {}
        try {
            modal?.querySelectorAll?.('#tmKanbanDetailFloat')?.forEach?.((floatPanel) => {
                if (!(floatPanel instanceof HTMLElement)) return;
                try { __tmDisposeTaskDetailRoot(floatPanel.querySelector('#tmKanbanDetailPanel')); } catch (e) {}
                floatPanel.remove();
            });
        } catch (e) {}
    }

    function __tmRefreshTaskDetailSheetInPlace(modalEl, source = '', options = {}) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const forceRebuild = opts.forceRebuild === true;
        const panel = __tmResolveTaskDetailSheetPanel(modal);
        if (!(panel instanceof HTMLElement)) {
            return false;
        }
        const selectedId = String(state.detailTaskId || '').trim();
        const prevTaskId = String(panel.dataset?.tmDetailTaskId || panel.__tmTaskDetailTaskId || panel.__tmTaskDetailTask?.id || '').trim();
        const task = selectedId
            ? ((String(state.viewMode || '').trim() === 'checklist'
                ? __tmGetChecklistDetailTaskById(selectedId, { includePending: true, preferPending: true, includeWhiteboard: true })
                : __tmGetTaskDetailTaskById(selectedId, { includePending: true, preferPending: true, includeWhiteboard: true })) || null)
            : null;
        if (task && selectedId && !forceRebuild && __tmShouldPreserveTaskDetailEditorDuringRefresh(panel, selectedId)) {
            try { panel.__tmTaskDetailTask = task; } catch (e) {}
            try { __tmSyncTaskDetailLocationInPlace(panel, task); } catch (e) {}
            try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
            __tmSyncTaskDetailSheetOpenState(modal, task);
            return true;
        }
        if (task && selectedId && __tmKeepTaskDetailNoteViewDuringRefresh(panel, task, selectedId)) {
            __tmSyncTaskDetailSheetOpenState(modal, task);
            return true;
        }
        const detailScrollSnapshot = prevTaskId && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            ? {
                top: Number(panel.scrollTop || 0),
                left: Number(panel.scrollLeft || 0),
                selectedId,
            }
            : null;
        const subtaskCountChanged = !!task
            && !!selectedId
            && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            && panel.childElementCount > 0
            && __tmGetTaskDetailSubtaskDomCount(panel) !== __tmCountTaskDetailRenderedSubtasks(task);
        const prevLocationSignature = String(panel.__tmTaskDetailLocationSignature || '').trim();
        const nextLocationSignature = __tmBuildTaskDetailLocationSignature(task);
        const locationChanged = !!task
            && !!selectedId
            && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            && panel.childElementCount > 0
            && nextLocationSignature
            && (!prevLocationSignature || prevLocationSignature !== nextLocationSignature);
        const keepExistingDetail = !!task
            && !!selectedId
            && !forceRebuild
            && __tmAreTaskDetailIdsEquivalent(prevTaskId, selectedId)
            && panel.childElementCount > 0
            && !subtaskCountChanged
            && !locationChanged;
        if (keepExistingDetail) {
            try {
                __tmPatchTaskDetailPanelInPlace(panel, selectedId, { content: true, ...defaultDetailPatch });
            } catch (e) {}
        } else {
            const detailDraftSnapshot = __tmCaptureTaskDetailSubtaskDraftSnapshot(panel, selectedId);
            const remarkDraftSnapshot = __tmCaptureTaskDetailRemarkDraftSnapshot(panel, selectedId);
            try {

            } catch (e) {}
            const renderNoteView = !!(task && __tmShouldRenderTaskDetailNoteView('sheet', task));
            if (!renderNoteView) {
                try { __tmDestroyTaskDetailNoteViewForRoot(panel, `task-detail-sheet-rebuild:${String(source || '').trim() || 'unknown'}`); } catch (e) {}
            }
            panel.innerHTML = task
                ? (renderNoteView
                    ? __tmBuildTaskDetailNoteViewInnerHtml(task, { embedded: true, closeable: true })
                    : __tmBuildTaskDetailInnerHtml(task, { embedded: true, closeable: true }))
                : `<div class="tm-checklist-empty-detail">${__tmT("task.selectATaskToSeeEditableDetailsHere")}</div>`;
            try { panel.__tmTaskDetailTask = task || null; } catch (e) {}
            try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
            try {
                if (task) panel.dataset.tmDetailTaskId = selectedId;
                else delete panel.dataset.tmDetailTaskId;
            } catch (e) {}
            if (task) __tmBindTaskDetailEditor(panel, selectedId, {
                embedded: true,
                source: `task-detail-sheet-rebuild:${String(source || '').trim() || 'unknown'}`,
                task,
                onClose: () => {
                    return window.tmTaskDetailSheetClose?.();
                }
            });
            try { __tmRestoreTaskDetailSubtaskDraftSnapshot(panel, detailDraftSnapshot); } catch (e) {}
            try { __tmRestoreTaskDetailRemarkDraftSnapshot(panel, remarkDraftSnapshot); } catch (e) {}
        }
        try { panel.__tmTaskDetailTask = task || null; } catch (e) {}
        try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
        if (task && selectedId) {
            try { panel.dataset.tmDetailTaskId = selectedId; } catch (e) {}
        }
        __tmSyncTaskDetailSheetOpenState(modal, task);
        if (detailScrollSnapshot) {
            const restore = () => {
                try {
                    if (!__tmAreTaskDetailIdsEquivalent(state.detailTaskId, detailScrollSnapshot.selectedId)) return;
                    const livePanel = __tmResolveTaskDetailSheetPanel(modal);
                    if (!(livePanel instanceof HTMLElement)) return;
                    livePanel.scrollTop = Number(detailScrollSnapshot.top || 0);
                    livePanel.scrollLeft = Number(detailScrollSnapshot.left || 0);
                } catch (e) {}
            };
            try { restore(); } catch (e) {}
            try { requestAnimationFrame(restore); } catch (e) {}
            try { setTimeout(restore, 30); } catch (e) {}
        }
        return true;
    }

    async function __tmOpenTaskDetailSheetInPlace(taskId, options = {}) {
        const rawTid = String(taskId || '').trim();
        const tid = __tmResolveTaskDetailEffectiveId(rawTid) || rawTid;
        if (!tid) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const modal = state.modal instanceof Element ? state.modal : null;
        try {
            const currentNote = __tmGetTaskDetailNoteViewState('sheet');
            if (currentNote && !__tmAreTaskDetailIdsEquivalent(currentNote.taskId, tid)) {
                __tmClearTaskDetailNoteViewState('sheet', '', 'task-detail-sheet-open-other-task');
            }
        } catch (e) {}
        state.detailTaskId = tid;
        state.checklistDetailDismissed = false;
        state.checklistDetailSheetOpen = true;
        try { globalThis.__tmDisposeTaskDetailRoot?.(document.getElementById('tm-task-detail-overlay')); } catch (e) {}
        try { __tmRemoveElementsById('tm-task-detail-overlay'); } catch (e) {}
        try { __tmClearKanbanDetailForTaskSheet(modal); } catch (e) {}
        const source = String(opts.source || '').trim() || 'task-detail-sheet-open';
        const providedTask = opts.task && typeof opts.task === 'object'
            && __tmAreTaskDetailIdsEquivalent(opts.task.id, tid)
            ? opts.task
            : null;
        const resolveSheetTask = () => String(state.viewMode || '').trim() === 'checklist'
            ? __tmGetChecklistDetailTaskById(tid, { includePending: true, preferPending: true, includeWhiteboard: true })
            : __tmGetTaskDetailTaskById(tid, { includePending: true, preferPending: true, includeWhiteboard: true });
        let openingTask = providedTask || resolveSheetTask() || null;
        const canReuseProvidedTask = !!providedTask && opts.skipFieldAttrs === true;
        let refreshed = __tmRefreshTaskDetailSheetInPlace(modal, source, { task: openingTask });
        if (!refreshed) {
            const task = openingTask || resolveSheetTask() || null;
            if (task && __tmEnsureTaskDetailSheetMounted(modal, task, tid, source)) {
                refreshed = true;
            }
        }
        if (!refreshed) {
            render();
        }
        if (refreshed && openingTask && !canReuseProvidedTask) {
            try {
                requestAnimationFrame(() => {
                    try {
                        __tmScheduleTaskDetailFieldAttrHydration(tid, openingTask, {
                            modal,
                            mode: 'task-sheet',
                            source: `${source}:post-mount`,
                        });
                    } catch (e) {}
                });
            } catch (e) {}
        }
        return true;
    }


    function __tmPatchVisibleTaskDetailSubtaskPriorityInPlace(taskId) {
        const rawId = String(taskId || '').trim();
        if (!rawId) return false;
        const aliases = new Set();
        const addAlias = (value) => {
            const tid = String(value || '').trim();
            if (tid) aliases.add(tid);
        };
        addAlias(rawId);
        try { addAlias(__tmResolveTaskDetailEffectiveId(rawId)); } catch (e) {}
        try {
            const runtimeAliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(rawId);
            (Array.isArray(runtimeAliases) ? runtimeAliases : []).forEach(addAlias);
        } catch (e) {}
        try {
            const storeAliases = globalThis.__tmTaskStore?.getAliases?.(rawId);
            (Array.isArray(storeAliases) ? storeAliases : []).forEach(addAlias);
        } catch (e) {}
        const task = Array.from(aliases).map((id) => {
            try { return __tmGetTaskDetailTaskById(id, { includePending: true, preferPending: true, includeWhiteboard: true }); } catch (e) { return null; }
        }).find((item) => item && typeof item === 'object') || null;
        if (!task) return false;
        const color = __tmGetPriorityAccentColor(__tmResolveTaskPriorityValue(task)) || '#a9afb8';
        const matchesSubtaskId = (value) => {
            const tid = String(value || '').trim();
            if (!tid) return false;
            if (aliases.has(tid)) return true;
            try {
                const resolvedId = String(__tmResolveTaskDetailEffectiveId(tid) || tid).trim();
                return !!resolvedId && aliases.has(resolvedId);
            } catch (e) {
                return false;
            }
        };
        const panels = [];
        const addPanel = (panel) => {
            if (panel instanceof HTMLElement && !panels.includes(panel)) panels.push(panel);
        };
        try {
            const modal = state.modal instanceof Element ? state.modal : null;
            addPanel(modal ? __tmResolveChecklistDetailPanel(modal).panel : null);
            addPanel(modal ? __tmResolveTaskDetailSheetPanel(modal) : null);
            addPanel(modal?.querySelector?.('#tmKanbanDetailPanel'));
        } catch (e) {}
        try { addPanel(document.getElementById('tm-task-detail-overlay')); } catch (e) {}
        let touched = false;
        panels.forEach((panel) => {
            if (!__tmIsTaskDetailRootUsable(panel, { requireConnected: true })) return;
            panel.querySelectorAll('[data-tm-detail-subtask-menu]').forEach((row) => {
                if (!(row instanceof HTMLElement)) return;
                const subtaskId = String(row.getAttribute('data-tm-detail-subtask-menu') || '').trim();
                if (!matchesSubtaskId(subtaskId)) return;
                const checkbox = row.querySelector('.tm-task-checkbox');
                if (checkbox instanceof HTMLInputElement) {
                    checkbox.style.setProperty('--tm-checklist-checkbox-color', color);
                    checkbox.style.borderColor = color;
                    touched = true;
                }
            });
        });
        return touched;
    }

    function __tmPatchTaskDetailPanelInPlace(panelEl, taskId, patch = {}) {
        const panel = panelEl instanceof Element ? panelEl : null;
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const isChecklistPanel = panel?.id === 'tmChecklistDetailPanel'
            || panel?.id === 'tmChecklistSheetPanel'
            || String(state.viewMode || '').trim() === 'checklist';
        const task = tid
            ? ((isChecklistPanel
                ? __tmGetChecklistDetailTaskById(tid, { includeWhiteboard: true })
                : __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true })) || null)
            : null;
        if (!(panel instanceof Element) || !tid || !task) return false;
        if (!__tmIsTaskDetailRootUsable(panel, { taskId: tid })) return false;
        const currentId = String(panel.dataset?.tmDetailTaskId || panel.__tmTaskDetailTaskId || panel.__tmTaskDetailTask?.id || '').trim();
        if (currentId && !__tmAreTaskDetailIdsEquivalent(currentId, tid)) return false;
        const hasLocationPatch = Object.prototype.hasOwnProperty.call(nextPatch, 'location');
        let locationChanged = false;
        if (hasLocationPatch) {
            // Location chips can update while an active editor defers the
            // structural rebuild needed for the parent line and heading layout.
            __tmSyncTaskDetailLocationInPlace(panel, task);
            const previousLocationSignature = String(panel.__tmTaskDetailLocationSignature || '').trim();
            const nextLocationSignature = __tmBuildTaskDetailLocationSignature(task);
            locationChanged = !!nextLocationSignature && previousLocationSignature !== nextLocationSignature;
        }
        let touched = false;

        try { panel.__tmTaskDetailTask = task; } catch (e) {}
        try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'repeatHistory')) {
            return false;
        }

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'content')) {
            const titleTextarea = panel.querySelector('[data-tm-detail="content"]');
            touched = __tmPatchTaskTitleEditor(titleTextarea, task) || touched;
        }

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'customStatus') || Object.prototype.hasOwnProperty.call(nextPatch, 'done')) {
            const statusOpt = __tmResolveTaskStatusDisplayOption(task, __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []), {
                fallbackColor: task?.done ? '#9e9e9e' : '#757575',
                fallbackName: task?.done ? __tmT("quickbar.done") : __tmT("homepage.toDo"),
            });
            const statusInput = panel.querySelector('input[type="hidden"][data-tm-detail="status"]');
            if (statusInput instanceof HTMLInputElement) statusInput.value = String(statusOpt.id || '').trim();
            const trigger = panel.querySelector('[data-tm-detail-status-trigger]');
            if (trigger instanceof HTMLElement) {
                trigger.setAttribute('style', __tmBuildStatusChipStyle(statusOpt.color));
                const labelEl = trigger.querySelector('.tm-task-detail-status-trigger__value');
                if (labelEl instanceof HTMLElement) labelEl.textContent = String(statusOpt.name || statusOpt.id || '').trim();
                touched = true;
            }
        }

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'priority')) {
            const priorityInput = panel.querySelector('input[type="hidden"][data-tm-detail="priority"]');
            if (priorityInput instanceof HTMLInputElement) priorityInput.value = String(task?.priority || '').trim();
            const trigger = panel.querySelector('[data-tm-detail-priority-trigger]');
            if (trigger instanceof HTMLElement) {
                trigger.setAttribute('style', __tmBuildPriorityChipStyle(String(task?.priority || '').trim() || 'none'));
                const valueEl = trigger.querySelector('.tm-task-detail-priority-trigger__value');
                if (valueEl instanceof HTMLElement) valueEl.innerHTML = __tmRenderPriorityJira(String(task?.priority || '').trim() || 'none', false);
                touched = true;
            }
        }

        const syncChipField = (field, value, kind = field) => {
            const input = panel.querySelector(`input[type="hidden"][data-tm-detail="${field}"]`);
            if (input instanceof HTMLInputElement) input.value = String(value || '').trim();
            const btn = (field === 'tomatoEstimateCount' || field === 'duration')
                ? panel.querySelector('[data-tm-detail-focus-summary-trigger]')
                : panel.querySelector(`[data-tm-detail-date-trigger="${field}"]`);
            if (btn instanceof HTMLElement) {
                btn.classList.toggle('has-value', !!String(value || '').trim());
            }
            const face = panel.querySelector(`[data-tm-detail-chip-face="${field}"]`);
            if (face instanceof HTMLElement) {
                face.innerHTML = __tmBuildTaskDetailCoreChipFace(kind, value);
                touched = true;
            }
        };
        const syncFocusSummaryChip = () => {
            const durationInput = panel.querySelector('input[type="hidden"][data-tm-detail="duration"]');
            const estimateInput = panel.querySelector('input[type="hidden"][data-tm-detail="tomatoEstimateCount"]');
            if (durationInput instanceof HTMLInputElement) durationInput.value = String(task?.duration || '').trim();
            const estimateValue = __tmGetTaskTomatoEstimateCount(task);
            if (estimateInput instanceof HTMLInputElement) estimateInput.value = estimateValue;
            const summaryText = __tmGetTaskTomatoSummaryText(task);
            const face = panel.querySelector('[data-tm-detail-chip-face="tomatoSummary"]');
            if (face instanceof HTMLElement) face.innerHTML = __tmBuildTaskDetailCoreChipFace('tomatoSummary', task);
            const trigger = panel.querySelector('[data-tm-detail-focus-summary-trigger]');
            if (trigger instanceof HTMLElement) trigger.classList.toggle('has-value', !!summaryText);
            touched = true;
        };
        const syncTaskCompleteAtChip = () => {
            const existing = panel.querySelector('[data-tm-detail-complete-at-chip]');
            const rawValue = __tmResolveTaskCompletedAtRaw(task);
            const text = __tmFormatTaskCompletedAtTime(rawValue);
            if (!text) {
                if (existing instanceof HTMLElement) {
                    existing.remove();
                    touched = true;
                }
                return;
            }
            if (existing instanceof HTMLElement) {
                const face = existing.querySelector('[data-tm-detail-chip-face="taskCompleteAt"]');
                if (face instanceof HTMLElement) face.innerHTML = __tmBuildTaskDetailCoreChipFace('taskCompleteAt', rawValue);
                existing.setAttribute('title', __tmT("task.completionTime2", { text: text }));
                existing.setAttribute('data-tm-floating-tooltip-label', __tmT("task.completionTime2", { text: text }));
                touched = true;
                return;
            }
            const coreMeta = panel.querySelector('.tm-task-detail-core-meta');
            if (!(coreMeta instanceof HTMLElement)) return;
            const template = document.createElement('template');
            template.innerHTML = __tmBuildTaskCompleteAtDetailChipHtml(task).trim();
            const chip = template.content.firstElementChild;
            if (!(chip instanceof HTMLElement)) return;
            const durationInput = coreMeta.querySelector('input[type="hidden"][data-tm-detail="duration"]');
            if (durationInput instanceof Element) coreMeta.insertBefore(chip, durationInput);
            else coreMeta.appendChild(chip);
            touched = true;
        };
        const syncTimeHubChip = () => {
            panel.querySelector('.tm-task-detail-core-meta')?.classList.toggle('tm-task-date-rollup', !!globalThis.__tmIsTaskDateRollup?.(task));
            const startBtn = panel.querySelector('[data-tm-detail-date-trigger="startDate"]');
            if (startBtn instanceof HTMLElement) startBtn.style.display = typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task) ? 'none' : '';
            const trigger = panel.querySelector('[data-tm-detail-time-hub-trigger]');
            const face = panel.querySelector('[data-tm-detail-chip-face="timeHub"]');
            if (!(trigger instanceof HTMLElement) && !(face instanceof HTMLElement)) return;
            const startDate = __tmNormalizeDateOnly(String(task?.startDate || task?.start_date || '').trim());
            const completionTime = __tmNormalizeDateOnly(String(task?.completionTime || task?.completion_time || '').trim());
            const reminderSnapshot = SettingsStore.data.enableTomatoIntegration ? __tmPeekTaskReminderSnapshotByAnyId(task) : null;
            const hasReminder = SettingsStore.data.enableTomatoIntegration && (reminderSnapshot?.hasReminder === true || __tmHasReminderMark(task));
            const repeatSummary = __tmGetTaskRepeatSummary(__tmGetTaskRepeatRule(task), { startDate, completionTime });
            const options = {
                startDate,
                completionTime,
                hasReminder,
                reminderText: hasReminder ? __tmFormatTaskDetailReminderText(task, reminderSnapshot) : '',
                scheduleText: String(panel.__tmTaskDetailTimeHubScheduleText || '').trim(),
                repeatSummary,
            };
            const hasValue = __tmTaskDetailTimeHubHasValue(task, options);
            const label = __tmGetTaskDetailTimeHubLabel(task, options);
            if (face instanceof HTMLElement) face.innerHTML = __tmBuildTaskDetailTimeHubFace(task, options);
            if (trigger instanceof HTMLElement) {
                trigger.classList.toggle('has-value', hasValue);
                try { __tmApplyTooltipAttrsToElement(trigger, label, { side: 'bottom' }); } catch (e) {}
                try { trigger.setAttribute('aria-label', label); } catch (e) {}
                try { trigger.removeAttribute('title'); } catch (e) {}
            }
            touched = true;
        };
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'startDate')) syncChipField('startDate', String(task?.startDate || task?.start_date || '').trim(), 'startDate');
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'completionTime')) syncChipField('completionTime', String(task?.completionTime || task?.completion_time || '').trim(), 'completionTime');
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'done') || Object.prototype.hasOwnProperty.call(nextPatch, 'taskCompleteAt')) syncTaskCompleteAtChip();
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'duration')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'tomatoEstimateCount')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'tomatoCount')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'tomatoMinutes')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'tomatoHours')) syncFocusSummaryChip();
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'startDate')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'completionTime')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'dateMode')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'repeatRule')) syncTimeHubChip();
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'repeatRule')
            || Object.prototype.hasOwnProperty.call(nextPatch, 'repeatState')) {
            const hubRefreshed = panel.__tmTaskDetailActiveInlinePopover?.__tmRefreshTaskTimeHubRepeat?.();
            touched = hubRefreshed === true || touched;
        }

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'pinned')) {
            const pinnedValue = !!(task?.pinned === true || task?.pinned === '1' || task?.pinned === 1 || String(task?.custom_pinned || '').trim() === '1');
            const pinnedInput = panel.querySelector('input[type="hidden"][data-tm-detail="pinned"]');
            if (pinnedInput instanceof HTMLInputElement) pinnedInput.value = pinnedValue ? '1' : '';
            const pinnedBtn = panel.querySelector('[data-tm-detail-pinned-toggle]');
            if (pinnedBtn instanceof HTMLElement) {
                pinnedBtn.classList.toggle('is-active', pinnedValue);
                const face = pinnedBtn.querySelector('[data-tm-detail-chip-face="pinned"]');
                if (face instanceof HTMLElement) face.innerHTML = __tmBuildTaskDetailCoreChipFace('pinned', pinnedValue ? '1' : '');
                touched = true;
            }
        }

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'remark')) {
            const remarkValue = __tmNormalizeRemarkMarkdown(__tmGetTaskDetailRemarkRaw(task));
            const textarea = panel.querySelector('textarea[data-tm-detail="remark"]');
            const isDraftActive = typeof __tmIsTaskDetailRemarkDraftActive === 'function'
                ? __tmIsTaskDetailRemarkDraftActive(panel)
                : textarea instanceof HTMLTextAreaElement && textarea === document.activeElement;
            if (textarea instanceof HTMLTextAreaElement) {
                try { __tmSyncTaskDetailRemarkTextareaSavedState(textarea, remarkValue); } catch (e) {}
                if (!isDraftActive) __tmSetRemarkTextareaExternalValue(textarea, remarkValue);
            }
            const preview = panel.querySelector('[data-tm-detail-remark-preview]');
            const remarkShell = panel.querySelector('[data-tm-detail-remark-shell]');
            const isEditingRemark = remarkShell instanceof HTMLElement && remarkShell.classList.contains('is-editing');
            if (preview instanceof HTMLElement && !isDraftActive && !isEditingRemark) {
                preview.innerHTML = __tmRenderRemarkMarkdown(remarkValue, { blockRefs: true });
                touched = true;
            }
        }

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'attachments')) {
            const section = panel.querySelector('[data-tm-detail-attachment-section]');
            if (section instanceof HTMLElement) {
                const expanded = section.dataset.tmExpanded === 'true';
                section.outerHTML = __tmBuildTaskDetailAttachmentSectionHtml(task, (label, tipOpts = {}) => __tmBuildTooltipAttrs(label, {
                    side: 'bottom',
                    ...((tipOpts && typeof tipOpts === 'object') ? tipOpts : {}),
                }), { expanded });
                touched = true;
            }
        }

        if (Object.prototype.hasOwnProperty.call(nextPatch, 'customFieldValues')) {
            const fieldIds = nextPatch.customFieldValues === true
                ? Array.from(__tmGetCustomFieldDefMap().keys()) : Object.keys(nextPatch.customFieldValues || {});
            fieldIds.forEach((fieldId) => {
                const fid = String(fieldId || '').trim();
                if (!fid) return;
                const field = __tmGetCustomFieldDefMap().get(fid);
                if (!field) return;
                const valueWrap = panel.querySelector(`[data-tm-detail-custom-field="${fid}"] .tm-task-detail-custom-field-value`);
                if (valueWrap instanceof HTMLElement) {
                    valueWrap.innerHTML = __tmBuildCustomFieldDisplayHtml(field, __tmGetTaskCustomFieldValue(task, fid), {
                        compactDate: true,
                        emptyText: __tmT("common.notSet"),
                        maxTags: String(field?.type || '').trim() === 'multi' ? 2 : 1,
                    });
                    touched = true;
                }
                const textarea = panel.querySelector(`textarea[data-tm-detail-custom-text-field="${fid}"]`);
                if (textarea instanceof HTMLTextAreaElement && textarea !== document.activeElement) {
                    textarea.value = String(__tmNormalizeCustomFieldValue(field, __tmGetTaskCustomFieldValue(task, fid)) || '').trim();
                    touched = true;
                }
            });
        }

        if (locationChanged) return false;
        if (hasLocationPatch) {
            try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
        }
        return touched;
    }

    function __tmScheduleTaskDetailForceRebuildRetry(rootEl, taskId, source = '') {
        const root = rootEl instanceof HTMLElement ? rootEl : null;
        const tid = String(taskId || '').trim();
        if (!(root instanceof HTMLElement) || !tid) return false;
        try { __tmSyncTaskDetailLocationInPlace(root, root.__tmTaskDetailTask); } catch (e) {}
        try {
            if (root.__tmTaskDetailForceRebuildRetryQueued === true) return true;
        } catch (e) {}
        const reasons = (() => {
            try { return __tmCollectTaskDetailFallbackDeferReasons(root); } catch (e) { return []; }
        })();
        let waitMs = 240;
        reasons.forEach((reason) => {
            const match = /^refresh-hold:(\d+)/.exec(String(reason || '').trim());
            if (!match) return;
            waitMs = Math.max(waitMs, Math.min(1400, Math.max(120, Number(match[1]) || 0) + 40));
        });
        try { root.__tmTaskDetailForceRebuildRetryQueued = true; } catch (e) {}
        try {

        } catch (e) {}
        try {
            setTimeout(() => {
                try { root.__tmTaskDetailForceRebuildRetryQueued = false; } catch (e) {}
                if (!root.isConnected) return;
                try {
                    const stillBusy = __tmShouldDeferTaskDetailFallback(root);
                    __tmRefreshVisibleTaskDetailForTask(tid, {
                        forceRebuild: true,
                        retry: !stillBusy,
                        source: String(source || '').trim() || 'detail-force-rebuild-retry',
                    });
                } catch (e) {}
            }, waitMs);
            return true;
        } catch (e) {
            try { root.__tmTaskDetailForceRebuildRetryQueued = false; } catch (e2) {}
        }
        return false;
    }

    const __TM_TASK_DETAIL_NON_VISUAL_PATCH_KEYS = new Set([
        'priorityScore',
        'allDayBottom',
        'milestone',
        'taskDateColor',
        'customTime',
    ]);

    function __tmRefreshVisibleTaskDetailForTask(taskId, options = {}) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const forceRebuild = opts.forceRebuild === true;
        const targetedPatch = !forceRebuild
            && opts.patch
            && typeof opts.patch === 'object'
            && !Array.isArray(opts.patch)
            && Object.keys(opts.patch).length > 0
            ? opts.patch
            : null;
        const patchKeys = targetedPatch ? Object.keys(targetedPatch) : [];
        if (targetedPatch && patchKeys.every((key) => __TM_TASK_DETAIL_NON_VISUAL_PATCH_KEYS.has(key))) return false;
        const refreshSource = String(opts.source || '').trim() || (forceRebuild ? 'visible-task-detail-force-rebuild' : 'visible-task-detail-refresh');
        try {

        } catch (e) {}
        let refreshed = false;
        const detailPatch = targetedPatch || defaultDetailPatch;
        const patchVisibleDetailPanel = (panel) => __tmPatchTaskDetailPanelInPlace(panel, tid, detailPatch);
        if (__tmIsChecklistSelectionContext(state.modal) && __tmAreTaskDetailIdsEquivalent(state.detailTaskId, tid)) {
            const notePanel = __tmResolveChecklistDetailPanel(state.modal).panel;
            const noteTask = __tmGetChecklistDetailTaskById(tid, { includeWhiteboard: true });
            if (notePanel instanceof HTMLElement && __tmKeepTaskDetailNoteViewDuringRefresh(notePanel, noteTask, tid)) {
                try { refreshed = !!patchVisibleDetailPanel(notePanel) || refreshed; } catch (e) {}
                refreshed = true;
            } else
            if (forceRebuild) {
                const panel = __tmResolveChecklistDetailPanel(state.modal).panel;
                if (panel instanceof HTMLElement
                    && __tmIsTaskDetailRootUsable(panel, { taskId: tid })
                    && opts.skipDefer !== true
                    && __tmShouldDeferTaskDetailFallback(panel)
                    && opts.retry !== true) {
                    const task = __tmGetChecklistDetailTaskById(tid, { includeWhiteboard: true });
                    try { if (task) panel.__tmTaskDetailTask = task; } catch (e) {}
                    try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}
                    refreshed = __tmScheduleTaskDetailForceRebuildRetry(panel, tid, `${refreshSource}:checklist`) || refreshed;
                } else {
                    refreshed = !!__tmRefreshChecklistSelectionInPlace(state.modal, `${refreshSource}:checklist`, { forceRebuild: true }) || refreshed;
                }
            } else {
                try {
                    const panel = __tmResolveChecklistDetailPanel(state.modal).panel;
                    const detailPatched = !!patchVisibleDetailPanel(panel);
refreshed = detailPatched || refreshed;
                } catch (e) {}
                if (!refreshed) {
                    const panel = __tmResolveChecklistDetailPanel(state.modal).panel;
                    if (!__tmIsTaskDetailRootUsable(panel, { taskId: tid })) {
} else {
                        const shouldDeferFallback = __tmShouldDeferTaskDetailFallback(panel);
                        if (shouldDeferFallback) {
                            const task = __tmGetChecklistDetailTaskById(tid, { includeWhiteboard: true });
                            try { if (panel instanceof HTMLElement && task) panel.__tmTaskDetailTask = task; } catch (e) {}
                            try { if (panel instanceof HTMLElement) panel.dataset.tmDetailTaskId = tid; } catch (e) {}
                            try {

                            } catch (e) {}
refreshed = !!task || refreshed;
                        } else {
                            try {

                            } catch (e) {}
refreshed = !!__tmRefreshChecklistSelectionInPlace(state.modal, 'visible-task-detail-fallback') || refreshed;
                        }
                    }
                }
            }
        }
        if (__tmAreTaskDetailIdsEquivalent(state.detailTaskId, tid)) {
            const notePanel = __tmResolveTaskDetailSheetPanel(state.modal);
            const noteTask = String(state.viewMode || '').trim() === 'checklist'
                ? __tmGetChecklistDetailTaskById(tid, { includeWhiteboard: true })
                : __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true });
            if (notePanel instanceof HTMLElement && __tmKeepTaskDetailNoteViewDuringRefresh(notePanel, noteTask, tid)) {
                try { refreshed = !!patchVisibleDetailPanel(notePanel) || refreshed; } catch (e) {}
                refreshed = true;
            } else
            if (forceRebuild) {
                const panel = __tmResolveTaskDetailSheetPanel(state.modal);
                if (panel instanceof HTMLElement
                    && __tmIsTaskDetailRootUsable(panel, { taskId: tid })
                    && opts.skipDefer !== true
                    && __tmShouldDeferTaskDetailFallback(panel)
                    && opts.retry !== true) {
                    const task = String(state.viewMode || '').trim() === 'checklist'
                        ? __tmGetChecklistDetailTaskById(tid, { includeWhiteboard: true })
                        : __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true });
                    try { if (task) panel.__tmTaskDetailTask = task; } catch (e) {}
                    try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}
                    refreshed = __tmScheduleTaskDetailForceRebuildRetry(panel, tid, `${refreshSource}:task-sheet`) || refreshed;
                } else {
                    refreshed = !!__tmRefreshTaskDetailSheetInPlace(state.modal, `${refreshSource}:task-sheet`, { forceRebuild: true }) || refreshed;
                }
            } else {
                try {
                    const panel = __tmResolveTaskDetailSheetPanel(state.modal);
                    if (panel instanceof HTMLElement) {
                        const detailPatched = !!patchVisibleDetailPanel(panel);
                        refreshed = detailPatched || refreshed;
                        if (!detailPatched) {
                            if (__tmIsTaskDetailRootUsable(panel, { taskId: tid }) && __tmShouldDeferTaskDetailFallback(panel)) {
                                const task = String(state.viewMode || '').trim() === 'checklist'
                                    ? __tmGetChecklistDetailTaskById(tid, { includeWhiteboard: true })
                                    : __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true });
                                try { if (task) panel.__tmTaskDetailTask = task; } catch (e) {}
                                try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}
                                try {

                                } catch (e) {}
                                refreshed = !!task || refreshed;
                            } else {
                                refreshed = !!__tmRefreshTaskDetailSheetInPlace(state.modal, 'visible-task-detail-fallback') || refreshed;
                            }
                        }
                    }
                } catch (e) {}
            }
        }
        if (__tmIsKanbanDetailHostMode() && __tmAreTaskDetailIdsEquivalent(state.kanbanDetailTaskId, tid)) {
            if (forceRebuild) {
                const panel = state.modal?.querySelector?.('#tmKanbanDetailPanel');
                const task = __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true });
                if (panel instanceof HTMLElement
                    && task
                    && __tmIsTaskDetailRootUsable(panel, { taskId: tid })
                    && opts.skipDefer !== true
                    && __tmShouldDeferTaskDetailFallback(panel)
                    && opts.retry !== true) {
                    try { panel.__tmTaskDetailTask = task; } catch (e) {}
                    try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}
                    refreshed = __tmScheduleTaskDetailForceRebuildRetry(panel, tid, `${refreshSource}:kanban`) || refreshed;
                } else if (task) {
                    refreshed = !!__tmRefreshKanbanDetailInPlace(state.modal, { source: `${refreshSource}:kanban` }) || refreshed;
                } else {
                    try { __tmCloseKanbanDetailFloating(); refreshed = true; } catch (e) {}
                }
            } else {
                const panel = state.modal?.querySelector?.('#tmKanbanDetailPanel');
                const detailPatched = !!patchVisibleDetailPanel(panel);
                refreshed = detailPatched || refreshed;
                if (!detailPatched) {
                    if (__tmIsTaskDetailRootUsable(panel, { taskId: tid }) && __tmShouldDeferTaskDetailFallback(panel)) {
                        const task = __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true });
                        try { if (task) panel.__tmTaskDetailTask = task; } catch (e) {}
                        try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}
                        try {

                        } catch (e) {}
                        refreshed = !!task || refreshed;
                    } else {
                        refreshed = !!__tmRefreshKanbanDetailInPlace(state.modal, { source: `${refreshSource}:kanban-fallback` }) || refreshed;
                    }
                }
            }
        }
        const overlay = document.getElementById('tm-task-detail-overlay');
        const overlayTaskId = String(overlay?.__tmTaskDetailTask?.id || overlay?.dataset?.tmDetailTaskId || '').trim();
        if (overlay instanceof HTMLElement
            && document.body.contains(overlay)
            && __tmIsTaskDetailRootUsable(overlay, { taskId: tid })
            && overlayTaskId
            && __tmAreTaskDetailIdsEquivalent(overlayTaskId, tid)) {
            try {
                const overlayScrollSnapshot = __tmCaptureStandaloneTaskDetailScrollSnapshot();
                if (forceRebuild) {
                    const task = __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true });
                    if (task && opts.skipDefer !== true && __tmShouldDeferTaskDetailFallback(overlay) && opts.retry !== true) {
                        try { overlay.__tmTaskDetailTask = task; } catch (e) {}
                        try { overlay.dataset.tmDetailTaskId = tid; } catch (e) {}
                        refreshed = __tmScheduleTaskDetailForceRebuildRetry(overlay, tid, `${refreshSource}:overlay`) || refreshed;
                    } else if (task) {
                        try {

                        } catch (e) {}
                        const overlayDraftSnapshot = __tmCaptureTaskDetailSubtaskDraftSnapshot(overlay, tid);
                        const overlayRemarkDraftSnapshot = __tmCaptureTaskDetailRemarkDraftSnapshot(overlay, tid);
                        try {

                        } catch (e) {}
                        try { __tmDestroyTaskDetailNoteViewForRoot(overlay, `${refreshSource}:overlay`); } catch (e) {}
                        overlay.innerHTML = __tmBuildTaskDetailInnerHtml(task, { embedded: false });
                        try { overlay.__tmTaskDetailTask = task; } catch (e) {}
                        try { overlay.dataset.tmDetailTaskId = tid; } catch (e) {}
                        __tmBindTaskDetailEditor(overlay, tid, {
                            embedded: false,
                            source: 'visible-task-detail-fallback:overlay',
                            onClose: typeof overlay.__tmTaskDetailOnClose === 'function' ? overlay.__tmTaskDetailOnClose : null,
                            task,
                        });
                        try { __tmRestoreTaskDetailSubtaskDraftSnapshot(overlay, overlayDraftSnapshot); } catch (e) {}
                        try { __tmRestoreTaskDetailRemarkDraftSnapshot(overlay, overlayRemarkDraftSnapshot); } catch (e) {}
                        try { __tmBindFloatingTooltips(overlay); } catch (e) {}
                        refreshed = true;
                    } else {
                        try {
                            const closeFn = typeof overlay.__tmTaskDetailOnClose === 'function' ? overlay.__tmTaskDetailOnClose : null;
                            if (closeFn) closeFn();
                            else overlay.remove();
                            refreshed = true;
                        } catch (e) {}
                    }
                } else {
                    const detailPatched = !!patchVisibleDetailPanel(overlay);
                    if (!detailPatched) {
                        const task = __tmGetTaskDetailTaskById(tid, { includeWhiteboard: true });
                        if (task && __tmShouldDeferTaskDetailFallback(overlay)) {
                            try { overlay.__tmTaskDetailTask = task; } catch (e) {}
                            try { overlay.dataset.tmDetailTaskId = tid; } catch (e) {}
                            try {

                            } catch (e) {}
                            refreshed = true;
                        } else if (task) {
                            try {

                            } catch (e) {}
                            const overlayDraftSnapshot = __tmCaptureTaskDetailSubtaskDraftSnapshot(overlay, tid);
                            const overlayRemarkDraftSnapshot = __tmCaptureTaskDetailRemarkDraftSnapshot(overlay, tid);
                            try {

                            } catch (e) {}
                            try { __tmDestroyTaskDetailNoteViewForRoot(overlay, 'visible-task-detail-fallback:overlay'); } catch (e) {}
                            overlay.innerHTML = __tmBuildTaskDetailInnerHtml(task, { embedded: false });
                            try { overlay.__tmTaskDetailTask = task; } catch (e) {}
                            try { overlay.dataset.tmDetailTaskId = tid; } catch (e) {}
                            __tmBindTaskDetailEditor(overlay, tid, {
                                embedded: false,
                                source: 'visible-task-detail-fallback:overlay',
                                onClose: typeof overlay.__tmTaskDetailOnClose === 'function' ? overlay.__tmTaskDetailOnClose : null,
                                task,
                            });
                            try { __tmRestoreTaskDetailSubtaskDraftSnapshot(overlay, overlayDraftSnapshot); } catch (e) {}
                            try { __tmRestoreTaskDetailRemarkDraftSnapshot(overlay, overlayRemarkDraftSnapshot); } catch (e) {}
                            try { __tmBindFloatingTooltips(overlay); } catch (e) {}
                            refreshed = true;
                        }
                    } else {
                        refreshed = true;
                    }
                }
                try { __tmRestoreStandaloneTaskDetailScrollSnapshot(overlayScrollSnapshot); } catch (e2) {}
            } catch (e) {}
        }
        try {

        } catch (e) {}
        return refreshed;
    }


    let __tmKanbanDetailOutsideClickHandler = null;
    let __tmKanbanDetailOutsidePointerDownHandler = null;
    let __tmKanbanDetailPointerStartedInside = false;
    let __tmKanbanDetailSyntheticClickSuppressCleanup = null;
    let __tmKanbanDetailRepositionHandler = null;
    let __tmKanbanDetailRepositionModal = null;
    let __tmKanbanDetailResizeObserver = null;

    function __tmClearKanbanDetailFloatingHandlers() {
        try { if (typeof __tmKanbanDetailSyntheticClickSuppressCleanup === 'function') __tmKanbanDetailSyntheticClickSuppressCleanup(); } catch (e) {}
        __tmKanbanDetailSyntheticClickSuppressCleanup = null;
        try {
            if (__tmKanbanDetailOutsideClickHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'click', __tmKanbanDetailOutsideClickHandler, false);
                __tmKanbanDetailOutsideClickHandler = null;
            }
            if (__tmKanbanDetailOutsidePointerDownHandler) {
                globalThis.__tmRuntimeEvents?.off?.(document, 'pointerdown', __tmKanbanDetailOutsidePointerDownHandler, true);
                __tmKanbanDetailOutsidePointerDownHandler = null;
            }
        } catch (e) {}
        __tmKanbanDetailPointerStartedInside = false;
        try {
            if (__tmKanbanDetailRepositionHandler && __tmKanbanDetailRepositionModal instanceof Element) {
                globalThis.__tmRuntimeEvents?.off?.(__tmKanbanDetailRepositionModal, 'scroll', __tmKanbanDetailRepositionHandler, true);
            }
        } catch (e) {}
        try {
            if (__tmKanbanDetailRepositionHandler) {
                globalThis.__tmRuntimeEvents?.off?.(window, 'resize', __tmKanbanDetailRepositionHandler, true);
            }
        } catch (e) {}
        __tmKanbanDetailRepositionHandler = null;
        __tmKanbanDetailRepositionModal = null;
        try { __tmKanbanDetailResizeObserver?.disconnect(); } catch (e) {}
        __tmKanbanDetailResizeObserver = null;
    }

    function __tmNormalizeKanbanDetailFloatHost(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof HTMLElement)) return null;
        let floats = [];
        try {
            floats = Array.from(modal.querySelectorAll('#tmKanbanDetailFloat'))
                .filter((el) => el instanceof HTMLElement);
        } catch (e) {
            floats = [];
        }
        if (!floats.length) return null;
        const hasPanel = (el) => !!(el instanceof HTMLElement && el.querySelector('#tmKanbanDetailPanel') instanceof HTMLElement);
        const preferred = floats.find((el) => el.parentElement === modal && hasPanel(el))
            || floats.find(hasPanel)
            || floats.find((el) => el.parentElement === modal)
            || floats[0];
        if (!(preferred instanceof HTMLElement)) return null;
        if (preferred.parentElement !== modal) {
            try { modal.appendChild(preferred); } catch (e) {}
        }
        floats.forEach((el) => {
            if (el === preferred) return;
            try { __tmDisposeTaskDetailRoot(el.querySelector('#tmKanbanDetailPanel')); } catch (e) {}
            try { el.remove(); } catch (e) {}
        });
        return preferred;
    }

    function __tmBindKanbanDetailSyntheticClickSuppress(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return null;
        let active = false;
        let movedOutside = false;
        let pointerId = NaN;
        let suppressClickUntil = 0;
        const suppressMs = 950;
        const getFloatPanel = () => {
            try { return modal.querySelector('#tmKanbanDetailFloat'); } catch (e) { return null; }
        };
        const isSamePointer = (ev) => {
            if (!Number.isFinite(pointerId)) return true;
            const cur = Number(ev?.pointerId);
            return !Number.isFinite(cur) || cur === pointerId;
        };
        const pointInsideFloat = (ev, floatPanel) => {
            const x = Number(ev?.clientX);
            const y = Number(ev?.clientY);
            if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
            try {
                const pointEl = document.elementFromPoint(x, y);
                return !!(pointEl instanceof Element && floatPanel instanceof Element && floatPanel.contains(pointEl));
            } catch (e) {
                return false;
            }
        };
        const onPointerDown = (ev) => {
            if (ev && typeof ev.button === 'number' && ev.button !== 0) return;
            const floatPanel = getFloatPanel();
            const target = __tmResolveTaskDetailEventElement(ev?.target);
            if (!(floatPanel instanceof Element) || !(target instanceof Element) || !floatPanel.contains(target)) return;
            active = true;
            movedOutside = false;
            pointerId = Number.isFinite(Number(ev?.pointerId)) ? Number(ev.pointerId) : NaN;
            suppressClickUntil = 0;
        };
        const onPointerMove = (ev) => {
            if (!active || !isSamePointer(ev)) return;
            const floatPanel = getFloatPanel();
            const target = __tmResolveTaskDetailEventElement(ev?.target);
            const inside = !!(target instanceof Element && floatPanel instanceof Element && floatPanel.contains(target))
                || pointInsideFloat(ev, floatPanel);
            if (!inside) {
                movedOutside = true;
                suppressClickUntil = Date.now() + suppressMs;
            }
        };
        const finishPointer = (ev, forceSuppress = false) => {
            if (!active || !isSamePointer(ev)) return;
            const floatPanel = getFloatPanel();
            const target = __tmResolveTaskDetailEventElement(ev?.target);
            const finalOutside = !!(ev && floatPanel instanceof Element && target instanceof Element
                && !floatPanel.contains(target)
                && !pointInsideFloat(ev, floatPanel));
            if (forceSuppress || movedOutside || finalOutside) {
                suppressClickUntil = Math.max(suppressClickUntil, Date.now() + suppressMs);
            }
            active = false;
            pointerId = NaN;
        };
        const onClick = (ev) => {
            if (Date.now() > suppressClickUntil) return;
            suppressClickUntil = 0;
            __tmKanbanDetailPointerStartedInside = false;
            try { ev.preventDefault?.(); } catch (e) {}
            try { ev.stopPropagation?.(); } catch (e) {}
            try { ev.stopImmediatePropagation?.(); } catch (e) {}
        };
        const onPointerUp = (ev) => finishPointer(ev, false);
        const onPointerCancel = (ev) => finishPointer(ev, true);
        try { document.addEventListener('pointerdown', onPointerDown, true); } catch (e) {}
        try { document.addEventListener('pointermove', onPointerMove, true); } catch (e) {}
        try { document.addEventListener('pointerup', onPointerUp, true); } catch (e) {}
        try { document.addEventListener('pointercancel', onPointerCancel, true); } catch (e) {}
        try { document.addEventListener('click', onClick, true); } catch (e) {}
        try { window.addEventListener('pointerup', onPointerUp, true); } catch (e) {}
        try { window.addEventListener('pointercancel', onPointerCancel, true); } catch (e) {}
        return () => {
            try { document.removeEventListener('pointerdown', onPointerDown, true); } catch (e) {}
            try { document.removeEventListener('pointermove', onPointerMove, true); } catch (e) {}
            try { document.removeEventListener('pointerup', onPointerUp, true); } catch (e) {}
            try { document.removeEventListener('pointercancel', onPointerCancel, true); } catch (e) {}
            try { document.removeEventListener('click', onClick, true); } catch (e) {}
            try { window.removeEventListener('pointerup', onPointerUp, true); } catch (e) {}
            try { window.removeEventListener('pointercancel', onPointerCancel, true); } catch (e) {}
        };
    }

    function __tmBindKanbanDetailFloatingHandlers(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return false;
        if (!(modal.querySelector('#tmKanbanDetailFloat') instanceof Element)) return false;
        __tmClearKanbanDetailFloatingHandlers();
        __tmKanbanDetailSyntheticClickSuppressCleanup = __tmBindKanbanDetailSyntheticClickSuppress(modal);
        __tmKanbanDetailOutsidePointerDownHandler = (ev) => {
            const floatPanel = modal.querySelector('#tmKanbanDetailFloat');
            const target = ev?.target;
            __tmKanbanDetailPointerStartedInside = !!(target instanceof Element && (
                (floatPanel instanceof Element && floatPanel.contains(target))
                || __tmIsTaskDetailNoteViewEventTarget(target)
                || !!target.closest('.tm-task-detail-inline-popover,.tm-inline-editor')
            ));
        };
        __tmKanbanDetailOutsideClickHandler = (ev) => {
            const floatPanel = modal.querySelector('#tmKanbanDetailFloat');
            if (!(floatPanel instanceof Element)) return;
            const target = ev?.target;
            if (!(target instanceof Element)) return;
            if (__tmKanbanDetailPointerStartedInside) {
                __tmKanbanDetailPointerStartedInside = false;
                return;
            }
            if (floatPanel.contains(target)) return;
            if (target.closest('.tm-kanban-more')) return;
            if (__tmIsTaskDetailNoteViewEventTarget(target)) return;
            if (target.closest('.tm-task-detail-inline-popover,.tm-inline-editor')) return;
            __tmCloseKanbanDetailFloating();
        };
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'pointerdown', __tmKanbanDetailOutsidePointerDownHandler, true); } catch (e) {}
        try { globalThis.__tmRuntimeEvents?.on?.(document, 'click', __tmKanbanDetailOutsideClickHandler, false); } catch (e) {}
        __tmKanbanDetailRepositionHandler = () => {
            try { __tmPositionKanbanDetailFloat(modal); } catch (e) {}
        };
        __tmKanbanDetailRepositionModal = modal;
        try { globalThis.__tmRuntimeEvents?.on?.(modal, 'scroll', __tmKanbanDetailRepositionHandler, true); } catch (e) {}
        try { globalThis.__tmRuntimeEvents?.on?.(window, 'resize', __tmKanbanDetailRepositionHandler, true); } catch (e) {}
        if (typeof ResizeObserver === 'function') {
            try {
                __tmKanbanDetailResizeObserver = new ResizeObserver(__tmKanbanDetailRepositionHandler);
                __tmKanbanDetailResizeObserver.observe(modal);
            } catch (e) {}
        }
        return true;
    }

    async function __tmCloseKanbanDetailFloating() {
        if (!String(state.kanbanDetailTaskId || '').trim()) return true;
        const modal = state.modal instanceof Element ? state.modal : null;
        const floatPanel = modal ? __tmNormalizeKanbanDetailFloatHost(modal) : null;
        const panel = modal?.querySelector?.('#tmKanbanDetailPanel');
        return await __tmRunTaskDetailClose(panel, async () => {
            try { __tmClearTaskDetailNoteViewState('kanban', state.kanbanDetailTaskId, 'kanban-detail-close'); } catch (e) {}
            state.kanbanDetailTaskId = '';
            state.kanbanDetailAnchorTaskId = '';
            state.kanbanDetailAnchorColumnKey = '';
            try { __tmClearKanbanDetailFloatingHandlers(); } catch (e) {}
            if (floatPanel instanceof HTMLElement) {
                try { __tmDisposeTaskDetailRoot(panel); } catch (e) {}
                try { __tmAnimatePopupOutAndRemove(floatPanel, { duration: 110 }); } catch (e) {
                    try { floatPanel.remove(); } catch (e2) {}
                }
                return;
            }
            render();
        }, { holdMs: 900 });
    }

    function __tmCaptureKanbanDetailScrollSnapshot(modalEl) {
        try {
            const modal = modalEl instanceof Element ? modalEl : state.modal;
            if (!(modal instanceof Element)) return null;
            if (!__tmIsKanbanDetailHostMode()) return null;
            __tmNormalizeKanbanDetailFloatHost(modal);
            const panel = modal.querySelector('#tmKanbanDetailPanel');
            if (!(panel instanceof HTMLElement)) return null;
            const selectedId = String(panel.dataset.tmDetailTaskId || state.kanbanDetailTaskId || '').trim();
            if (!selectedId) return null;
            return {
                top: Number(panel.scrollTop || 0),
                left: Number(panel.scrollLeft || 0),
                selectedId,
            };
        } catch (e) {
            return null;
        }
    }

    function __tmRestoreKanbanDetailScrollSnapshot(snapshot, modalEl) {
        if (!snapshot || !String(snapshot.selectedId || '').trim()) return;
        const restore = () => {
            try {
                const modal = modalEl instanceof Element ? modalEl : state.modal;
                if (!(modal instanceof Element)) return;
                if (!__tmIsKanbanDetailHostMode()) return;
                if (!__tmAreTaskDetailIdsEquivalent(state.kanbanDetailTaskId, snapshot.selectedId)) return;
                const panel = modal.querySelector('#tmKanbanDetailPanel');
                if (!(panel instanceof HTMLElement)) return;
                panel.scrollTop = Number(snapshot.top || 0);
                panel.scrollLeft = Number(snapshot.left || 0);
            } catch (e) {}
        };
        try { restore(); } catch (e) {}
        try { requestAnimationFrame(restore); } catch (e) {}
        try { setTimeout(restore, 30); } catch (e) {}
        try { setTimeout(restore, 90); } catch (e) {}
    }

    function __tmPositionKanbanDetailFloat(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return false;
        const panel = __tmNormalizeKanbanDetailFloatHost(modal) || modal.querySelector('#tmKanbanDetailFloat');
        const selectedId = String(state.kanbanDetailTaskId || '').trim();
        const anchorId = String(state.kanbanDetailAnchorTaskId || selectedId).trim();
        const anchorColumnKey = String(state.kanbanDetailAnchorColumnKey || '').trim();
        const cardSelector = anchorId ? `.tm-kanban-card[data-id="${CSS.escape(anchorId)}"]` : '';
        const scopedCard = anchorColumnKey && cardSelector
            ? modal.querySelector(`.tm-kanban-col[data-col-key="${CSS.escape(anchorColumnKey)}"] ${cardSelector}`)
            : null;
        // A task may appear in several combination-board lanes. Keep the
        // floating detail beside the card that the user actually clicked.
        const card = scopedCard || (cardSelector ? modal.querySelector(cardSelector) : null);
        if (!(panel instanceof HTMLElement) || !(card instanceof HTMLElement)) return false;

        const cardRect = card.getBoundingClientRect();
        if (card.hidden || cardRect.width <= 0 || cardRect.height <= 0) return false;

        const modalRect = modal.getBoundingClientRect();
        const viewportW = Number(window.innerWidth || document.documentElement.clientWidth || 0) || 0;
        const viewportH = Number(window.innerHeight || document.documentElement.clientHeight || 0) || 0;
        const boundsLeft = Math.max(0, modalRect.left);
        const boundsTop = Math.max(0, modalRect.top);
        const boundsRight = Math.min(viewportW, modalRect.right);
        const boundsBottom = Math.min(viewportH, modalRect.bottom);
        if (boundsRight <= boundsLeft || boundsBottom <= boundsTop) return false;
        const gap = 12;
        const margin = 12;

        const prevVisibility = panel.style.visibility;
        const prevPointerEvents = panel.style.pointerEvents;
        const prevTransform = panel.style.transform;
        panel.style.visibility = 'hidden';
        panel.style.pointerEvents = 'none';
        panel.style.transform = 'none';
        panel.style.left = '24px';
        panel.style.top = '24px';
        panel.style.maxWidth = `${Math.max(0, boundsRight - boundsLeft - margin * 2)}px`;
        panel.style.maxHeight = `${Math.max(0, boundsBottom - boundsTop - margin * 2)}px`;

        const panelRect = panel.getBoundingClientRect();
        const fixedOriginLeft = Math.round(panelRect.left - 24);
        const fixedOriginTop = Math.round(panelRect.top - 24);
        const panelW = Math.round(panelRect.width || 380);
        const rightSpace = boundsRight - cardRect.right - gap - margin;
        const leftSpace = cardRect.left - boundsLeft - gap - margin;
        const preferRight = rightSpace >= panelW || (leftSpace < panelW && rightSpace >= leftSpace);
        let left = preferRight
            ? (cardRect.right + gap)
            : (cardRect.left - panelW - gap);
        const minLeft = boundsLeft + margin;
        left = Math.max(minLeft, Math.min(left, Math.max(minLeft, boundsRight - panelW - margin)));

        let top = Math.round(cardRect.top);
        const minTop = boundsTop + margin;
        const panelH = Math.round(panelRect.height || 480);
        const maxTop = Math.max(minTop, boundsBottom - panelH - margin);
        top = Math.max(minTop, Math.min(top, maxTop));
        const maxHeight = Math.max(0, boundsBottom - top - margin);

        panel.style.left = `${Math.round(left - fixedOriginLeft)}px`;
        panel.style.top = `${Math.round(top - fixedOriginTop)}px`;
        panel.style.maxHeight = `${Math.round(maxHeight)}px`;
        panel.style.visibility = prevVisibility || '';
        panel.style.pointerEvents = prevPointerEvents || '';
        panel.style.transform = prevTransform || '';
        return true;
    }

    function __tmScheduleKanbanDetailFloatSettledPosition(modalEl, options = {}) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return;
        const floatPanel = __tmNormalizeKanbanDetailFloatHost(modal) || modal.querySelector('#tmKanbanDetailFloat');
        if (!(floatPanel instanceof HTMLElement)) return;
        const opts = (options && typeof options === 'object') ? options : {};
        const hideDuringSettle = opts.hideDuringSettle === true;
        const onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
        const settleMs = Math.max(0, Number(opts.settleMs) || (hideDuringSettle ? 90 : 160));
        const settleToken = (Number(floatPanel.__tmKanbanDetailSettleToken || 0) || 0) + 1;
        let finished = false;
        try { floatPanel.__tmKanbanDetailSettleToken = settleToken; } catch (e) {}
        try { floatPanel.classList.add('tm-kanban-detail-float--settling'); } catch (e) {}
        if (hideDuringSettle) {
            try { floatPanel.classList.add('tm-kanban-detail-float--preopen'); } catch (e) {}
        }
        const run = (force = false) => {
            try {
                if (!force && finished) return;
                if (Number(floatPanel.__tmKanbanDetailSettleToken || 0) !== settleToken) return;
                if (!__tmIsKanbanDetailHostMode()) return;
                if (!String(state.kanbanDetailTaskId || '').trim()) return;
                if (!(modal.querySelector('#tmKanbanDetailFloat') instanceof HTMLElement)) return;
                __tmPositionKanbanDetailFloat(modal);
            } catch (e) {}
        };
        const finish = () => {
            try {
                if (Number(floatPanel.__tmKanbanDetailSettleToken || 0) === settleToken) {
                    if (hideDuringSettle) run(true);
                    finished = true;
                    floatPanel.classList.remove('tm-kanban-detail-float--settling');
                    if (hideDuringSettle) floatPanel.classList.remove('tm-kanban-detail-float--preopen');
                    if (onFinish) onFinish();
                } else {
                    finished = true;
                }
            } catch (e) {}
        };
        try { run(); } catch (e) {}
        try { requestAnimationFrame(run); } catch (e) {}
        try { requestAnimationFrame(() => requestAnimationFrame(run)); } catch (e) {}
        try { setTimeout(finish, settleMs); } catch (e) {}
    }

    function __tmRefreshKanbanDetailInPlace(modalEl, options = {}) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) return false;
        if (!__tmIsKanbanDetailHostMode()) return false;
        __tmNormalizeKanbanDetailFloatHost(modal);
        const panel = modal.querySelector('#tmKanbanDetailPanel');
        const rawSelectedId = String(state.kanbanDetailTaskId || '').trim();
        const selectedId = __tmResolveTaskDetailEffectiveId(rawSelectedId) || rawSelectedId;
        if (selectedId && selectedId !== rawSelectedId) {
            try { state.kanbanDetailTaskId = selectedId; } catch (e) {}
            try { state.kanbanDetailAnchorTaskId = selectedId; } catch (e) {}
        }
        const task = selectedId
            ? (__tmGetTaskDetailTaskById(selectedId, { includePending: true, preferPending: true })
                || (rawSelectedId && rawSelectedId !== selectedId
                    ? __tmGetTaskDetailTaskById(rawSelectedId, { includePending: true, preferPending: true })
                    : null))
            : null;
        const opts = (options && typeof options === 'object') ? options : {};
        const refreshSource = String(opts.source || '').trim() || 'unknown';
        const shouldSchedulePosition = opts.schedulePosition !== false;
        const detailScrollSnapshot = opts.scrollSnapshot || __tmCaptureKanbanDetailScrollSnapshot(modal);
        if (!(panel instanceof HTMLElement) || !task) {
            __tmClearKanbanDetailFloatingHandlers();
            return false;
        }
        if (__tmShouldPreserveTaskDetailEditorDuringRefresh(panel, selectedId)) {
            try { panel.__tmTaskDetailTask = task; } catch (e) {}
            try { __tmSyncTaskDetailLocationInPlace(panel, task); } catch (e) {}
            try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
            try { __tmBindKanbanDetailFloatingHandlers(modal); } catch (e) {}
            if (shouldSchedulePosition) {
                try { __tmScheduleKanbanDetailFloatSettledPosition(modal); } catch (e) {}
            }
            return true;
        }
        if (__tmKeepTaskDetailNoteViewDuringRefresh(panel, task, selectedId)) {
            try { __tmBindKanbanDetailFloatingHandlers(modal); } catch (e) {}
            if (shouldSchedulePosition) {
                try { __tmScheduleKanbanDetailFloatSettledPosition(modal); } catch (e) {}
            }
            return true;
        }
        if (!__tmIsTaskDetailRootUsable(panel, { taskId: selectedId })) return false;
        const detailDraftSnapshot = __tmCaptureTaskDetailSubtaskDraftSnapshot(panel, selectedId);
        const remarkDraftSnapshot = __tmCaptureTaskDetailRemarkDraftSnapshot(panel, selectedId);
        try {

        } catch (e) {}
        const renderNoteView = !!__tmShouldRenderTaskDetailNoteView('kanban', task);
        if (!renderNoteView) {
            try { __tmDestroyTaskDetailNoteViewForRoot(panel, `kanban-detail-refresh:${refreshSource}`); } catch (e) {}
        }
        panel.innerHTML = renderNoteView
            ? __tmBuildTaskDetailNoteViewInnerHtml(task, { embedded: true, floating: true })
            : __tmBuildTaskDetailInnerHtml(task, { embedded: true, floating: true });
        try { panel.__tmTaskDetailTask = task; } catch (e) {}
        try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
        try { panel.dataset.tmDetailTaskId = selectedId; } catch (e) {}
        __tmBindTaskDetailEditor(panel, selectedId, {
            embedded: true,
            source: `kanban-detail-refresh:${refreshSource}`,
            task,
            onClose: () => {
                return __tmCloseKanbanDetailFloating();
            }
        });
        try { __tmRestoreTaskDetailSubtaskDraftSnapshot(panel, detailDraftSnapshot); } catch (e) {}
        try { __tmRestoreTaskDetailRemarkDraftSnapshot(panel, remarkDraftSnapshot); } catch (e) {}
        try { __tmBindKanbanDetailFloatingHandlers(modal); } catch (e) {}
        if (shouldSchedulePosition) {
            try { __tmScheduleKanbanDetailFloatSettledPosition(modal); } catch (e) {}
        }
        if (detailScrollSnapshot && __tmAreTaskDetailIdsEquivalent(detailScrollSnapshot.selectedId, selectedId)) {
            __tmRestoreKanbanDetailScrollSnapshot(detailScrollSnapshot, modal);
        }
        return true;
    }

    function __tmOpenKanbanDetailFloatingInPlace(taskId, modalEl = null, options = {}) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        const opts = (options && typeof options === 'object') ? options : {};
        const rawTid = String(taskId || '').trim();
        const tid = __tmResolveTaskDetailEffectiveId(rawTid) || rawTid;
        if (!(modal instanceof Element) || !tid) return false;
        if (!__tmIsKanbanDetailHostMode()) return false;
        const body = modal.querySelector('.tm-body.tm-body--kanban');
        if (!(body instanceof HTMLElement)) return false;
        __tmNormalizeKanbanDetailFloatHost(modal);
        const projectedTask = globalThis.__tmTaskStore?.getProjected?.(tid) || null;
        const suppliedTask = (opts.task && typeof opts.task === 'object') ? opts.task : null;
        const suppliedTaskId = String(suppliedTask?.id || suppliedTask?.blockId || '').trim();
        const suppliedTaskMatches = !!suppliedTask
            && (!suppliedTaskId || __tmAreTaskDetailIdsEquivalent(suppliedTaskId, tid));
        const projectedDocId = String(projectedTask?.root_id || projectedTask?.docId || '').trim();
        const projectedDocName = String(projectedTask?.docName || projectedTask?.doc_name || '').trim();
        const suppliedDocId = String(suppliedTask?.root_id || suppliedTask?.docId || '').trim();
        const suppliedDocName = String(suppliedTask?.docName || suppliedTask?.doc_name || '').trim();
        const suppliedLocationStale = suppliedTaskMatches && !!projectedDocName && (
            (!!projectedDocId && !!suppliedDocId && projectedDocId !== suppliedDocId)
            || (!!suppliedDocName && suppliedDocName !== projectedDocName)
        );
        const task = (suppliedTaskMatches && !suppliedLocationStale
            ? suppliedTask
            : null)
            || __tmGetTaskDetailTaskById(tid, { includePending: true, preferPending: true })
            || (rawTid && rawTid !== tid
                ? __tmGetTaskDetailTaskById(rawTid, { includePending: true, preferPending: true })
                : null)
            || null;
        if (!task) return false;

        try {
            const currentNote = __tmGetTaskDetailNoteViewState('kanban');
            if (currentNote && !__tmAreTaskDetailIdsEquivalent(currentNote.taskId, tid)) {
                __tmClearTaskDetailNoteViewState('kanban', '', 'kanban-detail-open-other-task');
            }
        } catch (e) {}
        state.kanbanDetailTaskId = tid;
        state.kanbanDetailAnchorTaskId = tid;
        state.kanbanDetailAnchorColumnKey = String(opts.anchorColumnKey || '').trim();

        let floatPanel = modal.querySelector('#tmKanbanDetailFloat');
        let panel = modal.querySelector('#tmKanbanDetailPanel');
        if (!(floatPanel instanceof HTMLElement)) {
            floatPanel = document.createElement('aside');
            floatPanel.className = 'tm-kanban-detail-float';
            floatPanel.id = 'tmKanbanDetailFloat';
        }
        if (!(panel instanceof HTMLElement)) {
            panel = document.createElement('div');
            panel.className = 'tm-kanban-detail-float__body';
            panel.id = 'tmKanbanDetailPanel';
            floatPanel.replaceChildren(panel);
        } else if (panel.parentElement !== floatPanel) {
            floatPanel.replaceChildren(panel);
        }
        const isNewFloatPanel = !floatPanel.isConnected;
        if (isNewFloatPanel) {
            try { floatPanel.classList.add('tm-kanban-detail-float--preopen'); } catch (e) {}
            modal.appendChild(floatPanel);
        }

        if (!isNewFloatPanel && __tmKeepTaskDetailNoteViewDuringRefresh(panel, task, tid)) {
            try { __tmBindKanbanDetailFloatingHandlers(modal); } catch (e) {}
            try { __tmAnimatePopupIn(floatPanel, { origin: 'top-left', duration: 120 }); } catch (e) {}
            try { __tmScheduleKanbanDetailFloatSettledPosition(modal); } catch (e) {}
            return true;
        }

        try { __tmDestroyTaskDetailNoteViewForRoot(panel, 'kanban-detail-open-in-place'); } catch (e) {}
        panel.innerHTML = __tmBuildTaskDetailInnerHtml(task, { embedded: true, floating: true });
        try { panel.__tmTaskDetailTask = task; } catch (e) {}
        try { __tmRememberTaskDetailLocationSignature(panel, task); } catch (e) {}
        try { panel.dataset.tmDetailTaskId = tid; } catch (e) {}
        __tmBindTaskDetailEditor(panel, tid, {
            embedded: true,
            source: 'kanban-detail-open-in-place',
            task,
            onClose: () => {
                return __tmCloseKanbanDetailFloating();
            }
        });
        try { __tmBindKanbanDetailFloatingHandlers(modal); } catch (e) {}
        if (isNewFloatPanel) {
            try {
                __tmScheduleKanbanDetailFloatSettledPosition(modal, {
                    hideDuringSettle: true,
                    settleMs: 90,
                    onFinish: () => {
                        try { __tmAnimatePopupIn(floatPanel, { origin: 'top-left', duration: 120 }); } catch (e) {}
                    },
                });
            } catch (e) {}
        } else {
            try { __tmAnimatePopupIn(floatPanel, { origin: 'top-left', duration: 120 }); } catch (e) {}
            try { __tmScheduleKanbanDetailFloatSettledPosition(modal); } catch (e) {}
        }
        return true;
    }

    function __tmChecklistUseSheetMode(modalEl) {
        return globalThis.__tmViewPolicy?.shouldUseChecklistSheetMode?.(modalEl)
            ?? (() => {
                if (state.__tmCalendarSidebarChecklistRender === true) return true;
                if (__tmHasCalendarSidebarChecklist(modalEl)) return true;
                if (String(state.viewMode || '').trim() === 'checklist' && __tmShouldShowCalendarSideDock()) {
                    return true;
                }
                const modal = modalEl instanceof Element ? modalEl : state.modal;
                const modalWidth = Number(modal?.clientWidth || 0);
                if (__tmIsMobileDevice()) return true;
                if (modalWidth > 0) return modalWidth <= 768;
                return (Number(window.innerWidth || 0) > 0) ? window.innerWidth <= 768 : false;
            })();
    }

    function __tmResolveChecklistDetailPanel(modalEl, options = {}) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        if (!(modal instanceof Element)) {
            return { panel: null, sheetMode: false, preferredSheetMode: false };
        }
        const preferredSheetMode = options && Object.prototype.hasOwnProperty.call(options, 'preferSheetMode')
            ? !!options.preferSheetMode
            : __tmChecklistUseSheetMode(modal);
        let panel = modal.querySelector(preferredSheetMode ? '#tmChecklistSheetPanel' : '#tmChecklistDetailPanel');
        let sheetMode = preferredSheetMode;
        if (!(panel instanceof HTMLElement)) {
            const fallback = modal.querySelector(preferredSheetMode ? '#tmChecklistDetailPanel' : '#tmChecklistSheetPanel');
            if (fallback instanceof HTMLElement) {
                panel = fallback;
                sheetMode = String(fallback.id || '').trim() === 'tmChecklistSheetPanel';
            }
        }
        return {
            panel: panel instanceof HTMLElement ? panel : null,
            sheetMode,
            preferredSheetMode,
        };
    }

    var __tmTaskDetailMutationBridgeState = globalThis.__tmTaskDetailMutationBridgeState || {
        unsubscribe: null,
        queued: false,
        ids: new Set(),
        seq: 0,
        source: '',
    };
    globalThis.__tmTaskDetailMutationBridgeState = __tmTaskDetailMutationBridgeState;

    function __tmAddTaskDetailMutationId(ids, value) {
        if (!(ids instanceof Set)) return;
        const addOne = (raw) => {
            const tid = String(raw || '').trim();
            if (tid) ids.add(tid);
        };
        const rawId = String(value || '').trim();
        if (!rawId) return;
        addOne(rawId);
        try { addOne(__tmResolveTaskDetailEffectiveId(rawId)); } catch (e) {}
        try {
            const aliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(rawId);
            (Array.isArray(aliases) ? aliases : []).forEach(addOne);
        } catch (e) {}
        try {
            const aliases = globalThis.__tmTaskStore?.getAliases?.(rawId);
            (Array.isArray(aliases) ? aliases : []).forEach(addOne);
        } catch (e) {}
    }

    function __tmCollectVisibleTaskDetailTargetIds() {
        const ids = new Set();
        const add = (id) => __tmAddTaskDetailMutationId(ids, id);
        try { add(state.detailTaskId); } catch (e) {}
        try { add(state.kanbanDetailTaskId); } catch (e) {}
        try {
            const modal = state.modal instanceof Element ? state.modal : null;
            const checklistPanel = modal ? __tmResolveChecklistDetailPanel(modal).panel : null;
            add(checklistPanel?.dataset?.tmDetailTaskId || checklistPanel?.__tmTaskDetailTaskId || checklistPanel?.__tmTaskDetailTask?.id);
            const sheetPanel = modal ? __tmResolveTaskDetailSheetPanel(modal) : null;
            add(sheetPanel?.dataset?.tmDetailTaskId || sheetPanel?.__tmTaskDetailTaskId || sheetPanel?.__tmTaskDetailTask?.id);
            const kanbanPanel = modal?.querySelector?.('#tmKanbanDetailPanel');
            add(kanbanPanel?.dataset?.tmDetailTaskId || kanbanPanel?.__tmTaskDetailTaskId || kanbanPanel?.__tmTaskDetailTask?.id);
        } catch (e) {}
        try {
            const overlay = document.getElementById('tm-task-detail-overlay');
            add(overlay?.dataset?.tmDetailTaskId || overlay?.__tmTaskDetailTaskId || overlay?.__tmTaskDetailTask?.id);
        } catch (e) {}
        return Array.from(ids).filter(Boolean);
    }

    function __tmCollectVisibleTaskDetailRoots() {
        const roots = new Set();
        const addRoot = (root) => {
            if (root instanceof HTMLElement && root.isConnected) roots.add(root);
        };
        try {
            const modal = state.modal instanceof Element ? state.modal : null;
            addRoot(modal ? __tmResolveChecklistDetailPanel(modal).panel : null);
            addRoot(modal ? __tmResolveTaskDetailSheetPanel(modal) : null);
            addRoot(modal?.querySelector?.('#tmKanbanDetailPanel'));
        } catch (e) {}
        try { addRoot(document.getElementById('tm-task-detail-overlay')); } catch (e) {}
        return Array.from(roots);
    }

    function __tmDismissVisibleTaskDetailsForDeletedIds(taskIds = []) {
        const deletedIds = new Set();
        (Array.isArray(taskIds) ? taskIds : [taskIds]).forEach((id) => __tmAddTaskDetailMutationId(deletedIds, id));
        if (!deletedIds.size) return false;
        let dismissed = 0;
        __tmCollectVisibleTaskDetailRoots().forEach((root) => {
            const rootIds = new Set();
            const rootTaskId = String(__tmResolveTaskDetailRootTaskId(root) || '').trim();
            __tmAddTaskDetailMutationId(rootIds, rootTaskId);
            if (!Array.from(rootIds).some((id) => deletedIds.has(id))) return;
            if (typeof root.__tmTaskDetailClose !== 'function') {
                return;
            }
            dismissed += 1;
            root.__tmTaskDetailSkipCloseFlush = true;
            Promise.resolve(root.__tmTaskDetailClose()).catch(() => null).finally(() => {
                try { delete root.__tmTaskDetailSkipCloseFlush; } catch (e) {}
            });
        });
        return dismissed > 0;
    }
    globalThis.__tmDismissVisibleTaskDetailsForDeletedIds = __tmDismissVisibleTaskDetailsForDeletedIds;

    function __tmProjectVisibleTaskDetailSubtasks(affectedTaskIds = [], options = {}) {
        const ids = Array.from(new Set((Array.isArray(affectedTaskIds) ? affectedTaskIds : [affectedTaskIds])
            .map((id) => String(id || '').trim())
            .filter(Boolean)));
        if (!ids.length) return false;
        const roots = __tmCollectVisibleTaskDetailRoots();
        let matched = 0;
        let failed = 0;
        roots.forEach((root) => {
            try {
                if (typeof root.__tmTaskDetailProjectSubtasks !== 'function') return;
                const result = root.__tmTaskDetailProjectSubtasks(ids, options);
                if (result == null) return;
                matched += 1;
                if (result !== true) failed += 1;
            } catch (e) {}
        });
        return matched > 0 && failed === 0;
    }
    globalThis.__tmProjectVisibleTaskDetailSubtasks = __tmProjectVisibleTaskDetailSubtasks;

    function __tmInstallTaskDetailMutationBridge() {
        const bridge = __tmTaskDetailMutationBridgeState;
        try { bridge.unsubscribe?.(); } catch (e) {}
        bridge.unsubscribe = null;
        bridge.seq = Math.max(0, Number(bridge.seq) || 0) + 1;
        bridge.queued = false;
        bridge.ids = new Set();
        bridge.source = '';
        bridge.forceRebuild = false;
        return false;
    }

    try {
        // Detail mutation refresh is routed through ProjectionManager; keep this as a hot-reload cleanup hook.
        __tmInstallTaskDetailMutationBridge();
    } catch (e) {}
    globalThis.__tmInstallTaskDetailMutationBridge = __tmInstallTaskDetailMutationBridge;

// 渲染任务列表（支持跨文档全局排序）
