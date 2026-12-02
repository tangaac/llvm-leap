import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { T, PAD, R, FS, mono, inputStyle } from './styles.js';
import { useLanguage } from './language.jsx';
import { PrimButton, Card, EmptyState, Evidence } from './components.jsx';
import { useHost } from './host.jsx';

import { AgentCatalog } from './agent-catalog.jsx';
import { WorkflowGraph } from './task-graph.jsx';

function Workflows() {
    const {
        wfs,
        setWorkflowJson,
        setWorkflowEditorOpen,
        workflowEditorOpen,
        workflowJson,
        busy,
        act,
        view,
        setView,
    } = useWorkspace();
    const { text, lang } = useLanguage();
    const { api } = useHost();
    const example = {
        id: 'llvm.custom-workflow',
        version:
            wfs
                .filter((x) => x.id === 'llvm.custom-workflow')
                .reduce((m, x) => Math.max(m, x.version), 0) + 1,
        name: 'Custom Workflow',
        description: '',
        tasks: [
            {
                id: 'triage',
                type: 'analysis',
                title: 'Analyze Issue',
                role: 'llvm_tech_lead',
                depends_on: [],
                acceptance: [],
            },
            {
                id: 'review',
                type: 'human_checkpoint',
                title: 'Maintainer Review',
                role: 'maintainer',
                depends_on: ['triage'],
                acceptance: [],
            },
        ],
    };
    const rows = wfs.map((w) => (
        <div
            key={w.id + '@' + w.version}
            style={{ borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub }}
        >
            <div
                style={{
                    display: 'flex',
                    gap: 8,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                }}
            >
                <b style={{ fontSize: FS.title }}>{text(w.name)}</b>
                <span style={{ ...mono, fontSize: FS.hint, color: T.fg3 }}>
                    {text(w.id + '@v' + w.version)}
                </span>
                <span style={{ flex: 1 }} />
                {!w.published_contract && <PrimButton
                    onClick={() => {
                        setWorkflowJson(JSON.stringify({ ...w, version: w.version + 1 }, null, 2));
                        setWorkflowEditorOpen(true);
                    }}
                >
                    创建下一版本
                </PrimButton>}
            </div>
            <div style={{ fontSize: 11, color: T.fg2, marginTop: 4 }}>{text(w.description)}</div>
            <WorkflowGraph workflow={w} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 7, marginTop: 8 }}>
                {(w.tasks ?? []).map((task) => (
                    <details key={task.id} style={{ border: `1px solid ${T.borderSoft}`, borderRadius: R.inner, padding: '8px 10px' }}>
                        <summary style={{ cursor: 'pointer', fontSize: FS.meta, fontWeight: 600 }}>{text(task.title || task.id)}</summary>
                        <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 6 }}>{text([task.role, task.tool_policy].filter(Boolean).join(' · ') || task.type)}</div>
                        {(task.acceptance ?? []).length ? <ul style={{ fontSize: FS.hint, color: T.fg2, paddingLeft: 18, margin: '6px 0' }}>{task.acceptance.map((criterion, index) => <li key={index}>{text(criterion)}</li>)}</ul> : <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 5 }}>{text(lang === 'zh' ? '未声明验收标准' : 'No acceptance criteria declared')}</div>}
                    </details>
                ))}
            </div>
            {w.published_contract && (
                <Evidence
                    label={lang === 'zh' ? 'Git 发布的执行契约' : 'Git-published execution contract'}
                    value={w.published_contract}
                />
            )}
        </div>
    ));
    const definitions = (
        <Card
            title={lang === 'zh' ? '可用工作流' : 'Available workflows'}
            extra={
                <PrimButton
                    onClick={() => {
                        setWorkflowJson(JSON.stringify(example, null, 2));
                        setWorkflowEditorOpen(true);
                    }}
                >
                    {text(lang === 'zh' ? '新建工作流' : 'New workflow')}
                </PrimButton>
            }
        >
            {rows.length ? (
                rows
            ) : (
                <EmptyState>
                    {text(lang === 'zh' ? '还没有工作流定义。' : 'No workflow definitions yet.')}
                </EmptyState>
            )}
        </Card>
    );
    const definitionEditor = (
        <details
            open={workflowEditorOpen}
            onToggle={(e) => setWorkflowEditorOpen(e.currentTarget.open)}
            style={{
                border: `1px solid ${T.borderSoft}`,
                borderRadius: R.inner,
                background: T.layer1,
                padding: '10px 12px',
            }}
        >
            <summary style={{ cursor: 'pointer', fontSize: FS.title, fontWeight: 600 }}>
                {text(lang === 'zh' ? '编辑工作流定义' : 'Edit workflow definition')}
            </summary>
            <p style={{ fontSize: FS.meta, color: T.fg3, margin: '8px 0' }}>
                {text(
                    lang === 'zh'
                        ? '定义使用 JSON 表达；保存时会校验依赖和版本。创建下一版本会先载入所选定义。'
                        : 'Definitions use JSON. Dependencies and version are validated on publish. Creating a new version loads the selected definition.',
                )}
            </p>
            <textarea
                value={workflowJson}
                onChange={(e) => setWorkflowJson(e.target.value)}
                rows={16}
                aria-label={lang === 'zh' ? 'Workflow JSON 定义' : 'Workflow JSON definition'}
                style={{
                    ...inputStyle,
                    width: '100%',
                    boxSizing: 'border-box',
                    fontFamily: 'ui-monospace,monospace',
                    fontSize: 11,
                }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                <PrimButton
                    variant="primary"
                    disabled={busy != null || !workflowJson}
                    onClick={() =>
                        act('workflow:publish', async () => {
                            const d = JSON.parse(workflowJson);
                            const r = await api('workflows', { body: d });
                            setWorkflowJson('');
                            return { summary: `已发布 ${r.id}@v${r.version}` };
                        })
                    }
                >
                    {text(lang === 'zh' ? '校验并发布' : 'Validate and publish')}
                </PrimButton>
            </div>
        </details>
    );
    const editor = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {text(definitions)}
            {text(definitionEditor)}
        </div>
    );
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
                role="tablist"
                aria-label={lang === 'zh' ? '自动化配置分区' : 'Automation configuration'}
                style={{
                    display: 'flex',
                    gap: 6,
                    flexWrap: 'wrap',
                    borderBottom: `1px solid ${T.borderSoft}`,
                    paddingBottom: 8,
                }}
            >
                {[
                    ['workflows', lang === 'zh' ? '工作流定义' : 'Workflow definitions'],
                    ['team', lang === 'zh' ? 'Agent 与提示词' : 'Agents & prompts'],
                ].map(([id, label]) => (
                    <PrimButton
                        key={id}
                        role="tab"
                        aria-selected={view === id}
                        variant={view === id ? 'primary' : 'outline'}
                        onClick={() => setView(id)}
                    >
                        {text(label)}
                    </PrimButton>
                ))}
            </div>
            {view === 'team' ? <AgentCatalog /> : editor}
        </div>
    );
}
export { Workflows };
