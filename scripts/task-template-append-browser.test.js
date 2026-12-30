'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const { setup } = require('./quick-add-more-menu-browser.test');
const root = path.join(__dirname, '..');
const source = name => fs.readFileSync(path.join(root, 'src/task-horizon/main', name), 'utf8');
const menu = source('30-dialogs-and-ui-foundation.js');
const quickAdd = source('task-runtime/53b-task-create-and-quick-add-runtime.js');
const slice = (text, start, end) => {
    const from = text.indexOf(start), to = text.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, start);
    return text.slice(from, to);
};
const production = [
    slice(menu, '    let __tmTaskDetailMoreMenuEl =', '    // 显示规则管理器'),
    slice(menu, '    function __tmUnbindOutsideCloseHandler(', '    function __tmGetDocPinnedIdsForGroup('),
    slice(quickAdd, '    window.tmCreateSubtask =', '    window.tmCreateSiblingTask ='),
].join('\n');

async function runCase(browser, mobile) {
    const page = await browser.newPage({ viewport: { width: mobile ? 320 : 1000, height: mobile ? 640 : 740 },
        isMobile: mobile, hasTouch: mobile });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await setup(page, mobile ? 'dark' : 'light');
    await page.addScriptTag({ content: production });
    await page.evaluate(() => {
        tmQuickAddClose();
        const parent = { id: 'existing', content: '离线搜索', docId: 'doc-a', children: [{ id: 'old', content: '已经存在' }] };
        window.__tmTaskBoundary = { getTask: id => id === parent.id && parent };
        window.__tmResolveOptimisticTaskForLocalUse = id => ({ id, task: __tmTaskBoundary.getTask(id) });
        window.__tmEnsureEditableTaskLike = () => true;
        window.__tmGetTaskBackgroundColor = () => '';
        window.__tmRenderContextMenuLabel = (_, text) => '<span>' + esc(text) + '</span>';
        for (const key of ['__tmShouldShowCompletedSubtasksForTask', '__tmIsRecurringInstanceTask', '__tmIsTaskDoneEffective',
            '__tmIsAiFeatureEnabled', '__tmIsCollectedOtherBlockTask']) window[key] = () => false;
        SettingsStore.data.taskTemplateLibrary = __tmTaskTemplateLibrary();
        SettingsStore.data.taskTemplateLibrary.items.push({ id: 'leaf', name: '单项模板', nodes: [{ id: 'x', title: '独立任务' }] },
            { id: 'chain', name: '两层子任务', nodes: [{ id: 'a', title: '父', children: [
                { id: 'b', title: '子', children: [{ id: 'c', title: '孙' }] },
            ] }] });
        let seq = 0;
        window.Lute = { NewNodeID: () => '20261230120000-' + String(++seq).padStart(7, '0') };
        window.__tmRequireTaskMutation = kind => async (parentId, title, opts) => {
            if (title === window.failOnce) { window.failOnce = null; throw Error('interrupted'); }
            writes.push({ kind, parentId, title, id: opts.requestedTaskId });
            return opts.requestedTaskId;
        };
        window.__tmProjectVisibleTaskDetailSubtasks = (ids, opts) => { window.projected = [ids, opts.expand]; };
        const trigger = document.createElement('button');
        trigger.dataset.tmDetail = 'more';
        trigger.style.cssText = 'position:fixed;top:15px;right:16px';
        trigger.textContent = '···';
        trigger.onclick = () => __tmOpenTaskDetailMoreMenu(trigger, parent.id);
        document.body.appendChild(trigger);
        __tmSaveQuickAddDraft('保留输入', { scope: 'subtask:existing' });
        const release = __tmTaskTemplateLibrary().items[0];
        __tmSaveQuickAddDraft('', { scope: 'subtask:existing:template:builtin-release',
            template: { templateId: release.id, name: release.name, nodes: release.nodes, revision: 1, topic: '普通草稿' } });
    });
    const click = target => mobile ? target.tap() : target.click();
    const open = async () => {
        await click(page.locator('[data-tm-detail="more"]'));
        assert.deepEqual(errors, []);
        const trigger = page.getByRole('button', { name: '从模板添加子任务', exact: true });
        if (mobile) await trigger.tap();
        else await trigger.hover();
    };
    const choose = id => click(page.locator('[data-template-use="' + id + '"]:visible'));
    const submit = page.locator('#tmQuickAddSubmitBtn');
    const capture = async name => {
        const dir = path.join(root, 'output/playwright');
        fs.mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: path.join(dir, 'template-append-' + name + (mobile ? '-mobile' : '') + '.png') });
    };
    await open();
    if (mobile) {
        await click(page.locator('[data-template-back]'));
        await click(page.getByRole('button', { name: '从模板添加子任务', exact: true }));
    }
    await page.locator('[data-template-use="builtin-release"]').waitFor();
    await capture('menu');
    const picker = page.locator('.tm-task-template-picker');
    const bounds = await picker.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width, JSON.stringify(bounds));
    assert.equal(await picker.locator('input[type="search"]').count(), 0, 'task detail template picker does not show search');
    assert.match(await picker.locator('[data-template-use="builtin-release"]').getAttribute('class'), /tm-multi-bulkbar__menu-item/);
    const beforeHover = await picker.locator('[data-template-use="builtin-release"]').evaluate(el => getComputedStyle(el).backgroundColor);
    await picker.locator('[data-template-use="builtin-release"]').hover();
    const afterHover = await picker.locator('[data-template-use="builtin-release"]').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.notEqual(afterHover, beforeHover, 'template rows have a visible hover background');
    assert.equal(await picker.locator('[data-template-use="leaf"]').isDisabled(), true);
    assert.equal(await picker.locator('[data-template-use="builtin-release"] small').textContent(), '7');
    assert.equal(await picker.locator('[data-template-use]').count(), 5);
    await choose('builtin-release');
    await submit.waitFor();
    await page.waitForFunction(() => !state.quickAdd?.initializing);
    await capture('preview');
    assert.equal(await page.locator('.tm-task-template-target').textContent(), '添加到「离线搜索」');
    assert.equal(await page.locator('[data-template-topic], [data-template-plain], .tm-quick-add-doc-field').count(), 0);
    assert.equal(await page.locator('.tm-task-template-row').count(), 7);
    assert.match(await submit.textContent(), /7/);
    await click(page.locator('[data-template-include="delivery"] + label'));
    assert.match(await submit.textContent(), /4/);
    await click(page.locator('[data-template-change]'));
    await choose('builtin-weekly');
    assert.equal(await page.locator('.tm-task-template-row').count(), 7);
    await page.locator('[data-template-topic]').fill('五月');
    assert.match(await page.locator('.tm-task-template-row').first().textContent(), /五月复盘/);
    await click(page.locator('[data-template-change]'));
    await choose('chain');
    assert.match(await submit.textContent(), /2/);
    await click(page.locator('#tmQuickAddCloseBtn'));
    assert.equal(await page.evaluate(() => writes.length), 0);
    await open();
    await choose('chain');
    assert.match(await submit.textContent(), /2/, 'restored drafts must not lose a second level');
    await click(page.locator('[data-template-change]'));
    await choose('builtin-release');
    assert.match(await submit.textContent(), /4/);
    await page.evaluate(() => { window.failOnce = '实现核心流程'; });
    await click(submit);
    await page.waitForFunction(() => notices.some(value => value.includes('interrupted')));
    assert.equal(await page.evaluate(() => writes.length), 2);
    await open();
    await choose('builtin-release');
    assert.ok(await page.locator('[data-template-change]').isDisabled());
    assert.equal(await submit.textContent(), '继续添加 2 项');
    await click(submit);
    await page.waitForFunction(() => window.projected);
    const result = await page.evaluate(() => ({
        writes, projected, plain: __tmGetQuickAddDraft('subtask:existing').value,
        full: __tmGetQuickAddDraft('subtask:existing:template:builtin-release').template.topic,
        append: __tmGetQuickAddDraft('appendSubtasks:existing:template:builtin-release'),
    }));
    assert.deepEqual(result.projected, [['existing'], true]);
    assert.deepEqual(result.writes.map(row => row.title), ['梳理需求与范围', '完成开发与自测', '实现核心流程', '检查边界与异常']);
    assert.ok(result.writes.every(row => row.kind === 'createSubtask'));
    assert.deepEqual(result.writes.map(row => row.parentId), ['existing', 'existing', result.writes[1].id, result.writes[1].id]);
    assert.equal(result.plain, '保留输入');
    assert.equal(result.full, '普通草稿');
    assert.equal(result.append, null);
    await page.evaluate(() => tmCreateSubtask('existing'));
    assert.equal(await page.locator('#tmQuickAddInput').inputValue(), '保留输入');
    await page.evaluate(() => tmQuickAddUseTemplate('builtin-release'));
    assert.equal(await page.locator('.tm-task-template-row').count(), 8, 'ordinary new subtask keeps the outer task');
    assert.equal(await page.locator('[data-template-topic]').inputValue(), '普通草稿');
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS detail template append, change, draft isolation and partial retry', mobile ? 'mobile' : 'desktop');
}

(async () => {
    const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined,
        ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    try {
        await runCase(browser, false);
        await runCase(browser, true);
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
