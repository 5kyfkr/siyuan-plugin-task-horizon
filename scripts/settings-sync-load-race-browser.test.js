'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { test, before, after } = require('node:test');
const { chromium } = require('./i18n-browser-fixture');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('src/task-horizon/manifest.main.json'));
let runtime = manifest.scripts.map(file => read('src/task-horizon/' + file)).join('\n');
const startup = runtime.lastIndexOf("    if (document.readyState === 'loading') {");
assert.ok(startup > 0);
runtime = runtime.slice(0, startup) + `
    Object.assign(groupProbe, { SettingsStore, state, reload: __tmReloadSyncedPluginData });
    __tmRefreshShellEntrances = () => {};
    globalThis.__tmProjectVisibility.load = async () => {};
    MetaStore.load = WhiteboardStore.load = SemanticDateRecognizedStore.load = async () => {};
})();`;

let server;
let browser;
let origin;

before(async () => {
    server = http.createServer((_req, res) => {
        res.setHeader('content-type', 'text/html');
        res.end('<!doctype html><title>Settings file authority</title>');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ headless: true });
});

after(async () => {
    await browser?.close();
    await new Promise(resolve => server?.close(resolve));
});

const settingsPath = '/data/storage/petal/siyuan-plugin-task-horizon/task-settings.json';
const templatePath = '/data/storage/petal/siyuan-plugin-task-horizon/task-templates.json';
const localSettings = {
    settingsUpdatedAt: 9000,
    docGroupSettingsUpdatedAt: 9000,
    currentGroupId: 'all',
    kanbanAppearance: 'classic',
    docGroups: [{ id: 'daily', name: 'Local stale group', docs: [] }],
};
const fileSettings = {
    settingsUpdatedAt: 200,
    currentGroupId: 'all',
    kanbanAppearance: 'lanes',
    docGroups: [{ id: 'daily', name: 'File group', docs: [] }, { id: 'new', name: 'New group', docs: [] }],
};

async function withPage({ holdInitialRead = false, includeSettingsFile = true, cache = localSettings, file = fileSettings, settingsResponse = null }, run) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
        await page.goto(origin);
        await page.evaluate(({ cache, includeSettingsFile, holdInitialRead, settingsPath, templatePath, fileSettings, settingsResponse }) => {
            if (cache.summaryFilter) localStorage.setItem('tm_summary_filter', JSON.stringify(cache.summaryFilter));
            localStorage.setItem('tm_settings_updated_at', JSON.stringify(cache.settingsUpdatedAt));
            localStorage.setItem('tm_doc_group_settings_updated_at', JSON.stringify(cache.docGroupSettingsUpdatedAt));
            localStorage.setItem('tm_current_group_id', JSON.stringify(cache.currentGroupId));
            localStorage.setItem('tm_kanban_appearance', JSON.stringify(cache.kanbanAppearance));
            localStorage.setItem('tm_doc_groups', JSON.stringify(cache.docGroups));
            localStorage.setItem('tm_settings_field_updated_at', JSON.stringify({ docGroups: 9999 }));
            window.groupProbe = {
                holdInitialRead,
                settingsResponse,
                reads: 0,
                writes: [],
                files: new Map([
                    [templatePath, { schemaVersion: 1, updatedAt: 100, items: [] }],
                    ...(includeSettingsFile ? [[settingsPath, fileSettings]] : []),
                ]),
            };
            window.fetch = async (url, options = {}) => {
                const probe = groupProbe;
                if (String(url).endsWith('/api/file/getFile')) {
                    const target = JSON.parse(options.body).path;
                    if (target === settingsPath) {
                        probe.reads++;
                        if (probe.settingsResponse) {
                            if (probe.settingsResponse.throws) throw new TypeError(probe.settingsResponse.throws);
                            return new Response(probe.settingsResponse.body, { status: probe.settingsResponse.status });
                        }
                        if (probe.holdInitialRead) {
                            probe.holdInitialRead = false;
                            probe.held = true;
                            await new Promise(resolve => { probe.release = resolve; });
                        }
                    }
                    // SiYuan 的 /api/file/getFile 以 202 + JSON 信封表示读取失败，404 表示文件不存在。
                    if (!probe.files.has(target)) return new Response(JSON.stringify({ code: 404, msg: 'not found', data: null }), { status: 202 });
                    return new Response(JSON.stringify(probe.files.get(target)), { status: 200 });
                }
                if (String(url).endsWith('/api/file/putFile')) {
                    const file = options.body.get('file');
                    if (file) {
                        const target = options.body.get('path');
                        const data = JSON.parse(await file.text());
                        probe.files.set(target, data);
                        probe.writes.push(target);
                    }
                }
                return new Response(JSON.stringify({ code: 0, data: [] }), { status: 200 });
            };
        }, { cache, includeSettingsFile, holdInitialRead, settingsPath, templatePath, fileSettings: file, settingsResponse });
        await page.addScriptTag({ content: runtime });
        await run(page);
    } finally {
        await page.close();
    }
}

