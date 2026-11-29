import * as vscode from 'vscode';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { defaultLogPath, fileActionLog, readMarkdownFiles, run, type Deps } from '@ebrain-lab/weaver-cli';
import type { Mismatch, StatusChoice } from '@ebrain-lab/weaver-markdown';
import { getGitHubSession } from './github';
import { currentLocale, message } from './locale';

const exec = promisify(execFile);
type Finding = Pick<Mismatch, 'kind' | 'subject' | 'path' | 'url'>;
type Action = { id: string; kind: string; summary: string; reason: string; outcome: 'done' | 'failed' | 'declined' | 'unconfirmed' | 'skipped'; message?: string; finding?: Finding };
type StatusChoices = { issueUrl: string; state: 'open' | 'closed'; labels: string[]; boardStatus: string | null; source: string; options: StatusChoice[] };
type Recheck = { status?: 'read' | 'incomplete' | 'unavailable'; reason?: string | string[]; resolved?: Array<{ message: string }>; remaining?: Array<{ message: string }>; unavailablePullRepositories?: string[] };
type Result = { error?: { message: string }; actions?: Action[]; report?: Array<Finding & { message: string }>; context?: { project?: { owner: string; number: number }; statusChoices?: StatusChoices[] }; recheck?: Recheck; status?: string };

function sameFinding(a: Finding, b: Finding): boolean {
  return a.kind === b.kind && a.subject === b.subject && (a.path ?? '') === (b.path ?? '') && (a.url ?? '') === (b.url ?? '');
}

/** Treat any change between selection and the refreshed plan as stale. */
export function sameStatusSnapshot(before: StatusChoices, after: StatusChoices | undefined): boolean {
  return JSON.stringify(before) === JSON.stringify(after ?? null);
}

/** Offer exactly the actions associated with this finding and execute only a confirmed action. */
export async function runFindingActionFlow(input: {
  actions: Action[];
  select(actions: Action[]): Promise<Action | undefined>;
  confirm(action: Action): Promise<boolean>;
  execute(action: Action): Promise<Result>;
  show(result: Result, action: Action): Promise<void>;
}): Promise<void> {
  const action = input.actions.length === 1 ? input.actions[0] : await input.select(input.actions);
  if (!action || !await input.confirm(action)) return;
  await input.show(await input.execute(action), action);
}

/** Coordinates one selected status action; planning and approval never execute a write. */
export async function runStatusChoiceFlow(input: {
  finding: Finding;
  select(): Promise<StatusChoice | undefined>;
  manual(choice: StatusChoice): Promise<void>;
  plan(choice: StatusChoice): Promise<Result>;
  confirm(action: Action): Promise<boolean>;
  execute(choice: StatusChoice, action: Action): Promise<Result>;
  show(result: Result, action: Action): Promise<void>;
  error(detail: string): Promise<void>;
}): Promise<void> {
  const selected = await input.select();
  if (!selected) return;
  if (selected.availability !== 'label-only' && selected.availability !== 'board-only') { await input.manual(selected); return; }
  const plan = await input.plan(selected);
  if (plan.error) { await input.error(plan.error.message); return; }
  const expectedKind = selected.availability === 'label-only' ? 'issue.label' : 'board.status-choice';
  const matches = (plan.actions ?? []).filter((action) => action.kind === expectedKind && action.finding && sameFinding(action.finding, input.finding));
  if (matches.length !== 1) {
    const reports = (plan.report ?? []).filter((report) => sameFinding(report, input.finding));
    await input.error(reports.map((report) => report.message).join(' ') || message('ui.reconcile.changed')); return;
  }
  const action = matches[0];
  if (!await input.confirm(action)) return;
  await input.show(await input.execute(selected, action), action);
}

