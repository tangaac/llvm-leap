import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILTIN_VERIFIER_PROFILES } from '../../runtime/verifier.js';

const here = path.dirname(fileURLToPath(import.meta.url));

function loadJson(relativePath) {
    return JSON.parse(readFileSync(path.join(here, relativePath), 'utf8'));
}

function loadWorkflows() {
    const dir = path.join(here, 'definitions');
    return readdirSync(dir)
        .filter((name) => name.endsWith('.json'))
        .sort()
        .map((file) => loadJson(path.join('definitions', file)));
}

export const genericPack = {
    id: 'generic',
    name: 'Generic Repository',
    version: '1.0.0',
    description:
        'General-purpose AI software engineering domain pack for any Git repository (Node.js, Rust, Go, CMake) with Subagents, VerifierProfile, TaskTrackerTool, and Skills.',
    workflows: loadWorkflows(),
    releases: {},
    roles: loadJson('roles.json'),
    verifierProfiles: {
        'node-npm': BUILTIN_VERIFIER_PROFILES['node-npm'],
        cargo: BUILTIN_VERIFIER_PROFILES.cargo,
        go: BUILTIN_VERIFIER_PROFILES.go,
        cmake: BUILTIN_VERIFIER_PROFILES.cmake,
    },
    defaultVerifierProfile: 'node-npm',
    governance: {
        require_verified_operator: true,
        require_verified_run_check: true,
        require_patchset_approval: true,
        enforce_runner_completion: true,
        default_check_type: 'verification',
        implementation_gate_versions: [1],
        requires_patch_task_types: ['verification', 'independent_review', 'delivery'],
    },
    defaultRepoConfig: {
        upstreamRepo: '',
        defaultBranch: 'main',
        verifierProfile: 'node-npm',
    },
    knowledgeCategories: ['general', 'architecture', 'testing', 'security', 'ci', 'performance'],
};

export default genericPack;
