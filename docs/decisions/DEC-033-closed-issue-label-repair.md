# DEC-033: Offer a confirmed label repair for a completed Issue

- Status: accepted
- Related: REQ-025, DEC-003, DEC-006, DEC-008, DEC-012, DEC-031

When an Issue is closed by a merged pull request, Project automation can move its card to Done while its old status label remains. The Overview must let a person reconcile this finding without asking an agent to edit GitHub manually.

For a label-sourced repository, reconciliation may propose replacing one unambiguous configured status label on an already closed Issue with the existing configured Verified label when the selected Project's observed Status matches the configured Verified projection. It must read the complete selected Project and workspace, confirm the configured evidence policy, and report rather than write when evidence, labels, mappings, membership, or observations are ambiguous or unavailable. An exception is used only if the effective policy honors it and exactly one task links to the Issue; its path and reason are shown and re-read. The exact label replacement and preserved Issue and Project state are shown for individual confirmation. Re-read the Issue, Project, configuration and completion evidence or honored exception before the write; recheck afterwards and report partial or uncertain outcomes. The operation must not close or reopen an Issue or update a Project field. A previously closed Issue is not itself evidence that it satisfies the completion policy.

This narrow case extends DEC-012's closed-Issue rule. Open Issues and board-ahead reversals remain outside this decision. The confirmed plan is available from an Overview finding and from `weaver reconcile`, so an agent can inspect and present the same plan after a merge without bypassing approval.
