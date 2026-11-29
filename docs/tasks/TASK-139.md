---
id: TASK-139
type: task
title: Provide explicit status resolution choices
requirement: REQ-025
requirement_repository: ebrAIn-Lab-3B/Weaver
requirement_server: github.com
issue: https://github.com/ebrAIn-Lab-3B/Weaver/issues/429
repository: ebrAIn-Lab-3B/Weaver
assignee_type: agent
criteria: [AC-003, AC-005]
assignee: codex
---

# TASK-139 Provide explicit status resolution choices

Tracked in [Issue #429](https://github.com/ebrAIn-Lab-3B/Weaver/issues/429). Ownership is recorded here; the configured process determines Kanban placement.

## Acceptance criteria

- For a status finding, show the actual effective source, current Issue state and labels, selected Project status and configured choices, including unavailable or ambiguous mappings and each choice's effects.
- A board-ahead or closed-Issue mismatch remains report-only under DEC-012. Provide a concrete manual decision path with links and consequences; do not silently authorize or execute a reversal, reopen or verification.
- Any permitted explicit choice must require individual approval, respect evidence and configured mappings, reject stale or incomplete observations and re-read the same scope after writes. Support label and board sources without organization-specific assumptions.
- Cover missing, conflicting and unreadable state, both sources, custom mappings, closed Issues, board-ahead cases, cancellation and stale or failed reads in English and Korean.

## Implementation and verification in progress

The implementation is merged in [PR #432](https://github.com/ebrAIn-Lab-3B/Weaver/pull/432); live CLI verification was recorded in [PR #433](https://github.com/ebrAIn-Lab-3B/Weaver/pull/433). Neither PR closes the task Issue. Review the acceptance criteria and evidence below before closing the Issue or marking the task Verified.

The shared planner describes each configured column, Issue state, label and Project projection, including unmapped, ambiguous or unreadable values. For an open Issue with no configured status label, a complete workspace and Project read, and an existing Project Status matching the selected column, the user can approve adding only the missing label. The action confirms the configured label exists and is active before planning and immediately before writing; it does not change Issue state or Project Status. A missing or changed observation blocks the write; a post-write discrepancy is reported as a failure requiring recheck. For a board-sourced open Issue with an unset Status and a unique configured option, a confirmed choice can instead set only the selected Project Status. Closed Issues, existing conflicting labels, board-ahead differences and verification remain manual or unavailable under the existing decision boundary.

Tests cover both source types, custom and ambiguous mappings, incomplete reads, closed Issues, approval, cancellation, stale data, repeat execution and post-write automation drift. The extension-host choice-flow test uses a mocked plan; the CLI integration test uses a stateful fake GitHub. A read-only plan against continuum-exporter observed closed Issues #20–#22 and did not offer a status write. Physical UI approval and independent review have not been established. This work is not yet verified or complete.

A locally packaged VSIX (SHA-256 `eb988e1bb9a7f0dda49d9f08b9cf884c8c1b0acf0795ab09f58c19d708d89b46`) was installed into an isolated extensions directory. The VS Code 1.148.0 `packaged-overview` host test passed activation and Overview opening. This does not verify the interactive resolution flow or the user's installed extension.

On 2026-11-29, a read-only `reconcile --choice ... --to Backlog` against the existing private board-source fixture Project #9 observed its Issue #1 already in `Todo` and returned no selected status-write action. The repository process declared `board-status`. This checks the observed no-op case only; it does not exercise an unset field or a live mutation.

On 2026-11-29, a read-only `reconcile --choice ... --to Backlog` against the private label-source fixture Project #8 observed Issue #2 open with `status:backlog` and Project Status `Todo`. It returned no selected action for that Issue; one unrelated file-PR proposal remained unconfirmed. A separate GitHub read confirmed the Issue and selected Project item values. This is a no-op observation, not a live write or physical UI test.

On 2026-11-29, the merged implementation at `44072de155eb5a0ab21d168c89cae8ce5af33d8a` executed individually approved choices against private fixtures. Action `a71d9f408498` added `status:backlog` to the open label-source Issue #2 while Project #8 remained `Todo`; action `bb1368bf73d0` set the open board-source Issue #1 in Project #9 from an unset Status to `Todo` while its `task` label remained. Both actions reported done and their targeted findings resolved; independent GitHub reads confirmed the resulting Issue and Project values. Replanning each choice produced no further targeted status action. The first command exited 1 because an unrelated file-PR proposal remained unconfirmed and other fixture findings remained. This verifies these live CLI paths only; physical UI approval and independent review remain unverified.
