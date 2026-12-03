import React from 'react';

const CSS = `
.laep-workbench {
    --wb-bg: #f5f7fa;
    --wb-paper: #ffffff;
    --wb-inset: #eef2f6;
    --wb-ink: var(--dsw-alias-label-primary, #172133);
    --wb-muted: var(--dsw-alias-label-secondary, #556277);
    --wb-line: color-mix(in srgb, var(--wb-ink) 11%, transparent);
    --wb-line-strong: color-mix(in srgb, var(--wb-ink) 18%, transparent);
    --wb-hover: color-mix(in srgb, var(--wb-ink) 5%, transparent);
    --wb-skeleton: color-mix(in srgb, var(--wb-ink) 8%, transparent);
    --wb-accent: var(--dsw-alias-state-business-primary, #2c5cc5);
    --wb-accent-bg: color-mix(in srgb, var(--wb-accent) 11%, var(--wb-paper));
    --wb-attention: #9a580d;
    --wb-attention-bg: color-mix(in srgb, var(--wb-attention) 11%, var(--wb-paper));
    --wb-error: #b33434;
    --wb-error-bg: color-mix(in srgb, var(--wb-error) 10%, var(--wb-paper));
    --wb-ok: #15734e;
    --wb-ok-bg: color-mix(in srgb, var(--wb-ok) 11%, var(--wb-paper));
    --wb-shadow-card: 0 1px 2px rgba(15, 23, 42, .04);
    --wb-shadow-popover: 0 8px 24px rgba(15, 23, 42, .12), 0 1px 3px rgba(15, 23, 42, .06);
    --wb-shadow-seg: 0 1px 2px rgba(15, 23, 42, .08);
    --wb-space: clamp(16px, 2.7vw, 36px);
    display: flex;
    flex-direction: column;
    container-type: inline-size;
    position: relative;
    height: 100%;
    min-width: 0;
    color: var(--wb-ink);
    background: var(--wb-bg);
    font: 13px/1.55 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif;
}
body[data-ds-dark-theme] .laep-workbench {
    --wb-bg: #16181e;
    --wb-paper: #1e2129;
    --wb-inset: #171a21;
    --wb-ink: var(--dsw-alias-label-primary, #edf0f6);
    --wb-muted: var(--dsw-alias-label-secondary, #9da7b8);
    --wb-line: color-mix(in srgb, var(--wb-ink) 10%, transparent);
    --wb-line-strong: color-mix(in srgb, var(--wb-ink) 18%, transparent);
    --wb-hover: color-mix(in srgb, var(--wb-ink) 6%, transparent);
    --wb-skeleton: color-mix(in srgb, var(--wb-ink) 9%, transparent);
    --wb-accent: var(--dsw-alias-state-business-primary, #7aa2ff);
    --wb-accent-bg: color-mix(in srgb, var(--wb-accent) 16%, var(--wb-paper));
    --wb-attention: #f0b963;
    --wb-attention-bg: color-mix(in srgb, var(--wb-attention) 13%, var(--wb-paper));
    --wb-error: #f28482;
    --wb-error-bg: color-mix(in srgb, var(--wb-error) 13%, var(--wb-paper));
    --wb-ok: #5cc995;
    --wb-ok-bg: color-mix(in srgb, var(--wb-ok) 13%, var(--wb-paper));
    --wb-shadow-card: 0 1px 2px rgba(0, 0, 0, .24);
    --wb-shadow-popover: 0 12px 32px rgba(0, 0, 0, .48), 0 0 0 1px var(--wb-line-strong);
    --wb-shadow-seg: 0 1px 2px rgba(0, 0, 0, .34);
}
.laep-workbench *, .laep-workbench *::before, .laep-workbench *::after { box-sizing: border-box; }
.laep-workbench button, .laep-workbench summary, .laep-workbench select { touch-action: manipulation; }
.laep-workbench :is(button, summary, a, input, textarea, select):focus-visible,
.laep-create-dialog :is(button, summary, a, input, textarea, select):focus-visible {
    outline: 2px solid var(--wb-accent);
    outline-offset: 2px;
}

/* 顶部主工具栏 */
.laep-toolbar {
    padding: 0 var(--wb-space);
    min-height: 54px;
    display: flex;
    align-items: center;
    gap: 20px;
    flex: 0 0 auto;
    background: var(--wb-paper);
    border-bottom: 1px solid var(--wb-line);
    z-index: 2;
}
.laep-toolbar button, .laep-section-nav button, .laep-segments button { white-space: nowrap; }
.laep-brand, .laep-primary-nav button, .laep-section-nav button, .laep-segments button,
.laep-record, .laep-run-option, .laep-plain-button {
    color: inherit;
    border: 0;
    background: transparent;
    font: inherit;
    cursor: pointer;
}
.laep-brand {
    padding: 4px 2px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: .01em;
}
.laep-brand-glyph { display: grid; gap: 3px; width: 17px; }
.laep-brand-glyph i { display: block; height: 2.5px; border-radius: 1.5px; background: var(--wb-accent); }
.laep-brand-glyph i:nth-child(2) { width: 74%; opacity: .82; }
.laep-brand-glyph i:nth-child(3) { width: 48%; opacity: .64; }

/* 一级导航（顶栏胶囊） */
.laep-primary-nav { display: flex; align-items: center; min-width: 0; gap: 4px; }
.laep-primary-nav button {
    padding: 6px 11px;
    border-radius: 7px;
    color: var(--wb-muted);
    font-weight: 500;
    transition: background-color 120ms ease-out, color 120ms ease-out;
}
.laep-primary-nav button:hover { background: var(--wb-hover); color: var(--wb-ink); }
.laep-primary-nav button[aria-current] {
    color: var(--wb-ink);
    background: var(--wb-accent-bg);
    font-weight: 600;
}

.laep-toolbar-actions, .laep-heading-tools {
    margin-inline-start: auto;
    display: flex;
    align-items: center;
    gap: 8px;
}
.laep-utilities { position: relative; }
.laep-utilities summary {
    list-style: none;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 30px;
    height: 28px;
    padding: 0 7px;
    border: 1px solid var(--wb-line-strong);
    border-radius: 7px;
    color: var(--wb-muted);
    background: transparent;
    transition: background-color 120ms ease-out, color 120ms ease-out, border-color 120ms ease-out;
}
.laep-utilities summary:hover,
.laep-utilities[open] summary {
    background: var(--wb-hover);
    color: var(--wb-ink);
    border-color: var(--wb-line-strong);
}
.laep-utilities summary::-webkit-details-marker { display: none; }
.laep-utilities-menu {
    position: absolute;
    inset: calc(100% + 6px) 0 auto auto;
    display: grid;
    gap: 4px;
    min-width: 122px;
    padding: 6px;
    background: var(--wb-paper);
    border: 1px solid var(--wb-line-strong);
    border-radius: 9px;
    box-shadow: var(--wb-shadow-popover);
    z-index: 10;
}

/* 主内容滚动壳 */
.laep-workbench-main { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; }
.laep-page { width: 100%; max-width: 1380px; margin: auto; padding: 20px var(--wb-space) 56px; }
.laep-page-heading {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 18px;
}
.laep-page-heading h1, .laep-issue-title {
    font-size: clamp(20px, 2.5vw, 26px);
    line-height: 1.26;
    margin: 0;
    font-weight: 700;
    overflow-wrap: anywhere;
    letter-spacing: -.02em;
}

/* 二级导航（清晰底线页签，与一级顶栏、三级分段器拉开视觉层级） */
.laep-section-nav {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    margin: -4px 0 18px;
    border-bottom: 1px solid var(--wb-line);
}
.laep-section-nav button {
    padding: 8px 2px 9px;
    margin-bottom: -1px;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    color: var(--wb-muted);
    font-weight: 500;
    transition: color 120ms ease-out, border-color 120ms ease-out;
}
.laep-section-nav button:hover { color: var(--wb-ink); }
.laep-section-nav button[aria-current] {
    color: var(--wb-ink);
    border-bottom-color: var(--wb-accent);
    font-weight: 600;
}

/* 统一输入与下拉控件 */
.laep-select {
    max-width: 100%;
    font: inherit;
    font-size: 13px;
    line-height: 1.45;
    color: var(--wb-ink);
    background: var(--wb-paper);
    border: 1px solid var(--wb-line-strong);
    border-radius: 7px;
    padding: 5px 9px;
    transition: border-color 120ms ease-out, background-color 120ms ease-out;
}
.laep-select:hover { border-color: color-mix(in srgb, var(--wb-ink) 28%, transparent); }
.laep-select:focus-visible { border-color: var(--wb-accent); }
.laep-workbench .laep-input,
.laep-create-dialog .laep-input {
    background: var(--wb-paper) !important;
    border: 1px solid var(--wb-line-strong) !important;
    border-radius: 7px !important;
    color: var(--wb-ink) !important;
    padding: 6px 10px !important;
    line-height: 1.45 !important;
    box-shadow: none !important;
}
.laep-workbench .laep-input:focus,
.laep-create-dialog .laep-input:focus {
    border-color: var(--wb-accent) !important;
}

/* API 健康状态微标 */
.laep-health {
    color: var(--wb-muted);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    white-space: nowrap;
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--wb-paper);
    border: 1px solid var(--wb-line);
}
.laep-health i { display: block; width: 6px; height: 6px; border-radius: 50%; background: var(--wb-ok); }
.laep-health[data-offline=true] {
    color: var(--wb-error);
    background: var(--wb-error-bg);
    border-color: color-mix(in srgb, var(--wb-error) 30%, transparent);
}
.laep-health[data-offline=true] i { background: var(--wb-error); }

.laep-fetch-error {
    border-left: 3px solid var(--wb-error);
    border-radius: 0 8px 8px 0;
    padding: 10px 14px;
    margin-bottom: 16px;
    background: var(--wb-error-bg);
    overflow-wrap: anywhere;
}
.laep-fetch-error summary { color: var(--wb-error); cursor: pointer; font-weight: 600; }

/* 实底高对比浮层 Toast */
.laep-toast {
    position: absolute;
    z-index: 6;
    bottom: 16px;
    right: var(--wb-space);
    max-width: min(460px, calc(100% - 32px));
    padding: 10px 14px;
    background: var(--wb-paper);
    color: var(--wb-ink);
    border: 1px solid var(--wb-line-strong);
    border-left: 3px solid var(--wb-accent);
    border-radius: 9px;
    box-shadow: var(--wb-shadow-popover);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    animation: laep-toast-in 150ms ease-out;
}
@keyframes laep-toast-in {
    from { opacity: 0; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
}

/* 核心卡片容器（统一全站画布节奏） */
.laep-sheet {
    min-width: 0;
    padding: 18px 20px;
    background: var(--wb-paper);
    border: 1px solid var(--wb-line);
    border-radius: 11px;
    box-shadow: var(--wb-shadow-card);
}
.laep-sheet h2 { font-size: 15px; line-height: 1.4; margin: 0; font-weight: 600; }
.laep-sheet-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 14px;
}
.laep-muted { color: var(--wb-muted); }

/* 总览双栏 */
.laep-inbox-grid {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(240px, 1fr);
    gap: 18px;
    align-items: start;
}
.laep-inbox-side { display: grid; gap: 16px; }

/* 三级分段控制器（柔和内凹槽 + 抬起激活胶囊） */
.laep-segments {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px;
    padding: 3px;
    margin-bottom: 14px;
    background: var(--wb-inset);
    border: 1px solid var(--wb-line);
    border-radius: 8px;
    max-width: 100%;
}
.laep-segments button {
    padding: 5px 10px;
    color: var(--wb-muted);
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    transition: background-color 120ms ease-out, color 120ms ease-out, box-shadow 120ms ease-out;
}
.laep-segments button:hover { color: var(--wb-ink); }
.laep-segments button[aria-pressed=true],
.laep-segments button[aria-current] {
    background: var(--wb-paper);
    color: var(--wb-ink);
    font-weight: 600;
    box-shadow: var(--wb-shadow-seg);
}
.laep-queue-tab strong {
    font-size: 11px;
    margin-inline-start: 5px;
    font-variant-numeric: tabular-nums;
    color: var(--wb-muted);
    font-weight: 600;
}
.laep-queue-tab[data-alert=true] strong { color: var(--wb-attention); }
.laep-queue-tab[data-alert=error] strong { color: var(--wb-error); }

/* 列表行（带水平呼吸与圆角 hover 高亮） */
.laep-record {
    display: flex;
    align-items: center;
    gap: 12px;
    width: calc(100% + 20px);
    margin-inline: -10px;
    padding: 11px 10px;
    border-radius: 8px;
    text-align: start;
    border-top: 1px solid var(--wb-line);
    transition: background-color 120ms ease-out;
}
.laep-record:first-of-type { border-top-color: var(--wb-line); }
button.laep-record:hover { background: var(--wb-hover); }
.laep-record-icon {
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    color: var(--wb-attention);
    background: var(--wb-attention-bg);
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    font-size: 13px;
    font-weight: 700;
}
.laep-record-icon[data-tone=failed] {
    color: var(--wb-error);
    background: var(--wb-error-bg);
}
.laep-record-icon[data-tone=active] {
    color: var(--wb-accent);
    background: var(--wb-accent-bg);
}
.laep-record-copy { display: grid; gap: 3px; min-width: 0; flex: 1; overflow-wrap: anywhere; }
.laep-record-title { color: var(--wb-ink); font-weight: 600; line-height: 1.42; }
.laep-record-meta { color: var(--wb-muted); font-size: 12px; line-height: 1.45; }
.laep-record-action {
    flex: 0 0 auto;
    text-align: end;
    color: var(--wb-accent);
    font-size: 12px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 6px;
    transition: background-color 120ms ease-out;
}
button.laep-record:hover .laep-record-action { background: var(--wb-accent-bg); }
.laep-side-footer {
    border-top: 1px solid var(--wb-line);
    margin-top: 4px;
    padding-top: 10px;
}
.laep-record-trailing { color: var(--wb-muted); font-size: 15px; flex-shrink: 0; }
.laep-inbox-empty {
    min-height: 148px;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 6px;
    padding: 20px 12px;
    text-align: center;
    color: var(--wb-muted);
    border-top: 1px solid var(--wb-line);
}
.laep-inbox-empty strong { color: var(--wb-ink); font-size: 14px; }
.laep-metric-row { padding-block: 10px; }
.laep-metric-row strong {
    font-variant-numeric: tabular-nums;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -.01em;
}
.laep-delivery-row { flex-wrap: wrap; cursor: default; }
.laep-delivery-row a { color: var(--wb-accent); text-decoration: none; font-size: 12px; }
.laep-delivery-row a:hover { text-decoration: underline; }

/* 主从分栏（运行 / 补丁审查 / 会话） */
.laep-run-grid {
    display: grid;
    grid-template-columns: minmax(210px, .82fr) minmax(0, 2fr);
    gap: 18px;
    align-items: start;
}
.laep-run-list { min-width: 0; padding: 12px; }
.laep-run-list .laep-select { width: 100%; margin-bottom: 10px; }
.laep-run-options { max-height: min(68vh, 620px); overflow-y: auto; display: grid; gap: 3px; }
.laep-run-option {
    display: grid;
    gap: 5px;
    border-radius: 8px;
    padding: 9px 10px;
    width: 100%;
    text-align: start;
    border: 1px solid transparent;
    transition: background-color 120ms ease-out, border-color 120ms ease-out;
}
.laep-run-option:hover { background: var(--wb-hover); }
.laep-run-option[aria-current] {
    background: var(--wb-accent-bg);
    border-color: color-mix(in srgb, var(--wb-accent) 32%, transparent);
}
.laep-run-option .laep-record-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px 10px;
}

.laep-run-detail .laep-run-title {
    font-size: 20px;
    line-height: 1.35;
    font-weight: 700;
    margin: 6px 0 4px;
    overflow-wrap: anywhere;
    letter-spacing: -.015em;
}
.laep-run-next {
    border-inline-start: 3px solid var(--wb-accent);
    border-radius: 0 9px 9px 0;
    padding: 12px 14px;
    background: var(--wb-inset);
    border-top: 1px solid var(--wb-line);
    border-right: 1px solid var(--wb-line);
    border-bottom: 1px solid var(--wb-line);
    overflow-wrap: anywhere;
}
.laep-run-next[data-status=waiting_human], .laep-run-next[data-status=paused] {
    border-inline-start-color: var(--wb-attention);
    background: var(--wb-attention-bg);
}
.laep-run-next[data-status=failed] {
    border-inline-start-color: var(--wb-error);
    background: var(--wb-error-bg);
}
.laep-run-next[data-status=succeeded] {
    border-inline-start-color: var(--wb-ok);
    background: var(--wb-ok-bg);
}
.laep-run-next .laep-run-actions:empty { display: none; }
.laep-run-next .laep-run-actions { margin-bottom: 0; }
.laep-run-output {
    white-space: pre-wrap;
    margin-block-start: 6px;
    color: var(--wb-ink);
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    overflow: hidden;
}
.laep-run-menu {
    justify-content: flex-start;
    padding-bottom: 12px;
    margin-bottom: 14px;
    border-bottom: 1px solid var(--wb-line);
}
.laep-run-menu .laep-disclosure, .laep-inline-actions { margin-block: 0; }
.laep-inline-actions[open] { flex-basis: 100%; }
.laep-inline-actions > div { margin-top: 8px; }
.laep-run-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-block: 12px; }

/* 定制进度条（替代不一致的原生 progress） */
.laep-progress {
    display: grid;
    gap: 6px;
    color: var(--wb-muted);
    font-size: 12px;
    margin-block: 14px;
}
.laep-progress-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font-variant-numeric: tabular-nums;
}
.laep-progress-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: var(--wb-inset);
    border: 1px solid var(--wb-line);
    overflow: hidden;
}
.laep-progress-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--wb-accent);
    transition: width 220ms ease-out;
}
.laep-progress-fill[data-status=succeeded] { background: var(--wb-ok); }
.laep-progress-fill[data-status=waiting_human],
.laep-progress-fill[data-status=paused] { background: var(--wb-attention); }
.laep-progress-fill[data-status=failed] { background: var(--wb-error); }

/* 折叠披露区 */
.laep-disclosure { margin-block: 12px; }
.laep-disclosure summary {
    cursor: pointer;
    color: var(--wb-muted);
    font-weight: 500;
    padding: 3px 0;
    transition: color 120ms ease-out;
}
.laep-disclosure summary:hover { color: var(--wb-ink); }
.laep-detail-stack { display: grid; gap: 16px; }

/* DAG 内凹工程画布与节点 */
.laep-dag-surface {
    background: var(--wb-inset);
    border: 1px solid var(--wb-line);
    border-radius: 9px;
    padding: 10px 12px;
}
.laep-dag-node {
    transition: background-color 140ms ease-out, border-color 140ms ease-out, box-shadow 140ms ease-out;
}
.laep-dag-node:hover {
    border-color: var(--wb-line-strong) !important;
    box-shadow: 0 2px 8px rgba(15, 23, 42, .08);
}

/* 补丁质量门与元信息 */
.laep-patch-heading { border-top: 0; padding-top: 0; margin-inline: 0; width: 100%; padding-inline: 0; }
.laep-patch-gate {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0 0 14px;
    padding: 0;
    list-style: none;
}
.laep-patch-gate li {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 500;
    color: var(--wb-attention);
    background: var(--wb-attention-bg);
    border: 1px solid color-mix(in srgb, var(--wb-attention) 25%, transparent);
}
.laep-patch-gate li[data-complete=true] {
    color: var(--wb-ok);
    background: var(--wb-ok-bg);
    border-color: color-mix(in srgb, var(--wb-ok) 25%, transparent);
}
.laep-checkpoint-hint { margin: 4px 0 8px; }
.laep-patch-content { padding-block: 8px; }
.laep-patch-identifiers {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 5px 14px;
    margin: 8px 0 0;
}
.laep-patch-identifiers dt { color: var(--wb-muted); font-size: 12px; }
.laep-patch-identifiers dd {
    margin: 0;
    overflow-wrap: anywhere;
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
}
.laep-criteria-list {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 6px 14px;
    margin: 8px 0 0;
}
.laep-criteria-list dt { font-weight: 600; font-size: 12px; color: var(--wb-ink); }
.laep-criteria-list dd { margin: 0; font-size: 12px; color: var(--wb-muted); line-height: 1.5; }

.laep-item-status { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 6px; }
.laep-list-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.laep-sheet > .laep-list-toolbar { margin-bottom: 14px; }
.laep-list-toolbar input { flex: 1 1 210px; min-width: 140px; }
.laep-list-filters { margin-block: 0; }
.laep-list-filters[open] { flex-basis: 100%; }
.laep-list-filters .laep-list-toolbar { margin-top: 8px; }
.laep-list-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    border-top: 1px solid var(--wb-line);
    padding-top: 12px;
    margin-top: 4px;
    color: var(--wb-muted);
    font-variant-numeric: tabular-nums;
}
.laep-issue-back {
    margin-bottom: 10px;
    padding: 2px 0;
    color: var(--wb-accent);
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
.laep-issue-back:hover { text-decoration: underline; }
.laep-issue-header { margin-bottom: 16px; }
.laep-issue-header .laep-issue-title { margin-bottom: 10px; }

/* 骨架屏微动效 */
.laep-skeleton-bar {
    background: linear-gradient(
        90deg,
        var(--wb-skeleton, rgba(128, 128, 128, .10)) 25%,
        color-mix(in srgb, var(--wb-ink, #888) 14%, transparent) 50%,
        var(--wb-skeleton, rgba(128, 128, 128, .10)) 75%
    );
    background-size: 220% 100%;
    animation: laep-shimmer 1.5s ease-in-out infinite;
}
@keyframes laep-shimmer {
    0% { background-position: 100% 0; }
    100% { background-position: -100% 0; }
}

/* 原生 Portal 弹窗（显式补齐深浅双主题、--wb-accent 与三段全宽粘底布局） */
.laep-create-dialog {
    --wb-ink: var(--dsw-alias-label-primary, #172133);
    --wb-paper: var(--dsw-alias-bg-layer-2, #ffffff);
    --wb-inset: #f2f4f8;
    --wb-muted: var(--dsw-alias-label-secondary, #556277);
    --wb-line: color-mix(in srgb, var(--wb-ink) 12%, transparent);
    --wb-line-strong: color-mix(in srgb, var(--wb-ink) 20%, transparent);
    --wb-accent: var(--dsw-alias-state-business-primary, #2c5cc5);
    --wb-error: #b33434;
    font: 13px/1.55 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif;
    color: var(--wb-ink);
    background: var(--wb-paper);
    border: 1px solid var(--wb-line-strong);
    border-radius: 13px;
    box-shadow: 0 20px 56px rgba(10, 16, 28, .28);
    box-sizing: border-box;
    width: min(560px, calc(100vw - 24px));
    max-height: 90dvh;
    padding: 0;
    overflow: hidden;
}
body[data-ds-dark-theme] .laep-create-dialog {
    --wb-ink: var(--dsw-alias-label-primary, #edf0f6);
    --wb-paper: var(--dsw-alias-bg-layer-2, #1e2129);
    --wb-inset: #16181e;
    --wb-muted: var(--dsw-alias-label-secondary, #9da7b8);
    --wb-line: color-mix(in srgb, var(--wb-ink) 11%, transparent);
    --wb-line-strong: color-mix(in srgb, var(--wb-ink) 20%, transparent);
    --wb-accent: var(--dsw-alias-state-business-primary, #7aa2ff);
    --wb-error: #f28482;
    box-shadow: 0 24px 64px rgba(0, 0, 0, .62);
}
.laep-create-dialog *, .laep-create-dialog *::before, .laep-create-dialog *::after {
    box-sizing: border-box;
}
.laep-create-dialog::backdrop {
    background: rgba(8, 12, 22, .56);
    backdrop-filter: blur(2px);
}
.laep-create-form {
    display: flex;
    flex-direction: column;
    max-height: 90dvh;
}
.laep-create-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 22px 14px;
    border-bottom: 1px solid var(--wb-line);
    flex: 0 0 auto;
}
.laep-create-head h2 { margin: 0; font-size: 17px; font-weight: 650; }
.laep-create-close {
    background: transparent;
    border: 0;
    color: var(--wb-muted);
    cursor: pointer;
    width: 28px;
    height: 28px;
    border-radius: 6px;
    font-size: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
.laep-create-close:hover { background: var(--wb-line); color: var(--wb-ink); }
.laep-create-body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 16px 22px;
}
.laep-create-form label > .laep-select { display: block; width: 100%; box-sizing: border-box; }
.laep-create-form textarea { resize: vertical; min-height: 76px; }
.laep-create-form :is(input, textarea)::placeholder { color: var(--wb-muted); opacity: 1; }
.laep-create-fields { display: flex; flex-wrap: wrap; gap: 4px 10px; }
.laep-create-fields > * { flex: 1 1 112px; min-width: 0; }
.laep-create-start { display: flex; align-items: center; gap: 7px; margin: 10px 0; cursor: pointer; }
.laep-create-start input { accent-color: var(--wb-accent); }
.laep-create-advanced { border-top: 1px solid var(--wb-line); padding-top: 10px; margin-top: 10px; }
.laep-create-actions {
    flex: 0 0 auto;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    background: var(--wb-paper);
    border-top: 1px solid var(--wb-line);
    padding: 12px 22px;
}
.laep-create-error {
    color: var(--wb-error);
    margin-block: 8px;
    overflow-wrap: anywhere;
    font-size: 12px;
}

@container (max-width: 860px) {
    .laep-inbox-grid { grid-template-columns: 1fr; }
}
@container (max-width: 680px) {
    .laep-run-grid { grid-template-columns: 1fr; }
    .laep-run-options { max-height: 210px; }
    .laep-toolbar { gap: 10px; }
    .laep-primary-nav button { padding-inline: 8px; }
}
@container (max-width: 560px) {
    .laep-toolbar { flex-wrap: wrap; min-height: 0; padding-block: 8px; row-gap: 6px; }
    .laep-toolbar-actions { order: 0; }
    .laep-primary-nav { order: 1; flex-basis: 100%; }
}
@container (max-width: 440px) {
    .laep-sheet { padding: 14px; }
    .laep-record { margin-inline: -6px; padding-inline: 6px; width: calc(100% + 12px); }
}
@media (prefers-reduced-motion: reduce) {
    .laep-workbench *, .laep-create-dialog * { transition: none !important; animation: none !important; }
}
`;

export function WorkbenchStyles() {
    return <style>{CSS}</style>;
}
