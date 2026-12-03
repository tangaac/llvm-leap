import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Section, PrimButton, Evidence, Pill, TabBar, EmptyState, TagChip } from './components.jsx';
import { useLanguage } from './language.jsx';

function ExecutorsTab({ executors, narrow }) {
    const { bi } = useLanguage();
    return (
        <Section
            title={bi('执行器目录 (Executors)', 'Agent Executors')}
            count={executors.length}
            extra={

                <span className="text-[11px] text-caption">
                    {bi(
                        '默认启用 DSH 执行器；其余执行器为可插拔待命适配器',
                        'DSH is active by default; additional executors are pluggable standby adapters',
                    )}
                </span>
            }
        >
            {executors.length ? (
                <div

                    className={`grid gap-2.5 ${narrow ? 'grid-cols-1' : 'grid-cols-3'}`}
                >
                    {executors.map((ex) => (
                        <div
                            key={ex.id}
                            className={`flex flex-col gap-1.5 rounded-inner p-3 bg-inset border ${ex.status === 'active' ? 'border-accent' : 'border-line'}`}
                        >

                            <div className="flex items-center gap-2">
                                <b className="text-[13px]">{ex.name ?? ex.id}</b>
                                <span className="flex-1" />
                                <Pill
                                    s={ex.status === 'active' ? 'succeeded' : 'paused'}
                                    label={
                                        ex.status === 'active'
                                            ? bi('已启用', 'Active')
                                            : bi('待命', 'Standby')
                                    }
                                />
                            </div>

                            <div className="font-mono text-[11px] text-caption">{ex.id}</div>
                            <div className="text-[12px] text-muted">
                                {ex.description ??
                                    bi('统一 AgentExecutor 适配实现', 'Unified AgentExecutor adapter')}
                            </div>

                            <div className="flex gap-1.5 flex-wrap mt-0.5">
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

                <span className="text-[11px] text-caption">
                    {bi(
                        '自动发现仓库与用户级 SKILL.md，按角色/路径/关键词动态注入提示词',
                        'Auto-discovered SKILL.md modules injected by role, path, and keyword triggers',
                    )}
                </span>
            }
        >
            {skills.length ? (
                <div

                    className={`grid gap-2.5 ${narrow ? 'grid-cols-1' : 'grid-cols-2'}`}
                >
                    {skills.map((skill) => (
                        <details
                            key={skill.name}

                            className="border border-line bg-inset rounded-inner p-2.5"
                        >

                            <summary className="cursor-pointer flex items-center gap-2 flex-wrap">
                                <b className="text-[12px]">{skill.name}</b>
                                {skill.pack && <TagChip tag={`pack:${skill.pack}`} compact />}
                                <span className="font-mono text-[11px] text-caption ms-auto">
                                    {skill.source ?? 'repo'}
                                </span>
                            </summary>
                            <div className="text-[12px] text-muted mt-1.5">
                                {skill.description || bi('无描述', 'No description')}
                            </div>
                            <div className="flex gap-1.5 flex-wrap mt-1.5">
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

                                <div className="font-mono text-[11px] text-caption mt-1.5">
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

                <div key={row.id} className="mt-[7px]">
                    <PrimButton onClick={() => openSession(row, 'workflows')}>
                        {bi('查看实际提示词', 'Open rendered prompt') +
                            (row.task_title ? ' · ' + row.task_title : '')}
                    </PrimButton>

                    <span className="text-[12px] text-caption ml-2">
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

        <div className="flex flex-col gap-4">
            <TabBar
                tabs={tabs}
                active={subTab}
                onChange={setSubTab}
                label={bi('Agent 与能力目录', 'Agent & capability catalog')}
            />

            {subTab === 'executors' && <ExecutorsTab executors={executors} narrow={narrow} />}
            {subTab === 'skills' && <SkillsTab skills={skills} narrow={narrow} />}

            {subTab === 'roles' && (

                <div className="flex flex-col gap-5">
                    <Section
                        title={bi('Agent 角色与 Subagent 预设', 'Agent roles & Subagent presets')}
                        count={roles.length}
                        extra={

                            <span className="text-[11px] text-caption">
                                {bi(
                                    '选择角色查看职责、工具策略与领域包归属',
                                    'Select a role to inspect its mission, tool scope, and domain pack',
                                )}
                            </span>
                        }
                    >
                        <div

                            className={`grid gap-2 ${narrow ? 'grid-cols-1' : 'grid-cols-2'}`}
                        >
                            {roles.map((role) => (
                                <button
                                    key={`${role.pack_id ?? 'default'}:${role.id}`}
                                    type="button"
                                    onClick={() => setSelectedRole(role)}
                                    aria-pressed={selectedRole?.id === role.id}
                                    className={`text-left cursor-pointer rounded-inner p-2.5 text-ink border ${selectedRole?.id === role.id ? 'bg-paper border-accent' : 'bg-inset border-line'}`}
                                >

                                    <div className="flex items-center gap-1.5">
                                        <b className="text-[12px]">{role.name}</b>
                                        {role.pack_id && (
                                            <TagChip tag={role.pack_id} compact />
                                        )}
                                    </div>

                                    <div className="font-mono text-[11px] text-caption mt-[3px]">
                                        {role.id}
                                    </div>

                                    <div className="text-[12px] text-muted mt-[5px]">
                                        {role.mission}
                                    </div>
                                    <div className="text-[11px] text-caption mt-[5px]">
                                        {`${role.tools?.length ?? 0} ${bi('项工具权限', 'tool permissions')} · ${role.prompt_file || bi('动态组装提示词', 'dynamic prompt')}`}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </Section>

                    {selectedRole && (
                        <Section title={`${selectedRole.name} · ${bi('角色定义', 'Role details')}`}>

                            <div className="text-[12px] text-caption mb-2">
                                {bi(
                                    '目录描述职责与工具范围；实际执行提示词按角色、Pack 与触发 Skills 动态组装。',
                                    'Catalog describes responsibilities and tool scope; runtime prompts assemble role contract, pack context, and triggered skills.',
                                )}
                            </div>

                            <div className="flex gap-4 flex-wrap text-[12px]">
                                <span>{`${t('tools')}: ${(selectedRole.tools ?? []).join(', ')}`}</span>
                                <span className="text-err">
                                    {`${t('forbidden')}: ${(selectedRole.forbidden ?? []).join(', ') || '—'}`}
                                </span>
                            </div>

                            <div className="text-[12px] text-muted mt-2">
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

                        <div className="text-[12px] text-caption mb-2">
                            {bi(
                                '这些版本化 Markdown 模板按领域包发布资源加载并校验 SHA-256。',
                                'These versioned Markdown templates are loaded from domain pack release bundles and SHA-256 verified.',
                            )}
                        </div>
                        {promptFiles.map((prompt) => (
                            <details
                                key={prompt.id}

                                className="border-t border-line py-2"
                            >

                                <summary className="cursor-pointer text-[12px] font-semibold">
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
