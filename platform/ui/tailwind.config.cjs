// LAEP 独立控制台 Tailwind 配置（v3 纯 JS 管道，平台说明同 client-src/styles/tailwind.config.cjs）。
//
// 与 DSH 客户端不同：控制台是自持整页，无宿主共享 DOM，因此保留手写的全局元素规则
// （:root 变量、body/button/h1 等 reset）作为 base 层；preflight 仍关闭以沿用既有 reset。
// 语义类放入 components 层，工具类（utilities 层）可逐步替换模板字符串中的类名。
module.exports = {
    content: ['platform/ui/**/*.{js,html}'],
    corePlugins: {
        preflight: false,
    },
    theme: {
        extend: {
            colors: {
                ink: 'var(--ink)',
                muted: 'var(--muted)',
                canvas: 'var(--canvas)',
                paper: 'var(--paper)',
                inset: 'var(--inset)',
                line: 'var(--line)',
                'line-strong': 'var(--line-strong)',
                hover: 'var(--hover)',
                rail: 'var(--rail)',
                'rail-ink': 'var(--rail-ink)',
                'rail-muted': 'var(--rail-muted)',
                'rail-line': 'var(--rail-line)',
                'rail-hover': 'var(--rail-hover)',
                'rail-current': 'var(--rail-current)',
                accent: 'var(--accent)',
                'accent-contrast': 'var(--accent-contrast)',
                focus: 'var(--focus)',
                attention: 'var(--attention)',
                'attention-bg': 'var(--attention-bg)',
                good: 'var(--good)',
                'good-bg': 'var(--good-bg)',
                danger: 'var(--danger)',
                'danger-bg': 'var(--danger-bg)',
                'badge-ink': 'var(--badge-ink)',
                'badge-bg': 'var(--badge-bg)',
                'code-bg': 'var(--code-bg)',
                'card-alt': 'var(--card-alt)',
                'diff-add-bg': 'var(--diff-add-bg)',
                'diff-add-ink': 'var(--diff-add-ink)',
                'diff-del-bg': 'var(--diff-del-bg)',
                'diff-del-ink': 'var(--diff-del-ink)',
                'diff-hunk-bg': 'var(--diff-hunk-bg)',
                'diff-hunk-ink': 'var(--diff-hunk-ink)',
            },
        },
    },
    plugins: [],
};
