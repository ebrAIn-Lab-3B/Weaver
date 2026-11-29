const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const vscode = require('vscode');
const { defaultProcess, placeIssue } = require('@ebrain-lab/weaver-markdown');
const { processStore } = require('../dist/processStore');
const { OverviewView } = require('../dist/overviewView');
const { runFindingActionFlow, runStatusChoiceFlow, sameStatusSnapshot, formatReconcileResult } = require('../dist/reconcileMismatch');
const { renderOverviewHtml } = require('../dist/overviewHtml');
const { message } = require('../dist/locale');

async function run() {
  try {
    const rules = defaultProcess().columns;
    rules.projection = { Backlog: 'Backlog' };
    processStore.init({ get: (_key, fallback) => fallback, update: async () => {} });
    processStore.has = () => true;
    processStore.rulesFor = () => rules;
    processStore.summary = (repository) => ({ repository, file: 'read', sources: { columns: 'repository', evidence: 'default', stale: 'default', task: 'default' }, process: { ...defaultProcess(), columns: rules } });
    processStore.diagnosisUnavailable = () => false;
    const store = { get: (_key, fallback) => fallback, update: async () => {} };
    const view = new OverviewView(store, {});
    view.registry = { kind: 'ok', registry: { version: 1, project: { owner: 'o', number: 1 }, repositories: [{ repository: 'o/r' }] } };
    view.phase = 'ready';
    view.read = { title: 'Test Board', statusOptions: ['Backlog', 'Todo'], membershipComplete: true, skipped: 0, cards: [{ repository: 'o/r', number: 1, title: 'Card', url: 'https://github.com/o/r/issues/1', state: 'open', labels: ['status:backlog'], assignees: [], boardStatus: 'Todo', placement: placeIssue({ state: 'open', labels: ['status:backlog'] }) }] };
    view.loaded = { artifacts: [], issues: [], uris: new Map(), documentLinks: new Map() };
    const state = view.state();
    assert.equal(state.kind, 'ready');
    assert(state.mismatches.some((m) => m.kind === 'board-status-differs' && m.args.expected === 'Backlog'));
    const html = renderOverviewHtml(state, 'nonce', 'test', 'ko');
    assert.match(html, /Backlog, Todo/);
    assert.match(html, /Backlog: status:backlog → Backlog/);
    assert.match(html, /Issue 라벨 status:backlog/);
    assert.match(html, /data-reconcile=/);
    assert.match(html, /<button data-cmd="reviewMismatches">관련 위치 찾기<\/button>/);

    rules.source = 'board-status';
    const labels = ['status:backlog'];
    const noStatus = { ...view.read.cards[0], boardStatus: undefined, boardStatusRead: true, placement: placeIssue({ state: 'open', labels }, rules) };
    view.read.cards = [noStatus];
    const missingHtml = renderOverviewHtml(view.state(), 'nonce', 'test', 'ko');
    assert.match(missingHtml, /Issue 라벨: status:backlog; Project Status: 없음/);
    view.read.cards = [{ ...noStatus, boardStatusRead: false }];
    const unreadHtml = renderOverviewHtml(view.state(), 'nonce', 'test', 'ko');
    assert.match(unreadHtml, /Issue 라벨: status:backlog; Project Status: 조회하지 않음/);
    processStore.diagnosisUnavailable = () => true;
    const unavailable = view.state();
    assert(unavailable.skippedChecks.some((n) => n.code === 'cli.reconcile.process-unavailable'));
    assert(!unavailable.mismatches.some((m) => m.kind === 'board-status-differs'));
    let requested;
    view.state = () => ({ kind: 'ready', mismatches: [{ kind: 'card-without-file', subject: '#1', args: { number: 1, repository: 'o/r', title: 'Card' }, url: 'https://github.com/o/r/issues/1' }] });
    view.find = () => ({ card: { taskId: 'TASK-001' } });
    view.makeTaskFileOf = async (url) => { requested = url; };
    view.choose = async (items) => items[0];
    await view.onMessage({ type: 'reviewMismatches' });
    assert.equal(requested, 'https://github.com/o/r/issues/1');
    const incomplete = { kind: 'pulls-incomplete', subject: '#1', args: { repository: 'o/r', number: 1 }, url: 'https://github.com/o/r/issues/1' };
    view.state = () => ({ kind: 'ready', mismatches: [incomplete] });
    view.find = () => ({ card: { number: 1, url: incomplete.url } });
    view.inspectCardEvidence = async (card) => { requested = card.url; };
    view.refreshAll = async () => {};
    requested = undefined;
    await view.onMessage({ type: 'reconcileMismatch', finding: JSON.stringify(incomplete) });
    assert.equal(requested, incomplete.url);
    let options;
    view.choose = async (items) => { options = items; return undefined; };
    await view.guideMismatch({ ...incomplete, kind: 'board-status-differs' }, 'Review completion evidence');
    assert.equal(options.length, 3);
    assert(options[0].detail.includes('Review completion evidence'));
    const snapshot = { issueUrl: 'https://github.com/o/r/issues/1', state: 'open', labels: [], boardStatus: 'Queue', source: 'labels', options: [] };
    assert.equal(sameStatusSnapshot(snapshot, { ...snapshot }), true);
    assert.equal(sameStatusSnapshot(snapshot, { ...snapshot, boardStatus: 'Working' }), false);
    assert.equal(sameStatusSnapshot(snapshot, { ...snapshot, labels: ['changed'] }), false);
    assert.equal(sameStatusSnapshot(snapshot, undefined), false);
    const selectedStatus = { column: 'Backlog', label: 'custom:queue', projectStatus: 'Queue', issueState: 'open', availability: 'label-only', reason: 'ready' };
    const finding = { kind: 'status-source-needs-decision', subject: '#1', url: 'https://github.com/o/r/issues/1' };
    const action = { id: 'approved-id', kind: 'issue.label', summary: 'Add custom:queue', reason: 'Missing status', finding };
    let calls = [];
    const flow = {
      finding,
      select: async () => selectedStatus,
      manual: async () => { calls.push('manual'); },
      plan: async () => { calls.push('plan'); return { actions: [action] }; },
      confirm: async () => { calls.push('confirm'); return true; },
      execute: async (_choice, approved) => { calls.push(`execute:${approved.id}`); return { actions: [{ ...approved, outcome: 'done' }] }; },
      show: async () => { calls.push('show'); },
      error: async () => { calls.push('error'); },
    };
    await runStatusChoiceFlow({ ...flow, select: async () => undefined });
    assert.deepEqual(calls, []);
    await runStatusChoiceFlow({ ...flow, confirm: async () => false });
    assert.deepEqual(calls, ['plan']); calls = [];
    await runStatusChoiceFlow({ ...flow, select: async () => ({ ...selectedStatus, availability: 'manual', reason: 'closed' }) });
    assert.deepEqual(calls, ['manual']); calls = [];
    await runStatusChoiceFlow({ ...flow, plan: async () => ({ actions: [{ ...action, finding: { ...finding, url: 'https://github.com/o/r/issues/2' } }] }) });
    assert.deepEqual(calls, ['error']); calls = [];
    await runStatusChoiceFlow({ ...flow, plan: async () => ({ actions: [{ ...action, kind: 'board.status-choice' }] }) });
    assert.deepEqual(calls, ['error']); calls = [];
    await runStatusChoiceFlow(flow);
    assert.deepEqual(calls, ['plan', 'confirm', 'execute:approved-id', 'show']); calls = [];
    const boardChoice = { ...selectedStatus, availability: 'board-only' };
    const boardAction = { ...action, kind: 'board.status-choice' };
    await runStatusChoiceFlow({ ...flow, select: async () => boardChoice, plan: async () => ({ actions: [boardAction] }) });
    assert.deepEqual(calls, ['confirm', 'execute:approved-id', 'show']);
    calls = [];
    const closedAction = { ...action, id: 'closed-label-id', summary: 'Replace old status label', finding: { ...finding, kind: 'board-status-differs' } };
    const direct = { actions: [closedAction], select: async () => undefined, confirm: async () => { calls.push('confirm'); return false; }, execute: async (chosen) => { calls.push(`execute:${chosen.id}`); return { actions: [{ ...chosen, outcome: 'done' }] }; }, show: async () => { calls.push('show'); } };
    await runFindingActionFlow(direct);
    assert.deepEqual(calls, ['confirm']);
    calls = [];
    await runFindingActionFlow({ ...direct, confirm: async () => { calls.push('confirm'); return true; } });
    assert.deepEqual(calls, ['confirm', 'execute:closed-label-id', 'show']);
    const resultText = formatReconcileResult({ actions: [{ ...action, outcome: 'done' }], recheck: { status: 'incomplete', resolved: [{ message: 'Old finding' }], remaining: [{ message: 'Remaining finding' }], unavailablePullRepositories: ['o/r'] } }, action);
    assert(resultText.includes(message('ui.reconcile.recheck.incomplete')));
    assert(resultText.includes('Old finding'));
    assert(resultText.includes('Remaining finding'));
    assert(resultText.includes('o/r'));
    assert(!resultText.includes('"status":'));
    const failedText = formatReconcileResult({ actions: [{ ...action, outcome: 'failed', message: 'verification failed' }], recheck: { status: 'unavailable' } }, action);
    assert(failedText.includes(message('cli.outcome.failed')));
    assert(failedText.includes('verification failed'));
    assert(failedText.includes(message('ui.reconcile.recheck.unavailable')));
    assert(formatReconcileResult({ actions: [] }, action).includes(message('ui.reconcile.changed')));
    assert(formatReconcileResult({ actions: [] }, action).includes(message('ui.reconcile.recheck-none')));
    await fs.writeFile(process.env.WEAVER_AUTHOR_RESULT, JSON.stringify({ status: 'passed', vscode: vscode.version, case: 'overview rules and unavailable process (mock GitHub)' }));
  } catch (error) {
    await fs.writeFile(process.env.WEAVER_AUTHOR_RESULT, JSON.stringify({ status: 'failed', error: String(error.stack || error) }));
    throw error;
  }
}
module.exports = { run };
