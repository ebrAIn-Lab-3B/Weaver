// Real VS Code configuration and root discovery in an isolated profile and workspace.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const vscode = require('vscode');
const { readRegistry } = require('../dist/overviewView');
const { fabricRoot } = require('../dist/fabricRoot');
const { rememberRootFile } = require('../dist/rootConfig');

async function run() {
  try {
    const root = path.dirname(vscode.workspace.workspaceFolders[0].uri.fsPath);
    const fallback = path.join(root, 'personal-clones');
    await vscode.workspace.getConfiguration('weaver').update('fabricRoot', fallback, vscode.ConfigurationTarget.Global);
    const registry = await readRegistry();
    assert.equal(registry.kind, 'ok');
    assert.equal(registry.source, 'root');
    assert.equal(registry.file, path.join(root, '.weaver', 'config.yaml'));
    assert.equal(fabricRoot(), root);
    rememberRootFile(undefined);
    assert.equal(fabricRoot(), fallback);
    await fs.writeFile(process.env.WEAVER_AUTHOR_RESULT, JSON.stringify({ status: 'passed', vscode: vscode.version, cases: ['root-discovery-over-machine-setting', 'fallback-with-no-detected-root'] }));
  } catch (error) {
    await fs.writeFile(process.env.WEAVER_AUTHOR_RESULT, JSON.stringify({ status: 'failed', error: String(error.stack || error) }));
    throw error;
  }
}
module.exports = { run };
