import React, { useEffect, useRef, useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Field, PrimInput, PrimButton } from './components.jsx';
import { KIND_META } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';

function CreateWorkItem() {
    const { creating } = useWorkspace();
    return creating ? <WorkItemForm /> : null;
}

function WorkItemForm() {
    const {
        setCreating,
        busy,
        setBusy,
        say,
        allWfs,
        packs,
        activePack,
        executors,
        verifiers,
        openWorkItem,
        refresh,
    } = useWorkspace();
    const { api, createPortal } = useHost();
    const { bi, t, kindLabel } = useLanguage();
    const title = bi('新建工单', 'New work item');
    const [packId, setPack] = useState(() =>
        activePack !== 'all'
            ? activePack
            : (packs.find((pack) => pack.id === 'generic')?.id ?? packs[0]?.id ?? 'generic'),
    );
    const [kind, setKind] = useState('bug');
    const [start, setStart] = useState(true);
    const [workflowId, setWorkflow] = useState('');
    const [verifierId, setVerifier] = useState('');
    const [error, setError] = useState('');
    const ref = useRef(null);
    const pack = packs.find((row) => row.id === packId);
    const workflows = allWfs.filter(
        (flow) =>
            (!flow.pack_id || flow.pack_id === packId) &&
            (!flow.input_kinds?.length || flow.input_kinds.includes(kind)),
    );
    const chosen =
        workflows.find((flow) => `${flow.id}@${flow.version}` === workflowId) ?? workflows[0];
    const canStart = Boolean(chosen);
    const verifier = verifierId || pack?.default_verifier_profile || verifiers[0]?.id || 'node-npm';
    const submitting = busy === 'create';

    useEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) dialog.showModal();
    }, []);

    const submit = async (event) => {
        event.preventDefault();
        if (busy != null) return;
        const fields = new FormData(event.currentTarget);
        const tokens = Number(fields.get('max_tokens') || 0);
        const cost = Number(fields.get('max_cost_usd') || 0);
        const repo = String(fields.get('repo_url') || '').trim();
        const branch = String(fields.get('base_branch') || '').trim();
        const body = {
            title: fields.get('title'),
            kind,
            priority: fields.get('priority'),
            pack_id: packId,
            description: fields.get('description'),
            workspace_path: fields.get('workspace_path') || null,
            repo_config: {
                ...(repo ? { repo } : {}),
                ...(branch ? { base_branch: branch } : {}),
                verifier_profile: verifier,
            },
            executor: fields.get('executor') || 'dsh',
            verifier_profile: verifier,
            budget:
                tokens > 0 || cost > 0
                    ? {
                          ...(tokens > 0 ? { max_tokens: tokens } : {}),
                          ...(cost > 0 ? { max_cost_usd: cost } : {}),
                      }
                    : undefined,
            created_by: 'dsh-panel',
            ...(start && chosen
                ? { start_workflow: chosen.id, workflow_version: chosen.version }
                : {}),
        };

        setBusy('create');
        setError('');
        try {
            const out = await api('work-items', { body });
            setCreating(false);
            const id = out.work_item?.id ?? out.id;
            if (id) await openWorkItem(id);
            await refresh({ afterWrite: true });
            say(bi('工单已创建', 'Work item created'));
        } catch (err) {
            setError(String(err.message ?? err));
        } finally {
            setBusy(null);
        }
    };

    const dialog = (
        <dialog
            ref={ref}
            className="laep-create-dialog"
            aria-label={title}
            onClick={(event) => {
                if (event.target === ref.current && !submitting) setCreating(false);
            }}
            onCancel={(event) => {
                event.preventDefault();
                if (!submitting) setCreating(false);
            }}
        >
            <form className="laep-create-form" onSubmit={submit}>
                <div className="laep-create-head">
                    <h2>{title}</h2>
                    <button
                        type="button"
                        className="laep-create-close"
                        aria-label={t('cancel')}
                        disabled={submitting}
                        onClick={() => setCreating(false)}
                    >
                        ×
                    </button>
                </div>
                <div className="laep-create-body">
                    <Field label={bi('标题', 'Title')}>
                        <PrimInput
                            name="title"
                            autoFocus
                            required
                            placeholder={bi('简述要解决的问题', 'Summarize the issue')}
                        />
                    </Field>
                    <div className="laep-create-fields">
                        <Field label={bi('领域', 'Domain')}>
                            <select
                                className="laep-select"
                                name="pack_id"
                                value={packId}
                                onChange={(event) => {
                                    setPack(event.target.value);
                                    setVerifier('');
                                }}
                            >
                                {packs.map((row) => (
                                    <option key={row.id} value={row.id}>
                                        {row.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label={t('kind')}>
                            <select
                                className="laep-select"
                                name="kind"
                                value={kind}
                                onChange={(event) => setKind(event.target.value)}
                            >
                                {Object.keys(KIND_META).map((key) => (
                                    <option key={key} value={key}>
                                        {kindLabel(key)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label={t('priority')}>
                            <select className="laep-select" name="priority" defaultValue="P2">
                                {['P0', 'P1', 'P2', 'P3'].map((id) => (
                                    <option key={id}>{id}</option>
                                ))}
                            </select>
                        </Field>
                    </div>
                    <Field label={bi('问题描述与验收标准', 'Description & acceptance criteria')}>
                        <textarea
                            className="laep-select"
                            name="description"
                            rows={3}
                            placeholder={bi(
                                '补充背景、复现步骤或预期结果',
                                'Add context, reproduction steps, or expected behavior',
                            )}
                        />
                    </Field>
                    <label className="laep-create-start">
                        <input
                            type="checkbox"
                            checked={start && canStart}
                            disabled={!canStart}
                            onChange={(event) => setStart(event.target.checked)}
                        />
                        {bi('创建后启动工作流', 'Start a workflow after creating')}
                    </label>
                    {start && chosen && (
                        <Field label={bi('工作流', 'Workflow')}>
                            <select
                                className="laep-select"
                                name="workflow_id"
                                value={`${chosen.id}@${chosen.version}`}
                                onChange={(event) => setWorkflow(event.target.value)}
                            >
                                {workflows.map((flow) => (
                                    <option
                                        key={`${flow.id}@${flow.version}`}
                                        value={`${flow.id}@${flow.version}`}
                                    >
                                        {flow.name} (v{flow.version})
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                    {!canStart && (
                        <div className="laep-muted">
                            {bi(
                                '此类型暂无可用工作流，可以先登记工单。',
                                'You can save this item now. No workflow is available for this type.',
                            )}
                        </div>
                    )}
                    <details className="laep-disclosure laep-create-advanced">
                        <summary>{bi('高级运行设置', 'Advanced run settings')}</summary>
                        <div className="laep-create-fields" style={{ marginTop: 10 }}>
                            <Field
                                label={bi('Git 仓库或项目路径', 'Git repository or project path')}
                            >
                                <PrimInput
                                    name="repo_url"
                                    placeholder={
                                        pack?.default_repo_config?.upstreamRepo ||
                                        'org/service-repo'
                                    }
                                />
                            </Field>
                            <Field label={bi('基线分支', 'Base branch')}>
                                <PrimInput
                                    key={packId}
                                    name="base_branch"
                                    defaultValue={pack?.default_repo_config?.defaultBranch || 'main'}
                                />
                            </Field>
                        </div>
                        <Field label={bi('隔离工作区路径', 'Isolated workspace path')}>
                            <PrimInput
                                name="workspace_path"
                                placeholder="/worktrees/repo/ai-fix-123"
                            />
                        </Field>
                        <div className="laep-create-fields">
                            <Field label={bi('执行器', 'Executor')}>
                                <select className="laep-select" name="executor" defaultValue="dsh">
                                    {(executors.length
                                        ? executors
                                        : [{ id: 'dsh', name: 'DeepSeek DSH' }]
                                    ).map((row) => (
                                        <option key={row.id} value={row.id}>
                                            {row.name ?? row.id}{' '}
                                            {row.status && `(${row.status})`}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label={bi('验证配置', 'Verification profile')}>
                                <select
                                    className="laep-select"
                                    name="verifier_profile"
                                    value={verifier}
                                    onChange={(event) => setVerifier(event.target.value)}
                                >
                                    {verifiers.map((row) => (
                                        <option key={row.id} value={row.id}>
                                            {row.name ?? row.id}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>
                        <div className="laep-create-fields">
                            <Field label={bi('Token 预算上限', 'Token limit')}>
                                <PrimInput name="max_tokens" type="number" min={0} />
                            </Field>
                            <Field label={bi('费用上限 USD', 'Cost limit USD')}>
                                <PrimInput name="max_cost_usd" type="number" min={0} step="0.1" />
                            </Field>
                        </div>
                    </details>
                    {error && (
                        <div className="laep-create-error" role="alert">
                            {bi('创建失败', 'Could not create the work item')} · {error}
                        </div>
                    )}
                </div>
                <div className="laep-create-actions">
                    <PrimButton disabled={submitting} onClick={() => setCreating(false)}>
                        {t('cancel')}
                    </PrimButton>
                    <PrimButton
                        variant="primary"
                        busy={submitting}
                        disabled={busy != null}
                        type="submit"
                    >
                        {start && chosen
                            ? bi('创建并启动', 'Create and start')
                            : bi('创建工单', 'Create work item')}
                    </PrimButton>
                </div>
            </form>
        </dialog>
    );
    return createPortal ? createPortal(dialog, document.body) : dialog;
}

export { CreateWorkItem };
