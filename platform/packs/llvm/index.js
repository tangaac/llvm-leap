import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as issueFixV4Contract from './releases/llvm.issue-fix.v4/contract.js';
import * as issueFixV4Policy from './releases/llvm.issue-fix.v4/dsh-policy.js';
import { verifyLlvmPatch } from './verifier.js';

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

export const llvmPack = {
    id: 'llvm',
    name: 'LLVM / LoongArch',
    version: '1.0.0',
    description:
        'Domain pack for upstream LLVM / LoongArch compiler engineering: fixed-role issue-fix DAGs, CMake/Ninja/lit verification gates, and internal GitLab MR delivery.',
    workflows: loadWorkflows(),
    releases: {
        // 破坏性更新（2026-12-03）：llvm.issue-fix v2/v3 已删除，唯一固定角色
        // 发布是 v4（实现角色自带构建/测试 gate，ADR-004）。存量 v2/v3 Run 钉的
        // 契约不再可用，推进时按设计报 CONFLICT。
        'llvm.issue-fix.v4': {
            id: 'llvm.issue-fix.v4',
            workflow_id: 'llvm.issue-fix',
            workflow_version: 4,
            rootUrl: new URL('./releases/llvm.issue-fix.v4/', import.meta.url),
            contract: issueFixV4Contract,
            policy: issueFixV4Policy,
            buildCapable: true,
        },
    },
    roles: loadJson('roles.json'),
    verifierProfiles: {
        'llvm-loongarch-lit': {
            id: 'llvm-loongarch-lit',
            pack_id: 'llvm',
            name: 'LLVM LoongArch CMake + Ninja + lit',
            description: 'Configure LLVM with Ninja for LoongArch assertions build and run target lit checks.',
            check_type: 'llvm-test',
            steps: [
                { name: 'configure', command: 'cmake', args: ['-S', 'llvm', '-B', 'build', '-G', 'Ninja', '-DCMAKE_BUILD_TYPE=Release', '-DLLVM_ENABLE_ASSERTIONS=ON', '-DLLVM_TARGETS_TO_BUILD=LoongArch'] },
                { name: 'build', command: 'ninja', args: ['-C', 'build'] },
                { name: 'test', command: 'ninja', args: ['-C', 'build', 'check-llvm-codegen-loongarch'] },
                { name: 'gate', command: 'ninja', args: ['-C', 'build', 'check-llvm-codegen-loongarch'] },
            ],
            verifyPatch: verifyLlvmPatch,
        },
    },
    defaultVerifierProfile: 'llvm-loongarch-lit',
    governance: {
        require_verified_operator: true,
        require_verified_run_check: true,
        require_patchset_approval: true,
        enforce_runner_completion: true,
        default_check_type: 'llvm-test',
        implementation_gate_versions: [4],
        requires_patch_task_types: ['verification', 'independent_review', 'delivery'],
        workflow_overrides: {
            'llvm.patch-review': {
                require_verified_operator: false,
                require_verified_run_check: false,
                require_patchset_approval: false,
                enforce_runner_completion: false,
            },
        },
    },
    defaultRepoConfig: {
        upstreamRepo: 'llvm/llvm-project',
        defaultBranch: 'main',
        litTarget: 'check-llvm-codegen-loongarch',
        subdir: 'llvm',
    },
    knowledgeCategories: ['llvm', 'loongarch', 'codegen', 'build', 'testing', 'general'],
};

export default llvmPack;
