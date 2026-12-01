// pipeline/tick.js (design-v3 §6): THE pipeline driver. One call = at most one step:
//   1. drain the write-ahead effects queue if anything is pending (mechanical, first);
//   2. planNext() picks the single next action from the derived stages;
//   3. execute it (agents run inside the step functions).
// The scheduled tick prompt degrades to one mechanical instruction — "call
// llvm_pipeline_tick" — the hosting session provides the subagents seam, nothing
// else. llvm_pipeline_next_action stays as a read-only preview of this function's
// decision (planNext).
import { config } from './config.js';
import { loadState } from './state.js';
import { withTx } from './engine.js';
import { planNext } from './plan.js';
import { withLock } from './lock.js';
import { pendingCount, scheduledCount } from './effects.js';
import { steps, drainOnce } from './tools.js';

// Test seams (tests/tick.spec.js): `drain` and `run` are injectable so the
// "housekeeping drain must not eat the business step" rule can be tested
// without touching the real queue, the lock or a model call.
export async function tick(
    exec,
    { config: cfg = config, plan: planOpts = {}, drain = drainOnce, run = executeStep } = {},
) {
    if (cfg.paused) {
        return {
            action: 'paused',
            instructions:
                '流水线已暂停（paused=true）。记录类操作（手动轮询）仍可执行；在面板点「恢复」或改配置后 tick 自动继续。',
        };
    }
    return withLock(async () => {
        // 1. Write-ahead queue first: a crashed publish/supersede/notify re-drives here.
        //    Quick and mechanical — never mixed with a model step.
        //
        //    Two ways a drain must NOT consume the tick's single business step:
        //    a) a drain that settled ONLY notifications is HOUSEKEEPING (the mail was
        //       a side effect of a business step that already happened);
        //    b) rows purely in BACKOFF (due_at in the future) are not actionable at
        //       all — draining them is a no-op, and gating on pending-not-due used to
        //       let one backoff row eat 2–3 consecutive ticks doing nothing
        //       (2026-11-27). The gate below counts only DUE rows.
        //    Real work (push_branch / create_mr / close_mr) still ends the tick,
        //    because that work IS the step.
        let housekeeping;
        if (pendingCount() - scheduledCount() > 0) {
            const drained = await drain();
            // Mail and IM report work already done, so the business step still runs.
            const onlyHousekeeping =
                drained.kinds.length > 0 &&
                drained.kinds.every((k) => k === 'notify' || k === 'notify_im');
            if (!onlyHousekeeping) return { action: 'drained_effects', ...drained };
            housekeeping = drained;
        }
        const { park_command, ...next } = planNext(loadState(), { locked: false, ...planOpts });
        if (park_command) {
            withTx((tx) => tx[park_command](next.issue_number, next.reason));
            next.parked = true;
        }
        const step = await run(exec, next);
        return housekeeping ? { ...step, drained_effects: housekeeping } : step;
    });
}

async function executeStep(exec, next) {
    switch (next.action) {
        case 'triage_issue':
            return steps.triage_issue(exec, next.issue_number, { recovery: next.recovery_note });
        case 'fix_issue':
            return steps.fix_issue(exec, next.issue_number, { recovery: next.recovery_note });
        case 'publish_pr':
            return steps.publish_pr(exec, next.issue_number);
        case 'process_review':
            return steps.process_review(exec, next.issue_number);
        case 'resume_issue':
            return steps.resume_issue(exec, next.issue_number);
        // paused / busy / configure_gitlab / needs_human / idle — nothing to execute;
        // the plan result is the report.
        default:
            return next;
    }
}
