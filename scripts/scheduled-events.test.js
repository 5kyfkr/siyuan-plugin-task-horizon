const assert = require('assert');
const fs = require('./i18n-source-fixture');
const path = require('path');
const vm = require('./i18n-vm-fixture');

const root = path.resolve(__dirname, '..');
const timerHarnesses = [];

function createTestTimers() {
    const pending = new Set();
    let now = Date.now();
    class TestDate extends Date {
        constructor(...args) { super(...(args.length ? args : [now])); }
        static now() { return now; }
    }
    const timers = {
        Date: TestDate,
        setTimeout(handler, delay, ...args) {
            const timer = { handler: () => handler(...args), delay: Number(delay) || 0 };
            pending.add(timer);
            // Long background work is advanced explicitly; short async work
            // retains its normal scheduling so existing race checks still run.
            if (timer.delay < 5000) timer.native = setTimeout(() => {
                pending.delete(timer);
                timer.handler();
            }, timer.delay);
            return timer;
        },
        clearTimeout(timer) {
            if (timer?.native) clearTimeout(timer.native);
            pending.delete(timer);
        },
        delays() { return Array.from(pending, timer => timer.delay); },
        async advance(delay) {
            now += delay;
            for (const timer of Array.from(pending).filter(timer => timer.delay === delay)) {
                timers.clearTimeout(timer);
                await timer.handler();
            }
        },
        dispose() { for (const timer of pending) timers.clearTimeout(timer); },
    };
    timerHarnesses.push(timers);
    return timers;
}

function loadScheduledCore() {
    const timers = createTestTimers();
    const source = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/65-scheduled-events-runtime.js'), 'utf8');
    const hints = [];
    const eventHandlers = new Map();
    const context = {
        console,
        Date: timers.Date,
        Math,
        Promise,
        Set,
        Map,
        JSON,
        setTimeout: timers.setTimeout,
        clearTimeout: timers.clearTimeout,
        hint: (...args) => hints.push(args),
        window: {
            siyuan: { config: { system: { kernelVersion: '3.7.3' } } },
            addEventListener(type, handler) { eventHandlers.set(type, handler); },
            removeEventListener(type) { eventHandlers.delete(type); },
            dispatchEvent(event) { eventHandlers.get(event.type)?.(event); },
        },
        document: {
            visibilityState: 'visible',
            addEventListener() {},
            removeEventListener() {},
        },
    };
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(source, context, { filename: '65-scheduled-events-runtime.js' });
    return { ...context.__tmScheduledEventsTest, context, hints, timers, eventHandlers };
}

function loadAutomationSafety() {
    const timers = createTestTimers();
    const source = fs.readFileSync(path.join(root, 'src/ai/agent-workbench.js'), 'utf8');
    const context = {
        console,
        Date,
        Math,
        Promise,
        Set,
        Map,
        JSON,
        AbortController,
        TextDecoder,
        HTMLElement: class {},
        setTimeout: timers.setTimeout,
        clearTimeout: timers.clearTimeout,
        window: {},
    };
    context.interactionResponse = { ok: true, status: 200, text: async () => '' };
    context.fetch = async () => context.interactionResponse;
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(source, context, { filename: 'agent-workbench.js' });
    return { ...context.__tmAIAutomationTest, context, timers };
}

function loadAutomationSessions(initial = []) {
    const automation = loadAutomationSafety();
    const sessions = new Map(initial.map(session => [session.id, JSON.parse(JSON.stringify(session))]));
    const requests = [];
    const harness = { ...automation, sessions, requests, failFinalSave: false };
    const jsonResponse = payload => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(JSON.stringify(payload)) });
    automation.context.fetch = async (url, options = {}) => {
        const route = String(url).replace('/api/ai/agent', '');
        const body = options.body ? JSON.parse(options.body) : {};
        requests.push({ route, body });
        if (route === '/getSession') return jsonResponse(sessions.has(body.id)
            ? { code: 0, data: sessions.get(body.id) }
            : { code: -1, msg: `open /data/storage/ai/agent/sessions/${body.id}/session.json: no such file or directory` });
        if (route === '/saveSession') {
            if (body.commitTurnID && harness.failFinalSave) return jsonResponse({ code: -1, msg: 'disk write failed' });
            const session = { ...body, revision: Number(sessions.get(body.id)?.revision || 0) + 1 };
            delete session.expectedRevision;
            sessions.set(body.id, session);
            return jsonResponse({ code: 0, data: { revision: session.revision, session } });
        }
        if (route === '/chat') {
            const encoded = new TextEncoder().encode('event: turn\ndata: {"turnID":"test-turn"}\n\nevent: content\ndata: {"token":"Done"}\n\nevent: done\ndata: {"turnID":"test-turn"}\n\n');
            let reads = 0;
            return { ok: true, status: 200, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({ read: async () => reads++ === 0 ? { done: false, value: encoded } : { done: true } }) } };
        }
        if (route === '/lsSessions') return jsonResponse({ code: 0, data: { sessions: [...sessions.values()], total: sessions.size } });
        throw new Error(`unexpected request: ${route}`);
    };
    return harness;
}

function event(overrides = {}) {
    const base = {
        id: 'evt-1',
        type: 'agent_prompt',
        createdAt: new Date(2026, 6, 1, 0, 0).getTime(),
        name: 'Test',
        enabled: true,
        prompt: 'Summarize',
        condition: 'always',
        schedule: { kind: 'daily', date: '', weekday: 1, time: '19:00' },
        output: { mode: 'notification', documentId: '' },
    };
    return {
        ...base,
        ...overrides,
        schedule: { ...base.schedule, ...(overrides.schedule || {}) },
        output: { ...base.output, ...(overrides.output || {}) },
    };
}

