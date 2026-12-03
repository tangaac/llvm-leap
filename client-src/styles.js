// 设计令牌与状态元数据（数据真源）。
//
// 迁移说明：本文件原先同时承载设计令牌（T/R/PAD/FS/TYPO/mono/inputStyle/btnBase/NODE）
// 与状态数据（STATUS_META 等）。样式令牌已迁移至 styles/tailwind.css 的 @theme
// 映射与工具类（见 tailwind.config.cjs），此处仅保留 JS 数据职责：
//   - STATUS_META / KIND_META / PRIORITY_META / SEV_COLOR：状态颜色、双编码标签、字形
//   - T：动态色调引用（经 --tone / 内联 style 桥接工具类无法表达的运行时取值）
//
// --tone 桥接：动态颜色通过 CSS 变量传入 .laep-pill / .laep-chip / .laep-dot 等组件类。

const MONO_FONT = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';

const T = {
    fg: 'var(--wb-ink, var(--dsw-alias-label-primary, #192437))',
    fg2: 'var(--wb-muted, var(--dsw-alias-label-secondary, #576479))',
    fg3: 'var(--wb-muted, var(--laep-fg3, var(--dsw-alias-label-tertiary, #667387)))',
    link: 'var(--wb-accent, var(--laep-link, var(--dsw-alias-link, #315cc9)))',
    surface: 'var(--wb-paper, var(--dsw-alias-bg-module-platform, #ffffff))',
    surfaceInset: 'var(--wb-inset, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08)))',
    skeleton: 'var(--wb-skeleton, var(--dsw-alias-bg-skeleton, rgba(128,128,128,.10)))',
    hairline: 'var(--wb-line, var(--dsw-alias-border-l1, rgba(128,128,128,.14)))',
    border: 'var(--wb-line-strong, var(--dsw-alias-border-l2, rgba(128,128,128,.22)))',
    borderStrong: 'var(--dsw-alias-border-l3, rgba(128,128,128,.32))',
    layer1: 'var(--wb-inset, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08)))',
    layer2: 'var(--wb-paper, var(--dsw-alias-bg-layer-2, #20232a))',
    hover: 'var(--wb-hover, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.10)))',
    active: 'var(--wb-accent-bg, var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.16)))',
    accent: 'var(--wb-accent, var(--laep-accent, var(--dsw-alias-state-business-primary, #315cc9)))',
    ok: 'var(--wb-ok, var(--laep-ok, var(--dsw-alias-state-success-primary, #167651)))',
    warn: 'var(--wb-attention, var(--laep-warn, var(--dsw-alias-state-warn-primary, #9a580d)))',
    err: 'var(--wb-error, var(--laep-err, var(--dsw-alias-state-error-primary, #ad3734)))',
    violet: 'var(--dsw-alias-state-done-primary, #8b5cf6)',
    idle: 'var(--wb-muted, var(--laep-idle, var(--dsw-alias-state-idle-primary, #667387)))',
};

const mono = {
    fontFamily: MONO_FONT,
    fontSize: 12,
    lineHeight: 1.55,
    overflowWrap: 'anywhere',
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

export {
    MONO_FONT,
    T,
    mono,
    STATUS_META,
    KIND_META,
    PRIORITY_META,
    SEV_COLOR,
};
