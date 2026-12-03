import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { platform, arch } from 'node:os';
import path from 'node:path';
import { assert } from '../domain/model.js';
import { defaultPackRegistry } from '../packs/registry.js';

export const BUILTIN_VERIFIER_PROFILES = Object.freeze({
    'node-npm': {
        id: 'node-npm',
        pack_id: 'generic',
        name: 'Node.js (npm test)',
        description: 'Run Node.js package test and optional build/lint checks.',
        check_type: 'node-test',
        steps: {
            configure: { command: 'npm', args: ['ci', '--ignore-scripts'], timeoutMs: 3 * 60_000 },
            build: { command: 'npm', args: ['run', 'build', '--if-present'], timeoutMs: 5 * 60_000 },
            test: { command: 'npm', args: ['test'], timeoutMs: 10 * 60_000 },
            gate: { command: 'npm', args: ['test'], timeoutMs: 10 * 60_000 },
        },
    },
    cargo: {
        id: 'cargo',
        pack_id: 'generic',
        name: 'Rust (Cargo)',
        description: 'Build and run Cargo test suite.',
        check_type: 'cargo-test',
        steps: {
            configure: { command: 'cargo', args: ['metadata', '--no-deps', '--format-version=1'], timeoutMs: 60_000 },
            build: { command: 'cargo', args: ['build'], timeoutMs: 15 * 60_000 },
            test: { command: 'cargo', args: ['test'], timeoutMs: 15 * 60_000 },
            gate: { command: 'cargo', args: ['test'], timeoutMs: 15 * 60_000 },
        },
    },
    go: {
        id: 'go',
        pack_id: 'generic',
        name: 'Go (go test)',
        description: 'Compile and test Go packages.',
        check_type: 'go-test',
        steps: {
            configure: { command: 'go', args: ['env'], timeoutMs: 30_000 },
            build: { command: 'go', args: ['build', './...'], timeoutMs: 10 * 60_000 },
            test: { command: 'go', args: ['test', './...'], timeoutMs: 10 * 60_000 },
            gate: { command: 'go', args: ['test', '-race', './...'], timeoutMs: 15 * 60_000 },
        },
    },
    cmake: {
        id: 'cmake',
        pack_id: 'generic',
        name: 'CMake + CTest',
        description: 'Configure with CMake, build, and run CTest.',
        check_type: 'cmake-ctest',
        steps: {
            configure: { command: 'cmake', args: ['-S', '.', '-B', 'build'], timeoutMs: 5 * 60_000 },
            build: { command: 'cmake', args: ['--build', 'build'], timeoutMs: 20 * 60_000 },
            test: { command: 'ctest', args: ['--test-dir', 'build', '--output-on-failure'], timeoutMs: 15 * 60_000 },
            gate: { command: 'ctest', args: ['--test-dir', 'build', '--output-on-failure'], timeoutMs: 15 * 60_000 },
        },
    },
});

