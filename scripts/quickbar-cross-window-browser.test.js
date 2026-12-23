'use strict';

// Same-origin pages, real storage events and BroadcastChannel. No SiYuan workspace.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const services = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/20-api-and-runtime-services.js'), 'utf8');
const statusRuntime = services.split('    const __tmReadApiPaths =')[0];
const section = (start, end) => {
    const from = services.indexOf('    function ' + start + '(');
    const to = services.indexOf('    ' + end, from);
    assert.ok(from >= 0 && to > from, start);
    return services.slice(from, to);
};
// Use the production queue and attribute dispatchers, without touching the kernel.
const dispatchRuntime = [
    section('__tmBuildAttrPayloadFromPatch', 'async function __tmPersistMetaAndAttrsKernel'),
    section('__tmDispatchQueuedTaskAttrPatch', 'function __tmBuildQueuedBatchMoveItemOp'),
    section('__tmDispatchTaskAttrPatchUpdated', 'function __tmStripTaskRewardListMarker'),
    'function __tmNormalizeTaskAttachmentPaths() { return []; }',
    'const __tmMetaAttrMap = {};',
    'function __tmGetCustomFieldDefMap() { return new Map([["stage", {id: "stage", type: "text"}]]); }',
    'function __tmBuildCustomFieldAttrStorageKey(name) { return "custom-tm-" + name; }',
    'function __tmSerializeCustomFieldValue(field, value) { return String(value); }',
    'function __tmGetTaskMetaAttrKey(field) { return ({priority: "custom-priority", completionTime: "custom-completion-time", remark: "custom-remark", customStatus: "custom-status"})[field]; }',
].join('\n');
// Run the editor's actual priority CSS, host lookup, and bridge. The checkbox
// color is a pseudo-element, not a child of the inline label.
const nativeSection = (file, start, end) => {
    const src = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main', file), 'utf8');
    const from = src.indexOf(start);
    const to = src.indexOf(end, from);
    assert.ok(from >= 0 && to > from, start);
    return src.slice(from, to);
};
const nativeHooks = 'shell/72-shell-entrances-and-native-doc-hooks.js';
const nativeRuntime = [
    '(() => { const __tmNs = {};',
    'function __tmResolveTaskMetaFieldByAttrKey(key) { return key === "custom-priority" ? "priority" : ""; }',
    'function __tmNormalizeTaskMetaAttrKeyName(key) { return key; }',
    nativeSection(nativeHooks, 'function __tmResolveNativeDocEventElement(', 'function __tmFindNativeDocTaskListItem('),
    nativeSection(nativeHooks, 'function __tmFindNativeDocBlockElementsByIds(', 'function __tmReadNativeDocCheckboxTaskSnapshot('),
    nativeSection('10-stores-rules-and-cache.js', 'const __TM_TASK_CHECKBOX_PRIORITY_COLOR_STYLE_ID', '    try { globalThis.__tmApplyTaskCheckboxPriorityColorStyle'),
    nativeSection('shell/81-ai-bridge-runtime.js', '__tmNs.quickbarBridge = {', '    __tmNs.getTaskStatusDisplayByAnyId ='),
    '__tmApplyTaskCheckboxPriorityColorStyle(true);',
    'window["siyuan-plugin-task-horizon"].quickbarBridge.mirrorNativeDocTaskPriorityAttr = __tmNs.quickbarBridge.mirrorNativeDocTaskPriorityAttr;',
    '})();',
].join('\n');
const origin = 'http://quickbar-windows.test/';
const doc = '20261209075959-testdoc';
const other = '20261209075959-notmine';
const task = (documentId, id) => `<div class="protyle" data-id="${documentId}"><div class="protyle-content">
    <div class="protyle-wysiwyg" data-readonly="false"><div class="li" data-node-id="${id}" data-type="NodeListItem" data-subtype="t" data-task=" ">
        <div class="protyle-action protyle-action--task" contenteditable="false"></div>
        <div class="p" data-type="NodeParagraph"><div contenteditable="true">Task</div><div class="protyle-attr" contenteditable="false"></div></div>
    </div></div></div></div>`;
const fixture = `<!doctype html><style>.protyle {width:480px;margin:40px;font:16px/24px sans-serif}.p {position:relative}</style>
    <input id="unrelated">${task(doc, '20261209080000-taskone')}${task(other, '20261209080001-tasktwo')}`;

