import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const moduleDir = path.dirname(fileURLToPath(import.meta.url));
import { validateDefinition } from '../domain/workflow.js';
export class WorkflowRegistry {
    constructor(dir = path.join(moduleDir, 'definitions')) {
        this.dir = dir;
        this.items = new Map();
        if (existsSync(dir))
            for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
                const d = validateDefinition(JSON.parse(readFileSync(path.join(dir, f), 'utf8')));
                this.items.set(`${d.id}@${d.version}`, d);
            }
    }
    register(d) {
        validateDefinition(d);
        this.items.set(`${d.id}@${d.version}`, structuredClone(d));
        return d;
    }
    get(id, version) {
        const d = this.items.get(`${id}@${version}`);
        if (!d)
            throw Object.assign(new Error(`workflow ${id}@${version} not found`), {
                code: 'NOT_FOUND',
            });
        return d;
    }
    list() {
        return [...this.items.values()];
    }
}
