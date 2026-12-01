// Email notifications (design-v2 §5, Q14-C + Q28-C): the machine speaks only when a
// person must act or can use a result. Three event classes page the human:
//   needs_human — an issue hung and needs rescue
//   mr_created  — patch materials ready for the human to file the upstream PR
//   mr_merged   — the internal MR merged; the upstream PR should be filed now
// Everything else stays quiet (superagent philosophy: attention is the scarce resource).
// Transport: the local `mail` command (verified working on this host: mailx → mbox).
// Delivery failures and disabled-config writes fall back to .eml files in
// <pipelineHome>/outbox/ so a notification is never silently lost.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, renameSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { loadState } from './state.js';
import { enqueue } from './effects.js';
import { stageOf } from './stage.js';
import { record as recordHealth } from './health.js';
import { sendIM } from './im.js';

const outboxDir = () => path.join(config.pipelineHome, 'outbox');

// Trace log for every enqueued notification (design-v4 debugging): the ticket
// identity behind a mail is otherwise invisible once the mail is queued, and a
// stale ticket produced a phantom notification that silently ate one pipeline
// step per tick. One line per enqueue; capped at 500 lines.
const traceFile = () => path.join(config.pipelineHome, 'notify-trace.log');
function traceNotify(rec, kind, effectId) {
    try {
        mkdirSync(config.pipelineHome, { recursive: true });
        const line =
            `${new Date().toISOString()} kind=${kind} issue=${rec?.number} id=${rec?.id ?? '(none)'} ` +
            `title=${JSON.stringify(String(rec?.title ?? '').slice(0, 40))} effect=${effectId}`;
        const existing = existsSync(traceFile()) ? readFileSync(traceFile(), 'utf8') : '';
        const lines = existing.split('\n').filter(Boolean);
        lines.push(line);
        writeFileSync(traceFile(), lines.slice(-500).join('\n') + '\n');
    } catch {
        /* tracing must never break a notification */
    }
}

