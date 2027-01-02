'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');

const root = path.resolve(__dirname, '..');

async function checkTextSpacing(page) {
    const gaps = await page.locator('.bc-toast').evaluateAll(toasts => toasts.map(toast => {
        const box = toast.getBoundingClientRect();
        const title = toast.querySelector('.bc-toast__title').getBoundingClientRect();
        return [title.top - box.top, box.bottom - title.bottom];
    }));
    for (const [above, below] of gaps) {
        assert.equal(above, 13, 'keep 12px above the text plus the border');
        assert.equal(below, above, 'text should have equal space above and below');
    }
}

async function checkPanelPlacement(page) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
        document.body.innerHTML = `
            <div class="tm-modal tm-modal--tab tm-modal--dock" data-task-horizon-shell="1"
                 data-task-horizon-dock-snapshot="1" style="width:300px;height:600px"><div class="tm-box"></div></div>
            <div id="host" style="position:fixed;top:52px;right:44px;width:360px;height:680px">
                <div class="tm-modal tm-modal--tab tm-modal--dock" data-task-horizon-shell="1"><div class="tm-box"></div></div>
            </div>`;
        window.__tmRuntimeState = { getModal: () => document.querySelector('#host > .tm-modal') };
        window.__tmBasecoat.toast({ title: '✅ 已隐藏已完成子任务', duration: 60000 });
        window.__tmBasecoat.toast({
            title: '本轮已完成，关联的三条日程也已同步完成', actionLabel: '撤销',
            onAction: () => { window.panelUndo = true; }, duration: 60000,
        });
    });
    async function checkBounds(label) {
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
        const results = await page.evaluate(() => {
            const panel = document.querySelector('#host .tm-box').getBoundingClientRect();
            return Array.from(document.querySelectorAll('.bc-toast'), toast => {
                const rect = toast.getBoundingClientRect();
                return { left: rect.left - panel.left, right: panel.right - rect.right, top: rect.top - panel.top };
            });
        });
        assert.equal(results.length, 2, label);
        for (const gaps of results) {
            assert.ok(Math.abs(gaps.right - 10) < 0.5, label + ' right inset ' + gaps.right);
            assert.ok(gaps.left >= 10 && gaps.top >= 0, label + ' must stay inside the panel');
        }
    }
    await checkBounds('right dock');
    await page.evaluate(() => { document.querySelector('#host').style.right = '92px'; });
    await checkBounds('dock moved without resizing');
    await page.evaluate(() => {
        Object.assign(document.querySelector('#host').style, { right: 'auto', left: '48px', width: '206px', top: '164px' });
    });
    await checkBounds('resized left dock');
    await page.evaluate(() => {
        const host = document.querySelector('#host');
        Object.assign(host.style, { left: '320px', width: '480px', top: '48px' });
        host.innerHTML = '<div class="tm-modal tm-modal--tab tm-modal--split-pane" data-task-horizon-shell="1"><div class="tm-box"></div></div>';
    });
    await checkBounds('replaced split pane');
    await page.evaluate(() => {
        document.querySelector('#host').innerHTML = '<div class="tm-modal tm-modal--overlay" data-task-horizon-shell="1"><div class="tm-box" style="height:600px"></div></div>';
    });
    await checkBounds('floating manager');
    await page.getByRole('button', { name: '撤销' }).click();
    assert.equal(await page.evaluate(() => window.panelUndo), true, 'undo survives a manager re-render');
    await page.locator('.bc-toast').click();
    assert.equal(await page.locator('.bc-toast').count(), 0);
    await page.evaluate(() => {
        document.querySelector('#host').remove();
        window.__tmBasecoat.toast({ title: '已保存', duration: 60000 });
    });
    await page.waitForFunction(() => document.querySelector('.bc-toast').getBoundingClientRect().right === innerWidth - 10,
        null, { timeout: 2000 });
}

