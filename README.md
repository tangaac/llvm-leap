# LAEP — LLVM AI Engineering Platform

LAEP runs configurable automations for LLVM engineering. Manual, cron and authenticated event triggers queue persistent runs. Actions run a guarded Agent profile, a registered script, or a workflow recipe. WorkItems, PatchSets, verification and maintainer decisions are tracked in the operator console.

The embedded DSH workspace is built from `client-src/` into `client.js`. A standalone bilingual console uses the same HTTP API and application services.

## Run

Use Node.js `>=24.9.0` and DSH `>=0.2.2-rc.1 <0.3.0`.

```sh
npm install
npm run build:client
npm start
```

The standalone console is available at `http://127.0.0.1:8787`. To load the embedded DSH workspace, start the DSH Web host from the repository root and install or reload this plugin:

```sh
npx @deepseek-ai/dsh web --no-open
```

For local development, run `npm run doctor` to inspect the LAEP data directory and registered workflows. Run `npm test` when you want the automated suite.

## Runtime configuration

- `LAEP_HOME` selects the data directory; the default is `~/tangyan/laep`.
- `LAEP_LLVM_CHECKOUT` selects the local LLVM checkout used for attempt workspaces.
- `GITLAB_TOKEN` supplies the GitLab read token. If unset, LAEP reads `~/.laep-gitlab-token` with mode `0600`.
- `LAEP_ENABLE_AGENT_WRITES=1` enables implementation writes inside an isolated attempt workspace.
- `LAEP_ENABLE_LOCAL_VERIFICATION=1` enables local LLVM verification. Use a dedicated build host with Git, CMake and Ninja.

GitHub upstream access is read-only. The GitLab panel reads project and Merge Request data; it does not manage Webhooks or perform remote writes.

## Execution model

- DSH tools and HTTP routes share `platform/application/service.js` and the LAEP store.
- Agent execution uses DSH Harness context. HTTP routes do not execute Agents.
- In **Automations**, configure a trigger and action, then queue a run to try it. The LAEP worker runs scripts. DSH processes Agent and workflow actions through `laep_dispatch_automation`. See [Setup and examples](platform/README.md#automations).
- Each Task attempt has its own lease and isolated worktree. Late results cannot replace a newer attempt or a cancelled Run.
- Reviews, verification evidence and maintainer approval bind to the same immutable PatchSet.

See [`README-LAEP.md`](README-LAEP.md) for the operator guide and [`platform/README.md`](platform/README.md) for API and storage details.
