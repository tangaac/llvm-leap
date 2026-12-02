// Knowledge module (candidate #4, architecture review 2026-11-30): LLVM
// engineering knowledge entries were five methods on the ~35-method
// PlatformService — a self-contained subdomain (draft/approved/archived
// lifecycle, fingerprint dedupe, version-bound edits) hiding inside the
// workflow aggregate. Extracted behind the SAME method names so callers
// (web-api, dsh-tools) change call targets, not call shapes.
//
// Shares the same JsonStore transaction path as PlatformService (state writes
// only through store.transaction — AGENTS.md rule 4), but has no dependency on
// workflows/runs/patchsets: the seam is the store, not the service.
import { assert, now, id } from '../domain/model.js';
import { emit, audit } from './store.js';

export class KnowledgeService {
    constructor(store) {
        this.store = store;
    }
    get(idValue) {
        return (
            Object.values(this.store.read().knowledge_entries ?? {}).find(
                (x) => x.id === idValue,
            ) ?? null
        );
    }
    async createKnowledge(input) {
        const title = String(input.title ?? '').trim(),
            content = String(input.content ?? '');
        assert(title, 'knowledge title is required');
        assert(content.trim(), 'knowledge content is required');
        assert(content.length <= 50000, 'knowledge content exceeds 50 KB');
        const tags = [
            ...new Set(
                (input.tags ?? []).map((x) => String(x).trim().toLowerCase()).filter(Boolean),
            ),
        ].slice(0, 30);
        return this.store.transaction((s) => {
            s.knowledge_entries ??= {};
            const fingerprint = `${title.toLowerCase()}\n${content}`;
            const existing = Object.values(s.knowledge_entries).find(
                (x) => x.fingerprint === fingerprint && x.status !== 'archived',
            );
            if (existing) return existing;
            const k = {
                id: id('know'),
                title,
                content,
                category: String(input.category ?? 'general').slice(0, 80),
                tags,
                status: 'draft',
                source_ref: input.source_ref ?? null,
                fingerprint,
                version: 1,
                created_by: String(input.created_by ?? 'web-user'),
                approved_by: null,
                created_at: now(),
                updated_at: now(),
            };
            s.knowledge_entries[k.id] = k;
            emit(s, 'KnowledgeEntryCreated', k.id, { category: k.category, tags: k.tags });
            audit(s, k.created_by, 'knowledge.create', 'knowledge', k.id, { title: k.title });
            return k;
        });
    }
    async listKnowledge({ query, category, status = 'approved', tag, limit = 100 } = {}) {
        const q = String(query ?? '')
                .trim()
                .toLowerCase(),
            rows = Object.values(this.store.read().knowledge_entries ?? {});
        return rows
            .filter(
                (x) =>
                    (!status || status === 'all' || x.status === status) &&
                    (!category || x.category === category) &&
                    (!tag || x.tags.includes(String(tag).toLowerCase())) &&
                    (!q || `${x.title} ${x.content} ${x.tags.join(' ')}`.toLowerCase().includes(q)),
            )
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
            .slice(0, Math.min(500, Math.max(1, Number(limit) || 100)))
            .map(({ fingerprint, ...x }) => x);
    }
    async updateKnowledge(idValue, patch) {
        return this.store.transaction((s) => {
            const k = s.knowledge_entries?.[idValue];
            assert(k, 'knowledge entry not found', 'NOT_FOUND');
            if (patch.expected_version !== undefined)
                assert(
                    Number(patch.expected_version) === k.version,
                    'knowledge entry changed; reload before editing',
                    'STALE_VERSION',
                );
            for (const key of ['title', 'content', 'category'])
                if (patch[key] !== undefined) k[key] = String(patch[key]);
            if (patch.tags !== undefined)
                k.tags = [
                    ...new Set(
                        patch.tags.map((x) => String(x).trim().toLowerCase()).filter(Boolean),
                    ),
                ].slice(0, 30);
            assert(k.title.trim() && k.content.trim(), 'title and content are required');
            assert(k.content.length <= 50000, 'knowledge content exceeds 50 KB');
            k.fingerprint = `${k.title.toLowerCase()}\n${k.content}`;
            k.version++;
            k.status = 'draft';
            k.approved_by = null;
            k.updated_at = now();
            emit(s, 'KnowledgeEntryUpdated', k.id, { version: k.version });
            audit(s, 'web-user', 'knowledge.update', 'knowledge', k.id, { version: k.version });
            return k;
        });
    }
    async approveKnowledge(idValue, actor = 'maintainer') {
        return this.store.transaction((s) => {
            const k = s.knowledge_entries?.[idValue];
            assert(k, 'knowledge entry not found', 'NOT_FOUND');
            k.status = 'approved';
            k.approved_by = String(actor);
            k.approved_at = now();
            k.updated_at = now();
            k.version++;
            emit(s, 'KnowledgeEntryApproved', k.id, { actor: k.approved_by, version: k.version });
            audit(s, actor, 'knowledge.approve', 'knowledge', k.id, {});
            return k;
        });
    }
    async archiveKnowledge(idValue, actor = 'maintainer') {
        return this.store.transaction((s) => {
            const k = s.knowledge_entries?.[idValue];
            assert(k, 'knowledge entry not found', 'NOT_FOUND');
            k.status = 'archived';
            k.updated_at = now();
            k.version++;
            emit(s, 'KnowledgeEntryArchived', k.id, { actor });
            audit(s, actor, 'knowledge.archive', 'knowledge', k.id, {});
            return k;
        });
    }
}
