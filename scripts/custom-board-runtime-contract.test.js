'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8').replace(/\r\n/g, '\n');
const runtimeSource = read('src/task-horizon/main/35-custom-board-runtime.js');
const topbarControlsSource = read('src/task-horizon/main/render/45-render-shell-controls-and-resize.js');
const loaderSource = read('src/task-horizon/main/task-runtime/53c-document-loader-runtime.js');
const detailOpenSource = read('src/task-horizon/main/task-runtime/53-list-render-and-document-loader.js');
const projectionSource = read('src/task-horizon/main/task-runtime/51-whiteboard-and-link-runtime.js');
const storeSource = read('src/task-horizon/main/10-stores-rules-and-cache.js');
const appearanceSource = read('src/task-horizon/main/settings/61-settings-appearance-and-import.js');
const settingsScreenSource = read('src/task-horizon/main/settings/60-settings-screen.js');
const settingsActionsSource = read('src/task-horizon/main/settings/70-doc-group-and-settings-actions.js');
const servicesSource = read('src/task-horizon/main/20-api-and-runtime-services.js');
const kanbanRenderSource = read('src/task-horizon/main/render/43-render-timeline-kanban-calendar-body.js');
const stylesSource = read('task-horizon.css');
const sceneContextSource = read('src/task-horizon/main/render/41-render-scene-context.js');
const renderRuntimeSource = read('src/task-horizon/main/40-render-runtime.js');
const shortcutCoreSource = read('src/task-horizon/main/38-shortcut-core.js');
const docTabsSource = read('src/task-horizon/main/30-dialogs-and-ui-foundation.js');
const detailRuntimeSource = read('src/task-horizon/main/task-runtime/52-task-detail-runtime.js');
const viewSwitchSource = read('src/task-horizon/main/render/47-render-side-panels-and-view-switching.js');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
const combinedRuntimeSource = manifest.scripts
    .map((script) => read(`src/task-horizon/${script}`))
    .join('\n');
assert.doesNotThrow(() => new vm.Script(combinedRuntimeSource, { filename: 'task-horizon.main.js' }),
    'manifest fragments must parse when loaded in plugin order');

const groupDocs = {
    all: ['doc-a1', 'doc-b1', 'doc-b-tab', 'doc-b-child', 'doc-c1'],
    groupA: ['doc-a1'],
    groupB: ['doc-b1', 'doc-b-tab', 'doc-b-child'],
};
const context = {
    console,
    Map,
    Set,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Math,
    Date,
    Promise,
    setTimeout,
    clearTimeout,
    SettingsStore: {
        data: {
            currentGroupId: 'groupA',
            docGroups: [
                { id: 'groupA', name: 'A' },
                { id: 'groupB', name: 'B' },
            ],
            docTabCustomGroups: [
                {
                    id: 'tab-b',
                    docGroupId: 'groupB',
                    entries: [
                        { id: 'doc-b-tab', includeChildren: true },
                    ],
                },
            ],
        },
    },
    state: { allDocuments: [], taskTree: [] },
    __tmT: (key) => key,
    __tmNormalizeEnabledViews: (views) => Array.from(new Set((Array.isArray(views) ? views : []).map(String))),
    __tmNormalizeHexColor: (value, fallback = '') => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value).toLowerCase() : fallback,
    __tmNormalizeDocScopeDocIds: (ids) => Array.from(new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean))),
    __tmIsLikelyBlockId: () => true,
    __tmResolveDocGroupName: (group) => group.name,
    __tmExpandDocTabCustomGroup: (group) => new Map([
        ['doc-b-tab', { direct: true }],
        ['doc-b-child', { direct: false }],
        ['doc-a1', { direct: false }],
    ]),
    resolveDocIdsFromGroups: async ({ groupId }) => groupDocs[groupId] || [],
};
context.window = context;
context.globalThis = context;
vm.createContext(context);
vm.runInContext("function __tmBuildDocTabCustomGroupActiveId(id) { return `__tm_doc_tab_group__:${encodeURIComponent(String(id || ''))}`; } function __tmNormalizeWhiteboardSequenceScope(scope) { return String(scope || '').toLowerCase() === 'tabgroup' ? 'tabGroup' : (String(scope || '').toLowerCase() === 'global' ? 'global' : 'document'); }", context);
vm.runInContext(runtimeSource, context, { filename: '35-custom-board-runtime.js' });

{
    const settings = context.SettingsStore.data;
    const card = { docId: 'doc', parentTaskId: 'root', content: 'original' };
    const group = { links: [], placedTaskIds: {}, detachedChildren: {} };
    context.WhiteboardStore = { loaded: false, data: { cards: { child: card }, links: [] } };
    const signature = () => vm.runInContext('__tmBuildCustomBoardProjectionCacheSignature({ boards: [] })', context);
    const disabled = signature();
    card.parentTaskId = 'other';
    assert.ok(disabled && disabled === signature(), 'disabled sequences ignore whiteboard data');
    Object.assign(settings, { whiteboardSequenceMode: true, whiteboardLinks: [], whiteboardPlacedTaskIds: {},
        whiteboardDetachedChildren: {}, whiteboardGlobalBoardsByGroup: { group } });
    let previous = disabled;
    const changed = () => {
        const next = signature();
        assert.ok(next && next !== previous, 'each sequence input must invalidate the projection in place');
        previous = next;
    };
    changed();
    card.content = 'edited';
    group.drawings = [{ points: [1, 2] }];
    assert.equal(signature(), previous, 'drawing data and card titles are not sequence inputs');
    card.parentTaskId = 'root'; changed();
    card.docId = 'new-doc'; changed();
    settings.whiteboardLinks.push({ from: 'root', to: 'child' }); changed();
    context.WhiteboardStore.loaded = true; changed();
    context.WhiteboardStore.data.links.push({ from: 'a', to: 'b' }); changed();
    settings.whiteboardPlacedTaskIds.root = true; changed();
    settings.whiteboardDetachedChildren.child = { detached: true }; changed();
    settings.whiteboardSequenceScope = 'global'; changed();
    group.links.push({ from: 'child', to: 'other' }); changed();
    group.placedTaskIds.child = true; changed();
    group.detachedChildren.child = { detached: true }; changed();
    for (const key of ['whiteboardSequenceMode', 'whiteboardLinks', 'whiteboardPlacedTaskIds', 'whiteboardDetachedChildren',
        'whiteboardGlobalBoardsByGroup', 'whiteboardSequenceScope']) delete settings[key];
    delete context.WhiteboardStore;
}

const migrationStart = storeSource.indexOf('    function __tmNormalizeCustomBoardGroupMode(');
const migrationEnd = storeSource.indexOf('    // 设置存储', migrationStart);
assert.ok(migrationStart >= 0 && migrationEnd > migrationStart, 'missing custom-board settings migration');
vm.runInContext(storeSource.slice(migrationStart, migrationEnd), context, { filename: 'custom-board-settings-migration.js' });
const normalizeViewsStart = servicesSource.indexOf('    const __tmNormalizeEnabledViews =');
const normalizeViewsEnd = servicesSource.indexOf('\n    const __tmGetEnabledViews =', normalizeViewsStart);
assert.ok(normalizeViewsStart >= 0 && normalizeViewsEnd > normalizeViewsStart, 'missing enabled-view normalizer');
const viewOrderProbe = vm.createContext({});
vm.runInContext(`
    const __TM_ALL_VIEWS = ${JSON.stringify(
        ['list', 'checklist', 'timeline', 'kanban', 'comboBoard', 'calendar', 'whiteboard'].map((id) => ({ id }))
    )};
    ${servicesSource.slice(normalizeViewsStart, normalizeViewsEnd)}
    globalThis.normalizeViewOrder = __tmNormalizeEnabledViews;
`, viewOrderProbe, { filename: 'view-order-normalizer.js' });
assert.deepEqual(
    Array.from(viewOrderProbe.normalizeViewOrder(['whiteboard', 'list', 'kanban', 'list'])),
    ['whiteboard', 'list', 'kanban'],
    'view normalization must preserve stored order while removing duplicates'
);
context.SettingsStore.data.customBoardSets = [];
assert.equal(vm.runInContext('__tmCanCreateAdditionalCustomBoardSet()', context), true,
    'free users may create their first combination board');
context.SettingsStore.data.customBoardSets = [{ id: 'set-free', name: 'Free', boards: [] }];
delete context.tmLicenseHasFeature;
assert.equal(vm.runInContext('__tmCanCreateAdditionalCustomBoardSet()', context), false,
    'free users cannot create a second combination board');
context.tmLicenseHasFeature = () => true;
assert.equal(vm.runInContext('__tmCanCreateAdditionalCustomBoardSet()', context), true,
    'full-feature users may create additional combination boards');
context.SettingsStore.data.customBoardSets = [];

