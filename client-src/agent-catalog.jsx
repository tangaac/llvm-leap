import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Section, PrimButton, Evidence, Pill, TabBar, EmptyState, TagChip } from './components.jsx';
import { FS, T, R, mono, PAD } from './styles.js';
import { useLanguage } from './language.jsx';

function ExecutorsTab({ executors, narrow }) {
    const { bi } = useLanguage();
    return (
        <Section
            title={bi('执行器目录 (Executors)', 'Agent Executors')}
            count={executors.length}
            extra={
                <span style={{ fontSize: FS.hint, color: T.fg3 }}>
                    {bi(
                        '默认启用 DSH 执行器；其余执行器为可插拔待命适配器',
                        'DSH is active by default; additional executors are pluggable standby adapters',
                    )}
                </span>
            }
        >
            {executors.length ? (
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: narrow ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                        gap: 10,
                    }}
                >
                    {executors.map((ex) => (
                        <div
                            key={ex.id}
                            style={{
                                border: `1px solid ${ex.status === 'active' ? T.accent : T.hairline}`,
                                background: T.layer1,
                                borderRadius: R.inner,
                                padding: 12,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6,
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <b style={{ fontSize: 13 }}>{ex.name ?? ex.id}</b>
                                <span style={{ flex: 1 }} />
                                <Pill
                                    s={ex.status === 'active' ? 'succeeded' : 'paused'}
                                    label={
                                        ex.status === 'active'
                                            ? bi('已启用', 'Active')
                                            : bi('待命', 'Standby')
                                    }
                                />
                            </div>
                            <div style={{ ...mono, fontSize: FS.hint, color: T.fg3 }}>{ex.id}</div>
                            <div style={{ fontSize: FS.meta, color: T.fg2 }}>
                                {ex.description ??
                                    bi('统一 AgentExecutor 适配实现', 'Unified AgentExecutor adapter')}
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                                {ex.capabilities &&
                                    Object.entries(ex.capabilities)
                                        .filter(([, enabled]) => Boolean(enabled))
                                        .map(([cap]) => <TagChip key={cap} tag={cap} compact />)}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <EmptyState>{bi('暂无已注册执行器。', 'No registered executors.')}</EmptyState>
            )}
        </Section>
    );
}

function SkillsTab({ skills, narrow }) {
    const { bi } = useLanguage();
    return (
        <Section
            title={bi('技能库 (.agents/skills/)', 'Skills Registry (.agents/skills/)')}
            count={skills.length}
            extra={
                <span style={{ fontSize: FS.hint, color: T.fg3 }}>
                    {bi(
                        '自动发现仓库与用户级 SKILL.md，按角色/路径/关键词动态注入提示词',
                        'Auto-discovered SKILL.md modules injected by role, path, and keyword triggers',
                    )}
                </span>
            }
        >
            {skills.length ? (
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: narrow ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                        gap: 10,
                    }}
                >
                    {skills.map((skill) => (
                        <details
                            key={skill.name}
                            style={{
                                border: `1px solid ${T.hairline}`,
                                background: T.layer1,
                                borderRadius: R.inner,
                                padding: 10,
                            }}
                        >
                            <summary
                                style={{
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <b style={{ fontSize: 12 }}>{skill.name}</b>
                                {skill.pack && <TagChip tag={`pack:${skill.pack}`} compact />}
                                <span style={{ ...mono, fontSize: 10, color: T.fg3, marginLeft: 'auto' }}>
                                    {skill.source ?? 'repo'}
                                </span>
                            </summary>
                            <div style={{ fontSize: FS.meta, color: T.fg2, marginTop: 6 }}>
                                {skill.description || bi('无描述', 'No description')}
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                                {(skill.roles ?? []).map((role) => (
                                    <TagChip key={`r:${role}`} tag={`role:${role}`} compact />
                                ))}
                                {(skill.keywords ?? []).map((kw) => (
                                    <TagChip key={`k:${kw}`} tag={`#${kw}`} compact />
                                ))}
                                {(skill.paths ?? []).map((p) => (
                                    <TagChip key={`p:${p}`} tag={`path:${p}`} compact />
                                ))}
                            </div>
                            {(skill.source_path ?? skill.path) && (
                                <div style={{ ...mono, fontSize: 10, color: T.fg3, marginTop: 6 }}>
                                    {skill.source_path ?? skill.path}
                                </div>
                            )}
                            {(skill.content ?? skill.body) && (
                                <Evidence
                                    label={bi('Skill 指令正文', 'Skill instructions')}
                                    value={skill.content ?? skill.body}
                                />
                            )}
                        </details>
                    ))}
                </div>
            ) : (
                <EmptyState>
                    {bi(
                        '未发现 SKILL.md。可在 .agents/skills/<name>/SKILL.md 添加仓库技能。',
                        'No SKILL.md discovered. Add skills under .agents/skills/<name>/SKILL.md.',
                    )}
                </EmptyState>
            )}
        </Section>
    );
}

function AgentCatalog() {
    const {
        sessions,
        openSession,
        roles,
        executors,
        skills,
        narrow,
        laepTemplate,
        promptFiles,
    } = useWorkspace();
    const { bi, fmtTime, t } = useLanguage();
    const [subTab, setSubTab] = useState('roles');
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

    const tabs = [
        ['roles', bi(`角色与 Subagents (${roles.length})`, `Roles & Subagents (${roles.length})`)],
        ['executors', bi(`执行器 (${executors.length})`, `Executors (${executors.length})`)],
        ['skills', bi(`技能库 (${skills.length})`, `Skills (${skills.length})`)],
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <TabBar
                tabs={tabs}
                active={subTab}
                onChange={setSubTab}
                label={bi('Agent 与能力目录', 'Agent & capability catalog')}
            />

            {subTab === 'executors' && <ExecutorsTab executors={executors} narrow={narrow} />}
            {subTab === 'skills' && <SkillsTab skills={skills} narrow={narrow} />}

            {subTab === 'roles' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    <Section
                        title={bi('Agent 角色与 Subagent 预设', 'Agent roles & Subagent presets')}
                        count={roles.length}
                        extra={
                            <span style={{ fontSize: FS.hint, color: T.fg3 }}>
                                {bi(
                                    '选择角色查看职责、工具策略与领域包归属',
                                    'Select a role to inspect its mission, tool scope, and domain pack',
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
                                    key={`${role.pack_id ?? 'default'}:${role.id}`}
                                    type="button"
                                    onClick={() => setSelectedRole(role)}
                                    aria-pressed={selectedRole?.id === role.id}
                                    style={{
                                        textAlign: 'left',
                                        border: `1px solid ${selectedRole?.id === role.id ? T.accent : T.hairline}`,
                                        background:
                                            selectedRole?.id === role.id ? T.layer2 : T.layer1,
                                        borderRadius: R.inner,
                                        padding: 10,
                                        color: T.fg,
                                        cursor: 'pointer',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <b style={{ fontSize: 12 }}>{role.name}</b>
                                        {role.pack_id && (
                                            <TagChip tag={role.pack_id} compact />
                                        )}
                                    </div>
                                    <div
                                        style={{
                                            ...mono,
                                            fontSize: FS.hint,
                                            color: T.fg3,
                                            marginTop: 3,
                                        }}
                                    >
                                        {role.id}
                                    </div>
                                    <div style={{ fontSize: FS.meta, color: T.fg2, marginTop: 5 }}>
                                        {role.mission}
                                    </div>
                                    <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 5 }}>
                                        {`${role.tools?.length ?? 0} ${bi('项工具权限', 'tool permissions')} · ${role.prompt_file || bi('动态组装提示词', 'dynamic prompt')}`}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </Section>

                    {selectedRole && (
                        <Section title={`${selectedRole.name} · ${bi('角色定义', 'Role details')}`}>
                            <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                                {bi(
                                    '目录描述职责与工具范围；实际执行提示词按角色、Pack 与触发 Skills 动态组装。',
                                    'Catalog describes responsibilities and tool scope; runtime prompts assemble role contract, pack context, and triggered skills.',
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
                        title={bi('版本化执行提示词', 'Versioned runtime prompts')}
                        count={promptFiles.length}
                    >
                        <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                            {bi(
                                '这些版本化 Markdown 模板按领域包发布资源加载并校验 SHA-256。',
                                'These versioned Markdown templates are loaded from domain pack release bundles and SHA-256 verified.',
                            )}
                        </div>
                        {promptFiles.map((prompt) => (
                            <details
                                key={prompt.id}
                                style={{
                                    borderTop: `1px solid ${T.hairline}`,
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
                                    label={bi('模板源码', 'Template source')}
                                    value={prompt.content}
                                    open
                                />
                                {roleExecutions(prompt.id, 'laep')}
                            </details>
                        ))}
                    </Section>
                </div>
            )}
        </div>
    );
}

export { AgentCatalog };
