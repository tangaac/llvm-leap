import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Field, PrimInput, PrimButton } from './components.jsx';
import { inputStyle, T, R, KIND_META } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';

function CreateWorkItem() {
    const { creating, setBusy, setCreating, refresh, say, wfs, busy } = useWorkspace();
    const { api, createPortal } = useHost();
    const { bi, t, kindLabel } = useLanguage();
    if (!creating) return null;

    const submit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const body = {
            title: f.get('title'),
            kind: f.get('kind'),
            priority: f.get('priority'),
            description: f.get('description'),
            workspace_path: f.get('workspace_path') || null,
            created_by: 'dsh-panel',
        };
        if (f.get('start')) body.start_workflow = f.get('workflow_id');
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
                    width: 'min(480px, 92vw)',
                    color: T.fg,
                }}
            >
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>
                    {bi('新建工程工单', 'New work item')}
                </div>
                <Field label={bi('标题', 'Title')}>
                    <PrimInput
                        name="title"
                        required
                        placeholder={bi(
                            '例如：LoongArch 某指令选择错误',
                            'Example: incorrect instruction selection for a LoongArch opcode',
                        )}
                    />
                </Field>
                <div style={{ display: 'flex', gap: 8 }}>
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
                        rows={4}
                        style={inputStyle}
                        placeholder={bi(
                            '问题背景、复现步骤、预期行为',
                            'Context, reproduction steps and expected behavior',
                        )}
                    />
                </Field>
                <Field
                    label={bi(
                        '隔离 workspace 路径（实施任务必填，不能是主 checkout；留空则实施转人工）',
                        'Isolated workspace path (required for implementation; never use the primary checkout; empty means manual handoff)',
                    )}
                >
                    <PrimInput name="workspace_path" placeholder="/worktrees/llvm/ai-fix-123" />
                </Field>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                    <Field label={bi('工作流', 'Workflow')}>
                        <select name="workflow_id" style={inputStyle}>
                            {wfs.map((w) => (
                                <option key={w.id} value={w.id}>
                                    {`${w.name} · v${w.version}`}
                                </option>
                            ))}
                        </select>
                    </Field>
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
