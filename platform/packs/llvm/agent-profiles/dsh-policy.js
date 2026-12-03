import { sourceTools, buildTestTools } from './dsh-tools.js';

const active = new Map();
let installations = 0;
const presetPrefix = 'laep-llvm-';

// 尝试级构建证据存储。写入计数器让
// gate 证据可检测“最后一次源码编辑之后是否仍有效”；构建条目由平台捕获，
// 模型无法伪造退出码。
export function createAttempt() {
    const records = [];
    let writes = 0;
    return {
        recordWrite() {
            writes += 1;
            return writes;
        },
        writeSerial() {
            return writes;
        },
        record(entry) {
            records.push(entry);
            return entry;
        },
        events() {
            return [...records];
        },
        // 有效 gate：最近一次 gate 条目成功退出、未超时，且期间与之后都没有
        // 新的源码写入（start/end 写序号一致且等于当前写计数）。
        gate() {
            const gate = [...records].reverse().find((entry) => entry.step === 'gate');
            if (!gate) return null;
            const stale =
                gate.end_write_serial !== gate.start_write_serial ||
                gate.start_write_serial !== writes;
            return stale ? { ...gate, stale: true } : gate;
        },
    };
}

export function bindRoleSession(sessionId, role, workspace, attempt = null, signal) {
    const session = { role, workspace, attempt, signal, configured: false };
    active.set(sessionId, session);
    return {
        configured: () => session.configured,
        release: () => active.delete(sessionId),
    };
}

// DSH's agent/created event is serial and runs before the inbox opens. Mount
// an empty preset, mask global tools, and register only the tools allowed by the profile.
// The execution guard also covers tools contributed by another Host extension.
export function installRolePolicies(ctx, roles) {
    ctx.inject(['agentPresets'], async (scope) => {
        const disposers = [];
        scope.effect(() => () => Promise.all(disposers.reverse().map((dispose) => dispose())));
        for (const { preset } of Object.values(roles)) {
            disposers.push(
                await scope.agentPresets.register({
                    id: preset,
                    name: preset,
                    plugins: [],
                }),
            );
        }
        const roleSession = (agent) => {
            const preset = agent && scope.agentPresets.presetForSession(agent.session);
            return preset?.startsWith(presetPrefix) ? preset : null;
        };
        scope.tools.guard(({ agent, name }) => {
            const session = active.get(agent?.session?.id);
            if (!session && !roleSession(agent)) return;
            if (!session?.configured || !session.allowed.has(name))
                return 'Tool denied by the LAEP role policy.';
        });
        scope.on('agent/created', ({ agent }) => {
            const session = active.get(agent.session.id);
            if (!session && !roleSession(agent)) return;
            const { tools } = agent.ctx;
            tools.restrict({ allow: [] });
            if (!session) return;
            if (roleSession(agent) !== session.role.preset)
                throw new Error('DSH selected an unexpected LAEP preset.');
            const toolsForAttempt = session.workspace
                ? [
                      ...sourceTools(session.workspace, session.attempt),
                      ...(session.role.tools.includes('laep_build_test')
                          ? buildTestTools(session.workspace, session.attempt, session.signal)
                          : []),
                  ].filter((tool) => session.role.tools.includes(tool.name))
                : [];
            for (const tool of toolsForAttempt) tools.register(tool);
            session.allowed = new Set([
                'structured_output',
                ...toolsForAttempt.map((tool) => tool.name),
            ]);
            const visible = tools.schemas(agent).map(({ name }) => name);
            if (
                !visible.includes('structured_output') ||
                visible.some((name) => !session.allowed.has(name)) ||
                [...session.allowed].some((name) => !visible.includes(name))
            )
                throw new Error('DSH did not enforce the LAEP role tool allowlist.');
            session.configured = true;
        });
        installations++;
        scope.effect(() => () => {
            installations--;
        });
    });
}

export function rolePoliciesAvailable(exec) {
    const agent = exec?.agent;
    if (!agent?.session || installations === 0 || !agent.ctx.get('agentPresets')) return false;
    const spawn = agent.ctx.get('subagents')?.getProvider('spawn');
    return Boolean(
        spawn?.capabilities.agentPreset &&
        spawn.capabilities.outputSchema &&
        !spawn.inheritsParentContext,
    );
}