(async () => {
    const browser = await chromium.launch({ channel: 'chromium', headless: true });
    try {
        const context = await browser.newContext();
        const errors = [];
        await context.route('**/*', async route => {
            const request = route.request();
            if (request.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: fixture });
            const isAttrs = request.url().endsWith('/api/attr/getBlockAttrs');
            if (isAttrs) await new Promise(resolve => setTimeout(resolve, 70));
            return route.fulfill({ json: { code: 0, data: isAttrs ? { 'custom-status': 'blocked' } : {} } });
        });
        const editor = await context.newPage();
        editor.on('pageerror', error => errors.push(error.message));
        const attrReads = [];
        editor.on('request', req => { if (req.url().endsWith('/api/attr/getBlockAttrs')) attrReads.push(req.postDataJSON().id); });
        await editor.addInitScript(statusRuntime);
        await editor.goto(origin);
        await editor.evaluate(docId => {
            localStorage.setItem('tm_enable_quickbar_inline_meta', 'true');
            localStorage.setItem('tm_custom_field_defs', JSON.stringify([{ id: 'stage', type: 'text', name: 'Stage' }]));
            localStorage.setItem('tm_quickbar_inline_fields', '["custom-status"]');
            window.scope = [docId];
            window.reads = 0;
            window.cold = { fields: 0, customScopes: 0 };
            window['siyuan-plugin-task-horizon'] = { aiBridge: {
                async getConfiguredDocIds() {
                    window.reads++;
                    const ids = window.scope;
                    if (window.pauseNext) {
                        window.pauseNext = false;
                        await new Promise(resolve => { window.resumeOld = resolve; });
                    }
                    await new Promise(resolve => setTimeout(resolve, 95));
                    return ids;
                },
            }, quickbarBridge: {
                async getApplicableCustomFieldIdsForDoc() { window.cold.customScopes++; return []; },
                async getTaskCustomPropsByAnyId(id) {
                    window.cold.fields++;
                    return { taskId: id, attrHostId: id, props: { 'custom-status': 'blocked' } };
                },
            } };
        }, doc);
        await editor.addScriptTag({ path: path.join(__dirname, '../quickbar.js') });
        const ready = id => editor.locator(`[data-id="${id}"] .sy-custom-props-inline-host.is-ready`);
        await ready(doc).waitFor({ state: 'visible', timeout: 4000 });
        assert.equal(await ready(doc).locator('[data-inline-attr="custom-status"]').getAttribute('data-inline-value'),
            'blocked', 'first visible label uses the actual field, not a temporary default');
        const plugin = await context.newPage();
        plugin.on('pageerror', error => errors.push(error.message));
        await plugin.addInitScript(statusRuntime);
        await plugin.goto(origin + 'plugin');
        await plugin.bringToFront();
        await plugin.locator('input').focus();
        await editor.waitForTimeout(2700);
        assert.equal(await ready(other).count(), 0);
        const cold = await editor.evaluate(() => window.cold);
        assert.ok(cold.fields <= 1, 'bootstrap retries must not keep loading the same field');
        assert.equal(cold.customScopes, 0, 'built-in fields need no custom-field scope query');
        assert.ok(attrReads.length <= 1 && !attrReads.some(id => id.endsWith('tasktwo')), 'do not prefetch excluded tasks');
        await editor.evaluate(() => {
            // Headless Chromium can report both pages focused at the same time.
            document.hasFocus = () => false;
            window.original = document.querySelector('.sy-custom-props-inline-host.is-ready');
            window.metrics = { inserted: 0, removed: 0, writes: 0 };
            new MutationObserver(records => {
                for (const change of records) {
                    for (const el of change.addedNodes) if (el.matches?.('.sy-custom-props-inline-host')) window.metrics.inserted++;
                    for (const el of change.removedNodes) if (el.matches?.('.sy-custom-props-inline-host')) window.metrics.removed++;
                    if (change.target === window.original) window.metrics.writes++;
                }
            }).observe(document.body, { childList: true, attributes: true, subtree: true });
            window.reads = 0;
        });
        const sync = value => plugin.evaluate(n => localStorage.setItem('tm_doc_groups', JSON.stringify([{ id: 'g', name: String(n) }])), value);
        await sync(1);
        await editor.waitForFunction(() => window.reads > 0, null, { timeout: 4000 });
        await editor.waitForTimeout(300);
        await sync(2);
        await editor.waitForTimeout(2700);
        const stats = await editor.evaluate(() => ({ ...window.metrics, retained: window.original.isConnected }));
        assert.deepEqual(await editor.evaluate(() => window.cold), cold, 'scope sync alone must not reload fields');
        assert.equal(stats.retained, true);
        assert.equal(stats.inserted + stats.removed, 0, 'excluded tasks may not flash while scope is being refreshed');
        assert.equal(stats.writes, 0, 'stable native host must not be rewritten');
        // A single warm refresh must repaint a field that arrives asynchronously.
        await editor.evaluate(() => {
            window.fieldReads = 0;
            window['siyuan-plugin-task-horizon'].quickbarBridge = {
                async getTaskCustomPropsByAnyId(id) {
                    window.fieldReads++;
                    await new Promise(resolve => setTimeout(resolve, 80));
                    return { taskId: id, attrHostId: id, props: { 'custom-priority': 'high' } };
                },
            };
        });
        await plugin.evaluate(() => localStorage.setItem('tm_quickbar_inline_fields', '["custom-status","custom-priority"]'));
        await sync('concurrent group update');
        await ready(doc).locator('[data-inline-attr="custom-priority"][data-inline-value="high"]').waitFor({ state: 'visible', timeout: 4000 });
        assert.ok(await editor.evaluate(() => window.original.isConnected), 'a real change updates the existing host');
        await editor.evaluate(() => {
            window.fieldReads = 0;
            const input = document.getElementById('unrelated');
            input.dispatchEvent(new FocusEvent('focus'));
            input.dispatchEvent(new FocusEvent('focusout'));
        });
        await editor.waitForTimeout(450);
        assert.equal(await editor.evaluate(() => window.fieldReads), 0, 'control focus is not a window wake');
        await editor.evaluate(() => { window.pauseNext = true; window.scope = []; });
        await sync(3);
        await editor.waitForFunction(() => !!window.resumeOld, null, { timeout: 4000 });
        await editor.evaluate(ids => { window.scope = ids; }, [doc, other]);
        await sync(4);
        await ready(other).waitFor({ state: 'visible', timeout: 4000 });
        await editor.evaluate(() => window.resumeOld());
        await editor.waitForTimeout(400);
        assert.equal(await ready(doc).count(), 1);
        assert.equal(await ready(other).count(), 1, 'stale response cannot hide a newly included document');
        // A plugin tab in the foreground; the document has its own task cache.
        const taskId = '20261209080000-taskone';
        const fields = ['custom-status', 'custom-priority', 'custom-completion-time', 'custom-remark', 'customField:stage'];
        await editor.evaluate(() => { window.fieldReads = 0; });
        await plugin.evaluate(({ doc, fields }) => {
            window['siyuan-plugin-task-horizon'] = { aiBridge: { getConfiguredDocIds: async () => [doc] } };
            localStorage.setItem('tm_quickbar_inline_fields', JSON.stringify(fields));
        }, { doc, fields });
        await plugin.addScriptTag({ content: dispatchRuntime });
        await plugin.addScriptTag({ path: path.join(__dirname, '../quickbar.js') });
        const chip = (page, key, value) => page.locator('[data-id="' + doc + '"] [data-inline-attr="' + key + '"]' +
            (value == null ? '' : '[data-inline-value="' + value + '"]'));
        const visible = locator => locator.waitFor({ state: 'visible', timeout: 4000 });
        const publish = (patch, phase = 'commit', id = taskId) => plugin.evaluate(({ patch, phase, id }) => {
            window.__tmDispatchQueuedTaskAttrPatch({ id: 'test', data: { source: 'task-detail', attrTargetId: id } }, phase, id, patch);
        }, { patch, phase, id });
        await editor.addScriptTag({ content: nativeRuntime });
        const checkboxColor = id => editor.locator('[data-id="' + id + '"] .protyle-action--task')
            .evaluate(el => getComputedStyle(el, '::before').backgroundColor);
        await editor.locator('[data-id="' + doc + '"] .li').evaluate(el => el.setAttribute('custom-priority', 'high'));
        assert.equal(await checkboxColor(doc), 'rgb(217, 74, 74)');
        await visible(chip(plugin, 'custom-priority'));
        await editor.waitForFunction(() => window.fieldReads >= 2, null, { timeout: 4000 });
        await visible(ready(other).locator('[data-inline-attr="custom-priority"][data-inline-value="high"]'));
        await editor.waitForFunction(() => {
            const stats = window.__taskHorizonQuickbarInlineStats();
            return !stats.propsInflight && !stats.renderActiveIds && !stats.renderQueue;
        });
        await editor.evaluate(id => {
            window.priorityWrites = 0;
            new MutationObserver(records => { window.priorityWrites += records.length; }).observe(
                document.querySelector('[data-node-id="' + id + '"]'), { attributes: true, attributeFilter: ['custom-priority'] });
            window.remoteEchoes = 0;
            window.addEventListener('tm-task-attr-updated', () => window.remoteEchoes++);
            window.unrelatedWrites = 0;
            new MutationObserver(records => { window.unrelatedWrites += records.length; }).observe(
                document.querySelector('[data-id="20261209075959-notmine"] .sy-custom-props-inline-host.is-ready'), { attributes: true, childList: true, subtree: true });
            window.fieldReads = 0;
        }, taskId);
        await publish({ priority: 'low', completionTime: '2026-12-25', remark: 'December', customStatus: 'in_progress', customFieldValues: { stage: 'Review' } });
        await visible(chip(plugin, 'custom-priority', 'low'));
        await visible(chip(editor, 'custom-priority', 'low'));
        assert.equal(await checkboxColor(doc), 'rgb(43, 106, 160)', 'native checkbox must follow the remote priority chip');
        assert.equal(await checkboxColor(other), 'rgb(154, 160, 166)', 'unrelated checkbox must be unchanged');
        await visible(chip(editor, 'custom-completion-time', '2026-12-25'));
        await visible(chip(editor, 'custom-remark', 'December'));
        await visible(chip(editor, 'custom-status', 'in_progress'));
        await visible(chip(editor, 'custom-tm-stage', 'Review'));
        assert.deepEqual(await editor.evaluate(() => [window.unrelatedWrites, window.fieldReads]), [0, 0], 'no other task changes or group reloads');
        await editor.evaluate(() => {
            // Keep a stale getter in flight and an outdated window-local task.
            window['siyuan-plugin-task-horizon'].quickbarBridge.getTaskCustomPropsByAnyId = async id => {
                if (id.endsWith('taskone')) await new Promise(resolve => { window.finishRead = resolve; });
                return { taskId: id, attrHostId: id, props: { 'custom-priority': 'high', 'custom-remark': 'stale' } };
            };
            window.__taskHorizonQuickbarRefreshInline();
        });
        await editor.waitForFunction(() => !!window.finishRead, null, { timeout: 4000 });
        await editor.evaluate(id => {
            window.__tmRuntimeState = { getTaskById: tid => tid === id ? { id, priority: 'high', remark: 'old' } : null };
            window.__taskHorizonQuickbarToggle(false);
        }, taskId);
        await publish({ priority: 'medium', completionTime: '', remark: '', customFieldValues: { stage: '' } });
        await visible(chip(editor, 'custom-priority', 'medium'));
        assert.equal(await checkboxColor(doc), 'rgb(208, 138, 42)', 'native colors are independent of the floating toolbar');
        await editor.evaluate(() => {
            // Expire the six-second optimistic guard before the old read returns.
            const now = Date.now;
            Date.now = () => now() + 7000;
            window.finishRead();
            document.querySelector('.p [contenteditable="true"]').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        });
        await editor.waitForTimeout(500);
        assert.equal(await chip(editor, 'custom-completion-time').count(), 0);
        assert.equal(await chip(editor, 'custom-remark').count(), 0);
        assert.equal(await chip(editor, 'custom-tm-stage').count(), 0);
        assert.equal(await chip(editor, 'custom-priority', 'medium').count(), 1, 'late read must not undo a newer remote patch');
        await publish({ priority: 'low' }, 'optimistic');
        await publish({ priority: 'medium' }, 'rollback');
        await publish({ priority: 'high' }, 'commit', '20261209080002-ignored');
        await editor.waitForTimeout(500);
        assert.equal(await chip(editor, 'custom-priority', 'medium').count(), 1);
        assert.deepEqual(await editor.evaluate(() => [window.remoteEchoes, window.original.isConnected]), [0, true]);
        assert.equal(await editor.evaluate(() => window.priorityWrites), 2,
            'only the two committed priority changes should recolor the checkbox');
        await editor.evaluate(() => window.__taskHorizonQuickbarToggle(true));
        await editor.evaluate(() => { window.scope = []; });
        await sync(5);
        await ready(doc).waitFor({ state: 'detached', timeout: 4000 });
        await ready(other).waitFor({ state: 'detached', timeout: 4000 });
        // Native checkbox color is its own option, not gated by inline labels.
        await plugin.evaluate(() => localStorage.setItem('tm_enable_quickbar_inline_meta', 'false'));
        await editor.waitForFunction(() => window.__taskHorizonQuickbarInlineStats().observedBlocks === 0, null, { timeout: 4000 });
        await publish({ priority: '' });
        await editor.waitForFunction(id => !document.querySelector('[data-node-id="' + id + '"]').hasAttribute('custom-priority'), taskId, { timeout: 4000 });
        assert.equal(await checkboxColor(doc), 'rgb(154, 160, 166)', 'clearing priority restores the neutral color even without labels');
        assert.equal(await editor.evaluate(() => window.remoteEchoes), 0);
        // A new editor window with a remapped attribute. Exercise the actual floating UI
        // and the same dispatchers as a task command, not private Quickbar functions.
        await editor.reload();
        await editor.bringToFront();
        await editor.evaluate(({ doc, other }) => {
            localStorage.setItem('tm_enable_quickbar_inline_meta', 'true');
            localStorage.setItem('tm_enable_quickbar', 'true');
            localStorage.setItem('tm_task_meta_attr_keys', JSON.stringify({ priority: 'custom-rank' }));
            localStorage.setItem('tm_quickbar_visible_items', JSON.stringify(['custom-status', 'taskCompleteAt', 'custom-priority', 'custom-remark', 'customField:stage']));
            localStorage.setItem('tm_quickbar_inline_fields', JSON.stringify(['subtask-count', 'custom-priority', 'custom-remark', 'customField:stage']));
            document.querySelector('.li').insertAdjacentHTML('beforeend', '<div class="list" data-type="NodeList"><div class="li" data-type="NodeListItem" data-subtype="t" data-task=" " data-node-id="20261209075501-subtask"></div></div>');
            window['siyuan-plugin-task-horizon'] = {
                aiBridge: { getConfiguredDocIds: async () => [doc, other] },
                quickbarBridge: {
                    getApplicableCustomFieldIdsForDoc: async () => ['stage'],
                    async getTaskCustomPropsByAnyId(id) {
                        if (window.holdRead && id.endsWith('taskone')) {
                            window.holdRead = false;
                            await new Promise(resolve => { window.resumeRead = resolve; });
                        }
                        return { taskId: id, attrHostId: id, props: {
                            'custom-rank': 'high', 'custom-remark': 'old', 'custom-tm-stage': 'old',
                        } };
                    },
                },
            };
        }, { doc, other });
        await editor.addScriptTag({ path: path.join(__dirname, '../quickbar.js') });
        const emit = (key, value, phase = 'commit', id = taskId) => editor.evaluate(detail => {
            window.dispatchEvent(new CustomEvent('tm-task-attr-updated', { detail }));
        }, { taskId: id, attrKey: key, value, localMutation: true, phase });
        const float = (key, value) => editor.locator('.sy-custom-props-floatbar [data-attr="' + key + '"]' +
            (value == null ? '' : '[data-value="' + value + '"]'));
        const open = id => editor.locator('[data-id="' + id + '"] .p [contenteditable="true"]').dispatchEvent('click');
        await visible(chip(editor, 'subtask-count', '0/1'));
        await editor.evaluate(taskId => {
            window.__taskHorizonQuickbarToggle(false);
            window.dispatchEvent(new CustomEvent('tm-task-subtask-summary-updated', { detail: { taskId, total: 1, completed: 1 } }));
        }, taskId);
        await visible(chip(editor, 'subtask-count', '1/1'));
        await editor.evaluate(() => window.__taskHorizonQuickbarToggle(true));
        await open(doc);
        await visible(float('custom-priority'));
        await editor.evaluate(() => { window.holdRead = true; window.__taskHorizonQuickbarRefreshInline(); });
        await editor.waitForFunction(() => !!window.resumeRead, null, { timeout: 4000 });
        await emit('custom-rank', 'medium');
        await emit('custom-remark', 'changed');
        await emit('custom-tm-stage', '');
        await visible(chip(editor, 'custom-priority', 'medium'));
        await visible(float('custom-priority', 'medium'));
        await editor.evaluate(() => {
            const now = Date.now;
            Date.now = () => now() + 7000;
            window.resumeRead();
        });
        await editor.waitForTimeout(350);
        assert.equal(await chip(editor, 'custom-remark', 'changed').count(), 1, 'local edits outlive a delayed read');
        assert.equal(await chip(editor, 'custom-tm-stage').count(), 0, 'a cleared custom field stays empty');
        await emit('custom-status', 'done');
        await emit('custom-task-complete-at', '2026-12-21 09:25');
        await visible(float('taskCompleteAt'));
        await emit('custom-status', 'todo');
        assert.equal(await float('taskCompleteAt').count(), 0);
        await emit('custom-status', 'done');
        assert.equal(await float('taskCompleteAt').count(), 0, 'the old time must not return before a new timestamp arrives');
        await publish({ priority: 'low', remark: 'remote' });
        await visible(float('custom-priority', 'low'));
        await visible(chip(editor, 'custom-priority', 'low'));
        await emit('custom-rank', 'high', 'optimistic');
        await emit('custom-rank', 'low', 'rollback');
        await visible(float('custom-priority', 'low'));
        await editor.evaluate(() => { window.__taskHorizonQuickbarToggle(false); });
        await plugin.evaluate(() => localStorage.setItem('tm_enable_quickbar_inline_meta', 'false'));
        await ready(doc).waitFor({ state: 'detached', timeout: 4000 });
        await editor.evaluate(() => {
            window.__taskHorizonQuickbarToggle(true);
            window.resumeRead = null;
            window.holdRead = true;
        });
        await open(doc);
        await editor.waitForFunction(() => !!window.resumeRead, null, { timeout: 4000 });
        await editor.waitForTimeout(100);
        await open(other);
        await visible(float('custom-priority', 'high'));
        await emit('custom-rank', 'low', 'commit', '20261209080001-tasktwo');
        await editor.evaluate(() => window.resumeRead());
        await editor.waitForTimeout(300);
        assert.equal(await float('custom-priority', 'low').count(), 1, 'an older task cannot overwrite the open toolbar');
        await publish({ priority: 'medium' }, 'commit', '20261209080001-tasktwo');
        await visible(float('custom-priority', 'medium'));
        // A query result can be mounted twice, but its fields still belong to one source task.
        await editor.reload();
        await editor.evaluate(({ doc, taskId }) => {
            localStorage.setItem('tm_enable_quickbar_inline_meta', 'true');
            localStorage.setItem('tm_quickbar_inline_fields', JSON.stringify(['custom-priority', 'custom-remark']));
            document.querySelector('.protyle-wysiwyg').setAttribute('data-type', 'NodeBlockQueryEmbed');
            window.embedReads = 0;
            window['siyuan-plugin-task-horizon'] = {
                aiBridge: { getConfiguredDocIds: async () => [doc] },
                quickbarBridge: {
                    async getTaskCustomPropsByAnyId(id, { includeContext }) {
                        if (id !== taskId) return null;
                        window.embedReads++;
                        if (includeContext && window.holdEmbed) {
                            window.holdEmbed = false;
                            await new Promise(resolve => { window.finishEmbed = resolve; });
                        }
                        return { taskId: id, sourceDocId: doc, attrContext: { primaryHostId: id },
                            props: { 'custom-rank': 'high', 'custom-remark': 'old' } };
                    },
                },
            };
        }, { doc, taskId });
        await editor.addScriptTag({ path: path.join(__dirname, '../quickbar.js') });
        await visible(chip(editor, 'custom-priority', 'high'));
        await editor.waitForTimeout(2600);
        await editor.evaluate(() => {
            window.embedReads = 0;
            window.holdEmbed = true;
            window.__taskHorizonQuickbarRefreshInline();
        });
        await editor.waitForFunction(() => !!window.finishEmbed, null, { timeout: 4000 });
        await emit('custom-rank', 'medium');
        await emit('custom-remark', '');
        await editor.evaluate(() => {
            const now = Date.now;
            Date.now = () => now() + 7000;
            window.finishEmbed();
        });
        await visible(chip(editor, 'custom-priority', 'medium'));
        await editor.waitForTimeout(350);
        assert.equal(await chip(editor, 'custom-remark').count(), 0, 'late embedded reads must not restore cleared fields');
        assert.equal(await editor.evaluate(() => window.embedReads), 1, 'one context read is enough for a forced refresh');
        assert.deepEqual(errors, []);
        console.log('Quickbar cross-window regression passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
