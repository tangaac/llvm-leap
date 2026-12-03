const taskStates = new Set(['succeeded', 'failed', 'waiting_human']);
const stoppedRuns = new Set([
    'waiting_human',
    'succeeded',
    'failed',
    'paused',
    'cancelled',
    'not-runnable',
]);

export class WorkflowRunner {
    constructor(service, harness, { withWorkspace = null, verifier = null, deliver = null } = {}) {
        this.service = service;
        this.harness = harness;
        this.withWorkspace = withWorkspace;
        this.verifier = verifier;
        // ADR-003：delivery（publish_mr）任务的执行器由组合根注入 —— 登记投递
        // 意图（outbox 事件）并尝试立即驱动；不是 agent 任务。
        this.deliver = deliver;
    }

    async advance(runId, { automationClaim = null, signal } = {}) {
        signal?.throwIfAborted();
        const run = await this.service.getRun(runId);
        if (['paused', 'cancelled', 'succeeded', 'failed'].includes(run.status))
            return { run, status: 'not-runnable' };
        const task = await this.service.claimNextTask(runId, {
            isolatedAttempt: this.withWorkspace !== null,
            automationClaim,
        });
        if (!task) {
            const current = await this.service.getRun(runId);
            return { run: current, status: current.status };
        }

        return this.#runClaim(task, signal);
    }

