'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const shortcut = read('src/task-horizon/main/38-shortcut-core.js');
const loader = read('src/task-horizon/main/task-runtime/53c-document-loader-runtime.js');
const shellLifecycle = read('src/task-horizon/main/shell/80-shell-lifecycle.js');
const snapshotRead = loader.indexOf('const canTrySnapshotPreview =');
const missing = loader.indexOf('showColdTargetLoadingShell();', snapshotRead);
const query = loader.indexOf("readStage = 'flush-sql';", missing);
const helper = loader.indexOf('const showColdTargetLoadingShell = () => {');

assert.ok(missing > 0 && query > missing,
    'the target loading shell must be shown after a snapshot miss and before the heavy SQL read');
assert.ok(helper > 0 && helper < missing, 'the cold target loading-shell helper must exist');
const body = loader.slice(helper, loader.indexOf('\n        };', helper) + 11);
assert.match(body, /options\?\.showTargetLoadingShell !== true/,
    'the target view shell is opt-in so background and preview verification loads stay silent');
assert.match(body, /__tmSetInlineLoading\(true, \{ token, styleKind: 'skeleton', delayMs: 0 \}\);/,
    'the target view must show a deterministic skeleton inside the view rather than an old-view spinner');
assert.match(body, /renderDocumentShell\(true\)/, 'the target loading shell must retain the previous shell');
const renderShell = loader.slice(loader.indexOf('const renderDocumentShell ='), loader.indexOf('const renderLoadedState ='));
assert.match(renderShell, /if \(retainShell\) state\.__tmPreserveShellDuringViewSwitchRender = true;[\s\S]*?render\(\)[\s\S]*?finally[\s\S]*?state\.__tmPreserveShellDuringViewSwitchRender = previousShell;/,
    'the shared soft swap must restore the previous preservation flag even on failure');
assert.doesNotMatch(loader, /boardLog|__tmMobileBoardLoadLog|mobile-board-load-log/,
    'production loading paths must not retain diagnostic logging');
assert.doesNotMatch(body, /\bsnapshotFirstRenderCommitted\b/,
    'the outer loading-shell helper must not capture a readDocuments-local variable');
assert.match(shortcut, /source: 'shortcut', showInlineLoading: true,[\s\S]*?showTargetLoadingShell: true,/,
    'non-combo shortcut opening must opt into the in-view loading shell');
assert.match(shellLifecycle, /if \(showMobileKanbanSkeleton\) \{\s*\/\/[^\n]*\n(?:\s*\/\/[^\n]*\n)*\s*__tmSetInlineLoading\(true, \{ token, styleKind: 'skeleton', delayMs: 0 \}\);/,
    'the first full-screen opening frame must already carry its skeleton instead of a blank shell');

console.log('shortcut cold-load in-view skeleton contract passed');