test('a valid settings file replaces stale local cache even when the local clock is newer', () => withPage({}, async page => {
    await page.evaluate(() => groupProbe.SettingsStore.load());
    const loaded = await page.evaluate(() => ({
        groups: groupProbe.SettingsStore.data.docGroups.map(group => group.name),
        appearance: groupProbe.SettingsStore.data.kanbanAppearance,
        cachedGroups: JSON.parse(localStorage.getItem('tm_doc_groups')).map(group => group.name),
    }));
    assert.deepEqual(loaded.groups, ['File group', 'New group']);
    assert.equal(loaded.appearance, 'lanes');
    assert.deepEqual(loaded.cachedGroups, ['File group', 'New group']);
}));

test('summary filters migrate to petal and survive a fresh client without local storage', async () => {
    const file = { ...fileSettings, customFieldDefs: [{ id: 'milestone', name: 'Milestone', type: 'date' }] };
    const legacy = {
        preset: 'last_week_report', groupIds: ['daily'], statusIds: ['__done__'],
        customFieldFilters: { milestone: { from: '2026-12-10', to: '', includeEmpty: false } },
        fields: { schedules: false, customFieldIds: ['milestone'] },
        markdown: 'must not be persisted',
    };
    let published;
    await withPage({ file, cache: { ...localSettings, summaryFilter: legacy } }, async page => {
        const migrated = await page.evaluate(async settingsPath => {
            await groupProbe.SettingsStore.load();
            await tmShowSummaryModal();
            await groupProbe.SettingsStore.savePromise;
            return groupProbe.files.get(settingsPath).summaryFilter;
        }, settingsPath);
        assert.equal(migrated?.preset, 'last_week');
        assert.equal(migrated.groupBy, 'report');
        assert.deepEqual(migrated.customFieldFilters, legacy.customFieldFilters);
        assert.equal(Object.hasOwn(migrated, 'markdown'), false);

        const result = await page.evaluate(async settingsPath => {
            document.querySelector('[data-tm-summary="fieldRemark"]').click();
            document.querySelector('[data-tm-summary-action="group"][value="priority"]').click();
            document.querySelector('[data-tm-summary-action="close"]').click();
            const dirty = groupProbe.SettingsStore.saveDirty;
            await groupProbe.SettingsStore.savePromise;
            return { dirty, file: groupProbe.files.get(settingsPath) };
        }, settingsPath);
        assert.equal(result.dirty, false, 'closing should start writing before the debounce expires');
        published = result.file;
        assert.equal(published.kanbanAppearance, file.kanbanAppearance);
        assert.equal(published.summaryFilter.groupBy, 'priority');
        assert.equal(published.summaryFilter.fields.remark, true);
        assert.deepEqual(published.summaryFilter.groupIds, legacy.groupIds);
        assert.deepEqual(published.summaryFilter.customFieldFilters, legacy.customFieldFilters);
    });
    for (const stale of [null, { preset: 'today', groupBy: 'status' }]) {
        await withPage({ file: published, holdInitialRead: true }, async page => {
            await page.waitForFunction(() => groupProbe.held);
            const restored = await page.evaluate(async stale => {
                localStorage.clear();
                if (stale) localStorage.setItem('tm_summary_filter', JSON.stringify(stale));
                const opening = tmShowSummaryModal();
                groupProbe.release();
                await opening;
                const field = key => document.querySelector(`[data-tm-summary="${key}"]`);
                return {
                    preset: field('preset').value, groupBy: field('groupBy').value,
                    remark: field('fieldRemark').checked,
                    milestone: document.querySelector('[data-tm-summary-date-filter="milestone"] [data-tm-date-from]').value,
                    displayed: document.querySelector('[data-tm-summary-custom-field-display][value="milestone"]').checked,
                };
            }, stale);
            assert.deepEqual(restored, { preset: 'last_week', groupBy: 'priority', remark: true, milestone: '2026-12-10', displayed: true });
        });
    }
});

