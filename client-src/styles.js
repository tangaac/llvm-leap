// 设计令牌：颜色全部走 DSH 宿主主题变量，深浅主题自动跟随；兜底值只在宿主未注入时生效。
const T = {
    fg: 'var(--dsw-alias-label-primary, #e7e9ee)',
    fg2: 'var(--dsw-alias-label-secondary, #9aa2ad)',
    fg3: 'var(--laep-fg3, var(--dsw-alias-label-tertiary, #7a818c))',
    caption: 'var(--dsw-alias-label-caption, #7a818c)',
    link: 'var(--laep-link, var(--dsw-alias-link, #7aaaff))',
    surface: 'var(--dsw-alias-bg-module-platform, rgba(128,128,128,.07))',
    surfaceInset: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.10))',
    skeleton: 'var(--dsw-alias-bg-skeleton, rgba(128,128,128,.08))',
    hairline: 'var(--dsw-alias-border-l1, rgba(128,128,128,.13))',
    border: 'var(--dsw-alias-border-l2, rgba(128,128,128,.22))',
    borderStrong: 'var(--dsw-alias-border-l3, rgba(128,128,128,.3))',
    layer1: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.10))',
    layer2: 'var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.16))',
    hover: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))',
    active: 'var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.2))',
    accent: 'var(--laep-accent, var(--dsw-alias-state-business-primary, #6f9dff))',
    ok: 'var(--laep-ok, var(--dsw-alias-state-success-primary, #3bd584))',
    warn: 'var(--laep-warn, var(--dsw-alias-state-warn-primary, #f7ad31))',
    err: 'var(--laep-err, var(--dsw-alias-state-error-primary, #f25a5a))',
    violet: 'var(--dsw-alias-state-done-primary, #a78bfa)',
    idle: 'var(--laep-idle, var(--dsw-alias-state-idle-primary, #9aa2ad))',
};

const mono = {
    font: '12px ui-monospace, SFMono-Regular, Menlo, monospace',
    overflowWrap: 'anywhere',
};

const R = { card: 10, inner: 8, chip: 4, modal: 12 };
const PAD = { row: '11px 0', rowSub: '8px 0' };
const FS = { title: 13, meta: 12, hint: 11 };

const TYPO = {
    pageTitle: { fontSize: 20, lineHeight: 1.3, fontWeight: 600, letterSpacing: -0.2 },
    sectionTitle: { fontSize: 13, lineHeight: 1.4, fontWeight: 600 },
    body: { fontSize: 13, lineHeight: 1.6 },
    meta: { fontSize: 12, lineHeight: 1.5 },
    label: { fontSize: 11, lineHeight: 1.4, fontWeight: 600, letterSpacing: 0.3 },
    mono: { fontSize: 12, lineHeight: 1.6, fontFamily: mono.font, overflowWrap: 'anywhere' },
};

// 状态单一真源：颜色、字形（双编码）、中英文标签集中维护，避免多表漂移。
const STATUS_META = {
    pending: { color: T.idle, zh: '待执行', en: 'Pending' },
    ready: { color: T.accent, zh: '就绪', en: 'Ready' },
    queued: { color: T.accent, zh: '排队中', en: 'Queued' },
    running: { color: T.accent, pulse: true, zh: '执行中', en: 'Running' },
    processing: { color: T.accent, pulse: true, zh: '处理中', en: 'Processing' },
    dispatching: { color: T.accent, pulse: true, zh: '分发中', en: 'Dispatching' },
    waiting_human: { color: T.warn, glyph: '!', zh: '等待人工', en: 'Needs review' },
    paused: { color: T.warn, zh: '已暂停', en: 'Paused' },
    retry_wait: { color: T.warn, zh: '等待重试', en: 'Retry pending' },
    inconclusive: { color: T.warn, glyph: '!', zh: '结论待定', en: 'Inconclusive' },
    changes_requested: { color: T.warn, glyph: '!', zh: '要求修改', en: 'Changes requested' },
    succeeded: { color: T.ok, glyph: '✓', zh: '完成', en: 'Succeeded' },
    delivered: { color: T.ok, glyph: '✓', zh: '已投递', en: 'Delivered' },
    passed: { color: T.ok, glyph: '✓', zh: '通过', en: 'Passed' },
    approved: { color: T.ok, glyph: '✓', zh: '已批准', en: 'Approved' },
    accepted: { color: T.ok, zh: '已受理', en: 'Accepted' },
    resolved: { color: T.ok, glyph: '✓', zh: '已解决', en: 'Resolved' },
    done: { color: T.ok, glyph: '✓', zh: '完成', en: 'Done' },
    enabled: { color: T.ok, glyph: '✓', zh: '已开启', en: 'Enabled' },
    disabled: { color: T.idle, zh: '已关闭', en: 'Disabled' },
    active: { color: T.accent, zh: '进行中', en: 'Active' },
    submitted: { color: T.accent, zh: '已提交', en: 'Submitted' },
    failed: { color: T.err, glyph: '✕', zh: '失败', en: 'Failed' },
    rejected: { color: T.err, glyph: '✕', zh: '拒绝', en: 'Rejected' },
    blocked: { color: T.err, glyph: '✕', zh: '阻塞', en: 'Blocked' },
    dead: { color: T.err, glyph: '✕', zh: '已死信', en: 'Dead-lettered' },
    open: { color: T.err, glyph: '✕', zh: '未解决', en: 'Open' },
    cancelled: { color: T.idle, zh: '已取消', en: 'Cancelled' },
    skipped: { color: T.idle, zh: '跳过', en: 'Skipped' },
    archived: { color: T.idle, zh: '已归档', en: 'Archived' },
    draft: { color: T.idle, zh: '草稿', en: 'Draft' },
    new: { color: T.fg2, zh: '新建', en: 'New' },
    wont_fix: { color: T.idle, zh: '不修', en: "Won't fix" },
    false_positive: { color: T.idle, zh: '误报', en: 'False positive' },
    accepted_risk: { color: T.warn, zh: '接受风险', en: 'Accepted risk' },
    misfire_skipped: { color: T.idle, zh: '已跳过过期执行', en: 'Misfire skipped' },
    never: { color: T.idle, zh: '从未执行', en: 'Never run' },
    'not-runnable': { color: T.idle, zh: '不可执行', en: 'Not runnable' },
    gate_ready: { color: T.ok, glyph: '✓', zh: '就绪', en: 'Ready' },
    gate_blocked: { color: T.warn, glyph: '!', zh: '受阻', en: 'Blocked' },
};

