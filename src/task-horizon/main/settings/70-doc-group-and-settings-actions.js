    window.tmRenameHeadingGroup = async function(docId, headingId) {
        const did = String(docId || '').trim();
        const hid = String(headingId || '').trim();
        if (!__tmIsLikelyBlockId(did) || !__tmIsLikelyBlockId(hid)) return false;
        try {
            const current = await __tmReadHeadingGroupBlock(hid);
            const input = await showPrompt(__tmT("settings.renameHeadingGroup"), __tmT("settings.enterTheNewHeadingName"), current.text);
            if (input === null) return false;
            const name = String(input || '').trim();
            if (!name || /[\r\n]/.test(name)) {
                hint(__tmT("settings.theHeadingNameCannotBeEmptyOrContainLine"), 'warning');
                return false;
            }
            if (name === current.text) return false;
            if (!await __tmWaitForGlobalUnlock(8000)) {
                hint(__tmT("settings.tasksAreSyncingTryAgainShortly"), 'warning');
                return false;
            }
            const latest = await __tmReadHeadingGroupBlock(hid);
            if (latest.text !== current.text) throw new Error(__tmT("settings.theHeadingWasChangedReopenTheMenu"));
            latest.content.textContent = name;
            await __tmRunInTaskWriterContext('heading-group-rename', () =>
                __tmBackendAdapter.updateBlock(hid, latest.block.outerHTML, 'dom'));
            await __tmFlushSqlTransactionsSafe('heading-group-rename');
            const saved = await __tmReadHeadingGroupBlock(hid);
            if (saved.text !== name || saved.level !== latest.level) throw new Error(__tmT("settings.headingSaveValidationFailedRefreshAndTryAgain"));
            try {
                await __tmWarmKanbanDocHeadings([did], { force: true });
                const refreshed = await __tmRefreshAffectedDocsIncrementally({
                    docIds: [did], forceDocRefresh: true, committed: true,
                    withFilters: true, allowCalendar: true, preserveRenderWindow: true,
                    deferIfDetailBusy: false, reason: 'heading-group-rename',
                });
                if (!refreshed && !await __tmRefreshCore({
                    silent: true, skipSharedStateReload: true, deferIfDetailBusy: false,
                    reason: 'heading-group-rename',
                })) {
                    hint(__tmT("settings.headingSavedRefreshTheViewManually"), 'warning');
                    return true;
                }
            } catch (e) {
                hint(__tmT("settings.headingSavedButTheViewRefreshFailedRefreshManually"), 'warning');
                return true;
            }
            hint(__tmT("settings.headingRenamed"), 'success');
            return true;
        } catch (e) {
            hint(__tmT("settings.failedToRenameTheHeading", { message: e.message }), 'error');
            return false;
        }
    };

    async function __tmSaveDocTabCustomGroups(nextGroups, options = {}) {
        const previousGroupIds = __tmGetDocTabCustomGroups().map((group) => group.id);
        SettingsStore.data.docTabCustomGroups = __tmNormalizeDocTabCustomGroups(nextGroups);
        const nextIds = new Set(SettingsStore.data.docTabCustomGroups.map((group) => group.id));
        __tmRemoveWhiteboardScopes(previousGroupIds.filter((id) => !nextIds.has(id)).map(__tmBuildDocTabCustomGroupActiveId));
        let activeDocTabGroupReset = false;
        let activeDocTabGroupAffected = false;
        try {
            const activeGroupId = typeof __tmParseDocTabCustomGroupActiveId === 'function'
                ? __tmParseDocTabCustomGroupActiveId(state.activeDocId)
                : '';
            if (activeGroupId) {
                activeDocTabGroupAffected = true;
                const docIds = __tmGetDocTabCustomGroupDocIdSet(activeGroupId, {
                    currentGroupId: SettingsStore?.data?.currentGroupId || 'all',
                    docs: state.taskTree || []
                });
                if (!(docIds instanceof Set) || !docIds.size) {
                    state.activeDocId = 'all';
                    activeDocTabGroupReset = true;
                }
            }
        } catch (e) {}
        await SettingsStore.save();
        try { globalThis.__taskHorizonQuickbarInvalidateCustomFieldScope?.(); } catch (e) {}
        if (activeDocTabGroupReset || activeDocTabGroupAffected) {
            try { __tmRecomputeTaskProjection({ reason: 'doc-group-settings' }); } catch (e) {}
        }
        if (state.modal && document.body.contains(state.modal)) {
            try { render(); } catch (e) {}
        }
        if (options?.refreshSettings !== false && state.settingsModal && document.body.contains(state.settingsModal)) {
            try { showSettings(); } catch (e) {}
        }
        if (state.docTabCustomGroupSettingsModal && document.body.contains(state.docTabCustomGroupSettingsModal)) {
            try { __tmRenderDocTabCustomGroupSettingsModal(); } catch (e) {}
        }
        return SettingsStore.data.docTabCustomGroups;
    }

    function __tmCreateDocTabCustomGroupId() {
        const existing = new Set(__tmGetDocTabCustomGroups().map((group) => String(group?.id || '').trim()).filter(Boolean));
        let id = '';
        do {
            id = `tabg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        } while (existing.has(id));
        return id;
    }

    function __tmFindDocTabCustomGroup(groups, groupId) {
        const gid = String(groupId || '').trim();
        if (!gid) return null;
        return (Array.isArray(groups) ? groups : []).find((group) => String(group?.id || '').trim() === gid) || null;
    }

    function __tmIsEditableDocTabCustomGroupForCurrentScope(group) {
        return !!(group && typeof __tmIsDocTabCustomGroupInScope === 'function'
            && __tmIsDocTabCustomGroupInScope(group, __tmGetCurrentDocTabCustomGroupScopeId()));
    }

    function __tmFindEditableDocTabCustomGroup(groups, groupId) {
        const group = __tmFindDocTabCustomGroup(groups, groupId);
        return __tmIsEditableDocTabCustomGroupForCurrentScope(group) ? group : null;
    }

    function __tmGetDocTabCustomGroupCurrentTabBarEntry(groupId) {
        const gid = String(groupId || '').trim();
        if (!gid || typeof __tmBuildDocTabGroupedView !== 'function') return null;
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const visibleDocs = typeof __tmGetVisibleDocTabsForCurrentGroup === 'function'
            ? __tmGetVisibleDocTabsForCurrentGroup()
            : __tmSortDocEntriesForTabs(state.taskTree || [], currentGroupId);
        const view = __tmBuildDocTabGroupedView(visibleDocs, {
            currentGroupId,
            activeDocId: state.activeDocId
        });
        return (Array.isArray(view?.groups) ? view.groups : [])
            .find((entry) => String(entry?.id || '').trim() === gid) || null;
    }

    function __tmIsDocTabCustomGroupShownInCurrentTabBar(groupId) {
        return !!__tmGetDocTabCustomGroupCurrentTabBarEntry(groupId);
    }

    function __tmIsDocShownInDocTabCustomGroupCurrentTabBar(docId, groupId) {
        const id = String(docId || '').trim();
        if (!id) return false;
        const entry = __tmGetDocTabCustomGroupCurrentTabBarEntry(groupId);
        return (Array.isArray(entry?.members) ? entry.members : [])
            .some((member) => String(member?.id || '').trim() === id);
    }

    function __tmHintPinnedDocTabCustomGroupPlacement(docId, groupId, actionText = __tmT("settings.addedToTheTabGroup")) {
        const id = String(docId || '').trim();
        const gid = String(groupId || '').trim();
        if (!id || !gid || typeof __tmIsDocPinnedInGroup !== 'function') return false;
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (!__tmIsDocPinnedInGroup(id, currentGroupId)) return false;
        const docShown = __tmIsDocShownInDocTabCustomGroupCurrentTabBar(id, gid);
        const groupShown = __tmIsDocTabCustomGroupShownInCurrentTabBar(gid);
        try {
            const suffix = docShown
                ? __tmT("settings.willSortFirstWithinTheTabGroup")
                : (groupShown ? __tmT("settings.willSortFirstWithinTheTabGroupAfterThe") : __tmT("settings.willSortFirstInTheGroupOnceShown"));
            const isExisting = /^该文档已/.test(actionText);
            hint(__tmT("settings.thisTabIsPinned", { value1: isExisting ? 'ℹ' : '✅', actionText: actionText, suffix: suffix }), isExisting ? 'info' : 'success');
        } catch (e) {}
        return true;
    }

    function __tmResolveDocTabCustomGroupSettingsActiveId(preferredId = '') {
        const groups = __tmGetDocTabCustomGroupsForDocGroup();
        const preferred = String(preferredId || '').trim();
        const fromState = String(state.docTabCustomGroupSettingsActiveGroupId || '').trim();
        const fromActiveTab = typeof __tmParseDocTabCustomGroupActiveId === 'function'
            ? __tmParseDocTabCustomGroupActiveId(state.activeDocId)
            : '';
        const candidates = [preferred, fromState, fromActiveTab]
            .map((id) => String(id || '').trim())
            .filter(Boolean);
        let id = candidates.find((candidate) => groups.some((group) => String(group?.id || '').trim() === candidate)) || '';
        if (!id && groups.length) id = String(groups[0]?.id || '').trim();
        state.docTabCustomGroupSettingsActiveGroupId = id;
        return id;
    }

    function __tmGetDocTabCustomGroupSettingsDocs() {
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const rawDocs = typeof __tmGetVisibleDocTabsForCurrentGroup === 'function'
            ? __tmGetVisibleDocTabsForCurrentGroup()
            : __tmSortDocEntriesForTabs(state.taskTree || [], currentGroupId);
        const metaMap = __tmBuildDocTabGroupDocMetaMap(rawDocs);
        const docs = (Array.isArray(rawDocs) ? rawDocs : [])
            .map((doc) => {
                const id = String(doc?.id || '').trim();
                return id ? { ...(metaMap.get(id) || doc || {}), id } : null;
            })
            .filter(Boolean);
        return typeof __tmSortDocTabCustomGroupMembersForMenu === 'function'
            ? __tmSortDocTabCustomGroupMembersForMenu(docs, rawDocs, { currentGroupId })
            : docs;
    }

    function __tmGetDocTabCustomGroupSettingsContextName() {
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (currentGroupId === 'all') return __tmT("task.allDocuments");
        const group = (Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [])
            .find((item) => String(item?.id || '').trim() === currentGroupId);
        return __tmResolveDocGroupName(group) || __tmT("settings.currentDocumentGroup");
    }

    function __tmCloseDocTabCustomGroupSettingsModal() {
        try { state.__docTabCustomGroupSettingsUnstack?.(); } catch (e) {}
        state.__docTabCustomGroupSettingsUnstack = null;
        try { state.docTabCustomGroupSettingsModal?.remove?.(); } catch (e) {}
        state.docTabCustomGroupSettingsModal = null;
    }

    function __tmRenderDocTabCustomGroupSettingsModal() {
        const modal = state.docTabCustomGroupSettingsModal;
        if (!(modal instanceof HTMLElement)) return;
        const allGroups = __tmGetDocTabCustomGroups();
        const groups = __tmGetDocTabCustomGroupsForDocGroup();
        const foreignGroupCount = Math.max(0, allGroups.length - groups.length);
        const activeGroupId = __tmResolveDocTabCustomGroupSettingsActiveId();
        const activeGroup = __tmFindDocTabCustomGroup(groups, activeGroupId);
        const contextName = __tmGetDocTabCustomGroupSettingsContextName();
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const docs = __tmGetDocTabCustomGroupSettingsDocs();
        const currentDocIds = new Set(docs.map((doc) => String(doc?.id || '').trim()).filter(Boolean));
        const entries = Array.isArray(activeGroup?.entries) ? activeGroup.entries : [];
        const directEntryByDocId = new Map(entries.map((entry) => [String(entry?.id || '').trim(), entry]).filter(([id]) => !!id));
        const expanded = activeGroup ? __tmExpandDocTabCustomGroup(activeGroup, docs) : new Map();
        const activeGroupName = String(activeGroup?.name || '').trim() || __tmT("task.untitledTabGroup");
        const activeGroupColor = activeGroup && typeof __tmGetDocTabCustomGroupColor === 'function'
            ? __tmGetDocTabCustomGroupColor(activeGroup)
            : 'var(--tm-primary-color)';
        const activeGroupHasCustomColor = !!__tmNormalizeHexColor(activeGroup?.color || activeGroup?.tabColor || activeGroup?.bgColor, '');
        const previousBox = modal.querySelector('.tm-doc-tab-group-settings-box');
        const previousActiveGroupId = String(previousBox?.getAttribute?.('data-tm-doc-tab-settings-active-group-id') || '').trim();
        const shouldRestoreScroll = !previousActiveGroupId || previousActiveGroupId === activeGroupId;
        const previousScroll = shouldRestoreScroll ? {
            sidebarTop: Number(modal.querySelector('.tm-doc-tab-group-settings-sidebar')?.scrollTop) || 0,
            mainTop: Number(modal.querySelector('.tm-doc-tab-group-settings-main')?.scrollTop) || 0,
            listTop: Number(modal.querySelector('.tm-doc-tab-group-settings-list')?.scrollTop) || 0,
        } : null;
        const groupsHtml = groups.length ? groups.map((group, index) => {
            const gid = String(group?.id || '').trim();
            if (!gid) return '';
            const name = String(group?.name || '').trim() || __tmT("task.untitledTabGroup");
            const count = Array.isArray(group?.entries) ? group.entries.length : 0;
            const isFirst = index <= 0;
            const isLast = index >= groups.length - 1;
            return `
                <div class="tm-doc-tab-group-settings-group-row">
                    <button type="button" class="tm-doc-tab-group-settings-group${gid === activeGroupId ? ' is-active' : ''}" onclick="tmSelectDocTabCustomGroupSettingsGroup('${escSq(gid)}')">
                        <span>${esc(name)}</span>
                        <small>${count}</small>
                    </button>
                    <div class="tm-doc-tab-group-settings-sort">
                        <button type="button" class="tm-doc-tab-group-settings-sort-btn" onclick="tmMoveDocTabCustomGroup('${escSq(gid)}', -1, event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("settings.moveUp3")}" aria-label="${esc(__tmT("settings.moveTabGroupUp", { name: name }))}" ${isFirst ? 'disabled' : ''}>${__tmRenderLucideIcon('arrow-up', '', { size: 12 })}</button>
                        <button type="button" class="tm-doc-tab-group-settings-sort-btn" onclick="tmMoveDocTabCustomGroup('${escSq(gid)}', 1, event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("settings.moveDown3")}" aria-label="${esc(__tmT("settings.moveTabGroupDown", { name: name }))}" ${isLast ? 'disabled' : ''}>${__tmRenderLucideIcon('arrow-down', '', { size: 12 })}</button>
                    </div>
                </div>
            `;
        }).join('') : `
            <div class="tm-doc-tab-group-settings-empty">${__tmT("settings.noTabGroups")}</div>
        `;
        const foreignGroupsHtml = foreignGroupCount ? `
            <div class="tm-doc-tab-group-settings-scope-note">${__tmT("settings.anotherTabGroupsBelongToOtherDocumentGroupsAnd", { foreignGroupCount: foreignGroupCount })}</div>
        ` : '';
        const rowsHtml = activeGroup ? (docs.length ? docs.map((doc) => {
            const docId = String(doc?.id || '').trim();
            if (!docId) return '';
            const treeGuideHtml = typeof __tmRenderDocTabGroupTreeGuide === 'function'
                ? __tmRenderDocTabGroupTreeGuide(doc.__tmDocTabGroupMenuLineParts)
                : '';
            const directEntry = directEntryByDocId.get(docId) || null;
            const relation = expanded.get(docId) || null;
            const inherited = !!(relation && relation.direct === false);
            const includeChildren = !!directEntry?.includeChildren;
            const childDocs = __tmGetDocTabChildDocs(docId, docs).filter((child) => String(child?.id || '').trim() !== docId);
            const childDocsInCurrentTabs = childDocs.filter((child) => currentDocIds.has(String(child?.id || '').trim()));
            const docName = __tmGetDocDisplayName(doc, doc.name || __tmT("kernel.untitledDocument"));
            const inheritedFromId = inherited ? String(relation?.entryId || '').trim() : '';
            const inheritedFromName = inheritedFromId
                ? __tmGetDocDisplayName(inheritedFromId, __tmGetDocRawName(inheritedFromId, inheritedFromId))
                : '';
            const pinned = __tmIsDocPinnedInGroup(docId, currentGroupId);
            return `
                <div class="tm-doc-tab-group-settings-row${directEntry ? ' is-direct' : ''}${inherited ? ' is-inherited' : ''}${pinned ? ' is-pinned' : ''}">
                    <div class="tm-doc-tab-group-settings-tree">${treeGuideHtml}</div>
                    <div class="tm-doc-tab-group-settings-card">
                        <label class="tm-doc-tab-group-settings-check">
                            <input class="b3-switch fn__flex-center" type="checkbox" ${directEntry ? 'checked' : ''} onchange="tmToggleDocTabCustomGroupDocIncluded('${escSq(activeGroupId)}', '${escSq(docId)}', this.checked)">
                        </label>
                        <div class="tm-doc-tab-group-settings-doc">
                            <div class="tm-doc-tab-group-settings-doc-main">
                                ${__tmRenderDocIcon(doc, { size: 14 })}
                                <span title="${esc(docName)}">${esc(docName)}</span>
                                ${directEntry ? `<em>${__tmT("settings.addedDirectly")}</em>` : ''}
                                ${inherited ? `<em>${__tmT("settings.inheritedFrom", { value1: esc(inheritedFromName || __tmT("task.inheritedFromParent")) })}</em>` : ''}
                                ${pinned ? `<em>${__tmT("settings.pinnedSortsFirstInTheGroup")}</em>` : ''}
                            </div>
                            <div class="tm-doc-tab-group-settings-doc-sub">
                                ${childDocsInCurrentTabs.length
                                    ? __tmT("settings.inTheCurrentTabsSubdocuments", { length: childDocsInCurrentTabs.length, value2: includeChildren ? __tmT("settings.collectedIntoTheGroupTogetherWithThisDocument") : '' })
                                    : __tmT("settings.noSubdocumentsDetectedInTheCurrentTabs")}
                            </div>
                        </div>
                        <label class="tm-doc-tab-group-settings-child-toggle${directEntry ? '' : ' is-disabled'}">
                            <input class="b3-switch fn__flex-center" type="checkbox" ${includeChildren ? 'checked' : ''} ${directEntry ? '' : 'disabled'} onchange="tmToggleDocTabCustomGroupEntryChildren('${escSq(activeGroupId)}', '${escSq(docId)}', this.checked)">
                            <span>${__tmT("settings.includeSubdocuments")}</span>
                        </label>
                    </div>
                </div>
            `;
        }).join('') : `
            <div class="tm-doc-tab-group-settings-empty">${__tmT("settings.thisDocumentGroupHasNoSelectableTabs")}</div>
        `) : `
            <div class="tm-doc-tab-group-settings-empty">${__tmT("settings.createATabGroupFirst")}</div>
        `;
        const externalEntries = activeGroup ? entries.filter((entry) => {
            const id = String(entry?.id || '').trim();
            return id && !currentDocIds.has(id);
        }) : [];
        const externalHtml = externalEntries.length ? `
            <div class="tm-doc-tab-group-settings-offscreen">
                <div class="tm-doc-tab-group-settings-section-title">${__tmT("settings.directMembersNotInTheCurrentTabBar")}</div>
                ${externalEntries.map((entry) => {
                    const docId = String(entry?.id || '').trim();
                    const docName = __tmGetDocDisplayName(docId, __tmGetDocRawName(docId, docId));
                    return `
                        <div class="tm-doc-tab-group-settings-offscreen-row">
                            <span>${esc(docName)}</span>
                            <small>${esc(docId.slice(0, 8))}...</small>
                            <button type="button" class="tm-btn tm-btn-danger" onclick="tmRemoveDocFromDocTabCustomGroup('${escSq(activeGroupId)}', '${escSq(docId)}')">${__tmT("task.remove")}</button>
                        </div>
                    `;
                }).join('')}
            </div>
        ` : '';

        modal.innerHTML = `
            <div class="tm-box tm-doc-tab-group-settings-box" data-tm-doc-tab-settings-active-group-id="${esc(activeGroupId)}" onclick="event.stopPropagation()">
                <div class="tm-header">
                    <div>
                        <div style="font-size:18px;font-weight:700;color:var(--tm-text-color);">${__tmT("settings.tabGroupSettings")}</div>
                        <div style="font-size:12px;color:var(--tm-secondary-text);margin-top:3px;">${__tmT("settings.currentDocumentGroupOnly", { contextName: esc(contextName) })}</div>
                    </div>
                    <button class="tm-btn tm-btn-gray" type="button" onclick="tmCloseDocTabCustomGroupSettings()">${__tmT("common.close")}</button>
                </div>
                <div class="tm-doc-tab-group-settings-layout">
                    <aside class="tm-doc-tab-group-settings-sidebar">
                        <button type="button" class="tm-btn tm-btn-primary" onclick="tmCreateDocTabCustomGroupFromSettings()" style="width:100%;justify-content:center;">${__tmT("settings.newTabGroup2")}</button>
                        <div class="tm-doc-tab-group-settings-groups">${groupsHtml}</div>
                        ${foreignGroupsHtml}
                    </aside>
                    <section class="tm-doc-tab-group-settings-main">
                        ${activeGroup ? `
                            <div class="tm-doc-tab-group-settings-toolbar">
                                <div class="tm-doc-tab-group-settings-title">
                                    <strong>${esc(activeGroupName)}</strong>
                                    <span>${__tmT("settings.directMembersSelectableTabs", { length: entries.length, length2: docs.length })}</span>
                                </div>
                                <div class="tm-doc-tab-group-settings-actions">
                                    <button type="button" class="tm-btn tm-btn-secondary tm-doc-tab-group-settings-color-btn" onclick="tmSetDocTabCustomGroupColor('${escSq(activeGroupId)}')" title="${globalThis.__taskHorizonHostBridge.i18n.html("settings.settingstabGroupColor")}">
                                        ${__tmRenderLucideIcon('brush-cleaning', '', { size: 13 })}
                                        <span class="tm-doc-tab-group-settings-color-swatch" style="background:${esc(activeGroupColor)}"></span>
                                        <span>${__tmT("calendar.color")}</span>
                                    </button>
                                    ${activeGroupHasCustomColor ? `<button type="button" class="tm-btn tm-btn-gray" onclick="tmResetDocTabCustomGroupColor('${escSq(activeGroupId)}')">${__tmT("settings.restoreAutomatic")}</button>` : ''}
                                    <button type="button" class="tm-btn tm-btn-secondary" onclick="tmRenameDocTabCustomGroup('${escSq(activeGroupId)}')">${__tmT("settings.rename")}</button>
                                    <button type="button" class="tm-btn tm-btn-danger" onclick="tmDeleteDocTabCustomGroup('${escSq(activeGroupId)}')">${__tmT("common.delete")}</button>
                                </div>
                            </div>
                            <div class="tm-doc-tab-group-settings-list">${rowsHtml}</div>
                            ${externalHtml}
                        ` : rowsHtml}
                    </section>
                </div>
                <style>
                    .tm-doc-tab-group-settings-box {
                        width: min(92vw, 880px);
                        height: min(82vh, 680px);
                        display: flex;
                        flex-direction: column;
                        overflow: hidden;
                    }
                    .tm-doc-tab-group-settings-layout {
                        display: grid;
                        grid-template-columns: 220px minmax(0, 1fr);
                        min-height: 0;
                        flex: 1;
                    }
                    .tm-doc-tab-group-settings-sidebar {
                        border-right: 1px solid var(--tm-border-color);
                        padding: 14px;
                        display: flex;
                        flex-direction: column;
                        gap: 12px;
                        min-width: 0;
                        overflow: auto;
                    }
                    .tm-doc-tab-group-settings-groups {
                        display: flex;
                        flex-direction: column;
                        gap: 6px;
                    }
                    .tm-doc-tab-group-settings-group-row {
                        display: grid;
                        grid-template-columns: minmax(0, 1fr) auto;
                        align-items: stretch;
                        gap: 6px;
                        min-width: 0;
                    }
                    .tm-doc-tab-group-settings-group {
                        border: 1px solid var(--tm-border-color);
                        background: var(--tm-bg-color);
                        color: var(--tm-text-color);
                        border-radius: 6px;
                        padding: 8px 9px;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 10px;
                        cursor: pointer;
                        min-width: 0;
                        text-align: left;
                    }
                    .tm-doc-tab-group-settings-group span {
                        min-width: 0;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        white-space: nowrap;
                    }
                    .tm-doc-tab-group-settings-group small {
                        color: var(--tm-secondary-text);
                        flex: 0 0 auto;
                    }
                    .tm-doc-tab-group-settings-group.is-active {
                        border-color: var(--tm-primary-color);
                        box-shadow: inset 0 0 0 1px var(--tm-primary-color);
                    }
                    .tm-doc-tab-group-settings-sort {
                        display: flex;
                        align-items: stretch;
                        gap: 4px;
                    }
                    .tm-doc-tab-group-settings-sort-btn {
                        width: 28px;
                        min-width: 28px;
                        border: 1px solid var(--tm-border-color);
                        border-radius: 6px;
                        background: var(--tm-bg-color);
                        color: var(--tm-secondary-text);
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        padding: 0;
                        cursor: pointer;
                    }
                    .tm-doc-tab-group-settings-sort-btn:hover:not(:disabled) {
                        background: var(--tm-hover-bg);
                        color: var(--tm-text-color);
                    }
                    .tm-doc-tab-group-settings-sort-btn:disabled {
                        cursor: not-allowed;
                        opacity: 0.42;
                    }
                    .tm-doc-tab-group-settings-sort-btn svg {
                        width: 12px;
                        height: 12px;
                        display: block;
                    }
                    .tm-doc-tab-group-settings-main {
                        min-width: 0;
                        min-height: 0;
                        display: flex;
                        flex-direction: column;
                        padding: 14px;
                        gap: 12px;
                        overflow: hidden;
                    }
                    .tm-doc-tab-group-settings-toolbar {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 12px;
                        flex-wrap: wrap;
                    }
                    .tm-doc-tab-group-settings-title {
                        display: flex;
                        flex-direction: column;
                        gap: 3px;
                        min-width: 0;
                    }
                    .tm-doc-tab-group-settings-title strong {
                        font-size: 15px;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        white-space: nowrap;
                    }
                    .tm-doc-tab-group-settings-title span,
                    .tm-doc-tab-group-settings-empty,
                    .tm-doc-tab-group-settings-section-title {
                        font-size: 12px;
                        color: var(--tm-secondary-text);
                    }
                    .tm-doc-tab-group-settings-actions {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        flex-wrap: wrap;
                    }
                    .tm-doc-tab-group-settings-color-btn {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 6px;
                        line-height: 1;
                    }
                    .tm-doc-tab-group-settings-color-btn svg {
                        display: block;
                        width: 13px;
                        height: 13px;
                        flex: 0 0 auto;
                        transform: translateY(-1px);
                    }
                    .tm-doc-tab-group-settings-color-swatch {
                        display: inline-block;
                        width: 14px;
                        height: 14px;
                        border-radius: 4px;
                        border: 1px solid color-mix(in srgb, var(--tm-text-color) 18%, transparent);
                        box-sizing: border-box;
                        flex: 0 0 auto;
                    }
                    .tm-doc-tab-group-settings-list {
                        min-height: 0;
                        overflow: auto;
                        display: flex;
                        flex-direction: column;
                        gap: 8px;
                        padding-right: 2px;
                    }
                    .tm-doc-tab-group-settings-row {
                        display: grid;
                        grid-template-columns: auto minmax(0, 1fr);
                        align-items: stretch;
                        gap: 6px;
                    }
                    .tm-doc-tab-group-settings-card {
                        display: grid;
                        grid-template-columns: 34px minmax(0, 1fr) auto;
                        align-items: center;
                        gap: 10px;
                        border: 1px solid var(--tm-border-color);
                        border-radius: 7px;
                        background: var(--tm-card-bg);
                        padding: 9px 10px;
                        min-width: 0;
                    }
                    .tm-doc-tab-group-settings-tree {
                        align-self: stretch;
                        display: flex;
                        align-items: stretch;
                        min-width: 0;
                    }
                    .tm-doc-tab-group-settings-tree .tm-doc-tab-tree-guide {
                        height: auto;
                        margin: 0;
                    }
                    .tm-doc-tab-group-settings-tree .tm-doc-tab-tree-guide-seg::before,
                    .tm-doc-tab-group-settings-tree .tm-doc-tab-tree-guide-seg::after {
                        content: none;
                        display: none;
                    }
                    .tm-doc-tab-group-settings-row.is-inherited .tm-doc-tab-group-settings-card {
                        background: color-mix(in srgb, var(--tm-primary-color) 5%, var(--tm-card-bg));
                    }
                    .tm-doc-tab-group-settings-check {
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }
                    .tm-doc-tab-group-settings-doc {
                        min-width: 0;
                        display: flex;
                        flex-direction: column;
                        gap: 4px;
                    }
                    .tm-doc-tab-group-settings-doc-main {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        min-width: 0;
                    }
                    .tm-doc-tab-group-settings-doc-main > span {
                        min-width: 0;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        white-space: nowrap;
                    }
                    .tm-doc-tab-group-settings-doc-main em {
                        font-style: normal;
                        flex: 0 0 auto;
                        font-size: 11px;
                        color: var(--tm-secondary-text);
                        background: var(--tm-hover-bg);
                        border-radius: 999px;
                        padding: 1px 6px;
                    }
                    .tm-doc-tab-group-settings-doc-sub {
                        font-size: 12px;
                        color: var(--tm-secondary-text);
                        line-height: 1.5;
                    }
                    .tm-doc-tab-group-settings-child-toggle {
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        font-size: 12px;
                        color: var(--tm-text-color);
                        white-space: nowrap;
                    }
                    .tm-doc-tab-group-settings-child-toggle.is-disabled {
                        color: var(--tm-secondary-text);
                        opacity: 0.62;
                    }
                    .tm-doc-tab-group-settings-offscreen {
                        border-top: 1px solid var(--tm-border-color);
                        padding-top: 10px;
                        display: flex;
                        flex-direction: column;
                        gap: 6px;
                    }
                    .tm-doc-tab-group-settings-offscreen-row {
                        display: grid;
                        grid-template-columns: minmax(0, 1fr) auto auto;
                        gap: 8px;
                        align-items: center;
                        font-size: 12px;
                    }
                    .tm-doc-tab-group-settings-offscreen-row span {
                        min-width: 0;
                        overflow: hidden;
                        text-overflow: ellipsis;
                        white-space: nowrap;
                    }
                    .tm-doc-tab-group-settings-offscreen-row small {
                        color: var(--tm-secondary-text);
                    }
                    .tm-doc-tab-group-settings-empty {
                        padding: 16px;
                        border: 1px dashed var(--tm-border-color);
                        border-radius: 8px;
                        background: var(--tm-rule-group-bg);
                    }
                    .tm-doc-tab-group-settings-scope-note {
                        padding: 10px;
                        border: 1px solid var(--tm-border-color);
                        border-radius: 7px;
                        background: var(--tm-rule-group-bg);
                        color: var(--tm-secondary-text);
                        font-size: 12px;
                        line-height: 1.5;
                    }
                    @media (max-width: 720px) {
                        .tm-doc-tab-group-settings-box {
                            width: 100vw;
                            height: 100dvh;
                            border-radius: 0;
                        }
                        .tm-doc-tab-group-settings-layout {
                            grid-template-columns: 1fr;
                            grid-template-rows: auto minmax(0, 1fr);
                        }
                        .tm-doc-tab-group-settings-sidebar {
                            border-right: 0;
                            border-bottom: 1px solid var(--tm-border-color);
                            max-height: 180px;
                        }
                        .tm-doc-tab-group-settings-row {
                            grid-template-columns: auto minmax(0, 1fr);
                        }
                        .tm-doc-tab-group-settings-card {
                            grid-template-columns: 34px minmax(0, 1fr);
                        }
                        .tm-doc-tab-group-settings-child-toggle {
                            grid-column: 2;
                            justify-self: start;
                        }
                    }
                </style>
            </div>
        `;
        if (previousScroll) {
            const restoreScroll = () => {
                const restore = (selector, top) => {
                    const el = modal.querySelector(selector);
                    if (!(el instanceof HTMLElement)) return;
                    const maxTop = Math.max(0, (Number(el.scrollHeight) || 0) - (Number(el.clientHeight) || 0));
                    el.scrollTop = Math.max(0, Math.min(Number(top) || 0, maxTop));
                };
                restore('.tm-doc-tab-group-settings-sidebar', previousScroll.sidebarTop);
                restore('.tm-doc-tab-group-settings-main', previousScroll.mainTop);
                restore('.tm-doc-tab-group-settings-list', previousScroll.listTop);
            };
            try { requestAnimationFrame(restoreScroll); } catch (e) { try { restoreScroll(); } catch (e2) {} }
            try { setTimeout(restoreScroll, 0); } catch (e) {}
        }
    }

    window.tmCreateDocTabCustomGroupWithDoc = async function(docId) {
        const id = String(docId || '').trim();
        if (!id) {
            hint(__tmT("settings.currentDocumentNotFound"), 'warning');
            return null;
        }
        const docName = __tmGetDocDisplayName(id, __tmGetDocRawName(id, __tmT("kernel.untitledDocument")));
        const name = await showPrompt(__tmT("settings.newTabGroup2"), __tmT("settings.enterTheTabGroupName"), docName || __tmT("settings.newTabGroup3"));
        if (name === null || name === undefined) return null;
        const groupName = String(name || '').trim();
        if (!groupName) {
            hint(__tmT("settings.theTabGroupNameCannotBeEmpty"), 'warning');
            return null;
        }
        const groups = __tmGetDocTabCustomGroups();
        const group = {
            id: __tmCreateDocTabCustomGroupId(),
            docGroupId: __tmGetCurrentDocTabCustomGroupScopeId(),
            name: groupName,
            showInTabBar: true,
            entries: [{ id, includeChildren: false }]
        };
        groups.push(group);
        state.docTabCustomGroupSettingsActiveGroupId = group.id;
        await __tmSaveDocTabCustomGroups(groups);
        const warned = __tmHintPinnedDocTabCustomGroupPlacement(id, group.id, __tmT("settings.createdTabGroup", { groupName: groupName }));
        if (!warned) hint(__tmT("settings.createdTabGroup2", { groupName: groupName }), 'success');
        return group;
    };

    window.tmCreateDocTabCustomGroupFromSettings = async function() {
        const name = await showPrompt(__tmT("settings.newTabGroup2"), __tmT("settings.enterTheTabGroupName"), __tmT("settings.newTabGroup3"));
        if (name === null || name === undefined) return null;
        const groupName = String(name || '').trim();
        if (!groupName) {
            hint(__tmT("settings.theTabGroupNameCannotBeEmpty"), 'warning');
            return null;
        }
        const groups = __tmGetDocTabCustomGroups();
        const group = {
            id: __tmCreateDocTabCustomGroupId(),
            docGroupId: __tmGetCurrentDocTabCustomGroupScopeId(),
            name: groupName,
            showInTabBar: true,
            entries: []
        };
        groups.push(group);
        state.docTabCustomGroupSettingsActiveGroupId = group.id;
        await __tmSaveDocTabCustomGroups(groups);
        hint(__tmT("settings.createdTabGroup3", { groupName: groupName }), 'success');
        return group;
    };

    window.tmAddDocToDocTabCustomGroup = async function(groupId, docId, includeChildren = false) {
        const gid = String(groupId || '').trim();
        const id = String(docId || '').trim();
        if (!gid || !id) return false;
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        if (!group) {
            hint(__tmT("task.theTabGroupWasNotFoundInTheCurrent"), 'warning');
            return false;
        }
        if (!Array.isArray(group.entries)) group.entries = [];
        const existing = group.entries.find((entry) => String(entry?.id || '').trim() === id);
        if (existing) {
            existing.includeChildren = !!(existing.includeChildren || includeChildren);
            await __tmSaveDocTabCustomGroups(groups);
            const warned = __tmHintPinnedDocTabCustomGroupPlacement(id, gid, __tmT("settings.theDocumentIsAlreadyIn", { value1: group.name || __tmT("task.untitledTabGroup") }));
            if (!warned) hint(__tmT("settings.theDocumentIsAlreadyIn2", { value1: group.name || __tmT("task.untitledTabGroup") }), 'info');
            return true;
        }
        group.entries.push({ id, includeChildren: !!includeChildren });
        await __tmSaveDocTabCustomGroups(groups);
        const warned = __tmHintPinnedDocTabCustomGroupPlacement(id, gid, __tmT("settings.addedToTabGroup", { value1: group.name || __tmT("task.untitledTabGroup") }));
        if (!warned) hint(__tmT("settings.addedToTabGroup2", { value1: group.name || __tmT("task.untitledTabGroup") }), 'success');
        return true;
    };

    window.tmAddDocTabCustomGroupEntryFromInput = async function(groupId, buttonEl) {
        const btn = buttonEl instanceof HTMLElement ? buttonEl : null;
        const input = btn?.parentElement?.querySelector?.('[data-tm-doc-tab-group-entry-input]');
        const docId = String(input?.value || '').trim();
        if (!docId) {
            hint(__tmT("settings.enterADocumentId"), 'warning');
            return;
        }
        const ok = await window.tmAddDocToDocTabCustomGroup?.(groupId, docId, false);
        if (ok && input) input.value = '';
    };

    window.tmRemoveDocFromDocTabCustomGroup = async function(groupId, docId) {
        const gid = String(groupId || '').trim();
        const id = String(docId || '').trim();
        if (!gid || !id) return false;
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        if (!group || !Array.isArray(group.entries)) return false;
        const before = group.entries.length;
        group.entries = group.entries.filter((entry) => String(entry?.id || '').trim() !== id);
        if (group.entries.length === before) {
            hint(__tmT("settings.theDocumentIsNotADirectMemberOfThe"), 'warning');
            return false;
        }
        await __tmSaveDocTabCustomGroups(groups);
        hint(__tmT("settings.removedFromTabGroup", { value1: group.name || __tmT("task.untitledTabGroup") }), 'success');
        return true;
    };

    window.tmToggleDocTabCustomGroupEntryChildren = async function(groupId, docId, includeChildren) {
        const gid = String(groupId || '').trim();
        const id = String(docId || '').trim();
        if (!gid || !id) return;
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        const entry = Array.isArray(group?.entries)
            ? group.entries.find((item) => String(item?.id || '').trim() === id)
            : null;
        if (!entry) return;
        entry.includeChildren = !!includeChildren;
        await __tmSaveDocTabCustomGroups(groups);
    };

    window.tmRenameDocTabCustomGroup = async function(groupId) {
        const gid = String(groupId || '').trim();
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        if (!group) return;
        const oldName = String(group.name || '').trim() || __tmT("task.untitledTabGroup");
        const next = await showPrompt(__tmT("settings.renameTabGroup"), __tmT("settings.enterTheNewTabGroupName"), oldName);
        if (next === null || next === undefined) return;
        const name = String(next || '').trim();
        if (!name) {
            hint(__tmT("settings.theTabGroupNameCannotBeEmpty"), 'warning');
            return;
        }
        if (name === oldName) return;
        group.name = name;
        await __tmSaveDocTabCustomGroups(groups);
        hint(__tmT("settings.tabGroupRenamed"), 'success');
    };

    window.tmSetDocTabCustomGroupColor = function(groupId) {
        const gid = String(groupId || '').trim();
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        if (!group) {
            hint(__tmT("task.theTabGroupWasNotFoundInTheCurrent"), 'warning');
            return;
        }
        const initial = __tmNormalizeHexColor(group.color || group.tabColor || group.bgColor, '#3b82f6') || '#3b82f6';
        __tmOpenColorPickerDialog(__tmT("settings.tabGroupColor"), initial, async (next) => {
            const color = __tmNormalizeHexColor(next, '');
            if (!color) return;
            group.color = color;
            delete group.tabColor;
            delete group.bgColor;
            await __tmSaveDocTabCustomGroups(groups, { refreshSettings: true });
            hint(__tmT("settings.tabGroupColorUpdated"), 'success');
        }, __tmBuildPresetColorPickerOptions(initial));
    };

    window.tmResetDocTabCustomGroupColor = async function(groupId) {
        const gid = String(groupId || '').trim();
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        if (!group) {
            hint(__tmT("task.theTabGroupWasNotFoundInTheCurrent"), 'warning');
            return;
        }
        const hadCustomColor = !!__tmNormalizeHexColor(group.color || group.tabColor || group.bgColor, '');
        delete group.color;
        delete group.tabColor;
        delete group.bgColor;
        if (!hadCustomColor) return;
        await __tmSaveDocTabCustomGroups(groups, { refreshSettings: true });
        hint(__tmT("settings.tabGroupColorRestoredToAutomatic"), 'success');
    };

    window.tmDeleteDocTabCustomGroup = async function(groupId) {
        const gid = String(groupId || '').trim();
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        if (!group) return;
        const name = String(group.name || '').trim() || __tmT("task.untitledTabGroup");
        if (typeof showConfirm !== 'function') {
            hint(__tmT("settings.theDeleteConfirmationDialogIsUnavailableRefreshAndTry"), 'warning');
            return;
        }
        const ok = await showConfirm(__tmT("settings.deleteTabGroup"), __tmT("settings.deleteTheTabGroup", { name: name }));
        if (!ok) return;
        if (typeof __tmParseDocTabCustomGroupActiveId === 'function' && __tmParseDocTabCustomGroupActiveId(state.activeDocId) === gid) {
            state.activeDocId = 'all';
        }
        if (String(state.docTabCustomGroupSettingsActiveGroupId || '').trim() === gid) {
            state.docTabCustomGroupSettingsActiveGroupId = '';
        }
        await __tmSaveDocTabCustomGroups(groups.filter((item) => String(item?.id || '').trim() !== gid));
        hint(__tmT("settings.tabGroupDeleted"), 'success');
    };

    window.tmSelectDocTabCustomGroupSettingsGroup = function(groupId) {
        const gid = String(groupId || '').trim();
        state.docTabCustomGroupSettingsActiveGroupId = gid;
        __tmRenderDocTabCustomGroupSettingsModal();
    };

    window.tmMoveDocTabCustomGroup = async function(groupId, direction, ev) {
        try { ev?.stopPropagation?.(); } catch (e) {}
        try { ev?.preventDefault?.(); } catch (e) {}
        const gid = String(groupId || '').trim();
        const step = Number(direction) < 0 ? -1 : 1;
        if (!gid) return false;
        const groups = __tmGetDocTabCustomGroups();
        const currentScopeId = __tmGetCurrentDocTabCustomGroupScopeId();
        const scopedIds = groups
            .filter((group) => __tmIsDocTabCustomGroupInScope(group, currentScopeId))
            .map((group) => String(group?.id || '').trim())
            .filter(Boolean);
        const scopedIndex = scopedIds.indexOf(gid);
        if (scopedIndex < 0) {
            hint(__tmT("task.theTabGroupWasNotFoundInTheCurrent"), 'warning');
            return false;
        }
        const targetScopedIndex = scopedIndex + step;
        if (targetScopedIndex < 0 || targetScopedIndex >= scopedIds.length) return false;
        const targetId = scopedIds[targetScopedIndex];
        if (!targetId || targetId === gid) return false;
        const scopedGroups = groups.filter((group) => __tmIsDocTabCustomGroupInScope(group, currentScopeId));
        const [moved] = scopedGroups.splice(scopedIndex, 1);
        scopedGroups.splice(targetScopedIndex, 0, moved);
        let nextScopedIndex = 0;
        const nextGroups = groups.map((group) => {
            if (!__tmIsDocTabCustomGroupInScope(group, currentScopeId)) return group;
            const nextGroup = scopedGroups[nextScopedIndex];
            nextScopedIndex += 1;
            return nextGroup || group;
        });
        state.docTabCustomGroupSettingsActiveGroupId = gid;
        await __tmSaveDocTabCustomGroups(nextGroups, { refreshSettings: true });
        hint(__tmT("settings.tabGroupOrderUpdated"), 'success');
        return true;
    };

    window.tmToggleDocTabCustomGroupDocIncluded = async function(groupId, docId, included) {
        const gid = String(groupId || '').trim();
        const id = String(docId || '').trim();
        if (!gid || !id) return;
        const groups = __tmGetDocTabCustomGroups();
        const group = __tmFindEditableDocTabCustomGroup(groups, gid);
        if (!group) {
            hint(__tmT("task.theTabGroupWasNotFoundInTheCurrent"), 'warning');
            return;
        }
        if (!Array.isArray(group.entries)) group.entries = [];
        const before = group.entries.length;
        if (included) {
            const existing = group.entries.find((entry) => String(entry?.id || '').trim() === id);
            if (!existing) group.entries.push({ id, includeChildren: false });
        } else {
            group.entries = group.entries.filter((entry) => String(entry?.id || '').trim() !== id);
        }
        const changed = included
            ? group.entries.length !== before
            : group.entries.length !== before;
        await __tmSaveDocTabCustomGroups(groups, { refreshSettings: true });
        if (changed) {
            const warned = included ? __tmHintPinnedDocTabCustomGroupPlacement(id, gid, __tmT("settings.addedToTheTabGroup")) : false;
            if (!warned) {
                try { hint(included ? __tmT("settings.addedToTheTabGroup2") : __tmT("settings.removedFromTheTabGroup"), 'success'); } catch (e) {}
            }
        }
    };

    window.tmCloseDocTabCustomGroupSettings = function() {
        __tmCloseDocTabCustomGroupSettingsModal();
    };

    window.tmOpenDocTabCustomGroupSettings = function(groupId = '') {
        try { __tmHideDocTabMenu?.(); } catch (e) {}
        const preferred = String(groupId || '').trim();
        if (preferred) state.docTabCustomGroupSettingsActiveGroupId = preferred;
        if (state.docTabCustomGroupSettingsModal && document.body.contains(state.docTabCustomGroupSettingsModal)) {
            __tmRenderDocTabCustomGroupSettingsModal();
            return;
        }
        const modal = document.createElement('div');
        modal.className = 'tm-modal tm-doc-tab-group-settings-modal';
        modal.style.zIndex = '200004';
        modal.onclick = (ev) => {
            if (ev.target === modal) __tmCloseDocTabCustomGroupSettingsModal();
        };
        state.docTabCustomGroupSettingsModal = modal;
        document.body.appendChild(modal);
        __tmRenderDocTabCustomGroupSettingsModal();
        try {
            state.__docTabCustomGroupSettingsUnstack = __tmModalStackBind(() => __tmCloseDocTabCustomGroupSettingsModal());
        } catch (e) {}
        try {
            __tmApplyPopupOpenAnimation(modal, modal.querySelector('.tm-doc-tab-group-settings-box'), {
                scaleFrom: 0.985,
                translateY: '8px'
            });
        } catch (e) {}
    };

    async function __tmRefreshAfterDocSourceRemoval(groupId) {
        if (groupId === 'all') {
            state.selectedDocIds = SettingsStore.data.selectedDocIds.slice();
            window.__tmInvalidateDocScopeCache?.();
        }
        if (state.settingsModal) showSettings();
        const current = SettingsStore.data.currentGroupId || 'all';
        if (!state.modal?.isConnected || (current !== groupId && current !== 'all')) return;
        // Resolve the remaining sources instead of deleting a tab by id: a parent,
        // notebook or other group can still supply the same document.
        const previous = state.activeDocId;
        const loaded = await loadSelectedDocuments({
            source: 'remove-doc-source', forceRefreshScope: true, showInlineLoading: false,
            skipEmptyDocGroupCloudSync: true, skipOpenSettings: true,
        });
        if (loaded === false || current !== (SettingsStore.data.currentGroupId || 'all')) return;
        if (previous && previous !== 'all' && (state.activeDocId === 'all'
            || (state.activeDocId === previous && !__tmIsDocTabCustomGroupActiveId(previous)
                && !__tmResolveDocTabSwitchTarget(previous, { fallbackToAll: false })))) {
            await window.tmSwitchDoc('all');
        }
    }

    window.clearCurrentGroupDocs = async function() {
        const currentId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (currentId === 'all') return;

        const groups = SettingsStore.data.docGroups || [];
        const group = groups.find(g => String(g?.id || '').trim() === currentId);
        if (group) {
            const isNotebookGroup = !!String(group.notebookId || '').trim();
            const groupName = __tmResolveDocGroupName(group) || __tmT("task.currentGroup");
            const message = isNotebookGroup
                ? __tmT("settings.unlinkTheGroupFromItsNotebookTheGroupIs", { groupName: groupName })
                : __tmT("settings.clearTheManualDocumentsOfGroupOtherBlockSources", { groupName: groupName });
            if (!confirm(message)) return;
            group.docs = [];
            group.excludedDocIds = [];
            __tmUpdateDocTabOverrides(currentId);
            const manualArchiveMap = __tmNormalizeDocTabsManualArchivedByGroup(SettingsStore.data.docTabsManualArchivedByGroup);
            if (manualArchiveMap[currentId]) {
                delete manualArchiveMap[currentId];
                SettingsStore.data.docTabsManualArchivedByGroup = manualArchiveMap;
            }
            const manualUnarchiveMap = __tmNormalizeDocTabsManualArchivedByGroup(SettingsStore.data.docTabsManualUnarchivedByGroup);
            if (manualUnarchiveMap[currentId]) {
                delete manualUnarchiveMap[currentId];
                SettingsStore.data.docTabsManualUnarchivedByGroup = manualUnarchiveMap;
            }
            delete group.notebookId;
            await SettingsStore.updateDocGroups(groups);
            await __tmRefreshAfterDocSourceRemoval(currentId);
        }
    };

    // 新增：从分组移除文档
    window.removeDocFromGroup = async function(index) {
        const currentId = SettingsStore.data.currentGroupId;
        if (currentId === 'all') return;

        const groups = SettingsStore.data.docGroups || [];
        const group = groups.find(g => g.id === currentId);
        if (group && group.docs) {
            const removed = group.docs.splice(index, 1)[0];
            const removedDocId = String((typeof removed === 'object' ? removed?.id : removed) || '').trim();
            if (removedDocId) {
                group.excludedDocIds = __tmGetGroupExcludedDocIds(group).filter((id) => id !== removedDocId);
                __tmUpdateDocTabOverrides(currentId, [removedDocId]);
                __tmClearDocManualArchivedInGroups(removedDocId, currentId);
                __tmClearDocManualUnarchivedInGroups(removedDocId, currentId);
            }
            await SettingsStore.updateDocGroups(groups);
            await __tmRefreshAfterDocSourceRemoval(currentId);
        }
    };

    window.removeDocFromGroupById = async function(docId) {
        const id = String(docId || '').trim();
        const currentId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (!id || currentId === 'all') return;

        const groups = SettingsStore.data.docGroups || [];
        const group = groups.find(g => String(g?.id || '').trim() === currentId);
        if (!group || !Array.isArray(group.docs)) {
            hint(__tmT("settings.groupDocumentNotFound"), 'warning');
            return;
        }
        const before = group.docs.length;
        group.docs = group.docs.filter((doc) => String((typeof doc === 'object' ? doc?.id : doc) || '').trim() !== id);
        if (group.docs.length === before) {
            hint(__tmT("settings.thisDocumentWasNotAddedManuallyToTheGroup"), 'warning');
            return;
        }
        group.excludedDocIds = __tmGetGroupExcludedDocIds(group).filter((item) => item !== id);
        __tmUpdateDocTabOverrides(currentId, [id]);
        __tmClearDocManualArchivedInGroups(id, currentId);
        __tmClearDocManualUnarchivedInGroups(id, currentId);
        await SettingsStore.updateDocGroups(groups);
        await __tmRefreshAfterDocSourceRemoval(currentId);
    };

    window.removeOtherBlockSourceDocFromGroup = async function(docId, groupId) {
        const id = String(docId || '').trim();
        let targetGroupId = String(groupId || '').trim();
        const currentId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (!id) return;
        if (!targetGroupId) targetGroupId = currentId === 'all' ? '' : currentId;
        if (!targetGroupId) {
            hint(__tmT("settings.theGroupContainingTheOtherBlockWasNotFound"), 'warning');
            return;
        }

        let sourceDocs = Array.isArray(state.otherBlockSourceDocsByGroup?.[targetGroupId])
            ? state.otherBlockSourceDocsByGroup[targetGroupId]
            : [];
        let sourceDoc = sourceDocs.find((item) => String(item?.id || item?.docId || '').trim() === id);

        if (!sourceDoc && typeof __tmEnsureOtherBlockSourceDocsForGroup === 'function') {
            try {
                sourceDocs = await __tmEnsureOtherBlockSourceDocsForGroup(targetGroupId, { force: true });
                sourceDoc = (Array.isArray(sourceDocs) ? sourceDocs : [])
                    .find((item) => String(item?.id || item?.docId || '').trim() === id);
            } catch (e) {}
        }

        let blockIds = Array.from(new Set((Array.isArray(sourceDoc?.otherBlockIds) ? sourceDoc.otherBlockIds : [])
            .map((item) => String(item || '').trim())
            .filter(Boolean)));

        try {
            const refs = typeof __tmGetOtherBlockRefsByGroup === 'function'
                ? __tmGetOtherBlockRefsByGroup(targetGroupId)
                : [];
            if (Array.isArray(refs) && refs.length) {
                const rows = await API.getOtherBlocksByIds(refs.map((item) => item.id));
                const byId = new Map();
                (Array.isArray(rows) ? rows : []).forEach((row) => {
                    const blockId = String(row?.id || '').trim();
                    const type = String(row?.type || '').trim().toLowerCase();
                    const rowDocId = type === 'd'
                        ? String(row?.id || row?.root_id || '').trim()
                        : String(row?.root_id || row?.docId || '').trim();
                    const canResolve = typeof __tmCanResolveOtherBlockSourceDoc === 'function'
                        ? __tmCanResolveOtherBlockSourceDoc(row?.type, row?.subtype)
                        : (typeof __tmIsSupportedOtherBlockType === 'function' && __tmIsSupportedOtherBlockType(row?.type, row?.subtype));
                    if (blockId && rowDocId === id && canResolve) byId.set(blockId, true);
                });
                blockIds.forEach((blockId) => byId.set(blockId, true));
                blockIds = Array.from(byId.keys());
            }
        } catch (e) {}

        if (!blockIds.length) {
            hint(__tmT("settings.noOtherBlocksFoundForThisDocument"), 'warning');
            return;
        }

        const result = await __tmRemoveOtherBlocksFromCollection(blockIds, targetGroupId, {
            forceRefresh: targetGroupId === currentId,
        });
        if (result?.removed > 0) {
            try { await __tmEnsureOtherBlockSourceDocsForGroup?.(targetGroupId, { force: true }); } catch (e) {}
            hint(__tmT("settings.removedOtherBlockS", { removed: result.removed }), 'success');
            showSettings();
        }
    };

    window.removeExcludedDocFromCurrentGroup = async function(docId) {
        const currentId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        const result = await __tmSetDocExcludedForGroup(docId, false, currentId);
        if (!result?.changed) {
            hint(__tmT("settings.thisDocumentIsNotHidden"), 'warning');
            return;
        }
        hint(__tmT("settings.documentTabShownAgain"), 'success');
    };

    window.removeDocFromAll = async function(docId) {
        const id = String(docId || '').trim();
        if (!id) return;

        let changed = false;

        try {
            const legacy = Array.isArray(SettingsStore.data.selectedDocIds) ? SettingsStore.data.selectedDocIds : [];
            const nextLegacy = legacy.filter(x => String(x) !== id);
            if (nextLegacy.length !== legacy.length) {
                SettingsStore.data.selectedDocIds = nextLegacy;
                changed = true;
            }
        } catch (e) {}

        try {
            const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
            let groupsChanged = false;
            groups.forEach(g => {
                if (!g || !Array.isArray(g.docs)) return;
                const before = g.docs.length;
                g.docs = g.docs.filter(d => String((typeof d === 'object' ? d?.id : d) || '') !== id);
                const excludedBefore = __tmGetGroupExcludedDocIds(g);
                g.excludedDocIds = excludedBefore.filter((item) => item !== id);
                if (g.excludedDocIds.length !== excludedBefore.length) groupsChanged = true;
                if (g.docs.length !== before) groupsChanged = true;
            });
            if (groupsChanged) {
                SettingsStore.data.docGroups = groups;
                changed = true;
            }
        } catch (e) {}

        try {
            const excludedAll = __tmGetAllDocsExcludedDocIds();
            const nextExcludedAll = excludedAll.filter((item) => item !== id);
            if (nextExcludedAll.length !== excludedAll.length) {
                SettingsStore.data.allDocsExcludedDocIds = nextExcludedAll;
                changed = true;
            }
        } catch (e) {}

        try {
            const pinMap = (SettingsStore.data.docPinnedByGroup && typeof SettingsStore.data.docPinnedByGroup === 'object')
                ? SettingsStore.data.docPinnedByGroup
                : {};
            let pinChanged = false;
            Object.keys(pinMap).forEach((gid) => {
                const arr = Array.isArray(pinMap[gid]) ? pinMap[gid] : [];
                const next = arr.map(x => String(x || '').trim()).filter(Boolean).filter(x => x !== id);
                if (next.length !== arr.length) {
                    pinMap[gid] = next;
                    pinChanged = true;
                }
            });
            if (pinChanged) {
                SettingsStore.data.docPinnedByGroup = pinMap;
                changed = true;
            }
        } catch (e) {}

        const overrides = [SettingsStore.data.docTabsAlwaysVisibleByGroup, SettingsStore.data.docTabsOnlyWithTasksByGroup];
        for (const gid of new Set(overrides.flatMap(map => Object.keys(map || {})))) {
            if (!overrides.some(map => map?.[gid]?.includes(id))) continue;
            __tmUpdateDocTabOverrides(gid, [id]);
            changed = true;
        }
        try {
            if (__tmClearDocManualArchivedInGroups(id)) changed = true;
        } catch (e) {}
        try {
            if (__tmClearDocManualUnarchivedInGroups(id)) changed = true;
        } catch (e) {}

        try {
            if (String(SettingsStore.data.defaultDocId || '').trim() === id) {
                SettingsStore.data.defaultDocId = '';
                changed = true;
            }
        } catch (e) {}

        if (!changed) {
            hint(__tmT("settings.documentNotFound"), 'warning');
            return;
        }

        await SettingsStore.save();
        await __tmRefreshAfterDocSourceRemoval('all');
    };

    function __tmGetSettingsDocPickerRoot() {
        const root = state.settingsModal?.querySelector?.('[data-tm-doc-picker]');
        return root instanceof HTMLElement ? root : null;
    }

    function __tmGetSettingsDocPickerDialog() {
        const dialog = state.settingsModal?.querySelector?.('[data-tm-doc-picker-dialog]');
        return dialog instanceof HTMLElement ? dialog : null;
    }

    window.tmOpenSettingsDocPicker = function() {
        const dialog = __tmGetSettingsDocPickerDialog();
        if (!dialog) return;
        state.settingsDocPickerReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.hidden = false;
        dialog.setAttribute('aria-hidden', 'false');
        try {
            state.__settingsDocPickerUnstack?.();
            state.__settingsDocPickerUnstack = __tmModalStackBind(() => window.tmCloseSettingsDocPicker?.());
        } catch (e) {}
        try {
            __tmApplyPopupOpenAnimation(dialog, dialog.querySelector('.tm-doc-group-manager__picker-dialog-box'), {
                mode: window.matchMedia?.('(max-width: 640px)')?.matches ? 'sheet' : 'center'
            });
        } catch (e) {}
        requestAnimationFrame(() => {
            try { dialog.querySelector('[data-tm-doc-picker-search-input]')?.focus?.(); } catch (e) {}
        });
    };

    window.tmCloseSettingsDocPicker = function(options = {}) {
        const dialog = __tmGetSettingsDocPickerDialog();
        try { state.__settingsDocPickerUnstack?.(); } catch (e) {}
        state.__settingsDocPickerUnstack = null;
        if (dialog) {
            dialog.hidden = true;
            dialog.setAttribute('aria-hidden', 'true');
        }
        const returnFocus = state.settingsDocPickerReturnFocus;
        state.settingsDocPickerReturnFocus = null;
        if (options.restoreFocus !== false && returnFocus instanceof HTMLElement && document.body.contains(returnFocus)) {
            try { returnFocus.focus(); } catch (e) {}
        }
    };

    function __tmUpdateSettingsDocPickerSelectionUi(root) {
        if (!(root instanceof HTMLElement)) return;
        const groupId = String(root.dataset.tmDocPickerGroupId || 'all').trim() || 'all';
        const selectedIds = __tmPrepareSettingsDocPickerDraft(groupId);
        const count = root.querySelector('[data-tm-doc-picker-selected-count]');
        const addButton = root.querySelector('[data-tm-action="tmAddSelectedSettingsDocs"]');
        if (count) count.textContent = __tmT("settings.selected", { size: selectedIds.size });
        if (addButton instanceof HTMLButtonElement) addButton.disabled = selectedIds.size === 0;
    }

    window.tmToggleSettingsDocPickerSelection = function(docId, selected) {
        const root = __tmGetSettingsDocPickerRoot();
        if (!root) return;
        const id = String(docId || '').trim();
        if (!id) return;
        const groupId = String(root.dataset.tmDocPickerGroupId || 'all').trim() || 'all';
        const selectedIds = __tmPrepareSettingsDocPickerDraft(groupId);
        if (selected === true) selectedIds.add(id);
        else selectedIds.delete(id);
        __tmUpdateSettingsDocPickerSelectionUi(root);
    };

    function __tmFilterDocPicker(root, value) {
        if (!root) return;
        const query = String(value || '');
        root.querySelectorAll('[data-tm-doc-picker-row]').forEach((row) => {
            row.dataset.tmDocPickerDirectMatch = __tmSettingsDocPickerMatches(row.dataset.tmDocPickerSearch, query) ? 'true' : 'false';
        });
        Array.from(root.querySelectorAll('[data-tm-doc-picker-item]')).reverse().forEach((item) => {
            const row = item.matches('details')
                ? item.querySelector(':scope > summary [data-tm-doc-picker-row]')
                : item.querySelector(':scope > [data-tm-doc-picker-row]');
            const directMatch = row?.dataset?.tmDocPickerDirectMatch === 'true';
            const hasVisibleChild = item.matches('details')
                && !!item.querySelector(':scope > .tm-doc-group-manager__picker-children > [data-tm-doc-picker-item]:not([hidden])');
            const visible = directMatch || hasVisibleChild;
            item.hidden = !visible;
            if (query.trim() && visible && item instanceof HTMLDetailsElement) item.open = true;
        });
        let visibleNotebooks = 0;
        root.querySelectorAll('[data-tm-doc-picker-notebook]').forEach((notebook) => {
            const visible = !!notebook.querySelector('[data-tm-doc-picker-item]:not([hidden])');
            notebook.hidden = !visible;
            if (visible) visibleNotebooks += 1;
            if (query.trim() && visible && notebook instanceof HTMLDetailsElement) notebook.open = true;
        });
        const clear = root.querySelector('.tm-doc-group-manager__picker-search button');
        const empty = root.querySelector('[data-tm-doc-picker-empty]');
        if (clear instanceof HTMLElement) clear.hidden = !query.trim();
        if (empty instanceof HTMLElement) empty.hidden = visibleNotebooks > 0;
    }

    window.tmFilterSettingsDocPicker = function(value) {
        __tmFilterDocPicker(__tmGetSettingsDocPickerRoot(), value);
    };

    // No enabled value resets overrides for removed sources; no ids clears the group.
    function __tmUpdateDocTabOverrides(groupId, ids = null, enabled = null) {
        const data = SettingsStore.data;
        const on = new Set(ids ? data.docTabsAlwaysVisibleByGroup?.[groupId] : []);
        const off = new Set(ids ? data.docTabsOnlyWithTasksByGroup?.[groupId] : []);
        const direct = enabled === null ? null : __tmGetDocTabKeepIds(groupId).direct;
        for (const id of ids || []) {
            on.delete(id);
            off.delete(id);
            if (enabled === true && !direct.has(id)) on.add(id);
            if (enabled === false && direct.has(id)) off.add(id);
        }
        for (const [key, values] of [['docTabsAlwaysVisibleByGroup', on], ['docTabsOnlyWithTasksByGroup', off]]) {
            const map = { ...data[key] };
            if (values.size) map[groupId] = [...values];
            else delete map[groupId];
            data[key] = map;
        }
    }

    // Save mixed selections (new sources and existing automatic documents) together.
    async function __tmSetPersistentDocTabs(groupId, ids, enabled, { add = [], switchTo = '' } = {}) {
        if (groupId !== 'all' && !__tmGetDocGroupById(groupId)) {
            hint(__tmT('task.theTargetGroupDoesNotExist'), 'warning');
            return;
        }
        const { docTabsAlwaysVisibleByGroup, docTabsOnlyWithTasksByGroup, selectedDocIds, docGroups } = SettingsStore.data;
        try {
            if (SettingsStore.loadError) throw new Error(SettingsStore.loadError);
            if (ids.length) __tmUpdateDocTabOverrides(groupId, ids, enabled);
            if (!add.length) {
                await SettingsStore.save();
            } else if (groupId === 'all') {
                await SettingsStore.updateDocIds([...new Set([...(SettingsStore.data.selectedDocIds || []), ...add])]);
                state.selectedDocIds = SettingsStore.data.selectedDocIds.slice();
            } else {
                const result = await __tmAddDocsToGroup(add, groupId, { deferRefresh: true });
                if (!result.added && ids.length) await SettingsStore.save();
            }
        } catch (e) {
            SettingsStore.data.docTabsAlwaysVisibleByGroup = docTabsAlwaysVisibleByGroup;
            SettingsStore.data.docTabsOnlyWithTasksByGroup = docTabsOnlyWithTasksByGroup;
            if (add.length && groupId === 'all') SettingsStore.data.selectedDocIds = selectedDocIds;
            if (add.length && groupId !== 'all') SettingsStore.data.docGroups = docGroups;
            hint(__tmT('settings.saveFailed', { value1: e.message }), 'error');
            return;
        }
        if (!add.length || groupId === 'all') window.__tmInvalidateDocScopeCache?.();
        // Preserve expanded branches, focus and scroll when only a switch changes.
        if (state.settingsModal && add.length) showSettings();
        if (groupId !== (SettingsStore.data.currentGroupId || 'all')) return;
        if (switchTo) state.docTabsArchiveMode = false;
        const loaded = await loadSelectedDocuments({ forceRefreshScope: true });
        if (loaded === false || groupId !== (SettingsStore.data.currentGroupId || 'all')) return;
        if (switchTo) await window.tmSwitchDoc(switchTo);
        else if (ids.includes(state.activeDocId) && !__tmResolveDocTabSwitchTarget(state.activeDocId, { fallbackToAll: false })) {
            await window.tmSwitchDoc('all');
        }
        hint(__tmT('settings.documentTabsUpdated'), 'success');
    }

    window.tmSetDocTabAlwaysVisible = async function(input, groupId, id) {
        input.disabled = true;
        try {
            await __tmSetPersistentDocTabs(groupId, [id], input.checked);
        } finally {
            if (input.isConnected) {
                const checked = __tmGetDocTabKeepIds(groupId).persistent.has(id);
                // The same document can be covered by more than one source.
                state.settingsModal?.querySelectorAll(`[data-tm-tab-switch="${CSS.escape(id)}"]`).forEach(control => { control.checked = checked; });
                input.disabled = false;
            }
        }
    };

    window.tmAddDocTabs = async function(groupId = SettingsStore.data.currentGroupId || 'all') {
        const groupName = groupId === 'all' ? __tmT('task.allDocuments') : __tmResolveDocGroupName(__tmGetDocGroupById(groupId));
        const title = __tmT('settings.addDocumentTabsTo', { groupName });
        const selection = await __tmOpenDocumentLocationPicker('', { groupId, title });
        if (!selection) return;
        const { add, keep } = selection;
        const switchTo = add.length + keep.length === 1 ? add[0] || keep[0] : '';
        await __tmSetPersistentDocTabs(groupId, keep, true, { add, switchTo });
    };

    async function __tmDocTabPickerStatus(groupId) {
        const entries = __tmGetCurrentGroupSourceEntries(groupId);
        const { direct, persistent, excluded } = __tmGetDocTabKeepIds(groupId, entries);
        const scope = new Set(direct);
        await Promise.all(entries.filter(entry => entry.recursive).map(entry =>
            __tmExpandSourceEntryDocIds(entry, id => scope.add(id), { completeScope: true })));
        const archived = new Set(__tmGetManualArchivedDocIdsForGroup(groupId));
        const status = (key, action = '') => ({ label: __tmT(`settings.documentTabState.${key}`), action, disabled: !action });
        return (id) => {
            if (id === SettingsStore.data.newTaskDocId) return status('inbox');
            if (excluded.has(id)) return status('hidden');
            if (archived.has(id)) return status('archived');
            if (!scope.has(id)) return status('add', 'add');
            if (persistent.has(id)) return status(direct.has(id) ? 'added' : 'persistent');
            if (direct.has(id)) return status('direct', 'keep');
            return status('keep', 'keep');
        };
    }

    function __tmOpenDocumentLocationPicker(selectedId = '', tabOptions = null) {
        return new Promise((resolve) => {
            const modal = document.createElement('div');
            modal.className = 'tm-doc-group-manager__picker-dialog tm-document-location-picker';
            modal.innerHTML = `
                <section class="tm-doc-group-manager__picker-dialog-box" role="dialog" aria-modal="true" aria-labelledby="tmDocumentLocationTitle">
                    <header class="tm-doc-group-manager__picker-dialog-head">
                        <h3 id="tmDocumentLocationTitle">${tabOptions ? esc(tabOptions.title) : __tmT("settings.chooseCreationLocation")}</h3>
                        <button type="button" class="tm-doc-group-manager__picker-dialog-close" data-tm-location-close aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.close")}">${__tmRenderLucideIcon('x')}</button>
                    </header>
                    <div class="tm-doc-group-manager__picker" data-tm-doc-picker>
                        <div class="tm-doc-group-manager__picker-toolbar">
                            <div class="tm-doc-group-manager__picker-search">
                                <span aria-hidden="true">${__tmRenderLucideIcon('search')}</span>
                                <input type="search" placeholder="${globalThis.__taskHorizonHostBridge.i18n.html("settings.searchDocumentNamePathOrId")}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.searchDocuments")}" autocomplete="off" data-tm-doc-picker-search-input>
                                <button type="button" data-tm-location-clear aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.clearSearch")}" hidden>${__tmRenderLucideIcon('x')}</button>
                            </div>
                            <button type="button" class="tm-doc-group-manager__picker-refresh" data-tm-location-refresh aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("settings.refreshTheDocumentList")}">${__tmRenderLucideIcon('refresh-cw')}</button>
                        </div>
                        <div class="tm-doc-group-manager__picker-tree" data-tm-doc-picker-tree aria-busy="true"></div>
                        <div class="tm-doc-group-manager__picker-footer">
                            <span class="tm-doc-group-manager__picker-selected" data-tm-location-selected>${tabOptions ? '' : __tmT("settings.selectParentDocument")}</span>
                            <div class="tm-doc-group-manager__picker-actions">
                                <button type="button" class="tm-btn tm-btn-primary tm-doc-group-manager__add-button" data-tm-location-confirm disabled>${__tmT(tabOptions ? 'common.ok' : 'settings.selectLocation')}</button>
                            </div>
                        </div>
                    </div>
                </section>
            `;
            document.body.appendChild(modal);
            const root = modal.querySelector('[data-tm-doc-picker]');
            const input = root.querySelector('[data-tm-doc-picker-search-input]');
            const treeEl = root.querySelector('[data-tm-doc-picker-tree]');
            const refreshBtn = root.querySelector('[data-tm-location-refresh]');
            const confirmBtn = root.querySelector('[data-tm-location-confirm]');
            const selectedLabel = root.querySelector('[data-tm-location-selected]');
            let documents = [];
            const selectedIds = new Set();
            let statusForDoc = null;
            const selection = () => {
                const add = [], keep = [];
                for (const id of selectedIds) {
                    const action = statusForDoc(id).action;
                    if (action === 'add') add.push(id);
                    if (action === 'keep') keep.push(id);
                }
                return { add, keep };
            };
            let closed = false;
            const close = (value = null) => {
                if (closed) return;
                closed = true;
                removeFromStack();
                modal.remove();
                resolve(value);
            };
            const removeFromStack = __tmModalStackBind(() => close());
            const syncSelection = () => {
                if (tabOptions) {
                    const { add, keep } = selection();
                    confirmBtn.disabled = !(add.length || keep.length);
                    selectedLabel.textContent = [
                        add.length && __tmT('settings.documentTabsToAdd', { count: add.length }),
                        keep.length && __tmT('settings.documentTabsToKeep', { count: keep.length }),
                    ].filter(Boolean).join(' · ') || __tmT('settings.selectDocumentsFirst');
                    return;
                }
                const doc = documents.find(item => item.id === selectedId);
                confirmBtn.disabled = !doc;
                selectedLabel.textContent = doc?.path || doc?.name || __tmT("settings.selectParentDocument");
                selectedLabel.title = selectedLabel.textContent;
            };
            const load = async () => {
                refreshBtn.disabled = true;
                confirmBtn.disabled = true;
                treeEl.setAttribute('aria-busy', 'true');
                treeEl.innerHTML = `<div class="tm-doc-group-manager__picker-skeleton" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("settings.loadingDocuments")}"><span></span><span></span><span></span></div>`;
                try {
                    const [docs, notebooks, status] = await Promise.all([
                        API.getAllDocuments(), API.lsNotebooks(),
                        tabOptions && __tmDocTabPickerStatus(tabOptions.groupId),
                    ]);
                    if (closed) return;
                    documents = docs;
                    statusForDoc = status;
                    if (tabOptions && docs.length) state.allDocuments = docs;
                    if (selectedIds.size) {
                        const available = new Set(docs.map(doc => doc.id));
                        for (const id of selectedIds) if (!available.has(id) || status(id).disabled) selectedIds.delete(id);
                    }
                    const tree = __tmBuildSettingsDocPickerTree(docs, notebooks);
                    treeEl.innerHTML = (tabOptions
                        ? __tmRenderDocPickerTree(tree, { selectedIds, statusForDoc })
                        : __tmRenderDocPickerTree(tree, { selectedIds: new Set([selectedId]), singleSelect: true }))
                        + `<div class="tm-doc-group-manager__picker-empty" data-tm-doc-picker-empty hidden>${__tmT("calendar.noMatchingDocuments")}</div>`;
                    let ancestor = treeEl.querySelector('input:checked')?.closest('details');
                    while (ancestor) {
                        ancestor.open = true;
                        ancestor = ancestor.parentElement?.closest('details');
                    }
                    __tmFilterDocPicker(root, input.value);
                } catch (e) {
                    documents = [];
                    selectedIds.clear();
                    treeEl.textContent = __tmT("settings.failedToReadTheDocument", { value1: String(e?.message || e || '') });
                } finally {
                    if (!closed) {
                        refreshBtn.disabled = false;
                        treeEl.setAttribute('aria-busy', 'false');
                        syncSelection();
                    }
                }
            };
            input.oninput = () => __tmFilterDocPicker(root, input.value);
            root.querySelector('[data-tm-location-clear]').onclick = () => {
                input.value = '';
                __tmFilterDocPicker(root, '');
                input.focus();
            };
            treeEl.onchange = ev => {
                if (!(ev.target instanceof HTMLInputElement) || !ev.target.matches('[data-tm-doc-picker-checkbox]')) return;
                if (!tabOptions) selectedId = ev.target.value;
                else if (ev.target.checked) selectedIds.add(ev.target.value);
                else selectedIds.delete(ev.target.value);
                syncSelection();
            };
            confirmBtn.onclick = () => close(tabOptions ? selection() : documents.find(doc => doc.id === selectedId) || null);
            modal.querySelector('[data-tm-location-close]').onclick = () => close();
            modal.onclick = ev => { if (ev.target === modal) close(); };
            refreshBtn.onclick = () => { void load(); };
            __tmApplyPopupOpenAnimation(modal, modal.querySelector('.tm-doc-group-manager__picker-dialog-box'));
            input.focus();
            void load();
        });
    }

    window.tmClearSettingsDocPickerSearch = function() {
        const root = __tmGetSettingsDocPickerRoot();
        const input = root?.querySelector?.('[data-tm-doc-picker-search-input]');
        if (input instanceof HTMLInputElement) input.value = '';
        window.tmFilterSettingsDocPicker('');
        try { input?.focus?.(); } catch (e) {}
    };

    window.tmRefreshSettingsDocPicker = async function() {
        const root = __tmGetSettingsDocPickerRoot();
        const button = root?.querySelector?.('[data-tm-action="tmRefreshSettingsDocPicker"]');
        if (button instanceof HTMLButtonElement) button.disabled = true;
        root?.querySelector?.('[data-tm-doc-picker-tree]')?.setAttribute?.('aria-busy', 'true');
        try {
            await __tmEnsureAllDocumentsLoaded(true);
        } finally {
            if (state.settingsModal && document.body.contains(state.settingsModal)) {
                window.tmCloseSettingsDocPicker({ restoreFocus: false });
                showSettings();
                requestAnimationFrame(() => window.tmOpenSettingsDocPicker?.());
            }
        }
    };

    window.tmAddSelectedSettingsDocs = async function() {
        const root = __tmGetSettingsDocPickerRoot();
        if (!root) return;
        const groupId = String(root.dataset.tmDocPickerGroupId || 'all').trim() || 'all';
        const selectedIds = Array.from(__tmPrepareSettingsDocPickerDraft(groupId));
        if (!selectedIds.length) {
            hint(__tmT("settings.selectDocumentsFirst"), 'warning');
            return;
        }
        const recursive = groupId !== 'all' && root.querySelector('[data-tm-doc-picker-recursive]')?.checked === true;
        const addButton = root.querySelector('[data-tm-action="tmAddSelectedSettingsDocs"]');
        if (addButton instanceof HTMLButtonElement) addButton.disabled = true;
        try {
            if (groupId === 'all') {
                const previousIds = new Set((Array.isArray(SettingsStore.data.selectedDocIds) ? SettingsStore.data.selectedDocIds : [])
                    .map((id) => String(id || '').trim()).filter(Boolean));
                const nextIdSet = new Set(previousIds);
                selectedIds.forEach((id) => nextIdSet.add(id));
                const nextIds = Array.from(nextIdSet);
                const added = nextIds.length - previousIds.size;
                if (!added) {
                    hint(__tmT("settings.theSelectedDocumentsWereAlreadyAdded"), 'warning');
                    return;
                }
                await SettingsStore.updateDocIds(nextIds);
                state.selectedDocIds = nextIds.slice();
                try { window.__tmInvalidateDocScopeCache?.(); } catch (e) {}
                try { await loadSelectedDocuments(); } catch (e) {}
                try { render(); } catch (e) {}
                __tmSettingsDocPickerDraft.selectedIds.clear();
                window.tmCloseSettingsDocPicker({ restoreFocus: false });
                if (state.settingsModal) showSettings();
                hint(__tmT("settings.addedDocuments", { added: added }), 'success');
                return;
            }
            const result = await __tmAddDocsToGroup(selectedIds, groupId, {
                recursive,
                forceRefresh: true,
                refreshSettings: false
            });
            if (result.added > 0) {
                __tmSettingsDocPickerDraft.selectedIds.clear();
                window.tmCloseSettingsDocPicker({ restoreFocus: false });
                if (state.settingsModal) showSettings();
                hint(__tmT("settings.addedDocuments", { added: result.added }), 'success');
            }
        } catch (e) {
            hint(__tmT("settings.failedToAddDocuments", { value1: e?.message || __tmT("plugin.unknownError") }), 'error');
        } finally {
            if (addButton instanceof HTMLButtonElement && document.body.contains(addButton)) addButton.disabled = false;
        }
    };

    // 手动添加文档ID（兼容旧入口）
    window.addManualDoc = async function() {
        const input = document.getElementById('manualDocId');
        const recursiveCheck = document.getElementById('recursiveCheck');
        const docId = String(input?.value || '').trim();
        const isRecursive = recursiveCheck ? recursiveCheck.checked : false;

        if (!docId) {
            hint(__tmT("settings.enterADocumentId2"), 'warning');
            return;
        }

        // 验证ID格式（思源笔记ID格式：数字-字母数字组合）
        if (!/^[0-9]+-[a-zA-Z0-9]+$/.test(docId)) {
            hint(__tmT("settings.invalidDocumentIdFormatExpectedNumbersAlphanumeric"), 'warning');
            return;
        }

        const currentGroupId = SettingsStore.data.currentGroupId || 'all';

        if (currentGroupId === 'all') {
            // 添加到旧版列表（不支持递归标志，或者我们需要升级旧版列表结构）
            // 为了兼容，我们在 "全部" 模式下只操作 selectedDocIds
            if (isRecursive) {
                hint(__tmT("settings.recursiveOptionsAreNotSupportedInAllDocumentsMode"), 'warning');
                return;
            }
            if (SettingsStore.data.selectedDocIds.includes(docId)) {
                hint(__tmT("settings.theDocumentWasAlreadyAdded"), 'warning');
                return;
            }
            await SettingsStore.addDocId(docId);
        } else {
            // 添加到当前分组
            const groups = SettingsStore.data.docGroups || [];
            const group = groups.find(g => g.id === currentGroupId);
            if (group) {
                if (!group.docs) group.docs = [];
                // 检查重复
                if (group.docs.some(d => d.id === docId)) {
                    hint(__tmT("settings.theDocumentIsAlreadyInTheCurrentGroup"), 'warning');
                    return;
                }
                group.docs.push({ id: docId, recursive: isRecursive });
                await SettingsStore.updateDocGroups(groups);
            }
        }

        // 尝试获取文档名称
        fetchDocMeta(docId).then((docMeta) => {
            if (docMeta?.name) {
                state.allDocuments.push({ id: docId, name: docMeta.name, alias: '', icon: __tmNormalizeDocIconValue(docMeta.icon), path: '', taskCount: 0 });
            }
            showSettings(); // 重新渲染设置界面
        });

        if (input) input.value = '';
        if (recursiveCheck) recursiveCheck.checked = false;
        hint(__tmT("settings.documentAdded"), 'success');
    };

    async function __tmAddDocsToGroup(docIdsInput, groupId, options = {}) {
        const docIds = __tmNormalizeDocIdsForGroupInput(docIdsInput);
        const targetGroupId = String(groupId || '').trim();
        if (!docIds.length) {
            hint(__tmT("settings.noDocumentsToAdd"), 'warning');
            return { added: 0, existed: 0, group: null };
        }
        if (!targetGroupId) {
            hint(__tmT("settings.selectATargetGroup"), 'warning');
            return { added: 0, existed: 0, group: null };
        }

        const groups = (SettingsStore.data.docGroups || []).slice();
        const index = groups.findIndex(item => String(item?.id || '').trim() === targetGroupId);
        const group = index < 0 ? null : { ...groups[index], docs: [...(groups[index].docs || [])] };
        if (!group) {
            hint(__tmT("task.theTargetGroupDoesNotExist"), 'warning');
            return { added: 0, existed: 0, group: null };
        }

        groups[index] = group;
        let added = 0;
        let existed = 0;
        docIds.forEach((docId) => {
            const exists = group.docs.some((item) => String((typeof item === 'object' ? item?.id : item) || '').trim() === docId);
            if (exists) {
                existed += 1;
                return;
            }
            group.docs.push({ id: docId, recursive: options.recursive === true });
            added += 1;
        });

        if (!added) {
            const groupName = __tmResolveDocGroupName(group);
            hint(docIds.length > 1 ? __tmT("settings.allSelectedDocumentsAreAlreadyInGroup", { groupName: groupName }) : __tmT("settings.theDocumentIsAlreadyInGroup", { groupName: groupName }), 'warning');
            return { added: 0, existed, group };
        }

        await SettingsStore.updateDocGroups(groups);
        if (options.deferRefresh) return { added, existed, group };

        await Promise.allSettled(docIds.map(async (docId) => {
            const docMeta = await fetchDocMeta(docId);
            if (!docMeta?.name) return;
            if (!Array.isArray(state.allDocuments)) state.allDocuments = [];
            const exists = state.allDocuments.some((item) => String(item?.id || '').trim() === docId);
            if (!exists) state.allDocuments.push({ id: docId, name: docMeta.name, alias: '', icon: __tmNormalizeDocIconValue(docMeta.icon), path: '', taskCount: 0 });
        }));

        try {
            const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
            if (currentGroupId === targetGroupId || currentGroupId === 'all' || options.forceRefresh) {
                await loadSelectedDocuments();
                render();
                if (state.settingsModal && options.refreshSettings !== false) showSettings();
            }
        } catch (e) {}

        return { added, existed, group };
    }

    async function __tmEnsureSourceDocGroupForAction(docIdInput, options = {}) {
        const docId = String(docIdInput || '').trim();
        if (!docId) return { groupId: '', group: null, reason: 'no-doc' };

        const existingGroupId = await __tmResolveOtherBlockTargetGroupIdByDoc(docId);
        if (existingGroupId) {
            return { groupId: existingGroupId, group: __tmGetDocGroupById(existingGroupId), reason: 'existing' };
        }

        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        if (!groups.length) {
            hint(__tmT("settings.createADocumentGroupInTheTaskManagerFirst"), 'warning');
            return { groupId: '', group: null, reason: 'no-groups' };
        }

        const currentGroupId = String(SettingsStore.data.currentGroupId || '').trim();
        const defaultGroupId = groups.some((item) => String(item?.id || '').trim() === currentGroupId)
            ? currentGroupId
            : String(groups[0]?.id || '').trim();
        const selectOptions = groups.map((group) => ({
            value: String(group?.id || '').trim(),
            label: __tmResolveDocGroupName(group)
        })).filter((item) => item.value);
        if (!selectOptions.length) {
            hint(__tmT("settings.noDocumentGroupsAvailable2"), 'warning');
            return { groupId: '', group: null, reason: 'no-groups' };
        }

        const title = String(options?.title || __tmT("task.selectADocumentGroup")).trim() || __tmT("task.selectADocumentGroup");
        const selectedGroupId = await showSelectPrompt(title, selectOptions, defaultGroupId);
        if (!selectedGroupId) return { groupId: '', group: null, reason: 'cancelled' };

        const result = await __tmAddDocsToGroup([docId], selectedGroupId, {
            ...options,
            forceRefresh: options?.forceRefresh !== false,
        });
        if (!result?.group) return { groupId: '', group: null, reason: 'add-failed' };

        try { window.__tmCalendarDocsToGroupCache = null; } catch (e) {}
        try { await window.tmCalendarWarmDocsToGroupCache?.(); } catch (e) {}

        const groupId = String(result.group?.id || selectedGroupId || '').trim();
        return {
            groupId,
            group: result.group,
            reason: result.added ? 'added' : 'existing',
            added: result.added,
            existed: result.existed,
        };
    }

    window.tmOpenAddDocToGroupDialog = async function(docIdsInput, options = {}) {
        const docIds = __tmNormalizeDocIdsForGroupInput(docIdsInput);
        if (!docIds.length) {
            hint(__tmT("settings.currentDocumentNotFound"), 'warning');
            return;
        }

        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        if (!groups.length) {
            hint(__tmT("settings.createADocumentGroupInTheTaskManagerFirst"), 'warning');
            return;
        }

        const currentGroupId = String(SettingsStore.data.currentGroupId || '').trim();
        const defaultGroupId = groups.some((item) => String(item?.id || '').trim() === currentGroupId)
            ? currentGroupId
            : String(groups[0]?.id || '').trim();
        const selectOptions = groups.map((group) => ({
            value: String(group?.id || '').trim(),
            label: __tmResolveDocGroupName(group)
        })).filter((item) => item.value);
        if (!selectOptions.length) {
            hint(__tmT("settings.noDocumentGroupsAvailable2"), 'warning');
            return;
        }

        let title = __tmT("settings.addToATaskManagerGroup");
        if (docIds.length > 1) {
            title = __tmT("settings.addDocumentsToATaskManagerGroup", { length: docIds.length });
        }

        const selectedGroupId = await showSelectPrompt(title, selectOptions, defaultGroupId);
        if (!selectedGroupId) return;

        const result = await __tmAddDocsToGroup(docIds, selectedGroupId, options);
        if (!result?.group || !result.added) return;

        const groupName = __tmResolveDocGroupName(result.group);
        if (result.existed > 0) {
            hint(__tmT("settings.addedDocumentsToAlreadyExisted", { added: result.added, groupName: groupName, existed: result.existed }), 'success');
            return;
        }
        hint(docIds.length > 1 ? __tmT("settings.addedDocumentsTo", { added: result.added, groupName: groupName }) : __tmT("settings.addedToGroup", { groupName: groupName }), 'success');
    };

    window.tmOpenAddOtherBlocksToGroupDialog = async function(blockIdsInput, options = {}) {
        const blockIds = __tmNormalizeOtherBlockRefs(Array.isArray(blockIdsInput) ? blockIdsInput : [blockIdsInput]).map((item) => item.id);
        if (!blockIds.length) {
            hint(__tmT("settings.currentBlockNotFound"), 'warning');
            return;
        }

        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        if (!groups.length) {
            hint(__tmT("settings.createADocumentGroupInTheTaskManagerFirst"), 'warning');
            return;
        }

        const currentGroupId = __tmResolveOtherBlockGroupId();
        const defaultGroupId = groups.some((item) => String(item?.id || '').trim() === currentGroupId)
            ? currentGroupId
            : String(groups[0]?.id || '').trim();
        const selectOptions = groups.map((group) => ({
            value: String(group?.id || '').trim(),
            label: __tmResolveDocGroupName(group)
        })).filter((item) => item.value);
        if (!selectOptions.length) {
            hint(__tmT("settings.noDocumentGroupsAvailable2"), 'warning');
            return;
        }

        const title = blockIds.length > 1 ? __tmT("settings.addBlocksToOtherBlockTabs", { length: blockIds.length }) : __tmT("settings.addToOtherBlockTabs");
        const selectedGroupId = await showSelectPrompt(title, selectOptions, defaultGroupId);
        if (!selectedGroupId) return;

        const result = await __tmAddOtherBlocksToCollection(blockIds, selectedGroupId, options);
        if (!result?.group || !result.added) return;

        const groupName = __tmResolveDocGroupName(result.group);
        if (result.existed > 0) {
            hint(blockIds.length > 1
                ? __tmT("settings.addedBlocksToAlreadyExisted", { added: result.added, groupName: groupName, existed: result.existed })
                : __tmT("settings.addedToDuplicateBlockSAlreadyInTheGroup", { groupName: groupName, existed: result.existed }), 'success');
            return;
        }
        hint(blockIds.length > 1 ? __tmT("settings.addedBlocksTo", { added: result.added, groupName: groupName }) : __tmT("settings.addedTo", { groupName: groupName }), 'success');
    };

    window.tmAutoAddOtherBlocksToCurrentGroup = async function(blockIdsInput, options = {}) {
        const blockIds = __tmNormalizeOtherBlockRefs(Array.isArray(blockIdsInput) ? blockIdsInput : [blockIdsInput]).map((item) => item.id);
        if (!blockIds.length) return { added: 0, existed: 0, invalid: 0, group: null, reason: 'empty' };
        const targetGroupId = __tmResolveAutoOtherBlockTargetGroupId(options?.groupId);
        if (!targetGroupId) {
            return { added: 0, existed: 0, invalid: 0, group: null, reason: 'no-group' };
        }
        return await __tmAddOtherBlocksToCollection(blockIds, targetGroupId, {
            ...options,
            silent: options?.silent !== false,
            forceRefresh: options?.forceRefresh !== false,
        });
    };

    window.tmAutoAddOtherBlocksToSourceDocGroup = async function(blockIdsInput, options = {}) {
        const blockIds = __tmNormalizeOtherBlockRefs(Array.isArray(blockIdsInput) ? blockIdsInput : [blockIdsInput]).map((item) => item.id);
        if (!blockIds.length) return { added: 0, existed: 0, invalid: 0, group: null, reason: 'empty' };
        const docId = await __tmResolveOtherBlockSourceDocId(blockIds, options);
        const target = await __tmEnsureSourceDocGroupForAction(docId, {
            title: __tmT("task.selectADocumentGroup"),
            forceRefresh: options?.forceRefresh !== false,
        });
        const targetGroupId = String(target?.groupId || '').trim();
        if (!targetGroupId) {
            return { added: 0, existed: 0, invalid: 0, group: null, reason: target?.reason || 'no-source-group', docId };
        }
        return await __tmAddOtherBlocksToCollection(blockIds, targetGroupId, {
            ...options,
            silent: options?.silent !== false,
            forceRefresh: options?.forceRefresh !== false,
        });
    };

    // 根据ID获取文档元数据
    async function fetchDocMeta(docId) {
        try {
            const sql = `SELECT content, hpath, ial FROM blocks WHERE id = '${docId}' AND type = 'd' LIMIT 1`;
            const res = await API.call('/api/query/sql', { stmt: sql });
            if (res.code === 0 && res.data && res.data.length > 0) {
                const row = res.data[0] || {};
                return {
                    name: row.content || __tmT("kernel.untitledDocument"),
                    icon: __tmNormalizeDocIconValue(__tmReadIalAttrValue(row.ial, 'icon'))
                };
            }
        } catch (e) {
        }
        return null;
    }

    // 根据索引移除文档
    window.removeDocByIndex = async function(index) {
        __tmUpdateDocTabOverrides('all', [SettingsStore.data.selectedDocIds[index]]);
        await SettingsStore.removeDocId(index);
        await __tmRefreshAfterDocSourceRemoval('all');
    };

    // 清空所有文档
    window.clearAllDocs = async function() {
        if (!confirm(__tmT("settings.clearAllSelectedDocuments"))) return;
        __tmUpdateDocTabOverrides('all', SettingsStore.data.selectedDocIds);
        await SettingsStore.clearDocIds();
        await __tmRefreshAfterDocSourceRemoval('all');
    };

    window.updateQueryLimit = async function(value) {
        state.queryLimit = __TM_TASK_INDEX_QUERY_LIMIT;
        SettingsStore.data.queryLimit = state.queryLimit;
        await SettingsStore.save();
    };

    window.updateRecursiveDocLimit = async function(value) {
        state.recursiveDocLimit = parseInt(value) || 2000;
        SettingsStore.data.recursiveDocLimit = state.recursiveDocLimit;
        await SettingsStore.save();
    };

    window.updateLegacyWin7CompatMode = async function(enabled) {
        SettingsStore.data.legacyWin7CompatMode = !!enabled;
        try { __tmDocExpandCache?.clear?.(); } catch (e) {}
        try { window.__tmInvalidateDocScopeCache?.(); } catch (e) {}
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            try {
                await loadSelectedDocuments({ forceFreshTasks: true, source: 'legacy-win7-compat-mode' });
            } catch (e) {}
        }
    };

    window.updateTaskParentLookupDepth = async function(value) {
        SettingsStore.data.taskParentLookupDepth = __tmNormalizeTaskParentLookupDepth(value);
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            try {
                await loadSelectedDocuments({ source: 'task-parent-lookup-depth' });
            } catch (e) {}
        }
    };

    window.updateCurrentGroupCalendarSearchOptimizationEnabled = async function(enabled) {
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (currentGroupId === 'all') return;
        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        const group = groups.find((item) => String(item?.id || '').trim() === currentGroupId);
        if (!group) return;
        const current = __tmGetGroupCalendarSearchOptimization(group);
        group.calendarSearchOptimization = {
            ...current,
            enabled: !!enabled
        };
        SettingsStore.data.docGroups = groups.map((item) => __tmNormalizeDocGroupConfig(item, SettingsStore.data.docDefaultColorScheme)).filter(Boolean);
        __tmCalendarDocWindowCache.clear();
        await SettingsStore.save();
        try {
            await loadSelectedDocuments();
            render();
        } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateCurrentGroupCalendarSearchOptimizationDays = async function(value) {
        const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (currentGroupId === 'all') return;
        const groups = Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [];
        const group = groups.find((item) => String(item?.id || '').trim() === currentGroupId);
        if (!group) return;
        const current = __tmGetGroupCalendarSearchOptimization(group);
        group.calendarSearchOptimization = {
            ...current,
            days: [7, 30, 60, 90, 120].includes(Number(value)) ? Number(value) : 90
        };
        SettingsStore.data.docGroups = groups.map((item) => __tmNormalizeDocGroupConfig(item, SettingsStore.data.docDefaultColorScheme)).filter(Boolean);
        __tmCalendarDocWindowCache.clear();
        await SettingsStore.save();
        try {
            await loadSelectedDocuments();
            render();
        } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateEnableQuickbar = async function(enabled) {
        SettingsStore.data.enableQuickbar = !!enabled;
        await SettingsStore.save();
        try { globalThis.__taskHorizonQuickbarToggle?.(!!enabled); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateEnableQuickbarInlineMeta = async function(enabled) {
        SettingsStore.data.enableQuickbarInlineMeta = !!enabled;
        await SettingsStore.save();
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateTaskDoneDelightEnabled = async function(enabled) {
        SettingsStore.data.taskDoneDelightEnabled = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateRecurringTaskKeepNativeDoneUntilNextOccurrence = async function(enabled) {
        SettingsStore.data.recurringTaskKeepNativeDoneUntilNextOccurrence = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (!enabled && SettingsStore.data.recurringTaskKeepNativeDoneUntilNextOccurrence === false) {
            await __tmRunRecurringNativeDoneResetSweep({ force: true, source: 'task-repeat-setting-disabled' });
        }
    };

    window.updateFsrsDesiredRetentionPercent = async function(value) {
        const percent = Math.max(80, Math.min(97, Math.round(Number(value) || 90)));
        SettingsStore.data.fsrsDesiredRetention = percent / 100;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateFsrsMaximumIntervalDays = async function(value) {
        SettingsStore.data.fsrsMaximumIntervalDays = Math.max(30, Math.min(3650, Math.round(Number(value) || 3650)));
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateFsrsEnableFuzz = async function(enabled) {
        SettingsStore.data.fsrsEnableFuzz = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateTaskCheckboxCircleStyleEnabled = async function(enabled) {
        const next = !!enabled;
        SettingsStore.data.taskCheckboxCircleStyleEnabled = next;
        await SettingsStore.save();
        try { state.modal?.classList?.toggle('tm-modal--task-checkbox-circle', next); } catch (e) {}
        try { document.querySelectorAll('.tm-task-detail-shell').forEach(el => el.classList?.toggle?.('tm-task-detail--task-checkbox-circle', next)); } catch (e) {}
        try { document.getElementById('tm-task-detail-overlay')?.classList?.toggle('tm-task-detail--task-checkbox-circle', next); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateTaskCheckboxPriorityColorEnabled = async function(enabled) {
        const next = !!enabled;
        SettingsStore.data.taskCheckboxPriorityColorEnabled = next;
        try { globalThis.__tmApplyTaskCheckboxPriorityColorStyle?.(next); } catch (e) {}
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.tmUpdateTopbarButtonVisibility = async function(id, enabled) {
        const key = String(id || '').trim();
        if (!Object.prototype.hasOwnProperty.call(__TM_TOPBAR_BUTTON_VISIBILITY_DEFAULTS, key)) return false;
        const next = __tmNormalizeTopbarButtonVisibility(SettingsStore.data.topbarButtonVisibility);
        next[key] = !!enabled;
        SettingsStore.data.topbarButtonVisibility = next;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            try { render(); } catch (e) {}
        }
        return true;
    };

    function __tmNormalizeQuickbarSettingItems(items, allow, fallbackItems) {
        const source = Array.isArray(items) ? items : fallbackItems;
        const seen = new Set();
        return source.map((v) => {
            const rawKey = String(v || '').trim();
            const customFieldId = __tmParseCustomFieldColumnKey(rawKey);
            return customFieldId ? `customField:${customFieldId}` : rawKey;
        }).filter((v) => {
            if ((!allow.has(v) && !__tmParseCustomFieldColumnKey(v)) || seen.has(v)) return false;
            seen.add(v);
            return true;
        });
    }

    function __tmSetQuickbarSettingItemEnabled(items, key, enabled, allow, fallbackItems, insertAfterKey = '') {
        const normalized = __tmNormalizeQuickbarSettingItems(items, allow, fallbackItems);
        const next = normalized.filter((item) => item !== key);
        if (enabled) {
            const insertIndex = insertAfterKey ? next.indexOf(insertAfterKey) : -1;
            if (insertIndex >= 0) next.splice(insertIndex + 1, 0, key);
            else next.push(key);
        }
        return next;
    }

    window.updateQuickbarInlineField = async function(field, enabled) {
        const allow = new Set(['custom-status', 'custom-completion-time', 'remainingTime', 'taskCompleteAt', 'subtask-count', 'custom-priority', 'custom-start-date', 'custom-focus-summary', 'custom-tomato-estimate-count', 'custom-tomato-count', 'custom-remark']);
        const rawKey0 = String(field || '').trim();
        const rawKey = rawKey0 === 'custom-duration' ? 'custom-focus-summary' : rawKey0;
        const customFieldId = __tmParseCustomFieldColumnKey(rawKey);
        const key = customFieldId ? `customField:${customFieldId}` : rawKey;
        if (!allow.has(key) && !customFieldId) return;
        const prev = Array.isArray(SettingsStore.data.quickbarInlineFields) ? SettingsStore.data.quickbarInlineFields : ['custom-status', 'custom-completion-time'];
        const insertAfterKey = key === 'remainingTime'
            ? 'custom-completion-time'
            : (key === 'custom-completion-time' ? 'custom-start-date' : (key === 'taskCompleteAt' ? 'remainingTime' : ''));
        const next = __tmSetQuickbarSettingItemEnabled(prev, key, !!enabled, allow, ['custom-status', 'custom-completion-time'], insertAfterKey);
        if (!next.length) next.push('custom-status');
        SettingsStore.data.quickbarInlineFields = next;
        await SettingsStore.save();
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
    };

    window.updateQuickbarVisibleItem = async function(field, enabled) {
        const allow = new Set(['custom-status', 'custom-priority', 'custom-start-date', 'custom-completion-time', 'taskCompleteAt', 'custom-focus-summary', 'custom-tomato-estimate-count', 'custom-tomato-count', 'custom-remark', 'action-ai-title', 'action-reminder', 'action-more']);
        const rawKey0 = String(field || '').trim();
        const rawKey = rawKey0 === 'custom-duration' ? 'custom-focus-summary' : rawKey0;
        const customFieldId = __tmParseCustomFieldColumnKey(rawKey);
        const key = customFieldId ? `customField:${customFieldId}` : rawKey;
        if (!allow.has(key) && !customFieldId) return;
        const defaults = ['custom-status', 'custom-priority', 'custom-start-date', 'custom-completion-time', 'custom-focus-summary', 'custom-remark', 'action-ai-title', 'action-reminder', 'action-more'];
        const prev = Array.isArray(SettingsStore.data.quickbarVisibleItems) ? SettingsStore.data.quickbarVisibleItems : defaults;
        SettingsStore.data.quickbarVisibleItems = __tmSetQuickbarSettingItemEnabled(prev, key, !!enabled, allow, defaults, key === 'taskCompleteAt' ? 'custom-completion-time' : '');
        await SettingsStore.save();
        try { globalThis.__taskHorizonQuickbarRefresh?.(); } catch (e) {}
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
    };

    window.updateQuickbarInlineShowOnMobile = async function(enabled) {
        SettingsStore.data.quickbarInlineShowOnMobile = !!enabled;
        await SettingsStore.save();
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateQuickbarSubtaskCountUnfinishedOnly = async function(enabled) {
        SettingsStore.data.quickbarSubtaskCountUnfinishedOnly = !!enabled;
        await SettingsStore.save();
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateEnableTomatoIntegration = async function(enabled) {
        SettingsStore.data.enableTomatoIntegration = !!enabled;
        await SettingsStore.save();
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { duration: true }); } catch (e) {}
        if (!enabled) state.timerFocusTaskId = '';
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            try { render(); } catch (e) {}
        }
    };

    window.updateDocTitleGroupFocusEnabled = async function(enabled) {
        SettingsStore.data.docTitleGroupFocusEnabled = !!enabled;
        await SettingsStore.save();
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { scope: true, duration: true }); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateDocTitleEmbeddedTaskFocusEnabled = async function(enabled) {
        SettingsStore.data.docTitleEmbeddedTaskFocusEnabled = !!enabled;
        await SettingsStore.save();
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { scope: true, duration: true }); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateEnablePointsRewardIntegration = async function(enabled) {
        SettingsStore.data.enablePointsRewardIntegration = !!enabled;
        await SettingsStore.save();
        try { globalThis.__tmPointsPenaltyRuntimeRefresh?.({ reason: 'points-reward-integration-toggle' }); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updatePointsRewardExcludedGroup = async function(groupId, excluded) {
        const gid = String(groupId || '').trim();
        if (!gid) return;
        const validGroupIds = new Set((Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : [])
            .map((group) => String(group?.id || '').trim())
            .filter(Boolean));
        if (!validGroupIds.has(gid)) return;
        const current = new Set((Array.isArray(SettingsStore.data.pointsRewardExcludedGroupIds) ? SettingsStore.data.pointsRewardExcludedGroupIds : [])
            .map((id) => String(id || '').trim())
            .filter((id) => id && validGroupIds.has(id)));
        if (excluded) current.add(gid);
        else current.delete(gid);
        SettingsStore.data.pointsRewardExcludedGroupIds = Array.from(current);
        await SettingsStore.save();
        if (excluded && typeof resolveDocIdsFromGroups === 'function') {
            try {
                void resolveDocIdsFromGroups({
                    groupId: gid,
                    includeQuickAddDoc: false,
                    skipPersistedScope: true,
                    forceRefreshScope: true,
                });
            } catch (e) {}
        }
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
    };

    window.updateEnablePointsPenaltyIntegration = async function(enabled) {
        SettingsStore.data.enablePointsPenaltyIntegration = !!enabled;
        await SettingsStore.save();
        try { globalThis.__tmPointsPenaltyRuntimeRefresh?.({ reason: 'points-penalty-toggle' }); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updatePointsPenaltyScheduleEnabled = async function(enabled) {
        SettingsStore.data.pointsPenaltyScheduleEnabled = !!enabled;
        await SettingsStore.save();
        try { globalThis.__tmPointsPenaltyRuntimeRefresh?.({ reason: 'points-penalty-schedule-toggle' }); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updatePointsPenaltyDeadlineEnabled = async function(enabled) {
        SettingsStore.data.pointsPenaltyDeadlineEnabled = !!enabled;
        await SettingsStore.save();
        try { globalThis.__tmPointsPenaltyRuntimeRefresh?.({ reason: 'points-penalty-deadline-toggle' }); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updatePointsPenaltyScheduleAmount = async function(value) {
        const amount = Number(value);
        SettingsStore.data.pointsPenaltyScheduleAmount = Number.isFinite(amount) ? Math.max(0, Math.min(9999, Math.round(amount))) : 0;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updatePointsPenaltyDeadlineAmount = async function(value) {
        const amount = Number(value);
        SettingsStore.data.pointsPenaltyDeadlineAmount = Number.isFinite(amount) ? Math.max(0, Math.min(9999, Math.round(amount))) : 0;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updatePointsPenaltyCheckTimes = async function(value) {
        const lines = String(value || '').split(/\r?\n/);
        const seen = new Set();
        const out = [];
        const parseLine = (input) => {
            const text = String(input || '').trim();
            if (!text) return null;
            let dayOffset = 0;
            let hh = NaN;
            let mm = NaN;
            let hasOffset = false;
            let m = /^\+(\d+)\s+(\d{1,2}):(\d{2})$/.exec(text);
            if (m) {
                hasOffset = true;
                dayOffset = Number(m[1]);
                hh = Number(m[2]);
                mm = Number(m[3]);
            } else {
                m = /^(\d{1,2}):(\d{2})$/.exec(text);
                if (!m) return null;
                hh = Number(m[1]);
                mm = Number(m[2]);
            }
            if (!Number.isInteger(dayOffset)) return null;
            if (hasOffset && (dayOffset < 1 || dayOffset > 7)) return null;
            if (!hasOffset) dayOffset = 0;
            if (!Number.isInteger(hh) || !Number.isInteger(mm)) return null;
            if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
            const timeText = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
            return {
                dayOffset,
                minute: hh * 60 + mm,
                normalized: dayOffset > 0 ? `+${dayOffset} ${timeText}` : timeText,
            };
        };
        lines.forEach((line) => {
            const parsed = parseLine(line);
            if (!parsed) return;
            if (seen.has(parsed.normalized)) return;
            seen.add(parsed.normalized);
            out.push(parsed);
        });
        out.sort((a, b) => {
            if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
            if (a.minute !== b.minute) return a.minute - b.minute;
            return a.normalized.localeCompare(b.normalized);
        });
        SettingsStore.data.pointsPenaltyCheckTimes = out.length ? out.map((item) => item.normalized) : ['23:00', '+1 08:00'];
        await SettingsStore.save();
        try { globalThis.__tmPointsPenaltyRuntimeRefresh?.({ reason: 'points-penalty-check-times-updated' }); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updatePointsPenaltyCheckOnStartup = async function(enabled) {
        SettingsStore.data.pointsPenaltyCheckOnStartup = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updatePointsPenaltyConfirmModalEnabled = async function(enabled) {
        SettingsStore.data.pointsPenaltyConfirmModalEnabled = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    function __tmNotifyTomatoPolicyChanged(reason) {
        SettingsStore.data.tomatoPolicyRevision = Math.max(0, Number(SettingsStore.data.tomatoPolicyRevision) || 0) + 1;
        try {
            window.dispatchEvent(new CustomEvent('task-horizon:tomato-policy-changed', {
                detail: {
                    policyRevision: SettingsStore.data.tomatoPolicyRevision,
                    policy: {
                        enabled: SettingsStore.data.enableTomatoIntegration !== false,
                        tomatoSpentAttrMode: String(SettingsStore.data.tomatoSpentAttrMode || 'minutes') === 'hours' ? 'hours' : 'minutes',
                        tomatoActualCountBySpentEnabled: SettingsStore.data.tomatoActualCountBySpentEnabled !== false,
                        tomatoSpentAttrKeyMinutes: String(SettingsStore.data.tomatoSpentAttrKeyMinutes || 'custom-tomato-minutes'),
                        tomatoSpentAttrKeyHours: String(SettingsStore.data.tomatoSpentAttrKeyHours || 'custom-tomato-time'),
                        tomatoCountAttrKey: String(SettingsStore.data.tomatoCountAttrKey || 'custom-tomato-count'),
                        policyRevision: SettingsStore.data.tomatoPolicyRevision,
                    },
                    reason: String(reason || 'settings'),
                }
            }));
        } catch (e) {}
    }

    window.updateTomatoSpentAttrMode = async function(mode) {
        const v = String(mode || '').trim();
        SettingsStore.data.tomatoSpentAttrMode = (v === 'hours') ? 'hours' : 'minutes';
        __tmNotifyTomatoPolicyChanged('spent-mode');
        await SettingsStore.save();
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { duration: true }); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            loadSelectedDocuments();
        }
        if (state.homepageOpen) {
            try { __tmScheduleHomepageRefresh('tomato-spent-mode-changed', 0); } catch (e) {}
        }
    };

    window.updateTomatoActualCountBySpentEnabled = async function(enabled) {
        SettingsStore.data.tomatoActualCountBySpentEnabled = !!enabled;
        __tmNotifyTomatoPolicyChanged('actual-count-mode');
        await SettingsStore.save();
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { duration: true }); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            loadSelectedDocuments();
        }
        if (state.homepageOpen) {
            try { __tmScheduleHomepageRefresh('tomato-actual-count-mode-changed', 0); } catch (e) {}
        }
    };

    window.updateTomatoSpentAttrKeyMinutes = async function(value) {
        SettingsStore.data.tomatoSpentAttrKeyMinutes = String(value || '').trim();
        __tmNotifyTomatoPolicyChanged('spent-minutes-key');
        await SettingsStore.save();
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { duration: true }); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.modal && document.body.contains(state.modal)) {
            loadSelectedDocuments();
        }
        if (state.homepageOpen) {
            try { __tmScheduleHomepageRefresh('tomato-spent-minutes-key-changed', 0); } catch (e) {}
        }
    };

    window.updateTomatoSpentAttrKeyHours = async function(value) {
        SettingsStore.data.tomatoSpentAttrKeyHours = String(value || '').trim();
        __tmNotifyTomatoPolicyChanged('spent-hours-key');
        await SettingsStore.save();
        try { globalThis.__tmMarkDocTitleMarkersDirty?.(null, { duration: true }); } catch (e) {}
        try { globalThis.__taskHorizonQuickbarRefreshInline?.(); } catch (e) {}
        if (state.modal && document.body.contains(state.modal)) {
            loadSelectedDocuments();
        }
        if (state.homepageOpen) {
            try { __tmScheduleHomepageRefresh('tomato-spent-hours-key-changed', 0); } catch (e) {}
        }
    };

    window.updateTomatoCountAttrKey = async function(value) {
        SettingsStore.data.tomatoCountAttrKey = String(value || '').trim() || 'custom-tomato-count';
        __tmNotifyTomatoPolicyChanged('count-key');
        await SettingsStore.save();
        if (state.modal && document.body.contains(state.modal)) {
            loadSelectedDocuments();
        }
    };

    window.updateTomatoEstimateAttrKey = async function(value) {
        SettingsStore.data.tomatoEstimateAttrKey = String(value || '').trim() || 'custom-tomato-estimate-count';
        await SettingsStore.save();
        if (state.modal && document.body.contains(state.modal)) {
            loadSelectedDocuments();
        }
    };

    window.updateShowCompletedTasks = async function(enabled) {
        return window.tmToggleShowCompletedTasks(!!enabled, { documentGroup: true });
    };

    window.updateExcludeCompletedTasks = async function(enabled) {
        return window.updateShowCompletedTasks?.(!enabled);
    };

    window.updateSemanticDateAutoPromptEnabled = async function(enabled) {
        SettingsStore.data.semanticDateAutoPromptEnabled = !!enabled;
        await SettingsStore.save();
        if (!enabled) {
            try { __tmCloseSemanticDateConfirmModal(); } catch (e) {}
        }
        if (state.settingsModal) showSettings();
    };

    window.updateSemanticDateDefaultReminderTime = async function(value) {
        const raw = String(value || '').trim();
        const m = raw.match(/^(\d{1,2}):(\d{2})$/);
        const hh = m ? Number(m[1]) : NaN;
        const mm = m ? Number(m[2]) : NaN;
        SettingsStore.data.semanticDateDefaultReminderTime = (Number.isInteger(hh) && Number.isInteger(mm) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59)
            ? `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
            : '08:00';
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateDefaultViewMode = async function(mode) {
        const next = __tmGetSafeViewMode(mode);
        SettingsStore.data.defaultViewMode = next;
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('desktop-default-view');
        if (state.settingsModal) showSettings();
    };

    window.updateDefaultViewModeMobile = async function(mode) {
        const next = __tmGetSafeViewMode(mode);
        SettingsStore.data.defaultViewModeMobile = next;
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('mobile-default-view');
        if (state.settingsModal) showSettings();
    };

    window.updateMobileAutoOpenOnStartup = async function(enabled) {
        SettingsStore.data.mobileAutoOpenOnStartup = enabled === true;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateShortcutSidebarEnabled = async function(enabled) {
        SettingsStore.data.shortcutSidebarEnabled = enabled === true;
        await SettingsStore.save();
        __tmShortcutSidebar.syncEnabled();
        __tmDispatchDockSettingsChanged('shortcut-sidebar-enabled');
        if (state.settingsModal) showSettings();
    };

    window.updateMobileSidebarEnabled = async function(enabled) {
        SettingsStore.data.mobileSidebarEnabled = enabled === true;
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('mobile-sidebar-enabled');
        if (state.settingsModal) showSettings();
    };

    window.updateDockSidebarEnabled = async function(enabled) {
        SettingsStore.data.dockSidebarEnabled = !!enabled;
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('dock-enabled');
        if (state.settingsModal) showSettings();
    };

    let __tmDesktopOverlayReloadPending = false;
    let __tmDesktopOverlayReloadScheduled = false;

    function __tmScheduleSiyuanReloadAfterSettingsClose() {
        if (!__tmDesktopOverlayReloadPending || __tmDesktopOverlayReloadScheduled) return;
        __tmDesktopOverlayReloadScheduled = true;
        __tmDesktopOverlayReloadPending = false;
        try { SettingsStore.syncToLocal?.(); } catch (e) {}
        const reload = () => {
            try { window.location.reload(); } catch (e) {}
        };
        try { setTimeout(reload, 0); } catch (e) { reload(); }
    }

    window.updateDesktopOpenInOverlay = async function(enabled) {
        const next = !!enabled;
        const wasEnabled = SettingsStore.data.desktopOpenInOverlay === true;
        if (!wasEnabled && next) {
            __tmDesktopOverlayReloadPending = true;
            __tmDesktopOverlayReloadScheduled = false;
        } else if (!next) {
            __tmDesktopOverlayReloadPending = false;
        }
        SettingsStore.data.desktopOpenInOverlay = next;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateDockDefaultViewMode = async function(mode) {
        const next = String(mode || '').trim();
        SettingsStore.data.dockDefaultViewMode = (next === 'follow-mobile' || __TM_ALL_VIEWS.some(v => v.id === next))
            ? next
            : 'follow-mobile';
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('dock-default-view');
        if (state.settingsModal) showSettings();
    };

    window.updateDockSidebarFollowCurrentDocument = async function(enabled) {
        SettingsStore.data.dockSidebarFollowCurrentDocument = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateTaskTitleClickAction = async function(value) {
        SettingsStore.data.taskTitleClickAction = __tmNormalizeTaskTitleClickAction(value);
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('task-title-click-action');
        if (state.settingsModal) showSettings();
    };

    window.updateDockTaskTitleClickAction = async function(value) {
        SettingsStore.data.dockTaskTitleClickAction = __tmNormalizeTaskTitleClickOverride(value);
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('dock-task-title-click-action');
        if (state.settingsModal) showSettings();
    };

    window.updateMobileTaskTitleClickAction = async function(value) {
        SettingsStore.data.mobileTaskTitleClickAction = __tmNormalizeTaskTitleClickOverride(value);
        await SettingsStore.save();
        __tmDispatchDockSettingsChanged('mobile-task-title-click-action');
        if (state.settingsModal) showSettings();
    };

    window.updateChecklistCompactMetaFieldVisibility = async function(scope, fieldKey, enabled) {
        const rawScope = String(scope || '').trim();
        const scopeKey = rawScope === 'dock'
            ? 'dock'
            : (rawScope === 'desktop' ? 'desktop' : 'mobile');
        const normalizedField = String(fieldKey || '').trim();
        const customFieldId = __tmParseCustomFieldColumnKey(normalizedField);
        const compactFieldKey = customFieldId ? `customField:${customFieldId}` : normalizedField;
        if (!__TM_CHECKLIST_COMPACT_META_FIELD_OPTIONS.some((item) => item.key === compactFieldKey) && !customFieldId) return;
        const settingsKey = scopeKey === 'desktop'
            ? 'desktopChecklistCompactMetaFields'
            : 'dockChecklistCompactMetaFields';
        const current = new Set(__tmNormalizeCompactChecklistMetaFields(SettingsStore.data[settingsKey]));
        if (enabled) current.add(compactFieldKey);
        else current.delete(compactFieldKey);
        SettingsStore.data[settingsKey] = __tmNormalizeCompactChecklistMetaFields(Array.from(current), []);
        if (scopeKey !== 'desktop') {
            SettingsStore.data.mobileChecklistCompactMetaFields = SettingsStore.data[settingsKey].slice();
        }
        await SettingsStore.save();
        if (scopeKey !== 'desktop') {
            __tmDispatchDockSettingsChanged('dock-checklist-compact-meta-fields');
        }
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
        if (state.modal && document.body.contains(state.modal)) {
            __tmScheduleSettingsViewRefresh('checklist-compact-meta-fields');
        }
    };

    window.updateChecklistCompactRightFontSize = async function(value) {
        SettingsStore.data.checklistCompactRightFontSize = __tmNormalizeChecklistCompactRightFontSize(value);
        await SettingsStore.save();
        if (globalThis.__tmRuntimeHost?.isDesktopDockHost?.() ?? (__tmIsDockHost() && !__tmIsRuntimeMobileClient())) {
            __tmDispatchDockSettingsChanged('checklist-compact-right-font-size');
        }
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            __tmScheduleSettingsViewRefresh('checklist-compact-right-font-size');
        }
    };

    window.updateTimelineCardFieldVisibility = async function(fieldKey, enabled) {
        const normalizedField = String(fieldKey || '').trim();
        if (!__TM_TIMELINE_CARD_FIELD_OPTIONS.some((item) => item.key === normalizedField)) return;
        const current = new Set(__tmNormalizeTimelineCardFields(SettingsStore.data.timelineCardFields));
        if (enabled) current.add(normalizedField);
        else current.delete(normalizedField);
        SettingsStore.data.timelineCardFields = __tmNormalizeTimelineCardFields(Array.from(current), []);
        await SettingsStore.save();
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
        if (state.modal && document.body.contains(state.modal)) {
            __tmScheduleSettingsViewRefresh('timeline-card-field-visibility');
        }
    };

    function __tmPersistViewControlSettings() {
        try {
            const pending = SettingsStore.save();
            const immediate = SettingsStore.saveNow?.();
            Promise.resolve(immediate || pending).catch(() => null);
        } catch (e) {}
    }

    function __tmRefreshViewControlSettingsInPlace() {
        try { state.__tmRefreshEnabledViewSettingsLight?.(); } catch (e) {}
        try { globalThis.__tmRefreshViewSwitcherControlsInPlace?.(state.modal); } catch (e) {}
    }

    window.updateEnabledView = async function(mode, enabled) {
        const id = String(mode || '').trim();
        if (!__TM_ALL_VIEWS.some(v => v.id === id)) return;
        const previousView = String(state.viewMode || '').trim();
        const current = __tmGetEnabledViews();
        let next = current.slice();
        if (enabled) {
            if (!next.includes(id)) next.push(id);
        } else {
            if (next.length <= 1) {
                try { hint(__tmT("settings.keepAtLeastOneView"), 'warning'); } catch (e) {}
                try { state.__tmRefreshEnabledViewSettingsLight?.(); } catch (e) {}
                return false;
            }
            next = next.filter(v => v !== id);
        }
        SettingsStore.data.enabledViews = __tmNormalizeEnabledViews(next);
        SettingsStore.data.defaultViewMode = __tmGetSafeViewMode(SettingsStore.data.defaultViewMode);
        state.viewMode = __tmGetSafeViewMode(state.viewMode);
        __tmRefreshViewControlSettingsInPlace();
        __tmDispatchDockSettingsChanged('enabled-views');
        __tmPersistViewControlSettings();
        if (previousView === state.viewMode) return true;
        const refreshAfterViewChange = async () => {
            if ((previousView === __TM_CUSTOM_BOARD_VIEW_MODE || state.viewMode === __TM_CUSTOM_BOARD_VIEW_MODE)) {
                try { await loadSelectedDocuments({ source: 'enabled-view-change', preferFastFirstPaint: true }); } catch (e) {}
            }
            if (state.modal && document.body.contains(state.modal)) render();
        };
        void refreshAfterViewChange();
        return true;
    };

    window.tmMoveEnabledView = async function(mode, direction, ev = null) {
        try { ev?.stopPropagation?.(); } catch (e) {}
        const id = String(mode || '').trim();
        const delta = Math.sign(Number(direction) || 0);
        const current = __tmGetEnabledViews();
        const index = current.indexOf(id);
        const nextIndex = index + delta;
        if (index < 0 || !delta || nextIndex < 0 || nextIndex >= current.length) return false;
        [current[index], current[nextIndex]] = [current[nextIndex], current[index]];
        SettingsStore.data.enabledViews = __tmNormalizeEnabledViews(current);
        __tmRefreshViewControlSettingsInPlace();
        __tmDispatchDockSettingsChanged('enabled-view-order');
        __tmPersistViewControlSettings();
        return true;
    };

    window.updateViewSwitcherStyle = async function(value) {
        SettingsStore.data.viewSwitcherStyle = String(value || '').trim() === 'icons' ? 'icons' : 'text';
        SettingsStore.data.viewSwitcherStyleVersion = 1;
        try { state.__tmRefreshViewSwitcherStyleSettingsLight?.(SettingsStore.data.viewSwitcherStyle); } catch (e) {}
        try { globalThis.__tmRefreshViewSwitcherControlsInPlace?.(state.modal); } catch (e) {}
        __tmDispatchDockSettingsChanged('view-switcher-style');
        __tmPersistViewControlSettings();
    };

    window.updateKanbanCompactMode = async function(enabled) {
        SettingsStore.data.kanbanCompactMode = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateKanbanAppearance = async function(value) {
        SettingsStore.data.kanbanAppearance = value === 'classic' ? 'classic' : 'lanes';
        await SettingsStore.save();
        try { __tmKanbanColsHtmlCache = null; } catch (e) {}
        if (state.settingsModal) showSettings();
        const viewMode = String(state.viewMode || '').trim();
        if ((viewMode !== 'kanban' && viewMode !== 'comboBoard') || !(state.modal instanceof Element)) return;
        const body = state.modal.querySelector('.tm-body--kanban');
        const index = body ? __tmGetKanbanBoardNavIndex(body) : -1;
        const key = index >= 0 ? body.querySelectorAll('.tm-kanban-col')[index]?.getAttribute('data-col-key') : '';
        __tmCleanupKanbanLaneAppearance();
        __tmRecomputeTaskProjection({ reason: 'kanban-appearance' });
        if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        const nextBody = state.modal?.querySelector('.tm-body--kanban');
        if (nextBody && key) {
            const restoreColumn = () => {
                if (!nextBody.isConnected) return;
                const left = __tmGetKanbanColumnSnapLeftByKey(nextBody, key);
                if (Number.isFinite(left)) nextBody.scrollLeft = left;
                __tmSyncKanbanBoardNav(nextBody, { force: true });
            };
            restoreColumn();
            // The existing rerender also restores raw offsets on the next
            // frame. Restore this column after that to account for the gap.
            requestAnimationFrame(() => requestAnimationFrame(restoreColumn));
        }
    };

    window.updateKanbanLaneColorStrength = async function(value, persist = true) {
        const strength = __tmNormalizeKanbanLaneColorStrength(value);
        SettingsStore.data.kanbanLaneColorStrength = strength;
        state.modal?.querySelectorAll('.tm-body--kanban[data-kanban-appearance="lanes"]').forEach(body => {
            body.style.setProperty('--tm-kanban-lane-strength', `${strength}%`);
        });
        state.__tmKanbanLaneAppearance?.schedule();
        if (persist) await SettingsStore.save();
    };

    window.updateChecklistCompactMode = async function(enabled) {
        SettingsStore.data.checklistCompactMode = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateChecklistCompactTreeGuides = async function(enabled) {
        SettingsStore.data.checklistCompactTreeGuides = !!enabled;
        SettingsStore.data.checklistCompactTreeGuidesUpdatedAt = Date.now();
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateKanbanColumnWidth = async function(width) {
        const n = Number(width);
        SettingsStore.data.kanbanColumnWidth = Number.isFinite(n) ? Math.max(220, Math.min(520, Math.round(n))) : 320;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateWhiteboardAllTabsCardMinWidth = async function(width) {
        const n = Number(width);
        SettingsStore.data.whiteboardAllTabsCardMinWidth = Number.isFinite(n) ? Math.max(220, Math.min(520, Math.round(n))) : 320;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            __tmScheduleSettingsViewRefresh('whiteboard-all-tabs-card-min-width');
        }
    };

    window.updateWhiteboardStreamMobileTwoColumns = async function(enabled) {
        SettingsStore.data.whiteboardStreamMobileTwoColumns = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            __tmScheduleSettingsViewRefresh('whiteboard-stream-mobile-two-columns');
        }
    };

    window.updateWhiteboardSequenceScope = async function(scope) {
        SettingsStore.data.whiteboardSequenceScope = __tmNormalizeWhiteboardSequenceScope(scope);
        await SettingsStore.save();
        try { __tmRecomputeTaskProjection({ reason: 'whiteboard-sequence-scope' }); } catch (e) {}
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateWhiteboardSequenceShowUnplacedTasks = async function(enabled) {
        SettingsStore.data.whiteboardSequenceShowUnplacedTasks = !!enabled;
        await SettingsStore.save();
        try { __tmRecomputeTaskProjection({ reason: 'whiteboard-sequence-unplaced-tasks' }); } catch (e) {}
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateWhiteboardNoteDefaultFontSize = async function(value) {
        const n = Number(value);
        SettingsStore.data.whiteboardNoteDefaultFontSize = Number.isFinite(n) ? Math.max(10, Math.min(40, Math.round(n))) : 20;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateKanbanFillColumns = async function(enabled) {
        SettingsStore.data.kanbanFillColumns = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateKanbanShowDoneColumn = async function(enabled) {
        SettingsStore.data.kanbanShowDoneColumn = !!enabled;
        await SettingsStore.save();
        try { __tmKanbanColsHtmlCache = null; } catch (e) {}
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateTaskCardFieldVisibility = async function(view, field, enabled) {
        const prevCustomFieldPlan = __tmBuildRuntimeCustomFieldLoadPlan();
        const viewKey = String(view || '').trim() === 'whiteboard' ? 'whiteboardCardFields' : 'kanbanCardFields';
        const current = new Set(__tmNormalizeTaskCardFieldList(SettingsStore.data[viewKey], ['priority', 'status', 'date']));
        const key = String(field || '').trim();
        if (!key) return;
        if (enabled) current.add(key);
        else current.delete(key);
        SettingsStore.data[viewKey] = __tmNormalizeTaskCardFieldList(Array.from(current), ['priority', 'status', 'date']);
        await SettingsStore.save();
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
        if (state.modal && document.body.contains(state.modal)) {
            const nextCustomFieldPlan = __tmBuildRuntimeCustomFieldLoadPlan();
            if (__tmDoesCustomFieldPlanNeedReload(prevCustomFieldPlan, nextCustomFieldPlan)) {
                await loadSelectedDocuments({ showInlineLoading: false, source: 'task-card-fields' });
                return;
            }
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateTaskCardAlwaysShowField = async function(field, enabled) {
        const current = new Set(__tmGetTaskCardAlwaysShowFieldList());
        const key = String(field || '').trim();
        if (!key) return;
        if (enabled) current.add(key);
        else current.delete(key);
        SettingsStore.data.taskCardAlwaysShowFields = __tmNormalizeTaskCardAlwaysShowFields(Array.from(current), ['priority', 'status', 'date']);
        SettingsStore.data.taskCardDateOnlyWithValue = !SettingsStore.data.taskCardAlwaysShowFields.includes('date');
        await SettingsStore.save();
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateTaskCardDateOnlyWithValue = async function(enabled) {
        const current = new Set(__tmGetTaskCardAlwaysShowFieldList());
        if (enabled) current.delete('date');
        else current.add('date');
        SettingsStore.data.taskCardAlwaysShowFields = __tmNormalizeTaskCardAlwaysShowFields(Array.from(current), ['priority', 'status', 'date']);
        SettingsStore.data.taskCardDateOnlyWithValue = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateDocH2SubgroupEnabled = async function(enabled) {
        SettingsStore.data.docH2SubgroupEnabled = !!enabled;
        await SettingsStore.save();
        try { __tmRecomputeTaskProjection({ reason: 'doc-heading-subgroup' }); } catch (e) {}
        if (enabled) {
            try { await __tmWarmKanbanDocHeadings(state.__tmLoadedDocIdsForTasks || []); } catch (e) {}
        }
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateAlwaysShowTaskDocHeadingGroups = async function(enabled) {
        SettingsStore.data.alwaysShowTaskDocHeadingGroups = !!enabled;
        await SettingsStore.save();
        try { __tmRecomputeTaskProjection({ reason: 'doc-heading-group-visibility' }); } catch (e) {}
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateShowTasklessDocHeadingGroups = async function(enabled) {
        SettingsStore.data.showTasklessDocHeadingGroups = !!enabled;
        await SettingsStore.save();
        try { __tmRecomputeTaskProjection({ reason: 'taskless-doc-heading-groups' }); } catch (e) {}
        if (enabled) {
            try { await __tmWarmKanbanDocHeadings(state.__tmLoadedDocIdsForTasks || []); } catch (e) {}
        }
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateGroupByTaskName = async function(enabled) {
        SettingsStore.data.groupByTaskName = !!enabled;
        if (enabled) {
            SettingsStore.data.groupMode = 'task';
            SettingsStore.data.groupByDocName = false;
            SettingsStore.data.groupByTime = false;
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = false;
        } else {
            SettingsStore.data.groupMode = 'none';
        }
        await SettingsStore.save();
        state.groupByHeadingName = false;
        state.groupByDocName = SettingsStore.data.groupByDocName;
        state.groupByTaskName = SettingsStore.data.groupByTaskName;
        state.groupByTime = SettingsStore.data.groupByTime;
        state.quadrantEnabled = !!(SettingsStore.data.quadrantConfig && SettingsStore.data.quadrantConfig.enabled);
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateDurationFormat = async function(format) {
        const v = String(format || '').trim();
        const next = (v === 'minutes') ? 'minutes' : 'hours';
        const current = String(SettingsStore.data.durationFormat || 'hours').trim() === 'minutes' ? 'minutes' : 'hours';
        if (next === current) return;
        let ok = false;
        try {
            ok = await showConfirm(__tmT("settings.switchDurationUnit"), __tmT("settings.afterSwitchingNumbersInExistingTasksAndPresetsAre"));
        } catch (e) {
            ok = false;
        }
        if (!ok) {
            if (state.settingsModal) showSettings();
            return;
        }
        SettingsStore.data.durationFormat = next;
        state.durationFormat = SettingsStore.data.durationFormat;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateRemainingTimeUseWorkdays = async function(enabled) {
        SettingsStore.data.remainingTimeUseWorkdays = !!enabled;
        state.listRenderSignature = '';
        state.listDomRenderSignature = '';
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updatePinNewTasksByDefault = async function(enabled) {
        SettingsStore.data.pinNewTasksByDefault = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateQuickAddDefaultCompletionToday = async function(enabled) {
        SettingsStore.data.quickAddDefaultCompletionToday = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateSubtaskInheritedField = async function(field, enabled) {
        const rawKey = String(field || '').trim();
        const customFieldId = __tmParseCustomFieldColumnKey(rawKey);
        const key = customFieldId ? `customField:${customFieldId}` : rawKey;
        if (!__TM_SUBTASK_INHERIT_FIELD_OPTIONS.some((item) => item.key === key) && !customFieldId) return;
        const current = new Set(__tmNormalizeSubtaskInheritedFields(SettingsStore.data.subtaskInheritedFields, []));
        if (enabled) current.add(key);
        else current.delete(key);
        SettingsStore.data.subtaskInheritedFields = __tmNormalizeSubtaskInheritedFields(Array.from(current), []);
        await SettingsStore.save();
        if (state.settingsModal) { try { state.__tmSettingsChipLightRefresh?.(); } catch (e) {} }
    };

    window.updateEnableMoveBlockToDailyNote = async function(enabled) {
        SettingsStore.data.enableMoveBlockToDailyNote = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateNewTaskDailyNoteAppendToBottom = async function(enabled) {
        SettingsStore.data.newTaskDailyNoteAppendToBottom = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateNewTaskDailyNoteTargetHeadingText = async function(value) {
        SettingsStore.data.newTaskDailyNoteTargetHeadingText = String(value || '').trim();
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateDeleteTaskRemovesWhiteboardCards = async function(enabled) {
        SettingsStore.data.deleteTaskRemovesWhiteboardCards = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateTaskDeleteMode = async function(value) {
        SettingsStore.data.taskDeleteMode = __tmNormalizeTaskDeleteMode(value);
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateTaskRecycleDocId = async function(value) {
        SettingsStore.data.taskRecycleDocId = String(value || '').trim();
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateProtectTasksBeforeDocumentDelete = async function(enabled) {
        SettingsStore.data.protectTasksBeforeDocumentDelete = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateTaskCompletionArchiveMode = async function(value) {
        SettingsStore.data.taskCompletionArchiveMode = __tmNormalizeTaskCompletionArchiveMode(value);
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateTaskCompletionArchiveDocId = async function(value) {
        SettingsStore.data.taskCompletionArchiveDocId = String(value || '').trim();
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateNewTaskDailyNoteNotebookId = async function(value) {
        SettingsStore.data.newTaskDailyNoteNotebookId = String(value || '').trim();
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    window.updateHeadingGroupCreateAtSectionEnd = async function(enabled) {
        SettingsStore.data.headingGroupCreateAtSectionEnd = !!enabled;
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
    };

    async function __tmCollectDefaultNewTaskSearchDocs() {
        let loaded = [];
        if (typeof globalThis.__tmEnsureAllDocumentsLoaded === 'function') {
            try { loaded = await globalThis.__tmEnsureAllDocumentsLoaded(true); } catch (e) {}
        }
        const docsById = new Map();
        const collect = (list) => {
            (Array.isArray(list) ? list : []).forEach((doc) => {
                const id = String((typeof doc === 'object' ? doc?.id : doc) || '').trim();
                if (!id || id === '__dailyNote__') return;
                const previous = docsById.get(id) || {};
                docsById.set(id, typeof doc === 'object'
                    ? { ...previous, ...doc, id }
                    : { ...previous, id, name: previous.name || id });
            });
        };
        collect(loaded);
        collect(state.allDocuments);
        collect(state.taskTree);
        collect(SettingsStore.data.selectedDocIds);
        (Array.isArray(SettingsStore.data.docGroups) ? SettingsStore.data.docGroups : []).forEach((group) => collect(group?.docs));
        const currentId = String(SettingsStore.data.newTaskDocId || '').trim();
        if (currentId && currentId !== '__dailyNote__' && !docsById.has(currentId)) {
            docsById.set(currentId, { id: currentId, name: currentId });
        }
        return Array.from(docsById.values());
    }

    window.tmOpenNewTaskDocSearch = async function(buttonEl) {
        const button = buttonEl instanceof HTMLButtonElement ? buttonEl : null;
        if (button) button.disabled = true;
        try {
            const docs = await __tmCollectDefaultNewTaskSearchDocs();
            if (typeof globalThis.__tmOpenDocSearchPrompt !== 'function') {
                hint(__tmT("settings.theDocumentSearchComponentIsNotLoadedYetRefresh"), 'warning');
                return false;
            }
            const selectedId = await globalThis.__tmOpenDocSearchPrompt(__tmT("settings.selectInboxDocument"), docs, {
                placeholder: __tmT("calendar.searchDocumentNameAliasPathOrId"),
                emptyText: __tmT("calendar.noMatchingDocuments"),
                limit: 80,
            });
            const nextId = String(selectedId || '').trim();
            if (!nextId || nextId === '__dailyNote__') return false;
            await updateNewTaskDocId(nextId, { refreshPicker: false });
            showSettings();
            return true;
        } catch (e) {
            hint(__tmT("settings.failedToSearchDocuments", { value1: String(e?.message || e || __tmT("plugin.unknownError")) }), 'error');
            return false;
        } finally {
            if (button && button.isConnected) button.disabled = false;
        }
    };

    window.updateHideInboxFromAllTab = async function(enabled) {
        SettingsStore.data.hideInboxFromAllTab = !!enabled;
        await SettingsStore.save();
        __tmRecomputeTaskProjection({ reason: 'inbox-all-tab-visibility' });
        if (state.settingsModal) showSettings();
        if (state.modal && document.body.contains(state.modal)) {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        }
    };

    window.updateNewTaskLocationMode = async function(value) {
        SettingsStore.data.newTaskDefaultLocationMode = __tmNormalizeNewTaskDefaultLocationMode(value);
        await SettingsStore.save();
        const qa = state.quickAdd;
        if (qa) {
            const location = await __tmResolveQuickAddInitialLocation();
            qa.docMode = location?.mode === 'dailyNote' ? 'dailyNote' : 'doc';
            qa.docId = String(location?.docId || '').trim();
            try { window.tmQuickAddRenderMeta?.(); } catch (e) {}
        }
        if (state.quickAddDocPicker) {
            try { window.tmQuickAddOpenDocPicker?.(); } catch (e) {}
        }
        if (state.settingsModal) showSettings();
    };

    // Keep the previous global name available for older settings markup.
    window.updateNewTaskDefaultLocationMode = window.updateNewTaskLocationMode;

    window.updateNewTaskDocId = async function(value, options) {
        const previousDocId = String(SettingsStore.data.newTaskDocId || '').trim();
        const v = String(value || '').trim();
        if (v === '__dailyNote__') {
            SettingsStore.data.newTaskDocId = previousDocId;
            SettingsStore.data.newTaskDefaultLocationMode = 'dailyNote';
        } else if (v === '__lastSelected__') {
            SettingsStore.data.newTaskDocId = previousDocId;
            SettingsStore.data.newTaskDefaultLocationMode = 'lastSelected';
        } else {
            SettingsStore.data.newTaskDocId = v;
        }
        await SettingsStore.save();
        const opt = (options && typeof options === 'object') ? options : {};
        if (opt.refreshQuickAdd !== false) {
            const qa = state.quickAdd;
            if (qa) {
                const location = await __tmResolveQuickAddInitialLocation();
                qa.docMode = location?.mode === 'dailyNote' ? 'dailyNote' : 'doc';
                qa.docId = String(location?.docId || '').trim();
                try { window.tmQuickAddRenderMeta?.(); } catch (e) {}
            }
        }
        if (opt.refreshPicker !== false) {
            if (state.quickAddDocPicker) {
                try { window.tmQuickAddOpenDocPicker?.(); } catch (e) {}
            }
        }
        const nextDocId = String(SettingsStore.data.newTaskDocId || '').trim();
        if (previousDocId !== nextDocId && state.modal && document.body.contains(state.modal)) {
            try {
                await loadSelectedDocuments({
                    forceRefreshScope: true,
                    showInlineLoading: false,
                    source: 'new-task-doc-change',
                });
            } catch (e) {}
        }
    };

    window.tmUpdateEntryIconPreset = async function(value) {
        const preset = __tmNormalizeEntryIconPreset(value);
        if (preset !== 'classic') {
            if (typeof window.tmRequireFullFeature !== 'function') return false;
            if (!window.tmRequireFullFeature('plugin-icon-presets', __tmT("task.pluginIconPresets"))) return false;
        }
        SettingsStore.data.entryIconPreset = preset;
        __tmApplyEntryIconPreset(preset);
        await SettingsStore.save();
        if (state.settingsModal) showSettings();
        return true;
    };

    window.updateDocTopbarButtonDesktop = async function(enabled) {
        SettingsStore.data.docTopbarButtonDesktop = !!enabled;
        await SettingsStore.save();
        __tmRefreshShellEntrances();
        if (state.settingsModal) showSettings();
    };

    window.updateDocTopbarButtonMobile = async function(enabled) {
        SettingsStore.data.docTopbarButtonMobile = !!enabled;
        await SettingsStore.save();
        __tmRefreshShellEntrances();
        if (state.settingsModal) showSettings();
    };

    window.updateDocTopbarButtonSwapPressActions = async function(enabled) {
        SettingsStore.data.docTopbarButtonSwapPressActions = !!enabled;
        await SettingsStore.save();
        __tmRefreshShellEntrances();
        if (state.settingsModal) showSettings();
    };

    window.updateDocTopbarButtonLocateCurrentDocTab = async function(enabled) {
        SettingsStore.data.docTopbarButtonLocateCurrentDocTab = !!enabled;
        await SettingsStore.save();
        __tmRefreshShellEntrances();
        if (state.settingsModal) showSettings();
    };

    window.updateWindowTopbarIconDesktop = async function(enabled) {
        SettingsStore.data.windowTopbarIconDesktop = !!enabled;
        await SettingsStore.save();
        try { globalThis.__taskHorizonSyncWindowTopBar?.(); } catch (e) {}
        try { __tmRefreshShellEntrances(); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateWindowTopbarIconMobile = async function(enabled) {
        SettingsStore.data.windowTopbarIconMobile = !!enabled;
        await SettingsStore.save();
        try { globalThis.__taskHorizonSyncWindowTopBar?.(); } catch (e) {}
        try { __tmRefreshShellEntrances(); } catch (e) {}
        if (state.settingsModal) showSettings();
    };

    window.updateDefaultDocId = async function(value) {
        const v = String(value || '').trim();
        const groupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
        if (groupId === 'all') {
            SettingsStore.data.defaultDocId = v;
        } else {
            const map = (SettingsStore.data.defaultDocIdByGroup && typeof SettingsStore.data.defaultDocIdByGroup === 'object')
                ? { ...SettingsStore.data.defaultDocIdByGroup }
                : {};
            map[groupId] = v;
            SettingsStore.data.defaultDocIdByGroup = map;
        }
        await SettingsStore.save();
    };

    window.updateDefaultDocIdFromSelect = async function(value) {
        await updateDefaultDocId(value);
        try {
            const input = document.getElementById('tmDefaultDocIdInput');
            if (input) input.value = String(value || '').trim();
        } catch (e) {}
    };

    window.tmApplyDefaultDocIdInput = async function() {
        const input = document.getElementById('tmDefaultDocIdInput');
        const v = String(input?.value || '').trim();
        await updateDefaultDocId(v);
        hint(v ? __tmT("settings.defaultDocumentIdUpdated") : __tmT("settings.defaultDocumentCleared"), 'success');
        if (state.settingsModal) showSettings();
    };

    window.tmClearDefaultDocIdInput = async function() {
        const input = document.getElementById('tmDefaultDocIdInput');
        if (input) input.value = '';
        await updateDefaultDocId('');
        hint(__tmT("settings.defaultDocumentCleared"), 'success');
        if (state.settingsModal) showSettings();
    };

    function __tmRefreshSettingsProjectionView(reason = 'settings-projection') {
        const refreshReason = String(reason || 'settings-projection').trim() || 'settings-projection';
        try { state.listDomRenderSignature = ''; } catch (e) {}
        try { __tmRecomputeTaskProjection({ reason: refreshReason }); } catch (e) {}
        try {
            const refreshed = __tmRefreshMainViewInPlace({
                withFilters: false,
                reason: refreshReason,
                deferIfDetailBusy: false,
            });
            if (refreshed !== false) return;
        } catch (e) {}
        try {
            if (!__tmRerenderCurrentViewInPlace(state.modal)) render();
        } catch (e) {
            try { render(); } catch (e2) {}
        }
    }

    function __tmScheduleSettingsViewRefresh(reason = 'settings-change', options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        try {
            __tmScheduleViewRefresh({
                mode: String(opts.mode || 'current').trim() || 'current',
                withFilters: opts.withFilters === true,
                reason: String(reason || 'settings-change').trim() || 'settings-change',
                bypassScrollDefer: opts.bypassScrollDefer !== false,
                bypassInteractionDefer: opts.bypassInteractionDefer === true,
                forceRebuild: opts.forceRebuild !== false,
            });
            return true;
        } catch (e) {}
        return false;
    }

    window.toggleGroupByTime = async function(checked) {
        state.groupByHeadingName = false;
        state.groupByTime = !!checked;
        if (state.groupByTime) {
            // 开启按时间分组时，需要将其他分组标志位设置为 false
            // 但不要修改 SettingsStore.data.groupByTaskName，以保留设置开关的状态
            state.groupByDocName = false;
            state.groupByTaskName = false;
            state.quadrantEnabled = false;
            SettingsStore.data.groupByDocName = false;
            SettingsStore.data.groupByTime = true;
            SettingsStore.data.groupMode = 'time';
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = false;
        } else {
            // 关闭分组模式时，需要将所有分组标志位设置为 false
            // 但不要修改 SettingsStore.data.groupByTaskName，以保留设置开关的状态
            state.groupByDocName = false;
            state.groupByTime = false;
            state.groupByTaskName = false;
            state.quadrantEnabled = false;
            SettingsStore.data.groupByDocName = false;
            SettingsStore.data.groupByTime = false;
            SettingsStore.data.groupMode = 'none';
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = false;
        }
        __tmPersistGlobalViewProfileFromCurrentState();
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        __tmRefreshSettingsProjectionView('settings-group-by-time');
    };

    window.toggleGroupByDocName = async function(checked, byHeadingName = false) {
        const hadHeadingContext = state.groupByDocName && (state.groupByHeadingName || SettingsStore.data.docH2SubgroupEnabled !== false);
        state.groupByHeadingName = !!checked && byHeadingName === true;
        state.groupByDocName = !!checked;
        if (state.groupByDocName) {
            // 开启按文档分组时，需要将其他分组标志位设置为 false
            // 但不要修改 SettingsStore.data.groupByTaskName，以保留设置开关的状态
            state.groupByTime = false;
            state.groupByTaskName = false;
            state.quadrantEnabled = false;
            SettingsStore.data.groupByTime = false;
            SettingsStore.data.groupByDocName = true;
            SettingsStore.data.groupMode = state.groupByHeadingName ? 'headingName' : 'doc';
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = false;
        } else {
            // 关闭分组模式时，需要将所有分组标志位设置为 false
            // 但不要修改 SettingsStore.data.groupByTaskName，以保留设置开关的状态
            state.groupByDocName = false;
            state.groupByTime = false;
            state.groupByTaskName = false;
            state.quadrantEnabled = false;
            SettingsStore.data.groupByDocName = false;
            SettingsStore.data.groupByTime = false;
            SettingsStore.data.groupMode = 'none';
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = false;
        }
        __tmPersistGlobalViewProfileFromCurrentState();
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        if (state.groupByHeadingName && !hadHeadingContext) return loadSelectedDocuments();
        __tmRefreshSettingsProjectionView('settings-group-by-doc');
    };

    window.toggleGroupByTaskName = async function(checked) {
        state.groupByHeadingName = false;
        state.groupByTaskName = !!checked;
        if (state.groupByTaskName) {
            state.groupByDocName = false;
            state.groupByTime = false;
            state.quadrantEnabled = false;
            SettingsStore.data.groupByDocName = false;
            SettingsStore.data.groupByTime = false;
            SettingsStore.data.groupByTaskName = true;
            SettingsStore.data.groupMode = 'task';
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = false;
        } else {
            SettingsStore.data.groupByTaskName = false;
            SettingsStore.data.groupMode = 'none';
        }
        __tmPersistGlobalViewProfileFromCurrentState();
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        __tmRefreshSettingsProjectionView('settings-group-by-task');
    };

    window.toggleQuadrantGroup = async function(checked) {
        state.groupByHeadingName = false;
        state.quadrantEnabled = !!checked;
        if (state.quadrantEnabled) {
            state.groupByDocName = false;
            state.groupByTime = false;
            state.groupByTaskName = false;
            SettingsStore.data.groupByDocName = false;
            SettingsStore.data.groupByTime = false;
            SettingsStore.data.groupMode = 'quadrant';
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = true;
        } else {
            // 关闭四象限时，需要将所有分组标志位设置为 false
            // 但不要修改 SettingsStore.data.groupByTaskName，以保留设置开关的状态
            state.groupByDocName = false;
            state.groupByTime = false;
            state.groupByTaskName = false;
            state.quadrantEnabled = false;
            SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
            SettingsStore.data.quadrantConfig.enabled = false;
            SettingsStore.data.groupMode = 'none';
        }
        __tmPersistGlobalViewProfileFromCurrentState();
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        __tmRefreshSettingsProjectionView('settings-group-quadrant');
    };

    window.tmSwitchGroupMode = async function(mode) {
        const m = String(mode || '').trim();
        if (m === 'quadrant' && state.viewMode === 'kanban' && __tmGetKanbanBoardMode() === 'quadrant') {
            try { hint(__tmT("settings.theQuadrantBoardIsPinnedToTheQuadrantView"), 'info'); } catch (e) {}
            return;
        }
        if (typeof __tmShortcuts !== 'undefined' && __tmShortcuts.context()) {
            const groupMode = __tmNormalizeGroupModeValue(m);
            const hadHeadingContext = state.groupByDocName && (state.groupByHeadingName || SettingsStore.data.docH2SubgroupEnabled !== false);
            __tmShortcuts.updateContext({ groupMode });
            __tmApplyGroupModeToRuntime(groupMode);
            __tmShortcutSidebar.refresh();
            if (state.groupByHeadingName && !hadHeadingContext) return loadSelectedDocuments();
            __tmRefreshSettingsProjectionView('shortcut-group-mode');
            return;
        }
        if (m === 'doc' || m === 'headingName') return toggleGroupByDocName(true, m === 'headingName');
        if (m === 'time') return toggleGroupByTime(true);
        if (m === 'task') return toggleGroupByTaskName(true);
        if (m === 'quadrant') return toggleQuadrantGroup(true);
        // 只修改当前视图状态，不修改设置开关
        state.groupByHeadingName = false;
        state.groupByDocName = false;
        // 切换到不分组时，设置 state.groupByTaskName 为 false
        // 但不修改 SettingsStore.data.groupByTaskName，以保留设置开关的状态
        state.groupByTaskName = false;
        state.groupByTime = false;
        state.quadrantEnabled = false;
        SettingsStore.data.groupMode = 'none';
        SettingsStore.data.quadrantConfig = SettingsStore.data.quadrantConfig || {};
        SettingsStore.data.quadrantConfig.enabled = false;
        __tmPersistGlobalViewProfileFromCurrentState();
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        __tmRefreshSettingsProjectionView('settings-group-none');
    };

    window.tmToggleKanbanHeadingGroupMode = async function(ev) {
        try { ev?.stopPropagation?.(); } catch (e) {}
        try { ev?.preventDefault?.(); } catch (e) {}
        const next = __tmGetKanbanBoardMode() === 'heading' ? 'status' : 'heading';
        return window.tmSetKanbanBoardMode(next, ev);
    };

    window.tmSetKanbanBoardMode = async function(mode, ev) {
        try { ev?.stopPropagation?.(); } catch (e) {}
        try { ev?.preventDefault?.(); } catch (e) {}
        const prev = __tmGetKanbanBoardMode();
        const next = __tmNormalizeKanbanBoardMode(mode) || 'status';
        if (next === prev) return;
        __tmSetKanbanBoardModeState(next);
        if (!(typeof __tmShortcuts !== 'undefined' && __tmShortcuts.context())) {
            try { SettingsStore.syncToLocal(); } catch (e) {}
            await SettingsStore.save();
        }
        if (next === 'heading') {
            try { await __tmCleanupPlaceholderTasks(state.__tmLoadedDocIdsForTasks || []); } catch (e) {}
            try { await __tmWarmKanbanDocHeadings(state.__tmLoadedDocIdsForTasks || []); } catch (e) {}
        }
        __tmRefreshSettingsProjectionView('settings-kanban-board-mode');
        if (typeof __tmShortcutSidebar !== 'undefined') __tmShortcutSidebar.refresh();
        const labelMap = { status: __tmT("task.statusKanban"), heading: __tmT("task.headingKanban"), time: __tmT("task.timeKanban"), quadrant: __tmT("task.quadrantBoard") };
        try { hint(__tmT("settings.switchedTo", { value1: labelMap[next] || __tmT("task.statusKanban") }), 'success'); } catch (e) {}
    };

    window.tmSetKanbanHeadingGroupMode = async function(mode, ev) {
        const m = String(mode || '').trim().toLowerCase();
        return window.tmSetKanbanBoardMode(m === 'heading' ? 'heading' : 'status', ev);
    };

    window.tmSetWhiteboardAllTabsLayoutMode = async function(mode, ev, options = {}) {
        try { ev?.stopPropagation?.(); } catch (e) {}
        try { ev?.preventDefault?.(); } catch (e) {}
        const opts = (options && typeof options === 'object') ? options : {};
        const next = __tmNormalizeWhiteboardAllTabsLayoutMode(mode);
        const prev = __tmGetWhiteboardAllTabsLayoutMode();
        if (next === prev) return;
        state.whiteboardClickLinkMode = false;
        state.whiteboardLinkFromTaskId = '';
        state.whiteboardLinkFromDocId = '';
        state.whiteboardLinkPreview = null;
        SettingsStore.data.whiteboardAllTabsLayoutMode = next;
        state.whiteboardAllTabsDocDragId = '';
        try { SettingsStore.syncToLocal(); } catch (e) {}
        await SettingsStore.save();
        render();
        const labelMap = { global: __tmT("task.globalWhiteboard"), board: __tmT("task.documentOverview"), stream: __tmT("task.cardStream") };
        if (opts.silent !== true) {
            try { hint(__tmT("settings.switchedTo", { value1: labelMap[next] || __tmT("task.whiteboard") }), 'success'); } catch (e) {}
        }
    };

    window.tmSetWhiteboardLayoutModeFromMobileMenu = async function(mode, ev) {
        try { ev?.stopPropagation?.(); } catch (e) {}
        try { ev?.preventDefault?.(); } catch (e) {}
        if (String(state.viewMode || '').trim() !== 'whiteboard') return;
        const next = __tmNormalizeWhiteboardAllTabsLayoutMode(mode);
        const prev = __tmGetWhiteboardAllTabsLayoutMode();
        const activeDocId = String(state.activeDocId || 'all').trim() || 'all';
        const needSwitchAllTabs = !__tmIsWhiteboardAggregateTab(activeDocId);
        if (!needSwitchAllTabs && next === prev) {
            try { window.tmHideMobileMenu?.(); } catch (e) {}
            return;
        }
        if (needSwitchAllTabs) {
            await window.tmSwitchDoc('all');
            if (next === prev) {
                const labelMap = { global: __tmT("task.globalWhiteboard"), board: __tmT("task.documentOverview"), stream: __tmT("task.cardStream") };
                try { hint(__tmT("settings.switchedTo", { value1: labelMap[next] || __tmT("task.whiteboard") }), 'success'); } catch (e) {}
                try { window.tmHideMobileMenu?.(); } catch (e) {}
                return;
            }
        }
        await window.tmSetWhiteboardAllTabsLayoutMode(next, ev);
    };

    window.tmWhiteboardAllTabsDocDragStart = function(ev, docId) {
        if (!__tmIsWhiteboardAllTabsStreamMode()) return;
        const id = String(docId || '').trim();
        if (!id) return;
        state.whiteboardAllTabsDocDragId = id;
        try {
            if (ev?.dataTransfer) {
                ev.dataTransfer.effectAllowed = 'move';
                ev.dataTransfer.setData('text/plain', id);
            }
        } catch (e) {}
        __tmClearWhiteboardAllTabsDocDragMarkers();
        try {
            const card = ev?.target instanceof Element ? ev.target.closest('.tm-whiteboard-stream-doc[data-doc-id]') : null;
            card?.classList?.add?.('tm-whiteboard-stream-doc--dragging');
        } catch (e) {}
    };

    window.tmWhiteboardAllTabsDocDragEnd = function() {
        state.whiteboardAllTabsDocDragId = '';
        __tmClearWhiteboardAllTabsDocDragMarkers();
    };

    window.tmWhiteboardAllTabsDocDragOver = function(ev, docId) {
        if (!__tmIsWhiteboardAllTabsStreamMode()) return;
        const sourceId = String(state.whiteboardAllTabsDocDragId || '').trim();
        const targetId = String(docId || '').trim();
        if (!sourceId || !targetId || sourceId === targetId) return;
        try { ev?.preventDefault?.(); } catch (e) {}
        try { if (ev?.dataTransfer) ev.dataTransfer.dropEffect = 'move'; } catch (e) {}
        const card = ev?.target instanceof Element ? ev.target.closest('.tm-whiteboard-stream-doc[data-doc-id]') : null;
        if (!(card instanceof HTMLElement)) return;
        const rect = card.getBoundingClientRect();
        const pos = (Number(ev?.clientY) - rect.top) > (rect.height / 2) ? 'after' : 'before';
        __tmClearWhiteboardAllTabsDocDragMarkers();
        card.classList.add(pos === 'after' ? 'tm-whiteboard-stream-doc--drag-after' : 'tm-whiteboard-stream-doc--drag-before');
        try {
            const sourceCard = state.modal?.querySelector?.(`.tm-whiteboard-stream-doc[data-doc-id="${CSS.escape(sourceId)}"]`);
            sourceCard?.classList?.add?.('tm-whiteboard-stream-doc--dragging');
        } catch (e) {}
    };

    window.tmWhiteboardAllTabsDocDrop = async function(ev, docId) {
        if (!__tmIsWhiteboardAllTabsStreamMode()) return;
        try { ev?.preventDefault?.(); } catch (e) {}
        try { ev?.stopPropagation?.(); } catch (e) {}
        const sourceId = String(state.whiteboardAllTabsDocDragId || '').trim()
            || String(ev?.dataTransfer?.getData?.('text/plain') || '').trim();
        const targetId = String(docId || '').trim();
        if (!sourceId || !targetId || sourceId === targetId) {
            __tmClearWhiteboardAllTabsDocDragMarkers();
            return;
        }
        const visibleIds = Array.from(new Set((Array.isArray(state.whiteboardAllTabsVisibleDocIds) ? state.whiteboardAllTabsVisibleDocIds : []).map((id) => String(id || '').trim()).filter(Boolean)));
        if (!visibleIds.includes(sourceId) || !visibleIds.includes(targetId)) {
            __tmClearWhiteboardAllTabsDocDragMarkers();
            return;
        }
        const card = ev?.target instanceof Element ? ev.target.closest('.tm-whiteboard-stream-doc[data-doc-id]') : null;
        let insertAfter = false;
        if (card instanceof HTMLElement) {
            const rect = card.getBoundingClientRect();
            insertAfter = (Number(ev?.clientY) - rect.top) > (rect.height / 2);
        }
        const nextVisible = visibleIds.filter((id) => id !== sourceId);
        const targetIndex = nextVisible.indexOf(targetId);
        const insertIndex = targetIndex < 0 ? nextVisible.length : Math.max(0, Math.min(nextVisible.length, targetIndex + (insertAfter ? 1 : 0)));
        nextVisible.splice(insertIndex, 0, sourceId);
        const groupId = __tmGetWhiteboardActiveBoardKey();
        const storedIds = Array.isArray(__tmGetWhiteboardAllTabsDocOrderByGroupMap()[groupId])
            ? __tmGetWhiteboardAllTabsDocOrderByGroupMap()[groupId]
            : [];
        const baseIds = Array.isArray(state.whiteboardAllTabsBaseDocIds) ? state.whiteboardAllTabsBaseDocIds : [];
        const remainder = [];
        const pushRemainder = (id0) => {
            const id = String(id0 || '').trim();
            if (!id || nextVisible.includes(id) || remainder.includes(id)) return;
            remainder.push(id);
        };
        storedIds.forEach(pushRemainder);
        baseIds.forEach(pushRemainder);
        state.whiteboardAllTabsVisibleDocIds = nextVisible.slice();
        __tmSetWhiteboardAllTabsDocOrder(groupId, nextVisible.concat(remainder));
        state.whiteboardAllTabsDocDragId = '';
        __tmClearWhiteboardAllTabsDocDragMarkers();
        try { await SettingsStore.save(); } catch (e) {}
        render();
    };

    window.tmToggleGroupCollapse = async function(groupKey, ev) {
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}
        const viewMode = String(state.viewMode || '').trim();
        const isKanban = viewMode === 'kanban';
        const isComboBoard = viewMode === 'comboBoard';
        const usesKanbanGroupDom = isKanban || isComboBoard;
        const isChecklist = String(state.viewMode || '').trim() === 'checklist';
        const isCalendarSidebarChecklist = __tmHasCalendarSidebarChecklist(state.modal);

        const rawKey = String(groupKey || '').trim();
        const k0 = __tmNormalizeCompletedRootGroupKey(rawKey);
        if (!k0) return;
        try { __tmMarkHighPriorityInteraction('group-collapse-toggle', 680); } catch (e) {}
        const isCompletedGroup = __tmIsCompletedRootGroupKey(k0);
        const action = isCompletedGroup
            ? (__tmIsCompletedRootGroupCollapsed(k0) ? 'expand' : 'collapse')
            : (state.collapsedGroups.has(k0) ? 'expand' : 'collapse');
        const mode = usesKanbanGroupDom ? 'none' : __tmGetCollapseAnimMode();
        const flipOpts = { kind: 'group', key: k0, action, lite: mode === 'lite' };
        const skipAnim = mode === 'none';
        if (!usesKanbanGroupDom && !isChecklist) {
            if (!skipAnim) {
                try { __tmPrepareFlipAnimation(flipOpts); } catch (e) {}
            } else {
                try { __tmResetFlipState(state.modal); } catch (e) {}
            }
        }

        if (isCompletedGroup) {
            if (state.docTabsArchiveMode === true) {
                if (action === 'expand') state.collapsedGroups.delete(k0);
                else state.collapsedGroups.add(k0);
            } else {
                const expandedCompletedGroups = __tmGetExpandedCompletedGroupsSet();
                if (action === 'expand') expandedCompletedGroups.add(k0);
                else expandedCompletedGroups.delete(k0);
                state.collapsedGroups.delete(k0);
                __tmPersistExpandedCompletedGroups();
            }
        } else if (state.collapsedGroups.has(k0)) state.collapsedGroups.delete(k0);
        else state.collapsedGroups.add(k0);

        SettingsStore.data.collapsedGroups = [...state.collapsedGroups];
        __tmMarkCollapseStateChanged();
        // 直接同步到本地存储，不等待云端同步，避免延迟
        try { Storage.set('tm_collapsed_groups', SettingsStore.data.collapsedGroups); } catch (e) {}
        const persistCollapsedGroups = () => {
            try {
                const p = SettingsStore.save();
                if (p && typeof p.catch === 'function') p.catch(() => null);
            } catch (e) {}
        };
        if (usesKanbanGroupDom) {
            persistCollapsedGroups();
            __tmSetKanbanGroupCollapsedInDom(k0, action === 'collapse', state.modal, { animate: true });
            return;
        }
        if (isChecklist) {
            persistCollapsedGroups();
            try {
                if (__tmAnimateChecklistDisclosure('group', k0, action, { animate: !skipAnim })) return;
            } catch (e) {}
            __tmRenderChecklistPreserveScroll({ listOnly: true, collapseKind: 'group', collapseKey: k0 });
            return;
        }
        if (isCalendarSidebarChecklist) {
            persistCollapsedGroups();
            __tmRefreshCalendarSidebarChecklistPreserveScroll();
            return;
        }
        try { __tmUpdateToggleGlyphInDom({ kind: 'group', key: k0, action }); } catch (e) {}
        if (action === 'collapse') {
            if (state.modal && __tmApplyVisibilityFromState(state.modal)) {
                persistCollapsedGroups();
                if (!skipAnim) {
                    try { queueMicrotask(() => { try { __tmRunFlipAnimation(state.modal); } catch (e) {} }); } catch (e) {}
                }
                return;
            }
            persistCollapsedGroups();
            __tmScheduleCollapseRerender();
            return;
        }
        persistCollapsedGroups();
        __tmScheduleCollapseRerender();
    };

    window.tmToggleCollapse = async function(id, ev) {
        try {
            ev?.stopPropagation?.();
            ev?.preventDefault?.();
        } catch (e) {}
        const isChecklist = String(state.viewMode || '').trim() === 'checklist';
        const isCalendarSidebarChecklist = __tmHasCalendarSidebarChecklist(state.modal);
        const isListView = String(state.viewMode || '').trim() === 'list';
        const key = String(id || '');
        if (!key) return;

        const action = state.collapsedTaskIds.has(key) ? 'expand' : 'collapse';
        const useFastListCollapse = !isChecklist && isListView && action === 'collapse';
        const mode = __tmGetCollapseAnimMode();
        const flipOpts = { kind: 'task', key, action, lite: mode === 'lite' };
        const skipAnim = mode === 'none';
        if (!skipAnim && !isChecklist) {
            try { __tmPrepareFlipAnimation(flipOpts); } catch (e) {}
        } else if (!isChecklist) {
            try { __tmResetFlipState(state.modal); } catch (e) {}
        }
        if (state.collapsedTaskIds.has(key)) state.collapsedTaskIds.delete(key);
        else state.collapsedTaskIds.add(key);

        // 直接同步到本地存储，不等待云端同步，避免延迟
        SettingsStore.data.collapsedTaskIds = [...state.collapsedTaskIds];
        __tmMarkCollapseStateChanged();
        try { Storage.set('tm_collapsed_task_ids', SettingsStore.data.collapsedTaskIds); } catch (e) {}
        try { globalThis.__tmCalendar?.refreshTaskListState?.(); } catch (e) {}
        const persistCollapsedTasks = () => {
            try {
                const p = SettingsStore.save();
                if (p && typeof p.catch === 'function') p.catch(() => null);
            } catch (e) {}
        };
        if (isChecklist) {
            persistCollapsedTasks();
            try {
                if (__tmAnimateChecklistDisclosure('task', key, action, { animate: !skipAnim })) return;
            } catch (e) {}
            __tmRenderChecklistPreserveScroll({ listOnly: true, collapseKind: 'task', collapseKey: key });
            return;
        }
        if (isCalendarSidebarChecklist) {
            persistCollapsedTasks();
            __tmRefreshCalendarSidebarChecklistPreserveScroll();
            return;
        }
        try { __tmUpdateToggleGlyphInDom({ kind: 'task', key, action }); } catch (e) {}
        if (action === 'collapse') {
            if (useFastListCollapse && state.modal && __tmTryCollapseTaskBranchInList(state.modal, key)) {
                persistCollapsedTasks();
                if (!skipAnim) {
                    try { queueMicrotask(() => { try { __tmRunFlipAnimation(state.modal); } catch (e) {} }); } catch (e) {}
                }
                return;
            }
            if (state.modal && __tmApplyVisibilityFromState(state.modal)) {
                persistCollapsedTasks();
                if (!skipAnim) {
                    try { queueMicrotask(() => { try { __tmRunFlipAnimation(state.modal); } catch (e) {} }); } catch (e) {}
                }
                return;
            }
            persistCollapsedTasks();
            __tmScheduleCollapseRerender();
            return;
        }
        persistCollapsedTasks();
        __tmScheduleCollapseRerender();
    };

    function __tmCollectVisibleGroupKeysFromDom() {
        const modal = state.modal;
        if (!(modal instanceof HTMLElement)) return [];
        const keys = new Set();
        modal.querySelectorAll?.('[data-group-key]').forEach((el) => {
            const key = String(el?.getAttribute?.('data-group-key') || '').trim();
            if (key) keys.add(key);
        });
        return Array.from(keys);
    }

    function __tmCollapseAllVisibleGroupsIfEnabled() {
        if (!SettingsStore.data.collapseAllIncludesGroups) return false;
        const nextGroups = new Set(state.collapsedGroups || []);
        const expandedCompletedGroups = __tmGetExpandedCompletedGroupsSet();
        __tmCollectVisibleGroupKeysFromDom().forEach((key) => {
            if (__tmIsCompletedRootGroupKey(key)) {
                const normalizedKey = __tmNormalizeCompletedRootGroupKey(key);
                expandedCompletedGroups.delete(normalizedKey);
                if (state.docTabsArchiveMode === true) nextGroups.add(normalizedKey);
                else nextGroups.delete(normalizedKey);
                return;
            }
            nextGroups.add(key);
        });
        state.collapsedGroups = nextGroups;
        SettingsStore.data.collapsedGroups = [...nextGroups];
        __tmPersistExpandedCompletedGroups();
        try { Storage.set('tm_collapsed_groups', SettingsStore.data.collapsedGroups); } catch (e) {}
        return true;
    }

    function __tmExpandAllVisibleGroupsIfEnabled() {
        if (!SettingsStore.data.collapseAllIncludesGroups) return false;
        const visibleGroupKeys = new Set(__tmCollectVisibleGroupKeysFromDom());
        const expandedCompletedGroups = __tmGetExpandedCompletedGroupsSet();
        visibleGroupKeys.forEach((key) => {
            if (__tmIsCompletedRootGroupKey(key)) expandedCompletedGroups.add(__tmNormalizeCompletedRootGroupKey(key));
        });
        const nextGroups = new Set(Array.from(state.collapsedGroups || []).filter((key) => !visibleGroupKeys.has(String(key || '').trim())));
        state.collapsedGroups = nextGroups;
        SettingsStore.data.collapsedGroups = [...nextGroups];
        __tmPersistExpandedCompletedGroups();
        try { Storage.set('tm_collapsed_groups', SettingsStore.data.collapsedGroups); } catch (e) {}
        return true;
    }

    window.tmCollapseAllTasks = async function() {
        const isBoard = state.viewMode === 'kanban' || state.viewMode === 'comboBoard';
        if (isBoard || state.viewMode === 'whiteboard') {
            const filtered = Array.isArray(state.filteredTasks) ? state.filteredTasks : [];
            const collapsed = __tmKanbanGetCollapsedSet();
            filtered.forEach(t => {
                const id = String(t?.id || '').trim();
                if (!id) return;
                const kids = Array.isArray(t?.children) ? t.children : [];
                if (!kids.length) return;
                // 子任务可能因为已完成列等原因不在同列显示，但父任务仍应纳入“全部折叠”。
                collapsed.add(id);
            });
            __tmCollapseAllVisibleGroupsIfEnabled();
            __tmKanbanPersistCollapsed();
            if (isBoard) __tmSyncKanbanCollapseStateInDom(state.modal);
            else __tmRerenderWhiteboardInPlace(state.modal);
            return;
        }
        const filteredSet = new Set(state.filteredTasks.map(t => t.id));
        const next = new Set(state.collapsedTaskIds || []);
        const applyCollapse = (list) => {
            list.forEach(t => {
                const hasVisibleChild = (t.children || []).some(c => filteredSet.has(c.id));
                if (filteredSet.has(t.id) && hasVisibleChild) {
                    next.add(String(t.id));
                }
                if (t.children && t.children.length > 0) applyCollapse(t.children);
            });
        };
        state.taskTree.forEach(doc => {
            if (state.activeDocId !== 'all' && doc.id !== state.activeDocId) return;
            applyCollapse(doc.tasks || []);
        });
        state.collapsedTaskIds = next;
        SettingsStore.data.collapsedTaskIds = [...next];
        __tmMarkCollapseStateChanged();
        try { Storage.set('tm_collapsed_task_ids', SettingsStore.data.collapsedTaskIds); } catch (e) {}
        __tmCollapseAllVisibleGroupsIfEnabled();
        try { __tmResetFlipState(state.modal); } catch (e) {}
        if (!(state.modal && __tmApplyVisibilityFromState(state.modal))) {
            if (!__tmRerenderCollapseInPlace()) render();
        }
        await SettingsStore.save();
    };

    window.tmExpandAllTasks = async function() {
        const isBoard = state.viewMode === 'kanban' || state.viewMode === 'comboBoard';
        if (isBoard || state.viewMode === 'whiteboard') {
            __tmKanbanGetCollapsedSet().clear();
            __tmExpandAllVisibleGroupsIfEnabled();
            __tmKanbanPersistCollapsed();
            if (isBoard) __tmSyncKanbanCollapseStateInDom(state.modal);
            else __tmRerenderWhiteboardInPlace(state.modal);
            return;
        }
        state.collapsedTaskIds = new Set();
        SettingsStore.data.collapsedTaskIds = [];
        __tmMarkCollapseStateChanged();
        try { Storage.set('tm_collapsed_task_ids', []); } catch (e) {}
        __tmExpandAllVisibleGroupsIfEnabled();
        try { __tmResetFlipState(state.modal); } catch (e) {}
        if (!__tmRerenderCollapseInPlace()) render();
        await SettingsStore.save();
    };

    window.closeSettings = function() {
        __tmFlushSettingsInputs();
        __tmFlushSettingsAutosave();
        try { window.tmCloseSettingsDocPicker?.({ restoreFocus: false }); } catch (e) {}
        state.__settingsUnstack?.();
        state.__settingsUnstack = null;
        state.statusOptionDraft = null;
        state.statusOptionDraftShouldFocus = false;
        state.settingsSearchQuery = '';
        state.settingsSearchResultsOpen = false;
        state.settingsSearchActiveIndex = -1;
        state.settingsSearchPendingTarget = null;
        try {
            if (state.settingsSearchHighlightTimer) clearTimeout(state.settingsSearchHighlightTimer);
        } catch (e) {}
        state.settingsSearchHighlightTimer = null;
        if (state.settingsModal) {
            state.settingsModal.__tmSettingsSearchUnstack?.();
            state.settingsV3SearchOpen = false;
            state.settingsModal.__tmChoiceObserver?.disconnect();
            state.settingsModal.remove();
            state.settingsModal = null;
        }
        state.settingsSectionJump = null;
        __tmScheduleSiyuanReloadAfterSettingsClose();
    };
