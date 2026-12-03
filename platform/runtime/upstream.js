import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runtimeConfig } from './runtime-config.js';

const exec = promisify(execFile);
const git = (args, { cwd, timeout = 120_000, signal } = {}) =>
    exec('git', args, {
        encoding: 'utf8',
        cwd,
        timeout,
        signal,
        maxBuffer: 64 * 1024 * 1024,
    });

export async function ensureLaepUpstreamSynced(config = runtimeConfig(), { signal } = {}) {
    signal?.throwIfAborted();
    const ref = 'refs/laep/upstream-main';
    const stamp = path.join(config.home, '.laep-upstream-fetch');
    const fresh =
        existsSync(stamp) && Date.now() - Number(readFileSync(stamp, 'utf8').trim()) < 30 * 60 * 1000;
    if (fresh) return { synced: false, reason: 'fresh' };
    mkdirSync(config.home, { recursive: true });
    try {
        await git(
            [
                'fetch',
                '--no-tags',
                `https://github.com/${config.upstreamRepo}.git`,
                `+main:${ref}`,
            ],
            { cwd: config.mainCheckout, timeout: 1_800_000, signal },
        );
        writeFileSync(stamp, String(Date.now()), { mode: 0o600 });
        return { synced: true, reason: 'fetched' };
    } catch (error) {
        signal?.throwIfAborted();
        try {
            await git(['rev-parse', '--verify', ref], { cwd: config.mainCheckout, signal });
            return {
                synced: false,
                reason: `fetch_failed_using_stale_baseline: ${String(error.message).slice(0, 200)}`,
            };
        } catch {
            signal?.throwIfAborted();
            throw new Error(`Upstream fetch failed and no LAEP baseline exists: ${error.message}`);
        }
    }
}
