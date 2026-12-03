import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const tailwindCli = fileURLToPath(new URL('../node_modules/tailwindcss/lib/cli.js', import.meta.url));

// 独立控制台样式构建：platform/ui/tailwind.css → console.css（生成产物，提交入库）。
// URL 不变：index.html 仍以 /ui/console.css 静态引入。
await execFileAsync(
    process.execPath,
    [
        tailwindCli,
        '-c', 'platform/ui/tailwind.config.cjs',
        '-i', 'platform/ui/tailwind.css',
        '-o', 'platform/ui/console.css',
    ],
    { cwd: root },
);
console.error('Built platform/ui/console.css from platform/ui/tailwind.css.');
