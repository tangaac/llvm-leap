import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, chmodSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JsonStore } from '../application/store.js';
import { WorkflowRegistry } from '../workflows/registry.js';
import { configureLaepHome, tickLaepAutomations } from '../runtime.js';
import { laepDispatch } from '../web-api.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const uiFiles = new Map(
    [
        ['/', 'index.html', 'text/html'],
        ['/ui/console.css', 'console.css', 'text/css'],
        ...['app', 'api', 'components', 'i18n', 'operations', 'workspace'].map((name) => [
            '/ui/' + name + '.js',
            name + '.js',
            'text/javascript',
        ]),
    ].map(([url, file, type]) => [
        url,
        {
            content: readFileSync(path.join(here, '../ui', file), 'utf8'),
            type: type + '; charset=utf-8',
        },
    ]),
);
const equal = (a, b) => {
    const x = Buffer.from(a),
        y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
};
function tokenFor(home) {
    let token = process.env.LAEP_API_TOKEN;
    if (token) return token;
    const file = path.join(home, 'api-token');
    if (existsSync(file)) return readFileSync(file, 'utf8').trim();
    token = randomBytes(32).toString('hex');
    mkdirSync(home, { recursive: true });
    writeFileSync(file, token, { mode: 0o600 });
    chmodSync(file, 0o600);
    return token;
}

// Standalone HTTP mode and the embedded DSH panel now share the same Control
// Plane implementation and LAEP_HOME store. The static page is the standalone
// bilingual operator console; the embedded React workspace is mounted by client.js in DSH.
export function createLaepServer(options = {}) {
    const home = path.resolve(
        options.home ?? process.env.LAEP_HOME ?? path.join(process.cwd(), '.laep'),
    );
    const host = options.host ?? process.env.LAEP_HOST ?? '127.0.0.1';
    const port = Number(options.port ?? process.env.LAEP_PORT ?? 8787);
    configureLaepHome(home);
    const store = new JsonStore(home);
    const registry = new WorkflowRegistry();
    for (const d of Object.values(store.read().workflow_definitions ?? {})) {
        try {
            registry.register(d);
        } catch {
            /* invalid persisted definitions are reported by the main API */
        }
    }
    const token = tokenFor(home);
    const server = http.createServer(async (req, res) => {
        const send = (code, data, type = 'application/json; charset=utf-8') => {
            res.writeHead(code, {
                'content-type': type,
                'cache-control': 'no-store',
                'x-content-type-options': 'nosniff',
            });
            res.end(type.startsWith('text/') ? data : JSON.stringify(data));
        };
        const asset = req.method === 'GET' && uiFiles.get(String(req.url ?? '').split('?')[0]);
        if (asset) {
            send(200, asset.content, asset.type);
            return;
        }
        if (req.method === 'GET' && req.url === '/healthz') {
            send(200, {
                ok: true,
                service: 'LAEP',
                version: '0.4.0',
                time: new Date().toISOString(),
            });
            return;
        }
        const remote = !['127.0.0.1', '::1', 'localhost'].includes(host);
        const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '');
        const authenticated = !!bearer && equal(bearer[1], token);
        const signedEvent = req.method === 'POST' &&
            /^\/api\/automations\/events\/(github|gitlab)\/?(?:\?|$)/.test(req.url ?? '');
        if ((remote || process.env.LAEP_REQUIRE_AUTH === '1') && !authenticated && !signedEvent) {
            send(401, { error: 'unauthorized' });
            return;
        }
        if (!String(req.url ?? '').startsWith('/api/')) {
            send(404, { error: 'not found' });
            return;
        }
        req.url = '/laep' + req.url;
        try {
            await laepDispatch(req, res, {
                operator: authenticated ? { id: 'standalone-operator', role: 'maintainer' } : null,
            });
        } catch (err) {
            if (!res.headersSent) send(500, { error: String(err?.message ?? err).slice(0, 500) });
            else res.end();
        }
    });
    let automateTimer;
    server.once('listening', () => {
        const tick = () => tickLaepAutomations().catch((err) => console.warn('LAEP automation tick failed:', err));
        automateTimer = setInterval(tick, 5000);
        automateTimer.unref();
        tick();
    });
    server.once('close', () => clearInterval(automateTimer));
    return {
        server,
        store,
        registry,
        token,
        host,
        port,
        listen: () =>
            new Promise((resolve, reject) => {
                server.once('error', reject);
                server.listen(port, host, () => resolve(server.address()));
            }),
    };
}
