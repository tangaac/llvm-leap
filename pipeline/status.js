// Latest-activity derivation (companion to stage.js). stageOf answers "what is
// this ticket WAITING for"; latestStatus answers "what happened to it LAST".
// Two different facets, two different scan rules — on purpose:
//   stageOf   skips bookkeeping so sticky states (needs_human/skipped) survive;
//   latestStatus shows the newest MEANINGFUL event of ANY kind (including
//   bookkeeping like upstream_activity / rescue_requested / review_nudge),
//   because "the human commented upstream" IS the latest news even while the
//   ticket keeps waiting for the human. Only bare `update` rows (field stamps)
//   and unknown types are transparent here — same forward-compat rule as
//   stage.js: future bookkeeping events cannot corrupt this derivation either.
//
// Pure like stageOf: reads facts only (events + a couple of fields), no stored
// status field. The phrase is Chinese and rendered verbatim by the client —
// this module is the single source of truth for the list-row status line, so
// tests assert the phrases (same discipline as digest.spec.js wording checks).

const DEFAULT_STALE_MINUTES = 30; // mirrors config.recoveryStaleMinutes

const trunc = (s, n) => {
    const t = String(s ?? '').trim();
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
};

// event → { what, kind, detail? } | null (transparent). kind drives the row dot:
//   ok=绿 err=红 act=accent wait=蓝(等外部) info=灰
const LATEST = new Map(
    Object.entries({
        discovered: () => ({ what: '已发现，待接单判断', kind: 'info' }),
        triage_started: () => ({ what: '接单判断中', kind: 'act' }),
        triage_accepted: () => ({ what: '接单通过，准备修复', kind: 'ok' }),
        triage_skipped: (e) => ({ what: '判定不受理，已跳过', kind: 'info', detail: e.rationale }),
        triage_error: () => ({ what: '接单判断出错', kind: 'err' }),
        auto_triage_exhausted: () => ({ what: '接单判断重试耗尽，等人工', kind: 'err' }),
        retriage_queued: (e) => ({ what: '重新排队，待重新判断', kind: 'info', detail: e.reason }),
        fix_started: (e) => ({ what: `修理工开工 · 第${e.round ?? 1}轮`, kind: 'act' }),
        rescue_started: (e) => ({
            what: `救援复验中 · 第${e.round ?? 1}轮`,
            kind: 'act',
            detail: e.note,
        }),
        fix_finished: (e, rec) =>
            rec.last_fix
                ? {
                      what: `修复完成，待发布 · 第${e.round ?? 1}轮`,
                      kind: 'ok',
                      detail: rec.last_fix?.worker?.summary,
                  }
                : { what: `修复未通过 · 第${e.round ?? 1}轮`, kind: 'err' },
        fix_error: (e) => ({ what: `修复出错 · 第${e.round ?? 1}轮`, kind: 'err' }),
        worktree_error: () => ({ what: '工作区创建失败', kind: 'err' }),
        auto_fix_exhausted: () => ({ what: '自动修复耗尽，等人工', kind: 'err' }),
        mr_created: () => ({ what: 'MR 已创建，等审阅', kind: 'wait' }),
        mr_adopted: () => ({ what: '认领既有 MR，等审阅', kind: 'wait' }),
        mr_create_failed: () => ({ what: 'MR 创建失败，将重试', kind: 'err' }),
        mr_merged: () => ({ what: '内部已合入，可向上游提 PR', kind: 'ok' }),
        mr_closed_manually: () => ({ what: 'MR 被手动关闭，等人工', kind: 'err' }),
        revision_started: (e) => ({ what: `按审阅意见修订 · 第${e.round ?? 1}轮`, kind: 'act' }),
        revision_pushed: (e) => ({ what: `修订已推送，等复审 · 第${e.round ?? 1}轮`, kind: 'ok' }),
        revision_noop: () => ({ what: '修订无实质改动，等人工', kind: 'err' }),
        revision_error: () => ({ what: '修订出错', kind: 'err' }),
        revision_agent_failed: () => ({ what: '修订失败', kind: 'err' }),
        revision_tests_failed: () => ({ what: '修订未过测试，等新意见', kind: 'err' }),
        publish_observed: () => ({ what: '已发布（观察模式）', kind: 'ok' }),
        publish_zero_diff: () => ({ what: '无改动可发布，等人工', kind: 'err' }),
        rescue_requested: (e) => ({ what: '人工修复已送回，待复验', kind: 'act', detail: e.note }),
        rescue_passed: () => ({ what: '救援通过，待发布', kind: 'ok' }),
        rescue_failed: (e) => ({
            what: '救援未通过，等人工',
            kind: 'err',
            detail: e.verdict ? `判定 ${e.verdict}` : undefined,
        }),
        superseded_issue_closed: () => ({ what: '上游已关闭此 issue', kind: 'info' }),
        superseded_duplicate_pr: () => ({ what: '上游已有修复 PR', kind: 'info' }),
        upstream_activity: (e) => ({
            what: '上游 issue 有新动态',
            kind: 'info',
            detail: e.comments ? `${e.comments} 条新评论` : undefined,
        }),
        review_nudge: () => ({ what: '收到审阅意见，待处理', kind: 'act' }),
        supersede_pending: () => ({ what: '正在关闭 MR（上游已解决）', kind: 'info' }),
        // 'update' (field stamps) and unknown types: transparent — fall through.
    }),
);

// Pure: the newest meaningful activity of a ticket.
//   { what, kind, at, stale?, detail? } — what/at render in the list row; stale
//   marks an interrupted `*_started` run the next tick will recover (plan.js
//   staleRecovery), so the human sees "卡在这" instead of a silently lying
//   "进行中". Returns null only for records with no events at all.
export function latestStatus(rec, cfg = {}) {
    const events = rec?.events ?? [];
    const staleMin = cfg.recoveryStaleMinutes ?? DEFAULT_STALE_MINUTES;
    for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i];
        if (!e?.type || e.type === 'update') continue;
        const hit = LATEST.get(e.type);
        if (!hit) continue;
        const out = hit(e, rec);
        const at = e.at ?? rec.updated_at;
        const stale =
            String(e.type).endsWith('_started') &&
            Number.isFinite(new Date(at).getTime()) &&
            (Date.now() - new Date(at).getTime()) / 60000 >= staleMin;
        return {
            what: out.what,
            kind: out.kind,
            at,
            ...(out.detail ? { detail: trunc(out.detail, 160) } : {}),
            ...(stale ? { stale: true } : {}),
        };
    }
    return null;
}
