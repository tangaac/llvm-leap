import { makeExecutionEvent } from './executor-contract.js';
import { recordExecutionEvent } from './session-observability.js';

export const CONDENSER_DEFAULTS = Object.freeze({
    maxChars: 24_000,
    maxDiffChars: 18_000,
    maxLogLines: 200,
    headLines: 60,
    tailLines: 100,
    maxEvents: 40,
});

const ERROR_LINE_RE = /(?:error:|fatal:|failed|exception|assert|panic|traceback|segmentation fault|undefined reference|FAIL\b)/i;

export class Condenser {
    #config;

    constructor(config = {}) {
        this.#config = { ...CONDENSER_DEFAULTS, ...config };
    }

    condenseLog(rawLog, meta = {}) {
        const text = String(rawLog ?? '');
        const lines = text.split('\n');
        if (lines.length <= this.#config.maxLogLines && text.length <= this.#config.maxChars) {
            return {
                condensed: false,
                text,
                stats: {
                    kind: 'log',
                    original_lines: lines.length,
                    condensed_lines: lines.length,
                    original_chars: text.length,
                    condensed_chars: text.length,
                },
            };
        }
        const head = lines.slice(0, this.#config.headLines);
        const tailStart = Math.max(this.#config.headLines, lines.length - this.#config.tailLines);
        const middle = lines.slice(this.#config.headLines, tailStart);
        const tail = lines.slice(tailStart);

        // Preserve diagnostic/error lines from the omitted middle section
        const salient = middle
            .map((line, idx) => ({ line, num: this.#config.headLines + idx + 1 }))
            .filter((x) => ERROR_LINE_RE.test(x.line))
            .slice(0, 30)
            .map((x) => `[L${x.num}] ${x.line}`);

        const omittedCount = middle.length;
        const parts = [
            ...head,
            '',
            `... [Condenser omitted ${omittedCount} middle log lines` +
                (salient.length ? `; preserved ${salient.length} error/failure lines below` : '') +
                '] ...',
            ...(salient.length ? ['--- Salient Error Lines ---', ...salient, '--- End Salient ---'] : []),
            '',
            ...tail,
        ];
        let out = parts.join('\n');
        if (out.length > this.#config.maxChars) {
            const half = Math.floor((this.#config.maxChars - 120) / 2);
            out =
                out.slice(0, half) +
                `\n... [Condenser truncated ${out.length - this.#config.maxChars} chars] ...\n` +
                out.slice(-half);
        }
        const stats = {
            kind: 'log',
            original_lines: lines.length,
            condensed_lines: out.split('\n').length,
            original_chars: text.length,
            condensed_chars: out.length,
            omitted_lines: omittedCount,
            salient_lines: salient.length,
        };
        this.#record(stats, meta);
        return { condensed: true, text: out, stats };
    }

    condenseDiff(rawDiff, meta = {}) {
        const text = String(rawDiff ?? '');
        if (text.length <= this.#config.maxDiffChars) {
            return {
                condensed: false,
                text,
                stats: {
                    kind: 'diff',
                    original_chars: text.length,
                    condensed_chars: text.length,
                },
            };
        }
        const sections = text.split(/(?=^diff --git )/m).filter(Boolean);
        const summaryHeader = [
            `[Condenser Diff Summary: ${sections.length} files, ${text.length} chars original]`,
        ];
        const perFileBudget = Math.max(
            600,
            Math.floor((this.#config.maxDiffChars - 500) / Math.max(1, sections.length)),
        );
        const condensedSections = sections.map((sec) => {
            const firstLine = sec.split('\n')[0] ?? '';
            if (sec.length <= perFileBudget) return sec;
            const headLen = Math.floor(perFileBudget * 0.65);
            const tailLen = Math.floor(perFileBudget * 0.25);
            return (
                sec.slice(0, headLen) +
                `\n... [Condenser truncated ${sec.length - headLen - tailLen} chars in ${firstLine}] ...\n` +
                sec.slice(-tailLen)
            );
        });
        const out = [...summaryHeader, ...condensedSections].join('\n');
        const stats = {
            kind: 'diff',
            files: sections.length,
            original_chars: text.length,
            condensed_chars: out.length,
        };
        this.#record(stats, meta);
        return { condensed: true, text: out, stats };
    }

    condenseEvents(events, meta = {}) {
        const list = Array.isArray(events) ? events : [];
        if (list.length <= this.#config.maxEvents) {
            return {
                condensed: false,
                events: list,
                summary: null,
                stats: { kind: 'events', original_count: list.length, condensed_count: list.length },
            };
        }
        const keepHead = Math.min(5, Math.floor(this.#config.maxEvents * 0.2));
        const keepTail = this.#config.maxEvents - keepHead;
        const head = list.slice(0, keepHead);
        const dropped = list.slice(keepHead, list.length - keepTail);
        const tail = list.slice(list.length - keepTail);
        const byType = dropped.reduce((acc, ev) => {
            const k = ev?.type ?? 'unknown';
            acc[k] = (acc[k] ?? 0) + 1;
            return acc;
        }, {});
        const summaryEvent = {
            id: 'condensed_summary',
            type: 'condenser.summary',
            timestamp: new Date().toISOString(),
            payload: {
                omitted_count: dropped.length,
                counts_by_type: byType,
            },
        };
        const out = [...head, summaryEvent, ...tail];
        const stats = {
            kind: 'events',
            original_count: list.length,
            condensed_count: out.length,
            omitted_count: dropped.length,
            counts_by_type: byType,
        };
        this.#record(stats, meta);
        return { condensed: true, events: out, summary: summaryEvent, stats };
    }

    condenseText(rawText, meta = {}) {
        const text = String(rawText ?? '');
        if (text.length <= this.#config.maxChars) {
            return {
                condensed: false,
                text,
                stats: { kind: 'text', original_chars: text.length, condensed_chars: text.length },
            };
        }
        return this.condenseLog(text, meta);
    }

    #record(stats, meta) {
        const event = makeExecutionEvent({
            type: 'condenser.applied',
            runId: meta.runId ?? null,
            taskId: meta.taskId ?? null,
            attemptId: meta.attemptId ?? null,
            childSessionId: meta.sessionId ?? null,
            role: meta.role ?? null,
            payload: stats,
        });
        recordExecutionEvent(event);
    }
}
