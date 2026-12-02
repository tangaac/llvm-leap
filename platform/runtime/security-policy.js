import path from 'node:path';
import { assert, id, now } from '../domain/model.js';
import { emit, audit } from '../application/store.js';
import { makeExecutionEvent } from './executor-contract.js';
import { recordExecutionEvent } from './session-observability.js';

const SENSITIVE_PATH_PATTERNS = [
    /(?:^|\/)\.ssh(?:\/|$)/i,
    /(?:^|\/)\.aws(?:\/|$)/i,
    /(?:^|\/)\.gnupg(?:\/|$)/i,
    /(?:^|\/)\.env(?:\.[^/]+)?$/i,
    /(?:^|\/)api-token$/i,
    /(?:^|\/)gitlab-token$/i,
    /(?:^|\/)id_rsa(?:\.pub)?$/i,
    /(?:^|\/)id_ed25519(?:\.pub)?$/i,
    /\.pem$/i,
    /\.key$/i,
];

const DENY_COMMAND_PATTERNS = [
    { pattern: /\brm\s+-[^\s]*r[^\s]*f\s+\/(?:\s|$|\*)/i, reason: 'Destructive root filesystem deletion' },
    { pattern: /\bgit\s+push\b/i, reason: 'Automated git push is prohibited by platform policy' },
    { pattern: /\bgit\s+commit\b/i, reason: 'Automated git commit is prohibited in attempt workspaces' },
    { pattern: /\bcurl\b[^|]*\|\s*(?:sh|bash|zsh)\b/i, reason: 'Piped remote script execution is denied' },
    { pattern: /\bwget\b[^|]*\|\s*(?:sh|bash|zsh)\b/i, reason: 'Piped remote script execution is denied' },
    { pattern: /\b(?:mkfs|dd\s+if=|shutdown|reboot)\b/i, reason: 'System-level destructive command is denied' },
];

const APPROVAL_COMMAND_PATTERNS = [
    { pattern: /\brm\s+-[^\s]*r/i, reason: 'Recursive file removal requires operator approval' },
    { pattern: /\b(?:npm|pnpm|yarn)\s+(?:install|add|publish)\b/i, reason: 'Package installation or publishing requires operator approval' },
    { pattern: /\b(?:pip|pip3|cargo|go)\s+install\b/i, reason: 'External package installation requires operator approval' },
    { pattern: /\bdocker\s+(?:run|exec|build|rm|rmi)\b/i, reason: 'Container execution requires operator approval' },
    { pattern: /\bchmod\s+777\b/i, reason: 'Permissive mode change requires operator approval' },
    { pattern: /\bgit\s+(?:reset\s+--hard|clean\s+-f|checkout\s+--)\b/i, reason: 'Destructive git workspace reset requires operator approval' },
];

export class SecurityPolicy {
    #workspaceRoot;
    #allowWrite;

    constructor({ workspaceRoot = null, allowWrite = false } = {}) {
        this.#workspaceRoot = workspaceRoot ? path.resolve(workspaceRoot) : null;
        this.#allowWrite = Boolean(allowWrite);
    }