test('sync reload cannot join a pre-sync settings read and keep stale state', () => withPage({ holdInitialRead: true }, async page => {
    await page.evaluate(() => { groupProbe.initialLoad = groupProbe.SettingsStore.load(); });
    await page.waitForFunction(() => groupProbe.held === true);
    await page.evaluate(next => {
        groupProbe.files.set('/data/storage/petal/siyuan-plugin-task-horizon/task-settings.json', next);
        groupProbe.reloading = groupProbe.reload({ reason: 'sync', suppressStorageWrites: true });
    }, { ...fileSettings, docGroups: [{ id: 'synced', name: 'Synced group', docs: [] }] });
    await page.evaluate(async () => { groupProbe.release(); await groupProbe.reloading; });
    assert.deepEqual(
        await page.evaluate(() => groupProbe.SettingsStore.data.docGroups.map(group => group.name)),
        ['Synced group'],
    );
    assert.ok(await page.evaluate(() => groupProbe.reads >= 2));
}));

test('the local cache is only used to seed a missing settings file', () => withPage({
    includeSettingsFile: false, cache: { ...localSettings, summaryFilter: { preset: 'today_report' } },
}, async page => {
    await page.evaluate(() => groupProbe.SettingsStore.load());
    await page.waitForFunction(settingsPath => groupProbe.files.has(settingsPath), settingsPath);
    const result = await page.evaluate(settingsPath => ({
        groups: groupProbe.SettingsStore.data.docGroups.map(group => group.name),
        file: groupProbe.files.get(settingsPath),
        writes: groupProbe.writes.slice(),
    }), settingsPath);
    assert.deepEqual(result.groups, ['Local stale group']);
    assert.ok(result.file, `the migrated settings file must be written: ${JSON.stringify(result)}`);
    assert.deepEqual(result.file.docGroups.map(group => group.name), ['Local stale group']);
    assert.equal(result.file.summaryFilter.preset, 'today');
    assert.equal(result.file.summaryFilter.groupBy, 'report');
    assert.equal(Object.hasOwn(result.file, 'settingsFieldUpdatedAt'), false);
}));

test('a legacy HTTP 404 response still seeds the settings file from the local cache', () => withPage({
    includeSettingsFile: false,
    settingsResponse: { status: 404, body: '' },
}, async page => {
    await page.waitForFunction(settingsPath => groupProbe.files.has(settingsPath), settingsPath);
    const groups = await page.evaluate(settingsPath => groupProbe.files.get(settingsPath).docGroups.map(group => group.name), settingsPath);
    assert.deepEqual(groups, ['Local stale group']);
}));

