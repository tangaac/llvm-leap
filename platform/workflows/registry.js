import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateDefinition } from '../domain/workflow.js';
import { canonicalJson, loadRelease } from './releases.js';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

export class WorkflowRegistry {
    #items = new Map();
    #releases = new Map();

    constructor(dir = path.join(moduleDir, 'definitions')) {
        if (!existsSync(dir)) return;
        for (const file of readdirSync(dir)
            .filter((name) => name.endsWith('.json'))
            .sort()) {
            const definition = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
            this.#add(definition, true);
        }
    }

    #add(definition, bundled) {
        validateDefinition(definition);
        const key = `${definition.id}@${definition.version}`;
        const existing = this.#items.get(key);
        if (existing) {
            if (canonicalJson(existing) === canonicalJson(definition))
                return structuredClone(existing);
            throw Object.assign(new Error(`workflow ${key} is immutable; publish a new version`), {
                code: 'CONFLICT',
            });
        }
        if (definition.release && !bundled)
            throw Object.assign(new Error('execution contracts must be published through Git'), {
                code: 'CONFLICT',
            });
        const release = loadRelease(definition);
        if (release) this.#releases.set(key, release);
        this.#items.set(key, structuredClone(definition));
        return structuredClone(definition);
    }

    register(definition) {
        return this.#add(definition, false);
    }

    get(id, version) {
        const definition = this.#items.get(`${id}@${version}`);
        if (!definition)
            throw Object.assign(new Error(`workflow ${id}@${version} not found`), {
                code: 'NOT_FOUND',
            });
        return structuredClone(definition);
    }

    release(id, version) {
        return this.#releases.get(`${id}@${version}`) ?? null;
    }

    list() {
        return [...this.#items.values()].map((definition) => {
            const release = this.release(definition.id, definition.version);
            return structuredClone(
                release
                    ? {
                          ...definition,
                          published_contract: {
                              digest: release.digest,
                              manifest: release.manifest,
                              roles: release.roles,
                              prompts: Object.fromEntries(
                                  Object.entries(release.assets).filter(([name]) =>
                                      name.endsWith('.md'),
                                  ),
                              ),
                              schemas: release.schemas,
                          },
                      }
                    : definition,
            );
        });
    }
}
