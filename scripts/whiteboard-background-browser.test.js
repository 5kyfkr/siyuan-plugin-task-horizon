'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {chromium} = require('./i18n-browser-fixture');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
// Isolated synthetic boards. No real notes or filesystem persistence are used.
runtime = runtime.slice(0, startup) + `
    window.backgroundTest = {
        state, SettingsStore, Storage, saves: [], dock: false,
        normalize: __tmNormalizeWhiteboardBackground,
        normalizeMap: __tmNormalizeWhiteboardBackgroundByScope,
        scopeKey: __tmGetWhiteboardBackgroundScopeKey,
        background: __tmGetWhiteboardBackground,
        removeScopes: __tmRemoveWhiteboardScopes,
        fingerprint: () => __tmGetWhiteboardSettingsFingerprint(SettingsStore.data),
        snapshot: () => __tmCreateWhiteboardPngSnapshot(state.modal.querySelector('#tmWhiteboardWorld')),
        mount() {
            state.modal.innerHTML = '<header class="test-topbar">任务管理器</header><div class="test-body"></div>';
            state.modal.querySelector('.test-body').outerHTML = __tmBuildRenderSceneWhiteboardBodyHtml({isMobile:innerWidth<500,isDockHost:this.dock});
            __tmBindWhiteboardViewportInput(state.modal);
            __tmApplyWhiteboardTransform();
            __tmUpdateWhiteboardNavigator();
        },
        reset({dark=false,dock=false,navigatorHidden=true}={}) {
            this.dock=dock;
            document.documentElement.dataset.themeMode=dark?'dark':'light';
            const docId='20261025000000-aaaaaaa', otherId='20261025000000-bbbbbbb';
            const task={id:'sample',root_id:docId,content:'确认白板的背景与任务卡片层次',done:false,children:[]};
            Object.assign(SettingsStore.data,{
                currentGroupId:'work',selectedDocIds:[docId,otherId],newTaskDocId:'',
                docGroups:[{id:'work',name:'工作',docIds:[docId,otherId]},{id:'home',name:'生活',docIds:[docId,otherId]}],docTabsManualArchiveOnly:true,
                docTabCustomGroups:[
                    {id:'focus-a',name:'项目 A',docGroupId:'work',showInTabBar:true,entries:[{id:docId}]},
                    {id:'focus-b',name:'项目 B',docGroupId:'work',showInTabBar:true,entries:[{id:otherId}]},
                ],
                whiteboardBackgroundByScope:{},whiteboardTool:'pan',whiteboardCardFields:[],
                whiteboardPlacedTaskIds:{sample:true},whiteboardNodePos:{sample:{x:80,y:90}},
                whiteboardNotes:[],whiteboardFrames:[],whiteboardLinks:[],whiteboardDrawings:[],
                whiteboardNavigatorHidden:navigatorHidden,whiteboardView:{x:42,y:38,zoom:0.8},
            });
            Object.assign(state,{
                taskTree:[{id:docId,name:'项目任务',tasks:[task]},{id:otherId,name:'另一个项目',tasks:[]}],flatTasks:{sample:task},
                viewMode:'whiteboard',activeDocId:docId,searchKeyword:'',filterRules:[],rule:{},
                showCompletedTasks:false,otherBlocks:[],whiteboardBottomMoreOpen:true,
                whiteboardSelectedTaskId:'sample',whiteboardSuppressClickUntil:0,
            });
            state.allDocuments=state.taskTree.slice();state.__tmLoadedDocIdsForTasks=[docId];
            __tmTaskStore.acceptAuthoritative([task],{replaceAll:true,replaceDocuments:true,docIds:[docId],replaceStructure:true});
            state.modal.style.cssText=dark
                ? '--tm-bg-color:#1e1e1e;--tm-section-bg:#222222;--tm-header-bg:#242424;--tm-text-color:#e0e0e0;--tm-secondary-text:#aaa;--tm-primary-color:#66a68a;--tm-border-color:#444;--card:#303030;'
                : '--tm-bg-color:#fff;--tm-section-bg:#fafafa;--tm-header-bg:#f6f6f6;--tm-text-color:#29353b;--tm-secondary-text:#64747b;--tm-primary-color:#167c57;--tm-border-color:#d6dfe3;--card:#fff;';
            this.saves=[];applyFilters();this.mount();
        },
        selectBoard(activeDocId,currentGroupId='work') {
            state.activeDocId=activeDocId;SettingsStore.data.currentGroupId=currentGroupId;
            state.whiteboardBottomMoreOpen=true;this.mount();
        }
    };
    SettingsStore.loaded=true;
    SettingsStore.save=async()=>backgroundTest.saves.push(SettingsStore.buildCloudPayload().whiteboardBackgroundByScope);
    WhiteboardStore.loaded=true;WhiteboardStore.scheduleSave=()=>{};
    render=()=>backgroundTest.mount();
})();`;

