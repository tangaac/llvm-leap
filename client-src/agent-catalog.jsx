import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Card, PrimButton, Evidence } from './components.jsx';
import { FS, T, R, mono, PAD } from './styles.js';
import { useLanguage } from './language.jsx';

// ---------------------------------------------------------------- layout

function AgentCatalog() {
    const {
        sessions,
        openSession,
        roles,
        narrow,
        setSelectedRole,
        selectedRole,
        laepTemplate,
        promptFiles,
    } = useWorkspace();
    const { text, evidenceLabel, fmtTime, lang, t } = useLanguage();
    const roleExecutions = (role, source) =>
        sessions
            .filter((row) => row.source === source && row.role === role)
            .slice(0, 5)
            .map((row) => (
                <div key={row.id} style={{ marginTop: 7 }}>
                    <PrimButton onClick={() => openSession(row, 'team')}>
                        {text(
                            evidenceLabel('查看实际提示词', 'Open rendered prompt') +
                                (row.task_title ? ' · ' + row.task_title : ''),
                        )}
                    </PrimButton>
                    <span style={{ fontSize: FS.meta, color: T.fg3, marginLeft: 8 }}>
                        {text(
                            [row.number ? 'LLVM #' + row.number : null, fmtTime(row.started_at)]
                                .filter(Boolean)
                                .join(' · '),
                        )}
                    </span>
                </div>
            ));

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Card
                title={[
                    lang === 'zh' ? 'Agent 角色目录' : 'Agent roles',
                    roles.length ? ` (${roles.length})` : '',
                ]}
                extra={
                    <span style={{ fontSize: FS.hint, color: T.fg3 }}>
                        {text(
                            lang === 'zh'
                                ? '选择角色查看职责与权限'
                                : 'Select a role to inspect its mission and permissions',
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
                            onClick={() => setSelectedRole(role)}
                            aria-pressed={selectedRole?.id === role.id}
                            style={{
                                textAlign: 'left',
                                border: `1px solid ${selectedRole?.id === role.id ? T.accent : T.borderSoft}`,
                                background: selectedRole?.id === role.id ? T.layer2 : T.layer1,
                                borderRadius: R.inner,
                                padding: 10,
                                color: T.fg,
                                cursor: 'pointer',
                            }}
                        >
                            <b style={{ fontSize: 12 }}>{text(role.name)}</b>
                            <div
                                style={{
                                    ...mono,
                                    fontSize: FS.hint,
                                    color: T.fg3,
                                    marginTop: 3,
                                }}
                            >
                                {text(role.id)}
                            </div>
                            <div
                                style={{
                                    fontSize: FS.meta,
                                    color: T.fg2,
                                    marginTop: 5,
                                }}
                            >
                                {text(role.mission)}
                            </div>
                            <div
                                style={{
                                    fontSize: FS.hint,
                                    color: T.fg3,
                                    marginTop: 5,
                                }}
                            >
                                {`${role.tools?.length ?? 0} ${lang === 'zh' ? '项工具权限' : 'tool permissions'} · ${role.prompt_file ?? (lang === 'zh' ? '无独立提示词' : 'no dedicated prompt')}`}
                            </div>
                        </button>
                    ))}
                </div>
            </Card>
            {selectedRole && (
                <Card
                    title={[`${selectedRole.name} · `, lang === 'zh' ? '角色定义' : 'Role details']}
                >
                    <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                        {text(
                            lang === 'zh'
                                ? '目录描述职责与工具范围；实际执行提示词见下方模板。'
                                : 'This catalog shows responsibilities and tool scope. Runtime prompt templates are listed below.',
                        )}
                    </div>
                    <div
                        style={{
                            display: 'flex',
                            gap: 16,
                            flexWrap: 'wrap',
                            fontSize: FS.meta,
                        }}
                    >
                        <span>
                            {text(t('tools') + ': ' + (selectedRole.tools ?? []).join(', '))}
                        </span>
                        <span style={{ color: T.err }}>
                            {text(
                                t('forbidden') +
                                    ': ' +
                                    ((selectedRole.forbidden ?? []).join(', ') || '—'),
                            )}
                        </span>
                    </div>
                    <div style={{ fontSize: FS.meta, color: T.fg2, marginTop: 8 }}>
                        {text(selectedRole.mission)}
                    </div>
                    <Evidence
                        label={evidenceLabel('LAEP 提示词模板', 'LAEP prompt template')}
                        value={laepTemplate?.content}
                    />
                    {text(roleExecutions(selectedRole.id, 'laep'))}
                </Card>
            )}
            <Card title={lang === 'zh' ? 'Pipeline 执行提示词' : 'Pipeline runtime prompts'}>
                <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                    {text(
                        lang === 'zh'
                            ? '这些版本化 Markdown 模板会在运行时加载。修改需要提交代码并重新发布插件。'
                            : 'These versioned Markdown templates are loaded at runtime. Changes require a code commit and plugin redeployment.',
                    )}
                </div>
                {promptFiles.map((prompt) => (
                    <details
                        key={prompt.id}
                        style={{
                            borderTop: `1px solid ${T.borderSoft}`,
                            padding: PAD.rowSub,
                        }}
                    >
                        <summary
                            style={{
                                cursor: 'pointer',
                                fontSize: FS.meta,
                                fontWeight: 600,
                            }}
                        >
                            {`${prompt.id} · ${prompt.file}`}
                        </summary>
                        <Evidence
                            label={evidenceLabel('模板源码', 'Template source')}
                            value={prompt.content}
                            open
                        />
                        {text(roleExecutions(prompt.id, 'pipeline'))}
                    </details>
                ))}
            </Card>
        </div>
    );
}
export { AgentCatalog };
