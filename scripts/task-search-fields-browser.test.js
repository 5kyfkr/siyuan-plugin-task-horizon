'use strict';

// Production search UI, matching, hydration and highlighting; only host reads/persistence are stubbed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const stores = read('src/task-horizon/main/10-stores-rules-and-cache.js');
const services = read('src/task-horizon/main/20-api-and-runtime-services.js');
const dialogs = read('src/task-horizon/main/30-dialogs-and-ui-foundation.js');
const shell = read('src/task-horizon/main/render/45-render-shell-controls-and-resize.js');
function extract(source, name) {
    const start = source.search(new RegExp(`    (?:async )?function ${name}\\(`));
    const end = source.indexOf('\n    }', start);
    assert.ok(start >= 0 && end > start, name);
    return source.slice(start, end + 6);
}
const production = [
    shell.slice(shell.indexOf('    const __tmManagerActionRoots ='), shell.indexOf('    function __tmClearTimelineTodayIndicatorTimer(')),
    ...[
        '__tmNormalizeCustomFieldId', '__tmParseCustomFieldColumnKey', '__tmGetTaskSearchFieldOptions', '__tmGetTaskSearchFields',
        '__tmNormalizeCustomFieldIdList', '__tmNormalizeCustomFieldValue', '__tmGetTaskCustomFieldValue',
        '__tmGetTaskCustomFieldRawValues', '__tmNormalizeTaskCustomFieldValues', '__tmHasLoadedCustomFields', '__tmHydrateMissingRuntimeCustomFields',
        '__tmStableSettingsJsonValue', '__tmRememberSmallCache',
    ].map((name) => extract(stores, name)),
    ...[
        '__tmGetTaskRemarkSearchText', '__tmTaskRemarkMatchesSearch', '__tmGetTaskSearchFieldText',
        '__tmTaskMatchesSearch', '__tmBuildTaskSearchSnippet', '__tmEscapeSearchHighlightRegex',
        '__tmClearSearchHighlights', '__tmShouldSkipSearchHighlightTextNode',
        '__tmApplySearchHighlightToTextNode', '__tmApplySearchHighlights',
    ].map((name) => extract(services, name)),
    services.slice(services.indexOf('    const __tmTooltipAttrsCache ='), services.indexOf('    function __tmBindFloatingTooltipsAfterLocalRerender(')),
    extract(dialogs, '__tmNormalizeLucideIconName'),
    dialogs.slice(dialogs.indexOf('    const __tmPhosphorBoldPaths ='), dialogs.indexOf('    function __tmLucideIconSvg(')),
    extract(dialogs, '__tmPhosphorBoldSvg'),
    dialogs.slice(dialogs.indexOf('    function __tmGetInlineSearchInput('), dialogs.indexOf('    async function __tmLoadValidatedDocGroupSnapshot(')),
].join('\n');

