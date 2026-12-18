    function __tmSummaryDateFmt(d) {
        if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    function __tmSummaryFormatChinaDateTime(value) {
        const date = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        const values = {};
        new Intl.DateTimeFormat('zh-CN', {
            timeZone: 'Asia/Shanghai',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
        }).formatToParts(date).forEach((part) => {
            if (part.type !== 'literal') values[part.type] = part.value;
        });
        return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
    }

    function __tmSummaryRangeFromPreset(preset) {
        const p = String(preset || '').trim();
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (p === 'today' || p === 'today_report') {
            const s = __tmSummaryDateFmt(today);
            return { start: s, end: s };
        }
        if (p === 'this_week' || p === 'this_week_report') {
            const day = (today.getDay() + 6) % 7;
            const s = new Date(today.getTime() - day * 86400000);
            const e = new Date(s.getTime() + 6 * 86400000);
            return { start: __tmSummaryDateFmt(s), end: __tmSummaryDateFmt(e) };
        }
        if (p === 'last_week' || p === 'last_week_report') {
            const day = (today.getDay() + 6) % 7;
            const thisWeekStart = new Date(today.getTime() - day * 86400000);
            const s = new Date(thisWeekStart.getTime() - 7 * 86400000);
            const e = new Date(thisWeekStart.getTime() - 86400000);
            return { start: __tmSummaryDateFmt(s), end: __tmSummaryDateFmt(e) };
        }
        if (p === 'this_month') {
            const s = new Date(today.getFullYear(), today.getMonth(), 1);
            const e = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            return { start: __tmSummaryDateFmt(s), end: __tmSummaryDateFmt(e) };
        }
        if (p === 'last_month') {
            const s = new Date(today.getFullYear(), today.getMonth() - 1, 1);
            const e = new Date(today.getFullYear(), today.getMonth(), 0);
            return { start: __tmSummaryDateFmt(s), end: __tmSummaryDateFmt(e) };
        }
        return { start: '', end: '' };
    }

    async function __tmSummaryBuildGroupScope() {
        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        const scopes = await Promise.all(groups.map(async (g) => {
            const gid = String(g?.id || '').trim();
            if (!gid) return null;
            const ids = [];
            const seen = new Set();
            const entries = __tmGetGroupSourceEntries(g);
            await Promise.all(entries.map(async (entry) => {
                try {
                    await __tmExpandSourceEntryDocIds(entry, (did0) => {
                        const did = String(did0 || '').trim();
                        if (!did || seen.has(did)) return;
                        seen.add(did);
                        ids.push(did);
                    });
                } catch (e) {}
            }));
            return { gid, ids };
        }));
        const groupDocIdsMap = {};
        const docGroupIdsMap = {};
        const allDocIds = new Set();
        scopes.filter(Boolean).forEach(({ gid, ids }) => {
            groupDocIdsMap[gid] = ids;
            ids.forEach((id) => {
                allDocIds.add(id);
                if (!Array.isArray(docGroupIdsMap[id])) docGroupIdsMap[id] = [];
                if (!docGroupIdsMap[id].includes(gid)) docGroupIdsMap[id].push(gid);
            });
        });
        Object.values(state.flatTasks || {}).forEach((task) => {
            const docId = String(task?.docId || task?.root_id || '').trim();
            if (docId) allDocIds.add(docId);
        });
        return { groupDocIdsMap, docGroupIdsMap, allDocIds: Array.from(allDocIds) };
    }

    function __tmSummaryStatusName(task, statusMap) {
        const sid = __tmResolveTaskStatusId(task);
        return statusMap.get(sid) || sid || __tmT("ai.notDone");
    }

    function __tmSummaryPriorityText(priority) {
        const p = String(priority || '').trim();
        if (p === 'high') return __tmT("common.high");
        if (p === 'medium') return __tmT("common.medium");
        if (p === 'low') return __tmT("common.low");
        return __tmT("common.none");
    }

    function __tmSummaryDateKeyFromTs(ts) {
        const n = Number(ts);
        if (!Number.isFinite(n) || n <= 0) return '';
        const d = new Date(n);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (x) => String(x).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    function __tmSummaryTaskCompletedAtTs(task) {
        const ts = __tmParseTimeToTs(task?.taskCompleteAt || task?.task_complete_at || '');
        return Number.isFinite(ts) && ts > 0 ? ts : 0;
    }

    function __tmSummaryDateOnlyText(value) {
        const match = String(value || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
        return match ? match[1] : '';
    }

    async function __tmSummaryBuildDocNameMapByGroups(baseMap) {
        const out = (baseMap && typeof baseMap === 'object') ? { ...baseMap } : {};
        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        const notebookIds = new Set();
        for (const g of groups) {
            const docEntries = __tmNormalizeGroupDocEntries(g);
            docEntries.forEach((doc) => {
                const id = String(doc?.id || '').trim();
                if (!id || out[id]) return;
                const fromAll = (Array.isArray(state.allDocuments) ? state.allDocuments : []).find((d) => String(d?.id || '').trim() === id);
                if (fromAll?.name) out[id] = String(fromAll.name).trim() || id;
            });
            const notebookId = String(g?.notebookId || '').trim();
            if (notebookId) notebookIds.add(notebookId);
        }
        const notebookDocs = await Promise.all(Array.from(notebookIds).map(async (notebookId) => {
            try {
                return await API.getNotebookDocuments(notebookId);
            } catch (e) {
                return [];
            }
        }));
        notebookDocs.flat().forEach((doc) => {
            const id = String(doc?.id || '').trim();
            if (!id || out[id]) return;
            out[id] = String(doc?.name || '').trim() || id;
        });
        return out;
    }

    function __tmSummaryExpandRecurringTasks(tasks) {
        const out = [];
        const seen = new Set();
        const push = (task) => {
            const id = String(task?.id || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            out.push(task);
        };
        (Array.isArray(tasks) ? tasks : []).forEach((task) => {
            if (!task || typeof task !== 'object') return;
            push(task);
            if (task.isRecurringInstance === true || String(task.id || '').startsWith('repeatinst:')) return;
            const history = __tmNormalizeTaskRepeatHistory(task.repeatHistory || task.repeat_history || '');
            const currentCompletedAt = task.done ? String(task.taskCompleteAt || task.task_complete_at || '').trim() : '';
            history.forEach((historyItem, index) => {
                if (currentCompletedAt && String(historyItem?.completedAt || '').trim() === currentCompletedAt) return;
                push(__tmBuildRecurringInstanceTask(task, historyItem, index));
            });
        });
        return out;
    }

    async function __tmSummaryLoadTasksByDocs(docIds, options = {}) {
        const ids = Array.isArray(docIds) ? docIds.map(x => String(x || '').trim()).filter(Boolean) : [];
        if (!ids.length) return [];
        const limit = __TM_TASK_INDEX_QUERY_LIMIT;
        let list = [];
        try {
            const res = await API.getTasksByDocuments(ids, limit, {
                doneOnly: false,
                ignoreExcludeCompleted: options?.ignoreExcludeCompleted === true,
                forceFresh: options?.forceFresh === true,
            });
            list = Array.isArray(res?.tasks) ? res.tasks : [];
        } catch (e) {
            if (options?.throwOnError === true) throw e;
            list = [];
        }
        return __tmSummaryExpandRecurringTasks(list.map((task) => {
            if (!task || typeof task !== 'object') return null;
            const t = { ...task };
            let parsedDone = !!t.done;
            try {
                const parsed = API.parseTaskStatus(t.markdown);
                parsedDone = !!parsed.done;
                t.done = parsedDone;
                t.content = parsed.content;
            } catch (e) {}
            try { MetaStore.applyToTask?.(t); } catch (e) {}
            t.done = parsedDone;
            const docName = String(t.docName || __tmT("kernel.untitledDocument"));
            try { normalizeTaskFields(t, docName); } catch (e) {}
            return t;
        }).filter(Boolean));
    }

    async function __tmSummaryLoadTasksByDocFallback(docId, options = {}) {
        const id = String(docId || '').trim();
        if (!id) return [];
        const limit = __TM_TASK_INDEX_QUERY_LIMIT;
        let list = [];
        try {
            const res = await API.getTasksByDocument(id, limit, { doneOnly: false, ignoreExcludeCompleted: options?.ignoreExcludeCompleted === true });
            list = Array.isArray(res?.tasks) ? res.tasks : [];
        } catch (e) {
            list = [];
        }
        return __tmSummaryExpandRecurringTasks(list.map((task) => {
            if (!task || typeof task !== 'object') return null;
            const t = { ...task };
            let parsedDone = !!t.done;
            try {
                const parsed = API.parseTaskStatus(t.markdown);
                parsedDone = !!parsed.done;
                t.done = parsedDone;
                t.content = parsed.content;
            } catch (e) {}
            try { MetaStore.applyToTask?.(t); } catch (e) {}
            t.done = parsedDone;
            const docName = String(t.docName || t.doc_name || __tmT("kernel.untitledDocument"));
            try { normalizeTaskFields(t, docName); } catch (e) {}
            return t;
        }).filter(Boolean));
    }

    async function __tmSummaryEnsureH2Contexts(ctx, filter) {
        if (String(filter?.groupBy || '').trim() !== 'h2') return;
        const tasks = Array.isArray(ctx?.summaryTasks) ? ctx.summaryTasks : [];
        const resolvedIds = ctx.summaryH2ResolvedIds instanceof Set ? ctx.summaryH2ResolvedIds : new Set();
        ctx.summaryH2ResolvedIds = resolvedIds;
        const ids = tasks
            .filter((task) => task?.isRecurringInstance !== true && !String(task?.id || '').startsWith('repeatinst:'))
            .map((task) => String(task?.id || '').trim())
            .filter((id) => id && !resolvedIds.has(id));
        if (!ids.length) return;
        let h2Map;
        try {
            h2Map = await API.fetchH2Contexts(ids);
        } catch (e) {
            return;
        }
        ids.forEach((id) => resolvedIds.add(id));
        tasks.forEach((task) => {
            const h2ctx = h2Map?.get?.(task?.id);
            if (!h2ctx || typeof h2ctx !== 'object') return;
            task.h2 = String(h2ctx.content || '').trim();
            task.h2Id = String(h2ctx.id || '').trim();
        });
    }

    function __tmSummaryCompareTasksByCompletion(a, b) {
        const aTs = Number(a?.completedAtTs) || 0;
        const bTs = Number(b?.completedAtTs) || 0;
        if (aTs !== bTs) return aTs - bTs;
        return String(a?.content || '').localeCompare(String(b?.content || ''), 'zh-Hans-CN');
    }

    function __tmSummaryRecurringLabel(task) {
        const isInstance = task?.isRecurringInstance === true || String(task?.id || '').startsWith('repeatinst:');
        let isRecurring = isInstance;
        if (!isRecurring) {
            try {
                const rule = __tmGetTaskRepeatRule(task);
                isRecurring = !!rule?.enabled && String(rule?.type || 'none') !== 'none';
            } catch (e) {}
        }
        if (!isRecurring) return '';
        const occurrence = Math.max(0, parseInt(task?.recurringOccurrenceNumber, 10) || 0);
        const total = Math.max(0, Math.min(200, parseInt(task?.recurringTotalOccurrences, 10) || 0));
        return occurrence > 0
            ? __tmT("settings.recurringTask", { occurrence: occurrence, value2: total > 0 ? `/${total}` : '' })
            : __tmT("calendar.recurringTask");
    }

    function __tmSummaryFormatFocusDuration(task) {
        if (!SettingsStore?.data?.enableTomatoIntegration) return '';
        const readHours = String(SettingsStore.data.tomatoSpentAttrMode || 'minutes').trim() === 'hours';
        const focus = __tmGetTaskTomatoFocusValues(task);
        const raw = readHours
            ? focus.tomatoHours
            : focus.tomatoMinutes;
        const amount = typeof __tmParseNumber === 'function' ? __tmParseNumber(raw) : Number(raw);
        if (!Number.isFinite(amount) || amount <= 0) return '';
        const minutes = readHours ? amount * 60 : amount;
        if (String(SettingsStore.data.durationFormat || 'hours').trim() === 'minutes') {
            return `${Math.round(minutes)}min`;
        }
        return String(__tmFormatSpentHours(minutes / 60) || '').trim();
    }

    function __tmSummaryCollectTasks(ctx, filter) {
        const out = [];
        const arr = Array.isArray(ctx.summaryTasks) ? ctx.summaryTasks : [];
        const docNameMap = ctx.docNameMap || {};
        const docGroupIdsMap = (ctx.docGroupIdsMap && typeof ctx.docGroupIdsMap === 'object') ? ctx.docGroupIdsMap : {};
        const f = filter || {};
        const start = String(f.start || '').trim();
        const end = String(f.end || '').trim();
        const statusIds = Array.isArray(f.statusIds) && f.statusIds.length
            ? f.statusIds.map((id) => String(id || '').trim()).filter(Boolean)
            : [String(f.status || '__all__').trim() || '__all__'];
        const priorityIds = Array.isArray(f.priorityIds) && f.priorityIds.length
            ? f.priorityIds.map((id) => String(id || '').trim()).filter(Boolean)
            : [String(f.priority || '__all__').trim() || '__all__'];
        const customFieldFilters = (f.customFieldFilters && typeof f.customFieldFilters === 'object' && !Array.isArray(f.customFieldFilters))
            ? f.customFieldFilters
            : {};
        const customFieldDefs = (Array.isArray(ctx?.customFieldDefs) ? ctx.customFieldDefs : (typeof __tmGetCustomFieldDefs === 'function' ? __tmGetCustomFieldDefs() : []))
            .filter((field) => field?.enabled !== false && ['single', 'multi', 'date'].includes(String(field?.type || '').trim()));
        const groupIds = __tmSummaryGetGroupIds(f);
        const allGroupsSelected = groupIds.includes('__all__');
        const docIdFilter = String(f.docId || '__all__').trim();
        const idMap = new Map();

        arr.forEach((t) => {
            const id = String(t?.id || '').trim();
            if (id) idMap.set(id, t);
        });

        arr.forEach((task) => {
            if (!task || !task.id) return;
            const docId = String(task.docId || task.root_id || '').trim();
            if (!docId) return;
            if (docIdFilter !== '__all__' && docId !== docIdFilter) return;
            if (!allGroupsSelected) {
                const memberships = Array.isArray(docGroupIdsMap[docId]) ? docGroupIdsMap[docId] : [];
                const matches = groupIds.some((groupId) => memberships.includes(groupId));
                if (!matches) return;
            }

            const done = __tmIsTaskDoneEffective(task);
            const completedAtTs = __tmSummaryTaskCompletedAtTs(task);
            const completionDate = __tmSummaryDateKeyFromTs(completedAtTs);
            const dueDate = __tmSummaryDateOnlyText(task.completionTime || task.completion_time || '');
            const dateKey = done ? completionDate : dueDate;
            const startDate = __tmSummaryDateOnlyText(task.startDate || task.start_date || '');
            const rangeStart = done ? completionDate : (startDate || dueDate);
            const rangeEnd = done ? completionDate : (dueDate || startDate);
            const from = rangeStart < rangeEnd ? rangeStart : rangeEnd;
            const to = rangeStart > rangeEnd ? rangeStart : rangeEnd;
            if (start && (!to || to < start)) return;
            if (end && (!from || from > end)) return;

            if (!statusIds.includes('__all__')) {
                const taskStatusId = __tmResolveTaskStatusId(task);
                const matchesStatus = statusIds.some((statusId) => {
                    if (statusId === '__done__') return done;
                    if (statusId === '__undone__') return __tmIsTaskActive(task);
                    return taskStatusId === statusId;
                });
                if (!matchesStatus) return;
            }

            const p = String(task.priority || '').trim() || 'none';
            if (!priorityIds.includes('__all__') && !priorityIds.includes(p)) return;

            const matchesCustomFieldFilters = Object.entries(customFieldFilters).every(([fieldId, selectedInput]) => {
                const selection = (selectedInput && typeof selectedInput === 'object' && !Array.isArray(selectedInput)) ? selectedInput : {};
                const selected = Array.isArray(selection.optionIds) ? selection.optionIds.map((id) => String(id || '').trim()).filter(Boolean) : [];
                const includeEmpty = selection.includeEmpty === true;
                if (!selected.length && !includeEmpty && !selection.from && !selection.to) return true;
                const field = customFieldDefs.find((item) => String(item?.id || '').trim() === fieldId);
                if (!field) return true;
                if (typeof __tmIsCustomFieldApplicableToTask === 'function' && !__tmIsCustomFieldApplicableToTask(field, task)) return false;
                const raw = typeof __tmGetTaskCustomFieldValue === 'function'
                    ? __tmGetTaskCustomFieldValue(task, fieldId)
                    : task?.customFieldValues?.[fieldId];
                const normalized = typeof __tmNormalizeCustomFieldValue === 'function'
                    ? __tmNormalizeCustomFieldValue(field, raw)
                    : raw;
                if (field.type === 'date') {
                    const value = String(normalized || '').trim();
                    if (!value) return includeEmpty;
                    if (!selection.from && !selection.to) return false;
                    return __tmIsCustomDateValue(value)
                        && (!selection.from || value >= selection.from)
                        && (!selection.to || value <= selection.to);
                }
                const values = Array.isArray(normalized)
                    ? normalized.map((value) => String(value || '').trim()).filter(Boolean)
                    : (String(normalized || '').trim() ? [String(normalized).trim()] : []);
                return values.length
                    ? values.some((value) => selected.includes(value))
                    : includeEmpty;
            });
            if (!matchesCustomFieldFilters) return;

            const customFieldValues = {};
            (Array.isArray(f.fields?.customFieldIds) ? f.fields.customFieldIds : []).forEach((fieldId0) => {
                const fieldId = String(fieldId0 || '').trim();
                const field = customFieldDefs.find((item) => String(item?.id || '').trim() === fieldId);
                if (!field) return;
                if (typeof __tmIsCustomFieldApplicableToTask === 'function' && !__tmIsCustomFieldApplicableToTask(field, task)) return;
                const raw = typeof __tmGetTaskCustomFieldValue === 'function'
                    ? __tmGetTaskCustomFieldValue(task, fieldId)
                    : task?.customFieldValues?.[fieldId];
                const normalized = typeof __tmNormalizeCustomFieldValue === 'function'
                    ? __tmNormalizeCustomFieldValue(field, raw)
                    : raw;
                const hasValue = Array.isArray(normalized)
                    ? normalized.length > 0
                    : String(normalized || '').trim() !== '';
                customFieldValues[fieldId] = hasValue
                    ? (typeof __tmSerializeCustomFieldValue === 'function'
                        ? __tmSerializeCustomFieldValue(field, normalized)
                        : (Array.isArray(normalized) ? normalized.join(', ') : String(normalized)))
                    : __tmT("common.notSet");
            });

            const parentTaskId = String(task.parentTaskId || '').trim();
            out.push({
                id: String(task.id || '').trim(),
                parentTaskId,
                parentTaskTitle: String(idMap.get(parentTaskId)?.content || '').trim(),
                sourceTaskId: task.isRecurringInstance ? String(task.sourceTaskId || task.recurringSourceTaskId || '').trim() : '',
                plannedDate: task.isRecurringInstance ? __tmSummaryDateOnlyText(task.recurringSourceDue || task.recurringSourceStart || startDate) : '',
                content: String(task.content || '').trim() || __tmT("settings.noContent"),
                remark: String(task.remark ?? task.custom_remark ?? task.customRemark ?? '').trim(),
                done,
                taskMarker: __tmResolveTaskMarker(task),
                customStatus: __tmResolveTaskStatusId(task),
                priority: p,
                recurringLabel: __tmSummaryRecurringLabel(task),
                focusDuration: __tmSummaryFormatFocusDuration(task),
                completedAtTs,
                dateKey,
                startDate,
                dueDate,
                completionDate,
                docId,
                docName: String(docNameMap[docId] || task.docName || __tmT("kernel.untitledDocument")),
                customFieldValues,
                h2Id: String(task.h2Id || '').trim(),
                h2Name: String(task.h2 || task.h2Name || '').trim() || __tmT("homepage.noHeading"),
            });
        });

        out.sort(__tmSummaryCompareTasksByCompletion);
        return out;
    }

    function __tmSummaryFormatScheduleText(task, schedule) {
        const start = new Date(schedule.startMs), end = new Date(schedule.endMs);
        const day = __tmSummaryDateFmt(start);
        const clock = (date) => [date.getHours(), date.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
        const lastDay = __tmSummaryDateFmt(schedule.allDay ? new Date(schedule.endMs - 1) : end);
        const span = schedule.allDay
            ? [day, ...(lastDay === day ? [] : [lastDay])].join('–') + ' ' + __tmT("calendar.allDay")
            : day + ' ' + clock(start) + '-' + (day === lastDay ? '' : lastDay + ' ') + clock(end);
        const normalize = (text) => String(text || '').trim().replace(/\s+/g, ' ');
        const name = normalize(schedule.title);
        const rule = schedule.repeatRule ? __tmGetTaskRepeatSummary(schedule.repeatRule, { omitTrigger: true }) : '';
        return [name !== normalize(task.content) ? name : '', span, rule].filter(Boolean).join(' · ');
    }

    function __tmSummarySectionRows(tasks) {
        // Input is already sorted by completion time and title; preserve that order among siblings.
        const ids = new Set(tasks.map(task => task.id));
        const roots = [], children = new Map();
        for (const task of tasks) {
            const pid = task.parentTaskId;
            if (!pid || pid === task.id || !ids.has(pid)) roots.push(task);
            else {
                if (!children.has(pid)) children.set(pid, []);
                children.get(pid).push(task);
            }
        }
        const rows = [], seen = new Set();
        const stack = roots.reverse().map(task => ({ task, level: 0 }));
        while (stack.length) {
            const row = stack.pop();
            if (seen.has(row.task)) continue;
            seen.add(row.task);
            rows.push(row);
            const list = children.get(row.task.id) || [];
            for (let i = list.length - 1; i >= 0; i--) stack.push({ task: list[i], level: row.level + 1 });
        }
        // A corrupt parent cycle has no root. Keep its rows visible without inventing a hierarchy.
        for (const task of tasks) if (!seen.has(task)) rows.push({ task, level: 0 });
        return rows;
    }

    function __tmSummaryGenerateMarkdown(tasks, filter, ctx, view = null) {
        const lines = [];
        const now = __tmSummaryFormatChinaDateTime(new Date());
        const statusMap = ctx.statusMap || new Map();
        const preset = String(filter.preset || 'all').trim();
        const isReport = filter.groupBy === 'report' || ['today_report', 'this_week_report', 'last_week_report'].includes(preset);
        const period = preset.replace(/_report$/, '');
        const selectedGroupIds = __tmSummaryGetGroupIds(filter);
        const groupName = __tmSummaryGroupLabel(selectedGroupIds, ctx.groupNameMap, { compact: false });
        const docName = filter.docId === '__all__'
            ? (selectedGroupIds.includes('__all__') ? __tmT("settings.allDocumentsInAllGroups") : __tmT("settings.allDocumentsInTheSelectedGroups"))
            : (ctx.docNameMap?.[String(filter.docId || '')] || __tmT("settings.specifiedDocuments"));
        const selectedStatusIds = Array.isArray(filter.statusIds) && filter.statusIds.length
            ? filter.statusIds.map((id) => String(id || '').trim()).filter(Boolean)
            : [String(filter.status || '__all__').trim() || '__all__'];
        const statusName = selectedStatusIds.includes('__all__')
            ? __tmT("settings.allStatuses")
            : selectedStatusIds.map((id) => id === '__done__' ? __tmT("ai.completed") : (id === '__undone__' ? __tmT("ai.notDone") : (statusMap.get(id) || id))).join('、');
        const selectedPriorityIds = Array.isArray(filter.priorityIds) && filter.priorityIds.length
            ? filter.priorityIds.map((id) => String(id || '').trim()).filter(Boolean)
            : [String(filter.priority || '__all__').trim() || '__all__'];
        const priorityName = selectedPriorityIds.includes('__all__')
            ? __tmT("settings.allPriorities")
            : selectedPriorityIds.map(__tmSummaryPriorityText).join('、');
        const groupBy = String(filter.groupBy || 'status').trim() || 'status';
        const groupByName = isReport ? __tmT('summary.report') : groupBy === 'h2'
            ? __tmT("settings.byHeading")
            : (groupBy === 'date' ? __tmT("settings.byCompletionDate") : (groupBy === 'priority' ? __tmT("settings.byPriority") : (groupBy === 'doc' ? __tmT("task.byDocument") : __tmT("settings.byStatus"))));
        const fields = (filter.fields && typeof filter.fields === 'object') ? filter.fields : {};
        const showTaskName = fields.taskName !== false;
        const showDocName = fields.docName !== false;
        const showPriority = fields.priority !== false;
        const showStatus = fields.status !== false;
        const showStartDate = fields.startDate === true;
        const showDueDate = fields.dueDate === true;
        const showCompletionDate = fields.completionDate === true;
        const showFocusDuration = fields.focusDuration !== false;
        const showRemark = fields.remark === true;
        const customFieldDefs = (Array.isArray(ctx.customFieldDefs) ? ctx.customFieldDefs : (typeof __tmGetCustomFieldDefs === 'function' ? __tmGetCustomFieldDefs() : []))
            .filter((field) => field?.enabled !== false && ['single', 'multi', 'date'].includes(String(field?.type || '').trim()));
        const customFieldDisplayDefs = (Array.isArray(fields.customFieldIds) ? fields.customFieldIds : [])
            .map((fieldId) => customFieldDefs.find((field) => String(field?.id || '').trim() === String(fieldId || '').trim()))
            .filter(Boolean);
        const rangeLabel = (filter.start || filter.end)
            ? `${filter.start || __tmT("settings.earliest")} ~ ${filter.end || __tmT("settings.latest")}`
            : __tmT("settings.allTime");
        const renderTaskDates = (task, options = {}) => {
            const omitPrimary = options.omitPrimary === true;
            const parts = [];
            const startDate = String(task.startDate || '').trim();
            const dueDate = String(task.dueDate || '').trim();
            const completionDate = String(task.completionDate || '').trim();
            if (showStartDate && startDate) {
                parts.push(`[${startDate}]`);
            }
            if (showDueDate && dueDate && !(omitPrimary && !task.done)) {
                parts.push(`[${dueDate}]`);
            }
            if (showCompletionDate && completionDate && !(omitPrimary && task.done)) {
                parts.push(`[${completionDate}]`);
            }
            return parts.join(' ');
        };
        const renderTaskDetails = (task, indent = '') => {
            const details = [];
            if (showRemark && String(task.remark || '').trim()) {
                const remarkLines = String(task.remark).replace(/\r\n?/g, '\n').trim().split('\n');
                details.push(`${indent}  - ${__tmT("settings.summaryRemarkLine", { text: remarkLines[0] })}`);
                remarkLines.slice(1).forEach((line) => details.push(`${indent}    ${line}`));
            }
            if (fields.schedules === false) return details;
            (Array.isArray(task.schedules) ? task.schedules : []).forEach((schedule) => {
                const text = __tmSummaryFormatScheduleText(task, schedule);
                if (text) details.push(`${indent}  - ${__tmT("settings.summaryScheduleLine", { text })}`);
            });
            return details;
        };
        const renderSection = (title, arr, limit) => {
            const section = { title, count: arr.length, rows: [] };
            view?.sections.push(section);
            for (const { task: t, level } of __tmSummarySectionRows(arr).slice(0, limit)) {
                const indent = '  '.repeat(level);
                const checkbox = isReport ? `[${__tmResolveTaskMarker(t)}]` : (t.done ? '[x]' : '[ ]');
                const body = showTaskName ? t.content : __tmT("settings.task");
                const dates = renderTaskDates(t, { omitPrimary: !isReport && groupBy === 'date' });
                const ext = [];
                if (showTaskName && level === 0 && t.parentTaskId && t.parentTaskId !== t.id) {
                    ext.push(__tmT("settings.summaryParentTask", { title: t.parentTaskTitle || t.parentTaskId }));
                }
                if (showDocName && (isReport || groupBy !== 'doc')) ext.push(t.docName);
                if (showPriority) ext.push(__tmT("settings.importance", { pr: __tmSummaryPriorityText(t.priority) }));
                if (showStatus) ext.push(__tmSummaryStatusName(t, statusMap));
                customFieldDisplayDefs.forEach((field) => {
                    const value = String(t.customFieldValues?.[String(field.id || '').trim()] || '').trim();
                    if (value) ext.push(`${field.name}:${value}`);
                });
                if (t.recurringLabel) ext.push(t.recurringLabel);
                if (showFocusDuration && t.focusDuration) ext.push(__tmT("settings.focusTime", { focusDuration: t.focusDuration }));
                lines.push(`${indent}- ${checkbox} ${body}${dates ? ` ${dates}` : ''}${ext.length ? `（${ext.join('｜')}）` : ''}`);
                const details = renderTaskDetails(t, indent);
                details.forEach(detail => lines.push(detail));
                if (view) section.rows.push({ level, done: t.done, body, dates, ext, details });
            }
        };

        let title = __tmT('settings.taskSummary');
        if (isReport) {
            title = period === 'today' ? __tmT('settings.todaySReport')
                : period === 'this_week' ? __tmT('settings.thisWeekSReport')
                : period === 'last_week' ? __tmT('settings.lastWeekSReport')
                : '# ' + __tmT('summary.report');
            if (period === 'this_month' || period === 'last_month') {
                title = '# ' + __tmT('summary.monthReport', { period: period === 'this_month' ? __tmT('task.thisMonth') : __tmT('calendar.lastMonth') });
            }
        }
        lines.push(title);
        lines.push('');
        lines.push(__tmT("settings.generatedAt", { now: now }));
        lines.push(__tmT("settings.filters", { rangeLabel: rangeLabel, groupName: groupName, docName: docName, statusName: statusName, priorityName: priorityName, groupByName: groupByName }));
        const selectedCustomFilters = (filter.customFieldFilters && typeof filter.customFieldFilters === 'object') ? filter.customFieldFilters : {};
        const customMeta = [];
        const customFilterLabels = Object.entries(selectedCustomFilters).map(([fieldId, selection]) => {
            const field = customFieldDefs.find((item) => String(item?.id || '').trim() === fieldId);
            if (!field) return '';
            if (field.type === 'date') {
                const range = selection.from || selection.to
                    ? `${selection.from || __tmT("settings.earliest")} ~ ${selection.to || __tmT("settings.latest")}` : '';
                const labels = [range, selection.includeEmpty ? __tmT("common.notSet") : ''].filter(Boolean);
                const label = labels.length ? `${field.name}: ${labels.join(' / ')}` : '';
                if (view && label) customMeta.push({ name: field.name, ...selection });
                return label;
            }
            const runtime = typeof __tmGetCustomFieldOptionRuntime === 'function' ? __tmGetCustomFieldOptionRuntime(field) : null;
            const names = (Array.isArray(selection?.optionIds) ? selection.optionIds : []).map((id) => {
                const optionId = String(id || '').trim();
                const option = (Array.isArray(field.options) ? field.options : []).find((item) => String(item?.id || '').trim() === optionId);
                return String(runtime?.pathById?.get?.(optionId) || option?.name || optionId).trim();
            }).filter(Boolean);
            if (selection?.includeEmpty === true) names.push(__tmT("common.notSet"));
            const label = names.length ? `${field.name}: ${names.join('、')}` : '';
            if (view && label) customMeta.push({ label });
            return label;
        }).filter(Boolean);
        if (customFilterLabels.length) lines.push(__tmT("settings.summaryCustomFieldFilters", { value1: customFilterLabels.join('；') }));
        lines.push('');

        if (view) {
            // Both views use the same section order, nesting, fields and report limits.
            Object.assign(view, {
                now, title: title.replace(/^# /, ''), sections: [], count: tasks.length, rangeLabel,
                group: selectedGroupIds.includes('__all__') ? '' : groupName,
                doc: filter.docId === '__all__' ? '' : docName,
                status: selectedStatusIds.includes('__all__') ? '' : statusName,
                priority: selectedPriorityIds.includes('__all__') ? '' : priorityName,
                customMeta, isReport,
            });
        }
        if (!tasks.length && !isReport) {
            lines.push(__tmT("settings.noTasksMatched"));
            return lines.join('\n');
        }

        const todayKey = __tmSummaryDateFmt(new Date());
        const doneTasks = tasks.filter(t => t.done);
        const todoTasks = tasks.filter(t => __tmIsTaskActive(t));
        const overdueTasks = tasks.filter((t) => __tmIsTaskActive(t) && String(t.dueDate || '').trim() && String(t.dueDate || '').trim() < todayKey);
        if (isReport) {
            const renderReportGroup = (title, arr, limit) => {
                lines.push(`${__tmT(title)}（${arr.length}）`);
                lines.push('');
                renderSection(__tmT(title).replace(/^## /, ''), arr, limit);
                if (!arr.length) lines.push(__tmT("settings.none"));
                lines.push('');
            };
            renderReportGroup("settings.completion", doneTasks);
            renderReportGroup("settings.planned", todoTasks, 30);
            renderReportGroup("settings.overdue", overdueTasks);
            return lines.join('\n');
        }

        const sectionMap = new Map();
        const sectionLabel = (t) => {
            if (groupBy === 'h2') return String(t.h2Name || __tmT("homepage.noHeading"));
            if (groupBy === 'date') return String(t.dateKey || __tmT("settings.noDateSet"));
            if (groupBy === 'priority') return __tmT("settings.priority", { value1: __tmSummaryPriorityText(t.priority) });
            if (groupBy === 'doc') return String(t.docName || __tmT("kernel.untitledDocument"));
            return __tmSummaryStatusName(t, statusMap);
        };
        tasks.forEach((t) => {
            const key = sectionLabel(t);
            if (!sectionMap.has(key)) sectionMap.set(key, []);
            sectionMap.get(key).push(t);
        });

        const sectionOrder = Array.from(sectionMap.keys()).sort((a, b) => {
            if (groupBy === 'date') {
                const missingDate = __tmT("settings.noDateSet");
                if (a === missingDate) return -1;
                if (b === missingDate) return 1;
            }
            return String(a).localeCompare(String(b), 'zh-Hans-CN');
        });
        sectionOrder.forEach((name) => {
            const arr = sectionMap.get(name) || [];
            lines.push(`## ${name}（${arr.length}）`);
            lines.push('');
            renderSection(name, arr);
            lines.push('');
        });

        const doneCount = tasks.filter(t => t.done).length;
        lines.push('---');
        lines.push('');
        lines.push(__tmT("settings.total", { length: tasks.length }));
        lines.push(__tmT("settings.completed", { doneCount: doneCount }));
        lines.push(__tmT("settings.unfinished", { value1: tasks.length - doneCount }));
        return lines.join('\n');
    }

    const __TM_SUMMARY_FILTER_STORAGE_KEY = 'tm_summary_filter';

    function __tmSummaryNormalizeGroupIds(value) {
        const source = Array.isArray(value) ? value : [value];
        const ids = Array.from(new Set(source
            .map((id) => String(id || '').trim())
            .filter((id) => id !== '__ungrouped__')
            .filter(Boolean)));
        if (!ids.length || ids.includes('__all__')) return ['__all__'];
        return ids;
    }

    function __tmSummaryGetGroupIds(filter) {
        if (Array.isArray(filter?.groupIds)) return __tmSummaryNormalizeGroupIds(filter.groupIds);
        return __tmSummaryNormalizeGroupIds(filter?.groupId || '__all__');
    }

    function __tmSummaryGroupLabel(groupIds, groupNameMap, options = {}) {
        const ids = __tmSummaryNormalizeGroupIds(groupIds);
        if (ids.includes('__all__')) return __tmT("settings.allGroups");
        const names = ids.map((id) => String(groupNameMap?.[id] || id)).filter(Boolean);
        if (names.length === 1 || options.compact === false) return names.join('、');
        return __tmT("settings.selectedGroups", { length: names.length });
    }

    function __tmSummaryNormalizeOptionIds(value, allOptionId = '') {
        const source = Array.isArray(value) ? value : [value];
        const ids = Array.from(new Set(source.map((id) => String(id || '').trim()).filter(Boolean)));
        return allOptionId && ids.includes(allOptionId) ? [allOptionId] : ids;
    }

    function __tmSummaryReadMultiPicker(root, key) {
        return __tmSummaryNormalizeOptionIds(Array.from(root?.querySelectorAll?.('[data-tm-summary-multi-option]:checked') || [])
            .filter((option) => String(option?.dataset?.tmSummaryOptionGroup || '') === String(key || ''))
            .map((option) => option.value));
    }

    function __tmSummarySyncMultiPicker(root, key, values, options = {}) {
        const optionEls = Array.from(root?.querySelectorAll?.('[data-tm-summary-multi-option]') || [])
            .filter((option) => String(option?.dataset?.tmSummaryOptionGroup || '') === String(key || ''));
        const allOptionId = String(options.allOptionId || '').trim();
        const available = new Set(optionEls.map((option) => String(option.value || '').trim()).filter(Boolean));
        let ids = __tmSummaryNormalizeOptionIds(values, allOptionId).filter((id) => available.has(id));
        if (allOptionId && (!ids.length || ids.includes(allOptionId))) ids = [allOptionId];
        const selected = new Set(ids);
        optionEls.forEach((option) => { option.checked = selected.has(String(option.value || '').trim()); });
        const picker = optionEls[0]?.closest?.('[data-tm-summary-multi-picker]');
        const label = picker?.querySelector?.('[data-tm-summary-picker-label]');
        if (label) {
            const names = optionEls.filter((option) => option.checked)
                .map((option) => String(option.dataset.tmSummaryOptionLabel || '').trim()).filter(Boolean);
            label.textContent = ids.includes(allOptionId) && allOptionId
                ? String(options.allLabel || names[0] || '')
                : (names.length ? names.join('、') : String(options.triggerLabel || label.dataset.tmSummaryPickerPlaceholder || ''));
        }
        return ids;
    }

    function __tmSummaryHandleMultiOptionChange(root, option) {
        const key = String(option?.dataset?.tmSummaryOptionGroup || '').trim();
        if (!key) return [];
        const groupOptions = Array.from(root?.querySelectorAll?.('[data-tm-summary-multi-option]') || [])
            .filter((item) => String(item?.dataset?.tmSummaryOptionGroup || '') === key);
        const allOption = groupOptions.find((item) => String(item?.dataset?.tmSummaryAllOption || '').trim());
        const allOptionId = String(allOption?.dataset?.tmSummaryAllOption || '').trim();
        let ids = __tmSummaryReadMultiPicker(root, key);
        const id = String(option?.value || '').trim();
        if (allOptionId && id === allOptionId && option.checked) {
            ids = [allOptionId];
        } else if (option.checked) {
            ids = ids.filter((item) => item !== allOptionId);
            if (!ids.includes(id)) ids.push(id);
        } else {
            ids = ids.filter((item) => item !== id);
        }
        return __tmSummarySyncMultiPicker(root, key, ids, {
            allOptionId,
            allLabel: key === 'priority' ? __tmT('summary.any') : allOption?.dataset?.tmSummaryOptionLabel || '',
        });
    }

    function __tmSummaryReadStatusIds(root) {
        return __tmSummaryReadMultiPicker(root, 'status');
    }

    function __tmSummaryReadCustomFieldFilters(root) {
        const filters = {};
        root?.querySelectorAll?.('[data-tm-summary-custom-filter]')?.forEach((picker) => {
            const fieldId = String(picker.getAttribute('data-tm-summary-custom-filter') || '').trim();
            const tokens = __tmSummaryReadMultiPicker(root, `custom:${fieldId}`);
            const optionIds = tokens.filter((id) => id.startsWith('option:')).map((id) => id.slice('option:'.length)).filter(Boolean);
            const includeEmpty = tokens.includes('__empty__');
            if (fieldId && (optionIds.length || includeEmpty)) filters[fieldId] = { optionIds, includeEmpty };
        });
        root?.querySelectorAll?.('[data-tm-summary-date-filter]')?.forEach((picker) => {
            const fieldId = picker.getAttribute('data-tm-summary-date-filter');
            const from = String(picker.querySelector('[data-tm-date-from]')?.value || '');
            const to = String(picker.querySelector('[data-tm-date-to]')?.value || '');
            const includeEmpty = picker.querySelector('[data-tm-date-empty]')?.checked === true;
            if (fieldId && (from || to || includeEmpty)) filters[fieldId] = { from, to, includeEmpty };
        });
        return filters;
    }

    function __tmSummaryRenderMultiPicker(options = {}) {
        const key = String(options.key || '').trim();
        const items = Array.isArray(options.items) ? options.items : [];
        const allOptionId = String(options.allOptionId || '').trim();
        const allLabel = String(options.allLabel || '').trim();
        const pickerAttribute = String(options.pickerAttribute || '').trim();
        const ariaLabel = String(options.ariaLabel || allLabel || '').trim();
        const markup = items.map((item) => {
            const id = String(item?.id || '').trim();
            const value = String(item?.value == null ? id : item.value);
            const name = String(item?.name || id);
            return `<label class="tm-summary-group-option"><input type="checkbox" data-tm-summary-multi-option data-tm-summary-option-group="${esc(key)}" data-tm-summary-option-label="${esc(name)}" value="${esc(value)}"${allOptionId && id === allOptionId ? ` data-tm-summary-all-option="${esc(allOptionId)}" checked` : ''}><span>${esc(name)}</span></label>`;
        }).join('');
        const defaultLabel = allLabel || String(options.triggerLabel || items[0]?.name || '');
        return `<details class="tm-summary-group-picker tm-summary-multi-picker" data-tm-summary-multi-picker ${pickerAttribute}>
            <summary class="tm-summary-group-trigger" aria-label="${esc(ariaLabel)}">
                <span data-tm-summary-picker-label data-tm-summary-picker-placeholder="${esc(defaultLabel)}">${esc(defaultLabel)}</span><span class="tm-summary-group-trigger__icon" aria-hidden="true">${__tmLucideIconSvg('caret-down', { size: 14, className: 'tm-inline-icon__svg' })}</span>
            </summary>
            <div class="tm-summary-group-menu" role="group" aria-label="${esc(ariaLabel)}">${markup}</div>
        </details>`;
    }

    function __tmSummaryReadGroupIds(root) {
        const options = Array.from(root?.querySelectorAll?.('[data-tm-summary-group-option]:checked') || []);
        if (options.length) return __tmSummaryNormalizeGroupIds(options.map((option) => option.value));
        const hidden = root?.querySelector?.('[data-tm-summary="group"]');
        const raw = String(hidden?.value || '__all__').trim();
        return __tmSummaryNormalizeGroupIds(raw ? raw.split(',') : ['__all__']);
    }

    function __tmSummarySyncGroupPicker(root, groupIds = null) {
        const requested = __tmSummaryNormalizeGroupIds(groupIds || __tmSummaryReadGroupIds(root));
        const available = new Set(Array.from(root?.querySelectorAll?.('[data-tm-summary-group-option]') || [])
            .map((option) => String(option.value || '').trim())
            .filter(Boolean));
        const ids = requested.includes('__all__')
            ? ['__all__']
            : requested.filter((id) => available.has(id));
        if (!ids.length && available.has('__all__')) ids.push('__all__');
        const selected = new Set(ids);
        root?.querySelectorAll?.('[data-tm-summary-group-option]').forEach((option) => {
            option.checked = selected.has(String(option.value || '').trim());
        });
        const hidden = root?.querySelector?.('[data-tm-summary="group"]');
        if (hidden) hidden.value = ids.join(',');
        const label = root?.querySelector?.('[data-tm-summary-group-label]');
        if (label) label.textContent = __tmSummaryGroupLabel(ids, root?.__tmSummaryGroupNameMap || {});
        return ids;
    }

    function __tmSummaryHandleGroupOptionChange(root, option) {
        const id = String(option?.value || '').trim();
        let ids = __tmSummaryReadGroupIds(root);
        if (id === '__all__' && option.checked) {
            ids = ['__all__'];
        } else if (id === '__all__' && !option.checked) {
            ids = ids.filter((item) => item !== '__all__');
        } else if (option.checked) {
            ids = ids.filter((item) => item !== '__all__');
            if (!ids.includes(id)) ids.push(id);
        } else {
            ids = ids.filter((item) => item !== id);
        }
        return __tmSummarySyncGroupPicker(root, ids.length ? ids : ['__all__']);
    }

    function __tmSummaryNormalizeSavedFilter(value) {
        const source = (value && typeof value === 'object' && !Array.isArray(value)) ? value : null;
        if (!source) return null;
        const allowedPreset = new Set(['all', 'today_report', 'this_week_report', 'last_week_report', 'today', 'this_week', 'last_week', 'this_month', 'last_month', 'custom']);
        const allowedGroupBy = new Set(['status', 'date', 'priority', 'doc', 'h2', 'report']);
        const fields = (source.fields && typeof source.fields === 'object' && !Array.isArray(source.fields)) ? source.fields : {};
        const booleanOr = (key, fallback) => typeof fields[key] === 'boolean' ? fields[key] : fallback;
        const legacyDate = typeof fields.date === 'boolean' ? fields.date : false;
        const preset = String(source.preset || '').trim();
        const groupBy = String(source.groupBy || '').trim();
        const sourceGroupIds = Array.isArray(source.groupIds)
            ? source.groupIds
            : [String(source.groupId || '__all__').trim() || '__all__'];
        const groupIds = Array.from(new Set(sourceGroupIds
            .map((id) => String(id || '').trim())
            .filter((id) => id && id !== '__ungrouped__')));
        if (!groupIds.length || groupIds.includes('__all__')) groupIds.splice(0, groupIds.length, '__all__');
        const statusIds = __tmSummaryNormalizeOptionIds(
            Array.isArray(source.statusIds) ? source.statusIds : [String(source.status || '__all__').trim() || '__all__'],
            '__all__',
        );
        const allowedPriorityIds = new Set(['__all__', 'high', 'medium', 'low', 'none']);
        const priorityIds = __tmSummaryNormalizeOptionIds(
            Array.isArray(source.priorityIds) ? source.priorityIds : [String(source.priority || '__all__').trim() || '__all__'],
            '__all__',
        ).filter((id) => allowedPriorityIds.has(id));
        const customFieldFilters = {};
        if (source.customFieldFilters && typeof source.customFieldFilters === 'object' && !Array.isArray(source.customFieldFilters)) {
            Object.entries(source.customFieldFilters).forEach(([fieldId, optionIds]) => {
                const id = String(fieldId || '').trim();
                const sourceSelection = (optionIds && typeof optionIds === 'object' && !Array.isArray(optionIds)) ? optionIds : {};
                const selected = __tmSummaryNormalizeOptionIds(sourceSelection.optionIds);
                const includeEmpty = sourceSelection.includeEmpty === true;
                const from = String(sourceSelection.from || '').trim();
                const to = String(sourceSelection.to || '').trim();
                if (id && (from || to) && __tmIsCustomDateValue(from) && __tmIsCustomDateValue(to)) {
                    customFieldFilters[id] = { from, to, includeEmpty };
                } else if (id && (selected.length || includeEmpty)) customFieldFilters[id] = { optionIds: selected, includeEmpty };
            });
        }
        const normalized = {
            preset: allowedPreset.has(preset) ? preset.replace(/_report$/, '') : 'this_week',
            start: __tmNormalizeDateOnly(source.start || ''),
            end: __tmNormalizeDateOnly(source.end || ''),
            groupId: groupIds.length === 1 ? groupIds[0] : '__all__',
            docId: String(source.docId || '__all__').trim() || '__all__',
            statusIds: statusIds.length ? statusIds : ['__all__'],
            priorityIds: priorityIds.length ? priorityIds : ['__all__'],
            customFieldFilters,
            groupBy: allowedPreset.has(preset) && preset.endsWith('_report') ? 'report' : (allowedGroupBy.has(groupBy) ? groupBy : 'status'),
            fields: {
                taskName: booleanOr('taskName', true),
                docName: booleanOr('docName', false),
                priority: booleanOr('priority', false),
                status: booleanOr('status', false),
                startDate: booleanOr('startDate', false),
                dueDate: booleanOr('dueDate', legacyDate),
                completionDate: booleanOr('completionDate', legacyDate),
                focusDuration: booleanOr('focusDuration', false),
                remark: booleanOr('remark', false),
                schedules: booleanOr('schedules', true),
                customFieldIds: Array.from(new Set((Array.isArray(fields.customFieldIds) ? fields.customFieldIds : [])
                    .map((id) => String(id || '').trim()).filter(Boolean))),
            },
        };
        // Keep the legacy normalized shape stable while persisting the new multi-select value.
        if (Array.isArray(source.groupIds)) normalized.groupIds = groupIds;
        return normalized;
    }

    function __tmSummaryLoadSavedFilter() {
        if (SettingsStore.data.summaryFilter) return SettingsStore.data.summaryFilter;
        // Migrate the original cache before unavailable document/column options can trim it.
        const cached = Storage.get(__TM_SUMMARY_FILTER_STORAGE_KEY, null);
        if (!SettingsStore.loaded || SettingsStore.loadError) return __tmSummaryNormalizeSavedFilter(cached);
        return __tmSummarySaveFilter(cached);
    }

    function __tmSummarySaveFilter(filter) {
        const normalized = __tmSummaryNormalizeSavedFilter(filter);
        if (!normalized) return null;
        Storage.set(__TM_SUMMARY_FILTER_STORAGE_KEY, normalized);
        if (SettingsStore.loaded && !SettingsStore.loadError && globalThis.__tmSuppressStorageWrites !== true) {
            SettingsStore.data.summaryFilter = normalized;
            void SettingsStore.save();
        }
        return normalized;
    }

    function __tmSummaryApplySavedFilter(root, filter, options = {}) {
        if (!root || !filter) return;
        const setValue = (key, value, fallback) => {
            const control = root.querySelector(`[data-tm-summary="${key}"]`);
            if (!control) return;
            const next = String(value || '').trim();
            const exists = control.tagName === 'SELECT'
                ? Array.from(control.options || []).some((option) => String(option.value || '') === next)
                : true;
            control.value = exists ? next : fallback;
        };
        setValue('preset', filter.preset, 'this_week');
        setValue('start', filter.start, '');
        setValue('end', filter.end, '');
        __tmSummarySyncGroupPicker(root, __tmSummaryGetGroupIds(filter));
        if (options.includeDoc === true) setValue('doc', filter.docId, '__all__');
        __tmSummarySyncMultiPicker(root, 'status', filter.statusIds || [filter.status || '__all__'], {
            allOptionId: '__all__',
            allLabel: __tmT("settings.allStatuses"),
        });
        __tmSummarySyncMultiPicker(root, 'priority', filter.priorityIds || [filter.priority || '__all__'], {
            allOptionId: '__all__',
            allLabel: __tmT('summary.any'),
        });
        setValue('groupBy', filter.groupBy, 'status');
        const customFieldFilters = (filter.customFieldFilters && typeof filter.customFieldFilters === 'object') ? filter.customFieldFilters : {};
        root.querySelectorAll('[data-tm-summary-custom-filter]').forEach((picker) => {
            const fieldId = String(picker.getAttribute('data-tm-summary-custom-filter') || '').trim();
            const selection = customFieldFilters[fieldId] || {};
            const tokens = [
                ...(Array.isArray(selection.optionIds) ? selection.optionIds.map((id) => `option:${id}`) : []),
                ...(selection.includeEmpty === true ? ['__empty__'] : []),
            ];
            __tmSummarySyncMultiPicker(root, `custom:${fieldId}`, tokens);
        });
        root.querySelectorAll('[data-tm-summary-date-filter]').forEach((picker) => {
            const selection = customFieldFilters[picker.getAttribute('data-tm-summary-date-filter')] || {};
            picker.querySelector('[data-tm-date-from]').value = selection.from || '';
            picker.querySelector('[data-tm-date-to]').value = selection.to || '';
            picker.querySelector('[data-tm-date-empty]').checked = selection.includeEmpty === true;
        });
        Object.entries({
            fieldTaskName: filter.fields?.taskName !== false,
            fieldDocName: filter.fields?.docName === true,
            fieldPriority: filter.fields?.priority === true,
            fieldStatus: filter.fields?.status === true,
            fieldStartDate: filter.fields?.startDate === true,
            fieldDueDate: filter.fields?.dueDate === true,
            fieldCompletionDate: filter.fields?.completionDate === true,
            fieldFocusDuration: filter.fields?.focusDuration === true,
            fieldRemark: filter.fields?.remark === true,
            fieldSchedules: filter.fields?.schedules !== false,
        }).forEach(([key, checked]) => {
            const control = root.querySelector(`[data-tm-summary="${key}"]`);
            if (control) control.checked = checked;
        });
        const selectedCustomFieldIds = new Set(Array.isArray(filter.fields?.customFieldIds) ? filter.fields.customFieldIds.map((id) => String(id || '').trim()) : []);
        root.querySelectorAll('[data-tm-summary-custom-field-display]').forEach((control) => {
            control.checked = selectedCustomFieldIds.has(String(control.value || '').trim());
        });
    }

    function __tmSummaryReadFilter(root) {
        const q = (sel) => root.querySelector(sel);
        const preset = String(q('[data-tm-summary="preset"]')?.value || 'all').trim();
        const startInput = q('[data-tm-summary="start"]');
        const endInput = q('[data-tm-summary="end"]');
        let start = String(startInput?.value || '').trim();
        let end = String(endInput?.value || '').trim();
        if (preset !== 'custom') {
            const r = __tmSummaryRangeFromPreset(preset);
            start = r.start;
            end = r.end;
            if (startInput) startInput.value = start;
            if (endInput) endInput.value = end;
        }
        const groupIds = __tmSummaryReadGroupIds(root);
        return {
            preset,
            start: __tmNormalizeDateOnly(start),
            end: __tmNormalizeDateOnly(end),
            groupIds,
            groupId: groupIds.length === 1 ? groupIds[0] : '__all__',
            docId: String(q('[data-tm-summary="doc"]')?.value || '__all__').trim(),
            statusIds: __tmSummaryReadStatusIds(root),
            priorityIds: __tmSummaryReadMultiPicker(root, 'priority'),
            customFieldFilters: __tmSummaryReadCustomFieldFilters(root),
            groupBy: String(q('[data-tm-summary="groupBy"]')?.value || 'status').trim(),
            fields: {
                taskName: q('[data-tm-summary="fieldTaskName"]')?.checked !== false,
                docName: q('[data-tm-summary="fieldDocName"]')?.checked !== false,
                priority: q('[data-tm-summary="fieldPriority"]')?.checked !== false,
                status: q('[data-tm-summary="fieldStatus"]')?.checked !== false,
                startDate: q('[data-tm-summary="fieldStartDate"]')?.checked === true,
                dueDate: q('[data-tm-summary="fieldDueDate"]')?.checked === true,
                completionDate: q('[data-tm-summary="fieldCompletionDate"]')?.checked === true,
                focusDuration: q('[data-tm-summary="fieldFocusDuration"]')?.checked !== false,
                remark: q('[data-tm-summary="fieldRemark"]')?.checked === true,
                schedules: q('[data-tm-summary="fieldSchedules"]')?.checked !== false,
                customFieldIds: Array.from(root.querySelectorAll('[data-tm-summary-custom-field-display]:checked'))
                    .map((control) => String(control.value || '').trim()).filter(Boolean),
            },
        };
    }

    function __tmSummaryRefreshDocOptions(root, ctx) {
        const docSel = root.querySelector('[data-tm-summary="doc"]');
        if (!docSel) return;
        const prevDoc = String(docSel.value || '__all__').trim();
        const groupIds = __tmSummaryReadGroupIds(root);
        const allGroups = groupIds.includes('__all__');
        const docTaskCount = (ctx.docTaskCount && typeof ctx.docTaskCount === 'object') ? ctx.docTaskCount : {};
        const groupDocIdsMap = (ctx.groupDocIdsMap && typeof ctx.groupDocIdsMap === 'object') ? ctx.groupDocIdsMap : {};
        const allLabel = __tmT('task.allDocuments');
        const options = [{ id: '__all__', name: allLabel }];
        const ids = new Set();
        if (allGroups) {
            Object.entries(ctx.docNameMap || {}).forEach(([docId]) => {
                if (Number(docTaskCount[String(docId)] || 0)) ids.add(String(docId));
            });
        } else {
            groupIds.forEach((gid) => {
                (Array.isArray(groupDocIdsMap[gid]) ? groupDocIdsMap[gid] : []).forEach((docId) => ids.add(String(docId)));
            });
        }
        Array.from(ids).forEach((docId) => {
            const id = String(docId || '').trim();
            if (!id) return;
            const name = String((ctx.docNameMap || {})[id] || id);
            options.push({ id, name });
        });
        docSel.innerHTML = options
            .filter((it, idx, arr) => arr.findIndex((x) => String(x.id) === String(it.id)) === idx)
            .sort((a, b) => a.id === '__all__' ? -1 : b.id === '__all__' ? 1 : String(a.name).localeCompare(String(b.name), 'zh-Hans-CN'))
            .map((it) => `<option value="${esc(it.id)}">${esc(it.name)}</option>`)
            .join('');
        docSel.value = options.some(it => it.id === prevDoc) ? prevDoc : '__all__';
        __tmSummarySyncGroupPicker(root, groupIds);
    }

    async function __tmSummaryEnsureTasksForFilter(ctx, filter) {
        if (!ctx || typeof ctx !== 'object') return;
        const f = (filter && typeof filter === 'object') ? filter : {};
        const groupDocIdsMap = (ctx.groupDocIdsMap && typeof ctx.groupDocIdsMap === 'object') ? ctx.groupDocIdsMap : {};
        let targetDocIds = [];
        const docId = String(f.docId || '__all__').trim();
        const groupIds = __tmSummaryGetGroupIds(f);
        if (docId && docId !== '__all__') {
            targetDocIds = [docId];
        } else if (!groupIds.includes('__all__')) {
            const ids = new Set();
            groupIds.forEach((groupId) => {
                (Array.isArray(groupDocIdsMap[groupId]) ? groupDocIdsMap[groupId] : []).forEach((id) => ids.add(String(id)));
            });
            targetDocIds = Array.from(ids);
        } else {
            return;
        }
        const ids = Array.from(new Set(targetDocIds.map((id) => String(id || '').trim()).filter(Boolean)));
        if (!ids.length) return;

        let tasks = await __tmSummaryLoadTasksByDocs(ids);
        const hitDocIds = new Set(tasks.map((t) => String(t?.docId || t?.root_id || '').trim()).filter(Boolean));
        const missingDocIds = ids.filter((id) => !hitDocIds.has(id));
        if (missingDocIds.length > 0) {
            for (const missingId of missingDocIds) {
                const extra = await __tmSummaryLoadTasksByDocFallback(missingId);
                if (extra.length > 0) tasks = tasks.concat(extra);
            }
        }
        const prev = Array.isArray(ctx.summaryTasks) ? ctx.summaryTasks : [];
        const merged = new Map();
        const previousById = new Map();
        prev.forEach((t) => {
            const id = String(t?.id || '').trim();
            if (!id) return;
            merged.set(id, t);
            previousById.set(id, t);
        });
        const refreshedSourceIds = new Set(tasks
            .filter((task) => task?.isRecurringInstance !== true && !String(task?.id || '').startsWith('repeatinst:'))
            .map((task) => String(task?.id || '').trim())
            .filter(Boolean));
        if (refreshedSourceIds.size > 0) {
            Array.from(merged.entries()).forEach(([id, task]) => {
                const sourceId = String(task?.sourceTaskId || task?.recurringSourceTaskId || '').trim();
                if (refreshedSourceIds.has(id) || (sourceId && refreshedSourceIds.has(sourceId))) merged.delete(id);
            });
        }
        tasks.forEach((t) => {
            const id = String(t?.id || '').trim();
            const previous = id ? previousById.get(id) : null;
            if (previous && ctx.summaryH2ResolvedIds instanceof Set && ctx.summaryH2ResolvedIds.has(id)) {
                t.h2 = String(previous?.h2 || '').trim();
                t.h2Id = String(previous?.h2Id || '').trim();
            }
            if (id) merged.set(id, t);
            const did = String(t?.docId || t?.root_id || '').trim();
            if (did) {
                ctx.docNameMap = (ctx.docNameMap && typeof ctx.docNameMap === 'object') ? ctx.docNameMap : {};
                if (!ctx.docNameMap[did]) ctx.docNameMap[did] = String(t?.docName || '').trim() || did;
            }
        });
        ctx.summaryTasks = Array.from(merged.values());
        const nextCount = {};
        (ctx.summaryTasks || []).forEach((t) => {
            const did = String(t?.docId || t?.root_id || '').trim();
            if (!did) return;
            nextCount[did] = Number(nextCount[did] || 0) + 1;
        });
        ctx.docTaskCount = nextCount;
    }

    function __tmSummaryAttachSchedules(tasks, schedules) {
        const byId = new Map(tasks.map(task => [task.id, task]));
        const byPlannedDay = new Map();
        for (const task of tasks) {
            if (task.sourceTaskId && task.plannedDate) byPlannedDay.set(task.sourceTaskId + '/' + task.plannedDate, task);
        }
        for (const schedule of schedules) {
            const day = schedule.instanceDay || __tmSummaryDateFmt(new Date(schedule.startMs));
            const instance = (!schedule.repeatRule || schedule.instanceDay) && byPlannedDay.get(schedule.taskId + '/' + day);
            const owner = instance || byId.get(schedule.taskId);
            if (owner) (owner.schedules ||= []).push(schedule);
        }
    }

    async function __tmSummaryUpdatePreview(root, ctx, filter) {
        const revision = ++ctx.previewRevision;
        const current = () => state.summaryModal === root && revision === ctx.previewRevision;
        const outputButtons = root.querySelectorAll('[data-tm-summary-action="copy"], [data-tm-summary-action="export"]');
        outputButtons.forEach(button => { button.disabled = true; });
        const editor = root.querySelector('[data-tm-summary="preview"]');
        editor.readOnly = true;
        let warning = '';
        try {
            await __tmSummaryEnsureTasksForFilter(ctx, filter);
            await __tmSummaryEnsureH2Contexts(ctx, filter);
            if (!current()) return false;
            const tasks = __tmSummaryCollectTasks(ctx, filter);
            if (filter.fields.schedules && tasks.length) {
                try {
                    if (!globalThis.__tmCalendar) await globalThis.__taskHorizonEnsureCalendarAssets?.();
                    if (!current()) return false;
                    const ids = new Set(tasks.map(task => task.id));
                    const historyOnlyDays = new Map();
                    for (const task of tasks) {
                        if (!task.sourceTaskId || !task.plannedDate || ids.has(task.sourceTaskId)) continue;
                        if (!historyOnlyDays.has(task.sourceTaskId)) historyOnlyDays.set(task.sourceTaskId, new Set());
                        historyOnlyDays.get(task.sourceTaskId).add(task.plannedDate);
                    }
                    for (const id of historyOnlyDays.keys()) ids.add(id);
                    const schedules = await globalThis.__tmCalendar.listTaskSchedulesByTaskIds(ids, { start: filter.start, end: filter.end, historyOnlyDays });
                    __tmSummaryAttachSchedules(tasks, schedules);
                } catch (error) {
                    warning = __tmT("settings.summarySchedulesUnavailable");
                }
            }
            if (!current()) return false;
            const view = { warning };
            const md = __tmSummaryGenerateMarkdown(tasks, filter, ctx, view);
            ctx.generated = warning ? md + '\n\n> ' + warning : md;
            editor.value = ctx.generated;
            ctx.renderPreview?.(view, filter);
            if (warning) hint(warning, 'warning');
            return !warning;
        } finally {
            if (current()) {
                editor.readOnly = false;
                outputButtons.forEach(button => { button.disabled = false; });
            }
        }
    }

    const __tmSummaryIcon = (name, size = 16) => __tmLucideIconSvg(name, { size, className: 'tm-summary-icon' });

    function __tmSummaryRenderReading(view, filter, presets) {
        const { date } = globalThis.__taskHorizonHostBridge.i18n;
        const period = presets[filter.preset];
        const title = !view.isReport && period && filter.preset !== 'all' ? __tmT('summary.periodTitle', { period }) : view.title;
        const formatDay = (value, year) => date(new Date(`${value}T12:00:00`), { year, month: 'short', day: 'numeric' });
        const formatRange = (from, to) => {
            if (!from && !to) return '';
            if (!from) return __tmT('summary.until', { date: formatDay(to, 'numeric') });
            if (!to) return __tmT('summary.since', { date: formatDay(from, 'numeric') });
            if (from === to) return formatDay(from, 'numeric');
            return `${formatDay(from, 'numeric')} – ${formatDay(to, from.slice(0, 4) === to.slice(0, 4) ? undefined : 'numeric')}`;
        };
        const customMeta = view.customMeta.map(field => {
            if (field.label) return ['funnel', field.label];
            const range = formatRange(field.from, field.to);
            const value = range && field.includeEmpty ? __tmT('summary.orEmpty', { range }) : range || __tmT('common.notSet');
            return ['calendar-blank', `${field.name}: ${value}`];
        });
        const meta = [
            ['calendar-blank', formatRange(filter.start, filter.end) || view.rangeLabel], ['stack-simple', view.group],
            ['file-text', view.doc], ['check-circle-2', view.status], ['flag', view.priority], ...customMeta,
        ].filter(([, text]) => text).map(([icon, text]) => `<span>${__tmSummaryIcon(icon, 14)}${esc(text)}</span>`).join('');
        const showAll = view.isReport && view.status
            ? `<button class="tm-summary-btn" data-tm-summary-action="all-statuses">${__tmT('summary.allStatuses')}</button>` : '';
        const sections = view.sections.map(section => {
            let heading = esc(section.title);
            if (filter.groupBy === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(section.title)) {
                const day = new Date(`${section.title}T12:00:00`);
                heading = `${esc(date(day, { month: 'short', day: 'numeric' }))} <small>${esc(date(day, { weekday: 'short' }))}</small>`;
            }
            const rows = section.rows.map(row => {
                const extra = [row.dates, ...row.ext].filter(Boolean).join(' · ');
                const details = row.details.map(line => `<div>${esc(line.trim().replace(/^- /, ''))}</div>`).join('');
                return `<div class="tm-summary-task" style="--level:${row.level}">
                    <i class="tm-summary-tick${row.done ? ' is-done' : ''}" aria-label="${esc(row.done ? __tmT('ai.completed') : __tmT('ai.notDone'))}"></i>
                    <div>${esc(row.body)}${extra ? ` <small>${esc(extra)}</small>` : ''}${details}</div>
                </div>`;
            }).join('');
            return `<section><div class="tm-summary-heading"><strong>${heading}</strong><span>${__tmT('summary.items', { count: section.count })}</span></div>
                ${rows || `<small>${esc(__tmT('common.none'))}</small>`}</section>`;
        }).join('');
        return `<div class="tm-summary-title">${esc(title)}</div><div class="tm-summary-meta">${meta}${showAll}</div>
            ${view.warning ? `<p>${esc(view.warning)}</p>` : ''}
            ${sections || `<div class="tm-summary-empty">${__tmT('summary.empty')}<button class="tm-summary-btn" data-tm-summary-action="reset">${__tmT('summary.reset')}</button></div>`}`;
    }

    function __tmSummaryRenderEdited(text) {
        // User edits are untrusted text, including raw HTML and task names.
        return text.split('\n').map(line => {
            if (line.startsWith('# ')) return `<div class="tm-summary-title">${esc(line.slice(2))}</div>`;
            if (line.startsWith('## ')) return `<div class="tm-summary-heading"><strong>${esc(line.slice(3))}</strong></div>`;
            const task = line.match(/^( *)- \[([xX ])\] (.*)$/);
            if (task) return `<div class="tm-summary-task" style="--level:${task[1].length / 2}"><i class="tm-summary-tick${task[2] !== ' ' ? ' is-done' : ''}"></i><div>${esc(task[3])}</div></div>`;
            return `<div class="tm-summary-line">${esc(line) || '<br>'}</div>`;
        }).join('');
    }

    function __tmSummaryPositionMenu(anchor, panel, dates = false) {
        const rect = anchor.getBoundingClientRect();
        const { width, height } = panel.getBoundingClientRect();
        const area = anchor.closest('.tm-summary-modal').getBoundingClientRect();
        let left = anchor.closest('.tm-summary-tools') ? rect.right - width : rect.left;
        let top = rect.bottom + 5;
        if (dates && window.innerWidth <= 800) {
            left = (window.innerWidth - width) / 2;
            top = area.top + (area.height - height) / 2;
        } else if (dates && rect.right + width + 24 <= window.innerWidth) {
            left = rect.right + 12;
            const box = anchor.closest('.tm-summary-box').getBoundingClientRect();
            top = Math.max(box.top + 8, Math.min(rect.top - 10, box.bottom - height - 8));
        } else if (top + height > area.bottom - 8 && rect.top - area.top > height + 14) {
            top = rect.top - height - 5;
        }
        panel.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
        panel.style.top = `${Math.max(area.top + 8, Math.min(top, area.bottom - height - 8))}px`;
    }

    function __tmSummaryRangeLabel(from, to) {
        const short = value => value.slice(5).replace('-', '/');
        if (!from) return to ? __tmT('summary.until', { date: short(to) }) : '';
        if (!to) return __tmT('summary.since', { date: short(from) });
        if (from === to) return short(from);
        return `${short(from)}–${short(to)}`;
    }

    function __tmSummaryBindDates(root, presets, commit) {
        const panel = root.querySelector('.tm-summary-dates');
        const presetInput = root.querySelector('[data-tm-summary="preset"]');
        let active = null;
        const close = (focus = false) => {
            if (!active) return;
            const { anchor } = active;
            active = null;
            if (__tmStandaloneTaskTimeHub?.trigger === anchor) __tmCloseStandaloneTaskTimeHub('summary', { immediate: true });
            panel.hidden = true;
            panel.replaceChildren();
            anchor.setAttribute('aria-expanded', 'false');
            if (focus) anchor.focus({ preventScroll: true });
        };
        function sync() {
            const { from, to, preset, anchor } = active;
            const label = panel.querySelector('[data-empty-label]');
            if (label) label.textContent = from || to ? __tmT('summary.includeEmpty') : __tmT('summary.showEmpty');
            panel.querySelectorAll('[data-preset]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.preset === preset)));
            const invalid = !!(from && to && from > to);
            panel.querySelector('[data-apply]').disabled = invalid;
            panel.querySelector('[role="alert"]').hidden = !invalid;
            __tmSummaryPositionMenu(anchor, panel, true);
        }
        async function mount() {
            const draft = active;
            const { anchor, from, to } = draft;
            // Presets remount the shared hub to focus the selected month. Never persist to a task.
            if (__tmStandaloneTaskTimeHub?.trigger === anchor) __tmCloseStandaloneTaskTimeHub('summary-preset', { immediate: true });
            const hub = await window.tmOpenTaskTimeHub('', anchor, {
                task: { startDate: from, completionTime: to }, draft: true, groupRange: true,
                hideReminder: true, hideSchedule: true, hideRepeat: true,
                activeField: from && !to ? 'completionTime' : 'startDate',
                isAnchorInteraction: event => panel.contains(event.target),
                onChange: ({ patch }) => {
                    if (active !== draft) return;
                    if ('startDate' in patch) draft.from = patch.startDate || '';
                    if ('completionTime' in patch) draft.to = patch.completionTime || '';
                    draft.preset = 'custom';
                    sync();
                },
                onClose: ({ reason }) => {
                    if (active === draft && reason !== 'summary-preset') close(reason.startsWith('escape'));
                },
            });
            if (active !== draft || !hub) {
                if (hub && __tmStandaloneTaskTimeHub?.popover === hub) __tmCloseStandaloneTaskTimeHub('summary', { immediate: true });
                if (active === draft) close();
                return;
            }
            hub.removeAttribute('role');
            hub.removeAttribute('aria-label');
            panel.querySelector('.tm-summary-hub').replaceChildren(hub);
            anchor.setAttribute('aria-expanded', 'true');
            sync();
        }
        function open(anchor) {
            const toggle = active?.anchor === anchor;
            close();
            if (toggle) return;
            const field = anchor.closest('[data-tm-summary-date-filter]');
            const start = field ? field.querySelector('[data-tm-date-from]') : root.querySelector('[data-tm-summary="start"]');
            const end = field ? field.querySelector('[data-tm-date-to]') : root.querySelector('[data-tm-summary="end"]');
            const empty = field?.querySelector('[data-tm-date-empty]');
            active = { anchor, start, end, empty, from: start.value, to: end.value, preset: field ? '' : presetInput.value };
            const title = anchor.getAttribute('aria-label');
            panel.setAttribute('aria-label', title);
            panel.innerHTML = `<div class="tm-summary-panel-head"><strong>${esc(title)}</strong><button class="tm-summary-btn" data-clear>${__tmT('common.clear')}</button></div>
                ${field ? '' : `<div class="tm-summary-presets">${Object.entries(presets).map(([key, text]) => `<button class="tm-summary-btn" data-preset="${key}">${esc(text)}</button>`).join('')}</div>`}
                <div class="tm-summary-hub"></div><div role="alert" hidden>${__tmT('summary.invalidRange')}</div>
                <div class="tm-summary-date-foot">${field ? `<label><input type="checkbox" data-empty ${empty.checked ? 'checked' : ''}><span data-empty-label></span></label>` : `<span>${__tmT('summary.drag')}</span>`}
                    <button class="tm-summary-btn tm-summary-primary" data-apply>${__tmT('common.apply')}</button></div>`;
            panel.hidden = false;
            panel.querySelector('[data-clear]').focus({ preventScroll: true });
            sync();
            void mount();
        }
        panel.addEventListener('keydown', event => {
            if (event.key !== 'Tab') return;
            const buttons = [...panel.querySelectorAll('button:not(:disabled), input:not(:disabled), [tabindex="0"]')]
                .filter(el => el.tabIndex >= 0 && el.getClientRects().length);
            if (event.target === (event.shiftKey ? buttons[0] : buttons.at(-1))) {
                event.preventDefault();
                (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
            }
        });
        panel.addEventListener('click', event => {
            const button = event.target.closest('[data-preset], [data-clear], [data-apply]');
            if (!button || !active) return;
            if (button.hasAttribute('data-apply')) {
                const { start, end, from, to, empty, preset } = active;
                start.value = from;
                end.value = to;
                if (empty) empty.checked = panel.querySelector('[data-empty]').checked;
                else presetInput.value = from || to ? preset : 'all';
                close(true);
                commit();
            } else {
                const preset = button.dataset.preset || 'all';
                const range = __tmSummaryRangeFromPreset(preset);
                Object.assign(active, { preset, from: range.start, to: range.end });
                if (active.empty) panel.querySelector('[data-empty]').checked = false;
                void mount();
            }
        });
        return { open, close, reposition: () => { if (active) sync(); } };
    }

    function __tmCloseSummaryModal() {
        state.__summaryUnstack?.();
        state.__summaryUnstack = null;
        if (!state.summaryModal) return;
        state.summaryModal.__tmSummaryDispose?.();
        try { state.summaryModal.remove(); } catch (e) {}
        state.summaryModal = null;
    }

    window.tmShowSummaryModal = async function() {
        try { __tmHideMobileMenu(); } catch (e) {}
        try { tmCloseDesktopMenu(); } catch (e) {}
        if (!SettingsStore.loaded) await SettingsStore.load();
        __tmCloseSummaryModal();

        const docNameMap = {};
        (Array.isArray(state.taskTree) ? state.taskTree : []).forEach((d) => {
            const id = String(d?.id || '').trim();
            if (id) docNameMap[id] = String(d?.name || '').trim() || id;
        });
        (Array.isArray(state.allDocuments) ? state.allDocuments : []).forEach((d) => {
            const id = String(d?.id || '').trim();
            if (id && !docNameMap[id]) docNameMap[id] = String(d?.name || '').trim() || id;
        });
        Object.values(state.flatTasks || {}).forEach((t) => {
            const docId = String(t?.docId || t?.root_id || '').trim();
            if (!docId) return;
            if (!docNameMap[docId]) docNameMap[docId] = String(t?.docName || '').trim() || docId;
        });

        const statusOptions = Array.isArray(SettingsStore.data.customStatusOptions) ? SettingsStore.data.customStatusOptions : [];
        const statusMap = new Map();
        statusOptions.forEach((o) => {
            const id = String(o?.id || '').trim();
            if (!id) return;
            statusMap.set(id, String(o?.name || id));
        });

        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        const groupNameMap = { '__all__': __tmT("settings.allGroups") };
        groups.forEach((g) => {
            const gid = String(g?.id || '').trim();
            if (gid) groupNameMap[gid] = __tmResolveDocGroupName(g);
        });

        const groupOptions = [
            { id: '__all__', name: __tmT('settings.allGroups') },
            ...groups.map((g) => ({ id: String(g?.id || '').trim(), name: __tmResolveDocGroupName(g) })).filter(g => g.id)
        ];
        const statusSelectOptions = [
            { id: '__all__', name: __tmT("settings.allStatuses") },
            { id: '__done__', name: __tmT("ai.completed") },
            { id: '__undone__', name: __tmT("ai.notDone") },
            ...Array.from(statusMap.keys()).map((id) => ({ id, name: statusMap.get(id) || id }))
        ];
        const customFieldDefs = (typeof __tmGetCustomFieldDefs === 'function' ? __tmGetCustomFieldDefs() : [])
            .filter((field) => field?.enabled !== false && ['single', 'multi', 'date'].includes(String(field?.type || '').trim()));
        const statusPickerMarkup = __tmSummaryRenderMultiPicker({
            key: 'status',
            items: statusSelectOptions,
            allOptionId: '__all__',
            allLabel: __tmT("settings.allStatuses"),
            ariaLabel: __tmT("kernel.status"),
        });
        const priorityPickerMarkup = __tmSummaryRenderMultiPicker({
            key: 'priority',
            items: [
                { id: '__all__', name: __tmT("settings.allPriorities") },
                { id: 'high', name: __tmT("common.high") },
                { id: 'medium', name: __tmT("common.medium") },
                { id: 'low', name: __tmT("common.low") },
                { id: 'none', name: __tmT("common.none") },
            ],
            allOptionId: '__all__',
            allLabel: __tmT('summary.any'),
            ariaLabel: __tmT("kernel.importance"),
        });
        const icon = __tmSummaryIcon;
        const presets = {
            all: __tmT('settings.allTime'), today: __tmT('common.today'), this_week: __tmT('task.thisWeek'),
            last_week: __tmT('settings.lastWeek'), this_month: __tmT('task.thisMonth'), last_month: __tmT('calendar.lastMonth'),
        };
        const grouping = {
            status: __tmT('settings.groupByStatus'), date: __tmT('settings.groupByCompletionDate'),
            priority: __tmT('settings.groupByPriority'), doc: __tmT('calendar.groupByDocument'),
            h2: __tmT('settings.groupByHeading'), report: __tmT('summary.report'),
        };
        const row = (name, control) => `<div class="tm-summary-row"><span title="${esc(name)}">${esc(name)}</span>${control}</div>`;
        const rangeButton = name => `<button class="tm-summary-btn tm-summary-range" data-tm-summary-action="dates" aria-label="${esc(name)}" aria-haspopup="dialog" aria-expanded="false"><span></span>${icon('calendar-blank', 15)}</button>`;
        const customFieldFilterMarkup = customFieldDefs.map((field) => {
            const fieldId = String(field?.id || '').trim();
            if (!fieldId) return '';
            const name = String(field.name || fieldId);
            if (field.type === 'date') {
                return row(name, `<div data-tm-summary-date-filter="${esc(fieldId)}">
                    <input type="hidden" data-tm-date-from><input type="hidden" data-tm-date-to>
                    <input type="checkbox" hidden data-tm-date-empty>${rangeButton(name)}</div>`);
            }
            const runtime = typeof __tmGetCustomFieldOptionRuntime === 'function' ? __tmGetCustomFieldOptionRuntime(field) : null;
            const items = (Array.isArray(runtime?.options) ? runtime.options : (Array.isArray(field.options) ? field.options : []))
                .map((option) => {
                    const id = String(option?.id || '').trim();
                    if (!id) return null;
                    return { id, value: `option:${id}`, name: runtime?.pathById?.get?.(id) || String(option?.name || id) };
                }).filter(Boolean);
            items.push({ id: '__empty__', value: '__empty__', name: __tmT('common.notSet') });
            return row(name, __tmSummaryRenderMultiPicker({
                key: `custom:${fieldId}`, items, triggerLabel: __tmT('summary.any'), ariaLabel: name,
                pickerAttribute: `data-tm-summary-custom-filter="${esc(fieldId)}"`,
            }));
        }).join('');
        const customFieldDisplayMarkup = customFieldDefs.map((field) => {
            const fieldId = String(field?.id || '').trim();
            if (!fieldId) return '';
            return `<label><input type="checkbox" data-tm-summary="customFieldDisplay" data-tm-summary-custom-field-display value="${esc(fieldId)}">${esc(field.name || fieldId)}</label>`;
        }).join('');
        const groupsMarkup = `<details class="tm-summary-group-picker" data-tm-summary-group-picker>
            <summary class="tm-summary-group-trigger" data-tm-summary-group-trigger aria-label="${esc(__tmT('settings.chooseDocumentGroupsForTheSummary'))}">
                <span data-tm-summary-group-label>${__tmT('settings.allGroups')}</span>${icon('caret-down', 14)}
            </summary>
            <div class="tm-summary-group-menu" data-tm-summary-group-menu role="group" aria-label="${esc(__tmT('settings.summarydocumentGroupsscope'))}">
                ${groupOptions.map(g => `<label><input type="checkbox" data-tm-summary-group-option value="${esc(g.id)}"${g.id === '__all__' ? ' checked' : ''}><span>${esc(g.name)}</span></label>`).join('')}
            </div>
        </details>`;
        // A desktop Dock can use mobile controls, but the summary opens in the full workspace.
        const isMobileSummary = __tmIsRuntimeMobileClient();
        state.summaryModal = document.createElement('div');
        state.summaryModal.className = `tm-modal tm-summary-modal${isMobileSummary ? ' tm-modal--mobile' : ''}`;
        state.summaryModal.style.zIndex = '200001';
        const box = document.createElement('div');
        box.className = 'tm-box tm-summary-box';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', __tmT('summary.title'));
        box.lang = globalThis.__taskHorizonHostBridge.i18n.locale;
        box.innerHTML = `
            <div class="tm-summary-header">
                <strong>${icon('file-text', 18)}${__tmT('summary.title')}</strong>
                <button class="tm-summary-btn" data-tm-summary-action="drawer" aria-expanded="false">${icon('funnel')}${__tmT('summary.filter')}</button>
                <button class="tm-summary-btn" data-tm-summary-action="maximize" aria-label="${esc(__tmT('summary.maximize'))}">${icon('corners-out')}</button>
                <button class="tm-summary-btn" data-tm-summary-action="close" aria-label="${esc(__tmT('common.close'))}">${icon('x')}</button>
            </div>
            <div class="tm-summary-body">
                <div class="tm-summary-scrim" data-tm-summary-action="drawer"></div>
                <aside class="tm-summary-toolbar">
                    <div class="tm-summary-panel-head"><strong>${__tmT('task.filterConditions2')}</strong>
                        <button class="tm-summary-btn" data-tm-summary-action="reset">${icon('arrow-counter-clockwise', 14)}${__tmT('homepage.reset')}</button>
                        <button class="tm-summary-btn" data-tm-summary-action="drawer" aria-label="${esc(__tmT('common.close'))}">${icon('x')}</button>
                    </div>
                    <input type="hidden" data-tm-summary="preset" value="this_week">
                    <input type="hidden" data-tm-summary="start"><input type="hidden" data-tm-summary="end">
                    <input type="hidden" data-tm-summary="group" value="__all__">
                    ${row(__tmT('summary.range'), rangeButton(__tmT('summary.range')))}
                    ${row(__tmT('summary.groups'), groupsMarkup)}
                    ${row(__tmT('kernel.documents'), `<div class="tm-summary-doc"><select data-tm-summary="doc" aria-label="${esc(__tmT('kernel.documents'))}"></select>${icon('caret-down', 14)}</div>`)}
                    ${row(__tmT('homepage.taskStatus'), statusPickerMarkup)}
                    ${row(__tmT('kernel.importance'), priorityPickerMarkup)}
                    ${customFieldFilterMarkup ? `<details class="tm-summary-custom" open>
                        <summary><strong>${__tmT('task.customColumn')}</strong><span data-custom-count></span>${icon('caret-down', 14)}</summary>
                        ${customFieldFilterMarkup}
                    </details>` : ''}
                </aside>
                <div class="tm-summary-main">
                    <div class="tm-summary-tools">
                        <div class="tm-summary-tabs" role="tablist">
                            <button class="tm-summary-btn" data-tm-summary-action="read" role="tab" aria-selected="true">${icon('eye')}${__tmT('task.preview')}</button>
                            <button class="tm-summary-btn" data-tm-summary-action="edit" role="tab" aria-selected="false" tabindex="-1">${icon('square-pen')}Markdown</button>
                        </div>
                        <input type="hidden" data-tm-summary="groupBy" value="status">
                        <details class="tm-summary-group-picker tm-summary-grouping">
                            <summary class="tm-summary-btn">${icon('stack-simple')}<span data-group-label></span>${icon('caret-down', 12)}</summary>
                            <div class="tm-summary-group-menu">${Object.entries(grouping).map(([key, label]) => `<button class="tm-summary-btn" data-tm-summary-action="group" value="${key}"><span>${esc(label)}${key === 'report' ? `<small>${__tmT('summary.reportHint')}</small>` : ''}</span></button>`).join('')}</div>
                        </details>
                        <details class="tm-summary-group-picker tm-summary-fields">
                            <summary class="tm-summary-btn" aria-label="${esc(__tmT('summary.fields'))}">${icon('columns-3')}<span class="tm-summary-wide">${__tmT('summary.fields')}</span><span class="tm-summary-narrow">${__tmT('summary.shortFields')}</span><span data-field-count></span>${icon('caret-down', 12)}</summary>
                            <div class="tm-summary-group-menu">
                                <label><input type="checkbox" data-tm-summary="fieldTaskName" checked>${__tmT("task.taskName")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldDocName">${__tmT("task.documentName")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldPriority">${__tmT("kernel.importance")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldStatus">${__tmT("kernel.status")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldStartDate">${__tmT("kernel.startDate")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldDueDate">${__tmT("kernel.dueDate")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldCompletionDate">${__tmT("calendar.completionDate")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldFocusDuration">${__tmT("settings.focusTime2")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldRemark">${__tmT("kernel.note")}</label>
                                <label><input type="checkbox" data-tm-summary="fieldSchedules" checked>${__tmT("kernel.schedule")}</label>
                                ${customFieldDisplayMarkup}
                            </div>
                        </details>
                    </div>
                    <div class="tm-summary-reading" tabindex="0">${__tmT('settings.loadingSummaryData')}</div>
                    <textarea class="tm-summary-preview" data-tm-summary="preview" aria-label="Markdown" hidden></textarea>
                </div>
            </div>
            <div class="tm-summary-footer">
                <div class="tm-summary-stats" role="status"><span class="tm-summary-wide"></span><span class="tm-summary-narrow"></span><span></span></div>
                <button class="tm-summary-btn" data-tm-summary-action="refresh" aria-label="${esc(__tmT('summary.regenerate'))}">${icon('refresh-cw')}<span>${__tmT('summary.regenerate')}</span></button>
                <button class="tm-summary-btn tm-summary-outline" data-tm-summary-action="export" aria-label="${esc(__tmT('settings.export'))}">${icon('tray-arrow-down')}<span>${__tmT('settings.export')}</span></button>
                <button class="tm-summary-btn tm-summary-primary" data-tm-summary-action="copy">${icon('clipboard-list')}<span class="tm-summary-wide">${__tmT('summary.copy')}</span><span class="tm-summary-narrow">${__tmT('task.copy')}</span></button>
            </div>
            <div class="tm-summary-dates" role="dialog" hidden></div>
            <dialog class="tm-summary-confirm">
                <form method="dialog">${__tmT('summary.overwrite')}
                    <div><button class="tm-summary-btn" value="cancel">${__tmT('common.cancel')}</button>
                    <button class="tm-summary-btn tm-summary-primary" value="apply">${__tmT('summary.regenerate')}</button></div>
                </form>
            </dialog>`;
        state.summaryModal.appendChild(box);
        document.body.appendChild(state.summaryModal);
        if (isMobileSummary) {
            try { __tmApplyMobileBrowserViewportMetrics(state.summaryModal); } catch (e) {}
        }
        const root = state.summaryModal;
        root.__tmSummaryGroupNameMap = groupNameMap;
        const q = selector => root.querySelector(selector);
        const editor = q('.tm-summary-preview');
        const reading = q('.tm-summary-reading');
        const stats = q('.tm-summary-stats');
        const dialog = q('.tm-summary-confirm');
        const initialSummaryFilter = SettingsStore.data.summaryFilter;
        const savedFilter = __tmSummaryLoadSavedFilter() || __tmSummaryNormalizeSavedFilter({});
        const ctx = {
            docNameMap, docTaskCount: {}, groupDocIdsMap: {}, docGroupIdsMap: {}, allDocIds: [],
            statusMap, groupNameMap, customFieldDefs, summaryTasks: [], previewRevision: 0,
            summaryH2ResolvedIds: new Set(), loading: true, generated: '',
        };
        const dirty = () => editor.value !== ctx.generated;
        const updateStats = () => {
            stats.lastElementChild.textContent = dirty() ? __tmT('summary.edited') : __tmT('summary.generated', { time: ctx.generatedTime });
        };
        ctx.renderPreview = (view, filter) => {
            ctx.generatedTime = view.now.slice(-8);
            ctx.reading = __tmSummaryRenderReading(view, filter, presets);
            reading.innerHTML = ctx.reading;
            editor.scrollTop = reading.scrollTop = 0;
            stats.firstElementChild.textContent = __tmT('summary.count', { count: view.count });
            stats.children[1].textContent = __tmT('summary.shortCount', { count: view.count });
            updateStats();
        };
        const switchView = edit => {
            editor.hidden = !edit;
            reading.hidden = edit;
            root.querySelectorAll('[role="tab"]').forEach(tab => {
                const selected = edit === (tab.dataset.tmSummaryAction === 'edit');
                tab.setAttribute('aria-selected', String(selected));
                tab.tabIndex = selected ? 0 : -1;
            });
            if (!edit) reading.innerHTML = dirty() ? __tmSummaryRenderEdited(editor.value) : ctx.reading;
        };
        editor.addEventListener('input', updateStats);
        q('.tm-summary-tabs').addEventListener('keydown', event => {
            if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            switchView(editor.hidden);
            q('[role="tab"][aria-selected="true"]').focus();
        });
        const syncControls = filter => {
            q('[data-group-label]').textContent = grouping[filter.groupBy];
            q('.tm-summary-grouping summary').setAttribute('aria-label', grouping[filter.groupBy]);
            root.querySelectorAll('[data-tm-summary-action="group"]').forEach(button => button.setAttribute('aria-pressed', String(button.value === filter.groupBy)));
            q('[data-field-count]').textContent = root.querySelectorAll('.tm-summary-fields input:checked').length;
            const count = Object.keys(filter.customFieldFilters).length;
            if (q('[data-custom-count]')) q('[data-custom-count]').textContent = count || '';
            root.querySelectorAll('.tm-summary-range').forEach(button => {
                const field = button.closest('[data-tm-summary-date-filter]');
                const { from, to, includeEmpty } = field ? filter.customFieldFilters[field.dataset.tmSummaryDateFilter] || {} : { from: filter.start, to: filter.end };
                const range = __tmSummaryRangeLabel(from, to);
                const label = field ? '' : presets[filter.preset];
                const empty = includeEmpty ? (range ? __tmT('summary.shortEmpty') : __tmT('summary.showEmpty')) : '';
                const primary = label || range || empty || __tmT('summary.anyDate');
                const secondary = label ? range : (range ? empty : '');
                button.firstElementChild.innerHTML = esc(primary) + (secondary ? `<small>${esc(secondary)}</small>` : '');
                button.classList.toggle('is-muted', !range && !empty);
                button.title = [label, from, to, empty].filter(Boolean).join(' · ');
            });
            root.querySelectorAll('.tm-summary-group-trigger').forEach(trigger => {
                const selected = trigger.parentElement.querySelector('input:checked');
                trigger.classList.toggle('is-muted', !selected || selected.value === '__all__');
                trigger.title = trigger.firstElementChild.textContent;
            });
            q('[data-tm-summary="doc"]').classList.toggle('is-muted', filter.docId === '__all__');
        };
        const restore = filter => {
            __tmSummarySyncGroupPicker(root, __tmSummaryGetGroupIds(filter));
            __tmSummaryRefreshDocOptions(root, ctx);
            __tmSummaryApplySavedFilter(root, filter, { includeDoc: true });
            syncControls(__tmSummaryReadFilter(root));
        };
        const commit = async (refresh = false) => {
            if (dirty()) {
                dialog.returnValue = 'cancel';
                dialog.showModal();
                await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
                if (state.summaryModal !== root) return;
                if (dialog.returnValue !== 'apply') {
                    if (ctx.filter) restore(ctx.filter);
                    return;
                }
            }
            const filter = __tmSummaryReadFilter(root);
            // Save confirmed changes before the async preview can be superseded or closed.
            // Opening or refreshing may see temporarily unavailable options and must not overwrite preferences.
            const changed = !ctx.loading && !refresh;
            if (changed) __tmSummarySaveFilter(filter);
            syncControls(filter);
            const update = __tmSummaryUpdatePreview(root, ctx, filter);
            const revision = ctx.previewRevision;
            try {
                const success = await update;
                if (state.summaryModal !== root || ctx.previewRevision !== revision) return;
                ctx.filter = filter;
                if (success && refresh) hint(__tmT('settings.summaryGenerated'), 'success');
            } catch (error) {
                if (state.summaryModal !== root || ctx.previewRevision !== revision) return;
                console.error('[Task Horizon] Summary generation failed', error);
                if (ctx.filter) {
                    restore(ctx.filter);
                    if (changed) __tmSummarySaveFilter(ctx.filter);
                } else reading.textContent = __tmT('summary.error');
                hint(__tmT('summary.error'), 'error');
            }
        };
        const dates = __tmSummaryBindDates(root, presets, commit);
        const closeOtherPickers = event => {
            const activePicker = event?.target?.closest?.('.tm-summary-group-picker');
            root.querySelectorAll('.tm-summary-group-picker[open]').forEach(picker => {
                if (picker !== activePicker) picker.open = false;
            });
        };
        const placePicker = picker => __tmSummaryPositionMenu(picker.firstElementChild, picker.lastElementChild);
        root.addEventListener('toggle', event => {
            const picker = event.target;
            if (picker.open && picker.matches('.tm-summary-group-picker')) {
                closeOtherPickers(event);
                placePicker(picker);
            }
        }, true);
        const reposition = () => {
            if (box.classList.contains('is-filtering') && window.innerWidth > 800) drawer(false);
            root.querySelectorAll('.tm-summary-group-picker[open]').forEach(placePicker);
            dates.reposition();
        };
        const drawer = open => {
            box.classList.toggle('is-filtering', open);
            q('.tm-summary-main').inert = open;
            if (!open) dates.close();
            const trigger = q('.tm-summary-header [data-tm-summary-action="drawer"]');
            trigger.setAttribute('aria-expanded', String(open));
            (open ? q('.tm-summary-toolbar [data-tm-summary-action="drawer"]') : trigger).focus();
        };
        state.__summaryUnstack = __tmModalStackBind(() => {
            if (dialog.open) { dialog.close('cancel'); return false; }
            const picker = q('.tm-summary-group-picker[open]');
            if (picker) { picker.open = false; picker.firstElementChild.focus(); return false; }
            if (box.classList.contains('is-filtering')) { drawer(false); return false; }
            __tmCloseSummaryModal();
        });
        let toolbarObserver;
        if (!isMobileSummary) {
            const bars = [...document.querySelectorAll('#toolbar, #windowControls, .toolbar__window, .toolbar--settings')];
            const measureToolbar = () => {
                const bottom = Math.max(0, ...bars.map(bar => bar.getBoundingClientRect().bottom));
                root.style.setProperty('--tm-summary-measured-top', `${Math.ceil(bottom)}px`);
                reposition();
            };
            measureToolbar();
            if (typeof ResizeObserver === 'function') {
                toolbarObserver = new ResizeObserver(measureToolbar);
                bars.forEach(bar => toolbarObserver.observe(bar));
            }
        }
        document.addEventListener('pointerdown', closeOtherPickers, true);
        window.addEventListener('resize', reposition);
        q('.tm-summary-toolbar').addEventListener('scroll', reposition);
        root.__tmSummaryDispose = () => {
            if (SettingsStore.saveDirty && SettingsStore.data.summaryFilter !== initialSummaryFilter) void SettingsStore.saveNow();
            document.removeEventListener('pointerdown', closeOtherPickers, true);
            window.removeEventListener('resize', reposition);
            toolbarObserver?.disconnect();
            dates.close();
            if (dialog.open) dialog.close('cancel');
        };
        __tmSummaryApplySavedFilter(root, savedFilter);
        syncControls(__tmSummaryReadFilter(root));
        const setLoading = loading => {
            ctx.loading = loading;
            root.setAttribute('aria-busy', String(loading));
            q('.tm-summary-body').inert = loading;
            root.querySelectorAll('.tm-summary-footer button').forEach(control => { control.disabled = loading; });
        };
        setLoading(true);
        root.addEventListener('change', event => {
            const target = event.target;
            if (ctx.loading || !(target instanceof Element)) return;
            if (target.matches('[data-tm-summary-group-option]')) {
                __tmSummaryHandleGroupOptionChange(root, target);
                __tmSummaryRefreshDocOptions(root, ctx);
            } else if (target.matches('[data-tm-summary-multi-option]')) {
                __tmSummaryHandleMultiOptionChange(root, target);
            } else if (!target.hasAttribute('data-tm-summary') || target === editor) return;
            void commit();
        });
        root.addEventListener('click', async event => {
            const target = event.target.closest?.('[data-tm-summary-action]');
            if (!target) return;
            const action = target.dataset.tmSummaryAction;
            if (action === 'close') return __tmCloseSummaryModal();
            if (action === 'maximize') {
                const full = box.classList.toggle('is-maximized');
                target.innerHTML = icon(full ? 'corners-in' : 'corners-out');
                target.setAttribute('aria-label', full ? __tmT('summary.restore') : __tmT('summary.maximize'));
                reposition();
                return;
            }
            if (ctx.loading || (ctx.loadFailed && action !== 'refresh')) return;
            if (action === 'dates') return dates.open(target);
            if (action === 'drawer') return drawer(!box.classList.contains('is-filtering'));
            if (action === 'read' || action === 'edit') return switchView(action === 'edit');
            if (action === 'group') {
                target.closest('details').open = false;
                q('.tm-summary-grouping summary').focus();
                const groupBy = q('[data-tm-summary="groupBy"]');
                if (target.value === groupBy.value) return;
                groupBy.value = target.value;
                return commit();
            }
            if (action === 'all-statuses') {
                __tmSummarySyncMultiPicker(root, 'status', ['__all__'], { allOptionId: '__all__' });
                return commit();
            }
            if (action === 'reset') {
                const { fields, groupBy } = __tmSummaryReadFilter(root);
                restore(__tmSummaryNormalizeSavedFilter({ fields, groupBy }));
                return commit();
            }
            if (action === 'refresh') return ctx.loadFailed ? window.tmShowSummaryModal() : commit(true);
            if (action === 'copy') {
                const text = editor.value;
                if (!text.trim()) {
                    hint(__tmT("settings.nothingToCopy"), 'warning');
                    return;
                }
                let ok = false;
                try {
                    if (navigator?.clipboard?.writeText) {
                        await navigator.clipboard.writeText(text);
                        ok = true;
                    }
                } catch (e2) {}
                if (!ok) {
                    try {
                        const hidden = editor.hidden;
                        try {
                            editor.hidden = false;
                            editor.focus();
                            editor.select();
                            ok = document.execCommand('copy');
                        } finally {
                            editor.hidden = hidden;
                            target.focus();
                        }
                    } catch (e2) {}
                }
                hint(ok ? __tmT("settings.summaryMarkdownCopied") : __tmT("ai.copyFailed"), ok ? 'success' : 'error');
                return;
            }
            if (action === 'export') {
                const text = editor.value;
                if (!text.trim()) {
                    hint(__tmT("settings.nothingToExport"), 'warning');
                    return;
                }
                const filter = __tmSummaryReadFilter(root);
                const prefix = filter.groupBy === 'report'
                    ? ({ today: 'today-report', this_week: 'this-week-report', last_week: 'last-week-report' }[filter.preset] || 'work-report')
                    : 'task-summary';
                const name = `${prefix}-${__tmSummaryDateFmt(new Date())}.md`;
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
                a.download = name;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                    try { URL.revokeObjectURL(a.href); } catch (e2) {}
                    try { a.remove(); } catch (e2) {}
                }, 0);
                hint(__tmT("settings.markdownExported"), 'success');
            }
        });

        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (state.summaryModal !== root) return;
        try {
            const docNamesPromise = __tmSummaryBuildDocNameMapByGroups(docNameMap);
            const scopePromise = Promise.all([
                __tmSummaryBuildGroupScope(),
                typeof __tmRefreshCustomFieldScopeMembership === 'function' ? __tmRefreshCustomFieldScopeMembership() : null,
            ]);
            const summaryTasksPromise = scopePromise.then(([scope]) => __tmSummaryLoadTasksByDocs(scope.allDocIds));
            const [resolvedDocNameMap, [groupScope], summaryTasks] = await Promise.all([docNamesPromise, scopePromise, summaryTasksPromise]);
            if (state.summaryModal !== root) return;

            Object.assign(docNameMap, resolvedDocNameMap);
            ctx.groupDocIdsMap = groupScope.groupDocIdsMap;
            ctx.docGroupIdsMap = groupScope.docGroupIdsMap;
            ctx.allDocIds = groupScope.allDocIds;
            ctx.summaryTasks = summaryTasks;
            summaryTasks.forEach((task) => {
                const docId = String(task?.docId || task?.root_id || '').trim();
                if (!docId) return;
                ctx.docTaskCount[docId] = Number(ctx.docTaskCount[docId] || 0) + 1;
                if (!docNameMap[docId]) docNameMap[docId] = String(task?.docName || '').trim() || docId;
            });
            __tmSummaryRefreshDocOptions(root, ctx);
            __tmSummaryApplySavedFilter(root, savedFilter, { includeDoc: true });
            await commit();
        } catch (error) {
            if (state.summaryModal !== root) return;
            console.error('[Task Horizon] Summary data unavailable', error);
            ctx.loadFailed = true;
            reading.textContent = __tmT('summary.error');
        } finally {
            if (state.summaryModal === root) {
                setLoading(false);
                if (ctx.loadFailed) {
                    q('.tm-summary-body').inert = true;
                    q('[data-tm-summary-action="copy"]').disabled = true;
                    q('[data-tm-summary-action="export"]').disabled = true;
                }
            }
        }
    };
