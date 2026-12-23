'use strict';

// Production modal, time hub, styles, translations and Escape stack; no SiYuan workspace required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const main = file => read(`src/task-horizon/main/${file}`);
const detail = main('task-runtime/52-task-detail-runtime.js');
const dialogs = main('30-dialogs-and-ui-foundation.js');
const services = main('20-api-and-runtime-services.js');
const slice = (src, start, end) => {
    const a = src.indexOf(start), b = src.indexOf(end, a);
    assert.ok(a >= 0 && b > a, start);
    return src.slice(a, b);
};
const fn = (src, name) => slice(src, `    function ${name}(`, '\n    }') + '\n    }';
const production = [
    slice(main('10-stores-rules-and-cache.js'), '    const Storage = {', '    function __tmNormalizeKanbanLaneColorStrength('),
    slice(services, '    const __tmModalStack = [];', '    function __tmGetTodayDateKey('),
    slice(services, '    const __tmGetRuntimeClientKind =', '    const __tmIsNativeMobileRuntimeClient ='),
    fn(services, 'esc'),
    slice(dialogs, '    function __tmNormalizeLucideIconName(', '    function __tmLucideIconSvg('),
    fn(dialogs, '__tmLucideIconSvg'),
    fn(main('10-stores-rules-and-cache.js'), '__tmIsCustomDateValue'),
    fn(main('task-runtime/50-task-model-and-repeat-utils.js'), '__tmNormalizeDateOnly'),
    ...['__tmTaskDetailTimeHubIcon', '__tmTaskTimeHubShortcutDate', '__tmRenderTaskTimeHubQuickDatesHtml',
        '__tmGetTaskTimeHubCalendarFirstDay', '__tmGetTaskTimeHubWeekdayLabels', '__tmGetTaskTimeHubMonthGridStart',
        '__tmGetStableTaskTimeHubAnchorRect', '__tmGetTaskTimeHubViewport', '__tmPositionTaskTimeHubPopover',
        '__tmShouldDismissTaskTimeHubEditor', '__tmFormatTaskDetailShortDate'].map(name => fn(detail, name)),
    slice(detail, '    let __tmStandaloneTaskTimeHub =', '    function __tmBuildTaskDetailWhiteboardOutlineChipHtml('),
    main('settings/63-summary-runtime.js'),
].join('\n');

