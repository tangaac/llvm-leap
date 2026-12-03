import {
    constants,
    closeSync,
    fstatSync,
    lstatSync,
    mkdirSync,
    openSync,
    readFileSync,
    writeFileSync,
    ftruncateSync,
    readdirSync,
} from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { redactSessionText } from '../../../runtime/redaction.js';

const maxBytes = 256 * 1024;
const tailMaxChars = 16 * 1024;
const tailMaxLines = 160;

function sourcePath(root, relative, { directory = false, create = false } = {}) {
    if (!root) throw new Error('No source checkout is available for this attempt.');
    if (directory && relative === '') return root;
    const parts = relative.split('/');
    if (
        parts[0] !== 'llvm' ||
        parts.some(
            (part) => !part || part.startsWith('.') || part.includes('\\') || part.includes(':'),
        )
    )
        throw new Error('Use a relative path under llvm/ without hidden paths.');
    if (!directory && parts.length < 2) throw new Error('A source file path is required.');
    let target = root;
    for (const [index, part] of parts.entries()) {
        target = path.join(target, part);
        const parent = index < parts.length - 1;
        const stat = lstatSync(target, { throwIfNoEntry: false });
        if (!stat && create && !parent) return target;
        if (
            !stat ||
            (parent || directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1)
        )
            throw new Error('Source path is missing or is not a regular workspace entry.');
    }
    return target;
}

function withFile(file, flags, callback) {
    const descriptor = openSync(file, flags | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o644);
    try {
        const stat = fstatSync(descriptor);
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > maxBytes)
            throw new Error('Only regular source files up to 256 KiB are supported.');
        return callback(descriptor);
    } finally {
        closeSync(descriptor);
    }
}

export function sourceTools(workspace, attempt = null) {
    const output = {
        schema: { type: 'string' },
        render: (_args, text) => [{ type: 'text', text }],
    };
    const pathname = { type: 'string', required: true, description: 'Relative path under llvm/.' };
    return [
        defineTool({
            name: 'laep_list_source',
            description:
                'List visible files and subdirectories in a source directory. An empty path lists the workspace source root.',
            parameters: { path: pathname },
            output,
            execute({ path: relative }) {
                const directory = sourcePath(workspace, relative, { directory: true });
                return JSON.stringify(
                    readdirSync(directory, { withFileTypes: true })
                        .filter((entry) =>
                            relative === '' ? entry.name === 'llvm' : !entry.name.startsWith('.'),
                        )
                        .filter((entry) => entry.isFile() || entry.isDirectory())
                        .map((entry) => entry.name + (entry.isDirectory() ? '/' : ''))
                        .sort()
                        .slice(0, 2000),
                );
            },
        }),
        defineTool({
            name: 'laep_read_source',
            description: 'Read a regular UTF-8 source file from the isolated checkout.',
            parameters: { path: pathname },
            output,
            execute({ path: relative }) {
                const file = sourcePath(workspace, relative);
                return withFile(file, constants.O_RDONLY, (fd) => {
                    const contents = readFileSync(fd, 'utf8');
                    if (redactSessionText(contents, { assignments: false }) !== contents)
                        throw new Error('This file contains data withheld from model access.');
                    return contents;
                });
            },
        }),
        defineTool({
            name: 'laep_write_source',
            description:
                'Replace the content of a regular UTF-8 source file, or create it under an existing directory, inside the isolated checkout.',
            parameters: { path: pathname, content: { type: 'string', required: true } },
            output,
            execute({ path: relative, content }) {
                if (process.env.LAEP_ENABLE_AGENT_WRITES !== '1')
                    throw new Error('Agent writes are disabled.');
                if (Buffer.byteLength(content) > maxBytes)
                    throw new Error('Source content exceeds 256 KiB.');
                const file = sourcePath(workspace, relative, { create: true });
                const flags = lstatSync(file, { throwIfNoEntry: false })
                    ? constants.O_WRONLY
                    : constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL;
                return withFile(file, flags, (fd) => {
                    ftruncateSync(fd, 0);
                    writeFileSync(fd, content, 'utf8');
                    attempt?.recordWrite();
                    return `Wrote ${relative}`;
                });
            },
        }),
    ];
}

// laep_build_test：白名单构建/测试执行器。
// 只接受固定形态的 configure/build/lit/gate 四步；命令在本次尝试的隔离工作区
// 内执行，无网络语义（本地 cmake/ninja/lit），平台侧捕获机器证据（退出码、
// 时长、输出摘要与脱敏尾部），模型无法伪造 exit code。
const buildSteps = {
    configure: {
        timeoutMs: 6 * 60_000,
        argv: (workspace) => [
            'cmake',
            '-S',
            path.join(workspace, 'llvm'),
            '-B',
            path.join(workspace, 'build'),
            '-G',
            'Ninja',
            '-DCMAKE_BUILD_TYPE=Release',
            '-DLLVM_ENABLE_ASSERTIONS=ON',
            '-DLLVM_TARGETS_TO_BUILD=LoongArch',
        ],
    },
    build: {
        timeoutMs: 20 * 60_000,
        argv: () => ['ninja', '-C', 'build', 'llc', 'not', 'count', 'FileCheck'],
    },
    lit: {
        timeoutMs: 15 * 60_000,
        argv: (workspace, testPath) => [
            path.join('build', 'bin', 'llvm-lit'),
            '-sv',
            ...(testPath ? [testPath] : []),
        ],
    },
};
function gateStep(litTarget) {
    return {
        timeoutMs: 45 * 60_000,
        argv: () => ['ninja', '-C', 'build', litTarget],
    };
}

