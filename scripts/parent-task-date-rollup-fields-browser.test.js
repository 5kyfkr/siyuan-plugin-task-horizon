'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('./i18n-browser-fixture');

const root = path.resolve(__dirname, '..');
const manifest = require('../src/task-horizon/manifest.main.json');
const source = manifest.scripts.map(file => fs.readFileSync(path.join(root, 'src/task-horizon', file), 'utf8')).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const runtime = source.slice(0, startup) + `
    SettingsStore.loaded = WhiteboardStore.loaded = true;
    SettingsStore.save = async () => {};
    WhiteboardStore.scheduleSave = () => {};
    const docId = '20261221000000-doc0001';
    const makeTask = (id, dateMode, children = []) => __tmCacheTaskInState({
        id, dateMode, children, root_id: docId, content: id, markdown: '- [ ] ' + id,
        startDate: '2031-12-21', completionTime: '2032-01-15', done: false,
    });
    const child = makeTask('child', 'manual');
    const parent = makeTask('parent', 'rollup', [child]);
    child.parentTaskId = parent.id;
    const dates = ['startDate', 'completionTime'];
    Object.assign(SettingsStore.data, {
        currentGroupId: 'all', selectedDocIds: [docId], newTaskDocId: '',
        columnOrder: ['content', ...dates], timelineColumnOrder: ['content', ...dates],
        checklistCompactMode: true, desktopChecklistCompactMetaFields: dates,
        kanbanCardFields: ['startDate', 'date'], whiteboardCardFields: ['startDate', 'date'],
        whiteboardPlacedTaskIds: { parent: true }, whiteboardNodePos: { parent: { x: 40, y: 50, docId } },
    });
    Object.assign(state, {
        modal: document.querySelector('main'), activeDocId: docId, groupByDocName: false, groupByTime: false,
        taskTree: [{ id: docId, name: 'Project', tasks: [parent] }], filteredTasks: [parent, child],
        listRenderLimit: 100, timelineMobileSidebarExpanded: true, collapsedTaskIds: new Set(),
    });
    const builders = {
        checklist: __tmBuildRenderSceneChecklistBodyHtml, list: __tmBuildRenderSceneListBodyHtml,
        timeline: () => __tmBuildRenderSceneTimelineBodyHtml({ rowModel: __tmBuildTaskRowModel() }),
        kanban: __tmBuildRenderSceneKanbanBodyHtml, whiteboard: __tmBuildRenderSceneWhiteboardBodyHtml,
        detail: () => [parent, child].map(task => '<section data-id="' + task.id + '">'
            + __tmBuildTaskDetailInnerHtml(task, { embedded: true }) + '</section>').join(''),
    };
    window.renderDates = (view, dueOnly = false) => {
        state.viewMode = view;
        state.groupByDocName = view === 'list' || view === 'timeline';
        state.activeDocId = state.groupByDocName ? 'all' : docId;
        if (dueOnly) {
            SettingsStore.data.columnOrder = ['content', 'completionTime'];
            SettingsStore.data.timelineColumnOrder = ['content', 'completionTime'];
        }
        state.modal.innerHTML = builders[view]();
    };
    window.patchDates = patch => {
        __tmTaskStore.patchLocal(parent.id, patch);
        if (state.viewMode === 'detail') {
            return __tmPatchTaskDetailPanelInPlace(state.modal.querySelector('section'), parent.id, patch);
        }
        return __tmViewControllers[state.viewMode].patchTask(parent.id, patch);
    };
    window.snapshotModes = () => {
        const modes = [];
        for (const dateMode of ['rollup', 'manual']) {
            WhiteboardStore.upsertTask({ ...parent, dateMode }, { persist: false });
            WhiteboardStore.normalize();
            modes.push(__tmBuildTaskDetailWhiteboardSnapshotTask(parent.id).dateMode);
        }
        return modes;
    };
})();`;

