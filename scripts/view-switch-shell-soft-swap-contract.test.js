'use strict';

// A whole-shell replacement must leave the outgoing shell visible until the
// replacement is mounted; otherwise mobile WebViews can flash a white frame.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const viewSwitch = read('src/task-horizon/main/render/47-render-side-panels-and-view-switching.js');
const loader = read('src/task-horizon/main/task-runtime/53c-document-loader-runtime.js');
const shortcut = read('src/task-horizon/main/38-shortcut-core.js');

const wrapperStart = viewSwitch.indexOf('function __tmRenderPreservingCalendarSideDock()');
const wrapperEnd = viewSwitch.indexOf('function __tmSyncPersistentSideDocksAfterViewSwitch', wrapperStart);
assert.ok(wrapperStart >= 0 && wrapperEnd > wrapperStart, 'group-switch render wrapper must exist');
const wrapper = viewSwitch.slice(wrapperStart, wrapperEnd);
assert.match(wrapper, /const previousShell = state\.__tmPreserveShellDuringViewSwitchRender === true;/,
    'the wrapper must remember the caller shell-preservation state');
assert.match(wrapper, /state\.__tmPreserveShellDuringViewSwitchRender = true;[\s\S]*?try \{[\s\S]*?render\(\);[\s\S]*?finally \{[\s\S]*?state\.__tmPreserveShellDuringViewSwitchRender = previousShell;/,
    'group switches must keep the outgoing shell mounted and restore the state afterward');
assert.match(loader, /const retainShell = \(__tmIsBoardScopePending\(\) \|\| afterSync \|\| loadSync\?\.syncing[\s\S]*?sourceLabel === 'shortcut' \|\| !!state\.__tmBoardSnapshotPreview\) && !!modal\?\.isConnected;/,
    'a live preview refresh and non-combo shortcut opening must use the same soft shell swap');
assert.match(loader, /const previousVerifiedShell = state\.__tmPreserveShellDuringViewSwitchRender === true;[\s\S]*?state\.__tmPreserveShellDuringViewSwitchRender = true;[\s\S]*?try \{ renderLoadedState\('verified-snapshot'\); \} finally \{[\s\S]*?state\.__tmPreserveShellDuringViewSwitchRender = previousVerifiedShell;/,
    'verified-snapshot full renders must also keep the outgoing shell mounted');
assert.equal((shortcut.match(/__tmRenderPreservingCalendarSideDock\(\)/g) || []).length, 2,
    'shortcut snapshot paint and rollback must preserve the outgoing shell');

console.log('view switch shell soft-swap contract passed');