    async advanceNextScheduled() {
        const task = await this.service.claimNextTask(null, {
            scheduled: true,
            isolatedAttempt: this.withWorkspace !== null,
        });
        if (!task) return { status: 'idle' };
        return { run_id: task.run_id, ...(await this.#runClaim(task)) };
    }

    async #runClaim(task, signal) {
        let outcome;
        try {
            const run = await this.service.getRun(task.run_id);
            const workItem = await this.service.getWorkItem(run.work_item_id);
            outcome = await this.execute({ task, run, workItem, signal });
        } catch (error) {
            outcome = {
                output: {
                    status: 'failed',
                    error: String(error.message ?? error),
                    session_id: error.sessionId,
                },
            };
        }
        signal?.throwIfAborted();
        const { output, snapshot, check, review } = outcome;
        const state = output.status;
        const retryMax = Number(task.retry_policy?.max_attempts ?? 2);
        const retry = state === 'failed' && task.attempt_count < retryMax;
        const error =
            output.error ?? (state === 'failed' ? (output.summary ?? 'Task failed') : undefined);
        const result = await this.service.finishTask(
            task.id,
            task.lease_id,
            retry ? 'pending' : state,
            {
                output,
                session_id: output.session_id,
                error,
                ...(retry ? { retry_scheduled: true } : {}),
            },
            { snapshot, check, review },
        );
        if (result.ignored)
            return {
                status: result.run.status === 'cancelled' ? 'cancelled' : 'stale_result',
                task: result.task,
            };
        if (retry)
            return {
                status: 'retry_scheduled',
                task: result.task,
                output,
                attempt: task.attempt_count,
                max_attempts: retryMax,
            };
        return {
            status: result.run.status,
            task: result.task,
            output,
            patchset: result.patchset,
            quality_check: result.quality_check,
            review: result.review,
        };
    }

    async execute({ task, run, workItem, signal }) {
        signal?.throwIfAborted();
        const patch = task.patchset;
        const profile = this.service.taskProfile(task, run);
        const waiting = (summary) => ({ output: { status: 'waiting_human', summary } });
        if (task.task_type === 'human_checkpoint') return waiting('等待维护者确认当前工作流。');
        if (task.task_type === 'delivery') {
            if (!this.deliver) return waiting('当前执行环境未配置 GitLab 投递器（ADR-003 outbox handler）。');
            if (!patch) return waiting('当前运行缺少可投递的 PatchSet，请重新执行实施步骤。');
            return this.deliver({ task, run, workItem, patch, signal });
        }
        if (task.requires_patch && !patch) {
            return waiting('当前运行缺少可唯一定位的 PatchSet，请重新执行实施步骤。');
        }
        const use = async ({ path, capture, workItem: item } = {}) => {
            signal?.throwIfAborted();
            if (patch && task.task_type === 'verification') {
                if (!this.verifier) return waiting('当前执行环境未配置项目验证器。');
                const check = await this.verifier({ path, patch, task, run, workItem: item ?? workItem, signal });
                if (!check) return waiting('当前执行环境未启用本地验证。');
                if (
                    !['passed', 'failed'].includes(check.status) ||
                    check.head_commit_sha !== patch.head_commit_sha ||
                    !Array.isArray(check.evidence) ||
                    (check.status === 'passed' &&
                        (check.exit_code !== 0 ||
                            !check.command ||
                            !check.environment_fingerprint ||
                            !check.evidence?.length))
                ) {
                    return {
                        output: {
                            status: 'failed',
                            error: 'Verification returned invalid evidence for the claimed PatchSet',
                        },
                    };
                }
                const status = check.status === 'passed' ? 'succeeded' : 'failed';
                return {
                    output: {
                        status,
                        summary: check.summary,
                        error: status === 'failed' ? check.summary : undefined,
                    },
                    check,
                };
            }

            const artifacts = task.artifacts ?? {};
            const missing = (profile?.inputs ?? []).filter((key) => artifacts[key] == null);
            if (missing.length) {
                const labels = { implementation_plan: '实施计划', patchset: '补丁快照', verification: '通过的验证证据' };
                return waiting(`缺少${missing.map((key) => labels[key] ?? key).join('、')}。请在工单运行中检查前序步骤和本次交接文档。`);
            }
            const { artifacts: _handoff, ...claimedTask } = task;
            let output = await this.harness.runTask({
                role: task.owner_role,
                task: claimedTask,
                workItem: item ?? workItem,
                context: { run, workspacePath: path, patch, profile, artifacts },
            });
            signal?.throwIfAborted();
            if (profile?.validateSuccess && output?.status === 'succeeded' && !profile.validateSuccess(output)) {
                output = { ...output, status: 'failed', error: 'Triage did not return a valid implementation plan' };
            }
            if (!taskStates.has(output?.status)) {
                return {
                    output: {
                        ...output,
                        status: 'failed',
                        error: output?.summary ?? 'Agent did not report a valid task outcome',
                    },
                };
            }
            if (task.task_type === 'implementation' && output.status === 'succeeded') {
                const requiresBuildGate =
                    Boolean(task.requires_build_gate) ||
                    Boolean(run.governance?.implementation_includes_verification_gate);
                if (requiresBuildGate && output.build_gate?.status !== 'passed') {
                    return {
                        output: {
                            ...output,
                            status: 'failed',
                            error:
                                'Implementation requires a passing build-and-test gate (platform-captured evidence).',
                        },
                    };
                }
                try {
                    const snapshot = capture?.();
                    if (snapshot) {
                        // 实现角色的构建验证证据由平台捕获，与
                        // 捕获的不可变 PatchSet 在同一事务内绑定（ADR-004）。
                        const gate = output.build_gate;
                        const check = gate
                            ? {
                                  check_type: gate.check_type ?? 'build_and_lit',
                                  status: gate.status === 'passed' ? 'passed' : 'failed',
                                  exit_code: gate.exit_code ?? null,
                                  command: gate.command ?? '',
                                  head_commit_sha: snapshot.head_commit_sha,
                                  environment_fingerprint: gate.environment_fingerprint ?? null,
                                  summary: gate.summary ?? '',
                                  evidence: gate.evidence ?? [],
                              }
                            : null;
                        return { output, snapshot, check };
                    }
                    output = {
                        ...output,
                        status: 'waiting_human',
                        patch_capture_error:
                            'Implementation produced no diff or snapshot capture is unavailable',
                    };
                } catch (error) {
                    output = {
                        ...output,
                        status: 'waiting_human',
                        patch_capture_error: String(error.message ?? error),
                    };
                }
            }
            if (patch && task.task_type === 'independent_review' && output.status === 'succeeded') {
                const findings = output.findings ?? [];
                const blocking = findings.some((f) => ['critical', 'high'].includes(f.severity));
                return {
                    output,
                    review: {
                        kind: 'ai',
                        reviewer_id: task.owner_role,
                        status: blocking ? 'changes_requested' : 'accepted',
                        summary: output.summary ?? '',
                        review_scope: output.review_scope,
                        coverage_gaps: output.coverage_gaps,
                        findings,
                    },
                };
            }
            return { output };
        };
        // Triage is isolated like implementation when a workspace exists: a read-only
        // role historically wrote reproduction scratch into the source worktree and
        // broke the implementation baseline. Unlike implementation it degrades to a
        // tree-less run when the workspace is missing or unusable — triage never
        // parks the run on workspace trouble — and the withheld path keeps the prompt
        // from ever pointing back at the source worktree (the historical bug mode).
        if (this.withWorkspace && task.task_type === 'triage') {
            if (!workItem.workspace_path) return use();
            if (profile) return this.withWorkspace(workItem, task, patch, use, { signal });
            try {
                return await this.withWorkspace(workItem, task, patch, use, { signal });
            } catch (error) {
                console.warn(
                    `[laep] triage workspace unavailable (${String(error.message ?? error)}); running without a tree`,
                );
                return use({ workItem: { ...workItem, workspace_path: undefined } });
            }
        }
        if (
            this.withWorkspace &&
            (task.task_type === 'implementation' ||
                (patch && ['verification', 'independent_review'].includes(task.task_type)))
        ) {
            return this.withWorkspace(workItem, task, patch, use, { signal });
        }
        if (patch && task.task_type === 'independent_review')
            return waiting('当前执行环境无法检出待评审的 PatchSet。');
        return use();
    }

    async drain(runId, { maxSteps = 20 } = {}) {
        const results = [];
        for (let i = 0; i < maxSteps; i++) {
            const result = await this.advance(runId);
            results.push(result);
            if (!result.task || stoppedRuns.has(result.status) || result.status === 'stale_result')
                break;
        }
        return results;
    }
}
