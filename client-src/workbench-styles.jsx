import React from 'react';

const CSS = `
.laep-workbench {
    --wb-bg: #f6f7fa;
    --wb-paper: #fff;
    --wb-ink: var(--dsw-alias-label-primary, #192437);
    --wb-muted: var(--dsw-alias-label-secondary, #576479);
    --wb-line: color-mix(in srgb, var(--wb-ink) 12%, transparent);
    --wb-hover: color-mix(in srgb, var(--wb-ink) 5%, transparent);
    --wb-accent: var(--dsw-alias-state-business-primary, #315cc9);
    --wb-accent-bg: color-mix(in srgb, var(--wb-accent) 12%, var(--wb-paper));
    --wb-attention: #9a580d;
    --wb-error: #ad3734;
    --wb-ok: #167651;
    --wb-space: clamp(16px, 2.7vw, 38px);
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
    --wb-bg: #181a20;
    --wb-paper: #20232a;
    --wb-ink: var(--dsw-alias-label-primary, #edf0f6);
    --wb-muted: var(--dsw-alias-label-secondary, #a9b2c1);
    --wb-attention: #f2bc6e;
    --wb-error: #f38c8a;
    --wb-ok: #67c99b;
}
.laep-workbench *, .laep-workbench *::before, .laep-workbench *::after { box-sizing: border-box; }
.laep-workbench button, .laep-workbench summary, .laep-workbench select { touch-action: manipulation; }
.laep-workbench :is(button, summary, a, input, textarea, select):focus-visible {
    outline: 2px solid var(--wb-accent);
    outline-offset: 2px;
}
.laep-toolbar {
    padding: 0 var(--wb-space);
    min-height: 58px;
    display: flex;
    align-items: center;
    gap: 24px;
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
.laep-brand { padding: 4px 0; display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 730; }
.laep-brand-glyph { display: grid; gap: 3px; width: 18px; }
.laep-brand-glyph i { display: block; height: 3px; border-radius: 1px; background: var(--wb-accent); }
.laep-brand-glyph i:nth-child(2) { width: 73%; }
.laep-brand-glyph i:nth-child(3) { width: 46%; }
.laep-primary-nav { display: flex; align-items: center; min-width: 0; gap: 3px; }
.laep-primary-nav button, .laep-section-nav button { padding: 7px 11px; border-radius: 6px; color: var(--wb-muted); }
.laep-primary-nav button:hover, .laep-section-nav button:hover { background: var(--wb-hover); color: var(--wb-ink); }
.laep-primary-nav button[aria-current], .laep-section-nav button[aria-current] {
    color: var(--wb-ink); background: var(--wb-accent-bg); font-weight: 650;
}
.laep-toolbar-actions, .laep-heading-tools { margin-inline-start: auto; display: flex; align-items: center; gap: 10px; }
.laep-utilities { position: relative; }
.laep-utilities summary { list-style: none; cursor: pointer; padding: 0 8px; border: 1px solid var(--wb-line); border-radius: 6px; font-size: 20px; line-height: 1.45; }
.laep-utilities summary::-webkit-details-marker { display: none; }
.laep-utilities-menu { position: absolute; inset: calc(100% + 6px) 0 auto auto; display: grid; gap: 5px; min-width: 105px; padding: 6px; background: var(--wb-paper); border: 1px solid var(--wb-line); border-radius: 8px; box-shadow: 0 6px 20px #0002; }
.laep-workbench-main { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; }
.laep-page { width: 100%; max-width: 1380px; margin: auto; padding: 24px var(--wb-space) 56px; }
.laep-page-heading { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 22px; }
.laep-page-heading h1, .laep-issue-title { font-size: clamp(22px, 3vw, 30px); line-height: 1.24; margin: 0; font-weight: 690; overflow-wrap: anywhere; letter-spacing: -.025em; }
.laep-section-nav { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 20px; }
.laep-section-nav button { padding: 5px 10px; }
.laep-select { max-width: 100%; font: inherit; color: var(--wb-ink); background: var(--wb-paper); border: 1px solid var(--wb-line); border-radius: 6px; padding: 5px 7px; }
.laep-health { color: var(--wb-muted); display: inline-flex; align-items: center; gap: 6px; font-size: 12px; white-space: nowrap; }
.laep-health i { display: block; width: 6px; height: 6px; border-radius: 50%; background: var(--wb-ok); }
.laep-fetch-error { border-left: 3px solid var(--wb-error); padding: 8px 12px; margin-bottom: 16px; background: var(--wb-paper); overflow-wrap: anywhere; }
.laep-fetch-error summary { color: var(--wb-error); cursor: pointer; }
.laep-toast { position: absolute; z-index: 3; bottom: 14px; right: var(--wb-space); max-width: min(480px, calc(100% - 32px)); padding: 10px 14px; background: var(--wb-paper); border: 1px solid var(--wb-line); border-radius: 8px; box-shadow: 0 5px 24px #0002; white-space: pre-wrap; overflow-wrap: anywhere; }
.laep-sheet { min-width: 0; padding: 18px 20px; background: var(--wb-paper); border: 1px solid var(--wb-line); border-radius: 10px; }
.laep-sheet h2 { font-size: 15px; line-height: 1.4; margin: 0; font-weight: 680; }
.laep-sheet-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
.laep-muted { color: var(--wb-muted); }
.laep-inbox-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(220px, 1fr); gap: 18px; align-items: start; }
.laep-inbox-side { display: grid; gap: 16px; }
.laep-segments { display: flex; align-items: center; flex-wrap: wrap; gap: 3px; margin-bottom: 14px; }
.laep-segments button { padding: 5px 10px; color: var(--wb-muted); border-radius: 6px; }
.laep-segments button:hover { background: var(--wb-hover); }
.laep-segments button[aria-pressed=true] { background: var(--wb-hover); color: var(--wb-ink); font-weight: 650; }
.laep-queue-tab strong { font-size: 11px; margin-inline-start: 5px; font-variant-numeric: tabular-nums; color: var(--wb-muted); }
.laep-record { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 1px; text-align: start; border-top: 1px solid var(--wb-line); }
button.laep-record:hover { background: var(--wb-hover); }
.laep-record-icon { flex: 0 0 auto; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; color: var(--wb-attention); background: color-mix(in srgb, currentColor 12%, transparent); font-size: 14px; font-weight: 660; }
.laep-record-icon[data-tone=failed] { color: var(--wb-error); }
.laep-record-icon[data-tone=active] { color: var(--wb-accent); }
.laep-record-copy { display: grid; gap: 3px; min-width: 0; flex: 1; overflow-wrap: anywhere; }
.laep-record-title { color: var(--wb-ink); font-weight: 640; line-height: 1.4; }
.laep-record-meta { color: var(--wb-muted); font-size: 12px; line-height: 1.45; }
.laep-record-action { flex: 0 1 auto; text-align: end; color: var(--wb-accent); font-size: 12px; font-weight: 650; }
.laep-side-footer { border-top: 1px solid var(--wb-line); padding-top: 6px; }
.laep-record-trailing { color: var(--wb-muted); font-size: 16px; flex-shrink: 0; }
.laep-inbox-empty { min-height: 155px; display: grid; place-content: center; justify-items: center; gap: 6px; padding: 20px 8px; text-align: center; color: var(--wb-muted); border-top: 1px solid var(--wb-line); }
.laep-inbox-empty strong { color: var(--wb-ink); }
.laep-metric-row { border-top: 1px solid var(--wb-line); padding-block: 8px; }
.laep-metric-row strong { font-variant-numeric: tabular-nums; font-size: 17px; }
.laep-delivery-row { flex-wrap: wrap; cursor: default; }
.laep-delivery-row a { color: var(--wb-accent); }
.laep-run-grid { display: grid; grid-template-columns: minmax(190px, .8fr) minmax(0, 2fr); gap: 18px; align-items: start; }
.laep-run-list { min-width: 0; padding: 12px; }
.laep-run-list .laep-select { width: 100%; margin-bottom: 10px; }
.laep-run-options { max-height: 550px; overflow-y: auto; }
.laep-run-option { display: grid; gap: 4px; border-radius: 6px; padding: 8px; width: 100%; text-align: start; }
.laep-run-option:hover { background: var(--wb-hover); }
.laep-run-option[aria-current] { background: var(--wb-accent-bg); }
.laep-run-option .laep-record-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 10px; }
.laep-run-detail .laep-run-title { font-size: 20px; line-height: 1.35; margin: 7px 0 4px; overflow-wrap: anywhere; }
.laep-run-next { border-inline-start: 3px solid var(--wb-accent); padding: 9px 12px; background: var(--wb-hover); overflow-wrap: anywhere; }
.laep-run-next[data-status=waiting_human], .laep-run-next[data-status=paused] { border-color: var(--wb-attention); }
.laep-run-next[data-status=failed] { border-color: var(--wb-error); }
.laep-run-next[data-status=succeeded] { border-color: var(--wb-ok); }
.laep-run-next .laep-run-actions:empty { display: none; }
.laep-run-next .laep-run-actions { margin-bottom: 0; }
.laep-run-output { white-space: pre-wrap; margin-block-start: 5px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
.laep-run-menu { justify-content: flex-start; }
.laep-run-menu .laep-disclosure, .laep-inline-actions { margin-block: 0; }
.laep-inline-actions[open] { flex-basis: 100%; }
.laep-inline-actions > div { margin-top: 8px; }
.laep-run-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin-block: 12px; }
.laep-progress { display: grid; gap: 5px; color: var(--wb-muted); font-size: 12px; margin-block: 12px; }
.laep-progress progress { width: 100%; height: 5px; accent-color: var(--wb-accent); }
.laep-disclosure { margin-block: 12px; }
.laep-disclosure summary { cursor: pointer; color: var(--wb-muted); }
.laep-detail-stack { display: grid; gap: 14px; }
.laep-patch-heading { border-top: 0; padding-top: 0; }
.laep-patch-gate { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 0 0 14px; padding: 0; list-style: none; color: var(--wb-attention); }
.laep-patch-gate li[data-complete=true] { color: var(--wb-ok); }
.laep-checkpoint-hint { margin: 4px 0 8px; }
.laep-patch-content { padding-block: 8px; }
.laep-patch-identifiers { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 3px 14px; }
.laep-patch-identifiers dd { margin: 0; overflow-wrap: anywhere; font-family: ui-monospace, monospace; }
.laep-item-status { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 5px; }
.laep-list-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.laep-sheet > .laep-list-toolbar { margin-bottom: 14px; }
.laep-list-toolbar input { flex: 1 1 210px; min-width: 140px; }
.laep-list-filters { margin-block: 0; }
.laep-list-filters[open] { flex-basis: 100%; }
.laep-list-filters .laep-list-toolbar { margin-top: 8px; }
.laep-list-footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid var(--wb-line); padding-top: 10px; color: var(--wb-muted); font-variant-numeric: tabular-nums; }
.laep-issue-back { margin-bottom: 8px; padding: 0; color: var(--wb-accent); }
.laep-issue-header { margin-bottom: 16px; }
.laep-issue-header .laep-issue-title { margin-bottom: 10px; }
.laep-create-dialog { --wb-ink: var(--dsw-alias-label-primary, #192437); --wb-paper: var(--dsw-alias-bg-layer-2, #fff); --wb-muted: var(--dsw-alias-label-secondary, #576479); --wb-line: color-mix(in srgb, var(--wb-ink) 16%, transparent); font: 13px/1.55 -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; color: var(--wb-ink); background: var(--wb-paper); border: 1px solid var(--wb-line); border-radius: 12px; box-sizing: border-box; width: min(540px, calc(100vw - 24px)); max-height: 90dvh; padding: 0; }
.laep-create-dialog::backdrop { background: #0a101c66; }
.laep-create-form { padding: 18px 22px; }
.laep-create-form h2 { margin: 0 0 16px; font-size: 19px; }
.laep-create-form label > .laep-select { display: block; width: 100%; box-sizing: border-box; }
.laep-create-form textarea { resize: vertical; }
.laep-create-form :is(input, textarea)::placeholder { color: var(--wb-muted); opacity: 1; }
.laep-create-fields { display: flex; flex-wrap: wrap; gap: 4px 10px; }
.laep-create-fields > * { flex: 1 1 108px; min-width: 0; }
.laep-create-start { display: flex; align-items: center; gap: 6px; margin: 10px 0; }
.laep-create-advanced { border-top: 1px solid var(--wb-line); padding-top: 9px; }
.laep-create-actions { position: sticky; bottom: 0; display: flex; justify-content: flex-end; gap: 8px; background: var(--wb-paper); border-top: 1px solid var(--wb-line); padding-block: 10px; }
.laep-create-error { color: var(--dsw-alias-state-error-primary, #b4272b); margin-block: 8px; overflow-wrap: anywhere; }
@container (max-width: 830px) {
    .laep-inbox-grid { grid-template-columns: 1fr; }
}
@container (max-width: 660px) {
    .laep-run-grid { grid-template-columns: 1fr; }
    .laep-run-options { max-height: 195px; }
    .laep-toolbar { gap: 9px; }
    .laep-primary-nav button { padding-inline: 7px; }
}
@container (max-width: 440px) {
    .laep-toolbar { flex-wrap: wrap; min-height: 0; padding-block: 7px; }
    .laep-toolbar-actions { order: 0; }
    .laep-primary-nav { order: 1; flex-basis: 100%; }
    .laep-sheet { padding: 13px; }
}
`;

export function WorkbenchStyles() {
    return <style>{CSS}</style>;
}
