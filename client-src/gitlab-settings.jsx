import React, { useState } from 'react';
import { FS, T, PAD, inputStyle } from './styles.js';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { PrimButton, Pill, Card, Section, Field, PrimInput, EmptyState } from './components.jsx';
import { useHost } from './host.jsx';

function GitLabSettings() {
    const { gitlabConfig, act, narrow, busy, say } = useWorkspace();
    const { api } = useHost();
    const { bi } = useLanguage();
    const [gitlabTest, setGitlabTest] = useState(null);
    const [gitlabProjects, setGitlabProjects] = useState([]);
    const [mergeRequests, setMergeRequests] = useState([]);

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
            say(bi('GitLab 数据已刷新', 'GitLab data refreshed'));
        } catch (error) {
            say(error.message);
        }
    };

    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                gap: 16,
            }}
        >
            <Card title={bi('GitLab 项目连接', 'GitLab project connection')}>
                <form onSubmit={save}>
                    <Field
                        label="GitLab URL"
                        hint={bi('内部 GitLab 站点地址', 'Internal GitLab instance URL')}
                    >
                        <PrimInput name="gitlabUrl" defaultValue={value('gitlabUrl')} required />
                    </Field>
                    <Field
                        label="Project Path"
                        hint={bi(
                            '用于读取项目和 Merge Request',
                            'Used to read projects and Merge Requests',
                        )}
                    >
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
                        <Field label={bi('可访问项目', 'Accessible projects')}>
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
                                        {project.path_with_namespace}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <PrimButton variant="primary" type="submit" disabled={busy != null}>
                            {bi('保存连接配置', 'Save connection settings')}
                        </PrimButton>
                        <PrimButton
                            disabled={busy != null}
                            onClick={() =>
                                act('gitlab:test', async () => {
                                    const result = await api('integrations/gitlab/test', {
                                        body: {},
                                    });
                                    setGitlabTest(result);
                                    return {
                                        summary: bi('连接测试完成', 'Connection test completed'),
                                    };
                                })
                            }
                        >
                            {bi('测试连接', 'Test connection')}
                        </PrimButton>
                    </div>
                </form>
            </Card>

            <Card title="GitLab Personal Access Token">
                <div style={{ fontSize: FS.hint, color: T.fg3, marginBottom: 8 }}>
                    {bi('当前 Token：', 'Current token: ') +
                        (gitlabConfig?.token?.masked ?? bi('未配置', 'Not configured'))}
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
                        label={bi('更新 Personal Access Token', 'Update Personal Access Token')}
                        hint={bi(
                            '需要读取项目与 Merge Request 的权限；Token 写入 ~/.laep-gitlab-token（0600），界面只显示掩码。',
                            'Token needs project and Merge Request read access. It is saved to ~/.laep-gitlab-token (0600) and only shown masked.',
                        )}
                    >
                        <PrimInput name="token" type="password" required placeholder="glpat-…" />
                    </Field>
                    <PrimButton variant="primary" type="submit" disabled={busy != null}>
                        {bi('安全保存 Token', 'Save token securely')}
                    </PrimButton>
                </form>
                {gitlabTest && (
                    <div style={{ marginTop: 10, fontSize: FS.meta }}>
                        <Pill s={gitlabTest.ok ? 'succeeded' : 'failed'} />{' '}
                        {gitlabTest.project ?? bi('GitLab 连接测试', 'GitLab connection test')}
                    </div>
                )}
            </Card>

            <Section
                title="Merge Requests"
                count={mergeRequests.length}
                style={{ gridColumn: '1 / -1' }}
                extra={
                    <PrimButton variant="text" disabled={busy != null} onClick={refreshGitLab}>
                        {bi('刷新 GitLab 数据', 'Refresh GitLab data')}
                    </PrimButton>
                }
            >
                {mergeRequests.length ? (
                    mergeRequests.slice(0, 30).map((request) => (
                        <div
                            key={request.id}
                            style={{
                                borderTop: `1px solid ${T.hairline}`,
                                padding: PAD.rowSub,
                                fontSize: FS.meta,
                                display: 'flex',
                                justifyContent: 'space-between',
                                gap: 10,
                            }}
                        >
                            <a
                                href={request.web_url}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: T.link }}
                            >
                                {`!${request.iid} ${request.title}`}
                            </a>
                            <span style={{ color: T.fg3 }}>{request.state}</span>
                        </div>
                    ))
                ) : (
                    <EmptyState>
                        {bi('没有已加载的 Merge Request。', 'No Merge Requests loaded.')}
                    </EmptyState>
                )}
            </Section>
        </div>
    );
}

export { GitLabSettings };
