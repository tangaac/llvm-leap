import React from 'react';
import { FS, T, PAD, R, inputStyle, mono } from './styles.js';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { PrimButton, Pill, Card, Field, PrimInput } from './components.jsx';
import { useHost } from './host.jsx';

function GitLabSettings() {
    const {
        gitlabConfig,
        act,
        narrow,
        gitlabProjects,
        busy,
        setGitlabTest,
        setNewWebhookSecret,
        newWebhookSecret,
        say,
        setGitlabHooks,
        setWebhookInfo,
        setMergeRequests,
        setGitlabProjects,
        webhookInfo,
        gitlabHooks,
        mergeRequests,
        gitlabTest,
    } = useWorkspace();
    const { api } = useHost();
    const { text } = useLanguage();
    const entries = gitlabConfig?.entries ?? {};
    const value = (k) => entries[k]?.value ?? '';
    const save = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const values = {
            gitlabUrl: f.get('gitlabUrl'),
            gitlabProject: f.get('gitlabProject'),
            gitlabTargetBranch: f.get('gitlabTargetBranch'),
            webhookPublicUrl: f.get('webhookPublicUrl'),
        };
        await act('gitlab:config', async () => {
            const r = await api('integrations/gitlab/config', { body: { values } });
            return r;
        });
    };
    // 使用点卡为静态说明：文案与 pipeline/gitlab.js、pipeline/webhook.js 的实现
    // 同步维护（ai/* 前缀强制、payload 仅信号、main 同步、审阅轮询）。
    const usageRow = (name, badge, desc) => (
        <div
            key={name}
            style={{
                display: 'flex',
                gap: 8,
                alignItems: 'baseline',
                borderTop: `1px solid ${T.borderSoft}`,
                padding: '6px 0',
                fontSize: FS.meta,
            }}
        >
            <b style={{ flexShrink: 0 }}>{text(name)}</b>
            <span
                style={{
                    flexShrink: 0,
                    fontSize: FS.hint,
                    color: T.fg3,
                    border: `1px solid ${T.borderSoft}`,
                    borderRadius: R.chip,
                    padding: '1px 6px',
                    whiteSpace: 'nowrap',
                }}
            >
                {text(badge)}
            </span>
            <span style={{ color: T.fg3, flex: 1, fontSize: FS.hint }}>{text(desc)}</span>
        </div>
    );
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                gap: 12,
            }}
        >
            <Card title="GitLab 在流水线中的角色" style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: FS.hint, color: T.fg3, lineHeight: 1.7 }}>
                    {text(
                        '内部 GitLab 是修复代码的 MR 审阅平台：GitHub 上游对自动化只读，Agent 的修复以 ai/* 分支推送到内部 GitLab 并自动创建 MR，人工审阅评论驱动下一轮修订。',
                    )}
                </div>
                <div style={{ fontSize: FS.hint, color: T.fg2, marginTop: 6 }}>
                    {text(
                        'GitHub issue → Agent 修复 → 推送 ai/* 分支 → 自动创建 MR → 审阅人评论 → Webhook / 轮询感知 → 修订再推（循环）→ 人工合并',
                    )}
                </div>
            </Card>
            <Card title="流水线在哪些环节使用 GitLab" style={{ gridColumn: '1 / -1' }}>
                {text(
                    usageRow(
                        '发布',
                        '写',
                        '推送 ai/* 分支（仅允许 ai/ 前缀）+ 按下方 Target Branch 创建 MR；写操作走 Pipeline 写前队列。',
                    ),
                )}
                {text(
                    usageRow(
                        '审阅',
                        '读+信号',
                        '轮询 MR 评论，并经下方 Webhook 接收 note / MR 事件；payload 仅作「有新审阅意见」信号，内容以 API 重读为准；系统与 CI 自身评论被过滤。',
                    ),
                )}
                {text(usageRow('收尾', '写', '关闭 MR 并附原因评论。'))}
                {text(
                    usageRow(
                        '同步',
                        '写',
                        '本机 fetch 上游 main 后 force-push 到 GitLab main，使其恒等于 GitHub 上游。',
                    ),
                )}
                <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 8 }}>
                    {text(
                        'GitHub 上游保持只读；所有对 GitLab 的远程写操作受 Pipeline 写前队列与配置策略约束。',
                    )}
                </div>
            </Card>
            <Card title="GitLab 连接 · 内部审阅平台">
                <form onSubmit={save}>
                    <Field label="GitLab URL" hint="内部 GitLab 站点地址">
                        <PrimInput name="gitlabUrl" defaultValue={value('gitlabUrl')} />
                    </Field>
                    <Field label="Project Path" hint="修复 MR 所在项目">
                        <PrimInput name="gitlabProject" defaultValue={value('gitlabProject')} />
                    </Field>
                    <Field label="Target Branch" hint="修复 MR 的目标分支">
                        <PrimInput
                            name="gitlabTargetBranch"
                            defaultValue={value('gitlabTargetBranch')}
                        />
                    </Field>
                    <Field label="Webhook Callback URL" hint="GitLab 在 MR / 评论事件时回调此地址">
                        <PrimInput
                            name="webhookPublicUrl"
                            defaultValue={value('webhookPublicUrl')}
                        />
                    </Field>
                    {gitlabProjects.length > 0 && (
                        <Field label="可访问 GitLab Projects">
                            <select
                                style={inputStyle}
                                value={value('gitlabProject')}
                                onChange={(e) =>
                                    act('gitlab:project', () =>
                                        api('integrations/gitlab/config', {
                                            body: {
                                                values: {
                                                    gitlabProject: e.target.value,
                                                },
                                            },
                                        }),
                                    )
                                }
                            >
                                {gitlabProjects.map((p) => (
                                    <option key={p.id} value={p.path_with_namespace}>
                                        {text(p.path_with_namespace)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                    <div
                        style={{
                            display: 'flex',
                            gap: 8,
                            alignItems: 'center',
                            marginTop: 8,
                        }}
                    >
                        <PrimButton variant="primary" type="submit" disabled={busy != null}>
                            {text('保存连接配置')}
                        </PrimButton>
                        <PrimButton
                            disabled={busy != null}
                            onClick={() =>
                                act('gitlab:test', async () => {
                                    const r = await api('integrations/gitlab/test', {
                                        body: {},
                                    });
                                    setGitlabTest(r);
                                    return { summary: '连接测试完成' };
                                })
                            }
                        >
                            {text('测试连接')}
                        </PrimButton>
                    </div>
                </form>
            </Card>
            <Card title="凭据与 Webhook Secret">
                <div style={{ fontSize: 11, color: T.fg3, marginBottom: 5 }}>
                    {text('当前 Token：' + (gitlabConfig?.token?.masked ?? '未配置'))}
                </div>
                <form
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const f = new FormData(e.target);
                        await act('gitlab:token', () =>
                            api('integrations/gitlab/token', {
                                body: { token: f.get('token') },
                            }),
                        );
                        e.target.reset();
                    }}
                >
                    <Field
                        label="更新 Personal Access Token"
                        hint="PAT 需具备 api + write_repository 权限；保存至 ~/.llvm-pipeline-gitlab-token（0600），界面仅显示掩码。"
                    >
                        <PrimInput name="token" type="password" required placeholder="glpat-…" />
                    </Field>
                    <PrimButton variant="primary" type="submit" disabled={busy != null}>
                        {text('安全保存 Token')}
                    </PrimButton>
                </form>
                <div
                    style={{
                        borderTop: `1px solid ${T.borderSoft}`,
                        marginTop: 12,
                        paddingTop: 12,
                    }}
                >
                    <div style={{ fontSize: 11, color: T.fg3, marginBottom: 5 }}>
                        {text('Webhook Secret：' + (gitlabConfig?.webhook?.masked ?? '未配置'))}
                    </div>
                    <PrimButton
                        disabled={busy != null}
                        onClick={() =>
                            act('gitlab:webhook-secret', async () => {
                                const r = await api('integrations/gitlab/webhook-secret', {
                                    body: {},
                                });
                                setNewWebhookSecret(r.secret ?? '');
                                return {
                                    summary: 'Webhook Secret 已生成，请立即复制并粘贴到 GitLab',
                                };
                            })
                        }
                    >
                        {text('生成 / 轮换 Secret')}
                    </PrimButton>
                    {newWebhookSecret && (
                        <div style={{ marginTop: 8 }}>
                            <code
                                style={{
                                    ...mono,
                                    display: 'block',
                                    padding: 8,
                                    background: T.layer2,
                                    borderRadius: R.chip,
                                }}
                            >
                                {text(newWebhookSecret)}
                            </code>
                            <PrimButton
                                onClick={() => {
                                    navigator.clipboard?.writeText(newWebhookSecret);
                                    say('Secret 已复制');
                                }}
                            >
                                {text('复制 Secret')}
                            </PrimButton>
                        </div>
                    )}
                    <div style={{ fontSize: 11, color: T.fg3, marginTop: 8 }}>
                        {text(
                            'Webhook 接收端沿用 Pipeline 的签名校验、事件去重和投递记录。Secret 仅在生成时明文返回一次。',
                        )}
                    </div>
                </div>
            </Card>
            <Card
                title="项目 Webhook 与 MR 列表"
                extra={
                    <PrimButton
                        onClick={async () => {
                            try {
                                const [hooks, mrs, projects] = await Promise.all([
                                    api('integrations/gitlab/webhooks'),
                                    api('integrations/gitlab/merge-requests'),
                                    api('integrations/gitlab/projects'),
                                ]);
                                setGitlabHooks(hooks.items ?? []);
                                setWebhookInfo(hooks);
                                setMergeRequests(mrs);
                                setGitlabProjects(projects);
                                say('GitLab 项目数据已刷新');
                            } catch (e) {
                                say(e.message);
                            }
                        }}
                    >
                        {text('刷新 GitLab 数据')}
                    </PrimButton>
                }
            >
                <PrimButton
                    variant="primary"
                    onClick={() =>
                        act('gitlab:webhook-register', () =>
                            api('integrations/gitlab/webhooks', {
                                body: {
                                    url: value('webhookPublicUrl'),
                                    events: {
                                        issues_events: true,
                                        merge_requests_events: true,
                                        note_events: true,
                                        pipeline_events: true,
                                    },
                                },
                            }),
                        )
                    }
                >
                    {text('在 GitLab 自动注册 / 更新 Webhook')}
                </PrimButton>
                {webhookInfo?.stats && (
                    <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 6 }}>
                        {`Webhook 最近 24h：${webhookInfo.stats.count_24h} events · Last ${webhookInfo.stats.last_at ?? 'never'}`}
                    </div>
                )}
                {gitlabHooks.map((x) => (
                    <div
                        key={x.id}
                        style={{
                            borderTop: `1px solid ${T.borderSoft}`,
                            padding: PAD.rowSub,
                            fontSize: FS.meta,
                        }}
                    >
                        <b>{text('Hook #' + x.id)}</b>
                        {text(' · ' + x.url)}
                        <span style={{ color: T.fg3 }}>
                            {text(' · MR ' + x.merge_requests_events + ' · Notes ' + x.note_events)}
                        </span>
                        <PrimButton
                            onClick={() =>
                                act('gitlab:hook-test:' + x.id, () =>
                                    api('integrations/gitlab/webhooks/' + x.id + '/test', {
                                        body: {},
                                    }),
                                )
                            }
                        >
                            {text('发送测试')}
                        </PrimButton>
                        <PrimButton
                            onClick={() => {
                                if (confirm('确认删除 GitLab Webhook？'))
                                    act('gitlab:hook-delete:' + x.id, () =>
                                        api('integrations/gitlab/webhooks/' + x.id, {
                                            method: 'DELETE',
                                        }),
                                    );
                            }}
                        >
                            {text('删除')}
                        </PrimButton>
                    </div>
                ))}
                {webhookInfo?.deliveries?.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                        <b style={{ fontSize: 11 }}>Webhook Delivery History</b>
                        {webhookInfo.deliveries.map((d, i) => (
                            <div
                                key={i}
                                style={{
                                    borderTop: `1px solid ${T.borderSoft}`,
                                    padding: '5px 0',
                                    fontSize: FS.hint,
                                    color: T.fg3,
                                }}
                            >
                                {text(
                                    (d.at ?? '') +
                                        ' · ' +
                                        (d.object_kind ?? 'unknown') +
                                        ' · ' +
                                        (d.action ?? 'received') +
                                        ' · MR !' +
                                        (d.iid ?? '—'),
                                )}
                            </div>
                        ))}
                    </div>
                )}
                {mergeRequests.slice(0, 15).map((x) => (
                    <div
                        key={x.id}
                        style={{
                            borderTop: `1px solid ${T.borderSoft}`,
                            padding: PAD.rowSub,
                            fontSize: FS.meta,
                        }}
                    >
                        <a
                            href={x.web_url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: T.link }}
                        >
                            {text('!' + x.iid + ' ' + x.title)}
                        </a>
                        <span style={{ float: 'right' }}>{text(x.state)}</span>
                    </div>
                ))}
            </Card>
            {gitlabTest && (
                <Card title="连接测试">
                    {gitlabTest.map((x) => (
                        <div
                            key={x.name}
                            style={{
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: PAD.rowSub,
                                fontSize: FS.meta,
                            }}
                        >
                            <Pill s={x.ok ? 'succeeded' : 'failed'} /> {text(x.name)}
                            {' · '}
                            {text(x.detail)}
                        </div>
                    ))}
                </Card>
            )}
        </div>
    );
}
export { GitLabSettings };
