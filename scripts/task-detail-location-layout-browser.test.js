'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map((file) => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0, 'missing runtime startup boundary');
runtime = runtime.slice(0, startup) + `
    window.detailLayoutTest = {
        state, SettingsStore, __tmBuildTaskDetailInnerHtml, __tmSyncTaskDetailLocationInPlace,
    };
    SettingsStore.loaded = true;
    SettingsStore.save = async () => {};
    WhiteboardStore.loaded = true;
    WhiteboardStore.scheduleSave = () => {};
})();`;
const longHeading = '阶段 2（第 5～8 周）：测量 / 计量 + 仪表 / 传感器基础';

(async () => {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
        await page.setContent('<!doctype html><html lang="zh-CN"><body></body></html>');
        await page.addStyleTag({ content: read('task-horizon.css') });
        await page.addScriptTag({ content: runtime });
        const result = await page.evaluate((heading) => {
            const t = window.detailLayoutTest;
            const host = document.createElement('main');
            host.className = 'tm-modal';
            host.style.cssText = 'position:relative;inset:0;transform:none;width:430px;height:900px;background:#fff;color:#29353b;--tm-font-size:14px;--tm-bg-color:#f8fafb;--tm-header-bg:#eef2f4;--tm-text-color:#29353b;--tm-secondary-text:#64747b;--tm-primary-color:#307baa;--tm-border-color:#d6dfe3;font:14px/1.5 sans-serif;padding:16px;box-sizing:border-box;';
            document.body.append(host);
            t.state.modal = host;
            const docId = '20261104000000-aaaaaaa';
            const task = {
                id: '20261104000000-ddddddd', root_id: docId, docId,
                docName: '仪器测试学习路线', doc_name: '仪器测试学习路线',
                content: '学流量计、传感器、变送器原理，结合自己做过流量计的经验',
                markdown: '- [ ] 学流量计、传感器、变送器原理', h2: heading, h2Id: 'h-long',
                headingLevel: 'h2', done: false, customStatus: 'todo',
                children: [], customFieldValues: {}, parentTaskId: '',
            };
            t.state.kanbanDocHeadingsByDocId = { [docId]: [{ id: 'h-long', content: heading, rank: 0 }] };
            Object.assign(t.SettingsStore.data, { taskHeadingLevel: 'h2', kanbanBoardMode: 'heading' });
            host.innerHTML = t.__tmBuildTaskDetailInnerHtml(task);
            t.task = task;
            t.host = host;
            const chip = host.querySelector('[data-tm-detail="location-heading"]');
            const text = chip.querySelector('.tm-icon-label > span:last-child');
            const rect = chip.getBoundingClientRect();
            const docRect = host.querySelector('[data-tm-detail="location-doc"]').getBoundingClientRect();
            const jumpRect = host.querySelector('[data-tm-detail="jump"]').getBoundingClientRect();
            return {
                chipHeight: rect.height,
                chipWidth: rect.width,
                headingTop: rect.top,
                headingBottom: rect.bottom,
                doc: { left: docRect.left, right: docRect.right, top: docRect.top, bottom: docRect.bottom },
                jump: { left: jumpRect.left, right: jumpRect.right, top: jumpRect.top, bottom: jumpRect.bottom },
                textClientWidth: text.clientWidth,
                textScrollWidth: text.scrollWidth,
                text: text.textContent,
                textOverflow: getComputedStyle(text).textOverflow,
                whiteSpace: getComputedStyle(text).whiteSpace,
                tooltip: chip.getAttribute('data-tm-floating-tooltip-label'),
            };
        }, longHeading);
        assert.ok(result.chipHeight <= 22, `a long heading chip must stay one line tall: ${result.chipHeight}`);
        assert.ok(result.textScrollWidth > result.textClientWidth,
            'the long heading must be visually truncated instead of wrapping to multiple lines');
        assert.equal(result.textOverflow, 'ellipsis');
        assert.equal(result.whiteSpace, 'nowrap');
        assert.equal(result.text, longHeading, 'truncation must keep the full heading text in the DOM');
        assert.equal(result.tooltip, `${longHeading} · 点击切换标题`,
            'the heading tooltip must expose the full heading before the click action hint');
        assert.ok(Math.abs(result.jump.top - result.doc.top) <= 2
            && result.jump.bottom <= result.doc.bottom + 2,
        'the jump chip must remain on the document-name line');
        assert.ok(result.jump.left >= result.doc.right && result.jump.left - result.doc.right <= 10,
            'the jump chip must sit directly to the right of the document name');
        assert.ok(result.headingTop >= result.doc.bottom,
            'the truncated heading occupies the next line below document name and jump');

        const refreshed = await page.evaluate(() => {
            const t = window.detailLayoutTest;
            const nextHeading = '阶段 3：更换后的长标题用于验证位置同步和截断提示仍然完整';
            const ok = t.__tmSyncTaskDetailLocationInPlace(t.host,
                { ...t.task, h2: nextHeading });
            const chip = t.host.querySelector('[data-tm-detail="location-heading"]');
            const text = chip.querySelector('.tm-icon-label > span:last-child');
            return {
                ok,
                tooltip: chip.getAttribute('data-tm-floating-tooltip-label'),
                text: text.textContent,
                height: chip.getBoundingClientRect().height,
                scrollWidth: text.scrollWidth,
                clientWidth: text.clientWidth,
            };
        });
        assert.equal(refreshed.ok, true);
        assert.equal(refreshed.text, '阶段 3：更换后的长标题用于验证位置同步和截断提示仍然完整');
        assert.equal(refreshed.tooltip, '阶段 3：更换后的长标题用于验证位置同步和截断提示仍然完整 · 点击切换标题',
            'in-place heading updates must keep the full-heading tooltip current');
        assert.ok(refreshed.height <= 22 && refreshed.scrollWidth > refreshed.clientWidth,
            'after a heading update the chip must remain single-line and ellipsized');
        assert.deepEqual(errors, [], 'long heading truncation must not throw browser errors');
        console.log('task detail long heading layout browser test passed');
    } finally {
        await browser.close();
    }
})().catch((error) => { console.error(error); process.exitCode = 1; });
