'use strict';

// Real filters, projection cache, column windows and layout. No SiYuan data or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const benchmark = process.argv.includes('--bench');
const fixture = source.slice(0, startup) + `
    SettingsStore.loaded = WhiteboardStore.loaded = true;
    SettingsStore.save = async () => {};
    window.boardTest = { state, settings: SettingsStore.data, store: __tmTaskStore, applyFilters,
        cancel: __tmCancelProgressiveViewRender, reset: __tmResetViewRenderWindow,
        restore: __tmTryRestoreCachedCustomBoardProjection, render: __tmBuildRenderSceneKanbanBodyHtml };
})();`;

function setup({ scenario, mobile }) {
    const { state, settings, store } = window.boardTest;
    const count = scenario === 'small' ? 500 : 30 * 52 * 10;
    const history = scenario === 'history';
    const overlap = scenario === 'overlap';
    const docs = Array.from({ length: scenario === 'long' ? 1 : 10 }, (_, i) => '20261218000000-' + String(i).padStart(7, '0'));
    const priorities = ['high', 'medium', 'low'];
    const tasks = Array.from({ length: count }, (_, i) => {
        const age = Math.floor(i * 7 / 30);
        const done = history && age >= 28;
        const task = { id: '20261219000000-' + String(i).padStart(7, '0'), root_id: docs[i % docs.length],
            content: 'Task ' + i, markdown: '- [' + (done ? 'x' : ' ') + '] Task ' + i, taskMarker: done ? 'x' : ' ',
            done, children: [], priority: overlap ? priorities[i % 3] : 'medium' };
        if (history) {
            const d = new Date();
            d.setDate(d.getDate() - age);
            task.startDate = task.completionTime = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
        }
        return task;
    });
    if (history) tasks[120].parent_task_id = tasks[0].id; // Hidden, but still part of the parent's progress.
    const tree = docs.map((id, i) => ({ id, name: 'Doc ' + i, tasks: tasks.filter(t => t.root_id === id) }));
    const boards = tree.map((d, i) => ({ id: 'column' + i, name: d.name, groupMode: 'doc', ruleId: overlap ? 'r' + i : '' }));
    const modal = document.getElementById('manager');
    modal.className = 'tm-modal' + (mobile ? ' tm-modal--mobile' : '');
    Object.assign(settings, { currentGroupId: 'all', selectedDocIds: docs, enableTomatoIntegration: false, newTaskDocId: '',
        kanbanBoardMode: 'heading', kanbanAppearance: 'lanes', kanbanShowDoneColumn: false, kanbanFillColumns: false,
        customBoardSets: [{ id: 'one', name: 'Test', boards }], activeCustomBoardSetId: 'one' });
    const filterRules = overlap ? boards.map((b, i) => ({ id: b.ruleId, name: b.ruleId, enabled: true,
        conditions: [{ field: 'priority', operator: '=', value: priorities[i % 3] }] })) : [];
    Object.assign(state, { modal, activeDocId: 'all', taskTree: tree, allDocuments: tree.slice(), filteredTasks: tasks,
        flatTasks: Object.fromEntries(tasks.map(t => [t.id, t])), otherBlocks: [], __tmLoadedDocIdsForTasks: docs,
        groupByDocName: true, groupByTime: false, groupByTaskName: false, quadrantEnabled: false, currentRule: null,
        rule: {}, showCompletedTasks: false, collapsedGroups: new Set(), expandedCompletedGroups: new Set(), searchKeyword: '', filterRules,
        __tmCustomBoardSourceDocIdsByBoard: Object.fromEntries(boards.map((b, i) => [b.id, overlap ? docs : [docs[i]]])) });
    store.replaceFlat(state.flatTasks, { authoritative: true, mergeOtherBlocks: false });
}

