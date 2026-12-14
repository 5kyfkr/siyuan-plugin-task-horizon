'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');
const messages = require('../i18n/zh-CN.json');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/task-horizon/main/shell/72-shell-entrances-and-native-doc-hooks.js'), 'utf8').replace(/\r\n/g, '\n');
const start = source.indexOf('    function __tmBindDocGroupMenuEntry() {');
const end = source.indexOf('\n    }\n', start);
assert.ok(start >= 0 && end > start, 'missing document menu binding');
const bindSource = source.slice(start, end + '\n    }\n'.length);

const handlers = new Map();
const menuItems = [];
const blockCalls = [];
const dialogCalls = [];
let docIds = ['20261015000000-aaaaaaa'];
const bus = {
    on(name, handler) { handlers.set(name, handler); },
    off() {},
};
const context = vm.createContext({
    console,
    hint() {},
    __tmIsAiFeatureEnabled: () => false,
    __tmTryCollectDocIdsFromElements: () => docIds.slice(),
    __tmAddOtherBlocksToSourceDocGroupFromMenu: async (ids, options) => {
        blockCalls.push({ ids: ids.slice(), options });
        return { added: 1, existed: 0, group: { id: 'work' } };
    },
    __tmResolveProtyleElement: () => null,
    __tmEnsureAiRuntimeLoaded: async () => true,
    __tmAddMoveBlockToDailyNoteMenuItem() {},
    __tmCollectOtherBlockIdsFromElements: () => [],
    __tmCollectSelectedBlockIdsFromProtyle: () => [],
    __tmResolveAnyBlockIdFromElement: () => '',
    __tmResolveNativeDocTaskBlockId: () => '',
    __tmRememberNativeDocCheckboxPreviousState() {},
    __tmHost: { getEventBus: () => bus },
    __tmRuntimeEvents: {
        onEventBus(name, handler) { handlers.set(name, handler); },
        offEventBus() {},
    },
});
context.window = context;
context.globalThis = context;
context.tmOpenAddOtherBlocksToGroupDialog = async (ids) => { dialogCalls.push(ids.slice()); };
vm.runInContext(`
    let __tmDocMenuEventBus = null;
    let __tmEditorTitleIconMenuHandler = null;
    let __tmContentMenuHandler = null;
    let __tmDocTreeMenuHandler = null;
    let __tmBlockIconMenuHandler = null;
    let __tmLastRightClickedTitleProtyle = null;
    let __tmLastRightClickedTitleAtMs = 0;
${bindSource}
    globalThis.__testBindDocGroupMenuEntry = __tmBindDocGroupMenuEntry;
`, context);
context.__testBindDocGroupMenuEntry();

function openMenu(type) {
    menuItems.length = 0;
    handlers.get('open-menu-doctree')({
        detail: { type, menu: { addItem(item) { menuItems.push(item); } }, elements: [{}] },
    });
    return menuItems.slice();
}
function openTitleMenu() {
    menuItems.length = 0;
    handlers.get('click-editortitleicon')({
        detail: {
            menu: { addItem(item) { menuItems.push(item); } },
            data: { id: docIds[0] },
            protyle: { block: { rootID: docIds[0] } },
        },
    });
    return menuItems.slice();
}

(async () => {
    const singleDocId = docIds[0];
    const treeItems = openMenu('doc');
    const treeOtherBlocks = treeItems.find(item => item.label === messages['settings.addToOtherBlockTabs']);
    assert.ok(treeOtherBlocks, 'a single tree document must expose Add to Other Blocks tab');
    assert.equal(treeItems.filter(item => item.label === messages['settings.addToOtherBlockTabs']).length, 1);
    await treeOtherBlocks.click();
    assert.equal(blockCalls.length, 1);
    assert.deepEqual(Array.from(blockCalls[0].ids), [singleDocId],
        'the tree document entry adds the document to its own source-group tab');
    assert.equal(blockCalls[0].options.docId, singleDocId);
    assert.equal(dialogCalls.length, 0);

    const titleItems = openTitleMenu();
    assert.ok(titleItems.some(item => item.label === messages['settings.addToOtherBlockTabs']),
        'the in-document title menu must retain the same entry');

    docIds = ['20261015000000-aaaaaaa', '20261015000000-bbbbbbb'];
    const selectedItems = openMenu('docs');
    const selectedOtherBlocks = selectedItems.find(item => item.label === messages['task.addTheSelectedBlocksToOtherBlockTabs']);
    assert.ok(selectedOtherBlocks, 'multiple selected tree documents must expose the bulk entry');
    await selectedOtherBlocks.click();
    assert.deepEqual(dialogCalls.map(ids => Array.from(ids)), [docIds], 'bulk document additions choose one target document group');
    assert.equal(blockCalls.length, 1, 'bulk additions do not guess one source document group');

    console.log('Document tree Other Blocks menu: single-document parity and bulk selection passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
