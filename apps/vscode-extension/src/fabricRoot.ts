import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { cloneUrl, DirectoryKind, effectiveRepositories, formatKilobytes, planClones } from '@ebrain-lab/weaver-markdown';
import { readProject, readRepositorySizes } from '@ebrain-lab/weaver-github';
import { getGitHubToken } from './github';
import { message } from './locale';
import { readRegistry } from './overviewView';
import { detectedRootFolder } from './rootConfig';

/** The key inside the `weaver` section, as in `getConfiguration('weaver')`. */
const SETTING = 'fabricRoot';

/**
 * The deciding root file's folder wins over the machine-wide fallback (DEC-018 item 8).
 */
export function fabricRoot(): string | undefined {
  const value = vscode.workspace.getConfiguration('weaver').get<string>('fabricRoot')?.trim();
  return detectedRootFolder() ?? (value || undefined);
}

async function chooseFabricRoot(current?: string): Promise<string | undefined> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFolders: true,
    canSelectFiles: false,
    canSelectMany: false,
    openLabel: message('ui.fabric.root-button'),
    title: message('ui.fabric.root-prompt'),
    // Without a choice yet, start from the folder above the open one: the base folder of your projects.
    defaultUri: current ? vscode.Uri.file(current) : parentOfWorkspace(),
  });
  return picked?.[0]?.fsPath;
}

export async function setFabricRoot(): Promise<string | undefined> {
  const folder = await chooseFabricRoot(fabricRoot());
  if (!folder) return undefined;
  await vscode.workspace.getConfiguration('weaver').update(SETTING, folder, vscode.ConfigurationTarget.Global);
  void vscode.window.showInformationMessage(message('ui.fabric.root-set', { root: folder }));
  return folder;
}

function parentOfWorkspace(): vscode.Uri | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
  return folder?.scheme === 'file' ? vscode.Uri.file(path.dirname(folder.fsPath)) : undefined;
}

async function kindOf(directory: string): Promise<DirectoryKind | undefined> {
  try {
    if (!(await fs.stat(directory)).isDirectory()) return 'other';
  } catch {
    return undefined;
  }
  try {
    await fs.stat(path.join(directory, '.git'));
    return 'repository';
  } catch {
    return 'other';
  }
}

/** `git clone`, never through a shell and never waiting for a password prompt. */
function gitClone(url: string, directory: string): Promise<{ ok: true } | { ok: false; detail: string; gitMissing?: boolean }> {
  return new Promise((resolve) => {
    execFile('git', ['clone', url, directory], { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, timeout: 10 * 60 * 1000 }, (error, _stdout, stderr) => {
      if (!error) return resolve({ ok: true });
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') return resolve({ ok: false, detail: '', gitMissing: true });
      const lines = `${stderr}`.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      resolve({ ok: false, detail: lines[lines.length - 1] ?? error.message });
    });
  });
}

/**
 * Clones every registered repository that is missing under the fabric root. The user picks
 * what to clone first; an existing folder is never touched, and one failure does not stop the rest.
 */
