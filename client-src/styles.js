const T = {
    fg: 'var(--dsw-alias-label-primary, #e7e9ee)',
    fg2: 'var(--dsw-alias-label-secondary, #9aa2ad)',
    fg3: 'var(--dsw-alias-label-tertiary, #7a818c)',
    link: 'var(--dsw-alias-link, #7aaaff)',
    border: 'var(--dsw-alias-border-l2, rgba(128,128,128,.22))',
    borderSoft: 'var(--dsw-alias-border-l1, rgba(128,128,128,.13))',
    layer1: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.08))',
    layer2: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.14))',
    hover: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))',
    accent: 'var(--dsw-alias-state-business-primary, #6f9dff)',
    ok: 'var(--dsw-alias-state-success-primary, #3bd584)',
    warn: 'var(--dsw-alias-state-warn-primary, #f7ad31)',
    err: 'var(--dsw-alias-state-error-primary, #f25a5a)',
    violet: 'var(--dsw-alias-state-done-primary, #a78bfa)',
};

const mono = {
    font: '12px ui-monospace, SFMono-Regular, Menlo, monospace',
    overflowWrap: 'anywhere',
};

// 统一视觉规格（docs/laep-design/14-ui-visual-consistency-checklist.md §2）：
// 圆角四档 / 列表行 padding 两档 / 字号三级，替代原先散布的魔法数。
const R = { card: 10, inner: 8, chip: 4, modal: 12 }; // Pill 的 10 是胶囊高度特例，不入表
const PAD = { row: '11px 0', rowSub: '8px 0' }; // 主列表行 / 卡内次级行
const FS = { title: 13, meta: 11, hint: 10 }; // 行头 / 说明与元信息 / 辅助小字

// status → color + 中文标签
const STATUS = {
    queued: ['排队中', T.fg3],
    pending: ['待执行', T.fg3],
    ready: ['就绪', T.ext || T.fg2],
    running: ['执行中', T.accent],
    waiting_human: ['等待人工', T.warn],
    succeeded: ['完成', T.ok],
    failed: ['失败', T.err],
    cancelled: ['已取消', T.fg3],
    skipped: ['跳过', T.fg3],
    paused: ['已暂停', T.warn],
    'not-runnable': ['不可执行', T.fg3],
    new: ['新建', T.fg2],
    accepted: ['已受理', T.accent],
    active: ['进行中', T.accent],
    blocked: ['阻塞', T.err],
    done: ['完成', T.ok],
    submitted: ['已提交', T.accent],
    changes_requested: ['要求修改', T.err],
    rejected: ['拒绝', T.err],
    passed: ['通过', T.ok],
    approved: ['已批准', T.ok],
    open: ['未解决', T.err],
    resolved: ['已解决', T.ok],
    wont_fix: ['不修', T.fg3],
    false_positive: ['误报', T.fg3],
    accepted_risk: ['接受风险', T.warn],
    gate_ready: ['READY', T.ok],
    gate_blocked: ['BLOCKED', T.warn],
};
const KIND_LABEL = {
    bug: 'Bug',
    feature: '功能',
    review: '评审',
    performance: '性能',
    research: '调研',
    ci_failure: 'CI 故障',
    docs: '文档',
    tech_debt: '技术债',
};
const PRIO_COLOR = { P0: T.err, P1: T.warn, P2: T.accent, P3: T.fg3 };
const PRIORITY_META = {
    P0: [
        '紧急',
        '核心构建或大范围代码生成错误，或安全问题；立即处理。',
        'Emergency',
        'Core builds or widespread code generation are broken, or a security issue; act immediately.',
    ],
    P1: [
        '高',
        '常见路径上的错误代码生成、崩溃或关键功能回归；优先处理。',
        'High',
        'Wrong code generation, crashes, or critical regressions on common paths; prioritize.',
    ],
    P2: [
        '普通',
        '影响有限且有规避方案的一般缺陷；按计划处理。',
        'Normal',
        'Limited impact with a workaround; handle in the normal plan.',
    ],
    P3: [
        '低',
        '低影响问题、文档或改进建议；有余力时处理。',
        'Low',
        'Low impact, documentation, or improvement request; handle when capacity allows.',
    ],
};
const SEV_COLOR = { critical: T.err, high: T.err, medium: T.warn, low: T.fg2, info: T.fg3 };

const inputStyle = {
    background: T.layer1,
    border: `1px solid ${T.border}`,
    borderRadius: R.inner,
    color: T.fg,
    padding: '6px 9px',
    font: 'inherit',
    width: '100%',
    boxSizing: 'border-box',
};
function btnBase(kind) {
    return {
        border: `1px solid ${kind === 'primary' ? 'transparent' : T.border}`,
        cursor: 'pointer',
        borderRadius: R.inner,
        padding: '5px 12px',
        font: 'inherit',
        fontSize: 12,
        background: kind === 'primary' ? T.accent : kind === 'danger' ? 'transparent' : T.layer1,
        color: kind === 'primary' ? '#fff' : T.fg,
    };
}

const NODE = {
    background: T.layer1,
    border: `1px solid ${T.borderSoft}`,
    borderRadius: R.inner,
    padding: '8px 10px',
    minWidth: 130,
    flex: '1 1 130px',
};

export {
    T,
    mono,
    R,
    PAD,
    FS,
    STATUS,
    KIND_LABEL,
    PRIO_COLOR,
    PRIORITY_META,
    SEV_COLOR,
    inputStyle,
    btnBase,
    NODE,
};
