// Report facts stay separate from Markdown presentation. Remote Markdown only uses
// bounded text and commit-bound records, never an Agent-authored message body.
import { redactSessionText } from '../runtime/redaction.js';

const list = (value) => Array.isArray(value) ? value : [];
const clean = (value, limit = 700) =>
    redactSessionText(String(value ?? '').slice(0, limit * 2)).replace(/\s+/g, ' ').trim().slice(0, limit);
const label = (zh, en) => ({ zh, en });
const item = (value, heading = null) => ({ heading, value: clean(value) });
const items = (values, limit = 8) => list(values).slice(0, limit).map((value) => item(value));
const section = (title, rows) => ({ title, rows: rows.filter(({ value }) => value) });
const filesOf = (patch) => list(patch?.changed_files).map((file) =>
    typeof file === 'string' ? file : file?.new_path ?? file?.path ?? file?.old_path).filter(Boolean);
const findingPriority = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

function verificationSection(checks) {
    return section(label('验证记录', 'Verification records'), list(checks).slice(-8).map((check) =>
        item([
            { passed: '通过', failed: '失败', skipped: '跳过' }[check.status] ?? check.status,
            check.command, check.exit_code == null ? null : `exit ${check.exit_code}`,
        ].filter(Boolean).join(' · '), clean(check.check_type, 80))));
}

function walkthroughSection(output, patch) {
    const files = new Set(filesOf(patch));
    const described = new Set();
    const rows = [];
    for (const group of list(output.walkthrough).slice(0, 5)) {
        const verifiedFiles = list(group?.files).filter((file) => files.has(file));
        if (!verifiedFiles.length) continue;
        for (const file of verifiedFiles) described.add(file);
        rows.push(item([group.change, group.reason].filter(Boolean).join('。'),
            verifiedFiles.slice(0, 6).map((file) => clean(file, 240)).join('、')));
    }
    const remaining = [...files].filter((file) => !described.has(file));
    if (remaining.length) rows.push(item(
        remaining.slice(0, 12).join('、') + (remaining.length > 12 ? `（共 ${remaining.length} 个）` : ''),
        label('其余改动文件', 'Other changed files'),
    ));
    return { ...section(label('变更导读', 'Change walkthrough'), rows), table: ['文件组', '变更与原因'] };
}

function findingRows(findings) {
    const sorted = list(findings).filter(Boolean).toSorted((a, b) =>
        (findingPriority[a.severity] ?? 5) - (findingPriority[b.severity] ?? 5));
    const rows = sorted.slice(0, 15).map((f) => {
        const start = Number.isSafeInteger(f.line_start) && f.line_start > 0 ? f.line_start : null;
        const end = start && Number.isSafeInteger(f.line_end) && f.line_end > start ? f.line_end : null;
        const location = clean(f.file_path, 220) + (start ? `:${start}${end ? `–${end}` : ''}` : '');
        const heading = [String(f.severity ?? 'info').toUpperCase(), location, clean(f.title, 160)]
            .filter(Boolean).join(' · ');
        const row = item(f.description, heading);
        return {
            heading,
            value: row.value || clean(f.title),
            details: [
                { title: label('证据', 'Evidence'), value: clean(f.evidence) },
                { title: label('建议', 'Recommendation'), value: clean(f.suggestion) },
            ].filter(({ value }) => value),
        };
    });
    if (sorted.length > 15) rows.push(item(`其余 ${sorted.length - 15} 条请在 LAEP 补丁页查看。`));
    return rows;
}

