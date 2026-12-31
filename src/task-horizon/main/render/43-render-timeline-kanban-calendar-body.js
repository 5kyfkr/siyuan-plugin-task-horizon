    function __tmRenderTimelineTaskCellsHtml(task, options = {}) {
        if (!task) return '';
        const opts = (options && typeof options === 'object') ? options : {};
        const columnOrder = Array.isArray(opts.columnOrder) ? opts.columnOrder : [];
        const customColumnsByKey = opts.customColumnsByKey instanceof Map ? opts.customColumnsByKey : new Map();
        const getCellStyle = typeof opts.getCellStyle === 'function' ? opts.getCellStyle : (() => '');
        const statusOptions = Array.isArray(opts.statusOptions)
            ? opts.statusOptions
            : __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []);
        const statusOption = columnOrder.includes('status')
            ? __tmResolveTaskStatusDisplayOption(task, statusOptions, { fallbackColor: '#757575' })
            : null;
        const statusChipStyle = statusOption ? __tmBuildStatusChipStyle(statusOption.color) : '';
        const remainingInfo = columnOrder.includes('remainingTime') ? __tmGetTaskRemainingTimeInfo(task) : null;
        const remainingLabel = String(remainingInfo?.label || '').trim();
        const dateModeClass = globalThis.__tmIsTaskDateRollup?.(task) ? ' tm-task-date-rollup' : '';
        const taskCompleteAtText = columnOrder.includes('taskCompleteAt')
            ? __tmFormatTaskCompletedAtTime(__tmResolveTaskCompletedAtRaw(task))
            : '';
        const taskCompleteAtEditable = columnOrder.includes('taskCompleteAt')
            && (typeof __tmIsTaskClosedForDisplay === 'function'
                ? __tmIsTaskClosedForDisplay(task)
                : task?.done === true);
        let html = '';

        columnOrder.forEach((columnKey) => {
            switch (columnKey) {
                case 'pinned':
                    html += `<td style="${getCellStyle('pinned', 'text-align:center;')}"><input type="checkbox" ${task.pinned ? 'checked' : ''} onchange="tmSetPinned('${task.id}', this.checked, event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("kernel.pin")}"></td>`;
                    break;
                case 'content':
                    html += `<td class="tm-task-content-cell" style="${getCellStyle('content')}">${String(opts.contentHtml || '')}</td>`;
                    break;
                case 'doc':
                    html += `<td class="tm-cell-editable tm-task-meta-cell" style="${getCellStyle('doc')}" title="${globalThis.__taskHorizonHostBridge.i18n.html("task.clickToSwitchDocument")}" onclick="tmPickTaskDocInline('${task.id}', this, event)">${esc(task.docName || '')}</td>`;
                    break;
                case 'h2':
                    html += `<td class="tm-cell-editable tm-task-meta-cell" style="${getCellStyle('h2')}" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.clickToSwitchHeading")}" onclick="tmPickHeadingInline('${task.id}', this, event)">${__tmRenderTableHeadingContent(task.h2)}</td>`;
                    break;
                case 'score':
                    html += `<td class="tm-task-meta-cell" data-tm-field="score" style="${getCellStyle('score', 'text-align:center;font-variant-numeric:inherit;')}">${Math.round(__tmEnsureTaskPriorityScore(task))}</td>`;
                    break;
                case 'priority':
                    html += `<td class="tm-cell-editable tm-task-meta-cell" data-tm-field="priority" style="${getCellStyle('priority', 'text-align:center;')}" onclick="tmPickPriority('${task.id}', this, event)">${__tmRenderPriorityJira(task.priority, false)}</td>`;
                    break;
                case 'startDate':
                    html += `<td class="tm-cell-editable tm-task-meta-cell${dateModeClass}" data-tm-task-time-field="startDate" style="${getCellStyle('startDate')}" onclick="tmBeginCellEdit('${task.id}','startDate',this,event)">${__tmFormatTaskDateFieldDisplayValue(task, 'startDate')}</td>`;
                    break;
                case 'completionTime':
                    html += `<td class="tm-cell-editable tm-task-meta-cell${dateModeClass}" data-tm-task-time-field="completionTime" style="${getCellStyle('completionTime')}" onclick="tmBeginCellEdit('${task.id}','completionTime',this,event)">${__tmFormatTaskDateFieldDisplayValue(task, 'completionTime')}</td>`;
                    break;
                case 'taskCompleteAt':
                    html += `<td class="tm-task-meta-cell${taskCompleteAtEditable ? ' tm-cell-editable' : ''}" data-tm-task-time-field="taskCompleteAt" style="${getCellStyle('taskCompleteAt')}" title="${esc(taskCompleteAtText)}"${taskCompleteAtEditable ? ` onclick="tmBeginCellEdit('${task.id}','taskCompleteAt',this,event)"` : ''}>${esc(taskCompleteAtText)}</td>`;
                    break;
                case 'remainingTime':
                    html += `<td class="tm-task-meta-cell" data-tm-task-time-field="remainingTime" style="${getCellStyle('remainingTime', 'text-align:center;')}" title="${esc(remainingLabel)}">${__tmRenderTaskRemainingTimeInfoHtml(remainingInfo)}</td>`;
                    break;
                case 'tomatoSummary':
                    html += `<td class="tm-cell-editable tm-task-meta-cell" data-tm-task-time-field="tomatoSummary" style="${getCellStyle('tomatoSummary', 'text-align:center;font-variant-numeric:inherit;')}" onclick="tmBeginCellEdit('${task.id}','tomatoSummary',this,event)">${__tmGetTaskTomatoSummaryHtml(task)}</td>`;
                    break;
                case 'remark': {
                    const remark = String(task.remark ?? task.custom_remark ?? task.customRemark ?? '');
                    html += `<td class="tm-cell-editable tm-task-meta-cell" data-tm-field="remark" style="${getCellStyle('remark')}" title="${esc(remark)}" onclick="tmBeginCellEdit('${task.id}','remark',this,event)"><span class="tm-task-remark-text">${esc(remark)}</span></td>`;
                    break;
                }
                case 'attachments':
                    html += `<td class="tm-task-meta-cell tm-task-attachments-cell" data-tm-field="attachments" style="${getCellStyle('attachments')}" onclick="tmOpenTaskDetail('${task.id}', event)">${__tmBuildTaskAttachmentSummaryHtml(task)}</td>`;
                    break;
                case 'status':
                    html += `<td class="tm-status-cell tm-task-meta-cell" data-tm-field="status" style="${getCellStyle('status', 'text-align:center;')}" onclick="tmOpenStatusSelect('${task.id}', event)"><span class="tm-status-cell-inner"><span class="tm-status-tag" style="${statusChipStyle}">${esc(statusOption?.name || '')}</span></span></td>`;
                    break;
                default: {
                    const customColumn = customColumnsByKey.get(columnKey);
                    if (!customColumn) break;
                    const field = customColumn.field;
                    const fieldId = String(customColumn.fieldId || '').trim();
                    const fieldType = String(field?.type || '').trim();
                    if (!__tmIsCustomFieldApplicableToTask(field, task)) {
                        html += `<td class="tm-task-meta-cell" data-tm-custom-field-cell="${esc(fieldId)}" style="${getCellStyle(columnKey)}"></td>`;
                        break;
                    }
                    const fieldValue = __tmGetTaskCustomFieldValue(task, fieldId);
                    const displayHtml = __tmBuildCustomFieldDisplayHtml(field, fieldValue, {
                        allowEmpty: false,
                        maxTags: fieldType === 'multi' ? 2 : 1,
                    });
                    const textValue = fieldType === 'text'
                        ? String(__tmNormalizeCustomFieldValue(field, fieldValue) || '').trim()
                        : '';
                    const onClick = fieldType === 'text'
                        ? `tmBeginCellEdit('${task.id}','${columnKey}',this,event)`
                        : `tmOpenCustomFieldSelect('${task.id}', '${fieldId}', event, this)`;
                    html += `<td class="tm-cell-editable tm-task-meta-cell" data-tm-custom-field-cell="${esc(fieldId)}" style="${getCellStyle(columnKey)}" ${textValue ? `title="${esc(textValue)}"` : ''} onclick="${onClick}"><div class="tm-custom-field-cell">${displayHtml}</div></td>`;
                    break;
                }
            }
        });
        return html;
    }

    function __tmBuildTimelineColumnShellHtml(columnOrder, tableLayout) {
        const order = Array.isArray(columnOrder) ? columnOrder : [];
        const colgroupHtml = order.map((columnKey) => {
            const idAttr = columnKey === 'content' ? ' id="tmTimelineColContent"' : '';
            return `<col${idAttr} data-col="${esc(columnKey)}" style="width:${tableLayout.widths[columnKey]}px">`;
        }).join('');
        const headerHtml = order.map((columnKey) => {
            const label = __tmResolveColumnLabel(columnKey);
            const escapedKey = String(columnKey).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const align = (columnKey === 'pinned' || columnKey === 'score' || columnKey === 'priority' || columnKey === 'status' || columnKey === 'remainingTime' || columnKey === 'tomatoSummary')
                ? 'text-align:center;'
                : '';
            const labelHtml = columnKey === 'pinned' ? __tmRenderInlineIcon('pin') : esc(label || columnKey);
            const resizeHtml = columnKey === 'content'
                ? '<span class="tm-col-resize" onmousedown="tmStartTimelineContentResize(event)"></span>'
                : (__tmIsFixedDateColumn(columnKey)
                    ? ''
                    : `<span class="tm-col-resize" onmousedown="startColResize(event, '${escapedKey}')"></span>`);
            return `<th data-col="${esc(columnKey)}" title="${esc(label || columnKey)}" oncontextmenu="tmShowColumnHeaderContextMenu(event, '${escapedKey}', { scope: 'timeline' }); return false;" style="${tableLayout.cellStyle(columnKey, `${align}white-space:nowrap;overflow:hidden;`)}">${labelHtml}${resizeHtml}</th>`;
        }).join('');
        return { colgroupHtml, headerHtml };
    }

    function __tmResolveTimelinePaneLayout(preferredWidth, tableWidth, containerWidth = 0) {
        const resolvedTableWidth = Math.max(0, Math.round(Number(tableWidth) || 0));
        if (!resolvedTableWidth) return { width: 0, minWidth: 0, maxWidth: 0, tableWidth: 0 };

        const minWidth = Math.min(320, resolvedTableWidth);
        const resolvedContainerWidth = Math.max(0, Math.round(Number(containerWidth) || 0));
        const containerMaxWidth = resolvedContainerWidth > 0
            ? Math.max(minWidth, resolvedContainerWidth - 420 - 6)
            : resolvedTableWidth;
        const maxWidth = Math.max(minWidth, Math.min(resolvedTableWidth, containerMaxWidth));
        const requestedWidth = Number.isFinite(Number(preferredWidth)) && Number(preferredWidth) > 0
            ? Math.round(Number(preferredWidth))
            : resolvedTableWidth;
        return {
            width: Math.max(minWidth, Math.min(maxWidth, requestedWidth)),
            minWidth,
            maxWidth,
            tableWidth: resolvedTableWidth,
        };
    }

    function __tmRenderTimelineTreeGuidesHtml(row, cache = new Map()) {
        const depth = Math.max(0, Number(row?.depth) || 0);
        const hasExpandedChildren = !!row?.hasChildren && !row?.collapsed;
        if (depth <= 0 && !hasExpandedChildren) return '';
        const context = row?.treeContext || {};
        const ancestorContinuations = Array.isArray(context.ancestorContinuations) ? context.ancestorContinuations : [];
        const isLastSibling = context.isLastSibling !== false;
        const cacheKey = `${depth}:${ancestorContinuations.map((value) => value ? '1' : '0').join('')}:${isLastSibling ? 1 : 0}:${hasExpandedChildren ? 1 : 0}`;
        if (cache.has(cacheKey)) return cache.get(cacheKey);
        const guides = [];
        for (let level = 0; level < depth - 1; level += 1) {
            if (ancestorContinuations[level]) {
                guides.push(`<span class="tm-tree-guide-line" style="left:${18 + level * 16}px"></span>`);
            }
        }
        if (depth > 0) {
            guides.push(`<span class="tm-tree-guide-line tm-tree-guide-line--branch${isLastSibling ? ' tm-tree-guide-line--last' : ''}" style="left:${18 + (depth - 1) * 16}px"></span>`);
        }
        if (hasExpandedChildren) {
            guides.push(`<span class="tm-tree-guide-line tm-tree-guide-line--start" style="left:${18 + depth * 16}px"></span>`);
        }
        const html = `<span class="tm-tree-guides" aria-hidden="true">${guides.join('')}</span>`;
        cache.set(cacheKey, html);
        return html;
    }

    function __tmBuildRenderSceneTimelineBodyHtml(options = {}) {
        const titleStyleBatch = {};
        const opts = (options && typeof options === 'object') ? options : {};
        const bodyAnimClass = String(opts.bodyAnimClass || '');
        const rowModel = Array.isArray(opts.rowModel) ? opts.rowModel : null;
        const useCompactTimelineSidebarState = opts.isMobile === true || opts.isDockHost === true;

        const __tmRenderTimelineBodyHtml = (rowModel) => {
            const widths = SettingsStore.data.columnWidths || {};
            const isGloballyLocked = GlobalLock.isLocked();
            const leftWidth0 = Number(SettingsStore.data.timelineLeftWidth);
            const timelineContentWidth0 = Number(SettingsStore.data.timelineContentWidth);
            const timelineContentWidth = Number.isFinite(timelineContentWidth0) ? Math.max(10, Math.min(800, Math.round(timelineContentWidth0))) : (Number(widths.content) || 360);
            const timelineColumnOrder = __tmGetEffectiveCustomFieldColumnOrder(__tmGetTimelineColumnOrder(), state.filteredTasks);
            const timelineColumnCount = timelineColumnOrder.length;
            const timelineWidthMap = { ...widths, content: timelineContentWidth };
            const timelineTableLayout = __tmGetTableWidthLayout(timelineColumnOrder, timelineWidthMap, 0);
            const leftTableWidth = Math.round(timelineTableLayout.resolvedTotal + 2);
            const timelineCustomColumnsByKey = new Map(
                __tmGetAllColumnDefs()
                    .filter((def) => def?.kind === 'custom')
                    .map((def) => [String(def?.key || '').trim(), def])
                    .filter(([key]) => !!key)
            );
            const timelineStatusOptions = __tmGetStatusOptions(SettingsStore.data.customStatusOptions || []);
            const timelineContainerWidth = (!opts.isMobile && !opts.isDockHost) ? (() => {
                const values = [];
                try { values.push(Number(state.modal?.querySelector?.('.tm-main-stage')?.clientWidth) || 0); } catch (e) {}
                try { values.push(Number(state.modal?.clientWidth) || 0); } catch (e) {}
                try { values.push(Math.max(0, Number(window.innerWidth) - 48)); } catch (e) {}
                return values.find((value) => Number.isFinite(value) && value > 0) || 0;
            })() : 0;
            const leftPaneLayout = __tmResolveTimelinePaneLayout(leftWidth0, leftTableWidth, timelineContainerWidth);
            const leftWidth = leftPaneLayout.width;
            const sidebarCollapsed = useCompactTimelineSidebarState
                ? state.timelineMobileSidebarExpanded !== true
                : !!SettingsStore.data.timelineSidebarCollapsed;
            const splitClass = sidebarCollapsed ? ' tm-timeline-split--sidebar-collapsed' : '';
            const isDark = __tmIsDarkMode();
            const progressBarColor = __tmGetEffectiveProgressBarColor(isDark);
            const completedTodayKey = __tmNormalizeDateOnly(new Date());
            const enableGroupBg = !!SettingsStore.data.enableGroupTaskBgByGroupColor;
            let currentGroupBg = '';
            const resolvePinnedTaskGroupBg = (task) => {
                if (!enableGroupBg || !task) return '';
                if (state.groupByDocName || state.groupByTaskName || (!state.groupByDocName && !state.groupByTime && !state.quadrantEnabled)) {
                    const taskDocColor = __tmGetDocColorHex(task.root_id, isDark) || '';
                    return taskDocColor ? (__tmGroupBgFromLabelColor(taskDocColor, isDark) || '') : '';
                }
                if (state.groupByTime) {
                    const diffDays = Number(__tmGetTaskTimePriorityInfo(task)?.diffDays);
                    const groupInfo = !Number.isFinite(diffDays)
                        ? { key: 'pending', sortValue: Number.POSITIVE_INFINITY }
                        : (diffDays < 0
                            ? { key: 'overdue', sortValue: diffDays }
                            : (diffDays >= 16
                                ? { key: 'farther', sortValue: 16 }
                                : { key: `days_${diffDays}`, sortValue: diffDays }));
                    const timeBaseColor = isDark
                        ? __tmNormalizeHexColor(SettingsStore.data.timeGroupBaseColorDark, '#6ba5ff')
                        : __tmNormalizeHexColor(SettingsStore.data.timeGroupBaseColorLight, '#1a73e8');
                    const timeOverdueColor = isDark
                        ? __tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorDark, '#ff6b6b')
                        : __tmNormalizeHexColor(SettingsStore.data.timeGroupOverdueColorLight, '#d93025');
                    const key = String(groupInfo?.key || '');
                    const sortValue = Number(groupInfo?.sortValue);
                    const labelColor = (key === 'pending' || !Number.isFinite(sortValue))
                        ? 'var(--tm-secondary-text)'
                        : (sortValue < 0
                            ? (timeOverdueColor || 'var(--tm-danger-color)')
                            : __tmWithAlpha(timeBaseColor || 'var(--tm-primary-color)', __tmClamp(1 - sortValue * (isDark ? 0.085 : 0.11), isDark ? 0.52 : 0.42, 1)));
                    return __tmGroupBgFromLabelColor(labelColor, isDark) || '';
                }
                if (state.quadrantEnabled) {
                    const quadrantRules = (SettingsStore.data.quadrantConfig && SettingsStore.data.quadrantConfig.rules) || [];
                    const priority = String(task.priority || '').toLowerCase();
                    const importance = (priority === 'a' || priority === '高' || priority === 'high')
                        ? 'high'
                        : ((priority === 'b' || priority === '中' || priority === 'medium')
                            ? 'medium'
                            : ((priority === 'c' || priority === '低' || priority === 'low') ? 'low' : 'none'));
                    const diffDays = Number(__tmGetTaskTimePriorityInfo(task)?.diffDays);
                    const timeRange = !Number.isFinite(diffDays)
                        ? 'nodate'
                        : (diffDays < 0 ? 'overdue' : (diffDays <= 7 ? 'within7days' : (diffDays <= 15 ? 'within15days' : (diffDays <= 30 ? 'within30days' : 'beyond30days'))));
                    let ruleColor = '';
                    for (const rule of quadrantRules) {
                        const importanceMatch = Array.isArray(rule?.importance) && rule.importance.includes(importance);
                        let timeRangeMatch = Array.isArray(rule?.timeRanges) && rule.timeRanges.includes(timeRange);
                        if (!timeRangeMatch && Array.isArray(rule?.timeRanges)) {
                            for (const range of rule.timeRanges) {
                                if (!String(range || '').startsWith('beyond') || range === 'beyond30days') continue;
                                const days = parseInt(String(range).replace('beyond', '').replace('days', ''), 10);
                                if (!Number.isNaN(days) && diffDays > days) { timeRangeMatch = true; break; }
                            }
                        }
                        if (importanceMatch && timeRangeMatch) {
                            const colorMap = { red: 'var(--tm-quadrant-red)', yellow: 'var(--tm-quadrant-yellow)', blue: 'var(--tm-quadrant-blue)', green: 'var(--tm-quadrant-green)' };
                            ruleColor = colorMap[String(rule?.color || '')] || 'var(--tm-text-color)';
                            break;
                        }
                    }
                    return ruleColor ? (__tmGroupBgFromLabelColor(ruleColor, isDark) || '') : '';
                }
                return '';
            };

            const renderGroupRow = (row) => {
                const isCollapsed = !!row?.collapsed;
                const toggle = `<span class="tm-group-toggle${isCollapsed ? ' tm-group-toggle--collapsed' : ''}" onclick="tmToggleGroupCollapse('${row.key}', event)" style="cursor:pointer;margin-right:0;display:inline-flex;align-items:center;justify-content:center;width:16px;">${__tmRenderToggleIcon(16, isCollapsed ? 0 : 90, 'tm-group-toggle-icon')}</span>`;
                if (String(row.kind || '').startsWith('done-')) {
                    const label = row.kind === 'done-doc' ? __tmRenderDocGroupLabel(row.docId, row.label)
                        : (row.kind === 'done-h2' ? __tmRenderHeadingLevelIconLabel(row.label, row.headingLevel) : esc(row.label));
                    return `<tr class="tm-group-row tm-timeline-row" data-group-key="${esc(row.key)}" data-group-level="${Number(row.groupDepth) || 1}"><td colspan="${timelineColumnCount}" onclick="tmToggleGroupCollapse('${row.key}', event)" style="cursor:pointer;font-weight:bold;color:var(--tm-secondary-text);"><div class="tm-group-sticky" style="padding-left:${row.groupDepth || 1}ch;">${toggle}<span class="tm-group-label">${label}</span><span class="tm-badge tm-badge--count">${Number(row.count) || 0}</span></div></td></tr>`;
                }
                if (row.kind === 'pinned') {
                    return `<tr class="tm-group-row tm-timeline-row" data-group-key="${esc(row.key)}"><td colspan="${timelineColumnCount}" onclick="tmToggleGroupCollapse('${row.key}', event)" style="cursor:pointer;background:var(--tm-header-bg);font-weight:bold;color:var(--tm-text-color);"><div class="tm-group-sticky">${toggle}<span class="tm-checklist-group-pin-icon">${__tmRenderBadgeIcon('pin', 14)}</span><span class="tm-group-label" style="color:var(--tm-pinned-color);">${esc(row.label || '')}</span><span class="tm-badge tm-badge--count">${Number(row.count) || 0}</span></div></td></tr>`;
                }
                if (row.kind === 'doc') {
                    return __tmRenderTimelineRangeGroupRowHtml(row, timelineColumnCount);
                }
                // 按任务名分组：分组行使用 PHOSPHOR 风格图标
                if (row.kind === 'task') {
                    const labelColor = String(row.labelColor || 'var(--tm-primary-color)');
                    // 任务名分组：分组行不显示背景色，和文档分组保持一致
                    return `<tr class="tm-group-row tm-timeline-row" data-group-key="${esc(row.key)}"><td colspan="${timelineColumnCount}" onclick="tmToggleGroupCollapse('${row.key}', event)" style="cursor:pointer;font-weight:bold;color:var(--tm-text-color);"><div class="tm-group-sticky">${toggle}<span class="tm-group-label" style="color:${labelColor};">${__tmRenderIconLabel('puzzle', row.label || '')}</span><span class="tm-badge tm-badge--count">${Number(row.count) || 0}</span></div></td></tr>`;
                }
                if (row.kind === 'time') {
                    const labelColor = String(row.labelColor || 'var(--tm-text-color)');
                    const durationSum = String(row.durationSum || '').trim();
                    const timeLabelHtml = String(row.labelHtml || '').trim() || esc(row.label || '');
                    return `<tr class="tm-group-row tm-timeline-row" data-group-key="${esc(row.key)}"><td colspan="${timelineColumnCount}" onclick="tmToggleGroupCollapse('${row.key}', event)" style="cursor:pointer;font-weight:bold;color:var(--tm-text-color);"><div class="tm-group-sticky">${toggle}<span class="tm-group-label" style="color:${labelColor};">${timeLabelHtml}</span><span class="tm-badge tm-badge--count">${Number(row.count) || 0}</span>${durationSum ? `<span class="tm-badge tm-badge--duration"><span class="tm-badge__icon">${__tmRenderBadgeIcon('chart-column')}</span>${esc(durationSum)}</span>` : ''}</div></td></tr>`;
                }
                if (row.kind === 'h2' || row.kind === 'heading-name') {
                    return __tmRenderTimelineRangeGroupRowHtml(row, timelineColumnCount);
                }
                if (row.kind === 'quadrant') {
                    const durationSum = String(row.durationSum || '').trim();
                    const colorMap = { red: 'var(--tm-quadrant-red)', yellow: 'var(--tm-quadrant-yellow)', blue: 'var(--tm-quadrant-blue)', green: 'var(--tm-quadrant-green)' };
                    const color = colorMap[String(row.color || '')] || 'var(--tm-text-color)';
                    return `<tr class="tm-group-row tm-timeline-row" data-group-key="${esc(row.key)}"><td colspan="${timelineColumnCount}" onclick="tmToggleGroupCollapse('${row.key}', event)" style="cursor:pointer;font-weight:bold;color:${color};"><div class="tm-group-sticky">${toggle}${esc(row.label || '')}<span class="tm-badge tm-badge--count">${Number(row.count) || 0}</span>${durationSum ? `<span class="tm-badge tm-badge--duration"><span class="tm-badge__icon">${__tmRenderBadgeIcon('chart-column')}</span>${esc(durationSum)}</span>` : ''}</div></td></tr>`;
                }
                return `<tr class="tm-group-row tm-timeline-row" data-group-key="${esc(row.key)}"><td colspan="${timelineColumnCount}" onclick="tmToggleGroupCollapse('${row.key}', event)" style="cursor:pointer;font-weight:bold;color:var(--tm-text-color);"><div class="tm-group-sticky">${toggle}${esc(row.label || '')}</div></td></tr>`;
            };

            const timelineTreeGuideCache = new Map();
            const rowDragAttrs = __tmBuildTableTaskDragAttrs();

            const renderTaskRow = (row) => {
                const rowId = String(row?.id || '').trim();
                const task = globalThis.__tmTaskBoundary?.getTask?.(rowId) || null;
                if (!task) return '';
                const isMultiSelected = __tmIsTaskMultiSelected(task.id);
                const depth = Math.max(0, Number(row.depth) || 0);
                const contentIndent = 12 + depth * 16;
                const treeGuides = __tmRenderTimelineTreeGuidesHtml(row, timelineTreeGuideCache);
                const leadingClass = [
                    'tm-task-leading',
                    row.hasChildren && depth === 0 ? 'tm-task-leading--toplevel' : '',
                    row.hasChildren ? 'tm-task-leading--branch' : '',
                    row.hasChildren && row.collapsed ? 'tm-task-leading--collapsed' : '',
                ].filter(Boolean).join(' ');
                const leadingRing = row.hasChildren && row.collapsed
                    ? '<span class="tm-task-leading-ring" aria-hidden="true"></span>'
                    : '';
                const toggle = row.hasChildren
                    ? `<span class="tm-tree-toggle" onclick="tmToggleCollapse('${task.id}', event)">${__tmRenderToggleIcon(16, row.collapsed ? 0 : 90, 'tm-tree-toggle-icon')}</span>`
                    : '';
                const tomatoFocusTaskId = SettingsStore.data.enableTomatoIntegration ? String(state.timerFocusTaskId || '').trim() : '';
                const tomatoFocusModeEnabled = __tmIsTomatoFocusModeEnabled();
                const rowClass = tomatoFocusTaskId
                    ? (tomatoFocusTaskId === String(task.id)
                        ? 'tm-timer-focus'
                        : (tomatoFocusModeEnabled ? 'tm-timer-dim' : ''))
                    : '';
                const finalRowClass = [rowClass, isMultiSelected ? 'tm-task-row--multi-selected' : ''].filter(Boolean).join(' ');

                const allChildren = task.children || [];
                const totalChildren = allChildren.length;
                const completedChildren = allChildren.filter((child) => (
                    typeof __tmIsTaskClosedForDisplay === 'function' ? __tmIsTaskClosedForDisplay(child) : !!child?.done
                )).length;
                const progressPercent = totalChildren > 0 ? Math.round((completedChildren / totalChildren) * 100) : 0;
                const taskDone = typeof __tmIsTaskClosedForDisplay === 'function'
                    ? !!__tmIsTaskClosedForDisplay(task)
                    : !!task.done;
                const isDoneSubtask = taskDone
                    && (Math.max(0, Number(row.depth) || 0) > 0);
                const groupBg = enableGroupBg ? (currentGroupBg || resolvePinnedTaskGroupBg(task)) : '';
                const doneSubtaskBg = (!enableGroupBg && isDoneSubtask) ? __tmWithAlpha(progressBarColor, isDark ? 0.22 : 0.14) : '';
                const baseBg = groupBg || doneSubtaskBg;
                const progressBgStyle = (row.hasChildren && progressPercent > 0)
                    ? `background-image:linear-gradient(90deg, ${progressBarColor} ${progressPercent}%, transparent ${progressPercent}%);background-repeat:no-repeat;background-size:100% 3px;background-position:left bottom;`
                    : '';
                const contentCellBgStyle = `${baseBg ? `background-color:${baseBg};` : ''}${progressBgStyle ? `${progressBgStyle};` : ''}`;
                const otherCellBgStyle = groupBg ? `background-color:${groupBg};` : '';
                const completedTodayBadgeHtml = __tmRenderCompletedTodayBadge(task, {
                    todayKey: completedTodayKey,
                    inCompletedRootGroup: row?.inCompletedRootGroup === true,
                });
                const getTimelineCellStyle = (columnKey, extra = '') => timelineTableLayout.cellStyle(
                    columnKey,
                    `${extra}${columnKey === 'content' ? contentCellBgStyle : otherCellBgStyle}`
                );
                const contentHtml = `
                    <div class="tm-task-cell" style="padding-left:${contentIndent}px">
                        ${treeGuides}
                        <span class="${leadingClass}">
                            ${leadingRing}
                            ${__tmRenderTaskCheckbox(task.id, task, { checked: taskDone, extraClass: isGloballyLocked ? 'tm-operating' : '' })}
                            ${toggle}
                        </span>
                        <span class="tm-task-text ${taskDone ? 'tm-task-done' : ''}" data-level="${row.depth}">
                            <span class="tm-task-content-clickable" onclick="tmTaskTitleClick('${task.id}', event, { surface: 'timeline' })"${__tmBuildTooltipAttrs(API.getTaskTitlePresentation(task.markdown, task.content || __tmT("kernel.noContent")).text, { side: 'bottom', ariaLabel: false })} style="${__tmBuildTaskTitleOpacityStyle(task, null, titleStyleBatch)}">${API.renderTaskContentHtml(task.markdown, task.content || '')}${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${completedTodayBadgeHtml}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}</span>
                        </span>
                    </div>`;
                const taskId = String(task.id || '').trim();
                let taskRowHtml = `<tr class="tm-timeline-row ${finalRowClass}" data-id="${taskId}" ${globalThis.__tmTaskBackgroundAttrs(task)} data-depth="${row.depth}" ${rowDragAttrs} onclick="tmRowClick(event, '${taskId}')" oncontextmenu="tmShowTaskContextMenu(event, '${taskId}')">`;
                taskRowHtml += __tmRenderTimelineTaskCellsHtml(task, {
                    columnOrder: timelineColumnOrder,
                    customColumnsByKey: timelineCustomColumnsByKey,
                    getCellStyle: getTimelineCellStyle,
                    statusOptions: timelineStatusOptions,
                    contentHtml,
                });
                taskRowHtml += '</tr>';
                return taskRowHtml;
            };

            const leftRows = [];
            for (const r of (Array.isArray(rowModel) ? rowModel : [])) {
                if (r?.type === 'group') {
                    let labelColor = '';
                    if (r.kind === 'doc') labelColor = String(r.labelColor || 'var(--tm-group-doc-label-color)');
                    else if (r.kind === 'task') labelColor = String(r.labelColor || 'var(--tm-primary-color)');
                    else if (r.kind === 'time') labelColor = String(r.labelColor || 'var(--tm-text-color)');
                    else if (r.kind === 'h2' || r.kind === 'heading-name') labelColor = String(r.labelColor || __tmGetHeadingSubgroupLabelColor('var(--tm-group-doc-label-color)', isDark));
                    else if (r.kind === 'quadrant') {
                        const colorMap = { red: 'var(--tm-quadrant-red)', yellow: 'var(--tm-quadrant-yellow)', blue: 'var(--tm-quadrant-blue)', green: 'var(--tm-quadrant-green)' };
                        labelColor = colorMap[String(r.color || '')] || 'var(--tm-text-color)';
                    } else {
                        labelColor = 'var(--tm-text-color)';
                    }
                    // 任务名分组使用文档颜色作为背景
                    if (r.kind === 'task' && r.groupDocColor) {
                        currentGroupBg = enableGroupBg ? __tmGroupBgFromLabelColor(r.groupDocColor, isDark) : '';
                    } else {
                        currentGroupBg = enableGroupBg ? __tmGroupBgFromLabelColor(labelColor, isDark) : '';
                    }
                    leftRows.push(renderGroupRow(r));
                    continue;
                }
                if (r?.type === 'task') {
                    // 按任务名分组/不分组时，每个任务使用自己文档的颜色
                    let taskDocColor = '';
                    if (state.groupByTaskName || (!state.groupByDocName && !state.groupByTime && !state.quadrantEnabled)) {
                        const task = globalThis.__tmTaskBoundary?.getTask?.(r.id) || null;
                        if (task?.root_id) {
                            taskDocColor = __tmGetDocColorHex(task.root_id, isDark) || '';
                        }
                        if (taskDocColor && enableGroupBg) {
                            currentGroupBg = __tmGroupBgFromLabelColor(taskDocColor, isDark);
                        } else {
                            currentGroupBg = '';
                        }
                    }
                    leftRows.push(renderTaskRow(r));
                    continue;
                }
            }
            const leftRowsHtml = leftRows.join('');
            const timelineColumnShell = __tmBuildTimelineColumnShellHtml(timelineColumnOrder, timelineTableLayout);
            const timelineColgroupHtml = timelineColumnShell.colgroupHtml;
            const timelineHeaderHtml = timelineColumnShell.headerHtml;

            const timelineLeftHtml = `
                <div class="tm-timeline-left" style="width:${leftWidth}px;min-width:${leftPaneLayout.minWidth}px;max-width:${leftPaneLayout.maxWidth}px">
                    <div class="tm-timeline-left-body" id="tmTimelineLeftBody">
                        <table class="tm-table tm-timeline-table-left" id="tmTimelineLeftTable" data-tm-table-width="${leftTableWidth}" style="width:${leftTableWidth}px;min-width:${leftTableWidth}px;max-width:${leftTableWidth}px;">
                            <colgroup>
                                ${timelineColgroupHtml}
                            </colgroup>
                            <thead>
                                <tr>
                                    ${timelineHeaderHtml}
                                </tr>
                            </thead>
                            <tbody>
                                ${leftRowsHtml || `<tr><td colspan="${timelineColumnCount}" style="text-align:center; padding:40px; color:var(--tm-secondary-text);">${__tmT("calendar.noTasks")}${__tmEmptyDocActionHtml()}</td></tr>`}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            const timelineRightHtml = `
                <div class="tm-timeline-right">
                    <div class="tm-timeline-right-header"><div id="tmGanttHeader"></div></div>
                    <div class="tm-timeline-right-body" id="tmGanttBody"></div>
                </div>
            `;
            const timelineScrollbarHtml = '<div class="tm-timeline-scrollbar"><div class="tm-timeline-scrollbar-thumb"></div></div>';
            const useCompactTimelineOverlay = opts.isMobile === true || opts.isDockHost === true;
            if (useCompactTimelineOverlay) {
                return `
                    <div class="tm-body tm-body--timeline tm-body--timeline-compact${bodyAnimClass}">
                        <div class="tm-timeline-scroll-host">
                            <div class="tm-timeline-split tm-timeline-split--compact-canvas${splitClass}">
                                ${timelineRightHtml}
                            </div>
                        </div>
                        <div class="tm-timeline-sidebar-overlay${sidebarCollapsed ? ' tm-timeline-sidebar-overlay--hidden' : ''}">
                            ${timelineLeftHtml}
                        </div>
                        ${timelineScrollbarHtml}
                    </div>
                `;
            }

            return `
                <div class="tm-body tm-body--timeline${bodyAnimClass}">
                    <div class="tm-timeline-split${splitClass}">
                        ${timelineLeftHtml}
                        <div class="tm-timeline-splitter" role="separator" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.resizeTaskTable")}" aria-orientation="vertical" aria-valuemin="${leftPaneLayout.minWidth}" aria-valuemax="${leftPaneLayout.maxWidth}" aria-valuenow="${leftWidth}" tabindex="0" onmousedown="tmStartTimelineSplitResize(event)" onkeydown="tmTimelineSplitResizeKeydown(event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.dragToResize")}"></div>
                        ${timelineRightHtml}
                    </div>
                    ${timelineScrollbarHtml}
                </div>
            `;
        };


        return __tmRenderTimelineBodyHtml(rowModel);
    }

    function __tmBuildKanbanDocOrderIndex() {
        const docOrderById = new Map();
        const registerDocOrder = (docs) => {
            (Array.isArray(docs) ? docs : []).forEach((doc) => {
                const id = String(doc?.id || '').trim();
                if (id && !docOrderById.has(id)) docOrderById.set(id, docOrderById.size);
            });
        };
        registerDocOrder(state.taskTree);
        registerDocOrder(state.allDocuments);
        return docOrderById;
    }

    function __tmGetKanbanDocTabOrderForGroup(groupId, currentGroupId) {
        const order = state.__tmDocTabOrderByGroup?.[groupId];
        const scoped = state.__tmCustomBoardScopedOrder;
        const preview = state.__tmBoardSnapshotPreview ? state.__tmBoardSnapshotPreview.docTabOrder
            : scoped?.scope === state.__tmLoadedDocIdsForTasks ? scoped : null;
        if (!preview || state.viewMode !== 'comboBoard' || preview.groupId !== currentGroupId
            || preview.boardSetId !== String(SettingsStore.data.activeCustomBoardSetId || '').trim()
            || preview.key !== __tmGetDocTabOrderSettingsKey()) return order;
        // Snapshot orders are scoped subsets. Do not cache them as full group
        // orders or override a current order already resolved in memory.
        return state.__tmDocTabOrderKey === preview.key && order?.length ? order : preview.byGroup[groupId];
    }

    function __tmGetKanbanOrderedDocTabIds(currentGroupId) {
        const visibleTabDocs = typeof __tmGetVisibleDocTabsForCurrentGroup === 'function'
            ? __tmGetVisibleDocTabsForCurrentGroup()
            : __tmSortDocEntriesForTabs(state.taskTree || [], currentGroupId);
        const currentGroupDocTabOrder = __tmGetKanbanDocTabOrderForGroup(currentGroupId, currentGroupId);
        const pinnedIds = (() => {
            try {
                return typeof __tmGetDocPinnedIdsForGroup === 'function'
                    ? __tmGetDocPinnedIdsForGroup(currentGroupId).map((id) => String(id || '').trim()).filter(Boolean)
                    : [];
            } catch (e) {
                return [];
            }
        })();
        const visibleTabDocIds = visibleTabDocs.map(d => String(d?.id || '').trim()).filter(Boolean);
        const orderedVisibleFromGroup = Array.isArray(currentGroupDocTabOrder)
            ? currentGroupDocTabOrder.map((id) => String(id || '').trim()).filter(Boolean)
            : [];
        return Array.from(new Set([
            ...pinnedIds,
            ...orderedVisibleFromGroup,
            ...visibleTabDocIds,
        ]));
    }

    function __tmGetCustomBoardDocTabOrderIds(board, currentGroupId, docsInOrder) {
        const scope = __tmNormalizeCustomBoardScope(board?.scope);
        const groupIds = scope.mode === 'groups'
            ? scope.groupIds
            : (scope.mode === 'tabGroup'
                ? [scope.groupId]
                : (scope.mode === 'all' ? ['all'] : [currentGroupId]));
        const ordered = groupIds.flatMap((groupId) => {
            const ids = __tmGetKanbanDocTabOrderForGroup(String(groupId || '').trim(), currentGroupId);
            return Array.isArray(ids) ? ids : [];
        }).map((id) => String(id || '').trim()).filter(Boolean);
        return ordered.length ? Array.from(new Set(ordered)) : docsInOrder;
    }

    function __tmCreateCustomBoardDocGroupComparator(board, currentGroupId, docsInOrder, docOrderById) {
        const boardDocOrderIds = __tmGetCustomBoardDocTabOrderIds(board, currentGroupId, docsInOrder);
        const boardDocRank = new Map(boardDocOrderIds.map((id, index) => [id, index]));
        const compare = (aId, bId) => {
            const aKey = String(aId || '').trim();
            const bKey = String(bId || '').trim();
            const aTabOrder = boardDocRank.get(aKey);
            const bTabOrder = boardDocRank.get(bKey);
            if (Number.isFinite(aTabOrder) && Number.isFinite(bTabOrder) && aTabOrder !== bTabOrder) {
                return aTabOrder - bTabOrder;
            }
            if (Number.isFinite(aTabOrder) !== Number.isFinite(bTabOrder)) {
                return Number.isFinite(aTabOrder) ? -1 : 1;
            }
            const aDocOrder = docOrderById.get(aKey);
            const bDocOrder = docOrderById.get(bKey);
            if (Number.isFinite(aDocOrder) && Number.isFinite(bDocOrder) && aDocOrder !== bDocOrder) {
                return aDocOrder - bDocOrder;
            }
            if (Number.isFinite(aDocOrder) !== Number.isFinite(bDocOrder)) {
                return Number.isFinite(aDocOrder) ? -1 : 1;
            }
            return aKey.localeCompare(bKey);
        };
        return compare;
    }

    function __tmResolveKanbanTaskAlias(value) {
        const raw = String(value || '').trim();
        if (!raw) return '';
        try {
            const fromIdentity = String(globalThis.__tmTaskIdentity?.resolve?.(raw) || '').trim();
            if (fromIdentity) return fromIdentity;
        } catch (e) {}
        try {
            const fromOptimistic = typeof __tmResolveOptimisticTaskId === 'function'
                ? String(__tmResolveOptimisticTaskId(raw) || '').trim()
                : '';
            if (fromOptimistic) return fromOptimistic;
        } catch (e) {}
        return raw;
    }

    function __tmGetKanbanParentTaskId(task) {
        const id = String(task?.id || '').trim();
        const pid = String(task?.parentTaskId || task?.parent_task_id || '').trim();
        if (!pid || pid === id) return '';
        const resolvedId = __tmResolveKanbanTaskAlias(id);
        const resolvedPid = __tmResolveKanbanTaskAlias(pid);
        return resolvedPid && resolvedId && resolvedPid === resolvedId ? '' : pid;
    }

    // Only grouped roots produce document headings. Use the same partition
    // for rendering and preview verification, including deferred columns.
    function __tmSplitCustomBoardRoots(columnTasks, groupMode, childrenByParent = null) {
        let columnIds;
        const rootTasks = columnTasks.filter(task => {
            const parentId = __tmGetKanbanParentTaskId(task);
            if (!parentId) return true;
            columnIds ||= new Set(columnTasks.map(item => String(item?.id || '').trim()));
            if (!columnIds.has(parentId)) return true;
            if (childrenByParent) {
                if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
                childrenByParent.get(parentId).push(task);
            }
            return false;
        });
        const separateCompletedRootGroup = state.showCompletedTasks === true
            && SettingsStore.data.completedTasksInlineInGroups !== true;
        const { active, done } = separateCompletedRootGroup
            ? __tmSplitTasksByDoneState(rootTasks, { forceSeparateCompletedRootGroup: true })
            : { active: rootTasks, done: [] };
        const pinWithinCustomBoardGroups = !!SettingsStore.data.pinTasksWithinGroups && groupMode !== 'none';
        const pinnedRootTasks = [];
        const groupedRootTasks = pinWithinCustomBoardGroups ? active : [];
        if (!pinWithinCustomBoardGroups) active.forEach(task => {
            (__tmIsTaskPinned(task) ? pinnedRootTasks : groupedRootTasks).push(task);
        });
        return { groupedRootTasks, pinnedRootTasks, completedRootTasks: done, pinWithinCustomBoardGroups };
    }

    function __tmBuildRenderSceneKanbanBodyHtml(options = {}) {
        let titleStyleBatch = {};
        const opts = (options && typeof options === 'object') ? options : {};
        const bodyAnimClass = String(opts.bodyAnimClass || '');
        const columnPatch = opts.columnPatch || null;
        const customBoardColumns = Array.isArray(opts.customBoardColumns) ? opts.customBoardColumns : null;
        const isCustomBoard = customBoardColumns !== null;
        if (columnPatch) {
            columnPatch.resultColumnKeys = [];
            columnPatch.matchedTaskIds = new Set();
        }

        const __tmRenderKanbanBodyHtml = () => {
            const isGloballyLocked = GlobalLock.isLocked();
            const activeDocId = String(state.activeDocId || '').trim();
            const currentGroupId = String(SettingsStore.data.currentGroupId || 'all').trim() || 'all';
            const activeDocTabCustomGroupDocIds = (typeof __tmGetActiveDocTabCustomGroupDocIdSet === 'function')
                ? __tmGetActiveDocTabCustomGroupDocIdSet(activeDocId, {
                    currentGroupId,
                    docs: state.taskTree || []
                })
                : null;
            const isDocTabCustomGroupActive = activeDocTabCustomGroupDocIds instanceof Set && activeDocTabCustomGroupDocIds.size > 0;
            const isAllTabsView = isCustomBoard || !(activeDocId && activeDocId !== 'all') || isDocTabCustomGroupActive;
            const isCompact = !!SettingsStore.data.kanbanCompactMode;
            const baseKanbanW0 = Number(SettingsStore.data.kanbanColumnWidth);
            const baseKanbanW = Number.isFinite(baseKanbanW0) ? Math.max(220, Math.min(520, Math.round(baseKanbanW0))) : 320;
            const kanbanColW = isCompact ? Math.max(220, baseKanbanW - 40) : baseKanbanW;
            const kanbanFillColumns = !!SettingsStore.data.kanbanFillColumns;
            const kanbanAppearance = SettingsStore.data.kanbanAppearance === 'classic' ? 'classic' : 'lanes';
            const laneStrength = Number(SettingsStore.data.kanbanLaneColorStrength);
            const laneStrengthStyle = kanbanAppearance === 'lanes'
                ? ` style="--tm-kanban-lane-strength:${Number.isFinite(laneStrength) ? Math.max(6, Math.min(30, laneStrength)) : 15}%;"` : '';
            const kanbanCardFields = new Set(__tmGetTaskCardFieldList('kanban'));
            const keepCompletedStatusChip = __tmTaskCardAlwaysShowFieldEnabled('status');
            const kanbanCollapsedColumnKeys = __tmKanbanGetCollapsedColumnSet();
            const useKanbanCustomCardGesture = (typeof __tmIsMobileDevice === 'function' ? __tmIsMobileDevice() : __tmIsRuntimeMobileClient());
            const boardMode = __tmGetKanbanBoardMode();
            const headingMode = boardMode === 'heading';
            const groupByHeadingName = !isCustomBoard && isAllTabsView && state.groupByDocName && state.groupByHeadingName;
            const headingNameColumns = headingMode && groupByHeadingName;
            const timeBoardMode = boardMode === 'time';
            const quadrantBoardMode = boardMode === 'quadrant';
            const showColumnProgress = !isCustomBoard && kanbanAppearance === 'lanes' && headingMode;
            const completedTasksInlineInGroups = SettingsStore.data.completedTasksInlineInGroups === true;
            const kanbanShowDoneColumn = SettingsStore.data.kanbanShowDoneColumn === true;
            const showDoneCol = (headingMode || timeBoardMode) && !!state.showCompletedTasks && !completedTasksInlineInGroups && kanbanShowDoneColumn;
            const kanbanUseCompletedTailGroups = !!state.showCompletedTasks && !showDoneCol && !completedTasksInlineInGroups;
            const statusOptionsRaw = Array.isArray(SettingsStore.data.customStatusOptions) ? SettingsStore.data.customStatusOptions : [];
            const statusOptions = __tmGetStatusOptions(statusOptionsRaw)
                .map(o => ({ id: String(o?.id || '').trim(), name: String(o?.name || '').trim(), color: String(o?.color || '').trim(), marker: o?.marker }))
                .filter(o => o.id);
            const defaultUndoneStatusId = __tmGetDefaultUndoneStatusId(statusOptions);
            const defaultUndoneOpt = statusOptions.find(o => o.id === defaultUndoneStatusId)
                || statusOptions[0]
                || { id: defaultUndoneStatusId || 'todo', name: '待办', color: '#757575' };
            const doneOpt = { id: '__done__', name: '已完成', color: '#9e9e9e', kind: 'status' };

            const docNameById = new Map();
            const docOrderById = __tmBuildKanbanDocOrderIndex();
            (Array.isArray(state.taskTree) ? state.taskTree : []).forEach(d => {
                const id = String(d?.id || '').trim();
                if (id) docNameById.set(id, String(d?.name || '').trim());
            });
            (Array.isArray(state.allDocuments) ? state.allDocuments : []).forEach(d => {
                const id = String(d?.id || '').trim();
                if (id && !docNameById.has(id)) docNameById.set(id, String(d?.name || '').trim());
            });

            const filteredRaw = Array.isArray(state.filteredTasks) ? state.filteredTasks : [];
            const taskStoreRevision = Number(globalThis.__tmTaskStore?.revision?.() || 0) || 0;
            const flatTaskMap = (state.flatTasks && typeof state.flatTasks === 'object') ? state.flatTasks : {};
            const kanbanIndexCache = state.__tmKanbanRenderIndexCache;
            const canReuseKanbanIndex = kanbanIndexCache
                && kanbanIndexCache.filteredRaw === filteredRaw
                && kanbanIndexCache.flatTaskMap === flatTaskMap
                && kanbanIndexCache.revision === taskStoreRevision;
            const kanbanProjectedTaskById = canReuseKanbanIndex
                ? kanbanIndexCache.projectedById
                : new Map();
            const resolveKanbanProjectedTask = (taskOrId) => {
                const fallback = (taskOrId && typeof taskOrId === 'object') ? taskOrId : null;
                const tid = String(fallback?.id || taskOrId || '').trim();
                if (!tid) return fallback;
                if (kanbanProjectedTaskById.has(tid)) return kanbanProjectedTaskById.get(tid) || fallback;
                let projected = null;
                try {
                    // Queue-owned optimistic edits may not update the flat mirror yet.
                    projected = globalThis.__tmTaskStore?.getProjected?.(tid);
                    // A nested snapshot may be the only record for a child, but it
                    // must not bring an optimistically deleted child back to life.
                    if (!projected && fallback && globalThis.__tmTaskStore?.projectRead?.(fallback, { reuseIfUnchanged: true }) === null) return null;
                    projected ||= globalThis.__tmTaskBoundary?.getTask?.(tid, {
                        includePending: true,
                        preferPending: true,
                    }) || null;
                } catch (e) {}
                const resolved = projected && typeof projected === 'object'
                    ? { ...(fallback || {}), ...projected }
                    : fallback;
                kanbanProjectedTaskById.set(tid, resolved || null);
                return resolved;
            };
            const filteredRawTaskById = canReuseKanbanIndex
                ? kanbanIndexCache.filteredRawTaskById
                : new Map();
            const sameParentFields = (a, b) => a === b || (a?.parentTaskId === b?.parentTaskId && a?.parent_task_id === b?.parent_task_id);
            let hasViewOnlyRelations = false;
            if (!canReuseKanbanIndex) {
                filteredRaw.forEach((task) => {
                    const id = String(task?.id || '').trim();
                    if (!id) return;
                    filteredRawTaskById.set(id, task);
                    const flat = flatTaskMap[id];
                    if (flat?.id !== id || !sameParentFields(flat, task)) hasViewOnlyRelations = true;
                });
            }
            const resolveAlias = __tmResolveKanbanTaskAlias;
            const getKanbanParentTaskId = __tmGetKanbanParentTaskId;
            const getRawKanbanTaskById = (taskId) => {
                const tid = String(taskId || '').trim();
                if (!tid) return null;
                return resolveKanbanProjectedTask(filteredRawTaskById.get(tid) || flatTaskMap[tid] || tid) || null;
            };
            const kanbanChildrenByParentId = canReuseKanbanIndex
                ? kanbanIndexCache.childrenByParentId
                : new Map();
            // Keep only parent -> child IDs across different filters. Resolve nested
            // children and full task records when the parent is actually requested.
            const matchesProjection = globalThis.__tmTaskStore?.createProjectedFieldMatcher?.();
            const reuseRelations = canReuseKanbanIndex || (!hasViewOnlyRelations && kanbanIndexCache?.shareableRelations
                && kanbanIndexCache.flatTaskMap === flatTaskMap && kanbanIndexCache.revision === taskStoreRevision);
            const childIds = reuseRelations ? kanbanIndexCache.childIds : new Map();
            if (!reuseRelations) {
                const parentFields = ['parentTaskId', 'parent_task_id'];
                const indexParent = (task) => {
                    const id = String(task?.id || '').trim();
                    if (!id) return;
                    const fallback = filteredRawTaskById.get(id) || task;
                    const row = sameParentFields(task, fallback) && matchesProjection?.(task, parentFields)
                        ? task : resolveKanbanProjectedTask(fallback);
                    const pid = String(row?.parentTaskId || row?.parent_task_id || '').trim();
                    if (!pid || pid === id) return;
                    if (!childIds.has(pid)) childIds.set(pid, []);
                    childIds.get(pid).push(id);
                };
                Object.values(flatTaskMap).forEach(indexParent);
                if (hasViewOnlyRelations) filteredRawTaskById.forEach((task, id) => {
                    if (flatTaskMap[id]?.id !== id) indexParent(task);
                });
            }
            if (!canReuseKanbanIndex) {
                state.__tmKanbanRenderIndexCache = {
                    revision: taskStoreRevision,
                    filteredRaw,
                    flatTaskMap,
                    projectedById: kanbanProjectedTaskById,
                    filteredRawTaskById,
                    childIds,
                    shareableRelations: !hasViewOnlyRelations,
                    childrenByParentId: kanbanChildrenByParentId,
                };
            }
            const getKanbanChildTasksByParentId = (parentId) => {
                const pid = String(parentId || '').trim();
                if (!pid) return [];
                if (kanbanChildrenByParentId.has(pid)) return kanbanChildrenByParentId.get(pid);
                const parent = getRawKanbanTaskById(pid);
                const nested = Array.isArray(parent?.children) ? parent.children : [];
                const ids = childIds.get(pid);
                if (!nested.length && !ids) return [];
                kanbanChildrenByParentId.set(pid, []);
                const resolvedParent = resolveAlias(pid);
                const seen = new Set();
                const pushKanbanChildForParent = (child) => {
                    const id = String(child?.id || child || '').trim();
                    if (!id || seen.has(id)) return;
                    const projectedChild = resolveKanbanProjectedTask(filteredRawTaskById.get(id) || flatTaskMap[id] || child);
                    if (!projectedChild?.id || resolveAlias(projectedChild.id) === resolvedParent) return;
                    // A pending move takes precedence over the previous parent's nested snapshot.
                    const current = String(projectedChild.parentTaskId || projectedChild.parent_task_id || '').trim();
                    if (current && current !== pid && resolveAlias(current) !== resolvedParent) return;
                    seen.add(id);
                    kanbanChildrenByParentId.get(pid).push(projectedChild);
                };
                nested.forEach(pushKanbanChildForParent);
                ids?.forEach(pushKanbanChildForParent);
                return kanbanChildrenByParentId.get(pid);
            };
            const isKanbanTaskCompleted = (task) => {
                try {
                    const checker = globalThis.__tmTaskProjectionEngine?.isTaskCompleted;
                    if (typeof checker === 'function') return checker(task) === true;
                } catch (e) {}
                try {
                    if (typeof __tmIsTaskDoneEffective === 'function') return __tmIsTaskDoneEffective(task) === true;
                } catch (e) {}
                return task?.done === true;
            };
            const isHiddenKanbanCompletedDescendant = (task) => {
                const tid = String(task?.id || '').trim();
                const parentId0 = getKanbanParentTaskId(task);
                if (!tid || !parentId0) return false;
                const chain = [task];
                const seen = new Set([tid]);
                let parentId = parentId0;
                while (parentId && !seen.has(parentId)) {
                    seen.add(parentId);
                    const parent = getRawKanbanTaskById(parentId);
                    if (!parent) break;
                    chain.push(parent);
                    parentId = getKanbanParentTaskId(parent);
                }
                if (chain.length < 2) return false;
                chain.reverse();
                let inheritedHideCompleted = false;
                for (let i = 0; i < chain.length - 1; i++) {
                    const parent = chain[i];
                    const child = chain[i + 1];
                    const hideCompletedDescendants = __tmResolveHideCompletedDescendantsFlag(parent, inheritedHideCompleted);
                    if (hideCompletedDescendants && isKanbanTaskCompleted(child)) return true;
                    inheritedHideCompleted = hideCompletedDescendants;
                }
                return false;
            };
            const kanbanKeepSubtasksAttached = SettingsStore.data.kanbanPreventSubtaskSeparation === true;
            const hasKanbanSearchKeyword = !!String(state.searchKeyword || '').trim();
            const isKanbanTaskVisibleByCompletion = (task) => {
                try {
                    const checker = globalThis.__tmTaskProjectionEngine?.isKanbanTaskVisibleByCompletion;
                    if (typeof checker === 'function') return checker(task, state.showCompletedTasks);
                } catch (e) {}
                return !!task && (state.showCompletedTasks === true
                    || (!isKanbanTaskCompleted(task) && !__tmIsTaskCanceled(task)));
            };
            // Combination columns already own their membership. They need the
            // shared child index above, not a second ordinary board projection.
            const filteredBase = isCustomBoard ? [] : filteredRaw.map((task) => resolveKanbanProjectedTask(task) || task).filter((task) => {
                if (!task || typeof task !== 'object') return false;
                if (!isKanbanTaskVisibleByCompletion(task)) return false;
                return !isHiddenKanbanCompletedDescendant(task);
            });
            let filtered = filteredBase;
            if (kanbanKeepSubtasksAttached) {
                const filteredById = new Map();
                filteredBase.forEach((task) => {
                    const id = String(task?.id || '').trim();
                    if (id) filteredById.set(id, task);
                });
                const respectSequenceProjection = !!SettingsStore.data.whiteboardSequenceMode;
                let hasInjectedAttachedTask = false;
                const shouldInjectAttachedTask = (task) => {
                    if (!task || typeof task !== 'object') return false;
                    const taskId = String(task?.id || '').trim();
                    if (respectSequenceProjection && !filteredRawTaskById.has(taskId)) return false;
                    if (!isKanbanTaskVisibleByCompletion(task)) return false;
                    if (isHiddenKanbanCompletedDescendant(task)) return false;
                    const docId = String(task?.root_id || task?.docId || '').trim();
                    if (isDocTabCustomGroupActive && docId && !activeDocTabCustomGroupDocIds.has(docId)) return false;
                    if (!isAllTabsView && activeDocId && docId && docId !== activeDocId) return false;
                    return true;
                };
                const injectAttachedTask = (task) => {
                    const id = String(task?.id || '').trim();
                    if (!id || filteredById.has(id)) return false;
                    if (!shouldInjectAttachedTask(task)) return false;
                    filteredById.set(id, task);
                    hasInjectedAttachedTask = true;
                    return true;
                };
                if (hasKanbanSearchKeyword) {
                    let ancestorFrontier = filteredBase.slice();
                    const visitedAncestorIds = new Set(filteredBase.map((task) => String(task?.id || '').trim()).filter(Boolean));
                    for (let depth = 0; depth < 8 && ancestorFrontier.length > 0; depth++) {
                        const nextFrontier = [];
                        ancestorFrontier.forEach((task) => {
                            const parentId = getKanbanParentTaskId(task);
                            if (!parentId || visitedAncestorIds.has(parentId)) return;
                            if (respectSequenceProjection && !filteredRawTaskById.has(parentId)) return;
                            visitedAncestorIds.add(parentId);
                            const parent = getRawKanbanTaskById(parentId);
                            if (!parent) return;
                            injectAttachedTask(parent);
                            nextFrontier.push(parent);
                        });
                        ancestorFrontier = nextFrontier;
                    }
                } else {
                    let descendantFrontier = filteredBase
                        .map((task) => String(task?.id || '').trim())
                        .filter(Boolean);
                    const visitedDescendantParentIds = new Set(descendantFrontier);
                    for (let depth = 0; depth < 8 && descendantFrontier.length > 0; depth++) {
                        const nextFrontier = [];
                        descendantFrontier.forEach((parentId) => {
                            getKanbanChildTasksByParentId(parentId).forEach((child) => {
                                const childId = String(child?.id || '').trim();
                                if (!childId) return;
                                if (respectSequenceProjection && !filteredRawTaskById.has(childId)) return;
                                injectAttachedTask(child);
                                if (!visitedDescendantParentIds.has(childId)) {
                                    visitedDescendantParentIds.add(childId);
                                    nextFrontier.push(childId);
                                }
                            });
                        });
                        descendantFrontier = nextFrontier;
                    }
                }
                if (hasInjectedAttachedTask) {
                    filtered = Array.from(filteredById.values());
                }
            }
            const indexById = new Map();
            const filteredTaskById = new Map();
            filtered.forEach((task, index) => {
                const id = String(task?.id || '').trim();
                if (!id) return;
                indexById.set(id, index);
                filteredTaskById.set(id, task);
            });
            const columnPatchTaskIds = columnPatch ? new Set(columnPatch.taskIds) : null;
            if (columnPatchTaskIds) {
                // Closing or reopening a root can move descendants between several columns.
                const frontier = Array.from(columnPatchTaskIds);
                for (let i = 0; i < frontier.length; i++) {
                    getKanbanChildTasksByParentId(frontier[i]).forEach((child) => {
                        const id = String(child?.id || '').trim();
                        if (!id || columnPatchTaskIds.has(id)) return;
                        columnPatchTaskIds.add(id);
                        frontier.push(id);
                    });
                }
            }
            const ownsCompletedKanbanTree = (task) => __tmIsTaskDoneForTailGroup(task)
                && (showDoneCol || kanbanUseCompletedTailGroups
                    || (!headingMode && !timeBoardMode && !quadrantBoardMode
                        && __tmDoesStatusIdResolveToDone(__tmResolveTaskStatusId(task, statusOptions), statusOptions)));
            const kanbanColumnTaskById = new Map();
            const getKanbanColumnTask = (task) => {
                if (!task || !(task.parentTaskId || task.parent_task_id)) return task;
                const id = String(task.id || '').trim();
                if (id && kanbanColumnTaskById.has(id)) return kanbanColumnTaskById.get(id);
                let current = task;
                let columnTask = task;
                const seen = new Set([id].filter(Boolean));
                while (current) {
                    const pid = getKanbanParentTaskId(current);
                    if (!pid || seen.has(pid)) break;
                    const parent = filteredTaskById.get(pid);
                    if (!parent) break;
                    // Completed roots own their visible subtree, as in the list's completed group.
                    if (kanbanKeepSubtasksAttached || ownsCompletedKanbanTree(parent)) columnTask = parent;
                    current = parent;
                    seen.add(pid);
                }
                if (id) kanbanColumnTaskById.set(id, columnTask);
                return columnTask;
            };
            const colsStatus = (() => {
                const out = [];
                const seen = new Set();
                const push = (col) => {
                    const id = String(col?.id || '').trim();
                    if (!id || seen.has(id)) return;
                    seen.add(id);
                    out.push(col);
                };
                statusOptions.forEach((opt) => {
                    push(opt);
                });
                if (!headingMode) {
                    filtered.forEach((task) => {
                        const columnTask = getKanbanColumnTask(task);
                        const statusId = __tmResolveTaskStatusId(columnTask, statusOptions);
                        if (!statusId || seen.has(statusId)) return;
                        const display = __tmResolveTaskStatusDisplayOption(columnTask, statusOptions, {
                            fallbackColor: isKanbanTaskCompleted(columnTask) ? '#9e9e9e' : '#757575',
                            fallbackName: isKanbanTaskCompleted(columnTask) ? __tmT("quickbar.done") : __tmT("homepage.toDo"),
                        });
                        push({
                            id: statusId,
                            name: String(display?.name || statusId).trim() || statusId,
                            color: String(display?.color || (isKanbanTaskCompleted(columnTask) ? '#9e9e9e' : '#757575')).trim() || (isKanbanTaskCompleted(columnTask) ? '#9e9e9e' : '#757575'),
                            kind: 'status',
                        });
                    });
                }
                if (showDoneCol) push(doneOpt);
                return out;
            })();
            const directChildStatsMemo = new Map();
            const getDirectChildStats = (task) => {
                const id = String(task?.id || '').trim();
                if (id && directChildStatsMemo.has(id)) return directChildStatsMemo.get(id);
                const allChildren = id ? getKanbanChildTasksByParentId(id) : (Array.isArray(task?.children) ? task.children : []);
                const stats = {
                    total: allChildren.length,
                    completed: allChildren.reduce((sum, child) => sum + ((isKanbanTaskCompleted(child)
                        || (typeof __tmIsTaskCanceled === 'function' && __tmIsTaskCanceled(child))) ? 1 : 0), 0),
                };
                stats.remaining = Math.max(0, stats.total - stats.completed);
                if (id) directChildStatsMemo.set(id, stats);
                return stats;
            };
            const ruleForKanban = __tmGetCurrentRule();
            const allowDocFlowForKanban = __tmRuleUsesDocFlowSort(ruleForKanban);
            const hasExplicitRuleSortForKanban = __tmRuleHasExplicitSort(ruleForKanban);
            const useRuleSortForKanbanItems = hasExplicitRuleSortForKanban && !allowDocFlowForKanban;
            const ruleSortRuntimeForKanban = {
                fieldInfoCache: new Map(),
                valueMemo: new WeakMap(),
                timeSortMemo: new Map(),
            };
            const sortKanbanItemsByCurrentRule = (items, fallbackCompare = null) => {
                const list = Array.isArray(items) ? items : [];
                if (list.length <= 1) return list;
                if (useRuleSortForKanbanItems) {
                    const sorted = RuleManager.applyRuleSort(list, ruleForKanban, ruleSortRuntimeForKanban);
                    list.splice(0, list.length, ...sorted);
                    return list;
                }
                if (typeof fallbackCompare === 'function') list.sort(fallbackCompare);
                return list;
            };
            const kanbanQuadrantGrouping = !!state.quadrantEnabled && !quadrantBoardMode;
            const isUngroupForKanban = !state.groupByDocName && !state.groupByTaskName && !state.groupByTime && !kanbanQuadrantGrouping;
            const needDocFlowForKanban = allowDocFlowForKanban && (!!state.groupByDocName || isUngroupForKanban || !!state.groupByTaskName || !!state.groupByTime || kanbanQuadrantGrouping);
            const escSq = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const kanbanDetailTaskId = String(state.kanbanDetailTaskId || '').trim();
            const kanbanDetailTask = kanbanDetailTaskId
                ? (
                    globalThis.__tmTaskBoundary?.getTask?.(kanbanDetailTaskId) || null
                )
                : null;
            const kanbanDetailHtml = kanbanDetailTask && !columnPatch
                ? `
                    <aside class="tm-kanban-detail-float" id="tmKanbanDetailFloat">
                        <div class="tm-kanban-detail-float__body" id="tmKanbanDetailPanel">
                            ${typeof __tmShouldRenderTaskDetailNoteView === 'function' && __tmShouldRenderTaskDetailNoteView('kanban', kanbanDetailTask)
                                ? __tmBuildTaskDetailNoteViewInnerHtml(kanbanDetailTask, { embedded: true, floating: true })
                                : __tmBuildTaskDetailInnerHtml(kanbanDetailTask, { embedded: true, floating: true })}
                        </div>
                    </aside>
                `
                : '';
            const isDark = __tmIsDarkMode();
            const { getTimeGroup, getTimeGroupLabelColor, quadrantRules, quadrantOrder, quadrantColorMap, resolveQuadrantRule } = __tmCreateTaskCardGroupingContext(isDark);
            const buildTimeBoardCreateDate = (groupInfo) => {
                const days = Number(groupInfo?.sortValue);
                if (!Number.isInteger(days) || days < 0 || days > 15) return '';
                const target = new Date();
                target.setHours(12, 0, 0, 0);
                target.setDate(target.getDate() + days);
                return __tmNormalizeDateOnly(target);
            };
            const getTimeBoardGroup = (task) => getTimeGroup(getKanbanColumnTask(task));
            const buildTimeBoardCols = () => {
                const groups = new Map();
                filtered.forEach((task) => {
                    if (showDoneCol && __tmIsTaskDoneForTailGroup(getKanbanColumnTask(task))) return;
                    const info = getTimeBoardGroup(task);
                    const key = String(info?.key || 'pending').trim() || 'pending';
                    if (!groups.has(key)) {
                        groups.set(key, {
                            id: key,
                            name: String(info?.label || '').trim() || __tmT("task.unscheduled"),
                            labelHtml: String(info?.labelHtml || '').trim(),
                            color: getTimeGroupLabelColor(info),
                            kind: 'time',
                            sortValue: Number(info?.sortValue),
                            createDate: buildTimeBoardCreateDate(info),
                        });
                    }
                });
                return Array.from(groups.values()).sort((a, b) => {
                    const av = Number(a?.sortValue);
                    const bv = Number(b?.sortValue);
                    return (Number.isFinite(av) ? av : Infinity) - (Number.isFinite(bv) ? bv : Infinity);
                });
            };
            const buildQuadrantBoardCols = () => {
                const fallbackNames = {
                    'urgent-important': __tmT("calendar.importantUrgent"),
                    'not-urgent-important': __tmT("calendar.importantNotUrgent"),
                    'urgent-not-important': __tmT("calendar.notImportantUrgent"),
                    'not-urgent-not-important': __tmT("calendar.notImportantNotUrgent"),
                };
                return quadrantOrder.map((id) => {
                    const rule = quadrantRules.find((item) => String(item?.id || '').trim() === id) || {};
                    return {
                        id,
                        name: globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', rule) || fallbackNames[id] || id,
                        color: quadrantColorMap[String(rule.color || '').trim()] || 'var(--tm-text-color)',
                        kind: 'quadrant',
                    };
                });
            };
            const docsInOrder = __tmGetKanbanOrderedDocTabIds(currentGroupId);
            const docRank = new Map(docsInOrder.map((id, idx) => [id, idx]));
            const compareDocGroupOrder = (aId, bId) => {
                const aKey = String(aId || '').trim();
                const bKey = String(bId || '').trim();
                const aTabOrder = docRank.get(aKey);
                const bTabOrder = docRank.get(bKey);
                if (Number.isFinite(aTabOrder) && Number.isFinite(bTabOrder) && aTabOrder !== bTabOrder) {
                    return aTabOrder - bTabOrder;
                }
                if (Number.isFinite(aTabOrder) !== Number.isFinite(bTabOrder)) {
                    return Number.isFinite(aTabOrder) ? -1 : 1;
                }
                const aDocOrder = docOrderById.get(aKey);
                const bDocOrder = docOrderById.get(bKey);
                if (Number.isFinite(aDocOrder) && Number.isFinite(bDocOrder) && aDocOrder !== bDocOrder) {
                    return aDocOrder - bDocOrder;
                }
                if (Number.isFinite(aDocOrder) !== Number.isFinite(bDocOrder)) {
                    return Number.isFinite(aDocOrder) ? -1 : 1;
                }
                return aKey.localeCompare(bKey);
            };

            const headingLevel = __tmNormalizeHeadingLevel(SettingsStore.data.taskHeadingLevel || 'h2');
            const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
            const noHeadingLabel = __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") });
            const tomatoFocusTaskId = SettingsStore.data.enableTomatoIntegration ? String(state.timerFocusTaskId || '').trim() : '';
            const tomatoFocusModeEnabled = tomatoFocusTaskId ? __tmIsTomatoFocusModeEnabled() : false;
            const tomatoFocusDescendantMemo = new Map();
            const hasTomatoFocusDescendant = (taskId) => {
                const id = String(taskId || '').trim();
                if (!id || !tomatoFocusTaskId) return false;
                if (tomatoFocusDescendantMemo.has(id)) return tomatoFocusDescendantMemo.get(id);
                const seen = new Set([id]);
                const stack = getKanbanChildTasksByParentId(id).slice();
                while (stack.length) {
                    const child = stack.pop();
                    const childId = String(child?.id || '').trim();
                    if (!childId || seen.has(childId)) continue;
                    if (childId === tomatoFocusTaskId) {
                        tomatoFocusDescendantMemo.set(id, true);
                        return true;
                    }
                    seen.add(childId);
                    getKanbanChildTasksByParentId(childId).forEach((nextChild) => stack.push(nextChild));
                }
                tomatoFocusDescendantMemo.set(id, false);
                return false;
            };
            const pickDocColor = (docId) => {
                const did = String(docId || '').trim();
                if (!did || did === '__unknown__') return '#757575';
                return __tmGetDocColorHex(did, isDark) || '#4f46e5';
            };
            const kanbanRenderMode = isCustomBoard ? 'comboBoard' : 'kanban';
            // Full shells always bind their progressive viewport after mounting. Partial
            // column renders must not cancel the job (or its queued scroll callbacks).
            const startFullKanbanWindow = !isCustomBoard && !columnPatch && opts.fullShell === true
                && state.viewMode === 'kanban' && state.filteredTasks?.length > (useKanbanCustomCardGesture ? __TM_KANBAN_PROGRESSIVE_BATCH_SIZE : 40);
            if (((isCustomBoard && state.__tmCustomBoardLoading !== true) || startFullKanbanWindow)
                && !__tmIsProgressiveViewRenderCurrent(state.__tmProgressiveViewRender, kanbanRenderMode)) {
                const job = __tmStartProgressiveViewRender(kanbanRenderMode);
                if (startFullKanbanWindow && job) __tmRestoreViewSwitchWindow(kanbanRenderMode, job);
            }
            const kanbanProgressiveJob = state.__tmProgressiveViewRender;
            const progressiveKanbanRender = !!kanbanProgressiveJob
                && String(kanbanProgressiveJob.mode || '').trim() === kanbanRenderMode
                && kanbanProgressiveJob.tasksRef === state.filteredTasks;
            const kanbanColsCacheKey = (progressiveKanbanRender || columnPatch) ? null : __tmBuildKanbanColsCacheKey({
                isAllTabsView,
                isCompact,
                kanbanColW,
                kanbanFillColumns,
                useKanbanCustomCardGesture,
                showCompletedTasks: !!state.showCompletedTasks,
                showDoneCol,
                kanbanUseCompletedTailGroups,
                boardMode,
                headingMode,
                currentGroupId,
                activeDocId,
                isDark,
                isGloballyLocked,
                groupByDocName: !!state.groupByDocName,
                groupByHeadingName,
                groupByTaskName: !!state.groupByTaskName,
                groupByTime: !!state.groupByTime,
                quadrantEnabled: !!state.quadrantEnabled,
                kanbanCardFields: Array.from(kanbanCardFields).join('|'),
                currentRuleId: String(ruleForKanban?.id || state.currentRule || '').trim(),
                currentRuleSort: Array.isArray(ruleForKanban?.sort)
                    ? ruleForKanban.sort.map((item) => `${String(item?.field || '').trim()}:${String(item?.order || 'asc').trim() || 'asc'}`).join('|')
                    : '',
                tomatoFocusTaskId,
                tomatoFocusModeEnabled,
            });
            if (progressiveKanbanRender) {
                kanbanProgressiveJob.columns = [];
            }
            const nextBatchSize = key => Math.max(Number(kanbanProgressiveJob.batchSize) || 10,
                kanbanProgressiveJob.scrolledColumns?.get(key)?.count || 0);
            const initialWindow = keys => __tmCreateKanbanInitialColumnWindow(kanbanColW, isCompact ? 50 : 56, keys, kanbanCollapsedColumnKeys);
            // A column outside the viewport can have tasks before its first batch is mounted.
            const initialColumnHtml = ({ html, hasMore }) => html || (progressiveKanbanRender && hasMore
                ? '<div class="tm-kanban-deferred" aria-hidden="true"></div>'
                : '');
            // Commit the visible prefix with the board. A tab selected during a read
            // may not be at its final scroll position yet (hidden empty columns).
            const initialLimit = (key, visible) => {
                if (!progressiveKanbanRender) return Number.POSITIVE_INFINITY;
                const mounted = Number(kanbanProgressiveJob.initialColumnLimits?.get?.(key)) || 0;
                if (!visible && (kanbanProgressiveJob.loadingBoardKey !== key || kanbanCollapsedColumnKeys.has(key))) return mounted;
                const saved = kanbanProgressiveJob.scrolledColumns?.get(key);
                if (saved) kanbanProgressiveJob.scrolledColumns.delete(key);
                const batch = Number(kanbanProgressiveJob.initialBatchSize ?? kanbanProgressiveJob.batchSize) || 10;
                return Math.max(mounted, batch, saved?.count || 0);
            };
            const renderKanbanBoardNavHtml = (items) => {
                const list = Array.isArray(items) ? items : [];
                if (list.length <= 1) return '';
                const buttons = list.map((item, index) => {
                    const label = String(item?.label || '').trim() || __tmT("calendar.board", { value1: index + 1 });
                    const title = String(item?.title || label).trim() || label;
                    const color = String(item?.color || '').trim();
                    const style = color ? ` style="--tm-kanban-board-nav-color:${esc(color)};"` : '';
                    return `<button type="button" class="tm-kanban-board-nav__item" data-tm-kanban-nav-index="${index}" data-tm-kanban-col-key="${esc(String(item?.key || ''))}" role="tab" aria-selected="false" title="${esc(title)}"${style} onclick="tmKanbanBoardNavJump(event, ${index})">${esc(label)}</button>`;
                }).join('');
                return `
                    <nav class="tm-kanban-board-nav" role="tablist" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.boardNavigation")}" onpointerdown="event.stopPropagation()" onclick="event.stopPropagation()">
                        <div class="tm-kanban-board-nav__inner">
                            <span class="tm-kanban-board-nav__indicator" aria-hidden="true"></span>
                            ${buttons}
                        </div>
                    </nav>
                `;
            };
            const headersOnly = state.__tmRenderBoardHeadersOnly === true && !columnPatch;
            // Keep one document action outside the column cache. Heading and time
            // boards can have no columns at all, while status columns keep their presets.
            const emptyDocAction = !isAllTabsView && !headersOnly && !filteredRaw.length ? __tmEmptyDocActionHtml() : '';
            if (columnPatch && emptyDocAction) return '';
            const renderKanbanShell = (colsHtml, navHtml) => `
                <div class="tm-body tm-body--kanban${bodyAnimClass}${isCompact ? ' tm-body--kanban-compact' : ''}${navHtml ? ' tm-body--kanban-has-board-nav' : ''}${emptyDocAction ? ' tm-body--kanban-empty-doc' : ''}" data-tm-board-group="${esc(currentGroupId)}" data-kanban-appearance="${kanbanAppearance}"${laneStrengthStyle} ondragover="tmKanbanAutoScroll(event)">
                    ${emptyDocAction && colsHtml ? emptyDocAction : ''}
                    ${navHtml}
                    <div class="tm-kanban tm-kanban--clean${isCompact ? ' tm-kanban--compact' : ''}${kanbanFillColumns ? ' tm-kanban--fill' : ''}">
                        ${colsHtml || (emptyDocAction ? `<div class="tm-kanban-empty">${__tmT("calendar.noTasks")}${emptyDocAction}</div>` : '')}
                    </div>
                    ${kanbanDetailHtml}
                </div>
            `;
            // Cached markup alone lacks the per-column membership required for verification.
            if (!headersOnly && !isCustomBoard && !columnPatch && !progressiveKanbanRender && !state.__tmBoardSnapshotPreview
                && __tmKanbanColsHtmlCache && __tmKanbanColsHtmlCache.key === kanbanColsCacheKey) {
                return renderKanbanShell(__tmKanbanColsHtmlCache.html, __tmKanbanColsHtmlCache.navHtml || '');
            }
            const cols = (() => {
                if (isCustomBoard) return [];
                if (quadrantBoardMode) return buildQuadrantBoardCols();
                if (timeBoardMode) {
                    const timeCols = buildTimeBoardCols();
                    return showDoneCol ? [...timeCols, doneOpt] : timeCols;
                }
                if (!headingMode) return colsStatus;
                if (isAllTabsView) {
                    const globalNewTaskDocId = SettingsStore.data.hideInboxFromAllTab === true && __tmIsInboxHiddenFromAllTab(SettingsStore.data.newTaskDocId)
                        ? '' : String(SettingsStore.data.newTaskDocId || '').trim();
                    const headingTasks = showDoneCol ? filtered.filter((task) => !__tmIsTaskDoneForTailGroup(getKanbanColumnTask(task))) : filtered;
                    if (headingNameColumns) {
                        const groups = __tmBuildDocHeadingNameBuckets(headingTasks.map(getKanbanColumnTask));
                        const columns = groups.map(({ key, label }) => ({ id: key, name: label, kind: 'heading-name', color: 'var(--tm-primary-color)' }));
                        return showDoneCol ? [...columns, doneOpt] : columns;
                    }
                    const docIdSet = new Set(headingTasks.map(t => String(t?.root_id || '').trim()).filter(Boolean));
                    const ordered = __tmMoveGlobalNewTaskDocFirst(
                        docsInOrder.filter((id) => docIdSet.has(id) || (globalNewTaskDocId && id === globalNewTaskDocId))
                    );
                    Array.from(docIdSet).forEach((id) => {
                        if (!ordered.includes(id)) ordered.push(id);
                    });
                    const headingCols = ordered.map((docId) => ({
                        id: docId,
                        name: docNameById.get(docId) || __tmT("task.unknownDocument"),
                        color: pickDocColor(docId),
                        kind: 'doc',
                        docId: docId,
                    }));
                    return showDoneCol ? [...headingCols, doneOpt] : headingCols;
                }
                const docId = activeDocId;

                // 获取当前文档的任务
                const docTasks = filtered.filter(t => {
                    if (String(t?.root_id || '').trim() !== docId) return false;
                    if (showDoneCol && __tmIsTaskDoneForTailGroup(getKanbanColumnTask(t))) return false;
                    return true;
                });

                const headingLevel = __tmNormalizeHeadingLevel(SettingsStore.data.taskHeadingLevel || 'h2');
                const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
                const noHeadingLabel = __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") });
                const hasNoHeadingTasks = docTasks.some((task) => {
                    const bucket = __tmGetDocHeadingBucket(task, noHeadingLabel);
                    return String(bucket?.label || '').trim() === noHeadingLabel || String(bucket?.id || '').trim() === '__none__';
                });

                // 同清单/表格：标题列只由任务产生。开启“有任务的标题分组始终显示”时，
                // 再保留任务索引中仍有、但被筛选或已完成显示开关暂时隐藏的标题分组。
                // 文档里没有任何任务的原始标题不生成空列。
                const alwaysVisibleDocHeadingTasks = __tmGetAlwaysVisibleTaskDocHeadingTasks(docId);

                // 构建 grouped：按标题分组任务
                const grouped = new Map();
                docTasks.forEach((task) => {
                    const b = __tmGetDocHeadingBucket(task, noHeadingLabel);
                    if (!grouped.has(b.key)) grouped.set(b.key, { label: b.label, id: b.id, items: [] });
                    grouped.get(b.key).items.push(task);
                });
                alwaysVisibleDocHeadingTasks.forEach((task) => {
                    const b = __tmGetDocHeadingBucket(task, noHeadingLabel);
                    if (!b?.key || grouped.has(b.key)) return;
                    grouped.set(b.key, { label: b.label, id: b.id, items: [] });
                });

                // 使用动态 buckets 获取正确的标题顺序（与表格视图一致）
                const sortedDocTasks = docTasks.concat(alwaysVisibleDocHeadingTasks);
                const buckets = __tmBuildDocHeadingBuckets(sortedDocTasks, noHeadingLabel);

                // 构建最终的列：只保留有任务（或按设置始终显示）的标题分组
                const cols0 = [];
                const usedKeys = new Set();

                // 第一批：有任务（或按设置保留）的标题（按动态 buckets 顺序）
                buckets.forEach((b, bucketIndex) => {
                    const group = grouped.get(b.key);
                    if (group) {
                        const bucketKey = String(b?.key || '').trim() || `label:${String(b?.label || '').trim() || noHeadingLabel}`;
                        cols0.push({
                            bucketKey,
                            headingId: String(b?.id || '').trim(),
                            name: String(b?.label || '').trim() || __tmT("homepage.untitledHeading"),
                            color: pickDocColor(docId),
                            kind: 'heading',
                            docId,
                            hasItems: group.items.length > 0,
                            orderIdx: bucketKey === `label:${noHeadingLabel}` ? -1 : bucketIndex,
                        });
                        usedKeys.add(b.key);
                    }
                });

                // 第二批：有任务但不在动态 buckets 中的（添加额外分组）
                let extraOrderIndex = 0;
                Array.from(grouped.keys()).forEach(key => {
                    if (!usedKeys.has(key) && (grouped.get(key)?.items?.length > 0)) {
                        cols0.push({
                            bucketKey: String(key || '').trim() || `label:${noHeadingLabel}`,
                            headingId: String(grouped.get(key)?.id || '').trim(),
                            name: String(grouped.get(key)?.label || '').trim() || __tmT("homepage.untitledHeading"),
                            color: pickDocColor(docId),
                            kind: 'heading',
                            docId,
                            hasItems: true,
                            orderIdx: key === `label:${noHeadingLabel}` ? -1 : buckets.length + extraOrderIndex,
                        });
                    }
                    extraOrderIndex += 1;
                });

                // buckets 已按任务标题级别中的原始顺序排序（与清单/表格一致）；
                // 不依赖异步缓存的原始标题列表，避免切换标题级别或缓存未就绪时顺序错乱。
                cols0.sort((a, b) => {
                    const aIsNone = String(a?.name || '').trim() === noHeadingLabel;
                    const bIsNone = String(b?.name || '').trim() === noHeadingLabel;
                    if (aIsNone !== bIsNone) return aIsNone ? -1 : 1;
                    const ai = Number(a?.orderIdx);
                    const bi = Number(b?.orderIdx);
                    return (Number.isFinite(ai) ? ai : 0) - (Number.isFinite(bi) ? bi : 0);
                });

                // 只有存在未归属标题的任务时才显示"无标题"列
                const noneCol = cols0.find(c => c.name === noHeadingLabel);
                if (hasNoHeadingTasks && !noneCol) {
                    cols0.unshift({
                        bucketKey: `label:${noHeadingLabel}`,
                        headingId: '__none__',
                        name: noHeadingLabel,
                        color: pickDocColor(docId),
                        kind: 'heading',
                        docId,
                        hasItems: false,
                        orderIdx: -1
                    });
                }

                const headingCols = cols0.map(c => ({
                    id: c.bucketKey,
                    headingId: c.headingId,
                    name: c.name,
                    color: c.color,
                    kind: c.kind,
                    docId: c.docId,
                }));
                return showDoneCol ? [...headingCols, doneOpt] : headingCols;
            })();

            const getColumnInfo = c => {
                const isDoneCol = String(c?.id || '').trim() === '__done__';
                const kind = isDoneCol
                    ? 'status'
                    : (quadrantBoardMode ? 'quadrant' : (timeBoardMode ? 'time' : (headingMode ? (String(c?.kind || '').trim() || (isAllTabsView ? 'doc' : 'heading')) : 'status')));
                if (kind === 'heading-name') return { kind, columnKey: c.id };
                const columnKey = isDoneCol
                    ? `done:${boardMode || 'status'}`
                    : (quadrantBoardMode
                        ? `quadrant:${String(c?.id || '').trim()}`
                        : (timeBoardMode
                            ? `time:${String(c?.id || '').trim()}`
                            : (headingMode
                                ? (kind === 'doc'
                                    ? `doc:${String(c?.id || '').trim()}`
                                    : `heading:${String(c?.docId || '').trim()}:${String(c?.headingId || '__none__').trim() || '__none__'}`)
                                : `status:${String(c?.id || '').trim()}`)));
                return { kind, columnKey };
            };
            const loadingLabel = `<div class="tm-kanban-empty" role="status">${__tmT('task.loading')}</div>`;
            if (headersOnly) {
                // Before the document read, only titles and navigation are known.
                // Leave counts, progress and task actions to the populated render.
                const saved = headingMode && !isCustomBoard ? state.__tmViewSwitchWindows?.get('kanban') : null;
                const tabs = saved?.headingTabs?.length && saved.headingScope === __tmGetViewRenderWindowContextKey('kanban')
                    ? saved.headingTabs
                    : (isCustomBoard ? customBoardColumns : cols).map(c => ({
                        key: isCustomBoard ? `custom:${c.id}` : getColumnInfo(c).columnKey,
                        label: c.name, color: c.color,
                    }));
                const nav = renderKanbanBoardNavHtml(tabs);
                const columns = tabs.map(item => `
                    <div class="tm-kanban-col" data-col-key="${esc(item.key)}" style="--tm-kanban-lane-color:${esc(item.color || 'var(--tm-primary-color)')};">
                        <div class="tm-kanban-col-header"><div class="tm-kanban-col-title">
                            <span class="tm-kanban-col-title-text">${esc(item.label)}</span>
                        </div></div>
                        <div class="tm-kanban-col-body">${loadingLabel}</div>
                    </div>`).join('');
                return `<div class="tm-body tm-body--kanban${isCustomBoard ? ' tm-body--custom-board tm-body--custom-board-loading' : ''}${nav ? ' tm-body--kanban-has-board-nav' : ''}" data-tm-board-loading aria-busy="true" data-tm-board-group="${esc(currentGroupId)}" data-kanban-appearance="${kanbanAppearance}"${laneStrengthStyle}>
                    ${nav}<div class="tm-kanban tm-kanban--clean${isCompact ? ' tm-kanban--compact' : ''}">${columns || loadingLabel}</div>
                </div>`;
            }

            const tasksByStatus = new Map(cols.map(c => [String(c?.id || '').trim(), []]));
            const getColumnMembershipKey = (task) => {
                const columnTask = getKanbanColumnTask(task);
                const columnTaskDone = __tmIsTaskDoneForTailGroup(columnTask);
                if (showDoneCol && columnTaskDone) return '__done__';
                if (quadrantBoardMode) {
                    const ruleId = String(resolveQuadrantRule(columnTask)?.id || '').trim();
                    return quadrantOrder.includes(ruleId) ? ruleId : '';
                }
                if (timeBoardMode) return String(getTimeBoardGroup(task)?.key || 'pending').trim() || 'pending';
                if (!headingMode) return __tmResolveTaskStatusId(columnTask, statusOptions);
                if (headingNameColumns) return __tmGetHeadingNameKey(columnTask);
                if (isAllTabsView) return String(columnTask?.root_id || '').trim() || '__unknown__';
                if (String(columnTask?.root_id || '').trim() !== activeDocId) return '';
                return __tmGetDocHeadingBucket(columnTask, noHeadingLabel).key;
            };
            // A preview can lose tasks before their cards are mounted. Preserve the
            // renderer's actual membership (including attached children) until verification.
            const preview = !isCustomBoard && !columnPatch && state.__tmBoardSnapshotPreview;
            const previewColumns = preview ? new Map() : null;
            if (preview) preview.kanban = { flat: flatTaskMap, filtered: filteredRaw, columns: previewColumns };
            const progressByColumn = new Map();
            if (showColumnProgress) {
                // Progress includes hidden history. With no done lane we only need
                // the counter fields and, on a document tab, its heading bucket.
                const progressFields = ['id', 'root_id', 'docId', 'done', 'taskMarker', 'task_marker', 'marker',
                    'completionTime', 'completion_time', 'custom-completion-time'];
                if (!isAllTabsView) progressFields.push('h2', 'h2Id', 'h2Rank', 'h2Path', 'h2Sort', 'h2Created');
                const progressTaskById = new Map();
                const progressDocs = isAllTabsView && !headingNameColumns && !showDoneCol ? new Set(cols.map(c => String(c.id))) : null;
                const docFields = ['root_id', 'docId'];
                const progressTasks = headingNameColumns ? filtered : __tmCollectHomepageTasks();
                progressTasks.forEach(raw => {
                    const cached = kanbanProjectedTaskById.get(String(raw?.id || '').trim());
                    // Hidden columns need no counters. A pending move can still
                    // contribute to a visible document, so verify placement first.
                    if (progressDocs && !cached && !progressDocs.has(String(raw?.root_id || raw?.docId || '').trim())
                        && matchesProjection?.(raw, docFields)) return;
                    const task = cached || (!headingNameColumns && !showDoneCol && matchesProjection?.(raw, progressFields)
                        ? raw : resolveKanbanProjectedTask(raw) || raw);
                    const id = String(task?.id || '').trim();
                    if (id) progressTaskById.set(id, task);
                });
                progressTaskById.forEach(task => {
                    const key = headingNameColumns ? __tmGetHeadingNameKey(getKanbanColumnTask(task))
                        : isAllTabsView ? String(task.root_id || task.docId || '').trim()
                        : __tmGetDocHeadingBucket(task, noHeadingLabel).key;
                    if (!key) return;
                    const progress = progressByColumn.get(key) || __tmCreateProjectTaskStats();
                    __tmAddProjectTaskToStats(progress, task);
                    if (previewColumns) (progress.snapshotTasks ||= []).push(task);
                    progressByColumn.set(key, progress);
                    if (showDoneCol && isKanbanTaskCompleted(task)) {
                        const doneProgress = progressByColumn.get('__done__') || __tmCreateProjectTaskStats();
                        __tmAddProjectTaskToStats(doneProgress, task);
                        if (previewColumns) (doneProgress.snapshotTasks ||= []).push(task);
                        progressByColumn.set('__done__', doneProgress);
                    }
                });
            }
            filtered.forEach(task => {
                const columnTask = getKanbanColumnTask(task);
                const key = getColumnMembershipKey(task);
                if (!key) return;
                const isSeparateCompletedStatusColumn = !completedTasksInlineInGroups
                    && !headingMode
                    && key !== '__done__'
                    && __tmDoesStatusIdResolveToDone(key, statusOptions);
                if ((showDoneCol && key === '__done__' || isSeparateCompletedStatusColumn)
                    && !__tmShouldShowTaskInCompletedRootGroup(columnTask)) return;
                if (!tasksByStatus.has(key)) tasksByStatus.set(key, []);
                tasksByStatus.get(key).push(task);
            });

            const completedTodayKey = __tmNormalizeDateOnly(new Date());
            const renderCard = (task, isSub, isChildRoot, parentTxt, childrenHtml, hasVisibleChildren, inCompletedRootGroup = false, usePassedTask = false) => {
                // Custom-board projections are already rebuilt from the task store.
                if (!usePassedTask) task = resolveKanbanProjectedTask(task) || task;
                const id = String(task?.id || '').trim();
                if (!id) return '';
                const content = String(task?.content || '').trim();
                const taskDone = isKanbanTaskCompleted(task);
                const taskClosed = __tmIsTaskClosedForDisplay(task);
                const docId = String(task?.root_id || '').trim();
                const docName = docNameById.get(docId) || '';
                const isTaskOverdue = __tmIsTaskCardDateOverdue(task, completedTodayKey);
                const directChildStats = getDirectChildStats(task);
                const totalChildren = directChildStats.total;
                const hasSubtasks = totalChildren > 0;
                const isParent = isSub ? isCustomBoard && hasVisibleChildren : hasSubtasks;
                const metaParts = [];
                if (kanbanCardFields.has('priority') && __tmShouldRenderTaskCardPriority(task)) {
                    const priorityChipStyle = __tmBuildPriorityChipStyle(task?.priority);
                    const priorityChip = `<span class="tm-kanban-priority-chip" style="${priorityChipStyle}" onclick="tmPickPriority('${id}', this, event)">${__tmRenderPriorityJira(task?.priority, false)}</span>`;
                    metaParts.push(priorityChip);
                }
                if (kanbanCardFields.has('status') && (!taskDone || keepCompletedStatusChip) && __tmShouldRenderTaskCardStatus(task)) {
                    const opt = __tmResolveTaskStatusDisplayOption(task, statusOptions, {
                        fallbackColor: taskDone ? '#9e9e9e' : '#757575',
                        fallbackName: taskDone ? __tmT("quickbar.done") : (defaultUndoneOpt?.name || __tmT("homepage.toDo")),
                    });
                    const statusChipStyle = __tmBuildStatusChipStyle(opt.color || '#757575');
                    let statusChip = '';
                    if (!taskDone) {
                        statusChip = `<span class="tm-status-tag" style="${statusChipStyle}" onclick="tmKanbanOpenStatusSelect('${id}', this, event)">${esc(opt.name || '')}</span>`;
                    } else if (keepCompletedStatusChip) {
                        statusChip = `<span class="tm-status-tag" style="${statusChipStyle};cursor:default;">${esc(opt.name || __tmT("quickbar.done"))}</span>`;
                    }
                    if (statusChip) metaParts.push(statusChip);
                }
                if (kanbanCardFields.has('startDate')) {
                    const startDate = __tmRenderTaskCardStartDateHtml(task, 'kanban');
                    if (startDate) metaParts.push(startDate);
                }
                const timeTxt = kanbanCardFields.has('date') ? __tmGetTaskCardDateValue(task, 'kanban') : '';
                if (kanbanCardFields.has('date') && __tmShouldRenderTaskCardDate(task, 'kanban', timeTxt)) {
                    const dateTxt = timeTxt ? __tmFormatTaskCardDateValue(task, 'kanban', timeTxt) : '';
                    const dateChipClass = `${timeTxt ? ' tm-kanban-chip--date-has-value' : ' tm-kanban-chip--date-empty'}${isTaskOverdue ? ' tm-kanban-chip--date-overdue' : ''}`;
                    metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted tm-kanban-chip--date${dateChipClass}" data-tm-task-time-field="date" onclick="tmKanbanPickDate('${id}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.clickToPickADate")}">${esc(dateTxt || __tmT("calendar.due"))}</span>`);
                }
                if (kanbanCardFields.has('scheduleTime')) {
                    const scheduleTime = __tmRenderTaskScheduleTimeHtml(task);
                    if (scheduleTime) metaParts.push(scheduleTime);
                }
                if (kanbanCardFields.has('remainingTime') && __tmShouldRenderTaskCardRemainingTime(task, kanbanCardFields.has('date'))) {
                    const remainingInfo = __tmGetTaskRemainingTimeInfo(task);
                    const remainingLabel = String(remainingInfo?.label || '').trim();
                    metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="remainingTime" title="${esc(remainingLabel)}">${__tmRenderTaskRemainingTimeInfoHtml(remainingInfo)}</span>`);
                }
                if (kanbanCardFields.has('tomatoSummary')) {
                    const html = __tmGetTaskTomatoSummaryHtml(task);
                    if (html) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoSummary" onclick="tmEditFocusSummaryInline('${id}', this)" title="${globalThis.__taskHorizonHostBridge.i18n.html("quickbar.durationPomodoro")}">${html}</span>`);
                }
                if (kanbanCardFields.has('tomatoEstimateCount')) {
                    const html = __tmGetTomatoCountDisplayHtml(__tmGetTaskTomatoEstimateCount(task));
                    if (html) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoEstimateCount">${html}</span>`);
                }
                if (kanbanCardFields.has('tomatoCount')) {
                    const html = __tmGetActualTomatoCountDisplayHtml(__tmGetTaskTomatoCount(task));
                    if (html) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" data-tm-task-time-field="tomatoCount">${html}</span>`);
                }
                const customFieldChips = __tmRenderTaskCardCustomFieldChips(task, kanbanCardFields);
                if (customFieldChips) metaParts.push(customFieldChips);
                if (kanbanCardFields.has('h2') && task?.h2) metaParts.push(`<span class="tm-kanban-chip tm-kanban-chip--muted" style="cursor:default;">${__tmRenderHeadingLevelInlineIcon(task.headingLevel || SettingsStore.data.taskHeadingLevel || 'h2', { size: 14 })} ${esc(__tmNormalizeHeadingText(task.h2))}</span>`);
                const docChipHtml = (!isSub && isAllTabsView && (!headingMode || headingNameColumns) && docName)
                    ? `<span class="tm-kanban-chip tm-kanban-chip--muted tm-kanban-chip--doc" style="cursor:default;" title="${esc(docName)}"><span class="tm-icon-label">${__tmRenderDocIcon(docId, { fallbackText: '📄', size: 14 })}<span>${esc(docName)}</span></span></span>`
                    : '';
                const remarkSearchSnippetHtml = typeof __tmBuildTaskSearchSnippet === 'function'
                    ? __tmBuildTaskSearchSnippet(task, state.searchKeyword, { excludeFields: kanbanCardFields.has('remark') ? ['remark'] : [] })
                    : '';
                const remarkHtml = (kanbanCardFields.has('remark') ? __tmRenderTaskCardRemark(task) : '') + remarkSearchSnippetHtml;
                const multiSelectCls = __tmIsTaskMultiSelected(id) ? ' tm-task-row--multi-selected' : '';
                const cardDragAttrs = useKanbanCustomCardGesture
                    ? 'draggable="false"'
                    : `draggable="true" ondragstart="tmKanbanDragStart(event, '${id}')" ondragend="tmKanbanDragEnd(event, '${id}')"`;
                const cardPointerDownAttr = `onpointerdown="tmKanbanCardPointerDown(event, '${id}')"`;
                const cardClickAttr = `onclick="tmKanbanCardClick('${id}', event)"`;
                const cardDoubleClickAttr = isCustomBoard ? '' : `ondblclick="tmKanbanCardDblClick('${id}', event)"`;
                const cardContextMenuAttr = __tmIsRuntimeMobileClient()
                    ? 'oncontextmenu="event.preventDefault();event.stopPropagation();return false;"'
                    : `oncontextmenu="tmShowTaskContextMenu(event, '${id}')"`;
                const completedTodayBadgeHtml = __tmRenderCompletedTodayBadge(task, {
                    todayKey: completedTodayKey,
                    inCompletedRootGroup: inCompletedRootGroup === true,
                });
                const hasFocusDescendant = tomatoFocusTaskId && id !== tomatoFocusTaskId && hasTomatoFocusDescendant(id);
                const tomatoFocusCls = tomatoFocusTaskId
                    ? (tomatoFocusTaskId === id
                        ? ' tm-timer-focus'
                        : (tomatoFocusModeEnabled
                            ? (hasFocusDescendant ? ' tm-timer-focus-ancestor' : ' tm-timer-dim')
                            : ''))
                    : '';
                const isPinnedCard = typeof __tmIsTaskPinned === 'function'
                    ? __tmIsTaskPinned(task)
                    : (task?.pinned === true || task?.pinned === 1 || task?.pinned === 'true' || task?.pinned === '1');
                const cardClass = `tm-kanban-card${isSub ? ' tm-kanban-card--sub tm-kanban-subtask-row' : ''}${isChildRoot ? ' tm-kanban-card--childroot' : ''}${isParent ? ' tm-kanban-card--parent' : ''}${taskClosed ? ' tm-kanban-card--done' : ''}${isTaskOverdue ? ' tm-kanban-card--overdue' : ''}${remarkHtml ? ' tm-kanban-card--has-remark' : ''}${isPinnedCard ? ' tm-kanban-card--pinned' : ''}${multiSelectCls}${tomatoFocusCls}`;
                const pinnedCardStyle = isPinnedCard ? ' style="border-left:3px solid var(--tm-primary-color);"' : '';
                const completedChildren = Number(directChildStats.completed) || 0;
                const childProgressPercent = totalChildren > 0 ? Math.round((completedChildren / totalChildren) * 100) : 0;
                const isChildrenCollapsed = !!(totalChildren > 0 && __tmKanbanGetCollapsedSet().has(id) && !hasFocusDescendant);
                const cardAttrs = `data-id="${id}" ${globalThis.__tmTaskBackgroundAttrs(task)} data-tm-placement-doc="${esc(String(task.docId || task.root_id || '').trim())}" data-tm-placement-parent="${esc(String(task.parentTaskId || task.parent_task_id || '').trim())}" ${cardDragAttrs} ${cardPointerDownAttr} ${cardClickAttr} ${cardContextMenuAttr} ${cardDoubleClickAttr}`;
                const checkboxHtml = __tmRenderTaskCheckboxWrap(id, task, {
                    checked: taskClosed,
                    extraClass: isGloballyLocked ? 'tm-operating' : '',
                    collapsed: !!(isParent && totalChildren > 0 && __tmKanbanGetCollapsedSet().has(id) && !hasFocusDescendant),
                });
                const presentation = API.getTaskTitlePresentation(task.markdown, content || __tmT("kernel.noContent"));
                const taskTitleHtml = presentation.html;
                const titleInnerHtml = `${taskTitleHtml}${__tmRenderGlobalCollectDocTaskInlineIcon(task)}${completedTodayBadgeHtml}${__tmRenderRecurringTaskInlineIcon(task)}${__tmRenderRecurringInstanceBadge(task, { className: 'tm-recurring-instance-badge--inline' })}`;
                const titleTooltip = __tmBuildTooltipAttrs(presentation.text, { side: 'bottom', ariaLabel: false });
                const titleAttrs = `onclick="tmTaskTitleClick('${id}', event, { surface: 'kanban' })"${titleTooltip} style="${__tmBuildTaskTitleOpacityStyle(task, null, titleStyleBatch)}"`;
                const parentTaskTitleCls = !isSub ? ' tm-parent-task-title' : '';
                const dateModeClass = globalThis.__tmIsTaskDateRollup?.(task) ? ' tm-task-date-rollup' : '';
                if (docChipHtml) metaParts.push(docChipHtml);
                const cardMetaHtml = !isSub && metaParts.length ? `<div class="tm-kanban-card-meta${dateModeClass}">${metaParts.join('')}</div>` : '';
                const subtaskMetaHtml = isSub && metaParts.length ? `<div class="tm-kanban-subtask-meta${dateModeClass}">${metaParts.join('')}</div>` : '';
                const hasSubtaskDisclosure = hasSubtasks || (isSub && hasVisibleChildren);
                const subtaskToggleTitle = isChildrenCollapsed ? __tmT("calendar.expandSubtasks") : __tmT("calendar.collapseSubtasks");
                const subtaskToggleAttrs = `type="button" data-tm-kanban-collapse-owner="${id}" aria-expanded="${!isChildrenCollapsed}" onclick="tmKanbanToggleCollapse('${id}', event)" title="${subtaskToggleTitle}"`;
                const subtaskChevronHtml = `<span class="tm-kanban-subtasks-chevron" aria-hidden="true"><svg class="tm-tree-toggle-icon" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
                const subtaskToggleControlHtml = hasSubtaskDisclosure
                    ? `<button class="tm-kanban-subtask-toggle-control" ${subtaskToggleAttrs}><span class="tm-badge tm-badge--count tm-kanban-subtasks-count" data-tm-subtask-count-owner="${id}">${completedChildren}/${totalChildren}</span>${subtaskChevronHtml}</button>`
                    : '';
                const useInlineActions = isSub || hasSubtaskDisclosure;
                const detailButtonHtml = `<button class="tm-kanban-more${useInlineActions ? ' tm-kanban-subtask-more' : ''}" onclick="tmOpenTaskDetail('${id}', event)" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.taskDetails")}">${__tmRenderLucideIcon('dots-three')}</button>`;
                const inlineActionsHtml = `<div class="tm-kanban-subtask-actions">${detailButtonHtml}${subtaskToggleControlHtml}</div>`;
                const subtasksProgressHtml = `<div class="tm-kanban-subtasks-progress" role="presentation"><span data-tm-subtask-progress-owner="${id}" style="width:${childProgressPercent}%"></span></div>`;
                const hideCompletedSubtasks = hasSubtasks && state.showCompletedTasks !== true;
                const showHiddenSubtasksNote = hideCompletedSubtasks && !hasVisibleChildren && completedChildren === totalChildren;
                const hiddenSubtasksNoteHtml = hideCompletedSubtasks
                    ? `<div class="tm-kanban-subtasks-hidden-note" data-tm-subtask-hidden-note-owner="${id}"${showHiddenSubtasksNote ? '' : ' hidden'}>${__tmT("task.completedSubtasksHiddenInCard")}</div>`
                    : '';
                const subtasksListHtml = `<div class="tm-kanban-subtasks-list" data-tm-kanban-subtasks-list aria-hidden="${isChildrenCollapsed}"${isChildrenCollapsed ? ' hidden' : ''}>${childrenHtml}${hiddenSubtasksNoteHtml}</div>`;
                const nestedSubtasksHtml = (isSub && hasSubtasks)
                    ? `<div class="tm-kanban-subtasks" data-tm-kanban-subtasks-owner="${id}">${subtasksProgressHtml}${hasVisibleChildren || showHiddenSubtasksNote ? subtasksListHtml : ''}</div>`
                    : '';

                if (isSub) {
                    const titleWrap = typeof __tmGetTaskTitleWrapPresentation === 'function'
                        ? __tmGetTaskTitleWrapPresentation('kanban', task.id, taskTitleHtml)
                        : { key: '', className: '' };
                    const cardHtml = `
                        <div class="${cardClass}" ${cardAttrs}${pinnedCardStyle}>
                            <div class="tm-kanban-subtask-row-main${titleWrap.className}" data-tm-title-wrap-key="${titleWrap.key}">
                                ${checkboxHtml}
                                <div class="tm-kanban-subtask-text">
                                    <span class="tm-kanban-subtask-title tm-task-content-clickable" ${titleAttrs}>${titleInnerHtml}</span>
                                    ${subtaskMetaHtml}
                                </div>
                                ${inlineActionsHtml}
                            </div>
                            ${remarkHtml}
                            ${nestedSubtasksHtml}
                        </div>
                    `;
                    return cardHtml;
                }

                const subtasksSectionHtml = hasSubtaskDisclosure
                    ? `
                        <section class="tm-kanban-subtasks" data-tm-kanban-subtasks-owner="${id}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.subtasks")}">
                            ${subtasksProgressHtml}
                            ${subtasksListHtml}
                        </section>
                    `
                    : '';

                const cardHtml = `
                    <div class="${cardClass}" ${cardAttrs}${pinnedCardStyle}>
                        <div class="tm-kanban-card-top tm-kanban-card-main">
                            <div class="tm-kanban-card-head">
                                ${!isParent && hasVisibleChildren ? `<button class="tm-kanban-subtask-toggle-control" ${subtaskToggleAttrs}>${subtaskChevronHtml}</button>` : ''}
                                ${checkboxHtml}
                                <div class="tm-kanban-card-text">
                                    <div class="tm-kanban-card-title-row">
                                        <span class="tm-kanban-card-title-inline tm-task-content-clickable${parentTaskTitleCls}" ${titleAttrs}>${titleInnerHtml}</span>
                                        ${hasSubtaskDisclosure ? inlineActionsHtml : ''}
                                    </div>
                                    ${cardMetaHtml}
                                </div>
                            </div>
                            ${hasSubtaskDisclosure ? '' : detailButtonHtml}
                        </div>
                        ${remarkHtml}
                        ${parentTxt ? `<div class="tm-kanban-parent-line" style="font-size:12px;color:var(--tm-secondary-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-bottom:6px;" title="${esc(parentTxt)}"><span>${__tmT("calendar.parentTask")}</span><span style="font-weight:${SettingsStore.data.parentTaskNameBoldEnabled === false ? '400' : '800'};color:var(--card-foreground);">${esc(parentTxt)}</span></div>` : ''}
                        ${subtasksSectionHtml}
                    </div>
                `;
                return cardHtml;
            };

            const renderKanbanGroupItems = (itemsHtml, collapsed = false, bareDocId = '') => {
                if (typeof itemsHtml === 'function') itemsHtml = collapsed && progressiveKanbanRender ? '' : itemsHtml();
                return `<div class="tm-kanban-group-items" data-tm-kanban-group-items${bareDocId ? ` data-tm-kanban-doc-items="${esc(bareDocId)}"` : ''}${progressiveKanbanRender && !itemsHtml ? (collapsed ? ' data-tm-kanban-deferred-group' : ' data-tm-kanban-deferred-group-body') : ''} aria-hidden="${collapsed ? 'true' : 'false'}"${collapsed ? ' hidden' : ''}>${String(itemsHtml || '')}</div>`;
            };
            // A deferred root (or descendant) exhausts this column's current batch.
            // Keep rendering group headers, but don't visit thousands of remaining roots.
            const renderRootBatch = (items, renderRoot, exhausted) => {
                let html = '';
                for (const task of items) {
                    if (exhausted()) break;
                    html += renderRoot(task);
                }
                return html;
            };
            // These arrays belong to one column job. Only cache grouping and ordering,
            // never its collapse state, card markup or the live document heading cache.
            const hasHeadingByItems = new WeakMap();
            const hasDocHeading = (docId, items) => {
                if (Array.isArray(state.kanbanDocHeadingsByDocId?.[docId])) return __tmDocHasAnyHeading(docId, items);
                if (!hasHeadingByItems.has(items)) hasHeadingByItems.set(items, __tmDocHasAnyHeading(docId, items));
                return hasHeadingByItems.get(items);
            };
            const headingsByItems = new WeakMap();
            const getHeadingGroups = (items, label, sortItems) => {
                if (headingsByItems.has(items)) return headingsByItems.get(items);
                const buckets = __tmBuildDocHeadingBuckets(items, label);
                const grouped = new Map();
                items.forEach((task) => {
                    const bucket = __tmGetDocHeadingBucket(task, label);
                    if (!grouped.has(bucket.key)) grouped.set(bucket.key, []);
                    grouped.get(bucket.key).push(task);
                });
                const groups = buckets.filter(bucket => grouped.has(bucket.key))
                    .map(bucket => ({ bucket, tasks: sortItems(grouped.get(bucket.key)) }));
                headingsByItems.set(items, groups);
                return groups;
            };
            const getKanbanColumnTint = (colorInput) => {
                const rawColor = String(colorInput || '').trim();
                const rgba = __tmParseCssColorToRgba(rawColor);
                if (!rgba) {
                    if (rawColor && (rawColor.startsWith('var(') || rawColor.startsWith('color-mix('))) {
                        const mix = isDark ? 30 : 20;
                        return `color-mix(in srgb, ${rawColor} ${mix}%, var(--tm-bg-color) ${100 - mix}%)`;
                    }
                    return '';
                }
                const alpha = isDark ? 0.30 : 0.20;
                return `rgba(${Math.round(rgba.r)}, ${Math.round(rgba.g)}, ${Math.round(rgba.b)}, ${alpha})`;
            };
            const completedGroupsCache = new Map();
            const getCompletedGroups = (items, options) => {
                if (!completedGroupsCache.has(options.parentKey)) completedGroupsCache.set(options.parentKey,
                    __tmBuildCompletedTaskGroups(items, { ...options, groupByHeadingName }));
                return completedGroupsCache.get(options.parentKey);
            };

            const renderHeadingGroupCreateAction = (docId, headingId) => {
                const did = String(docId || '').trim();
                if (!did || did === '__unknown__') return '';
                const hid = String(headingId || '').trim() || '__none__';
                return `
                    <button class="tm-group-create-btn tm-kanban-create-btn tm-kanban-group-add"
                            type="button"
                            title="${globalThis.__taskHorizonHostBridge.i18n.html("task.newTaskUnderThisHeading")}"
                            aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.newTaskUnderThisHeading")}"
                            onpointerdown="event.stopPropagation()"
                            onclick="event.preventDefault();event.stopPropagation();tmCreateTaskForHeadingGroup('${escSq(did)}','${escSq(hid)}', event)">
                        ${__tmRenderLucideIcon('plus')}
                    </button>
                `;
            };

            const renderGroupTitle = (groupKey, titleHtml, count, color, opt = {}) => {
                const hasForcedCollapsed = typeof opt?.collapsed === 'boolean';
                const isCollapsed = hasForcedCollapsed ? !!opt.collapsed : state.collapsedGroups?.has(groupKey);
                const indentCh = Number(opt?.indentCh);
                const leftIndent = Number.isFinite(indentCh) && indentCh > 0 ? `${indentCh}ch` : '0';
                const titleColor = String(color || '').trim();
                const groupBg = String(opt?.background || '').trim() || (titleColor ? __tmGroupBgFromLabelColor(titleColor, isDark) : '');
                const dropKind = String(opt?.dropKind || '').trim();
                const dropDocId = String(opt?.dropDocId || '').trim();
                const dropHeadingId = String(opt?.dropHeadingId || '').trim();
                const actionHtml = String(opt?.actionHtml || '').trim();
                const contextMenuAttrs = String(opt?.contextMenuAttrs || '');
                const dropAttrs = dropKind
                    ? ` data-tm-kb-drop-kind="${esc(dropKind)}"${dropDocId ? ` data-tm-kb-drop-doc="${esc(dropDocId)}"` : ''}${dropHeadingId ? ` data-tm-kb-drop-heading="${esc(dropHeadingId)}"` : ''}`
                    : '';
                const dropHandlers = dropKind
                    ? ` ondragover="tmKanbanGroupDragOver(event)" ondragleave="tmKanbanGroupDragLeave(event)" ondrop="tmKanbanGroupDrop(event)"`
                    : '';
                return `
                    <div class="tm-kanban-group-title${dropKind ? ' tm-kanban-group-title--droppable' : ''}" data-group-key="${esc(groupKey)}" aria-expanded="${isCollapsed ? 'false' : 'true'}" onclick="tmToggleGroupCollapse('${escSq(groupKey)}', event)" style="${titleColor ? `color:${titleColor};` : ''}${groupBg ? `background:${groupBg};` : ''}"${dropAttrs}${dropHandlers}${contextMenuAttrs}>
                        <span style="display:inline-flex;align-items:center;min-width:0;padding-left:${leftIndent};">
                            <span class="tm-group-toggle${isCollapsed ? ' tm-group-toggle--collapsed' : ''}" style="cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:16px;"><svg class="tm-group-toggle-icon" viewBox="0 0 16 16" width="16" height="16"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                            <span>${titleHtml}</span>
                        </span>
                        <span class="tm-badge tm-badge--count">${Number(count) || 0}</span>
                        ${actionHtml}
                    </div>
                `;
            };

            // Without a visible document or heading, ordinary cards need a
            // sibling group of their own whenever a pinned header is shown.
            const renderUngroupedSection = (key, items, renderRoots, docId = '') => {
                const collapsed = state.collapsedGroups?.has(key) === true;
                const title = renderGroupTitle(key, __tmT("task.ungrouped"), items.length, 'var(--tm-secondary-text)', { collapsed });
                const body = renderKanbanGroupItems(() => renderRoots(items), collapsed, docId);
                return `<div class="tm-kanban-group">${title}${body}</div>`;
            };

            if (isCustomBoard) {
                if (state.__tmCustomBoardLoading === true && !customBoardColumns.length) {
                    return `<div class="tm-body tm-body--kanban tm-body--custom-board tm-body--custom-board-loading${bodyAnimClass}" data-tm-board-group="${esc(SettingsStore.data.currentGroupId || 'all')}" data-kanban-appearance="${kanbanAppearance}"${laneStrengthStyle}>
                        <div class="tm-inline-loading-overlay tm-inline-loading-overlay--skeleton" data-tm-loading-mode="kanban" data-tm-loading-style="skeleton" role="status" aria-live="polite">
                            ${typeof __tmBuildInlineLoadingSkeletonMarkup === 'function'
                                ? __tmBuildInlineLoadingSkeletonMarkup()
                                : `<div class="tm-inline-loading-surface"><div class="tm-inline-loading-title">${__tmT("task.loading")}</div></div>`}
                        </div>
                    </div>`;
                }
                const customBoardGroupInfo = (task, customBoardGroupMode) => {
                    if (customBoardGroupMode === 'doc') {
                        const docId = String(task?.root_id || task?.docId || '').trim() || '__unknown__';
                        return {
                            key: docId,
                            labelHtml: `<span class="tm-custom-board-group-label">${__tmRenderDocIcon(docId, { size: 13, fallbackText: '📄' })}<span>${esc(__tmGetDocDisplayName(docId, __tmT("kernel.untitledDocument")))}</span></span>`,
                            color: docId === '__unknown__' ? 'var(--tm-secondary-text)' : (__tmGetDocColorHex(docId, isDark) || 'var(--tm-primary-color)'),
                            order: Infinity,
                            docId,
                            dropKind: docId === '__unknown__' ? '' : 'doc',
                            dropDocId: docId === '__unknown__' ? '' : docId,
                        };
                    }
                    if (customBoardGroupMode === 'time') {
                        const info = getTimeGroup(task);
                        return {
                            key: String(info?.key || 'pending'),
                            labelHtml: String(info?.labelHtml || esc(info?.label || __tmT("task.unscheduled"))),
                            color: getTimeGroupLabelColor(info),
                            order: Number.isFinite(Number(info?.sortValue)) ? Number(info.sortValue) : Infinity,
                            dropKind: typeof __tmBuildKanbanTimeDropTarget === 'function'
                                && __tmBuildKanbanTimeDropTarget(String(info?.key || 'pending'))
                                ? 'time'
                                : '',
                            dropTimeKey: String(info?.key || 'pending'),
                        };
                    }
                    if (customBoardGroupMode === 'quadrant') {
                        const rule = resolveQuadrantRule(task);
                        const ruleId = String(rule?.id || '__unmatched__').trim() || '__unmatched__';
                        return {
                            key: ruleId,
                            labelHtml: rule
                                ? esc(globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', rule) || ruleId)
                                : esc(__tmT("task.noMatchingQuadrant")),
                            color: quadrantColorMap[String(rule?.color || '')] || 'var(--tm-text-color)',
                            order: quadrantOrder.includes(ruleId) ? quadrantOrder.indexOf(ruleId) : 999,
                            dropKind: rule ? 'quadrant' : '',
                            dropQuadrantId: rule ? ruleId : '',
                        };
                    }
                    if (customBoardGroupMode === 'task') {
                        const content = String(task?.content || '').trim() || __tmT("kernel.untitledDocument");
                        return {
                            key: content,
                            labelHtml: `📝 ${esc(content)}`,
                            color: 'var(--tm-primary-color)',
                            order: Infinity,
                        };
                    }
                    return null;
                };
                const renderCustomBoardGroupedTasks = (boardId, customBoardGroupMode, roots, renderRoots, compareBoardDocGroupOrder, column) => {
                    const groupHeadings = customBoardGroupMode === 'doc' && __tmCustomBoardUsesHeadingGroups(column);
                    const columnScope = __tmNormalizeCustomBoardScope(column.scope);
                    const hideDocTitle = groupHeadings && columnScope.mode === 'docs' && columnScope.docIds.length === 1;
                    const { groupedRootTasks, pinnedRootTasks, completedRootTasks, pinWithinCustomBoardGroups } = roots;
                    const renderGroupItems = renderKanbanGroupItems;
                    const renderCompletedGroupTitle = (groupKey, labelHtml, count) => {
                        const collapsed = __tmIsCompletedRootGroupKey(groupKey)
                            ? __tmIsCompletedRootGroupCollapsed(groupKey) : state.collapsedGroups?.has(groupKey) === true;
                        return `<div class="tm-kanban-group-title" data-group-key="${esc(groupKey)}" aria-expanded="${collapsed ? 'false' : 'true'}" onclick="tmToggleGroupCollapse('${escSq(groupKey)}', event)" style="color:var(--tm-secondary-text);">
                            <span style="display:inline-flex;align-items:center;min-width:0;">
                                <span class="tm-group-toggle${collapsed ? ' tm-group-toggle--collapsed' : ''}" style="display:inline-flex;align-items:center;justify-content:center;width:16px;"><svg class="tm-group-toggle-icon" viewBox="0 0 16 16" width="16" height="16"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                                <span>${labelHtml}</span>
                            </span>
                            <span class="tm-badge tm-badge--count">${Number(count) || 0}</span>
                        </div>`;
                    };
                    // Projection already ordered the roots. Splitting/grouping preserves
                    // that order, as do ties in the stable pin and completion sorts.
                    const sortCustomBoardTasks = items => pinWithinCustomBoardGroups && typeof __tmSortPinnedTasksFirst === 'function'
                        ? __tmSortPinnedTasksFirst(items) : items;
                    const renderPinnedRootGroup = () => {
                        if (!pinnedRootTasks.length) return '';
                        const groupKey = 'custom:' + boardId + ':pinned';
                        const collapsed = state.collapsedGroups?.has(groupKey) === true;
                        const labelHtml = '<span style="display:inline-flex;align-items:center;gap:4px;min-width:0;color:var(--tm-pinned-color);"><span class="tm-checklist-group-pin-icon" style="transform:translateY(-1px);">'
                            + __tmRenderBadgeIcon('pin', 14) + '</span><span>' + __tmT("kernel.pin") + '</span></span>';
                        const title = renderGroupTitle(groupKey, labelHtml, pinnedRootTasks.length, 'var(--tm-pinned-color)', { collapsed, background: 'var(--tm-pinned-bg)' });
                        const body = renderGroupItems(() => renderRoots(pinnedRootTasks), collapsed);
                        return '<div class="tm-kanban-group">' + title + body + '</div>';
                    };
                    const renderCompletedTaskGroups = (items, parentKey) => {
                        const groups = getCompletedGroups(items, {
                            parentKey,
                            aggregate: true,
                        });
                        const renderSubgroup = (group) => {
                            const collapsed = state.collapsedGroups?.has(group.key) === true;
                            const labelHtml = group.kind === 'done-doc'
                                ? __tmRenderDocGroupLabel(group.docId, group.label)
                                : (group.kind === 'done-h2'
                                    ? __tmRenderHeadingLevelIconLabel(group.label, group.headingLevel)
                                    : esc(group.label));
                            const body = collapsed && progressiveKanbanRender ? '' : group.groups
                                ? group.groups.map(renderSubgroup).join('')
                                : renderRoots(group.items);
                            if (progressiveKanbanRender && !collapsed && !body.trim()) return '';
                            return `<div class="tm-kanban-group tm-kanban-group--completed-subgroup">
                                ${renderCompletedGroupTitle(group.key, labelHtml, group.count)}
                                ${renderGroupItems(body, collapsed)}
                            </div>`;
                        };
                        return groups.map(renderSubgroup).join('');
                    };
                    const renderCustomBoardHeadingGroups = (docId, items, docGroupCollapsed, indentCh) => {
                        const groups = getHeadingGroups(items, noHeadingLabel, sortCustomBoardTasks);
                        const groupsHtml = groups.map(({ bucket, tasks: headingTasks }) => {
                            const headingKey = `custom:${boardId}:doc:${docId}:h2:${encodeURIComponent(bucket.key)}`;
                            const headingCollapsed = state.collapsedGroups?.has(headingKey) === true;
                            const headingTitle = __tmRenderHeadingLevelIconLabel(String(bucket.label || ''), headingLevel, {
                                style: 'color:var(--tm-secondary-text);',
                            });
                            const headingAction = renderHeadingGroupCreateAction(docId, String(bucket.id || '').trim() || '__none__');
                            const headingContextMenu = __tmBuildHeadingGroupContextMenuAttrs(docId, String(bucket.id || '').trim() || '__none__');
                            const body = renderGroupItems(() => renderRoots(headingTasks), headingCollapsed);
                            return `<div class="tm-kanban-group">${renderGroupTitle(headingKey, headingTitle, headingTasks.length, '', { indentCh, contextMenuAttrs: headingContextMenu, actionHtml: headingAction })}${body}</div>`;
                        }).join('');
                        return hideDocTitle ? groupsHtml : renderGroupItems(groupsHtml, docGroupCollapsed);
                    };
                    const renderCompletedRootGroup = () => {
                        if (!completedRootTasks.length) return '';
                        const doneGroupKey = __tmBuildCompletedRootGroupKey(`combination:${boardId}`);
                        const collapsed = __tmIsCompletedRootGroupCollapsed(doneGroupKey);
                        const body = collapsed && progressiveKanbanRender ? '' : renderCompletedTaskGroups(completedRootTasks, doneGroupKey);
                        return `<div class="tm-kanban-group">
                            ${renderCompletedGroupTitle(doneGroupKey, `<span>${__tmT("calendar.completedTasks")}</span>`, completedRootTasks.length)}
                            ${renderGroupItems(body, collapsed)}
                        </div>`;
                    };
                    const prepareActiveGroups = () => {
                    if (customBoardGroupMode === 'none') {
                        return () => pinnedRootTasks.length && groupedRootTasks.length
                            ? renderUngroupedSection('custom:' + boardId + ':ungrouped', groupedRootTasks, renderRoots)
                            : renderRoots(groupedRootTasks);
                    }
                    const groups = new Map();
                    groupedRootTasks.forEach((task, index) => {
                        // Document icon, title and color are shared by every task in the group.
                        if (customBoardGroupMode === 'doc') {
                            const existing = groups.get(String(task?.root_id || task?.docId || '').trim() || '__unknown__');
                            if (existing) { existing.items.push(task); return; }
                        }
                        const info = customBoardGroupInfo(task, customBoardGroupMode);
                        if (!info) return;
                        const key = String(info.key || '').trim();
                        if (!key) return;
                        if (!groups.has(key)) groups.set(key, { ...info, items: [], firstIndex: index });
                        groups.get(key).items.push(task);
                    });
                    const orderedGroups = Array.from(groups.values()).sort((a, b) => {
                        if (customBoardGroupMode === 'doc') {
                            // Use the same stable order as the document-tab bar. Moving a
                            // task changes group membership without reordering the groups.
                            return compareBoardDocGroupOrder(a.key, b.key);
                        }
                        const ao = Number(a.order);
                        const bo = Number(b.order);
                        if (Number.isFinite(ao) && Number.isFinite(bo) && ao !== bo) return ao - bo;
                        if (Number.isFinite(ao) !== Number.isFinite(bo)) return Number.isFinite(ao) ? -1 : 1;
                        return Number(a.firstIndex) - Number(b.firstIndex);
                    });
                    orderedGroups.forEach((group) => { group.items = sortCustomBoardTasks(group.items); });
                    return () => orderedGroups.map((group) => {
                        const groupKey = `custom:${boardId}:${customBoardGroupMode}:${group.key}`;
                        const collapsed = state.collapsedGroups?.has(groupKey) === true;
                        const dropKind = String(group.dropKind || '').trim();
                        const dropAttrs = dropKind
                            ? ` data-tm-kb-drop-kind="${esc(dropKind)}"${group.dropDocId ? ` data-tm-kb-drop-doc="${esc(group.dropDocId)}"` : ''}${group.dropTimeKey ? ` data-tm-kb-drop-time="${esc(group.dropTimeKey)}"` : ''}${group.dropQuadrantId ? ` data-tm-kb-drop-quadrant="${esc(group.dropQuadrantId)}"` : ''}`
                            : '';
                        const dropHandlers = dropKind
                            ? ' ondragover="tmKanbanGroupDragOver(event)" ondragleave="tmKanbanGroupDragLeave(event)" ondrop="tmKanbanGroupDrop(event)"'
                            : '';
                        const docId = String(group.docId || '').trim();
                        const showHeadingGroups = groupHeadings && docId && docId !== '__unknown__'
                            && (columnScope.mode === 'docs' || hasDocHeading(docId, group.items));
                        const createDocAction = docId && docId !== '__unknown__'
                            ? `<button class="tm-group-create-btn tm-kanban-create-btn tm-kanban-group-add" type="button" title="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}" onpointerdown="event.stopPropagation()" onclick="event.preventDefault();event.stopPropagation();tmQuickAddOpenForDoc('${escSq(docId)}');">${__tmRenderLucideIcon('plus')}</button>`
                            : '';
                        const orderedGroupItems = group.items;
                        const groupBody = collapsed && progressiveKanbanRender && !hideDocTitle
                            ? renderGroupItems('', true) : showHeadingGroups
                            ? renderCustomBoardHeadingGroups(docId, orderedGroupItems, hideDocTitle ? false : collapsed, hideDocTitle ? 0 : 2)
                            : renderGroupItems(() => renderRoots(orderedGroupItems), collapsed);
                        if (showHeadingGroups && hideDocTitle) return groupBody;
                        return `<div class="tm-kanban-group">
                            <div class="tm-kanban-group-title${dropKind ? ' tm-kanban-group-title--droppable' : ''}" data-group-key="${esc(groupKey)}" aria-expanded="${collapsed ? 'false' : 'true'}" onclick="tmToggleGroupCollapse('${escSq(groupKey)}', event)" style="color:${esc(group.color)};"${dropAttrs}${dropHandlers}>
                                <span style="display:inline-flex;align-items:center;min-width:0;">
                                    <span class="tm-group-toggle${collapsed ? ' tm-group-toggle--collapsed' : ''}" style="display:inline-flex;align-items:center;justify-content:center;width:16px;"><svg class="tm-group-toggle-icon" viewBox="0 0 16 16" width="16" height="16"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                                    <span>${group.labelHtml}</span>
                                </span>
                                <span class="tm-badge tm-badge--count">${group.items.length}</span>
                                ${customBoardGroupMode === 'doc' ? createDocAction : ''}
                            </div>
                            ${groupBody}
                        </div>`;
                    }).join('');
                    };
                    const renderActiveGroups = prepareActiveGroups();
                    return () => renderPinnedRootGroup() + renderActiveGroups() + renderCompletedRootGroup();
                };
                const customBoardNavItems = [];
                const visibleCustomBoardColumns = state.__tmCustomBoardLoading === true
                    ? customBoardColumns
                    : customBoardColumns.filter((column) => column?.hideWhenEmpty !== true
                        || (Array.isArray(column?.tasks) && column.tasks.length > 0));
                const customKeys = visibleCustomBoardColumns.map(column => 'custom:' + String(column?.id || '').trim());
                const initialWindowTest = initialWindow(customKeys);
                const initialCollapsedColumns = __tmKanbanGetCollapsedColumnSet();
                const initialColumnVisibility = customKeys.map(key => initialWindowTest(initialCollapsedColumns.has(key)));
                // A restored horizontal position can land on an empty board.
                // Its first viewport would then mount without a single card and
                // flash as an empty white page before the rAF viewport batch.
                // Put one batch of the nearest non-empty neighbor in the initial
                // HTML so the replacement shell already has content when mounted.
                let initialCardFallbackKey = '';
                if (progressiveKanbanRender && !columnPatch
                    && !visibleCustomBoardColumns.some((column, index) => initialColumnVisibility[index]
                        && Array.isArray(column?.tasks) && column.tasks.length > 0)) {
                    const visibleIndexes = initialColumnVisibility.map((visible, index) => visible ? index : -1).filter(index => index >= 0);
                    const start = visibleIndexes[0] ?? 0;
                    const end = visibleIndexes[visibleIndexes.length - 1] ?? start;
                    const eligible = index => !!visibleCustomBoardColumns[index]
                        && !initialCollapsedColumns.has(customKeys[index])
                        && Array.isArray(visibleCustomBoardColumns[index].tasks)
                        && visibleCustomBoardColumns[index].tasks.length > 0;
                    for (let index = end + 1; index < visibleCustomBoardColumns.length; index++) {
                        if (eligible(index)) { initialCardFallbackKey = customKeys[index]; break; }
                    }
                    if (!initialCardFallbackKey) {
                        for (let index = start - 1; index >= 0; index--) {
                            if (eligible(index)) { initialCardFallbackKey = customKeys[index]; break; }
                        }
                    }
                }
                const customColumnsHtml = visibleCustomBoardColumns.map((column, index) => {
                    const boardId = String(column?.id || '').trim();
                    const boardGroupMode = __tmNormalizeCustomBoardGroupMode(column?.groupMode);
                    const columnKey = customKeys[index];
                    const color = __tmNormalizeHexColor(column?.color, '') || 'var(--tm-primary-color)';
                    const colTintBg = getKanbanColumnTint(color);
                    const ruleLabel = column?.rule
                        ? __tmGetCustomBoardRuleName(column.rule)
                        : (column?.ruleId ? __tmT("task.boardRuleMissing") : __tmGetCustomBoardRuleName(null));
                    const boardName = String(column?.name || __tmT("task.untitledSubBoard")).trim();
                    const columnTasks = Array.isArray(column?.tasks) ? column.tasks : [];
                    const changedTasks = columnPatch ? columnTasks.filter((task) => columnPatch.taskIds.has(String(task?.id || ''))
                        || (columnPatch.checkedPreview && columnPatch.taskIds.has(getKanbanParentTaskId(task)))
                        || columnPatch.docIds?.has(String(task?.root_id || task?.docId || ''))) : [];
                    changedTasks.forEach((task) => columnPatch.matchedTaskIds.add(String(task.id)));
                    const renderThisColumn = !columnPatch || columnPatch.columnKeys.has(columnKey) || changedTasks.length > 0;
                    if (columnPatch) columnPatch.resultColumnKeys.push(columnKey);
                    const isColumnCollapsed = initialCollapsedColumns.has(columnKey);
                    const initialColumnVisible = initialColumnVisibility[index] === true;
                    let columnCardRenderLimit = Number.POSITIVE_INFINITY;
                    let columnRenderedCardCount = 0;
                    let columnHasDeferredCards = false;
                    let columnDeferredCardCount = 0;
                    let resolveDeferredTasks = false;
                    const treeWindow = __tmCreateKanbanProgressiveTreeWindow();
                    const childrenByParent = new Map();
                    let renderGroupedColumn;
                    const renderCustomBoardTaskTree = (task, depthInCol, insideCollapsedTask = false) => {
                        const id = String(task?.id || '').trim();
                        if (!id) return '';
                        const subtreeStart = columnRenderedCardCount;
                        const deferredStart = columnDeferredCardCount;
                        const reusedCount = treeWindow.reuse(id, columnCardRenderLimit - columnRenderedCardCount);
                        if (reusedCount !== null) {
                            columnRenderedCardCount += reusedCount;
                            return treeWindow.marker(id);
                        }
                        if (!insideCollapsedTask) {
                            if (columnRenderedCardCount >= columnCardRenderLimit) {
                                columnHasDeferredCards = true;
                                columnDeferredCardCount++;
                                return '';
                            }
                            columnRenderedCardCount++;
                        }
                        if (resolveDeferredTasks) task = resolveKanbanProjectedTask(task) || task;
                        const reusable = columnPatch?.reuseEnabled ? columnPatch.reuseCards?.get(id) : null;
                        if (reusable && reusable.columnKey === columnKey
                            && reusable.sub === (depthInCol > 0)
                            && !(columnPatch.checkedPreview && !depthInCol && columnPatch.taskIds.has(getKanbanParentTaskId(task)))
                            && !insideCollapsedTask
                            && columnRenderedCardCount + reusable.count - 1 <= columnCardRenderLimit) {
                            columnRenderedCardCount += reusable.count - 1;
                            return `<div data-tm-kanban-reuse="${esc(id)}"></div>`;
                        }
                        const parentId = getKanbanParentTaskId(task);
                        const parentInColumn = !!(parentId && childrenByParent.has(parentId));
                        const parent = parentId ? getRawKanbanTaskById(parentId) : null;
                        const parentText = !parentInColumn && parent ? String(parent.content || '').trim() : '';
                        const childList = childrenByParent.get(id) || [];
                        const collapsed = !!(childList.length && __tmKanbanGetCollapsedSet().has(id));
                        const childrenHtml = childList.length
                            ? childList.map((child) => renderCustomBoardTaskTree(child, depthInCol + 1, insideCollapsedTask || collapsed)).join('')
                            : '';
                        const html = renderCard(
                            task,
                            depthInCol > 0,
                            false,
                            parentText,
                            childrenHtml,
                            childList.length > 0,
                            false,
                            true
                        );
                        if (deferredStart === columnDeferredCardCount) treeWindow.remember(id, columnRenderedCardCount - subtreeStart);
                        return html;
                    };
                    const prepareCustomColumn = () => {
                        const roots = __tmSplitCustomBoardRoots(columnTasks, boardGroupMode, childrenByParent);
                        const renderRoots = (items) => renderRootBatch(items,
                            task => renderCustomBoardTaskTree(task, 0), () => columnHasDeferredCards);
                        const compareBoardDocGroupOrder = __tmCreateCustomBoardDocGroupComparator(column, currentGroupId, docsInOrder, docOrderById);
                        return renderCustomBoardGroupedTasks(boardId, boardGroupMode, roots, renderRoots, compareBoardDocGroupOrder, column);
                    };
                    const renderColumnListHtml = (limit, delta = false) => {
                        if (limit <= 0) return { html: '', hasMore: columnTasks.length > 0, rendered: 0 };
                        if (!renderGroupedColumn) renderGroupedColumn = prepareCustomColumn();
                        resolveDeferredTasks = delta;
                        treeWindow.begin(delta);
                        columnCardRenderLimit = limit;
                        columnRenderedCardCount = 0;
                        columnHasDeferredCards = false;
                        columnDeferredCardCount = 0;
                        const html = renderGroupedColumn();
                        return { html: treeWindow.compact(html), hasMore: columnHasDeferredCards, rendered: columnRenderedCardCount };
                    };
                    let progressiveColumnLimit = initialLimit(columnKey, initialColumnVisible);
                    if (progressiveColumnLimit <= 0 && columnKey === initialCardFallbackKey) {
                        progressiveColumnLimit = Number(kanbanProgressiveJob.initialBatchSize ?? kanbanProgressiveJob.batchSize) || 10;
                    }
                    if (columnPatch && renderThisColumn && !columnPatch.preserveWindow) progressiveColumnLimit += changedTasks.filter((task) =>
                        !columnPatch.mountedIdsByColumn?.get(columnKey)?.has(String(task.id))).length;
                    const initialColumnRender = renderThisColumn ? renderColumnListHtml(progressiveColumnLimit)
                        : { html: '', rendered: progressiveColumnLimit, hasMore: columnTasks.length > progressiveColumnLimit };
                    const tasksHtml = initialColumnHtml(initialColumnRender);
                    if (renderThisColumn) treeWindow.commit();
                    if (progressiveKanbanRender && initialColumnRender.hasMore) {
                        __tmRegisterKanbanProgressiveColumn(kanbanProgressiveJob, {
                            key: columnKey, loaded: initialColumnRender.rendered > 0,
                            loadNextBatch: (modalEl) => {
                                if (!__tmIsProgressiveViewRenderCurrent(kanbanProgressiveJob, kanbanRenderMode)) return { done: true };
                                const modal = modalEl instanceof Element ? modalEl : state.modal;
                                const body = __tmGetKanbanProgressiveColumnElement(modal, columnKey)?.querySelector(':scope > .tm-kanban-col-body');
                                if (!(body instanceof HTMLElement) || globalThis.__tmIsViewDomCommitBlocked?.(kanbanRenderMode)) return { retry: true };
                                const nextLimit = progressiveColumnLimit + nextBatchSize(columnKey);
                                kanbanProjectedTaskById.clear();
                                titleStyleBatch = {};
                                const next = renderColumnListHtml(nextLimit, true);
                                const patch = __tmPatchKanbanProgressiveColumn(body, next.html, {
                                    delta: true, renderFallback: () => renderColumnListHtml(nextLimit).html,
                                });
                                if (!patch.ok) return { retry: true };
                                treeWindow.commit();
                                progressiveColumnLimit = nextLimit;
                                patch.addedNodes.forEach((node) => {
                                    try { globalThis.__tmApplySearchHighlights?.(node, state.searchKeyword); } catch (e) {}
                                    try { __tmBindFloatingTooltipsAfterLocalRerender(modal, node); } catch (e) {}
                                });
                                return { done: !next.hasMore };
                            },
                        });
                    }
                    if (!renderThisColumn) return '';
                    const count = columnTasks.length;
                    const colStyleBase = kanbanFillColumns
                        ? `flex:1 0 ${kanbanColW}px;min-width:${kanbanColW}px;max-width:none;`
                        : `width:${kanbanColW}px;min-width:${kanbanColW}px;max-width:${kanbanColW}px;`;
                    const colStyle = `${colStyleBase}--tm-kanban-create-color:${color};--tm-kanban-lane-color:${color};${colTintBg ? `--tm-kanban-col-tint:${colTintBg};` : ''}`;
                    const titleTextHtml = `<span class="tm-kanban-col-title-text" title="${esc(`${boardName} · ${ruleLabel}`)}">${esc(boardName)}</span>`;
                    const headerActionsHtml = `
                        <div class="tm-kanban-col-header-actions" onclick="event.stopPropagation()">
                            <span class="tm-badge tm-badge--count">${count}</span>
                            <button class="tm-kanban-col-collapse"
                                    type="button"
                                    title="${globalThis.__taskHorizonHostBridge.i18n.html("task.editSubBoard")}"
                                    aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.editSubBoard")}"
                                    onclick="tmEditCustomBoard('${escSq(boardId)}')">
                                ${__tmRenderLucideIcon('settings-2')}
                            </button>
                            <button class="tm-kanban-col-collapse"
                                    type="button"
                                    title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.collapseBoardColumn")}"
                                    aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.collapseBoardColumn2", { name: boardName })}"
                                    onclick="tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)">
                                ${__tmRenderLucideIcon('arrows-in-line-horizontal')}
                            </button>
                        </div>
                    `;
                    const titleHtml = `
                        <div class="tm-kanban-col-title" style="color:${esc(color)};">
                            ${titleTextHtml}
                            ${headerActionsHtml}
                        </div>
                    `;
                    customBoardNavItems.push({ key: columnKey, label: boardName, title: boardName, color, count });
                    return `
                        <div class="tm-kanban-col${isColumnCollapsed ? ' tm-kanban-col--collapsed' : ''}" data-kind="custom" data-status="${esc(columnKey)}" data-col-key="${esc(columnKey)}" style="${colStyle}" ondragover="tmKanbanDragOver(event)" ondragleave="tmKanbanDragLeave(event)" ondrop="tmKanbanDrop(event)">
                            <div class="tm-kanban-col-header" data-tm-kanban-column-expanded-content${isColumnCollapsed ? ' hidden' : ''}>
                                ${titleHtml}
                            </div>
                            <div class="tm-kanban-col-header tm-kanban-col-header--collapsed"
                                 data-tm-kanban-column-collapsed-content${isColumnCollapsed ? '' : ' hidden'}
                                 style="color:${esc(color)};"
                                 title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn", { collapsedTitle: boardName })}"
                                 role="button"
                                 tabindex="0"
                                 aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn", { collapsedTitle: boardName })}"
                                 onclick="tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)"
                                 onkeydown="if(event.key==='Enter'||event.key===' '){tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)}">
                                <div class="tm-kanban-col-collapsed-label">
                                    <span class="tm-kanban-col-collapsed-title">${esc(boardName)}</span>
                                    <span class="tm-badge tm-badge--count">${count}</span>
                                </div>
                                <button class="tm-kanban-col-collapse tm-kanban-col-collapse--expand"
                                        type="button"
                                        title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn2")}"
                                        aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn", { collapsedTitle: boardName })}"
                                        onclick="tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)">
                                    ${__tmRenderLucideIcon('arrows-out-line-horizontal')}
                                </button>
                            </div>
                            <div class="tm-kanban-col-body" data-tm-kanban-column-expanded-content${isColumnCollapsed ? ' hidden' : ''} ondragover="tmKanbanDragOver(event)" ondragleave="tmKanbanDragLeave(event)" ondrop="tmKanbanDrop(event)">
                                ${tasksHtml || (state.__tmCustomBoardLoading === true
                                    ? `<div class="tm-kanban-group-items tm-custom-board-column-loading" aria-hidden="true">
                                        <span class="tm-skeleton-block tm-inline-loading-kanban-card"></span>
                                        <span class="tm-skeleton-block tm-inline-loading-kanban-card tm-inline-loading-kanban-card--sm"></span>
                                        <span class="tm-skeleton-block tm-inline-loading-kanban-card"></span>
                                    </div>`
                                    : `<div class="tm-kanban-group-items"><div class="tm-kanban-empty">${__tmT("ai.empty")}</div></div>`)}
                            </div>
                        </div>
                    `;
                }).join('');
                if (columnPatch) {
                    columnPatch.handled = true;
                    return customColumnsHtml;
                }
                const emptyHtml = visibleCustomBoardColumns.length ? '' : `<div class="tm-kanban-col" data-kind="custom" data-status="custom:empty" data-col-key="custom:empty" style="width:${kanbanColW}px;min-width:${kanbanColW}px;max-width:${kanbanColW}px;--tm-kanban-lane-color:var(--tm-primary-color);">
                    <div class="tm-kanban-col-body">
                        <div class="tm-kanban-empty">${__tmT(customBoardColumns.length ? "task.noSubBoardsWithTasks" : "task.noSubBoardsYet")}</div>
                        <button type="button" class="tm-btn tm-btn-info bc-btn bc-btn--sm" onclick="tmOpenCustomBoardSetManager()" style="margin:auto;">${__tmRenderLucideIcon(customBoardColumns.length ? 'settings-2' : 'plus')}<span>${__tmT(customBoardColumns.length ? "task.manageCombinationBoards" : "task.addSubBoard")}</span></button>
                    </div>
                </div>`;
                const customBoardNavHtml = renderKanbanBoardNavHtml(customBoardNavItems);
                const customBoardLoadingClass = state.__tmCustomBoardLoading === true ? ' tm-body--custom-board-loading' : '';
                return `<div class="tm-body tm-body--kanban tm-body--custom-board${bodyAnimClass}${customBoardLoadingClass}${isCompact ? ' tm-body--kanban-compact' : ''}${customBoardNavHtml ? ' tm-body--kanban-has-board-nav' : ''}" data-tm-board-group="${esc(SettingsStore.data.currentGroupId || 'all')}" data-kanban-appearance="${kanbanAppearance}"${laneStrengthStyle}>
                    ${customBoardNavHtml}
                    <div class="tm-kanban tm-kanban--clean${isCompact ? ' tm-kanban--compact' : ''}${kanbanFillColumns ? ' tm-kanban--fill' : ''}">${customColumnsHtml}${emptyHtml}</div>
                    ${kanbanDetailHtml}
                </div>`;
            }

            const kanbanBoardNavItems = [];
            const columnInfo = cols.map(getColumnInfo);
            const isInitialColumnVisible = initialWindow(columnInfo.map(col => col.columnKey));
            const colsHtml = cols.map((c, index) => {
                const list0 = tasksByStatus.get(c.id) || [];
                const isDoneCol = String(c?.id || '').trim() === '__done__';
                const isCompletedStatusCol = isDoneCol || (!headingMode && !quadrantBoardMode && __tmDoesStatusIdResolveToDone(String(c?.id || '').trim(), statusOptions));
                const map = new Map();
                const pinnedGroupBg = 'var(--tm-pinned-bg)';
                list0.forEach(t => {
                    const id = String(t?.id || '').trim();
                    if (id) map.set(id, t);
                });
                const getNearestMappedAncestorId = (task) => {
                    let pid = getKanbanParentTaskId(task);
                    if (!pid || map.has(pid)) return pid;
                    if (!kanbanKeepSubtasksAttached) return '';
                    const seen = new Set([String(task?.id || '').trim()]);
                    while (pid && !seen.has(pid)) {
                        seen.add(pid);
                        if (map.has(pid)) return pid;
                        const parent = getRawKanbanTaskById(pid);
                        if (!parent) break;
                        pid = getKanbanParentTaskId(parent);
                    }
                    return '';
                };
                const childrenByParent = new Map();
                let roots = [];
                list0.forEach(t => {
                    const pid = getNearestMappedAncestorId(t);
                    if (!pid) {
                        roots.push(t);
                        return;
                    }
                    if (!String(t?.id || '').trim()) return;
                    if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
                    childrenByParent.get(pid).push(t);
                });
                // A configured status whose marker resolves to completed is already
                // the standalone completed status column in status-board mode.
                // Do not wrap its cards in the collapsed completed tail group again.
                const completedTailGroupEnabled = kanbanUseCompletedTailGroups && !isCompletedStatusCol;
                const doneRootSplit = completedTailGroupEnabled
                    ? __tmSplitTasksByDoneState(roots, { forceSeparateCompletedRootGroup: true })
                    : { active: roots, done: [] };
                roots = doneRootSplit.active;
                const completedRoots = doneRootSplit.done;
                const getIdx = (t) => indexById.get(String(t?.id || '').trim()) ?? 999999;
                const sortByIdx = (a, b) => getIdx(a) - getIdx(b);
                const getDocId = (t) => String(t?.root_id || t?.docId || '').trim();
                const compareRootByDocFlow = (a, b) => {
                    const ad = getDocId(a);
                    const bd = getDocId(b);
                    if (ad && bd && ad !== bd) {
                        const ar = docRank.has(ad) ? docRank.get(ad) : 999999;
                        const br = docRank.has(bd) ? docRank.get(bd) : 999999;
                        if (ar !== br) return ar - br;
                        return sortByIdx(a, b);
                    }
                    const flow = __tmCompareTasksByDocFlow(a, b);
                    if (flow !== 0) return flow;
                    return sortByIdx(a, b);
                };
                const compareChildByDocFlow = (a, b) => {
                    const ad = getDocId(a);
                    const bd = getDocId(b);
                    if (ad && bd && ad !== bd) return compareRootByDocFlow(a, b);
                    const flow = __tmCompareTasksByDocFlow(a, b);
                    if (flow !== 0) return flow;
                    return sortByIdx(a, b);
                };
                const rootCompare = needDocFlowForKanban ? compareRootByDocFlow : sortByIdx;
                const childCompare = needDocFlowForKanban ? compareChildByDocFlow : sortByIdx;
                const completedRecentCompare = (a, b) => __tmCompareCompletedTasksRecentFirst(a, b, rootCompare);
                let columnCardRenderLimit = Number.POSITIVE_INFINITY;
                let columnRenderedCardCount = 0;
                let columnHasDeferredCards = false;
                let columnDeferredCardCount = 0;
                const treeWindow = __tmCreateKanbanProgressiveTreeWindow();
                const takeColumnCardRenderSlot = () => {
                    if (columnRenderedCardCount >= columnCardRenderLimit) {
                        columnHasDeferredCards = true;
                        columnDeferredCardCount++;
                        return false;
                    }
                    columnRenderedCardCount += 1;
                    return true;
                };

                const renderTree = (task, depthInCol, inheritedHideCompleted = false, inCompletedRootGroup = false, insideCollapsedTask = false) => {
                    const id = String(task?.id || '').trim();
                    const subtreeStart = columnRenderedCardCount;
                    const deferredStart = columnDeferredCardCount;
                    const reusedCount = treeWindow.reuse(id, columnCardRenderLimit - columnRenderedCardCount);
                    if (reusedCount !== null) {
                        columnRenderedCardCount += reusedCount;
                        return treeWindow.marker(id);
                    }
                    if (!insideCollapsedTask && !takeColumnCardRenderSlot()) return '';
                    const reusable = columnPatch?.reuseEnabled ? columnPatch.reuseCards?.get(id) : null;
                    if (reusable && reusable.columnKey === columnKey && reusable.sub === (depthInCol > 0)
                        // Standalone children can display the title of a filtered-out parent.
                        && !(columnPatch.previousColumns && !depthInCol && columnPatch.taskIds.has(getKanbanParentTaskId(task)))
                        && !insideCollapsedTask
                        && columnRenderedCardCount + reusable.count - 1 <= columnCardRenderLimit) {
                        columnRenderedCardCount += reusable.count - 1;
                        return `<div data-tm-kanban-reuse="${esc(id)}"></div>`;
                    }
                    const pid = getKanbanParentTaskId(task);
                    const parentInCol = !!(pid && map.has(pid));
                    const parent = pid
                        ? (
                            getRawKanbanTaskById(pid)
                            || globalThis.__tmTaskBoundary?.getTask?.(pid)
                            || null
                        )
                        : null;
                    const hideCompletedDescendants = __tmResolveHideCompletedDescendantsFlag(task, inheritedHideCompleted);

                    // 在标题看板模式下，如果子任务的 h2Id 与父任务的 h2Id 不同，说明子任务已经被拖到不同的标题下独立显示了
                    // 在文档分组模式下，如果子任务的 docId 与父任务的 docId 不同，说明子任务已经被拖到不同的文档下独立显示了
                    // 这两种情况下都不再显示父任务信息
                    let parentTxt = '';
                    if (!parentInCol && parent) {
                        const taskH2Id = String(task?.h2Id || '').trim();
                        const parentH2Id = String(parent?.h2Id || '').trim();
                        const taskDocId = String(task?.docId || task?.root_id || '').trim();
                        const parentDocId = String(parent?.docId || parent?.root_id || '').trim();
                        // 如果 h2Id 不同，说明已经被拖到不同标题，不显示父任务信息
                        // 如果 docId 不同，说明已经被拖到不同文档，不显示父任务信息
                        if ((taskH2Id && parentH2Id && taskH2Id !== parentH2Id) || (taskDocId && parentDocId && taskDocId !== parentDocId)) {
                            parentTxt = ''; // 已独立，不显示父任务
                        } else {
                            parentTxt = String(parent.content || '').trim();
                        }
                    }
                    const childList = (childrenByParent.get(id) || []).filter((child) => __tmShouldKeepChildTaskVisible(task, child, inheritedHideCompleted));
                    const collapsed = childList.length ? (__tmKanbanGetCollapsedSet().has(id) && !hasTomatoFocusDescendant(id)) : false;
                    const childrenHtml = childList.length
                        ? childList.map(ch => renderTree(
                            ch,
                            depthInCol + 1,
                            hideCompletedDescendants,
                            inCompletedRootGroup,
                            insideCollapsedTask || collapsed
                        )).join('')
                        : '';
                    const cardHtml = renderCard(
                        task,
                        depthInCol > 0,
                        depthInCol === 0 && !!pid,
                        parentTxt,
                        childrenHtml,
                        childList.length > 0,
                        inCompletedRootGroup
                    );
                    if (deferredStart === columnDeferredCardCount) treeWindow.remember(id, columnRenderedCardCount - subtreeStart);
                    return cardHtml;
                };

                const pinnedGroupLabelHtml = `<span style="display:inline-flex;align-items:center;gap:4px;min-width:0;color:var(--tm-pinned-color);"><span class="tm-checklist-group-pin-icon" style="transform:translateY(-1px);">${__tmRenderBadgeIcon('pin', 14)}</span><span>${__tmT("kernel.pin")}</span></span>`;
                const renderPinnedGroupTitle = (groupKey, count) => {
                    const isCollapsed = state.collapsedGroups?.has(groupKey);
                    return `
                        <div class="tm-kanban-group-title" data-group-key="${esc(groupKey)}" aria-expanded="${isCollapsed ? 'false' : 'true'}" onclick="tmToggleGroupCollapse('${escSq(groupKey)}', event)" style="background:${pinnedGroupBg};">
                            <span style="display:inline-flex;align-items:center;min-width:0;">
                                <span class="tm-group-toggle${isCollapsed ? ' tm-group-toggle--collapsed' : ''}" style="cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:16px;color:var(--tm-text-color);"><svg class="tm-group-toggle-icon" viewBox="0 0 16 16" width="16" height="16"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
                                <span>${pinnedGroupLabelHtml}</span>
                            </span>
                            <span class="tm-badge tm-badge--count">${Number(count) || 0}</span>
                        </div>
                    `;
                };

                const renderRoots = items => renderRootBatch(items, task => renderTree(task, 0), () => columnHasDeferredCards);
                const renderCompletedSubgroups = (groups) => groups.map((group) => {
                    const collapsed = state.collapsedGroups?.has(group.key) === true;
                    const title = group.kind === 'done-doc'
                        ? __tmRenderDocGroupLabel(group.docId, group.label)
                        : (group.kind === 'done-h2' ? __tmRenderHeadingLevelIconLabel(group.label, group.headingLevel) : esc(group.label));
                    const body = collapsed && progressiveKanbanRender ? '' : group.groups ? renderCompletedSubgroups(group.groups)
                        : renderRootBatch(group.items, task => renderTree(task, 0, false, true), () => columnHasDeferredCards);
                    if (progressiveKanbanRender && !collapsed && !body.trim()) return '';
                    return `<div class="tm-kanban-group tm-kanban-group--completed-subgroup">${renderGroupTitle(group.key, title, group.count, 'var(--tm-secondary-text)', { collapsed, indentCh: Math.max(0, group.depth - 1) * 2 })}${renderKanbanGroupItems(body, collapsed)}</div>`;
                }).join('');
                const renderCompletedTaskGroups = (items, parentKey) => renderCompletedSubgroups(getCompletedGroups(items, {
                    parentKey, aggregate: isAllTabsView, fallbackCompare: rootCompare,
                }));
                const renderCompletedRootGroup = () => {
                    if (!completedTailGroupEnabled || completedRoots.length === 0) return '';
                    const doneGroupKey = __tmBuildCompletedRootGroupKey(`kanban:${String(c.id || '').trim() || 'col'}`);
                    const doneCollapsed = __tmIsCompletedRootGroupCollapsed(doneGroupKey);
                    const doneTitle = `<span style="color:var(--tm-secondary-text);">${__tmT("calendar.completedTasks")}</span>`;
                    const doneBody = renderKanbanGroupItems(() => renderCompletedTaskGroups(completedRoots, doneGroupKey), doneCollapsed);
                    return `<div class="tm-kanban-group">${renderGroupTitle(doneGroupKey, doneTitle, completedRoots.length, 'var(--tm-secondary-text)', { collapsed: doneCollapsed })}${doneBody}</div>`;
                };
                const pinWithinKanbanGroups = !!SettingsStore.data.pinTasksWithinGroups
                    && !!(state.groupByDocName || state.groupByTaskName || state.groupByTime || kanbanQuadrantGrouping || quadrantBoardMode);
                const sortKanbanGroupItems = (items, compare) => {
                    const list = Array.isArray(items) ? items : [];
                    const fallbackCompare = typeof compare === 'function' ? compare : sortByIdx;
                    const ordered = pinWithinKanbanGroups && typeof __tmSortPinnedTasksFirst === 'function'
                        ? __tmSortPinnedTasksFirst(list, fallbackCompare) : list.sort(fallbackCompare);
                    return ordered;
                };

                let docGrouping;
                const prepareDocGrouping = () => {
                    const allPinned = [];
                    const rootByDoc = new Map();
                    roots.forEach(task => {
                        if (!pinWithinKanbanGroups && isPinned(task)) {
                            allPinned.push(task);
                            return;
                        }
                        const did = String(task?.root_id || '').trim() || '__unknown__';
                        if (!rootByDoc.has(did)) rootByDoc.set(did, []);
                        rootByDoc.get(did).push(task);
                    });
                    allPinned.sort(allowDocFlowForKanban ? __tmCompareTasksByDocFlow : sortByIdx);
                    const docIds = Array.from(rootByDoc.keys());
                    docIds.sort((a, b) => {
                        const ar = docRank.has(a) ? docRank.get(a) : 999999;
                        const br = docRank.has(b) ? docRank.get(b) : 999999;
                        if (ar !== br) return ar - br;
                        const a0 = rootByDoc.get(a)?.[0];
                        const b0 = rootByDoc.get(b)?.[0];
                        return getIdx(a0) - getIdx(b0);
                    });
                    return { allPinned, rootByDoc, docIds, orderedByDoc: new Map() };
                };
                const renderGroupedByDoc = (opt = {}) => {
                    const o = (opt && typeof opt === 'object') ? opt : {};
                    const showDocTitle = !o.hideDocTitle; // 是否显示文档标题行
                    const explicitHeadingIndent = Number(o.headingIndentCh);
                    const headingIndent = Number.isFinite(explicitHeadingIndent)
                        ? Math.max(0, explicitHeadingIndent)
                        : (showDocTitle && !o.headingMode ? 2 : 0); // 隐藏文档层后，标题分组不再按文档子级缩进
                    if (!docGrouping) docGrouping = prepareDocGrouping();
                    const { allPinned, rootByDoc, docIds, orderedByDoc } = docGrouping;
                    // 构建置顶分组 HTML
                    let resultHtml = '';
                    if (allPinned.length > 0) {
                        const pinnedGroupKey = `kanban_${c.id}_doc_pinned`;
                        const pinnedIsCollapsed = state.collapsedGroups?.has(pinnedGroupKey);
                        const pinnedBody = renderKanbanGroupItems(() => renderRoots(allPinned), pinnedIsCollapsed);
                        const pinnedTitle = renderPinnedGroupTitle(pinnedGroupKey, allPinned.length);
                        resultHtml += `<div class="tm-kanban-group">${pinnedTitle}${pinnedBody}</div>`;
                    }
                    if (groupByHeadingName) {
                        const groups = __tmBuildDocHeadingNameBuckets(docIds.flatMap(docId => rootByDoc.get(docId)));
                        return resultHtml + groups.map(({ key, label, headingLevel, items }) => {
                            const groupKey = `kanban_${c.id}_${key}`;
                            const collapsed = state.collapsedGroups?.has(groupKey);
                            const title = __tmRenderHeadingLevelIconLabel(label, headingLevel);
                            const body = renderKanbanGroupItems(() => renderRoots(sortKanbanGroupItems(items, needDocFlowForKanban ? compareRootByDocFlow : sortByIdx)), collapsed);
                            return `<div class="tm-kanban-group">${renderGroupTitle(groupKey, title, items.length, '')}${body}</div>`;
                        }).join('');
                    }
                    const docGroupsHtml = docIds.map((docId) => {
                        const items = rootByDoc.get(docId) || [];
                        const groupKey = `kanban_${c.id}_doc_${docId}`;
                        const isCollapsed = showDocTitle && state.collapsedGroups?.has(groupKey);
                        const docName = docNameById.get(docId) || __tmT("task.unknownDocument");
                        const labelColor = docId === '__unknown__' ? 'var(--tm-secondary-text)' : (__tmGetDocColorHex(docId, isDark) || 'var(--tm-group-doc-label-color)');
                        const title = `<span style="display:inline-flex;align-items:center;gap:6px;color:${labelColor};">${__tmRenderDocIcon(docId, { fallbackText: '📄', size: 14 })}<span>${API.renderTaskContentHtml(docName, docName)}</span></span>`;
                        // 在标题看板模式下，即使设置中没有启用 docH2SubgroupEnabled，也启用二级标题分组
                        const enableH2 = ((!!SettingsStore.data.docH2SubgroupEnabled || headingMode) && !o.forceNoHeading)
                            && hasDocHeading(docId, items);
                        let body = '';
                        if (isCollapsed && progressiveKanbanRender) {
                            // Skip the entire document before allocating any slots to its headings.
                            body = renderKanbanGroupItems('', true);
                        } else if (!enableH2) {
                            if (!orderedByDoc.has(docId)) orderedByDoc.set(docId,
                                sortKanbanGroupItems(items.slice(), allowDocFlowForKanban ? __tmCompareTasksByDocFlow : sortByIdx));
                            const groupItems = orderedByDoc.get(docId);
                            body = !showDocTitle && allPinned.length
                                ? renderUngroupedSection(`${groupKey}__ungrouped`, groupItems, renderRoots, docId)
                                : renderKanbanGroupItems(() => renderRoots(groupItems), isCollapsed, showDocTitle ? '' : docId);
                        } else {
                            const headingLevel = String(SettingsStore.data.taskHeadingLevel || 'h2').trim() || 'h2';
                            const headingLabelMap = { h1: __tmT("task.heading"), h2: __tmT("task.heading2"), h3: __tmT("task.heading3"), h4: __tmT("task.heading4"), h5: __tmT("task.heading5"), h6: __tmT("task.heading6") };
                            const noHeadingLabel = __tmT("calendar.no", { value1: headingLabelMap[headingLevel] || __tmT("calendar.title") });
                            const groups = getHeadingGroups(items, noHeadingLabel, list =>
                                sortKanbanGroupItems(list, allowDocFlowForKanban ? __tmCompareTasksByDocFlow : sortByIdx));
                            const h2Html = groups.map(({ bucket, tasks: bucketItems }) => {
                                const h2Key = `kanban_${c.id}_doc_${docId}__h2_${encodeURIComponent(String(bucket.key || 'label:__none__'))}`;
                                const h2Collapsed = state.collapsedGroups?.has(h2Key);
                                const h2Title = __tmRenderHeadingLevelIconLabel(String(bucket.label || ''), SettingsStore.data.taskHeadingLevel || 'h2', {
                                    style: 'color:var(--tm-secondary-text);'
                                });
                                const h2Body = renderKanbanGroupItems(() => renderRoots(bucketItems), h2Collapsed);
                                const actionHtml = o.showHeadingCreate
                                    ? renderHeadingGroupCreateAction(docId, String(bucket?.id || '').trim())
                                    : '';
                                const contextMenuAttrs = __tmBuildHeadingGroupContextMenuAttrs(docId, bucket.id);
                                return `<div class="tm-kanban-group">${renderGroupTitle(h2Key, h2Title, bucketItems.length, '', { indentCh: headingIndent, contextMenuAttrs, actionHtml })}${h2Body}</div>`;
                            }).join('');
                            body = renderKanbanGroupItems(h2Html, isCollapsed, showDocTitle ? '' : docId);
                        }
                        const dropOpt = (headingMode && isAllTabsView && o.dropDoc && docId !== '__unknown__')
                            ? { dropKind: 'doc', dropDocId: docId }
                            : {};
                        const wrapDrop = dropOpt.dropKind
                            ? ` data-tm-kb-drop-kind="${esc(dropOpt.dropKind)}" data-tm-kb-drop-doc="${esc(docId)}" ondragover="tmKanbanGroupDragOver(event)" ondragleave="tmKanbanGroupDragLeave(event)" ondrop="tmKanbanGroupDrop(event)"`
                            : '';
                        // 如果不显示文档标题，则只返回body部分（二级标题分组）
                        if (!showDocTitle) {
                            return body;
                        }
                        return `<div class="tm-kanban-group"${wrapDrop}>${renderGroupTitle(groupKey, title, items.length, labelColor, dropOpt)}${body}</div>`;
                    }).join('');
                    resultHtml += docGroupsHtml;
                    return resultHtml;
                };

                const renderGroupedByTime = () => {
                    // 辅助函数：检查任务是否被置顶
                    const isPinned = (t) => {
                        const p = t.pinned;
                        return p === true || p === 'true' || p === '1';
                    };
                    // 分组内置顶开启时，置顶任务留在所属分组；否则抽到全局置顶分组
                    const allPinned = pinWithinKanbanGroups ? [] : roots.filter(isPinned);
                    const allNormal = pinWithinKanbanGroups ? roots.slice() : roots.filter(t => !isPinned(t));
                    // 分别排序
                    allPinned.sort(needDocFlowForKanban ? compareRootByDocFlow : sortByIdx);
                    allNormal.sort(needDocFlowForKanban ? compareRootByDocFlow : sortByIdx);
                    // 构建结果
                    let resultHtml = '';
                    // 如果有置顶任务，先渲染置顶分组
                    if (allPinned.length > 0) {
                        const pinnedGroupKey = `kanban_${c.id}_time_pinned`;
                        const pinnedIsCollapsed = state.collapsedGroups?.has(pinnedGroupKey);
                        const pinnedBody = renderKanbanGroupItems(() => renderRoots(allPinned), pinnedIsCollapsed);
                        const pinnedTitle = renderPinnedGroupTitle(pinnedGroupKey, allPinned.length);
                        resultHtml += `<div class="tm-kanban-group">${pinnedTitle}${pinnedBody}</div>`;
                    }
                    // 对非置顶任务按时间分组
                    const gm = new Map();
                    allNormal.forEach(t => {
                        const info = getTimeGroup(t);
                        const key = String(info.key || 'pending');
                        if (!gm.has(key)) gm.set(key, { ...info, items: [] });
                        gm.get(key).items.push(t);
                    });
                    const groups = Array.from(gm.values()).sort((a, b) => {
                        const av = Number(a?.sortValue);
                        const bv = Number(b?.sortValue);
                        return (Number.isFinite(av) ? av : Infinity) - (Number.isFinite(bv) ? bv : Infinity);
                    });
                    const timeGroupsHtml = groups.map((g) => {
                        const groupKey = `kanban_${c.id}_time_${g.key}`;
                        const isCollapsed = state.collapsedGroups?.has(groupKey);
                        const color = getTimeGroupLabelColor(g);
                        const title = `<span style="color:${color};">${esc(g.label || '')}</span>`;
                        const items = sortKanbanGroupItems((Array.isArray(g.items) ? g.items : []).slice(), needDocFlowForKanban ? compareRootByDocFlow : sortByIdx);
                        const body = renderKanbanGroupItems(() => renderRoots(items), isCollapsed);
                        return `<div class="tm-kanban-group">${renderGroupTitle(groupKey, title, items.length, color)}${body}</div>`;
                    }).join('');
                    resultHtml += timeGroupsHtml;
                    return resultHtml;
                };

                const renderGroupedByQuadrant = () => {
                    // 辅助函数：检查任务是否被置顶
                    const isPinned = (t) => {
                        const p = t.pinned;
                        return p === true || p === 'true' || p === '1';
                    };
                    // 分组内置顶开启时，置顶任务留在所属分组；否则抽到全局置顶分组
                    const allPinned = pinWithinKanbanGroups ? [] : roots.filter(isPinned);
                    const allNormal = pinWithinKanbanGroups ? roots.slice() : roots.filter(t => !isPinned(t));
                    // 分别排序
                    allPinned.sort(needDocFlowForKanban ? compareRootByDocFlow : sortByIdx);
                    // 构建结果
                    let resultHtml = '';
                    // 如果有置顶任务，先渲染置顶分组
                    if (allPinned.length > 0) {
                        const pinnedGroupKey = `kanban_${c.id}_quadrant_pinned`;
                        const pinnedIsCollapsed = state.collapsedGroups?.has(pinnedGroupKey);
                        const pinnedBody = renderKanbanGroupItems(() => renderRoots(allPinned), pinnedIsCollapsed);
                        const pinnedTitle = renderPinnedGroupTitle(pinnedGroupKey, allPinned.length);
                        resultHtml += `<div class="tm-kanban-group">${pinnedTitle}${pinnedBody}</div>`;
                    }
                    // 对非置顶任务按四象限分组
                    const gm = new Map();
                    quadrantRules.forEach(r => {
                        const id = String(r?.id || '').trim();
                        if (!id) return;
                        gm.set(id, { rule: r, items: [] });
                    });
                    const unmatchedKey = '__unmatched__';
                    gm.set(unmatchedKey, { rule: { id: unmatchedKey, name: '未匹配四象限', color: '' }, items: [] });
                    allNormal.forEach(t => {
                        const rule = resolveQuadrantRule(t);
                        const key = String(rule?.id || unmatchedKey);
                        if (!gm.has(key)) gm.set(key, { rule: rule || { id: key, name: key, color: '' }, items: [] });
                        gm.get(key).items.push(t);
                    });
                    const orderKeys = [...quadrantOrder, ...Array.from(gm.keys()).filter(k => !quadrantOrder.includes(k) && k !== unmatchedKey), unmatchedKey];
                    const quadrantGroupsHtml = orderKeys
                        .filter(k => gm.has(k) && (gm.get(k).items || []).length > 0)
                        .map((k) => {
                            const g = gm.get(k);
                            const rule = g.rule || {};
                            const groupKey = `kanban_${c.id}_quadrant_${String(rule.id || k)}`;
                            const isCollapsed = state.collapsedGroups?.has(groupKey);
                            const color = quadrantColorMap[String(rule.color || '')] || 'var(--tm-text-color)';
                            const title = `<span style="color:${color};">${esc(globalThis.__taskHorizonHostBridge.i18n.builtinName('rule', rule) || k)}</span>`;
                            const items = sortKanbanGroupItems((Array.isArray(g.items) ? g.items : []).slice(), needDocFlowForKanban ? compareRootByDocFlow : sortByIdx);
                            const body = renderKanbanGroupItems(() => renderRoots(items), isCollapsed);
                            return `<div class="tm-kanban-group">${renderGroupTitle(groupKey, title, items.length, color)}${body}</div>`;
                        })
                        .join('');
                    resultHtml += quadrantGroupsHtml;
                    return resultHtml;
                };

                const renderGroupedByTaskName = () => {
                    // 辅助函数：检查任务是否被置顶
                    const isPinned = (t) => {
                        const p = t.pinned;
                        return p === true || p === 'true' || p === '1';
                    };
                    // 分组内置顶开启时，置顶任务留在所属分组；否则抽到全局置顶分组
                    const allPinned = pinWithinKanbanGroups ? [] : roots.filter(isPinned);
                    const allNormal = pinWithinKanbanGroups ? roots.slice() : roots.filter(t => !isPinned(t));
                    // 分别排序
                    allPinned.sort(sortByIdx);
                    // 构建结果
                    let resultHtml = '';
                    // 如果有置顶任务，先渲染置顶分组
                    if (allPinned.length > 0) {
                        const pinnedGroupKey = `kanban_${c.id}_task_pinned`;
                        const pinnedIsCollapsed = state.collapsedGroups?.has(pinnedGroupKey);
                        const pinnedBody = renderKanbanGroupItems(() => renderRoots(allPinned), pinnedIsCollapsed);
                        const pinnedTitle = renderPinnedGroupTitle(pinnedGroupKey, allPinned.length);
                        resultHtml += `<div class="tm-kanban-group">${pinnedTitle}${pinnedBody}</div>`;
                    }
                    // 对非置顶任务按任务名分组
                    const gm = new Map();
                    allNormal.forEach(t => {
                        const content = String(t?.content || '').trim();
                        if (!content) return;
                        if (!gm.has(content)) gm.set(content, { content, items: [] });
                        gm.get(content).items.push(t);
                    });
                    const groups = Array.from(gm.values()).sort((a, b) => String(a.content || '').localeCompare(String(b.content || ''), 'zh-CN'));
                    const taskNameGroupsHtml = groups.map((g) => {
                        const safeContent = String(g.content || '').replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
                        const groupKey = `kanban_${c.id}_task_${safeContent}`;
                        const isCollapsed = state.collapsedGroups?.has(groupKey);
                        // 计算该分组中所有任务的文档颜色
                        const docIds = [...new Set(g.items.map(t => t.root_id).filter(Boolean))];
                        let groupDocColor = '';
                        if (docIds.length === 1) {
                            groupDocColor = docIds[0] === '__unknown__' ? '' : (__tmGetDocColorHex(docIds[0], isDark) || '');
                        }
                        const color = groupDocColor || 'var(--tm-primary-color)';
                        const title = `<span style="color:${color};">📝 ${esc(g.content || '')}</span>`;
                        const items = sortKanbanGroupItems((Array.isArray(g.items) ? g.items : []).slice(), sortByIdx);
                        const body = renderKanbanGroupItems(() => renderRoots(items), isCollapsed);
                        return `<div class="tm-kanban-group">${renderGroupTitle(groupKey, title, g.items.length, color)}${body}</div>`;
                    }).join('');
                    resultHtml += taskNameGroupsHtml;
                    return resultHtml;
                };

                let listHtml = '';
                // 辅助函数：检查任务是否被置顶
                const isPinned = (t) => {
                    const p = t.pinned;
                    return p === true || p === 'true' || p === '1';
                };
                const renderDoneColumnList = () => {
                    const doneColumnKey = __tmBuildCompletedRootGroupKey(`kanban:${String(c.id || '').trim() || 'done-column'}`);
                    return renderCompletedTaskGroups(roots, doneColumnKey);
                };
                // 辅助函数：渲染不分组模式下的看板内容（带置顶分组）
                let ungroupedOrder;
                const renderUngroupedWithPinned = () => {
                    if (!ungroupedOrder) {
                        const compare = needDocFlowForKanban ? compareRootByDocFlow : sortByIdx;
                        ungroupedOrder = {
                            allPinned: roots.filter(isPinned).sort(compare),
                            allNormal: roots.filter(task => !isPinned(task)).sort(compare),
                        };
                    }
                    const { allPinned, allNormal } = ungroupedOrder;
                    // 构建结果
                    let result = '';
                    // 如果有置顶任务，先渲染置顶分组
                    if (allPinned.length > 0) {
                        const pinnedGroupKey = `kanban_${c.id}_ungrouped_pinned`;
                        const pinnedIsCollapsed = state.collapsedGroups?.has(pinnedGroupKey);
                        const pinnedBody = renderKanbanGroupItems(() => renderRoots(allPinned), pinnedIsCollapsed);
                        const pinnedTitle = renderPinnedGroupTitle(pinnedGroupKey, allPinned.length);
                        result += `<div class="tm-kanban-group">${pinnedTitle}${pinnedBody}</div>`;
                    }
                    if (allNormal.length) {
                        result += allPinned.length
                            ? renderUngroupedSection(`kanban_${c.id}_ungrouped`, allNormal, renderRoots)
                            : renderRoots(allNormal);
                    }
                    return result;
                };
                // 列头和分组徽标统一只统计根卡片，嵌套子任务由父任务进度表示。
                const count = roots.length + completedRoots.length;
                const { kind, columnKey } = columnInfo[index];
                const columnProgress = progressByColumn.get(String(c.id)) || { total: 0, done: 0 };
                if (previewColumns) previewColumns.set(columnKey, { tasks: list0, progress: columnProgress.snapshotTasks,
                    total: columnProgress.total, done: columnProgress.done });
                // A different interleaving of tasks across lanes need not move any
                // card. Compare the renderer's own membership, including deferred lanes.
                if (columnPatch?.previousColumns) {
                    const oldColumn = columnPatch.previousColumns.get(columnKey);
                    const previous = oldColumn?.tasks;
                    let moved = !previous || previous.length !== list0.length || list0.some((task, i) => previous[i].id !== task.id);
                    if (!moved && allowDocFlowForKanban && list0.length > 1 && list0.some((task, i) => previous[i].docSeq !== task.docSeq)) {
                        // The filtered array can stay in the same order while the renderer
                        // sorts roots or nested children by document position.
                        const oldFlow = previous.slice().sort(compareRootByDocFlow);
                        moved = list0.slice().sort(compareRootByDocFlow).some((task, i) => oldFlow[i].id !== task.id);
                    }
                    if (moved) {
                        columnPatch.columnKeys.add(columnKey);
                        columnPatch.reorderedColumns = (columnPatch.reorderedColumns || 0) + 1;
                    }
                    if (showColumnProgress && (oldColumn?.total !== columnProgress.total || oldColumn?.done !== columnProgress.done)) {
                        columnPatch.columnKeys.add(columnKey);
                    }
                }
                const isColumnCollapsed = kanbanCollapsedColumnKeys.has(columnKey);
                // Use the renderer's own membership rules for the destination;
                // the caller supplies source columns from the mounted cards.
                const changedTasks = columnPatch
                    ? list0.filter((task) => columnPatchTaskIds.has(String(task?.id || '').trim())
                        || columnPatch.docIds?.has(String(task?.root_id || task?.docId || '').trim()))
                    : [];
                changedTasks.forEach((task) => columnPatch.matchedTaskIds.add(String(task.id).trim()));
                const renderThisColumn = !columnPatch
                    || columnPatch.columnKeys.has(columnKey)
                    || changedTasks.length > 0
                    || Array.from(columnPatch.mountedIdsByColumn?.get(columnKey) || [])
                        .some((id) => columnPatchTaskIds.has(id));
                let columnOrderPrepared = false;
                const prepareColumnOrder = () => {
                    if (columnOrderPrepared) return;
                    roots.sort(isCompletedStatusCol ? completedRecentCompare : rootCompare);
                    completedRoots.sort(completedRecentCompare);
                    childrenByParent.forEach(arr => sortKanbanItemsByCurrentRule(arr, childCompare));
                    columnOrderPrepared = true;
                };
                const renderColumnListHtml = (limit = Number.POSITIVE_INFINITY, delta = false) => {
                    treeWindow.begin(delta);
                    const rawLimit = Number(limit);
                    if (Number.isFinite(rawLimit) && rawLimit <= 0) {
                        const hasDeferredCards = roots.length > 0 || completedRoots.length > 0;
                        return {
                            html: '',
                            hasMore: hasDeferredCards,
                            rendered: 0,
                        };
                    }
                    prepareColumnOrder();
                    columnCardRenderLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.round(rawLimit)) : Number.POSITIVE_INFINITY;
                    columnRenderedCardCount = 0;
                    columnHasDeferredCards = false;
                    columnDeferredCardCount = 0;
                    let html = '';
                    // 标题看板模式下，也支持按文档/时间/四象限/任务名分组
                    if (isCompletedStatusCol) {
                        html = renderDoneColumnList();
                    } else if (headingNameColumns) {
                        html = pinWithinKanbanGroups
                            ? renderRoots(sortKanbanGroupItems(roots.slice(), needDocFlowForKanban ? compareRootByDocFlow : sortByIdx))
                            : renderUngroupedWithPinned();
                    } else if (timeBoardMode && kanbanQuadrantGrouping) {
                        html = renderGroupedByQuadrant();
                    } else if (timeBoardMode && state.groupByDocName) {
                        html = renderGroupedByDoc(isAllTabsView ? {} : { hideDocTitle: true });
                    } else if (timeBoardMode && state.groupByTaskName) {
                        html = renderGroupedByTaskName();
                    } else if (timeBoardMode) {
                        html = roots.length ? renderUngroupedWithPinned() : '';
                    } else if (headingMode && state.groupByDocName && isAllTabsView) {
                        html = renderGroupedByDoc({ dropDoc: true, forceNoHeading: false, hideDocTitle: true, headingMode: true, showHeadingCreate: true });
                    } else if (headingMode && state.groupByDocName) {
                        html = renderGroupedByDoc({ dropDoc: false, forceNoHeading: true, hideDocTitle: true, headingMode: false });
                    } else if (headingMode && state.groupByTime) {
                        html = renderGroupedByTime();
                    } else if (headingMode && kanbanQuadrantGrouping) {
                        html = renderGroupedByQuadrant();
                    } else if (headingMode && state.groupByTaskName) {
                        html = renderGroupedByTaskName();
                    } else if (headingMode) {
                        html = roots.length ? renderUngroupedWithPinned() : '';
                    } else if (kanbanQuadrantGrouping) {
                        html = renderGroupedByQuadrant();
                    } else if (state.groupByDocName) {
                        html = renderGroupedByDoc(isAllTabsView ? {} : { hideDocTitle: true });
                    } else if (state.groupByTaskName) {
                        html = renderGroupedByTaskName();
                    } else if (state.groupByTime) {
                        html = renderGroupedByTime();
                    } else {
                        html = roots.length ? renderUngroupedWithPinned() : '';
                    }
                    html += renderCompletedRootGroup();
                    return {
                        html: treeWindow.compact(html),
                        hasMore: columnHasDeferredCards,
                        rendered: columnRenderedCardCount,
                    };
                };
                const initialColumnVisible = isInitialColumnVisible(isColumnCollapsed);
                let progressiveColumnLimit = initialLimit(columnKey, initialColumnVisible);
                if (columnPatch && renderThisColumn && progressiveColumnLimit > 0 && !columnPatch.preserveWindow) {
                    const mountedIds = columnPatch.mountedIdsByColumn?.get(columnKey);
                    progressiveColumnLimit += changedTasks.filter((task) => !mountedIds?.has(String(task.id))).length;
                }
                if (columnPatch && !renderThisColumn) {
                    // Keep the current DOM window and rebuild only its lazy
                    // continuation against the new task projection.
                    progressiveColumnLimit = Number(columnPatch.mountedLimits.get(columnKey)) || 0;
                }
                const initialColumnRender = renderThisColumn
                    ? renderColumnListHtml(progressiveColumnLimit)
                    : { html: '', rendered: progressiveColumnLimit, hasMore: list0.length > 0 };
                listHtml = initialColumnHtml(initialColumnRender);
                if (renderThisColumn) treeWindow.commit();
                if (progressiveKanbanRender && initialColumnRender.hasMore) {
                    __tmRegisterKanbanProgressiveColumn(kanbanProgressiveJob, {
                        key: columnKey,
                        loaded: initialColumnRender.rendered > 0,
                        loadNextBatch: (modalEl, loadOptions = {}) => {
                            if (!__tmIsProgressiveViewRenderCurrent(kanbanProgressiveJob, 'kanban')) return { done: true };
                            if (loadOptions.__tmQueuedCommit !== true && globalThis.__tmIsViewDomCommitBlocked?.('kanban')) {
                                globalThis.__tmQueueViewDomCommit?.('kanban', () => {
                                    const queuedResult = kanbanProgressiveJob.columns
                                        ?.find((entry) => String(entry?.key || '').trim() === columnKey)
                                        ?.loadNextBatch?.(modalEl, { __tmQueuedCommit: true });
                                    if (queuedResult?.retry) {
                                        try { __tmScheduleKanbanProgressiveViewportCheck(kanbanProgressiveJob, 0); } catch (e) {}
                                    }
                                    return true;
                                }, { reason: 'kanban-scroll-progressive' });
                                return { done: false, retry: true };
                            }
                            const nextLimit = progressiveColumnLimit + nextBatchSize(columnKey);
                            kanbanProjectedTaskById.clear();
                            titleStyleBatch = {};
                            const nextColumnRender = renderColumnListHtml(nextLimit, true);
                            const modal = modalEl instanceof Element ? modalEl : state.modal;
                            const column = Array.from(modal?.querySelectorAll?.('.tm-kanban-col') || [])
                                .find((item) => String(item?.getAttribute?.('data-col-key') || '').trim() === columnKey);
                            const body = column?.querySelector?.('.tm-kanban-col-body');
                            // The shell can be replaced between scheduling and execution. Keep the
                            // column pending so the newly bound viewport loader can retry it.
                            if (!(body instanceof HTMLElement)) return { done: false, retry: true };
                            const patchResult = globalThis.__tmPatchKanbanProgressiveColumn?.(
                                body,
                                nextColumnRender.html || `<div class="tm-kanban-empty">${__tmT("ai.empty")}</div>`,
                                { delta: true, renderFallback: () => renderColumnListHtml(nextLimit).html }
                            );
                            if (!patchResult?.ok) return { done: false, retry: true };
                            treeWindow.commit();
                            progressiveColumnLimit = nextLimit;
                            try { __tmSyncKanbanBottomNavAvoidance(modal); } catch (e) {}
                            if (String(state.searchKeyword || '').trim()) {
                                const highlightRoots = patchResult.replaced
                                    ? [body]
                                    : (Array.isArray(patchResult.addedNodes) ? patchResult.addedNodes : []);
                                highlightRoots.forEach((root) => {
                                    try { globalThis.__tmApplySearchHighlights?.(root, state.searchKeyword); } catch (e) {}
                                });
                            }
                            return { done: !nextColumnRender.hasMore };
                        },
                    });
                }
                if (headingMode && !isDoneCol && kind === 'doc' && !isColumnCollapsed
                    && !initialColumnRender.hasMore && !String(listHtml || '').trim()) {
                    return '';
                }
                if (columnPatch) {
                    if (renderThisColumn || columnPatch.existingColumnKeys.has(columnKey)) {
                        columnPatch.resultColumnKeys.push(columnKey);
                    }
                    if (!renderThisColumn) return '';
                }
                const title = isDoneCol
                    ? __tmT("calendar.done")
                    : (quadrantBoardMode
                    ? c.name
                    : (timeBoardMode
                    ? c.name
                    : (headingMode
                    ? (kind === 'doc' ? `📄 ${c.name}` : c.name)
                    : (c.id === '__done__' ? __tmT("calendar.done") : c.id === 'todo' ? `🗂️ ${c.name}` : c.name))));
                const columnTitle = headingMode && !isDoneCol
                    ? API.getTaskTitlePresentation(c?.name, c?.name)
                    : { html: esc(String(c?.name || '')), text: String(c?.name || '') };
                const dataAttrs = kind === 'heading-name' ? `data-kind="heading-name"`
                    : isDoneCol ? `data-kind="status" data-status="__done__"`
                    : (quadrantBoardMode
                    ? `data-kind="quadrant" data-quadrant="${esc(String(c?.id || '').trim())}"`
                    : (timeBoardMode
                        ? `data-kind="time" data-time="${esc(c.id)}"`
                        : (headingMode
                            ? (kind === 'doc'
                                ? `data-kind="doc" data-doc="${esc(String(c?.id || '').trim())}"`
                                : `data-kind="heading" data-doc="${esc(String(c?.docId || '').trim())}" data-heading="${esc(String(c?.headingId || '__none__').trim())}"`)
                            : `data-kind="status" data-status="${esc(c.id)}"`)));
                const colTintBg = getKanbanColumnTint(c?.color);
                const colTitleColor = String(c?.color || '').trim() || 'var(--tm-text-color)';
                const colStyleBase = kanbanFillColumns
                    ? `flex:1 0 ${kanbanColW}px;min-width:${kanbanColW}px;max-width:none;`
                    : `width:${kanbanColW}px;min-width:${kanbanColW}px;max-width:${kanbanColW}px;`;
                const colStyle = `${colStyleBase}--tm-kanban-create-color:${colTitleColor};${kanbanAppearance === 'lanes' ? `--tm-kanban-lane-color:${String(c?.color || '').trim() || 'var(--tm-primary-color)'};` : ''}${colTintBg ? `--tm-kanban-col-tint:${colTintBg};` : ''}`;
                const progressDocId = showColumnProgress && kind === 'doc' ? String(c.id) : '';
                const progressPercent = showColumnProgress ? __tmGetProjectProgressPercent(columnProgress, progressDocId) : 0;
                const progressLabel = columnProgress.total ? __tmT("calendar.projectProgress", { progressPercent: progressPercent }) : __tmT("calendar.noTasks");
                const progressTextHtml = showColumnProgress ? `<span class="tm-kanban-col-completion" title="${esc(progressLabel)}">${progressPercent}%</span>` : '';
                const progressBarHtml = showColumnProgress ? `<div class="tm-kanban-col-progress" data-progress-doc="${esc(progressDocId)}" data-progress-key="${esc(c.id)}" data-progress-total="${columnProgress.total}" data-progress-done="${columnProgress.done}" data-progress-none-label="${esc(noHeadingLabel)}" role="progressbar" aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.doneprogress", { name: columnTitle.text })}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progressPercent}" aria-valuetext="${esc(progressLabel)}" title="${esc(progressLabel)}" style="--tm-kanban-completion:${progressPercent / 100}"><span></span></div>` : '';
                const docIdForTitle = String(c?.docId || c?.id || '').trim();
                const headingDocId = String(c?.docId || '').trim();
                const headingIdForCreate = String(c?.headingId || '__none__').trim() || '__none__';
                const statusIdForCreate = String(c?.id || '').trim();
                const statusDocIdForCreate = (!headingMode && !isAllTabsView)
                    ? String(state.activeDocId || '').trim()
                    : '';
                const timeDateForCreate = timeBoardMode && !isDoneCol ? __tmNormalizeDateOnly(c?.createDate || '') : '';
                const timeDocIdForCreate = (timeBoardMode && !isDoneCol && !isAllTabsView && !__tmIsOtherBlockTabId(state.activeDocId))
                    ? String(state.activeDocId || '').trim()
                    : '';
                const canOpenDocFromTitle = headingMode && !isDoneCol && kind === 'doc' && docIdForTitle && docIdForTitle !== '__unknown__';
                const canQuickAddToDoc = headingMode && isAllTabsView && !isDoneCol && kind === 'doc' && docIdForTitle && docIdForTitle !== '__unknown__';
                const canCreateInHeading = headingMode && !isAllTabsView && !isDoneCol && kind === 'heading' && !!headingDocId;
                const headingContextMenuAttrs = headingMode && !isDoneCol && kind === 'heading'
                    ? __tmBuildHeadingGroupContextMenuAttrs(headingDocId, headingIdForCreate)
                    : '';
                const canQuickAddToStatus = !headingMode && !timeBoardMode && !quadrantBoardMode && !isDoneCol && !!statusIdForCreate;
                const canQuickAddToTimeDate = timeBoardMode && !isDoneCol && !!timeDateForCreate;
                const titleContentHtml = timeBoardMode && !isDoneCol
                    ? `<span>${String(c?.labelHtml || '').trim() || esc(String(c?.name || ''))}</span>`
                    : (headingMode && !isDoneCol && kind === 'doc'
                    ? `${__tmRenderDocIcon(docIdForTitle, { fallbackText: '📄', size: 14 })}<span>${columnTitle.html}</span>`
                    : (headingMode && !isDoneCol && (kind === 'heading' || kind === 'heading-name')
                        ? `${__tmRenderHeadingLevelInlineIcon(c?.headingLevel || SettingsStore.data.taskHeadingLevel || 'h2', { size: 14 })}<span>${columnTitle.html}</span>`
                        : esc(title)));
                const titleTextHtml = canOpenDocFromTitle
                    ? `<button type="button" class="tm-kanban-col-title-text tm-kanban-col-title-text--link" title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.goToDocument", { name: columnTitle.text })}" onclick="event.preventDefault();event.stopPropagation();tmOpenDocById('${escSq(docIdForTitle)}');">${titleContentHtml}</button>`
                    : `<span class="tm-kanban-col-title-text" title="${esc(columnTitle.text)}">${titleContentHtml}</span>`;
                const navLabel = String(isDoneCol ? __tmT("ai.completed") : (columnTitle.text || title || '')).trim();
                kanbanBoardNavItems.push({
                    key: columnKey,
                    label: navLabel,
                    title: navLabel,
                    color: colTitleColor,
                    count,
                });
                const headerActionsHtml = `
                    <div class="tm-kanban-col-header-actions" onclick="event.stopPropagation()">
                        ${progressTextHtml}
                        ${canQuickAddToDoc
                            ? `<button class="tm-group-create-btn tm-kanban-create-btn tm-kanban-col-add"
                                       type="button"
                                       title="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                       aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                       onpointerdown="event.stopPropagation()"
                                       onclick="event.preventDefault();event.stopPropagation();tmQuickAddOpenForDoc('${escSq(docIdForTitle)}');">
                                    ${__tmRenderLucideIcon('plus')}
                                </button>`
                            : ''}
                        ${canQuickAddToStatus
                            ? `<button class="tm-group-create-btn tm-kanban-create-btn tm-kanban-col-add"
                                       type="button"
                                       title="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                       aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                       onpointerdown="event.stopPropagation()"
                                       onclick="event.preventDefault();event.stopPropagation();tmQuickAddOpenForPreset('${escSq(statusDocIdForCreate)}','${escSq(statusIdForCreate)}');">
                                    ${__tmRenderLucideIcon('plus')}
                                </button>`
                            : ''}
                        ${canQuickAddToTimeDate
                            ? `<button class="tm-group-create-btn tm-kanban-create-btn tm-kanban-col-add"
                                       type="button"
                                       title="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                       aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("common.newTask")}"
                                       onpointerdown="event.stopPropagation()"
                                       onclick="event.preventDefault();event.stopPropagation();tmQuickAddOpenForPreset('${escSq(timeDocIdForCreate)}','', '${escSq(timeDateForCreate)}');">
                                    ${__tmRenderLucideIcon('plus')}
                                </button>`
                            : ''}
                        ${canCreateInHeading
                            ? `<button class="tm-group-create-btn tm-kanban-create-btn tm-kanban-col-add"
                                       type="button"
                                       title="${globalThis.__taskHorizonHostBridge.i18n.html("task.newTaskUnderThisHeading")}"
                                       aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("task.newTaskUnderThisHeading")}"
                                       onpointerdown="event.stopPropagation()"
                                       onclick="event.preventDefault();event.stopPropagation();tmCreateTaskForHeadingGroup('${escSq(headingDocId)}','${escSq(headingIdForCreate)}', event)">
                                    ${__tmRenderLucideIcon('plus')}
                                </button>`
                            : ''}
                        ${timeBoardMode ? (() => {
                            const durationSum = __tmCalcGroupDurationText(list0, { skipNonEmptyStatus: true });
                            return durationSum ? `<span class="tm-badge tm-badge--duration tm-badge--kanban-time-duration" style="color:${esc(colTitleColor)};"><span class="tm-badge__icon">${__tmRenderBadgeIcon('chart-column')}</span>${esc(durationSum)}</span>` : '';
                        })() : ''}
                        <button class="tm-kanban-col-collapse"
                                type="button"
                                title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.collapseBoardColumn")}"
                                aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.collapseBoardColumn2", { name: c.name })}"
                                onclick="tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)">
                            ${__tmRenderLucideIcon('arrows-in-line-horizontal')}
                        </button>
                    </div>
                `;
                const titleHtml = `
                    <div class="tm-kanban-col-title" style="color:${esc(colTitleColor)};">
                        ${titleTextHtml}
                        <span class="tm-badge tm-badge--count">${count}</span>
                        ${headerActionsHtml}
                    </div>
                `;
                const collapsedTitle = isDoneCol ? __tmT("ai.completed") : String(c?.name || title || '').trim();
                const collapsedIconInnerHtml = headingMode && !isDoneCol && kind === 'doc'
                    ? __tmRenderDocIcon(docIdForTitle, { fallbackText: '📄', size: 14 })
                    : '';
                const collapsedIconHtml = collapsedIconInnerHtml
                    ? `<span class="tm-kanban-col-collapsed-icon" aria-hidden="true">${collapsedIconInnerHtml}</span>`
                    : '';
                return `
                    <div class="tm-kanban-col${isColumnCollapsed ? ' tm-kanban-col--collapsed' : ''}" ${dataAttrs} data-col-key="${esc(columnKey)}" style="${colStyle}" ondragover="tmKanbanDragOver(event)" ondragleave="tmKanbanDragLeave(event)" ondrop="tmKanbanDrop(event)">
                        ${progressBarHtml}
                        <div class="tm-kanban-col-header" data-tm-kanban-column-expanded-content${isColumnCollapsed ? ' hidden' : ''}${headingContextMenuAttrs}>
                            ${titleHtml}
                        </div>
                        <div class="tm-kanban-col-header tm-kanban-col-header--collapsed"
                             data-tm-kanban-column-collapsed-content${isColumnCollapsed ? '' : ' hidden'}${headingContextMenuAttrs}
                             style="color:${esc(colTitleColor)};"
                             title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn", { collapsedTitle: collapsedTitle })}"
                             role="button"
                             tabindex="0"
                             aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn", { collapsedTitle: collapsedTitle })}"
                             onclick="tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)"
                             onkeydown="if(event.key==='Enter'||event.key===' '){tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)}">
                            <div class="tm-kanban-col-collapsed-label">
                                ${collapsedIconHtml}
                                <span class="tm-kanban-col-collapsed-title">${esc(collapsedTitle)}</span>
                                <span class="tm-badge tm-badge--count">${count}</span>
                                ${progressTextHtml}
                            </div>
                            <button class="tm-kanban-col-collapse tm-kanban-col-collapse--expand"
                                    type="button"
                                    title="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn2")}"
                                    aria-label="${globalThis.__taskHorizonHostBridge.i18n.html("calendar.expandBoardColumn", { collapsedTitle: collapsedTitle })}"
                                    onclick="tmKanbanToggleColumnCollapse('${escSq(columnKey)}', event)">
                                ${__tmRenderLucideIcon('arrows-out-line-horizontal')}
                            </button>
                        </div>
                        <div class="tm-kanban-col-body" data-tm-kanban-column-expanded-content${isColumnCollapsed ? ' hidden' : ''} ondragover="tmKanbanDragOver(event)" ondragleave="tmKanbanDragLeave(event)" ondrop="tmKanbanDrop(event)">
                            ${listHtml || `<div class="tm-kanban-empty">${__tmT("ai.empty")}</div>`}
                        </div>
                    </div>
                `;
            }).join('');
            const kanbanBoardNavHtml = renderKanbanBoardNavHtml(kanbanBoardNavItems);
            if (columnPatch) {
                columnPatch.handled = true;
                return colsHtml;
            }
            if (!progressiveKanbanRender) {
                __tmKanbanColsHtmlCache = { key: kanbanColsCacheKey, html: colsHtml, navHtml: kanbanBoardNavHtml };
            }

            return renderKanbanShell(colsHtml, kanbanBoardNavHtml);
        };


        return __tmRenderKanbanBodyHtml();
    }

    function __tmBuildRenderSceneCalendarBodyHtml(options = {}) {
        const opts = (options && typeof options === 'object') ? options : {};
        const bodyAnimClass = String(opts.bodyAnimClass || '');
        const __tmRenderCalendarBodyHtml = () => {
            return `
                <div class="tm-body tm-body--calendar${bodyAnimClass}">
                    <div id="tmCalendarRoot" class="tm-calendar-root"></div>
                </div>
            `;
        };


        return __tmRenderCalendarBodyHtml();
    }