test('a settings request that fails without a response keeps the file untouched', () => withPage({
    settingsResponse: { throws: 'Failed to fetch' },
}, async page => {
    await page.waitForFunction(() => groupProbe.SettingsStore.loadError !== '');
    const result = await page.evaluate(async ({ settingsPath }) => {
        const fileBefore = JSON.stringify(groupProbe.files.get(settingsPath));
        const saveError = await groupProbe.SettingsStore.save().then(() => '', error => error.message);
        await new Promise(resolve => setTimeout(resolve, 600));
        return {
            loaded: groupProbe.SettingsStore.loaded,
            loadError: String(groupProbe.SettingsStore.loadError || ''),
            saveError,
            fileKept: JSON.stringify(groupProbe.files.get(settingsPath)) === fileBefore,
            writes: groupProbe.writes.slice(),
        };
    }, { settingsPath });
    assert.equal(result.loaded, false);
    assert.ok(result.loadError);
    assert.match(result.saveError, /settings-read-failed/);
    assert.equal(result.fileKept, true);
    assert.deepEqual(result.writes, []);
}));

test('a failed settings read keeps the file and local cache instead of writing defaults', () => withPage({
    settingsResponse: { status: 202, body: JSON.stringify({ code: 500, msg: 'read failed', data: null }) },
}, async page => {
    // 运行时启动时会先做一次后台加载，这里等它失败后再检查是否有写盘。
    await page.waitForFunction(() => groupProbe.SettingsStore.loadError !== '');
    const result = await page.evaluate(async ({ settingsPath }) => {
        const fileBefore = JSON.stringify(groupProbe.files.get(settingsPath));
        const cacheBefore = localStorage.getItem('tm_kanban_appearance');
        groupProbe.SettingsStore.data.kanbanAppearance = 'classic';
        const saveError = await groupProbe.SettingsStore.save().then(() => '', error => error.message);
        await new Promise(resolve => setTimeout(resolve, 600));
        return {
            loaded: groupProbe.SettingsStore.loaded,
            loadError: String(groupProbe.SettingsStore.loadError || ''),
            saveError,
            fileKept: JSON.stringify(groupProbe.files.get(settingsPath)) === fileBefore,
            cacheKept: localStorage.getItem('tm_kanban_appearance') === cacheBefore,
            writes: groupProbe.writes.slice(),
        };
    }, { settingsPath });
    assert.equal(result.loaded, false);
    assert.match(result.loadError, /500/);
    assert.match(result.saveError, /settings-read-failed.*500/);
    assert.equal(result.fileKept, true);
    assert.equal(result.cacheKept, true);
    assert.deepEqual(result.writes, []);
}));

test('settings load replaces the in-memory defaults once the file can be read again', () => withPage({
    settingsResponse: { status: 202, body: JSON.stringify({ code: -1, msg: 'busy', data: null }) },
}, async page => {
    await page.waitForFunction(() => groupProbe.SettingsStore.loadError !== '');
    const result = await page.evaluate(async () => {
        const failed = {
            loaded: groupProbe.SettingsStore.loaded,
            loadError: String(groupProbe.SettingsStore.loadError || ''),
        };
        groupProbe.settingsResponse = null;
        await groupProbe.SettingsStore.load();
        return {
            failed,
            loaded: groupProbe.SettingsStore.loaded,
            loadError: String(groupProbe.SettingsStore.loadError || ''),
            groups: groupProbe.SettingsStore.data.docGroups.map(group => group.name),
            appearance: groupProbe.SettingsStore.data.kanbanAppearance,
        };
    });
    assert.equal(result.failed.loaded, false);
    assert.match(result.failed.loadError, /-1/);
    assert.equal(result.loaded, true);
    assert.equal(result.loadError, '');
    assert.deepEqual(result.groups, ['File group', 'New group']);
    assert.equal(result.appearance, 'lanes');
}));

