import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { validateDefinition } from '../domain/workflow.js';
import { canonicalJson } from '../domain/canonical-json.js';
import { defaultPackRegistry } from '../packs/registry.js';

export class WorkflowRegistry {
    #items = new Map();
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
            this.#add(definition);
        }

        // Optional additional definitions directory (for tests or external bundles).
        if (dir && existsSync(dir)) {
            for (const file of readdirSync(dir)
                .filter((name) => name.endsWith('.json'))
                .sort()) {
                const definition = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
                this.#add(definition);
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
                this.#add(definition);
            }
        }
    }

    #add(definition) {
        validateDefinition(definition);
        definition = structuredClone(definition);
        const key = `${definition.id}@${definition.version}`;
        const existing = this.#items.get(key);
        if (Object.hasOwn(definition, 'release'))
            throw Object.assign(new Error('Use task agent profiles instead of a workflow release'), { code: 'CONFLICT' });
        for (const task of definition.tasks) {
            if (task.instructions != null && (typeof task.instructions !== 'string' || task.instructions.length > 16000))
                throw Object.assign(new Error(`Invalid instructions for task ${task.id}`), { code: 'VALIDATION_ERROR' });

            const profile = task.agent_profile && this.#packs.agentProfile(task.agent_profile);
            if (task.agent_profile != null && (!profile || profile.task_type !== task.type
                || (task.role != null && profile.role !== task.role)
                || (task.tool_policy != null && profile.policy !== task.tool_policy))) {
                throw Object.assign(new Error(`Invalid agent profile for task ${task.id}: ${task.agent_profile}`),
                    { code: 'VALIDATION_ERROR' });
            }
            if (profile) {
                task.role ??= profile.role;
                task.tool_policy ??= profile.policy;
            }
        }
        if (existing) {
            if (canonicalJson(existing) === canonicalJson(definition))
                return structuredClone(existing);
            throw Object.assign(new Error(`workflow ${key} is immutable; create a new version`), {
                code: 'CONFLICT',
            });
        }
        this.#items.set(key, definition);
        return structuredClone(definition);
    }

    register(definition) {
        return this.#add(definition);
    }

    get(id, version) {
        const definition = this.#items.get(`${id}@${version}`);
        if (!definition)
            throw Object.assign(new Error(`workflow ${id}@${version} not found`), {
                code: 'NOT_FOUND',
            });
        return structuredClone(definition);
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
        const pack = this.#packs.packForWorkflow(definition.id);
        const governance = this.governanceFor(definition.id, definition.version);
        return structuredClone({
            ...definition,
            pack_id: definition.pack_id ?? pack?.id ?? null,
            governance,
        });
    }

    list({ packId = null } = {}) {
        return [...this.#items.values()]
            .filter((d) => !packId || (d.pack_id ?? this.#packs.packForWorkflow(d.id)?.id) === packId)
            .map((definition) => this.#describe(definition));
    }
}
