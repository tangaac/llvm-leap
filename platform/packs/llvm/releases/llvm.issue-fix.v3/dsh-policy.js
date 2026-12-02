import { sourceTools } from './dsh-tools.js';

const active = new Map();
let installations = 0;
const presetPrefix = 'laep-issue-fix-v3-';

export function bindRoleSession(sessionId, role, workspace) {
    const session = { role, workspace, configured: false };
    active.set(sessionId, session);
    return {
        configured: () => session.configured,
        release: () => active.delete(sessionId),
    };
}

// DSH's agent/created event is serial and runs before the inbox opens. Mount
// an empty preset, mask global tools, and register only the contracted tools.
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
                ? sourceTools(session.workspace).filter((tool) =>
                      session.role.tools.includes(tool.name),
                  )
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
