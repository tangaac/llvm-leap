import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const outputPath = new URL('../client.js', import.meta.url);

const { outputFiles } = await build({
    absWorkingDir: root,
    entryPoints: ['client-src/entry.jsx'],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    jsx: 'transform',
    // DSH resolves these modules in its factory. Keep a single copy of React,
    // including the context used by the shell and its UI primitives.
    external: ['react', 'react-dom', '@deepseek-ai/dsh-client-ui-primitives'],
    charset: 'utf8',
    legalComments: 'none',
});

const body = outputFiles[0].text.trimEnd();
const output = [
    '// Generated from client-src/ by npm run build:client.',
    'window.__ModuleLoader__.load({',
    "    id: 'dsh-llvm-issue-workflow',",
    '    factory: (require) => {',
    '        const module = { exports: {} };',
    ...body.split('\n').map((line) => (line ? '        ' + line : '')),
    '        return module.exports;',
    '    },',
    '});',
    '',
].join('\n');

if (process.argv.includes('--check')) {
    const current = await readFile(outputPath, 'utf8').catch((error) => {
        if (error.code === 'ENOENT') return null;
        throw error;
    });
    if (current !== output) {
        console.error('client.js is missing or out of date. Run npm run build:client.');
        process.exitCode = 1;
    } else {
        console.log('client.js matches the React sources.');
    }
} else {
    await writeFile(outputPath, output);
    console.error('Built client.js from client-src/entry.jsx.');
}