    evaluatePath(targetPath, { operation = 'read', workspaceRoot = this.#workspaceRoot } = {}) {
        const raw = String(targetPath ?? '').trim();
        if (!raw) return { decision: 'deny', risk: 'high', reason: 'Empty path is not allowed' };
        for (const re of SENSITIVE_PATH_PATTERNS) {
            if (re.test(raw)) {
                return {
                    decision: 'deny',
                    risk: 'critical',
                    reason: `Access to sensitive credential path "${raw}" is denied`,
                };
            }
        }
        if (workspaceRoot) {
            const root = path.resolve(workspaceRoot);
            const resolved = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(root, raw);
            const inside = resolved === root || resolved.startsWith(root + path.sep);
            if (!inside) {
                return {
                    decision: 'deny',
                    risk: 'high',
                    reason: `Path "${raw}" escapes isolated workspace boundary (${root})`,
                };
            }
        }
        if (operation === 'write' && !this.#allowWrite) {
            return {
                decision: 'deny',
                risk: 'medium',
                reason: 'Write operation denied under read-only security policy',
            };
        }
        return { decision: 'allow', risk: 'low', reason: 'Path within allowed boundary' };
    }

    evaluateCommand(command) {
        const cmd = String(command ?? '').trim();
        if (!cmd) return { decision: 'deny', risk: 'medium', reason: 'Empty command is not allowed' };
        for (const rule of DENY_COMMAND_PATTERNS) {
            if (rule.pattern.test(cmd)) {
                return { decision: 'deny', risk: 'critical', reason: rule.reason };
            }
        }
        for (const rule of APPROVAL_COMMAND_PATTERNS) {
            if (rule.pattern.test(cmd)) {
                return { decision: 'require_approval', risk: 'high', reason: rule.reason };
            }
        }
        return { decision: 'allow', risk: 'low', reason: 'Command classified as low risk' };
    }

    evaluateAction({ tool, command = null, filePath = null, operation = 'read', workspaceRoot = this.#workspaceRoot } = {}) {
        if (filePath) {
            const pathRes = this.evaluatePath(filePath, { operation, workspaceRoot });
            if (pathRes.decision !== 'allow') return { ...pathRes, tool };
        }
        if (command) {
            const cmdRes = this.evaluateCommand(command);
            if (cmdRes.decision !== 'allow') return { ...cmdRes, tool };
        }
        return { decision: 'allow', risk: 'low', reason: 'Action permitted', tool };
    }
}

// Persistent action-level high-risk approval queue backed by JsonStore.transaction.
export class ActionApprovalQueue {
    constructor(store) {
        this.store = store;
    }

    async requestApproval({
        run_id = null,
        task_id = null,
        session_id = null,
        role = null,
        tool,
        action_summary,
        command = null,
        file_path = null,
        risk = 'high',
        reason = '',
        kind = 'security_policy',
    }) {
        assert(tool || action_summary, 'tool or action_summary is required');
        return this.store.transaction((s) => {
            s.action_approvals ??= {};
            const row = {
                id: id('act'),
                kind,
                status: 'pending',
                run_id,
                task_id,
                session_id,
                role,
                tool: String(tool ?? 'unknown'),
                action_summary: String(action_summary ?? command ?? file_path ?? ''),
                command: command ?? null,
                file_path: file_path ?? null,
                risk,
                reason: String(reason ?? ''),
                decision: null,
                decided_by: null,
                decision_note: '',
                created_at: now(),
                decided_at: null,
            };
            s.action_approvals[row.id] = row;
            emit(s, 'ActionApprovalRequested', row.id, {
                run_id,
                task_id,
                tool: row.tool,
                risk,
                kind,
            });
            audit(s, role ?? 'security-policy', 'security.approval_request', 'action_approval', row.id, {
                tool: row.tool,
                risk,
                reason: row.reason,
            });
            recordExecutionEvent(
                makeExecutionEvent({
                    type: 'security.approval_required',
                    runId: run_id,
                    taskId: task_id,
                    childSessionId: session_id,
                    role,
                    payload: { approval_id: row.id, tool: row.tool, risk, reason: row.reason },
                }),
            );
            return row;
        });
    }

    async decide(approvalId, { decision, actor = 'maintainer', note = '' }) {
        assert(['approved', 'rejected'].includes(decision), 'decision must be approved or rejected');
        return this.store.transaction((s) => {
            const row = s.action_approvals?.[approvalId];
            assert(row, `action approval ${approvalId} not found`, 'NOT_FOUND');
            assert(row.status === 'pending', 'action approval already decided', 'CONFLICT');
            row.status = decision;
            row.decision = decision;
            row.decided_by = String(actor);
            row.decision_note = String(note ?? '');
            row.decided_at = now();
            emit(s, 'ActionApprovalDecided', row.id, {
                decision,
                actor: row.decided_by,
                run_id: row.run_id,
                task_id: row.task_id,
            });
            audit(s, actor, `security.approval_${decision}`, 'action_approval', row.id, {
                note: row.decision_note,
            });
            return row;
        });
    }

    list({ status = null, run_id = null, limit = 100 } = {}) {
        const rows = Object.values(this.store.read().action_approvals ?? {});
        return rows
            .filter((r) => (!status || r.status === status) && (!run_id || r.run_id === run_id))
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, limit);
    }

    get(approvalId) {
        return this.store.read().action_approvals?.[approvalId] ?? null;
    }
}
