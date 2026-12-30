'use strict';

// Regression: the side calendar repaints its prototype surface for every drop
// preview position. That repaint replaces the node under the pointer, so
// Chromium restarts the native drag with dragenter on the fresh node. If the
// binder only accepts dragover, the repaint silently cancels the accepted drop
// state: the drop cursor flips to forbidden and releasing right after the
// preview moved commits nothing. This test drives a real native drag, waits for
// the repaint, releases, and requires exactly one committed drop.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const html = `<style>
body{margin:0;font:13px system-ui;--b3-theme-primary:#3576aa;--b3-theme-background:#f8f9fa;--b3-theme-on-background:#243443;--b3-theme-on-surface:#5a6b78;--b3-theme-surface-light:#dbe2e8;--b3-theme-primary-lightest:#e2edf7;--tm-bg-color:var(--b3-theme-background);--tm-text-color:var(--b3-theme-on-background);--tm-card-bg:var(--b3-theme-background);--tm-border-color:var(--b3-theme-surface-light);--tm-primary-color:var(--b3-theme-primary)}
#src{position:absolute;left:20px;top:20px;width:160px;height:56px;background:#dce9fc;border:1px solid #7aa7e0;border-radius:6px;padding:8px;box-sizing:border-box}
#tmCalendarSideDockTimeline{position:absolute;left:260px;top:0;width:420px;height:900px}
</style><div id="src" draggable="true" data-id="t1">拖动我</div><div id="tmCalendarSideDockTimeline" data-tm-ui-mode="desktop" data-tm-host-mode="tab"></div>`;

async function createPage(browser) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.stack || String(error)));
    await page.setContent(html);
    await page.addStyleTag({ content: read('task-horizon.css') });
    await page.addStyleTag({ content: read('calendar-view.css') });
    await page.evaluate(() => {
        try { localStorage.clear(); } catch (e) {}
        window.siyuan = { config: { system: { container: 'browser' }, appearance: { mode: 0 } }, languages: {} };
        window.fetch = async () => ({ ok: true, status: 200, json: async () => ({ code: 0, data: [] }), text: async () => '' });
        window.__tmSuppressStorageWrites = true;
        window.__tmCalendarAllTasksCache = { complete: true, tasks: [] };
        window.hostStore = { loaded: true, data: { calendarInitialViewDesktop: 'timeGridDay', calendarVisibleStartTime: '08:00', calendarVisibleEndTime: '22:00' }, save: async () => {} };
        window.tasks = { t1: { id: 't1', content: '拖动我', root_id: 'doc1' } };
        window.tmCalendarGetTaskDragMeta = () => ({ title: '拖动我', durationMin: 60, durationExplicit: false, documentID: 'doc1', calendarId: 'default' });
        window.tmCalendarGetDraggingTaskId = () => String(window.__dragTaskId || '').trim();
        window.__dragTaskId = '';
        window.__drops = 0;
        window.__repaints = 0;
        document.addEventListener('drop', () => { window.__drops += 1; }, true);
        const observe = () => {
            const surface = document.querySelector('[data-tm-side-proto-surface]');
            if (!surface) { requestAnimationFrame(observe); return; }
            new MutationObserver(() => { window.__repaints += 1; }).observe(surface, { childList: true });
        };
        requestAnimationFrame(observe);
    });
    const model = read('src/task-horizon/main/task-runtime/50-task-model-and-repeat-utils.js');
    await page.addScriptTag({ content: model.slice(model.indexOf('function __tmParseTaskRepeatJson'), model.indexOf('function __tmGetTaskRepeatWeekdayLabel')) });
    for (const name of ['date', 'store', 'layout', 'renderer', 'interaction', 'engine']) {
        await page.addScriptTag({ content: read(`src/calendar/calendar-${name}.js`) });
    }
    await page.addScriptTag({ content: read('calendar-view.js') });
    const mounted = await page.evaluate(() => __tmCalendar.mountSideDayTimeline(document.querySelector('#tmCalendarSideDockTimeline'), {
        settingsStore: hostStore,
        date: '2026-12-10',
        enableExternalDrag: true,
        dragHost: document.querySelector('#src'),
        allowInactiveFullLoad: true,
        resolveTask: (id) => window.tasks[id] || null,
    }));
    assert.equal(mounted, true, 'the side calendar must mount');
    await page.evaluate(() => {
        document.querySelector('#src').addEventListener('dragstart', (event) => {
            window.__dragTaskId = 't1';
            try {
                event.dataTransfer.effectAllowed = 'linkMove';
                event.dataTransfer.setData('application/x-tm-task-id', 't1');
                event.dataTransfer.setData('application/x-tm-task', JSON.stringify({ id: 't1', title: '拖动我', durationMin: 60, durationExplicit: false, calendarId: 'default' }));
                event.dataTransfer.setData('text/plain', 't1');
            } catch (error) {}
        });
        document.querySelector('#src').addEventListener('dragend', () => { window.__dragTaskId = ''; });
    });
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 250)));
    return { page, errors };
}

async function geometry(page) {
    return page.evaluate(() => {
        const host = document.querySelector('#tmCalendarSideDockTimeline');
        const canvas = host.querySelector('.tm-proto-time-canvas');
        const column = host.querySelector('.tm-proto-time-col');
        if (!canvas || !column) return null;
        return { canvas: canvas.getBoundingClientRect().toJSON(), column: column.getBoundingClientRect().toJSON() };
    });
}

async function dragAndRelease(page, { waitForRepaint, waitMs }) {
    const box = await page.locator('#src').boundingBox();
    const layout = await geometry(page);
    assert.ok(layout, 'the side calendar must render a time grid');
    const x = Math.round(layout.column.left + layout.column.width / 2);
    const startY = Math.round(layout.canvas.top + (9 * 60) / (24 * 60) * layout.canvas.height);
    const targetY = Math.round(layout.canvas.top + (11 * 60 + 5) / (24 * 60) * layout.canvas.height);
    await page.evaluate(() => { window.__drops = 0; window.__repaints = 0; document.querySelectorAll('.tm-hint').forEach((node) => node.remove()); });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 24, box.y + box.height / 2 + 4, { steps: 2 });
    await page.mouse.move(x, startY, { steps: 8 });
    await page.mouse.move(x, targetY, { steps: 12 });
    if (waitForRepaint) {
        await page.waitForFunction(() => window.__repaints > 0, null, { timeout: 4000 });
    } else {
        await page.waitForFunction(() => !!document.querySelector('[data-tm-proto-event="__tm-cal-drag-preview-main__"]'), null, { timeout: 4000 });
    }
    if (waitMs > 0) await page.evaluate((ms) => new Promise((resolve) => setTimeout(resolve, ms)), waitMs);
    const beforeRelease = await page.evaluate(() => {
        const previewEl = document.querySelector('[data-tm-proto-event="__tm-cal-drag-preview-main__"]');
        return {
            preview: !!previewEl,
            previewPointerEvents: previewEl ? window.getComputedStyle(previewEl).pointerEvents : '',
            repaints: window.__repaints,
        };
    });
    await page.mouse.up();
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 250)));
    const afterRelease = await page.evaluate(() => ({
        drops: window.__drops,
        hints: Array.from(document.querySelectorAll('.tm-hint')).map((node) => node.textContent),
        preview: !!document.querySelector('[data-tm-proto-event="__tm-cal-drag-preview-main__"]'),
    }));
    return { beforeRelease, afterRelease };
}

async function main() {
    const browser = await chromium.launch({ headless: true });
    try {
        const { page, errors } = await createPage(browser);

        const afterRepaint = await dragAndRelease(page, { waitForRepaint: true, waitMs: 120 });
        assert.equal(afterRepaint.beforeRelease.preview, true, 'the drop preview must be visible before releasing');
        assert.equal(afterRepaint.beforeRelease.previewPointerEvents, 'none', 'the drop preview must not become the native drag hit target');
        assert.ok(afterRepaint.beforeRelease.repaints > 0, 'the prototype surface must have repainted under the pointer');
        assert.equal(afterRepaint.afterRelease.drops, 1, 'releasing after a preview repaint must commit exactly one drop');
        assert.ok(afterRepaint.afterRelease.hints.some((text) => text.includes('日程')), `a committed drop must report success: ${JSON.stringify(afterRepaint.afterRelease.hints)}`);
        assert.equal(afterRepaint.afterRelease.preview, false, 'the committed drop must clear its preview');

        const immediate = await dragAndRelease(page, { waitForRepaint: true, waitMs: 0 });
        assert.equal(immediate.afterRelease.drops, 1, 'releasing right after the last move must commit exactly one drop');
        assert.equal(immediate.afterRelease.preview, false, 'the drop must not leave a stale preview behind');

        const stale = await dragAndRelease(page, { waitForRepaint: true, waitMs: 120 });
        assert.equal(stale.afterRelease.drops, 1, 'a second repaint-and-release cycle must still commit exactly once');

        assert.deepEqual(errors, [], 'the native drop path must not throw');
        console.log('calendar side native drop repaint regression passed');
    } finally {
        await browser.close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
