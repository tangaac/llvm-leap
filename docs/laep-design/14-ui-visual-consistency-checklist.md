# LAEP UI review checklist

Use this checklist when changing either operator interface.

## Entry points

- Embedded DSH workspace: edit `client-src/`, rebuild `client.js`, then inspect the plugin in DSH Web.
- Standalone console: edit `platform/ui/`, start the console and inspect it in a browser.
- Keep both interfaces aligned with the same LAEP API and domain terminology.

## Interaction states

- Check the changed action in its normal, busy, success and failure states.
- Check the relevant empty state and a populated state.
- Confirm that destructive actions stay distinct from navigation and inspection.
- Confirm that role, attempt and PatchSet evidence is labelled with its source.

## Visual and language consistency

- Use shared spacing, typography, status colors and responsive breakpoints from the interface's existing design tokens.
- Check narrow and wide layouts.
- Check Chinese and English labels for wrapping, overflow and untranslated status names.
- Keep identifiers, commit hashes and paths readable without overpowering user-facing text.

Attach a screenshot of the affected interface to the review record.
