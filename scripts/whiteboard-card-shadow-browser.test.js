'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('./i18n-browser-fixture');

const root = path.join(__dirname, '..');
const output = path.join(root, 'output/playwright/whiteboard-card-shadow');
const rootClass = 'tm-whiteboard-card tm-whiteboard-node tm-whiteboard-node--root tm-kanban-card';
const subClass = 'tm-whiteboard-subcard tm-whiteboard-node tm-whiteboard-node--sub tm-kanban-card tm-kanban-card--sub tm-kanban-subtask-row';

// CSS-only fixture with the production card classes. No notes or settings are read.
(async () => {
    fs.mkdirSync(output, {recursive:true});
    const browser = await chromium.launch({headless:true});
    const page = await browser.newPage({viewport:{width:1100,height:650}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const shadow = selector => page.locator(selector).evaluate(node => getComputedStyle(node).boxShadow);
    const toggle = (selector, name, active) => page.locator(selector).evaluate((node, {name,active}) => node.classList.toggle(name,active), {name,active});
    try {
        await page.setContent([
            '<main id="fixture" class="tm-modal">',
            '<div class="tm-whiteboard-viewport tm-whiteboard tm-kanban--clean" id="canvas">',
            '<div id="task" class="'+rootClass+'" style="left:60px;top:70px"><div class="tm-kanban-card-main">确认本周的交付任务</div></div>',
            '<div id="parent" class="'+rootClass+' tm-whiteboard-node--parent tm-kanban-card--parent" style="left:60px;top:170px">整理项目进展',
            '<div class="tm-kanban-subtasks"><div class="tm-kanban-subtasks-list">',
            '<div id="child" class="'+subClass+'">同步设计细节</div>',
            '<div class="'+subClass+'">确认开发排期</div>',
            '</div></div></div>',
            '<div id="frozen" class="'+rootClass+' tm-whiteboard-card--frozen" style="left:60px;top:340px">已冻结的任务卡片</div>',
            '<div id="sticky" class="tm-whiteboard-note tm-whiteboard-sticky" style="position:absolute;left:470px;top:75px"><div class="tm-whiteboard-sticky-title">项目备忘</div><div class="tm-whiteboard-sticky-body">保持任务清晰，留出专注空间。</div></div>',
            '</div><div class="tm-kanban tm-kanban--clean" id="kanban"><div id="outside" class="tm-kanban-card">看板任务</div></div>',
            '</main>',
        ].join(''));
        await page.addStyleTag({content:fs.readFileSync(path.join(root,'task-horizon.css'),'utf8')});
        await page.addStyleTag({content:[
            'body{margin:0;font:14px/1.5 sans-serif}',
            '#fixture{position:relative;inset:auto;width:100vw;height:100vh;display:block;padding:0;border:0;border-radius:0}',
            '#canvas{position:absolute;inset:0;background:var(--tm-whiteboard-canvas-bg)}',
            '#kanban{position:absolute;left:850px;top:520px;width:200px}',
            '#canvas>.tm-whiteboard-card{width:300px}',
            '#fixture,#fixture *{transition:none!important;animation:none!important}',
        ].join('')});
        for (const dark of [false,true]) {
            await page.evaluate(dark => {
                document.documentElement.dataset.themeMode = dark ? 'dark' : 'light';
                document.querySelector('#fixture').style.cssText = dark
                    ? '--tm-bg-color:#1e1e1e;--tm-section-bg:#222;--tm-header-bg:#242424;--tm-text-color:#e0e0e0;--tm-secondary-text:#aaa;--tm-primary-color:#66a68a;--tm-border-color:#444;--card:#303030;'
                    : '--tm-bg-color:#fff;--tm-section-bg:#fafafa;--tm-header-bg:#f6f6f6;--tm-text-color:#29353b;--tm-secondary-text:#64747b;--tm-primary-color:#167c57;--tm-border-color:#d6dfe3;--card:#fff;';
            }, dark);
            await page.mouse.move(1080,10);
            const soft = dark ? 'rgba(0, 0, 0, 0.1) 0px 2px 6px 0px' : 'rgba(15, 23, 42, 0.05) 0px 2px 6px 0px';
            assert.equal(await shadow('#task'),soft,'ordinary task cards must have a subtle shadow');
            assert.equal(await shadow('#parent'),soft,'expanded parents must use the same shadow');
            assert.equal(await shadow('#frozen'),soft,'frozen cards must retain the soft shadow');
            assert.equal(await shadow('#child'),'none','nested task rows must remain flat');
            assert.equal(await page.locator('#child').evaluate(node => getComputedStyle(node).getPropertyValue('--tm-whiteboard-node-shadow').trim()),'0 0 transparent','child rows must reset the inherited root shadow');
            assert.ok((await shadow('#sticky')).includes('rgba(15, 23, 42, 0.16) 0px 10px 18px 0px'),'sticky shadows must remain unchanged and stronger');
            assert.equal(await page.locator('#outside').evaluate(node => getComputedStyle(node).getPropertyValue('--tm-whiteboard-node-shadow')),'','other task views must remain unaffected');

            const before = await page.locator('#task').boundingBox();
            await page.locator('#task').hover();
            assert.ok((await shadow('#task')).includes(soft),'hover must preserve the shadow');
            assert.ok((await shadow('#task')).includes('0px 0px 0px 2px'),'hover must retain its highlight');
            await page.mouse.move(1080,10);
            for (const name of ['tm-whiteboard-card--selected','tm-whiteboard-multi-selected','tm-task-row--multi-selected']) {
                await toggle('#task',name,true);
                const active = await shadow('#task');
                assert.ok(active.includes(soft),name+' must retain the soft shadow');
                assert.notEqual(active,soft,name+' must retain its selection ring');
                assert.deepEqual(await page.locator('#task').boundingBox(),before,'shadows must preserve card geometry');
                await toggle('#task',name,false);
            }
            await toggle('#child','tm-whiteboard-card--selected',true);
            assert.ok(!(await shadow('#child')).includes(soft),'selected child rows must not gain an outer card shadow');
            assert.ok((await shadow('#child')).includes('0px 0px 0px 2px'),'selected child rows must retain their highlight');
            await toggle('#child','tm-whiteboard-card--selected',false);
            await toggle('#canvas','tm-whiteboard-viewport--click-link',true);
            await toggle('#task','tm-whiteboard-node--click-link-source',true);
            assert.ok((await shadow('#task')).includes('0px 8px 22px'),'link creation must retain its source emphasis');
            await toggle('#task','tm-whiteboard-node--click-link-source',false);
            await toggle('#canvas','tm-whiteboard-viewport--click-link',false);
            await page.screenshot({path:path.join(output,dark?'dark.png':'light.png')});
        }
        assert.deepEqual(errors,[]);
        console.log('Whiteboard card shadows passed in both themes, including nested rows, frozen cards, hover, selection, geometry and link creation.');
    } finally {
        await browser.close();
    }
})().catch(error => {console.error(error);process.exitCode=1;});
