const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const childProcess = require('node:child_process');
const Module = require('node:module');

// Exercise the compiled command with a VS Code host double and disposable directories.
const state = { detected: undefined, setting: undefined, picks: [], answers: [], dialogs: [], clones: [], opened: [], updates: [] };
const vscode = {
  workspace: { getConfiguration: () => ({ get: () => state.setting, update: async (_key, value) => state.updates.push(value) }), workspaceFolders: [] },
  ConfigurationTarget: { Global: 1 }, ProgressLocation: { Notification: 1 },
  Uri: { file: (fsPath) => ({ fsPath }) },
  commands: { executeCommand: async (...args) => state.opened.push(args) },
  window: {
    showOpenDialog: async () => state.dialogs.shift(),
    showQuickPick: async (items) => { state.picks.push(items); return items.filter((item) => item.picked); },
    showInformationMessage: async (...args) => { state.messages.push(args); return state.answers.shift(); },
    showWarningMessage: async (...args) => { state.warnings.push(args); },
    showErrorMessage: async (...args) => { state.errors.push(args); },
    withProgress: async (_options, run) => run({ report() {} }),
  },
};
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (request === 'vscode') return vscode;
  if (parent?.filename.endsWith(`${path.sep}fabricRoot.js`)) {
    if (request === './rootConfig') return { detectedRootFolder: () => state.detected };
    if (request === './overviewView') return { readRegistry: async () => state.registry };
    if (request === './github') return { getGitHubToken: async () => undefined };
    if (request === './locale') return { message: (key, args) => `${key} ${JSON.stringify(args ?? {})}` };
    if (request === 'node:child_process') return { execFile: (_cmd, args, options, callback) => {
      state.clones.push(args);
      if (state.realGit) {
        const env = { ...options.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${state.remoteUrl}.insteadOf`, GIT_CONFIG_VALUE_0: 'https://github.com/' };
        return childProcess.execFile('git', args, { ...options, env }, callback);
      }
      callback(args[1].includes('/fails.git') ? new Error('failed') : null, '', 'failed');
    } };
  }
  return originalLoad.call(this, request, parent, ...rest);
};
const { fabricRoot, cloneRegistered } = require('../apps/vscode-extension/dist/fabricRoot');
Module._load = originalLoad;

async function main() {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'weaver-clone-test-'));
  try {
    const root = path.join(base, 'root');
    const alternative = path.join(base, 'alternative');
    await fs.mkdir(path.join(root, 'existing', '.git'), { recursive: true });
    await fs.mkdir(path.join(root, 'occupied'), { recursive: true });
    await fs.mkdir(alternative);
    Object.assign(state, { detected: root, setting: path.join(base, 'personal'), registry: { kind: 'ok', derived: false, registry: { repositories: ['org/existing', 'org/occupied', 'org/fails', 'org/works'].map((repository) => ({ repository })) } }, messages: [], warnings: [], errors: [] });
    assert.equal(fabricRoot(), root);
    state.detected = undefined;
    assert.equal(fabricRoot(), state.setting);
    state.detected = root;

    state.answers = ['ui.fabric.confirm-button {}'];
    await cloneRegistered();
    assert.deepEqual(state.clones.map((args) => args[2]), [path.join(root, 'fails'), path.join(root, 'works')]);
    assert.equal(state.picks[0].find((row) => row.label === 'org/occupied').picked, false);
    assert.ok(state.warnings.some(([msg]) => msg.startsWith('ui.fabric.summary')));
    assert.ok(state.messages.some(([msg]) => msg.includes(JSON.stringify(root).slice(1, -1))));

    state.clones = []; state.picks = []; state.answers = ['ui.fabric.confirm-change {}', 'ui.fabric.confirm-button {}', 'ui.fabric.open-button {}'];
    state.dialogs = [[{ fsPath: alternative }]];
    state.registry.registry.repositories = [{ repository: 'org/works' }];
    await cloneRegistered();
    assert.deepEqual(state.clones.map((args) => args[2]), [path.join(alternative, 'works')]);
    assert.equal(state.updates.length, 0);
    assert.equal(state.opened[0][1].fsPath, alternative);
    assert.equal(fabricRoot(), root);

    // A fully populated root must still let the person select a different destination.
    state.clones = []; state.answers = ['ui.fabric.confirm-change {}', 'ui.fabric.confirm-button {}'];
    state.dialogs = [[{ fsPath: alternative }]];
    state.registry.registry.repositories = [{ repository: 'org/existing' }];
    await cloneRegistered();
    assert.deepEqual(state.clones.map((args) => args[2]), [path.join(alternative, 'existing')]);

    // Declining the last confirmation never starts a clone.
    state.clones = []; state.answers = [undefined];
    state.registry.registry.repositories = [{ repository: 'org/works' }];
    await cloneRegistered();
    assert.equal(state.clones.length, 0);

    // Use real git against a disposable local remote, without network or credentials.
    const remotes = path.join(base, 'remotes');
    const actualRoot = path.join(base, 'actual');
    await fs.mkdir(path.join(remotes, 'org'), { recursive: true });
    await fs.mkdir(path.join(actualRoot, 'occupied'), { recursive: true });
    await fs.writeFile(path.join(actualRoot, 'occupied', 'keep.txt'), 'untouched');
    childProcess.execFileSync('git', ['init', '--bare', path.join(remotes, 'org', 'works.git')], { windowsHide: true, stdio: 'ignore' });
    state.realGit = true;
    state.remoteUrl = `${pathToFileURL(remotes).href}/`;
    state.clones = []; state.answers = ['ui.fabric.confirm-button {}'];
    state.detected = actualRoot;
    state.registry.registry.repositories = ['org/occupied', 'org/fails', 'org/works'].map((repository) => ({ repository }));
    await cloneRegistered();
    assert.equal(await fs.readFile(path.join(actualRoot, 'occupied', 'keep.txt'), 'utf8'), 'untouched');
    assert.ok((await fs.stat(path.join(actualRoot, 'works', '.git'))).isDirectory());
    assert.deepEqual(state.clones.map((args) => args[2]), [path.join(actualRoot, 'fails'), path.join(actualRoot, 'works')]);
    console.log('Clone root command scenarios passed');
  } finally {
    await fs.rm(base, { recursive: true, force: true });
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
