import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Section, PrimButton, Evidence } from './components.jsx';
import { FS, T, R, mono, PAD } from './styles.js';
import { useLanguage } from './language.jsx';

function AgentCatalog() {
    const { sessions, openSession, roles, narrow, laepTemplate, promptFiles } = useWorkspace();
    const { bi, fmtTime, t } = useLanguage();
    const [selectedRole, setSelectedRole] = useState(null);

    const roleExecutions = (role, source) =>
        sessions
            .filter((row) => row.source === source && row.role === role)
            .slice(0, 5)
            .map((row) => (
                <div key={row.id} style={{ marginTop: 7 }}>
                    <PrimButton onClick={() => openSession(row, 'workflows')}>
                        {bi('查看实际提示词', 'Open rendered prompt') +
                            (row.task_title ? ' · ' + row.task_title : '')}
                    </PrimButton>
                    <span style={{ fontSize: FS.meta, color: T.fg3, marginLeft: 8 }}>
                        {fmtTime(row.started_at)}
                    </span>
                </div>
            ));

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <Section
                title={bi('Agent 角色目录', 'Agent roles')}
                count={roles.length}
                extra={
                    <span style={{ fontSize: FS.hint, color: T.fg3 }}>
                        {bi(
                            '选择角色查看职责与权限',
                            'Select a role to inspect its mission and permissions',
                        )}
                    </span>
                }
            >
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: narrow ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                        gap: 8,
                    }}
                >
                    {roles.map((role) => (
                        <button
                            key={role.id}
                            type="button"
                            onClick={() => setSelectedRole(role)}
                            aria-pressed={selectedRole?.id === role.id}
                            style={{
                                textAlign: 'left',
                                border: `1px solid ${selectedRole?.id === role.id ? T.accent : T.hairline}`,
                                background: selectedRole?.id === role.id ? T.layer2 : T.layer1,
                                borderRadius: R.inner,
                                padding: 10,
                                color: T.fg,
                                cursor: 'pointer',
                            }}
                        >
                            <b style={{ fontSize: 12 }}>{role.name}</b>
                            <div style={{ ...mono, fontSize: FS.hint, color: T.fg3, marginTop: 3 }}>
                                {role.id}
                            </div>
                            <div style={{ fontSize: FS.meta, color: T.fg2, marginTop: 5 }}>
                                {role.mission}
                            </div>
                            <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 5 }}>
                                {`${role.tools?.length ?? 0} ${bi('项工具权限', 'tool permissions')} · ${role.prompt_file || bi('无独立提示词', 'no dedicated prompt')}`}
                            </div>
                        </button>
                    ))}
                </div>
            </Section>

            {selectedRole && (
                <Section title={`${selectedRole.name} · ${bi('角色定义', 'Role details')}`}>
                    <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                        {bi(
                            '目录描述职责与工具范围；实际执行提示词见下方模板。',
                            'This catalog shows responsibilities and tool scope. Runtime prompt templates are listed below.',
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: FS.meta }}>
                        <span>{`${t('tools')}: ${(selectedRole.tools ?? []).join(', ')}`}</span>
                        <span style={{ color: T.err }}>
                            {`${t('forbidden')}: ${(selectedRole.forbidden ?? []).join(', ') || '—'}`}
                        </span>
                    </div>
                    <div style={{ fontSize: FS.meta, color: T.fg2, marginTop: 8 }}>
                        {selectedRole.mission}
                    </div>
                    <Evidence
                        label={bi('LAEP 提示词模板', 'LAEP prompt template')}
                        value={laepTemplate?.content}
                    />
                    {roleExecutions(selectedRole.id, 'laep')}
                </Section>
            )}

            <Section
                title={bi('LAEP 执行提示词', 'LAEP runtime prompts')}
                count={promptFiles.length}
            >
                <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                    {bi(
                        '这些版本化 Markdown 模板会在运行时加载。修改需要提交代码并重新发布插件。',
                        'These versioned Markdown templates are loaded at runtime. Changes require a code commit and plugin redeployment.',
                    )}
                </div>
                {promptFiles.map((prompt) => (
                    <details
                        key={prompt.id}
                        style={{ borderTop: `1px solid ${T.hairline}`, padding: PAD.rowSub }}
                    >
                        <summary style={{ cursor: 'pointer', fontSize: FS.meta, fontWeight: 600 }}>
                            {`${prompt.id} · ${prompt.file}`}
                        </summary>
                        <Evidence
                            label={bi('模板源码', 'Template source')}
                            value={prompt.content}
                            open
                        />
                        {roleExecutions(prompt.id, 'laep')}
                    </details>
                ))}
            </Section>
        </div>
    );
}

export { AgentCatalog };
