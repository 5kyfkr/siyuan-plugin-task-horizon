    function __tmCancelSettingsStorePendingSave() {
        // In-flight reads and saves must not apply a pre-sync snapshot after reload.
        SettingsStore.reloadGeneration = (Number(SettingsStore.reloadGeneration) || 0) + 1;
        try { SettingsStore.activeSaveAbortController?.abort(); } catch (e) {}
        SettingsStore.activeSaveAbortController = null;
        try {
            if (SettingsStore?.saveTimer) {
                clearTimeout(SettingsStore.saveTimer);
                SettingsStore.saveTimer = null;
            }
        } catch (e) {}
        try {
            SettingsStore.saveDirty = false;
            SettingsStore.saving = false;
        } catch (e) {}
        try { SettingsStore.savePromiseResolve?.(); } catch (e) {}
        try {
            SettingsStore.savePromise = null;
            SettingsStore.savePromiseResolve = null;
            SettingsStore.savePromiseReject = null;
        } catch (e) {}
    }

    function __tmCancelSimpleStorePendingSave(store) {
        const target = (store && typeof store === 'object') ? store : null;
        if (!target) return;
        try {
            if (target.saveTimer) {
                clearTimeout(target.saveTimer);
                target.saveTimer = null;
            }
        } catch (e) {}
        try { target.saveDirty = false; } catch (e) {}
        if (target === MetaStore) {
            target.metadataSaveDirty = false;
            if (!target.saving) {
                target.savePromiseResolve?.();
                target.savePromise = null;
                target.savePromiseResolve = null;
            }
        }
    }

    function __tmSafeCloneJson(value, fallback) {
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (e) {
            return fallback;
        }
    }

    const __TM_DOC_TOPBAR_SELECT_IDS = new Set([
        'tmTopbarDocQuickSelect',
        'tmTopbarDocSelect',
        'tmMobileDocSelect',
        'tmDesktopDocSelect'
    ]);
    let __tmDocGroupDropdownSyncPromise = null;

    function __tmIsDocTopbarSelectId(id) {
        return __TM_DOC_TOPBAR_SELECT_IDS.has(String(id || '').trim());
    }

    function __tmNormalizeDocIdListForSync(input) {
        const source = Array.isArray(input) ? input : [];
        const out = [];
        const seen = new Set();
        source.forEach((item) => {
            const id = String((typeof item === 'object' ? item?.id : item) || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            out.push(id);
        });
        return out;
    }

    function __tmNormalizeDefaultDocIdByGroupForSync(input) {
        const source = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
        const entries = Object.keys(source).map((key) => {
            return {
                key: String(key || '').trim(),
                value: String(source[key] || '').trim()
            };
        }).filter((item) => item.key && item.value);
        entries.sort((a, b) => a.key.localeCompare(b.key));
        const out = {};
        entries.forEach((item) => {
            out[item.key] = item.value;
        });
        return out;
    }

    function __tmNormalizeDocPinnedByGroupForSync(input) {
        const source = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
        const entries = Object.keys(source).map((key) => {
            return {
                key: String(key || '').trim() || 'all',
                value: __tmNormalizeDocIdListForSync(source[key])
            };
        }).filter((item) => item.value.length > 0);
        entries.sort((a, b) => a.key.localeCompare(b.key));
        const out = {};
        entries.forEach((item) => {
            out[item.key] = item.value.slice();
        });
        return out;
    }

    function __tmNormalizeDocTabsManualArchivedByGroupForSync(input) {
        return __tmNormalizeDocPinnedByGroupForSync(__tmNormalizeDocTabsManualArchivedByGroup(input));
    }

    function __tmBuildDocGroupSyncSnapshot(source) {
        const data = (source && typeof source === 'object') ? source : {};
        const fixedGlobalScheme = __tmGetDefaultDocColorSchemeConfig(1);
        const rawGroups = Array.isArray(data.docGroups) ? data.docGroups : [];
        return {
            selectedDocIds: __tmNormalizeDocIdListForSync(data.selectedDocIds),
            defaultDocId: String(data.defaultDocId || '').trim(),
            defaultDocIdByGroup: __tmNormalizeDefaultDocIdByGroupForSync(data.defaultDocIdByGroup),
            showCompletedTasksByGroup: __tmNormalizeShowCompletedTasksByGroup(data.showCompletedTasksByGroup),
            allDocsExcludedDocIds: __tmNormalizeDocGroupExcludedDocIds(data.allDocsExcludedDocIds),
            docGroups: rawGroups.map((group) => {
                const normalized = __tmNormalizeDocGroupConfig(group, fixedGlobalScheme);
                if (!normalized) return null;
                return {
                    id: normalized.id,
                    name: String(normalized.name || '').trim(),
                    notebookId: String(normalized.notebookId || '').trim(),
                    docs: (Array.isArray(normalized.docs) ? normalized.docs : []).map((doc) => ({
                        id: String(doc?.id || '').trim(),
                        recursive: !!doc?.recursive
                    })).filter((doc) => doc.id),
                    excludedDocIds: __tmNormalizeDocGroupExcludedDocIds(normalized.excludedDocIds),
                    otherBlockRefs: __tmNormalizeOtherBlockRefs(normalized.otherBlockRefs).map((item) => ({
                        id: String(item?.id || '').trim()
                    })).filter((item) => item.id),
                    docColorConfig: __tmNormalizeDocColorSchemeConfig(normalized.docColorConfig, {
                        allowInherit: true,
                        seedFallback: 1
                    }),
                    calendarSearchOptimization: __tmNormalizeCalendarSearchOptimization(normalized.calendarSearchOptimization)
                };
            }).filter(Boolean),
            docTabCustomGroups: __tmNormalizeDocTabCustomGroups(data.docTabCustomGroups).map((group) => ({
                id: String(group?.id || '').trim(),
                docGroupId: __tmGetDocTabCustomGroupScopeId(group),
                name: String(group?.name || '').trim(),
                color: __tmNormalizeHexColor(group?.color || group?.tabColor || group?.bgColor, ''),
                entries: (Array.isArray(group?.entries) ? group.entries : []).map((entry) => ({
                    id: String(entry?.id || '').trim(),
                    includeChildren: !!entry?.includeChildren
                })).filter((entry) => entry.id)
            })).filter((group) => group.id),
            otherBlockRefs: __tmNormalizeOtherBlockRefs(data.otherBlockRefs).map((item) => ({
                id: String(item?.id || '').trim()
            })).filter((item) => item.id),
            docPinnedByGroup: __tmNormalizeDocPinnedByGroupForSync(data.docPinnedByGroup),
            docTabsManualArchivedByGroup: __tmNormalizeDocTabsManualArchivedByGroupForSync(data.docTabsManualArchivedByGroup),
            docTabsManualUnarchivedByGroup: __tmNormalizeDocTabsManualArchivedByGroupForSync(data.docTabsManualUnarchivedByGroup),
            docTabsAlwaysVisibleByGroup: __tmNormalizeDocTabsManualArchivedByGroupForSync(data.docTabsAlwaysVisibleByGroup),
            docTabsOnlyWithTasksByGroup: __tmNormalizeDocTabsManualArchivedByGroupForSync(data.docTabsOnlyWithTasksByGroup)
        };
    }

    function __tmBuildDocGroupSyncFingerprint(source) {
        try {
            return JSON.stringify(__tmBuildDocGroupSyncSnapshot(source));
        } catch (e) {
            return '';
        }
    }

    function __tmGetDocGroupSettingsUpdatedAt(source, options = {}) {
        const explicit = __tmParseUpdatedAtNumber(source?.docGroupSettingsUpdatedAt);
        if (explicit > 0) return explicit;
        if (options?.useSettingsFallback === true) {
            return __tmParseUpdatedAtNumber(options?.fallbackSettingsUpdatedAt);
        }
        return 0;
    }

    function __tmBuildDocScopeFingerprint(docIds, groupId = SettingsStore?.data?.currentGroupId) {
        try {
            const ids = __tmNormalizeDocIdListForSync(docIds).slice().sort((a, b) => a.localeCompare(b));
            return JSON.stringify({
                groupId: String(groupId || 'all').trim() || 'all',
                ids
            });
        } catch (e) {
            return '';
        }
    }

    function __tmShouldVerifyDocGroupScope(groupId, options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        if (opt.forceScopeVerify === true) return true;
        const gid = String(groupId || 'all').trim() || 'all';
        const ttlMs = Math.max(5000, Number(opt.scopeVerifyTtlMs || 60000) || 60000);
        const checkedAtByGroup = state.__tmDocGroupScopeVerifyAtByGroup;
        const checkedAt = checkedAtByGroup && typeof checkedAtByGroup === 'object'
            ? Number(checkedAtByGroup[gid] || 0)
            : 0;
        return !checkedAt || Date.now() - checkedAt >= ttlMs;
    }

    function __tmMarkDocGroupScopeVerified(groupId, verified = true) {
        const gid = String(groupId || 'all').trim() || 'all';
        if (!state.__tmDocGroupScopeVerifyAtByGroup || typeof state.__tmDocGroupScopeVerifyAtByGroup !== 'object') {
            state.__tmDocGroupScopeVerifyAtByGroup = {};
        }
        if (verified) state.__tmDocGroupScopeVerifyAtByGroup[gid] = Date.now();
        else delete state.__tmDocGroupScopeVerifyAtByGroup[gid];
    }

    function __tmApplyDocGroupSyncSnapshot(source, options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        const targetData = (opt.targetData && typeof opt.targetData === 'object') ? opt.targetData : SettingsStore?.data;
        if (!targetData) return;
        const snapshot = __tmBuildDocGroupSyncSnapshot(source);
        const seedFallback = Number(targetData?.docColorSeed) || Number(source?.docColorSeed) || 1;
        const globalScheme = __tmNormalizeDocColorSchemeConfig(targetData?.docDefaultColorScheme || source?.docDefaultColorScheme, {
            seedFallback
        });
        targetData.selectedDocIds = snapshot.selectedDocIds.slice();
        targetData.defaultDocId = snapshot.defaultDocId;
        targetData.defaultDocIdByGroup = __tmSafeCloneJson(snapshot.defaultDocIdByGroup, {});
        // Older clients have no group preference map; preserve local choices in that case.
        if (Object.prototype.hasOwnProperty.call(source || {}, 'showCompletedTasksByGroup')) {
            targetData.showCompletedTasksByGroup = snapshot.showCompletedTasksByGroup;
        }
        targetData.allDocsExcludedDocIds = snapshot.allDocsExcludedDocIds.slice();
        targetData.docGroups = snapshot.docGroups
            .map((group) => __tmNormalizeDocGroupConfig(group, globalScheme))
            .filter(Boolean);
        targetData.docTabCustomGroups = __tmNormalizeDocTabCustomGroups(snapshot.docTabCustomGroups);
        targetData.otherBlockRefs = __tmNormalizeOtherBlockRefs(snapshot.otherBlockRefs);
        targetData.docPinnedByGroup = __tmSafeCloneJson(snapshot.docPinnedByGroup, {});
        targetData.docTabsManualArchivedByGroup = __tmSafeCloneJson(snapshot.docTabsManualArchivedByGroup, {});
        targetData.docTabsManualUnarchivedByGroup = __tmSafeCloneJson(snapshot.docTabsManualUnarchivedByGroup, {});
        targetData.docTabsAlwaysVisibleByGroup = __tmSafeCloneJson(snapshot.docTabsAlwaysVisibleByGroup, {});
        targetData.docTabsOnlyWithTasksByGroup = __tmSafeCloneJson(snapshot.docTabsOnlyWithTasksByGroup, {});
        const remoteUpdatedAt = __tmParseUpdatedAtNumber(source?.settingsUpdatedAt);
        if (opt.syncOverallUpdatedAt !== false && remoteUpdatedAt > 0) targetData.settingsUpdatedAt = remoteUpdatedAt;
    }

    function __tmEnsureDocGroupContextValidAfterSync() {
        if (!SettingsStore?.data) return false;
        let changed = false;
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (currentGroupId !== 'all') {
            const exists = (Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [])
                .some((group) => String(group?.id || '').trim() === currentGroupId);
            if (!exists) {
                SettingsStore.data.currentGroupId = 'all';
                changed = true;
            }
        }
        if (String(SettingsStore.data.currentGroupId || 'all').trim() === 'all' && __tmIsOtherBlockTabId(state.activeDocId)) {
            state.activeDocId = 'all';
            changed = true;
        }
        if (__tmApplyCompletedVisibilityToRuntime()) changed = true;
        return changed;
    }

    function __tmEnsureActiveDocValidAfterDocGroupSync() {
        const activeDocId = String(state.activeDocId || 'all').trim() || 'all';
        if (!activeDocId || activeDocId === 'all') return false;
        if (__tmIsOtherBlockTabId(activeDocId)) {
            if (Array.isArray(state.otherBlocks) && state.otherBlocks.length > 0) return false;
            state.activeDocId = 'all';
            return true;
        }
        const validDocIds = new Set(
            (Array.isArray(state.taskTree) ? state.taskTree : [])
                .map((doc) => String(doc?.id || '').trim())
                .filter(Boolean)
        );
        if (validDocIds.has(activeDocId) && __tmResolveDocTabSwitchTarget(activeDocId, { fallbackToAll: false })) return false;
        state.activeDocId = 'all';
        return true;
    }

    async function __tmReloadCurrentDocGroupAfterSync(options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        try { await __tmApplyCurrentContextViewProfile(); } catch (e) {}
        if (opt.skipTaskReload === true) {
            try { __tmRecomputeTaskProjection({ reason: 'doc-group-sync' }); } catch (e) {}
        } else {
            try {
                await loadSelectedDocuments({
                    skipRender: true,
                    showInlineLoading: false,
                    skipEmptyDocGroupCloudSync: true,
                    forceRefreshScope: opt.forceRefreshScope === true,
                    source: String(opt.source || 'doc-group-dropdown-sync').trim() || 'doc-group-dropdown-sync'
                });
            } catch (e) {}
        }
        const activeDocChanged = __tmEnsureActiveDocValidAfterDocGroupSync();
        if (activeDocChanged) {
            try {
                const applied = await __tmApplyCurrentContextViewProfile();
                if (applied?.customFieldReloadNeeded || applied?.headingContextReloadNeeded) {
                    await loadSelectedDocuments({
                        skipRender: true,
                        showInlineLoading: false,
                        skipEmptyDocGroupCloudSync: true,
                        forceRefreshScope: opt.forceRefreshScope === true,
                        source: `${String(opt.source || 'doc-group-dropdown-sync').trim() || 'doc-group-dropdown-sync'}-active-doc`
                    });
                } else {
                    __tmRecomputeTaskProjection({ reason: 'doc-group-sync' });
                }
            } catch (e) {}
        }
        try { render(); } catch (e) {}
        try {
            if (state.settingsModal && document.body.contains(state.settingsModal)) showSettings();
        } catch (e) {}
    }

    async function __tmSyncRemoteDocGroupSettingsIfNeeded(options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        if (!SettingsStore?.data) return false;
        if (__tmDocGroupDropdownSyncPromise) {
            if (opt.silent !== true) {
                try { hint(__tmT("task.syncingDocumentGroupsPleaseWait"), 'info'); } catch (e) {}
            }
            try { await __tmDocGroupDropdownSyncPromise; } catch (e) {}
            return true;
        }
        const localSettingsBusy = !!(SettingsStore.saveDirty || SettingsStore.saving);
        const currentFingerprint = __tmBuildDocGroupSyncFingerprint(SettingsStore.data);
        let remoteSettings = null;
        let remoteFingerprint = '';
        if (!localSettingsBusy) {
            remoteSettings = await __tmReadJsonFile(SETTINGS_FILE_PATH);
            if (remoteSettings && typeof remoteSettings === 'object') {
                remoteFingerprint = __tmBuildDocGroupSyncFingerprint(remoteSettings);
            }
        }
        if (remoteFingerprint && remoteFingerprint !== currentFingerprint) {
            if (opt.silent !== true) {
                try { hint(__tmT("task.syncingDocumentGroupsPleaseWait"), 'info'); } catch (e) {}
            }
            const syncPromise = Promise.resolve().then(async () => {
                const beforeFingerprint = __tmBuildDocGroupSyncFingerprint(SettingsStore.data);
                const previousGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
                const previousScopeFingerprint = __tmBuildDocScopeFingerprint(state.__tmLoadedDocIdsForTasks, previousGroupId);
                __tmApplyDocGroupSyncSnapshot(remoteSettings, {
                    targetData: SettingsStore.data,
                    syncOverallUpdatedAt: false,
                });
                if (__tmBuildDocGroupSyncFingerprint(SettingsStore.data) === beforeFingerprint) return;
                SettingsStore.refreshDocGroupSyncState(SettingsStore.data.docGroupSettingsUpdatedAt);
                SettingsStore.refreshSettingsSyncState();
                __tmEnsureDocGroupContextValidAfterSync();
                try { SettingsStore.syncToLocal(); } catch (e) {}
                try { __tmDocExpandCache.clear(); } catch (e) {}
                try { __tmResolvedDocIdsCache = null; } catch (e) {}
                try { __tmResolvedDocIdsPromise = null; } catch (e) {}
                const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
                let refreshedDocIds = [];
                let scopeResolved = false;
                try {
                    refreshedDocIds = await resolveDocIdsFromGroups({
                        groupId: currentGroupId,
                        forceRefreshScope: true,
                    });
                    scopeResolved = true;
                    __tmMarkDocGroupScopeVerified(currentGroupId, true);
                } catch (e) {
                    __tmMarkDocGroupScopeVerified(currentGroupId, false);
                }
                const refreshedScopeFingerprint = scopeResolved
                    ? __tmBuildDocScopeFingerprint(refreshedDocIds, currentGroupId)
                    : '';
                // A document can become an explicit tab without changing the set of queried IDs.
                const loaded = new Set((state.taskTree || []).map(doc => doc.id));
                const requested = __tmGetDocTabKeepIds(currentGroupId).persistent;
                const scopeChanged = !scopeResolved || refreshedScopeFingerprint !== previousScopeFingerprint
                    || refreshedDocIds.some(id => requested.has(id) && !loaded.has(id));
                await __tmReloadCurrentDocGroupAfterSync({
                    forceRefreshScope: !scopeResolved,
                    skipTaskReload: !scopeChanged,
                    source: 'doc-group-dropdown-sync'
                });
            }).catch(() => null).finally(() => {
                if (__tmDocGroupDropdownSyncPromise === syncPromise) {
                    __tmDocGroupDropdownSyncPromise = null;
                }
            });
            __tmDocGroupDropdownSyncPromise = syncPromise;
            try { await syncPromise; } catch (e) {}
            return true;
        }

        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (!__tmShouldVerifyDocGroupScope(currentGroupId, opt)) return false;
        __tmMarkDocGroupScopeVerified(currentGroupId, true);
        const loadedScopeFingerprint = __tmBuildDocScopeFingerprint(state.__tmLoadedDocIdsForTasks, currentGroupId);
        let refreshedDocIds = [];
        try {
            refreshedDocIds = await resolveDocIdsFromGroups({
                groupId: currentGroupId,
                forceRefreshScope: true,
            });
        } catch (e) {
            __tmMarkDocGroupScopeVerified(currentGroupId, false);
            return false;
        }
        const refreshedScopeFingerprint = __tmBuildDocScopeFingerprint(refreshedDocIds, currentGroupId);
        if (!refreshedScopeFingerprint || refreshedScopeFingerprint === loadedScopeFingerprint) return false;

        if (opt.silent !== true) {
            try { hint(__tmT("task.syncingDocumentGroupsPleaseWait"), 'info'); } catch (e) {}
        }
        const syncPromise = Promise.resolve().then(async () => {
            await __tmReloadCurrentDocGroupAfterSync({
                forceRefreshScope: false,
                source: 'doc-group-dropdown-scope-sync'
            });
        }).catch(() => null).finally(() => {
            if (__tmDocGroupDropdownSyncPromise === syncPromise) {
                __tmDocGroupDropdownSyncPromise = null;
            }
        });
        __tmDocGroupDropdownSyncPromise = syncPromise;
        try { await syncPromise; } catch (e) {}
        return true;
    }

    async function __tmSyncRemoteCollapsedSessionStateIfNeeded(options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        if (!SettingsStore?.data) return false;
        const remoteSettings = await __tmReadJsonFile(SETTINGS_FILE_PATH);
        if (!remoteSettings || typeof remoteSettings !== 'object') return false;
        const remoteUpdatedAt = __tmGetCollapsedSessionUpdatedAt(remoteSettings);
        const loadedCollapseUpdatedAt = __tmParseUpdatedAtNumber(SettingsStore?.loadedCollapseUpdatedAt);
        if (!opt.force && remoteUpdatedAt > 0 && loadedCollapseUpdatedAt > 0 && remoteUpdatedAt <= loadedCollapseUpdatedAt) {
            return false;
        }
        const localCollapseDirty = __tmGetCollapsedSessionStateFingerprint(SettingsStore.data) !== String(SettingsStore.loadedCollapseFingerprint || '');
        if (localCollapseDirty && opt.forceRemote !== true) return false;
        const currentFingerprint = __tmGetCollapsedSessionStateFingerprint(SettingsStore.data);
        const remoteFingerprint = __tmGetCollapsedSessionStateFingerprint(remoteSettings);
        if (remoteFingerprint === currentFingerprint) {
            try { SettingsStore.refreshCollapsedStateSyncState(remoteUpdatedAt); } catch (e) {}
            return false;
        }

        __tmAssignCollapsedSessionState(SettingsStore.data, remoteSettings);
        SettingsStore.data.collapseStateUpdatedAt = remoteUpdatedAt;
        try { SettingsStore.syncToLocal(); } catch (e) {}
        try { SettingsStore.refreshCollapsedStateSyncState(remoteUpdatedAt); } catch (e) {}
        try { state.collapsedTaskIds = new Set(SettingsStore.data.collapsedTaskIds || []); } catch (e) {}
        try { state.collapsedGroups = new Set(SettingsStore.data.collapsedGroups || []); } catch (e) {}
        try { state.expandedCompletedGroups = new Set(SettingsStore.data.expandedCompletedGroups || []); } catch (e) {}
        try {
            const ids = Array.isArray(SettingsStore.data.kanbanCollapsedTaskIds) ? SettingsStore.data.kanbanCollapsedTaskIds : [];
            state.__tmKanbanCollapsedIds = new Set(ids.map((id) => String(id || '').trim()).filter(Boolean));
            const colKeys = Array.isArray(SettingsStore.data.kanbanCollapsedColumnKeys) ? SettingsStore.data.kanbanCollapsedColumnKeys : [];
            state.__tmKanbanCollapsedColumnKeys = new Set(colKeys.map((id) => String(id || '').trim()).filter(Boolean));
        } catch (e) {}

        if (opt.rerender === true && state.modal && document.body.contains(state.modal) && !state.isRefreshing) {
            try { __tmRerenderCurrentViewInPlace(state.modal); } catch (e) {
                try { render(); } catch (e2) {}
            }
        }
        return true;
    }

    function __tmMarkCollapseStateChanged(ts = Date.now()) {
        const nextTs = __tmParseUpdatedAtNumber(ts) || Date.now();
        try { SettingsStore.data.collapseStateUpdatedAt = nextTs; } catch (e) {}
        try { Storage.set('tm_collapse_state_updated_at', nextTs); } catch (e) {}
        return nextTs;
    }

    function __tmCaptureManualRefreshSessionState() {
        return {
            currentGroupId: String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all',
            currentRule: SettingsStore?.data?.currentRule ?? null,
            collapsedTaskIds: Array.from(state?.collapsedTaskIds || []),
            collapsedGroups: Array.from(state?.collapsedGroups || []),
            expandedCompletedGroups: Array.from(state?.expandedCompletedGroups || []),
            kanbanCollapsedTaskIds: Array.isArray(SettingsStore?.data?.kanbanCollapsedTaskIds) ? SettingsStore.data.kanbanCollapsedTaskIds.slice() : [],
            kanbanCollapsedColumnKeys: Array.isArray(SettingsStore?.data?.kanbanCollapsedColumnKeys) ? SettingsStore.data.kanbanCollapsedColumnKeys.slice() : [],
            collapseStateUpdatedAt: __tmGetCollapsedSessionUpdatedAt(SettingsStore?.data),
            groupMode: String(SettingsStore?.data?.groupMode || 'none').trim() || 'none',
            groupByDocName: !!SettingsStore?.data?.groupByDocName,
            groupByTime: !!SettingsStore?.data?.groupByTime,
            groupByTaskName: !!SettingsStore?.data?.groupByTaskName,
        };
    }

    function __tmRestoreManualRefreshSessionState(snapshot, options = {}) {
        const saved = (snapshot && typeof snapshot === 'object') ? snapshot : null;
        if (!saved || !SettingsStore?.data) return;
        const opt = (options && typeof options === 'object') ? options : {};
        const restoreCollapse = opt.restoreCollapse !== false;
        SettingsStore.data.currentGroupId = String(saved.currentGroupId || 'all').trim() || 'all';
        __tmApplyCompletedVisibilityToRuntime();
        SettingsStore.data.currentRule = saved.currentRule ?? null;
        if (restoreCollapse) {
            SettingsStore.data.collapsedTaskIds = Array.isArray(saved.collapsedTaskIds) ? saved.collapsedTaskIds.slice() : [];
            SettingsStore.data.collapsedGroups = Array.isArray(saved.collapsedGroups) ? saved.collapsedGroups.slice() : [];
            SettingsStore.data.expandedCompletedGroups = Array.isArray(saved.expandedCompletedGroups) ? saved.expandedCompletedGroups.slice() : [];
            SettingsStore.data.kanbanCollapsedTaskIds = Array.isArray(saved.kanbanCollapsedTaskIds) ? saved.kanbanCollapsedTaskIds.slice() : [];
            SettingsStore.data.kanbanCollapsedColumnKeys = Array.isArray(saved.kanbanCollapsedColumnKeys) ? saved.kanbanCollapsedColumnKeys.slice() : [];
            SettingsStore.data.collapseStateUpdatedAt = __tmParseUpdatedAtNumber(saved.collapseStateUpdatedAt)
                || __tmGetCollapsedSessionUpdatedAt(SettingsStore.data);
        }
        SettingsStore.data.groupMode = String(saved.groupMode || 'none').trim() || 'none';
        SettingsStore.data.groupByDocName = !!saved.groupByDocName;
        SettingsStore.data.groupByTime = !!saved.groupByTime;
        SettingsStore.data.groupByTaskName = !!saved.groupByTaskName;
        try { state.collapsedTaskIds = new Set(SettingsStore.data.collapsedTaskIds || []); } catch (e) {}
        try { state.collapsedGroups = new Set(SettingsStore.data.collapsedGroups || []); } catch (e) {}
        try { state.expandedCompletedGroups = new Set(SettingsStore.data.expandedCompletedGroups || []); } catch (e) {}
        try { state.__tmKanbanCollapsedIds = new Set((SettingsStore.data.kanbanCollapsedTaskIds || []).map((id) => String(id || '').trim()).filter(Boolean)); } catch (e) {}
        try { state.__tmKanbanCollapsedColumnKeys = new Set((SettingsStore.data.kanbanCollapsedColumnKeys || []).map((id) => String(id || '').trim()).filter(Boolean)); } catch (e) {}
        SettingsStore.normalizeColumns();
        try { SettingsStore.syncToLocal(); } catch (e) {}
        try { SettingsStore.refreshCollapsedStateSyncState(SettingsStore.data.collapseStateUpdatedAt); } catch (e) {}
    }

    function __tmCaptureRefreshUiState() {
        return {
            session: __tmCaptureManualRefreshSessionState(),
            viewMode: String(state.viewMode || 'list').trim() || 'list',
            viewModeInitialized: state.viewModeInitialized === true,
            activeDocId: String(state.activeDocId || 'all').trim() || 'all',
            detailTaskId: String(state.detailTaskId || '').trim(),
            checklistDetailSheetOpen: !!state.checklistDetailSheetOpen,
            checklistDetailDismissed: !!state.checklistDetailDismissed,
            kanbanDetailTaskId: String(state.kanbanDetailTaskId || '').trim(),
            kanbanDetailAnchorTaskId: String(state.kanbanDetailAnchorTaskId || '').trim(),
            kanbanDetailAnchorColumnKey: String(state.kanbanDetailAnchorColumnKey || '').trim(),
            multiSelectModeEnabled: !!state.multiSelectModeEnabled,
            multiSelectedTaskIds: Array.isArray(state.multiSelectedTaskIds) ? state.multiSelectedTaskIds.slice() : [],
            multiBulkEditFieldKey: String(state.multiBulkEditFieldKey || '').trim(),
            docTabsHidden: !!state.docTabsHidden,
            docTabsCollapsed: !!state.docTabsCollapsed,
            homepageOpen: !!state.homepageOpen,
            aiSidebarOpen: !!state.aiSidebarOpen,
            aiMobilePanelOpen: !!state.aiMobilePanelOpen,
            calendarDockDate: String(state.calendarDockDate || '').trim(),
            viewScroll: __tmCloneHostSessionValue(state.viewScroll || {}),
        };
    }

    function __tmRestoreRefreshUiState(snapshot) {
        const saved = (snapshot && typeof snapshot === 'object') ? snapshot : null;
        if (!saved) return;
        try { __tmRestoreManualRefreshSessionState(saved.session); } catch (e) {}
        try { state.collapsedTaskIds = new Set(saved?.session?.collapsedTaskIds || []); } catch (e) {}
        try { state.collapsedGroups = new Set(saved?.session?.collapsedGroups || []); } catch (e) {}
        try { state.expandedCompletedGroups = new Set(saved?.session?.expandedCompletedGroups || []); } catch (e) {}
        try {
            const ids = Array.isArray(saved?.session?.kanbanCollapsedTaskIds) ? saved.session.kanbanCollapsedTaskIds : [];
            state.__tmKanbanCollapsedIds = new Set(ids.map((id) => String(id || '').trim()).filter(Boolean));
            const colKeys = Array.isArray(saved?.session?.kanbanCollapsedColumnKeys) ? saved.session.kanbanCollapsedColumnKeys : [];
            state.__tmKanbanCollapsedColumnKeys = new Set(colKeys.map((id) => String(id || '').trim()).filter(Boolean));
        } catch (e) {}
        state.viewMode = String(saved.viewMode || state.viewMode || 'list').trim() || 'list';
        state.viewModeInitialized = saved.viewModeInitialized === true;
        state.activeDocId = String(saved.activeDocId || 'all').trim() || 'all';
        state.detailTaskId = String(saved.detailTaskId || '').trim();
        state.checklistDetailSheetOpen = !!saved.checklistDetailSheetOpen;
        state.checklistDetailDismissed = !!saved.checklistDetailDismissed;
        state.kanbanDetailTaskId = String(saved.kanbanDetailTaskId || '').trim();
        state.kanbanDetailAnchorTaskId = String(saved.kanbanDetailAnchorTaskId || '').trim();
        state.kanbanDetailAnchorColumnKey = String(saved.kanbanDetailAnchorColumnKey || '').trim();
        state.multiSelectModeEnabled = !!saved.multiSelectModeEnabled;
        state.multiSelectedTaskIds = Array.isArray(saved.multiSelectedTaskIds)
            ? saved.multiSelectedTaskIds.map((id) => String(id || '').trim()).filter(Boolean)
            : [];
        state.multiBulkEditFieldKey = String(saved.multiBulkEditFieldKey || '').trim();
        state.docTabsHidden = !!saved.docTabsHidden;
        state.docTabsCollapsed = saved.docTabsCollapsed === false ? false : true;
        state.homepageOpen = !!saved.homepageOpen;
        state.aiSidebarOpen = !!saved.aiSidebarOpen;
        state.aiMobilePanelOpen = !!saved.aiMobilePanelOpen;
        state.calendarDockDate = String(saved.calendarDockDate || '').trim();
        state.viewScroll = __tmCloneHostSessionValue(saved.viewScroll || {});
    }

    // A different ordinary view can project the new tree, but another scope owns its own load.
    function __tmCaptureRefreshLoadGuard() {
        const token = state.openToken;
        const generation = state.__tmDocumentLoadGeneration;
        const groupId = SettingsStore.data.currentGroupId || 'all';
        const board = () => state.viewMode === 'comboBoard' ? (SettingsStore.data.activeCustomBoardSetId || '') : null;
        const boardId = board();
        return () => state.openToken === token && state.__tmDocumentLoadGeneration === generation
            && (SettingsStore.data.currentGroupId || 'all') === groupId && board() === boardId;
    }

    function __tmRefreshUiContextMatches(snapshot) {
        const saved = (snapshot && typeof snapshot === 'object') ? snapshot : null;
        if (!saved) return false;
        if (saved.session && (saved.session.currentGroupId !== (SettingsStore.data.currentGroupId || 'all')
            || saved.session.currentRule !== (SettingsStore.data.currentRule ?? null))) return false;
        const current = {
            viewMode: String(state.viewMode || 'list').trim() || 'list',
            activeDocId: String(state.activeDocId || 'all').trim() || 'all',
            detailTaskId: String(state.detailTaskId || '').trim(),
            checklistDetailSheetOpen: !!state.checklistDetailSheetOpen,
            checklistDetailDismissed: !!state.checklistDetailDismissed,
            kanbanDetailTaskId: String(state.kanbanDetailTaskId || '').trim(),
            kanbanDetailAnchorTaskId: String(state.kanbanDetailAnchorTaskId || '').trim(),
            kanbanDetailAnchorColumnKey: String(state.kanbanDetailAnchorColumnKey || '').trim(),
            homepageOpen: !!state.homepageOpen,
        };
        return current.viewMode === (String(saved.viewMode || 'list').trim() || 'list')
            && current.activeDocId === (String(saved.activeDocId || 'all').trim() || 'all')
            && current.detailTaskId === String(saved.detailTaskId || '').trim()
            && current.checklistDetailSheetOpen === !!saved.checklistDetailSheetOpen
            && current.checklistDetailDismissed === !!saved.checklistDetailDismissed
            && current.kanbanDetailTaskId === String(saved.kanbanDetailTaskId || '').trim()
            && current.kanbanDetailAnchorTaskId === String(saved.kanbanDetailAnchorTaskId || '').trim()
            && current.kanbanDetailAnchorColumnKey === String(saved.kanbanDetailAnchorColumnKey || '').trim()
            && current.homepageOpen === !!saved.homepageOpen;
    }

    const __TM_MANUAL_REFRESH_WRITE_PROTECT_FIELDS = new Set([
        ...(globalThis.__tmTaskFieldSchema?.getGroup?.('completion') || []),
        'startDate',
        'completionTime',
        'taskDateColor',
        'color',
        'customTime',
        'repeatState',
    ]);

    function __tmCloneRefreshPatchMap(map) {
        const out = new Map();
        try {
            if (!(map instanceof Map)) return out;
            map.forEach((patch, taskId) => {
                const tid = String(taskId || '').trim();
                const sourcePatch = (patch && typeof patch === 'object' && !Array.isArray(patch)) ? patch : null;
                if (!tid || !sourcePatch) return;
                const nextPatch = {};
                Object.entries(sourcePatch).forEach(([key, value]) => {
                    const k = String(key || '').trim();
                    if (__TM_MANUAL_REFRESH_WRITE_PROTECT_FIELDS.has(k)) nextPatch[k] = value;
                });
                if (Object.keys(nextPatch).length) out.set(tid, nextPatch);
            });
        } catch (e) {}
        return out;
    }

    function __tmMergeRefreshPatchMap(target, source) {
        const out = target instanceof Map ? target : new Map();
        try {
            if (!(source instanceof Map)) return out;
            source.forEach((patch, taskId) => {
                const tid = String(taskId || '').trim();
                if (!tid || !patch || typeof patch !== 'object') return;
                const prev = out.get(tid) || {};
                try { out.set(tid, __tmMergeTaskMutationPatches(prev, patch)); }
                catch (e) { out.set(tid, { ...prev, ...patch }); }
            });
        } catch (e) {}
        return out;
    }

    function __tmBuildLocalRefreshWatermarkPatchMap() {
        const out = new Map();
        try {
            const map = state.__tmLocalTaskPatchWatermarks instanceof Map ? state.__tmLocalTaskPatchWatermarks : null;
            if (!map) return out;
            map.forEach((entry, taskId) => {
                const tid = String(taskId || '').trim();
                if (!tid || !entry || typeof entry !== 'object') return;
                const task = globalThis.__tmTaskBoundary?.getTask?.(tid) || null;
                if (!(task && typeof task === 'object')) return;
                const patch = {};
                (Array.isArray(entry.fields) ? entry.fields : []).forEach((field) => {
                    const k = typeof __tmNormalizeLocalPatchFieldKey === 'function'
                        ? __tmNormalizeLocalPatchFieldKey(field)
                        : String(field || '').trim();
                    if (__TM_MANUAL_REFRESH_WRITE_PROTECT_FIELDS.has(k)) {
                        patch[k] = __tmReadRefreshProtectedField(task, k, '');
                    }
                });
                if (Object.keys(patch).length) out.set(tid, patch);
            });
        } catch (e) {}
        return out;
    }

    function __tmReadRefreshProtectedField(task, key, fallback) {
        const target = (task && typeof task === 'object') ? task : {};
        const k = String(key || '').trim();
        if (k === 'startDate') return Object.prototype.hasOwnProperty.call(target, 'startDate') ? target.startDate : (Object.prototype.hasOwnProperty.call(target, 'start_date') ? target.start_date : fallback);
        if (k === 'completionTime') return Object.prototype.hasOwnProperty.call(target, 'completionTime') ? target.completionTime : (Object.prototype.hasOwnProperty.call(target, 'completion_time') ? target.completion_time : fallback);
        if (k === 'taskDateColor' || k === 'color') {
            if (Object.prototype.hasOwnProperty.call(target, 'taskDateColor')) return target.taskDateColor;
            if (Object.prototype.hasOwnProperty.call(target, 'task_date_color')) return target.task_date_color;
            if (Object.prototype.hasOwnProperty.call(target, 'custom_task_date_color')) return target.custom_task_date_color;
            return fallback;
        }
        if (k === 'customTime') return Object.prototype.hasOwnProperty.call(target, 'customTime') ? target.customTime : (Object.prototype.hasOwnProperty.call(target, 'custom_time') ? target.custom_time : fallback);
        if (k === 'repeatState') return Object.prototype.hasOwnProperty.call(target, 'repeatState') ? target.repeatState : (Object.prototype.hasOwnProperty.call(target, 'repeat_state') ? target.repeat_state : fallback);
        return Object.prototype.hasOwnProperty.call(target, k) ? target[k] : fallback;
    }

    function __tmBuildManualRefreshWriteProtectionMap(seedMap) {
        const seed = __tmCloneRefreshPatchMap(seedMap);
        const out = new Map();
        try {
            seed.forEach((patch, taskId) => {
                const tid = String(taskId || '').trim();
                if (!tid || !patch || typeof patch !== 'object') return;
                const task = globalThis.__tmTaskBoundary?.getTask?.(tid) || null;
                const protectedPatch = {};
                Object.entries(patch).forEach(([key, fallback]) => {
                    const k = String(key || '').trim();
                    if (__TM_MANUAL_REFRESH_WRITE_PROTECT_FIELDS.has(k)) {
                        protectedPatch[k] = __tmReadRefreshProtectedField(task, k, fallback);
                    }
                });
                if (Object.keys(protectedPatch).length) out.set(tid, protectedPatch);
            });
        } catch (e) {}
        return out;
    }

    function __tmApplyManualRefreshWriteProtectionMap(patchMap, source = 'manual-refresh') {
        if (!(patchMap instanceof Map) || patchMap.size <= 0) return false;
        let touched = false;
        const applyOne = (task) => {
            if (!(task && typeof task === 'object')) return;
            const tid = String(task.id || task.blockId || '').trim();
            if (!tid || !patchMap.has(tid)) return;
            try {
                __tmApplyQueuedTaskFieldPatchToTask(task, patchMap.get(tid));
                touched = true;
            } catch (e) {}
        };
        try { Object.values(state.flatTasks || {}).forEach(applyOne); } catch (e) {}
        try { Object.values(state.pendingInsertedTasks || {}).forEach(applyOne); } catch (e) {}
        const walk = (list) => {
            (Array.isArray(list) ? list : []).forEach((task) => {
                applyOne(task);
                if (Array.isArray(task?.children) && task.children.length) walk(task.children);
            });
        };
        try {
            (Array.isArray(state.taskTree) ? state.taskTree : []).forEach((doc) => walk(doc?.tasks || []));
        } catch (e) {}
        return touched;
    }

    function __tmBuildManualRefreshMutationProjection(seedPatchMap) {
        const patchMap = __tmBuildManualRefreshWriteProtectionMap(seedPatchMap);
        return { patchMap };
    }

    function __tmApplyManualRefreshMutationProjection(projection, source = 'manual-refresh') {
        const data = (projection && typeof projection === 'object') ? projection : {};
        const patchMap = data.patchMap instanceof Map ? data.patchMap : new Map();
        let touched = false;
        if (__tmApplyManualRefreshWriteProtectionMap(patchMap, source)) touched = true;
        if (touched) {
            try { __tmInvalidateFilteredTaskDerivedStateCache(); } catch (e) {}
            try { recalcStats(); } catch (e) {}
        }
        return touched;
    }

    function __tmClearAutoRefreshDirtyFlags() {
        try { state.quickbarModifiedTaskIds?.clear?.(); } catch (e) {}
        state.quickbarModifiedTaskIdsLoaded = true;
        try { localStorage.removeItem('__tmQuickbarModifiedTasks'); } catch (e) {}
        state.externalTaskTxDirty = false;
        state.lastExternalTaskTxTime = 0;
        __tmClearPendingTxRefreshTargets();
    }

    function __tmIsTaskHorizonTabActiveNow() {
        try {
            const candidate = __tmFindExistingTaskManagerTab?.();
            const header = candidate instanceof HTMLElement
                ? candidate
                : (candidate?.headElement instanceof HTMLElement ? candidate.headElement : null);
            if (!(header instanceof HTMLElement)) return false;
            if (!__tmIsTaskHorizonTabHeaderEl(header)) return false;
            const cls = String(header.className || '');
            const ariaSelected = String(header.getAttribute?.('aria-selected') || '').trim();
            return header.classList?.contains?.('item--focus')
                || /\bitem--focus\b/.test(cls)
                || /\bis-active\b/.test(cls)
                || /\bactive\b/.test(cls)
                || ariaSelected === 'true';
        } catch (e) {
            return false;
        }
    }

    async function __tmMaybeSyncServerSharedStateOnManualRefresh() {
        if (SettingsStore?.data?.serverSyncOnManualRefresh !== true) return false;
        const keepSessionState = SettingsStore?.data?.serverSyncSessionStateOnManualRefresh !== true;
        const sessionSnapshot = keepSessionState ? __tmCaptureManualRefreshSessionState() : null;
        try { await SettingsStore.saveNow?.(); } catch (e) {}
        try { await MetaStore.saveNow?.(); } catch (e) {}
        try { await WhiteboardStore.saveNow?.(); } catch (e) {}
        try { await SemanticDateRecognizedStore.saveNow?.(); } catch (e) {}
        __tmCancelSettingsStorePendingSave();
        __tmCancelSimpleStorePendingSave(MetaStore);
        __tmCancelSimpleStorePendingSave(WhiteboardStore);
        __tmCancelSimpleStorePendingSave(SemanticDateRecognizedStore);
        try { SettingsStore.loaded = false; } catch (e) {}
        try { MetaStore.loaded = false; } catch (e) {}
        try { WhiteboardStore.loaded = false; } catch (e) {}
        try { SemanticDateRecognizedStore.loaded = false; } catch (e) {}
        try { SemanticDateRecognizedStore.loadingPromise = null; } catch (e) {}
        await SettingsStore.load();
        if (keepSessionState) __tmRestoreManualRefreshSessionState(sessionSnapshot);
        await MetaStore.load();
        await WhiteboardStore.load();
        await SemanticDateRecognizedStore.load();
        try { __tmApplyAppearanceThemeVars(); } catch (e) {}
        try {
            if (globalThis.__tmCalendar && typeof globalThis.__tmCalendar.setSettingsStore === 'function') {
                globalThis.__tmCalendar.setSettingsStore(SettingsStore);
            }
        } catch (e) {}
        try { __tmDispatchDockSettingsChanged('manual-refresh-server-sync'); } catch (e) {}
        try { __tmRefreshShellEntrances(); } catch (e) {}
        try {
            if (state.settingsModal && document.body.contains(state.settingsModal)) showSettings();
        } catch (e) {}
        return true;
    }

    async function __tmMaybeReloadWhiteboardSharedStateOnManualRefresh(alreadySyncedServerState, currentMode = '', refreshReason = '') {
        if (alreadySyncedServerState === true) return false;
        const mode = String(currentMode || state.viewMode || '').trim();
        if (mode !== 'whiteboard') return false;
        const reason = String(refreshReason || '').trim();
        if (reason && !reason.startsWith('manual')) return false;
        const sessionSnapshot = __tmCaptureManualRefreshSessionState();
        const hadPendingLocalWhiteboardSave = !!(SettingsStore?.saveDirty || SettingsStore?.saving || WhiteboardStore?.saveDirty || WhiteboardStore?.saving);
        try { await SettingsStore.saveNow?.(); } catch (e) {}
        try { await WhiteboardStore.saveNow?.(); } catch (e) {}
        const settingsWhiteboardClean = (() => {
            try { return __tmGetWhiteboardSettingsFingerprint(SettingsStore?.data) === String(SettingsStore?.lastWhiteboardFingerprint || ''); } catch (e) { return false; }
        })();
        const whiteboardStoreClean = (() => {
            try { return __tmGetWhiteboardStoreFingerprint(WhiteboardStore?.data) === String(WhiteboardStore?.lastFingerprint || ''); } catch (e) { return false; }
        })();
        const preferRemoteSameVersion = !hadPendingLocalWhiteboardSave && settingsWhiteboardClean && whiteboardStoreClean;
        __tmCancelSimpleStorePendingSave(WhiteboardStore);
        try { SettingsStore.loaded = false; } catch (e) {}
        try { WhiteboardStore.loaded = false; } catch (e) {}
        await SettingsStore.load();
        __tmRestoreManualRefreshSessionState(sessionSnapshot);
        await WhiteboardStore.load({ preferRemoteSameVersion });
        return true;
    }

    function __tmScheduleDerivedTaskCachesAfterSyncedRefresh(reason = 'synced-refresh') {
        const docIds = Array.isArray(state.__tmLoadedDocIdsForTasks)
            ? state.__tmLoadedDocIdsForTasks.slice()
            : [];
        if (!docIds.length) return false;
        const groupId = String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
        const source = String(reason || 'synced-refresh').trim() || 'synced-refresh';
        try {
            __tmSchedulePersistTaskIndex({
                docIds,
                queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                delayMs: 500,
                source,
            });
        } catch (e) {}
        try {
            globalThis.__tmTaskSnapshotService?.schedulePersist?.({
                docIds,
                groupId,
                queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                delayMs: 900,
                source,
            });
        } catch (e) {}
        return true;
    }

    async function __tmReloadSyncedPluginData(options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        const reason = String(opt.reason || 'siyuan-data-changed').trim() || 'siyuan-data-changed';
        const suppressStorageWrites = opt.suppressStorageWrites === true;
        const dockSettingsBeforeReload = (() => {
            try {
                const runtimeMobile = __tmIsRuntimeMobileClient();
                return {
                    enabled: runtimeMobile
                        ? SettingsStore?.data?.mobileSidebarEnabled === true
                        : SettingsStore?.data?.dockSidebarEnabled !== false,
                    defaultViewMode: __tmGetDockDefaultViewValue(),
                };
            } catch (e) {
                return null;
            }
        })();
        const preserveSessionState = SettingsStore?.data?.serverSyncSessionStateOnManualRefresh !== true;
        const sessionSnapshot = preserveSessionState ? __tmCaptureManualRefreshSessionState() : null;
        const templateLibraryBeforeReload = (() => {
            try { return JSON.stringify(SettingsStore?.data?.taskTemplateLibrary || null); } catch (e) { return ''; }
        })();
        const runWithStorageWritesSuppressed = async (callback) => {
            if (!suppressStorageWrites) return await callback();
            const previous = globalThis.__tmSuppressStorageWrites === true;
            globalThis.__tmSuppressStorageWrites = true;
            try {
                return await callback();
            } finally {
                globalThis.__tmSuppressStorageWrites = previous;
            }
        };

        if (!suppressStorageWrites) {
            try { await SettingsStore.saveNow?.(); } catch (e) {}
        }
        __tmCancelSettingsStorePendingSave();
        __tmCancelSimpleStorePendingSave(MetaStore);
        __tmCancelSimpleStorePendingSave(WhiteboardStore);
        __tmCancelSimpleStorePendingSave(SemanticDateRecognizedStore);
        try {
            WhiteboardStore.touchDirty = false;
            WhiteboardStore.touchReason = '';
        } catch (e) {}
        try { SettingsStore.loaded = false; } catch (e) {}
        try { MetaStore.loaded = false; } catch (e) {}
        try { WhiteboardStore.loaded = false; } catch (e) {}
        try {
            SemanticDateRecognizedStore.loaded = false;
            SemanticDateRecognizedStore.loadingPromise = null;
        } catch (e) {}
        try { __tmInvalidateTaskSnapshotStoreCache(); } catch (e) {}
        try { __tmInvalidateTaskIndexStoreCache(); } catch (e) {}
        try { __tmInvalidateDocScopeCache(); } catch (e) {}
        try { __tmInvalidateCustomFieldDefsRuntimeCache(); } catch (e) {}
        if (typeof __tmInvalidateTaskSources === 'function') __tmInvalidateTaskSources();
        else __tmInvalidateAllSqlCaches();

        if (suppressStorageWrites) {
            await runWithStorageWritesSuppressed(() => SettingsStore.load({
                preserveCurrent: true,
                suppressStorageWrites,
                reason,
            }));
        } else {
            await SettingsStore.load({ preserveCurrent: true, reason });
        }
        try { state.__tmRefreshEnabledViewSettingsLight?.(); } catch (e) {}
        try { state.__tmRefreshViewSwitcherStyleSettingsLight?.(SettingsStore.data.viewSwitcherStyle); } catch (e) {}
        try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {}
        try { globalThis.__tmRefreshViewSwitcherControlsInPlace?.(state.modal); } catch (e) {}
        try { globalThis.__tmPointsPenaltyRuntimeRefresh?.({ reason: `sync:${reason}` }); } catch (e) {}
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { tasks: true, scope: true, duration: true }); } catch (e) {}
        try { globalThis.__tmRefreshShortcutSidebarEnabled?.(); } catch (e) {}
        const templateLibraryAfterReload = (() => {
            try { return JSON.stringify(SettingsStore?.data?.taskTemplateLibrary || null); } catch (e) { return ''; }
        })();
        if (templateLibraryAfterReload !== templateLibraryBeforeReload) {
            try {
                window.dispatchEvent(new CustomEvent('tm:task-templates-updated', { detail: { reason } }));
            } catch (e) {}
        }
        await globalThis.__tmProjectVisibility?.load(true);
        if (preserveSessionState) __tmRestoreManualRefreshSessionState(sessionSnapshot, { restoreCollapse: false });
        await runWithStorageWritesSuppressed(() => Promise.all([
            MetaStore.load({ suppressStorageWrites }),
            WhiteboardStore.load({ preferRemoteSameVersion: true, suppressStorageWrites }),
            SemanticDateRecognizedStore.load({ suppressStorageWrites }),
        ]));

        try { __tmClearThemeColorRuntimeCaches(); } catch (e) {}
        try { __tmApplyAppearanceThemeVars(); } catch (e) {}
        try { __tmApplyTaskCheckboxPriorityColorStyle(SettingsStore?.data?.taskCheckboxPriorityColorEnabled !== false); } catch (e) {}
        try { globalThis.__tmCalendar?.setSettingsStore?.(SettingsStore); } catch (e) {}
        try { await globalThis.__tmCalendar?.reloadHolidayCache?.(); } catch (e) {}
        // A data refresh must not tear down the live mobile Dock on every sync.
        // Notify the host only when the synced Dock settings actually changed;
        // manual refreshes still force the existing settings propagation path.
        const dockSettingsAfterReload = (() => {
            try {
                const runtimeMobile = __tmIsRuntimeMobileClient();
                return {
                    enabled: runtimeMobile
                        ? SettingsStore?.data?.mobileSidebarEnabled === true
                        : SettingsStore?.data?.dockSidebarEnabled !== false,
                    defaultViewMode: __tmGetDockDefaultViewValue(),
                };
            } catch (e) {
                return null;
            }
        })();
        const dockSettingsChanged = !!dockSettingsBeforeReload && !!dockSettingsAfterReload
            && (dockSettingsBeforeReload.enabled !== dockSettingsAfterReload.enabled
                || dockSettingsBeforeReload.defaultViewMode !== dockSettingsAfterReload.defaultViewMode);
        const isManualRefresh = reason.startsWith('manual');
        if (dockSettingsChanged || isManualRefresh) {
            try { __tmDispatchDockSettingsChanged(reason); } catch (e) {}
        }
        try { __tmRefreshShellEntrances(); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarInvalidateCustomFieldScope?.(); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarRefresh?.(); } catch (e) {}
        try { await runWithStorageWritesSuppressed(() => globalThis.__tmAI?.reloadData?.({ reason, suppressStorageWrites })); } catch (e) {
            try { console.warn('[task-horizon] synchronized AI data reload failed', e); } catch (e2) {}
        }

        let refreshedView = false;
        const liveModal = globalThis.__tmRuntimeState?.getModal?.() || state.modal;
        let hasLiveView = false;
        try {
            hasLiveView = globalThis.__tmRuntimeState?.hasLiveModal?.(liveModal)
                ?? (liveModal instanceof HTMLElement && document.body.contains(liveModal));
        } catch (e) {}
        const pluginVisible = typeof __tmIsPluginVisibleNow !== 'function' || __tmIsPluginVisibleNow();
        if (hasLiveView && pluginVisible) {
            refreshedView = await runWithStorageWritesSuppressed(() => __tmRefreshCore({
                silent: true,
                reason,
                preserveUi: true,
                skipSharedStateReload: true,
                suppressStorageWrites,
            }));
            if (refreshedView === true) {
                state.__tmSyncedDataReloadPending = false;
                if (suppressStorageWrites) {
                    try { __tmScheduleDerivedTaskCachesAfterSyncedRefresh(reason); } catch (e) {}
                }
            } else if (suppressStorageWrites) {
                state.__tmSyncedDataReloadPending = true;
            }
        } else if (hasLiveView) {
            // Keep storage hydration cheap while the tab is hidden. The next
            // activation will perform one visible refresh instead of rebuilding
            // the whole shell behind another SiYuan tab.
            state.__tmSyncedDataReloadPending = true;
        }
        try {
            if (state.settingsModal && document.body.contains(state.settingsModal)) showSettings();
        } catch (e) {}
        if (suppressStorageWrites) MetaStore.schedulePendingTaskHistorySave();
        try {
            window.dispatchEvent(new CustomEvent('tm:task-horizon-data-changed', {
                detail: { reason, refreshedView: refreshedView === true },
            }));
        } catch (e) {}
        return true;
    }

    globalThis.__taskHorizonReloadSyncedData = __tmReloadSyncedPluginData;

    async function __tmRefreshCore(options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        const silent = opt.silent === true;
        const commitView = opt.commitView !== false;
        const suppressStorageWrites = opt.suppressStorageWrites === true || globalThis.__tmSuppressStorageWrites === true;
        const reason = String(opt.reason || 'manual').trim() || 'manual';
        const preserveUi = opt.preserveUi !== false;
        const authoritativeDocumentOrder = reason === 'manual' || reason.startsWith('manual-');
        const deferIfDetailBusy = commitView && !authoritativeDocumentOrder && opt.deferIfDetailBusy !== false;
        const preserveExistingSiblingOrder = !authoritativeDocumentOrder
            && opt.preserveExistingSiblingOrder === true;
        // Foreground snapshot refresh owns the visible scope until it commits.
        if (state.__tmSyncRetryGeneration && state.__tmSyncRetryGeneration === state.__tmDocumentLoadGeneration) return false;
        if (state.isRefreshing || ((state.__tmBoardSnapshotPreview || __tmIsBoardScopePending()) && state.modal?.isConnected)) {
            return false;
        }
        const boardJob = state.__tmProgressiveViewRender?.viewportBound
            && state.__tmProgressiveViewRender.openToken === state.openToken ? state.__tmProgressiveViewRender : null;
        state.openToken = (Number(state.openToken) || 0) + 1;
        const refreshToken = Number(state.openToken) || 0;
        const generation = state.__tmDocumentLoadGeneration;
        const snapshot = preserveUi ? __tmCaptureRefreshUiState() : null;
        const mode = String(state.viewMode || '').trim();
        let refreshWriteProtectionSeed = new Map();
        let refreshMutationProjection = null;
        let _refreshHint = null;
        if (!silent) _refreshHint = hint(__tmT("task.refreshing"), 'info');

        state.isRefreshing = true;
        try {
            if (commitView && preserveUi && state.modal instanceof HTMLElement && document.body.contains(state.modal)) {
                try {
                    __tmSetInlineLoading(true, {
                        token: refreshToken,
                        reason: `refresh-core:${reason}`,
                        styleKind: 'topbar',
                        // Do not flash the top-right indicator for refreshes
                        // that complete within a frame or two. The calendar
                        // keeps its previous layout visible while data and
                        // month geometry settle; reveal the indicator only
                        // when the refresh is genuinely taking longer.
                        delayMs: 180,
                    });
                } catch (e) {}
            }
            try {
                refreshWriteProtectionSeed = __tmMergeRefreshPatchMap(
                    __tmCloneRefreshPatchMap(__tmBuildQueuedTaskFieldPatchMap({ statuses: ['queued', 'running'] })),
                    __tmBuildLocalRefreshWatermarkPatchMap()
                );
            } catch (e) {}
            try {
                refreshWriteProtectionSeed = __tmMergeRefreshPatchMap(
                    refreshWriteProtectionSeed,
                    __tmCloneRefreshPatchMap(__tmBuildQueuedTaskFieldPatchMap({ statuses: ['queued', 'running'] }))
                );
                refreshWriteProtectionSeed = __tmMergeRefreshPatchMap(
                    refreshWriteProtectionSeed,
                    __tmBuildLocalRefreshWatermarkPatchMap()
                );
                refreshMutationProjection = __tmBuildManualRefreshMutationProjection(refreshWriteProtectionSeed);
            } catch (e) {}
            try { __tmInvalidateAllSqlCaches(); } catch (e) {}
            try { window.__tmCalendarAllTasksCache = null; } catch (e) {}
            try { await __tmEnsureAllDocumentsLoaded(true); } catch (e) {}
            const skipSharedStateReload = opt.skipSharedStateReload === true;
            const syncedServerState = skipSharedStateReload
                ? false
                : await __tmMaybeSyncServerSharedStateOnManualRefresh();
            const reloadedWhiteboardState = skipSharedStateReload
                ? false
                : await __tmMaybeReloadWhiteboardSharedStateOnManualRefresh(syncedServerState, mode, reason);
            if (refreshToken !== state.openToken || generation !== state.__tmDocumentLoadGeneration) return false;
            const isCurrent = __tmCaptureRefreshLoadGuard();
            const loaded = await loadSelectedDocuments({
                skipRender: true,
                showInlineLoading: false,
                deferProjection: true,
                forceFreshTasks: true,
                forceRefreshScope: authoritativeDocumentOrder,
                skipPersistedScope: authoritativeDocumentOrder,
                skipResolvedDocIdsCache: authoritativeDocumentOrder,
                forceSyncFlowRank: authoritativeDocumentOrder || !preserveExistingSiblingOrder,
                preserveExistingSiblingOrder,
                source: `refresh-core:${reason}`,
                skipStorageWrites: suppressStorageWrites,
                insertedBlockIds: Array.isArray(opt.insertedBlockIds) ? opt.insertedBlockIds.slice() : [],
                deletedBlockIds: Array.isArray(opt.deletedBlockIds) ? opt.deletedBlockIds.slice() : [],
            });
            if (loaded === false || !isCurrent()) return false;
            try {
                await __tmReconcileCurrentGlobalWhiteboardAuthoritative({ forceFresh: true });
            } catch (e) {}
            if (!isCurrent()) return false;
            __tmApplyManualRefreshMutationProjection(refreshMutationProjection, `refresh-core:${reason}`);

            if (preserveUi && snapshot && __tmRefreshUiContextMatches(snapshot)) {
                try { __tmRestoreRefreshUiState(snapshot); } catch (e) {}
            }
            if (!silent && mode === 'timeline' && state.groupByDocName) {
                try {
                    const groupEntityIds = __tmBuildTaskRowModel()
                        .map((row) => __tmGetTimelineGroupEntity(row)?.entityId || '')
                        .filter(Boolean);
                    await __tmLoadDocExpectedMetaBatch(groupEntityIds, true);
                } catch (e) {}
            }
            try {
                await __tmSyncRemoteCollapsedSessionStateIfNeeded({
                    forceRemote: syncedServerState === true,
                });
            } catch (e) {}

            if (!isCurrent()) return false;
            let removedCount = 0;
            try {
                removedCount = Number(await __tmSyncWhiteboardFrozenTasksWithLiveTasks()) || 0;
            } catch (e) {}
            if (!isCurrent()) return false;
            // Apply filters once after all authoritative data, UI state and
            // whiteboard cleanup have settled.
            if (commitView) {
                try { __tmRecomputeTaskProjection({ reason: 'doc-group-refresh' }); } catch (e) {}
            }

            if (deferIfDetailBusy) {
                const barrier = __tmGetBusyTaskDetailBarrier();
                if (barrier) {
                    try {

                    } catch (e) {}
                    return false;
                }
            }

            if (commitView && mode === 'calendar' && globalThis.__tmCalendar && (typeof globalThis.__tmCalendar.requestRefresh === 'function' || typeof globalThis.__tmCalendar.refreshInPlace === 'function')) {
                try {
                    __tmRequestCalendarRefresh({
                        reason: `refresh-core:${reason}`,
                        main: true,
                        side: true,
                        flushTaskPanel: true,
                        hard: true,
                    }, { hard: true });
                } catch (e) { try { render(); } catch (e2) {} }
            } else if (commitView) {
                try {
                    __tmRefreshMainViewInPlace({
                        withFilters: false,
                        deferIfDetailBusy,
                        reason: `refresh-core:${reason}`,
                    });
                } catch (e) {
                    try { render(); } catch (e2) {}
                }
            }
            if (commitView && mode !== 'calendar'
                && typeof __tmHasMountedCalendarSideDock === 'function'
                && __tmHasMountedCalendarSideDock()) {
                try {
                    __tmRequestCalendarRefresh({
                        reason: `refresh-core:${reason}:side-dock`,
                        main: false,
                        side: true,
                        flushTaskPanel: false,
                        hard: true,
                    }, { hard: true });
                } catch (e) {}
            }
            try { __tmClearAutoRefreshDirtyFlags(); } catch (e) {}
            if (!suppressStorageWrites) {
                try {
                    globalThis.__tmTaskSnapshotService?.schedulePersist?.({
                        docIds: state.__tmLoadedDocIdsForTasks,
                        groupId: SettingsStore?.data?.currentGroupId || 'all',
                        queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                        delayMs: 420,
                    });
                } catch (e) {}
            }

            if (!silent) {
                const syncedLabel = syncedServerState ? __tmT("task.serverSharingConfigSynced") : (reloadedWhiteboardState ? __tmT("task.whiteboardSynced") : '');
                hint(removedCount > 0 ? __tmT("task.refreshCompleteCleanedUpFrozenTasks", { syncedLabel: syncedLabel, removedCount: removedCount }) : __tmT("task.refreshComplete", { syncedLabel: syncedLabel }), 'success');
            }
            return true;
        } catch (e) {
            if (!silent) {
                hint(__tmT("task.refreshFailed", { message: e.message }), 'error');
            }
            return false;
        } finally {
            state.isRefreshing = false;
            // A failed or deferred refresh can leave the same board mounted. Resume its
            // viewport checks without accepting a different task or projection revision.
            if (boardJob && boardJob === state.__tmProgressiveViewRender && state.openToken === refreshToken
                && boardJob.mode === state.viewMode && boardJob.boundBody === state.modal?.querySelector?.('.tm-body.tm-body--kanban')
                && boardJob.contextKey === __tmGetViewRenderWindowContextKey(boardJob.mode)) {
                boardJob.openToken = refreshToken;
                __tmScheduleKanbanProgressiveViewportCheck(boardJob);
            }
            if (!silent) __tmRemoveHint(_refreshHint);
            if (commitView && Number(state.uiInlineLoadingToken) === refreshToken) {
                try { __tmSetInlineLoading(false); } catch (e) {}
            }
            try { __tmFlushDeferredViewRefreshAfterTaskFieldWork(`refresh-core:${reason}:end`); } catch (e2) {}
        }
    }

    window.tmRefreshCalendarInPlace = async function(options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        try { window.__tmCalendarAllTasksCache = null; } catch (e) {}
        try { window.__tmCalendarDocsToGroupCache = null; } catch (e) {}
        try { window.__tmCalendarSidebarDocItemsCache = null; } catch (e) {}
        if (__tmRequestCalendarRefresh({
            reason: 'manual-calendar-light',
            main: true,
            side: true,
            flushTaskPanel: true,
            hard: opt.hard === true,
            layoutOnly: opt.layoutOnly === true,
        }, {
            hard: opt.hard === true,
            layoutOnly: opt.layoutOnly === true,
        })) {
            if (opt.silent !== true) {
                try { hint(__tmT("task.calendarRefreshed"), 'success'); } catch (e) {}
            }
            return true;
        }
        return await __tmRefreshCore({
            silent: opt.silent === true,
            reason: 'manual-calendar',
            preserveUi: true,
        });
    };

    window.tmRefresh = async function() {
        if (state.__tmSyncRetryGeneration && state.__tmSyncRetryGeneration === state.__tmDocumentLoadGeneration) return false;
        if (__tmIsBoardScopePending()) return false;
        if (state.__tmBoardSnapshotPreview) return await state.__tmBoardSnapshotPreview.refresh();
        return await __tmRefreshCore({
            silent: false,
            reason: 'manual',
            preserveUi: true,
        });
    };

    window.tmToggleTimelineMode = function() {
        const next = state.viewMode === 'timeline' ? 'list' : 'timeline';
        return window.tmSwitchViewMode(next);
    };

    window.tmToggleKanbanMode = function() {
        const next = state.viewMode === 'kanban' ? 'list' : 'kanban';
        return window.tmSwitchViewMode(next);
    };

    window.tmToggleCalendarMode = function() {
        const next = state.viewMode === 'calendar' ? 'list' : 'calendar';
        return window.tmSwitchViewMode(next);
    };

    window.tmToggleWhiteboardMode = function() {
        const next = state.viewMode === 'whiteboard' ? 'list' : 'whiteboard';
        return window.tmSwitchViewMode(next);
    };

    window.tmCalendarToggleSidebar = function() {
        try {
            if (state.viewMode !== 'calendar') return;
            if (!globalThis.__tmCalendar || typeof globalThis.__tmCalendar.toggleSidebar !== 'function') return;
            globalThis.__tmCalendar.toggleSidebar();
        } catch (e) {}
    };
