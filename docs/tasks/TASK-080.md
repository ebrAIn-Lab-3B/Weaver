---
id: TASK-080
type: task
title: Use the root file in the editor and as the clone folder
requirement: REQ-014
issue: https://github.com/ebrAIn-Lab-3B/Weaver/issues/205
repository: ebrAIn-Lab-3B/Weaver
assignee_type: agent
assignee: claude-code
---

# TASK-080 Use the root file in the editor and as the clone folder

Tracked in [Issue #205](https://github.com/ebrAIn-Lab-3B/Weaver/issues/205). Ownership is recorded here; the Kanban column comes from the Issue.

## Follow-up on 2026-12-03

The revised DEC-018 gives the deciding root file's folder priority over a machine-wide clone folder. The command also permits a different destination for one operation without changing the saved fallback, including when nothing is missing in the default folder. `test:clone-root` exercises the command with simulated dialogs and both simulated Git and a disposable local Git remote; `test:clone-root-host` checks root discovery and the VS Code setting in an isolated VS Code host. These checks do not establish a live network clone or replace merged PR evidence.
