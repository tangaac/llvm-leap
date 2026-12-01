// Source adapter (design-v3 §8 E3): GitHub upstream issues (llvm/llvm-project).
//
// Source convention (rule-of-three version — no registry/base class until a third
// source lands): a source module owns the READ SIDE of one origin. It translates
// the outside world into facts for engine.js and never writes pipeline state.
// Read position: this source is a stateless full scan — every poll lists the open
// issues matching the watch rules and the caller dedupes through engine.discovered
// (idempotent by composite id), so a restart can never replay an old issue as new.
//
// Also owns the deterministic gate reads (issue state + duplicate-PR search, the
// "no_duplicate_upstream_pr" criterion owner) and the L7 activity reads.
import {
    listUpstreamIssues,
    listUpstreamComments,
    getUpstreamIssue,
    findUpstreamFixPRs,
} from '../github.js';

export const githubIssues = {
    name: 'github-issue',

    // Full sweep of open upstream issues matching the watch rules
    // (labels + title keyword, anonymous REST). Throws on transport failure —
    // the caller records health and the poll round fails as a whole.
    async discover() {
        return listUpstreamIssues(); // [{ number, title, url }]
    },

    // Deterministic gate read: the issue's current state (open/closed).
    async issueState(number) {
        return getUpstreamIssue(number);
    },

    // Deterministic gate read: upstream PRs referencing this issue
    // ({ byIssue: [...referencing by number], byTitle: [...by title keywords] }).
    async fixPRs(number) {
        return findUpstreamFixPRs(number);
    },

    // L7: fresh upstream comments on a parked ticket since `since`
    // (rec.last_upstream_comment_check ?? rec.updated_at — caller stamps the check).
    async commentsSince(rec) {
        const since = rec.last_upstream_comment_check ?? rec.updated_at;
        const comments = await listUpstreamComments(rec.number, since);
        return { since, comments };
    },
};
