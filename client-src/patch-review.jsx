import React, { useEffect, useState } from 'react';
import { splitFilePath, stripMockPrefix } from './format.js';
import { useDiffViewer } from './diff-viewer.jsx';
import { T, FS, mono, R, SEV_COLOR, inputStyle } from './styles.js';
import { useWorkspace } from './workspace-state.js';
import { useLanguage } from './language.jsx';
import { Pill, PrimButton, Skeleton, EmptyState } from './components.jsx';
import { useHost } from './host.jsx';

const SMALL = { fontSize: 11, color: T.fg3 };

function PatchChangedFiles({ files }) {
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
                            fontSize: 12,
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
                                            fontSize: 11,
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
                                                fontSize: 11,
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
                                                fontSize: 11,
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
                        <span style={{ ...mono, fontSize: 11, color: T.fg3 }}>
                            {f.file_path + (f.line_start ? ':' + f.line_start : '')}
                        </span>
                    )}
                    <span style={{ fontSize: 11, color: T.fg3 }}>{`${f.kind}/${f.reviewer}`}</span>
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

function PatchCard({ patch: p, workspacePath: ws, selected = false }) {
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

    const sidebarSvc = betterSidebarService();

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

    const heading = (
        <>
            <span className="laep-record-copy">
                <strong className="laep-record-title">{`PatchSet #${p.sequence}`}</strong>
                <span className="laep-record-meta">
                    {p.branch ?? bi('无分支', 'No branch')}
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
                        {gate && !gate.reviewed && decisionButton('accepted', accept, 'primary')}
                        {gate?.reviewed &&
                            !gate.approved &&
                            decisionButton('approve', approve, 'primary')}
                        {!gate && (
                            <PrimButton variant="text" onClick={() => reloadPatch(p.id)}>
                                {bi('重新读取补丁', 'Reload patch')}
                            </PrimButton>
                        )}
                        <PrimButton
                            disabled={busy != null || !(d?.diff || p.diff)}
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
                        {gate && (
                            <details className="laep-disclosure laep-inline-actions">
                                <summary>{bi('其他操作', 'More actions')}</summary>
                                <div className="laep-list-toolbar">
                                    {decisionButton('changes', bi('要求修改', 'Request changes'))}
                                    {decisionButton(
                                        'test',
                                        bi('记录测试通过', 'Record passing test'),
                                    )}
                                    {gate.reviewed && decisionButton('accepted', accept)}
                                    {gate.approved && decisionButton('approve', approve)}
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
                    {findings.length > 0 && (
                        <PatchFindingsList
                            findings={findings}
                            busy={busy}
                            onResolve={resolveFinding}
                        />
                    )}
                    <details className="laep-disclosure">
                        <summary>
                            {changes} ({changedFiles.length})
                        </summary>
                        <PatchChangedFiles files={changedFiles} />
                    </details>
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
    const { cc, workItems, loadPatch, itemTitle, activePack } = useWorkspace();
    const { bi, relTime } = useLanguage();
    const [focusId, setFocusId] = useState(null);
    const items = new Map(workItems.map((item) => [item.id, item]));
    const patches = (cc?.patchsets ?? []).filter(
        (patch) => activePack === 'all' || items.has(patch.work_item_id),
    );
    const selected = patches.find((patch) => patch.id === focusId) ?? patches[0];
    const selectedId = selected?.id;

    useEffect(() => {
        if (selectedId) loadPatch(selectedId);
    }, [selectedId, loadPatch]);

    if (!patches.length)
        return (
            <section className="laep-sheet">
                <EmptyState>
                    {bi(
                        '暂无补丁。实施步骤完成后会在此登记。',
                        'No patches yet. Completed implementation steps will add them here.',
                    )}
                </EmptyState>
            </section>
        );

    return (
        <div className="laep-run-grid">
            <section className="laep-sheet laep-run-list" aria-label={bi('补丁列表', 'Patch list')}>
                <div className="laep-run-options">
                    {patches.map((patch) => (
                        <button
                            type="button"
                            className="laep-run-option"
                            key={patch.id}
                            aria-current={selectedId === patch.id ? 'true' : undefined}
                            onClick={() => setFocusId(patch.id)}
                        >
                            <span className="laep-record-title">
                                {stripMockPrefix(itemTitle(patch.work_item_id))}
                            </span>
                            <span className="laep-record-meta">
                                #{patch.sequence} · {relTime(patch.created_at)}
                            </span>
                        </button>
                    ))}
                </div>
            </section>
            <section className="laep-sheet">
                <PatchCard
                    key={selectedId}
                    patch={selected}
                    workspacePath={items.get(selected.work_item_id)?.workspace_path}
                    selected
                />
            </section>
        </div>
    );
}

export { PatchCard, PatchReviewView };
