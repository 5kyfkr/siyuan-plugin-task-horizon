'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./i18n-browser-fixture');
const manifest = require('../src/task-horizon/manifest.main.json');

const root = path.resolve(__dirname, '..');
const source = manifest.scripts.map(file => fs.readFileSync(path.join(root, 'src/task-horizon', file), 'utf8')).join('\n');
const startup = source.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
const runtime = source.slice(0, startup) + `
    window.detailTest = { API, cache: __tmCacheTaskInState, read: __tmGetTaskDetailTaskById, reload: reloadDocTasksProtected, state, SettingsStore };
    detailTest.mockDateStorage = (id, delayFirst = '') => {
        const task = structuredClone(detailTest.read(id));
        if (!delayFirst) __tmGetCalendarFlatTaskByIdSync = () => task;
        __tmResolveTaskForRepeat = __tmResolveTaskForTimeHub = async () => structuredClone(task);
        const commit = async (taskId, patch) => {
            Object.assign(task, structuredClone(patch));
            detailTest.applied = task;
            return { patch, changed: true };
        };
        if (!delayFirst) {
            __tmApplyTaskMetaPatchWithUndo = commit;
            return;
        }
        // Exercise both sides of the real task queue. Hold the first request until all clicks have rendered.
        const holdFirst = () => new Promise(done => { detailTest.release = done; });
        const resolve = __tmResolveTaskMutationContext;
        __tmResolveTaskMutationContext = async taskId => {
            if (delayFirst === 'identity' && !detailTest.release) await holdFirst();
            return resolve(taskId);
        };
        detailTest.waitForWrites = __tmWaitForTaskWrites;
        __tmExecuteTaskCommandGateway = async command => {
            if (delayFirst === 'save' && !detailTest.release) await holdFirst();
            await commit(command.taskID, command.patch);
            return { task: structuredClone(task), commandID: command.commandID };
        };
    };
    detailTest.mockHistoryStorage = id => {
        showConfirm = async () => true;
        detailTest.writes = [];
        const task = structuredClone(detailTest.read(id));
        __tmReadTaskMutationBaseline = async () => structuredClone(task);
        __tmExecuteTaskCommandGateway = async cmd => {
            detailTest.writes.push(cmd.patch);
            return { task: { ...task, ...cmd.patch, taskMarker: ' ', task_marker: ' ', markdown: '* [ ] Lunar birthday' } };
        };
    };
    detailTest.mockSkipStorage = task => {
        detailTest.writes = [];
        __tmReadTaskMutationBaseline = async () => structuredClone(task);
        __tmApplyTaskMetaPatchWithUndo = async (id, patch, opts) => {
            detailTest.writes.push(structuredClone(patch));
            __tmPushUndoRecord({ type: 'taskPatch', taskId: id, source: opts.source, patch, inversePatch: { repeatState: task.repeatState } });
            return { patch, changed: true };
        };
        __tmShowActionHint = (text, type, action, undo) => { detailTest.undo = undo; };
        __tmUndoLastMutation = async () => { detailTest.restored = __tmUndoState.undoStack.pop().inversePatch; };
    };
    const refresh = __tmRefreshVisibleTaskDetailForTask;
    __tmRefreshVisibleTaskDetailForTask = (id, options) => {
        const result = refresh(id, options);
        if (options?.source === 'quickbar-detail-open-background') detailTest.reconciled = true;
        return result;
    };
})();`;