async function exercise(browser) {
    const page = await browser.newPage({ viewport: { width: 1222, height: 825 }, timezoneId: 'Asia/Shanghai' });
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.error(error); });
    page.on('console', msg => { if (msg.type() === 'error' && !msg.text().includes('simulated scope failure')) errors.push(msg.text()); });
    await page.clock.setFixedTime(new Date('2026-12-18T08:00:00Z'));
    // Give the production Storage adapter a real, isolated origin without a web server.
    await page.route('https://summary.test/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
    await page.goto('https://summary.test/');
    await page.addStyleTag({ content: 'body{margin:0;font-family:system-ui,sans-serif}' + read('task-horizon.css') });
    await page.addStyleTag({ content: `
        #toolbar { display:flex; align-items:center; height:42px; background:#eff1f4; color:#333; padding-left:14px; }
        #windowControls { margin-left:auto; height:100%; }
        #closeWindow { border:0; width:48px; height:100%; font:inherit; background:transparent; }
        .tm-summary-box details > summary { list-style:disclosure-closed !important; }
        .tm-summary-box details > summary::marker { content:'▶' !important; }
        .tm-summary-box details > summary::before { content:'▶' !important; display:inline !important; }
        .tm-summary-box details[open] > summary::before { content:'▼' !important; }
    ` });
    await page.evaluate(() => {
        document.body.innerHTML = `<div id="toolbar">SiYuan<div id="windowControls"><button id="closeWindow">✕</button></div></div>`;
        document.querySelector('#closeWindow').onclick = () => { window.windowCloseClicked = true; };
    });
    await page.addScriptTag({ content: production });
    await page.evaluate(async () => {
        window.state = {};
        window.SettingsStore = { loaded: true, async save() {}, data: { docGroups: [{ id: 'work', name: '工作' }], calendarFirstDay: 1 } };
        localStorage.setItem('tm_summary_filter', JSON.stringify({
            groupIds: ['work'], groupBy: 'date', statusIds: ['__done__'], fields: { schedules: false },
        }));
        window.__taskHorizonRuntimeClientKind = 'desktop-browser';
        window.__tmIsMobileDevice = () => !!state.modal?.classList.contains('tm-modal--dock') || __tmIsRuntimeMobileClient();
        window.__tmResolveDocGroupName = g => g.name;
        window.__tmResolveTaskStatusId = t => t.done ? '已完成' : '未完成';
        window.__tmResolveTaskMarker = t => t.done ? 'x' : ' ';
        window.__tmIsTaskActive = t => !t.done;
        window.__tmIsTaskDoneEffective = t => t.done;
        window.__tmParseTimeToTs = Date.parse;
        window.__tmEscAttr = esc;
        window.__tmRenderLucideIcon = (name, className, size) => __tmLucideIconSvg(name, { className, size });
        window.hint = (message, type) => { if (type === 'error') throw Error(message); };
        window.__tmGetCustomFieldDefs = () => [
            ...['联系人', '开发', '标签'].map((name, i) => ({ id: 'field' + i, name, type: 'multi', options: [{ id: 'a', name: '选项 A' }] })),
            { id: 'milestone', name: '里程碑', type: 'date' }, { id: 'accept', name: '验收日期', type: 'date' },
        ];
        const day = n => n ? `2026-12-${n}` : '';
        const rows = [
            ['完成测试数据核对', 14, 16, 18], ['更新项目甘特图', 14, 18, 21], ['整理研发记录', 16, 18, 20],
            ['核对设备材料清单', 16, 21, 25], ['检查监控告警设置', 16, 17, 18], ['测试环境部署', 16],
            ['审阅交付文档', 18, 22, 24], ['确认下周交付计划', 18], ['待办 <img src=x>', 17],
        ].map(([content, when, milestone, accept], i) => ({
            id: `task${i}`, docId: 'doc', content, done: i < 8, completionTime: day(when), taskCompleteAt: day(when) + 'T10:00:00',
            customFieldValues: { milestone: day(milestone), accept: day(accept) },
        }));
        window.__tmSummaryBuildDocNameMapByGroups = async () => ({ doc: '项目管理' });
        window.__tmSummaryBuildGroupScope = async () => ({ allDocIds: ['doc'], groupDocIdsMap: { work: ['doc'] }, docGroupIdsMap: { doc: ['work'] } });
        window.summaryRevision = 1;
        window.__tmCaptureTaskReadToken = () => window.summaryRevision;
        window.__tmIsTaskReadTokenCurrent = token => token === window.summaryRevision;
        window.__tmSummaryLoadTasksByDocs = async () => rows;
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
        await tmShowSummaryModal();
    });
    const shot = name => process.env.SUMMARY_SHOTS ? page.screenshot({ path: path.join(process.env.SUMMARY_SHOTS, `plugin-${name}.png`) }) : null;
    const click = selector => page.locator(selector).click();
    const action = name => click(`[data-tm-summary-action="${name}"]`);
    const date = n => `[data-tm-time-hub-date="2026-12-${n}"]`;
    const custom = id => click(`[data-tm-summary-date-filter="${id}"] button`);
    const apply = () => click('.tm-summary-dates [data-apply]');
    const esc = () => page.keyboard.press('Escape');
    const count = async n => assert.equal(await page.locator('.tm-summary-reading .tm-summary-task').count(), n);
    const saved = async () => {
        const [cache, settings] = await page.evaluate(() => [JSON.parse(localStorage.getItem('tm_summary_filter')), SettingsStore.data.summaryFilter]);
        assert.deepEqual(settings, cache, 'the pending settings snapshot must match the local cache');
        return cache;
    };
    const mainDates = () => page.locator('.tm-summary-range').first().click();
    const box = page.locator('.tm-summary-box');
    const checkDesktop = async (maximized, top) => {
        const frame = await box.boundingBox();
        const { width, height } = page.viewportSize();
        if (maximized) assert.deepEqual(frame, { x: 0, y: top, width, height: height - top });
        else assert.ok(frame.x >= 12 && frame.y >= top + 12 && frame.width <= width - 24 && frame.height <= height - top - 24);
        assert.ok(await page.evaluate(top => {
            const root = document.querySelector('.tm-summary-modal');
            const close = root.querySelector('[data-tm-summary-action="close"]');
            const rect = close.getBoundingClientRect();
            return root.parentElement === document.body && !root.classList.contains('tm-modal--mobile') &&
                root.getBoundingClientRect().top === top && rect.top >= top &&
                close.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)) &&
                document.querySelector('#closeWindow').contains(document.elementFromPoint(innerWidth - 24, 20));
        }, top));
    };
    const checkDateCards = async () => {
        const cards = page.locator('.tm-summary-dates [data-tm-time-hub-date-card]');
        await cards.first().waitFor();
        assert.equal(await cards.count(), 2);
        assert.ok(await cards.evaluateAll(els => els.every(el => {
            const hub = getComputedStyle(el.closest('.tm-task-time-hub-popover'));
            const style = getComputedStyle(el);
            return hub.overflow === 'visible' && hub.borderRadius === '0px' &&
                parseFloat(style.borderRadius) > 0 && style.borderWidth === '1px' && style.borderStyle === 'solid' &&
                style.backgroundColor !== style.borderColor;
        })), 'only the cards, not their shared wrapper, should have rounded edges');
    };
    const checkArrows = async () => {
        const triggers = page.locator('.tm-summary-box details > summary');
        assert.ok(await triggers.count() >= 9);
        assert.ok(await triggers.evaluateAll(els => els.every(el => getComputedStyle(el).listStyleType === 'none' &&
            getComputedStyle(el, '::before').content === 'none' && getComputedStyle(el, '::marker').content === 'none' &&
            el.querySelector(':scope > svg:last-child, :scope > span:last-child > svg') && el.lastElementChild.getBoundingClientRect().width > 0)));
    };
    assert.equal((await box.boundingBox()).height, 636);
    await checkDesktop(false, 42);
    await checkArrows();
    await click('.tm-summary-custom > summary');
    assert.equal(await page.locator('[data-tm-summary-date-filter="accept"]').isVisible(), false);
    await click('.tm-summary-custom > summary');
    await click('[data-tm-summary-group-trigger]');
    await checkArrows();
    const groupMenu = page.locator('[data-tm-summary-group-menu]');
    const groupTrigger = await page.locator('[data-tm-summary-group-trigger]').boundingBox();
    await page.waitForFunction(() => document.querySelector('[data-tm-summary-group-menu]').style.top);
    assert.equal((await groupMenu.boundingBox()).y, groupTrigger.y + groupTrigger.height + 5);
    await esc();
    await action('maximize');
    await checkDesktop(true, 42);
    await page.evaluate(() => document.querySelector('#toolbar').style.height = '52px');
    await page.waitForFunction(() => document.querySelector('.tm-summary-box').getBoundingClientRect().top === 52);
    await checkDesktop(true, 52);
    await click('#closeWindow');
    assert.equal(await page.evaluate(() => window.windowCloseClicked), true);
    await shot('maximized');
    await action('maximize');
    await shot('main');
    await count(8);
    await mainDates();
    await checkDateCards();
    await shot('time');
    assert.equal(await page.locator('.tm-summary-presets button').count(), 6);
    await click('[data-preset="last_week"]');
    await esc();
    await count(8);
    assert.equal(await page.locator('.tm-task-time-hub-popover').count(), 0);
    await custom('milestone');
    await click('[data-empty]');
    await apply();
    await count(2);
    await custom('milestone');
    await click('.tm-summary-dates [data-clear]');
    await page.locator(date(16)).dragTo(page.locator(date(20)));
    await click('[data-empty]');
    await checkDateCards();
    await shot('range');
    await apply();
    await count(6);
    await custom('accept');
    await click('[data-tm-time-hub-date-card="completionTime"]');
    await click(date(18));
    await apply();
    await count(2);
    await shot('two-dates');
    assert.ok(await page.locator('[data-tm-summary-date-filter="milestone"] button > span').evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.deepEqual((await saved()).customFieldFilters.accept, { from: '', to: '2026-12-18', includeEmpty: false });
    await page.locator('[data-tm-summary="doc"]').selectOption('doc');
    await click('.tm-summary-fields summary');
    await page.locator('[data-tm-summary="fieldDueDate"]').check();
    await page.locator('[data-tm-summary-custom-field-display][value="milestone"]').check();
    await esc();
    await page.waitForFunction(() => !document.querySelector('.tm-summary-preview').readOnly);
    const previous = await saved();
    await action('close');
    // Options can be temporarily absent while the host is loading. Opening and refreshing
    // the summary in that state must not erase saved filters or field selections.
    await page.evaluate(async () => {
        const defs = window.__tmGetCustomFieldDefs;
        window.__tmGetCustomFieldDefs = () => [];
        await tmShowSummaryModal();
        window.__tmGetCustomFieldDefs = defs;
    });
    await action('refresh');
    await page.waitForFunction(() => !document.querySelector('.tm-summary-preview').readOnly);
    assert.deepEqual(await saved(), previous);
    await action('close');
    await page.evaluate(() => tmShowSummaryModal());
    await count(2);
    assert.ok(await page.locator('[data-tm-summary-custom-field-display][value="milestone"]').isChecked());
    assert.equal(await page.locator('[data-tm-summary="doc"]').inputValue(), 'doc');
    assert.ok(await page.locator('[data-tm-summary="fieldDueDate"]').isChecked());
    assert.deepEqual(previous.fields.customFieldIds, ['milestone']);
    assert.deepEqual(await saved(), previous);

    // Hold the preview read open across close/reopen, then finish it after a newer choice.
    await page.evaluate(() => {
        window.summaryRevision++;
        const load = window.__tmSummaryLoadTasksByDocs;
        window.__tmSummaryLoadTasksByDocs = (...args) => {
            window.__tmSummaryLoadTasksByDocs = load;
            return new Promise(resolve => { window.finishSlowRead = () => resolve(load(...args)); });
        };
    });
    await click('.tm-summary-grouping summary');
    await click('button[value="priority"]');
    await page.waitForFunction(() => !!window.finishSlowRead && document.querySelector('.tm-summary-preview').readOnly);
    await action('close');
    await page.evaluate(() => tmShowSummaryModal());
    assert.equal(await page.locator('[data-tm-summary="groupBy"]').inputValue(), 'priority', 'closing during a slow preview must keep the last selection');
    assert.deepEqual(await saved(), { ...previous, groupBy: 'priority' });
    await click('.tm-summary-grouping summary');
    await shot('grouping');
    await click('button[value="report"]');
    await page.evaluate(() => window.finishSlowRead());
    assert.equal((await saved()).groupBy, 'report');
    assert.equal(await page.locator('.tm-summary-title').textContent(), '本周周报');
    await mainDates();
    await click('[data-preset="today"]');
    await apply();
    assert.equal(await page.locator('.tm-summary-title').textContent(), '今日日报');
    assert.equal(await page.locator('.tm-summary-heading').count(), 3);
    await action('reset');
    await shot('report');
    assert.equal(await page.locator('.tm-summary-reading img').count(), 0);
    await action('edit');
    const editor = page.locator('textarea.tm-summary-preview');
    const edit = (await editor.inputValue()) + '\n# 手动修改 <img src=x>';
    await editor.fill(edit);
    await action('read');
    assert.equal(await page.locator('.tm-summary-reading img').count(), 0);
    await click('.tm-summary-fields summary');
    await click('[data-tm-summary="fieldRemark"]');
    await click('.tm-summary-confirm [value="cancel"]');
    await page.waitForFunction(() => !document.querySelector('[data-tm-summary="fieldRemark"]').checked);
    assert.equal((await saved()).fields.remark, false, 'canceling regeneration keeps the previous field selection');
    await action('copy');
    assert.equal(await page.evaluate(() => window.copied), edit);
    const download = page.waitForEvent('download');
    await action('export');
    const file = await download;
    assert.equal(file.suggestedFilename(), 'this-week-report-2026-12-18.md');
    assert.equal(fs.readFileSync(await file.path(), 'utf8').replace(/\r\n/g, '\n'), edit);
    await action('refresh');
    await click('.tm-summary-confirm [value="apply"]');
    await page.waitForFunction(() => !document.querySelector('.tm-summary-preview').value.includes('手动修改'));
    await page.evaluate(async () => {
        SettingsStore.data.summaryFilter = null;
        localStorage.setItem('tm_summary_filter', JSON.stringify({
            preset: 'this_week_report', statusIds: ['__done__'], fields: { schedules: false },
        }));
        await tmShowSummaryModal();
    });
    assert.equal(await page.locator('.tm-summary-title').textContent(), '本周周报');
    await action('all-statuses');
    assert.deepEqual((await saved()).statusIds, ['__all__']);
    await page.evaluate(() => document.documentElement.dataset.themeMode = 'dark');
    await shot('dark');
    await page.setViewportSize({ width: 710, height: 492 });
    await checkDesktop(false, 52);
    await shot('narrow');
    await click('.tm-summary-header [data-tm-summary-action="drawer"]');
    await mainDates();
    const datesBox = await page.locator('.tm-summary-dates').boundingBox();
    assert.ok(datesBox.y >= 60 && datesBox.y + datesBox.height <= 484);
    await shot('narrow-date');
    await esc();
    await esc();
    await action('maximize');
    await checkDesktop(true, 52);
    await action('close');
    assert.equal(await box.count(), 0);
    await page.evaluate(async () => {
        const dock = document.createElement('div');
        dock.className = 'tm-modal tm-modal--dock tm-modal--mobile';
        dock.style.width = '264px';
        state.modal = document.body.appendChild(dock);
        await tmShowSummaryModal();
    });
    await checkDesktop(false, 52);
    assert.ok((await box.boundingBox()).width > 264);
    assert.equal(await page.locator('[data-tm-summary="groupBy"]').inputValue(), 'report');
    assert.ok(await page.locator('[data-tm-summary-option-group="status"][value="__all__"]').isChecked());
    await page.setViewportSize({ width: 1222, height: 825 });
    await checkDesktop(false, 52);
    assert.equal((await box.boundingBox()).width, 1024);
    await action('close');
    await page.setViewportSize({ width: 360, height: 724 });
    await page.evaluate(async () => {
        state.modal.remove();
        state.modal = null;
        document.querySelector('#toolbar').remove();
        window.__taskHorizonRuntimeClientKind = 'mobile-app';
        await tmShowSummaryModal();
    });
    assert.deepEqual(await box.boundingBox(), { x: 0, y: 0, width: 360, height: 724 });
    assert.equal(await page.locator('[data-tm-summary-action="maximize"]').isVisible(), false);
    await shot('mobile');
    assert.ok(await box.evaluate(el => el.scrollWidth <= el.clientWidth));
    await click('.tm-summary-header [data-tm-summary-action="drawer"]');
    await shot('drawer');
    await custom('accept');
    await checkDateCards();
    await shot('mobile-date');
    await esc();
    await esc();
    assert.equal(await page.locator('.tm-summary-toolbar').isVisible(), false);
    await esc();
    assert.equal(await page.locator('.tm-summary-modal').count(), 0);
    await page.evaluate(async messages => {
        const bridge = window.__taskHorizonHostBridge;
        bridge.i18n = bridge.i18nRuntime.createI18n(messages, { locale: 'en' });
        window.__tmT = bridge.i18n.t;
        window.__tmGetCustomFieldDefs = () => Array.from({ length: 35 }, (_, i) => ({ id: `date${i}`, name: `Milestone ${i}`, type: 'date' }));
        const scope = window.__tmSummaryBuildGroupScope;
        window.__tmSummaryBuildGroupScope = async () => { throw Error('simulated scope failure'); };
        await tmShowSummaryModal();
        window.__tmSummaryBuildGroupScope = scope;
    }, require('../i18n/en.json'));
    assert.ok(await page.locator('[data-tm-summary-action="copy"]').isDisabled());
    await action('refresh');
    await page.waitForSelector('.tm-summary-heading');
    await shot('en-mobile');
    await click('.tm-summary-fields summary');
    const fields = page.locator('.tm-summary-fields .tm-summary-group-menu');
    assert.ok(await fields.evaluate(el => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth));
    await page.locator('[data-tm-summary-custom-field-display]').last().check();
    assert.deepEqual((await saved()).fields.customFieldIds, ['date34']);
    await esc();
    await page.setViewportSize({ width: 830, height: 630 });
    await page.evaluate(async () => {
        window.__taskHorizonRuntimeClientKind = 'desktop-browser';
        document.body.classList.add('body--toolbar-hide');
        await tmShowSummaryModal();
    });
    assert.equal((await page.locator('.tm-summary-modal').boundingBox()).y, 42);
    await shot('en-desktop');
    assert.ok((await page.locator('.tm-summary-heading').allTextContents()).some(text => text.endsWith('1 item')));
    for (const selector of ['.tm-summary-tools', '.tm-summary-footer']) {
        assert.ok(await page.locator(selector).evaluate(el => el.scrollWidth <= el.clientWidth), selector);
    }
    await custom('date34');
    await click('[data-empty]');
    await apply();
    assert.equal((await saved()).customFieldFilters.date34.includeEmpty, true);
    await mainDates();
    await page.evaluate(() => __tmCloseSummaryModal());
    assert.equal(await page.locator('.tm-task-time-hub-popover').count(), 0);
    assert.deepEqual(errors, []);
}

require('node:test')('summary preserves filters across async previews and reopens, uses the draft time hub and protects edited Markdown', async () => {
    const browser = await chromium.launch({ headless: true });
    try { await exercise(browser); } finally { await browser.close(); }
});
