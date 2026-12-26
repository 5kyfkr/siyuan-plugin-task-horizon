'use strict';

// Keep the real SettingsStore and inject failures only at SiYuan's file API.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { test, before, after } = require('node:test');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
runtime = runtime.slice(0, startup) + `
    window.saveProbe = { store: SettingsStore, state, errors: __tmSettingsSaveErrors };
    Object.assign(SettingsStore.data, {
        enableQuickbar: true, enableQuickbarInlineMeta: true,
        quickbarVisibleItems: ['custom-status', 'custom-priority', 'custom-start-date', 'custom-completion-time', 'custom-remark', 'action-more'],
        quickbarInlineFields: ['custom-status', 'custom-completion-time', 'custom-remark']
    }, JSON.parse(localStorage.getItem('fixture-settings-file') || '{}'));
    SettingsStore.loaded = true;
    state.notebooks = [{ id: 'fixture-notebook', name: 'Fixture' }];
    state.notebooksFetchedAt = Date.now();
    state.allDocuments = [];
    state.filterRules = SettingsStore.data.filterRules || [];
    __tmAgentPolicyApplyLoaded(__tmAgentPolicyNormalize(null));
    window.tmLicenseHasFeature = () => true;
    window.showSettings();
    tmOpenSettingsV2Page('view', 'v-float');
})();`;
let server, browser, origin;

before(async () => {
    server = http.createServer((req, res) => {
        if (req.url.endsWith('.css')) {
            res.setHeader('content-type', 'text/css');
            res.end(read('task-horizon.css'));
            return;
        }
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/task.css"><title>Settings save failures</title>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ headless: true });
});
after(async () => {
    await browser?.close();
    await new Promise(resolve => server?.close(resolve));
});

async function withPage(run) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.addInitScript(() => {
            window.siyuan = { config: { system: { kernelVersion: '3.9.1', container: 'desktop' }, appearance: { mode: 0 } }, languages: {} };
            window.fileProbe = { mode: 'success', attempts: 0 };
            window.fetch = async (url, options = {}) => {
                if (url === '/api/file/putFile' && options.body?.get('path')?.endsWith('task-settings.json')) {
                    fileProbe.attempts++;
                    if (fileProbe.mode === 'http403') return new Response('', { status: 403 });
                    if (fileProbe.mode === 'http503') return new Response('', { status: 503 });
                    if (fileProbe.mode === 'invalid') return new Response('invalid JSON', { status: 200 });
                    localStorage.setItem('fixture-settings-file', await options.body.get('file').text());
                }
                return new Response(JSON.stringify({ code: 0, data: [] }), { status: 200 });
            };
        });
        await page.goto(origin);
        await page.addScriptTag({ content: runtime });
        await run(page);
        assert.deepEqual(errors, [], 'settings errors must be handled without unhandled promise rejections');
    } finally {
        await page.close();
    }
}

async function clickAllSaveRetryButtons(page) {
    for (let i = 0; i < 4; i++) {
        const button = page.locator('.tm-settings-v2-error button').first();
        if (!await button.count()) return;
        await button.click();
        await page.waitForTimeout(120);
    }
}

for (const [handler, setting] of [['VisibleItem', 'quickbarVisibleItems'], ['InlineField', 'quickbarInlineFields']]) {
    for (const key of ['taskCompleteAt', 'custom-focus-summary']) {
        test(`${setting}/${key} shows a real save failure and the existing retry button persists it`, () => withPage(async page => {
            await page.evaluate(() => { fileProbe.mode = 'http403'; });
            const input = page.locator(`input[data-tm-settings-chip-key="${key}"][onchange^="updateQuickbar${handler}"]`);
            await input.locator('..').click();
            await page.waitForFunction(() => saveProbe.errors.size > 0);
            assert.match(await page.locator('.tm-settings-v2-error').textContent(), /403/);
            assert.equal(await page.evaluate(() => fileProbe.attempts), 1);
            assert.equal(await page.evaluate(() => saveProbe.store.savePromise === null), true);
            await page.evaluate(() => { fileProbe.mode = 'success'; });
            await clickAllSaveRetryButtons(page);
            await page.waitForFunction(({ setting, key }) => JSON.parse(localStorage.getItem('fixture-settings-file') || '{}')[setting]?.includes(key), { setting, key });
            await page.waitForFunction(() => saveProbe.errors.size === 0);
            assert.equal(await input.isChecked(), true);
            assert.equal(await input.locator('..').evaluate(label => label.classList.contains('is-selected')), true);
            await page.evaluate(() => { closeSettings(); showSettings(); tmOpenSettingsV2Page('view', 'v-float'); });
            assert.equal(await input.isChecked(), true);
        }));
    }
}

