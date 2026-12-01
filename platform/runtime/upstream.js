import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runtimeConfig } from './runtime-config.js';

const git = (args, { cwd, timeout = 120_000 } = {}) =>
    execFileSync('git', args, {
        encoding: 'utf8',
        cwd,
        timeout,
        maxBuffer: 64 * 1024 * 1024,
    });

export function ensureLaepUpstreamSynced(config = runtimeConfig()) {
    const ref = 'refs/laep/upstream-main';
    const stamp = path.join(config.home, '.laep-upstream-fetch');
    const fresh =
        existsSync(stamp) && Date.now() - Number(readFileSync(stamp, 'utf8').trim()) < 30 * 60 * 1000;
    if (fresh) return { synced: false, reason: 'fresh' };
    mkdirSync(config.home, { recursive: true });
    try {
        git(
            [
                'fetch',
                '--no-tags',
                `https://github.com/${config.upstreamRepo}.git`,
                `+main:${ref}`,
            ],
            { cwd: config.mainCheckout, timeout: 1_800_000 },
        );
        writeFileSync(stamp, String(Date.now()), { mode: 0o600 });
        return { synced: true, reason: 'fetched' };
    } catch (error) {
        try {
            git(['rev-parse', '--verify', ref], { cwd: config.mainCheckout });
            return {
                synced: false,
                reason: `fetch_failed_using_stale_baseline: ${String(error.message).slice(0, 200)}`,
            };
        } catch {
            throw new Error(`Upstream fetch failed and no LAEP baseline exists: ${error.message}`);
        }
    }
}
