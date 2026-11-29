# The weaver tool: the contract for agents

`weaver` gives an agent, or a person in a terminal, the Kanban operations of Weaver: read the cards, create a task with its Issue and Project card, move a card, link evidence, and reconcile what the Overview reports. It is a command-line tool, so any agent that can run a shell command can use it. It does not depend on one agent product ([REQ-007](../requirements/REQ-007-steward-agent-for-the-kanban.md), [DEC-012](../decisions/DEC-012-steward-first-version.md)).

This page is the contract. Every JSON example below is checked by a test against the output of the tool, so it cannot drift: if the tool changes its output shape, the test fails until this page is updated.

## Set up

1. Sign in once with the GitHub CLI and let it use the Project: `gh auth login -s repo,project`. The tool takes the token from `gh auth token`. It never stores the token, and never writes it to a repository, a task file, or a log ([DEC-008](../decisions/DEC-008-agent-identity-and-write-confirmation.md)).
2. Get the tool. Either download `weaver.js` from the [latest GitHub Release](https://github.com/ebrAIn-Lab-3B/Weaver/releases) and run `node weaver.js <command>` (it is one file and needs only Node 20 or later), or build it from a checkout: `npm ci && npm run build`, then `node packages/cli/dist/bin.js <command>`. `npm run package:cli` writes the same single file to `dist/weaver.js`. In this page the command is called `weaver`.
3. Tell it which Project to read. It takes the configuration from a `fabric.yaml` in the folder it runs in (or `--root <folder>`) when there is one, and otherwise from your personal `~/.weaver/config.yaml` ([DEC-014](../decisions/DEC-014-user-configuration.md)); `WEAVER_HOME` moves that folder. The personal file needs only the Project (`project: {owner, number}`); without a repository list every repository on the Project is read. The files under the folder it runs in (except `node_modules`, `.git`, `dist`, `out`, and `examples`) are the repository files it reads.

## What every command prints

- **Standard output is one JSON document** per command (or readable lines with `--text`). It always has `"schema": 1`. Fields are added, never renamed; a change that would break a reader raises `schema`.
- **Standard error carries what a person should read**: the plan of a write, and its hints.
- **A failure** is `{"schema": 1, "error": {"code": ..., "message": ...}}` on standard output, and a sentence on standard error with `--text`. `code` is stable; `message` follows the language (`--lang en|ko` or the environment variable `WEAVER_LANG`).

<!-- example: notfound -->
```json
{
  "schema": 1,
  "error": {
    "code": "cli.not-found",
    "message": "No card matches \"TASK-999\"."
  }
}
```

| Exit code | Meaning |
| --- | --- |
| 0 | Done, or nothing to do |
| 1 | Failed: no configuration, no token, GitHub unreachable, or a write failed |
| 2 | The command was wrong or refused (unknown command, missing argument, a move to Verified without evidence, a pull request that is not merged) |
| 3 | The card was not found |
| 4 | A write awaits confirmation, or task registration has a proposed file PR and remains pending. Inspect `status` and individual `actions` to distinguish these cases. |
| 5 | A write was **declined** by the person at the terminal: nothing was changed |
| 6 | A command that asks questions (`weaver init`) was run without a terminal |

## Read

`weaver list [--repository owner/name] [--column name]` prints every card of the Project with its task, requirement, stale marks, and gaps.

<!-- example: list -->
```json
{
  "schema": 1,
  "project": {
    "owner": "me",
    "number": 1,
    "title": "Board"
  },
  "config": {
    "source": "workspace",
    "file": "/work/fabric.yaml",
    "roster": [],
    "contributors": []
  },
  "repositories": [
    { "repository": "me/Weaver", "process": "missing", "guideline": null, "startable": false }
  ],
  "cards": [
    {
      "repository": "me/Weaver",
      "number": 10,
      "title": "[TASK-010] Card 10",
      "url": "https://github.com/me/Weaver/issues/10",
      "state": "open",
      "column": "In progress",
      "labels": [
        "status:in-progress"
      ],
      "assignees": [],
      "updatedAt": "2026-10-01T00:00:00Z",
      "boardStatus": "In Progress",
      "task": {
        "id": "TASK-010",
        "path": "tasks/TASK-010.md"
      },
      "requirement": {
        "id": "REQ-001",
        "title": "First",
        "path": "requirements/REQ-001.md"
      },
      "stale": [
        "idle"
      ],
      "gaps": []
    }
  ],
  "skipped": 0
}
```

`config` says where the Project and the repositories came from ([DEC-018](../decisions/DEC-018-operating-root-configuration.md) item 9): `source` is `workspace` (a `fabric.yaml`), `root` (a `.weaver/config.yaml` found in a folder above the one the tool runs in), or `user` (`~/.weaver/config.yaml`), and `file` is its path. `roster` lists the files that gave the roster, lowest layer first (`layer` is `root` or `personal`), and `contributors` gives, for each person or agent, the `layers` it comes from, for example `["root", "personal"]`. With `--text`, a note on standard error names the file when it is not the personal one. A Project that changes because a file in a parent folder says so is therefore never silent.

`repositories` says, for each repository shown, whether it has a process file (`process`: `read`, `missing`, or `failed`) and which operating guideline applies to it ([DEC-019](../decisions/DEC-019-operating-guidelines-by-reference.md) item 4). `guideline` is `null` when none applies; otherwise it has `source` (`process`: the repository's own file records it; `root`; or `personal`), `repository`, `path`, `ref` (`null` for the default branch), and `file` (the file that declared it, or `null` for the repository's own). `startable` is `true` only when the repository has no process file and a guideline applies, so a starting file can be offered. A guideline shown here never changes how the repository is judged: a repository with a process file is read from that file alone.

`weaver show <card>` prints one card with its task file, requirement, and the merged pull requests that close it or name its task. `<card>` is `owner/name#number`, an Issue address, or `TASK-###`.

`closes: true` means GitHub's closing reference identifies an Issue in the same repository. `closes: false` means no such reference was observed; when `closingIncomplete` is true it does not establish absence. The `warnings` list also reports an incomplete merged-PR inventory or closing-reference page.

<!-- example: show -->
```json
{
  "schema": 1,
  "card": {
    "repository": "me/Weaver",
    "number": 10,
    "title": "[TASK-010] Card 10",
    "url": "https://github.com/me/Weaver/issues/10",
    "state": "open",
    "column": "In progress",
    "labels": [
      "status:in-progress"
    ],
    "assignees": [],
    "updatedAt": "2026-10-01T00:00:00Z",
    "boardStatus": "In Progress",
    "task": {
      "id": "TASK-010",
      "path": "tasks/TASK-010.md"
    },
    "requirement": {
      "id": "REQ-001",
      "title": "First",
      "path": "requirements/REQ-001.md"
    },
    "stale": [
      "idle"
    ],
    "gaps": []
  },
  "task": {
    "id": "TASK-010",
    "title": "Card ten",
    "path": "tasks/TASK-010.md",
    "assigneeType": "agent",
    "assignee": "claude-code",
    "criteria": [],
    "blockers": []
  },
  "requirement": {
    "id": "REQ-001",
    "title": "First",
    "path": "requirements/REQ-001.md",
    "status": "draft"
  },
  "pulls": [
    {
      "number": 7,
      "title": "feat: ten (TASK-010)",
      "url": "https://github.com/me/Weaver/pull/7",
      "closes": true
    }
  ],
  "warnings": []
}
```

`weaver process [--repository owner/name]` prints how each repository of the Project tracks its work, from its `.weaver/process.yaml` ([DEC-015](../decisions/DEC-015-process-configuration.md)). For each repository it says whether the file exists (`read`, `missing`, or `failed`), for each of `columns`, `evidence`, and `stale` whether the file set it or it is the default, the values in use, and what is wrong in the file. A repository without the file uses the defaults, which are what Weaver does today. Each repository also carries `guideline` and `startable` as described under `weaver list`.

`weaver process start --repository owner/name` offers a starting process file to a repository that has none ([DEC-019](../decisions/DEC-019-operating-guidelines-by-reference.md) item 6). It is a write, so it works like the other writes: run it, show the user the plan, which holds the exact text of the file, and run it again with the approved id in `--approve`. The text is the process file of the guideline that applies, as it is, under a first comment that names it; when no guideline applies or it cannot be read (the tool says why on standard error), it is the defaults that match how the repository's cards are tracked (status labels, or the board Status). A repository that already has a process file, or that already has an open pull request from `docs/weaver-process-file`, is refused. The file is added by a pull request through the GitHub API, so no clone is needed, and the default branch is never written to. The approval is bound to the text: if the guideline changes between the plan and the approval, the id no longer matches and nothing is written. The guideline file is asked from GitHub each time, with the ETag of the copy kept on this computer, so an unchanged file costs almost nothing and what is offered is current. The copy is `guidelines.json` next to the personal configuration (under `WEAVER_HOME` if set), never in a repository. With no network, the kept copy is used and a note on standard error says the day GitHub last confirmed it; with no copy either, the defaults are offered and the note says why. Samples of the two default files are in [`examples/process-start`](../../examples/process-start).

## Write: the confirmation flow

Every write is a *plan* of actions. An action names exactly what it changes and why, and has an `id` made from that content. **An action runs only after that one action is approved** ([DEC-008](../decisions/DEC-008-agent-identity-and-write-confirmation.md)). There is no `--yes`.

- At a terminal, the tool asks `[y/N]` for each action.
- From an agent there is no terminal, so the flow has two steps:
  1. Run the command. The tool prints the plan, changes nothing, and exits with code **4**. The JSON lists every action with its `id` and `"outcome": "unconfirmed"`.
  2. **Show the plan to the user.** Only after the user agrees to an action, run the same command again with `--approve <id>` (several ids separated by commas). Run only the ids the user approved.

An `id` is bound to the content of the action, so an approval cannot be reused for a different change. If the situation changed between the two runs (for example another task took the next number), the ids differ and nothing runs.

A failed action stops the ones after it (`"outcome": "skipped"`); the actions already done stay done, and the output says which they are.

<!-- example: move -->
```json
{
  "schema": 1,
  "status": "unconfirmed",
  "actions": [
    {
      "id": "0b184aa2fc5c",
      "kind": "card.move",
      "target": "me/Weaver#10",
      "summary": "Move me/Weaver#10 to Review: Remove label: status:in-progress; Add label: status:review; Set board Status: In Progress.",
      "reason": "The card is asked to move to Review, and the labels, the Issue state, and the board Status are made to agree with it.",
      "outcome": "unconfirmed"
    }
  ],
  "skipped": [],
  "report": []
}
```

After the user approved that action, the same command with `--approve 0b184aa2fc5c` runs it:

<!-- example: add-approved -->
```json
{
  "schema": 1,
  "status": "done",
  "actions": [
    {
      "id": "3aee58c12307",
      "kind": "project.add",
      "target": "me/Weaver#12",
      "summary": "Add Issue me/Weaver#12 to the Project me/1.",
      "reason": "The Issue is in a registered repository but not on the Project, so the Overview cannot show it.",
      "outcome": "done"
    }
  ],
  "skipped": [],
  "report": []
}
```

`skipped` lists what a command left out and why (for example an Issue that is already on the Project). `report` is used by `reconcile`.

## Set up

`weaver init` sets up your personal configuration `~/.weaver/config.yaml` in a terminal (with `--root <folder>`, the root file `<folder>/.weaver/config.yaml` instead): it lists the Projects you can read, takes the repositories found on the one you choose (you leave out the ones you do not want), offers the people assigned to its cards for your roster, lets you add agents, shows the file, and writes it only after you say yes. Running it again starts from the file that is there and keeps a copy of the old one as `config.yaml.bak`. It asks questions, so an agent cannot run it: without a terminal it exits with code 6. Ask the user to run it, or write the file by hand ([the format](../product/artifact-schema-v0.1.md#user-configuration)).

## Commands that write

| Command | What it does |
| --- | --- |
| `weaver project add <issue>...` | Adds Issues of registered repositories to the Project. An Issue already there, of an unregistered repository, or not an Issue address is left out with a reason. |
| `weaver task create --title <t> --requirement <REQ-###> [--criteria AC-001,..] [--assignee <name>] [--assignee-type human\|agent] [--area <name>] [--repository <owner/name>] [--field <name>=<value>]...` | Creates the Issue, adds it to the Project, and opens a pull request with the task file and the requirement's task line. |
| `weaver card move <card> --to <column>` | Makes the status label, the Issue state, and the board Status agree with the column. A move to `Verified` needs a linked pull request or an `evidence_exception` in the task. |
| `weaver evidence attach <card> --pull <number or address>` | Comments on the Issue that a merged pull request is its evidence. |
| `weaver evidence inspect <task or Issue>` | Reads the task's Issue, available Project placement, referenced PRs, checks, formal reviews and attributed Issue comments without writing. |
| `weaver reconcile [--apply]` | Plans the fixes for what the Overview reports. Without `--apply` it only shows the plan and the report, and exits 0. |

## Hand a ticket from a conversation to the tool

When the user describes work in a conversation and agrees that it should be tracked, create it in one operation instead of leaving it in the chat:

1. Find the requirement it belongs to (`weaver list` shows the requirements of the cards) and the criteria it serves.
2. Run `weaver task create --title "<short title>" --requirement REQ-### --criteria AC-###`. A title cannot contain a colon or a line break.
3. Show all planned actions to the user: the Issue, the Project card, any configured Project fields, and the pull request that adds the task file. The pull request is made in a separate worktree from the default branch, so nothing is committed to the default branch and the user's checkout is not touched.
4. After the user approves, run the command again with the approved ids in `--approve`. Give the user the identifiers from each action. A `pending` result means the file PR is proposed, not merged, and registration is not yet verified. After an uncertain failure inspect the Issue, Project and pull requests before retrying; complete automatic recovery and concurrent exclusion are not yet implemented.

If the prior Issue URL is known, `--resume-issue <url>` can reuse it after identity and status checks. It proposes only missing steps; for a unique matching open PR with a Project item it checks both files at the PR head and reports `pending` without a new write. It refuses ambiguous files, branches, PRs or shared associations. It does not resolve an unknown Issue-creation outcome or provide concurrent exclusion for recovery; inspect unresolved cases before acting.

## Register, verify, and recover a task

This procedure is usable by a person or any shell-capable agent; no AI service is required. Start in the target workspace and read its requirement, acceptance criteria, `fabric.yaml` or personal Weaver configuration, and effective repository process. Use the repository's configured columns and evidence policy rather than assuming labels or board names. `weaver process --repository <owner/name>` shows the process and its sources; `weaver reconcile` shows the actual Project options, effective mappings and findings without applying writes.

1. Run the `task create` command above without `--approve` and inspect the JSON actions, targets, reservation refs, configured initial state and any reports. A plan, local file, or successful Issue creation alone is not completed registration. Ask for the required approval for each action; do not reuse approval after the observed facts or plan change.
2. After execution, inspect each action's outcome and identifiers. A file pull request is **pending** until it is reviewed, merged and the requirement entry and task file are observed on the default branch. Check the Issue, its Project membership, and its configured status against the effective process. Do not infer verification or independent test evidence from a merged PR or a Done card.
3. If a write fails, times out, is interrupted, or its verification is unavailable, preserve all returned identifiers and reservation refs. Stop and establish whether earlier executors can still write. Inspect the exact Issue, Project item and fields, branch, PR and merged files using authoritative reads. A failed, inaccessible, incomplete or stale read is not evidence of absence. If identity, intent or the previous executor's state is uncertain, keep the case unresolved for a human decision; do not create another Issue or remove reservations automatically.
4. When the earlier executor is known to have stopped and exactly one Issue and its intent are established, replan with the original task arguments and `--resume-issue <issue-url>`. Inspect and approve only the newly proposed actions. Resume is deliberately limited and does not provide concurrent exclusion for all recovery steps. Follow the [reservation investigation](../architecture/task-registration-recovery.md#investigating-retained-reservations) for unresolved cases.

   A `resume-unsafe` error with `details.reason: intent-mismatch` means the recorded intent differs from the current request or configuration. Compare the original arguments, requirement, process and Project; the digest does not identify which one changed. Do not make a replacement Issue solely to bypass the refusal.
5. Run `weaver reconcile` again and review its `context`, `report`, and incomplete-source warnings. If a repair is offered, inspect its before/after values, approve each desired action, and examine `recheck` after execution. Unavailable or incomplete rechecks and remaining warnings are not a clean result. A shared Issue is reviewable and must not be split or relinked automatically. Re-read the default-branch files and source records before reporting registration verified.

The VS Code authoring flow can draft files and open their PR, but does not atomically create an Issue and Project membership. Reconcile can offer to link a unique matching Project card; a Project read cannot establish that no Issue exists elsewhere. See the [registration recovery design](../architecture/task-registration-recovery.md) for remaining race and host limitations.

<!-- example: task -->
```json
{
  "schema": 1,
  "status": "unconfirmed",
  "actions": [
    {
      "id": "4f7e2115bd5f",
      "kind": "issue.create",
      "target": "me/Weaver",
      "identifiers": {"task": "TASK-041", "repository": "me/Weaver", "requirement": "REQ-001", "operationReservation": "refs/heads/weaver/reservations/op-example", "taskReservation": "refs/heads/weaver/reservations/task-041"},
      "summary": "Reserve refs/heads/weaver/reservations/op-example and refs/heads/weaver/reservations/task-041 in me/Weaver, then create Issue \"[TASK-041] Add the export button\" with labels task, status:backlog. Reservations remain for recovery.",
      "reason": "A ticket becomes a task: the Issue, the Project card, and the task file are created together so it is not forgotten.",
      "outcome": "unconfirmed"
    },
    {
      "id": "ae3be644cdd9",
      "kind": "project.add",
      "target": "me/Weaver TASK-041",
      "identifiers": {"task": "TASK-041", "project": "me/1"},
      "summary": "Add the new Issue to the Project me/1.",
      "reason": "A ticket becomes a task: the Issue, the Project card, and the task file are created together so it is not forgotten.",
      "outcome": "unconfirmed"
    },
    {
      "id": "3f6403f44b24",
      "kind": "files.pull-request",
      "target": "me/Weaver docs/task-041-add-the-export-button",
      "identifiers": {"task": "TASK-041", "branch": "docs/task-041-add-the-export-button", "path": "tasks/TASK-041.md", "requirement": "REQ-001", "recoveryReservation": "refs/heads/weaver/reservations/recover-pr-task-041"},
      "summary": "Reserve refs/heads/weaver/reservations/recover-pr-task-041, then open a pull request in me/Weaver that adds tasks/TASK-041.md and lists TASK-041 under REQ-001. Criteria: AC-001; assignee type: agent; assignee: -. The default branch is not touched.",
      "reason": "A ticket becomes a task: the Issue, the Project card, and the task file are created together so it is not forgotten.",
      "outcome": "unconfirmed"
    }
  ],
  "skipped": [],
  "report": []
}
```

## Reconcile

`weaver reconcile` reads what the Overview reports and sorts it into the steward's three tiers ([DEC-012](../decisions/DEC-012-steward-first-version.md)): automatic fixes (an Issue added to the Project), proposed fixes (a board Status behind its label, a note about a merged pull request that did not close its Issue, the two fixes that change repository files, each offered as a pull request), and items that are only reported (a closed Issue whose Verified status needs evidence review, a board ahead of its label, stale cards, a broken Issue link, and the file fixes that cannot be offered safely).

`weaver evidence inspect TASK-###` reads the Issue directly even when it is absent from the selected Project. It reports membership, placement where available, effective process and evidence policy, all linked local task files and their recorded test claims or exceptions, followed by observations with a read time. A task file can use the requirement's Issue link; conflicting links stop for investigation. The Issue's timeline supplies referenced PRs; each PR includes its head revision, checks, textual closing claim and GitHub's repository-qualified closing association. A separate all-state repository PR inventory can surface additional possible task or Issue-number matches. Those candidates have their own read-only checks, association and reviews observations, but a number or task match does not establish an Issue reference. An incomplete inventory is reported. Reviews and Issue comments retain their author, source links and times. Comments and task-file test text are attributed claims, not independently verified results; an empty reviews list is distinct from an unavailable review read. A shared Issue is shown for review, never split automatically. Investigate unavailable or incomplete reads and contradictory claims before deciding; no evidence is fabricated and no status changes. The timeline inventory has a three-page limit; PR inventories, reviews, comments and closing references each have a 50-page limit. Numeric-repository next links are accepted only after verifying the repository ID and name; unexpected pagination targets and cursor links are reported as incomplete. Repository inventory and timeline reads are not atomic and cannot rule out concurrent changes or references in other repositories. The complete task-level evidence diagnosis specified in TASK-137 remains in progress, including independent-test records.

After a task's PR is merged, inspect the exact Issue and selected Project rather than treating the merge or a Done card as proof that every status projection is aligned. Run `weaver reconcile` in the same configured scope; if its finding for that Issue offers a label-only repair, show its before/after plan and get individual approval before running it with its action ID. Recheck the same scope after execution. If the repair is unavailable, report the observed evidence or access gap and retain it for a decision; never invent a closing association or approve an unshown action. This applies equally to agent and human workflows.

When the requirement lists a task and Issue but no task file or Project card is found, inspection can still follow the requirement's Issue link. It reports the requirement path and marks the task file `absent` only for a complete local artifact scan; an invalid or incomplete scan leaves it `unknown`. Duplicate task IDs across requirements remain ambiguous.

The `issueComparison` section compares the Project snapshot's Issue state and labels with the separate Issue read and includes the Project read completion time and Issue observation start time. A disagreement produces a finding and makes placement uncertain. Missing board status, invalid mappings or other placement gaps also leave placement uncertain; even matching reads are not an atomic snapshot.

In VS Code, the Overview card menu also offers **Inspect completion evidence**. It reads the Issue timeline, referenced PRs, check runs, reviews and Issue comments and lets a person open the original source. It is a narrower view than the CLI inspection: it does not inventory every repository PR or independently establish test results. Review revisions and the observed PR head are shown separately.

Check runs and commit status contexts are distinct GitHub sources. `checks: none` means that no check runs were observed; it does not establish the absence of commit status contexts. `statusContexts` reports their combined state and source at the observed PR head. An unavailable or truncated status response is `unknown`, not success or confirmed absence.

If an Issue timeline identifies several PRs but an individual PR cannot be read, `observation.pulls` has `status: partial`, retains the readable PRs and names each inaccessible PR with its error. A partial result does not establish that another PR is absent or non-closing. The CLI's existing Verified-move guard continues to refuse incomplete evidence unless the configured policy honors an explicit exception.

`context.statusChoices` describes configured status choices and their availability. `weaver reconcile --choice <Issue URL> --to <column>` plans the selected choice without writing; `--approve <id>` applies only an approved plan. Currently an open Issue with no authoritative status label can receive the selected existing label only when its projection already equals the selected Project's observed Status and the complete workspace and Project were read. The configured label must be confirmed as an existing active repository label when planning and again before writing. For a board-sourced open Issue with an unset Status and a unique configured option, a confirmed choice can instead set only the selected Project Status; Project automation may still change the Issue. A closed Issue whose old label differs from the selected Project's configured Verified projection may also offer an individually confirmed label replacement when its completion evidence and all observations are complete (DEC-033). These paths re-read the Issue and Project and detect side effects. Other closed-Issue and board-ahead conflicts remain manual or unavailable. A re-read before a write and a separate recheck after it do not make GitHub mutations atomic.

The reconcile result includes `context` with the selected Project, the actual Status options when readable, incomplete pull-reference repositories, and each repository's effective rules and source. An unavailable source is not a confirmed absence. Each status action names its Project and before/after values; approval is bound to the Project, repository scope, observed item, labels, state, options and rules. Weaver re-reads before and after the selected Project write. Following an attempted write, `recheck` reports the same scope again, resolved findings, remaining warnings and incomplete reads. A failed or incomplete recheck returns overall `status: incomplete` and exit code 1 while preserving individual action outcomes; refresh before retrying. GitHub does not provide atomic compare-and-set for this field, so a concurrent update between the final read and mutation remains possible.

The two file fixes use the same separate worktree as `task create`, so your checkout and the default branch stay untouched. A **task file without an Issue** can be linked by pull request when exactly one matching card exists on the Project. Otherwise it is reported for investigation: the Project alone cannot rule out an existing Issue elsewhere, so reconcile does not create one. A **card without a task file** gets a pull request that drafts the task file from the Issue and lists it under its requirement, but only when the Issue's title or body names a `REQ-###` that belongs to the same repository; otherwise it stays a report. The owner and criteria of a draft are guesses for the reviewer to check. A fix whose pull request is already open is not offered again. It is a dry run unless `--apply` or `--approve` is given.

<!-- example: reconcile -->
```json
{
  "schema": 1,
  "status": "nothing",
  "actions": [],
  "skipped": [],
  "context": {
    "project": {"owner": "me", "number": 1},
    "statusOptions": null,
    "statusChoices": [{
      "issueUrl": "https://github.com/me/Weaver/issues/10",
      "state": "open", "labels": ["status:in-progress"], "boardStatus": "Todo", "source": "labels",
      "options": [{"column": "Backlog", "label": "status:backlog", "projectStatus": "Todo", "issueState": "open", "availability": "unavailable", "reason": "unread"}]
    }],
    "incompletePullRepositories": [],
    "repositories": [{
      "repository": "me/Weaver", "file": "missing", "columnsSource": "default", "issues": [],
      "projectionOrigin": "legacy-default", "projection": {"Backlog": "Todo", "Ready": "Todo", "In progress": "In Progress", "Blocked": "In Progress", "Review": "In Progress", "Verified": "Done"},
      "rules": {
        "source": "labels",
        "labels": {"Backlog": "status:backlog", "Ready": "status:ready", "In progress": "status:in-progress", "Blocked": "status:blocked", "Review": "status:review", "Verified": "status:verified"},
        "board": {"Todo": "Backlog", "In Progress": "In progress", "Done": "Verified"}
      }
    }]
  },
  "report": [
    {
      "tier": "proposed",
      "kind": "card-without-file",
      "subject": "#11",
      "message": "#11 of me/Weaver is on the Project, but no task file or requirement lists it: [TASK-011] Card 11",
      "automated": false,
      "url": "https://github.com/me/Weaver/issues/11"
    }
  ]
}
```

## What an agent must never do

- Never approve an action the user has not seen. Never invent, guess, or reuse an `id`.
- Never close an Issue, commit to a default branch, or mark work verified on its own. `weaver` does not do these either; do not work around it with `gh` or `git`.
- Never write the token anywhere, and never paste it into a message.
- Never hide a refusal (exit codes 2 and 5) or a failure (1). Tell the user what happened.

## Identity and the record

The tool acts as the signed-in user's own `gh` login. What it creates on GitHub says "Made by the Weaver steward on behalf of @login." Every executed action adds one line to the local log `~/.weaver/actions.jsonl` (`WEAVER_HOME` moves it; it is never inside a repository): the time, the actor, on whose behalf, the action, the target, the reason, and the outcome.
