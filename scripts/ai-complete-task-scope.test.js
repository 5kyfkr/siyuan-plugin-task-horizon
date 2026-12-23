const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const segment = (file, start, end) => {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const a = source.indexOf(start), b = source.indexOf(end, a);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
};
const rows = Array.from({ length: 15600 }, (_, i) => ({ id: `t${i}`, done: true, day: i === 15599 ? 'today' : 'old' }));
const documents = Array.from({ length: 520 }, (_, i) => `20261212000000-${String(i).padStart(7, '0')}`);
const identity = x => x;

test('AI summary filters the entire local scope before budgeting; zero matches stay empty', async () => {
    const api = {
        getCurrentGroupTasks(limit, options) {
            assert.equal(limit, 0);
            assert.ok(options.includeDone && options.forceFresh);
            return rows;
        },
        getCurrentFilteredTasks: () => [rows[0]],
    };
    const build = vm.runInNewContext(segment('ai.js', 'async function buildSummaryCandidateTasks', 'function summarizeSummaryResult') + 'buildSummaryCandidateTasks', {
        bridge: () => api, normalizeConversation: identity, resolveSummaryRange: identity,
        taskTouchesSummaryRange: (task, summary) => task.day === summary.day,
    });
    const run = (day, contextScope = 'current_group') => build({ contextScope, summaryOptions: { day, maxTasks: 6 } });
    const today = await run('today');
    assert.equal(today.allTasks.length, rows.length);
    assert.equal(today.selectedTasks[0].id, 't15599');
    assert.equal(today.threadCandidates[0].id, 't15599');
    const old = await run('old');
    assert.equal(old.rangedTasks.length, 15599);
    assert.equal(old.threadCandidates.length, 120);
    assert.equal(old.selectedTasks.length, 6);
    const view = await run('today', 'current_view');
    assert.equal(view.allTasks.length, 1);
    assert.equal(view.threadCandidates.length, 0);
});

test('AI tool pages can reach the last task and document without skipping planner-truncated rows', async () => {
    const api = {
        getCurrentGroupTasks: (_, opts) => opts.includeDone ? rows : [],
        getConfiguredDocIds: opts => opts.completeScope ? documents : [],
        getSummaryTasksByDocIds: ids => { assert.deepEqual(Array.from(ids), [documents[0]]); return rows; },
    };
    const { tools, plan } = vm.runInNewContext(segment('ai.js', 'function chatReadPage', 'async function executeChatSkillCalls') +
        '({ tools: buildChatSkillRegistry({ allowedDocIds: new Set([first]) }), plan: normalizeChatSkillResultForPlanner })', {
        first: documents[0], bridge: () => api, __tmT: identity, taskLite: identity, truncateForAi: identity, resolveDocLabel: identity,
    });
    const read = options => tools.read_current_group_tasks.run({ includeDone: true, ...options });
    const first = plan({ ok: true, data: await read({ limit: 80 }) });
    assert.equal(first.tasks.length, 12);
    assert.equal(first.nextOffset, 12);
    assert.equal((await read({ offset: first.nextOffset })).tasks[0].id, 't12');
    const last = await read({ offset: 15599 });
    assert.equal(last.nextOffset, null);
    assert.equal(last.tasks[0].id, 't15599');
    assert.equal((await tools.list_configured_docs.run({ offset: 519 })).docs[0].id, documents[519]);
    assert.equal((await tools.read_summary_tasks_by_doc_ids.run({ docIds: documents, offset: 15599 })).tasks[0].id, 't15599');
});

test('workbench registers a complete group once; current view stays narrow and a failure yields no usable token', async () => {
    const file = 'src/ai/agent-workbench.js';
    const calls = [];
    const runtime = { context: { scope: { type: 'current_group' }, documentIDs: [], taskIDs: [] }, viewContextSyncSeq: 0, contextLabelSeq: 0 };
    const api = {
        getCurrentViewContext: ({ wholeGroup }) => ({ groupID: 'all', documentIDs: wholeGroup ? documents : [documents[0]], visibleTaskIDs: wholeGroup ? [] : ['one'] }),
        getDocumentTaskReadScope: ids => ({ documentIDs: ids, taskIDs: ['one', 'two'], taskValues: [{ id: 'one' }] }),
    };
    const sync = vm.runInNewContext(segment(file, 'function mergeTaskReadScopes', 'function isScheduledEventListIntent') +
        segment(file, 'async function syncCurrentViewContext', 'async function syncDocumentGroupSnapshot') + 'syncCurrentViewContext', {
        runtime, clearTimeout, __tmT: identity, aiBridge: () => api, isTaskBlockID: Boolean, text: v => String(v || ''),
        kernelCall: (method, args) => { calls.push(args); return { scopeToken: 's' + calls.length }; },
        currentViewScopeLabel: () => 'label', resolvedContextLabels: () => [], scheduleSave() {},
    });
    const group = await sync();
    assert.equal(calls.length, 1);
    assert.equal(group.scopeToken, group.containerScopeToken);
    assert.equal(calls[0].scopeMode, 'documents');
    assert.equal(calls[0].taskIDs.length, 0);
    assert.deepEqual(Array.from(calls[0].documentIDs), documents);
    runtime.context.scope = { type: 'current_view' };
    const view = await sync();
    assert.notEqual(view.scopeToken, view.containerScopeToken);
    assert.equal(calls[1].scopeMode, 'tasks');
    assert.deepEqual(Array.from(calls[1].taskIDs), ['one']);
    assert.equal(calls[2].documentIDs.length, 1);
    runtime.context.scope.type = 'current_group';
    api.getDocumentTaskReadScope = () => { throw Error('read failed'); };
    assert.equal(await sync(), null);
    assert.equal(calls.length, 3);
});
