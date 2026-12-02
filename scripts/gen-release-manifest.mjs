// Generate/refresh a workflow release manifest (scripts/gen-release-manifest.mjs).
//
//   node scripts/gen-release-manifest.mjs <release-id> <definition.json>
//
// Digest rules mirror platform/workflows/releases.js#loadRelease exactly:
//   - definition_sha256 = sha256(canonicalJson(definition)) where canonicalJson
//     recursively sorts object keys before stringifying;
//   - files.<name> = sha256(raw file content) for every asset in the release
//     directory (manifest.json itself excluded).
// A published contract is immutable once released; re-running this script is
// only legitimate while preparing the release commit, never afterwards.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const canonicalJson = (value) =>
    JSON.stringify(
        value,
        (_key, entry) =>
            entry && typeof entry === 'object' && !Array.isArray(entry)
                ? Object.fromEntries(
                      Object.keys(entry)
                          .sort()
                          .map((key) => [key, entry[key]]),
                  )
                : entry,
    );
const hash = (data) => createHash('sha256').update(data).digest('hex');

const [releaseId, definitionPath] = process.argv.slice(2);
if (!releaseId || !definitionPath) {
    console.error('usage: node scripts/gen-release-manifest.mjs <release-id> <definition.json>');
    process.exit(1);
}
const definition = JSON.parse(readFileSync(definitionPath, 'utf8'));
const root = new URL(
    `../platform/workflows/releases/${releaseId}/`,
    import.meta.url,
);
const files = Object.fromEntries(
    readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== 'manifest.json')
        .map((entry) => entry.name)
        .sort()
        .map((name) => [name, hash(readFileSync(new URL(name, root), 'utf8'))]),
);
const manifest = {
    id: releaseId,
    workflow_id: definition.id,
    workflow_version: definition.version,
    definition_sha256: hash(canonicalJson(definition)),
    files,
};
const out = path.join(root.pathname, 'manifest.json');
writeFileSync(out, JSON.stringify(manifest, null, 4) + '\n');
console.log(`manifest written: ${out}`);
console.log(`  workflow: ${manifest.workflow_id}@${manifest.workflow_version}`);
console.log(`  definition_sha256: ${manifest.definition_sha256}`);
console.log(`  files: ${Object.keys(files).join(', ')}`);