async function run() {
    const core = loadScheduledCore();
    const calendarSource = fs.readFileSync(path.join(root, 'calendar-view.js'), 'utf8');
    const scheduledRuntimeSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/65-scheduled-events-runtime.js'), 'utf8');
    const kernelSource = fs.readFileSync(path.join(root, 'kernel.js'), 'utf8');
    const settingsScreenSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/60-settings-screen.js'), 'utf8');
    const scheduledSettingsSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/66-scheduled-events-settings.js'), 'utf8');
    const exportRuntimeSource = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/64-export-runtime.js'), 'utf8');
    const taskStyles = fs.readFileSync(path.join(root, 'task-horizon.css'), 'utf8');
    assert.match(scheduledRuntimeSource, /taskHorizonLoadAgentSchedules/, 'scheduled-event UI must read the shared kernel store');
    assert.match(scheduledRuntimeSource, /taskHorizonReplaceAgentSchedules/, 'scheduled-event UI must atomically replace the shared kernel snapshot');
    assert.doesNotMatch(scheduledRuntimeSource, /for \(const event of SettingsStore\.data\.scheduledEvents\)[\s\S]*taskHorizonSaveAgentSchedule/, 'scheduled-event persistence must not rewrite the full file once per event');
    assert.match(scheduledRuntimeSource, /taskHorizonClaimAgentScheduleOccurrence/, 'scheduled-event execution must claim an occurrence atomically in the kernel');
    assert.match(scheduledRuntimeSource, /taskHorizonRenewAgentScheduleOccurrence/, 'long-running scheduled events must renew their Kernel lease');
    assert.match(scheduledRuntimeSource, /taskHorizonFinishAgentScheduleOccurrence/, 'scheduled-event execution must finish an occurrence through the kernel');
    assert.match(scheduledRuntimeSource, /TM_SCHEDULED_KERNEL_RPC_TIMEOUT_MS/, 'scheduled Kernel calls must not hang the minute runner indefinitely');
    assert.match(scheduledRuntimeSource, /finally\s*\{\s*__tmScheduledArmTimer\(generation\);\s*\}/, 'the minute timer must re-arm after both successful and failed checks within its lifecycle');
    assert.match(scheduledRuntimeSource, /delivery_commit_pending/, 'successful delivery must be checkpointed separately from its final Kernel commit');
    assert.match(scheduledRuntimeSource, /__tmScheduledFinishWithRetry/, 'completion commits must retry without re-delivering content');
    assert.match(scheduledRuntimeSource, /__tmScheduledIsDesktopRuntime/, 'scheduled events must have a single desktop-only runtime guard');
    assert.match(scheduledRuntimeSource, /if \(!manual && !__tmScheduledIsDesktopRuntime\(\)\)/, 'only automatic scheduled runs must require a desktop runtime');
    assert.match(scheduledRuntimeSource, /__tmBackendAdapter\.prependBlock/, 'top document delivery must use the native prepend path');
    assert.match(scheduledRuntimeSource, /daily_note/, 'scheduled output must support writing to today\'s diary');
    assert.match(scheduledRuntimeSource, /__tmScheduledStripDuplicateLeadingHeading/, 'scheduled document delivery must remove a duplicated leading result heading');
    assert.match(scheduledRuntimeSource, /__tmScheduledSanitizeOutput/, 'scheduled delivery must sanitize leaked unattended control text before persisting results');
    assert.match(scheduledRuntimeSource, /__tmScheduledNeutralizeTaskMarkers/, 'document delivery must not persist report checkboxes as real tasks');
    assert.equal(scheduledRuntimeSource.includes('__tmScheduledFocusInstruction'), true, 'scheduled summaries must have a dedicated focus-data instruction');
    assert.equal(scheduledRuntimeSource.includes('query_focus_statistics'), true, 'scheduled summaries must use the focus MCP contract');
    assert.equal(scheduledRuntimeSource.includes('custom-tomato-applied-records'), true, 'scheduled summaries must identify the internal Tomato deduplication attribute');
    assert.match(kernelSource, /action === 'insertBlock' \|\| action === 'appendBlock' \|\| action === 'prependBlock'/, 'the Kernel block gateway must support native prepend writes');
    assert.match(kernelSource, /\['notification', 'document', 'daily_note'\]/, 'the Kernel schedule schema must expose diary output');
    assert.match(scheduledRuntimeSource, /onSessionSaved: \(session\) => __tmScheduledRecordConversation\(event, session\)/, 'a saved session must be bound before the model runs');
    assert.match(scheduledRuntimeSource, /error\?\.sessionID[\s\S]*scheduled conversation binding update failed/, 'a replacement session must remain bound even when the Agent run later fails');
    assert.doesNotMatch(scheduledRuntimeSource, /Math\.random\(\).*420/, 'scheduled-event deduplication must not rely on randomized frontend timing');
    assert.match(exportRuntimeSource, /scheduledEvents\?\.importDefinitions/, 'settings import must persist scheduled definitions through the scheduled-event domain API');

    assert.equal(settingsScreenSource.includes('data-tab="scheduled"'), false, 'scheduled events must not use a standalone settings tab');
    assert.equal(settingsScreenSource.includes("const scheduledEventsPanel = __tmRenderScheduledEventsSettingsPanel();"), true, 'AI settings must render scheduled events');
    assert.equal(settingsScreenSource.includes("if (v === 'scheduled') return 'ai';"), true, 'legacy scheduled links must route to AI settings');
    assert.match(settingsScreenSource, /targetTab !== currentTab \|\| !settingsOpen/, 'scheduled settings links must reopen a closed settings window');
    assert.equal(scheduledSettingsSource.includes("__tmSettingsSearchAttrs('ai', '定时事件'"), true, 'scheduled settings search entry must belong to AI');
    assert.equal(scheduledSettingsSource.includes("state.settingsActiveTab === 'ai'"), true, 'scheduled editor actions must rerender the AI settings page');
    assert.match(scheduledSettingsSource, /__tmPhosphorBoldSvg/, 'scheduled actions must use Phosphor Bold icons');
    assert.match(scheduledSettingsSource, /chat-circle-text/, 'scheduled conversations must use the Phosphor chat icon');
    assert.match(taskStyles, /grid-template-columns: repeat\(5, 30px\)/, 'scheduled rows must reserve all five action slots');
    assert.match(taskStyles, /@container scheduled-events \(max-width: 720px\)/, 'scheduled rows must adapt to the settings panel width');
    assert.match(scheduledSettingsSource, /系统通知未发送/, 'manual runs must surface system notification failures');
    assert.equal(calendarSource.includes('showCompletionNotification: showScheduleCompletionNotification'), true, 'calendar completion notifications must be reusable by scheduled events');
    assert.match(calendarSource, /async function showScheduleSystemNotification/, 'system notification delivery must be awaitable');
    assert.equal(core.neutralizeTaskMarkers('- [x] 最后一项\n1. [ ] 下一项\n普通文本'), '- 最后一项\n1. 下一项\n普通文本');
    assert.match(core.focusInstruction(new Date(2026, 6, 15, 19, 0)), /query_focus_statistics/);
    assert.match(core.focusInstruction(new Date(2026, 6, 15, 19, 0)), /custom-tomato-applied-records/);

    {
        const mobile = loadScheduledCore();
        mobile.context.__tmIsRuntimeMobileClient = () => true;
        assert.equal(mobile.isDesktopRuntime(), false, 'mobile runtimes must not be treated as scheduled-event executors');
        mobile.context.SettingsStore = { data: { scheduledEvents: [event({ id: 'evt-mobile' })] } };
        let manualRunCalled = false;
        mobile.context.__tmCallTaskHorizonKernelRpc = async (name, input) => {
            if (name === 'taskHorizonClaimAgentScheduleOccurrence') {
                manualRunCalled = input.manual === true;
                return { available: true, data: { claimed: false } };
            }
            throw new Error(`unexpected RPC: ${name}`);
        };
        const result = await mobile.context['siyuan-plugin-task-horizon'].scheduledEvents.runNow('evt-mobile');
        assert.equal(manualRunCalled, true, 'mobile users must still be able to invoke a manual run');
        assert.equal(result.status, 'deduplicated');
        manualRunCalled = false;
        await mobile.context['siyuan-plugin-task-horizon'].scheduledEvents.refresh();
        assert.equal(manualRunCalled, false, 'mobile automatic checks must not claim scheduled occurrences');
        mobile.context['siyuan-plugin-task-horizon'].scheduledEvents.dispose();
    }

    {
        const recovery = loadScheduledCore();
        const localEvent = event({ id: 'evt-local-recovery', enabled: false });
        let kernelEvents = null;
        let replaceCalls = 0;
        let settingsSaves = 0;
        recovery.context.SettingsStore = {
            data: { scheduledEvents: [localEvent], scheduledEventsSchemaVersion: 2 },
            syncToLocal() {},
            async save() { settingsSaves += 1; },
        };
        recovery.context.__tmCallTaskHorizonKernelRpc = async (name, input) => {
            if (name === 'taskHorizonLoadAgentSchedules') {
                if (kernelEvents === null) {
                    const error = new Error('scheduled event file is missing');
                    error.code = 'STORAGE_MISSING';
                    throw error;
                }
                return { available: true, data: kernelEvents };
            }
            if (name === 'taskHorizonReplaceAgentSchedules') {
                replaceCalls += 1;
                kernelEvents = input.events;
                return { available: true, data: kernelEvents };
            }
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = recovery.context['siyuan-plugin-task-horizon'].scheduledEvents;
        api.init();
        assert.deepEqual(recovery.timers.delays(), [60000], 'startup reconciliation must wait one minute before reading scheduled events');
        await recovery.timers.advance(60000);
        await new Promise((resolve) => setTimeout(resolve, 20));
        assert.equal(replaceCalls, 1, 'a missing Kernel file must be restored from the ordinary settings mirror even after schema migration');
        assert.equal(kernelEvents[0].id, localEvent.id);
        assert.equal(settingsSaves, 1, 'recovery must retain the synchronized settings mirror');
        api.dispose();
    }

    {
        const unavailable = loadScheduledCore();
        const localEvent = event({ id: 'evt-local-unavailable', enabled: false });
        let replaceCalls = 0;
        unavailable.context.SettingsStore = {
            data: { scheduledEvents: [localEvent], scheduledEventsSchemaVersion: 2 },
            syncToLocal() {},
            async save() {},
        };
        unavailable.context.__tmCallTaskHorizonKernelRpc = async (name) => {
            if (name === 'taskHorizonLoadAgentSchedules') return { available: false, data: null };
            if (name === 'taskHorizonReplaceAgentSchedules') {
                replaceCalls += 1;
                return { available: true, data: [] };
            }
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = unavailable.context['siyuan-plugin-task-horizon'].scheduledEvents;
        api.init();
        await unavailable.timers.advance(60000);
        await new Promise((resolve) => setTimeout(resolve, 20));
        assert.equal(replaceCalls, 0, 'a transient Kernel outage must not overwrite a potentially newer schedule file');
        assert.equal(api.list()[0].id, localEvent.id, 'the local recovery mirror must remain visible during a transient outage');
        api.dispose();
    }

    {
        const validEmpty = loadScheduledCore();
        const localEvent = event({ id: 'evt-stale-local', enabled: false });
        let replaceCalls = 0;
        validEmpty.context.SettingsStore = {
            data: { scheduledEvents: [localEvent], scheduledEventsSchemaVersion: 2 },
            syncToLocal() {},
            async save() {},
        };
        validEmpty.context.__tmCallTaskHorizonKernelRpc = async (name) => {
            if (name === 'taskHorizonLoadAgentSchedules') return { available: true, data: [] };
            if (name === 'taskHorizonReplaceAgentSchedules') {
                replaceCalls += 1;
                return { available: true, data: [] };
            }
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = validEmpty.context['siyuan-plugin-task-horizon'].scheduledEvents;
        api.init();
        await validEmpty.timers.advance(60000);
        await new Promise((resolve) => setTimeout(resolve, 20));
        assert.equal(replaceCalls, 0, 'an existing empty Kernel list must not resurrect stale local events');
        assert.equal(api.list().length, 0);
        api.dispose();
    }

    {
        const syncing = loadScheduledCore();
        const scheduled = event({ id: 'evt-startup-sync-wait', enabled: false });
        let loadCalls = 0;
        syncing.context.globalThis.__taskHorizonSiyuanSyncStatus = { status: 'syncing' };
        syncing.context.SettingsStore = {
            data: { scheduledEvents: [scheduled], scheduledEventsSchemaVersion: 2 },
            syncToLocal() {},
            async save() {},
        };
        syncing.context.__tmCallTaskHorizonKernelRpc = async (name) => {
            if (name === 'taskHorizonLoadAgentSchedules') {
                loadCalls += 1;
                return { available: true, data: [scheduled] };
            }
            if (name === 'taskHorizonClaimAgentScheduleOccurrence') return { available: false, data: null };
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = syncing.context['siyuan-plugin-task-horizon'].scheduledEvents;
        api.init();
        await syncing.timers.advance(60000);
        assert.equal(loadCalls, 0, 'startup reconciliation must wait while SiYuan is syncing');
        syncing.context.globalThis.__taskHorizonSiyuanSyncStatus = { status: 'synced' };
        syncing.context.window.dispatchEvent({
            type: 'tm:task-horizon-siyuan-sync-status',
            detail: { status: 'synced' },
        });
        await new Promise((resolve) => setTimeout(resolve, 20));
        assert.ok(loadCalls >= 1, 'sync completion must resume the pending startup check');
        api.dispose();
    }

    {
        const transient = loadScheduledCore();
        const now = new Date();
        const timers = new Map();
        let timerID = 0;
        transient.context.console = { ...console, warn() {} };
        transient.context.setTimeout = (handler, delay) => {
            const id = ++timerID;
            timers.set(id, { handler, delay });
            return id;
        };
        transient.context.clearTimeout = (id) => timers.delete(id);
        const due = event({
            createdAt: now.getTime() - 86400000,
            schedule: { time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` },
        });
        transient.context.SettingsStore = { data: { scheduledEvents: [due] }, syncToLocal() {} };
        transient.context.__tmCallTaskHorizonKernelRpc = async (name) => {
            if (name === 'taskHorizonLoadAgentSchedules') return { available: true, data: [due] };
            if (name === 'taskHorizonClaimAgentScheduleOccurrence') return { available: false, data: null };
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = transient.context['siyuan-plugin-task-horizon'].scheduledEvents;
        await api.refresh();
        assert.equal(timers.size, 1, 'a transient claim failure must still leave one minute timer armed');
        api.dispose();
        assert.equal(timers.size, 0);
    }

    {
        const completion = loadScheduledCore();
        let stored = event({ id: 'evt-finish-retry', conversationId: 'session-1' });
        let notifications = 0;
        let finishCalls = 0;
        completion.context.SettingsStore = { data: { scheduledEvents: [stored], aiExperienceMode: 'agent' }, syncToLocal() {} };
        completion.context.__tmAI = {
            async ensureAutomationConversation() { return 'session-1'; },
            async runAutomation(request) {
                assert.equal(request.sessionID, 'session-1');
                const session = { sessionID: 'session-1', sessionUpdatedAt: 200, sessionTitle: '定时：Test' };
                await request.onSessionSaved(session);
                assert.equal(stored.conversationUpdatedAt, 200, 'confirmed conversation metadata must persist before the model runs');
                return { title: 'Result', markdown: 'Done', ...session, sessionUpdatedAt: 300 };
            },
        };
        completion.context.__tmCalendar = { async showSystemNotification() { notifications += 1; return { ok: true }; } };
        completion.context.__tmCallTaskHorizonKernelRpc = async (name, input) => {
            if (name === 'taskHorizonReplaceAgentSchedules') {
                stored = input.events.find((item) => item.id === stored.id) || stored;
                return { available: true, data: input.events };
            }
            if (name === 'taskHorizonClaimAgentScheduleOccurrence') {
                stored.lastRun = { occurrenceKey: input.occurrenceKey, status: 'running' };
                return { available: true, data: { claimed: true, ownerID: 'manual-owner', event: stored } };
            }
            if (name === 'taskHorizonFinishAgentScheduleOccurrence') {
                finishCalls += 1;
                if (finishCalls === 1) throw new Error('transient finish failure');
                stored.lastRun = { ...stored.lastRun, ...input.patch, status: input.status };
                return { available: true, data: stored };
            }
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = completion.context['siyuan-plugin-task-horizon'].scheduledEvents;
        const result = await api.runNow(stored.id);
        assert.equal(result.status, 'succeeded');
        assert.equal(notifications, 1, 'a completion retry must not deliver the result twice');
        assert.equal(finishCalls, 2, 'the completion state should retry after a transient failure');
        assert.equal(api.list().find((item) => item.id === stored.id)?.conversationId, 'session-1', 'each run must retain the same scheduled-event conversation');
        assert.equal(stored.conversationUpdatedAt, 300);
        assert.equal(stored.conversationTitle, '定时：Test');
        api.dispose();
    }

    {
        const scheduled = loadScheduledCore();
        const automation = loadAutomationSessions();
        let stored = event({ id: 'evt-binding-retry', includeInternalPrompt: false });
        let failedBindingWrites = 0;
        let expectedWatermark = 0;
        scheduled.context.SettingsStore = { data: { scheduledEvents: [stored], aiExperienceMode: 'agent' }, syncToLocal() {} };
        scheduled.context.__tmAI = { runAutomation(request) {
            assert.ok(request.sessionUpdatedAt >= expectedWatermark, 'claim responses must not erase a newer in-memory conversation watermark');
            return automation.runAutomation(request);
        } };
        scheduled.context.__tmCalendar = { async showSystemNotification() { return { ok: true }; } };
        scheduled.context.__tmCallTaskHorizonKernelRpc = async (name, input) => {
            if (name === 'taskHorizonClaimAgentScheduleOccurrence') return { available: true, data: { claimed: true, ownerID: 'manual', event: JSON.parse(JSON.stringify(stored)) } };
            if (name === 'taskHorizonReplaceAgentSchedules') {
                if (failedBindingWrites++ === 0) throw new Error('transient binding write failure');
                stored = JSON.parse(JSON.stringify(input.events[0]));
                return { available: true, data: [stored] };
            }
            if (name === 'taskHorizonFinishAgentScheduleOccurrence') {
                stored.lastRun = { ...stored.lastRun, ...input.patch, status: input.status };
                return { available: true, data: stored };
            }
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = scheduled.context['siyuan-plugin-task-horizon'].scheduledEvents;
        const failed = await api.runNow(stored.id);
        assert.equal(failed.status, 'failed');
        assert.equal(automation.requests.some(item => item.route === '/chat'), false);
        const boundID = stored.conversationId;
        assert.ok(boundID, 'a transient binding failure must still checkpoint the already created conversation for retry');
        assert.ok(stored.conversationUpdatedAt > 0);
        expectedWatermark = stored.conversationUpdatedAt;
        stored = { ...stored, conversationUpdatedAt: expectedWatermark - 1 };
        const succeeded = await api.runNow(stored.id);
        assert.equal(succeeded.status, 'succeeded');
        assert.equal(succeeded.conversationId, boundID);
        assert.equal(automation.sessions.size, 1, 'retrying a failed first execution must reuse its prepared conversation');
        assert.equal(stored.conversationTitle, `定时：${stored.name}`);
        assert.equal(stored.conversationUpdatedAt, automation.sessions.get(boundID).updatedAt);
        api.dispose();
    }

    {
        const scheduled = loadScheduledCore();
        const automation = loadAutomationSessions();
        let stored = event({ id: 'evt-sync-during-binding', includeInternalPrompt: false });
        scheduled.context.console = { ...console, warn() {} };
        scheduled.context.SettingsStore = { data: { scheduledEvents: [stored], aiExperienceMode: 'agent' }, syncToLocal() {} };
        scheduled.context.__tmAI = { runAutomation: automation.runAutomation };
        scheduled.context.__tmCallTaskHorizonKernelRpc = async (name, input) => {
            if (name === 'taskHorizonClaimAgentScheduleOccurrence') return { available: true, data: { claimed: true, ownerID: 'manual', event: stored } };
            if (name === 'taskHorizonReplaceAgentSchedules') {
                stored = { ...input.events[0], conversationUpdatedAt: input.events[0].conversationUpdatedAt + 1000 };
                return { available: true, data: [stored] };
            }
            if (name === 'taskHorizonFinishAgentScheduleOccurrence') {
                stored.lastRun = { ...stored.lastRun, ...input.patch, status: input.status };
                return { available: true, data: stored };
            }
            throw new Error(`unexpected RPC: ${name}`);
        };
        const api = scheduled.context['siyuan-plugin-task-horizon'].scheduledEvents;
        const result = await api.runNow(stored.id);
        assert.equal(result.status, 'failed');
        assert.match(result.error, /更新的同步版本/);
        assert.equal(automation.requests.some(item => item.route === '/chat'), false, 'a newer sync version discovered during binding must stop the model request');
        assert.equal(automation.sessions.size, 1);
        api.dispose();
    }

    {
        const saved = [];
        const existing = event({
            conversationId: '20260715100000-abc1234',
            conversationUpdatedAt: 300,
            conversationTitle: '定时：Test',
            lastOccurrence: { occurrenceKey: 'evt-1:old', status: 'succeeded', attempts: 1 },
            lastRun: { occurrenceKey: 'evt-1:old', status: 'succeeded', markdown: '保留结果' },
        });
        core.context.SettingsStore = {
            data: { scheduledEvents: [existing] },
            syncToLocal() {},
        };
        core.context.__tmCallTaskHorizonKernelRpc = async (name, value) => {
            if (name === 'taskHorizonReplaceAgentSchedules') {
                saved.push(JSON.parse(JSON.stringify(value.events)));
                return { available: true, data: value.events };
            }
            return { available: true, data: value };
        };
        const api = core.context['siyuan-plugin-task-horizon'].scheduledEvents;
        const imported = await api.importDefinitions([
            event({ name: 'Imported definition', conversationId: '', lastOccurrence: {}, lastRun: {} }),
            event({ id: 'evt-2', name: 'New definition' }),
        ]);
        assert.equal(imported.length, 2);
        assert.equal(imported[0].name, 'Imported definition');
        assert.equal(imported[0].conversationId, '20260715100000-abc1234', 'import must preserve the existing conversation binding');
        assert.equal(imported[0].conversationUpdatedAt, 300, 'import must retain the confirmed session watermark');
        assert.equal(imported[0].conversationTitle, '定时：Test');
        assert.equal(imported[0].lastRun.markdown, '保留结果', 'import must preserve execution state');
        assert.equal(saved.length, 1, 'import must persist the merged definitions in one atomic Kernel write');
        assert.equal(saved[0].length, 2);
        api.dispose();
    }

    {
        const legacy = core.normalizeEvent(event({
            output: { mode: 'document', documentId: '20260716080000-doc0001' },
        }));
        assert.equal(legacy.output.documentMode, 'target', 'legacy document outputs must keep writing to the selected document');
        assert.equal(legacy.output.insertPosition, 'bottom', 'legacy document outputs must keep appending at the bottom');
        const diary = core.normalizeEvent(event({ output: { mode: 'daily_note' } }));
        assert.equal(diary.output.mode, 'daily_note', 'diary output mode must survive frontend normalization');
        assert.equal(core.validate(diary), '', 'diary output must not require a target document ID');

        const notifications = [];
        core.context.__tmCalendar = {
            showSystemNotification: async (...args) => {
                notifications.push(args);
                await new Promise((resolve) => setTimeout(resolve, 5));
                return { ok: true, id: 42 };
            },
        };
        const delivered = await core.deliver(event({ conversationId: '20260715100000-abc1234' }), {
            title: '上周总结',
            markdown: '本周完成 12 项任务。',
        }, new Date(2026, 6, 16, 9, 0));
        assert.equal(delivered.blockId, '');
        assert.equal(notifications.length, 1, 'successful Agent output must trigger one system notification');
        assert.equal(notifications[0][0], '定时事件完成：Test');
        assert.match(notifications[0][1], /上周总结/);
        assert.match(notifications[0][1], /已追加到任务智能体对话/);
        assert.equal(notifications[0][2].channel, 'task-horizon-scheduled-events');
        assert.equal(delivered.notificationDelivered, true, 'delivery must wait for a successful system notification');
        assert.equal(delivered.notificationError, '');
        assert.equal(core.hints.length, 0, 'successful system notification must not add a duplicate in-app popup');

        const documentWrites = [];
        core.context.__tmBackendAdapter = {
            appendBlock: async (...args) => {
                documentWrites.push(['append', ...args]);
                return '20260716090000-block01';
            },
            insertBlock: async (...args) => {
                documentWrites.push(['insert', ...args]);
                return '20260716090001-block02';
            },
            prependBlock: async (...args) => {
                documentWrites.push(['prepend', ...args]);
                return '20260716090001-block02';
            },
        };
        core.context.API = {};
        const documentDelivery = await core.deliver(event({
            output: { mode: 'document', documentId: '20260716080000-doc0001' },
        }), { title: '日报', markdown: '今日任务总结。\n\n- [x] 最后一项' }, new Date(2026, 6, 16, 9, 0));
        assert.equal(documentDelivery.blockId, '20260716090000-block01');
        assert.equal(documentWrites[0][0], 'append');
        assert.equal(documentWrites[0][1], '20260716080000-doc0001');
        assert.match(documentWrites[0][2], /- 最后一项/);
        assert.doesNotMatch(documentWrites[0][2], /- \[x\] 最后一项/);
        assert.equal(notifications.length, 2, 'document delivery must also trigger a system notification');

        const duplicateHeadingDelivery = await core.deliver(event({
            output: { mode: 'document', documentId: '20260716080000-doc0001' },
        }), { title: '日报', markdown: '## 2026-07-16 日报\n\n正文只应出现一次标题。' }, new Date(2026, 6, 16, 9, 30));
        assert.equal(duplicateHeadingDelivery.blockId, '20260716090000-block01');
        assert.deepEqual(documentWrites[1].slice(0, 3), ['append', '20260716080000-doc0001', '## 2026-07-16 日报\n\n正文只应出现一次标题。']);

        core.context.API.getFirstDirectChildIdOfDoc = async () => '20260716070000-first01';
        const topDelivery = await core.deliver(event({
            output: { mode: 'document', documentId: '20260716080000-doc0001', insertPosition: 'top' },
        }), { title: '日报', markdown: '最新总结。' }, new Date(2026, 6, 16, 10, 0));
        assert.equal(topDelivery.blockId, '20260716090001-block02');
        assert.deepEqual(documentWrites[2].slice(0, 3), ['prepend', '20260716080000-doc0001', '## 2026-07-16 日报\n\n最新总结。']);

        const monthlyCalls = [];
        core.context.__tmCallTaskHorizonKernelRpc = async (name, input) => {
            monthlyCalls.push([name, input]);
            return { available: true, data: { documentID: '20260101000000-month01' } };
        };
        const monthlyDelivery = await core.deliver(event({
            output: {
                mode: 'document',
                documentId: '20260716080000-doc0001',
                documentMode: 'monthly_child',
                insertPosition: 'top',
            },
        }), { title: '月末日报 · 2026-01-31', markdown: '按计划日期归档。' }, new Date(2026, 0, 31, 23, 59));
        assert.equal(monthlyDelivery.blockId, '20260716090001-block02', 'top placement must prepend even when the monthly document is empty');
        assert.equal(monthlyCalls[0][0], 'taskHorizonResolveAgentScheduleOutputDocument');
        assert.deepEqual(JSON.parse(JSON.stringify(monthlyCalls[0][1])), {
            parentDocumentID: '20260716080000-doc0001',
            month: '2026-01',
        }, 'catch-up delivery must resolve the month from the scheduled occurrence');
        assert.equal(documentWrites.at(-1)[0], 'prepend');
        assert.equal(documentWrites.at(-1)[1], '20260101000000-month01');
        assert.equal(documentWrites.at(-1)[2], '## 月末日报 · 2026-01-31\n\n按计划日期归档。', 'the occurrence date must not be duplicated when the Agent title already contains it');

        core.context.SettingsStore = { data: { newTaskDailyNoteNotebookId: 'box-diary', newTaskDailyNoteAppendToBottom: false } };
        core.context.state = { activeDocId: '20260716080000-doc0001', notebooks: [{ id: 'box-diary' }] };
        const dailyNotes = [];
        core.context.API = {
            async createDailyNote(notebook) {
                dailyNotes.push(notebook);
                return '20260716090000-diary01';
            },
        };
        const diaryTopDelivery = await core.deliver(event({
            output: { mode: 'daily_note' },
        }), { title: '日记总结', markdown: '今天的 AI 总结。' }, new Date(2026, 6, 16, 11, 0));
        assert.equal(diaryTopDelivery.blockId, '20260716090001-block02');
        assert.deepEqual(dailyNotes, ['box-diary'], 'diary output must use the configured default notebook');
        assert.deepEqual(documentWrites.at(-1).slice(0, 3), ['prepend', '20260716090000-diary01', '## 2026-07-16 日记总结\n\n今天的 AI 总结。']);

        core.context.SettingsStore.data.newTaskDailyNoteAppendToBottom = true;
        const diaryBottomDelivery = await core.deliver(event({
            output: { mode: 'daily_note' },
        }), { title: '日记总结 2', markdown: '追加到日记底部。' }, new Date(2026, 6, 16, 12, 0));
        assert.equal(diaryBottomDelivery.blockId, '20260716090000-block01');
        assert.deepEqual(documentWrites.at(-1).slice(0, 3), ['append', '20260716090000-diary01', '## 2026-07-16 日记总结 2\n\n追加到日记底部。']);

        core.context.__tmCalendar.showSystemNotification = async () => ({ ok: false, error: '通知权限未开启' });
        const failedNotification = await core.deliver(event(), { title: '日报', markdown: '今日任务总结。' }, new Date(2026, 6, 16, 9, 0));
        assert.equal(failedNotification.notificationDelivered, false, 'notification failure must be reported without failing the Agent result');
        assert.equal(failedNotification.notificationError, '通知权限未开启');
        assert.match(core.hints.at(-1)[0], /系统通知未发送：通知权限未开启/);
    }

    {
        const now = new Date(2026, 6, 15, 19, 10);
        const result = core.resolveTiming(event(), now);
        assert.equal(result.due, true, 'daily occurrence should be due after its local time');
        assert.equal(result.occurrenceKey, 'evt-1:2026-07-15T19:00');
        assert.equal(core.localDateTimeKey(result.nextAt), '2026-07-16T19:00');
    }

    {
        const createdAt = new Date(2026, 6, 15, 18, 30).getTime();
        const now = new Date(2026, 6, 15, 18, 40);
        const result = core.resolveTiming(event({ createdAt }), now);
        assert.equal(result.due, false, 'new daily event must not catch up an occurrence before it was created');
        assert.equal(core.localDateTimeKey(result.nextAt), '2026-07-15T19:00');
    }

    {
        const now = new Date(2026, 6, 15, 0, 5);
        const result = core.resolveTiming(event({ schedule: { time: '23:59' } }), now);
        assert.equal(result.due, true, 'daily event should catch up across midnight');
        assert.equal(result.occurrenceKey, 'evt-1:2026-07-14T23:59');
    }

    {
        const within = core.resolveTiming(event({ schedule: { kind: 'once', date: '2026-07-14', time: '20:00' } }), new Date(2026, 6, 15, 19, 59));
        const expired = core.resolveTiming(event({ schedule: { kind: 'once', date: '2026-07-14', time: '19:00' } }), new Date(2026, 6, 15, 19, 1));
        assert.equal(within.due, true, 'one-time event should catch up within 24 hours');
        assert.equal(expired.due, false, 'one-time event must not catch up after 24 hours');
        assert.equal(expired.expired, true);
    }

    {
        const monday = new Date(2026, 6, 13, 9, 1);
        const saturday = new Date(2026, 6, 18, 9, 1);
        assert.equal(core.resolveTiming(event({ schedule: { kind: 'weekdays', time: '09:00' } }), monday).due, true);
        assert.equal(core.resolveTiming(event({ schedule: { kind: 'weekdays', time: '09:00' } }), saturday).due, false);
    }

    {
        const wednesday = new Date(2026, 6, 15, 8, 1);
        const weekly = event({ schedule: { kind: 'weekly', weekday: 3, time: '08:00' } });
        assert.equal(core.resolveTiming(weekly, wednesday).due, true);
        assert.equal(core.resolveTiming({
            ...weekly,
            lastOccurrence: { occurrenceKey: 'evt-1:2026-07-15T08:00', status: 'succeeded' },
        }, wednesday).due, false, 'terminal occurrence ledger must deduplicate repeated checks');
    }

    {
        const now = new Date(2026, 6, 15, 19, 2);
        const key = 'evt-1:2026-07-15T19:00';
        const running = event({ lastOccurrence: { occurrenceKey: key, status: 'running', leaseUntil: now.getTime() + 60000, attempts: 1 } });
        const stale = event({ lastOccurrence: { occurrenceKey: key, status: 'running', leaseUntil: now.getTime() - 1, attempts: 1 } });
        const retryLater = event({ lastOccurrence: { occurrenceKey: key, status: 'failed', nextAttemptAt: now.getTime() + 60000, attempts: 1 } });
        const exhausted = event({ lastOccurrence: { occurrenceKey: key, status: 'failed', nextAttemptAt: 0, attempts: 3 } });
        assert.equal(core.resolveTiming(running, now).due, false, 'active lease must prevent a second runner');
        assert.equal(core.resolveTiming(stale, now).due, true, 'expired lease should be recoverable');
        assert.equal(core.resolveTiming(retryLater, now).due, false, 'retry delay must be honored');
        assert.equal(core.resolveTiming(exhausted, now).due, false, 'three attempts must be terminal');
    }

    {
        const definitions = core.normalizeEvents([event({ conversationId: '20260715100000-abc1234', conversationUpdatedAt: 300, conversationTitle: 'Private conversation', lastRun: { markdown: 'secret result' }, lastOccurrence: { occurrenceKey: 'x', status: 'succeeded' } })], { stripRuntime: true });
        assert.equal(Object.prototype.hasOwnProperty.call(definitions[0], 'conversationId'), false);
        assert.equal(Object.prototype.hasOwnProperty.call(definitions[0], 'conversationUpdatedAt'), false);
        assert.equal(Object.prototype.hasOwnProperty.call(definitions[0], 'conversationTitle'), false);
        assert.equal(Object.prototype.hasOwnProperty.call(definitions[0], 'lastRun'), false);
        assert.equal(Object.prototype.hasOwnProperty.call(definitions[0], 'lastOccurrence'), false);
    }

    {
        const normalized = core.normalizeEvent(event({ conversationId: '20260715100000-abc1234' }));
        assert.equal(normalized.conversationId, '20260715100000-abc1234', 'scheduled events must retain their Agent conversation ID');
    }

    {
        const localOnly = event({ id: 'deleted-remotely', updatedAt: 200 });
        const shared = event({ id: 'shared', updatedAt: 300, name: 'Local newer' });
        const remoteOnly = event({ id: 'remote-only', updatedAt: 100 });
        const merged = core.mergeEventSnapshots([localOnly, shared], [
            event({ id: 'shared', updatedAt: 100, name: 'Remote older' }),
            remoteOnly,
        ]);
        assert.deepEqual(merged.map((item) => item.id).sort(), ['remote-only', 'shared'], 'an event absent from the authoritative kernel snapshot must stay deleted');
        assert.equal(merged.find((item) => item.id === 'shared').name, 'Local newer', 'newer in-flight runtime state must survive a stale remote copy');
        assert.deepEqual(core.mergeEventSnapshots([localOnly], []), [], 'an authoritative empty kernel snapshot must clear stale local events');
        assert.equal(core.mergeEventSnapshots([localOnly], null)[0].id, 'deleted-remotely', 'a failed remote read must not clear local events');
        const oldEditor = event({ id: 'shared', updatedAt: 400, conversationId: 'same-session', conversationUpdatedAt: 100, conversationTitle: 'Old title' });
        const synced = event({ id: 'shared', updatedAt: 100, conversationId: 'same-session', conversationUpdatedAt: 300, conversationTitle: 'Confirmed title' });
        for (const [local, remote] of [[oldEditor, synced], [synced, oldEditor]]) {
            const [merged] = core.mergeEventSnapshots([local], [remote]);
            assert.equal(merged.conversationUpdatedAt, 300, 'definition changes must not roll the conversation watermark backwards');
            assert.equal(merged.conversationTitle, 'Confirmed title');
        }
    }

    {
        const migrated = core.normalizeEvent(event({
            name: '定时8点40生成上周任务总结',
            prompt: '定时8点40生成上周任务总结',
            schedule: { kind: 'once', date: '2026-07-15', time: '08:40' },
        }));
        const manual = core.normalizeEvent(event({
            name: '会议复盘',
            prompt: '分析10点会议记录',
            schedule: { kind: 'once', date: '2026-07-15', time: '08:40' },
        }));
        assert.equal(migrated.prompt, '生成上周任务总结', 'legacy natural-language prompts must drop scheduling metadata');
        assert.equal(manual.prompt, '分析10点会议记录', 'manually authored action times must be preserved');
    }

    {
        const completed = core.filterCompletedTasks([
            { id: 'a', done: true, taskCompleteAt: '20260715000100', updatedAt: '20260716000100', due: '2026-07-16' },
            { id: 'b', done: true, taskCompleteAt: '20260714235959', updatedAt: '20260715000100' },
            { id: 'c', done: false, taskCompleteAt: '20260715120000' },
            { id: 'd', done: true, updatedAt: '20260715120000', due: '2026-07-15' },
        ], new Date(2026, 6, 15, 19, 0));
        assert.deepEqual(completed.map((item) => item.id), ['a'], 'today filtering must use taskCompleteAt local date only');
    }

    {
        const completed = core.filterCompletedTasks([
            { id: 'source-task', done: false, taskCompleteAt: '' },
            { id: 'repeatinst:source-task:20260821000100', sourceTaskId: 'source-task', isRecurringInstance: true, done: true, taskCompleteAt: '20260821000100' },
            { id: 'repeatinst:source-task:20260821000200', sourceTaskId: 'source-task', isRecurringInstance: true, done: true, taskCompleteAt: '20260821000200' },
            { id: 'ordinary-task', done: true, taskCompleteAt: '20260821000300' },
        ], new Date(2026, 7, 21, 19, 0));
        assert.deepEqual(completed.map((item) => item.id), ['repeatinst:source-task:20260821000100', 'ordinary-task'], 'scheduled completion input must collapse recurring history instances to one logical task');
    }

    {
        const calls = [];
        core.context.SettingsStore = { data: { selectedDocIds: ['20260715000000-legacy'] } };
        core.context.__tmSummaryBuildGroupScope = async () => ({ allDocIds: ['20260715000000-legacy', '20260715000001-group'] });
        core.context.__tmSummaryLoadTasksByDocs = async (docIds, options) => {
            calls.push({ docIds: Array.from(docIds), options: { ...options } });
            return [
                { id: 'repeatinst:today:20260715000100', sourceTaskId: 'today', isRecurringInstance: true, done: true, content: '今日完成', taskCompleteAt: '20260715000100' },
                { id: 'repeatinst:today:20260715000200', sourceTaskId: 'today', isRecurringInstance: true, done: true, content: '今日完成', taskCompleteAt: '20260715000200' },
                { id: 'ordinary', done: true, content: '普通完成', taskCompleteAt: '20260715120000' },
            ];
        };
        const loaded = await core.loadTodayCompletedTasks(new Date(2026, 6, 15, 19, 0));
        assert.deepEqual(Array.from(loaded, (item) => item.id), ['today', 'ordinary']);
        assert.deepEqual(calls[0].docIds, ['20260715000000-legacy', '20260715000001-group'], 'scheduled summaries must resolve modern document-group scope as well as legacy selected documents');
        assert.deepEqual(calls[0].options, { ignoreExcludeCompleted: true, forceFresh: true, throwOnError: true }, 'scheduled completion checks must bypass stale task caches and surface load failures');
        core.context.__tmSummaryLoadTasksByDocs = async () => { throw new Error('query failed'); };
        await assert.rejects(
            () => core.loadTodayCompletedTasks(new Date(2026, 6, 15, 19, 0)),
            /query failed/,
            'task query failures must not be reported as an empty completed-task list',
        );
    }

    const safety = loadAutomationSafety();
    const agentSource = fs.readFileSync(path.join(root, 'src/ai/agent-workbench.js'), 'utf8');
    assert.equal(agentSource.includes('const persistent = request.persistSession === true;'), true, 'automation must support persistent conversations');
    assert.equal(agentSource.includes('if (!persistent) scheduleAutomationSessionCleanup(sessionID);'), true, 'persistent conversations must not be deleted');
    assert.equal(agentSource.includes('openConversation: async (sessionID, options = {})'), true, 'scheduled conversations must be openable from settings with their last confirmed timestamp');
    assert.equal(agentSource.includes('session.entries = baseEntries;'), true, 'each automation run must append visible conversation entries');
    assert.match(agentSource, /async function ensureAutomationTaskToolsReady\(options = \{\}\)[\s\S]*ensureTaskToolsReadyForSend\(\)[\s\S]*syncBuiltinSkills\(\)[\s\S]*async function runAutomation[\s\S]*await ensureAutomationTaskToolsReady\(\{ focusTools: includeInternalPrompt && request\.requireFocusTools === true \}\)/, 'scheduled automation must restore task capabilities and current built-in skills before starting a model round');
    assert.match(scheduledRuntimeSource, /requireFocusTools: includeInternalPrompt/, 'scheduled summaries must require the focus MCP capability when internal prompt is enabled');
    assert.match(agentSource, /AUTOMATION_FOCUS_TOOLS[\s\S]*query_focus_statistics[\s\S]*aggregate_time_usage/, 'scheduled automation must declare the focus MCP tools it requires');
    assert.match(agentSource, /setAgentMcpEnabled\(true, \{ notify: false, refreshSettings: false, syncAgentPolicy: true \}\)/, 'scheduled automation must repair stale denied capability policy before sending');
    assert.match(agentSource, /定时事件需要已暴露的专注 MCP 工具/, 'scheduled automation must fail before the model round when focus tools are unavailable');
    assert.match(agentSource, /if \(event\.type === 'browser_capability_call'\) \{\s*await invokeBrowserCapability\(event\);/, 'scheduled runs must answer browser capability calls instead of timing out');
    assert.doesNotMatch(agentSource, /automationEventBlocked|非只读工具调用|交互或前端操作/, 'scheduled runs must not gate capabilities behind the internal prompt');
    assert.equal(scheduledSettingsSource.includes('tmScheduledOpenConversation'), true, 'scheduled settings must expose the conversation entry');
    assert.match(scheduledSettingsSource, /includeInternalPrompt[\s\S]*tmScheduledUpdateDraft/, 'scheduled settings must expose the internal prompt switch');
    assert.equal(safety.normalizeToolName('plugin__siyuan-plugin-task-horizon__query_tasks'), 'query_tasks');
    assert.equal(safety.normalizeToolName('plugin__siyuan_plugin_task_horizon__query_tasks__0123456789ab'), 'query_tasks');
    assert.equal(safety.normalizeToolName('plugin__siyuan_plugin_task_horizon__query_focus_st__0123456789ab'), 'query_focus_statistics');
    assert.equal(safety.normalizeToolName('plugin__siyuan_plugin_task_horizon__aggregate_time__0123456789ab'), 'aggregate_time_usage');
    assert.equal(safety.automaticConfirmKind({ confirmID: 'foreign', name: 'plugin__another_plugin__create_task', arguments: { action: 'create' } }), '', 'another plugin must never inherit Task Horizon quick-write approval');
    assert.equal(safety.automaticConfirmKind({ confirmID: 'read', name: 'plugin__siyuan-plugin-task-horizon__query_tasks', arguments: { action: 'query' } }), 'read');
    assert.equal(safety.automaticConfirmKind({ confirmID: 'reminder', name: 'plugin__siyuan-plugin-task-horizon__configure_task_reminder', arguments: { action: 'apply' } }), 'reminder');
    assert.equal(safety.automaticConfirmKind({ confirmID: 'update', name: 'plugin__siyuan-plugin-task-horizon__update_task', arguments: { action: 'update' } }), '', 'ordinary writes must still require confirmation');
    assert.equal(safety.isScheduledEventCreateIntent('每天下午7点定时总结今日完成任务'), true);
    assert.equal(safety.isScheduledEventCreateIntent('定时事件功能怎么用'), false);
    assert.equal(safety.isScheduledEventListIntent('查看已有的定时事件'), true);
    assert.equal(safety.isScheduledEventHelpIntent('现在你有哪些定时功能'), true);
    assert.equal(safety.isScheduledEventHelpIntent('定时功能支持什么'), true);
    assert.equal(safety.isScheduledEventCreateIntent('现在你有哪些定时功能'), false);
    assert.equal(safety.isReminderModeChoiceIntent('设置今天9点15的提醒'), true, 'ambiguous reminder writes must ask which reminder system to use');
    assert.equal(safety.isReminderModeChoiceIntent('每天下午7点定时总结今日完成任务'), false, 'scheduled Agent requests without explicit reminder intent must not open the reminder choice');
    assert.equal(safety.isReminderModeChoiceIntent('给当前任务添加提醒'), true, 'task reminder writes without a time must still choose follow or independent mode');
    assert.equal(safety.isReminderModeChoiceIntent('查看已有的定时事件'), false, 'read-only scheduled-event requests must not open the choice');
    assert.equal(safety.isReminderModeChoiceIntent('提醒功能怎么用'), false, 'help requests must not open the choice');
    {
        const automation = loadAutomationSafety();
        let chatCalls = 0;
        automation.context.fetch = async (url) => {
            if (String(url).endsWith('/chat')) chatCalls += 1;
            throw new Error('unexpected request');
        };
        await assert.rejects(
            () => automation.runAutomation({ prompt: 'Summarize', requireFocusTools: true }),
            /query_focus_statistics[\s\S]*aggregate_time_usage/,
            'scheduled automation must fail before /chat when the focus MCP capability is unavailable',
        );
        assert.equal(chatCalls, 0);
    }
    {
        const automation = loadAutomationSafety();
        const requests = [];
        let storedSession = null;
        const checkpoints = [];
        automation.context.fetch = async (url, options = {}) => {
            const route = String(url).replace('/api/ai/agent', '');
            const body = options.body ? JSON.parse(options.body) : {};
            requests.push({ route, body });
            const jsonResponse = (payload) => ({
                ok: true,
                status: 200,
                headers: { get: () => 'application/json' },
                json: async () => payload,
            });
            if (route === '/getSession') {
                return jsonResponse(storedSession
                    ? { code: 0, data: storedSession }
                    : { code: -1, msg: 'open C:\\data\\storage\\ai\\agent\\sessions\\new\\session.json: The system cannot find the path specified.' });
            }
            if (route === '/saveSession') {
                storedSession = { ...body, revision: Number(storedSession?.revision || 0) + 1 };
                delete storedSession.expectedRevision;
                return jsonResponse({ code: 0, data: { revision: storedSession.revision } });
            }
            if (route === '/chat') {
                assert.equal(checkpoints.length, 1, 'the first saved session must be bound before the model starts');
                assert.equal(checkpoints[0].sessionID, body.sessionID);
                const encoded = new TextEncoder().encode('event: turn\ndata: {"turnID":"turn-new"}\n\nevent: content\ndata: {"token":"Done"}\n\nevent: done\ndata: {"turnID":"turn-new"}\n\n');
                let reads = 0;
                return {
                    ok: true,
                    status: 200,
                    headers: { get: () => 'text/event-stream' },
                    body: { getReader: () => ({ read: async () => reads++ === 0 ? { done: false, value: encoded } : { done: true } }) },
                };
            }
            if (route === '/lsSessions') return jsonResponse({ code: 0, data: { sessions: [], total: 0 } });
            throw new Error(`unexpected request: ${route}`);
        };
        const result = await automation.runAutomation({ prompt: 'Summarize', sessionTitle: '定时：Test', persistSession: true, onSessionSaved: async (session) => checkpoints.push(session) });
        assert.equal(result.markdown, 'Done');
        assert.ok(result.sessionID, 'an unbound schedule must create its first conversation');
        assert.match(result.sessionID, /^\d{14}-[a-z0-9]{7}$/, 'fallback IDs must satisfy native SiYuan validation when Lute is unavailable');
        assert.equal(result.sessionUpdatedAt, storedSession.updatedAt, 'the watermark must come from the successfully saved session');
        assert.equal(result.sessionTitle, '定时：Test');
        assert.equal(checkpoints.length, 2, 'both the prepared prompt and final result must publish their confirmed metadata');
        assert.ok(checkpoints[1].sessionUpdatedAt > checkpoints[0].sessionUpdatedAt);
        assert.deepEqual(requests.slice(0, 3).map((item) => item.route), ['/getSession', '/saveSession', '/chat'],
            'a first-run missing-path response must initialize the conversation before chat starts');
        const preSave = requests.find((item) => item.route === '/saveSession').body;
        const chat = requests.find((item) => item.route === '/chat').body;
        assert.equal(preSave.entries.length, 1);
        assert.equal(preSave.entries[0].content, chat.message, 'the persisted user anchor must exactly match the model request');
        assert.match(preSave.entries[0].content, /无人值守的定时执行[\s\S]*只能读取、筛选和聚合数据/);
        assert.equal(preSave.entries[0].blockHTML, '<div>Summarize</div>', 'the conversation UI must still show only the scheduled-event prompt');
        assert.equal(chat.userEntryID, preSave.entries[0].id);
        assert.equal(chat.sessionID, result.sessionID);
        assert.equal(chat.contentRevision, 1);
        assert.match(chat.message, /无人值守的定时执行[\s\S]*只能读取、筛选和聚合数据/, 'scheduled requests must tell the model about the read-only safety boundary');
        assert.match(chat.message, /query_focus_statistics[\s\S]*aggregate_time_usage[\s\S]*custom-tomato-\*/, 'scheduled requests must route focus data through MCP instead of Tomato attributes');
        assert.deepEqual(chat.frontendCapabilities, [], 'pages without registered frontend capabilities must declare an empty list');
        assert.equal(Object.prototype.hasOwnProperty.call(chat, 'scheduled'), false, 'scheduled requests must not depend on a patched SiYuan kernel');
        assert.equal(Object.prototype.hasOwnProperty.call(chat, 'allowUnattendedActions'), false, 'scheduled requests must not depend on a patched SiYuan kernel');
        const finalSave = requests.filter((item) => item.route === '/saveSession').at(-1);
        assert.equal(finalSave.body.commitTurnID, 'turn-new', 'scheduled conversations must explicitly commit the SiYuan 3.8 runtime turn');
        assert.equal(finalSave.body.expectedRevision, 1, 'the runtime commit must use the authoritative session revision');
        assert.equal(storedSession.entries.filter((entry) => entry.type === 'user' && entry.blockHTML === '<div>Summarize</div>').length, 1, 'finalization must not duplicate the pre-saved user prompt');
    }
    {
        const automation = loadAutomationSafety();
        const requests = [];
        const descriptor = { id: 'native/frontend/open_document', generation: 3 };
        automation.context.__taskHorizonFrontendCapabilityDescriptors = [descriptor];
        automation.context.__taskHorizonInvokeAgentAction = async (capabilityID, args) => {
            assert.equal(capabilityID, descriptor.id);
            assert.equal(args.id, '20260722120000-abcdefg');
            return { result: 'Opened document' };
        };
        const jsonResponse = (payload) => ({
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            text: async () => JSON.stringify(payload),
            json: async () => payload,
        });
        automation.context.fetch = async (url, options = {}) => {
            const route = String(url).replace('/api/ai/agent', '');
            const body = options.body ? JSON.parse(options.body) : {};
            requests.push({ route, body });
            if (route === '/chat') {
                const payload = [
                    'event: confirm',
                    'data: {"confirmID":"confirm-1","name":"update_task","arguments":{"action":"update"}}',
                    '',
                    'event: question',
                    'data: {"questionID":"question-1","arguments":{"questions":[]}}',
                    '',
                    'event: browser_capability_call',
                    `data: ${JSON.stringify({ callID: 'call-1', capabilityID: descriptor.id, generation: 3, arguments: { id: '20260722120000-abcdefg' } })}`,
                    '',
                    'event: content',
                    'data: {"token":"Done"}',
                    '',
                    'event: done',
                    'data: {"turnID":"turn-advanced"}',
                    '',
                ].join('\n');
                const encoded = new TextEncoder().encode(payload);
                let reads = 0;
                return {
                    ok: true,
                    status: 200,
                    headers: { get: () => 'text/event-stream' },
                    body: { getReader: () => ({ read: async () => reads++ === 0 ? { done: false, value: encoded } : { done: true } }) },
                };
            }
            if (route === '/confirm' || route === '/question' || route === '/browserCapabilityResult' || route === '/removeSession') {
                return jsonResponse({ code: 0, data: null });
            }
            throw new Error(`unexpected request: ${route}`);
        };
        for (const includeInternalPrompt of [true, false]) {
            requests.length = 0;
            const result = await automation.runAutomation({ prompt: '汇总本周进展', includeInternalPrompt });
            assert.equal(result.markdown, 'Done');
            const chat = requests.find((item) => item.route === '/chat').body;
            if (includeInternalPrompt) {
                assert.match(chat.message, /无人值守的定时执行/, 'the internal prompt must still be injected when it stays enabled');
            } else {
                assert.doesNotMatch(chat.message, /无人值守的定时执行/, 'disabling the internal prompt must not inject the read-only safety instruction');
            }
            assert.deepEqual(chat.frontendCapabilities, [descriptor], 'scheduled runs must declare the frontend capabilities of the current page');
            assert.equal(Object.prototype.hasOwnProperty.call(chat, 'scheduled'), false, 'scheduled runs must not depend on a patched SiYuan kernel');
            assert.equal(Object.prototype.hasOwnProperty.call(chat, 'allowUnattendedActions'), false, 'scheduled runs must not depend on a patched SiYuan kernel');
            const confirm = requests.find((item) => item.route === '/confirm');
            assert.equal(confirm.body.approved, true, 'scheduled runs must auto-approve SiYuan capability confirmations');
            assert.equal(confirm.body.confirmID, 'confirm-1');
            const question = requests.find((item) => item.route === '/question');
            assert.deepEqual(question.body.answers, [], 'scheduled runs must answer agent questions instead of stalling');
            assert.equal(question.body.questionID, 'question-1');
            const browser = requests.find((item) => item.route === '/browserCapabilityResult');
            assert.equal(browser.body.callID, 'call-1', 'scheduled runs must answer browser capability calls');
            assert.equal(browser.body.result, 'Opened document');
            assert.equal(browser.body.isError, false);
            assert.deepEqual(automation.timers.delays().filter(delay => delay >= 5000), [5000, 15000, 45000],
                'transient sessions must schedule all three cleanup attempts');
            for (const delay of [5000, 15000, 45000]) await automation.timers.advance(delay);
            const removals = requests.filter(item => item.route === '/removeSession');
            assert.equal(removals.length, 3, 'advancing timers must execute every cleanup request');
            assert.ok(removals.every(item => item.body.id === removals[0].body.id && item.body.id),
                'cleanup attempts must target the same transient session');
        }
    }
    {
        const sessionID = '20260716115238-n9v9of6';
        const automation = loadAutomationSessions();
        let allocatedIDs = 0;
        automation.context.Lute = { NewNodeID() { allocatedIDs += 1; return '20261016120000-abc1234'; } };
        for (let attempt = 0; attempt < 2; attempt += 1) {
            await assert.rejects(() => automation.runAutomation({ prompt: 'Summarize', sessionID, persistSession: true }), /已绑定.*数据同步/);
        }
        assert.deepEqual(automation.requests.map(item => item.route), ['/getSession', '/getSession']);
        assert.equal(allocatedIDs, 0, 'missing bound sessions must not allocate a replacement conversation');
        assert.equal(await automation.loadSession(sessionID), null, 'opening a missing conversation must keep the current conversation');
        assert.equal(allocatedIDs, 0, 'the open-conversation failure path must not create an empty conversation');
    }
    {
        const automation = loadAutomationSessions();
        const sessionID = '20260716115238-n9v9of6';
        automation.context.__taskHorizonHostBridge = { loadData: async () => ({ activeSessionID: sessionID }) };
        assert.equal(await automation.context.__tmAI.openSidebar({ sessionID }), false);
        await automation.sendMessage('Continue after a failed restore');
        assert.equal(automation.sessions.size, 0, 'sending after a failed restore must not recreate missing history under the same ID');
        assert.deepEqual(automation.requests.map(item => item.route), ['/getSession', '/getSession']);
    }
    {
        const original = { id: '20260716115238-n9v9of6', title: 'Different local title', titled: true, revision: 3, entries: [{ id: 'history', type: 'assistant', content: 'Earlier result', timestamp: 1 }], createdAt: 1, updatedAt: 5000 };
        const automation = loadAutomationSessions([original]);
        await assert.rejects(() => automation.runAutomation({ prompt: 'Summarize', sessionID: original.id, sessionUpdatedAt: 6000, persistSession: true }), /尚未同步.*数据同步/);
        assert.deepEqual(automation.requests.map(item => item.route), ['/getSession'], 'stale history must be rejected before any write or model request');
        assert.equal(await automation.loadSession(original.id, { sessionUpdatedAt: 6000 }), null, 'stale conversations must also be rejected when opened');
        automation.sessions.get(original.id).updatedAt = 6000;
        let watermark = 6000;
        for (const title of ['定时：Test', '定时：Renamed']) {
            const result = await automation.runAutomation({ prompt: 'Summarize', sessionID: original.id, sessionUpdatedAt: watermark, sessionTitle: title, persistSession: true });
            assert.equal(result.sessionID, original.id, 'synced runs must continue in the original conversation');
            assert.equal(result.sessionTitle, title, 'the scheduled name must be used consistently even after a task rename');
            assert.ok(result.sessionUpdatedAt > watermark);
            watermark = result.sessionUpdatedAt;
        }
        assert.equal(automation.sessions.size, 1);
        assert.equal(automation.sessions.get(original.id).entries[0].content, 'Earlier result', 'successive runs must retain prior conversation history');
        assert.equal(automation.sessions.get(original.id).entries.filter(entry => entry.type === 'user').length, 2);
        const otherDevice = loadAutomationSessions([original]);
        await assert.rejects(() => otherDevice.runAutomation({ prompt: 'Continue', sessionID: original.id, sessionUpdatedAt: watermark, sessionTitle: '定时：Renamed', persistSession: true }), /尚未同步/);
        otherDevice.sessions.set(original.id, JSON.parse(JSON.stringify(automation.sessions.get(original.id))));
        const continued = await otherDevice.runAutomation({ prompt: 'Continue', sessionID: original.id, sessionUpdatedAt: watermark, sessionTitle: '定时：Renamed', persistSession: true });
        assert.equal(continued.sessionID, original.id, 'a second device must continue in the same conversation after the session file is synchronized');
        assert.equal(continued.sessionTitle, '定时：Renamed');
        assert.equal(otherDevice.sessions.size, 1);
        assert.equal(otherDevice.sessions.get(original.id).entries.filter(entry => entry.type === 'user').length, 3);
    }
    {
        const automation = loadAutomationSessions();
        await assert.rejects(() => automation.runAutomation({ prompt: 'Summarize', persistSession: true, onSessionSaved: async () => { throw new Error('binding write failed'); } }), error => {
            assert.ok(error.sessionID, 'a prepared conversation must remain recoverable when binding persistence fails');
            assert.equal(error.sessionUpdatedAt, automation.sessions.get(error.sessionID).updatedAt);
            return /binding write failed/.test(error.message);
        });
        assert.equal(automation.requests.some(item => item.route === '/chat'), false, 'the model must not start before binding persistence succeeds');
    }
    {
        const automation = loadAutomationSessions();
        automation.failFinalSave = true;
        automation.context.console = { ...console, warn() {} };
        let prepared;
        await assert.rejects(() => automation.runAutomation({ prompt: 'Summarize', persistSession: true, onSessionSaved: async session => { prepared = session; } }), error => {
            assert.equal(error.sessionID, prepared.sessionID);
            assert.equal(error.sessionUpdatedAt, prepared.sessionUpdatedAt, 'a failed final save must not advance the confirmed watermark');
            return /disk write failed/.test(error.message);
        });
    }
    {
        const automation = loadAutomationSafety();
        let saveCalls = 0;
        automation.context.fetch = async (url) => {
            const route = String(url).replace('/api/ai/agent', '');
            const payload = route === '/getSession'
                ? { code: -1, msg: 'service unavailable' }
                : { code: 0, data: null };
            if (route === '/saveSession') saveCalls += 1;
            return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => payload };
        };
        await assert.rejects(
            () => automation.runAutomation({ prompt: 'Summarize', sessionID: '20260716115238-n9v9of6', persistSession: true }),
            /智能体会话初始化失败：service unavailable/
        );
        assert.equal(saveCalls, 0, 'a failed session read must never fall through to a revision-0 save');
    }
    {
        const automation = loadAutomationSafety();
        const requests = [];
        let saveCalls = 0;
        let storedSession = {
            id: '20260716115238-n9v9of6',
            title: '定时：今晚任务总结',
            titled: true,
            revision: 52,
            entries: [{ id: 'existing-entry', type: 'assistant', content: 'Earlier result', timestamp: 1 }],
            createdAt: 1,
            updatedAt: 1,
        };
        const jsonResponse = (payload) => ({
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => payload,
        });
        automation.context.fetch = async (url, options = {}) => {
            const route = String(url).replace('/api/ai/agent', '');
            const body = options.body ? JSON.parse(options.body) : {};
            requests.push({ route, body });
            if (route === '/getSession') return jsonResponse({ code: 0, data: storedSession });
            if (route === '/saveSession') {
                saveCalls += 1;
                if (saveCalls === 1) {
                    storedSession = {
                        ...storedSession,
                        revision: 53,
                        entries: storedSession.entries.concat({ id: 'concurrent-entry', type: 'assistant', content: 'Concurrent update', timestamp: 2 }),
                    };
                    return jsonResponse({ code: -1, msg: 'agent session revision conflict' });
                }
                storedSession = { ...body, revision: Number(storedSession.revision) + 1 };
                delete storedSession.expectedRevision;
                return jsonResponse({ code: 0, data: { revision: storedSession.revision } });
            }
            if (route === '/chat') {
                const encoded = new TextEncoder().encode('event: content\ndata: {"token":"Done"}\n\nevent: done\ndata: {}\n\n');
                let reads = 0;
                return {
                    ok: true,
                    status: 200,
                    headers: { get: () => 'text/event-stream' },
                    body: { getReader: () => ({ read: async () => reads++ === 0 ? { done: false, value: encoded } : { done: true } }) },
                };
            }
            if (route === '/lsSessions') return jsonResponse({ code: 0, data: { sessions: [], total: 0 } });
            throw new Error(`unexpected request: ${route}`);
        };
        const result = await automation.runAutomation({
            prompt: 'Summarize without duplication',
            sessionID: storedSession.id,
            sessionTitle: storedSession.title,
            persistSession: true,
        });
        assert.equal(result.markdown, 'Done');
        assert.deepEqual(requests.slice(0, 5).map((item) => item.route), ['/getSession', '/saveSession', '/getSession', '/saveSession', '/chat']);
        const retriedSave = requests.filter((item) => item.route === '/saveSession')[1].body;
        assert.equal(retriedSave.expectedRevision, 53, 'the retry must use the latest authoritative revision');
        assert.equal(retriedSave.entries.some((entry) => entry.id === 'concurrent-entry'), true, 'the retry must preserve concurrent entries');
        assert.equal(retriedSave.entries.filter((entry) => entry.type === 'user' && entry.blockHTML === '<div>Summarize without duplication</div>').length, 1);
        assert.equal(requests.find((item) => item.route === '/chat').body.contentRevision, 54);
        assert.equal(storedSession.entries.filter((entry) => entry.type === 'user' && entry.blockHTML === '<div>Summarize without duplication</div>').length, 1, 'finalization must not duplicate the retried prompt');
    }
    {
        const automation = loadAutomationSafety();
        const requests = [];
        let storedSession = {
            id: '20260809101624-o9z3n7c',
            title: '定时：今晚任务总结',
            titled: true,
            revision: 20,
            recoveryTurnID: 'turn-old',
            recoveryState: 'finished',
            entries: [{ id: 'old-user', type: 'user', content: 'Earlier prompt', timestamp: 1 }],
            createdAt: 1,
            updatedAt: 1,
        };
        let currentTurnID = '';
        const jsonResponse = (payload) => ({
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => payload,
        });
        automation.context.fetch = async (url, options = {}) => {
            const route = String(url).replace('/api/ai/agent', '');
            const body = options.body ? JSON.parse(options.body) : {};
            requests.push({ route, body, headers: options.headers || {} });
            if (route === '/getSession') {
                const session = currentTurnID
                    ? { ...storedSession, recoveryTurnID: currentTurnID, recoveryState: 'finished' }
                    : storedSession;
                return jsonResponse({ code: 0, data: session });
            }
            if (route === '/saveSession') {
                if (body.commitTurnID === 'turn-old') {
                    assert.equal(options.headers['X-SiYuan-Agent-Checkpoint'], '2', 'recovered turns must use the explicit checkpoint protocol');
                    storedSession = {
                        ...body,
                        revision: 21,
                        entries: body.entries.concat({ id: 'runtime_turn-old_0', type: 'assistant', content: 'Earlier answer', timestamp: 2 }),
                    };
                    delete storedSession.expectedRevision;
                    delete storedSession.commitTurnID;
                    delete storedSession.recoveryTurnID;
                    delete storedSession.recoveryState;
                    return jsonResponse({ code: 0, data: { revision: 21, session: storedSession } });
                }
                if (body.commitTurnID === 'turn-current') {
                    assert.equal(options.headers['X-SiYuan-Agent-Checkpoint'], '2');
                    storedSession = { ...body, revision: 23 };
                    delete storedSession.expectedRevision;
                    delete storedSession.commitTurnID;
                    currentTurnID = '';
                    return jsonResponse({ code: 0, data: { revision: 23, session: storedSession } });
                }
                storedSession = { ...body, revision: 22 };
                delete storedSession.expectedRevision;
                return jsonResponse({ code: 0, data: { revision: 22 } });
            }
            if (route === '/chat') {
                assert.equal(storedSession.entries.some((entry) => entry.id === body.userEntryID), true, 'the new user anchor must be persisted after the recovered turn is committed');
                assert.equal(body.contentRevision, 22);
                currentTurnID = 'turn-current';
                const encoded = new TextEncoder().encode('event: turn\ndata: {"turnID":"turn-current"}\n\nevent: content\ndata: {"token":"Recovered"}\n\nevent: done\ndata: {"turnID":"turn-current"}\n\n');
                let reads = 0;
                return {
                    ok: true,
                    status: 200,
                    headers: { get: () => 'text/event-stream' },
                    body: { getReader: () => ({ read: async () => reads++ === 0 ? { done: false, value: encoded } : { done: true } }) },
                };
            }
            if (route === '/lsSessions') return jsonResponse({ code: 0, data: { sessions: [], total: 0 } });
            throw new Error(`unexpected request: ${route}`);
        };
        const result = await automation.runAutomation({
            prompt: 'Summarize after recovery',
            sessionID: storedSession.id,
            sessionTitle: storedSession.title,
            persistSession: true,
        });
        assert.equal(result.markdown, 'Recovered');
        assert.deepEqual(requests.slice(0, 4).map((item) => item.route), ['/getSession', '/saveSession', '/saveSession', '/chat']);
        assert.equal(requests.filter((item) => item.route === '/saveSession').at(-1).body.commitTurnID, 'turn-current');
        assert.equal(storedSession.entries.some((entry) => entry.type === 'user' && entry.blockHTML === '<div>Summarize after recovery</div>'), true);
    }
    safety.context.interactionResponse = {
        ok: false,
        status: 503,
        text: async () => JSON.stringify({ msg: 'service unavailable' }),
    };
    await assert.rejects(() => safety.postAgentInteraction('/confirm', { confirmID: 'confirm-1', approved: true }), /service unavailable/);
    safety.context.interactionResponse = {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ code: -1, msg: 'invalid confirm' }),
    };
    await assert.rejects(() => safety.postAgentInteraction('/confirm', { confirmID: '', approved: true }), /invalid confirm/, 'SiYuan HTTP 200 error envelopes must not be treated as success');
    const encoded = new TextEncoder().encode('event:done\ndata:{}');
    let readCount = 0;
    safety.context.interactionResponse = {
        ok: true,
        status: 200,
        headers: { get: () => 'text/event-stream' },
        body: { getReader: () => ({ read: async () => readCount++ === 0 ? { done: false, value: encoded } : { done: true } }) },
    };
    const streamedEvents = [];
    await safety.chat({ message: 'test' }, async (item) => streamedEvents.push(item));
    assert.deepEqual(streamedEvents.map((item) => item.type), ['done'], 'the final SSE event must be consumed even without a trailing newline');
    const truncated = new TextEncoder().encode('event:content\ndata:{"token":"partial"}\n\n');
    readCount = 0;
    safety.context.interactionResponse = {
        ok: true,
        status: 200,
        headers: { get: () => 'text/event-stream' },
        body: { getReader: () => ({ read: async () => readCount++ === 0 ? { done: false, value: truncated } : { done: true } }) },
    };
    await assert.rejects(
        () => safety.chat({ message: 'test' }, async () => {}),
        /连接.*中断|完整终态/,
        'a stream that closes without done/error/interrupted must fail instead of accepting partial output',
    );
    const fallbackHash = await safety.hashContent('same workflow');
    assert.equal(fallbackHash, await safety.hashContent('same workflow'), 'hash fallback must be deterministic');
    assert.notEqual(fallbackHash, await safety.hashContent('changed workflow'), 'hash fallback must detect content changes');
    assert.equal(fallbackHash.startsWith('fallback:'), true, 'test context should exercise the non-WebCrypto fallback');

    console.log('scheduled-events tests passed');
}

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
}).finally(() => {
    timerHarnesses.forEach(timers => timers.dispose());
});
