import React, { useState } from 'react';
import { useDiffViewer } from './diff-viewer.jsx';
import { T, PAD, FS, mono, R, SEV_COLOR, inputStyle } from './styles.js';
import { useWorkspace } from './workspace-state.js';
import { useLanguage } from './language.jsx';
import { Section, Pill, PrimButton, Skeleton, EmptyState } from './components.jsx';
import { useHost } from './host.jsx';
import { splitFilePath } from './format.js';

const SMALL = { fontSize: 11, color: T.fg3 };

function PatchChangedFiles({ files }) {
    const { bi } = useLanguage();
    if (!files.length) return null;
    return (
        <div
            style={{
                background: T.layer1,
                borderRadius: R.inner,
                padding: 8,
                marginBottom: 8,
            }}
        >
            <b style={{ fontSize: FS.meta }}>{bi('变更文件', 'Changed files')}</b>
            {files.map((file, i) => {
                const fp =
                    typeof file === 'string'
                        ? file
                        : (file.path ?? file.new_path ?? file.old_path ?? '');
                const { dir, base } = splitFilePath(fp);
                return (
                    <div
                        key={i}
                        style={{
                            ...mono,
                            fontSize: 10,
                            padding: '4px 0',
                            borderTop: `1px solid ${T.hairline}`,
                            color: T.fg2,
                        }}
                    >
                        {typeof file === 'string' || fp ? (
                            <>
                                {dir && <span style={{ color: T.fg3 }}>{dir}</span>}
                                <span style={{ color: T.fg }}>{base}</span>
                            </>
                        ) : (
                            `${file.status ?? 'M'}  ${file.old_path ?? JSON.stringify(file)}`
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function PatchGateSummary({ gate }) {
    const { bi } = useLanguage();
    if (!gate) return <Skeleton rows={2} height={12} />;
    return (
        <>
            <div
                style={{
                    display: 'flex',
                    gap: 8,
                    flexWrap: 'wrap',
                    fontSize: 11,
                    marginBottom: 8,
                }}
            >
                <span>{bi('质量门：', 'Quality gate:')}</span>
                <span style={{ color: gate.reviewed ? T.ok : T.fg3 }}>
                    {gate.reviewed
                        ? bi('✓ 已评审', '✓ Reviewed')
                        : bi('— 未评审', '— Not reviewed')}
                </span>
                <span style={{ color: gate.checks_passed ? T.ok : T.fg3 }}>
                    {gate.checks_passed
                        ? bi('✓ 测试通过', '✓ Tests passed')
                        : bi('— 无通过的检查', '— No passing checks')}
                </span>
                <span style={{ color: gate.approved ? T.ok : T.fg3 }}>
                    {gate.approved
                        ? bi('✓ 已批准', '✓ Approved')
                        : bi('— 未批准', '— Not approved')}
                </span>
                <span style={{ color: gate.blocking_findings ? T.err : T.fg3 }}>
                    {gate.blocking_findings
                        ? bi(
                              `✗ ${gate.blocking_findings} 个阻塞 finding`,
                              `✗ ${gate.blocking_findings} blocking finding(s)`,
                          )
                        : bi('✓ 无阻塞 finding', '✓ No blocking findings')}
                </span>
                <span style={{ fontWeight: 700, color: gate.ready ? T.ok : T.warn }}>
                    {gate.ready ? 'READY' : 'BLOCKED'}
                </span>
            </div>
            {!gate.reviewed && (
                <p style={{ color: T.warn, fontSize: FS.meta, margin: '0 0 8px' }}>
                    {bi(
                        '批准前需要先记录已接受的人工审查。',
                        'Record an accepted maintainer review before approval.',
                    )}
                </p>
            )}
        </>
    );
}

function PatchEvidenceLists({ reviews, checks, approvals }) {
    const { bi } = useLanguage();
    return (
        <>
            {reviews.length > 0 && (
                <div
                    style={{
                        margin: '10px 0',
                        borderTop: `1px solid ${T.hairline}`,
                        paddingTop: 8,
                    }}
                >
                    <b style={{ fontSize: 11, color: T.fg2 }}>{bi('审查结论', 'Reviews')}</b>
                    {reviews
                        .slice()
                        .reverse()
                        .map((review) => (
                            <div
                                key={review.id}
                                style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 6,
                                    alignItems: 'baseline',
                                    paddingTop: 5,
                                }}
                            >
                                <Pill s={review.status} />
                                <span style={SMALL}>
                                    {`${review.kind ?? 'review'} · ${review.reviewer_id ?? 'reviewer'}`}
                                </span>
                                <span
                                    style={{
                                        flex: '1 1 100%',
                                        fontSize: 12,
                                        color: T.fg2,
                                        whiteSpace: 'pre-wrap',
                                    }}
                                >
                                    {review.summary || bi('未填写审查摘要', 'No review summary')}
                                </span>
                            </div>
                        ))}
                </div>
            )}
            {checks.length > 0 && (
                <div
                    style={{
                        margin: '10px 0',
                        borderTop: `1px solid ${T.hairline}`,
                        paddingTop: 8,
                    }}
                >
                    <b style={{ fontSize: 11, color: T.fg2 }}>{bi('质量检查', 'Quality checks')}</b>
                    {checks
                        .slice()
                        .reverse()
                        .map((check) => (
                            <div
                                key={check.id}
                                style={{
                                    borderTop: `1px solid ${T.hairline}`,
                                    padding: '6px 0',
                                }}
                            >
                                <div
                                    style={{
                                        display: 'flex',
                                        gap: 7,
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                    }}
                                >
                                    <Pill s={check.status} />
                                    <b style={{ fontSize: 11 }}>
                                        {check.check_type ?? bi('检查', 'Check')}
                                    </b>
                                    <span
                                        style={{
                                            ...mono,
                                            fontSize: 10,
                                            color: T.fg3,
                                            overflowWrap: 'anywhere',
                                        }}
                                    >
                                        {check.command || bi('未记录命令', 'No command recorded')}
                                    </span>
                                </div>
                                <div style={{ fontSize: 11, color: T.fg2, marginTop: 3 }}>
                                    {check.summary || bi('未填写检查摘要', 'No check summary')}
                                </div>
                                {(check.evidence ?? []).length > 0 && (
                                    <details style={{ marginTop: 3 }}>
                                        <summary
                                            style={{
                                                cursor: 'pointer',
                                                fontSize: 10,
                                                color: T.fg3,
                                            }}
                                        >
                                            {bi(
                                                `查看证据 · ${check.evidence.length} 项`,
                                                `View evidence · ${check.evidence.length} item(s)`,
                                            )}
                                        </summary>
                                        <ul
                                            style={{
                                                margin: '4px 0',
                                                paddingLeft: 18,
                                                fontSize: 10,
                                                color: T.fg2,
                                            }}
                                        >
                                            {check.evidence.map((evidence, i) => (
                                                <li key={i} style={{ overflowWrap: 'anywhere' }}>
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
                    style={{
                        margin: '10px 0',
                        borderTop: `1px solid ${T.hairline}`,
                        paddingTop: 8,
                    }}
                >
                    <b style={{ fontSize: 11, color: T.fg2 }}>{bi('批准记录', 'Approvals')}</b>
                    {approvals
                        .slice()
                        .reverse()
                        .map((approval) => (
                            <div
                                key={approval.id}
                                style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 7,
                                    paddingTop: 5,
                                }}
                            >
                                <Pill s={approval.decision} />
                                <span style={SMALL}>
                                    {`${approval.actor_id ?? bi('维护者', 'Maintainer')} · ${approval.actor_role ?? ''}`}
                                </span>
                                <span style={{ flex: '1 1 100%', fontSize: 11, color: T.fg2 }}>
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
            style={{ flex: '1 1 100%', display: 'grid', gap: 8, marginTop: 8 }}
        >
            {kind === 'test' && (
                <>
                    <select
                        style={inputStyle}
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
                        style={inputStyle}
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
                style={inputStyle}
                aria-label={summaryLabel}
                placeholder={summaryPlaceholder}
                rows={3}
                value={draft.summary}
                onChange={(e) => setDraft((v) => ({ ...v, summary: e.target.value }))}
            />
            {kind === 'changes' && (
                <textarea
                    style={inputStyle}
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
            <div style={{ display: 'flex', gap: 6 }}>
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

function PatchFindingsList({ findings, busy, onResolve }) {
    const { bi } = useLanguage();
    if (!findings.length) return null;
    return (
        <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: T.fg2, marginBottom: 4 }}>
                {`Findings (${findings.length})`}
            </div>
            {findings.map((f) => (
                <div
                    key={f.id}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '4px 0',
                        flexWrap: 'wrap',
                    }}
                >
                    <span
                        style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: SEV_COLOR[f.severity] ?? T.fg2,
                        }}
                    >
                        {f.severity}
                    </span>
                    <span style={{ fontSize: 12 }}>{f.title}</span>
                    {f.file_path && (
                        <span style={{ ...mono, fontSize: 10, color: T.fg3 }}>
                            {f.file_path + (f.line_start ? ':' + f.line_start : '')}
                        </span>
                    )}
                    <span style={{ fontSize: 10, color: T.fg3 }}>{`${f.kind}/${f.reviewer}`}</span>
                    <span style={{ flex: 1 }} />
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

function PatchCard({ patch: p, workspacePath: ws }) {
    const openDiffViewer = useDiffViewer();
    const { expanded, patchDetails, togglePatch, busy, act, reloadPatch, say, verifiers } =
        useWorkspace();
    const { bi, t } = useLanguage();
    const { api, betterSidebarService } = useHost();
    const [decisionForm, setDecisionForm] = useState(null);
    const [decisionDraft, setDecisionDraft] = useState({
        summary: '',
        command: '',
        check_type: 'verification',
        findings: '',
    });

    const open = !!expanded[p.id];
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
                return true;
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
                return true;
            }
            await api(`patchsets/${p.id}/reviews`, {
                body: {
                    kind: 'human',
                    status: action === 'changes' ? 'changes_requested' : 'accepted',
                    summary,
                    findings: findingsForReview,
                },
            });
            return true;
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
        });

    const sidebarSvc = betterSidebarService();

    return (
        <div style={{ borderTop: `1px solid ${T.hairline}`, padding: PAD.row }}>
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    flexWrap: 'wrap',
                }}
                onClick={() => togglePatch(p.id)}
            >
                <span style={{ color: T.fg3, fontSize: FS.hint }}>{open ? '▾' : '▸'}</span>
                <b style={{ fontSize: FS.title }}>{`PatchSet #${p.sequence}`}</b>
                <span style={{ ...mono, fontSize: 11, color: T.fg3 }}>
                    {p.branch ?? bi('无分支', 'No branch')}
                </span>
                <span style={SMALL}>
                    {`${(p.changed_files ?? []).length} ${bi('文件', 'files')} · ${p.insertions ?? 0}+ ${p.deletions ?? 0}-`}
                </span>
                <span style={{ flex: 1 }} />
                <Pill s={gate ? (gate.ready ? 'gate_ready' : 'gate_blocked') : 'pending'} />
            </div>
            <div style={{ ...mono, fontSize: 10, color: T.fg3, marginTop: 3 }}>
                {`${p.id} · diff ${(p.diff_sha256 ?? '').slice(0, 16)}…`}
            </div>
            {open && (
                <div
                    style={{
                        marginTop: 8,
                        padding: '8px 10px',
                        border: `1px solid ${T.hairline}`,
                        borderRadius: 8,
                    }}
                >
                    <div style={{ ...SMALL, marginBottom: 8 }}>
                        {`Base ${p.base_commit_sha ?? '—'} → Head ${p.head_commit_sha ?? '—'}`}
                    </div>
                    <PatchChangedFiles files={changedFiles} />
                    <PatchGateSummary gate={gate} />
                    <PatchEvidenceLists reviews={reviews} checks={checks} approvals={approvals} />
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <PrimButton
                            variant="primary"
                            busy={busy === `patch:accepted:${p.id}`}
                            disabled={busy != null || !gate}
                            onClick={(e) => {
                                e.stopPropagation();
                                beginDecision('accepted');
                            }}
                        >
                            {bi('审查通过', 'Accept review')}
                        </PrimButton>
                        <PrimButton
                            busy={busy === `patch:changes:${p.id}`}
                            disabled={busy != null || !gate}
                            onClick={(e) => {
                                e.stopPropagation();
                                beginDecision('changes');
                            }}
                        >
                            {bi('要求修改', 'Request changes')}
                        </PrimButton>
                        <PrimButton
                            busy={busy === `patch:test:${p.id}`}
                            disabled={busy != null || !gate}
                            onClick={(e) => {
                                e.stopPropagation();
                                beginDecision('test');
                            }}
                        >
                            {bi('记录测试通过', 'Record passing test')}
                        </PrimButton>
                        <PrimButton
                            variant="primary"
                            busy={busy === `patch:approve:${p.id}`}
                            disabled={busy != null || !gate || !gate.reviewed}
                            title={
                                gate && !gate.reviewed
                                    ? bi(
                                          '必须先有 accepted review',
                                          'An accepted review is required first',
                                      )
                                    : bi(
                                          'Maintainer 批准（绑定当前 diff SHA）',
                                          'Maintainer approval (bound to current diff SHA)',
                                      )
                            }
                            onClick={(e) => {
                                e.stopPropagation();
                                beginDecision('approve');
                            }}
                        >
                            {bi('Maintainer 批准', 'Maintainer approval')}
                        </PrimButton>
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
                        <PrimButton
                            disabled={busy != null}
                            onClick={(e) => {
                                e.stopPropagation();
                                openDiffViewer(
                                    d?.diff ?? p.diff ?? '',
                                    `PatchSet #${p.sequence} · ${p.branch ?? 'unbranched'}`,
                                );
                            }}
                        >
                            {bi('查看 Diff', 'View diff')}
                        </PrimButton>
                        {ws && headSha && sidebarSvc && (
                            <PrimButton
                                disabled={busy != null}
                                title={t('wtOpenHint')}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    sidebarSvc.openTab({
                                        type: 'diff',
                                        title: `PatchSet #${p.sequence}`,
                                        diff: {
                                            kind: 'commit',
                                            hash: headSha.slice(0, 8),
                                            hashFull: headSha,
                                            subject: `PatchSet #${p.sequence}`,
                                            worktree: ws,
                                            repoRoot: ws,
                                        },
                                    });
                                }}
                            >
                                {t('wtSidebarDiff')}
                            </PrimButton>
                        )}
                    </div>
                    <PatchFindingsList findings={findings} busy={busy} onResolve={resolveFinding} />
                </div>
            )}
        </div>
    );
}

// 独立的 Patch Review 工作台页面（从 app.jsx 抽离，并按工单补传 workspacePath）。
function PatchReviewView() {
    const { cc, workItems } = useWorkspace();
    const { bi } = useLanguage();
    const patches = cc?.patchsets ?? [];
    const workspaceByItem = new Map(
        workItems
            .filter((item) => item.workspace_path)
            .map((item) => [item.id, item.workspace_path]),
    );
    return (
        <Section title={bi('补丁审查工作台', 'Patch Review Workbench')} count={patches.length}>
            {patches.length ? (
                patches.map((patch) => (
                    <PatchCard
                        key={patch.id}
                        patch={patch}
                        workspacePath={workspaceByItem.get(patch.work_item_id)}
                    />
                ))
            ) : (
                <EmptyState>
                    {bi(
                        '暂无 PatchSet。issue-fix 工作流的实施任务完成后会自动登记。',
                        'No PatchSets. The issue-fix workflow registers one after implementation completes.',
                    )}
                </EmptyState>
            )}
        </Section>
    );
}

export { PatchCard, PatchReviewView };
