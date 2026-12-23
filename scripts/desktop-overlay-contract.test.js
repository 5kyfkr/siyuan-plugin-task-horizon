'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const index = read('index.js');
const store = read('src/task-horizon/main/10-stores-rules-and-cache.js');
const settings = read('src/task-horizon/main/settings/60-settings-screen.js');
const settingsV2 = read('src/task-horizon/main/settings/68-settings-v2.js');
const actions = read('src/task-horizon/main/settings/70-doc-group-and-settings-actions.js');
const runtime = read('src/task-horizon/main/20-api-and-runtime-services.js');
const render = read('src/task-horizon/main/40-render-runtime.js');
const lifecycle = read('src/task-horizon/main/shell/80-shell-lifecycle.js');
const entrances = read('src/task-horizon/main/shell/72-shell-entrances-and-native-doc-hooks.js');
const closeFlow = read('src/task-horizon/main/render/45-render-shell-controls-and-resize.js');
const styles = read('task-horizon.css');
const zh = JSON.parse(read('i18n/zh-CN.json'));
const en = JSON.parse(read('i18n/en.json'));

const settingKey = 'desktopOpenInOverlay';
assert.match(store, new RegExp(`${settingKey}:\\s*false`), 'the desktop floating-layer option must default to off');
assert.match(store, new RegExp(`cloudData\\.${settingKey}`), 'the synchronized settings file must load the option');
assert.match(store, /Storage\.get\('tm_desktop_open_in_overlay'/, 'the local settings snapshot must load the option');
assert.match(store, /Storage\.set\('tm_desktop_open_in_overlay'/, 'local settings saves must persist the option');
assert.ok((store.match(new RegExp(`${settingKey} === true`, 'g')) || []).length >= 2, 'both settings normalization paths must coerce the option to boolean');

assert.match(settings, /SettingsStore\.data\.desktopOpenInOverlay === true \? 'checked' : ''/, 'the settings UI must reflect the saved option');
assert.match(settings, /updateDesktopOpenInOverlay\(this\.checked\)/, 'the new switch must call its settings handler');
assert.match(settings, /__tmT\("settings\.openTaskManagerInFloatingLayerOnDesktop"\)[\s\S]*__tmT\("settings\.openTaskManagerInFloatingLayerOnDesktopDesc"\)/, 'the new switch must use localized copy');
const topbarPanelStart = settings.lastIndexOf('data-tm-settings-section="topbar"');
const topbarPanelEnd = settings.indexOf('data-tm-settings-section=', topbarPanelStart + 25);
const layoutPanelStart = settings.indexOf('data-tm-settings-section="layout"');
const layoutPanelEnd = settings.indexOf('data-tm-settings-section=', layoutPanelStart + 25);
assert.ok(topbarPanelStart > 0 && topbarPanelEnd > topbarPanelStart, 'the SiYuan entry settings panel must exist');
assert.ok(layoutPanelStart > 0 && layoutPanelEnd > layoutPanelStart, 'the layout settings panel must exist');
assert.ok(settings.slice(topbarPanelStart, topbarPanelEnd).includes('updateDesktopOpenInOverlay'), 'the switch must live in View - SiYuan entry settings');
assert.ok(!settings.slice(layoutPanelStart, layoutPanelEnd).includes('updateDesktopOpenInOverlay'), 'the switch must not remain in the layout settings panel');
const groupFocusSettingIndex = settings.indexOf('settings.groupFocusBadgeInTheNoteSTopRight');
const embeddedFocusSettingIndex = settings.indexOf('settings.includeEmbeddedToDoFocusTime', groupFocusSettingIndex);
assert.ok(groupFocusSettingIndex > 0 && embeddedFocusSettingIndex > groupFocusSettingIndex, 'the group focus badge setting must precede the switch');
assert.ok(settings.slice(groupFocusSettingIndex, embeddedFocusSettingIndex).includes('updateDesktopOpenInOverlay')
    && settings.indexOf('updateDesktopOpenInOverlay') > groupFocusSettingIndex
    && settings.indexOf('updateDesktopOpenInOverlay') < embeddedFocusSettingIndex, 'the switch must follow the note group focus badge setting');
assert.match(settingsV2, /update\(\?:DefaultViewMode\|[^)]*DesktopOpenInOverlay\)/, 'the settings router must send the switch to the startup/entries view subpage');
assert.match(actions, /window\.updateDesktopOpenInOverlay = async function\(enabled\) \{[\s\S]*?SettingsStore\.data\.desktopOpenInOverlay = next;[\s\S]*?await SettingsStore\.save\(\);/, 'the settings handler must save the option');
for (const [locale, messages] of [['zh-CN', zh], ['en', en]]) {
    for (const key of ['settings.openTaskManagerInFloatingLayerOnDesktop', 'settings.openTaskManagerInFloatingLayerOnDesktopDesc']) {
        assert.ok(typeof messages[key] === 'string' && messages[key].trim(), `${locale} is missing ${key}`);
    }
}
assert.match(zh['settings.openTaskManagerInFloatingLayerOnDesktopDesc'], /悬浮层/);
assert.match(zh['settings.openTaskManagerInFloatingLayerOnDesktopDesc'], /页签/);
assert.match(en['settings.openTaskManagerInFloatingLayerOnDesktopDesc'], /floating layer/i);
assert.match(en['settings.openTaskManagerInFloatingLayerOnDesktopDesc'], /tab/i);

assert.match(index, /openTaskHorizonManager\(options = \{\}\) \{[\s\S]*?globalThis\.__taskHorizonOpenManagerEntry[\s\S]*?return this\.openTaskHorizonTab\(\);/, 'all desktop entries must go through the mode-aware manager opener and fall back to the legacy tab opener');
assert.match(index, /closeTaskHorizonTabs\(\) \{[\s\S]*?getAllTabs\(CUSTOM_TAB_ID\)[\s\S]*?parent\.removeTab\(tab\.id, false, false\)/, 'switching to the floating host must close all managed task tabs');
assert.match(index.slice(index.indexOf('langKey: COMMAND_OPEN_TASK_HORIZON'), index.indexOf('const quickAddCommand', index.indexOf('langKey: COMMAND_OPEN_TASK_HORIZON'))), /this\.openTaskHorizonManager\(\)/, 'the shortcut command must use the mode-aware opener');
assert.ok((index.match(/await this\.openTaskHorizonManager\(\{ awaitInitialLoad: true \}\)/g) || []).length >= 2, 'AI task-manager actions must wait for the chosen host to become ready');

assert.match(runtime, /function __tmIsDesktopOverlayEnabled\(\) \{[\s\S]*?desktopOpenInOverlay === true[\s\S]*?Storage\.get\('tm_desktop_open_in_overlay'/, 'runtime must derive overlay availability from the saved setting on desktop only and read the local snapshot before settings finish loading');
assert.match(runtime, /function __tmActivateDesktopOverlayHost\(\) \{[\s\S]*?__tmEnsureDesktopOverlayHost\(\)[\s\S]*?__tmSetMount\(host\)/, 'overlay activation must use the dedicated host and mount it explicitly');
assert.match(runtime, /function __tmEnsureMount\(\) \{[\s\S]*?if \(__tmIsOverlayHost\(\)\) return;[\s\S]*?if \(!__tmMountEl && __tmIsDesktopOverlayEnabled\(\)\) return;/, 'overlay mode must not fall back to discovering or creating a task tab');
assert.match(runtime, /function __tmEnsureMount\(\) \{[\s\S]*?if \(__tmIsOverlayHost\(\)\) return;/, 'the current overlay mount must not be overwritten by tab discovery');
assert.match(runtime, /if \(__tmIsOverlayRootElement\(el\) \|\| __tmIsTabRootElement\(el\)\) return 'tab';/, 'the floating host must share the desktop main-window view state with the tab host');
assert.match(runtime, /if \(__tmIsOverlayHost\(\) && mountEl && mountEl !== document\.body\) \{[\s\S]*?state\.modal\.parentElement === mountEl/, 'visibility checks must accept the floating host');
assert.match(runtime, /__tmIsOverlayHost\(\) && __tmIsPluginVisibleNow\(\)/, 'auto-refresh host activity must include the floating host');
assert.match(runtime, /const overlayActive = \(\(\) => \{[\s\S]*?__tmIsOverlayHost\(\) && __tmIsPluginVisibleNow\(\)/, 'activation checks must treat the floating host as active');
assert.match(runtime, /async function __tmOpenManagerEntry\(entryOptions = \{\}\) \{[\s\S]*?return openManager\(options\);[\s\S]*?globalThis\.__taskHorizonOpenManagerEntry = __tmOpenManagerEntry/, 'a single global manager-entry wrapper must be exported');
assert.match(lifecycle, /const desktopOverlayAllowed = \(\) => !runtimeMobile[\s\S]*?!\(fromTaskHorizonMount && __tmIsDockHost\(\)\)[\s\S]*?const desktopOverlayPreferred = desktopOverlayAllowed\(\);[\s\S]*?if \(!desktopOverlayPreferred\) \{[\s\S]*?await __tmEnsureTabOpened\(\);/, 'host choice must prefer overlay for desktop entries, leave Dock mounts alone, and keep the default tab opener ahead of settings loading');
assert.match(lifecycle, /if \(desktopOverlayPreferred\) \{[\s\S]*?if \(__tmIsDockHost\(\)\) \{[\s\S]*?__tmActivateDesktopOverlayHost\(\);/, 'opening the desktop main view from an active Dock must switch host before restoring its session');
assert.match(lifecycle, /const desktopOverlayWanted = desktopOverlayAllowed\(\);[\s\S]*?if \(desktopOverlayWanted\) \{[\s\S]*?__tmActivateDesktopOverlayHost\(\);[\s\S]*?\} else if \(shouldEnsureDesktopTab && desktopOverlayPreferred && \(!options \|\| !options\.skipEnsureTabOpened\)\) \{[\s\S]*?await __tmEnsureTabOpened\(\);/, 'settings loaded from another source must reconcile the host decision after loading');
assert.match(lifecycle, /if \(desktopOverlayActive\) \{[\s\S]*?__tmCloseDesktopTaskTabsSoon\(\);[\s\S]*?__tmNotifyDesktopOverlayLifecycle\('overlay-rendered'\)/, 'task tabs must be closed after the floating host has rendered');
assert.match(lifecycle, /openManager\(\{ skipEnsureTabOpened: true, preserveViewMode: true, fromTaskHorizonMount: true \}\)/, 'only explicit host mounts may bypass the floating-layer entry decision');
assert.doesNotMatch(entrances, /__tmEnsureTabOpened\(1800\)[\s\S]{0,180}__tmOpenManagerFromTopbarEntry\(\{ skipEnsureTabOpened: true \}\)/, 'top-bar clicks must not force a tab before the host choice');
assert.match(entrances, /Promise\.resolve\(\)\.then\(\(\) => __tmOpenManagerFromTopbarEntry\(\)\)/, 'top-bar clicks must use the common manager entry');

assert.match(render, /\+ \(__tmMountEl && !__tmIsOverlayHost\(\) \? ' tm-modal--tab' : ''\)/, 'the floating host must not receive the tab-specific layout class');
assert.match(render, /\+ \(__tmIsOverlayHost\(\) \? ' tm-modal--overlay' : ''\)/, 'the floating host must mark its modal for explicit overlay styling');
assert.match(render, /const useOverlaySoftSwap = [\s\S]*?nextMountRoot !== document\.body[\s\S]*?&& !__tmIsOverlayHost\(\)/, 'the embedded soft-swap geometry must never be applied to the viewport-fixed floating host');
assert.match(styles, /\.tm-modal \{[\s\S]*?position: fixed;[\s\S]*?width: 100vw;[\s\S]*?height: 100vh;[\s\S]*?background: var\(--tm-modal-overlay\);[\s\S]*?z-index: 100001;/, 'the base modal must remain the viewport-wide floating backdrop');
assert.match(styles, /\.tm-overlay-host \{\s*display: contents;\s*\}/, 'the floating host must not introduce a layout box');
assert.match(styles, /\.tm-modal\.tm-modal--tab \{[\s\S]*?position: relative;[\s\S]*?width: 100%;[\s\S]*?background: transparent;/, 'the tab layout override must remain limited to the tab class');

assert.match(closeFlow, /window\.tmClose = function\(event\) \{[\s\S]*?const desktopOverlayRequested = [\s\S]*?__tmIsOverlayHost\(\) \|\| \(__tmIsTabHost\(\) && SettingsStore\?\.data\?\.desktopOpenInOverlay === true\)/, 'closing must know whether it is leaving an overlay or an obsolete tab host');
assert.match(closeFlow, /state\.exportModal = null;[\s\S]*?if \(desktopOverlayRequested\) \{[\s\S]*?__tmSetMount\(null\)[\s\S]*?__tmCloseDesktopTaskTabsSoon\(\)[\s\S]*?__tmRemoveDesktopOverlayHost\(\)/, 'closing the manager must restore the previous mount, remove the floating host and clear obsolete tabs');

const sliceMethod = (source, name) => {
    const start = source.indexOf(`    ${name}(`);
    assert.notEqual(start, -1, `missing method: ${name}`);
    const end = source.indexOf('\n    }\n', source.indexOf('{', start));
    assert.notEqual(end, -1, `missing method end: ${name}`);
    return source.slice(start, end + '\n    }'.length);
};
const sandbox = {
    console: { warn() {} },
    CUSTOM_TAB_ID: 'siyuan-plugin-task-horizon-task-horizon',
    getAllTabs: (type) => sandbox.__tabs.filter(() => type === sandbox.CUSTOM_TAB_ID),
    __tabs: [],
};
vm.createContext(sandbox);
const api = vm.runInNewContext(`({ ${sliceMethod(index, 'openTaskHorizonManager')},\n${sliceMethod(index, 'closeTaskHorizonTabs')} })`, sandbox);

(async () => {
    let mobile = false;
    const calls = [];
    sandbox.__taskHorizonOpenManagerEntry = (options) => {
        calls.push(options);
        return Promise.resolve('overlay-opened');
    };
    api.isRuntimeMobileClient = () => mobile;
    api.openTaskHorizonTab = () => {
        calls.push('legacy-tab');
        return 'tab-opened';
    };

    assert.equal(await api.openTaskHorizonManager({ awaitInitialLoad: true }), 'overlay-opened', 'desktop entries must use the common manager entry');
    assert.deepEqual(calls, [{ awaitInitialLoad: true }]);

    mobile = true;
    calls.length = 0;
    assert.equal(api.openTaskHorizonManager({ awaitInitialLoad: true }), 'tab-opened', 'mobile entries must keep the existing behavior');
    assert.deepEqual(calls, ['legacy-tab']);

    mobile = false;
    calls.length = 0;
    delete sandbox.__taskHorizonOpenManagerEntry;
    assert.equal(api.openTaskHorizonManager(), 'tab-opened', 'without the main runtime the plugin must fall back to the legacy tab opener');
    assert.deepEqual(calls, ['legacy-tab']);

    const removals = [];
    sandbox.__tabs = [
        { id: 'tab-a', parent: { removeTab: (...args) => removals.push(args) } },
        { id: 'tab-b', parent: { removeTab: (...args) => removals.push(args) } },
    ];
    sandbox.__taskHorizonTabElement = {};
    assert.equal(api.closeTaskHorizonTabs(), 2);
    assert.deepEqual(removals, [
        ['tab-a', false, false],
        ['tab-b', false, false],
    ]);
    assert.equal(sandbox.__taskHorizonTabElement, null);

    const handlerSource = actions.match(/    window\.updateDesktopOpenInOverlay = async function\(enabled\) \{[\s\S]*?\n    \};/)?.[0];
    assert.ok(handlerSource, 'the desktop floating-layer settings handler must exist');
    const handlerSandbox = {
        window: {},
        state: { settingsModal: {} },
        SettingsStore: { data: { desktopOpenInOverlay: false }, save: async () => { handlerSandbox.saved += 1; } },
        showSettings: () => { handlerSandbox.rerendered += 1; },
        __tmDesktopOverlayReloadPending: false,
        __tmDesktopOverlayReloadScheduled: false,
        saved: 0,
        rerendered: 0,
    };
    vm.runInNewContext(handlerSource, handlerSandbox);
    await handlerSandbox.window.updateDesktopOpenInOverlay(true);
    assert.equal(handlerSandbox.SettingsStore.data.desktopOpenInOverlay, true);
    assert.equal(handlerSandbox.__tmDesktopOverlayReloadPending, true, 'enabling the switch must arm the reload-on-close behavior');
    assert.equal(handlerSandbox.saved, 1, 'the toggle must persist the selected value');
    assert.equal(handlerSandbox.rerendered, 1, 'an open settings screen must refresh the switch state');
    await handlerSandbox.window.updateDesktopOpenInOverlay(false);
    assert.equal(handlerSandbox.SettingsStore.data.desktopOpenInOverlay, false);
    assert.equal(handlerSandbox.__tmDesktopOverlayReloadPending, false, 'turning the switch back off before closing must cancel the reload');
    assert.equal(handlerSandbox.saved, 2);
    assert.match(actions, /state\.settingsSectionJump = null;\s*__tmScheduleSiyuanReloadAfterSettingsClose\(\);/, 'closing the settings page must schedule the pending SiYuan reload');
    assert.match(actions, /function __tmScheduleSiyuanReloadAfterSettingsClose\(\) \{[\s\S]*?SettingsStore\.syncToLocal\?\.\(\)[\s\S]*?window\.location\.reload\(\)/, 'reloading must happen only after persisting the setting locally');
    assert.match(zh['settings.openTaskManagerInFloatingLayerOnDesktopDesc'], /思源重载/);
    assert.match(en['settings.openTaskManagerInFloatingLayerOnDesktopDesc'], /reloads SiYuan/i);

    const reloadSource = actions.match(/    function __tmScheduleSiyuanReloadAfterSettingsClose\(\) \{[\s\S]*?\n    \}/)?.[0];
    assert.ok(reloadSource, 'the reload-on-close scheduler must exist');
    const reloadSandbox = {
        window: { location: { reload: () => { reloadSandbox.reloads += 1; } } },
        SettingsStore: { syncToLocal: () => { reloadSandbox.syncs += 1; } },
        setTimeout: (callback) => { reloadSandbox.timers.push(callback); return 1; },
        __tmDesktopOverlayReloadPending: true,
        __tmDesktopOverlayReloadScheduled: false,
        syncs: 0,
        reloads: 0,
        timers: [],
    };
    vm.runInNewContext(reloadSource, reloadSandbox);
    reloadSandbox.__tmScheduleSiyuanReloadAfterSettingsClose();
    reloadSandbox.timers.forEach((callback) => callback());
    assert.equal(reloadSandbox.syncs, 1, 'closing must write the setting to local storage before reloading');
    assert.equal(reloadSandbox.reloads, 1, 'closing the settings page after enabling must reload SiYuan once');
    assert.equal(reloadSandbox.__tmDesktopOverlayReloadPending, false);
    reloadSandbox.timers = [];
    reloadSandbox.__tmScheduleSiyuanReloadAfterSettingsClose();
    reloadSandbox.timers.forEach((callback) => callback());
    assert.equal(reloadSandbox.reloads, 1, 'a repeated close call must not schedule another reload');
    console.log('Desktop floating-layer contract and entry behavior tests passed');
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
