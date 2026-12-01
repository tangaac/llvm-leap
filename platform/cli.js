#!/usr/bin/env node
import { createLaepServer } from './api/server.js';
import { JsonStore } from './application/store.js';
import { WorkflowRegistry } from './workflows/registry.js';
import { PlatformService } from './application/service.js';
import { loadState } from '../pipeline/state.js';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import { runMockSimulation } from './mock-simulation.js';
import { seedMockFixtures } from './mock-fixtures.js';
const [command = 'start', ...args] = process.argv.slice(2);
if (command === 'start') {
    const app = createLaepServer();
    const addr = await app.listen();
    console.log(
        `LAEP listening at http://${addr.address.includes(':') ? '[' + addr.address + ']' : addr.address}:${addr.port}`,
    );
    console.log(`Data directory: ${app.store.home}`);
    if (!['127.0.0.1', '::1', 'localhost'].includes(app.host))
        console.log('API bearer token is required; token stored in api-token with mode 0600.');
    console.log('Press Ctrl+C to stop.');
} else if (command === 'doctor') {
    const home = path.resolve(process.env.LAEP_HOME ?? path.join(homedir(), 'tangyan', 'laep'));
    const store = new JsonStore(home);
    const state = store.read();
    const reg = new WorkflowRegistry();
    for (const d of Object.values(state.workflow_definitions ?? {})) {
        try {
            reg.register(d);
        } catch {}
    }
    const [major, minor] = process.versions.node.split('.').map(Number);
    const runtime_supported = major > 24 || (major === 24 && minor >= 9);
    console.log(
        JSON.stringify(
            {
                ok: true,
                node: process.version,
                runtime_supported,
                required_node: '>=24.9.0',
                home,
                workflows: reg.list().map((x) => `${x.id}@${x.version}`),
                counts: {
                    work_items: Object.keys(state.work_items).length,
                    runs: Object.keys(state.workflow_runs).length,
                    patchsets: Object.keys(state.patchsets).length,
                    schedules: Object.keys(state.schedules ?? {}).length,
                    knowledge: Object.keys(state.knowledge_entries ?? {}).length,
                },
                pipeline_state: existsSync(
                    path.resolve(
                        process.env.LLVM_PIPELINE_HOME ??
                            path.join(process.env.HOME ?? '.', 'tangyan', 'llvm-pipeline'),
                        'pipeline-state.json',
                    ),
                ),
            },
            null,
            2,
        ),
    );
} else if (command === 'sync-tickets') {
    const store = new JsonStore();
    const service = new PlatformService(store, new WorkflowRegistry(), loadState);
    console.log(JSON.stringify(await service.syncPipelineTickets(), null, 2));
} else if (command === 'mock-run') {
    const keep = args.includes('--keep');
    const homeArg = args.find((x) => x.startsWith('--home='));
    const report = await runMockSimulation({
        keep,
        ...(homeArg ? { home: homeArg.slice('--home='.length) } : {}),
    });
    console.log(JSON.stringify(report, null, 2));
} else if (command === 'mock-seed') {
    const homeArg = args.find((x) => x.startsWith('--home='));
    const home = homeArg?.slice('--home='.length) || process.env.LAEP_HOME;
    if (!home) throw new Error('mock-seed requires --home=/isolated/path or LAEP_HOME');
    console.log(JSON.stringify(await seedMockFixtures(home), null, 2));
} else if (command === 'help' || command === '--help' || command === '-h')
    console.log(
        'LAEP commands:\n  node platform/cli.js start         Start the local Engineering Console\n  node platform/cli.js doctor        Check storage and workflow definitions\n  node platform/cli.js sync-tickets  Sync pipeline tickets into WorkItems (idempotent)\n  node platform/cli.js mock-run      Run a fully isolated, deterministic lifecycle simulation (--keep, --home=PATH)\n  node platform/cli.js mock-seed     Add broad UI/debug fixtures to an explicit isolated LAEP home (--home=PATH)',
    );
else {
    console.error(`Unknown command: ${command}`);
    process.exitCode = 2;
}
