'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium } = require('./i18n-browser-fixture');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'output/playwright');
fs.mkdirSync(output, { recursive: true });
execFileSync(process.execPath, [path.join(__dirname, 'shortcut-sidebar-browser-fixture.js')], { cwd: root });
const fixture = fs.readFileSync(path.join(output, 'shortcut-sidebar-plugin.html'), 'utf8');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

async function run() {
    const server = http.createServer((req, res) => {
        if (req.url.endsWith('.css')) {
            res.setHeader('content-type', 'text/css');
            res.end(read(req.url.includes('basecoat') ? 'src/basecoat/basecoat.css' : 'task-horizon.css'));
            return;
        }
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(fixture);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({
            headless: true,
            ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}),
        });
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        await page.waitForFunction(() => !!window.shortcutTest && !!document.querySelector('.tm-modal'));

        await page.evaluate(async () => {
            window.__overlayTabCloses = 0;
            window.__taskHorizonPluginInstance = {
                getOpenedTab: () => ({}),
                closeTaskHorizonTabs: () => {
                    window.__overlayTabCloses += 1;
                    return 0;
                },
            };
            window.shortcutTest.SettingsStore.data.selectedDocIds = [window.shortcutTest.docA];
            window.shortcutTest.SettingsStore.data.desktopOpenInOverlay = true;
            await window.__taskHorizonOpenManagerEntry({ awaitInitialLoad: true });
        });
        await page.waitForFunction(() => document.querySelectorAll('.tm-overlay-host .tm-modal--overlay').length === 1);
        await page.waitForFunction(() => window.__overlayTabCloses === 1);

        const overlay = await page.evaluate(() => {
            const host = document.querySelector('.tm-overlay-host');
            const modal = document.querySelector('.tm-modal');
            const box = modal.querySelector('.tm-box');
            const modalStyle = getComputedStyle(modal);
            const modalRect = modal.getBoundingClientRect();
            const boxRect = box.getBoundingClientRect();
            return {
                hostCount: document.querySelectorAll('.tm-overlay-host').length,
                hostMode: host?.getAttribute('data-tm-host-mode') || '',
                modalCount: document.querySelectorAll('.tm-modal').length,
                modalParentIsHost: modal.parentElement === host,
                overlayClass: modal.classList.contains('tm-modal--overlay'),
                tabClass: modal.classList.contains('tm-modal--tab'),
                position: modalStyle.position,
                zIndex: modalStyle.zIndex,
                modalRect: [Math.round(modalRect.width), Math.round(modalRect.height)],
                boxRect: [Math.round(boxRect.width), Math.round(boxRect.height)],
                activeHost: window.shortcutTest.state.modal === modal,
                backgroundHit: document.elementFromPoint(5, 5) === modal,
                viewport: [window.innerWidth, window.innerHeight],
            };
        });
        assert.equal(overlay.hostCount, 1, 'a single overlay host owns the floating task manager');
        assert.equal(overlay.hostMode, 'overlay');
        assert.equal(overlay.modalCount, 1, 'opening in overlay mode must not leave a second manager shell');
        assert.equal(overlay.modalParentIsHost, true);
        assert.equal(overlay.overlayClass, true);
        assert.equal(overlay.tabClass, false, 'overlay mode must not use the tab host class');
        assert.equal(overlay.position, 'fixed');
        assert.equal(overlay.zIndex, '100001');
        assert.deepEqual(overlay.modalRect, overlay.viewport, 'the floating layer covers the SiYuan viewport');
        assert.ok(Math.abs(overlay.boxRect[0] - overlay.viewport[0] * 0.9) <= 2, 'the centered floating panel keeps the original 90% width');
        assert.ok(Math.abs(overlay.boxRect[1] - overlay.viewport[1] * 0.9) <= 2, 'the centered floating panel keeps the original 90vh height');
        assert.equal(overlay.activeHost, true);
        assert.equal(overlay.backgroundHit, true, 'the dim backdrop sits over the SiYuan interface');

        await page.evaluate(() => {
            window.shortcutTest.state.__tmPreserveShellDuringViewSwitchRender = true;
            try { window.shortcutTest.render(); } finally {
                window.shortcutTest.state.__tmPreserveShellDuringViewSwitchRender = false;
            }
        });
        await page.waitForTimeout(450);
        const softSwap = await page.evaluate(() => {
            const modal = document.querySelector('.tm-modal--overlay');
            const style = getComputedStyle(modal);
            return {
                count: document.querySelectorAll('.tm-modal--overlay').length,
                position: style.position,
                zIndex: style.zIndex,
                inlinePosition: modal.style.position,
                inlineZIndex: modal.style.zIndex,
                viewportZ: document.elementFromPoint(5, 5) === modal,
            };
        });
        assert.deepEqual(softSwap, {
            count: 1,
            position: 'fixed',
            zIndex: '100001',
            inlinePosition: '',
            inlineZIndex: '',
            viewportZ: true,
        }, 'a shell-preserving rerender must keep the floating layer above SiYuan top-bar elements');

        await page.evaluate(() => window.__taskHorizonOpenManagerEntry({ awaitInitialLoad: true }));
        const reopened = await page.evaluate(() => ({
            overlays: document.querySelectorAll('.tm-overlay-host .tm-modal--overlay').length,
            modals: document.querySelectorAll('.tm-modal').length,
        }));
        assert.deepEqual(reopened, { overlays: 1, modals: 1 }, 'opening again reuses the existing floating manager');

        await page.evaluate(() => window.tmClose());
        await page.waitForFunction(() => !document.querySelector('.tm-overlay-host') && !document.querySelector('.tm-modal'));
        const closed = await page.evaluate(() => ({
            overlayHosts: document.querySelectorAll('.tm-overlay-host').length,
            modals: document.querySelectorAll('.tm-modal').length,
            modal: window.shortcutTest.state.modal,
        }));
        assert.deepEqual(closed, { overlayHosts: 0, modals: 0, modal: null });

        await page.evaluate(() => window.__taskHorizonOpenManagerEntry({ awaitInitialLoad: true }));
        await page.waitForFunction(() => document.querySelectorAll('.tm-overlay-host .tm-modal--overlay').length === 1);
        await page.evaluate(() => window.tmClose());
        await page.waitForFunction(() => !document.querySelector('.tm-overlay-host') && !document.querySelector('.tm-modal'));

        await page.evaluate(() => {
            const dock = document.createElement('div');
            dock.className = 'tm-dock-fixture-host';
            dock.setAttribute('data-task-horizon-dock-root', '1');
            dock.dataset.tmHostMode = 'dock';
            dock.dataset.tmUiMode = 'desktop';
            document.body.appendChild(dock);
            window.__taskHorizonMount(dock);
        });
        await page.waitForFunction(() => !!document.querySelector('.tm-dock-fixture-host .tm-modal--dock'));
        const dockOnly = await page.evaluate(() => ({
            overlayHosts: document.querySelectorAll('.tm-overlay-host').length,
            dockModal: document.querySelectorAll('.tm-dock-fixture-host .tm-modal--dock').length,
            activeInDock: window.shortcutTest.state.modal?.parentElement?.classList.contains('tm-dock-fixture-host') || false,
        }));
        assert.deepEqual(dockOnly, { overlayHosts: 0, dockModal: 1, activeInDock: true },
            'an active Dock must keep rendering its own host even when the desktop setting is on');

        const dockHandoff = await page.evaluate(async () => {
            await window.__taskHorizonOpenManagerEntry({ awaitInitialLoad: true });
            const modal = document.querySelector('.tm-modal--overlay');
            const dock = document.querySelector('.tm-dock-fixture-host');
            return {
                activeInOverlay: window.shortcutTest.state.modal === modal,
                overlayHosts: document.querySelectorAll('.tm-overlay-host').length,
                overlayTabClass: modal?.classList.contains('tm-modal--tab') || false,
                dockSnapshot: !!dock?.querySelector('[data-task-horizon-dock-snapshot="1"]'),
            };
        });
        assert.deepEqual(dockHandoff, {
            activeInOverlay: true,
            overlayHosts: 1,
            overlayTabClass: false,
            dockSnapshot: true,
        }, 'a desktop main-window entry opened while the Dock is active must use the floating host and leave a Dock snapshot');
        await page.evaluate(() => {
            window.tmClose();
            document.querySelector('.tm-dock-fixture-host')?.remove();
        });
        await page.waitForFunction(() => !document.querySelector('.tm-overlay-host') && !document.querySelector('.tm-modal'));

        const tab = await page.evaluate(async () => {
            window.shortcutTest.SettingsStore.data.desktopOpenInOverlay = false;
            window.__tabOpenCount = 0;
            window.__taskHorizonOpenTabView = () => {
                window.__tabOpenCount += 1;
                const root = document.createElement('div');
                root.className = 'tm-tab-root';
                root.dataset.tmHostMode = 'tab';
                root.dataset.tmUiMode = 'desktop';
                document.body.appendChild(root);
                window.__taskHorizonMount(root);
            };
            await window.__taskHorizonOpenManagerEntry({ awaitInitialLoad: true });
            const modal = document.querySelector('.tm-modal');
            return {
                tabOpenCount: window.__tabOpenCount,
                overlayHosts: document.querySelectorAll('.tm-overlay-host').length,
                modalCount: document.querySelectorAll('.tm-modal').length,
                tabClass: modal?.classList.contains('tm-modal--tab') || false,
                overlayClass: modal?.classList.contains('tm-modal--overlay') || false,
                insideTabRoot: modal?.parentElement?.classList.contains('tm-tab-root') || false,
            };
        });
        assert.deepEqual(tab, {
            tabOpenCount: 1,
            overlayHosts: 0,
            modalCount: 1,
            tabClass: true,
            overlayClass: false,
            insideTabRoot: true,
        }, 'the default path must continue opening the task manager inside a SiYuan tab');
        await page.evaluate(() => window.tmClose());
        assert.equal(await page.locator('.tm-tab-root').count(), 1, 'closing in tab mode keeps the existing tab host behavior');

        const reloadNavigation = page.waitForNavigation({ waitUntil: 'domcontentloaded' });
        await page.evaluate(() => {
            window.shortcutTest.SettingsStore.data.desktopOpenInOverlay = false;
            window.updateDesktopOpenInOverlay(true);
            window.closeSettings();
        });
        await reloadNavigation;
        await page.waitForFunction(() => !!window.shortcutTest && !!document.querySelector('.tm-modal'));
        assert.equal(await page.evaluate(() => window.shortcutTest.SettingsStore.data.desktopOpenInOverlay), false,
            'the settings fixture resets after reload, proving the close action navigated');
        assert.deepEqual(errors, [], 'desktop floating-layer flow must not throw page errors');
        console.log('Desktop floating-layer browser test passed');
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
}

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