export function writeEmlFallback({ to, from, subject, body, why }) {
    try {
        mkdirSync(outboxDir(), { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const file = path.join(outboxDir(), `${stamp}.eml`);
        const eml = [
            `From: ${from}`,
            `To: ${to}`,
            `Subject: ${subject}`,
            `Date: ${new Date().toUTCString()}`,
            `X-Pipeline-Delivery-Note: ${why}`,
            '',
            body,
            '',
        ].join('\n');
        const tmp = file + '.tmp';
        writeFileSync(tmp, eml);
        renameSync(tmp, file);
    } catch {
        /* last resort: give up silently, the state file still records the event */
    }
}

export function sendMail({ subject, body }) {
    const to = String(config.notify_email_to ?? '').trim();
    const from = String(config.notify_email_from ?? 'llvm-pipeline@localhost').trim();
    if (!to) {
        writeEmlFallback({
            to: '(unset)',
            from,
            subject,
            body,
            why: 'notify_email_to empty — mail transport disabled',
        });
        return { sent: false, why: 'notify_email_to 未配置；已写入 outbox 留档' };
    }
    try {
        const res = spawnSync('mail', ['-s', subject, '-r', from, to], {
            input: body,
            encoding: 'utf8',
            timeout: 30_000,
        });
        if (res.status === 0) return { sent: true, to };
        writeEmlFallback({
            to,
            from,
            subject,
            body,
            why: `mail exited ${res.status}: ${String(res.stderr).slice(0, 200)}`,
        });
        return { sent: false, why: `mail 命令失败 (exit ${res.status})；已写入 outbox 留档` };
    } catch (err) {
        writeEmlFallback({ to, from, subject, body, why: String(err.message) });
        return { sent: false, why: `mail 命令异常：${err.message}；已写入 outbox 留档` };
    }
}

// One-shot guard: each (issue, kind) is notified at most once, recorded on the issue.
function alreadyNotified(rec, kind) {
    return Array.isArray(rec.notified) && rec.notified.includes(kind);
}

// Fire a notification for a pipeline event. Caller passes the record AFTER the state
// patch is applied (so title/error fields are current) but BEFORE saveState — the
// `notified` marker rides the same atomic save as the event, so a crash cannot
// double-send nor lose the marker.
export function notifyIssueEvent(rec, kind) {
    const map = {
        needs_human: {
            subject: `[llvm-pipeline] 挂起待救援：issue #${rec.number}`,
            body: () =>
                `issue #${rec.number} 需要人工介入。\n\n标题：${rec.title ?? '(无)'}\n卡点：${rec.last_error ?? '(未记录)'}\n分支：${rec.branch ?? '(未创建)'}\nworktree：${rec.worktree ?? '(未创建)'}\n\n交接材料见：${config.pipelineHome}/issues/${rec.number}/（log.md 与 sessions/）\n修完后可在驾驶舱救援页点"送回质量门"，或对该会话说：resume issue ${rec.number}`,
            // IM text is COMPACT (dsbot-lessons §1.5: the card answers "what needs me,
            // where do I go"); paths and handover detail stay in the mail + panel.
            im: () =>
                `🔧 需要人工：issue #${rec.number} ${rec.title ?? ''}\n卡点：${String(rec.last_error ?? '(未记录)').slice(0, 120)}\n分支 ${rec.branch ?? '—'} · 面板救援页可交接`,
        },
        mr_created: {
            subject: `[llvm-pipeline] 材料就绪待提交：issue #${rec.number}`,
            body: () =>
                `issue #${rec.number} 的内部 MR 已开出，上游 PR 材料包就绪，等你终审提交。\n\n标题：${rec.title ?? '(无)'}\n内部 MR：${rec.pr_url ?? '(未知)'}\n分支：${rec.branch ?? ''}\n材料包：${config.pipelineHome}/issues/${rec.number}/upstream-pr.md\n\n确认后请亲自向上游 GitHub 提交 PR（机器永不碰上游）。`,
            im: () =>
                `📦 材料就绪：issue #${rec.number} ${rec.title ?? ''}\n内部 MR：${rec.pr_url ?? '—'}\n确认后请亲自提交上游 PR（机器永不碰上游）`,
        },
        mr_merged: {
            subject: `[llvm-pipeline] 内部 MR 已合入，请提交上游 PR：issue #${rec.number}`,
            body: () =>
                `issue #${rec.number} 的内部 MR 已合入，修复进入内部仓库 main。\n\n标题：${rec.title ?? '(无)'}\n内部 MR：${rec.pr_url ?? '(未知)'}\n上游 issue：${rec.url ?? '(未知)'}\n材料包：${config.pipelineHome}/issues/${rec.number}/upstream-pr.md\n\n请从内部 GitLab 向上游 GitHub 提交 PR（上游描述不带内部链接）。`,
            im: () =>
                `✅ 已合入：issue #${rec.number} ${rec.title ?? ''}\n内部 MR：${rec.pr_url ?? '—'}\n请从内部 GitLab 向上游 GitHub 提交 PR`,
        },
    };
    const spec = map[kind];
    if (!spec) return { sent: false, why: `unknown notify kind ${kind}` };
    if (alreadyNotified(rec, kind)) return { sent: false, why: 'already notified' };
    rec.notified = [...(rec.notified ?? []), kind];
    // L9 (outbox lesson): the mail rides the write-ahead effects queue — a failed or
    // crashed send is retried with backoff instead of being lost. The notify effect
    // handler (tools.js) records health and sendMail itself writes the .eml fallback
    // on every failed attempt. The one-shot `notified` marker still rides the
    // caller's atomic state save, so a crash can never double-notify.
    try {
        const id = enqueue('notify', rec.number, {
            kind,
            to: String(config.notify_email_to ?? '').trim(),
            from: String(config.notify_email_from ?? '').trim(),
            subject: spec.subject,
            body: spec.body(),
        });
        if (id === null) {
            // The queue already delivered this notification for this ticket
            // (durable one-shot guard) — nothing to send, nothing to wait for.
            traceNotify(rec, kind, 'already-delivered');
            return { notified: kind, queued: false, why: '该通知已发送过（队列一次性守卫）' };
        }
        traceNotify(rec, kind, id);
        // IM channel (dsbot-lessons §1.5): same event, same one-shot guard family
        // ('notify_im'), its own retry/dead lifecycle. Unconfigured channel: the
        // handler settles the row without tripping the health board.
        const imId = enqueue('notify_im', rec.number, {
            kind,
            text: spec.im ? spec.im() : spec.subject,
        });
        if (imId !== null) traceNotify(rec, `${kind}:im`, imId);
        return { notified: kind, queued: true, effect_id: id, im_effect_id: imId };
    } catch {
        // effects.json unavailable: keep the old synchronous path so the mail still goes out
        const result = sendMail({ subject: spec.subject, body: spec.body() });
        return { notified: kind, queued: false, ...result };
    }
}

// Daily digest (Q14-C): one mail a day — what passed, what is stuck, upstream movement.
// The same digest also goes to the IM webhook when configured (best-effort, not
// queued: a daily push that fails is not worth a dead-letter row; tomorrow's
// digest retries anyway, and the mail channel is the durable one).
export async function dailySummary() {
    const state = loadState();
    const issues = Object.values(state.tickets);
    const byStage = {};
    for (const i of issues) {
        const st = stageOf(i);
        byStage[st] = (byStage[st] ?? 0) + 1;
    }
    const list = (stage) =>
        issues
            .filter((i) => stageOf(i) === stage)
            .map(
                (i) =>
                    `  #${i.number} ${i.title ?? ''}${i.pr_url ? ` — ${i.pr_url}` : ''}${i.last_error ? `\n    卡点：${String(i.last_error).slice(0, 160)}` : ''}`,
            );
    const sections = [
        `流水线日报 ${new Date().toISOString().slice(0, 10)}`,
        '',
        `阶段分布：${JSON.stringify(byStage)}`,
        '',
        '## 挂起待救援',
        list('needs_human').join('\n') || '  （无）',
        '',
        '## 等你提交上游 PR',
        list('pr_open').join('\n') || '  （无）',
        '',
        '## 修复中',
        list('fixing').concat(list('revising')).join('\n') || '  （无）',
        '',
        '## 候选队列（discovered）',
        `${byStage.discovered ?? 0} 个待分诊`,
        '',
        '## 最近事件',
        ...(state.history ?? [])
            .slice(-12)
            .map(
                (h) =>
                    `  ${h.at} ${h.type} ${h.detail ? JSON.stringify(h.detail).slice(0, 120) : ''}`,
            ),
        '',
    ];
    const subject = `[llvm-pipeline] 日报 ${new Date().toISOString().slice(0, 10)}`;
    const result = sendMail({ subject, body: sections.join('\n') });
    recordHealth('mail', result.sent, result.why ?? null); // L8: the digest reports its own delivery
    let im = null;
    try {
        im = await sendIM({
            text: sections.join('\n'),
            url: config.imWebhookUrl,
            kind: config.imWebhookKind,
        });
        recordHealth('im', im.sent, im.why ?? null);
    } catch {
        /* never break the digest over IM */
    }
    return { ...result, im };
}
