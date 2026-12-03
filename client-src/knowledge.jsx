import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { T, PAD, FS, inputStyle, MONO_FONT } from './styles.js';
import { useLanguage } from './language.jsx';
import { Pill, TagChip, PrimButton, Section, EmptyState, PrimInput, Field } from './components.jsx';
import { useHost } from './host.jsx';

function Knowledge() {
    const { knowledgeEntries, packs, activePack, narrow, act, busy } = useWorkspace();
    const { bi, t } = useLanguage();
    const { api } = useHost();
    const [query, setQuery] = useState('');
    const currentPackObj = packs.find((p) => p.id === activePack);
    const defaultCategory = currentPackObj?.knowledge_categories?.[0] ?? 'general';

    const filtered = knowledgeEntries.filter(
        (x) =>
            !query ||
            `${x.title} ${x.content} ${(x.tags ?? []).join(' ')}`
                .toLowerCase()
                .includes(query.toLowerCase()),
    );

    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : 'minmax(0,1.4fr) minmax(280px,.8fr)',
                gap: 20,
                alignItems: 'start',
            }}
        >
            <section className="laep-sheet">
            <Section
                title={t('knowledge')}
                count={filtered.length}
                extra={
                    <PrimInput
                        aria-label={bi('搜索知识条目', 'Search knowledge entries')}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={bi('搜索知识条目…', 'Search knowledge entries…')}
                        style={{ maxWidth: 220 }}
                    />
                }
            >
                {filtered.map((k) => (
                    <div
                        key={k.id}
                        style={{ borderTop: `1px solid ${T.hairline}`, padding: PAD.row }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                gap: 8,
                                alignItems: 'center',
                                flexWrap: 'wrap',
                            }}
                        >
                            <b style={{ fontSize: FS.title }}>{k.title}</b>
                            <Pill s={k.status} />
                            <span style={{ flex: 1 }} />
                            <span style={{ fontSize: 11, color: T.fg3 }}>{k.category}</span>
                        </div>
                        <div
                            style={{
                                fontSize: 12,
                                color: T.fg2,
                                lineHeight: 1.55,
                                whiteSpace: 'pre-wrap',
                                marginTop: 5,
                            }}
                        >
                            {String(k.content).slice(0, 500)}
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                gap: 5,
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                marginTop: 6,
                            }}
                        >
                            {(k.tags ?? []).map((tag) => (
                                <TagChip key={tag} tag={tag} compact />
                            ))}
                            <span style={{ flex: 1 }} />
                            {k.status === 'draft' && (
                                <PrimButton
                                    onClick={() =>
                                        act('knowledge:approve:' + k.id, () =>
                                            api(`knowledge/${k.id}/approve`, {
                                                body: { actor: 'maintainer' },
                                            }),
                                        )
                                    }
                                >
                                    {bi('批准发布', 'Approve and publish')}
                                </PrimButton>
                            )}
                            {k.status !== 'archived' && (
                                <PrimButton
                                    onClick={() => {
                                        if (
                                            confirm(
                                                bi(
                                                    '归档该知识条目？',
                                                    'Archive this knowledge entry?',
                                                ),
                                            )
                                        ) {
                                            act('knowledge:archive:' + k.id, () =>
                                                api(`knowledge/${k.id}/archive`, {
                                                    body: { actor: 'maintainer' },
                                                }),
                                            );
                                        }
                                    }}
                                >
                                    {bi('归档', 'Archive')}
                                </PrimButton>
                            )}
                        </div>
                    </div>
                ))}
                {filtered.length === 0 && (
                    <EmptyState>
                        {bi('暂无匹配知识条目。', 'No matching knowledge entries.')}
                    </EmptyState>
                )}
            </Section>
            </section>

            <section className="laep-sheet">
            <details className="laep-disclosure">
                <summary>{bi('提交知识条目', 'New knowledge entry')}</summary>
                <form
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.target;
                        const f = new FormData(form);
                        await act('knowledge:create', async () => {
                            const r = await api('knowledge', {
                                body: {
                                    title: f.get('title'),
                                    content: f.get('content'),
                                    category: f.get('category'),
                                    tags: String(f.get('tags') ?? '')
                                        .split(',')
                                        .map((x) => x.trim())
                                        .filter(Boolean),
                                    created_by: 'maintainer',
                                },
                            });
                            form.reset();
                            return {
                                summary:
                                    bi('知识条目已保存为草稿：', 'Knowledge saved as draft: ') +
                                    r.id,
                            };
                        });
                    }}
                >
                    <Field label={bi('标题', 'Title')}>
                        <PrimInput
                            name="title"
                            required
                            placeholder={bi(
                                '架构规范 / 测试约定 / 常见故障排查',
                                'Architecture guidelines / testing conventions / troubleshooting',
                            )}
                        />
                    </Field>
                    <Field label={bi('分类', 'Category')}>
                        <PrimInput
                            key={defaultCategory}
                            name="category"
                            defaultValue={defaultCategory}
                        />
                    </Field>
                    <Field label={bi('标签（逗号分隔）', 'Tags (comma-separated)')}>
                        <PrimInput name="tags" placeholder="architecture, testing, security" />
                    </Field>
                    <Field label={bi('Markdown 内容', 'Markdown content')}>
                        <textarea
                            name="content"
                            required
                            rows={14}
                            style={{ ...inputStyle, fontFamily: MONO_FONT, fontSize: 12 }}
                            placeholder={bi(
                                '背景、规则、示例、来源和注意事项',
                                'Background, rules, examples, sources and caveats',
                            )}
                        />
                    </Field>
                    <PrimButton variant="primary" type="submit" disabled={busy != null}>
                        {bi('保存为待审核草稿', 'Save draft for review')}
                    </PrimButton>
                </form>
                <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 8 }}>
                    {bi(
                        '只有批准的条目会通过 laep_search_knowledge 提供给 Agent。知识条目不会自动被当作可信指令执行。',
                        'Only approved entries are exposed to Agents through laep_search_knowledge. Knowledge entries are not automatically trusted instructions.',
                    )}
                </div>
            </details>
            </section>
        </div>
    );
}

export { Knowledge };
