# ebrAIn.lab Weaver — User Story Map

## Product goal

Help a company see how product intent becomes verified software across multiple repositories, with humans and AI agents working in the same visible flow.

## UX and concept foundation

The User Story Map is also the product UX contract. Every story should be expressible through the following surfaces:

- **Fabric Home:** a company-level view of repositories, projects, active requirements, task movement, blockers, and recent evidence.
- **Requirement Canvas:** a Notion-like Markdown document with stable ID, metadata, acceptance criteria, linked tasks, decisions, and evidence.
- **Task Rail:** a requirement-scoped list or board showing status, owner, repository, branch, agent session, PR, tests, and human decisions.
- **Agent Workspace:** the context, plan, progress, questions, artifacts, and handoff state of an AI contributor.
- **Repository Graph:** the relationship between requirements, tasks, packages, files, commits, PRs, and tests across repositories.
- **Verification View:** the evidence and gaps needed to accept a requirement.

The visual metaphor is:

```text
Thread = Requirement / Project / Task / Decision / Evidence
Fabric = connected company development context
Weave = create and maintain relationships
Weaver = humans and agents coordinating the work
```

## Backbone

```text
Discover intent → Shape requirements → Plan work → Execute work → Verify outcome → Learn and evolve
```

## Release 0 — Orientation and traceability foundation

### Discover intent

- As a product person, I can record the problem and desired outcome.
- As a team, we can distinguish a requirement from a task.

### Shape requirements

- `US-001` — As a product person, I can write a requirement as a Markdown document.
- `US-002` — As a developer, I can see acceptance criteria and constraints.
- `US-003` — As a team, we can give each requirement a stable ID.

### Plan work

- `US-004` — As a developer, I can split a requirement into tasks.
- `US-005` — As a lead, I can see task status and ownership.
- `US-006` — As a team, I can mark a task as blocked or needing human judgment.

### Execute work

- `US-007` — As a human or agent, I can claim a task.
- `US-008` — As a developer, I can link a task to a repository and branch.
- `US-009` — As an agent, I can receive the requirement context needed to work.

### Verify outcome

- `US-010` — As a reviewer, I can see the pull request and test evidence from the task.
- `US-011` — As a product person, I can see which acceptance criteria are still uncovered.
- `US-012` — As a team, we can distinguish reported completion from verified completion.

### Learn and evolve

- As a team, I can record decisions and unresolved gaps.
- As a contributor, I can understand how a change moved from requirement to code.

### Self-development loop