test('two clients with different caches load the same synchronized file configuration', async () => {
    let first;
    let second;
    await withPage({ cache: { ...localSettings, docGroups: [{ id: 'a', name: 'Cache A', docs: [] }] } }, async page => {
        await page.evaluate(() => groupProbe.SettingsStore.load());
        first = await page.evaluate(() => groupProbe.SettingsStore.data.docGroups.map(group => group.name));
    });
    await withPage({ cache: { ...localSettings, docGroups: [{ id: 'b', name: 'Cache B', docs: [] }] } }, async page => {
        await page.evaluate(() => groupProbe.SettingsStore.load());
        second = await page.evaluate(() => groupProbe.SettingsStore.data.docGroups.map(group => group.name));
    });
    assert.deepEqual(first, ['File group', 'New group']);
    assert.deepEqual(second, first);
});

test('view switcher text style is written once and reloads on the other client', async () => {
    let published;
    await withPage({}, async page => {
        await page.evaluate(async () => {
            await groupProbe.SettingsStore.load();
            groupProbe.SettingsStore.data.enabledViews = ['list', 'calendar'];
            groupProbe.SettingsStore.data.shortcutSidebarEnabled = false;
            groupProbe.SettingsStore.data.enablePointsRewardIntegration = true;
            groupProbe.SettingsStore.data.pointsPenaltyScheduleEnabled = false;
            groupProbe.SettingsStore.data.docTitleGroupFocusEnabled = false;
            await updateViewSwitcherStyle('text');
        });
        await page.waitForFunction(settingsPath => groupProbe.files.get(settingsPath)?.viewSwitcherStyle === 'text', settingsPath);
        published = await page.evaluate(settingsPath => groupProbe.files.get(settingsPath), settingsPath);
        assert.equal(published.viewSwitcherStyle, 'text');
        assert.deepEqual(published.enabledViews, ['list', 'calendar']);
        assert.equal(published.shortcutSidebarEnabled, false);
        assert.equal(published.enablePointsRewardIntegration, true);
        assert.equal(published.pointsPenaltyScheduleEnabled, false);
        assert.equal(published.docTitleGroupFocusEnabled, false);
    });
    await withPage({ file: published }, async page => {
        const result = await page.evaluate(async next => {
            await groupProbe.SettingsStore.load();
            groupProbe.files.set('/data/storage/petal/siyuan-plugin-task-horizon/task-settings.json', next);
            groupProbe.styleRefreshes = [];
            groupProbe.controlRefreshes = [];
            groupProbe.enabledViewRefreshes = [];
            groupProbe.settingsChipRefreshes = [];
            groupProbe.pointsPenaltyRefreshes = [];
            groupProbe.docTitleMarkerRefreshes = [];
            groupProbe.shortcutSidebarRefreshes = [];
            groupProbe.state.__tmRefreshEnabledViewSettingsLight = () => groupProbe.enabledViewRefreshes.push(true);
            groupProbe.state.__tmRefreshViewSwitcherStyleSettingsLight = value => groupProbe.styleRefreshes.push(value);
            groupProbe.state.__tmSettingsChipLightRefresh = () => groupProbe.settingsChipRefreshes.push(true);
            globalThis.__tmRefreshViewSwitcherControlsInPlace = () => {
                groupProbe.controlRefreshes.push(groupProbe.SettingsStore.data.viewSwitcherStyle);
                return true;
            };
            globalThis.__tmPointsPenaltyRuntimeRefresh = options => groupProbe.pointsPenaltyRefreshes.push(options.reason);
            globalThis.__tmMarkDocTitleMarkersDirty = (docIds, options) => groupProbe.docTitleMarkerRefreshes.push({ docIds, options });
            globalThis.__tmRefreshShortcutSidebarEnabled = () => groupProbe.shortcutSidebarRefreshes.push(true);
            await groupProbe.reload({ reason: 'sync', suppressStorageWrites: true });
            return {
                value: groupProbe.SettingsStore.data.viewSwitcherStyle,
                enabledViews: groupProbe.SettingsStore.data.enabledViews,
                shortcutSidebarEnabled: groupProbe.SettingsStore.data.shortcutSidebarEnabled,
                enablePointsRewardIntegration: groupProbe.SettingsStore.data.enablePointsRewardIntegration,
                pointsPenaltyScheduleEnabled: groupProbe.SettingsStore.data.pointsPenaltyScheduleEnabled,
                docTitleGroupFocusEnabled: groupProbe.SettingsStore.data.docTitleGroupFocusEnabled,
                enabledViewRefreshes: groupProbe.enabledViewRefreshes,
                styleRefreshes: groupProbe.styleRefreshes,
                settingsChipRefreshes: groupProbe.settingsChipRefreshes,
                controlRefreshes: groupProbe.controlRefreshes,
                pointsPenaltyRefreshes: groupProbe.pointsPenaltyRefreshes,
                docTitleMarkerRefreshes: groupProbe.docTitleMarkerRefreshes,
                shortcutSidebarRefreshes: groupProbe.shortcutSidebarRefreshes,
            };
        }, published);
        assert.equal(result.value, 'text');
        assert.deepEqual(result.enabledViews, ['list', 'calendar']);
        assert.equal(result.shortcutSidebarEnabled, false);
        assert.equal(result.enablePointsRewardIntegration, true);
        assert.equal(result.pointsPenaltyScheduleEnabled, false);
        assert.equal(result.docTitleGroupFocusEnabled, false);
        assert.deepEqual(result.enabledViewRefreshes, [true]);
        assert.deepEqual(result.styleRefreshes, ['text']);
        assert.deepEqual(result.settingsChipRefreshes, [true]);
        assert.deepEqual(result.controlRefreshes, ['text']);
        assert.deepEqual(result.pointsPenaltyRefreshes, ['sync:sync']);
        assert.deepEqual(result.shortcutSidebarRefreshes, [true]);
        assert.ok(result.docTitleMarkerRefreshes.some(call =>
            call.docIds === null
            && call.options?.tasks === true
            && call.options?.scope === true
            && call.options?.duration === true
        ));
    });
});

