    (function () {
        const normalizeId = (value) => String(value || '').trim();
        const schema = globalThis.__tmTaskFieldSchema;
        const getFieldGroup = (name) => Object.freeze(schema?.getGroup?.(name) || []);
        const SCORE_SOURCE_FIELDS = getFieldGroup('scoreSource');
        const COMPLETION_FIELDS = getFieldGroup('completion');
        // A check-in's displayed date comes from its schedule even when its stored dates are empty.
        const TIME_FIELDS = [...getFieldGroup('time'), 'repeatRule', 'repeatState'];
        const DOCUMENT_FIELDS = getFieldGroup('document');
        const SEARCH_FIELDS = getFieldGroup('search');
        const CALENDAR_FIELDS = getFieldGroup('calendar');
        let runtimeHandler = null;

        const normalizeField = (value) => {
            const raw = normalizeId(value);
            if (!raw) return '';
            return schema?.normalizeField?.(raw) || raw;
        };

        const collectPatchFields = (patch = {}, explicitFields = []) => {
            const out = new Set();
            const source = patch && typeof patch === 'object' ? patch : {};
            const add = (value) => {
                const field = normalizeField(value);
                if (field) out.add(field);
            };
            (Array.isArray(explicitFields) ? explicitFields : []).forEach(add);
            Object.keys(source).forEach((key) => {
                add(key);
                if (normalizeField(key) !== 'customFieldValues') return;
                const values = source[key];
                if (!(values && typeof values === 'object' && !Array.isArray(values))) return;
                Object.keys(values).forEach((fieldId) => {
                    const id = normalizeId(fieldId);
                    if (id) out.add(`customField:${id}`);
                });
            });
            return out;
        };

        const addRuleDependency = (set, fieldInput) => {
            const key = normalizeField(fieldInput);
            const field = key.startsWith('cf:') ? `customField:${key.slice(3)}` : key;
            if (!field) return;
            set.add(field);
            if (field === 'priorityScore') SCORE_SOURCE_FIELDS.forEach((item) => set.add(item));
            if (field === 'taskDate' || field === 'completionTime' || field === 'taskDateRange') {
                ['startDate', 'completionTime', 'repeatRule', 'repeatState', 'repeatHistory'].forEach((item) => set.add(item));
            }
            if (field === 'tomatoCount') {
                ['tomatoMinutes', 'tomatoHours', 'repeatRule', 'repeatState', 'repeatHistory'].forEach((item) => set.add(item));
            }
        };

        const compileRuleDependencies = (rule = null) => {
            const filterFields = new Set();
            const sortFields = new Set();
            if (rule && typeof rule === 'object') {
                (Array.isArray(rule.conditions) ? rule.conditions : []).forEach((condition) => {
                    addRuleDependency(filterFields, condition?.field);
                    if (condition?.operator === 'range_overlap_today'
                        || condition?.operator === 'range_contains_relative_days') {
                        filterFields.add('startDate');
                        filterFields.add('completionTime');
                    }
                });
                (Array.isArray(rule.sort) ? rule.sort : []).forEach((sortRule) => {
                    addRuleDependency(sortFields, sortRule?.field);
                });
            }
            return { filterFields, sortFields };
        };

        const fieldsIntersect = (changedFields, dependencies) => {
            // TaskStore advances updated whenever it applies a local field patch.
            if (changedFields.size > 0 && dependencies.has('updated')) return true;
            for (const field of changedFields) {
                if (dependencies.has(field)) return true;
            }
            return false;
        };

        const isTaskCompleted = (task) => {
            if (!(task && typeof task === 'object')) return false;
            // View visibility follows today's check-in, without permanently completing the task.
            if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) {
                return __tmIsTaskCheckinChecked(task, new Date());
            }
            try {
                const resolver = globalThis.__tmTaskBoundary?.isTaskCompleted;
                if (typeof resolver === 'function') return resolver(task) === true;
            } catch (e) {}
            return task.done === true;
        };

        const isKanbanTaskVisibleByCompletion = (task, showCompletedTasks = false) => {
            if (!(task && typeof task === 'object')) return false;
            if (globalThis.__tmProjectVisibility?.isTaskHidden(task)) return false;
            if (showCompletedTasks === true) return true;
            const canceled = typeof __tmIsTaskCanceled === 'function'
                ? __tmIsTaskCanceled(task)
                : String(task.taskMarker ?? task.task_marker ?? task.marker ?? '').trim() === '-';
            return !canceled && !isTaskCompleted(task);
        };

        const analyzePatch = (patch = {}, contextInput = {}, explicitFields = []) => {
            const context = contextInput && typeof contextInput === 'object' ? contextInput : {};
            const changedFields = collectPatchFields(patch, explicitFields);
            const ruleDependencies = compileRuleDependencies(context.rule);
            const groupMode = normalizeId(context.groupMode) || 'none';
            const viewMode = normalizeId(context.viewMode);
            const kanbanMode = normalizeId(context.kanbanMode);
            const kanbanCardFields = new Set((Array.isArray(context.kanbanCardFields) ? context.kanbanCardFields : [])
                .map(normalizeField)
                .filter(Boolean));
            const has = (fields) => fields.some((field) => changedFields.has(field));
            const searchFields = new Set((Array.isArray(context.searchFields) ? context.searchFields : SEARCH_FIELDS)
                .map(normalizeField).filter(Boolean));
            const searchChanged = fieldsIntersect(changedFields, searchFields)
                || (changedFields.has('customFieldValues')
                    && !Array.from(changedFields).some((field) => field.startsWith('customField:'))
                    && Array.from(searchFields).some((field) => field.startsWith('customField:')));
            const filter = fieldsIntersect(changedFields, ruleDependencies.filterFields)
                || (context.dateFilterActive === true && (has(TIME_FIELDS) || changedFields.has('repeatHistory')))
                || (context.searchActive === true && searchChanged)
                || has(COMPLETION_FIELDS);
            const sort = fieldsIntersect(changedFields, ruleDependencies.sortFields)
                || changedFields.has('pinned')
                || (groupMode === 'none' && has(['priority', 'priorityScore']));
            let group = false;
            if (groupMode === 'time' && has(TIME_FIELDS)) group = true;
            else if (groupMode === 'task' && changedFields.has('content')) group = true;
            else if (groupMode === 'doc' && has(DOCUMENT_FIELDS)) group = true;
            else if (groupMode === 'quadrant' && (has(TIME_FIELDS) || has(['priority', 'priorityScore']))) group = true;
            if (context.completedTasksGroupBy === 'date' && changedFields.has('taskCompleteAt')) group = true;
            if (context.completedTasksGroupBy === 'title' && has(DOCUMENT_FIELDS)) group = true;
            if (viewMode === 'kanban') {
                if (has(['root_id', 'docId'])) group = true;
                if (kanbanMode === 'time' && has(TIME_FIELDS)) group = true;
                if (kanbanMode === 'heading' && has(DOCUMENT_FIELDS)) group = true;
                if (kanbanMode === 'quadrant' && (has(TIME_FIELDS) || has(['priority', 'priorityScore']))) group = true;
                if (kanbanCardFields.has('h2') && has(DOCUMENT_FIELDS)) group = true;
            }
            const projection = filter || sort || group;
            return {
                changedFields: Array.from(changedFields),
                filter,
                sort,
                group,
                projection,
                calendar: has(CALENDAR_FIELDS),
                requiresClosure: has(COMPLETION_FIELDS) || changedFields.has('parentTaskId'),
            };
        };

        const resolveCompletionChanged = (mutation = {}, patch = {}) => {
            const nextPatch = patch && typeof patch === 'object' ? patch : {};
            const hasDone = Object.prototype.hasOwnProperty.call(nextPatch, 'done');
            const hasStatus = Object.prototype.hasOwnProperty.call(nextPatch, 'customStatus');
            const hasCompletedAt = Object.prototype.hasOwnProperty.call(nextPatch, 'taskCompleteAt');
            const hasMarker = Object.prototype.hasOwnProperty.call(nextPatch, 'taskMarker')
                || Object.prototype.hasOwnProperty.call(nextPatch, 'task_marker');
            if (!hasDone && !hasStatus && !hasCompletedAt && !hasMarker) return null;

            const data = mutation?.data && typeof mutation.data === 'object' ? mutation.data : {};
            const statusBefore = data.statusBefore && typeof data.statusBefore === 'object' ? data.statusBefore : null;
            const inversePatch = mutation?.inversePatch && typeof mutation.inversePatch === 'object' ? mutation.inversePatch : null;
            const previousMarker = statusBefore?.marker ?? inversePatch?.taskMarker ?? inversePatch?.task_marker;
            const nextMarker = nextPatch.taskMarker ?? nextPatch.task_marker ?? data.projectionPatch?.taskMarker ?? data.projectionPatch?.task_marker;
            // 放弃与未完成之间切换时 done 都为 false，但完成分组仍需重排。
            if (previousMarker != null && nextMarker != null && (previousMarker === '-') !== (nextMarker === '-')) return true;
            if (!hasDone) return hasCompletedAt && !hasStatus && !hasMarker ? false : undefined;
            if (hasMarker && previousMarker == null) return undefined;
            if (statusBefore && Object.prototype.hasOwnProperty.call(statusBefore, 'done')) {
                return !!statusBefore.done !== !!nextPatch.done;
            }
            if (Object.prototype.hasOwnProperty.call(data, 'previousDone')) {
                return !!data.previousDone !== !!nextPatch.done;
            }
            if (inversePatch && Object.prototype.hasOwnProperty.call(inversePatch, 'done')) {
                return !!inversePatch.done !== !!nextPatch.done;
            }
            return undefined;
        };

        const mergeChangeSets = (entries = []) => {
            const fieldPatchByTask = new Map();
            const taskIds = new Set();
            const upsertedTaskIds = new Set();
            const deletedTaskIds = new Set();
            const affectedGroupIds = new Set();
            const affectedDocumentIds = new Set();
            const placementChanges = [];
            let structural = false;
            let reason = '';
            const addIds = (target, values) => {
                (Array.isArray(values) ? values : []).forEach((value) => {
                    const id = normalizeId(value?.taskID || value?.taskId || value);
                    if (id) target.add(id);
                });
            };
            (Array.isArray(entries) ? entries : []).forEach((entry) => {
                const mutation = entry?.mutation && typeof entry.mutation === 'object' ? entry.mutation : {};
                const changeSet = entry?.changeSet && typeof entry.changeSet === 'object' ? entry.changeSet : {};
                reason = normalizeId(mutation.source) || reason;
                addIds(upsertedTaskIds, changeSet.upsertedTaskIds);
                addIds(deletedTaskIds, changeSet.deletedTaskIds);
                addIds(affectedGroupIds, changeSet.affectedGroupIds);
                addIds(affectedDocumentIds, changeSet.affectedDocumentIds);
                addIds(taskIds, changeSet.upsertedTaskIds);
                addIds(taskIds, changeSet.deletedTaskIds);
                if (changeSet.structural === true) structural = true;
                (Array.isArray(changeSet.placementChanges) ? changeSet.placementChanges : []).forEach((item) => {
                    placementChanges.push(item);
                    const id = normalizeId(item?.taskId || item?.taskID);
                    if (id) taskIds.add(id);
                });
                (Array.isArray(changeSet.fieldChanges) ? changeSet.fieldChanges : []).forEach((item) => {
                    const taskId = normalizeId(item?.taskId || item?.taskID);
                    if (!taskId) return;
                    taskIds.add(taskId);
                    const previous = fieldPatchByTask.get(taskId) || {
                        taskId,
                        patch: {},
                        fields: new Set(),
                        completionChanged: undefined,
                        completionChangeUnknown: false,
                    };
                    const patch = item?.patch && typeof item.patch === 'object' ? item.patch : {};
                    const completionChanged = resolveCompletionChanged(mutation, patch);
                    if (completionChanged === true) previous.completionChanged = true;
                    else if (completionChanged === false && previous.completionChanged !== true) previous.completionChanged = false;
                    else if (completionChanged === undefined) previous.completionChangeUnknown = true;
                    const previousCustomFieldValues = (previous.patch.customFieldValues
                        && typeof previous.patch.customFieldValues === 'object'
                        && !Array.isArray(previous.patch.customFieldValues))
                        ? previous.patch.customFieldValues
                        : {};
                    previous.patch = { ...previous.patch, ...patch };
                    if (Object.prototype.hasOwnProperty.call(patch, 'customFieldValues')) {
                        previous.patch.customFieldValues = {
                            ...previousCustomFieldValues,
                            ...((patch.customFieldValues && typeof patch.customFieldValues === 'object')
                                ? patch.customFieldValues
                                : {}),
                        };
                    }
                    collectPatchFields(patch, item?.fields).forEach((field) => previous.fields.add(field));
                    fieldPatchByTask.set(taskId, previous);
                });
            });
            return {
                fieldChanges: Array.from(fieldPatchByTask.values()).map((item) => ({
                    taskId: item.taskId,
                    patch: item.patch,
                    fields: Array.from(item.fields),
                    ...((item.completionChanged === true || (item.completionChanged === false && item.completionChangeUnknown !== true))
                        ? { completionChanged: item.completionChanged }
                        : {}),
                })),
                taskIds: Array.from(taskIds),
                upsertedTaskIds: Array.from(upsertedTaskIds),
                deletedTaskIds: Array.from(deletedTaskIds),
                affectedGroupIds: Array.from(affectedGroupIds),
                affectedDocumentIds: Array.from(affectedDocumentIds),
                placementChanges,
                structural: structural || placementChanges.length > 0 || deletedTaskIds.size > 0,
                reason: reason || 'change-set',
            };
        };

        const taskProjectionIndexCache = new WeakMap();
        const buildTaskProjectionIndex = (sourceInput = []) => {
            const source = Array.isArray(sourceInput) ? sourceInput : [];
            const revision = Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0;
            const cached = taskProjectionIndexCache.get(source);
            if (cached && cached.revision === revision) return cached.value;
            const flatTasks = [];
            const flatTaskMap = Object.create(null);
            const tasksByDoc = new Map();
            const seen = new Set();
            const addTask = (task, fallbackDocId = '') => {
                if (!task || typeof task !== 'object') return;
                const taskId = normalizeId(task.id);
                if (!taskId || seen.has(taskId)) return;
                seen.add(taskId);
                const docId = normalizeId(task.root_id || task.docId || fallbackDocId);
                flatTasks.push(task);
                flatTaskMap[taskId] = task;
                if (docId) {
                    const list = tasksByDoc.get(docId) || [];
                    list.push(task);
                    tasksByDoc.set(docId, list);
                }
                const children = Array.isArray(task.children) ? task.children : [];
                children.forEach((child) => addTask(child, docId));
            };
            source.forEach((entry) => {
                const docId = normalizeId(entry?.id);
                if (Array.isArray(entry?.tasks)) entry.tasks.forEach((task) => addTask(task, docId));
                else addTask(entry, docId);
            });
            const value = { flatTasks, flatTaskMap, tasksByDoc };
            taskProjectionIndexCache.set(source, { revision, value });
            return value;
        };

        const engine = {
            normalizeField,
            collectPatchFields: (patch, fields) => Array.from(collectPatchFields(patch, fields)),
            compileRuleDependencies,
            analyzePatch,
            mergeChangeSets,
            buildTaskProjectionIndex,
            isTaskCompleted,
            isKanbanTaskVisibleByCompletion,
            setRuntimeHandler(handler) {
                runtimeHandler = typeof handler === 'function' ? handler : null;
                return !!runtimeHandler;
            },
            flush(entries = []) {
                const batch = mergeChangeSets(entries);
                if (typeof runtimeHandler !== 'function') return false;
                return runtimeHandler(batch, entries);
            },
        };

        globalThis.__tmTaskProjectionEngine = engine;
        globalThis.__tmTaskBoundary = {
            ...(globalThis.__tmTaskBoundary || {}),
            projection: engine,
            getProjectionEngine: () => engine,
        };
    })();
