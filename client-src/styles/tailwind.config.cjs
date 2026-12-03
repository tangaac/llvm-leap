// Tailwind 配置（v3，纯 JS 管道）。
//
// 平台说明：Tailwind v4 依赖 lightningcss / @tailwindcss-oxide 原生二进制，上游未发布
// linux-loong64 产物，本仓库需在 loong64 上可复现构建，故采用 v3。工具类到设计令牌的
// 映射与 v4 `@theme inline` 等价：颜色值直接引用现有 CSS 变量链
// （--wb-* → --dsw-alias-* → 兜底值），深浅主题随宿主自动跟随，不引入硬编码颜色。
// 若上游发布 loong64 二进制，可平滑升级 v4 并保持同一套令牌名。
module.exports = {
    content: ['client-src/**/*.{jsx,js}'],
    corePlugins: {
        // 宿主页面共享 DOM：禁用全局 reset，避免污染 DSH 宿主与其他面板。
        preflight: false,
    },
    theme: {
        extend: {
            colors: {
                // 文本
                ink: 'var(--wb-ink, var(--dsw-alias-label-primary, #192437))',
                muted: 'var(--wb-muted, var(--dsw-alias-label-secondary, #576479))',
                caption: 'var(--wb-muted, var(--laep-fg3, var(--dsw-alias-label-tertiary, #667387)))',
                link: 'var(--wb-accent, var(--laep-link, var(--dsw-alias-link, #315cc9)))',
                // 面
                paper: 'var(--wb-paper, var(--dsw-alias-bg-module-platform, #ffffff))',
                inset: 'var(--wb-inset, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08)))',
                skeleton: 'var(--wb-skeleton, var(--dsw-alias-bg-skeleton, rgba(128,128,128,.1)))',
                // 描边
                line: 'var(--wb-line, var(--dsw-alias-border-l1, rgba(128,128,128,.14)))',
                'line-strong': 'var(--wb-line-strong, var(--dsw-alias-border-l2, rgba(128,128,128,.22)))',
                'line-strongest': 'var(--dsw-alias-border-l3, rgba(128,128,128,.32))',
                // 语义色（soft 为配套底色，替代 opacity 修饰符——var() 颜色无法做 alpha 混合）
                accent: 'var(--wb-accent, var(--laep-accent, var(--dsw-alias-state-business-primary, #315cc9)))',
                'accent-soft': 'var(--wb-accent-bg, var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.16)))',
                ok: 'var(--wb-ok, var(--laep-ok, var(--dsw-alias-state-success-primary, #167651)))',
                'ok-soft': 'var(--wb-ok-bg, rgba(21,115,78,.11))',
                warn: 'var(--wb-attention, var(--laep-warn, var(--dsw-alias-state-warn-primary, #9a580d)))',
                'warn-soft': 'var(--wb-attention-bg, rgba(154,88,13,.11))',
                err: 'var(--wb-error, var(--laep-err, var(--dsw-alias-state-error-primary, #ad3734)))',
                'err-soft': 'var(--wb-error-bg, rgba(179,52,52,.1))',
                violet: 'var(--dsw-alias-state-done-primary, #8b5cf6)',
                idle: 'var(--wb-muted, var(--laep-idle, var(--dsw-alias-state-idle-primary, #667387)))',
                // 交互态背景
                hover: 'var(--wb-hover, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.1)))',
                active: 'var(--wb-accent-bg, var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.16)))',
            },
            borderRadius: {
                card: '10px',
                inner: '7px',
                chip: '5px',
                modal: '12px',
            },
            fontFamily: {
                sans: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif',
                mono: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace',
            },
            fontSize: {
                title: ['22px', { lineHeight: '1.28', letterSpacing: '-0.3px', fontWeight: '680' }],
                section: ['14px', { lineHeight: '1.4', fontWeight: '650' }],
                body: ['13px', { lineHeight: '1.6' }],
                meta: ['12px', { lineHeight: '1.5' }],
                label: ['11px', { lineHeight: '1.4', letterSpacing: '0.2px', fontWeight: '600' }],
                mono: ['12px', { lineHeight: '1.55' }],
            },
        },
    },
    plugins: [],
};
