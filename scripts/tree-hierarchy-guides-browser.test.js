'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'output/playwright/tree-hierarchy-guides');
fs.mkdirSync(output, { recursive: true });
const { chromium } = require(path.join(root, 'scripts/i18n-browser-fixture'));
const manifest = require(path.join(root, 'src/task-horizon/manifest.main.json'));
const source = manifest.scripts.map(file => fs.readFileSync(path.join(root, 'src/task-horizon', file), 'utf8')).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const runtime = source.slice(0, startup) + `
    const task = (id, children = [], content = id) => {
        const value = __tmCacheTaskInState({ id, children, content, root_id: 'tree-doc', startDate: '2026-12-24', completionTime: '2026-12-26' });
        children.forEach(child => { child.parentTaskId = id; });
        return value;
    };
    const roots = [task('root', [
        task('a', [task('a1'), task('a2')], '任务编排与每日规划'),
        task('b', [task('b1', [task('b11'), task('b12')]), task('b2')], '项目管理页'),
        task('c', [task('c1', [task('c11'), task('c12')]), task('c2')], '主页视图优化'),
    ], '短期计划'), task('next', [], '下一条父任务')];
    const orderedTasks = [];
    const visit = value => { orderedTasks.push(value); value.children.forEach(visit); };
    roots.forEach(visit);
    Object.assign(state, { modal: document.querySelector('main'), viewMode: 'timeline', activeDocId: 'tree-doc',
        groupByDocName: false, groupByTaskName: false, groupByTime: false, quadrantEnabled: false,
        taskTree: [{ id: 'tree-doc', name: 'Project', tasks: roots }], listRenderLimit: 100, timelineMobileSidebarExpanded: true });
    SettingsStore.loaded = true;
    SettingsStore.save = async () => {};
    SettingsStore.data.timelineForceSortByCompletionNearToday = false;
    SettingsStore.data.timelineColumnOrder = ['content', 'startDate', 'completionTime'];
    SettingsStore.data.timelineContentWidth = 280;
    SettingsStore.data.collapseAnimMode = 'none';
    let hidden = [];
    window.treeTest = {
        mount(config = {}) {
            state.viewMode = 'timeline';
            state.groupByDocName = !!config.groupByDocName;
            if (config.hidden) hidden = config.hidden;
            if (config.collapsed) state.collapsedTaskIds = new Set(config.collapsed);
            state.filteredTasks = orderedTasks.filter(value => !hidden.includes(value.id));
            const full = __tmBuildTaskRowModel();
            state.__tmTimelineFullRowModel = full;
            state.modal.innerHTML = __tmBuildRenderSceneTimelineBodyHtml({ rowModel: config.limit ? __tmSliceTaskRowModelByTaskWindow(full, 0, config.limit).rows : full });
            if (!config.limit) __tmRerenderTimelineInPlace(state.modal, { rowModel: full });
        },
        refresh() { return __tmRerenderTimelineInPlace(state.modal, { taskIds: ['a1'] }); },
        append(start) {
            const full = state.__tmTimelineFullRowModel;
            return __tmRerenderTimelineInPlace(state.modal, { rowModel: __tmSliceTaskRowModelByTaskWindow(full, start, 100).rows, rangeRowModel: full, appendOnly: true });
        },
        compareTable() {
            state.viewMode = 'list';
            const table = document.createElement('table');
            table.innerHTML = '<tbody>' + renderTaskList({ colOrder: ['content'] }) + '</tbody>';
            state.viewMode = 'timeline';
            return Array.from(table.querySelectorAll('tr[data-id]')).map(row => ({ id: row.dataset.id, guides: row.querySelector('.tm-tree-guides')?.outerHTML || '' }));
        },
        mountTable() {
            state.viewMode = 'list';
            state.modal.innerHTML = '<div class="tm-body tm-body--list"><table id="tmTaskTable" class="tm-table"><tbody>' + renderTaskList({ colOrder: ['content'] }) + '</tbody></table></div>';
        },
    };
    treeTest.mount();
})();`;

