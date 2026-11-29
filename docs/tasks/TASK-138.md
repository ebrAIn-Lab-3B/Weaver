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

The implementation is merged in [PR #432](https://github.com/ebrAIn-Lab-3B/Weaver/pull/432); live CLI verification was recorded in [PR #433](https://github.com/ebrAIn-Lab-3B/Weaver/pull/433). Neither PR closes the task Issue. Review the acceptance criteria and evidence below before closing the Issue or marking the task Verified.

The shared reconciliation plan retains a repository-qualified finding identity on each action and reports shared-issue duplicates instead of silently dropping the additional finding. The status-choice action binds its approval to the selected Project, item, repository scope, Issue state and labels, board Status, options, effective rules and choice. It re-reads the workspace, setup, rules, Issue and selected Project before a write and verifies them again afterwards. The editor uses the same action and the CLI performs the same-scope reconciliation recheck.

Controlled tests cover finding identity, different findings on the same Issue, cancellation, stale state, no-op repeat and a Project automation changing state after a label write. `npm run check`, the complete `npm test` suite, and the VS Code 1.148.0 reconciliation extension-host test were run locally. The host checks readable outcomes for incomplete and unavailable rechecks, failed actions and changed plans using mocked data; independent review has not been established. GitHub does not provide an atomic compare-and-set across these reads and the label mutation.

A locally packaged VSIX (SHA-256 `eb988e1bb9a7f0dda49d9f08b9cf884c8c1b0acf0795ab09f58c19d708d89b46`) was installed into an isolated extensions directory. The VS Code 1.148.0 `packaged-overview` host test passed activation and Overview opening. This does not verify the interactive resolution flow or the user's installed extension.

On 2026-11-29, after merge commit `44072de155eb5a0ab21d168c89cae8ce5af33d8a`, individually approved CLI actions restored two private test fixtures: label-source Issue #2 in Project #8 received `status:backlog`, and board-source Issue #1 in Project #9 received Status `Todo`. Weaver reported both actions done and their targeted findings resolved. Independent GitHub reads confirmed both Issues remained open, the first Project Status remained `Todo`, and the second Issue retained its `task` label. Replanning the same choices produced no further targeted status action. The label-source command exited 1 because an unrelated file-PR proposal remained unconfirmed; no such PR was approved. Other fixture findings remain. This is live CLI evidence, not a physical UI test or independent review.