export function runWhitelistedCommand(command, args, cwd, env, timeoutMs = 10 * 60_000, abort) {
    abort?.throwIfAborted();
    return new Promise((resolve) => {
        const started = Date.now();
        const child = spawn(command, args, {
            cwd,
            env,
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let tail = '';
        let launchError = null;
        let timedOut = false;
        const digest = createHash('sha256');
        const collect = (chunk) => {
            digest.update(chunk);
            tail = (tail + chunk.toString()).slice(-8192);
        };
        child.stdout.on('data', collect);
        child.stderr.on('data', collect);
        const stop = () => {
            if (child.pid) {
                try {
                    process.kill(-child.pid, 'SIGKILL');
                } catch (err) {
                    if (err.code !== 'ESRCH') child.kill('SIGKILL');
                }
            }
        };
        const timer = setTimeout(() => {
            timedOut = true;
            stop();
        }, timeoutMs);
        abort?.addEventListener('abort', stop, { once: true });
        child.on('error', (err) => {
            launchError = err.code ?? 'SPAWN_ERROR';
        });
        child.on('close', (code, signal) => {
            clearTimeout(timer);
            abort?.removeEventListener('abort', stop);
            resolve({
                code,
                signal,
                tail,
                launchError,
                timedOut,
                duration_ms: Date.now() - started,
                output_sha256: digest.digest('hex'),
                command: [command, ...args].map((v) => JSON.stringify(v)).join(' '),
            });
        });
    });
}

export class VerifierRegistry {
    #profiles = new Map();

    constructor({ packRegistry = defaultPackRegistry() } = {}) {
        for (const profile of Object.values(BUILTIN_VERIFIER_PROFILES)) {
            this.register(profile);
        }
        if (packRegistry) {
            for (const pack of packRegistry.list()) {
                for (const p of pack.verifier_profiles ?? []) {
                    const full = packRegistry.verifierProfile(p.id);
                    if (full) this.register(full);
                }
            }
        }
    }

    register(profile) {
        assert(profile && typeof profile.id === 'string' && profile.id.trim(), 'verifier profile id is required');
        this.#profiles.set(profile.id, profile);
        return profile;
    }

    get(id) {
        return this.#profiles.get(id) ?? null;
    }

    list(packId = null) {
        return [...this.#profiles.values()]
            .filter((p) => !packId || p.pack_id === packId)
            .map(({ verifyPatch: _fn, ...rest }) => structuredClone(rest));
    }
}

function normalizeSteps(profile) {
    if (!profile?.steps) return {};
    if (!Array.isArray(profile.steps)) return profile.steps;
    const out = {};
    for (const s of profile.steps) {
        if (s?.name) out[s.name] = s;
    }
    return out;
}

export async function runVerifierProfile(
    profile,
    { path: workspacePath, patch = null, step = 'gate', run = runWhitelistedCommand, env: extraEnv = {}, signal } = {},
) {
    assert(profile, 'verifier profile is required');
    const execute = (...args) => {
        signal?.throwIfAborted();
        return signal ? run(...args, signal) : run(...args);
    };
    if (typeof profile.verifyPatch === 'function' && patch && step === 'gate') {
        return profile.verifyPatch({ path: workspacePath, patch }, { target: extraEnv.target ?? process.env.LAEP_LIT_TARGET ?? 'check-llvm-codegen-loongarch', run: execute });
    }
    const stepsMap = normalizeSteps(profile);
    const stepSpec = stepsMap[step];
    assert(stepSpec, `Unknown verification step "${step}" for profile "${profile.id}"`);

    const env = {
        PATH: process.env.PATH ?? '/usr/bin:/bin',
        LC_ALL: 'C',
        TMPDIR: path.dirname(workspacePath),
        ...extraEnv,
    };

    const commands = [];
    if (patch?.head_commit_sha) {
        commands.push({ name: 'head_before', command: 'git', args: ['rev-parse', 'HEAD'], timeoutMs: 10_000, checkHead: true });
    }
    commands.push({
        name: step,
        command: stepSpec.command,
        args: stepSpec.args ?? [],
        timeoutMs: stepSpec.timeoutMs ?? 15 * 60_000,
    });
    if (patch?.head_commit_sha) {
        commands.push({ name: 'head_after', command: 'git', args: ['rev-parse', 'HEAD'], timeoutMs: 10_000, checkHead: true });
        commands.push({ name: 'clean_check', command: 'git', args: ['diff', 'HEAD', '--quiet', '--'], timeoutMs: 10_000 });
    }

    const envFingerprint = createHash('sha256')
        .update(
            JSON.stringify({
                platform: platform(),
                arch: arch(),
                profile: profile.id,
                step,
                command: stepSpec.command,
                args: stepSpec.args ?? [],
            }),
        )
        .digest('hex');

    const evidence = [];
    let failure = null;
    for (const item of commands) {
        const res = await execute(item.command, item.args, workspacePath, env, item.timeoutMs);
        evidence.push({
            step: item.name,
            command: res.command,
            exit_code: res.code,
            signal: res.signal ?? null,
            timed_out: Boolean(res.timedOut),
            duration_ms: res.duration_ms ?? null,
            output_sha256: res.output_sha256 ?? createHash('sha256').update(res.tail ?? '').digest('hex'),
            tail: (res.tail ?? '').slice(-2048),
        });
        if (res.code !== 0) {
            if (res.timedOut) failure = `${item.command} timed out`;
            else if (res.launchError) failure = `${item.command} could not start (${res.launchError})`;
            else failure = `${item.command} failed (${res.code ?? res.signal})`;
            break;
        }
        if (item.checkHead && patch?.head_commit_sha && String(res.tail ?? '').trim() !== patch.head_commit_sha) {
            failure = 'checked-out HEAD does not match the claimed PatchSet';
            break;
        }
    }

    return {
        check_type: profile.check_type ?? profile.id,
        profile_id: profile.id,
        status: failure ? 'failed' : 'passed',
        head_commit_sha: patch?.head_commit_sha ?? null,
        exit_code: evidence.at(-1)?.exit_code ?? null,
        command: evidence.map((s) => s.command).join(' && '),
        environment_fingerprint: envFingerprint,
        summary: failure ?? `Verification passed (${profile.id}:${step})`,
        evidence,
    };
}

// Generalized platform_verify tool (replaces LLVM-only laep_build_test for
// generic packs while maintaining platform-captured, non-forgeable gate evidence).
export function createPlatformVerifyTool({
    workspacePath,
    attempt = null,
    profile,
    run = runWhitelistedCommand,
    buildsEnabled = () => process.env.LAEP_ENABLE_AGENT_BUILDS === '1',
}) {
    const stepsMap = normalizeSteps(profile);
    const allowedSteps = Object.keys(stepsMap);
    return {
        name: 'platform_verify',
        description: `Run a whitelisted verification step (${allowedSteps.join(' | ')}) using profile "${profile.id}" inside the isolated workspace.`,
        parameters: {
            step: { type: 'string', required: true, enum: allowedSteps },
        },
        async execute({ step }) {
            if (!allowedSteps.includes(step)) {
                throw new Error(`Unknown platform_verify step "${step}"; allowed: ${allowedSteps.join(', ')}`);
            }
            if (!buildsEnabled()) {
                throw new Error('Platform verification execution is disabled (set LAEP_ENABLE_AGENT_BUILDS=1).');
            }
            const startWriteSerial = attempt?.writeSerial?.() ?? 0;
            const spec = stepsMap[step];
            const res = await run(
                spec.command,
                spec.args ?? [],
                workspacePath,
                { PATH: process.env.PATH ?? '/usr/bin:/bin', LC_ALL: 'C' },
                spec.timeoutMs ?? 15 * 60_000,
            );
            const endWriteSerial = attempt?.writeSerial?.() ?? 0;
            const entry = {
                step,
                profile_id: profile.id,
                argv: res.command,
                exit_code: res.code,
                signal: res.signal ?? null,
                timed_out: Boolean(res.timedOut),
                duration_ms: res.duration_ms ?? null,
                output_sha256: res.output_sha256,
                tail: (res.tail ?? '').slice(-4096),
                start_write_serial: startWriteSerial,
                end_write_serial: endWriteSerial,
                at: new Date().toISOString(),
            };
            attempt?.record?.(entry);
            return entry;
        },
    };
}