- As a Weaver contributor, I can use Weaver’s own repository to manage Weaver’s requirements and tasks.
- As a contributor, I can edit Weaver requirements through OpenClaw Agent or VS Code/SlashMD.
- As a contributor, I can turn document concepts into durable tasks.
- As a human or agent, I can implement Weaver while preserving the link to the originating requirement.
- As a reviewer, I can verify Weaver changes using the same evidence model Weaver provides to other projects.
- As a contributor, I can record development friction as a product story.
- `US-013` — As a reviewer, I can see commits that are not linked to any task, so work does not land outside the requirement flow.
- `US-014` — As a reviewer, I can tell which pull request actually implements a task, not only which pull requests mention its Issue. (Partly met: the view labels each PR "closes Issue" or "mentions Issue" from GitHub closing keywords such as `Closes #5`. Gap rules do not use the label yet.)
- `US-015` — As a first-time user, I can reach the Requirement view from the requirement file itself, without knowing which of two similarly named commands opens it. (Friction found when trying the first build: `Open Requirement` opened the source, `Show Requirement` opened the view.)
- `US-016` — As a maintainer, I can assign a task to a human or an agent from the Requirement view, and the choice is written to the task file and the GitHub Issue assignee together. (Friction found when verifying the first MVP: owners can only be typed into task front matter by hand.)
- `US-017` — As a maintainer, I can keep a roster of contributors in the repository: each entry says whether it is a human or an agent, and for an agent, which tool or model it is and how it is reached. Task owners are then picked from the roster instead of free text.
- `US-018` — As a reviewer, I can see who reviews or approves a task, separately from who implements it, and I can see that a human approved work done by an agent.
- `US-019` — As a maintainer, I can hand a task to a remote agent (for example OpenClaw or Hermes) with durable context taken from the requirement, the task file, and prior evidence, and the agent's branch, pull request, and test results come back to the task. Other agents, such as Dot and Duet, are tried the same way afterwards, so the handoff contract must not depend on one agent.
- `US-020` — As a first-time user, I can open a requirement file and see its Weaver view straight away, and I can open the matching view from other Weaver documents with one button, without it appearing on ordinary Markdown files.
- `US-021` — As a new user, I can install a released Weaver build from a GitHub Release or a registry, without building it from source.
- `US-022` — As a team lead, I can describe my team's development process (columns, label mapping, evidence rules) in the repository, and move to it one part at a time, so Weaver fits a process that differs from the one it was built with.
- `US-025` — As a team member, I open Weaver and see one Overview Kanban of every registered repository, and from a card I reach its requirement, task, evidence, and repository.
- `US-026` — As a maintainer, I can register repositories in a shared registry, clone them under one local folder, and open that folder in VS Code, so that repositories I have not opened still appear on the board.
- `US-027` — As an agent, I can read the Kanban and create, move, and annotate cards through one documented tool, and a human confirms only the moves that matter.
- `US-028` — As a user talking with an agent, a ticket I create becomes a task file, an Issue, and a Project card in one step, so it is not forgotten when the conversation moves on.
- `US-068` — As a contributor or agent, I can register and verify a task across its files, Issue, Project and configured status, and safely recover incomplete registration. (Belongs to `REQ-024`; friction observed in HealthBridge TASK-011–014.)
- `US-069` — As a maintainer, I can resolve a reported mismatch through a confirmed rule-based fix, an explicit state decision, or a guided evidence or link repair, and see what remains without relying on an agent. (Belongs to `REQ-025`.)
  The Overview can present configured status choices and their effects. For an open Issue missing its authoritative label, it offers a separately confirmed label-only action when the observed Project Status already matches; an unset board-sourced Status can instead be set for a unique configured choice. Closed and conflicting cases remain manual under existing policy. Recheck output explains resolved and remaining findings without requiring a saved report.
  The Overview offers mismatch review beside its report: it opens a relevant file or Issue, or offers an existing task-file PR flow. Other repairs remain a manual or CLI workflow, with separate confirmations.
- `US-029` — As a team member, I can see stale cards on the board: idle for too long, without evidence, or waiting for a human decision.
- `US-030` — As a maintainer, I can see where repository files, Issues, and the central Project disagree, so I know what needs fixing before anything is changed automatically.
- `US-031` — As a maintainer, I can rely on a steward agent to register missing Issues and Project cards and attach evidence, so keeping the board current does not cost the team's energy.
- `US-035` — As a requirement author, I see where a requirement's tasks stand as one line of stage counts, and one action shows those cards on the Overview, so the Overview stays the only board.
- `US-036` — As a team member, I can press a card to reach its requirement at the right task, and choose the task file, the source, the Issue, a pull request, or the repository folder from a menu that says why a place cannot open. (Delivered by `TASK-033`. Friction found when first trying the board: the requirement tag was easy to miss and the card title did nothing.)
- `US-037` — As a maintainer of repositories that do not use `status:*` labels, I see their cards in the right columns on the Overview, taken from the Project board Status or another rule I configure, instead of every closed card showing as Review with a gap. (Friction found on 2026-11-01 when registering ClawHub, BookPlay-Pro, and DialogueLab: all their closed Issues were shown in Review with the gaps "no status label" and "closed without verified". HowMuchToday does the same. Belongs to `REQ-005`.)
- `US-032` — As a product person, I can draft a requirement in Notion and import it into the repository as a reviewed `REQ-###` Markdown file, so my discussion is not lost and the repository stays the source of truth.
- `US-033` — As a stakeholder who works in Notion, I can see a requirement's current status, tasks, and evidence links on its Notion page, without opening the repository.
- `US-034` — As a maintainer, I can tell which Notion page a requirement came from, and I can see when the page and the repository file have drifted apart.
- `US-038` — As a maintainer, I can see the fixes that `reconcile` plans from the Overview and approve them one by one, without an agent or the command line. (Friction found on 2026-11-02: changing a status label needed `gh` or the CLI. Belongs to `REQ-009`.)
  The earlier mismatch-review entry was a partial step toward US-038 / REQ-009: it did not show the CLI reconciliation plan or apply its Project Status actions. The per-finding button now requests the shared CLI plan, shows each matching action for individual approval, and displays its result and recheck; it requires one local workspace folder and a matching Project. Completing that story requires sharing the plan and same-scope recheck between the CLI and editor, presenting the exact target and before/after values for individual confirmation, rejecting stale or inaccessible reads, and reporting partial results without a clean-success claim. Board-ahead and ambiguous cases remain decisions under DEC-012. When no repair is available, Overview offers evidence inspection, source links or refresh; incomplete PR references open the Issue evidence reader directly. The evidence reader has its own pagination and inventory limits and does not clear the Overview warning. Overview reads up to 100 recent references of each kind per Issue; a larger or incomplete response remains a warning. The existing CLI flow and its approvals are unchanged.