(async () => {
    const server=http.createServer((_req,res)=>res.end('<!doctype html><html><body></body></html>'));
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const browser=await chromium.launch({headless:true});
    const page=await browser.newPage({viewport:{width:1280,height:820}});
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const output=path.join(root,'output/playwright/whiteboard-background');
    fs.mkdirSync(output,{recursive:true});
    const palettes={
        light:['rgb(236, 236, 236)','rgb(234, 238, 242)','rgb(240, 236, 229)','rgb(234, 238, 233)','rgb(237, 234, 241)'],
        dark:['rgb(41, 41, 41)','rgb(38, 43, 48)','rgb(48, 44, 39)','rgb(40, 46, 42)','rgb(44, 41, 50)'],
    };
    const ids=['gray','mist-blue','sand','sage','lavender'];
    const option=id=>page.locator('[data-tm-whiteboard-background-option="'+id+'"]');
    const color=selector=>page.locator(selector).evaluate(node=>getComputedStyle(node).backgroundColor);
    const reset=options=>page.evaluate(options=>backgroundTest.reset(options),options);
    try {
        await page.goto('http://127.0.0.1:'+server.address().port);
        await page.route('**/api/**',route=>route.fulfill({json:{code:0,data:[]}}));
        await page.addStyleTag({content:read('task-horizon.css')+
            'body{margin:0;font:14px/1.5 sans-serif}#manager{position:relative;width:100vw;height:100dvh;display:flex;flex-direction:column;align-items:stretch}.test-topbar{height:48px;flex:0 0 48px;box-sizing:border-box;padding:12px 20px;background:var(--tm-header-bg);color:var(--tm-text-color)}#tmWhiteboardBody{flex:1;width:100%;min-height:0;box-sizing:border-box}'});
        await page.addScriptTag({content:runtime});
        await page.evaluate(()=>{
            const host=document.createElement('main');host.id='manager';host.className='tm-modal';
            document.body.append(host);backgroundTest.state.modal=host;
        });
        assert.deepEqual(await page.evaluate(()=>backgroundTest.SettingsStore.data.whiteboardBackgroundByScope),{});
        assert.equal(await page.evaluate(()=>backgroundTest.background()),'gray');
        assert.deepEqual(await page.evaluate(()=>[undefined,null,'','invalid',{},' sage ','mist-blue'].map(backgroundTest.normalize)),['gray','gray','gray','gray','gray','sage','mist-blue']);
        assert.deepEqual(await page.evaluate(()=>backgroundTest.normalizeMap({
            'document:valid':'sand','docGroup:work':'invalid','tabGroup:focus-a':'sage',
            invalid:'gray','document:':'lavender',
        })),{'document:valid':'sand','docGroup:work':'gray','tabGroup:focus-a':'sage'});
        for(const dark of [false,true]) {
            await reset({dark,navigatorHidden:false});
            const colors=palettes[dark?'dark':'light'];
            await page.locator('#tmWhiteboardNavigator[data-tm-ready="1"]').waitFor({state:'visible'});
            const navigatorSurface=page.locator('.tm-whiteboard-navigator__surface');
            const navigatorColor=await color('.tm-whiteboard-navigator__surface');
            assert.equal(await navigatorSurface.evaluate(node=>getComputedStyle(node).backgroundImage),'none','the minimap must have a plain background in both themes');
            assert.notEqual(navigatorColor,'rgba(0, 0, 0, 0)','the minimap must retain its theme background');
            assert.ok(await page.locator('.tm-whiteboard-navigator__item--task').count()>0,'task markers must remain visible');
            const navigatorViewport=await page.locator('.tm-whiteboard-navigator__viewport').boundingBox();
            assert.ok(navigatorViewport.width>0&&navigatorViewport.height>0,'the minimap viewport must remain visible');
            assert.equal(await page.locator('[data-tm-whiteboard-background-option]').count(),5);
            assert.deepEqual(await page.locator('[data-tm-whiteboard-background-option]').evaluateAll(nodes=>nodes.map(node=>node.dataset.tmWhiteboardBackgroundOption)),ids,'gray must be the first preset');
            assert.equal(await option('gray').getAttribute('aria-label'),'浅灰（默认）');
            assert.equal(await option('gray').getAttribute('aria-pressed'),'true');
            assert.equal(await option('mist-blue').getAttribute('aria-label'),'雾蓝');
            assert.equal(await color('#tmWhiteboardViewport'),colors[0],'new boards must default to gray in both themes');
            const sidebar=await color('.tm-whiteboard-sidebar'),topbar=await color('.test-topbar');
            assert.notEqual(sidebar,colors[0]);assert.notEqual(topbar,colors[0]);
            await page.evaluate(()=>{
                backgroundTest.before={
                    body:document.querySelector('#tmWhiteboardBody'),world:document.querySelector('#tmWhiteboardWorld'),
                    transform:document.querySelector('#tmWhiteboardWorld').style.transform,
                    view:JSON.stringify(backgroundTest.SettingsStore.data.whiteboardView),
                    fingerprint:backgroundTest.fingerprint(),
                };
            });
            for(let i=0;i<ids.length;i++) {
                await option(ids[i]).click();
                assert.equal(await color('#tmWhiteboardViewport'),colors[i]);
                assert.equal(await color('.tm-whiteboard-sidebar'),sidebar);
                assert.equal(await color('.test-topbar'),topbar);
                assert.equal(await color('.tm-whiteboard-navigator__surface'),navigatorColor);
                assert.equal(await option(ids[i]).getAttribute('aria-pressed'),'true');
                assert.equal(await option(ids[i]).locator('.tm-whiteboard-background-option__swatch').evaluate(node=>node.childElementCount),0,'color previews must remain free of selection icons');
                assert.notEqual(await option(ids[i]).evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)','selected buttons must have a background');
                assert.equal(await option(ids[i]).evaluate(node=>getComputedStyle(node).borderTopColor),'rgba(0, 0, 0, 0)','selected buttons must use a fill without a selection border');
                assert.equal(await page.locator('[data-tm-whiteboard-background-option][aria-pressed="true"]').count(),1);
                assert.equal(await option(ids[i]).locator('.tm-whiteboard-background-option__swatch').evaluate(node=>getComputedStyle(node).backgroundColor),colors[i]);
                assert.equal(await page.evaluate(()=>backgroundTest.Storage.get('tm_whiteboard_background_by_scope')[backgroundTest.scopeKey()]),ids[i]);
                assert.equal(await page.evaluate(()=>backgroundTest.saves.at(-1)[backgroundTest.scopeKey()]),ids[i]);
                const snapshot=await page.evaluate(()=>{
                    const shot=backgroundTest.snapshot();
                    const color=getComputedStyle(shot.node).backgroundColor;shot.host.remove();return color;
                });
                assert.equal(snapshot,colors[i],'PNG background must match the canvas');
            }
            assert.deepEqual(await page.evaluate(()=>{
                const {before,state,SettingsStore}=backgroundTest;
                return [before.body===document.querySelector('#tmWhiteboardBody'),before.world===document.querySelector('#tmWhiteboardWorld'),
                    before.transform===before.world.style.transform,before.view===JSON.stringify(SettingsStore.data.whiteboardView),
                    before.fingerprint===backgroundTest.fingerprint(),state.whiteboardSelectedTaskId==='sample'];
            }),[true,true,true,true,true,true],'changing appearance must preserve board nodes, view, selection and content version');
            assert.equal(await page.locator('#tmWhiteboardViewport').evaluate(node=>getComputedStyle(node).backgroundImage),'none');
            await option('gray').focus();await page.keyboard.press('Enter');
            assert.equal(await option('gray').getAttribute('aria-pressed'),'true');
            assert.equal(await option('gray').evaluate(node=>node===document.activeElement),true);
            await option('gray').click();
            await page.screenshot({path:path.join(output,dark?'desktop-dark.png':'desktop-light.png')});
        }
        await page.evaluate(()=>{
            backgroundTest.SettingsStore.data.whiteboardBackgroundByScope={[backgroundTest.scopeKey()]:'sand'};
            backgroundTest.SettingsStore.syncToLocal();
            backgroundTest.SettingsStore.data.whiteboardBackgroundByScope={};
            backgroundTest.SettingsStore.loadFromLocal();
        });
        assert.equal(await page.evaluate(()=>backgroundTest.background()),'sand');
        await page.evaluate(()=>{
            backgroundTest.Storage.set('tm_whiteboard_background_by_scope',{[backgroundTest.scopeKey()]:'bad'});
            backgroundTest.SettingsStore.loadFromLocal();
        });
        assert.equal(await page.evaluate(()=>backgroundTest.background()),'gray');
        for(const size of [{width:390,height:844},{width:320,height:360}]) {
            await page.setViewportSize(size);await reset();
            const menu=page.locator('.tm-whiteboard-bottom-more-panel');
            const box=await menu.boundingBox();
            assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=size.width&&box.y+box.height<=size.height,JSON.stringify({size,box}));
            assert.equal(await menu.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
            await option('sage').click();assert.equal(await color('#tmWhiteboardViewport'),palettes.light[3]);
            await page.screenshot({path:path.join(output,'mobile-'+size.width+'.png')});
            const lastAction=menu.locator('.tm-whiteboard-bottom-more-item').last();
            await lastAction.scrollIntoViewIfNeeded();
            assert.equal(await lastAction.evaluate(node=>{
                const r=node.getBoundingClientRect();return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }),true,'menu actions must remain reachable in short viewports');
        }
        await page.setViewportSize({width:680,height:600});await reset({dock:true});
        await option('lavender').click();assert.equal(await color('#tmWhiteboardViewport'),palettes.light[4]);
        await page.evaluate(()=>{backgroundTest.state.activeDocId='all';backgroundTest.mount();});
        assert.equal(await page.locator('#tmWhiteboardBody').getAttribute('data-tm-whiteboard-background'),'gray','unconfigured boards must use the default background');
        await page.setViewportSize({width:1280,height:820});await reset();
        const boards=[
            {id:'20261025000000-aaaaaaa',group:'work',color:'sand',key:'document:20261025000000-aaaaaaa'},
            {id:'20261025000000-bbbbbbb',group:'work',color:'sage',key:'document:20261025000000-bbbbbbb'},
            {id:'all',group:'work',color:'mist-blue',key:'docGroup:work'},
            {id:'all',group:'home',color:'lavender',key:'docGroup:home'},
            {id:'__tm_doc_tab_group__:focus-a',group:'work',color:'sage',key:'tabGroup:focus-a'},
            {id:'__tm_doc_tab_group__:focus-b',group:'work',color:'sand',key:'tabGroup:focus-b'},
        ];
        const selectBoard=board=>page.evaluate(board=>backgroundTest.selectBoard(board.id,board.group),board);
        for(const board of boards) {
            await selectBoard(board);
            assert.equal(await page.evaluate(()=>backgroundTest.scopeKey()),board.key);
            assert.equal(await page.locator('#tmWhiteboardBody').getAttribute('data-tm-whiteboard-background'),'gray');
            await option(board.color).click();
            assert.equal(await page.evaluate(()=>backgroundTest.saves.at(-1)[backgroundTest.scopeKey()]),board.color);
        }
        const expected=Object.fromEntries(boards.map(board=>[board.key,board.color]));
        assert.deepEqual(await page.evaluate(()=>backgroundTest.SettingsStore.data.whiteboardBackgroundByScope),expected,'each board must retain its own color');
        await page.evaluate(()=>{
            backgroundTest.SettingsStore.data.whiteboardBackgroundByScope={};
            backgroundTest.SettingsStore.loadFromLocal();
        });
        assert.deepEqual(await page.evaluate(()=>backgroundTest.SettingsStore.data.whiteboardBackgroundByScope),expected,'all board colors must survive a settings reload');
        for(const board of [...boards].reverse()) {
            await selectBoard(board);
            assert.equal(await page.locator('#tmWhiteboardBody').getAttribute('data-tm-whiteboard-background'),board.color,'switching boards must restore their own colors');
            assert.equal(await option(board.color).getAttribute('aria-pressed'),'true');
            assert.equal(await color('#tmWhiteboardViewport'),palettes.light[ids.indexOf(board.color)]);
        }
        await selectBoard({...boards[0],group:'home'});
        assert.equal(await page.evaluate(()=>backgroundTest.background()),'sand','the same document board must retain its color across document groups');
        await page.evaluate(()=>{
            backgroundTest.SettingsStore.data.docTabCustomGroups[0].name='项目 A 改名';
            backgroundTest.selectBoard('__tm_doc_tab_group__:focus-a');
        });
        assert.equal(await page.evaluate(()=>backgroundTest.background()),'sage','renaming a tab group must preserve its board color');
        await option('gray').click();
        assert.equal(await page.evaluate(()=>backgroundTest.background()),'gray');
        await selectBoard(boards[1]);
        assert.equal(await page.evaluate(()=>backgroundTest.background()),'sage','resetting one board to the default must leave other board colors unchanged');
        assert.deepEqual(await page.evaluate(()=>backgroundTest.SettingsStore.buildCloudPayload().whiteboardBackgroundByScope),{...expected,'tabGroup:focus-a':'gray'});
        await page.evaluate(()=>{
            backgroundTest.SettingsStore.data.whiteboardAllTabsLayoutMode='stream';
            backgroundTest.selectBoard('all','home');
        });
        assert.equal(await page.locator('.tm-body--whiteboard-stream').getAttribute('data-tm-whiteboard-background'),'lavender','stream layout must use the current board background');
        await page.evaluate(()=>backgroundTest.removeScopes(['home','__tm_doc_tab_group__:focus-a']));
        delete expected['docGroup:home'];delete expected['tabGroup:focus-a'];
        assert.deepEqual(await page.evaluate(()=>backgroundTest.Storage.get('tm_whiteboard_background_by_scope')),expected,'removing boards must clear only their own color settings');
        assert.deepEqual(errors,[]);
        console.log('whiteboard background browser tests passed');
    } catch(error) {
        await page.screenshot({path:path.join(output,'failure.png')});
        console.error(await page.locator('#manager,#tmWhiteboardBody,.tm-whiteboard-layout,.tm-whiteboard-main,#tmWhiteboardViewport,.tm-whiteboard-bottom-more-panel').evaluateAll(nodes=>nodes.map(node=>({class:node.className,rect:node.getBoundingClientRect().toJSON()}))));
        throw error;
    } finally {
        await browser.close();await new Promise(resolve=>server.close(resolve));
    }
})().catch(error=>{console.error(error);process.exitCode=1;});
