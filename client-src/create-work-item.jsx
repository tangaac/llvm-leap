import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Field, PrimInput, PrimButton } from './components.jsx';
import { inputStyle, T, R, KIND_LABEL } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';

function CreateWorkItem() {
    const { creating, setBusy, setCreating, refresh, say, wfs, busy } = useWorkspace();
    const { api, createPortal } = useHost();
    const { text } = useLanguage();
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
        if (f.get('start')) {
            body.start_workflow = f.get('workflow_id');
        }
        setBusy('create');
        try {
            await api('work-items', { body });
            setCreating(false);
            await refresh({ afterWrite: true });
            say('工单已创建');
        } catch (err) {
            say('创建失败：' + String(err.message ?? err));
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
                    {text('新建工程工单')}
                </div>
                <Field label="标题">
                    <PrimInput name="title" required placeholder="例如：LoongArch 某指令选择错误" />
                </Field>
                <div style={{ display: 'flex', gap: 8 }}>
                    <Field label="类型">
                        <select name="kind" style={inputStyle}>
                            {Object.entries(KIND_LABEL).map(([v, l]) => (
                                <option key={v} value={v}>
                                    {text(l)}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="优先级">
                        <select name="priority" style={inputStyle} defaultValue="P2">
                            {['P0', 'P1', 'P2', 'P3'].map((p) => (
                                <option key={p}>{text(p)}</option>
                            ))}
                        </select>
                    </Field>
                </div>
                <Field label="描述 / 验收标准">
                    <textarea
                        name="description"
                        rows={4}
                        style={inputStyle}
                        placeholder="问题背景、复现步骤、预期行为"
                    />
                </Field>
                <Field label="隔离 workspace 路径（实施任务必填，不能是主 checkout；留空则实施转人工）">
                    <PrimInput name="workspace_path" placeholder="/worktrees/llvm/ai-fix-123" />
                </Field>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                    <Field label="工作流">
                        <select name="workflow_id" style={inputStyle}>
                            {wfs.map((w2) => (
                                <option key={w2.id} value={w2.id}>
                                    {text(w2.name + ' · v' + w2.version)}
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
                        {text('创建后立即启动')}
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
                        {text('取消')}
                    </PrimButton>
                    <PrimButton variant="primary" busy={busy === 'create'} type="submit">
                        {text('创建工单')}
                    </PrimButton>
                </div>
            </form>
        </div>
    );
    return createPortal ? createPortal(dialog, document.body) : dialog;
}
export { CreateWorkItem };
