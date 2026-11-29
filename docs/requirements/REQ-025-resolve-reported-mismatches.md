---
id: REQ-025
type: requirement
title: Resolve reported mismatches with explicit choices
status: draft
owner: ebrAIn.lab
story_ids: [US-069]
repository: ebrAIn-Lab-3B/Weaver
github_project: ebrAIn.lab Kanban
---

# Resolve reported mismatches with explicit choices

## Problem and outcome

Weaver already reports differences between repository artifacts, Issues, pull requests and Project items. A reported finding can lead only to a source or an evidence viewer, or an approved action can leave a different unresolved finding and an opaque JSON report. A person cannot consistently see what to do next or finish resolution in the Overview without a terminal or an agent.

For each reported finding, offer a deterministic, configured resolution path: an executable plan when permitted; explicit choices when intent is needed; or a concrete evidence, configuration, access or review step when a write is unsafe. Explain the outcome and remaining work after each action. An AI service is not required.

Requirement and task intent and evidence live in repository artifacts; the authoritative representation of status and fields is selected by the repository's effective process. Do not assume an organization's labels, roles, board or state mapping. Build on REQ-006 and REQ-009 and reuse the existing CLI and reconciliation safeguards in REQ-024. Preserve DEC-008, DEC-012, DEC-016 and the existing evidence and exception rules; a proposed change to the report-only board-ahead boundary requires a separately reviewed decision.

## Acceptance criteria

- **AC-001 — Finding to resolution.** From each actionable Overview finding, identify its exact repository, task, Issue, Project item and finding type when known; use current effective configuration and observations to offer applicable fixes, decision paths or an actionable reason and source links. Do not claim a fix exists when it cannot be executed.
- **AC-002 — Safe rule-based fixes.** Offer only unambiguous, policy-permitted actions for missing Project membership and projections behind their configured source. Show target and before/after effects, Project automation risks when relevant, and obtain approval for each write. Never infer absence from inaccessible or incomplete data or duplicate existing Issues, Project items or labels.
- **AC-003 — Explicit state choice.** For missing or conflicting authoritative state, present the actual configured choices and each effect on Issue labels, Issue open/closed state and the selected Project, including evidence requirements and unavailable mappings. The narrow closed-Issue label repair in DEC-033 may be proposed with complete matching observations and completion evidence; other board-ahead or closed-Issue findings remain report-only under DEC-012. Never silently reverse progress.
- **AC-004 — Existing task and evidence links.** For an existing task without an Issue link, search the relevant repository for candidates, expose uncertainty and let a person choose a verified existing Issue or review a new Issue proposal only after a complete search. Preserve recorded work and limitations, distinguish retrospective registration from new work, and use a reviewed file PR for repository changes. Offer relevant PR and evidence links or a concrete path for missing evidence; do not fabricate a closing association, verification or exception.
- **AC-005 — Recheck and recovery.** Re-read configuration and affected records before each write; reject changed, ambiguous or unreadable inputs. Present each action outcome and re-read the same scope, distinguishing resolved findings, remaining findings, pending file PRs and failed or incomplete rechecks. Repeated successful actions are no-ops; partial failures expose identifiers and a safe recovery path.
- **AC-006 — User-facing result.** Provide a readable result that explains what changed, what remains, why a recheck is incomplete and the next action, without requiring the user to save a report or interpret raw JSON. Keep original machine-readable output available. Show direct links and use the English and Korean message catalog.
- **AC-007 — Verification.** Test both configured column sources, custom mappings, missing or ambiguous state, closed Issues and board-ahead cases, existing and absent Issue candidates, incomplete reads, approval and cancellation, stale data, partial failures, retries and rechecks. Exercise the editor flow with controlled fixtures and a suitably isolated real Project where permitted; record exactly what was observed and untested. A later bulk-approval feature is outside scope until its policy is decided.

## Tasks

- `TASK-138` Plan safe resolutions for individual findings — [GitHub Issue #427](https://github.com/ebrAIn-Lab-3B/Weaver/issues/427)
- `TASK-139` Provide explicit status resolution choices — [GitHub Issue #429](https://github.com/ebrAIn-Lab-3B/Weaver/issues/429)

Tasks will be registered through the Weaver task workflow after this requirement is on the default branch.

## Proposed work breakdown

1. **Resolution plan and finding identity:** map each finding to its exact resolution choices, rules, dependencies and safeguards, reusing the CLI planning and recheck mechanisms (AC-001, AC-002, AC-005).
2. **Explicit state decisions:** present configured choices and consequences, preserve report-only and evidence boundaries, and execute only explicitly permitted confirmed changes (AC-003, AC-005).
3. **Existing task and evidence linking:** search for matching Issues, guide or propose safe registration and reviewed file links, and expose missing PR or verification evidence without inventing claims (AC-004, AC-005).
4. **Overview action and result flow:** present individual plans and decisions, readable outcomes, remaining steps and source links in both languages, with editor-host tests (AC-001, AC-006, AC-007).
5. **Integrated verification:** test the complete no-agent flow, configured sources, incomplete reads, cancellation, retry and isolated real observations; record limitations and requirements coverage (AC-002 through AC-007).

The task numbers, owners, criteria and registration actions are assigned by the task registration workflow; this list does not claim that Issues, cards or task files already exist. Bulk actions remain a later policy decision.
