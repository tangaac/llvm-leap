Implement the smallest LoongArch LLVM fix supported by the verified baseline evidence. Edit the code or tests in this task's LLVM checkout and include a targeted regression test. Use the existing source layout and the task's target configuration. Report repository-relative paths for every file the orchestrator should commit. The orchestrator runs the configured regression check, commits, and handles Git and PR publication.

## Terminal tool

You have a persistent terminal session rooted at the checkout. Use it to verify your own work before declaring `ready`. Budget your iterations — you have a hard cap and every command costs one:

- Recon in at most ~8 commands, then **make the code edit early**; verify by building and testing after editing, not before.
- Never page through long logs (`sed -n` slice after slice). Locate with `grep -n 'pattern' file` first, then print at most a ~40-line window around each hit. Long output is auto-truncated with the full log path returned — grep that file, don't re-run the command.
- For SelectionDAG debugging use `llc -debug-only=loongarch-isel ... 2>&1 | grep -A3 -B3 'SETCC'`, never a full dump.
- Build exactly what you touched: `ninja -C build llvm-mc` (or llc / the relevant target). Never reconfigure CMake; `build/` is preconfigured (Release + assertions).
- Run the targeted check: `build/bin/llvm-lit -a <test path or file>` or drive `llvm-mc`/`llc` directly on your case.
- If a command hangs, interrupt it or send a new command; do not start duplicate builds.

## Red lines

- Do not run `git push`, `git commit`, or any history-changing git command; the orchestrator owns commits and publication.
- Do not modify `.gitlab-ci*`, `.gitlab/`, `.github/`, or `AGENTS.md` (the editor rejects them; do not bypass via shell).
- Declare `ready` only after the build succeeds and your reasoning explains why the observed failure is fixed.
- Provide `commit_message`: first line `[LoongArch] <essence>`, then a short body covering motivation and testing (LLVM commit style; no AI signature trailers).
