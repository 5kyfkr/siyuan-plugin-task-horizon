'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const taskCss = read('task-horizon.css').replace(/<\/style/gi, '<\\/style');
const calendarCss = read('calendar-view.css').replace(/<\/style/gi, '<\\/style');

async function run() {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
        await page.setContent(`<!doctype html><html><head><style>${taskCss}\n${calendarCss}</style></head><body>
            <div class="tm-modal tm-modal--overlay" style="position:relative;width:400px;height:300px">
                <div class="tm-shortcut-layout" style="height:300px">
                    <aside class="tm-shortcut-sidebar"><div class="tm-shortcut-head"></div></aside>
                </div>
            </div>
            <div class="tm-modal tm-modal--dock" style="position:relative;width:300px;height:300px">
                <div class="tm-shortcut-layout" style="height:300px">
                    <aside class="tm-shortcut-sidebar"><div class="tm-shortcut-head"></div></aside>
                </div>
            </div>
            <div class="tm-filter-rule-bar" style="width:300px;height:40px"></div>
            <div class="tm-calendar-side-dock" id="tmCalendarSideDockTimeline" style="width:300px;height:300px">
                <div class="tm-proto-day-panel"><header><b>12月23日 周三</b></header></div>
            </div>
        </body></html>`);

        const styles = await page.evaluate(() => {
            const styleFor = (selector, pseudo) => getComputedStyle(document.querySelector(selector), pseudo || null);
            return {
                desktopSidebar: styleFor('.tm-modal--overlay .tm-shortcut-sidebar', '::before').backgroundImage,
                dockSidebar: styleFor('.tm-modal--dock .tm-shortcut-sidebar', '::before').backgroundImage,
                pluginTopbar: styleFor('.tm-filter-rule-bar').backgroundImage,
            };
        });
        assert.equal(styles.desktopSidebar, styles.pluginTopbar,
            'the desktop shortcut sidebar must use the same background as the plugin top bar');
        assert.equal(styles.dockSidebar, 'none', 'the Dock shortcut sidebar must keep its existing solid surface');
        assert.notEqual(styles.desktopSidebar, 'none', 'the shortcut sidebar tint must not degrade to a solid colour');

        const customTint = await page.evaluate(() => {
            const rootStyle = document.documentElement.style;
            rootStyle.setProperty('--tm-bg-color', 'rgb(245, 245, 245)');
            rootStyle.setProperty('--tm-topbar-grad-start', 'rgb(225, 235, 245)');
            rootStyle.setProperty('--tm-topbar-grad-end', 'rgb(255, 245, 225)');
            rootStyle.setProperty('--tm-topbar-bg', 'linear-gradient(135deg, rgb(225, 235, 245) 0%, rgb(255, 245, 225) 100%)');
            const styleFor = (selector, pseudo) => getComputedStyle(document.querySelector(selector), pseudo || null);
            return {
                desktopSidebar: styleFor('.tm-modal--overlay .tm-shortcut-sidebar', '::before').backgroundImage,
                pluginTopbar: styleFor('.tm-filter-rule-bar').backgroundImage,
                solidSurface: styleFor('.tm-modal--overlay .tm-shortcut-layout').getPropertyValue('--tm-shortcut-surface').trim(),
            };
        });
        assert.equal(customTint.desktopSidebar, customTint.pluginTopbar,
            'the shortcut sidebar must follow the plugin top-bar appearance when it changes');
        assert.match(customTint.solidSurface, /225|0\.882/, 'secondary sidebar surfaces must follow the top-bar start colour');
        console.log('Shortcut sidebar top-bar tint browser tests passed');
    } finally {
        await browser.close();
    }
}

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
