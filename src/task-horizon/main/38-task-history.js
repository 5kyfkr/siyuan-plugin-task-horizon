    function __tmBuildTaskHistoryEntries(op, result) {
        const data = op?.data;
        if (!op?.id || !data) return [];
        const time = Date.now();
        const docName = (id, task) => {
            const doc = id ? __tmFindDocMetaById(id) : null;
            return String(task?.docName || task?.doc_name || task?.documentName
                || (doc ? __tmGetDocDisplayName(doc) : '')).slice(0, 180);
        };
        const entry = (taskId, task, doc, detail, id = op.id) => ({
            id, taskId, time, doc,
            title: String(task?.title || task?.content || '').slice(0, 300),
            ...detail,
        });
        const moveEntry = (item, snapshot, batch = false) => {
            const placement = item?.placement;
            if (item?.authoritative !== true || item.changed === false || !placement?.taskId) return null;
            const before = __tmNormalizeQueuedTaskPlacement(item.previousPlacement, placement.taskId);
            if (before && ['documentId', 'parentListId', 'previousSiblingId', 'nextSiblingId']
                .every(field => before[field] === placement[field])) return null;
            const origin = before?.documentId || snapshot?.docId || op.docId;
            const target = placement.documentId;
            const destination = docName(target, item.task);
            const source = docName(origin, snapshot?.docId === origin ? snapshot.task : null);
            const task = item.task?.title || item.task?.content ? item.task : snapshot?.task;
            const id = batch ? `${op.id}:${placement.taskId}` : op.id;
            return entry(placement.taskId, task, origin === target ? destination || source : source,
                { kind: 'move', destination: origin === target ? '' : destination }, id);
        };
        switch (op.type) {
            case 'moveTask':
                return [moveEntry(result, data.snapshot)].filter(Boolean);
            case 'batchMoveTasks':
                return (result?.results || []).map((item, index) => moveEntry(item, data.snapshots?.[index], true)).filter(Boolean);
            case 'deleteTask':
                return result?.deleted === true && !result.alreadyMissing && data.taskId ? [entry(data.taskId, data.snapshot?.task,
                    docName(data.snapshot?.docId || op.docId, data.snapshot?.task), { kind: 'delete' })] : [];
            case 'taskLifecycle': {
                if (result?.ok !== true || result.skipped || !result.taskId) return [];
                const kind = { archiveDeleted: 'recycle', restoreDeleted: 'restore' }[result.action];
                if (!kind) return [];
                const documentId = kind === 'recycle' ? result.originDocId : result.targetDocId;
                return [entry(result.taskId, result.historyTask || data.snapshot?.task,
                    docName(documentId, kind === 'recycle' ? result.historyTask : null), { kind })];
            }
        }
        const before = data.baseline;
        const after = result?.task;
        if (!data.taskId || result?.authoritative !== true || !before || !after) return [];
        if (op.type !== 'setDone' && !(op.type === 'taskPatch' && Object.hasOwn(data.patch || {}, 'customStatus'))) return [];
        if (data.nativeObserved || __tmGetTaskRepeatRule(before).enabled || __tmIsCheckinTask(before)) return [];
        const from = __tmResolveTaskStatusId(before);
        const to = __tmResolveTaskStatusId(after);
        if (!from || !to || from === to) return [];
        const label = id => String(__tmFindStatusOptionById(id)?.name || id).slice(0, 120);
        return [entry(String(after.id || before.id || data.taskId), after.title || after.content ? after : before,
            docName(after.docId || before.docId || op.docId, after), { from: label(from), to: label(to) })];
    }

    function __tmRecordTaskHistory(op, result) {
        const additions = __tmBuildTaskHistoryEntries(op, result);
        if (!additions.length) return;
        const { key } = __tmReadPendingTaskHistory();
        void __tmWithDerivedCacheWriteLock(key, () => {
            const pending = __tmReadPendingTaskHistory();
            const entries = __tmMergeTaskHistoryEntries(additions, pending.entries);
            window.localStorage.setItem(key, JSON.stringify(entries));
            MetaStore.scheduleSave({ historyOnly: true });
        }).catch(error => console.warn('[task-horizon] task history staging failed', error));
    }

    function __tmTaskHistorySummary(entry) {
        const detail = {
            move: 'task.historyMoved', delete: 'task.historyDeleted',
            recycle: 'task.historyRecycled', restore: 'task.historyRestored',
        }[entry.kind];
        const action = detail ? __tmT(detail) : `${entry.from} → ${entry.to}`;
        const location = [entry.doc, entry.destination].filter(Boolean).join(' → ');
        return [action, location].filter(Boolean).join(' · ');
    }

    async function __tmShowTaskHistory(origin) {
        if (document.querySelector('dialog.tm-task-history[open]')) return;
        const dialog = document.createElement('dialog');
        dialog.className = 'tm-task-history';
        dialog.classList.toggle('tm-task-history--sheet', __tmIsRuntimeMobileClient() || __tmHostUsesMobileUI());
        const title = __tmT('task.history');
        dialog.setAttribute('aria-label', title);
        dialog.innerHTML = `<header class="tm-task-history__header">
            <h2>${esc(title)}</h2>
            <form method="dialog"><button type="submit" class="b3-button b3-button--text" autofocus aria-label="${esc(__tmT('task.closePopup'))}">${__tmRenderLucideIcon('x')}</button></form>
        </header><div class="tm-task-history__body"></div>`;
        const body = dialog.querySelector('.tm-task-history__body');
        const listMessage = key => `<p class="tm-task-history__message" role="status">${esc(__tmT(key))}</p>`;
        const dayKey = time => __tmFormatDateKeyFromDate(new Date(time));
        const today = dayKey(Date.now());
        const yesterday = __tmShiftDateKeyByDays(today, -1);
        const locale = globalThis.__taskHorizonHostBridge?.i18n?.locale || undefined;
        const localDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
        const localTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        body.innerHTML = listMessage('task.loading');
        dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
        const manager = state.modal;
        let unstack;
        const show = () => {
            dialog.returnValue = '';
            document.body.append(dialog);
            dialog.showModal();
            unstack = __tmModalStackBind(() => dialog.close());
        };
        dialog.addEventListener('close', () => {
            if (dialog.open) return;
            unstack();
            dialog.remove();
            if (!dialog.returnValue && origin?.isConnected) origin.focus({ preventScroll: true });
        });
        show();

        let entries;
        try {
            entries = await MetaStore.readTaskHistory();
        } catch (e) {
            if (dialog.open) body.innerHTML = listMessage('task.historyReadFailed');
            return;
        }
        if (!dialog.open) return;
        body.innerHTML = entries.length ? '' : listMessage('task.historyEmpty');
        const groups = new Map();
        entries.forEach((entry, index) => {
            const day = dayKey(entry.time);
            if (!groups.has(day)) groups.set(day, []);
            groups.get(day).push({ entry, index });
        });
        for (const [day, items] of groups) {
            const heading = day === today ? __tmT('common.today') : day === yesterday
                ? __tmT('task.historyYesterday') : localDate.format(items[0].entry.time);
            body.insertAdjacentHTML('beforeend', `<section class="tm-task-history__day"><h3>${esc(heading)}</h3><ol>${items.map(({ entry, index }) => {
                const name = entry.title || __tmT('task.historyUntitled');
                const time = new Date(entry.time).toISOString();
                const summary = __tmTaskHistorySummary(entry);
                const record = `<time datetime="${time}">${esc(localTime.format(entry.time))}</time>
                    <span class="tm-task-history__entry"><strong title="${__tmEscAttr(name)}">${esc(name)}</strong>
                    <span class="tm-task-history__summary" title="${__tmEscAttr(summary)}">${esc(summary)}</span></span>`;
                const canOpen = entry.kind !== 'delete';
                const details = canOpen ? `<button type="button" class="tm-task-history__record tm-task-history__details"
                    data-task-history-action="detail" aria-haspopup="dialog"
                    aria-label="${__tmEscAttr(__tmT('task.historyOpenDetails', { name }))}">${record}</button>`
                    : `<div class="tm-task-history__record">${record}</div>`;
                const locate = canOpen ? `<button type="button" class="b3-button b3-button--text tm-task-history__locate"
                    data-task-history-action="locate" title="${__tmEscAttr(__tmT('task.historyLocate'))}"
                    aria-label="${__tmEscAttr(__tmT('task.historyLocateTask', { name }))}">${__tmRenderLucideIcon('arrow-up-right')}</button>` : '';
                return `<li data-task-history-index="${index}"${canOpen ? ' class="tm-task-history__row--interactive"' : ''}>
                    ${details}${locate}${canOpen ? '<div class="tm-task-history__feedback" role="status" hidden></div>' : ''}</li>`;
            }).join('')}</ol></section>`);
        }
        let openingTask = false;
        body.addEventListener('click', async event => {
            const button = event.target.closest?.('[data-task-history-action]');
            if (!button || openingTask) return;
            const row = button.closest('[data-task-history-index]');
            const entry = entries[Number(row.dataset.taskHistoryIndex)];
            if (!entry) return;
            const openDetail = button.dataset.taskHistoryAction === 'detail';
            const feedback = row.querySelector('.tm-task-history__feedback');
            openingTask = true;
            button.setAttribute('aria-disabled', 'true');
            feedback.hidden = true;
            let errorKey = openDetail ? 'task.historyOpenDetailsFailed' : 'task.historyLocateFailed';
            try {
                const taskId = __tmResolveOptimisticTaskId(entry.taskId) || entry.taskId;
                const info = await API.call('/api/block/getBlockInfo', { id: taskId });
                if (!dialog.open) return;
                if (info?.code === 0 && info.data?.rootID) {
                    let scrollTop = 0;
                    const opened = openDetail
                        ? await window.tmOpenTaskDetail(taskId, event, {
                            forceStandalone: true,
                            source: 'task-history',
                            canShowStandalone: () => dialog.open,
                            onStandaloneClosed: () => {
                                if ((manager && !state.modal?.isConnected) || document.querySelector('dialog.tm-task-history[open]')) return;
                                show();
                                body.scrollTop = scrollTop;
                                button.focus({ preventScroll: true });
                            },
                        })
                        : await window.tmJumpToTask(taskId);
                    if (opened && dialog.open) {
                        scrollTop = body.scrollTop;
                        dialog.close(openDetail ? 'details' : 'located');
                        unstack();
                        if (openDetail) document.querySelector('#tm-task-detail-overlay [data-tm-detail="close"]')?.focus({ preventScroll: true });
                        return;
                    }
                } else if (info?.code === 0 || info?.code === -1) {
                    errorKey = 'task.historyTaskUnavailable';
                }
            } catch (e) {
            } finally {
                openingTask = false;
                button.removeAttribute('aria-disabled');
            }
            if (!dialog.open) return;
            feedback.hidden = false;
            feedback.textContent = __tmT(errorKey);
        });
    }