/** Runs the same planner and executors as the CLI, without invoking a shell or storing a token. */
export async function reconcileMismatch(finding: Mismatch, project: { owner: string; number: number }, onNoAction: (detail: string) => Promise<void>): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length !== 1 || folders[0].uri.scheme !== 'file') {
    void vscode.window.showWarningMessage(message('ui.reconcile.unavailable')); return;
  }
  const session = await getGitHubSession(true, ['repo', 'project']);
  if (!session) { void vscode.window.showWarningMessage(message('ui.overview.na.sign-in')); return; }
  const root = folders[0].uri.fsPath;
  const command = async (args: string[]): Promise<Result> => {
    let output = '';
    const readText = (file: string) => fs.readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return undefined; throw error; });
    const deps: Deps = {
      expectedProject: project, cwd: root, env: process.env, out: (s) => { output += s; }, err: () => {},
      token: async () => session.accessToken, login: async () => session.account.label,
      files: readMarkdownFiles, readText, now: () => new Date(), interactive: false,
      ask: async () => false, prompt: async () => '', log: fileActionLog(defaultLogPath(process.env)),
      system: {
        run: async (program, argv, options) => (await exec(program, argv, { cwd: options?.cwd, timeout: 120000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, env: { ...process.env, GH_TOKEN: session.accessToken, GIT_TERMINAL_PROMPT: '0' } })).stdout,
        tempDir: async () => path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'weaver-')), 'work'),
        readText, writeFile: async (file, content) => { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, content, 'utf8'); },
      },
    };
    await run(['reconcile', '--root', root, '--lang', currentLocale(), ...args], deps);
    return JSON.parse(output) as Result;
  };
  const plan = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: message('ui.reconcile.running') }, () => command([]));
  if (plan.error) { void vscode.window.showErrorMessage(plan.error.message); return; }
  const selectedProject = plan.context?.project;
  if (!selectedProject || selectedProject.owner.toLowerCase() !== project.owner.toLowerCase() || selectedProject.number !== project.number) {
    void vscode.window.showWarningMessage(message('ui.reconcile.unavailable')); return;
  }
  let actions = (plan.actions ?? []).filter((action) => action.finding && sameFinding(action.finding, finding));
  const status = plan.context?.statusChoices?.find((entry) => entry.issueUrl === finding.url);
  if (!actions.length && status && ['status-source-needs-decision', 'board-status-differs', 'board-status-missing', 'board-status-unread', 'projection-unmapped'].includes(finding.kind)) {
    await runStatusChoiceFlow({
      finding,
      select: async () => (await vscode.window.showQuickPick(status.options.map((option) => {
        const reason = option.availability === 'board-only' ? message('ui.reconcile.status.ready-board') : message(`ui.reconcile.status.${option.reason}`);
        return { label: message(`column.${option.column}`), description: option.availability === 'label-only' ? message('ui.reconcile.status.ready') : option.availability === 'board-only' ? message('ui.reconcile.status.ready-board') : reason,
          detail: message('ui.reconcile.status-detail', { label: option.label ?? '—', state: message(`ui.overview.evidence.issue-state.${option.issueState}`), board: option.projectStatus ?? '—', reason }), option };
      }), { placeHolder: message('ui.reconcile.status-pick', { state: message(`ui.overview.evidence.issue-state.${status.state}`), labels: status.labels.join(', ') || '—', board: status.boardStatus ?? '—', source: status.source }), matchOnDetail: true }))?.option,
      manual: async (option) => onNoAction(message('ui.reconcile.status.manual', { reason: message(`ui.reconcile.status.${option.reason}`) })),
      plan: async (option) => {
        const next = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: message('ui.reconcile.running') }, () => command(['--choice', status.issueUrl, '--to', option.column]));
        const current = next.context?.statusChoices?.find((entry) => entry.issueUrl === status.issueUrl);
        if (!next.error && !sameStatusSnapshot(status, current)) return { error: { message: message('ui.reconcile.changed') } };
        return next;
      },
      confirm: async (action) => {
        const approve = message('ui.reconcile.apply');
        return await vscode.window.showWarningMessage(message('ui.reconcile.confirm'), { modal: true, detail: `${action.summary}\n\n${action.reason}` }, approve) === approve;
      },
      execute: async (option, action) => await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: message('ui.reconcile.running') }, () => command(['--choice', status.issueUrl, '--to', option.column, '--approve', action.id])),
      show: showResult,
      error: async (detail) => { await onNoAction(detail); },
    });
    return;
  }
  if (!actions.length) {
    const reports = (plan.report ?? []).filter((report) => sameFinding(report, finding));
    await onNoAction(reports.map((r) => r.message).join(' ') || message('ui.reconcile.changed'));
    return;
  }
  await runFindingActionFlow({
    actions,
    select: async (available) => (await vscode.window.showQuickPick(available.map((action) => ({ label: action.summary, detail: action.reason, action }))))?.action,
    confirm: async (action) => {
      const approve = message('ui.reconcile.apply');
      return await vscode.window.showWarningMessage(message('ui.reconcile.confirm'), { modal: true, detail: `${action.summary}\n\n${action.reason}` }, approve) === approve;
    },
    execute: async (action) => await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: message('ui.reconcile.running') }, () => command(['--approve', action.id])),
    show: showResult,
  });
}

export function formatReconcileResult(result: Result, choice: Action): string {
  const executed = result.actions?.find((action) => action.id === choice.id);
  const outcome = executed ? message(`cli.outcome.${executed.outcome}`) : message('ui.reconcile.changed');
  const recheck = result.recheck;
  const lines = [message('ui.reconcile.result'), '', choice.summary, outcome, executed?.message ?? '', '', message('cli.reconcile.recheck')];
  if (!recheck?.status) lines.push(message('ui.reconcile.recheck-none'));
  else {
    lines.push(message(`ui.reconcile.recheck.${recheck.status}`));
    if (recheck.reason) lines.push(Array.isArray(recheck.reason) ? recheck.reason.join(', ') : recheck.reason);
    for (const finding of recheck.resolved ?? []) lines.push(message('ui.reconcile.recheck-resolved', { detail: finding.message }));
    for (const finding of recheck.remaining ?? []) lines.push(message('ui.reconcile.recheck-remaining', { detail: finding.message }));
    if (recheck.unavailablePullRepositories?.length) lines.push(message('ui.reconcile.recheck-pulls', { repositories: recheck.unavailablePullRepositories.join(', ') }));
  }
  lines.push('', ...(result.report ?? []).map((report) => report.message), result.error?.message ?? '');
  return lines.join('\n');
}

async function showResult(result: Result, choice: Action): Promise<void> {
  const doc = await vscode.workspace.openTextDocument({ language: 'plaintext', content: formatReconcileResult(result, choice) });
  await vscode.window.showTextDocument(doc, { preview: true });
}
