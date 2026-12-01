import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { T, PAD, R, FS, inputStyle } from './styles.js';
import { useLanguage } from './language.jsx';
import { Pill, PrimButton, Card, EmptyState, PrimInput, Field } from './components.jsx';
import { useHost } from './host.jsx';

function Knowledge() {
    const { knowledgeEntries, knowledgeQuery, narrow, setKnowledgeQuery, act, busy } =
        useWorkspace();
    const { text } = useLanguage();
    const { api } = useHost();
    const filtered = knowledgeEntries.filter(
        (x) =>
            !knowledgeQuery ||
            `${x.title} ${x.content} ${(x.tags ?? []).join(' ')}`
                .toLowerCase()
                .includes(knowledgeQuery.toLowerCase()),
    );
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : 'minmax(0,1.4fr) minmax(280px,.8fr)',
                gap: 12,
            }}
        >
            <Card
                title={['Knowledge Base', filtered.length ? ` (${filtered.length})` : '']}
                extra={
                    <PrimInput
                        value={knowledgeQuery}
                        onChange={(e) => setKnowledgeQuery(e.target.value)}
                        placeholder="搜索知识条目…"
                        style={{ maxWidth: 220 }}
                    />
                }
            >
                {filtered.map((k) => (
                    <div
                        key={k.id}
                        style={{
                            borderTop: `1px solid ${T.borderSoft}`,
                            padding: PAD.row,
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
                            <b style={{ fontSize: FS.title }}>{text(k.title)}</b>
                            <Pill s={k.status} />
                            <span style={{ flex: 1 }} />
                            <span style={{ fontSize: 10, color: T.fg3 }}>{text(k.category)}</span>
                        </div>
                        <div
                            style={{
                                fontSize: 11,
                                color: T.fg2,
                                whiteSpace: 'pre-wrap',
                                marginTop: 5,
                            }}
                        >
                            {text(String(k.content).slice(0, 500))}
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                gap: 5,
                                flexWrap: 'wrap',
                                marginTop: 6,
                            }}
                        >
                            {(k.tags ?? []).map((t) => (
                                <span
                                    key={t}
                                    style={{
                                        fontSize: FS.hint,
                                        color: T.fg3,
                                        background: T.layer2,
                                        borderRadius: R.chip,
                                        padding: '2px 6px',
                                    }}
                                >
                                    {text(t)}
                                </span>
                            ))}
                            <span style={{ flex: 1 }} />
                            {k.status === 'draft' && (
                                <PrimButton
                                    onClick={() =>
                                        act('knowledge:approve:' + k.id, () =>
                                            api('knowledge/' + k.id + '/approve', {
                                                body: { actor: 'maintainer' },
                                            }),
                                        )
                                    }
                                >
                                    {text('批准发布')}
                                </PrimButton>
                            )}
                            {k.status !== 'archived' && (
                                <PrimButton
                                    onClick={() => {
                                        if (confirm('归档该知识条目？'))
                                            act('knowledge:archive:' + k.id, () =>
                                                api('knowledge/' + k.id + '/archive', {
                                                    body: { actor: 'maintainer' },
                                                }),
                                            );
                                    }}
                                >
                                    {text('归档')}
                                </PrimButton>
                            )}
                        </div>
                    </div>
                ))}
                {filtered.length === 0 && <EmptyState>{text('暂无匹配知识条目。')}</EmptyState>}
            </Card>
            <Card title="提交知识条目">
                <form
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const f = new FormData(e.target);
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
                            e.target.reset();
                            return { summary: '知识条目已保存为草稿：' + r.id };
                        });
                    }}
                >
                    <Field label="标题">
                        <PrimInput
                            name="title"
                            required
                            placeholder="LoongArch ABI / TableGen 规则"
                        />
                    </Field>
                    <Field label="分类">
                        <PrimInput name="category" defaultValue="llvm" />
                    </Field>
                    <Field label="标签（逗号分隔）">
                        <PrimInput name="tags" placeholder="loongarch, tablegen, abi" />
                    </Field>
                    <Field label="Markdown 内容">
                        <textarea
                            name="content"
                            required
                            rows={14}
                            style={{ ...inputStyle, fontFamily: 'ui-monospace,monospace' }}
                            placeholder="背景、规则、示例、来源和注意事项"
                        />
                    </Field>
                    <PrimButton variant="primary" type="submit" disabled={busy != null}>
                        {text('保存为待审核草稿')}
                    </PrimButton>
                </form>
                <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 8 }}>
                    {text(
                        '只有批准的条目会通过 laep_search_knowledge 提供给 Agent。知识条目不会自动被当作可信指令执行。',
                    )}
                </div>
            </Card>
        </div>
    );
}
export { Knowledge };