export function stageReport(task, { patch, checks = [], review, delivery, approval } = {}) {
    if (!task?.output && !task?.error) return null;
    const output = task.output ?? {};
    const sections = [];
    let summary = clean(output.summary ?? task.error ?? output.error);
    switch (task.task_type) {
        case 'triage': {
            const plan = output.implementation_plan ?? {};
            const status = {
                reported: '报告人提供', inferred: '推断，待验证', unavailable: '缺少复现输入',
            }[output.reproduction_status];
            sections.push(
                section(label('复现与判断', 'Reproduction and diagnosis'), [
                    item(status, label('复现状态', 'Reproduction status')),
                    item(plan.reproduction, label('复现条件', 'Reproduction')),
                    item(plan.suspected_cause, label('原因判断', 'Suspected cause')),
                ]),
                section(label('实施计划', 'Implementation plan'), items(plan.steps)),
                section(label('拟验证项', 'Proposed checks'), items(plan.proposed_checks)),
            );
            break;
        }
        case 'implementation':
            sections.push(walkthroughSection(output, patch),
                section(label('用例说明', 'Test coverage reported by the agent'), items(output.tests)),
                verificationSection(checks.length ? checks : list(output.build_gate?.evidence).map((entry) => ({
                    check_type: entry.step,
                    status: entry.exit_code === 0 && !entry.timed_out ? 'passed' : 'failed',
                    command: entry.command,
                    exit_code: entry.exit_code,
                }))));
            break;
        case 'verification':
            sections.push(verificationSection(checks));
            break;
        case 'independent_review':
            summary = clean(review?.summary) || summary;
            sections.push(
                section(label('审查范围', 'Review scope'), items(review?.review_scope ?? output.review_scope)),
                section(label('审查发现', 'Review findings'), findingRows(review?.findings ?? output.findings)),
                section(label('覆盖缺口', 'Coverage gaps'), items(review?.coverage_gaps ?? output.coverage_gaps)),
            );
            break;
        case 'delivery':
            sections.push(section(label('投递结果', 'Delivery'), [
                item(delivery?.mr_url ?? output.mr_url, label('内部 MR', 'Internal merge request')),
                item(patch?.head_commit_sha, label('投递提交', 'Delivered commit')),
            ]));
            break;
        case 'human_checkpoint':
            sections.push(section(label('维护者决策', 'Maintainer decision'), [
                item(output.human_decision ?? task.status, label('检查点结果', 'Checkpoint result')),
                item(output.note ?? approval?.reason, label('理由', 'Reason')),
            ]));
            break;
        default:
            sections.push(
                section(label('改动文件', 'Changed files'), items(output.changed_files)),
                section(label('实际检查', 'Checks performed'), items(output.tests)),
                section(label('审查发现', 'Review findings'), findingRows(output.findings)),
            );
    }
    sections.push(
        section(label('范围与限制', 'Scope and limitations'), items(output.scope_limits)),
        section(label('阻塞与下一步', 'Blockers and next actions'), [
            ...items(output.blockers),
            item(output.next_action, label('下一步', 'Next action')),
            item(task.error && clean(task.error) !== summary ? task.error : null),
            item(output.patch_capture_error),
        ]),
    );
    const visible = sections.filter(({ rows }) => rows.length);
    return summary || visible.length ? { summary, sections: visible } : null;
}

export function deliveryTitle(workItem) {
    return clean(workItem.title, 180).replaceAll('@', '@\u200b') || 'LAEP patch';
}

