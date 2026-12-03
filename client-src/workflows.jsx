import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { T, PAD, R, FS, mono, inputStyle, MONO_FONT } from './styles.js';
import { useLanguage } from './language.jsx';
import { PrimButton, Section, TabBar, EmptyState, Evidence, TagChip } from './components.jsx';
import { useHost } from './host.jsx';
import { AgentCatalog } from './agent-catalog.jsx';
import { WorkflowGraph } from './task-graph.jsx';

function Workflows() {
    const { wfs, busy, act } = useWorkspace();
    const { bi } = useLanguage();
    const { api } = useHost();
    const [tab, setTab] = useState('definitions');
    const [workflowJson, setWorkflowJson] = useState('');
    const [editorOpen, setEditorOpen] = useState(false);

    const example = {
        id: 'repo.custom-workflow',
        pack_id: 'generic',
        version:
            wfs
                .filter((x) => x.id === 'repo.custom-workflow')
                .reduce((m, x) => Math.max(m, x.version), 0) + 1,
        name: 'Custom Engineering Workflow',
        description: 'General-purpose custom DAG workflow',
        tasks: [
            {
                id: 'triage',
                type: 'analysis',
                title: 'Analyze Issue',
                role: 'tech_lead',
                executor: 'dsh',
                model_route: 'fast',
                depends_on: [],
                acceptance: ['Root cause and impacted files identified'],
            },
            {
                id: 'implement',
                type: 'implementation',
                title: 'Implement & Verify',
                role: 'software_engineer',
                executor: 'dsh',
                model_route: 'strong',
                verifier_profile: 'node-npm',
                depends_on: ['triage'],
                acceptance: ['Scoped patch with passing verification gate'],
            },
            {
                id: 'review',
                type: 'human_checkpoint',
                title: 'Maintainer Review',
                role: 'maintainer',
                depends_on: ['implement'],
                acceptance: ['Maintainer approval recorded'],
            },
        ],
    };

    const tabs = [
        ['definitions', bi('工作流定义', 'Workflow definitions')],
        ['agents', bi('执行器、角色与 Skills', 'Executors, Agents & Skills')],
    ];

    return (
        <div className="laep-detail-stack">
            <div className="laep-sheet">
                <div style={{ marginBottom: 16 }}>
                    <TabBar
                        tabs={tabs}
                        active={tab}
                        onChange={setTab}
                        label={bi('自动化配置分区', 'Automation configuration')}
                    />
                </div>
                {tab === 'agents' ? (
                    <AgentCatalog />
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <Section
                            title={bi('可用工作流', 'Available workflows')}
                            count={wfs.length}
                            extra={
                                <PrimButton
                                    onClick={() => {
                                        setWorkflowJson(JSON.stringify(example, null, 2));
                                        setEditorOpen(true);
                                    }}
                                >
                                    {bi('新建工作流', 'New workflow')}
                                </PrimButton>
                            }
                        >
                        {wfs.length ? (
                            wfs.map((w) => (
                                <div
                                    key={`${w.id}@${w.version}`}
                                    style={{
                                        borderTop: `1px solid ${T.hairline}`,
                                        padding: PAD.rowSub,
                                    }}
                                >
                                    <div
                                        style={{
                                            display: 'flex',
                                            gap: 8,
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                        }}
                                    >
                                        <b style={{ fontSize: FS.title }}>{w.name}</b>
                                        <span style={{ ...mono, fontSize: FS.hint, color: T.fg3 }}>
                                            {`${w.id}@v${w.version}`}
                                        </span>
                                        {w.pack_id && <TagChip tag={`pack:${w.pack_id}`} compact />}
                                        {w.verifier_profile && (
                                            <TagChip
                                                tag={`verifier:${w.verifier_profile}`}
                                                compact
                                            />
                                        )}
                                        <span style={{ flex: 1 }} />
                                        {!w.published_contract && (
                                            <PrimButton
                                                onClick={() => {
                                                    setWorkflowJson(
                                                        JSON.stringify(
                                                            { ...w, version: w.version + 1 },
                                                            null,
                                                            2,
                                                        ),
                                                    );
                                                    setEditorOpen(true);
                                                }}
                                            >
                                                {bi('创建下一版本', 'Fork next version')}
                                            </PrimButton>
                                        )}
                                    </div>
                                    <div style={{ fontSize: 11, color: T.fg2, marginTop: 4 }}>
                                        {w.description}
                                    </div>
                                    <details className="laep-disclosure">
                                        <summary>
                                            {bi('步骤与配置', 'Steps & configuration')} (
                                            {w.tasks?.length ?? 0})
                                        </summary>
                                        <WorkflowGraph workflow={w} />
                                        <div
                                            style={{
                                                display: 'grid',
                                                gridTemplateColumns:
                                                    'repeat(auto-fit,minmax(min(100%, 220px),1fr))',
                                                gap: 7,
                                                marginTop: 8,
                                            }}
                                        >
                                            {(w.tasks ?? []).map((task) => (
                                                <details
                                                    key={task.id}
                                                    style={{
                                                        border: `1px solid ${T.hairline}`,
                                                        borderRadius: R.inner,
                                                        padding: '8px 10px',
                                                    }}
                                                >
                                                    <summary
                                                        style={{
                                                            cursor: 'pointer',
                                                            fontSize: FS.meta,
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        {task.title || task.id}
                                                    </summary>
                                                    <div
                                                        style={{
                                                            fontSize: FS.hint,
                                                            color: T.fg3,
                                                            marginTop: 6,
                                                        }}
                                                    >
                                                        {[
                                                            task.role,
                                                            task.executor &&
                                                                `exec:${task.executor}`,
                                                            task.model_route &&
                                                                `model:${task.model_route}`,
                                                            task.verifier_profile &&
                                                                `verify:${task.verifier_profile}`,
                                                            task.tool_policy,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ') || task.type}
                                                    </div>
                                                    {Array.isArray(task.subagents) &&
                                                        task.subagents.length > 0 && (
                                                            <div
                                                                style={{
                                                                    display: 'flex',
                                                                    gap: 4,
                                                                    flexWrap: 'wrap',
                                                                    marginTop: 5,
                                                                }}
                                                            >
                                                                {task.subagents.map((sub, i) => (
                                                                    <TagChip
                                                                        key={i}
                                                                        tag={`subagent:${sub.role ?? sub.id ?? i}`}
                                                                        compact
                                                                    />
                                                                ))}
                                                            </div>
                                                        )}
                                                    {(task.acceptance ?? []).length ? (
                                                        <ul
                                                            style={{
                                                                fontSize: FS.hint,
                                                                color: T.fg2,
                                                                paddingLeft: 18,
                                                                margin: '6px 0',
                                                            }}
                                                        >
                                                            {task.acceptance.map(
                                                                (criterion, index) => (
                                                                    <li key={index}>{criterion}</li>
                                                                ),
                                                            )}
                                                        </ul>
                                                    ) : (
                                                        <div
                                                            style={{
                                                                fontSize: FS.hint,
                                                                color: T.fg3,
                                                                marginTop: 5,
                                                            }}
                                                        >
                                                            {bi(
                                                                '未声明验收标准',
                                                                'No acceptance criteria declared',
                                                            )}
                                                        </div>
                                                    )}
                                                </details>
                                            ))}
                                        </div>
                                        {w.published_contract && (
                                            <Evidence
                                                label={bi(
                                                    'Git 发布的执行契约',
                                                    'Git-published execution contract',
                                                )}
                                                value={w.published_contract}
                                            />
                                        )}
                                    </details>
                                </div>
                            ))
                        ) : (
                            <EmptyState>
                                {bi('还没有工作流定义。', 'No workflow definitions yet.')}
                            </EmptyState>
                        )}
                    </Section>

                    <details
                        open={editorOpen}
                        onToggle={(e) => setEditorOpen(e.currentTarget.open)}
                        style={{
                            border: `1px solid ${T.hairline}`,
                            borderRadius: R.inner,
                            background: T.layer1,
                            padding: '10px 12px',
                        }}
                    >
                        <summary style={{ cursor: 'pointer', fontSize: FS.title, fontWeight: 600 }}>
                            {bi('编辑工作流定义', 'Edit workflow definition')}
                        </summary>
                        <p style={{ fontSize: FS.meta, color: T.fg3, margin: '8px 0' }}>
                            {bi(
                                '定义使用 JSON 表达；保存时会校验依赖和版本。创建下一版本会先载入所选定义。',
                                'Definitions use JSON. Dependencies and version are validated on publish. Creating a new version loads the selected definition.',
                            )}
                        </p>
                        <textarea
                            value={workflowJson}
                            onChange={(e) => setWorkflowJson(e.target.value)}
                            rows={16}
                            aria-label={bi('Workflow JSON 定义', 'Workflow JSON definition')}
                            style={{
                                ...inputStyle,
                                fontFamily: MONO_FONT,
                                fontSize: 12,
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
                                        return {
                                            summary: bi(
                                                `已发布 ${r.id}@v${r.version}`,
                                                `Published ${r.id}@v${r.version}`,
                                            ),
                                        };
                                    })
                                }
                            >
                                {bi('校验并发布', 'Validate and publish')}
                            </PrimButton>
                        </div>
                    </details>
                </div>
                )}
            </div>
        </div>
    );
}

export { Workflows };
