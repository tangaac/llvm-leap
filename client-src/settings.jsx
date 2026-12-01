import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Field, PrimInput, Card, Pill, PrimButton } from './components.jsx';
import { inputStyle, FS, T } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';
import { GitLabSettings } from './gitlab-settings.jsx';

function Settings() {
    const {
        cc,
        gitlabConfig,
        narrow,
        automation,
        act,
        setAutomation,
        settingsSection,
        setSettingsSection,
    } = useWorkspace();
    const { text, lang } = useLanguage();
    const { api } = useHost();
    const paused = !!cc?.pipeline?.paused;
    const modelFields = ['gate', 'worker', 'checker'].map((k) => (
        <Field key={k} label={'Model route · ' + k}>
            <PrimInput
                name={'model_' + k}
                defaultValue={gitlabConfig?.entries?.['model_' + k]?.value ?? ''}
                placeholder="provider/model@reasoning"
            />
        </Field>
    ));
    const notifyFields = [
        <Field key="Email recipient" label="Email recipient">
            <PrimInput
                name="notify_email_to"
                defaultValue={gitlabConfig?.entries?.notify_email_to?.value ?? ''}
            />
        </Field>,
        <Field key="Email sender" label="Email sender">
            <PrimInput
                name="notify_email_from"
                defaultValue={gitlabConfig?.entries?.notify_email_from?.value ?? ''}
            />
        </Field>,
        <Field key="IM webhook URL" label="IM webhook URL">
            <PrimInput
                name="imWebhookUrl"
                defaultValue={gitlabConfig?.entries?.imWebhookUrl?.value ?? ''}
                placeholder="留空禁用"
            />
        </Field>,
        <Field key="IM platform" label="IM platform">
            <select
                name="imWebhookKind"
                defaultValue={gitlabConfig?.entries?.imWebhookKind?.value ?? 'feishu'}
                style={inputStyle}
            >
                <option value="feishu">Feishu</option>
                <option value="dingtalk">DingTalk</option>
                <option value="wecom">WeCom</option>
            </select>
        </Field>,
    ];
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
                            <b style={{ fontSize: FS.title }}>Automatic Issue Scanning</b>
                            <div style={{ fontSize: FS.hint, color: T.fg3 }}>
                                {text('允许定时任务扫描 LLVM 上游')}
                            </div>
                        </div>
                        <Pill s={automation.issue_scan_enabled ? 'enabled' : 'disabled'} />
                        <PrimButton
                            onClick={() =>
                                act('automation:scan', async () => {
                                    const x = await api('automation', {
                                        body: {
                                            issue_scan_enabled: !automation.issue_scan_enabled,
                                        },
                                    });
                                    setAutomation(x);
                                    return x;
                                })
                            }
                        >
                            {text(automation.issue_scan_enabled ? '关闭' : '开启')}
                        </PrimButton>
                    </div>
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
                        {text('手动触发不受自动化开关限制。Pipeline 暂停状态：')}
                        <Pill s={paused ? 'paused' : 'running'} />
                        <PrimButton
                            onClick={() =>
                                act('automation:pipeline', () =>
                                    api('pipeline/' + (paused ? 'resume' : 'pause'), {
                                        body: {},
                                    }),
                                )
                            }
                        >
                            {text(paused ? '恢复 Pipeline' : '暂停 Pipeline')}
                        </PrimButton>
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
            <Card title="Agent Model Routing">
                <form
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const f = new FormData(e.target);
                        await act('settings:model-routing', () =>
                            api('integrations/gitlab/config', {
                                body: {
                                    values: {
                                        model_gate: f.get('model_gate'),
                                        model_worker: f.get('model_worker'),
                                        model_checker: f.get('model_checker'),
                                    },
                                },
                            }),
                        );
                    }}
                >
                    {text(modelFields)}
                    <PrimButton variant="primary" type="submit">
                        {text('保存模型路由')}
                    </PrimButton>
                </form>
            </Card>
            <Card title="Notifications">
                <form
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const f = new FormData(e.target);
                        await act('settings:notifications', () =>
                            api('integrations/gitlab/config', {
                                body: {
                                    values: {
                                        notify_email_to: f.get('notify_email_to'),
                                        notify_email_from: f.get('notify_email_from'),
                                        imWebhookUrl: f.get('imWebhookUrl'),
                                        imWebhookKind: f.get('imWebhookKind'),
                                    },
                                },
                            }),
                        );
                    }}
                >
                    {text(notifyFields)}
                    <PrimButton variant="primary" type="submit">
                        {text('保存通知配置')}
                    </PrimButton>
                </form>
            </Card>
            <Card title={'Runtime & Safety'}>
                <div style={{ fontSize: 11, color: T.fg3 }}>
                    {text(
                        'Agent 执行只允许通过 DSH Harness Tool Context。HTTP API 不执行 Agent。GitHub 上游保持只读；远程 GitLab 写操作仍受现有 Pipeline 写前队列和配置策略约束。',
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
