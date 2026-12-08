'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const source = fs.readFileSync(path.join(__dirname, '..', 'quickbar.js'), 'utf8');
function segment(startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start + startMarker.length);
    assert.ok(start >= 0 && end > start, startMarker);
    return source.slice(start, end);
}
const runtime = [
    segment('function isInlineReadonlyTextAnchor(', 'function getTaskTitleFromBlockEl('),
    segment('function getInlineTextAnchor(', 'function isInlineMetaEditingBlock('),
    segment('function rebindInlineMetaObservers(', 'function syncInlineMetaObserveRoots('),
    segment('function layoutInlineMetaHost(', 'function refreshInlineMetaPositions('),
].join('\n');

(async () => {
    const browser = await chromium.launch({ channel: 'chromium', headless: true });
    try {
        const page = await browser.newPage();
        await page.setContent(`<!doctype html><style>
            #editor { width: 480px; font: 16px/24px sans-serif; }
            #editor[data-readonly="true"] .p > [spellcheck] { padding-left: 24px; }
            .p { position: relative; }
            .protyle-attr { position: absolute; right: 0; top: -12px; }
            .sy-custom-props-inline-host { position: absolute; width: max-content; }
        </style><div class="protyle"><div id="editor" class="protyle-wysiwyg" data-readonly="true">
            <div class="li" data-type="NodeListItem"><div class="p" data-type="NodeParagraph">
                <div id="body" contenteditable="false" spellcheck="false"><strong id="title">只读任务</strong><span contenteditable="false">内嵌插件文字</span></div>
                <div class="protyle-attr" contenteditable="false">块属性<span id="host" class="sy-custom-props-inline-host" data-inline-placement="in-block">已完成</span></div>
                <div contenteditable="false">段落中的插件文字</div>
            </div></div>
        </div></div>`);
        const initial = await page.evaluate((runtime) => {
            const editor = document.querySelector('#editor');
            const block = editor.querySelector('.li');
            const body = editor.querySelector('#body');
            const host = editor.querySelector('#host');
            const title = editor.querySelector('#title');
            const renderCount = new Function('editor', 'block', 'host', `
                const inlineMetaLayoutCache = new Map();
                const inlineMetaLayoutRevision = 0;
                const inlineMetaStarted = true;
                const isQuickbarNativeEditorSurface = () => false;
                const getInlineMetaObserveRoots = () => [editor.parentElement];
                const rebindInlineMetaResizeObserver = () => {};
                const syncInlineMetaTaskBlocks = () => {};
                const inlineMetaScrolling = false;
                const inlineMetaRecentScrollUntil = 0;
                let inlineMetaObserver, inlineMetaObservedRoots, inlineMetaNeedSyncBlocks;
                let inlineMetaMutationTimer, inlineMetaMutationHasStructural;
                let inlineMetaMutationLastFireTs = 0;
                let renders = 0;
                const requestInlineMetaRender = () => {
                    layoutInlineMetaHost(block, host, 'task', getInlineTextAnchor(block), host.textContent);
                    renders++;
                };
                ${runtime}
                host.__tmQuickbarInlineLayoutParent = block.querySelector('.p');
                rebindInlineMetaObservers();
                requestInlineMetaRender();
                return () => renders;
            `)(editor, block, host);
            window.readQuickbarPosition = () => ({
                gap: host.getBoundingClientRect().left - title.getBoundingClientRect().right,
                left: host.getBoundingClientRect().left,
                renders: renderCount(),
            });
            window.setEditorReadonly = (locked) => {
                editor.dataset.readonly = String(locked);
                body.contentEditable = String(!locked);
            };
            return window.readQuickbarPosition();
        }, runtime);
        const next = async (locked, previous) => {
            await page.evaluate((locked) => window.setEditorReadonly(locked), locked);
            await page.waitForFunction((renders) => window.readQuickbarPosition().renders > renders, previous.renders);
            return page.evaluate(() => window.readQuickbarPosition());
        };
        const assertAtTextEnd = (position, message) => assert.ok(Math.abs(position.gap - 6) <= 1, `${message}: gap ${position.gap}px`);
        assertAtTextEnd(initial, 'initial locked document must place the chip after the title, not after injected content');
        const unlocked = await next(false, initial);
        assertAtTextEnd(unlocked, 'unlocked layout');
        const locked = await next(true, unlocked);
        assertAtTextEnd(locked, 'locking an open document must reposition without a reload');
        assert.ok(locked.left > unlocked.left + 20, 'same text must be remeasured rather than restoring the editable layout');
        const unlockedAgain = await next(false, locked);
        assertAtTextEnd(unlockedAgain, 'unlocking must restore the existing editable layout');
        assert.equal(unlockedAgain.left, unlocked.left);
        process.stdout.write('Quickbar readonly inline layout browser tests passed\n');
    } finally {
        await browser.close();
    }
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