function markdown(value) {
    return clean(value, 900)
        .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        .replace(/([\\`*_{}\[\]()!~|])/g, '\\$1')
        .replaceAll('@', '@\u200b').replace(/#(?=\d)/g, '#\u200b');
}

function sourceLink(value) {
    try {
        const url = new URL(value);
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
        url.search = '';
        url.hash = '';
        const href = url.href;
        if (/^(?:https?):\/\/[^\s<>]+$/.test(href)) return `- 来源工单：<${href}>`;
    } catch {
        // An external URL is optional.
    }
    return '';
}

const titleOf = (heading) => typeof heading === 'string' ? heading : heading?.zh;
function renderSections(sections = []) {
    return sections.flatMap(({ title, rows, table }) => [
        '', `### ${title.zh}`, '',
        ...(table ? [
            `| ${table[0]} | ${table[1]} |`, '| --- | --- |',
            ...rows.map((row) => `| ${markdown(titleOf(row.heading))} | ${markdown(row.value)} |`),
        ] : rows.flatMap((row) => [
            `- ${row.heading ? `**${markdown(titleOf(row.heading))}**：` : ''}${markdown(row.value)}`,
            ...list(row.details).map((detail) => `  - ${detail.title.zh}：${markdown(detail.value)}`),
        ])),
    ]);
}

export function renderIndependentReview({ patch, review, gate }) {
    if (!review) return null;
    const report = stageReport({ task_type: 'independent_review', output: review }, { review });
    const blockers = list(review.findings).filter((f) =>
        ['critical', 'high'].includes(f.severity) && f.resolution_status === 'open').length;
    const verdict = blockers || review.status === 'changes_requested' ? '需修改'
        : review.status === 'accepted' ? '审查范围内未发现阻塞问题' : '尚无明确结论';
    return [
        '## 独立审查报告',
        '', `**结论：${verdict}** · ${blockers} 项未解决的阻塞发现`,
        report?.summary ? markdown(report.summary) : '',
        '', `- 审查提交：${markdown(patch.head_commit_sha)}`,
        `- 审查记录：${markdown(review.id)}`,
        `- 平台验证：${gate?.checks_passed ? '通过' : '尚无满足门禁的通过证据'}`,
        ...renderSections(report?.sections),
        ...(!list(review.findings).length ? ['', '在已审查的范围内没有记录发现。'] : []),
        '', '维护者审批以 LAEP 对该补丁的记录为准。',
    ].join('\n');
}

export function renderMergeRequest({ item: workItem, patch, run, tasks, checks, review, gate }) {
    const triage = stageReport(tasks.find((task) => task.task_type === 'triage'));
    const implementation = stageReport(tasks.find((task) => task.task_type === 'implementation'), { patch });
    const changeSections = implementation?.sections ?? [walkthroughSection({}, patch)].filter(({ rows }) => rows.length);
    const reviewLabel = review?.status === 'changes_requested' || gate.blocking_findings
        ? `需处理（${gate.blocking_findings} 项未解决的阻塞发现）`
        : review?.status === 'accepted' ? '审查范围内未发现阻塞问题' : '尚无明确结论';
    const checksSection = verificationSection(checks);
    return [
        '## 摘要', '', markdown(implementation?.summary || workItem.title),
        ...(triage?.summary ? [`- **原问题**：${markdown(triage.summary)}`] : []),
        sourceLink(workItem.source_ref?.url),
        '', '## 验证与审查（生成时）',
        `- **平台验证**：${gate.checks_passed ? '通过' : '尚无满足门禁的通过证据'}`,
        `- **独立审查**：${reviewLabel}${review?.summary ? `。 ${markdown(review.summary)}` : ''}`,
        `- **维护者审批**：${gate.approved ? '已记录' : '待确认'}`,
        ...renderSections(changeSections),
        ...renderSections(checksSection.rows.length ? [checksSection] : []),
        '', '<details>', '<summary>补丁、运行与验证标识</summary>', '',
        `- 基线：${markdown(patch.base_commit_sha)}`,
        `- 补丁提交：${markdown(patch.head_commit_sha)}`,
        `- PatchSet：${markdown(patch.id)} · Diff SHA-256：${markdown(patch.diff_sha256)}`,
        `- LAEP Run：${markdown(run?.id)}${run ? ` · ${markdown(run.workflow_id)}@${run.workflow_version}` : ''}`,
        '', '</details>',
    ].filter((line) => line !== null).join('\n');
}

export function taskHandoff({ workItem, task, run, attempt, dependencies = [], successors = [],
    patch, artifacts = {}, required = [], checks = [], delivery, gate, trigger }) {
    const received = required.map((name) => ({
        name, available: artifacts[name] != null,
    }));
    const sources = dependencies.map((dependency) => ({
        id: dependency.id,
        title: clean(dependency.title, 160),
        status: dependency.status,
        attempt: dependency.attempt_count ?? null,
        summary: clean(dependency.report?.summary ?? dependency.output?.summary ?? dependency.error),
        section_titles: list(dependency.report?.sections).map((entry) => titleOf(entry.title)),
        next_action: clean(dependency.output?.next_action, 300),
    }));
    return {
        work_item: {
            id: workItem.id,
            title: clean(workItem.title, 200),
            source_url: clean(workItem.source_ref?.url, 400),
        },
        run_id: run.id,
        workflow: run.workflow_id ? { id: run.workflow_id, version: run.workflow_version } : null,
        task: { id: task.id, title: clean(task.title, 160), type: task.task_type, role: clean(task.owner_role, 80), attempt },
        previous_attempt: attempt > 1 ? clean(task.error ?? task.output?.summary) : null,
        trigger: trigger ? clean(trigger, 100) : null,
        sources,
        received,
        acceptance: list(task.acceptance_criteria).slice(0, 10).map((value) => clean(value)),
        patch: patch ? {
            id: patch.id, base: patch.base_commit_sha, head: patch.head_commit_sha, digest: patch.diff_sha256,
        } : null,
        checks: [...new Set([artifacts.verification, ...checks].filter(Boolean))].slice(0, 4).map((check) => ({
            command: clean(check.command),
            status: check.status,
            exit_code: check.exit_code,
        })),
        delivery: delivery ? { mr_url: clean(delivery.mr_url), patchset_id: delivery.patchset_id } : null,
        gate: gate ? {
            reviewed: gate.reviewed, checks_passed: gate.checks_passed,
            blocking_findings: gate.blocking_findings, approved: gate.approved,
        } : null,
        successors: successors.slice(0, 12).map((entry) => ({ title: clean(entry.title, 160), role: clean(entry.owner_role, 80) })),
    };
}

export function renderHandoffMarkdown(handoff) {
    if (!handoff) return null;
    const { task, work_item: item, patch, checks, delivery, gate } = handoff;
    const lines = [
        `## 执行交接 · ${markdown(task.title)}`, '',
        `- 工单：${markdown(item.title)} · ${markdown(item.id)}`,
        `- 运行：${markdown(handoff.run_id)}${handoff.workflow ? ` · ${markdown(handoff.workflow.id)}@${handoff.workflow.version}` : ''}`,
        `- 接收角色：${markdown(task.role)} · 第 ${task.attempt} 次尝试`,
    ];
    const origin = sourceLink(item.source_url);
    if (origin) lines.push(origin);
    if (handoff.trigger) lines.push(`- 触发来源：${markdown(handoff.trigger)}`);
    if (handoff.previous_attempt)
        lines.push(`- 上次尝试的记录：${markdown(handoff.previous_attempt)}`);
    lines.push('', '### 前序结果', '');
    if (!handoff.sources.length) lines.push('- 从当前工单开始，无前序步骤。');
    for (const source of handoff.sources) {
        const statuses = { succeeded: '已完成', skipped: '已跳过' };
        lines.push(`- **${markdown(source.title)}** · ${markdown(statuses[source.status] ?? source.status)}${source.attempt ? ` · 第 ${source.attempt} 次` : ''}${source.summary ? `：${markdown(source.summary)}` : ''}`);
        if (source.next_action) lines.push(`  - 前序建议：${markdown(source.next_action)}`);
        if (source.section_titles.length) lines.push(`  - 整份报告：在同一运行中打开前序步骤（${markdown(source.section_titles.join('、'))}）。`);
    }
    if (handoff.received.length) {
        lines.push('', '### 接收的材料', '');
        const names = { implementation_plan: '实施计划', patchset: '补丁快照', verification: '通过的验证证据' };
        for (const entry of handoff.received)
            lines.push(`- ${markdown(names[entry.name] ?? entry.name)}：${entry.available ? '已提供' : '缺失，需补齐'}`);
    }
    if (patch) {
        lines.push('', '### 补丁与门禁（领取时）', '',
            `- PatchSet：${markdown(patch.id)}`, `- 基线：${markdown(patch.base)}`,
            `- 补丁提交：${markdown(patch.head)}`, `- Diff SHA-256：${markdown(patch.digest)}`);
        for (const check of checks) lines.push(`- 验证记录：${markdown(check.status)} · ${markdown(check.command)}${check.exit_code == null ? '' : ` · exit ${check.exit_code}`}`);
        if (gate) lines.push(
            `- 检查：${gate.checks_passed ? '通过' : '缺少通过证据'}；评审：${gate.reviewed ? '已接受' : '未接受'}；开放阻塞：${gate.blocking_findings}；维护者批准：${gate.approved ? '已记录' : '未记录'}`,
        );
        if (delivery?.mr_url) lines.push(`- 内部 MR：${markdown(delivery.mr_url)}`);
    }
    lines.push('', '### 本步骤的验收要求', '',
        ...(handoff.acceptance.length ? handoff.acceptance.map((value) => `- ${markdown(value)}`) : ['- 使用工作流和角色所声明的验收条件。']),
        '', '### 后续交接', '',
        ...(handoff.successors.length ? handoff.successors.map((entry) =>
            `- 本步骤通过后，候选后续步骤：${markdown(entry.title)} · ${markdown(entry.role)}（由工作流检查依赖并安排）。`)
            : ['- 没有配置后续步骤；完成后将结果留在当前运行。']),
    );
    return lines.join('\n');
}