test('a shared API outage rejects multiple setting categories and recovers on retry', () => withPage(async page => {
    const result = await page.evaluate(async () => {
        fileProbe.mode = 'http503';
        const calls = [
            ['quickbar', () => updateQuickbarVisibleItem('taskCompleteAt', true)],
            ['switch', () => updateEnableQuickbar(false)],
            ['timeline', () => updateTimelineCardFieldVisibility('taskCompleteAt', true)],
            ['kanban', () => updateTaskCardFieldVisibility('kanban', 'duration', true)],
            ['checklist', () => updateChecklistCompactMetaFieldVisibility('desktop', 'tomatoSummary', true)],
            ['font', () => updateFontSize('19')],
        ];
        const results = await Promise.all(calls.map(async ([key, call]) => {
            try { return [key, await call() === false ? 'handled-failure' : 'resolved']; }
            catch (error) { return [key, error.message]; }
        }));
        return { results, attempts: fileProbe.attempts, saving: saveProbe.store.saving, pending: !!saveProbe.store.savePromise };
    });
    assert.equal(result.attempts, 3);
    assert.equal(result.pending, false);
    assert.equal(result.saving, false);
    for (const [key, value] of result.results) assert.ok(value === 'handled-failure' || /503/.test(value), `${key} must report the failed save`);
    await page.evaluate(async () => {
        fileProbe.mode = 'success';
        await saveProbe.store.saveNow();
    });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture-settings-file')).fontSize), 19);
}));

test('a malformed successful response shows an error and leaves the setting retryable', () => withPage(async page => {
    await page.evaluate(() => { fileProbe.mode = 'invalid'; void updateQuickbarVisibleItem('taskCompleteAt', true); });
    await page.waitForFunction(() => saveProbe.errors.size > 0);
    assert.match(await page.locator('.tm-settings-v2-error').textContent(), /invalid-response/);
    assert.equal(await page.evaluate(() => saveProbe.store.lastSaveResult.ok), false);
    assert.equal(await page.evaluate(() => localStorage.getItem('fixture-settings-file')), null);
    await page.evaluate(() => { fileProbe.mode = 'success'; });
    await clickAllSaveRetryButtons(page);
    await page.waitForFunction(() => saveProbe.errors.size === 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture-settings-file')).quickbarVisibleItems.includes('taskCompleteAt')), true);
}));

test('a newer edit persists its current value after a failed save', () => withPage(async page => {
    await page.evaluate(() => {
        tmOpenSettingsV2Page('algo', 'r-priority');
        fileProbe.mode = 'http403';
        tmSetPriorityBase('88');
        void savePriorityScoreSettings().catch(() => {});
    });
    await page.waitForFunction(() => saveProbe.errors.size > 0);
    await page.evaluate(() => {
        fileProbe.mode = 'success';
        tmSetPriorityBase('90');
        void savePriorityScoreSettings().catch(() => {});
    });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('fixture-settings-file') || '{}').priorityScoreConfig?.base === 90);
    assert.equal(await page.evaluate(() => saveProbe.store.data.priorityScoreConfig.base), 90);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture-settings-file')).priorityScoreConfig.base), 90);
}));