test('rollup dates stay distinct from manual dates on first paint and mode-only updates', async t => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().isNavigationRequest()
        ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><main class="tm-modal"></main>' })
        : route.fulfill({ json: { code: 0, data: [] } }));
    await page.goto('http://localhost/');
    await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
    await page.addStyleTag({ content: `
        main { --tm-primary-color:#008064; --tm-secondary-text:color-mix(in srgb,#1a1a2e 50%,transparent); --tm-task-meta-color:var(--tm-secondary-text); --foreground:var(--tm-text-color); }
        * { transition:none!important }
        .tm-modal table tr[data-id] td.tm-task-meta-cell { color:var(--tm-task-meta-color)!important; }
        .tm-modal table tr[data-id] { background:rgba(200,60,60,.08) }
    ` });
    await page.addScriptTag({ content: runtime });
    assert.deepEqual(errors, []);
    for (const view of ['checklist', 'list', 'timeline', 'kanban', 'whiteboard', 'detail']) {
        await t.test(view, async () => {
            await page.evaluate(view => renderDates(view), view);
            const read = () => page.evaluate(view => {
                const card = view === 'whiteboard' || view === 'kanban';
                const fields = view === 'checklist' ? ['startDateCompact', 'completionTimeCompact']
                    : ['startDate', card ? 'date' : 'completionTime'];
                const colors = id => {
                    const selector = view === 'whiteboard' ? '.tm-whiteboard-node[data-task-id="' + id + '"]'
                        : (card ? '.tm-kanban-card' : '') + '[data-id="' + id + '"]';
                    const row = document.querySelector(selector);
                    return fields.map((field, i) => {
                        const target = view === 'detail' ? '[data-tm-detail-chip-face="' + (i ? 'timeHub' : 'startDate') + '"] .tm-task-detail-core-chip__text'
                            : '[data-tm-task-time-field="' + field + '"]';
                        const element = row?.querySelector(target);
                        if (!element?.textContent) throw Error(id + ' missing ' + field);
                        return getComputedStyle(element).color;
                    });
                };
                return { parent: colors('parent'), child: colors('child') };
            }, view);
            for (const mode of ['light', 'dark']) {
                const { gray, expected } = await page.evaluate(mode => {
                    document.documentElement.dataset.themeMode = mode;
                    const probe = document.createElement('span');
                    probe.style.color = 'var(--tm-rollup-date-color)';
                    document.querySelector('main').append(probe);
                    const color = getComputedStyle(probe).color;
                    probe.remove();
                    return { gray: color, expected: mode === 'dark' ? '#707070' : '#a9a9a9' };
                }, mode);
                assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tm-rollup-date-color').trim()), expected);
                const iconColors = () => page.locator('section[data-id="parent"] :is([data-tm-detail-date-trigger], [data-tm-detail-time-hub-trigger]) .tm-task-detail-core-chip__icon')
                    .evaluateAll(icons => icons.map(icon => getComputedStyle(icon).color));
                const icons = view === 'detail' ? await iconColors() : [];
                const initial = await read();
                assert.deepEqual(initial.parent, [gray, gray]);
                assert.ok(initial.child.every(color => color !== gray));
                assert.ok(await page.evaluate(() => patchDates({ dateMode: 'manual' })));
                assert.deepEqual(await read(), { parent: initial.child, child: initial.child });
                if (view === 'detail') {
                    assert.equal(icons.length, 2);
                    assert.deepEqual(await iconColors(), icons);
                }
                assert.ok(await page.evaluate(() => patchDates({ dateMode: 'rollup' })));
                assert.deepEqual(await read(), initial);
            }
            const initial = await read();
            await page.evaluate(() => patchDates({ startDate: '2000-01-01', completionTime: '2000-01-02' }));
            assert.deepEqual(await read(), initial, 'overdue dates remain gray only on the rollup task');
            await page.evaluate(() => patchDates({ startDate: '2031-12-21', completionTime: '2032-01-15' }));
        });
    }
    await t.test('a schedule beside a rollup date keeps its regular text color', async () => {
        const [text, scheduleColor, regularColor] = await page.evaluate(() => {
            const panel = document.querySelector('section[data-id="parent"]');
            panel.__tmTaskDetailTimeHubScheduleText = '09:00';
            patchDates({ dateMode: 'rollup' });
            const face = panel.querySelector('[data-tm-detail-chip-face="timeHub"]');
            const extra = face.querySelector('.tm-task-detail-time-hub-extra');
            return [extra.textContent, getComputedStyle(extra).color, getComputedStyle(face).color];
        });
        assert.equal(text, ' · 09:00');
        assert.equal(scheduleColor, regularColor);
    });
    for (const view of ['list', 'timeline']) {
        await t.test(view + ' grouped by document with only the due date visible', async () => {
            await page.evaluate(view => renderDates(view, true), view);
            assert.equal(await page.locator('tr[data-id] [data-tm-task-time-field="startDate"]').count(), 0);
            const due = page.locator('tr[data-id] [data-tm-task-time-field="completionTime"]');
            const colors = () => due.evaluateAll(cells => cells.map(cell => getComputedStyle(cell).color));
            const initial = await colors();
            assert.equal(initial.length, 2);
            assert.notEqual(initial[0], initial[1]);
            await page.evaluate(() => patchDates({ dateMode: 'manual' }));
            assert.deepEqual(await colors(), [initial[1], initial[1]]);
            await page.evaluate(() => patchDates({ dateMode: 'rollup' }));
        });
    }
    assert.deepEqual(await page.evaluate(() => snapshotModes()), ['rollup', 'manual']);
    assert.deepEqual(errors, []);
});
