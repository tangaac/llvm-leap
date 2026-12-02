import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { platform, arch } from 'node:os';
import path from 'node:path';

function runCommand(command, args, cwd, env, timeout) {
    return new Promise((resolve) => {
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
        const timer = setTimeout(() => {
            timedOut = true;
            if (child.pid) {
                try {
                    process.kill(-child.pid, 'SIGKILL');
                } catch (error) {
                    if (error.code !== 'ESRCH') child.kill('SIGKILL');
                }
            }
        }, timeout);
        child.on('error', (error) => {
            launchError = error.code ?? 'SPAWN_ERROR';
        });
        child.on('close', (code, signal) => {
            clearTimeout(timer);
            resolve({
                code,
                signal,
                tail,
                launchError,
                timedOut,
                output_sha256: digest.digest('hex'),
                command: [command, ...args].map((value) => JSON.stringify(value)).join(' '),
            });
        });
    });
}

// Only a deployment with a dedicated build runtime should enable local LLVM
// verification. Branch contents can execute during a build and through lit RUN.
export async function verifyLlvmPatch({ path: source, patch }, { target, run = runCommand }) {
    if (typeof target !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(target))
        throw new Error('invalid LLVM verification target');
    const build = path.join(path.dirname(source), 'build');
    const env = {
        PATH: process.env.PATH ?? '/usr/bin:/bin',
        LC_ALL: 'C',
        TMPDIR: path.dirname(source),
    };
    const configuration = [
        '-DCMAKE_BUILD_TYPE=Release',
        '-DLLVM_ENABLE_ASSERTIONS=ON',
        '-DLLVM_TARGETS_TO_BUILD=LoongArch',
    ];
    const head = ['git', ['rev-parse', 'HEAD'], 10_000];
    const commands = [
        head,
        [
            'cmake',
            ['-S', path.join(source, 'llvm'), '-B', build, '-G', 'Ninja', ...configuration],
            5 * 60_000,
        ],
        ['ninja', ['-C', build, target], 45 * 60_000],
        head,
        ['git', ['diff', 'HEAD', '--quiet', '--'], 10_000],
    ];
    const environment = createHash('sha256')
        .update(
            JSON.stringify({
                platform: platform(),
                arch: arch(),
                path: env.PATH,
                generator: 'Ninja',
                configuration,
                target,
            }),
        )
        .digest('hex');
    const evidence = [];
    let failure = null;
    for (const step of commands) {
        const [command, args, timeout] = step;
        const result = await run(command, args, source, env, timeout);
        evidence.push({
            command: result.command,
            exit_code: result.code,
            signal: result.signal,
            timed_out: result.timedOut,
            output_sha256:
                result.output_sha256 ?? createHash('sha256').update(result.tail).digest('hex'),
        });
        if (result.code !== 0) {
            if (result.timedOut) failure = `${command} timed out`;
            else if (result.launchError)
                failure = `${command} could not start (${result.launchError})`;
            else failure = `${command} failed (${result.code ?? result.signal})`;
            break;
        }
        if (step === head && result.tail.trim() !== patch.head_commit_sha) {
            failure = 'checked-out HEAD does not match the claimed PatchSet';
            break;
        }
    }
    return {
        status: failure ? 'failed' : 'passed',
        head_commit_sha: patch.head_commit_sha,
        exit_code: evidence.at(-1).exit_code,
        command: evidence.map((step) => step.command).join(' && '),
        environment_fingerprint: environment,
        summary: failure ?? `LLVM verification passed (${target})`,
        evidence,
    };
}