test('per-board background choices survive a fresh client without a local cache', async () => {
    const colors = { 'document:sample-a': 'sand', 'document:sample-b': 'sage', 'docGroup:daily': 'gray', 'tabGroup:project': 'lavender' };
    let published;
    await withPage({file:{...fileSettings,whiteboardBackground:'lavender'}}, async page => {
        published = await page.evaluate(async ({settingsPath,colors}) => {
            const settings = groupProbe.SettingsStore;
            await settings.load();
            const initial = settings.data.whiteboardBackgroundByScope;
            settings.data.whiteboardBackgroundByScope = colors;
            await settings.save();
            await settings.saveNow();
            return {initial,file:groupProbe.files.get(settingsPath)};
        }, {settingsPath,colors});
        assert.deepEqual(published.initial, {}, 'old shared colors must not apply to unconfigured boards');
        assert.deepEqual(published.file.whiteboardBackgroundByScope, colors);
    });
    await withPage({file:published.file}, async page => {
        const restored = await page.evaluate(async () => {
            await groupProbe.SettingsStore.load();
            return [groupProbe.SettingsStore.data.whiteboardBackgroundByScope,JSON.parse(localStorage.getItem('tm_whiteboard_background_by_scope'))];
        });
        assert.deepEqual(restored, [colors,colors]);
    });
});

test('saving shared settings writes the current file payload without field timestamps', () => withPage({}, async page => {
    await page.evaluate(async () => {
        await groupProbe.SettingsStore.load();
        groupProbe.SettingsStore.data.kanbanAppearance = 'classic';
        await groupProbe.SettingsStore.save();
        await groupProbe.SettingsStore.saveNow();
    });
    const file = await page.evaluate(settingsPath => groupProbe.files.get(settingsPath), settingsPath);
    assert.equal(file.kanbanAppearance, 'classic');
    assert.equal(Object.hasOwn(file, 'settingsFieldUpdatedAt'), false);
}));
