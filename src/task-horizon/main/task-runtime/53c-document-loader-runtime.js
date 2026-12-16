    // 重新计算统计信息
    function recalcStats() {
        let total = 0, done = 0;
        if (__tmIsOtherBlockTabId(state.activeDocId)) {
            const otherBlocks = Array.isArray(state.otherBlocks) ? state.otherBlocks : [];
            total = otherBlocks.length;
            done = otherBlocks.filter((task) => {
                try {
                    return typeof __tmIsTaskDoneEffective === 'function'
                        ? __tmIsTaskDoneEffective(task)
                        : !!task?.done;
                } catch (e) {
                    return !!task?.done;
                }
            }).length;
            state.stats.totalTasks = total;
            state.stats.doneTasks = done;
            state.stats.todoTasks = Math.max(0, total - done);
            try { __tmScheduleHomepageRefresh('stats-recalc-other'); } catch (e) {}
            return;
        }
        const traverse = (tasks) => {
            tasks.forEach(task => {
                total++;
                const taskDone = typeof __tmIsTaskDoneEffective === 'function'
                    ? __tmIsTaskDoneEffective(task)
                    : task.done === true;
                if (taskDone) done++;
                if (task.children && task.children.length > 0) {
                    traverse(task.children);
                }
            });
        };
        state.taskTree.forEach(doc => {
            traverse(doc.tasks);
        });
        state.stats.totalTasks = total;
        state.stats.doneTasks = done;
        state.stats.todoTasks = Math.max(0, total - done);
        try { __tmScheduleHomepageRefresh('stats-recalc'); } catch (e) {}
    }

    function __tmNormalizeDocGroupLoaderEntry(entry) {
        const source = (entry && typeof entry === 'object') ? entry : {};
        const id = String((typeof entry === 'object' ? source.id : entry) || '').trim();
        if (!id) return null;
        const kind = String(source.kind || 'doc').trim() || 'doc';
        return {
            id,
            kind,
            recursive: !!source.recursive,
            calendarOptimization: __tmNormalizeCalendarSearchOptimization(source.calendarOptimization),
            excludedDocIds: __tmNormalizeDocGroupExcludedDocIds(source.excludedDocIds)
        };
    }

    function __tmNormalizeDocGroupLoaderIds(docIds = []) {
        if (typeof __tmNormalizeDocScopeDocIds === 'function') return __tmNormalizeDocScopeDocIds(docIds);
        const out = [];
        const seen = new Set();
        (Array.isArray(docIds) ? docIds : []).forEach((id0) => {
            const id = String(id0 || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            out.push(id);
        });
        return out;
    }

    function __tmBuildDocGroupLoaderSourceEntries(groupId, groups, currentGroup) {
        const gid = String(groupId || 'all').trim() || 'all';
        const out = [];
        if (gid === 'all') {
            (Array.isArray(SettingsStore?.data?.selectedDocIds) ? SettingsStore.data.selectedDocIds : [])
                .forEach((id) => out.push({ id, kind: 'doc', recursive: false }));
            (Array.isArray(groups) ? groups : []).forEach((group) => {
                out.push(...__tmGetGroupSourceEntries(group));
            });
        } else if (currentGroup) {
            out.push(...__tmGetGroupSourceEntries(currentGroup));
        }
        const normalized = out.map(__tmNormalizeDocGroupLoaderEntry).filter(Boolean);
        const sorted = __tmSortDocEntriesByPinned(normalized, gid);
        return sorted;
    }

    function __tmBuildDocGroupLoaderContext(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const groups = Array.isArray(SettingsStore?.data?.docGroups) ? SettingsStore.data.docGroups : [];
        const groupId = String(opts.groupId ?? SettingsStore?.data?.currentGroupId ?? 'all').trim() || 'all';
        const group = groupId === 'all'
            ? null
            : groups.find((item) => String(item?.id || '').trim() === groupId) || null;
        const includeQuickAddDoc = opts.includeQuickAddDoc !== false;
        const quickAddDocId = includeQuickAddDoc ? String(SettingsStore?.data?.newTaskDocId || '').trim() : '';
        const excludedDocIds = __tmNormalizeDocGroupExcludedDocIds(__tmGetExcludedDocIdsForGroup(groupId));
        const otherBlockRefs = groupId === 'all' ? [] : __tmNormalizeOtherBlockRefs(__tmGetOtherBlockRefsByGroup(groupId));
        const otherBlockRefsSig = otherBlockRefs.map((item) => item.id).join(',');
        const pinnedSig = __tmGetDocPinnedIdsForGroup(groupId).join(',');
        const entries = __tmBuildDocGroupLoaderSourceEntries(groupId, groups, group);
        const keep = __tmGetDocTabKeepIds(groupId, entries);
        const groupCalendarOptimization = group ? __tmGetGroupCalendarSearchOptimization(group) : __tmNormalizeCalendarSearchOptimization(null);
        const recursiveDocLimit = Number.isFinite(Number(SettingsStore?.data?.recursiveDocLimit))
            ? Math.max(1, Math.min(500000, Math.round(Number(SettingsStore.data.recursiveDocLimit))))
            : 2000;
        const entrySig = entries.map((entry) => {
            const cal = __tmNormalizeCalendarSearchOptimization(entry.calendarOptimization);
            return [
                String(entry.kind || 'doc').trim() || 'doc',
                String(entry.id || '').trim(),
                entry.recursive ? 1 : 0,
                cal.enabled ? 1 : 0,
                Number(cal.days) || 0,
                __tmNormalizeDocGroupExcludedDocIds(entry.excludedDocIds).join(',')
            ].join(':');
        }).join('|');
        const legacyCompat = SettingsStore?.data?.legacyWin7CompatMode === true ? 1 : 0;
        const scopeKey = [
            'doc-group-scope-v4',
            [...keep.persistent].sort().join(','),
            ...(opts.completeScope ? ['complete'] : []),
            groupId,
            `compat${legacyCompat}`,
            includeQuickAddDoc ? quickAddDocId : '',
            excludedDocIds.join(','),
            otherBlockRefsSig,
            pinnedSig,
            recursiveDocLimit,
            groupCalendarOptimization.enabled ? 1 : 0,
            Number(groupCalendarOptimization.days) || 0,
            entrySig
        ].join('|');
        return {
            opts,
            groupId,
            group,
            groups,
            includeQuickAddDoc,
            quickAddDocId,
            excludedDocIds,
            excludedDocIdSet: new Set(excludedDocIds),
            otherBlockRefs,
            entries,
            keep,
            scopeKey,
            memoryKey: scopeKey,
            forceRefreshScope: !!opts.forceRefreshScope,
            skipPersistedScope: !!opts.skipPersistedScope,
            skipResolvedDocIdsCache: !!opts.skipResolvedDocIdsCache,
            verifyCachedScope: opts.verifyCachedScope !== false,
        };
    }

    function __tmRememberDocGroupResolvedScope(ctx, ids, cacheSource = 'fresh') {
        const out = __tmNormalizeDocGroupLoaderIds(ids);
        const entry = {
            key: ctx.memoryKey,
            ids: out.slice(),
            t: Date.now(),
            source: String(cacheSource || 'fresh').trim() || 'fresh',
            groupId: ctx.groupId,
        };
        __tmResolvedDocIdsCache = entry;
        try { __tmRememberSmallCache(__tmResolvedDocIdsCacheMap, ctx.memoryKey, entry, 24); } catch (e) {}
        try { __tmRememberDocScope(ctx.scopeKey, out, { groupId: ctx.groupId }); } catch (e) {}
        try {
            state.__tmLastDocGroupScopeLoad = {
                groupId: ctx.groupId,
                docCount: out.length,
                source: entry.source,
                updatedAt: entry.t,
            };
        } catch (e) {}
        return out;
    }

    function __tmGetDocGroupResolvedMemoryCache(ctx) {
        const ttlMs = Number(__TM_RESOLVED_DOC_IDS_CACHE_TTL_MS) || (10 * 60 * 1000);
        const now = Date.now();
        const mapEntry = __tmResolvedDocIdsCacheMap instanceof Map ? __tmResolvedDocIdsCacheMap.get(ctx.memoryKey) : null;
        if (mapEntry && Array.isArray(mapEntry.ids) && (now - Number(mapEntry.t || 0)) < ttlMs) {
            return mapEntry.ids.slice();
        }
        const lastEntry = __tmResolvedDocIdsCache;
        if (lastEntry && lastEntry.key === ctx.memoryKey && Array.isArray(lastEntry.ids) && (now - Number(lastEntry.t || 0)) < ttlMs) {
            return lastEntry.ids.slice();
        }
        return null;
    }

    function __tmFilterDocGroupExcludedIds(ids, ctx) {
        const list = Array.isArray(ids) ? ids : [];
        if (!ctx.excludedDocIdSet || ctx.excludedDocIdSet.size === 0) return __tmNormalizeDocGroupLoaderIds(list);
        return __tmNormalizeDocGroupLoaderIds(list.filter((id0) => !ctx.excludedDocIdSet.has(String(id0 || '').trim())));
    }

    async function __tmResolveOtherBlockSourceDocIdsForDocGroup(ctx) {
        const refs = Array.isArray(ctx.otherBlockRefs) ? ctx.otherBlockRefs : [];
        if (!refs.length) return [];
        let rows = [];
        try { rows = await API.getOtherBlocksByIds(refs.map((item) => item.id)); } catch (e) {
            if (ctx.opts?.completeScope) throw e;
            rows = [];
        }
        const rowsById = new Map();
        (Array.isArray(rows) ? rows : []).forEach((row) => {
            const id = String(row?.id || '').trim();
            if (id && !rowsById.has(id)) rowsById.set(id, row);
        });
        const orderedRows = [];
        refs.forEach((ref) => {
            const row = rowsById.get(String(ref?.id || '').trim());
            if (row) orderedRows.push(row);
        });
        (Array.isArray(rows) ? rows : []).forEach((row) => {
            if (!orderedRows.includes(row)) orderedRows.push(row);
        });
        try {
            if (ctx.groupId !== 'all' && typeof __tmRememberOtherBlockSourceDocs === 'function') {
                __tmRememberOtherBlockSourceDocs(ctx.groupId, orderedRows);
                if (!state.otherBlockSourceDocRefsSigByGroup || typeof state.otherBlockSourceDocRefsSigByGroup !== 'object') {
                    state.otherBlockSourceDocRefsSigByGroup = {};
                }
                state.otherBlockSourceDocRefsSigByGroup[ctx.groupId] = refs.map((item) => item.id).join(',');
            }
        } catch (e) {}
        const docIds = [];
        orderedRows.forEach((row) => {
            if (typeof __tmCanResolveOtherBlockSourceDoc === 'function'
                ? !__tmCanResolveOtherBlockSourceDoc(row?.type, row?.subtype)
                : !__tmIsSupportedOtherBlockType(row?.type, row?.subtype)) return;
            const type = String(row?.type || '').trim().toLowerCase();
            const docId = type === 'd'
                ? String(row?.id || row?.root_id || '').trim()
                : String(row?.root_id || '').trim();
            if (docId) docIds.push(docId);
        });
        return __tmNormalizeDocGroupLoaderIds(docIds);
    }

    async function __tmResolveDocGroupFreshIds(ctx) {
        const collectedIds = [];
        const collectedSeen = new Set();
        const pushCollectedId = (id0) => {
            const id = String(id0 || '').trim();
            if (!id || collectedSeen.has(id)) return;
            collectedSeen.add(id);
            collectedIds.push(id);
        };
        if (ctx.quickAddDocId
            && ctx.quickAddDocId !== '__dailyNote__'
            && !ctx.excludedDocIdSet.has(ctx.quickAddDocId)) {
            pushCollectedId(ctx.quickAddDocId);
        }
        const expandedByEntry = await Promise.all((Array.isArray(ctx.entries) ? ctx.entries : []).map(async (entry) => {
            const entryIds = [];
            await __tmExpandSourceEntryDocIds(entry, (id) => {
                const docId = String(id || '').trim();
                if (docId) entryIds.push(docId);
            }, ctx.opts);
            return entryIds;
        }));
        expandedByEntry.forEach((entryIds) => {
            (Array.isArray(entryIds) ? entryIds : []).forEach(pushCollectedId);
        });
        let out = collectedIds.slice();
        if (ctx.groupId !== 'all' && ctx.group && !ctx.opts?.completeScope) {
            try {
                const optimized = await __tmApplyCalendarSearchOptimizationToDocIds(out, ctx.group);
                out = Array.isArray(optimized) ? optimized.slice() : out;
            } catch (e) {}
        }
        const outSeen = new Set(out.map((id) => String(id || '').trim()).filter(Boolean));
        // The day window and recursive limit may omit explicit tabs. Verify only the
        // missing automatic documents against their current physical path, never by title.
        if (ctx.keep && !ctx.opts?.completeScope) {
            const missing = [...ctx.keep.automatic].filter(id => !outSeen.has(id));
            const meta = missing.length ? await API.getDocMetaByIds(missing) : null;
            // Turning off an empty tab must not remove the manual source from the task query.
            for (const id of [...ctx.keep.direct, ...missing]) {
                if (outSeen.has(id)) continue;
                if (!ctx.keep.direct.has(id) && !__tmDocMatchesSourceEntries(meta?.get(id), ctx.entries)) continue;
                outSeen.add(id);
                out.push(id);
            }
        }
        const otherBlockDocIds = await __tmResolveOtherBlockSourceDocIdsForDocGroup(ctx);
        otherBlockDocIds.forEach((docId) => {
            if (!docId || outSeen.has(docId)) return;
            outSeen.add(docId);
            out.push(docId);
        });
        const filtered = __tmFilterDocGroupExcludedIds(out, ctx);
        return filtered;
    }

    function __tmScheduleDocGroupScopeVerification(ctx, options, cachedIds, reason = 'doc-scope-cache-corrected') {
        if (!ctx.verifyCachedScope) return false;
        try {
            const opts = (options && typeof options === 'object') ? options : {};
            const cached = Array.isArray(cachedIds) ? cachedIds.slice() : [];
            __tmScheduleIdleTask(() => {
                resolveDocIdsFromGroups({
                    ...opts,
                    groupId: ctx.groupId,
                    forceRefreshScope: false,
                    skipPersistedScope: true,
                    skipResolvedDocIdsCache: true,
                    verifyCachedScope: false,
                    preferFastScope: false,
                }).then((freshIds) => {
                    const fresh = Array.isArray(freshIds) ? freshIds : [];
                    if (__tmHashIds(fresh) === __tmHashIds(cached)) return;
                    if (String(SettingsStore?.data?.currentGroupId || 'all').trim() !== ctx.groupId) return;
                    try {
                        loadSelectedDocuments({
                            preferFastFirstPaint: true,
                            skipSnapshotFirstPaint: true,
                            taskIndexFirstPaintCachedOnly: false,
                            refreshAfterTaskIndexFirstPaint: true,
                            forceFastFirstPaintBudget: true,
                            showInlineLoading: false,
                            source: reason,
                        }).catch(() => null);
                    } catch (e) {}
                }).catch(() => null);
            }, 900);
            return true;
        } catch (e) {
            if (retryEmptyDocScope || waitForDocScopeResolve) return false;
        }
    }

    // 解析文档分组中的所有文档ID
    async function resolveDocIdsFromGroups(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const ctx = __tmBuildDocGroupLoaderContext(opts);
        if (ctx.forceRefreshScope) {
            try { __tmDocExpandCache.clear(); } catch (e) {}
            try { __tmResolvedDocIdsCacheMap.clear(); } catch (e) {}
            try { __tmResolvedDocIdsCache = null; } catch (e) {}
            try { __tmResolvedDocIdsPromise = null; } catch (e) {}
        }
        if (!ctx.skipResolvedDocIdsCache) {
            const cachedMemory = __tmGetDocGroupResolvedMemoryCache(ctx);
            if (cachedMemory) {
                return cachedMemory.slice();
            }
            if (__tmResolvedDocIdsPromise && __tmResolvedDocIdsPromise.key === ctx.memoryKey && __tmResolvedDocIdsPromise.promise) {
                const pendingIds = await __tmResolvedDocIdsPromise.promise;
                return Array.isArray(pendingIds) ? pendingIds.slice() : [];
            }
        }
        if (!ctx.forceRefreshScope && !ctx.skipPersistedScope) {
            try {
                if (typeof __tmLoadDocScopeCacheStore === 'function') await __tmLoadDocScopeCacheStore();
            } catch (e) {}
            const scopeCache = __tmGetCachedDocScope(ctx.scopeKey);
            if (scopeCache && Array.isArray(scopeCache.docIds) && scopeCache.docIds.length > 0) {
                const ids = __tmRememberDocGroupResolvedScope(ctx, scopeCache.docIds, 'persisted');
                __tmScheduleDocGroupScopeVerification(ctx, opts, ids, 'doc-scope-cache-corrected');
                return ids.slice();
            }
        }
        const resolvePromise = Promise.resolve().then(async () => {
            const fresh = await __tmResolveDocGroupFreshIds(ctx);
            return __tmRememberDocGroupResolvedScope(ctx, fresh, 'fresh');
        });
        __tmResolvedDocIdsPromise = { key: ctx.memoryKey, promise: resolvePromise };
        try {
            const ids = await resolvePromise;
            return Array.isArray(ids) ? ids.slice() : [];
        } finally {
            if (__tmResolvedDocIdsPromise && __tmResolvedDocIdsPromise.key === ctx.memoryKey) {
                __tmResolvedDocIdsPromise = null;
            }
        }
    }

    // Resolve publication scope independently of the current view and its date window.
    window.tmResolveCalendarSubscriptionScope = async function(groupIds, blockIds = []) {
        const selected = new Set(Array.isArray(groupIds) ? groupIds : []);
        const groups = (Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [])
            .filter(group => selected.has(String(group?.id || '').trim()));
        if (!groups.length) return { groupIds: [], docIds: [], blockDocIds: {} };
        const docIds = new Set();
        for (const group of groups) {
            const ids = await resolveDocIdsFromGroups({
                groupId: group.id,
                includeQuickAddDoc: false,
                completeScope: true,
                skipPersistedScope: true,
                skipResolvedDocIdsCache: true,
                verifyCachedScope: false,
            });
            ids.forEach(id => docIds.add(id));
        }
        const blockDocIds = {};
        const canonicalId = id => String(id || '').replace(/^repeatinst:([0-9]{14}-[A-Za-z0-9]+):.*$/, '$1');
        const ids = Array.from(new Set(blockIds.map(canonicalId).filter(Boolean)));
        for (let offset = 0; offset < ids.length; offset += 200) {
            const chunk = ids.slice(offset, offset + 200);
            const quoted = chunk.map(id => `'${id.replace(/'/g, "''")}'`).join(',');
            const result = await API.call('/api/query/sql', {
                stmt: `SELECT id, root_id FROM blocks WHERE id IN (${quoted}) LIMIT ${chunk.length}`,
            });
            if (result?.code !== 0 || !Array.isArray(result.data)) throw new Error(__tmT("task.failedToReadTheScheduleLinkedDocument"));
            result.data.forEach(row => { blockDocIds[row.id] = String(row.root_id || row.id || '').trim(); });
        }
        blockIds.forEach(id => { blockDocIds[id] = blockDocIds[canonicalId(id)] || ''; });
        return { groupIds: groups.map(group => group.id), docIds: Array.from(docIds), blockDocIds };
    };

    function __tmScheduleResolvedDocIdsPrewarm(options = {}) {
        try {
            const opts = (options && typeof options === 'object') ? options : {};
            const delayMs = Math.max(120, Number(opts.delayMs || 360) || 360);
            if (__tmResolvedDocIdsPrewarmState.timer || __tmResolvedDocIdsPrewarmState.running) return false;
            __tmResolvedDocIdsPrewarmState.timer = setTimeout(() => {
                __tmResolvedDocIdsPrewarmState.timer = null;
                if (__tmResolvedDocIdsPrewarmState.running) return;
                __tmResolvedDocIdsPrewarmState.running = true;
                Promise.resolve()
                    .then(async () => {
                        const groups = Array.isArray(SettingsStore?.data?.docGroups) ? SettingsStore.data.docGroups : [];
                        const currentGroupId = String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
                        const groupIds = ['all']
                            .concat(groups.map((group) => String(group?.id || '').trim()).filter(Boolean))
                            .filter((gid, idx, arr) => arr.indexOf(gid) === idx)
                            .sort((a, b) => {
                                if (a === currentGroupId) return -1;
                                if (b === currentGroupId) return 1;
                                if (a === 'all') return -1;
                                if (b === 'all') return 1;
                                return 0;
                            });
                        for (const gid of groupIds.slice(0, 12)) {
                            try {
                                await resolveDocIdsFromGroups({
                                    groupId: gid,
                                    includeQuickAddDoc: true,
                                });
                            } catch (e) {}
                        }
                    })
                    .catch(() => null)
                    .finally(() => {
                        __tmResolvedDocIdsPrewarmState.running = false;
                    });
            }, delayMs);
            return true;
        } catch (e) {
            if (retryEmptyDocScope || waitForDocScopeResolve) return false;
        }
    }

    function isVerifyRawTaskSignatureSourceTask(task) {
        if (!task || typeof task !== 'object') return false;
        try { if (__tmIsCollectedOtherBlockTask(task)) return false; } catch (e) {}
        try { if (__tmIsRecurringInstanceTask(task)) return false; } catch (e) {}
        return true;
    }

    function buildVerifyTaskFieldSignature(task, options = {}) {
        const schema = globalThis.__tmTaskFieldSchema;
        const structuredFields = options.structuredFields || schema.getGroup('structured');
        const values = (options.fields || schema.getFields()).map((field, index) => {
            const keys = options.raw === true ? [...schema.getAliases(field), field]
                : options.readKeys?.[index] || schema.getReadKeys(field);
            if (options.raw === true) {
                const rawKey = __tmGetTaskMetaAttrFieldDef(field)?.sqlAlias
                    || (field === 'customFieldValues' ? '__customFieldRawValues' : '');
                if (rawKey) keys.unshift(rawKey);
            }
            const key = keys.find((candidate) => task?.[candidate] !== undefined
                && (options.raw === true || task[candidate] !== null));
            let value = key ? task[key] : '';
            if (structuredFields.includes(field) && typeof value === 'string' && /^[\[{]/.test(value.trim())) {
                try { value = JSON.parse(value); } catch (e) {}
            }
            // Packed snapshots omit empty custom fields. Only visible comparisons
            // equate that omission with an empty map; raw SQL receipts stay exact.
            if (options.raw !== true && field === 'customFieldValues' && value === '') return {};
            if (value && typeof value === 'object') return __tmStableSettingsJsonValue(value);
            if (typeof value === 'boolean') return value ? '1' : '';
            return String(value ?? '');
        });
        return JSON.stringify(values);
    }

    function buildVerifyRawTaskSignatureFromTasks(tasks) {
        try {
            const list = Array.isArray(tasks) ? tasks : [];
            const rows = [];
            list.forEach((task) => {
                if (!isVerifyRawTaskSignatureSourceTask(task)) return;
                const id = String(task.id || task.blockId || '').trim();
                if (!id) return;
                rows.push([
                    id,
                    String(task.blockId || '').trim(),
                    String(task.markdown || task.content || task.text || '').trim(),
                    String(task.updated || task.updatedAt || '').trim(),
                    String(task.root_id || task.docId || '').trim(),
                    buildVerifyTaskFieldSignature(task, { raw: true }),
                ].join('\u0001'));
            });
            rows.sort();
            return JSON.stringify(rows);
        } catch (e) {
            return '';
        }
    }

    function buildVerifyRawTaskRowsFromSignature(signature) {
        try {
            const rows = JSON.parse(String(signature || '[]'));
            return Array.isArray(rows) ? rows : [];
        } catch (e) {
            return [];
        }
    }

    function summarizeVerifyRawTaskSignatureDiff(beforeSignature, afterSignature) {
        try {
            const beforeRows = buildVerifyRawTaskRowsFromSignature(beforeSignature);
            const afterRows = buildVerifyRawTaskRowsFromSignature(afterSignature);
            const maxLen = Math.max(beforeRows.length, afterRows.length);
            let firstDiffIndex = -1;
            for (let i = 0; i < maxLen; i += 1) {
                if (String(beforeRows[i] || '') !== String(afterRows[i] || '')) {
                    firstDiffIndex = i;
                    break;
                }
            }
            const getId = (row) => String(row || '').split('\u0001')[0] || '';
            return {
                beforeCount: beforeRows.length,
                afterCount: afterRows.length,
                firstDiffIndex,
                beforeId: firstDiffIndex >= 0 ? getId(beforeRows[firstDiffIndex]) : '',
                afterId: firstDiffIndex >= 0 ? getId(afterRows[firstDiffIndex]) : '',
            };
        } catch (e) {
            return {};
        }
    }

    function buildVerifyRawTaskSignature(taskMap) {
        try {
            const map = (taskMap && typeof taskMap === 'object') ? taskMap : {};
            return buildVerifyRawTaskSignatureFromTasks(Object.keys(map).map((id) => map[id]));
        } catch (e) {
            return '';
        }
    }

    function buildVerifyTaskSignature(taskMap) {
        try {
            const map = (taskMap && typeof taskMap === 'object') ? taskMap : {};
            const rows = [];
            Object.keys(map).sort().forEach((id0) => {
                const id = String(id0 || '').trim();
                const task = id ? map[id] : null;
                if (!task || typeof task !== 'object') return;
                const childIds = (Array.isArray(task.children) ? task.children : [])
                    .map((item) => String(item?.id || item?.blockId || '').trim())
                    .filter(Boolean)
                    .join(',');
                rows.push([
                    id,
                    String(task.blockId || '').trim(),
                    String(task.content || task.markdown || task.text || '').trim(),
                    (typeof __tmIsTaskDoneEffective === 'function' ? __tmIsTaskDoneEffective(task) : task.done === true) ? 1 : 0,
                    task.pinned ? 1 : 0,
                    String(task.startDate || task.start_date || '').trim(),
                    String(task.completionTime || task.completion_time || task.taskCompleteAt || '').trim(),
                    String(task.customTime || task.custom_time || '').trim(),
                    String(task.taskCompleteAt || task.task_complete_at || '').trim(),
                    String(task.created || '').trim(),
                    String(task.updated || task.updatedAt || '').trim(),
                    String(task.root_id || task.docId || '').trim(),
                    String(task.docName || '').trim(),
                    String(task.parentTaskId || '').trim(),
                    String(task.h2 || '').trim(),
                    String(task.h2Id || '').trim(),
                    String(task.remark || '').trim(),
                    String(task.duration || '').trim(),
                    String(task.priority || '').trim(),
                    String(task.customStatus || task.status || '').trim(),
                    String(task.customFields ? JSON.stringify(task.customFields) : '').trim(),
                    buildVerifyTaskFieldSignature(task),
                    Number.isFinite(Number(task.level)) ? Number(task.level) : '',
                    Number.isFinite(Number(task.docSeq)) ? Number(task.docSeq) : '',
                    childIds,
                ].join('\u0001'));
            });
            return JSON.stringify(rows);
        } catch (e) {
            return '';
        }
    }

    function buildVerifyDocSignature() {
        try {
            const docRows = (Array.isArray(state.taskTree) ? state.taskTree : []).map((doc) => {
                const docId = String(doc?.id || '').trim();
                const taskIds = [];
                const collect = (items) => {
                    (Array.isArray(items) ? items : []).forEach((task) => {
                        const id = String(task?.id || task?.blockId || '').trim();
                        if (id) taskIds.push(id);
                        if (Array.isArray(task?.children) && task.children.length > 0) collect(task.children);
                    });
                };
                collect(doc?.tasks);
                return [
                    docId,
                    String(doc?.name || '').trim(),
                    String(doc?.alias || '').trim(),
                    String(doc?.icon || '').trim(),
                    String(doc?.created || '').trim(),
                    String(doc?.updated || doc?.docUpdated || '').trim(),
                    taskIds.join(','),
                ].join('\u0001');
            }).sort();
            const loadedDocRows = (Array.isArray(state.allDocuments) ? state.allDocuments : []).map((doc) => [
                String(doc?.id || '').trim(),
                String(doc?.name || '').trim(),
                String(doc?.alias || '').trim(),
                String(doc?.icon || '').trim(),
                String(doc?.created || '').trim(),
                String(doc?.updated || doc?.docUpdated || '').trim(),
            ].join('\u0001')).sort();
            return JSON.stringify({
                selected: (Array.isArray(state.selectedDocIds) ? state.selectedDocIds : []).map((id) => String(id || '').trim()).filter(Boolean).sort(),
                loaded: (Array.isArray(state.__tmLoadedDocIdsForTasks) ? state.__tmLoadedDocIdsForTasks : []).map((id) => String(id || '').trim()).filter(Boolean).sort(),
                taskTree: docRows,
                docs: loadedDocRows,
                otherBlocks: (Array.isArray(state.otherBlocks) ? state.otherBlocks : [])
                    .map((block) => String(block?.id || block?.blockId || '').trim())
                    .filter(Boolean)
                    .sort(),
            });
        } catch (e) {
            return '';
        }
    }

    // 加载所有选中文档的任务（带递归支持）
    async function loadSelectedDocuments(options = {}) {
        let cancelReason;
        __tmApplyCompletedVisibilityToRuntime();
        const runtimeState = globalThis.__tmRuntimeState;
        const token = runtimeState?.getOpenToken?.() ?? (Number(state.openToken) || 0);
        const getActiveModal = () => runtimeState?.getModal?.() || state.modal;
        const getCurrentViewMode = (fallback = '') => runtimeState?.getViewMode?.(fallback) || String(state.viewMode || '').trim() || String(fallback || '').trim();
        const skipRender = !!(options && options.skipRender);
        // A background read may follow a foreground load but must never supersede it.
        if (!skipRender) state.__tmDocumentLoadGeneration = (Number(state.__tmDocumentLoadGeneration) || 0) + 1;
        const generation = state.__tmDocumentLoadGeneration;
        const startedOnBoard = getCurrentViewMode('') === 'comboBoard';
        const customBoardLoad = !skipRender && startedOnBoard;
        const boardId = () => String(SettingsStore.data.activeCustomBoardSetId || '').trim();
        const group = () => String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        let loadGroup = SettingsStore.loaded ? group() : null;
        let loadBoard = SettingsStore.loaded ? boardId() : null;
        const isTokenCurrent = () => (runtimeState?.isCurrentOpenToken?.(token) ?? (token === (Number(state.openToken) || 0)))
            && state.__tmDocumentLoadGeneration === generation
            && (loadGroup === null || group() === loadGroup)
            && (getCurrentViewMode('') === 'comboBoard') === startedOnBoard
            && (!startedOnBoard || loadBoard === null || boardId() === loadBoard);
        if (customBoardLoad && (state.__tmCustomBoardLoading || !state.customBoardProjection?.length)) {
            state.__tmCustomBoardLoading = true;
            state.__tmCustomBoardLoadingToken = token;
        }
        const skipStorageWrites = !!(options && options.skipStorageWrites === true)
            || globalThis.__tmSuppressStorageWrites === true;
        const deferProjection = !!(options && options.deferProjection === true);
        const showInlineLoading = !skipRender && !(options && options.showInlineLoading === false);
        const preferFastFirstPaint = !!(options && options.preferFastFirstPaint);
        const skipSnapshotFirstPaint = !!(options && options.skipSnapshotFirstPaint === true);
        const snapshotFirstPaintCachedOnly = !!(options && options.snapshotFirstPaintCachedOnly === true);
        const taskIndexFirstPaintCachedOnly = !!(options && options.taskIndexFirstPaintCachedOnly === true);
        const skipTaskIndexFirstPaint = !!(options && options.skipTaskIndexFirstPaint === true);
        const skipSessionRestoreFirstPaint = !!(options && options.skipSessionRestoreFirstPaint === true);
        const skipDocSessionRestoreFirstPaint = !!(options && options.skipDocSessionRestoreFirstPaint === true);
        const forceFastFirstPaintBudget = !!(options && options.forceFastFirstPaintBudget === true);
        const forceFreshTasks = !!(options && options.forceFreshTasks === true);
        state.__tmGlobalWhiteboardAuthoritativeScope = {
            complete: false,
            groupId: String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all',
            docIds: [],
            at: Date.now(),
        };
        const forceSyncFlowRank = !!(options && options.forceSyncFlowRank === true);
        const preserveExistingSiblingOrder = !!(options && options.preserveExistingSiblingOrder === true);
        const insertedBlockIds = Array.from(new Set((Array.isArray(options?.insertedBlockIds) ? options.insertedBlockIds : [])
            .map((id) => String(id || '').trim())
            .filter(Boolean)));
        const deletedBlockIds = new Set((Array.isArray(options?.deletedBlockIds) ? options.deletedBlockIds : [])
            .map((id) => String(id || '').trim())
            .filter(Boolean));
        const forceFullLoadBudget = !!(options && options.forceFullLoadBudget);
        const forceShellRender = !!(options && options.forceShellRender === true);
        const refreshAfterTaskIndexFirstPaint = !!(options && options.refreshAfterTaskIndexFirstPaint === true);
        const waitForDocScopeResolve = !!(options && options.waitForDocScopeResolve === true);
        const retryEmptyDocScope = !!(options && options.retryEmptyDocScope === true);
        const skipFullLoadAfterFastFirstPaint = !!(options && options.skipFullLoadAfterFastFirstPaint === true);
        const skipTaskIndexWarmup = !!(options && options.skipTaskIndexWarmup === true);
        const skipSiblingRankFirstPaint = !!(options && options.skipSiblingRankFirstPaint === true);
        const parentLookupDepthOption = Object.prototype.hasOwnProperty.call(options || {}, 'parentLookupDepth')
            ? Number(options.parentLookupDepth)
            : Number.NaN;
        const perfTuning = __tmGetPerfTuningOptions();
        const sourceLabel = String(options?.source || 'direct').trim() || 'direct';
        const isManagerOpenSource = sourceLabel === 'openManager'
            || sourceLabel === 'mobile-startup-auto-open'
            || sourceLabel === 'openManager-watchdog-retry';
        const mobileManagerLoad = isManagerOpenSource
            && (globalThis.__tmRuntimeHost?.getInfo?.()?.runtimeMobileClient ?? __tmIsRuntimeMobileClient());
        const isSwitchDocGroupLoad = sourceLabel === 'switch-doc-group'
            || sourceLabel === 'legacy-switch-doc-group'
            || sourceLabel.startsWith('switch-doc-group:')
            || sourceLabel.startsWith('legacy-switch-doc-group:');
        let progressiveRenderPrepared = false;
        const prepareProgressiveRenderForCurrentView = () => {
            if (progressiveRenderPrepared) return state.__tmProgressiveViewRender || null;
            progressiveRenderPrepared = true;
            const mode = getCurrentViewMode('');
            if (typeof __tmStartProgressiveViewRender !== 'function') return null;
            const currentJob = state.__tmProgressiveViewRender;
            if (currentJob?.mode === mode
                && currentJob.tasksRef === state.filteredTasks
                && currentJob.status === 'active') return currentJob;
            return __tmStartProgressiveViewRender(mode);
        };
        const ownsBoardShell = () => customBoardLoad && state.__tmCustomBoardLoading === true
            && Number(state.__tmCustomBoardLoadingToken) === token && isTokenCurrent();
        const finishBoardProjection = () => {
            if (!ownsBoardShell()) return false;
            __tmBuildCustomBoardProjection({ allowWhileLoading: true });
            state.__tmCustomBoardLoading = false;
            state.__tmCustomBoardLoadingToken = 0;
            try { __tmRememberCurrentCustomBoardProjectionCache(); } catch (e) {}
            return true;
        };
        const renderLoadedState = () => {
            if (!isTokenCurrent()) return;
            if (finishBoardProjection()) {
                const modal = getActiveModal();
                let patched = false;
                try {
                    if (!forceShellRender && !isSwitchDocGroupLoad && !state.homepageOpen && !state.attachmentLibraryOpen
                        && (sourceLabel === 'custom-board-change' || sourceLabel === 'custom-board-view-switch')
                        && modal?.isConnected && modal.getAttribute('data-tm-render-mode') === 'comboBoard'
                        && modal.querySelector('.tm-body--custom-board-loading')
                        && !modal.querySelector('.tm-task-detail-inline-popover,.tm-checklist-sheet--open,.tm-rule-stats')
                        && !globalThis.__tmIsViewDomCommitBlocked?.('comboBoard')) {
                        patched = !!__tmRerenderCurrentViewInPlace(modal);
                    }
                } catch (e) {}
                if (patched) return;
            }
            prepareProgressiveRenderForCurrentView();
            if (isSwitchDocGroupLoad) {
                __tmRenderPreservingCalendarSideDock();
                return;
            }
            render();
        };
        const isSnapshotCacheVerifyLoad = skipRender
            && forceFreshTasks
            && sourceLabel.indexOf('snapshot-cache:verify') !== -1;
        const snapshotCacheVerifyGroupId = isSnapshotCacheVerifyLoad
            ? (String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all')
            : '';
        const getCacheVerifyRawSignatureForGroup = (groupId) => {
            try {
                const gid = String(groupId || 'all').trim() || 'all';
                const map = state.__tmLastCacheVerifyRawTaskSignatureByGroup;
                if (map && typeof map === 'object' && !Array.isArray(map)) return String(map[gid] || '').trim();
            } catch (e) {}
            return '';
        };
        const setCacheVerifyRawSignatureForGroup = (groupId, signature, candidate = false) => {
            try {
                const gid = String(groupId || 'all').trim() || 'all';
                const value = String(signature || '').trim();
                if (!value) return;
                const key = candidate
                    ? '__tmLastCacheVerifyRawTaskSignatureCandidateByGroup'
                    : '__tmLastCacheVerifyRawTaskSignatureByGroup';
                if (!state[key] || typeof state[key] !== 'object' || Array.isArray(state[key])) state[key] = {};
                state[key][gid] = value;
            } catch (e) {}
        };
        const snapshotCacheVerifyBefore = isSnapshotCacheVerifyLoad
            ? {
                groupId: snapshotCacheVerifyGroupId,
                activeDocId: String(state.activeDocId || 'all').trim() || 'all',
                viewMode: getCurrentViewMode(''),
                currentRule: String(state.currentRule || '').trim(),
                searchKeyword: String(state.searchKeyword || '').trim(),
                searchFields: __tmGetTaskSearchFields().join(','),
                projectVisibilityRevision: globalThis.__tmProjectVisibility?.getRevision() || 0,
                showCompletedTasks: state.showCompletedTasks === true ? 1 : 0,
                completedTasksTodayOnly: SettingsStore?.data?.completedTasksTodayOnly === true ? 1 : 0,
                completedTasksInlineInGroups: SettingsStore?.data?.completedTasksInlineInGroups === true ? 1 : 0,
                docTabsArchiveMode: state.docTabsArchiveMode === true ? 1 : 0,
                groupByDocName: state.groupByDocName === true ? 1 : 0,
                groupByTaskName: state.groupByTaskName === true ? 1 : 0,
                groupByTime: state.groupByTime === true ? 1 : 0,
                quadrantEnabled: state.quadrantEnabled === true ? 1 : 0,
                listRenderSignature: String(state.listRenderSignature || ''),
                filteredTaskIds: (Array.isArray(state.filteredTasks) ? state.filteredTasks : [])
                    .map((task) => String(task?.id || task?.blockId || '').trim())
                    .filter(Boolean),
                filteredDocIdsForTabs: (Array.isArray(state.filteredDocIdsForTabs) ? state.filteredDocIdsForTabs : [])
                    .map((id) => String(id || '').trim())
                    .filter(Boolean),
                rawTaskSignature: getCacheVerifyRawSignatureForGroup(snapshotCacheVerifyGroupId) || buildVerifyRawTaskSignature(state.flatTasks),
                taskSignature: buildVerifyTaskSignature(state.flatTasks),
                docSignature: buildVerifyDocSignature(),
            }
            : null;
        if (isSnapshotCacheVerifyLoad) {
            try { state.__tmLastCacheVerifyContextChanged = null; } catch (e) {}
        }
        const snapshotCacheVerifyContextSkipReasons = {
            'group-changed': true,
            'active-doc-changed': true,
            'view-mode-changed': true,
            'rule-changed': true,
            'search-changed': true,
            'project-visibility-changed': true,
            'completed-toggle-changed': true,
            'completed-today-only-changed': true,
            'completed-inline-groups-changed': true,
            'archive-mode-changed': true,
            'group-doc-changed': true,
            'group-task-changed': true,
            'group-time-changed': true,
            'quadrant-changed': true,
        };
        const getSnapshotCacheVerifyContextChangeReason = () => {
            if (!snapshotCacheVerifyBefore) return '';
            try {
                const currentGroupIdForVerify = String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
                if (currentGroupIdForVerify !== snapshotCacheVerifyBefore.groupId) return 'group-changed';
                if ((String(state.activeDocId || 'all').trim() || 'all') !== snapshotCacheVerifyBefore.activeDocId) return 'active-doc-changed';
                if (getCurrentViewMode('') !== snapshotCacheVerifyBefore.viewMode) return 'view-mode-changed';
                if (String(state.currentRule || '').trim() !== snapshotCacheVerifyBefore.currentRule) return 'rule-changed';
                if (String(state.searchKeyword || '').trim() !== snapshotCacheVerifyBefore.searchKeyword) return 'search-changed';
                if (__tmGetTaskSearchFields().join(',') !== snapshotCacheVerifyBefore.searchFields) return 'search-fields-changed';
                if ((globalThis.__tmProjectVisibility?.getRevision() || 0) !== snapshotCacheVerifyBefore.projectVisibilityRevision) return 'project-visibility-changed';
                if ((state.showCompletedTasks === true ? 1 : 0) !== snapshotCacheVerifyBefore.showCompletedTasks) return 'completed-toggle-changed';
                if ((SettingsStore?.data?.completedTasksTodayOnly === true ? 1 : 0) !== snapshotCacheVerifyBefore.completedTasksTodayOnly) return 'completed-today-only-changed';
                if ((SettingsStore?.data?.completedTasksInlineInGroups === true ? 1 : 0) !== snapshotCacheVerifyBefore.completedTasksInlineInGroups) return 'completed-inline-groups-changed';
                if ((state.docTabsArchiveMode === true ? 1 : 0) !== snapshotCacheVerifyBefore.docTabsArchiveMode) return 'archive-mode-changed';
                if ((state.groupByDocName === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByDocName) return 'group-doc-changed';
                if ((state.groupByTaskName === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByTaskName) return 'group-task-changed';
                if ((state.groupByTime === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByTime) return 'group-time-changed';
                if ((state.quadrantEnabled === true ? 1 : 0) !== snapshotCacheVerifyBefore.quadrantEnabled) return 'quadrant-changed';
            } catch (e) {}
            return '';
        };
        const abortSnapshotCacheVerifyIfContextChanged = (stage, payload = {}) => {
            if (!isSnapshotCacheVerifyLoad) return false;
            const reason = getSnapshotCacheVerifyContextChangeReason();
            if (!snapshotCacheVerifyContextSkipReasons[reason]) return false;
            state.__tmLastCacheVerifyContextChanged = {
                at: Date.now(),
                source: sourceLabel,
                reason,
                stage: String(stage || '').trim() || 'unknown',
                groupId: snapshotCacheVerifyBefore.groupId,
                currentGroupId: String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all',
            };

            return true;
        };
        const stabilizeSwitchGroupView = isSwitchDocGroupLoad
            && !skipRender
            && options?.allowPostSwitchRenderRefresh !== true;
        const stableSwitchNeedsCompleteLoad = stabilizeSwitchGroupView
            && options?.allowStableSwitchFastBudget !== true;
        const switchGroupRenderCap = Math.max(40, Math.min(3000, Math.round(Number(options?.switchGroupRenderCap || 1200) || 1200)));
        const prepareSwitchGroupFirstPaintWindow = () => {
            if (!isSwitchDocGroupLoad || skipRender) return;
            try {
                const filteredCount = Array.isArray(state.filteredTasks) ? state.filteredTasks.length : 0;
                __tmResetViewRenderWindow(getCurrentViewMode(''), filteredCount);
            } catch (e) {}
        };
        const viewNeedsCompleteVisibleDateAttrs = () => {
            try {
                const viewMode = getCurrentViewMode('');
                if (viewMode === 'timeline' || viewMode === 'checklist') return true;
                if (state.groupByTime || state.quadrantEnabled) return true;
                const colOrder = Array.isArray(SettingsStore?.data?.columnOrder) ? SettingsStore.data.columnOrder : [];
                if (colOrder.some((col) => ['startDate', 'completionTime', 'taskCompleteAt', 'customTime', 'remainingTime'].includes(String(col || '').trim()))) return true;
                const rule = state.currentRule ? (Array.isArray(state.filterRules) ? state.filterRules.find((item) => item?.id === state.currentRule) : null) : null;
                const usesTimeField = (item) => ['startDate', 'completionTime', 'taskCompleteAt', 'customTime', 'remainingTime', 'duration'].includes(String(item?.field || '').trim());
                if ((Array.isArray(rule?.conditions) && rule.conditions.some(usesTimeField))
                    || (Array.isArray(rule?.sort) && rule.sort.some(usesTimeField))) return true;
            } catch (e) {}
            return false;
        };
        const yieldToBrowser = () => new Promise((resolve) => {
            try { setTimeout(resolve, 0); } catch (e) { resolve(); }
        });
        const scheduleFullLoadAfterFastFirstPaint = (reason = 'fast-first-paint') => {
            if (!preferFastFirstPaint || forceFullLoadBudget || forceFreshTasks || skipRender) return false;
            if (skipFullLoadAfterFastFirstPaint) return false;
            if (stabilizeSwitchGroupView) {
                return false;
            }
            if (state.__tmFastFirstPaintFullLoadGeneration === generation) return false;
            state.__tmFastFirstPaintFullLoadGeneration = generation;
            const baseSource = String(options?.source || reason || 'fast-first-paint').trim() || 'fast-first-paint';
            const run = () => {
                if (state.__tmFastFirstPaintFullLoadGeneration !== generation || !isTokenCurrent()) return;
                state.__tmFastFirstPaintFullLoadGeneration = null;
                const nextOptions = {
                    ...options,
                    preferFastFirstPaint: false,
                    forceFullLoadBudget: false,
                    forceFreshTasks: true,
                    skipSnapshotFirstPaint: true,
                    skipTaskIndexFirstPaint: true,
                    taskIndexFirstPaintCachedOnly: false,
                    refreshAfterTaskIndexFirstPaint: false,
                    skipSessionRestoreFirstPaint: true,
                    skipDocSessionRestoreFirstPaint: true,
                    forceFastFirstPaintBudget: false,
                    showInlineLoading: false,
                    source: `${baseSource}:full`,
                };
                loadSelectedDocuments(nextOptions).catch(() => null);
            };
            const delayedFullLoadMs = Math.max(0, Number(options?.fullLoadAfterFastFirstPaintDelayMs || 0) || 0);
            if (delayedFullLoadMs > 0) {
                setTimeout(() => {
                    try { __tmScheduleIdleTask(run, 900); } catch (e) { setTimeout(run, 0); }
                }, delayedFullLoadMs);
            } else {
                try { __tmScheduleIdleTask(run, 240); } catch (e) { setTimeout(run, 240); }
            }
            return true;
        };
        const scheduleSilentVerifyAfterCacheFirstPaint = (reason = 'cache-first-paint', meta = {}) => {
            try {
                if (isSwitchDocGroupLoad && reason === 'task-index-cache' && !skipRender && isTokenCurrent()) {
                    return __tmScheduleDocGroupSwitchVerifyAfterFirstPaint({
                        source: 'switch-doc-group:task-index-verify',
                        persistVerifiedIndex: true,
                        delayMs: globalThis.__tmRuntimeHost?.getInfo?.()?.runtimeMobileClient ? 2100 : 1700,
                        scopeVerifyTtlMs: 60000,
                    });
                }
                if (isSwitchDocGroupLoad || typeof __tmScheduleSilentCacheVerifyAfterFirstPaint !== 'function') {
                    return false;
                }
                const cleanReason = String(reason || 'cache-first-paint').trim() || 'cache-first-paint';
                return __tmScheduleSilentCacheVerifyAfterFirstPaint({
                    source: `${sourceLabel}:${cleanReason}`,
                    delayMs: Number(meta?.delayMs || 0) || 520,
                    indexReload: meta.indexReload,
                    isCurrent: meta.indexReload ? isTokenCurrent : undefined,
                });
            } catch (e) {
                return false;
            }
        };
        let inlineLoadingWatchdogTimer = 0;
        const clearInlineLoadingWatchdog = () => {
            if (!inlineLoadingWatchdogTimer) return;
            try { clearTimeout(inlineLoadingWatchdogTimer); } catch (e) {}
            inlineLoadingWatchdogTimer = 0;
        };
        const clearInlineLoadingForCurrentToken = () => {
            if (!showInlineLoading || state.__tmDocumentLoadGeneration !== generation || Number(state.uiInlineLoadingToken) !== token) return false;
            try {
                __tmSetInlineLoading(false);
                return true;
            } catch (e) {
                return false;
            }
        };
        const armInlineLoadingWatchdog = () => {
            const defaultWatchdogMs = isManagerOpenSource ? 18000 : 30000;
            const watchdogMs = Math.max(6000, Math.min(60000, Math.round(Number(options?.loadingWatchdogMs) || defaultWatchdogMs)));
            inlineLoadingWatchdogTimer = setTimeout(() => {
                inlineLoadingWatchdogTimer = 0;
                if (!isTokenCurrent()) return;
                if (Number(state.uiInlineLoadingToken) !== token) return;
                clearInlineLoadingForCurrentToken();
                if (!isManagerOpenSource || __tmHasTaskDataReadyForUi()) return;
                try {
                    if (runtimeState && typeof runtimeState.nextOpenToken === 'function') {
                        runtimeState.nextOpenToken();
                    } else {
                        state.openToken = (Number(state.openToken) || 0) + 1;
                    }
                } catch (e) {
                    state.openToken = (Number(state.openToken) || 0) + 1;
                }
                try {
                    loadSelectedDocuments({
                        skipRender: false,
                        preferFastFirstPaint: false,
                        forceFreshTasks: true,
                        skipSnapshotFirstPaint: true,
                        skipTaskIndexFirstPaint: true,
                        skipSessionRestoreFirstPaint: true,
                        skipDocSessionRestoreFirstPaint: true,
                        showInlineLoading: true,
                        loadingStyleKind: 'topbar',
                        loadingDelayMs: 0,
                        loadingWatchdogMs: 30000,
                        waitNotebookCache: sourceLabel === 'mobile-startup-auto-open',
                        waitForDocScopeResolve: sourceLabel === 'mobile-startup-auto-open',
                        retryEmptyDocScope: sourceLabel === 'mobile-startup-auto-open',
                        source: 'openManager-watchdog-retry',
                    }).catch(() => null);
                } catch (e) {}
            }, watchdogMs);
        };
        if (showInlineLoading) {
            try {
                __tmSetInlineLoading(true, {
                    token,
                    reason: `load-documents:${sourceLabel}`,
                    styleKind: options?.loadingStyleKind,
                    delayMs: Number(options?.loadingDelayMs),
                });
                armInlineLoadingWatchdog();
            } catch (e) {}
        }
        try {
        // 加载设置（包括文档ID列表）
        await __tmEnsureSettingsLoaded();
        if (!isTokenCurrent()) return false;
        loadGroup = group();
        loadBoard = boardId();
        const waitNotebookCache = !!(options && options.waitNotebookCache === true);
        if (waitNotebookCache) {
            try { await __tmRefreshNotebookCache(); } catch (e) {}
        } else {
            try { __tmRefreshNotebookCache().catch(() => null); } catch (e) {}
        }
        try { __tmScheduleWarmDocScopeCache(0); } catch (e) {}
        try { __tmBindSqlCacheInvalidation(); } catch (e) {}
        try {
            if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.setSettingsStore === 'function') {
                globalThis.__tmCalendar.setSettingsStore(SettingsStore);
            }
        } catch (e) {}
        try { globalThis.__taskHorizonQuickbarToggle?.(!!SettingsStore.data.enableQuickbar); } catch (e) {}
        if (!isTokenCurrent()) return false;
        const currentGroupId = loadGroup;
        const currentOtherBlockRefs = currentGroupId === 'all' ? [] : __tmGetOtherBlockRefsByGroup(currentGroupId);
        const allowDeferredBootWork = !skipRender;
        const shouldLoadWhiteboardInline = !allowDeferredBootWork || (runtimeState?.isViewMode?.('whiteboard') ?? (String(state.viewMode || '').trim() === 'whiteboard'));
        const shouldLoadOtherBlocksInline = !isSnapshotCacheVerifyLoad
            && (!allowDeferredBootWork || __tmIsOtherBlockTabId(state.activeDocId));
        const shouldLoadMetaInline = !allowDeferredBootWork;
        const shouldLoadMetaLater = allowDeferredBootWork && !MetaStore.loaded;
        const shouldLoadWhiteboardLater = allowDeferredBootWork && !shouldLoadWhiteboardInline && !WhiteboardStore.loaded;
        const waitWhiteboardInline = !!(options && options.waitWhiteboardInline === true);
        let otherBlocksLoadedSynchronously = false;
        const loadOtherBlocksNow = async () => {
            try { await __tmLoadCollectedOtherBlocks({ groupId: currentGroupId, isCurrent: isTokenCurrent }); }
            catch (e) { if (isTokenCurrent()) state.otherBlocks = []; }
            if (!isTokenCurrent()) return;
            if (__tmIsOtherBlockTabId(state.activeDocId) && !(Array.isArray(state.otherBlocks) && state.otherBlocks.length)) {
                state.activeDocId = 'all';
            }
        };
        if (shouldLoadMetaInline) {
            await MetaStore.load();
        }
        if (shouldLoadWhiteboardInline) {
            if (waitWhiteboardInline) {
                await WhiteboardStore.load();
            } else {
                try { WhiteboardStore.load().catch(() => null); } catch (e) {}
            }
        }
        if (!isTokenCurrent()) return false;
        if (shouldLoadOtherBlocksInline) {
            await loadOtherBlocksNow();
            if (!isTokenCurrent()) return false;
            otherBlocksLoadedSynchronously = true;
        } else if (!isSnapshotCacheVerifyLoad) {
            state.otherBlocks = [];
        } else {
        }
        const quickAddDocId = String(SettingsStore.data.newTaskDocId || '').trim();

        // 将设置同步到 state
        state.selectedDocIds = SettingsStore.data.selectedDocIds;
        state.queryLimit = __TM_TASK_INDEX_QUERY_LIMIT;
        state.recursiveDocLimit = SettingsStore.data.recursiveDocLimit;
        state.collapsedTaskIds = new Set(SettingsStore.data.collapsedTaskIds || []);
        state.collapsedGroups = new Set(SettingsStore.data.collapsedGroups || []);
        state.expandedCompletedGroups = new Set(SettingsStore.data.expandedCompletedGroups || []);
        const shortcutContext = typeof __tmShortcuts !== 'undefined' ? __tmShortcuts.context() : null;
        __tmApplyGroupModeToRuntime(__tmGetEffectiveGroupModeValue());
        state.currentRule = shortcutContext ? shortcutContext.ruleId || null : SettingsStore.data.currentRule;
        state.columnWidths = SettingsStore.data.columnWidths;
        try { __tmNormalizeCompletedVisibilitySettings(SettingsStore.data); } catch (e) {}
        __tmApplyCompletedVisibilityToRuntime();

        const customBoardMode = String(state.viewMode || '').trim() === __TM_CUSTOM_BOARD_VIEW_MODE;
        const customBoardSet = customBoardMode ? __tmGetActiveCustomBoardSet() : null;
        // The snapshot file is shared across scopes. On a cold open, start the
        // locked read now, but select and validate the record only after scope resolution.
        if (sourceLabel === 'openManager' && preferFastFirstPaint && !skipSnapshotFirstPaint
            && !skipRender && !forceFullLoadBudget && !forceFreshTasks && !state.isRefreshing
            && !__tmGroupSessionTaskCache.size && !__tmDocSessionTaskCache.size) {
            globalThis.__tmTaskSnapshotService?.warm?.(0);
        }
        const resolveScopeOptions = {
            forceRefreshScope: !!state.isRefreshing || !!(options && options.forceRefreshScope === true),
            skipPersistedScope: isSwitchDocGroupLoad || !!(options && options.skipPersistedScope === true),
            skipResolvedDocIdsCache: !!(options && options.skipResolvedDocIdsCache === true),
            verifyCachedScope: !isSwitchDocGroupLoad,
            preferFastScope: !isSwitchDocGroupLoad && !!preferFastFirstPaint && !forceFreshTasks && !state.isRefreshing,
        };
        const filterRulesPromise = __tmEnsureFilterRulesLoaded();
        const docTabOrderGroupIds = customBoardMode
            ? Array.from(new Set([
                currentGroupId,
                ...(Array.isArray(customBoardSet?.boards) ? customBoardSet.boards : [])
                    .filter((board) => __tmNormalizeCustomBoardGroupMode(board?.groupMode) === 'doc')
                    .flatMap((board) => {
                        const scope = __tmNormalizeCustomBoardScope(board?.scope);
                        if (scope.mode === 'groups') return scope.groupIds;
                        if (scope.mode === 'tabGroup') return [scope.groupId];
                        if (scope.mode === 'all') return ['all'];
                        return [currentGroupId];
                    })
                    .map((groupId) => String(groupId || '').trim())
                    .filter(Boolean),
            ]))
            : [currentGroupId];
        const docTabOrderEntriesPromise = customBoardMode && typeof __tmResolveCurrentGroupAllDocEntries === 'function'
            ? Promise.all(docTabOrderGroupIds.map(async (groupId) => ({
                groupId,
                entries: await __tmResolveCurrentGroupAllDocEntries({
                    groupId,
                    includeCurrent: true,
                }).catch(() => []),
            })))
            : Promise.resolve([]);
        const customBoardScopesPromise = customBoardMode
            ? Promise.resolve()
                .then(() => __tmResolveCustomBoardSetDocumentScopes(customBoardSet, resolveScopeOptions))
                .then((result) => ({ ok: true, result }))
                .catch((error) => ({ ok: false, error }))
            : null;
        // Filter rules and document-group tab orders are independent.
        const [loadedFilterRules, docTabOrderEntriesByGroup] = await Promise.all([
            filterRulesPromise,
            docTabOrderEntriesPromise,
        ]);
        if (!isTokenCurrent()) return;
        state.filterRules = loadedFilterRules;
        if (customBoardMode) {
            // Keep the orders already known for other groups. Board sets are restored
            // from memory without running this loader, so replacing the map here
            // dropped the tab order of every group the previous set had used, and
            // their document groups then fell back to load order. Orders are only
            // kept while the settings that produce them are unchanged.
            const docTabOrderKey = JSON.stringify([
                SettingsStore.data.docTabSortMode, SettingsStore.data.docPinnedByGroup,
                SettingsStore.data.docGroupSettingsUpdatedAt, SettingsStore.data.newTaskDocId,
            ]);
            const docTabOrderByGroup = (state.__tmDocTabOrderKey === docTabOrderKey
                && state.__tmDocTabOrderByGroup && typeof state.__tmDocTabOrderByGroup === 'object')
                ? { ...state.__tmDocTabOrderByGroup }
                : {};
            (Array.isArray(docTabOrderEntriesByGroup) ? docTabOrderEntriesByGroup : []).forEach((entry) => {
                const groupId = String(entry?.groupId || '').trim();
                const ids = (Array.isArray(entry?.entries) ? entry.entries : [])
                    .map((doc) => String(doc?.id || '').trim())
                    .filter(Boolean);
                // An empty result here is a failed read, not an empty group.
                if (groupId && (ids.length || !Array.isArray(docTabOrderByGroup[groupId]))) docTabOrderByGroup[groupId] = ids;
            });
            state.__tmDocTabOrderByGroup = docTabOrderByGroup;
            state.__tmDocTabOrderKey = docTabOrderKey;
        }
        const currentRule = state.currentRule ? state.filterRules.find(r => r.id === state.currentRule) : null;
        const enhanceLoadPlan = __tmBuildTaskEnhanceLoadPlan({
            viewMode: getCurrentViewMode(''),
            rule: currentRule,
            customBoardSet,
            forceFlowRank: forceSyncFlowRank,
        });
        const bulkCustomFieldPlan = enhanceLoadPlan.customFieldLoadPlan;
        state.deferredListCustomFieldIds = getCurrentViewMode('') === 'list'
            ? bulkCustomFieldPlan.deferredListFieldIds.slice()
            : [];
        state.__tmQueryDoneOnly = !customBoardMode && !!(currentRule && currentRule.conditions && currentRule.conditions.some(c => c && c.field === 'done' && c.operator === '=' && (c.value === true || String(c.value) === 'true' || c.value === '') && String(c.value) !== '__all__'));

        // 1. 解析所有需要查询的文档ID
        let allDocIds = [];
        let scopeReadError = null;
        try {
            if (customBoardMode) {
                const scopeResult = await customBoardScopesPromise;
                if (!isTokenCurrent()) return false;
                if (!scopeResult?.ok) throw scopeResult?.error || new Error('custom-board-scope');
                const resolvedScopes = scopeResult.result;
                state.__tmCustomBoardSourceDocIdsByBoard = resolvedScopes.boardDocIds;
                state.__tmCustomBoardSequenceScopesByBoard = resolvedScopes.boardSequenceScopes;
                allDocIds = resolvedScopes.docIds;
            } else {
                state.__tmCustomBoardSourceDocIdsByBoard = null;
                state.__tmCustomBoardSequenceScopesByBoard = null;
                allDocIds = await resolveDocIdsFromGroups(resolveScopeOptions);
            }
        } catch (error) {
            if (!retryEmptyDocScope && !waitForDocScopeResolve) throw error;
            scopeReadError = error;
        }
        // During startup or plugin reload, SiYuan can expose the plugin after
        // settings are ready but before notebook/file-tree queries are usable.
        // An empty result is otherwise cached as a valid empty group and the
        // first render stays blank until the user manually refreshes.
        if (!customBoardMode && allDocIds.length === 0 && (retryEmptyDocScope || waitForDocScopeResolve)) {
            let configuredScope = false;
            try {
                const scopeContext = __tmBuildDocGroupLoaderContext({
                    groupId: currentGroupId,
                    includeQuickAddDoc: true,
                });
                const quickAddDocId = String(scopeContext?.quickAddDocId || '').trim();
                configuredScope = !!(
                    (Array.isArray(scopeContext?.entries) && scopeContext.entries.length > 0)
                    || (quickAddDocId && quickAddDocId !== '__dailyNote__')
                    || (Array.isArray(scopeContext?.otherBlockRefs) && scopeContext.otherBlockRefs.length > 0)
                );
            } catch (e) {}
            if (configuredScope) {
                const retryCount = Math.max(1, Math.min(4, Math.round(Number(options?.emptyDocScopeRetryCount) || 3)));
                const retryDelays = [120, 280, 600, 1000];
                for (let retryIndex = 0; retryIndex < retryCount && allDocIds.length === 0; retryIndex += 1) {
                    try {
                        await new Promise((resolve) => setTimeout(resolve, retryDelays[retryIndex] || 600));
                    } catch (e) {}
                    if (!isTokenCurrent()) return;
                    try { await __tmRefreshNotebookCache(true); } catch (e) {}
                    try {
                        allDocIds = await resolveDocIdsFromGroups({
                            ...resolveScopeOptions,
                            forceRefreshScope: true,
                            skipPersistedScope: true,
                            skipResolvedDocIdsCache: true,
                            verifyCachedScope: false,
                        });
                        scopeReadError = null;
                    } catch (e) {
                        scopeReadError = e;
                    }
                }
            }
        }
        if (customBoardMode && allDocIds.length === 0 && (retryEmptyDocScope || waitForDocScopeResolve)) {
            const configuredScope = (Array.isArray(customBoardSet?.boards) ? customBoardSet.boards : []).some((board) => {
                const scope = __tmNormalizeCustomBoardScope(board?.scope);
                if (scope.mode === 'all') return true;
                if (scope.mode === 'groups') return scope.groupIds.length > 0;
                if (scope.mode === 'docs') return scope.docIds.length > 0;
                return !!scope.tabGroupId && (Array.isArray(SettingsStore.data.docTabCustomGroups) ? SettingsStore.data.docTabCustomGroups : [])
                    .some((group) => String(group?.id || '').trim() === scope.tabGroupId);
            });
            if (configuredScope) {
                const retryCount = Math.max(1, Math.min(4, Math.round(Number(options?.emptyDocScopeRetryCount) || 3)));
                const retryDelays = [120, 280, 600, 1000];
                for (let retryIndex = 0; retryIndex < retryCount && allDocIds.length === 0; retryIndex += 1) {
                    try { await new Promise((resolve) => setTimeout(resolve, retryDelays[retryIndex] || 600)); } catch (e) {}
                    if (!isTokenCurrent()) return;
                    try { await __tmRefreshNotebookCache(true); } catch (e) {}
                    try {
                        const resolvedScopes = await __tmResolveCustomBoardSetDocumentScopes(customBoardSet, {
                            ...resolveScopeOptions,
                            forceRefreshScope: true,
                            skipPersistedScope: true,
                            skipResolvedDocIdsCache: true,
                            verifyCachedScope: false,
                        });
                        if (!isTokenCurrent()) return false;
                        state.__tmCustomBoardSourceDocIdsByBoard = resolvedScopes.boardDocIds;
                        state.__tmCustomBoardSequenceScopesByBoard = resolvedScopes.boardSequenceScopes;
                        allDocIds = resolvedScopes.docIds;
                        scopeReadError = null;
                    } catch (error) {
                        scopeReadError = error;
                    }
                }
            }
        }
        if (!isTokenCurrent()) return false;
        if (scopeReadError) throw scopeReadError;
        const editorOrderSnapshots = forceSyncFlowRank
            ? __tmCaptureEditorDocumentTaskOrder(allDocIds, { maxTasks: 80 })
            : [];
        try { await __tmRefreshCustomFieldScopeMembership({ force: !!state.isRefreshing }); } catch (e) {}
        const otherBlockDocIdSet = new Set();
        (Array.isArray(state.otherBlocks) ? state.otherBlocks : []).forEach((task) => {
            const docId = String(task?.root_id || task?.docId || '').trim();
            if (docId) otherBlockDocIdSet.add(docId);
        });
        if (currentGroupId !== 'all' && Array.isArray(currentOtherBlockRefs) && currentOtherBlockRefs.length > 0) {
            let rows = [];
            try { rows = await API.getOtherBlocksByIds(currentOtherBlockRefs.map((item) => item.id)); } catch (e) { rows = []; }
            (Array.isArray(rows) ? rows : []).forEach((row) => {
                if (typeof __tmCanResolveOtherBlockSourceDoc === 'function'
                    ? !__tmCanResolveOtherBlockSourceDoc(row?.type, row?.subtype)
                    : !__tmIsSupportedOtherBlockType(row?.type, row?.subtype)) return;
                const type = String(row?.type || '').trim().toLowerCase();
                const docId = type === 'd'
                    ? String(row?.id || row?.root_id || '').trim()
                    : String(row?.root_id || '').trim();
                if (docId) otherBlockDocIdSet.add(docId);
            });
        }
        if (!isTokenCurrent()) return false;
        // Only materialize explicitly requested tabs within the resolved scope, including on cache hits.
        const keepIds = customBoardMode ? new Set() : __tmGetDocTabKeepIds(currentGroupId).persistent;
        const keepInScope = allDocIds.filter(id => keepIds.has(id));
        await __tmEnsureDocTabMetadata(keepInScope);
        if (!isTokenCurrent()) return false;
        const restoreEmptyTabs = () => {
            if (!keepInScope.length) return;
            const known = new Set(state.taskTree.map(doc => doc.id));
            for (const id of keepInScope) {
                if (!known.has(id)) state.taskTree.push({ ...__tmFindKnownDocById(state.allDocuments, id), id, tasks: [], __tmEmptyTabPlaceholder: true });
            }
        };
        const taskIndexDocUpdatedMap = __tmBuildDocUpdatedFingerprintMap(state.allDocuments);
        let taskCountMapLoadPromise = null;
        let taskCountMapMeta = null;
        const ensureTaskCountMapForCacheRestore = async () => {
            if (taskCountMapMeta) return taskCountMapMeta;
            const ids = Array.isArray(allDocIds) ? allDocIds.slice() : [];
            if (!ids.length || !API || typeof API.getTaskCountsByDocuments !== 'function') {
                taskCountMapMeta = { map: new Map(), unavailable: 1 };
                return taskCountMapMeta;
            }
            if (!taskCountMapLoadPromise) {
                taskCountMapLoadPromise = API.getTaskCountsByDocuments(ids)
                    .then(meta => ({ map: meta?.map instanceof Map ? meta.map : new Map() }))
                    .catch(() => ({ map: new Map(), unavailable: 1 }));
            }
            const pending = taskCountMapLoadPromise;
            const meta = await pending;
            if (pending === taskCountMapLoadPromise) taskCountMapMeta = meta;
            return meta;
        };
        let snapshotFirstRenderCommitted = false;
        // Memory restores avoid materializing the persisted snapshot store. The
        // background verifier still confirms freshness after the first paint.
        const shouldLoadOtherBlocksLater = allowDeferredBootWork
            && !shouldLoadOtherBlocksInline
            && currentGroupId !== 'all'
            && Array.isArray(currentOtherBlockRefs)
            && currentOtherBlockRefs.length > 0;
        if (allDocIds.length === 0 && shouldLoadOtherBlocksLater) {
            await loadOtherBlocksNow();
            otherBlocksLoadedSynchronously = true;
        }
        if (allDocIds.length === 0
            && currentGroupId !== 'all'
            && !(options && options.skipEmptyDocGroupCloudSync === true)) {
            let resyncedEmptyGroup = false;
            try {
                resyncedEmptyGroup = await __tmSyncRemoteDocGroupSettingsIfNeeded({ silent: true });
            } catch (e) {}
            if (resyncedEmptyGroup) {
                try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                return;
            }
        }
        const scheduleDeferredPostLoadWork = () => {
            if (!allowDeferredBootWork) return;
            const deferredDocIds = Array.isArray(allDocIds) ? allDocIds.slice() : [];
            __tmScheduleIdleTask(async () => {
                if (!isTokenCurrent()) return;
                const linkedCompletionIds = Object.values(state.flatTasks || {}).filter(task => !task?.isRecurringInstance
                    && (task?.repeatState?.lastCompletionId || task?.repeatState?.lastRestoredCompletionId)).map(task => task.id);
                if (linkedCompletionIds.length) {
                    try { await __tmReconcileRecurringTasksOnLoad(linkedCompletionIds, { source: 'cache-completion-links' }); } catch (error) {}
                    if (!isTokenCurrent()) return;
                }
                let needRender = false;
                let needFilters = false;
                if (shouldLoadMetaLater) {
                    try {
                        await MetaStore.load();
                        needRender = true;
                        needFilters = true;
                    } catch (e) {}
                }
                if (!isTokenCurrent()) return;
                if (shouldLoadWhiteboardLater) {
                    try {
                        await WhiteboardStore.load();
                        if (runtimeState?.isViewMode?.('whiteboard') ?? (String(state.viewMode || '').trim() === 'whiteboard')) {
                            needRender = true;
                        }
                    } catch (e) {}
                }
                if (!isTokenCurrent()) return;
                if (shouldLoadOtherBlocksLater && !otherBlocksLoadedSynchronously) {
                    try {
                        await loadOtherBlocksNow();
                        needRender = true;
                        needFilters = true;
                    } catch (e) {}
                    if (!isTokenCurrent()) return;
                }
                try { __tmScheduleEnhanceWarmup(deferredDocIds, currentGroupId || 'all'); } catch (e) {}
                try { __tmScheduleResolvedDocIdsPrewarm({ delayMs: 260 }); } catch (e) {}
                if (!skipTaskIndexWarmup) {
                    try { __tmScheduleTaskIndexPrewarm({ currentDocIds: deferredDocIds, currentGroupId: currentGroupId || 'all' }); } catch (e) {}
                }
                try { window.tmWarmCalendarTaskCacheIfStale?.({ refresh: false, maxAgeMs: 20000 }); } catch (e) {}
                const customBoardHeadingGroupingActive = String(state.viewMode || '').trim() === __TM_CUSTOM_BOARD_VIEW_MODE
                    && typeof __tmCustomBoardUsesHeadingGroups === 'function'
                    && (customBoardSet?.boards || []).some(__tmCustomBoardUsesHeadingGroups);
                const kanbanHeadingGroupingActive = typeof __tmGetKanbanBoardMode === 'function'
                    ? __tmGetKanbanBoardMode() === 'heading'
                    : !!SettingsStore.data.kanbanHeadingGroupMode;
                if (customBoardHeadingGroupingActive || kanbanHeadingGroupingActive || SettingsStore.data.docH2SubgroupEnabled !== false) {
                    try {
                        Promise.resolve().then(async () => {
                            if (kanbanHeadingGroupingActive) {
                                try { await __tmCleanupPlaceholderTasks(deferredDocIds); } catch (e) {}
                            }
                            try { await __tmWarmKanbanDocHeadings(deferredDocIds); } catch (e) {}
                        }).catch(() => null);
                    } catch (e) {}
                }
                try {
                    if (typeof window.tmCalendarWarmDocsToGroupCache === 'function') {
                        Promise.resolve().then(() => window.tmCalendarWarmDocsToGroupCache()).catch(() => null);
                    }
                } catch (e) {}
                const activeModal = getActiveModal();
                if (needRender && activeModal && isTokenCurrent()) {
                    if (stabilizeSwitchGroupView) {
                    } else {
                        __tmScheduleRender({ withFilters: needFilters });
                    }
                }
            }, 120);
        };
        const schedulePartialIndexReloads = (indexMeta, indexTaskCounts) => {
            const missing = indexMeta.partial ? indexMeta.reloadDocIds || [] : [];
            const soft = indexMeta.softReloadDocIds || [];
            const reason = missing.length ? 'task-index-partial-miss' : 'task-index-soft-stale';
            const ids = Array.from(new Set([...missing, ...soft]
                .map((id) => String(id || '').trim())
                .filter((id) => __tmIsLikelyBlockId(id))));
            if (!ids.length) return false;
            if (stabilizeSwitchGroupView) {
                try {
                    __tmScheduleTaskIndexPrewarmForDocIds(ids, { delayMs: 420 });
                } catch (e) {}
                return true;
            }
            const chunks = [];
            for (let i = 0; i < ids.length; i += 12) chunks.push(ids.slice(i, i + 12));
            const reload = async () => {
                for (const chunk of chunks) {
                    if (!isTokenCurrent()) return;
                    const indexReads = new Map();
                    try {
                        await __tmRefreshAffectedDocsIncrementally({
                            docIds: chunk, indexReads, indexTaskCounts,
                            reason,
                            isCurrent: isTokenCurrent,
                            deferIfDetailBusy: true,
                        });
                    } catch (e) {}
                    if (!isTokenCurrent()) return;
                    if (chunk !== chunks[chunks.length - 1]) await new Promise(resolve => setTimeout(resolve, 60));
                }
            };
            // A verifier reading the same scope must wait for these batches to publish.
            return new Promise(resolve => __tmScheduleIdleTask(() => reload().then(resolve, resolve), 180));
        };
        if (!isTokenCurrent()) return false;
        const cacheRead = globalThis.__tmTaskStore?.captureRead?.(allDocIds);
        const canRestoreCache = () => isTokenCurrent() && (!cacheRead || globalThis.__tmTaskStore?.isReadCurrent?.(cacheRead) === true);
        const trySession = !skipRender && !forceFreshTasks && !forceFullLoadBudget && (preferFastFirstPaint || options?.allowSessionRestore === true)
            && !skipSessionRestoreFirstPaint && !stableSwitchNeedsCompleteLoad;
        const sessionScope = () => ({ docIds: allDocIds, groupId: currentGroupId,
            viewMode: getCurrentViewMode('list'), customFieldIds: bulkCustomFieldPlan.bulkFieldIds });
        // A definite miss lets the snapshot/index read overlap the count query.
        // Hits still go through the normal coverage and read-token checks below.
        const hasSessionCandidate = () => (__tmGroupSessionTaskCache.size > 0 && __tmGroupSessionTaskCache.has(__tmBuildGroupSessionTaskCacheKey(sessionScope())))
            || (!skipDocSessionRestoreFirstPaint && allDocIds.length > 0 && allDocIds.every(id => __tmDocSessionTaskCache.has(id)));
        if (trySession && hasSessionCandidate()) {
            try {
                const countMeta = await ensureTaskCountMapForCacheRestore();
                const sessionMeta = canRestoreCache() && __tmRestoreGroupSessionTaskState({ ...sessionScope(), taskCountMap: countMeta?.map });
                if (sessionMeta && isTokenCurrent()) {
                    restoreEmptyTabs();
                    await globalThis.__tmProjectVisibility?.prepareTaskHeadings(Object.values(state.flatTasks || {}));
                    if (!isTokenCurrent()) return;
                    try { recalcStats(); } catch (e) {}
                    prepareSwitchGroupFirstPaintWindow();
                    if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                    prepareSwitchGroupFirstPaintWindow();
                    const activeModal = getActiveModal();
                    if (activeModal && isTokenCurrent()) {
                        try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                        renderLoadedState();
                        scheduleDeferredPostLoadWork();
                        const verifyScheduled = scheduleSilentVerifyAfterCacheFirstPaint('session-cache', { delayMs: 420 });
                        if (!verifyScheduled) scheduleFullLoadAfterFastFirstPaint('session-cache');

                        return;
                    }
                }
            } catch (e) {}
            try {
                if (!skipDocSessionRestoreFirstPaint && canRestoreCache()) {
                    const countMeta = await ensureTaskCountMapForCacheRestore();
                    const docSessionMeta = canRestoreCache() && __tmRestoreDocSessionTaskState({
                        docIds: allDocIds,
                        groupId: currentGroupId,
                        docUpdatedMap: taskIndexDocUpdatedMap,
                        taskCountMap: countMeta?.map,
                    });
                    if (docSessionMeta && isTokenCurrent()) {
                        restoreEmptyTabs();
                        await globalThis.__tmProjectVisibility?.prepareTaskHeadings(Object.values(state.flatTasks || {}));
                        if (!isTokenCurrent()) return;
                        try { recalcStats(); } catch (e) {}
                        prepareSwitchGroupFirstPaintWindow();
                        if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                        prepareSwitchGroupFirstPaintWindow();
                        const activeModal = getActiveModal();
                        if (activeModal && isTokenCurrent()) {
                            try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                            renderLoadedState();
                            scheduleDeferredPostLoadWork();
                            const verifyScheduled = scheduleSilentVerifyAfterCacheFirstPaint('doc-session-cache', { delayMs: 420 });
                            if (!verifyScheduled) scheduleFullLoadAfterFastFirstPaint('doc-session-cache');

                            return;
                        }
                    }
                }
            } catch (e) {}
        }
        if (preferFastFirstPaint && !skipSnapshotFirstPaint && !skipRender && !forceFullLoadBudget && !forceFreshTasks && !stableSwitchNeedsCompleteLoad && canRestoreCache()) {
            try {
                const countMetaPromise = ensureTaskCountMapForCacheRestore();
                const snapshotService = globalThis.__tmTaskSnapshotService || null;
                try { await snapshotService?.refreshCache?.({ source: 'snapshot-first-paint', background: true }); }
                catch (e) {}
                const [countMeta, snapshot] = await Promise.all([
                    countMetaPromise,
                    snapshotService?.load?.({
                        docIds: allDocIds,
                        groupId: currentGroupId,
                        cachedOnly: snapshotFirstPaintCachedOnly,
                    }),
                ]);
                let repairs = null;
                const boardSwitch = sourceLabel === 'custom-board-view-switch' || sourceLabel === 'custom-board-change';
                const repairView = getCurrentViewMode();
                if (snapshot && boardSwitch && ['kanban', 'comboBoard', 'checklist'].includes(repairView) && canRestoreCache()) {
                    repairs = await __tmProbeBoardSnapshotRepairs(snapshot, canRestoreCache);
                    if (!isTokenCurrent() || repairView !== getCurrentViewMode()) return;
                }
                // The restore service clones non-materialized documents and merges local
                // patches. Never mutate a candidate or restore the old view's row order.
                const candidate = repairs?.size ? { ...snapshot,
                    taskTree: snapshot.taskTree.map(doc => repairs.get(doc.id)?.doc || doc) } : snapshot;
                const snapshotMeta = canRestoreCache() && snapshotService?.restore?.(candidate, {
                    docIds: allDocIds,
                    groupId: currentGroupId,
                    consumeMaterialized: true,
                    taskCountMap: countMeta?.map
                });
                if (snapshotMeta && repairs?.size) {
                    // Publishing this same validated copy advances the store revision, not its original TTL.
                    repairs.forEach(({ record }, id) => { record.readToken = globalThis.__tmTaskStore?.captureRead?.([id]); });
                }
                if (snapshotMeta && isTokenCurrent()) {
                    restoreEmptyTabs();
                    await globalThis.__tmProjectVisibility?.prepareTaskHeadings(Object.values(state.flatTasks || {}));
                    if (!isTokenCurrent()) return;
                    try { recalcStats(); } catch (e) {}
                    let viewSnapshotMeta = null;
                    try {
                        if (!repairs?.size) viewSnapshotMeta = snapshotService?.restoreViewState?.(snapshot, {
                            groupId: currentGroupId,
                            viewMode: getCurrentViewMode('list'),
                            activeDocId: state.activeDocId,
                        });
                    } catch (e) {
                        viewSnapshotMeta = null;
                    }
                    prepareSwitchGroupFirstPaintWindow();
                    if (!deferProjection && (!viewSnapshotMeta || customBoardMode)) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                    prepareSwitchGroupFirstPaintWindow();
                    const activeModal = getActiveModal();
                    if (activeModal && isTokenCurrent()) {
                        try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                        renderLoadedState();
                        snapshotFirstRenderCommitted = true;
                        const verifyScheduled = scheduleSilentVerifyAfterCacheFirstPaint('snapshot-cache', {
                            delayMs: viewSnapshotMeta ? 520 : 260,
                        });
                        if (!verifyScheduled) scheduleFullLoadAfterFastFirstPaint('snapshot-cache');

                        return;
                    }
                }
            } catch (e) {}
        }
        let indexConflict = false;
        const canUseTaskIndex = !skipTaskIndexFirstPaint
            && !forceFreshTasks
            && !forceFullLoadBudget
            && !state.isRefreshing;
        if (canUseTaskIndex && canRestoreCache()) {
            try {
                const countMetaPromise = ensureTaskCountMapForCacheRestore();
                const currentViewModeForTaskIndex = getCurrentViewMode('list');
                const allowPartialTaskIndex = currentViewModeForTaskIndex !== 'calendar'
                    && !stabilizeSwitchGroupView
                    && options?.allowPartialTaskIndexFirstPaint !== false;
                const indexMeta = await __tmLoadTaskIndexForScope({
                    isCurrent: canRestoreCache,
                    docIds: allDocIds,
                    groupId: currentGroupId,
                    queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                    docUpdatedMap: taskIndexDocUpdatedMap,
                    taskCountMapPromise: countMetaPromise,
                    strictDocUpdated: stabilizeSwitchGroupView,
                    recheckNewerIndexDocs: ['kanban', 'checklist'].includes(currentViewModeForTaskIndex),
                    repairChangedIndexDocs: stabilizeSwitchGroupView && !customBoardMode,
                    onIndexConflict: () => { indexConflict = true; },
                    cachedOnly: taskIndexFirstPaintCachedOnly,
                    allowPartial: allowPartialTaskIndex,
                    maxPartialMisses: allowPartialTaskIndex
                        ? (isSwitchDocGroupLoad
                            ? Math.max(0, Array.isArray(allDocIds) ? allDocIds.length : 0)
                            : Math.max(12, Math.min(240, Math.ceil((Array.isArray(allDocIds) ? allDocIds.length : 0) * 0.35))))
                        : 0,
                });
                if (indexMeta && isTokenCurrent()) {
                    restoreEmptyTabs();
                    await globalThis.__tmProjectVisibility?.prepareTaskHeadings(Object.values(state.flatTasks || {}));
                    if (!isTokenCurrent()) return;
                    try { recalcStats(); } catch (e) {}
                    prepareSwitchGroupFirstPaintWindow();
                    if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                    prepareSwitchGroupFirstPaintWindow();
                    const activeModal = getActiveModal();
                    if (activeModal && isTokenCurrent()) {
                        try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                        let patchedTaskIndexView = false;
                        if (!skipRender) {
                            const shouldPatchTaskIndexView = isSwitchDocGroupLoad
                                && !ownsBoardShell()
                                && !forceShellRender
                                && String(sourceLabel || '').indexOf(':') !== -1
                                && typeof __tmRerenderCurrentViewInPlace === 'function';
                            patchedTaskIndexView = shouldPatchTaskIndexView
                                ? !!__tmRerenderCurrentViewInPlace(activeModal)
                                : false;
                            if (!patchedTaskIndexView) renderLoadedState();
                        }
                        if (indexMeta.repairedDocIds?.length && !skipStorageWrites && canRestoreCache()) {
                            __tmSchedulePersistTaskIndex({ docIds: indexMeta.repairedDocIds,
                                taskCountMap: taskCountMapMeta?.map, queryLimit: __TM_TASK_INDEX_QUERY_LIMIT });
                        }
                        scheduleDeferredPostLoadWork();
                        const indexReload = schedulePartialIndexReloads(indexMeta, taskCountMapMeta?.map);
                        if (refreshAfterTaskIndexFirstPaint && indexMeta.partial && Array.isArray(indexMeta.reloadDocIds) && indexMeta.reloadDocIds.length > 0) {
                            if (isSwitchDocGroupLoad) {
                            } else {
                                scheduleFullLoadAfterFastFirstPaint('task-index-cache');
                            }
                        }
                        scheduleSilentVerifyAfterCacheFirstPaint('task-index-cache', {
                            delayMs: indexMeta.partial ? 260 : 480,
                            indexReload,
                        });

                        return;
                    }
                }
            } catch (e) {}
        } else {
            if (!skipTaskIndexWarmup) {
                try { __tmScheduleWarmTaskIndexStore(1600); } catch (e) {}
            }
        }

        if (!isTokenCurrent()) return false;
        // A rejected repair can expose a second edit after the original count query.
        const staleCacheRead = indexConflict || !canRestoreCache();
        if (staleCacheRead) {
            taskCountMapLoadPromise = null;
            taskCountMapMeta = null;
        }
        // 仅在普通视图的“全部文档”范围也没有任何文档时打开设置；具体分组或组合板为空是合法的空状态。
        if (allDocIds.length === 0) {
            state.__tmLoadedDocIdsForTasks = [];
            state.taskTree = [];
            globalThis.__tmTaskStore?.clearFlat?.({ mergeOtherBlocks: true });
            try { recalcStats(); } catch (e) {}
            if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
            const activeModal = getActiveModal();
            if (!activeModal) finishBoardProjection();
            if (!skipRender && activeModal && isTokenCurrent()) {
                try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                renderLoadedState();
            }
            scheduleDeferredPostLoadWork();
            // 组合板还没有子看板（或筛选不到任何文档）同样是合法的空状态，
            // 界面已有自己的空状态入口，不能当成“尚未配置文档”而弹出设置。
            const shouldOpenSettings = !customBoardMode
                && !options?.skipOpenSettings
                && currentGroupId === 'all'
                && !(Array.isArray(state.otherBlocks) && state.otherBlocks.length);
            if (shouldOpenSettings && activeModal && isTokenCurrent()) showSettings();
            if (retryEmptyDocScope || waitForDocScopeResolve) return false;
            return;
        }

        try {
            const startTime = Date.now();
            const loadBudget = (preferFastFirstPaint && !staleCacheRead && !snapshotFirstRenderCommitted && !stableSwitchNeedsCompleteLoad)
                ? __tmGetInitialLoadBudget({
                    forceFullLoadBudget,
                    forceFastFirstPaintBudget,
                    queryLimit: state.queryLimit,
                    initialQueryLimit: Number(options?.initialQueryLimit),
                    initialRenderLimit: Number(options?.initialRenderLimit),
                    initialListStep: Number(options?.initialListStep),
                    viewMode: state.viewMode,
                })
                : {
                    enabled: false,
                    queryLimit: state.queryLimit,
                    renderLimit: Number(state.listRenderLimit) || 100,
                    listStep: 100,
                };
            const effectiveQueryLimit = loadBudget.enabled
                ? Math.max(1, Math.min(Number(state.queryLimit) || 500, Number(loadBudget.queryLimit) || Number(state.queryLimit) || 500))
                : (Number(state.queryLimit) || 500);
            if (__tmIsListLikeViewMode(getCurrentViewMode(''))) {
                state.listRenderStep = __tmGetViewRenderWindowPolicy(getCurrentViewMode('')).initial;
            }
            const shouldForceFreshColdAllDocsLoad = !forceFreshTasks
                && String(state.activeDocId || 'all').trim() === 'all'
                && (!Array.isArray(state.taskTree) || state.taskTree.length === 0)
                && (!state.flatTasks || Object.keys(state.flatTasks).length === 0);
            const queryForceFresh = staleCacheRead || forceFreshTasks || shouldForceFreshColdAllDocsLoad;

            // 2. 批量获取任务
            // 循环完成实例挂在源任务历史上；如果只查询已完成原任务，会把已推进为未完成的源任务漏掉，
            // 从而无法注入循环记录。这里先关闭 doneOnly 查询优化，筛选交给前端规则层处理。
            const queryDoneOnly = false;
            const taskStoreReadToken = globalThis.__tmTaskStore?.captureRead?.(allDocIds) || null;
            try {
                await __tmFlushSqlTransactionsSafe(`load-selected-documents:${sourceLabel}`);
            } catch (e) {}
            if (abortSnapshotCacheVerifyIfContextChanged('after-query-flush', {
                docCount: Array.isArray(allDocIds) ? allDocIds.length : 0,
            })) return;
            // The cheap view guard can run in each SQL/attribute batch. Check the full
            // document revision set at the await boundaries before consuming any rows.
            const canUseQuery = (result) => {
                if (!isTokenCurrent()) return false;
                if (taskStoreReadToken && globalThis.__tmTaskStore?.isReadCurrent?.(taskStoreReadToken) !== true) {
                    cancelReason = 'task-store-changed-after-query';
                    return false;
                }
                return !result?.stale && !result?.cancelled && !result?.readFailure && Array.isArray(result?.tasks);
            };
            const querySelectedTasks = () => API.getTasksByDocuments(allDocIds, effectiveQueryLimit, {
                isCurrent: isTokenCurrent,
                doneOnly: queryDoneOnly,
                forceFresh: queryForceFresh,
                // 首次全量构建直接使用 SQL 解析 parent list -> parent task，
                // 避免首屏先把子任务算成根任务，再触发后续纠偏闪烁。
                skipParentTaskJoin: false,
                skipDocJoin: true,
                customFieldIds: bulkCustomFieldPlan.bulkFieldIds,
            });
            let res = await querySelectedTasks();
            if (!canUseQuery(res)) return false;
            const editorTaskIdsByDoc = forceSyncFlowRank
                ? __tmBuildEditorDocumentTaskIdMap(editorOrderSnapshots)
                : new Map();
            const editorTaskIds = new Set(Array.from(editorTaskIdsByDoc.values()).flatMap((taskIds) => Array.from(taskIds)));
            const expectedInsertedTaskIds = insertedBlockIds.filter((id) => editorTaskIds.has(id));
            let missingInsertedTaskIds = Array.from(new Set(
                __tmCollectMissingEditorTaskIds(res?.tasks, editorTaskIdsByDoc).concat(expectedInsertedTaskIds.filter((id) =>
                    !(Array.isArray(res?.tasks) ? res.tasks : []).some((task) => String(task?.id || '').trim() === id)))
            ));
            if (missingInsertedTaskIds.length > 0) {
                await new Promise((resolve) => setTimeout(resolve, 120));
                if (!canUseQuery(res)) return false;
                try { await __tmFlushSqlTransactionsSafe(`load-selected-documents-retry:${sourceLabel}`); } catch (e) {}
                if (!canUseQuery(res)) return false;
                allDocIds.forEach((docId) => {
                    try { __tmInvalidateTasksQueryCacheByDocId(docId); } catch (e) {}
                });
                res = await querySelectedTasks();
                if (!canUseQuery(res)) return false;
                missingInsertedTaskIds = Array.from(new Set(
                    __tmCollectMissingEditorTaskIds(res?.tasks, editorTaskIdsByDoc).concat(expectedInsertedTaskIds.filter((id) =>
                        !(Array.isArray(res?.tasks) ? res.tasks : []).some((task) => String(task?.id || '').trim() === id)))
                ));
            }
            res.tasks = __tmFilterDeletedTaskRowsForDocumentRefresh(res?.tasks, deletedBlockIds);
            if (missingInsertedTaskIds.length > 0) {
                throw new Error(__tmT("task.taskIndexNotSyncedYet", { value1: missingInsertedTaskIds.slice(0, 3).join(',') }));
            }

            if (Array.isArray(res?.tasks)) {
                res.tasks = globalThis.__tmTaskStore?.mergePendingStructuralRows?.(res.tasks, {
                    docIds: allDocIds,
                }) || res.tasks;
            }
            if (abortSnapshotCacheVerifyIfContextChanged('after-query', {
                taskCount: Array.isArray(res?.tasks) ? res.tasks.length : 0,
                queryTime: Number(res?.queryTime || 0),
            })) return;
            try {
                const countMeta = await ensureTaskCountMapForCacheRestore();
                if (!canUseQuery(res)) return false;
                const expectedMap = countMeta?.map instanceof Map ? countMeta.map : null;
                if (expectedMap && expectedMap.size > 0 && Array.isArray(res.tasks)) {
                    const actualByDoc = new Map();
                    res.tasks.forEach((task) => {
                        const docId = String(task?.root_id || task?.docId || '').trim();
                        if (!docId) return;
                        actualByDoc.set(docId, Math.max(0, Math.round(Number(actualByDoc.get(docId) || 0) || 0)) + 1);
                    });
                    const underfilledDocIds = [];
                    (Array.isArray(allDocIds) ? allDocIds : []).forEach((docId0) => {
                        const docId = String(docId0 || '').trim();
                        if (!docId || !expectedMap.has(docId)) return;
                        const expected = Math.max(0, Math.round(Number(expectedMap.get(docId) || 0) || 0));
                        const actual = Math.max(0, Math.round(Number(actualByDoc.get(docId) || 0) || 0));
                        if (actual < expected) underfilledDocIds.push(docId);
                    });
                    if (underfilledDocIds.length > 0) {
                        const underfilledSet = new Set(underfilledDocIds);
                        const keptTasks = res.tasks.filter((task) => !underfilledSet.has(String(task?.root_id || task?.docId || '').trim()));
                        const replacementTasks = [];
                        let replacementQueryTime = 0;
                        for (const docId of underfilledDocIds) {
                            if (!isTokenCurrent()) return false;
                            try {
                                const docRes = await API.getTasksByDocument(docId, __TM_TASK_INDEX_QUERY_LIMIT, {
                                    isCurrent: isTokenCurrent,
                                    doneOnly: queryDoneOnly,
                                    fullTree: true,
                                    skipParentTaskJoin: false,
                                    skipDocJoin: true,
                                    customFieldIds: bulkCustomFieldPlan.bulkFieldIds,
                                });
                                if (!canUseQuery(docRes)) return false;
                                replacementQueryTime += Number(docRes.queryTime || 0);
                                replacementTasks.push(...docRes.tasks);
                            } catch (e) { return false; }
                            try { await new Promise((resolve) => setTimeout(resolve, 0)); } catch (e) {}
                        }
                        if (!canUseQuery(res)) return false;
                        res.tasks = keptTasks.concat(replacementTasks);
                        res.queryTime = Number(res.queryTime || 0) + replacementQueryTime;
                        res.totalCount = Math.max(Number(res.totalCount || 0) || 0, Array.isArray(res.tasks) ? res.tasks.length : 0);
                        res.queryCompletenessPatchedDocIds = underfilledDocIds;
                    }
                }
            } catch (e) {}
            const limitReachedDocIds = Array.isArray(res?.limitReachedDocIds)
                ? res.limitReachedDocIds.map((id) => String(id || '').trim()).filter(Boolean)
                : [];
            if (limitReachedDocIds.length > 0) {
                if (effectiveQueryLimit < __TM_TASK_INDEX_QUERY_LIMIT) {
                    scheduleFullLoadAfterFastFirstPaint('query-limit-hit');
                }
            }
            try {
                const taskStore = globalThis.__tmTaskStore || null;
                const pendingMap = taskStore?.getPendingMap?.() || {};
                const pendingDeletedMap = taskStore?.getPendingDeletedMap?.() || {};
                const isPendingDeletedId = (id) => {
                    const tid = String(id || '').trim();
                    if (!tid) return false;
                    const item = pendingDeletedMap[tid];
                    if (!item) return false;
                    const expiresAt = Number(item?.expiresAt) || 0;
                    if (expiresAt > 0 && expiresAt < Date.now()) {
                        try { taskStore?.forgetPendingDeleted?.(tid); } catch (e) {}
                        return false;
                    }
                    return true;
                };
                const nowTs = Date.now();
                const liveTasks = Array.isArray(res.tasks) ? res.tasks : [];
                const liveIdSet = new Set();
                const liveTaskMap = new Map();
                for (let i = 0; i < liveTasks.length; i += 1) {
                    const task = liveTasks[i];
                    const id = String(task?.id || '').trim();
                    if (!id) continue;
                    liveIdSet.add(id);
                    if (!liveTaskMap.has(id)) liveTaskMap.set(id, task);
                }
                const pendingTaskIds = Object.keys(pendingMap);
                const pendingIdsToValidate = [];
                for (let i = 0; i < pendingTaskIds.length; i += 1) {
                    const id = String(pendingTaskIds[i] || '').trim();
                    if (id && !liveIdSet.has(id)) pendingIdsToValidate.push(id);
                }
                const pendingIdsToValidateSet = new Set(pendingIdsToValidate);
                const allDocIdSet = new Set((Array.isArray(allDocIds) ? allDocIds : []).map((id) => String(id || '').trim()).filter(Boolean));
                const existingPendingIdSet = new Set();
                const shouldKeepPendingWhileMutationSettles = (id, pending) => {
                    const tid = String(id || '').trim();
                    const task = (pending && typeof pending === 'object') ? pending : {};
                    if (!tid) return false;
                    try {
                        if (typeof __tmHasPendingQueuedOpForTask === 'function' && __tmHasPendingQueuedOpForTask(tid)) return true;
                    } catch (e) {}
                    const createdAt = Date.parse(String(task.created || task.createdAt || ''));
                    if (Number.isFinite(createdAt) && (Date.now() - createdAt) < 45000) return true;
                    const expiresAt = Number(task.expiresAt) || 0;
                    if (expiresAt && expiresAt >= Date.now()) return true;
                    return false;
                };
                if (pendingIdsToValidate.length > 0) {
                    try {
                        const rows = await API.getBlocksByIds(pendingIdsToValidate);
                        (Array.isArray(rows) ? rows : []).forEach((row) => {
                            const id = String(row?.id || '').trim();
                            if (!id) return;
                            if (String(row?.type || '').trim() !== 'i') return;
                            if (String(row?.subtype || '').trim() !== 't') return;
                            existingPendingIdSet.add(id);
                        });
                    } catch (e) {}
                }
                for (let i = 0; i < pendingTaskIds.length; i += 1) {
                    const taskId = pendingTaskIds[i];
                    const id = String(taskId || '').trim();
                    const pending = pendingMap[id];
                    if (isPendingDeletedId(id)) {
                        try { taskStore?.removePending?.(taskId); } catch (e) {}
                        continue;
                    }
                    if (!id || !pending) {
                        try { taskStore?.removePending?.(taskId); } catch (e) {}
                        continue;
                    }
                    if (liveIdSet.has(id)) {
                        const liveTask = liveTaskMap.get(id) || null;
                        const pendingHasVisibleDate = !!(
                            String(pending?.completionTime || '').trim()
                            || String(pending?.startDate || '').trim()
                            || String(pending?.customTime || '').trim()
                        );
                        if (liveTask) {
                            try { __tmMergeVisibleDateFieldsFromPrevTask(liveTask, pending); } catch (e) {}
                            if (pendingHasVisibleDate) {
                                try { __tmMarkVisibleDateFallbackTask(id); } catch (e) {}
                            }
                        }
                        try { taskStore?.removePending?.(taskId); } catch (e) {}
                        continue;
                    }
                    if (pendingIdsToValidateSet.has(id) && !existingPendingIdSet.has(id)) {
                        const docId = String(pending.root_id || pending.docId || '').trim();
                        if (docId && allDocIdSet.has(docId) && shouldKeepPendingWhileMutationSettles(id, pending)) {
                            pending.expiresAt = Math.max(Number(pending.expiresAt) || 0, Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS);
                            const insertedTask = { ...pending, __tmPendingInserted: true };
                            liveTasks.push(insertedTask);
                            liveIdSet.add(id);
                            liveTaskMap.set(id, insertedTask);
                            continue;
                        }
                        try { taskStore?.removePending?.(taskId); } catch (e) {}
                        continue;
                    }
                    const expiresAt = Number(pending.expiresAt) || 0;
                    const docId = String(pending.root_id || pending.docId || '').trim();
                    if ((expiresAt && expiresAt < nowTs) || !docId || !allDocIdSet.has(docId)) {
                        try { taskStore?.removePending?.(taskId); } catch (e) {}
                        continue;
                    }
                    const insertedTask = { ...pending, __tmPendingInserted: true };
                    liveTasks.push(insertedTask);
                    liveIdSet.add(id);
                    liveTaskMap.set(id, insertedTask);
                }
                res.tasks = liveTasks;
            } catch (e) {}
            // 更新统计信息
            state.stats.queryTime = res.queryTime || (Date.now() - startTime);
            state.stats.totalTasks = res.totalCount || 0;
            state.stats.doneTasks = res.doneCount || 0;
            if (abortSnapshotCacheVerifyIfContextChanged('after-query-done', {
                taskCount: Array.isArray(res.tasks) ? res.tasks.length : 0,
                queryTime: state.stats.queryTime,
            })) return;
            if (isSnapshotCacheVerifyLoad && snapshotCacheVerifyBefore?.rawTaskSignature) {
                const queriedRawTaskSignature = buildVerifyRawTaskSignatureFromTasks(res.tasks);
                if (queriedRawTaskSignature && queriedRawTaskSignature === snapshotCacheVerifyBefore.rawTaskSignature) {
                    state.__tmCacheFirstPaintNeedsVerify = false;
                    state.__tmCacheFirstPaintVerifyGroupId = '';
                    state.__tmLastCacheVerifyAt = Date.now();
                    setCacheVerifyRawSignatureForGroup(snapshotCacheVerifyBefore.groupId, queriedRawTaskSignature);

                    return;
                }
                if (queriedRawTaskSignature) setCacheVerifyRawSignatureForGroup(snapshotCacheVerifyBefore.groupId, queriedRawTaskSignature, true);
            }
            const nextTaskTree = [];
            const nextFlatTasks = {};
            if (res.tasks) {
                const rule0 = state.currentRule ? state.filterRules.find(r => r.id === state.currentRule) : null;
                const enhanceLoadPlan0 = __tmBuildTaskEnhanceLoadPlan({
                    viewMode: getCurrentViewMode(''),
                    rule: rule0,
                    customBoardSet,
                    forceFlowRank: forceSyncFlowRank,
                });
                const {
                    docHeadingSubgroupActive,
                    kanbanHeadingGroupingActive,
                    needH2,
                    ruleNeedsH2Sort,
                } = enhanceLoadPlan0;
                const needFlowRank = forceSyncFlowRank || enhanceLoadPlan0.needFlowRank;
                const enhanceTargets0 = __tmCollectTaskEnhanceTargets(res.tasks);
                const taskIds0 = enhanceTargets0.taskIds;
                const taskDocMap0 = enhanceTargets0.taskDocMap;
                const deferEnhance = !!perfTuning.asyncEnhance && taskIds0.length >= Number(perfTuning.deferEnhanceThreshold || 180);
                const h2StrictNeeded = !!ruleNeedsH2Sort || docHeadingSubgroupActive || kanbanHeadingGroupingActive
                    || globalThis.__tmProjectVisibility?.hasHeadingCompletions() === true;
                const preferAsyncEnhance = !!loadBudget.enabled;
                const deferH2Enhance = !!needH2 && !h2StrictNeeded && (deferEnhance || preferAsyncEnhance);
                let h2ContextMap = new Map();
                let taskFlowRankMap = new Map();
                let h2EnhanceLoaded = false;
                if ((needH2 && !deferH2Enhance) || needFlowRank) {
                    try {
                        const bundle = await API.fetchTaskEnhanceBundle(taskIds0, {
                            taskDocMap: taskDocMap0,
                            needH2: needH2 && !deferH2Enhance,
                            needFlow: needFlowRank,
                            preferBlockOrder: mobileManagerLoad && SettingsStore.data.legacyWin7CompatMode !== true,
                            forceFresh: forceFreshTasks,
                            isCurrent: isTokenCurrent,
                        });
                        h2ContextMap = bundle?.h2ContextMap instanceof Map ? bundle.h2ContextMap : new Map();
                        taskFlowRankMap = bundle?.taskFlowRankMap instanceof Map ? bundle.taskFlowRankMap : new Map();
                        h2EnhanceLoaded = !!(needH2 && !deferH2Enhance);
                    } catch (e) {
                        if (e?.readFailure) throw e;
                        h2ContextMap = new Map();
                        taskFlowRankMap = new Map();
                        h2EnhanceLoaded = false;
                    }
                }
                if (!isTokenCurrent()) return;
                if (forceSyncFlowRank) {
                    __tmApplyEditorDocumentTaskOrderToFlowRankMap(taskFlowRankMap, editorOrderSnapshots, new Set(taskIds0));
                }
                const semanticTaskBuckets = new Map();

                // 3. 获取层级信息（不再依赖，改用前端递归计算）
                // const taskIds = res.tasks.map(t => t.id);
                // const hierarchyCache = await API.getTasksHierarchy(taskIds);

                // 4. 构建任务树
                // 将任务按文档分组
                const tasksByDoc = new Map();
                const normalizeDocDisplayNameCache = new Map();
                const normalizeCustomFieldDefs = __tmGetCustomFieldDefs();
                const normalizeCustomFieldDefMap = new Map(normalizeCustomFieldDefs
                    .map((field) => [String(field?.id || '').trim(), field])
                    .filter(([fieldId]) => !!fieldId));
                const visibleDateFallbackTaskIds = __tmBuildVisibleDateFallbackTaskIdSet();
                const queuedTaskFieldPatchMap = __tmBuildQueuedTaskFieldPatchMap({ statuses: ['queued', 'running'] });
                const queuedTaskDeleteSet = (typeof __tmBuildQueuedTaskDeleteSet === 'function')
                    ? __tmBuildQueuedTaskDeleteSet({ statuses: ['queued', 'running'] })
                    : new Set();
                const isQueuedOrPendingDeletedTaskId = (taskId) => {
                    const tid = String(taskId || '').trim();
                    if (!tid) return false;
                    if (queuedTaskDeleteSet.has(tid)) return true;
                    try {
                        return !!globalThis.__tmRuntimeState?.isPendingDeletedTaskId?.(tid);
                    } catch (e) {
                        return false;
                    }
                };
                const queuedTaskMoveMap = (typeof __tmBuildQueuedTaskMoveMap === 'function')
                    ? __tmBuildQueuedTaskMoveMap({ statuses: ['queued', 'running'] })
                    : new Map();
                const customStatusFallbackTaskIds = new Set(
                    Array.from(queuedTaskFieldPatchMap.entries())
                        .filter(([, patch]) => patch && typeof patch === 'object' && Object.prototype.hasOwnProperty.call(patch, 'customStatus'))
                        .map(([taskId]) => String(taskId || '').trim())
                        .filter(Boolean)
                );
                const normalizeTodayDateKey = __tmNormalizeDateOnly(new Date());
                const normalizeTaskOptions = {
                    docDisplayNameCache: normalizeDocDisplayNameCache,
                    docDisplayNameMode: String(__tmGetDocDisplayNameMode() || '').trim() || 'name',
                    customFieldDefs: normalizeCustomFieldDefs,
                    customFieldDefMap: normalizeCustomFieldDefMap,
                    visibleDateFallbackTaskIds,
                    customStatusFallbackTaskIds,
                    todayDateKey: normalizeTodayDateKey,
                };
                const recurringReconcileCandidateIds = [];
                let metaSeedDirty = false;
                // Mobile startup can visit hundreds of documents, including empty ones.
                // Share one 6 ms slice across batches and concurrent parent-link workers.
                const sliceNow = () => globalThis.performance?.now?.() ?? Date.now();
                let sliceStartedAt = sliceNow();
                let pendingYield = null;
                const yieldLoadSlice = () => {
                    if (pendingYield) return pendingYield;
                    const now = sliceNow();
                    if (now - sliceStartedAt < 6) return;
                    pendingYield = yieldToBrowser().then(() => {
                        sliceStartedAt = sliceNow();
                        pendingYield = null;
                    });
                    return pendingYield;
                };
                const normalizeTasks = Array.isArray(res.tasks) ? res.tasks : [];
                const normalizeChunkSize = Number(options?.taskNormalizeChunkSize || 16);
                const normalizeYieldEvery = loadBudget.enabled
                    ? Math.max(
                        8,
                        Math.min(
                            80,
                            Math.round(Number.isFinite(normalizeChunkSize) ? normalizeChunkSize : 16)
                        )
                    )
                    : 0;
                for (let taskIndex = 0; taskIndex < normalizeTasks.length; taskIndex += 1) {
                    if (normalizeYieldEvery > 0 && taskIndex > 0 && (taskIndex % normalizeYieldEvery) === 0) {
                        const pending = mobileManagerLoad ? yieldLoadSlice() : yieldToBrowser();
                        if (pending) await pending;
                        if (!isTokenCurrent()) return;
                    }
                    const task = normalizeTasks[taskIndex];
                    // 确保任务有root_id
                    if (!task.root_id) continue;
                    const taskId = String(task.id || '').trim();
                    if (taskId && isQueuedOrPendingDeletedTaskId(taskId)) continue;
                    const prevTask = state.flatTasks?.[String(task.id || '').trim()];
                    try {
                        const authoritativeCandidate = typeof __tmBuildAuthoritativeTaskConfirmationCandidate === 'function'
                            ? __tmBuildAuthoritativeTaskConfirmationCandidate(task, { previousTask: prevTask })
                            : null;
                        ['customFieldValues', '__customFieldRawValues', '__tmLoadedAllCustomFields', '__tmLoadedCustomFieldIds'].forEach((key) => {
                            if (authoritativeCandidate && Object.prototype.hasOwnProperty.call(authoritativeCandidate, key)) {
                                task[key] = authoritativeCandidate[key];
                            }
                        });
                    } catch (e) {}
                    const flowRank = Number(taskFlowRankMap.get(String(task.id || '').trim()));
                    __tmApplyResolvedFlowRankIfNeeded(task, flowRank);

                    // 解析任务状态
                    const parsed = API.parseTaskStatus(task.markdown);
                    const correctDone = parsed.done;
                    task.done = correctDone;
                    task.content = parsed.content;
                    const parsedMarker = __tmNormalizeTaskStatusMarker(parsed?.marker, '');
                    if (parsedMarker) {
                        task.taskMarker = parsedMarker;
                        task.task_marker = parsedMarker;
                    }

                    const queuedTaskFieldPatch = taskId ? queuedTaskFieldPatchMap.get(taskId) : null;
                    if (queuedTaskFieldPatch && typeof queuedTaskFieldPatch === 'object') {
                        __tmApplyQueuedTaskFieldPatchToTask(task, queuedTaskFieldPatch);
                    }
                    const queuedMovePatch = taskId && queuedTaskMoveMap instanceof Map ? queuedTaskMoveMap.get(taskId) : null;
                    if (queuedMovePatch && typeof queuedMovePatch === 'object') {
                        __tmApplyQueuedTaskMovePatchToTask(task, queuedMovePatch);
                    }

                    __tmMergeVisibleDateFieldsFromPrevTask(task, prevTask);
                    // A full read can briefly lag behind a just-committed repeat
                    // advance. Preserve all fields still owned by the local
                    // mutation watermark before collecting reconcile candidates.
                    try { __tmMergeLocalTaskPatchIntoTask(task); } catch (e) {}

                    // 标准化字段
                    const docName = task.docName || task.doc_name || __tmT("kernel.untitledDocument");
                    normalizeTaskFields(task, docName, normalizeTaskOptions);

                    const hasResolvedH2 = !!taskId && h2ContextMap.has(taskId);
                    const h2ctx = hasResolvedH2 ? h2ContextMap.get(taskId) : undefined;
                    if (hasResolvedH2) {
                        __tmApplyTaskHeadingContext(task, h2ctx);
                    } else if (!h2EnhanceLoaded && __tmTaskHasOwnHeadingContextFields(task)) {
                        __tmCopyTaskHeadingContext(task, task);
                    } else if (!h2EnhanceLoaded && prevTask && typeof prevTask === 'object') {
                        __tmCopyTaskHeadingContext(task, prevTask);
                    } else {
                        __tmApplyTaskHeadingContext(task, '');
                    }
                    const semanticContent = String(task.content || '').trim();
                    const semanticDocId = String(task.root_id || '').trim();
                    const semanticH2Id = String(task.h2Id || '').trim();
                    const semanticCreatedTs = __tmParseCreatedTs(task.created);
                    const semanticKey = `${semanticDocId}::${semanticH2Id}::${semanticContent}`;
                    const isPendingInserted = !!task.__tmPendingInserted;
                    if (semanticDocId && semanticContent) {
                        if (!semanticTaskBuckets.has(semanticKey)) semanticTaskBuckets.set(semanticKey, []);
                        const bucket = semanticTaskBuckets.get(semanticKey);
                        const duplicateLive = bucket.find((item) => {
                            if (!!item.isPending === isPendingInserted) return false;
                            const a = Number(item.createdTs) || 0;
                            const b = Number(semanticCreatedTs) || 0;
                            if (!a || !b) return false;
                            return Math.abs(a - b) <= 120000;
                        });
                        if (duplicateLive && isPendingInserted) {
                            try { globalThis.__tmTaskStore?.removePending?.(String(task.id || '').trim()); } catch (e) {}
                            continue;
                        }
                        if (duplicateLive && !isPendingInserted) {
                            const pendingDupId = String(duplicateLive.id || '').trim();
                            if (pendingDupId && nextFlatTasks[pendingDupId]) delete nextFlatTasks[pendingDupId];
                            if (pendingDupId) {
                                try { globalThis.__tmTaskStore?.removePending?.(pendingDupId); } catch (e) {}
                            }
                        }
                        bucket.push({
                            id: String(task.id || '').trim(),
                            createdTs: semanticCreatedTs,
                            isPending: isPendingInserted,
                        });
                    }

                    // 只缓存确实需要回退的元数据，避免为每个见过的任务创建空条目。
                    if (MetaStore.mergeFromTaskIfMissing(task, { save: false })) metaSeedDirty = true;

                    // 初始化层级（后续递归计算覆盖）
                    task.level = 0;

                    if (!tasksByDoc.has(task.root_id)) {
                        tasksByDoc.set(task.root_id, []);
                    }
                    tasksByDoc.get(task.root_id).push(task);
                    nextFlatTasks[task.id] = task;
                    const repeatHistory = Array.isArray(task.repeatHistory) ? task.repeatHistory : [];
                    if (repeatHistory.length > 0) {
                        repeatHistory.forEach((historyItem, historyIndex) => {
                            const virtualTask = __tmBuildRecurringInstanceTask(task, historyItem, historyIndex);
                            if (!virtualTask?.id) return;
                            if (!tasksByDoc.has(virtualTask.root_id)) tasksByDoc.set(virtualTask.root_id, []);
                            tasksByDoc.get(virtualTask.root_id).push(virtualTask);
                            nextFlatTasks[virtualTask.id] = virtualTask;
                        });
                    }
                    const repeatRule = (task.repeatRule && typeof task.repeatRule === 'object') ? task.repeatRule : null;
                    const nativeTaskDone = typeof __tmIsTaskNativeDone === 'function'
                        ? __tmIsTaskNativeDone(task)
                        : !!task.done;
                    const pendingNativeDoneReset = task?.repeatState?.pendingNativeDoneReset === true;
                    if (pendingNativeDoneReset || task?.repeatState?.lastCompletionId || task?.repeatState?.lastRestoredCompletionId) {
                        recurringReconcileCandidateIds.push(String(task.id || '').trim());
                    } else if (nativeTaskDone && repeatRule?.enabled && repeatRule.type !== 'none'
                        && !(queuedTaskFieldPatch && Object.prototype.hasOwnProperty.call(queuedTaskFieldPatch, 'done'))
                        && __tmNormalizeTaskCompleteAtValue(task?.taskCompleteAt || task?.task_complete_at || '')) {
                        recurringReconcileCandidateIds.push(String(task.id || '').trim());
                    }
                }
                if (metaSeedDirty) {
                    try { MetaStore.scheduleSave(); } catch (e) {}
                }
                if (abortSnapshotCacheVerifyIfContextChanged('after-normalize', {
                    taskCount: Array.isArray(res.tasks) ? res.tasks.length : 0,
                    docBucketCount: tasksByDoc.size,
                })) return;
                const rootTasksByDoc = new Map();
                const parentLinkResults = [];
                const resolveParentLinksSequentially = loadBudget.enabled;
                const sliceParentLinks = mobileManagerLoad || (isSwitchDocGroupLoad && !resolveParentLinksSequentially);
                const resolveDocParents = async (docId) => {
                    const rawTasks = tasksByDoc.get(docId) || [];
                    if (!rawTasks.length) return { docId, rootTasks: [] };
                    const parentLinkOptions = {
                        docId,
                        source: 'load-selected-documents',
                        yieldEvery: resolveParentLinksSequentially ? 16 : 64,
                        allowOldRelationshipFallback: true,
                    };
                    if (sliceParentLinks) {
                        parentLinkOptions.yieldToBrowser = yieldLoadSlice;
                        const pending = yieldLoadSlice();
                        if (pending) await pending;
                        if (!isTokenCurrent()) return { docId, rootTasks: [] };
                    }
                    if (Number.isFinite(parentLookupDepthOption)) {
                        parentLinkOptions.parentLookupDepth = Math.max(0, Math.round(parentLookupDepthOption));
                    }
                    try {
                        const resolved = await __tmResolveDocTaskParentLinks(rawTasks, parentLinkOptions);
                        return { docId, rootTasks: Array.isArray(resolved?.rootTasks) ? resolved.rootTasks : [] };
                    } catch (e) {
                        return { docId, rootTasks: rawTasks.slice() };
                    }
                };
                if (resolveParentLinksSequentially) {
                    for (let i = 0; i < allDocIds.length; i += 1) {
                        const docId = allDocIds[i];
                        if (i > 0 && !mobileManagerLoad) await yieldToBrowser();
                        if (!isTokenCurrent()) break;
                        parentLinkResults.push(await resolveDocParents(docId));
                    }
                } else {
                    const resolvedParentLinks = await __tmMapReadLimited(allDocIds, resolveDocParents, 3, isTokenCurrent);
                    parentLinkResults.push(...resolvedParentLinks);
                }
                if (!isTokenCurrent()) return;
                parentLinkResults.forEach((result) => {
                    rootTasksByDoc.set(result.docId, Array.isArray(result.rootTasks) ? result.rootTasks : []);
                });
                if (abortSnapshotCacheVerifyIfContextChanged('after-parent-link')) return;
                let siblingOrderRanks = new Map();
                const fastSwitchFirstPaint = false;
                const shouldSkipSiblingRank = fastSwitchFirstPaint || skipSiblingRankFirstPaint || forceSyncFlowRank || preserveExistingSiblingOrder;
                if (!shouldSkipSiblingRank && !perfTuning.disableSiblingRank) {
                    try {
                        siblingOrderRanks = await __tmResolveTaskSiblingOrderRanks(tasksByDoc, {
                            flowRankMap: taskFlowRankMap, isCurrent: isTokenCurrent,
                        });
                    } catch (e) {
                        siblingOrderRanks = new Map();
                    }
                } else {
                    siblingOrderRanks = new Map();
                }

                // 按文档顺序构建树
                if (!isTokenCurrent()) return;
                for (const docId of allDocIds) {
                    // 获取该文档的所有任务
                    const rawTasks = tasksByDoc.get(docId) || [];
                    const cachedDoc = __tmFindKnownDocById(state.allDocuments, docId);

                    // 获取文档名称
                    const cachedDocName = String(cachedDoc?.name || '').trim();
                    let docName = cachedDocName || __tmT("kernel.untitledDocument");
                    if (!cachedDocName && rawTasks.length > 0) {
                        docName = String(rawTasks[0].docName || rawTasks[0].doc_name || '').trim() || docName;
                    }
                    const docUpdated = String(cachedDoc?.updated || cachedDoc?.docUpdated || rawTasks?.[0]?.docUpdated || rawTasks?.[0]?.doc_updated || '').trim();
                    const rootTasks = Array.isArray(rootTasksByDoc.get(docId))
                        ? rootTasksByDoc.get(docId)
                        : [];

                    // 关键：前端递归计算层级（保证视图缩进正确）
                    const calcLevel = (tasks, level) => {
                        tasks.forEach(t => {
                            t.level = level;
                            if (t.children && t.children.length > 0) {
                                calcLevel(t.children, level + 1);
                            }
                        });
                    };
                    const existingDoc = preserveExistingSiblingOrder
                        ? state.taskTree.find((doc) => String(doc?.id || '').trim() === docId)
                        : null;
                    const preferResolvedFlowOrder = !preserveExistingSiblingOrder
                        && (forceSyncFlowRank || __tmShouldUseResolvedFlowRankForDoc(docId))
                        && rawTasks.some((task) => taskFlowRankMap.has(String(task?.id || '').trim()));
                    if (existingDoc?.tasks) __tmSortTaskTreeByExistingOrder(rootTasks, existingDoc.tasks, siblingOrderRanks);
                    else if (preferResolvedFlowOrder) __tmSortTaskTreeByDocFlow(rootTasks);
                    else __tmSortTaskTreeBySiblingRankMap(rootTasks, siblingOrderRanks);
                    calcLevel(rootTasks, 0);
                    __tmAssignDocSeqByTree(rootTasks, 0);
                    try { __tmMergeLocalTaskPatchIntoTaskTree([{ tasks: rootTasks }]); } catch (e) {}

                    // 添加到任务树
                    if (rawTasks.length > 0 || keepIds.has(docId) || otherBlockDocIdSet.has(docId) || (quickAddDocId && docId === quickAddDocId)) {
                         nextTaskTree.push({
                            id: docId,
                            name: docName,
                            alias: __tmNormalizeDocAliasValue(cachedDoc?.alias),
                            icon: __tmNormalizeDocIconValue(cachedDoc?.icon),
                            created: String(cachedDoc?.created || '').trim(),
                            updated: docUpdated,
                            docUpdated,
                            tasks: rootTasks
                        });
                    }
                }
                if (!isTokenCurrent() || (taskStoreReadToken && globalThis.__tmTaskStore?.isReadCurrent?.(taskStoreReadToken) !== true)) {
                    cancelReason = isTokenCurrent() ? 'task-store-changed-before-commit' : 'context-changed';
                    return false;
                }
                state.__tmLoadedDocIdsForTasks = allDocIds.slice();
                state.taskTree = __tmSortDocEntriesByPinned(
                    nextTaskTree || [],
                    String(SettingsStore.data.currentGroupId || 'all').trim() || 'all'
                );
                try {
                    __tmRememberDocSessionTaskEntries(nextTaskTree, {
                        docIds: allDocIds,
                    });
                } catch (e) {}
                globalThis.__tmTaskStore?.replaceFlat?.(nextFlatTasks, {
                    mergeOtherBlocks: true,
                    authoritative: true,
                    docIds: allDocIds,
                });
                if (!loadBudget.enabled) {
                    const resolvedScopeMeta = (state.__tmLastDocGroupScopeLoad && typeof state.__tmLastDocGroupScopeLoad === 'object')
                        ? state.__tmLastDocGroupScopeLoad
                        : null;
                    const resolvedScopeFresh = String(resolvedScopeMeta?.groupId || '').trim() === currentGroupId
                        && String(resolvedScopeMeta?.source || '').trim() === 'fresh';
                    state.__tmGlobalWhiteboardAuthoritativeScope = {
                        complete: resolvedScopeFresh && limitReachedDocIds.length === 0,
                        groupId: currentGroupId,
                        docIds: (Array.isArray(allDocIds) ? allDocIds : []).map((id) => String(id || '').trim()).filter(Boolean).sort(),
                        at: Date.now(),
                    };
                }
                try {
                    const activeDocId = String(state.activeDocId || 'all').trim() || 'all';
                    if (activeDocId
                        && activeDocId !== 'all'
                        && !__tmIsOtherBlockTabId(activeDocId)
                        && !__tmIsDocTabCustomGroupActiveId(activeDocId)) {
                        const validDocIds = new Set((Array.isArray(state.taskTree) ? state.taskTree : [])
                            .map((doc) => String(doc?.id || '').trim())
                            .filter(Boolean));
                        if (!validDocIds.has(activeDocId) && !__tmShortcuts.context()) state.activeDocId = 'all';
                    }
                } catch (e) {}
                try { recalcStats(); } catch (e) {}

                let visibleDateHydrateChanged = false;
                let visibleDateHydrateFailed = false;
                try {
                    const hydrateSourceTasks = Object.values(state.flatTasks || {}).filter((task) => task && typeof task === 'object');
                    const requireVisibleDateBeforeFirstRender = isSwitchDocGroupLoad
                        && stabilizeSwitchGroupView
                        && viewNeedsCompleteVisibleDateAttrs();
                    const deferChecklistVisibleDateHydrate = isSwitchDocGroupLoad
                        && !skipRender
                        && !requireVisibleDateBeforeFirstRender
                        && (runtimeState?.isViewMode?.('checklist') ?? (String(state.viewMode || '').trim() === 'checklist'));
                    if (requireVisibleDateBeforeFirstRender) {
                        const hydrateMeta = await __tmHydrateChecklistVisibleDateAttrs(hydrateSourceTasks, {
                            reason: 'load-selected-before-stable-first-render',
                            force: true,
                        });
                        visibleDateHydrateChanged = !!hydrateMeta?.changed;
                    } else if (deferChecklistVisibleDateHydrate) {
                        __tmScheduleIdleTask(async () => {
                            try {
                                if (!isTokenCurrent()) return;
                                const hydrateMeta = await __tmHydrateChecklistVisibleDateAttrs(hydrateSourceTasks, {
                                    reason: 'load-selected-after-first-render',
                                });
                                if (!hydrateMeta?.changed || !isTokenCurrent()) return;
                                if (stabilizeSwitchGroupView) {
                                    return;
                                }
                                if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                                const deferredModal = getActiveModal();
                                if (!skipRender && deferredModal) {
                                    if (!__tmRerenderCurrentViewInPlace(deferredModal)) renderLoadedState();
                                }
                            } catch (e) {}
                        }, 320);
                    } else {
                        const hydrateMeta = await __tmHydrateChecklistVisibleDateAttrs(hydrateSourceTasks, {
                            reason: 'load-selected-before-filter',
                        });
                        visibleDateHydrateChanged = !!hydrateMeta?.changed;
                    }
                } catch (e) {
                    visibleDateHydrateFailed = true;
                }

                if (!isTokenCurrent()) return false;
                prepareSwitchGroupFirstPaintWindow();
                let filterRemapped = false;
                let filterSkippedForVerifyContextChange = false;
                let filterRemapSkipReason = '';
                if (snapshotCacheVerifyBefore) {
                    let remapSkipReason = '';
                    try {
                        const currentGroupIdForVerify = String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
                        const currentTaskSignature = buildVerifyTaskSignature(state.flatTasks);
                        const currentDocSignature = buildVerifyDocSignature();
                        if (visibleDateHydrateFailed) remapSkipReason = 'visible-date-hydrate-failed';
                        else if (visibleDateHydrateChanged) remapSkipReason = 'visible-date-changed';
                        else if (currentGroupIdForVerify !== snapshotCacheVerifyBefore.groupId) remapSkipReason = 'group-changed';
                        else if ((String(state.activeDocId || 'all').trim() || 'all') !== snapshotCacheVerifyBefore.activeDocId) remapSkipReason = 'active-doc-changed';
                        else if (getCurrentViewMode('') !== snapshotCacheVerifyBefore.viewMode) remapSkipReason = 'view-mode-changed';
                        else if (String(state.currentRule || '').trim() !== snapshotCacheVerifyBefore.currentRule) remapSkipReason = 'rule-changed';
                        else if (String(state.searchKeyword || '').trim() !== snapshotCacheVerifyBefore.searchKeyword) remapSkipReason = 'search-changed';
                        else if (__tmGetTaskSearchFields().join(',') !== snapshotCacheVerifyBefore.searchFields) remapSkipReason = 'search-fields-changed';
                        else if ((globalThis.__tmProjectVisibility?.getRevision() || 0) !== snapshotCacheVerifyBefore.projectVisibilityRevision) remapSkipReason = 'project-visibility-changed';
                        else if ((state.showCompletedTasks === true ? 1 : 0) !== snapshotCacheVerifyBefore.showCompletedTasks) remapSkipReason = 'completed-toggle-changed';
                        else if ((SettingsStore?.data?.completedTasksTodayOnly === true ? 1 : 0) !== snapshotCacheVerifyBefore.completedTasksTodayOnly) remapSkipReason = 'completed-today-only-changed';
                        else if ((SettingsStore?.data?.completedTasksInlineInGroups === true ? 1 : 0) !== snapshotCacheVerifyBefore.completedTasksInlineInGroups) remapSkipReason = 'completed-inline-groups-changed';
                        else if ((state.docTabsArchiveMode === true ? 1 : 0) !== snapshotCacheVerifyBefore.docTabsArchiveMode) remapSkipReason = 'archive-mode-changed';
                        else if ((state.groupByDocName === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByDocName) remapSkipReason = 'group-doc-changed';
                        else if ((state.groupByTaskName === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByTaskName) remapSkipReason = 'group-task-changed';
                        else if ((state.groupByTime === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByTime) remapSkipReason = 'group-time-changed';
                        else if ((state.quadrantEnabled === true ? 1 : 0) !== snapshotCacheVerifyBefore.quadrantEnabled) remapSkipReason = 'quadrant-changed';
                        else if (!currentTaskSignature || currentTaskSignature !== snapshotCacheVerifyBefore.taskSignature) remapSkipReason = 'task-signature-changed';
                        else if (!currentDocSignature || currentDocSignature !== snapshotCacheVerifyBefore.docSignature) remapSkipReason = 'doc-signature-changed';
                        if (!remapSkipReason) {
                            const nextTasks = [];
                            const taskMap = state.flatTasks || {};
                            const prevIds = Array.isArray(snapshotCacheVerifyBefore.filteredTaskIds)
                                ? snapshotCacheVerifyBefore.filteredTaskIds
                                : [];
                            for (let i = 0; i < prevIds.length; i += 1) {
                                const id = String(prevIds[i] || '').trim();
                                const task = id ? taskMap[id] : null;
                                if (!task) {
                                    remapSkipReason = 'filtered-task-missing';
                                    break;
                                }
                                nextTasks.push(task);
                            }
                            if (!remapSkipReason) {
                                state.filteredTasks = nextTasks;
                                state.filteredDocIdsForTabs = (Array.isArray(snapshotCacheVerifyBefore.filteredDocIdsForTabs)
                                    ? snapshotCacheVerifyBefore.filteredDocIdsForTabs
                                    : []).slice();
                                state.listRenderSignature = String(snapshotCacheVerifyBefore.listRenderSignature || '');
                                filterRemapped = true;
                            }
                        }
                    } catch (e) {
                        remapSkipReason = 'exception';
                    }
                    if (!filterRemapped) {
                        filterRemapSkipReason = remapSkipReason || 'unknown';
                        const verifyContextChangedSkipReasons = {
                            'group-changed': true,
                            'active-doc-changed': true,
                            'view-mode-changed': true,
                            'rule-changed': true,
                            'search-changed': true,
                            'project-visibility-changed': true,
                            'completed-toggle-changed': true,
                            'archive-mode-changed': true,
                            'group-doc-changed': true,
                            'group-task-changed': true,
                            'group-time-changed': true,
                            'quadrant-changed': true,
                        };
                        if (isSnapshotCacheVerifyLoad && verifyContextChangedSkipReasons[filterRemapSkipReason]) {
                            filterSkippedForVerifyContextChange = true;
                            state.__tmLastCacheVerifyContextChanged = {
                                at: Date.now(),
                                source: sourceLabel,
                                reason: filterRemapSkipReason,
                                groupId: snapshotCacheVerifyBefore.groupId,
                                currentGroupId: String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all',
                            };
                        }
                    }
                }
                if (!filterRemapped && !filterSkippedForVerifyContextChange) {
                    if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                }
                if (isSwitchDocGroupLoad) {
                    prepareSwitchGroupFirstPaintWindow();
                } else if (loadBudget.enabled) {
                    __tmResetViewRenderWindow(
                        getCurrentViewMode(''),
                        Array.isArray(state.filteredTasks) ? state.filteredTasks.length : 0
                    );
                }
                state.deferredListCustomFieldIds = getCurrentViewMode('') === 'list'
                    ? bulkCustomFieldPlan.deferredListFieldIds.slice()
                    : [];
                const deferredListCustomFieldFieldCount = state.deferredListCustomFieldIds.length;
                let visibleFieldsReady = false;
                if (deferredListCustomFieldFieldCount > 0 && stabilizeSwitchGroupView) {
                    try {
                        const hydrated = await __tmHydrateVisibleListCustomFields(state.deferredListCustomFieldIds, {
                            limit: Math.max(Number(state.listRenderLimit) || switchGroupRenderCap, __tmGetActiveListTaskRenderLimit()),
                            customFieldDefs: normalizeCustomFieldDefs,
                            isCurrent: isTokenCurrent,
                        });
                        visibleFieldsReady = hydrated?.queryComplete === true && hydrated.taskCount > 0;
                    } catch (e) {}
                    if (!isTokenCurrent()) return false;
                }
                const deferredListCustomFieldDeferred = deferredListCustomFieldFieldCount > 0 && !stabilizeSwitchGroupView
                    ? (() => {
                        try {
                            return __tmScheduleDeferredVisibleListCustomFieldHydration({
                                delayMs: 180,
                                reason: 'initial-list-custom-fields',
                                customFieldDefs: normalizeCustomFieldDefs,
                            }) ? 1 : 0;
                        } catch (e) {
                            return 0;
                        }
                    })()
                    : 0;
                if (!visibleFieldsReady && deferredListCustomFieldDeferred === 0 && deferredListCustomFieldFieldCount > 0) {
                    try {
                        await __tmHydrateVisibleListCustomFields(state.deferredListCustomFieldIds, {
                            customFieldDefs: normalizeCustomFieldDefs,
                            isCurrent: isTokenCurrent,
                        });
                    } catch (e) {
                    }
                }
                if (isSwitchDocGroupLoad) {
                    try {
                        const whiteboardSnapshotTasks = Object.values(state.flatTasks || {});
                        const switchGroupToken = token;
                        __tmScheduleIdleTask(async () => {
                            try {
                                if (!(runtimeState?.isCurrentOpenToken?.(switchGroupToken) ?? switchGroupToken === (Number(state.openToken) || 0))) return;
                                if (String(SettingsStore?.data?.currentGroupId || 'all').trim() !== currentGroupId) return;
                            } catch (e) {}
                            try {
                                __tmUpsertWhiteboardTaskSnapshots(whiteboardSnapshotTasks, { persist: WhiteboardStore.loaded === true });
                            } catch (e) {}
                            try {
                                if (!(runtimeState?.isCurrentOpenToken?.(switchGroupToken) ?? switchGroupToken === (Number(state.openToken) || 0))) return;
                                if (String(SettingsStore?.data?.currentGroupId || 'all').trim() !== currentGroupId) return;
                                await __tmReconcileRecurringTasksOnLoad(recurringReconcileCandidateIds, {
                                    todayKey: __tmNormalizeDateOnly(new Date()),
                                });
                            } catch (e) {}
                        }, 120);
                    } catch (e) {}
                } else {
                    try {
                        await __tmReconcileRecurringTasksOnLoad(recurringReconcileCandidateIds, {
                            todayKey: __tmNormalizeDateOnly(new Date()),
                        });
                    } catch (e) {}
                }

                if (!isTokenCurrent()) return false;
                const activeModal = getActiveModal();
                if (!activeModal) finishBoardProjection();
                if (!skipRender && activeModal && isTokenCurrent()) {
                    try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                    // A background full-load (for example the cache/index
                    // warm-up in the All tab) only fills in authoritative
                    // rows. Keep the mounted list and reconcile it in place;
                    // rebuilding the shell here can replay a stale document3
                    // scroll anchor after the user has moved back to doc2.
                    const shouldPatchCurrentView = !forceShellRender
                        && !ownsBoardShell()
                        && !loadBudget.enabled
                        && String(sourceLabel || '').indexOf(':full') !== -1
                        && typeof __tmRerenderCurrentViewInPlace === 'function';
                    const patchedCurrentView = shouldPatchCurrentView
                        ? !!__tmRerenderCurrentViewInPlace(activeModal)
                        : false;
                    if (!patchedCurrentView) renderLoadedState();
                }
                if (loadBudget.enabled) {
                    scheduleFullLoadAfterFastFirstPaint('query-first-paint');
                }
                scheduleDeferredPostLoadWork();
                if (deferH2Enhance && taskIds0.length > 0) {
                    const deferredTaskIds = taskIds0.slice();
                    Promise.resolve().then(async () => {
                        if (!isTokenCurrent()) return;
                        let h2Map = new Map();
                        try {
                            const bundle = await API.fetchTaskEnhanceBundle(deferredTaskIds, {
                                taskDocMap: taskDocMap0,
                                needH2: deferH2Enhance,
                                needFlow: false,
                                isCurrent: isTokenCurrent,
                            });
                            h2Map = bundle?.h2ContextMap instanceof Map ? bundle.h2ContextMap : new Map();
                        } catch (e) {
                            h2Map = new Map();
                        }
                        if (!isTokenCurrent()) return;
                        let changed = false;
                        deferredTaskIds.forEach((id) => {
                            const tid = String(id || '').trim();
                            if (!tid) return;
                            const task = globalThis.__tmRuntimeState?.getFlatTaskById?.(tid) || state.flatTasks?.[tid];
                            if (!task) return;
                            const h2ctx = h2Map.get(tid);
                            const nextH2 = h2ctx && typeof h2ctx === 'object' ? String(h2ctx.content || '').trim() : String(h2ctx || '').trim();
                            const nextH2Id = h2ctx && typeof h2ctx === 'object' ? String(h2ctx.id || '').trim() : '';
                            const nextH2Path = h2ctx && typeof h2ctx === 'object' ? String(h2ctx.path || '').trim() : '';
                            const nextH2Sort = h2ctx && typeof h2ctx === 'object' ? Number(h2ctx.sort) : Number.NaN;
                            const nextH2Created = h2ctx && typeof h2ctx === 'object' ? String(h2ctx.created || '').trim() : '';
                            const nextH2Rank = h2ctx && typeof h2ctx === 'object' ? Number(h2ctx.rank) : Number.NaN;
                            if (String(task.h2 || '').trim() !== nextH2
                                || String(task.h2Id || '').trim() !== nextH2Id
                                || String(task.h2Path || '').trim() !== nextH2Path
                                || Number(task.h2Sort) !== nextH2Sort
                                || String(task.h2Created || '').trim() !== nextH2Created
                                || Number(task.h2Rank) !== nextH2Rank) {
                                task.h2 = nextH2;
                                task.h2Id = nextH2Id;
                                task.h2Path = nextH2Path;
                                task.h2Sort = nextH2Sort;
                                task.h2Created = nextH2Created;
                                task.h2Rank = nextH2Rank;
                                changed = true;
                            }
                        });
                        if (!changed || !isTokenCurrent()) return;
                        if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                        const deferredModal = getActiveModal();
                        if (!skipRender && deferredModal && isTokenCurrent()) {
                            if (!__tmRerenderCurrentViewInPlace(deferredModal)) renderLoadedState();
                        }
                    }).catch(() => null);
                }
                if (forceFreshTasks && !loadBudget.enabled) {
                    state.__tmCacheFirstPaintNeedsVerify = false;
                    state.__tmCacheFirstPaintVerifyGroupId = '';
                    state.__tmLastCacheVerifyAt = Date.now();
                }
                if (!loadBudget.enabled && state.__tmCacheFirstPaintNeedsVerify && state.__tmCacheFirstPaintVerifyGroupId !== currentGroupId) {
                    state.__tmCacheFirstPaintNeedsVerify = false;
                    state.__tmCacheFirstPaintVerifyGroupId = '';
                }
                if (!skipStorageWrites && !loadBudget.enabled && (!skipRender || (forceFreshTasks && !filterRemapped && !filterSkippedForVerifyContextChange))) {
                    try {
                        globalThis.__tmTaskSnapshotService?.schedulePersist?.({
                            docIds: allDocIds,
                            groupId: currentGroupId,
                            queryLimit: effectiveQueryLimit,
                            forceFullLoadBudget: false,
                            taskCountMap: taskCountMapMeta?.map,
                        });
                    } catch (e) {}
                }
                if (!loadBudget.enabled) {
                    try {
                        __tmRememberGroupSessionTaskState({
                            docIds: allDocIds,
                            groupId: currentGroupId,
                            viewMode: getCurrentViewMode('list'),
                            customFieldIds: bulkCustomFieldPlan.bulkFieldIds,
                            source: sourceLabel,
                        });
                    } catch (e) {}
                    if (!skipStorageWrites) {
                        try {
                            __tmSchedulePersistTaskIndex({
                                docIds: allDocIds,
                                queryLimit: effectiveQueryLimit,
                                taskCountMap: taskCountMapMeta?.map,
                                delayMs: 500,
                            });
                        } catch (e) {}
                    }
                }

            }
        } catch (e) {
            console.error('[加载] 获取任务失败:', e);
            hint(__tmT("task.failedToLoadTasks"), 'error');
            return false;
        }
        } catch (e) {
            try { console.error('[加载] 获取任务失败:', e); } catch (e2) {}
            try { hint(__tmT("task.failedToLoadTasks"), 'error'); } catch (e3) {}
            return false;
        } finally {
            clearInlineLoadingWatchdog();
            clearInlineLoadingForCurrentToken();
            const tokenCurrent = isTokenCurrent();
            if (tokenCurrent && cancelReason?.startsWith('task-store-changed-')) {
                try { options?.onStoreChanged?.(); } catch (e) {}
            }
            // Failure: remove this load's skeleton, never project a previous set's task tree.
            if (ownsBoardShell()) {
                state.__tmCustomBoardLoading = false;
                state.__tmCustomBoardLoadingToken = 0;
                try { if (getActiveModal()) render(); } catch (e) {}
            }
        }
    }