- Repo-only GitHub operations reuse the Overview's `repo` and `project` session before requesting a separate `repo` session. (Defect found on 2026-11-21: task status remained unread after GitHub sign-in.)
- `US-039` — As a team member, I can create a task from the editor with a title, a description, and an owner, and the task file, the Issue, and the Project card are made together. (Friction found on 2026-11-02: a task made by `task create` had an empty description, and the editor has no way to create one.)
- `US-040` — As a task owner, I can add a progress note or a decision to a task file from the Requirement view, instead of editing the Markdown by hand or asking an agent.
- `US-041` — As a team member, each card tells me in plain words why it is in its column and what to do next. (Friction found on 2026-11-02: a closed Issue that kept `status:backlog` showed as Review with only the code `gap.closed-without-verified`.)
- `US-042` — As a team lead, I can copy a commented sample `process.yaml` into my own repository and edit it, because the sample says where the file goes, what each setting means, and which values it accepts. (Friction found on 2026-11-03: after setting `evidence.pull-request: optional` the card did not change, because the file was not on the default branch of that repository, and nothing said so. Belongs to `REQ-005`.)

- `US-043` — As a team lead, I can declare the fields my tasks must carry and where each one lives, so an agent can pick up a card made by `task create` without a person filling in our contract first. (Belongs to `REQ-010`.)
- `US-044` — As an organization that runs several agents, I keep the roster and the process profile in my own repository and Weaver reads them by reference, so no one copies them by hand and they do not drift. (Belongs to `REQ-011`.)
- `US-045` — As a team member, I see who holds a card and who should take it next, and I approve the proposal, so the next assignee is not decided in several places. (Belongs to `REQ-012`.)
- `US-046` — As a team member, when files of a repository change outside the editor (a `git pull`, a branch switch), the Overview's refresh reads them again, so its warnings match the files on disk. (Defect found on 2026-11-03: after `git pull` added `TASK-064.md`, the warning that Issue #155 had no task file stayed, because the local files are read again only when a document is saved or the view is opened anew. Belongs to `REQ-006`. To be fixed.)
- `US-047` — As an organization, I keep my people and agents in one roster file with a fixed form, and I add or change an entry from the editor without writing YAML by hand. (Belongs to `REQ-011`.)
- `US-048` — As a team member, the talk that shaped a story, a requirement, or a task stays attached to it as a short digest with a link to the original, so months later I can tell why it was decided. (Belongs to `REQ-013`.)
- `US-049` — As a person who works in a personal folder and in an organization's folder, each folder carries its own Project and repositories, so the editor, the terminal, and an agent all know which environment they are in. (Belongs to `REQ-014`. Friction reported on 2026-12-03: a previously configured machine-wide clone folder can override the operating root and direct clones to another environment; the revised priority is recorded in DEC-018.)
- `US-050` — As an organization with its own operating guideline, I point Weaver at it by reference and a repository with no process file gets a starting one from it, so Weaver follows our guideline without knowing it by name. (Belongs to `REQ-015`.)
- `US-051` — As a team member, I write and follow user stories on the board and walk from a story to its requirements and tasks, so the story map is not a separate document. (Belongs to `REQ-016`.)
- `US-052` — As a team member, I drag a card to another column and confirm the move, so the board works as I expect a Kanban to work. (Belongs to `REQ-017`.)
- `US-053` — As a person who works in VS Code (and later the Weaver application), I open and finish a pull request or an Issue on GitHub's own page inside Weaver, so I do not leave my work to go to a browser and come back. (Belongs to `REQ-018`.)
- `US-054` — As a team that works with a Story Chain and a product definition but has no requirement files yet, I put an Issue on the board and can still see which story it serves, so that the board is useful before the requirements are written. (Belongs to `REQ-016`. Friction found on 2026-11-08 while writing the dogfooding guide for agentic-browser: `weaver task create` needs a `REQ-number` file, so the work was put on the board as a plain Issue with no link to a story.)
- `US-055` — As a person who looks at a card, I see the pull requests of its work on the card, and one press opens one in VS Code, so I do not have to know a hidden menu to review and merge. (Belongs to `REQ-019`. Friction found on 2026-11-08 while trying the pull request follow of `REQ-018`: the way from a card to its pull request was a right-click menu that nothing on the card pointed to.)
- `US-056` — As a person who has merged a pull request, I mark its card Verified from the card, and a card that cannot open its requirement tells me why, so finishing work has no step that I have to know about. (Belongs to `REQ-020`. Friction found on 2026-11-08: the label `status:verified` was set by hand for every finished task, and a card opened its Issue instead of the requirement because the folder was behind GitHub, with nothing to say so.)
- `US-057` — As a person who explored a product with an agent, I keep the conversation as a readable file next to what it produced, and link it from the card of that work before a requirement exists, so the stories drawn from it can show where they came from. (Belongs to `REQ-013`; the loop is [DEC-026](../decisions/DEC-026-work-before-a-requirement-is-an-ordinary-card.md). Friction found on 2026-11-11 while keeping the two exploration conversations of a product project: a shared ChatGPT link renders only in a signed-in browser, so neither an agent nor a reader without the account could read it.)
- `US-058` — As an organization whose guideline keeps intent in its own levels (a Story Chain, or stories under a requirement), I fit my requirements and tasks to Weaver's contract (intents linked in the body, their acceptance criteria listed as links under `## Acceptance criteria`), so a requirement shows the intent it serves and a task the criteria it covers without Weaver learning my IDs. (Belongs to `REQ-015`. Found on 2026-11-11 while writing the process of agentic-browser: `story_ids` accepts only `US-###`. Settled without a change to Weaver, [DEC-025](../decisions/DEC-025-minimal-model-of-a-development-policy.md).)
- `US-059` — As a person who works in a folder with a root file, I open Weaver's configuration from one entry that tells me which file applies here and edits that one, so I do not change a file that does not count. (Belongs to `REQ-014`. Friction found on 2026-11-11: "Open the configuration file" opened the personal file while the root file of `ebr_prj` applied, and "Choose the repositories to show" only offered to open the root file. Two entries looked like one action and opened different files, and "Add or change contributors" and the roster checks of the editor used the personal file only.)
- `US-060` — As a person who keeps work before a requirement on the board (an exploration round), I finish its card from the card when the round is settled, even if no pull request closed it, so such a card does not stay open with no way out. (Belongs to `REQ-020`. Friction found on 2026-11-11: the pull requests of an exploration-round card only referred to it, so after they were merged the card stayed open, and the editor offered **Mark verified** only on a closed Issue.)
- `US-061` — As a person who looks at the board, I tell a card of work before a requirement from a task card by its label, and I see whether the pull request that ends it exists yet, so I know which cards are settled. (Belongs to `REQ-020`. Friction found on 2026-11-11: an exploration-round card looked like a task card, and the card did not say whether its harvest had been recorded, while **Mark verified** was plain to see.)
- `US-062` — As a reader, I open an ordinary Markdown file in a rendered Weaver view by default and can return to its source, so I can read project documents without changing their format. (Belongs to `REQ-021`.)
- `US-063` — As a reader, I can see a Mermaid diagram drawn in a Markdown document and reach its source, so the diagram communicates without requiring me to interpret code. (Belongs to `REQ-021`.)
- `US-064` — As a person exploring an idea, I can create and edit an ideation document in Weaver without an agent, so I can develop and keep my own thinking in the repository. (Belongs to `REQ-022`.)
- `US-065` — As a requirement author, I can create and edit a requirement in Weaver without an agent and link it to its originating ideation document, so intent remains traceable. The requirement view lists body links so the originating document can be opened there. (Belongs to `REQ-022`; discovered during 0.1.21 manual verification.)
- `US-066` — As a team member looking at the Overview, I can distinguish a repository's backlog from its unfinished work in the active stages without finished cards inflating the count, so I can see where attention is needed. (Belongs to `REQ-006`; tracked in `TASK-122`.)
- `US-067` — As a person writing an ordinary Markdown or task document, I can insert a heading, list, checklist, or code block at a block boundary through a slash menu, so I can add structure while reading the rendered document. (Belongs to `REQ-022`; the first slice is tracked in `TASK-119`.)

