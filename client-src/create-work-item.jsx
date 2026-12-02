import React, { useEffect, useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Field, PrimInput, PrimButton } from './components.jsx';
import { inputStyle, T, R, KIND_META } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';

function CreateWorkItem() {
    const {
        creating,
        setBusy,
        setCreating,
        refresh,
        say,
        allWfs,
        packs,
        activePack,
        executors,
        verifiers,
        busy,
    } = useWorkspace();
    const { api, createPortal } = useHost();
    const { bi, t, kindLabel } = useLanguage();

    const defaultPack =
        activePack !== 'all'
            ? activePack
            : (packs.find((p) => p.id === 'generic')?.id ?? packs[0]?.id ?? 'generic');
    const [selectedPack, setSelectedPack] = useState(defaultPack);
    const [selectedWorkflow, setSelectedWorkflow] = useState('');
    const [selectedVerifier, setSelectedVerifier] = useState('');

    useEffect(() => {
        if (creating) {
            setSelectedPack(defaultPack);
        }
    }, [creating, defaultPack]);

    const packWorkflows = allWfs.filter((w) => (w.pack_id ?? 'generic') === selectedPack);
    const visibleWorkflows = packWorkflows.length ? packWorkflows : allWfs;
    const activeWorkflowId = visibleWorkflows.some((w) => w.id === selectedWorkflow)
        ? selectedWorkflow
        : (visibleWorkflows[0]?.id ?? '');

    const currentPackObj = packs.find((p) => p.id === selectedPack);
    const defaultVerifierForPack =
        currentPackObj?.default_verifier_profile ?? verifiers[0]?.id ?? 'node-npm';

    useEffect(() => {
        setSelectedVerifier(defaultVerifierForPack);
    }, [selectedPack, defaultVerifierForPack]);

    if (!creating) return null;

    const submit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const maxTokens = Number(f.get('max_tokens') || 0);
        const maxCostUsd = Number(f.get('max_cost_usd') || 0);
        const repoUrl = String(f.get('repo_url') ?? '').trim();
        const baseBranch = String(f.get('base_branch') ?? '').trim();
        const body = {
            title: f.get('title'),
            kind: f.get('kind'),
            priority: f.get('priority'),
            pack_id: selectedPack,
            description: f.get('description'),
            workspace_path: f.get('workspace_path') || null,
            repo_config: {
                ...(repoUrl ? { repo: repoUrl } : {}),
                ...(baseBranch ? { base_branch: baseBranch } : {}),
                verifier_profile: selectedVerifier || defaultVerifierForPack,
            },
            executor: f.get('executor') || 'dsh',
            verifier_profile: selectedVerifier || defaultVerifierForPack,
            budget:
                maxTokens > 0 || maxCostUsd > 0
                    ? {
                          ...(maxTokens > 0 ? { max_tokens: maxTokens } : {}),
                          ...(maxCostUsd > 0 ? { max_cost_usd: maxCostUsd } : {}),
                      }
                    : undefined,
            created_by: 'dsh-panel',
        };
        if (f.get('start') && activeWorkflowId) {
            body.start_workflow = activeWorkflowId;
        }
        setBusy('create');
        try {
            await api('work-items', { body });
            setCreating(false);
            await refresh({ afterWrite: true });
            say(bi('工单已创建', 'Work item created'));
        } catch (err) {
            say(bi('创建失败：', 'Creation failed: ') + String(err.message ?? err));
        } finally {
            setBusy(null);
        }
    };

    const dialog = (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 50,
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget) setCreating(false);
            }}
        >
            <form
                onSubmit={submit}
                style={{
                    background: 'var(--dsw-alias-bg-layer-2, #1a2029)',
                    border: `1px solid ${T.border}`,
                    borderRadius: R.modal,
                    padding: 20,
                    width: 'min(560px, 94vw)',
                    maxHeight: '90vh',
                    overflowY: 'auto',
                    color: T.fg,
                }}
            >
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>
                    {bi('新建工程工单', 'New engineering work item')}
                </div>
                <Field label={bi('标题', 'Title')}>
                    <PrimInput
                        name="title"
                        required
                        placeholder={bi(
                            '例如：修复缓存失效导致的并发竞态问题',
                            'Example: Fix race condition on cache invalidation',
                        )}
                    />
                </Field>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                    <Field label={bi('领域包', 'Domain Pack')}>
                        <select
                            name="pack_id"
                            value={selectedPack}
                            onChange={(e) => setSelectedPack(e.target.value)}
                            style={inputStyle}
                        >
                            {packs.map((pack) => (
                                <option key={pack.id} value={pack.id}>
                                    {`${pack.name} (${pack.id})`}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label={t('kind')}>
                        <select name="kind" style={inputStyle}>
                            {Object.keys(KIND_META).map((key) => (
                                <option key={key} value={key}>
                                    {kindLabel(key)}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label={t('priority')}>
                        <select name="priority" style={inputStyle} defaultValue="P2">
                            {['P0', 'P1', 'P2', 'P3'].map((p) => (
                                <option key={p} value={p}>
                                    {p}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>
                <Field label={bi('描述 / 验收标准', 'Description / acceptance criteria')}>
                    <textarea
                        name="description"
                        rows={3}
                        style={inputStyle}
                        placeholder={bi(
                            '问题背景、复现步骤、预期行为与验证要求',
                            'Context, reproduction steps, expected behavior and verification criteria',
                        )}
                    />
                </Field>
                <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 8 }}>
                    <Field label={bi('Git 仓库 / 项目路径（可选）', 'Git repository / project (optional)')}>
                        <PrimInput
                            name="repo_url"
                            placeholder={
                                currentPackObj?.default_repo_config?.upstreamRepo ||
                                'org/service-repo'
                            }
                        />
                    </Field>
                    <Field label={bi('基线分支', 'Base branch')}>
                        <PrimInput
                            name="base_branch"
                            defaultValue={
                                currentPackObj?.default_repo_config?.defaultBranch || 'main'
                            }
                            placeholder="main"
                        />
                    </Field>
                </div>
                <Field
                    label={bi(
                        '隔离 workspace 路径（实施任务必填，不能是主 checkout；留空则按需分配或转人工）',
                        'Isolated workspace path (required for implementation; never use primary checkout)',
                    )}
                >
                    <PrimInput name="workspace_path" placeholder="/worktrees/repo/ai-fix-123" />
                </Field>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <Field label={bi('执行器 (Executor)', 'Executor')}>
                        <select name="executor" style={inputStyle} defaultValue="dsh">
                            {(executors.length
                                ? executors
                                : [{ id: 'dsh', name: 'DeepSeek DSH', status: 'active' }]
                            ).map((ex) => (
                                <option key={ex.id} value={ex.id}>
                                    {`${ex.name ?? ex.id} (${ex.status ?? 'active'})`}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label={bi('验证配置 (VerifierProfile)', 'VerifierProfile')}>
                        <select
                            name="verifier_profile"
                            value={selectedVerifier}
                            onChange={(e) => setSelectedVerifier(e.target.value)}
                            style={inputStyle}
                        >
                            {verifiers.map((v) => (
                                <option key={v.id} value={v.id}>
                                    {`${v.name ?? v.id} (${v.id})`}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <Field label={bi('Token 预算上限（可选）', 'Max tokens budget (optional)')}>
                        <PrimInput
                            name="max_tokens"
                            type="number"
                            min={0}
                            placeholder="200000"
                        />
                    </Field>
                    <Field label={bi('费用上限 USD（可选）', 'Max cost USD (optional)')}>
                        <PrimInput
                            name="max_cost_usd"
                            type="number"
                            step="0.1"
                            min={0}
                            placeholder="5.0"
                        />
                    </Field>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 220px' }}>
                        <Field label={bi('工作流', 'Workflow')}>
                            <select
                                name="workflow_id"
                                value={activeWorkflowId}
                                onChange={(e) => setSelectedWorkflow(e.target.value)}
                                style={inputStyle}
                            >
                                {visibleWorkflows.map((w) => (
                                    <option key={`${w.id}@${w.version}`} value={w.id}>
                                        {`${w.name} · ${w.id}@v${w.version}`}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    </div>
                    <label
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 12,
                            color: T.fg2,
                            padding: '0 0 8px',
                        }}
                    >
                        <input type="checkbox" name="start" defaultChecked />
                        {bi('创建后立即启动', 'Start immediately after creation')}
                    </label>
                </div>
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: 8,
                        marginTop: 14,
                    }}
                >
                    <PrimButton onClick={() => setCreating(false)} type="button">
                        {t('cancel')}
                    </PrimButton>
                    <PrimButton variant="primary" busy={busy === 'create'} type="submit">
                        {bi('创建工单', 'Create work item')}
                    </PrimButton>
                </div>
            </form>
        </div>
    );
    return createPortal ? createPortal(dialog, document.body) : dialog;
}

export { CreateWorkItem };
