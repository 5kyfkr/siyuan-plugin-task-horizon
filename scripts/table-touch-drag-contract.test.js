'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const runtime = fs.readFileSync(path.join(root, 'src/task-horizon/main/20-api-and-runtime-services.js'), 'utf8');
const dialogs = fs.readFileSync(path.join(root, 'src/task-horizon/main/30-dialogs-and-ui-foundation.js'), 'utf8');
const listBody = fs.readFileSync(path.join(root, 'src/task-horizon/main/render/42-render-list-and-checklist-body.js'), 'utf8');
const tableHelpers = fs.readFileSync(path.join(root, 'src/task-horizon/main/render/40-render-list-context-helpers.js'), 'utf8');

assert.match(
    runtime,
    /const __tmHasTouchInputCapability = \(\) => \{[\s\S]*navigator\?\.maxTouchPoints[\s\S]*pointer: coarse/,
    'desktop tablet mode must detect touch input capability',
);
assert.match(
    runtime,
    /const __tmShouldUseCustomTouchTaskDrag = \(\) => \{[\s\S]*return kind !== 'desktop-browser' \|\| __tmHasTouchInputCapability\(\);/,
    'touch-capable desktop mode must use the custom touch drag path',
);

const checklistPointerStart = dialogs.indexOf('function __tmIsTouchLikeChecklistPointer');
const checklistPointerEnd = dialogs.indexOf('function __tmResolveTouchTaskDragSource', checklistPointerStart);
assert.ok(checklistPointerStart >= 0 && checklistPointerEnd > checklistPointerStart, 'checklist pointer classifier must exist');
const checklistPointer = dialogs.slice(checklistPointerStart, checklistPointerEnd);
assert.match(checklistPointer, /if \(pType === 'touch' \|\| pType === 'pen'\) return true;/, 'touch and pen pointers must use long press');
assert.match(checklistPointer, /if \(pType === 'mouse'\) return false;/, 'mouse pointers must keep desktop drag behavior');

assert.match(listBody, /const touchDragAttr = __tmShouldUseCustomTouchTaskDrag\(\)[\s\S]*?data-tm-pointerdown-action="task-drag"/);
for (const [desktop, touch] of [[true, false], [true, true], [false, true]]) {
    const attrs = vm.runInNewContext(tableHelpers + '\n__tmBuildTableTaskDragAttrs()', {
        __tmShouldUseDesktopTaskDragLogic: () => desktop,
        __tmShouldUseCustomTouchTaskDrag: () => touch,
    });
    assert.ok(attrs.includes(`draggable="${desktop}"`));
    assert.equal(attrs.includes('ondragstart="tmDragTaskStart('), desktop);
    assert.equal(attrs.includes('ondragend="tmDragTaskEnd('), desktop);
    assert.equal(attrs.includes('data-tm-pointerdown-action="task-drag"'), touch);
}
const shell = fs.readFileSync(path.join(root, 'src/task-horizon/main/render/45-render-shell-controls-and-resize.js'), 'utf8');
assert.match(shell, /'task-drag': \(event, element\) => \{ window\.tmTaskTouchDragStart\(event, taskId\(element\), element\); \}/);
assert.match(dialogs, /const longPressMs = 1000;/, 'checklist touch drag must keep the 1000ms hold threshold');

console.log('table touch drag contract tests passed');
