    function __tmGetWhiteboardCardSnapshotMap() {
        const now = Date.now();
        // 使用缓存避免频繁归一化
        if (__tmWhiteboardCardSnapshotCache && (now - __tmWhiteboardCardSnapshotCacheTime) < __tmWhiteboardCardSnapshotCacheTTL) {
            return __tmWhiteboardCardSnapshotCache;
        }
        try { WhiteboardStore.normalize(); } catch (e) {}
        const raw = WhiteboardStore.data?.cards;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            __tmWhiteboardCardSnapshotCache = {};
        } else {
            __tmWhiteboardCardSnapshotCache = raw;
        }
        __tmWhiteboardCardSnapshotCacheTime = now;
        return __tmWhiteboardCardSnapshotCache;
    }

    // 清除白板快照缓存（当数据更新时调用）
    function __tmClearWhiteboardCardSnapshotCache() {
        __tmWhiteboardCardSnapshotCache = null;
        __tmWhiteboardCardSnapshotCacheTime = 0;
    }

    function __tmGetWhiteboardCardSnapshot(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return null;
        const map = __tmGetWhiteboardCardSnapshotMap();
        const item = map[id];
        return (item && typeof item === 'object') ? item : null;
    }

    function __tmUpsertWhiteboardTaskSnapshot(task, opts = {}) {
        WhiteboardStore.upsertTask(task, opts);
    }

    function __tmUpsertWhiteboardTaskSnapshots(tasks, opts = {}) {
        WhiteboardStore.upsertTasks(tasks, opts);
    }

    function __tmDeleteWhiteboardSnapshotTasks(taskIds, opts = {}) {
        const o = (opts && typeof opts === 'object') ? opts : {};
        const list = Array.isArray(taskIds) ? taskIds : [];
        const ids = list.map((x) => String(x || '').trim()).filter(Boolean);
        if (!ids.length) return;
        const idSet = new Set(ids);
        try { WhiteboardStore.normalize(); } catch (e) {}
        try {
            const cards = (WhiteboardStore.data && WhiteboardStore.data.cards && typeof WhiteboardStore.data.cards === 'object')
                ? WhiteboardStore.data.cards
                : {};
            let changed = false;
            ids.forEach((id) => {
                if (cards[id]) {
                    delete cards[id];
                    changed = true;
                }
            });
            if (changed) {
                const links0 = Array.isArray(WhiteboardStore.data.links) ? WhiteboardStore.data.links : [];
                WhiteboardStore.data.links = links0.filter((ln) => {
                    const from = String(ln?.from || '').trim();
                    const to = String(ln?.to || '').trim();
                    return !idSet.has(from) && !idSet.has(to);
                });
                WhiteboardStore.scheduleSave();
            }
            let wbLayoutDirty = false;
            const pos0 = (WhiteboardStore.data?.nodePos && typeof WhiteboardStore.data.nodePos === 'object' && !Array.isArray(WhiteboardStore.data.nodePos))
                ? { ...WhiteboardStore.data.nodePos }
                : {};
            ids.forEach((id) => {
                if (id in pos0) {
                    delete pos0[id];
                    wbLayoutDirty = true;
                }
            });
            if (wbLayoutDirty) WhiteboardStore.data.nodePos = pos0;
            const placed0 = (WhiteboardStore.data?.placedTaskIds && typeof WhiteboardStore.data.placedTaskIds === 'object' && !Array.isArray(WhiteboardStore.data.placedTaskIds))
                ? { ...WhiteboardStore.data.placedTaskIds }
                : {};
            ids.forEach((id) => {
                if (id in placed0) {
                    delete placed0[id];
                    wbLayoutDirty = true;
                }
            });
            if (wbLayoutDirty) {
                WhiteboardStore.data.placedTaskIds = placed0;
                WhiteboardStore.scheduleSave();
            }
        } catch (e) {}
        try {
            const links0 = Array.isArray(SettingsStore.data.whiteboardLinks) ? SettingsStore.data.whiteboardLinks : [];
            const links = links0.filter((ln) => {
                const from = String(ln?.from || '').trim();
                const to = String(ln?.to || '').trim();
                return !idSet.has(from) && !idSet.has(to);
            });
            if (links.length !== links0.length) SettingsStore.data.whiteboardLinks = links;
        } catch (e) {}
        try {
            const pos0 = __tmGetWhiteboardNodePosMap();
            const pos = { ...pos0 };
            let dirty = false;
            ids.forEach((id) => {
                if (id in pos) {
                    delete pos[id];
                    dirty = true;
                }
            });
            if (dirty) SettingsStore.data.whiteboardNodePos = pos;
        } catch (e) {}
        try {
            const placed0 = __tmGetWhiteboardPlacedTaskMap();
            const placed = { ...placed0 };
            let dirty = false;
            ids.forEach((id) => {
                if (id in placed) {
                    delete placed[id];
                    dirty = true;
                }
            });
            if (dirty) SettingsStore.data.whiteboardPlacedTaskIds = placed;
        } catch (e) {}
        try {
            const frames0 = __tmNormalizeWhiteboardFrameArray(SettingsStore.data.whiteboardFrames);
            let framesDirty = false;
            const frames = frames0.map((frame) => {
                const memberIds = Array.isArray(frame.memberTaskIds) ? frame.memberTaskIds : [];
                const nextIds = memberIds.map((id) => String(id || '').trim()).filter((id) => id && !idSet.has(id));
                if (nextIds.length === memberIds.length) return frame;
                framesDirty = true;
                return { ...frame, memberTaskIds: nextIds, updatedAt: String(Date.now()) };
            });
            if (framesDirty) SettingsStore.data.whiteboardFrames = frames;
        } catch (e) {}
        try {
            const rawBoards = __tmGetWhiteboardGlobalBoardsByGroupMap();
            const nextBoards = { ...rawBoards };
            let boardsDirty = false;
            Object.keys(rawBoards || {}).forEach((gid) => {
                const board = __tmNormalizeWhiteboardGlobalBoardState(rawBoards[gid]);
                let boardDirty = false;
                const nodePos = { ...((board.nodePos && typeof board.nodePos === 'object') ? board.nodePos : {}) };
                const placedTaskIds = { ...((board.placedTaskIds && typeof board.placedTaskIds === 'object') ? board.placedTaskIds : {}) };
                const detachedChildren = { ...((board.detachedChildren && typeof board.detachedChildren === 'object') ? board.detachedChildren : {}) };
                const linkedTaskSnapshots = { ...((board.linkedTaskSnapshots && typeof board.linkedTaskSnapshots === 'object') ? board.linkedTaskSnapshots : {}) };
                ids.forEach((id) => {
                    try { __tmSetGlobalWhiteboardConfirmedFrozen(gid, id, false); } catch (e) {}
                    if (Object.prototype.hasOwnProperty.call(nodePos, id)) {
                        delete nodePos[id];
                        boardDirty = true;
                    }
                    if (Object.prototype.hasOwnProperty.call(placedTaskIds, id)) {
                        delete placedTaskIds[id];
                        boardDirty = true;
                    }
                    if (Object.prototype.hasOwnProperty.call(detachedChildren, id)) {
                        delete detachedChildren[id];
                        boardDirty = true;
                    }
                    if (Object.prototype.hasOwnProperty.call(linkedTaskSnapshots, id)) {
                        delete linkedTaskSnapshots[id];
                        boardDirty = true;
                    }
                });
                Object.keys(detachedChildren).forEach((key) => {
                    const item = detachedChildren[key];
                    if (item && typeof item === 'object' && idSet.has(String(item.parentTaskId || '').trim())) {
                        delete detachedChildren[key];
                        boardDirty = true;
                    }
                });
                const links0 = Array.isArray(board.links) ? board.links : [];
                const links = links0.filter((ln) => {
                    const from = String(ln?.from || '').trim();
                    const to = String(ln?.to || '').trim();
                    return !idSet.has(from) && !idSet.has(to);
                });
                if (links.length !== links0.length) boardDirty = true;
                const frames0 = __tmNormalizeWhiteboardFrameArray(board.frames);
                let framesDirty = false;
                const frames = frames0.map((frame) => {
                    const memberIds = Array.isArray(frame.memberTaskIds) ? frame.memberTaskIds : [];
                    const nextIds = memberIds.map((id) => String(id || '').trim()).filter((id) => id && !idSet.has(id));
                    if (nextIds.length === memberIds.length) return frame;
                    framesDirty = true;
                    return { ...frame, memberTaskIds: nextIds, updatedAt: String(Date.now()) };
                });
                if (framesDirty) boardDirty = true;
                if (boardDirty) {
                    nextBoards[gid] = __tmNormalizeWhiteboardGlobalBoardState({
                        ...board,
                        nodePos,
                        placedTaskIds,
                        detachedChildren,
                        linkedTaskSnapshots,
                        links,
                        frames,
                    });
                    boardsDirty = true;
                }
            });
            if (boardsDirty) SettingsStore.data.whiteboardGlobalBoardsByGroup = nextBoards;
        } catch (e) {}
        if (o.syncLocal !== false) {
            try { SettingsStore.syncLocalFields?.(['whiteboardGlobalBoardsByGroup']); } catch (e) {}
        }
    }

    async function __tmSyncWhiteboardFrozenTasksWithLiveTasks() {
        if (!WhiteboardStore.loaded) return 0;
        const flat = (state.flatTasks && typeof state.flatTasks === 'object') ? state.flatTasks : {};
        const liveIdSet = new Set(Object.keys(flat).map((x) => String(x || '').trim()).filter(Boolean));
        const snapMap = __tmGetWhiteboardCardSnapshotMap();
        const scopeDocSet = new Set(
            (Array.isArray(state.taskTree) ? state.taskTree : [])
                .map((d) => String(d?.id || '').trim())
                .filter(Boolean)
        );
        if (!scopeDocSet.size) return 0;
        const staleCandidates = Object.keys(snapMap || {})
            .map((x) => String(x || '').trim())
            .filter((id) => {
                if (!id || liveIdSet.has(id)) return false;
                const snap = snapMap?.[id];
                const docId = String(snap?.docId || __tmGetTaskDocIdById(id) || '').trim();
                if (!docId) return false;
                if (snap?.done !== true) return false;
                // 仅清理“当前加载文档范围”内的冻结任务，避免跨分组误删
                return scopeDocSet.has(docId);
            });
        if (!staleCandidates.length) return 0;
        const realBlockIdRe = /^[0-9]+-[a-zA-Z0-9]+$/;
        const staleIds = [];
        try {
            const realIds = staleCandidates.filter((id) => realBlockIdRe.test(id));
            if (!realIds.length) return 0;
            const rows = await API.getBlocksByIds(realIds);
            const existingIdSet = new Set();
            (Array.isArray(rows) ? rows : []).forEach((row) => {
                const id = String(row?.id || '').trim();
                if (!id) return;
                if (String(row?.type || '').trim() !== 'i') return;
                if (String(row?.subtype || '').trim() !== 't') return;
                existingIdSet.add(id);
            });
            realIds.forEach((id) => {
                if (!existingIdSet.has(id)) staleIds.push(id);
            });
        } catch (e) {
            return 0;
        }
        if (!staleIds.length) return 0;
        const staleSet = new Set(staleIds);
        __tmDeleteWhiteboardSnapshotTasks(staleIds);
        try {
            const links = __tmGetManualTaskLinks();
            const nextLinks = links.filter((ln) => !staleSet.has(String(ln?.from || '').trim()) && !staleSet.has(String(ln?.to || '').trim()));
            __tmSetManualTaskLinks(nextLinks);
        } catch (e) {}
        try {
            const detached0 = __tmGetDetachedChildrenMap();
            const detached = { ...detached0 };
            let dirty = false;
            staleIds.forEach((id) => {
                if (id in detached) {
                    delete detached[id];
                    dirty = true;
                }
            });
            if (dirty) {
                SettingsStore.data.whiteboardDetachedChildren = detached;
                try { WhiteboardStore?.syncFromSettings?.(SettingsStore.data, 'cleanup-stale-detached'); } catch (e) {}
            }
        } catch (e) {}
        try {
            if (staleSet.has(String(state.whiteboardSelectedTaskId || '').trim())) state.whiteboardSelectedTaskId = '';
            const multiTaskIds = Array.isArray(state.whiteboardMultiSelectedTaskIds) ? state.whiteboardMultiSelectedTaskIds : [];
            state.whiteboardMultiSelectedTaskIds = multiTaskIds.filter((id) => !staleSet.has(String(id || '').trim()));
        } catch (e) {}
        try { SettingsStore.syncLocalFields?.(['whiteboardDetachedChildren']); } catch (e) {}
        return staleIds.length;
    }

    function __tmTaskCreatedOrderValue(task) {
        const raw = String(task?.created || '').trim();
        if (!raw) return Number.MAX_SAFE_INTEGER;
        if (/^\d{14}$/.test(raw)) return Number(raw);
        const ts = __tmParseTimeToTs(raw);
        return ts > 0 ? ts : Number.MAX_SAFE_INTEGER;
    }

    function __tmNormalizeTaskLinkEntry(link, index) {
        const item = (link && typeof link === 'object') ? link : {};
        const from = String(item.from || '').trim();
        const to = String(item.to || '').trim();
        if (!from || !to || from === to) return null;
        const docFrom = __tmGetTaskDocIdById(from);
        const docTo = __tmGetTaskDocIdById(to);
        const docId = String(item.docId || docFrom || docTo || '').trim();
        if (!docId) return null;
        if (docFrom && docTo && docFrom !== docTo) return null;
        if ((docFrom && docFrom !== docId) || (docTo && docTo !== docId)) return null;
        const createdAt = String(item.createdAt || '').trim() || String(Date.now());
        const idRaw = String(item.id || '').trim();
        const id = idRaw || `link_${docId}_${from}_${to}_${index}`;
        const fromAnchor = String(item.fromAnchor || '').trim().toLowerCase() === 'bottom' ? 'bottom' : '';
        const toAnchor = String(item.toAnchor || '').trim().toLowerCase() === 'top' ? 'top' : '';
        return { id, from, to, ...(fromAnchor ? { fromAnchor } : {}), ...(toAnchor ? { toAnchor } : {}), docId, createdAt, manual: true };
    }

    const __tmManualTaskLinksRuntimeCache = {
        settingsRef: null,
        settingsKey: '',
        whiteboardRef: null,
        whiteboardKey: '',
        loaded: false,
        links: [],
        byDoc: new Map(),
    };

    function __tmGetTaskLinkArrayCacheKey(list) {
        const source = Array.isArray(list) ? list : [];
        if (!source.length) return '[]';
        try {
            return JSON.stringify(source.map((item) => ({
                id: String(item?.id || '').trim(),
                from: String(item?.from || '').trim(),
                to: String(item?.to || '').trim(),
                fromAnchor: String(item?.fromAnchor || '').trim(),
                toAnchor: String(item?.toAnchor || '').trim(),
                docId: String(item?.docId || '').trim(),
                createdAt: String(item?.createdAt || '').trim(),
            })));
        } catch (e) {
            return String(source.length);
        }
    }

    function __tmGetManualTaskLinksRuntime() {
        const whiteboardLoaded = !!WhiteboardStore.loaded;
        let srcA = Array.isArray(SettingsStore.data.whiteboardLinks) ? SettingsStore.data.whiteboardLinks : [];
        let srcB = Array.isArray(WhiteboardStore.data?.links) ? WhiteboardStore.data.links : [];
        let settingsKey = __tmGetTaskLinkArrayCacheKey(srcA);
        let whiteboardKey = __tmGetTaskLinkArrayCacheKey(srcB);
        if (whiteboardLoaded && settingsKey !== whiteboardKey) {
            try {
                SettingsStore.data.whiteboardLinks = srcB.slice();
                SettingsStore.syncLocalFields?.(['whiteboardLinks']);
                srcA = Array.isArray(SettingsStore.data.whiteboardLinks) ? SettingsStore.data.whiteboardLinks : [];
                settingsKey = __tmGetTaskLinkArrayCacheKey(srcA);
                srcB = Array.isArray(WhiteboardStore.data?.links) ? WhiteboardStore.data.links : srcB;
                whiteboardKey = __tmGetTaskLinkArrayCacheKey(srcB);
            } catch (e) {}
        }
        if (__tmManualTaskLinksRuntimeCache.settingsRef === srcA
            && __tmManualTaskLinksRuntimeCache.settingsKey === settingsKey
            && __tmManualTaskLinksRuntimeCache.whiteboardRef === srcB
            && __tmManualTaskLinksRuntimeCache.whiteboardKey === whiteboardKey
            && __tmManualTaskLinksRuntimeCache.loaded === whiteboardLoaded
            && Array.isArray(__tmManualTaskLinksRuntimeCache.links)
            && __tmManualTaskLinksRuntimeCache.byDoc instanceof Map) {
            return __tmManualTaskLinksRuntimeCache;
        }
        const src = whiteboardLoaded ? srcB : srcA;
        const out = [];
        const seen = new Set();
        const byDoc = new Map();
        src.forEach((link, index) => {
            const normalized = __tmNormalizeTaskLinkEntry(link, index);
            if (!normalized) return;
            const key = `${normalized.docId}::${normalized.from}->${normalized.to}`;
            if (seen.has(key)) return;
            seen.add(key);
            out.push(normalized);
            if (!byDoc.has(normalized.docId)) byDoc.set(normalized.docId, []);
            byDoc.get(normalized.docId).push(normalized);
        });
        __tmManualTaskLinksRuntimeCache.settingsRef = srcA;
        __tmManualTaskLinksRuntimeCache.settingsKey = settingsKey;
        __tmManualTaskLinksRuntimeCache.whiteboardRef = srcB;
        __tmManualTaskLinksRuntimeCache.whiteboardKey = whiteboardKey;
        __tmManualTaskLinksRuntimeCache.loaded = whiteboardLoaded;
        __tmManualTaskLinksRuntimeCache.links = out;
        __tmManualTaskLinksRuntimeCache.byDoc = byDoc;
        return __tmManualTaskLinksRuntimeCache;
    }

    function __tmGetManualTaskLinks() {
        return __tmGetManualTaskLinksRuntime().links;
    }

    function __tmGetAutoTaskLinks() {
        return [];
    }

    function __tmGetAllTaskLinks(options = {}) {
        const opt = (options && typeof options === 'object') ? options : {};
        const includeAuto = opt.includeAuto !== false;
        const onlyDocId = String(opt.docId || '').trim();
        const links = [...__tmGetManualTaskLinks(), ...(includeAuto ? __tmGetAutoTaskLinks() : [])];
        const seen = new Set();
        return links.filter((link) => {
            if (!link || typeof link !== 'object') return false;
            const fromId = String(link.from || '').trim();
            const toId = String(link.to || '').trim();
            const docId = String(link.docId || '').trim();
            if (!fromId || !toId || !docId || fromId === toId) return false;
            if (onlyDocId && docId !== onlyDocId) return false;
            const fromDoc = __tmGetTaskDocIdById(fromId);
            const toDoc = __tmGetTaskDocIdById(toId);
            if (fromDoc && fromDoc !== docId) return false;
            if (toDoc && toDoc !== docId) return false;
            const key = `${docId}::${fromId}->${toId}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    function __tmCanLinkTasks(fromTaskId, toTaskId) {
        const fromId = String(fromTaskId || '').trim();
        const toId = String(toTaskId || '').trim();
        if (!fromId || !toId || fromId === toId) return { ok: false, reason: __tmT("task.invalidTask") };
        const fromDocId = __tmGetTaskDocIdById(fromId);
        const toDocId = __tmGetTaskDocIdById(toId);
        if (!fromDocId || !toDocId) return { ok: false, reason: __tmT("task.taskDoesNotExist") };
        if (fromDocId !== toDocId) return { ok: false, reason: __tmT("task.crossDocumentConnectionsAreNotSupported") };
        return { ok: true, docId: fromDocId };
    }

    function __tmSetManualTaskLinks(nextLinks) {
        const list = Array.isArray(nextLinks) ? nextLinks : [];
        const normalized = list.map((it, i) => {
            const x = __tmNormalizeTaskLinkEntry(it, i);
            return x ? { id: x.id, from: x.from, to: x.to, ...(x.fromAnchor ? { fromAnchor: x.fromAnchor } : {}), ...(x.toAnchor ? { toAnchor: x.toAnchor } : {}), docId: x.docId, createdAt: x.createdAt } : null;
        }).filter(Boolean);
        SettingsStore.data.whiteboardLinks = normalized;
        if (WhiteboardStore.loaded) {
            try {
                WhiteboardStore.data.links = normalized;
                WhiteboardStore.scheduleSave();
            } catch (e) {}
        }
        try { SettingsStore.syncLocalFields?.(['whiteboardLinks']); } catch (e) {}
    }

    function __tmGetTaskLinkStats(taskId, options = {}) {
        const id = String(taskId || '').trim();
        if (!id) return { incoming: 0, outgoing: 0 };
        let incoming = 0;
        let outgoing = 0;
        __tmGetAllTaskLinks(options).forEach((link) => {
            if (String(link.from || '') === id) outgoing += 1;
            if (String(link.to || '') === id) incoming += 1;
        });
        return { incoming, outgoing };
    }

    function __tmGetWhiteboardOutlineTaskLike(taskId, docId = '') {
        const id = String(taskId || '').trim();
        const didHint = String(docId || '').trim();
        if (!id) return null;
        const live = globalThis.__tmTaskBoundary?.getTask?.(id);
        if (live && typeof live === 'object') {
            const liveDocId = String(live.root_id || live.docId || __tmGetTaskDocIdById(id) || '').trim();
            if (didHint && liveDocId && liveDocId !== didHint) return null;
            return { ...live, id, root_id: liveDocId || didHint, docId: liveDocId || didHint };
        }
        const snap = __tmGetWhiteboardCardSnapshot(id);
        if (snap && typeof snap === 'object') {
            const snapDocId = String(snap.docId || '').trim();
            if (didHint && snapDocId && snapDocId !== didHint) return null;
            const content = String(snap.content || snap.raw_content || snap.markdown || '').trim();
            return {
                id,
                root_id: snapDocId || didHint,
                docId: snapDocId || didHint,
                content,
                raw_content: content,
                markdown: String(snap.markdown || content || '').trim(),
                parentTaskId: String(snap.parentTaskId || '').trim(),
                done: !!snap.done,
                __tmWhiteboardSnapshot: true,
            };
        }
        return null;
    }

    function __tmGetWhiteboardOutlineTaskTitle(taskLike, taskId = '') {
        const item = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const stripTaskSyntax = (input) => String(input || '')
            .replace(/^[\s>*]*(?:(?:[-*+]|\d+[.)])\s*)?\[[^\]]?\]\s*/, '')
            .replace(/\r?\n+/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
        const candidates = [];
        try {
            const parsed = API?.parseTaskStatus?.(String(item.markdown || ''));
            if (parsed?.content) candidates.push(parsed.content);
        } catch (e) {}
        candidates.push(item.content, item.raw_content, item.markdown);
        for (const value of candidates) {
            const title = stripTaskSyntax(value);
            if (title) return title;
        }
        const id = String(taskId || item.id || '').trim();
        return id ? __tmT("task.task", { value1: id.slice(-6) }) : __tmT("kernel.task");
    }

    function __tmIsWhiteboardOutlineTaskDone(taskLike) {
        const item = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!item) return false;
        try {
            if (typeof __tmIsTaskDoneEffective === 'function') return !!__tmIsTaskDoneEffective(item);
        } catch (e) {}
        return item.done === true;
    }

    function __tmCollectWhiteboardOutlineReachable(startId, adjacency, options = {}) {
        const start = String(startId || '').trim();
        const graph = adjacency instanceof Map ? adjacency : new Map();
        const opts = (options && typeof options === 'object') ? options : {};
        const maxNodes = Math.max(1, Number(opts.maxNodes) || 48);
        const seen = new Set();
        const depth = new Map();
        const queue = start ? [start] : [];
        if (start) depth.set(start, 0);
        let truncated = false;
        while (queue.length) {
            const id = String(queue.shift() || '').trim();
            if (!id || seen.has(id)) continue;
            if (seen.size >= maxNodes) {
                truncated = true;
                break;
            }
            seen.add(id);
            const nextDepth = (Number(depth.get(id)) || 0) + 1;
            (graph.get(id) || []).forEach((nextId0) => {
                const nextId = String(nextId0 || '').trim();
                if (!nextId || seen.has(nextId)) return;
                if (!depth.has(nextId)) depth.set(nextId, nextDepth);
                queue.push(nextId);
            });
        }
        return { ids: seen, depth, truncated };
    }

    function __tmCollectWhiteboardOutlineConnectedComponent(startId, outAdjacency, reverseAdjacency, options = {}) {
        const start = String(startId || '').trim();
        const outGraph = outAdjacency instanceof Map ? outAdjacency : new Map();
        const reverseGraph = reverseAdjacency instanceof Map ? reverseAdjacency : new Map();
        const opts = (options && typeof options === 'object') ? options : {};
        const requestedMaxNodes = Number(opts.maxNodes);
        const maxNodes = Number.isFinite(requestedMaxNodes) && requestedMaxNodes > 0
            ? Math.max(1, Math.round(requestedMaxNodes))
            : Infinity;
        const seen = new Set();
        const depth = new Map();
        const queue = start ? [start] : [];
        if (start) depth.set(start, 0);
        let truncated = false;
        while (queue.length) {
            const id = String(queue.shift() || '').trim();
            if (!id || seen.has(id)) continue;
            if (seen.size >= maxNodes) {
                truncated = true;
                break;
            }
            seen.add(id);
            const nextDepth = (Number(depth.get(id)) || 0) + 1;
            const neighborSeen = new Set();
            [...(reverseGraph.get(id) || []), ...(outGraph.get(id) || [])].forEach((nextId0) => {
                const nextId = String(nextId0 || '').trim();
                if (!nextId || seen.has(nextId) || neighborSeen.has(nextId)) return;
                neighborSeen.add(nextId);
                if (!depth.has(nextId)) depth.set(nextId, nextDepth);
                queue.push(nextId);
            });
        }
        return { ids: seen, depth, truncated };
    }

    function __tmWhiteboardOutlinePointsToRoundedPath(pts, radius = 8) {
        if (!Array.isArray(pts) || pts.length < 2) return '';
        const fmt = (n) => Number(n || 0).toFixed(2);
        if (pts.length === 2) return `M ${fmt(pts[0].x)} ${fmt(pts[0].y)} L ${fmt(pts[1].x)} ${fmt(pts[1].y)}`;
        const r0 = Math.max(0, Number(radius) || 0);
        let d = `M ${fmt(pts[0].x)} ${fmt(pts[0].y)}`;
        for (let i = 1; i < pts.length - 1; i += 1) {
            const p0 = pts[i - 1];
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const v1x = Number(p1.x) - Number(p0.x);
            const v1y = Number(p1.y) - Number(p0.y);
            const v2x = Number(p2.x) - Number(p1.x);
            const v2y = Number(p2.y) - Number(p1.y);
            const l1 = Math.hypot(v1x, v1y);
            const l2 = Math.hypot(v2x, v2y);
            if (!(l1 > 0) || !(l2 > 0) || r0 <= 0) {
                d += ` L ${fmt(p1.x)} ${fmt(p1.y)}`;
                continue;
            }
            const r = Math.min(r0, l1 / 2, l2 / 2);
            const inX = Number(p1.x) - (v1x / l1) * r;
            const inY = Number(p1.y) - (v1y / l1) * r;
            const outX = Number(p1.x) + (v2x / l2) * r;
            const outY = Number(p1.y) + (v2y / l2) * r;
            d += ` L ${fmt(inX)} ${fmt(inY)} Q ${fmt(p1.x)} ${fmt(p1.y)} ${fmt(outX)} ${fmt(outY)}`;
        }
        const last = pts[pts.length - 1];
        return `${d} L ${fmt(last.x)} ${fmt(last.y)}`;
    }

    function __tmBuildWhiteboardOutlineRoundedPath(fromRect, toRect) {
        const from = (fromRect && typeof fromRect === 'object') ? fromRect : null;
        const to = (toRect && typeof toRect === 'object') ? toRect : null;
        if (!from || !to) return '';
        const fromX = Number(from.x) + Number(from.w) / 2;
        const fromY = Number(from.y) + Number(from.h);
        const toX = Number(to.x) + Number(to.w) / 2;
        const toY = Number(to.y);
        if (![fromX, fromY, toX, toY].every(Number.isFinite)) return '';
        if (Math.abs(fromX - toX) < 4) {
            return __tmWhiteboardOutlinePointsToRoundedPath([{ x: fromX, y: fromY }, { x: toX, y: toY }], 8);
        }
        const midY = (fromY + toY) / 2;
        return __tmWhiteboardOutlinePointsToRoundedPath([
            { x: fromX, y: fromY },
            { x: fromX, y: midY },
            { x: toX, y: midY },
            { x: toX, y: toY },
        ], 8);
    }

    function __tmBuildWhiteboardTaskOutlineModel(taskId, options = {}) {
        const id = String(taskId || '').trim();
        if (!id) return null;
        const opts = (options && typeof options === 'object') ? options : {};
        try {
            if (typeof __tmIsOptimisticTempTaskId === 'function' && __tmIsOptimisticTempTaskId(id)) return null;
        } catch (e) {}
        const location = typeof __tmResolveWhiteboardTaskLocation === 'function'
            ? __tmResolveWhiteboardTaskLocation(id, { scope: opts.scope })
            : null;
        if (!location) return null;
        const docId = String(location.docId || '').trim();
        if (!docId) return null;
        const outlineScope = String(location.scope || opts.scope || '').trim() || 'board';
        const isGlobalOutline = outlineScope === 'global' || __tmIsDocTabCustomGroupActiveId(outlineScope);
        const requestedMaxNodes = Number(opts.maxNodes);
        const maxNodes = Number.isFinite(requestedMaxNodes) && requestedMaxNodes > 0
            ? Math.max(4, Math.round(requestedMaxNodes))
            : Infinity;
        const allLinks = isGlobalOutline && typeof __tmGetWhiteboardGlobalTaskLinks === 'function'
            ? __tmGetWhiteboardGlobalTaskLinks(String(location.groupId || '').trim())
            : __tmGetAllTaskLinks({ docId, includeAuto: false });
        const globalOutlineTaskMap = isGlobalOutline ? __tmProjectGlobalWhiteboard(location.groupId).taskMap : null;

        const taskById = new Map();
        const resolveTaskDocId = (taskLike, tid, fallbackDocId = '') => {
            const key = String(tid || taskLike?.id || '').trim();
            return String(taskLike?.root_id || taskLike?.docId || __tmGetTaskDocIdById(key) || fallbackDocId || docId).trim() || docId;
        };
        const addTask = (tid, docIdHint = '') => {
            const key = String(tid || '').trim();
            if (!key) return null;
            if (taskById.has(key)) return taskById.get(key);
            const hint = isGlobalOutline ? String(docIdHint || '').trim() : docId;
            let taskLike = globalOutlineTaskMap?.get(key) || __tmGetWhiteboardOutlineTaskLike(key, hint);
            if (taskLike?.__tmGlobalFrozen || taskLike?.__tmGlobalRetained) taskLike = { ...taskLike, __tmWhiteboardSnapshot: true };
            if (!taskLike && isGlobalOutline) taskLike = __tmGetWhiteboardOutlineTaskLike(key, '');
            if (taskLike) taskById.set(key, taskLike);
            return taskLike;
        };
        const currentTaskLike = addTask(id, docId);
        if (!currentTaskLike) return null;
        const buildSingleNodeModel = () => {
            const padX = Math.max(6, Math.min(24, Number(opts.padX) || 10));
            const padY = Math.max(5, Math.min(18, Number(opts.padY) || 7));
            const availableWidth = Math.max(0, Math.round(Number(opts.availableWidth) || 0));
            const requestedNodeW = Number(opts.nodeWidth);
            const fitNodeW = availableWidth > 0 ? Math.max(164, availableWidth - padX * 2 - 22) : 0;
            const nodeW = Math.max(144, Math.min(460, Number.isFinite(requestedNodeW) ? requestedNodeW : (fitNodeW || 220)));
            const nodeH = Math.max(26, Math.min(40, Number(opts.nodeHeight) || 27));
            const contentW = Math.max(nodeW, availableWidth > 0 ? availableWidth - padX * 2 : 0);
            const width = Math.ceil(contentW + padX * 2);
            const height = Math.ceil(Math.max(80, nodeH + padY * 2));
            const nodeDocId = resolveTaskDocId(currentTaskLike, id, docId);
            const node = {
                id,
                docId: nodeDocId,
                title: __tmGetWhiteboardOutlineTaskTitle(currentTaskLike, id),
                done: __tmIsWhiteboardOutlineTaskDone(currentTaskLike),
                current: true,
                next: false,
                snapshot: currentTaskLike?.__tmWhiteboardSnapshot === true,
                x: padX + (contentW - nodeW) / 2,
                y: (height - nodeH) / 2,
                w: nodeW,
                h: nodeH,
            };
            return {
                taskId: id,
                docId,
                scope: outlineScope,
                location,
                width,
                height,
                nodeWidth: nodeW,
                nodeHeight: nodeH,
                nodes: [node],
                edges: [],
                stats: { total: 1, done: node.done ? 1 : 0, links: 0 },
                singleSequence: true,
                truncated: false,
            };
        };
        const links = [];
        const out = new Map();
        const reverse = new Map();
        const linkOrder = new Map();
        allLinks.forEach((link, index) => {
            const from = String(link?.from || '').trim();
            const to = String(link?.to || '').trim();
            if (!from || !to || from === to) return;
            const fromDocId = String(link?.fromDocId || __tmGetTaskDocIdById(from) || '').trim();
            const toDocId = String(link?.toDocId || __tmGetTaskDocIdById(to) || '').trim();
            const fromTask = addTask(from, fromDocId);
            const toTask = addTask(to, toDocId);
            if (!fromTask || !toTask) return;
            const normalized = {
                id: String(link?.id || `outline_${docId}_${from}_${to}_${index}`).trim(),
                from,
                to,
                docId: isGlobalOutline && typeof __tmGetWhiteboardGlobalCanvasDocId === 'function'
                    ? __tmGetWhiteboardGlobalCanvasDocId()
                    : docId,
                fromDocId: resolveTaskDocId(fromTask, from, fromDocId || docId),
                toDocId: resolveTaskDocId(toTask, to, toDocId || docId),
            };
            links.push(normalized);
            if (!out.has(from)) out.set(from, []);
            if (!reverse.has(to)) reverse.set(to, []);
            out.get(from).push(to);
            reverse.get(to).push(from);
            if (!linkOrder.has(from)) linkOrder.set(from, index);
            if (!linkOrder.has(to)) linkOrder.set(to, index + 0.25);
        });
        if (!links.length || !taskById.has(id)) return buildSingleNodeModel();

        const orderById = new Map();
        (Array.isArray(state.filteredTasks) ? state.filteredTasks : []).forEach((task, index) => {
            const tid = String(task?.id || '').trim();
            if (tid && !orderById.has(tid)) orderById.set(tid, index);
        });
        const taskOrder = (tid) => {
            const key = String(tid || '').trim();
            if (orderById.has(key)) return Number(orderById.get(key));
            if (linkOrder.has(key)) return 100000 + Number(linkOrder.get(key));
            const taskLike = taskById.get(key) || __tmGetWhiteboardOutlineTaskLike(key, isGlobalOutline ? '' : docId);
            const created = __tmTaskCreatedOrderValue(taskLike);
            return Number.isFinite(created) ? 200000 + created : 999999999;
        };
        const sortIds = (ids) => ids.sort((a, b) => {
            const av = taskOrder(a);
            const bv = taskOrder(b);
            if (av !== bv) return av - bv;
            return String(a || '').localeCompare(String(b || ''));
        });
        out.forEach((list) => sortIds(list));
        reverse.forEach((list) => sortIds(list));

        const component = __tmCollectWhiteboardOutlineConnectedComponent(id, out, reverse, { maxNodes });
        const nodeIdSet = new Set(component.ids);
        let truncated = !!component.truncated;
        if (nodeIdSet.size > maxNodes) {
            const ranked = Array.from(nodeIdSet).sort((a, b) => {
                if (a === id) return -1;
                if (b === id) return 1;
                const ad = Number(component.depth.get(a) ?? 9999);
                const bd = Number(component.depth.get(b) ?? 9999);
                if (ad !== bd) return ad - bd;
                return taskOrder(a) - taskOrder(b);
            });
            nodeIdSet.clear();
            ranked.slice(0, maxNodes).forEach((tid) => nodeIdSet.add(tid));
            nodeIdSet.add(id);
            truncated = true;
        }

        const relevantLinks = links.filter((link) => nodeIdSet.has(link.from) && nodeIdSet.has(link.to));
        if (!relevantLinks.length) return buildSingleNodeModel();
        const nodeIds = sortIds(Array.from(nodeIdSet).filter((tid) => taskById.has(tid)));
        if (!nodeIds.includes(id)) return null;

        const relevantOut = new Map(nodeIds.map((tid) => [tid, []]));
        const indegree = new Map(nodeIds.map((tid) => [tid, 0]));
        relevantLinks.forEach((link) => {
            if (!relevantOut.has(link.from)) relevantOut.set(link.from, []);
            relevantOut.get(link.from).push(link.to);
            indegree.set(link.to, (indegree.get(link.to) || 0) + 1);
        });
        relevantOut.forEach((list) => sortIds(list));

        const level = new Map();
        const indegreeWork = new Map(indegree);
        const roots = sortIds(nodeIds.filter((tid) => (indegreeWork.get(tid) || 0) === 0));
        const queue = roots.length ? roots.slice() : [id];
        queue.forEach((tid) => level.set(tid, 0));
        const processed = new Set();
        while (queue.length) {
            const cur = String(queue.shift() || '').trim();
            if (!cur || processed.has(cur)) continue;
            processed.add(cur);
            const nextLevel = (Number(level.get(cur)) || 0) + 1;
            (relevantOut.get(cur) || []).forEach((to) => {
                level.set(to, Math.max(Number(level.get(to) || 0), nextLevel));
                const n = (Number(indegreeWork.get(to)) || 0) - 1;
                indegreeWork.set(to, n);
                if (n <= 0 && !processed.has(to) && !queue.includes(to)) {
                    queue.push(to);
                    sortIds(queue);
                }
            });
        }
        nodeIds.filter((tid) => !level.has(tid)).forEach((tid) => {
            const incoming = relevantLinks.filter((link) => link.to === tid).map((link) => level.get(link.from)).filter((x) => Number.isFinite(Number(x)));
            const fallback = incoming.length ? (Math.max(...incoming.map(Number)) + 1) : (Number(level.get(id)) || 0);
            level.set(tid, fallback);
            truncated = true;
        });
        const minLevel = Math.min(...Array.from(level.values()).map((x) => Number(x) || 0));
        if (Number.isFinite(minLevel) && minLevel !== 0) {
            level.forEach((value, key) => level.set(key, (Number(value) || 0) - minLevel));
        }

        const padX = Math.max(6, Math.min(24, Number(opts.padX) || 10));
        const padY = Math.max(5, Math.min(18, Number(opts.padY) || 7));
        const layers = new Map();
        nodeIds.forEach((tid) => {
            const lv = Math.max(0, Math.round(Number(level.get(tid)) || 0));
            if (!layers.has(lv)) layers.set(lv, []);
            layers.get(lv).push(tid);
        });
        layers.forEach((list) => sortIds(list));
        const layerEntries = Array.from(layers.entries()).sort((a, b) => a[0] - b[0]);
        const maxLayerCount = Math.max(1, ...layerEntries.map(([, list]) => list.length));
        const singleSequence = maxLayerCount <= 1 && relevantLinks.length === Math.max(0, nodeIds.length - 1);
        const availableWidth = Math.max(0, Math.round(Number(opts.availableWidth) || 0));
        const requestedNodeW = Number(opts.nodeWidth);
        const singleFitNodeW = availableWidth > 0 ? Math.max(164, availableWidth - padX * 2 - 22) : 0;
        const wideNodeW = Math.max(144, Math.min(460, Number.isFinite(requestedNodeW) ? requestedNodeW : (singleFitNodeW || 240)));
        const compactNodeW = Math.max(96, Math.min(180, Number.isFinite(requestedNodeW) ? requestedNodeW : 144));
        const layerNodeWidth = (list) => (Array.isArray(list) && list.length > 1 ? compactNodeW : wideNodeW);
        const nodeH = Math.max(26, Math.min(40, Number(opts.nodeHeight) || 27));
        const colGap = Math.max(10, Math.min(40, Number(opts.colGap) || 16));
        const rowGap = Math.max(8, Math.min(44, Number(opts.rowGap) || 14));
        const layerWidths = layerEntries.map(([, list]) => {
            const rowNodeW = layerNodeWidth(list);
            return list.length * rowNodeW + Math.max(0, list.length - 1) * colGap;
        });
        const singleAvailableContentW = singleSequence && availableWidth > 0 ? Math.max(wideNodeW, availableWidth - padX * 2) : 0;
        const contentW = Math.max(wideNodeW, ...layerWidths, singleAvailableContentW);
        const width = Math.ceil(contentW + padX * 2);
        const height = Math.ceil(layerEntries.length * nodeH + Math.max(0, layerEntries.length - 1) * rowGap + padY * 2);
        const nodeModels = [];
        const nodeRectById = new Map();
        layerEntries.forEach(([, list], rowIndex) => {
            const rowNodeW = layerNodeWidth(list);
            const rowW = list.length * rowNodeW + Math.max(0, list.length - 1) * colGap;
            const startX = padX + (contentW - rowW) / 2;
            const y = padY + rowIndex * (nodeH + rowGap);
            list.forEach((tid, colIndex) => {
                const taskLike = taskById.get(tid);
                const x = startX + colIndex * (rowNodeW + colGap);
                const rect = { x, y, w: rowNodeW, h: nodeH };
                nodeRectById.set(tid, rect);
                nodeModels.push({
                    id: tid,
                    docId: resolveTaskDocId(taskLike, tid, docId),
                    title: __tmGetWhiteboardOutlineTaskTitle(taskLike, tid),
                    done: __tmIsWhiteboardOutlineTaskDone(taskLike),
                    current: tid === id,
                    next: (relevantLinks || []).some((link) => link.from === id && link.to === tid),
                    snapshot: taskLike?.__tmWhiteboardSnapshot === true,
                    ...rect,
                });
            });
        });
        const edgeModels = relevantLinks.map((link) => {
            const fromRect = nodeRectById.get(link.from);
            const toRect = nodeRectById.get(link.to);
            const d = __tmBuildWhiteboardOutlineRoundedPath(fromRect, toRect);
            return d ? { ...link, d } : null;
        }).filter(Boolean);
        const doneCount = nodeModels.filter((node) => node.done).length;
        return {
            taskId: id,
            docId,
            scope: outlineScope,
            location,
            width,
            height,
            nodeWidth: wideNodeW,
            compactNodeWidth: compactNodeW,
            nodeHeight: nodeH,
            nodes: nodeModels,
            edges: edgeModels,
            stats: { total: nodeModels.length, done: doneCount, links: edgeModels.length },
            singleSequence,
            truncated,
        };
    }

    function __tmGetDetachedChildrenMap() {
        const map0 = SettingsStore.data.whiteboardDetachedChildren;
        if (!map0 || typeof map0 !== 'object' || Array.isArray(map0)) return {};
        const next = {};
        let changed = false;
        Object.keys(map0).forEach((k) => {
            const id = String(k || '').trim();
            if (!id) {
                changed = true;
                return;
            }
            const v = map0[k];
            const taskPid = String(globalThis.__tmTaskBoundary?.getTask?.(id)?.parentTaskId || '').trim();
            const snapPid = String(__tmGetWhiteboardCardSnapshot(id)?.parentTaskId || '').trim();
            if (v && typeof v === 'object' && v.detached === true) {
                const parentTaskId = String(v.parentTaskId || taskPid || snapPid || '').trim();
                const normalized = { ...v, detached: true, parentTaskId };
                next[id] = normalized;
                if (String(v.parentTaskId || '').trim() !== parentTaskId) changed = true;
                return;
            }
            if (v === true) {
                next[id] = { detached: true, manual: true, updatedAt: String(Date.now()), parentTaskId: String(taskPid || snapPid || '').trim() };
                changed = true;
                return;
            }
            changed = true;
        });
        if (changed) {
            SettingsStore.data.whiteboardDetachedChildren = next;
            try { WhiteboardStore?.syncFromSettings?.(SettingsStore.data, 'normalize-detached-children'); } catch (e) {}
            try { SettingsStore.syncLocalFields?.(['whiteboardDetachedChildren']); } catch (e) {}
        }
        return changed ? next : map0;
    }

    function __tmIsWhiteboardChildDetached(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return false;
        const map = __tmGetDetachedChildrenMap();
        const item = map[id];
        return !!(item && typeof item === 'object' && item.detached === true);
    }

    function __tmResolveWhiteboardTaskParentId(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return '';
        const task = globalThis.__tmTaskBoundary?.getTask?.(id);
        const fromTask = String(task?.parentTaskId || '').trim();
        if (fromTask) return fromTask;
        const detachedMap = __tmGetDetachedChildrenMap();
        const detachedItem = detachedMap[id];
        const fromDetached = String(detachedItem?.parentTaskId || '').trim();
        if (fromDetached) return fromDetached;
        const snap = __tmGetWhiteboardCardSnapshot(id);
        return String(snap?.parentTaskId || '').trim();
    }

    function __tmIsTaskLinkEndpointSubtask(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return false;
        const task = globalThis.__tmTaskBoundary?.getTask?.(id);
        const level = Number(task?.level);
        if (Number.isFinite(level) && level > 0) return true;
        const explicitParentId = String(task?.parentTaskId || task?.parent_task_id || '').trim();
        if (explicitParentId) return true;
        return !!__tmResolveWhiteboardTaskParentId(id);
    }

    function __tmCommitWhiteboardDetachedChildren(changes, opts = {}) {
        const list = Array.isArray(changes) ? changes : [changes];
        const o = (opts && typeof opts === 'object') ? opts : {};
        const next = { ...__tmGetDetachedChildrenMap() };
        const changedTaskIds = new Set();
        const updatedAt = String(Date.now());
        list.forEach((change) => {
            const item = (change && typeof change === 'object') ? change : {};
            const id = String(item.id || item.taskId || '').trim();
            if (!id) return;
            if (item.detached === true) {
                const pid = String(item.parentTaskId || __tmResolveWhiteboardTaskParentId(id) || '').trim();
                const prev = next[id];
                if (prev?.detached === true && String(prev.parentTaskId || '').trim() === pid) return;
                next[id] = { detached: true, manual: true, updatedAt, parentTaskId: pid };
                changedTaskIds.add(id);
                return;
            }
            if (!Object.prototype.hasOwnProperty.call(next, id)) return;
            delete next[id];
            changedTaskIds.add(id);
        });
        if (!changedTaskIds.size) return 0;
        SettingsStore.data.whiteboardDetachedChildren = next;
        if (WhiteboardStore.loaded) {
            try {
                WhiteboardStore.data.detachedChildren = { ...next };
                WhiteboardStore.scheduleSave();
            } catch (e) {}
        }
        try { SettingsStore.syncLocalFields?.(['whiteboardDetachedChildren']); } catch (e) {}
        if (o.persist) {
            try { SettingsStore.save(); } catch (e) {}
        }
        return changedTaskIds.size;
    }

    function __tmSetWhiteboardChildDetached(taskId, detached, parentTaskId = '', opts = {}) {
        return __tmCommitWhiteboardDetachedChildren([{ taskId, detached: !!detached, parentTaskId }], opts);
    }

    function __tmWhiteboardCollectTaskTreeIds(rootId, opts = {}) {
        const id0 = String(rootId || '').trim();
        if (!id0) return [];
        const o = (opts && typeof opts === 'object') ? opts : {};
        const includeRoot = o.includeRoot !== false;
        const includeDetached = o.includeDetached === true;
        const includeSnapshotTree = o.includeSnapshotTree !== false;
        const snapMap = includeSnapshotTree ? __tmGetWhiteboardCardSnapshotMap() : {};
        const snapChildrenMap = new Map();
        if (includeSnapshotTree && snapMap && typeof snapMap === 'object') {
            Object.keys(snapMap).forEach((idRaw) => {
                const sid = String(idRaw || '').trim();
                if (!sid) return;
                const s = snapMap[sid];
                if (!s || typeof s !== 'object') return;
                const pid = String(s.parentTaskId || '').trim();
                if (!pid) return;
                if (!snapChildrenMap.has(pid)) snapChildrenMap.set(pid, []);
                snapChildrenMap.get(pid).push(sid);
            });
        }
        const out = [];
        const seen = new Set();
        const stack = [id0];
        while (stack.length) {
            const cur = String(stack.pop() || '').trim();
            if (!cur || seen.has(cur)) continue;
            seen.add(cur);
            if (includeRoot || cur !== id0) out.push(cur);
            const task = globalThis.__tmTaskBoundary?.getTask?.(cur);
            const kids = Array.isArray(task?.children) ? task.children : [];
            kids.forEach((k) => {
                const cid = String(k?.id || '').trim();
                if (!cid) return;
                if (!includeDetached && __tmIsWhiteboardChildDetached(cid)) return;
                stack.push(cid);
            });
            if (includeSnapshotTree) {
                const skids = snapChildrenMap.get(cur) || [];
                skids.forEach((sid) => {
                    const cid = String(sid || '').trim();
                    if (!cid) return;
                    if (!includeDetached && __tmIsWhiteboardChildDetached(cid)) return;
                    stack.push(cid);
                });
            }
        }
        return out;
    }

    function __tmFindWhiteboardCollapsedProxyTaskId(taskId, docId) {
        const id0 = String(taskId || '').trim();
        const did = String(docId || '').trim();
        if (!id0 || !did) return '';
        const collapsed = __tmKanbanGetCollapsedSet();
        const getParentId = (id) => {
            const tid = String(id || '').trim();
            if (!tid) return '';
            const t = globalThis.__tmTaskBoundary?.getTask?.(tid);
            if (t) return String(t?.parentTaskId || '').trim();
            const snap = __tmGetWhiteboardCardSnapshot(tid);
            return String(snap?.parentTaskId || '').trim();
        };
        let cur = id0;
        const seen = new Set();
        while (cur && !seen.has(cur)) {
            seen.add(cur);
            const parentId = getParentId(cur);
            if (!parentId) return '';
            if (__tmIsWhiteboardChildDetached(cur)) return '';
            if (collapsed.has(parentId) && __tmGetTaskDocIdById(parentId) === did) {
                return parentId;
            }
            cur = parentId;
        }
        return '';
    }

    function __tmGetWhiteboardAllTabsLayoutMode() {
        return __tmNormalizeWhiteboardAllTabsLayoutMode(SettingsStore.data.whiteboardAllTabsLayoutMode);
    }

    function __tmIsWhiteboardAggregateTab(activeDocId = state.activeDocId) {
        const id = String(activeDocId || 'all').trim() || 'all';
        return id === 'all' || __tmIsDocTabCustomGroupActiveId(id);
    }

    function __tmGetWhiteboardSingleDocId(activeDocId = state.activeDocId) {
        const id = String(activeDocId || '').trim();
        return id && !__tmIsWhiteboardAggregateTab(id) && !__tmIsOtherBlockTabId(id) ? id : '';
    }

    function __tmResolveWhiteboardScope(options = {}) {
        const activeDocId = String(options.activeDocId ?? state.activeDocId ?? 'all').trim() || 'all';
        const docGroupId = String(options.currentGroupId || SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const tabGroupId = __tmParseDocTabCustomGroupActiveId(activeDocId);
        const source = String(options.source || '__context');
        const tabGroupActive = !!tabGroupId && !!__tmFindDocTabCustomGroupById(tabGroupId, { currentGroupId: docGroupId });
        const useTabGroup = tabGroupActive && (source === 'tabGroup' || source === '__context');
        const docId = (source === 'document' || source === 'local' || source === '__context')
            ? __tmGetWhiteboardSingleDocId(activeDocId) : '';
        const documentSource = source === 'document' || source === 'local'
            || (source === '__context' && !__tmIsWhiteboardAggregateTab(activeDocId));
        const memberDocIds = options.resolveDocIds === false ? new Set() : (tabGroupActive && (useTabGroup || documentSource)
            ? __tmGetDocTabCustomGroupDocIdSet(tabGroupId, {
                currentGroupId: docGroupId,
                docs: options.docs || state.taskTree || [],
            })
            : __tmGetGlobalWhiteboardLoadedDocIdSet());
        return {
            kind: documentSource ? 'document' : (useTabGroup ? 'tabGroup' : 'docGroup'),
            docGroupId,
            tabGroupId: useTabGroup ? tabGroupId : '',
            docId,
            docIds: docId ? new Set([docId]) : (documentSource && __tmIsOtherBlockTabId(activeDocId) ? new Set() : memberDocIds),
            boardKey: documentSource ? '' : (useTabGroup ? __tmBuildDocTabCustomGroupActiveId(tabGroupId) : docGroupId),
        };
    }

    function __tmGetWhiteboardBackgroundScopeKey(scope = __tmResolveWhiteboardScope({ resolveDocIds: false })) {
        const id = scope.kind === 'document'
            ? (scope.docId || String(state.activeDocId || '').trim())
            : (scope.kind === 'tabGroup' ? scope.tabGroupId : scope.docGroupId);
        return id ? `${scope.kind}:${id}` : '';
    }

    function __tmGetWhiteboardBackground(scope) {
        const key = __tmGetWhiteboardBackgroundScopeKey(scope);
        return __tmNormalizeWhiteboardBackground(SettingsStore.data.whiteboardBackgroundByScope?.[key]);
    }

    function __tmGetWhiteboardActiveBoardKey() {
        return __tmResolveWhiteboardScope({ resolveDocIds: false }).boardKey || __tmGetWhiteboardGlobalBoardGroupId();
    }

    function __tmGetWhiteboardScopeLinks(scope, options = {}) {
        if (scope.boardKey) return __tmGetWhiteboardGlobalTaskLinks(scope.boardKey);
        return __tmGetAllTaskLinks({ includeAuto: options.includeAuto !== false, ...(scope.docId ? { docId: scope.docId } : {}) })
            .filter((link) => scope.docIds.has(String(link.docId || __tmGetTaskDocIdById(link.from) || '').trim()));
    }

    function __tmIsTaskInWhiteboardScope(task, scope) {
        const docId = String(task?.root_id || task?.docId || '').trim();
        return !!docId && (scope.docIds.has(docId) || (scope.boardKey && docId === __tmGetGlobalWhiteboardCollectionDocId()));
    }

    function __tmSetWhiteboardScopeLinks(scope, links, options = {}) {
        if (scope.boardKey) {
            if (scope.kind === 'tabGroup') {
                const existing = new Set(__tmGetWhiteboardScopeLinks(scope).map((link) => `${link.from}->${link.to}`));
                const invalid = links.some((link) => !existing.has(`${link.from}->${link.to}`) && (
                    !__tmIsTaskInWhiteboardScope(globalThis.__tmTaskBoundary?.getTask?.(link.from), scope)
                    || !__tmIsTaskInWhiteboardScope(globalThis.__tmTaskBoundary?.getTask?.(link.to), scope)
                ));
                if (invalid) throw new Error(__tmT("task.theConnectedTaskIsOutsideTheCurrentTabGroup"));
            }
            __tmSetWhiteboardGlobalTaskLinks(links, scope.boardKey, options);
            return;
        }
        __tmSetManualTaskLinks(links);
    }

    function __tmGetWhiteboardLinkSourceOptions(documentValue = 'document') {
        return [
            { value: documentValue, label: __tmT("task.perDocumentWhiteboards") },
            { value: 'global', label: __tmT("task.documentGroupGlobalWhiteboard") },
            { value: 'tabGroup', label: __tmT("task.tabGroupGlobalWhiteboard") },
        ];
    }

    function __tmIsWhiteboardAllTabsStreamMode() {
        return state.viewMode === 'whiteboard'
            && __tmIsWhiteboardAggregateTab()
            && __tmGetWhiteboardAllTabsLayoutMode() === 'stream';
    }

    function __tmRemoveWhiteboardScopes(keys) {
        if (!keys.length) return;
        const fields = [['whiteboardGlobalBoardsByGroup', 'globalBoardsByGroup'], ['whiteboardAllTabsDocOrderByGroup', 'allTabsDocOrderByGroup']];
        fields.forEach(([settingsKey, storeKey]) => {
            const map = { ...(SettingsStore.data[settingsKey] || {}) };
            keys.forEach((key) => { delete map[key]; });
            SettingsStore.data[settingsKey] = map;
            if (WhiteboardStore.loaded) WhiteboardStore.data[storeKey] = { ...map };
        });
        const backgrounds = { ...(SettingsStore.data.whiteboardBackgroundByScope || {}) };
        keys.forEach((key) => {
            const tabGroupId = __tmParseDocTabCustomGroupActiveId(key);
            delete backgrounds[tabGroupId ? `tabGroup:${tabGroupId}` : `docGroup:${key}`];
        });
        SettingsStore.data.whiteboardBackgroundByScope = backgrounds;
        try { globalThis.__tmGlobalWhiteboardTaskSource?.forgetGroups?.(keys); } catch (e) {}
        if (WhiteboardStore.loaded) WhiteboardStore.scheduleSave();
        try { SettingsStore.syncLocalFields?.([...fields.map(([key]) => key), 'whiteboardBackgroundByScope']); } catch (e) {}
    }

    function __tmGetWhiteboardAllTabsDocOrderByGroupMap() {
        const raw = SettingsStore.data.whiteboardAllTabsDocOrderByGroup;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        return raw;
    }

    function __tmGetWhiteboardAllTabsOrderedDocIds(groupId, docIds) {
        const gid = String(groupId || 'all').trim() || 'all';
        const baseIds = Array.isArray(docIds)
            ? docIds.map((id) => String(id || '').trim()).filter(Boolean)
            : [];
        if (baseIds.length <= 1) return baseIds;
        const stored = Array.isArray(__tmGetWhiteboardAllTabsDocOrderByGroupMap()[gid])
            ? __tmGetWhiteboardAllTabsDocOrderByGroupMap()[gid]
            : [];
        const allow = new Set(baseIds);
        const seen = new Set();
        const out = [];
        stored.forEach((id0) => {
            const id = String(id0 || '').trim();
            if (!id || seen.has(id) || !allow.has(id)) return;
            seen.add(id);
            out.push(id);
        });
        baseIds.forEach((id0) => {
            const id = String(id0 || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            out.push(id);
        });
        return out;
    }

    function __tmSetWhiteboardAllTabsDocOrder(groupId, docIds, opts = {}) {
        const gid = String(groupId || 'all').trim() || 'all';
        const ids = Array.from(new Set((Array.isArray(docIds) ? docIds : []).map((id) => String(id || '').trim()).filter(Boolean)));
        const o = (opts && typeof opts === 'object') ? opts : {};
        const next = { ...__tmGetWhiteboardAllTabsDocOrderByGroupMap() };
        if (ids.length > 0) next[gid] = ids;
        else delete next[gid];
        SettingsStore.data.whiteboardAllTabsDocOrderByGroup = next;
        if (WhiteboardStore.loaded) {
            try {
                WhiteboardStore.data.allTabsDocOrderByGroup = { ...next };
                WhiteboardStore.scheduleSave();
            } catch (e) {}
        }
        try { SettingsStore.syncLocalFields?.(['whiteboardAllTabsDocOrderByGroup']); } catch (e) {}
        if (o.persist) {
            try { SettingsStore.save(); } catch (e) {}
        }
    }

    function __tmGetWhiteboardGlobalBoardGroupId(groupId = '') {
        return String(groupId || SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
    }

    const __tmGlobalWhiteboardCollectionTaskCache = {
        docId: '',
        tasks: [],
        loadedAt: 0,
        promise: null,
        revision: 0,
        authoritative: false,
    };
    const __tmGlobalWhiteboardMoveRevisions = new Map();
    let __tmGlobalWhiteboardMoveRevisionSeq = 0;
    const __tmGlobalWhiteboardOptimisticMoves = new Map();
    const __tmGlobalWhiteboardConfirmedFrozenByGroup = new Map();

    function __tmSetGlobalWhiteboardConfirmedFrozen(groupId, taskId, frozen) {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const id = String(taskId || '').trim();
        if (!id) return false;
        const current = __tmGlobalWhiteboardConfirmedFrozenByGroup.get(gid) || new Set();
        if (frozen === true) {
            current.add(id);
            __tmGlobalWhiteboardConfirmedFrozenByGroup.set(gid, current);
            return true;
        }
        const changed = current.delete(id);
        if (current.size) __tmGlobalWhiteboardConfirmedFrozenByGroup.set(gid, current);
        else __tmGlobalWhiteboardConfirmedFrozenByGroup.delete(gid);
        return changed;
    }

    function __tmIsGlobalWhiteboardConfirmedFrozen(groupId, taskId) {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const id = String(taskId || '').trim();
        return !!id && (__tmGlobalWhiteboardConfirmedFrozenByGroup.get(gid)?.has(id) === true);
    }

    function __tmRememberGlobalWhiteboardOptimisticMove(mutation) {
        const taskId = String(mutation?.taskId || mutation?.snapshot?.taskId || mutation?.snapshot?.task?.id || '').trim();
        const root = mutation?.snapshot?.task;
        if (!taskId || !root || typeof root !== 'object') return false;
        const tasks = new Map();
        const walk = (task) => {
            const id = String(task?.id || '').trim();
            if (!id || tasks.has(id)) return;
            tasks.set(id, task);
            (Array.isArray(task?.children) ? task.children : []).forEach(walk);
        };
        walk(root);
        __tmGlobalWhiteboardOptimisticMoves.set(taskId, { taskId, tasks, at: Date.now() });
        return true;
    }

    function __tmForgetGlobalWhiteboardOptimisticMove(mutation) {
        const taskId = String(mutation?.taskId || mutation?.snapshot?.taskId || mutation?.snapshot?.task?.id || '').trim();
        if (!taskId) return false;
        if (__tmGlobalWhiteboardOptimisticMoves.delete(taskId)) return true;
        let removed = false;
        __tmGlobalWhiteboardOptimisticMoves.forEach((entry, rootId) => {
            if (!entry?.tasks?.has?.(taskId)) return;
            __tmGlobalWhiteboardOptimisticMoves.delete(rootId);
            removed = true;
        });
        return removed;
    }

    function __tmGetGlobalWhiteboardCollectionDocId() {
        const docId = String(SettingsStore?.data?.newTaskDocId || '').trim();
        return /^[0-9]+-[a-zA-Z0-9]+$/.test(docId) ? docId : '';
    }

    function __tmBuildGlobalWhiteboardLinkedTaskSnapshot(taskLike, previousSnapshot = null, docIdOverride = '') {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const prev = (previousSnapshot && typeof previousSnapshot === 'object') ? previousSnapshot : {};
        const id = String(task.id || prev.id || '').trim();
        const docId = String(docIdOverride || task.root_id || task.docId || prev.docId || '').trim();
        const content = String(task.content || task.raw_content || prev.content || '').trim();
        if (!id || !docId || !content) return null;
        const parentTaskId = Object.prototype.hasOwnProperty.call(task, 'parentTaskId')
            ? String(task.parentTaskId || '').trim()
            : (Object.prototype.hasOwnProperty.call(task, 'parent_task_id')
                ? String(task.parent_task_id || '').trim()
                : String(prev.parentTaskId || '').trim());
        const candidate = __tmNormalizeWhiteboardLinkedTaskSnapshotMap({
            [id]: {
                ...prev,
                ...task,
                id,
                docId,
                root_id: docId,
                content,
                parentTaskId,
                headingLevel: String(task.headingLevel || prev.headingLevel || SettingsStore?.data?.taskHeadingLevel || 'h2').trim() || 'h2',
                updatedAt: String(Date.now()),
            },
        })[id] || null;
        if (!candidate) return null;
        const comparable = (value) => {
            const out = { ...(value || {}) };
            delete out.updatedAt;
            return JSON.stringify(out);
        };
        return comparable(candidate) === comparable(prev) ? prev : candidate;
    }

    function __tmGetGlobalWhiteboardLoadedDocIdSet() {
        const ids = Array.isArray(state.__tmLoadedDocIdsForTasks) && state.__tmLoadedDocIdsForTasks.length
            ? state.__tmLoadedDocIdsForTasks
            : (Array.isArray(state.taskTree) ? state.taskTree.map((doc) => doc?.id) : []);
        return new Set(ids.map((id) => String(id || '').trim()).filter(Boolean));
    }

    function __tmScheduleGlobalWhiteboardRender(reason = 'global-whiteboard-source') {
        try {
            if (String(state.viewMode || '').trim() !== 'whiteboard') return;
            if (typeof __tmIsWhiteboardGlobalCanvasActive === 'function' && !__tmIsWhiteboardGlobalCanvasActive()) return;
            if (typeof __tmScheduleViewRefresh === 'function') {
                __tmScheduleViewRefresh({ mode: 'current', withFilters: false, reason });
                return;
            }
            render();
        } catch (e) {}
    }

    async function __tmEnsureGlobalWhiteboardCollectionTasks(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const docId = __tmGetGlobalWhiteboardCollectionDocId();
        if (!docId) return [];
        const cache = __tmGlobalWhiteboardCollectionTaskCache;
        const fresh = cache.docId === docId
            && Array.isArray(cache.tasks)
            && cache.loadedAt > 0
            && cache.authoritative === true
            && (Date.now() - cache.loadedAt) < 15000;
        if (fresh && opts.forceFresh !== true) return cache.tasks;
        if (cache.promise && cache.docId === docId) return await cache.promise;
        cache.docId = docId;
        const revision = Number(cache.revision) || 0;
        const request = Promise.resolve().then(async () => {
            const result = await API.getTasksByDocument(docId, 5000, {
                fullTree: true,
                forceFresh: opts.forceFresh === true,
                skipParentTaskJoin: false,
                skipDocJoin: true,
            });
            if (cache.docId !== docId || (Number(cache.revision) || 0) !== revision) return [];
            cache.tasks = (Array.isArray(result?.tasks) ? result.tasks : [])
                .filter((task) => String(task?.root_id || task?.docId || '').trim() === docId);
            cache.loadedAt = Date.now();
            cache.authoritative = true;
            return cache.tasks;
        }).catch(() => {
            if (cache.docId === docId && (Number(cache.revision) || 0) === revision) cache.authoritative = false;
            return Array.isArray(cache.tasks) ? cache.tasks : [];
        }).finally(() => {
            if (cache.promise === request) cache.promise = null;
        });
        cache.promise = request;
        const tasks = await request;
        if (opts.render !== false
            && cache.docId === docId
            && (Number(cache.revision) || 0) === revision
            && cache.authoritative === true) {
            __tmScheduleGlobalWhiteboardRender('global-collection-loaded');
        }
        return tasks;
    }

    function __tmInvalidateGlobalWhiteboardCollectionTasks(docIds = []) {
        const collectionDocId = __tmGetGlobalWhiteboardCollectionDocId();
        const ids = new Set((Array.isArray(docIds) ? docIds : [docIds]).map((id) => String(id || '').trim()).filter(Boolean));
        if (!collectionDocId || !ids.has(collectionDocId)) return false;
        __tmGlobalWhiteboardCollectionTaskCache.revision = (Number(__tmGlobalWhiteboardCollectionTaskCache.revision) || 0) + 1;
        __tmGlobalWhiteboardCollectionTaskCache.loadedAt = 0;
        __tmGlobalWhiteboardCollectionTaskCache.tasks = [];
        __tmGlobalWhiteboardCollectionTaskCache.promise = null;
        __tmGlobalWhiteboardCollectionTaskCache.authoritative = false;
        return true;
    }

    function __tmGetGlobalWhiteboardTaskSource(groupId = '') {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const collectionDocId = __tmGetGlobalWhiteboardCollectionDocId();
        const tabGroupId = __tmParseDocTabCustomGroupActiveId(gid);
        const tabGroup = tabGroupId ? __tmFindDocTabCustomGroupById(tabGroupId, { allScopes: true }) : null;
        const docGroupId = tabGroup ? __tmGetDocTabCustomGroupScopeId(tabGroup) : gid;
        const loadedDocIds = Array.from(__tmGetGlobalWhiteboardLoadedDocIdSet()).sort();
        const scope = __tmResolveWhiteboardScope({
            activeDocId: tabGroupId ? gid : 'all', currentGroupId: docGroupId,
            source: tabGroupId ? 'tabGroup' : 'global',
        });
        const loadedDocIdSet = new Set(loadedDocIds.filter((id) => !tabGroupId || (tabGroup && scope.docIds.has(id))));
        const authoritativeScope = (state.__tmGlobalWhiteboardAuthoritativeScope && typeof state.__tmGlobalWhiteboardAuthoritativeScope === 'object')
            ? state.__tmGlobalWhiteboardAuthoritativeScope
            : null;
        const authoritativeDocIds = Array.isArray(authoritativeScope?.docIds)
            ? authoritativeScope.docIds.map((id) => String(id || '').trim()).filter(Boolean).sort()
            : [];
        const groupScopeAuthoritative = authoritativeScope?.complete === true
            && String(authoritativeScope?.groupId || '').trim() === docGroupId
            && authoritativeDocIds.length === loadedDocIds.length
            && authoritativeDocIds.every((id, index) => id === loadedDocIds[index]);
        const taskMap = new Map();
        const push = (task) => {
            const id = String(task?.id || '').trim();
            const docId = String(task?.root_id || task?.docId || '').trim();
            if (!id || !docId) return;
            if (!loadedDocIdSet.has(docId) && docId !== collectionDocId) return;
            taskMap.set(id, task);
        };
        Object.values((state.flatTasks && typeof state.flatTasks === 'object') ? state.flatTasks : {}).forEach(push);
        if (collectionDocId && !loadedDocIdSet.has(collectionDocId)) {
            if (__tmGlobalWhiteboardCollectionTaskCache.docId === collectionDocId) {
                (Array.isArray(__tmGlobalWhiteboardCollectionTaskCache.tasks) ? __tmGlobalWhiteboardCollectionTaskCache.tasks : []).forEach((task) => {
                    push({ ...(task || {}), __tmGlobalCollectionOverlay: true });
                });
            }
            void __tmEnsureGlobalWhiteboardCollectionTasks({ render: true });
        }
        __tmGlobalWhiteboardOptimisticMoves.forEach((entry, rootId) => {
            if (!entry || (Date.now() - Number(entry.at || 0)) > 30000) {
                __tmGlobalWhiteboardOptimisticMoves.delete(rootId);
                return;
            }
            entry.tasks?.forEach?.((task) => push({ ...(task || {}), __tmGlobalOptimisticRetained: true }));
        });
        return {
            groupId: gid,
            collectionDocId,
            loadedDocIds: Array.from(loadedDocIdSet),
            tasks: Array.from(taskMap.values()),
            taskMap,
            authoritative: groupScopeAuthoritative
                && state.__tmCacheFirstPaintNeedsVerify !== true
                && (!collectionDocId || loadedDocIdSet.has(collectionDocId)
                    || (__tmGlobalWhiteboardCollectionTaskCache.docId === collectionDocId
                        && __tmGlobalWhiteboardCollectionTaskCache.loadedAt > 0
                        && __tmGlobalWhiteboardCollectionTaskCache.authoritative === true
                        && !__tmGlobalWhiteboardCollectionTaskCache.promise)),
        };
    }

    function __tmProjectGlobalWhiteboard(groupId = '', sourceInput = null) {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const board = __tmGetWhiteboardGlobalBoardState(gid);
        const source = sourceInput && typeof sourceInput === 'object'
            ? sourceInput
            : __tmGetGlobalWhiteboardTaskSource(gid);
        const liveMap = source.taskMap instanceof Map
            ? new Map(source.taskMap)
            : new Map((Array.isArray(source.tasks) ? source.tasks : []).map((task) => [String(task?.id || '').trim(), task]).filter(([id]) => !!id));
        const endpointIds = new Set();
        (Array.isArray(board.links) ? board.links : []).forEach((link) => {
            const from = String(link?.from || '').trim();
            const to = String(link?.to || '').trim();
            if (from) endpointIds.add(from);
            if (to) endpointIds.add(to);
        });
        const tasks = Array.from(liveMap.values());
        const frozenTaskIds = new Set();
        endpointIds.forEach((taskId) => {
            if (liveMap.has(taskId)) return;
            const snapshot = board.linkedTaskSnapshots?.[taskId];
            if (!snapshot || typeof snapshot !== 'object') return;
            const frozenConfirmed = source.authoritative === true || __tmIsGlobalWhiteboardConfirmedFrozen(gid, taskId);
            const historical = frozenConfirmed
                ? { ...snapshot, __tmGhost: true, __tmGlobalFrozen: true }
                : { ...snapshot, __tmGhost: true, __tmGlobalRetained: true };
            liveMap.set(taskId, historical);
            tasks.push(historical);
            if (frozenConfirmed) frozenTaskIds.add(taskId);
        });
        const absentUnlinkedPlacedTaskIds = Object.keys(board.placedTaskIds || {})
            .map((id) => String(id || '').trim())
            .filter((id) => id && board.placedTaskIds[id] && !liveMap.has(id) && !endpointIds.has(id));
        const orphanSnapshotTaskIds = Object.keys(board.linkedTaskSnapshots || {})
            .map((id) => String(id || '').trim())
            .filter((id) => id && !endpointIds.has(id));
        return {
            groupId: gid,
            board,
            collectionDocId: String(source.collectionDocId || '').trim(),
            tasks,
            taskMap: liveMap,
            frozenTaskIds,
            cleanupCandidates: { absentUnlinkedPlacedTaskIds, orphanSnapshotTaskIds },
            authoritative: source.authoritative === true,
        };
    }

    function __tmRemoveGlobalWhiteboardTaskLayout(boardInput, taskIds = []) {
        const board = __tmNormalizeWhiteboardGlobalBoardState(boardInput || {});
        const ids = new Set((Array.isArray(taskIds) ? taskIds : [taskIds]).map((id) => String(id || '').trim()).filter(Boolean));
        if (!ids.size) return board;
        const nodePos = { ...(board.nodePos || {}) };
        const placedTaskIds = { ...(board.placedTaskIds || {}) };
        const detachedChildren = { ...(board.detachedChildren || {}) };
        ids.forEach((id) => {
            delete nodePos[id];
            delete placedTaskIds[id];
            delete detachedChildren[id];
        });
        Object.keys(detachedChildren).forEach((id) => {
            if (ids.has(String(detachedChildren[id]?.parentTaskId || '').trim())) delete detachedChildren[id];
        });
        const frames = __tmNormalizeWhiteboardFrameArray(board.frames).map((frame) => ({
            ...frame,
            memberTaskIds: (Array.isArray(frame.memberTaskIds) ? frame.memberTaskIds : []).filter((id) => !ids.has(String(id || '').trim())),
        }));
        return __tmNormalizeWhiteboardGlobalBoardState({ ...board, nodePos, placedTaskIds, detachedChildren, frames });
    }

    function __tmEnsureGlobalWhiteboardFrozenEndpointLayout(boardInput, endpointTaskIds = [], taskLikeMapInput = null) {
        const board = __tmNormalizeWhiteboardGlobalBoardState(boardInput || {});
        const taskLikeMap = taskLikeMapInput instanceof Map ? taskLikeMapInput : new Map();
        const endpointIds = Array.from(new Set((Array.isArray(endpointTaskIds) ? endpointTaskIds : [endpointTaskIds])
            .map((id) => String(id || '').trim())
            .filter(Boolean)));
        if (!endpointIds.length) return board;
        const nodePos = { ...(board.nodePos || {}) };
        const placedTaskIds = { ...(board.placedTaskIds || {}) };
        let changed = false;
        endpointIds.forEach((taskId, index) => {
            if (placedTaskIds[taskId] && nodePos[taskId]) return;
            let task = taskLikeMap.get(taskId) || board.linkedTaskSnapshots?.[taskId] || null;
            let parentId = String(task?.parentTaskId || task?.parent_task_id || '').trim();
            const seen = new Set([taskId]);
            let anchor = null;
            while (parentId && !seen.has(parentId)) {
                seen.add(parentId);
                if (nodePos[parentId] && typeof nodePos[parentId] === 'object') {
                    anchor = nodePos[parentId];
                    break;
                }
                task = taskLikeMap.get(parentId) || board.linkedTaskSnapshots?.[parentId] || null;
                parentId = String(task?.parentTaskId || task?.parent_task_id || '').trim();
            }
            const snapshot = board.linkedTaskSnapshots?.[taskId] || taskLikeMap.get(taskId) || {};
            const docId = String(snapshot?.docId || snapshot?.root_id || anchor?.docId || '').trim();
            if (!anchor && !docId) return;
            const offset = index * 18;
            nodePos[taskId] = {
                docId,
                x: Math.round(Number(anchor?.x) || 24) + offset,
                y: Math.round(Number(anchor?.y) || 56) + offset,
                updatedAt: String(Date.now()),
            };
            placedTaskIds[taskId] = true;
            changed = true;
        });
        return changed
            ? __tmNormalizeWhiteboardGlobalBoardState({ ...board, nodePos, placedTaskIds })
            : board;
    }

    function __tmReconcileGlobalWhiteboard(groupId = '', options = {}) {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const opts = (options && typeof options === 'object') ? options : {};
        const projection = __tmProjectGlobalWhiteboard(gid, opts.source || null);
        let board = projection.board;
        const endpointIds = new Set();
        (Array.isArray(board.links) ? board.links : []).forEach((link) => {
            const from = String(link?.from || '').trim();
            const to = String(link?.to || '').trim();
            if (from) endpointIds.add(from);
            if (to) endpointIds.add(to);
        });
        const linkedTaskSnapshots = { ...(board.linkedTaskSnapshots || {}) };
        endpointIds.forEach((id) => {
            const live = projection.taskMap.get(id);
            if (!live || live.__tmGlobalFrozen || live.__tmGlobalRetained) return;
            __tmSetGlobalWhiteboardConfirmedFrozen(gid, id, false);
            const next = __tmBuildGlobalWhiteboardLinkedTaskSnapshot(live, linkedTaskSnapshots[id]);
            if (next) linkedTaskSnapshots[id] = next;
        });
        if (projection.authoritative === true) {
            projection.frozenTaskIds.forEach((id) => __tmSetGlobalWhiteboardConfirmedFrozen(gid, id, true));
        }
        projection.cleanupCandidates.orphanSnapshotTaskIds.forEach((id) => { delete linkedTaskSnapshots[id]; });
        projection.cleanupCandidates.orphanSnapshotTaskIds.forEach((id) => __tmSetGlobalWhiteboardConfirmedFrozen(gid, id, false));
        const links = (Array.isArray(board.links) ? board.links : []).map((link) => {
            const from = String(link?.from || '').trim();
            const to = String(link?.to || '').trim();
            const fromTask = projection.taskMap.get(from) || linkedTaskSnapshots[from] || null;
            const toTask = projection.taskMap.get(to) || linkedTaskSnapshots[to] || null;
            return {
                ...link,
                fromDocId: String(fromTask?.root_id || fromTask?.docId || link?.fromDocId || '').trim(),
                toDocId: String(toTask?.root_id || toTask?.docId || link?.toDocId || '').trim(),
            };
        });
        board = __tmNormalizeWhiteboardGlobalBoardState({ ...board, linkedTaskSnapshots, links });
        if (opts.authoritative === true && projection.authoritative === true) {
            board = __tmEnsureGlobalWhiteboardFrozenEndpointLayout(board, Array.from(projection.frozenTaskIds), projection.taskMap);
            board = __tmRemoveGlobalWhiteboardTaskLayout(board, projection.cleanupCandidates.absentUnlinkedPlacedTaskIds);
        }
        const before = JSON.stringify(projection.board);
        const after = JSON.stringify(board);
        if (before === after) return { changed: false, projection };
        __tmSetWhiteboardGlobalBoardState(gid, board, { keepEmpty: true, persist: opts.persist === true });
        return { changed: true, projection: __tmProjectGlobalWhiteboard(gid, opts.source || null) };
    }

    async function __tmResolveGlobalWhiteboardGroupDocIdSet(groupId = '') {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const tabGroupId = __tmParseDocTabCustomGroupActiveId(gid);
        if (tabGroupId) {
            const group = __tmFindDocTabCustomGroupById(tabGroupId, { allScopes: true });
            if (!group) return new Set();
            const parentGroupId = __tmGetDocTabCustomGroupScopeId(group);
            const parentDocIds = await __tmResolveGlobalWhiteboardGroupDocIdSet(parentGroupId);
            return __tmGetDocTabCustomGroupDocIdSet(tabGroupId, { currentGroupId: parentGroupId, docs: Array.from(parentDocIds) });
        }
        const currentGroupId = String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
        if (gid === currentGroupId) return __tmGetGlobalWhiteboardLoadedDocIdSet();
        try {
            const ids = await resolveDocIdsFromGroups({
                groupId: gid,
                includeQuickAddDoc: false,
                verifyCachedScope: true,
            });
            return new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean));
        } catch (e) {
            return new Set();
        }
    }

    function __tmCollectGlobalWhiteboardMovedTaskSnapshots(mutation) {
        const root = mutation?.snapshot?.task;
        const out = new Map();
        const walk = (task) => {
            const id = String(task?.id || '').trim();
            if (!id || out.has(id)) return;
            out.set(id, task);
            (Array.isArray(task?.children) ? task.children : []).forEach(walk);
        };
        if (root && typeof root === 'object') walk(root);
        const taskId = String(mutation?.taskId || '').trim();
        if (taskId && !out.has(taskId)) out.set(taskId, root || globalThis.__tmTaskBoundary?.getTask?.(taskId) || null);
        return out;
    }

    async function __tmReconcileGlobalWhiteboardsAfterCommittedMove(mutation) {
        if (String(mutation?.type || '').trim() !== 'moveTask' || String(mutation?.phase || '').trim() !== 'commit') return false;
        const previousDocId = String(mutation?.previousDocId || mutation?.snapshot?.docId || '').trim();
        const nextDocId = String(mutation?.nextDocId || mutation?.docId || mutation?.data?.targetDocId || '').trim();
        if (!previousDocId || !nextDocId || previousDocId === nextDocId) return false;
        __tmInvalidateGlobalWhiteboardCollectionTasks([previousDocId, nextDocId]);
        const movedSnapshots = __tmCollectGlobalWhiteboardMovedTaskSnapshots(mutation);
        const rawBoards = __tmGetWhiteboardGlobalBoardsByGroupMap();
        const movedTaskIds = new Set(Array.from(movedSnapshots.keys()));
        const groupIds = Object.keys(rawBoards || {}).filter((gid) => {
            const board = __tmNormalizeWhiteboardGlobalBoardState(rawBoards[gid]);
            if (Array.from(movedTaskIds).some((id) => board.placedTaskIds?.[id]
                || board.nodePos?.[id]
                || board.linkedTaskSnapshots?.[id])) return true;
            return (Array.isArray(board.links) ? board.links : []).some((link) => (
                movedTaskIds.has(String(link?.from || '').trim())
                || movedTaskIds.has(String(link?.to || '').trim())
            ));
        });
        if (!groupIds.length || !movedSnapshots.size) return false;
        const movedTaskId = String(mutation?.taskId || '').trim();
        const moveRevision = ++__tmGlobalWhiteboardMoveRevisionSeq;
        if (movedTaskId) __tmGlobalWhiteboardMoveRevisions.set(movedTaskId, moveRevision);
        const collectionDocId = __tmGetGlobalWhiteboardCollectionDocId();
        const scopeEntries = await Promise.all(groupIds.map(async (gid) => [gid, await __tmResolveGlobalWhiteboardGroupDocIdSet(gid)]));
        if (movedTaskId && (Number(__tmGlobalWhiteboardMoveRevisions.get(movedTaskId)) || 0) !== moveRevision) return false;
        let changed = false;
        scopeEntries.forEach(([gid, docIdSet]) => {
            const before = __tmNormalizeWhiteboardGlobalBoardState(rawBoards[gid]);
            let board = before;
            const endpointIds = new Set();
            (Array.isArray(board.links) ? board.links : []).forEach((link) => {
                const from = String(link?.from || '').trim();
                const to = String(link?.to || '').trim();
                if (from) endpointIds.add(from);
                if (to) endpointIds.add(to);
            });
            const previousMember = previousDocId === collectionDocId || docIdSet.has(previousDocId);
            const nextMember = nextDocId === collectionDocId || docIdSet.has(nextDocId);
            if (!previousMember && !nextMember) return;
            const linkedTaskSnapshots = { ...(board.linkedTaskSnapshots || {}) };
            const removeLayoutIds = [];
            const frozenEndpointIds = [];
            movedSnapshots.forEach((oldTask, taskId) => {
                if (previousMember && !nextMember) {
                    if (endpointIds.has(taskId)) {
                        const nextSnapshot = __tmBuildGlobalWhiteboardLinkedTaskSnapshot(oldTask, linkedTaskSnapshots[taskId], previousDocId);
                        if (nextSnapshot) linkedTaskSnapshots[taskId] = nextSnapshot;
                        frozenEndpointIds.push(taskId);
                        __tmSetGlobalWhiteboardConfirmedFrozen(gid, taskId, true);
                    } else if (board.placedTaskIds?.[taskId]) {
                        removeLayoutIds.push(taskId);
                        __tmSetGlobalWhiteboardConfirmedFrozen(gid, taskId, false);
                    }
                    return;
                }
                if (nextMember) {
                    __tmSetGlobalWhiteboardConfirmedFrozen(gid, taskId, false);
                    if (endpointIds.has(taskId)) {
                        const live = globalThis.__tmTaskBoundary?.getTask?.(taskId) || oldTask;
                        const nextSnapshot = __tmBuildGlobalWhiteboardLinkedTaskSnapshot(live, linkedTaskSnapshots[taskId], nextDocId);
                        if (nextSnapshot) linkedTaskSnapshots[taskId] = nextSnapshot;
                    }
                }
            });
            const endpointDocId = nextMember ? nextDocId : previousDocId;
            const links = (Array.isArray(board.links) ? board.links : []).map((link) => ({
                ...link,
                fromDocId: movedTaskIds.has(String(link?.from || '').trim()) ? endpointDocId : link?.fromDocId,
                toDocId: movedTaskIds.has(String(link?.to || '').trim()) ? endpointDocId : link?.toDocId,
            }));
            board = __tmNormalizeWhiteboardGlobalBoardState({ ...board, linkedTaskSnapshots, links });
            if (frozenEndpointIds.length) board = __tmEnsureGlobalWhiteboardFrozenEndpointLayout(board, frozenEndpointIds, movedSnapshots);
            if (removeLayoutIds.length) board = __tmRemoveGlobalWhiteboardTaskLayout(board, removeLayoutIds);
            if (JSON.stringify(before) === JSON.stringify(board)) return;
            __tmSetWhiteboardGlobalBoardState(gid, board, { keepEmpty: true });
            changed = true;
        });
        if (changed) {
            try { SettingsStore.save().catch(() => null); } catch (e) {}
            __tmScheduleGlobalWhiteboardRender('global-whiteboard-move-commit');
        }
        if (collectionDocId && (previousDocId === collectionDocId || nextDocId === collectionDocId)) {
            void __tmEnsureGlobalWhiteboardCollectionTasks({ forceFresh: true, render: true });
        }
        if (movedTaskId && (Number(__tmGlobalWhiteboardMoveRevisions.get(movedTaskId)) || 0) === moveRevision) {
            __tmGlobalWhiteboardMoveRevisions.delete(movedTaskId);
        }
        return changed;
    }

    async function __tmReconcileCurrentGlobalWhiteboardAuthoritative(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const collectionDocId = __tmGetGlobalWhiteboardCollectionDocId();
        const loadedDocIds = __tmGetGlobalWhiteboardLoadedDocIdSet();
        if (collectionDocId && !loadedDocIds.has(collectionDocId)) {
            await __tmEnsureGlobalWhiteboardCollectionTasks({ forceFresh: opts.forceFresh === true, render: false });
        }
        const groupId = __tmGetWhiteboardActiveBoardKey();
        const source = __tmGetGlobalWhiteboardTaskSource(groupId);
        const result = __tmReconcileGlobalWhiteboard(groupId, { source, authoritative: true });
        if (result.changed) {
            try { SettingsStore.save().catch(() => null); } catch (e) {}
        }
        return result;
    }

    if (globalThis.__tmGlobalWhiteboardMutationBridgeBound !== true) {
        globalThis.__tmGlobalWhiteboardMutationBridgeBound = true;
        try {
            globalThis.__tmTaskMutationBus?.subscribe?.((mutation) => {
                if (String(mutation?.type || '').trim() !== 'moveTask') return;
                const phase = String(mutation?.phase || '').trim();
                if (phase === 'optimistic') {
                    __tmRememberGlobalWhiteboardOptimisticMove(mutation);
                    return;
                }
                if (phase === 'rollback' || phase === 'failed') {
                    __tmForgetGlobalWhiteboardOptimisticMove(mutation);
                    return;
                }
                if (phase !== 'commit') return;
                Promise.resolve(__tmReconcileGlobalWhiteboardsAfterCommittedMove(mutation))
                    .catch(() => null)
                    .finally(() => __tmForgetGlobalWhiteboardOptimisticMove(mutation));
            });
        } catch (e) {
            globalThis.__tmGlobalWhiteboardMutationBridgeBound = false;
        }
    }

    globalThis.__tmGlobalWhiteboardTaskSource = {
        get: __tmGetGlobalWhiteboardTaskSource,
        project: __tmProjectGlobalWhiteboard,
        reconcile: __tmReconcileGlobalWhiteboard,
        reconcileAuthoritative: __tmReconcileCurrentGlobalWhiteboardAuthoritative,
        ensureCollectionTasks: __tmEnsureGlobalWhiteboardCollectionTasks,
        forgetGroups(groupIds = []) {
            (Array.isArray(groupIds) ? groupIds : [groupIds]).forEach((groupId) => {
                const gid = String(groupId || '').trim();
                if (gid) __tmGlobalWhiteboardConfirmedFrozenByGroup.delete(gid);
            });
        },
    };

    function __tmGetWhiteboardGlobalBoardsByGroupMap() {
        return __tmNormalizeWhiteboardGlobalBoardsByGroupMap(SettingsStore.data.whiteboardGlobalBoardsByGroup);
    }

    function __tmGetWhiteboardGlobalBoardState(groupId = '') {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const map = __tmGetWhiteboardGlobalBoardsByGroupMap();
        return __tmNormalizeWhiteboardGlobalBoardState(map[gid] || {});
    }

    function __tmSetWhiteboardGlobalBoardState(groupId, boardState, opts = {}) {
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const o = (opts && typeof opts === 'object') ? opts : {};
        const board = __tmNormalizeWhiteboardGlobalBoardState(boardState || {});
        const next = { ...__tmGetWhiteboardGlobalBoardsByGroupMap() };
        const hasContent = __tmIsPlainObjectWithKeys(board.nodePos)
            || __tmIsPlainObjectWithKeys(board.placedTaskIds)
            || __tmIsPlainObjectWithKeys(board.linkedTaskSnapshots)
            || __tmIsPlainObjectWithKeys(board.detachedChildren)
            || (Array.isArray(board.notes) && board.notes.length > 0)
            || (Array.isArray(board.drawings) && board.drawings.length > 0)
            || (Array.isArray(board.frames) && board.frames.length > 0)
            || (Array.isArray(board.links) && board.links.length > 0);
        if (hasContent || o.keepEmpty === true) next[gid] = board;
        else delete next[gid];
        SettingsStore.data.whiteboardGlobalBoardsByGroup = next;
        if (WhiteboardStore.loaded) {
            try {
                WhiteboardStore.data.globalBoardsByGroup = __tmNormalizeWhiteboardGlobalBoardsByGroupMap(next);
                WhiteboardStore.scheduleSave();
            } catch (e) {}
        }
        if (o.syncLocal !== false) {
            try { SettingsStore.syncLocalFields?.(['whiteboardGlobalBoardsByGroup']); } catch (e) {}
        }
        if (o.persist) {
            try { SettingsStore.save(); } catch (e) {}
        }
    }

    function __tmPatchWhiteboardGlobalBoardState(groupId, patch, opts = {}) {
        const current = __tmGetWhiteboardGlobalBoardState(groupId);
        const next = { ...current, ...((patch && typeof patch === 'object') ? patch : {}) };
        __tmSetWhiteboardGlobalBoardState(groupId, next, opts);
        return next;
    }

    function __tmGetWhiteboardGlobalCanvasDocId() {
        return '__tm_global_whiteboard__';
    }

    function __tmGetWhiteboardGlobalTaskLinks(groupId = '') {
        const board = __tmGetWhiteboardGlobalBoardState(groupId);
        const links = Array.isArray(board?.links) ? board.links : [];
        const out = [];
        const seen = new Set();
        links.forEach((link, index) => {
            const item = (link && typeof link === 'object') ? link : {};
            const from = String(item.from || '').trim();
            const to = String(item.to || '').trim();
            if (!from || !to || from === to) return;
            const key = `${from}->${to}`;
            if (seen.has(key)) return;
            seen.add(key);
            out.push({
                id: String(item.id || '').trim() || `global_link_${from}_${to}_${index}`,
                from,
                to,
                ...(String(item.fromAnchor || '').trim().toLowerCase() === 'bottom' ? { fromAnchor: 'bottom' } : {}),
                ...(String(item.toAnchor || '').trim().toLowerCase() === 'top' ? { toAnchor: 'top' } : {}),
                fromDocId: String(item.fromDocId || __tmGetTaskDocIdById(from) || '').trim(),
                toDocId: String(item.toDocId || __tmGetTaskDocIdById(to) || '').trim(),
                docId: __tmGetWhiteboardGlobalCanvasDocId(),
                createdAt: String(item.createdAt || '').trim() || String(Date.now()),
                manual: true,
                global: true,
            });
        });
        return out;
    }

    function __tmSetWhiteboardGlobalTaskLinks(nextLinks, groupId = '', opts = {}) {
        const list = Array.isArray(nextLinks) ? nextLinks : [];
        const o = (opts && typeof opts === 'object') ? opts : {};
        const normalized = [];
        const seen = new Set();
        list.forEach((link, index) => {
            const item = (link && typeof link === 'object') ? link : {};
            const from = String(item.from || '').trim();
            const to = String(item.to || '').trim();
            if (!from || !to || from === to) return;
            const key = `${from}->${to}`;
            if (seen.has(key)) return;
            seen.add(key);
            normalized.push({
                id: String(item.id || '').trim() || `global_link_${from}_${to}_${index}`,
                from,
                to,
                ...(String(item.fromAnchor || '').trim().toLowerCase() === 'bottom' ? { fromAnchor: 'bottom' } : {}),
                ...(String(item.toAnchor || '').trim().toLowerCase() === 'top' ? { toAnchor: 'top' } : {}),
                fromDocId: String(item.fromDocId || __tmGetTaskDocIdById(from) || '').trim(),
                toDocId: String(item.toDocId || __tmGetTaskDocIdById(to) || '').trim(),
                createdAt: String(item.createdAt || '').trim() || String(Date.now()),
            });
        });
        const gid = __tmGetWhiteboardGlobalBoardGroupId(groupId);
        const board = __tmGetWhiteboardGlobalBoardState(gid);
        const endpointIds = new Set();
        normalized.forEach((link) => {
            endpointIds.add(String(link.from || '').trim());
            endpointIds.add(String(link.to || '').trim());
        });
        const source = __tmGetGlobalWhiteboardTaskSource(gid);
        const linkedTaskSnapshots = { ...(board.linkedTaskSnapshots || {}) };
        endpointIds.forEach((id) => {
            const live = source.taskMap.get(id);
            if (!live) return;
            const next = __tmBuildGlobalWhiteboardLinkedTaskSnapshot(live, linkedTaskSnapshots[id]);
            if (next) linkedTaskSnapshots[id] = next;
        });
        const removedSnapshotIds = Object.keys(linkedTaskSnapshots).filter((id) => !endpointIds.has(id));
        removedSnapshotIds.forEach((id) => {
            delete linkedTaskSnapshots[id];
            __tmSetGlobalWhiteboardConfirmedFrozen(gid, id, false);
        });
        let nextBoard = __tmNormalizeWhiteboardGlobalBoardState({ ...board, links: normalized, linkedTaskSnapshots });
        const removedFrozenIds = removedSnapshotIds.filter((id) => !source.taskMap.has(id));
        if (removedFrozenIds.length) nextBoard = __tmRemoveGlobalWhiteboardTaskLayout(nextBoard, removedFrozenIds);
        __tmSetWhiteboardGlobalBoardState(gid, nextBoard, { keepEmpty: true, persist: o.persist });
    }

    function __tmGetWhiteboardFrameArray(opts = {}) {
        const o = (opts && typeof opts === 'object') ? opts : {};
        if (o.global === true || __tmIsWhiteboardGlobalCanvasActive()) {
            return __tmNormalizeWhiteboardFrameArray(__tmGetWhiteboardGlobalBoardState(o.groupId || __tmGetWhiteboardActiveBoardKey()).frames);
        }
        return __tmNormalizeWhiteboardFrameArray(SettingsStore?.data?.whiteboardFrames);
    }

    function __tmSaveWhiteboardFramesToStorage(frames, opts = {}) {
        const o = (opts && typeof opts === 'object') ? opts : {};
        const normalized = __tmNormalizeWhiteboardFrameArray(frames);
        if (o.global === true || __tmIsWhiteboardGlobalCanvasActive()) {
            __tmPatchWhiteboardGlobalBoardState(o.groupId || __tmGetWhiteboardActiveBoardKey(), { frames: normalized }, { keepEmpty: true, persist: o.persist });
            return normalized;
        }
        SettingsStore.data.whiteboardFrames = normalized;
        if (WhiteboardStore.loaded) {
            try {
                WhiteboardStore.data.frames = normalized;
                WhiteboardStore.scheduleSave();
            } catch (e) {}
        }
        try { SettingsStore.syncLocalFields?.(['whiteboardFrames']); } catch (e) {}
        if (o.persist) {
            try { SettingsStore.save(); } catch (e) {}
        }
        return normalized;
    }

    function __tmGetWhiteboardFrameById(frameId, opts = {}) {
        const id = String(frameId || '').trim();
        if (!id) return null;
        return __tmGetWhiteboardFrameArray(opts).find((frame) => String(frame?.id || '').trim() === id) || null;
    }

    function __tmClearWhiteboardAllTabsDocDragMarkers() {
        try {
            state.modal?.querySelectorAll?.('.tm-whiteboard-stream-doc--drag-before,.tm-whiteboard-stream-doc--drag-after,.tm-whiteboard-stream-doc--dragging')?.forEach?.((el) => {
                try { el.classList.remove('tm-whiteboard-stream-doc--drag-before', 'tm-whiteboard-stream-doc--drag-after', 'tm-whiteboard-stream-doc--dragging'); } catch (e) {}
            });
        } catch (e) {}
    }

    function __tmIsWhiteboardGlobalCanvasActive() {
        return state.viewMode === 'whiteboard'
            && __tmIsWhiteboardAggregateTab()
            && __tmGetWhiteboardAllTabsLayoutMode() === 'global';
    }

    function __tmGetWhiteboardView() {
        const rawGlobal = __tmIsWhiteboardGlobalCanvasActive()
            ? __tmGetWhiteboardGlobalBoardState(__tmGetWhiteboardActiveBoardKey()).view
            : null;
        const raw = (rawGlobal && typeof rawGlobal === 'object')
            ? rawGlobal
            : ((SettingsStore.data.whiteboardView && typeof SettingsStore.data.whiteboardView === 'object')
            ? SettingsStore.data.whiteboardView
            : {});
        const x = Number(raw.x);
        const y = Number(raw.y);
        const zoom = Number(raw.zoom);
        return {
            x: Number.isFinite(x) ? x : 64,
            y: Number.isFinite(y) ? y : 40,
            zoom: Number.isFinite(zoom) ? Math.max(0.35, Math.min(2.5, zoom)) : 1,
        };
    }

    function __tmSetWhiteboardView(patch, opts = {}) {
        const p = (patch && typeof patch === 'object') ? patch : {};
        const o = (opts && typeof opts === 'object') ? opts : {};
        const prev = __tmGetWhiteboardView();
        const x = Number.isFinite(Number(p.x)) ? Number(p.x) : prev.x;
        const y = Number.isFinite(Number(p.y)) ? Number(p.y) : prev.y;
        const zoom0 = Number.isFinite(Number(p.zoom)) ? Number(p.zoom) : prev.zoom;
        const zoom = Math.max(0.35, Math.min(2.5, zoom0));
        if (__tmIsWhiteboardGlobalCanvasActive()) {
            __tmPatchWhiteboardGlobalBoardState(__tmGetWhiteboardActiveBoardKey(), { view: { x, y, zoom } }, {
                keepEmpty: true,
                persist: o.persist,
                syncLocal: o.syncLocal,
            });
            return;
        }
        SettingsStore.data.whiteboardView = { x, y, zoom };
        if (o.syncLocal !== false) {
            try { SettingsStore.syncLocalFields?.(['whiteboardView']); } catch (e) {}
        }
        if (o.persist) {
            try { SettingsStore.save(); } catch (e) {}
        }
    }

    function __tmGetWhiteboardNodePosMap() {
        const raw = SettingsStore.data.whiteboardNodePos;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        return raw;
    }

    function __tmGetWhiteboardNodePos(taskId, docId) {
        const id = String(taskId || '').trim();
        const did = String(docId || '').trim();
        if (!id || !did) return null;
        const map = __tmGetWhiteboardNodePosMap();
        const item = map[id];
        if (!item || typeof item !== 'object') return null;
        if (String(item.docId || '').trim() !== did) return null;
        const x = Number(item.x);
        const y = Number(item.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        return { x, y, docId: did };
    }

    function __tmCommitWhiteboardPlacements(changes, opts = {}) {
        const list = Array.isArray(changes) ? changes : [changes];
        const o = (opts && typeof opts === 'object') ? opts : {};
        const nodePos = { ...__tmGetWhiteboardNodePosMap() };
        const placedTaskIds = { ...__tmGetWhiteboardPlacedTaskMap() };
        const updatedAt = String(Date.now());
        let nodePosChanged = false;
        let placedChanged = false;
        const changedTaskIds = new Set();
        list.forEach((change) => {
            const item = (change && typeof change === 'object') ? change : {};
            const id = String(item.id || item.taskId || '').trim();
            if (!id) return;
            const did = String(item.docId || '').trim();
            const xx = Number(item.x);
            const yy = Number(item.y);
            if (did && Number.isFinite(xx) && Number.isFinite(yy)) {
                const prev = nodePos[id];
                const manual = (typeof item.manual === 'boolean')
                    ? item.manual
                    : ((typeof o.manual === 'boolean') ? o.manual : !!(prev && typeof prev === 'object' && prev.manual === true));
                const x = Math.round(xx);
                const y = Math.round(yy);
                if (String(prev?.docId || '').trim() !== did
                    || Number(prev?.x) !== x
                    || Number(prev?.y) !== y
                    || (prev?.manual === true) !== manual) {
                    nodePos[id] = { docId: did, x, y, manual, updatedAt };
                    nodePosChanged = true;
                    changedTaskIds.add(id);
                }
            }
            if (typeof item.placed === 'boolean') {
                const wasPlaced = !!placedTaskIds[id];
                if (item.placed && !wasPlaced) {
                    placedTaskIds[id] = true;
                    placedChanged = true;
                    changedTaskIds.add(id);
                } else if (!item.placed && wasPlaced) {
                    delete placedTaskIds[id];
                    placedChanged = true;
                    changedTaskIds.add(id);
                }
            }
        });
        if (!nodePosChanged && !placedChanged) return 0;
        if (nodePosChanged) SettingsStore.data.whiteboardNodePos = nodePos;
        if (placedChanged) SettingsStore.data.whiteboardPlacedTaskIds = placedTaskIds;
        if (WhiteboardStore.loaded) {
            try {
                if (nodePosChanged) WhiteboardStore.data.nodePos = { ...nodePos };
                if (placedChanged) WhiteboardStore.data.placedTaskIds = { ...placedTaskIds };
                WhiteboardStore.scheduleSave();
            } catch (e) {}
        }
        const localFields = [];
        if (nodePosChanged) localFields.push('whiteboardNodePos');
        if (placedChanged) localFields.push('whiteboardPlacedTaskIds');
        try { SettingsStore.syncLocalFields?.(localFields); } catch (e) {}
        if (o.persist) {
            try { SettingsStore.save(); } catch (e) {}
        }
        return changedTaskIds.size;
    }

    function __tmSetWhiteboardNodePos(taskId, docId, x, y, opts = {}) {
        const o = (opts && typeof opts === 'object') ? opts : {};
        return __tmCommitWhiteboardPlacements([{ taskId, docId, x, y, manual: o.manual }], o);
    }

    function __tmGetWhiteboardPlacedTaskMap() {
        const raw = SettingsStore.data.whiteboardPlacedTaskIds;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        return raw;
    }

    function __tmIsWhiteboardTaskPlaced(taskId) {
        const id = String(taskId || '').trim();
        if (!id) return false;
        return !!__tmGetWhiteboardPlacedTaskMap()[id];
    }

    function __tmSetWhiteboardTaskPlaced(taskId, placed, opts = {}) {
        const o = (opts && typeof opts === 'object') ? opts : {};
        return __tmCommitWhiteboardPlacements([{ taskId, placed: !!placed }], o);
    }

    function __tmResolveWhiteboardTaskLocation(taskId, options = {}) {
        const id = String(taskId || '').trim();
        if (!id) return null;
        const opts = (options && typeof options === 'object') ? options : {};
        const requestedScope = String(opts.scope || '').trim();
        const requestedTabGroupId = __tmParseDocTabCustomGroupActiveId(requestedScope);
        const task = globalThis.__tmTaskBoundary?.getTask?.(id) || null;
        const snapshot = __tmGetWhiteboardCardSnapshot(id);
        if (!task && !snapshot) return null;
        const docId = String(task?.root_id || task?.docId || __tmGetTaskDocIdById(id) || snapshot?.docId || '').trim();
        if (!docId) return null;
        let globalLocation = undefined;
        const getGlobalLocation = () => {
            if (globalLocation !== undefined) return globalLocation;
            globalLocation = null;
            const groupId = String(opts.groupId || (requestedTabGroupId ? requestedScope : (requestedScope === 'global'
                ? __tmGetWhiteboardGlobalBoardGroupId() : __tmGetWhiteboardActiveBoardKey())));
            const globalScope = __tmIsDocTabCustomGroupActiveId(groupId) ? groupId : 'global';
            const board = __tmGetWhiteboardGlobalBoardState(groupId);
            const placedMap0 = (board?.placedTaskIds && typeof board.placedTaskIds === 'object') ? board.placedTaskIds : {};
            const detachedMap0 = (board?.detachedChildren && typeof board.detachedChildren === 'object') ? board.detachedChildren : {};
            if (!__tmIsPlainObjectWithKeys(placedMap0)) return globalLocation;
            const showDoneTasks0 = !!SettingsStore.data.whiteboardShowDone;
            const getTaskLike0 = (tid) => {
                const key = String(tid || '').trim();
                if (!key) return null;
                const live = globalThis.__tmTaskBoundary?.getTask?.(key);
                if (live && typeof live === 'object') return live;
                const snap = __tmGetWhiteboardCardSnapshot(key);
                if (!snap || typeof snap !== 'object') return null;
                return {
                    id: key,
                    root_id: String(snap.docId || '').trim(),
                    docId: String(snap.docId || '').trim(),
                    parentTaskId: String(snap.parentTaskId || '').trim(),
                    done: !!snap.done,
                };
            };
            const resolveParentId0 = (tid) => {
                const key = String(tid || '').trim();
                if (!key) return '';
                const liveParent = String(globalThis.__tmTaskBoundary?.getTask?.(key)?.parentTaskId || '').trim();
                if (liveParent) return liveParent;
                const detachedParent = String(detachedMap0?.[key]?.parentTaskId || '').trim();
                if (detachedParent) return detachedParent;
                return String(__tmGetWhiteboardCardSnapshot(key)?.parentTaskId || '').trim();
            };
            const path0 = [id];
            let cur0 = id;
            const seen0 = new Set();
            while (cur0 && !seen0.has(cur0)) {
                seen0.add(cur0);
                const parentId0 = resolveParentId0(cur0);
                if (!parentId0) break;
                const parentDocId0 = String(__tmGetTaskDocIdById(parentId0) || __tmGetWhiteboardCardSnapshot(parentId0)?.docId || '').trim();
                if (parentDocId0 && parentDocId0 !== docId) break;
                const detachedItem = detachedMap0?.[cur0];
                if (detachedItem && typeof detachedItem === 'object' && detachedItem.detached === true) break;
                path0.push(parentId0);
                cur0 = parentId0;
            }
            let rootPlacedIndex0 = -1;
            path0.forEach((tid, index) => {
                const key = String(tid || '').trim();
                if (placedMap0[key]) rootPlacedIndex0 = index;
            });
            if (rootPlacedIndex0 < 0) return globalLocation;
            const rootPlacedId0 = String(path0[rootPlacedIndex0] || '').trim();
            if (!rootPlacedId0) return globalLocation;
            const collapsed0 = __tmKanbanGetCollapsedSet();
            if (rootPlacedId0 === id) {
                globalLocation = { taskId: id, docId, targetTaskId: id, scope: globalScope, groupId };
                return globalLocation;
            }
            const renderPath0 = path0.slice(0, rootPlacedIndex0 + 1).reverse();
            let visibleTargetId0 = rootPlacedId0;
            let inheritedHideCompleted0 = false;
            for (let i = 1; i < renderPath0.length; i += 1) {
                const parentId0 = String(renderPath0[i - 1] || '').trim();
                const childId0 = String(renderPath0[i] || '').trim();
                if (!parentId0 || !childId0) break;
                if (collapsed0.has(parentId0)) {
                    globalLocation = { taskId: id, docId, targetTaskId: parentId0, scope: globalScope, groupId };
                    return globalLocation;
                }
                const parentTask0 = getTaskLike0(parentId0);
                const childTask0 = getTaskLike0(childId0);
                if (!parentTask0 || !childTask0 || (!showDoneTasks0 && !!childTask0?.done)) {
                    globalLocation = { taskId: id, docId, targetTaskId: visibleTargetId0, scope: globalScope, groupId };
                    return globalLocation;
                }
                let keepChild0 = true;
                try {
                    keepChild0 = __tmShouldKeepChildTaskVisible(parentTask0, childTask0, inheritedHideCompleted0);
                } catch (e) {
                    keepChild0 = !(inheritedHideCompleted0 || state.showCompletedTasks !== true) || !childTask0?.done;
                }
                if (!keepChild0) {
                    globalLocation = { taskId: id, docId, targetTaskId: visibleTargetId0, scope: globalScope, groupId };
                    return globalLocation;
                }
                visibleTargetId0 = childId0;
                try {
                    inheritedHideCompleted0 = __tmResolveHideCompletedDescendantsFlag(parentTask0, inheritedHideCompleted0);
                } catch (e) {
                    inheritedHideCompleted0 = inheritedHideCompleted0 || state.showCompletedTasks !== true;
                }
            }
            globalLocation = { taskId: id, docId, targetTaskId: id, scope: globalScope, groupId };
            return globalLocation;
        };
        if (requestedScope === 'global' || requestedTabGroupId) return getGlobalLocation();
        const preferGlobal = requestedScope !== 'board'
            && typeof __tmIsWhiteboardGlobalCanvasActive === 'function'
            && __tmIsWhiteboardGlobalCanvasActive();
        if (preferGlobal) {
            const loc = getGlobalLocation();
            if (loc) return loc;
        }
        const placedMap = __tmGetWhiteboardPlacedTaskMap();
        const showDoneTasks = !!SettingsStore.data.whiteboardShowDone;
        const filteredVisibleIds = new Set();
        (Array.isArray(state.filteredTasks) ? state.filteredTasks : []).forEach((item) => {
            const tid = String(item?.id || '').trim();
            if (!tid) return;
            const did = String(item?.root_id || item?.docId || __tmGetTaskDocIdById(tid) || '').trim();
            if (did !== docId) return;
            if (!showDoneTasks && __tmIsTaskCompletedForProjection(item)) return;
            filteredVisibleIds.add(tid);
        });
        const getTaskLike = (tid) => {
            const key = String(tid || '').trim();
            if (!key) return null;
            const live = globalThis.__tmTaskBoundary?.getTask?.(key);
            if (live && typeof live === 'object') return live;
            const snap = __tmGetWhiteboardCardSnapshot(key);
            if (!snap || typeof snap !== 'object') return null;
            return {
                id: key,
                root_id: String(snap.docId || '').trim(),
                docId: String(snap.docId || '').trim(),
                parentTaskId: String(snap.parentTaskId || '').trim(),
                done: !!snap.done,
            };
        };
        const isWhiteboardTaskVisible = (tid) => {
            const key = String(tid || '').trim();
            if (!key) return false;
            const item = getTaskLike(key);
            if (!item) return false;
            const did = String(item?.root_id || item?.docId || __tmGetTaskDocIdById(key) || '').trim();
            if (did !== docId) return false;
            if (placedMap[key]) return true;
            if (!showDoneTasks && __tmIsTaskCompletedForProjection(item)) return false;
            return filteredVisibleIds.has(key);
        };
        const path = [id];
        let cur = id;
        const seen = new Set();
        while (cur && !seen.has(cur)) {
            seen.add(cur);
            const parentId = __tmResolveWhiteboardTaskParentId(cur);
            if (!parentId) break;
            const parentDocId = String(__tmGetTaskDocIdById(parentId) || __tmGetWhiteboardCardSnapshot(parentId)?.docId || '').trim();
            if (parentDocId && parentDocId !== docId) break;
            if (__tmIsWhiteboardChildDetached(cur)) break;
            path.push(parentId);
            cur = parentId;
        }
        let rootPlacedIndex = -1;
        path.forEach((tid, index) => {
            const key = String(tid || '').trim();
            if (placedMap[key] && isWhiteboardTaskVisible(key)) rootPlacedIndex = index;
        });
        if (rootPlacedIndex < 0) {
            if (requestedScope === 'board') return null;
            const global = getGlobalLocation();
            if (global) return global;
            for (const group of __tmGetDocTabCustomGroupsForDocGroup()) {
                const location = __tmResolveWhiteboardTaskLocation(id, { scope: __tmBuildDocTabCustomGroupActiveId(group.id) });
                if (location) return location;
            }
            return null;
        }
        const rootPlacedId = String(path[rootPlacedIndex] || '').trim();
        if (rootPlacedId === id) return { taskId: id, docId, targetTaskId: id };
        const collapsed = __tmKanbanGetCollapsedSet();
        const renderPath = path.slice(0, rootPlacedIndex + 1).reverse();
        let visibleTargetId = rootPlacedId;
        let inheritedHideCompleted = false;
        for (let i = 1; i < renderPath.length; i += 1) {
            const parentId = String(renderPath[i - 1] || '').trim();
            const childId = String(renderPath[i] || '').trim();
            if (!parentId || !childId) return null;
            if (collapsed.has(parentId)) return { taskId: id, docId, targetTaskId: parentId };
            const parentTask = getTaskLike(parentId);
            const childTask = getTaskLike(childId);
            if (!parentTask || !childTask || !isWhiteboardTaskVisible(childId)) {
                return { taskId: id, docId, targetTaskId: visibleTargetId };
            }
            let keepChild = true;
            try {
                keepChild = __tmShouldKeepChildTaskVisible(parentTask, childTask, inheritedHideCompleted);
            } catch (e) {
                keepChild = !(inheritedHideCompleted || state.showCompletedTasks !== true) || !childTask?.done;
            }
            if (!keepChild) return { taskId: id, docId, targetTaskId: visibleTargetId };
            visibleTargetId = childId;
            try {
                inheritedHideCompleted = __tmResolveHideCompletedDescendantsFlag(parentTask, inheritedHideCompleted);
            } catch (e) {
                inheritedHideCompleted = inheritedHideCompleted || state.showCompletedTasks !== true;
            }
        }
        return { taskId: id, docId, targetTaskId: id };
    }

    function __tmRemapWhiteboardTaskId(oldId, newId, opts = {}) {
        const from = String(oldId || '').trim();
        const to = String(newId || '').trim();
        if (!from || !to || from === to) return false;
        const o = (opts && typeof opts === 'object') ? opts : {};
        let changed = false;
        try {
            const pos = { ...__tmGetWhiteboardNodePosMap() };
            if (pos[from] && typeof pos[from] === 'object') {
                pos[to] = {
                    ...(pos[to] && typeof pos[to] === 'object' ? pos[to] : {}),
                    ...pos[from],
                    updatedAt: String(Date.now()),
                };
                delete pos[from];
                SettingsStore.data.whiteboardNodePos = pos;
                changed = true;
            }
        } catch (e) {}
        try {
            const placed = { ...__tmGetWhiteboardPlacedTaskMap() };
            if (Object.prototype.hasOwnProperty.call(placed, from)) {
                placed[to] = placed[from];
                delete placed[from];
                SettingsStore.data.whiteboardPlacedTaskIds = placed;
                changed = true;
            }
        } catch (e) {}
        try {
            const cards = (WhiteboardStore?.data?.cards && typeof WhiteboardStore.data.cards === 'object' && !Array.isArray(WhiteboardStore.data.cards))
                ? { ...WhiteboardStore.data.cards }
                : null;
            if (cards && cards[from] && typeof cards[from] === 'object') {
                cards[to] = {
                    ...(cards[to] && typeof cards[to] === 'object' ? cards[to] : {}),
                    ...cards[from],
                    id: to,
                    taskId: to,
                    updatedAt: String(Date.now()),
                };
                delete cards[from];
                WhiteboardStore.data.cards = cards;
                try { __tmClearWhiteboardCardSnapshotCache(); } catch (e2) {}
                try { WhiteboardStore.scheduleSave(); } catch (e2) {}
                changed = true;
            }
        } catch (e) {}
        try {
            const remapLinkTaskIds = (links) => {
                if (!Array.isArray(links)) return links;
                let linkChanged = false;
                const next = links.map((link) => {
                    const item = (link && typeof link === 'object') ? link : {};
                    let nextLink = link;
                    if (String(item.from || '').trim() === from || String(item.to || '').trim() === from) {
                        nextLink = {
                            ...item,
                            from: String(item.from || '').trim() === from ? to : item.from,
                            to: String(item.to || '').trim() === from ? to : item.to,
                            updatedAt: String(Date.now()),
                        };
                        linkChanged = true;
                    }
                    return nextLink;
                });
                return linkChanged ? next : links;
            };
            const nextLinks = remapLinkTaskIds(SettingsStore.data.whiteboardLinks);
            if (nextLinks !== SettingsStore.data.whiteboardLinks) {
                SettingsStore.data.whiteboardLinks = nextLinks;
                changed = true;
            }
            if (WhiteboardStore?.data && Array.isArray(WhiteboardStore.data.links)) {
                const nextStoreLinks = remapLinkTaskIds(WhiteboardStore.data.links);
                if (nextStoreLinks !== WhiteboardStore.data.links) {
                    WhiteboardStore.data.links = nextStoreLinks;
                    try { WhiteboardStore.scheduleSave(); } catch (e2) {}
                    changed = true;
                }
            }
        } catch (e) {}
        try {
            const remapFrameTaskIds = (frames) => {
                let frameChanged = false;
                const nextFrames = __tmNormalizeWhiteboardFrameArray(frames).map((frame) => {
                    const ids = Array.isArray(frame.memberTaskIds) ? frame.memberTaskIds : [];
                    if (!ids.some((id) => String(id || '').trim() === from)) return frame;
                    frameChanged = true;
                    return {
                        ...frame,
                        memberTaskIds: Array.from(new Set(ids.map((id) => String(id || '').trim() === from ? to : id))).filter(Boolean),
                        updatedAt: String(Date.now()),
                    };
                });
                return frameChanged ? nextFrames : frames;
            };
            const remapGlobalBoardTaskIds = (board) => {
                const base = __tmNormalizeWhiteboardGlobalBoardState(board);
                let boardChanged = false;
                const nextBoard = { ...base };
                const nodePos = (base.nodePos && typeof base.nodePos === 'object') ? { ...base.nodePos } : {};
                if (nodePos[from] && typeof nodePos[from] === 'object') {
                    nodePos[to] = {
                        ...(nodePos[to] && typeof nodePos[to] === 'object' ? nodePos[to] : {}),
                        ...nodePos[from],
                        updatedAt: String(Date.now()),
                    };
                    delete nodePos[from];
                    nextBoard.nodePos = nodePos;
                    boardChanged = true;
                }
                const placed = (base.placedTaskIds && typeof base.placedTaskIds === 'object') ? { ...base.placedTaskIds } : {};
                if (Object.prototype.hasOwnProperty.call(placed, from)) {
                    placed[to] = placed[from];
                    delete placed[from];
                    nextBoard.placedTaskIds = placed;
                    boardChanged = true;
                }
                const detached = (base.detachedChildren && typeof base.detachedChildren === 'object') ? { ...base.detachedChildren } : {};
                if (detached[from] && typeof detached[from] === 'object') {
                    detached[to] = {
                        ...detached[from],
                        parentTaskId: String(detached[from]?.parentTaskId || '').trim() === from ? to : detached[from].parentTaskId,
                        updatedAt: String(Date.now()),
                    };
                    delete detached[from];
                    nextBoard.detachedChildren = detached;
                    boardChanged = true;
                }
                Object.keys(detached).forEach((key) => {
                    const item = detached[key];
                    if (item && typeof item === 'object' && String(item.parentTaskId || '').trim() === from) {
                        detached[key] = { ...item, parentTaskId: to, updatedAt: String(Date.now()) };
                        nextBoard.detachedChildren = detached;
                        boardChanged = true;
                    }
                });
                const linkedTaskSnapshots = (base.linkedTaskSnapshots && typeof base.linkedTaskSnapshots === 'object')
                    ? { ...base.linkedTaskSnapshots }
                    : {};
                if (linkedTaskSnapshots[from] && typeof linkedTaskSnapshots[from] === 'object') {
                    linkedTaskSnapshots[to] = {
                        ...linkedTaskSnapshots[from],
                        id: to,
                        updatedAt: String(Date.now()),
                    };
                    delete linkedTaskSnapshots[from];
                    nextBoard.linkedTaskSnapshots = linkedTaskSnapshots;
                    boardChanged = true;
                }
                Object.keys(linkedTaskSnapshots).forEach((taskId) => {
                    const snapshot = linkedTaskSnapshots[taskId];
                    if (!snapshot || typeof snapshot !== 'object') return;
                    if (String(snapshot.parentTaskId || '').trim() !== from) return;
                    linkedTaskSnapshots[taskId] = {
                        ...snapshot,
                        parentTaskId: to,
                        updatedAt: String(Date.now()),
                    };
                    nextBoard.linkedTaskSnapshots = linkedTaskSnapshots;
                    boardChanged = true;
                });
                if (Array.isArray(base.links)) {
                    const nextLinks = base.links.map((link) => {
                        const item = (link && typeof link === 'object') ? link : {};
                        if (String(item.from || '').trim() !== from && String(item.to || '').trim() !== from) return link;
                        boardChanged = true;
                        return {
                            ...item,
                            from: String(item.from || '').trim() === from ? to : item.from,
                            to: String(item.to || '').trim() === from ? to : item.to,
                            fromDocId: String(item.from || '').trim() === from ? (__tmGetTaskDocIdById(to) || item.fromDocId || '') : item.fromDocId,
                            toDocId: String(item.to || '').trim() === from ? (__tmGetTaskDocIdById(to) || item.toDocId || '') : item.toDocId,
                        };
                    });
                    if (boardChanged) nextBoard.links = nextLinks;
                }
                const nextFrames = remapFrameTaskIds(base.frames);
                if (nextFrames !== base.frames) {
                    nextBoard.frames = nextFrames;
                    boardChanged = true;
                }
                return boardChanged ? __tmNormalizeWhiteboardGlobalBoardState(nextBoard) : board;
            };
            const nextFrames = remapFrameTaskIds(SettingsStore.data.whiteboardFrames);
            if (nextFrames !== SettingsStore.data.whiteboardFrames) {
                SettingsStore.data.whiteboardFrames = nextFrames;
                changed = true;
            }
            const rawBoards = __tmGetWhiteboardGlobalBoardsByGroupMap();
            let boardsChanged = false;
            const nextBoards = { ...rawBoards };
            Object.keys(rawBoards || {}).forEach((gid) => {
                const board = __tmNormalizeWhiteboardGlobalBoardState(rawBoards[gid]);
                const nextBoard = remapGlobalBoardTaskIds(board);
                if (nextBoard !== board) {
                    nextBoards[gid] = nextBoard;
                    boardsChanged = true;
                }
            });
            if (boardsChanged) {
                SettingsStore.data.whiteboardGlobalBoardsByGroup = nextBoards;
                changed = true;
            }
            __tmGlobalWhiteboardConfirmedFrozenByGroup.forEach((taskIds, gid) => {
                if (!(taskIds instanceof Set) || !taskIds.has(from)) return;
                taskIds.delete(from);
                taskIds.add(to);
                __tmGlobalWhiteboardConfirmedFrozenByGroup.set(gid, taskIds);
            });
        } catch (e) {}
        try {
            if (String(state.whiteboardSelectedTaskId || '').trim() === from) {
                state.whiteboardSelectedTaskId = to;
                changed = true;
            }
            if (String(state.whiteboardLinkFromTaskId || '').trim() === from) {
                state.whiteboardLinkFromTaskId = to;
                changed = true;
            }
            if (String(state.whiteboardLinkHoverTaskId || '').trim() === from) {
                state.whiteboardLinkHoverTaskId = to;
                changed = true;
            }
            const remapList = (list) => {
                if (!Array.isArray(list)) return list;
                let listChanged = false;
                const next = list.map((id) => {
                    const value = String(id || '').trim();
                    if (value === from) {
                        listChanged = true;
                        return to;
                    }
                    return id;
                });
                return listChanged ? Array.from(new Set(next)) : list;
            };
            const nextMulti = remapList(state.whiteboardMultiSelectedTaskIds);
            if (nextMulti !== state.whiteboardMultiSelectedTaskIds) {
                state.whiteboardMultiSelectedTaskIds = nextMulti;
                changed = true;
            }
            const nextPool = remapList(state.whiteboardPoolSelectedTaskIds);
            if (nextPool !== state.whiteboardPoolSelectedTaskIds) {
                state.whiteboardPoolSelectedTaskIds = nextPool;
                changed = true;
            }
        } catch (e) {}
        if (changed) {
            try { WhiteboardStore?.syncFromSettings?.(SettingsStore.data, 'remap-task-id'); } catch (e) {}
            try { SettingsStore.syncToLocal(); } catch (e) {}
            if (o.persist !== false) {
                try { SettingsStore.save(); } catch (e) {}
            }
        }
        return changed;
    }

    function __tmGetWhiteboardDocFrameSizeMap() {
        const raw = SettingsStore.data.whiteboardDocFrameSize;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        return raw;
    }

    function __tmGetWhiteboardDocFrameSize(docId) {
        const id = String(docId || '').trim();
        if (!id) return null;
        const map = __tmGetWhiteboardDocFrameSizeMap();
        const item = map[id];
        if (!item || typeof item !== 'object') return null;
        const w = Number(item.w);
        const h = Number(item.h);
        if (!Number.isFinite(w) || !Number.isFinite(h)) return null;
        return { w: Math.max(520, Math.round(w)), h: Math.max(220, Math.round(h)) };
    }

    function __tmSetWhiteboardDocFrameSize(docId, w, h, opts = {}) {
        const id = String(docId || '').trim();
        if (!id) return;
        const ww = Number(w);
        const hh = Number(h);
        if (!Number.isFinite(ww) || !Number.isFinite(hh)) return;
        const o = (opts && typeof opts === 'object') ? opts : {};
        const next = { ...__tmGetWhiteboardDocFrameSizeMap() };
        next[id] = { w: Math.max(520, Math.round(ww)), h: Math.max(220, Math.round(hh)), updatedAt: String(Date.now()) };
        SettingsStore.data.whiteboardDocFrameSize = next;
        if (WhiteboardStore.loaded) {
            try {
                WhiteboardStore.data.docFrameSize = { ...next };
                WhiteboardStore.scheduleSave();
            } catch (e) {}
        }
        try { SettingsStore.syncLocalFields?.(['whiteboardDocFrameSize']); } catch (e) {}
        if (o.persist) {
            try { SettingsStore.save(); } catch (e) {}
        }
    }

    function __tmGetPriorityGroupDeltaMap(config = null) {
        const cfg = (config && typeof config === 'object')
            ? config
            : ((SettingsStore.data.priorityScoreConfig && typeof SettingsStore.data.priorityScoreConfig === 'object')
                ? SettingsStore.data.priorityScoreConfig
                : {});
        const raw = (cfg.groupDeltas && typeof cfg.groupDeltas === 'object') ? cfg.groupDeltas : {};
        const out = {};
        Object.entries(raw).forEach(([groupId, delta]) => {
            const gid = String(groupId || '').trim();
            if (!gid) return;
            const n = Number(delta);
            out[gid] = Number.isFinite(n) ? n : 0;
        });
        return out;
    }

    function __tmBuildPriorityGroupDeltaDocsMapCacheKey(config = null) {
        const groupDeltaMap = __tmGetPriorityGroupDeltaMap(config);
        const groupIds = Object.keys(groupDeltaMap).sort();
        if (!groupIds.length) return '';
        const groupMap = new Map(
            (Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [])
                .map((group) => [String(group?.id || '').trim(), group])
                .filter(([gid]) => !!gid)
        );
        return groupIds.map((gid) => {
            const group = groupMap.get(gid);
            if (!group) return `${gid}:missing`;
            const entries = __tmGetGroupSourceEntries(group).map((entry) => {
                const entryId = String(entry?.id || '').trim();
                if (!entryId) return '';
                return `${entryId}${String(entry?.kind || 'doc').trim() === 'notebook' ? '#nb' : (entry?.recursive ? '*' : '')}`;
            }).filter(Boolean);
            return `${gid}:${entries.join(',')}`;
        }).join('|');
    }

    async function __tmWarmPriorityGroupDeltaDocsMap(config = null) {
        const key = __tmBuildPriorityGroupDeltaDocsMapCacheKey(config);
        if (!key) {
            window.__tmPriorityGroupDeltaDocsMapCache = { key: '', map: new Map() };
            return window.__tmPriorityGroupDeltaDocsMapCache.map;
        }
        const cached = window.__tmPriorityGroupDeltaDocsMapCache;
        if (cached && cached.key === key && cached.map instanceof Map) return cached.map;

        const groupDeltaMap = __tmGetPriorityGroupDeltaMap(config);
        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        const groupsById = new Map(groups.map((group) => [String(group?.id || '').trim(), group]).filter(([gid]) => !!gid));
        const map = new Map();
        for (const gid of Object.keys(groupDeltaMap)) {
            const group = groupsById.get(String(gid || '').trim());
            if (!group) continue;
            const entries = __tmGetGroupSourceEntries(group);
            for (const entry of entries) {
                await __tmExpandSourceEntryDocIds(entry, (docId0) => {
                    const docId = String(docId0 || '').trim();
                    if (!docId) return;
                    const list = Array.isArray(map.get(docId)) ? map.get(docId) : [];
                    if (!list.includes(gid)) list.push(gid);
                    map.set(docId, list);
                });
            }
        }
        window.__tmPriorityGroupDeltaDocsMapCache = { key, map };
        return map;
    }

    function __tmSchedulePriorityGroupDeltaDocsMapWarm() {
        const key = __tmBuildPriorityGroupDeltaDocsMapCacheKey();
        if (!key) {
            window.__tmPriorityGroupDeltaDocsMapCache = { key: '', map: new Map() };
            return;
        }
        const cached = window.__tmPriorityGroupDeltaDocsMapCache;
        if (cached && cached.key === key && cached.map instanceof Map) return;
        if (String(window.__tmPriorityGroupDeltaDocsMapLoadingKey || '') === key) return;
        window.__tmPriorityGroupDeltaDocsMapLoadingKey = key;
        Promise.resolve().then(async () => {
            try {
                await __tmWarmPriorityGroupDeltaDocsMap();
            } catch (e) {
                window.__tmPriorityGroupDeltaDocsMapCache = { key, map: new Map() };
            } finally {
                window.__tmPriorityGroupDeltaDocsMapLoadingKey = '';
            }
            __tmScheduleRender({ withFilters: true });
        }).catch(() => {
            window.__tmPriorityGroupDeltaDocsMapLoadingKey = '';
        });
    }

    function __tmGetPriorityGroupDeltaForDoc(docId, config = null) {
        const did = String(docId || '').trim();
        if (!did) return 0;
        const groupDeltaMap = __tmGetPriorityGroupDeltaMap(config);
        const groupIds = Object.keys(groupDeltaMap);
        if (!groupIds.length) return 0;

        const key = __tmBuildPriorityGroupDeltaDocsMapCacheKey(config);
        const cached = window.__tmPriorityGroupDeltaDocsMapCache;
        if (!(cached && cached.key === key && cached.map instanceof Map)) {
            __tmSchedulePriorityGroupDeltaDocsMapWarm();
            let fallback = 0;
            const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
            const groupsById = new Map(groups.map((group) => [String(group?.id || '').trim(), group]).filter(([gid]) => !!gid));
            groupIds.forEach((gid) => {
                const group = groupsById.get(String(gid || '').trim());
                if (!group) return;
                const hit = __tmNormalizeGroupDocEntries(group).some((doc) => String(doc?.id || doc || '').trim() === did);
                if (hit) fallback += Number(groupDeltaMap[gid] || 0);
            });
            return fallback;
        }

        const matchedGroupIds = Array.isArray(cached.map.get(did)) ? cached.map.get(did) : [];
        return matchedGroupIds.reduce((sum, gid) => sum + (Number(groupDeltaMap[gid] || 0) || 0), 0);
    }

    function __tmGetPriorityScoreDueRanges(config = null) {
        const cfg = (config && typeof config === 'object')
            ? config
            : ((SettingsStore.data.priorityScoreConfig && typeof SettingsStore.data.priorityScoreConfig === 'object')
                ? SettingsStore.data.priorityScoreConfig
                : {});
        const ranges0 = Array.isArray(cfg.dueRanges) ? cfg.dueRanges : [];
        return ranges0
            .map((range) => ({
                days: Number(range?.days),
                delta: Number(range?.delta),
            }))
            .filter((range) => Number.isFinite(range.days) && Number.isFinite(range.delta))
            .sort((a, b) => a.days - b.days);
    }

    function __tmResolvePriorityScoreCacheUntil(taskLike, options = {}) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!task) return 0;
        const opts = (options && typeof options === 'object') ? options : {};
        const cfg = (opts.config && typeof opts.config === 'object')
            ? opts.config
            : ((SettingsStore.data.priorityScoreConfig && typeof SettingsStore.data.priorityScoreConfig === 'object')
                ? SettingsStore.data.priorityScoreConfig
                : {});
        const dueWeight = Number((cfg.weights && typeof cfg.weights === 'object') ? cfg.weights.due : 1);
        if (Number.isFinite(dueWeight) && dueWeight === 0) return 0;
        const dueInfo = (opts.dueInfo && typeof opts.dueInfo === 'object')
            ? opts.dueInfo
            : __tmGetTaskEffectiveCompletionTimeInfo(task, {
                field: 'priorityScore',
                memo: opts.timeInfoMemo,
                useBestSubtaskTime: opts.useEffectiveDueTime === false ? false : undefined,
            });
        const dueTs = Number(dueInfo?.ts || 0);
        if (!(dueTs > 0)) return 0;
        const dueRanges = Array.isArray(opts.dueRanges) ? opts.dueRanges : __tmGetPriorityScoreDueRanges(cfg);
        if (!dueRanges.length) return 0;
        const nowTs = Number.isFinite(Number(opts.nowTs)) ? Number(opts.nowTs) : Date.now();
        let nextBoundaryTs = 0;
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) {
            const nowDate = new Date(nowTs);
            nextBoundaryTs = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1).getTime();
        }
        for (const range of dueRanges) {
            const boundaryTs = dueTs - (Number(range.days) * 86400000);
            if (!(Number.isFinite(boundaryTs) && boundaryTs > nowTs)) continue;
            if (!nextBoundaryTs || boundaryTs < nextBoundaryTs) nextBoundaryTs = boundaryTs;
        }
        return nextBoundaryTs > 0 ? nextBoundaryTs : 0;
    }

    function __tmComputePriorityScore(task, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const cfg = (SettingsStore.data.priorityScoreConfig && typeof SettingsStore.data.priorityScoreConfig === 'object')
            ? SettingsStore.data.priorityScoreConfig
            : {};
        const base = Number.isFinite(Number(cfg.base)) ? Number(cfg.base) : 100;
        const weights = (cfg.weights && typeof cfg.weights === 'object') ? cfg.weights : {};
        const w = (k) => {
            const n = Number(weights[k]);
            return Number.isFinite(n) ? n : 1;
        };

        let score = base;

        const pinnedDelta = Number(cfg.pinnedDelta ?? 0);
        if (__tmIsTaskPinned(task) && Number.isFinite(pinnedDelta)) score += w('pinned') * pinnedDelta;

        const impDeltaMap = (cfg.importanceDelta && typeof cfg.importanceDelta === 'object') ? cfg.importanceDelta : {};
        const imp = String(task?.priority || 'none').trim() || 'none';
        const impDelta = Number(impDeltaMap[imp] ?? impDeltaMap.none ?? 0);
        if (Number.isFinite(impDelta)) score += w('importance') * impDelta;

        const statusDeltaMap = (cfg.statusDelta && typeof cfg.statusDelta === 'object') ? cfg.statusDelta : {};
        const st = __tmResolveTaskStatusId(task);
        const stDelta = Number(statusDeltaMap[st] ?? 0);
        if (Number.isFinite(stDelta)) score += w('status') * stDelta;

        const customFieldDeltaMap = (cfg.customFieldDelta && typeof cfg.customFieldDelta === 'object' && !Array.isArray(cfg.customFieldDelta))
            ? cfg.customFieldDelta
            : {};
        const customFieldDefMap = __tmGetCustomFieldDefMap();
        Object.entries(customFieldDeltaMap).forEach(([fieldId, optionDeltaMap]) => {
            const field = customFieldDefMap.get(String(fieldId || '').trim());
            const fieldType = String(field?.type || '').trim();
            if (!field || field?.enabled === false || (fieldType !== 'single' && fieldType !== 'multi')) return;
            if (!optionDeltaMap || typeof optionDeltaMap !== 'object' || Array.isArray(optionDeltaMap)) return;
            const normalizedValue = __tmNormalizeCustomFieldValue(field, __tmGetTaskCustomFieldValue(task, fieldId));
            const selectedValues = Array.isArray(normalizedValue) ? normalizedValue : [normalizedValue];
            selectedValues.forEach((selectedValue) => {
                const option = __tmFindCustomFieldOption(field, selectedValue);
                const optionId = String(option?.id || '').trim();
                if (!optionId) return;
                const delta = Number(optionDeltaMap[optionId]);
                if (Number.isFinite(delta)) score += delta;
            });
        });

        const nowTs = Number.isFinite(Number(opts.nowTs)) ? Number(opts.nowTs) : Date.now();
        const dueInfo = (opts.dueInfo && typeof opts.dueInfo === 'object')
            ? opts.dueInfo
            : __tmGetTaskEffectiveCompletionTimeInfo(task, {
                field: 'priorityScore',
                memo: opts.timeInfoMemo,
                useBestSubtaskTime: opts.useEffectiveDueTime === false ? false : undefined,
            });
        const dueTs = Number(dueInfo?.ts || 0);
        if (dueTs > 0) {
            const daysUntil = (dueTs - nowTs) / 86400000;
            const ranges = __tmGetPriorityScoreDueRanges(cfg);
            let delta = 0;
            for (const r of ranges) {
                if (daysUntil <= r.days) { delta = r.delta; break; }
            }
            score += w('due') * delta;
        }

        const mins = __tmParseDurationMinutes(task?.duration);
        if (mins != null) {
            const buckets0 = Array.isArray(cfg.durationBuckets) ? cfg.durationBuckets : [];
            const buckets = buckets0
                .map(b => ({ maxMinutes: Number(b?.maxMinutes), delta: Number(b?.delta) }))
                .filter(b => Number.isFinite(b.maxMinutes) && Number.isFinite(b.delta))
                .sort((a, b) => a.maxMinutes - b.maxMinutes);
            let delta = 0;
            for (const b of buckets) {
                if (mins <= b.maxMinutes) { delta = b.delta; break; }
            }
            score += w('duration') * delta;
        }

        const docId = String(task?.docId || task?.root_id || '').trim();
        if (docId) {
            const docDeltas = (cfg.docDeltas && typeof cfg.docDeltas === 'object') ? cfg.docDeltas : {};
            const docDelta = Number(docDeltas[docId] ?? 0);
            const groupDelta = Number(__tmGetPriorityGroupDeltaForDoc(docId, cfg) || 0);
            const delta = (Number.isFinite(docDelta) ? docDelta : 0) + (Number.isFinite(groupDelta) ? groupDelta : 0);
            if (Number.isFinite(delta)) score += w('doc') * delta;
        }

        return Number.isFinite(score) ? score : base;
    }

    function __tmEnsureTaskPriorityScore(taskLike, options = {}) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        if (!task) return 0;
        const opts = (options && typeof options === 'object') ? options : {};
        const force = opts.force === true;
        const nowTs = Number.isFinite(Number(opts.nowTs)) ? Number(opts.nowTs) : Date.now();
        const cacheVersion = Number(SettingsStore?.data?.settingsUpdatedAt || 0);
        const raw = Number(task.priorityScore ?? Number.NaN);
        const cacheUntil = Number(task.__tmPriorityScoreCacheUntil || 0);
        if (!force
            && Number.isFinite(raw)
            && Number(task.__tmPriorityScoreCacheVersion || 0) === cacheVersion
            && (!cacheUntil || nowTs < cacheUntil)) {
            return raw;
        }
        const memo = opts.timeInfoMemo instanceof Map ? opts.timeInfoMemo : undefined;
        let nextValue = 0;
        let nextCacheUntil = 0;
        try {
            const dueInfo = __tmGetTaskEffectiveCompletionTimeInfo(task, {
                field: 'priorityScore',
                memo,
                useBestSubtaskTime: opts.useEffectiveDueTime === false ? false : undefined,
            });
            const computed = Number(__tmComputePriorityScore(task, {
                timeInfoMemo: memo,
                dueInfo,
                nowTs,
                useEffectiveDueTime: opts.useEffectiveDueTime,
            }));
            nextValue = Number.isFinite(computed) ? computed : 0;
            nextCacheUntil = Number(__tmResolvePriorityScoreCacheUntil(task, {
                config: (SettingsStore.data.priorityScoreConfig && typeof SettingsStore.data.priorityScoreConfig === 'object')
                    ? SettingsStore.data.priorityScoreConfig
                    : {},
                dueInfo,
                dueRanges: __tmGetPriorityScoreDueRanges(),
                nowTs,
                timeInfoMemo: memo,
                useEffectiveDueTime: opts.useEffectiveDueTime,
            })) || 0;
        } catch (e) {
            nextValue = 0;
            nextCacheUntil = 0;
        }
        task.priorityScore = nextValue;
        try { task.__tmPriorityScoreCacheVersion = cacheVersion; } catch (e) {}
        try { task.__tmPriorityScoreCacheUntil = nextCacheUntil; } catch (e) {}
        return nextValue;
    }

    let __tmCellEditorState = null;

    function __tmNormalizeViewRefreshDetail(input = {}) {
        const raw = (input && typeof input === 'object') ? input : {};
        const mode0 = String(raw.mode || raw.scope || 'current').trim().toLowerCase();
        const mode = (mode0 === 'full' || mode0 === 'detail') ? mode0 : 'current';
        const taskIds = Array.isArray(raw.taskIds)
            ? raw.taskIds.map((id) => String(id || '').trim()).filter(Boolean)
            : [];
        return {
            mode,
            withFilters: raw.withFilters === true || (mode === 'full' && raw.withFilters !== false),
            reason: String(raw.reason || '').trim() || 'view-refresh',
            taskIds,
            docIds: Array.isArray(raw.docIds) ? raw.docIds.map((id) => String(id || '').trim()).filter(Boolean) : [],
            forceRebuild: raw.forceRebuild === true,
            detailOnly: raw.detailOnly === true,
            bypassDefer: raw.bypassDefer === true,
            bypassTaskFieldDefer: raw.bypassTaskFieldDefer === true,
            bypassScrollDefer: raw.bypassScrollDefer === true,
            bypassInteractionDefer: raw.bypassInteractionDefer === true,
            allowMountedInactive: raw.allowMountedInactive === true,
        };
    }

    function __tmViewRefreshPriority(mode) {
        const key = String(mode || '').trim().toLowerCase();
        if (key === 'full') return 3;
        if (key === 'current') return 2;
        if (key === 'detail') return 1;
        return 0;
    }

    function __tmMergeViewRefreshDetail(prev, next) {
        const right = __tmNormalizeViewRefreshDetail(next);
        if (!prev) return right;
        const left = __tmNormalizeViewRefreshDetail(prev);
        const mode = __tmViewRefreshPriority(right.mode) >= __tmViewRefreshPriority(left.mode) ? right.mode : left.mode;
        const taskIds = Array.from(new Set([...(left.taskIds || []), ...(right.taskIds || [])]));
        // Several index batches may share one frame while the user is scrolling.
        return {
            mode,
            withFilters: left.withFilters !== false || right.withFilters !== false,
            reason: right.reason || left.reason || 'view-refresh',
            taskIds,
            docIds: Array.from(new Set([...left.docIds, ...right.docIds])),
            forceRebuild: left.forceRebuild === true || right.forceRebuild === true,
            detailOnly: left.detailOnly === true && right.detailOnly === true,
            bypassDefer: left.bypassDefer === true || right.bypassDefer === true,
            bypassTaskFieldDefer: left.bypassTaskFieldDefer === true || right.bypassTaskFieldDefer === true,
            bypassScrollDefer: left.bypassScrollDefer === true || right.bypassScrollDefer === true,
            bypassInteractionDefer: left.bypassInteractionDefer === true || right.bypassInteractionDefer === true,
            allowMountedInactive: left.allowMountedInactive === true || right.allowMountedInactive === true,
        };
    }

    function __tmCollectGlobalTaskDetailUiReasons() {
        const reasons = [];
        try {
            const popover = document.querySelector('.tm-task-detail-inline-popover');
            if (popover instanceof Element && document.body.contains(popover)) reasons.push('global-popover-open');
        } catch (e) {}
        try {
            const menuTrigger = document.querySelector('[data-tm-detail-status-trigger][aria-expanded="true"], [data-tm-detail-priority-trigger][aria-expanded="true"]');
            if (menuTrigger instanceof Element && document.body.contains(menuTrigger)) reasons.push('global-menu-open');
        } catch (e) {}
        try {
            const inlineAnchor = __tmInlineEditorState?.anchorEl;
            if (inlineAnchor instanceof Element && document.body.contains(inlineAnchor)) reasons.push('global-inline-editor-open');
        } catch (e) {}
        try {
            const quickbarRemarkEditor = document.querySelector('.sy-custom-props-floatbar__input-editor.is-visible.is-remark');
            const quickbarTextarea = quickbarRemarkEditor?.querySelector?.('.sy-custom-props-floatbar__textarea');
            if (quickbarTextarea instanceof HTMLTextAreaElement && !quickbarTextarea.disabled) {
                reasons.push('global-quickbar-remark-active');
                if (quickbarTextarea.dataset.dirty === 'true') reasons.push('global-quickbar-remark-dirty');
                if (quickbarTextarea.dataset.composing === 'true') reasons.push('global-quickbar-remark-composing');
                if (quickbarTextarea.dataset.saving === 'true') reasons.push('global-quickbar-remark-saving');
            }
        } catch (e) {}
        try {
            if (__tmCellEditorState && String(__tmCellEditorState.field || '').trim() === 'remark') {
                const td = __tmCellEditorState.td;
                const textarea = td?.querySelector?.('.tm-cell-editor-textarea');
                if (textarea instanceof HTMLTextAreaElement) {
                    reasons.push('global-table-remark-active');
                    if (textarea.dataset.dirty === 'true') reasons.push('global-table-remark-dirty');
                    if (textarea.dataset.composing === 'true') reasons.push('global-table-remark-composing');
                }
            }
        } catch (e) {}
        return Array.from(new Set(reasons));
    }

    let __tmTaskDetailSessionSeq = 0;

    function __tmResolveTaskDetailRootTaskId(rootEl) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return '';
        return String(root.dataset?.tmDetailTaskId || root.__tmTaskDetailTaskId || root.__tmTaskDetailTask?.id || '').trim();
    }

    function __tmAreTaskRuntimeIdsEquivalent(left, right) {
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

    function __tmCreateTaskDetailSession(rootEl, taskId = '') {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return 0;
        const tid = String(taskId || __tmResolveTaskDetailRootTaskId(root)).trim();
        __tmTaskDetailSessionSeq = Math.max(0, Number(__tmTaskDetailSessionSeq) || 0) + 1;
        const sessionId = __tmTaskDetailSessionSeq;
        try { root.__tmTaskDetailSessionId = sessionId; } catch (e) {}
        try { root.__tmTaskDetailTaskId = tid; } catch (e) {}
        try { root.__tmTaskDetailClosing = false; } catch (e) {}
        try { root.__tmTaskDetailClosed = false; } catch (e) {}
        try { delete root.__tmTaskDetailCloseFlush; } catch (e) {}
        try { delete root.__tmTaskDetailCloseRun; } catch (e) {}
        try { delete root.__tmTaskDetailFlushHandoffSessionId; } catch (e) {}
        if (tid) {
            try { root.dataset.tmDetailTaskId = tid; } catch (e) {}
        }
        return sessionId;
    }

    function __tmIsTaskDetailRootUsable(rootEl, options = {}) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const expectedSessionId = Math.max(0, Number(opts.sessionId) || 0);
        const expectedTaskId = String(opts.taskId || '').trim();
        if (expectedSessionId && Number(root.__tmTaskDetailSessionId || 0) !== expectedSessionId) return false;
        if (root.__tmTaskDetailClosing === true || root.__tmTaskDetailClosed === true) return false;
        if (opts.requireConnected !== false && !root.isConnected) return false;
        const currentTaskId = __tmResolveTaskDetailRootTaskId(root);
        if (expectedTaskId && currentTaskId && !__tmAreTaskRuntimeIdsEquivalent(currentTaskId, expectedTaskId)) return false;
        return true;
    }

    const __TM_TASK_DETAIL_SUBTASK_DRAFT_STORAGE_KEY = 'tm_task_detail_subtask_drafts_v1';
    const __TM_TASK_DETAIL_SUBTASK_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
    let __tmTaskDetailSubtaskDraftMemory = null;

    function __tmReadTaskDetailSubtaskDraftStorage() {
        try {
            const raw = globalThis.localStorage?.getItem?.(__TM_TASK_DETAIL_SUBTASK_DRAFT_STORAGE_KEY);
            const stored = raw ? JSON.parse(raw) : null;
            return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : null;
        } catch (e) {
            return null;
        }
    }

    function __tmPersistTaskDetailSubtaskDraftStorage(entry) {
        const next = entry && typeof entry === 'object' ? entry : null;
        __tmTaskDetailSubtaskDraftMemory = next;
        try {
            if (next) globalThis.localStorage?.setItem?.(__TM_TASK_DETAIL_SUBTASK_DRAFT_STORAGE_KEY, JSON.stringify(next));
            else globalThis.localStorage?.removeItem?.(__TM_TASK_DETAIL_SUBTASK_DRAFT_STORAGE_KEY);
        } catch (e) {}
    }

    function __tmSaveTaskDetailSubtaskDraft(taskId, value, options = {}) {
        const tid = String(taskId || '').trim();
        const draftValue = String(value || '');
        if (!tid) return false;
        if (!draftValue.trim()) {
            __tmClearTaskDetailSubtaskDraft(tid);
            return true;
        }
        __tmPersistTaskDetailSubtaskDraftStorage({
            taskId: tid,
            value: draftValue,
            updatedAt: Date.now(),
            selectionStart: Number(options?.selectionStart || 0),
            selectionEnd: Number(options?.selectionEnd || 0),
        });
        return true;
    }

    function __tmGetTaskDetailSubtaskDraft(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return null;
        const stored = __tmReadTaskDetailSubtaskDraftStorage();
        const memory = __tmTaskDetailSubtaskDraftMemory;
        const entry = memory && (!stored || Number(memory.updatedAt || 0) >= Number(stored.updatedAt || 0))
            ? memory
            : stored;
        const updatedAt = Number(entry?.updatedAt || 0);
        if (!entry || String(entry.taskId || '').trim() !== tid || !String(entry.value || '').trim()
            || !updatedAt || Date.now() - updatedAt > __TM_TASK_DETAIL_SUBTASK_DRAFT_MAX_AGE_MS) {
            if (entry && String(entry.taskId || '').trim() === tid) __tmClearTaskDetailSubtaskDraft(tid);
            return null;
        }
        __tmTaskDetailSubtaskDraftMemory = entry;
        return { ...entry };
    }

    function __tmClearTaskDetailSubtaskDraft(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        const stored = __tmReadTaskDetailSubtaskDraftStorage();
        const memory = __tmTaskDetailSubtaskDraftMemory;
        const entry = memory && (!stored || Number(memory.updatedAt || 0) >= Number(stored.updatedAt || 0))
            ? memory
            : stored;
        if (!entry || String(entry.taskId || '').trim() !== tid) return false;
        __tmPersistTaskDetailSubtaskDraftStorage(null);
        return true;
    }

    const __TM_QUICK_ADD_DRAFT_STORAGE_KEY = 'tm_quick_add_draft_v1';
    const __TM_QUICK_ADD_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
    const __tmQuickAddDraftMemory = new Map();

    function __tmReadQuickAddDraftStorage(scope = '') {
        try {
            const key = scope ? `${__TM_QUICK_ADD_DRAFT_STORAGE_KEY}:${scope}` : __TM_QUICK_ADD_DRAFT_STORAGE_KEY;
            const raw = globalThis.localStorage?.getItem?.(key);
            const stored = raw ? JSON.parse(raw) : null;
            return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : null;
        } catch (e) {
            return null;
        }
    }

    function __tmPersistQuickAddDraftStorage(entry, scope = '') {
        const next = entry && typeof entry === 'object' ? entry : null;
        if (next) __tmQuickAddDraftMemory.set(scope, next);
        else __tmQuickAddDraftMemory.delete(scope);
        try {
            const key = scope ? `${__TM_QUICK_ADD_DRAFT_STORAGE_KEY}:${scope}` : __TM_QUICK_ADD_DRAFT_STORAGE_KEY;
            if (next) globalThis.localStorage?.setItem?.(key, JSON.stringify(next));
            else globalThis.localStorage?.removeItem?.(key);
        } catch (e) {}
    }

    function __tmSaveQuickAddDraft(value, options = {}) {
        const draftValue = String(value || '');
        const remark = String(options.remark || '');
        const template = typeof __tmNormalizeTaskTemplateDraft === 'function' ? __tmNormalizeTaskTemplateDraft(options.template) : null;
        const scope = String(options.scope || '');
        if (!draftValue.trim() && !remark.trim() && !template) {
            __tmClearQuickAddDraft(null, scope);
            return true;
        }
        __tmPersistQuickAddDraftStorage({
            value: draftValue,
            remark,
            template,
            scope,
            updatedAt: Date.now(),
            selectionStart: Number(options?.selectionStart || 0),
            selectionEnd: Number(options?.selectionEnd || 0),
        }, scope);
        return true;
    }

    function __tmGetQuickAddDraft(scope = '') {
        const stored = __tmReadQuickAddDraftStorage(scope);
        const memory = __tmQuickAddDraftMemory.get(scope);
        const entry = memory && (!stored || Number(memory.updatedAt || 0) >= Number(stored.updatedAt || 0))
            ? memory
            : stored;
        const updatedAt = Number(entry?.updatedAt || 0);
        if (!entry || (!String(entry.value || '').trim() && !String(entry.remark || '').trim() && !entry.template) || !updatedAt
            || Date.now() - updatedAt > __TM_QUICK_ADD_DRAFT_MAX_AGE_MS) {
            if (entry) __tmClearQuickAddDraft(null, scope);
            return null;
        }
        __tmQuickAddDraftMemory.set(scope, entry);
        return { ...entry };
    }

    function __tmClearQuickAddDraft(expected = null, scope = expected?.scope || '') {
        const stored = __tmReadQuickAddDraftStorage(scope);
        if (!stored && !__tmQuickAddDraftMemory.has(scope)) return false;
        if (expected) {
            const current = __tmGetQuickAddDraft(scope);
            if (!current || current.updatedAt !== expected.updatedAt
                || current.value !== expected.value
                || String(current.remark || '') !== String(expected.remark || '')
                || JSON.stringify(current.template || null) !== JSON.stringify(expected.template || null)) return false;
        }
        __tmPersistQuickAddDraftStorage(null, scope);
        return true;
    }

    function __tmCaptureTaskDetailSubtaskDraftSnapshot(rootEl, expectedTaskId = '') {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return null;
        try {
            const currentId = __tmResolveTaskDetailRootTaskId(root);
            const requestedId = String(expectedTaskId || currentId || '').trim();
            if (requestedId && currentId && currentId !== requestedId) return null;
            const draftRow = root.querySelector('[data-tm-detail-subtask-draft]');
            if (!(draftRow instanceof HTMLElement) || draftRow.dataset.saving === 'true') return null;
            const input = draftRow.querySelector('[data-tm-detail-subtask-draft-input]');
            if (!(input instanceof HTMLTextAreaElement)) return null;
            const active = document.activeElement === input;
            const snapshot = {
                taskId: currentId || requestedId,
                value: String(input.value || ''),
                focused: active,
                selectionStart: active ? Number(input.selectionStart || 0) : 0,
                selectionEnd: active ? Number(input.selectionEnd || input.selectionStart || 0) : 0,
            };
            __tmSaveTaskDetailSubtaskDraft(snapshot.taskId, snapshot.value, snapshot);
            return snapshot;
        } catch (e) {
            return null;
        }
    }

    function __tmRestoreTaskDetailSubtaskDraftSnapshot(rootEl, snapshot) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element) || !snapshot || typeof snapshot !== 'object') return false;
        try {
            const taskId = String(snapshot.taskId || '').trim();
            const currentId = __tmResolveTaskDetailRootTaskId(root);
            if (taskId && currentId && taskId !== currentId) return false;
            const opener = typeof root.__tmTaskDetailOpenInlineSubtaskDraft === 'function'
                ? root.__tmTaskDetailOpenInlineSubtaskDraft
                : null;
            if (!opener) {
                try { root.__tmPendingSubtaskDraftSnapshot = snapshot; } catch (e) {}
                return false;
            }
            opener({
                value: String(snapshot.value || ''),
                focus: snapshot.focused !== false,
                selectionStart: Number(snapshot.selectionStart || 0),
                selectionEnd: Number(snapshot.selectionEnd || snapshot.selectionStart || 0),
            });
            return true;
        } catch (e) {
            return false;
        }
    }

    function __tmIsTaskDetailRemarkDraftTarget(root, target) {
        if (!(root instanceof Element) || !(target instanceof Element)) return false;
        if (!root.contains(target)) return false;
        return !!target.closest?.('[data-tm-detail=remark], [data-tm-detail-remark-shell], [data-tm-detail-remark-toolbar], [data-tm-detail-remark-toolbar-toggle], [data-tm-detail-remark-activator]');
    }

    function __tmIsTaskDetailRemarkDraftActive(rootEl) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return false;
        try {
            const textarea = root.querySelector('textarea[data-tm-detail=remark]');
            if (!(textarea instanceof HTMLTextAreaElement)) return false;
            const shell = root.querySelector('[data-tm-detail-remark-shell]');
            if (shell instanceof HTMLElement && shell.classList.contains('is-editing')) return true;
            if (textarea.dataset.dirty === 'true' || textarea.dataset.composing === 'true') return true;
            return __tmIsTaskDetailRemarkDraftTarget(root, document.activeElement);
        } catch (e) {
            return false;
        }
    }

    function __tmCaptureTaskDetailRemarkDraftSnapshot(rootEl, expectedTaskId = '') {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return null;
        try {
            const currentId = __tmResolveTaskDetailRootTaskId(root);
            const requestedId = String(expectedTaskId || currentId || '').trim();
            if (requestedId && currentId && !__tmAreTaskRuntimeIdsEquivalent(currentId, requestedId)) return null;
            const textarea = root.querySelector('textarea[data-tm-detail=remark]');
            if (!(textarea instanceof HTMLTextAreaElement)) return null;
            const shell = root.querySelector('[data-tm-detail-remark-shell]');
            const toolbar = root.querySelector('[data-tm-detail-remark-toolbar]');
            const active = document.activeElement === textarea;
            const editing = shell instanceof HTMLElement && shell.classList.contains('is-editing');
            const savedValue = __tmNormalizeRemarkMarkdown(textarea.dataset.savedValue || root.__tmTaskDetailTask?.remark || '');
            const nextValue = String(textarea.value || '');
            const dirty = __tmNormalizeRemarkMarkdown(nextValue) !== savedValue || textarea.dataset.dirty === 'true';
            if (!editing && !dirty && !active && textarea.dataset.composing !== 'true') return null;
            return {
                taskId: currentId || requestedId,
                value: nextValue,
                savedValue,
                editing,
                dirty,
                composing: textarea.dataset.composing === 'true',
                focused: active,
                selectionStart: active ? Number(textarea.selectionStart || 0) : 0,
                selectionEnd: active ? Number(textarea.selectionEnd || textarea.selectionStart || 0) : 0,
                toolbarOpen: toolbar instanceof HTMLElement && toolbar.classList.contains('is-open'),
            };
        } catch (e) {
            return null;
        }
    }

    function __tmRestoreTaskDetailRemarkDraftSnapshot(rootEl, snapshot) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element) || !snapshot || typeof snapshot !== 'object') return false;
        try {
            const taskId = String(snapshot.taskId || '').trim();
            const currentId = __tmResolveTaskDetailRootTaskId(root);
            if (taskId && currentId && !__tmAreTaskRuntimeIdsEquivalent(taskId, currentId)) return false;
            const textarea = root.querySelector('textarea[data-tm-detail=remark]');
            if (!(textarea instanceof HTMLTextAreaElement)) {
                try { root.__tmPendingRemarkDraftSnapshot = snapshot; } catch (e) {}
                return false;
            }
            const shell = root.querySelector('[data-tm-detail-remark-shell]');
            const preview = root.querySelector('[data-tm-detail-remark-preview]');
            const toolbar = root.querySelector('[data-tm-detail-remark-toolbar]');
            const value = String(snapshot.value || '');
            if (textarea.value !== value) {
                textarea.value = value;
                __tmResetRemarkTextareaUndoHistory(textarea);
            }
            textarea.dataset.savedValue = __tmNormalizeRemarkMarkdown(snapshot.savedValue || root.__tmTaskDetailTask?.remark || '');
            if (snapshot.composing === true) textarea.dataset.composing = 'true';
            else delete textarea.dataset.composing;
            if (snapshot.dirty === true || __tmNormalizeRemarkMarkdown(value) !== __tmNormalizeRemarkMarkdown(textarea.dataset.savedValue || '')) textarea.dataset.dirty = 'true';
            else delete textarea.dataset.dirty;
            if (shell instanceof HTMLElement) {
                shell.classList.toggle('is-editing', snapshot.editing === true);
                try { shell.dataset.mode = snapshot.editing === true ? 'edit' : 'preview'; } catch (e) {}
                try { shell.dataset.toolbarOpen = snapshot.toolbarOpen === true ? 'true' : 'false'; } catch (e) {}
            }
            if (toolbar instanceof HTMLElement) {
                toolbar.classList.toggle('is-open', snapshot.toolbarOpen === true);
                toolbar.hidden = snapshot.toolbarOpen !== true;
            }
            if (preview instanceof HTMLElement) preview.innerHTML = __tmRenderRemarkMarkdown(value, { blockRefs: true });
            try {
                textarea.style.height = 'auto';
                textarea.style.height = `${Math.max(snapshot.editing === true ? 80 : 34, Math.ceil(Number(textarea.scrollHeight) || 0))}px`;
            } catch (e) {}
            if (snapshot.focused === true || snapshot.editing === true) {
                const focus = () => {
                    try { textarea.focus({ preventScroll: true }); } catch (e) { try { textarea.focus(); } catch (e2) {} }
                    try {
                        const start = Math.max(0, Number(snapshot.selectionStart || 0));
                        const end = Math.max(start, Number(snapshot.selectionEnd || snapshot.selectionStart || 0));
                        textarea.setSelectionRange(start, end);
                    } catch (e) {}
                };
                try { requestAnimationFrame(focus); } catch (e) { focus(); }
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    function __tmSyncTaskDetailRemarkTextareaSavedState(textarea, savedValue) {
        if (!(textarea instanceof HTMLTextAreaElement)) return false;
        const nextSaved = __tmNormalizeRemarkMarkdown(savedValue || '');
        try { textarea.dataset.savedValue = nextSaved; } catch (e) {}
        const currentValue = __tmNormalizeRemarkMarkdown(textarea.value || '');
        if (currentValue === nextSaved) {
            try { delete textarea.dataset.dirty; } catch (e) {}
            return true;
        }
        try { textarea.dataset.dirty = 'true'; } catch (e) {}
        return false;
    }

    function __tmMarkTaskDetailRootClosing(rootEl, options = {}) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const expectedSessionId = Math.max(0, Number(opts.sessionId) || 0);
        if (expectedSessionId && Number(root.__tmTaskDetailSessionId || 0) !== expectedSessionId) return false;
        try { root.__tmTaskDetailClosing = true; } catch (e) {}
        const holdMs = Math.max(0, Number(opts.holdMs) || 0);
        if (holdMs > 0) {
            try {
                const prevUntil = Math.max(0, Number(root.__tmTaskDetailRefreshHoldUntil) || 0);
                root.__tmTaskDetailRefreshHoldUntil = Math.max(prevUntil, Date.now() + holdMs);
            } catch (e) {}
        }
        return true;
    }

    function __tmMarkTaskDetailRootClosed(rootEl, options = {}) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const expectedSessionId = Math.max(0, Number(opts.sessionId) || 0);
        if (expectedSessionId && Number(root.__tmTaskDetailSessionId || 0) !== expectedSessionId) return false;
        try { root.__tmTaskDetailClosed = true; } catch (e) {}
        try { root.__tmTaskDetailClosing = true; } catch (e) {}
        try { __tmScheduleSemanticDatePrompt(); } catch (e) {}
        return true;
    }

    async function __tmFlushTaskDetailBeforeClose(rootEl, options = {}) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return true;
        const opts = (options && typeof options === 'object') ? options : {};
        const sessionId = Math.max(0, Number(root.__tmTaskDetailSessionId) || 0);
        if (opts.consumeHandoff !== false
            && sessionId
            && Number(root.__tmTaskDetailFlushHandoffSessionId || 0) === sessionId) {
            try { delete root.__tmTaskDetailFlushHandoffSessionId; } catch (e) {}
            return true;
        }
        const active = root.__tmTaskDetailCloseFlush;
        if (active?.promise instanceof Promise && Number(active.sessionId || 0) === sessionId) {
            return await active.promise;
        }
        const flush = root.__tmTaskDetailFlushSave;
        if (typeof flush !== 'function') {
            return true;
        }
        const promise = (async () => {
            try {
                const saved = await flush({
                    showHint: false,
                    closeAfterSave: false,
                    preserveFocus: false,
                    skipRerender: true,
                    waitForCommit: true,
                });
                if (saved !== false) return true;
                try { hint(__tmT("task.currentChangesWereNotSavedTryAgain"), 'error'); } catch (e) {}
                return false;
            } catch (error) {
                try { hint(__tmT("task.failedToSaveDetails", { value1: error?.message || String(error) }), 'error'); } catch (e) {}
                return false;
            }
        })();
        const marker = { sessionId, promise };
        try { root.__tmTaskDetailCloseFlush = marker; } catch (e) {}
        try {
            return await promise;
        } finally {
            try {
                if (root.__tmTaskDetailCloseFlush === marker) delete root.__tmTaskDetailCloseFlush;
            } catch (e) {}
        }
    }

    async function __tmRunTaskDetailClose(rootEl, closeAction, options = {}) {
        const root = rootEl instanceof Element ? rootEl : null;
        const runClose = typeof closeAction === 'function' ? closeAction : async () => {};
        if (!(root instanceof Element)) {
            await runClose();
            return true;
        }
        const opts = (options && typeof options === 'object') ? options : {};
        const sessionId = Math.max(0, Number(root.__tmTaskDetailSessionId) || 0);
        const active = root.__tmTaskDetailCloseRun;
        if (active?.promise instanceof Promise && Number(active.sessionId || 0) === sessionId) {
            return await active.promise;
        }
        const promise = (async () => {
            const skipFlush = opts.skipFlush === true || root.__tmTaskDetailSkipCloseFlush === true;
            const saved = skipFlush
                ? true
                : await __tmFlushTaskDetailBeforeClose(root, { consumeHandoff: true });
            if (!saved) {
                return false;
            }
            __tmMarkTaskDetailRootClosing(root, {
                sessionId,
                holdMs: Math.max(0, Number(opts.holdMs) || 0),
            });
            try {
                await runClose();
                __tmMarkTaskDetailRootClosed(root, { sessionId });
                return true;
            } catch (error) {
                try { root.__tmTaskDetailClosing = false; } catch (e) {}
                try { root.__tmTaskDetailClosed = false; } catch (e) {}
                try { hint(__tmT("task.failedToCloseTaskDetails", { value1: error?.message || String(error) }), 'error'); } catch (e) {}
                return false;
            }
        })();
        const marker = { sessionId, promise };
        try { root.__tmTaskDetailCloseRun = marker; } catch (e) {}
        try {
            return await promise;
        } finally {
            try {
                if (root.__tmTaskDetailCloseRun === marker) delete root.__tmTaskDetailCloseRun;
            } catch (e) {}
        }
    }

    function __tmCollectBusyTaskDetailRoots() {
        const roots = [];
        try {
            const overlay = document.getElementById('tm-task-detail-overlay');
            const overlayTaskId = String(overlay?.__tmTaskDetailTask?.id || overlay?.dataset?.tmDetailTaskId || '').trim();
            if (overlay instanceof HTMLElement && document.body.contains(overlay) && overlayTaskId) {
                roots.push({ scope: 'overlay', root: overlay, taskId: overlayTaskId });
            }
        } catch (e) {}
        try {
            const modal = state.modal instanceof Element && document.body.contains(state.modal) ? state.modal : null;
            if (!(modal instanceof Element)) return roots;
            if (__tmIsChecklistSelectionContext(modal)) {
                const panel = __tmResolveChecklistDetailPanel(modal).panel;
                const taskId = String(panel?.__tmTaskDetailTask?.id || panel?.dataset?.tmDetailTaskId || state.detailTaskId || '').trim();
                if (panel instanceof HTMLElement && panel.__tmTaskDetailClosed !== true && taskId) roots.push({ scope: 'checklist', root: panel, taskId });
            }
            {
                const panel = typeof __tmResolveTaskDetailSheetPanel === 'function'
                    ? __tmResolveTaskDetailSheetPanel(modal)
                    : modal.querySelector('#tmTaskDetailSheetPanel');
                const taskId = String(panel?.__tmTaskDetailTask?.id || panel?.dataset?.tmDetailTaskId || state.detailTaskId || '').trim();
                if (panel instanceof HTMLElement && panel.__tmTaskDetailClosed !== true && taskId && !roots.some((entry) => entry?.root === panel)) {
                    roots.push({ scope: 'task-sheet', root: panel, taskId });
                }
            }
            if (__tmIsKanbanDetailHostMode()) {
                const panel = modal.querySelector('#tmKanbanDetailPanel');
                const taskId = String(panel?.__tmTaskDetailTask?.id || panel?.dataset?.tmDetailTaskId || state.kanbanDetailTaskId || '').trim();
                if (panel instanceof HTMLElement && panel.__tmTaskDetailClosed !== true && taskId) roots.push({ scope: 'kanban', root: panel, taskId });
            }
        } catch (e) {}
        return roots;
    }

    function __tmGetBusyTaskDetailBarrier() {
        const globalReasons = __tmCollectGlobalTaskDetailUiReasons();
        const entries = __tmCollectBusyTaskDetailRoots().filter((meta) => {
            if (meta.scope !== 'checklist' && meta.scope !== 'task-sheet') return true;
            const isInCurrentScope = globalThis.__tmIsTaskIdInCurrentDocumentScope;
            if (typeof isInCurrentScope !== 'function') return true;
            try { return isInCurrentScope(meta.taskId) !== false; } catch (e) { return true; }
        }).map((meta) => {
            const reasons = Array.from(new Set([
                ...__tmCollectTaskDetailFallbackDeferReasons(meta.root),
                ...(Array.isArray(globalReasons) ? globalReasons : []),
            ]));
            if (!reasons.length) return null;
            const holdMsLeft = Math.max(0, Number(meta.root?.__tmTaskDetailRefreshHoldUntil || 0) - Date.now());
            let waitMs = holdMsLeft;
            if (reasons.some((reason) => reason === 'active-popover' || reason === 'menu-open' || reason === 'inline-editor-open')) waitMs = Math.max(waitMs, 220);
            if (reasons.some((reason) => reason === 'subtask-content-active' || reason === 'subtask-content-editing' || reason === 'subtask-content-saving' || reason === 'subtask-content-composing')) waitMs = Math.max(waitMs, 220);
            if (reasons.some((reason) => reason === 'remark-active' || reason === 'remark-dirty' || reason === 'remark-composing')) waitMs = Math.max(waitMs, 260);
            if (reasons.some((reason) => reason === 'global-popover-open' || reason === 'global-inline-editor-open')) waitMs = Math.max(waitMs, 260);
            if (reasons.some((reason) => String(reason || '').startsWith('global-quickbar-remark-'))) waitMs = Math.max(waitMs, 320);
            if (reasons.some((reason) => String(reason || '').startsWith('global-table-remark-'))) waitMs = Math.max(waitMs, 320);
            if (reasons.includes('global-menu-open')) waitMs = Math.max(waitMs, 220);
            if (reasons.includes('pending-save')) waitMs = Math.max(waitMs, 180);
            if (reasons.includes('closing')) waitMs = Math.max(waitMs, 120);
            return {
                ...meta,
                reasons,
                holdMsLeft,
                waitMs: Math.max(120, Math.min(480, waitMs || 180)),
            };
        }).filter(Boolean);
        if (!entries.length && Array.isArray(globalReasons) && globalReasons.length) {
            entries.push({
                scope: 'global-detail-ui',
                root: null,
                taskId: String(state.detailTaskId || state.kanbanDetailTaskId || '').trim(),
                reasons: globalReasons.slice(),
                holdMsLeft: 0,
                waitMs: 260,
            });
        }
        if (!entries.length) return null;
        return {
            entries,
            waitMs: Math.max(...entries.map((entry) => Math.max(120, Number(entry.waitMs) || 0))),
        };
    }

    function __tmScheduleBusyDetailViewRefresh(detail = {}) {
        const next = __tmNormalizeViewRefreshDetail(detail);
        state.busyDetailViewRefreshPending = __tmMergeViewRefreshDetail(state.busyDetailViewRefreshPending, next);
        const armTimer = () => {
            if (state.busyDetailViewRefreshTimer) return true;
            const barrier = __tmGetBusyTaskDetailBarrier();
            const waitMs = Math.max(80, Number(barrier?.waitMs || 120) || 120);
            state.busyDetailViewRefreshTimer = setTimeout(() => {
                state.busyDetailViewRefreshTimer = 0;
                const pending = state.busyDetailViewRefreshPending;
                if (!pending) return;
                const nextBarrier = __tmGetBusyTaskDetailBarrier();
                if (nextBarrier) {
                    try {

                    } catch (e) {}
                    armTimer();
                    return;
                }
                state.busyDetailViewRefreshPending = null;
                try {

                } catch (e) {}
                __tmScheduleViewRefresh(pending);
            }, waitMs);
            return true;
        };
        try {
            const barrier = __tmGetBusyTaskDetailBarrier();

        } catch (e) {}
        return armTimer();
    }

    function __tmSchedulePendingViewRefreshRetry(reason = 'view-refresh-retry', delayMs = 420) {
        if (state.viewRefreshTimer) return true;
        const retryCount = Math.max(0, Number(state.__tmViewRefreshHiddenRetryCount) || 0);
        if (retryCount >= 8) return false;
        state.__tmViewRefreshHiddenRetryCount = retryCount + 1;
        const waitMs = Math.max(120, Math.min(1200, Number(delayMs) || 420));
        state.viewRefreshTimer = setTimeout(() => {
            state.viewRefreshTimer = 0;
            const pending = state.viewRefreshPending;
            state.viewRefreshPending = null;
            if (!pending) return;
            __tmScheduleViewRefresh({
                ...pending,
                reason: String(pending.reason || reason || 'view-refresh-retry').trim() || 'view-refresh-retry',
            });
        }, waitMs);
        return true;
    }

    function __tmRefreshVisibleDetailsFromViewRefresh(detail = {}, source = 'view-refresh-detail') {
        try {
            if (typeof __tmCollectVisibleTaskDetailTargetIds !== 'function' || typeof __tmRefreshVisibleTaskDetailForTask !== 'function') return false;
            const next = __tmNormalizeViewRefreshDetail(detail);
            const taskIds = Array.isArray(next.taskIds) ? next.taskIds.map((id) => String(id || '').trim()).filter(Boolean) : [];
            const targets = __tmCollectVisibleTaskDetailTargetIds();
            let refreshed = false;
            targets.forEach((targetId) => {
                const tid = String(targetId || '').trim();
                if (!tid) return;
                const hit = taskIds.length === 0 || taskIds.some((id) => {
                    try { return __tmAreTaskDetailIdsEquivalent(id, tid); } catch (e) { return id === tid; }
                });
                if (!hit) return;
                refreshed = !!__tmRefreshVisibleTaskDetailForTask(tid, {
                    forceRebuild: true,
                    source,
                }) || refreshed;
            });
            return refreshed;
        } catch (e) {
            return false;
        }
    }

    function __tmPerformViewRefresh(detail = {}) {
        const next = __tmNormalizeViewRefreshDetail(detail);
        const bypassBusyDetailDefer = next.bypassDefer === true || next.bypassTaskFieldDefer === true;
        if (next.mode !== 'detail' && !bypassBusyDetailDefer) {
            const barrier = __tmGetBusyTaskDetailBarrier();
            if (barrier) {
                __tmScheduleBusyDetailViewRefresh(next);
                return true;
            }
        }
        const allowMountedInactive = next.allowMountedInactive === true
            && state.modal instanceof Element
            && document.body.contains(state.modal);
        if (next.mode !== 'detail'
            && typeof __tmIsPluginVisibleNow === 'function'
            && !__tmIsPluginVisibleNow()
            && !allowMountedInactive) {
            __tmRefreshVisibleDetailsFromViewRefresh(next, `${String(next.reason || 'view-refresh-hidden').trim() || 'view-refresh-hidden'}:hidden-detail`);
            state.viewRefreshPending = __tmMergeViewRefreshDetail(state.viewRefreshPending, next);
            try {
                if (typeof __tmScheduleMaybeAutoRefreshOnEnter === 'function') {
                    __tmScheduleMaybeAutoRefreshOnEnter('view-refresh-hidden');
                }
            } catch (e) {}
            try { __tmSchedulePendingViewRefreshRetry('view-refresh-hidden', 520); } catch (e) {}
            return false;
        }
        if (next.mode !== 'detail' && (!state.modal || !document.body.contains(state.modal))) {
            state.viewRefreshPending = __tmMergeViewRefreshDetail(state.viewRefreshPending, next);
            try { __tmSchedulePendingViewRefreshRetry('view-refresh-modal-missing', 520); } catch (e) {}
            return false;
        }
        try { state.__tmViewRefreshHiddenRetryCount = 0; } catch (e) {}
        if (next.mode === 'full') {
            if (next.withFilters !== false) {
                try {
                    __tmRecomputeTaskProjection({ reason: next.reason });
                } catch (e) {
                }
            }
            try {
                render();
            } catch (e) {
            }
            return true;
        }
        if (next.mode === 'detail') {
            let refreshed = false;
            (Array.isArray(next.taskIds) ? next.taskIds : []).forEach((taskId) => {
                try {
                    refreshed = !!__tmRefreshVisibleTaskDetailForTask(taskId, {
                        forceRebuild: next.forceRebuild === true,
                        source: next.reason,
                    }) || refreshed;
                } catch (e) {
                }
            });
            // Structural projection already updates the main view (or schedules
            // its fallback). An absent/unrelated detail panel needs no main render.
            if (next.detailOnly) {
                return true;
            }
            if (!refreshed) {
                try {
                    refreshed = !!__tmRerenderCurrentViewInPlace(state.modal);
                } catch (e) {
                }
            }
            if (!refreshed) {
                try {
                    render();
                } catch (e) {
                }
            }
            return true;
        }
        try {
            __tmRefreshMainViewInPlace({
                withFilters: next.withFilters !== false,
                reason: next.reason,
                taskIds: next.taskIds,
                docIds: next.docIds,
                deferIfDetailBusy: !bypassBusyDetailDefer,
                allowMountedInactive,
            });
        } catch (e) {
            try {
                render();
            } catch (e2) {
            }
        }
        return true;
    }


    function __tmScheduleViewRefresh(detail = {}) {
        const incoming = __tmNormalizeViewRefreshDetail(detail);
        if (incoming.mode === 'detail') {
            try {
                __tmPerformViewRefresh(incoming);
            } catch (e) {
            }
            return true;
        }
        state.viewRefreshPending = __tmMergeViewRefreshDetail(state.viewRefreshPending, incoming);
if (state.viewRefreshTimer) {
            return true;
        }
        const refreshSeq = state.viewRefreshSeq = (Number(state.viewRefreshSeq) || 0) + 1;
        state.viewRefreshTimer = setTimeout(() => {
            if (refreshSeq !== Number(state.viewRefreshSeq)) return;
            state.viewRefreshTimer = 0;
            const next = state.viewRefreshPending;
            if (!next) {
                return;
            }
            const bypassTaskFieldDefer = next.bypassTaskFieldDefer === true || next.bypassDefer === true;
            const bypassScrollDefer = next.bypassScrollDefer === true || next.bypassDefer === true;
            const bypassInteractionDefer = next.bypassInteractionDefer === true || next.bypassDefer === true;
            const deferForTaskFieldWork = !bypassTaskFieldDefer && __tmShouldDeferTaskFieldRefreshWork();
            const deferForActiveScroll = !bypassScrollDefer && __tmShouldDeferMainViewRefreshForActiveScroll(next);
            if (deferForTaskFieldWork || deferForActiveScroll) {
                state.viewRefreshPending = __tmMergeViewRefreshDetail(state.viewRefreshPending, next);
if (deferForActiveScroll) {
                    try { __tmScheduleDeferredRefreshAfterScroll('view-refresh'); } catch (e) {}
                    return;
                }
                try { __tmFlushDeferredViewRefreshAfterTaskFieldWork('view-refresh'); } catch (e) {}
                return;
            }
            const interactionWait = (typeof __tmGetHighPriorityInteractionWaitMs === 'function')
                ? __tmGetHighPriorityInteractionWaitMs(32)
                : 0;
            if (!bypassInteractionDefer && interactionWait > 0) {
                state.viewRefreshPending = __tmMergeViewRefreshDetail(state.viewRefreshPending, next);
                state.viewRefreshTimer = setTimeout(() => {
                    if (refreshSeq !== Number(state.viewRefreshSeq)) return;
                    state.viewRefreshTimer = 0;
                    const pending = state.viewRefreshPending;
                    state.viewRefreshPending = null;
                    if (pending) __tmScheduleViewRefresh(pending);
                }, interactionWait);
                return;
            }
            const runRefresh = () => {
                if (refreshSeq !== Number(state.viewRefreshSeq)) return;
                const pending = state.viewRefreshPending;
                state.viewRefreshPending = null;
                if (!pending) return;
                try {
                    __tmPerformViewRefresh(pending);
                } catch (e) {}
            };
            try { requestAnimationFrame(runRefresh); } catch (e) { runRefresh(); }
        }, 24);
        return true;
    }

    function __tmScheduleListProjectionRefresh(detail = {}, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const next = __tmNormalizeViewRefreshDetail({
            ...(detail && typeof detail === 'object' ? detail : {}),
            mode: 'current',
            withFilters: true,
        });
        state.listProjectionRefreshPending = __tmMergeViewRefreshDetail(state.listProjectionRefreshPending, next);
const immediate = opts.immediate === true || Number(opts.delayMs) <= 0;
        if (immediate) {
            if (state.listProjectionRefreshTimer) {
                try { clearTimeout(state.listProjectionRefreshTimer); } catch (e) {}
                state.listProjectionRefreshTimer = 0;
            }
            const pending = state.listProjectionRefreshPending;
            state.listProjectionRefreshPending = null;
            if (!pending) return true;
__tmScheduleViewRefresh(pending);
            return true;
        }
        const waitMs = Math.max(120, Number(opts.delayMs) || 1000);
        if (state.listProjectionRefreshTimer) {
            try { clearTimeout(state.listProjectionRefreshTimer); } catch (e) {}
            state.listProjectionRefreshTimer = 0;
}
        state.listProjectionRefreshTimer = setTimeout(() => {
            state.listProjectionRefreshTimer = 0;
            const pending = state.listProjectionRefreshPending;
            state.listProjectionRefreshPending = null;
            if (!pending) return;
            if (String(state.viewMode || '').trim() !== 'list') {
return;
            }
__tmScheduleViewRefresh(pending);
        }, waitMs);
        return true;
    }

    function __tmRefreshMainViewInPlace(options = {}) {
        const withFilters = !(options && options.withFilters === false);
        const reason = String(options?.reason || '').trim() || 'main-view-refresh';
        const allowMountedInactive = options?.allowMountedInactive === true
            && state.modal instanceof Element
            && document.body.contains(state.modal);
        if (options?.deferIfDetailBusy !== false) {
            const barrier = __tmGetBusyTaskDetailBarrier();
            if (barrier) {
                __tmScheduleBusyDetailViewRefresh({
                    mode: 'current',
                    withFilters,
                    reason,
                    taskIds: options.taskIds,
                    docIds: options.docIds,
                });
                return;
            }
        }
        if (!state.modal || !document.body.contains(state.modal)) {
            return false;
        }
        if (typeof __tmIsPluginVisibleNow === 'function'
            && !__tmIsPluginVisibleNow()
            && !allowMountedInactive) {
            return false;
        }
        if (withFilters) __tmRecomputeTaskProjection({ reason });
        if (state.viewMode === 'calendar') {
            const refreshedInPlace = __tmRerenderCurrentViewInPlace(state.modal);
            if (!refreshedInPlace) render();
            return;
        }
        if (state.viewMode === 'timeline') {
            if (!__tmRerenderTimelineInPlace(state.modal, { taskIds: options.taskIds, reason })) render();
            return;
        }
        if (state.viewMode === 'checklist') {
            if (Array.isArray(options.taskIds) && options.taskIds.length) {
                __tmMarkChecklistProjectionGroupRefresh(options.taskIds);
            }
            __tmRenderChecklistPreserveScroll({ docIds: options.docIds, reason });
            return;
        }
        if (state.viewMode === 'kanban' || state.viewMode === 'comboBoard' || state.viewMode === 'whiteboard') {
            if ((state.viewMode === 'kanban' || state.viewMode === 'comboBoard')
                && globalThis.__tmTryRefreshKanbanColumns?.(state.modal, options.taskIds, { reason, docIds: options.docIds }) === true) return;
            if (!__tmRerenderCurrentViewInPlace(state.modal, { taskIds: options.taskIds, reason })) {
                render();
            }
            return;
        }
        if (state.viewMode !== 'calendar' && state.viewMode !== 'checklist') {
            if (!__tmRerenderListInPlace(state.modal, { taskIds: options.taskIds, reason })) render();
            return;
        }
        render();
    }

    const __tmTaskStateKernel = {
        getTask(taskId) {
            const tid = String(taskId || '').trim();
            if (!tid) return null;
            return globalThis.__tmTaskBoundary?.getTask?.(tid) || null;
        },
        snapshotTask(taskId) {
            const task = this.getTask(taskId);
            if (!task || typeof task !== 'object') return null;
            try {
                return JSON.parse(JSON.stringify(task));
            } catch (e) {
                return { ...task };
            }
        },
        patchTaskLocal(taskId, patch, options = {}) {
            const tid = String(taskId || '').trim();
            const nextPatch = (patch && typeof patch === 'object') ? patch : {};
            if (!tid || !Object.keys(nextPatch).length) return false;
            if (Object.prototype.hasOwnProperty.call(nextPatch, 'done')) {
                const doneValue = !!nextPatch.done;
                const statusPatch = Object.prototype.hasOwnProperty.call(nextPatch, 'customStatus')
                    ? { customStatus: String(nextPatch.customStatus || '').trim() }
                    : null;
                __tmApplyDoneOptimisticLocal(tid, doneValue, statusPatch, String(options.source || '').trim(), options);
                const restPatch = { ...nextPatch };
                delete restPatch.done;
                if (Object.keys(restPatch).length > 0) {
                    __tmApplyAttrPatchLocally(tid, restPatch, {
                        ...((options && typeof options === 'object') ? options : {}),
                        render: false,
                        withFilters: false,
                        source: String(options.source || 'task-local-done').trim() || 'task-local-done',
                    });
                }
                try {
                    __tmScheduleTaskSnapshotAfterLocalPatch?.(tid, nextPatch, {
                        ...((options && typeof options === 'object') ? options : {}),
                        source: String(options.source || 'task-local-done').trim() || 'task-local-done',
                    });
                } catch (e) {}
                return true;
            }
            if (Object.prototype.hasOwnProperty.call(nextPatch, 'customStatus')) {
                const statusId = String(nextPatch.customStatus || '').trim();
                if (statusId) {
                    const statusOption = __tmFindStatusOptionById(statusId);
                    const marker = __tmNormalizeCompatTaskStatusMarker(statusOption?.marker, __tmGuessStatusOptionDefaultMarker(statusOption));
                    __tmApplyTaskStatusLocalState(tid, statusId, marker, options);
                }
                const restPatch = { ...nextPatch };
                delete restPatch.customStatus;
                if (Object.keys(restPatch).length > 0) {
                    __tmApplyAttrPatchLocally(tid, restPatch, {
                        ...((options && typeof options === 'object') ? options : {}),
                        render: false,
                        withFilters: false,
                        source: String(options.source || 'task-local-status').trim() || 'task-local-status',
                    });
                }
                try {
                    __tmScheduleTaskSnapshotAfterLocalPatch?.(tid, nextPatch, {
                        ...((options && typeof options === 'object') ? options : {}),
                        source: String(options.source || 'task-local-status').trim() || 'task-local-status',
                    });
                } catch (e) {}
                return true;
            }
            __tmApplyAttrPatchLocally(tid, nextPatch, {
                ...((options && typeof options === 'object') ? options : {}),
                render: false,
                withFilters: false,
                source: String(options.source || 'task-local-attr').trim() || 'task-local-attr',
            });
            return true;
        },
        rollbackTaskLocal(taskId, inversePatch, options = {}) {
            const tid = String(taskId || '').trim();
            const prevPatch = (inversePatch && typeof inversePatch === 'object') ? inversePatch : {};
            if (!tid || !Object.keys(prevPatch).length) return false;
            if (Object.prototype.hasOwnProperty.call(prevPatch, 'done')) {
                __tmRollbackDoneOptimisticLocal(tid, prevPatch, String(options.source || '').trim(), options);
                const restPatch = { ...prevPatch };
                delete restPatch.done;
                if (Object.keys(restPatch).length > 0) {
                    __tmRollbackAttrPatchLocally(tid, restPatch, {
                        ...((options && typeof options === 'object') ? options : {}),
                        render: false,
                        withFilters: false,
                    });
                }
                return true;
            }
            if (Object.prototype.hasOwnProperty.call(prevPatch, 'customStatus')) {
                const statusId = String(prevPatch.customStatus || '').trim();
                if (statusId) {
                    const statusOption = __tmFindStatusOptionById(statusId);
                    const marker = __tmNormalizeCompatTaskStatusMarker(statusOption?.marker, __tmGuessStatusOptionDefaultMarker(statusOption));
                    __tmApplyTaskStatusLocalState(tid, statusId, marker, options);
                }
                const restPatch = { ...prevPatch };
                delete restPatch.customStatus;
                if (Object.keys(restPatch).length > 0) {
                    __tmRollbackAttrPatchLocally(tid, restPatch, {
                        ...((options && typeof options === 'object') ? options : {}),
                        render: false,
                        withFilters: false,
                    });
                }
                return true;
            }
            __tmRollbackAttrPatchLocally(tid, prevPatch, {
                ...((options && typeof options === 'object') ? options : {}),
                render: false,
                withFilters: false,
            });
            return true;
        },
    };

    function __tmGetPatchFieldKeys(patch = {}) {
        if (typeof __tmGetPatchFieldKeysForTaskPatch === 'function') {
            return __tmGetPatchFieldKeysForTaskPatch(patch);
        }
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        return Object.keys(nextPatch).filter((key) => Object.prototype.hasOwnProperty.call(nextPatch, key));
    }

    function __tmShouldSuppressChecklistDetailSaveRefresh(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const opts = (options && typeof options === 'object') ? options : {};
        const reason = String(opts.reason || '').trim();
        if (!tid || !Object.keys(nextPatch).length) return false;
        if (String(state.viewMode || '').trim() !== 'checklist') return false;
        if (reason !== 'detail-save' && reason !== 'detail-time-save') return false;
        if (!__tmAreTaskRuntimeIdsEquivalent(state.detailTaskId, tid)) return false;
        if (!(state.modal instanceof Element) || !document.body.contains(state.modal)) return false;
        if (!__tmIsChecklistSelectionContext(state.modal)) return false;
        if (typeof __tmDoesPatchNeedProjectionRefresh === 'function'
            && __tmDoesPatchNeedProjectionRefresh(tid, nextPatch, opts)) return false;
        return true;
    }

    function __tmDoesPatchAffectProjection(taskId, patch = {}) {
        return __tmAnalyzeTaskProjectionPatch(taskId, patch).projection === true;
    }

    function __tmGetCurrentProjectionRule() {
        try {
            if (typeof __tmGetCurrentRule === 'function') return __tmGetCurrentRule();
        } catch (e) {}
        try {
            const ruleId = String(state?.currentRule || '').trim();
            const rules = Array.isArray(state?.filterRules) ? state.filterRules : [];
            return ruleId ? (rules.find((rule) => String(rule?.id || '').trim() === ruleId) || null) : null;
        } catch (e) {
            return null;
        }
    }

    function __tmBuildTaskProjectionContext(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const isCustomBoardMode = String(state.viewMode || '').trim() === __TM_CUSTOM_BOARD_VIEW_MODE;
        const activeBoardSet = isCustomBoardMode && typeof __tmGetActiveCustomBoardSet === 'function'
            ? __tmGetActiveCustomBoardSet()
            : null;
        const customBoardRules = isCustomBoardMode
            ? (Array.isArray(activeBoardSet?.boards) ? activeBoardSet.boards : [])
                .map((board) => (Array.isArray(state.filterRules) ? state.filterRules : [])
                    .find((rule) => String(rule?.id || '').trim() === String(board?.ruleId || '').trim()))
                .filter(Boolean)
            : [];
        const baseRule = opts.rule || (isCustomBoardMode ? null : __tmGetCurrentProjectionRule());
        const projectionRule = isCustomBoardMode
            ? {
                conditions: customBoardRules.flatMap((rule) => Array.isArray(rule?.conditions) ? rule.conditions : []),
                sort: customBoardRules.flatMap((rule) => Array.isArray(rule?.sort) ? rule.sort : []),
            }
            : baseRule;
        let kanbanMode = '';
        try { kanbanMode = typeof __tmGetKanbanBoardMode === 'function' ? String(__tmGetKanbanBoardMode() || '').trim() : ''; } catch (e) {}
        let kanbanCardFields = [];
        try { kanbanCardFields = typeof __tmGetTaskCardFieldList === 'function' ? __tmGetTaskCardFieldList('kanban') : []; } catch (e) {}
        const groupMode = state.groupByDocName
            ? 'doc'
            : (state.groupByTaskName
                ? 'task'
                : (state.groupByTime ? 'time' : (state.quadrantEnabled ? 'quadrant' : 'none')));
        return {
            rule: projectionRule,
            viewMode: isCustomBoardMode ? 'kanban' : String(state.viewMode || '').trim(),
            groupMode,
            searchActive: !!String(state.searchKeyword || '').trim(),
            dateFilterActive: globalThis.__tmDateFilter?.active() === true,
            searchFields: __tmGetTaskSearchFields(),
            kanbanMode,
            kanbanCardFields: Array.isArray(kanbanCardFields) ? kanbanCardFields : [],
        };
    }

    function __tmAnalyzeTaskProjectionPatch(taskId, patch = {}, options = {}) {
        const engine = globalThis.__tmTaskProjectionEngine;
        if (!engine || typeof engine.analyzePatch !== 'function') {
            const changedFields = __tmGetPatchFieldKeys(patch);
            return {
                changedFields,
                filter: changedFields.length > 0,
                sort: changedFields.length > 0,
                group: changedFields.length > 0,
                projection: changedFields.length > 0,
                calendar: changedFields.length > 0,
                requiresClosure: changedFields.length > 0,
            };
        }
        const context = __tmBuildTaskProjectionContext(options);
        const task = globalThis.__tmTaskStore?.getProjected?.(taskId) || globalThis.__tmTaskBoundary?.getTask?.(taskId);
        if (SettingsStore.data.completedTasksInlineInGroups !== true && __tmIsTaskDoneForTailGroup(task)) {
            context.completedTasksGroupBy = __tmNormalizeCompletedTasksGroupBy(SettingsStore.data.completedTasksGroupBy);
        }
        return engine.analyzePatch(patch, context);
    }

    function __tmDoesPatchAffectCurrentGroupOrOrder(taskId, patch = {}, options = {}) {
        const analysis = __tmAnalyzeTaskProjectionPatch(taskId, patch, options);
        return analysis.sort === true || analysis.group === true || analysis.filter === true;
    }

    function __tmDoesPatchAffectCurrentFilter(taskId, patch = {}) {
        return __tmAnalyzeTaskProjectionPatch(taskId, patch).filter === true;
    }

    function __tmShouldDeferTaskFieldRefreshWork() {
        return !!(
            state.isRefreshing
            || state.visibleResumeSyncInFlight
            || __tmTxTaskRefreshInFlight
            || __tmTabEnterAutoRefreshInFlight
        );
    }

    function __tmBuildListProjectionRefreshScheduleOptions(patch = {}, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        return { immediate: true, delayMs: 0 };
    }

    function __tmDoesPatchNeedProjectionRefresh(taskId, patch = {}, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        return __tmAnalyzeTaskProjectionPatch(taskId, patch, opts).projection === true;
    }

    function __tmShouldRefreshWithFiltersForPatch(taskId, patch = {}, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.withFilters === true) return true;
        return __tmDoesPatchNeedProjectionRefresh(taskId, patch, opts);
    }

    function __tmPatchAffectsCalendar(patch = {}) {
        return __tmAnalyzeTaskProjectionPatch('', patch).calendar === true;
    }

    function __tmArmChecklistRenderGuard(reason = '', ttlMs = 420) {
        const mode = String(state.viewMode || '').trim();
        if (mode !== 'checklist') return false;
        if (!(state.modal instanceof Element) || !document.body.contains(state.modal)) return false;
        state.__tmChecklistRenderGuardUntil = Date.now() + Math.max(120, Number(ttlMs) || 420);
        state.__tmChecklistRenderGuardReason = String(reason || '').trim() || 'unknown';
return true;
    }

    function __tmShouldUseChecklistProjectionRefreshForPatch(taskId, patch = {}) {
        const tid = String(taskId || '').trim();
        const keys = __tmGetPatchFieldKeys(patch);
        if (!tid || !keys.length) return false;
        return __tmDoesPatchAffectCurrentGroupOrOrder(tid, patch)
            || __tmDoesPatchAffectCurrentFilter(tid, patch);
    }

    function __tmIsChecklistProjectionContext() {
        if (String(state.viewMode || '').trim() !== 'checklist') return false;
        if (!(state.modal instanceof Element) || !document.body.contains(state.modal)) return false;
        return true;
    }

    function __tmGetChecklistProjectionRefreshDelayMs() {
        return 0;
    }

    function __tmScheduleChecklistDeferredProjectionRefresh(taskId, patch = {}, reason = '', delayMs = __tmGetChecklistProjectionRefreshDelayMs(), options = {}) {
        const tid = String(taskId || '').trim();
        const opts = (options && typeof options === 'object') ? options : {};
        if (!tid) return false;
        if (!__tmIsChecklistProjectionContext()) return false;
        if (!__tmShouldUseChecklistProjectionRefreshForPatch(tid, patch)) return false;
        const immediateProjection = opts.fastProjectionApplied !== true
            && (__tmGetPatchFieldKeys(patch).includes('pinned') || Number(delayMs) <= 0);
        try {
            state.__tmChecklistItemsOnlyRefreshUntil = 0;
            state.__tmChecklistItemsOnlyRefreshReason = '';
            state.__tmChecklistItemsOnlyRefreshTaskIds = [];
        } catch (e) {}
        const nextDetail = {
            mode: 'current',
            withFilters: true,
            reason: String(reason || 'checklist-projection').trim() || 'checklist-projection',
            taskIds: [tid],
            bypassTaskFieldDefer: immediateProjection,
            bypassScrollDefer: immediateProjection,
            bypassInteractionDefer: immediateProjection,
        };
        state.__tmChecklistProjectionRefreshPending = __tmMergeViewRefreshDetail(
            state.__tmChecklistProjectionRefreshPending,
            nextDetail,
        );
        if (state.__tmChecklistProjectionRefreshTimer) {
            try { clearTimeout(state.__tmChecklistProjectionRefreshTimer); } catch (e) {}
            state.__tmChecklistProjectionRefreshTimer = 0;
        }
        const waitMs = 0;
        state.__tmChecklistProjectionRefreshTimer = setTimeout(() => {
            state.__tmChecklistProjectionRefreshTimer = 0;
            const pending = state.__tmChecklistProjectionRefreshPending;
            state.__tmChecklistProjectionRefreshPending = null;
            if (!pending) return;
            if (!__tmIsChecklistProjectionContext()) return;
            try { __tmMarkChecklistProjectionGroupRefresh(pending.taskIds); } catch (e) {}
            const nextReason = String(pending.reason || reason || 'checklist-projection').trim() || 'checklist-projection';
            __tmScheduleViewRefresh({
                ...pending,
                withFilters: true,
                reason: `${nextReason}-deferred`,
            });
        }, waitMs);
        return true;
    }

    function __tmShouldFallbackTaskFieldPatch(taskId, patch = {}, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const patchKeys = __tmGetPatchFieldKeys(patch);
        const viewMode = String(state.viewMode || '').trim();
        if (__tmShouldSuppressChecklistDetailSaveRefresh(taskId, patch, opts)) {
return false;
        }
        const checklistOrListSimpleDonePatch = (viewMode === 'checklist' || viewMode === 'list')
            && patchKeys.length > 0
            && patchKeys.every((key) => key === 'done' || key === 'customStatus' || key === 'taskCompleteAt')
            && !state.groupByTime
            && !state.groupByTaskName
            && !state.quadrantEnabled;
        if (checklistOrListSimpleDonePatch) {
            const completionVisibilityMayChange = state.showCompletedTasks !== true
                && patchKeys.some((key) => key === 'done' || key === 'customStatus');
            if (!completionVisibilityMayChange) return false;
        }
        if (__tmDoesPatchAffectProjection(taskId, patch)) return true;
        return false;
    }

    function __tmScheduleTaskProjectionRefresh(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const opts = (options && typeof options === 'object') ? options : {};
        if (!tid || !Object.keys(nextPatch).length) return false;
        const viewMode = String(state.viewMode || '').trim();
        const reason = String(opts.reason || 'task-field-projection').trim() || 'task-field-projection';
        const immediateProjection = opts.fastProjectionApplied !== true
            && (opts.immediateProjectionRefresh === true || __tmGetPatchFieldKeys(nextPatch).includes('pinned'));
        const refreshWithFilters = opts.withFilters === true
            || __tmDoesPatchNeedProjectionRefresh(tid, nextPatch, opts);
        if (viewMode === 'checklist'
            && refreshWithFilters
            && __tmScheduleChecklistDeferredProjectionRefresh(
                tid,
                nextPatch,
                reason,
                immediateProjection ? 0 : __tmGetChecklistProjectionRefreshDelayMs(),
                { fastProjectionApplied: opts.fastProjectionApplied === true },
            )) {
            return true;
        }
        if (refreshWithFilters && (viewMode === 'list' || viewMode === 'checklist')) {
            try { state.listDomRenderSignature = ''; } catch (e) {}
        }
        if (viewMode === 'list' && refreshWithFilters) {
            return __tmScheduleListProjectionRefresh({
                mode: 'current',
                withFilters: true,
                reason,
                taskIds: [tid],
            }, immediateProjection
                ? { immediate: true, delayMs: 0 }
                : __tmBuildListProjectionRefreshScheduleOptions(nextPatch, opts));
        }
        return __tmScheduleViewRefresh({
            mode: 'current',
            withFilters: refreshWithFilters,
            reason,
            taskIds: [tid],
            bypassTaskFieldDefer: immediateProjection,
            bypassScrollDefer: immediateProjection,
            bypassInteractionDefer: immediateProjection,
        });
    }

    const __tmOptimisticProjectionFramePending = new Map();
    let __tmOptimisticProjectionFrame = 0;
    const __TM_PROJECTION_INPUT_YIELD_MAX_MS = 300;

    function __tmScheduleOptimisticProjectionFrame(viewMode, taskId, patch = {}) {
        const mode = String(viewMode || '').trim();
        const tid = String(taskId || '').trim();
        if (!tid || !['checklist', 'kanban'].includes(mode)) return false;
        const key = `${mode}:${tid}`;
        const previous = __tmOptimisticProjectionFramePending.get(key);
        __tmOptimisticProjectionFramePending.set(key, {
            mode,
            taskId: tid,
            patch: {
                ...((previous?.patch && typeof previous.patch === 'object') ? previous.patch : {}),
                ...((patch && typeof patch === 'object') ? patch : {}),
            },
        });
        if (__tmOptimisticProjectionFrame) return true;
        const scheduledAt = Date.now();

        const run = () => {
            try {
                if (navigator?.scheduling?.isInputPending?.({ includeContinuous: true })
                    && Date.now() - scheduledAt < __TM_PROJECTION_INPUT_YIELD_MAX_MS) {
                    __tmOptimisticProjectionFrame = requestAnimationFrame(run);
                    return;
                }
            } catch (e) {}
            __tmOptimisticProjectionFrame = 0;
            const entries = Array.from(__tmOptimisticProjectionFramePending.values());
            __tmOptimisticProjectionFramePending.clear();
            if (!entries.length) return;
            let filtersApplied = false;
            try {
                __tmRecomputeTaskProjection({ reason: 'optimistic-projection-frame' });
                filtersApplied = true;
            } catch (e) {}
            entries.forEach((entry) => {
                if (String(state.viewMode || '').trim() !== entry.mode) return;
                let applied = false;
                if (filtersApplied && entry.mode === 'checklist') {
                    applied = __tmTryApplyChecklistOptimisticProjectionInPlace(entry.taskId, entry.patch, { filtersApplied: true });
                } else if (filtersApplied && entry.mode === 'kanban') {
                    applied = __tmTryApplyKanbanOptimisticProjectionInPlace(entry.taskId, entry.patch, { filtersApplied: true });
                }
                if (!applied && entry.mode === 'kanban') {
                    try {
                        applied = globalThis.__tmTryReconcileKanbanParentCards?.(
                            state.modal,
                            [entry.taskId],
                        ) === true;
                    } catch (e) {}
                }
                if (applied) return;
                __tmScheduleViewRefresh({
                    mode: 'current',
                    withFilters: !filtersApplied,
                    reason: `${entry.mode}-projection-frame-fallback`,
                    taskIds: [entry.taskId],
                    bypassTaskFieldDefer: true,
                    bypassScrollDefer: false,
                    bypassInteractionDefer: true,
                });
            });
        };
        try {
            __tmOptimisticProjectionFrame = requestAnimationFrame(run);
        } catch (e) {
            __tmOptimisticProjectionFrame = setTimeout(run, 0);
        }
        return true;
    }

    function __tmCollectChecklistProjectionDomBlock(item) {
        if (!(item instanceof HTMLElement)) return [];
        const block = [];
        const baseDepth = Math.max(0, Number(item.getAttribute('data-depth')) || 0);
        let cursor = item;
        while (cursor instanceof HTMLElement) {
            if (cursor !== item && cursor.classList.contains('tm-checklist-group')) break;
            if (cursor !== item && cursor.classList.contains('tm-checklist-item')) {
                const depth = Math.max(0, Number(cursor.getAttribute('data-depth')) || 0);
                if (depth <= baseDepth) break;
            }
            const next = cursor.nextElementSibling;
            block.push(cursor);
            cursor = next;
        }
        return block;
    }

    function __tmSetChecklistProjectionDomBlockVisibility(block, visibleTaskIds, forceHidden = false) {
        const visibleIds = visibleTaskIds instanceof Set ? visibleTaskIds : new Set();
        (Array.isArray(block) ? block : []).forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            let visible = !forceHidden;
            if (visible && node.classList.contains('tm-checklist-item')) {
                visible = visibleIds.has(String(node.getAttribute('data-id') || '').trim());
            } else if (visible && node.classList.contains('tm-task-drop-gap')) {
                visible = visibleIds.has(String(node.getAttribute('data-target-task-id') || '').trim());
            }
            node.hidden = !visible;
            if (visible) node.removeAttribute('aria-hidden');
            else node.setAttribute('aria-hidden', 'true');
        });
    }

    function __tmTaskPlacementMatchesDom(node, task) {
        if (!(node instanceof Element) || !task) return false;
        return node.getAttribute('data-tm-placement-doc') === String(task.docId || task.root_id || '').trim()
            && node.getAttribute('data-tm-placement-parent') === String(task.parentTaskId || task.parent_task_id || '').trim();
    }

    function __tmTryApplyChecklistOptimisticProjectionInPlace(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const modal = state.modal instanceof Element ? state.modal : null;
        if (!tid || String(state.viewMode || '').trim() !== 'checklist' || !modal) return false;
        const item = modal.querySelector(`.tm-checklist-item[data-id="${CSS.escape(tid)}"]`);
        if (!(item instanceof HTMLElement)) return false;
        // Reconcile every old group before attempting to move a duplicated row.
        if (modal.querySelectorAll(`.tm-checklist-item[data-id="${CSS.escape(tid)}"]`).length > 1) return false;
        const detailTaskId = String(state.detailTaskId || state.kanbanDetailTaskId || '').trim();
        if (options?.filtersApplied !== true) return __tmScheduleOptimisticProjectionFrame('checklist', tid, patch);
        if (options?.structural === true) {
            const task = globalThis.__tmTaskStore?.getProjected?.(tid) || __tmTaskStateKernel.getTask(tid);
            // A row reorder cannot rebuild the old/new parent disclosure wrappers.
            if (!__tmTaskPlacementMatchesDom(item, task)) return false;
        }

        const rows = __tmBuildTaskRowModel();
        const taskRows = [];
        const groupCounts = new Map();
        let groupKey = '';
        let groupKind = '';
        rows.forEach((row) => {
            if (row?.type === 'group') {
                groupKey = String(row.key || '').trim();
                groupKind = String(row.kind || '').trim();
                if (groupKey) groupCounts.set(groupKey, Math.max(0, Number(row.count) || 0));
                return;
            }
            if (row?.type !== 'task') return;
            taskRows.push({
                id: String(row.id || '').trim(),
                depth: Math.max(0, Number(row.depth) || 0),
                groupKey,
                groupKind,
            });
        });
        // Moving the last row can remove both a subgroup and its parent header.
        // Let the grouped renderer reconcile those shells before moving nodes.
        if (Array.from(modal.querySelectorAll('.tm-checklist-group[data-group-key]'))
            .some((header) => !groupCounts.has(String(header.getAttribute('data-group-key') || '').trim()))) {
            return false;
        }
        const visibleTaskIds = new Set(taskRows.map((row) => row.id).filter(Boolean));
        const block = __tmCollectChecklistProjectionDomBlock(item);
        const targetIndex = taskRows.findIndex((row) => row.id === tid);
        if (targetIndex < 0) return false;
        __tmSetChecklistProjectionDomBlockVisibility(block, visibleTaskIds, false);

        const target = taskRows[targetIndex];
        const currentItems = modal.querySelector('.tm-checklist-items');
        if (!(currentItems instanceof HTMLElement)) return false;
        const compactChecklist = item.closest('.tm-checklist-pane--compact') instanceof Element;
        let targetContainer = null;
        if (target.groupKey) {
            const header = currentItems.querySelector(`.tm-checklist-group[data-group-key="${CSS.escape(target.groupKey)}"]`);
            const card = header?.closest?.('.tm-checklist-group-card');
            targetContainer = card?.querySelector?.(':scope > .tm-checklist-group-card-items') || null;
        }
        // Compact mode requires every grouped task to stay inside its card. If
        // the optimistic patch creates a new group, let the immediate grouped
        // refresh build that card instead of leaving a temporary root row.
        if (compactChecklist && target.groupKey && !(targetContainer instanceof HTMLElement)) {
            return false;
        }
        let fallbackAnchor = null;
        if (!(targetContainer instanceof HTMLElement)
            && (target.groupKind === 'pinned' || target.groupKind === 'normal')) {
            targetContainer = currentItems;
            fallbackAnchor = target.groupKind === 'pinned' ? currentItems.firstElementChild : null;
        }

        const findTaskNode = (id) => modal.querySelector(`.tm-checklist-item[data-id="${CSS.escape(String(id || '').trim())}"]`);
        let nextTaskRow = null;
        for (let index = targetIndex + 1; index < taskRows.length; index += 1) {
            if (taskRows[index].groupKey !== target.groupKey) break;
            if (taskRows[index].depth > target.depth) continue;
            nextTaskRow = taskRows[index];
            break;
        }
        let nextNode = nextTaskRow ? findTaskNode(nextTaskRow.id) : null;
        if (nextTaskRow && !(nextNode instanceof HTMLElement)) {

            return false;
        }
        // Compact checklists keep every heading and its tasks in one shared
        // document-card body. If the moving task is last in its heading, the
        // next heading is the boundary; appending to the card would move it
        // after unrelated headings until the next full render.
        if (!(nextNode instanceof HTMLElement)) {
            const targetRowIndex = rows.findIndex((row) => (
                row?.type === 'task' && String(row.id || '').trim() === tid
            ));
            for (let index = targetRowIndex + 1; index >= 0 && index < rows.length; index += 1) {
                const row = rows[index];
                if (row?.type !== 'group') continue;
                const boundaryKey = String(row.key || '').trim();
                if (!boundaryKey || boundaryKey === target.groupKey) continue;
                nextNode = Array.from(targetContainer.children || []).find((node) => (
                    node instanceof HTMLElement
                    && node.classList.contains('tm-checklist-group')
                    && String(node.getAttribute('data-group-key') || '').trim() === boundaryKey
                )) || null;
                break;
            }
        }
        if (nextNode instanceof HTMLElement) {
            targetContainer = targetContainer || nextNode.parentElement;
        }
        if (!(targetContainer instanceof HTMLElement)) {
            for (let index = targetIndex - 1; index >= 0; index -= 1) {
                if (taskRows[index].groupKey !== target.groupKey) break;
                const candidate = findTaskNode(taskRows[index].id);
                if (candidate instanceof HTMLElement) {
                    targetContainer = candidate.parentElement;
                    break;
                }
            }
        }
        if (!(targetContainer instanceof HTMLElement)) return false;
        if (!(nextNode instanceof HTMLElement) && fallbackAnchor instanceof HTMLElement) nextNode = fallbackAnchor;

        const sourceContainer = item.parentElement;
        const sourceGroupCard = item.closest('.tm-checklist-group-card');
        if (!(sourceContainer instanceof HTMLElement)) return false;
        const baseDepth = Math.max(0, Number(item.getAttribute('data-depth')) || 0);
        if (nextNode instanceof Node && nextNode.parentNode !== targetContainer) return false;
        if (nextNode instanceof Node && block.includes(nextNode)) return false;
        const depthDelta = target.depth - baseDepth;
        if (depthDelta !== 0) {
            block.forEach((node) => {
                if (!(node instanceof HTMLElement) || !node.hasAttribute('data-depth')) return;
                const nextDepth = Math.max(0, (Number(node.getAttribute('data-depth')) || 0) + depthDelta);
                node.setAttribute('data-depth', String(nextDepth));
                if (!node.classList.contains('tm-checklist-item')) return;
                if (compactChecklist) {
                    node.style.setProperty('--tm-checklist-compact-indent', `${nextDepth * 14}px`);
                } else {
                    node.style.marginLeft = `${nextDepth * 22}px`;
                }
            });
        }
        const fragment = document.createDocumentFragment();
        block.forEach((node) => fragment.appendChild(node));
        targetContainer.insertBefore(fragment, nextNode instanceof Node ? nextNode : null);
        groupCounts.forEach((count, key) => {
            const header = currentItems.querySelector(`.tm-checklist-group[data-group-key="${CSS.escape(key)}"]`);
            const badge = header?.querySelector?.(':scope > .tm-badge--count');
            if (badge instanceof HTMLElement) badge.textContent = String(count);
        });
        if (sourceGroupCard instanceof HTMLElement
            && sourceGroupCard !== item.closest('.tm-checklist-group-card')
            && !sourceGroupCard.querySelector('.tm-checklist-group[data-group-kind="quadrant"]')
            && !sourceGroupCard.querySelector('.tm-checklist-item[data-id]')) {
            sourceGroupCard.remove();
        }
        try { state.listDomRenderSignature = ''; } catch (e) {}

        return true;
    }

    function __tmGetProjectedDirectChildStats(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return { total: 0, completed: 0, percent: 0 };
        let children = [];
        let resolvedByStore = false;
        try {
            const projectedChildren = globalThis.__tmTaskStore?.listProjectedDirectChildren?.(tid);
            if (Array.isArray(projectedChildren)) {
                children = projectedChildren;
                resolvedByStore = true;
            }
        } catch (e) {}
        if (!resolvedByStore) {
            const task = globalThis.__tmTaskStore?.getProjected?.(tid) || __tmTaskStateKernel.getTask(tid);
            children = Array.isArray(task?.children) ? task.children : [];
        }
        const total = children.length;
        // 放弃的子任务计入父任务进度，但不改变任务自身的完成状态。
        const completed = children.reduce((count, child) => (
            count + ((__tmIsTaskCompletedForProjection(child)
                || (typeof __tmIsTaskCanceled === 'function' && __tmIsTaskCanceled(child))) ? 1 : 0)
        ), 0);
        return {
            total,
            completed,
            percent: total > 0 ? Math.round((completed / total) * 100) : 0,
        };
    }

    function __tmSyncTaskSubtaskSummaryInPlace(taskId, rootInput = null) {
        const tid = String(taskId || '').trim();
        const roots = new Set();
        const addRoot = (root) => {
            if (root instanceof Element) roots.add(root);
        };
        addRoot(rootInput instanceof Element ? rootInput : state.modal);
        try {
            if (typeof __tmCollectVisibleTaskDetailRoots === 'function') {
                __tmCollectVisibleTaskDetailRoots().forEach(addRoot);
            }
        } catch (e) {}
        if (!tid || !roots.size) return false;
        const stats = __tmGetProjectedDirectChildStats(tid);
        const escapedId = CSS.escape(tid);
        let touched = false;
        const countNodes = new Set();
        const progressNodes = new Set();
        roots.forEach((root) => {
            root.querySelectorAll(`[data-tm-subtask-count-owner="${escapedId}"]`).forEach((node) => countNodes.add(node));
            root.querySelectorAll(`[data-tm-subtask-progress-owner="${escapedId}"]`).forEach((node) => progressNodes.add(node));
            root.querySelectorAll(`[data-tm-subtask-hidden-note-owner="${escapedId}"]`).forEach((note) => {
                note.hidden = stats.total === 0 || stats.completed !== stats.total;
                touched = true;
            });
        });
        countNodes.forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            const format = String(node.getAttribute('data-tm-subtask-count-format') || 'ratio').trim();
            const remaining = Math.max(0, stats.total - stats.completed);
            if (format === 'remaining') {
                node.textContent = String(remaining);
                node.hidden = remaining === 0;
                node.title = __tmT("task.tasksDoneRemaining", { total: stats.total, completed: stats.completed, remaining: remaining });
            } else {
                node.textContent = node.classList.contains('tm-checklist-meta-chip')
                    ? __tmT("task.subtasks", { completed: stats.completed, total: stats.total })
                    : `${stats.completed}/${stats.total}`;
            }
            touched = true;
        });
        progressNodes.forEach((node) => {
            if (!(node instanceof HTMLElement)) return;
            const progressKind = String(node.getAttribute('data-tm-subtask-progress-kind') || '').trim();
            if (node.classList.contains('tm-checklist-item') || progressKind === 'background') {
                const compact = node.closest('.tm-checklist-pane--compact') instanceof Element;
                const progressColor = __tmGetEffectiveProgressBarColor(__tmIsDarkMode());
                if (node.classList.contains('tm-checklist-item') && compact) {
                    node.style.setProperty('--tm-checklist-progress-color', progressColor);
                    node.style.setProperty('--tm-checklist-progress-percent', `${stats.percent}%`);
                } else if (stats.percent > 0) {
                    node.style.backgroundImage = `linear-gradient(90deg, ${progressColor} ${stats.percent}%, transparent ${stats.percent}%)`;
                    node.style.backgroundRepeat = 'no-repeat';
                    node.style.backgroundSize = '100% 3px';
                    node.style.backgroundPosition = 'left bottom';
                } else {
                    node.style.removeProperty('background-image');
                    node.style.removeProperty('background-repeat');
                    node.style.removeProperty('background-size');
                    node.style.removeProperty('background-position');
                }
            } else {
                node.style.width = `${stats.percent}%`;
                if (progressKind === 'inline') {
                    const progress = node.closest('.tm-checklist-subtask-progress');
                    if (progress) {
                        progress.setAttribute('aria-valuemax', String(stats.total));
                        progress.setAttribute('aria-valuenow', String(stats.completed));
                        progress.classList.toggle('tm-checklist-subtask-progress--complete', stats.total > 0 && stats.completed === stats.total);
                        progress.hidden = stats.total <= 0;
                    }
                }
            }
            touched = true;
        });
        try {
            if (typeof __tmDispatchTaskSubtaskSummaryUpdated === 'function') {
                __tmDispatchTaskSubtaskSummaryUpdated(tid, stats);
            }
        } catch (e) {}
        return touched;
    }

    function __tmGetKanbanProjectionColumnId(column) {
        const col = column instanceof HTMLElement ? column : null;
        if (!col) return '';
        return String(
            col.getAttribute('data-status')
            || col.getAttribute('data-time')
            || col.getAttribute('data-quadrant')
            || col.getAttribute('data-doc')
            || col.getAttribute('data-heading')
            || col.getAttribute('data-col-key')
            || ''
        ).trim();
    }

    function __tmGetKanbanQuadrantProjectionId(task) {
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!taskLike) return '__unmatched__';
        if (typeof __tmCreateTaskCardGroupingContext === 'function') {
            return String(__tmCreateTaskCardGroupingContext().resolveQuadrantRule(taskLike)?.id || '__unmatched__').trim() || '__unmatched__';
        }
        const priority = String(taskLike.priority || '').trim().toLowerCase();
        const importance = (priority === 'a' || priority === '高' || priority === 'high')
            ? 'high'
            : ((priority === 'b' || priority === '中' || priority === 'medium')
                ? 'medium'
                : ((priority === 'c' || priority === '低' || priority === 'low') ? 'low' : 'none'));
        let diffDays = NaN;
        try { diffDays = Number(__tmGetTaskTimePriorityInfo(taskLike)?.diffDays); } catch (e) {}
        const timeRange = !Number.isFinite(diffDays)
            ? 'nodate'
            : (diffDays < 0
                ? 'overdue'
                : (diffDays <= 7 ? 'within7days' : (diffDays <= 15 ? 'within15days' : (diffDays <= 30 ? 'within30days' : 'beyond30days'))));
        const rules = Array.isArray(SettingsStore.data?.quadrantConfig?.rules) ? SettingsStore.data.quadrantConfig.rules : [];
        const matched = rules.find((rule) => {
            if (!Array.isArray(rule?.importance) || !rule.importance.includes(importance)) return false;
            if (Array.isArray(rule?.timeRanges) && rule.timeRanges.includes(timeRange)) return true;
            return Number.isFinite(diffDays) && Array.isArray(rule?.timeRanges) && rule.timeRanges.some((range) => {
                const raw = String(range || '').trim();
                if (!raw.startsWith('beyond') || raw === 'beyond30days') return false;
                const days = parseInt(raw.replace('beyond', '').replace('days', ''), 10);
                return Number.isFinite(days) && diffDays > days;
            });
        });
        return String(matched?.id || '__unmatched__').trim() || '__unmatched__';
    }

    function __tmGetKanbanTimeProjectionKey(task) {
        let diffDays = NaN;
        try {
            diffDays = Number(__tmGetTaskTimePriorityInfo(task)?.diffDays);
        } catch (e) {}
        if (!Number.isFinite(diffDays)) return 'pending';
        if (diffDays < 0) return 'overdue';
        if (diffDays === 0) return 'today';
        if (diffDays === 1) return 'tomorrow';
        if (diffDays === 2) return 'after_tomorrow';
        if (diffDays >= 16) return 'farther';
        return `days_${diffDays}`;
    }

    function __tmFindKanbanProjectionColumn(modal, task, sourceColumn) {
        const root = modal instanceof Element ? modal : null;
        const source = sourceColumn instanceof HTMLElement ? sourceColumn : null;
        if (!root || !source || !task) return null;
        const doneColumn = root.querySelector('.tm-kanban-col[data-kind="status"][data-status="__done__"]');
        if (__tmIsTaskDoneForTailGroup(task) && doneColumn instanceof HTMLElement) return doneColumn;
        const kind = String(source.getAttribute('data-kind') || '').trim();
        if (kind === 'status') {
            const statusId = String(__tmResolveTaskStatusId(task) || '').trim();
            const target = statusId
                ? root.querySelector(`.tm-kanban-col[data-kind="status"][data-status="${CSS.escape(statusId)}"]`)
                : null;
            if (target instanceof HTMLElement) return target;
            return String(source.getAttribute('data-status') || '').trim() === statusId ? source : null;
        }
        if (kind === 'time') {
            const timeKey = __tmGetKanbanTimeProjectionKey(task);
            const target = root.querySelector(`.tm-kanban-col[data-kind="time"][data-time="${CSS.escape(timeKey)}"]`);
            if (target instanceof HTMLElement) return target;
            return String(source.getAttribute('data-time') || '').trim() === timeKey ? source : null;
        }
        if (kind === 'quadrant') {
            const quadrantId = __tmGetKanbanQuadrantProjectionId(task);
            const target = root.querySelector(`.tm-kanban-col[data-kind="quadrant"][data-quadrant="${CSS.escape(quadrantId)}"]`);
            if (target instanceof HTMLElement) return target;
            return String(source.getAttribute('data-quadrant') || '').trim() === quadrantId ? source : null;
        }
        if (kind === 'doc') {
            const docId = String(task?.root_id || task?.docId || '').trim();
            const target = docId
                ? root.querySelector(`.tm-kanban-col[data-kind="doc"][data-doc="${CSS.escape(docId)}"]`)
                : null;
            if (target instanceof HTMLElement) return target;
            return String(source.getAttribute('data-doc') || '').trim() === docId ? source : null;
        }
        if (kind === 'heading-name') {
            const key = __tmGetHeadingNameKey(task);
            return root.querySelector(`.tm-kanban-col[data-kind="heading-name"][data-col-key="${CSS.escape(key)}"]`);
        }
        if (kind === 'heading') {
            const docId = String(task?.root_id || task?.docId || '').trim();
            const headingId = String(task?.h2Id || task?.headingId || '__none__').trim() || '__none__';
            const target = root.querySelector(
                `.tm-kanban-col[data-kind="heading"][data-doc="${CSS.escape(docId)}"][data-heading="${CSS.escape(headingId)}"]`
            );
            if (target instanceof HTMLElement) return target;
            const sourceMatches = String(source.getAttribute('data-doc') || '').trim() === docId
                && String(source.getAttribute('data-heading') || '').trim() === headingId;
            return sourceMatches ? source : null;
        }
        return source;
    }

    function __tmGetKanbanPinnedProjectionGroupKey(column) {
        const columnId = __tmGetKanbanProjectionColumnId(column);
        if (!columnId) return '';
        const quadrantBoardMode = typeof __tmGetKanbanBoardMode === 'function'
            && __tmGetKanbanBoardMode() === 'quadrant';
        let kind = 'ungrouped';
        if (state.groupByDocName && column.dataset.kind !== 'heading-name') kind = 'doc';
        else if (state.groupByTime) kind = 'time';
        else if (state.quadrantEnabled && !quadrantBoardMode) kind = 'quadrant';
        else if (state.groupByTaskName) kind = 'task';
        return `kanban_${columnId}_${kind}_pinned`;
    }

    function __tmEnsureKanbanPinnedProjectionContainer(column) {
        const col = column instanceof HTMLElement ? column : null;
        const body = col?.querySelector?.(':scope > .tm-kanban-col-body');
        if (!(body instanceof HTMLElement)) return null;
        const groupKey = __tmGetKanbanPinnedProjectionGroupKey(col);
        if (!groupKey) return null;
        const currentTitle = body.querySelector(`.tm-kanban-group-title[data-group-key="${CSS.escape(groupKey)}"]`);
        const currentItems = currentTitle?.closest?.('.tm-kanban-group')?.querySelector?.(':scope > [data-tm-kanban-group-items]');
        if (currentItems instanceof HTMLElement) return currentItems;

        const group = document.createElement('div');
        group.className = 'tm-kanban-group';
        group.setAttribute('data-tm-kanban-optimistic-pinned-group', '1');
        const title = document.createElement('div');
        title.className = 'tm-kanban-group-title';
        title.setAttribute('data-group-key', groupKey);
        title.setAttribute('aria-expanded', 'true');
        title.style.background = 'var(--tm-pinned-bg)';
        title.innerHTML = `<span style="display:inline-flex;align-items:center;min-width:0;"><span class="tm-group-toggle" style="cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:16px;color:var(--tm-text-color);"><svg class="tm-group-toggle-icon" viewBox="0 0 16 16" width="16" height="16"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path></svg></span><span style="display:inline-flex;align-items:center;gap:4px;min-width:0;color:var(--tm-pinned-color);"><span class="tm-checklist-group-pin-icon" style="transform:translateY(-1px);">${__tmRenderBadgeIcon('pin', 14)}</span><span>${__tmT("kernel.pin")}</span></span></span><span class="tm-badge tm-badge--count">0</span>`;
        title.addEventListener('click', (event) => {
            try { globalThis.tmToggleGroupCollapse?.(groupKey, event); } catch (e) {}
        });
        const items = document.createElement('div');
        items.className = 'tm-kanban-group-items';
        items.setAttribute('data-tm-kanban-group-items', '');
        items.setAttribute('aria-hidden', 'false');
        group.append(title, items);
        body.querySelector(':scope > .tm-kanban-empty')?.remove?.();
        body.insertBefore(group, body.firstElementChild);
        return items;
    }

    function __tmSyncKanbanProjectionCounts(column) {
        const col = column instanceof HTMLElement ? column : null;
        if (!col) return;
        const visibleRootCards = Array.from(col.querySelectorAll('.tm-kanban-card[data-id]'))
            .filter((card) => !card.hidden && !card.classList.contains('tm-kanban-card--sub'));
        col.querySelectorAll(':scope > .tm-kanban-col-header .tm-kanban-col-title > .tm-badge--count, :scope > .tm-kanban-col-header--collapsed .tm-badge--count')
            .forEach((badge) => { badge.textContent = String(visibleRootCards.length); });
        col.querySelectorAll('.tm-kanban-group').forEach((group) => {
            const items = group.querySelector(':scope > [data-tm-kanban-group-items]');
            const title = group.querySelector(':scope > .tm-kanban-group-title');
            if (!(items instanceof HTMLElement) || !(title instanceof HTMLElement)) return;
            const count = Array.from(items.children || [])
                .filter((child) => child instanceof HTMLElement
                    && !child.hidden
                    && child.classList.contains('tm-kanban-card')
                    && !child.classList.contains('tm-kanban-card--sub'))
                .length;
            const badge = title.querySelector(':scope > .tm-badge--count');
            if (badge instanceof HTMLElement) badge.textContent = String(count);
        });
    }

    function __tmGetKanbanTaskProjectionGroupSignature(task) {
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!taskLike) return '';
        const quadrantBoardMode = typeof __tmGetKanbanBoardMode === 'function'
            && __tmGetKanbanBoardMode() === 'quadrant';
        if (state.groupByHeadingName && __tmIsHeadingMergeTab()) return __tmGetHeadingNameKey(taskLike);
        if (state.groupByDocName) {
            const docId = String(taskLike.root_id || taskLike.docId || '').trim();
            const headingLevel = __tmNormalizeHeadingLevel(SettingsStore.data.taskHeadingLevel || 'h2');
            const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
            const bucket = __tmGetDocHeadingBucket(taskLike, __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") }));
            return `doc:${docId}|heading:${String(bucket?.key || '').trim()}`;
        }
        if (state.groupByTime) return `time:${__tmGetKanbanTimeProjectionKey(taskLike)}`;
        if (state.groupByTaskName) return `task:${String(taskLike.content || '').trim()}`;
        if (state.quadrantEnabled || quadrantBoardMode) {
            return `quadrant:${__tmGetKanbanQuadrantProjectionId(taskLike)}`;
        }
        return 'ungrouped';
    }

    function __tmGetKanbanExpectedProjectionGroupKeys(task, column) {
        const taskLike = (task && typeof task === 'object') ? task : null;
        const columnId = __tmGetKanbanProjectionColumnId(column);
        if (!taskLike || !columnId || column.dataset.kind === 'heading-name') return [];
        const quadrantBoardMode = typeof __tmGetKanbanBoardMode === 'function'
            && __tmGetKanbanBoardMode() === 'quadrant';
        if (state.groupByHeadingName && __tmIsHeadingMergeTab()) return [`kanban_${columnId}_${__tmGetHeadingNameKey(taskLike)}`];
        if (state.groupByDocName) {
            const docId = String(taskLike.root_id || taskLike.docId || '__unknown__').trim() || '__unknown__';
            const headingLevel = __tmNormalizeHeadingLevel(SettingsStore.data.taskHeadingLevel || 'h2');
            const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
            const bucket = __tmGetDocHeadingBucket(taskLike, __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") }));
            const docKey = `kanban_${columnId}_doc_${docId}`;
            const h2Key = `${docKey}__h2_${encodeURIComponent(String(bucket?.key || 'label:__none__'))}`;
            return [h2Key, docKey];
        }
        if (state.groupByTime) return [`kanban_${columnId}_time_${__tmGetKanbanTimeProjectionKey(taskLike)}`];
        if (state.groupByTaskName) {
            const safeContent = String(taskLike.content || '').replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
            return [`kanban_${columnId}_task_${safeContent}`];
        }
        if (state.quadrantEnabled && !quadrantBoardMode) {
            const signature = __tmGetKanbanTaskProjectionGroupSignature(taskLike);
            const quadrantId = String(signature.split(':').slice(1).join(':') || '__unmatched__').trim() || '__unmatched__';
            return [`kanban_${columnId}_quadrant_${quadrantId}`];
        }
        return [];
    }

    function __tmSyncKanbanCompletedTodayBadgeInDOM(card, task) {
        const root = card instanceof HTMLElement ? card : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!root || !taskLike) return false;
        const title = root.classList.contains('tm-kanban-card--sub')
            ? root.querySelector(':scope > .tm-kanban-subtask-row-main .tm-kanban-subtask-title')
            : root.querySelector(':scope > .tm-kanban-card-top .tm-kanban-card-title-inline');
        if (!(title instanceof HTMLElement)) return false;
        const column = root.closest('.tm-kanban-col');
        const groupTitle = root.closest('.tm-kanban-group')
            ?.querySelector?.(':scope > .tm-kanban-group-title[data-group-key]');
        const groupKey = String(groupTitle?.getAttribute?.('data-group-key') || '').trim();
        const inCompletedContext = String(column?.getAttribute?.('data-status') || '').trim() === '__done__'
            || __tmIsCompletedRootGroupKey(groupKey)
            || groupKey.startsWith('completed_tasks_subgroup::');
        const badgeHtml = __tmRenderCompletedTodayBadge(taskLike, {
            inCompletedRootGroup: inCompletedContext,
        });
        const badge = title.querySelector(':scope > .tm-task-completed-today-badge');
        if (!badgeHtml) {
            badge?.remove?.();
            return true;
        }
        if (!(badge instanceof HTMLElement)) title.insertAdjacentHTML('beforeend', badgeHtml);
        return true;
    }

    function __tmFindKanbanNormalProjectionContainer(card, sourceColumn, targetColumn, taskRank, rankById) {
        const source = sourceColumn instanceof HTMLElement ? sourceColumn : null;
        const target = targetColumn instanceof HTMLElement ? targetColumn : null;
        if (!(card instanceof HTMLElement) || !source || !target) return null;
        const quadrantBoardMode = typeof __tmGetKanbanBoardMode === 'function'
            && __tmGetKanbanBoardMode() === 'quadrant';
        const grouped = !!(state.groupByDocName || state.groupByTaskName || state.groupByTime
            || (state.quadrantEnabled && !quadrantBoardMode));
        if (!grouped || target.dataset.kind === 'heading-name') return target.querySelector(':scope > .tm-kanban-col-body');

        const targetTask = __tmTaskStateKernel.getTask(card.getAttribute('data-id'));
        const expectedGroupKeys = __tmGetKanbanExpectedProjectionGroupKeys(targetTask, target);
        for (const targetGroupKey of expectedGroupKeys) {
            const targetTitle = target.querySelector(`.tm-kanban-group-title[data-group-key="${CSS.escape(targetGroupKey)}"]`);
            const targetItems = targetTitle?.closest?.('.tm-kanban-group')?.querySelector?.(':scope > [data-tm-kanban-group-items]');
            if (targetItems instanceof HTMLElement) return targetItems;
        }

        let nearest = null;
        let nearestDistance = Number.POSITIVE_INFINITY;
        const targetSignature = __tmGetKanbanTaskProjectionGroupSignature(targetTask);
        target.querySelectorAll('.tm-kanban-card[data-id]:not(.tm-kanban-card--sub)').forEach((candidate) => {
            if (!(candidate instanceof HTMLElement) || candidate === card || candidate.hidden) return;
            const candidateTask = __tmTaskStateKernel.getTask(candidate.getAttribute('data-id'));
            if (!candidateTask || __tmIsTaskPinned(candidateTask)) return;
            if (__tmGetKanbanTaskProjectionGroupSignature(candidateTask) !== targetSignature) return;
            const candidateRank = rankById.get(String(candidateTask.id || '').trim());
            if (!Number.isFinite(candidateRank)) return;
            const distance = Math.abs(candidateRank - taskRank);
            if (distance >= nearestDistance) return;
            nearest = candidate.parentElement;
            nearestDistance = distance;
        });
        return nearest instanceof HTMLElement ? nearest : null;
    }

    function __tmTryApplyKanbanOptimisticProjectionInPlace(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const modal = state.modal instanceof Element ? state.modal : null;
        if (!tid || String(state.viewMode || '').trim() !== 'kanban' || !modal) return false;
        const cards = Array.from(modal.querySelectorAll(`.tm-kanban-card[data-id="${CSS.escape(tid)}"]`))
            .filter((node) => node instanceof HTMLElement);
        const card = cards.find((node) => !node.hidden) || cards[0] || null;
        const storedProjection = globalThis.__tmTaskStore?.getProjected?.(tid) || null;
        const task = storedProjection || __tmTaskStateKernel.getTask(tid);
        if (!(card instanceof HTMLElement) || !task) return false;
        const sourceColumn = card.closest('.tm-kanban-col');
        if (!(sourceColumn instanceof HTMLElement)) return false;
        const sourceColumnKind = String(sourceColumn.getAttribute('data-kind') || '').trim();
        if (options?.filtersApplied !== true) return __tmScheduleOptimisticProjectionFrame('kanban', tid, patch);
        // Completed subgroup membership and ordering come from the grouped renderer.
        if (card.closest('.tm-kanban-group--completed-subgroup')) return false;
        // This fast path reorders existing cards, but cannot turn a root card
        // into a subtask row or move a subtree between parent containers.
        if (options?.structural === true && cards.some((node) => !__tmTaskPlacementMatchesDom(node, task))) return false;

        const projectedTask = {
            ...task,
            ...((patch && typeof patch === 'object') ? patch : {}),
        };
        if (storedProjection) {
            [
                'done',
                'customStatus',
                'custom_status',
                'taskMarker',
                'task_marker',
                'markdown',
                'taskCompleteAt',
                'task_complete_at',
            ].forEach((field) => {
                if (Object.prototype.hasOwnProperty.call(storedProjection, field)) {
                    projectedTask[field] = storedProjection[field];
                }
            });
        }

        const filtered = Array.isArray(state.filteredTasks) ? state.filteredTasks : [];
        const rankById = new Map();
        filtered.forEach((item, index) => {
            const id = String(item?.id || '').trim();
            if (id && !rankById.has(id)) rankById.set(id, index);
        });
        const taskRank = rankById.get(tid);
        let visibleByCompletion = state.showCompletedTasks === true
            || (!projectedTask.done && !__tmIsTaskCanceled(projectedTask));
        try {
            const checker = globalThis.__tmTaskProjectionEngine?.isKanbanTaskVisibleByCompletion;
            if (typeof checker === 'function') visibleByCompletion = checker(projectedTask, state.showCompletedTasks);
        } catch (e) {}
        const completionPatch = Object.prototype.hasOwnProperty.call(patch || {}, 'done')
            || Object.prototype.hasOwnProperty.call(patch || {}, 'customStatus');
        const hiddenByCompletion = cards.some((node) => node.getAttribute('data-tm-hidden-by-completion') === 'true');
        const preserveCompletionHidden = visibleByCompletion && hiddenByCompletion && !completionPatch;
        // Attached subtasks may be injected by the grouped renderer without a
        // direct filter match. Let that renderer reconcile their visibility.
        if (visibleByCompletion && !Number.isFinite(taskRank)
            && cards.some((node) => node.classList.contains('tm-kanban-card--sub'))) return false;
        if (!visibleByCompletion || !Number.isFinite(taskRank)) {
            // Hiding cards alone cannot remove dynamic columns or grouped shells.
            if (['time', 'doc', 'heading', 'heading-name'].includes(sourceColumnKind)
                || cards.some((node) => node.closest('.tm-kanban-group'))) return false;
            const affectedColumns = new Set();
            cards.forEach((node) => {
                node.hidden = true;
                node.setAttribute('aria-hidden', 'true');
                if (!visibleByCompletion || (hiddenByCompletion && !completionPatch)) {
                    node.setAttribute('data-tm-hidden-by-completion', 'true');
                }
                else node.removeAttribute('data-tm-hidden-by-completion');
                const column = node.closest('.tm-kanban-col');
                if (column instanceof HTMLElement) affectedColumns.add(column);
            });
            affectedColumns.forEach((column) => __tmSyncKanbanProjectionCounts(column));
            return true;
        }
        if (!preserveCompletionHidden) {
            cards.forEach((node) => {
                node.hidden = false;
                node.removeAttribute('aria-hidden');
                node.removeAttribute('data-tm-hidden-by-completion');
                __tmUpdateTaskDoneInDOM(node, projectedTask);
                __tmSyncTaskCardMetaChipsInDOM(node, projectedTask, 'kanban');
            });
        }

        const isSubtaskCard = card.classList.contains('tm-kanban-card--sub');
        const targetColumn = isSubtaskCard
            ? sourceColumn
            : __tmFindKanbanProjectionColumn(modal, projectedTask, sourceColumn);
        if (!(targetColumn instanceof HTMLElement)) return false;
        const pinWithinGroups = !!SettingsStore.data.pinTasksWithinGroups
            && !!(state.groupByDocName || state.groupByTaskName || state.groupByTime || state.quadrantEnabled);
        const pinned = __tmIsTaskPinned(task);
        card.classList.toggle('tm-kanban-card--pinned', pinned);
        card.style.borderLeft = pinned ? '3px solid var(--tm-primary-color)' : '';

        const sourceGroup = card.parentElement?.closest?.('.tm-kanban-group') || null;
        const sourceGroupKey = String(sourceGroup?.querySelector?.(':scope > .tm-kanban-group-title[data-group-key]')?.getAttribute?.('data-group-key') || '').trim();
        const expectedGroupKeys = __tmGetKanbanExpectedProjectionGroupKeys(task, targetColumn);
        const groupContainerChanged = expectedGroupKeys.length > 0 && !expectedGroupKeys.includes(sourceGroupKey);
        if (!isSubtaskCard && (targetColumn !== sourceColumn || groupContainerChanged)
            && (sourceGroup instanceof HTMLElement || ['time', 'doc', 'heading', 'heading-name'].includes(sourceColumnKind))) return false;
        let targetContainer = card.parentElement;
        if (!isSubtaskCard && pinned && !pinWithinGroups) {
            targetContainer = __tmEnsureKanbanPinnedProjectionContainer(targetColumn);
        } else if (!isSubtaskCard && (targetColumn !== sourceColumn || sourceGroupKey.endsWith('_pinned') || groupContainerChanged)) {
            targetContainer = __tmFindKanbanNormalProjectionContainer(card, sourceColumn, targetColumn, taskRank, rankById);
        }
        if (!(targetContainer instanceof HTMLElement)) return false;

        let nextCard = null;
        let nextRank = Number.POSITIVE_INFINITY;
        Array.from(targetContainer.children || []).forEach((candidate) => {
            if (!(candidate instanceof HTMLElement)
                || candidate === card
                || candidate.hidden
                || !candidate.classList.contains('tm-kanban-card')) return;
            const candidateRank = rankById.get(String(candidate.getAttribute('data-id') || '').trim());
            if (!Number.isFinite(candidateRank) || candidateRank <= taskRank || candidateRank >= nextRank) return;
            nextCard = candidate;
            nextRank = candidateRank;
        });
        targetContainer.querySelector(':scope > .tm-kanban-empty')?.remove?.();
        targetContainer.insertBefore(card, nextCard instanceof Node ? nextCard : null);
        cards.forEach((node) => __tmSyncKanbanCompletedTodayBadgeInDOM(node, projectedTask));

        const sourceGroupItems = sourceGroup?.querySelector?.(':scope > [data-tm-kanban-group-items]');
        if (sourceGroup instanceof HTMLElement
            && sourceGroupItems instanceof HTMLElement
            && sourceGroupKey.endsWith('_pinned')
            && !sourceGroupItems.querySelector(':scope > .tm-kanban-card[data-id]:not([hidden])')) {
            sourceGroup.remove();
        }
        __tmSyncKanbanProjectionCounts(sourceColumn);
        if (targetColumn !== sourceColumn) __tmSyncKanbanProjectionCounts(targetColumn);
        try { __tmKanbanColsHtmlCache = null; } catch (e) {}
        return true;
    }

    function __tmRefreshKanbanProjectionPatchNow(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        if (!tid || !Object.keys(nextPatch).length) return false;
        if (String(state.viewMode || '').trim() !== 'kanban') return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const needsProjectionRefresh = __tmDoesPatchNeedProjectionRefresh(tid, nextPatch, opts)
            || __tmDoesPatchAffectProjection(tid, nextPatch);
        if (!needsProjectionRefresh) return false;
        try { __tmKanbanColsHtmlCache = null; } catch (e) {}
        if (opts.fastProjectionApplied === true
            || __tmTryApplyKanbanOptimisticProjectionInPlace(tid, nextPatch)) return true;
        const immediateProjection = opts.immediateProjectionRefresh === true;
        return __tmScheduleViewRefresh({
            mode: 'current',
            withFilters: opts.withFilters !== false,
            reason: String(opts.reason || 'kanban-field-projection').trim() || 'kanban-field-projection',
            taskIds: [tid],
            bypassTaskFieldDefer: immediateProjection,
            bypassScrollDefer: immediateProjection,
            bypassInteractionDefer: immediateProjection,
        });
    }

    function __tmTryApplyListProjectionBatchInPlace(taskIds = []) {
        const modal = state.modal instanceof Element ? state.modal : null;
        if (!modal || String(state.viewMode || '').trim() !== 'list') return false;
        const tbody = modal.querySelector('#tmTaskTable tbody');
        if (!(tbody instanceof HTMLElement)) return false;
        const currentRows = Array.from(tbody.children).filter((row) => row instanceof HTMLElement);
        if (!currentRows.length) return false;
        const currentByKey = new Map();
        for (const row of currentRows) {
            const key = typeof __tmGetListRowStableKey === 'function' ? __tmGetListRowStableKey(row) : '';
            if (!key || currentByKey.has(key)) return false;
            currentByKey.set(key, row);
        }

        const rowModel = __tmBuildTaskRowModel();
        const affected = new Set((Array.isArray(taskIds) ? taskIds : [])
            .map((id) => String(id || '').trim())
            .filter(Boolean));
        const unmountedAffected = new Set(Array.from(affected)
            .filter((taskId) => !currentByKey.has(`task:${taskId}`)));
        if (unmountedAffected.size > 0 && rowModel.some((row) => (
            row?.type === 'task' && unmountedAffected.has(String(row.id || '').trim())
        ))) return false;
        const currentTaskCount = currentRows.filter((row) => row.hasAttribute('data-id')).length;
        const desired = [];
        let desiredTaskCount = 0;
        for (const row of rowModel) {
            if (row?.type !== 'group' && row?.type !== 'task') continue;
            if (row.type === 'task' && desiredTaskCount >= currentTaskCount) break;
            const id = String(row.type === 'task' ? row.id : row.key || '').trim();
            if (!id) return false;
            const key = `${row.type === 'task' ? 'task' : 'group'}:${id}`;
            const node = currentByKey.get(key);
            if (!(node instanceof HTMLElement)) return false;
            desired.push({ key, node, row });
            if (row.type === 'task') desiredTaskCount += 1;
        }
        if (!desired.length || desiredTaskCount !== currentTaskCount) return false;

        const desiredKeys = new Set(desired.map((entry) => entry.key));
        for (const entry of desired) {
            if (entry.row?.type === 'task' && affected.has(String(entry.row.id || '').trim())) {
                const nextDepth = Math.max(0, Number(entry.row.depth) || 0);
                const currentDepth = Math.max(0, Number(entry.node.getAttribute('data-depth')) || 0);
                if (nextDepth !== currentDepth) return false;
            }
        }

        let cursor = tbody.firstElementChild;
        desired.forEach((entry) => {
            const node = entry.node;
            if (node === cursor) {
                cursor = cursor.nextElementSibling;
                return;
            }
            tbody.insertBefore(node, cursor instanceof Node ? cursor : null);
        });
        currentByKey.forEach((node, key) => {
            if (!desiredKeys.has(key)) node.remove();
        });
        desired.forEach((entry) => {
            if (entry.row?.type !== 'group') return;
            const count = Math.max(0, Number(entry.row.count) || 0);
            const badge = entry.node.querySelector('.tm-badge--count');
            if (badge instanceof HTMLElement) badge.textContent = String(count);
        });
        try { __tmApplyVisibilityFromState(modal); } catch (e) {}
        try { __tmSyncCurrentViewDomRenderSignature('list'); } catch (e) {}
        return true;
    }

    function __tmCollectTaskProjectionClosure(taskIds = [], analyses = []) {
        const out = new Set((Array.isArray(taskIds) ? taskIds : []).map((id) => String(id || '').trim()).filter(Boolean));
        const needsClosure = (Array.isArray(analyses) ? analyses : []).some((item) => item?.requiresClosure === true);
        if (!needsClosure) return Array.from(out);
        const queue = Array.from(out);
        let visited = 0;
        while (queue.length && visited < 5000) {
            visited += 1;
            const taskId = queue.shift();
            let task = null;
            try { task = globalThis.__tmTaskStore?.getProjected?.(taskId) || __tmTaskStateKernel.getTask(taskId); } catch (e) {}
            if (!(task && typeof task === 'object')) continue;
            const parentId = String(task.parentTaskId || task.parent_task_id || '').trim();
            if (parentId && !out.has(parentId)) {
                out.add(parentId);
                queue.push(parentId);
            }
            (Array.isArray(task.children) ? task.children : []).forEach((child) => {
                const childId = String(child?.id || '').trim();
                if (!childId || out.has(childId)) return;
                out.add(childId);
                queue.push(childId);
            });
        }
        return Array.from(out);
    }

    const __TM_DETAIL_SUBTASK_STRUCTURAL_TYPES = new Set([
        'createSubtask',
        'createSibling',
        'moveTask',
        'deleteTask',
        'commitTaskId',
    ]);

    function __tmCanUseDetailSubtaskProjection(entries = []) {
        const structuralTypes = (Array.isArray(entries) ? entries : [])
            .filter((entry) => entry?.changeSet?.structural === true)
            .map((entry) => String(entry?.mutation?.type || '').trim())
            .filter(Boolean);
        return structuralTypes.length > 0
            && structuralTypes.every((type) => __TM_DETAIL_SUBTASK_STRUCTURAL_TYPES.has(type));
    }

    function __tmGetTaskProjectionPlacementIds(batch, closureTaskIds, fieldPatchByTaskId) {
        if (batch?.structural === true) return Array.isArray(closureTaskIds) ? closureTaskIds.slice() : [];
        return fieldPatchByTaskId instanceof Map ? Array.from(fieldPatchByTaskId.keys()) : [];
    }

    function __tmTryPatchChecklistCompletionRow(batch, changes) {
        if (state.viewMode !== 'checklist' || batch.structural === true || changes.length !== 1) return false;
        const change = changes[0];
        if (change.completionChanged === false || !Object.prototype.hasOwnProperty.call(change.patch || {}, 'done')) return false;
        const taskId = String(change.taskId || '').trim();
        const task = globalThis.__tmTaskStore?.getProjected?.(taskId) || __tmTaskStateKernel.getTask(taskId);
        if (!task || task.parentTaskId || task.parent_task_id || task.children?.length) return false;
        const items = state.modal?.querySelector('.tm-checklist-items');
        if (!(items instanceof HTMLElement)) return false;
        const current = Array.from(items.querySelectorAll('.tm-checklist-item[data-id], .tm-checklist-group[data-group-key]'));
        if (current.some((node) => node.hidden)) return false;
        const step = Math.max(20, Math.min(1200, Number(state.listRenderStep) || 20));
        const total = state.filteredTasks?.length || 0;
        const limit = total > (state.__tmSnapshotFirstRenderLimitMode ? 0 : 50)
            ? Math.max(step, Math.min(total, Number(state.listRenderLimit) || step))
            : Number.POSITIVE_INFINITY;
        const desired = __tmSliceTaskRowModelByTaskWindow(__tmBuildTaskRowModel(), 0, limit).rows;
        const targetVisible = desired.some((row) => row.type === 'task' && String(row.id) === taskId);
        const removed = targetVisible ? [] : current.filter((node) => node.getAttribute('data-id') === taskId);
        const retained = current.filter((node) => !removed.includes(node));
        if (!retained.length || desired.length !== retained.length || removed.length > 1) return false;
        const nodeKey = (node) => node.getAttribute('data-id') ? `task:${node.getAttribute('data-id')}` : `group:${node.getAttribute('data-group-key')}`;
        const rowKey = (row) => `${row.type}:${row.type === 'task' ? row.id : row.key}`;
        const targetKey = `task:${taskId}`;
        const retainedKeys = retained.map(nodeKey);
        const desiredKeys = desired.map(rowKey);
        if (retainedKeys.filter((key) => key !== targetKey).join('|') !== desiredKeys.filter((key) => key !== targetKey).join('|')) return false;
        const groupForTarget = (keys) => keys.slice(0, keys.indexOf(targetKey)).filter((key) => key.startsWith('group:')).pop() || '';
        if (targetVisible && groupForTarget(retainedKeys) !== groupForTarget(desiredKeys)) return false;
        const byKey = new Map(retained.map((node) => [nodeKey(node), node]));
        const ordered = desiredKeys.map((key) => byKey.get(key));
        if (byKey.size !== retained.length || ordered.some((node) => !(node instanceof HTMLElement))) return false;
        for (let index = 0; index < desired.length; index += 1) {
            const row = desired[index];
            const node = ordered[index];
            if (row.type === 'task') {
                if (String(row.id) !== node.getAttribute('data-id')
                    || Math.max(0, Number(row.depth) || 0) !== Math.max(0, Number(node.getAttribute('data-depth')) || 0)) return false;
            } else if (row.type === 'group') {
                if (String(row.key) !== node.getAttribute('data-group-key')) return false;
                const durationBadge = node.querySelector('.tm-badge--duration');
                if (!!durationBadge !== !!String(row.durationSum || '').trim()
                    || (durationBadge && durationBadge.lastChild?.nodeType !== 3)) return false;
                if (Number(row.count) > 0 && !node.querySelector('.tm-badge--count')) return false;
            } else return false;
        }
        if (ordered.some((node, index) => node !== retained[index])) {
            const target = byKey.get(targetKey);
            const container = target?.parentElement;
            const next = ordered[desiredKeys.indexOf(targetKey) + 1];
            if (!(container instanceof HTMLElement) || (next?.getAttribute('data-id') && next.parentElement !== container)) return false;
            const anchor = next?.parentElement === container ? next : null;
            const block = Array.from(container.children).filter((node) => node === target || node.getAttribute('data-target-task-id') === taskId);
            block.forEach((node) => container.insertBefore(node, anchor));
        }
        removed.forEach((node) => node.remove());
        if (removed.length) {
            items.querySelectorAll('.tm-task-drop-gap[data-target-task-id]').forEach((node) => {
                if (node.getAttribute('data-target-task-id') === taskId) node.remove();
            });
        }
        desired.forEach((row, index) => {
            if (row.type !== 'group') return;
            const badge = ordered[index].querySelector('.tm-badge--count');
            if (badge) badge.textContent = String(Math.max(0, Number(row.count) || 0));
            const durationBadge = ordered[index].querySelector('.tm-badge--duration');
            if (durationBadge) durationBadge.lastChild.nodeValue = String(row.durationSum);
        });
        try { __tmSyncCurrentViewDomRenderSignature('checklist'); } catch (e) {}
        return true;
    }

    function __tmRunTaskProjectionBatch(batchInput = {}, options = {}) {
        const batch = batchInput && typeof batchInput === 'object' ? batchInput : {};
        const opts = (options && typeof options === 'object') ? options : {};
        const changes = Array.isArray(batch.fieldChanges) ? batch.fieldChanges : [];
        const fieldPatchByTaskId = new Map(changes.map((change) => [
            String(change?.taskId || '').trim(),
            (change?.patch && typeof change.patch === 'object') ? change.patch : {},
        ]).filter(([taskId]) => !!taskId));
        const analyses = changes.map((change) => __tmAnalyzeTaskProjectionPatch(change.taskId, change.patch));
        const completionClosureRequired = analyses.some((analysis, index) => {
            if (analysis?.changedFields?.includes('parentTaskId')) return true;
            return analysis?.requiresClosure === true && changes[index]?.completionChanged !== false;
        });
        const projectionRequired = batch.structural === true || analyses.some((analysis) => analysis.projection === true);
        const baseTaskIds = Array.from(new Set([
            ...(Array.isArray(batch.taskIds) ? batch.taskIds : []),
            ...(Array.isArray(batch.affectedGroupIds) ? batch.affectedGroupIds : []),
        ].map((id) => String(id || '').trim()).filter(Boolean)));
        const taskIds = __tmCollectTaskProjectionClosure(baseTaskIds, analyses);
        const placementTaskIds = __tmGetTaskProjectionPlacementIds(batch, taskIds, fieldPatchByTaskId);
        const checklistCompletionReconcileRequired = completionClosureRequired
            && String(state.viewMode || '').trim() === 'checklist';
        const kanbanCompletionReconcileRequired = completionClosureRequired
            && String(state.viewMode || '').trim() === 'kanban';
        const liveModal = state.modal instanceof Element && document.body.contains(state.modal);
        const allowMountedInactive = liveModal && opts.allowMountedInactive === true;
        const visible = liveModal && (allowMountedInactive
            || typeof __tmIsPluginVisibleNow !== 'function'
            || __tmIsPluginVisibleNow());
        // An editor change can reach TaskStore while the task tab is hidden.
        // Keep one merged redraw for activation even if WS has no reads left.
        if (liveModal && !visible && projectionRequired) {
            state.viewRefreshPending = __tmMergeViewRefreshDetail(state.viewRefreshPending, {
                mode: 'current', withFilters: true, taskIds, docIds: batch.affectedDocumentIds,
                reason: batch.reason || 'hidden-task-projection',
            });
            return true;
        }
        let filtersApplied = false;
        const filteredProjectionTaskIds = new Set();
        // Priority/status/structural changes also rebuild the projection. Keep
        // the loaded window or a deep scroll position is clamped to its end.
        const renderWindow = visible && projectionRequired ? __tmCaptureViewRenderWindow() : null;
        const scrollHost = visible && completionClosureRequired
            ? state.modal.querySelector(state.viewMode === 'checklist' ? '.tm-checklist-scroll' : '.tm-body')
            : null;
        const scrollAnchor = __tmCaptureViewScrollAnchor(scrollHost, state.viewMode === 'checklist' ? '.tm-checklist-item[data-id]' : 'tr[data-id]');
        if (scrollAnchor?.anchors?.length > 1) {
            const stableAnchors = scrollAnchor.anchors.filter((anchor) => !fieldPatchByTaskId.has(anchor.id));
            if (stableAnchors.length) scrollAnchor.anchors = stableAnchors;
        }

        if (visible && projectionRequired) {
            try {
                const projectionResult = __tmRecomputeTaskProjection({
                    reason: String(batch.reason || 'change-set-projection').trim() || 'change-set-projection',
                });
                filtersApplied = projectionResult?.applied === true;
            } catch (e) {
                filtersApplied = false;
            }
        }
        if (filtersApplied && renderWindow) {
            __tmRestoreViewRenderWindow(renderWindow, state.filteredTasks?.length || 0);
        }
        if (filtersApplied && completionClosureRequired) {
            const stack = Array.isArray(state.filteredTasks) ? state.filteredTasks.slice() : [];
            let visited = 0;
            while (stack.length && visited < 50000) {
                visited += 1;
                const task = stack.pop();
                const taskId = String(task?.id || '').trim();
                if (taskId) filteredProjectionTaskIds.add(taskId);
                if (Array.isArray(task?.children) && task.children.length > 0) stack.push(...task.children);
            }
        }

        if (visible && filtersApplied && completionClosureRequired) {
            const parentSummaryIds = new Set();
            changes.forEach((change) => {
                const taskId = String(change?.taskId || '').trim();
                if (!taskId) return;
                let task = null;
                try { task = globalThis.__tmTaskStore?.getProjected?.(taskId) || __tmTaskStateKernel.getTask(taskId); } catch (e) {}
                const parentId = String(task?.parentTaskId || task?.parent_task_id || '').trim();
                if (parentId && parentId !== taskId) parentSummaryIds.add(parentId);
            });
            parentSummaryIds.forEach((parentId) => {
                try { __tmSyncTaskSubtaskSummaryInPlace(parentId, state.modal); } catch (e) {}
            });
        }

        if (opts.patchFields !== false) {
            changes.forEach((change, index) => {
                const taskId = String(change?.taskId || '').trim();
                const patch = change?.patch && typeof change.patch === 'object' ? change.patch : {};
                if (!taskId || !Object.keys(patch).length) return;
                try {
                    __tmRefreshTaskFieldsAcrossViews(taskId, patch, {
                        projectionManaged: true,
                        projectionRequired: analyses[index]?.projection === true,
                        projectionPrepared: filtersApplied,
                        fallback: false,
                        reason: String(batch.reason || 'change-set-field').trim() || 'change-set-field',
                    });
                } catch (e) {}
            });
        }

        const completionRowPatched = visible && filtersApplied && completionClosureRequired
            && __tmTryPatchChecklistCompletionRow(batch, changes);
        let projected = !projectionRequired || !visible;
        if (completionRowPatched) projected = true;
        if (visible && projectionRequired && filtersApplied && !completionRowPatched) {
            const mode = String(state.viewMode || '').trim();
            if (mode === 'list') {
                projected = __tmTryApplyListProjectionBatchInPlace(taskIds);
            } else if (mode === 'checklist') {
                if (checklistCompletionReconcileRequired) {
                    projected = false;
                } else {
                    projected = placementTaskIds.length > 0;
                    placementTaskIds.forEach((taskId) => {
                        const taskPatch = fieldPatchByTaskId.get(taskId) || {};
                        const item = state.modal.querySelector(`.tm-checklist-item[data-id="${CSS.escape(taskId)}"]`);
                        if (!(item instanceof HTMLElement)) {
                            if (batch.structural === true || fieldPatchByTaskId.has(taskId)) projected = false;
                            return;
                        }
                        if (!__tmTryApplyChecklistOptimisticProjectionInPlace(taskId, {
                            ...taskPatch,
                            __tmPlacement: true,
                        }, {
                            filtersApplied: true,
                            structural: batch.structural === true,
                            reason: String(batch.reason || 'change-set-projection').trim() || 'change-set-projection',
                        })) projected = false;
                    });
                }
            } else if (mode === 'kanban') {
                if (kanbanCompletionReconcileRequired) {
                    projected = false;
                } else {
                    projected = placementTaskIds.length > 0;
                    placementTaskIds.forEach((taskId) => {
                        const taskPatch = fieldPatchByTaskId.get(taskId) || {};
                        const card = state.modal.querySelector(`.tm-kanban-card[data-id="${CSS.escape(taskId)}"]`);
                        if (!(card instanceof HTMLElement)) {
                            const completionPatch = Object.prototype.hasOwnProperty.call(taskPatch, 'done')
                                || Object.prototype.hasOwnProperty.call(taskPatch, 'customStatus');
                            if (batch.structural !== true && completionPatch && !filteredProjectionTaskIds.has(taskId)) return;
                            if (batch.structural === true || fieldPatchByTaskId.has(taskId)) projected = false;
                            return;
                        }
                        if (!__tmTryApplyKanbanOptimisticProjectionInPlace(taskId, {
                            ...taskPatch,
                            __tmPlacement: true,
                        }, {
                            filtersApplied: true,
                            structural: batch.structural === true,
                            reason: String(batch.reason || 'change-set-projection').trim() || 'change-set-projection',
                        })) projected = false;
                    });
                }
            }
            if (!projected
                && mode === 'kanban'
                && batch.structural === true
                && Array.isArray(opts.structuralTypes)
                && opts.structuralTypes.some((type) => (
                    type === 'createSubtask'
                    || type === 'createSibling'
                    || type === 'deleteTask'
                    || type === 'moveTask'
                ))) {
                try {
                    projected = globalThis.__tmTryRefreshKanbanColumns?.(
                        state.modal,
                        taskIds,
                        { parentTaskIds: batch.affectedGroupIds, reason: batch.reason },
                    ) === true;
                } catch (e) {}
            }
        }

        if (projected && scrollAnchor) __tmRestoreViewScrollAnchor(scrollHost, scrollAnchor);

        if (visible && projectionRequired && !projected) {
            try {
                if ((batch.structural === true || checklistCompletionReconcileRequired)
                    && String(state.viewMode || '').trim() === 'checklist') {
                    __tmMarkChecklistProjectionGroupRefresh(taskIds);
                }
                if (kanbanCompletionReconcileRequired) {
                    try { __tmKanbanColsHtmlCache = null; } catch (e) {}
                }
                __tmScheduleViewRefresh({
                    mode: 'current',
                    withFilters: !filtersApplied,
                    reason: String(batch.reason || 'change-set-projection-fallback').trim() || 'change-set-projection-fallback',
                    taskIds,
                    bypassTaskFieldDefer: true,
                    bypassScrollDefer: false,
                    bypassInteractionDefer: batch.structural === true
                        || checklistCompletionReconcileRequired
                        || kanbanCompletionReconcileRequired,
                    allowMountedInactive,
                });
            } catch (e) {}
        }
        if (visible && batch.structural === true && taskIds.length) {
            let detailSubtasksProjected = false;
            if (opts.detailSubtaskProjectionEligible === true) {
                try { detailSubtasksProjected = globalThis.__tmProjectVisibleTaskDetailSubtasks?.(taskIds) === true; } catch (e) {}
            }
            const structuralTypes = Array.isArray(opts.structuralTypes) ? opts.structuralTypes : [];
            const skipDetailRefresh = detailSubtasksProjected
                && structuralTypes.length > 0
                && structuralTypes.every((type) => type === 'createSubtask' || type === 'createSibling' || type === 'commitTaskId');
            if (!skipDetailRefresh) {
                try {
                    __tmScheduleViewRefresh({
                        mode: 'detail',
                        withFilters: false,
                        detailOnly: true,
                        reason: String(batch.reason || 'change-set-detail').trim() || 'change-set-detail',
                        taskIds,
                        forceRebuild: !detailSubtasksProjected,
                    });
                } catch (e) {}
            }
        }
        return true;
    }

    const __tmPendingProjectionEntries = [];
    let __tmPendingProjectionFrame = 0;

    function __tmScheduleTaskProjectionBatch(batch, entries = []) {
        const list = Array.isArray(entries) && entries.length
            ? entries
            : [{ mutation: { source: batch?.reason || 'change-set' }, changeSet: batch }];
        __tmPendingProjectionEntries.push(...list);
        if (__tmPendingProjectionFrame) return true;
        const scheduledAt = Date.now();
        const run = () => {
            try {
                if (globalThis.navigator?.scheduling?.isInputPending?.({ includeContinuous: true })
                    && Date.now() - scheduledAt < __TM_PROJECTION_INPUT_YIELD_MAX_MS) {
                    __tmPendingProjectionFrame = setTimeout(run, 16);
                    return;
                }
            } catch (e) {}
            __tmPendingProjectionFrame = 0;
            const pending = __tmPendingProjectionEntries.splice(0, __tmPendingProjectionEntries.length);
            if (!pending.length) return;
            const merged = globalThis.__tmTaskProjectionEngine?.mergeChangeSets?.(pending) || batch;
            const structuralTypes = Array.from(new Set(pending
                .filter((entry) => entry?.changeSet?.structural === true)
                .map((entry) => String(entry?.mutation?.type || '').trim())
                .filter(Boolean)));
            const allowMountedInactive = pending.some((entry) => (
                entry?.mutation?.data?.presentation?.allowMountedInactive === true
            ));
            __tmRunTaskProjectionBatch(merged, {
                patchFields: false,
                detailSubtaskProjectionEligible: __tmCanUseDetailSubtaskProjection(pending),
                structuralTypes,
                allowMountedInactive,
            });
        };
        try {
            __tmPendingProjectionFrame = requestAnimationFrame(run);
        } catch (e) {
            __tmPendingProjectionFrame = setTimeout(run, 0);
        }
        return true;
    }

    function __tmApplyTaskProjectionChangeSets(batchInput = {}, entries = []) {
        const batch = batchInput && typeof batchInput === 'object' ? batchInput : {};
        const changes = Array.isArray(batch.fieldChanges) ? batch.fieldChanges : [];
        const structuralEntries = (Array.isArray(entries) ? entries : []).filter((entry) => entry?.changeSet?.structural === true);
        const deletedDetailIds = new Set((Array.isArray(batch.deletedTaskIds) ? batch.deletedTaskIds : [])
            .map((id) => String(id || '').trim())
            .filter(Boolean));
        structuralEntries.forEach((entry) => {
            const mutation = entry?.mutation && typeof entry.mutation === 'object' ? entry.mutation : {};
            if (String(mutation.type || '').trim() !== 'taskLifecycle') return;
            if (String(mutation.data?.action || '').trim() !== 'archiveDeleted') return;
            const taskId = String(mutation.realId || mutation.taskId || mutation.tempId || mutation.data?.taskId || '').trim();
            if (taskId) deletedDetailIds.add(taskId);
        });
        if (deletedDetailIds.size) {
            try { globalThis.__tmDismissVisibleTaskDetailsForDeletedIds?.(Array.from(deletedDetailIds)); } catch (e) {}
        }
        const analyses = changes.map((change) => __tmAnalyzeTaskProjectionPatch(change.taskId, change.patch));
        const presentationByTaskId = new Map();
        (Array.isArray(entries) ? entries : []).forEach((entry) => {
            const mutation = entry?.mutation && typeof entry.mutation === 'object' ? entry.mutation : {};
            const presentation = mutation?.data?.presentation && typeof mutation.data.presentation === 'object'
                ? mutation.data.presentation
                : {};
            const ids = Array.isArray(mutation.taskIds) && mutation.taskIds.length
                ? mutation.taskIds
                : [mutation.taskId];
            ids.forEach((value) => {
                const taskId = String(value || '').trim();
                if (!taskId) return;
                const previous = presentationByTaskId.get(taskId) || {};
                presentationByTaskId.set(taskId, {
                    preserveActiveDetail: previous.preserveActiveDetail === true || presentation.preserveActiveDetail === true,
                    allowMountedInactive: previous.allowMountedInactive === true || presentation.allowMountedInactive === true,
                });
            });
        });
        changes.forEach((change, index) => {
            const taskId = String(change?.taskId || '').trim();
            const patch = change?.patch && typeof change.patch === 'object' ? change.patch : {};
            if (!taskId || !Object.keys(patch).length) return;
            const presentation = presentationByTaskId.get(taskId) || {};
            try {
                __tmRefreshTaskFieldsAcrossViews(taskId, patch, {
                    projectionManaged: true,
                    projectionRequired: analyses[index]?.projection === true,
                    projectionPrepared: false,
                    fallback: false,
                    skipDetailPatch: presentation.preserveActiveDetail === true,
                    allowMountedInactive: presentation.allowMountedInactive === true,
                    reason: String(batch.reason || 'change-set-field').trim() || 'change-set-field',
                });
            } catch (e) {}
        });
        const projectionRequired = batch.structural === true
            || analyses.some((analysis) => analysis.projection === true);
        if (!projectionRequired) return true;
        if (batch.structural === true && __tmCanUseDetailSubtaskProjection(entries)) {
            const affectedDetailIds = Array.from(new Set([
                ...(Array.isArray(batch.taskIds) ? batch.taskIds : []),
                ...(Array.isArray(batch.upsertedTaskIds) ? batch.upsertedTaskIds : []),
                ...(Array.isArray(batch.deletedTaskIds) ? batch.deletedTaskIds : []),
                ...(Array.isArray(batch.affectedGroupIds) ? batch.affectedGroupIds : []),
            ].map((id) => String(id || '').trim()).filter(Boolean)));
            try { globalThis.__tmProjectVisibleTaskDetailSubtasks?.(affectedDetailIds); } catch (e) {}
        }
        return __tmScheduleTaskProjectionBatch(batch, entries);
    }

    globalThis.__tmApplyTaskProjectionChangeSets = __tmApplyTaskProjectionChangeSets;
    globalThis.__tmTaskProjectionEngine?.setRuntimeHandler(__tmApplyTaskProjectionChangeSets);

    function __tmBuildMergedAttrPatch(taskId, patch = {}, options = {}) {
        const task = __tmTaskStateKernel.getTask(taskId);
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const merged = { ...nextPatch };
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'done') && !Object.prototype.hasOwnProperty.call(nextPatch, 'customStatus')) {
            const statusPatch = __tmBuildCheckboxStatusPatch(task, !!nextPatch.done, options?.statusPatch);
            if (statusPatch && Object.keys(statusPatch).length > 0) Object.assign(merged, statusPatch);
        }
        return merged;
    }

    function __tmMergeTaskMutationPatches(previous = {}, next = {}, options = {}) {
        const left = previous && typeof previous === 'object' ? previous : {};
        const right = next && typeof next === 'object' ? next : {};
        const preferExisting = options?.preferExisting === true;
        const merged = preferExisting ? { ...right, ...left } : { ...left, ...right };
        if (left.customFieldValues || right.customFieldValues) {
            merged.customFieldValues = preferExisting
                ? { ...(right.customFieldValues || {}), ...(left.customFieldValues || {}) }
                : { ...(left.customFieldValues || {}), ...(right.customFieldValues || {}) };
        }
        return merged;
    }

    function __tmBuildTaskCommandPlan(taskId, patch = {}, options = {}) {
        const task = __tmTaskStateKernel.getTask(taskId);
        const explicitDone = Object.prototype.hasOwnProperty.call(patch || {}, 'done');
        const explicitCustomStatus = Object.prototype.hasOwnProperty.call(patch || {}, 'customStatus');
        const merged = __tmBuildMergedAttrPatch(taskId, patch, options);
        const normalizedPatch = {};
        Object.entries(merged).forEach(([key, value]) => {
            normalizedPatch[key] = __tmNormalizeQueueTaskValue(key, value);
        });
        if (explicitCustomStatus && !String(normalizedPatch.customStatus || '').trim()) {
            normalizedPatch.customStatus = __tmGetDefaultUndoneStatusId(__tmGetStatusOptions());
        }
        const statusPatch = Object.prototype.hasOwnProperty.call(normalizedPatch, 'customStatus')
            ? { customStatus: String(normalizedPatch.customStatus || '').trim() }
            : {};
        const marker = Object.keys(statusPatch).length ? (__tmResolveTaskMarkdownMarker(task) || __tmResolveTaskMarker(task)) : '';
        const projectionPatch = { ...normalizedPatch };
        if (options?.source !== 'schedule-duration-reconcile'
            && ((Object.prototype.hasOwnProperty.call(patch || {}, 'duration')
                    && String(normalizedPatch.duration || '').trim() !== String(task?.duration || task?.custom_duration || '').trim())
                || (Object.prototype.hasOwnProperty.call(patch || {}, 'tomatoEstimateCount')
                    && String(normalizedPatch.tomatoEstimateCount || '').trim() !== String(__tmGetTaskTomatoEstimateCount(task) || '').trim()))) {
            projectionPatch.durationSource = '';
        }
        if (statusPatch.customStatus) {
            const targetStatus = __tmFindStatusOptionById(statusPatch.customStatus);
            if (targetStatus) {
                const targetMarker = __tmNormalizeCompatTaskStatusMarker(
                    targetStatus.marker,
                    __tmGuessStatusOptionDefaultMarker(targetStatus),
                );
                // The kernel gives an explicit status marker precedence over a
                // contradictory done value. Mirror that rule before optimistic
                // projection so status, checkbox effects and the receipt agree.
                normalizedPatch.done = __tmIsTaskMarkerDone(targetMarker);
                const repeatState = __tmNormalizeTaskRepeatState(task?.repeatState || task?.repeat_state || '');
                if (!normalizedPatch.done && !Object.prototype.hasOwnProperty.call(normalizedPatch, 'repeatState') && repeatState.pendingNativeDoneReset) {
                    normalizedPatch.repeatState = { ...repeatState, pendingNativeDoneReset: false };
                }
                if (!Object.prototype.hasOwnProperty.call(normalizedPatch, 'taskCompleteAt')) {
                    const targetClosed = __tmIsTaskMarkerClosed(targetMarker);
                    const currentCompleteAt = task?.taskCompleteAt || task?.task_complete_at;
                    if (targetClosed && (marker !== targetMarker || !currentCompleteAt)) Object.assign(normalizedPatch, __tmBuildTaskCompleteAtPatch());
                    else if (!targetClosed && (task?.done || currentCompleteAt)) normalizedPatch.taskCompleteAt = '';
                }
                Object.assign(projectionPatch, normalizedPatch, {
                    taskMarker: targetMarker,
                    task_marker: targetMarker,
                    markdown: __tmBuildTaskMarkdownWithMarker(task, targetMarker),
                });
            }
        }
        return {
            taskId: String(taskId || '').trim(),
            normalizedPatch,
            projectionPatch,
            doneValue: Object.prototype.hasOwnProperty.call(normalizedPatch, 'done') ? !!normalizedPatch.done : null,
            explicitDone,
            explicitCustomStatus,
            previousDone: !!task?.done,
            statusPatch,
            statusBefore: Object.keys(statusPatch).length ? {
                statusId: __tmResolveTaskStatusId(task),
                marker,
                done: __tmIsTaskMarkerDone(marker),
            } : null,
        };
    }

    function __tmUpdateTaskStatusTagInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        const statusOptions = __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []);
        const statusOption = __tmResolveTaskStatusDisplayOption(taskLike, statusOptions, { fallbackColor: '#757575' });
        const chipStyle = __tmBuildStatusChipStyle(statusOption.color);
        const chipText = String(statusOption.name || statusOption.id || '').trim();
        const tag = root.querySelector('.tm-status-tag[data-tm-field="status"], [data-tm-field="status"] .tm-status-tag');
        if (tag instanceof HTMLElement) {
            tag.setAttribute('style', chipStyle);
            tag.textContent = chipText;
            if (root.classList.contains('tm-checklist-item')) {
                tag.hidden = !__tmShouldRenderChecklistTaskStatus(taskLike, statusOption, statusOptions);
                __tmSyncChecklistMetaContainerVisibility(root);
            }
            return true;
        }
        const statusField = root.querySelector('[data-tm-field="status"]');
        if (!(statusField instanceof HTMLElement)) return false;
        if (statusField.classList.contains('tm-status-tag')) {
            statusField.setAttribute('style', chipStyle);
            statusField.textContent = chipText;
            return true;
        }
        let inner = statusField.querySelector('.tm-status-cell-inner');
        if (!(inner instanceof HTMLElement)) {
            inner = document.createElement('span');
            inner.className = 'tm-status-cell-inner';
            statusField.replaceChildren(inner);
        } else {
            inner.replaceChildren();
        }
        const chip = document.createElement('span');
        chip.className = 'tm-status-tag';
        chip.setAttribute('style', chipStyle);
        chip.textContent = chipText;
        inner.appendChild(chip);
        return true;
    }

    function __tmUpdateTaskCheckboxPriorityInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        const color = __tmGetPriorityAccentColor(__tmResolveTaskPriorityValue(taskLike)) || '#a9afb8';
        const taskId = String(taskLike.id || taskLike.blockId || '').trim();
        // Parent cards contain subtask inputs; only recolor the requested task.
        const checkboxes = Array.from(root.querySelectorAll('.tm-task-checkbox'))
            .filter((node) => node instanceof HTMLInputElement
                && node.getAttribute('data-task-id') === taskId);
        if (!checkboxes.length) return true;
        checkboxes.forEach((checkbox) => {
            checkbox.style.setProperty('--tm-checklist-checkbox-color', color);
            checkbox.style.borderColor = color;
        });
        return true;
    }

    function __tmUpdateTaskPriorityInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        let touched = !!__tmUpdateTaskCheckboxPriorityInDOM(root, taskLike);
        const cell = root.querySelector('[data-tm-field="priority"]');
        if (!(cell instanceof HTMLElement)) return touched;
        cell.innerHTML = __tmRenderPriorityJira(String(taskLike.priority || '').trim(), false);
        return true;
    }

    function __tmUpdateTaskScoreInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        const cell = root.querySelector('[data-tm-field="score"]');
        const nextValue = Math.round(__tmEnsureTaskPriorityScore(taskLike, { force: true }));
        if (cell instanceof HTMLElement) cell.textContent = String(nextValue);
        try { __tmApplyTaskTitleOpacityInContainer(root, taskLike); } catch (e) {}
        return true;
    }

    function __tmUpdateTaskRemarkInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        let touched = false;
        const compactChecklistItem = root.classList.contains('tm-checklist-item')
            && root.closest('.tm-checklist-pane--compact') instanceof Element;
        const compactRemarkHtml = compactChecklistItem ? __tmRenderChecklistTaskRemark(taskLike) : '';
        let compactRemarkEl = compactChecklistItem
            ? root.querySelector(':scope > .tm-checklist-item-main > .tm-task-card-remark')
            : null;
        if (compactChecklistItem) {
            root.classList.toggle('tm-checklist-item--has-remark', !!compactRemarkHtml);
            if (!compactRemarkHtml && compactRemarkEl instanceof HTMLElement) {
                compactRemarkEl.remove();
                compactRemarkEl = null;
                touched = true;
            } else if (compactRemarkHtml && compactRemarkEl instanceof HTMLElement) {
                compactRemarkEl.outerHTML = compactRemarkHtml;
                touched = true;
            } else if (compactRemarkHtml) {
                const titleRow = root.querySelector(':scope > .tm-checklist-item-main > .tm-checklist-title-row');
                if (titleRow instanceof HTMLElement) {
                    titleRow.insertAdjacentHTML('afterend', compactRemarkHtml);
                    touched = true;
                }
            }
        }
        const remarkCell = root.querySelector('[data-tm-field="remark"]');
        if (remarkCell instanceof HTMLElement) {
            const text = String(taskLike.remark || '');
            remarkCell.setAttribute('title', text);
            const textEl = remarkCell.querySelector('.tm-task-remark-text');
            if (textEl instanceof HTMLElement) textEl.textContent = text;
            else remarkCell.innerHTML = `<span class="tm-task-remark-text">${esc(text)}</span>`;
            touched = true;
        }
        const remarkIconSlot = root.querySelector('[data-tm-field="remarkIcon"]');
        if (remarkIconSlot instanceof HTMLElement) {
            remarkIconSlot.innerHTML = compactRemarkHtml ? '' : __tmRenderRemarkIcon(taskLike.remark);
            touched = true;
        }
        if (compactChecklistItem) {
            try { globalThis.__tmSyncChecklistWrappedTitleClasses?.(root); } catch (e) {}
        }
        return touched || (!(remarkCell instanceof HTMLElement) && !(remarkIconSlot instanceof HTMLElement));
    }

    function __tmResolveTaskAttachmentHref(path) {
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!normalizedPath) return '';
        if (__tmIsTaskAttachmentBlockRef(normalizedPath)) return '';
        if (/^(?:https?:|file:|data:|blob:)/i.test(normalizedPath)) return normalizedPath;
        try {
            const baseHref = String(document.getElementById('baseURL')?.getAttribute('href') || '').trim().replace(/\/+$/, '');
            if (baseHref) return `${baseHref}/${normalizedPath.replace(/^\/+/, '')}`;
        } catch (e) {}
        return `/${normalizedPath.replace(/^\/+/, '')}`;
    }

    const __TM_TASK_ATTACHMENT_VIEWER_Z_INDEX = 300000;
    let __tmTaskAttachmentViewerScriptPromise = null;

    function __tmGetTaskAttachmentFiles(source) {
        if (!source) return [];
        const rawList = Array.isArray(source)
            ? source
            : ((typeof FileList !== 'undefined' && source instanceof FileList)
                ? Array.from(source)
                : ((source && typeof source === 'object' && 'files' in source)
                    ? Array.from(source.files || [])
                    : []));
        return rawList.filter((file) => file instanceof File && String(file?.name || '').trim());
    }

    function __tmTaskAttachmentDataTransferHasFiles(dataTransfer) {
        const data = (dataTransfer && typeof dataTransfer === 'object') ? dataTransfer : null;
        if (!data) return false;
        if (__tmGetTaskAttachmentFiles(data).length) return true;
        const items = Array.from(data.items || []);
        if (items.some((item) => String(item?.kind || '').trim() === 'file')) return true;
        const types = Array.from(data.types || []).map((item) => String(item || '').trim());
        return types.includes('Files') || types.includes('application/x-moz-file');
    }

    function __tmBuildTaskAttachmentPasteTimestamp() {
        const now = new Date();
        const pad = (value) => String(value).padStart(2, '0');
        return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    }

    function __tmBuildTaskAttachmentClipboardFiles(clipboardData) {
        const items = Array.from(clipboardData?.items || []);
        if (!items.length) return [];
        const extByMime = {
            'image/png': 'png',
            'image/jpeg': 'jpg',
            'image/webp': 'webp',
            'image/gif': 'gif',
            'image/svg+xml': 'svg',
            'image/avif': 'avif',
            'image/bmp': 'bmp',
            'application/pdf': 'pdf',
            'text/plain': 'txt',
            'text/markdown': 'md',
            'text/csv': 'csv',
            'application/zip': 'zip',
            'application/json': 'json',
        };
        const timestamp = __tmBuildTaskAttachmentPasteTimestamp();
        return items.map((item, index) => {
            if (String(item?.kind || '').trim() !== 'file') return null;
            const mime = String(item?.type || '').trim().toLowerCase();
            const rawFile = item?.getAsFile?.();
            if (!(rawFile instanceof Blob)) return null;
            const ext = extByMime[mime] || (mime.startsWith('image/') ? 'png' : 'bin');
            let nextName = rawFile instanceof File ? String(rawFile.name || '').trim() : '';
            if (!nextName) nextName = `clipboard-file-${timestamp}-${String(index + 1).padStart(2, '0')}.${ext}`;
            if (!/\.[A-Za-z0-9]+$/.test(nextName)) nextName = `${nextName}.${ext}`;
            try {
                return new File([rawFile], nextName, { type: mime || rawFile.type || 'application/octet-stream' });
            } catch (e) {
                return null;
            }
        }).filter((file) => file instanceof File);
    }

    function __tmBuildTaskAttachmentClipboardImageFiles(clipboardData) {
        return __tmBuildTaskAttachmentClipboardFiles(clipboardData).filter((file) => String(file?.type || '').toLowerCase().startsWith('image/'));
    }

    function __tmParseTaskAttachmentAssetPathsFromText(text) {
        const source = String(text || '');
        if (!source.trim()) return [];
        const out = [];
        const seen = new Set();
        const pushPath = (rawValue) => {
            const normalized = __tmNormalizeTaskAttachmentPath(rawValue);
            if (!normalized || !/^assets\//i.test(normalized) || seen.has(normalized)) return;
            seen.add(normalized);
            out.push(normalized);
        };
        let match;
        const markdownPattern = /!\[[^\]]*]\((assets\/[^)\s"'<>]+)\)/gi;
        while ((match = markdownPattern.exec(source))) pushPath(match[1]);
        const plainPattern = /\bassets\/[^\s)"'<>]+/gi;
        while ((match = plainPattern.exec(source))) pushPath(match[0]);
        return out;
    }

    function __tmParseTaskAttachmentLocalPathsFromText(text) {
        const source = String(text || '');
        if (!source.trim()) return [];
        const out = [];
        const seen = new Set();
        const pushPath = (rawValue) => {
            const normalized = __tmNormalizeTaskAttachmentLocalPath(rawValue);
            if (!normalized || seen.has(normalized)) return;
            seen.add(normalized);
            out.push(normalized);
        };
        source.split(/\r?\n/).forEach((line) => {
            const trimmed = String(line || '').trim();
            if (trimmed) pushPath(trimmed);
        });
        let match;
        const markdownPattern = /!?\[[^\]]*]\((file:\/\/[^)\s"'<>]+)\)/gi;
        while ((match = markdownPattern.exec(source))) pushPath(match[1]);
        const fileUriPattern = /file:\/\/\/?[^\s)"'<>]+/gi;
        while ((match = fileUriPattern.exec(source))) pushPath(match[0]);
        const drivePathPattern = /\b[A-Za-z]:[\\/][^\s)"'<>]+/g;
        while ((match = drivePathPattern.exec(source))) pushPath(match[0]);
        const uncPathPattern = /\\\\[^\\/\s"'<>]+[\\/][^\s"'<>]+/g;
        while ((match = uncPathPattern.exec(source))) pushPath(match[0]);
        return out;
    }

    function __tmParseTaskAttachmentBlockIdsFromText(text) {
        const source = String(text || '').trim();
        if (!source) return [];
        const out = [];
        const seen = new Set();
        const pushId = (rawValue) => {
            const id = __tmNormalizeTaskAttachmentBlockId(rawValue, { loose: true });
            if (!id || seen.has(id)) return;
            seen.add(id);
            out.push(id);
        };
        pushId(source);
        let match;
        const blockUrlPattern = /siyuan:\/\/blocks\/([0-9]{14}-[A-Za-z0-9]+)/gi;
        while ((match = blockUrlPattern.exec(source))) pushId(match[1]);
        const blockRefPattern = /\(\(\s*([0-9]{14}-[A-Za-z0-9]+)/g;
        while ((match = blockRefPattern.exec(source))) pushId(match[1]);
        return out;
    }

    async function __tmResolveTaskAttachmentTextItems(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return [];
        const assetPaths = __tmParseTaskAttachmentAssetPathsFromText(text);
        if (assetPaths.length) return assetPaths;
        const localPaths = __tmParseTaskAttachmentLocalPathsFromText(text);
        if (localPaths.length) return localPaths;
        const blockIds = __tmParseTaskAttachmentBlockIdsFromText(text);
        if (!blockIds.length) return [];
        let rows = [];
        try { rows = await API.getOtherBlocksByIds(blockIds); } catch (e) { rows = []; }
        const rowMap = new Map();
        (Array.isArray(rows) ? rows : []).forEach((row) => {
            const id = __tmNormalizeTaskAttachmentBlockId(row?.id || '');
            if (!id) return;
            rowMap.set(id, row);
        });
        const nextItems = [];
        blockIds.forEach((id) => {
            const row = rowMap.get(id);
            if (!row || !__tmIsTaskAttachmentSupportedBlockType(row?.type, row?.subtype)) return;
            try { __tmPrimeTaskAttachmentBlockMeta(row); } catch (e) {}
            nextItems.push(__tmBuildTaskAttachmentBlockToken(id));
        });
        return __tmNormalizeTaskAttachmentPaths(nextItems);
    }

    async function __tmUploadTaskAttachmentFiles(files, options = {}) {
        const list = __tmGetTaskAttachmentFiles(files);
        if (!list.length) return [];
        const opts = (options && typeof options === 'object') ? options : {};
        const uploadedPaths = await API.uploadAssets(list, {
            assetsDirPath: String(opts.assetsDirPath || '/assets/').trim() || '/assets/',
        });
        return __tmNormalizeTaskAttachmentPaths(uploadedPaths);
    }

    function __tmEnsureTaskAttachmentViewerLoaded() {
        const viewerCtor = globalThis.Viewer || window.Viewer;
        if (typeof viewerCtor === 'function') return Promise.resolve(viewerCtor);
        if (__tmTaskAttachmentViewerScriptPromise) return __tmTaskAttachmentViewerScriptPromise;
        __tmTaskAttachmentViewerScriptPromise = new Promise((resolve, reject) => {
            const finish = () => {
                const nextViewerCtor = globalThis.Viewer || window.Viewer;
                if (typeof nextViewerCtor === 'function') resolve(nextViewerCtor);
                else reject(new Error(__tmT("task.siyuanImageViewerIsUnavailable")));
            };
            const fail = () => reject(new Error(__tmT("task.failedToLoadTheSiyuanImageViewer")));
            const existing = document.getElementById('protyleViewerScript') || document.getElementById('tmTaskAttachmentViewerScript');
            if (existing instanceof HTMLScriptElement) {
                if (typeof (globalThis.Viewer || window.Viewer) === 'function') {
                    finish();
                    return;
                }
                existing.addEventListener('load', finish, { once: true });
                existing.addEventListener('error', fail, { once: true });
                return;
            }
            const script = document.createElement('script');
            script.id = 'tmTaskAttachmentViewerScript';
            script.async = true;
            script.src = '/stage/protyle/js/viewerjs/viewer.js?v=1.11.7';
            script.onload = finish;
            script.onerror = fail;
            (document.head || document.documentElement || document.body)?.appendChild?.(script);
        }).catch((error) => {
            __tmTaskAttachmentViewerScriptPromise = null;
            throw error;
        });
        return __tmTaskAttachmentViewerScriptPromise;
    }

    async function __tmOpenTaskAttachmentImageViewer(path, options = {}) {
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!normalizedPath || __tmGetTaskAttachmentKind(normalizedPath) !== 'image') return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const galleryPaths = __tmNormalizeTaskAttachmentPaths(Array.isArray(opts.galleryPaths) ? opts.galleryPaths : [normalizedPath]);
        const galleryItems = galleryPaths
            .filter((item) => !__tmIsTaskAttachmentBlockRef(item) && __tmGetTaskAttachmentKind(item) === 'image')
            .map((item) => ({
                path: item,
                name: __tmGetTaskAttachmentDisplayName(item),
                href: __tmResolveTaskAttachmentHref(item) || item,
            }))
            .filter((item) => !!item.href);
        const currentItem = galleryItems.find((item) => item.path === normalizedPath) || {
            path: normalizedPath,
            name: __tmGetTaskAttachmentDisplayName(normalizedPath),
            href: __tmResolveTaskAttachmentHref(normalizedPath) || normalizedPath,
        };
        const resolvedItems = galleryItems.length ? galleryItems : [currentItem];
        if (!resolvedItems.length || !currentItem.href) return false;
        const ViewerCtor = await __tmEnsureTaskAttachmentViewerLoaded();
        const imagesElement = document.createElement('ul');
        let initialViewIndex = 0;
        resolvedItems.forEach((item, index) => {
            if (!item?.href) return;
            const li = document.createElement('li');
            const img = document.createElement('img');
            img.src = item.href;
            img.alt = item.name || __tmT("task.attachedImage");
            li.appendChild(img);
            imagesElement.appendChild(li);
            if (currentItem.href.endsWith(encodeURI(item.href)) || currentItem.href.endsWith(item.href)) {
                initialViewIndex = index;
            }
        });
        if (!imagesElement.children.length) return false;
        const viewerState = (globalThis.siyuan && typeof globalThis.siyuan === 'object')
            ? globalThis.siyuan
            : (globalThis.siyuan = {});
        try {
            if (viewerState.viewer && !viewerState.viewer.destroyed) viewerState.viewer.destroy();
        } catch (e) {}
        viewerState.viewer = new ViewerCtor(imagesElement, {
            initialViewIndex,
            className: 'tm-task-attachment-viewer',
            zIndex: __TM_TASK_ATTACHMENT_VIEWER_Z_INDEX,
            title: [1, (image, imageData) => {
                let name = String(image?.alt || '').trim();
                if (!name) {
                    name = String(image?.src || '').trim();
                    name = name.substring(name.lastIndexOf('/') + 1);
                }
                if (name.includes('.')) name = name.substring(0, name.lastIndexOf('.'));
                name = name.replace(/-\d{14}-\w{7}$/, '');
                const width = Number(imageData?.naturalWidth) || 0;
                const height = Number(imageData?.naturalHeight) || 0;
                return width > 0 && height > 0 ? `${name} [${width} × ${height}]` : name;
            }],
            button: false,
            transition: false,
            hidden: function () {
                try { viewerState.viewer?.destroy?.(); } catch (e) {}
            },
            toolbar: {
                zoomIn: true,
                zoomOut: true,
                oneToOne: true,
                reset: true,
                prev: true,
                play: true,
                next: true,
                rotateLeft: true,
                rotateRight: true,
                flipHorizontal: true,
                flipVertical: true,
                close: function () {
                    try { viewerState.viewer?.destroy?.(); } catch (e) {}
                },
            },
        });
        viewerState.viewer.show();
        return true;
    }

    const __tmTaskAttachmentBlockMetaRequestMap = new Map();

    function __tmBuildTaskAttachmentTitle(entry) {
        const item = (entry && typeof entry === 'object') ? entry : null;
        if (!item) return '';
        return [String(item.name || '').trim(), String(item.displayPath || item.path || '').trim()]
            .filter((part, index, arr) => part && arr.indexOf(part) === index)
            .join('\n');
    }

    async function __tmEnsureTaskAttachmentBlockMeta(blockIds) {
        const ids = Array.from(new Set((Array.isArray(blockIds) ? blockIds : [blockIds])
            .map((item) => __tmExtractTaskAttachmentBlockId(item))
            .filter(Boolean)));
        const pendingIds = ids.filter((id) => !__tmGetTaskAttachmentBlockMeta(id));
        if (!pendingIds.length) return 0;
        const requestKey = pendingIds.slice().sort().join(',');
        const inFlight = __tmTaskAttachmentBlockMetaRequestMap.get(requestKey);
        if (inFlight) return await inFlight;
        const request = (async () => {
            let rows = [];
            let loadedCount = 0;
            try { rows = await API.getOtherBlocksByIds(pendingIds); } catch (e) { rows = []; }
            const foundIds = new Set();
            (Array.isArray(rows) ? rows : []).forEach((row) => {
                const id = __tmNormalizeTaskAttachmentBlockId(row?.id || '');
                if (!id) return;
                foundIds.add(id);
                __tmPrimeTaskAttachmentBlockMeta(row);
                loadedCount += 1;
            });
            pendingIds.forEach((id) => {
                if (foundIds.has(id) || __tmGetTaskAttachmentBlockMeta(id)) return;
                __tmPrimeTaskAttachmentBlockMeta({ id });
            });
            return loadedCount;
        })().finally(() => {
            __tmTaskAttachmentBlockMetaRequestMap.delete(requestKey);
        });
        __tmTaskAttachmentBlockMetaRequestMap.set(requestKey, request);
        return await request;
    }

    function __tmHydrateTaskAttachmentBlockMetaForTask(taskLike, entries) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        const missingIds = (Array.isArray(entries) ? entries : [])
            .filter((item) => item?.isBlockRef === true && item?.hasResolvedMeta !== true)
            .map((item) => item.blockId)
            .filter(Boolean);
        const taskId = String(task?.id || '').trim();
        if (!taskId || !missingIds.length) return;
        void __tmEnsureTaskAttachmentBlockMeta(missingIds).then((loadedCount) => {
            if (!loadedCount) return;
            try {
                __tmRefreshTaskFieldsAcrossViews(taskId, { attachments: true }, {
                    reason: 'attachment-block-meta',
                    fallback: false,
                });
            } catch (e) {
                try { __tmRefreshVisibleTaskDetailForTask(taskId, { patch: { attachments: true } }); } catch (e2) {}
            }
        }).catch(() => null);
    }

    const __tmBuildNativeOpenAction = (options = {}) => (
        options?.focus ? ['cb-get-focus'] : ['cb-get-hl', 'cb-get-context']
    );

    async function __tmOpenSiyuanBlockNative(blockId, options = {}) {
        const id = String(blockId || '').trim();
        if (!id) return false;
        const nav = __tmGetNavigationRuntime();
        const app = nav.app;
        const action = __tmBuildNativeOpenAction(options);
        const openMobile = getOpenMobileFn();
        if ((nav.nativeMobileClient === true || nav.runtimeMobileClient === true) && typeof openMobile === 'function') {
            try {
                openMobile(app, id, action);
                __tmScheduleNativeOpenHighlight(id, options);
                nav.closeAfterMobileAction?.();
                return true;
            } catch (e) {}
        }
        const openTab = getOpenTabFn();
        if (typeof openTab === 'function') {
            try {
                await openTab({ app, doc: { id, action } });
                __tmScheduleNativeOpenHighlight(id, options);
                nav.closeAfterMobileAction?.();
                return true;
            } catch (e) {}
        }
        return false;
    }

    async function __tmOpenTaskAttachmentBlockRef(blockId, event) {
        const id = __tmNormalizeTaskAttachmentBlockId(blockId, { loose: true });
        if (!id) return false;
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}

        const nav = __tmGetNavigationRuntime();
        const topWin = nav.topWin || window;
        const topDoc = nav.topDoc || document;
        if (await __tmOpenSiyuanBlockNative(id)) return true;
        try {
            const tempSpan = topDoc.createElement('span');
            tempSpan.setAttribute('data-type', 'block-ref');
            tempSpan.setAttribute('data-id', id);
            tempSpan.style.position = 'fixed';
            tempSpan.style.top = '-9999px';
            tempSpan.style.left = '-9999px';
            tempSpan.style.opacity = '0';
            tempSpan.style.pointerEvents = 'none';
            topDoc.body.appendChild(tempSpan);
            const opts = {
                view: topWin,
                bubbles: true,
                cancelable: true,
                buttons: 1
            };
            tempSpan.dispatchEvent(new MouseEvent('mousedown', opts));
            tempSpan.dispatchEvent(new MouseEvent('mouseup', opts));
            tempSpan.dispatchEvent(new MouseEvent('click', opts));
            setTimeout(() => {
                try { tempSpan.remove(); } catch (e) {}
            }, 100);
            __tmScheduleNativeOpenHighlight(id);
            nav.closeAfterMobileAction?.();
            return true;
        } catch (e) {}
        try {
            topWin.open(`siyuan://blocks/${id}`);
            __tmScheduleNativeOpenHighlight(id);
            nav.closeAfterMobileAction?.();
            return true;
        } catch (e) {}
        return false;
    }

    function __tmOpenTaskTitleLink(href, event) {
        const value = String(href || '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
        if (!value || /^(?:javascript|vbscript|data):/i.test(value)) return false;
        const block = /^siyuan:\/\/blocks\/(\d{14}-[a-z0-9]{7})(?:[/?#]|$)/i.exec(value);
        if (block) return __tmOpenTaskAttachmentBlockRef(block[1], event);
        const target = /^\/{2}/.test(value) ? `https:${value}`
            : /^(?:\.?\.?\/)?assets\//i.test(value) ? __tmResolveTaskAttachmentHref(value.replace(/^\.\//, ''))
            : /^(?:[a-z][a-z0-9+.-]*:|[/.#])/i.test(value) ? value : `https://${value}`;
        try { window.open(target, '_blank', 'noopener,noreferrer'); return true; } catch (e) { return false; }
    }

    let __tmTaskTitleBlockRefJumpDelegationInstalled = false;
    let __tmTaskTitleBlockRefFloatingButton = null;
    let __tmTaskTitleBlockRefFloatingSource = null;
    let __tmTaskTitleBlockRefFloatingHideTimer = 0;
    let __tmTaskTitleBlockRefPointerOverHandler = null;
    let __tmTaskTitleBlockRefPointerOutHandler = null;
    let __tmTaskTitleBlockRefFocusInHandler = null;
    let __tmTaskTitleBlockRefFocusOutHandler = null;
    let __tmTaskTitleBlockRefKeydownHandler = null;
    let __tmTaskTitleBlockRefScrollHandler = null;
    let __tmTaskTitleBlockRefResizeHandler = null;

    function __tmGetTaskTitleBlockRefElement(target) {
        const el = target instanceof Element ? target : null;
        if (!el) return null;
        if (el.closest?.('.tm-title-editor')) return null;
        return el.closest?.('.tm-task-title-block-ref[data-tm-block-ref-id], .tm-task-title-link[data-tm-title-link-href]') || null;
    }

    function __tmStopTaskTitleBlockRefJumpEvent(event, options = {}) {
        if (options?.preventDefault !== false) {
            try { event?.preventDefault?.(); } catch (e) {}
        }
        try { event?.stopPropagation?.(); } catch (e) {}
        try { event?.stopImmediatePropagation?.(); } catch (e) {}
    }

    function __tmClearTaskTitleBlockRefFloatingHideTimer() {
        if (!__tmTaskTitleBlockRefFloatingHideTimer) return;
        clearTimeout(__tmTaskTitleBlockRefFloatingHideTimer);
        __tmTaskTitleBlockRefFloatingHideTimer = 0;
    }

    function __tmHideTaskTitleBlockRefFloatingJump() {
        __tmClearTaskTitleBlockRefFloatingHideTimer();
        const button = __tmTaskTitleBlockRefFloatingButton;
        __tmTaskTitleBlockRefFloatingSource = null;
        if (!(button instanceof HTMLElement)) return;
        button.classList.remove('is-visible', 'is-below');
        button.removeAttribute('data-tm-block-ref-id');
        button.removeAttribute('data-tm-title-link-href');
    }

    function __tmScheduleHideTaskTitleBlockRefFloatingJump(delay = 140) {
        __tmClearTaskTitleBlockRefFloatingHideTimer();
        __tmTaskTitleBlockRefFloatingHideTimer = setTimeout(() => {
            const button = __tmTaskTitleBlockRefFloatingButton;
            const source = __tmTaskTitleBlockRefFloatingSource;
            const buttonHovered = button instanceof HTMLElement && button.matches?.(':hover, :focus-within');
            const sourceHovered = source instanceof HTMLElement && source.matches?.(':hover, :focus-within');
            if (buttonHovered || sourceHovered) {
                __tmScheduleHideTaskTitleBlockRefFloatingJump(180);
                return;
            }
            __tmHideTaskTitleBlockRefFloatingJump();
        }, Math.max(0, Number(delay) || 0));
    }

    function __tmGetTaskTitleBlockRefFloatingButton() {
        if (__tmTaskTitleBlockRefFloatingButton instanceof HTMLElement && __tmTaskTitleBlockRefFloatingButton.isConnected) {
            return __tmTaskTitleBlockRefFloatingButton;
        }
        const doc = document;
        if (!doc?.body) return null;
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = 'tm-task-title-block-ref-floating-jump';
        button.title = __tmT("task.goToTheBlockReferenceDocument");
        button.setAttribute('aria-label', __tmT("task.goToTheBlockReferenceDocument"));
        button.innerHTML = (typeof __tmRenderLucideIcon === 'function')
            ? __tmRenderLucideIcon('map-pin', '', { size: 13 })
            : '<span aria-hidden="true">&#8599;</span>';
        const stopPointer = (event) => {
            __tmStopTaskTitleBlockRefJumpEvent(event, { preventDefault: false });
            __tmClearTaskTitleBlockRefFloatingHideTimer();
        };
        button.addEventListener('pointerdown', stopPointer, true);
        button.addEventListener('mousedown', stopPointer, true);
        button.addEventListener('pointerenter', () => __tmClearTaskTitleBlockRefFloatingHideTimer());
        button.addEventListener('pointerleave', () => __tmScheduleHideTaskTitleBlockRefFloatingJump());
        button.addEventListener('focusin', () => __tmClearTaskTitleBlockRefFloatingHideTimer());
        button.addEventListener('focusout', () => __tmScheduleHideTaskTitleBlockRefFloatingJump());
        button.addEventListener('click', (event) => {
            __tmStopTaskTitleBlockRefJumpEvent(event);
            const blockId = String(button.getAttribute('data-tm-block-ref-id') || '').trim();
            const href = String(button.getAttribute('data-tm-title-link-href') || '').trim();
            if (!blockId && !href) return;
            __tmHideTaskTitleBlockRefFloatingJump();
            if (blockId) void __tmOpenTaskAttachmentBlockRef(blockId, event);
            else __tmOpenTaskTitleLink(href, event);
        }, true);
        doc.body.appendChild(button);
        __tmTaskTitleBlockRefFloatingButton = button;
        return button;
    }

    function __tmPositionTaskTitleBlockRefFloatingJump(button, source) {
        if (!(button instanceof HTMLElement) || !(source instanceof HTMLElement)) return false;
        let rect = null;
        try { rect = source.getBoundingClientRect?.(); } catch (e) {}
        if (!rect || (!rect.width && !rect.height)) return false;
        const viewportW = Math.max(1, window.innerWidth || document.documentElement?.clientWidth || 1);
        const centerX = rect.left + rect.width / 2;
        const left = Math.min(Math.max(centerX, 18), Math.max(18, viewportW - 18));
        const placeBelow = rect.top < 34;
        const top = placeBelow ? rect.bottom + 6 : rect.top - 6;
        button.style.left = `${Math.round(left)}px`;
        button.style.top = `${Math.round(top)}px`;
        button.classList.toggle('is-below', placeBelow);
        return true;
    }

    function __tmShowTaskTitleBlockRefFloatingJump(source) {
        const refEl = source instanceof HTMLElement ? source : null;
        const blockId = String(refEl?.getAttribute?.('data-tm-block-ref-id') || '').trim();
        const href = String(refEl?.getAttribute?.('data-tm-title-link-href') || '').trim();
        if (!refEl || (!blockId && !href)) return false;
        const button = __tmGetTaskTitleBlockRefFloatingButton();
        if (!(button instanceof HTMLElement)) return false;
        __tmClearTaskTitleBlockRefFloatingHideTimer();
        __tmTaskTitleBlockRefFloatingSource = refEl;
        if (blockId) button.setAttribute('data-tm-block-ref-id', blockId);
        else button.removeAttribute('data-tm-block-ref-id');
        if (href) button.setAttribute('data-tm-title-link-href', href);
        else button.removeAttribute('data-tm-title-link-href');
        const label = blockId ? __tmT('task.goToTheBlockReferenceDocument') : __tmT('title.openLink');
        button.title = label;
        button.setAttribute('aria-label', label);
        button.innerHTML = __tmRenderLucideIcon(blockId ? 'map-pin' : 'arrow-up-right', '', { size: 13 });
        if (!__tmPositionTaskTitleBlockRefFloatingJump(button, refEl)) return false;
        button.classList.add('is-visible');
        return true;
    }

    function __tmRefreshTaskTitleBlockRefFloatingJumpPosition() {
        const source = __tmTaskTitleBlockRefFloatingSource;
        const button = __tmTaskTitleBlockRefFloatingButton;
        if (!(source instanceof HTMLElement) || !source.isConnected || !(button instanceof HTMLElement) || !button.classList.contains('is-visible')) {
            __tmHideTaskTitleBlockRefFloatingJump();
            return;
        }
        __tmPositionTaskTitleBlockRefFloatingJump(button, source);
    }

    function __tmInstallTaskTitleBlockRefJumpDelegation() {
        if (__tmTaskTitleBlockRefJumpDelegationInstalled) return;
        const doc = document;
        if (!doc?.addEventListener) return;
        __tmTaskTitleBlockRefJumpDelegationInstalled = true;
        __tmTaskTitleBlockRefPointerOverHandler = (event) => {
            const refEl = __tmGetTaskTitleBlockRefElement(event?.target);
            if (!refEl) return;
            __tmShowTaskTitleBlockRefFloatingJump(refEl);
        };
        __tmTaskTitleBlockRefPointerOutHandler = (event) => {
            const refEl = __tmGetTaskTitleBlockRefElement(event?.target);
            if (!refEl) return;
            const related = event?.relatedTarget instanceof Element ? event.relatedTarget : null;
            const button = __tmTaskTitleBlockRefFloatingButton;
            if (related && (refEl.contains(related) || button?.contains?.(related))) return;
            __tmScheduleHideTaskTitleBlockRefFloatingJump();
        };
        __tmTaskTitleBlockRefFocusInHandler = (event) => {
            const refEl = __tmGetTaskTitleBlockRefElement(event?.target);
            if (!refEl) return;
            __tmShowTaskTitleBlockRefFloatingJump(refEl);
        };
        __tmTaskTitleBlockRefFocusOutHandler = (event) => {
            const refEl = __tmGetTaskTitleBlockRefElement(event?.target);
            if (!refEl) return;
            __tmScheduleHideTaskTitleBlockRefFloatingJump();
        };
        __tmTaskTitleBlockRefKeydownHandler = (event) => {
            if (event?.key === 'Escape') __tmHideTaskTitleBlockRefFloatingJump();
            if (event?.key !== 'Enter') return;
            const link = __tmGetTaskTitleBlockRefElement(event.target);
            if (!link) return;
            __tmStopTaskTitleBlockRefJumpEvent(event);
            const blockId = link.getAttribute('data-tm-block-ref-id');
            if (blockId) void __tmOpenTaskAttachmentBlockRef(blockId, event);
            else __tmOpenTaskTitleLink(link.getAttribute('data-tm-title-link-href'), event);
            __tmHideTaskTitleBlockRefFloatingJump();
        };
        __tmTaskTitleBlockRefScrollHandler = () => __tmRefreshTaskTitleBlockRefFloatingJumpPosition();
        __tmTaskTitleBlockRefResizeHandler = () => __tmRefreshTaskTitleBlockRefFloatingJumpPosition();
        globalThis.__tmRuntimeEvents?.on?.(doc, 'pointerover', __tmTaskTitleBlockRefPointerOverHandler, true);
        globalThis.__tmRuntimeEvents?.on?.(doc, 'pointerout', __tmTaskTitleBlockRefPointerOutHandler, true);
        globalThis.__tmRuntimeEvents?.on?.(doc, 'focusin', __tmTaskTitleBlockRefFocusInHandler, true);
        globalThis.__tmRuntimeEvents?.on?.(doc, 'focusout', __tmTaskTitleBlockRefFocusOutHandler, true);
        globalThis.__tmRuntimeEvents?.on?.(doc, 'keydown', __tmTaskTitleBlockRefKeydownHandler, true);
        globalThis.__tmRuntimeEvents?.on?.(doc, 'scroll', __tmTaskTitleBlockRefScrollHandler, true);
        globalThis.__tmRuntimeEvents?.on?.(window, 'resize', __tmTaskTitleBlockRefResizeHandler);
    }

    function __tmCleanupTaskTitleBlockRefJumpDelegation() {
        const off = (target, name, handler, options) => {
            if (handler) globalThis.__tmRuntimeEvents?.off?.(target, name, handler, options);
        };
        off(document, 'pointerover', __tmTaskTitleBlockRefPointerOverHandler, true);
        off(document, 'pointerout', __tmTaskTitleBlockRefPointerOutHandler, true);
        off(document, 'focusin', __tmTaskTitleBlockRefFocusInHandler, true);
        off(document, 'focusout', __tmTaskTitleBlockRefFocusOutHandler, true);
        off(document, 'keydown', __tmTaskTitleBlockRefKeydownHandler, true);
        off(document, 'scroll', __tmTaskTitleBlockRefScrollHandler, true);
        off(window, 'resize', __tmTaskTitleBlockRefResizeHandler);
        __tmTaskTitleBlockRefPointerOverHandler = null;
        __tmTaskTitleBlockRefPointerOutHandler = null;
        __tmTaskTitleBlockRefFocusInHandler = null;
        __tmTaskTitleBlockRefFocusOutHandler = null;
        __tmTaskTitleBlockRefKeydownHandler = null;
        __tmTaskTitleBlockRefScrollHandler = null;
        __tmTaskTitleBlockRefResizeHandler = null;
        __tmTaskTitleBlockRefJumpDelegationInstalled = false;
        __tmClearTaskTitleBlockRefFloatingHideTimer();
        try { __tmTaskTitleBlockRefFloatingButton?.remove?.(); } catch (e) {}
        __tmTaskTitleBlockRefFloatingButton = null;
        __tmTaskTitleBlockRefFloatingSource = null;
    }

    __tmInstallTaskTitleBlockRefJumpDelegation();

    function __tmBuildTaskAttachmentThumbHtml(entry, options = {}) {
        const item = (entry && typeof entry === 'object') ? entry : null;
        if (!item?.path) return '';
        const opts = (options && typeof options === 'object') ? options : {};
        const size = String(opts.size || 'summary').trim();
        const assetHref = __tmResolveTaskAttachmentHref(item.path);
        const className = [
            'tm-task-attachment-thumb',
            size === 'detail' ? 'tm-task-attachment-thumb--detail' : '',
            item.isImage ? 'is-image' : '',
            item.isBlockRef ? 'is-block-ref' : '',
        ].filter(Boolean).join(' ');
        if (item.isImage) {
            return `<span class="${className}"><img src="${esc(assetHref || item.path)}" alt="${esc(item.name || __tmT("task.attachment"))}" loading="lazy"></span>`;
        }
        return `<span class="${className}"><span class="tm-task-attachment-thumb__label">${esc(item.label || 'FILE')}</span></span>`;
    }

    function __tmBuildTaskAttachmentSummaryHtml(task, options = {}) {
        const entries = __tmBuildTaskAttachmentEntries(__tmGetTaskAttachmentPaths(task));
        if (!entries.length) return '<span class="tm-task-attachments-empty">-</span>';
        __tmHydrateTaskAttachmentBlockMetaForTask(task, entries);
        const opts = (options && typeof options === 'object') ? options : {};
        const limit = Math.max(1, Number(opts.maxItems) || __TM_TASK_ATTACHMENT_TABLE_PREVIEW_LIMIT || 2);
        const visible = entries.slice(0, limit);
        const title = entries.map((item) => __tmBuildTaskAttachmentTitle(item)).filter(Boolean).join('\n');
        const moreCount = Math.max(0, entries.length - visible.length);
        return `
            <div class="tm-task-attachments-summary" title="${esc(title)}">
                ${visible.map((item) => `<span class="tm-task-attachments-summary__item">${__tmBuildTaskAttachmentThumbHtml(item)}</span>`).join('')}
                ${moreCount > 0 ? `<span class="tm-task-attachments-summary__more">+${moreCount}</span>` : ''}
            </div>
        `;
    }

    function __tmUpdateTaskAttachmentsInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        let touched = false;
        const cell = root.querySelector('[data-tm-field="attachments"]');
        const entries = __tmBuildTaskAttachmentEntries(__tmGetTaskAttachmentPaths(taskLike));
        __tmHydrateTaskAttachmentBlockMetaForTask(taskLike, entries);
        if (cell instanceof HTMLElement) {
            cell.innerHTML = __tmBuildTaskAttachmentSummaryHtml(taskLike);
            cell.classList.toggle('is-empty', entries.length === 0);
            cell.setAttribute('title', entries.map((item) => __tmBuildTaskAttachmentTitle(item)).filter(Boolean).join('\n'));
            touched = true;
        }
        const attachmentIconSlot = root.querySelector('[data-tm-field="attachmentIcon"]');
        if (attachmentIconSlot instanceof HTMLElement) {
            attachmentIconSlot.innerHTML = __tmRenderTaskAttachmentIcon(taskLike);
            touched = true;
        }
        return touched || (!(cell instanceof HTMLElement) && !(attachmentIconSlot instanceof HTMLElement));
    }

    let __tmTaskAttachmentContextMenuCloseHandler = null;

    function __tmIsTaskAttachmentAssetPath(path) {
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        return !!(normalizedPath
            && !__tmIsTaskAttachmentBlockRef(normalizedPath)
            && !__tmIsTaskAttachmentLocalPath(normalizedPath)
            && /^assets\//i.test(normalizedPath));
    }

    function __tmGetTaskAttachmentClipboardText(path) {
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!normalizedPath) return '';
        const blockId = __tmExtractTaskAttachmentBlockId(normalizedPath);
        if (blockId) return `siyuan://blocks/${blockId}`;
        return __tmGetTaskAttachmentLocalDisplayPath(normalizedPath) || normalizedPath;
    }

    async function __tmWriteTaskAttachmentTextToClipboard(text) {
        const value = String(text || '').trim();
        if (!value) throw new Error(__tmT("task.nothingToCopy"));
        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(value);
                return true;
            }
        } catch (e) {}
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.setAttribute('readonly', 'readonly');
        textarea.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none;';
        document.body.appendChild(textarea);
        try {
            textarea.focus();
            textarea.select();
            const ok = document.execCommand('copy');
            if (!ok) throw new Error(__tmT("task.copyFailed"));
            return true;
        } finally {
            textarea.remove();
        }
    }

    async function __tmCopyTaskAttachmentPathText(path) {
        const text = __tmGetTaskAttachmentClipboardText(path);
        await __tmWriteTaskAttachmentTextToClipboard(text);
        return text;
    }

    async function __tmCopyTaskAttachmentFile(path) {
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!__tmIsTaskAttachmentAssetPath(normalizedPath)) {
            await __tmCopyTaskAttachmentPathText(normalizedPath);
            return { kind: 'text' };
        }
        await API.writeAssetFilePathToClipboard(normalizedPath);
        return { kind: 'file' };
    }

    function __tmCloseTaskAttachmentContextMenu() {
        const existingMenu = document.getElementById('tm-task-attachment-context-menu');
        if (existingMenu) existingMenu.remove();
        if (__tmTaskAttachmentContextMenuCloseHandler) {
            try { __tmClearOutsideCloseHandler(__tmTaskAttachmentContextMenuCloseHandler); } catch (e) {}
            __tmTaskAttachmentContextMenuCloseHandler = null;
        }
    }

    function __tmCreateTaskAttachmentContextMenuItem(menu, label, onClick) {
        const item = document.createElement('div');
        item.innerHTML = String(label || '');
        item.style.cssText = `
            padding: 6px 10px;
            cursor: pointer;
            font-size: 13px;
            color: var(--b3-theme-on-background);
            display: flex;
            align-items: center;
            gap: 8px;
            white-space: nowrap;
            align-self: stretch;
            width: 100%;
            box-sizing: border-box;
        `;
        item.onmouseenter = () => item.style.backgroundColor = 'var(--b3-theme-surface-light)';
        item.onmouseleave = () => item.style.backgroundColor = 'transparent';
        item.onclick = async (ev) => {
            try { ev.preventDefault(); } catch (e) {}
            try { ev.stopPropagation(); } catch (e) {}
            __tmCloseTaskAttachmentContextMenu();
            try {
                await onClick?.();
            } catch (e) {
                try { hint(`❌ ${String(e?.message || e || __tmT("kernel.operationFailed"))}`, 'error'); } catch (e2) {}
            }
        };
        menu.appendChild(item);
        return item;
    }

    function __tmShowTaskAttachmentContextMenu(event, path) {
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!normalizedPath) return false;
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        __tmCloseTaskAttachmentContextMenu();

        const isAssetPath = __tmIsTaskAttachmentAssetPath(normalizedPath);
        const isBlockRef = __tmIsTaskAttachmentBlockRef(normalizedPath);
        const menu = document.createElement('div');
        menu.id = 'tm-task-attachment-context-menu';
        menu.style.cssText = `
            position: fixed;
            top: ${Number(event?.clientY) || 0}px;
            left: ${Number(event?.clientX) || 0}px;
            display: inline-flex;
            flex-direction: column;
            align-items: stretch;
            background: var(--b3-theme-background);
            border: 1px solid var(--b3-theme-surface-light);
            border-radius: 4px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.2);
            padding: 4px 0;
            z-index: 200040;
            min-width: 136px;
            max-width: calc(100vw - 16px);
            box-sizing: border-box;
            user-select: none;
        `;
        if (isAssetPath) {
            __tmCreateTaskAttachmentContextMenuItem(menu, __tmRenderContextMenuLabel('paperclip', __tmT("task.copyAttachment")), async () => {
                await __tmCopyTaskAttachmentFile(normalizedPath);
                try { hint(__tmT("task.attachmentCopied"), 'success'); } catch (e) {}
            });
        }
        __tmCreateTaskAttachmentContextMenuItem(menu, __tmRenderContextMenuLabel(isBlockRef ? 'link-simple' : 'file-text', isBlockRef ? __tmT("task.copyBlockLink") : __tmT("task.copyPath")), async () => {
            await __tmCopyTaskAttachmentPathText(normalizedPath);
            try { hint(isBlockRef ? __tmT("task.blockLinkCopied") : __tmT("task.pathCopied"), 'success'); } catch (e) {}
        });

        document.body.appendChild(menu);
        requestAnimationFrame(() => {
            try { __tmClampFloatingMenuToViewport(menu, Number(event?.clientX) || 0, Number(event?.clientY) || 0); } catch (e) {}
        });
        const closeHandler = (ev) => {
            try {
                if (menu.contains(ev?.target)) return;
            } catch (e) {}
            __tmCloseTaskAttachmentContextMenu();
        };
        __tmTaskAttachmentContextMenuCloseHandler = closeHandler;
        __tmScheduleBindOutsideCloseHandler(closeHandler);
        return true;
    }

    function __tmOpenAssetPath(path, event, options = {}) {
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!normalizedPath) return false;
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        if (__tmIsTaskAttachmentBlockRef(normalizedPath)) {
            void __tmOpenTaskAttachmentBlockRef(normalizedPath, event);
            return true;
        }
        const opts = (options && typeof options === 'object') ? options : {};
        const assetHref = __tmResolveTaskAttachmentHref(normalizedPath);
        const kind = __tmGetTaskAttachmentKind(normalizedPath);
        const openFallback = () => {
            try {
                const openTab = globalThis.__taskHorizonOpenTab;
                const app = globalThis.__taskHorizonPluginApp;
                if (typeof openTab === 'function' && app) {
                    openTab({
                        app,
                        keepCursor: opts.keepCursor === true,
                        ...(kind === 'pdf' ? { pdf: { path: normalizedPath } } : { asset: { path: normalizedPath } }),
                    });
                    return true;
                }
            } catch (e) {}
            try {
                window.open(assetHref || normalizedPath, '_blank', 'noopener,noreferrer');
                return true;
            } catch (e) {}
            return false;
        };
        const openWithSystem = () => {
            const opener = globalThis.__taskHorizonOpenAssetWithSystem;
            if (typeof opener !== 'function') return false;
            Promise.resolve(opener(normalizedPath)).then((opened) => {
                if (opened) return;
                openFallback();
            }).catch(() => {
                openFallback();
            });
            return true;
        };
        if (kind === 'local-path') {
            const opener = globalThis.__taskHorizonOpenAssetWithSystem;
            if (typeof opener !== 'function') {
                try { hint(__tmT("task.thisEnvironmentCannotOpenLocalPaths"), 'warning'); } catch (e) {}
                return true;
            }
            Promise.resolve(opener(normalizedPath)).then((opened) => {
                if (opened) return;
                try { hint(__tmT("task.cannotOpenLocalPathsInThisEnvironment"), 'warning'); } catch (e) {}
            }).catch(() => {
                try { hint(__tmT("task.failedToOpenTheLocalPath"), 'warning'); } catch (e) {}
            });
            return true;
        }
        if (kind === 'image') {
            void __tmOpenTaskAttachmentImageViewer(normalizedPath, {
                galleryPaths: opts.galleryPaths,
            }).then((opened) => {
                if (opened) return;
                openFallback();
            }).catch(() => {
                openFallback();
            });
            return true;
        }
        if (kind !== 'pdf') return openWithSystem() || openFallback();
        return openFallback();
    }

    function __tmAreTaskAttachmentPathListsEqual(left, right) {
        const a = __tmNormalizeTaskAttachmentPaths(left);
        const b = __tmNormalizeTaskAttachmentPaths(right);
        return a.length === b.length && a.every((item, index) => item === b[index]);
    }

    function __tmGetQueuedTaskAttachmentPatchPaths(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid || typeof __tmBuildQueuedTaskFieldPatchMap !== 'function') return null;
        try {
            const patchMap = __tmBuildQueuedTaskFieldPatchMap({ statuses: ['queued', 'running'] });
            const patch = patchMap instanceof Map ? patchMap.get(tid) : null;
            if (!patch || typeof patch !== 'object' || !Object.prototype.hasOwnProperty.call(patch, 'attachments')) return null;
            return __tmNormalizeTaskAttachmentPaths(patch.attachments);
        } catch (e) {
            return null;
        }
    }

    function __tmGetCurrentTaskAttachmentPatchBase(taskId) {
        const tid = String(taskId || '').trim();
        if (!tid) return [];
        const task = globalThis.__tmTaskBoundary?.getTask?.(tid);
        return __tmGetTaskAttachmentPaths(task || {});
    }

    function __tmReconcileQueuedTaskAttachmentPaths(taskId, nextPaths, options = {}) {
        const requested = __tmNormalizeTaskAttachmentPaths(nextPaths);
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.reconcileQueuedAttachments === false) return requested;
        const queued = __tmGetQueuedTaskAttachmentPatchPaths(taskId);
        if (!Array.isArray(queued)) return requested;
        if (__tmAreTaskAttachmentPathListsEqual(queued, requested)) return requested;
        const observed = Array.isArray(opts.currentPaths)
            ? __tmNormalizeTaskAttachmentPaths(opts.currentPaths)
            : __tmGetCurrentTaskAttachmentPatchBase(taskId);
        if (__tmAreTaskAttachmentPathListsEqual(queued, observed)) return requested;

        const observedSet = new Set(observed);
        const requestedSet = new Set(requested);
        const queuedSet = new Set(queued);
        const sameMembersAsObserved = observed.length === requested.length
            && observed.every((path) => requestedSet.has(path))
            && requested.every((path) => observedSet.has(path));
        if (sameMembersAsObserved) {
            return __tmNormalizeTaskAttachmentPaths([
                ...requested.filter((path) => queuedSet.has(path)),
                ...queued.filter((path) => !requestedSet.has(path)),
            ]);
        }

        const removedSet = new Set(observed.filter((path) => !requestedSet.has(path)));
        const added = requested.filter((path) => !observedSet.has(path));
        const merged = queued.filter((path) => !removedSet.has(path));
        added.forEach((path) => {
            if (!merged.includes(path)) merged.push(path);
        });
        return __tmNormalizeTaskAttachmentPaths(merged);
    }

    async function __tmUpdateTaskAttachmentsField(taskId, nextPaths, options = {}) {
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        const normalizedPaths = __tmReconcileQueuedTaskAttachmentPaths(tid, nextPaths, options);
        const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
        if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
        return await patchTask(tid, { attachments: normalizedPaths }, {
            source: String(options?.source || 'task-attachments').trim() || 'task-attachments',
            label: __tmT("task.attachment"),
            withFilters: false,
            reason: String(options?.reason || options?.source || 'task-attachments').trim() || 'task-attachments',
            broadcast: options?.broadcast !== false,
            skipNoopCheck: options?.skipNoopCheck === true || normalizedPaths.length === 0,
            background: options?.wait !== true,
            wait: options?.wait === true,
            skipInteractionGate: true,
        });
    }

    async function __tmCreateTaskAttachmentDocument(taskId, draft) {
        const tid = String(taskId || '').trim();
        if (!tid || !draft || typeof draft !== 'object') throw new Error(__tmT("task.missingTaskOrDocumentInformation"));
        if (!draft.createdDocId) {
            const title = String(draft.title || '').trim();
            if (!title) throw new Error(__tmT("task.enterADocumentTitle"));
            if (title.length > 512 || /[\\/\x00-\x1f]/.test(title) || title === '.' || title === '..') {
                throw new Error(__tmT("task.documentTitlesMayBeUpToCharactersAndCannot"));
            }
            const parentId = __tmNormalizeTaskAttachmentBlockId(draft.parentDocId);
            if (!parentId) throw new Error(__tmT("task.chooseACreationLocation"));
            const parent = await API.getDocMetaById(parentId);
            if (!parent?.notebook || !parent?.path) throw new Error(__tmT("task.cannotReadTheCreationLocationSelectTheDocumentAgain"));
            const docPath = `${String(parent.path).replace(/\/+$/, '')}/${title}`;
            if (!draft.requestedDocId) draft.requestedDocId = __tmNewTaskBlockId();
            let created;
            let creationFailure = null;
            try {
                created = await API.createDocByParent(parent.notebook, parentId, title, '', {
                    id: draft.requestedDocId,
                    legacyPath: `${docPath}.sy`,
                });
            } catch (e) {
                if (e.commitState !== 'committed' || e.documentID !== draft.requestedDocId) throw e;
                created = e.documentID;
                creationFailure = e;
            }
            const docId = __tmNormalizeTaskAttachmentBlockId(created);
            if (!docId) throw new Error(__tmT("task.theDocumentWasCreatedButNoValidDocumentId"));
            // 先保留创建结果；关联失败时只重试写入附件。
            draft.createdDocId = docId;
            draft.title = title;
            draft.docPath = docPath;
            __tmPrimeTaskAttachmentBlockMeta({ id: docId, type: 'd', content: title, doc_path: docPath });
            if (creationFailure) throw creationFailure;
        }
        const token = __tmBuildTaskAttachmentBlockToken(draft.createdDocId);
        if (!token) throw new Error(__tmT("settings.invalidDocumentId"));
        const currentPaths = __tmGetQueuedTaskAttachmentPatchPaths(tid) || __tmGetCurrentTaskAttachmentPatchBase(tid);
        const paths = __tmNormalizeTaskAttachmentPaths(currentPaths.concat(token));
        const saved = await __tmUpdateTaskAttachmentsField(tid, paths, {
            source: 'detail-attachment-create-document',
            currentPaths,
            wait: true,
            skipNoopCheck: true,
        });
        if (saved === false) throw new Error(__tmT("task.theTaskAttachmentWasNotSavedTryLinkingAgain"));
        return { id: draft.createdDocId, paths };
    }

    const __TM_ATTACHMENT_LIBRARY_TYPE_OPTIONS = [
        { value: 'all', label: __tmT("calendar.all") },
        { value: 'image', label: __tmT("task.image") },
        { value: 'pdf', label: 'PDF' },
        { value: 'file', label: __tmT("task.file") },
        { value: 'block', label: __tmT("task.documentBlockLink") },
        { value: 'local', label: __tmT("task.localPath") },
    ];

    function __tmNormalizeAttachmentLibraryTypeFilter(value) {
        const next = String(value || '').trim().toLowerCase();
        return __TM_ATTACHMENT_LIBRARY_TYPE_OPTIONS.some((item) => item.value === next) ? next : 'all';
    }

    function __tmGetAttachmentLibraryTypeInfo(entry) {
        const item = (entry && typeof entry === 'object') ? entry : {};
        if (item.isLocalPath || item.kind === 'local-path') return { key: 'local', label: __tmT("task.localPath") };
        if (item.isBlockRef || item.kind === 'block-ref') return { key: 'block', label: __tmT("task.documentBlockLink") };
        if (item.isImage || item.kind === 'image') return { key: 'image', label: __tmT("task.image") };
        if (item.isPdf || item.kind === 'pdf') return { key: 'pdf', label: 'PDF' };
        return { key: 'file', label: __tmT("task.file") };
    }

    function __tmGetAttachmentLibraryTaskTitlePresentation(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const fallback = String(task.content || task.raw_content || task.rawContent || task.title || task.name || task.id || '').trim() || __tmT("kernel.untitledTask");
        return API.getTaskTitlePresentation(task.markdown || fallback, fallback);
    }

    function __tmGetAttachmentLibraryDocName(taskLike) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : {};
        const direct = String(
            task.docName
            || task.rawDocName
            || task.doc_name
            || task.raw_doc_name
            || task.rootName
            || ''
        ).trim();
        if (direct) return direct;
        const docId = String(task.root_id || task.rootId || task.docId || '').trim();
        if (docId) {
            try {
                return __tmGetDocDisplayName(docId, __tmT("kernel.untitledDocument")) || __tmT("kernel.untitledDocument");
            } catch (e) {}
        }
        return __tmT("kernel.untitledDocument");
    }

    function __tmCollectAttachmentLibraryTasks() {
        const out = [];
        const seen = new Set();
        const pushTask = (taskLike) => {
            const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
            const id = String(task?.id || '').trim();
            if (task && typeof __tmIsRecurringInstanceTask === 'function' && __tmIsRecurringInstanceTask(task)) return;
            if (!task || !id || seen.has(id)) return;
            seen.add(id);
            out.push(task);
        };
        try { Object.values(globalThis.__tmRuntimeState?.getFlatTasks?.() || state.flatTasks || {}).forEach(pushTask); } catch (e) {
            try { Object.values(state.flatTasks || {}).forEach(pushTask); } catch (e2) {}
        }
        try { Object.values(state.pendingInsertedTasks || {}).forEach(pushTask); } catch (e) {}
        return out;
    }

    let __tmAttachmentLibraryAttrRefreshPromise = null;

    function __tmAttachmentLibraryRowHasAttachmentAttrs(row) {
        const source = (row && typeof row === 'object') ? row : null;
        if (!source) return false;
        return Object.keys(source).some((key) => __tmIsTaskAttachmentAttrKey(key));
    }

    function __tmAttachmentLibraryRowHasAttachmentMeta(row) {
        const source = (row && typeof row === 'object') ? row : null;
        if (!source) return false;
        return Object.prototype.hasOwnProperty.call(source, __TM_TASK_ATTACHMENT_META_ATTR);
    }

    async function __tmQueryAttachmentLibraryAttachmentAttrRows(blockIds) {
        const safeBlockIds = Array.from(new Set((Array.isArray(blockIds) ? blockIds : [])
            .map((id) => String(id || '').trim())
            .filter((id) => /^[0-9]+-[a-zA-Z0-9]+$/.test(id))));
        const rowMap = new Map();
        if (!safeBlockIds.length) return { ok: true, rowMap, queriedIds: [] };
        let ok = true;
        const chunkSize = 400;
        for (let i = 0; i < safeBlockIds.length; i += chunkSize) {
            const chunk = safeBlockIds.slice(i, i + chunkSize);
            const idList = chunk.map((id) => `'${id.replace(/'/g, "''")}'`).join(',');
            const metaAttr = String(__TM_TASK_ATTACHMENT_META_ATTR || '').replace(/'/g, "''");
            const attrPrefix = String(__TM_TASK_ATTACHMENT_ATTR_PREFIX || '').replace(/'/g, "''");
            const sql = `
                SELECT block_id, name, value
                FROM attributes
                WHERE block_id IN (${idList})
                  AND (
                      name = '${metaAttr}'
                      OR name LIKE '${attrPrefix}%'
                  )
                LIMIT ${__TM_SQL_MAX_TOTAL_LIMIT}
            `;
            let res = null;
            try { res = await API.call('/api/query/sql', { stmt: sql }); } catch (e) { res = null; }
            if (!res || res.code !== 0 || !Array.isArray(res.data)) {
                ok = false;
                continue;
            }
            res.data.forEach((row) => {
                const blockId = String(row?.block_id || '').trim();
                const name = String(row?.name || '').trim();
                if (!blockId || !name) return;
                if (!rowMap.has(blockId)) rowMap.set(blockId, {});
                rowMap.get(blockId)[name] = String(row?.value ?? '');
            });
        }
        return { ok, rowMap, queriedIds: safeBlockIds };
    }

    function __tmResolveAttachmentLibraryAttrSource(task, rowMap) {
        const taskLike = (task && typeof task === 'object') ? task : {};
        const taskId = String(taskLike.id || '').trim();
        const hostId = String(taskLike.attrHostId || taskLike.attr_host_id || taskId).trim();
        const selfRow = taskId ? rowMap.get(taskId) : null;
        const hostRow = hostId ? rowMap.get(hostId) : null;
        const hostHasAttachmentData = __tmAttachmentLibraryRowHasAttachmentAttrs(hostRow)
            || __tmAttachmentLibraryRowHasAttachmentMeta(hostRow);
        if (hostId && hostId !== taskId) {
            if (hostHasAttachmentData) return { id: hostId, row: hostRow };
            if (__tmAttachmentLibraryRowHasAttachmentAttrs(selfRow)) return { id: taskId, row: selfRow };
            return { id: hostId, row: null };
        }
        if (__tmAttachmentLibraryRowHasAttachmentAttrs(selfRow)
            || __tmAttachmentLibraryRowHasAttachmentMeta(selfRow)) {
            return { id: taskId, row: selfRow };
        }
        return { id: taskId, row: null };
    }

    function __tmApplyAttachmentLibraryAttrSnapshot(task, paths, metaMap, slotCount, options = {}) {
        const tid = String(task?.id || '').trim();
        if (!tid) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const forceAttrsLoaded = opts.attrsLoaded !== false;
        const targets = Array.from(new Set([
            task,
            state.flatTasks?.[tid],
            state.pendingInsertedTasks?.[tid],
        ].filter((item) => item && typeof item === 'object')));
        const beforePaths = __tmTaskBlockJsonValue(__tmGetTaskAttachmentPaths(task));
        const beforeMeta = __tmTaskBlockJsonValue(Array.from(__tmGetTaskAttachmentMetaMap(task).values()));
        const beforeLoaded = __tmHasTaskAttachmentAttrSnapshot(task) === true;
        const meta = Array.from(__tmNormalizeTaskAttachmentMetaMap(metaMap).values());
        targets.forEach((target) => {
            __tmApplyTaskAttachmentPathsToTask(target, paths, {
                meta,
                slotCount,
                attrsLoaded: forceAttrsLoaded,
            });
        });
        const afterPaths = __tmTaskBlockJsonValue(__tmGetTaskAttachmentPaths(task));
        const afterMeta = __tmTaskBlockJsonValue(Array.from(__tmGetTaskAttachmentMetaMap(task).values()));
        return beforePaths !== afterPaths || beforeMeta !== afterMeta || (forceAttrsLoaded && !beforeLoaded);
    }

    async function __tmRefreshAttachmentLibraryRealAttrs(options = {}) {
        if (__tmAttachmentLibraryAttrRefreshPromise) return await __tmAttachmentLibraryAttrRefreshPromise;
        const opts = (options && typeof options === 'object') ? options : {};
        __tmAttachmentLibraryAttrRefreshPromise = (async () => {
            const tasks = __tmCollectAttachmentLibraryTasks();
            if (!tasks.length) return { changed: false, changedCount: 0 };
            let hostRefreshOk = true;
            try { await __tmApplyTaskAttrHostOverrides(tasks); } catch (e) { hostRefreshOk = false; }
            const queryIds = [];
            tasks.forEach((task) => {
                const taskId = String(task?.id || '').trim();
                const hostId = String(task?.attrHostId || task?.attr_host_id || taskId).trim();
                const parentId = String(task?.parent_id || task?.parentId || '').trim();
                if (taskId) queryIds.push(taskId);
                if (hostId) queryIds.push(hostId);
                if (parentId) queryIds.push(parentId);
            });
            const result = await __tmQueryAttachmentLibraryAttachmentAttrRows(queryIds);
            if (!result.ok) return { changed: false, changedCount: 0, skipped: true };
            const rowMap = result.rowMap instanceof Map ? result.rowMap : new Map();
            const queriedIdSet = new Set(Array.isArray(result.queriedIds) ? result.queriedIds : []);
            let changedCount = 0;
            let metaStoreTouched = false;
            const changedDocIds = new Set();
            tasks.forEach((task) => {
                const tid = String(task?.id || '').trim();
                if (!tid) return;
                const source = __tmResolveAttachmentLibraryAttrSource(task, rowMap);
                if (!hostRefreshOk && !source.row) return;
                if (!source.row && !queriedIdSet.has(String(source.id || '').trim())) return;
                const row = source.row && typeof source.row === 'object' ? source.row : null;
                const rowHasAttachmentAttrs = row && __tmAttachmentLibraryRowHasAttachmentAttrs(row);
                const rowHasAttachmentMeta = row && __tmAttachmentLibraryRowHasAttachmentMeta(row);
                const authoritativePaths = !row || rowHasAttachmentAttrs;
                const currentPaths = __tmGetTaskAttachmentPaths(task);
                const nextPaths = rowHasAttachmentAttrs
                    ? __tmExtractTaskAttachmentsFromAttrRow(row)
                    : (row ? currentPaths : []);
                const nextMetaMap = row
                    ? __tmExtractTaskAttachmentMetaFromAttrRow(row)
                    : new Map();
                const slotCount = rowHasAttachmentAttrs ? __tmGetTaskAttachmentAttrSlotCount(row) : __tmGetTaskAttachmentAttrSlotCount(task);
                const changed = __tmApplyAttachmentLibraryAttrSnapshot(task, nextPaths, nextMetaMap, slotCount, {
                    attrsLoaded: authoritativePaths,
                });
                if (changed) {
                    changedCount += 1;
                    const docId = String(task?.root_id || task?.docId || task?.rootId || '').trim();
                    if (docId) changedDocIds.add(docId);
                }
                const stored = MetaStore.get(tid) || null;
                const storedPaths = stored && Object.prototype.hasOwnProperty.call(stored, 'attachments')
                    ? __tmNormalizeTaskAttachmentPaths(stored.attachments)
                    : [];
                const storedMeta = stored && Object.prototype.hasOwnProperty.call(stored, 'attachmentMeta')
                    ? Array.from(__tmNormalizeTaskAttachmentMetaMap(stored.attachmentMeta).values())
                    : [];
                const nextMeta = Array.from(__tmNormalizeTaskAttachmentMetaMap(nextMetaMap).values());
                const shouldTouchStore = authoritativePaths && (
                    changed
                    || nextPaths.length > 0
                    || storedPaths.length > 0
                    || storedMeta.length > 0
                    || !!row
                );
                if (shouldTouchStore
                    && (__tmTaskBlockJsonValue(storedPaths) !== __tmTaskBlockJsonValue(nextPaths)
                        || __tmTaskBlockJsonValue(storedMeta) !== __tmTaskBlockJsonValue(nextMeta))) {
                    try { MetaStore.set(tid, { attachments: nextPaths, attachmentMeta: nextMeta }); } catch (e) {}
                    metaStoreTouched = true;
                } else if (!authoritativePaths && rowHasAttachmentMeta
                    && __tmTaskBlockJsonValue(storedMeta) !== __tmTaskBlockJsonValue(nextMeta)) {
                    try { MetaStore.set(tid, { attachmentMeta: nextMeta }); } catch (e) {}
                    metaStoreTouched = true;
                }
            });
            if (changedDocIds.size > 0) {
                try {
                    __tmSchedulePersistTaskIndex({
                        docIds: Array.from(changedDocIds),
                        delayMs: 500,
                    });
                } catch (e) {}
            }
            if (metaStoreTouched && opts.saveMetaNow === true) {
                try { await MetaStore.saveNow(); } catch (e) {}
            }
            return { changed: changedCount > 0 || metaStoreTouched, changedCount, metaStoreTouched };
        })().finally(() => {
            __tmAttachmentLibraryAttrRefreshPromise = null;
        });
        return await __tmAttachmentLibraryAttrRefreshPromise;
    }

    function __tmBuildAttachmentLibraryItem(taskLike, entry, index) {
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : null;
        const item = (entry && typeof entry === 'object') ? entry : null;
        const taskId = String(task?.id || '').trim();
        const path = __tmNormalizeTaskAttachmentPath(item?.path || '');
        if (!task || !taskId || !path) return null;
        const type = __tmGetAttachmentLibraryTypeInfo(item);
        const taskTitlePresentation = __tmGetAttachmentLibraryTaskTitlePresentation(task);
        const taskTitle = taskTitlePresentation.text;
        const docName = __tmGetAttachmentLibraryDocName(task);
        const displayPath = String(item.displayPath || (__tmGetTaskAttachmentLocalDisplayPath(path) || path)).trim() || path;
        const name = String(item.name || __tmGetTaskAttachmentDisplayName(path) || displayPath).trim() || displayPath;
        const identifier = item.isBlockRef
            ? String(item.blockId || __tmExtractTaskAttachmentBlockId(path) || path).trim()
            : (item.isLocalPath ? displayPath : path);
        const addedAt = __tmGetTaskAttachmentAddedAt(task, path);
        return {
            id: `${taskId}::${index}::${path}`,
            taskId,
            taskTitle,
            taskTitleHtml: taskTitlePresentation.html,
            docName,
            path,
            displayPath,
            name,
            identifier,
            addedAt,
            typeKey: type.key,
            typeLabel: type.label,
            entry: item,
            searchText: [
                name,
                displayPath,
                path,
                identifier,
                taskTitle,
                docName,
                type.label,
            ].join('\n').toLowerCase(),
        };
    }

    function __tmCollectAttachmentLibraryItems() {
        const items = [];
        __tmCollectAttachmentLibraryTasks().forEach((task) => {
            const paths = __tmGetTaskAttachmentPaths(task);
            if (!paths.length) return;
            const entries = __tmBuildTaskAttachmentEntries(paths);
            try { __tmHydrateTaskAttachmentBlockMetaForTask(task, entries); } catch (e) {}
            try {
                const missingBlockIds = entries
                    .filter((entry) => entry?.isBlockRef === true && entry?.hasResolvedMeta !== true)
                    .map((entry) => entry.blockId)
                    .filter(Boolean);
                if (missingBlockIds.length) {
                    void __tmEnsureTaskAttachmentBlockMeta(missingBlockIds).then((loadedCount) => {
                        if (loadedCount && state.attachmentLibraryOpen) __tmRefreshAttachmentLibraryInPlace();
                    }).catch(() => null);
                }
            } catch (e) {}
            entries.forEach((entry, index) => {
                const item = __tmBuildAttachmentLibraryItem(task, entry, index);
                if (item) items.push(item);
            });
        });
        items.sort((a, b) => {
            const aHasTime = Number(a.addedAt || 0) > 0;
            const bHasTime = Number(b.addedAt || 0) > 0;
            if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
            if (aHasTime && bHasTime && a.addedAt !== b.addedAt) return b.addedAt - a.addedAt;
            const taskCmp = String(a.taskTitle || '').localeCompare(String(b.taskTitle || ''), 'zh-CN');
            if (taskCmp) return taskCmp;
            return String(a.displayPath || a.path || '').localeCompare(String(b.displayPath || b.path || ''), 'zh-CN');
        });
        return items;
    }

    function __tmFilterAttachmentLibraryItems(items) {
        const list = Array.isArray(items) ? items : [];
        const filter = __tmNormalizeAttachmentLibraryTypeFilter(state.attachmentLibraryTypeFilter);
        const keyword = String(state.attachmentLibrarySearch || '').trim().toLowerCase();
        return list.filter((item) => {
            if (filter !== 'all' && item.typeKey !== filter) return false;
            if (!keyword) return true;
            return String(item.searchText || '').includes(keyword);
        });
    }

    function __tmFormatAttachmentLibraryTime(value) {
        const ts = Number(value || 0);
        if (!Number.isFinite(ts) || ts <= 0) return __tmT("task.legacyAttachments");
        const date = new Date(ts);
        if (Number.isNaN(date.getTime())) return __tmT("task.legacyAttachments");
        const pad = (part) => String(part).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    function __tmRenderAttachmentLibraryTypeOptions() {
        const current = __tmNormalizeAttachmentLibraryTypeFilter(state.attachmentLibraryTypeFilter);
        return __TM_ATTACHMENT_LIBRARY_TYPE_OPTIONS.map((item) => (
            `<option value="${esc(item.value)}"${current === item.value ? ' selected' : ''}>${esc(item.label)}</option>`
        )).join('');
    }

    function __tmRenderAttachmentLibraryRowHtml(item) {
        const row = (item && typeof item === 'object') ? item : null;
        if (!row) return '';
        const entry = row.entry || {};
        const jsPath = esc(escSq(row.path));
        const jsTaskId = esc(escSq(row.taskId));
        const displayPath = row.displayPath || row.path;
        const addedAt = Number(row.addedAt || 0);
        const timeLabel = __tmFormatAttachmentLibraryTime(addedAt);
        const timeTitle = addedAt > 0 ? new Date(addedAt).toISOString() : __tmT("task.legacyAttachments");
        const fileTitle = [row.name, displayPath].filter(Boolean).join('\n');
        const copyLabel = __tmIsTaskAttachmentAssetPath(row.path)
            ? __tmT("task.copyAttachment")
            : (row.typeKey === 'block' ? __tmT("task.copyBlockLink") : __tmT("task.copyPath"));
        return `
            <article class="tm-attachment-library-row" data-tm-task-id="${esc(row.taskId)}" data-tm-path="${esc(row.path)}">
                <div class="tm-attachment-library-file">
                    ${__tmBuildTaskAttachmentThumbHtml(entry, { size: 'detail' })}
                    <div class="tm-attachment-library-file__text">
                        <div class="tm-attachment-library-file__name" title="${esc(fileTitle)}">${esc(row.name || displayPath)}</div>
                        <div class="tm-attachment-library-file__id" title="${esc(row.identifier || row.path)}">${esc(row.identifier || row.path)}</div>
                    </div>
                </div>
                <div class="tm-attachment-library-type">
                    <span class="tm-attachment-library-type-pill tm-attachment-library-type-pill--${esc(row.typeKey)}">${esc(row.typeLabel)}</span>
                </div>
                <button type="button" class="tm-attachment-library-task" onclick="tmAttachmentLibraryOpenTaskDetail('${jsTaskId}', event)" title="${esc(row.taskTitle)}">
                    ${row.taskTitleHtml || esc(row.taskTitle)}
                </button>
                <div class="tm-attachment-library-doc" title="${esc(row.docName)}">${esc(row.docName)}</div>
                <div class="tm-attachment-library-time" title="${esc(timeTitle)}">${esc(timeLabel)}</div>
                <div class="tm-attachment-library-actions">
                    <button type="button" class="tm-icon-btn tm-attachment-library-action" onclick="tmAttachmentLibraryOpen('${jsPath}', event)" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("plugin.open")}"${__tmBuildTooltipAttrs(__tmT("plugin.open"), { side: 'top' })}>${__tmRenderLucideIcon('file')}</button>
                    <button type="button" class="tm-icon-btn tm-attachment-library-action" onclick="tmAttachmentLibraryCopy('${jsPath}', event)" aria-label="${esc(copyLabel)}"${__tmBuildTooltipAttrs(copyLabel, { side: 'top' })}>${__tmRenderLucideIcon('paperclip')}</button>
                    <button type="button" class="tm-icon-btn tm-attachment-library-action" onclick="tmAttachmentLibraryOpenTask('${jsTaskId}', event)" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.locateTask")}"${__tmBuildTooltipAttrs(__tmT("task.locateTask"), { side: 'top' })}>${__tmRenderLucideIcon('map-pin')}</button>
                    <button type="button" class="tm-icon-btn tm-attachment-library-action tm-attachment-library-action--danger" onclick="tmAttachmentLibraryRemove('${jsTaskId}', '${jsPath}', event)" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.removeLink")}"${__tmBuildTooltipAttrs(__tmT("task.removeLink"), { side: 'top' })}>${__tmRenderLucideIcon('trash-2')}</button>
                </div>
            </article>
        `;
    }

    function __tmRenderAttachmentLibraryResultsHtml(filteredItems, totalCount) {
        const items = Array.isArray(filteredItems) ? filteredItems : [];
        const total = Math.max(0, Number(totalCount) || 0);
        if (!total) {
            return `
                <div class="tm-attachment-library-empty">
                    <div class="tm-attachment-library-empty__icon">${__tmRenderLucideIcon('paperclip')}</div>
                    <div class="tm-attachment-library-empty__title">${__tmT("task.noAttachmentsYet")}</div>
                </div>
            `;
        }
        if (!items.length) {
            return `
                <div class="tm-attachment-library-empty">
                    <div class="tm-attachment-library-empty__icon">${__tmRenderLucideIcon('search')}</div>
                    <div class="tm-attachment-library-empty__title">${__tmT("task.noMatchingAttachments")}</div>
                </div>
            `;
        }
        return `
            <div class="tm-attachment-library-head" aria-hidden="true">
                <div>${__tmT("task.attachment")}</div>
                <div>${__tmT("task.type")}</div>
                <div>${__tmT("calendar.linkedTask2")}</div>
                <div>${__tmT("task.document2")}</div>
                <div>${__tmT("task.added")}</div>
                <div>${__tmT("kernel.actions")}</div>
            </div>
            <div class="tm-attachment-library-list">
                ${items.map((item) => __tmRenderAttachmentLibraryRowHtml(item)).join('')}
            </div>
        `;
    }

    function __tmRenderAttachmentLibraryBodyHtml(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const bodyAnimClass = String(opts.bodyAnimClass || '');
        const allItems = __tmCollectAttachmentLibraryItems();
        const filteredItems = __tmFilterAttachmentLibraryItems(allItems);
        const searchValue = String(state.attachmentLibrarySearch || '').trim();
        return `
            <div class="tm-body tm-body--attachment-library${bodyAnimClass}" data-tm-attachment-library-root>
                <section class="tm-attachment-library">
                    <header class="tm-attachment-library-header">
                        <div class="tm-attachment-library-title">
                            <span class="tm-attachment-library-title__icon">${__tmRenderLucideIcon('paperclip')}</span>
                            <span>${__tmT("task.attachmentLibrary")}</span>
                            <span class="tm-attachment-library-count" data-tm-attachment-library-count>${filteredItems.length}/${allItems.length}</span>
                            <span class="tm-attachment-library-note" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.onlyTaskAttachmentsInTheCurrentDocumentGroup")}">${__tmT("task.onlyTaskAttachmentsInTheCurrentDocumentGroup")}</span>
                        </div>
                        <button type="button" class="tm-icon-btn tm-attachment-library-close" onclick="tmCloseAttachmentLibrary(event)" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.backToWorkspace")}"${__tmBuildTooltipAttrs(__tmT("task.backToWorkspace"), { side: 'bottom' })}>${__tmRenderLucideIcon('x')}</button>
                    </header>
                    <div class="tm-attachment-library-toolbar">
                        <label class="tm-attachment-library-search">
                            <span class="tm-attachment-library-search__icon">${__tmRenderLucideIcon('search')}</span>
                            <input type="search" value="${esc(searchValue)}" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("task.searchAttachmentsTasksOrDocuments")}" oninput="tmAttachmentLibrarySearch(this.value)" autocomplete="off">
                        </label>
                        <label class="tm-attachment-library-filter">
                            <span>${__tmT("task.type")}</span>
                            <select onchange="tmAttachmentLibraryFilter(this.value)">
                                ${__tmRenderAttachmentLibraryTypeOptions()}
                            </select>
                        </label>
                    </div>
                    <div class="tm-attachment-library-results" data-tm-attachment-library-results>
                        ${__tmRenderAttachmentLibraryResultsHtml(filteredItems, allItems.length)}
                    </div>
                </section>
            </div>
        `;
    }

    function __tmRefreshAttachmentLibraryInPlace(modalEl) {
        const modal = modalEl instanceof Element ? modalEl : state.modal;
        const root = modal instanceof Element
            ? modal.querySelector('[data-tm-attachment-library-root]')
            : document.querySelector('[data-tm-attachment-library-root]');
        if (!(root instanceof HTMLElement)) return false;
        const allItems = __tmCollectAttachmentLibraryItems();
        const filteredItems = __tmFilterAttachmentLibraryItems(allItems);
        const countEl = root.querySelector('[data-tm-attachment-library-count]');
        if (countEl instanceof HTMLElement) countEl.textContent = `${filteredItems.length}/${allItems.length}`;
        const results = root.querySelector('[data-tm-attachment-library-results]');
        if (results instanceof HTMLElement) {
            results.innerHTML = __tmRenderAttachmentLibraryResultsHtml(filteredItems, allItems.length);
            return true;
        }
        return false;
    }

    window.tmAttachmentLibrarySearch = function(value) {
        state.attachmentLibrarySearch = String(value || '');
        if (!__tmRefreshAttachmentLibraryInPlace()) {
            try { render(); } catch (e) {}
        }
    };

    window.tmAttachmentLibraryFilter = function(value) {
        state.attachmentLibraryTypeFilter = __tmNormalizeAttachmentLibraryTypeFilter(value);
        if (!__tmRefreshAttachmentLibraryInPlace()) {
            try { render(); } catch (e) {}
        }
    };

    window.tmAttachmentLibraryOpen = function(path, event) {
        return __tmOpenAssetPath(path, event);
    };

    window.tmAttachmentLibraryCopy = async function(path, event) {
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!normalizedPath) return false;
        try {
            if (__tmIsTaskAttachmentAssetPath(normalizedPath)) {
                await __tmCopyTaskAttachmentFile(normalizedPath);
                try { hint(__tmT("task.attachmentCopied"), 'success'); } catch (e) {}
            } else {
                await __tmCopyTaskAttachmentPathText(normalizedPath);
                const isBlockRef = __tmIsTaskAttachmentBlockRef(normalizedPath);
                try { hint(isBlockRef ? __tmT("task.blockLinkCopied") : __tmT("task.pathCopied"), 'success'); } catch (e) {}
            }
            return true;
        } catch (e) {
            try { hint(`❌ ${String(e?.message || e || __tmT("task.copyFailed"))}`, 'error'); } catch (e2) {}
            return false;
        }
    };

    window.tmAttachmentLibraryOpenTaskDetail = async function(taskId, event) {
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        try {
            if (typeof window.tmOpenTaskDetail === 'function') return await window.tmOpenTaskDetail(tid, event);
        } catch (e) {}
        try { hint(__tmT("task.taskDataNotFoundCannotOpenDetails"), 'warning'); } catch (e) {}
        return false;
    };

    window.tmAttachmentLibraryOpenTask = async function(taskId, event) {
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        const tid = String(taskId || '').trim();
        if (!tid) return false;
        state.attachmentLibraryOpen = false;
        try { render(); } catch (e) {}
        try {
            if (typeof window.tmJumpToTask === 'function') return await window.tmJumpToTask(tid);
        } catch (e) {}
        return false;
    };

    window.tmAttachmentLibraryRemove = async function(taskId, path, event) {
        try { event?.preventDefault?.(); } catch (e) {}
        try { event?.stopPropagation?.(); } catch (e) {}
        const tid = String(taskId || '').trim();
        const normalizedPath = __tmNormalizeTaskAttachmentPath(path);
        if (!tid || !normalizedPath) return false;
        let ok = true;
        try {
            ok = await showConfirm(__tmT("task.removeAttachmentLink"), __tmT("task.removeThisAttachmentOnlyFromThisTaskSiyuanAsset"));
        } catch (e) {
            try { ok = confirm(__tmT("task.removeThisAttachmentOnlyFromThisTaskTheOriginal")); } catch (e2) { ok = true; }
        }
        if (!ok) return false;
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) {
            try { hint(__tmT("task.linkedTaskNotFound"), 'warning'); } catch (e) {}
            return false;
        }
        const currentPaths = __tmGetTaskAttachmentPaths(task);
        const nextPaths = currentPaths.filter((item) => item !== normalizedPath);
        if (nextPaths.length === currentPaths.length) {
            __tmRefreshAttachmentLibraryInPlace();
            return false;
        }
        const updated = await __tmUpdateTaskAttachmentsField(tid, nextPaths, { source: 'attachment-library-remove' });
        if (updated) {
            try { hint(__tmT("task.attachmentLinkRemoved"), 'success'); } catch (e) {}
        }
        if (!__tmRefreshAttachmentLibraryInPlace()) {
            try { render(); } catch (e) {}
        }
        return !!updated;
    };

    function __tmUpdateTaskPinnedInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        let touched = false;
        const input = root.querySelector(__tmT("task.inputTypeCheckboxTitlePin"));
        if (input instanceof HTMLInputElement) {
            input.checked = !!taskLike.pinned;
            touched = true;
        }
        touched = !!__tmUpdatePinnedInlineIconInDOM(root, taskLike) || touched;
        return touched || !(input instanceof HTMLInputElement);
    }

    function __tmSyncTaskRepeatIconInDOM(root, task) {
        const html = __tmRenderRecurringTaskInlineIcon(task);
        const targets = root.querySelectorAll('.tm-task-content-clickable, .tm-checklist-title-button > span, .tm-whiteboard-stream-task-title');
        targets.forEach((target) => {
            if (!__tmDoesTaskDomTargetBelongToTask(target, task.id, root)) return;
            const icon = target.querySelector(':scope > .tm-recurring-task-icon');
            if (!html) {
                icon?.remove();
            } else if (icon) {
                icon.outerHTML = html;
            } else {
                const next = target.querySelector(':scope > .tm-pinned-task-icon, :scope > .tm-recurring-instance-badge--inline');
                if (next) next.insertAdjacentHTML('beforebegin', html);
                else target.insertAdjacentHTML('beforeend', html);
            }
        });
    }

    function __tmUpdatePinnedInlineIconInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        const visible = __tmIsTaskPinned(taskLike);
        const taskId = String(taskLike.id || taskLike.blockId || '').trim();
        let touched = false;
        const targets = root.querySelectorAll('.tm-task-content-clickable, .tm-checklist-title-button > span, .tm-whiteboard-stream-task-title');
        targets.forEach((target) => {
            if (!(target instanceof HTMLElement)) return;
            if (taskId && !__tmDoesTaskDomTargetBelongToTask(target, taskId, root)) return;
            let icon = target.querySelector(':scope > [data-tm-inline-field="pinned"]');
            if (!visible) {
                if (icon instanceof HTMLElement) {
                    try { icon.remove(); } catch (e) { icon.style.display = 'none'; }
                    touched = true;
                }
                return;
            }
            if (icon instanceof HTMLElement) {
                icon.style.display = '';
                touched = true;
                return;
            }
            const html = __tmRenderPinnedTaskInlineIcon(taskLike);
            if (!html) return;
            const template = document.createElement('template');
            template.innerHTML = html.trim();
            icon = template.content.firstElementChild;
            if (!(icon instanceof HTMLElement)) return;
            const recurringIcon = target.querySelector(':scope > .tm-recurring-task-icon');
            const recurringBadge = target.querySelector(':scope > .tm-recurring-instance-badge--inline');
            if (recurringIcon instanceof HTMLElement) recurringIcon.insertAdjacentElement('afterend', icon);
            else if (recurringBadge instanceof HTMLElement) target.insertBefore(icon, recurringBadge);
            else target.appendChild(icon);
            touched = true;
        });
        return touched;
    }

    function __tmEnsureChecklistMetaContainer(itemEl) {
        const item = itemEl instanceof Element ? itemEl : null;
        if (!(item instanceof Element)) return null;
        const main = item.querySelector('.tm-checklist-item-main');
        if (!(main instanceof HTMLElement)) return null;
        let meta = main.querySelector(':scope > .tm-checklist-meta');
        if (meta instanceof HTMLElement) return meta;
        meta = document.createElement('div');
        meta.className = 'tm-checklist-meta';
        meta.style.display = 'none';
        const titleRow = main.querySelector(':scope > .tm-checklist-title-row');
        if (titleRow instanceof HTMLElement && titleRow.parentElement === main) titleRow.insertAdjacentElement('afterend', meta);
        else main.appendChild(meta);
        return meta;
    }

    function __tmEnsureChecklistCompactMetaContainer(itemEl) {
        const item = itemEl instanceof Element ? itemEl : null;
        if (!(item instanceof Element)) return null;
        const pane = item.closest('.tm-checklist-pane--compact');
        if (!(pane instanceof Element)) return null;
        const titleRow = item.querySelector('.tm-checklist-title-row');
        if (!(titleRow instanceof HTMLElement)) return null;
        let meta = titleRow.querySelector(':scope > .tm-checklist-meta-compact');
        if (meta instanceof HTMLElement) return meta;
        meta = document.createElement('div');
        meta.className = 'tm-checklist-meta-compact';
        meta.style.display = 'none';
        const before = titleRow.querySelector(':scope > .tm-status-tag, :scope > [data-tm-field="pinned"], :scope > .tm-checklist-mobile-toggle');
        if (before instanceof HTMLElement) titleRow.insertBefore(meta, before);
        else titleRow.appendChild(meta);
        return meta;
    }

    function __tmSyncChecklistMetaContainerVisibility(itemEl) {
        const item = itemEl instanceof Element ? itemEl : null;
        if (!(item instanceof Element)) return false;
        let touched = false;
        const meta = item.querySelector('.tm-checklist-meta');
        if (meta instanceof HTMLElement) {
            const hasVisibleChild = Array.from(meta.children || []).some((child) => {
                if (!(child instanceof HTMLElement)) return false;
                return child.style.display !== 'none';
            });
            meta.style.display = hasVisibleChild ? '' : 'none';
            touched = true;
        }
        const compactMeta = item.querySelector('.tm-checklist-title-row > .tm-checklist-meta-compact');
        if (compactMeta instanceof HTMLElement) {
            const fieldOrder = new Map(__tmGetChecklistCompactMetaFieldOrder().map((key, index) => [key, index]));
            const orderedChildren = Array.from(compactMeta.children).sort((a, b) =>
                (fieldOrder.get(a.getAttribute('data-tm-checklist-compact-field')) ?? Number.MAX_SAFE_INTEGER)
                - (fieldOrder.get(b.getAttribute('data-tm-checklist-compact-field')) ?? Number.MAX_SAFE_INTEGER));
            orderedChildren.forEach((node, index) => {
                if (compactMeta.children[index] !== node) compactMeta.insertBefore(node, compactMeta.children[index] || null);
            });
            const hasVisibleChild = Array.from(compactMeta.children || []).some((child) => {
                if (!(child instanceof HTMLElement)) return false;
                return !child.hidden && child.style.display !== 'none'
                    && !!String(child.textContent || child.innerHTML || '').trim();
            });
            compactMeta.style.display = hasVisibleChild ? '' : 'none';
            const titleRow = compactMeta.parentElement;
            if (titleRow instanceof HTMLElement) {
                titleRow.classList.toggle('tm-checklist-title-row--has-compact-meta', hasVisibleChild);
            }
            touched = true;
        }
        return touched;
    }

    function __tmEnsureChecklistTimeNode(itemEl, field) {
        const item = itemEl instanceof Element ? itemEl : null;
        const key = String(field || '').trim();
        if (!(item instanceof Element) || !key) return null;
        const metaFieldClassMap = {
            completionTime: 'tm-checklist-meta-chip',
            duration: 'tm-checklist-meta-chip',
            tomatoSummary: 'tm-checklist-meta-chip',
            startDateCompact: 'tm-checklist-meta-compact-start tm-checklist-meta-compact-date tm-checklist-meta-compact-date--start',
            completionTimeCompact: 'tm-checklist-meta-compact-time tm-checklist-meta-compact-date tm-checklist-meta-compact-date--completion',
            scheduleTimeCompact: 'tm-checklist-meta-compact-time',
            remainingTimeCompact: 'tm-checklist-meta-compact-remaining',
            durationCompact: 'tm-checklist-meta-compact-duration',
            tomatoSummaryCompact: 'tm-checklist-meta-compact-duration',
            tomatoEstimateCount: 'tm-checklist-meta-chip',
            tomatoCount: 'tm-checklist-meta-chip',
            tomatoEstimateCountCompact: 'tm-checklist-meta-compact-duration',
            tomatoCountCompact: 'tm-checklist-meta-compact-duration',
        };
        const className = metaFieldClassMap[key];
        if (!className) return null;
        const existing = item.querySelector(`[data-tm-task-time-field="${CSS.escape(key)}"]`);
        if (existing instanceof HTMLElement) return existing;
        const container = (key === 'completionTime' || key === 'duration' || key === 'tomatoSummary' || key === 'tomatoEstimateCount' || key === 'tomatoCount')
            ? __tmEnsureChecklistMetaContainer(item)
            : __tmEnsureChecklistCompactMetaContainer(item);
        if (!(container instanceof HTMLElement)) return null;
        const node = document.createElement('span');
        node.className = className;
        node.setAttribute('data-tm-task-time-field', key);
        if (key.endsWith('Compact')) node.setAttribute('data-tm-checklist-compact-field', key.slice(0, -7));
        node.style.display = 'none';
        if (key === 'scheduleTimeCompact') {
            const completionNode = container.querySelector('[data-tm-checklist-compact-field="completionTime"]');
            if (completionNode) completionNode.after(node);
            else {
                const order = __tmGetChecklistCompactMetaFieldOrder();
                const next = Array.from(container.children).find((child) => order.indexOf(child.getAttribute('data-tm-checklist-compact-field')) > order.indexOf('scheduleTime'));
                container.insertBefore(node, next || null);
            }
        } else container.appendChild(node);
        return node;
    }

    function __tmUpdateChecklistTaskPriorityInDOM(taskId, itemEl = null, taskLike = null) {
        const tid = String(taskId || '').trim();
        const item = itemEl instanceof HTMLElement ? itemEl : (tid ? __tmViewControllers?.checklist?.findItem?.(tid) : null);
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : (tid ? (__tmTaskStateKernel.getTask(tid) || null) : null);
        if (!(item instanceof HTMLElement) || !task) return false;
        __tmUpdateTaskCheckboxPriorityInDOM(item, task);
        let chip = item.querySelector('[data-tm-field="priority"]');
        const priority = String(task.priority || '').trim();
        const visible = !!priority && priority !== 'none';
        if (!visible) {
            if (chip instanceof HTMLElement) {
                try { chip.remove(); } catch (e) {
                    chip.style.display = 'none';
                    chip.innerHTML = '';
                }
            }
            __tmSyncChecklistMetaContainerVisibility(item);
            return true;
        }
        if (!(chip instanceof HTMLElement)) {
            const meta = __tmEnsureChecklistMetaContainer(item);
            if (!(meta instanceof HTMLElement)) return false;
            chip = document.createElement('span');
            chip.className = 'tm-checklist-meta-chip';
            chip.setAttribute('data-tm-field', 'priority');
            meta.appendChild(chip);
        }
        chip.style.display = '';
        chip.innerHTML = __tmRenderPriorityJira(priority, false);
        __tmSyncChecklistMetaContainerVisibility(item);
        return true;
    }

    function __tmUpdateChecklistTaskPinnedInDOM(taskId, itemEl = null, taskLike = null) {
        const tid = String(taskId || '').trim();
        const item = itemEl instanceof HTMLElement ? itemEl : (tid ? __tmViewControllers?.checklist?.findItem?.(tid) : null);
        const task = (taskLike && typeof taskLike === 'object') ? taskLike : (tid ? (__tmTaskStateKernel.getTask(tid) || null) : null);
        if (!(item instanceof HTMLElement) || !task) return false;
        const titleRow = item.querySelector('.tm-checklist-title-row');
        if (!(titleRow instanceof HTMLElement)) return false;
        const chip = titleRow.querySelector('[data-tm-field="pinned"]');
        if (chip instanceof HTMLElement) {
            try { chip.remove(); } catch (e) {
                chip.style.display = 'none';
                chip.innerHTML = '';
            }
        }
        return !!__tmUpdatePinnedInlineIconInDOM(item, task) || true;
    }

    function __tmUpdateTaskCustomFieldsInDOM(container, task, patch = {}) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        const patchFieldValues = (patch && typeof patch.customFieldValues === 'object' && patch.customFieldValues)
            ? patch.customFieldValues
            : null;
        const taskFieldValues = (taskLike.customFieldValues && typeof taskLike.customFieldValues === 'object')
            ? taskLike.customFieldValues
            : {};
        const domFieldIds = Array.from(root.querySelectorAll('[data-tm-custom-field-cell]'))
            .map((el) => String(el?.getAttribute?.('data-tm-custom-field-cell') || '').trim())
            .filter(Boolean);
        const fieldIds = Array.from(new Set(
            domFieldIds
                .concat(Object.keys(taskFieldValues || {}))
                .concat(Object.keys(patchFieldValues || {}))
        ));
        let touched = false;
        const syncCompactWrapVisibility = (wrap) => {
            if (!(wrap instanceof HTMLElement)) return;
            __tmSyncChecklistMetaContainerVisibility(wrap.closest('.tm-checklist-item'));
        };
        fieldIds.forEach((fieldId) => {
            const fid = String(fieldId || '').trim();
            if (!fid) return;
            const field = __tmGetCustomFieldDefMap().get(fid);
            if (!field || field?.enabled === false) return;
            const value = __tmGetTaskCustomFieldValue(taskLike, fieldId);
            const nodes = Array.from(root.querySelectorAll(`[data-tm-custom-field-cell="${CSS.escape(fid)}"]`))
                .filter((node) => node instanceof HTMLElement
                    && (!root.matches('.tm-kanban-card,.tm-whiteboard-node')
                        || node.closest('.tm-kanban-card,.tm-whiteboard-node') === root));
            nodes.forEach((node) => {
                if (node.classList.contains('tm-task-card-custom-field')) {
                    node.innerHTML = __tmBuildCustomFieldDisplayHtml(field, value, {
                        emptyText: String(field.name || fid).trim() || fid,
                        withFieldName: true, compactDate: true,
                        maxTags: String(field?.type || '').trim() === 'multi' ? 2 : 1,
                    });
                    touched = true;
                    return;
                }
                const cell = node.querySelector('.tm-custom-field-cell');
                if (cell instanceof HTMLElement) {
                    if (field.type === 'text') {
                        const text = String(__tmNormalizeCustomFieldValue(field, value) || '').trim();
                        if (text) node.title = text;
                        else node.removeAttribute('title');
                    }
                    cell.innerHTML = __tmBuildCustomFieldDisplayHtml(field, value, {
                        allowEmpty: false,
                        maxTags: String(field?.type || '').trim() === 'multi' ? 2 : 1,
                    });
                    touched = true;
                    return;
                }
                if (node.classList.contains('tm-checklist-meta-compact-custom-field')) {
                    const html = __tmBuildChecklistCustomFieldHtml(field, value);
                    node.innerHTML = html;
                    node.style.display = html ? '' : 'none';
                    syncCompactWrapVisibility(node.closest('.tm-checklist-meta-compact'));
                    touched = true;
                    return;
                }
            });
            if (nodes.length || !root.classList.contains('tm-checklist-item')) return;
            if (String(field?.type || '').trim() === 'text') return;
            const compactFields = globalThis.__tmViewPolicy?.getCompactChecklistMetaFieldSetForCurrentHost?.() || new Set(__tmGetCompactChecklistMetaFieldsForCurrentHost());
            if (!(compactFields instanceof Set) || !compactFields.has(`customField:${fid}`)) return;
            const html = __tmBuildChecklistCustomFieldHtml(field, value);
            if (!html) return;
            const titleRow = root.querySelector('.tm-checklist-title-row');
            if (!(titleRow instanceof HTMLElement)) return;
            let compactWrap = titleRow.querySelector('.tm-checklist-meta-compact');
            if (!(compactWrap instanceof HTMLElement)) {
                compactWrap = document.createElement('div');
                compactWrap.className = 'tm-checklist-meta-compact';
                const before = titleRow.querySelector('.tm-status-tag[data-tm-field="status"],[data-tm-field="pinned"],.tm-checklist-mobile-toggle');
                if (before instanceof HTMLElement) titleRow.insertBefore(compactWrap, before);
                else titleRow.appendChild(compactWrap);
                titleRow.classList.add('tm-checklist-title-row--has-compact-meta');
            }
            const node = document.createElement('span');
            node.className = 'tm-checklist-meta-compact-custom-field';
            node.setAttribute('data-tm-checklist-compact-field', `customField:${fid}`);
            node.setAttribute('data-tm-custom-field-cell', fid);
            node.setAttribute('title', String(field?.name || fid).trim() || fid);
            node.innerHTML = html;
            compactWrap.appendChild(node);
            syncCompactWrapVisibility(compactWrap);
            touched = true;
        });
        return touched || fieldIds.length === 0;
    }

    function __tmUpdateTaskDoneInDOM(container, task, repeatChanged = false) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        const taskIds = Array.from(new Set([
            taskLike.id,
            taskLike.blockId,
            root.getAttribute?.('data-id'),
            root.getAttribute?.('data-task-id'),
        ].map((value) => String(value || '').trim()).filter(Boolean)));
        let projectedTask = null;
        for (const taskId of taskIds) {
            try {
                const candidate = globalThis.__tmTaskStore?.getProjected?.(taskId);
                if (candidate && typeof candidate === 'object') {
                    projectedTask = candidate;
                    break;
                }
            } catch (e) {}
        }
        const effectiveTask = projectedTask || taskLike;
        if (repeatChanged) __tmSyncTaskRepeatIconInDOM(root, effectiveTask);
        const taskDone = __tmIsTaskClosedForDisplay(effectiveTask);
        const taskCanceled = typeof __tmIsTaskCanceled === 'function' && __tmIsTaskCanceled(effectiveTask);
        let touched = false;
        let checkbox = null;
        for (const taskId of taskIds) {
            checkbox = root.querySelector(`.tm-task-checkbox[data-task-id="${CSS.escape(taskId)}"]`);
            if (checkbox instanceof HTMLInputElement) break;
        }
        if (!(checkbox instanceof HTMLInputElement) && !root.classList?.contains?.('tm-kanban-card')) {
            checkbox = root.querySelector('.tm-task-checkbox');
        }
        if (checkbox instanceof HTMLInputElement) {
            checkbox.classList.toggle('tm-task-checkbox--canceled', taskCanceled);
            if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(effectiveTask)) {
                const checkinDate = __tmNormalizeDateOnly(new Date());
                checkbox.checked = taskCanceled || __tmIsTaskCheckinChecked(effectiveTask, checkinDate);
                if (!checkbox.title || checkbox.hasAttribute('data-tm-checkin-hint')) {
                    checkbox.title = __tmGetTaskCheckinTodayHint(effectiveTask);
                    checkbox.setAttribute('data-tm-checkin-hint', '1');
                }
            } else {
                checkbox.checked = taskDone;
                if (repeatChanged && checkbox.hasAttribute('data-tm-checkin-hint')) {
                    checkbox.removeAttribute('data-tm-checkin-hint');
                    checkbox.removeAttribute('title');
                }
            }
            touched = true;
        }
        if (root.classList?.contains?.('tm-checklist-item')) {
            root.classList.toggle('tm-checklist-item--done', taskDone);
        }
        if (root.classList?.contains?.('tm-whiteboard-pool-item')) {
            root.classList.toggle('tm-whiteboard-pool-item--done', taskDone);
        }
        if (root.classList?.contains?.('tm-kanban-card')) {
            root.classList.toggle('tm-kanban-card--done', taskDone);
            root.classList.toggle('tm-kanban-card--overdue', __tmIsTaskCardDateOverdue(effectiveTask));
        }
        const taskText = root.classList?.contains?.('tm-kanban-card--sub')
            ? root.querySelector(':scope > .tm-kanban-subtask-row-main .tm-kanban-subtask-title')
            : (root.querySelector(':scope > .tm-kanban-card-top .tm-kanban-card-title-inline')
                || root.querySelector('.tm-task-text, .tm-whiteboard-stream-task-title'));
        if (taskText instanceof HTMLElement) {
            taskText.classList.toggle('tm-task-done', taskDone);
            touched = true;
        }
        if (!taskDone) {
            const taskId = String(effectiveTask.id || effectiveTask.blockId || '').trim();
            root.querySelectorAll('.tm-checklist-title, .tm-checklist-title-button, .tm-checklist-title-button > span, .tm-task-content-clickable, .tm-kanban-subtask-title, .tm-kanban-card-title-inline, .tm-task-text, .tm-whiteboard-stream-task-title').forEach((title) => {
                if (!(title instanceof HTMLElement)) return;
                if (taskId && !__tmDoesTaskDomTargetBelongToTask(title, taskId, root)) return;
                title.classList.toggle('tm-task-done', false);
                title.classList.toggle('is-done', false);
                touched = true;
            });
        }
        return touched;
    }

    function __tmBuildTaskInlineContentHtml(task, fallbackText = __tmT("kernel.noContent")) {
        const taskLike = (task && typeof task === 'object') ? task : {};
        const content = String(taskLike.content || '').trim() || String(fallbackText || __tmT("kernel.noContent")).trim() || __tmT("kernel.noContent");
        return `${API.renderTaskContentHtml(taskLike.markdown, content)}${__tmRenderGlobalCollectDocTaskInlineIcon(taskLike)}${__tmRenderRecurringTaskInlineIcon(taskLike)}${__tmRenderPinnedTaskInlineIcon(taskLike)}${__tmRenderRecurringInstanceBadge(taskLike, { className: 'tm-recurring-instance-badge--inline' })}`;
    }

    function __tmUpdateTaskContentInDOM(container, task) {
        const root = container instanceof Element ? container : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof Element) || !taskLike) return false;
        const html = __tmBuildTaskInlineContentHtml(taskLike);
        const titlePresentation = API.getTaskTitlePresentation(taskLike.markdown, taskLike.content || __tmT("kernel.noContent"));
        const titleText = titlePresentation.text;
        const taskId = String(taskLike.id || taskLike.blockId || '').trim();
        let touched = false;
        const targets = root.querySelectorAll('.tm-task-content-clickable, .tm-checklist-title-button > span, .tm-whiteboard-stream-task-title, .tm-cal-task-event-title-text');
        targets.forEach((el) => {
            if (!(el instanceof HTMLElement)) return;
            if (taskId && !__tmDoesTaskDomTargetBelongToTask(el, taskId, root)) return;
            if (el.classList.contains('tm-cal-task-event-title-text')) {
                if (el.closest('.tm-cal-task-event--schedule')) return;
                el.innerHTML = titlePresentation.html;
            } else if (el.closest('.tm-checklist-pane--compact') && el.parentElement?.classList.contains('tm-checklist-title-button')) {
                const badge = el.querySelector('.tm-task-completed-today-badge')?.outerHTML || '';
                el.innerHTML = __tmBuildChecklistTitleContentHtml(taskLike, titlePresentation.html, badge);
            } else el.innerHTML = html;
            try {
                if (typeof __tmApplyTooltipAttrsToElement === 'function') {
                    __tmApplyTooltipAttrsToElement(el, titleText, { side: 'bottom', ariaLabel: false });
                } else {
                    el.setAttribute('title', titleText);
                }
            } catch (e) {}
            try { __tmApplyTaskTitleOpacityToElement(el, taskLike); } catch (e) {}
            touched = true;
        });
        if (root.matches?.('.tm-checklist-item[data-id]')) {
            try { globalThis.__tmSyncChecklistWrappedTitleClasses?.(root); } catch (e) {}
        }
        if (root.closest?.('.tm-body--kanban')) {
            try { globalThis.__tmSyncKanbanSubtaskWrappedTitleClasses?.(root); } catch (e) {}
        }        return touched;
    }

    function __tmPatchVisibleTaskContentInDOM(taskId, taskLike = null) {
        const tid = String(taskId || taskLike?.id || taskLike?.blockId || '').trim();
        if (!tid) return false;
        const task = (taskLike && typeof taskLike === 'object')
            ? taskLike
            : (__tmTaskStateKernel.getTask(tid) || null);
        if (!task) return false;
        const aliases = new Set([tid]);
        try {
            (globalThis.__tmTaskStore?.getAliases?.(tid) || []).forEach((id) => {
                const alias = String(id || '').trim();
                if (alias) aliases.add(alias);
            });
        } catch (e) {}
        let touched = false;
        try {
            document.querySelectorAll(__TM_TASK_DOM_HOST_SELECTOR).forEach((host) => {
                if (!(host instanceof HTMLElement)) return;
                if (!aliases.has(__tmGetTaskDomHostId(host))) return;
                touched = !!__tmUpdateTaskContentInDOM(host, task) || touched;
            });
        } catch (e) {}
        try {
            aliases.forEach((alias) => {
                document.querySelectorAll(`[data-tm-detail-subtask-content="${CSS.escape(alias)}"]`).forEach((textarea) => {
                    touched = __tmPatchTaskTitleEditor(textarea, task) || touched;
                });
            });
        } catch (e) {}
        return touched;
    }

    function __tmUpdateTaskCardRemarkNodeInDOM(card, task, view) {
        const root = card instanceof HTMLElement ? card : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof HTMLElement) || !taskLike) return false;
        const enabled = __tmTaskCardFieldEnabled(view, 'remark');
        const nextRemark = enabled ? __tmRenderTaskCardRemark(taskLike) : '';
        let remarkEl = root.querySelector(':scope > .tm-task-card-remark');
        if (!(remarkEl instanceof HTMLElement)) remarkEl = root.querySelector('.tm-task-card-remark');
        root.classList.toggle('tm-kanban-card--has-remark', !!nextRemark);
        if (!nextRemark) {
            if (remarkEl instanceof HTMLElement) {
                remarkEl.remove();
                return true;
            }
            return false;
        }
        if (remarkEl instanceof HTMLElement) {
            remarkEl.outerHTML = nextRemark;
            return true;
        }
        const beforeSubtasks = root.querySelector(':scope > .tm-kanban-subtasks');
        if (beforeSubtasks instanceof HTMLElement) beforeSubtasks.insertAdjacentHTML('beforebegin', nextRemark);
        else root.insertAdjacentHTML('beforeend', nextRemark);
        return true;
    }

    const __TM_TASK_CARD_META_CHIP_PATCH_KEYS = Object.freeze([
        'priority',
        'customStatus',
        'done',
        'startDate',
        'completionTime',
        'dateMode',
        'duration',
        'customTime',
        'tomatoEstimateCount',
        'tomatoCount',
        'tomatoMinutes',
        'tomatoHours',
    ]);

    function __tmDoesPatchAffectTaskCardMetaChips(patch = {}) {
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        return __TM_TASK_CARD_META_CHIP_PATCH_KEYS.some((key) => Object.prototype.hasOwnProperty.call(nextPatch, key));
    }

    function __tmIsManagedTaskCardMetaChip(node) {
        if (!(node instanceof HTMLElement)) return false;
        if (node.classList.contains('tm-kanban-priority-chip')) return true;
        if (node.classList.contains('tm-status-tag')) return true;
        if (node.classList.contains('tm-task-card-custom-field')) return true;
        const field = String(node.getAttribute('data-tm-task-time-field') || '').trim();
        return field === 'startDate'
            || field === 'date'
            || field === 'scheduleTime'
            || field === 'remainingTime'
            || field === 'tomatoSummary'
            || field === 'tomatoEstimateCount'
            || field === 'tomatoCount';
    }

    function __tmBuildTaskCardManagedMetaChipsHtml(task, view, rootEl = null) {
        const taskLike = (task && typeof task === 'object') ? task : {};
        const viewKey = String(view || '').trim() === 'whiteboard' ? 'whiteboard' : 'kanban';
        const root = rootEl instanceof HTMLElement ? rootEl : null;
        const tid = String(taskLike.id || taskLike.blockId || root?.getAttribute?.('data-id') || root?.getAttribute?.('data-task-id') || '').trim();
        const editableWhiteboard = viewKey !== 'whiteboard'
            || !(root?.classList?.contains?.('tm-whiteboard-card--ghost') || taskLike.__tmGhost);
        const metaParts = [];

        if (__tmTaskCardFieldEnabled(viewKey, 'priority') && __tmShouldRenderTaskCardPriority(taskLike)) {
            const style = __tmBuildPriorityChipStyle(taskLike?.priority);
            if (viewKey === 'whiteboard') {
                metaParts.push(`<span class="tm-kanban-priority-chip" style="${style};cursor:${editableWhiteboard ? 'pointer' : 'default'};" ${editableWhiteboard ? `onclick="tmWhiteboardEditPriority('${escSq(tid)}', this, event)"` : ''}>${__tmRenderPriorityJira(taskLike?.priority, false)}</span>`);
            } else {
                metaParts.push(`<span class="tm-kanban-priority-chip" style="${style}" onclick="tmPickPriority('${escSq(tid)}', this, event)">${__tmRenderPriorityJira(taskLike?.priority, false)}</span>`);
            }
        }

        const taskDone = __tmIsTaskCompletedForProjection(taskLike);
        const keepCompletedStatusChip = __tmTaskCardAlwaysShowFieldEnabled('status');
        if (__tmTaskCardFieldEnabled(viewKey, 'status')
            && __tmShouldRenderTaskCardStatus(taskLike)
            && (!taskDone || keepCompletedStatusChip)) {
            const opt = __tmResolveTaskStatusDisplayOption(taskLike, __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []), {
                fallbackColor: taskDone ? '#9e9e9e' : '#757575',
                fallbackName: taskDone ? __tmT("quickbar.done") : __tmT("homepage.toDo"),
            });
            const style = __tmBuildStatusChipStyle(opt.color || '#757575');
            const label = esc(String(opt.name || opt.id || (taskDone ? __tmT("quickbar.done") : '')).trim());
            if (taskDone) {
                metaParts.push(`<span class="tm-status-tag" style="${style};cursor:default;">${label || esc(__tmT("quickbar.done"))}</span>`);
            } else if (viewKey === 'whiteboard') {
                metaParts.push(`<span class="tm-status-tag" style="${style};cursor:${editableWhiteboard ? 'pointer' : 'default'};" ${editableWhiteboard ? `onclick="tmWhiteboardEditStatus('${escSq(tid)}', this, event)"` : ''}>${label}</span>`);
            } else {
                metaParts.push(`<span class="tm-status-tag" style="${style}" onclick="tmKanbanOpenStatusSelect('${escSq(tid)}', this, event)">${label}</span>`);
            }
        }

        if (__tmTaskCardFieldEnabled(viewKey, 'startDate')) {
            metaParts.push(__tmRenderTaskCardStartDateHtml(taskLike, viewKey, editableWhiteboard));
        }
        if (__tmTaskCardFieldEnabled(viewKey, 'date') && __tmShouldRenderTaskCardDate(taskLike, viewKey)) {
            const dateValue = __tmGetTaskCardDateValue(taskLike, viewKey);
            const dateText = dateValue ? __tmFormatTaskCardDateValue(taskLike, viewKey) : '';
            const dateChipClass = `${dateValue ? ' tm-kanban-chip--date-has-value' : ' tm-kanban-chip--date-empty'}${__tmIsTaskCardDateOverdue(taskLike) ? ' tm-kanban-chip--date-overdue' : ''}`;
            if (viewKey === 'whiteboard') {
                metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted tm-kanban-chip--date${dateChipClass}" data-tm-task-time-field="date" style="cursor:${editableWhiteboard ? 'pointer' : 'default'};" ${editableWhiteboard ? `onclick="tmWhiteboardEditDate('${escSq(tid)}', event)"` : ''} title="${editableWhiteboard ? __tmT("calendar.clickToPickADate") : ''}">${esc(dateText || __tmT("calendar.due"))}</span>`);
            } else {
                metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted tm-kanban-chip--date${dateChipClass}" data-tm-task-time-field="date" onclick="tmKanbanPickDate('${escSq(tid)}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.clickToPickADate")}">${esc(dateText || __tmT("calendar.due"))}</span>`);
            }
        }

        if (__tmTaskCardFieldEnabled(viewKey, 'scheduleTime')) {
            const scheduleTime = __tmRenderTaskScheduleTimeHtml(taskLike);
            if (scheduleTime) metaParts.push(scheduleTime);
        }
        if (__tmTaskCardFieldEnabled(viewKey, 'remainingTime') && __tmShouldRenderTaskCardRemainingTime(taskLike, __tmTaskCardFieldEnabled(viewKey, 'date'))) {
            const remainingInfo = __tmGetTaskRemainingTimeInfo(taskLike);
            const remainingLabel = String(remainingInfo?.label || '').trim();
            metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="remainingTime" title="${esc(remainingLabel)}">${__tmRenderTaskRemainingTimeInfoHtml(remainingInfo)}</span>`);
        }

        if (__tmTaskCardFieldEnabled(viewKey, 'tomatoSummary')) {
            const text = __tmGetTaskTomatoSummaryText(taskLike);
            if (text) {
                const clickAttr = viewKey === 'whiteboard'
                    ? (editableWhiteboard ? `onclick="tmEditFocusSummaryInline('${escSq(tid)}', this)"` : '')
                    : `onclick="tmEditFocusSummaryInline('${escSq(tid)}', this)"`;
                const styleAttr = viewKey === 'whiteboard' ? ` style="cursor:${editableWhiteboard ? 'pointer' : 'default'};"` : '';
                metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoSummary"${styleAttr} ${clickAttr} title="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.durationPomodoro")}">${__tmGetTaskTomatoSummaryHtml(taskLike)}</span>`);
            }
        }
        if (__tmTaskCardFieldEnabled(viewKey, 'tomatoEstimateCount')) {
            const text = __tmGetTomatoCountDisplay(__tmGetTaskTomatoEstimateCount(taskLike));
            if (text) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoEstimateCount">${__tmGetTomatoCountDisplayHtml(__tmGetTaskTomatoEstimateCount(taskLike))}</span>`);
        }
        if (__tmTaskCardFieldEnabled(viewKey, 'tomatoCount')) {
            const text = __tmGetTomatoCountDisplay(__tmGetTaskTomatoCount(taskLike));
            if (text) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoCount">${__tmGetActualTomatoCountDisplayHtml(__tmGetTaskTomatoCount(taskLike))}</span>`);
        }
        const customFieldChips = __tmRenderTaskCardCustomFieldChips(taskLike, __tmGetTaskCardFieldList(viewKey), editableWhiteboard);
        if (customFieldChips) metaParts.push(customFieldChips);
        return metaParts.join('');
    }

    function __tmSyncTaskCardMetaChipsInDOM(card, task, view) {
        const root = card instanceof HTMLElement ? card : null;
        const taskLike = (task && typeof task === 'object') ? task : null;
        if (!(root instanceof HTMLElement) || !taskLike) return false;
        if (!root.classList.contains('tm-kanban-card') && !root.classList.contains('tm-whiteboard-node')) return false;
        root.classList.toggle('tm-kanban-card--overdue', __tmIsTaskCardDateOverdue(taskLike));
        root.classList.toggle('tm-kanban-card--has-date', typeof __tmHasTaskCardDate === 'function'
            ? __tmHasTaskCardDate(taskLike)
            : !!String(taskLike?.startDate || taskLike?.start_date || taskLike?.completionTime || taskLike?.completion_time || '').trim());
        const isSub = root.classList.contains('tm-kanban-card--sub')
            || root.classList.contains('tm-whiteboard-subcard')
            || root.classList.contains('tm-whiteboard-node--sub');
        const metaSelector = isSub
            ? ':scope > .tm-kanban-subtask-row-main .tm-kanban-subtask-meta'
            : ':scope > .tm-kanban-card-top .tm-kanban-card-meta';
        const hostSelector = isSub
            ? ':scope > .tm-kanban-subtask-row-main .tm-kanban-subtask-text'
            : ':scope > .tm-kanban-card-top .tm-kanban-card-text';
        let meta = root.querySelector(metaSelector);
        const preservedNodes = (meta instanceof HTMLElement)
            ? Array.from(meta.children || []).filter((node) => node instanceof HTMLElement && !__tmIsManagedTaskCardMetaChip(node))
            : [];
        const managedHtml = __tmBuildTaskCardManagedMetaChipsHtml(taskLike, view, root);
        if (!managedHtml && preservedNodes.length === 0) {
            if (meta instanceof HTMLElement) meta.remove();
            return true;
        }
        if (!(meta instanceof HTMLElement)) {
            const host = root.querySelector(hostSelector);
            if (!(host instanceof HTMLElement)) return false;
            meta = document.createElement('div');
            meta.className = isSub ? 'tm-kanban-subtask-meta' : 'tm-kanban-card-meta';
            host.appendChild(meta);
        }
        meta.classList.toggle('tm-task-date-rollup', !!globalThis.__tmIsTaskDateRollup?.(taskLike));
        meta.replaceChildren();
        if (managedHtml) meta.insertAdjacentHTML('beforeend', managedHtml);
        preservedNodes.forEach((node) => {
            try { meta.appendChild(node); } catch (e) {}
        });
        return true;
    }

    function __tmSyncWhiteboardDependencyClassesInDOM() {
        if (!(state.modal instanceof Element) || typeof __tmBuildWhiteboardDependencyAffectedTaskIdSet !== 'function') return false;
        const nodes = Array.from(state.modal.querySelectorAll('.tm-whiteboard-node[data-task-id]'))
            .filter((node) => node instanceof HTMLElement);
        if (!nodes.length) return false;
        const globalCanvas = typeof __tmIsWhiteboardGlobalCanvasActive === 'function' && __tmIsWhiteboardGlobalCanvasActive();
        const entriesByGroup = new Map();
        nodes.forEach((node) => {
            const taskId = String(node.getAttribute('data-task-id') || '').trim();
            if (!taskId) return;
            const docId = String(node.getAttribute('data-doc-id') || '').trim();
            const groupKey = globalCanvas ? '__global__' : (docId || '__unknown__');
            const task = globalThis.__tmTaskStore?.getProjected?.(taskId)
                || __tmTaskStateKernel.getTask(taskId)
                || (typeof __tmGetWhiteboardOutlineTaskLike === 'function' ? __tmGetWhiteboardOutlineTaskLike(taskId, docId) : null);
            if (!task || typeof task !== 'object') return;
            if (!entriesByGroup.has(groupKey)) entriesByGroup.set(groupKey, []);
            entriesByGroup.get(groupKey).push({ node, task });
        });
        let touched = false;
        entriesByGroup.forEach((entries, groupKey) => {
            const links = globalCanvas
                ? (typeof __tmGetWhiteboardGlobalTaskLinks === 'function' ? __tmGetWhiteboardGlobalTaskLinks(__tmGetWhiteboardActiveBoardKey()) : [])
                : (typeof __tmGetAllTaskLinks === 'function' ? __tmGetAllTaskLinks({ docId: groupKey, includeAuto: true }) : []);
            const affected = __tmBuildWhiteboardDependencyAffectedTaskIdSet(
                entries.map((entry) => entry.task),
                links,
                __tmNormalizeDateOnly(new Date()),
            );
            entries.forEach(({ node, task }) => {
                const hasDate = typeof __tmHasTaskCardDate === 'function'
                    ? __tmHasTaskCardDate(task)
                    : !!String(task?.startDate || task?.start_date || task?.completionTime || task?.completion_time || '').trim();
                const isOverdue = __tmIsTaskCardDateOverdue(task);
                const isAffected = affected.has(String(task?.id || '').trim());
                node.classList.toggle('tm-kanban-card--has-date', hasDate);
                node.classList.toggle('tm-kanban-card--overdue', isOverdue);
                node.classList.toggle('tm-kanban-card--dependency-affected', isAffected);
                touched = true;
            });
        });
        return touched;
    }

    const __tmViewControllers = {
        // Clearing a rule can change the displayed date without writing either date field.
        hasRepeatPatch(patch) {
            return 'repeatRule' in patch || 'repeatState' in patch || 'repeat_rule' in patch || 'repeat_state' in patch;
        },
        hasTimePatch(patch) {
            return ['startDate', 'completionTime', 'dateMode', 'taskCompleteAt', 'duration', 'tomatoEstimateCount',
                'tomatoCount', 'tomatoMinutes', 'tomatoHours', 'customTime', 'done']
                .some(key => Object.prototype.hasOwnProperty.call(patch, key));
        },
        list: {
            findRow(taskId) {
                const tid = String(taskId || '').trim();
                if (!tid || !(state.modal instanceof Element)) return null;
                return state.modal.querySelector(`#tmTaskTable tbody tr[data-id="${CSS.escape(tid)}"]`);
            },
            patchTask(taskId, patch = {}) {
                const row = this.findRow(taskId);
                const task = globalThis.__tmTaskStore?.getProjected?.(taskId)
                    || __tmTaskStateKernel.getTask(taskId);
                if (!(row instanceof HTMLElement) || !task) return false;
                const repeatChanged = __tmViewControllers.hasRepeatPatch(patch);
                let touched = false;
                if (Object.prototype.hasOwnProperty.call(patch, 'content')) touched = !!__tmUpdateTaskContentInDOM(row, task) || touched;
                if (repeatChanged || 'done' in patch || 'customStatus' in patch) {
                    touched = !!__tmUpdateTaskDoneInDOM(row, task, repeatChanged) || touched;
                    touched = !!__tmUpdateTaskStatusTagInDOM(row, task) || touched;
                }
                if (Object.prototype.hasOwnProperty.call(patch, 'priority')) touched = !!__tmUpdateTaskPriorityInDOM(row, task) || touched;
                if (__tmDoesPatchAffectPriorityScore(patch)) touched = !!__tmUpdateTaskScoreInDOM(row, task) || touched;
                if (Object.prototype.hasOwnProperty.call(patch, 'pinned')) touched = !!__tmUpdateTaskPinnedInDOM(row, task) || touched;
                if (Object.prototype.hasOwnProperty.call(patch, 'remark')) touched = !!__tmUpdateTaskRemarkInDOM(row, task) || touched;
                if (Object.prototype.hasOwnProperty.call(patch, 'attachments')) touched = !!__tmUpdateTaskAttachmentsInDOM(row, task) || touched;
                if (Object.prototype.hasOwnProperty.call(patch, 'customFieldValues')) touched = !!__tmUpdateTaskCustomFieldsInDOM(row, task, patch) || touched;
                if (repeatChanged || __tmViewControllers.hasTimePatch(patch)) {
                    touched = !!__tmUpdateListTaskTimeInDOM(taskId, row, task) || touched;
                }
                return touched;
            },
        },
        checklist: {
            findItem(taskId) {
                const tid = String(taskId || '').trim();
                if (!tid || !(state.modal instanceof Element)) return null;
                return state.modal.querySelector(`.tm-checklist-item[data-id="${CSS.escape(tid)}"]`);
            },
            patchTask(taskId, patch = {}) {
                const item = this.findItem(taskId);
                const task = globalThis.__tmTaskStore?.getProjected?.(taskId)
                    || __tmTaskStateKernel.getTask(taskId);
                if (!(item instanceof HTMLElement) || !task) return false;
                const repeatChanged = __tmViewControllers.hasRepeatPatch(patch);
                let touched = false;
                let handled = false;
                let timePatched = null;
                if (Object.prototype.hasOwnProperty.call(patch, 'content')) {
                    touched = !!__tmUpdateTaskContentInDOM(item, task) || touched;
                    handled = true;
                }
                if (repeatChanged || 'done' in patch || 'customStatus' in patch) {
                    touched = !!__tmUpdateTaskDoneInDOM(item, task, repeatChanged) || touched;
                    touched = !!__tmUpdateTaskStatusTagInDOM(item, task) || touched;
                    handled = true;
                }
                if (Object.prototype.hasOwnProperty.call(patch, 'priority')) {
                    touched = !!__tmUpdateChecklistTaskPriorityInDOM(taskId, item, task) || touched;
                    handled = true;
                }
                if (Object.prototype.hasOwnProperty.call(patch, 'pinned')) {
                    touched = !!__tmUpdateChecklistTaskPinnedInDOM(taskId, item, task) || touched;
                    handled = true;
                }
                if (Object.prototype.hasOwnProperty.call(patch, 'remark')) {
                    touched = !!__tmUpdateTaskRemarkInDOM(item, task) || touched;
                    handled = true;
                }
                if (Object.prototype.hasOwnProperty.call(patch, 'attachments')) {
                    touched = !!__tmUpdateTaskAttachmentsInDOM(item, task) || touched;
                    handled = true;
                }
                if (Object.prototype.hasOwnProperty.call(patch, 'customFieldValues')) {
                    touched = !!__tmUpdateTaskCustomFieldsInDOM(item, task, patch) || touched;
                    handled = true;
                }
                if (repeatChanged || __tmViewControllers.hasTimePatch(patch)) {
                    timePatched = !!__tmUpdateChecklistTaskTimeInDOM(taskId, item, task);
                    touched = timePatched || touched;
                    handled = true;
                }
                if (timePatched === false) return false;
                if (__tmDoesPatchAffectPriorityScore(patch)) touched = !!__tmApplyTaskTitleOpacityInContainer(item, task) || touched;
                return touched || handled;
            },
        },
        detail: {
            patchTask(taskId, patch = {}) {
                const nextPatch = (patch && typeof patch === 'object') ? patch : {};
                let touched = false;
                if (Object.prototype.hasOwnProperty.call(nextPatch, 'priority')
                    && typeof __tmPatchVisibleTaskDetailSubtaskPriorityInPlace === 'function') {
                    touched = !!__tmPatchVisibleTaskDetailSubtaskPriorityInPlace(taskId) || touched;
                }
                touched = !!__tmRefreshVisibleTaskDetailForTask(taskId, {
                    patch: nextPatch,
                }) || touched;
                return touched;
            },
        },
        timeline: {
            patchTask(taskId, patch = {}) {
                const tid = String(taskId || '').trim();
                const task = globalThis.__tmTaskStore?.getProjected?.(tid)
                    || __tmTaskStateKernel.getTask(tid);
                if (!tid || !task || !(state.modal instanceof Element)) return false;
                if (String(state.viewMode || '').trim() !== 'timeline') return false;
                const repeatChanged = __tmViewControllers.hasRepeatPatch(patch);
                let touched = false;
                const row = state.modal.querySelector(`#tmTimelineLeftTable tbody tr[data-id="${CSS.escape(tid)}"]`);
                if (row instanceof HTMLElement) {
                    if (Object.prototype.hasOwnProperty.call(patch, 'customFieldValues')) {
                        touched = !!__tmUpdateTaskCustomFieldsInDOM(row, task, patch) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'content')) {
                        touched = !!__tmUpdateTaskContentInDOM(row, task) || touched;
                    }
                    if (repeatChanged || 'done' in patch || 'customStatus' in patch) {
                        touched = !!__tmUpdateTaskDoneInDOM(row, task, repeatChanged) || touched;
                        touched = !!__tmUpdateTaskStatusTagInDOM(row, task) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'priority')) {
                        touched = !!__tmUpdateTaskPriorityInDOM(row, task) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'pinned')) touched = !!__tmUpdateTaskPinnedInDOM(row, task) || touched;
                    if (Object.prototype.hasOwnProperty.call(patch, 'remark')) touched = !!__tmUpdateTaskRemarkInDOM(row, task) || touched;
                    if (Object.prototype.hasOwnProperty.call(patch, 'attachments')) touched = !!__tmUpdateTaskAttachmentsInDOM(row, task) || touched;
                    if (repeatChanged || __tmViewControllers.hasTimePatch(patch)) {
                        touched = !!__tmUpdateListTaskTimeInDOM(tid, row, task) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'startDate')
                        || Object.prototype.hasOwnProperty.call(patch, 'completionTime')
                        || Object.prototype.hasOwnProperty.call(patch, 'milestone')) {
                        touched = !!__tmUpdateTimelineTaskInDOM(tid) || touched;
                    }
                    if (__tmDoesPatchAffectPriorityScore(patch)) touched = !!__tmUpdateTaskScoreInDOM(row, task) || touched;
                }
                return touched;
            },
        },
        kanban: {
            findCards(taskId) {
                const tid = String(taskId || '').trim();
                if (!tid || !(state.modal instanceof Element)) return [];
                return Array.from(state.modal.querySelectorAll(`.tm-kanban-card[data-id="${CSS.escape(tid)}"]`))
                    .filter((card) => card instanceof HTMLElement);
            },
            patchTask(taskId, patch = {}) {
                const tid = String(taskId || '').trim();
                const task = globalThis.__tmTaskStore?.getProjected?.(tid)
                    || __tmTaskStateKernel.getTask(tid);
                const cards = this.findCards(tid);
                if (!cards.length || !task) return false;
                const repeatChanged = __tmViewControllers.hasRepeatPatch(patch);
                let touched = false;
                cards.forEach((card) => {
                    if (Object.prototype.hasOwnProperty.call(patch, 'content')) {
                        touched = !!__tmUpdateTaskContentInDOM(card, task) || touched;
                    }
                    if (repeatChanged || 'done' in patch || 'customStatus' in patch) {
                        touched = !!__tmUpdateTaskDoneInDOM(card, task, repeatChanged) || touched;
                    }
                    if (repeatChanged || __tmDoesPatchAffectTaskCardMetaChips(patch)) {
                        touched = !!__tmSyncTaskCardMetaChipsInDOM(card, task, 'kanban') || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'customFieldValues')) {
                        touched = !!__tmUpdateTaskCustomFieldsInDOM(card, task, patch) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'priority')) {
                        touched = !!__tmUpdateTaskCheckboxPriorityInDOM(card, task) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'pinned')) {
                        const pinned = __tmIsTaskPinned(task);
                        card.classList.toggle('tm-kanban-card--pinned', pinned);
                        card.style.borderLeft = pinned
                            ? '3px solid var(--tm-primary-color)'
                            : '';
                        touched = true;
                    }
                    if (__tmDoesPatchAffectPriorityScore(patch)) {
                        const title = card.classList.contains('tm-kanban-card--sub')
                            ? card.querySelector(':scope > .tm-kanban-subtask-row-main .tm-kanban-subtask-title')
                            : card.querySelector(':scope > .tm-kanban-card-top .tm-kanban-card-head .tm-kanban-card-title-inline');
                        if (title instanceof HTMLElement) touched = !!__tmApplyTaskTitleOpacityToElement(title, task) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'remark')) {
                        touched = !!__tmUpdateTaskCardRemarkNodeInDOM(card, task, 'kanban') || touched;
                    }
                });
                return touched;
            },
        },
        whiteboard: {
            patchTask(taskId, patch = {}) {
                const tid = String(taskId || '').trim();
                const task = globalThis.__tmTaskStore?.getProjected?.(tid)
                    || __tmTaskStateKernel.getTask(tid);
                if (!tid || !task || !(state.modal instanceof Element)) return false;
                const repeatChanged = __tmViewControllers.hasRepeatPatch(patch);
                let touched = false;
                const nodes = state.modal.querySelectorAll(
                    `.tm-whiteboard-stream-task-head[data-task-id="${CSS.escape(tid)}"],` +
                    `.tm-whiteboard-stream-task-node[data-task-id="${CSS.escape(tid)}"],` +
                    `.tm-whiteboard-node[data-task-id="${CSS.escape(tid)}"]` +
                    (repeatChanged ? `,.tm-whiteboard-pool-item[data-task-id="${CSS.escape(tid)}"]` : '')
                );
                nodes.forEach((node) => {
                    if (!(node instanceof HTMLElement)) return;
                    if (Object.prototype.hasOwnProperty.call(patch, 'content')) {
                        touched = !!__tmUpdateTaskContentInDOM(node, task) || touched;
                    }
                    if (repeatChanged || 'done' in patch || 'customStatus' in patch) {
                        touched = !!__tmUpdateTaskDoneInDOM(node, task, repeatChanged) || touched;
                    }
                    if (repeatChanged || __tmDoesPatchAffectTaskCardMetaChips(patch)) {
                        touched = !!__tmSyncTaskCardMetaChipsInDOM(node, task, 'whiteboard') || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'customFieldValues')) {
                        touched = !!__tmUpdateTaskCustomFieldsInDOM(node, task, patch) || touched;
                    }
                    if (Object.prototype.hasOwnProperty.call(patch, 'priority')) {
                        touched = !!__tmUpdateTaskCheckboxPriorityInDOM(node, task) || touched;
                    }
                    if (__tmDoesPatchAffectPriorityScore(patch)) touched = !!__tmApplyTaskTitleOpacityInContainer(node, task) || touched;
                    if (Object.prototype.hasOwnProperty.call(patch, 'remark') && node.classList.contains('tm-whiteboard-node')) {
                        touched = !!__tmUpdateTaskCardRemarkNodeInDOM(node, task, 'whiteboard') || touched;
                    }
                });
                if (Object.prototype.hasOwnProperty.call(patch, 'done')
                    || Object.prototype.hasOwnProperty.call(patch, 'customStatus')
                    || Object.prototype.hasOwnProperty.call(patch, 'startDate')
                    || Object.prototype.hasOwnProperty.call(patch, 'completionTime')) {
                    touched = __tmSyncWhiteboardDependencyClassesInDOM() || touched;
                }
                return touched;
            },
        },
    };

    function __tmSyncVisibleCalendarTaskPatch(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const opts = (options && typeof options === 'object') ? options : {};
        if (!tid || !__tmPatchAffectsCalendar(nextPatch)) return false;
        const calApi = globalThis.__tmCalendar;
        if (!calApi) return false;
        const viewMode = String(state.viewMode || '').trim();
        const main = viewMode === 'calendar';
        const side = typeof __tmShouldShowCalendarSideDock === 'function'
            ? __tmShouldShowCalendarSideDock()
            : !main;
        if (!main && !side) return true;
        const reason = String(opts.reason || 'task-calendar-field-patch').trim() || 'task-calendar-field-patch';
        const keys = __tmGetPatchFieldKeys(nextPatch);
        const directTaskDateKeys = new Set(['content', 'startDate', 'completionTime', 'taskDateColor']);
        const hasDirectTaskDatePatch = keys.some((key) => directTaskDateKeys.has(String(key || '').trim()));
        const hasDonePatch = Object.prototype.hasOwnProperty.call(nextPatch, 'done');
        const priorityPatchedInPlace = Object.prototype.hasOwnProperty.call(nextPatch, 'priority')
            && typeof calApi.syncTaskPriorityInPlace === 'function'
            && calApi.syncTaskPriorityInPlace(tid, { main, side }) === true;
        const needsVisibleReadback = !hasDirectTaskDatePatch && keys.some((key) => {
            const normalized = String(key || '').trim();
            if (normalized === 'priority' && priorityPatchedInPlace) return false;
            return !directTaskDateKeys.has(normalized) && normalized !== 'done';
        });
        let handled = priorityPatchedInPlace;
        const requestFallback = (summary) => {
            const needsMainRefresh = main && summary?.needsMainRefresh === true;
            const needsSideRefresh = side && summary?.needsSideRefresh === true;
            if (!needsMainRefresh && !needsSideRefresh) return;
            try {
                calApi.requestRefresh?.({
                    reason: `${reason}:visible-fallback`,
                    main: needsMainRefresh,
                    side: needsSideRefresh,
                    flushTaskPanel: false,
                    hard: false,
                });
            } catch (e) {}
        };
        if (hasDirectTaskDatePatch && typeof calApi.syncTaskDatePatchInPlace === 'function') {
            try {
                const summary = calApi.syncTaskDatePatchInPlace(tid, nextPatch, {
                    reason,
                    main,
                    side,
                    sideSourceRefresh: false,
                });
                handled = true;
                requestFallback(summary);
            } catch (e) {}
        }

        if (hasDonePatch && typeof calApi.syncTaskDoneInPlace === 'function') {
            try {
                calApi.syncTaskDoneInPlace(tid, !!nextPatch.done, {
                    main,
                    side,
                    flushTaskPanel: false,
                    allowRefetch: false,
                });
                handled = true;
            } catch (e) {}
        }
        if (needsVisibleReadback && typeof calApi.syncTaskDateInPlace === 'function') {
            try {
                Promise.resolve(calApi.syncTaskDateInPlace(tid, {
                    main,
                    side,
                    allowRefetch: false,
                })).then(requestFallback).catch(() => {
                    requestFallback({ needsMainRefresh: main, needsSideRefresh: side });
                });
                handled = true;
            } catch (e) {}
        }
        return handled;
    }

    function __tmRefreshTaskFieldsAcrossViews(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        if (!tid || !Object.keys(nextPatch).length) return false;
        const opts = (options && typeof options === 'object') ? options : {};
        const projectionManaged = opts.projectionManaged === true;
        const hasCustomFieldPatch = Object.prototype.hasOwnProperty.call(nextPatch, 'customFieldValues');
        const hasCalendarPatch = __tmPatchAffectsCalendar(nextPatch);
        if (hasCalendarPatch) {
            try { window.__tmCalendarAllTasksCache = null; } catch (e) {}
        }
        const viewMode = String(state.viewMode || '').trim();
        let taskBackgroundPatched = false;
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'taskBackgroundColor')) {
            try {
                const color = __tmNormalizeTaskBackgroundColor(nextPatch.taskBackgroundColor);
                document.querySelectorAll('[data-tm-task-background-id]').forEach((node) => {
                    if (String(node.getAttribute('data-tm-task-background-id') || '') !== tid) return;
                    node.setAttribute('data-tm-task-background', color);
                });
                taskBackgroundPatched = true;
            } catch (e) {}
        }
        const refreshWithFilters = projectionManaged ? false : __tmShouldRefreshWithFiltersForPatch(tid, nextPatch, opts);
        const needsProjectionRefresh = projectionManaged
            ? opts.projectionRequired === true
            : __tmDoesPatchNeedProjectionRefresh(tid, nextPatch, opts);
        if (Object.prototype.hasOwnProperty.call(nextPatch, 'taskBackgroundColor')) {
            try { __tmKanbanColsHtmlCache = null; } catch (e) {}
        }
        const fallbackNeeded = projectionManaged ? false : __tmShouldFallbackTaskFieldPatch(tid, nextPatch, opts);
        const suppressChecklistDetailSaveRefresh = __tmShouldSuppressChecklistDetailSaveRefresh(tid, nextPatch, opts);
        const allowMountedInactive = opts.allowMountedInactive === true
            && state.modal instanceof Element
            && document.body.contains(state.modal);
        if (!__tmIsPluginVisibleNow() && !allowMountedInactive) {
            if (!projectionManaged && opts.fallback !== false) {
                __tmScheduleViewRefresh({
                    mode: 'current',
                    withFilters: refreshWithFilters,
                    reason: String(opts.reason || 'task-field-hidden-fallback').trim() || 'task-field-hidden-fallback',
                });
            }
return false;
        }
        if (state.homepageOpen) {
            try {
                __tmScheduleHomepageRefresh(String(opts.reason || 'homepage-field-patch').trim() || 'homepage-field-patch');
            } catch (e) {}
            return true;
        }
        const hasContentPatch = Object.prototype.hasOwnProperty.call(nextPatch, 'content');
        const controllerPatch = hasContentPatch
            ? Object.fromEntries(Object.entries(nextPatch).filter(([key]) => key !== 'content' && key !== 'markdown'))
            : nextPatch;
        const hasControllerPatch = Object.keys(controllerPatch).length > 0;
        let refreshed = taskBackgroundPatched || (hasContentPatch ? !!__tmPatchVisibleTaskContentInDOM(tid) : false);
        if (hasContentPatch && viewMode === 'timeline') {
            refreshed = !!__tmUpdateTimelineTaskInDOM(tid) || refreshed;
        }
        let refreshedList = false;
        let refreshedChecklist = false;
        let refreshedDetail = false;
        if (viewMode === 'list' && hasControllerPatch) {
            refreshedList = !!__tmViewControllers.list.patchTask(tid, controllerPatch);
            refreshed = refreshedList || refreshed;
        }
        if (viewMode === 'checklist' && hasControllerPatch) {
            const checklistPatched = !!__tmViewControllers.checklist.patchTask(tid, controllerPatch);
            refreshedChecklist = checklistPatched;
refreshed = checklistPatched || refreshed;
            if (checklistPatched) {
                try {
                    __tmArmChecklistRenderGuard(String(opts.reason || 'task-field-checklist-patch').trim() || 'task-field-checklist-patch');
                } catch (e) {}
            }
        }
        if (viewMode === 'timeline' && hasControllerPatch) refreshed = !!__tmViewControllers.timeline.patchTask(tid, controllerPatch) || refreshed;
        if ((viewMode === 'kanban' || viewMode === 'comboBoard') && hasControllerPatch) {
            const cardPatched = __tmViewControllers.kanban.patchTask(tid, controllerPatch);
            refreshed = !!cardPatched || refreshed;
        }
        if (viewMode === 'whiteboard' && hasControllerPatch) refreshed = !!__tmViewControllers.whiteboard.patchTask(tid, controllerPatch) || refreshed;
        const fastProjectionApplied = !projectionManaged && needsProjectionRefresh && (
            (viewMode === 'checklist'
                && opts.immediateProjectionRefresh === true
                && __tmTryApplyChecklistOptimisticProjectionInPlace(tid, nextPatch))
            || (viewMode === 'kanban'
                && __tmTryApplyKanbanOptimisticProjectionInPlace(tid, nextPatch))
        );
        if (opts.skipDetailPatch !== true) {
            refreshedDetail = !!__tmViewControllers.detail.patchTask(tid, nextPatch);
            refreshed = refreshedDetail || refreshed;
        }
        let calendarPatchedInPlace = false;
        if (hasCalendarPatch && opts.syncCalendar !== false) {
            try {
                calendarPatchedInPlace = __tmSyncVisibleCalendarTaskPatch(tid, nextPatch, {
                    reason: String(opts.reason || 'task-field-calendar-patch').trim() || 'task-field-calendar-patch',
                });
            } catch (e) {}
            if (calendarPatchedInPlace && viewMode === 'calendar') refreshed = true;
        }
        if (viewMode === 'calendar' && !calendarPatchedInPlace) {
            if (opts.skipCalendarTaskPanelRefresh === true) {
                // Priority-only ancestor patches do not alter any visible
                // calendar event. Avoid scheduling a task-panel repaint.
            } else {
                try {
                    const calApi = globalThis.__tmCalendar;
                    if (calApi && typeof calApi.requestRefresh === 'function') {
                        calApi.requestRefresh({
                            reason: String(opts.reason || 'task-field-calendar-panel').trim() || 'task-field-calendar-panel',
                            main: false,
                            side: false,
                            flushTaskPanel: true,
                            hard: false,
                        });
                        refreshed = true;
                    }
                } catch (e) {}
            }
        }
        if ((fallbackNeeded || fastProjectionApplied) && !(calendarPatchedInPlace && viewMode === 'calendar')) {
            if (viewMode === 'kanban') {
                const kanbanRefreshed = __tmRefreshKanbanProjectionPatchNow(tid, nextPatch, {
                    ...opts,
                    fastProjectionApplied,
                    withFilters: refreshWithFilters,
                    reason: String(opts.reason || 'task-field-projection').trim() || 'task-field-projection',
                });
                if (kanbanRefreshed) {
                    return true;
                }
            }
            __tmScheduleTaskProjectionRefresh(tid, nextPatch, {
                ...opts,
                fastProjectionApplied,
                withFilters: refreshWithFilters,
                reason: String(opts.reason || 'task-field-projection').trim() || 'task-field-projection',
            });
            return refreshed;
        }
        if (!projectionManaged && viewMode === 'list' && refreshed && opts.withFilters === false) {
            if (needsProjectionRefresh) {
                __tmScheduleTaskProjectionRefresh(tid, nextPatch, {
                    ...opts,
                    withFilters: true,
                    reason: String(opts.reason || 'task-field-list-reorder').trim() || 'task-field-list-reorder',
                });
            }
        }
        if (!projectionManaged && !refreshed && opts.fallback !== false) {
            if (suppressChecklistDetailSaveRefresh) {
                const hasTimePatch = ['startDate', 'completionTime', 'duration', 'customTime']
                    .some((key) => Object.prototype.hasOwnProperty.call(nextPatch, key));
                if (hasTimePatch) {
                    __tmScheduleViewRefresh({
                        mode: 'current',
                        withFilters: false,
                        reason: String(opts.reason || 'detail-time-save-fallback').trim() || 'detail-time-save-fallback',
                        taskIds: [tid],
                    });
                    return false;
                }
return false;
            }
            __tmScheduleTaskProjectionRefresh(tid, nextPatch, {
                ...opts,
                withFilters: refreshWithFilters,
                reason: String(opts.reason || 'task-field-patch-fallback').trim() || 'task-field-patch-fallback',
            });
        }
        return refreshed;
    }

    function __tmGetTaskSuppressionIds(taskId, taskLike = null) {
        const tid = String(taskId || '').trim();
        const task = (taskLike && typeof taskLike === 'object')
            ? taskLike
            : __tmTaskStateKernel.getTask(tid);
        return Array.from(new Set([
            tid,
            String(task?.attrHostId || '').trim(),
            String(task?.attr_host_id || '').trim(),
        ].filter(Boolean)));
    }

    const __tmMutationEngine = {
        __changeFeedSuspended: false,
        __suppressedTaskDepth: new Map(),
        hasActiveWrites() {
            return this.__suppressedTaskDepth.size > 0;
        },
        isTaskSuppressed(taskId) {
            const tid = String(taskId || '').trim();
            return !!tid && Number(this.__suppressedTaskDepth.get(tid) || 0) > 0;
        },
        withSuppressedTasks(taskIds, handler) {
            const ids = Array.from(new Set((Array.isArray(taskIds) ? taskIds : []).map((id) => String(id || '').trim()).filter(Boolean)));
            ids.forEach((id) => {
                const count = Number(this.__suppressedTaskDepth.get(id) || 0);
                this.__suppressedTaskDepth.set(id, count + 1);
            });
            const done = () => {
                ids.forEach((id) => {
                    const count = Math.max(0, Number(this.__suppressedTaskDepth.get(id) || 0) - 1);
                    if (count > 0) this.__suppressedTaskDepth.set(id, count);
                    else this.__suppressedTaskDepth.delete(id);
                });
            };
            try {
                const result = handler?.();
                if (result && typeof result.then === 'function') {
                    return result.finally(done);
                }
                done();
                return result;
            } catch (e) {
                done();
                throw e;
            }
        },
        suspendChangeFeed(handler) {
            this.__changeFeedSuspended = true;
            const done = () => { this.__changeFeedSuspended = false; };
            try {
                const result = handler?.();
                if (result && typeof result.then === 'function') {
                    return result.finally(done);
                }
                done();
                return result;
            } catch (e) {
                done();
                throw e;
            }
        },
        requestTaskPatch(taskId, patch = {}, options = {}) {
            const tid = String(taskId || '').trim();
            const nextPatch = (patch && typeof patch === 'object') ? patch : {};
            const opts = (options && typeof options === 'object') ? options : {};
            const allowOptimisticPatch = opts.optimistic !== false;
            if (!tid || !Object.keys(nextPatch).length) return Promise.resolve(false);
            return __tmQueueTaskFieldPatch(tid, nextPatch, {
                ...opts,
                optimistic: allowOptimisticPatch,
                wait: true,
                forceQueued: true,
            });
        },
        async requestTaskPatchBatch(taskIds, patchFactory, options = {}) {
            const ids = Array.from(new Set((Array.isArray(taskIds) ? taskIds : []).map((id) => String(id || '').trim()).filter(Boolean)));
            const opts = (options && typeof options === 'object') ? options : {};
            const failures = [];
            let successCount = 0;
            await this.suspendChangeFeed(async () => {
                for (const id of ids) {
                    const patch = typeof patchFactory === 'function' ? patchFactory(id) : patchFactory;
                    const nextPatch = (patch && typeof patch === 'object') ? patch : {};
                    if (!Object.keys(nextPatch).length) continue;
                    try {
                        if (opts.background === true || opts.wait === false) {
                            const patchPromise = __tmQueueTaskFieldPatch(id, nextPatch, {
                                ...opts,
                                background: true,
                                wait: false,
                            });
                            Promise.resolve(patchPromise).catch((e) => {
                                try {
                                    hint(__tmT("task.batchUpdateFailed", { value1: e?.message || String(e) }), 'error');
                                } catch (err) {}
                            });
                        } else {
                            const patchPromise = this.requestTaskPatch(id, nextPatch, {
                                ...opts,
                            });
                            await patchPromise;
                        }
                        successCount += 1;
                    } catch (e) {
                        failures.push({
                            id,
                            error: e instanceof Error ? e : new Error(String(e || __tmT("task.batchUpdateFailed2"))),
                        });
                    }
                }
            });
            try { __tmRefreshMultiSelectUiInPlace(state.modal, { renderFallback: false }); } catch (e) {}
            return {
                successCount,
                failureCount: failures.length,
                failures,
                backgroundQueued: opts.background === true || opts.wait === false,
            };
        },
    };

    try { globalThis.__tmTaskStateKernel = __tmTaskStateKernel; } catch (e) {}

    function __tmIsChecklistUiFriendlyTaskPatchContext(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        if (opts.forceChecklistBehavior === true) return true;
        const viewMode = String(state.viewMode || '').trim();
        return viewMode === 'checklist' || __tmHasCalendarSidebarChecklist(state.modal);
    }

    function __tmQueueTaskFieldPatch(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const opts = (options && typeof options === 'object') ? options : {};
        const queueDelayMs = Object.prototype.hasOwnProperty.call(opts, 'queueDelayMs')
            ? Math.max(0, Number(opts.queueDelayMs) || 0)
            : 0;
        if (!tid || !Object.keys(nextPatch).length) return Promise.resolve(false);
        for (const [id, value] of Object.entries(nextPatch.customFieldValues || {})) {
            if (__tmGetCustomFieldDefMap().get(id)?.type === 'date' && !__tmIsCustomDateValue(value)) {
                return Promise.reject(new Error(__tmT("task.dateFormatMustBeYyyyMmDd")));
            }
        }
        const plan = __tmBuildTaskCommandPlan(tid, nextPatch, opts);
        const inversePatch = __tmCaptureTaskPatchInverse(tid, plan.projectionPatch);
        if (opts.skipNoopCheck !== true && __tmIsPatchNoop(plan.normalizedPatch, inversePatch)) return Promise.resolve(false);
        const taskLike = __tmTaskStateKernel.getTask(tid);
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask({ ...taskLike, ...plan.normalizedPatch })
            && (plan.explicitDone || (plan.explicitCustomStatus && plan.normalizedPatch.done === true))) {
            return Promise.reject(new Error(__tmT("task.checkInModeHasNoPermanentCompletionStateUse")));
        }
        const attachmentPreviousSnapshot = Object.prototype.hasOwnProperty.call(plan.normalizedPatch, 'attachments')
            ? {
                paths: __tmGetTaskAttachmentPaths(taskLike || {}),
                meta: Array.from(__tmGetTaskAttachmentMetaMap(taskLike || {}).values()),
                slotCount: __tmGetTaskAttachmentAttrSlotCount(taskLike || {}),
            }
            : null;
        if (plan.explicitDone === true
            && plan.explicitCustomStatus !== true
            && plan.doneValue !== null
            && typeof __tmBuildSetDoneQueuedDefinition === 'function') {
            const additionalPatch = { ...(plan.normalizedPatch || {}) };
            delete additionalPatch.done;
            Object.keys(plan.statusPatch || {}).forEach((key) => {
                if (String(plan.statusPatch[key] ?? '').trim()) delete additionalPatch[key];
            });
            const builtDone = __tmBuildSetDoneQueuedDefinition(tid, plan.doneValue, taskLike, {
                ...opts,
                statusPatch: plan.statusPatch,
                additionalPatch,
                previousAttachmentPaths: attachmentPreviousSnapshot ? attachmentPreviousSnapshot.paths : undefined,
                previousAttachmentMeta: attachmentPreviousSnapshot ? attachmentPreviousSnapshot.meta : undefined,
                previousAttachmentSlotCount: attachmentPreviousSnapshot ? attachmentPreviousSnapshot.slotCount : undefined,
            });
            if (builtDone?.definition) {
                builtDone.definition.inversePatch = inversePatch;
                return __tmEnqueueQueuedOp(builtDone.definition, {
                    wait: opts.wait !== false,
                    delayMs: queueDelayMs,
                    onPending: typeof opts.onPending === 'function' ? opts.onPending : undefined,
                });
            }
            return Promise.reject(new Error(__tmT("task.theCompletionWriteIsMissingTheTaskSLatest")));
        }
        const optimisticSkipDetailPatch = opts.optimisticSkipDetailPatch === true
            || (((String(state.viewMode || '').trim() === 'checklist') || __tmHasCalendarSidebarChecklist(state.modal))
                && __tmAreTaskRuntimeIdsEquivalent(state.detailTaskId, tid)
                && (Object.prototype.hasOwnProperty.call(plan.normalizedPatch, 'done')
                    || Object.prototype.hasOwnProperty.call(plan.normalizedPatch, 'customStatus')));
        return __tmEnqueueQueuedOp({
            type: 'taskPatch',
            docId: String(opts.docId || taskLike?.root_id || taskLike?.docId || '').trim(),
            laneKey: String(opts.laneKey || `task:${tid}`).trim() || `task:${tid}`,
            data: {
                taskId: tid,
                patch: { ...plan.normalizedPatch },
                projectionPatch: { ...plan.projectionPatch },
                inheritedDateFields: opts.inheritedDateFields || [],
                occurrenceId: opts.occurrenceId || (typeof __tmGetTaskOccurrenceId === 'function' ? __tmGetTaskOccurrenceId(taskLike) : ''),
                timerContext: opts.timerContext || globalThis.__tomatoTimerV2?.getSettlementContext?.() || null,
                statusBefore: plan.statusBefore && typeof plan.statusBefore === 'object'
                    ? { ...plan.statusBefore }
                    : null,
                recordUndo: opts.recordUndo !== false,
                rewardPriorityScore: plan.statusBefore?.done !== true
                    && plan.normalizedPatch?.done === true
                    && SettingsStore?.data?.enablePointsRewardIntegration
                    && !__tmUndoState?.applying
                    ? Math.max(0, Math.round(Number(__tmEnsureTaskPriorityScore(taskLike, { force: true })) || 0))
                    : 0,
                source: String(opts.source || 'inline-field').trim() || 'inline-field',
                label: String(opts.label || __tmT("task.taskFields")).trim() || __tmT("task.taskFields"),
                reason: String(opts.reason || opts.source || 'inline-field').trim() || 'inline-field',
                optimisticSkipDetailPatch,
                presentation: {
                    preserveActiveDetail: opts.skipDetailPatch === true,
                    allowMountedInactive: opts.allowMountedInactive === true,
                },
                broadcast: opts.broadcast !== false,
                optimistic: opts.optimistic !== false,
                deferProjection: opts.deferProjection === true,
                deferSnapshot: opts.deferSnapshot,
                background: opts.background === true,
                skipInteractionGate: opts.skipInteractionGate === true,
                persistSnapshot: opts.persistSnapshot !== false && opts.skipSnapshotPersist !== true,
                showErrorHint: opts.showErrorHint !== false,
                suppressHint: opts.suppressHint === true,
                refreshAncestorViews: opts.refreshAncestorViews !== false,
                skipFlush: opts.skipFlush === true,
                skipNoopCheck: opts.skipNoopCheck === true,
                attrTargetId: String(opts.attrTargetId || '').trim(),
                mirrorTaskAttrs: opts.mirrorTaskAttrs === true,
                syncMirrorTaskAttrs: opts.syncMirrorTaskAttrs === true,
                previousAttachmentPaths: attachmentPreviousSnapshot ? attachmentPreviousSnapshot.paths : null,
                previousAttachmentMeta: attachmentPreviousSnapshot ? attachmentPreviousSnapshot.meta : null,
                previousAttachmentSlotCount: attachmentPreviousSnapshot ? attachmentPreviousSnapshot.slotCount : null,
            },
            inversePatch,
        }, {
            wait: opts.wait !== false,
            delayMs: queueDelayMs,
            onPending: typeof opts.onPending === 'function' ? opts.onPending : undefined,
        });
    }

    function __tmCommitTaskPatchThroughMutation(taskId, patch = {}, options = {}) {
        const tid = String(taskId || '').trim();
        const nextPatch = (patch && typeof patch === 'object') ? patch : {};
        const opts = (options && typeof options === 'object') ? options : {};
        if (!tid || !Object.keys(nextPatch).length) return Promise.resolve(false);
        const preserveChecklistUi = opts.preserveChecklistUi === true;
        const renderRestoreSnapshot = preserveChecklistUi ? __tmCaptureChecklistRenderRestore() : null;
        const detailScrollSnapshot = preserveChecklistUi ? __tmCaptureChecklistDetailScrollSnapshot() : null;
        if (renderRestoreSnapshot) {
            try { __tmStageChecklistRenderRestore(renderRestoreSnapshot); } catch (e) {}
        }
        const restoreChecklistUi = () => {
            if (!preserveChecklistUi) return;
            try {
                if (renderRestoreSnapshot) __tmRestoreChecklistRenderRestore(renderRestoreSnapshot);
            } catch (e) {}
            try {
                if (detailScrollSnapshot) __tmRestoreChecklistDetailScrollSnapshot(detailScrollSnapshot);
            } catch (e) {}
        };
        let request = null;
        try {
            const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
            if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
            const shouldWait = opts.wait === true || opts.forceImmediate === true;
            request = patchTask(tid, nextPatch, {
                ...opts,
                background: shouldWait ? opts.background : opts.background !== false,
                wait: shouldWait,
                defer: opts.defer === true,
                skipInteractionGate: opts.skipInteractionGate === true || !shouldWait,
                successHint: '',
            });
        } catch (error) {
            restoreChecklistUi();
            return Promise.reject(error);
        }
        Promise.resolve(request).then(restoreChecklistUi, restoreChecklistUi);
        return request;
    }

    try { globalThis.__tmCommitTaskPatchThroughMutation = __tmCommitTaskPatchThroughMutation; } catch (e) {}

    function __tmCommitPromptTaskPatchInBackground(taskId, patch = {}, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const successHint = String(opts.successHint || '').trim();
        let promise = null;
        try {
            promise = __tmCommitTaskPatchThroughMutation(taskId, patch, {
                ...opts,
                background: true,
                wait: false,
                defer: false,
                skipInteractionGate: true,
                showErrorHint: opts.showErrorHint !== false,
                suppressHint: true,
                successHint: '',
            });
        } catch (error) {
            promise = Promise.reject(error);
        }
        Promise.resolve(promise).then((result) => {
            if (result === false && opts.showErrorHint !== false) {
                try { hint(__tmT("task.updateFailedWasNotSaved", { value1: String(opts.label || __tmT("task.taskFields")).trim() || __tmT("task.taskFields") }), 'error'); } catch (e) {}
            }
        }).catch((e) => {
            if (opts.showErrorHint !== false) {
                try { hint(__tmT("task.updateFailed", { message: e.message }), 'error'); } catch (err) {}
            }
        });
        if (successHint) hint(successHint, 'success');
        return promise;
    }

    const __tmChangeFeed = {
        buildPatchFromAttr(taskId, attrKey, attrValue) {
            const tid = String(taskId || '').trim();
            const task = __tmTaskStateKernel.getTask(tid);
            const meta = __tmBuildMetaPatchFromAttrUpdate(attrKey, attrValue, task);
            return meta?.patch && typeof meta.patch === 'object' ? meta.patch : null;
        },
        handleAttrUpdate(taskId, attrKey, attrValue, options = {}) {
            const tid = String(taskId || '').trim();
            const patch = this.buildPatchFromAttr(tid, attrKey, attrValue);
            const opts = (options && typeof options === 'object') ? options : {};
            if (!tid || !patch) return false;
            if (__tmMutationEngine.isTaskSuppressed(tid)) return true;
            const applyResult = __tmApplyQuickbarAttrUpdateInState(tid, attrKey, attrValue, {
                returnReason: true,
            });
            const applied = applyResult === true || (applyResult && applyResult.ok === true);
            const applyReason = (applyResult && typeof applyResult === 'object')
                ? String(applyResult.reason || '').trim()
                : (applied ? 'applied' : '');
            const handledAsNoop = applyReason === 'noop';
            if (!applied && !handledAsNoop) return false;
            try {
                const task = globalThis.__tmTaskStore?.getProjected?.(tid) || null;
                // External writes are already persisted. Advance the confirmed
                // task data before the projection notifies cards and details.
                globalThis.__tmTaskMutationBus?.apply?.({
                    type: 'taskPatch',
                    phase: 'local',
                    taskId: tid,
                    docId: String(task?.root_id || task?.docId || '').trim(),
                    source: String(opts.reason || 'change-feed-attr').trim() || 'change-feed-attr',
                    patch: { ...patch },
                    data: { presentation: { allowMountedInactive: opts.reason === 'quickbar-attr-update' } },
                });
            } catch (e) {}
            return true;
        },
        shouldDeferToAutoRefresh(taskId, attrKey, attrValue) {
            if (__tmMutationEngine.__changeFeedSuspended === true) return false;
            if (!__tmIsPluginVisibleNow()) return true;
            const patch = this.buildPatchFromAttr(taskId, attrKey, attrValue);
            if (!patch) return true;
            return __tmDoesPatchAffectProjection(taskId, patch);
        },
    };

    function __tmCloseCellEditor(shouldRerender) {
        const last = __tmCellEditorState;
        if (__tmCellEditorState?.restore) {
            try { __tmCellEditorState.restore(); } catch (e) {}
        }
        if (__tmCellEditorState?.cleanup) {
            try { __tmCellEditorState.cleanup(); } catch (e) {}
        }
        __tmCellEditorState = null;
        if (shouldRerender) {
            try {
                __tmScheduleViewRefresh({
                    mode: 'current',
                    withFilters: true,
                    reason: 'cell-editor-close',
                });
            } catch (e) {
                try { render(); } catch (e2) {}
            }
        }
    }

    function __tmCommitCellEdit(id, field, value) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return Promise.resolve(false);
        const customFieldId = __tmParseCustomFieldColumnKey(field);
        const customField = customFieldId ? __tmGetCustomFieldDefMap().get(customFieldId) : null;
        if (customField && !__tmIsCustomFieldApplicableToTask(customField, task)) return Promise.resolve(false);
        const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
        if (typeof patchTask !== 'function') return Promise.reject(new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask")));
        if (customField && String(customField.type || '').trim() === 'text') {
            const next = String(__tmNormalizeCustomFieldValue(customField, value) || '').trim();
            return patchTask(tid, {
                customFieldValues: { [customFieldId]: next }
            }, {
                source: 'cell-edit-custom-field',
                label: String(customField.name || __tmT("task.textColumns")).trim() || __tmT("task.textColumns"),
            });
        }
        if (field === 'priority') {
            const next = value === 'high' || value === 'medium' || value === 'low' ? value : '';
            return patchTask(tid, { priority: next }, {
                source: 'cell-edit-priority',
                label: __tmT("kernel.importance"),
            });
        }
        if (field === 'duration') {
            const next = String(value || '').trim();
            return patchTask(tid, { duration: next }, {
                source: 'cell-edit-time',
                label: __tmT("task.duration"),
            });
        }
        if (field === 'tomatoSummary') {
            const next = (value && typeof value === 'object') ? value : {};
            return patchTask(tid, {
                duration: String(next.duration || '').trim(),
                tomatoEstimateCount: __tmNormalizeTomatoCountValue(next.tomatoEstimateCount || ''),
            }, {
                source: 'cell-edit-focus-summary',
                label: __tmT("quickbar.durationPomodoro"),
            });
        }
        if (field === 'tomatoEstimateCount') {
            const next = __tmNormalizeTomatoCountValue(value);
            return patchTask(tid, { tomatoEstimateCount: next }, {
                source: 'cell-edit-tomato',
                label: __tmT("quickbar.estimatedPomodoros"),
            });
        }
        if (field === 'remark') {
            const next = __tmNormalizeRemarkMarkdown(value);
            return patchTask(tid, { remark: next }, {
                source: 'cell-edit',
                label: __tmT("kernel.note"),
            });
        }
        if (field === 'completionTime') {
            const raw = String(value || '').trim();
            const next = raw ? __tmNormalizeDateOnly(raw) : '';
            return patchTask(tid, { completionTime: next }, {
                source: 'cell-edit-time',
                label: __tmT("kernel.dueDate"),
            });
        }
        if (field === 'startDate') {
            const raw = String(value || '').trim();
            const next = raw ? __tmNormalizeDateOnly(raw) : '';
            return patchTask(tid, { startDate: next }, {
                source: 'cell-edit-time',
                label: __tmT("kernel.startDate"),
            });
        }
        if (field === 'customTime') {
            const raw = String(value || '').trim();
            return patchTask(tid, { customTime: raw }, {
                source: 'cell-edit-time',
                label: __tmT("task.taskTime"),
            });
        }
        return Promise.resolve(false);
    }

    function __tmIsNativeDateInputValueReady(type, value) {
        const inputType = String(type || '').trim().toLowerCase();
        const nextValue = String(value || '').trim();
        if (!nextValue) return true;
        if (inputType === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(nextValue);
        if (inputType === 'datetime-local') {
            return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(nextValue)
                || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(nextValue);
        }
        return true;
    }

    function __tmPrimeCellTextEditorFocus(input, cleanupFns, options = {}) {
        const el = input instanceof HTMLElement ? input : null;
        if (!el) {
            return {
                focus: () => {},
                isReady: () => true,
            };
        }
        const opts = (options && typeof options === 'object') ? options : {};
        const selectionMode = String(opts.selection || '').trim().toLowerCase();
        let ready = false;
        let active = true;
        let rafId = 0;
        let timer30 = 0;
        let timer120 = 0;
        const stopPropagation = (e) => {
            try { e.stopPropagation(); } catch (err) {}
        };
        const focusEditor = () => {
            if (!active) return;
            try {
                el.focus({ preventScroll: true });
            } catch (e) {
                try { el.focus(); } catch (e2) {}
            }
            if (selectionMode === 'all') {
                try { el.select?.(); } catch (e) {}
                return;
            }
            if (selectionMode === 'end') {
                const valueLength = String(el.value || '').length;
                try { el.setSelectionRange?.(valueLength, valueLength); } catch (e) {}
            }
        };
        try { el.addEventListener('pointerdown', stopPropagation); } catch (e) {}
        try { el.addEventListener('mousedown', stopPropagation); } catch (e) {}
        try { el.addEventListener('click', stopPropagation); } catch (e) {}
        focusEditor();
        try {
            rafId = requestAnimationFrame(() => {
                focusEditor();
                ready = true;
            });
        } catch (e) {
            ready = true;
        }
        try {
            timer30 = setTimeout(() => {
                focusEditor();
                ready = true;
            }, 30);
        } catch (e) {}
        try {
            timer120 = setTimeout(() => {
                ready = true;
            }, 120);
        } catch (e) {}
        if (Array.isArray(cleanupFns)) {
            cleanupFns.push(() => {
                active = false;
                ready = true;
                try { el.removeEventListener('pointerdown', stopPropagation); } catch (e) {}
                try { el.removeEventListener('mousedown', stopPropagation); } catch (e) {}
                try { el.removeEventListener('click', stopPropagation); } catch (e) {}
                try { cancelAnimationFrame(rafId); } catch (e) {}
                try { clearTimeout(timer30); } catch (e) {}
                try { clearTimeout(timer120); } catch (e) {}
            });
        }
        return {
            focus: focusEditor,
            isReady: () => ready,
        };
    }

    function __tmScheduleDeferredCellEdit(id, field, td) {
        const cell = td instanceof HTMLElement ? td : null;
        if (!cell) return;
        try {
            if (cell.__tmDeferredCellEditTimer) {
                clearTimeout(cell.__tmDeferredCellEditTimer);
                cell.__tmDeferredCellEditTimer = null;
            }
        } catch (e) {}
        const token = `${String(id || '').trim()}::${String(field || '').trim()}::${Date.now()}`;
        try { cell.__tmDeferredCellEditToken = token; } catch (e) {}
        try {
            cell.__tmDeferredCellEditTimer = setTimeout(() => {
                try {
                    if (cell.__tmDeferredCellEditToken !== token) return;
                    cell.__tmDeferredCellEditToken = null;
                    cell.__tmDeferredCellEditTimer = null;
                    if (!cell.isConnected) return;
                    window.tmBeginCellEdit(id, field, cell, null);
                } catch (e) {}
            }, 0);
        } catch (e) {}
    }

    window.tmEditTaskCompleteAt = function(id, anchorEl, options = {}) {
        const tid = String(id || '').trim();
        if (!tid) return;
        const task = __tmTaskStateKernel.getTask(tid)
            || globalThis.__tmTaskBoundary?.getTask?.(tid)
            || null;
        if (!task) return;
        if (typeof __tmEnsureEditableTaskLike === 'function'
            && !__tmEnsureEditableTaskLike(task, __tmT("kernel.completionTime"))) return;
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) {
            hint(__tmT("task.completeTimeUnsupportedCheckin"), 'warning');
            return;
        }
        const repeatRule = typeof __tmGetTaskRepeatRule === 'function' ? __tmGetTaskRepeatRule(task) : null;
        if (repeatRule && repeatRule.enabled) {
            hint(__tmT("task.completeTimeUnsupportedRecurring"), 'warning');
            return;
        }
        if (!__tmIsTaskClosedForDisplay(task)) {
            hint(__tmT("task.completeTimeRequiresClosedTask"), 'warning');
            return;
        }

        const anchor = anchorEl instanceof Element ? anchorEl : null;
        if (!anchor) return;
        const currentIso = __tmNormalizeTaskCompleteAtValue(
            __tmResolveTaskCompletedAtRaw(task, { completedOnly: false })
        ) || __tmNowInChinaTimezoneIso();

        let pickerInput = null;
        __tmOpenInlineEditor(anchor, ({ editor, close }) => {
            try { editor.classList.add('tm-inline-editor--task-complete-at'); } catch (e) {}
            const input = document.createElement('input');
            input.type = 'datetime-local';
            input.step = '60';
            input.value = __tmToDatetimeLocalValue(currentIso);
            input.setAttribute('aria-label', __tmT("kernel.completionTime"));
            pickerInput = input;
            editor.appendChild(input);

            const initial = input.value;
            let committed = false;
            const save = () => {
                if (committed) return;
                const local = String(input.value || '').trim();
                // 空值视为取消：完成时间不允许在此清除。
                if (!local || local === initial) {
                    close();
                    return;
                }
                if (!__tmIsNativeDateInputValueReady('datetime-local', local)) return;
                const nextValue = __tmNormalizeTaskCompleteAtValue(__tmParseDatetimeLocalToISO(local));
                if (!nextValue) {
                    hint(__tmT("task.updateFailed", { message: __tmT("task.invalidDateFormatUseYyyyMmDd") }), 'error');
                    return;
                }
                const latestTask = __tmTaskStateKernel.getTask(tid)
                    || globalThis.__tmTaskBoundary?.getTask?.(tid)
                    || null;
                if (!latestTask || !__tmIsTaskClosedForDisplay(latestTask)) {
                    close();
                    hint(__tmT("task.completeTimeRequiresClosedTask"), 'warning');
                    return;
                }
                const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                if (typeof patchTask !== 'function') {
                    hint(__tmT("task.taskWriteQueueIsNotReadyPatchtask"), 'error');
                    return;
                }
                committed = true;
                close();
                try {
                    Promise.resolve(patchTask(String(latestTask.id || tid).trim() || tid, {
                        taskCompleteAt: nextValue,
                    }, {
                        source: 'inline-task-complete-at',
                        allowMountedInactive: options?.allowMountedInactive === true,
                        label: __tmT("kernel.completionTime"),
                        background: true,
                        wait: false,
                        optimistic: true,
                    })).catch((e) => {
                        hint(__tmT("task.updateFailed", { message: String(e?.message || e || '') }), 'error');
                    });
                } catch (e) {
                    hint(__tmT("task.updateFailed", { message: String(e?.message || e || '') }), 'error');
                }
            };

            input.onchange = save;
            input.onkeydown = (e) => {
                if (e.key === 'Enter') {
                    try { e.preventDefault(); } catch (e2) {}
                    save();
                } else if (e.key === 'Escape') {
                    try { e.preventDefault(); } catch (e2) {}
                    close();
                }
            };
            try { input.addEventListener('cancel', () => close()); } catch (e) {}
        });
        // 点击即打开原生时间选择器；不支持 showPicker 的浏览器回退到聚焦输入框。
        try { pickerInput?.showPicker?.(); } catch (e) {}
    };

    window.tmBeginCellEdit = function(id, field, td, ev) {
        try {
            if (ev) {
                if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
                if (typeof ev.preventDefault === 'function') ev.preventDefault();
            }
        } catch (e) {}

        if (!td) return;
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        const customFieldId = __tmParseCustomFieldColumnKey(field);
        const customField = customFieldId ? __tmGetCustomFieldDefMap().get(customFieldId) : null;
        if (customField && !__tmIsCustomFieldApplicableToTask(customField, task)) return;
        const isDeferredTextField = field === 'remark'
            || field === 'duration'
            || field === 'tomatoSummary'
            || field === 'tomatoEstimateCount'
            || (customField && String(customField.type || '').trim() === 'text');
        const existingInput = td.querySelector?.('input,select,textarea');
        if (existingInput) {
            try { existingInput.focus?.(); } catch (e) {}
            return;
        }
        if ((field === 'startDate' || field === 'completionTime') && typeof window.tmOpenTaskTimeHub === 'function') {
            __tmCloseInlineEditor();
            __tmCloseCellEditor(false);
            Promise.resolve(window.tmOpenTaskTimeHub(id, td, {
                activeField: field,
                source: 'table-cell',
            })).catch((e) => {
                try { hint(__tmT("task.failedToOpenTimeSettings", { message: e.message }), 'error'); } catch (e2) {}
            });
            return;
        }
        if (field === 'taskCompleteAt') {
            __tmCloseCellEditor(false);
            window.tmEditTaskCompleteAt(id, td);
            return;
        }
        if (field === 'tomatoSummary' && typeof window.tmEditFocusSummaryInline === 'function') {
            __tmCloseInlineEditor();
            __tmCloseCellEditor(false);
            window.tmEditFocusSummaryInline(id, td);
            return;
        }
        if (ev && String(ev.type || '').trim() === 'click' && isDeferredTextField) {
            __tmScheduleDeferredCellEdit(id, field, td);
            return;
        }
        try {
            if (td.__tmDeferredCellEditTimer) {
                clearTimeout(td.__tmDeferredCellEditTimer);
                td.__tmDeferredCellEditTimer = null;
            }
            td.__tmDeferredCellEditToken = null;
        } catch (e) {}

        __tmCloseInlineEditor();
        __tmCloseCellEditor(false);

        const originalText = td.textContent;
        const cleanupFns = [];
        const cleanup = () => {
            while (cleanupFns.length) {
                const fn = cleanupFns.pop();
                try { fn(); } catch (e) {}
            }
        };
        __tmCellEditorState = { td, cleanup, taskId: id, field };

        const finish = (rerender) => __tmCloseCellEditor(rerender);
        const cancel = () => finish(true);

        // Table cells should exit edit mode immediately; persistence already uses optimistic patching.
        const commitAndClose = (val, rerender = false) => {
            const request = __tmCommitCellEdit(id, field, val);
            finish(rerender);
            return request;
        };

        if (field === 'duration' && __tmGetDurationPresetOptions().length) {
            let anchorRect = null;
            try {
                const rect = td.getBoundingClientRect();
                if (rect) {
                    anchorRect = {
                        left: Number(rect.left) || 0,
                        top: Number(rect.top) || 0,
                        right: Number(rect.right) || 0,
                        bottom: Number(rect.bottom) || 0,
                        width: Number(rect.width) || 0,
                        height: Number(rect.height) || 0,
                    };
                }
            } catch (e) {}
            finish(false);
            __tmOpenInlineEditor(td, ({ editor, close }) => {
                try { editor.classList.add('tm-inline-editor--duration'); } catch (e) {}
                const presets = __tmGetDurationPresetOptions();
                const saveDuration = (rawValue) => {
                    const request = __tmCommitCellEdit(id, 'duration', rawValue);
                    close();
                    return request;
                };
                const presetWrap = document.createElement('div');
                presetWrap.className = 'tm-duration-preset-list tm-duration-preset-list--compact';
                presetWrap.innerHTML = __tmBuildDurationPresetOptionsHtml(String(task.duration || ''), presets);
                editor.appendChild(presetWrap);

                const helper = document.createElement('div');
                helper.className = 'tm-duration-preset-helper';
                helper.textContent = __tmT("quickbar.pickAPresetOrTypeAValue");
                editor.appendChild(helper);

                const input = document.createElement('input');
                input.type = 'text';
                input.className = 'tm-duration-editor-input';
                input.placeholder = __tmT("quickbar.eGOrM");
                input.value = String(task.duration || '');
                editor.appendChild(input);

                __tmBindDurationPresetSelection(editor, input, {
                    onSelect: async (nextValue) => {
                        await saveDuration(nextValue);
                    },
                    focusInputOnSelect: false,
                    selectInput: false,
                });

                const { wrap } = __tmBuildActions(__tmT("common.save"), async () => {
                    await saveDuration(input.value);
                }, async () => {
                    await saveDuration('');
                }, null, { cancelLabel: __tmT("common.clear") });
                editor.appendChild(wrap);
                try {
                    input.focus();
                    input.select?.();
                } catch (e) {}
                input.onkeydown = (e) => {
                    if (e.key === 'Enter') wrap.querySelector('button.tm-btn-primary')?.click?.();
                };
            }, { anchorRect });
            return;
        }

        td.innerHTML = '';

        if (field === 'priority') {
            const select = document.createElement('select');
            select.className = 'tm-cell-editor-select';
            select.innerHTML = `
                <option value="high">${__tmT("common.high")}</option>
                <option value="medium">${__tmT("common.medium")}</option>
                <option value="low">${__tmT("common.low")}</option>
            `;
            select.value = task.priority || 'medium';
            td.appendChild(select);

            select.onchange = () => commitAndClose(select.value);
            select.onblur = () => cancel();
            select.onkeydown = (e) => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter') commitAndClose(select.value);
            };
            try {
                select.focus();
                setTimeout(() => {
                    try { select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); } catch (e) {}
                    try { select.click(); } catch (e) {}
                }, 0);
            } catch (e) {}
            return;
        }

            if (field === 'completionTime') {
            const input = document.createElement('input');
            input.type = 'date';
            input.className = 'tm-cell-editor-input';
            const val = String(task.completionTime || '').trim();
            input.value = val ? val.slice(0, 10) : '';
            td.appendChild(input);

            const initial = input.value;
            let committed = false;
            if (__tmIsMobileDevice()) {
                const onDocPointerDown = (e) => {
                    const t = e?.target;
                    if (!t) return;
                    if (td.contains(t)) return;
                    if (committed) return;
                    committed = true;
                    cancel();
                };
                document.addEventListener('pointerdown', onDocPointerDown, true);
                cleanupFns.push(() => document.removeEventListener('pointerdown', onDocPointerDown, true));
            }
            const save = () => {
                if (committed) return;
                const next = String(input.value || '').trim();
                if (next === String(initial || '').trim()) {
                    committed = true;
                    finish(false);
                    return;
                }
                committed = true;
                commitAndClose(next, false);
            };
            input.onchange = () => save();
            input.oninput = () => {
                if (!__tmIsNativeDateInputValueReady(input.type, input.value)) return;
                save();
            };
            input.onblur = () => {
                if (__tmIsMobileDevice()) return;
                if (committed) return;
                committed = true;
                cancel();
            };
            input.onkeydown = (e) => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter') save();
            };
            input.onclick = () => {
                try { input.showPicker?.(); } catch (e) {}
            };
            try {
                input.focus();
                input.showPicker?.();
            } catch (e) {}
            return;
        }

            if (field === 'startDate') {
            const input = document.createElement('input');
            input.type = 'date';
            input.className = 'tm-cell-editor-input';
            const val = String(task.startDate || '').trim();
            input.value = val ? val.slice(0, 10) : '';
            td.appendChild(input);

            const initial = input.value;
            let committed = false;
            if (__tmIsMobileDevice()) {
                const onDocPointerDown = (e) => {
                    const t = e?.target;
                    if (!t) return;
                    if (td.contains(t)) return;
                    if (committed) return;
                    committed = true;
                    cancel();
                };
                document.addEventListener('pointerdown', onDocPointerDown, true);
                cleanupFns.push(() => document.removeEventListener('pointerdown', onDocPointerDown, true));
            }
            const save = () => {
                if (committed) return;
                const next = String(input.value || '').trim();
                if (next === String(initial || '').trim()) {
                    committed = true;
                    finish(false);
                    return;
                }
                committed = true;
                commitAndClose(next, false);
            };
            input.onchange = () => save();
            input.oninput = () => {
                if (!__tmIsNativeDateInputValueReady(input.type, input.value)) return;
                save();
            };
            input.onblur = () => {
                if (__tmIsMobileDevice()) return;
                if (committed) return;
                committed = true;
                cancel();
            };
            input.onkeydown = (e) => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter') save();
            };
            input.onclick = () => {
                try { input.showPicker?.(); } catch (e) {}
            };
            try {
                input.focus();
                input.showPicker?.();
            } catch (e) {}
            return;
        }

        if (field === 'customTime') {
            const input = document.createElement('input');
            input.type = 'datetime-local';
            input.className = 'tm-cell-editor-input';
            const current = String(task.customTime || '').trim();
            if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(current)) input.value = current.slice(0, 16);
            else input.value = __tmToDatetimeLocalValue(current);
            td.appendChild(input);

            const initial = input.value;
            let committed = false;
            if (__tmIsMobileDevice()) {
                const onDocPointerDown = (e) => {
                    const t = e?.target;
                    if (!t) return;
                    if (td.contains(t)) return;
                    if (committed) return;
                    committed = true;
                    cancel();
                };
                document.addEventListener('pointerdown', onDocPointerDown, true);
                cleanupFns.push(() => document.removeEventListener('pointerdown', onDocPointerDown, true));
            }
            const save = () => {
                if (committed) return;
                const next = String(input.value || '').trim();
                if (next === String(initial || '').trim()) {
                    committed = true;
                    finish(false);
                    return;
                }
                committed = true;
                commitAndClose(next, false);
            };
            input.onchange = () => save();
            input.oninput = () => {
                if (!__tmIsNativeDateInputValueReady(input.type, input.value)) return;
                save();
            };
            input.onblur = () => {
                if (__tmIsMobileDevice()) return;
                if (committed) return;
                committed = true;
                cancel();
            };
            input.onkeydown = (e) => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter') save();
            };
            input.onclick = () => {
                try { input.showPicker?.(); } catch (e) {}
            };
            try {
                input.focus();
                input.showPicker?.();
            } catch (e) {}
            return;
        }

        if (field === 'duration') {
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'tm-cell-editor-input';
            input.value = String(task.duration || '');
            td.appendChild(input);
            const focusState = __tmPrimeCellTextEditorFocus(input, cleanupFns, { selection: 'all' });
            const save = () => commitAndClose(input.value, false);
            input.onblur = () => {
                if (!focusState.isReady()) {
                    focusState.focus();
                    return;
                }
                save();
            };
            input.onkeydown = (e) => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter') save();
            };
            return;
        }

        if (field === 'tomatoEstimateCount') {
            const input = document.createElement('input');
            input.type = 'number';
            input.min = '0';
            input.step = '1';
            input.className = 'tm-cell-editor-input';
            input.value = __tmGetTaskTomatoEstimateCount(task);
            td.appendChild(input);
            const focusState = __tmPrimeCellTextEditorFocus(input, cleanupFns, { selection: 'all' });
            const save = () => commitAndClose(input.value, false);
            input.onblur = () => {
                if (!focusState.isReady()) {
                    focusState.focus();
                    return;
                }
                save();
            };
            input.onkeydown = (e) => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter') save();
            };
            return;
        }

        if (customField && String(customField.type || '').trim() === 'text') {
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'tm-cell-editor-input';
            const initialValue = String(__tmNormalizeCustomFieldValue(customField, __tmGetTaskCustomFieldValue(task, customFieldId)) || '');
            input.value = initialValue;
            td.appendChild(input);
            const focusState = __tmPrimeCellTextEditorFocus(input, cleanupFns, { selection: 'all' });
            let closed = false;
            const restoreDisplay = (value) => {
                if (!(td instanceof HTMLElement)) return;
                const text = String(__tmNormalizeCustomFieldValue(customField, value) || '').trim();
                try { td.setAttribute('title', text); } catch (e) {}
                td.innerHTML = `<div class="tm-custom-field-cell">${__tmBuildCustomFieldDisplayHtml(customField, text, { allowEmpty: false, maxTags: 1 })}</div>`;
            };
            const setCloseRestore = (valueGetter) => {
                if (!__tmCellEditorState || __tmCellEditorState.td !== td) return;
                __tmCellEditorState.restore = () => {
                    const value = typeof valueGetter === 'function' ? valueGetter() : valueGetter;
                    restoreDisplay(value);
                };
            };
            setCloseRestore(() => input.value);
            const save = () => {
                if (closed) return Promise.resolve(false);
                closed = true;
                setCloseRestore(() => input.value);
                return commitAndClose(input.value, false);
            };
            const closeWithoutSave = () => {
                if (closed) return;
                closed = true;
                setCloseRestore(initialValue);
                cancel();
            };
            const closeOnOutsidePointerDown = (e) => {
                const target = e?.target;
                if (target === input) return;
                save();
            };
            document.addEventListener('pointerdown', closeOnOutsidePointerDown, true);
            cleanupFns.push(() => document.removeEventListener('pointerdown', closeOnOutsidePointerDown, true));
            document.addEventListener('mousedown', closeOnOutsidePointerDown, true);
            cleanupFns.push(() => document.removeEventListener('mousedown', closeOnOutsidePointerDown, true));
            input.onblur = () => {
                if (!focusState.isReady()) {
                    focusState.focus();
                    return;
                }
                save();
            };
            input.onkeydown = (e) => {
                if (e.key === 'Escape') {
                    closeWithoutSave();
                    return;
                }
                if (e.key === 'Enter') save();
            };
            return;
        }

        if (field === 'remark') {
            const input = document.createElement('textarea');
            input.className = 'tm-cell-editor-textarea';
            input.rows = 4;
            input.value = String(task.remark || '');
            td.appendChild(input);
            try { __tmBindRemarkTextareaUndoHistory(input); } catch (e) {}
            const focusState = __tmPrimeCellTextEditorFocus(input, cleanupFns, { selection: 'end' });
            let closed = false;
            const restoreDisplay = (value) => {
                if (!(td instanceof HTMLElement)) return;
                const text = __tmNormalizeRemarkMarkdown(value);
                try { td.setAttribute('title', text); } catch (e) {}
                td.innerHTML = `<span class="tm-task-remark-text">${esc(text)}</span>`;
            };
            const setCloseRestore = (valueGetter) => {
                if (!__tmCellEditorState || __tmCellEditorState.td !== td) return;
                __tmCellEditorState.restore = () => {
                    const value = typeof valueGetter === 'function' ? valueGetter() : valueGetter;
                    restoreDisplay(value);
                };
            };
            setCloseRestore(() => input.value);
            const save = () => {
                if (closed) return Promise.resolve(false);
                closed = true;
                setCloseRestore(() => input.value);
                return commitAndClose(input.value, false);
            };
            const closeWithoutSave = () => {
                if (closed) return;
                closed = true;
                setCloseRestore(task.remark || '');
                cancel();
            };
            const closeOnOutsidePointerDown = (e) => {
                const target = e?.target;
                if (target === input) return;
                save();
            };
            document.addEventListener('pointerdown', closeOnOutsidePointerDown, true);
            cleanupFns.push(() => document.removeEventListener('pointerdown', closeOnOutsidePointerDown, true));
            document.addEventListener('mousedown', closeOnOutsidePointerDown, true);
            cleanupFns.push(() => document.removeEventListener('mousedown', closeOnOutsidePointerDown, true));
            input.oninput = () => {
                try { input.dataset.dirty = 'true'; } catch (e) {}
            };
            input.oncompositionstart = () => {
                try { input.dataset.composing = 'true'; } catch (e) {}
                try { input.dataset.dirty = 'true'; } catch (e) {}
            };
            input.oncompositionend = () => {
                try { delete input.dataset.composing; } catch (e) {}
                try { input.dataset.dirty = 'true'; } catch (e) {}
            };
            input.onblur = () => {
                if (!focusState.isReady()) {
                    focusState.focus();
                    return;
                }
                save();
            };
            input.onkeydown = (e) => {
                if (e.key === 'Escape') {
                    closeWithoutSave();
                    return;
                }
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    try { e.preventDefault(); } catch (err) {}
                    save();
                    return;
                }
                __tmHandleRemarkTextareaKeydown(input, e);
            };
            return;
        }

        td.textContent = originalText;
        finish(false);
    };

    let __tmInlineEditorState = null;

    let __inlineEditorUnstack = null;

    function __tmCloseInlineEditor(reason = '') {
        const closeReason = String(reason || '').trim() || 'manual';
        try {

        } catch (e) {}
        __inlineEditorUnstack?.();
        __inlineEditorUnstack = null;
        if (!__tmInlineEditorState) return;
        try { __tmInlineEditorState.cleanup?.(); } catch (e) {}
        try { __tmInlineEditorState.el?.remove?.(); } catch (e) {}
        __tmInlineEditorState = null;
    }

    function __tmResolveInlineEditorZIndex(anchorEl, fallback = 100003) {
        let maxZ = Number(fallback) || 100003;
        let node = anchorEl instanceof Element ? anchorEl : null;
        while (node && node !== document.body && node !== document.documentElement) {
            try {
                const raw = window.getComputedStyle(node).zIndex;
                const z = Number.parseInt(String(raw || '').trim(), 10);
                if (Number.isFinite(z)) maxZ = Math.max(maxZ, z + 1);
            } catch (e) {}
            node = node.parentElement;
        }
        return maxZ;
    }

    function __tmOpenInlineEditor(anchorEl, build, options = {}) {
        if (!anchorEl) return null;
        __tmCloseInlineEditor('replace-open');
        const opts = (options && typeof options === 'object') ? options : {};

        const editor = document.createElement('div');
        editor.className = 'tm-inline-editor';
        editor.tabIndex = -1;
        document.body.appendChild(editor);
        try {
            // Keep the inline editor above the plugin modal that owns the anchor
            // without globally raising SiYuan's protyle layers.
            editor.style.zIndex = String(__tmResolveInlineEditorZIndex(anchorEl));
        } catch (e) {}

        const cleanupFns = [];
        const cleanup = () => {
            while (cleanupFns.length) {
                const fn = cleanupFns.pop();
                try { fn(); } catch (e) {}
            }
        };

        const api = {
            editor,
            close: __tmCloseInlineEditor,
            onCleanup: (fn) => cleanupFns.push(fn),
        };

        const quickAddInput = typeof __tmGetQuickAddInputForPicker === 'function'
            ? __tmGetQuickAddInputForPicker(anchorEl) : null;
        if (quickAddInput) cleanupFns.push(__tmBindQuickAddPickerInputFocus(editor, anchorEl));
        build(api);
        try {

        } catch (e) {}

        api.reposition = () => {
            const customRect = opts.anchorRect && typeof opts.anchorRect === 'object' ? opts.anchorRect : null;
            const rect = customRect || anchorEl.getBoundingClientRect();
            const fitAnchorSpace = opts.fitAnchorSpace === true;
            const viewport = quickAddInput || fitAnchorSpace ? window.visualViewport : null;
            const leftEdge = Number(viewport?.offsetLeft) || 0;
            const topEdge = Number(viewport?.offsetTop) || 0;
            const vw = leftEdge + (Number(viewport?.width) || window.innerWidth || document.documentElement.clientWidth || 0);
            const vh = topEdge + (Number(viewport?.height) || window.innerHeight || document.documentElement.clientHeight || 0);
            const gap = 6;
            const edgePadding = 8;
            if (quickAddInput) {
                editor.style.boxSizing = 'border-box';
                editor.style.maxHeight = `${Math.max(44, vh - topEdge - edgePadding * 2)}px`;
                editor.style.overflowY = 'auto';
            }
            if (fitAnchorSpace) {
                const availableHeight = Math.max(rect.top - topEdge, vh - rect.bottom) - gap - edgePadding;
                editor.style.maxHeight = `${Math.max(0, Math.floor(availableHeight))}px`;
            }

            const ew = editor.offsetWidth || 240;
            const eh = editor.offsetHeight || 120;
            let left = rect.left;
            let top = rect.bottom + gap;
            if (left + ew + edgePadding > vw) left = Math.max(leftEdge + edgePadding, vw - ew - edgePadding);
            if (top + eh + edgePadding > vh) {
                const up = rect.top - eh - gap;
                if (up >= topEdge + edgePadding) top = up;
                else top = Math.max(topEdge + edgePadding, vh - eh - edgePadding);
            }
            left = Math.max(leftEdge + edgePadding, left);

            editor.style.left = `${Math.round(left)}px`;
            editor.style.top = `${Math.round(top)}px`;
        };
        api.reposition();

        const onDocPointerDown = (e) => {
            const t = e.target;
            if (editor.contains(t)) return;
            if (anchorEl.contains && anchorEl.contains(t)) return;
            __tmCloseInlineEditor('outside-pointerdown');
        };

        document.addEventListener('pointerdown', onDocPointerDown, true);

        cleanupFns.push(() => document.removeEventListener('pointerdown', onDocPointerDown, true));

        __tmInlineEditorState = { el: editor, cleanup, anchorEl };

        __inlineEditorUnstack = __tmModalStackBind(__tmCloseInlineEditor);

        try {
            const focusable = editor.querySelector('input,select,button,textarea');
            if (!quickAddInput && opts.autoFocus !== false) {
                focusable?.focus?.();
                focusable?.select?.();
            }
        } catch (e) {}

        return api;
    }

    function __tmCollectTaskDetailFallbackDeferReasons(rootEl) {
        const root = rootEl instanceof Element ? rootEl : null;
        if (!(root instanceof Element)) return [];
        const reasons = [];
        try {
            if (root.__tmTaskDetailClosing === true || root.__tmTaskDetailClosed === true) reasons.push('closing');
        } catch (e) {}
        try {
            if (root.__tmTaskDetailPendingSave === true) reasons.push('pending-save');
        } catch (e) {}
        try {
            const holdUntil = Math.max(0, Number(root.__tmTaskDetailRefreshHoldUntil) || 0);
            if (holdUntil > Date.now()) reasons.push(`refresh-hold:${holdUntil - Date.now()}`);
        } catch (e) {}
        try {
            const activePopover = root.__tmTaskDetailActiveInlinePopover;
            if (activePopover instanceof Element && document.body.contains(activePopover)) reasons.push('active-popover');
        } catch (e) {}
        try {
            if (root.querySelector?.('[data-tm-detail-status-trigger][aria-expanded="true"], [data-tm-detail-priority-trigger][aria-expanded="true"]')) {
                reasons.push('menu-open');
            }
        } catch (e) {}
        try {
            if (root.querySelector?.('[data-tm-detail-subtask-draft]')) {
                reasons.push('subtask-draft-open');
            }
        } catch (e) {}
        try {
            const remarkTextarea = root.querySelector?.('textarea[data-tm-detail=remark]');
            if (remarkTextarea instanceof HTMLTextAreaElement) {
                if (__tmIsTaskDetailRemarkDraftActive(root)) reasons.push('remark-active');
                if (remarkTextarea.dataset.dirty === 'true') reasons.push('remark-dirty');
                if (remarkTextarea.dataset.composing === 'true') reasons.push('remark-composing');
            }
        } catch (e) {}
        try {
            const active = document.activeElement;
            if (active instanceof Element
                && root.contains(active)
                && active.closest?.('[data-tm-detail-subtask-content]')) {
                reasons.push('subtask-content-active');
            }
        } catch (e) {}
        try {
            if (root.__tmTaskDetailSubtaskContentSaving === true
                || root.querySelector?.('[data-tm-detail-subtask-content][data-saving="true"]')) {
                reasons.push('subtask-content-saving');
            }
        } catch (e) {}
        try {
            const editingUntil = Math.max(0, Number(root.__tmTaskDetailSubtaskContentEditingUntil) || 0);
            if (editingUntil > Date.now()
                || root.querySelector?.('[data-tm-detail-subtask-content][data-editing="true"]')) {
                reasons.push('subtask-content-editing');
            }
        } catch (e) {}
        try {
            if (root.querySelector?.('[data-tm-detail-subtask-content][data-composing="true"]')) {
                reasons.push('subtask-content-composing');
            }
        } catch (e) {}
        try {
            const inlineAnchor = __tmInlineEditorState?.anchorEl;
            if (inlineAnchor instanceof Element && root.contains(inlineAnchor)) reasons.push('inline-editor-open');
        } catch (e) {}
        try {
            const globalReasons = __tmCollectGlobalTaskDetailUiReasons();
            if (Array.isArray(globalReasons) && globalReasons.length) {
                globalReasons.forEach((reason) => reasons.push(reason));
            }
        } catch (e) {}
        return reasons;
    }

    function __tmShouldDeferTaskDetailFallback(rootEl) {
        return __tmCollectTaskDetailFallbackDeferReasons(rootEl).length > 0;
    }

    function __tmBuildActions(okLabel, onOk, onCancel, extraButtons, options = {}) {
        const wrap = document.createElement('div');
        wrap.className = 'tm-inline-editor-actions';

        if (Array.isArray(extraButtons)) {
            extraButtons.forEach(btn => wrap.appendChild(btn));
        }

        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'tm-btn tm-btn-secondary';
        cancelBtn.textContent = String(options?.cancelLabel || '').trim() || __tmT("common.cancel");
        cancelBtn.onclick = () => onCancel?.();

        const okBtn = document.createElement('button');
        okBtn.className = 'tm-btn tm-btn-primary';
        okBtn.textContent = okLabel || __tmT("common.ok");
        okBtn.onclick = () => onOk?.();

        wrap.appendChild(cancelBtn);
        wrap.appendChild(okBtn);
        return { wrap, okBtn, cancelBtn };
    }

    window.tmEditPriorityInline = function(id, el) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        __tmOpenInlineEditor(el, ({ editor, close }) => {
            const select = document.createElement('select');
            const opts = [
                { value: '', label: __tmT("common.none") },
                { value: 'high', label: __tmT("common.high") },
                { value: 'medium', label: __tmT("common.medium") },
                { value: 'low', label: __tmT("common.low") },
            ];
            select.innerHTML = opts.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
            select.value = task.priority || '';
            select.onchange = async () => {
                const next = String(select.value || '');
                close();
                const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                if (typeof patchTask !== 'function') {
                    hint(__tmT("task.updateFailedTaskWriteQueueIsNotReadyPatchtask"), 'error');
                    return;
                }
                void patchTask(tid, { priority: next }, {
                    source: 'inline-priority-editor',
                    label: __tmT("kernel.importance"),
                }).catch((error) => {
                    hint(__tmT("task.updateFailed", { message: error.message }), 'error');
                });
            };
            editor.appendChild(select);
        });
    };

    window.tmEditDurationInline = function(id, el) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        __tmOpenInlineEditor(el, ({ editor, close }) => {
            try { editor.classList.add('tm-inline-editor--duration'); } catch (e) {}
            const saveDuration = async (rawValue) => {
                const next = String(rawValue || '').trim();
                close();
                const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
                return patchTask(tid, { duration: next }, {
                    source: 'inline-duration-editor',
                    label: __tmT("task.duration"),
                });
            };
            const presets = __tmGetDurationPresetOptions();
            if (presets.length) {
                const presetWrap = document.createElement('div');
                presetWrap.className = 'tm-duration-preset-list tm-duration-preset-list--compact';
                presetWrap.innerHTML = __tmBuildDurationPresetOptionsHtml(String(task.duration || ''), presets);
                editor.appendChild(presetWrap);

                const helper = document.createElement('div');
                helper.className = 'tm-duration-preset-helper';
                helper.textContent = __tmT("quickbar.pickAPresetOrTypeAValue");
                editor.appendChild(helper);
            }
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'tm-duration-editor-input';
            input.placeholder = __tmT("quickbar.eGOrM");
            input.value = String(task.duration || '');
            editor.appendChild(input);
            if (presets.length) {
                __tmBindDurationPresetSelection(editor, input, {
                    onSelect: async (nextValue) => {
                        await saveDuration(nextValue);
                    },
                    focusInputOnSelect: false,
                    selectInput: false,
                });
            }
            const { wrap } = __tmBuildActions(__tmT("common.save"), async () => {
                await saveDuration(input.value);
            }, async () => {
                await saveDuration('');
            }, null, { cancelLabel: __tmT("common.clear") });
            editor.appendChild(wrap);
            try {
                input.focus();
                input.select?.();
            } catch (e) {}
            input.onkeydown = (e) => {
                if (e.key === 'Enter') wrap.querySelector('button.tm-btn-primary')?.click?.();
            };
        });
    };

    window.tmEditFocusSummaryInline = function(id, el, options = {}) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task || !(el instanceof HTMLElement)) return;
        __tmOpenInlineEditor(el, ({ editor, close }) => {
            try { editor.classList.add('tm-inline-editor--duration', 'tm-inline-editor--focus-summary'); } catch (e) {}
            const presets = __tmGetDurationPresetOptions();
            const saveFocusSummary = async (patch) => {
                const nextPatch = {
                    duration: String(patch?.duration || '').trim(),
                    tomatoEstimateCount: __tmNormalizeTomatoCountValue(patch?.tomatoEstimateCount || ''),
                };
                close();
                const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
                return patchTask(tid, nextPatch, {
                    source: 'inline-focus-summary-editor',
                    allowMountedInactive: options?.allowMountedInactive === true,
                    label: __tmT("quickbar.durationPomodoro"),
                });
            };

            const title = document.createElement('div');
            title.className = 'tm-focus-summary-editor__title';
            title.textContent = __tmT("quickbar.durationPomodoro");
            editor.appendChild(title);

            const durationValue = String(task.duration || '');
            const durationSource = __tmGetTaskDurationSource(task);
            const estimateValue = __tmGetTaskTomatoEstimateCount(task);
            let activeMode = durationValue ? 'duration' : (estimateValue ? 'tomato' : 'duration');

            const tabs = document.createElement('div');
            tabs.className = 'tm-focus-summary-editor__tabs';
            tabs.setAttribute('role', 'tablist');
            tabs.setAttribute('aria-label', __tmT("quickbar.durationPomodoro"));
            tabs.innerHTML = `
                <button type="button" data-tm-focus-summary-tab="duration" role="tab">${__tmT("quickbar.estimatedDuration")}</button>
                <button type="button" data-tm-focus-summary-tab="tomato" role="tab">${__tmT("quickbar.estimatedPomodoros")}</button>
            `;
            editor.appendChild(tabs);

            const durationPanel = document.createElement('div');
            durationPanel.className = 'tm-focus-summary-editor__panel';
            durationPanel.setAttribute('data-tm-focus-summary-panel', 'duration');
            if (presets.length) {
                const presetWrap = document.createElement('div');
                presetWrap.className = 'tm-duration-preset-list tm-duration-preset-list--compact';
                presetWrap.innerHTML = __tmBuildDurationPresetOptionsHtml(durationValue, presets);
                durationPanel.appendChild(presetWrap);
            }

            const durationRow = document.createElement('div');
            durationRow.className = 'tm-focus-summary-editor__field';
            durationRow.innerHTML = `<small class="tm-focus-estimate-source">${__tmT(durationSource === 'schedule' ? 'task.estimateSourceSchedule' : 'task.estimateSourceManual')}</small><div data-tm-duration-picker-slot></div>`;
            durationPanel.appendChild(durationRow);
            editor.appendChild(durationPanel);
            const durationSlot = durationRow.querySelector('[data-tm-duration-picker-slot]');
            if (durationSlot) {
                if (typeof globalThis.__tmCreateDurationPicker === 'function') {
                    const picker = globalThis.__tmCreateDurationPicker({
                        value: durationValue,
                        storageAttributes: { 'data-tm-focus-duration': '' },
                    });
                    durationSlot.appendChild(picker.root);
                } else {
                    durationSlot.innerHTML = `<input type="text" class="bc-input tm-duration-editor-input" data-tm-focus-duration placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.eGOrM")}" value="${esc(durationValue)}">`;
                }
            }
            const durationInput = durationRow.querySelector('[data-tm-focus-duration]');
            const durationSourceHint = durationRow.querySelector('.tm-focus-estimate-source');
            durationInput?.addEventListener('input', () => {
                if (durationSourceHint) {
                    const currentSource = String(durationInput.value || '').trim() === durationValue ? durationSource : 'manual';
                    durationSourceHint.textContent = __tmT(currentSource === 'schedule' ? 'task.estimateSourceSchedule' : 'task.estimateSourceManual');
                }
            });

            const estimatePanel = document.createElement('div');
            estimatePanel.className = 'tm-focus-summary-editor__panel';
            estimatePanel.setAttribute('data-tm-focus-summary-panel', 'tomato');
            const estimateRow = document.createElement('label');
            estimateRow.className = 'tm-focus-summary-editor__field';
            estimateRow.innerHTML = `<small class="tm-focus-estimate-source">${__tmT('task.estimateSourceManual')}</small><input aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.estimatedPomodoros")}" type="number" min="0" step="1" inputmode="numeric" class="bc-input" data-tm-focus-estimate placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.emptyOrWholeNumber")}" value="${esc(estimateValue)}">`;
            estimatePanel.appendChild(estimateRow);
            editor.appendChild(estimatePanel);
            const estimateInput = estimateRow.querySelector('[data-tm-focus-estimate]');
            estimateInput?.addEventListener('input', () => {
                const hint = estimateRow.querySelector('.tm-focus-estimate-source');
                if (hint) hint.textContent = __tmT('task.estimateSourceManual');
            });

            const readonly = document.createElement('div');
            readonly.className = 'tm-focus-summary-editor__readonly';
            readonly.innerHTML = `
                <span>${__tmT("task.actualPomodoros2")}<b class="tm-focus-summary-actual">${esc(__tmGetTaskTomatoCount(task) || '0')}</b></span>
                <span>${__tmT("task.actualTimeSpent")}<b>${esc(__tmGetTaskSpentDisplay(task) || '0m')}</b></span>
            `;
            editor.appendChild(readonly);

            let durationPresetBinding = null;
            if (presets.length && durationInput instanceof HTMLInputElement) {
                durationPresetBinding = __tmBindDurationPresetSelection(editor, durationInput, {
                    onSelect: async (nextValue) => {
                        durationInput.value = String(nextValue || '').trim();
                        if (durationInput.value && estimateInput instanceof HTMLInputElement) estimateInput.value = '';
                        if (durationSourceHint) {
                            const currentSource = durationInput.value === durationValue ? durationSource : 'manual';
                            durationSourceHint.textContent = __tmT(currentSource === 'schedule' ? 'task.estimateSourceSchedule' : 'task.estimateSourceManual');
                        }
                    },
                    focusInputOnSelect: true,
                    selectInput: true,
                });
            }
            const setActiveMode = (nextMode, options = {}) => {
                activeMode = nextMode === 'tomato' ? 'tomato' : 'duration';
                tabs.querySelectorAll('[data-tm-focus-summary-tab]').forEach((btn) => {
                    if (!(btn instanceof HTMLButtonElement)) return;
                    const selected = String(btn.dataset.tmFocusSummaryTab || '').trim() === activeMode;
                    btn.classList.toggle('is-active', selected);
                    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
                });
                durationPanel.hidden = activeMode !== 'duration';
                estimatePanel.hidden = activeMode !== 'tomato';
                if (options?.focus === true) {
                    try {
                        requestAnimationFrame(() => {
                            const target = activeMode === 'tomato' ? estimateInput : durationInput;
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
            tabs.querySelectorAll('[data-tm-focus-summary-tab]').forEach((btn) => {
                if (!(btn instanceof HTMLButtonElement)) return;
                btn.onclick = (ev) => {
                    try { ev.preventDefault(); } catch (e) {}
                    setActiveMode(String(btn.dataset.tmFocusSummaryTab || '').trim(), { focus: true });
                };
            });
            if (durationInput instanceof HTMLInputElement) {
                durationInput.addEventListener('input', () => {
                    if (String(durationInput.value || '').trim() && estimateInput instanceof HTMLInputElement) estimateInput.value = '';
                });
            }
            if (estimateInput instanceof HTMLInputElement) {
                estimateInput.addEventListener('input', () => {
                    if (!__tmNormalizeTomatoCountValue(estimateInput.value)) return;
                    if (durationInput instanceof HTMLInputElement) {
                        durationInput.value = '';
                        try { durationInput.__tmDurationPicker?.sync?.(); } catch (e) {}
                        try { durationInput.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
                        try { durationPresetBinding?.sync?.(); } catch (e) {}
                    }
                });
            }
            setActiveMode(activeMode);

            const { wrap } = __tmBuildActions(__tmT("common.save"), async () => {
                const durationDraft = durationInput instanceof HTMLInputElement
                    ? String(durationInput.value || '').trim()
                    : '';
                const tomatoDraft = estimateInput instanceof HTMLInputElement
                    ? __tmNormalizeTomatoCountValue(estimateInput.value)
                    : '';
                await saveFocusSummary({
                    duration: activeMode === 'duration'
                        ? (durationDraft ? durationDraft : '')
                        : (tomatoDraft ? '' : durationDraft),
                    tomatoEstimateCount: activeMode === 'tomato'
                        ? (tomatoDraft ? tomatoDraft : '')
                        : (durationDraft ? '' : tomatoDraft),
                });
            }, async () => {
                await saveFocusSummary({ duration: '', tomatoEstimateCount: '' });
            }, null, { cancelLabel: __tmT("common.clear") });
            editor.appendChild(wrap);
            try {
                const target = activeMode === 'tomato' ? estimateInput : durationInput;
                if (target instanceof HTMLInputElement) {
                    const picker = target.__tmDurationPicker;
                    if (picker && typeof picker.focus === 'function') {
                        picker.focus();
                    } else {
                        target.focus();
                        target.select?.();
                    }
                }
            } catch (e) {}
            const submitOnEnter = (ev) => {
                if (ev.key !== 'Enter' || ev.isComposing) return;
                try { ev.preventDefault(); } catch (e) {}
                wrap.querySelector('button.tm-btn-primary')?.click?.();
            };
            if (durationInput instanceof HTMLInputElement) durationInput.onkeydown = submitOnEnter;
            if (estimateInput instanceof HTMLInputElement) estimateInput.onkeydown = submitOnEnter;
        });
    };

    window.tmEditRemarkInline = function(id, el) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        __tmOpenInlineEditor(el, ({ editor, close }) => {
            const input = document.createElement('input');
            input.type = 'text';
            input.placeholder = __tmT("task.enterANoteOptional");
            input.value = String(task.remark || '');
            editor.appendChild(input);
            const { wrap } = __tmBuildActions(__tmT("common.save"), async () => {
                const next = __tmNormalizeRemarkMarkdown(input.value);
                close();
                const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
                return patchTask(tid, { remark: next }, {
                    source: 'inline-remark-editor',
                    label: __tmT("kernel.note"),
                });
            }, close);
            editor.appendChild(wrap);
            input.onkeydown = (e) => {
                if (e.key === 'Enter') wrap.querySelector('button.tm-btn-primary')?.click?.();
            };
        });
    };

    window.tmEditCompletionTimeInline = function(id, el) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        __tmOpenInlineEditor(el, ({ editor, close }) => {
            const input = document.createElement('input');
            input.type = 'date';
            input.value = __tmNormalizeDateOnly(task.completionTime || '');
            editor.appendChild(input);

            const clearBtn = document.createElement('button');
            clearBtn.className = 'tm-btn tm-btn-secondary';
            clearBtn.textContent = __tmT("common.clear");
            clearBtn.onclick = async () => {
                close();
                const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                if (typeof patchTask !== 'function') {
                    hint(__tmT("task.updateFailedTaskWriteQueueIsNotReadyPatchtask"), 'error');
                    return;
                }
                void patchTask(tid, { completionTime: '' }, {
                    source: 'inline-completion-editor',
                    label: __tmT("kernel.dueDate"),
                }).catch((error) => {
                    hint(__tmT("task.updateFailed", { message: error.message }), 'error');
                });
            };

            const save = async () => {
                const raw = String(input.value || '').trim();
                const next = raw ? __tmNormalizeDateOnly(raw) : '';
                close();
                const patchTask = globalThis.__tmRequireTaskMutation?.('patchTask');
                if (typeof patchTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyPatchtask"));
                return patchTask(tid, { completionTime: next }, {
                    source: 'inline-completion-editor',
                    label: __tmT("kernel.dueDate"),
                });
            };

            const actions = document.createElement('div');
            actions.className = 'tm-inline-editor-actions';
            actions.appendChild(clearBtn);
            editor.appendChild(actions);

            input.onchange = () => save();
            input.onkeydown = (e) => {
                if (e.key === 'Enter') save();
            };
        });
    };

    window.tmPickHeadingInline = async function(id, el, ev) {
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}
        const tid = String(id || '').trim();
        if (!tid) return;
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        if (!__tmEnsureEditableTaskLike(task, __tmT("task.switchHeading"))) return;
        const docId = String(task.docId || task.root_id || '').trim();
        if (!docId) {
            hint(__tmT("task.couldNotFindTheDocumentContainingTheTask"), 'warning');
            return;
        }
        try { await __tmWarmKanbanDocHeadings([docId], { force: true }); } catch (e) {}
        const headingLevel = __tmNormalizeHeadingLevel(SettingsStore.data.taskHeadingLevel || 'h2');
        const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
        const headingLabel = headingLabelMap[headingLevel] || __tmT("calendar.title");
        const headingsRaw = Array.isArray(state.kanbanDocHeadingsByDocId?.[docId]) ? state.kanbanDocHeadingsByDocId[docId] : [];
        const headings = headingsRaw
            .map((h) => ({
                id: String(h?.id || '').trim(),
                content: API.normalizeTaskContent(h?.content) || __tmT("homepage.untitledHeading"),
                sort: Number(h?.sort) || Number(h?.rank) || 0
            }))
            .filter((h) => !!h.id);
        const currentHeadingId = String(task.h2Id || '').trim();
        const hasCurrentHeading = !!currentHeadingId || !!__tmNormalizeHeadingText(task?.h2 || task?.h2Name);
        if (!headings.length && !hasCurrentHeading) {
            hint(__tmT("task.thisDocumentHasNoSwitchable", { headingLabel: headingLabel }), 'warning');
            return;
        }
        const anchorEl = (el instanceof Element)
            ? el
            : (ev?.currentTarget instanceof Element ? ev.currentTarget : null);

        const saveHeading = async (nextHeadingId, close) => {
            const nextId = String(nextHeadingId || '').trim();
            if (nextId === currentHeadingId) {
                close?.();
                return;
            }
            try {
                close?.();
                const payload = nextId
                    ? { targetDocId: docId, headingId: nextId, mode: 'heading' }
                    : { targetDocId: docId, mode: 'docTop' };
                const moveTask = globalThis.__tmRequireTaskMutation?.('moveTask');
                if (typeof moveTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyMovetask"));
                moveTask(tid, payload, {
                    wait: false,
                    onError: (err) => {
                        hint(__tmT("settings.switchFailed", { value1: err?.message || err || __tmT("plugin.unknownError") }), 'error');
                    },
                });
                hint(nextId ? __tmT("task.taskMovedUnderTheTargetHeading") : __tmT("task.taskMovedOutOfTheHeadingGroup"), 'success');
            } catch (e) {
                hint(__tmT("task.switchFailed", { message: e.message }), 'error');
            }
        };

        if (!(anchorEl instanceof Element)) {
            const options = [
                { value: '', label: __tmT("task.no2", { headingLabel: headingLabel }) },
                ...headings.map(h => ({
                    value: String(h?.id || '').trim(),
                    label: String(h?.content || '').trim() || __tmT("homepage.untitledHeading")
                }))
            ];
            const next = await showSelectPrompt(__tmT("task.select3", { headingLabel: headingLabel }), options, currentHeadingId);
            if (next == null) return;
            await saveHeading(next, null);
            return;
        }

        const popup = __tmOpenInlineEditor(anchorEl, ({ editor, close }) => {
            const maxLen = headings.reduce((m, h) => Math.max(m, h.content.length), __tmT("task.no2", { headingLabel }).length);
            const w = Math.min(320, Math.max(140, maxLen * 12 + 36));
            editor.classList.add('tm-task-heading-picker');
            editor.style.width = `${w}px`;
            const wrap = document.createElement('div');
            wrap.className = 'tm-task-heading-picker__options';

            const makeBtn = (value, label, active) => {
                const b = document.createElement('button');
                b.className = 'tm-btn tm-btn-secondary';
                if (active) b.setAttribute('aria-current', 'true');
                b.textContent = label;
                b.onclick = async () => {
                    await saveHeading(value, close);
                };
                return b;
            };

            wrap.appendChild(makeBtn('', __tmT("task.no2", { headingLabel: headingLabel }), !currentHeadingId));
            headings.forEach(h => wrap.appendChild(makeBtn(h.id, h.content, h.id === currentHeadingId)));
            editor.appendChild(wrap);
        }, { fitAnchorSpace: true, autoFocus: false });
        const editor = popup?.editor;
        (editor?.querySelector('[aria-current="true"]') || editor?.querySelector('button'))?.focus();
    };

    window.tmPickTaskDocInline = async function(id, el, ev) {
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}
        const tid = String(id || '').trim();
        if (!tid) return;
        const localTask = __tmTaskStateKernel.getTask(tid);
        const task = globalThis.__tmTaskStore?.projectRead?.(localTask) || localTask;
        if (!task) return;
        if (!__tmEnsureEditableTaskLike(task, __tmT("task.moveToDocument"))) return;
        const currentDocId = String(task.docId || task.root_id || '').trim();
        const activeGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const groups = (Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [])
            .filter((group) => group?.id && group.id !== 'all')
            .map((group) => ({ id: String(group.id), name: __tmResolveDocGroupName(group) }));
        const loadedDocs = new Map((state.taskTree || []).map((doc) => [doc.id, doc]));
        const docTaskState = new Map();
        const docs = __tmGetVisibleDocTabsForCurrentGroup().filter((doc) => doc.id && doc.id !== currentDocId
            && __tmGetDocTaskStateForTabs(loadedDocs.get(doc.id) || doc, docTaskState).hasUndone);
        const loadDocuments = (groupId) => __tmResolveCurrentGroupAllDocEntries({
            groupId, excludeDocId: currentDocId, strictScope: true, completeScope: true,
        });
        const saveDoc = async (doc, close) => {
            const nextId = String(doc?.id || '').trim();
            if (!nextId || nextId === currentDocId) {
                close?.();
                return;
            }
            try {
                close?.();
                const targetDocName = __tmGetDocDisplayName(doc, String(doc.name || '').trim());
                const group = doc.groupId && doc.groupId !== 'all' ? __tmGetDocGroupById(doc.groupId) : null;
                const destination = [group ? __tmResolveDocGroupName(group) : '', doc.location || targetDocName]
                    .filter(Boolean).join(' · ');
                const payload = {
                    targetDocId: nextId,
                    targetDocName,
                    mode: 'docTop',
                    respectCurrentTaskScope: true,
                };
                const moveTask = globalThis.__tmRequireTaskMutation?.('moveTask');
                if (typeof moveTask !== 'function') throw new Error(__tmT("task.taskWriteQueueIsNotReadyMovetask"));
                await moveTask(tid, payload, {
                    wait: false,
                    onSuccess: () => {
                        hint(__tmT('task.taskMovedToDocumentDestination', { destination }), 'success');
                        const latest = __tmTaskStateKernel.getTask(tid);
                        const latestDocId = String(latest?.docId || latest?.root_id || '').trim();
                        if (latestDocId && latestDocId !== nextId) return;
                        if (__tmIsDocInCurrentTaskScope(nextId) && __tmIsTaskIdInCurrentDocumentScope(tid)) return;
                        if (!state.modal?.isConnected) return;
                        __tmCollectVisibleTaskDetailRoots().forEach((root) => {
                            if (!__tmAreTaskDetailIdsEquivalent(__tmResolveTaskDetailRootTaskId(root), tid)) return;
                            if (typeof root.__tmTaskDetailClose === 'function') {
                                Promise.resolve(root.__tmTaskDetailClose()).catch(() => null);
                            }
                        });
                    },
                    onError: (err) => {
                        hint(__tmT("task.moveFailed2", { value1: err?.message || err || __tmT("plugin.unknownError") }), 'error');
                    },
                });
            } catch (e) {
                hint(__tmT("task.moveFailed", { message: e.message }), 'error');
            }
        };

        const openSearchDocPicker = async (close) => {
            close?.();
            const next = await __tmOpenDocSearchPrompt(__tmT('task.selectTargetDocument'), [], {
                groups,
                placeholder: __tmT('calendar.searchDocumentNameAliasPathOrId'),
                loadDocs: loadDocuments,
            });
            if (!next) return;
            await saveDoc(next, null);
        };

        const anchorEl = (el instanceof Element)
            ? el
            : (ev?.currentTarget instanceof Element ? ev.currentTarget : null);

        if (!(anchorEl instanceof Element)) {
            const next = await showSelectPrompt(__tmT("task.selectTargetDocument"), [
                { value: '__tm_search__', label: __tmT('task.searchDocuments') },
                ...docs.map(doc => ({
                    value: doc.id,
                    label: __tmGetDocDisplayName(doc, String(doc?.name || '').trim() || __tmT("kernel.untitledDocument")),
                }))
            ], '');
            if (next == null) return;
            if (next === '__tm_search__') {
                await openSearchDocPicker(null);
                return;
            }
            await saveDoc(docs.find((doc) => doc.id === next), null);
            return;
        }

        __tmOpenInlineEditor(anchorEl, ({ editor, close }) => {
            const maxLen = docs.reduce((m, doc) => Math.max(m, __tmGetDocDisplayName(doc, String(doc?.name || '').trim() || __tmT("kernel.untitledDocument")).length), 6);
            const w = Math.min(320, Math.max(160, maxLen * 12 + 36));
            editor.style.minWidth = '0';
            editor.style.width = `min(${w}px, calc(100vw - 32px))`;
            editor.style.padding = '8px';
            const wrap = document.createElement('div');
            wrap.style.display = 'flex';
            wrap.style.flexDirection = 'column';
            wrap.style.gap = '4px';
            const pickerControls = document.createElement('div');
            pickerControls.className = 'tm-task-doc-picker__controls';
            const groupSelect = document.createElement('select');
            if (groups.length) {
                groupSelect.setAttribute('aria-label', __tmT('task.documentGroups'));
                groupSelect.appendChild(new Option(__tmT('settings.allGroups'), 'all'));
                groups.forEach(({ id, name }) => groupSelect.appendChild(new Option(name, id)));
                groupSelect.value = groups.some((group) => group.id === activeGroupId) ? activeGroupId : 'all';
                const groupControl = document.createElement('div');
                groupControl.className = 'tm-task-doc-picker__group';
                const chevron = document.createElement('span');
                chevron.className = 'tm-task-doc-picker__chevron';
                chevron.setAttribute('aria-hidden', 'true');
                chevron.innerHTML = __tmLucideIconSvg('caret-down', { size: 14, className: 'tm-inline-icon__svg' });
                groupControl.append(groupSelect, chevron);
                pickerControls.appendChild(groupControl);
            }
            const searchBtn = document.createElement('button');
            const searchLabel = __tmT('task.searchDocuments');
            searchBtn.type = 'button';
            searchBtn.className = 'tm-btn tm-btn-primary tm-task-doc-picker__search';
            searchBtn.title = searchLabel;
            searchBtn.setAttribute('aria-label', searchLabel);
            searchBtn.innerHTML = `<span aria-hidden="true">${__tmRenderLucideIcon('search')}</span>`;
            searchBtn.onclick = async () => {
                await openSearchDocPicker(close);
            };
            pickerControls.appendChild(searchBtn);
            wrap.appendChild(pickerControls);
            const tip = document.createElement('div');
            tip.style.cssText = 'padding:2px 2px 4px;font-size:11px;color:var(--tm-secondary-text);';
            tip.setAttribute('aria-live', 'polite');
            wrap.appendChild(tip);
            const list = document.createElement('div');
            list.style.cssText = 'display:flex;flex-direction:column;gap:4px;overflow:auto;max-height:min(40vh,320px);';
            wrap.appendChild(list);
            const fallbackDocIcon = __tmRenderLucideIcon('file-text');
            const renderDocuments = (entries, groupId, message = '') => {
                tip.textContent = message || (entries.length
                    ? __tmT('task.selectTargetDocument')
                    : __tmT('task.noOtherQuickDestinationDocuments'));
                list.replaceChildren();
                entries.forEach((doc) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'tm-btn tm-btn-secondary';
                    btn.style.cssText = 'padding:6px 8px;font-size:12px;justify-content:flex-start;gap:6px;width:100%;flex-shrink:0;';
                    const docName = __tmGetDocDisplayName(doc, String(doc?.name || '').trim() || __tmT('kernel.untitledDocument'));
                    btn.innerHTML = `${__tmRenderDocIcon(doc, { size: 14, fallbackHtml: fallbackDocIcon })}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(docName)}</span>`;
                    btn.title = docName;
                    btn.onclick = () => saveDoc({ ...doc, groupId }, close);
                    list.appendChild(btn);
                });
                if (editor.style.top) {
                    const bottomOverlap = editor.getBoundingClientRect().bottom - (window.innerHeight - 8);
                    if (bottomOverlap > 0) editor.style.top = `${Math.max(8, editor.offsetTop - bottomOverlap)}px`;
                }
            };
            let loadVersion = 0;
            groupSelect.onchange = async () => {
                const version = ++loadVersion;
                const isCurrent = () => editor.isConnected && version === loadVersion;
                const groupId = groupSelect.value;
                if (groupId === activeGroupId) {
                    renderDocuments(docs, groupId);
                    return;
                }
                renderDocuments([], groupId, __tmT('task.loadingDocuments2'));
                try {
                    const candidates = await loadDocuments(groupId);
                    if (!isCurrent()) return;
                    const unloadedIds = candidates.filter((doc) => !__tmIsDocInCurrentTaskScope(doc.id)).map((doc) => doc.id);
                    const tasksByDoc = new Map();
                    if (unloadedIds.length) {
                        const result = await API.getTasksByDocuments(unloadedIds, __TM_TASK_INDEX_QUERY_LIMIT, {
                            ignoreExcludeCompleted: true, customFieldIds: [], isCurrent,
                        });
                        if (!isCurrent() || result.stale) return;
                        result.tasks.forEach((task) => {
                            const docId = String(task.root_id || task.docId || '').trim();
                            if (!tasksByDoc.has(docId)) tasksByDoc.set(docId, []);
                            tasksByDoc.get(docId).push(task);
                        });
                    }
                    const loadedDocs = new Map((state.taskTree || []).map((doc) => [doc.id, doc]));
                    const taskState = new Map();
                    const destinations = candidates.filter((doc) => {
                        const entry = loadedDocs.get(doc.id) || { id: doc.id, tasks: tasksByDoc.get(doc.id) };
                        return __tmGetDocTaskStateForTabs(entry, taskState).hasUndone;
                    });
                    renderDocuments(destinations, groupId);
                } catch (e) {
                    if (isCurrent()) renderDocuments([], groupId, __tmT('task.failedToSearchDocuments'));
                }
            };
            renderDocuments(docs, activeGroupId);
            editor.appendChild(wrap);
        });
    };

    window.tmEditPriority = async function(id) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        const next = await showSelectPrompt(__tmT("task.settingsimportance"), [
            { value: '', label: __tmT("common.none") },
            { value: 'high', label: __tmT("common.high") },
            { value: 'medium', label: __tmT("common.medium") },
            { value: 'low', label: __tmT("common.low") },
        ], task.priority || '');
        if (next == null) return;
        __tmCommitPromptTaskPatchInBackground(tid, { priority: next }, {
            source: 'prompt-priority',
            label: __tmT("kernel.importance"),
            successHint: __tmT("task.importanceUpdated"),
        });
    };

    window.tmEditDuration = async function(id) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        const next = await showDurationPrompt(__tmT("task.setDuration"), String(task.duration || ''));
        if (next == null) return;
        __tmCommitPromptTaskPatchInBackground(tid, { duration: String(next || '').trim() }, {
            source: 'prompt-duration',
            label: __tmT("task.duration"),
            successHint: __tmT("task.durationUpdated"),
        });
    };

    window.tmEditRemark = async function(id) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        const next = await showPrompt(__tmT("task.setNote"), __tmT("task.enterANoteOptional"), String(task.remark || ''));
        if (next == null) return;
        const remark = __tmNormalizeRemarkMarkdown(next);
        __tmCommitPromptTaskPatchInBackground(tid, { remark }, {
            source: 'prompt-remark',
            label: __tmT("kernel.note"),
            successHint: __tmT("task.noteUpdated"),
        });
    };

    window.tmEditCompletionTime = async function(id) {
        const tid = String(id || '').trim();
        const task = __tmTaskStateKernel.getTask(tid);
        if (!task) return;
        const next = await showDateTimePrompt(__tmT("calendar.setDueDate"), task.completionTime || '');
        if (next == null) return;
        __tmCommitPromptTaskPatchInBackground(tid, { completionTime: String(next || '').trim() }, {
            source: 'prompt-completion-time',
            label: __tmT("kernel.dueDate"),
            successHint: __tmT("task.dueDateUpdated2"),
        });
    };

    window.updateFontSize = async function(value) {
        const size = parseInt(value) || 14;
        await SettingsStore.updateFontSize(size);
        render();
    };

    window.updateFontSizeMobile = async function(value) {
        const size = parseInt(value) || 14;
        await SettingsStore.updateFontSizeMobile(size);
        render();
    };

    window.updateRowHeightMode = async function(value) {
        const mode = String(value || 'auto').trim() || 'auto';
        SettingsStore.data.rowHeightMode = mode;
        await SettingsStore.save();
        render();
    };

    window.updateRowHeightPx = async function(value) {
        const px = Math.max(0, Math.floor(Number(value) || 0));
        SettingsStore.data.rowHeightPx = px;
        await SettingsStore.save();
        render();
    };

    window.updateTaskAutoWrapEnabled = async function(enabled) {
        SettingsStore.data.taskAutoWrapEnabled = !!enabled;
        await SettingsStore.save();
        showSettings();
        render();
    };

    window.updateParentTaskNameBoldEnabled = async function(enabled) {
        SettingsStore.data.parentTaskNameBoldEnabled = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    window.updateDocTabsAutoHideEnabled = async function(enabled) {
        SettingsStore.data.docTabsAutoHideEnabled = !!enabled;
        __tmClearDocTabsAutoHideHoverTimer();
        state.docTabsAutoVisible = false;
        state.docTabsAutoHideTouch = null;
        state.docTabsAutoHideSuppressClickUntil = 0;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    window.updateDocTabProcrastinationTintEnabled = async function(enabled) {
        SettingsStore.data.docTabProcrastinationTintEnabled = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    const __tmApplyProcrastinationSetting = async function(key, value, allowed, fallback) {
        const days = Math.round(Number(value));
        SettingsStore.data[key] = allowed.includes(days) ? days : fallback;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
        if (state.homepageOpen) {
            try { __tmScheduleHomepageRefresh('procrastination-settings'); } catch (e) {}
        }
    };

    window.updateProcrastinationWindowDays = function(value) {
        return __tmApplyProcrastinationSetting('procrastinationWindowDays', value, [7, 14, 30], 30);
    };

    window.updateProcrastinationNoDueProtectDays = function(value) {
        return __tmApplyProcrastinationSetting('procrastinationNoDueProtectDays', value, [0, 3, 7, 14, 30], 7);
    };

    window.updateDocTabsArchiveButtonPosition = async function(value) {
        SettingsStore.data.docTabsArchiveButtonPosition = String(value || '').trim() === 'before-all' ? 'before-all' : 'after-docs';
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    window.updateDocTabsManualArchiveOnly = async function(enabled) {
        SettingsStore.data.docTabsManualArchiveOnly = !!enabled;
        const activeDocId = String(state.activeDocId || 'all').trim() || 'all';
        if (activeDocId !== 'all' && !__tmIsOtherBlockTabId(activeDocId) && !__tmIsDocTabCustomGroupActiveId(activeDocId)) {
            state.activeDocId = __tmResolveDocTabSwitchTarget(activeDocId) || 'all';
        }
        try { __tmResetArchiveCompletedRootGroupCollapse(); } catch (e) {}
        try { __tmRecomputeTaskProjection({ reason: 'whiteboard-link-refresh' }); } catch (e) {}
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    window.updateTaskContentWrapMaxLines = async function(value) {
        const n = Math.max(1, Math.min(10, Math.round(Number(value) || 2)));
        SettingsStore.data.taskContentWrapMaxLines = n;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    window.updateTaskContentWrapMaxLinesMobile = async function(value) {
        const n = Math.max(1, Math.min(10, Math.round(Number(value) || 2)));
        SettingsStore.data.taskContentWrapMaxLinesMobile = n;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    window.updateTaskRemarkWrapMaxLines = async function(value) {
        const n = Math.max(1, Math.min(10, Math.round(Number(value) || 2)));
        SettingsStore.data.taskRemarkWrapMaxLines = n;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    window.updateTaskHeadingLevel = async function(value) {
        const level = __tmNormalizeHeadingLevel(value || 'h2');
        SettingsStore.data.taskHeadingLevel = level;
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        await loadSelectedDocuments();
    };

    window.updateDocDisplayNameMode = async function(value) {
        SettingsStore.data.docDisplayNameMode = __tmNormalizeDocDisplayNameMode(value);
        __tmRefreshTaskDocDisplayNames();
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        render();
    };

    // 导航功能
    const __getPluginApp = () => globalThis.__tmRuntimeHost?.getNavigationContext?.()?.app || globalThis.__tmHost?.getApp?.() || globalThis.__taskHorizonPluginApp || globalThis.__tomatoPluginApp || null;

    const __tmGetNavigationRuntime = () => {
        const fromService = globalThis.__tmRuntimeHost?.getNavigationContext?.();
        if (fromService && typeof fromService === 'object') return fromService;
        const isDockHost = __tmIsDockHost();
        const runtimeMobileClient = __tmIsRuntimeMobileClient();
        return {
            app: __getPluginApp(),
            isDockHost,
            runtimeMobileClient,
            nativeMobileClient: __tmIsNativeMobileRuntimeClient(),
            topWin: isDockHost ? (window.parent || window.top || window) : window,
            topDoc: (isDockHost ? (window.parent || window.top || window) : window)?.document || document,
            closeAfterMobileAction(delayMs = 120) {
                if (!runtimeMobileClient) return false;
                setTimeout(() => {
                    try { window.tmClose?.(); } catch (e) {}
                }, Math.max(0, Number(delayMs) || 0));
                return true;
            },
        };
    };

    // 尝试获取全局的 API 函数
    const getOpenTabFn = () => {
        return globalThis.__tmHost?.getOpenTabFn?.() ||
               window.openTab ||
               globalThis.__taskHorizonOpenTab ||
               globalThis.__tomatoOpenTab;
    };

    const getOpenMobileFn = () => {
        return globalThis.__tmHost?.getOpenMobileFileByIdFn?.() ||
               window.openMobileFileById ||
               globalThis.__taskHorizonOpenMobileFileById ||
               globalThis.__tomatoOpenMobileFileById;
    };

    let __tmLastFocusedProtyle = null;

    const __tmRememberFocusedProtyle = (target) => {
        try {
            const protyle = target?.closest?.('.protyle');
            if (!protyle || !protyle.isConnected) return;
            const docId = String(
                protyle.querySelector?.('.protyle-title')?.getAttribute?.('data-node-id')
                || protyle.querySelector?.('.protyle-title__input')?.getAttribute?.('data-node-id')
                || protyle.querySelector?.('.protyle-background')?.getAttribute?.('data-node-id')
                || ''
            ).trim();
            if (!docId) return;
            __tmLastFocusedProtyle = protyle;
        } catch (e) {}
    };
    const __tmRememberFocusedProtyleOnPointerDown = (e) => {
        __tmRememberFocusedProtyle(e?.target);
    };
    const __tmRememberFocusedProtyleOnFocusIn = (e) => {
        __tmRememberFocusedProtyle(e?.target);
    };
    try { document.addEventListener('pointerdown', __tmRememberFocusedProtyleOnPointerDown, true); } catch (e) {}
    try { document.addEventListener('focusin', __tmRememberFocusedProtyleOnFocusIn, true); } catch (e) {}

    const __tmFindActiveProtyle = () => {
        try {
            const adapted = globalThis.__tmCompat?.findActiveProtyle?.(__tmLastFocusedProtyle);
            if (adapted) return adapted;
        } catch (e) {}
        const isVisible = (el) => {
            try { return !!el && el.offsetParent !== null; } catch (e) { return false; }
        };
        return (
            (__tmLastFocusedProtyle && isVisible(__tmLastFocusedProtyle) ? __tmLastFocusedProtyle : null) ||
            document.querySelector('.layout__wnd--active .protyle') ||
            Array.from(document.querySelectorAll('.protyle')).find(isVisible) ||
            null
        );
    };

    const __tmEscapeDataNodeIdSelector = (id) => {
        const raw = String(id || '');
        try {
            if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(raw);
        } catch (e) {}
        return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    };

    const __tmFindNativeOpenHighlightElement = (blockId) => {
        const id = String(blockId || '').trim();
        if (!id) return null;
        const escapedId = __tmEscapeDataNodeIdSelector(id);
        const selectors = [
            `.protyle-wysiwyg [data-node-id="${escapedId}"]`,
            `.protyle-title[data-node-id="${escapedId}"]`,
            `[data-node-id="${escapedId}"]`,
        ];
        const docs = [];
        const pushDoc = (doc) => {
            if (doc && typeof doc.querySelector === 'function' && !docs.includes(doc)) docs.push(doc);
        };
        try { pushDoc(__tmGetNavigationRuntime()?.topDoc); } catch (e) {}
        try { pushDoc(document); } catch (e) {}
        try {
            const active = __tmFindActiveProtyle();
            if (active instanceof HTMLElement) {
                for (const selector of selectors) {
                    const el = active.querySelector(selector);
                    if (el instanceof HTMLElement) return el;
                }
            }
        } catch (e) {}
        for (const doc of docs) {
            for (const selector of selectors) {
                try {
                    const el = doc.querySelector(selector);
                    if (el instanceof HTMLElement) return el;
                } catch (e) {}
            }
        }
        return null;
    };

    const __tmApplyNativeOpenHighlight = (blockId) => {
        const el = __tmFindNativeOpenHighlightElement(blockId);
        if (!(el instanceof HTMLElement)) return false;
        try { el.classList.remove('tm-block-highlight'); } catch (e) {}
        try { void el.offsetWidth; } catch (e) {}
        try { el.classList.add('tm-block-highlight'); } catch (e) {}
        setTimeout(() => {
            try { el.classList.remove('tm-block-highlight'); } catch (e) {}
        }, 1200);
        return true;
    };

    const __tmScheduleNativeOpenHighlight = (blockId, options = {}) => {
        if (options?.highlight === false) return;
        const id = String(blockId || '').trim();
        if (!id) return;
        let attempt = 0;
        const maxAttempts = Math.max(1, Math.min(18, Math.round(Number(options?.highlightAttempts) || 10)));
        const run = () => {
            attempt += 1;
            if (__tmApplyNativeOpenHighlight(id)) return;
            if (attempt < maxAttempts) setTimeout(run, attempt < 3 ? 180 : 320);
        };
        setTimeout(run, Math.max(0, Math.round(Number(options?.highlightDelayMs) || 260)));
    };

    window.tmOpenDocById = async function(docId) {
        const id = String(docId || '').trim();
        if (!id || id === 'all') return false;
        const nav = __tmGetNavigationRuntime();
        const topWin = nav.topWin || window;

        if (await __tmOpenSiyuanBlockNative(id)) return true;

        try {
            topWin.open(`siyuan://blocks/${id}`);
            nav.closeAfterMobileAction?.();
            return true;
        } catch (e) {}
        return false;
    };

    window.tmJumpToTask = async function(id, event) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        const taskId = String(id || '').trim();
        if (!taskId) return false;
        const jumpTask = globalThis.__tmTaskBoundary?.getTask?.(taskId) || null;
        const targetTaskId = __tmResolveRecurringInstanceSourceTaskId(taskId, jumpTask) || taskId;
        const nav = __tmGetNavigationRuntime();
        const topWin = nav.topWin || window;
        const topDoc = nav.topDoc || document;

        if (await __tmOpenSiyuanBlockNative(targetTaskId)) return true;

        try {
            const tempSpan = topDoc.createElement('span');
            tempSpan.setAttribute('data-type', 'block-ref');
            tempSpan.setAttribute('data-id', targetTaskId);
            tempSpan.style.position = 'fixed';
            tempSpan.style.top = '-9999px';
            tempSpan.style.left = '-9999px';
            tempSpan.style.opacity = '0';
            tempSpan.style.pointerEvents = 'none';
            topDoc.body.appendChild(tempSpan);

            const opts = {
                view: topWin,
                bubbles: true,
                cancelable: true,
                buttons: 1
            };
            tempSpan.dispatchEvent(new MouseEvent('mousedown', opts));
            tempSpan.dispatchEvent(new MouseEvent('mouseup', opts));
            tempSpan.dispatchEvent(new MouseEvent('click', opts));

            setTimeout(() => tempSpan.remove(), 100);
            __tmScheduleNativeOpenHighlight(targetTaskId);
            nav.closeAfterMobileAction?.();
            return true;
        } catch (e) {}

        try {
            topWin.open(`siyuan://blocks/${targetTaskId}`);
            __tmScheduleNativeOpenHighlight(targetTaskId);
            nav.closeAfterMobileAction?.();
            return true;
        } catch (e) {}
        return false;
    };

    function __tmInvalidateFilteredTaskDerivedStateCache() {
        try { state.__tmFilteredTaskDerivedStateCache = null; } catch (e) {}
        try { state.__tmTaskRowModelCacheByMode = null; } catch (e) {}
    }

    function __tmBuildFilteredTaskDerivedState(currentGroupId) {
        const filteredTasks = Array.isArray(state.filteredTasks) ? state.filteredTasks : [];
        const filteredIdSet = new Set();
        const baseOrderMap = new Map();
        const rememberFilteredTaskId = (rawId, index) => {
            const id = String(rawId || '').trim();
            if (!id) return;
            filteredIdSet.add(id);
            if (!baseOrderMap.has(id)) baseOrderMap.set(id, index);
            try {
                const resolvedId = String(__tmResolveOptimisticTaskId?.(id) || '').trim();
                if (resolvedId) {
                    filteredIdSet.add(resolvedId);
                    if (!baseOrderMap.has(resolvedId)) baseOrderMap.set(resolvedId, index);
                }
            } catch (e) {}
        };
        filteredTasks.forEach((task, index) => rememberFilteredTaskId(task?.id, index));
        const docEntriesInOrder = __tmSortDocEntriesForTabs(
            state.taskTree || [],
            currentGroupId
        );
        const docsInOrder = docEntriesInOrder.map((d) => String(d?.id || '').trim()).filter(Boolean);
        const docEntryById = new Map(
            docEntriesInOrder
                .map((doc) => [String(doc?.id || '').trim(), doc])
                .filter(([id]) => !!id)
        );
        const filteredTasksByDoc = new Map();
        filteredTasks.forEach((task) => {
            const docId = String(task?.root_id || task?.docId || '').trim();
            if (!docId) return;
            let list = filteredTasksByDoc.get(docId);
            if (!Array.isArray(list)) {
                list = [];
                filteredTasksByDoc.set(docId, list);
            }
            list.push(task);
        });
        const rootTasks = filteredTasks.filter(t => {
            const parentTaskId = String(t?.parentTaskId || t?.parent_task_id || '').trim();
            if (!parentTaskId) return true;
            let resolvedParentTaskId = parentTaskId;
            try {
                resolvedParentTaskId = String(__tmResolveOptimisticTaskId?.(parentTaskId) || parentTaskId).trim() || parentTaskId;
            } catch (e) {}
            return !filteredIdSet.has(parentTaskId) && !filteredIdSet.has(resolvedParentTaskId);
        });
        const docRootTasksByDoc = new Map();
        rootTasks.forEach((task) => {
            const docId = String(task?.root_id || task?.docId || '').trim();
            if (!docId) return;
            let list = docRootTasksByDoc.get(docId);
            if (!Array.isArray(list)) {
                list = [];
                docRootTasksByDoc.set(docId, list);
            }
            list.push(task);
        });
        const docRankForUngroup = new Map(docsInOrder.map((id, idx) => [id, idx]));
        return {
            filteredIdSet,
            baseOrderMap,
            docsInOrder,
            docEntryById,
            filteredTasksByDoc,
            rootTasks,
            docRootTasksByDoc,
            docRankForUngroup,
        };
    }

    function __tmGetFilteredTaskDerivedState() {
        const filteredTasksRef = Array.isArray(state.filteredTasks) ? state.filteredTasks : null;
        const taskTreeRef = Array.isArray(state.taskTree) ? state.taskTree : null;
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const docTabSortMode = __tmGetDocTabSortMode();
        const pinnedDocIdsKey = __tmGetDocPinnedIdsForGroup(currentGroupId)
            .map((id) => String(id || '').trim())
            .filter(Boolean)
            .join(',');
        const cache = state.__tmFilteredTaskDerivedStateCache;
        if (cache
            && cache.filteredTasksRef === filteredTasksRef
            && cache.taskTreeRef === taskTreeRef
            && cache.currentGroupId === currentGroupId
            && cache.docTabSortMode === docTabSortMode
            && cache.pinnedDocIdsKey === pinnedDocIdsKey) {
            return cache.value;
        }
        const value = __tmBuildFilteredTaskDerivedState(currentGroupId);
        state.__tmFilteredTaskDerivedStateCache = {
            filteredTasksRef,
            taskTreeRef,
            currentGroupId,
            docTabSortMode,
            pinnedDocIdsKey,
            value,
        };
        return value;
    }

    function __tmGetProjectedOrderedTaskChildren(taskLike, options = {}) {
        const task = taskLike && typeof taskLike === 'object' ? taskLike : null;
        const structuralChildren = Array.isArray(task?.children) ? task.children : [];
        const taskId = String(task?.id || '').trim();
        if (!taskId) return structuralChildren;
        try {
            const projectedChildren = globalThis.__tmTaskStore?.listProjectedDirectChildren?.(taskId, {
                scanFlat: options?.scanFlat === true,
            });
            // An empty projected list is authoritative too: it can mean that
            // every child is currently hidden by a pending/committed delete.
            // Falling back to the stale parent.children resurrects deleted rows.
            if (Array.isArray(projectedChildren)) {
                return projectedChildren;
            }
        } catch (e) {}
        return structuralChildren;
    }

    function __tmIsTaskDoneForTailGroup(task) {
        try {
            return typeof __tmIsTaskClosedForDisplay === 'function'
                ? __tmIsTaskClosedForDisplay(task)
                : !!(task && task.done);
        } catch (e) {
            return !!(task && task.done);
        }
    }

    function __tmGetArchivedDocIdsForAllTabCompletedTailGroup() {
        if (state.docTabsArchiveMode === true) return new Set();
        const activeDocId = String(state.activeDocId || 'all').trim() || 'all';
        const isAggregateTab = activeDocId === 'all'
            || (typeof __tmIsDocTabCustomGroupActiveId === 'function' && __tmIsDocTabCustomGroupActiveId(activeDocId));
        if (!isAggregateTab) return new Set();
        const currentGroupId = String(SettingsStore?.data?.currentGroupId || 'all').trim() || 'all';
        const ids = new Set();
        // Manual archive state is authoritative even while a document's task tree is being hydrated.
        try {
            const manuallyArchivedIds = typeof __tmGetManualArchivedDocIdsForGroup === 'function'
                ? __tmGetManualArchivedDocIdsForGroup(currentGroupId)
                : [];
            (Array.isArray(manuallyArchivedIds) ? manuallyArchivedIds : []).forEach((docId) => {
                const id = String(docId || '').trim();
                if (id) ids.add(id);
            });
        } catch (e) {}
        const docStateCache = new Map();
        (Array.isArray(state.taskTree) ? state.taskTree : []).forEach((doc) => {
            const docId = String(doc?.id || '').trim();
            if (!docId) return;
            if (__tmDocShouldShowInDocTabs(doc, {
                archiveMode: true,
                groupId: currentGroupId,
                docStateCache,
            })) ids.add(docId);
        });
        return ids;
    }

    function __tmShouldSeparateCompletedRootGroup() {
        return SettingsStore?.data?.completedTasksInlineInGroups !== true;
    }

    function __tmSplitTasksByDoneState(tasks, options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const active = [];
        const done = [];
        const separateCompletedRootGroup = opts.forceSeparateCompletedRootGroup === true
            || __tmShouldSeparateCompletedRootGroup();
        const archivedDocIds = __tmGetArchivedDocIdsForAllTabCompletedTailGroup();
        (Array.isArray(tasks) ? tasks : []).forEach((task) => {
            if (__tmIsTaskDoneForTailGroup(task)) {
                const docId = String(task?.root_id || task?.docId || '').trim();
                if (docId && archivedDocIds.has(docId)) return;
                if (!separateCompletedRootGroup) {
                    active.push(task);
                    return;
                }
                if (!__tmShouldShowTaskInCompletedRootGroup(task)) return;
                done.push(task);
            }
            else {
                active.push(task);
            }
        });
        return { active, done };
    }

    function __tmGetTaskDoneSortTs(task) {
        const raw = __tmResolveTaskCompletedAtRaw(task);
        if (!raw) return 0;
        const ts = __tmParseTimeToTs(raw);
        return Number.isFinite(ts) && ts > 0 ? ts : 0;
    }

    function __tmCompareCompletedTasksRecentFirst(a, b, fallbackCompareFn = null) {
        const diff = __tmGetTaskDoneSortTs(b) - __tmGetTaskDoneSortTs(a);
        if (diff !== 0) return diff;
        return typeof fallbackCompareFn === 'function' ? fallbackCompareFn(a, b) : 0;
    }

    function __tmShouldShowTaskInCompletedRootGroup(task) {
        if (SettingsStore?.data?.completedTasksTodayOnly !== true) return true;
        try {
            return typeof __tmIsTaskCompletedToday === 'function'
                ? __tmIsTaskCompletedToday(task)
                : false;
        } catch (e) {
            return false;
        }
    }

    function __tmBuildCompletedTaskGroups(tasks, options = {}) {
        const parentKey = String(options.parentKey || __tmBuildCompletedRootGroupKey());
        const compare = (a, b) => __tmCompareCompletedTasksRecentFirst(a, b, options.fallbackCompare);
        const source = (Array.isArray(tasks) ? tasks : []).slice().sort(compare);
        const makeGroup = (kind, identity, label, items, depth, extra = {}) => ({
            kind, label, depth, items, count: items.length,
            key: `completed_tasks_subgroup::${parentKey}::${identity}`,
            ...extra,
        });
        // “全部”按标题汇总时，已完成任务（含循环历史）沿用同一标题规则，折叠状态仍独立。
        const groupByHeadingName = options.groupByHeadingName ?? (state.groupByHeadingName && __tmIsHeadingMergeTab());
        if (groupByHeadingName) {
            return __tmBuildDocHeadingNameBuckets(source).map(({ key, label, items, headingLevel }) =>
                makeGroup('done-h2', key, label, items, 1, { headingLevel }));
        }
        if (__tmNormalizeCompletedTasksGroupBy(SettingsStore?.data?.completedTasksGroupBy) === 'date') {
            const byDate = new Map();
            source.forEach((task) => {
                const date = __tmGetTaskCompletedAtDateKey(task) || '';
                if (!byDate.has(date)) byDate.set(date, []);
                byDate.get(date).push(task);
            });
            const today = __tmNormalizeDateOnly(new Date());
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayKey = __tmNormalizeDateOnly(yesterday);
            return Array.from(byDate.keys()).sort((a, b) => {
                if (!a || !b) return a === b ? 0 : (a ? -1 : 1);
                return b.localeCompare(a);
            }).map((date) => makeGroup('done-date', `date:${date || 'unknown'}`,
                !date ? __tmT("settings.noCompletionDate") : (date === today ? __tmT("common.today") : (date === yesterdayKey ? __tmT("task.yesterday") : date)), byDate.get(date), 1));
        }
        const activeDocId = String(state.activeDocId || 'all').trim();
        const aggregate = options.aggregate ?? (activeDocId === 'all'
            || (typeof __tmIsDocTabCustomGroupActiveId === 'function' && __tmIsDocTabCustomGroupActiveId(activeDocId)));
        const byDoc = new Map();
        source.forEach((task) => {
            const docId = String(task?.root_id || task?.docId || '').trim() || '__unknown__';
            if (!byDoc.has(docId)) byDoc.set(docId, []);
            byDoc.get(docId).push(task);
        });
        const docs = options.docs || (typeof __tmSortDocEntriesForTabs === 'function'
            ? __tmSortDocEntriesForTabs(state.taskTree || [], SettingsStore.data.currentGroupId || 'all')
            : state.taskTree || []);
        const docOrder = new Map(docs.map((doc, index) => [String(doc.id), index]));
        const docNames = new Map([...(state.allDocuments || []), ...docs].map((doc) => [String(doc.id), doc.name]));
        const headingLevel = __tmNormalizeHeadingLevel(SettingsStore.data.taskHeadingLevel || 'h2');
        const headingLabels = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
        const noHeadingLabel = __tmT("calendar.no", { value1: headingLabels[headingLevel] || __tmT("calendar.title") });
        return Array.from(byDoc.keys()).sort((a, b) => (docOrder.get(a) ?? Infinity) - (docOrder.get(b) ?? Infinity)
            || a.localeCompare(b)).flatMap((docId) => {
            const docItems = byDoc.get(docId);
            const byHeading = new Map();
            docItems.forEach((task) => {
                const bucket = __tmGetDocHeadingBucket(task, noHeadingLabel);
                if (!byHeading.has(bucket.key)) byHeading.set(bucket.key, []);
                byHeading.get(bucket.key).push(task);
            });
            const groups = __tmBuildDocHeadingBuckets(docItems, noHeadingLabel).map((bucket) =>
                makeGroup('done-h2', `title:${encodeURIComponent(docId)}:${encodeURIComponent(bucket.key)}`,
                    bucket.label, byHeading.get(bucket.key) || [], aggregate ? 2 : 1,
                    { docId, headingId: bucket.id, headingLevel }));
            if (!aggregate) return groups;
            const label = docNames.get(docId) || docItems[0]?.docName || __tmT("task.unknownDocument");
            return [makeGroup('done-doc', `title:${encodeURIComponent(docId)}`, label, docItems, 1, { docId, groups })];
        });
    }

    function __tmBuildTaskRowModelCacheMeta() {
        const settings = SettingsStore?.data || {};
        const setSignature = (value) => value instanceof Set
            ? Array.from(value).map((item) => String(item || '').trim()).filter(Boolean).sort().join(',')
            : '';
        const activeRule = Array.isArray(state.filterRules)
            ? state.filterRules.find((rule) => String(rule?.id || '').trim() === String(state.currentRule || '').trim())
            : null;
        let quadrantSignature = '';
        try { quadrantSignature = JSON.stringify(settings.quadrantConfig || {}); } catch (e) {}
        return {
            filteredTasksRef: Array.isArray(state.filteredTasks) ? state.filteredTasks : null,
            taskTreeRef: Array.isArray(state.taskTree) ? state.taskTree : null,
            taskDocHeadingGroupTasksRef: Array.isArray(state.taskDocHeadingGroupTasks) ? state.taskDocHeadingGroupTasks : null,
            filterRulesRef: Array.isArray(state.filterRules) ? state.filterRules : null,
            taskStoreRevision: Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0,
            viewMode: String(state.viewMode || '').trim(),
            activeDocId: String(state.activeDocId || 'all').trim() || 'all',
            currentGroupId: String(settings.currentGroupId || 'all').trim() || 'all',
            currentRule: String(state.currentRule || '').trim(),
            searchKeyword: String(state.searchKeyword || '').trim(),
            searchFields: __tmGetTaskSearchFields().join(','),
            listRenderSignature: String(state.listRenderSignature || '').trim(),
            activeRuleSignature: activeRule ? (() => {
                try { return JSON.stringify(activeRule); } catch (e) { return String(activeRule?.id || ''); }
            })() : '',
            groupByDocName: !!state.groupByDocName,
            groupByHeadingName: !!state.groupByHeadingName,
            groupByTaskName: !!state.groupByTaskName,
            groupByTime: !!state.groupByTime,
            quadrantEnabled: !!state.quadrantEnabled,
            showCompletedTasks: !!state.showCompletedTasks,
            docTabsArchiveMode: state.docTabsArchiveMode === true,
            calendarSidebarChecklistRender: state.__tmCalendarSidebarChecklistRender === true,
            calendarSidebarChecklistMounted: (() => {
                try {
                    return typeof __tmHasCalendarSidebarChecklist === 'function'
                        && __tmHasCalendarSidebarChecklist(state.modal);
                } catch (e) {
                    return false;
                }
            })(),
            isDark: !!__tmIsDarkMode(),
            collapsedTaskIds: setSignature(state.collapsedTaskIds),
            collapsedGroups: setSignature(state.collapsedGroups),
            expandedCompletedGroups: setSignature(state.expandedCompletedGroups),
            todayKey: (() => {
                const now = new Date();
                return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
            })(),
            settingsSignature: [
                settings.completedTasksInlineInGroups === true ? 1 : 0,
                settings.completedTasksTodayOnly === true ? 1 : 0,
                __tmNormalizeCompletedTasksGroupBy(settings.completedTasksGroupBy),
                settings.docH2SubgroupEnabled !== false ? 1 : 0,
                settings.groupSortByBestSubtaskTimeInTimeQuadrant === true ? 1 : 0,
                settings.pinTasksWithinGroups === true ? 1 : 0,
                settings.timelineForceSortByCompletionNearToday === true ? 1 : 0,
                settings.alwaysShowTaskDocHeadingGroups === true ? 1 : 0,
                settings.showTasklessDocHeadingGroups === true ? 1 : 0,
                settings.showTasklessDocHeadingGroups === true
                    ? `${Number(state.kanbanDocHeadingsLoadedAt) || 0}:${String(state.kanbanDocHeadingsLevel || '')}`
                    : '',
                settings.taskHeadingLevel || 'h2',
                String(settings.timeGroupBaseColorLight || ''),
                String(settings.timeGroupBaseColorDark || ''),
                String(settings.timeGroupOverdueColorLight || ''),
                String(settings.timeGroupOverdueColorDark || ''),
                (() => {
                    try { return JSON.stringify(settings.customStatusOptions || []); } catch (e) { return ''; }
                })(),
                quadrantSignature,
            ].join('|'),
        };
    }

    function __tmTaskRowModelCacheMatches(cache, meta) {
        if (!cache || !meta || !Array.isArray(cache.rows)) return false;
        const keys = [
            'filteredTasksRef', 'taskTreeRef', 'taskDocHeadingGroupTasksRef', 'filterRulesRef', 'taskStoreRevision', 'viewMode',
            'activeDocId', 'currentGroupId', 'currentRule', 'searchKeyword', 'searchFields', 'listRenderSignature', 'activeRuleSignature', 'groupByDocName', 'groupByHeadingName',
            'groupByTaskName', 'groupByTime', 'quadrantEnabled', 'showCompletedTasks',
            'docTabsArchiveMode', 'calendarSidebarChecklistRender', 'calendarSidebarChecklistMounted', 'isDark', 'collapsedTaskIds', 'collapsedGroups',
            'expandedCompletedGroups', 'todayKey', 'settingsSignature',
        ];
        return keys.every((key) => cache[key] === meta[key]);
    }

    function __tmRememberTaskRowModelCache(rows, meta) {
        const value = Array.isArray(rows) ? rows : [];
        try {
            const store = state.__tmTaskRowModelCacheByMode instanceof Map
                ? state.__tmTaskRowModelCacheByMode
                : new Map();
            state.__tmTaskRowModelCacheByMode = store;
            store.delete(meta.viewMode);
            store.set(meta.viewMode, { ...meta, rows: value });
            while (store.size > 4) store.delete(store.keys().next().value);
        } catch (e) {}
        return value;
    }

    function __tmBuildTaskRowModel(options = {}) {
        const rowModelOptions = options && typeof options === 'object' ? options : {};
        const maxTaskRows = Number.isFinite(Number(rowModelOptions.maxTaskRows))
            ? Math.max(1, Math.round(Number(rowModelOptions.maxTaskRows)))
            : Number.POSITIVE_INFINITY;
        const cacheMeta = __tmBuildTaskRowModelCacheMeta();
        const cacheableMode = ['list', 'checklist', 'timeline'].includes(cacheMeta.viewMode);
        const cacheStore = cacheableMode && state.__tmTaskRowModelCacheByMode instanceof Map
            ? state.__tmTaskRowModelCacheByMode
            : null;
        const cached = cacheStore?.get(cacheMeta.viewMode);
        if (maxTaskRows === Number.POSITIVE_INFINITY && __tmTaskRowModelCacheMatches(cached, cacheMeta)) return cached.rows;
        const alwaysVisibleHeadingTasks = __tmGetAlwaysVisibleTaskDocHeadingTasks();
        if ((!Array.isArray(state.filteredTasks) || state.filteredTasks.length === 0) && alwaysVisibleHeadingTasks.length === 0 && !state.quadrantEnabled) {
            return cacheableMode ? __tmRememberTaskRowModelCache([], cacheMeta) : [];
        }

        const isDark = __tmIsDarkMode();
        const timeBaseColor = isDark
            ? __tmNormalizeHexColor(SettingsStore.data.timeGroupBaseColorDark, '#6ba5ff')
            : __tmNormalizeHexColor(SettingsStore.data.timeGroupBaseColorLight, '#1a73e8');
        const timeOverdueColor = isDark
            ? __tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorDark, '#ff6b6b')
            : __tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorLight, '#d93025');
        const __tmGetTimeGroupLabelColor = (groupInfo) => {
            const key = String(groupInfo?.key || '');
            const sortValue = Number(groupInfo?.sortValue);
            if (key === 'pending' || !Number.isFinite(sortValue)) return 'var(--tm-secondary-text)';
            if (sortValue < 0) return timeOverdueColor || 'var(--tm-danger-color)';
            const minA = isDark ? 0.52 : 0.42;
            const step = isDark ? 0.085 : 0.11;
            const alpha = __tmClamp(1 - sortValue * step, minA, 1);
            return __tmWithAlpha(timeBaseColor || 'var(--tm-primary-color)', alpha);
        };

        const rows = [];
        let builtTaskRows = 0;
        const hasTaskBudget = () => builtTaskRows < maxTaskRows;

        const derived = __tmGetFilteredTaskDerivedState();
        const filteredIdSet = derived.filteredIdSet;
        let orderMap = new Map(derived.baseOrderMap);
        const docsInOrder = derived.docsInOrder;
        const docEntryById = derived.docEntryById;
        const filteredTasksByDoc = derived.filteredTasksByDoc;
        if (state.viewMode === 'timeline' && SettingsStore.data.timelineForceSortByCompletionNearToday) {
            const now = new Date();
            const todayTs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0).getTime();
            const docRankMap = new Map();
            docsInOrder.forEach((did, idx) => docRankMap.set(did, idx));

            const h2BucketRank = new Map();
            docsInOrder.forEach((did) => {
                const seen = new Set();
                let rank = 0;
                const pushByTask = (task) => {
                    const bucket = __tmGetDocHeadingBucket(task, __tmT("task.untitled"));
                    const key = `${did}::${String(bucket?.key || 'label:__none__')}`;
                    if (seen.has(key)) return;
                    seen.add(key);
                    const rk = Number(task?.h2Rank);
                    if (Number.isFinite(rk)) {
                        h2BucketRank.set(key, rk);
                    } else {
                        h2BucketRank.set(key, rank++);
                    }
                };
                (filteredTasksByDoc.get(did) || [])
                    .slice()
                    .sort(__tmCompareTasksByDocFlow)
                    .forEach(pushByTask);
            });
            const timeInfoMemo = new Map();
            const items = state.filteredTasks.map((t, i) => {
                const docId = String(t?.root_id || t?.docId || '').trim();
                const bucket = __tmGetDocHeadingBucket(t, __tmT("task.untitled"));
                const h2Key = `${docId}::${String(bucket?.key || 'label:__none__')}`;
                const preferChildTime = !!(SettingsStore.data.groupSortByBestSubtaskTimeInTimeQuadrant && (state.groupByTime || state.quadrantEnabled));
                const info = preferChildTime || __tmIsCheckinTask(t)
                    ? __tmGetTaskTimePriorityInfo(t, { memo: timeInfoMemo, useBestSubtaskTime: preferChildTime })
                    : { ts: __tmParseTimeToTs(t?.completionTime), diffDays: Infinity, hasDate: false };
                const ts = Number(info?.ts || 0);
                // 计算任务日期距离今天的天数（正数表示未来，负数表示过去，0表示今天）
                const daysDiff = ts ? Math.round((ts - todayTs) / (1000 * 60 * 60 * 24)) : Infinity;
                // 排序：今天之前的按倒序（越早过期的越靠前），今天及之后的按正序（越晚完成的越靠后）
                const sortKey = Number.isFinite(daysDiff) ? daysDiff : (daysDiff < 0 ? -Infinity : Infinity);
                const docRank = Number(docRankMap.has(docId) ? docRankMap.get(docId) : 999999);
                const h2Rank = Number(h2BucketRank.get(h2Key) ?? 999999);
                return { id: String(t?.id || ''), docRank, h2Rank, daysDiff, sortKey, ts, i };
            }).filter(x => x.id);
            items.sort((a, b) => (a.docRank - b.docRank) || (a.h2Rank - b.h2Rank) || (a.sortKey - b.sortKey) || (a.ts - b.ts) || (a.i - b.i));
            orderMap = new Map(items.map((x, idx) => [x.id, idx]));
        }
        const getTaskOrder = (taskId) => orderMap.get(taskId) ?? Infinity;
        const timePriorityMemo = new Map();
        const getTimePriorityInfo = (task) => __tmGetTaskTimePriorityInfo(task, { memo: timePriorityMemo });
        const compareByTimePriority = (a, b) => {
            const ai = getTimePriorityInfo(a);
            const bi = getTimePriorityInfo(b);
            const ad = Number(ai?.diffDays);
            const bd = Number(bi?.diffDays);
            const aBucket = Number.isFinite(ad) ? (ad < 0 ? 0 : 1) : 2;
            const bBucket = Number.isFinite(bd) ? (bd < 0 ? 0 : 1) : 2;
            if (aBucket !== bBucket) return aBucket - bBucket;
            const aRank = Number.isFinite(ad) ? ad : Infinity;
            const bRank = Number.isFinite(bd) ? bd : Infinity;
            if (aRank !== bRank) return aRank - bRank;
            const ats = Number(ai?.ts || 0);
            const bts = Number(bi?.ts || 0);
            if (ats !== bts) return ats - bts;
            return getTaskOrder(String(a?.id || '')) - getTaskOrder(String(b?.id || ''));
        };
        const rowModelSortContext = __tmBuildRuleSortContext();
        const activeSortRuleForRowModel = rowModelSortContext.rule;
        const hasExplicitSortForRowModel = rowModelSortContext.hasExplicitSort;
        const showCustomOrderAllTabSiblingDropGaps = (() => {
            try {
                const activeDocId = String(state.activeDocId || 'all').trim() || 'all';
                return activeDocId === 'all'
                    && typeof __tmRuleUsesCustomOrderSort === 'function'
                    && __tmRuleUsesCustomOrderSort(activeSortRuleForRowModel)
                    && typeof __tmCanReorderTasksBeforeAfter === 'function'
                    && __tmCanReorderTasksBeforeAfter(activeSortRuleForRowModel);
            } catch (e) {
                return false;
            }
        })();
        const ruleSortRuntimeForRowModel = rowModelSortContext.runtime;
        const sortRowModelGroupItems = (items, fallbackCompare = null) => {
            const list = Array.isArray(items) ? items : [];
            if (list.length <= 1) return list;
            if (hasExplicitSortForRowModel) {
                const sorted = RuleManager.applyRuleSort(list, activeSortRuleForRowModel, ruleSortRuntimeForRowModel);
                list.splice(0, list.length, ...sorted);
                return list;
            }
            if (pinWithinGroups) return __tmSortPinnedTasksFirst(list, fallbackCompare);
            if (typeof fallbackCompare === 'function') list.sort(fallbackCompare);
            return list;
        };
        const buildTimeGroupLabelHtml = (label, diffDays) => {
            const safeLabel = esc(String(label || '').trim());
            const days = Number(diffDays);
            if (!Number.isFinite(days) || days < 0 || days > 15) return safeLabel;
            const target = new Date();
            target.setHours(12, 0, 0, 0);
            target.setDate(target.getDate() + days);
            const weekday = __tmGetTaskRepeatWeekdayLabel(target);
            return `<span class="tm-time-group-label-wrap"><span class="tm-time-group-label-text">${safeLabel}</span><span class="tm-time-group-weekday-chip">${esc(weekday)}</span></span>`;
        };

        const rootTasks = derived.rootTasks;
        const docRootTasksByDoc = derived.docRootTasksByDoc;
        const hasFilteredTaskId = (taskId) => {
            const id = String(taskId || '').trim();
            if (!id) return false;
            if (filteredIdSet.has(id)) return true;
            try {
                const resolvedId = String(__tmResolveOptimisticTaskId?.(id) || '').trim();
                if (resolvedId && filteredIdSet.has(resolvedId)) return true;
            } catch (e) {}
            return false;
        };
        const isUngroupForRowModel = !state.groupByDocName && !state.groupByTaskName && !state.groupByTime && !state.quadrantEnabled;
        const isCalendarSidebarChecklistRender = state.__tmCalendarSidebarChecklistRender === true
            || (typeof __tmHasCalendarSidebarChecklist === 'function' && __tmHasCalendarSidebarChecklist(state.modal));
        const isChecklistLikeRowModel = state.viewMode === 'list' || state.viewMode === 'checklist' || isCalendarSidebarChecklistRender;
        const pinWithinGroups = !!SettingsStore.data.pinTasksWithinGroups
            && !isUngroupForRowModel
            && isChecklistLikeRowModel;
        const timelineKeepH2Order = (state.viewMode === 'timeline')
            && !!state.groupByDocName
            && (SettingsStore.data.docH2SubgroupEnabled !== false);
        const rootSplit = __tmSplitTasksByDoneState(rootTasks);
        const activeRoots = rootSplit.active;
        const completedRoots = rootSplit.done;
        const keepPinnedInGroups = timelineKeepH2Order || pinWithinGroups;
        const pinnedRoots = keepPinnedInGroups ? [] : activeRoots.filter(t => t.pinned);
        const normalRoots = keepPinnedInGroups ? activeRoots.slice() : activeRoots.filter(t => !t.pinned);

        const emitTask = (task, depth, hasChildren, collapsed, inCompletedRootGroup = false, treeContext = {}) => {
            if (!hasTaskBudget()) return false;
            rows.push({
                type: 'task',
                id: String(task?.id || ''),
                depth: Math.max(0, Number(depth) || 0),
                hasChildren: !!hasChildren,
                collapsed: !!collapsed,
                inCompletedRootGroup: inCompletedRootGroup === true,
                ...(state.viewMode === 'timeline' ? { treeContext } : {}),
            });
            builtTaskRows += 1;
            return true;
        };

        const emitSiblingDropGap = (task, depth, kind) => {
            if (!showCustomOrderAllTabSiblingDropGaps) return;
            const taskId = String(task?.id || '').trim();
            const dropKind = String(kind || '').trim();
            if (!taskId || (dropKind !== 'before' && dropKind !== 'after')) return;
            rows.push({
                type: 'drop-gap',
                id: `drop-gap:${taskId}:${dropKind}`,
                targetTaskId: taskId,
                depth: Math.max(0, Number(depth) || 0),
                kind: dropKind,
            });
        };

        const emitChildDropGap = (task, depth) => {
            const taskId = String(task?.id || '').trim();
            if (!taskId) return;
            rows.push({
                type: 'drop-gap',
                id: `drop-gap:${taskId}:child`,
                targetTaskId: taskId,
                depth: Math.max(0, Number(depth) || 0),
                kind: 'child',
            });
        };

        const walkTaskList = (tasks, depth, inheritedHideCompleted = false, inCompletedRootGroup = false, ancestorContinuations = []) => {
            const list = Array.isArray(tasks) ? tasks : [];
            for (let index = 0; index < list.length && hasTaskBudget(); index += 1) {
                const task = list[index];
                emitSiblingDropGap(task, depth, 'before');
                walkTaskTree(task, depth, inheritedHideCompleted, inCompletedRootGroup, {
                    isLastSibling: index === list.length - 1,
                    ancestorContinuations,
                });
                if (index === list.length - 1) emitSiblingDropGap(task, depth, 'after');
            }
        };

        const walkTaskTree = (task, depth, inheritedHideCompleted = false, inCompletedRootGroup = false, treeContext = {}) => {
            const hideCompletedDescendants = __tmResolveHideCompletedDescendantsFlag(task, inheritedHideCompleted);
            const childTasks = __tmGetProjectedOrderedTaskChildren(task)
                .filter((c) => hasFilteredTaskId(c?.id) && __tmShouldKeepChildTaskVisible(task, c, inheritedHideCompleted));
            childTasks.sort((a, b) => getTaskOrder(a.id) - getTaskOrder(b.id));
            const hasChildren = childTasks.length > 0;
            const collapsed = state.collapsedTaskIds.has(String(task.id));
            const showChildren = hasChildren;
            if (!emitTask(task, depth, showChildren, collapsed, inCompletedRootGroup, treeContext)) return;
            if (showChildren && !collapsed && hasTaskBudget()) {
                emitChildDropGap(task, depth + 1);
                const ancestorContinuations = depth > 0
                    ? [...(treeContext.ancestorContinuations || []), treeContext.isLastSibling === false]
                    : [];
                walkTaskList(childTasks, depth + 1, hideCompletedDescendants, inCompletedRootGroup, ancestorContinuations);
            }
        };

        const appendCompletedSubgroups = (groups) => {
            groups.forEach((group) => {
                if (!hasTaskBudget()) return;
                const collapsed = state.collapsedGroups?.has(group.key) === true;
                rows.push({
                    type: 'group', ...group, items: undefined, groups: undefined,
                    groupDepth: group.depth, collapsed, inCompletedRootGroup: true,
                });
                if (collapsed) return;
                if (group.groups) appendCompletedSubgroups(group.groups);
                else walkTaskList(group.items, 0, false, true);
            });
        };
        const appendCompletedRootGroup = () => {
            if (!completedRoots.length) return;
            completedRoots.sort((a, b) => __tmCompareCompletedTasksRecentFirst(a, b, (x, y) => getTaskOrder(x.id) - getTaskOrder(y.id)));
            const doneGroupKey = __tmBuildCompletedRootGroupKey();
            const doneCollapsed = __tmIsCompletedRootGroupCollapsed(doneGroupKey);
            rows.push({
                type: 'group',
                kind: 'done',
                key: doneGroupKey,
                label: __tmT("calendar.completedTasks"),
                count: completedRoots.length,
                durationSum: __tmCalcGroupDurationText(completedRoots),
                collapsed: !!doneCollapsed,
            });
            if (doneCollapsed) return;
            appendCompletedSubgroups(__tmBuildCompletedTaskGroups(completedRoots, {
                parentKey: doneGroupKey,
                fallbackCompare: (a, b) => getTaskOrder(a.id) - getTaskOrder(b.id),
            }));
        };

        if (pinnedRoots.length > 0) {
            const pinnedGroupKey = 'pinned_root_tasks';
            const pinnedCollapsed = state.collapsedGroups?.has(pinnedGroupKey);
            const pinnedDurationSum = __tmCalcGroupDurationText(pinnedRoots);
            rows.push({
                type: 'group',
                kind: 'pinned',
                key: pinnedGroupKey,
                label: __tmT("kernel.pin"),
                count: pinnedRoots.length,
                durationSum: pinnedDurationSum,
                collapsed: !!pinnedCollapsed,
            });
            if (!pinnedCollapsed) {
                walkTaskList(pinnedRoots, 0);
            }
        }

        if (isUngroupForRowModel && pinnedRoots.length > 0 && normalRoots.length > 0) {
            const normalGroupKey = 'normal_root_tasks';
            const normalCollapsed = state.collapsedGroups?.has(normalGroupKey);
            rows.push({
                type: 'group',
                kind: 'normal',
                key: normalGroupKey,
                label: __tmT("ai.normal"),
                count: normalRoots.length,
                collapsed: !!normalCollapsed,
            });
            if (!normalCollapsed) {
                walkTaskList(normalRoots, 0);
            }
            appendCompletedRootGroup();
            rows.__tmTotalTaskCount = Array.isArray(state.filteredTasks) ? state.filteredTasks.length : builtTaskRows;
            rows.__tmHasMoreTaskRows = builtTaskRows < rows.__tmTotalTaskCount;
            return maxTaskRows === Number.POSITIVE_INFINITY && cacheableMode ? __tmRememberTaskRowModelCache(rows, cacheMeta) : rows;
        }

        if (state.quadrantEnabled) {
            const quadrantRules = (SettingsStore.data.quadrantConfig && SettingsStore.data.quadrantConfig.rules) || [];

            const quadrantGroups = {};
            quadrantRules.forEach(rule => {
                quadrantGroups[rule.id] = { ...rule, items: [] };
            });
            const quadrantOrder = ['urgent-important', 'not-urgent-important', 'urgent-not-important', 'not-urgent-not-important'];

            normalRoots.forEach(task => {
                const matchedRule = __tmResolveQuadrantRule(task);
                if (matchedRule && quadrantGroups[matchedRule.id]) {
                    quadrantGroups[matchedRule.id].items.push(task);
                }
            });

            const calculateDuration = (items) => {
                return __tmCalcGroupDurationText(items);
            };

            quadrantOrder.forEach((quadrantId) => {
                const group = quadrantGroups[quadrantId];
                if (!group || !Array.isArray(group.items)) return;
                const groupKey = `quadrant_${quadrantId}`;
                const isCollapsed = state.collapsedGroups?.has(groupKey);
                rows.push({
                    type: 'group',
                    kind: 'quadrant',
                    key: groupKey,
                    label: globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', group),
                    color: String(group.color || ''),
                    count: group.items.length,
                    durationSum: calculateDuration(group.items),
                    collapsed: !!isCollapsed,
                });
                if (!isCollapsed) {
                    const prefer = !!SettingsStore.data.groupSortByBestSubtaskTimeInTimeQuadrant;
                    sortRowModelGroupItems(group.items, prefer ? compareByTimePriority : null);
                    walkTaskList(group.items, 0);
                }
            });
            appendCompletedRootGroup();
            rows.__tmTotalTaskCount = Array.isArray(state.filteredTasks) ? state.filteredTasks.length : builtTaskRows;
            rows.__tmHasMoreTaskRows = builtTaskRows < rows.__tmTotalTaskCount;
            return maxTaskRows === Number.POSITIVE_INFINITY && cacheableMode ? __tmRememberTaskRowModelCache(rows, cacheMeta) : rows;
        }

        if (state.groupByHeadingName && __tmIsHeadingMergeTab()) {
            const labelColor = __tmGetHeadingSubgroupLabelColor('var(--tm-group-doc-label-color)', isDark);
            for (const { key, label, headingLevel, items } of __tmBuildDocHeadingNameBuckets(normalRoots, alwaysVisibleHeadingTasks)) {
                const collapsed = !!state.collapsedGroups?.has(key);
                rows.push({ type: 'group', kind: 'heading-name', key, label, headingLevel, labelColor, count: items.length, collapsed });
                if (!collapsed) walkTaskList(sortRowModelGroupItems(items), 0);
            }
            appendCompletedRootGroup();
            rows.__tmTotalTaskCount = Array.isArray(state.filteredTasks) ? state.filteredTasks.length : builtTaskRows;
            rows.__tmHasMoreTaskRows = builtTaskRows < rows.__tmTotalTaskCount;
            return maxTaskRows === Number.POSITIVE_INFINITY && cacheableMode ? __tmRememberTaskRowModelCache(rows, cacheMeta) : rows;
        }

        if (state.groupByDocName) {
            const enableDocH2Subgroup = SettingsStore.data.docH2SubgroupEnabled !== false;
            const headingLevel = __tmNormalizeHeadingLevel(SettingsStore.data.taskHeadingLevel || 'h2');
            const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
            const noHeadingLabel = __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") });
            docsInOrder.forEach(docId => {
                const docEntry = docEntryById.get(String(docId || '').trim());
                if (!docEntry) return;
                const alwaysVisibleDocHeadingTasks = __tmGetAlwaysVisibleTaskDocHeadingTasks(docId);
                const docRootTasks = docRootTasksByDoc.get(String(docId || '').trim()) || [];
                const docNormal = keepPinnedInGroups ? docRootTasks.slice() : docRootTasks.filter(t => !t.pinned);
                const activeDocRootTasks = __tmShouldSeparateCompletedRootGroup()
                    ? docNormal.filter((task) => !__tmIsTaskDoneForTailGroup(task))
                    : docNormal.slice();
                if (activeDocRootTasks.length === 0 && alwaysVisibleDocHeadingTasks.length === 0) return;
                const docTasks = activeDocRootTasks;
                const renderDocTasks = sortRowModelGroupItems(activeDocRootTasks.slice());
                const docName = docEntry.name || __tmT("task.unknownDocument");
                const groupKey = `doc_${docId}`;
                const isCollapsed = state.collapsedGroups?.has(groupKey);
                const labelColor = __tmGetDocColorHex(docId, isDark) || 'var(--tm-group-doc-label-color)';
                rows.push({
                    type: 'group',
                    kind: 'doc',
                    key: groupKey,
                    docId: String(docId || '').trim(),
                    label: String(docName),
                    count: docTasks.length,
                    labelColor,
                    timelineRange: __tmBuildTimelineRangeMeta(docId),
                    collapsed: !!isCollapsed,
                });
                if (!isCollapsed) {
                    const h2OrderSource = docTasks.concat(alwaysVisibleDocHeadingTasks);
                    const useDocH2Subgroup = enableDocH2Subgroup && __tmDocHasAnyHeading(docId, h2OrderSource);
                    if (!useDocH2Subgroup) {
                        walkTaskList(renderDocTasks, 0);
                        return;
                    }
                    const h2Groups = new Map();
                    const h2Buckets = __tmBuildDocHeadingBuckets(h2OrderSource, noHeadingLabel);
                    h2OrderSource.forEach(task => {
                        const b = __tmGetDocHeadingBucket(task, noHeadingLabel);
                        if (!h2Groups.has(b.key)) h2Groups.set(b.key, { label: b.label, id: String(b.id || '').trim(), items: [], sourceTask: task });
                    });
                    docTasks.forEach(task => {
                        const b = __tmGetDocHeadingBucket(task, noHeadingLabel);
                        if (!h2Groups.has(b.key)) h2Groups.set(b.key, { label: b.label, id: String(b.id || '').trim(), items: [], sourceTask: task });
                        h2Groups.get(b.key).items.push(task);
                    });
                    const orderedH2Buckets = h2Buckets
                        .concat(Array.from(h2Groups.keys())
                            .filter((k) => !h2Buckets.some((b) => b.key === k))
                            .map((k) => ({ key: k, label: String(h2Groups.get(k)?.label || ''), id: String(h2Groups.get(k)?.id || '').trim() })));
                    orderedH2Buckets.forEach((bucket) => {
                        const g = h2Groups.get(bucket.key) || { label: String(bucket.label || ''), id: String(bucket.id || '').trim(), items: [] };
                        const items = Array.isArray(g.items) ? g.items : [];
                        const h2Key = `doc_${docId}__h2_${encodeURIComponent(String(bucket.key || 'label:__none__'))}`;
                        const h2Collapsed = state.collapsedGroups?.has(h2Key);
                        const headingId = String(g.id || bucket.id || '').trim();
                        rows.push({
                            type: 'group',
                            kind: 'h2',
                            key: h2Key,
                            label: String(g.label || ''),
                            docId: String(docId || '').trim(),
                            headingId,
                            headingLevel,
                            headingRank: Number((items?.[0] || g.sourceTask)?.h2Rank),
                            labelColor: __tmGetHeadingSubgroupLabelColor(labelColor, isDark),
                            count: Array.isArray(items) ? items.length : 0,
                            timelineRange: __tmBuildTimelineRangeMeta(headingId),
                            collapsed: !!h2Collapsed,
                        });
                        if (!h2Collapsed) {
                            const renderItems = sortRowModelGroupItems(items.slice());
                            walkTaskList(renderItems, 0);
                        }
                    });
                }
            });
            appendCompletedRootGroup();
            return maxTaskRows === Number.POSITIVE_INFINITY && cacheableMode ? __tmRememberTaskRowModelCache(rows, cacheMeta) : rows;
        }

        // 按任务名分组
        if (state.groupByTaskName && normalRoots.length > 0) {
            const tasksByContent = {};
            normalRoots.forEach(task => {
                const content = String(task.content || '').trim();
                if (!content) return;
                if (!tasksByContent[content]) {
                    tasksByContent[content] = [];
                }
                tasksByContent[content].push(task);
            });

            // 按任务名称升序排序
            const sortedGroups = Object.entries(tasksByContent)
                .sort((a, b) => String(a[0] || '').localeCompare(String(b[0] || ''), 'zh-CN'));

            sortedGroups.forEach(([content, tasks]) => {
                if (tasks.length === 0) return;

                const safeContent = String(content || '').replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
                const groupKey = `task_${safeContent}`;
                const isCollapsed = state.collapsedGroups?.has(groupKey);
                const labelColor = 'var(--tm-primary-color)';

                // 计算该分组中所有任务的文档颜色
                const docIds = [...new Set(tasks.map(t => t.root_id).filter(Boolean))];
                let groupDocColor = '';
                if (docIds.length === 1) {
                    groupDocColor = __tmGetDocColorHex(docIds[0], isDark) || '';
                }

                rows.push({
                    type: 'group',
                    kind: 'task',
                    key: groupKey,
                    label: String(content),
                    count: tasks.length,
                    labelColor,
                    groupDocColor,
                    collapsed: !!isCollapsed,
                });

                if (!isCollapsed) {
                    sortRowModelGroupItems(tasks);
                    walkTaskList(tasks, 0);
                }
            });
            appendCompletedRootGroup();
            return maxTaskRows === Number.POSITIVE_INFINITY && cacheableMode ? __tmRememberTaskRowModelCache(rows, cacheMeta) : rows;
        }

        if (state.groupByTime && normalRoots.length > 0) {
            const getTimeGroup = (task) => {
                const info = getTimePriorityInfo(task);
                const diffDays = Number(info?.diffDays);
                if (!Number.isFinite(diffDays)) return { key: 'pending', label: __tmT("task.unscheduled"), labelHtml: __tmT("task.unscheduled"), sortValue: Infinity };
                if (diffDays < 0) return { key: 'overdue', label: __tmT("homepage.overdue3"), labelHtml: __tmT("homepage.overdue3"), sortValue: diffDays };
                if (diffDays === 0) return { key: 'today', label: __tmT("common.today"), labelHtml: buildTimeGroupLabelHtml(__tmT("common.today"), diffDays), sortValue: 0 };
                if (diffDays === 1) return { key: 'tomorrow', label: __tmT("calendar.tomorrow"), labelHtml: buildTimeGroupLabelHtml(__tmT("calendar.tomorrow"), diffDays), sortValue: 1 };
                if (diffDays === 2) return { key: 'after_tomorrow', label: __tmT("task.dayAfterTomorrow"), labelHtml: buildTimeGroupLabelHtml(__tmT("task.dayAfterTomorrow"), diffDays), sortValue: 2 };
                if (diffDays >= 16) return { key: 'farther', label: __tmT("task.later"), labelHtml: __tmT("task.later"), sortValue: 16 };
                const label = __tmT("task.daysLeft2", { diffDays: diffDays });
                return { key: `days_${diffDays}`, label, labelHtml: buildTimeGroupLabelHtml(label, diffDays), sortValue: diffDays };
            };

            const timeGroups = new Map();
            normalRoots.forEach(task => {
                const groupInfo = getTimeGroup(task);
                if (!timeGroups.has(groupInfo.key)) timeGroups.set(groupInfo.key, { ...groupInfo, items: [] });
                timeGroups.get(groupInfo.key).items.push(task);
            });

            const sortedGroups = [...timeGroups.values()].sort((a, b) => a.sortValue - b.sortValue);
            const calculateGroupDuration = (items) => {
                return __tmCalcGroupDurationText(items, { skipNonEmptyStatus: true });
            };

            sortedGroups.forEach(group => {
                const isCollapsed = state.collapsedGroups?.has(group.key);
                rows.push({
                    type: 'group',
                    kind: 'time',
                    key: String(group.key),
                    label: String(group.label || ''),
                    labelHtml: String(group.labelHtml || ''),
                    count: Array.isArray(group.items) ? group.items.length : 0,
                    labelColor: __tmGetTimeGroupLabelColor(group),
                    durationSum: calculateGroupDuration(group.items || []),
                    sortValue: Number(group.sortValue),
                    collapsed: !!isCollapsed,
                });
                if (!isCollapsed) {
                    const prefer = !!SettingsStore.data.groupSortByBestSubtaskTimeInTimeQuadrant;
                    sortRowModelGroupItems(group.items, prefer ? compareByTimePriority : null);
                    walkTaskList(group.items, 0);
                }
            });
            appendCompletedRootGroup();
            return maxTaskRows === Number.POSITIVE_INFINITY && cacheableMode ? __tmRememberTaskRowModelCache(rows, cacheMeta) : rows;
        }

        walkTaskList(normalRoots, 0);
        appendCompletedRootGroup();
        rows.__tmTotalTaskCount = Array.isArray(state.filteredTasks) ? state.filteredTasks.length : builtTaskRows;
        rows.__tmHasMoreTaskRows = builtTaskRows < rows.__tmTotalTaskCount;
        return maxTaskRows === Number.POSITIVE_INFINITY && cacheableMode ? __tmRememberTaskRowModelCache(rows, cacheMeta) : rows;
    }

    function __tmResolveFirstVisibleTaskIdFromRowModel(rowModel) {
        const rows = Array.isArray(rowModel) ? rowModel : [];
        const firstTask = rows.find((row) => row?.type === 'task' && String(row?.id || '').trim());
        return String(firstTask?.id || '').trim();
    }

    function __tmGetTaskDetailShowCompletedSubtasks() {
        const settings = SettingsStore?.data || {};
        const legacyFallback = typeof __tmNormalizeTaskDetailShowCompletedSubtasksSetting === 'function'
            ? __tmNormalizeTaskDetailShowCompletedSubtasksSetting(settings.taskDetailCompletedSubtasksVisibilityByTask, true)
            : true;
        return typeof __tmNormalizeTaskDetailShowCompletedSubtasksSetting === 'function'
            ? __tmNormalizeTaskDetailShowCompletedSubtasksSetting(settings.taskDetailShowCompletedSubtasks, legacyFallback)
            : settings.taskDetailShowCompletedSubtasks !== false;
    }

    function __tmShouldShowCompletedSubtasksForTask(taskId) {
        return __tmGetTaskDetailShowCompletedSubtasks();
    }

    function __tmSetCompletedSubtasksVisibilityForTask(taskId, enabled) {
        const nextVisible = enabled !== false;
        if (SettingsStore?.data) {
            SettingsStore.data.taskDetailShowCompletedSubtasks = nextVisible;
            SettingsStore.data.taskDetailCompletedSubtasksVisibilityByTask = {};
        }
        return nextVisible;
    }

    function __tmResolveHideCompletedDescendantsFlag(taskOrId, inheritedHideCompleted = false) {
        if (inheritedHideCompleted) return true;
        return state.showCompletedTasks !== true;
    }

    function __tmIsTaskCompletedForProjection(task) {
        if (!(task && typeof task === 'object')) return false;
        try {
            const checker = globalThis.__tmTaskProjectionEngine?.isTaskCompleted;
            if (typeof checker === 'function') return checker(task) === true;
        } catch (e) {}
        try {
            if (typeof __tmIsTaskDoneEffective === 'function') return __tmIsTaskDoneEffective(task) === true;
        } catch (e) {}
        return task.done === true;
    }

    function __tmShouldKeepChildTaskVisible(parentTask, childTask, inheritedHideCompleted = false) {
        if (!childTask || typeof childTask !== 'object') return false;
        if (globalThis.__tmProjectVisibility?.isTaskHidden(childTask)) return false;
        const hideCompleted = __tmResolveHideCompletedDescendantsFlag(parentTask, inheritedHideCompleted);
        if (hideCompleted && __tmIsTaskCompletedForProjection(childTask)) return false;
        return true;
    }

    function __tmBuildTaskDetailSubtaskTree(items, showCompletedSubtasks = true, visited = null) {
        const list = Array.isArray(items) ? items : [];
        const seen = visited instanceof Set ? visited : new Set();
        return list.reduce((acc, item) => {
            if (!item || typeof item !== 'object') return acc;
            const tid = String(item?.id || '').trim();
            if (tid) {
                if (seen.has(tid)) return acc;
                seen.add(tid);
            }
            const liveTask = tid
                ? (globalThis.__tmTaskStore?.getProjected?.(tid)
                    || globalThis.__tmTaskBoundary?.getTask?.(tid))
                : null;
            const baseTask = (liveTask && typeof liveTask === 'object')
                ? { ...item, ...liveTask }
                : { ...item };
            const sourceChildren = Array.isArray(item?.children)
                ? item.children
                : (Array.isArray(liveTask?.children) ? liveTask.children : []);
            if (globalThis.__tmProjectVisibility?.isTaskHidden(baseTask)) return acc;
            if (!showCompletedSubtasks && (__tmIsTaskCompletedForProjection(baseTask) || __tmIsTaskCanceled(baseTask))) return acc;
            const nextChildren = __tmBuildTaskDetailSubtaskTree(sourceChildren, showCompletedSubtasks, seen);
            baseTask.children = nextChildren;
            acc.push(baseTask);
            return acc;
        }, []);
    }

    function __tmGetTaskDetailStatusOptions() {
        const statusOptionsRaw = Array.isArray(SettingsStore.data.customStatusOptions) ? SettingsStore.data.customStatusOptions : [];
        const statusOptions = __tmGetStatusOptions(statusOptionsRaw)
            .map((o) => ({
                id: String(o?.id || '').trim(),
                name: String(o?.name || o?.id || '').trim(),
                color: String(o?.color || '#757575').trim() || '#757575',
                marker: o.marker,
            }))
            .filter((o) => o.id);
        if (!statusOptions.some((o) => o.id === 'todo')) statusOptions.unshift({ id: 'todo', name: '待办', color: '#757575', marker: ' ' });
        return statusOptions;
    }

    function __tmBuildTaskDetailCoreChipFace(kind, rawValue) {
        const value = String(rawValue || '').trim();
        if (kind === 'reminder') {
            const icon = __tmRenderLucideIcon('alarm-clock', 'tm-task-detail-core-chip__icon');
            return value ? `${icon}<span class="tm-task-detail-core-chip__text">${esc(value)}</span>` : icon;
        }
        if (kind === 'repeat') {
            const icon = __tmRenderLucideIcon('repeat', 'tm-task-detail-core-chip__icon');
            return value ? `${icon}<span class="tm-task-detail-core-chip__text">${esc(value)}</span>` : icon;
        }
        if (kind === 'pinned') {
            return __tmRenderLucideIcon('pin', 'tm-task-detail-core-chip__icon');
        }
        if (kind === 'spent') {
            const icon = __tmRenderLucideIcon('clock-countdown', 'tm-task-detail-core-chip__icon');
            return value ? `${icon}<span class="tm-task-detail-core-chip__text">${esc(value)}</span>` : icon;
        }
        if (kind === 'tomatoEstimateCount') {
            const text = __tmGetTomatoCountDisplay(value);
            return `<span class="tm-task-detail-core-chip__text">${text ? __tmGetTomatoCountDisplayHtml(value) : __tmRenderTomatoIconHtml()}</span>`;
        }
        if (kind === 'tomatoCount') {
            const text = __tmGetTomatoCountDisplay(value);
            return `<span class="tm-task-detail-core-chip__text">${text ? __tmGetActualTomatoCountDisplayHtml(value) : __tmRenderTomatoIconHtml()}</span>`;
        }
        if (kind === 'tomatoSummary') {
            const taskLike = (rawValue && typeof rawValue === 'object') ? rawValue : null;
            const text = taskLike ? __tmGetTaskTomatoSummaryText(taskLike) : String(rawValue || '').trim();
            const html = taskLike ? __tmGetTaskTomatoSummaryHtml(taskLike) : esc(text);
            const icon = __tmRenderLucideIcon('timer', 'tm-task-detail-core-chip__icon');
            if (taskLike && SettingsStore.data.enableTomatoIntegration && !taskLike.isRecurringInstance && __tmGetTaskRepeatRule(taskLike).enabled) {
                const totals = __tmGetTaskTomatoCumulativeValues(taskLike);
                const hours = SettingsStore.data.tomatoSpentAttrMode === 'hours';
                const total = hours ? __tmFormatSpentHours(totals.tomatoHours) : __tmFormatSpentMinutes(totals.tomatoMinutes);
                if (total) {
                    const time = __tmGetTaskSpentDisplay(taskLike) || (hours ? '0h' : '0m');
                    const hasDuration = !!taskLike.duration && text.includes('/');
                    const current = __tmT('task.focusThisRound', { time: hasDuration ? text : time });
                    const lifetime = __tmT('task.focusLifetime', { time: total });
                    const plan = !hasDuration && text && text !== time ? `<span class="tm-task-detail-core-chip__text">${html}</span>` : '';
                    return `${icon}<span class="tm-task-detail-core-chip__text">${esc(current)}</span>${plan}<small>${esc(lifetime)}</small>`;
                }
            }
            return text ? `${icon}<span class="tm-task-detail-core-chip__text">${html}</span>` : icon;
        }
        if (kind === 'duration') {
            const icon = __tmRenderLucideIcon('timer', 'tm-task-detail-core-chip__icon');
            return value ? `${icon}<span class="tm-task-detail-core-chip__text">${esc(__tmFormatDurationDisplayValue(value))}</span>` : icon;
        }
        if (kind === 'completionTime') {
            const icon = __tmRenderLucideIcon('calendar-check', 'tm-task-detail-core-chip__icon');
            const text = __tmFormatTaskCardDateValueFromValue(value);
            return text ? `${icon}<span class="tm-task-detail-core-chip__text">${esc(text)}</span>` : icon;
        }
        if (kind === 'taskCompleteAt') {
            const icon = __tmRenderLucideIcon('check-circle-2', 'tm-task-detail-core-chip__icon');
            const text = __tmFormatTaskCompletedAtTime(value);
            return text ? `${icon}<span class="tm-task-detail-core-chip__text">${esc(text)}</span>` : icon;
        }
        const icon = __tmRenderLucideIcon('calendar-plus-2', 'tm-task-detail-core-chip__icon');
        const text = __tmFormatTaskCardDateValueFromValue(value);
        return text ? `${icon}<span class="tm-task-detail-core-chip__text">${esc(text)}</span>` : icon;
    }

    function __tmBuildTaskDetailSubtasksHtml(task, options = {}) {
        const allChildren = Array.isArray(task?.children)
            ? task.children.slice()
            : [];
        if (!allChildren.length) {
            return '';
        }
        const showCompletedSubtasks = options.showCompletedSubtasks === true || __tmShouldShowCompletedSubtasksForTask(task?.id);
        const children = __tmBuildTaskDetailSubtaskTree(allChildren, showCompletedSubtasks);
        if (!children.length) {
            return `<div class="tm-task-detail-empty">${__tmT("task.completedSubtasksUnderThisParentAreHidden")}</div>`;
        }
        const renderNode = (item, depth = 0) => {
            const tid = String(item?.id || '').trim();
            if (!tid) return '';
            const viewTask = item;
            const canonicalPriority = viewTask?.priority ?? viewTask?.custom_priority ?? viewTask?.customPriority ?? '';
            const readOnly = __tmIsCollectedOtherBlockTask(viewTask);
            const kids = Array.isArray(viewTask?.children)
                ? viewTask.children.slice()
                : [];
            const viewTaskDone = __tmIsTaskClosedForDisplay(viewTask);
            const totalKids = kids.length;
            const doneKids = kids.filter((child) => __tmIsTaskCompletedForProjection(child)
                || __tmIsTaskCanceled(child)).length;
            const childStatsHtml = totalKids > 0
                ? `<span class="tm-task-detail-subtask-count" data-tm-subtask-count-owner="${esc(tid)}">${doneKids}/${totalKids}</span>`
                : '';
            const childrenHtml = kids.map((child) => renderNode(child, depth + 1)).join('');
            const checkboxExtraClass = [
                GlobalLock.isLocked() ? 'tm-operating' : '',
                SettingsStore.data.taskCheckboxCircleStyleEnabled === true ? 'tm-task-checkbox--circle' : '',
            ].filter(Boolean).join(' ');
            return `
                <div class="tm-task-detail-subtask${childrenHtml ? ' tm-task-detail-subtask--has-children' : ''}" style="--tm-task-detail-depth:${depth};">
                    <div class="tm-task-detail-subtask-row" data-tm-detail-subtask-menu="${esc(tid)}">
                        <div class="tm-task-detail-subtask-main">
                            ${__tmRenderTaskCheckbox(tid, viewTask, { checked: viewTaskDone, extraClass: checkboxExtraClass, stopMouseDown: true, stopClick: true, priority: canonicalPriority })}
                            ${__tmBuildTaskTitleEditorHtml(viewTask, { className: `tm-task-detail-subtask-title${viewTaskDone ? ' is-done' : ''}`, attributes: `data-tm-detail-subtask-content="${esc(tid)}"`, readOnly, title: readOnly ? __tmT('task.editOtherBlockContentInTheOriginalDocument') : __tmT('task.editSubtaskContentDirectly') })}
                        </div>
                        <div class="tm-task-detail-subtask-trailing">
                            ${childStatsHtml}
                            <div class="tm-task-detail-subtask-actions">
                                <button type="button" class="bc-btn bc-btn--sm tm-task-detail-subtask-action" data-tm-detail-subtask-action="${esc(tid)}" data-tm-detail-open-child="${esc(tid)}"${__tmBuildTooltipAttrs(__tmT("task.openSubtaskDetails"), { side: 'bottom' })}>${__tmRenderLucideIcon('chevron-right')}</button>
                            </div>
                        </div>
                    </div>
                    ${childrenHtml ? `<div class="tm-task-detail-subtask-children">${childrenHtml}</div>` : ''}
                </div>
            `;
        };
        return children.map((child) => renderNode(child, 0)).join('');
    }

    function __tmOpenTaskAttachmentPicker(options = {}) {
        return new Promise((resolve) => {
            const opts = (options && typeof options === 'object') ? options : {};
            const existing = document.querySelector('.tm-task-attachment-picker-modal');
            if (existing instanceof HTMLElement) existing.remove();
            const modal = document.createElement('div');
            modal.className = 'tm-prompt-modal tm-task-attachment-picker-modal';
            modal.innerHTML = `
                <div class="tm-prompt-box tm-task-attachment-picker-box" role="dialog" aria-modal="true" aria-labelledby="tm-attachment-picker-title">
                    <div class="tm-prompt-title" id="tm-attachment-picker-title">${__tmT("task.addAttachment")}</div>
                    <div class="tm-task-attachment-picker-search" data-tm-attachment-picker-search>
                    <div class="tm-task-attachment-picker-modebar">
                        <div class="tm-task-attachment-picker-tabs" role="tablist" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.attachmentType")}">
                            <button type="button" role="tab" id="tm-attachment-tab-asset" aria-controls="tm-attachment-search-panel" aria-selected="true" data-tm-attachment-picker-mode="asset">${__tmT("task.fileAttachments")}</button>
                            <button type="button" role="tab" id="tm-attachment-tab-doc" aria-controls="tm-attachment-search-panel" aria-selected="false" tabindex="-1" data-tm-attachment-picker-mode="doc">${__tmT("task.siyuanDocuments")}</button>
                        </div>
                        ${typeof opts.onCreateDocument === 'function' ? `<button type="button" class="tm-prompt-btn tm-prompt-btn-secondary" data-tm-attachment-picker-create>${__tmRenderLucideIcon('plus', 'tm-task-attachment-picker-action-icon')}<span>${__tmT("task.newDocument")}</span></button>` : ''}
                    </div>
                    <div class="tm-task-attachment-picker-search" role="tabpanel" id="tm-attachment-search-panel" aria-labelledby="tm-attachment-tab-asset">
                    <div class="tm-task-attachment-picker-toolbar">
                        <input class="tm-prompt-input tm-task-attachment-picker-input" type="search" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.searchAttachments")}" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("task.searchAttachmentNamesOrPasteALinkOrPath")}">
                        <button type="button" class="tm-prompt-btn tm-prompt-btn-secondary" data-tm-attachment-picker-upload>${__tmRenderLucideIcon('arrow-up', 'tm-task-attachment-picker-action-icon')}<span>${__tmT("task.uploadLocal")}</span></button>
                        <input class="tm-task-attachment-picker-file-input" type="file" multiple data-tm-attachment-picker-file hidden>
                    </div>
                    <div class="tm-task-attachment-picker-helper" data-tm-attachment-picker-helper>${__tmT("task.searchSiyuanAttachmentsOrDragUploadLocalFilesPaste")}</div>
                    <div class="tm-task-attachment-picker-list" data-tm-attachment-picker-list></div>
                    </div>
                    </div>
                    <form id="tm-attachment-create-document-form" class="tm-task-attachment-create-form" data-tm-attachment-create-form hidden>
                        <label class="tm-task-attachment-create-field">
                            <span>${__tmT("task.documentTitle")}</span>
                            <input class="tm-prompt-input" data-tm-attachment-create-title maxlength="512" autocomplete="off" required value="${esc(String(opts.documentTitle || ''))}">
                        </label>
                        <div class="tm-task-attachment-create-field">
                            <span id="tm-attachment-create-location-label">${__tmT("task.creationLocation")}</span>
                            <button type="button" class="tm-prompt-btn tm-prompt-btn-secondary tm-task-attachment-create-location" data-tm-attachment-create-location aria-labelledby="tm-attachment-create-location-label tm-attachment-create-location-value">
                                <span id="tm-attachment-create-location-value" data-tm-attachment-create-location-value>${__tmT("task.selectDocument")}</span><span>${__tmT("task.change")}</span>
                            </button>
                            <span class="tm-task-attachment-picker-helper">${__tmT("task.theNewDocumentWillBeCreatedUnderTheSelected")}</span>
                        </div>
                        <div class="tm-task-attachment-picker-helper tm-task-attachment-create-status" data-tm-attachment-create-status role="status" aria-live="polite"></div>
                    </form>
                    <div class="tm-prompt-buttons">
                        <button type="button" class="tm-prompt-btn tm-prompt-btn-secondary" data-tm-attachment-picker-cancel>${__tmT("common.cancel")}</button>
                        <button type="button" class="tm-prompt-btn tm-prompt-btn-secondary" data-tm-attachment-create-open hidden>${__tmT("task.openDocument")}</button>
                        <button type="submit" form="tm-attachment-create-document-form" class="tm-prompt-btn tm-prompt-btn-primary" data-tm-attachment-create-submit hidden>${__tmT("task.createLink")}</button>
                        <button type="button" class="tm-prompt-btn tm-prompt-btn-primary" data-tm-attachment-picker-add disabled>${__tmT("task.addSelected")}</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            __tmApplyPopupOpenAnimation(modal, modal.querySelector('.tm-task-attachment-picker-box'));

            const input = modal.querySelector('.tm-task-attachment-picker-input');
            const helper = modal.querySelector('[data-tm-attachment-picker-helper]');
            const list = modal.querySelector('[data-tm-attachment-picker-list]');
            const pickerBox = modal.querySelector('.tm-task-attachment-picker-box');
            const modeTabs = Array.from(modal.querySelectorAll('[data-tm-attachment-picker-mode]'));
            let searchMode = 'asset';
            const uploadBtn = modal.querySelector('[data-tm-attachment-picker-upload]');
            const uploadInput = modal.querySelector('[data-tm-attachment-picker-file]');
            const cancelBtn = modal.querySelector('[data-tm-attachment-picker-cancel]');
            const addBtn = modal.querySelector('[data-tm-attachment-picker-add]');
            const createBtn = modal.querySelector('[data-tm-attachment-picker-create]');
            const searchPanel = modal.querySelector('[data-tm-attachment-picker-search]');
            const createForm = modal.querySelector('[data-tm-attachment-create-form]');
            const titleInput = modal.querySelector('[data-tm-attachment-create-title]');
            const locationBtn = modal.querySelector('[data-tm-attachment-create-location]');
            const locationValue = modal.querySelector('[data-tm-attachment-create-location-value]');
            const createStatus = modal.querySelector('[data-tm-attachment-create-status]');
            const createSubmit = modal.querySelector('[data-tm-attachment-create-submit]');
            const openDocBtn = modal.querySelector('[data-tm-attachment-create-open]');
            const documentDraft = { parentDocId: String(opts.parentDocId || '').trim() };
            let createMode = false;
            let createBusy = false;
            let createDone = false;
            let locationBusy = false;
            let closed = false;
            const existingSet = new Set(__tmNormalizeTaskAttachmentPaths(opts.existingPaths || []));
            const selectedPaths = new Set();
            let results = [];
            let searchTimer = 0;
            let searchSeq = 0;
            let pickerDragDepth = 0;
            let dragRestoreHelperText = '';
            const getSearchMode = () => searchMode;
            const getModeEmptyText = () => (
                getSearchMode() === 'doc'
                    ? __tmT("task.typeANameToFindADocumentToLink")
                    : __tmT("task.typeANameToFindAnExistingSiyuanAttachment")
            );
            const getModeZeroText = () => (getSearchMode() === 'doc' ? __tmT("task.noMatchingDocuments") : __tmT("task.noMatchingAttachments2"));
            const getModeSearchText = () => (getSearchMode() === 'doc' ? __tmT("task.searchingDocuments") : __tmT("task.searching"));
            const getDefaultHelperText = () => (
                getSearchMode() === 'doc'
                    ? __tmT("task.searchSiyuanDocumentsToLinkToTheTaskOr")
                    : __tmT("task.dragToUploadFilesOrPasteImagesAttachmentLinks")
            );
            const getInputPlaceholder = () => (
                getSearchMode() === 'doc'
                    ? __tmT("task.searchDocumentNameOrPasteABlockLink")
                    : __tmT("task.searchAttachmentNamesOrPasteALinkOrPath")
            );
            const getInputText = () => String(input instanceof HTMLInputElement ? input.value : '').trim();
            const setHelperText = (text) => {
                if (helper instanceof HTMLElement) helper.textContent = String(text || '').trim() || getDefaultHelperText();
            };
            const setPickerDragActive = (active, fileCount = 0) => {
                if (pickerBox instanceof HTMLElement) pickerBox.classList.toggle('tm-task-attachment-picker-box--dragover', !!active);
                if (!active) {
                    setHelperText(dragRestoreHelperText || getDefaultHelperText());
                    return;
                }
                setHelperText(fileCount > 1 ? __tmT("task.releaseToUploadFilesToSiyuanAttachments", { fileCount: fileCount }) : __tmT("task.releaseToUploadFilesToSiyuanAttachments2"));
            };
            const removeFromStack = __tmModalStackBind(() => {
                try { cancelBtn?.click?.(); } catch (e) {}
                return closed;
            });

            const close = (value = null) => {
                if (closed || createBusy || locationBusy) return;
                closed = true;
                try {
                    if (searchTimer) clearTimeout(searchTimer);
                } catch (e) {}
                removeFromStack();
                try { modal.remove(); } catch (e) {}
                resolve(value);
            };

            const syncCreateControls = () => {
                const locked = createBusy || locationBusy || !!documentDraft.createdDocId;
                titleInput.disabled = locked;
                locationBtn.disabled = locked;
                createSubmit.disabled = createBusy || locationBusy || !String(titleInput.value || '').trim() || !documentDraft.parentDocId;
                createSubmit.hidden = !createMode || createDone;
                createSubmit.textContent = createBusy ? __tmT("task.working") : (documentDraft.createdDocId ? __tmT("task.retryLinking") : __tmT("task.createLink"));
                openDocBtn.hidden = !createMode || !documentDraft.createdDocId;
                openDocBtn.disabled = createBusy;
                cancelBtn.disabled = createBusy || locationBusy;
                cancelBtn.textContent = createDone ? __tmT("quickbar.done") : (createMode ? (documentDraft.createdDocId ? __tmT("common.close") : __tmT("task.back")) : __tmT("common.cancel"));
                createForm.setAttribute('aria-busy', String(createBusy || locationBusy));
            };
            const setCreateMode = (active) => {
                createMode = active;
                searchPanel.hidden = active;
                createForm.hidden = !active;
                addBtn.hidden = active;
                modal.querySelector('.tm-prompt-title').textContent = active ? __tmT("task.createLinkDocument") : __tmT("task.addAttachment");
                syncCreateControls();
                if (active) { titleInput.focus(); titleInput.select(); }
                else input.focus();
            };
            if (createBtn instanceof HTMLButtonElement) {
                createBtn.onclick = async () => {
                    setCreateMode(true);
                    if (!documentDraft.parentDocId) return;
                    locationBusy = true;
                    syncCreateControls();
                    try {
                        const parent = await API.getDocMetaById(documentDraft.parentDocId);
                        locationValue.textContent = parent?.path || parent?.name || __tmT("task.selectDocument");
                        locationBtn.title = locationValue.textContent;
                    } catch (e) {
                        createStatus.textContent = __tmT("task.failedToReadTheLocation", { value1: String(e?.message || e || '') });
                    } finally {
                        locationBusy = false;
                        syncCreateControls();
                        titleInput.focus();
                    }
                };
            }
            locationBtn.onclick = async () => {
                if (createBusy || locationBusy || documentDraft.createdDocId) return;
                locationBusy = true;
                syncCreateControls();
                try {
                    const selected = await __tmOpenDocumentLocationPicker(documentDraft.parentDocId);
                    if (selected) {
                        documentDraft.parentDocId = selected.id;
                        locationValue.textContent = selected.path || selected.name || __tmT("task.selectedDocument");
                        locationBtn.title = locationValue.textContent;
                        createStatus.textContent = '';
                    }
                } catch (e) {
                    createStatus.textContent = __tmT("task.failedToReadTheLocation", { value1: String(e?.message || e || '') });
                } finally {
                    locationBusy = false;
                    syncCreateControls();
                    locationBtn.focus();
                }
            };
            titleInput.oninput = syncCreateControls;
            createForm.onsubmit = async (ev) => {
                ev.preventDefault();
                if (createBusy || locationBusy || createDone || typeof opts.onCreateDocument !== 'function') return;
                documentDraft.title = titleInput.value;
                createBusy = true;
                createStatus.textContent = documentDraft.createdDocId ? __tmT("task.linkingDocument") : __tmT("task.creatingAndLinkingDocument");
                createStatus.classList.remove('is-error');
                syncCreateControls();
                try {
                    await opts.onCreateDocument(documentDraft);
                    createDone = true;
                    createStatus.textContent = __tmT("task.createdAndLinkedToTheCurrentTask");
                } catch (e) {
                    createStatus.textContent = `${documentDraft.createdDocId ? __tmT("task.theDocumentWasCreatedButLinkingFailedYouCan") : __tmT("task.creationFailed")}${String(e?.message || e || '')}`;
                    createStatus.classList.add('is-error');
                } finally {
                    createBusy = false;
                    if (documentDraft.createdDocId) titleInput.value = documentDraft.title;
                    syncCreateControls();
                    (createDone ? openDocBtn : createSubmit).focus();
                }
            };
            openDocBtn.onclick = (ev) => {
                if (documentDraft.createdDocId) void __tmOpenTaskAttachmentBlockRef(documentDraft.createdDocId, ev);
            };
            modal.addEventListener('keydown', (ev) => {
                if (ev.key === 'Escape' && createMode) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    cancelBtn.click();
                }
            });

            const setUploadButtonBusy = (busy, label = '') => {
                if (!(uploadBtn instanceof HTMLButtonElement)) return;
                uploadBtn.disabled = !!busy;
                uploadBtn.textContent = busy ? (label || __tmT("task.uploading")) : __tmT("task.uploadLocal");
            };

            const syncAddButton = () => {
                if (!(addBtn instanceof HTMLButtonElement)) return;
                const count = selectedPaths.size;
                addBtn.disabled = count === 0;
                addBtn.textContent = count > 0 ? __tmT("task.add2", { count: count }) : __tmT("task.addSelected");
            };

            const finalizeResolvedAttachments = (items, options = {}) => {
                const nextItems = __tmNormalizeTaskAttachmentPaths(items).filter((item) => !existingSet.has(item));
                if (nextItems.length) {
                    close(nextItems);
                    return true;
                }
                if (options.hintOnDuplicate === true && Array.isArray(items) && items.length) {
                    try { hint(__tmT("task.theClipboardContentIsAlreadyInThisTaskS"), 'warning'); } catch (e) {}
                }
                return false;
            };

            const importTextAttachments = async (rawText, options = {}) => {
                const resolvedItems = await __tmResolveTaskAttachmentTextItems(rawText);
                if (resolvedItems.length) return finalizeResolvedAttachments(resolvedItems, {
                    hintOnDuplicate: options.hintOnDuplicate === true,
                });
                if (options.hintOnMiss === true) {
                    try { hint(__tmT("task.noAttachmentPathOrBlockLinkRecognizedPasteAssets"), 'warning'); } catch (e) {}
                }
                return false;
            };

            const uploadPickedFiles = async (files, busyText = __tmT("task.uploading")) => {
                const list = __tmGetTaskAttachmentFiles(files);
                if (!list.length) return false;
                try {
                    setUploadButtonBusy(true, busyText);
                    const paths = await __tmUploadTaskAttachmentFiles(list, { assetsDirPath: '/assets/' });
                    return finalizeResolvedAttachments(paths);
                } catch (e) {
                    try { hint(__tmT("task.uploadFailed", { value1: String(e?.message || e || '') }), 'error'); } catch (e2) {}
                    return false;
                } finally {
                    setUploadButtonBusy(false);
                }
            };

            const handlePasteImport = async (ev) => {
                if (createMode) return false;
                const clipboardData = ev?.clipboardData || null;
                if (!clipboardData) return false;
                const clipboardFiles = __tmBuildTaskAttachmentClipboardFiles(clipboardData);
                if (clipboardFiles.length) {
                    try { ev.preventDefault(); } catch (e) {}
                    const imageOnly = clipboardFiles.every((file) => String(file?.type || '').toLowerCase().startsWith('image/'));
                    return await uploadPickedFiles(clipboardFiles, imageOnly ? __tmT("task.importingImage") : __tmT("task.importFile"));
                }
                const text = String(clipboardData.getData?.('text/plain') || '').trim();
                const directAssets = __tmParseTaskAttachmentAssetPathsFromText(text);
                const directLocalPaths = __tmParseTaskAttachmentLocalPathsFromText(text);
                const directBlocks = __tmParseTaskAttachmentBlockIdsFromText(text);
                if (!directAssets.length && !directLocalPaths.length && !directBlocks.length) return false;
                try { ev.preventDefault(); } catch (e) {}
                return await importTextAttachments(text, { hintOnDuplicate: true, hintOnMiss: false });
            };

            const renderList = (emptyText = '') => {
                if (!(list instanceof HTMLElement)) return;
                if (!results.length) {
                    list.innerHTML = `<div class="tm-task-attachment-picker-empty">${esc(emptyText || __tmT("task.noMatchingAttachmentFound"))}</div>`;
                    return;
                }
                list.innerHTML = results.map((item) => {
                    const disabled = existingSet.has(item.path);
                    const selected = selectedPaths.has(item.path);
                    return `
                        <button type="button"
                            class="tm-task-attachment-picker-item ${selected ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}"
                            data-tm-attachment-picker-path="${esc(item.path)}"
                            ${disabled ? 'disabled' : ''}>
                            ${__tmBuildTaskAttachmentThumbHtml(item)}
                            <span class="tm-task-attachment-picker-item__body">
                                <span class="tm-task-attachment-picker-item__name">${esc(item.name || item.path)}</span>
                                <span class="tm-task-attachment-picker-item__path">${esc(item.displayPath || item.path)}</span>
                            </span>
                            <span class="tm-task-attachment-picker-item__state">${disabled ? __tmT("settings.added") : (selected ? __tmT("task.selected2") : '')}</span>
                        </button>
                    `;
                }).join('');
            };

            const runSearch = async () => {
                if (closed || createMode) return;
                const query = getInputText();
                const currentSeq = ++searchSeq;
                if (!query) {
                    results = [];
                    setHelperText(getDefaultHelperText());
                    renderList(getModeEmptyText());
                    syncAddButton();
                    return;
                }
                const directAssetPaths = __tmParseTaskAttachmentAssetPathsFromText(query);
                const directLocalPaths = __tmParseTaskAttachmentLocalPathsFromText(query);
                const directBlockIds = __tmParseTaskAttachmentBlockIdsFromText(query);
                if (directAssetPaths.length || directLocalPaths.length || directBlockIds.length) {
                    results = [];
                    setHelperText(__tmT("task.aDirectlyImportableAttachmentPathOrBlockLinkWas"));
                    renderList(__tmT("task.directlyImportableContentDetectedPressEnterToAdd"));
                    syncAddButton();
                    return;
                }
                setHelperText(getModeSearchText());
                renderList(getModeSearchText());
                try {
                    const found = getSearchMode() === 'doc'
                        ? await API.searchDocs(query, { limit: 60 })
                        : await API.searchAssets(query, { limit: 60 });
                    if (currentSeq !== searchSeq || closed || createMode) return;
                    results = found.map((item) => ({
                        ...item,
                        ...(__tmBuildTaskAttachmentEntries([item.path])[0] || {}),
                    }));
                    setHelperText(results.length ? __tmT("task.found", { length: results.length, value2: getSearchMode() === 'doc' ? __tmT("kernel.documents") : __tmT("task.attachment") }) : getModeZeroText());
                    renderList(results.length ? '' : getModeZeroText());
                } catch (e) {
                    if (currentSeq !== searchSeq || closed || createMode) return;
                    results = [];
                    const message = __tmT("task.searchFailed", { value1: getSearchMode() === 'doc' ? __tmT("kernel.documents") : __tmT("task.attachment"), value2: String(e?.message || e || '') });
                    setHelperText(message);
                    renderList(message);
                }
                syncAddButton();
            };

            if (input instanceof HTMLInputElement) {
                input.oninput = () => {
                    try {
                        if (searchTimer) clearTimeout(searchTimer);
                    } catch (e) {}
                    searchTimer = setTimeout(() => {
                        searchTimer = 0;
                        runSearch().catch(() => null);
                    }, 220);
                };
                input.onkeydown = async (ev) => {
                    if (ev.key === 'Escape') {
                        try { ev.preventDefault(); } catch (e) {}
                        close(null);
                    }
                    if (ev.key === 'Enter' && selectedPaths.size > 0) {
                        try { ev.preventDefault(); } catch (e) {}
                        close(Array.from(selectedPaths));
                        return;
                    }
                    if (ev.key === 'Enter') {
                        const query = getInputText();
                        if (!query) return;
                        const directAssetPaths = __tmParseTaskAttachmentAssetPathsFromText(query);
                        const directLocalPaths = __tmParseTaskAttachmentLocalPathsFromText(query);
                        const directBlockIds = __tmParseTaskAttachmentBlockIdsFromText(query);
                        if (!directAssetPaths.length && !directLocalPaths.length && !directBlockIds.length) return;
                        try { ev.preventDefault(); } catch (e) {}
                        await importTextAttachments(query, { hintOnDuplicate: true, hintOnMiss: false });
                    }
                };
                try { input.focus(); } catch (e) {}
            }

            modal.onpaste = (ev) => {
                void handlePasteImport(ev);
            };
            modal.ondragenter = (ev) => {
                if (createMode) return;
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                if (pickerDragDepth === 0) dragRestoreHelperText = String(helper?.textContent || getDefaultHelperText()).trim() || getDefaultHelperText();
                pickerDragDepth += 1;
                setPickerDragActive(true, __tmGetTaskAttachmentFiles(ev?.dataTransfer).length);
            };
            modal.ondragover = (ev) => {
                if (createMode) return;
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                try { if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy'; } catch (e) {}
                setPickerDragActive(true, __tmGetTaskAttachmentFiles(ev?.dataTransfer).length);
            };
            modal.ondragleave = (ev) => {
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                try { ev.preventDefault(); } catch (e) {}
                pickerDragDepth = Math.max(0, pickerDragDepth - 1);
                if (!pickerDragDepth) setPickerDragActive(false);
            };
            modal.ondragend = () => {
                pickerDragDepth = 0;
                setPickerDragActive(false);
            };
            modal.ondrop = (ev) => {
                if (createMode) return;
                if (!__tmTaskAttachmentDataTransferHasFiles(ev?.dataTransfer)) return;
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                pickerDragDepth = 0;
                setPickerDragActive(false);
                void uploadPickedFiles(ev?.dataTransfer, __tmT("task.uploading"));
            };

            if (list instanceof HTMLElement) {
                list.onclick = (ev) => {
                    const button = ev.target instanceof Element ? ev.target.closest('[data-tm-attachment-picker-path]') : null;
                    if (!(button instanceof HTMLButtonElement)) return;
                    const path = String(button.getAttribute('data-tm-attachment-picker-path') || '').trim();
                    if (!path || existingSet.has(path)) return;
                    if (selectedPaths.has(path)) selectedPaths.delete(path);
                    else selectedPaths.add(path);
                    renderList(getModeZeroText());
                    syncAddButton();
                };
            }

            if (uploadBtn instanceof HTMLButtonElement && uploadInput instanceof HTMLInputElement) {
                uploadBtn.onclick = async () => {
                    try { uploadInput.click(); } catch (e) {}
                };
                uploadInput.onchange = async () => {
                    const files = Array.from(uploadInput.files || []);
                    if (!files.length) return;
                    try {
                        await uploadPickedFiles(files, __tmT("task.uploading"));
                    } finally {
                        try { uploadInput.value = ''; } catch (e) {}
                    }
                };
            }

            modeTabs.forEach((tab, index) => {
                tab.onclick = () => {
                    searchMode = tab.dataset.tmAttachmentPickerMode;
                    searchSeq += 1;
                    modeTabs.forEach(item => {
                        const active = item === tab;
                        item.setAttribute('aria-selected', String(active));
                        item.tabIndex = active ? 0 : -1;
                    });
                    modal.querySelector('[role="tabpanel"]').setAttribute('aria-labelledby', tab.id);
                    uploadBtn.hidden = searchMode === 'doc';
                    selectedPaths.clear();
                    results = [];
                    dragRestoreHelperText = '';
                    if (input instanceof HTMLInputElement) {
                        input.placeholder = getInputPlaceholder();
                        input.setAttribute('aria-label', searchMode === 'doc' ? __tmT("calendar.searchDocuments") : __tmT("task.searchAttachments"));
                    }
                    if (getInputText()) {
                        void runSearch();
                    } else {
                        setHelperText(getDefaultHelperText());
                        renderList(getModeEmptyText());
                    }
                    syncAddButton();
                };
                tab.onkeydown = ev => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
                    ev.preventDefault();
                    const next = ev.key === 'Home' ? 0 : ev.key === 'End' ? modeTabs.length - 1 : (index + (ev.key === 'ArrowRight' ? 1 : -1) + modeTabs.length) % modeTabs.length;
                    modeTabs[next].click();
                    modeTabs[next].focus();
                };
            });

            if (cancelBtn instanceof HTMLButtonElement) cancelBtn.onclick = () => {
                if (createBusy || locationBusy) return;
                if (createMode && !documentDraft.createdDocId) setCreateMode(false);
                else close(null);
            };
            if (addBtn instanceof HTMLButtonElement) addBtn.onclick = () => close(Array.from(selectedPaths));
            modal.onclick = (ev) => {
                if (ev.target === modal) close(null);
            };

            if (input instanceof HTMLInputElement) input.placeholder = getInputPlaceholder();
            setHelperText(getDefaultHelperText());
            renderList(getModeEmptyText());
            syncAddButton();
        });
    }

    function __tmBuildTaskDetailAttachmentSectionHtml(task, detailTip, options = {}) {
        const tip = typeof detailTip === 'function'
            ? detailTip
            : (label, tipOpts = {}) => __tmBuildTooltipAttrs(label, {
                side: 'bottom',
                ...((tipOpts && typeof tipOpts === 'object') ? tipOpts : {}),
            });
        const entries = __tmBuildTaskAttachmentEntries(__tmGetTaskAttachmentPaths(task));
        __tmHydrateTaskAttachmentBlockMetaForTask(task, entries);
        const opts = (options && typeof options === 'object') ? options : {};
        const collapseLimit = Math.max(1, Number(__TM_TASK_ATTACHMENT_DETAIL_COLLAPSE_COUNT) || 6);
        const canCollapse = entries.length > collapseLimit;
        const expanded = canCollapse ? opts.expanded === true : true;
        const hiddenCount = Math.max(0, entries.length - collapseLimit);
        const cardsHtml = entries.length
            ? entries.map((entry, index) => `
                <article class="tm-task-attachment-card" data-tm-detail-attachment-context="${esc(entry.path)}" ${index >= collapseLimit ? 'data-tm-attachment-extra="true"' : ''}>
                    <button type="button" class="tm-task-attachment-card__preview" data-tm-detail-attachment-open="${esc(entry.path)}"${tip(__tmT("task.openAttachment"), { ariaLabel: false })}>
                        ${__tmBuildTaskAttachmentThumbHtml(entry, { size: 'detail' })}
                    </button>
                    <div class="tm-task-attachment-card__body">
                        <button type="button" class="tm-task-attachment-card__name" data-tm-detail-attachment-open="${esc(entry.path)}"${tip(entry.name || entry.displayPath || entry.path, { ariaLabel: false })}>${esc(entry.name || entry.path)}</button>
                        <div class="tm-task-attachment-card__path">${esc(entry.displayPath || entry.path)}</div>
                    </div>
                    <div class="tm-task-attachment-card__actions">
                        <button type="button" class="bc-btn bc-btn--sm tm-task-attachment-card__action" data-tm-detail-attachment-move="-1" data-index="${index}" ${index === 0 ? 'disabled' : ''}${tip(__tmT("settings.moveUp3"), { ariaLabel: false })}>${__tmRenderLucideIcon('arrow-up')}</button>
                        <button type="button" class="bc-btn bc-btn--sm tm-task-attachment-card__action" data-tm-detail-attachment-move="1" data-index="${index}" ${index === entries.length - 1 ? 'disabled' : ''}${tip(__tmT("settings.moveDown3"), { ariaLabel: false })}>${__tmRenderLucideIcon('arrow-down')}</button>
                        <button type="button" class="bc-btn bc-btn--sm tm-task-attachment-card__action" data-tm-detail-attachment-remove data-index="${index}"${tip(__tmT("task.remove"), { ariaLabel: false })}>${__tmRenderLucideIcon('trash-2')}</button>
                    </div>
                </article>
            `).join('')
            : `<div class="tm-task-attachment-empty">${__tmT("task.dragAttachmentsHereOrPressCtrlVToPaste")}</div>`;
        return `
            <section class="tm-task-detail-section" data-tm-detail-collapsible-section data-tm-detail-attachment-section data-tm-expanded="${expanded ? 'true' : 'false'}" data-tm-attachment-count="${entries.length}">
                <div class="tm-task-detail-section-head">
                    <button type="button" class="tm-task-detail-section-toggle" data-tm-detail-section-toggle aria-expanded="true">
                        <span class="tm-task-detail-section-title">${__tmT("task.attachment")}</span>
                        <span class="tm-task-detail-section-chevron" aria-hidden="true">${__tmPhosphorBoldSvg('caret-down', { size: 14, className: 'tm-task-detail-section-chevron__svg' })}</span>
                    </button>
                    <div class="tm-task-detail-section-tools">
                        ${entries.length ? `<span class="tm-task-detail-section-count">${entries.length}</span>` : ''}
                        ${canCollapse ? `<button type="button" class="bc-btn bc-btn--sm tm-task-detail-attachment-toggle" data-tm-detail-attachment-toggle>${expanded ? __tmT("ai.collapse") : __tmT("task.showMore", { hiddenCount: hiddenCount })}</button>` : ''}
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-attachment-add" data-tm-detail-attachment-add>${__tmRenderLucideIcon('plus')}<span>${__tmT("task.addAttachment")}</span></button>
                    </div>
                </div>
                <div class="tm-task-detail-attachments-grid" data-tm-detail-attachments-grid>${cardsHtml}</div>
            </section>
        `;
    }

    function __tmGetWhiteboardStickyThemes() {
        return [
            { value: 'yellow', label: __tmT("task.yellow2") },
            { value: 'green', label: __tmT("task.green2") },
            { value: 'red', label: __tmT("task.red2") },
            { value: 'blue', label: __tmT("task.blue2") },
            { value: 'purple', label: __tmT("task.purple") },
        ];
    }

    function __tmNormalizeWhiteboardStickyTheme(value) {
        const raw = String(value || '').trim().toLowerCase();
        return __tmGetWhiteboardStickyThemes().some((item) => item.value === raw) ? raw : 'yellow';
    }

    function __tmIsWhiteboardStickyNote(note) {
        return !!(note && typeof note === 'object' && String(note.type || '').trim() === 'sticky');
    }

    function __tmBuildRemarkMarkdownToolbarHtml(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const toolAttr = String(opts.toolAttribute || 'data-tm-detail-remark-tool').trim() || 'data-tm-detail-remark-tool';
        const buttonClass = String(opts.buttonClass || 'bc-btn bc-btn--sm tm-task-detail-remark-toolbar-btn').trim() || 'bc-btn bc-btn--sm tm-task-detail-remark-toolbar-btn';
        const tooltipSide = String(opts.tooltipSide || 'top').trim() || 'top';
        const tools = [
            { action: 'outdent', title: __tmT("quickbar.outdent"), icon: 'text-outdent' },
            { action: 'indent', title: __tmT("quickbar.indent"), icon: 'text-indent' },
            { action: 'bold', title: __tmT("quickbar.bold"), icon: 'text-b' },
            { action: 'italic', title: __tmT("quickbar.italic"), icon: 'text-italic' },
            { action: 'bullet', title: __tmT("quickbar.bulletList"), icon: 'list-bullets' },
            { action: 'ordered', title: __tmT("quickbar.numberedList"), icon: 'list-numbers' },
            { action: 'code', title: __tmT("quickbar.inlineCode"), icon: 'code' },
            { action: 'link', title: __tmT("quickbar.link"), icon: 'link-simple' },
            { action: 'quote', title: __tmT("quickbar.quote"), icon: 'quotes' },
        ];
        if (opts.history === true) {
            tools.unshift(
                { action: 'undo', title: __tmT("quickbar.undoCtrlZ"), icon: 'arrow-u-up-left', history: true },
                { action: 'redo', title: __tmT("quickbar.redoCtrlShiftZ"), icon: 'arrow-u-up-right', history: true },
            );
        }
        return tools.map((tool) => `
            <button type="button"
                class="${esc(buttonClass)}"
                ${toolAttr}="${esc(tool.action)}"
                aria-label="${esc(tool.title)}" ${tool.history ? 'disabled' : ''}
                ${__tmBuildTooltipAttrs(tool.title, { side: tooltipSide, ariaLabel: false })}>${__tmRenderLucideIcon(tool.icon, '', { size: 16, style: 'width:16px;height:16px;' })}</button>
            ${tool.action === 'redo' ? '<span class="tm-remark-toolbar-separator" role="separator" aria-orientation="vertical"></span>' : ''}
        `).join('');
    }

    function __tmBuildTaskDetailRemarkToolbarHtml() {
        return __tmBuildRemarkMarkdownToolbarHtml({ history: true });
    }

    function __tmApplyRemarkMarkdownTool(textarea, action) {
        if (!(textarea instanceof HTMLTextAreaElement)) return false;
        const key = String(action || '').trim();
        if (!key) return false;
        if (key === 'undo' || key === 'redo') return __tmRestoreRemarkTextareaHistory(textarea, key);
        if (key === 'indent') return __tmAdjustRemarkIndent(textarea, false);
        if (key === 'outdent') return __tmAdjustRemarkIndent(textarea, true);
        if (key === 'bold') return __tmWrapRemarkSelection(textarea, '**');
        if (key === 'italic') return __tmWrapRemarkSelection(textarea, '*');
        if (key === 'code') return __tmWrapRemarkSelection(textarea, '`');
        if (key === 'link') return __tmInsertRemarkLinkTemplate(textarea);
        if (key === 'quote') return __tmToggleRemarkLinePrefix(textarea, '> ');
        if (key === 'bullet') return __tmToggleRemarkLinePrefix(textarea, '- ');
        if (key === 'ordered') return __tmToggleRemarkOrderedList(textarea);
        return false;
    }

    function __tmBindRemarkMarkdownToolbar(toolbar, textarea, options = {}) {
        if (!(toolbar instanceof HTMLElement) || !(textarea instanceof HTMLTextAreaElement)) return;
        const opts = (options && typeof options === 'object') ? options : {};
        const toolAttr = String(opts.toolAttribute || 'data-tm-detail-remark-tool').trim() || 'data-tm-detail-remark-tool';
        const bind = typeof opts.on === 'function'
            ? opts.on
            : (target, type, handler, listenerOptions) => {
                try { target.addEventListener(type, handler, listenerOptions); } catch (e) {}
            };
        const runApply = typeof opts.apply === 'function' ? opts.apply : (fn) => fn();
        const syncHistoryButtons = () => {
            const history = __tmGetRemarkTextareaHistoryState(textarea);
            ['undo', 'redo'].forEach((action) => {
                const button = toolbar.querySelector(`[${toolAttr}="${action}"]`);
                if (button instanceof HTMLButtonElement) button.disabled = !history[action === 'undo' ? 'canUndo' : 'canRedo'];
            });
        };
        bind(textarea, 'tm-remark-history-change', syncHistoryButtons);
        syncHistoryButtons();
        toolbar.querySelectorAll(`[${toolAttr}]`).forEach((button) => {
            if (!(button instanceof HTMLButtonElement)) return;
            bind(button, 'mousedown', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                if (typeof opts.onMouseDown === 'function') {
                    try { opts.onMouseDown(ev, button); } catch (e) {}
                }
            });
            bind(button, 'click', (ev) => {
                try { ev.preventDefault(); } catch (e) {}
                try { ev.stopPropagation(); } catch (e) {}
                const action = String(button.getAttribute(toolAttr) || '').trim();
                if (!action) return;
                if (typeof opts.onBeforeApply === 'function') {
                    try { opts.onBeforeApply(action, ev, button); } catch (e) {}
                }
                const changed = runApply(() => __tmApplyRemarkMarkdownTool(textarea, action), action, ev, button);
                if (typeof opts.onAfterApply === 'function') {
                    try { opts.onAfterApply(action, changed !== false, ev, button); } catch (e) {}
                }
            });
        });
    }

    function __tmBuildTaskDetailRemarkSectionHtml(remarkValue, detailTip) {
        const source = __tmNormalizeRemarkMarkdown(remarkValue);
        const previewHtml = __tmRenderRemarkMarkdown(source, { blockRefs: true });
        return `
            <section class="tm-task-detail-section" data-tm-detail-collapsible-section>
                <div class="tm-task-detail-section-head tm-task-detail-remark-head">
                    <div class="tm-task-detail-remark-head-main">
                        <button type="button" class="tm-task-detail-section-toggle" data-tm-detail-section-toggle aria-expanded="true">
                            <span class="tm-task-detail-section-title">${__tmT("kernel.note")}</span>
                            <span class="tm-task-detail-section-chevron" aria-hidden="true">${__tmPhosphorBoldSvg('caret-down', { size: 14, className: 'tm-task-detail-section-chevron__svg' })}</span>
                        </button>
                        <button type="button" class="bc-btn bc-btn--sm tm-task-detail-remark-toolbar-toggle" data-tm-detail-remark-toolbar-toggle aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.formattingTools")}"${detailTip(__tmT("task.formattingTools"), { ariaLabel: false })}>${__tmPhosphorBoldSvg('sliders-horizontal', { size: 16 })}</button>
                    </div>
                    <div class="tm-task-detail-remark-toolbar" data-tm-detail-remark-toolbar>${__tmBuildTaskDetailRemarkToolbarHtml()}</div>
                </div>
                <div class="tm-task-detail-remark-shell" data-tm-detail-remark-shell>
                    <div class="tm-task-detail-remark-preview" data-tm-detail-remark-preview>${previewHtml}</div>
                    <button type="button" class="tm-task-detail-remark-activator" data-tm-detail-remark-activator aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.editnote")}"></button>
                    <textarea class="bc-textarea tm-task-detail-remark tm-task-detail-remark-editor" data-tm-detail="remark" rows="1">${esc(source)}</textarea>
                </div>
            </section>
        `;
    }

    function __tmBuildTaskRepeatHistorySectionHtml(task, options = {}) {
        const history = __tmNormalizeTaskRepeatHistory(task?.repeatHistory || task?.repeat_history || '', { readOnly: true });
        if (!history.length) return '';
        const offset = Math.max(0, Number(options.offset) || 0);
        const limit = 50;
        const maxOccurrences = __tmGetTaskRepeatRule(task).maxOccurrences;
        const itemsHtml = history.slice(offset, offset + limit).map((item, pageIndex) => {
            const index = offset + pageIndex;
            const completedAt = String(item?.completedAt || '').trim();
            const totalOccurrences = item.totalOccurrences || maxOccurrences;
            const occurrenceText = totalOccurrences > 0
                ? __tmT("task.repeatOccurrenceLabel", {
                    occurrenceNumber: __tmResolveTaskRepeatHistoryOccurrenceNumber(task, item, index),
                    value2: `/${totalOccurrences}`,
                }) : '';
            const sourceStart = __tmNormalizeDateOnly(item?.sourceStart || '');
            const sourceDue = __tmNormalizeDateOnly(item?.sourceDue || '');
            const sourceText = sourceStart && sourceDue
                ? `${__tmFormatTaskTimeCompact(sourceStart)} - ${__tmFormatTaskTimeCompact(sourceDue)}`
                : (sourceDue ? __tmT("task.due", { value1: __tmFormatTaskTimeCompact(sourceDue) }) : (sourceStart ? __tmT("task.start", { value1: __tmFormatTaskTimeCompact(sourceStart) }) : __tmT("task.noDateRecorded")));
            const focus = Number(item.tomatoOccurrenceMinutes) || Math.round(Number(item.tomatoOccurrenceHours) * 60);
            const original = sourceDue || sourceStart;
            const date = completedAt ? __tmFormatTaskTime(completedAt) : __tmT("ai.completed");
            const meta = [occurrenceText,
                focus > 0 ? __tmT('task.repeatFocusMinutes', { minutes: focus }) : '',
                original && original !== __tmNormalizeDateOnly(completedAt) ? sourceText : '',
            ].filter(Boolean).join(' · ');
            return `
                <div class="tm-task-detail-history-item">
                    <div class="tm-task-detail-history-main">${esc(date)}${meta ? `<span> · ${esc(meta)}</span>` : ''}</div>
                    <button type="button" class="tm-task-detail-history-delete" data-tm-detail-repeat-history-delete="${esc(item.id || completedAt || String(index))}"
                        aria-label="${esc([__tmT('task.deleteRecord'), date, occurrenceText].filter(Boolean).join(' '))}" title="${esc(__tmT('task.deleteRecord'))}">${__tmPhosphorBoldSvg('trash', { size: 14 })}</button>
                </div>
            `;
        }).join('');
        const more = offset + limit < history.length
            ? `<button type="button" class="b3-button b3-button--outline" data-tm-repeat-history-more="${offset + limit}">${__tmT("task.showMoreRecords", { value1: Math.min(limit, history.length - offset - limit) })}</button>` : '';
        if (options.itemsOnly) return itemsHtml + more;
        return `
            <section class="tm-task-detail-section" data-tm-detail-collapsible-section>
                <div class="tm-task-detail-section-head">
                    <button type="button" class="tm-task-detail-section-toggle" data-tm-detail-section-toggle aria-expanded="true">
                        <span class="tm-task-detail-section-title">${__tmT("task.recurrenceHistory")}</span>
                        <span class="tm-task-detail-section-chevron" aria-hidden="true">${__tmPhosphorBoldSvg('caret-down', { size: 14, className: 'tm-task-detail-section-chevron__svg' })}</span>
                    </button>
                    <div class="tm-task-detail-section-tools">
                        <span class="tm-task-detail-section-count">${history.length}</span>
                    </div>
                </div>
                <div class="tm-task-detail-history-list tm-task-detail-history-list--repeat">${itemsHtml}${more}</div>
            </section>
        `;
    }

    function __tmBuildTaskCheckinHistorySectionHtml(task) {
        if (typeof __tmIsCheckinTask !== 'function' || !__tmIsCheckinTask(task)) return '';
        const history = typeof __tmGetTaskCheckinHistory === 'function' ? __tmGetTaskCheckinHistory(task) : [];
        const rows = history.slice().sort((a, b) => String(b.scheduledDate).localeCompare(String(a.scheduledDate))).map((entry) => {
            const date = String(entry?.scheduledDate || '').trim();
            const checkedAt = String(entry?.checkedAt || '').trim();
            return `<div class="tm-task-detail-history-item"><div class="tm-task-detail-history-head"><div class="tm-task-detail-history-main">${__tmT("task.checkedIn", { date: esc(date) })}</div><button type="button" class="tm-task-detail-history-delete" data-tm-detail-checkin-toggle="${esc(date)}">${__tmT("common.cancel")}</button></div><div class="tm-task-detail-history-sub">${__tmT("task.recordedAt", { value1: esc(checkedAt ? __tmFormatTaskTime(checkedAt) : __tmT("task.unknownTime")) })}</div></div>`;
        }).join('');
        return `<section class="tm-task-detail-section" data-tm-detail-collapsible-section data-tm-detail-checkin-section><div class="tm-task-detail-section-head"><button type="button" class="tm-task-detail-section-toggle" data-tm-detail-section-toggle aria-expanded="false"><span class="tm-task-detail-section-title">${__tmT("task.checkInRecords")}</span><span class="tm-task-detail-section-chevron" aria-hidden="true">${__tmPhosphorBoldSvg('caret-down', { size: 14, className: 'tm-task-detail-section-chevron__svg' })}</span></button><div class="tm-task-detail-section-tools"><span class="tm-task-detail-section-count">${history.length}</span></div></div><div class="tm-task-detail-history-list" hidden>${rows || `<div class="tm-task-detail-history-sub">${__tmT("task.noCheckInRecordsYetPlannedDaysShowIn")}</div>`}</div></section>`;
    }