(async () => {
    let licenseLoadCalls = 0;
    context.SettingsStore.data.customBoardSets = [{ id: 'set-free', name: 'Free', boards: [] }];
    context.tmLicenseHasFeature = () => false;
    context.tmGetLicenseState = () => ({ loaded: true, active: false });
    context.tmLicenseLoad = async () => { licenseLoadCalls += 1; };
    assert.equal(await vm.runInContext('__tmCanCreateAdditionalCustomBoardSetAfterLicenseCheck()', context), false,
        'a loaded free license must be rejected immediately');
    assert.equal(licenseLoadCalls, 0, 'a loaded free license must not trigger another slow license read');
    context.tmGetLicenseState = () => ({ loaded: false, active: false });
    context.tmLicenseLoad = async () => {
        licenseLoadCalls += 1;
        context.tmLicenseHasFeature = () => true;
    };
    assert.equal(await vm.runInContext('__tmCanCreateAdditionalCustomBoardSetAfterLicenseCheck()', context), true,
        'an unloaded license may be loaded once before entitlement is rejected');
    assert.equal(licenseLoadCalls, 1);
    context.SettingsStore.data.customBoardSets = [
        { id: 'set-first', name: 'First', boards: [] },
        { id: 'set-second', name: 'Second', boards: [] },
    ];
    context.SettingsStore.data.activeCustomBoardSetId = 'set-second';
    context.tmGetLicenseState = () => ({ loaded: true, active: false, features: [] });
    assert.equal(vm.runInContext('__tmGetActiveCustomBoardSet().id', context), 'set-first',
        'an expired or free license must enter only the first board set');
    assert.equal(vm.runInContext('__tmCanAccessCustomBoardSetIndex(1)', context), false,
        'an expired or free license must not access the second board set');
    context.tmGetLicenseState = () => ({ loaded: true, active: true, features: ['pro'] });
    assert.equal(vm.runInContext('__tmGetActiveCustomBoardSet().id', context), 'set-second',
        'an active full-feature license may access later board sets');
    assert.equal(vm.runInContext('__tmCanAccessCustomBoardSetIndex(1)', context), true);
    const boardSetTopbarUpdates = [];
    context.escSq = (value) => String(value || '').replace(/'/g, "\\'");
    context.__tmUpdateTopbarSelectValueInPlace = (...args) => {
        boardSetTopbarUpdates.push(args);
        return true;
    };
    assert.equal(vm.runInContext('__tmRefreshCustomBoardSetTopbarSelection()', context), true,
        'a custom-board selection refresh must update the shared topbar select');
    const boardSetTopbarUpdate = boardSetTopbarUpdates.at(-1);
    assert.equal(boardSetTopbarUpdate[0], 'tmTopbarCustomBoardSetSelect');
    assert.equal(boardSetTopbarUpdate[1], 'set-second');
    assert.equal(boardSetTopbarUpdate[2], 'Second');
    assert.deepEqual(
        JSON.parse(JSON.stringify(boardSetTopbarUpdate[3])).map((option) => [option.value, option.selected]),
        [['set-first', false], ['set-second', true]],
        'the refreshed board-set menu must reflect the newly active board and preserve all choices',
    );
    const loadBoard = context.__tmReloadCustomBoardTasks;
    let reloads = 0;
    context.__tmReloadCustomBoardTasks = async () => { reloads++; };
    context.document = { querySelector: () => null };
    context.state.viewMode = 'comboBoard';
    assert.equal(context.__tmEnforceCustomBoardSetAccess(), false);
    assert.equal(reloads, 0, 'unchanged access must not replace the current projection');
    context.tmGetLicenseState = () => ({ loaded: true, active: false, features: [] });
    assert.equal(context.__tmEnforceCustomBoardSetAccess(), true);
    assert.equal(context.SettingsStore.data.activeCustomBoardSetId, 'set-first');
    assert.equal(reloads, 1, 'a restricted selection must still reload the accessible set');
    assert.equal(context.__tmEnforceCustomBoardSetAccess(), false);
    assert.equal(reloads, 1);
    assert.equal(boardSetTopbarUpdates.at(-1)[3].length, 1);
    context.__tmReloadCustomBoardTasks = loadBoard;
    context.tmGetLicenseState = () => ({ loaded: true, active: true, features: ['pro'] });
    delete context.state.viewMode;
    context.HTMLElement = class HTMLElement {};
    context.document = { getElementById: () => null };
    context.tmOpenCustomBoardSetManager = () => {};
    context.render = () => {};
    let boardSetOrderSaves = 0;
    context.SettingsStore.save = async () => { boardSetOrderSaves += 1; };
    context.SettingsStore.data.customBoardSets = [
        { id: 'set-a', name: 'A', boards: [] },
        { id: 'set-b', name: 'B', boards: [] },
        { id: 'set-c', name: 'C', boards: [] },
    ];
    context.SettingsStore.data.activeCustomBoardSetId = 'set-b';
    assert.equal(await vm.runInContext("tmMoveCustomBoardSet('set-c', -1)", context), true);
    assert.deepEqual(
        Array.from(context.SettingsStore.data.customBoardSets, (set) => set.id),
        ['set-a', 'set-c', 'set-b'],
        'moving a board set must change the persisted topbar selector order',
    );
    assert.equal(context.SettingsStore.data.activeCustomBoardSetId, 'set-b',
        'reordering board sets must not switch the active set or reload its tasks');
    assert.equal(boardSetOrderSaves, 1);
    const compositeScopeCache = new Map();
    context.__tmLoadDocScopeCacheStore = async () => null;
    context.__tmGetCachedDocScope = (key) => compositeScopeCache.get(key) || null;
    context.__tmRememberDocScope = (key, docIds, options = {}) => {
        compositeScopeCache.set(key, { key, docIds: docIds.slice(), boardDocIds: options.boardDocIds || {}, boardSequenceScopes: options.boardSequenceScopes || {} });
        return true;
    };
    context.SettingsStore.data.customBoardSets = [{
        id: 'set-cache',
        name: 'Cache',
        boards: [
            { id: 'board-a', name: 'A', scope: { mode: 'groups', groupIds: ['groupA'] } },
            { id: 'board-b', name: 'B', scope: { mode: 'docs', docIds: ['doc-b1'] } },
        ],
    }];
    context.SettingsStore.data.activeCustomBoardSetId = 'set-cache';
    let scopeResolutionCalls = 0;
    context.resolveDocIdsFromGroups = async ({ groupId }) => {
        scopeResolutionCalls += 1;
        return groupDocs[groupId] || [];
    };
    const firstScope = await vm.runInContext('__tmResolveCustomBoardSetDocumentScopes()', context);
    const secondScope = await vm.runInContext('__tmResolveCustomBoardSetDocumentScopes()', context);
    assert.equal(scopeResolutionCalls, 2, 'the combination-board scope must resolve the additional document group needed to map selected documents to their global whiteboards');
    assert.deepEqual(Array.from(firstScope.docIds), ['doc-a1', 'doc-b1']);
    assert.deepEqual(Array.from(secondScope.boardDocIds['board-a']), ['doc-a1']);
    assert.ok(Array.from(compositeScopeCache.values()).some((entry) => entry.boardDocIds?.['board-b']?.includes('doc-b1')),
        'composite combination-board scopes must persist per-board membership through the existing doc-scope cache API');
    assert.ok(Array.from(compositeScopeCache.values()).some((entry) => entry.boardSequenceScopes?.['board-b']?.some((scope) => scope.boardKey === 'groupB' && scope.docIds.includes('doc-b1'))),
        'combination-board document scopes must preserve the owning group key for global whiteboard links');
    assert.equal(vm.runInContext(
        "__tmNormalizeCachedCustomBoardDocIds({ 'board-a': [] }, [{ id: 'board-a' }])",
        context,
    ), null, 'an all-empty persisted scope must not suppress a fresh combination-board scope read');
    context.SettingsStore.data.customBoardSets = [];
    context.SettingsStore.data.activeCustomBoardSetId = '';

    const legacySettings = {
        customBoardFeatureVersion: 0,
        enabledViews: ['list', 'kanban'],
        customBoardSets: [],
        activeCustomBoardSetId: '',
    };
    context.legacySettings = legacySettings;
    assert.equal(vm.runInContext('__tmMigrateCustomBoardFeatureSettings(legacySettings)', context), true);
    assert.ok(legacySettings.enabledViews.includes('comboBoard'),
        'legacy settings must add the combination board after cloud hydration');
    assert.equal(legacySettings.customBoardFeatureVersion, 1);
    assert.equal(legacySettings.viewSwitcherStyle, 'icons',
        'the first custom-board release must switch the compact topbar to icon mode');
    assert.equal(legacySettings.viewSwitcherStyleVersion, 1);
    assert.equal(legacySettings.customBoardGroupMode, 'doc',
        'legacy settings must receive the combination-board grouping default');
    assert.equal(vm.runInContext(`__tmNormalizeCustomBoardGroupMode('invalid')`, context), 'doc',
        'invalid combination-board grouping values must fall back to document grouping');
    assert.match(storeSource, /customBoardGroupMode:\s*'doc'/,
        'combination-board grouping must have a persisted global default');
    assert.match(storeSource, /Storage\.set\('tm_custom_board_group_mode',\s*this\.data\.customBoardGroupMode\)/,
        'the combination-board grouping default must persist to local settings');

    const disabledSettings = {
        customBoardFeatureVersion: 1,
        enabledViews: ['list', 'kanban'],
        customBoardSets: [],
        activeCustomBoardSetId: '',
        customBoardGroupMode: 'doc',
        viewSwitcherStyle: 'text',
        viewSwitcherStyleVersion: 1,
    };
    context.disabledSettings = disabledSettings;
    assert.equal(vm.runInContext('__tmMigrateCustomBoardFeatureSettings(disabledSettings)', context), false);
    assert.ok(!disabledSettings.enabledViews.includes('comboBoard'),
        'an explicit post-migration view choice must not re-enable the combination board');
    assert.ok((storeSource.match(/__tmMigrateCustomBoardFeatureSettings\(this\.data\)/g) || []).length >= 2,
        'custom-board migration must run after cloud hydration and on the local fallback path');
    assert.match(storeSource,
        /enabledViews: \['list', 'checklist', 'timeline', 'kanban', 'comboBoard', 'calendar', 'whiteboard'\]/,
        'combination board must sit beside Kanban so it remains visible in the top switcher');
    assert.match(runtimeSource, /__tmRenderTopbarSelect\(\{[\s\S]*?id: 'tmTopbarCustomBoardSetSelect'/,
        'board-set switching must use the shared Basecoat topbar select');
    assert.match(runtimeSource, /id: 'tmTopbarCustomBoardSetSelect'[\s\S]*?className: 'tm-custom-board-set-select'/,
        'the board-set selector must use its dedicated auto-width control class');
    assert.match(runtimeSource,
        /function __tmBuildCustomBoardSetTopbarOptions\(\)[\s\S]*?function __tmRefreshCustomBoardSetTopbarSelection\(\)[\s\S]*?__tmUpdateTopbarSelectValueInPlace\([\s\S]*?__tmBuildCustomBoardSetTopbarOptions\(\)[\s\S]*?function __tmRenderCustomBoardSetTopbar\(\)/,
        'initial rendering and in-place refresh must share one board-set options builder');
    assert.match(runtimeSource,
        /async function __tmReloadCustomBoardTasks\(\)\s*\{\s*try \{ __tmRefreshCustomBoardSetTopbarSelection\(\); \}/,
        'manual board-set reloads must refresh the topbar selection first');
    assert.match(runtimeSource,
        /function __tmBuildCustomBoardProjection\(options = \{\}\)\s*\{\s*try \{ __tmRefreshCustomBoardSetTopbarSelection\(\); \}/,
        'automatic projection refreshes must keep the board-set topbar in sync');
    assert.match(topbarControlsSource,
        /function __tmUpdateTopbarSelectValueInPlace\(id, value, label = '', options = null\)[\s\S]*?__tmRenderTopbarSelectMenuItems\(options, selectId\)[\s\S]*?openRoot\?\.id\s*\|\|\s*''\)\.trim\(\) === selectId/,
        'optional topbar options must refresh the menu and its floating copy without affecting other selectors');
    assert.match(stylesSource, /\.tm-filter-rule-bar \.tm-custom-board-set-select\s*\{[^}]*width:\s*max-content !important;[^}]*min-width:\s*0;/,
        'the board-set selector width must follow the current set name');
    assert.doesNotMatch(stylesSource, /\.tm-filter-rule-bar \.tm-custom-board-set-select\s*\{[^}]*width:\s*min\(180px, 22vw\);/,
        'the board-set selector must not return to a fixed desktop-style width');
    assert.match(stylesSource, /\.tm-modal:is\(\.tm-modal--mobile, \.tm-modal--dock\)[\s\S]*?\.tm-custom-board-set-select \.bc-select-trigger__chevron\s*\{[^}]*display:\s*none;/,
        'narrow combination-board selectors must hide the unused expansion chevron');
    assert.match(stylesSource, /\.tm-modal:is\(\.tm-modal--mobile, \.tm-modal--dock\)[\s\S]*?\.tm-custom-board-topbar\s*\{[^}]*gap:\s*var\(--tm-topbar-icon-gap\);[^}]*\}[\s\S]*?\.tm-topbar-right\s*\{[^}]*gap:\s*var\(--tm-topbar-icon-gap\) !important;/,
        'narrow combination-board controls must retain explicit gaps between adjacent buttons');
    assert.match(stylesSource, /\.tm-filter-rule-bar\s*\{[^}]*--tm-topbar-icon-gap:\s*6px;/,
        'topbar buttons must share the compact spacing used by the combination board');
    assert.match(stylesSource, /\.tm-filter-rule-bar \.tm-topbar-right\s*\{[^}]*gap:\s*var\(--tm-topbar-icon-gap\);/,
        'the right-side icon cluster must use the shared compact gap');
    assert.match(stylesSource, /\.tm-filter-rule-bar \.tm-compact-topbar-actions\s*\{[^}]*gap:\s*var\(--tm-topbar-icon-gap\);/,
        'compact desktop icon actions must use the shared compact gap');
    assert.match(stylesSource, /\.tm-filter-rule-bar \.tm-mobile-menu-btn > div\s*\{[^}]*gap:\s*var\(--tm-topbar-icon-gap\) !important;/,
        'mobile and Dock action buttons must keep the same compact spacing');
    assert.match(stylesSource, /@container tm-modal \(max-width: 760px\)[\s\S]*?\[data-tm-render-mode="comboBoard"\][\s\S]*?grid-template-columns:\s*minmax\(0, max-content\) var\(--tm-combo-manage-track\)[\s\S]*?\.bc-select-trigger__chevron\s*\{[^}]*display:\s*none;/,
        'container-width layout must reserve the manager button column and hide the chevron');
    assert.doesNotMatch(renderRuntimeSource, /tm-custom-board-mobile-controls/,
        'the narrow topbar menu must not duplicate board-set switching and management in a footer');
    assert.doesNotMatch(renderRuntimeSource, /tm-mobile-topbar-fold|tm-mobile-topbar-secondary-actions|__tmCompactTopbar/,
        'narrow topbar actions must not have a fold button, collapsible wrapper or collapse state');
    assert.doesNotMatch(stylesSource, /tm-compact-topbar-icons-collapsed|tm-compact-topbar-icons-expanded|tm-mobile-topbar-fold/,
        'narrow topbar actions must not retain collapse or expansion styles');
    assert.match(stylesSource, /\[data-tm-render-mode="comboBoard"\] \.tm-topbar-row--main\s*\{[^}]*display:\s*grid !important;[^}]*grid-template-columns:\s*minmax\(0, 1fr\) max-content;/,
        'the narrow combo topbar must reserve the right action group before shrinking the brand controls');
    assert.match(stylesSource, /\[data-tm-render-mode="comboBoard"\] \.tm-title\s*\{[^}]*display:\s*grid !important;[^}]*grid-template-columns:\s*var\(--tm-combo-brand-track, 30px\) var\(--tm-combo-home-track\) var\(--tm-combo-choice-track\);/,
        'the narrow combo title must reserve brand, home and selector tracks explicitly');
    assert.match(stylesSource, /\[data-tm-render-mode="comboBoard"\] \.tm-mobile-menu-btn > div\s*\{[^}]*gap:\s*var\(--tm-topbar-icon-gap\) !important;/,
        'mobile add, refresh, menu and close buttons must use a compact non-overlapping gap');
    assert.match(servicesSource, /comboBoard: __tmT\("task\.preparingTheCombinationBoard"\)/,
        'combination-board loading must not reuse the Kanban loading label');
    const homepageCtxStart = servicesSource.indexOf('    function __tmBuildHomepageCtx(');
    const homepageCtxEnd = servicesSource.indexOf('\n    let __tmHomepageRefreshTimer', homepageCtxStart);
    assert.ok(homepageCtxStart >= 0 && homepageCtxEnd > homepageCtxStart, 'missing homepage context builder');
    const homepageCtxSource = servicesSource.slice(homepageCtxStart, homepageCtxEnd);
    const homepageCtxContext = vm.createContext({
        SettingsStore: { data: {
            currentGroupId: 'groupA',
            docGroups: [{ id: 'groupA', name: 'A' }],
        } },
        state: {
            homepageOpen: true,
            viewMode: 'comboBoard',
            activeDocId: 'doc-a1',
            taskTree: [{ id: 'doc-a1', name: 'Document A' }],
        },
        HTMLElement: class HTMLElement {},
        __tmT: (key) => key,
        __tmResolveDocGroupName: (group) => group.name,
        __tmCollectHomepageTasks: () => [],
        __tmNormalizeDateOnly: () => '2026-11-07',
        __tmTomatoHistoryVersion: 0,
        __tmIsAiFeatureEnabled: () => false,
        __tmIsDockHost: () => false,
        __tmIsMobileDevice: () => false,
        __tmHostUsesMobileUI: () => false,
        __tmGetProcrastinationMetricsForTasks: () => ({}),
        __TM_PROCRASTINATION_CONFIG: {},
        __tmBuildHomepageProjects: () => ({}),
        __tmGetActiveCustomBoardSet: () => ({ id: 'set-work', name: '工作看板' }),
    });
    homepageCtxContext.window = homepageCtxContext;
    vm.runInContext(`${homepageCtxSource}\nglobalThis.homepageCtx = __tmBuildHomepageCtx();`, homepageCtxContext,
        { filename: 'homepage-context.js' });
    assert.equal(homepageCtxContext.homepageCtx.currentGroupName, 'A',
        'the document group must remain available to homepage modules');
    assert.equal(homepageCtxContext.homepageCtx.currentDocName, '工作看板',
        'homepage opened from a combination board must use the active board-set name as its visible scope');
    homepageCtxContext.state.viewMode = 'kanban';
    vm.runInContext('globalThis.normalHomepageCtx = __tmBuildHomepageCtx();', homepageCtxContext);
    assert.equal(homepageCtxContext.normalHomepageCtx.currentDocName, 'Document A',
        'ordinary task views must retain the existing document scope name on the homepage');
    assert.match(runtimeSource, /bc-btn bc-btn--sm tm-custom-board-manage-btn/,
        'the board-set manager action must use the shared topbar button style');
    assert.match(runtimeSource, /tm-custom-board-manage-btn[^\n]*__tmRenderLucideIcon\('settings-2', '', \{ size: 15 \}\)/,
        'the topbar board-set manager action must reuse the edit-sub-board sliders icon');
    assert.doesNotMatch(runtimeSource, /tm-custom-board-manage-btn[^\n]*__tmRenderLucideIcon\('settings'\)/,
        'the board-set manager action must not duplicate the plugin settings gear');
    assert.match(runtimeSource, /bc-btn bc-btn--sm bc-btn--ghost tm-custom-board-manager-icon-btn/,
        'custom-board manager row actions must reuse Basecoat button styles');
    assert.match(runtimeSource, /function __tmCanCreateAdditionalCustomBoardSet[\s\S]*?tmLicenseHasFeature\('pro'\)/,
        'additional combination boards must require the full-feature entitlement');
    assert.match(runtimeSource, /licenseState\?\.loaded !== true[\s\S]*?await window\.tmLicenseLoad/,
        'entitlement checks must avoid rereading an already loaded free license');
    assert.match(runtimeSource, /window\.tmRequireFullFeature\?\.\('pro'[\s\S]*?onViewBenefits:\s*\(\)\s*=>\s*window\.tmCloseCustomBoardDialog\(\)/,
        'the combination-board manager must close only when the user opens feature benefits');
    assert.doesNotMatch(runtimeSource, /tm-custom-board-manager__benefit/,
        'the manager must not show a persistent combination-board entitlement card');
    assert.match(runtimeSource, /tmRequireFullFeature\?\.\('pro', __tmT\("task\.additionalCombinationBoardSets"\)/,
        'the upgrade prompt must appear only when a limited user clicks create');
    assert.match(runtimeSource, /function __tmGetAccessibleCustomBoardSets[\s\S]*sets\.slice\(0, 1\)/,
        'free and expired licenses must expose only the first board set');
    assert.match(loaderSource, /const filterRulesPromise = __tmEnsureFilterRulesLoaded\(\)[\s\S]*const docTabOrderGroupIds = customBoardMode[\s\S]*const loadDocTabOrderEntries = \(\) => customBoardMode[\s\S]*__tmResolveCurrentGroupAllDocEntries[\s\S]*Promise\.all\(\[[\s\S]*filterRulesPromise,[\s\S]*loadDocTabOrderEntries\(\),[\s\S]*state\.__tmDocTabOrderByGroup = docTabOrderByGroup/,
        'custom-board loading must resolve filter rules and every relevant document-group tab order concurrently');
    assert.match(loaderSource, /const countMetaPromise = ensureTaskCountMapForCacheRestore\(\)[\s\S]*Promise\.all\(\[\s*countMetaPromise,[\s\S]*snapshotService\?\.load/,
        'snapshot loading must run concurrently with task-count retrieval');
    assert.match(loaderSource, /taskCountMapPromise: loadIndexOnDemand \? taskCountMapLoadPromise : ensureTaskCountMapForCacheRestore\(\)/,
        'verified index reads reuse an earlier count or the freshness aggregate; ordinary restores must still request counts');
    assert.match(storeSource, /taskCountMapPromise[\s\S]*Promise\.all\(\[storePromise, countPromise\]\)/, 'task-index storage and count reads must be parallel');
    assert.match(runtimeSource, /function __tmBuildCustomBoardProjectionShell[\s\S]*tasks: \[\][\s\S]*__tmBuildCustomBoardProjectionShell/,
        'combination boards must render their column shell from saved board settings before tasks arrive');
    assert.match(kanbanRenderSource, /state\.__tmCustomBoardLoading === true[\s\S]*tm-custom-board-column-loading[\s\S]*tm-inline-loading-kanban-card/,
        'the early combination-board shell must show task skeletons inside each column');
    assert.match(kanbanRenderSource, /customBoardLoadingClass = state\.__tmCustomBoardLoading === true[\s\S]*tm-body--custom-board\$\{bodyAnimClass\}\$\{customBoardLoadingClass\}/,
        'the populated early shell must retain its loading class while task skeletons are visible');
    assert.match(storeSource, /normalizedEntry\.boardDocIds = boardDocIds[\s\S]*cached\.boardDocIds = Object\.fromEntries/,
        'the existing doc-scope cache must preserve optional per-board membership metadata');
    assert.match(runtimeSource, /custom-board-set-scope-v1[\s\S]*__tmRememberDocScope\(key, docIds, \{[\s\S]*boardDocIds/,
        'combination-board scope caching must reuse the existing doc-scope cache');
    assert.match(shortcutCoreSource, /activeComboBoardSet\?\.id[\s\S]*saved = \{ viewId: 'comboBoard', comboBoardSetId/,
        'the existing shortcut session store must remember the last combination-board view and set');
    assert.match(shortcutCoreSource, /saved\.viewId === 'comboBoard'[\s\S]*accessibleSets[\s\S]*restoredSet/,
        'plugin startup must restore the last combination-board view, falling back to the first accessible set when needed');
    assert.match(runtimeSource, /tm-custom-board-manager__set-item[^\n]*is-locked[\s\S]*__tmRenderLucideIcon\(locked \? 'lock'/,
        'later retained board sets must render as locked entries after expiry');
    assert.match(runtimeSource, /tm-custom-board-manager__set-order[\s\S]*tmMoveCustomBoardSet\([^\n]* -1\)[\s\S]*tmMoveCustomBoardSet\([^\n]* 1\)/,
        'each board set must expose the same up/down ordering controls used by sub-boards');
    assert.match(runtimeSource, /window\.tmMoveCustomBoardSet = async function[\s\S]*__tmCanAccessCustomBoardSetIndexAfterLicenseCheck\(1, sets\)[\s\S]*SettingsStore\.save\(\)/,
        'board-set reordering must require multiple-set access and persist the new order');
    assert.match(runtimeSource, /function __tmBuildCustomBoardProjection\(options = \{\}\)[\s\S]*?state\.__tmCustomBoardLoading === true && opts\.allowWhileLoading !== true[\s\S]*?return Array\.isArray\(state\.customBoardProjection\)/,
        'stale task trees must not build or cache a projection while a new custom-board load is running');
    assert.match(loaderSource, /__tmBuildCustomBoardProjection\(\{ allowWhileLoading: true \}\)/,
        'only the completed custom-board loader pass may build the final projection while the loading token is active');
    assert.match(stylesSource, /\.tm-custom-board-manager__set-order\s*\{[^}]*display:\s*grid;[^}]*flex:\s*0 0 24px;/,
        'board-set ordering controls must use a compact vertical control column');
    assert.match(stylesSource, /@media \(max-width: 680px\)[\s\S]*?\.tm-custom-board-modal > \.tm-custom-board-manager\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[\s\S]*?grid-template-rows:\s*auto minmax\(0, 1fr\)/,
        'the mobile manager must reserve fixed header/footer space and give the remaining height to content');
    assert.match(stylesSource, /@media \(max-width: 680px\)[\s\S]*?\.tm-custom-board-manager__set-list\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/,
        'mobile board sets must use a compact single-column list');
    assert.match(stylesSource, /@media \(max-width: 680px\)[\s\S]*?\.tm-custom-board-manager__set-item > \.tm-badge\s*\{[^}]*display:\s*none;/,
        'mobile board-set cards must not repeat the sub-board count shown below the name');
    assert.match(stylesSource, /@media \(max-width: 680px\)[\s\S]*?\.tm-custom-board-manager__detail \.tm-custom-board-manager__list\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/,
        'the mobile sub-board list must own vertical scrolling instead of clipping rows');
    assert.match(runtimeSource, /__tmBindPluginHostGestureIsolation\(modal\)/,
        'mobile sub-board dialogs must isolate host touch gestures');
    assert.match(runtimeSource, /const usesTouchInput = \([\s\S]*?if \(firstInput && !usesTouchInput\)/,
        'mobile sub-board dialogs must not autofocus text fields before a native select is tapped');
    assert.match(runtimeSource, /function __tmDecorateCustomBoardSelects[\s\S]*?tm-rule-select-control[\s\S]*?tm-custom-board-select-arrow/,
        'sub-board selects must reuse the rule-management select control');
    assert.match(runtimeSource, /trigger\.className\s*=\s*'bc-select tm-custom-board-select-trigger'/,
        'the option trigger must retain the shared Basecoat select class');
    assert.match(runtimeSource, /select\.classList\.add\('bc-select'\)/,
        'sub-board selects must inherit the native Basecoat select treatment');
    assert.match(renderRuntimeSource, /tm-custom-board-modal[\s\S]*?isTouchStandaloneDialog/,
        'standalone sub-board dialogs must stop host touch handlers on touch devices');
    assert.match(stylesSource, /\.tm-custom-board-editor \.tm-custom-board-field select,[\s\S]*?min-height:\s*44px;[\s\S]*?font-size:\s*16px;/,
        'mobile sub-board selects must expose a full native touch target');
    assert.match(stylesSource, /\.tm-custom-board-select-control\s*\{[^}]*width:\s*100%;/,
        'the shared sub-board select control must fill the editor field');
    assert.match(stylesSource, /\.tm-custom-board-select-trigger::before,[\s\S]*?\.tm-custom-board-select-trigger::after\s*\{[^}]*content:\s*none !important;/,
        'the Basecoat trigger must not add a second pseudo-element arrow');
    assert.match(stylesSource, /\.tm-custom-board-select-trigger\.bc-select\s*\{[^}]*background-image:\s*none !important;/,
        'the Basecoat trigger must not retain its background arrow');
    assert.match(runtimeSource, /window\.tmSelectCustomBoardSet = async function[\s\S]*__tmCanAccessCustomBoardSetIndexAfterLicenseCheck[\s\S]*__tmPromptCustomBoardSetAccessRestriction/,
        'the manager must block entering inaccessible board sets');
    assert.match(runtimeSource, /window\.tmSelectCustomBoardSetFromTopbar = async function[\s\S]*__tmCanAccessCustomBoardSetIndexAfterLicenseCheck/,
        'the topbar selector must enforce the same board-set access limit');
    assert.match(runtimeSource, /const handler = \(\) => \{[\s\S]*__tmEnforceCustomBoardSetAccess\(\)[\s\S]*on\(window, 'tm:task-horizon-license-changed'/,
        'license changes must immediately clamp an expired session back to the first board set');
    assert.match(runtimeSource, /function __tmEnforceCustomBoardSetAccess\(\)[\s\S]*if \(document\.querySelector\('\.tm-custom-board-modal'\)\)[\s\S]*__tmRefreshCustomBoardSetManagerInPlace/,
        'license refreshes must not open the combination-board manager when none is visible');
    assert.match(shortcutCoreSource, /activeCustomBoardSetId = value\.comboBoardSetId;[\s\S]*__tmGetActiveCustomBoardSet[\s\S]*activeCustomBoardSetId = accessibleSetId/,
        'restored combination-board shortcuts must also resolve to an accessible board set');
    assert.match(shortcutCoreSource, /activeCustomBoardSetId = item\.comboBoardSetId;[\s\S]*__tmGetActiveCustomBoardSet[\s\S]*activeCustomBoardSetId = accessibleSetId/,
        'opening a combination-board shortcut must also resolve to an accessible board set');
    assert.match(servicesSource, /task\.combinationBoardSets[\s\S]*task\.multipleCombinationBoardSets/,
        'the feature comparison must list one board set for free and multiple for full feature access');
    assert.match(renderRuntimeSource, /tm-homepage-entry-btn[\s\S]*?__tmRenderCustomBoardSetTopbar\(\)/,
        'the combination-board set selector must sit immediately to the right of the homepage button');
    assert.match(renderRuntimeSource, /function __tmRenderRuleAndGroupSelectors[^]*?task\.tasks2[^]*?\$\{!comboBoardMode \? __tmRenderRuleAndGroupSelectors\(/,
        'combination boards must omit the regular rule, task-count and grouping controls');
    assert.match(appearanceSource, /tm-settings-topbar-controls[\s\S]*?settings\.viewSwitcherStyle[\s\S]*?bc-tabs-list tm-settings-choice-group[\s\S]*?updateViewSwitcherStyle\('text'\)/,
        'view-switcher style must be exposed as a flat appearance topbar-control row');
    assert.doesNotMatch(appearanceSource, /settings\.topBarControlStyle/,
        'the nested duplicate topbar-control-shape heading must not return');
    assert.match(stylesSource, /tm-settings-topbar-controls[\s\S]*tm-settings-topbar-metric-grid[\s\S]*tm-settings-topbar-metric-label[\s\S]*border-bottom/,
        'topbar appearance controls must use flat divider rows instead of nested cards');
    assert.match(servicesSource, /Tabler LayoutKanban[\s\S]*kanban: '<path d="M4 4h6M14 4h6"\/><rect x="4" y="8" width="6" height="12"/,
        'the kanban view must use the more recognizable Tabler layout icon');
    assert.match(servicesSource, /data-tm-view-icon="\$\{__tmEscAttr\(normalizedId\)\}"/,
        'prototype view icons must expose their view id for icon-specific rendering');
    assert.doesNotMatch(stylesSource, /data-tm-view-icon="checklist"[\s\S]*fill:\s*currentColor !important;[\s\S]*stroke:\s*none !important;/,
        'the checklist icon must remain outlined rather than filled');
    assert.match(servicesSource, /const iconOnly = \(opts\.desktopTopbar === true \|\| opts\.mobileBottom === true\)/,
        'the narrow-screen bottom switcher must follow the same icon or text setting as the top switcher');
    assert.match(renderRuntimeSource, /tm-mobile-bottom-view-switcher \.tm-view-seg-item\.tm-view-seg-item--icon-only[\s\S]*?flex: 1 1 0% !important;[\s\S]*?min-width: 34px !important;[\s\S]*?max-width: none !important;/,
        'narrow-screen bottom switcher icons must distribute across the available width with a compact minimum size');
    assert.match(servicesSource, /const ordered = arr\.filter\(\(id\) =>[\s\S]*?seen\.add\(id\)/,
        'enabled views must preserve the user-visible array order');
    assert.match(settingsScreenSource, /data-tm-view-order[\s\S]*tmMoveEnabledView/,
        'visible-view settings must expose controls for reordering');
    assert.match(settingsActionsSource, /window\.tmMoveEnabledView = async function/,
        'view-order changes must persist through a dedicated settings action');
    assert.match(kanbanRenderSource, /renderCustomBoardTaskTree\(child, depthInCol \+ 1[,)]/,
        'combination-board parents and subtasks must stay in one visual tree');
    assert.match(kanbanRenderSource, /const boardGroupMode = __tmNormalizeCustomBoardGroupMode\(column\?\.groupMode\)[\s\S]*?renderCustomBoardGroupedTasks\(\s*boardId,\s*boardGroupMode/,
        'each sub-board must apply its own grouping mode inside its lane');
    assert.match(kanbanRenderSource, /const visibleTabDocs = typeof __tmGetVisibleDocTabsForCurrentGroup === 'function'[\s\S]*?__tmGetVisibleDocTabsForCurrentGroup\(\)[\s\S]*?__tmSortDocEntriesForTabs\(state\.taskTree \|\| \[\], currentGroupId\)[\s\S]*?const docRank = new Map/,
        'document groups must derive their primary order from the final visible document-tab order');
    assert.match(kanbanRenderSource, /const currentGroupDocTabOrder = __tmGetKanbanDocTabOrderForGroup\(currentGroupId, currentGroupId\)[\s\S]*?const orderedVisibleFromGroup[\s\S]*?\.\.\.pinnedIds,[\s\S]*?\.\.\.orderedVisibleFromGroup,[\s\S]*?\.\.\.visibleTabDocIds/,
        'current-group tab order and visible pinned tabs must lead the remaining tab order');
    assert.match(kanbanRenderSource, /function __tmGetCustomBoardDocTabOrderIds\(board,[\s\S]*scope\.mode === 'groups'[\s\S]*__tmCreateCustomBoardDocGroupComparator[\s\S]*compareBoardDocGroupOrder\(a\.key, b\.key\)/,
        'each document-grouped sub-board must rank documents from its own scope group tab order');
    assert.match(kanbanRenderSource, /const compareDocGroupOrder[\s\S]*?docRank\.get\(aKey\)[\s\S]*?docOrderById\.get\(aKey\)/,
        'documents outside the current tab scope must fall back to the stable document-registry order');
    assert.match(kanbanRenderSource, /customBoardGroupMode === 'doc'[\s\S]*?compareBoardDocGroupOrder\(a\.key, b\.key\)/,
        'moving a task must not reorder document groups based on the first task position');
    assert.match(kanbanRenderSource, /const kanbanAppearance = SettingsStore\.data\.kanbanAppearance === 'classic' \? 'classic' : 'lanes'/,
        'combination boards must reuse the same card or lane appearance setting as the Kanban view');
    assert.match(kanbanRenderSource, /tm-body--custom-board[^`]*data-kanban-appearance="\$\{kanbanAppearance\}"\$\{laneStrengthStyle\}/,
        'combination-board containers must expose the shared appearance value used by Kanban card styling');
    assert.match(settingsActionsSource, /updateKanbanAppearance[\s\S]*?viewMode !== 'kanban' && viewMode !== 'comboBoard'/,
        'changing the shared Kanban appearance must rerender an open combination board immediately');
    assert.match(kanbanRenderSource, /const separateCompletedRootGroup = state\.showCompletedTasks === true[\s\S]*?completedTasksInlineInGroups !== true[\s\S]*?__tmSplitTasksByDoneState/,
        'completed tasks must be separated unless the completed-inline setting is enabled');
    assert.match(kanbanRenderSource, /return \(\) => renderPinnedRootGroup\(\) \+ renderActiveGroups\(\) \+ renderCompletedRootGroup\(\);/,
        'the completed root group must render at the bottom of each custom-board lane');
    assert.match(kanbanRenderSource, /dropKind:\s*docId === '__unknown__' \? '' : 'doc'[\s\S]*?dropKind:\s*typeof __tmBuildKanbanTimeDropTarget[\s\S]*?'time'[\s\S]*?dropKind:\s*rule \? 'quadrant'/,
        'document, time and quadrant group rows must expose matching task drop targets');
    assert.match(kanbanRenderSource, /data-tm-kb-drop-time[\s\S]*?data-tm-kb-drop-quadrant[\s\S]*?tmKanbanGroupDrop\(event\)/,
        'custom-board grouping rows must bind the shared Kanban group drop handlers');
    assert.match(kanbanRenderSource, /const cardDragAttrs = useKanbanCustomCardGesture/,
        'desktop combination-board cards must keep native draggable attributes');
    assert.doesNotMatch(settingsScreenSource, /main-custom-board-group-mode/,
        'the per-board grouping setting must live in the combination-board manager, not general settings');
    assert.match(runtimeSource, /tm-custom-board-manager__layout[\s\S]*task\.subBoardGrouping[\s\S]*data-field="groupMode"/,
        'each sub-board editor must expose its own grouping setting');
    assert.match(runtimeSource, /function __tmRefreshCustomBoardSetManagerInPlace\(\)[\s\S]*window\.tmSelectCustomBoardSet = async function[\s\S]*__tmRefreshCustomBoardSetManagerInPlace\(\)/,
        'switching board sets must refresh the manager contents in place instead of recreating the modal');
    assert.doesNotMatch(settingsActionsSource, /updateCustomBoardGroupMode/,
        'combination-board grouping must not be managed as a board-set or global setting');
    assert.match(kanbanRenderSource, /class="tm-kanban-col\$\{isColumnCollapsed/,
        'combination-board columns must reuse the existing Kanban column markup');
    assert.match(kanbanRenderSource, /data-kind="custom"[\s\S]*?ondragover="tmKanbanDragOver\(event\)"[\s\S]*?ondrop="tmKanbanDrop\(event\)"/,
        'combination-board columns must receive the same drag-over and drop events as Kanban');
    assert.doesNotMatch(kanbanRenderSource, /tm-kanban-col--custom|tm-custom-board-lane-header/,
        'combination-board columns must not introduce a separate card visual style');
    assert.match(stylesSource, /\.tm-view-seg-item__svg,\s*\.tm-view-seg-item__svg \*\s*\{[^}]*fill:\s*none !important;[^}]*stroke:\s*currentColor !important;/,
        'prototype view icons must remain outlined when the host theme forces SVG fill');
    assert.match(runtimeSource, /function __tmIsCustomBoardShellContext\(modeInput = ''\)[\s\S]*?mode === __TM_CUSTOM_BOARD_VIEW_MODE[\s\S]*?state\.homepageOpen === true[\s\S]*?state\.viewMode \|\| ''\)\.trim\(\) === __TM_CUSTOM_BOARD_VIEW_MODE/,
        'combination-board shell context must include both the board view and its homepage');
    assert.match(docTabsSource, /function __tmDocTabsForcedHiddenForActiveView\(\)[\s\S]*?return __tmIsCustomBoardShellContext\(mode\)/,
        'every document-tab visibility update must honor the shared combination-board shell context');
    assert.match(renderRuntimeSource, /const docTabsHidden = __tmIsCustomBoardShellContext\(renderMode\)/,
        'the initial shell render must hide document tabs for a combination-board homepage');
    const previousHomepageOpen = context.state.homepageOpen;
    const previousViewMode = context.state.viewMode;
    context.state.homepageOpen = true;
    context.state.viewMode = 'comboBoard';
    assert.equal(vm.runInContext("__tmIsCustomBoardShellContext('home')", context), true,
        'a homepage opened from a combination board must retain the combination-board shell context');
    context.state.viewMode = 'kanban';
    assert.equal(vm.runInContext("__tmIsCustomBoardShellContext('home')", context), false,
        'an ordinary view homepage must keep its normal document-tab behavior');
    context.state.homepageOpen = previousHomepageOpen;
    context.state.viewMode = previousViewMode;
    assert.match(stylesSource, /\.tm-modal\[data-tm-render-mode="comboBoard"\]\s+\.tm-doc-tabs\s*\{[^}]*display:\s*none !important;/,
        'combination-board mode must keep the document-tab bar out of layout even during visibility updates');
    assert.match(stylesSource, /\.tm-view-seg-item\.tm-view-seg-item--icon-only\s*\{[^}]*display:\s*inline-grid(?:\s*!important)?;[^}]*place-items:\s*center(?:\s*!important)?;[^}]*transform:\s*none !important;/,
        'view-switcher icons must use the prototype static grid without layout or transform drift');
    assert.match(stylesSource, /\.tm-view-seg-item--icon-only \.tm-view-seg-item__icon\s*\{[^}]*position:\s*static;[^}]*place-items:\s*center;[^}]*transition:\s*none !important;/,
        'view-switcher icon wrappers must not be absolutely positioned during document-tab transitions');
    assert.match(stylesSource, /\.tm-color-picker-backdrop\s*\{[^}]*z-index:\s*200100;/,
        'the color picker must stay above custom-board prompt dialogs');
    assert.match(sceneContextSource, /min-height:42px;max-height:42px;height:42px;/,
        'desktop topbar must retain the existing fixed 42px height');
    assert.match(renderRuntimeSource, /\.tm-modal\.tm-modal--doc-tabs-hidden \.tm-filter-rule-bar\s*\{[^}]*border-bottom-color:\s*transparent;/,
        'hiding document tabs must preserve the topbar border box so controls keep the same vertical center');
    assert.doesNotMatch(renderRuntimeSource, /\.tm-modal\.tm-modal--doc-tabs-hidden \.tm-filter-rule-bar\s*\{[^}]*border-bottom:\s*0;/,
        'hiding document tabs must not remove the topbar border from its fixed-height box');
    assert.doesNotMatch(stylesSource, /\.tm-filter-rule-bar\s*\{[^}]*flex:\s*0 0 56px;/,
        'document-tab expansion must not alter the topbar flex height');
    assert.match(kanbanRenderSource, /state\.__tmCustomBoardLoading === true && !customBoardColumns\.length/,
        'combination boards must show loading instead of the empty-board call to action while data loads');
    assert.match(kanbanRenderSource, /tm-inline-loading-overlay tm-inline-loading-overlay--skeleton" data-tm-loading-mode="kanban"/,
        'combination-board loading must reuse the exact Kanban skeleton markup and styling');
    assert.match(stylesSource, /\.tm-body--custom-board-loading \.tm-inline-loading-title::before[\s\S]*tm-inline-loading-spin/,
        'combination-board loading must show a visible spinner in the skeleton title');
    assert.match(stylesSource, /\.tm-body--custom-board-loading :is\(\.tm-inline-loading-kanban-col, \.tm-custom-board-column-loading\)[\s\S]*tm-custom-board-loading-breathe/,
        'combination-board skeleton columns must animate while task data loads');
    assert.match(stylesSource, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.tm-body--custom-board-loading[\s\S]*animation: none/,
        'combination-board loading motion must respect reduced-motion preferences');
    assert.match(loaderSource, /__tmCustomBoardLoading = true/,
        'the shared document loader must enter the combination-board loading state');
    assert.ok(detailOpenSource.includes("activeRenderMode === 'kanban' || activeRenderMode === 'comboBoard'"),
        'combination boards must open task details through the Kanban floating panel');
    assert.match(detailOpenSource, /clickedKanbanColumnKey[\s\S]*anchorColumnKey:\s*clickedKanbanColumnKey/,
        'task detail openings must retain the clicked combination-board lane');
    assert.match(detailRuntimeSource, /mode === 'kanban' \|\| mode === 'comboBoard'/,
        'task detail lifecycle helpers must accept the combination-board mode');
    assert.match(detailRuntimeSource, /const scopedCard = anchorColumnKey && cardSelector[\s\S]*tm-kanban-col\[data-col-key="\$\{CSS\.escape\(anchorColumnKey\)\}"\][\s\S]*const card = scopedCard \|\|/,
        'duplicate tasks in combination-board lanes must anchor detail to the clicked lane');
    assert.match(renderRuntimeSource, /kanbanHostMode !== 'kanban' && kanbanHostMode !== 'comboBoard'/,
        'the shared touch drag gesture must support combination boards');
    const comboCardDropStart = renderRuntimeSource.indexOf('const childDropTargetId = eventChildDropCard');
    const comboCardDropEnd = renderRuntimeSource.indexOf('const doneBoardEnabled =', comboCardDropStart);
    assert.notEqual(comboCardDropStart, -1, 'combination-board child drop handling must exist');
    assert.notEqual(comboCardDropEnd, -1, 'combination-board child drop handling must reach the shared Kanban flow');
    const comboCardDrop = renderRuntimeSource.slice(comboCardDropStart, comboCardDropEnd);
    assert.match(comboCardDrop, /__tmHandleTaskRowDropCore\(ev, targetId, 'child'\)/,
        'cross-lane combination-board card drops must use the shared child-move path');
    assert.doesNotMatch(comboCardDrop, /sourceColKey|targetColKey|combinationBoardCardsCanOnlyBeNestedWithinTheSameSubBoard/,
        'combination-board card nesting must not be restricted to one sub-board');
    assert.match(renderRuntimeSource, /if \(kind === 'custom'\)\s*\{\s*hint\(__tmT\("task\.combinationBoardDropOntoTaskCardToNest"\)/,
        'dropping on an empty combination-board lane must give a concise card-drop hint');
    assert.match(renderRuntimeSource, /combinationBoardMembershipIsControlledByFilters/,
        'group-header drops must explain that sub-board membership comes from filters');
    assert.match(renderRuntimeSource, /if \(kind === 'custom'\)\s*\{\s*__tmKanbanClearSurfaceDragOver\(\);[\s\S]*?return;/,
        'combination-board drag hover must not add the Kanban column background state');
    assert.match(renderRuntimeSource, /targetTimeKey = String\(dropTarget\.dataset\?\.tmKbDropTime[\s\S]*?targetQuadrantId = String\(dropTarget\.dataset\?\.tmKbDropQuadrant/,
        'group-row drops must pass time and quadrant targets into the shared mutation logic');
    assert.match(renderRuntimeSource, /targetColumnKind === 'custom'[\s\S]*The target card owns the highlight/,
        'touch dragging in combination boards must highlight only the target card');

    const normalized = vm.runInContext(`__tmNormalizeCustomBoardSets([
        { id: 'set-a', name: 'Work', groupMode: 'time', boards: [
            { id: 'board-a', name: 'Today', ruleId: 'rule-today', color: '#3B82F6', scope: { mode: 'groups', groupIds: ['groupA', 'groupB', 'groupA'] } },
            { id: 'board-a', name: 'duplicate', scope: { mode: 'all' } }
        ] },
        { id: 'set-a', name: 'duplicate set', boards: [] }
    ])`, context);
    assert.equal(normalized.length, 1, 'set IDs must be unique');
    assert.equal(normalized[0].boards.length, 1, 'sub-board IDs must be unique within a set');
    assert.equal(normalized[0].boards[0].groupMode, 'time',
        'sub-board grouping must migrate from the legacy set-level value');
    assert.equal(normalized[0].groupMode, undefined,
        'board sets must not retain a shared grouping value');
    assert.deepEqual(Array.from(normalized[0].boards[0].scope.groupIds), ['groupA', 'groupB']);
    assert.equal(normalized[0].boards[0].color, '#3b82f6');
    assert.equal(normalized[0].deduplicateTaskTrees, false, 'existing sets must still allow duplicates');
    assert.deepEqual(Array.from(normalized[0].treePriorityOrder), []);
    const [prioritySet] = context.__tmNormalizeCustomBoardSets([{
        id: 'priorities', deduplicateTaskTrees: true, treePriorityOrder: ['b', 'deleted', 'b', 'a'],
        boards: [{ id: 'a' }, { id: 'b' }, { id: 'new' }],
    }]);
    assert.deepEqual(Array.from(prioritySet.treePriorityOrder), ['b', 'a', 'new'],
        'drop deleted and duplicate IDs, then append new boards in layout order');

    const resolved = await vm.runInContext(`__tmResolveCustomBoardSetDocumentScopes({
        id: 'set-a',
        boards: [
            { id: 'both-groups', scope: { mode: 'groups', groupIds: ['groupA', 'groupB'] } },
            { id: 'tab-in-b', scope: { mode: 'tabGroup', groupId: 'groupB', tabGroupId: 'tab-b' } },
            { id: 'explicit-doc', scope: { mode: 'docs', docIds: ['doc-c1'] } }
        ]
    })`, context);
    const plain = JSON.parse(JSON.stringify(resolved));
    assert.deepEqual(plain.boardDocIds['both-groups'].sort(), ['doc-a1', 'doc-b-child', 'doc-b-tab', 'doc-b1']);
    assert.deepEqual(plain.boardDocIds['tab-in-b'].sort(), ['doc-b-child', 'doc-b-tab'],
        'tab-group membership must be intersected with its owning document group');
    assert.ok(plain.boardSequenceScopes['tab-in-b'].some((scope) => scope.kind === 'docGroup' && scope.boardKey === 'groupB' && scope.docIds.includes('doc-b1')),
        'a tab-group sub-board must retain its owning document-group global whiteboard scope');
    assert.ok(plain.boardSequenceScopes['tab-in-b'].some((scope) => scope.kind === 'tabGroup' && scope.boardKey === '__tm_doc_tab_group__:tab-b' && scope.docIds.includes('doc-b-tab')),
        'a tab-group sub-board must retain its own tab-group global whiteboard scope');
    assert.deepEqual(plain.docIds, ['doc-a1', 'doc-b-child', 'doc-b-tab', 'doc-b1', 'doc-c1'],
        'scope unions must cross document groups and be independent of the active group');

    const rootTask = { id: 'root-task', root_id: 'doc-a1', content: 'Parent', done: false };
    const matchingChild = { id: 'matching-child', root_id: 'doc-a1', parentTaskId: 'root-task', content: 'needle', done: false };
    const siblingTask = { id: 'sibling-task', root_id: 'doc-a1', parentTaskId: 'root-task', content: 'Sibling', done: false };
    const siblingChild = { id: 'sibling-child', root_id: 'doc-a1', parentTaskId: 'sibling-task', content: 'Nested sibling', done: false };
    const unrelatedTask = { id: 'unrelated', root_id: 'doc-a1', content: 'Other', done: false };
    context.SettingsStore.data.customBoardSets = [{
        id: 'set-projection',
        name: 'Projection',
        showCompletedTasks: false,
        boards: [{ id: 'board-projection', name: 'Filtered', ruleId: 'rule-needle', scope: { mode: 'docs', docIds: ['doc-a1'] } }],
    }];
    context.SettingsStore.data.activeCustomBoardSetId = 'set-projection';
    context.state.filterRules = [{
        id: 'rule-needle',
        conditions: [{ field: 'content', operator: '=', value: 'needle' }],
        sort: [],
    }];
    context.state.flatTasks = {
        'root-task': rootTask,
        'matching-child': matchingChild,
        'sibling-task': siblingTask,
        'sibling-child': siblingChild,
        unrelated: unrelatedTask,
    };
    context.state.__tmCustomBoardSourceDocIdsByBoard = { 'board-projection': ['doc-a1'] };
    context.state.showCompletedTasks = false;
    let taskStoreGlobalRevision = 1;
    const taskStoreDocRevisions = new Map([['doc-a1', 1]]);
    context.__tmTaskStore = {
        getFlatMap: () => context.state.flatTasks,
        revision: () => taskStoreGlobalRevision,
        captureRead: (docIds = []) => ({
            docRevisions: Object.fromEntries(docIds.map((id) => [id, taskStoreDocRevisions.get(id) || 0])),
        }),
        isReadCurrent: (token) => Object.entries(token?.docRevisions || {})
            .every(([id, revision]) => (taskStoreDocRevisions.get(id) || 0) === revision),
    };
    context.RuleManager = {
        applyRuleFilter: (tasks, rule) => tasks.filter((task) => rule.conditions.every((condition) => String(task[condition.field] || '') === String(condition.value))),
        applyRuleSort: (tasks) => tasks,
    };
    context.__tmProjectVisibility = { filterTasks: (tasks) => tasks, isTaskHidden: () => false };
    let unrelatedCompletionChecks = 0;
    context.__tmIsTaskCompletedForProjection = task => {
        if (task === unrelatedTask) unrelatedCompletionChecks++;
        return task.done;
    };
    context.__tmIsTaskCanceled = () => false;
    context.__tmIsInboxHiddenFromAllTab = () => false;
    context.__tmGetNormalizedRuleSorts = (rule) => rule?.sort || [];
    context.__tmSortPinnedTasksFirst = (tasks) => tasks;
    context.__tmUpdateFilteredTaskRenderWindowState = () => {};
    context.CustomEvent = function CustomEvent() {};
    context.window.dispatchEvent = () => {};
    const projected = vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.deepEqual(Array.from(projected[0].tasks, (task) => task.id), ['root-task', 'matching-child'],
        'matching a child must preserve its parent path, while excluding unrelated siblings');
    const boards = context.SettingsStore.data.customBoardSets[0].boards;
    boards.push({ ...boards[0], id: 'empty', ruleId: 'rule-empty' });
    context.state.__tmCustomBoardSourceDocIdsByBoard.empty = ['doc-a1'];
    context.state.filterRules.push({ id: 'rule-empty', conditions: [{ field: 'content', value: 'absent' }], sort: [{ field: 'content' }] });
    let scopeFilters = 0, emptySorts = 0;
    context.__tmProjectVisibility.filterTasks = tasks => { scopeFilters++; return tasks; };
    context.RuleManager.applyRuleSort = tasks => { emptySorts++; return tasks; };
    unrelatedCompletionChecks = 0;
    const shared = vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.equal(scopeFilters, 1, 'equal ordered scopes share project visibility within one pass');
    assert.equal(unrelatedCompletionChecks, 1, 'equal scopes and completion policies share one completion pass');
    assert.equal(shared[1].tasks.length, 0);
    assert.equal(emptySorts, 0, 'empty matches need neither tree traversal nor sibling sorts');
    context.state.__tmCustomBoardSourceDocIdsByBoard.empty = ['doc-b', 'doc-a1'];
    context.state.__tmCustomBoardSourceDocIdsByBoard['board-projection'] = ['doc-a1', 'doc-b'];
    vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.equal(scopeFilters, 3, 'different document order and later passes do not reuse the previous result');
    assert.equal(unrelatedCompletionChecks, 3, 'reordered scopes must each recheck completion');

    // Two default columns share the order of both sibling lists. An explicit sort
    // between them must not mutate that order, even if the sorter sorts in place.
    const originalSort = context.RuleManager.applyRuleSort;
    const originalPinnedSort = context.__tmSortPinnedTasksFirst;
    const originalRules = context.state.filterRules;
    const originalBoards = context.SettingsStore.data.customBoardSets[0].boards;
    const originalScopes = context.state.__tmCustomBoardSourceDocIdsByBoard;
    let defaultSorts = 0;
    context.__tmSortPinnedTasksFirst = tasks => { defaultSorts++; return tasks; };
    context.RuleManager.applyRuleSort = tasks => tasks.reverse();
    context.state.filterRules = [{ id: 'reverse', conditions: [], sort: [{ field: 'content' }] }];
    context.SettingsStore.data.customBoardSets[0].boards = ['left', 'middle', 'right'].map(id => ({
        ...originalBoards[0], id, ruleId: id === 'middle' ? 'reverse' : '',
    }));
    context.state.__tmCustomBoardSourceDocIdsByBoard = { left: ['doc-a1'], middle: ['doc-a1'], right: ['doc-a1'] };
    const ordered = vm.runInContext('__tmBuildCustomBoardProjection()', context);
    const expected = ['root-task', 'matching-child', 'sibling-task', 'sibling-child', 'unrelated'];
    assert.deepEqual(Array.from(ordered, col => Array.from(col.tasks, task => task.id)),
        [expected, ['unrelated', 'root-task', 'sibling-task', 'sibling-child', 'matching-child'], expected]);
    assert.notEqual(ordered[0].tasks, ordered[2].tasks);
    assert.equal(defaultSorts, 2, 'sort each default sibling list once per scope');
    context.RuleManager.applyRuleSort = originalSort;
    context.__tmSortPinnedTasksFirst = originalPinnedSort;
    context.state.filterRules = originalRules;
    context.SettingsStore.data.customBoardSets[0].boards = originalBoards;
    context.state.__tmCustomBoardSourceDocIdsByBoard = originalScopes;

    const currentBoards = context.SettingsStore.data.customBoardSets[0].boards;
    currentBoards.push({ ...currentBoards[0], id: 'done', ruleId: 'rule-done' });
    context.state.__tmCustomBoardSourceDocIdsByBoard.done = ['doc-a1', 'doc-b'];
    context.state.filterRules.push({ id: 'rule-done', conditions: [{ field: 'done', operator: '=', value: true }] });
    const columnIds = () => Array.from(vm.runInContext('__tmBuildCustomBoardProjection()', context),
        column => Array.from(column.tasks, task => task.id));
    {
        const saved = context.SettingsStore.data.customBoardSets;
        const rules = context.state.filterRules;
        const scopes = context.state.__tmCustomBoardSourceDocIdsByBoard;
        const settings = context.SettingsStore.data;
        settings.customBoardSets = [{ id: 'set-projection', boards: ['a', 'b', 'all'].map(id => ({
            id, ruleId: id === 'all' ? '' : id, scope: { mode: 'all' },
        })) }];
        context.state.__tmCustomBoardSourceDocIdsByBoard = { a: ['doc-a1'], b: ['doc-a1'], all: ['doc-a1'] };
        const rule = (id, value) => ({ id, conditions: [{ field: 'content', value }] });
        const a = rule('a', 'Nested sibling'), b = rule('b', 'needle');
        context.state.filterRules = [a, b];
        const set = () => settings.customBoardSets[0];
        const whole = expected.slice(0, 4);
        const nested = ['root-task', 'sibling-task', 'sibling-child'];
        const single = ['root-task', 'matching-child'];
        assert.deepEqual(columnIds(), [nested, single, expected]);
        set().deduplicateTaskTrees = true;
        assert.equal(context.__tmTryRestoreCachedCustomBoardProjection(), false, 'the toggle invalidates old columns');
        assert.deepEqual(columnIds(), [whole, [], ['unrelated']], 'merge branches in owner order, not match order');
        assert.deepEqual(Array.from(context.state.filteredTasks, t => t.id), expected);
        set().treePriorityOrder = ['b', 'all', 'a'];
        assert.equal(context.__tmTryRestoreCachedCustomBoardProjection(), false, 'priority invalidates the projection');
        assert.deepEqual(columnIds(), [[], whole, ['unrelated']], 'priority is independent of the column layout');
        assert.deepEqual(Array.from(context.state.customBoardProjection, col => col.id), ['a', 'b', 'all']);
        context.state.__tmCustomBoardSourceDocIdsByBoard.all = [];
        a.conditions[0].value = 'Sibling';
        assert.deepEqual(columnIds(), [[], whole.slice(0, 3), []], 'do not include unmatched grandchildren');
        a.conditions[0].value = 'needle';
        assert.deepEqual(columnIds(), [[], single, []], 'deduplicate shared ancestors as well as a shared hit');
        a.keepMatchedTaskSubtree = true;
        assert.deepEqual(columnIds(), [[], whole, []], 'a lower full-tree rule contributes its siblings');
        b.keepMatchedTaskSubtree = true;
        assert.deepEqual(columnIds(), [[], whole, []], 'two whole trees appear only once');
        a.keepMatchedTaskSubtree = false;
        assert.deepEqual(columnIds(), [[], whole, []], 'a higher full-tree rule retains all branches');
        b.keepMatchedTaskSubtree = false;
        siblingChild.done = true;
        a.conditions = [{ field: 'done', operator: '=', value: true }];
        assert.deepEqual(columnIds(), [[], whole.slice(0, 3), []], 'the owner cannot import hidden completed tasks');
        siblingChild.done = false;
        a.conditions = [{ field: 'content', value: 'Nested sibling' }];
        b.sort = [{ field: 'content' }];
        context.RuleManager.applyRuleSort = tasks => tasks.reverse();
        assert.deepEqual(columnIds(), [[], [...nested, 'matching-child'], []], 'use the winning sibling sort');
        context.RuleManager.applyRuleSort = originalSort;
        b.sort = [];
        settings.whiteboardSequenceMode = true;
        context.__tmApplyWhiteboardSequenceFilter = tasks => tasks.filter(t => t !== matchingChild);
        assert.deepEqual(columnIds(), [nested, [], []], 'a filtered hit cannot claim a tree via its remaining parent');
        settings.whiteboardSequenceScope = 'global';
        context.state.__tmCustomBoardSequenceScopesByBoard = {
            b: [{ kind: 'docGroup', boardKey: 'winner', docIds: ['doc-a1'] }],
        };
        context.__tmApplyWhiteboardSequenceFilter = (tasks, options) => options?.whiteboardScope?.boardKey === 'winner'
            ? tasks.filter(t => t !== siblingChild)
            : tasks;
        assert.deepEqual(columnIds(), [[], whole.slice(0, 3), []], 'recheck merged branches against the owner whiteboard');
        delete context.state.__tmCustomBoardSequenceScopesByBoard;
        delete settings.whiteboardSequenceScope;
        delete context.__tmApplyWhiteboardSequenceFilter;
        delete settings.whiteboardSequenceMode;
        b.conditions[0].value = 'absent';
        assert.deepEqual(columnIds(), [nested, [], []], 'ownership transfers when the previous owner stops matching');
        settings.customBoardSets = saved;
        context.state.filterRules = rules;
        context.state.__tmCustomBoardSourceDocIdsByBoard = scopes;
    }
    rootTask.done = true;
    assert.deepEqual(columnIds(), [[], [], ['root-task']],
        'a completed parent hides its matching child only in columns hiding completed tasks');
    rootTask.done = false;
    assert.deepEqual(columnIds(), [['root-task', 'matching-child'], [], []],
        'undo on the same task object must refresh every column on the next pass');
    context.SettingsStore.data.customBoardSets[0].boards.pop();
    context.state.filterRules.pop();
    delete context.state.__tmCustomBoardSourceDocIdsByBoard.done;
    let fingerprints = 0;
    context.__tmBuildTaskProjectionDataSignature = tasks => { fingerprints++; return JSON.stringify(tasks.map(t => t.id)); };
    const remember = () => {
        fingerprints = 0;
        vm.runInContext('__tmRememberCurrentCustomBoardProjectionCache()', context);
        return fingerprints;
    };
    assert.equal(remember(), 2, 'new sources need complete fingerprints');
    assert.equal(remember(), 0, 'unchanged projections reuse both fingerprints');
    taskStoreDocRevisions.set('doc-a1', ++taskStoreGlobalRevision);
    assert.equal(remember(), 1, 'a field edit only needs the edited document fingerprint');
    const capture = context.__tmTaskStore.captureRead;
    context.__tmTaskStore.captureRead = ids => ({ ...capture(ids), unscopedRevision: 1 });
    assert.equal(remember(), 2, 'unscoped writes must invalidate all fingerprints');
    context.__tmTaskStore.captureRead = capture;
    delete context.__tmBuildTaskProjectionDataSignature;
    context.state.__tmCustomBoardSourceDocIdsByBoard = { 'board-projection': ['doc-a1'] };
    context.state.filterRules.pop();
    boards.pop();
    context.state.filterRules[0].conditions = [{ field: 'content', operator: '=', value: 'Parent' }];
    const matchingParentProjected = vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.deepEqual(Array.from(matchingParentProjected[0].tasks, (task) => task.id), ['root-task'],
        'matching a parent must not include non-matching descendants when the full-tree switch is off');
    context.state.filterRules[0].conditions = [{ field: 'content', operator: '=', value: 'needle' }];
    context.state.filterRules[0].keepMatchedTaskSubtree = true;
    const wholeTreeProjected = vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.deepEqual(
        Array.from(wholeTreeProjected[0].tasks, (task) => task.id),
        ['root-task', 'matching-child', 'sibling-task', 'sibling-child'],
        'an enabled full-tree filter must show the top-level parent and all descendants',
    );
    context.__tmDateFilter = {
        active: () => true,
        matches: (task) => task.id === 'matching-child',
        setCandidates() {},
    };
    const dateWholeTreeProjected = vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.deepEqual(
        Array.from(dateWholeTreeProjected[0].tasks, (task) => task.id),
        ['root-task', 'matching-child', 'sibling-task', 'sibling-child'],
        'date filtering must honor the full parent-tree switch in combination boards',
    );
    delete context.__tmDateFilter;
    context.state.filterRules[0].keepMatchedTaskSubtree = false;
    context.SettingsStore.data.whiteboardSequenceMode = true;
    context.state.__tmCustomBoardSequenceScopesByBoard = {
        'board-projection': [
            { kind: 'docGroup', boardKey: 'work-group', docIds: ['doc-a1'] },
            { kind: 'tabGroup', boardKey: '__tm_doc_tab_group__:work-tabs', docIds: ['doc-a1'] },
        ],
    };
    const appliedSequenceScopes = [];
    context.__tmApplyWhiteboardSequenceFilter = (tasks, options = {}) => {
        appliedSequenceScopes.push(options?.whiteboardScope?.boardKey || 'document');
        return tasks;
    };
    context.SettingsStore.data.whiteboardSequenceScope = 'global';
    vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.equal(appliedSequenceScopes.at(-1), 'work-group',
        'combination-board global sequence must use the sub-board document group, independent of the active group');
    context.SettingsStore.data.whiteboardSequenceScope = 'tabGroup';
    vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.equal(appliedSequenceScopes.at(-1), '__tm_doc_tab_group__:work-tabs',
        'combination-board tab-group sequence must use the sub-board tab group');
    context.SettingsStore.data.whiteboardSequenceScope = 'document';
    vm.runInContext('__tmBuildCustomBoardProjection()', context);
    assert.equal(appliedSequenceScopes.at(-1), 'document',
        'combination-board document sequence must continue using each task document whiteboard');
    vm.runInContext('__tmBuildCustomBoardProjection()', context);
    context.state.__tmLoadedDocIdsForTasks = ['doc-a1'];
    assert.equal(vm.runInContext('__tmRememberCurrentCustomBoardProjectionCache()', context), true,
        'a completed combination-board projection must be retained for the active set');
    context.SettingsStore.data.customBoardSets.push({ id: 'set-other', name: 'Other', boards: [] });
    context.SettingsStore.data.activeCustomBoardSetId = 'set-other';
    assert.equal(vm.runInContext('__tmTryRestoreCachedCustomBoardProjection()', context), false,
        'another board set must not reuse a different set projection');
    context.SettingsStore.data.activeCustomBoardSetId = 'set-projection';
    assert.equal(vm.runInContext('__tmTryRestoreCachedCustomBoardProjection()', context), true,
        'returning to a previously loaded board set must restore its projection without a task reload');
    assert.deepEqual(Array.from(context.state.customBoardProjection[0].tasks, (task) => task.id), ['root-task', 'matching-child'],
        'the restored projection must preserve the set rule result');
    taskStoreGlobalRevision += 1;
    taskStoreDocRevisions.set('doc-b1', taskStoreGlobalRevision);
    context.state.viewMode = 'comboBoard';
    context.state.openToken = 1;
    vm.runInContext(storeSource.slice(storeSource.indexOf('    function __tmNormalizeShowCompletedTasksByGroup('),
        storeSource.indexOf('    function __tmNormalizeTaskDeleteMode(')), context);
    context.render = () => {};
    let cachedReloadTaskLoads = 0;
    context.loadSelectedDocuments = async () => { cachedReloadTaskLoads += 1; };
    assert.equal(await vm.runInContext('__tmReloadCustomBoardTasks()', context), true);
    assert.equal(cachedReloadTaskLoads, 0,
        'switching to a fresh cached board set must render without invoking the document/task loader');
    taskStoreGlobalRevision += 1;
    taskStoreDocRevisions.set('doc-a1', taskStoreGlobalRevision);
    let fingerprintChecks = 0;
    context.__tmBuildTaskProjectionDataSignature = () => { fingerprintChecks++; return 'different'; };
    context.state.__tmLoadedDocIdsForTasks.push('doc-outside');
    assert.equal(vm.runInContext('__tmTryRestoreCachedCustomBoardProjection()', context), true);
    assert.equal(fingerprintChecks, 0, 'a different loaded scope already requires refresh, so first paint needs no fingerprint scan');
    context.state.__tmLoadedDocIdsForTasks.pop();
    assert.equal(vm.runInContext('__tmTryRestoreCachedCustomBoardProjection()', context), true);
    assert.equal(fingerprintChecks, 1, 'same-scope hits must still check revised documents before skipping refresh');
    delete context.__tmBuildTaskProjectionDataSignature;
    const changedCachedDocs = vm.runInContext(
        "Array.from(__tmGetChangedCachedCustomBoardDocIds(__tmCustomBoardProjectionCache.get('set-projection')))",
        context,
    );
    assert.deepEqual(Array.from(changedCachedDocs), ['doc-a1'],
        'only documents whose task versions changed should be selected for refresh');
    const incrementalRefreshCalls = [];
    context.__tmRefreshAffectedDocsIncrementally = async (options = {}) => {
        incrementalRefreshCalls.push(Array.from(options.docIds || []));
        return true;
    };
    assert.equal(vm.runInContext("__tmScheduleCustomBoardProjectionRefresh('set-projection')", context), true);
    await new Promise((resolve) => setTimeout(resolve, 260));
    assert.deepEqual(incrementalRefreshCalls, [['doc-a1']],
        'stale combination-board caches must reuse the existing incremental document refresh');
    assert.equal(cachedReloadTaskLoads, 0,
        'incremental document refresh must not fall back to a full task load');
    context.state.filterRules[0].conditions[0].value = 'changed-rule';
    assert.equal(vm.runInContext('__tmTryRestoreCachedCustomBoardProjection()', context), false,
        'rule edits must invalidate a cached board-set projection');

    // Force one chunk per idle turn so writes and sync can race a single long document.
    const frames = [], idle = [], batches = [];
    let clock = 0, syncEpoch = 0, mirror = 0;
    context.performance = { now: () => clock += 7 };
    context.__tmScheduleAfterNextPaint = fn => frames.push(fn);
    context.__tmScheduleIdleTask = fn => idle.push(fn);
    context.__tmCaptureLoadSync = () => {
        const start = syncEpoch;
        return { overlapped: () => syncEpoch !== start };
    };
    context.__tmTaskStore.mirrorRevision = () => mirror;
    context.__tmBuildTaskProjectionDataSignature = rows => {
        batches.push(rows.length);
        return JSON.stringify(rows.map(t => [t.id, t.content]));
    };
    const archive = Array.from({ length: 520 }, (_, i) => ({ id: 'row-' + i, root_id: 'doc-a1', content: 'old' }));
    context.state.flatTasks = Object.fromEntries(archive.map(t => [t.id, t]));
    context.state.taskTree = [{ id: 'doc-a1', tasks: archive }];
    context.state.__tmLoadedDocIdsForTasks = ['doc-a1'];
    const cache = vm.runInContext('__tmCustomBoardProjectionCache', context);
    const cached = () => cache.get('set-projection');
    const restore = () => vm.runInContext('__tmTryRestoreCachedCustomBoardProjection()', context);
    const begin = () => {
        cache.clear();
        batches.length = 0;
        assert.equal(remember(), 0);
        assert.equal(batches.length, 0);
        assert.equal(idle.length, 0);
        frames.shift()();
        assert.equal(batches.length, 0, 'paint callback only schedules idle work');
    };
    begin();
    assert.equal(restore(), true, 'unchanged, loaded scope can reuse the live read token');
    assert.equal(batches.length, 0, 'restoring a pending entry does not force a synchronous scan');
    idle.shift()();
    assert.equal(batches.length, 1);
    assert.equal(cached().docFingerprints['doc-a1'], undefined, 'no partial hash is visible');
    archive[0].content = 'edited';
    taskStoreDocRevisions.set('doc-a1', ++taskStoreGlobalRevision);
    assert.equal(restore(), false, 'a write invalidates the pending read');
    idle.shift()();
    assert.equal(cached(), undefined);
    assert.equal(batches.length, 1);
    begin();
    syncEpoch++;
    idle.shift()();
    assert.equal(batches.length, 0, 'a sync spanning the paint cancels hashing');
    assert.equal(cached(), undefined);
    begin();
    mirror++;
    assert.equal(restore(), false, 'local-only mirror changes invalidate pending work');
    idle.shift()();
    assert.equal(cached(), undefined);
    begin();
    context.state.__tmLoadedDocIdsForTasks = ['other'];
    assert.equal(restore(), false, 'a different loaded scope is not verified by this pending token');
    context.state.__tmLoadedDocIdsForTasks = ['doc-a1'];
    remember();
    idle.shift()();
    assert.equal(batches.length, 0, 'superseded work cannot write to a replacement cache entry');
    frames.shift()();
    while (idle.length) idle.shift()();
    assert.ok(batches.length > 1 && Math.max(...batches) <= 32);
    assert.ok(cached().docFingerprints['doc-a1']);
    const changed = () => Array.from(context.__tmGetChangedCachedCustomBoardDocIds(cached()));
    context.state.flatTasks = Object.fromEntries(archive.slice().reverse().map(t => [t.id, t]));
    taskStoreDocRevisions.set('doc-a1', ++taskStoreGlobalRevision);
    assert.deepEqual(changed(), [], 'chunked signatures are independent of flat-map enumeration order');
    archive.at(-1).content = 'edited again';
    assert.deepEqual(changed(), ['doc-a1']);

    const loaderScopes = loaderSource.slice(loaderSource.indexOf('let allDocIds = []'), loaderSource.indexOf('const editorOrderSnapshots'));
    assert.match(loaderSource, /const commitBoardScope = \(scope\) => \{\s*state\.__tmCustomBoardSourceDocIdsByBoard = scope\.boardDocIds;\s*state\.__tmCustomBoardSequenceScopesByBoard = scope\.boardSequenceScopes;/,
        'publish column membership and sequence maps together');
    assert.match(loaderScopes, /if \(customBoardMode\)[\s\S]*?await customBoardScopesPromise[\s\S]*?commitBoardScope\(scopeResult\.result\);\s*allDocIds = scopeResult\.result\.docIds;/,
        'custom-board loads must consume the concurrently resolved selected-set scope before querying');
    const projectionContext = projectionSource.slice(
        projectionSource.indexOf('function __tmBuildTaskProjectionContext('),
        projectionSource.indexOf('function __tmAnalyzeTaskProjectionPatch('),
    );
    assert.match(projectionContext, /customBoardRules\.flatMap\(\(rule\) => Array\.isArray\(rule\?\.conditions\)/,
        'incremental projection must track fields referenced by any sub-board rule');
    assert.match(projectionContext, /viewMode: isCustomBoardMode \? 'kanban'/,
        'custom-board task moves must invalidate document-scope membership');
    assert.match(runtimeSource, /async function __tmReloadCustomBoardTasks\(\)[\s\S]*?__tmTryRestoreCachedCustomBoardProjection\(\)[\s\S]*?state\.__tmCustomBoardLoading = true/,
        'combination-board switching must try the in-memory projection before entering the loading skeleton');
    assert.ok(loaderSource.indexOf('__tmRestoreGroupSessionTaskState') < loaderSource.indexOf("snapshotService?.load?.({"),
        'session memory caches must be attempted before reading the persistent snapshot store');
    assert.match(runtimeSource, /function __tmBuildCustomBoardDocumentFingerprints[\s\S]*?__tmBuildTaskProjectionDataSignature/,
        'combination-board cache invalidation must distinguish changed document content from repeated authoritative reads');
    assert.match(runtimeSource,
        /function __tmRememberCurrentCustomBoardProjectionCache[\s\S]*?sourceDocIds\.length === 0[\s\S]*?return false/,
        'a transient all-empty combination-board load must not cache an empty projection');
    assert.match(runtimeSource, /for \(let offset = 0; offset < refreshDocIds\.length; offset \+= 12\)/,
        'stale combination-board caches must refresh large change sets in bounded batches');
    assert.match(viewSwitchSource, /restoreResult = __tmTryRestoreCustomBoardReturnScope\(\)[\s\S]*?if \(!restoreResult\.restored\)\s*\{[\s\S]*?__tmRegularViewSwitchLoad = \{ openToken, started: false, missingDocs: restoreResult\.missingDocs \}/,
        'leaving a combination board must reuse the captured normal-view document scope when valid');
    assert.match(kanbanRenderSource, /const kanbanRenderMode = isCustomBoard \? 'comboBoard' : 'kanban'[\s\S]*?__tmStartProgressiveViewRender\(kanbanRenderMode\)/,
        'combination boards must reuse the existing view-window scheduler for bounded first paint');
    assert.match(kanbanRenderSource, /const reusable = columnPatch\?\.reuseEnabled[\s\S]*?data-tm-kanban-reuse/,
        'combination-board partial refreshes must reuse unchanged live cards');
    assert.match(viewSwitchSource, /state\.viewMode = next;[\s\S]*?customBoardProjectionRestored = __tmTryRestoreCachedCustomBoardProjection\(null\) === true;[\s\S]*?if \(!customBoardProjectionRestored\)\s*\{[\s\S]*?__tmBuildCustomBoardProjectionShell\(\)/,
        'combination-board projections must restore synchronously before the target view is rendered');
    assert.match(viewSwitchSource, /const loadCustomBoard = next === __TM_CUSTOM_BOARD_VIEW_MODE && !customBoardProjectionRestored;[\s\S]*?if \(loadCustomBoard \|\| \(regularLoad && !regularLoad\.started\)\)[\s\S]*?loadSelectedDocuments\(\{[\s\S]*?source: 'custom-board-view-switch'/,
        're-entering a cached combination board must not call the general document loader');
    assert.match(runtimeSource,
        /async function __tmReloadCustomBoardTasks\(\)[\s\S]*?loadSelectedDocuments\(\{[\s\S]*?source: 'custom-board-change'[\s\S]*?boardSnapshotFirstPaint: mobile[\s\S]*?retryEmptyDocScope: true/,
        'first opening an uncached board set must retry a transient empty document scope');
    assert.match(viewSwitchSource,
        /source: 'custom-board-view-switch'[\s\S]*?retryEmptyDocScope: loadCustomBoard/,
        'entering a combination board must recover from a transient empty document scope');
    assert.match(viewSwitchSource, /const leavingCustomBoard = prev === __TM_CUSTOM_BOARD_VIEW_MODE && next !== __TM_CUSTOM_BOARD_VIEW_MODE;[\s\S]*?const regularLoad = __tmRegularViewSwitchLoad;[\s\S]*?if \(regularLoad\) regularLoad\.started = true;[\s\S]*?loadSelectedDocuments\(\{\s*source: 'custom-board-view-switch'/,
        'leaving combination boards must load documents only when the existing memory scope cannot restore the regular view');
    assert.match(viewSwitchSource, /const boardLoadPending = loadCustomBoard \|\| __tmRegularViewSwitchLoad;[\s\S]*?const retainBody = boardLoadPending && pendingModal;[\s\S]*?Keep the outgoing shell visible for the whole read/,
        'board scope loads must keep the existing full-screen shell until snapshot/live data can replace it');
    assert.doesNotMatch(viewSwitchSource, /render:headers-fallback|const headersTimer =/,
        'slow board reads must not replace the outgoing view with an empty intermediate shell');
    assert.doesNotMatch(runtimeSource, /CUSTOM_BOARD_PROJECTION_CACHE_TTL/,
        'combination-board caches must not expire on a timer while their documents are unchanged');
    assert.match(runtimeSource, /__tmGetChangedCachedCustomBoardDocIds[\s\S]*?__tmRefreshAffectedDocsIncrementally\(\{[\s\S]*?commitView: false[\s\S]*?refreshView: false/,
        'changed cached projections must reuse the existing incremental document refresh');
    assert.match(runtimeSource, /custom-board-cache-refresh[\s\S]*?skipRender: true[\s\S]*?showInlineLoading: false/,
        'the full-load fallback must remain silent for oversized or unsupported incremental changes');
    assert.match(runtimeSource, /addedDocIds[\s\S]*?__tmRefreshCustomBoardDocuments\(\{[\s\S]*?docIds: fresh\.docIds, refreshDocIds: addedDocIds,[\s\S]*?reason: 'custom-board-scope-refresh'/,
        'scope changes must incrementally load only newly added documents');
    assert.match(runtimeSource, /window\.tmSelectCustomBoardSetFromTopbar = async function[\s\S]*?const savePromise = SettingsStore\.save\(\)[\s\S]*?__tmReloadCustomBoardTasks\(\)[\s\S]*?await savePromise/,
        'the topbar selector must render cached content before waiting for settings persistence');
    assert.ok(manifest.scripts.includes('main/35-custom-board-runtime.js'),
        'the custom-board runtime must be included in the plugin manifest');
    assert.match(viewSwitchSource,
        /function __tmShouldShowAiSidebar\(\)[\s\S]*?mode === 'comboBoard'/,
        'the AI workbench side dock must be available in combination-board views');

    console.log('custom board runtime contract tests passed');
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
