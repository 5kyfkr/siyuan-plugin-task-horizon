'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const baseline = process.argv.includes('--baseline');
const changedRuntimeFiles = new Set(['src/task-horizon/main/21-view-render-state.js',
    'src/task-horizon/main/32-runtime-state-and-events.js', 'src/task-horizon/main/40-render-runtime.js', 'src/task-horizon/main/render/43-render-timeline-kanban-calendar-body.js', 'task-horizon.css']);
const read = file => baseline && changedRuntimeFiles.has(file)
    ? execFileSync('git', ['show', 'HEAD:' + file], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
    : fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const cardStart = 'const renderCard = (task, isSub, isChildRoot, parentTxt, childrenHtml, hasVisibleChildren, inCompletedRootGroup = false, usePassedTask = false) => {';
assert.ok(runtime.includes(cardStart));
runtime = runtime.replace(cardStart, cardStart + '\nwindow.largeBoardTest.cardRenders++;');
const groupStart = 'const customBoardGroupInfo = (task, customBoardGroupMode) => {';
assert.ok(runtime.includes(groupStart));
runtime = runtime.replace(groupStart, groupStart + '\nwindow.largeBoardTest.groupReads++;');
for (const [marker, counter] of [['reuse(id, remaining) {', 'treeVisits'],
    ['function __tmBuildDocHeadingBuckets(tasks, noHeadingLabel) {', 'bucketBuilds']]) {
    assert.ok(runtime.includes(marker));
    runtime = runtime.replace(marker, marker + `\nwindow.largeBoardTest.${counter}++;`);
}
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
runtime = runtime.slice(0, startup) + `
    window.largeBoardTest = { state, SettingsStore, cardRenders: 0,
        cancel: __tmCancelProgressiveViewRender,
        capture: __tmCaptureBodyOnlyViewScroll,
        restore: __tmRestoreBodyOnlyViewScroll,
        mount: function(options) {
            __tmCancelProgressiveViewRender();
            const tasks = Array.from({ length: options.count }, (_, i) => ({
                id: 'task-' + i, root_id: 'doc-one', content: 'Task ' + i, docSeq: i,
                markdown: options.done ? '- [X] Task ' + i : '- [ ] Task ' + i,
                done: options.done, taskMarker: options.done ? 'X' : ' ',
                taskCompleteAt: new Date(Date.UTC(2026, 10, 16 - (options.dates ? Math.floor(i / 5) : 0))).toISOString(), children: [],
            }));
            Object.assign(SettingsStore.data, { currentGroupId: options.groupId || 'all', enableTomatoIntegration: false,
                kanbanBoardMode: options.board || 'heading', kanbanShowDoneColumn: true,
                completedTasksInlineInGroups: options.inline !== false && !options.dates, completedTasksGroupBy: 'date',
                kanbanCardFields: [], kanbanAppearance: options.lanes ? 'lanes' : 'classic', kanbanCompactMode: !!options.lanes,
                kanbanColumnWidth: options.lanes ? 350 : 320, kanbanFillColumns: false });
            Object.assign(state, { modal: document.getElementById('host'), viewMode: options.combo ? 'comboBoard' : 'kanban',
                activeDocId: options.inline === false || options.dates ? 'doc-one' : 'all', showCompletedTasks: true, groupByDocName: false, groupByTime: false,
                groupByTaskName: false, quadrantEnabled: false, currentRule: null, rule: {}, searchKeyword: '',
                collapsedGroups: new Set(options.collapsed || []), expandedCompletedGroups: new Set(),
                listRenderLimit: 1,
                taskTree: [{ id: 'doc-one', name: 'Tasks', tasks }], allDocuments: [{ id: 'doc-one', name: 'Tasks' }],
                flatTasks: Object.fromEntries(tasks.map(task => [task.id, task])), filteredTasks: tasks, otherBlocks: [] });
            if (!options.combo) {
                state.groupByTime = options.group === 'time';
                state.groupByTaskName = options.group === 'task';
                state.quadrantEnabled = options.group === 'quadrant';
            }
            if (options.horizontal) {
                state.groupByDocName = true;
                state.__tmHighPriorityInteractionUntil = globalThis.__tmTaskHorizonHighPriorityInteractionUntil = 0;
                if (!options.retainScroll) state.viewScroll = {};
                if (!options.retainBody) state.modal.innerHTML = '';
                const perColumn = options.perColumn || 4;
                state.taskTree = Array.from({ length: options.count / perColumn }, (_, i) => {
                    const id = '20261213000000-' + String(i).padStart(7,'0');
                    const rows = tasks.slice(i * perColumn, (i + 1) * perColumn);
                    rows.forEach(task => { task.root_id = id; });
                    return { id, name: 'Column ' + i, tasks: rows };
                });
                state.allDocuments = state.taskTree.slice();
                state.__tmLoadedDocIdsForTasks = state.taskTree.map(d => d.id);
                state.showCompletedTasks = false;
                SettingsStore.data.kanbanShowDoneColumn = false;
            }
            SettingsStore.data.pinTasksWithinGroups = options.pinWithin === true;
            const offset = options.pinOffset || 0;
            if (options.pinCount) tasks.slice(offset, offset + options.pinCount).forEach(task => { task.pinned = true; });
            else if (options.pinned) tasks[4].pinned = tasks[19].pinned = true;
            if (options.headings) tasks.forEach((task, i) => {
                const rank = Math.floor(i / (options.headingSize || 15));
                Object.assign(task, { h2Id: 'title-' + rank, h2: 'Title ' + rank, h2Rank: rank, docSeq: i });
            });
            if (options.nested) {
                tasks[0].children = [tasks[1]];
                tasks[1].parentTaskId = tasks[0].id;
            }
            __tmTaskStore.replaceFlat(state.flatTasks, { authoritative: true, mergeOtherBlocks: false });
            state.customBoardProjection = options.combo ? [{ id: 'one', name: 'One', groupMode: options.group || 'doc', tasks }] : [];
            if (options.combo && options.dates) state.expandedCompletedGroups.add(__tmBuildCompletedRootGroupKey('combination:one'));
            state.renderKanbanBodyHtml = () => __tmBuildRenderSceneKanbanBodyHtml({ fullShell: true,
                customBoardColumns: options.combo ? state.customBoardProjection : undefined });
            if (options.combo && options.horizontal) {
                state.customBoardProjection = state.taskTree.map(doc => ({ ...doc, groupMode: 'doc',
                    tasks: options.pinned ? doc.tasks.slice().reverse() : doc.tasks }));
            }
            this.treeVisits = this.bucketBuilds = 0;
            this.groupReads = 0;
            this.cardRenders = 0;
            const started = performance.now();
            state.modal.innerHTML = state.renderKanbanBodyHtml();
            state.modal.setAttribute('data-tm-render-mode', state.viewMode);
            this.bind();
            return { ms: performance.now() - started, renders: this.cardRenders };
        },
        inspectHorizontal() {
            const body = state.modal.querySelector('.tm-body--kanban');
            const cols = Array.from(body.querySelectorAll('.tm-kanban-col[data-col-key]'));
            const rect = body.getBoundingClientRect();
            const visible = cols.filter(c => c.getBoundingClientRect().left < rect.right - 1 && c.getBoundingClientRect().right > rect.left + 1);
            const job = state.__tmProgressiveViewRender;
            return { total: cols.length, deferred: body.querySelectorAll('.tm-kanban-deferred').length,
                offset: body.scrollLeft, end: body.scrollWidth - body.clientWidth,
                cards: visible.map(c => c.querySelectorAll('.tm-kanban-card').length),
                current: __tmIsProgressiveViewRenderCurrent(job, 'kanban'), bound: job?.boundBody === body };
        },
        async jump(scenario) {
            if (scenario === 'verify') {
                const job = state.__tmProgressiveViewRender;
                const attach = __tmAttachCustomFieldAttrsToTasks;
                try {
                    __tmAttachCustomFieldAttrsToTasks = async () => ({ queryComplete: true });
                    const result = await __tmHydrateMissingRuntimeCustomFields(['team'], { forceFresh: true });
                    if (result.changedTaskCount || state.__tmProgressiveViewRender !== job || !this.inspectHorizontal().current) {
                        throw Error('unchanged custom-field receipt invalidated the active loader');
                    }
                } finally { __tmAttachCustomFieldAttrsToTasks = attach; }
            }
            if (scenario === 'revision') __tmTaskStore.acceptAuthoritative(Object.values(state.flatTasks), { replaceDocuments: true, docIds: state.__tmLoadedDocIdsForTasks });
            if (scenario === 'projection') state.filteredTasks = state.filteredTasks.slice();
            if (scenario === 'refresh-failed') {
                const load = loadSelectedDocuments, ensure = __tmEnsureAllDocumentsLoaded;
                const token = state.openToken;
                try {
                    __tmEnsureAllDocumentsLoaded = async () => {};
                    loadSelectedDocuments = async () => false;
                    const refreshed = await __tmRefreshCore({ silent: true, skipSharedStateReload: true, preserveUi: false });
                    if (refreshed || token === state.openToken) throw Error('expected a failed refresh with a new token');
                } finally { loadSelectedDocuments = load; __tmEnsureAllDocumentsLoaded = ensure; }
            }
            if (scenario === 'drag') state.draggingTaskId = 'task-1';
            if (scenario === 'retry') {
                const entry = state.__tmProgressiveViewRender.columns.at(-1);
                const load = entry.loadNextBatch;
                entry.loadNextBatch = (...args) => {
                    entry.loadNextBatch = load;
                    return { done: false, retry: true };
                };
            }
            if (scenario === 'interaction') __tmMarkHighPriorityInteraction('kanban-wheel', 1600);
            const body = state.modal.querySelector('.tm-body--kanban');
            body.scrollLeft = body.scrollWidth;
            if (scenario === 'rapid') {
                for (const ratio of [0.3, 0.75, 0, 1]) {
                    await new Promise(resolve => requestAnimationFrame(resolve));
                    body.scrollLeft = body.scrollWidth * ratio;
                }
            }
        },
        bind: function() { return __tmScheduleProgressiveViewRender(state.viewMode, state.__tmProgressiveViewRender); },
        load: function() {
            const entry = state.__tmProgressiveViewRender?.columns?.find(item => !item.done);
            const before = this.cardRenders;
            const started = performance.now();
            const result = entry?.loadNextBatch(state.modal);
            if (result?.done) entry.done = true;
            return { result, renders: this.cardRenders - before, ms: performance.now() - started };
        },
        expand: function(key) { return tmToggleGroupCollapse(key); },
    };
    SettingsStore.loaded = WhiteboardStore.loaded = MetaStore.loaded = true;
    SettingsStore.save = async () => {};
})();`;

(async () => {
    const server = http.createServer((_req, res) => res.end('<!doctype html><html><body><main id="host"></main></body></html>'));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    const failures = [];
    const metrics = [];
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
        page.setDefaultTimeout(4000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.route('**/api/**', route => route.fulfill({ json: { code: 0, data: [] } }));
        await page.addStyleTag({ content: read('task-horizon.css') + `
            #host { width: 1000px; height: 750px; }
            .tm-body--kanban { height: 680px; }
            .tm-kanban-col-body { height: 580px; max-height: 580px; overflow-y: auto; }
        ` });
        await page.addScriptTag({ content: runtime });
        async function check(name, fn) {
            try { await fn(); } catch (error) {
                failures.push(name + ': ' + error.message);
                console.log(name, await page.evaluate(() => ({
                    groups: Array.from(document.querySelectorAll('.tm-kanban-group-title')).slice(0, 4).map(el => ({ key: el.dataset.groupKey, expanded: el.getAttribute('aria-expanded') })),
                    expanded: Array.from(largeBoardTest.state.expandedCompletedGroups),
                    deferred: document.querySelectorAll('[data-tm-kanban-deferred-group]').length,
                    job: largeBoardTest.state.__tmProgressiveViewRender?.status,
                    cards: document.querySelectorAll('.tm-kanban-card').length,
                })));
            }
            await page.evaluate(() => largeBoardTest.cancel());
        }
        await check('untitled document group continuation', async () => {
            const result = await page.evaluate(() => {
                largeBoardTest.mount({ count: 100, horizontal: true, perColumn: 100 });
                const first = document.querySelector('.tm-kanban-card');
                const batch = largeBoardTest.load();
                return { renders: batch.renders, retained: first.isConnected, count: document.querySelectorAll('.tm-kanban-card').length };
            });
            assert.deepEqual(result, { renders: 10, retained: true, count: 20 });
        });
        await check('combination groups are prepared only for mounted columns', async () => {
            const result = await page.evaluate(() => {
                largeBoardTest.mount({ combo: true, count: 1000, horizontal: true, perColumn: 100 });
                const mounted = document.querySelectorAll('.tm-kanban-col:has(.tm-kanban-card)').length;
                const first = largeBoardTest.groupReads;
                const job = largeBoardTest.state.__tmProgressiveViewRender;
                const last = job.columns.at(-1);
                last.loadNextBatch(largeBoardTest.state.modal);
                last.loadNextBatch(largeBoardTest.state.modal);
                return { mounted, first, reads: largeBoardTest.groupReads,
                    cards: document.querySelector('.tm-kanban-col:last-child').querySelectorAll('.tm-kanban-card').length };
            });
            assert.ok(result.mounted > 0 && result.mounted < 10);
            assert.equal(result.first, result.mounted, 'one document label per mounted group');
            assert.equal(result.reads, result.first + 1);
            assert.equal(result.cards, 20);
        });
        for (const pinWithin of [false, true]) await check('combination pin order ' + pinWithin, async () => {
            const result = await page.evaluate(pinWithin => {
                const t = largeBoardTest;
                t.mount({ combo: true, horizontal: true, count: 60, perColumn: 60, pinned: true, pinWithin });
                const first = document.querySelector('.tm-kanban-card');
                t.load();
                return { retained: first.isConnected, ids: Array.from(document.querySelectorAll('.tm-kanban-card'), el => el.dataset.id) };
            }, pinWithin);
            assert.equal(result.retained, true);
            assert.deepEqual(result.ids, ['task-19', 'task-4', ...Array.from({ length: 18 }, (_, i) => 'task-' + (59 - i))]);
        });
        for (const combo of [false, true]) await check('heading continuation ' + combo, async () => {
            const result = await page.evaluate(combo => {
                const t = largeBoardTest;
                t.mount({ combo, horizontal: true, count: 120, perColumn: 120, headings: true });
                const first = document.querySelector('.tm-kanban-card');
                const batches = [t.load(), t.load(), t.load()];
                return { builds: t.bucketBuilds, visits: t.treeVisits, retained: first.isConnected,
                    renders: batches.map(b => b.renders), ids: Array.from(document.querySelectorAll('.tm-kanban-card'), el => el.dataset.id) };
            }, combo);
            assert.equal(result.builds, 1, 'a column builds and sorts heading buckets only once');
            assert.ok(result.visits <= 11 + 21 + 31 + 41, 'stop on the first deferred root in each batch');
            assert.equal(result.retained, true);
            assert.deepEqual(result.renders, [10, 10, 10]);
            assert.deepEqual(result.ids, Array.from({ length: 40 }, (_, i) => 'task-' + i));
        });
        for (const combo of [false, true]) for (const done of [false, true]) {
            await check('idle and continuation ' + JSON.stringify({ combo, done }), async () => {
                const first = await page.evaluate(options => largeBoardTest.mount(options), { combo, done, count: 10000 });
                await page.waitForTimeout(450);
                const idle = await page.locator('.tm-kanban-card').count();
                metrics.push({ combo, done, first, idle });
                assert.ok(idle > 0 && idle <= 30, 'idle columns must stop loading, got ' + idle);
                const batch = await page.evaluate(() => largeBoardTest.load());
                metrics[metrics.length - 1].batch = batch;
                assert.equal(batch.renders, 10, 'continuation must decorate only the next ten cards');
                assert.equal(await page.locator('.tm-kanban-card').count(), idle + 10);
                const original = await page.locator('.tm-kanban-card').first().elementHandle();
                await page.evaluate(() => {
                    const body = document.querySelector('.tm-kanban-col-body');
                    body.scrollTop = body.scrollHeight;
                    body.dispatchEvent(new Event('scroll'));
                });
                await page.waitForFunction(n => document.querySelectorAll('.tm-kanban-card').length > n, idle + 10, { timeout: 2000 });
                assert.equal(await original.evaluate(el => el.isConnected), true);
            });
        }
        for (const combo of [false, true]) await check('all dates load ' + combo, async () => {
            await page.evaluate(combo => largeBoardTest.mount({ combo, done: true, count: 209, dates: true }), combo);
            await page.waitForTimeout(250);
            assert.ok(await page.locator('.tm-kanban-group--completed-subgroup').count() > 1, 'fixture must exercise real completion date groups');
            for (let batch = 0; batch < 30; batch++) {
                const progress = await page.evaluate(() => {
                    const body = document.querySelector('.tm-kanban-col-body');
                    const cards = body.querySelectorAll('.tm-kanban-card').length;
                    const groups = Array.from(body.querySelectorAll('.tm-kanban-group'))
                        .filter(group => getComputedStyle(group).display !== 'none');
                    const empty = groups.filter(group => !group.querySelector('.tm-kanban-card')
                        && group.querySelector('.tm-kanban-group-title')?.getAttribute('aria-expanded') === 'true').length;
                    body.scrollTop = body.scrollHeight;
                    body.dispatchEvent(new Event('scroll'));
                    return { cards, empty };
                });
                assert.equal(progress.empty, 0, 'expanded dates must not show empty future headers');
                if (progress.cards === 209) break;
                await page.waitForFunction(n => document.querySelectorAll('.tm-kanban-card').length > n,
                    progress.cards, { timeout: 2000 });
            }
            assert.equal(await page.locator('.tm-kanban-card').count(), 209, 'the earliest completion must be reachable by scrolling');
            assert.equal(await page.locator('.tm-kanban-card').evaluateAll(nodes => new Set(nodes.map(node => node.dataset.id)).size), 209);
            assert.equal(await page.evaluate(() => largeBoardTest.state.listRenderLimit), 1, 'column loading must remain independent of the checklist window');
        });
        await check('replaced column scroll listener', async () => {
            await page.evaluate(() => largeBoardTest.mount({ combo: false, done: true, count: 1116 }));
            await page.waitForTimeout(200);
            await page.evaluate(() => {
                const column = document.querySelector('.tm-kanban-col');
                column.replaceWith(column.cloneNode(true));
                largeBoardTest.bind();
            });
            await page.waitForTimeout(200);
            const before = await page.locator('.tm-kanban-card').count();
            await page.evaluate(() => {
                const body = document.querySelector('.tm-kanban-col-body');
                body.scrollTop = body.scrollHeight;
                body.dispatchEvent(new Event('scroll'));
            });
            await page.waitForFunction(n => document.querySelectorAll('.tm-kanban-card').length > n, before, { timeout: 2000 });
        });
        await check('collapsed completed group stays lazy', async () => {
            await page.evaluate(() => largeBoardTest.mount({ combo: true, done: true, inline: false, count: 10000 }));
            await page.waitForTimeout(450);
            assert.equal(await page.locator('.tm-kanban-card').count(), 0);
            const key = await page.locator('.tm-kanban-group-title').first().getAttribute('data-group-key');
            await page.evaluate(key => largeBoardTest.expand(key), key);
            await page.waitForFunction(() => document.querySelectorAll('.tm-kanban-card').length > 0, null, { timeout: 2000 });
            assert.ok(await page.locator('.tm-kanban-card').count() <= 30);
        });
        const cases = [
            { board: 'heading', horizontal: true, perColumn: 200, lanes: true, nested: true },
            { board: 'heading', group: 'time' }, { board: 'heading', group: 'task' },
            { board: 'heading', group: 'quadrant' }, { board: 'heading' },
            { board: 'status' }, { board: 'time' }, { board: 'quadrant' },
            ...['none', 'doc', 'time', 'task', 'quadrant'].map(group => ({ combo: true, group })),
        ];
        for (const options of cases) await check('collapse reveals deferred siblings ' + JSON.stringify(options), async () => {
            await page.evaluate(opts => largeBoardTest.mount(opts), { count: 200, pinCount: 80, ...options });
            const pinned = page.locator('.tm-kanban-group-title[data-group-key$="pinned"]').first();
            await pinned.waitFor({ state: 'visible' });
            // Let the initial observer and delayed layout check settle before the click.
            await page.waitForTimeout(300);
            const column = page.locator('.tm-kanban-col-body:has([data-group-key$="pinned"])').first();
            const ordinary = column.locator('.tm-kanban-card[data-id="task-80"]');
            assert.equal(await ordinary.count(), 0, 'the next group starts outside the loaded prefix');
            await pinned.click();
            const visible = column.locator('.tm-kanban-card:visible');
            await visible.first().waitFor({ state: 'visible', timeout: 2000 });
            const ids = await visible.evaluateAll(nodes => nodes.map(n => Number(n.dataset.id.slice(5))));
            assert.ok(ids.length && ids.every(id => id >= 80), 'only unpinned roots should remain visible');
            assert.equal(await pinned.getAttribute('aria-expanded'), 'false');
            if (!options.group || options.group === 'none') assert.ok(await ordinary.isVisible());
        });
        await check('collapsed document skips its heading subgroups', async () => {
            const firstKey = 'kanban_todo_doc_20261213000000-0000000';
            const initial = await page.evaluate(key => largeBoardTest.mount({
                count: 240, horizontal: true, perColumn: 120, board: 'status', headings: true, collapsed: [key],
            }), firstKey);
            assert.equal(initial.renders, 10);
            const first = page.locator('[data-group-key="' + firstKey + '"]');
            assert.equal(await first.getAttribute('aria-expanded'), 'false');
            assert.equal(await first.locator('..').locator('.tm-kanban-card').count(), 0);
            assert.ok(await page.locator('.tm-kanban-card[data-id="task-120"]').isVisible());
        });
        await check('collapse in a horizontally deferred document column', async () => {
            await page.evaluate(() => {
                const t = largeBoardTest;
                t.mount({ count: 3200, horizontal: true, perColumn: 200, pinOffset: 3000, pinCount: 80, lanes: true });
            });
            const column = page.locator('.tm-kanban-col[data-col-key="doc:20261213000000-0000015"]');
            assert.equal(await column.locator('.tm-kanban-deferred').count(), 1);
            await column.scrollIntoViewIfNeeded();
            const pin = column.locator('[data-group-key$="_doc_pinned"]');
            await pin.waitFor({ state: 'visible' });
            await page.waitForTimeout(300);
            const next = column.locator('.tm-kanban-card[data-id="task-3080"]');
            assert.equal(await next.count(), 0);
            await pin.click();
            await next.waitFor({ state: 'visible' });
            assert.ok(await column.locator('[data-group-key$="__ungrouped"]').isVisible());
            assert.ok(await page.locator('.tm-kanban-deferred').count() > 0, 'leave unseen columns lazy');
        });
        for (const combo of [false, true]) await check('bulk collapse and expand ' + combo, async () => {
            await page.evaluate(async combo => {
                largeBoardTest.mount({ count: 120, nested: true, pinCount: 70, combo, group: 'none' });
                largeBoardTest.SettingsStore.data.collapseAllIncludesGroups = true;
                await tmCollapseAllTasks();
            }, combo);
            assert.equal(await page.locator('.tm-kanban-card:visible').count(), 0);
            await page.waitForFunction(() => !largeBoardTest.state.__tmProgressiveViewRender);
            assert.equal(await page.locator('.tm-kanban-group-title[aria-expanded="false"]:visible').count(), 2);
            await page.evaluate(async () => {
                await tmExpandAllTasks();
                largeBoardTest.SettingsStore.data.collapseAllIncludesGroups = false;
            });
            await page.locator('.tm-kanban-card[data-id="task-1"]').waitFor({ state: 'visible' });
            assert.equal(await page.locator('.tm-kanban-group-title[aria-expanded="false"]').count(), 0);
        });
        for (const combo of [false, true]) await check('reopen a partially loaded heading ' + combo, async () => {
            await page.evaluate(combo => largeBoardTest.mount({
                count: 85, horizontal: true, perColumn: 85, headings: true, headingSize: 80, combo,
            }), combo);
            const headings = page.locator('.tm-kanban-group-title[data-group-key*="h2"]');
            assert.equal(await headings.count(), 2);
            await page.waitForTimeout(300);
            assert.equal(await page.locator('.tm-kanban-card[data-id="task-80"]').count(), 0);
            await headings.first().click();
            await page.locator('.tm-kanban-card[data-id="task-80"]').waitFor({ state: 'visible' });
            await page.waitForFunction(() => !largeBoardTest.state.__tmProgressiveViewRender);
            await headings.first().click();
            // Expansion schedules a deferred scroll restore after replacing the
            // board. Let that frame finish before simulating a user scroll.
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            for (let i = 0; i < 10; i++) {
                const count = await page.locator('.tm-kanban-card:visible').count();
                if (count === 85) break;
                await page.locator('.tm-kanban-col-body').first().evaluate(el => {
                    el.scrollTop = el.scrollHeight;
                    el.dispatchEvent(new Event('scroll'));
                });
                await page.waitForFunction(n => document.querySelectorAll('.tm-kanban-card').length > n, count, { timeout: 1500 });
            }
            const ids = await page.locator('.tm-kanban-card:visible').evaluateAll(nodes => nodes.map(n => n.dataset.id));
            assert.deepEqual(ids, Array.from({ length: 85 }, (_, i) => 'task-' + i));
        });
        assert.deepEqual(errors, []);
        for (const combo of [false, true]) await check('late batch cost ' + combo, async () => {
            await page.evaluate(combo => largeBoardTest.mount({ combo, done: true, count: 10000 }), combo);
            await page.evaluate(() => {
                const job = largeBoardTest.state.__tmProgressiveViewRender;
                if (job.viewportTimer) clearTimeout(job.viewportTimer);
                job.viewportTimer = 0;
                job.batchSize = 990;
                largeBoardTest.load();
                job.batchSize = 10;
            });
            const before = await page.locator('.tm-kanban-card').count();
            const batch = await page.evaluate(() => largeBoardTest.load());
            metrics.push({ combo, loaded: before, lateBatch: batch });
            assert.equal(batch.renders, 10, 'a deep batch must not regenerate the thousand mounted cards');
            assert.equal(await page.locator('.tm-kanban-card').count(), before + 10);
        });
        for (const combo of [false, true]) await check('mobile dates ' + combo, async () => {
            await page.setViewportSize({ width: 390, height: 844 });
            await page.addStyleTag({ content: '#host { width: 390px; }' });
            await page.evaluate(combo => largeBoardTest.mount({ combo, done: true, count: 1173, dates: true }), combo);
            await page.waitForTimeout(200);
            const before = await page.locator('.tm-kanban-card').count();
            await page.evaluate(() => {
                const body = document.querySelector('.tm-kanban-col-body');
                body.scrollTop = body.scrollHeight;
                body.dispatchEvent(new Event('scroll'));
            });
            await page.waitForFunction(n => document.querySelectorAll('.tm-kanban-card').length > n, before, { timeout: 2000 });
        });
        await page.setViewportSize({ width: 1550, height: 850 });
        await page.addStyleTag({ content: '#host { width: 1440px; }' });
        for (const scenario of ['normal', 'verify', 'revision', 'projection', 'refresh-failed', 'drag', 'rapid', 'retry', 'interaction']) {
            await check('horizontal ' + scenario, async () => {
                const start = await page.evaluate(() => {
                    largeBoardTest.mount({ count: 88, horizontal: true });
                    return largeBoardTest.inspectHorizontal();
                });
                assert.ok(start.total === 22 && start.deferred >= 15 && start.end > 0, JSON.stringify(start));
                await page.evaluate(s => largeBoardTest.jump(s), scenario);
                if (scenario === 'drag') {
                    await page.waitForTimeout(160);
                    const during = await page.evaluate(() => largeBoardTest.inspectHorizontal());
                    assert.ok(during.cards.every(n => n === 0), 'do not patch while dragging a task');
                    await page.evaluate(() => { largeBoardTest.state.draggingTaskId = ''; });
                }
                try {
                    await page.waitForFunction(() => {
                        const v = largeBoardTest.inspectHorizontal();
                        return v.offset >= v.end - 1 && v.cards.length && v.cards.every(n => n === 4);
                    }, null, { timeout: 900 });
                } catch { assert.fail(JSON.stringify(await page.evaluate(() => largeBoardTest.inspectHorizontal()))); }
                const final = await page.evaluate(() => {
                    const ids = Array.from(document.querySelectorAll('.tm-kanban-card[data-id]'), node => node.dataset.id);
                    return { ...largeBoardTest.inspectHorizontal(), unique: new Set(ids).size === ids.length };
                });
                assert.ok(final.unique && final.deferred > 0, 'no duplicates or eager loading of the whole board');
            });
        }
        await check('document labels stay on root cards only', async () => {
            const labels = await page.evaluate(() => ['status', 'heading', 'time'].map(board => {
                const t = largeBoardTest;
                t.mount({ count: 6, board, nested: true });
                const root = t.state.modal.querySelector('[data-id="task-0"].tm-kanban-card');
                const sub = root.querySelector('.tm-kanban-subtask-row');
                return [root.querySelectorAll('.tm-kanban-chip--doc').length, sub.querySelectorAll('.tm-kanban-chip--doc').length];
            }));
            assert.deepEqual(labels, [[1, 0], [0, 0], [1, 0]]);
        });
        await check('saved viewport after leaving the board stays in its own group', async () => {
            const result = await page.evaluate(() => {
                const t = largeBoardTest, wide = { count: 88, horizontal: true };
                t.mount(wide);
                const body = t.state.modal.querySelector('.tm-body--kanban');
                body.scrollLeft = body.scrollWidth;
                t.capture('kanban', t.state.modal);
                t.mount({ ...wide, retainScroll: true });
                t.restore('kanban', t.state.modal);
                const same = t.inspectHorizontal();
                t.mount({ ...wide, groupId: 'other', retainScroll: true });
                t.restore('kanban', t.state.modal);
                return { same, other: t.inspectHorizontal() };
            });
            assert.ok(result.same.offset > 0 && result.same.cards.every(n => n > 0), JSON.stringify(result));
            assert.ok(result.other.offset === 0 && result.other.cards.every(n => n > 0), JSON.stringify(result));
        });
        await check('first cards use the target group viewport', async () => {
            const result = await page.evaluate(() => {
                const t = largeBoardTest;
                const wide = { count: 88, horizontal: true };
                t.mount(wide);
                const scrollToEnd = () => {
                    const body = t.state.modal.querySelector('.tm-body--kanban');
                    body.scrollLeft = body.scrollWidth;
                    return body.scrollLeft;
                };
                const oldLeft = scrollToEnd();
                t.mount({ ...wide, retainBody: true });
                const lastCount = t.state.modal.querySelector('.tm-kanban-col:last-child').querySelectorAll('.tm-kanban-card').length;
                scrollToEnd();
                const initial = t.mount({ count: 72, horizontal: true, groupId: 'smaller', perColumn: 18, retainBody: true });
                return { oldLeft, lastCount, initial, ...t.inspectHorizontal() };
            });
            console.log('Cross-group first render:', result);
            assert.ok(result.oldLeft > result.end && result.lastCount === 4, JSON.stringify(result));
            assert.ok(result.cards.every(n => n > 0) && result.initial.renders < 72, JSON.stringify(result));
        });
        await check('horizontal cancelled group', async () => {
            await page.evaluate(async () => {
                largeBoardTest.mount({ count: 88, horizontal: true });
                await largeBoardTest.jump('revision');
                largeBoardTest.SettingsStore.data.currentGroupId = 'next-group';
            });
            await page.waitForTimeout(180);
            const switched = await page.evaluate(() => largeBoardTest.inspectHorizontal());
            assert.ok(switched.cards.every(n => n === 0), 'old viewport callbacks must not commit after a group switch');
        });
        assert.deepEqual(errors, []);
        const output = path.join(root, 'output/playwright');
        fs.mkdirSync(output, { recursive: true });
        fs.writeFileSync(path.join(output, 'kanban-large-column-' + (baseline ? 'before' : 'after') + '.json'),
            JSON.stringify({ baseline, metrics, failures }, null, 2));
        console.log(JSON.stringify({ baseline, metrics, failures }, null, 2));
        if (!baseline) assert.deepEqual(failures, []);
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
