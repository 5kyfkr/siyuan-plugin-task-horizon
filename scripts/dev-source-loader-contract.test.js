'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
const aiSettings = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/71-ai-settings-and-save.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/task-horizon/manifest.main.json'), 'utf8'));

assert.ok(Array.isArray(manifest.scripts) && manifest.scripts.length > 0, 'development source manifest must list scripts');
for (const script of manifest.scripts) {
    assert.ok(fs.existsSync(path.join(root, 'src/task-horizon', script)), `development source is missing: ${script}`);
}
assert.match(index, /const devLoad = await loadTaskDevManifestScripts\(\);[\s\S]*if \(devLoad\.status === "loaded"\)[\s\S]*if \(hasTaskMainRuntime\(\)\)/, 'development sources must load before the bundled fallback');
const loaderStart = index.indexOf('const buildTaskDevCombinedCode');
const loaderEnd = index.indexOf('const loadTaskDevManifestScripts');
const loaderSource = index.slice(loaderStart, loaderEnd);
assert.match(loaderSource, /Promise\.all\([\s\S]*\)\.catch\(\(\) => null\)/, 'development script load errors must be caught on Promise.all');
const promiseAllIndex = loaderSource.indexOf('Promise.all(');
const promiseAllCatchIndex = loaderSource.indexOf(')).catch(() => null)');
assert.ok(promiseAllIndex >= 0 && promiseAllCatchIndex > promiseAllIndex, 'development script loading must attach catch after Promise.all');
assert.doesNotMatch(index, /dev sources loaded.*task-horizon\.dev-main\.js/, 'successful development source startup must stay silent');
assert.match(index, /const bundledLoaded = await loadScriptText\(TASK_SCRIPT_PATH, "task\.js"\)/, 'installed packages must retain the bundled fallback');
assert.match(index, /const ready = await ensureAiExperienceRuntime\(normalized\);[\s\S]*persistAiExperienceMode\(normalized\)/, 'AI mode changes must load the target runtime before committing the new mode');
assert.match(index, /catch \(error\) \{[\s\S]*ensureAiExperienceRuntime\(previousMode\)[\s\S]*persistAiExperienceMode\(previousMode\)[\s\S]*throw error/, 'failed AI mode changes must restore the previous runtime and setting');
assert.match(aiSettings, /const previousMode[\s\S]*__taskHorizonSetAiExperienceMode\(mode,[\s\S]*SettingsStore\.data\.aiExperienceMode = mode/, 'settings must update only after the target AI runtime is ready');
assert.match(aiSettings, /catch \(e\) \{[\s\S]*SettingsStore\.data\.aiExperienceMode = previousMode[\s\S]*return false/, 'settings must report a failed mode switch and retain the previous mode');

console.log('development source loader contract tests passed');

const { test } = require('node:test');
const vm = require('node:vm');

test('early fullscreen retries and startup share one main load, then release it even on failure or unload', async () => {
    const start = index.indexOf('const ensureTaskMainLoaded =');
    const end = index.indexOf('const loadScriptText =', start);
    const readers = [];
    let ready = false, fallbacks = 0;
    const context = vm.createContext({
        console: { error() {} }, __tmDeferredScriptLoaders: new Map(), taskScriptController: new AbortController(),
        hasTaskMainRuntime: () => ready, resetStaleTaskMainRuntimeFlag() {}, TASK_SCRIPT_PATH: 'task.js',
        loadTaskDevManifestScripts: () => new Promise(resolve => readers.push(resolve)),
        loadScriptText: async () => { fallbacks++; return false; },
    });
    vm.runInContext(index.slice(start, end) + 'globalThis.load = ensureTaskMainLoaded;', context);
    const first = [context.load(), context.load(), context.load()];
    assert.equal(readers.length, 1);
    readers.shift()({ status: 'missing' });
    assert.deepEqual(await Promise.all(first), [false, false, false]);
    assert.equal(fallbacks, 1);
    const stale = context.load();
    context.taskScriptController.abort();
    context.__tmDeferredScriptLoaders.clear();
    context.taskScriptController = new AbortController();
    const retry = context.load();
    readers.shift()({ status: 'error' });
    assert.equal(await stale, false);
    assert.equal(fallbacks, 1, 'do not load bundled scripts after unloading');
    const tap = context.load();
    assert.equal(readers.length, 1, 'old cleanup must not release the new load');
    ready = true;
    readers.shift()({ status: 'loaded' });
    assert.deepEqual(await Promise.all([retry, tap]), [true, true]);
    assert.equal(context.__tmDeferredScriptLoaders.size, 0);
});
