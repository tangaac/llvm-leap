import React, { useState } from 'react';
import { splitFilePath, stripMockPrefix } from './format.js';
import { T, SEV_COLOR } from './styles.js';
import { useWorkspace } from './workspace-state.js';
import { useLanguage } from './language.jsx';
import { Pill, PrimButton, Skeleton, EmptyState, PagedRows } from './components.jsx';
import { useHost } from './host.jsx';
import { MarkdownReport } from './stage-report.jsx';

const SMALL_CLS = 'text-[11px] text-caption';

function PatchChangedFiles({ files }) {
    if (!files.length) return null;
    return (

        <div className="bg-inset rounded-inner p-2 mb-2">
            <PagedRows rows={files}>{(file, i) => {
                const fp =
                    typeof file === 'string'
                        ? file
                        : (file.path ?? file.new_path ?? file.old_path ?? '');
                const { dir, base } = splitFilePath(fp);
                return (
                    <div
                        key={i}

                            className="font-mono text-[12px] py-1 border-t border-line text-muted"
                    >
                        {typeof file === 'string' || fp ? (
                            <>

                                {dir && <span className="text-caption">{dir}</span>}
                                <span className="text-ink">{base}</span>
                            </>
                        ) : (
                            `${file.status ?? 'M'}  ${file.old_path ?? JSON.stringify(file)}`
                        )}
                    </div>
                );
            }}</PagedRows>
        </div>
    );
}

function PatchGateSummary({ gate }) {
    const { bi } = useLanguage();
    if (!gate) return <Skeleton rows={2} height={12} />;
    const fields = [
        [gate.reviewed, bi('审查通过', 'Review accepted'), bi('待审查', 'Review pending')],
        [
            gate.checks_passed,
            bi('验证通过', 'Checks passed'),
            bi('缺少通过的验证', 'Passing checks missing'),
        ],
        [
            gate.blocking_findings === 0,
            bi('无阻塞问题', 'No blocking findings'),
            bi(
                `${gate.blocking_findings} 个阻塞问题`,
                `${gate.blocking_findings} blocking findings`,
            ),
        ],
        [
            gate.approved,
            bi('维护者已批准', 'Maintainer approved'),
            bi('待维护者批准', 'Approval pending'),
        ],
    ];
    return (
        <ul className="laep-patch-gate" aria-label={bi('补丁质量门', 'Patch quality gate')}>
            {fields.map(([ok, passed, pending]) => (
                <li key={passed} data-complete={ok}>
                    <span aria-hidden="true">{ok ? '✓' : '○'}</span> {ok ? passed : pending}
                </li>
            ))}
        </ul>
    );
}