const KIND_META = {
    bug: { zh: 'Bug', en: 'Bug' },
    feature: { zh: '功能', en: 'Feature' },
    review: { zh: '评审', en: 'Review' },
    performance: { zh: '性能', en: 'Performance' },
    research: { zh: '调研', en: 'Research' },
    ci_failure: { zh: 'CI 故障', en: 'CI failure' },
    docs: { zh: '文档', en: 'Docs' },
    tech_debt: { zh: '技术债', en: 'Tech debt' },
};

// P3 用次级文字色而不是 idle 色：idle 在深色主题下对比度不足。
const PRIORITY_META = {
    P0: {
        color: T.err,
        zh: '紧急',
        zhDesc: '核心构建或大范围代码生成错误，或安全问题；立即处理。',
        en: 'Emergency',
        enDesc: 'Core builds or widespread code generation are broken, or a security issue; act immediately.',
    },
    P1: {
        color: T.warn,
        zh: '高',
        zhDesc: '常见路径上的错误代码生成、崩溃或关键功能回归；优先处理。',
        en: 'High',
        enDesc: 'Wrong code generation, crashes, or critical regressions on common paths; prioritize.',
    },
    P2: {
        color: T.accent,
        zh: '普通',
        zhDesc: '影响有限且有规避方案的一般缺陷；按计划处理。',
        en: 'Normal',
        enDesc: 'Limited impact with a workaround; handle in the normal plan.',
    },
    P3: {
        color: T.fg2,
        zh: '低',
        zhDesc: '低影响问题、文档或改进建议；有余力时处理。',
        en: 'Low',
        enDesc: 'Low impact, documentation, or improvement request; handle when capacity allows.',
    },
};

const SEV_COLOR = { critical: T.err, high: T.err, medium: T.warn, low: T.fg2, info: T.fg3 };

const inputStyle = {
    background: T.surfaceInset,
    border: `1px solid ${T.border}`,
    borderRadius: R.inner,
    color: T.fg,
    padding: '6px 9px',
    font: 'inherit',
    width: '100%',
    boxSizing: 'border-box',
};

// kind: primary / danger / outline / text
function btnBase(kind) {
    const isPrimary = kind === 'primary';
    const isDanger = kind === 'danger';
    const isText = kind === 'text';
    return {
        border: `1px solid ${isPrimary || isText ? 'transparent' : isDanger ? T.err : T.border}`,
        cursor: 'pointer',
        borderRadius: R.inner,
        padding: isText ? '3px 5px' : '5px 12px',
        font: 'inherit',
        fontSize: 12,
        background: isPrimary ? 'var(--dsw-alias-button-info-fill, #4168e6)' : 'transparent',
        color: isPrimary
            ? 'var(--dsw-alias-label-on-color, #fff)'
            : isDanger
              ? T.err
              : isText
                ? T.link
                : T.fg,
        transition: 'background-color 120ms ease-out, border-color 120ms ease-out',
    };
}

const NODE = {
    background: T.surfaceInset,
    border: `1px solid ${T.hairline}`,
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
    TYPO,
    STATUS_META,
    KIND_META,
    PRIORITY_META,
    SEV_COLOR,
    inputStyle,
    btnBase,
    NODE,
};