(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        await page.addStyleTag({ path: path.join(root, 'src/basecoat/basecoat.css') });
        await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
        await page.addScriptTag({ path: path.join(root, 'src/basecoat/basecoat.js') });

        const desktop = await page.evaluate(() => {
            const short = window.__tmBasecoat.toast({ title: '已保存', duration: 60000 });
            const action = window.__tmBasecoat.toast({
                title: '请关闭循环后清空截止日期',
                actionLabel: '撤销',
                onAction: () => { window.undoClicked = true; },
                duration: 60000,
            });
            const long = window.__tmBasecoat.toast({
                title: 'a'.repeat(180),
                duration: 60000,
            });
            const rect = node => {
                const value = node.getBoundingClientRect();
                return { left: value.left, right: value.right, width: value.width, height: value.height };
            };
            return {
                viewport: rect(document.querySelector('.bc-toast-viewport')),
                short: rect(short),
                action: rect(action),
                long: rect(long),
                count: document.querySelectorAll('.bc-toast').length,
            };
        });
        assert.equal(desktop.count, 3);
        assert.equal(desktop.viewport.right, 1280 - 10, 'use the same right inset on desktop and mobile');
        assert.ok(desktop.short.width < 100, 'short toast should shrink to content, got ' + desktop.short.width);
        assert.ok(desktop.action.width > desktop.short.width, 'action toast should include its action button');
        assert.equal(desktop.action.height, desktop.short.height, 'undo should not increase single-line toast height');
        await checkTextSpacing(page);
        const defaultRadius = await page.evaluate(() => getComputedStyle(document.querySelector('.bc-toast')).borderRadius);
        assert.equal(defaultRadius, '10px', 'toast radius should follow the default control radius');
        const customRadius = await page.evaluate(() => {
            document.documentElement.style.setProperty('--tm-topbar-control-radius', '20px');
            return [
                getComputedStyle(document.querySelector('.bc-toast')).borderRadius,
                getComputedStyle(document.querySelector('.bc-toast__action')).borderRadius,
            ];
        });
        assert.deepEqual(customRadius, ['20px', '18px'], 'toast and action radius should follow the control radius');
        assert.ok(desktop.long.width <= desktop.viewport.width, 'long toast must stay within the toast viewport');
        for (const item of [desktop.short, desktop.action, desktop.long]) {
            assert.ok(Math.abs(item.right - desktop.viewport.right) < 0.5, 'toasts should align to the viewport right edge');
        }

        await page.setViewportSize({ width: 376, height: 800 });
        const phone = await page.locator('.bc-toast').evaluateAll(toasts =>
            toasts.map(toast => window.innerWidth - toast.getBoundingClientRect().right));
        assert.deepEqual(phone, [10, 10, 10], 'keep all phone toasts 10px from the right edge');

        await page.setViewportSize({ width: 280, height: 800 });
        const narrow = await page.evaluate(() => {
            const toast = window.__tmBasecoat.toast({ title: 'b'.repeat(180), duration: 60000 });
            const value = toast.getBoundingClientRect();
            return {
                toast: { left: value.left, right: value.right, width: value.width, height: value.height },
                viewport: document.querySelector('.bc-toast-viewport').getBoundingClientRect().toJSON(),
            };
        });
        assert.ok(narrow.toast.width <= narrow.viewport.width, 'narrow toast must fit the viewport');
        assert.equal(narrow.toast.right, 280 - 10);
        assert.ok(narrow.toast.left >= 10, 'leave space at the opposite edge');
        assert.ok(narrow.toast.height > desktop.short.height, 'narrow long toast should wrap');
        await checkTextSpacing(page);
        const undo = page.getByRole('button', { name: '撤销' });
        assert.ok((await undo.boundingBox()).height >= 30, 'keep the undo click target');
        await undo.click();
        assert.equal(await page.evaluate(() => window.undoClicked), true);

        const fallback = await page.evaluate(() => {
            const hint = document.createElement('div');
            hint.className = 'tm-hint';
            hint.style.background = '#666';
            hint.textContent = '消息提示';
            document.body.appendChild(hint);
            const value = hint.getBoundingClientRect();
            return { width: value.width, height: value.height };
        });
        assert.ok(fallback.width < 140, 'fallback hint should shrink to content, got ' + fallback.width);

        await checkPanelPlacement(page);
        console.log('Toast content-width browser checks passed');
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