function PatchEvidenceLists({ reviews, checks, approvals }) {
    const { bi } = useLanguage();
    return (
        <>
            {reviews.length > 0 && (
                <div

                    className="my-2.5 border-t border-line pt-2"
                >
                    <b className="text-[11px] text-muted">{bi('审查结论', 'Reviews')}</b>
                    {reviews
                        .slice()
                        .reverse()
                        .map((review) => (

                            <div
                                key={review.id}
                                className="flex flex-wrap gap-1.5 items-baseline pt-[5px]"
                            >
                                <Pill s={review.status} />
                                <span className={SMALL_CLS}>
                                    {`${review.kind ?? 'review'} · ${review.reviewer_id ?? 'reviewer'}`}
                                </span>

                                <span className="flex-[1_1_100%] text-[12px] text-muted whitespace-pre-wrap">
                                    {review.summary || bi('未填写审查摘要', 'No review summary')}
                                </span>
                            </div>
                        ))}
                </div>
            )}
            {checks.length > 0 && (
                <div

                    className="my-2.5 border-t border-line pt-2"
                >
                    <b className="text-[11px] text-muted">{bi('质量检查', 'Quality checks')}</b>
                    {checks
                        .slice()
                        .reverse()
                        .map((check) => (

                            <div
                                key={check.id}
                                className="border-t border-line py-1.5"
                            >
                                <div className="flex gap-[7px] items-center flex-wrap">
                                    <Pill s={check.status} />
                                    <b className="text-[11px]">
                                        {check.check_type ?? bi('检查', 'Check')}
                                    </b>

                                    <span className="font-mono text-[11px] text-caption [overflow-wrap:anywhere]">
                                        {check.command || bi('未记录命令', 'No command recorded')}
                                    </span>
                                </div>

                                <div className="text-[11px] text-muted mt-[3px]">
                                    {check.summary || bi('未填写检查摘要', 'No check summary')}
                                </div>
                                {(check.evidence ?? []).length > 0 && (
                                    <details className="mt-[3px]">
                                        <summary className="cursor-pointer text-[11px] text-caption">
                                            {bi(
                                                `查看证据 · ${check.evidence.length} 项`,
                                                `View evidence · ${check.evidence.length} item(s)`,
                                            )}
                                        </summary>

                                        <ul className="my-1 pl-[18px] text-[11px] text-muted">
                                            {check.evidence.map((evidence, i) => (
                                                <li key={i} className="[overflow-wrap:anywhere]">
                                                    {typeof evidence === 'string'
                                                        ? evidence
                                                        : JSON.stringify(evidence)}
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                )}
                            </div>
                        ))}
                </div>
            )}
            {approvals.length > 0 && (
                <div

                    className="my-2.5 border-t border-line pt-2"
                >
                    <b className="text-[11px] text-muted">{bi('批准记录', 'Approvals')}</b>
                    {approvals
                        .slice()
                        .reverse()
                        .map((approval) => (

                            <div
                                key={approval.id}
                                className="flex flex-wrap gap-[7px] pt-[5px]"
                            >
                                <Pill s={approval.decision} />
                                <span className={SMALL_CLS}>
                                    {`${approval.actor_id ?? bi('维护者', 'Maintainer')} · ${approval.actor_role ?? ''}`}
                                </span>

                                <span className="flex-[1_1_100%] text-[11px] text-muted">
                                    {approval.reason || bi('未填写批准理由', 'No approval reason')}
                                </span>
                            </div>
                        ))}
                </div>
            )}
        </>
    );
}

function PatchDecisionForm({ kind, draft, setDraft, verifiers, busy, onSubmit, onCancel }) {
    const { bi, t } = useLanguage();
    const summaryLabel =
        kind === 'approve'
            ? bi('批准理由', 'Approval reason')
            : kind === 'test'
              ? bi('实际检查结果', 'Check result')
              : bi('审查结论', 'Review summary');
    const summaryPlaceholder =
        kind === 'approve'
            ? bi('批准理由', 'Approval reason')
            : kind === 'test'
              ? bi('实际检查结果摘要', 'Summary of the observed result')
              : kind === 'changes'
                ? bi('要求修改的原因', 'Reason for requesting changes')
                : bi('审查结论', 'Review summary');

    return (
        <form
            onSubmit={onSubmit}
            onClick={(e) => e.stopPropagation()}

            className="flex-[1_1_100%] grid gap-2 mt-2"
        >
            {kind === 'test' && (
                <>
                    <select
                        className="laep-input"
                        aria-label={bi('验证配置 (VerifierProfile)', 'VerifierProfile')}
                        value={draft.check_type}
                        onChange={(e) => setDraft((v) => ({ ...v, check_type: e.target.value }))}
                    >
                        <option value="verification">
                            {bi('通用验证 (verification)', 'Generic verification')}
                        </option>
                        {(verifiers ?? []).map((v) => (
                            <option key={v.id} value={v.check_type ?? v.id}>
                                {`${v.name ?? v.id} (${v.id})`}
                            </option>
                        ))}
                    </select>
                    <input
                        className="laep-input"
                        aria-label={bi('实际检查命令', 'Check command')}
                        placeholder={bi(
                            '实际检查命令，例如 npm test / cargo test / go test ./...',
                            'Command actually run, e.g. npm test / cargo test / go test ./...',
                        )}
                        value={draft.command}
                        onChange={(e) => setDraft((v) => ({ ...v, command: e.target.value }))}
                    />
                </>
            )}
            <textarea
                className="laep-input"
                aria-label={summaryLabel}
                placeholder={summaryPlaceholder}
                rows={3}
                value={draft.summary}
                onChange={(e) => setDraft((v) => ({ ...v, summary: e.target.value }))}
            />
            {kind === 'changes' && (
                <textarea
                    className="laep-input"
                    aria-label={bi('审查发现', 'Findings')}
                    placeholder={bi(
                        '每行填写一条审查发现标题，可留空',
                        'Enter one finding title per line, or leave empty',
                    )}
                    rows={3}
                    value={draft.findings}
                    onChange={(e) => setDraft((v) => ({ ...v, findings: e.target.value }))}
                />
            )}

            <div className="flex gap-1.5">
                <PrimButton variant="primary" disabled={busy != null} type="submit">
                    {bi('确认记录', 'Save decision')}
                </PrimButton>
                <PrimButton disabled={busy != null} onClick={onCancel}>
                    {t('cancel')}
                </PrimButton>
            </div>
        </form>
    );
}

const findingPriority = (finding) =>
    finding.resolution_status === 'open' ? ({ critical: 4, high: 3, medium: 2, low: 1 }[finding.severity] ?? 0) : -1;

function PatchFindingsList({ findings, busy, onResolve }) {
    const { bi } = useLanguage();
    if (!findings.length) return null;
    return (

        <div className="mt-2.5">
            <div className="text-[12px] font-semibold text-muted mb-1">
                {`${bi('审查发现', 'Findings')} (${findings.length})`}
            </div>
            {findings.map((f) => (

                <div
                    key={f.id}
                    className="flex items-center gap-2 py-1 flex-wrap"
                >
                    <span
                        className="text-[11px] font-bold"
                        style={{ color: SEV_COLOR[f.severity] ?? T.fg2 }}
                    >
                        {f.severity}
                    </span>
                    <span className="text-[12px]">{f.title}</span>
                    {f.file_path && <code className="basis-full text-meta [overflow-wrap:anywhere]">
                        {f.file_path}{f.line_start ? `:${f.line_start}` : ''}
                    </code>}
                    {f.description && <p className="basis-full text-meta whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {f.description}
                    </p>}
                    {(f.evidence || f.suggestion) && <details className="basis-full text-meta">
                        <summary>{bi('证据与修复建议', 'Evidence and recommended fix')}</summary>
                        {f.evidence && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                            <strong>{bi('证据', 'Evidence')} · </strong>{f.evidence}</p>}
                        {f.suggestion && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                            <strong>{bi('建议', 'Recommendation')} · </strong>{f.suggestion}</p>}
                    </details>}
                    <span className="text-[11px] text-caption">{`${f.kind}/${f.reviewer}`}</span>
                    <span className="flex-1" />
                    {f.resolution_status === 'open' && ['critical', 'high'].includes(f.severity) ? (
                        <PrimButton
                            busy={busy === 'fnd:' + f.id}
                            disabled={busy != null}
                            onClick={(e) => {
                                e.stopPropagation();
                                onResolve(f);
                            }}
                        >
                            {bi('标记已解决', 'Mark resolved')}
                        </PrimButton>
                    ) : (
                        <Pill s={f.resolution_status} />
                    )}
                </div>
            ))}
        </div>
    );
}

function PatchCard({ patch: p, selected = false, checkpointActions }) {
    const { expanded, patchDetails, togglePatch, busy, act, reloadPatch, say, verifiers } =
        useWorkspace();
    const { bi } = useLanguage();
    const { api, directoryBase } = useHost();
    const [decisionForm, setDecisionForm] = useState(null);
    const [decisionDraft, setDecisionDraft] = useState({
        summary: '',
        command: '',
        check_type: 'verification',
        findings: '',
    });

    const open = selected || !!expanded[p.id];
    const d = patchDetails[p.id];
    const gate = d?.gate;
    const reviews = d?.reviews ?? [];
    const checks = d?.quality_checks ?? [];
    const approvals = d?.approvals ?? [];
    const headSha = p.head_commit_sha ?? d?.head_commit_sha ?? null;
    const changedFiles = d?.changed_files ?? p.changed_files ?? [];
    const findings = reviews.flatMap((r) =>
        (r.findings ?? []).map((f) => ({
            ...f,
            review_id: r.id,
            reviewer: r.reviewer_id,
            kind: r.kind,
        })),
    );

    const beginDecision = (kind) => {
        setDecisionForm(kind);
        setDecisionDraft({
            summary: '',
            command: '',
            check_type: verifiers?.[0]?.check_type ?? 'verification',
            findings: '',
        });
    };

    const submitDecision = async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const summary = decisionDraft.summary.trim();
        if (decisionForm !== 'test' && !summary) {
            say(bi('请填写结论或理由', 'Enter a conclusion or reason'));
            return;
        }
        if (decisionForm === 'test' && (!decisionDraft.command.trim() || !summary)) {
            say(
                bi('请填写实际检查命令和结果摘要', 'Enter the command actually run and its result'),
            );
            return;
        }
        const findingsForReview =
            decisionForm === 'changes'
                ? decisionDraft.findings
                      .split('\n')
                      .map((title) => title.trim())
                      .filter(Boolean)
                      .map((title) => ({ severity: 'high', title, description: summary }))
                : [];
        const action = decisionForm;
        const result = await act(`patch:${action}:${p.id}`, async () => {
            if (action === 'approve') {
                await api('approvals', {
                    body: {
                        subject_type: 'patchset',
                        subject_id: p.id,
                        subject_version: d.diff_sha256,
                        decision: 'approved',
                        reason: summary,
                    },
                });
                return { summary: bi('补丁已批准', 'Patch approved') };
            }
            if (action === 'test') {
                await api(`patchsets/${p.id}/checks`, {
                    body: {
                        status: 'passed',
                        check_type: decisionDraft.check_type || 'verification',
                        command: decisionDraft.command.trim(),
                        summary,
                        evidence: [decisionDraft.command.trim()],
                    },
                });
                return { summary: bi('验证结果已记录', 'Check recorded') };
            }
            await api(`patchsets/${p.id}/reviews`, {
                body: {
                    kind: 'human',
                    status: action === 'changes' ? 'changes_requested' : 'accepted',
                    summary,
                    findings: findingsForReview,
                },
            });
            return { summary: bi('审查结论已记录', 'Review recorded') };
        });
        if (result) {
            setDecisionForm(null);
            await reloadPatch(p.id);
        }
    };

    const resolveFinding = (f) =>
        act('fnd:' + f.id, async () => {
            await api(`patchsets/${p.id}/findings`, {
                body: {
                    review_id: f.review_id,
                    finding_id: f.id,
                    resolution: 'resolved',
                },
            });
            await reloadPatch(p.id);
            return { summary: bi('已标记为解决', 'Finding resolved') };
        });

    const decisionButton = (action, label, variant = 'outline') => (
        <PrimButton
            variant={variant}
            busy={busy === `patch:${action}:${p.id}`}
            disabled={busy != null || !gate || (action === 'approve' && !gate.reviewed)}
            onClick={() => beginDecision(action)}
        >
            {label}
        </PrimButton>
    );
    const accept = bi('审查通过', 'Accept review');
    const approve = bi('批准补丁', 'Approve patch');
    const canApprove = gate?.reviewed && gate?.checks_passed && gate.blocking_findings === 0;

    const heading = (
        <>
            <span className="laep-record-copy">
                <strong className="laep-record-title">{`PatchSet #${p.sequence}`}</strong>
                <span className="laep-record-meta">
                    {p.branch ?? bi('无分支', 'No branch')}
                    {headSha && ` · ${headSha.slice(0, 8)}`}
                    {' · '}
                    {changedFiles.length} {bi('个文件', 'files')}
                </span>
            </span>
            {gate && <Pill s={gate.ready ? 'gate_ready' : 'gate_blocked'} />}
        </>
    );
    const changes = bi('变更文件', 'Changed files');
    const evidence = bi('验证、审查及审批记录', 'Checks, reviews & approvals');

    return (
        <div className="laep-patch-detail">
            {selected ? (
                <div className="laep-record laep-patch-heading">{heading}</div>
            ) : (
                <button
                    type="button"
                    className="laep-record"
                    aria-expanded={open}
                    onClick={() => togglePatch(p.id)}
                >
                    {heading}
                    <span aria-hidden="true" className="laep-record-trailing">
                        {open ? '⌄' : '›'}
                    </span>
                </button>
            )}
            {open && (
                <div className="laep-patch-content">
                    {gate ? (
                        <PatchGateSummary gate={gate} />
                    ) : (
                        <div className="laep-muted">
                            {bi('尚未取得补丁质量门证据。', 'Patch gate evidence is unavailable.')}
                        </div>
                    )}
                    <div className="laep-list-toolbar">
                        {gate?.blocking_findings > 0
                            ? decisionButton('changes', bi('要求修改', 'Request changes'), 'primary')
                            : gate && !gate.reviewed && decisionButton('accepted', accept, 'primary')}
                        {canApprove &&
                            !gate.approved &&
                            decisionButton('approve', approve, 'primary')}
                        {!gate && (
                            <PrimButton variant="text" onClick={() => reloadPatch(p.id)}>
                                {bi('重新读取补丁', 'Reload patch')}
                            </PrimButton>
                        )}
                        <a className="laep-download" download
                            href={new URL(`laep/api/patchsets/${encodeURIComponent(p.id)}/download`, directoryBase()).href}>
                            {bi('下载补丁', 'Download patch')}
                        </a>
                        {gate && (
                            <details className="laep-disclosure laep-inline-actions">
                                <summary>{bi('其他操作', 'More actions')}</summary>
                                <div className="laep-list-toolbar">
                                    {!gate.blocking_findings && decisionButton('changes', bi('要求修改', 'Request changes'))}
                                    {decisionButton(
                                        'test',
                                        bi('记录测试通过', 'Record passing test'),
                                    )}
                                    {gate.reviewed && decisionButton('accepted', accept)}
                                    {canApprove && gate.approved && decisionButton('approve', approve)}
                                </div>
                            </details>
                        )}
                        {decisionForm && (
                            <PatchDecisionForm
                                kind={decisionForm}
                                draft={decisionDraft}
                                setDraft={setDecisionDraft}
                                verifiers={verifiers}
                                busy={busy}
                                onSubmit={submitDecision}
                                onCancel={() => setDecisionForm(null)}
                            />
                        )}
                    </div>
                    {checkpointActions}
                    <MarkdownReport title={bi('GitLab MR 正文', 'GitLab MR description')} body={d?.merge_request_body} />
                    <MarkdownReport title={bi('独立审查消息', 'Independent review message')} body={d?.review_body}>
                        {d?.review_delivery && <p>
                            {d.review_delivery.result?.skipped === 'head_changed'
                                ? bi('MR 提交已变化，未发布此审查。', 'The MR head changed. This review was skipped.')
                                : <>{bi('评论投递', 'Comment delivery')} · <Pill s={d.review_delivery.status} /></>}
                        </p>}
                    </MarkdownReport>
                    <div className="laep-review-columns">
                        <section className="laep-review-findings">
                            <h3>{bi('审查发现', 'Review findings')} · {findings.length}</h3>
                            {findings.length ? <PatchFindingsList
                                findings={findings.toSorted((a, b) => findingPriority(b) - findingPriority(a))}
                                busy={busy}
                                onResolve={resolveFinding}
                            /> : <EmptyState>{bi('暂无审查发现。', 'No review findings.')}</EmptyState>}
                        </section>
                        <section className="laep-review-files">
                            <h3>{changes} · {changedFiles.length}</h3>
                            <PatchChangedFiles files={changedFiles} />
                        </section>
                    </div>
                    <details className="laep-disclosure">
                        <summary>{evidence}</summary>
                        <PatchEvidenceLists
                            reviews={reviews}
                            checks={checks}
                            approvals={approvals}
                        />
                    </details>
                    <details className="laep-disclosure">
                        <summary>{bi('提交与补丁标识', 'Commit & patch identifiers')}</summary>
                        <dl className="laep-patch-identifiers">
                            <dt>{bi('补丁 ID', 'Patch ID')}</dt>
                            <dd>{p.id}</dd>
                            <dt>Diff SHA-256</dt>
                            <dd>{p.diff_sha256}</dd>
                            <dt>{bi('基线提交', 'Base commit')}</dt>
                            <dd>{p.base_commit_sha ?? '—'}</dd>
                            <dt>{bi('补丁提交', 'Head commit')}</dt>
                            <dd>{p.head_commit_sha ?? '—'}</dd>
                            <dt>{bi('改动行数', 'Changed lines')}</dt>
                            <dd>
                                +{p.insertions ?? 0} / −{p.deletions ?? 0}
                            </dd>
                        </dl>
                    </details>
                </div>
            )}
        </div>
    );
}

function PatchReviewView() {
    const { cc, workItems, itemTitle, activePack, openWorkItem } = useWorkspace();
    const { bi, relTime } = useLanguage();
    const [showHistory, setShowHistory] = useState(false);
    const items = new Set(workItems.map((item) => item.id));
    const patches = (cc?.patchsets ?? []).filter((patch) => activePack === 'all' || items.has(patch.work_item_id));
    const seen = new Set();
    const queue = patches.filter((patch) => {
        const first = !seen.has(patch.work_item_id);
        seen.add(patch.work_item_id);
        return patch.awaiting_checkpoint || (first && !patch.gate?.ready);
    }).sort((a, b) => Number(Boolean(b.gate?.checks_passed && b.gate?.reviewed && !b.gate?.blocking_findings))
        - Number(Boolean(a.gate?.checks_passed && a.gate?.reviewed && !a.gate?.blocking_findings)));
    const visible = showHistory ? patches : queue;

    return <section className="laep-sheet" aria-label={bi('补丁队列', 'Patch queue')}>
        <label className="flex gap-2 items-center mb-2">
            <input type="checkbox" checked={showHistory} onChange={(event) => setShowHistory(event.target.checked)} />
            {bi('显示已完成和历史补丁', 'Include completed and previous patches')}
        </label>
        <div className="laep-run-options">
            {visible.map((patch) => <button type="button" className="laep-run-option" key={patch.id}
                onClick={() => openWorkItem(patch.work_item_id, 'changes', patch.id, patch.run_id)}>
                <span className="laep-record-title">{stripMockPrefix(itemTitle(patch.work_item_id))}</span>
                <span className="laep-record-meta">
                    #{patch.sequence} · {patch.head_commit_sha?.slice(0, 8) || '—'} · {relTime(patch.created_at)}
                    {patch.gate?.blocking_findings > 0
                        ? ` · ${bi(`${patch.gate.blocking_findings} 个阻塞问题`, `${patch.gate.blocking_findings} blocking findings`)}`
                        : patch.gate?.ready && !patch.awaiting_checkpoint ? ` · ${bi('已通过', 'Passed')}`
                        : patch.gate?.checks_passed && patch.gate?.reviewed ? ` · ${bi('待维护者确认', 'Needs maintainer decision')}`
                        : patch.gate && !patch.gate.checks_passed ? ` · ${bi('待构建验证', 'Needs passing checks')}`
                        : patch.gate ? ` · ${bi('待评审', 'Needs review')}` : ''}
                </span>
            </button>)}
            {!visible.length && <EmptyState>{showHistory
                ? bi('暂无补丁。', 'No patches yet.')
                : bi('当前没有待处理的补丁。', 'No patches need attention.')}</EmptyState>}
        </div>
    </section>;
}

export { PatchCard, PatchReviewView };
