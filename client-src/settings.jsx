import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Card, Pill, PrimButton, TabBar } from './components.jsx';
import { FS, T } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';
import { GitLabSettings } from './gitlab-settings.jsx';

function Settings() {
    const { narrow, automation, act, setAutomation } = useWorkspace();
    const { bi } = useLanguage();
    const { api } = useHost();
    const [section, setSection] = useState('general');

    const tabs = [
        ['general', bi('平台设置', 'Platform')],
        ['gitlab', 'GitLab'],
        ['webhooks', 'Webhooks'],
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <TabBar
                tabs={tabs}
                active={section}
                onChange={setSection}
                label={bi('设置分区', 'Settings sections')}
            />
            {section !== 'general' ? (
                <GitLabSettings section={section} />
            ) : (
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                        gap: 12,
                    }}
                >
                    <Card title={bi('自动化控制', 'Automation Control')}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div style={{ flex: 1 }}>
                                    <b style={{ fontSize: FS.title }}>Automatic AI Fix</b>
                                    <div style={{ fontSize: FS.hint, color: T.fg3 }}>
                                        {bi(
                                            '允许定时任务创建并启动 AI 修复 Workflow',
                                            'Allow schedules to create and start AI-fix workflows',
                                        )}
                                    </div>
                                </div>
                                <Pill s={automation.auto_fix_enabled ? 'enabled' : 'disabled'} />
                                <PrimButton
                                    variant={automation.auto_fix_enabled ? 'outline' : 'primary'}
                                    onClick={() =>
                                        act('automation:fix', async () => {
                                            const x = await api('automation', {
                                                body: {
                                                    auto_fix_enabled: !automation.auto_fix_enabled,
                                                },
                                            });
                                            setAutomation(x);
                                            return x;
                                        })
                                    }
                                >
                                    {automation.auto_fix_enabled
                                        ? bi('关闭', 'Disable')
                                        : bi('开启', 'Enable')}
                                </PrimButton>
                            </div>
                            <div style={{ fontSize: FS.hint, color: T.fg3 }}>
                                {bi(
                                    '此开关只控制自动调度；人工启动的 Workflow 不受影响。',
                                    'This switch only controls automatic schedules; manually started Workflows are unaffected.',
                                )}
                            </div>
                        </div>
                    </Card>
                    <Card title={bi('运行时与安全边界', 'Runtime & Safety')}>
                        <div style={{ fontSize: 11, color: T.fg3, lineHeight: 1.6 }}>
                            {bi(
                                'Agent 通过 DSH Harness Tool Context 执行；HTTP API 默认不执行 Agent。GitHub 上游自动化只读；异步投递与发件箱操作统一在「可观测性」页管理。',
                                'Agents run through the DSH Harness tool context; HTTP APIs do not execute Agents by default. GitHub upstream is read-only for automation; background Outbox queue controls live under Observability.',
                            )}
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}

export { Settings };
