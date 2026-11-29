---
id: TASK-138
type: task
title: Plan safe resolutions for individual findings
requirement: REQ-025
requirement_repository: ebrAIn-Lab-3B/Weaver
requirement_server: github.com
issue: https://github.com/ebrAIn-Lab-3B/Weaver/issues/427
repository: ebrAIn-Lab-3B/Weaver
assignee_type: agent
criteria: [AC-001, AC-002, AC-005]
assignee: codex
---

# TASK-138 Plan safe resolutions for individual findings

Tracked in [Issue #427](https://github.com/ebrAIn-Lab-3B/Weaver/issues/427). Ownership is recorded here; the configured process determines Kanban placement.

## Acceptance criteria

- Bind every planned reconciliation action to the exact finding, repository-qualified identity, Project and current facts; retain report-only findings and explicit reasons when no write is permitted.
- Keep Project addition and permitted projection repair deterministic, individually confirmed, checked against fresh configuration and inputs, and rechecked in the original scope. Refuse ambiguous or incomplete observations and safely report partial outcomes.
- Exercise distinct findings on the same Issue, incomplete inputs, stale data, cancellation, retries and same-scope post-action reads without requiring an AI service.

## Implementation and verification in progress

The shared reconciliation plan retains a repository-qualified finding identity on each action and reports shared-issue duplicates instead of silently dropping the additional finding. The status-choice action binds its approval to the selected Project, item, repository scope, Issue state and labels, board Status, options, effective rules and choice. It re-reads the workspace, setup, rules, Issue and selected Project before a write and verifies them again afterwards. The editor uses the same action and the CLI performs the same-scope reconciliation recheck.

Controlled tests cover finding identity, different findings on the same Issue, cancellation, stale state, no-op repeat and a Project automation changing state after a label write. `npm run check`, the complete `npm test` suite, and the VS Code 1.148.0 reconciliation extension-host test were run locally. The host checks readable outcomes for incomplete and unavailable rechecks, failed actions and changed plans using mocked data; a real status-label write and independent review have not been established. GitHub does not provide an atomic compare-and-set across these reads and the label mutation.

A locally packaged VSIX (SHA-256 `eb988e1bb9a7f0dda49d9f08b9cf884c8c1b0acf0795ab09f58c19d708d89b46`) was installed into an isolated extensions directory. The VS Code 1.148.0 `packaged-overview` host test passed activation and Overview opening. This does not verify the interactive resolution flow, a live write, or the user's installed extension.
