# Marketplace listing — PREPARED, publication HELD

This repository is **Marketplace-ready** but has **not** been published to the GitHub
Marketplace. Publishing is a deliberate, founder-owned action (issue
[wordis-bond#84](https://github.com/Latimer-Woods-Tech/wordis-bond/issues/84), item 5:
build approved; Marketplace publication held). Do not click publish without that sign-off.

## Why it is ready

- The repo is **public** (the Marketplace requires a public repository).
- [`action.yml`](./action.yml) has a `name`, a `description`, and a `branding` block
  (`icon: check-circle`, `color: purple`) — the three fields the Marketplace requires.
- The action name **"Word Is Bond — Voice Agent Test"** is unique.
- A release is tagged (`v1.0.0`) with the floating `v1` tag, and the runnable bundle is
  committed at `dist/index.js`.
- The [README](./README.md) documents inputs, outputs, and a real usage example.

## Publish click-path (for the founder — HELD until you decide)

1. Go to the repository's **Releases** page:
   `https://github.com/Latimer-Woods-Tech/wordis-bond-test-action/releases`.
2. Open the **`v1.0.0`** release (or **Draft a new release** and pick the `v1.0.0` tag).
3. On the release editor you will see **"Publish this Action to the GitHub Marketplace"** —
   tick that checkbox. GitHub validates `action.yml` (name, description, branding) inline.
4. Accept the **GitHub Marketplace Developer Agreement** if prompted (first listing only).
5. Choose the **primary category** `Continuous integration` and a secondary category such as
   `Testing`.
6. Confirm the icon/color preview (from `branding` in `action.yml`).
7. Click **Publish release**. The Action goes live at
   `https://github.com/marketplace/actions/word-is-bond-voice-agent-test`.

To list without cutting a new release later, you can also edit the existing `v1.0.0` release
and tick the same checkbox.

## Verification already done (does not require the Marketplace)

The action logic was run end-to-end against the live API using the hosted demo agent:

- **Pass:** `fail-on: threshold`, `threshold: 50` → score **97**, exit **0**.
- **Fail:** `fail-on: threshold`, `threshold: 99` → score **97 < 99**, `::error::`
  annotation emitted, exit **1**.
- **Regression:** default gate resolved the baseline (97) from the suite trend history,
  Δ 0, exit **0**.

## Post-publish

Update the status table in the core repo's
`docs/distribution/registry-submission.md` (add a **GitHub Marketplace** row) once the
listing is live, mirroring the existing per-target records there.
