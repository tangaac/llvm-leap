# LAEP delivery guide

This repository now contains two compatible layers:

- `pipeline/`: the existing operational LLVM issue → fix → quality gate → internal GitLab MR pipeline.
- `platform/`: LAEP's extensible engineering platform core, workflow registry/runner, Harness adapter, PatchSet review/approval model, API and web console.

## Run locally

```bash
npm install
npm test
npm run doctor
npm start
```

Open http://127.0.0.1:8787. The default database directory is `~/tangyan/laep`.

For the architecture, API, DSH tool list, migration and explicit deployment limitations, see [`platform/README.md`](platform/README.md).

## Existing DSH workflow

Continue using the current plugin installation instructions and scheduler setup in [`README.md`](README.md). After plugin reload, both the old `llvm_pipeline_*` tools and new `laep_*` tools are registered. Existing state is not auto-migrated or overwritten. Run `npm run import:legacy` only after backing up the pipeline data directory.
