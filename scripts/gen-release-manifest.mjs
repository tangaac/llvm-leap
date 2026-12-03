// Generate/refresh a workflow release manifest across Domain Packs
// (scripts/gen-release-manifest.mjs).
//
// Usage:
//   node scripts/gen-release-manifest.mjs [--pack <pack-id>] <release-id> <definition.json>
//   node scripts/gen-release-manifest.mjs --all
//
// Digest rules mirror platform/workflows/releases.js#loadRelease exactly:
//   - definition_sha256 = sha256(canonicalJson(definition)) where canonicalJson
//     recursively sorts object keys before stringifying;
//   - files.<name> = sha256(raw file content) for every asset in the release
//     directory (manifest.json itself excluded).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const repoRoot = fileURLToPath(new URL('../', import.meta.url));

function resolveReleaseDir(releaseId, packId = null) {
    if (packId) {
        return path.join(repoRoot, 'platform', 'packs', packId, 'releases', releaseId);
    }
    const packsDir = path.join(repoRoot, 'platform', 'packs');
    if (existsSync(packsDir)) {
        for (const entry of readdirSync(packsDir, { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            const candidate = path.join(packsDir, entry.name, 'releases', releaseId);
            if (existsSync(candidate)) return candidate;
        }
    }
    throw new Error(`release directory not found for ${releaseId} under platform/packs/*/releases`);
}

function generateFor(releaseId, definitionPath, packId = null) {
    const rawDef = JSON.parse(readFileSync(definitionPath, 'utf8'));
    const { pack_id: _packId, ...definition } = rawDef;
    const rootDir = resolveReleaseDir(releaseId, packId);
    if (!existsSync(rootDir)) {
        throw new Error(`release directory not found: ${rootDir}`);
    }
    const files = Object.fromEntries(
        readdirSync(rootDir, { withFileTypes: true })
            .filter((entry) => entry.isFile() && entry.name !== 'manifest.json')
            .map((entry) => entry.name)
            .sort()
            .map((name) => [name, hash(readFileSync(path.join(rootDir, name), 'utf8'))]),
    );
    const manifest = {
        id: releaseId,
        workflow_id: definition.id,
        workflow_version: definition.version,
        definition_sha256: hash(canonicalJson(definition)),
        files,
    };
    const out = path.join(rootDir, 'manifest.json');
    writeFileSync(out, JSON.stringify(manifest, null, 4) + '\n');
    console.log(`manifest written: ${out}`);
    console.log(`  workflow: ${manifest.workflow_id}@${manifest.workflow_version}`);
    console.log(`  definition_sha256: ${manifest.definition_sha256}`);
    console.log(`  files: ${Object.keys(files).join(', ')}`);
}

const args = process.argv.slice(2);
if (args.includes('--all')) {
    const packsDir = path.join(repoRoot, 'platform', 'packs');
    let count = 0;
    for (const pack of readdirSync(packsDir, { withFileTypes: true })) {
        if (!pack.isDirectory()) continue;
        const defsDir = path.join(packsDir, pack.name, 'definitions');
        if (!existsSync(defsDir)) continue;
        for (const file of readdirSync(defsDir).filter((f) => f.endsWith('.json')).sort()) {
            const defPath = path.join(defsDir, file);
            const def = JSON.parse(readFileSync(defPath, 'utf8'));
            if (def.release) {
                generateFor(def.release, defPath, pack.name);
                count++;
            }
        }
    }
    console.log(`Generated ${count} multi-pack release manifest(s).`);
} else {
    let packId = null;
    const positional = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--pack' && args[i + 1]) {
            packId = args[++i];
        } else {
            positional.push(args[i]);
        }
    }
    const [releaseId, definitionPath] = positional;
    if (!releaseId || !definitionPath) {
        console.error(
            'usage: node scripts/gen-release-manifest.mjs [--pack <pack-id>] <release-id> <definition.json> | --all',
        );
        process.exit(1);
    }
    generateFor(releaseId, definitionPath, packId);
}
