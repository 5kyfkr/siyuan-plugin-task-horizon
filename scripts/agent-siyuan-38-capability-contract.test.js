const assert = require('node:assert/strict');
const fs = require('./i18n-source-fixture');
const path = require('node:path');
const vm = require('./i18n-vm-fixture');

const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
const workbench = fs.readFileSync(path.join(root, 'src/ai/agent-workbench.js'), 'utf8');
const settings = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/71-ai-settings-and-save.js'), 'utf8');
const screen = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/60-settings-screen.js'), 'utf8');
const scheduledSettings = fs.readFileSync(path.join(root, 'src/task-horizon/main/settings/66-scheduled-events-settings.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'task-horizon.css'), 'utf8');

assert.match(index, /typeof this\.addAgentCapability !== "function"/, 'SiYuan 3.8 frontend capability API must be required');
assert.match(index, /this\.addAgentCapability\(\{ name, title, description, inputSchema, effects, handler \}\)/, '3.8 capabilities must declare schemas and effects');
assert.doesNotMatch(index, /addAgentAction|legacyDescriptors|__taskHorizonAgentActionDescriptors/, 'the minimum supported SiYuan version must use only native frontend capabilities');
assert.match(index, /__taskHorizonFrontendCapabilityDescriptors = frontendDescriptors/, 'the workbench must receive current frontend manifests');

assert.match(workbench, /frontendCapabilities: Array\.isArray\(globalThis\.__taskHorizonFrontendCapabilityDescriptors\)/, 'ordinary chats must send SiYuan 3.8 frontend capability manifests');
assert.match(workbench, /event\.type === 'browser_capability_call'[\s\S]*invokeBrowserCapability\(event\)/, 'ordinary chats must dispatch SiYuan 3.8 browser capability calls');
assert.match(workbench, /postAgentInteraction\('\/browserCapabilityResult'/, '3.8 browser results must use the current endpoint');
assert.doesNotMatch(workbench, /frontend_tool_call|frontendToolResult|pluginActions/, 'removed frontend action protocol fields must not be sent to SiYuan 3.8');
assert.match(workbench, /prepareConversationTurn\(runtime\.activeSessionID, prompt,[\s\S]*displayPrompt: userText[\s\S]*references: refs[\s\S]*editorContext/, 'ordinary chats must checkpoint the exact model prompt before starting SiYuan 3.8 Agent');
assert.match(workbench, /userEntryID: prepared\.userEntryID,[\s\S]*contentRevision: prepared\.revision/, 'ordinary chats must anchor the request to the saved user entry revision');
assert.match(workbench, /event\.type === 'turn'[\s\S]*turnID = text\(event\.turnID\)[\s\S]*saveSession\(turnID\)/, 'ordinary chats must commit the SiYuan runtime turn explicitly');
assert.match(workbench, /saved\?\.session[\s\S]*runtime\.session = next/, 'ordinary chats must adopt the canonical session returned by SiYuan');
assert.match(workbench, /const agentPrompt = includeInternalPrompt \? `\$\{prompt\}\$\{automationSafetyInstruction\(\)\}` : prompt;[\s\S]*prepareConversationTurn\(sessionID, agentPrompt[\s\S]*message: agentPrompt/, 'scheduled chats must persist and send the same model prompt, appending the internal instruction only when it is enabled');

assert.match(settings, /__TM_AGENT_BACKEND_CAPABILITY_PREFIX = 'plugin\/backend\/siyuan-plugin-task-horizon\/'/, 'Task Horizon must target only its stable backend capability IDs');
assert.match(settings, /nextAI = JSON\.parse\(JSON\.stringify\(currentAI\)\)/, 'policy updates must clone the full current AI config');
assert.match(settings, /overrides = \{ \.\.\.\(currentPolicy\.overrides/, 'policy updates must preserve unrelated capability overrides');
assert.match(settings, /fetch\('\/api\/setting\/setAI'/, 'policy updates must use SiYuan 3.8 settings API');
assert.doesNotMatch(settings, /exposurePolicy\s*=/, 'Task Horizon must never rewrite MCP exposure policy directly');
assert.match(settings, /effectiveAvailable: tool\?\.registered === true && agentAllowed|effectiveAvailable = tool\?\.registered === true && agentAllowed/, 'tool state must include SiYuan policy availability');
assert.match(screen, /思源关闭/, 'settings must distinguish plugin enabled from SiYuan denied');
assert.match(scheduledSettings, /tm-scheduled-events-status-detail/, 'scheduled errors must be visible beside the status');
assert.match(styles, /\.tm-scheduled-events-status-detail/, 'scheduled status errors must remain readable');

const registered = [];
class PluginStub {
    constructor() {
        this.name = 'siyuan-plugin-task-horizon';
        this.displayName = 'Task Horizon';
        this.app = {};
        this.agentCapabilities = [];
    }

    addAgentCapability(options) {
        const id = `plugin/frontend/${this.name}/${options.name}`;
        const generation = this.agentCapabilities.length + 1;
        this.agentCapabilities.push({ id, generation });
        registered.push({ ...options, id, generation });
        return id;
    }
}
const context = {
    console,
    module: { exports: {} },
    exports: {},
    require(name) {
        if (name !== 'siyuan') throw new Error(`unexpected module: ${name}`);
        return {
            Plugin: PluginStub,
            Protyle: class Protyle {},
            openTab() {},
            openMobileFileById() {},
            platformUtils: null,
        };
    },
    window: {},
    document: {},
    localStorage: { getItem: () => null, setItem() {} },
    navigator: { userAgent: '' },
    setTimeout,
    clearTimeout,
    Promise,
    Map,
    Set,
    JSON,
};
context.globalThis = context;
vm.createContext(context);
vm.runInContext(index, context, { filename: 'index.js' });
const plugin = new context.module.exports();
assert.equal(plugin.registerTaskHorizonAgentActions(), true);
assert.deepEqual(registered.map((item) => item.name), ['open_task_manager', 'focus_task', 'get_task_view_context', 'query_plugin_settings']);
assert.equal(registered.every((item) => item.id.startsWith('plugin/frontend/siyuan-plugin-task-horizon/')), true);
assert.equal(registered.every((item) => item.generation > 0 && item.inputSchema?.type === 'object' && item.effects), true);
assert.equal(context.__taskHorizonFrontendCapabilityDescriptors.length, 4);
assert.equal(registered.find((item) => item.name === 'open_task_manager').effects.localWrite, true, 'opening the manager may persist UI state');
assert.equal(registered.find((item) => item.name === 'focus_task').effects.localRead, true, 'focusing a task must not be classified as a business-data write');
assert.equal(registered.find((item) => item.name === 'query_plugin_settings').effects.localRead, true, 'settings queries must be read-only');
assert.equal(Object.prototype.hasOwnProperty.call(context, '__taskHorizonAgentActionDescriptors'), false);

console.log('SiYuan 3.8 capability compatibility contract tests passed');

require('node:test')('explicit global scope registers configured documents without exposing IDs or changing default routing', async () => {
    const action = registered.find(item => item.name === 'get_task_view_context');
    assert.ok(action.inputSchema.properties.scope.enum.includes('all_configured'));
    const docs = Array.from({ length: 520 }, (_, i) => `20261212000000-${String(i).padStart(7, '0')}`);
    const calls = [];
    plugin.resolveActiveAgentTaskScope = () => ({ scope: 'focused_document', documentID: docs[0], source: 'note' });
    const api = {
        getConfiguredDocIds: options => options.completeScope ? docs : [],
        getDocumentTaskReadScope: (ids, options) => {
            assert.equal(options.forceFresh, true);
            return { scopeID: ids.join(','), taskValues: [], virtualTasks: [] };
        },
    };
    context[plugin.name] = { aiBridge: api };
    plugin.kernel = { rpc: { call: { taskHorizonRegisterTaskScope(args) {
        calls.push(args);
        return { ok: true, data: { scopeID: args.scopeID, scopeToken: 'token', taskCount: args.documentIDs.length * 30 } };
    } } } };
    const global = await action.handler({ scope: 'all_configured' });
    assert.equal(global.error, undefined);
    assert.equal(JSON.parse(global.result).visibleTaskCount, 15600);
    assert.equal(JSON.parse(global.result).documentCount, 520);
    assert.ok(!global.result.includes('20261212000000-'));
    assert.deepEqual(Array.from(calls[0].documentIDs), docs);
    assert.equal(calls[0].taskIDs.length, 0);
    assert.equal(calls[0].scopeMode, 'documents');
    assert.equal(JSON.parse((await action.handler({})).result).documentID, docs[0]);
    api.getConfiguredDocIds = () => [];
    await action.handler({ scope: 'all_configured' });
    assert.equal(calls[2].scopeMode, 'tasks');
    assert.equal(calls[2].taskIDs.length, 0);
    api.getConfiguredDocIds = () => { throw Error('scope unavailable'); };
    assert.equal((await action.handler({ scope: 'all_configured' })).error, 'scope unavailable');
    assert.equal(calls.length, 3);
});