async function checkDetail(browser, mode) {
    const page = await browser.newPage({ timezoneId: 'Asia/Shanghai' });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
    await page.goto('http://localhost/');
    await page.clock.setFixedTime(new Date('2026-12-14T09:00:00+08:00'));
    await page.addStyleTag({ path: path.join(root, 'task-horizon.css') });
    await page.addScriptTag({ content: runtime });
    if (mode === 'follow-status') {
        const results = await page.evaluate(() => {
            const bridge = window['siyuan-plugin-task-horizon'].reminderBridge;
            const settings = detailTest.SettingsStore.data;
            const previous = settings.legacyWin7CompatMode;
            const ended = (markdown, extra = {}) => bridge.getFollowTaskContext({
                taskId: '20261211120000-taskabc', includeNext: false,
                host: { completionTime: '2026-12-22', done: bridge.isTaskMarkdownDone(markdown), ...extra },
            }).ended;
            try {
                return [false, true].map(legacy => {
                    settings.legacyWin7CompatMode = legacy;
                    const repeatRule = { enabled: true, type: 'daily', trigger: 'due', anchorDate: '2026-12-22' };
                    return {
                        custom: ended('- [>] custom'), ordered: ended('1) {: id="id"} [!] done'),
                        native: ['* [x] done', '+ [X] done', '- [ ] todo', '- [/] doing', '- [-] dropped'].map(md => ended(md)),
                        checkin: ended('- [X] habit', { repeatRule: { ...repeatRule, trigger: 'checkin' } }),
                        held: ended('- [X] held', { repeatRule, repeatState: { pendingNativeDoneReset: true } }),
                    };
                });
            } finally { settings.legacyWin7CompatMode = previous; }
        });
        const common = { native: [true, true, false, false, false], checkin: false, held: false };
        assert.deepEqual(results, [{ ...common, custom: true, ordered: true }, { ...common, custom: false, ordered: false }]);
        assert.deepEqual(errors, []);
        await page.close();
        return;
    }
    const taskId = await page.evaluate(async mode => {
        window.tmTaskHorizonPerf = { readRepeatAttrsInline: mode !== 'separate' };
        detailTest.SettingsStore.data.enableTomatoIntegration = true;
        const task = {
            id: '20261211120000-taskabc', root_id: '20261211120001-docabcd', markdown: '* [ ] Lunar birthday',
            completion_time: '2027-11-30', milestone: '1', tomato_minutes: '75', tomato_count: '3',
            tomato_estimate_count: '4', duration_source: 'schedule',
            repeat_rule: JSON.stringify({ enabled: true, type: 'yearly', trigger: 'due', calendarMode: 'lunar', anchorDate: '2026-12-11' }),
            repeat_state: JSON.stringify({ occurrenceCount: 2 }),
            repeat_history: JSON.stringify([{ completedAt: '2026-12-11T09:00:00', nextDue: '2027-11-30' }]),
        };
        if (mode.endsWith('first-week')) {
            task.completion_time = '2026-12-15';
            task.repeat_rule = task.repeat_state = task.repeat_history = '';
        }
        if (mode.endsWith('rapid')) {
            const initial = mode.includes('initial');
            task.start_date = '2026-12-20';
            task.completion_time = '2026-12-22';
            task.repeat_rule = JSON.stringify({ enabled: true, type: 'weekly', trigger: 'due', weekdays: [2], anchorDate: '2026-12-15' });
            task.repeat_state = JSON.stringify({ occurrenceCount: initial ? 1 : 2, occurrenceId: 'active' });
            task.repeat_history = initial ? '' : JSON.stringify([{ id: 'done', occurrenceNumber: 1, completedAt: '2026-12-15T09:00:00', sourceDue: '2026-12-15', nextDue: '2026-12-22' }]);
        }
        if (mode.endsWith('rebase')) {
            task.completion_time = '2026-12-22';
            task.repeat_rule = JSON.stringify({ enabled: true, type: 'weekly', every: 1, trigger: 'due', weekdays: [2], anchorDate: '2026-12-08' });
            task.repeat_state = JSON.stringify({ occurrenceCount: 3, occurrenceId: 'round-3' });
            task.repeat_history = JSON.stringify([{ id: 'record-2', occurrenceNumber: 2, completedAt: '2026-12-15T09:00:00', sourceDue: '2026-12-15', nextDue: '2026-12-22' }]);
        }
        if (mode === 'overdue' || mode === 'one-overdue') {
            task.completion_time = mode === 'one-overdue' ? '2026-12-13' : '2026-12-10';
            task.repeat_rule = JSON.stringify({ enabled: true, type: 'daily', every: 1, trigger: 'due', anchorDate: task.completion_time });
            task.repeat_state = JSON.stringify({ occurrenceCount: 2, tomatoBaselineSet: true, tomatoBaselineMinutes: 50 });
        }
        if (mode === 'history') {
            task.markdown = '* [X] Lunar birthday';
            task.task_complete_at = '2026-12-11T09:00:00+08:00';
            task.repeat_state = JSON.stringify({ occurrenceCount: 2, lastCompletionId: 'record-1',
                lastCompletedAt: task.task_complete_at, pendingNativeDoneReset: true, occurrenceId: 'round-2' });
            task.repeat_history = JSON.stringify([{ id: 'record-1', completedAt: task.task_complete_at,
                occurrenceId: 'round-1', sourceDue: '2026-12-11', nextDue: '2027-11-30' }]);
        }
        detailTest.reads = [];
        detailTest.API.call = async (url, payload) => {
            if (url === '/api/attr/batchGetBlockAttrs') {
                detailTest.reads.push(payload.ids);
                return { code: 0, data: { [task.id]: {
                    'custom-tomato-minutes': '75', 'custom-tomato-count': '3', 'custom-tomato-estimate-count': '4',
                    'custom-milestone-event': '1', 'custom-duration-source': 'schedule',
                    'custom-start-date': task.start_date || '', 'custom-completion-time': task.completion_time, 'custom-task-repeat-rule': mode === 'date-cleared' ? '' : task.repeat_rule,
                    'custom-task-repeat-state': task.repeat_state, 'custom-task-repeat-history': task.repeat_history,
                } } };
            }
            if (url === '/api/query/sql' && payload.stmt.includes('repeat_rule')) {
                detailTest.reads.push('sql');
                const row = { ...task };
                if (mode === 'separate') row.repeat_rule = row.repeat_state = row.repeat_history = null;
                if (mode === 'cleared' && payload.stmt.includes('doc_seq')) row.repeat_rule = '';
                return { code: 0, data: [row] };
            }
            return { code: 0, data: [] };
        };
        if (mode.startsWith('date-')) {
            // Direct Quickbar date click, before any task tab or detail has been mounted.
            const stub = { id: task.id, root_id: task.root_id, markdown: task.markdown, completion_time: task.completion_time };
            if (mode === 'date-calendar') window.__tmCalendarAllTasksCache = { tasks: [stub] };
            if (mode === 'date-partial' || mode === 'date-race') detailTest.cache(stub);
            if (mode === 'date-cleared') detailTest.cache({ ...task });
            const open = id => {
                const anchor = document.createElement('button');
                document.body.append(anchor);
                return window.tmOpenTaskTimeHub(id, anchor, {
                    source: 'quickbar', activeField: 'completionTime', allowMountedInactive: true,
                    wait: true, refresh: false, broadcast: false,
                });
            };
            detailTest.openDate = open;
            if (mode === 'date-race') {
                const otherId = '20261211120002-oldtask';
                detailTest.cache({ ...stub, id: otherId });
                const call = detailTest.API.call;
                let release;
                const started = new Promise(resolve => {
                    detailTest.API.call = async (url, payload) => {
                        if (url !== '/api/attr/batchGetBlockAttrs' || payload.ids[0] !== otherId) return call(url, payload);
                        resolve();
                        await new Promise(done => { release = done; });
                        return { code: 0, data: { [otherId]: { 'custom-task-repeat-rule': '' } } };
                    };
                });
                const earlier = open(otherId);
                await started;
                await open(task.id);
                release();
                if (await earlier) throw Error('the previous click opened a stale panel');
            } else await open(task.id);
            return task.id;
        }
        await window.tmOpenTaskDetail(task.id, null, mode === 'plugin' || mode === 'history' ? {} : {
            source: 'quickbar-detail-open', forceFresh: true, deferFresh: true, reconcile: true,
        });
        return task.id;
    }, mode);
    if (mode === 'history') {
        assert.equal(await page.evaluate(id => { detailTest.mockHistoryStorage(id); return detailTest.read(id).taskMarker; }, taskId), 'X');
        const history = await page.evaluate(async id => {
            const bridge = window['siyuan-plugin-task-horizon'].reminderBridge;
            const results = await bridge.getFollowCompletionHistory({taskIds:[id,id]});
            return results[id].map(entry => [entry.completionId,entry.canRestore]);
        }, taskId);
        assert.deepEqual(history,[['record-1',true]]);
        assert.deepEqual(await page.evaluate(async id => {
            const bridge = window['siyuan-plugin-task-horizon'].reminderBridge;
            const retry = taskOccurrenceId => bridge.completeFromReminder({taskId:id, taskOccurrenceId, repairOnly:true, dateKey:'2026-12-11'});
            const applied = await retry('round-1');
            const stale = await retry('unknown-round');
            return [applied.completion?.outcome, applied.completion?.completionId, stale.code, detailTest.writes.length];
        }, taskId), ['alreadyApplied', 'record-1', 'CONFLICT', 0]);
        const record = page.locator('[data-tm-detail-repeat-history-delete="record-1"]');
        assert.equal(await record.isVisible(), true);
        assert.equal(await record.locator('svg path').count(), 1);
        assert.match(await record.getAttribute('aria-label'), /删除记录/);
        const list = page.locator('.tm-task-detail-history-list--repeat');
        assert.equal(await list.locator('details, summary').count(), 0);
        assert.equal(await list.locator('.tm-task-detail-history-main').innerText(), '2026-12-11');
        assert.doesNotMatch(await record.getAttribute('aria-label'), /第.*次/);
        assert.equal(await list.evaluate(list => {
            const row = list.firstElementChild;
            const del = row.querySelector('button').getBoundingClientRect();
            const textStyle = getComputedStyle(row.firstElementChild);
            return parseFloat(textStyle.paddingInlineStart) > 0 && del.width >= 24 && del.right <= row.getBoundingClientRect().right + 1
                && del.left >= row.firstElementChild.getBoundingClientRect().right;
        }), true);
        await record.click();
        await record.waitFor({ state: 'detached' });
        assert.deepEqual(await page.evaluate(id => {
            const t = detailTest.read(id);
            return [detailTest.writes.length, t.done, t.taskMarker, t.repeatHistory.length,
                t.repeatState.pendingNativeDoneReset, t.repeatState.occurrenceCount, t.completionTime];
        }, taskId), [1, false, ' ', 0, false, 2, '2027-11-30']);
        assert.deepEqual(errors, []);
        await page.close();
        return;
    }
    const direct = mode.startsWith('date-');
    const trigger = page.locator('#tm-task-detail-overlay [data-tm-detail-time-hub-trigger]');
    if (!direct) {
        if (mode !== 'plugin') await page.waitForFunction(() => window.detailTest.reconciled);
        await trigger.click();
    }
    const buttons = page.locator('[data-tm-repeat-skip]');
    if (mode !== 'overdue') assert.equal(await buttons.count(), 0, mode);
    if (mode.endsWith('rapid')) {
        const initial = mode.includes('initial');
        await page.evaluate(([id, delay]) => detailTest.mockDateStorage(id, delay), [taskId, initial ? 'save' : 'identity']);
        await page.locator('[data-tm-time-hub-clear-date="completionTime"]').click();
        await page.getByText('请关闭循环后清空截止日期', { exact: true }).waitFor();
        assert.equal(await page.locator('[data-tm-time-hub-date].is-due').getAttribute('data-tm-time-hub-date'), '2026-12-22', mode);
        assert.equal(await page.locator('[data-tm-time-hub-clear-date="startDate"]').count(), 1, mode);
        assert.equal(await page.evaluate(() => !!(detailTest.release || detailTest.applied)), false, mode);
        for (const [day, next] of [[23, '12月30日'], [29, '2027-01-05'], [17, '12月24日'], [30, '2027-01-06'], [24, '12月31日'], [31, '2027-01-07']]) {
            const selected = '2026-12-' + day;
            await page.locator('[data-tm-time-hub-date="' + selected + '"]').click();
            const current = await page.evaluate(() => {
                const day = selector => document.querySelector('[data-tm-time-hub-date].' + selector)?.dataset.tmTimeHubDate;
                return [day('is-due'), day('is-start'), document.querySelector('.tm-task-time-hub__preview > div > span')?.textContent];
            });
            assert.deepEqual(current, [selected, day === 23 || day === 29 ? '2026-12-20' : '2026-12-17', next], mode + ' ' + day);
        }
        await page.waitForFunction(() => !!detailTest.release);
        const saved = await page.evaluate(async id => {
            detailTest.release();
            const result = await detailTest.waitForWrites(id, { expected: { completionTime: '2026-12-31' } });
            if (!result.ok) throw Error(result.message);
            const task = detailTest.applied;
            const bridge = window['siyuan-plugin-task-horizon'].reminderBridge;
            const follow = bridge.getFollowTaskContext({ taskId: id, host: task });
            return [task.completionTime, task.repeatRule.anchorDate, task.repeatRule.weekdays, !!task.repeatState.planOverride,
                follow.nextDate, follow.occurrenceId, follow.occurrenceNumber, task.repeatHistory.map(row => row.id)];
        }, taskId);
        assert.deepEqual(saved, ['2026-12-31', '2026-12-31', [4], false, '2027-01-07', 'active', initial ? 1 : 2, initial ? [] : ['done']], mode);
        const verifyPreview = async () => {
            assert.deepEqual(await page.locator('.tm-task-time-hub__preview > div > span').allTextContents(),
                ['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28'], mode);
            assert.deepEqual(await page.locator('[data-tm-time-hub-date].is-next-repeat').evaluateAll(
                days => days.map(day => day.dataset.tmTimeHubDate)), ['2027-01-07'], mode);
        };
        await verifyPreview();
        if (direct) await page.keyboard.press('Escape');
        else await trigger.press('Enter');
        await page.locator('.tm-task-time-hub__preview').waitFor({ state: 'detached' });
        if (direct) await page.evaluate(async id => { await detailTest.openDate(id); }, taskId);
        else await trigger.click();
        await verifyPreview();
        assert.deepEqual(errors, []);
        await page.close();
        return;
    }
    if (mode.endsWith('first-week')) {
        await page.evaluate(id => detailTest.mockDateStorage(id), taskId);
        const preview = page.locator('.tm-task-time-hub__preview > div > span');
        assert.equal(await preview.count(), 0);
        await page.locator('[data-tm-time-hub-card="repeat"]').click();
        await page.locator('[data-tm-time-hub-repeat="weekly"]').click();
        assert.equal(await preview.first().innerText(), '12月22日');
        await page.locator('[data-tm-time-hub-date="2026-12-17"]').click();
        await page.waitForFunction(() => detailTest.applied?.completionTime === '2026-12-17');
        assert.deepEqual(await preview.allTextContents(), ['12月24日', '12月31日', '2027-01-07', '2027-01-14'], mode);
        assert.deepEqual(await page.locator('[data-tm-time-hub-date].is-next-repeat').evaluateAll(
            days => days.map(day => day.dataset.tmTimeHubDate)), ['2026-12-24', '2026-12-31', '2027-01-07']);
        assert.deepEqual(await page.evaluate(() => {
            const task = detailTest.applied;
            const bridge = window['siyuan-plugin-task-horizon'].reminderBridge;
            const current = bridge.getFollowTaskContext({ taskId: task.id, host: task });
            return [task.repeatRule.anchorDate, !!task.repeatState.planOverride, current.nextDate, current.occurrenceNumber];
        }), ['2026-12-17', false, '2026-12-24', 1]);
        assert.deepEqual(errors, []);
        await page.close();
        return;
    }
    if (mode.endsWith('rebase')) {
        await page.evaluate(id => detailTest.mockDateStorage(id), taskId);
        const shifted = mode === 'shift-rebase';
        const target = shifted ? '2026-12-09' : '2026-12-08';
        const expectedNext = shifted ? '2026-12-16' : '2026-12-15';
        await page.locator(`[data-tm-time-hub-date="${target}"]`).click();
        await page.waitForFunction(target => detailTest.applied?.completionTime === target, target);
        assert.equal(await page.locator('.tm-task-time-hub__preview > div > span').first().innerText(), shifted ? '12月16日' : '12月15日', mode);
        assert.equal(await page.locator('[data-tm-repeat-rebase]').count(), 0);
        const projection = await page.evaluate(id => {
            const task = detailTest.applied;
            const bridge = window['siyuan-plugin-task-horizon'].reminderBridge;
            const context = host => bridge.getFollowTaskContext({ taskId: id, host });
            const current = context(task);
            return [current.occurrenceId, current.nextDate, current.occurrenceNumber, task.repeatHistory[0].id,
                !!task.repeatState.planOverride, context({ ...task, repeatRule: { ...task.repeatRule, trigger: 'complete' } }).nextDate,
                context({ ...task, done: true }).ended];
        }, taskId);
        assert.deepEqual(projection, ['round-3', expectedNext, 3, 'record-2', false, '', true]);
        assert.deepEqual(errors, []);
        await page.close();
        return;
    }
    if (mode === 'one-overdue') {
        assert.equal(await page.locator('.tm-task-time-hub__preview').count(), 1);
        assert.deepEqual(errors, []);
        await page.close();
        return;
    }
    if (mode === 'overdue') {
        await page.evaluate(id => detailTest.mockSkipStorage(detailTest.read(id)), taskId);
        const summary = page.locator('#tm-task-detail-overlay [data-tm-detail-chip-face="tomatoSummary"]');
        assert.match(await summary.innerText(), /本轮 25m/);
        assert.match(await summary.innerText(), /累计 1h15m/);
        assert.deepEqual(await buttons.allTextContents(), ['跳至未来 → 2026-12-15']);
        await buttons.click();
        await page.waitForFunction(() => detailTest.writes.length === 1 && detailTest.undo);
        const writes = await page.evaluate(() => detailTest.writes);
        assert.equal(writes[0].repeatState.occurrenceCount, 7);
        assert.equal(writes[0].completionTime, '2026-12-15');
        assert.equal(writes[0].repeatState.tomatoBaselineMinutes, 75);
        assert.match(await summary.innerText(), /本轮 0m/);
        assert.equal(await buttons.count(), 0);
        assert.equal(await page.evaluate(async () => { await detailTest.undo(); return detailTest.restored.repeatState.occurrenceCount; }), 2);
        assert.deepEqual(errors, []);
        await page.close();
        return;
    }
    const cleared = mode === 'cleared' || mode === 'date-cleared';
    const card = key => page.locator(`[data-tm-time-hub-card="${key}"] strong`).innerText();
    assert.equal(await card('repeat'), cleared ? '不循环' : '到期后农历每年', mode);
    assert.equal(await card('end'), cleared ? '未设置' : '永不结束', mode);
    if (direct) {
        assert.deepEqual(await page.evaluate(() => detailTest.reads), mode === 'date-empty' ? ['sql', [taskId]] : [[taskId]], mode);
    } else {
        assert.equal(await trigger.locator('.tm-task-detail-core-chip__icon').count(), cleared ? 1 : 2, mode);
    }
    assert.deepEqual(await page.locator('.tm-task-time-hub__preview > div > span').allTextContents(),
        cleared ? [] : ['2028-12-18', '2029-12-07', '2030-11-27', '2031-12-16'], mode);
    const task = await page.evaluate(id => detailTest.read(id), taskId);
    assert.equal(task.completionTime, '2027-11-30');
    assert.equal(task.repeatRule.enabled, !cleared);
    assert.deepEqual([task.tomatoMinutes, task.tomatoCount, task.tomatoEstimateCount, task.milestone], ['75', '3', '4', true], mode);
    if (mode === 'quickbar') {
        assert.equal(task.duration_source, 'schedule');
        await page.evaluate(async id => {
            const doc = detailTest.state.taskTree.find(d => d.id === detailTest.read(id).root_id);
            for (const flags of [{ stale: true }, { cancelled: true }, { readFailure: true }, { truncated: true },
                { limitReachedDocIds: [doc.id] }, { queryLimit: { truncated: true } }, { tasks: null }]) {
                detailTest.API.getTasksByDocuments = async () => ({ tasks: [], ...flags });
                await detailTest.reload(doc.id);
                if (!detailTest.state.taskTree.includes(doc) || !detailTest.read(id)?.milestone) throw Error(JSON.stringify(flags));
            }
        }, taskId);
    }
    assert.equal(task.repeatState.occurrenceCount, 2);
    assert.equal(task.repeatHistory[0].nextDue, '2027-11-30');
    assert.deepEqual(errors, []);
    await page.close();
}

(async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {}) });
    try {
        for (const mode of ['follow-status', 'first-week', 'date-first-week', 'rapid', 'date-rapid', 'initial-rapid', 'date-initial-rapid', 'date-partial', 'date-calendar', 'date-empty', 'date-cleared', 'date-race', 'history',
            'rebase', 'date-rebase', 'shift-rebase', 'overdue', 'one-overdue', 'plugin', 'quickbar', 'separate', 'cleared']) await checkDetail(browser, mode);
        console.log('Quickbar recurring task detail browser checks passed');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
