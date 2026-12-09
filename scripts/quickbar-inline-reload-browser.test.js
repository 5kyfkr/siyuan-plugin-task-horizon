'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');

const quickbarPath = path.join(__dirname, '..', 'quickbar.js');
const statusRuntime = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/20-api-and-runtime-services.js'), 'utf8')
    .split('    const __tmReadApiPaths =')[0];
const mainManifest = require('../src/task-horizon/manifest.main.json');
const mainRuntime = mainManifest.scripts.map(file =>
    fs.readFileSync(path.join(__dirname, '../src/task-horizon', file), 'utf8')).join('\n');
const origin = 'http://quickbar.test/';
const docId = '20261209075959-testdoc';
const scaffold = '#sy-custom-props-floatbar-style,.sy-custom-props-floatbar,.sy-custom-props-floatbar__select,.sy-custom-props-floatbar__input-editor';
const task = (id, readonly) => `
    <div class="protyle" data-id="${docId}"><div class="protyle-content"><div class="protyle-wysiwyg" data-readonly="${readonly}">
        <div class="li" data-node-id="${id}" data-type="NodeListItem" data-subtype="t" data-task=" ">
            <div class="protyle-action protyle-action--task" contenteditable="false"></div>
            <div class="p" data-type="NodeParagraph">
                <div contenteditable="${!readonly}" spellcheck="false"><strong>Task title</strong></div>
                <div class="protyle-attr" contenteditable="false"></div>
            </div>
        </div>
    </div></div></div>`;
const html = `<!doctype html><style>
    .protyle { width: 480px; margin: 40px; font: 16px/24px sans-serif; }
    .p { position: relative; }
    .protyle-attr { position: absolute; right: 0; top: -12px; }
</style>${task('20261209080000-taskone', true)}${task('20261209080001-tasktwo', false)}`;

(async () => {
    const browser = await chromium.launch({ channel: 'chromium', headless: true });
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(origin + '**', route => route.request().url() === origin
            ? route.fulfill({ contentType: 'text/html', body: html })
            : route.fulfill({ json: { code: 0, data: {} } }));
        await page.addInitScript(statusRuntime);
        await page.goto(origin);
        await page.evaluate(() => {
            localStorage.setItem('tm_enable_quickbar_inline_meta', 'true');
            localStorage.setItem('tm_quickbar_inline_fields', '["custom-status"]');
        });
        const chips = page.locator('.sy-custom-props-inline-host.is-ready');
        const checkChips = async () => {
            await chips.nth(1).waitFor({ state: 'visible', timeout: 4500 });
            assert.equal(await chips.count(), 2);
            assert.equal(await page.locator(scaffold).count(), 4);
            for (const chip of await chips.all()) {
                assert.ok(await chip.isVisible(), 'persistent Quickbar label is visible');
                const gap = await chip.evaluate(host => host.getBoundingClientRect().left
                    - host.closest('.p').querySelector('strong').getBoundingClientRect().right);
                assert.ok(Math.abs(gap - 6) <= 1, `persistent label follows task text: gap ${gap}px`);
            }
        };
        await page.addScriptTag({ path: quickbarPath });
        await checkChips();

        await page.evaluate(() => window.__taskHorizonQuickbarCleanup());
        assert.equal(await chips.count(), 0, 'unloading clears persistent labels');
        assert.equal(await page.locator(scaffold).count(), 0, 'unloading removes Quickbar UI');
        await page.addScriptTag({ path: quickbarPath });
        assert.equal(await page.evaluate(() => typeof window.__taskHorizonQuickbarRefreshInline), 'function',
            'same-window reload must initialize Quickbar again');
        await checkChips();

        await page.reload();
        await page.addScriptTag({ path: quickbarPath });
        await checkChips();

        let pendingSettings;
        const isSettingsRequest = request => request.url().endsWith('/api/file/getFile')
            && String(request.postDataJSON()?.path).endsWith('/task-settings.json');
        await page.route('**/api/file/getFile', async route => {
            if (!isSettingsRequest(route.request())) return route.fulfill({ status: 404 });
            await pendingSettings;
            return route.fulfill({ json: {
                enableQuickbarInlineMeta: true,
                quickbarInlineFields: ['custom-status'],
                newTaskDocId: docId,
            } });
        });
        for (const cachedEnabled of [false, true]) {
            await page.reload();
            await page.evaluate(enabled => localStorage.setItem('tm_enable_quickbar_inline_meta', JSON.stringify(enabled)), cachedEnabled);
            let releaseSettings;
            pendingSettings = new Promise(resolve => { releaseSettings = resolve; });
            await Promise.all([
                page.waitForRequest(isSettingsRequest, { timeout: 4500 }),
                page.addScriptTag({ content: mainRuntime }),
            ]);
            if (cachedEnabled) {
                await page.evaluate(() => {
                    const bridge = window['siyuan-plugin-task-horizon'].aiBridge;
                    const getConfiguredDocIds = bridge.getConfiguredDocIds.bind(bridge);
                    bridge.getConfiguredDocIds = async options => {
                        const ids = await getConfiguredDocIds(options);
                        window.quickbarReloadScopeSize = ids.length;
                        return ids;
                    };
                });
            }
            await page.addScriptTag({ path: quickbarPath });
            if (cachedEnabled) {
                await page.waitForFunction(() => window.quickbarReloadScopeSize === 0
                    && !document.querySelector('.sy-custom-props-inline-host.is-ready'), null, { timeout: 4500 });
            } else {
                assert.equal(await page.evaluate(() => window.__taskHorizonQuickbarInlineStats().enabled), false,
                    'Quickbar starts before the enabled settings are loaded');
            }
            releaseSettings();
            await checkChips();
        }
        assert.deepEqual(errors, []);
        console.log('Quickbar inline labels survive same-window and page reloads');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
