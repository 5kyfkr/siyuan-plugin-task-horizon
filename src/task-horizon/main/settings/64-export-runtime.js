    function __tmExcelSanitizeFileName(name) {
        const raw = String(name || '').trim();
        const safe = raw.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim();
        return safe || __tmT("settings.taskManagerTableExport");
    }

    function __tmExcelDateStamp() {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    }

    function __tmExcelResolveExportFileBaseName() {
        const activeDocId = String(state.activeDocId || '').trim();
        if (activeDocId && activeDocId !== 'all' && !__tmIsOtherBlockTabId(activeDocId)) {
            const docName = String(__tmGetDocDisplayName(activeDocId, '') || '').trim();
            if (docName) return docName;
        }
        return __tmT("common.taskManager");
    }

    function __tmExcelGetNoHeadingLabel() {
        const headingLevel = String(SettingsStore.data.taskHeadingLevel || 'h2').trim() || 'h2';
        const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
        return __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") });
    }

    const TM_SETTINGS_EXPORT_SCHEMA = 'task-horizon-settings-export';
    const TM_SETTINGS_EXPORT_VERSION = 1;
    const TM_SETTINGS_EXPORT_MODULES = Object.freeze([
        { id: 'settings', label: __tmT("settings.general"), desc: __tmT("settings.generalAppearanceFiltersStatusesCustomFieldsViewsWhiteboardImportance"), defaultChecked: true },
        { id: 'docGroups', label: __tmT("calendar.documentGroups"), desc: __tmT("settings.documentGroupsDefaultDocumentsHiddenDocumentTabsDocumentColors"), defaultChecked: true },
        { id: 'ai', label: __tmT("settings.aiAccessSettings"), desc: __tmT("settings.aiProviderApiKeyBaseUrlModelContextAnd"), defaultChecked: false },
        { id: 'aiData', label: __tmT("settings.aiData"), desc: __tmT("settings.agentCustomPresetsAndSchedulingRulesPromptsAndConversation"), defaultChecked: false },
        { id: 'scheduledEvents', label: __tmT("settings.scheduledEvents"), desc: __tmT("settings.exportsEventDefinitionsOnlyWithoutExecutionStateOrRecent"), defaultChecked: true },
        { id: 'calendar', label: __tmT("settings.calendarSettingsSchedules"), desc: __tmT("settings.calendarConfigurationAndUserCreatedSchedules"), defaultChecked: true },
        { id: 'calendarOffline', label: __tmT("settings.holidayLunarCache"), desc: __tmT("settings.realHolidayLunarCachesAvailableForLastYearThis"), defaultChecked: true },
    ]);
    const TM_DOC_GROUP_SETTING_KEYS = Object.freeze([
        'selectedDocIds',
        'docGroups',
        'docTabCustomGroups',
        'otherBlockRefs',
        'docPinnedByGroup',
        'docTabsManualArchivedByGroup',
        'docTabsManualUnarchivedByGroup',
        'docTabsAlwaysVisibleByGroup',
        'docTabsOnlyWithTasksByGroup',
        'docTabSortMode',
        'docDisplayNameMode',
        'currentGroupId',
        'defaultDocId',
        'defaultDocIdByGroup',
        'showCompletedTasksByGroup',
        'allDocsExcludedDocIds',
        'newTaskDocId',
        'protectTasksBeforeDocumentDelete',
        'hideInboxFromAllTab',
        'newTaskDefaultLocationMode',
        'newTaskDailyNoteNotebookId',
        'newTaskDailyNoteTargetHeadingText',
        'newTaskDailyNoteAppendToBottom',
        'deleteTaskRemovesWhiteboardCards',
        'taskDeleteMode',
        'taskRecycleDocId',
        'taskCompletionArchiveMode',
        'taskCompletionArchiveDocId',
        'quickAddRecentDocs',
        'quickAddLastLocation',
        'docColorMap',
        'docColorSeed',
        'docDefaultColorScheme',
        'serverSyncOnManualRefresh',
        'serverSyncSessionStateOnManualRefresh',
    ]);
    const TM_AI_SETTING_KEYS = Object.freeze([
        'aiEnabled',
        'aiProvider',
        'aiMiniMaxApiKey',
        'aiMiniMaxBaseUrl',
        'aiMiniMaxModel',
        'aiDeepSeekApiKey',
        'aiDeepSeekBaseUrl',
        'aiDeepSeekModel',
        'aiOpenAIApiKey',
        'aiOpenAIBaseUrl',
        'aiOpenAIModel',
        'aiAnthropicApiKey',
        'aiAnthropicBaseUrl',
        'aiAnthropicModel',
        'aiMiniMaxTemperature',
        'aiMiniMaxMaxTokens',
        'aiMiniMaxTimeoutMs',
        'aiDefaultContextMode',
        'aiScheduleWindows',
        'aiSideDockEnabled',
    ]);
    const TM_CALENDAR_SETTING_KEYS = Object.freeze([
        'calendarEnabled',
        'calendarLinkDockTomato',
        'calendarShowTomatoInList',
        'calendarIcsEnabled',
        'calendarIcsProvider',
        'calendarIcsPublishMode',
        'calendarIcsScope',
        'calendarIcsDocGroupIds',
        'calendarIcsCalendarName',
        'calendarIcsWebdavUrl',
        'calendarIcsWebdavUsername',
        'calendarIcsS3UseSiyuanConfig',
        'calendarIcsS3Endpoint',
        'calendarIcsS3Region',
        'calendarIcsS3Bucket',
        'calendarIcsS3StoragePath',
        'calendarIcsS3ForcePathStyle',
        'calendarIcsS3PublicBaseUrl',
        'calendarIcsS3Transport',
        'calendarIcsChainPublicConfirmed',
        'calendarIcsExcludeCompletedSchedules',
        'calendarIcsIncludeTomatoReminders',
        'calendarIcsIncludeTaskDates',
        'calendarIcsIncludeTaskNotes',
        'calendarIcsIncludeCustomHolidays',
        'calendarCustomHolidayOverrides',
        'calendarInitialView',
        'calendarInitialViewDesktop',
        'calendarInitialViewMobile',
        'calendarFirstDay',
        'calendarMonthAggregate',
        'calendarMonthMinVisibleEvents',
        'calendarWeekAllDayVisibleRows',
        'calendarShowSchedule',
        'calendarScheduleReminderEnabled',
        'calendarScheduleReminderSystemEnabled',
        'calendarScheduleReminderWechatEnabled',
        'calendarScheduleReminderDefaultMode',
        'calendarAllDayReminderEnabled',
        'calendarAllDayReminderTime',
        'calendarTaskDateAllDayReminderEnabled',
        'calendarAllDaySummaryIncludeExtras',
        'calendarShowFocus',
        'calendarShowBreak',
        'calendarShowStopwatch',
        'calendarShowIdle',
        'calendarColorFocus',
        'calendarTomatoColorMode',
        'calendarTomatoDisplayMode',
        'calendarColorBreak',
        'calendarColorStopwatch',
        'calendarColorIdle',
        'calendarCalendarsConfig',
        'calendarDefaultCalendarId',
        'calendarLastViewType',
        'calendarLastDate',
        'calendarSidebarWidth',
        'calendarSidebarDefaultPage',
        'calendarSidebarCollapsedDesktopDefault',
        'calendarColumnWidths',
        'calendarSidebarCollapseCalendars',
        'calendarSidebarCollapseDocGroups',
        'calendarSidebarCollapseTomato',
        'calendarSidebarCollapseTasks',
        'calendarShowTomatoMaster',
        'calendarShowTaskReminders',
        'calendarShowTaskDates',
        'calendarHideScheduledTaskDatesInAllDay',
        'calendarShowCompletedAllDaySchedules',
        'calendarShowOtherBlockCheckbox',
        'calendarShowStandaloneScheduleCheckbox',
        'calendarTaskDateColorMode',
        'calendarScheduleDatesFollowSchedule',
        'calendarScheduleFollowDocColor',
        'calendar3DayTodayPosition',
        'calendarNewScheduleMaxDurationMin',
        'calendarNewScheduleCompletionMode',
        'calendarCreateTaskForIndependentSchedule',
        'calendarIndependentScheduleTaskLocation',
        'calendarQuickAddScheduleTimeMode',
        'calendarQuickAddScheduleCustomTime',
        'calendarHourSlotHeightMode',
        'calendarEventFontSize',
        'calendarEventFields',
        'calendarEventOpacityLight',
        'calendarEventOpacityDark',
        'calendarVisibleStartTime',
        'calendarVisibleEndTime',
        'calendarScheduleColor',
        'calendarTaskDatesColor',
        'calendarTodayHighlightColorLight',
        'calendarTodayHighlightColorDark',
        'calendarGridBorderColorLight',
        'calendarGridBorderColorDark',
        'calendarShowCnHoliday',
        'calendarCnHolidayColor',
        'calendarHolidayFetchMode',
        'calendarShowLunar',
        'calendarSideDockEnabled',
        'calendarSideDockWidth',
        'calendarAllDayCollapsed',
        'calendarSideDockAllDayCollapsed',
    ]);
    const TM_SETTINGS_EXPORT_EXCLUDED_KEYS = new Set([
        'settingsUpdatedAt',
        'settingsFieldUpdatedAt',
        'docGroupSettingsUpdatedAt',
        'collapseStateUpdatedAt',
        'scheduledEventsSchemaVersion',
        'scheduledEvents',
        'calendarIcsWebdavPassword',
        'calendarCaldav',
        'calendarIcsS3AccessKeyId',
        'calendarIcsS3SecretAccessKey',
        ...TM_DOC_GROUP_SETTING_KEYS,
        ...TM_AI_SETTING_KEYS,
        ...TM_CALENDAR_SETTING_KEYS,
    ]);

    function __tmCloneMigrationValue(value, fallback = null) {
        try { return JSON.parse(JSON.stringify(value)); } catch (e) { return fallback; }
    }

    function __tmPickSettingsKeys(keys) {
        const out = {};
        (Array.isArray(keys) ? keys : []).forEach((key) => {
            if (!Object.prototype.hasOwnProperty.call(SettingsStore.data || {}, key)) return;
            out[key] = __tmCloneMigrationValue(SettingsStore.data[key], SettingsStore.data[key]);
        });
        return out;
    }

    function __tmBuildGeneralSettingsMigrationData() {
        const out = {};
        Object.keys(SettingsStore.data || {}).forEach((key) => {
            if (TM_SETTINGS_EXPORT_EXCLUDED_KEYS.has(key)) return;
            out[key] = __tmCloneMigrationValue(SettingsStore.data[key], SettingsStore.data[key]);
        });
        return out;
    }

    function __tmMergeArrayById(current, incoming) {
        const map = new Map();
        const push = (item) => {
            const src = (item && typeof item === 'object') ? item : null;
            const id = String(src?.id || '').trim();
            if (!src || !id) return;
            map.set(id, __tmCloneMigrationValue(src, src));
        };
        (Array.isArray(current) ? current : []).forEach(push);
        (Array.isArray(incoming) ? incoming : []).forEach(push);
        return Array.from(map.values());
    }

    function __tmMergeStringArray(current, incoming) {
        return Array.from(new Set([
            ...(Array.isArray(current) ? current : []),
            ...(Array.isArray(incoming) ? incoming : []),
        ].map((item) => String(item || '').trim()).filter(Boolean)));
    }

    function __tmApplyMigrationSettingsPatch(patch, mode) {
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
        if (Array.isArray(patch.customStatusOptions)) {
            const merged = __tmMergeArrayById(SettingsStore.data.customStatusOptions, patch.customStatusOptions);
            const rules = globalThis.__tmTaskStatusRules;
            const conflicts = rules.conflicts(rules.normalizeOptions(merged));
            if (conflicts.length) throw new Error(__tmT("settings.duplicateStatusMarkersOnlySpaceCanRepeat") + conflicts.map((item) => item.marker).join('、'));
        }
        Object.entries(patch).forEach(([key, value]) => {
            if (!key) return;
            if (key === 'taskTemplateLibrary') {
                const incoming = __tmNormalizeTaskTemplateLibrary(value);
                const current = __tmNormalizeTaskTemplateLibrary(SettingsStore.data.taskTemplateLibrary);
                SettingsStore.data.taskTemplateLibrary = __tmNormalizeTaskTemplateLibrary({ items: __tmMergeArrayById(current.items, incoming.items) });
                return;
            }
            if (mode === 'docGroups') {
                if (key === 'docGroups') {
                    SettingsStore.data.docGroups = __tmMergeArrayById(SettingsStore.data.docGroups, value);
                    return;
                }
                if (key === 'selectedDocIds' || key === 'allDocsExcludedDocIds') {
                    SettingsStore.data[key] = __tmMergeStringArray(SettingsStore.data[key], value);
                    return;
                }
                if (key === 'quickAddRecentDocs') {
                    SettingsStore.data[key] = __tmMergeArrayById(SettingsStore.data[key], value).slice(0, 6);
                    return;
                }
                if (key === 'docColorMap' || key === 'defaultDocIdByGroup' || key === 'docPinnedByGroup' || key === 'showCompletedTasksByGroup') {
                    SettingsStore.data[key] = {
                        ...(SettingsStore.data[key] && typeof SettingsStore.data[key] === 'object' ? SettingsStore.data[key] : {}),
                        ...(value && typeof value === 'object' && !Array.isArray(value) ? value : {}),
                    };
                    return;
                }
            }
            if (Array.isArray(value)) {
                const hasIds = value.some((item) => item && typeof item === 'object' && String(item.id || '').trim());
                if (hasIds) {
                    SettingsStore.data[key] = __tmMergeArrayById(SettingsStore.data[key], value);
                    return;
                }
            }
            SettingsStore.data[key] = __tmCloneMigrationValue(value, value);
        });
    }

    function __tmGetHolidayMigrationYears() {
        const y = new Date().getFullYear();
        return [y - 1, y, y + 1];
    }

    function __tmBuildSettingsMigrationSummary(modules = {}) {
        const m = modules && typeof modules === 'object' ? modules : {};
        const holidays = m.calendarOffline?.calendarData?.holidayStatuses || [];
        return {
            settingsKeys: m.settings?.settings ? Object.keys(m.settings.settings).length : 0,
            docGroups: Array.isArray(m.docGroups?.settings?.docGroups) ? m.docGroups.settings.docGroups.length : 0,
            aiIncluded: !!m.ai,
            aiMode: String(m.aiData?.mode || '').trim(),
            aiConversations: Number(m.aiData?.summary?.conversations || 0),
            aiPromptTemplates: Number(m.aiData?.summary?.promptTemplates || 0),
            agentCustomPresets: Number(m.aiData?.summary?.customPresets || 0),
            agentPolicyIncluded: m.aiData?.summary?.policyIncluded === true,
            scheduledEvents: Array.isArray(m.scheduledEvents?.events) ? m.scheduledEvents.events.length : 0,
            schedules: Number(m.calendar?.calendarData?.summary?.schedules || 0),
            holidayYears: Number(m.calendarOffline?.calendarData?.summary?.holidayYears || 0),
            holidayMissingYears: Array.isArray(m.calendarOffline?.calendarData?.summary?.holidayMissingYears) ? m.calendarOffline.calendarData.summary.holidayMissingYears : [],
            holidayStatuses: Array.isArray(m.calendarOffline?.calendarData?.holidayStatuses) ? m.calendarOffline.calendarData.holidayStatuses : holidays,
        };
    }

    function __tmFilterSettingsMigrationModules(payload, selected = null) {
        const modules = payload?.modules && typeof payload.modules === 'object' ? payload.modules : {};
        if (!(selected instanceof Set)) return modules;
        const out = {};
        Object.entries(modules).forEach(([key, value]) => {
            if (selected.has(key)) out[key] = value;
        });
        return out;
    }

    function __tmSettingsMigrationStatusText(status) {
        const s = String(status || '').trim();
        if (s === 'refreshed') return __tmT("settings.refreshed");
        if (s === 'cached') return __tmT("settings.cached");
        if (s === 'missing') return __tmT("settings.missing");
        return s || __tmT("calendar.unknown");
    }

    function __tmDownloadTextFile(filename, content, mimeType = 'application/json') {
        const blob = new Blob([String(content || '')], { type: `${mimeType};charset=utf-8` });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    async function __tmEnsureMigrationAiRuntime(requestedMode = '') {
        const mode = String(requestedMode || '').trim();
        const targetMode = mode === 'agent' || mode === 'legacy'
            ? mode
            : (String(SettingsStore.data.aiExperienceMode || '').trim() === 'legacy' ? 'legacy' : 'agent');
        const currentMode = globalThis.__tmAI?.runtimeKind === 'agent' ? 'agent' : (globalThis.__tmAI?.loaded ? 'legacy' : '');
        if (currentMode !== targetMode) {
            if (globalThis.__tmAI?.isBusy?.() === true) throw new Error(__tmT("settings.stopTheCurrentAiRequestBeforeImporting"));
            if (typeof globalThis.__taskHorizonSetAiExperienceMode === 'function') {
                const ready = await globalThis.__taskHorizonSetAiExperienceMode(targetMode);
                if (!ready) return false;
                SettingsStore.data.aiExperienceMode = targetMode;
                SettingsStore.data.aiExperienceModeInitialized = true;
                return true;
            }
            return false;
        }
        if (globalThis.__tmAI?.loaded) return true;
        try {
            if (typeof __tmEnsureAiRuntimeLoaded === 'function') return await __tmEnsureAiRuntimeLoaded();
        } catch (e) {}
        return !!globalThis.__tmAI?.loaded;
    }

    async function __tmBuildSettingsMigrationPackage(selectedModules) {
        const selected = new Set(Array.isArray(selectedModules) ? selectedModules : []);
        if (!selected.size) throw new Error(__tmT("settings.selectAtLeastOneExportModule"));
        if (typeof __tmEnsureSettingsLoaded === 'function') {
            try { await __tmEnsureSettingsLoaded(false); } catch (e) {}
        }
        const modules = {};
        if (selected.has('settings')) {
            modules.settings = { settings: __tmBuildGeneralSettingsMigrationData() };
        }
        if (selected.has('docGroups')) {
            modules.docGroups = { settings: __tmPickSettingsKeys(TM_DOC_GROUP_SETTING_KEYS) };
        }
        if (selected.has('ai')) {
            modules.ai = { settings: __tmPickSettingsKeys(TM_AI_SETTING_KEYS), includesApiKeys: true };
        }
        if (selected.has('scheduledEvents')) {
            modules.scheduledEvents = {
                schemaVersion: 1,
                events: __tmNormalizeScheduledEvents(SettingsStore.data.scheduledEvents, { stripRuntime: true }),
            };
        }
        if (selected.has('calendar')) {
            const calendarData = globalThis.__tmCalendar?.exportMigrationData
                ? await globalThis.__tmCalendar.exportMigrationData({ includeSchedule: true, includeHolidays: false })
                : { schedules: [], summary: { schedules: 0 } };
            modules.calendar = {
                settings: __tmPickSettingsKeys(TM_CALENDAR_SETTING_KEYS),
                calendarData,
            };
        }
        if (selected.has('calendarOffline')) {
            const years = __tmGetHolidayMigrationYears();
            const calendarData = globalThis.__tmCalendar?.exportMigrationData
                ? await globalThis.__tmCalendar.exportMigrationData({
                    includeSchedule: false,
                    includeHolidays: true,
                    holidayYears: years,
                    refreshCurrentYear: true,
                })
                : {
                    cnHolidays: {},
                    holidayStatuses: years.map((year) => ({ year, status: 'missing', count: 0 })),
                    summary: { holidayYears: 0, holidayMissingYears: years },
                };
            modules.calendarOffline = { calendarData };
        }
        if (selected.has('aiData')) {
            const ready = await __tmEnsureMigrationAiRuntime();
            modules.aiData = ready && globalThis.__tmAI?.exportMigrationData
                ? await globalThis.__tmAI.exportMigrationData()
                : { mode: String(SettingsStore.data.aiExperienceMode || '').trim() === 'legacy' ? 'legacy' : 'agent', summary: { conversations: 0, promptTemplates: 0, customPresets: 0, policyIncluded: false } };
        }
        const payload = {
            schema: TM_SETTINGS_EXPORT_SCHEMA,
            version: TM_SETTINGS_EXPORT_VERSION,
            exportedAt: new Date().toISOString(),
            pluginVersion: String(globalThis?.siyuan?.plugins?.find?.((p) => p?.name === 'siyuan-plugin-task-horizon')?.version || ''),
            modules,
        };
        payload.summary = __tmBuildSettingsMigrationSummary(modules);
        return payload;
    }

    function __tmRenderMigrationModuleOptions(prefix, defaults = null) {
        const selected = defaults instanceof Set ? defaults : null;
        return TM_SETTINGS_EXPORT_MODULES.map((mod) => {
            const checked = selected ? selected.has(mod.id) : mod.defaultChecked;
            const warning = mod.id === 'ai'
                ? `<div style="font-size:12px;color:var(--tm-danger-color);line-height:1.5;margin-top:3px;">${__tmT("settings.includesApiKeysTheSettingsPackageIsPlainText")}</div>`
                : '';
            return `
                <label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--tm-border-color);border-radius:8px;background:var(--tm-card-bg);cursor:pointer;">
                    <input class="b3-switch fn__flex-center" type="checkbox" data-tm-migration-module="${esc(mod.id)}" ${checked ? 'checked' : ''} style="margin-top:2px;">
                    <span style="display:block;min-width:0;">
                        <span style="display:block;font-weight:600;color:var(--tm-text-color);">${esc(mod.label)}</span>
                        <span style="display:block;font-size:12px;color:var(--tm-secondary-text);line-height:1.5;margin-top:3px;">${esc(mod.desc)}</span>
                        ${warning}
                    </span>
                </label>
            `;
        }).join('');
    }

    function __tmRenderMigrationSummary(payload, selected = null) {
        const visibleModules = __tmFilterSettingsMigrationModules(payload, selected);
        const summary = __tmBuildSettingsMigrationSummary(visibleModules);
        const moduleIds = Object.keys(payload?.modules || {});
        const selectedSet = selected instanceof Set ? selected : new Set(moduleIds);
        const labels = TM_SETTINGS_EXPORT_MODULES
            .filter((mod) => moduleIds.includes(mod.id))
            .map((mod) => `${selectedSet.has(mod.id) ? '<span class="tm-selection-check" aria-hidden="true"></span>' : '○'} ${esc(mod.label)}`)
            .join(' · ');
        const holidayStatuses = Array.isArray(summary.holidayStatuses) ? summary.holidayStatuses : [];
        const holidayText = holidayStatuses.length
            ? holidayStatuses.map((it) => `${it.year}:${__tmSettingsMigrationStatusText(it.status)}`).join('，')
            : __tmT("common.none");
        return `
            <div style="padding:10px 12px;border:1px solid var(--tm-border-color);border-radius:8px;background:var(--tm-card-bg);font-size:12px;line-height:1.8;color:var(--tm-secondary-text);">
                <div style="color:var(--tm-text-color);font-weight:600;margin-bottom:4px;">${__tmT("settings.settingsPackageSummary")}</div>
                <div>${__tmT("settings.exportedAt", { value1: esc(String(payload?.exportedAt || __tmT("calendar.unknown"))) })}</div>
                <div>${__tmT("settings.modules", { value1: labels || __tmT("common.none") })}</div>
                <div>${__tmT("settings.documentGroupsAiMode", { value1: Number(summary.docGroups || 0), value2: esc(summary.aiMode === 'agent' ? __tmT("plugin.siyuanAgent") : (summary.aiMode === 'legacy' ? __tmT("plugin.legacyAi") : __tmT("settings.notIncluded"))) })}</div>
                <div>${__tmT("settings.agentPresetsSchedulingRulesLegacyConversationsLegacyPrompts", { value1: Number(summary.agentCustomPresets || 0), value2: summary.agentPolicyIncluded ? __tmT("settings.included") : __tmT("settings.notIncluded"), value3: Number(summary.aiConversations || 0), value4: Number(summary.aiPromptTemplates || 0) })}</div>
                <div>${__tmT("settings.scheduledEventsSchedulesHolidayYears", { value1: Number(summary.scheduledEvents || 0), value2: Number(summary.schedules || 0), value3: Number(summary.holidayYears || 0), holidayText: esc(holidayText) })}</div>
                <div style="margin-top:4px;color:var(--tm-warning-color, #f9ab00);">${__tmT("settings.holidayMakeUpSchedulesAreUsuallyReliableOnlyFor")}</div>
            </div>
        `;
    }

    window.tmOpenSettingsExportDialog = function() {
        const modal = document.createElement('div');
        modal.className = 'tm-prompt-modal';
        modal.innerHTML = `
            <div class="tm-prompt-box" style="max-width:640px;width:min(92vw,640px);">
                <h3 style="margin-bottom:8px;">${__tmT("task.exportSettingsPackage")}</h3>
                <div style="font-size:12px;color:var(--tm-secondary-text);line-height:1.7;margin-bottom:12px;">${__tmT("settings.chooseWhatToExportTheSettingsPackageIsPlain")}</div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin-bottom:12px;">
                    ${__tmRenderMigrationModuleOptions('export')}
                </div>
                <div style="padding:10px 12px;border:1px solid rgba(249,171,0,0.35);background:rgba(249,171,0,0.10);border-radius:8px;font-size:12px;line-height:1.7;color:var(--tm-text-color);">${__tmT("settings.holidaysLunarDataAreCheckedForLastYearThis")}</div>
                <div data-tm-migration-export-summary style="display:none;margin-top:12px;"></div>
                <div class="tm-prompt-buttons" style="margin-top:14px;">
                    <button class="tm-prompt-btn tm-prompt-btn-secondary" data-tm-migration-cancel>${__tmT("common.cancel")}</button>
                    <button class="tm-prompt-btn tm-prompt-btn-primary" data-tm-migration-export>${__tmT("settings.export")}</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        try { __tmApplyPopupOpenAnimation(modal, modal.querySelector('.tm-prompt-box')); } catch (e) {}
        let removeFromStack = () => {};
        const close = () => {
            removeFromStack();
            try { modal.remove(); } catch (e) {}
        };
        removeFromStack = __tmModalStackBind(close);
        modal.addEventListener('click', async (event) => {
            if (event.target === modal || event.target?.closest?.('[data-tm-migration-cancel]')) {
                close();
                return;
            }
            if (!event.target?.closest?.('[data-tm-migration-export]')) return;
            const btn = event.target.closest('[data-tm-migration-export]');
            const selected = Array.from(modal.querySelectorAll('[data-tm-migration-module]:checked'))
                .map((input) => String(input.getAttribute('data-tm-migration-module') || '').trim())
                .filter(Boolean);
            try {
                btn.disabled = true;
                btn.textContent = __tmT("settings.exporting");
                const payload = await __tmBuildSettingsMigrationPackage(selected);
                const stamp = new Date().toISOString().slice(0, 10);
                __tmDownloadTextFile(`task-horizon-settings-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
                const summaryEl = modal.querySelector('[data-tm-migration-export-summary]');
                if (summaryEl) {
                    summaryEl.style.display = '';
                    summaryEl.innerHTML = __tmRenderMigrationSummary(payload, new Set(selected));
                }
                hint(__tmT("settings.settingsPackageExported"), 'success');
                btn.disabled = false;
                btn.textContent = __tmT("settings.exportAgain");
                const cancelBtn = modal.querySelector('[data-tm-migration-cancel]');
                if (cancelBtn) cancelBtn.textContent = __tmT("common.close");
            } catch (e) {
                hint(__tmT("settings.exportFailed", { value1: String(e?.message || e || '') }), 'error');
                btn.disabled = false;
                btn.textContent = __tmT("settings.export");
            }
        });
    };

    function __tmParseSettingsImportFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                try { resolve(JSON.parse(String(reader.result || ''))); }
                catch (e) { reject(new Error(__tmT("settings.theSettingsPackageIsNotValidJson"))); }
            };
            reader.onerror = () => reject(new Error(__tmT("settings.readingTheFileFailed")));
            reader.readAsText(file, 'utf-8');
        });
    }

    async function __tmApplySettingsMigrationPackage(payload, selectedModules) {
        const selected = new Set(Array.isArray(selectedModules) ? selectedModules : []);
        const modules = payload?.modules || {};
        if (selected.has('settings')) __tmApplyMigrationSettingsPatch(modules.settings?.settings, 'settings');
        if (selected.has('docGroups')) __tmApplyMigrationSettingsPatch(modules.docGroups?.settings, 'docGroups');
        if (selected.has('ai')) __tmApplyMigrationSettingsPatch(modules.ai?.settings, 'ai');
        if (selected.has('scheduledEvents') && Array.isArray(modules.scheduledEvents?.events)) {
            const scheduledEvents = globalThis['siyuan-plugin-task-horizon']?.scheduledEvents;
            if (!scheduledEvents?.importDefinitions) throw new Error(__tmT("settings.theScheduledEventsServiceIsNotReadyTryAgain"));
            await scheduledEvents.importDefinitions(modules.scheduledEvents.events);
        }
        if (selected.has('calendar')) {
            __tmApplyMigrationSettingsPatch(modules.calendar?.settings, 'calendar');
            if (modules.calendar?.calendarData && globalThis.__tmCalendar?.importMigrationData) {
                await globalThis.__tmCalendar.importMigrationData(modules.calendar.calendarData);
            }
        }
        if (selected.has('calendarOffline') && modules.calendarOffline?.calendarData && globalThis.__tmCalendar?.importMigrationData) {
            await globalThis.__tmCalendar.importMigrationData(modules.calendarOffline.calendarData);
        }
        if (selected.has('aiData')) {
            const ready = await __tmEnsureMigrationAiRuntime(modules.aiData?.mode);
            if (ready && globalThis.__tmAI?.importMigrationData) {
                await globalThis.__tmAI.importMigrationData(modules.aiData || {});
            }
        }
        SettingsStore.normalizeColumns?.();
        SettingsStore.syncToLocal?.();
        SettingsStore.saveDirty = true;
        if (typeof SettingsStore.saveNow === 'function') await SettingsStore.saveNow();
        else await SettingsStore.save();
        if (__tmApplyCompletedVisibilityToRuntime()) {
            try { __tmRecomputeTaskProjection({ reason: 'show-completed-import' }); } catch (e) {}
        }
        try { render(); } catch (e) {}
        try { if (state.settingsModal) showSettings(); } catch (e) {}
        try { globalThis.__tmCalendar?.refreshInPlace?.({ hard: true }); } catch (e) {}
    }

    window.tmOpenSettingsImportDialog = function() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.style.display = 'none';
        document.body.appendChild(input);
        input.onchange = async () => {
            const file = input.files && input.files[0];
            try { input.remove(); } catch (e) {}
            if (!file) return;
            let payload = null;
            try {
                payload = await __tmParseSettingsImportFile(file);
                if (!payload || payload.schema !== TM_SETTINGS_EXPORT_SCHEMA || !payload.modules || typeof payload.modules !== 'object') {
                    throw new Error(__tmT("settings.thisIsNotATaskManagerSettingsPackage"));
                }
            } catch (e) {
                hint(__tmT("settings.readFailed", { value1: String(e?.message || e || '') }), 'error');
                return;
            }
            const moduleIds = Object.keys(payload.modules || {});
            const selected = new Set(moduleIds);
            const modal = document.createElement('div');
            modal.className = 'tm-prompt-modal';
            modal.innerHTML = `
                <div class="tm-prompt-box" style="max-width:680px;width:min(92vw,680px);">
                    <h3 style="margin-bottom:8px;">${__tmT("task.importSettingsPackage")}</h3>
                    <div style="font-size:12px;color:var(--tm-secondary-text);line-height:1.7;margin-bottom:12px;">${__tmT("settings.firstConfirmTheModulesToImportImportingMergesWith")}</div>
                    <div data-tm-migration-summary style="margin-bottom:12px;">${__tmRenderMigrationSummary(payload, selected)}</div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin-bottom:12px;">
                        ${TM_SETTINGS_EXPORT_MODULES.filter((mod) => moduleIds.includes(mod.id)).map((mod) => `
                            <label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--tm-border-color);border-radius:8px;background:var(--tm-card-bg);cursor:pointer;">
                                <input class="b3-switch fn__flex-center" type="checkbox" data-tm-migration-module="${esc(mod.id)}" checked style="margin-top:2px;">
                                <span style="display:block;min-width:0;">
                                    <span style="display:block;font-weight:600;">${esc(mod.label)}</span>
                                    <span style="display:block;font-size:12px;color:var(--tm-secondary-text);line-height:1.5;margin-top:3px;">${esc(mod.desc)}</span>
                                </span>
                            </label>
                        `).join('')}
                    </div>
                    <div class="tm-prompt-buttons" style="margin-top:14px;">
                        <button class="tm-prompt-btn tm-prompt-btn-secondary" data-tm-migration-cancel>${__tmT("common.cancel")}</button>
                        <button class="tm-prompt-btn tm-prompt-btn-primary" data-tm-migration-import>${__tmT("settings.confirmImport")}</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
            try { __tmApplyPopupOpenAnimation(modal, modal.querySelector('.tm-prompt-box')); } catch (e) {}
            let removeFromStack = () => {};
            const close = () => {
                removeFromStack();
                try { modal.remove(); } catch (e) {}
            };
            removeFromStack = __tmModalStackBind(close);
            const refreshSummary = () => {
                const current = new Set(Array.from(modal.querySelectorAll('[data-tm-migration-module]:checked')).map((el) => String(el.getAttribute('data-tm-migration-module') || '').trim()).filter(Boolean));
                const summaryEl = modal.querySelector('[data-tm-migration-summary]');
                if (summaryEl) summaryEl.innerHTML = __tmRenderMigrationSummary(payload, current);
            };
            modal.addEventListener('change', refreshSummary);
            modal.addEventListener('click', async (event) => {
                if (event.target === modal || event.target?.closest?.('[data-tm-migration-cancel]')) {
                    close();
                    return;
                }
                if (!event.target?.closest?.('[data-tm-migration-import]')) return;
                const btn = event.target.closest('[data-tm-migration-import]');
                const selectedModules = Array.from(modal.querySelectorAll('[data-tm-migration-module]:checked'))
                    .map((el) => String(el.getAttribute('data-tm-migration-module') || '').trim())
                    .filter(Boolean);
                if (!selectedModules.length) {
                    hint(__tmT("settings.selectAtLeastOneImportModule"), 'warning');
                    return;
                }
                try {
                    btn.disabled = true;
                    btn.textContent = __tmT("settings.importing2");
                    await __tmApplySettingsMigrationPackage(payload, selectedModules);
                    hint(__tmT("settings.settingsPackageImported"), 'success');
                    close();
                } catch (e) {
                    hint(__tmT("settings.importFailed2", { value1: String(e?.message || e || '') }), 'error');
                    btn.disabled = false;
                    btn.textContent = __tmT("settings.confirmImport");
                }
            });
        };
        input.click();
    };

    function __tmResolveXlsxRuntime() {
        const runtime = globalThis.__taskHorizonXlsxRuntime;
        if (runtime?.utils && (typeof runtime.writeFile === 'function' || typeof runtime.writeFileXLSX === 'function')) {
            return runtime;
        }
        const candidates = [
            globalThis.XLSX,
            (typeof window !== 'undefined' ? window.XLSX : null),
            globalThis.exports,
            globalThis.module?.exports,
            (typeof window !== 'undefined' ? window.exports : null),
            (typeof window !== 'undefined' ? window.module?.exports : null),
        ];
        for (const candidate of candidates) {
            if (candidate && candidate.utils && (typeof candidate.writeFile === 'function' || typeof candidate.writeFileXLSX === 'function')) {
                try {
                    if (!globalThis.XLSX) globalThis.XLSX = candidate;
                    if (typeof window !== 'undefined' && !window.XLSX) window.XLSX = candidate;
                } catch (e) {}
                return candidate;
            }
        }
        return null;
    }

    async function __tmEnsureXlsxRuntimeLoaded() {
        let runtime = __tmResolveXlsxRuntime();
        if (runtime) return runtime;
        const loader = globalThis.__taskHorizonEnsureXlsxModuleLoaded;
        if (typeof loader === 'function') {
            try { await loader(); } catch (e) {}
        }
        runtime = __tmResolveXlsxRuntime();
        return runtime || null;
    }

    function __tmExcelResolveStatusName(task) {
        const currentStatus = __tmResolveTaskStatusId(task);
        const statusOptions = __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []);
        const statusOption = statusOptions.find((item) => String(item?.id || '').trim() === currentStatus);
        return String(statusOption?.name || currentStatus || '').trim();
    }

    function __tmExcelParseDateCell(value, dateOnly = false) {
        if (dateOnly && !__tmIsCustomDateValue(value)) return null;
        const normalized = dateOnly ? String(value || '') : __tmFormatTaskTime(value);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
        const parts = normalized.split('-').map((item) => Number(item));
        const year = Number(parts[0]);
        const month = Number(parts[1]);
        const day = Number(parts[2]);
        if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
        const parsed = new Date(0);
        parsed.setFullYear(year, month - 1, day);
        parsed.setHours(dateOnly ? 0 : 12, 0, 0, 0);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    function __tmExcelGetVisibleRootTask(task, taskMap) {
        let current = task;
        const seen = new Set();
        while (current) {
            const currentId = String(current?.id || '').trim();
            const parentId = String(current?.parentTaskId || '').trim();
            if (!parentId || seen.has(parentId)) return current;
            seen.add(parentId);
            const parent = taskMap.get(parentId);
            if (!parent) return current;
            current = parent;
            if (!currentId) return current;
        }
        return task;
    }

    function __tmGetTaskRemainingTimeInfo(task, options = {}) {
        const DAY_MS = 24 * 60 * 60 * 1000;
        const parseToLocalDayBoundaryTs = (value, boundary = 'start') => {
            const normalized = __tmNormalizeDateOnly(value);
            if (normalized && /^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
                const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
                if (match) {
                    const dt = boundary === 'end'
                        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 0, 0)
                        : new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
                    const ts = dt.getTime();
                    return Number.isFinite(ts) ? ts : 0;
                }
            }
            const parsedTs = __tmParseTimeToTs(value);
            if (!Number.isFinite(parsedTs) || parsedTs <= 0) return 0;
            const parsed = new Date(parsedTs);
            const dt = boundary === 'end'
                ? new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 23, 59, 0, 0)
                : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
            const ts = dt.getTime();
            return Number.isFinite(ts) ? ts : 0;
        };
        const nowTs = Number.isFinite(Number(options?.nowTs)) ? Number(options.nowTs) : Date.now();
        const nowDate = new Date(nowTs);
        const todayStartTs = Number.isFinite(Number(options?.todayStartTs))
            ? Number(options.todayStartTs)
            : new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 0, 0, 0, 0).getTime();
        const calcDayDiff = (targetDayStartTs) => {
            if (!Number.isFinite(targetDayStartTs) || targetDayStartTs <= 0) return Infinity;
            return Math.round((targetDayStartTs - todayStartTs) / DAY_MS);
        };
        const calcWorkdayDiff = (targetDayStartTs) => {
            const calendarDiff = calcDayDiff(targetDayStartTs);
            if (!Number.isFinite(calendarDiff) || calendarDiff === 0) return calendarDiff;
            const direction = calendarDiff > 0 ? 1 : -1;
            const absoluteDays = Math.abs(calendarDiff);
            const fullWeeks = Math.floor(absoluteDays / 7);
            const remainder = absoluteDays % 7;
            let workdays = fullWeeks * 5;
            const cursor = new Date(todayStartTs);
            for (let index = 1; index <= remainder; index += 1) {
                cursor.setDate(cursor.getDate() + direction);
                const weekday = cursor.getDay();
                if (weekday !== 0 && weekday !== 6) workdays += 1;
            }
            return direction * workdays;
        };
        const getRemainingDayDiff = (targetDayStartTs) => SettingsStore.data.remainingTimeUseWorkdays
            ? calcWorkdayDiff(targetDayStartTs)
            : calcDayDiff(targetDayStartTs);
        const makeInfo = (label, color, sortPrefix, emphasis = false) => ({
            label: String(label || '').trim() || __tmT("task.unscheduled"),
            color: String(color || 'var(--tm-secondary-text)').trim() || 'var(--tm-secondary-text)',
            sortPrefix: String(sortPrefix || '8').trim() || '8',
            emphasis: !!emphasis,
        });
        const colors = {
            overdue: __tmIsDarkMode()
                ? (__tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorDark, '#ff6b6b') || '#ff6b6b')
                : (__tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorLight, '#d93025') || '#d93025'),
            done: '#4CAF50',
            active: '#5fc25f',
            activeStrong: '#05ba05',
            waiting: '#999999',
            pending: '#8e69c9',
        };
        const taskDone = typeof __tmIsTaskDoneEffective === 'function'
            ? __tmIsTaskDoneEffective(task)
            : task?.done === true;
        if (__tmIsTaskCanceled(task)) return makeInfo(__tmT("settings.abandoned"), colors.waiting, '9');
        if (typeof __tmIsCheckinTask === 'function' && __tmIsCheckinTask(task)) {
            const today = __tmNormalizeDateOnly(new Date(todayStartTs));
            if (__tmIsTaskCheckinChecked(task, today)) return makeInfo(__tmT("settings.checkedInToday"), colors.done, '9');
            const date = __tmGetTaskCheckinCurrentDate(task, today);
            if (!date) return makeInfo(__tmT("settings.checkInScheduleEnded"), colors.pending, '8');
            const days = calcDayDiff(parseToLocalDayBoundaryTs(date, 'start'));
            if (days === 0) return makeInfo(__tmT("settings.checkInDueToday"), colors.activeStrong, '1', true);
            return makeInfo(__tmT("settings.nextCheckInInDays", { days: days }), colors.waiting, '4');
        }
        if (taskDone) {
            const completionRaw = typeof __tmResolveTaskCompletedAtRaw === 'function'
                ? __tmResolveTaskCompletedAtRaw(task, { completedOnly: false })
                : String(task?.taskCompleteAt || task?.task_complete_at || task?.completedAt || '').trim();
            const completionStartTs = parseToLocalDayBoundaryTs(completionRaw, 'start');
            const dueDate = task?.isRecurringInstance === true ? task.recurringSourceDue : task?.completionTime;
            const dueStartTs = parseToLocalDayBoundaryTs(dueDate, 'start');
            if (completionStartTs > 0 && dueStartTs > 0) {
                const completedDeltaDays = Math.round((dueStartTs - completionStartTs) / DAY_MS);
                if (completedDeltaDays > 0) return makeInfo(__tmT("settings.daysEarly", { completedDeltaDays: completedDeltaDays }), colors.done, '9', true);
                if (completedDeltaDays < 0) return makeInfo(__tmT("settings.daysLate", { value1: Math.abs(completedDeltaDays) }), colors.overdue, '9', true);
            }
            return makeInfo(__tmT("quickbar.done"), colors.done, '9');
        }

        const startStartTs = parseToLocalDayBoundaryTs(task?.startDate, 'start');
        const startEndTs = parseToLocalDayBoundaryTs(task?.startDate, 'end');
        const endStartTs = parseToLocalDayBoundaryTs(task?.completionTime, 'start');
        const endEndTs = parseToLocalDayBoundaryTs(task?.completionTime, 'end');
        const hasStart = Number.isFinite(startStartTs) && startStartTs > 0;
        const hasEnd = Number.isFinite(endEndTs) && endEndTs > 0;

        if (hasEnd) {
            if (hasStart && nowTs < startStartTs) {
                const daysUntilStart = getRemainingDayDiff(startStartTs);
                if (daysUntilStart <= 0) return makeInfo(__tmT("calendar.start"), colors.active, '2', true);
                if (daysUntilStart === 1) return makeInfo(__tmT("settings.tomorrow"), colors.waiting, '4');
                if (daysUntilStart === 2) return makeInfo(__tmT("settings.dayAfterTomorrow"), colors.waiting, '5');
                if (daysUntilStart <= 7) return makeInfo(__tmT("settings.inDays", { daysUntilStart: daysUntilStart }), colors.waiting, '6');
                return makeInfo(__tmT("settings.inDays", { daysUntilStart: daysUntilStart }), colors.waiting, '7');
            }
            const remainingDays = getRemainingDayDiff(endStartTs);
            if (remainingDays < 0 || nowTs > endEndTs) return makeInfo(__tmT("settings.expired"), colors.overdue, '1', true);
            if (remainingDays === 0) return makeInfo(__tmT("common.today"), colors.activeStrong, '1', true);
            if (remainingDays <= 7) return makeInfo(__tmT("settings.daysLeft2", { remainingDays: remainingDays }), colors.active, '1', true);
            return makeInfo(__tmT("settings.daysLeft2", { remainingDays: remainingDays }), colors.active, '1');
        }

        if (hasStart) {
            if (nowTs > startEndTs) return makeInfo(__tmT("calendar.start"), colors.active, '2', true);
            const daysUntilStart = getRemainingDayDiff(startStartTs);
            if (daysUntilStart <= 0) return makeInfo(__tmT("common.today"), colors.activeStrong, '1', true);
            if (daysUntilStart === 1) return makeInfo(__tmT("settings.tomorrow"), colors.waiting, '4');
            if (daysUntilStart === 2) return makeInfo(__tmT("settings.dayAfterTomorrow"), colors.waiting, '5');
            if (daysUntilStart <= 7) return makeInfo(__tmT("settings.inDays", { daysUntilStart: daysUntilStart }), colors.waiting, '6');
            return makeInfo(__tmT("settings.inDays", { daysUntilStart: daysUntilStart }), colors.waiting, '7');
        }

        return makeInfo(__tmT("task.unscheduled"), colors.pending, '8');
    }

    function __tmRenderTaskRemainingTimeInfoHtml(info) {
        const item = (info && typeof info === 'object') ? info : null;
        const label = String(item?.label || __tmT("task.unscheduled")).trim() || __tmT("task.unscheduled");
        const color = String(item?.color || 'var(--tm-secondary-text)').trim() || 'var(--tm-secondary-text)';
        const sortPrefix = String(item?.sortPrefix || '8').trim() || '8';
        const weight = item?.emphasis ? '700' : '500';
        return `<span style="display:none;">${esc(sortPrefix)}</span><span style="color:${esc(color)};font-weight:${weight};">${esc(label)}</span>`;
    }

    function __tmRenderTaskRemainingTimeHtml(task, options = {}) {
        return __tmRenderTaskRemainingTimeInfoHtml(__tmGetTaskRemainingTimeInfo(task, options));
    }

    function __tmGetTaskRemainingTimeLabel(task, options = {}) {
        return __tmGetTaskRemainingTimeInfo(task, options).label;
    }

    function __tmExcelGetTimeGroupLabel(task) {
        const info = __tmGetTaskTimePriorityInfo(task);
        const diffDays = Number(info?.diffDays);
        if (!Number.isFinite(diffDays)) return __tmT("task.unscheduled");
        if (diffDays < 0) return __tmT("homepage.overdue3");
        if (diffDays === 0) return __tmT("common.today");
        if (diffDays === 1) return __tmT("calendar.tomorrow");
        if (diffDays === 2) return __tmT("task.dayAfterTomorrow");
        if (diffDays >= 16) return __tmT("task.later");
        return __tmT("task.daysLeft2", { diffDays: diffDays });
    }

    function __tmExcelGetQuadrantGroupLabel(task) {
        const quadrantRules = (SettingsStore.data.quadrantConfig && SettingsStore.data.quadrantConfig.rules) || [];
        const priority = String(task?.priority || '').toLowerCase();
        const importance = (priority === 'a' || priority === '高' || priority === 'high')
            ? 'high'
            : ((priority === 'b' || priority === '中' || priority === 'medium')
                ? 'medium'
                : ((priority === 'c' || priority === '低' || priority === 'low') ? 'low' : 'none'));
        const diffDays = Number(__tmGetTaskTimePriorityInfo(task)?.diffDays);
        const timeRange = !Number.isFinite(diffDays)
            ? 'nodate'
            : (diffDays < 0 ? 'overdue' : (diffDays <= 7 ? 'within7days' : (diffDays <= 15 ? 'within15days' : (diffDays <= 30 ? 'within30days' : 'beyond30days'))));
        for (const rule of quadrantRules) {
            const importanceMatch = Array.isArray(rule?.importance) && rule.importance.includes(importance);
            let timeRangeMatch = Array.isArray(rule?.timeRanges) && rule.timeRanges.includes(timeRange);
            if (!timeRangeMatch && Array.isArray(rule?.timeRanges)) {
                for (const range of rule.timeRanges) {
                    if (!String(range || '').startsWith('beyond') || range === 'beyond30days') continue;
                    const days = parseInt(String(range).replace('beyond', '').replace('days', ''), 10);
                    if (!Number.isNaN(days) && diffDays > days) {
                        timeRangeMatch = true;
                        break;
                    }
                }
            }
            if (importanceMatch && timeRangeMatch) return globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', rule);
        }
        return '';
    }

    function __tmExcelGetGroupLabel(task, rootTask) {
        const root = rootTask || task;
        if (!root) return '';
        if (state.groupByDocName) {
            const labels = [String(root.docName || root.rawDocName || '').trim() || __tmT("kernel.untitledDocument")];
            if (SettingsStore.data.docH2SubgroupEnabled !== false) {
                const bucket = __tmGetDocHeadingBucket(root, __tmExcelGetNoHeadingLabel());
                const headingLabel = String(bucket?.label || '').trim();
                if (headingLabel) labels.push(headingLabel);
            }
            return labels.filter(Boolean).join(' / ');
        }
        if (state.groupByTime) return __tmExcelGetTimeGroupLabel(root);
        if (state.quadrantEnabled) return __tmExcelGetQuadrantGroupLabel(root);
        if (state.groupByTaskName) return String(root.content || '').trim();
        return root?.pinned ? __tmT("kernel.pin") : '';
    }

    function __tmExcelGetExportColumnDefs() {
        const headingLevel = String(SettingsStore.data.taskHeadingLevel || 'h2').trim() || 'h2';
        const headingLabels = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
        const seenColumnKeys = new Set();
        const columnOrder = [];
        const knownColumnKeys = typeof __tmGetKnownColumnKeys === 'function' ? __tmGetKnownColumnKeys() : null;
        const appendColumnKeys = (keys) => {
            (Array.isArray(keys) ? keys : []).forEach((key) => {
                const colKey = String(key || '').trim();
                if (!colKey || seenColumnKeys.has(colKey) || (knownColumnKeys && !knownColumnKeys.has(colKey))) return;
                seenColumnKeys.add(colKey);
                columnOrder.push(colKey);
            });
        };
        appendColumnKeys(Array.isArray(SettingsStore.data.columnOrder) ? SettingsStore.data.columnOrder : []);
        appendColumnKeys(__tmGetDefaultColumnOrder());
        const widthMap = (SettingsStore.data.columnWidths && typeof SettingsStore.data.columnWidths === 'object') ? SettingsStore.data.columnWidths : {};
        const pxToWch = (px, fallback) => {
            const n = Number(px);
            if (!Number.isFinite(n) || n <= 0) return fallback;
            return Math.max(8, Math.min(80, Math.round(n / 8)));
        };
        const defs = {
            pinned: {
                key: 'pinned',
                label: __tmT("kernel.pin"),
                wch: 6,
                value: (task) => task?.pinned ? __tmT("task.yes") : ''
            },
            content: {
                key: 'content',
                label: __tmT("task.taskContent"),
                wch: pxToWch(widthMap.content, 36),
                value: (task) => String(task?.content || '').trim()
            },
            status: {
                key: 'status',
                label: __tmT("kernel.status"),
                wch: pxToWch(widthMap.status, 12),
                value: (task) => __tmExcelResolveStatusName(task)
            },
            score: {
                key: 'score',
                label: __tmT("task.priorityScore"),
                wch: pxToWch(widthMap.score, 12),
                value: (task) => Math.round(__tmEnsureTaskPriorityScore(task))
            },
            doc: {
                key: 'doc',
                label: __tmT("kernel.documents"),
                wch: pxToWch(widthMap.doc, 22),
                value: (task) => String(task?.docName || task?.rawDocName || '').trim()
            },
            h2: {
                key: 'h2',
                label: headingLabels[headingLevel] || __tmT("calendar.title"),
                wch: pxToWch(widthMap.h2, 22),
                value: (task) => __tmNormalizeHeadingText(task?.h2)
            },
            priority: {
                key: 'priority',
                label: __tmT("kernel.importance"),
                wch: pxToWch(widthMap.priority, 10),
                value: (task) => String(__tmGetPriorityJiraInfo(task?.priority)?.label || '').trim()
            },
            startDate: {
                key: 'startDate',
                label: __tmT("kernel.startDate"),
                kind: 'date',
                wch: pxToWch(widthMap.startDate, 14),
                value: (task) => String(task?.startDate || '').trim()
            },
            completionTime: {
                key: 'completionTime',
                label: __tmT("kernel.dueDate"),
                kind: 'date',
                wch: pxToWch(widthMap.completionTime, 14),
                value: (task) => String(task?.completionTime || '').trim()
            },
            taskCompleteAt: {
                key: 'taskCompleteAt',
                label: __tmT("kernel.completionTime"),
                wch: pxToWch(widthMap.taskCompleteAt, 18),
                value: (task) => __tmFormatTaskCompletedAtTime(__tmResolveTaskCompletedAtRaw(task))
            },
            remainingTime: {
                key: 'remainingTime',
                label: __tmT("task.remainingTime"),
                wch: pxToWch(widthMap.remainingTime, 14),
                value: (task) => __tmGetTaskRemainingTimeLabel(task)
            },
            duration: {
                key: 'duration',
                label: __tmT("task.duration"),
                wch: pxToWch(widthMap.duration, 12),
                value: (task) => String(task?.duration || '').trim()
            },
            tomatoSummary: {
                key: 'tomatoSummary',
                label: __tmT("calendar.focus"),
                wch: pxToWch(widthMap.tomatoSummary, 16),
                value: (task) => __tmGetTaskTomatoSummaryText(task)
            },
            spent: {
                key: 'spent',
                label: __tmT("settings.timeSpent"),
                wch: pxToWch(widthMap.spent, 12),
                value: (task) => {
                    const mode = String(SettingsStore.data.tomatoSpentAttrMode || 'minutes').trim() || 'minutes';
                    return (SettingsStore.data.enableTomatoIntegration && mode === 'hours')
                        ? String(__tmFormatSpentHours(__tmGetTaskTomatoFocusValues(task).tomatoHours) || '').trim()
                        : String(__tmFormatSpentMinutes(__tmGetTaskSpentMinutes(task)) || '').trim();
                }
            },
            remark: {
                key: 'remark',
                label: __tmT("kernel.note"),
                wch: pxToWch(widthMap.remark, 30),
                value: (task) => String(task?.remark || '').trim()
            },
            attachments: {
                key: 'attachments',
                label: __tmT("task.attachment"),
                wch: pxToWch(widthMap.attachments, 32),
                value: (task) => __tmBuildTaskAttachmentEntries(__tmGetTaskAttachmentPaths(task))[0]?.name || ''
            }
        };
        __tmGetCustomFieldDefs().forEach((field) => {
            const fieldId = String(field?.id || '').trim();
            const colKey = __tmBuildCustomFieldColumnKey(fieldId);
            if (!fieldId || !colKey) return;
            const fieldType = String(field?.type || '').trim();
            defs[colKey] = {
                key: colKey,
                label: String(field?.name || fieldId).trim() || fieldId,
                ...(fieldType === 'date' ? { kind: 'date', dateOnly: true } : {}),
                wch: pxToWch(widthMap[colKey], fieldType === 'multi' ? 24 : (fieldType === 'text' ? 28 : 18)),
                value: (task) => fieldType === 'text' || fieldType === 'date'
                    ? String(__tmNormalizeCustomFieldValue(field, __tmGetTaskCustomFieldValue(task, fieldId)) || '').trim()
                    : __tmResolveCustomFieldSelectedOptions(field, __tmGetTaskCustomFieldValue(task, fieldId))
                        .map((option) => String(option?.name || option?.id || '').trim())
                        .filter(Boolean)
                        .join(', ')
            };
        });
        return columnOrder.map((key) => defs[key]).filter(Boolean);
    }

    function __tmBuildCurrentTableExcelExportModel() {
        const filtered = Array.isArray(state.filteredTasks) ? state.filteredTasks.slice() : [];
        if (filtered.length === 0) return { columns: [], rows: [] };
        const taskMap = new Map(filtered.map((task) => [String(task?.id || '').trim(), task]).filter(([id]) => !!id));
        const depthMemo = new Map();
        const getDepth = (task) => {
            const id = String(task?.id || '').trim();
            if (!id) return 0;
            if (depthMemo.has(id)) return depthMemo.get(id);
            const parentId = String(task?.parentTaskId || '').trim();
            if (!parentId || !taskMap.has(parentId)) {
                depthMemo.set(id, 0);
                return 0;
            }
            const depth = Math.max(0, Math.min(32, getDepth(taskMap.get(parentId)) + 1));
            depthMemo.set(id, depth);
            return depth;
        };
        const prevCollapsedTaskIds = state.collapsedTaskIds instanceof Set ? new Set(state.collapsedTaskIds) : new Set();
        const prevCollapsedGroups = state.collapsedGroups instanceof Set ? new Set(state.collapsedGroups) : new Set();
        const prevExpandedCompletedGroups = state.expandedCompletedGroups instanceof Set ? new Set(state.expandedCompletedGroups) : new Set();
        let orderedTaskRows = [];
        try {
            state.collapsedTaskIds = new Set();
            state.collapsedGroups = new Set();
            state.expandedCompletedGroups = new Set([__tmBuildCompletedRootGroupKey()]);
            orderedTaskRows = (__tmBuildTaskRowModel() || []).filter((row) => row && row.type === 'task' && row.id);
        } catch (e) {
            orderedTaskRows = filtered.map((task) => ({
                type: 'task',
                id: String(task?.id || '').trim(),
                depth: getDepth(task),
            }));
        } finally {
            state.collapsedTaskIds = prevCollapsedTaskIds;
            state.collapsedGroups = prevCollapsedGroups;
            state.expandedCompletedGroups = prevExpandedCompletedGroups;
        }
        const exportedTaskIdSet = new Set();
        orderedTaskRows = orderedTaskRows.filter((row) => {
            const id = String(row?.id || '').trim();
            if (!id || exportedTaskIdSet.has(id)) return false;
            exportedTaskIdSet.add(id);
            return true;
        });
        const fixedColumns = [
            { key: '__group', label: __tmT("task.currentGroup"), wch: 10, value: (_, ctx) => ctx.groupLabel || '' },
            { key: '__depth', label: __tmT("settings.level2"), wch: 6, value: (_, ctx) => ctx.depth },
            { key: '__done', label: __tmT("task.completionStatus"), wch: 10, value: (task) => task?.done ? __tmT("ai.completed") : __tmT("ai.notDone") },
        ];
        const visibleColumns = __tmExcelGetExportColumnDefs();
        const rows = orderedTaskRows.map((row) => {
            const id = String(row?.id || '').trim();
            const task = taskMap.get(id) || state.flatTasks?.[id] || null;
            if (!task) return null;
            const parentTaskId = String(task?.parentTaskId || '').trim();
            const rootTask = __tmExcelGetVisibleRootTask(task, taskMap) || task;
            return {
                id,
                task: { ...task, __attachmentPaths: __tmGetTaskAttachmentPaths(task) },
                depth: Math.max(0, Number(row?.depth) || getDepth(task)),
                groupLabel: __tmExcelGetGroupLabel(task, rootTask),
                parentTaskId,
            };
        }).filter(Boolean);
        return {
            columns: fixedColumns.concat(visibleColumns),
            rows,
        };
    }

    async function __tmExcelHydrateAttachments(rows) {
        const missing = rows.filter((row) => !__tmHasTaskAttachmentAttrSnapshot(row.task));
        if (!missing.length) return;
        const result = await __tmQueryAttachmentLibraryAttachmentAttrRows(missing.map((row) => row.id));
        if (!result.ok) throw new Error(__tmT("settings.failedToReadTheTaskAttachmentRefreshAndTry"));
        missing.forEach((row) => {
            const attrs = result.rowMap.get(row.id) || {};
            // Export hydration is isolated from the task store and pending edits.
            row.task = { ...row.task };
            __tmApplyTaskAttachmentPathsToTask(row.task, __tmExtractTaskAttachmentsFromAttrRow(attrs), { attrsLoaded: true });
        });
    }

    async function __tmExcelCollectAttachments(rows) {
        const byTask = new Map();
        const files = [];
        const fileOwners = new Map();
        const resolved = new Map();
        let failedCount = 0;
        for (const row of rows) {
            const items = [];
            for (const entry of __tmBuildTaskAttachmentEntries(__tmGetTaskAttachmentPaths(row.task))) {
                const source = entry.path;
                let item = resolved.get(source);
                if (!item) {
                    item = { name: entry.name, source, target: '', status: '' };
                    try {
                        if (entry.isBlockRef) {
                            item.target = `siyuan://blocks/${entry.blockId}`;
                            item.status = __tmT("settings.siyuanReferenceRequiresSiyuanToBeOpen");
                        } else if (/^https?:/i.test(source)) {
                            item.target = source;
                            item.status = __tmT("settings.webLinkNotPackaged");
                        } else {
                            let data;
                            let outputParts = [];
                            if (entry.isLocalPath) {
                                const readLocal = globalThis.__taskHorizonReadLocalAttachmentFile;
                                if (typeof readLocal !== 'function') throw new Error(__tmT("plugin.theCurrentEnvironmentCannotReadLocalFiles"));
                                const local = await readLocal(source);
                                if (local.isDirectory) {
                                    item.target = source;
                                    item.status = __tmT("settings.localFolderLinkNotPackaged");
                                } else {
                                    data = local.data;
                                    outputParts = [__tmT("settings.local"), entry.name];
                                }
                            } else {
                                const assetPath = source.split(/[?#]/)[0];
                                const segments = assetPath.split('/');
                                if (!/^assets\//i.test(assetPath) || segments.some((part) => {
                                    const decoded = decodeURIComponent(part);
                                    return !decoded || decoded === '.' || decoded === '..' || /[\\/]/.test(decoded);
                                })) throw new Error(__tmT("settings.unsupportedAttachmentPath"));
                                outputParts = segments.slice(1).map((part) => decodeURIComponent(part));
                                const response = await fetch(__tmResolveTaskAttachmentHref(assetPath));
                                if (!response.ok) throw new Error(__tmT("settings.readFailedHttp", { status: response.status }));
                                data = new Uint8Array(await response.arrayBuffer());
                            }
                            if (data) {
                                const safeParts = outputParts.map((part) => {
                                    let safe = __tmExcelSanitizeFileName(part)
                                        .replace(/[\u0000-\u001f\u007f#%]/g, '_').replace(/[. ]+$/g, '') || __tmT("task.attachment");
                                    if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(safe)) safe = `_${safe}`;
                                    const extension = safe.match(/\.[^.]{1,16}$/)?.[0] || '';
                                    return safe.length > 120
                                        ? Array.from(safe).slice(0, 120 - extension.length).join('') + extension
                                        : safe;
                                });
                                const originalPath = __tmT("settings.attachments", { value1: safeParts.join('/') });
                                let path = originalPath;
                                let suffix = 2;
                                while (fileOwners.has(path.toLowerCase()) && fileOwners.get(path.toLowerCase()) !== source) {
                                    const extension = originalPath.match(/\.[^./]{1,16}$/)?.[0] || '';
                                    path = `${originalPath.slice(0, originalPath.length - extension.length)} (${suffix++})${extension}`;
                                }
                                fileOwners.set(path.toLowerCase(), source);
                                files.push({ path, data });
                                // Excel treats percent-encoded UTF-8 local paths as literal filenames.
                                item.target = path;
                                item.name = path.slice(path.lastIndexOf('/') + 1);
                                item.status = __tmT("settings.exported");
                            }
                        }
                    } catch (error) {
                        item.status = __tmT("settings.notExported", { value1: String(error?.message || error || __tmT("settings.readFailed2")) });
                        failedCount += 1;
                    }
                    resolved.set(source, item);
                }
                items.push(item);
            }
            byTask.set(row.id, items);
        }
        return { byTask, files, failedCount };
    }

    function __tmExcelAddAttachmentColumns(columns, rows, attachments) {
        const firstIndex = columns.findIndex((column) => column.key === 'attachments');
        if (firstIndex < 0) return;
        const rowItems = attachments.byTask;
        const maxItems = rows.reduce((max, row) => Math.max(max, rowItems.get(row.id)?.length || 0), 1);
        const firstColumn = columns[firstIndex];
        const attachmentColumns = Array.from({ length: maxItems }, (_, attachmentIndex) => ({
            ...firstColumn,
            key: attachmentIndex === 0 ? 'attachments' : `__tmAttachment${attachmentIndex + 1}`,
            label: attachmentIndex === 0 ? __tmT("task.attachment") : __tmT("settings.attachment", { value1: attachmentIndex + 1 }),
            value: (_, row) => {
                const item = rowItems.get(row.id)?.[attachmentIndex];
                return item ? `${item.name}${item.status.startsWith('未导出：') ? `（${item.status}）` : ''}` : '';
            },
        }));
        columns.splice(firstIndex, 1, ...attachmentColumns);
    }

    function __tmExcelAddAttachmentLinks(XLSX, ws, columns, rows, attachments) {
        const firstIndex = columns.findIndex((column) => column.key === 'attachments');
        if (firstIndex < 0) return;
        rows.forEach((row, rowIndex) => {
            const items = attachments.byTask.get(row.id) || [];
            items.forEach((item, attachmentIndex) => {
                if (!item.target) return;
                const cellRef = XLSX.utils.encode_cell({ r: rowIndex + 1, c: firstIndex + attachmentIndex });
                const cell = ws[cellRef];
                if (!cell) return;
                cell.l = { Target: item.target, Tooltip: `${item.name}：${item.status}`.slice(0, 255) };
            });
        });
    }

    async function __tmExcelDownloadAttachmentBundle(XLSX, wb, filename, files) {
        await globalThis.__taskHorizonEnsureZipModuleLoaded?.();
        const Zip = [globalThis.__taskHorizonZipRuntime, globalThis.JSZip, globalThis.module?.exports, globalThis.exports]
            .find((candidate) => typeof candidate === 'function' && typeof candidate.prototype?.generateAsync === 'function');
        if (!Zip) throw new Error(__tmT("settings.attachmentPackagingComponentNotLoaded"));
        const zip = new Zip();
        zip.file(filename, XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true, cellStyles: true }));
        files.forEach((file) => zip.file(file.path, file.data));
        const data = await zip.generateAsync({ type: 'uint8array' });
        const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = filename.replace(/\.xlsx$/i, '.zip');
        document.body.appendChild(a);
        try { a.click(); } finally {
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        }
    }

    async function __tmExportCurrentTableExcel() {
        if (String(state.viewMode || '').trim() !== 'list') {
            hint(__tmT("settings.excelExportIsAvailableOnlyInTheTableView"), 'warning');
            return;
        }
        const cachedXlsx = __tmResolveXlsxRuntime();
        if (!cachedXlsx) hint(__tmT("settings.preparingTheExcelExportComponent"), 'info');
        const XLSX = cachedXlsx || await __tmEnsureXlsxRuntimeLoaded();
        if (!XLSX || !XLSX.utils) {
            hint(__tmT("settings.theExcelExportComponentIsNotLoaded"), 'error');
            return;
        }
        const model = __tmBuildCurrentTableExcelExportModel();
        if (!Array.isArray(model.rows) || model.rows.length === 0) {
            hint(__tmT("settings.noTasksToExportRightNow"), 'warning');
            return;
        }
        const columns = Array.isArray(model.columns) ? model.columns : [];
        if (!columns.length) {
            hint(__tmT("settings.theExportColumnConfigurationIsEmpty"), 'error');
            return;
        }
        const hasAttachmentColumn = columns.some((col) => col.key === 'attachments');
        let attachments = null;
        if (hasAttachmentColumn) {
            hint(__tmT("settings.preparingTaskAttachments"), 'info');
            await __tmExcelHydrateAttachments(model.rows);
            attachments = await __tmExcelCollectAttachments(model.rows);
            __tmExcelAddAttachmentColumns(columns, model.rows, attachments);
        }
        const aoa = [columns.map((col) => String(col?.label || '').trim())];
        model.rows.forEach((row) => {
            aoa.push(columns.map((col) => {
                const raw = typeof col?.value === 'function' ? col.value(row.task, row) : '';
                if (col?.kind === 'date') {
                    const dt = __tmExcelParseDateCell(raw, col.dateOnly);
                    return dt || (raw ? String(raw) : '');
                }
                return raw == null ? '' : raw;
            }));
        });
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = columns.map((col) => ({ wch: Math.max(8, Number(col?.wch) || 12) }));
        ws['!rows'] = aoa.map((_, idx) => {
            if (idx === 0) return { level: 0 };
            const depth = Number(model.rows[idx - 1]?.depth) || 0;
            return { level: Math.max(0, Math.min(7, depth)) };
        });
        ws['!outline'] = { above: true };
        if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
        columns.forEach((col, colIndex) => {
            if (col?.kind !== 'date') return;
            for (let rowIndex = 1; rowIndex < aoa.length; rowIndex += 1) {
                const cellRef = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex });
                const cell = ws[cellRef];
                if (!cell || (cell.t !== 'd' && cell.t !== 'n')) continue;
                cell.z = 'yyyy-mm-dd';
            }
        });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, __tmT("settings.taskExport"));
        if (attachments) __tmExcelAddAttachmentLinks(XLSX, ws, columns, model.rows, attachments);
        const fileBaseName = __tmExcelResolveExportFileBaseName();
        const filename = __tmExcelSanitizeFileName(__tmT("settings.tableExportXlsx", { fileBaseName: fileBaseName, value2: __tmExcelDateStamp() }));
        if (attachments?.files.length) {
            await __tmExcelDownloadAttachmentBundle(XLSX, wb, filename, attachments.files);
            const failures = attachments.failedCount ? __tmT("settings.attachmentsWereNotExportedSeeTheAttachmentCellFor", { failedCount: attachments.failedCount }) : '';
            hint(__tmT("settings.exportedTasksAndAttachmentsUnzipTheArchiveToOpen", { length: model.rows.length, length2: attachments.files.length, failures: failures }),
                attachments.failedCount ? 'warning' : 'success');
            return;
        }
        if (typeof XLSX.writeFileXLSX === 'function') XLSX.writeFileXLSX(wb, filename, { compression: true, cellStyles: true });
        else XLSX.writeFile(wb, filename, { bookType: 'xlsx', compression: true, cellStyles: true });
        const failures = attachments?.failedCount ? __tmT("settings.attachmentsWereNotExportedSeeTheAttachmentCellFor", { failedCount: attachments.failedCount }) : '';
        hint(__tmT("settings.exportedExcelTasks", { length: model.rows.length, failures: failures }), attachments?.failedCount ? 'warning' : 'success');
    }

    let __tmExcelExportPending = false;
    window.tmExportCurrentTableExcel = async function() {
        if (__tmExcelExportPending) return;
        __tmExcelExportPending = true;
        try {
            await __tmExportCurrentTableExcel();
        } catch (error) {
            console.error('[task-horizon] Excel export failed', error);
            hint(__tmT("settings.exportFailed", { value1: String(error?.message || error || '') }), 'error');
        } finally {
            __tmExcelExportPending = false;
        }
    };

    // 新增：导出当前分组任务
    window.exportCurrentGroup = async function() {
        const currentId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';

        if (currentId === 'all') {
            hint(__tmT("settings.selectAGroupToExportFirst"), 'error');
            return;
        }

        // 直接从 taskTree 获取当前页签显示的所有文档和任务
        // taskTree 包含了分组开启"包含子文档"后解析的所有子文档
        const docNames = {};
        const flatTasks = state.flatTasks || {};

        if (!Array.isArray(state.taskTree) || state.taskTree.length === 0) {
            hint(__tmT("settings.noDocumentsAreVisibleRightNow"), 'error');
            return;
        }

        // 遍历 taskTree 中当前显示的所有文档，获取文档名称
        state.taskTree.forEach(doc => {
            const docId = String(doc?.id || '').trim();
            if (!docId) return;
            docNames[docId] = doc.name || __tmT("kernel.untitledDocument");
        });

        // 直接从 flatTasks 获取所有任务（包括子任务）
        const tasksByDoc = {};

        // 首先获取所有顶级任务（没有 parentTaskId 的）
        Object.values(flatTasks).forEach(task => {
            if (!task || !task.id) return;
            if (task.parentTaskId) return; // 先跳过子任务，稍后处理

            const docId = String(task.docId || task.root_id || '').trim();
            if (!docId || !docNames[docId]) return; // 只处理在当前分组的文档

            if (!tasksByDoc[docId]) {
                tasksByDoc[docId] = [];
            }

            // 添加顶级任务，设置二级标题信息
            const h2Id = task.h2Id || '';
            let h2Name = task.h2 || '';
            if (!h2Name && h2Id) {
                const h2Task = flatTasks[h2Id];
                if (h2Task) h2Name = h2Task.content || '';
            }

            tasksByDoc[docId].push({
                ...task,
                h2Id: h2Id,
                h2Name: h2Name,
                level: 0
            });

            // 递归收集所有子任务
            const collectChildren = (parentTask, parentH2Id, parentH2Name) => {
                const children = parentTask.children || [];
                children.forEach(child => {
                    if (child && child.id) {
                        // 子任务的h2Id使用父级的
                        tasksByDoc[docId].push({
                            ...child,
                            h2Id: parentH2Id,
                            h2Name: parentH2Name,
                            level: 1
                        });
                        // 递归收集更深层的子任务
                        if (child.children && child.children.length > 0) {
                            collectChildren(child, parentH2Id, parentH2Name);
                        }
                    }
                });
            };

            if (task.children && task.children.length > 0) {
                collectChildren(task, h2Id, h2Name);
            }
        });

        // 检查是否有任务
        let totalTasks = 0;
        Object.values(tasksByDoc).forEach(tasks => {
            totalTasks += tasks.length;
        });

        if (totalTasks === 0) {
            hint(__tmT("settings.noTasksToExportInTheCurrentGroup"), 'error');
            return;
        }

        // 获取当前分组名称
        const groups = SettingsStore.data.docGroups || [];
        const group = groups.find(g => g.id === currentId);
        const groupName = group ? __tmResolveDocGroupName(group) : __tmT("task.currentGroup");

        // 显示导出设置对话框
        __tmShowExportDialog(groupName, tasksByDoc, docNames);
    };

    // 导出对话框函数
    function __tmShowExportDialog(groupName, tasksByDoc, docNames) {
        // 关闭现有的导出对话框
        if (state.exportModal) {
            try { state.exportModal.remove(); } catch (e) {}
            state.exportModal = null;
        }

        state.exportModal = document.createElement('div');
        state.exportModal.className = 'tm-modal';
        state.exportModal.style.cssText = 'z-index: 200000;';

        const dialog = document.createElement('div');
        dialog.className = 'tm-box';
        dialog.style.cssText = 'width: 480px; max-width: 90vw; height: auto; flex: none;';

        dialog.innerHTML = `
            <div class="tm-header" style="padding: 16px 20px; border-bottom: 1px solid var(--tm-border-color); flex-shrink: 0;">
                <div style="font-size: 16px; font-weight: 600;">${__tmT("settings.exportTasks", { groupName: esc(groupName) })}</div>
                <button class="tm-btn tm-btn-gray" data-tm-action="closeExportDialog" style="padding: 4px 8px; font-size: 12px;">✕</button>
            </div>
            <div class="tm-body" style="padding: 20px; flex: 1; overflow-y: auto;">
                <div style="margin-bottom: 16px;">
                    <div style="font-size: 13px; font-weight: 600; margin-bottom: 8px;">${__tmT("settings.exportFormat")}</div>
                    <label style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; cursor: pointer;">
                        <input type="radio" name="exportFormat" value="markdown" checked>
                        <span style="font-size: 13px;">${__tmT("settings.markdownRecommendedForAiReading")}</span>
                    </label>
                    <label style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; cursor: pointer;">
                        <input type="radio" name="exportFormat" value="json">
                        <span style="font-size: 13px;">${__tmT("settings.jsonStructuredData")}</span>
                    </label>
                </div>
                <div style="margin-bottom: 16px;">
                    <div style="font-size: 13px; font-weight: 600; margin-bottom: 8px;">${__tmT("settings.fileName")}</div>
                    <input type="text" id="exportFilename" value="${esc(groupName)}_任务导出"
                           style="width: 100%; padding: 8px 12px; border: 1px solid var(--tm-input-border); border-radius: 6px; background: var(--tm-input-bg); color: var(--tm-text-color); font-size: 13px; box-sizing: border-box;">
                </div>
                <div style="margin-bottom: 16px;">
                    <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                        <input type="checkbox" id="exportIncludeDone" checked>
                        <span style="font-size: 13px;">${__tmT("settings.includeCompletedTasks")}</span>
                    </label>
                </div>
                <div style="font-size: 12px; color: var(--tm-secondary-text);">${__tmT("settings.acrossDocumentsTasks", { length: Object.keys(tasksByDoc).length, value2: Object.values(tasksByDoc).reduce((sum, tasks) => sum + tasks.length, 0) })}</div>
            </div>
            <div class="tm-header" style="padding: 16px 20px; border-top: 1px solid var(--tm-border-color); justify-content: flex-end; gap: 10px; flex-shrink: 0;">
                <button class="tm-btn tm-btn-secondary" data-tm-action="closeExportDialog" style="padding: 8px 16px;">${__tmT("common.cancel")}</button>
                <button class="tm-btn tm-btn-primary" data-tm-action="confirmExport" style="padding: 8px 16px;">${__tmT("settings.export")}</button>
            </div>
        `;

        state.exportModal.appendChild(dialog);
        document.body.appendChild(state.exportModal);

        // 绑定事件
        const root = state.exportModal;
        root.addEventListener('click', async (e) => {
            const target = e.target?.closest?.('[data-tm-action]');
            if (!target) return;

            const action = String(target.dataset.tmAction || '');
            if (action === 'closeExportDialog') {
                try { state.exportModal.remove(); } catch (e) {}
                state.exportModal = null;
            } else if (action === 'confirmExport') {
                const format = document.querySelector('input[name="exportFormat"]:checked')?.value || 'markdown';
                const filename = document.getElementById('exportFilename')?.value || groupName;
                const includeDone = document.getElementById('exportIncludeDone')?.checked !== false;

                // 执行导出
                __tmDoExport(groupName, tasksByDoc, docNames, format, filename, includeDone);

                try { state.exportModal.remove(); } catch (e) {}
                state.exportModal = null;
            }
        });
    }

    // 执行导出
    function __tmDoExport(groupName, tasksByDoc, docNames, format, filename, includeDone) {
        let content = '';
        let mimeType = 'text/plain';
        let extension = 'txt';

        if (format === 'markdown') {
            content = __tmGenerateMarkdownExport(groupName, tasksByDoc, docNames, includeDone);
            mimeType = 'text/markdown';
            extension = 'md';
        } else {
            content = __tmGenerateJSONExport(tasksByDoc, docNames, includeDone);
            mimeType = 'application/json';
            extension = 'json';
        }

        // 下载文件
        const blob = new Blob([content], { type: mimeType + ';charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filename}.${extension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        hint(__tmT("settings.tasksExported"), 'success');
    }

    // 生成 Markdown 格式导出
    function __tmGenerateMarkdownExport(groupName, tasksByDoc, docNames, includeDone) {
        const lines = [];
        const now = new Date().toISOString().split('T')[0];

        lines.push(__tmT("settings.taskExport2", { groupName: groupName }));
        lines.push('');
        lines.push(__tmT("settings.exportedAt2", { now: now }));
        lines.push('');

        // 按文档分组
        Object.entries(tasksByDoc).forEach(([docId, tasks]) => {
            // 过滤任务
            let filteredTasks = tasks;
            if (!includeDone) {
                filteredTasks = tasks.filter(t => !t.done);
            }

            if (filteredTasks.length === 0) return;

            const docName = docNames[docId] || __tmT("kernel.untitledDocument");
            lines.push(`## 📄 ${docName}`);
            lines.push('');

            // 按二级文档分组
            const tasksByH2 = {};
            filteredTasks.forEach(task => {
                const h2Key = task.h2Id || '__no_h2__';
                const h2Name = task.h2Name || __tmT("homepage.noHeading");
                if (!tasksByH2[h2Key]) {
                    tasksByH2[h2Key] = {
                        name: h2Name,
                        tasks: []
                    };
                }
                tasksByH2[h2Key].tasks.push(task);
            });

            // 输出任务
            Object.values(tasksByH2).forEach(h2Group => {
                if (h2Group.name !== '无二级标题') {
                    lines.push(`### ${h2Group.name}`);
                    lines.push('');
                }

                h2Group.tasks.forEach(task => {
                    const checkbox = `[${__tmResolveTaskMarker(task)}]`;

                    // 根据层级计算缩进
                    const level = task.level || 0;
                    const indent = '  '.repeat(level + 1); // 顶级任务2空格，子任务4空格

                    // 任务内容行
                    let line = `${indent}- ${checkbox} ${task.content || __tmT("settings.noContent")}`;

                    // 添加标签信息
                    const tags = [];
                    if (task.priority) {
                        const priorityText = task.priority === 'high' ? __tmT("common.high") : task.priority === 'medium' ? __tmT("common.medium") : task.priority === 'low' ? __tmT("common.low") : task.priority;
                        tags.push(__tmT("settings.priority2", { priorityText: priorityText }));
                    }
                    if (task.startDate) {
                        tags.push(__tmT("settings.start", { startDate: task.startDate }));
                    }
                    if (task.completionTime) {
                        tags.push(__tmT("settings.due", { completionTime: task.completionTime }));
                    }
                    if (task.done && task.completionTime) {
                        tags.push(__tmT("settings.completed2", { completionTime: task.completionTime }));
                    }
                    if (task.status) {
                        tags.push(__tmT("settings.status", { status: task.status }));
                    }

                    if (tags.length > 0) {
                        line += ` ${tags.join(' | ')}`;
                    }

                    lines.push(line);

                    // 添加备注（如果存在）
                    if (task.remark) {
                        lines.push(__tmT("settings.remark", { indent: indent, remark: task.remark }));
                    }
                });

                lines.push('');
            });
        });

        // 添加汇总信息
        const totalTasks = Object.values(tasksByDoc).reduce((sum, tasks) => sum + tasks.length, 0);
        const doneTasks = Object.values(tasksByDoc).reduce((sum, tasks) => sum + tasks.filter(t => t.done).length, 0);
        const pendingTasks = totalTasks - doneTasks;

        lines.push('---');
        lines.push('');
        lines.push(__tmT("settings.summaryStatistics"));
        lines.push('');
        lines.push(__tmT("settings.totalTasks", { totalTasks: totalTasks }));
        lines.push(__tmT("settings.completed3", { doneTasks: doneTasks }));
        lines.push(__tmT("settings.pending", { pendingTasks: pendingTasks }));
        lines.push(__tmT("settings.completionRate", { value1: totalTasks > 0 ? Math.round(doneTasks / totalTasks * 100) : 0 }));
        lines.push('');

        return lines.join('\n');
    }

    // 生成 JSON 格式导出
    function __tmGenerateJSONExport(tasksByDoc, docNames, includeDone) {
        const exportData = {
            exportTime: new Date().toISOString(),
            documents: []
        };

        Object.entries(tasksByDoc).forEach(([docId, tasks]) => {
            let filteredTasks = tasks;
            if (!includeDone) {
                filteredTasks = tasks.filter(t => !t.done);
            }

            if (filteredTasks.length === 0) return;

            const docData = {
                docId: docId,
                docName: docNames[docId] || __tmT("kernel.untitledDocument"),
                tasks: filteredTasks.map(task => ({
                    content: task.content || '',
                    done: !!task.done,
                    priority: task.priority || null,
                    status: task.status || null,
                    startDate: task.startDate || null,
                    completionTime: task.completionTime || null,
                    duration: task.duration || null,
                    tomatoSummary: __tmGetTaskTomatoSummaryText(task) || null,
                    tomatoEstimateCount: __tmGetTaskTomatoEstimateCount(task) || null,
                    tomatoCount: __tmGetTaskTomatoCount(task) || null,
                    remark: task.remark || null,
                    h2Id: task.h2Id || null,
                    h2Name: task.h2Name || null,
                    id: task.id || null
                }))
            };

            exportData.documents.push(docData);
        });

        // 添加统计信息
        const totalTasks = exportData.documents.reduce((sum, doc) => sum + doc.tasks.length, 0);
        const doneTasks = exportData.documents.reduce((sum, doc) => sum + doc.tasks.filter(t => t.done).length, 0);
        exportData.stats = {
            total: totalTasks,
            done: doneTasks,
            pending: totalTasks - doneTasks,
            completionRate: totalTasks > 0 ? Math.round(doneTasks / totalTasks * 100) : 0
        };

        return JSON.stringify(exportData, null, 2);
    };

    // 新增：清空当前分组文档
