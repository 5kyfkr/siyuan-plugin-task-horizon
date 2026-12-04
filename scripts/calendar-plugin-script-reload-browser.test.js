'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');

const index = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
const pluginRoot = '/plugins/siyuan-plugin-task-horizon/';
const assets = ['calendar-view.js', 'task.js', 'src/vendor/jszip.min.js'];
const requests = [];
let revision = 'first';
const server = http.createServer((req, res) => {
    if (req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<!doctype html><title>Plugin reload fixture</title>');
        return;
    }
    const asset = req.url.split('?')[0].slice(pluginRoot.length);
    if (!req.url.startsWith(pluginRoot) || !assets.includes(asset)) {
        res.writeHead(404).end();
        return;
    }
    requests.push({ asset, url: req.url });
    res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'private, max-age=600' });
    res.end('window.scriptRevisions[' + JSON.stringify(asset) + '] = ' + JSON.stringify(revision) + ';');
});

(async () => {
    let browser;
    try {
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.evaluate(() => { window.scriptRevisions = {}; });
        const reload = () => page.evaluate(async ({ index, pluginRoot, assets }) => {
            const module = {};
            const load = new Function('require', 'module', index + '\nreturn loadScriptText;')(() => ({ Plugin: class {} }), module);
            const plugin = new module.exports();
            const stopAfterScripts = new Error('Stop before layout initialization');
            plugin.initializeTaskLanguage = async () => {
                for (const asset of [...assets, assets[0]]) {
                    if (!await load('/data' + pluginRoot + asset, asset)) throw new Error('Failed to load ' + asset);
                }
                throw stopAfterScripts;
            };
            try {
                await plugin.onload();
            } catch (error) {
                if (error !== stopAfterScripts) throw error;
            } finally {
                plugin.onunload();
            }
            return assets.map(asset => window.scriptRevisions[asset]);
        }, { index, pluginRoot, assets });

        assert.deepEqual(await reload(), ['first', 'first', 'first']);
        revision = 'second';
        assert.deepEqual(await reload(), ['second', 'second', 'first']);
        const tokens = asset => requests.filter(request => request.asset === asset)
            .map(request => new URL(request.url, 'http://localhost').searchParams.get('th-load'));
        const calendarTokens = tokens(assets[0]);
        assert.equal(calendarTokens.length, 2, 'each plugin load shares one cacheable URL per asset');
        assert.ok(calendarTokens.every(Boolean));
        assert.notEqual(...calendarTokens);
        assert.deepEqual(tokens(assets[1]), calendarTokens, 'the bundled main and calendar share a load token');
        assert.deepEqual(tokens(assets[2]), [null], 'third-party assets keep their existing URLs');
        console.log('same-window plugin script reload passed');
    } finally {
        try { await browser?.close(); } finally { server.close(); }
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
