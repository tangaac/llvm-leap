import { assert } from '../domain/model.js';
import { llvmPack } from './llvm/index.js';
import { genericPack } from './generic/index.js';

export const DEFAULT_GOVERNANCE = Object.freeze({
    require_verified_operator: false,
    require_verified_run_check: false,
    require_patchset_approval: false,
    enforce_runner_completion: false,
    default_check_type: 'verification',
    implementation_gate_versions: [],
    requires_patch_task_types: ['verification', 'independent_review', 'delivery'],
});

export function validatePack(pack) {
    assert(pack && typeof pack === 'object', 'domain pack must be an object');
    assert(
        typeof pack.id === 'string' && /^[a-z0-9][a-z0-9._-]*$/.test(pack.id),
        `invalid domain pack id: ${pack?.id}`,
    );
    assert(typeof pack.name === 'string' && pack.name.trim(), `pack ${pack.id} requires a name`);
    assert(Array.isArray(pack.workflows), `pack ${pack.id} workflows must be an array`);
    assert(Array.isArray(pack.roles ?? []), `pack ${pack.id} roles must be an array`);
    return pack;
}

export class PackRegistry {
    #packs = new Map();
    #workflowToPack = new Map();
    #releases = new Map();
    #verifierProfiles = new Map();

    constructor(initialPacks = []) {
        for (const pack of initialPacks) this.register(pack);
    }

    register(pack) {
        validatePack(pack);
        this.#packs.set(pack.id, pack);
        for (const wf of pack.workflows ?? []) {
            this.#workflowToPack.set(wf.id, pack.id);
        }
        for (const [releaseId, entry] of Object.entries(pack.releases ?? {})) {
            this.#releases.set(releaseId, {
                id: releaseId,
                pack_id: pack.id,
                ...entry,
            });
        }
        for (const [profileId, profile] of Object.entries(pack.verifierProfiles ?? {})) {
            this.#verifierProfiles.set(profileId, {
                id: profileId,
                pack_id: pack.id,
                ...profile,
            });
        }
        return pack;
    }

    get(packId) {
        return this.#packs.get(packId) ?? null;
    }

    list() {
        return [...this.#packs.values()].map((pack) => this.#summary(pack));
    }

    #summary(pack) {
        const workflowIds = [...new Set((pack.workflows ?? []).map((w) => w.id))];
        return {
            id: pack.id,
            name: pack.name,
            version: pack.version ?? '1.0.0',
            description: pack.description ?? '',
            workflows: workflowIds,
            releases: Object.keys(pack.releases ?? {}),
            roles: (pack.roles ?? []).map((r) => ({ ...r, pack_id: pack.id })),
            verifier_profiles: Object.values(pack.verifierProfiles ?? {}).map(
                ({ verifyPatch: _fn, ...rest }) => rest,
            ),
            default_verifier_profile: pack.defaultVerifierProfile ?? null,
            governance: { ...DEFAULT_GOVERNANCE, ...(pack.governance ?? {}) },
            default_repo_config: pack.defaultRepoConfig ?? {},
            knowledge_categories: pack.knowledgeCategories ?? ['general'],
        };
    }

    packForWorkflow(workflowId) {
        const packId = this.#workflowToPack.get(workflowId);
        return packId ? this.#packs.get(packId) ?? null : null;
    }

    governanceForWorkflow(workflowId, version = null) {
        const pack = this.packForWorkflow(workflowId);
        if (!pack) return { ...DEFAULT_GOVERNANCE };
        const base = { ...DEFAULT_GOVERNANCE, ...(pack.governance ?? {}) };
        const override = pack.governance?.workflow_overrides?.[workflowId] ?? null;
        const merged = override ? { ...base, ...override } : base;
        delete merged.workflow_overrides;
        const hasImplGate =
            Array.isArray(merged.implementation_gate_versions) &&
            version != null &&
            merged.implementation_gate_versions.includes(Number(version));
        return {
            ...merged,
            pack_id: pack.id,
            implementation_includes_verification_gate: hasImplGate,
        };
    }

    releaseEntry(releaseId) {
        return this.#releases.get(releaseId) ?? null;
    }

    listReleaseEntries() {
        return [...this.#releases.values()];
    }

    allWorkflowDefinitions() {
        const out = [];
        for (const pack of this.#packs.values()) {
            for (const wf of pack.workflows ?? []) {
                out.push({
                    ...structuredClone(wf),
                    pack_id: wf.pack_id ?? pack.id,
                });
            }
        }
        return out;
    }

    rolesForPack(packId = null) {
        if (packId) {
            const pack = this.#packs.get(packId);
            return pack ? (pack.roles ?? []).map((r) => ({ ...r, pack_id: pack.id })) : [];
        }
        const byId = new Map();
        for (const pack of this.#packs.values()) {
            for (const role of pack.roles ?? []) {
                if (!byId.has(role.id)) {
                    byId.set(role.id, { ...role, pack_id: pack.id });
                }
            }
        }
        return [...byId.values()];
    }

    verifierProfile(profileId) {
        return this.#verifierProfiles.get(profileId) ?? null;
    }

    listVerifierProfiles(packId = null) {
        return [...this.#verifierProfiles.values()]
            .filter((p) => !packId || p.pack_id === packId)
            .map(({ verifyPatch: _fn, ...rest }) => rest);
    }
}

let DEFAULT_PACK_REGISTRY = null;

export function defaultPackRegistry() {
    if (!DEFAULT_PACK_REGISTRY) {
        DEFAULT_PACK_REGISTRY = new PackRegistry([genericPack, llvmPack]);
    }
    return DEFAULT_PACK_REGISTRY;
}

export function registerBuiltinPack(pack) {
    return defaultPackRegistry().register(pack);
}
