---
id: TASK-064
type: task
title: Read the lane used last first
requirement: REQ-005
issue: https://github.com/ebrAIn-Lab-3B/Weaver/issues/155
repository: ebrAIn-Lab-3B/Weaver
assignee_type: agent
criteria: [AC-001]
assignee: claude-code
---

# TASK-064 Read the lane used last first

Tracked in [Issue #155](https://github.com/ebrAIn-Lab-3B/Weaver/issues/155). Ownership is recorded here; the Kanban column comes from the Issue.

Split from [TASK-025](TASK-025.md). [DEC-015](../decisions/DEC-015-process-configuration.md) says the Overview reads the lane the person used last before the editor closed first. Today it reads lanes in the order the person chose, top lane first, because the editor does not record which lane was used last.

The original proposal was to record the lane used last, and read that lane first, then the other visible lanes as before.

## Scope decision (2026-11-29)

The maintainer decided that this task will not be implemented in the VS Code extension. This is a scope decision, not evidence that the proposed behavior was implemented or verified. Whether another application needs similar behavior is undecided; no implementation for another application is implied. The current extension reading order remains as described below.

## Earlier deferral (2026-11-21)

The maintainer deferred this optimization because it was not important to the current VS Code extension. The current implementation prioritizes visible lanes in their chosen order, with unfolded lanes before folded lanes. The deferral suggested revisiting active-project priority when an application addresses project and workspace context; the later scope decision above supersedes the deferral for the extension.
