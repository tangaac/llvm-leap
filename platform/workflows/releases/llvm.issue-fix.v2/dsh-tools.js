import {
    constants,
    closeSync,
    fstatSync,
    lstatSync,
    openSync,
    readFileSync,
    writeFileSync,
    ftruncateSync,
    readdirSync,
} from 'node:fs';
import path from 'node:path';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { redactSessionText } from '../../../../pipeline/session-evidence.js';

const maxBytes = 256 * 1024;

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

export function sourceTools(workspace) {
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
                    return `Wrote ${relative}`;
                });
            },
        }),
    ];
}