The local authoring follow-up in [TASK-125](../tasks/TASK-125.md) fixes false conflicts when returning from a saved insertion to an earlier block or insertion field. Other pending-input and concurrent-change boundaries remain under verification.

The follow-up in [TASK-123](../tasks/TASK-123.md) retains slash-menu selections and text entered in a queued block while an earlier edit is awaiting acknowledgement; unmatched slash text is saved as ordinary text.

### PALab project adoption

- As a PALab maintainer, I can register another project repository without moving it first.
- As a contributor, I can map an existing project’s requirements and tasks to Weaver concepts.
- As a project owner, I can review the mapping before artifacts are migrated or absorbed.
- As a company, we can gradually build one connected development fabric without erasing repository ownership.

## Release 1 — VS Code requirement experience

### Discover intent

- Open a requirement from the repository.
- Browse requirements across the local workspace.

### Shape requirements

- Edit Markdown with a Notion-like block experience.
- Use `/` commands to add common requirement blocks.
- Create tasks from selected requirement content.

### Plan work

- View a requirement’s tasks as a list or board.
- Filter tasks by repository, status, owner, or agent.

### Execute work

- Start or open an agent session from a task.
- Open the related branch, repository, or development tool.

### Verify outcome

- Display PR status and CI/test status beside each task.
- Highlight missing evidence and stale links.

