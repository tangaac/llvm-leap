import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { validateDefinition } from '../domain/workflow.js';
import { canonicalJson, loadRelease } from './releases.js';
import { defaultPackRegistry } from '../packs/registry.js';

export class WorkflowRegistry {
    #items = new Map();
    #releases = new Map();
    #packs;

    constructor(optionsOrDir = null) {
        let dir = null;
        if (typeof optionsOrDir === 'string') {
            dir = optionsOrDir;
            this.#packs = defaultPackRegistry();
        } else if (optionsOrDir && typeof optionsOrDir === 'object') {
            dir = optionsOrDir.dir ?? null;
            this.#packs = optionsOrDir.packRegistry ?? defaultPackRegistry();
        } else {
            this.#packs = defaultPackRegistry();
        }

        // Load all bundled workflow definitions registered in Domain Packs.
        for (const definition of this.#packs.allWorkflowDefinitions()) {
            this.#add(definition, true);
        }

        // Optional additional definitions directory (for tests or external bundles).
        if (dir && existsSync(dir)) {
            for (const file of readdirSync(dir)
                .filter((name) => name.endsWith('.json'))
                .sort()) {
                const definition = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
                this.#add(definition, true);
            }
        }
    }

    get packs() {
        return this.#packs;
    }

    syncFromPacks() {
        for (const definition of this.#packs.allWorkflowDefinitions()) {
            const key = `${definition.id}@${definition.version}`;
            if (!this.#items.has(key)) {
                this.#add(definition, true);
            }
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
        const release = loadRelease(definition, this.#packs);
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

    governanceFor(id, version = null) {
        const definition =
            version != null ? this.#items.get(`${id}@${version}`) : null;
        const base = this.#packs.governanceForWorkflow(id, version);
        if (definition?.governance) {
            return { ...base, ...definition.governance };
        }
        return base;
    }

    packFor(workflowId) {
        return this.#packs.packForWorkflow(workflowId);
    }

    latestVersion(id) {
        const versions = [...this.#items.values()]
            .filter((definition) => definition.id === id)
            .map((definition) => definition.version);
        if (!versions.length)
            throw Object.assign(new Error(`workflow ${id} not found`), { code: 'NOT_FOUND' });
        return Math.max(...versions);
    }

    listCurrent({ packId = null } = {}) {
        const current = new Map();
        for (const definition of this.#items.values()) {
            if (packId && definition.pack_id && definition.pack_id !== packId) continue;
            if (packId && !definition.pack_id) {
                const owner = this.#packs.packForWorkflow(definition.id);
                if (owner && owner.id !== packId) continue;
            }
            const previous = current.get(definition.id);
            if (!previous || definition.version > previous.version)
                current.set(definition.id, definition);
        }
        return [...current.values()].map((definition) => this.#describe(definition));
    }

    #describe(definition) {
        const release = this.release(definition.id, definition.version);
        const pack = this.#packs.packForWorkflow(definition.id);
        const governance = this.governanceFor(definition.id, definition.version);
        return structuredClone({
            ...definition,
            pack_id: definition.pack_id ?? pack?.id ?? null,
            governance,
            ...(release
                ? {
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
                : {}),
        });
    }

    list({ packId = null } = {}) {
        return [...this.#items.values()]
            .filter((d) => !packId || (d.pack_id ?? this.#packs.packForWorkflow(d.id)?.id) === packId)
            .map((definition) => this.#describe(definition));
    }
}