test('timeline table uses the same hierarchy guides through every render path', async t => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().isNavigationRequest()
        ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><main class="tm-modal tm-modal--task-checkbox-circle"></main>' })
        : route.fulfill({ json: { code: 0, data: [] } }));
    await page.goto('http://localhost/');
    await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
    await page.addStyleTag({ content: 'body{margin:0;background:var(--tm-bg-color)}main.tm-modal{position:relative;inset:auto;transform:none;display:flex;flex-direction:column;width:1200px;height:820px;margin:12px;background:var(--tm-bg-color);color:var(--tm-text-color);--tm-font-size:14px;--tm-row-height:32px;font:14px/1.5 sans-serif}' });
    await page.addScriptTag({ content: runtime });
    const row = id => page.locator('#tmTimelineLeftTable tr[data-id="' + id + '"]');
    const data = id => row(id).locator('.tm-tree-guide-line').evaluateAll(elements => elements.map(el => ({
        left: parseFloat(el.style.left), last: el.classList.contains('tm-tree-guide-line--last'), start: el.classList.contains('tm-tree-guide-line--start'),
    })));
    const signature = () => page.locator('#tmTimelineLeftTable tr[data-id]').evaluateAll(elements => elements.map(el => ({ id: el.dataset.id, guides: el.querySelector('.tm-tree-guides')?.outerHTML || '' })));
    const assertRowConnections = async selector => {
        const rows = await page.locator(selector).evaluateAll(elements => elements.map(row => ({
            id: row.dataset.id,
            guides: Array.from(row.querySelectorAll('.tm-tree-guide-line')).map(el => {
                const bounds = el.getBoundingClientRect();
                return { left: bounds.left, top: bounds.top, bottom: bounds.bottom, last: el.classList.contains('tm-tree-guide-line--last') };
            }),
        })));
        let connections = 0;
        rows.slice(1).forEach((row, index) => {
            row.guides.forEach(guide => {
                const previous = rows[index].guides.find(value => !value.last && value.left === guide.left);
                if (!previous) return;
                assert.ok(Math.abs(previous.bottom - guide.top) < 0.01, rows[index].id + ' to ' + row.id + ' must meet without overlapping');
                connections++;
            });
        });
        assert.ok(connections >= 10);
    };

    await t.test('matches table hierarchy markup and preserves nested continuations', async () => {
        assert.deepEqual(await signature(), await page.evaluate(() => treeTest.compareTable()));
        assert.deepEqual((await data('b12')).map(value => [value.left, value.last]), [[18, false], [34, false], [50, true]]);
        assert.deepEqual((await data('c12')).map(value => [value.left, value.last]), [[34, false], [50, true]]);
        assert.deepEqual((await data('c2')).map(value => [value.left, value.last]), [[34, true]]);
        assert.equal(await row('next').locator('.tm-tree-guides').count(), 0);
    });
    await t.test('stems connect parent checkboxes to complete row boundaries', async () => {
        for (const id of ['root', 'a', 'b', 'b1', 'c', 'c1']) {
            const geometry = await row(id).evaluate(el => {
                const checkbox = el.querySelector('.tm-task-checkbox').getBoundingClientRect();
                const stem = el.querySelector('.tm-tree-guide-line--start');
                const stemBox = stem.getBoundingClientRect();
                const top = stemBox.top + parseFloat(getComputedStyle(stem, '::before').top);
                const rowBox = el.getBoundingClientRect();
                return { top, checkboxBottom: checkbox.bottom, bottom: stemBox.bottom, rowBottom: rowBox.bottom, rowHeight: rowBox.height };
            });
            assert.ok(geometry.top <= geometry.checkboxBottom && geometry.top >= geometry.checkboxBottom - 1.5, JSON.stringify(geometry));
            assert.ok(Math.abs(geometry.bottom - geometry.rowBottom) < 1, JSON.stringify(geometry));
            assert.equal(geometry.rowHeight, 32);
        }
        const continuous = await row('b12').locator('.tm-tree-guide-line').first().evaluate(el => {
            const style = getComputedStyle(el, '::before');
            return [style.top, style.bottom];
        });
        assert.deepEqual(continuous, ['0px', '0px']);
    });
    await t.test('parent stems meet square and circular checkbox borders without a gap', async () => {
        try {
            for (const theme of ['light', 'dark']) {
                for (const shape of ['square', 'circle']) {
                    for (const wrap of [false, true]) {
                        for (const height of [24, 31, 32, 42]) {
                            for (const surface of ['timeline', 'list']) {
                                await page.evaluate(({ theme, shape, wrap, height, surface }) => {
                                    document.documentElement.dataset.themeMode = theme;
                                    const modal = document.querySelector('main');
                                    modal.classList.toggle('tm-modal--task-checkbox-circle', shape === 'circle');
                                    modal.classList.toggle('tm-modal--task-wrap', wrap);
                                    modal.style.setProperty('--tm-row-height', height + 'px');
                                    treeTest.mount({ collapsed: [], hidden: [] });
                                    if (surface === 'list') {
                                        treeTest.mountTable();
                                        const table = document.querySelector('#tmTaskTable');
                                        table.style.cssText = 'width:200px;min-width:0;table-layout:fixed';
                                        table.querySelectorAll('.tm-task-content-cell').forEach(cell => { cell.style.minWidth = '0'; cell.style.width = 'auto'; });
                                    }
                                }, { theme, shape, wrap, height, surface });
                                const stems = await page.locator('.tm-tree-guide-line--start').evaluateAll(elements => elements.map(stem => {
                                    const checkbox = stem.closest('tr').querySelector('.tm-task-checkbox').getBoundingClientRect();
                                    const bounds = stem.getBoundingClientRect();
                                    return { id: stem.closest('tr').dataset.id, gap: bounds.top + parseFloat(getComputedStyle(stem, '::before').top) - checkbox.bottom };
                                }));
                                const label = [theme, shape, wrap, height, surface].join(' ');
                                assert.equal(stems.length, 6, label);
                                stems.forEach(stem => assert.ok(stem.gap <= 0 && stem.gap >= -1.5, label + ' ' + JSON.stringify(stem)));
                                if (height === 32 && wrap) {
                                    if (surface === 'list') {
                                        const titleHeight = await page.locator('tr[data-id="a"] .tm-task-text').evaluate(el => el.getBoundingClientRect().height);
                                        assert.ok(titleHeight > 32, label + ' title wraps onto two lines');
                                    }
                                    await page.screenshot({ path: path.join(output, 'checkbox-' + surface + '-' + shape + '-' + theme + '.png'), fullPage: true });
                                }
                            }
                        }
                    }
                }
            }
        } finally {
            await page.evaluate(() => {
                document.documentElement.dataset.themeMode = 'light';
                const modal = document.querySelector('main');
                modal.classList.add('tm-modal--task-checkbox-circle');
                modal.classList.remove('tm-modal--task-wrap');
                modal.style.setProperty('--tm-row-height', '32px');
                treeTest.mount({ collapsed: [], hidden: [] });
            });
        }
    });
    await t.test('small custom heights keep grouped timeline rows aligned and their contents inside', async () => {
        const modal = page.locator('main');
        const originalStyle = await modal.getAttribute('style');
        try {
            await page.evaluate(() => treeTest.mount({ groupByDocName: true }));
            assert.ok(await page.locator('#tmTimelineLeftTable .tm-group-row').count());
            assert.ok(await page.locator('#tmGanttBody .tm-gantt-bar').count());
            for (const [font, requested, expected] of [[18, 2, 31], [10, 2, 24], [14, 2, 25], [17, 2, 29.5], [18, 40, 40]]) {
                const sizes = await modal.evaluate((el, { font, requested }) => {
                    el.style.setProperty('--tm-font-size', font + 'px');
                    el.style.setProperty('--tm-row-height', requested + 'px');
                    const rows = [...el.querySelectorAll('#tmTimelineLeftTable tbody tr')];
                    const grid = el.querySelectorAll('#tmGanttBody .tm-gantt-row');
                    return rows.map((row, index) => {
                        const right = grid[index];
                        const leftBox = row.getBoundingClientRect();
                        const rightBox = right.getBoundingClientRect();
                        const title = row.querySelector('.tm-task-text, .tm-group-sticky').getBoundingClientRect();
                        const bar = right.querySelector('.tm-gantt-bar')?.getBoundingClientRect();
                        return {
                            height: leftBox.height,
                            aligned: leftBox.top === rightBox.top && leftBox.bottom === rightBox.bottom,
                            fits: title.top >= leftBox.top && title.bottom <= leftBox.bottom
                                && (!bar || (bar.top >= rightBox.top && bar.bottom <= rightBox.bottom)),
                        };
                    });
                }, { font, requested });
                assert.ok(sizes.length > 10);
                for (const pair of sizes) {
                    assert.deepEqual(pair, { height: expected, aligned: true, fits: true }, `font ${font}px, requested ${requested}px`);
                }
            }
        } finally {
            await modal.evaluate((el, style) => {
                el.style.cssText = style || '';
                treeTest.mount();
            }, originalStyle);
        }
    });
    await t.test('buttons fit to the left of the guide and click through native collapse handlers', async () => {
        for (const id of ['a', 'b', 'b1', 'c', 'c1']) {
            const button = await row(id).locator('.tm-tree-toggle').boundingBox();
            const branch = await row(id).locator('.tm-tree-guide-line--branch').boundingBox();
            assert.ok(button.x + button.width < branch.x, id);
        }
        await row('c').locator('.tm-tree-toggle').click();
        await row('c1').waitFor({ state: 'hidden' });
        const collapsedState = await row('c').evaluate(el => ({
            marked: el.querySelector('.tm-task-leading')?.classList.contains('tm-task-leading--collapsed') || false,
            startDisplay: getComputedStyle(el.querySelector('.tm-tree-guide-line--start')).display,
        }));
        assert.deepEqual(collapsedState, { marked: true, startDisplay: 'none' });
        await row('c').locator('.tm-tree-toggle').click();
        await row('c1').waitFor({ state: 'visible' });
        const expandedState = await row('c').evaluate(el => ({
            marked: el.querySelector('.tm-task-leading')?.classList.contains('tm-task-leading--collapsed') || false,
            startDisplay: getComputedStyle(el.querySelector('.tm-tree-guide-line--start')).display,
        }));
        assert.deepEqual(expandedState, { marked: false, startDisplay: 'block' });
    });
    await t.test('initial, targeted refresh and append-only rendering produce identical guides', async () => {
        await page.evaluate(() => treeTest.mount({ collapsed: [], hidden: [] }));
        const expected = await signature();
        assert.equal(await page.evaluate(() => treeTest.refresh()), true);
        assert.deepEqual(await signature(), expected);
        await page.evaluate(() => treeTest.mount({ limit: 3 }));
        assert.equal(await row('a1').locator('.tm-tree-guide-line--last').count(), 0);
        assert.equal(await page.evaluate(() => treeTest.append(3)), true);
        assert.deepEqual(await signature(), expected);
    });
    await t.test('filtering recomputes the final child and keeps branches aligned in both themes', async () => {
        await page.evaluate(() => treeTest.mount({ collapsed: [], hidden: [] }));
        await page.evaluate(() => treeTest.mount({ hidden: ['c2'] }));
        assert.deepEqual((await data('c12')).map(value => value.left), [50]);
        for (const theme of ['light', 'dark']) {
            await page.evaluate(value => { document.documentElement.dataset.themeMode = value; treeTest.mount({ hidden: [] }); }, theme);
            const corner = await row('c2').locator('.tm-tree-guide-line--last').evaluate(el => ({
                mask: getComputedStyle(el, '::before').maskSize,
                extraStroke: getComputedStyle(el, '::after').content,
            }));
            assert.deepEqual(corner, { mask: '1.5px calc(50% - 6px), 10px 6px', extraStroke: 'none' });
            const alignment = await page.locator('#tmTimelineLeftTable tr[data-id]').evaluateAll(elements => elements.map(el => {
                const right = document.querySelector('#tmGanttBody .tm-gantt-row[data-id="' + el.dataset.id + '"]');
                return right ? Math.abs(el.getBoundingClientRect().top - right.getBoundingClientRect().top) : -1;
            }));
            assert.ok(alignment.length > 10 && alignment.every(difference => difference >= 0 && difference < 1), JSON.stringify(alignment));
            await assertRowConnections('#tmTimelineLeftTable tr[data-id]');
            await page.screenshot({ path: path.join(output, 'timeline-' + theme + '.png'), fullPage: true });
            await page.evaluate(() => treeTest.mountTable());
            await assertRowConnections('.tm-body--list tr[data-id]');
            await page.screenshot({ path: path.join(output, 'table-' + theme + '.png'), fullPage: true });
        }
    });
    await t.test('production row separators leave the guide color unchanged at row boundaries', async () => {
        for (const theme of ['light', 'dark']) {
            for (const surface of ['list', 'timeline']) {
                await page.evaluate(({ theme, surface }) => {
                    document.documentElement.dataset.themeMode = theme;
                    treeTest.mount({ collapsed: [], hidden: [] });
                    if (surface === 'list') treeTest.mountTable();
                    document.querySelector('main').style.setProperty('--tm-task-tree-line-color', theme === 'light' ? 'rgba(80,100,120,.45)' : 'rgba(190,210,230,.45)');
                }, { theme, surface });
                const points = await page.locator('.tm-tree-guide-line:not(.tm-tree-guide-line--last)').evaluateAll(elements => elements.map(el => {
                    const bounds = el.getBoundingClientRect();
                    return { x: bounds.left, above: bounds.bottom - 3, boundary: bounds.bottom - 1 };
                }));
                const png = await page.screenshot();
                const colors = await page.evaluate(async ({ png, points }) => {
                    const bytes = Uint8Array.from(atob(png), value => value.charCodeAt(0));
                    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                    const canvas = document.createElement('canvas');
                    canvas.width = bitmap.width;
                    canvas.height = bitmap.height;
                    const context = canvas.getContext('2d');
                    context.drawImage(bitmap, 0, 0);
                    const pixel = (x, y) => Array.from(context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data).slice(0, 3);
                    return points.map(point => [pixel(point.x, point.above), pixel(point.x, point.boundary)]);
                }, { png: png.toString('base64'), points });
                const expected = theme === 'light' ? [176, 185, 194] : [102, 111, 120];
                assert.ok(colors.length >= 10);
                colors.forEach(pair => {
                    assert.deepEqual(pair[0], pair[1], theme + ' ' + surface + ' separator crossing');
                    pair[0].forEach((channel, index) => assert.ok(Math.abs(channel - expected[index]) <= 1, theme + ' ' + surface + ' flattened color'));
                });
            }
        }
    });
    assert.deepEqual(errors, []);
});

