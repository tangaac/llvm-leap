import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Card, Pill, PrimButton } from './components.jsx';
import { FS, T } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';
import { GitLabSettings } from './gitlab-settings.jsx';

function Settings() {
    const {
        cc,
        narrow,
        automation,
        act,
        setAutomation,
        settingsSection,
        setSettingsSection,
    } = useWorkspace();
    const { text, lang } = useLanguage();
    const { api } = useHost();
    const general = (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                gap: 12,
            }}
        >
            <Card title="Automation Control">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1 }}>
                            <b style={{ fontSize: FS.title }}>Automatic AI Fix</b>
                            <div style={{ fontSize: FS.hint, color: T.fg3 }}>
                                {text('允许定时任务创建并启动 AI 修复 Workflow')}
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
                            {text(automation.auto_fix_enabled ? '关闭' : '开启')}
                        </PrimButton>
                    </div>
                    <div style={{ fontSize: FS.hint, color: T.fg3 }}>
                        {text('此开关只控制自动调度；人工启动的 Workflow 不受影响。')}
                    </div>
                </div>
            </Card>
            <Card title="Durable Outbox">
                <div style={{ fontSize: FS.meta }}>
                    {text('待处理：')}
                    {text(cc?.counts?.pending_outbox ?? 0)}
                </div>
                <PrimButton
                    onClick={() =>
                        act('outbox:drain', () => api('outbox/drain', { body: { limit: 100 } }))
                    }
                >
                    {text('立即处理事件队列')}
                </PrimButton>
                <div style={{ fontSize: 11, color: T.fg3, marginTop: 8 }}>
                    {text('Outbox 使用持久化状态、租约和指数退避；仅处理已注册的内部事件类型。')}
                </div>
            </Card>
            <Card title={'Runtime & Safety'}>
                <div style={{ fontSize: 11, color: T.fg3 }}>
                    {text(
                        'Agent 通过 DSH Harness Tool Context 执行；HTTP API 不执行 Agent。GitHub 上游自动化只读。',
                    )}
                </div>
            </Card>
        </div>
    );
    const tabs = [
        ['general', lang === 'zh' ? '平台设置' : 'Platform'],
        ['gitlab', lang === 'zh' ? 'GitLab 审阅平台' : 'GitLab Review Platform'],
    ];
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
                role="tablist"
                aria-label={lang === 'zh' ? '设置分区' : 'Settings sections'}
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    borderBottom: `1px solid ${T.borderSoft}`,
                    paddingBottom: 8,
                }}
            >
                {tabs.map(([id, label]) => (
                    <PrimButton
                        key={id}
                        role="tab"
                        aria-selected={settingsSection === id}
                        variant={settingsSection === id ? 'primary' : 'outline'}
                        onClick={() => setSettingsSection(id)}
                    >
                        {text(label)}
                    </PrimButton>
                ))}
            </div>
            {settingsSection === 'gitlab' ? <GitLabSettings /> : general}
        </div>
    );
}
export { Settings };
