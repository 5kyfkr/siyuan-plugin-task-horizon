'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../src/task-horizon/main/task-runtime/54-recurring-task-runtime.js'), 'utf8');
const start = source.indexOf('    let __tmRecurringDueReconcilePromise = null;');
const end = source.indexOf('    window.tmGetTaskRepeatRule =', start);
assert.ok(start >= 0 && end > start, 'missing recurring reconciliation implementation');

test('an obsolete view stops after its in-flight candidate and a newer scope does not resume its stale queue', async () => {
    const reads = [];
    let firstCurrent = true;
    let releaseFirst;
    let firstStarted;
    const firstGate = new Promise(resolve => { releaseFirst = resolve; });
    const started = new Promise(resolve => { firstStarted = resolve; });
    const tasks = Object.fromEntries(['a', 'b', 'c'].map(id => [id, { id, done: false, repeatState: {} }]));
    const context = vm.createContext({
        Map, Set, Date, Promise,
        __tmNormalizeDateOnly: () => '2026-12-22',
        __tmResolveTaskForRepeat: async id => {
            reads.push(id);
            if (id === 'a') {
                firstStarted();
                await firstGate;
            }
            return tasks[id];
        },
        __tmNormalizeTaskRepeatState: value => value || {},
        __tmGetTaskRepeatRule: () => ({ enabled: true, type: 'daily', trigger: 'due' }),
        __tmNormalizeTaskCompleteAtValue: value => value || '',
        __tmNormalizeTaskRepeatHistory: value => value || [],
        __tmBuildTaskCompletionPlan: () => ({ receipt: {} }),
        __tmSynchronizeCompletionLinks: async () => ({ ok: true }),
        __tmGetRecurringNativeDoneResetDateKey: () => '2026-12-22',
        __tmIsRecurringNativeDoneHeld: () => false,
        __tmResetRecurringNativeDoneIfDue: async () => false,
    });
    vm.runInContext(source.slice(start, end) + '\nthis.reconcile = __tmReconcileRecurringTasksOnLoad;', context);

    const pending = context.reconcile(['a', 'b', 'c'], { isCurrent: () => firstCurrent });
    await started;
    assert.deepEqual(reads, ['a'], 'the first candidate is already in flight when the view changes');
    firstCurrent = false;
    releaseFirst();
    assert.equal(await pending, 0);
    assert.deepEqual(reads, ['a'], 'leaving the view must not resolve or repair the remaining candidates');

    assert.equal(await context.reconcile(['b'], { isCurrent: () => true }), 0);
    assert.deepEqual(reads, ['a', 'b'], 'only the new view candidate runs; stale queued candidates are expired');
});