test('rounded guides keep uniform color and 1.5px weight with translucent theme colors', async t => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    for (const scale of [1, 1.25, 2]) {
        await t.test('device scale ' + scale, async () => {
            const page = await browser.newPage({ viewport: { width: 480, height: 320 }, deviceScaleFactor: scale });
            try {
                await page.setContent('<!doctype html><style>body{margin:0}</style><main></main>');
                await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
                for (const theme of ['light', 'dark']) {
                    await page.evaluate(value => {
                        document.documentElement.dataset.themeMode = value;
                        document.querySelector('main').innerHTML = ['list', 'timeline'].map((surface, index) => `
                            <section class="tm-body tm-body--${surface}" style="display:block;position:absolute;top:${index * 128}px;left:0;width:240px;height:128px;background:${value === 'light' ? '#e2ebe8' : '#263830'};--tm-task-tree-line-color:rgba(${value === 'light' ? '80,100,120' : '190,210,230'},.45);--tm-circle-checkbox-size:14px">
                                <i style="position:absolute;left:0;top:24px;width:144px;height:1px;background:rgba(120,0,20,.6)"></i>
                                <i style="position:absolute;left:0;top:40px;width:144px;height:1px;background:rgba(0,120,20,.6)"></i>
                                <span class="tm-tree-guide-line" style="left:32px;top:16px;height:32px"></span>
                                <span class="tm-tree-guide-line tm-tree-guide-line--branch" style="left:64px;top:16px;height:32px"></span>
                                <span class="tm-tree-guide-line tm-tree-guide-line--branch tm-tree-guide-line--last" style="left:96px;top:16px;height:32px"></span>
                                <span class="tm-tree-guide-line tm-tree-guide-line--start" style="left:128px;top:16px;height:32px"></span>
                                <i style="position:absolute;left:160px;top:16px;width:8px;height:8px;background:linear-gradient(var(--tm-task-tree-line-color),var(--tm-task-tree-line-color)),var(--tm-bg-color)"></i>
                            </section>`).join('');
                    }, theme);
                    const buffer = await page.screenshot({ path: path.join(output, 'stroke-' + theme + '-' + scale + '.png') });
                    const samples = await page.evaluate(async ({ png, scale }) => {
                        const bytes = Uint8Array.from(atob(png), value => value.charCodeAt(0));
                        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                        const canvas = document.createElement('canvas');
                        canvas.width = bitmap.width;
                        canvas.height = bitmap.height;
                        const context = canvas.getContext('2d');
                        context.drawImage(bitmap, 0, 0);
                        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
                        const pixel = (x, y) => Array.from(data.slice(4 * (Math.floor(y) * canvas.width + Math.floor(x)), 4 * (Math.floor(y) * canvas.width + Math.floor(x)) + 3));
                        return [0, 128].map(offset => {
                            const background = pixel(8 * scale, (offset + 20) * scale);
                            const reference = pixel(164 * scale, (offset + 20) * scale);
                            const strip = (left, y) => Array.from({ length: Math.ceil(5 * scale) }, (_, x) => pixel(left * scale + x, (offset + y) * scale));
                            const weight = strip(32, 20).reduce((sum, color) => sum + (background[0] - color[0]) / (background[0] - reference[0]), 0) / scale;
                            return {
                                straight: strip(32, 20),
                                branchTop: strip(64, 20),
                                branchBottom: strip(64, 44),
                                lastTop: strip(96, 20),
                                lastBottom: strip(96, 44),
                                startTop: strip(128, 20),
                                startBottom: strip(128, 44),
                                background,
                                weight,
                                horizontal: pixel(104 * scale, (offset + 31) * scale),
                                separatorCrossings: [32, 64, 96].map(x => pixel(x * scale, (offset + 24) * scale)),
                                startCrossing: pixel(128 * scale, (offset + 40) * scale),
                                reference,
                            };
                        });
                    }, { png: buffer.toString('base64'), scale });
                    samples.forEach((sample, index) => {
                        const label = theme + ' ' + ['list', 'timeline'][index] + ' ' + scale;
                        assert.deepEqual(sample.branchTop, sample.straight, label + ' upper overlap');
                        assert.deepEqual(sample.branchBottom, sample.straight, label + ' lower continuation');
                        assert.deepEqual(sample.lastTop, sample.straight, label + ' final upper stem');
                        // Shorter masks can round an antialiased edge channel by one level.
                        sample.startBottom.forEach((color, pixel) => color.forEach((value, channel) => {
                            assert.ok(Math.abs(value - sample.straight[pixel][channel]) <= 1, label + ' parent stem');
                        }));
                        sample.separatorCrossings.forEach(color => assert.deepEqual(color, sample.reference, label + ' separator does not tint a vertical guide'));
                        assert.deepEqual(sample.startCrossing, sample.reference, label + ' separator does not tint a parent stem');
                        assert.ok(sample.lastBottom.every(color => color.every((value, channel) => value === sample.background[channel])), label + ' final branch stops at its corner');
                        assert.ok(sample.startTop.every(color => color.every((value, channel) => value === sample.background[channel])), label + ' parent stem clears its checkbox');
                        assert.ok(Math.abs(sample.weight - 1.5) < 0.08, label + ' width ' + sample.weight);
                        if (scale === 2) assert.deepEqual(sample.horizontal, sample.reference, label + ' horizontal matches vertical color');
                    });
                }
            } finally {
                await page.close();
            }
        });
    }
});
