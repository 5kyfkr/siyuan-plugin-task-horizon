'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, i18nPrelude } = require('./i18n-browser-fixture');
const rootDir = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(rootDir, file), 'utf8').replace(/\r\n/g, '\n');
const detail = read('src/task-horizon/main/task-runtime/52-task-detail-runtime.js');
const renderer = read('src/task-horizon/main/task-runtime/51-whiteboard-and-link-runtime.js');
const ui = read('src/task-horizon/main/30-dialogs-and-ui-foundation.js');
const creation = read('src/task-horizon/main/task-runtime/53b-task-create-and-quick-add-runtime.js');
function between(source, start, end) {
    const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
}
const controller = between(detail, '    function __tmResolveTaskDetailSubtaskReorder(', '    function __tmBindTaskDetailEditor(');
const projection = between(detail, '        const buildSubtaskProjectionSignature = ', '        const bindCustomFieldEditors = ');
const visibility = between(detail, '        const syncSubtaskVisibilityToggle = ', '        const subtaskReorder = ');

async function main() {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    const errors = [];
    try {
        const page = await browser.newPage({ viewport: { width: 900, height: 850 }, hasTouch: true });
        page.on('pageerror', error => errors.push(error.message));
        await page.setContent(`<style>${read('src/basecoat/basecoat.css')}\n${read('task-horizon.css')}</style><style>
            body { margin:24px; font:14px system-ui; --tm-font-size:14px; --radius:8px;
                --tm-primary-color:#487bc4; --tm-text-color:#263238; --tm-secondary-text:#737b86;
                --tm-bg-color:#fff; --tm-input-bg:#f5f6f8; --tm-border-color:#d9dfe7 }
            #fixture { width:600px; height:690px; overflow:auto; border:1px solid #d9dfe7; padding:16px }
            .tm-task-detail-subtask-title { display:block }
        </style><main id="fixture" class="tm-task-detail--task-checkbox-circle"></main>`);
        await page.addScriptTag({ content: i18nPrelude });
        await page.addScriptTag({ content: `
            window.esc = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
            const __tmEscAttr = esc;
            ${between(ui, '    function __tmNormalizeLucideIconName(', '    function __tmLucideIconSvg(')}
            ${between(ui, '    function __tmPhosphorBoldSvg(', '    // Calendar view is loaded')}
            window.__tmRenderLucideIcon = name => '<span class="tm-lucide-emoji">'+__tmPhosphorBoldSvg(name)+'</span>';
            window.__tmBuildTooltipAttrs = label => ' title="'+esc(label)+'"';
            window.__tmApplyTooltipAttrsToElement = (element, label) => element.title = label;
            window.__tmBindFloatingTooltips = () => {};
            window.GlobalLock = { isLocked: () => false };
            window.SettingsStore = { data: { showCompleted: false, taskCheckboxCircleStyleEnabled: true } };
            window.__tmShouldShowCompletedSubtasksForTask = () => SettingsStore.data.showCompleted;
            window.__tmIsCollectedOtherBlockTask = task => task?.other === true;
            window.__tmIsTaskClosedForDisplay = task => !!task?.done;
            window.__tmIsTaskCompletedForProjection = __tmIsTaskClosedForDisplay;
            window.__tmIsTaskCanceled = () => false;
            window.__tmTaskSupportsRowDrop = task => !!task && !task.other;
            window.__tmEnsureEditableTaskLike = () => !window.locked;
            window.__tmRenderTaskCheckbox = (taskId, task, options = {}) => '<input class="tm-task-checkbox '+String(options.extraClass || '')+'" type="checkbox">';
            window.__tmBuildTaskTitleEditorHtml = (task, options) => '<textarea class="'+options.className+'" '+options.attributes+'>'+esc(task.content)+'</textarea>';
            window.__tmResolveTaskDetailEffectiveId = id => id;
            window.__tmResolveTaskDetailRootTaskId = () => fixture.task.id;
            window.__tmGetTaskDetailTaskById = () => fixture.task;
            window.__tmGetTaskDetailProjectedDirectChildren = task => task.children || [];
            window.__tmTaskBoundary = { getTask: id => fixture.find(id)?.task };
            window.__tmTaskStore = { getProjected: id => fixture.find(id)?.task };
            window.__tmProjectVisibility = { isTaskHidden: () => false };
            window.hint = message => fixture.hints.push(message);
            ${between(detail, '    function __tmResolveTaskDetailParentTaskId(', '    function __tmGetTaskDetailParentTitlePresentation(')}
            ${between(renderer, '    function __tmBuildTaskDetailSubtaskTree(', '    function __tmGetTaskDetailStatusOptions(')}
            ${between(renderer, '    function __tmBuildTaskDetailSubtasksHtml(', '    function __tmOpenTaskAttachmentPicker(')}
            ${controller}
            ${between(creation, '    function __tmRemapOptimisticTaskDomId(', '    function __tmCaptureTaskLocalSnapshot(')}
            window.__tmBuildTaskRowMovePayload = async (sourceId, targetId, mode) => {
                fixture.events.push('payload');
                return { targetDocId:'document', targetTaskId:targetId, targetParentTaskId:fixture.find(targetId).parent.id, targetListId:'list', mode };
            };
            window.__tmRequireTaskMutation = name => {
                if (name !== 'moveTask') throw Error('unexpected mutation');
                return async (sourceId, payload, options) => {
                    fixture.events.push('move');
                    fixture.calls.push({ sourceId, payload, options });
                    if (fixture.failMove) throw Error('test write failure');
                    if (fixture.holdMove) await new Promise(resolve => fixture.releaseMove = resolve);
                    const source = fixture.find(sourceId), target = fixture.find(payload.targetTaskId);
                    source.parent.children.splice(source.index, 1);
                    const index = target.parent.children.indexOf(target.task) + (payload.mode === 'after' ? 1 : 0);
                    target.parent.children.splice(index, 0, source.task);
                    document.querySelector('#fixture').__tmTaskDetailProjectSubtasks();
                };
            };
            window.fixture = {
                find(id, parent = this.task) {
                    if (parent.id === id) return { task:parent, parent:null, index:-1 };
                    for (let index=0; index<(parent.children || []).length; index++) {
                        const task = parent.children[index];
                        if (task.id === id) return { task, parent, index };
                        const found = this.find(id, task);
                        if (found) return found;
                    }
                    return null;
                },
                reset(showCompleted = false) {
                    this.abort?.abort();
                    this.abort = new AbortController();
                    SettingsStore.data.showCompleted = showCompleted;
                    this.calls = []; this.events = []; this.hints = []; this.flushCalls = []; this.failMove = false;
                    this.holdMove = false; this.holdFlush = false; this.flushFails = false;
                    this.flushWaiters = [];
                    delete this.releaseFlush; delete this.releaseMove;
                    this.task = { id:'root', children:[
                        { id:'a', content:'子任务 A', children:[
                            { id:'a1', content:'子子任务 A1' },
                            { id:'a2', content:'已完成子子任务 A2', done:true },
                            { id:'a3', content:'子子任务 A3', children:[{ id:'leaf', content:'后代内容' }] }
                        ] },
                        { id:'done', content:'已完成子任务', done:true },
                        { id:'b', content:'子任务 B', children:[{ id:'b1', content:'子子任务 B1' }] },
                        { id:'c', content:'子任务 C' },
                        { id:'other', content:'收集的其他块', other:true }
                    ] };
                    const fillParents = parent => (parent.children || []).forEach(task => { task.parentTaskId=parent.id; fillParents(task); });
                    fillParents(this.task);
                    const root = document.querySelector('#fixture');
                    delete root.dataset.tmDetailSubtaskReorder;
                    root.innerHTML = '<section class="tm-task-detail-section--subtasks"><div class="tm-task-detail-section-head"><span>子任务</span><div class="tm-task-detail-section-tools"><span class="tm-task-detail-section-count">0/5</span></div></div><div class="tm-task-detail-subtasks" data-tm-detail-subtasks>'+__tmBuildTaskDetailSubtasksHtml(this.task)+'</div></section>';
                    this.bind();
                    root.__tmTaskDetailFlushSave = async (options) => {
                        this.events.push('flush');
                        this.flushCalls.push(options);
                        if (this.holdFlush) await new Promise(resolve => {
                            this.flushWaiters.push(resolve);
                            this.releaseFlush=() => this.flushWaiters.splice(0).forEach(release => release());
                        });
                        return !this.flushFails;
                    };
                },
                bind() {
                    const root = document.querySelector('#fixture'), taskId = this.task.id;
                    const abortController = this.abort;
                    const getBoundTask = () => fixture.task;
                    const getBoundTaskId = () => fixture.task.id;
                    const isSessionActive = () => !abortController.signal.aborted;
                    const bindSubtaskEditors = () => {};
                    const syncSubtaskEditorHeights = () => {};
                    const on = (target, type, listener, options = {}) => target.addEventListener(type, listener, { ...options, signal:abortController.signal });
                    ${between(detail, '        const setSectionExpanded = ', "        root.querySelectorAll('[data-tm-detail-collapsible-section]')")}
                    ${visibility}
                    const subtaskReorder = __tmBindTaskDetailSubtaskReorder(root, { getTask:getBoundTask, on, signal:abortController.signal });
                    ${projection}
                    syncSubtaskVisibilityToggle();
                    on(root, 'click', event => {
                        if (event.target.closest('[data-tm-detail-open-child]')) fixture.events.push('navigate');
                    });
                },
                order(id = 'root') { return this.find(id).task.children.map(task => task.id); }
            };
            fixture.reset();
        ` });
        const toggle = () => page.locator('[data-tm-detail-toggle-subtask-reorder]');
        const handle = id => page.locator('[data-tm-detail-subtask-action="'+id+'"]');
        const row = id => page.locator('[data-tm-detail-subtask-menu="'+id+'"]');
        const calls = () => page.evaluate(() => fixture.calls.length);
        const reset = async show => page.evaluate(showCompleted => fixture.reset(showCompleted), show);
        const order = (id = 'root') => page.evaluate(id => fixture.order(id), id);
        await page.evaluate(() => {
            const root = document.querySelector('#fixture');
            root.querySelector('section').classList.add('tm-task-detail-section', 'is-collapsed');
            root.querySelector('[data-tm-detail-subtasks]').hidden = true;
            root.__tmTaskDetailProjectSubtasks(['a'], { expand: true });
        });
        assert.ok(await row('a').isHidden(), 'adding under another task leaves this section collapsed');
        await page.evaluate(() => document.querySelector('#fixture').__tmTaskDetailProjectSubtasks(['root'], { expand: true }));
        assert.ok(await row('a').isVisible(), 'adding from a template opens the matching parent section');
        await reset(false);
        async function startDrag(sourceId, targetId, mode = 'before') {
            const from = await handle(sourceId).boundingBox(), to = await row(targetId).boundingBox();
            const x = from.x + from.width / 2, y = from.y + from.height / 2;
            const tx = to.x + to.width - 8, ty = to.y + (mode === 'before' ? 3 : to.height - 3);
            await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(tx,ty,{steps:8});
        }
        async function drop() { await page.mouse.up(); await page.waitForFunction(() => !document.querySelector('[data-tm-detail-subtask-reorder-handle]:disabled:not([data-tm-detail-subtask-action="other"])')); }

        assert.equal(await row('done').count(), 0);
        await toggle().click();
        assert.equal(await toggle().getAttribute('aria-pressed'), 'true');
        assert.equal(await row('done').count(), 1);
        assert.equal(await row('a2').count(), 1);
        assert.equal(await page.locator('[data-tm-detail-open-child]').count(), 0);
        assert.equal(await page.locator('[data-tm-detail-toggle-completed-subtasks]').isDisabled(), true);
        assert.equal(await handle('other').isDisabled(), true);
        for (const interaction of ['normal','hover','focus']) {
            if (interaction==='hover') await handle('a').hover();
            if (interaction==='focus') await handle('a').focus();
            assert.deepEqual(await handle('a').evaluate(node => {
                const style=getComputedStyle(node);
                return [style.backgroundColor,style.borderTopColor,style.boxShadow];
            }), ['rgba(0, 0, 0, 0)','rgba(0, 0, 0, 0)','none'], interaction+' handle stays icon-only');
        }
        for (const id of ['a', 'done']) {
            assert.notEqual(await handle(id).evaluate(node => getComputedStyle(node).color), 'rgb(115, 123, 134)', `${id} reorder handle is not muted`);
        }
        assert.deepEqual(await page.locator('.tm-task-detail-section-tools > *').evaluateAll(nodes => nodes.map(node => node.hasAttribute('data-tm-detail-toggle-completed-subtasks') ? 'visibility' : node.hasAttribute('data-tm-detail-toggle-subtask-reorder') ? 'reorder' : 'count')), ['reorder','visibility','count']);
        assert.doesNotMatch(await handle('a').getAttribute('aria-label'), /上下|arrow|up|down/i);
        await toggle().click();
        assert.equal(await row('done').count(), 0);
        assert.equal(await page.evaluate(() => SettingsStore.data.showCompleted), false);
        assert.equal(await handle('a').getAttribute('data-tm-detail-open-child'), 'a');
        assert.equal(await page.locator('[data-tm-detail-toggle-completed-subtasks]').isDisabled(), false);
        assert.equal(await toggle().evaluate(node => node.classList.contains('is-active')), false);
        const idleToggleStyle = await toggle().evaluate(node => {
            const style = getComputedStyle(node);
            return [style.backgroundColor, style.borderTopColor];
        });
        assert.notEqual(idleToggleStyle[0], 'rgba(0, 0, 0, 0)');
        assert.notEqual(idleToggleStyle[1], 'rgba(0, 0, 0, 0)');
        await reset(true); await toggle().click(); await toggle().click();
        assert.equal(await row('done').count(), 1);
        console.log('PASS temporary completed visibility, mode controls, and preference restoration');

        await reset(false);
        await page.evaluate(() => fixture.holdFlush=true);
        await toggle().click();
        assert.equal(await row('done').count(), 1);
        assert.deepEqual(await page.evaluate(() => fixture.events), []);
        await toggle().click();
        assert.equal(await row('done').count(), 0);
        assert.deepEqual(await page.evaluate(() => fixture.events), []);
        assert.equal(await page.evaluate(() => fixture.hints.length), 0);
        console.log('PASS mode transitions are immediate and do not save or show hints');

        await reset(false); await toggle().click();
        await page.evaluate(() => fixture.events=[]);
        await startDrag('c','a');
        assert.equal(await page.locator('.is-subtask-drop-before').count(), 1);
        assert.equal(await page.locator('.tm-task-detail-subtask-ghost').count(), 1);
        assert.equal(await page.locator('.tm-task-detail-subtask-ghost').evaluate(node => getComputedStyle(node).pointerEvents), 'none');
        assert.equal(await page.locator('.tm-task-detail-subtask-ghost').evaluate(node => getComputedStyle(node).opacity), '0.52');
        assert.notEqual(await page.locator('.is-subtask-drop-before').evaluate(node => getComputedStyle(node, '::after').backgroundColor), 'rgba(0, 0, 0, 0)');
        assert.equal(await page.locator('.tm-task-detail-subtask-ghost').evaluate(node => node.classList.contains('tm-task-detail--task-checkbox-circle')), true);
        assert.deepEqual(await page.locator('.tm-task-detail-subtask-ghost input.tm-task-checkbox').evaluate(node => {
            const style = getComputedStyle(node);
            return [style.borderRadius, style.width, style.height];
        }), await row('c').locator('input.tm-task-checkbox').evaluate(node => {
            const style = getComputedStyle(node);
            return [style.borderRadius, style.width, style.height];
        }));
        const ghostPosition = await page.locator('.tm-task-detail-subtask-ghost').evaluate(node => [node.style.left, node.style.top]);
        const ghostTarget = await row('a').boundingBox();
        await page.mouse.move(ghostTarget.x + ghostTarget.width - 12, ghostTarget.y + 5, { steps: 2 });
        await page.waitForFunction(previous => {
            const node = document.querySelector('.tm-task-detail-subtask-ghost');
            return !!node && (node.style.left !== previous[0] || node.style.top !== previous[1]);
        }, ghostPosition);
        assert.equal(await calls(), 0);
        await drop();
        assert.equal(await page.locator('.tm-task-detail-subtask-ghost').count(), 0);
        assert.deepEqual(await order(), ['c','a','done','b','other']);
        assert.deepEqual(await page.evaluate(() => fixture.events), ['flush','payload','move']);
        assert.equal(await page.evaluate(() => fixture.flushCalls[0].showHint), false);
        assert.equal(await calls(), 1);
        assert.deepEqual(await page.evaluate(() => fixture.calls[0].options), { wait:true, showErrorHint:false });
        await startDrag('c','b','after'); await drop();
        assert.deepEqual(await order(), ['a','done','b','c','other']);
        assert.deepEqual(await order('a3'), ['leaf']);
        console.log('PASS root sibling reorder in both directions, deferred submission, and descendant preservation');

        await startDrag('a3','a1'); await drop();
        assert.deepEqual(await order('a'), ['a3','a1','a2']);
        assert.deepEqual(await order('a3'), ['leaf']);
        const beforeInvalid = await calls();
        await startDrag('a1','b1'); await drop();
        await startDrag('a','leaf'); await drop();
        await startDrag('a3','a1'); await drop();
        assert.equal(await calls(), beforeInvalid);
        await toggle().click();
        assert.equal(await row('a2').count(), 0);
        console.log('PASS nested sibling moves, cross-parent and descendant rejection, and unchanged positions');

        await reset(false); await toggle().click();
        await startDrag('c','a'); await page.keyboard.press('Escape'); await drop();
        assert.equal(await calls(), 0);
        assert.equal(await page.locator('.is-subtask-dragging,.is-subtask-drop-before,.is-subtask-reordering,.tm-task-detail-subtask-ghost').count(), 0);
        await startDrag('c','a');
        await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId:1 })));
        await drop();
        assert.equal(await calls(), 0);
        await page.evaluate(() => fixture.failMove=true);
        await startDrag('c','a'); await drop();
        assert.deepEqual(await order(), ['a','done','b','c','other']);
        assert.equal(await page.evaluate(() => fixture.hints.length), 1);
        console.log('PASS Escape, pointer cancellation, and write-failure cleanup');

        await reset(false); await toggle().click();
        await page.evaluate(() => fixture.holdFlush=true);
        await startDrag('c','a'); await page.mouse.up();
        await page.waitForFunction(() => !!fixture.releaseFlush);
        await toggle().click();
        await page.evaluate(() => fixture.releaseFlush());
        await page.waitForTimeout(30);
        assert.equal(await calls(), 0);
        assert.equal(await row('done').count(), 0);
        await reset(false); await toggle().click();
        await startDrag('c','a');
        await page.evaluate(() => fixture.abort.abort());
        await page.mouse.up();
        assert.equal(await calls(), 0);
        assert.equal(await page.locator('.is-subtask-reordering,.is-subtask-dragging,.is-subtask-drop-before,.tm-task-detail-subtask-ghost').count(), 0);
        console.log('PASS pending-save cancellation and detail disposal');

        await reset(false); await toggle().click();
        await page.evaluate(() => fixture.flushFails=true);
        await startDrag('c','a'); await drop();
        assert.equal(await calls(), 0);
        await page.evaluate(() => { fixture.flushFails=false; fixture.holdMove=true; });
        await startDrag('c','a'); await page.mouse.up();
        await page.waitForFunction(() => !!fixture.releaseMove);
        assert.equal(await handle('b').isDisabled(), true);
        assert.equal(await calls(), 1);
        await page.evaluate(() => fixture.releaseMove());
        await page.waitForFunction(() => !document.querySelector('[data-tm-detail-subtask-action="b"]').disabled);
        assert.deepEqual(await order(), ['c','a','done','b','other']);
        await page.evaluate(() => { fixture.abort.abort(); fixture.abort=new AbortController(); fixture.bind(); });
        assert.equal(await toggle().getAttribute('aria-pressed'), 'true');
        assert.equal(await row('done').count(), 1);
        await toggle().click();
        assert.equal(await row('done').count(), 0);
        assert.equal(await page.evaluate(() => SettingsStore.data.showCompleted), false);
        console.log('PASS failed saves, pending-move serialization, and same-task rebinding');

        await reset(false); await toggle().click();
        await page.evaluate(() => {
            const task=fixture.find('c').task;
            __tmRemapOptimisticTaskDomId('c','canonical-c');
            task.id='canonical-c';
        });
        assert.equal(await handle('canonical-c').count(), 1);
        await startDrag('canonical-c','a'); await drop();
        assert.deepEqual(await order(), ['canonical-c','a','done','b','other']);
        console.log('PASS optimistic task ID remapping in reorder mode');

        await reset(false); await toggle().click();
        await page.evaluate(() => {
            const list=document.querySelector('[data-tm-detail-subtasks]');
            list.insertAdjacentHTML('beforeend','<div class="tm-task-detail-subtask tm-task-detail-subtask--draft" data-tm-detail-subtask-draft><textarea data-tm-detail-subtask-draft-input>未提交的草稿</textarea></div>');
            document.querySelector('[data-tm-detail-subtask-content="a"]').dataset.composing='true';
        });
        await startDrag('c','a'); await drop();
        assert.equal(await calls(), 0);
        await page.evaluate(() => delete document.querySelector('[data-tm-detail-subtask-content="a"]').dataset.composing);
        await startDrag('c','a'); await drop();
        await toggle().click();
        assert.equal(await page.locator('[data-tm-detail-subtask-draft-input]').inputValue(), '未提交的草稿');
        console.log('PASS IME guard and unsaved subtask-draft preservation');

        await reset(false); await toggle().click();
        await handle('a3').focus(); await page.keyboard.press('ArrowUp');
        await page.waitForTimeout(30);
        assert.equal(await calls(), 0);
        assert.deepEqual(await order('a'), ['a1','a2','a3']);
        console.log('PASS keyboard arrows do not reorder subtasks');

        const output = path.join(rootDir, 'output/playwright');
        fs.mkdirSync(output, { recursive:true });
        await page.screenshot({ path:path.join(output, 'task-detail-subtask-reorder.png') });

        await reset(false); await toggle().click();
        await page.evaluate(() => {
            fixture.task.children=Array.from({length:30}, (_,index) => ({id:'scroll-'+index,content:'子任务 '+index,parentTaskId:'root'}));
            document.querySelector('#fixture').style.height='300px';
            document.querySelector('#fixture').__tmTaskDetailProjectSubtasks();
        });
        const from=await handle('scroll-0').boundingBox();
        const bounds=await page.locator('#fixture').boundingBox();
        await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
        await page.mouse.down();
        await page.mouse.move(from.x+from.width/2,bounds.y+bounds.height-14,{steps:8});
        await page.waitForFunction(() => document.querySelector('#fixture').scrollTop>0);
        await page.keyboard.press('Escape'); await page.mouse.up();
        assert.equal(await calls(), 0);
        console.log('PASS edge auto-scrolling with cancellation');

        await reset(false); await toggle().click();
        await page.setViewportSize({width:390,height:844});
        await page.evaluate(() => {
            document.querySelector('#fixture').style.cssText='width:310px;height:690px';
            document.body.style.margin='16px';
        });
        const touchFrom=await handle('a3').boundingBox(), touchTo=await row('a1').boundingBox();
        const session=await page.context().newCDPSession(page);
        await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:touchFrom.x+15,y:touchFrom.y+15}]});
        await session.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:touchTo.x+touchTo.width-10,y:touchTo.y+3}]});
        await session.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
        await page.waitForFunction(() => fixture.calls.length===1);
        assert.deepEqual(await order('a'), ['a3','a1','a2']);
        assert.equal(await handle('a3').evaluate(node => getComputedStyle(node).touchAction), 'none');
        await page.screenshot({ path:path.join(output, 'task-detail-subtask-reorder-mobile.png') });
        await session.detach();
        console.log('PASS mobile touch sibling sorting');
        assert.deepEqual(errors, []);
        console.log('Task detail subtask reorder browser tests passed');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode=1; });
