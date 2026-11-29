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

The publisher and extension ID were subsequently changed to `ebrain-lab` and `ebrain-lab.weaver` by [DEC-021](../decisions/DEC-021-ebrain-lab-names-and-first-official-release.md). Marketplace publishing remains pending until the publisher is configured and a pre-release is published and installed. The prepared GitHub Actions workflow uses trusted publishing without a token.