export async function cloneRegistered(chosenRoot?: string): Promise<void> {
  const registry = await readRegistry();
  if (registry.kind !== 'ok') {
    void vscode.window.showWarningMessage(message('ui.fabric.no-registry'));
    return;
  }
  let root = chosenRoot ?? fabricRoot();
  if (!root) {
    void vscode.window.showInformationMessage(message('ui.fabric.root-missing'));
    root = await setFabricRoot();
    if (!root) return;
  }

  let repositories = registry.registry.repositories.map((r) => r.repository);
  if (registry.derived) {
    // The configuration gives no list, so the repositories are the ones the Project has cards of.
    const token = await getGitHubToken(true, ['repo', 'project']);
    const read = token ? await readProject(token, registry.registry.project, undefined) : undefined;
    if (!read?.ok) {
      void vscode.window.showWarningMessage(message('ui.fabric.no-registry'));
      return;
    }
    repositories = effectiveRepositories({}, read.read.cards.map((card) => card.repository)).map((r) => r.repository);
  }
  const present = new Map<string, DirectoryKind>();
  for (const item of planClones(repositories, new Map())) {
    const kind = await kindOf(path.join(root, item.directory));
    if (kind) present.set(item.directory, kind);
  }
  const items = planClones(repositories, present);
  const missing = items.filter((item) => item.state === 'missing');
  const already = items.filter((item) => item.state === 'present').length;

  if (missing.length === 0) {
    const change = message('ui.fabric.confirm-change');
    const answer = await vscode.window.showInformationMessage(message('ui.fabric.nothing-to-clone', { root }), change);
    if (answer === change) {
      const nextRoot = await chooseFabricRoot(root);
      if (nextRoot) await cloneRegistered(nextRoot);
    }
    return;
  }

  // The size only helps to choose; without a sign-in or an answer, the list has none.
  const sizeToken = await getGitHubToken(false, ['repo', 'project']);
  const sizes = sizeToken ? await readRepositorySizes(sizeToken, missing.map((item) => item.repository)) : new Map<string, number>();
  const picked = await vscode.window.showQuickPick(
    items.map((item) => {
      const size = sizes.get(item.repository);
      const where = path.join(root as string, item.directory);
      return {
        label: item.repository,
        description:
          item.state === 'not-a-repository'
            ? `${where}, ${message('ui.fabric.pick-item-exists')}`
            : message('ui.fabric.pick-item-size', { path: where, size: size === undefined ? message('ui.fabric.confirm-size-unknown') : formatKilobytes(size) }),
        picked: item.state === 'missing',
        item,
      };
    }).filter((row) => row.item.state !== 'present'),
    { canPickMany: true, placeHolder: message('ui.fabric.pick', { root }) },
  );
  if (!picked) return;
  const chosen = picked.map((row) => row.item).filter((item) => item.state === 'missing');
  const skipped = missing.length - chosen.length;
  if (chosen.length === 0) return;

  // The last look before anything is written: how many, where, and how large.
  const known = chosen.map((item) => sizes.get(item.repository)).filter((size): size is number => size !== undefined);
  const total = known.length === 0 ? message('ui.fabric.confirm-size-unknown') : `${known.length < chosen.length ? '≥ ' : ''}${formatKilobytes(known.reduce((a, b) => a + b, 0))}`;
  const go = message('ui.fabric.confirm-button');
  const change = message('ui.fabric.confirm-change');
  const answer = await vscode.window.showInformationMessage(
    message('ui.fabric.confirm', { count: chosen.length, root, size: total }),
    { modal: true, detail: message('ui.fabric.confirm-detail', { root }) },
    go,
    change,
  );
  if (answer === change) {
    const nextRoot = await chooseFabricRoot(root);
    if (nextRoot) await cloneRegistered(nextRoot);
    return;
  }
  if (answer !== go) return;

  let cloned = 0;
  const failures: string[] = [];
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, cancellable: false }, async (progress) => {
    for (const [index, item] of chosen.entries()) {
      progress.report({ message: message('ui.fabric.cloning', { repository: item.repository, done: index + 1, total: chosen.length }) });
      const result = await gitClone(cloneUrl(item.repository), path.join(root as string, item.directory));
      if (result.ok) cloned += 1;
      else if (result.gitMissing) {
        void vscode.window.showErrorMessage(message('ui.fabric.git-missing'));
        return;
      } else failures.push(message('ui.fabric.failed', { repository: item.repository, detail: result.detail }));
    }
  });

  const summary = message('ui.fabric.summary', { cloned, present: already, skipped, failed: failures.length });
  const open = message('ui.fabric.open-button');
  if (failures.length) {
    const details = message('ui.fabric.show-failures');
    const choice = await vscode.window.showWarningMessage(summary, details);
    if (choice === details) void vscode.window.showWarningMessage(failures.join('\n'), { modal: true });
    return;
  }
  const choice = await vscode.window.showInformationMessage(`${summary} ${message('ui.fabric.open-offer', { root })}`, open);
  if (choice === open) await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(root), { forceNewWindow: true });
}

export async function openFabricRoot(): Promise<void> {
  await readRegistry();
  const root = fabricRoot();
  if (!root) {
    void vscode.window.showInformationMessage(message('ui.fabric.root-missing'));
    return;
  }
  await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(root), { forceNewWindow: true });
}
