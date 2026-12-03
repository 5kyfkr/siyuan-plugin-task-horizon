'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium } = require('./i18n-browser-fixture');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
execFileSync(process.execPath, [path.join(__dirname, 'shortcut-sidebar-browser-fixture.js')]);
const fixture = read('output/playwright/shortcut-sidebar-plugin.html');
const boot = fixture.indexOf('<script>');
assert.ok(boot >= 0);
const runtime = fixture.slice(boot + '<script>'.length, fixture.lastIndexOf('</script>'));
const html = fixture.slice(0, boot) + '<script src="/runtime.js"></script></html>';

async function run() {
    const server = http.createServer((req, res) => {
        if (req.url === '/runtime.js') {
            res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
            res.end(runtime);
        } else if (req.url.endsWith('.css')) {
            res.setHeader('Content-Type', 'text/css');
            res.end(read(req.url.includes('basecoat') ? 'src/basecoat/basecoat.css' : 'task-horizon.css'));
        } else if (req.url.startsWith('/api/')) {
            res.setHeader('Content-Type', 'application/json');
            res.end('{"code":0,"data":[]}');
        } else {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            if (req.url === '/remote') res.setHeader('Content-Security-Policy', "script-src 'self' 'unsafe-eval'; script-src-attr 'none'");
            res.end(html);
        }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true,
            ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
        for (const mode of ['remote', 'direct']) {
            const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
            page.setDefaultTimeout(4500);
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', msg => {
                if (/inline event handler.*Content Security Policy/i.test(msg.text())) errors.push({ text: msg.text(), location: msg.location() });
            });
            await page.goto(`http://127.0.0.1:${server.address().port}/${mode}`);
            await page.locator('.tm-desktop-menu-btn').click();
            const menu = page.locator('#tmDesktopMenu');
            await menu.waitFor({ state: 'visible' });
            await page.locator('.tm-desktop-menu-btn').click();
            await menu.waitFor({ state: 'hidden' });
            await page.locator('.tm-view-segmented [data-tm-view-mode="list"]').first().click();
            await page.waitForFunction(() => shortcutTest.state.viewMode === 'list');
            await page.locator('.tm-view-segmented [data-tm-view-mode="checklist"]').first().click();
            await page.waitForFunction(() => shortcutTest.state.viewMode === 'checklist');
            const docA = await page.evaluate(() => shortcutTest.docA);
            await page.locator(`.tm-doc-tab[data-tm-doc-id="${docA}"]`).first().click();
            await page.waitForFunction(id => shortcutTest.state.activeDocId === id, docA);
            await page.locator('#tmTopbarRuleSelect .bc-select-trigger').click();
            await page.locator('#tmTopbarFloatingMenu [data-tm-option-value="today-rule"]').click();
            await page.waitForFunction(() => shortcutTest.state.currentRule === 'today-rule');

            const search = page.locator('#tmInlineSearchbarPortal');
            await page.locator('.tm-topbar-action--search:visible').first().click();
            await search.waitFor({ state: 'visible' });
            const searchInput = search.locator('#tmInlineSearchInput');
            await searchInput.fill('\u4eca\u65e5');
            await page.waitForFunction(() => shortcutTest.state.searchKeyword === '\u4eca\u65e5');
            const scope = search.locator('#tmSearchScopePanel');
            await search.locator('.tm-search-fields__trigger').click();
            await scope.waitFor({ state: 'visible' });
            await scope.locator('input').first().press('Escape');
            await scope.waitFor({ state: 'hidden' });
            await searchInput.press('Enter');
            await search.locator('#tmSearchWorkspaceToggle').click();
            await search.locator('#tmSearchWorkspaceSortSelect .bc-select-trigger').click();
            await page.locator('#tmTopbarFloatingMenu [data-tm-option-value="created_asc"]').click();
            await page.waitForFunction(() => shortcutTest.state.searchWorkspaceSort === 'created_asc');
            await search.locator('[data-tm-click-action="search-close"]').click();
            await search.waitFor({ state: 'detached' });

            // Stub persistence and count how often the real UI dispatches this operation.
            await page.evaluate(() => {
                shortcutTest.completionCalls = [];
                window.tmSetDone = (id, done) => shortcutTest.completionCalls.push({ id, done });
                shortcutTest.render();
                shortcutTest.render();
            });
            const task = page.locator('.tm-checklist-item[data-id="20261014000000-taskaaa"]');
            await task.locator('input[type="checkbox"]').check();
            assert.deepEqual(await page.evaluate(() => shortcutTest.completionCalls), [
                { id: '20261014000000-taskaaa', done: true },
            ]);
            await page.locator('.tm-view-segmented [data-tm-view-mode="list"]').first().click();
            await page.waitForFunction(() => shortcutTest.state.viewMode === 'list');
            const row = page.locator('#tmTaskTable tbody tr[data-id="20261014000000-taskaaa"]');
            await row.locator('[data-tm-edit-field="remark"]').click();
            await row.locator('[data-tm-edit-field="remark"] input, [data-tm-edit-field="remark"] textarea').waitFor({ state: 'visible' });
            assert.deepEqual(errors, [], mode);
            console.log(`${mode}: menus, view and document switching, filters, search, completion and table editing passed`);
            await page.close();
        }
    } finally {
        await browser?.close();
        await new Promise(resolve => server.close(resolve));
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
