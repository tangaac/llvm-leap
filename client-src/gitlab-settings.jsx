import React from 'react';
import { FS, T, PAD, inputStyle } from './styles.js';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { PrimButton, Pill, Card, Field, PrimInput, EmptyState } from './components.jsx';
import { useHost } from './host.jsx';

function GitLabSettings() {
    const {
        gitlabConfig,
        act,
        narrow,
        busy,
        gitlabProjects = [],
        setGitlabProjects,
        mergeRequests = [],
        setMergeRequests,
        gitlabTest,
        setGitlabTest,
        say,
    } = useWorkspace();
    const { api } = useHost();
    const { text } = useLanguage();
    const entries = gitlabConfig?.entries ?? {};
    const value = (key) => entries[key]?.value ?? '';

    const save = async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        await act('gitlab:config', () =>
            api('integrations/gitlab/config', {
                body: {
                    values: {
                        gitlabUrl: form.get('gitlabUrl'),
                        gitlabProject: form.get('gitlabProject'),
                        gitlabTargetBranch: form.get('gitlabTargetBranch'),
                    },
                },
            }),
        );
    };

    const refreshGitLab = async () => {
        try {
            const [projects, requests] = await Promise.all([
                api('integrations/gitlab/projects'),
                api('integrations/gitlab/merge-requests'),
            ]);
            setGitlabProjects(projects);
            setMergeRequests(requests);
            say('GitLab 数据已刷新');
        } catch (error) {
            say(error.message);
        }
    };

    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                gap: 12,
            }}
        >
            <Card title="GitLab 项目连接">
                <form onSubmit={save}>
                    <Field label="GitLab URL" hint="内部 GitLab 站点地址">
                        <PrimInput name="gitlabUrl" defaultValue={value('gitlabUrl')} required />
                    </Field>
                    <Field label="Project Path" hint="用于读取项目和 Merge Request">
                        <PrimInput
                            name="gitlabProject"
                            defaultValue={value('gitlabProject')}
                            required
                        />
                    </Field>
                    <Field label="Target Branch">
                        <PrimInput
                            name="gitlabTargetBranch"
                            defaultValue={value('gitlabTargetBranch')}
                        />
                    </Field>
                    {gitlabProjects.length > 0 && (
                        <Field label="可访问项目">
                            <select
                                style={inputStyle}
                                value={value('gitlabProject')}
                                onChange={(event) =>
                                    act('gitlab:project', () =>
                                        api('integrations/gitlab/config', {
                                            body: {
                                                values: { gitlabProject: event.target.value },
                                            },
                                        }),
                                    )
                                }
                            >
                                {gitlabProjects.map((project) => (
                                    <option key={project.id} value={project.path_with_namespace}>
                                        {text(project.path_with_namespace)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <PrimButton variant="primary" type="submit" disabled={busy != null}>
                            {text('保存连接配置')}
                        </PrimButton>
                        <PrimButton
                            disabled={busy != null}
                            onClick={() =>
                                act('gitlab:test', async () => {
                                    const result = await api('integrations/gitlab/test', {
                                        body: {},
                                    });
                                    setGitlabTest(result);
                                    return { summary: '连接测试完成' };
                                })
                            }
                        >
                            {text('测试连接')}
                        </PrimButton>
                    </div>
                </form>
            </Card>

            <Card title="GitLab Personal Access Token">
                <div style={{ fontSize: FS.hint, color: T.fg3, marginBottom: 8 }}>
                    {text('当前 Token：' + (gitlabConfig?.token?.masked ?? '未配置'))}
                </div>
                <form
                    onSubmit={async (event) => {
                        event.preventDefault();
                        const formElement = event.currentTarget;
                        const form = new FormData(formElement);
                        await act('gitlab:token', () =>
                            api('integrations/gitlab/token', {
                                body: { token: form.get('token') },
                            }),
                        );
                        formElement.reset();
                    }}
                >
                    <Field
                        label="更新 Personal Access Token"
                        hint="需要读取项目与 Merge Request 的权限；Token 写入 ~/.laep-gitlab-token（0600），界面只显示掩码。"
                    >
                        <PrimInput name="token" type="password" required placeholder="glpat-…" />
                    </Field>
                    <PrimButton variant="primary" type="submit" disabled={busy != null}>
                        {text('安全保存 Token')}
                    </PrimButton>
                </form>
                {gitlabTest && (
                    <div style={{ marginTop: 10, fontSize: FS.meta }}>
                        <Pill s={gitlabTest.ok ? 'succeeded' : 'failed'} />{' '}
                        {text(gitlabTest.project ?? 'GitLab 连接测试')}
                    </div>
                )}
            </Card>

            <Card
                title="Merge Requests"
                style={{ gridColumn: '1 / -1' }}
                extra={
                    <PrimButton disabled={busy != null} onClick={refreshGitLab}>
                        {text('刷新 GitLab 数据')}
                    </PrimButton>
                }
            >
                {mergeRequests.length ? (
                    mergeRequests.slice(0, 30).map((request) => (
                        <div
                            key={request.id}
                            style={{
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: PAD.rowSub,
                                fontSize: FS.meta,
                            }}
                        >
                            <a
                                href={request.web_url}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: T.link }}
                            >
                                {text('!' + request.iid + ' ' + request.title)}
                            </a>
                            <span style={{ float: 'right' }}>{text(request.state)}</span>
                        </div>
                    ))
                ) : (
                    <EmptyState>{text('没有已加载的 Merge Request。')}</EmptyState>
                )}
            </Card>
        </div>
    );
}

export { GitLabSettings };
