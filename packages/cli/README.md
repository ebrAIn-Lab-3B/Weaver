# @ebrain-lab/weaver-cli

The `weaver` command-line tool. It gives any agent, or a person in a terminal, the Kanban operations of Weaver with JSON output ([REQ-007](../../docs/requirements/REQ-007-steward-agent-for-the-kanban.md), [DEC-012](../../docs/decisions/DEC-012-steward-first-version.md)). It has no editor dependency and shares its logic with the VS Code extension through `@ebrain-lab/weaver-markdown` and `@ebrain-lab/weaver-github`.

For an agent, the contract (every command, the JSON shapes, the exit codes, and what an agent must never do) is [docs/onboarding/agent-contract.md](../../docs/onboarding/agent-contract.md); a test keeps its examples equal to the tool's output.

## Use

```bash
gh auth login -s repo,project        # once; the token stays in gh and is never stored by weaver
npm run build
node packages/cli/dist/bin.js list --root .
node packages/cli/dist/bin.js show TASK-043
```

It reads the Project to work on from a `fabric.yaml` in the folder it runs in (or `--root <folder>`) when there is one, then from the nearest `.weaver/config.yaml` found by walking up from that folder (a *root file*, [DEC-018](../../docs/decisions/DEC-018-operating-root-configuration.md); `weaver list` prints which file decided as `config`), and otherwise from `~/.weaver/config.yaml` ([DEC-014](../../docs/decisions/DEC-014-user-configuration.md); `WEAVER_HOME` moves the folder). The personal file needs only `project: {owner, number}`; without a `repositories` list every repository on the Project is read. It reads every Markdown file under that folder except `node_modules`, `.git`, `dist`, `out`, and `examples` (sample workspaces are not the repository's own work, and their task numbers would otherwise take part in numbering). Run `weaver --help` for every option.

| Command | Prints |
| --- | --- |
| `weaver init [--root <folder>]` | Sets up `~/.weaver/config.yaml`, or with `--root` the root file `<folder>/.weaver/config.yaml` ([DEC-018](../../docs/decisions/DEC-018-operating-root-configuration.md)), in a terminal: the Project, the repositories to leave out, the roster. Shows the file and writes it only after a yes; keeps `config.yaml.bak` when it replaces one. Exits with 6 without a terminal |
| `weaver list [--repository o/n] [--column name]` | Every card of the Project, with its task, requirement, stale marks, and gaps |
| `weaver show <card>` | One card with its task file, requirement, and the merged pull requests that close it or name its task. `<card>` is `owner/name#number`, an Issue address, or `TASK-###` |
| `weaver process [--repository owner/name]` | How each repository of the Project tracks its work, read from its `.weaver/process.yaml` ([DEC-015](../../docs/decisions/DEC-015-process-configuration.md)): for the columns, the evidence rules, and the stale limit, whether the file set them or they are the defaults, the values in use, and what is wrong in the file. A repository with no file shows the defaults (`"file": "missing"`); one that cannot be read shows them with the reason. At most four repositories are asked at a time. Nothing else uses these values yet |
| `weaver project add <issue>...` | A write ([confirmation](#how-every-write-is-confirmed)). Adds Issues of registered repositories that are not on the Project yet. Skips, with the reason, an Issue that is already there, of an unregistered repository, or not an Issue address. `<issue>` is `owner/name#number` or an Issue address |
| `weaver task create --title <t> --requirement <REQ-###> [--criteria AC-001,..] [--assignee <name>] [--assignee-type human\|agent] [--area <name>] [--repository <owner/name>] [--field <name>=<value>]...` | Plans separately confirmed writes to create an Issue, add it to the Project, set configured Project fields and open a file pull request. The initial column is selected by the repository process. Recovery is not yet safe to retry automatically after an uncertain write; inspect existing Issues, Project items and pull requests first. See below |
| `weaver card move <card> --to <column>` | A write. Makes the status label, the Issue state, and the board Status agree with the column (`Backlog`, `Ready`, `In progress`, `Blocked`, `Review`, `Verified`; case and `-` do not matter). It uses the same plan and steps as the editor. A move to `Verified` is refused when no pull request is linked to the Issue and the task has no `evidence_exception`; other gaps (no merged pull request, failing checks) are shown in the plan. The labels and the columns come from the repository's `.weaver/process.yaml` ([DEC-015](../../docs/decisions/DEC-015-process-configuration.md)); when its board is the source of the column, the move sets only the board Status, and a column the board has no Status for (for a three-option board: `Ready`, `Blocked`, `Review`) is refused as `cli.move-unavailable`. The evidence rules come from the same file: `evidence.pull-request: optional` lifts the need for a linked pull request, `evidence.closing-pull-request: false` the need for one that closes the Issue, and `evidence.exceptions: false` makes a task's `evidence_exception` count for nothing |
| `weaver evidence attach <card> --pull <number or address>` | A write. Comments on the Issue, in the steward's name, that a merged pull request is its evidence. A pull request that is not merged is refused |
| `weaver reconcile [--apply]` | Reads what the Overview reports (REQ-006) and sorts it into the steward's three tiers (the table is in [DEC-012](../../docs/decisions/DEC-012-steward-first-version.md)). **Automatic**: add an Issue to the Project. **Proposed**: bring a board Status that is behind its label up to it; comment that a merged pull request names the task but did not close the Issue (once; a marker prevents repeats). **Report only**: closed Issues needing verification evidence review, a board that is ahead of its label, stale cards, a broken Issue link, and the file fixes that cannot be offered safely. The two that change repository files are offered as pull requests through a separate worktree, as `task create` does: a task file without an Issue can be linked by pull request when a unique matching Project card exists; otherwise it is reported for investigation, and a card without a file gets a pull request that drafts its task file under the `REQ-###` its Issue names (otherwise it stays a report). Without `--apply` (or `--approve`) it only shows the plan and the report, even at a terminal, and exits 0; with `--apply` it asks about each action as any write does. It never closes an Issue or marks work verified on its own |
| `weaver reconcile --choice <Issue URL> --to <column>` | Plans a status choice using the effective process and the selected Project. An open Issue with no configured status label can receive the chosen label only if its Project Status already matches; for a board-sourced open Issue with an unset Status, a unique configured option can be selected. The plan alone makes no changes. Approve the exact action ID separately; closed Issues, board-ahead conflicts, ambiguous mappings, incomplete reads and Verified choices remain manual or unavailable. |

Output is one JSON document on standard output. `--text` prints readable lines instead. A failure prints `{"schema":1,"error":{"code","message"}}` (or a sentence on standard error with `--text`) and exits non-zero: 1 failed, 2 usage, 3 card not found, 4 write not confirmed, 5 write declined. Messages follow `--lang en|ko` or `WEAVER_LANG`.

`schema` is the version of the JSON. Fields are added, not renamed; a change that breaks a reader raises it.

## How every write is confirmed

All write commands (`project add`, `task create`, `card move`, `evidence attach`, and `reconcile`) share one path ([DEC-008](../../docs/decisions/DEC-008-agent-identity-and-write-confirmation.md)). A write is first a *plan*: each action names what it changes and why, and has an id made from that exact content. Nothing runs until that action is approved, one action at a time.

When `task create` opens its file PR, its JSON status is `pending` and it exits 4: the PR has not yet been merged and the registration has not been verified. Inspect each action's identifiers and outcome, including after a failure. Exit 4 can also mean that an action awaits approval; the `status` and action outcomes distinguish the cases.

After Project addition, `task create` rereads membership. If a complete read does not yet show the returned item, it waits 2, 4 and 8 seconds between up to three further reads; it never repeats the addition. An inaccessible or incomplete read, a conflicting item, or a still-unseen item stops the action with the known identifiers for investigation.

The Issue creation action first creates two persistent `weaver/reservations/` branches in the target repository for the operation and task ID. The plan shows both refs before approval. They require repository write access and compatible branch rules and are not automatically removed, including after a failure or an uncertain response. Inspect the refs and prior attempts before any manual cleanup; deleting a reservation while its creator may still run can permit a duplicate. This coordinates cooperating creators for the same key, not external writers or all recovery actions.

Initial file-PR creation and recovery of an already pushed branch share a separate persistent `recover-pr-task-*` reservation, shown in their approval plans. If an attempt ends before its PR can be confirmed, inspect the prior executor, branch and PR before deciding how to recover; the reservation is not automatically removed or taken over.

For the investigation and manual decision procedure, see [task registration recovery](../../docs/architecture/task-registration-recovery.md#investigating-retained-reservations).

Run task creation from a checkout whose `origin` identifies the target GitHub repository. Before a file PR is pushed, Weaver checks the checkout target again and requires the default-branch requirement to match the source used for approval; existing task files or task/Issue references stop the operation for review.

New Issues carry a registration marker and a digest of the requested task details, Project and effective process. Resume stops if the digest differs. The Issue body can be edited, so the digest is an integrity check, not a tamper-proof record. Older Issues with a v1 marker or no marker have no intent digest: compare their details with the original request before explicitly resuming them. If a retry sees matching title candidates, it reports their URLs and whether their operation markers match; a marker match does not check the digest and it never selects a candidate automatically. If the Issue list is delayed but the operation reservation is visible, it stops before presenting a new creation plan. First establish that an earlier creator has stopped, then inspect the candidate and pass a confirmed URL to `--resume-issue`. A failed or hidden read is not proof of absence.

After a matching file PR is merged, resume can report registration `done` only after reading the selected Project and Issue, checking the PR's merge commit is in the default-branch history, and verifying both file links at an unchanged default-branch revision. This means registration is observed, not that the task's work or verification evidence is complete.

If a verified existing PR accompanies an unset board Status, resume can offer only the separately approved Status write. It binds that approval to the PR revision and rereads the PR and Project afterward. Its result remains `incomplete`; rerun the same resume command to recheck the whole registration.

When an earlier attempt left a known Issue, `task create` accepts `--resume-issue https://github.com/OWNER/REPO/issues/NUMBER` with the same title, requirement and task details. It checks the Issue title, generated requirement/path description, repository inventory, status, Project membership, task files and PR inventory, then offers missing steps. For a board-sourced process with an unset Status, it proposes the configured initial value as a separately approved write; it will not overwrite a different existing status. Configured Project fields are also checked, with missing fields separately approved and verified, including when a matching branch exists. When one matching open PR and a Project item already exist, it checks the exact task file and requirement entry at the PR's head and returns `pending` without another write. A matching pushed branch with no PR can be used after verifying its files and approving a PR action; a persistent recovery ref prevents another cooperating recovery from taking the same action. A conflicting task file, ambiguous PR, uncertain read or shared association requires investigation. This cannot automatically adopt an uncertain Issue create or fence external writers.

For label-sourced Project Status mismatches, `reconcile` includes the observed Issue status label in its diagnosis and status action. When the authoritative status needs a decision, the report also shows the observed Issue labels and Project Status for either source, distinguishing a read with no value from an unread field. In projection notices a dash means a label was not present in the supplied observation; it is not an inferred value. Effective mappings and Project Status options are shown in the reconciliation context.

If an individual Project item's Status field is missing or malformed in a response, its status is unread, not confirmed empty. Reconciliation reports the affected item, refuses status repairs based on an unread reread, and does not call the finding resolved when the post-action reread is incomplete.

- **At a terminal**, the tool shows each action and asks `[y/N]`.
- **From an agent** (no terminal), the tool prints the plan, changes nothing, and exits with code 4. The agent shows the plan to the user and, once they agree, runs the same command again with `--approve <id>` (comma separated for several). An id is bound to the action's content, so an approval cannot be reused for a different change. There is no `--yes`.
- A refusal at the terminal exits with code 5. A failure stops the actions that are left (they are reported as `skipped`) and exits with code 1.
- Each executed action adds one line to the local log `~/.weaver/actions.jsonl` (`WEAVER_HOME` moves it; it is never inside a repository): time, actor, on whose behalf, action, target, reason, outcome.
- Whatever the steward creates on GitHub carries the line "Made by the Weaver steward on behalf of @login." (`attribution()` in `src/actions.ts`).

The output of a write command is `{"schema":1,"status":"done|failed|declined|unconfirmed|nothing","actions":[{id,kind,target,summary,reason,outcome,message?}]}`.

## Create a task from a conversation

```bash
weaver task create --title "Add the export button" --requirement REQ-001 --criteria AC-001 --assignee claude-code
```

The tool takes the next free number (one more than the largest `TASK-###` in the files, on the Project, and in open pull requests) and prints the three actions with their ids. After the user approves, run the same command with `--approve <id>,<id>,<id>`. If the numbers change in between, the ids change and the approval no longer fits, so nothing runs by mistake.

- The pull request is made in a separate `git worktree` from the default branch of the repository, so your own checkout, its uncommitted files, and the default branch are not touched. The worktree is removed afterwards, also when a step fails.
- The task file goes next to the existing task files, and the requirement's task line goes at the end of the list under `## Tasks` as it is on the default branch.
- If a later action fails, the output lists what was already created (for example the Issue) and the rest are `skipped`.
- The title must not contain a colon or a line break, because it goes into the task file header.