function runStep(workspace, argv, env, timeoutMs, abort) {
    abort?.throwIfAborted();
    return new Promise((resolve) => {
        let tail = '';
        let timedOut = false;
        let launchError = null;
        const digest = createHash('sha256');
        const child = spawn(argv[0], argv.slice(1), {
            cwd: workspace,
            env,
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        const append = (chunk) => {
            digest.update(chunk);
            tail = (tail + chunk.toString('utf8')).slice(-tailMaxChars);
        };
        child.stdout.on('data', append);
        child.stderr.on('data', append);
        const stop = () => {
            if (!child.pid) return;
            try {
                process.kill(-child.pid, 'SIGKILL');
            } catch (error) {
                if (error.code !== 'ESRCH') child.kill('SIGKILL');
            }
        };
        const timer = setTimeout(() => {
            timedOut = true;
            stop();
        }, timeoutMs);
        abort?.addEventListener('abort', stop, { once: true });
        child.on('error', (error) => {
            launchError = error.code ?? 'SPAWN_ERROR';
        });
        child.on('close', (code, signal) => {
            clearTimeout(timer);
            abort?.removeEventListener('abort', stop);
            const lines = tail.split('\n');
            resolve({
                argv,
                exit_code: code,
                signal,
                timed_out: timedOut,
                launch_error: launchError,
                output_sha256: digest.digest('hex'),
                tail: redactSessionText(lines.slice(-tailMaxLines).join('\n').slice(-tailMaxChars)),
            });
        });
    });
}

export function buildTestTools(workspace, attempt, signal) {
    const litTarget = process.env.LAEP_LIT_TARGET;
    if (!litTarget || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(litTarget))
        throw new Error('LAEP_LIT_TARGET is not configured for build-capable roles.');
    const output = {
        schema: { type: 'string' },
        render: (_args, text) => [{ type: 'text', text }],
    };
    const steps = {
        ...buildSteps,
        gate: gateStep(litTarget),
    };
    return [
        defineTool({
            name: 'laep_build_test',
            description:
                'Run a whitelisted build or test step inside this attempt checkout: "configure" (CMake, fixed flags), "build" (ninja llc/not/count/FileCheck), "lit" (llvm-lit -sv, optional single path under llvm/test), or "gate" (ninja ' +
                litTarget +
                '). The gate step must pass after your final source edit.',
            parameters: {
                step: {
                    type: 'string',
                    required: true,
                    description: 'One of configure, build, lit, gate.',
                },
                path: {
                    type: 'string',
                    description: 'For step "lit": optional single test path under llvm/test.',
                },
            },
            output,
            execute({ step, path: testPath }) {
                signal?.throwIfAborted();
                if (process.env.LAEP_ENABLE_AGENT_BUILDS !== '1')
                    throw new Error('Agent build execution is disabled.');
                const spec = steps[step];
                if (!spec)
                    throw new Error('Unknown laep_build_test step; use configure, build, lit or gate.');
                if (testPath && step !== 'lit')
                    throw new Error('Only the "lit" step accepts a path.');
                let extra;
                if (step === 'lit' && testPath) {
                    if (!/^llvm\/test\/[A-Za-z0-9][A-Za-z0-9/._-]*$/.test(testPath))
                        throw new Error('The lit path must stay under llvm/test.');
                    const resolved = path.resolve(workspace, testPath);
                    if (
                        resolved !== workspace &&
                        !resolved.startsWith(path.resolve(workspace) + path.sep)
                    )
                        throw new Error('The lit path escapes the attempt workspace.');
                }
                const startedWriteSerial = attempt.writeSerial();
                const startedAt = Date.now();
                const env = {
                    PATH: process.env.PATH ?? '/usr/bin:/bin',
                    LC_ALL: 'C',
                    TMPDIR: path.join(workspace, 'build', 'tmp'),
                };
                mkdirSync(env.TMPDIR, { recursive: true });
                return Promise.resolve(
                    runStep(workspace, spec.argv(workspace, extra ?? testPath), env, spec.timeoutMs, signal),
                ).then((record) => {
                    const entry = attempt.record({
                        step,
                        argv: record.argv.map((value) => JSON.stringify(value)).join(' '),
                        exit_code: record.launch_error ? -1 : record.exit_code,
                        signal: record.signal,
                        timed_out: record.timed_out,
                        duration_ms: Date.now() - startedAt,
                        output_sha256: record.output_sha256,
                        tail: record.tail,
                        start_write_serial: startedWriteSerial,
                        end_write_serial: attempt.writeSerial(),
                        at: startedAt,
                    });
                    const status = entry.timed_out
                        ? `timed out after ${Math.round(spec.timeoutMs / 1000)}s`
                        : record.launch_error
                          ? `could not start (${record.launch_error})`
                          : `exit ${entry.exit_code}`;
                    return JSON.stringify({
                        step,
                        exit_code: entry.exit_code,
                        timed_out: entry.timed_out,
                        duration_ms: entry.duration_ms,
                        output_tail: entry.tail,
                        note:
                            step === 'gate' && entry.exit_code === 0 && !entry.timed_out
                                ? 'Gate passed. You may report completed.'
                                : undefined,
                    }) + `\n(${status})`;
                });
            },
        }),
    ];
}
