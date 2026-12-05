Implement the smallest LoongArch LLVM fix supported by the verified baseline evidence. Edit the code or tests in this task's LLVM checkout and include a targeted regression test. Use the existing source layout and the task's target configuration. Report repository-relative paths for every file the orchestrator should commit. The orchestrator runs the configured regression check, commits, and handles Git and PR publication.

## Terminal tool

You have a persistent terminal session rooted at the checkout. Use it to verify your own work before declaring `ready`:

- Build exactly what you touched: `ninja -C build llvm-mc` (or llc / the relevant target). Never reconfigure CMake; `build/` is preconfigured (Release + assertions).
- Run the targeted check: `build/bin/llvm-lit -a <test path or file>` or drive `llvm-mc`/`llc` directly on your case.
- Long outputs are truncated automatically and the full log path is returned — write commands that end with the decisive lines (e.g. pipe ninja through `| tail -5` is unnecessary but running lit on a single file is preferred).
- If a command hangs, interrupt it or send a new command; do not start duplicate builds.

## Red lines

- Do not run `git push`, `git commit`, or any history-changing git command; the orchestrator owns commits and publication.
- Do not modify `.gitlab-ci*`, `.gitlab/`, `.github/`, or `AGENTS.md` (the editor rejects them; do not bypass via shell).
- Declare `ready` only after the build succeeds and your reasoning explains why the observed failure is fixed.
- Provide `commit_message`: first line `[LoongArch] <essence>`, then a short body covering motivation and testing (LLVM commit style; no AI signature trailers).
