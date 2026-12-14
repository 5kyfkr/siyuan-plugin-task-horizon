'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('./i18n-browser-fixture');
const { fixture } = require('./calendar-tomato-rail-hosts-browser.test');
(async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const { page, errors } = await fixture(browser, 'main');
        await page.evaluate(() => {
            const editor = document.createElement('div');
            editor.className = 'tm-proto-event-popover tm-proto-inline-schedule-editor';
            editor.style.cssText = 'position:fixed;left:40%;top:0;height:85vh!important;width:350px!important;display:block!important;pointer-events:auto!important;opacity:1;visibility:visible;transform:none!important;';
            document.body.append(editor);
        });
        for (const action of ['Edit', 'Delete']) {
            await page.evaluate(action => {
                window.choice = __railHosts['showScheduleRecurring' + action + 'ScopeDialog']();
            }, action);
            const box = page.locator('.tm-calendar-edit-modal .tm-calendar-edit-box');
            assert.ok(await box.evaluate(node => {
                const rect = node.getBoundingClientRect();
                return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
            }), action + ' dialog must receive clicks above the editor');
            await box.locator('[data-tm-recurring-scope="cancel"], [data-tm-recurring-delete-scope="cancel"]').click();
            assert.equal(await page.evaluate(() => window.choice), '');
            await page.evaluate(action => {
                window.choice = __railHosts['showScheduleRecurring' + action + 'ScopeDialog']();
                window.escapeReachedEditor = false;
                document.addEventListener('keydown', event => { if (event.key === 'Escape') window.escapeReachedEditor = true; });
            }, action);
            await page.keyboard.press('Escape');
            assert.equal(await page.evaluate(() => window.choice), '');
            assert.equal(await page.evaluate(() => window.escapeReachedEditor), false);
            assert.equal(await page.locator('.tm-proto-inline-schedule-editor').count(), 1);
        }
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