### Learn and evolve

- Record a decision or blocker in the requirement context.
- Show an activity trail of requirement and task changes.

## Product surfaces and architecture slices

The product is one domain model with several surfaces, not three separate products.

The first end-to-end slice is `Connect → Trace → Visualize → Verify`: connect the open repository, link Markdown requirements to GitHub Issues, render their Project status in Weaver, and expose execution evidence. The detailed interaction contract is in [Repository Connection and Kanban v0.1](../architecture/repository-connection-and-kanban-v0.1.md).

## Issue-backed execution model

In the first release, the story map is connected to GitHub Issues rather than a separate task database. A story becomes executable when it has one or more linked Issues, and a story becomes verifiable when those Issues expose implementation and test evidence. See [GitHub Issues Integration](../architecture/github-issues-integration.md) and [Verification v0.1](./verification-v0.1.md).

### Slice A — VS Code extension, local-first

- Open the current repository and index Requirement/Task artifacts.
- Provide the Requirement Canvas and Task Rail inside the editor.
- Link local branches, commits, tests, and external PRs.
- Validate frontmatter and missing traceability links.

### Slice B — Desktop app, workspace-first

- Manage multiple repositories in one company workspace.
- Provide Fabric Home, Repository Graph, and Agent Workspace views.
- Keep local repositories available offline and synchronize explicitly.
- Make the same Requirement/Task artifacts available outside VS Code.

### Slice C — Server, collaboration and project context

- Store workspace membership, project metadata, permissions, activity, and integration state.
- Index repository projections without silently replacing repository truth.
- Support shared views, comments, handoffs, and agent session history.
- Preserve an auditable link back to repository artifacts and execution evidence.

## Release 2 — Company development fabric

### Discover intent

- Import or link requirements from Notion.
- Search requirements across multiple repositories.

### Shape requirements

- Link projects and cross-repository requirements.
- Detect duplicate or conflicting requirements.

### Plan work

- Coordinate tasks across multiple repositories.
- Show dependencies and cross-repository milestones.

### Execute work

- Assign work to multiple human and AI contributors.
- Support agent handoff with durable context.

### Verify outcome

- Check requirement-to-code and requirement-to-test coverage.
- Generate a release readiness view from evidence.

### Learn and evolve

- Preserve decision history and requirement versions.
- Identify recurring gaps in the development process.

## Explicitly out of scope for the first release

- Replacing existing work-management products as a general-purpose tracker
- Building a proprietary coding agent
- Real-time bidirectional synchronization with every external tool
- Automatically making final product acceptance decisions without a human policy
- A private task database that duplicates GitHub Issues
