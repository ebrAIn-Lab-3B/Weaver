---
id: TASK-022
type: task
title: Publish to a registry
requirement: REQ-004
issue: https://github.com/ebrAIn-Lab-3B/Weaver/issues/45
repository: ebrAIn-Lab-3B/Weaver
assignee_type: human
criteria: [AC-003]
assignee: blcktgr73
---

# TASK-022 Publish to a registry

Tracked in [Issue #45](https://github.com/ebrAIn-Lab-3B/Weaver/issues/45). Ownership is recorded here; the Kanban column comes from the Issue ([DEC-003](../decisions/DEC-003-board-status-mapping.md), [DEC-005](../decisions/DEC-005-task-files.md)).

Create the publisher account and token, then publish to the Marketplace and/or Open VSX. Keep tokens in CI secrets.

## Deferred

Deferred by the maintainer on 2026-10-30. When picked up, start with the VS Code Marketplace (publisher `palab`, matching the extension ID `palab.weaver`); Open VSX follows. Publish a pre-release first, and put tokens in repository secrets only.

The publisher and extension ID were subsequently changed to `ebrain-lab` and `ebrain-lab.weaver` by [DEC-021](../decisions/DEC-021-ebrain-lab-names-and-first-official-release.md). The GitHub Actions workflow uses trusted publishing without a token.

## Publication evidence

- [PR #437](https://github.com/ebrAIn-Lab-3B/Weaver/pull/437) prepared the publishing workflow and Marketplace icon.
- The [publishing workflow](https://github.com/ebrAIn-Lab-3B/Weaver/actions/runs/46272517266) published `ebrain-lab.weaver` version `0.1.27` as a pre-release on 2026-11-29. The publisher management page later showed the version with a green check and Public availability.
- After Marketplace verification, `vsce search ebrain-lab` returned the extension and `code --install-extension ebrain-lab.weaver --pre-release` installed version `0.1.27` into a separate extensions directory. The installed VSIX had previously opened Overview in a normal VS Code window. The Marketplace-installed copy has not been opened for an interactive smoke test.
- On 2026-12-03, [the publishing workflow](https://github.com/ebrAIn-Lab-3B/Weaver/actions/runs/47039382064) reported `ebrain-lab.weaver` version `0.1.28` published as a pre-release. Immediately afterward, installation in a separate VS Code profile still returned `0.1.27`, and an explicit request for `0.1.28` returned not found. Marketplace availability and installation of `0.1.28` remain to be confirmed; the workflow result alone does not prove that clients can install it. The [GitHub Release](https://github.com/ebrAIn-Lab-3B/Weaver/releases/tag/v0.1.28) includes the VSIX and CLI bundle.
- Open VSX remains a follow-up; the requirement accepts either registry.
