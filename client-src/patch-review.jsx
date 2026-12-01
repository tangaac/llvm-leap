import React, { useState } from 'react';
import { useDiffViewer } from './diff-viewer.jsx';
import { T, PAD, FS, mono, R, SEV_COLOR } from './styles.js';
import { useWorkspace } from './workspace-state.js';
import { useLanguage } from './language.jsx';
import { Pill, PrimButton } from './components.jsx';
import { useHost } from './host.jsx';

function PatchCard({ patch: p, workspacePath: ws }) {
    const openDiffViewer = useDiffViewer();
    const { expanded, patchDetails, togglePatch, busy, act, reloadPatch, say } = useWorkspace();
    const { text, t } = useLanguage();
    const { api, betterSidebarService } = useHost();
    const [decisionForm, setDecisionForm] = useState(null);
    const [decisionDraft, setDecisionDraft] = useState({ summary: '', command: '', findings: '' });
    const small = { fontSize: 11, color: T.fg3 };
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
    const blocking = findings.filter(
        (f) => f.resolution_status === 'open' && ['critical', 'high'].includes(f.severity),
    );
    const beginDecision = (kind) => {
        setDecisionForm(kind);
        setDecisionDraft({
            summary: kind === 'test' ? '' : '',
            command: kind === 'test' ? '' : '',
            findings: '',
        });
    };
    const submitDecision = async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const summary = decisionDraft.summary.trim();
        if (decisionForm !== 'test' && !summary) {
            say('请填写结论或理由');
            return;
        }
        if (decisionForm === 'test' && (!decisionDraft.command.trim() || !summary)) {
            say('请填写实际检查命令和结果摘要');
            return;
        }
        let findingsForReview = [];
        if (decisionForm === 'changes') {
            findingsForReview = decisionDraft.findings
                .split('\n')
                .map((title) => title.trim())
                .filter(Boolean)
                .map((title) => ({ severity: 'high', title, description: summary }));
        }
        const action = decisionForm;
        const result = await act(`patch-decision:${p.id}`, async () => {
            if (action === 'approve') {
                await api('approvals', {
                    body: {
                        subject_type: 'patchset',
                        subject_id: p.id,
                        subject_version: d.diff_sha256,
                        decision: 'approved',
                        actor_id: 'maintainer',
                        actor_role: 'maintainer',
                        reason: summary,
                    },
                });
                return true;
            }
            if (action === 'test') {
                await api('patchsets/' + p.id + '/checks', {
                    body: {
                        status: 'passed',
                        check_type: 'llvm-test',
                        command: decisionDraft.command.trim(),
                        summary,
                        evidence: [decisionDraft.command.trim()],
                    },
                });
                return true;
            }
            await api('patchsets/' + p.id + '/reviews', {
                body: {
                    kind: 'human',
                    reviewer_id: 'maintainer',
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
    return (
        <div key={p.id} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: PAD.row }}>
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
                <span style={{ color: T.fg3, fontSize: FS.hint }}>{text(open ? '▾' : '▸')}</span>
                <b style={{ fontSize: FS.title }}>{text('PatchSet #' + p.sequence)}</b>
                <span style={{ ...mono, fontSize: 11, color: T.fg3 }}>
                    {text(p.branch ?? '无分支')}
                </span>
                <span style={{ fontSize: 11, color: T.fg3 }}>
                    {`${(p.changed_files ?? []).length} 文件 · ${p.insertions ?? 0}+ ${p.deletions ?? 0}-`}
                </span>
                <span style={{ flex: 1 }} />
                <Pill s={gate ? (gate.ready ? 'gate_ready' : 'gate_blocked') : 'pending'} />
            </div>
            <div style={{ ...mono, fontSize: 10, color: T.fg3, marginTop: 3 }}>
                {text(p.id + ' · diff ' + (p.diff_sha256 ?? '').slice(0, 16) + '…')}
            </div>
            {open && (
                <div
                    style={{
                        marginTop: 8,
                        padding: '8px 10px',
                        border: `1px solid ${T.borderSoft}`,
                        borderRadius: 8,
                    }}
                >
                    <div style={{ fontSize: 11, color: T.fg3, marginBottom: 8 }}>
                        {`Base ${p.base_commit_sha ?? '—'} → Head ${p.head_commit_sha ?? '—'}`}
                    </div>
                    {(p.changed_files ?? []).length > 0 && (
                        <div
                            style={{
                                background: T.layer1,
                                borderRadius: R.inner,
                                padding: 8,
                                marginBottom: 8,
                            }}
                        >
                            <b style={{ fontSize: FS.meta }}>{text('变更文件')}</b>
                            {changedFiles.map((file, i) => {
                                const fp =
                                    typeof file === 'string'
                                        ? file
                                        : (file.path ?? file.new_path ?? file.old_path ?? '');
                                const cut = fp.lastIndexOf('/');
                                return (
                                    <div
                                        key={i}
                                        style={{
                                            ...mono,
                                            fontSize: 10,
                                            padding: '4px 0',
                                            borderTop: `1px solid ${T.borderSoft}`,
                                            color: T.fg2,
                                        }}
                                    >
                                        {typeof file === 'string' || fp
                                            ? [
                                                  cut >= 0 && (
                                                      <span key={'d'} style={{ color: T.fg3 }}>
                                                          {text(fp.slice(0, cut + 1))}
                                                      </span>
                                                  ),
                                                  <span key={'b'} style={{ color: T.fg }}>
                                                      {text(cut >= 0 ? fp.slice(cut + 1) : fp)}
                                                  </span>,
                                              ]
                                            : `${file.status ?? 'M'}  ${file.old_path ?? JSON.stringify(file)}`}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    {gate ? (
                        <div
                            style={{
                                display: 'flex',
                                gap: 8,
                                flexWrap: 'wrap',
                                fontSize: 11,
                                marginBottom: 8,
                            }}
                        >
                            <span>{text('质量门：')}</span>
                            <span style={{ color: gate.reviewed ? T.ok : T.fg3 }}>
                                {text(gate.reviewed ? '✓ 已评审' : '— 未评审')}
                            </span>
                            <span style={{ color: gate.checks_passed ? T.ok : T.fg3 }}>
                                {text(gate.checks_passed ? '✓ 测试通过' : '— 无通过的检查')}
                            </span>
                            <span style={{ color: gate.approved ? T.ok : T.fg3 }}>
                                {text(gate.approved ? '✓ 已批准' : '— 未批准')}
                            </span>
                            <span
                                style={{
                                    color: gate.blocking_findings ? T.err : T.fg3,
                                }}
                            >
                                {text(
                                    gate.blocking_findings
                                        ? `✗ ${gate.blocking_findings} 个阻塞 finding`
                                        : '✓ 无阻塞 finding',
                                )}
                            </span>
                            <span
                                style={{
                                    fontWeight: 700,
                                    color: gate.ready ? T.ok : T.warn,
                                }}
                            >
                                {text(gate.ready ? 'READY' : 'BLOCKED')}
                            </span>
                        </div>
                    ) : (
                        <div style={{ color: T.fg3, fontSize: FS.meta }}>{text('载入中…')}</div>
                    )}
                    {gate && !gate.reviewed && (
                        <p style={{ color: T.warn, fontSize: FS.meta, margin: '0 0 8px' }}>
                            {text('批准前需要先记录已接受的人工审查。')}
                        </p>
                    )}
                    {reviews.length > 0 && (
                        <div
                            style={{
                                margin: '10px 0',
                                borderTop: `1px solid ${T.borderSoft}`,
                                paddingTop: 8,
                            }}
                        >
                            <b style={{ fontSize: 11, color: T.fg2 }}>审查结论</b>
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
                                        <span style={{ fontSize: 11, color: T.fg3 }}>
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
                                            {text(review.summary || '未填写审查摘要')}
                                        </span>
                                    </div>
                                ))}
                        </div>
                    )}
                    {checks.length > 0 && (
                        <div
                            style={{
                                margin: '10px 0',
                                borderTop: `1px solid ${T.borderSoft}`,
                                paddingTop: 8,
                            }}
                        >
                            <b style={{ fontSize: 11, color: T.fg2 }}>质量检查</b>
                            {checks
                                .slice()
                                .reverse()
                                .map((check) => (
                                    <div
                                        key={check.id}
                                        style={{
                                            borderTop: `1px solid ${T.borderSoft}`,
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
                                                {text(check.check_type ?? '检查')}
                                            </b>
                                            <span
                                                style={{
                                                    ...mono,
                                                    fontSize: 10,
                                                    color: T.fg3,
                                                    overflowWrap: 'anywhere',
                                                }}
                                            >
                                                {text(check.command || '未记录命令')}
                                            </span>
                                        </div>
                                        <div
                                            style={{
                                                fontSize: 11,
                                                color: T.fg2,
                                                marginTop: 3,
                                            }}
                                        >
                                            {text(check.summary || '未填写检查摘要')}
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
                                                    {`查看证据 · ${check.evidence.length} 项`}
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
                                                        <li
                                                            key={i}
                                                            style={{
                                                                overflowWrap: 'anywhere',
                                                            }}
                                                        >
                                                            {text(
                                                                typeof evidence === 'string'
                                                                    ? evidence
                                                                    : JSON.stringify(evidence),
                                                            )}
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
                                borderTop: `1px solid ${T.borderSoft}`,
                                paddingTop: 8,
                            }}
                        >
                            <b style={{ fontSize: 11, color: T.fg2 }}>批准记录</b>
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
                                        <span style={small}>
                                            {`${approval.actor_id ?? '维护者'} · ${approval.actor_role ?? ''}`}
                                        </span>
                                        <span
                                            style={{
                                                flex: '1 1 100%',
                                                fontSize: 11,
                                                color: T.fg2,
                                            }}
                                        >
                                            {text(approval.reason || '未填写批准理由')}
                                        </span>
                                    </div>
                                ))}
                        </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <PrimButton
                            variant="primary"
                            busy={busy === 'rev-ok:' + p.id}
                            disabled={busy != null || !gate}
                            onClick={(e) => { e.stopPropagation(); beginDecision('accepted'); }}
                        >
                            {text('审查通过')}
                        </PrimButton>
                        <PrimButton
                            busy={busy === 'rev-cr:' + p.id}
                            disabled={busy != null || !gate}
                            onClick={(e) => { e.stopPropagation(); beginDecision('changes'); }}
                        >
                            {text('要求修改')}
                        </PrimButton>
                        <PrimButton
                            busy={busy === 'chk:' + p.id}
                            disabled={busy != null || !gate}
                            onClick={(e) => { e.stopPropagation(); beginDecision('test'); }}
                        >
                            {text('记录测试通过')}
                        </PrimButton>
                        <PrimButton
                            variant="primary"
                            busy={busy === 'apr:' + p.id}
                            disabled={busy != null || !gate || !gate.reviewed}
                            title={
                                gate && !gate.reviewed
                                    ? '必须先有 accepted review'
                                    : 'Maintainer 批准（绑定当前 diff SHA）'
                            }
                            onClick={(e) => { e.stopPropagation(); beginDecision('approve'); }}
                        >
                            {text('Maintainer 批准')}
                        </PrimButton>
                        {decisionForm && (
                            <form
                                onSubmit={submitDecision}
                                onClick={(e) => e.stopPropagation()}
                                style={{ flex: '1 1 100%', display: 'grid', gap: 8, marginTop: 8 }}
                            >
                                {decisionForm === 'test' && (
                                    <input
                                        aria-label="实际检查命令"
                                        placeholder="实际检查命令，例如 ninja check-llvm"
                                        value={decisionDraft.command}
                                        onChange={(e) => setDecisionDraft((value) => ({ ...value, command: e.target.value }))}
                                    />
                                )}
                                <textarea
                                    aria-label={decisionForm === 'approve' ? '批准理由' : decisionForm === 'test' ? '实际检查结果' : '审查结论'}
                                    placeholder={decisionForm === 'approve' ? '批准理由' : decisionForm === 'test' ? '实际检查结果摘要' : decisionForm === 'changes' ? '要求修改的原因' : '审查结论'}
                                    rows={3}
                                    value={decisionDraft.summary}
                                    onChange={(e) => setDecisionDraft((value) => ({ ...value, summary: e.target.value }))}
                                />
                                {decisionForm === 'changes' && (
                                    <textarea
                                        aria-label="审查发现"
                                        placeholder="每行填写一条审查发现标题，可留空"
                                        rows={3}
                                        value={decisionDraft.findings}
                                        onChange={(e) => setDecisionDraft((value) => ({ ...value, findings: e.target.value }))}
                                    />
                                )}
                                <div style={{ display: 'flex', gap: 6 }}>
                                    <PrimButton variant="primary" disabled={busy != null} type="submit">{text('确认记录')}</PrimButton>
                                    <PrimButton disabled={busy != null} onClick={() => setDecisionForm(null)}>{text('取消')}</PrimButton>
                                </div>
                            </form>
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
                            {text('查看 Diff')}
                        </PrimButton>
                        {ws && headSha && betterSidebarService() && (
                            <PrimButton
                                disabled={busy != null}
                                title={t('wtOpenHint')}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    // 快照提交是主检出仓库里的真 commit
                                    // （commit-tree 产物，parent = patchset base），
                                    // better-sidebar 的 commit diff 正好渲染
                                    // 「该提交相对父提交的完整 patch」= PatchSet diff。
                                    betterSidebarService()?.openTab({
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
                    {findings.length > 0 && (
                        <div style={{ marginTop: 10 }}>
                            <div
                                style={{
                                    fontSize: 12,
                                    fontWeight: 600,
                                    color: T.fg2,
                                    marginBottom: 4,
                                }}
                            >
                                Findings
                                {` (${findings.length})`}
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
                                        {text(f.severity)}
                                    </span>
                                    <span style={{ fontSize: 12 }}>{text(f.title)}</span>
                                    {f.file_path && (
                                        <span
                                            style={{
                                                ...mono,
                                                fontSize: 10,
                                                color: T.fg3,
                                            }}
                                        >
                                            {text(
                                                f.file_path +
                                                    (f.line_start ? ':' + f.line_start : ''),
                                            )}
                                        </span>
                                    )}
                                    <span style={{ fontSize: 10, color: T.fg3 }}>
                                        {text(f.kind + '/' + f.reviewer)}
                                    </span>
                                    <span style={{ flex: 1 }} />
                                    {f.resolution_status === 'open' &&
                                    ['critical', 'high'].includes(f.severity) ? (
                                        <PrimButton
                                            busy={busy === 'fnd:' + f.id}
                                            disabled={busy != null}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                act('fnd:' + f.id, async () => {
                                                    await api('patchsets/' + p.id + '/findings', {
                                                        body: {
                                                            review_id: f.review_id,
                                                            finding_id: f.id,
                                                            resolution: 'resolved',
                                                        },
                                                    });
                                                    await reloadPatch(p.id);
                                                });
                                            }}
                                        >
                                            {text('标记已解决')}
                                        </PrimButton>
                                    ) : (
                                        <Pill s={f.resolution_status} />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export { PatchCard };
