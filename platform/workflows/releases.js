import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { assert } from '../domain/model.js';
import { defaultPackRegistry } from '../packs/registry.js';

const hash = (data) => createHash('sha256').update(data).digest('hex');

export function canonicalJson(value) {
    return JSON.stringify(value, (_key, entry) =>
        entry && typeof entry === 'object' && !Array.isArray(entry)
            ? Object.fromEntries(
                  Object.keys(entry)
                      .sort()
                      .map((key) => [key, entry[key]]),
              )
            : entry,
    );
}

export function loadRelease(definition, packRegistry = defaultPackRegistry()) {
    const id = definition.release;
    if (!id) return null;
    const entry = packRegistry.releaseEntry(id);
    assert(entry && entry.contract, `unsupported workflow release ${id}`);
    // 破坏性更新（2026-12-03）：旧 platform/workflows/releases/ 树已删除，
    // Domain Pack 必须显式提供 rootUrl，不再有隐式回退目录。
    assert(entry.rootUrl, `pack entry for ${id} must declare rootUrl`);
    const root = entry.rootUrl;
    const read = (file) => readFileSync(new URL(file, root), 'utf8');
    const manifest = JSON.parse(read('manifest.json'));
    assert(
        manifest.id === id &&
            manifest.workflow_id === definition.id &&
            manifest.workflow_version === definition.version,
        'release identity does not match workflow',
    );
    // Compare canonical digest without transient pack_id metadata injected by PackRegistry.
    const { pack_id: _packId, ...rawDefinition } = definition;
    const rawDigest = hash(canonicalJson(rawDefinition));
    const fullDigest = hash(canonicalJson(definition));
    assert(
        manifest.definition_sha256 === rawDigest || manifest.definition_sha256 === fullDigest,
        'workflow definition digest mismatch',
    );
    const assets = Object.fromEntries(
        Object.entries(manifest.files).map(([file, digest]) => {
            const content = read(file);
            assert(hash(content) === digest, `release file digest mismatch: ${file}`);
            return [file, content];
        }),
    );
    const roles = JSON.parse(assets['roles.json']);
    const schemas = JSON.parse(assets['schemas.json']);
    return {
        manifest,
        digest: hash(canonicalJson(manifest)),
        roles,
        schemas,
        assets,
        contract: entry.contract,
        policy: entry.policy ?? null,
        buildCapable: Boolean(entry.buildCapable),
        pack_id: entry.pack_id ?? null,
    };
}