function measure({ mode, mobile, steps }) {
    const api = window.boardTest, { state } = api, host = state.modal;
    api.cancel();
    state.viewMode = mode === 'restore' ? 'comboBoard' : mode;
    state.__tmKanbanRenderIndexCache = null;
    api.reset(state.viewMode);
    host.innerHTML = '';
    host.setAttribute('data-tm-render-mode', state.viewMode);
    void host.offsetHeight;
    const start = performance.now();
    if (mode === 'restore') {
        if (!api.restore()) throw Error('Expected a combination board cache hit');
    } else api.applyFilters();
    const filtered = performance.now();
    host.innerHTML = api.render({ isMobile: mobile, fullShell: true,
        customBoardColumns: mode === 'kanban' ? undefined : state.customBoardProjection });
    void host.offsetHeight;
    const end = performance.now();
    const projected = state.__tmKanbanRenderIndexCache.projectedById.size;
    const first = host.querySelector('.tm-kanban-card');
    const initial = host.querySelectorAll('.tm-kanban-card').length;
    const job = state.__tmProgressiveViewRender;
    const last = job.columns.at(-1);
    const load = column => {
        const t = performance.now();
        const result = column.loadNextBatch(host);
        void host.offsetHeight;
        if (result?.retry) throw Error('Unexpected deferred batch');
        return { ms: performance.now() - t, done: result?.done };
    };
    const lastColumn = last !== job.columns[0] && !last.loaded ? load(last).ms : 0;
    const batches = [];
    for (let i = 0; i < steps; i++) {
        const { ms, done } = load(job.columns[0]);
        batches.push(ms);
        if (done) break;
    }
    const ids = Array.from(host.querySelector('.tm-kanban-col').querySelectorAll('.tm-kanban-card'), el => el.dataset.id);
    const progress = host.querySelector('.tm-kanban-col-progress');
    const avg = list => list.reduce((sum, value) => sum + value, 0) / list.length;
    return { times: [filtered - start, end - start, lastColumn, avg(batches.slice(0, 5)), avg(batches.slice(-5))],
        visible: state.filteredTasks.length, projected, initial, retained: first.isConnected, size: ids.length, unique: new Set(ids).size,
        completed: progress?.dataset.progressDone, child: first.querySelector('[data-tm-subtask-progress-owner]')?.style.width,
        columns: mode === 'kanban' ? [] : state.customBoardProjection.map(c => [c.tasks.length, c.tasks[0]?.priority]) };
}

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        for (const mobile of [false, true]) for (const scenario of ['small', 'history', 'active', 'overlap', 'long']) {
            const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile });
            await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="manager" style="font:14px/1.5 sans-serif;--tm-font-size:14px"></div>' }));
            await page.goto('http://127.0.0.1/');
            await page.addStyleTag({ content: read('task-horizon.css') + 'body{margin:0}#manager{position:relative;width:100vw;height:100vh}.tm-body{height:100%;box-sizing:border-box}' });
            await page.addScriptTag({ content: fixture });
            await page.evaluate(setup, { mobile, scenario });
            if (mobile && benchmark) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
            const long = scenario === 'long';
            const modes = scenario === 'overlap' ? ['comboBoard', 'restore'] : long ? ['kanban', 'comboBoard'] : ['kanban', 'comboBoard', 'restore'];
            for (const mode of modes) {
                const runs = [];
                const reps = benchmark ? (long ? 3 : 5) : 1;
                for (let i = benchmark ? -1 : 0; i < reps; i++) {
                    const r = await page.evaluate(measure, { mobile, mode, steps: long ? 32 : 15 });
                    assert.equal(r.visible, scenario === 'history' ? 120 : scenario === 'small' ? 500 : 15600);
                    // Only combination boards snap to a full mobile viewport. The
                    // ordinary board also renders the partially visible second column.
                    assert.equal(r.initial, long ? 10 : !mobile ? 50 : mode === 'kanban' ? 20 : 10);
                    assert.equal(r.retained, true);
                    assert.equal(r.unique, r.size);
                    assert.equal(r.size, long ? 330 : scenario === 'history' ? 12 : scenario === 'small' ? 50 : 160);
                    if (scenario === 'history' || mode !== 'kanban') assert.ok(r.projected < 200, `unexpected full projection: ${r.projected}`);
                    if (scenario === 'history') {
                        assert.equal(r.child, '100%');
                        if (mode === 'kanban') assert.equal(r.completed, '1548');
                    }
                    if (scenario === 'overlap') assert.deepEqual(r.columns, Array.from({ length: 10 }, (_, j) => [5200, ['high', 'medium', 'low'][j % 3]]));
                    if (i >= 0) runs.push(r.times);
                }
                const median = runs[0].map((_, j) => runs.map(row => row[j]).sort((a, b) => a - b)[Math.floor(reps / 2)].toFixed(1));
                console.log(mobile ? 'mobile' : 'desktop', scenario, mode, 'filter/total/lastColumn/first5/last5 ms:', median.join(' '));
            }
            await page.close();
        }
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
