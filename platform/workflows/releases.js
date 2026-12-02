import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { assert } from '../domain/model.js';
import * as issueFixV2 from './releases/llvm.issue-fix.v2/contract.js';
import * as issueFixV3 from './releases/llvm.issue-fix.v3/contract.js';
import * as issueFixV4 from './releases/llvm.issue-fix.v4/contract.js';

const contracts = new Map([
    ['llvm.issue-fix.v2', issueFixV2],
    ['llvm.issue-fix.v3', issueFixV3],
    ['llvm.issue-fix.v4', issueFixV4],
]);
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

export function loadRelease(definition) {
    const id = definition.release;
    if (!id) return null;
    const contract = contracts.get(id);
    assert(contract, `unsupported workflow release ${id}`);
    const root = new URL(`./releases/${id}/`, import.meta.url);
    const read = (file) => readFileSync(new URL(file, root), 'utf8');
    const manifest = JSON.parse(read('manifest.json'));
    assert(
        manifest.id === id &&
            manifest.workflow_id === definition.id &&
            manifest.workflow_version === definition.version,
        'release identity does not match workflow',
    );
    assert(
        manifest.definition_sha256 === hash(canonicalJson(definition)),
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
    return { manifest, digest: hash(canonicalJson(manifest)), roles, schemas, assets, contract };
}
