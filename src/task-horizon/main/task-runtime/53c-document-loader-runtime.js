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

    function __tmFilterDeletedTaskDocIds(docIds = []) {
        const normalized = __tmNormalizeDocGroupLoaderIds(docIds);
        const deleted = typeof __tmDeletedTaskDocIds !== 'undefined' && __tmDeletedTaskDocIds instanceof Set
            ? __tmDeletedTaskDocIds
            : null;
        return deleted?.size ? normalized.filter(id => !deleted.has(id)) : normalized;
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
        const otherBlockRefs = groupId === 'all' || opts.includeOtherBlocks === false ? [] : __tmNormalizeOtherBlockRefs(__tmGetOtherBlockRefsByGroup(groupId));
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
        const out = __tmFilterDeletedTaskDocIds(ids);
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
        const entry = (__tmResolvedDocIdsCacheMap instanceof Map && __tmResolvedDocIdsCacheMap.get(ctx.memoryKey))
            || (__tmResolvedDocIdsCache?.key === ctx.memoryKey && __tmResolvedDocIdsCache);
        if (entry && Array.isArray(entry.ids) && now - Number(entry.t || 0) < ttlMs) {
            if (entry.source === 'persisted') {
                if (ctx.skipPersistedScope) return null;
                if (ctx.opts?.scopeProof) ctx.opts.scopeProof.stale = true;
            }
            return __tmFilterDeletedTaskDocIds(entry.ids);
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
        try { rows = await API.getOtherBlocksByIds(refs.map((item) => item.id), { strictScope: !!ctx.opts?.strictScope }); } catch (e) {
            if (ctx.opts?.completeScope || ctx.opts?.strictScope) throw e;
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
        const filterDeleted = (ids = []) => {
            const normalized = [];
            const seen = new Set();
            (Array.isArray(ids) ? ids : []).forEach((id0) => {
                const id = String(id0 || '').trim();
                if (id && !seen.has(id)) {
                    seen.add(id);
                    normalized.push(id);
                }
            });
            const deleted = typeof __tmDeletedTaskDocIds !== 'undefined' && __tmDeletedTaskDocIds instanceof Set
                ? __tmDeletedTaskDocIds
                : null;
            return deleted?.size ? normalized.filter(id => !deleted.has(id)) : normalized;
        };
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
        return filterDeleted(filtered);
    }

    function __tmScheduleDocGroupScopeVerification(ctx, options, cachedIds, reason = 'doc-scope-cache-corrected') {
        if (!ctx.verifyCachedScope) return false;
        try {
            const opts = (options && typeof options === 'object') ? options : {};
            const cached = Array.isArray(cachedIds) ? cachedIds.slice() : [];
            const generation = state.__tmDocumentLoadGeneration;
            const superseded = () => state.__tmBoardSnapshotPreview || generation !== state.__tmDocumentLoadGeneration;
            __tmScheduleIdleTask(() => {
                if (superseded()) return;
                resolveDocIdsFromGroups({
                    ...opts,
                    groupId: ctx.groupId,
                    forceRefreshScope: false,
                    skipPersistedScope: true,
                    skipResolvedDocIdsCache: true,
                    verifyCachedScope: false,
                    preferFastScope: false,
                }).then((freshIds) => {
                    if (superseded()) return;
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
                return __tmFilterDeletedTaskDocIds(Array.isArray(pendingIds) ? pendingIds : []);
            }
        }
        if (!ctx.forceRefreshScope && !ctx.skipPersistedScope) {
            try {
                if (typeof __tmLoadDocScopeCacheStore === 'function') await __tmLoadDocScopeCacheStore();
            } catch (e) {}
            const scopeCache = __tmGetCachedDocScope(ctx.scopeKey);
            if (scopeCache && Array.isArray(scopeCache.docIds) && scopeCache.docIds.length > 0) {
                if (opts.scopeProof) opts.scopeProof.stale = true;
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

    // Read-only consumers must not overwrite the active view's scope metadata
    // or inherit its quick-first-paint limits, date windows or persisted scope.
    async function __tmResolveCompleteTaskDocIds(groupId, includeQuickAddDoc = true, includeOtherBlocks = true) {
        return __tmResolveDocGroupFreshIds(__tmBuildDocGroupLoaderContext({
            groupId, includeQuickAddDoc, completeScope: true, includeOtherBlocks,
        }));
    }

    async function __tmResolveCompleteTaskGroupScopes(groups, includeOtherBlocks = true) {
        return Promise.all(groups.filter(group => String(group?.id || '').trim()).map(async group => {
            const gid = String(group.id).trim();
            return { group, gid, ids: await __tmResolveCompleteTaskDocIds(gid, false, includeOtherBlocks) };
        }));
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
            // Packed snapshots may omit empty structured fields. Normalize only
            // visible comparisons; raw SQL receipts stay exact.
            if (options.raw !== true && value === '') {
                if (field === 'customFieldValues' || field === 'attachmentMeta') return {};
                if (field === 'attachments') return [];
            }
            if (value && typeof value === 'object') {
                const stable = __tmStableSettingsJsonValue(value);
                // Snapshots rebuild a default anchor for disabled rules. Only the
                // board comparison may omit it; keep the live rule and SQL receipt intact.
                if (field === 'repeatRule' && options.ignoreDisabledRepeatAnchor && options.raw !== true
                    && stable.enabled === false && stable.type === 'none') stable.anchorDate = undefined;
                return stable;
            }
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
                rows.push(Object.values(buildVerifyTaskRow(task, id)).join('\u0001'));
            });
            return JSON.stringify(rows);
        } catch (e) {
            return '';
        }
    }

    function buildVerifyTaskRow(task, id, options) {
        const childIds = (Array.isArray(task.children) ? task.children : [])
            .map((item) => String(item?.id || item?.blockId || '').trim())
            .filter(Boolean)
            .join(',');
        return {
            id,
            blockId: String(task.blockId || '').trim(),
            content: String(task.content || task.markdown || task.text || '').trim(),
            done: (typeof __tmIsTaskDoneEffective === 'function' ? __tmIsTaskDoneEffective(task) : task.done === true) ? 1 : 0,
            pinned: task.pinned ? 1 : 0,
            startDate: String(task.startDate || task.start_date || '').trim(),
            completionTime: String(task.completionTime || task.completion_time || task.taskCompleteAt || '').trim(),
            customTime: String(task.customTime || task.custom_time || '').trim(),
            taskCompleteAt: String(task.taskCompleteAt || task.task_complete_at || '').trim(),
            created: String(task.created || '').trim(),
            updated: options?.compareUpdated === false ? '' : String(task.updated || task.updatedAt || '').trim(),
            root_id: String(task.root_id || task.docId || '').trim(),
            docName: String(task.docName || '').trim(),
            parentTaskId: String(task.parentTaskId || '').trim(),
            h2: String(task.h2 || '').trim(),
            h2Id: String(task.h2Id || '').trim(),
            remark: String(task.remark || '').trim(),
            duration: String(task.duration || '').trim(),
            priority: String(task.priority || '').trim(),
            customStatus: String(task.customStatus || task.status || '').trim(),
            customFields: String(task.customFields ? JSON.stringify(task.customFields) : '').trim(),
            fieldSignature: buildVerifyTaskFieldSignature(task, options),
            level: Number.isFinite(Number(task.level)) ? Number(task.level) : '',
            docSeq: Number.isFinite(Number(task.docSeq)) ? Number(task.docSeq) : '',
            children: childIds,
        };
    }

    function __tmBuildComboBoardPreviewDocOrder(saved, groupIds, docIds) {
        const key = __tmGetDocTabOrderSettingsKey();
        const matched = saved?.key === key;
        const byGroup = __tmSelectTaskSnapshotDocTabOrders(matched ? saved.byGroup : null, groupIds, docIds);
        const memory = state.__tmDocTabOrderKey === key ? state.__tmDocTabOrderByGroup : null;
        const missing = groupIds.filter(id => !memory?.[id]?.length && !byGroup[id]?.length);
        const groups = Object.keys(byGroup).length;
        const unresolvedGroupIds = [];
        // Older checkpoints and coalesced saves may lack tab order. Sort the
        // snapshot documents in their own scopes, not the current filtered tabs.
        if (missing.length) {
            const scopes = Object.values(state.__tmCustomBoardSequenceScopesByBoard || {}).flat();
            for (const id of missing) {
                // For explicit-document boards an 'all' sequence only lists
                // ungrouped documents. The tab order covers the whole scope.
                const members = new Set(id === 'all' ? docIds : scopes
                    .filter(scope => scope.kind === 'docGroup' && scope.boardKey === id)
                    .flatMap(scope => scope.docIds));
                const docs = state.taskTree.filter(doc => members.has(doc.id));
                if (docs.length) {
                    byGroup[id] = __tmSortDocEntriesForTabs(docs, id, { cachedOnly: true }).map(doc => doc.id);
                    unresolvedGroupIds.push(id);
                }
            }
        }
        return { key, byGroup, authoritative: unresolvedGroupIds.length === 0, unresolvedGroupIds };
    }

    // Authoritative tab order is loaded independently of task freshness. A
    // snapshot can have perfectly current tasks while its document groups were
    // ordered from a legacy, incomplete checkpoint.
    async function __tmRefreshBoardDocTabOrderForVerification(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (String(state?.viewMode || '').trim() !== 'comboBoard'
            || typeof __tmResolveCurrentGroupAllDocEntries !== 'function'
            || typeof __tmGetCurrentCustomBoardDocTabOrderGroupIds !== 'function') {
            return { changed: false, updated: false, groupIds: [] };
        }
        const isCurrent = typeof opts.isCurrent === 'function' ? opts.isCurrent : () => true;
        const currentGroupId = String(opts.groupId || SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
        const groupIds = __tmGetCurrentCustomBoardDocTabOrderGroupIds({ groupId: currentGroupId });
        if (!groupIds.length) return { changed: false, updated: false, groupIds };
        const entries = await Promise.all(groupIds.map(async (groupId) => {
            try {
                const list = await __tmResolveCurrentGroupAllDocEntries({ groupId, includeCurrent: true });
                return { groupId, entries: Array.isArray(list) ? list : null };
            } catch (e) {
                return { groupId, entries: null };
            }
        }));
        if (!isCurrent()) return { changed: false, updated: false, groupIds, stale: true };
        const key = __tmGetDocTabOrderSettingsKey();
        if (!key) return { changed: false, updated: false, groupIds };
        const previousKey = state.__tmDocTabOrderKey;
        const before = new Map(groupIds.map((groupId) => {
            let order = null;
            try {
                if (typeof __tmGetKanbanDocTabOrderForGroup === 'function') {
                    order = __tmGetKanbanDocTabOrderForGroup(groupId, currentGroupId);
                }
            } catch (e) {}
            if (!Array.isArray(order) && previousKey === key) {
                order = state.__tmDocTabOrderByGroup?.[groupId];
            }
            return [groupId, JSON.stringify(Array.isArray(order) ? order : [])];
        }));
        const next = previousKey === key && state.__tmDocTabOrderByGroup
            && typeof state.__tmDocTabOrderByGroup === 'object'
            ? { ...state.__tmDocTabOrderByGroup } : {};
        let applied = false;
        for (const entry of entries) {
            if (!Array.isArray(entry.entries) || !entry.entries.length) continue;
            const ids = Array.from(new Set(entry.entries
                .map((doc) => String(doc?.id || doc || '').trim()).filter(Boolean)));
            if (!ids.length) continue;
            next[entry.groupId] = ids;
            applied = true;
        }
        if (!applied) return { changed: false, updated: false, groupIds };
        const changed = groupIds.some((groupId) => JSON.stringify(next[groupId] || []) !== before.get(groupId));
        state.__tmDocTabOrderByGroup = next;
        state.__tmDocTabOrderKey = key;
        if (changed) {
            try {
                if (typeof __tmInvalidateFilteredTaskDerivedStateCache === 'function') {
                    __tmInvalidateFilteredTaskDerivedStateCache();
                }
                __tmRecomputeTaskProjection({ reason: 'doc-tab-order-verify' });
            } catch (e) {}
        }
        return { changed, updated: changed || previousKey !== key, groupIds };
    }

    function __tmGetComboBoardRefreshDocOrders() {
        const groupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        let docsInOrder, docOrderById;
        // Compare relative order only for documents with tasks in each
        // document-grouped column, using the same comparator as the renderer.
        return (state.customBoardProjection || []).map(column => {
            if (__tmNormalizeCustomBoardGroupMode(column?.groupMode) !== 'doc') return [];
            const { groupedRootTasks } = __tmSplitCustomBoardRoots(column.tasks || [], 'doc');
            const docs = Array.from(new Set(groupedRootTasks.map(task =>
                String(task?.root_id || task?.docId || '').trim() || '__unknown__')));
            if (docs.length <= 1) return docs;
            docsInOrder ||= __tmGetKanbanOrderedDocTabIds(groupId);
            docOrderById ||= __tmBuildKanbanDocOrderIndex();
            return docs.sort(__tmCreateCustomBoardDocGroupComparator(column, groupId, docsInOrder, docOrderById));
        });
    }

    function __tmCaptureBoardRefreshView(modal) {
        const mode = state.viewMode;
        const listLike = mode === 'list' || mode === 'checklist';
        if ((!listLike && !['kanban', 'comboBoard'].includes(mode)) || modal?.dataset.tmRenderMode !== mode
            || modal.hasAttribute('data-tm-view-switch-pending') || state.homepageOpen || state.attachmentLibraryOpen
            || modal.querySelector('[data-tm-board-loading]')) return null;
        const bodySelector = mode === 'checklist' ? '.tm-body--checklist .tm-checklist-scroll'
            : mode === 'list' ? '.tm-body--list #tmTaskTable tbody' : '.tm-body--kanban .tm-kanban';
        const body = modal.querySelector(bodySelector);
        if (!body) return null;
        // A view switch can mount a new window before its cached projection signature is rebuilt.
        const rowViewSignature = listLike ? __tmBuildCurrentViewDomRenderSignature(mode, { useMountedWindow: true }) : '';
        if (listLike && !rowViewSignature) return null;
        const taskIds = tasks => (tasks || []).map(task => task.id);
        const docStateCache = new Map();
        const kanban = state.__tmBoardSnapshotPreview?.kanban;
        return {
            scopeKey: __tmBuildTaskSnapshotScopeKey(state.__tmLoadedDocIdsForTasks, SettingsStore.data.currentGroupId),
            columns: mode === 'comboBoard'
                ? new Map((state.customBoardProjection || []).map(column => ['custom:' + column.id, { tasks: column.tasks }]))
                : (mode === 'kanban' && kanban && kanban.flat === state.flatTasks && kanban.filtered === state.filteredTasks ? kanban.columns : null),
            modal, mode, rowBody: listLike ? body : null, flat: state.flatTasks, job: state.__tmProgressiveViewRender,
            docOrders: mode === 'comboBoard' ? __tmGetComboBoardRefreshDocOrders() : [],
            shell: {
                context: __tmGetViewSwitchWindowContextKey(mode),
                'doc-order': mode !== 'comboBoard' ? JSON.stringify(state.__tmDocTabOrderByGroup || {}) : '',
                'doc-tabs': mode !== 'comboBoard' ? JSON.stringify((state.taskTree || []).map(doc => [doc.id, doc.name || '', doc.alias || '',
                    doc.icon || '', doc.created || '', __tmGetDocTaskStateForTabs(doc, docStateCache)])) : '',
                'filtered-tabs': JSON.stringify(state.filteredDocIdsForTabs || []),
                'other-block-tab': mode !== 'comboBoard' && (state.otherBlocks || []).length > 0,
                'row-view': rowViewSignature,
                'board-config': mode === 'comboBoard' ? JSON.stringify((state.customBoardProjection || []).map(({ tasks, ...column }) => column)) : '',
            },
            order: mode === 'comboBoard'
                ? (state.customBoardProjection || []).map(column => JSON.stringify(taskIds(column.tasks)))
                : [JSON.stringify(taskIds(state.filteredTasks))],
        };
    }

    function __tmPatchSnapshotCustomFieldRows(after, changedIds) {
        const selector = after.mode === 'list' ? 'tr[data-id]' : '.tm-checklist-item[data-id]';
        const dirty = new Set(changedIds);
        for (const node of after.rowBody.querySelectorAll(selector)) {
            const id = node.dataset.id;
            if (!dirty.has(id)) continue;
            __tmUpdateTaskCustomFieldsInDOM(node, after.flat[id]);
            __tmUpdateTaskScoreInDOM(node, after.flat[id]);
        }
        // In-place hydration may already have removed a cleared key from both copies.
        for (const id of dirty) __tmRefreshVisibleTaskDetailForTask(id, { patch: { customFieldValues: true } });
    }

    function __tmConfirmBoardRefreshView(before, modal, changedFieldTaskIds) {
        const reject = () => '';
        if (!before) return reject('preview-not-mounted');
        if (before.modal !== modal) return reject('modal-changed');
        const after = __tmCaptureBoardRefreshView(modal);
        if (!after || after.mode !== before.mode || after.rowBody !== before.rowBody) return reject('view-changed');
        if (before.scopeKey !== after.scopeKey) return reject('preview-scope-changed');
        const shellChange = Object.keys(before.shell).find(key => before.shell[key] !== after.shell[key]);
        if (shellChange) return reject('shell-' + shellChange);
        // Task edits can add/remove a document group. Leave that to the
        // column patch; also target any column whose shared groups reordered.
        const targetColumns = new Set();
        const columnKey = index => 'custom:' + String(state.customBoardProjection[index]?.id || '').trim();
        before.docOrders.forEach((previous, index) => {
            const next = after.docOrders[index];
            if (previous.length < 2 || next.length < 2) return;
            const positions = new Map(next.map((id, i) => [id, i]));
            let last = -1;
            for (const id of previous) {
                const position = positions.get(id);
                if (position === undefined) continue;
                if (position < last) {
                    targetColumns.add(columnKey(index));
                    return;
                }
                last = position;
            }
        });
        const schema = globalThis.__tmTaskFieldSchema;
        const listLike = !!after.rowBody;
        // docSeq already has a numeric slot in buildVerifyTaskRow. Don't count it
        // a second time inside the opaque card field signature.
        const fields = schema.getFields().filter(field => listLike || field !== 'docSeq');
        // A SQL update stamp is not card content. Rows can display that stamp.
        const fieldOptions = { compareUpdated: listLike, ignoreDisabledRepeatAnchor: true,
            fields, structuredFields: schema.getGroup('structured'), readKeys: fields.map(field => schema.getReadKeys(field)) };
        const changedIds = [], parentIds = new Set();
        let fieldSampleTasks = 0, removedTasks = 0;
        let customOnlyRows = 0, sequenceOnly = 0;
        let rowKeys, scoreOptions;
        const row = (task, id) => Object.assign(buildVerifyTaskRow(task, id, fieldOptions), {
            markdown: String(task.markdown || '').trim(),
            priorityScore: task.priorityScore ?? null,
            sourceTaskId: task.sourceTaskId || task.recurringSourceTaskId || '',
            headingLevel: task.headingLevel || task.heading_level || '',
            h2Path: task.h2Path || '',
            h2Sort: Number.isFinite(Number(task.h2Sort)) ? Number(task.h2Sort) : '',
            h2Created: task.h2Created || '',
            h2Rank: Number.isFinite(Number(task.h2Rank)) ? Number(task.h2Rank) : '',
        });
        const scan = (id, oldTask, task) => {
            if (task && task === oldTask) {
                // Hydration updates every mounted copy in place, including before.flat.
                if (!changedFieldTaskIds?.has(id)) return;
                if (listLike) customOnlyRows++;
            } else if (task && oldTask) {
                const previous = row(oldTask, id), next = row(task, id);
                // Query clones omit derived scores. Compare the displayed score to a fresh
                // calculation, not to a cache miss. Never recompute the mounted side.
                if (Number.isFinite(previous.priorityScore) && next.priorityScore === null) {
                    scoreOptions ||= { nowTs: Date.now(), timeInfoMemo: new Map() };
                    next.priorityScore = __tmComputePriorityScore(task, scoreOptions);
                }
                rowKeys ||= Object.keys(previous);
                if (rowKeys.every(key => previous[key] === next[key])) return;
                // Inserting a block can renumber the rest of the document. Sequence is
                // placement, not card content. Compare actual lane order below instead.
                if (!listLike && before.columns && previous.docSeq !== next.docSeq
                    && rowKeys.every(key => key === 'docSeq' || previous[key] === next[key])) {
                    sequenceOnly++;
                    return;
                }
                // Inspect only a bounded sample of changed pairs when deciding whether
                // a list refresh only changed custom fields.
                if (listLike && fieldSampleTasks < 32) {
                    fieldSampleTasks++;
                    const diffs = new Set(rowKeys.filter(key => key !== 'fieldSignature' && previous[key] !== next[key]));
                    if (previous.fieldSignature !== next.fieldSignature) {
                        const oldFields = JSON.parse(previous.fieldSignature), newFields = JSON.parse(next.fieldSignature);
                        fields.forEach((name, i) => {
                            if (oldFields[i] === newFields[i]
                                || JSON.stringify(oldFields[i]) === JSON.stringify(newFields[i])) return;
                            diffs.add(name);
                        });
                    }
                    if (diffs.size === 1 && diffs.has('customFieldValues')) customOnlyRows++;
                }
            } else if (!task) removedTasks++;
            changedIds.push(id);
            let parent = oldTask?.parentTaskId || oldTask?.parent_task_id;
            while (parent && !parentIds.has(parent)) {
                parentIds.add(parent);
                const ancestor = before.flat[parent];
                parent = ancestor?.parentTaskId || ancestor?.parent_task_id;
            }
        };
        const oldIds = Object.keys(before.flat);
        const nextIds = Object.keys(after.flat);
        for (const id of oldIds) scan(id, before.flat[id], after.flat[id]);
        for (const id of nextIds) if (!before.flat[id]) scan(id, null, after.flat[id]);
        if (listLike && changedIds.length) {
            // Every changed pair must be checked, not just a representative sample.
            // Never patch past the comparison bound or across a placement change.
            if (customOnlyRows !== changedIds.length || before.order[0] !== after.order[0]
                || state.quadrantEnabled || state.searchKeyword || globalThis.__tmIsViewDomCommitBlocked?.(after.mode)) return reject('rows-changed');
            __tmPatchSnapshotCustomFieldRows(after, changedIds);
        }
        let patchIds = changedIds;
        let removed;
        if (!listLike && removedTasks && before.columns) {
            // Only the same-scope verification can prove removal. Reconcile every
            // former occurrence and progress counter, including deferred columns.
            removed = new Set(changedIds.filter(id => !after.flat[id]));
            const affected = task => removed.has(task.id);
            for (const [key, column] of before.columns) {
                if (!column.tasks?.some(affected) && !column.progress?.some(affected)) continue;
                targetColumns.add(key);
            }
            patchIds = changedIds.filter(id => !removed.has(id));
            if (!patchIds.length && !targetColumns.size && parentIds.size) patchIds = Array.from(parentIds);
        }
        // Even when the filtered IDs are unchanged, document flow and progress
        // (which includes hidden tasks) may have changed within a column.
        let previousColumns = after.mode === 'kanban' && (patchIds.length || sequenceOnly) ? before.columns : null;
        for (const [index, order] of before.order.entries()) {
            if (order === after.order[index]) continue;
            if (removed && JSON.stringify(JSON.parse(order).filter(id => !removed.has(id))) === after.order[index]) continue;
            if (after.mode === 'comboBoard') targetColumns.add(columnKey(index));
            else if (after.mode === 'kanban' && before.columns) previousColumns = before.columns;
            else return reject('task-order-changed');
        }
        if (listLike || (!patchIds.length && !targetColumns.size && !previousColumns)) {
            // Keep the loaded window while accepting the new store/projection revision.
            const job = before.job;
            if (job?.status === 'active' && job === state.__tmProgressiveViewRender && job.mode === after.mode) {
                Object.assign(job, __tmGetViewWindowRevisionToken(), { tasksRef: state.filteredTasks });
                if (listLike) job.preparedBatch = null;
                else __tmScheduleKanbanProgressiveViewportCheck(job, 0);
            }
            return listLike && changedIds.length ? 'rows' : 'unchanged';
        }
        const patched = __tmTryRefreshKanbanColumns(modal, patchIds, {
            parentTaskIds: Array.from(parentIds), columnKeys: Array.from(targetColumns),
            previousColumns, preserveWindow: true, reason: 'board-snapshot-refresh',
        });
        return patched ? 'columns' : reject('column-patch-rejected');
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
    function __tmStartBoardSnapshotPreview({ pendingGroup = false } = {}) {
        const preview = { failed: false, pendingGroup, fieldReadKey: globalThis.__tmTaskStore?.fieldReadKey?.(), refresh() {
            if (state.__tmBoardSnapshotPreview !== preview || !state.modal?.isConnected) return;
            // Never verify the previous group's tree under the next group's ID.
            if (preview.pendingGroup && !preview.failed) return;
            return loadSelectedDocuments({ source: 'board-snapshot-refresh', lightweightPreviewVerify: !preview.pendingGroup });
        } };
        state.__tmBoardSnapshotPreview = preview;
        return preview;
    }

    // Only these views consume the complete physical task scope. Calendar
    // windows and whiteboard scopes have their own coverage rules.
    function __tmSupportsDocSessionRead(mode) {
        return mode === 'kanban' || mode === 'comboBoard' || __tmIsListLikeViewMode(mode);
    }

    // A preview is shared by regular views. If the view changes while a small
    // repair is running, discard that attempt and verify again in the new view;
    // only real read failures should fall back to a full-scope load.
    async function __tmVerifyPreviewScopeWithViewRetry(options = {}) {
        const opts = options && typeof options === 'object' ? options : {};
        const maxAttempts = Math.max(1, Math.min(8, Math.round(Number(opts.maxAttempts) || 4)));
        let freshness = opts.freshness || null;
        let readToken = opts.readToken || null;
        let verified = null;
        let attempts = 0;
        let repairedDuringRetry = false;
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
            attempts = attempt + 1;
            verified = await opts.verify({ freshness, readToken });
            if (verified?.changed === true) repairedDuringRetry = true;
            if (verified?.complete || verified?.reason !== 'view-changed'
                || typeof opts.canContinue !== 'function' || !opts.canContinue() || attempt === maxAttempts - 1) break;
            await new Promise(resolve => setTimeout(resolve, 0));
            if (!opts.canContinue()) return { verified: null, attempts, cancelled: true };
            readToken = typeof opts.captureRead === 'function' ? opts.captureRead() : null;
            freshness = await opts.probe();
            if (!opts.canContinue()) return { verified: null, attempts, cancelled: true };
            if (freshness?.readFailure || !freshness || freshness.status === 'unknown') {
                verified = null;
                break;
            }
        }
        if (verified?.complete && repairedDuringRetry && !verified.changed) {
            verified = { ...verified, changed: true };
        }
        return { verified, attempts };
    }

    async function loadSelectedDocuments(options = {}) {
        let cancelReason;
        __tmApplyCompletedVisibilityToRuntime();
        const runtimeState = globalThis.__tmRuntimeState;
        const token = runtimeState?.getOpenToken?.() ?? (Number(state.openToken) || 0);
        const getActiveModal = () => runtimeState?.getModal?.() || state.modal;
        const getCurrentViewMode = (fallback = '') => runtimeState?.getViewMode?.(fallback) || String(state.viewMode || '').trim() || String(fallback || '').trim();
        const skipRender = !!(options && options.skipRender);
        const backgroundBlocked = () => skipRender && (state.__tmBoardSnapshotPreview || __tmIsBoardScopePending())
            && getActiveModal()?.isConnected;
        if (backgroundBlocked()) return false;
        // A background read may follow a foreground load but must never supersede it.
        if (!skipRender) state.__tmDocumentLoadGeneration = (Number(state.__tmDocumentLoadGeneration) || 0) + 1;
        const generation = state.__tmDocumentLoadGeneration;
        if (!skipRender) {
            // Owner of the latest foreground load. A view switch uses this to
            // decide whether the new view needs a fresh replacement load.
            state.__tmActiveDocumentLoad = { generation, openToken: token, viewMode: getCurrentViewMode('') };
        }
        const startedOnBoard = getCurrentViewMode('') === 'comboBoard';
        const customBoardLoad = !skipRender && startedOnBoard;
        const boardId = () => String(SettingsStore.data.activeCustomBoardSetId || '').trim();
        const group = () => String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        let loadGroup = SettingsStore.loaded ? group() : null;
        let loadBoard = SettingsStore.loaded ? boardId() : null;
        const isTokenCurrent = () => (runtimeState?.isCurrentOpenToken?.(token) ?? (token === (Number(state.openToken) || 0)))
            && state.__tmDocumentLoadGeneration === generation
            && !backgroundBlocked()
            && (loadGroup === null || group() === loadGroup)
            && (getCurrentViewMode('') === 'comboBoard') === startedOnBoard
            && (!startedOnBoard || loadBoard === null || boardId() === loadBoard)
            && (!options?.isCurrent || options.isCurrent());
        if (customBoardLoad && (state.__tmCustomBoardLoading || !state.customBoardProjection?.length)) {
            state.__tmCustomBoardLoading = true;
            state.__tmCustomBoardLoadingToken = token;
        }
        const skipStorageWrites = !!(options && options.skipStorageWrites === true)
            || globalThis.__tmSuppressStorageWrites === true;
        const deferProjection = !!(options && options.deferProjection === true);
        const activeBoardPreview = !skipRender && (state.__tmBoardSnapshotPreview ?? null);
        const showInlineLoading = !skipRender && (activeBoardPreview || options?.showInlineLoading !== false);
        const preferFastFirstPaint = !!(options && options.preferFastFirstPaint);
        const skipSnapshotFirstPaint = !!(options && options.skipSnapshotFirstPaint === true);
        const snapshotFirstPaintCachedOnly = !!(options && options.snapshotFirstPaintCachedOnly === true);
        const taskIndexFirstPaintCachedOnly = !!(options && options.taskIndexFirstPaintCachedOnly === true);
        const skipTaskIndexFirstPaint = !!(options && options.skipTaskIndexFirstPaint === true);
        // Cold startup still requires live rows if a complete index proof fails.
        const verifyColdIndex = options?.verifyColdIndex === true;
        const skipSessionRestoreFirstPaint = !!(options && options.skipSessionRestoreFirstPaint === true);
        const skipDocSessionRestoreFirstPaint = !!(options && options.skipDocSessionRestoreFirstPaint === true);
        const forceFastFirstPaintBudget = !!(options && options.forceFastFirstPaintBudget === true);
        if (activeBoardPreview) activeBoardPreview.failed = false;
        const lightweightPreviewVerify = !!activeBoardPreview && options?.lightweightPreviewVerify === true;
        const switchingPreviewGroup = activeBoardPreview?.pendingGroup && options?.source === 'switch-doc-group';
        // If lightweight verification or the new group's index misses, the remaining
        // path must read live rows before releasing the write barrier.
        const forceFreshTasks = !!activeBoardPreview || verifyColdIndex || options?.forceFreshTasks === true;
        const markScopeVerified = () => {
            state.__tmCacheFirstPaintNeedsVerify = false;
            state.__tmCacheFirstPaintVerifyGroupId = '';
            state.__tmLastCacheVerifyAt = Date.now();
        };
        const finishBoardSnapshotRefresh = () => {
            if (!activeBoardPreview || state.__tmBoardSnapshotPreview !== activeBoardPreview || !isTokenCurrent()) return;
            markScopeVerified();
            state.__tmCustomBoardScopedOrder = activeBoardPreview.docTabOrder || null;
            state.__tmBoardSnapshotPreview = null;
            globalThis.__tmScheduleDateRollupReconcile?.();
            if (getCurrentViewMode() === 'comboBoard') __tmRememberCurrentCustomBoardProjectionCache();
        };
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
        const waitForDocScopeResolve = !activeBoardPreview && options?.waitForDocScopeResolve === true;
        const retryEmptyDocScope = !activeBoardPreview && options?.retryEmptyDocScope === true;
        const skipFullLoadAfterFastFirstPaint = !!(options && options.skipFullLoadAfterFastFirstPaint === true);
        const skipTaskIndexWarmup = !!(options && options.skipTaskIndexWarmup === true);
        const skipSiblingRankFirstPaint = !!(options && options.skipSiblingRankFirstPaint === true);
        let coldTargetLoadingShellShown = false;
        const parentLookupDepthOption = Object.prototype.hasOwnProperty.call(options || {}, 'parentLookupDepth')
            ? Number(options.parentLookupDepth)
            : Number.NaN;
        const perfTuning = __tmGetPerfTuningOptions();
        const sourceLabel = String(options?.source || 'direct').trim() || 'direct';
        const isManagerOpenSource = sourceLabel === 'openManager'
            || sourceLabel === 'mobile-startup-auto-open'
            || sourceLabel === 'openManager-watchdog-retry';
        const runtimeMobile = isManagerOpenSource || sourceLabel === 'board-snapshot-refresh'
            ? (globalThis.__tmRuntimeHost?.getInfo?.()?.runtimeMobileClient ?? __tmIsRuntimeMobileClient()) : false;
        const mobileManagerLoad = (isManagerOpenSource || sourceLabel === 'board-snapshot-refresh') && runtimeMobile;
        const loadSync = !skipRender ? __tmCaptureLoadSync() : null;
        const afterSync = options?.retriedAfterSync === true;
        const canRetrySync = () => !afterSync && !!loadSync?.overlapped();
        let readStage = 'settings';
        const compareBoardPreview = !!activeBoardPreview && !activeBoardPreview.pendingGroup && sourceLabel === 'board-snapshot-refresh';
        let previewViewBefore = null;
        if (compareBoardPreview) {
            try { previewViewBefore = __tmCaptureBoardRefreshView(getActiveModal()); } catch (e) {}
        }
        const previewTree = compareBoardPreview ? state.taskTree : null;
        const previewFlat = compareBoardPreview ? state.flatTasks : null;
        const rememberPreviewViewSwitch = () => {
            // Only compare against a view that actually mounted the same preview,
            // never one rendered after the authoritative store was replaced.
            if (!isTokenCurrent() || state.__tmBoardSnapshotPreview !== activeBoardPreview
                || state.taskTree !== previewTree || state.flatTasks !== previewFlat) return;
            try {
                const view = __tmCaptureBoardRefreshView(getActiveModal());
                if (!view) return;
                previewViewBefore = view;
            } catch (e) {}
        };
        const previewViewMode = getCurrentViewMode();
        // A scope switch may replace the preview with a matching snapshot, but
        // only a verified complete read can remove the write barrier.
        const snapshotPreviewModes = new Set(['list', 'checklist', 'timeline', 'kanban', 'comboBoard', 'calendar', 'whiteboard']);
        const boardSnapshotFirstPaint = options?.boardSnapshotFirstPaint === true && !skipRender
            && !forceFullLoadBudget && !state.isRefreshing && !state.homepageOpen && !state.attachmentLibraryOpen
            && snapshotPreviewModes.has(previewViewMode);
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
        const commitLoadedState = () => {
            if (!isTokenCurrent()) return;
            if (finishBoardProjection()) {
                const modal = getActiveModal();
                let patched = false;
                try {
                    if (!forceShellRender && !isSwitchDocGroupLoad && !state.homepageOpen && !state.attachmentLibraryOpen
                        && (sourceLabel === 'custom-board-change' || sourceLabel === 'custom-board-view-switch')
                        && modal?.isConnected && modal.getAttribute('data-tm-render-mode') === 'comboBoard'
                        && !__tmIsBoardScopePending() && modal.querySelector('.tm-body--custom-board-loading')
                        && !modal.querySelector('.tm-task-detail-inline-popover,.tm-checklist-sheet--open,.tm-rule-stats')
                        && !globalThis.__tmIsViewDomCommitBlocked?.('comboBoard')) {
                        patched = !!__tmRerenderCurrentViewInPlace(modal);
                    }
                } catch (e) {}
                if (patched) return true;
            }
            const job = prepareProgressiveRenderForCurrentView();
            if (isSwitchDocGroupLoad) {
                __tmRenderPreservingCalendarSideDock();
                return;
            }
            const modal = getActiveModal();
            const mode = getCurrentViewMode('');
            if (!forceShellRender && sourceLabel === 'custom-board-view-switch' && __tmIsBoardScopePending()
                && modal?.dataset?.tmViewSwitchPending === mode && modal.classList.contains('tm-modal--mobile')
                && __tmTrySwitchViewBodyInPlace(modal.dataset.tmRenderMode, mode)) {
                // The modal survives this commit: release the outgoing-scope gate,
                // not the snapshot write barrier which belongs to live verification.
                __tmClearViewSwitchPendingShell(modal);
                if (job) __tmScheduleProgressiveViewRender(mode, job);
                return true;
            }
            // A live refresh replaces a visible snapshot preview. Keep that
            // preview mounted until the new shell is complete instead of
            // briefly exposing a blank white frame during the swap.
            const retainShell = (__tmIsBoardScopePending() || afterSync || loadSync?.syncing
                || sourceLabel === 'shortcut' || !!state.__tmBoardSnapshotPreview) && !!modal?.isConnected;
            renderDocumentShell(retainShell);
        };
        const renderDocumentShell = (retainShell) => {
            const previousShell = state.__tmPreserveShellDuringViewSwitchRender === true;
            if (retainShell) state.__tmPreserveShellDuringViewSwitchRender = true;
            try { render(); } finally {
                if (retainShell) state.__tmPreserveShellDuringViewSwitchRender = previousShell;
            }
        };
        const renderLoadedState = () => {
            readStage = null;
            if (isTokenCurrent()) commitLoadedState();
        };
        // A strict lookup belongs to this load only. Don't expand the same sources
        // a second time after paint unless settings, owner or sync have changed.
        let changedPreviewScope = null;
        const previewScopeKey = () => __tmVerifiedIndexReadKey(group());
        const applyScopeOrder = (docIds) => {
            // Compare the actual rows, not just the canonical IDs in a V5 record.
            const byId = new Map(state.taskTree.map(doc => [doc.id, doc]));
            const ordered = __tmSortDocEntriesByPinned(docIds.map(id => byId.get(id)).filter(Boolean), group());
            if (docIds.some((id, i) => id !== state.__tmLoadedDocIdsForTasks[i])) {
                state.__tmLoadedDocIdsForTasks = docIds.slice();
                if (activeBoardPreview?.docTabOrder) activeBoardPreview.docTabOrder.scope = state.__tmLoadedDocIdsForTasks;
            }
            if (ordered.every((doc, i) => doc === state.taskTree[i])) return false;
            state.taskTree = ordered;
            return true;
        };
        const runLightweightPreviewVerify = async () => {
            const fallback = () => null;
            const fieldsCurrent = () => activeBoardPreview.fieldReadKey === globalThis.__tmTaskStore?.fieldReadKey?.();
            if (!fieldsCurrent()) return fallback(activeBoardPreview.fieldReadKey == null ? 'field-key-missing' : 'field-key-mismatch');
            const loadedScope = __tmNormalizeDocScopeDocIds(state.__tmLoadedDocIdsForTasks);
            if (!loadedScope.length) return fallback('empty-scope');
            if (typeof __tmProbeCurrentGroupTaskFreshness !== 'function'
                || typeof __tmVerifyCachedTaskScope !== 'function') return fallback('verifier-unavailable');
            if (!isTokenCurrent()) return false;
            // Block freshness cannot discover documents omitted by an old scope.
            // Verify after paint, under the new generation and the same write barrier.
            let projectionScope = null;
            if (activeBoardPreview.verifyScope) {
                const key = previewScopeKey();
                const strict = { forceRefreshScope: true, skipPersistedScope: true, skipResolvedDocIdsCache: true,
                    verifyCachedScope: false, strictScope: true, preferFastScope: false };
                const resolved = startedOnBoard
                    ? await __tmResolveCustomBoardSetDocumentScopes(__tmGetActiveCustomBoardSet(), strict)
                    : { docIds: await resolveDocIdsFromGroups(strict) };
                if (!isTokenCurrent()) return false;
                if (key !== previewScopeKey() || loadSync.overlapped()) return fallback('scope-invalidated');
                // Snapshots store sorted IDs, whereas the loader returns traversal order.
                // A different order or column assignment changes the projection, not coverage.
                const previous = new Set(loadedScope);
                let added = 0;
                for (const id of resolved.docIds) if (!previous.delete(id)) added++;
                const removed = previous.size;
                const matches = !added && !removed;
                if (!matches) {
                    changedPreviewScope = { key, resolved };
                    return fallback('scope-mismatch');
                }
                projectionScope = { key, resolved };
            }
            const freshnessRead = globalThis.__tmTaskStore?.captureRead?.(loadedScope) || null;
            const freshness = await __tmProbeCurrentGroupTaskFreshness({
                docIds: loadedScope,
                taskTree: state.taskTree,
            });
            if (!isTokenCurrent()) return false;
            if (!fieldsCurrent()) return fallback('field-key-changed');
            if (freshness?.readFailure) return fallback('freshness-read-failed');
            if (!freshness || freshness.status === 'unknown') return fallback('freshness-unavailable');
            const verification = await __tmVerifyPreviewScopeWithViewRetry({
                freshness, readToken: freshnessRead,
                verify: ({ freshness: nextFreshness, readToken: nextReadToken }) => __tmVerifyCachedTaskScope({
                    freshness: nextFreshness, readToken: nextReadToken,
                    deferredGroup: activeBoardPreview.deferredGroup,
                    source: 'board-snapshot-refresh', isCurrent: isTokenCurrent,
                }),
                probe: () => __tmProbeCurrentGroupTaskFreshness({ docIds: loadedScope, taskTree: state.taskTree }),
                captureRead: () => globalThis.__tmTaskStore?.captureRead?.(loadedScope) || null,
                canContinue: () => isTokenCurrent() && state.__tmBoardSnapshotPreview === activeBoardPreview,
            });
            const { verified } = verification;
            if (verification.cancelled) return false;
            if (!isTokenCurrent()) return false;
            if (!verified?.complete) return fallback(fieldsCurrent() ? 'verify-incomplete' : 'field-key-changed');
            const activeModal = getActiveModal();
            if (!activeModal?.isConnected) return false;
            let projectionChanged = false;
            if (projectionScope) {
                const { key, resolved } = projectionScope;
                if (key !== previewScopeKey() || loadSync.overlapped()) return fallback('scope-invalidated');
                const columnsChanged = startedOnBoard && !__tmCustomBoardScopeMapsMatch({ docIds: loadedScope,
                    boardDocIds: state.__tmCustomBoardSourceDocIdsByBoard,
                    boardSequenceScopes: state.__tmCustomBoardSequenceScopesByBoard }, resolved);
                const orderChanged = applyScopeOrder(resolved.docIds);
                if (columnsChanged) {
                    state.__tmCustomBoardSourceDocIdsByBoard = resolved.boardDocIds;
                    state.__tmCustomBoardSequenceScopesByBoard = resolved.boardSequenceScopes;
                }
                projectionChanged = orderChanged || columnsChanged;
            }
            let docOrderRefresh = { changed: false, updated: false, groupIds: [] };
            if (getCurrentViewMode('') === 'comboBoard') {
                try {
                    docOrderRefresh = await __tmRefreshBoardDocTabOrderForVerification({ isCurrent: isTokenCurrent });
                } catch (e) {
                    docOrderRefresh = { changed: false, updated: false, groupIds: [] };
                }
                if (!isTokenCurrent()) return false;
            }
            if (activeBoardPreview.previewFlat && state.flatTasks === activeBoardPreview.previewFlat) {
                // The initial group preview did not replace the confirmed task base.
                __tmReplaceFlatTasksThroughTaskStore(state.flatTasks, { authoritative: true });
            }
            if (projectionChanged && !docOrderRefresh.changed) {
                __tmInvalidateFilteredTaskDerivedStateCache();
                __tmRecomputeTaskProjection({ reason: 'preview-scope-order' });
            }
            const previewChanged = projectionChanged || !!verified.changed || !!docOrderRefresh.changed;
            const persistBoardSnapshot = () => {
                if (!isTokenCurrent() || !docOrderRefresh.groupIds?.length) return false;
                try {
                    return __tmSchedulePersistTaskSnapshot({
                        docIds: state.__tmLoadedDocIdsForTasks,
                        groupId: String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all',
                        source: 'board-snapshot-refresh', queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                        delayMs: 420, docTabOrderGroupIds: docOrderRefresh.groupIds,
                    });
                } catch (e) { return false; }
            };
            if (!previewChanged) {
                finishBoardSnapshotRefresh();
                // Checkpoint requests are blocked while a preview is read-only. Only reuse
                // the original repair/count proof if verification didn't change the tree.
                if (activeBoardPreview.groupCheckpoint) {
                    try { __tmSchedulePersistTaskSnapshot(activeBoardPreview.groupCheckpoint); } catch (e) {}
                }
                persistBoardSnapshot();
                return true;
            }
            try { recalcStats(); } catch (e) {}
            let boardRefresh = '';
            if (compareBoardPreview) {
                try { boardRefresh = __tmConfirmBoardRefreshView(previewViewBefore, activeModal, verified.changedFieldTaskIds); }
                catch (e) {}
            }
            if (!boardRefresh) renderLoadedState('live');
            finishBoardSnapshotRefresh();
            if (verified.checkpoint && isTokenCurrent()) {
                try { __tmSchedulePersistTaskSnapshot(verified.checkpoint); } catch (e) {}
            }
            persistBoardSnapshot();
            return true;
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
                groupByHeadingName: !!state.groupByHeadingName,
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
                if ((state.groupByDocName === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByDocName || !!state.groupByHeadingName !== snapshotCacheVerifyBefore.groupByHeadingName) return 'group-doc-changed';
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
                        persistVerifiedIndex: true, preview: activeBoardPreview,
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
                    indexCheckpoint: meta.indexCheckpoint,
                    isCurrent: meta.indexReload || meta.indexCheckpoint ? isTokenCurrent : undefined,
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
                if (__tmSnapshotWarmSyncing()) {
                    armInlineLoadingWatchdog();
                    return;
                }
                clearInlineLoadingForCurrentToken();
                if (afterSync || !isManagerOpenSource || __tmHasTaskDataReadyForUi()) return;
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
                    styleKind: activeBoardPreview ? 'topbar' : options?.loadingStyleKind,
                    delayMs: activeBoardPreview ? 0 : Number(options?.loadingDelayMs),
                });
                if (!activeBoardPreview) armInlineLoadingWatchdog();
            } catch (e) {}
        }
        const showColdTargetLoadingShell = () => {
            if (coldTargetLoadingShellShown || skipRender || activeBoardPreview
                || options?.showTargetLoadingShell !== true || !isTokenCurrent()) return false;
            const modal = getActiveModal();
            if (!modal?.isConnected) return false;
            coldTargetLoadingShellShown = true;
            try {
                // The snapshot and index misses mean this is a cold group read.
                // Put the target view on screen now with its own skeleton instead
                // of leaving the previous group mounted until the SQL read ends.
                __tmSetInlineLoading(true, { token, styleKind: 'skeleton', delayMs: 0 });
                renderDocumentShell(true);
                return true;
            } catch (e) {
                return false;
            }
        };
        const readDocuments = async () => {
        if (compareBoardPreview && !startedOnBoard) activeBoardPreview.rememberViewSwitch = rememberPreviewViewSwitch;
        if (lightweightPreviewVerify) {
            const handled = await runLightweightPreviewVerify();
            if (handled !== null) return handled;
            if (!isTokenCurrent()) return false;
            // Fall through to the strict read under the same token, spinner and log.
        }
        // 加载设置（包括文档ID列表）
        await __tmReadViewSettings();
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
        // Only the destination's complete, verified document set can replace an
        // outgoing preview. An explicit refresh or sync retry always reads live.
        const resolvedPreview = changedPreviewScope && changedPreviewScope.key === previewScopeKey()
            && !loadSync.overlapped() ? changedPreviewScope.resolved : null;
        const comboDestination = customBoardMode && (isManagerOpenSource || sourceLabel === 'shortcut-combo-board'
            || sourceLabel === 'custom-board-change' || sourceLabel === 'custom-board-view-switch');
        const reuseDestination = customBoardMode
            ? !skipSnapshotFirstPaint && comboDestination
            : stabilizeSwitchGroupView || (isManagerOpenSource && !skipSnapshotFirstPaint)
                || sourceLabel === 'shortcut' || sourceLabel === 'custom-board-view-switch';
        const reuseGroupDocs = !skipRender && !currentOtherBlockRefs.length && state.activeDocId === 'all'
            && (reuseDestination || verifyColdIndex || !!resolvedPreview)
            && __tmSupportsDocSessionRead(getCurrentViewMode('list'));
        // The snapshot file is shared across scopes. On a cold open, start the
        // locked read now, but select and validate the record only after scope resolution.
        if (boardSnapshotFirstPaint || (sourceLabel === 'openManager' && preferFastFirstPaint && !skipSnapshotFirstPaint
            && !skipRender && !forceFullLoadBudget && !forceFreshTasks && !state.isRefreshing
            && !__tmGroupSessionTaskCache.size && !__tmDocSessionTaskCache.size)) {
            globalThis.__tmTaskSnapshotService?.warm?.(0);
        }
        readStage = 'scope';
        const strictPreviewRefresh = !boardSnapshotFirstPaint && (!!activeBoardPreview || options?.strictScope === true);
        const resolveScopeOptions = {
            scopeProof: boardSnapshotFirstPaint ? { stale: false } : null,
            forceRefreshScope: strictPreviewRefresh || !!state.isRefreshing || options?.forceRefreshScope === true,
            skipPersistedScope: strictPreviewRefresh || isSwitchDocGroupLoad || options?.skipPersistedScope === true,
            skipResolvedDocIdsCache: strictPreviewRefresh || options?.skipResolvedDocIdsCache === true,
            strictScope: strictPreviewRefresh || afterSync || !!loadSync?.overlapped(),
            verifyCachedScope: !isSwitchDocGroupLoad && !activeBoardPreview,
            preferFastScope: !isSwitchDocGroupLoad && !!preferFastFirstPaint && (!forceFreshTasks || boardSnapshotFirstPaint) && !state.isRefreshing,
        };
        // A persisted scope can seed a read-only preview, not a writable session.
        // Its owner verifies on hit or retries strictly on miss; no idle race.
        if (reuseGroupDocs) {
            if (verifyColdIndex) resolveScopeOptions.strictScope = true;
            resolveScopeOptions.verifyCachedScope = false;
            if (!boardSnapshotFirstPaint) resolveScopeOptions.skipPersistedScope = true;
        }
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
        const loadDocTabOrderEntries = () => customBoardMode && typeof __tmResolveCurrentGroupAllDocEntries === 'function'
            ? Promise.all(docTabOrderGroupIds.map(async (groupId) => ({
                groupId,
                entries: await __tmResolveCurrentGroupAllDocEntries({
                    groupId,
                    includeCurrent: true,
                }).catch(() => []),
            })))
            : Promise.resolve([]);
        const customBoardScopesPromise = customBoardMode && !resolvedPreview
            ? Promise.resolve()
                .then(() => __tmResolveCustomBoardSetDocumentScopes(customBoardSet, resolveScopeOptions))
                .then((result) => ({ ok: true, result }))
                .catch((error) => ({ ok: false, error }))
            : null;
        // Filter rules and document-group tab orders are independent.
        const [loadedFilterRules, docTabOrderEntriesByGroup] = await Promise.all([
            filterRulesPromise,
            // Tab order can require a full document listing. The preview already
            // has its scope and can use the snapshot's document order.
            boardSnapshotFirstPaint ? [] : loadDocTabOrderEntries(),
        ]);
        if (!isTokenCurrent()) return;
        state.filterRules = loadedFilterRules;
        const applyDocTabOrderEntries = (entriesByGroup) => {
            if (!customBoardMode) return;
            // Keep the orders already known for other groups. Board sets are restored
            // from memory without running this loader, so replacing the map here
            // dropped the tab order of every group the previous set had used, and
            // their document groups then fell back to load order. Orders are only
            // kept while the settings that produce them are unchanged.
            const docTabOrderKey = __tmGetDocTabOrderSettingsKey();
            const docTabOrderByGroup = (state.__tmDocTabOrderKey === docTabOrderKey
                && state.__tmDocTabOrderByGroup && typeof state.__tmDocTabOrderByGroup === 'object')
                ? { ...state.__tmDocTabOrderByGroup }
                : {};
            entriesByGroup.forEach((entry) => {
                const groupId = String(entry?.groupId || '').trim();
                const ids = (Array.isArray(entry?.entries) ? entry.entries : [])
                    .map((doc) => String(doc?.id || '').trim())
                    .filter(Boolean);
                // An empty result here is a failed read, not an empty group.
                if (groupId && (ids.length || !Array.isArray(docTabOrderByGroup[groupId]))) docTabOrderByGroup[groupId] = ids;
            });
            state.__tmDocTabOrderByGroup = docTabOrderByGroup;
            state.__tmDocTabOrderKey = docTabOrderKey;
        };
        // Keep the mounted preview's column membership and order together with
        // its rows until the replacement (verified, live or empty) commits.
        const commitBoardScope = (scope) => {
            state.__tmCustomBoardSourceDocIdsByBoard = scope.boardDocIds;
            state.__tmCustomBoardSequenceScopesByBoard = scope.boardSequenceScopes;
            if (!boardSnapshotFirstPaint) applyDocTabOrderEntries(docTabOrderEntriesByGroup);
        };
        const commitPreviewScope = () => {
            if (customBoardMode && resolvedPreview) commitBoardScope(resolvedPreview);
        };
        const currentRule = state.currentRule ? state.filterRules.find(r => r.id === state.currentRule) : null;
        const enhanceLoadPlan = __tmBuildTaskEnhanceLoadPlan({
            viewMode: getCurrentViewMode(''),
            rule: currentRule,
            customBoardSet,
            forceFlowRank: forceSyncFlowRank,
        });
        const bulkCustomFieldPlan = enhanceLoadPlan.customFieldLoadPlan;
        // Fields used by the projection are already loaded. Display-only columns
        // follow the same visible window for a verified index and a full read.
        const prepareVisibleListFields = async (customFieldDefs) => {
            const ids = getCurrentViewMode('') === 'list' ? bulkCustomFieldPlan.deferredListFieldIds.slice() : [];
            state.deferredListCustomFieldIds = ids;
            let hydrated = false, deferred = false;
            if (ids.length && stabilizeSwitchGroupView) {
                try {
                    const result = await __tmHydrateVisibleListCustomFields(ids, {
                        limit: Math.max(Number(state.listRenderLimit) || switchGroupRenderCap, __tmGetActiveListTaskRenderLimit()),
                        customFieldDefs, isCurrent: isTokenCurrent,
                    });
                    hydrated = result?.queryComplete === true && result.taskCount > 0;
                } catch (e) {}
                if (!isTokenCurrent()) return;
            } else if (ids.length) {
                try {
                    deferred = !!__tmScheduleDeferredVisibleListCustomFieldHydration({
                        delayMs: 180, reason: 'initial-list-custom-fields', customFieldDefs,
                    });
                } catch (e) {}
            }
            if (ids.length && !hydrated && !deferred) {
                try { await __tmHydrateVisibleListCustomFields(ids, { customFieldDefs, isCurrent: isTokenCurrent }); } catch (e) {}
            }
        };
        state.deferredListCustomFieldIds = getCurrentViewMode('') === 'list'
            ? bulkCustomFieldPlan.deferredListFieldIds.slice()
            : [];
        state.__tmQueryDoneOnly = !customBoardMode && !!(currentRule && currentRule.conditions && currentRule.conditions.some(c => c && c.field === 'done' && c.operator === '=' && (c.value === true || String(c.value) === 'true' || c.value === '') && String(c.value) !== '__all__'));

        // 1. 解析所有需要查询的文档ID
        let allDocIds = [];
        let scopeReadError = null;
        try {
            if (resolvedPreview) {
                allDocIds = resolvedPreview.docIds;
            } else if (customBoardMode) {
                const scopeResult = await customBoardScopesPromise;
                if (!isTokenCurrent()) return false;
                if (!scopeResult?.ok) throw scopeResult?.error || new Error('custom-board-scope');
                commitBoardScope(scopeResult.result);
                allDocIds = scopeResult.result.docIds;
            } else {
                state.__tmCustomBoardSourceDocIdsByBoard = null;
                state.__tmCustomBoardSequenceScopesByBoard = null;
                allDocIds = await resolveDocIdsFromGroups(resolveScopeOptions);
            }
        } catch (error) {
            if (afterSync || canRetrySync() || (!retryEmptyDocScope && !waitForDocScopeResolve)) throw error;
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
            if (configuredScope && !afterSync) {
                if (canRetrySync()) return false;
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
            if (configuredScope && !afterSync) {
                if (canRetrySync()) return false;
                const retryCount = Math.max(1, Math.min(4, Math.round(Number(options?.emptyDocScopeRetryCount) || 3)));
                const retryDelays = [120, 280, 600, 1000];
                for (let retryIndex = 0; retryIndex < retryCount && allDocIds.length === 0; retryIndex += 1) {
                    try { await new Promise((resolve) => setTimeout(resolve, retryDelays[retryIndex] || 600)); } catch (e) {}
                    if (!isTokenCurrent()) return;
                    if (canRetrySync()) return false;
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
                        commitBoardScope(resolvedScopes);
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
        if (!allDocIds.length && activeBoardPreview && canRetrySync()) return false;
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
            if (pending === taskCountMapLoadPromise) {
                taskCountMapMeta = meta;
            }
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
        if (!activeBoardPreview && allDocIds.length === 0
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
        const needsRecurringCheck = (task, queuedPatch) => {
            if (task?.repeatState?.pendingNativeDoneReset === true || task?.repeatState?.lastCompletionId
                || task?.repeatState?.lastRestoredCompletionId) return true;
            const rule = task?.repeatRule;
            return rule?.enabled && rule.type !== 'none'
                && !(queuedPatch && Object.prototype.hasOwnProperty.call(queuedPatch, 'done'))
                && (typeof __tmIsTaskNativeDone === 'function' ? __tmIsTaskNativeDone(task) : task.done)
                && __tmNormalizeTaskCompleteAtValue(task.taskCompleteAt || task.task_complete_at || '');
        };
        const scheduleDeferredPostLoadWork = (coldIndexHit = false) => {
            if (!allowDeferredBootWork) return;
            const deferredDocIds = Array.isArray(allDocIds) ? allDocIds.slice() : [];
            __tmScheduleIdleTask(async () => {
                if (!isTokenCurrent()) return;
                const linkedCompletionIds = Object.values(state.flatTasks || {}).filter(task => !task?.isRecurringInstance
                    && (coldIndexHit ? needsRecurringCheck(task)
                        : task?.repeatState?.lastCompletionId || task?.repeatState?.lastRestoredCompletionId)).map(task => task.id);
                if (linkedCompletionIds.length) {
                    try {
                        const changed = await __tmReconcileRecurringTasksOnLoad(linkedCompletionIds, {
                            source: 'cache-completion-links', isCurrent: isTokenCurrent,
                        });
                        if (coldIndexHit && changed > 0 && isTokenCurrent() && !state.__tmBoardSnapshotPreview && getActiveModal()) {
                            __tmRefreshViewsAfterTaskMutation({ reason: 'task-repeat-load-native-reset', taskIds: linkedCompletionIds });
                        }
                    } catch (error) {}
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
                if (customBoardHeadingGroupingActive || kanbanHeadingGroupingActive || state.groupByHeadingName || SettingsStore.data.docH2SubgroupEnabled !== false) {
                    try {
                        Promise.resolve().then(async () => {
                            if (kanbanHeadingGroupingActive) {
                                try { await __tmCleanupPlaceholderTasks(deferredDocIds); } catch (e) {}
                            }
                            try { await __tmWarmKanbanDocHeadings(deferredDocIds); } catch (e) {}
                            const refreshAfterHeadingWarm = kanbanHeadingGroupingActive
                                || (typeof __tmShouldShowTasklessDocHeadingGroups === 'function'
                                    && __tmShouldShowTasklessDocHeadingGroups());
                            if (isTokenCurrent() && refreshAfterHeadingWarm) {
                                try { __tmScheduleRender({ withFilters: false, reason: 'taskless-doc-headings-loaded' }); } catch (e) {}
                            }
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
        const cacheReadStaleReason = () => !isTokenCurrent() ? 'load-superseded'
            : cacheRead && globalThis.__tmTaskStore?.isReadCurrent?.(cacheRead) !== true ? 'store-revision' : '';
        const canRestoreCache = () => !cacheReadStaleReason();
        const allowSessionDuringBoardSnapshot = boardSnapshotFirstPaint
            && sourceLabel === 'shortcut-combo-board'
            && preferFastFirstPaint
            && !activeBoardPreview;
        const allowCrossViewSession = sourceLabel === 'custom-board-view-switch'
            && ['kanban', 'comboBoard', 'checklist'].includes(previewViewMode)
            && typeof __tmHydrateMissingRuntimeCustomFields === 'function'
            && typeof __tmFindReusableGroupSessionTaskState === 'function';
        // The minimal loader slices used by cache tests do not construct the full
        // enhancement plan; cross-view reuse is only enabled in the real loader.
        const sessionLoadPlan = typeof enhanceLoadPlan !== 'undefined' ? enhanceLoadPlan : null;
        const sessionReadRequirements = {
            needH2: !!sessionLoadPlan?.needH2,
            needFlowRank: !!sessionLoadPlan?.needFlowRank,
        };
        const staleDestination = boardSnapshotFirstPaint && reuseGroupDocs && resolveScopeOptions.scopeProof.stale;
        // The synchronous return already proved a gap. Keep the exact read-only
        // preview, but let the index probe count and verify all other documents.
        const expandReturn = sourceLabel === 'custom-board-view-switch' && options?.incompleteReturnScope && reuseGroupDocs;
        const trySession = !expandReturn && !staleDestination && !skipRender && !forceFreshTasks && !forceFullLoadBudget && (preferFastFirstPaint || options?.allowSessionRestore === true)
            && (!boardSnapshotFirstPaint || allowSessionDuringBoardSnapshot || allowCrossViewSession)
            && !skipSessionRestoreFirstPaint && !stableSwitchNeedsCompleteLoad;
        const sessionScope = () => ({ docIds: allDocIds, groupId: currentGroupId,
            viewMode: getCurrentViewMode('list'), customFieldIds: bulkCustomFieldPlan.bulkFieldIds });
        const sessionReadOptions = () => ({ ...sessionScope(), allowCrossView: allowCrossViewSession,
            readRequirements: sessionReadRequirements });
        // A definite miss lets the snapshot/index read overlap the count query.
        // Hits still go through the normal coverage and read-token checks below.
        const hasSessionCandidate = () => (__tmGroupSessionTaskCache.size > 0 && (
            __tmGroupSessionTaskCache.has(__tmBuildGroupSessionTaskCacheKey(sessionScope()))
            || (allowCrossViewSession && !!__tmFindReusableGroupSessionTaskState(sessionReadOptions()))
        ))
            || (!skipDocSessionRestoreFirstPaint && allDocIds.length > 0 && allDocIds.every(id => __tmDocSessionTaskCache.has(id)));
        if (trySession && hasSessionCandidate()) {
            try {
                const countMeta = await ensureTaskCountMapForCacheRestore();
                let sessionMeta = canRestoreCache() && __tmRestoreGroupSessionTaskState({
                    ...sessionScope(), taskCountMap: countMeta?.map, allowCrossView: allowCrossViewSession,
                    readRequirements: sessionReadRequirements,
                });
                if (sessionMeta?.reusedAcrossViews) {
                    let fieldHydration = null;
                    try {
                        fieldHydration = await __tmHydrateMissingRuntimeCustomFields(bulkCustomFieldPlan.bulkFieldIds, {
                            isCurrent: isTokenCurrent,
                        });
                    } catch (e) {
                        fieldHydration = null;
                    }
                    if (!isTokenCurrent()) return;
                    if (!fieldHydration || fieldHydration.queryComplete === false) {
                        sessionMeta = null;
                    } else {
                        if (getCurrentViewMode('') === 'checklist') {
                            const covered = new Set(Array.isArray(sessionMeta.visibleDateCoveredIds)
                                ? sessionMeta.visibleDateCoveredIds : []);
                            const fallbackIds = __tmBuildVisibleDateFallbackTaskIdSet();
                            const queuedPatches = __tmBuildQueuedTaskFieldPatchMap({ statuses: ['queued', 'running'] });
                            const missingDates = Object.values(state.flatTasks || {}).filter((task) => {
                                if (!task || typeof task !== 'object') return false;
                                const id = String(task.id || '').trim();
                                const host = String(task.attrHostId || task.attr_host_id || '').trim();
                                if (!host && id.startsWith('repeatinst:')) return false;
                                return !covered.has(id) || (host && host !== id) || fallbackIds.has(id) || queuedPatches.has(id);
                            });
                            if (missingDates.length) {
                                try {
                                    await __tmHydrateChecklistVisibleDateAttrs(missingDates, {
                                        reason: 'session-cross-view', isCurrent: isTokenCurrent,
                                    });
                                } catch (e) {}
                                if (!isTokenCurrent()) return;
                            }
                        }
                    }
                }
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
                        renderLoadedState(sessionMeta.reusedAcrossViews ? 'group-session-view' : 'group-session');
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
                        ...sessionScope(), readRequirements: sessionReadRequirements,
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
                            renderLoadedState('doc-session');
                            scheduleDeferredPostLoadWork();
                            const verifyScheduled = scheduleSilentVerifyAfterCacheFirstPaint('doc-session-cache', { delayMs: 420 });
                            if (!verifyScheduled) scheduleFullLoadAfterFastFirstPaint('doc-session-cache');

                            return;
                        }
                    }
                }
            } catch (e) {}
        }
        // An exact checkpoint can paint without a live count or heading request.
        // It is only a preview until a fresh, complete load replaces it.
        const canTrySnapshotPreview = boardSnapshotFirstPaint && allDocIds.length > 0
            && canRestoreCache() && !__tmTaskIndexReadBusy();
        if (canTrySnapshotPreview) {
            const service = globalThis.__tmTaskSnapshotService;
            const snapshot = await service?.load?.({ docIds: allDocIds, groupId: currentGroupId, boardPreview: true,
                repairPreviewMode: !currentOtherBlockRefs.length && ['kanban', 'comboBoard', 'checklist'].includes(previewViewMode) && previewViewMode,
                comboBoardPreview: comboDestination && !currentOtherBlockRefs.length });
            if (!isTokenCurrent()) return false;
            const canRestorePreview = !!snapshot && !!getActiveModal() && canRestoreCache() && !__tmTaskIndexReadBusy();
            const preview = canRestorePreview && __tmStartBoardSnapshotPreview();
            let restored = false;
            if (preview) {
                try {
                    restored = service.restore(snapshot, {
                        docIds: allDocIds, groupId: currentGroupId, consumeMaterialized: true,
                        boardPreview: preview,
                    });
                } finally {
                    if (!restored && state.__tmBoardSnapshotPreview === preview) state.__tmBoardSnapshotPreview = activeBoardPreview || null;
                }
            }
            if (restored) {
                preview.verifyScope = resolveScopeOptions.scopeProof.stale;
                if (preview.verifyScope && !preview.previewFlat) {
                    preview.scopeRead = globalThis.__tmTaskStore?.captureRead?.(allDocIds);
                }
                if (customBoardMode) {
                    let order = __tmBuildComboBoardPreviewDocOrder(snapshot.docTabOrder, docTabOrderGroupIds, allDocIds);
                    if (!order.authoritative) {
                        // A legacy checkpoint can contain current tasks but no
                        // document-group order. Resolve the real tab order before
                        // painting instead of showing a locally guessed order.
                        let entries = [];
                        try { entries = await loadDocTabOrderEntries(); } catch (e) {}
                        if (!isTokenCurrent()) return false;
                        applyDocTabOrderEntries(entries);
                        const refreshedByGroup = {};
                        if (state.__tmDocTabOrderKey === __tmGetDocTabOrderSettingsKey()) {
                            docTabOrderGroupIds.forEach((groupId) => {
                                const ids = state.__tmDocTabOrderByGroup?.[groupId];
                                if (Array.isArray(ids) && ids.length) refreshedByGroup[groupId] = ids.slice();
                            });
                        }
                        order = {
                            ...order,
                            byGroup: { ...order.byGroup, ...refreshedByGroup },
                            authoritative: Object.keys(refreshedByGroup).length > 0,
                        };
                    }
                    preview.docTabOrder = { ...order, scope: state.__tmLoadedDocIdsForTasks, groupId: currentGroupId, boardSetId: boardId() };
                }
                restoreEmptyTabs();
                recalcStats();
                __tmRecomputeTaskProjection({ reason: 'board-snapshot-preview' });
                if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false);
                renderLoadedState('snapshot-preview');
                __tmScheduleAfterNextPaint(() => { if (isTokenCurrent()) preview.refresh(); });
                return;
            }
            showColdTargetLoadingShell();
        }
        if (boardSnapshotFirstPaint && (activeBoardPreview || staleDestination)) {
            if (!isTokenCurrent()) return false;
            if (verifyColdIndex && canRetrySync()) { readStage = 'scope'; return false; }
            // Row freshness cannot reveal documents missing from the scope itself.
            return loadSelectedDocuments({ ...options, boardSnapshotFirstPaint: false,
                strictScope: true, preferFastFirstPaint: false });
        }
        if (boardSnapshotFirstPaint && customBoardMode) {
            const entries = await loadDocTabOrderEntries();
            if (!isTokenCurrent()) return false;
            applyDocTabOrderEntries(entries);
        }
        // Keep the verified-cache fallback on a regular Kanban switch if the exact preview missed.
        const allowVerifiedFirstPaint = !expandReturn && (!boardSnapshotFirstPaint || (!customBoardMode && sourceLabel === 'custom-board-view-switch'));
        if (allowVerifiedFirstPaint && preferFastFirstPaint && !skipSnapshotFirstPaint && !skipRender && !forceFullLoadBudget && !forceFreshTasks && !stableSwitchNeedsCompleteLoad && canRestoreCache()) {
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
                const canRestore = canRestoreCache();
                const snapshotMeta = canRestore && snapshotService?.restore?.(candidate, {
                    docIds: allDocIds,
                    groupId: currentGroupId,
                    consumeMaterialized: true,
                    taskCountMap: countMeta?.map,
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
                        const previousVerifiedShell = state.__tmPreserveShellDuringViewSwitchRender === true;
                        state.__tmPreserveShellDuringViewSwitchRender = true;
                        try { renderLoadedState('verified-snapshot'); } finally {
                            state.__tmPreserveShellDuringViewSwitchRender = previousVerifiedShell;
                        }
                        snapshotFirstRenderCommitted = true;
                        const verifyScheduled = scheduleSilentVerifyAfterCacheFirstPaint('snapshot-cache', {
                            delayMs: viewSnapshotMeta ? 520 : 260,
                        });
                        if (!verifyScheduled) scheduleFullLoadAfterFastFirstPaint('snapshot-cache');
                        if (customBoardMode && isTokenCurrent() && !state.__tmBoardSnapshotPreview) {
                            // The restored tasks were already verified; persist the
                            // authoritative tab order this normal loader pass resolved.
                            try {
                                __tmSchedulePersistTaskSnapshot({
                                    docIds: allDocIds, groupId: currentGroupId,
                                    queryLimit: __TM_TASK_INDEX_QUERY_LIMIT, source: sourceLabel,
                                    delayMs: 420, docTabOrderGroupIds,
                                });
                            } catch (e) {}
                        }

                        return;
                    }
                }
            } catch (e) {}
        }
        let indexConflict = false;
        const canUseTaskIndex = !skipTaskIndexFirstPaint && !forceFullLoadBudget && !state.isRefreshing
            && !afterSync && options?.forceFreshTasks !== true
            && (!verifyColdIndex || (reuseGroupDocs && !loadSync.overlapped() && !__tmTaskIndexReadBusy()));
        const currentViewModeForTaskIndex = getCurrentViewMode('list');
        const replacePreview = activeBoardPreview && reuseGroupDocs && !isSwitchDocGroupLoad;
        const previewAllowsIndex = !activeBoardPreview || replacePreview || (switchingPreviewGroup && stabilizeSwitchGroupView);
        if (canUseTaskIndex && previewAllowsIndex && canRestoreCache()) {
            try {
                const loadIndexOnDemand = reuseGroupDocs || switchingPreviewGroup || options?.verifyTaskIndex === true
                    || (allDocIds.length > __TM_TASK_INDEX_REPAIR_BATCH_SIZE
                        && (__tmSupportsDocSessionRead(currentViewModeForTaskIndex) || currentViewModeForTaskIndex === 'whiteboard'));
                const allowPartialTaskIndex = !reuseGroupDocs && currentViewModeForTaskIndex !== 'calendar'
                    && !stabilizeSwitchGroupView
                    && options?.allowPartialTaskIndexFirstPaint !== false;
                const ownsPreview = () => (state.__tmBoardSnapshotPreview ?? null) === activeBoardPreview;
                // The index commit and display-only field hydration advance the store's
                // read token themselves. Check the source and field mapping instead.
                const store = globalThis.__tmTaskStore;
                const indexSource = reuseGroupDocs && {
                    sourceVersion: store.sourceVersion(allDocIds), fieldReadKey: store.fieldReadKey(),
                };
                const isIndexCurrent = () => !cacheReadStaleReason()
                    && !(reuseGroupDocs && loadSync.overlapped())
                    && !(reuseGroupDocs && !ownsPreview());
                let previewDocs = null;
                const scopeRead = activeBoardPreview?.scopeRead;
                if (resolvedPreview && reuseGroupDocs && scopeRead && store.isReadCurrent(scopeRead)
                    && state.taskTree === previewTree && state.flatTasks === previewFlat
                    && activeBoardPreview.fieldReadKey === indexSource.fieldReadKey) {
                    // null = in the old scope but no rows. It is not proof of zero.
                    previewDocs = new Map(scopeRead.docIds.map(id => [id, null]));
                    for (const doc of previewTree) {
                        if (doc.tasks?.length && previewDocs.has(doc.id)) {
                            previewDocs.set(doc.id, { ...doc, fieldReadKey: activeBoardPreview.fieldReadKey });
                        }
                    }
                }
                const indexMeta = await __tmLoadTaskIndexForScope({
                    isCurrent: isIndexCurrent,
                    previewDocs,
                    sessionRead: reuseGroupDocs && { ...sessionReadRequirements, customFieldIds: bulkCustomFieldPlan.bulkFieldIds },
                    sessionCheckpoint: __tmSupportsDocSessionRead(currentViewModeForTaskIndex) ? sessionReadRequirements : null,
                    docIds: allDocIds,
                    groupId: currentGroupId,
                    queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                    docUpdatedMap: taskIndexDocUpdatedMap,
                    // The freshness aggregate already counts physical rows. Reuse a prior
                    // session/snapshot count if available, but don't issue a second query.
                    taskCountMapPromise: loadIndexOnDemand ? taskCountMapLoadPromise : ensureTaskCountMapForCacheRestore(),
                    verifyColdIndex,
                    loadIndexOnDemand,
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
                    const repairRead = indexMeta.repairRead;
                    commitPreviewScope();
                    restoreEmptyTabs();
                    if (reuseGroupDocs) applyScopeOrder(allDocIds);
                    await globalThis.__tmProjectVisibility?.prepareTaskHeadings(Object.values(state.flatTasks || {}));
                    if (!isTokenCurrent()) return;
                    try { recalcStats(); } catch (e) {}
                    prepareSwitchGroupFirstPaintWindow();
                    if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
                    prepareSwitchGroupFirstPaintWindow();
                    if (reuseGroupDocs && bulkCustomFieldPlan.deferredListFieldIds.length) {
                        await prepareVisibleListFields(__tmGetCustomFieldDefs());
                        if (!isTokenCurrent()) return false;
                    }
                    if (reuseGroupDocs && !ownsPreview()) return false;
                    if (reuseGroupDocs && canRetrySync()) {
                        readStage = 'index-render';
                        return false;
                    }
                    const activeModal = getActiveModal();
                    if (reuseGroupDocs && !store.isSourceCurrent(indexSource, allDocIds)) {
                        indexConflict = true; // fall through to a live read under the same write barrier
                    } else if (activeModal && isTokenCurrent()) {
                        if (replacePreview) activeBoardPreview.docTabOrder = null;
                        if (!switchingPreviewGroup) clearInlineLoadingForCurrentToken();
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
                            if (replacePreview) finishBoardSnapshotRefresh();
                        }
                        if (indexMeta.repairedDocIds?.length && !skipStorageWrites
                            && (!repairRead || globalThis.__tmTaskStore?.isReadCurrent?.(repairRead))) {
                            __tmSchedulePersistTaskIndex({ docIds: indexMeta.repairedDocIds,
                                taskCountMap: indexMeta.taskCountMap || taskCountMapMeta?.map, queryLimit: __TM_TASK_INDEX_QUERY_LIMIT });
                        }
                        scheduleDeferredPostLoadWork(verifyColdIndex);
                        if (resolvedPreview || verifyColdIndex) {
                            if (verifyColdIndex) markScopeVerified();
                            // The index already verified the entire replacement. Checkpoint
                            // it after unlocking, not through another first-paint verifier.
                            if (!skipStorageWrites && isTokenCurrent()) {
                                try {
                                    __tmSchedulePersistTaskSnapshot({ docIds: allDocIds, groupId: currentGroupId,
                                        source: sourceLabel, taskCountMap: indexMeta.taskCountMap,
                                        queryLimit: __TM_TASK_INDEX_QUERY_LIMIT, docTabOrderGroupIds });
                                } catch (e) {}
                            }
                            return;
                        }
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
                            indexCheckpoint: reuseGroupDocs && !skipStorageWrites && !indexMeta.partial && {
                                docIds: state.__tmLoadedDocIdsForTasks, activeDocId: 'all',
                                taskCountMap: indexMeta.taskCountMap, docTabOrderGroupIds,
                            },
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
        // A cold group switch without a provable index must read live rows,
        // not fall through to an older cached SQL result or a partial budget.
        const staleCacheRead = expandReturn || options?.verifyTaskIndex === true || indexConflict || !canRestoreCache();
        if (staleCacheRead) {
            taskCountMapLoadPromise = null;
            taskCountMapMeta = null;
        }
        // 仅在普通视图的“全部文档”范围也没有任何文档时打开设置；具体分组或组合板为空是合法的空状态。
        if (allDocIds.length === 0) {
            readStage = null;
            commitPreviewScope();
            state.__tmLoadedDocIdsForTasks = [];
            state.taskTree = [];
            globalThis.__tmTaskStore?.clearFlat?.({ mergeOtherBlocks: true });
            try { recalcStats(); } catch (e) {}
            if (!deferProjection) __tmRecomputeTaskProjection({ reason: 'document-loader' });
            const activeModal = getActiveModal();
            if (!activeModal) finishBoardProjection();
            if (!skipRender && activeModal && isTokenCurrent()) {
                try { if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) __tmSetInlineLoading(false); } catch (e) {}
                renderLoadedState('empty-scope');
            }
            finishBoardSnapshotRefresh();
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

        {
            const startTime = Date.now();
            const loadBudget = (!activeBoardPreview && preferFastFirstPaint && !staleCacheRead && !snapshotFirstRenderCommitted && !stableSwitchNeedsCompleteLoad)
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
            // A newly selected group is not in the live incremental queue yet.
            // If its source changes mid-read, retry once under the same view
            // guards. Ordinary local writes have their own reconciliation path.
            const sourceVersion = globalThis.__tmTaskStore?.sourceVersion?.(allDocIds);
            const retrySourceChange = () => {
                if (!isTokenCurrent() || afterSync || canRetrySync() || options?.retriedSourceChange || options?.onStoreChanged
                    || sourceVersion === globalThis.__tmTaskStore?.sourceVersion?.(allDocIds)) return false;
                return loadSelectedDocuments({ ...options, forceFreshTasks: true, forceRefreshScope: true,
                    preferFastFirstPaint: false, retriedSourceChange: true });
            };
            readStage = 'flush-sql';
            const flushed = await __tmFlushSqlTransactionsSafe(`load-selected-documents:${sourceLabel}`).catch(() => false);
            if (!flushed && (activeBoardPreview || afterSync || canRetrySync())) return false;
            readStage = 'task-query';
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
            if (!canUseQuery(res)) return retrySourceChange();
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
                if (!canUseQuery(res)) return retrySourceChange();
                try { await __tmFlushSqlTransactionsSafe(`load-selected-documents-retry:${sourceLabel}`); } catch (e) {}
                if (!canUseQuery(res)) return retrySourceChange();
                allDocIds.forEach((docId) => {
                    try { __tmInvalidateTasksQueryCacheByDocId(docId); } catch (e) {}
                });
                res = await querySelectedTasks();
                if (!canUseQuery(res)) return retrySourceChange();
                missingInsertedTaskIds = Array.from(new Set(
                    __tmCollectMissingEditorTaskIds(res?.tasks, editorTaskIdsByDoc).concat(expectedInsertedTaskIds.filter((id) =>
                        !(Array.isArray(res?.tasks) ? res.tasks : []).some((task) => String(task?.id || '').trim() === id)))
                ));
            }
            // Capture SQL coverage before pending rows, repairs and normalization can fill
            // missing columns. NULL is a read result, not a reason to clear cached metadata.
            // A complete fresh read selects all three visible-date aliases. It is
            // authoritative for a direct view switch too, not only for a preview
            // refresh or a document-group switch.
            const canReuseDateRows = queryForceFresh || (stabilizeSwitchGroupView && flushed);
            const freshDateRows = canReuseDateRows
                && !res.cacheHit && !res.legacyPerDocQuery && !res.limitReached && !res.limitReachedDocIds?.length
                && !SettingsStore.data.legacyWin7CompatMode
                ? new WeakSet(res.tasks.filter(task => task?.start_date !== undefined
                    && task.completion_time !== undefined && task.custom_time !== undefined))
                : null;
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
                if (!canUseQuery(res)) return retrySourceChange();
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
                                    ...(activeBoardPreview ? { forceFresh: true } : {}),
                                    skipParentTaskJoin: false,
                                    skipDocJoin: true,
                                    customFieldIds: bulkCustomFieldPlan.bulkFieldIds,
                                });
                                if (!canUseQuery(docRes)) return retrySourceChange();
                                if (activeBoardPreview && docRes.tasks.length < expectedMap.get(docId)) return false;
                                replacementQueryTime += Number(docRes.queryTime || 0);
                                replacementTasks.push(...docRes.tasks);
                            } catch (e) { return false; }
                            try { await new Promise((resolve) => setTimeout(resolve, 0)); } catch (e) {}
                        }
                        if (!canUseQuery(res)) return retrySourceChange();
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
                if (activeBoardPreview) {
                    readStage = null;
                    return false;
                }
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
                    markScopeVerified();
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
                const slicePreviewNormalize = activeBoardPreview && runtimeMobile;
                const normalizeYieldEvery = slicePreviewNormalize ? 32 : loadBudget.enabled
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
                    if (needsRecurringCheck(task, queuedTaskFieldPatch)) {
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
                    return retrySourceChange();
                }
                readStage = null;
                commitPreviewScope();
                state.__tmLoadedDocIdsForTasks = allDocIds.slice();
                state.taskTree = __tmSortDocEntriesByPinned(
                    nextTaskTree || [],
                    String(SettingsStore.data.currentGroupId || 'all').trim() || 'all'
                );
                const loadedTree = state.taskTree;
                const checkpointMode = getCurrentViewMode('list');
                const store = globalThis.__tmTaskStore;
                const checkpointCoverage = { taskCountMap: taskCountMapMeta?.map };
                const canShareSession = flat => !store?.listPendingStructural?.().length
                    && __tmCanPersistTaskSnapshotProjection(allDocIds, flat, checkpointCoverage);
                const shareSession = !skipRender && !loadBudget.enabled && !deferH2Enhance
                    && limitReachedDocIds.length === 0 && store?.captureRead && store?.isReadCurrent
                    && __tmSupportsDocSessionRead(checkpointMode)
                    && canShareSession(nextFlatTasks);
                try {
                    if (shareSession) {
                        // Do not leave stale doc entries available while this
                        // new generation is completing the remaining load work.
                        for (const id of allDocIds) __tmClearDocSessionTaskCache(id);
                        __tmGroupSessionTaskCache.delete(__tmBuildGroupSessionTaskCacheKey(sessionScope()));
                    } else {
                        __tmRememberDocSessionTaskEntries(nextTaskTree, { docIds: allDocIds });
                    }
                } catch (e) {}
                store?.replaceFlat?.(nextFlatTasks, {
                    mergeOtherBlocks: true,
                    authoritative: true,
                    docIds: allDocIds,
                });
                const sessionRead = shareSession ? store.captureRead(allDocIds) : null;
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
                    if (deferChecklistVisibleDateHydrate) {
                        __tmScheduleIdleTask(async () => {
                            try {
                                if (!isTokenCurrent()) return;
                                const hydrateMeta = await __tmHydrateChecklistVisibleDateAttrs(hydrateSourceTasks, {
                                    reason: 'load-selected-after-first-render', isCurrent: isTokenCurrent,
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
                        let missingDates = hydrateSourceTasks;
                        if (freshDateRows && (requireVisibleDateBeforeFirstRender || checkpointMode === 'checklist')) {
                            missingDates = hydrateSourceTasks.filter(task => {
                                const id = String(task.id || '').trim();
                                const host = String(task.attrHostId || task.attr_host_id || '').trim();
                                if (!host && id.startsWith('repeatinst:')) return false;
                                if (!freshDateRows.has(task) || (host && host !== id)
                                    || visibleDateFallbackTaskIds.has(id) || queuedTaskFieldPatchMap.has(id)) return true;
                                return false;
                            });
                        }
                        const hydrateMeta = await __tmHydrateChecklistVisibleDateAttrs(missingDates, {
                            reason: requireVisibleDateBeforeFirstRender ? 'load-selected-before-stable-first-render' : 'load-selected-before-filter',
                            force: requireVisibleDateBeforeFirstRender, isCurrent: isTokenCurrent,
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
                        else if ((state.groupByDocName === true ? 1 : 0) !== snapshotCacheVerifyBefore.groupByDocName || !!state.groupByHeadingName !== snapshotCacheVerifyBefore.groupByHeadingName) remapSkipReason = 'group-doc-changed';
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
                await prepareVisibleListFields(normalizeCustomFieldDefs);
                if (!isTokenCurrent()) return false;
                const deferRecurring = !!activeBoardPreview || (!skipRender && getActiveModal() && (
                    isManagerOpenSource || sourceLabel === 'shortcut' || sourceLabel === 'shortcut-combo-board'
                    || sourceLabel === 'custom-board-view-switch'
                    || (sourceLabel === 'custom-board-change' && boardSnapshotFirstPaint)));
                const reconcileRecurring = async () => {
                    try {
                        const changed = await __tmReconcileRecurringTasksOnLoad(recurringReconcileCandidateIds, {
                            todayKey: __tmNormalizeDateOnly(new Date()),
                            isCurrent: isTokenCurrent,
                        });
                        // Native resets defer projection. A painted view needs one filtered refresh only on change.
                        if (changed > 0 && (deferRecurring || isSwitchDocGroupLoad) && isTokenCurrent()
                            && !state.__tmBoardSnapshotPreview && getActiveModal()) {
                            __tmRefreshViewsAfterTaskMutation({ reason: 'task-repeat-load-native-reset', taskIds: recurringReconcileCandidateIds });
                        }
                    } catch (e) {}
                };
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
                                await reconcileRecurring();
                            } catch (e) {}
                        }, 120);
                    } catch (e) {}
                } else if (!deferRecurring) await reconcileRecurring();

                if (!isTokenCurrent()) return false;
                const activeModal = getActiveModal();
                if (!activeModal) finishBoardProjection();
                if (!skipRender && activeModal && isTokenCurrent()) {
                    // Compare with the final live ordering, not with a preview
                    // fallback that disappears as soon as this commit unlocks.
                    if (activeBoardPreview) activeBoardPreview.docTabOrder = null;
                    try {
                        if (showInlineLoading && Number(state.uiInlineLoadingToken) === token) {
                            __tmSetInlineLoading(false);
                        }
                    } catch (e) {}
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
                    let boardRefresh = '';
                    if (!patchedCurrentView && compareBoardPreview) {
                        try { boardRefresh = __tmConfirmBoardRefreshView(previewViewBefore, activeModal); }
                        catch (e) {}
                    }
                    if (!boardRefresh && !patchedCurrentView) renderLoadedState();
                    finishBoardSnapshotRefresh();
                    if (deferRecurring && !isSwitchDocGroupLoad && recurringReconcileCandidateIds.length) {
                        __tmScheduleAfterNextPaint(() => {
                            if (isTokenCurrent() && !state.__tmBoardSnapshotPreview) {
                                reconcileRecurring();
                            }
                        });
                    }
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
                if (forceFreshTasks && !loadBudget.enabled) markScopeVerified();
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
                            docTabOrderGroupIds: customBoardMode ? docTabOrderGroupIds : undefined,
                        });
                    } catch (e) {}
                }
                if (!loadBudget.enabled) {
                    try {
                        // Check after the awaits that can change or replace
                        // live rows. A superseded read may not refill a cache.
                        const remember = () => {
                            if (!shareSession || (isTokenCurrent() && state.taskTree === loadedTree
                                && getCurrentViewMode('list') === checkpointMode && !visibleDateHydrateFailed
                                && store.isReadCurrent(sessionRead) && canShareSession(state.flatTasks))) {
                                __tmRememberGroupSessionTaskState({
                                    ...sessionScope(), source: sourceLabel, rememberDocuments: !!shareSession,
                                    emptyDocIds: shareSession && state.taskTree === loadedTree
                                        ? allDocIds.filter(docId => !state.taskTree.some(doc => String(doc?.id || '') === docId))
                                        : [],
                                    readPlan: {
                                        needH2: !!needH2, needFlowRank: !!needFlowRank,
                                        ...__tmTaskEnhancementCoverage(taskIds0, h2ContextMap, taskFlowRankMap),
                                    },
                                    visibleDateCoveredIds: freshDateRows
                                        ? Object.values(state.flatTasks || {})
                                            .filter((task) => task && typeof task === 'object' && freshDateRows.has(task))
                                            .map((task) => String(task.id || '').trim()).filter(Boolean)
                                        : undefined,
                                });
                            }
                        };
                        if (shareSession && ((options.skipTaskIndexWarmup && isManagerOpenSource)
                            || (compareBoardPreview && runtimeMobile))) {
                            // Paint the first frame or the unlocked view before copying the checkpoint.
                            // The read guard also covers a close/edit before this runs.
                            __tmScheduleAfterNextPaint(remember);
                        } else remember();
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
        }
        };
        try {
            let error;
            try {
                const result = await readDocuments();
                if (result !== false) return result;
            } catch (e) { error = e; }
            if (!isTokenCurrent()) return false;
            if (readStage && canRetrySync()) {
                // Keep the original promise, shell and preview barrier alive until the replacement
                // takes ownership. A close or scope change invalidates the wait, not the new view.
                clearInlineLoadingWatchdog();
                state.__tmSyncRetryGeneration = generation;
                const current = () => isTokenCurrent() && getActiveModal()?.isConnected;
                if (!await __tmWaitForLoadSync(current)) return false;
                cancelReason = 'sync-retry';
                return loadSelectedDocuments({ ...options, retriedAfterSync: true,
                    boardSnapshotFirstPaint: false, preferFastFirstPaint: false, forceFreshTasks: true,
                    forceRefreshScope: true, skipPersistedScope: true, skipResolvedDocIdsCache: true });
            }
            if (error) {
                try { console.error('[加载] 获取任务失败:', error); } catch (e) {}
                try { hint(__tmT("task.failedToLoadTasks"), 'error'); } catch (e) {}
            }
            return false;
        } finally {
            if (!skipRender && state.__tmSyncRetryGeneration === generation) delete state.__tmSyncRetryGeneration;
            if (!skipRender && state.__tmActiveDocumentLoad?.generation === generation) state.__tmActiveDocumentLoad = null;
            clearInlineLoadingWatchdog();
            const handedOff = switchingPreviewGroup && !activeBoardPreview.pendingGroup;
            if (!handedOff) clearInlineLoadingForCurrentToken();
            if (activeBoardPreview?.rememberViewSwitch === rememberPreviewViewSwitch) delete activeBoardPreview.rememberViewSwitch;
            const tokenCurrent = isTokenCurrent();
            if (!handedOff && tokenCurrent && activeBoardPreview && state.__tmBoardSnapshotPreview === activeBoardPreview) {
                activeBoardPreview.failed = true;
            }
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
