    function __tmResolveConfiguredQuickAddDocId() {
        const configured = String(SettingsStore.data.newTaskDocId || '').trim();
        if (!configured || configured === '__dailyNote__') return null;
        const exists = state.taskTree.some(d => d.id === configured) || state.allDocuments.some(d => d.id === configured);
        return exists ? configured : null;
    }

    function __tmResolveQuickAddRecentDocMeta(docId, fallback = null) {
        const id = String(docId || '').trim();
        if (!id || id === '__dailyNote__') return null;
        const fromAll = (Array.isArray(state.allDocuments) ? state.allDocuments : [])
            .find((doc) => String(doc?.id || '').trim() === id);
        const fromTree = (Array.isArray(state.taskTree) ? state.taskTree : [])
            .find((doc) => String(doc?.id || '').trim() === id);
        const fb = (fallback && typeof fallback === 'object') ? fallback : null;
        const name = String(fromAll?.name || fromTree?.name || fb?.name || '').trim() || __tmT("kernel.untitledDocument");
        const path = String(fromAll?.path || fromTree?.path || fb?.path || '').trim();
        return { id, name, path };
    }

    function __tmGetQuickAddRecentDocs() {
        const fromSettings = SettingsStore?.data?.quickAddRecentDocs;
        const raw = Array.isArray(fromSettings) ? fromSettings : Storage.get(__TM_QUICK_ADD_RECENT_DOCS_KEY, []);
        const list = __tmNormalizeQuickAddRecentDocs(raw);
        const seen = new Set();
        const out = [];
        list.forEach((entry) => {
            const id = String((typeof entry === 'object' ? entry?.id : entry) || '').trim();
            if (!id || id === '__dailyNote__' || seen.has(id)) return;
            const meta = __tmResolveQuickAddRecentDocMeta(id, entry);
            if (!meta) return;
            seen.add(id);
            out.push({
                ...meta,
                ts: Number(typeof entry === 'object' ? entry?.ts : 0) || 0,
            });
        });
        return out.slice(0, __TM_QUICK_ADD_RECENT_DOCS_LIMIT);
    }

    function __tmGetQuickAddLastLocation() {
        return __tmNormalizeQuickAddLastLocation(SettingsStore?.data?.quickAddLastLocation);
    }

    function __tmResolveQuickAddDocName(docId) {
        const id = String(docId || '').trim();
        if (!id) return __tmT("task.unknownDocument");
        const loaded = (Array.isArray(state.allDocuments) ? state.allDocuments : [])
            .find((doc) => String(doc?.id || '').trim() === id)
            || (Array.isArray(state.taskTree) ? state.taskTree : [])
                .find((doc) => String(doc?.id || '').trim() === id);
        const loadedName = String(loaded?.name || '').trim();
        if (loadedName) return loadedName;
        const recent = __tmGetQuickAddRecentDocs()
            .find((doc) => String(doc?.id || '').trim() === id);
        return String(recent?.name || '').trim() || __tmT("task.unknownDocument");
    }

    function __tmRememberQuickAddLocation(mode, docId = '') {
        const location = __tmNormalizeQuickAddLastLocation({ mode, docId });
        if (!location) return;
        SettingsStore.data.quickAddLastLocation = location;
        Storage.set(__TM_QUICK_ADD_LAST_LOCATION_KEY, location);
        if (location.mode === 'doc') {
            const meta = __tmResolveQuickAddRecentDocMeta(location.docId);
            if (meta) {
                const existing = __tmGetQuickAddRecentDocs()
                    .filter((entry) => String(entry?.id || '').trim() !== meta.id);
                const next = [{ ...meta, ts: Date.now() }, ...existing]
                    .slice(0, __TM_QUICK_ADD_RECENT_DOCS_LIMIT);
                SettingsStore.data.quickAddRecentDocs = __tmNormalizeQuickAddRecentDocs(next);
                Storage.set(__TM_QUICK_ADD_RECENT_DOCS_KEY, SettingsStore.data.quickAddRecentDocs);
            }
        }
        try { SettingsStore.save()?.catch?.(() => {}); } catch (e) {}
    }

    function __tmResolveDefaultDocId() {
        const configuredDocId = __tmResolveConfiguredQuickAddDocId();
        if (configuredDocId) return configuredDocId;
        if (state.activeDocId && state.activeDocId !== 'all' && !(typeof __tmIsDocTabCustomGroupActiveId === 'function' && __tmIsDocTabCustomGroupActiveId(state.activeDocId))) return state.activeDocId;
        if (state.taskTree && state.taskTree.length > 0) return state.taskTree[0].id;
        if (state.selectedDocIds && state.selectedDocIds.length > 0) return state.selectedDocIds[0];
        const cacheEnt = __tmQuickbarResolveConfiguredDocIds?.__cache;
        if (cacheEnt && Array.isArray(cacheEnt.ids) && (Date.now() - Number(cacheEnt.t || 0)) < 30000) {
            const cachedId = String(cacheEnt.ids.find((id) => String(id || '').trim()) || '').trim();
            if (cachedId) return cachedId;
        }
        return null;
    }

    async function __tmResolveDefaultDocIdAsync() {
        const directId = __tmResolveDefaultDocId();
        if (directId) return directId;
        try {
            const ids = await __tmQuickbarResolveConfiguredDocIds();
            const fallbackId = String((Array.isArray(ids) ? ids : []).find((id) => String(id || '').trim()) || '').trim();
            return fallbackId || null;
        } catch (e) {
            return null;
        }
    }

    async function __tmResolveQuickAddInitialLocation() {
        const configured = String(SettingsStore.data.newTaskDocId || '').trim();
        const fallbackDocId = String(await __tmResolveDefaultDocIdAsync() || '').trim();
        const mode = __tmNormalizeNewTaskDefaultLocationMode(SettingsStore.data.newTaskDefaultLocationMode);
        if (configured === '__dailyNote__') return { mode: 'dailyNote', docId: fallbackDocId };
        if (mode === 'dailyNote') return { mode: 'dailyNote', docId: fallbackDocId };
        if (mode === 'lastSelected') {
            const lastLocation = __tmGetQuickAddLastLocation();
            if (lastLocation?.mode === 'dailyNote') return { mode: 'dailyNote', docId: fallbackDocId };
            if (lastLocation?.mode === 'doc' && lastLocation.docId) return lastLocation;
        }
        return { mode: 'doc', docId: fallbackDocId };
    }

    function __tmResolveQuickAddDocId() {
        const configured = String(SettingsStore.data.newTaskDocId || '').trim();
        const mode = __tmNormalizeNewTaskDefaultLocationMode(SettingsStore.data.newTaskDefaultLocationMode);
        if (mode === 'dailyNote' || configured === '__dailyNote__') return __tmResolveDefaultDocId();
        const configuredDocId = __tmResolveConfiguredQuickAddDocId();
        if (configuredDocId) return configuredDocId;
        return __tmResolveDefaultDocId();
    }

    function __tmResolveQuickAddDefaultCompletionTime(referenceDate = new Date()) {
        if (SettingsStore.data.quickAddDefaultCompletionToday !== true) return '';
        return __tmNormalizeDateOnly(referenceDate);
    }

    function __tmResolveConfiguredDailyNoteNotebookId() {
        const configured = String(SettingsStore.data.newTaskDailyNoteNotebookId || '').trim();
        if (!configured) return '';
        const notebooks = Array.isArray(state.notebooks) ? state.notebooks : [];
        const exists = notebooks.some((item) => String(item?.id || item?.box || '').trim() === configured);
        return exists ? configured : '';
    }

    async function __tmResolveInsertedTaskBlockId(insertedId, options = {}) {
        const seedId = String(insertedId || '').trim();
        if (!seedId) return '';
        const opts = (options && typeof options === 'object') ? options : {};
        const defaultRetryDelays = [60, 160, 320, 640, 1000];
        const retryDelays = Array.isArray(opts.retryDelays)
            ? opts.retryDelays.map((value) => Math.max(0, Number(value) || 0))
            : defaultRetryDelays;
        const defaultMaxAttempts = retryDelays.length + 1;
        const maxAttempts = Math.max(1, Math.floor(Number(opts.maxAttempts ?? opts.attempts ?? defaultMaxAttempts) || defaultMaxAttempts));
        const fallbackToSeed = opts.fallbackToSeed !== false;
        const isTaskBlock = async (id) => {
            try {
                const rows = await API.getBlocksByIds([id]);
                const row = Array.isArray(rows) ? rows[0] : null;
                const ok = String(row?.id || '').trim() === id
                    && String(row?.type || '').trim() === 'i'
                    && String(row?.subtype || '').trim() === 't';
                return ok;
            } catch (e) {
                return false;
            }
        };
        if (await isTaskBlock(seedId)) {
            return seedId;
        }
        for (let i = 0; i < maxAttempts; i++) {
            try {
                const resolvedId = String(await API.getFirstTaskDescendantId(seedId, 6) || '').trim();
                if (resolvedId && await isTaskBlock(resolvedId)) {
                    return resolvedId;
                }
                const directTaskId = String(await API.getFirstTaskIdUnderBlock(seedId) || '').trim();
                if (directTaskId && await isTaskBlock(directTaskId)) {
                    return directTaskId;
                }
            } catch (e) {
            }
            if (i < maxAttempts - 1 && i < retryDelays.length && retryDelays[i] > 0) {
                await new Promise((resolve) => setTimeout(resolve, retryDelays[i]));
            }
        }
        if (!fallbackToSeed) {
            return '';
        }
        return seedId;
    }

    async function __tmPersistNewTaskAttrsOnce(taskId, patch, resolveId, options = {}) {
        const payload = (patch && typeof patch === 'object') ? patch : {};
        const opts = (options && typeof options === 'object') ? options : {};
        if (!Object.keys(payload).length) return String(taskId || '').trim();
        let currentId = String(taskId || '').trim();
        if (!currentId && resolveId) {
            currentId = String(await resolveId() || '').trim();
        }
        if (!currentId) throw new Error(__tmT("task.taskBlockNotFound"));
        const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
        if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteServiceIsNotReadyPatchtask"));
        const write = patchTask(currentId, payload, {
            ...opts,
            source: String(opts.source || 'create-task-attrs').trim() || 'create-task-attrs',
            background: opts.background === true,
            wait: opts.background === true ? false : opts.wait !== false,
            docId: String(opts.docId || '').trim(),
            skipFlush: opts.skipFlush === true,
            mirrorTaskAttrs: opts.mirrorTaskAttrs === true,
        });
        if (opts.background !== true) {
            await write;
        }
        return currentId;
    }

    function __tmUpsertLocalTask(task) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        const taskId = String(nextTask?.id || '').trim();
        const docId = String(nextTask?.docId || nextTask?.root_id || '').trim();
        if (!taskId || !docId || !nextTask) return;
        let upserted = false;
        try {
            upserted = !!globalThis.__tmTaskStore?.upsertLocal?.(nextTask, {
                status: 'local-upsert',
            });
        } catch (e) {}
        if (!upserted) return;
        const doc = (Array.isArray(state.taskTree) ? state.taskTree : []).find(d => String(d?.id || '').trim() === docId);
        if (!doc) return;
        if (!Array.isArray(doc.tasks)) doc.tasks = [];
        if (!doc.tasks.some((item) => String(item?.id || '').trim() === taskId)) {
            doc.tasks.push(nextTask);
        }
    }

    function __tmGenerateTempTaskId(prefix = 'task') {
        return `tm_tmp_${String(prefix || 'task').trim() || 'task'}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }

    function __tmIsOptimisticTempTaskId(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        const isSyntheticTempId = tid.startsWith('tm_tmp_');
        if (!isSyntheticTempId && !state.pendingInsertedTasks?.[tid]) return false;
        try {
            const identity = globalThis.__tmTaskIdentity?.get?.(tid);
            const committedId = String(identity?.realId || identity?.blockId || '').trim();
            if (committedId && !committedId.startsWith('tm_tmp_')) return false;
            const identityStatus = identity ? String(identity.status || '').trim() : '';
            if (identityStatus === 'committed') return false;
            const resolvedId = String(__tmResolveOptimisticTaskId(tid) || '').trim();
            if (resolvedId && resolvedId !== tid) return resolvedId.startsWith('tm_tmp_');
            return isSyntheticTempId || (!!state.pendingInsertedTasks?.[tid] && !!identity);
        } catch (e) {
            return isSyntheticTempId;
        }
    }

    function __tmGetOptimisticTaskIdRemapStore() {
        try {
            if (!state.__tmOptimisticTaskIdRemaps || typeof state.__tmOptimisticTaskIdRemaps !== 'object') {
                state.__tmOptimisticTaskIdRemaps = {};
            }
            return state.__tmOptimisticTaskIdRemaps;
        } catch (e) {
            return {};
        }
    }

    function __tmRememberOptimisticTaskIdRemap(tempId, realId) {
        const tmp = String(tempId || '').trim();
        const rid = String(realId || '').trim();
        if (!tmp || !rid || tmp === rid) return false;
        try {
            const store = __tmGetOptimisticTaskIdRemapStore();
            store[tmp] = {
                realId: rid,
                expiresAt: Date.now() + 120000,
            };
            Object.keys(store).forEach((key) => {
                const item = store[key];
                const expiresAt = Number(item?.expiresAt) || 0;
                if (expiresAt > 0 && expiresAt < Date.now()) delete store[key];
            });
        } catch (e) {}
        try { globalThis.__tmTaskIdentity?.commit?.(tmp, rid); } catch (e) {}
        return true;
    }

    function __tmResolveOptimisticTaskId(taskId) {
        let current = String(taskId || '').trim();
        if (!current) return '';
        const seen = new Set();
        try {
            const identityResolved = String(globalThis.__tmTaskIdentity?.resolve?.(current) || '').trim();
            if (identityResolved && identityResolved !== current) return identityResolved;
        } catch (e) {}
        try {
            const store = __tmGetOptimisticTaskIdRemapStore();
            for (let i = 0; i < 8; i += 1) {
                if (!current || seen.has(current)) break;
                seen.add(current);
                const item = store[current];
                const next = String((item && typeof item === 'object') ? item.realId : item || '').trim();
                if (!next || next === current) break;
                current = next;
            }
        } catch (e) {}
        return current;
    }

    function __tmResolveOptimisticTaskForLocalUse(taskId) {
        const rawId = String(taskId || '').trim();
        const resolvedId = __tmResolveOptimisticTaskId(rawId);
        const aliases = new Set([rawId, resolvedId].map((id) => String(id || '').trim()).filter(Boolean));
        try {
            const runtimeAliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(rawId);
            (Array.isArray(runtimeAliases) ? runtimeAliases : []).forEach((id) => {
                const nextId = String(id || '').trim();
                if (nextId) aliases.add(nextId);
            });
        } catch (e) {}
        let task = null;
        aliases.forEach((id) => {
            if (task) return;
            task = globalThis.__tmTaskBoundary?.getTask?.(id) || null;
        });
        aliases.forEach((id) => {
            if (task) return;
            task = (Array.isArray(state.filteredTasks) ? state.filteredTasks : [])
                .find((item) => String(item?.id || '').trim() === id) || null;
        });
        aliases.forEach((id) => {
            if (task) return;
            task = globalThis.__tmResolveTaskForCardEdit?.(id) || null;
        });
        const id = String((resolvedId && resolvedId !== rawId) ? resolvedId : (task?.id || resolvedId || rawId || '')).trim();
        return { id, task, rawId, resolvedId, aliases: Array.from(aliases) };
    }

    function __tmAttachOptimisticChildToParentCandidates(parentTask, parentTaskId, childTask, options = {}) {
        const child = (childTask && typeof childTask === 'object') ? childTask : null;
        const childId = String(child?.id || '').trim();
        if (!child || !childId) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const parentIds = new Set();
        [parentTaskId, parentTask?.id, __tmResolveOptimisticTaskId(parentTaskId), __tmResolveOptimisticTaskId(parentTask?.id)]
            .map((id) => String(id || '').trim())
            .filter(Boolean)
            .forEach((id) => parentIds.add(id));
        try {
            Array.from(parentIds).forEach((id) => {
                const aliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(id);
                (Array.isArray(aliases) ? aliases : []).forEach((aliasId) => {
                    const nextId = String(aliasId || '').trim();
                    if (nextId) parentIds.add(nextId);
                });
            });
        } catch (e) {}
        if (!parentIds.size) return false;
        const childIds = new Set([childId, __tmResolveOptimisticTaskId(childId)]
            .map((id) => String(id || '').trim())
            .filter(Boolean));
        try {
            const childAliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(childId);
            (Array.isArray(childAliases) ? childAliases : []).forEach((id) => {
                const nextId = String(id || '').trim();
                if (nextId) childIds.add(nextId);
            });
        } catch (e) {}
        let changed = false;
        const attachOne = (task) => {
            if (!(task && typeof task === 'object')) return;
            const tid = String(task.id || '').trim();
            if (tid && !parentIds.has(tid)) return;
            if (!Array.isArray(task.children)) task.children = [];
            const idx = task.children.findIndex((item) => childIds.has(String(item?.id || '').trim()));
            if (idx >= 0) {
                if (task.children[idx] !== child) {
                    task.children[idx] = { ...task.children[idx], ...child };
                    changed = true;
                }
                for (let i = task.children.length - 1; i >= 0; i -= 1) {
                    if (i === idx) continue;
                    if (childIds.has(String(task.children[i]?.id || '').trim())) {
                        task.children.splice(i, 1);
                        changed = true;
                    }
                }
                if (opts.atTop === true && idx > 0) {
                    const nextIdx = task.children.findIndex((item) => childIds.has(String(item?.id || '').trim()));
                    const [item] = task.children.splice(Math.max(0, nextIdx), 1);
                    task.children.unshift(item);
                    changed = true;
                }
                return;
            }
            if (opts.atTop === true) task.children.unshift(child);
            else task.children.push(child);
            changed = true;
        };
        attachOne(parentTask);
        parentIds.forEach((id) => {
            attachOne(state.flatTasks?.[id]);
            attachOne(state.pendingInsertedTasks?.[id]);
        });
        try {
            const walkTaskTree = (tasks) => {
                for (const task of (Array.isArray(tasks) ? tasks : [])) {
                    if (parentIds.has(String(task?.id || '').trim())) {
                        attachOne(task);
                        return true;
                    }
                    if (walkTaskTree(task?.children)) return true;
                }
                return false;
            };
            for (const doc of (Array.isArray(state.taskTree) ? state.taskTree : [])) {
                if (walkTaskTree(doc?.tasks)) break;
            }
        } catch (e) {}
        try {
            (Array.isArray(state.filteredTasks) ? state.filteredTasks : []).forEach((task) => {
                if (parentIds.has(String(task?.id || '').trim())) attachOne(task);
            });
        } catch (e) {}
        if (changed) {
            try { __tmInvalidateFilteredTaskDerivedStateCache(); } catch (e) {}
            try { state.listDomRenderSignature = ''; } catch (e) {}
        }
        return changed;
    }

    function __tmInsertTaskIntoDocLocal(task, options = {}) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        const opts = (options && typeof options === 'object') ? options : {};
        const taskId = String(nextTask?.id || '').trim();
        const docId = String(nextTask?.docId || nextTask?.root_id || '').trim();
        if (!nextTask || !taskId || !docId) return false;
        try {
            globalThis.__tmTaskStore?.upsertLocal?.(nextTask, { status: 'local-insert' });
        } catch (e) {}
        const doc = __tmEnsureLocalTaskDocEntry(docId, nextTask);
        if (!doc) return false;
        if (!Array.isArray(doc.tasks)) doc.tasks = [];
        if (doc.tasks.some((item) => String(item?.id || '').trim() === taskId)) return true;
        const insertBeforeId = String(opts.insertBeforeId || '').trim();
        if (insertBeforeId) {
            const idx = doc.tasks.findIndex((item) => String(item?.id || '').trim() === insertBeforeId);
            if (idx >= 0) {
                doc.tasks.splice(idx, 0, nextTask);
                return true;
            }
        }
        const insertAfterId = String(opts.insertAfterId || '').trim();
        if (insertAfterId) {
            const idx = doc.tasks.findIndex((item) => String(item?.id || '').trim() === insertAfterId);
            if (idx >= 0) {
                doc.tasks.splice(idx + 1, 0, nextTask);
                return true;
            }
        }
        if (opts.atTop === true) {
            doc.tasks.unshift(nextTask);
            return true;
        }
        doc.tasks.push(nextTask);
        return true;
    }

    function __tmEnsureLocalTaskDocEntry(docId, task = null) {
        const did = String(docId || '').trim();
        if (!did) return null;
        if (!Array.isArray(state.taskTree)) state.taskTree = [];
        const existing = state.taskTree.find((item) => String(item?.id || '').trim() === did);
        if (existing) return existing;
        const sourceTask = (task && typeof task === 'object') ? task : {};
        const docMeta = (Array.isArray(state.allDocuments) ? state.allDocuments : [])
            .find((doc) => String(doc?.id || '').trim() === did) || null;
        const normalizeAlias = (value) => {
            try {
                return typeof __tmNormalizeDocAliasValue === 'function'
                    ? __tmNormalizeDocAliasValue(value)
                    : String(value || '').trim();
            } catch (e) {
                return String(value || '').trim();
            }
        };
        const normalizeIcon = (value) => {
            try {
                return typeof __tmNormalizeDocIconValue === 'function'
                    ? __tmNormalizeDocIconValue(value)
                    : String(value || '').trim();
            } catch (e) {
                return String(value || '').trim();
            }
        };
        const docName = String(
            docMeta?.name
            || sourceTask.rawDocName
            || sourceTask.raw_doc_name
            || sourceTask.docName
            || sourceTask.doc_name
            || ''
        ).trim() || __tmT("kernel.untitledDocument");
        const doc = {
            id: did,
            name: docName,
            alias: normalizeAlias(docMeta?.alias),
            icon: normalizeIcon(docMeta?.icon),
            created: String(docMeta?.created || '').trim(),
            tasks: [],
        };
        state.taskTree.push(doc);
        try {
            if (typeof __tmSortDocEntriesByPinned === 'function') {
                state.taskTree = __tmSortDocEntriesByPinned(
                    state.taskTree,
                    String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all'
                );
            }
        } catch (e) {}
        try { __tmInvalidateFilteredTaskDerivedStateCache(); } catch (e) {}
        return state.taskTree.find((item) => String(item?.id || '').trim() === did) || doc;
    }

    function __tmBuildHeadingPatchFromPlacement(placement) {
        const heading = placement?.heading;
        const headingId = String(heading?.id || '').trim();
        if (!headingId) return null;
        const headingText = __tmNormalizeHeadingText(heading?.content || '');
        const rank = Number(heading?.rank);
        return {
            h2: headingText,
            h2Id: headingId,
            h2Rank: Number.isFinite(rank) ? rank : Number.NaN,
            h2Path: '',
            h2Sort: Number.NaN,
            h2Created: '',
        };
    }

    function __tmApplyHeadingPatchToTaskLocal(taskId, patch, source = 'create-task-heading-local') {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : null;
        if (!tid || !nextPatch) return false;
        try {
            return globalThis.__tmTaskStore?.patchLocal?.(tid, nextPatch, { source }) === true;
        } catch (e) {
            return false;
        }
    }

    function __tmRestoreTaskSubtreeIntoFlatMap(task) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        if (!nextTask) return false;
        __tmRestoreTaskFlatMap(nextTask);
        return true;
    }

    function __tmCollectLocalDocTasks(docTasks, target = []) {
        const out = Array.isArray(target) ? target : [];
        (Array.isArray(docTasks) ? docTasks : []).forEach((task) => {
            if (!task || typeof task !== 'object') return;
            out.push(task);
            if (Array.isArray(task.children) && task.children.length) {
                __tmCollectLocalDocTasks(task.children, out);
            }
        });
        return out;
    }

    function __tmRebuildLocalDocTree(docId) {
        const did = String(docId || '').trim();
        if (!did) return false;
        const doc = (Array.isArray(state.taskTree) ? state.taskTree : []).find((item) => String(item?.id || '').trim() === did);
        if (!doc || !Array.isArray(doc.tasks)) return false;
        const allTasks = __tmCollectLocalDocTasks(doc.tasks, []);
        if (!allTasks.length) return false;
        const idMap = new Map();
        allTasks.forEach((task) => {
            const tid = String(task?.id || '').trim();
            if (!tid) return;
            task.children = [];
            idMap.set(tid, task);
        });
        const rootTasks = [];
        allTasks.forEach((task) => {
            const tid = String(task?.id || '').trim();
            if (!tid) return;
            const parentTaskId = String(task?.parentTaskId || '').trim();
            if (parentTaskId && idMap.has(parentTaskId)) {
                idMap.get(parentTaskId).children.push(task);
            } else {
                rootTasks.push(task);
            }
        });
        const calcLevel = (tasks, level) => {
            (Array.isArray(tasks) ? tasks : []).forEach((task) => {
                if (!task || typeof task !== 'object') return;
                task.level = level;
                if (Array.isArray(task.children) && task.children.length) calcLevel(task.children, level + 1);
            });
        };
        // Keep the in-memory drag/drop insertion order here.
        // During optimistic moves, block_sort still reflects the old document layout
        // and would scramble the just-updated sibling order.
        calcLevel(rootTasks, 0);
        __tmAssignDocSeqByTree(rootTasks, 0);
        doc.tasks = rootTasks;
        try { globalThis.__tmTaskStore?.removeFlatByDoc?.(did); } catch (e) {}
        rootTasks.forEach((task) => __tmRestoreTaskFlatMap(task));
        return true;
    }

    function __tmAssignDocSeqByTree(tasks, startIndex = 0, options = null) {
        const opts = (options && typeof options === 'object') ? options : {};
        const preserveExistingFinite = opts.preserveExistingFinite === true;
        let nextIndex = Number.isFinite(Number(startIndex)) ? Math.max(0, Math.floor(Number(startIndex))) : 0;
        const walk = (list) => {
            (Array.isArray(list) ? list : []).forEach((task) => {
                if (!task || typeof task !== 'object') return;
                const existingDocSeq = Number(task?.docSeq ?? task?.doc_seq);
                if (preserveExistingFinite && Number.isFinite(existingDocSeq)) {
                    task.docSeq = existingDocSeq;
                    task.doc_seq = existingDocSeq;
                    nextIndex = Math.max(nextIndex, Math.floor(existingDocSeq) + 1);
                } else {
                    task.docSeq = nextIndex;
                    task.doc_seq = nextIndex;
                    nextIndex += 1;
                }
                if (Array.isArray(task.children) && task.children.length) walk(task.children);
            });
        };
        walk(tasks);
        return nextIndex;
    }

    function __tmSortTaskTreeByDocFlow(tasks) {
        const list = Array.isArray(tasks) ? tasks : [];
        list.sort(__tmCompareTasksByDocFlow);
        list.forEach((task) => {
            if (Array.isArray(task?.children) && task.children.length > 0) {
                __tmSortTaskTreeByDocFlow(task.children);
            }
        });
        return list;
    }

    function __tmCompareSiblingTasksByBlockOrder(a, b) {
        // A parent task can own multiple child NodeList blocks. When their per-list
        // sibling ranks collide, we must fall back to full document flow instead of
        // local block_sort only, otherwise reload/reconcile can scramble the merged
        // child array even though the document DOM order is already correct.
        return __tmCompareTasksByDocFlow(a, b);
    }

    function __tmSortTaskTreeBySiblingOrder(tasks) {
        const list = Array.isArray(tasks) ? tasks : [];
        list.sort(__tmCompareSiblingTasksByBlockOrder);
        list.forEach((task) => {
            if (Array.isArray(task?.children) && task.children.length > 0) {
                __tmSortTaskTreeBySiblingOrder(task.children);
            }
        });
        return list;
    }

    async function __tmResolveTaskSiblingOrderRanks(tasksByDoc, options = {}) {
        const source = tasksByDoc instanceof Map ? tasksByDoc : new Map();
        const rankMap = new Map();
        const tasksToOrderByDoc = new Map();
        const isCurrent = typeof options.isCurrent === 'function' ? options.isCurrent : () => true;

        const applyRanks = (taskIds, kind = 'local', options = {}) => {
            const rankKey = kind === 'parent' ? 'parentRank' : 'localRank';
            const force = options && typeof options === 'object' && options.force === true;
            (Array.isArray(taskIds) ? taskIds : []).forEach((taskId, index) => {
                const tid = String(taskId || '').trim();
                if (!tid) return;
                const prev = __tmGetTaskSiblingRankEntry(rankMap, tid) || {};
                const next = { ...prev };
                if (force || !Number.isFinite(Number(next?.[rankKey]))) {
                    next[rankKey] = index;
                }
                rankMap.set(tid, next);
            });
        };

        source.forEach((rawTasks, sourceDocId) => {
            const localCounters = new Map();
            const parentCounters = new Map();
            (Array.isArray(rawTasks) ? rawTasks : []).forEach((task) => {
                if (!task || __tmIsRecurringInstanceTask(task)) return;
                const taskId = String(task?.id || '').trim();
                if (!taskId) return;
                const docId = String(task?.root_id || task?.docId || sourceDocId || '').trim();
                const parentId = String(task?.parent_id || task?.parentId || '').trim();
                const parentTaskId = String(task?.parentTaskId || task?.parent_task_id || '').trim();
                if (docId && (parentId || parentTaskId)) {
                    if (!tasksToOrderByDoc.has(docId)) tasksToOrderByDoc.set(docId, []);
                    tasksToOrderByDoc.get(docId).push(task);
                }
                const prev = __tmGetTaskSiblingRankEntry(rankMap, taskId) || {};
                const next = { ...prev };
                if (parentId) {
                    const localRank = Number(localCounters.get(parentId) || 0);
                    if (!Number.isFinite(Number(next.localRank))) next.localRank = localRank;
                    localCounters.set(parentId, localRank + 1);
                }
                if (parentTaskId) {
                    const parentRank = Number(parentCounters.get(parentTaskId) || 0);
                    if (!Number.isFinite(Number(next.parentRank))) next.parentRank = parentRank;
                    parentCounters.set(parentTaskId, parentRank + 1);
                }
                rankMap.set(taskId, next);
            });
        });

        // One DOM snapshot gives the order of every list and parent in a
        // document. Never issue one DOM/SQL request per list or parent task.
        await __tmMapReadLimited(Array.from(tasksToOrderByDoc), async ([docId, tasks]) => {
            if (__tmShouldUseResolvedFlowRankForDoc(docId)) return;
            const localGroups = new Map();
            const parentGroups = new Map();
            tasks.forEach((task) => {
                const listId = String(task.parent_id || task.parentId || '').trim();
                const parentId = String(task.parentTaskId || task.parent_task_id || '').trim();
                [[localGroups, listId], [parentGroups, parentId]].forEach(([groups, id]) => {
                    if (!id) return;
                    if (!groups.has(id)) groups.set(id, []);
                    groups.get(id).push(task);
                });
            });
            const groupsToOrder = [...localGroups.values(), ...parentGroups.values()].filter((group) => group.length > 1);
            if (groupsToOrder.length === 0) return;
            let flowRanks = options.prefetchedOrders?.get(docId)?.flowRankMap
                || (options.flowRankMap instanceof Map ? options.flowRankMap : new Map());
            const hasRank = (task) => flowRanks.has(String(task.id)) && Number.isFinite(Number(flowRanks.get(String(task.id))));
            if (!groupsToOrder.every((group) => group.every(hasRank))) {
                const snapshot = await API.getDocEnhanceSnapshot(docId, 'h2', {
                    needH2: false, needFlow: true, forceFresh: true,
                });
                flowRanks = snapshot?.flowRankMap instanceof Map ? snapshot.flowRankMap : new Map();
            }
            if (!isCurrent() || flowRanks.size === 0) return;
            const applyGroup = (group, kind) => {
                // Keep the existing whole-group order if the document changed
                // during this read; mixing partial ranks can scramble siblings.
                if (!group.every(hasRank)) return;
                group.sort((a, b) => Number(flowRanks.get(String(a.id))) - Number(flowRanks.get(String(b.id))));
                applyRanks(group.map((task) => task.id), kind, { force: true });
            };
            localGroups.forEach((group) => applyGroup(group, 'local'));
            parentGroups.forEach((group) => applyGroup(group, 'parent'));
            await new Promise((resolve) => setTimeout(resolve, 0));
        }, 3, isCurrent);

        return rankMap;
    }

    function __tmCompareTasksBySiblingRankMap(a, b, rankMap = null) {
        const ranks = rankMap instanceof Map ? rankMap : null;
        const parentRankA = __tmGetTaskParentScopedRank(ranks, a);
        const parentRankB = __tmGetTaskParentScopedRank(ranks, b);
        const localRankA = __tmGetTaskLocalSiblingRank(ranks, a);
        const localRankB = __tmGetTaskLocalSiblingRank(ranks, b);
        const parentA = String(a?.parentTaskId || a?.parent_task_id || '').trim();
        const parentB = String(b?.parentTaskId || b?.parent_task_id || '').trim();
        const listA = String(a?.parent_id || a?.parentId || '').trim();
        const listB = String(b?.parent_id || b?.parentId || '').trim();
        const canCompareByParentRank = !!parentA && parentA === parentB;
        if (canCompareByParentRank) {
            if (Number.isFinite(parentRankA) && Number.isFinite(parentRankB) && parentRankA !== parentRankB) return parentRankA - parentRankB;
            if (Number.isFinite(parentRankA) && !Number.isFinite(parentRankB)) return -1;
            if (!Number.isFinite(parentRankA) && Number.isFinite(parentRankB)) return 1;
        }
        // When parent-level merged order is unavailable, same-list local ranks are
        // still safe within a single child NodeList.
        const canCompareByLocalSiblingRank = !!listA && listA === listB;
        if (canCompareByLocalSiblingRank) {
            if (Number.isFinite(localRankA) && Number.isFinite(localRankB) && localRankA !== localRankB) return localRankA - localRankB;
            if (Number.isFinite(localRankA) && !Number.isFinite(localRankB)) return -1;
            if (!Number.isFinite(localRankA) && Number.isFinite(localRankB)) return 1;
        }
        return __tmCompareSiblingTasksByBlockOrder(a, b);
    }

    function __tmSortTaskTreeBySiblingRankMap(tasks, rankMap = null) {
        const ranks = rankMap instanceof Map ? rankMap : null;
        const list = Array.isArray(tasks) ? tasks : [];
        list.sort((a, b) => __tmCompareTasksBySiblingRankMap(a, b, ranks));
        list.forEach((task) => {
            if (Array.isArray(task?.children) && task.children.length > 0) {
                __tmSortTaskTreeBySiblingRankMap(task.children, ranks);
            }
        });
        return list;
    }

    function __tmSortTaskTreeByExistingOrder(tasks, previousTasks, rankMap = null) {
        const list = Array.isArray(tasks) ? tasks : [];
        const previousList = Array.isArray(previousTasks) ? previousTasks : [];
        const ranks = rankMap instanceof Map ? rankMap : null;
        const previousById = new Map();
        const previousRankById = new Map();
        previousList.forEach((task, index) => {
            const taskId = String(task?.id || '').trim();
            if (!taskId || previousRankById.has(taskId)) return;
            previousRankById.set(taskId, index);
            previousById.set(taskId, task);
        });
        const currentIds = new Set(list.map((task) => String(task?.id || '').trim()).filter(Boolean));
        const hasSameSiblingIds = list.length === previousList.length
            && currentIds.size === list.length
            && previousRankById.size === previousList.length
            && Array.from(currentIds).every((taskId) => previousRankById.has(taskId));
        if (hasSameSiblingIds) {
            list.sort((a, b) => {
                const rankA = previousRankById.get(String(a?.id || '').trim());
                const rankB = previousRankById.get(String(b?.id || '').trim());
                return rankA - rankB;
            });
        } else {
            list.sort((a, b) => __tmCompareTasksBySiblingRankMap(a, b, ranks));
        }
        list.forEach((task) => {
            const taskId = String(task?.id || '').trim();
            const previousTask = taskId ? previousById.get(taskId) : null;
            if (Array.isArray(task?.children) && task.children.length > 0) {
                __tmSortTaskTreeByExistingOrder(task.children, previousTask?.children, ranks);
            }
        });
        return list;
    }

    function __tmResolveLocalTaskSiblings(targetTaskId) {
        const targetId = String(targetTaskId || '').trim();
        const targetInfo = __tmResolveOptimisticTaskForLocalUse(targetId);
        const targetTask = targetInfo.task || null;
        if (!targetId || !targetTask) return null;
        const parentTaskId = String(targetTask.parentTaskId || '').trim();
        if (parentTaskId) {
            const parentInfo = __tmResolveOptimisticTaskForLocalUse(parentTaskId);
            const parentTask = parentInfo.task || null;
            const parentId = String(parentInfo.id || parentTaskId).trim();
            if (!parentTask) return null;
            if (!Array.isArray(parentTask.children)) parentTask.children = [];
            return {
                list: parentTask.children,
                parentTaskId: parentId,
                parentTask,
                docId: String(parentTask.docId || parentTask.root_id || targetTask.docId || targetTask.root_id || '').trim(),
            };
        }
        const docId = String(targetTask.docId || targetTask.root_id || '').trim();
        const doc = (Array.isArray(state.taskTree) ? state.taskTree : []).find((item) => String(item?.id || '').trim() === docId);
        if (!doc) return null;
        if (!Array.isArray(doc.tasks)) doc.tasks = [];
        return {
            list: doc.tasks,
            parentTaskId: '',
            parentTask: null,
            docId,
            doc,
        };
    }

    function __tmInsertTaskBeforeLocal(task, targetTaskId) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        const targetId = String(targetTaskId || '').trim();
        const siblings = __tmResolveLocalTaskSiblings(targetId);
        if (!nextTask || !targetId || !siblings?.list) return false;
        const idx = siblings.list.findIndex((item) => String(item?.id || '').trim() === targetId);
        if (idx < 0) return false;
        __tmRestoreTaskSubtreeIntoFlatMap(nextTask);
        siblings.list.splice(idx, 0, nextTask);
        return true;
    }

    function __tmInsertTaskAfterLocal(task, targetTaskId) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        const targetId = String(targetTaskId || '').trim();
        const siblings = __tmResolveLocalTaskSiblings(targetId);
        if (!nextTask || !targetId || !siblings?.list) return false;
        const idx = siblings.list.findIndex((item) => String(item?.id || '').trim() === targetId);
        if (idx < 0) return false;
        __tmRestoreTaskSubtreeIntoFlatMap(nextTask);
        siblings.list.splice(idx + 1, 0, nextTask);
        return true;
    }

    function __tmInsertTaskAsChildLocal(task, parentTaskId, options = {}) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        const pid = String(parentTaskId || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        const parentInfo = __tmResolveOptimisticTaskForLocalUse(pid);
        const parentTask = parentInfo.task || null;
        const resolvedPid = String(parentInfo.id || pid).trim();
        if (!nextTask || !pid || !parentTask) return false;
        const parentLinkId = String(parentTask.id || resolvedPid || pid).trim();
        nextTask.parentTaskId = parentLinkId;
        nextTask.parent_task_id = parentLinkId;
        const nextId = String(nextTask.id || '').trim();
        const nextIds = new Set([nextId, __tmResolveOptimisticTaskId(nextId)]
            .map((id) => String(id || '').trim())
            .filter(Boolean));
        try {
            const aliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(nextId);
            (Array.isArray(aliases) ? aliases : []).forEach((id) => {
                const aliasId = String(id || '').trim();
                if (aliasId) nextIds.add(aliasId);
            });
        } catch (e) {}
        if (!Array.isArray(parentTask.children)) parentTask.children = [];
        __tmRestoreTaskSubtreeIntoFlatMap(nextTask);
        const existingIndex = parentTask.children.findIndex((item) => nextIds.has(String(item?.id || '').trim()));
        if (existingIndex >= 0) {
            parentTask.children[existingIndex] = { ...parentTask.children[existingIndex], ...nextTask };
            for (let i = parentTask.children.length - 1; i >= 0; i -= 1) {
                if (i !== existingIndex && nextIds.has(String(parentTask.children[i]?.id || '').trim())) {
                    parentTask.children.splice(i, 1);
                }
            }
            if (opts.atTop === true && existingIndex > 0) {
                const nextIndex = parentTask.children.findIndex((item) => nextIds.has(String(item?.id || '').trim()));
                const [item] = parentTask.children.splice(Math.max(0, nextIndex), 1);
                parentTask.children.unshift(item);
            }
        } else if (opts.atTop === true) {
            parentTask.children.unshift(nextTask);
        } else {
            parentTask.children.push(nextTask);
        }
        try { __tmAttachOptimisticChildToParentCandidates(parentTask, resolvedPid || pid, nextTask, { atTop: opts.atTop === true }); } catch (e) {}
        try {
            if (state.pendingInsertedTasks?.[nextId] || opts.preservePending === true) {
                const pendingTask = {
                    ...(state.pendingInsertedTasks?.[nextId] || {}),
                    ...nextTask,
                    parentTaskId: parentLinkId,
                    parent_task_id: parentLinkId,
                    expiresAt: state.pendingInsertedTasks?.[nextId]?.expiresAt || Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
                };
                globalThis.__tmTaskStore?.upsertLocal?.(pendingTask, {
                    pending: true,
                    expiresAt: pendingTask.expiresAt,
                    status: 'insert-task-as-child-local',
                });
            }
        } catch (e) {}
        if (opts.preserveCollapsed !== true) {
            try { state.collapsedTaskIds?.delete?.(pid); } catch (e) {}
            try { state.collapsedTaskIds?.delete?.(resolvedPid); } catch (e) {}
        }
        return true;
    }

    function __tmIsDocInCurrentTaskScope(docId) {
        const did = String(docId || '').trim();
        if (!did) return false;
        const loadedDocIds = Array.isArray(state.__tmLoadedDocIdsForTasks)
            ? state.__tmLoadedDocIdsForTasks
            : [];
        if (loadedDocIds.length > 0) {
            return loadedDocIds.some((id) => String(id || '').trim() === did);
        }
        return (Array.isArray(state.taskTree) ? state.taskTree : [])
            .some((doc) => String(doc?.id || '').trim() === did);
    }

    function __tmShouldIsolateCalendarTaskCreateRefresh() {
        if (String(state.viewMode || '').trim() === 'calendar') return true;
        try {
            return typeof __tmHasMountedCalendarSideDock === 'function' && __tmHasMountedCalendarSideDock();
        } catch (e) {
            return false;
        }
    }

    function __tmSyncCommittedCreatedTaskDateInCalendar(taskId) {
        const tid = String(taskId || '').trim();
        const isolateCalendarRefresh = __tmShouldIsolateCalendarTaskCreateRefresh();
        const mainCalendarActive = String(state.viewMode || '').trim() === 'calendar';
        const calendarSideDockVisible = !mainCalendarActive
            && typeof __tmHasMountedCalendarSideDock === 'function'
            && __tmHasMountedCalendarSideDock();
        if (!tid || !isolateCalendarRefresh) return false;
        const task = globalThis.__tmTaskBoundary?.getTask?.(tid);
        if (!task) return false;
        try { window.__tmCalendarAllTasksCache = null; } catch (e) {}
        try {
            const calendarApi = globalThis.__tmCalendar;
            if (typeof calendarApi?.syncTaskDatePatchInPlace !== 'function') return false;
            calendarApi.syncTaskDatePatchInPlace(tid, {
                startDate: String(task.startDate || task.start_date || '').trim(),
                completionTime: String(task.completionTime || task.completion_time || '').trim(),
                taskDateColor: String(task.taskDateColor || task.task_date_color || '').trim(),
            }, {
                main: mainCalendarActive,
                side: calendarSideDockVisible,
                allowAdd: true,
                sideSourceRefresh: false,
                reason: 'task-create-commit-date-patch',
            });
            return true;
        } catch (e) {
            return false;
        }
    }

    function __tmGetMoveTargetHeadingMeta(payload = {}) {
        const targetTask = globalThis.__tmTaskBoundary?.getTask?.(String(payload.targetTaskId || '').trim()) || null;
        const rank0 = Number(payload.targetHeadingRank);
        return {
            h2Id: String(payload.targetHeadingId || targetTask?.h2Id || '').trim(),
            h2: String(payload.targetHeading || targetTask?.h2 || '').trim(),
            h2Rank: Number.isFinite(rank0) ? rank0 : Number(targetTask?.h2Rank),
        };
    }

    function __tmGetQuickAddVisibleOptionCustomFieldDefs(docId = state?.quickAdd?.docId) {
        const targetDocId = String(docId || '').trim();
        const defs = __tmGetCustomFieldDefs().filter((field) => {
            const type = String(field?.type || '').trim();
            return field?.enabled !== false
                && __tmIsCustomFieldApplicableToDoc(field, targetDocId)
                && (type === 'text' || type === 'date' || (Array.isArray(field?.options)
                    && field.options.some((option) => String(option?.id || '').trim())));
        });
        // Follow the existing column visibility and document/group scope settings.
        const order = Array.isArray(SettingsStore.data.columnOrder)
            ? SettingsStore.data.columnOrder
            : __tmGetDefaultColumnOrder();
        const visibleKeys = new Set(order.map(key => String(key || '').trim()));
        return defs.filter(field => visibleKeys.has(__tmBuildCustomFieldColumnKey(field.id)));
    }

    async function __tmRefreshQuickAddCustomFieldScope(docId = '') {
        try {
            if (typeof __tmRefreshCustomFieldScopeMembership === 'function') {
                await __tmRefreshCustomFieldScopeMembership();
            }
        } catch (e) {}
        return __tmGetQuickAddVisibleOptionCustomFieldDefs(docId);
    }

    function __tmNormalizeQuickAddCustomFieldValues(input) {
        const fields = __tmGetQuickAddVisibleOptionCustomFieldDefs();
        if (typeof __tmNormalizeCreateTaskCustomFieldValues === 'function') {
            return __tmNormalizeCreateTaskCustomFieldValues(input, { customFieldDefs: fields, includeText: true });
        }
        return {};
    }

    function __tmApplyOptimisticDocTask(payload = {}) {
        const docId = String(payload.docId || '').trim();
        const tempId = String(payload.tempId || '').trim();
        const clientId = String(payload.clientId || '').trim();
        const content = String(payload.content || '').trim();
        if (!docId || !tempId || !content) return null;
        try {
            globalThis.__tmTaskIdentity?.remember?.({
                clientId,
                tempId,
                kind: 'task',
                status: 'optimistic',
            });
        } catch (e) {}
        const docName = state.allDocuments.find((d) => String(d?.id || '').trim() === docId)?.name || __tmT("task.unknownDocument");
        const pr0 = String(payload.priority ?? '').trim();
        const prMap = { '高': 'high', '中': 'medium', '低': 'low', '无': '', 'none': '' };
        const priority = Object.prototype.hasOwnProperty.call(prMap, pr0) ? prMap[pr0] : pr0;
        const statusOptions = __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []);
        const requestedStatusId = String(payload.customStatus || '').trim();
        const requestedStatusOption = requestedStatusId ? __tmFindStatusOptionById(requestedStatusId, statusOptions) : null;
        const initialMarker = requestedStatusOption
            ? __tmNormalizeTaskStatusMarker(requestedStatusOption.marker, __tmGuessStatusOptionDefaultMarker(requestedStatusOption))
            : ' ';
        const customFieldValues = typeof __tmNormalizeCreateTaskCustomFieldValues === 'function'
            ? __tmNormalizeCreateTaskCustomFieldValues(payload.customFieldValues, { includeText: true })
            : {};
        let repeatPatch = null;
        if (payload.repeatRule && typeof payload.repeatRule === 'object' && typeof __tmBuildTaskRepeatRuleMetaPatch === 'function') {
            try {
                repeatPatch = __tmBuildTaskRepeatRuleMetaPatch({
                    startDate: String(payload.startDate || '').trim(),
                    completionTime: String(payload.completionTime || '').trim(),
                    repeatRule: '',
                    repeatState: payload.repeatState,
                }, payload.repeatRule);
            } catch (e) {}
        }
        const optimisticStartDate = String(repeatPatch?.startDate ?? payload.startDate ?? '').trim();
        const optimisticCompletionTime = String(repeatPatch?.completionTime ?? payload.completionTime ?? '').trim();
        const nextTask = {
            id: tempId,
            clientId,
            __tmClientId: clientId,
            done: __tmIsTaskMarkerDone(initialMarker),
            pinned: payload.pinned !== undefined ? !!payload.pinned : !!SettingsStore.data.pinNewTasksByDefault,
            content,
            markdown: `- [${initialMarker}] ${content}`,
            priority: priority || '',
            duration: '',
            remark: String(payload.remark || ''),
            ...(Array.isArray(payload.attachments) && payload.attachments.length
                ? { attachments: __tmNormalizeTaskAttachmentPaths(payload.attachments) } : {}),
            startDate: optimisticStartDate,
            start_date: optimisticStartDate,
            dateMode: payload.dateMode === 'rollup' ? 'rollup' : 'manual',
            completionTime: optimisticCompletionTime,
            completion_time: optimisticCompletionTime,
            taskCompleteAt: payload.taskCompleteAt || '',
            task_complete_at: payload.taskCompleteAt || '',
            customTime: '',
            customStatus: String(payload.customStatus || '').trim(),
            customFieldValues,
            repeatRule: repeatPatch?.repeatRule || __tmNormalizeTaskRepeatRule(''),
            repeat_rule: repeatPatch?.repeatRule || __tmNormalizeTaskRepeatRule(''),
            repeatState: repeatPatch?.repeatState || __tmNormalizeTaskRepeatState(payload.repeatState),
            repeat_state: repeatPatch?.repeatState || __tmNormalizeTaskRepeatState(payload.repeatState),
            taskMarker: initialMarker,
            task_marker: initialMarker,
            docName,
            root_id: docId,
            docId,
            parent_id: '',
            parentTaskId: '',
            parent_task_id: '',
            h2: __tmNormalizeHeadingText(payload.targetHeading || payload.h2 || ''),
            h2Id: String(payload.targetHeadingId || payload.h2Id || '').trim(),
            h2Rank: Number.isFinite(Number(payload.targetHeadingRank ?? payload.h2Rank)) ? Number(payload.targetHeadingRank ?? payload.h2Rank) : Number.NaN,
            h2Path: '',
            h2Sort: Number.NaN,
            h2Created: '',
            created: new Date().toISOString(),
            updated: new Date().toISOString(),
            children: [],
            level: 0,
        };
        try { normalizeTaskFields(nextTask, docName); } catch (e) {}
        if (String(nextTask.completionTime || '').trim() || String(nextTask.startDate || '').trim() || String(nextTask.customTime || '').trim()) {
            try { __tmMarkVisibleDateFallbackTask(tempId); } catch (e) {}
        }
        let insertedPending = false;
        try {
            insertedPending = !!globalThis.__tmTaskStore?.createPendingTask?.(nextTask, {
                clientId,
                tempId,
                kind: 'task',
                status: 'optimistic',
                expiresAt: Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
            });
        } catch (e) {}
        if (!insertedPending) return null;
        const projectIntoCurrentScope = __tmIsDocInCurrentTaskScope(docId);
        if (projectIntoCurrentScope) {
            __tmInsertTaskIntoDocLocal(nextTask, {
                atTop: payload.atTop === true,
                insertBeforeId: String(payload.insertBeforeId || '').trim(),
                insertAfterId: String(payload.insertAfterId || '').trim(),
            });
        }
        return nextTask;
    }

    function __tmRemoveTaskFromLocalState(taskId, options = {}) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const aliases = new Set([tid]);
        try {
            const runtimeAliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(tid);
            (Array.isArray(runtimeAliases) ? runtimeAliases : []).forEach((id) => {
                const nextId = String(id || '').trim();
                if (nextId) aliases.add(nextId);
            });
        } catch (e) {}
        try {
            const resolvedId = String(__tmResolveOptimisticTaskId?.(tid) || '').trim();
            if (resolvedId) aliases.add(resolvedId);
        } catch (e) {}
        let removed = false;
        try {
            aliases.forEach((aliasId) => {
                if (globalThis.__tmTaskStore?.removeLocal?.(aliasId, {
                    source: String(opts.source || 'remove-task-local-state').trim() || 'remove-task-local-state',
                })) {
                    removed = true;
                }
            });
        } catch (e) {}
        const removeRecursive = (list) => {
            if (!Array.isArray(list)) return false;
            let changed = false;
            for (let i = list.length - 1; i >= 0; i -= 1) {
                const item = list[i];
                if (aliases.has(String(item?.id || '').trim())) {
                    list.splice(i, 1);
                    changed = true;
                    continue;
                }
                if (removeRecursive(item?.children)) changed = true;
            }
            return changed;
        };
        try {
            state.taskTree.forEach((doc) => {
                if (removeRecursive(doc?.tasks)) removed = true;
            });
        } catch (e) {}
        if (opts.recalc !== false) {
            try { recalcStats(); } catch (e) {}
        }
        if (opts.filter !== false) {
            try { __tmRecomputeTaskProjection({ reason: 'local-task-remove' }); } catch (e) {}
        }
        return removed;
    }

    function __tmCommitOptimisticTaskId(tempId, realId, options = {}) {
        const tmp = String(tempId || '').trim();
        const rid = String(realId || '').trim();
        if (!tmp || !rid || tmp === rid) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        try { __tmRememberOptimisticTaskIdRemap(tmp, rid); } catch (e) {}
        try { __tmTransferVisibleDateFallbackTaskId(tmp, rid); } catch (e) {}
        const wasDeletedBeforeCommit = __tmIsPendingDeletedTaskId(tmp) || __tmIsPendingDeletedTaskId(rid);
        let remappedLocal = false;
        try {
            remappedLocal = !!globalThis.__tmTaskStore?.commitTaskId?.(tmp, rid, {
                clientId: String(opts.clientId || '').trim(),
                blockId: rid,
                keepPending: true,
            });
        } catch (e) {}
        if (!remappedLocal) {
            try { __tmRemapTaskId(tmp, rid); } catch (e) { return false; }
        }
        if (wasDeletedBeforeCommit) {
            try { __tmRememberPendingDeletedTaskIds([tmp, rid], { source: 'create-commit-after-delete' }); } catch (e) {}
            try { __tmRemoveTaskFromLocalState(tmp, { recalc: false, filter: false }); } catch (e) {}
            try { __tmRemoveTaskFromLocalState(rid, { recalc: false, filter: false }); } catch (e) {}
            try { __tmRemoveTaskFromFilteredLocalState(tmp); } catch (e) {}
            try { __tmRemoveTaskFromFilteredLocalState(rid); } catch (e) {}
            try { __tmRemoveTaskDomNodes(tmp); } catch (e) {}
            try { __tmRemoveTaskDomNodes(rid); } catch (e) {}
            return true;
        }
        try { __tmRemapOptimisticTaskDomId(tmp, rid); } catch (e) {}
        try { __tmRemapWhiteboardTaskId?.(tmp, rid, { persist: false }); } catch (e) {}
        try { __tmSyncCommittedCreatedTaskDateInCalendar(rid); } catch (e) {}
        try {
            ['detailTaskId', 'kanbanDetailTaskId', 'kanbanDetailAnchorTaskId', 'timerFocusTaskId'].forEach((key) => {
                if (String(state[key] || '').trim() === tmp) state[key] = rid;
            });
        } catch (e) {}
        try {
            const task = globalThis.__tmTaskBoundary?.getTask?.(rid) || null;
            const identity = globalThis.__tmTaskIdentity?.get?.(rid)
                || globalThis.__tmTaskIdentity?.get?.(tmp)
                || null;
            globalThis.__tmTaskStore?.applyMutation?.({
                type: 'commitTaskId',
                phase: 'commit',
                taskId: rid,
                tempId: tmp,
                realId: rid,
                clientId: String(opts.clientId || identity?.clientId || task?.clientId || task?.__tmClientId || '').trim(),
                parentTaskId: String(opts.parentTaskId || task?.parentTaskId || task?.parent_task_id || '').trim(),
                docId: String(task?.docId || task?.root_id || '').trim(),
                source: String(opts.source || 'commit-optimistic-task-id').trim() || 'commit-optimistic-task-id',
            }, {
                applyLocal: false,
            });
        } catch (e) {}
        try {
            const task = globalThis.__tmTaskBoundary?.getTask?.(rid) || null;
            __tmRefreshCommittedOptimisticTaskScore(rid, { parentTaskId: task?.parentTaskId || '' }).catch(() => null);
        } catch (e) {}
        return true;
    }

    async function __tmRefreshCommittedOptimisticTaskScore(taskId, options = {}) {
        const tid = String(taskId || '').trim();
        if (!tid) return null;
        if (__tmIsPendingDeletedTaskId(tid)) return null;
        const opts = (options && typeof options === 'object') ? options : {};
        let latest = null;
        try { latest = await __tmBuildTaskLikeFromBlockId(tid); } catch (e) { latest = null; }
        const local = globalThis.__tmTaskBoundary?.getTask?.(tid) || null;
        const task = (latest && typeof latest === 'object')
            ? latest
            : ((local && typeof local === 'object') ? local : null);
        if (!task) return null;
        const parentTaskId = String(opts.parentTaskId || local?.parentTaskId || task.parentTaskId || '').trim();
        if (parentTaskId) {
            task.parentTaskId = parentTaskId;
            task.parent_task_id = parentTaskId;
        }
        if (local && typeof local === 'object') {
            ['docId', 'root_id', 'docName', 'h2', 'h2Id', 'h2Rank', 'level', 'docSeq', 'doc_seq'].forEach((key) => {
                if (task[key] == null || String(task[key] || '').trim() === '') task[key] = local[key];
            });
        }
        try { normalizeTaskFields(task, task.docName || local?.docName || __tmT("kernel.untitledDocument")); } catch (e) {}
        try { task.priorityScore = __tmEnsureTaskPriorityScore(task, { force: true }); } catch (e) {}
        let upserted = false;
        try {
            upserted = !!globalThis.__tmTaskStore?.upsertLocal?.(task, {
                pending: !!state.pendingInsertedTasks?.[tid],
                expiresAt: state.pendingInsertedTasks?.[tid]?.expiresAt || Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
                status: 'committed-score-refresh',
            });
        } catch (e) {}
        if (!upserted) {
            try { globalThis.__tmTaskStore?.upsertLocal?.(task, { status: 'keep-pending-attrs' }); } catch (e) {}
            try {
                const syncTreeTask = (list) => {
                    if (!Array.isArray(list)) return false;
                    for (let i = 0; i < list.length; i += 1) {
                        const item = list[i];
                        if (!item || typeof item !== 'object') continue;
                        if (String(item.id || '').trim() === tid) {
                            list[i] = {
                                ...item,
                                ...task,
                                children: Array.isArray(task.children) && task.children.length
                                    ? task.children
                                    : (Array.isArray(item.children) ? item.children : []),
                            };
                            return true;
                        }
                        if (syncTreeTask(item.children)) return true;
                    }
                    return false;
                };
                (Array.isArray(state.taskTree) ? state.taskTree : []).some((doc) => syncTreeTask(doc?.tasks));
            } catch (e) {}
            try {
                if (state.pendingInsertedTasks?.[tid]) {
                    globalThis.__tmTaskStore?.upsertLocal?.({
                        ...state.pendingInsertedTasks[tid],
                        ...task,
                        expiresAt: state.pendingInsertedTasks[tid].expiresAt || Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
                    }, {
                        pending: true,
                        expiresAt: state.pendingInsertedTasks[tid].expiresAt || Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
                        status: 'keep-pending-attrs',
                    });
                }
            } catch (e) {}
        }
        try {
            const parent = parentTaskId ? (globalThis.__tmTaskBoundary?.getTask?.(parentTaskId) || null) : null;
            if (parent && Array.isArray(parent.children)) {
                const idx = parent.children.findIndex((child) => String(child?.id || '').trim() === tid);
                if (idx >= 0) parent.children[idx] = { ...parent.children[idx], ...task };
            }
        } catch (e) {}
        return task;
    }

    function __tmRemapOptimisticTaskDomId(tempId, realId) {
        const tmp = String(tempId || '').trim();
        const rid = String(realId || '').trim();
        if (!tmp || !rid || tmp === rid) return false;
        const escTmp = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(tmp)
            : tmp.replace(/["\\]/g, '\\$&');
        const replaceAttrValue = (el, attrName) => {
            try {
                if (!(el instanceof Element) || !el.hasAttribute(attrName)) return;
                const value = String(el.getAttribute(attrName) || '');
                if (value === tmp) {
                    el.setAttribute(attrName, rid);
                    return;
                }
                if (value.includes(tmp)) {
                    el.setAttribute(attrName, value.split(tmp).join(rid));
                }
            } catch (e) {}
        };
        const replaceElementTaskRefs = (el) => {
            replaceAttrValue(el, 'data-id');
            replaceAttrValue(el, 'data-task-id');
            replaceAttrValue(el, 'data-tm-detail-task-id');
            replaceAttrValue(el, 'data-tm-detail-id');
            replaceAttrValue(el, 'data-tm-detail-subtask-content');
            replaceAttrValue(el, 'data-tm-detail-open-child');
            replaceAttrValue(el, 'data-tm-detail-subtask-action');
            replaceAttrValue(el, 'data-tm-detail-subtask-menu');
            replaceAttrValue(el, 'data-tm-task-id');
            replaceAttrValue(el, 'data-parent-task-id');
            replaceAttrValue(el, 'data-tm-parent-task-id');
            replaceAttrValue(el, 'aria-controls');
            replaceAttrValue(el, 'href');
            replaceAttrValue(el, 'value');
            try {
                if (el.__tmTaskDetailTaskId === tmp) el.__tmTaskDetailTaskId = rid;
                if (el.__tmTaskDetailTask && String(el.__tmTaskDetailTask.id || '').trim() === tmp) {
                    el.__tmTaskDetailTask = { ...el.__tmTaskDetailTask, id: rid };
                }
            } catch (e) {}
        };
        try {
            document.querySelectorAll(
                `[data-id="${escTmp}"], [data-task-id="${escTmp}"], [data-tm-detail-task-id="${escTmp}"], [data-tm-detail-id="${escTmp}"], [data-tm-detail-subtask-content="${escTmp}"], [data-tm-detail-open-child="${escTmp}"], [data-tm-detail-subtask-action="${escTmp}"], [data-tm-detail-subtask-menu="${escTmp}"], [data-tm-task-id="${escTmp}"], [data-parent-task-id="${escTmp}"], [data-tm-parent-task-id="${escTmp}"]`
            ).forEach((el) => {
                replaceElementTaskRefs(el);
            });
        } catch (e) {}
        try {
            document.querySelectorAll('[data-tm-detail-task-id], [data-tm-detail-id], [aria-controls], input[value], button[value]').forEach((el) => {
                replaceElementTaskRefs(el);
            });
        } catch (e) {}
        try {
            document.querySelectorAll('.tm-task-checkbox[onchange]').forEach((el) => {
                replaceAttrValue(el, 'onchange');
            });
        } catch (e) {}
        try {
            document.querySelectorAll('[onclick],[oncontextmenu],[ondragstart],[ondragenter],[ondragover],[ondrop]').forEach((el) => {
                replaceAttrValue(el, 'onclick');
                replaceAttrValue(el, 'oncontextmenu');
                replaceAttrValue(el, 'ondragstart');
                replaceAttrValue(el, 'ondragenter');
                replaceAttrValue(el, 'ondragover');
                replaceAttrValue(el, 'ondrop');
            });
        } catch (e) {}
        return true;
    }

    function __tmCaptureTaskLocalSnapshot(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return null;
        let foundTask = null;
        let parentTaskId = '';
        let docId = '';
        let index = -1;
        const walk = (list, ownerDocId, ownerParentId) => {
            if (!Array.isArray(list)) return false;
            const idx = list.findIndex((item) => String(item?.id || '').trim() === tid);
            if (idx >= 0) {
                foundTask = list[idx];
                parentTaskId = String(ownerParentId || '').trim();
                docId = String(ownerDocId || foundTask?.docId || foundTask?.root_id || '').trim();
                index = idx;
                return true;
            }
            return list.some((item) => walk(item?.children, ownerDocId, item?.id));
        };
        (Array.isArray(state.taskTree) ? state.taskTree : []).some((doc) => walk(doc?.tasks, doc?.id, ''));
        if (!foundTask) {
            foundTask = globalThis.__tmTaskBoundary?.getTask?.(tid) || null;
            if (foundTask && typeof foundTask === 'object') {
                parentTaskId = String(foundTask.parentTaskId || foundTask.parent_task_id || '').trim();
                docId = String(foundTask.docId || foundTask.root_id || '').trim();
                if (parentTaskId) {
                    const parent = globalThis.__tmTaskBoundary?.getTask?.(parentTaskId) || null;
                    if (Array.isArray(parent?.children)) {
                        index = parent.children.findIndex((item) => String(item?.id || '').trim() === tid);
                    }
                }
            }
        }
        if (!foundTask) return null;
        return {
            task: foundTask,
            taskId: tid,
            parentTaskId,
            docId,
            index,
            detailSelected: String(state.detailTaskId || '').trim() === tid
                || (globalThis.__tmRuntimeState?.resolveOptimisticTaskId?.(state.detailTaskId) === globalThis.__tmRuntimeState?.resolveOptimisticTaskId?.(tid)),
        };
    }

    function __tmRestoreTaskFlatMap(task) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        if (!nextTask) return;
        const taskId = String(nextTask.id || '').trim();
        if (!taskId) return;
        let upserted = false;
        try {
            upserted = !!globalThis.__tmTaskStore?.upsertLocal?.(nextTask, {
                status: 'restore-flat-map',
            });
        } catch (e) {}
        if (!upserted) return;
        const children = Array.isArray(nextTask.children) ? nextTask.children : [];
        children.forEach((child) => __tmRestoreTaskFlatMap(child));
    }

    function __tmCollectTaskTreeIdsForScheduleCleanup(taskLike, fallbackIds = []) {
        const out = [];
        const seen = new Set();
        const pushId = (value) => {
            const id = String(value || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            out.push(id);
        };
        const walk = (task) => {
            if (!task || typeof task !== 'object') return;
            pushId(task.id);
            const children = Array.isArray(task.children) ? task.children : [];
            children.forEach(walk);
        };
        walk(taskLike);
        (Array.isArray(fallbackIds) ? fallbackIds : [fallbackIds]).forEach(pushId);
        return out;
    }

    function __tmRemoveTaskFromFilteredLocalState(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        const aliases = new Set([tid]);
        try {
            const runtimeAliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(tid);
            (Array.isArray(runtimeAliases) ? runtimeAliases : []).forEach((id) => {
                const nextId = String(id || '').trim();
                if (nextId) aliases.add(nextId);
            });
        } catch (e) {}
        try {
            const resolvedId = String(__tmResolveOptimisticTaskId?.(tid) || '').trim();
            if (resolvedId) aliases.add(resolvedId);
        } catch (e) {}
        const removeRecursive = (list) => {
            if (!Array.isArray(list)) return false;
            let removed = false;
            for (let i = list.length - 1; i >= 0; i -= 1) {
                const item = list[i];
                if (aliases.has(String(item?.id || '').trim())) {
                    list.splice(i, 1);
                    removed = true;
                    continue;
                }
                if (removeRecursive(item?.children)) removed = true;
            }
            return removed;
        };
        let removed = false;
        try { if (removeRecursive(state.filteredTasks)) removed = true; } catch (e) {}
        if (removed) {
            try { __tmInvalidateFilteredTaskDerivedStateCache(); } catch (e) {}
        }
        return removed;
    }

    function __tmEnsurePendingDeletedTaskStore() {
        try { return globalThis.__tmTaskStore?.getPendingDeletedMap?.() || {}; } catch (e) { return {}; }
    }

    function __tmRememberPendingDeletedTaskIds(taskIds, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const expiresAt = Math.max(Date.now() + 45000, Number(opts.expiresAt) || 0);
        const rootTaskId = String(opts.rootTaskId || '').trim();
        const store = __tmEnsurePendingDeletedTaskStore();
        const ids = Array.isArray(taskIds) ? taskIds : [taskIds];
        ids.forEach((id) => {
            const tid = String(id || '').trim();
            if (!tid) return;
            store[tid] = {
                taskId: tid,
                rootTaskId: rootTaskId || tid,
                expiresAt,
                source: String(opts.source || 'delete-optimistic').trim() || 'delete-optimistic',
            };
        });
        try {
            Object.keys(store).forEach((key) => {
                const expires = Number(store[key]?.expiresAt) || 0;
                if (expires > 0 && expires < Date.now()) delete store[key];
            });
        } catch (e) {}
        return true;
    }

    function __tmForgetPendingDeletedTaskIds(taskIds) {
        const store = __tmEnsurePendingDeletedTaskStore();
        const ids = new Set((Array.isArray(taskIds) ? taskIds : [taskIds])
            .map((id) => String(id || '').trim())
            .filter(Boolean));
        Object.keys(store).forEach((key) => {
            const taskId = String(key || '').trim();
            const rootTaskId = String(store[key]?.rootTaskId || '').trim();
            if (!ids.has(taskId) && !ids.has(rootTaskId)) return;
            try { delete store[key]; } catch (e) {}
        });
        return true;
    }

    function __tmIsPendingDeletedTaskId(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        try {
            if (globalThis.__tmRuntimeState?.isPendingDeletedTaskId?.(tid)) return true;
        } catch (e) {}
        const store = __tmEnsurePendingDeletedTaskStore();
        const item = store[tid];
        if (!item) return false;
        const expiresAt = Number(item?.expiresAt) || 0;
        if (expiresAt > 0 && expiresAt < Date.now()) {
            try { delete store[tid]; } catch (e) {}
            return false;
        }
        return true;
    }

    function __tmRemoveTaskDomNodes(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid || !(state.modal instanceof Element)) return false;
        const escId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(tid)
            : tid.replace(/["\\]/g, '\\$&');
        const selectors = [
            `.tm-checklist-item[data-id="${escId}"]`,
            `.tm-task-detail-subtask-row[data-tm-detail-subtask-menu="${escId}"]`,
            `.tm-task-detail-subtask [data-tm-detail-subtask-content="${escId}"]`,
            `#tmTimelineLeftTable tbody tr[data-id="${escId}"]`,
            `#tmTaskTable tbody tr[data-id="${escId}"]`,
            `.tm-kanban-card[data-id="${escId}"]`,
            `.tm-whiteboard-stream-task-node[data-task-id="${escId}"]`,
            `.tm-whiteboard-stream-task-head[data-task-id="${escId}"]`,
            `.tm-whiteboard-node[data-task-id="${escId}"]`,
            `.tm-whiteboard-pool-item[data-task-id="${escId}"]`,
            `.tm-calendar-task-list [data-id="${escId}"]`,
            `.tm-calendar-task-list [data-task-id="${escId}"]`,
        ];
        const nodes = Array.from(state.modal.querySelectorAll(selectors.join(',')))
            .filter((node) => node instanceof HTMLElement);
        const removeTargets = new Set();
        nodes.forEach((node) => {
            const target = node.closest(
                '.tm-task-detail-subtask,.tm-checklist-item,.tm-kanban-card,.tm-whiteboard-stream-task-node,.tm-whiteboard-node,.tm-whiteboard-pool-item,tr,[data-id],[data-task-id]'
            );
            if (target instanceof HTMLElement) removeTargets.add(target);
        });
        removeTargets.forEach((node) => {
            if (node.matches('.tm-checklist-item')) {
                const items = node.closest('.tm-checklist-items');
                const card = node.closest('.tm-checklist-group-card');
                const key = card ? __tmGetChecklistGroupKeyFromCard(card)
                    : __tmFindChecklistSegmentKeyByTask(items, tid);
                if (items && key) {
                    const removed = items.__tmChecklistRemovedTaskGroups || new Map();
                    removed.set(tid, key);
                    items.__tmChecklistRemovedTaskGroups = removed;
                }
            }
            // Keep the source column/parents available after optimistic removal,
            // so the next keyed refresh can update counts without replacing the board.
            if (node.matches('.tm-kanban-card')) {
                const column = node.closest('.tm-kanban-col');
                if (column) {
                    const removed = column.__tmKanbanRemovedTasks || new Map();
                    const parents = [];
                    let parent = node.parentElement?.closest('.tm-kanban-card[data-id]');
                    while (parent && column.contains(parent)) {
                        parents.push(parent.getAttribute('data-id'));
                        parent = parent.parentElement?.closest('.tm-kanban-card[data-id]');
                    }
                    removed.set(tid, parents);
                    column.__tmKanbanRemovedTasks = removed;
                }
            }
            try { node.remove(); } catch (e) {}
        });
        return removeTargets.size > 0;
    }

    function __tmApplyDeleteOptimisticLocal(snapshot, fallbackData = {}) {
        const snap = (snapshot && typeof snapshot === 'object') ? snapshot : null;
        const fallback = (fallbackData && typeof fallbackData === 'object') ? fallbackData : {};
        const tid = String(snap?.taskId || fallback.taskId || '').trim();
        if (!tid) return false;
        let deletedIds = [];
        try {
            const ids = __tmCollectTaskTreeIdsForScheduleCleanup(snap?.task || fallback.task, [
                tid,
                ...(Array.isArray(fallback.scheduleCleanupTaskIds) ? fallback.scheduleCleanupTaskIds : []),
            ]);
            deletedIds = ids;
            __tmRememberPendingDeletedTaskIds(ids, {
                source: 'task-delete-optimistic',
                rootTaskId: tid,
            });
            const calendarApi = globalThis.__tmCalendar;
            if (calendarApi && typeof calendarApi.removeTaskDateEventsByTaskIds === 'function') {
                calendarApi.removeTaskDateEventsByTaskIds(ids, {
                    main: true,
                    side: true,
                    source: 'task-delete-optimistic',
                });
            }
        } catch (e) {}
        if (!deletedIds.length) {
            __tmRememberPendingDeletedTaskIds(tid, {
                source: 'task-delete-optimistic',
                rootTaskId: tid,
            });
        }
        if (SettingsStore.data.deleteTaskRemovesWhiteboardCards !== false) {
            try {
                __tmDeleteWhiteboardSnapshotTasks(deletedIds.length ? deletedIds : [tid]);
            } catch (e) {}
        }
        __tmRemoveTaskFromLocalState(tid, { recalc: false, filter: false });
        try { __tmRemoveTaskFromFilteredLocalState(tid); } catch (e) {}
        try { __tmRemoveTaskDomNodes(tid); } catch (e) {}
        if (snap?.detailSelected) {
            state.detailTaskId = '';
            state.checklistDetailDismissed = true;
            state.checklistDetailSheetOpen = false;
            state.checklistDetailSheetFullscreen = false;
        }
        try {
            __tmScheduleIdleTask(() => {
                try { recalcStats(); } catch (e) {}
            }, 500);
        } catch (e) {
            try { setTimeout(() => { try { recalcStats(); } catch (e2) {} }, 500); } catch (e2) {}
        }
        return true;
    }

    function __tmRollbackDeleteOptimisticLocal(snapshot, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const snap = (snapshot && typeof snapshot === 'object') ? snapshot : null;
        const task = snap?.task;
        const taskId = String(task?.id || '').trim();
        if (!task || !taskId) return false;
        try {
            __tmForgetPendingDeletedTaskIds(__tmCollectTaskTreeIdsForScheduleCleanup(task, taskId));
        } catch (e) {
            try { __tmForgetPendingDeletedTaskIds(taskId); } catch (e2) {}
        }
        if (snap.parentTaskId) {
            const parent = globalThis.__tmTaskBoundary?.getTask?.(String(snap.parentTaskId || '').trim()) || null;
            if (parent) {
                if (!Array.isArray(parent.children)) parent.children = [];
                const idx = Math.max(0, Math.min(parent.children.length, Number(snap.index) || 0));
                if (!parent.children.some((item) => String(item?.id || '').trim() === taskId)) {
                    parent.children.splice(idx, 0, task);
                }
            }
        } else {
            const doc = state.taskTree.find((item) => String(item?.id || '').trim() === String(snap.docId || '').trim());
            if (doc) {
                if (!Array.isArray(doc.tasks)) doc.tasks = [];
                const idx = Math.max(0, Math.min(doc.tasks.length, Number(snap.index) || 0));
                if (!doc.tasks.some((item) => String(item?.id || '').trim() === taskId)) {
                    doc.tasks.splice(idx, 0, task);
                }
            }
        }
        __tmRestoreTaskFlatMap(task);
        if (snap?.detailSelected) {
            state.detailTaskId = taskId;
            state.checklistDetailDismissed = false;
        }
        if (opts.mutationDriven !== true) {
            try { recalcStats(); } catch (e) {}
            try { __tmRecomputeTaskProjection({ reason: 'local-task-upsert' }); } catch (e) {}
            try { __tmScheduleRender({ withFilters: true }); } catch (e) {}
        }
        try {
            const calendarApi = globalThis.__tmCalendar;
            if (calendarApi && typeof calendarApi.syncTaskDateInPlace === 'function') {
                const main = String(state.viewMode || '').trim() === 'calendar';
                const side = typeof __tmShouldShowCalendarSideDock === 'function'
                    ? __tmShouldShowCalendarSideDock()
                    : !main;
                Promise.resolve(calendarApi.syncTaskDateInPlace(taskId, {
                    main,
                    side,
                    allowRefetch: false,
                }))
                    .then((summary) => {
                        if ((summary?.needsMainRefresh || summary?.needsSideRefresh) && typeof calendarApi.requestRefresh === 'function') {
                            calendarApi.requestRefresh({
                                reason: 'task-delete-rollback',
                                main: main && summary.needsMainRefresh,
                                side: side && summary.needsSideRefresh,
                                flushTaskPanel: false,
                            });
                        }
                    })
                    .catch(() => null);
            }
        } catch (e) {}
        return true;
    }

    function __tmShouldSyncCalendarDoneInPlace(source) {
        return String(source || '').trim() === 'calendar'
            && (globalThis.__tmRuntimeState?.isViewMode?.('calendar') ?? (String(state.viewMode || '').trim() === 'calendar'))
            && !!globalThis.__tmCalendar?.syncTaskDoneInPlace;
    }

    function __tmSyncTaskDetailSubtaskDoneInDOM(taskId, done) {
        const tid = String(taskId || '').trim();
        if (!tid || typeof document === 'undefined') return false;
        const ids = new Set([tid]);
        try {
            const aliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(tid);
            (Array.isArray(aliases) ? aliases : []).forEach((id) => {
                const nextId = String(id || '').trim();
                if (nextId) ids.add(nextId);
            });
        } catch (e) {}
        try {
            const resolvedId = String(__tmResolveOptimisticTaskId?.(tid) || '').trim();
            if (resolvedId) ids.add(resolvedId);
        } catch (e) {}
        const escapeAttr = (value) => (
            typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
                ? CSS.escape(value)
                : String(value || '').replace(/["\\]/g, '\\$&')
        );
        const root = state.modal instanceof Element ? state.modal : document;
        let touched = false;
        ids.forEach((id) => {
            try {
                root.querySelectorAll(`[data-tm-detail-subtask-content="${escapeAttr(id)}"]`).forEach((title) => {
                    if (!(title instanceof HTMLElement)) return;
                    title.classList.toggle('is-done', !!done);
                    const row = title.closest('.tm-task-detail-subtask-row');
                    const checkbox = row?.querySelector?.('.tm-task-checkbox');
                    if (checkbox instanceof HTMLInputElement) checkbox.checked = !!done;
                    touched = true;
                });
            } catch (e) {}
        });
        return touched;
    }

    function __tmApplyDoneStateToLocalMirrors(taskId, task, done, markerInput = null, markdownInput = null) {
        const tid = String(taskId || '').trim();
        const target = (task && typeof task === 'object') ? task : null;
        const marker = markerInput == null
            ? (done ? 'X' : ' ')
            : __tmNormalizeTaskStatusMarker(markerInput, done ? 'X' : ' ');
        const markdown = typeof markdownInput === 'string'
            ? markdownInput
            : __tmBuildTaskMarkdownWithMarker(target, marker);
        const patch = {
            done: !!done,
            taskMarker: marker,
            task_marker: marker,
            markdown,
        };
        try { __tmApplyQueuedTaskFieldPatchToTask(target, patch); } catch (e) {}
        try { __tmApplyTaskFieldPatchToLocalMirrors(tid, patch); } catch (e) {}
        return patch;
    }

    function __tmApplyDoneOptimisticLocal(taskId, done, statusPatch = null, source = '', options = {}) {
        const tid = String(taskId || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        const task = globalThis.__tmTaskBoundary?.getTask?.(tid);
        if (!task) return false;
        const nextStatusPatch = (statusPatch && typeof statusPatch === 'object' && !Array.isArray(statusPatch)) ? statusPatch : null;
        const retentionPatch = typeof __tmProtectMarkdownMutationTaskFields === 'function'
            ? __tmProtectMarkdownMutationTaskFields(tid, task, { source: String(source || 'done-local').trim() || 'done-local' })
            : {};
        if (nextStatusPatch && Object.keys(nextStatusPatch).length > 0) {
            __tmApplyAttrPatchLocally(tid, nextStatusPatch, {
                ...opts,
                render: false,
                withFilters: true,
                source: String(source || 'done-local').trim() || 'done-local',
            });
        }
        let targetMarker = null;
        const targetStatusId = String(nextStatusPatch?.customStatus || '').trim();
        if (targetStatusId) {
            const targetStatus = __tmFindStatusOptionById(targetStatusId);
            if (targetStatus) {
                targetMarker = __tmNormalizeCompatTaskStatusMarker(
                    targetStatus.marker,
                    __tmGuessStatusOptionDefaultMarker(targetStatus),
                );
            }
        }
        const doneStatePatch = __tmApplyDoneStateToLocalMirrors(tid, task, done, targetMarker);
        try {
            if (!state.doneOverrides || typeof state.doneOverrides !== 'object') state.doneOverrides = {};
            state.doneOverrides[tid] = !!done;
        } catch (e) {}
        try { MetaStore.set(tid, { ...doneStatePatch, content: task.content }); } catch (e) {}
        try { __tmSyncTaskDetailSubtaskDoneInDOM(tid, !!done); } catch (e) {}
        try {
            __tmScheduleTaskSnapshotAfterLocalPatch?.(tid, {
                ...((retentionPatch && typeof retentionPatch === 'object') ? retentionPatch : {}),
                ...doneStatePatch,
                ...((nextStatusPatch && typeof nextStatusPatch === 'object') ? nextStatusPatch : {}),
            }, {
                source: String(source || 'done-local').trim() || 'done-local',
            });
        } catch (e) {}
        try {
            __tmSyncTaskPriorityScoreLocal(tid, {
                includeAncestors: true,
                refreshAncestorViews: opts.refreshAncestorViews !== false,
                reason: 'done-local-priority-sync',
            });
        } catch (e) {}
        try { recalcStats(); } catch (e) {}
        if (__tmShouldSyncCalendarDoneInPlace(source)) {
            try { globalThis.__tmCalendar.syncTaskDoneInPlace(tid, !!done, { allowRefetch: true }); } catch (e) {}
        }
        return true;
    }

    function __tmRollbackDoneOptimisticLocal(taskId, inversePatch, source = '', options = {}) {
        const tid = String(taskId || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        const task = globalThis.__tmTaskBoundary?.getTask?.(tid);
        if (!task) return false;
        const prevPatch = (inversePatch && typeof inversePatch === 'object' && !Array.isArray(inversePatch)) ? inversePatch : {};
        const prevDone = !!(Object.prototype.hasOwnProperty.call(prevPatch, 'done') ? prevPatch.done : task.done);
        const prevStatusPatch = { ...prevPatch };
        delete prevStatusPatch.done;
        if (Object.keys(prevStatusPatch).length > 0) {
            __tmRollbackAttrPatchLocally(tid, prevStatusPatch, { render: false, withFilters: true });
        }
        const doneStatePatch = __tmApplyDoneStateToLocalMirrors(
            tid,
            task,
            prevDone,
            opts.previousMarker,
            typeof opts.previousMarkdown === 'string' ? opts.previousMarkdown : null,
        );
        try {
            if (!state.doneOverrides || typeof state.doneOverrides !== 'object') state.doneOverrides = {};
            state.doneOverrides[tid] = prevDone;
        } catch (e) {}
        try { MetaStore.set(tid, { ...doneStatePatch, content: task.content }); } catch (e) {}
        try { __tmSyncTaskDetailSubtaskDoneInDOM(tid, prevDone); } catch (e) {}
        try {
            __tmSyncTaskPriorityScoreLocal(tid, {
                includeAncestors: true,
                refreshAncestorViews: opts.refreshAncestorViews !== false,
                reason: 'done-rollback-priority-sync',
            });
        } catch (e) {}
        try { recalcStats(); } catch (e) {}
        if (__tmShouldSyncCalendarDoneInPlace(source)) {
            try { globalThis.__tmCalendar.syncTaskDoneInPlace(tid, prevDone, { allowRefetch: true }); } catch (e) {}
            return true;
        }
        try {
            __tmScheduleViewRefresh({
                mode: 'current',
                withFilters: true,
                reason: 'rollback-done-optimistic',
            });
        } catch (e) {
            try { __tmScheduleRender({ withFilters: true, reason: 'rollback-done-optimistic-fallback' }); } catch (e2) {
                try { render(); } catch (e3) {}
            }
        }
        return true;
    }

    function __tmResolveMoveTargetListId(payload = {}) {
        const data = (payload && typeof payload === 'object') ? payload : {};
        const rawMode = String(data.mode || '').trim();
        const mode = String(globalThis.__tmTaskStore?.normalizeMoveMode?.(rawMode) || (rawMode === 'doc' ? 'docTop' : rawMode)).trim();
        if (mode === 'child' || mode === 'child-top') {
            return String(data.targetChildListId || data.targetTaskId || '').trim();
        }
        if (mode === 'before' || mode === 'after') {
            return String(data.targetListId || data.targetParentTaskId || '').trim();
        }
        if (mode === 'heading' || mode === 'docTop' || mode === 'docBottom') {
            return String(data.targetListId || '').trim();
        }
        return String(data.targetListId || '').trim();
    }

    function __tmResetMovedTaskAttrHostProjection(task, parentType = '') {
        const nextTask = (task && typeof task === 'object') ? task : null;
        if (!nextTask) return;
        const taskId = String(nextTask.id || nextTask.blockId || '').trim();
        // Moving a task invalidates the SQL join of its former parent list too.
        // Keep optimistic refreshes consistent before the kernel receipt lands.
        const parentTaskId = String(nextTask.parentTaskId ?? nextTask.parent_task_id ?? '').trim();
        nextTask.parent_list_parent_id = parentTaskId;
        nextTask.parentListParentId = parentTaskId;
        nextTask.parentListId = String(nextTask.parent_id || nextTask.parentId || '').trim();
        try { delete nextTask.__tmTaskAttrContext; } catch (e) {}
        try { delete nextTask.__tmPreferSelfAttrHostValues; } catch (e) {}
        try { delete nextTask.__tmPreferSelfAttrHostId; } catch (e) {}
        nextTask.attrHostId = taskId;
        nextTask.attr_host_id = taskId;
        nextTask.parentListType = String(parentType || '').trim().toLowerCase();
        nextTask.parent_list_type = nextTask.parentListType;
        nextTask.parentListTaskCount = Number.NaN;
        nextTask.parent_list_task_count = Number.NaN;
        nextTask.parentTaskCount = Number.NaN;
        nextTask.parent_task_count = Number.NaN;
        nextTask.siblingTaskCount = Number.NaN;
        nextTask.firstTaskId = '';
        nextTask.first_task_id = '';
    }

    function __tmApplyMovePayloadToTaskRecursive(task, payload = {}, isRoot = true) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        if (!nextTask) return;
        const rawMode = String(payload.mode || '').trim();
        const mode = String(globalThis.__tmTaskStore?.normalizeMoveMode?.(rawMode) || (rawMode === 'doc' ? 'docTop' : rawMode)).trim();
        const targetDocId = String(payload.targetDocId || '').trim();
        const headingId = String(payload.headingId || '').trim();
        const docName = state.allDocuments.find((item) => String(item?.id || '').trim() === targetDocId)?.name
            || String(payload.targetDocName || '').trim()
            || nextTask.docName
            || nextTask.doc_name
            || '';
        const targetParentTaskId = String(payload.targetParentTaskId || '').trim();
        const targetTaskId = String(payload.targetTaskId || '').trim();
        const targetListId = __tmResolveMoveTargetListId(payload);
        const headingMeta = __tmGetMoveTargetHeadingMeta(payload);
        nextTask.root_id = targetDocId;
        nextTask.docId = targetDocId;
        if (docName) {
            nextTask.docName = docName;
            nextTask.doc_name = docName;
        }
        if (mode === 'heading' && headingId) {
            const headings = state.kanbanDocHeadingsByDocId?.[targetDocId];
            const heading = Array.isArray(headings) ? headings.find((item) => String(item?.id || '').trim() === headingId) : null;
            const headingRank = Number(heading?.rank);
            const payloadHeadingRank = Number(payload.targetHeadingRank);
            nextTask.h2Id = headingId;
            nextTask.h2 = __tmNormalizeHeadingText(heading?.content || payload.targetHeading || '');
            nextTask.h2Rank = Number.isFinite(headingRank) ? headingRank : payloadHeadingRank;
        } else if (mode === 'before' || mode === 'after' || mode === 'child' || mode === 'child-top') {
            nextTask.h2Id = headingMeta.h2Id;
            nextTask.h2 = headingMeta.h2;
            nextTask.h2Rank = headingMeta.h2Rank;
            nextTask.h2Path = '';
            nextTask.h2Sort = Number.NaN;
            nextTask.h2Created = '';
        } else {
            nextTask.h2Id = '';
            nextTask.h2 = '';
            nextTask.h2Rank = Number.NaN;
            nextTask.h2Path = '';
            nextTask.h2Sort = Number.NaN;
            nextTask.h2Created = '';
        }
        if (isRoot) {
            if (mode === 'child' || mode === 'child-top') nextTask.parentTaskId = targetTaskId;
            else if (mode === 'before' || mode === 'after') nextTask.parentTaskId = targetParentTaskId;
            else if (mode !== 'heading' || String(payload.crossDoc || '').trim() === '1') nextTask.parentTaskId = '';
            nextTask.parent_task_id = String(nextTask.parentTaskId || '').trim();
            if (targetListId || mode === 'heading' || mode === 'docTop' || mode === 'docBottom') {
                nextTask.parent_id = String(targetListId || '').trim();
                nextTask.parentId = nextTask.parent_id;
            }
            const projectedParentType = (mode === 'child' || mode === 'child-top')
                ? (String(payload.targetChildListId || '').trim() ? 'l' : 'i')
                : '';
            __tmResetMovedTaskAttrHostProjection(nextTask, projectedParentType);
        }
        (Array.isArray(nextTask.children) ? nextTask.children : []).forEach((child) => __tmApplyMovePayloadToTaskRecursive(child, payload, false));
    }

    function __tmApplyQueuedTaskMovePatchToTask(task, movePatch = {}) {
        const nextTask = (task && typeof task === 'object') ? task : null;
        const patch = (movePatch && typeof movePatch === 'object') ? movePatch : {};
        if (!nextTask) return false;
        const targetDocId = String(patch.targetDocId || '').trim();
        if (!targetDocId) return false;
        const docName = state.allDocuments.find((item) => String(item?.id || '').trim() === targetDocId)?.name
            || String(patch.targetDocName || '').trim()
            || nextTask.docName
            || nextTask.doc_name
            || '';
        nextTask.root_id = targetDocId;
        nextTask.docId = targetDocId;
        if (docName) {
            nextTask.doc_name = docName;
            nextTask.docName = docName;
        }
        const rawMode = String(patch.mode || '').trim();
        const mode = String(globalThis.__tmTaskStore?.normalizeMoveMode?.(rawMode) || (rawMode === 'doc' ? 'docTop' : rawMode)).trim();
        if (mode === 'heading') {
            const headingId = String(patch.headingId || patch.targetHeadingId || '').trim();
            nextTask.h2Id = headingId;
            nextTask.h2 = String(patch.targetHeading || nextTask.h2 || '').trim();
            if (Number.isFinite(Number(patch.targetHeadingRank))) nextTask.h2Rank = Number(patch.targetHeadingRank);
            const targetListId = String(patch.targetListId || '').trim();
            if (targetListId) nextTask.parent_id = nextTask.parentId = targetListId;
            __tmResetMovedTaskAttrHostProjection(nextTask);
            return true;
        }
        if (mode === 'docTop' || mode === 'docBottom') {
            nextTask.h2Id = '';
            nextTask.h2 = '';
            nextTask.h2Rank = Number.NaN;
            nextTask.parentTaskId = '';
            nextTask.parent_task_id = '';
            const targetListId = String(patch.targetListId || '').trim();
            if (targetListId) nextTask.parent_id = nextTask.parentId = targetListId;
            __tmResetMovedTaskAttrHostProjection(nextTask);
            return true;
        }
        const targetParentTaskId = String(patch.targetParentTaskId || '').trim();
        if (mode === 'before' || mode === 'after') {
            nextTask.parentTaskId = targetParentTaskId;
            nextTask.parent_task_id = targetParentTaskId;
            const targetListId = String(patch.targetListId || '').trim();
            if (targetListId) nextTask.parent_id = nextTask.parentId = targetListId;
            __tmResetMovedTaskAttrHostProjection(nextTask);
        } else if (mode === 'child' || mode === 'child-top') {
            const targetTaskId = String(patch.targetTaskId || '').trim();
            if (targetTaskId) {
                nextTask.parentTaskId = targetTaskId;
                nextTask.parent_task_id = targetTaskId;
                const targetChildListId = String(patch.targetChildListId || '').trim();
                nextTask.parent_id = nextTask.parentId = targetChildListId || targetTaskId;
                __tmResetMovedTaskAttrHostProjection(nextTask, targetChildListId ? 'l' : 'i');
            }
        }
        return true;
    }

    function __tmCloneTaskTreeForMove(task) {
        if (!task || typeof task !== 'object') return task;
        const clone = { ...task };
        if (Array.isArray(task.children)) {
            clone.children = task.children.map((child) => __tmCloneTaskTreeForMove(child));
        }
        return clone;
    }

    function __tmApplyMoveOptimisticLocal(payload = {}) {
        const snap = payload?.snapshot;
        const task = snap?.task;
        const taskId = String(task?.id || payload?.taskId || '').trim();
        const targetDocId = String(payload?.targetDocId || '').trim();
        if (!task || !taskId || !targetDocId) return false;
        const taskAliases = new Set([taskId, task?.id, payload?.taskId, __tmResolveOptimisticTaskId(taskId)]
            .map((id) => String(id || '').trim())
            .filter(Boolean));
        try {
            const aliases = globalThis.__tmRuntimeState?.getTaskIdAliases?.(taskId);
            (Array.isArray(aliases) ? aliases : []).forEach((id) => {
                const aliasId = String(id || '').trim();
                if (aliasId) taskAliases.add(aliasId);
            });
        } catch (e) {}
        let preservePending = false;
        try {
            preservePending = Array.from(taskAliases).some((id) => !!state.pendingInsertedTasks?.[id]);
        } catch (e) {}
        const projectTarget = payload.respectCurrentTaskScope !== true || __tmIsDocInCurrentTaskScope(targetDocId);
        __tmRemoveTaskFromLocalState(taskId, { recalc: false, filter: false });
        if (!projectTarget) {
            __tmRebuildLocalDocTree(String(snap.docId || '').trim());
            return true;
        }
        const nextTask = __tmCloneTaskTreeForMove(task);
        __tmApplyMovePayloadToTaskRecursive(nextTask, payload, true);
        const rawMode = String(payload?.mode || '').trim();
        const mode = String(globalThis.__tmTaskStore?.normalizeMoveMode?.(rawMode) || (rawMode === 'doc' ? 'docTop' : rawMode)).trim();
        let inserted = false;
        if (mode === 'heading') {
            __tmInsertTaskIntoDocLocal(nextTask, { atTop: false });
            inserted = true;
        } else if (mode === 'before') {
            inserted = __tmInsertTaskBeforeLocal(nextTask, payload?.targetTaskId);
        } else if (mode === 'after') {
            inserted = __tmInsertTaskAfterLocal(nextTask, payload?.targetTaskId);
        } else if (mode === 'child-top') {
            inserted = __tmInsertTaskAsChildLocal(nextTask, payload?.targetTaskId, {
                atTop: true,
                preservePending,
                preserveCollapsed: payload?.preserveTargetCollapse === true,
            });
        } else if (mode === 'child') {
            inserted = __tmInsertTaskAsChildLocal(nextTask, payload?.targetTaskId, {
                atTop: String(payload?.targetLastDirectChildId || '').trim() ? false : true,
                preservePending,
                preserveCollapsed: payload?.preserveTargetCollapse === true,
            });
        }
        if (!inserted) {
            if (mode === 'heading') {
                __tmInsertTaskIntoDocLocal(nextTask, { atTop: false });
            } else if (mode === 'docBottom') {
                __tmInsertTaskIntoDocLocal(nextTask, { atTop: false });
            } else {
                __tmInsertTaskIntoDocLocal(nextTask, { atTop: true });
            }
        }
        try {
            const affectedDocIds = new Set([
                String(snap?.docId || '').trim(),
                String(targetDocId || '').trim(),
            ].filter(Boolean));
            affectedDocIds.forEach((docId) => {
                try { __tmRebuildLocalDocTree(docId); } catch (e) {}
            });
        } catch (e) {}
        return true;
    }

    function __tmRollbackMoveOptimisticLocal(snapshot, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const snap = (snapshot && typeof snapshot === 'object') ? snapshot : null;
        const tid = String(snap?.taskId || snap?.task?.id || '').trim();
        if (!tid) return false;
        __tmRemoveTaskFromLocalState(tid, { recalc: false, filter: false });
        const rolledBack = __tmRollbackDeleteOptimisticLocal(snapshot, { mutationDriven: opts.mutationDriven === true });
        if (opts.mutationDriven !== true) {
            try {
                __tmScheduleTaskSnapshotAfterLocalStructurePatch?.({
                    docIds: state.__tmLoadedDocIdsForTasks,
                    groupId: SettingsStore?.data?.currentGroupId || 'all',
                    activeDocId: state?.activeDocId || 'all',
                    queryLimit: __TM_TASK_INDEX_QUERY_LIMIT,
                    source: 'move-task-rollback',
                    delayMs: 360,
                    idleDelayMs: 120,
                    protectMs: 30000,
                });
            } catch (e) {}
        }
        return rolledBack;
    }

    async function __tmCreateTaskInDocKernel({ docId, content, remark, attachments, priority, startDate, completionTime, taskCompleteAt, repeatRule, pinned, customStatus, customFieldValues, atTop, appendToBottom, insertParentId, insertBeforeId, insertAfterId, targetHeadingId = '', targetHeading = '', targetHeadingRank, h2Id = '', h2 = '', h2Rank, requestedTaskId = '', requestedContainerId = '', initialAttrs = null, localInsert = true, scheduleSnapshotRefresh = true, backgroundCreateAttrs = false, deferCreateAttrs = false, deferResolveInsertedTaskId = false, createReceipt = null, onInserted = null, onBlockInserted = null } = {}) {
        const parentDocId = String(docId || '').trim();
        let targetParentId = String(insertParentId || parentDocId).trim() || parentDocId;
        const text = String(content || '').trim();
        if (!parentDocId) throw new Error(__tmT("task.noDocumentSet"));
        if (!text) throw new Error(__tmT("task.enterTheTaskContent"));
        const statusOptions = __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []);
        const requestedStatusId = String(customStatus || '').trim();
        const requestedStatusOption = requestedStatusId ? __tmFindStatusOptionById(requestedStatusId, statusOptions) : null;
        const initialMarker = requestedStatusOption
            ? __tmNormalizeTaskStatusMarker(requestedStatusOption.marker, __tmGuessStatusOptionDefaultMarker(requestedStatusOption))
            : ' ';
        const md = `- [${initialMarker}] ${text}`;
        const stableTaskId = String(requestedTaskId || '').trim();
        const stableContainerId = String(requestedContainerId || '').trim();

        let nextID = String(insertBeforeId || '').trim();
        let previousID = String(insertAfterId || '').trim();
        let appendAtBottom = appendToBottom === true;
        let columnHeadingId = '';
        const headingAnchorId = String(targetHeadingId || h2Id || '').trim();
        if (headingAnchorId) {
            try {
                const structure = await __tmResolveLiveHeadingInsertStructure(headingAnchorId, targetParentId);
                if (structure.parentID && structure.parentID !== targetParentId) {
                    targetParentId = structure.parentID;
                    nextID = '';
                    previousID = '';
                    appendAtBottom = true;
                }
                if (structure.layout === 'col') {
                    targetParentId = structure.parentID || targetParentId;
                    columnHeadingId = headingAnchorId;
                    nextID = '';
                    previousID = '';
                    appendAtBottom = false;
                }
            } catch (e) {}
        }
        if (!nextID && atTop) {
            try { nextID = String(await API.getFirstDirectChildIdOfDoc(parentDocId) || '').trim(); } catch (e) { nextID = ''; }
        }
        const placement = nextID || (previousID ? { previousID, parentID: targetParentId } : undefined);
        const alreadyInserted = !columnHeadingId && stableTaskId && await __tmIsTaskListItemBlockId(stableTaskId);
        const useStableDom = !!stableTaskId;
        const blockData = useStableDom
            ? API.generateTaskDOM(stableTaskId, text, __tmIsTaskMarkerDone(initialMarker), { attrs: initialAttrs })
            : md;
        const blockOptions = useStableDom ? { dataType: 'dom', requestedID: stableTaskId, createReceipt } : {};
        const insertedId = alreadyInserted
            ? stableTaskId
            : (columnHeadingId
                ? await __tmInsertTaskBelowColumnHeading(targetParentId, columnHeadingId, md, {
                    requestedTaskId: stableTaskId,
                    requestedContainerId: stableContainerId,
                    createReceipt,
                    content: text,
                    done: __tmIsTaskMarkerDone(initialMarker),
                    attrs: initialAttrs,
                })
                : (appendAtBottom && !atTop && !nextID && !previousID
                    ? await __tmAppendBlockOnce(targetParentId, blockData, blockOptions)
                    : await __tmInsertBlockOnce(targetParentId, blockData, placement, blockOptions)));
        try {
            if (typeof onBlockInserted === 'function') {
                await Promise.resolve(onBlockInserted({ insertedId, docId: parentDocId, insertParentId: targetParentId, insertBeforeId: nextID || '', insertAfterId: previousID || '' }));
            }
        } catch (e) {}
        // Stable DOM creation already knows the task block ID. Legacy Markdown
        // callers resolve an outer list ID before continuing.
        let taskId = useStableDom ? stableTaskId : insertedId;
        if (!useStableDom && deferResolveInsertedTaskId !== true) {
            taskId = await __tmResolveInsertedTaskBlockId(insertedId);
        }
        try {
            if (deferResolveInsertedTaskId !== true && typeof onInserted === 'function') {
                await Promise.resolve(onInserted({ taskId, insertedId, docId: parentDocId }));
            }
        } catch (e) {}

        const patch = __tmBuildInitialTaskCompletionPatch({ customStatus, taskCompleteAt, repeatRule });
        const pin = pinned !== undefined ? !!pinned : !!SettingsStore.data.pinNewTasksByDefault;
        if (pin) patch.pinned = true;
        const pr0 = String(priority ?? '').trim();
        const prMap = {
            '高': 'high',
            '中': 'medium',
            '低': 'low',
            '无': '',
            'none': '',
        };
        const pr = prMap.hasOwnProperty(pr0) ? prMap[pr0] : pr0;
        if (pr === 'high' || pr === 'medium' || pr === 'low') patch.priority = pr;
        if (remark !== undefined) patch.remark = String(remark || '');
        if (Array.isArray(attachments) && attachments.length) patch.attachments = __tmNormalizeTaskAttachmentPaths(attachments);
        const sd = String(startDate || '').trim();
        if (sd) patch.startDate = sd;
        const ct = String(completionTime || '').trim();
        if (ct) patch.completionTime = ct;
        const st0 = String(customStatus || '').trim();
        if (st0) {
            const ok = statusOptions.some(o => String(o?.id || '').trim() === st0);
            if (ok) patch.customStatus = st0;
        }
        const normalizedCustomFieldValues = typeof __tmNormalizeCreateTaskCustomFieldValues === 'function'
            ? __tmNormalizeCreateTaskCustomFieldValues(customFieldValues, { includeText: true })
            : {};
        if (Object.keys(normalizedCustomFieldValues).length) patch.customFieldValues = normalizedCustomFieldValues;
        const headingPatch = {
            h2: __tmNormalizeHeadingText(targetHeading || h2 || ''),
            h2Id: String(targetHeadingId || h2Id || '').trim(),
            h2Rank: Number.isFinite(Number(targetHeadingRank)) ? Number(targetHeadingRank) : (Number.isFinite(Number(h2Rank)) ? Number(h2Rank) : Number.NaN),
            h2Path: '',
            h2Sort: Number.NaN,
            h2Created: '',
        };
        if (Object.keys(patch).length > 0 && deferCreateAttrs !== true) {
            taskId = await __tmPersistNewTaskAttrsOnce(taskId, patch, async () => await __tmResolveInsertedTaskBlockId(insertedId), {
                background: true,
                docId: parentDocId,
                source: 'create-task-attrs',
                skipFlush: true,
                mirrorTaskAttrs: false,
                ...(backgroundCreateAttrs === true ? { skipInteractionGate: true } : {}),
            });
        }
        try { __tmInvalidateTasksQueryCacheByDocId(parentDocId); } catch (e) {}

        const docName = state.allDocuments.find(d => d.id === parentDocId)?.name || __tmT("task.unknownDocument");
        const newTask = {
            id: taskId,
            done: __tmIsTaskMarkerDone(initialMarker),
            pinned: !!pin,
            content: text,
            markdown: md,
            priority: patch.priority || '',
            duration: '',
            remark: patch.remark || '',
            ...(patch.attachments ? { attachments: patch.attachments.slice() } : {}),
            startDate: patch.startDate || '',
            start_date: patch.startDate || '',
            completionTime: patch.completionTime || '',
            taskCompleteAt: patch.taskCompleteAt || '',
            task_complete_at: patch.taskCompleteAt || '',
            customTime: '',
            customStatus: patch.customStatus || '',
            customFieldValues: patch.customFieldValues ? { ...patch.customFieldValues } : {},
            taskMarker: initialMarker,
            task_marker: initialMarker,
            docName,
            root_id: parentDocId,
            docId: parentDocId,
            parent_id: '',
            parentTaskId: '',
            parent_task_id: '',
            ...headingPatch,
            created: new Date().toISOString(),
            updated: new Date().toISOString(),
            children: [],
            level: 0,
        };
        try { normalizeTaskFields(newTask, docName); } catch (e) {}
        if (localInsert !== false) try {
            const existingFlat = globalThis.__tmTaskStore?.getFlat?.(taskId) || null;
            const existingPending = globalThis.__tmTaskStore?.getPending?.(taskId) || null;
            const pendingTask = {
                ...newTask,
                ...(existingFlat || {}),
                ...(existingPending || {}),
                id: taskId,
                expiresAt: Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
            };
                globalThis.__tmTaskStore?.upsertLocal?.(pendingTask, {
                    pending: true,
                    expiresAt: pendingTask.expiresAt,
                    status: 'create-task-in-doc-local',
                });
        } catch (e) {}

        if (localInsert !== false) {
            __tmUpsertLocalTask(newTask);
            try { recalcStats(); } catch (e) {}
            try { __tmRecomputeTaskProjection({ reason: 'quick-add-local-insert' }); } catch (e) {}
            if (state.modal) render();
        }
        if (scheduleSnapshotRefresh !== false) {
            try {
                __tmScheduleCreatedTaskSnapshotRefresh(taskId, {
                    docId: parentDocId,
                    taskId,
                    source: 'create-task-in-doc',
                });
            } catch (e) {}
        }
        return taskId;
    }

    function __tmBuildHeadingGroupCreateBtnHtml(docId, headingId, title = __tmT("common.newTask")) {
        const did = String(docId || '').trim();
        if (!did) return '';
        const hid = String(headingId || '').trim();
        return `
            <span class="tm-group-actions" onclick="event.stopPropagation()">
                <button class="tm-group-create-btn"
                        type="button"
                        title="${esc(title)}"
                        aria-label="${esc(title)}"
                        onpointerdown="event.stopPropagation()"
                        onclick="tmCreateTaskForHeadingGroup('${escSq(did)}','${escSq(hid)}', event)">
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M8 3.25v9.5M3.25 8h9.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
                    </svg>
                </button>
            </span>
        `;
    }

    function __tmBuildDocGroupQuickAddBtnHtml(docId, title = __tmT("common.newTask")) {
        const did = String(docId || '').trim();
        if (!did || did === '__unknown__') return '';
        return `
            <span class="tm-group-actions" onclick="event.stopPropagation()">
                <button class="tm-group-create-btn"
                        type="button"
                        title="${esc(title)}"
                        aria-label="${esc(title)}"
                        onpointerdown="event.stopPropagation()"
                        onclick="event.preventDefault();event.stopPropagation();tmQuickAddOpenForDoc('${escSq(did)}');">
                    ${__tmRenderLucideIcon('plus')}
                </button>
            </span>
        `;
    }

    window.tmCreateTaskForHeadingGroup = async function(docId, headingId, ev) {
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}

        const did = String(docId || '').trim();
        const hid = String(headingId || '').trim();
        if (!did) {
            hint(__tmT("task.documentNotFound"), 'error');
            return;
        }
        return await window.tmQuickAddOpenForDoc(did, hid || '__none__');
    };

    async function __tmAppendBlockOnce(parentId, data, options = {}) {
        const targetParentId = String(parentId || '').trim();
        const blockData = String(data || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        if (!targetParentId) throw new Error(__tmT("task.targetBlockNotFound"));
        if (!blockData) throw new Error(__tmT("task.contentIsEmpty"));
        return await __tmBackendAdapter.appendBlock(targetParentId, blockData, {
            dataType: opts.dataType,
            requestedID: opts.requestedID,
            createReceipt: opts.createReceipt,
        });
    }

    async function __tmInsertBlockOnce(parentId, data, placement, options = {}) {
        const targetParentId = String(parentId || '').trim();
        const blockData = String(data || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        if (!targetParentId) throw new Error(__tmT("task.targetBlockNotFound"));
        if (!blockData) throw new Error(__tmT("task.contentIsEmpty"));
        return await __tmBackendAdapter.insertBlock(targetParentId, blockData, placement, {
            dataType: opts.dataType,
            requestedID: opts.requestedID,
            createReceipt: opts.createReceipt,
        });
    }

    async function __tmResolveLiveHeadingInsertStructure(headingId, fallbackParentId) {
        const hid = String(headingId || '').trim();
        const fallback = String(fallbackParentId || '').trim();
        if (!hid) return { parentID: fallback, layout: '' };
        let parentID = fallback;
        try {
            const rows = await API.getBlocksByIds([hid]);
            const headingRow = (Array.isArray(rows) ? rows : []).find((row) => String(row?.id || '').trim() === hid);
            parentID = String(headingRow?.parent_id || fallback).trim() || fallback;
        } catch (e) {}
        if (!parentID) return { parentID: '', layout: '' };
        let layout = '';
        try {
            const parentRows = await API.getBlocksByIds([parentID]);
            const parentRow = (Array.isArray(parentRows) ? parentRows : []).find((row) => String(row?.id || '').trim() === parentID);
            if (String(parentRow?.type || '').trim() !== 's') return { parentID, layout };
            const km = String(await API.getBlockKramdown(parentID) || '');
            if (/^\s*\{\{\{\s*col(?:\s|$)/i.test(km)) layout = 'col';
            else if (/^\s*\{\{\{\s*row(?:\s|$)/i.test(km)) layout = 'row';
        } catch (e) {}
        return { parentID, layout };
    }

    async function __tmInsertTaskBelowColumnHeading(columnParentId, headingId, md, options = {}) {
        const parentID = String(columnParentId || '').trim();
        const hid = String(headingId || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        const requestedTaskId = String(opts.requestedTaskId || '').trim();
        const requestedContainerId = String(opts.requestedContainerId || '').trim();
        let wrapperID = '';
        if (!parentID || !hid) throw new Error(__tmT("task.targetHeadingForTheSuperblockNotFound"));
        try {
            if (requestedContainerId) {
                try {
                    const rows = await API.getBlocksByIds([requestedContainerId]);
                    const row = (Array.isArray(rows) ? rows : []).find((item) => String(item?.id || '').trim() === requestedContainerId);
                    if (String(row?.type || '').trim() === 's') wrapperID = requestedContainerId;
                } catch (e) {}
            }
            if (!wrapperID) {
                const wrapperData = requestedTaskId && requestedContainerId
                    ? `<div data-node-id="${requestedContainerId}" data-type="NodeSuperBlock" class="sb" data-sb-layout="row">
${API.generateTaskDOM(requestedTaskId, opts.content, opts.done === true, { attrs: opts.attrs })}
<div class="protyle-attr" contenteditable="false"></div>
</div>`
                    : `{{{row\n${md}\n}}}`;
                const insertedID = String(await __tmInsertBlockOnce(
                    parentID,
                    wrapperData,
                    hid,
                    {
                        ...(requestedContainerId ? { dataType: 'dom', requestedID: requestedContainerId } : {}),
                        createReceipt: opts.createReceipt,
                    }
                ) || '').trim();
                if (!insertedID) throw new Error(__tmT("task.failedToCreateTheSuperblockColumnContainer"));
                wrapperID = requestedContainerId || insertedID;
            }
            try {
                const rows = await API.getBlocksByIds([wrapperID]);
                const insertedRow = (Array.isArray(rows) ? rows : []).find((row) => String(row?.id || '').trim() === wrapperID);
                if (String(insertedRow?.type || '').trim() !== 's') {
                    wrapperID = String(insertedRow?.parent_id || wrapperID).trim() || wrapperID;
                }
            } catch (e) {}
            let firstChildID = '';
            for (const delay of [0, 80, 180, 360]) {
                if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
                const children = await API.getChildBlocks(wrapperID).catch(() => []);
                firstChildID = String((Array.isArray(children) ? children : []).find((child) => String(child?.id || '').trim())?.id || '').trim();
                if (firstChildID) break;
            }
            if (!firstChildID) throw new Error(__tmT("task.newTaskInsideTheSuperblockColumnNotFound"));
            let headingMoved = false;
            try {
                const rows = await API.getBlocksByIds([hid]);
                headingMoved = String(rows?.[0]?.parent_id || '').trim() === wrapperID;
            } catch (e) {}
            if (!headingMoved) {
                await __tmBackendAdapter.moveBlock(hid, { nextID: firstChildID, parentID: wrapperID });
            }
            return wrapperID;
        } catch (e) {
            if (wrapperID) {
                let headingMoved = false;
                try {
                    const rows = await API.getBlocksByIds([hid]);
                    headingMoved = String(rows?.[0]?.parent_id || '').trim() === wrapperID;
                } catch (e2) {}
                if (headingMoved) return wrapperID;
                try { await __tmBackendAdapter.deleteBlock(wrapperID); } catch (e2) {}
            }
            throw e;
        }
    }

    async function __tmCreateSubtaskForTaskKernel(parentTaskId, content, options = {}) {
        const parentInfo = __tmResolveOptimisticTaskForLocalUse(parentTaskId);
        const pid = String(parentInfo.id || parentInfo.resolvedId || parentInfo.rawId || '').trim();
        let parentTask = parentInfo.task;
        if (pid && !parentTask) {
            try {
                const rows = await API.getBlocksByIds([pid]);
                const row = Array.isArray(rows) ? rows[0] : null;
                if (String(row?.id || '').trim() === pid
                    && String(row?.type || '').trim().toLowerCase() === 'i'
                    && String(row?.subtype || '').trim().toLowerCase() === 't') {
                    parentTask = row;
                }
            } catch (e) {}
        }
        if (!pid || !parentTask) throw new Error(__tmT("ai.parentTaskNotFound"));
        const text = String(content || '').trim();
        if (!text) throw new Error(__tmT("task.enterTheSubtaskContent2"));
        const opts = (options && typeof options === 'object') ? options : {};
        const inheritedPatch = Object.prototype.hasOwnProperty.call(opts, 'inheritedPatch')
            ? __tmNormalizeSubtaskInheritedPatch(opts.inheritedPatch)
            : __tmBuildSubtaskInheritedPatch(parentTask);

        const parentDocId = String(parentTask.docId || parentTask.root_id || '').trim();
        const stableTaskId = String(opts.requestedTaskId || '').trim();
        let childListId = String(opts.requestedContainerId || '').trim();
        if (!childListId) {
            try {
                const directChildren = await API.getChildBlocks(pid);
                const childLists = (Array.isArray(directChildren) ? directChildren : []).filter((block) => (
                    String(block?.id || '').trim()
                    && String(block?.type || '').trim().toLowerCase() === 'l'
                ));
                childListId = String(childLists[childLists.length - 1]?.id || '').trim();
            } catch (e) {}
        }
        if (!childListId) {
            try { childListId = String(await API.getChildListIdOfTask(pid) || '').trim(); } catch (e) { childListId = ''; }
        }
        const alreadyInserted = stableTaskId && await __tmIsTaskListItemBlockId(stableTaskId);
        let insertedId = stableTaskId || '';
        if (!alreadyInserted && stableTaskId) {
            const requestedListId = String(opts.requestedContainerId || '').trim() || __tmNewTaskBlockId();
            const itemData = API.generateTaskDOM(stableTaskId, text, opts.done === true, {
                itemOnly: true,
                attrs: opts.initialAttrs,
            });
            const listData = API.generateTaskDOM(stableTaskId, text, opts.done === true, {
                listId: childListId || requestedListId,
                attrs: opts.initialAttrs,
            });
            const createSubtask = __tmBackendAdapter?.createSubtask;
            if (typeof createSubtask !== 'function') throw new Error(__tmT("task.kernelSubtaskWriteServiceIsNotReady"));
            const result = await createSubtask(
                pid,
                stableTaskId,
                childListId || requestedListId,
                listData,
                itemData,
                { previousTaskID: String(opts.insertAfterTaskId || '').trim(), inheritedDateFields: opts.inheritedDateFields || [] },
            );
            if (opts.createReceipt) opts.createReceipt.inserted = !!result?.id && result.recovered !== true;
            childListId = String(result?.listID || childListId || requestedListId).trim();
            insertedId = stableTaskId;
        } else if (!alreadyInserted && !stableTaskId) {
            insertedId = await __tmAppendBlockOnce(pid, `- [ ] ${text}`);
        }
        try {
            if (typeof opts.onBlockInserted === 'function') {
                await Promise.resolve(opts.onBlockInserted({ insertedId, docId: parentDocId, parentTaskId: pid, listId: childListId }));
            }
        } catch (e) {}
        let taskId = stableTaskId || insertedId;
        if (!stableTaskId && opts.deferResolveInsertedTaskId !== true) {
            taskId = await __tmResolveInsertedTaskBlockId(insertedId);
        }
        try {
            if (opts.deferResolveInsertedTaskId !== true && typeof opts.onInserted === 'function') {
                await Promise.resolve(opts.onInserted({ taskId, insertedId, docId: parentDocId, parentTaskId: pid }));
            }
        } catch (e) {}
        const attrPatch = (inheritedPatch && typeof inheritedPatch === 'object') ? { ...inheritedPatch } : {};
        if (Object.keys(attrPatch).length > 0 && opts.deferInheritedAttrs !== true) {
            const persistOptions = opts.backgroundAttrs === true
                ? {
                    background: true,
                    wait: false,
                    docId: parentDocId,
                    source: 'create-subtask-attrs',
                    skipInteractionGate: true,
                    mirrorTaskAttrs: false,
                }
                : {};
            const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
            if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
            const persistPromise = patchTask(taskId, attrPatch, {
                ...persistOptions,
                source: 'create-subtask-attrs',
                label: __tmT("task.subtaskAttributes"),
                wait: opts.backgroundAttrs === true ? false : true,
            });
            if (opts.backgroundAttrs === true) {
                try { Promise.resolve(persistPromise).catch(() => null); } catch (e) {}
            } else {
                try { await persistPromise; } catch (e) {}
            }
        }
        try {
            if (parentDocId) __tmInvalidateTasksQueryCacheByDocId(parentDocId);
        } catch (e) {}
        if (opts.scheduleSnapshotRefresh !== false) {
            try {
                __tmScheduleCreatedTaskSnapshotRefresh(taskId, {
                    docId: parentDocId,
                    parentTaskId: pid,
                    taskId,
                    source: 'create-subtask-direct',
                    refreshCurrentView: opts.refreshCurrentView !== false,
                    skipSnapshotViewStateFilterRefresh: opts.skipSnapshotViewStateFilterRefresh === true,
                });
            } catch (e) {}
        }
        return taskId;
    }

    async function __tmResolveTaskListBlockId(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return '';
        const resolveAlias = (id) => {
            const raw = String(id || '').trim();
            if (!raw) return '';
            try {
                if (typeof __tmResolveOptimisticTaskId === 'function') {
                    const resolved = String(__tmResolveOptimisticTaskId(raw) || raw).trim();
                    if (resolved) return resolved;
                }
            } catch (e) {}
            return raw;
        };
        const resolvedTid = resolveAlias(tid);
        try {
            const rows = await API.getBlocksByIds([resolvedTid]);
            const row = Array.isArray(rows) ? rows[0] : null;
            const parentId = String(row?.parent_id || '').trim();
            if (parentId) return parentId;
        } catch (e) {}
        const cachedListId = String(
            globalThis.__tmTaskBoundary?.getTask?.(resolvedTid)?.parent_id
            || globalThis.__tmTaskBoundary?.getTask?.(tid)?.parent_id
            || ''
        ).trim();
        if (cachedListId) {
            try {
                const rows = await API.getBlocksByIds([cachedListId]);
                const row = Array.isArray(rows) ? rows[0] : null;
                if (String(row?.id || '').trim() === cachedListId && String(row?.type || '').trim() === 'l') {
                    return cachedListId;
                }
            } catch (e) {}
        }
        return '';
    }

    async function __tmCreateSiblingTaskForTaskKernel(taskId, content, options = {}) {
        const rawSourceTaskId = String(taskId || '').trim();
        let authoritativeSourceTask = null;
        if (rawSourceTaskId) {
            try {
                const rows = await API.getBlocksByIds([rawSourceTaskId]);
                const row = Array.isArray(rows) ? rows[0] : null;
                if (String(row?.id || '').trim() === rawSourceTaskId
                    && String(row?.type || '').trim().toLowerCase() === 'i'
                    && String(row?.subtype || '').trim().toLowerCase() === 't') {
                    authoritativeSourceTask = row;
                }
            } catch (e) {}
        }
        const sourceInfo = authoritativeSourceTask
            ? { id: rawSourceTaskId, resolvedId: rawSourceTaskId, rawId: rawSourceTaskId, task: null }
            : __tmResolveOptimisticTaskForLocalUse(rawSourceTaskId);
        const sourceTaskId = String(sourceInfo.id || sourceInfo.resolvedId || sourceInfo.rawId || rawSourceTaskId).trim();
        const currentTask = sourceInfo.task
            || __tmResolveOptimisticTaskForLocalUse(sourceTaskId).task
            || authoritativeSourceTask
            || null;
        if (!sourceTaskId || !currentTask) throw new Error(__tmT("task.currentTaskNotFound"));
        const text = String(content || '').trim();
        if (!text) throw new Error(__tmT("task.enterTheTaskContent"));
        const opts = (options && typeof options === 'object') ? options : {};
        const stableTaskId = String(opts.requestedTaskId || '').trim();

        const listId = await __tmResolveTaskListBlockId(sourceTaskId);
        if (!listId) throw new Error(__tmT("task.couldNotFindTheTaskListContainingTheCurrent"));

        const currentDocId = String(currentTask.docId || currentTask.root_id || '').trim();
        const alreadyInserted = stableTaskId && await __tmIsTaskListItemBlockId(stableTaskId);
        const insertedId = alreadyInserted
            ? stableTaskId
            : await __tmInsertBlockOnce(
                listId,
                stableTaskId ? API.generateTaskDOM(stableTaskId, text, opts.done === true, { attrs: opts.initialAttrs }) : `- [ ] ${text}`,
                { previousID: sourceTaskId },
                {
                    ...(stableTaskId ? { dataType: 'dom', requestedID: stableTaskId } : {}),
                    createReceipt: opts.createReceipt,
                }
            );
        try {
            if (typeof opts.onBlockInserted === 'function') {
                await Promise.resolve(opts.onBlockInserted({ insertedId, docId: currentDocId, sourceTaskId, listId }));
            }
        } catch (e) {}
        let nextTaskId = stableTaskId || insertedId;
        if (!stableTaskId && opts.deferResolveInsertedTaskId !== true) {
            nextTaskId = await __tmResolveInsertedTaskBlockId(insertedId);
        }
        try {
            if (opts.deferResolveInsertedTaskId !== true && typeof opts.onInserted === 'function') {
                await Promise.resolve(opts.onInserted({ taskId: nextTaskId, insertedId, docId: currentDocId, sourceTaskId }));
            }
        } catch (e) {}
        try {
            if (currentDocId) __tmInvalidateTasksQueryCacheByDocId(currentDocId);
        } catch (e) {}
        if (opts.scheduleSnapshotRefresh !== false) {
            try {
                __tmScheduleCreatedTaskSnapshotRefresh(nextTaskId, {
                    docId: currentDocId,
                    sourceTaskId,
                    taskId: nextTaskId,
                    source: 'create-sibling-direct',
                });
            } catch (e) {}
        }
        return nextTaskId;
    }

    async function __tmCreateTaskInDoc(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.directKernel === true) return await __tmCreateTaskInDocKernel(opts);
        return await __tmQueueCreateTaskInDoc(opts);
    }

    async function __tmCreateSubtaskForTask(parentTaskId, content, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.directKernel === true) return await __tmCreateSubtaskForTaskKernel(parentTaskId, content, opts);
        return await __tmQueueCreateSubtask(parentTaskId, content, opts);
    }

    async function __tmCreateSiblingTaskForTask(taskId, content, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.directKernel === true) return await __tmCreateSiblingTaskForTaskKernel(taskId, content, opts);
        return await __tmQueueCreateSiblingTask(taskId, content, opts);
    }

    function __tmNewTaskBlockId() {
        const createId = globalThis.Lute?.NewNodeID || globalThis.window?.Lute?.NewNodeID;
        if (typeof createId !== 'function') {
            throw new Error(__tmT("task.thisSiyuanVersionDoesNotSupportPreGeneratedBlock"));
        }
        const id = String(createId.call(globalThis.Lute || globalThis.window?.Lute) || '').trim();
        if (!/^\d{14}-[a-z0-9]{7}$/i.test(id)) throw new Error(__tmT("task.siyuanReturnedAnInvalidPreGeneratedBlockId"));
        return id;
    }

    function __tmQueueCreateSubtask(parentTaskId, content, options = {}) {
        const rejected = globalThis.__tmRejectBoardSnapshotWrite?.();
        if (rejected) return rejected;
        const rawPid = String(parentTaskId || '').trim();
        const parentInfo = __tmResolveOptimisticTaskForLocalUse(rawPid);
        const pid = String(parentInfo.id || parentInfo.resolvedId || rawPid).trim();
        const text = String(content || '').trim();
        if (!rawPid || !pid) throw new Error(__tmT("ai.parentTaskNotFound"));
        if (!text) throw new Error(__tmT("task.enterTheSubtaskContent2"));
        if (typeof __tmIsMutationTaskPendingDeleted === 'function' && (__tmIsMutationTaskPendingDeleted(rawPid) || __tmIsMutationTaskPendingDeleted(pid))) {
            throw new Error(__tmT("task.theParentTaskIsBeingDeletedCannotCreateA"));
        }
        const hooks = (options && typeof options === 'object') ? options : {};
        const parentTask = parentInfo.task;
        const currentChildren = Array.isArray(parentTask?.children) ? parentTask.children : [];
        const previousChild = currentChildren.length > 0 ? currentChildren[currentChildren.length - 1] : null;
        const insertAfterTaskId = String(previousChild?.id || '').trim();
        const requestedContainerId = String(previousChild?.parent_id || previousChild?.parentId || hooks.requestedContainerId || '').trim()
            || __tmNewTaskBlockId();
        const requestedTaskId = String(hooks.requestedTaskId || '').trim() || __tmNewTaskBlockId();
        const tempId = requestedTaskId;
        const clientId = String(globalThis.__tmTaskIdentity?.createClientId?.('subtask') || __tmGenerateTempTaskId('client')).trim();
        try {
            globalThis.__tmTaskIdentity?.remember?.({
                clientId,
                tempId,
                kind: 'subtask',
                status: 'queued',
            });
        } catch (e) {}
        const docId = String(parentTask?.docId || parentTask?.root_id || '').trim();
        const inheritedPatch = { ...__tmBuildSubtaskInheritedPatch(parentTask), ...hooks.initialPatch };
        const inheritedDateFields = hooks.inheritedDateFields || ['startDate', 'completionTime'].filter(field =>
            Object.prototype.hasOwnProperty.call(inheritedPatch, field) && !Object.prototype.hasOwnProperty.call(hooks.initialPatch || {}, field));
        const shouldWait = hooks.wait !== false;
        let pendingPromise = null;
        const opPromise = __tmEnqueueQueuedOp({
            type: 'createSubtask',
            docId,
            laneKey: docId ? `doc:${docId}` : `task:${pid}`,
            data: {
                parentTaskId: pid,
                clientId,
                tempId,
                requestedTaskId,
                requestedContainerId,
                insertAfterTaskId,
                content: text,
                docId,
                inheritedPatch,
                inheritedDateFields,
                skipInteractionGate: hooks.skipInteractionGate !== false,
                suppressHint: true,
            },
        }, {
            wait: shouldWait,
            onPending: (promise) => {
                pendingPromise = promise;
            },
        });
        try { hooks.onQueued?.(tempId, { clientId }); } catch (e) {}
        const settlePromise = pendingPromise || opPromise;
        settlePromise.then((result) => {
            try { state.collapsedTaskIds?.delete?.(pid); } catch (e) {}
            try { if (rawPid !== pid) state.collapsedTaskIds?.delete?.(rawPid); } catch (e) {}
            const realId = String(result?.realId || tempId).trim() || tempId;
            try {
                hooks.onSuccess?.(realId, {
                    clientId,
                    tempId,
                    parentTaskId: pid,
                    rawParentTaskId: rawPid,
                    result,
                });
            } catch (e) {}
            if (hooks.silent !== true) hint(__tmT("task.added2"), 'success');
        }).catch((e) => {
            try { hooks.onError?.(e); } catch (e2) {}
            if (hooks.silent !== true) hint(__tmT("task.failedToCreateSubtask2", { message: e.message }), 'error');
        }).finally(() => {
            try { hooks.onFinally?.(); } catch (e) {}
        });
        return shouldWait
            ? opPromise.then((result) => String(result?.realId || tempId).trim() || tempId)
            : Promise.resolve(tempId);
    }

    function __tmApplyOptimisticSubtask(parentTaskId, subtaskId, content, inheritedPatchInput = null, options = {}) {
        const rawPid = String(parentTaskId || '').trim();
        const parentInfo = __tmResolveOptimisticTaskForLocalUse(rawPid);
        const pid = String(parentInfo.id || parentInfo.resolvedId || rawPid).trim();
        const tid = String(subtaskId || '').trim();
        const text = String(content || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        const clientId = String(opts.clientId || '').trim();
        const parentTask = parentInfo.task;
        if (!rawPid || !pid || !tid || !text || !parentTask) {
            return false;
        }
        if (typeof __tmIsMutationTaskPendingDeleted === 'function' && (__tmIsMutationTaskPendingDeleted(rawPid) || __tmIsMutationTaskPendingDeleted(pid))) {
            return false;
        }
        try {
            globalThis.__tmTaskIdentity?.remember?.({
                clientId,
                tempId: tid,
                kind: 'subtask',
                status: 'optimistic',
            });
        } catch (e) {}
        const inheritedPatch = inheritedPatchInput && typeof inheritedPatchInput === 'object'
            ? __tmNormalizeSubtaskInheritedPatch(inheritedPatchInput)
            : __tmBuildSubtaskInheritedPatch(parentTask);
        const done = __tmIsNewTaskDone(inheritedPatchInput);

        const nextTask = {
            id: tid,
            clientId,
            __tmClientId: clientId,
            done,
            pinned: inheritedPatch.pinned === true,
            content: text,
            markdown: `- [${done ? 'X' : ' '}] ${text}`,
            priority: inheritedPatch.priority || '',
            custom_priority: inheritedPatch.priority || '',
            duration: inheritedPatch.duration || '',
            custom_duration: inheritedPatch.duration || '',
            remark: inheritedPatch.remark || '',
            custom_remark: inheritedPatch.remark || '',
            startDate: inheritedPatch.startDate || '',
            start_date: inheritedPatch.startDate || '',
            completionTime: inheritedPatch.completionTime || '',
            completion_time: inheritedPatch.completionTime || '',
            customTime: '',
            customStatus: inheritedPatch.customStatus || '',
            custom_status: inheritedPatch.customStatus || '',
            customFieldValues: (inheritedPatch.customFieldValues && typeof inheritedPatch.customFieldValues === 'object')
                ? { ...inheritedPatch.customFieldValues }
                : {},
            docName: parentTask.docName || '',
            root_id: parentTask.root_id || parentTask.docId || '',
            docId: parentTask.docId || parentTask.root_id || '',
            parent_id: String(opts.parentListId || '').trim(),
            parentId: String(opts.parentListId || '').trim(),
            parentTaskId: pid,
            parent_task_id: pid,
            created: new Date().toISOString(),
            updated: new Date().toISOString(),
            children: [],
            level: Math.max(0, Number(parentTask.level) || 0) + 1,
            h2: parentTask.h2 || '',
            h2Id: parentTask.h2Id || '',
        };
        if (inheritedPatchInput) __tmApplyQueuedTaskFieldPatchToTask(nextTask, inheritedPatchInput);
        try { normalizeTaskFields(nextTask, nextTask.docName || __tmT("task.unknownDocument")); } catch (e) {}

        try { __tmAttachOptimisticChildToParentCandidates(parentTask, rawPid || pid, nextTask); } catch (e) {}
        try { __tmAttachOptimisticChildToParentCandidates(parentTask, pid, nextTask); } catch (e) {}
        try { state.collapsedTaskIds?.delete?.(pid); } catch (e) {}
        try { if (rawPid !== pid) state.collapsedTaskIds?.delete?.(rawPid); } catch (e) {}
        try { __tmKanbanGetCollapsedSet?.()?.delete?.(pid); } catch (e) {}
        try { if (rawPid !== pid) __tmKanbanGetCollapsedSet?.()?.delete?.(rawPid); } catch (e) {}
        let insertedPending = false;
        try {
            insertedPending = !!globalThis.__tmTaskStore?.createPendingTask?.(nextTask, {
                clientId,
                tempId: tid,
                kind: 'subtask',
                status: 'optimistic',
                expiresAt: Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
            });
        } catch (e) {}
        if (!insertedPending) return null;
        return nextTask;
    }

    function __tmApplyOptimisticSiblingTask(sourceTaskId, siblingTaskId, content, options = {}) {
        const sourceInfo = __tmResolveOptimisticTaskForLocalUse(sourceTaskId);
        const sid = sourceInfo.id;
        const tid = String(siblingTaskId || '').trim();
        const text = String(content || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        const clientId = String(opts.clientId || '').trim();
        const sourceTask = sourceInfo.task;
        if (!sid || !tid || !text || !sourceTask) return false;
        if (typeof __tmIsMutationTaskPendingDeleted === 'function' && __tmIsMutationTaskPendingDeleted(sid)) return false;

        const parentTaskId = String(sourceTask.parentTaskId || '').trim();
        if (parentTaskId && typeof __tmIsMutationTaskPendingDeleted === 'function' && __tmIsMutationTaskPendingDeleted(parentTaskId)) return false;
        try {
            globalThis.__tmTaskIdentity?.remember?.({
                clientId,
                tempId: tid,
                kind: 'sibling',
                status: 'optimistic',
            });
        } catch (e) {}
        const parentTask = parentTaskId
            ? __tmResolveOptimisticTaskForLocalUse(parentTaskId).task
            : null;
        const done = __tmIsNewTaskDone(opts.initialPatch);
        const nextTask = {
            id: tid,
            clientId,
            __tmClientId: clientId,
            done,
            pinned: false,
            content: text,
            markdown: `- [${done ? 'X' : ' '}] ${text}`,
            priority: '',
            duration: '',
            remark: '',
            completionTime: '',
            customTime: '',
            customStatus: '',
            docName: sourceTask.docName || '',
            root_id: sourceTask.root_id || sourceTask.docId || '',
            docId: sourceTask.docId || sourceTask.root_id || '',
            parent_id: sourceTask.parent_id || '',
            parentTaskId: parentTaskId || null,
            created: new Date().toISOString(),
            updated: new Date().toISOString(),
            children: [],
            level: Math.max(0, Number(sourceTask.level) || 0),
            h2: sourceTask.h2 || '',
            h2Id: sourceTask.h2Id || '',
        };
        if (opts.initialPatch) __tmApplyQueuedTaskFieldPatchToTask(nextTask, opts.initialPatch);
        try { normalizeTaskFields(nextTask, nextTask.docName || __tmT("task.unknownDocument")); } catch (e) {}
        try {
            const sourceDocSeq = Number(sourceTask?.docSeq);
            if (Number.isFinite(sourceDocSeq)) nextTask.docSeq = sourceDocSeq + 0.5;
        } catch (e) {}

        let insertedPending = false;
        try {
            insertedPending = !!globalThis.__tmTaskStore?.createPendingTask?.(nextTask, {
                clientId,
                tempId: tid,
                kind: 'sibling',
                status: 'optimistic',
                expiresAt: Date.now() + __TM_PENDING_INSERTED_TASK_KEEPALIVE_MS,
            });
        } catch (e) {}
        if (!insertedPending) return false;
        if (parentTask) {
            if (!Array.isArray(parentTask.children)) parentTask.children = [];
            if (!parentTask.children.some((child) => String(child?.id || '').trim() === tid)) {
                const sourceIndex = parentTask.children.findIndex((child) => String(child?.id || '').trim() === sid);
                if (sourceIndex >= 0) parentTask.children.splice(sourceIndex + 1, 0, nextTask);
                else parentTask.children.push(nextTask);
            }
        } else {
            const docId = String(nextTask.docId || nextTask.root_id || '').trim();
            const doc = state.taskTree.find((item) => String(item?.id || '').trim() === docId);
            if (doc) {
                if (!Array.isArray(doc.tasks)) doc.tasks = [];
                if (!doc.tasks.some((item) => String(item?.id || '').trim() === tid)) {
                    const sourceIndex = doc.tasks.findIndex((item) => String(item?.id || '').trim() === sid);
                    if (sourceIndex >= 0) doc.tasks.splice(sourceIndex + 1, 0, nextTask);
                    else doc.tasks.push(nextTask);
                }
            } else {
                __tmUpsertLocalTask(nextTask);
            }
        }
        return nextTask;
    }

    function __tmQueueCreateTaskInDoc(options = {}, queueOptions = {}) {
        const rejected = globalThis.__tmRejectBoardSnapshotWrite?.();
        if (rejected) return rejected;
        const opts0 = (options && typeof options === 'object') ? options : {};
        const {
            wait: optsWait,
            onQueued: optsOnQueued,
            onPending: optsOnPending,
            onSuccess: optsOnSuccess,
            onError: optsOnError,
            onFinally: optsOnFinally,
            ...opts
        } = opts0;
        const hooks = (queueOptions && typeof queueOptions === 'object') ? queueOptions : {};
        const docId = String(opts.docId || '').trim();
        const content = String(opts.content || '').trim();
        if (!docId) throw new Error(__tmT("task.noDocumentSet"));
        if (!content) throw new Error(__tmT("task.enterTheTaskContent"));
        const requestedTaskId = String(opts.requestedTaskId || '').trim() || __tmNewTaskBlockId();
        const tempId = requestedTaskId;
        const requestedContainerId = String(opts.requestedContainerId || '').trim() || __tmNewTaskBlockId();
        const clientId = String(globalThis.__tmTaskIdentity?.createClientId?.('task') || __tmGenerateTempTaskId('client')).trim();
        try {
            globalThis.__tmTaskIdentity?.remember?.({
                clientId,
                tempId,
                kind: 'task',
                status: 'queued',
            });
        } catch (e) {}
        const shouldWait = hooks.wait !== false && optsWait !== false;
        let pendingPromise = null;
        const opPromise = __tmEnqueueQueuedOp({
            type: 'createTaskInDoc',
            docId,
            laneKey: `doc:${docId}`,
            data: {
                ...opts,
                // Freeze the completion instant before optimistic projection and the queued block write.
                ...__tmBuildInitialTaskCompletionPatch(opts),
                docId,
                content,
                clientId,
                tempId,
                requestedTaskId,
                requestedContainerId,
                showErrorHint: opts.showErrorHint !== false
                    && typeof hooks.onError !== 'function'
                    && typeof optsOnError !== 'function',
            },
        }, {
            wait: shouldWait,
            onPending: (promise, op) => {
                pendingPromise = promise;
                try { hooks.onPending?.(promise, op); } catch (e) {}
                try { optsOnPending?.(promise, op); } catch (e) {}
            },
        });
        try { hooks.onQueued?.(tempId, { clientId }); } catch (e) {}
        try { optsOnQueued?.(tempId, { clientId }); } catch (e) {}
        const settlePromise = pendingPromise || opPromise;
        settlePromise.then((result) => {
            const realId = String(result?.realId || tempId).trim() || tempId;
            try { hooks.onSuccess?.(realId, result); } catch (e) {}
            try { optsOnSuccess?.(realId, result); } catch (e) {}
        }).catch((e) => {
            try { hooks.onError?.(e); } catch (e2) {}
            try { optsOnError?.(e); } catch (e2) {}
        }).finally(() => {
            try { hooks.onFinally?.(); } catch (e) {}
            try { optsOnFinally?.(); } catch (e) {}
        });
        return shouldWait
            ? opPromise.then((result) => String(result?.realId || tempId).trim() || tempId)
            : Promise.resolve(tempId);
    }

    function __tmQueueCreateSiblingTask(taskId, content, options = {}) {
        const rejected = globalThis.__tmRejectBoardSnapshotWrite?.();
        if (rejected) return rejected;
        const sourceInfo = __tmResolveOptimisticTaskForLocalUse(taskId);
        const tid = sourceInfo.id;
        const text = String(content || '').trim();
        const hooks = (options && typeof options === 'object') ? options : {};
        const currentTask = sourceInfo.task;
        if (!tid || !currentTask) throw new Error(__tmT("task.currentTaskNotFound"));
        if (!text) throw new Error(__tmT("task.enterTheTaskContent"));
        if (typeof __tmIsMutationTaskPendingDeleted === 'function' && __tmIsMutationTaskPendingDeleted(tid)) {
            throw new Error(__tmT("task.theCurrentTaskIsBeingDeletedCannotCreateA"));
        }
        const parentTaskId = String(currentTask.parentTaskId || '').trim();
        if (parentTaskId && typeof __tmIsMutationTaskPendingDeleted === 'function' && __tmIsMutationTaskPendingDeleted(parentTaskId)) {
            throw new Error(__tmT("task.theParentTaskIsBeingDeletedCannotCreateA2"));
        }
        const requestedTaskId = String(hooks.requestedTaskId || '').trim() || __tmNewTaskBlockId();
        const tempId = requestedTaskId;
        const clientId = String(globalThis.__tmTaskIdentity?.createClientId?.('sibling') || __tmGenerateTempTaskId('client')).trim();
        try {
            globalThis.__tmTaskIdentity?.remember?.({
                clientId,
                tempId,
                kind: 'sibling',
                status: 'queued',
            });
        } catch (e) {}
        const docId = String(currentTask.docId || currentTask.root_id || '').trim();
        const shouldWait = hooks.wait !== false;
        let pendingPromise = null;
        const opPromise = __tmEnqueueQueuedOp({
            type: 'createSibling',
            docId,
            laneKey: docId ? `doc:${docId}` : `task:${tid}`,
            data: {
                sourceTaskId: tid,
                initialPatch: hooks.initialPatch,
                clientId,
                tempId,
                requestedTaskId,
                content: text,
                docId,
                suppressHint: true,
            },
        }, {
            wait: shouldWait,
            onPending: (promise) => {
                pendingPromise = promise;
            },
        });
        try { hooks.onQueued?.(tempId, { clientId }); } catch (e) {}
        const settlePromise = pendingPromise || opPromise;
        settlePromise.then((result) => {
            const realId = String(result?.realId || tempId).trim() || tempId;
            try { hooks.onSuccess?.(realId); } catch (e) {}
            if (hooks.silent !== true) hint(__tmT("task.siblingTaskCreated"), 'success');
        }).catch((e) => {
            try { hooks.onError?.(e); } catch (e2) {}
            if (hooks.silent !== true) hint(__tmT("task.failedToCreateSiblingTask", { message: e.message }), 'error');
        }).finally(() => {
            try { hooks.onFinally?.(); } catch (e) {}
        });
        return shouldWait
            ? opPromise.then((result) => String(result?.realId || tempId).trim() || tempId)
            : Promise.resolve(tempId);
    }

    window.tmCreateSubtask = async function(parentTaskId, ev, appendTemplateId = '') {
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}

        const parentInfo = __tmResolveOptimisticTaskForLocalUse(parentTaskId);
        const pid = parentInfo.id;
        const parentTask = parentInfo.task;
        if (!pid || !parentTask) {
            hint(__tmT("task.parentTaskNotFound"), 'error');
            return;
        }
        if (!__tmEnsureEditableTaskLike(parentTask, __tmT("ai.newSubtask"))) return;

        return await window.tmQuickAddOpen({
            relation: 'subtask',
            sourceTaskId: pid,
            docId: parentTask.docId || parentTask.root_id || '',
            ...(appendTemplateId ? { appendTemplateId, parentTitle: __tmTemplateTaskTitle(parentTask) } : {}),
        });
    };

    window.tmCreateSiblingTask = async function(taskId, ev) {
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}

        const sourceInfo = __tmResolveOptimisticTaskForLocalUse(taskId);
        const tid = sourceInfo.id;
        const currentTask = sourceInfo.task;
        if (!tid || !currentTask) {
            hint(__tmT("task.currentTaskNotFound2"), 'error');
            return;
        }
        if (!__tmEnsureEditableTaskLike(currentTask, __tmT("task.newSiblingTask"))) return;

        return await window.tmQuickAddOpen({
            relation: 'sibling',
            sourceTaskId: tid,
            docId: currentTask.docId || currentTask.root_id || '',
        });
    };

    let __tmQuickbarScheduledRefreshTimer = 0;

    globalThis.__taskHorizonScheduleQuickbarRefresh = (options = {}) => {
        const opts = (options && typeof options === 'object') ? options : {};
        const waitMs = Math.max(40, Math.min(180, Number(opts.delayMs) || 80));
        if (__tmQuickbarScheduledRefreshTimer) {
            try { clearTimeout(__tmQuickbarScheduledRefreshTimer); } catch (e) {}
            __tmQuickbarScheduledRefreshTimer = 0;
        }
        __tmQuickbarScheduledRefreshTimer = setTimeout(() => {
            __tmQuickbarScheduledRefreshTimer = 0;
            try { globalThis.__taskHorizonRefresh?.(); } catch (e) {}
        }, waitMs);
        return true;
    };

    // 注册全局刷新回调，供悬浮条调用
    globalThis.__taskHorizonRefresh = () => {
        try {
            const modifiedIds = Array.from(__tmModifiedTaskIds || []).map((id) => String(id || '').trim()).filter(Boolean);
            const pluginVisible = __tmIsPluginVisibleNow();
            if (pluginVisible) {
                if (modifiedIds.length > 0) {
                    modifiedIds.forEach((taskId) => {
                        try { __tmViewControllers.detail.patchTask(taskId); } catch (e) {}
                    });
                }
                let rerenderedInPlace = false;
                try {
                    const liveModal = globalThis.__tmRuntimeState?.getModal?.() || state.modal;
                    if (globalThis.__tmRuntimeState?.hasLiveModal?.(liveModal) ?? (state.modal && document.body.contains(state.modal))) {
                        rerenderedInPlace = !!__tmRerenderCurrentViewInPlace(liveModal);
                        if (!rerenderedInPlace) {
                            __tmScheduleViewRefresh({
                                mode: 'current',
                                withFilters: true,
                                reason: 'quickbar-refresh-visible',
                            });
                        }
                    }
                } catch (e) {}
                try { __tmModifiedTaskIds.clear(); } catch (e) {}
                return;
            }
            const runtimeMobile = globalThis.__tmRuntimeHost?.getInfo?.()?.runtimeMobileClient ?? __tmIsRuntimeMobileClient();
            if (runtimeMobile) {
                try {
                    modifiedIds.forEach((taskId) => {
                        try { __tmMarkQuickbarModifiedTask(taskId); } catch (e) {}
                    });
                } catch (e) {}
                try { __tmModifiedTaskIds.clear(); } catch (e) {}
                try {
                    if (typeof __tmScheduleMaybeAutoRefreshOnEnter === 'function') {
                        __tmScheduleMaybeAutoRefreshOnEnter('quickbar-refresh-hidden-mobile');
                    }
                } catch (e) {}
                return;
            }
            // 不可见时再退回静默就地刷新，避免切回页面后数据过旧。
            if (state.isRefreshing) {
                try {
                    if (typeof __tmScheduleMaybeAutoRefreshOnEnter === 'function') {
                        __tmScheduleMaybeAutoRefreshOnEnter('quickbar-refresh-busy');
                    }
                } catch (e) {}
                __tmScheduleSilentRefreshAfterQuickbarUpdate(500);
                return;
            }
            __tmScheduleSilentRefreshAfterQuickbarUpdate();
            try {
                if (typeof __tmScheduleMaybeAutoRefreshOnEnter === 'function') {
                    __tmScheduleMaybeAutoRefreshOnEnter('quickbar-refresh-hidden');
                }
            } catch (e) {}
        } catch (e) {
            console.error('__taskHorizonRefresh error:', e);
        }
    };

    // 标记任务被修改，供悬浮条调用
    globalThis.__taskHorizonMarkModified = (taskId) => {
        if (taskId) {
            __tmModifiedTaskIds.add(String(taskId));
        }
    };

    // 清除修改标记，供刷新后调用
    globalThis.__taskHorizonClearModified = () => {
        __tmModifiedTaskIds.clear();
    };

    globalThis.__taskHorizonBuildTaskLikeFromBlockId = async (blockId) => {
        try {
            return await __tmBuildTaskLikeFromBlockId(blockId);
        } catch (e) {
            return null;
        }
    };

    window.tmQuickAddClose = function() {
        if (state.quickAdd?.templateSubmitting || (typeof __tmTaskTemplateManager !== 'undefined' && __tmTaskTemplateManager?.saving)) return;
        if (typeof __tmCloseTaskTemplateManager === 'function') __tmCloseTaskTemplateManager(true);
        if (state.quickAdd?.templateInstance && typeof __tmPersistTemplateInstance === 'function') __tmPersistTemplateInstance();
        state.quickAddModal?.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
        if (typeof __tmInlineEditorState !== 'undefined' && state.quickAddModal?.contains(__tmInlineEditorState?.anchorEl)) __tmCloseInlineEditor('quick-add-close');
        state.__quickAddFieldsUnstack?.();
        state.__quickAddFieldsUnstack = null;
        state.__quickAddViewportCleanup?.();
        state.__quickAddViewportCleanup = null;
        window.tmQuickAddCloseDocPicker?.();
        state.__quickAddUnstack?.();
        state.__quickAddUnstack = null;
        if (state.quickAddModal) {
            try { state.quickAddModal.remove(); } catch (e) {}
            state.quickAddModal = null;
        }
        state.quickAdd = null;
        state.quickAddSubmitting = false;
    };

    // Files stay in memory with their draft until removed or successfully attached.
    const __tmQuickAddImageDrafts = new Map();

    function __tmGetQuickAddFieldEntries() {
        const qa = state.quickAdd;
        if (!qa) return [];
        return [
            { id: 'pin', name: __tmT('kernel.pin'), icon: 'pin', target: '.tm-quick-add-pin' },
            ...(!qa.relation ? [{ id: 'doc', name: __tmT('task.document'), icon: 'file-text', target: '.tm-quick-add-doc-field' }] : []),
            { id: 'date', name: __tmT('calendar.date'), icon: 'calendar-check', target: '.tm-quick-add-date-wrap' },
            { id: 'priority', name: __tmT('kernel.importance'), icon: 'flag', target: '#tmQuickAddPriorityBtn' },
            { id: 'status', name: __tmT('kernel.status'), icon: 'check-circle-2', target: '#tmQuickAddStatusBtn' },
            ...__tmGetQuickAddVisibleOptionCustomFieldDefs().map(field => ({
                id: `custom:${field.id}`, name: String(field.name || field.id), icon: 'tag', field,
            })),
        ];
    }

    function __tmGetQuickAddDisplayPlatform() {
        return __tmIsMobileDevice() ? 'mobile' : 'desktop';
    }

    function __tmIsQuickAddFieldVisible(entry) {
        if (state.quickAdd?.templateInstance) return entry.id === 'doc';
        const isMobile = __tmGetQuickAddDisplayPlatform() === 'mobile';
        const mobileVisibility = __tmNormalizeQuickAddFieldVisibility(SettingsStore.data.quickAddMobileFieldVisibility);
        if (isMobile && entry.id === 'pin' && !Object.prototype.hasOwnProperty.call(mobileVisibility, 'pin')) return false;
        const preferences = isMobile
            ? SettingsStore.data.quickAddMobileFieldVisibility ?? SettingsStore.data.quickAddFieldVisibility
            : SettingsStore.data.quickAddFieldVisibility;
        const visibility = __tmNormalizeQuickAddFieldVisibility(preferences);
        const key = entry.field ? 'customFields' : entry.id;
        return visibility[key] !== false;
    }

    function __tmGetQuickAddHeadingLabel(qa) {
        if (qa.docMode !== 'doc' || qa.relation || !qa.docId || qa.headingId === '__none__') return '';
        const defaultHeading = qa.headingId ? null : __tmGetDocDefaultTaskHeadingConfig(qa.docId);
        const headingId = qa.headingId || defaultHeading?.headingId;
        if (!headingId) return '';
        const heading = state.kanbanDocHeadingsByDocId?.[qa.docId]?.find(item => item.id === headingId);
        return heading?.content || defaultHeading?.headingText || (heading ? __tmT('task.untitledHeading') : '');
    }

    function __tmGetQuickAddFieldValueLabel(entry) {
        const qa = state.quickAdd || {};
        if (entry.id === 'pin') return qa.pinned ? __tmT('task.pinned') : __tmT('common.notSet');
        if (entry.id === 'doc') {
            if (qa.docMode === 'dailyNote') return __tmT('settings.todaySDailyNote');
            return [__tmResolveQuickAddDocName(qa.docId), __tmGetQuickAddHeadingLabel(qa)].filter(Boolean).join(' › ');
        }
        if (entry.id === 'date') return document.getElementById('tmQuickAddDateLabel')?.parentElement?.title || __tmT("common.notSet");
        if (entry.id === 'priority') return { high: __tmT("common.high"), medium: __tmT("common.medium"), low: __tmT("common.low") }[qa.priority] || __tmT("common.none");
        if (entry.id === 'status') {
            const option = (SettingsStore.data.customStatusOptions || []).find(option => option.id === qa.customStatus);
            return option ? globalThis.__taskHorizonHostBridge.i18n.builtinName('status', option) : __tmT("homepage.toDo");
        }
        const value = __tmNormalizeCustomFieldValue(entry.field, qa.customFieldValues?.[entry.field.id]);
        if (entry.field.type === 'date' && value && __tmIsCustomDateValue(value)) return __tmFormatTaskCardDateValueFromValue(value);
        if (entry.field.type === 'text' || entry.field.type === 'date') return value || __tmT("common.notSet");
        const values = Array.isArray(value) ? value : value ? [value] : [];
        return values.map(id => __tmFindCustomFieldOption(entry.field, id)?.name || id).join('、') || __tmT("common.notSet");
    }

    function __tmApplyQuickAddFieldVisibility() {
        __tmGetQuickAddFieldEntries().forEach(entry => {
            if (entry.target) {
                const target = state.quickAddModal?.querySelector(entry.target);
                if (target) target.hidden = !__tmIsQuickAddFieldVisible(entry);
            }
        });
        const more = state.quickAddModal?.querySelector('#tmQuickAddMoreBtn');
        if (more) more.hidden = !!state.quickAdd?.templateInstance;
        if (document.getElementById('tmQuickAddMoreMenu')) __tmRenderQuickAddMoreMenu();
    }

    function __tmRenderQuickAddMoreMenu() {
        const menu = document.getElementById('tmQuickAddMoreMenu');
        if (!menu || !state.quickAdd) return;
        const hiddenFields = __tmGetQuickAddFieldEntries().filter(entry => !__tmIsQuickAddFieldVisible(entry));
        const templates = typeof __tmTaskTemplateLibrary === 'function' ? __tmTaskTemplateLibrary().items : [];
        const templateRows = templates.map(item => `<button type="button" class="tm-quick-add-menu-row tm-quick-add-template-choice" role="menuitem" data-quick-add-template-id="${esc(item.id)}" ${__tmRunningTaskTemplateIds.has(item.id) ? 'disabled' : ''} aria-current="${state.quickAdd.templateInstance?.templateId === item.id ? 'true' : 'false'}"><span>${esc(item.name)}</span><small>${__tmTemplateFlat(item.nodes).length}</small></button>`).join('');
        if (menu.dataset.quickAddView === 'templates') {
            menu.setAttribute('aria-label', __tmT("taskTemplate.menu"));
            menu.innerHTML = `
                <button type="button" class="tm-quick-add-menu-row tm-quick-add-template-back" role="menuitem" data-quick-add-template-back>${__tmRenderLucideIcon('arrow-left')}<span>${__tmT("quickbar.more")}</span></button>
                <div class="tm-quick-add-template-submenu-list">${templateRows || `<p class="tm-task-template-empty">${__tmT("taskTemplate.noTemplates")}</p>`}</div>
                ${state.quickAdd.templateInstance ? `<button type="button" class="tm-quick-add-menu-row" role="menuitem" data-quick-add-action="template-plain">${__tmRenderLucideIcon('list-bullets')}<span>${__tmT("taskTemplate.direct")}</span></button>` : ''}
                <div class="tm-quick-add-template-submenu-divider"></div>
                <button type="button" class="tm-quick-add-menu-row" role="menuitem" data-quick-add-action="template-manage">${__tmRenderLucideIcon('settings')}<span>${__tmT("taskTemplate.manage")}</span></button>`;
            return;
        }
        menu.setAttribute('aria-label', __tmT("task.moreNewTaskActions"));
        menu.innerHTML = `
            <button type="button" class="tm-quick-add-menu-row tm-quick-add-template-submenu-trigger" role="menuitem" data-quick-add-template-trigger aria-haspopup="menu" aria-expanded="false">
                ${__tmRenderLucideIcon('stack-simple')}<span>${__tmT("taskTemplate.menu")}</span>${__tmRenderLucideIcon('chevron-right', 'tm-quick-add-template-submenu-arrow', { size: 14 })}
            </button>
            <button type="button" class="tm-quick-add-menu-row" role="menuitem" data-quick-add-action="image">${__tmRenderLucideIcon('image')}<span>${__tmT("task.addImage")}</span></button>
            ${hiddenFields.length ? `<div class="tm-quick-add-menu-fields">${hiddenFields.map(entry => `
                <button type="button" class="tm-quick-add-menu-row" role="menuitem" data-quick-add-field="${esc(entry.id)}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.settings", { name: entry.name, value2: __tmGetQuickAddFieldValueLabel(entry) })}">
                    ${__tmRenderLucideIcon(entry.icon)}<span>${esc(entry.name)}</span><span class="tm-quick-add-menu-value">${esc(__tmGetQuickAddFieldValueLabel(entry))}</span>
                </button>`).join('')}
                ${state.quickAdd.docMode === 'doc' && hiddenFields.some(entry => entry.id === 'doc') ? `
                    <button type="button" class="tm-quick-add-menu-row" role="menuitem" data-quick-add-action="heading">${__tmRenderLucideIcon('caret-down')}<span>${__tmT('task.selectTaskHeading')}</span></button>` : ''}
            </div>` : ''}
            <button type="button" class="tm-quick-add-menu-row" role="menuitem" data-quick-add-action="fields">${__tmRenderLucideIcon('settings')}<span>${__tmT("task.fieldSettings")}</span></button>`;
    }

    window.tmQuickAddOpenMoreMenu = function(event) {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        const qa = state.quickAdd;
        const anchor = document.getElementById('tmQuickAddMoreBtn');
        if (!qa || qa.initializing || qa.uploadingImages || qa.templateInstance || !anchor) return;
        if (document.getElementById('tmQuickAddMoreMenu')) { __tmCloseInlineEditor('quick-add-more-toggle'); return; }
        __tmOpenInlineEditor(anchor, ({ editor, close, onCleanup }) => {
            editor.classList.add('tm-quick-add-more-menu');
            editor.id = 'tmQuickAddMoreMenu';
            editor.setAttribute('role', 'menu');
            editor.setAttribute('aria-label', __tmT("task.moreNewTaskActions"));
            anchor.setAttribute('aria-expanded', 'true');
            onCleanup(() => anchor.setAttribute('aria-expanded', 'false'));
            __tmRenderQuickAddMoreMenu();
            let templateViewUnstack = null;
            const showMoreView = () => {
                templateViewUnstack?.();
                templateViewUnstack = null;
                editor.dataset.quickAddView = 'main';
                __tmRenderQuickAddMoreMenu();
                editor.querySelector('[data-quick-add-template-trigger]')?.focus({ preventScroll: true });
            };
            const showTemplateView = () => {
                editor.dataset.quickAddView = 'templates';
                __tmRenderQuickAddMoreMenu();
                templateViewUnstack = __tmModalStackBind(() => {
                    templateViewUnstack = null;
                    editor.dataset.quickAddView = 'main';
                    __tmRenderQuickAddMoreMenu();
                    editor.querySelector('[data-quick-add-template-trigger]')?.focus({ preventScroll: true });
                });
                (editor.querySelector('[data-quick-add-template-id]:not(:disabled)')
                    || editor.querySelector('[data-quick-add-action="template-manage"]')
                    || editor.querySelector('[data-quick-add-template-back]'))?.focus({ preventScroll: true });
            };
            onCleanup(() => { templateViewUnstack?.(); templateViewUnstack = null; });
            editor.addEventListener('click', e => {
                e.stopPropagation();
                const button = e.target.closest('button');
                if (!button) return;
                if (button.matches('[data-quick-add-template-trigger]')) {
                    showTemplateView();
                    return;
                }
                if (button.matches('[data-quick-add-template-back]')) {
                    showMoreView();
                    return;
                }
                const id = button.dataset.quickAddField;
                const templateId = button.dataset.quickAddTemplateId;
                if (templateId) {
                    if (button.disabled) return;
                    close();
                    window.tmQuickAddUseTemplate?.(templateId);
                    return;
                }
                close();
                if (button.dataset.quickAddAction === 'template-plain') {
                    state.quickAdd.templateInstance = null;
                    __tmRenderQuickAddTemplate();
                    __tmPersistTemplateInstance();
                    __tmRefreshQuickAddInputLayout(state.quickAddModal);
                }
                else if (button.dataset.quickAddAction === 'template-manage') window.tmOpenTaskTemplateManager();
                else if (button.dataset.quickAddAction === 'image') document.getElementById('tmQuickAddImageInput')?.click();
                else if (button.dataset.quickAddAction === 'fields') window.tmQuickAddOpenFieldSettings();
                else if (button.dataset.quickAddAction === 'heading') window.tmQuickAddOpenHeadingPicker(anchor);
                else if (id === 'doc') window.tmQuickAddOpenDocPicker();
                else if (id === 'pin') window.tmQuickAddTogglePinned?.();
                else if (id === 'date') window.tmQuickAddOpenDatePicker(anchor);
                else if (id === 'priority') window.tmQuickAddOpenPriorityPicker({ currentTarget: anchor });
                else if (id === 'status') window.tmQuickAddOpenStatusPicker(anchor);
                else if (id?.startsWith('custom:')) window.tmQuickAddOpenCustomFieldPicker(id.slice(7), { currentTarget: anchor });
            });
            editor.addEventListener('keydown', e => {
                if (e.key === 'ArrowRight' && document.activeElement.matches?.('[data-quick-add-template-trigger]')) {
                    e.preventDefault(); showTemplateView();
                    return;
                }
                if (e.key === 'ArrowLeft' && editor.dataset.quickAddView === 'templates') {
                    e.preventDefault(); showMoreView();
                    return;
                }
                if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                const buttons = Array.from(editor.querySelectorAll('button')).filter(item => !item.disabled && item.getClientRects().length);
                const index = buttons.indexOf(document.activeElement);
                const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1
                    : (index + (e.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
                buttons[next]?.focus();
            });
            onCleanup(__tmBindCustomFieldPickerViewport(editor, anchor));
        });
    };

    window.tmQuickAddCloseFieldSettings = function() {
        const modal = state.quickAddModal;
        if (!modal) return;
        state.__quickAddFieldsUnstack?.();
        state.__quickAddFieldsUnstack = null;
        modal.querySelector('#tmQuickAddFieldSettings').hidden = true;
        modal.querySelector('.tm-quick-add-compose-view').hidden = false;
        modal.classList.remove('tm-quick-add-settings-open');
        __tmRefreshQuickAddInputLayout(modal);
        document.getElementById('tmQuickAddMoreBtn')?.focus({ preventScroll: true });
    };

    window.tmQuickAddOpenFieldSettings = function() {
        const modal = state.quickAddModal;
        if (!modal || !state.quickAdd) return;
        const panel = modal.querySelector('#tmQuickAddFieldSettings');
        const platform = __tmGetQuickAddDisplayPlatform();
        const entries = __tmGetQuickAddFieldEntries().filter(entry => !entry.field);
        const renderRows = rows => rows.map(entry => `<label class="tm-quick-add-field-setting">
            ${__tmRenderLucideIcon(entry.icon)}<span>${esc(entry.name)}</span>
            <input class="b3-switch" type="checkbox" data-quick-add-visibility="${esc(entry.id)}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.showInToolbar", { name: entry.name })}" ${__tmIsQuickAddFieldVisible(entry) ? 'checked' : ''}>
        </label>`).join('');
        panel.innerHTML = `<div class="tm-quick-add-settings-head">
            <button type="button" class="tm-quick-add-settings-back" onclick="tmQuickAddCloseFieldSettings()" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.backnewTask")}">${__tmRenderLucideIcon('arrow-left')}</button>
            <strong>${__tmT("task.fieldSettings")}</strong><button type="button" class="tm-btn tm-btn-secondary" onclick="tmQuickAddCloseFieldSettings()">${__tmT("quickbar.done")}</button>
        </div><p class="tm-quick-add-settings-description">${__tmT("task.configuresOnlyWhenClosedItMovesIntoTheMore", { value1: platform === 'mobile' ? __tmT("calendar.mobile") : __tmT("calendar.desktop") })}</p>
        <div class="tm-quick-add-settings-list">${renderRows(entries)}
            <div class="tm-quick-add-settings-group">${__tmT("task.specificColumnsFollowTheDocumentGroupSDisplaySettings")}</div>
            ${renderRows([{ id: 'customFields', name: '自定义列', icon: 'tag' }])}
        </div>`;
        panel.onchange = async event => {
            const input = event.target;
            const id = input.dataset.quickAddVisibility;
            if (!id) return;
            const key = platform === 'mobile' ? 'quickAddMobileFieldVisibility' : 'quickAddFieldVisibility';
            SettingsStore.data[key] = { ...__tmNormalizeQuickAddFieldVisibility(SettingsStore.data[key]), [id]: input.checked };
            __tmRenderQuickAddCustomFields();
            __tmApplyQuickAddFieldVisibility();
            try { await SettingsStore.save(); } catch (e) { hint(__tmT("task.failedToSaveTheFieldDisplaySettingsTryAgain"), 'warning'); }
        };
        modal.querySelector('.tm-quick-add-compose-view').hidden = true;
        panel.hidden = false;
        modal.classList.add('tm-quick-add-settings-open');
        state.__quickAddFieldsUnstack?.();
        state.__quickAddFieldsUnstack = __tmModalStackBind(() => window.tmQuickAddCloseFieldSettings());
        panel.querySelector('button')?.focus({ preventScroll: true });
    };

    function __tmRenderQuickAddImages() {
        const qa = state.quickAdd;
        const strip = document.getElementById('tmQuickAddImages');
        if (!qa || !strip) return;
        strip.hidden = !qa.images.length;
        strip.innerHTML = qa.images.map(image => `<div class="tm-quick-add-image">
            <button type="button" class="tm-quick-add-image-preview" data-quick-add-preview="${esc(image.id)}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.preview2", { name: image.file.name })}"><img src="${esc(image.url)}" alt="${esc(image.file.name)}"></button>
            <button type="button" class="tm-quick-add-image-remove" data-quick-add-remove="${esc(image.id)}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.remove3", { name: image.file.name })}">${__tmRenderLucideIcon('x')}</button>
        </div>`).join('');
        __tmRefreshQuickAddInputLayout(state.quickAddModal);
    }

    function __tmAddQuickAddImages(files) {
        const qa = state.quickAdd;
        if (!qa || qa.uploadingImages) return;
        const images = Array.from(files || []).filter(file => String(file.type || '').startsWith('image/'));
        if (!images.length) return;
        images.forEach(file => qa.images.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, url: URL.createObjectURL(file), path: '' }));
        __tmQuickAddImageDrafts.set(qa.draftScope, qa.images);
        __tmRenderQuickAddImages();
    }

    function __tmBindQuickAddImages(modal, qa) {
        qa.images = __tmQuickAddImageDrafts.get(qa.draftScope) || [];
        const input = modal.querySelector('#tmQuickAddImageInput');
        input.onchange = () => { __tmAddQuickAddImages(input.files); input.value = ''; };
        modal.addEventListener('paste', event => {
            const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith('image/'));
            if (!files.length || qa.uploadingImages) return;
            event.preventDefault();
            __tmAddQuickAddImages(files);
        });
        modal.addEventListener('dragover', event => {
            if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        });
        modal.addEventListener('drop', event => {
            if (!event.dataTransfer?.files?.length) return;
            event.preventDefault();
            __tmAddQuickAddImages(event.dataTransfer.files);
        });
        modal.querySelector('#tmQuickAddImages').onclick = event => {
            const button = event.target.closest('button');
            if (!button || qa.uploadingImages) return;
            const id = button.dataset.quickAddRemove || button.dataset.quickAddPreview;
            const image = qa.images.find(item => item.id === id);
            if (!image) return;
            if (button.dataset.quickAddRemove) {
                qa.images.splice(qa.images.indexOf(image), 1);
                URL.revokeObjectURL(image.url);
                __tmRenderQuickAddImages();
                return;
            }
            const preview = document.createElement('dialog');
            preview.className = 'tm-quick-add-image-dialog';
            const img = document.createElement('img');
            img.src = image.url;
            img.alt = image.file.name;
            const close = document.createElement('button');
            close.type = 'button';
            close.textContent = __tmT("common.close");
            close.onclick = () => preview.close();
            preview.append(img, close);
            modal.appendChild(preview);
            const unstack = __tmModalStackBind(() => preview.close());
            preview.addEventListener('close', () => { unstack?.(); preview.remove(); button.focus(); }, { once: true });
            preview.showModal();
        };
        __tmRenderQuickAddImages();
    }

    async function __tmUploadQuickAddImages(qa) {
        for (const image of qa.images || []) {
            if (image.path) continue;
            const paths = await __tmUploadTaskAttachmentFiles([image.file], { assetsDirPath: '/assets/' });
            if (paths.length !== 1) throw new Error(__tmT("task.imageUploadFailed", { name: image.file.name }));
            image.path = paths[0];
        }
        return (qa.images || []).map(image => image.path);
    }

    function __tmClearSubmittedQuickAddImages(scope, submittedImages) {
        if (!submittedImages?.length) return;
        const current = __tmQuickAddImageDrafts.get(scope) || [];
        submittedImages.forEach(image => URL.revokeObjectURL(image.url));
        const remaining = current.filter(image => !submittedImages.includes(image));
        if (remaining.length) __tmQuickAddImageDrafts.set(scope, remaining);
        else __tmQuickAddImageDrafts.delete(scope);
        if (state.quickAdd?.draftScope === scope) {
            state.quickAdd.images = remaining;
            __tmRenderQuickAddImages();
        }
    }

    function __tmDetachQuickAddImagesForTemplate(qa, submittedImages) {
        if (!qa || !submittedImages?.length) return;
        const current = __tmQuickAddImageDrafts.get(qa.draftScope) || [];
        const remaining = current.filter(image => !submittedImages.includes(image));
        if (remaining.length) __tmQuickAddImageDrafts.set(qa.draftScope, remaining);
        else __tmQuickAddImageDrafts.delete(qa.draftScope);
        qa.images = remaining;
    }

    function __tmRestoreQuickAddImagesAfterTemplateFailure(scope, images) {
        if (!images?.length) return;
        const current = __tmQuickAddImageDrafts.get(scope) || [];
        const restored = [...current, ...images.filter(image => !current.includes(image))];
        __tmQuickAddImageDrafts.set(scope, restored);
    }

    function __tmBuildQuickAddCustomFieldButtonHtml(field, value) {
        const fieldId = String(field?.id || '').trim();
        if (!fieldId) return '';
        const fieldName = String(field?.name || fieldId).trim() || fieldId;
        const isMulti = String(field?.type || '').trim() === 'multi';
        const displayHtml = __tmBuildCustomFieldDisplayHtml(field, value, {
            compactDate: true,
            emptyText: __tmT("common.notSet"),
            maxTags: isMulti ? 2 : 1,
        });
        return `
            <button class="tm-btn tm-btn-secondary tm-quick-add-tool tm-quick-add-custom-field${field.type === 'date' ? ' tm-quick-add-custom-field--date' : ''}"
                    type="button"
                    data-tm-quick-add-custom-field="${esc(fieldId)}"
                    onclick="tmQuickAddOpenCustomFieldPicker('${escSq(fieldId)}', event)">
                <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(fieldName)}</span>
                <span style="display:inline-flex;align-items:center;gap:3px;min-width:0;overflow:hidden;">${displayHtml}</span>
            </button>
        `;
    }

    function __tmRenderQuickAddCustomFields() {
        const wrap = document.getElementById('tmQuickAddCustomFields');
        if (!wrap) return;
        const qa = state.quickAdd;
        const fields = __tmGetQuickAddVisibleOptionCustomFieldDefs().filter(field => __tmIsQuickAddFieldVisible({ id: `custom:${field.id}`, field }));
        if (!qa || !fields.length) {
            wrap.innerHTML = '';
            wrap.style.display = 'none';
            return;
        }
        qa.customFieldValues = __tmNormalizeQuickAddCustomFieldValues(qa.customFieldValues || {});
        wrap.innerHTML = fields.map((field) => {
            const fieldId = String(field?.id || '').trim();
            return __tmBuildQuickAddCustomFieldButtonHtml(field, qa.customFieldValues?.[fieldId]);
        }).join('');
        wrap.style.display = wrap.innerHTML.trim() ? 'contents' : 'none';
    }

    window.tmQuickAddOpenCustomFieldPicker = function(fieldId, ev) {
        const qa = state.quickAdd;
        const fid = String(fieldId || '').trim();
        const field = __tmGetQuickAddVisibleOptionCustomFieldDefs()
            .find((item) => String(item?.id || '').trim() === fid);
        const escapedFieldId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(fid)
            : fid.replace(/["\\]/g, '\\$&');
        const btn = ev?.currentTarget instanceof HTMLElement
            ? ev.currentTarget
            : document.querySelector(`[data-tm-quick-add-custom-field="${escapedFieldId}"]`);
        try {
            ev?.preventDefault?.();
            ev?.stopPropagation?.();
        } catch (e) {}
        if (!qa || !field || !(btn instanceof HTMLElement)) return;
        if (field.type === 'date') {
            window.tmPickCustomDate(btn, field.name || fid, qa.customFieldValues?.[fid]).then((value) => {
                if (value === null || state.quickAdd !== qa) return;
                if (!__tmGetQuickAddVisibleOptionCustomFieldDefs().some((item) => item.id === fid)) return;
                qa.customFieldValues ||= {};
                if (value) qa.customFieldValues[fid] = value;
                else delete qa.customFieldValues[fid];
                window.tmQuickAddRenderMeta?.();
            }).catch((e) => hint(__tmT("task.updateFailed", { message: e.message }), 'error'));
            return;
        }
        if (field.type === 'text') {
            __tmOpenInlineEditor(btn, ({ editor, close, onCleanup }) => {
                editor.classList.add('tm-quick-add-text-editor');
                const input = document.createElement('textarea');
                input.className = 'tm-prompt-input';
                input.rows = 4;
                input.value = String(qa.customFieldValues?.[fid] || '');
                input.setAttribute('aria-label', String(field.name || fid));
                input.oninput = () => {
                    qa.customFieldValues[fid] = input.value;
                    window.tmQuickAddRenderMeta?.();
                };
                const done = document.createElement('button');
                done.type = 'button';
                done.className = 'tm-btn tm-btn-primary';
                done.textContent = __tmT("quickbar.done");
                done.onclick = () => close();
                editor.append(input, done);
                onCleanup(__tmBindCustomFieldPickerViewport(editor, btn));
            });
            return;
        }
        const isMulti = String(field?.type || '').trim() === 'multi';
        const current = __tmNormalizeCustomFieldValue(field, qa.customFieldValues?.[fid]);
        const draft = new Set(Array.isArray(current) ? current : (String(current || '').trim() ? [String(current || '').trim()] : []));
        const expandedIds = __tmGetDefaultExpandedCustomFieldOptionIds(field);
        const syncQuickAddValue = () => {
            if (!qa.customFieldValues || typeof qa.customFieldValues !== 'object' || Array.isArray(qa.customFieldValues)) {
                qa.customFieldValues = {};
            }
            if (isMulti) {
                const values = Array.from(draft).filter(Boolean);
                if (values.length) qa.customFieldValues[fid] = values;
                else delete qa.customFieldValues[fid];
            } else {
                const value = Array.from(draft)[0] || '';
                if (value) qa.customFieldValues[fid] = value;
                else delete qa.customFieldValues[fid];
            }
            qa.customFieldValues = __tmNormalizeQuickAddCustomFieldValues(qa.customFieldValues);
            window.tmQuickAddRenderMeta?.();
        };
        __tmOpenInlineEditor(btn, ({ editor, close, onCleanup }) => {
            try { editor.classList.add('tm-custom-field-inline-editor', 'tm-quick-add-custom-field-picker'); } catch (e) {}
            editor.style.zIndex = '100020';
            editor.style.minWidth = '0';
            editor.style.width = '260px';
            editor.style.maxWidth = `${Math.max(180, Math.min(300, (window.innerWidth || 320) - 24))}px`;
            editor.style.padding = '6px';
            const wrap = document.createElement('div');
            wrap.className = 'tm-custom-field-inline-wrap';
            wrap.style.display = 'flex';
            wrap.style.flexDirection = 'column';
            wrap.style.gap = '4px';
            wrap.style.width = '100%';
            const title = document.createElement('div');
            title.style.cssText = 'font-size:12px;color:var(--tm-secondary-text);padding:0 2px 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            title.textContent = String(field?.name || fid || __tmT("task.customColumn")).trim() || __tmT("task.customColumn");
            wrap.appendChild(title);
            const list = document.createElement('div');
            list.className = 'tm-custom-field-inline-list';
            list.style.display = 'flex';
            list.style.flexDirection = 'column';
            list.style.gap = '3px';
            list.style.width = '100%';
            wrap.appendChild(list);
            const runtime = __tmBuildCustomFieldOptionRuntime(field);
            const renderOptions = () => {
                __tmRenderCustomFieldOptionTreePicker(list, field, draft, {
                    expandedIds,
                    runtime,
                    search,
                    onToggle: (optionId, { historical }) => {
                        if (isMulti) {
                            if (draft.has(optionId)) draft.delete(optionId);
                            else draft.add(optionId);
                            syncQuickAddValue();
                            renderOptions();
                            return;
                        }
                        draft.clear();
                        if (!historical) draft.add(optionId);
                        syncQuickAddValue();
                        close();
                    },
                });
            };
            const search = __tmCreateCustomFieldOptionSearch(list, renderOptions);
            wrap.insertBefore(search.element, list);
            renderOptions();
            const actions = document.createElement('div');
            actions.style.cssText = 'display:flex;gap:4px;justify-content:flex-end;padding-top:2px;';
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'tm-btn tm-btn-gray';
            clearBtn.style.cssText = 'padding:3px 8px;font-size:12px;';
            clearBtn.textContent = __tmT("common.clear");
            clearBtn.onclick = () => {
                draft.clear();
                syncQuickAddValue();
                if (isMulti) renderOptions();
                else close();
            };
            actions.appendChild(clearBtn);
            if (isMulti) {
                const doneBtn = document.createElement('button');
                doneBtn.type = 'button';
                doneBtn.className = 'tm-btn tm-btn-primary';
                doneBtn.style.cssText = 'padding:3px 8px;font-size:12px;';
                doneBtn.textContent = __tmT("quickbar.done");
                doneBtn.onclick = () => close();
                actions.appendChild(doneBtn);
            }
            wrap.appendChild(actions);
            editor.appendChild(wrap);
            onCleanup(__tmBindCustomFieldPickerViewport(editor, btn));
        }, { autoFocus: !__tmIsMobileDevice() });
    };

    function __tmRefreshQuickAddInputLayout(modal) {
        if (!modal?.isConnected) return;
        const input = modal.querySelector('#tmQuickAddInput');
        const remark = modal.querySelector('#tmQuickAddRemark');
        const templateMode = !!state.quickAdd?.templateInstance;
        const count = state.quickAdd?.templateInstance && typeof __tmTemplateCount === 'function'
            ? __tmTemplateCount() : __tmSplitTaskInputLines(input?.value || '').length;
        const submit = modal.querySelector('#tmQuickAddSubmitBtn');
        if (submit) {
            submit.textContent = count > 1 || state.quickAdd?.appendSubtasks ? __tmT("task.add2", { count: count }) : __tmT("settings.add");
            if (state.quickAdd?.appendSubtasks && state.quickAdd.templateInstance?.execution) {
                submit.textContent = __tmT('taskTemplate.resume', { count });
            }
            if (state.quickAdd?.templateSubmitting) submit.textContent = __tmT("taskTemplate.creating");
            if (state.quickAdd?.uploadingImages) submit.textContent = __tmT("task.uploading2");
            submit.disabled = count === 0 || !!state.quickAdd?.initializing || !!state.quickAdd?.uploadingImages || !!state.quickAdd?.templateSubmitting;
        }
        const hint = modal.querySelector('#tmQuickAddBatchHint');
        if (hint) {
            hint.hidden = templateMode || count < 2;
            hint.textContent = state.quickAdd?.images?.length
                ? __tmT("task.totalTasksTheRemarkAndImagesApplyToThe", { count: count })
                : __tmT("task.totalTasksTheRemarkAppliesToTheFirstTask", { count: count });
        }
        if (remark) {
            remark.hidden = templateMode;
            remark.placeholder = __tmT("kernel.note");
            remark.setAttribute('aria-label', count > 1 ? __tmT("task.remarkAppliesToTheFirstTaskOnly") : __tmT("kernel.note"));
        }
        [input, remark].forEach((el) => {
            if (!el) return;
            const scrollTop = el.scrollTop;
            el.style.height = 'auto';
            el.style.height = `${el.scrollHeight}px`;
            el.scrollTop = scrollTop;
        });
    }

    function __tmGetQuickAddInputForPicker(anchorEl) {
        if (!window.matchMedia?.('(max-width: 640px)')?.matches) return null;
        const modal = state.quickAddModal;
        const input = document.activeElement;
        if (!modal?.contains(anchorEl) || !modal.contains(input)) return null;
        return input?.id === 'tmQuickAddInput' || input?.id === 'tmQuickAddRemark' ? input : null;
    }

    function __tmBindQuickAddPickerInputFocus(surface, anchorEl = surface) {
        const preserve = (event) => {
            if (!__tmGetQuickAddInputForPicker(anchorEl) || event.button > 0) return;
            const target = event.target instanceof Element ? event.target : null;
            // 日期、搜索等真正的输入控件仍可获得焦点；点选按钮时保留任务输入和光标。
            if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
            if (event.type === 'pointerdown' || event.type === 'mousedown') event.preventDefault();
            else event.stopPropagation();
        };
        surface.addEventListener('pointerdown', preserve, true);
        surface.addEventListener('mousedown', preserve, true);
        surface.addEventListener('touchstart', preserve, { passive: true });
        surface.addEventListener('touchend', preserve, { passive: true });
        surface.addEventListener('click', preserve);
        return () => {
            surface.removeEventListener('pointerdown', preserve, true);
            surface.removeEventListener('mousedown', preserve, true);
            surface.removeEventListener('touchstart', preserve);
            surface.removeEventListener('touchend', preserve);
            surface.removeEventListener('click', preserve);
        };
    }

    function __tmBindQuickAddViewport(modal) {
        state.__quickAddViewportCleanup?.();
        const viewport = window.visualViewport;
        let frame = 0;
        const sync = () => {
            frame = 0;
            if (!modal.isConnected) return;
            const mobile = window.matchMedia?.('(max-width: 640px)')?.matches;
            const height = Number(viewport?.height) || window.innerHeight;
            modal.style.setProperty('--tm-quick-add-viewport-height', `${height}px`);
            modal.style.setProperty('--tm-quick-add-viewport-top', `${viewport?.offsetTop || 0}px`);
            modal.style.setProperty('--tm-quick-add-viewport-left', `${viewport?.offsetLeft || 0}px`);
            modal.style.setProperty('--tm-quick-add-viewport-width', `${viewport?.width || window.innerWidth}px`);
            modal.classList.toggle('tm-quick-add-keyboard-open', !!mobile && window.innerHeight - height > 100);
            ['top', 'left', 'width', 'height'].forEach((key) => {
                const value = { top: viewport?.offsetTop || 0, left: viewport?.offsetLeft || 0,
                    width: viewport?.width || window.innerWidth, height }[key];
                modal.style[key] = mobile ? `${value}px` : '';
            });
            __tmRefreshQuickAddInputLayout(modal);
        };
        const schedule = () => {
            if (!frame) frame = requestAnimationFrame(sync);
        };
        window.addEventListener('resize', schedule, { passive: true });
        viewport?.addEventListener('resize', schedule, { passive: true });
        viewport?.addEventListener('scroll', schedule, { passive: true });
        state.__quickAddViewportCleanup = () => {
            if (frame) cancelAnimationFrame(frame);
            window.removeEventListener('resize', schedule);
            viewport?.removeEventListener('resize', schedule);
            viewport?.removeEventListener('scroll', schedule);
        };
        sync();
    }

    window.tmQuickAddTogglePinned = function() {
        const qa = state.quickAdd;
        if (!qa) return;
        qa.pinned = !qa.pinned;
        const button = state.quickAddModal?.querySelector('#tmQuickAddPinBtn');
        if (!button) return;
        button.setAttribute('aria-pressed', String(!!qa.pinned));
        button.title = __tmT(qa.pinned ? 'ai.unpin' : 'kernel.pin');
    };

    window.tmQuickAddOpen = async function(options = {}) {
        if (state.quickAdd?.templateSubmitting) return state.quickAdd;
        const relation = options.relation === 'subtask' || options.relation === 'sibling' ? options.relation : '';
        const sourceTaskId = relation ? String(options.sourceTaskId || '').trim() : '';
        const appendSubtasks = relation === 'subtask' && !!sourceTaskId && !!options.appendTemplateId;
        const dialogTitle = appendSubtasks ? __tmT("taskTemplate.appendSubtasks")
            : relation === 'subtask' ? __tmT("ai.newSubtask") : relation === 'sibling' ? __tmT("task.newSiblingTask") : __tmT("common.newTask");
        try { __tmApplyAppearanceThemeVars(); } catch (e) {}
        if (state.quickAddModal) window.tmQuickAddClose?.();
        state.__quickAddViewportCleanup?.();
        state.__quickAddViewportCleanup = null;
        if (state.quickAddModal) {
            state.__quickAddUnstack?.();
            state.__quickAddUnstack = null;
            try { state.quickAddModal.remove(); } catch (e) {}
            state.quickAddModal = null;
        }
        if (state.quickAddDocPicker) {
            window.tmQuickAddCloseDocPicker();
        }

        const stOptions = SettingsStore.data.customStatusOptions || [];
        const defaultStatusId = __tmGetDefaultUndoneStatusId(stOptions);
        const inheritedPatch = relation === 'subtask'
            ? __tmBuildSubtaskInheritedPatch(__tmResolveOptimisticTaskForLocalUse(sourceTaskId).task)
            : {};
        state.quickAdd = {
            initializing: true,
            relation,
            sourceTaskId,
            appendSubtasks,
            parentTitle: options.parentTitle || sourceTaskId,
            draftScope: appendSubtasks ? `appendSubtasks:${sourceTaskId}` : relation ? `${relation}:${sourceTaskId}` : '',
            docId: '',
            docMode: 'doc',
            headingId: String(options.headingId || '').trim(),
            customStatus: defaultStatusId,
            priority: 'none',
            startDate: '',
            completionTime: __tmResolveQuickAddDefaultCompletionTime(),
            dateMode: 'manual',
            repeatRule: __tmNormalizeTaskRepeatRule(''),
            repeatState: __tmNormalizeTaskRepeatState(null),
            reminderDraft: null,
            reminderDraftOpening: false,
            customFieldValues: {},
            remark: '',
            ...inheritedPatch,
            pinned: !!SettingsStore.data.pinNewTasksByDefault,
            inheritedDateFields: ['startDate', 'completionTime'].filter(field => Object.prototype.hasOwnProperty.call(inheritedPatch, field)),
        };
        const qa = state.quickAdd;

        if (appendSubtasks) {
            qa.templateInstance = __tmResolveQuickAddTemplate(qa, options.appendTemplateId);
            if (!qa.templateInstance) {
                state.quickAdd = null;
                hint(__tmT("taskTemplate.noSubtasks"), 'warning');
                return;
            }
        }
        const modal = document.createElement('div');
        modal.className = 'tm-quick-add-modal tm-quick-add-modal--composer';
        modal.style.zIndex = '100010';

        modal.innerHTML = `
            <div class="tm-prompt-box tm-quick-add-box" role="dialog" aria-modal="true" aria-label="${dialogTitle}">
                <button type="button" class="tm-quick-add-close" id="tmQuickAddCloseBtn" onclick="tmQuickAddClose()" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.off", { dialogTitle: dialogTitle })}">${__tmRenderLucideIcon('x')}</button>
                <div class="tm-quick-add-compose-view">
                <div class="tm-quick-add-fields">
                    <textarea id="tmQuickAddInput" class="tm-prompt-input tm-quick-add-title-input" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("task.whatNeedsDoing")}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.taskContentOneTaskPerLine")}" enterkeyhint="enter" rows="1"></textarea>
                    <textarea id="tmQuickAddRemark" class="tm-prompt-input tm-quick-add-remark-input" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("kernel.note")}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("kernel.note")}" enterkeyhint="enter" rows="1"></textarea>
                    <div id="tmQuickAddImages" class="tm-quick-add-images" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.taskimage")}" hidden></div>
                    <div id="tmQuickAddBatchHint" class="tm-quick-add-batch-hint" aria-live="polite" hidden></div>
                </div>
                <div class="tm-quick-add-toolbar">
                    ${appendSubtasks ? '<span class="tm-task-template-count" aria-live="polite"></span>' : ''}
                    <div class="tm-quick-add-tools" inert aria-busy="true">
                        <button type="button" id="tmQuickAddPinBtn" class="tm-btn tm-btn-secondary tm-quick-add-tool tm-quick-add-pin" onclick="tmQuickAddTogglePinned()" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("kernel.pin")}" title="${globalThis.__taskHorizonHostBridge.i18n.html(qa.pinned ? "ai.unpin" : "kernel.pin")}" aria-pressed="${qa.pinned ? 'true' : 'false'}">
                            ${__tmRenderLucideIcon('pin')}
                        </button>${relation ? '' : `<div class="tm-quick-add-doc-field">
                            <button type="button" class="tm-btn tm-btn-secondary tm-quick-add-tool tm-quick-add-doc" onclick="tmQuickAddOpenDocPicker()" aria-haspopup="dialog" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.selectDocument")}">
                                <span id="tmQuickAddDocIcon" class="tm-doc-icon" aria-hidden="true">${__tmRenderLucideIcon('file-text')}</span><span id="tmQuickAddDocName">${__tmT("kernel.documents")}</span>
                            </button>
                            <button type="button" class="tm-btn tm-btn-secondary tm-quick-add-tool tm-quick-add-heading" id="tmQuickAddHeadingBtn" onclick="tmQuickAddOpenHeadingPicker(this)" aria-haspopup="dialog" aria-expanded="false" hidden>
                                <span class="bc-select-trigger__chevron" aria-hidden="true">${__tmLucideIconSvg('caret-down', { size: 14, className: 'tm-inline-icon__svg' })}</span>
                            </button>
                        </div>`}
                        <div class="tm-quick-add-date-wrap">
                            <button type="button" class="tm-btn tm-btn-secondary tm-quick-add-tool tm-quick-add-date" onclick="tmQuickAddOpenDatePicker()" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.setDate2")}" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.datesRepeatsAndReminders")}">
                                ${__tmRenderLucideIcon('calendar-check')}<span id="tmQuickAddDateLabel">${__tmT("calendar.date")}</span>
                            </button>
                            <input type="date" id="tmQuickAddDateInput" class="tm-quick-add-native-date" tabindex="-1" aria-hidden="true" oninput="tmQuickAddDateChanged(this.value)" onchange="tmQuickAddDateChanged(this.value)">
                        </div>
                        <button type="button" id="tmQuickAddPriorityBtn" class="tm-btn tm-btn-secondary tm-quick-add-tool" onclick="tmQuickAddOpenPriorityPicker(event)" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.settingsimportance")}" aria-haspopup="listbox">
                            ${__tmRenderPriorityJira('none', false)}
                        </button>
                        <button type="button" id="tmQuickAddStatusBtn" class="tm-btn tm-btn-secondary tm-quick-add-tool" onclick="tmQuickAddOpenStatusPicker()" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.settingsstatus")}" aria-haspopup="listbox">${__tmT("kernel.status")}</button>
                        <div id="tmQuickAddCustomFields" class="tm-quick-add-custom-fields"></div>
                    </div>
                    <button type="button" class="tm-btn tm-btn-secondary tm-quick-add-tool tm-quick-add-more" id="tmQuickAddMoreBtn" onclick="tmQuickAddOpenMoreMenu(event)" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.more")}" aria-haspopup="menu" aria-expanded="false" aria-controls="tmQuickAddMoreMenu" disabled>${__tmRenderLucideIcon('dots-three')}</button>
                    <button type="button" class="tm-btn tm-btn-primary tm-quick-add-submit" id="tmQuickAddSubmitBtn" onclick="tmQuickAddSubmit()" disabled>${__tmT("settings.add")}</button>
                </div>
                <div class="tm-quick-add-keyboard-hint">${appendSubtasks ? '' : __tmT("task.oneTaskPerLine")}<span>${__tmT("task.ctrlEnterToAdd")}</span></div>
                </div>
                <section id="tmQuickAddFieldSettings" class="tm-quick-add-field-settings" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.fieldSettings")}" hidden></section>
                <input type="file" id="tmQuickAddImageInput" accept="image/*" multiple hidden>
            </div>
        `;
        document.body.appendChild(modal);
        state.quickAddModal = modal;
        // 选择元数据后焦点可能停在按钮上；提交快捷键属于整个弹窗。
        modal.addEventListener('keydown', (e) => {
            if (!modal.querySelector('#tmQuickAddFieldSettings').hidden) return;
            if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
            if (!e.ctrlKey && !e.metaKey) return;
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) modal.querySelector('#tmQuickAddSubmitBtn')?.click();
        }, true);
        __tmBindQuickAddPickerInputFocus(modal.querySelector('.tm-quick-add-toolbar'));
        if (!appendSubtasks) __tmBindQuickAddImages(modal, qa);
        __tmBindQuickAddViewport(modal);
        __tmApplyPopupOpenAnimation(modal, modal.querySelector('.tm-prompt-box'), {
            mode: window.matchMedia?.('(max-width: 640px)')?.matches ? 'sheet' : 'center'
        });

        // 在首次异步等待前挂载并聚焦真实输入框，保留移动端点击唤起输入法的时机。
        const input = document.getElementById('tmQuickAddInput');
        const remarkInput = document.getElementById('tmQuickAddRemark');
        if (input) {
            remarkInput.value = qa.remark;
            const persistedDraft = typeof __tmGetQuickAddDraft === 'function' ? __tmGetQuickAddDraft(qa.draftScope) : null;
            if (persistedDraft) {
                input.value = String(persistedDraft.value || '');
                remarkInput.value = String(persistedDraft.remark || '');
                state.quickAdd.remark = remarkInput.value;
                if (persistedDraft.template) {
                    const templateScope = typeof __tmTemplateDraftScope === 'function'
                        ? __tmTemplateDraftScope(qa, persistedDraft.template.templateId) : '';
                    if (templateScope && !__tmGetQuickAddDraft(templateScope)) {
                        __tmSaveQuickAddDraft('', { scope: templateScope, template: persistedDraft.template });
                    }
                    __tmSaveQuickAddDraft(input.value, { scope: qa.draftScope, remark: remarkInput.value,
                        selectionStart: persistedDraft.selectionStart, selectionEnd: persistedDraft.selectionEnd });
                }
            }
            input.enterKeyHint = 'enter';
            input.setAttribute('enterkeyhint', 'enter');
            input.addEventListener('input', () => {
                try {
                    __tmSaveQuickAddDraft(input.value, {
                        scope: qa.draftScope,
                        remark: remarkInput.value,
                        selectionStart: Number(input.selectionStart || 0),
                        selectionEnd: Number(input.selectionEnd || input.selectionStart || 0),
                    });
                } catch (e) {}
                __tmRefreshQuickAddInputLayout(modal);
                const lines = __tmSplitTaskInputLines(input.value || '');
                if (lines.length > 1 && state.quickAdd?.reminderDraft) {
                    state.quickAdd.reminderDraft = null;
                    hint(__tmT("task.multipleTasksWillNotKeepThePreSetReminder"), 'warning');
                    window.tmQuickAddRenderMeta?.();
                }
            });
            remarkInput.addEventListener('input', () => {
                if (state.quickAdd) state.quickAdd.remark = remarkInput.value;
                __tmSaveQuickAddDraft(input.value, { scope: qa.draftScope, remark: remarkInput.value, template: qa.templateInstance || null,
                    selectionStart: input.selectionStart, selectionEnd: input.selectionEnd });
                __tmRefreshQuickAddInputLayout(modal);
            });
            __tmRefreshQuickAddInputLayout(modal);
        }

        state.__quickAddUnstack = __tmModalStackBind(() => window.tmQuickAddClose?.());

        let backdropPointerStart = null;
        let dismissFromBackdrop = false;
        modal.addEventListener('pointerdown', (e) => {
            dismissFromBackdrop = false;
            backdropPointerStart = e.target === modal && e.button === 0 && e.isPrimary !== false
                ? { id: e.pointerId, x: e.clientX, y: e.clientY }
                : null;
        });
        modal.addEventListener('pointerup', (e) => {
            dismissFromBackdrop = !!backdropPointerStart
                && e.target === modal && e.pointerId === backdropPointerStart.id
                && Math.hypot(e.clientX - backdropPointerStart.x, e.clientY - backdropPointerStart.y) <= 6;
            backdropPointerStart = null;
        });
        modal.addEventListener('pointercancel', () => {
            backdropPointerStart = null;
            dismissFromBackdrop = false;
        });
        modal.onclick = (e) => {
            if (e.target === modal && dismissFromBackdrop) window.tmQuickAddClose?.();
            dismissFromBackdrop = false;
        };

        if (appendSubtasks) {
            __tmRenderQuickAddTemplate();
            modal.querySelector('#tmQuickAddCloseBtn').focus({ preventScroll: true });
        } else input?.focus({ preventScroll: true });

        try {
            await __tmEnsureSettingsLoaded();
            if (state.quickAdd !== qa || !modal.isConnected) return;
            qa.pinned = !!SettingsStore.data.pinNewTasksByDefault;
            const pinButton = modal.querySelector('#tmQuickAddPinBtn');
            pinButton.setAttribute('aria-pressed', String(qa.pinned));
            pinButton.title = __tmT(qa.pinned ? 'ai.unpin' : 'kernel.pin');
            const templateContext = qa.templateInstance?.execution?.payload;
            const initialLocation = templateContext ? { mode: templateContext.docMode, docId: templateContext.docId } : relation || String(options.docId || '').trim()
                ? { mode: 'doc', docId: options.docId }
                : await __tmResolveQuickAddInitialLocation();
            if (state.quickAdd !== qa || !modal.isConnected) return;
            const docId = String(initialLocation?.docId || '').trim();
            if (!docId && initialLocation?.mode !== 'dailyNote') {
                window.tmQuickAddClose?.();
                hint(__tmT("task.selectADocumentInTheSettingsFirst"), 'warning');
                showSettings();
                return;
            }
            await __tmRefreshQuickAddCustomFieldScope(docId);
            if (state.quickAdd !== qa || !modal.isConnected) return;
            qa.docId = docId;
            qa.docMode = initialLocation?.mode === 'dailyNote' ? 'dailyNote' : 'doc';
            qa.customStatus = inheritedPatch.customStatus || __tmGetDefaultUndoneStatusId(SettingsStore.data.customStatusOptions || []);
            qa.completionTime = inheritedPatch.completionTime || __tmResolveQuickAddDefaultCompletionTime();
            if (templateContext) __tmRestoreTemplateExecutionContext(qa);
            qa.initializing = false;
            const toolbar = modal.querySelector('.tm-quick-add-tools');
            toolbar.removeAttribute('inert');
            toolbar.removeAttribute('aria-busy');
            modal.querySelector('#tmQuickAddMoreBtn').disabled = false;
            try { __tmApplyAppearanceThemeVars(); } catch (e) {}
            window.tmQuickAddRenderMeta?.();
            if (qa.templateInstance) __tmRenderQuickAddTemplate();
            __tmRefreshQuickAddInputLayout(modal);
            return qa;
        } catch (e) {
            if (state.quickAdd !== qa || !modal.isConnected) return;
            window.tmQuickAddClose?.();
            hint(__tmT("task.failedToLoadTheNewTaskViewYourDraft"), 'warning');
        }
    };

    window.tmQuickAddOpenForDoc = async function(docId, headingId = '') {
        const id = String(docId || '').trim();
        return await window.tmQuickAddOpen?.({ docId: id, headingId });
    };

    window.tmQuickAddOpenForPreset = async function(docId, statusId, completionTime) {
        const did = String(docId || '').trim();
        const sid = String(statusId || '').trim();
        const date = __tmNormalizeDateOnly(String(completionTime || '').trim());
        const qa = await window.tmQuickAddOpen?.();
        if (!qa || state.quickAdd !== qa) return;
        if (did) {
            qa.docMode = 'doc';
            qa.docId = did;
        }
        if (sid) {
            const statusOptions = __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []);
            if (__tmFindStatusOptionById(sid, statusOptions)) {
                qa.customStatus = sid;
            }
        }
        if (date) {
            qa.completionTime = date;
        }
        if (did) await __tmRefreshQuickAddCustomFieldScope(did);
        if (state.quickAdd !== qa) return;
        try { window.tmQuickAddRenderMeta?.(); } catch (e) {}
    };

    // 绑定全局点击事件，用于处理日期选择和关闭按钮（防止事件未被正确绑定）
    if (!window.tmQuickAddEventsBound) {
        window.tmQuickAddEventsBound = true;
        __tmQuickAddGlobalClickHandler = (e) => {
            const target = e.target;
            // 检查是否点击了文档选择器的关闭按钮（只关闭选择器，不关闭整个弹窗）
            if (target.id === 'tmQuickAddDocPickerCloseBtn') {
                if (state.quickAddDocPicker) {
                    tmQuickAddCloseDocPicker();
                }
                e.stopPropagation();
                return;
            }
            // 检查是否点击了主弹窗的关闭按钮（关闭整个弹窗）
            if (target.id === 'tmQuickAddCloseBtn') {
                if (state.quickAddModal) {
                    tmQuickAddClose();
                }
            }
        };
        globalThis.__tmRuntimeEvents?.on?.(document, 'click', __tmQuickAddGlobalClickHandler);
    }

    window.tmQuickAddRenderMeta = function() {
        try {
            const qa = state.quickAdd || {};

            // 更新文档按钮的图标和名称
            const isDailyNote = qa.docMode === 'dailyNote';
            const docName = isDailyNote
                ? __tmT("settings.todaySDailyNote")
                : __tmResolveQuickAddDocName(qa.docId);
            const docBtn = document.getElementById('tmQuickAddDocName');
            const docIcon = document.getElementById('tmQuickAddDocIcon');
            if (docIcon) {
                docIcon.innerHTML = isDailyNote
                    ? __tmRenderLucideIcon('calendar-days')
                    : __tmRenderDocIcon(qa.docId, { size: 14, fallbackHtml: __tmRenderLucideIcon('file-text') });
            }
            if (docBtn) {
                docBtn.textContent = docName;
                const locationButton = docBtn.closest('button');
                locationButton.title = __tmT('task.addTo', { docName });
                locationButton.setAttribute('aria-label', locationButton.title);
                const headingButton = document.getElementById('tmQuickAddHeadingBtn');
                const headingName = __tmGetQuickAddHeadingLabel(qa);
                const headingAction = __tmT('task.selectTaskHeading');
                headingButton.hidden = isDailyNote || !qa.docId;
                headingButton.classList.toggle('has-heading', !!headingName);
                headingButton.title = headingName ? `${headingAction} · ${headingName}` : headingAction;
                headingButton.setAttribute('aria-label', headingButton.title);
            }

            // 更新优先级按钮样式（Jira 风格）
            const prBtn = document.getElementById('tmQuickAddPriorityBtn');
            if (prBtn) {
                const pr = qa.priority || 'none';
                prBtn.innerHTML = __tmRenderPriorityJira(pr, false);
                prBtn.style.color = '';
                prBtn.style.borderColor = '';
                prBtn.style.background = '';
                const label = { high: __tmT("common.high"), medium: __tmT("common.medium"), low: __tmT("common.low"), none: __tmT("common.none") }[pr] || __tmT("common.none");
                prBtn.title = __tmT("task.priority", { label: label });
                prBtn.setAttribute('aria-label', prBtn.title);
            }

            window.tmQuickAddRefreshStatusSelect?.();
            const stBtn = document.getElementById('tmQuickAddStatusBtn');
            if (stBtn) {
                const options = SettingsStore.data.customStatusOptions || [];
                const id = __tmResolveUndoneStatusValue(qa.customStatus, options);
                const opt = options.find(o => o && o.id === id) || { id, name: id || __tmT("homepage.toDo"), color: '#757575' };
                const chipStyle = __tmBuildStatusChipStyle(opt.color);
                const name = globalThis.__taskHorizonHostBridge.i18n.builtinName('status', opt) || __tmT("homepage.toDo");
                stBtn.innerHTML = `<span class="tm-status-tag" style="${chipStyle};cursor:default;">${esc(name)}</span>`;
                stBtn.title = __tmT("task.status", { name: name });
                stBtn.setAttribute('aria-label', stBtn.title);
            }

            // 更新日期显示
            const dateLabel = document.getElementById('tmQuickAddDateLabel');
            const dateInput = document.getElementById('tmQuickAddDateInput');
            if (dateLabel && dateInput) {
                const sd = String(qa.startDate || '').trim();
                const ctValue = String(qa.completionTime || '').trim();
                const ct = ctValue
                    ? (sd && sd !== ctValue ? `${__tmFormatTaskTimeCompact(sd)}-${__tmFormatTaskTimeCompact(ctValue)}` : __tmFormatTaskTime(ctValue))
                    : (sd ? __tmT("task.start", { value1: __tmFormatTaskTimeCompact(sd) }) : (qa.dateMode === 'rollup' ? __tmT("task.subtaskRollUp") : __tmT("calendar.date")));
                const meta = [ct];
                try {
                    const rule = __tmGetTaskRepeatRule({ repeatRule: qa.repeatRule, repeatState: qa.repeatState, startDate: sd, completionTime: ctValue });
                    if (rule?.enabled && rule.type !== 'none') meta.push(__tmT("task.repeat", { value1: __tmGetTaskRepeatSummary(rule, { startDate: sd, completionTime: ctValue }) || __tmT("task.set") }));
                } catch (e) {}
                if (qa.reminderDraft) meta.push(__tmT("task.reminderSet"));
                dateLabel.textContent = ct;
                dateLabel.hidden = !sd && !ctValue && qa.dateMode !== 'rollup' && __tmGetQuickAddDisplayPlatform() === 'mobile';
                dateInput.value = qa.completionTime ? __tmNormalizeDateOnly(qa.completionTime) : '';

                const btn = document.getElementById('tmQuickAddDateLabel')?.parentElement;
                if (btn) {
                    btn.title = meta.join(' · ');
                    btn.setAttribute('aria-label', __tmT("task.date2", { title: btn.title }));
                    btn.classList.toggle('has-extra', meta.length > 1);
                    if (qa.startDate || qa.completionTime || qa.reminderDraft || qa.repeatRule?.enabled) {
                        btn.style.color = 'var(--tm-primary-color)';
                        btn.style.borderColor = 'var(--tm-primary-color)';
                    } else {
                        btn.style.color = '';
                        btn.style.borderColor = '';
                    }
                }
            }

            __tmRenderQuickAddCustomFields();
            __tmApplyQuickAddFieldVisibility();
        } catch (e) {}
    };

    window.tmQuickAddStatusChanged = function(value) {
        const qa = state.quickAdd;
        if (!qa) return;
        qa.customStatus = String(value || '').trim();
        window.tmQuickAddRenderMeta?.();
    };

    window.tmQuickAddOpenStatusPicker = function(anchorEl) {
        const qa = state.quickAdd;
        const btn = anchorEl instanceof HTMLElement ? anchorEl : document.getElementById('tmQuickAddStatusBtn');
        if (!qa || !btn) return;
        const options = SettingsStore.data.customStatusOptions || [];
        if (!Array.isArray(options) || options.length === 0) return;
        __tmOpenInlineEditor(btn, ({ editor, close, onCleanup }) => {
            editor.classList.add('tm-quick-add-status-picker');
            const maxLen = options.reduce((m, o) => Math.max(m, globalThis.__taskHorizonHostBridge.i18n.builtinName('status', o).length), 0);
            const w = Math.min(220, Math.max(98, maxLen * 12 + 24));
            // 快速添加弹窗 z-index 为 100010，内联编辑器需要更高层级避免被遮挡
            editor.style.zIndex = '100020';
            editor.style.minWidth = '0';
            editor.style.width = `${w}px`;
            editor.style.padding = '8px';
            const wrap = document.createElement('div');
            wrap.style.display = 'flex';
            wrap.style.flexDirection = 'column';
            wrap.style.gap = '4px';
            options.forEach((opt) => {
                const id = String(opt?.id || '').trim();
                if (!id) return;
                const b = document.createElement('button');
                b.className = 'tm-status-option-btn';
                b.style.fontSize = '12px';
                b.style.textAlign = 'left';
                const chip = document.createElement('span');
                chip.className = 'tm-status-tag';
                chip.style.cssText = __tmBuildStatusChipStyle(opt?.color);
                chip.textContent = globalThis.__taskHorizonHostBridge.i18n.builtinName('status', opt);
                b.appendChild(chip);
                b.onclick = () => {
                    window.tmQuickAddStatusChanged(id);
                    close();
                };
                wrap.appendChild(b);
            });
            editor.appendChild(wrap);
            onCleanup(__tmBindCustomFieldPickerViewport(editor, btn));
        });
    };

    window.tmQuickAddRefreshStatusSelect = function() {
        const options = SettingsStore.data.customStatusOptions || [];
        if (!Array.isArray(options) || options.length === 0) {
            return;
        }
        const qa = state.quickAdd;
        let current = String(qa?.customStatus || '').trim();
        if (!options.some(o => String(o?.id || '').trim() === current)) {
            current = __tmGetDefaultUndoneStatusId(options);
            if (qa) qa.customStatus = current;
        }
    };

    window.tmQuickAddDateChanged = function(val) {
        const qa = state.quickAdd;
        if (!qa) return;
        const normalized = String(val || '').trim();
        qa.completionTime = normalized ? __tmNormalizeDateOnly(normalized) : '';
        qa.inheritedDateFields = (qa.inheritedDateFields || []).filter(field => field !== 'completionTime');
        window.tmQuickAddRenderMeta?.();
    };
    // 确保该函数在全局可见
    window.tmQuickAddDateChanged = window.tmQuickAddDateChanged;

    window.tmQuickAddOpenDatePicker = async function(anchorEl) {
        const qa = state.quickAdd;
        if (!qa) return;
        const btn = anchorEl instanceof HTMLElement ? anchorEl : document.getElementById('tmQuickAddDateLabel')?.parentElement;
        if (btn instanceof HTMLElement && typeof window.tmOpenTaskTimeHub === 'function') {
            await window.tmOpenTaskTimeHub('__tm_quick_add_draft__', btn, {
                draft: true,
                allowDateMode: true,
                activeField: 'completionTime',
                hideSchedule: true,
                task: {
                    id: '__tm_quick_add_draft__',
                    content: __tmSplitTaskInputLines(document.getElementById('tmQuickAddInput')?.value || '')[0] || __tmT("common.newTask"),
                    startDate: String(qa.startDate || '').trim(),
                    start_date: String(qa.startDate || '').trim(),
                    completionTime: String(qa.completionTime || '').trim(),
                    completion_time: String(qa.completionTime || '').trim(),
                    dateMode: qa.dateMode === 'rollup' ? 'rollup' : 'manual',
                    repeatRule: qa.repeatRule,
                    repeatState: qa.repeatState,
                },
                onChange: async (payload = {}) => {
                    const patch = (payload?.patch && typeof payload.patch === 'object') ? payload.patch : {};
                    if (Object.prototype.hasOwnProperty.call(patch, 'dateMode')) {
                        qa.dateMode = patch.dateMode === 'rollup' ? 'rollup' : 'manual';
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'startDate')) {
                        qa.startDate = String(patch.startDate || '').trim();
                        qa.inheritedDateFields = (qa.inheritedDateFields || []).filter(field => field !== 'startDate');
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'completionTime')) {
                        qa.completionTime = String(patch.completionTime || '').trim();
                        qa.inheritedDateFields = (qa.inheritedDateFields || []).filter(field => field !== 'completionTime');
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'repeatRule')) {
                        qa.repeatRule = __tmNormalizeTaskRepeatRule(patch.repeatRule, {
                            startDate: qa.startDate,
                            completionTime: qa.completionTime,
                        });
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'repeatState')) {
                        qa.repeatState = __tmNormalizeTaskRepeatState(patch.repeatState);
                    }
                    window.tmQuickAddRenderMeta?.();
                },
                getReminderDraft: () => !!qa.reminderDraft,
                reminderDraftLabel: __tmT("task.set"),
                isReminderDisabled: () => !SettingsStore.data.enableTomatoIntegration
                    || !!qa.templateInstance
                    || __tmSplitTaskInputLines(document.getElementById('tmQuickAddInput')?.value || '').length > 1
                    || globalThis.__tomatoReminder?.capabilities?.draftDialog !== true
                    || globalThis.__tomatoReminder?.capabilities?.upsertDraft !== true
                    || typeof globalThis.__tomatoReminder?.showDialog !== 'function'
                    || typeof globalThis.__tomatoReminder?.upsertDraft !== 'function',
                getReminderDisabledReason: () => !SettingsStore.data.enableTomatoIntegration
                    ? __tmT("task.pomodoroIntegrationIsNotEnabled")
                    : qa.templateInstance ? __tmT("taskTemplate.reminderAfterCreation")
                    : (__tmSplitTaskInputLines(document.getElementById('tmQuickAddInput')?.value || '').length > 1
                        ? __tmT("task.forMultipleTasksSetRemindersAfterCreation")
                        : __tmT("task.reminderBridgeIsNotReadyTryAgainLater")),
                onReminderDraftToggle: async ({ enabled } = {}) => {
                    if (!SettingsStore.data.enableTomatoIntegration) {
                        hint(__tmT("task.pomodoroIntegrationIsTurnedOff"), 'warning');
                        return;
                    }
                    const bridge = globalThis.__tomatoReminder;
                    if (bridge?.capabilities?.draftDialog !== true
                        || bridge?.capabilities?.upsertDraft !== true
                        || typeof bridge?.showDialog !== 'function'
                        || typeof bridge?.upsertDraft !== 'function') {
                        hint(__tmT("task.pomodoroReminderBridgeIsNotReady"), 'warning');
                        return;
                    }
                    const lines = __tmSplitTaskInputLines(document.getElementById('tmQuickAddInput')?.value || '');
                    if (lines.length > 1) {
                        hint(__tmT("task.forMultipleTasksSetRemindersAfterCreation2"), 'warning');
                        return;
                    }
                    if (qa.reminderDraftOpening) return;
                    qa.reminderDraftOpening = true;
                    window.tmQuickAddRenderMeta?.();
                    try {
                        const result = await bridge.showDialog('', lines[0] || __tmT("common.newTask"), {
                            draft: true,
                            draftReminder: qa.reminderDraft,
                            taskOwned: true,
                            defaultSyncTaskDone: true,
                            taskContext: {
                                taskStartDate: String(qa.startDate || '').trim(),
                                taskCompletionTime: String(qa.completionTime || '').trim(),
                                taskRepeatRule: qa.repeatRule,
                                taskRepeatState: qa.repeatState,
                            },
                        });
                        if (result?.action === 'save' && result.draft && typeof result.draft === 'object') {
                            qa.reminderDraft = { ...result.draft };
                        } else if (result?.action === 'clear') {
                            qa.reminderDraft = null;
                        }
                    } catch (e) {
                        hint(__tmT("task.reminderSettingsWereNotSaved", { value1: e?.message || e || __tmT("plugin.unknownError") }), 'warning');
                    } finally {
                        qa.reminderDraftOpening = false;
                        window.tmQuickAddRenderMeta?.();
                    }
                },
            });
            return;
        }
        const input = document.getElementById('tmQuickAddDateInput');
        if (!(input instanceof HTMLInputElement)) return;
        try {
            if (typeof input.showPicker === 'function') input.showPicker();
            else input.click();
        } catch (e) {
            try { input.click(); } catch (e2) {}
        }
    };

    window.tmQuickAddOpenPriorityPicker = function(ev) {
        const qa = state.quickAdd;
        const btn = ev?.currentTarget instanceof HTMLElement
            ? ev.currentTarget
            : document.getElementById('tmQuickAddPriorityBtn');
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}
        if (!qa || !(btn instanceof HTMLElement)) return;
        __tmOpenPriorityInlinePicker(btn, {
            currentValue: qa.priority,
            zIndex: 100020,
            editorClassName: 'tm-quick-add-priority-picker',
            onPick: async (value) => {
                qa.priority = value || 'none';
                window.tmQuickAddRenderMeta?.();
            },
        });
    };

    window.tmQuickAddPickCompletion = async function() {
        const qa = state.quickAdd;
        if (!qa) return;
        const v = await showPrompt(__tmT("kernel.dueDate"), __tmT("task.enterADateEGLeaveEmptyToClear"), String(qa.completionTime || ''));
        if (v === null) return;
        qa.completionTime = String(v || '').trim();
        qa.inheritedDateFields = (qa.inheritedDateFields || []).filter(field => field !== 'completionTime');
        window.tmQuickAddRenderMeta?.();
    };

    window.tmQuickAddOpenHeadingPicker = function(anchor) {
        const qa = state.quickAdd;
        if (!qa?.docId || qa.docMode !== 'doc' || qa.relation || state.quickAddSubmitting || !anchor) return;
        if (anchor.getAttribute('aria-expanded') === 'true') {
            __tmCloseInlineEditor('toggle');
            return;
        }

        const docId = qa.docId;
        const level = __tmGetTaskHeadingLevelLabel(SettingsStore.data.taskHeadingLevel);
        const focusOptions = document.activeElement === anchor;
        const popup = __tmOpenInlineEditor(anchor, ({ editor, close, onCleanup }) => {
            editor.classList.add('tm-quick-add-heading-picker');
            editor.setAttribute('role', 'dialog');
            editor.setAttribute('aria-label', __tmT('task.quickAddDocumentHeadings', { level }));
            anchor.setAttribute('aria-expanded', 'true');
            onCleanup(() => {
                anchor.setAttribute('aria-expanded', 'false');
                if (anchor.isConnected && editor.contains(document.activeElement)) anchor.focus({ preventScroll: true });
            });

            const list = editor.appendChild(document.createElement('div'));
            list.className = 'tm-quick-add-heading-options';
            const showStatus = message => {
                list.innerHTML = `<div class="tm-quick-add-picker__status" role="status">${esc(message)}</div>`;
            };
            showStatus(__tmT('task.loading'));
            editor.addEventListener('click', event => {
                const button = event.target.closest('button[data-heading-id]');
                if (!button || state.quickAdd !== qa || qa.docId !== docId) return;
                qa.headingId = button.dataset.headingId;
                close();
                window.tmQuickAddRenderMeta();
            });

            __tmWarmKanbanDocHeadings([docId], { force: true }).then(() => {
                if (!editor.isConnected || state.quickAdd !== qa || qa.docId !== docId) return;
                const headings = state.kanbanDocHeadingsByDocId?.[docId] || [];
                const currentId = qa.headingId || __tmGetDocDefaultTaskHeadingConfig(docId)?.headingId || '';
                const renderOption = (id, name, selected) => `
                    <button type="button" class="tm-quick-add-menu-row${selected ? ' is-selected' : ''}" data-heading-id="${esc(id)}"${selected ? ' aria-current="true"' : ''}>
                        <span>${esc(name)}</span>
                        ${selected ? '<span class="tm-selection-check" aria-hidden="true"></span>' : ''}
                    </button>`;
                if (headings.length || qa.headingId) {
                    list.innerHTML = renderOption('', __tmT('task.useDefaultTaskLocation'), !currentId)
                        + headings.map(item => renderOption(item.id, item.content || __tmT('task.untitledHeading'), item.id === currentId)).join('');
                } else {
                    showStatus(__tmT('task.noSelectable', { value1: level }));
                }
                popup.reposition();
                if (focusOptions && document.activeElement === anchor) editor.querySelector('button')?.focus({ preventScroll: true });
            }).catch(() => {
                if (!editor.isConnected) return;
                showStatus(__tmT('task.couldNotLocateTheTargetHeadingTryAgain'));
                popup.reposition();
            });
        }, { fitAnchorSpace: true });
    };

    window.tmQuickAddOpenDocPicker = function() {
        const qa = state.quickAdd;
        if (!qa) return;
        void window.__tmOpenTaskDocumentPicker({ location: qa }).then((location) => {
            if (!location || state.quickAdd !== qa) return;
            if (location.mode === 'dailyNote') window.tmQuickAddUseTodayDiary();
            else void window.tmQuickAddSelectDoc(location.docId);
        });
    };

    window.__tmOpenTaskDocumentPicker = function(options = {}) {
        const qa = options.location || {};
        const excluded = new Set(options.excludeDocIds || []);
        const canSelect = (id) => !!id && !excluded.has(id);
        const allowDailyNote = options.allowDailyNote !== false;
        window.tmQuickAddCloseDocPicker();

        const opener = document.activeElement;
        const groups = SettingsStore.data.docGroups || [];
        const resolveDocName = __tmResolveQuickAddDocName;
        const isDailyNote = qa.docMode === 'dailyNote';
        const todayName = __tmT("settings.todaySDailyNote");
        const previousLocation = __tmGetQuickAddLastLocation();
        const lastLocation = previousLocation?.mode === 'dailyNote'
            ? (allowDailyNote ? previousLocation : null)
            : (canSelect(previousLocation?.docId) ? previousLocation : null);
        const lastName = lastLocation?.mode === 'dailyNote'
            ? todayName
            : (lastLocation ? resolveDocName(lastLocation.docId) : __tmT("task.noLastChoice"));
        const lastLabel = esc(__tmT("task.lastChoice", { defaultDocName: lastName }));
        const currentName = esc(isDailyNote ? todayName : resolveDocName(qa.docId));
        const closeLabel = esc(__tmT("common.close"));
        const recentDocs = __tmGetQuickAddRecentDocs().filter((doc) => canSelect(doc.id));
        const fallbackDocIcon = __tmRenderLucideIcon('file-text');
        const renderDocRow = (id, name, docPath = '') => {
            const selected = !isDailyNote && qa.docId === id;
            return `<button type="button" class="tm-quick-add-picker__row${selected ? ' is-selected' : ''}" data-doc-id="${esc(id)}" title="${esc(docPath ? `${name}\n${docPath}` : name)}">
                ${__tmRenderDocIcon(id, { size: 14, fallbackHtml: fallbackDocIcon })}
                <span class="tm-quick-add-picker__text">${esc(name)}</span>
                ${selected ? '<span class="tm-selection-check" aria-hidden="true"></span>' : ''}
            </button>`;
        };

        const picker = document.createElement('div');
        picker.className = 'tm-quick-add-modal tm-quick-add-modal--doc-picker';
        const owner = opener?.closest?.('.tm-prompt-modal');
        if (owner) picker.style.zIndex = String((Number(getComputedStyle(owner).zIndex) || 200060) + 1);
        picker.innerHTML = `
            <section class="tm-quick-add-picker" role="dialog" aria-modal="true" aria-labelledby="tmQuickAddDocPickerTitle">
                <header class="tm-quick-add-picker__header">
                    <h2 id="tmQuickAddDocPickerTitle">${__tmT("task.selectDocument")}</h2>
                    <button type="button" class="tm-quick-add-picker__close" id="tmQuickAddDocPickerCloseBtn" aria-label="${closeLabel}" title="${closeLabel}">${__tmRenderLucideIcon('x')}</button>
                </header>
                <div class="tm-quick-add-picker__body">
                    <div class="tm-quick-add-picker__shortcuts">
                        ${allowDailyNote ? `<button type="button" data-location="today" class="tm-quick-add-picker__shortcut" title="${esc(todayName)}">
                            ${__tmRenderLucideIcon('calendar-days')}<span class="tm-quick-add-picker__text">${esc(todayName)}</span>
                        </button>` : ''}
                        <button type="button" data-location="last" class="tm-quick-add-picker__shortcut" title="${lastLabel}" ${lastLocation ? '' : 'disabled'}>
                            ${__tmRenderLucideIcon('clock-counter-clockwise')}<span class="tm-quick-add-picker__text">${lastLabel}</span>
                        </button>
                    </div>
                    ${recentDocs.length ? `
                        <h3 class="tm-quick-add-picker__label">${__tmT("task.recent")}</h3>
                        <div class="tm-quick-add-picker__recent">
                            ${recentDocs.map((doc) => renderDocRow(doc.id, doc.name, doc.path)).join('')}
                        </div>
                    ` : ''}
                    <div id="tmQuickAddDocList"></div>
                </div>
                <footer class="tm-quick-add-picker__footer">
                    <span>${__tmT("task.saveTo")}</span><strong class="tm-quick-add-picker__text" title="${currentName}">${currentName}</strong>
                </footer>
            </section>`;
        document.body.appendChild(picker);
        state.quickAddDocPicker = picker;
        const selection = new Promise((resolve) => { picker.__tmResolveSelection = resolve; });
        const surface = picker.firstElementChild;
        const close = picker.querySelector('#tmQuickAddDocPickerCloseBtn');
        __tmApplyPopupOpenAnimation(picker, surface, {
            mode: window.matchMedia?.('(max-width: 520px), (max-width: 950px) and (max-height: 500px) and (pointer: coarse)')?.matches ? 'sheet' : 'center'
        });

        const unstack = __tmModalStackBind(() => window.tmQuickAddCloseDocPicker());
        state.__quickAddDocPickerUnstack = () => {
            unstack();
            if (picker.contains(document.activeElement) && opener?.isConnected) opener.focus({ preventScroll: true });
        };
        close.focus({ preventScroll: true });
        picker.addEventListener('keydown', (e) => {
            if (e.key !== 'Tab') return;
            const buttons = [...surface.querySelectorAll('button:enabled')].filter((button) => !button.closest('[hidden]'));
            const last = buttons[buttons.length - 1];
            if (e.shiftKey ? document.activeElement === close : document.activeElement === last) {
                e.preventDefault();
                (e.shiftKey ? last : close).focus();
            }
        });

        picker.onclick = (e) => {
            if (e.target === picker || close.contains(e.target)) {
                window.tmQuickAddCloseDocPicker();
                return;
            }
            const button = e.target.closest('button[data-doc-id], button[data-location]');
            if (!button || button.disabled) return;
            const { docId, location } = button.dataset;
            if (docId) {
                if (!canSelect(docId)) return;
                picker.__tmSelection = { mode: 'doc', docId };
            } else if (location === 'today' || lastLocation?.mode === 'dailyNote') {
                if (!allowDailyNote) return;
                picker.__tmSelection = { mode: 'dailyNote' };
            } else if (lastLocation?.docId) {
                picker.__tmSelection = { mode: 'doc', docId: lastLocation.docId };
            }
            window.tmQuickAddCloseDocPicker();
        };

        const listEl = picker.querySelector('#tmQuickAddDocList');
        const renderGroup = (label, docs, groupKey) => {
            const wrap = document.createElement('div');
            wrap.className = 'tm-quick-add-picker__group';
            const head = document.createElement('button');
            head.type = 'button';
            head.className = 'tm-quick-add-picker__group-toggle';
            head.title = label;
            head.setAttribute('aria-expanded', 'false');
            head.innerHTML = `${__tmRenderLucideIcon('chevron-right')}<span class="tm-quick-add-picker__text">${esc(label)}</span>`;
            const body = document.createElement('div');
            body.className = 'tm-quick-add-picker__group-body';
            body.hidden = true;

            const renderStatus = (key) => `<div class="tm-quick-add-picker__status">${__tmT(key)}</div>`;
            head.onclick = async () => {
                body.hidden = !body.hidden;
                head.setAttribute('aria-expanded', String(!body.hidden));
                if (!body.hidden) {
                    const keep = __tmGetDocTabKeepIds(groupKey);
                    const visible = new Set(groupKey === 'all' ? docs : keep.direct);
                    body.innerHTML = renderStatus('task.loadingDocuments');
                    try {
                        // Reuse the tab scope, including persistent documents outside the daily-note window.
                        if (groupKey !== 'all' || keep.automatic.size) {
                            const ids = await resolveDocIdsFromGroups({ groupId: groupKey, includeQuickAddDoc: false });
                            const tasksMap = new Map();
                            for (const id of ids) if (keep.automatic.has(id)) visible.add(id);
                            if (groupKey !== 'all') {
                                for (const doc of state.taskTree || []) {
                                    if (doc.tasks?.length) tasksMap.set(doc.id, true);
                                }
                                await __tmFillDocHasTasksMap(ids.filter(id => !visible.has(id)), tasksMap);
                                for (const id of ids) if (tasksMap.has(id)) visible.add(id);
                            }
                        }
                        await __tmEnsureDocTabMetadata(visible);
                    } catch (e) {
                        console.error('[QuickAdd] 加载分组文档失败', e);
                    }
                    if (!picker.isConnected) return;
                    body.innerHTML = [...visible].filter(canSelect).map(id => ({
                        id, name: __tmFindKnownDocById(state.allDocuments, id)?.name || resolveDocName(id),
                    })).sort((a, b) => a.name.localeCompare(b.name))
                        .map(({ id, name }) => renderDocRow(id, name)).join('') || renderStatus('task.noDocuments');
                }
            };

            wrap.appendChild(head);
            wrap.appendChild(body);
            return wrap;
        };

        groups.forEach(g => {
            const docs = __tmGetGroupSourceEntries(g);
            if (docs.length === 0) return;
            // 传递 group.id 以便进行动态查询
            listEl.appendChild(renderGroup(__tmResolveDocGroupName(g), docs, String(g?.id || '')));
        });
        if (SettingsStore.data.selectedDocIds?.length || SettingsStore.data.docTabsAlwaysVisibleByGroup?.all?.length) {
            const allKeep = __tmGetDocTabKeepIds('all');
            const legacyDocs = (SettingsStore.data.selectedDocIds || []).filter(id => allKeep.direct.has(id));
            if (legacyDocs.length || allKeep.automatic.size) listEl.appendChild(renderGroup(__tmT('task.allDocuments'), legacyDocs, 'all'));
        }
        if (listEl.childElementCount) {
            const label = document.createElement('h3');
            label.className = 'tm-quick-add-picker__label';
            label.textContent = __tmT("task.documentGroups");
            listEl.prepend(label);
        }
        return selection;
    };

    window.tmQuickAddCloseDocPicker = function() {
        state.__quickAddDocPickerUnstack?.();
        state.__quickAddDocPickerUnstack = null;
        if (state.quickAddDocPicker) {
            const picker = state.quickAddDocPicker;
            try { picker.remove(); } catch (e) {}
            state.quickAddDocPicker = null;
            picker.__tmResolveSelection?.(picker.__tmSelection || null);
        }
    };

    window.tmQuickAddSelectDoc = async function(docId) {
        const qa = state.quickAdd;
        if (!qa) return;
        const id = String(docId || '').trim();
        if (!id) return;
        // 仅更新本地状态，不修改全局设置
        qa.docId = id;
        qa.docMode = 'doc';
        qa.headingId = '';
        __tmRememberQuickAddLocation('doc', id);
        // 仅记录最近选择，避免修改全局默认新建文档设置
        window.tmQuickAddCloseDocPicker?.();
        await __tmRefreshQuickAddCustomFieldScope(id);
        window.tmQuickAddRenderMeta?.();
    };

    window.tmQuickAddUseTodayDiary = function() {
        const qa = state.quickAdd;
        if (!qa) return;
        qa.docMode = 'dailyNote';
        qa.headingId = '';
        __tmRememberQuickAddLocation('dailyNote');
        try { window.tmQuickAddCloseDocPicker?.(); } catch (e) {}
        window.tmQuickAddRenderMeta?.();
    };

    window.tmQuickAddUseDefaultDoc = async function() {
        const qa = state.quickAdd;
        if (!qa) return;
        const location = await __tmResolveQuickAddInitialLocation();
        if (location?.mode === 'dailyNote') {
            qa.docMode = 'dailyNote';
            qa.headingId = '';
            __tmRememberQuickAddLocation('dailyNote');
            await __tmRefreshQuickAddCustomFieldScope(qa.docId);
            window.tmQuickAddRenderMeta?.();
            return;
        }
        const id = String(location?.docId || '').trim();
        if (!id) {
            hint(__tmT("task.noInboxDocumentSet"), 'warning');
            return;
        }
        qa.docId = id;
        qa.docMode = 'doc';
        qa.headingId = '';
        __tmRememberQuickAddLocation('doc', id);
        await __tmRefreshQuickAddCustomFieldScope(id);
        window.tmQuickAddRenderMeta?.();
    };

    function __tmGetDailyNoteTargetHeadingText() {
        return __tmNormalizeHeadingText(SettingsStore?.data?.newTaskDailyNoteTargetHeadingText || '');
    }

    function __tmNormalizeDailyNoteCreateHeadingLevel() {
        const level = String(SettingsStore?.data?.taskHeadingLevel || 'h2').trim().toLowerCase();
        return /^h[1-6]$/.test(level) ? level : 'h2';
    }

    function __tmNormalizeParsedHeadingLevelName(level) {
        const n = Number(level);
        return Number.isInteger(n) && n >= 1 && n <= 6 ? `h${n}` : __tmNormalizeDailyNoteCreateHeadingLevel();
    }

    async function __tmResolveDailyNoteTargetHeadingInsertOptions(docId) {
        const did = String(docId || '').trim();
        const targetText = __tmGetDailyNoteTargetHeadingText();
        if (!did || !targetText) return null;
        if (typeof __tmParseHeadingBlocksFromKramdown !== 'function') throw new Error(__tmT("task.headingResolverIsNotReady"));
        const km = await API.getBlockKramdown(did);
        const parsedHeadings = __tmParseHeadingBlocksFromKramdown(km);
        const headingList = Array.isArray(parsedHeadings) ? parsedHeadings : [];
        const matchedIndex = headingList.findIndex((heading) => {
            const hid = String(heading?.id || '').trim();
            if (!hid) return false;
            return __tmNormalizeHeadingText(heading?.content || '') === targetText;
        });
        const matched = matchedIndex >= 0 ? headingList[matchedIndex] : null;
        if (matched?.id) {
            const headingLevel = __tmNormalizeParsedHeadingLevelName(matched.level);
            try {
                const placement = await __tmResolveHeadingGroupInsertPlacement(did, String(matched.id || '').trim(), headingLevel);
                if (placement?.matched) {
                    const headingPatch = __tmBuildHeadingPatchFromPlacement(placement);
                    const insertBeforeId = String(placement.nextID || '').trim();
                    return {
                        atTop: false,
                        appendToBottom: !insertBeforeId && placement.appendToBottom === true,
                        insertParentId: String(placement.parentID || did).trim(),
                        insertBeforeId,
                        insertAfterId: '',
                        headingPatch,
                    };
                }
            } catch (e) {}
            const nextHeading = headingList.slice(matchedIndex + 1).find((heading) => String(heading?.id || '').trim()) || null;
            const insertBeforeId = String(nextHeading?.id || '').trim();
            const headingPatch = __tmBuildHeadingPatchFromPlacement({
                heading: {
                    id: String(matched.id || '').trim(),
                    content: matched.content || targetText,
                    rank: Number.NaN,
                },
            });
            return {
                atTop: false,
                appendToBottom: !insertBeforeId,
                insertParentId: did,
                insertBeforeId,
                insertAfterId: '',
                headingPatch,
            };
        }
        const headingLevel = __tmNormalizeDailyNoteCreateHeadingLevel();
        const levelNum = Number((headingLevel.match(/^h([1-6])$/) || [])[1]) || 2;
        const headingId = String(await __tmAppendBlockOnce(did, `${'#'.repeat(levelNum)} ${targetText}`) || '').trim();
        if (!headingId) throw new Error(__tmT("task.failedToCreateTheDailyNoteTargetHeading"));
        const headingPatch = __tmBuildHeadingPatchFromPlacement({
            heading: {
                id: headingId,
                content: targetText,
                rank: Number.NaN,
            },
        });
        return {
            atTop: false,
            appendToBottom: false,
            insertParentId: did,
            insertBeforeId: '',
            insertAfterId: headingId,
            headingPatch,
        };
    }

    async function __tmResolveDefaultNewTaskInsertOptions(targetDocId, docMode = 'doc', options = {}) {
        const did = String(targetDocId || '').trim();
        const mode = String(docMode || 'doc').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        const contentCount = Math.max(1, Number(opts.contentCount || opts.count || 1) || 1);
        const result = {
            atTop: false,
            appendToBottom: false,
            insertParentId: '',
            insertBeforeId: '',
            insertAfterId: '',
            targetHeadingId: '',
            targetHeading: '',
            targetHeadingRank: Number.NaN,
            headingPatch: null,
        };
        if (!did) return result;
        if (mode === 'dailyNote') {
            try {
                const dailyHeadingOptions = await __tmResolveDailyNoteTargetHeadingInsertOptions(did);
                if (dailyHeadingOptions) {
                    Object.assign(result, dailyHeadingOptions);
                    result.targetHeadingId = result.headingPatch?.h2Id || '';
                    result.targetHeading = result.headingPatch?.h2 || '';
                    result.targetHeadingRank = Number(result.headingPatch?.h2Rank);
                    return result;
                }
            } catch (e) {
                try { hint(__tmT("task.couldNotLocateTheDailyNoteTargetHeadingFalling"), 'warning'); } catch (e2) {}
            }
        }
        const appendToBottom = mode === 'dailyNote' && SettingsStore.data.newTaskDailyNoteAppendToBottom === true;
        result.appendToBottom = appendToBottom;
        let topAnchorResolved = false;
        let headingAppendToBottom = false;
        let staleConfiguredHeading = false;
        const headingId = mode === 'doc' ? String(opts.headingId || '').trim() : '';
        const configuredHeading = headingId && headingId !== '__none__'
            ? { headingId, headingLevel: SettingsStore.data.taskHeadingLevel || 'h2' }
            : !headingId && mode === 'doc' && typeof __tmGetDocDefaultTaskHeadingConfig === 'function'
            ? __tmGetDocDefaultTaskHeadingConfig(did)
            : null;
        if (!appendToBottom && configuredHeading?.headingId && typeof __tmResolveHeadingGroupInsertPlacement === 'function') {
            try {
                const useSectionEnd = !!SettingsStore.data.headingGroupCreateAtSectionEnd;
                const placement = await __tmResolveHeadingGroupInsertPlacement(did, configuredHeading.headingId, configuredHeading.headingLevel || SettingsStore.data.taskHeadingLevel || 'h2');
                if (placement?.matched) {
                    result.headingPatch = __tmBuildHeadingPatchFromPlacement(placement);
                    result.insertParentId = String(placement.parentID || did).trim();
                    if (useSectionEnd) {
                        result.insertBeforeId = String(placement.nextID || '').trim();
                        headingAppendToBottom = placement.appendToBottom === true;
                        if (!result.insertBeforeId && placement.appendToBottom === true) {
                            topAnchorResolved = true;
                        }
                    } else {
                        result.insertAfterId = String(placement.insertAfterID || configuredHeading.headingId || '').trim();
                    }
                } else if (headingId) {
                    throw new Error(placement?.checked === true ? __tmT("task.theTargetHeadingNoLongerExistsChooseANew") : __tmT("task.couldNotLocateTheTargetHeadingTryAgain"));
                } else if (placement?.checked === true) {
                    staleConfiguredHeading = true;
                }
            } catch (e) {
                if (headingId) throw e;
                result.headingPatch = null;
                result.insertParentId = '';
                result.insertBeforeId = '';
                result.insertAfterId = '';
            }
        }
        if (staleConfiguredHeading && configuredHeading?.headingId) {
            try {
                if (typeof __tmSaveDocDefaultTaskHeadingConfig === 'function') {
                    await __tmSaveDocDefaultTaskHeadingConfig(did, null);
                } else if (SettingsStore?.data?.docDefaultTaskHeadingByDocId) {
                    delete SettingsStore.data.docDefaultTaskHeadingByDocId[did];
                    await SettingsStore.save();
                }
            } catch (e) {}
            try { hint(__tmT("task.theDefaultTargetHeadingNoLongerExistsFallingBack"), 'warning'); } catch (e) {}
            result.headingPatch = null;
            result.insertParentId = '';
            result.insertBeforeId = '';
            result.insertAfterId = '';
            headingAppendToBottom = false;
        }
        if (!appendToBottom && !result.headingPatch && contentCount > 1) {
            try {
                result.insertBeforeId = String(await API.getFirstDirectChildIdOfDoc(did) || '').trim();
                topAnchorResolved = true;
            } catch (e) {}
        }
        const appendEmptyBatchToKeepOrder = !appendToBottom && topAnchorResolved && !result.insertBeforeId && contentCount > 1;
        result.appendToBottom = appendToBottom || headingAppendToBottom || appendEmptyBatchToKeepOrder;
        result.atTop = headingId === '__none__' && !result.insertBeforeId && !result.appendToBottom;
        result.targetHeadingId = result.headingPatch?.h2Id || '';
        result.targetHeading = result.headingPatch?.h2 || '';
        result.targetHeadingRank = Number(result.headingPatch?.h2Rank);
        return result;
    }

    const __tmWaitForQuickAddRealTaskId = async (taskId) => {
        const rawId = String(taskId || '').trim();
        if (!rawId || !rawId.startsWith('tm_tmp_')) return rawId;
        for (let attempt = 0; attempt < 20; attempt += 1) {
            try {
                const resolved = typeof __tmResolveMutationTempTaskId === 'function'
                    ? String(__tmResolveMutationTempTaskId(rawId) || '').trim()
                    : (typeof __tmResolveOptimisticTaskId === 'function' ? String(__tmResolveOptimisticTaskId(rawId) || '').trim() : '');
                if (resolved && resolved !== rawId && !resolved.startsWith('tm_tmp_')) return resolved;
            } catch (e) {}
            await new Promise((resolve) => setTimeout(resolve, 250));
        }
        return '';
    };

    // Calendar independent schedules use a fixed calendar-selected location
    // while retaining regular task insertion and diary-heading rules.
    window.__tmCreateTaskForCalendarSchedule = async function(title, options = {}) {
        const content = String(title || '').trim();
        if (!content) throw new Error(__tmT("kernel.taskTitleCannotBeEmpty"));
        const opts = (options && typeof options === 'object') ? options : {};
        const configuredLocation = String(SettingsStore?.data?.calendarIndependentScheduleTaskLocation || '').trim();
        if (!configuredLocation || configuredLocation === '__lastSelected__') {
            throw new Error(__tmT("task.selectAFixedTaskLocationInTheCalendarSettings"));
        }
        const mode = configuredLocation === '__dailyNote__' ? 'dailyNote' : 'doc';
        let targetDocId = mode === 'doc' ? configuredLocation : '';

        if (mode === 'dailyNote') {
            let notebook = __tmResolveConfiguredDailyNoteNotebookId();
            if (!notebook) {
                try { await __tmRefreshNotebookCache(); } catch (e) {}
                notebook = __tmResolveConfiguredDailyNoteNotebookId();
            }
            if (!notebook) {
                const fallbackDocId = String(__tmResolveConfiguredQuickAddDocId() || await __tmResolveDefaultDocIdAsync() || '').trim();
                if (fallbackDocId) {
                    try { notebook = await API.getDocNotebook(fallbackDocId); } catch (e) {}
                }
            }
            if (!notebook) throw new Error(__tmT("task.unableToDetermineTheDailyNoteSNotebook"));
            targetDocId = String(await API.createDailyNote(notebook) || '').trim();
            if (!targetDocId) throw new Error(__tmT("task.failedToGetTheDailyNoteDocument"));
        }

        if (!targetDocId) throw new Error(__tmT("task.selectAFixedTaskLocationInTheCalendarSettings"));
        const insertOptions = await __tmResolveDefaultNewTaskInsertOptions(targetDocId, mode, { contentCount: 1 });
        const { headingPatch, ...createInsertOptions } = (insertOptions && typeof insertOptions === 'object') ? insertOptions : {};
        const createTaskInDoc = globalThis.__tmRequireTaskMutation?.('createTaskInDoc');
        if (typeof createTaskInDoc !== 'function') throw new Error(__tmT("calendar.taskWriteQueueIsNotReady"));

        const taskId = String(await createTaskInDoc({
            docId: targetDocId,
            content,
            ...(opts.priority !== undefined ? { priority: opts.priority } : {}),
            ...(opts.customStatus !== undefined ? { customStatus: opts.customStatus } : {}),
            ...(opts.customFieldValues !== undefined ? { customFieldValues: opts.customFieldValues } : {}),
            ...(opts.completionTime !== undefined ? { completionTime: String(opts.completionTime || '').trim() } : {}),
            ...createInsertOptions,
            wait: true,
            showErrorHint: false,
            suppressHint: true,
        }) || '').trim();
        if (!taskId) throw new Error(__tmT("task.taskCreationFailed"));

        if (headingPatch) {
            try { __tmApplyHeadingPatchToTaskLocal(taskId, headingPatch, 'calendar-linked-task-create'); } catch (e) {}
        }
        return { taskId, docId: targetDocId, mode };
    };

    window.tmQuickAddSubmit = async function() {
        const qa = state.quickAdd;
        if (!qa || qa.initializing) return;
        if (state.quickAddSubmitting) return;
        if (qa.templateInstance && typeof __tmQuickAddSubmitTemplate === 'function') return await __tmQuickAddSubmitTemplate();
        if (qa.reminderDraftOpening) {
            hint(__tmT("task.finishSettingUpTheReminderFirst"), 'warning');
            return;
        }
        const input = document.getElementById('tmQuickAddInput');
        const dateInput = document.getElementById('tmQuickAddDateInput');
        const taskLines = __tmSplitTaskInputLines(input?.value || '');
        if (taskLines.length === 0) return;
        const remark = String(document.getElementById('tmQuickAddRemark')?.value ?? qa.remark ?? '');
        __tmSaveQuickAddDraft(input.value, { scope: qa.draftScope, remark });
        const submittedDraft = __tmGetQuickAddDraft(qa.draftScope);
        let attachments = [];
        const submittedImages = Array.isArray(qa.images) ? qa.images.slice() : [];
        if (submittedImages.length) {
            state.quickAddSubmitting = true;
            qa.uploadingImages = true;
            const composeView = state.quickAddModal?.querySelector('.tm-quick-add-compose-view');
            if (composeView) composeView.inert = true;
            __tmRefreshQuickAddInputLayout(state.quickAddModal);
            try {
                attachments = await __tmUploadQuickAddImages(qa);
                if (state.quickAdd !== qa) return;
            } catch (e) {
                if (state.quickAdd === qa) hint(__tmT("task.yourDraftWasKeptTryAgain", { value1: e?.message || __tmT("task.imageUploadFailed2") }), 'warning');
                return;
            } finally {
                qa.uploadingImages = false;
                if (state.quickAdd === qa) {
                    state.quickAddSubmitting = false;
                    if (composeView) composeView.inert = false;
                    __tmRefreshQuickAddInputLayout(state.quickAddModal);
                }
            }
        }
        let headingInsertOptions = null;
        const targetHeadingId = !qa.relation && qa.docMode === 'doc'
            ? qa.headingId || __tmGetDocDefaultTaskHeadingConfig(qa.docId)?.headingId
            : '';
        if (targetHeadingId) {
            const composer = state.quickAddModal?.querySelector('.tm-quick-add-compose-view');
            state.quickAddSubmitting = true;
            if (composer) composer.inert = true;
            try {
                headingInsertOptions = await __tmResolveDefaultNewTaskInsertOptions(qa.docId, qa.docMode, {
                    contentCount: taskLines.length, headingId: qa.headingId,
                });
                if (targetHeadingId !== '__none__' && headingInsertOptions?.targetHeadingId !== targetHeadingId) {
                    throw new Error(__tmT('task.couldNotLocateTheTargetHeadingTryAgain'));
                }
            } catch (e) {
                if (state.quickAdd === qa) {
                    window.tmQuickAddRenderMeta?.();
                    hint(e.message, 'error');
                }
                return false;
            } finally {
                if (state.quickAdd === qa) {
                    state.quickAddSubmitting = false;
                    if (composer) composer.inert = false;
                }
            }
            if (state.quickAdd !== qa) return;
        }
        const hasReminderDraft = !!qa.reminderDraft && taskLines.length === 1;
        const reminderBridge = globalThis.__tomatoReminder;
        const canPersistReminder = hasReminderDraft
            && !!SettingsStore.data.enableTomatoIntegration
            && reminderBridge?.capabilities?.upsertDraft === true
            && typeof reminderBridge?.upsertDraft === 'function';
        if (taskLines.length > 1) qa.reminderDraft = null;
        const startDate = String(qa.startDate || '').trim() ? __tmNormalizeDateOnly(qa.startDate) : '';
        const completionTime = (() => {
            const raw = dateInput instanceof HTMLInputElement
                ? String(dateInput.value || '').trim()
                : String(qa.completionTime || '').trim();
            return raw ? __tmNormalizeDateOnly(raw) : '';
        })();
        qa.startDate = startDate;
        qa.completionTime = completionTime;
        const customFieldValues = __tmNormalizeQuickAddCustomFieldValues(qa.customFieldValues || {});
        qa.customFieldValues = customFieldValues;
        state.quickAddSubmitting = true;
        const payload = {
            relation: qa.relation,
            sourceTaskId: qa.sourceTaskId,
            docId: qa.docId,
            docMode: qa.docMode,
            headingId: qa.headingId,
            priority: qa.priority,
            pinned: !!qa.pinned,
            customStatus: qa.customStatus,
            customFieldValues,
            startDate,
            completionTime,
            dateMode: qa.dateMode === 'rollup' ? 'rollup' : 'manual',
            repeatRule: qa.repeatRule,
            repeatState: qa.repeatState,
            reminderDraft: canPersistReminder ? { ...qa.reminderDraft } : null,
            contents: taskLines,
            remark,
            attachments,
        };
        if (hasReminderDraft && !canPersistReminder) {
            hint(__tmT("task.pomodoroReminderBridgeIsNotReadyTheTaskWill"), 'warning');
        }
        window.tmQuickAddClose?.();
        state.quickAddSubmitting = false;
        return (async () => {
            try {
                let targetDocId = payload.docId;
                if (payload.docMode === 'dailyNote') {
                    let notebook = __tmResolveConfiguredDailyNoteNotebookId();
                    if (!notebook) {
                        try { await __tmRefreshNotebookCache(); } catch (e) {}
                        notebook = __tmResolveConfiguredDailyNoteNotebookId();
                    }
                    if (!notebook) notebook = await API.getDocNotebook(payload.docId);
                    if (!notebook) throw new Error(__tmT("task.unableToDetermineTheDailyNoteSNotebook"));
                    targetDocId = await API.createDailyNote(notebook);
                    if (!String(targetDocId || '').trim()) throw new Error(__tmT("task.failedToGetTheDailyNoteDocument"));
                }
                const createdTaskIds = [];
                let reminderTaskId = '';
                const mutationName = payload.relation === 'subtask' ? 'createSubtask'
                    : payload.relation === 'sibling' ? 'createSibling' : 'createTaskInDoc';
                const createTask = globalThis.__tmRequireTaskMutation?.(mutationName);
                if (typeof createTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReady3", { mutationName: mutationName }));
                const insertOptionsTimeoutMs = 1800;
                const resolveInsertOptions = () => __tmResolveDefaultNewTaskInsertOptions(targetDocId, payload.docMode, {
                    contentCount: payload.contents.length,
                    headingId: payload.headingId,
                });
                const insertOptions = payload.relation ? null : headingInsertOptions || await Promise.race([
                    Promise.resolve()
                        .then(resolveInsertOptions)
                        .catch(() => null),
                    new Promise((resolve) => setTimeout(() => resolve(null), insertOptionsTimeoutMs)),
                ]);
                const normalizedInsertOptions = (insertOptions && typeof insertOptions === 'object') ? insertOptions : {};
                const { headingPatch, ...createInsertOptions } = normalizedInsertOptions;
                const insertAfterId = String(createInsertOptions.insertAfterId || '').trim();
                const reverseInsert = payload.relation === 'sibling' || !!insertAfterId;
                const createContents = reverseInsert ? payload.contents.slice().reverse() : payload.contents;
                const firstContentIndex = reverseInsert ? createContents.length - 1 : 0;
                const createSettled = await Promise.allSettled(createContents.map(async (content, index) => {
                    const taskPayload = {
                        docId: targetDocId,
                        content,
                        remark: index === firstContentIndex ? payload.remark : '',
                        ...(index === firstContentIndex && payload.attachments.length ? { attachments: payload.attachments } : {}),
                        priority: payload.priority,
                        ...(payload.pinned !== undefined ? { pinned: payload.pinned } : {}),
                        customStatus: payload.customStatus,
                        customFieldValues: payload.customFieldValues,
                        startDate: payload.startDate,
                        completionTime: payload.completionTime,
                        dateMode: payload.dateMode,
                        repeatRule: payload.repeatRule,
                        repeatState: payload.repeatState,
                        ...createInsertOptions,
                        wait: true,
                        showErrorHint: false,
                    };
                    const createdTaskId = payload.relation
                        ? await createTask(payload.sourceTaskId, content, {
                            initialPatch: {
                                priority: '', customStatus: '', startDate: '', completionTime: '', customFieldValues: {},
                                ...__tmBuildCreateTaskInDocAttrPatchFromPayload(taskPayload),
                                pinned: payload.pinned,
                            },
                            inheritedDateFields: qa.inheritedDateFields || [],
                            silent: true,
                            wait: true,
                            skipInteractionGate: true,
                        })
                        : await createTask(taskPayload);
                    if (createdTaskId) {
                        createdTaskIds.push(createdTaskId);
                        if (payload.reminderDraft) {
                            reminderTaskId = await __tmWaitForQuickAddRealTaskId(createdTaskId);
                        }
                        try {
                            if (headingPatch) __tmApplyHeadingPatchToTaskLocal(createdTaskId, headingPatch, 'quick-add-default-heading');
                        } catch (e) {}
                    }
                    return createdTaskId;
                }));
                const createFailures = createSettled.filter((item) => item.status === 'rejected');
                if (createFailures.length > 0) {
                    const firstError = createFailures[0]?.reason;
                    if (createdTaskIds.length === 0) {
                        throw firstError instanceof Error ? firstError : new Error(String(firstError || __tmT("task.taskCreationFailed")));
                    }
                    const message = String(firstError?.message || firstError || '').trim();
                    hint(__tmT("task.createdTasksFailed", { length: createdTaskIds.length, length2: createFailures.length, value3: message ? `: ${message}` : '' }), 'warning');
                    return;
                }
                try { __tmClearQuickAddDraft?.(submittedDraft); } catch (e) {}
                if (submittedImages.length) __tmClearSubmittedQuickAddImages(qa.draftScope, submittedImages);
                hint(payload.contents.length > 1 ? __tmT("task.createdTasks", { length: payload.contents.length }) : __tmT("task.taskCreated"), 'success');
                const createdTaskId = reminderTaskId || '';
                if (payload.reminderDraft && createdTaskId) {
                    const draft = {
                        ...payload.reminderDraft,
                        blockName: payload.contents[0],
                    };
                    let followsTask = false;
                    try {
                        followsTask = typeof __tmGetReminderRepeatMode === 'function'
                            ? __tmGetReminderRepeatMode(draft) === __TM_REMINDER_REPEAT_MODE_FOLLOW_TASK
                            : (draft.repeatMode === 'followTaskRepeat' || draft.repeatMode === 'follow-task');
                    } catch (e) {
                        followsTask = draft.repeatMode === 'followTaskRepeat' || draft.repeatMode === 'follow-task';
                    }
                    if (followsTask && !payload.completionTime) {
                        hint(__tmT("task.taskCreatedButFollowTaskRemindersRequireADue"), 'warning');
                        return;
                    }
                    if (followsTask) {
                        const mutation = globalThis.__tmTaskMutations;
                        if (typeof mutation?.waitForTaskWrites !== 'function') {
                            hint(__tmT("task.taskCreatedButTheTaskFieldWriteBarrierIs"), 'warning');
                            return;
                        }
                        const writeBarrier = await mutation.waitForTaskWrites(createdTaskId, {
                            types: ['taskPatch'],
                            expected: {
                                startDate: payload.startDate,
                                completionTime: payload.completionTime,
                                repeatRule: payload.repeatRule,
                            },
                            timeoutMs: 4000,
                        });
                        if (!writeBarrier?.ok) {
                            hint(__tmT("task.taskCreatedButTheTaskDateRepeatFieldsAre"), 'warning');
                            return;
                        }
                    }
                    try {
                        const result = await reminderBridge.upsertDraft(createdTaskId, {
                            ...draft,
                            completionTime: followsTask ? payload.completionTime : draft.completionTime,
                        }, {
                            overwrite: true,
                            source: 'task-horizon-quick-add-draft',
                        });
                        if (!result?.ok) {
                            hint(__tmT("task.taskCreatedButWritingTheReminderFailed", { value1: result?.message || __tmT("task.setItUpLater") }), 'warning');
                        }
                    } catch (e) {
                        hint(__tmT("task.taskCreatedButWritingTheReminderFailed", { value1: e?.message || e || __tmT("task.setItUpLater") }), 'warning');
                    }
                } else if (hasReminderDraft) {
                    hint(__tmT("task.taskCreatedButWaitingForTheRealTaskId"), 'warning');
                }
                return true;
            } catch (e) {
                hint(__tmT("task.creationFailed2", { message: e.message }), 'error');
                return false;
            }
        })();
    };

    function __tmActiveEmptyDocId() {
        const id = state.activeDocId;
        if (!id || id === 'all' || state.docTabsArchiveMode) return '';
        const doc = state.taskTree?.find(item => item.id === id);
        return doc && !doc.tasks?.length && __tmGetDocTabKeepIds(SettingsStore.data.currentGroupId).persistent.has(id) ? id : '';
    }

    function __tmEmptyDocActionHtml() {
        const id = __tmActiveEmptyDocId();
        if (!id) return '';
        return `<div class="tm-empty-doc-action"><button type="button" class="tm-btn tm-btn-secondary" data-tm-click-action="add-in-doc" data-tm-doc-id="${esc(id)}">${__tmRenderLucideIcon('plus')}${__tmT('common.newTask')}</button></div>`;
    }

    window.tmAdd = async function() {
        const id = __tmActiveEmptyDocId();
        if (id) return window.tmQuickAddOpenForDoc(id);
        window.tmQuickAddOpen?.();
    };