(async () => {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
        await page.setContent('<main class="tm-tab-root"><section id="host"><div class="tm-main-stage"><h2>任务</h2><div id="results"></div></div></section></main>');
        await page.addStyleTag({ content: read('task-horizon.css') });
        // Simulate host/theme disclosure styling; the scope control must remain an ordinary icon button.
        await page.addStyleTag({ content: 'summary{list-style:disclosure-closed!important}summary::before{content:"\u25b6"!important;position:absolute;left:-6px;color:var(--b3-theme-primary)}' });
        await page.addStyleTag({ content: ':root{--b3-theme-primary:#3575ac;--b3-theme-background:#fafafa;--b3-theme-surface:#f1f2f4;--b3-theme-on-surface:#30343a;--b3-border-color:#d4d7dc;--tm-secondary-text:#68717c;--b3-dialog-shadow:0 6px 22px #24344922}body{margin:0;font:14px system-ui;background:#fafafa;color:#30343a}#host{position:fixed;inset:0}.tm-main-stage{position:absolute;inset:0;padding:70px 24px 24px;overflow:auto}h2{font-size:18px}article{padding:12px 0;border-bottom:1px solid #e2e5e8}.tm-task-search-remark-snippet{display:block;margin-top:6px;font-size:12px}.tm-task-search-remark-snippet__label{margin-right:8px;color:#68717c}' });
        await page.evaluate(() => {
            window.definitions = [
                { id: 'notes', name: '项目说明', type: 'text' },
                { id: 'client', name: '客户名称很长时也需要完整显示', type: 'text' },
                { id: 'disabled', name: '停用列', type: 'text', enabled: false },
                { id: 'stage', name: '阶段', type: 'single' },
            ];
            window.state = { modal: document.querySelector('#host'), flatTasks: {}, taskTree: [], filteredTasks: [], otherBlocks: [], searchKeyword: '' };
            for (let i = 0; i < 80; i += 1) state.flatTasks[`task-${i}`] = { id: `task-${i}`, root_id: 'doc-a', content: `任务 ${i}`, remark: i === 0 ? '日常核对' : '', customFieldValues: {} };
            window.saved = null;
            window.SettingsStore = { data: {}, save: async () => { saved = structuredClone(SettingsStore.data); } };
            window.MetaStore = { get: () => ({}) };
            window.__TM_CUSTOM_FIELD_COLUMN_PREFIX = 'custom:';
            window.__tmGetCustomFieldDefs = () => definitions;
            window.__tmGetCustomFieldDefMap = () => new Map(definitions.map((field) => [field.id, field]));
            window.__tmIsCustomFieldApplicableToTask = () => true;
            window.__tmMergeLocalTaskPatchIntoTask = () => {};
            window.__tmInvalidateFilteredTaskDerivedStateCache = () => {};
            window.esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            window.__tmEscAttr = esc;
            window.__tmRenderTopbarSelect = ({ id, label, options = [] }) => `<select id="${id}" aria-label="${__tmEscAttr(label)}">${
                options.map(({ value, label: optionLabel, selected }) => `<option value="${__tmEscAttr(value)}"${selected ? ' selected' : ''}>${esc(optionLabel)}</option>`).join('')
            }</select>`;
            window.messages = [];
            window.hint = (message) => messages.push(message);
            window.revision = 0;
            window.__tmTaskStore = {
                getFlatMap: () => state.flatTasks,
                captureRead: () => revision,
                isReadCurrent: (token) => token === revision,
                acceptAuthoritative: (patches) => { for (const patch of patches) Object.assign(state.flatTasks[patch.id], patch); revision += 1; },
            };
            window.loads = [];
            window.holdLoads = false;
            window.failLoads = false;
            window.__tmAttachCustomFieldAttrsToTasks = async (tasks, { fieldIds }) => {
                loads.push({ count: tasks.length, fieldIds: fieldIds.slice() });
                if (holdLoads) await new Promise((resolve) => { window.releaseLoad = resolve; });
                if (failLoads) throw new Error('host unavailable');
                for (const task of tasks) {
                    task.__customFieldRawValues = { ...(task.__customFieldRawValues || {}) };
                    for (const id of fieldIds) task.__customFieldRawValues[id] = task.id === 'task-79' ? (id === 'notes' ? '本周需要核对 API 接口和发布文档' : 'Acme') : '';
                    task.__tmLoadedCustomFieldIds = Array.from(new Set([...(task.__tmLoadedCustomFieldIds || []), ...fieldIds]));
                }
                return { queryComplete: true };
            };
            window.__tmScheduleRender = () => {
                state.renderCount = (state.renderCount || 0) + 1;
                const tasks = Object.values(state.flatTasks).filter((task) => __tmTaskMatchesSearch(task));
                state.filteredTasks = tasks;
                document.querySelector('#results').innerHTML = tasks.slice(0, 20).map((task) => `<article data-id="${task.id}"><span class="tm-task-content-clickable">${esc(task.content)}</span>${__tmBuildTaskSearchSnippet(task)}</article>`).join('');
                __tmApplySearchHighlights(state.modal);
                window.__tmSyncInlineSearchBarPortal?.({ syncValue: false });
            };
        });
        await page.addScriptTag({ content: production });
        await page.evaluate(() => { __tmScheduleRender(); tmShowSearchModal(); });
        const input = page.getByRole('searchbox', { name: '搜索关键词' });
        const scopeTrigger = page.locator('.tm-search-fields__trigger');
        const select = async (name) => page.getByRole('checkbox', { name, exact: true }).click();
        assert.equal((await scopeTrigger.innerText()).trim(), '', 'scope entry is an icon without a label or count');
        assert.equal(await scopeTrigger.locator('svg').count(), 1);
        assert.equal(await scopeTrigger.getAttribute('aria-label'), '搜索范围');
        for (const label of ['搜索', '搜索范围', '展开完整搜索', '关闭搜索条']) {
            const control = page.getByLabel(label, { exact: true });
            await control.hover();
            assert.equal(await page.locator('.tm-floating-tooltip').textContent(), label, 'hover displays the function label');
            // Windows headless does not retain :hover here; focus exercises the shared guard after hover dispatch.
            await control.focus();
            await page.waitForTimeout(180);
            await page.waitForFunction((text) => {
                const tooltip = document.querySelector('.tm-floating-tooltip');
                const portal = document.querySelector('#tmInlineSearchbarPortal');
                return tooltip?.textContent === text && getComputedStyle(tooltip).opacity === '1'
                    && Number(getComputedStyle(tooltip).zIndex) > Number(getComputedStyle(portal).zIndex);
            }, label);
        }
        await page.mouse.move(8, 750);
        await page.waitForFunction(() => !document.querySelector('.tm-floating-tooltip'));
        await scopeTrigger.click();
        assert.equal(await page.locator('.tm-search-fields__heading > span').textContent(), '搜索范围');
        assert.deepEqual(await page.getByRole('checkbox').allTextContents(), ['', '', '', '', '']);
        await page.getByRole('button', { name: '全选', exact: true }).click();
        assert.equal(await page.getByRole('checkbox', { checked: true }).count(), 5, 'select all includes every available text field and schedules');
        assert.deepEqual(await page.evaluate(() => saved.taskSearchFields), ['content', 'remark', 'customField:notes', 'customField:client']);
        assert.equal(await page.evaluate(() => saved.taskSearchIncludeSchedules), true);
        await page.getByRole('button', { name: '恢复默认', exact: true }).click();
        assert.equal(await page.getByRole('checkbox', { checked: true }).count(), 2);
        assert.deepEqual(await page.evaluate(() => saved.taskSearchFields), ['content', 'remark']);
        assert.equal(await page.evaluate(() => saved.taskSearchIncludeSchedules), false);
        assert.equal(await page.getByRole('button', { name: '全选', exact: true }).isVisible(), true, 'default scope restores the select-all action');
        await select('项目说明');
        await select('标题');
        await select('备注');
        assert.deepEqual(await page.evaluate(() => saved.taskSearchFields), ['customField:notes']);
        await select('项目说明');
        assert.equal(await page.getByRole('checkbox', { name: '项目说明', exact: true }).isChecked(), true, 'one column must remain selected');
        await scopeTrigger.press('Escape');
        assert.equal(await scopeTrigger.getAttribute('aria-expanded'), 'false');
        await page.evaluate(() => { holdLoads = true; });
        await input.fill('API');
        await page.waitForFunction(() => state.searchLoading);
        await input.fill('发布文档');
        await page.waitForFunction(() => state.searchKeyword === '发布文档');
        assert.equal(await page.evaluate(() => loads.length), 1, 'typing shares the pending field load');
        assert.equal(await page.getByRole('status').textContent(), '正在加载搜索内容…');
        await page.evaluate(() => { holdLoads = false; releaseLoad(); });
        await page.waitForFunction(() => !state.searchLoading && document.querySelector('[data-id="task-79"]'));
        assert.equal(await page.evaluate(() => loads[0].count), 80, 'search hydrates tasks beyond the visible window');
        assert.equal(await page.locator('#results article').count(), 1);
        assert.equal(await page.locator('mark').textContent(), '发布文档');
        assert.ok((await page.locator('#results').textContent()).includes('项目说明'));
        await page.evaluate(() => { state.flatTasks['task-79'].content = '发布文档标题'; __tmScheduleRender(); });
        assert.equal(await page.locator('.tm-task-content-clickable mark').count(), 0, 'excluded columns must not receive search highlighting');
        await input.fill('任务');
        await page.waitForFunction(() => state.searchKeyword === '任务' && !state.searchLoading && state.filteredTasks.length === 0);
        assert.equal(await page.locator('#results article').count(), 0, 'excluded titles must not match');
        await input.fill('API');
        await page.waitForFunction(() => state.filteredTasks.length === 1);
        await page.evaluate(() => { state.flatTasks['task-79'].customFieldValues.notes = '内容已修改'; __tmScheduleRender(); });
        assert.equal(await page.locator('#results article').count(), 0, 'updated text must no longer match');
        await page.evaluate(() => { state.flatTasks['task-79'].customFieldValues.notes = '本周需要核对 API 接口和发布文档'; __tmScheduleRender(); });
        for (const width of [390, 768, 1440]) {
            await page.setViewportSize({ width, height: 800 });
            await scopeTrigger.click();
            const geometry = await page.locator('.tm-search-fields__panel').boundingBox();
            assert.ok(geometry.x >= 0 && geometry.x + geometry.width <= width + 1,
                `panel fits ${width}px: ${JSON.stringify(geometry)}`);
            const inputBox = await input.boundingBox();
            assert.ok(inputBox.width >= 70, `input remains usable at ${width}px`);
            const closeBox = await page.getByRole('button', { name: '关闭搜索条', exact: true }).boundingBox();
            assert.equal(Math.round(inputBox.y), Math.round(closeBox.y), `controls stay on one row at ${width}px`);
            const out = path.join(root, 'output/playwright');
            fs.mkdirSync(out, { recursive: true });
            await page.screenshot({ path: path.join(out, `task-search-fields-${width}.png`) });
            await scopeTrigger.press('Escape');
            await page.screenshot({ path: path.join(out, `task-search-result-${width}.png`) });
        }
        await page.setViewportSize({ width: 1100, height: 800 });
        await scopeTrigger.click();
        await page.evaluate(() => { failLoads = true; });
        await select('客户名称很长时也需要完整显示');
        await select('项目说明');
        await input.fill('Acme');
        await page.waitForFunction(() => state.searchLoadError);
        assert.ok((await page.getByRole('status').textContent()).includes('结果可能不完整'));
        await page.evaluate(() => { failLoads = false; });
        await scopeTrigger.press('Escape');
        await page.getByRole('button', { name: '重试', exact: true }).click();
        await page.waitForFunction(() => !state.searchLoadError && state.filteredTasks.length === 1);
        await scopeTrigger.click();
        await page.getByRole('button', { name: '恢复默认', exact: true }).click();
        assert.deepEqual(await page.evaluate(() => saved.taskSearchFields), ['content', 'remark']);
        await page.getByRole('button', { name: '关闭搜索条', exact: true }).click();
        assert.equal(await input.count(), 0);
        await page.evaluate(() => tmShowSearchModal());
        await scopeTrigger.click();
        assert.equal(await page.getByRole('checkbox', { name: '标题', exact: true }).isChecked(), true);
        await page.mouse.click(8, 750);
        assert.equal(await scopeTrigger.getAttribute('aria-expanded'), 'false', 'outside click dismisses the search scope');
        assert.equal(await input.isVisible(), true, 'outside click keeps compact search open');

        await page.getByRole('button', { name: '展开完整搜索', exact: true }).click();
        assert.equal(await page.locator('#tmSearchWorkspacePanel').isVisible(), true);
        await page.mouse.click(8, 750);
        assert.equal(await input.count(), 0, 'outside click dismisses full search');
        await page.evaluate(() => tmShowSearchModal());
        await scopeTrigger.click();
        await select('项目说明');
        await select('标题');
        await select('备注');
        await page.evaluate(() => {
            for (const task of Object.values(state.flatTasks)) delete task.__tmLoadedCustomFieldIds;
            holdLoads = true;
            void tmSearch('API');
        });
        await page.waitForFunction(() => state.searchLoading);
        await scopeTrigger.hover();
        await page.waitForFunction(() => document.querySelector('.tm-floating-tooltip'));
        await page.evaluate(() => tmCloseInlineSearch());
        assert.equal(await page.locator('.tm-floating-tooltip').count(), 0, 'closing the search portal removes its tooltip');
        const closedRenderCount = await page.evaluate(() => state.renderCount);
        await page.evaluate(async () => { holdLoads = false; releaseLoad(); await new Promise((resolve) => setTimeout(resolve, 0)); });
        assert.equal(await input.count(), 0, 'a late read cannot reopen the closed search bar');
        assert.equal(await page.evaluate(() => state.searchKeyword), '');
        assert.equal(await page.evaluate(() => state.renderCount), closedRenderCount, 'a late read cannot rerender the closed search');

        await page.evaluate(() => {
            SettingsStore.data.taskSearchFields = ['content', 'remark'];
            SettingsStore.data.calendarEnabled = true;
            window.__tmResolveSearchWorkspaceScope = async () => ({ paths: ['notebook/doc.sy'], docMap: new Map(), archivedDocIds: new Set() });
            window.__tmGetNotebookDisplayName = () => '笔记本';
            MetaStore.applyToTask = () => {};
            window.__tmRenderTaskCheckboxWrap = () => '<input type="checkbox" disabled aria-label="任务状态">';
            window.taskQueries = [];
            window.taskSearchRequests = [];
            window.failTasks = false;
            window.API = {
                parseTaskStatus: (markdown) => ({ content: markdown.replace(/^- \[.\] /, ''), done: false }),
                call: async (endpoint, options) => {
                    const { query, page } = options;
                    taskQueries.push(query);
                    taskSearchRequests.push({ endpoint, ...options });
                    if (failTasks) throw new Error('任务读取失败');
                    return { code: 0, data: {
                        pageCount: window.taskPageCount || 1,
                        blocks: query === '无匹配' ? [] : query === '排序测试' ? [
                            { id: 'task-new', rootID: 'doc', created: '20261120100000', markdown: '- [ ] 新任务', content: '新任务' },
                            { id: 'task-old', rootID: 'doc', created: '20261120080000', markdown: '- [ ] 旧任务', content: '旧任务' },
                        ] : [{ id: page === 1 ? 'same-id' : 'second-page', rootID: 'doc', created: '20261120100000', markdown: `- [ ] ${query}任务`, content: `${query}任务` }],
                    } };
                },
            };
            window.scheduleQueries = [];
            window.heldScheduleQuery = null;
            window.failSchedules = false;
            window.__tmCalendar = {
                searchSchedules: async (query) => {
                    scheduleQueries.push(query);
                    if (failSchedules) throw new Error('日程读取失败');
                    if (query === '旧关键词') await new Promise((resolve) => { heldScheduleQuery = resolve; });
                    if (query === '无匹配') return [];
                    if (query === '排序测试') return [
                        { type: 'schedule', id: 'schedule-new', content: '较晚日程', snippet: '', date: '2026-11-20', dateLabel: '2026-11-20 09:00', start: new Date(2026, 10, 20, 9).getTime(), calendarName: '默认日历' },
                        { type: 'schedule', id: 'schedule-old', content: '较早日程', snippet: '', date: '2026-11-20', dateLabel: '2026-11-20 06:00', start: new Date(2026, 10, 20, 6).getTime(), calendarName: '默认日历' },
                    ];
                    return [{ type: 'schedule', id: 'same-id', content: `${query}日程`, snippet: `${query}备注`, date: '2026-11-20', dateLabel: '2026-11-20 09:00', start: new Date(2026, 10, 20, 9).getTime(), calendarName: '默认日历' }];
                },
                navigateToDate: (date) => { window.locatedDate = date; return true; },
            };
            window.tmSwitchViewMode = (mode) => { state.viewMode = mode; };
            tmShowSearchModal();
        });
        await scopeTrigger.click();
        const schedules = page.getByRole('checkbox', { name: '日程', exact: true });
        assert.equal(await schedules.isChecked(), false, 'schedules are opt in');
        await schedules.check();
        assert.equal(await page.evaluate(() => saved.taskSearchIncludeSchedules), true, 'schedule scope is persisted separately from text fields');
        assert.deepEqual(await page.evaluate(() => saved.taskSearchFields), ['content', 'remark']);
        await scopeTrigger.press('Escape');
        await input.fill('发布会');
        await page.getByRole('button', { name: '展开完整搜索', exact: true }).click();
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.length === 2);
        assert.equal(await page.locator('[data-tm-search-workspace-task="same-id"]').count(), 1);
        assert.equal(await page.locator('[data-tm-search-workspace-schedule="same-id"]').count(), 1, 'task and schedule IDs do not collide');
        assert.equal(await page.locator('[data-tm-search-workspace-schedule] input[type="checkbox"]').count(), 0, 'schedule results have no task checkbox');
        assert.equal(await page.locator('[data-tm-search-workspace-schedule] .tm-search-workspace__schedule-icon svg').count(), 1, 'schedule results use the calendar icon');
        assert.match(await page.locator('[data-tm-search-workspace-schedule]').innerText(), /2026-11-20 09:00/);
        assert.deepEqual(await page.locator('#tmSearchWorkspaceSortSelect option').evaluateAll((options) => options.map((option) => [option.value, option.textContent])), [
            ['relevance', '按相关度'],
            ['created_desc', '创建时间（新到旧）'],
            ['created_asc', '创建时间（旧到新）'],
        ]);
        await page.evaluate(async () => {
            __tmCancelInlineSearchLiveTimer();
            state.searchKeyword = '排序测试';
            document.querySelector('#tmInlineSearchInput').value = state.searchKeyword;
            await __tmRunSearchWorkspace(true);
        });
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.length === 4);
        await page.evaluate(() => tmChangeSearchWorkspaceSort('created_desc'));
        await page.waitForFunction(() => !state.searchWorkspaceLoading && taskSearchRequests.at(-1)?.orderBy === 2);
        assert.deepEqual(await page.locator('.tm-search-workspace__row').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-tm-search-workspace-task') || row.getAttribute('data-tm-search-workspace-schedule'))), ['task-new', 'task-old', 'schedule-new', 'schedule-old'], 'tasks and schedules stay grouped while each group sorts newest first');
        await page.evaluate(() => tmChangeSearchWorkspaceSort('created_asc'));
        await page.waitForFunction(() => !state.searchWorkspaceLoading && taskSearchRequests.at(-1)?.orderBy === 1);
        assert.deepEqual(await page.locator('.tm-search-workspace__row').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-tm-search-workspace-task') || row.getAttribute('data-tm-search-workspace-schedule'))), ['task-old', 'task-new', 'schedule-old', 'schedule-new'], 'tasks and schedules stay grouped while each group sorts oldest first');
        await page.evaluate(() => tmChangeSearchWorkspaceSort('relevance'));
        await page.waitForFunction(() => !state.searchWorkspaceLoading && taskSearchRequests.at(-1)?.orderBy === 0);
        await page.evaluate(async () => {
            __tmCancelInlineSearchLiveTimer();
            state.searchKeyword = '发布会';
            document.querySelector('#tmInlineSearchInput').value = state.searchKeyword;
            await __tmRunSearchWorkspace(true);
        });
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.length === 2 && state.searchWorkspaceResults[0].content === '发布会任务');
        await scopeTrigger.click();
        await select('标题');
        await select('备注');
        assert.equal(await page.getByRole('checkbox', { name: '标题', exact: true }).isChecked(), false);
        assert.equal(await page.getByRole('checkbox', { name: '备注', exact: true }).isChecked(), false);
        assert.deepEqual(await page.evaluate(() => saved.taskSearchFields), [], 'all task fields can be deselected when schedules are enabled');
        await schedules.click();
        assert.equal(await schedules.isChecked(), true, 'the final schedule scope cannot be deselected');
        await scopeTrigger.press('Escape');
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.length === 1 && state.searchWorkspaceResults[0].type === 'schedule');
        const scheduleOnlyTaskReads = await page.evaluate(() => taskQueries.length);
        await input.fill('只查日程');
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults[0]?.content === '只查日程日程');
        assert.equal(await page.locator('[data-tm-search-workspace-task]').count(), 0);
        assert.equal(await page.evaluate(() => taskQueries.length), scheduleOnlyTaskReads, 'schedule-only queries never request task results');
        await scopeTrigger.click();
        await select('标题');
        await select('备注');
        await scopeTrigger.press('Escape');
        await input.fill('发布会');
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.length === 2 && state.searchWorkspaceResults[0].content === '发布会任务');
        const scheduleReadsBeforePaging = await page.evaluate(() => scheduleQueries.length);
        await page.evaluate(() => { taskPageCount = 2; return __tmRunSearchWorkspace(false); });
        assert.equal(await page.locator('[data-tm-search-workspace-task]').count(), 2);
        assert.equal(await page.locator('[data-tm-search-workspace-schedule]').count(), 1, 'pagination preserves schedules without duplication');
        assert.equal(await page.evaluate(() => scheduleQueries.length), scheduleReadsBeforePaging, 'task pagination reuses the schedule result');
        await page.evaluate(() => { taskPageCount = 1; });
        for (const width of [390, 768, 1440]) {
            await page.setViewportSize({ width, height: 800 });
            const row = page.locator('[data-tm-search-workspace-schedule]');
            await row.waitFor({ state: 'visible' });
            const geometry = await row.boundingBox();
            assert.ok(geometry.x >= 0 && geometry.x + geometry.width <= width + 1, `schedule row fits ${width}px`);
            if (width < 720) assert.equal(await row.locator('.tm-search-workspace__schedule-date').isVisible(), true, 'compact search still displays the navigation date');
            await page.screenshot({ path: path.join(root, 'output/playwright', `schedule-search-${width}.png`) });
        }
        await input.fill('旧关键词');
        await page.waitForFunction(() => heldScheduleQuery !== null);
        await input.fill('新关键词');
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.some((item) => item.content === '新关键词日程'));
        await page.evaluate(() => heldScheduleQuery());
        assert.match(await page.locator('[data-tm-search-workspace-schedule]').innerText(), /新关键词日程/, 'late queries cannot replace newer results');
        await page.evaluate(() => { failSchedules = true; });
        await input.fill('失败');
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceError);
        assert.equal(await page.locator('[data-tm-search-workspace-task]').count(), 1, 'a schedule read failure retains task results');
        await page.evaluate(() => { failSchedules = false; });
        await page.locator('.tm-search-workspace__retry').click();
        await page.waitForFunction(() => !state.searchWorkspaceLoading && !state.searchWorkspaceError);
        await scopeTrigger.click();
        await schedules.uncheck();
        await page.waitForFunction(() => !state.searchWorkspaceLoading && !state.searchWorkspaceResults.some((item) => item.type === 'schedule'));
        await schedules.check();
        await scopeTrigger.press('Escape');
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.some((item) => item.type === 'schedule'));
        await page.locator('[data-tm-search-workspace-schedule]').press('Enter');
        assert.equal(await page.evaluate(() => locatedDate), '2026-11-20');
        assert.equal(await page.evaluate(() => state.viewMode), 'calendar');
        assert.equal(await input.count(), 0, 'locating a schedule dismisses the search overlay');
        await page.evaluate(() => { state.viewMode = 'list'; tmShowSearchModal(); });
        await scopeTrigger.click();
        assert.equal(await schedules.isChecked(), true, 'reopening preserves the schedule scope');
        await page.getByRole('button', { name: '恢复默认', exact: true }).click();
        assert.equal(await schedules.isChecked(), false, 'restoring defaults clears the schedule scope');
        await scopeTrigger.press('Escape');
        const moreResults = page.locator('.tm-inline-searchbar__more');
        await input.fill('视图外');
        await page.waitForFunction(() => state.filteredTasks.length === 0 && !document.querySelector('.tm-inline-searchbar__more').hidden);
        assert.match(await moreResults.innerText(), /完整搜索中还有匹配结果/);
        for (const width of [390, 1440]) {
            await page.setViewportSize({ width, height: 800 });
            const geometry = await moreResults.boundingBox();
            assert.ok(geometry.x >= 0 && geometry.x + geometry.width <= width + 1, `full search hint fits ${width}px`);
            await page.screenshot({ path: path.join(root, 'output/playwright', `compact-search-more-${width}.png`) });
        }
        const previewReads = await page.evaluate(() => taskQueries.length);
        await page.evaluate(() => { __tmSyncInlineSearchBarPortal(); __tmScheduleRender(); });
        await page.waitForTimeout(260);
        assert.equal(await page.evaluate(() => taskQueries.length), previewReads, 'ordinary rerenders reuse the completed empty-view preview');
        await page.getByRole('button', { name: '查看完整搜索', exact: true }).click();
        await page.waitForFunction(() => state.searchWorkspaceExpanded && !state.searchWorkspaceLoading && state.searchWorkspaceResults.length);
        assert.equal(await input.inputValue(), '视图外', 'the hint opens full search with the same keyword');
        assert.equal(await moreResults.isVisible(), false, 'full search hides its own compact hint');
        await input.press('Escape');
        await input.fill('无匹配');
        await page.waitForFunction(() => state.searchKeyword === '无匹配' && state.searchWorkspacePreviewKey && !state.searchWorkspaceLoading && !state.searchWorkspaceTimer);
        assert.equal(await moreResults.isVisible(), false, 'no full search results produce no misleading hint');
        const noMatchReads = await page.evaluate(() => taskQueries.length);
        await input.fill('任务');
        await page.waitForFunction(() => state.filteredTasks.length > 0);
        await page.waitForTimeout(260);
        assert.equal(await moreResults.isVisible(), false, 'a nonempty compact view needs no hint');
        assert.equal(await page.evaluate(() => taskQueries.length), noMatchReads, 'a nonempty compact view does not start a full search');
        await page.evaluate(() => { failTasks = true; });
        await input.fill('读取失败');
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceError && !state.searchWorkspaceTimer);
        assert.equal(await moreResults.isVisible(), false, 'a failed preview does not claim that more results exist');
        await page.evaluate(() => { failTasks = false; });
        await scopeTrigger.click();
        await schedules.check();
        await select('标题');
        await select('备注');
        await scopeTrigger.press('Escape');
        await input.fill('日程独有');
        await page.waitForFunction(() => !document.querySelector('.tm-inline-searchbar__more').hidden && state.searchWorkspaceResults[0]?.content === '日程独有日程');
        assert.deepEqual(await page.evaluate(() => saved.taskSearchFields), []);
        await page.getByRole('button', { name: '查看完整搜索', exact: true }).click();
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults.length === 1);
        assert.equal(await page.locator('[data-tm-search-workspace-task]').count(), 0, 'the full search hint honors schedule-only scope');
        await page.evaluate(() => { tmCloseInlineSearch(); tmShowSearchModal(); });
        await scopeTrigger.click();
        assert.equal(await schedules.isChecked(), true);
        assert.equal(await page.getByRole('checkbox', { name: '标题', exact: true }).isChecked(), false, 'reopening preserves schedule-only selection');
        assert.equal(await page.getByRole('checkbox', { name: '备注', exact: true }).isChecked(), false);
        await scopeTrigger.press('Escape');
        await page.evaluate(() => { heldScheduleQuery = null; });
        await input.fill('旧关键词');
        await page.waitForFunction(() => heldScheduleQuery !== null);
        await input.fill('新关键词');
        await page.waitForFunction(() => !document.querySelector('.tm-inline-searchbar__more').hidden && state.searchWorkspaceResults[0]?.content === '新关键词日程');
        await page.evaluate(() => heldScheduleQuery());
        assert.equal(await page.evaluate(() => state.searchWorkspaceResults[0].content), '新关键词日程', 'late compact previews cannot replace a newer hint');
        await input.fill('');
        assert.equal(await moreResults.isVisible(), false, 'clearing the keyword dismisses the hint immediately');
        await input.fill('提前展开');
        await page.waitForFunction(() => state.searchWorkspaceTimer && !state.searchWorkspaceExpanded);
        const earlyExpandReads = await page.evaluate(() => scheduleQueries.filter((query) => query === '提前展开').length);
        await page.getByRole('button', { name: '展开完整搜索', exact: true }).click();
        await page.waitForFunction(() => !state.searchWorkspaceLoading && state.searchWorkspaceResults[0]?.content === '提前展开日程');
        await page.waitForTimeout(260);
        assert.equal(await page.evaluate(() => scheduleQueries.filter((query) => query === '提前展开').length), earlyExpandReads + 1, 'manually opening full search cancels the pending compact preview');
        await page.evaluate(() => { tmChangeSearchWorkspaceSort('created_desc'); tmCloseInlineSearch(); state.searchWorkspaceSort = 'relevance'; state.viewMode = 'calendar'; tmShowSearchModal(); });
        assert.equal(await page.evaluate(() => state.searchWorkspaceSort), 'created_desc', 'reopening restores the last saved search sort');
        assert.equal(await page.evaluate(() => saved.taskSearchSort), 'created_desc', 'sort changes are saved through SettingsStore');
        assert.equal(await page.locator('#tmSearchWorkspaceSortSelect').inputValue(), 'created_desc');
        assert.equal(await page.evaluate(() => state.searchWorkspaceExpanded), true, 'opening search in calendar view expands full search by default');
        assert.equal(await page.locator('#tmSearchWorkspacePanel').isVisible(), true, 'calendar search opens with the full search panel visible');
        assert.deepEqual(errors, []);
        console.log('task search fields browser tests passed (320 / 768 / 1440px)');
    } catch (error) {
        await page.screenshot({ path: path.join(root, 'output/playwright/schedule-search-failure.png') });
        console.error({ errors, state: await page.evaluate(() => ({ searchKeyword: state.searchKeyword, searchLoading: state.searchLoading, searchLoadError: state.searchLoadError, searchWorkspaceExpanded: state.searchWorkspaceExpanded, searchWorkspaceLoading: state.searchWorkspaceLoading, searchWorkspaceError: state.searchWorkspaceError, searchWorkspaceResults: state.searchWorkspaceResults, scheduleQueries: window.scheduleQueries, loads })) });
        throw error;
    } finally {
        await browser.close();
    }
})().catch((error) => { console.error(error); process.exitCode = 1; });
