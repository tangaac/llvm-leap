// IM notifications (dsbot-lessons §1.5, notify channel 2): push needs_human /
// mr_created / mr_merged and the daily digest to a group-chat bot webhook —
// Feishu / DingTalk / WeCom custom bots all take a plain HTTPS POST, no SDK,
// no long connection needed for this outbound-only v1.
//
// Semantics borrowed from the DS-Bot IM design:
//   - Outbound only: we POST to the operator-configured webhook; nothing listens.
//   - Same message is never sent twice (the effects one-shot guard keys on
//     (issue, notification kind); this module is transport only).
//   - No secrets in IM bodies: issue numbers, titles, links and stage facts only.
//   - Delivery is queued like mail (tools.js 'notify_im' effect handler) so a
//     failed POST is retried with backoff, never silently lost.
// Text-only cards for v1: rich cards (post/interactive) come with the approval
// loop, which we are explicitly NOT building yet (notify only, no inbound).

const PLATFORMS = {
    feishu: {
        body: (text) => ({ msg_type: 'text', content: { text } }),
        ok: (j) => j?.code === 0,
        err: (j) => `feishu code=${j?.code} msg=${j?.msg ?? '(none)'}`,
    },
    dingtalk: {
        body: (text) => ({ msgtype: 'text', text: { content: text } }),
        ok: (j) => j?.errcode === 0,
        err: (j) => `dingtalk errcode=${j?.errcode} errmsg=${j?.errmsg ?? '(none)'}`,
    },
    wecom: {
        body: (text) => ({ msgtype: 'text', text: { content: text } }),
        ok: (j) => j?.errcode === 0,
        err: (j) => `wecom errcode=${j?.errcode} errmsg=${j?.errmsg ?? '(none)'}`,
    },
};

export const imKinds = () => Object.keys(PLATFORMS);

// Pure: transport payload for one platform (unit-tested).
export function imPayload(platform, text) {
    const p = PLATFORMS[platform];
    if (!p) throw new Error(`unknown IM platform: ${platform}`);
    return p.body(text);
}

const TIMEOUT_MS = 15_000;

// Send one text message. Returns { sent, why? } — never throws (the caller
// decides whether a failure is retry-worthy via the effects queue).
export async function sendIM({ text, url, kind }) {
    const hook = String(url ?? '').trim();
    const platform = String(kind ?? 'feishu').trim();
    const p = PLATFORMS[platform];
    if (!hook) return { sent: false, why: 'IM 未配置（留空禁用）' };
    if (!p)
        return { sent: false, why: `未知 IM 平台：${platform}（支持：${imKinds().join('/')}）` };
    if (!/^https?:\/\//.test(hook))
        return { sent: false, why: 'IM webhook 地址需要是 http(s) URL' };
    let res;
    try {
        res = await fetch(hook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(imPayload(platform, String(text ?? ''))),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    } catch (err) {
        return { sent: false, why: `IM POST 失败：${err.message}` }; // message matches the TRANSIENT regex → deferred, not burned
    }
    if (!res.ok) {
        const tail = (await res.text().catch(() => '')).slice(0, 200);
        return { sent: false, why: `IM webhook -> ${res.status}: ${tail}` };
    }
    let j = null;
    try {
        j = await res.json();
    } catch {
        /* some proxies return empty 200 */
    }
    if (j && !p.ok(j)) return { sent: false, why: p.err(j) };
    return { sent: true, platform };
}
