import { describe, expect, it } from 'vitest';
import { defaultProcess, formatNotice, loadWorkspace, parseProcess, placeIssue, type MergedPull, type TaskContract } from '@ebrain-lab/weaver-markdown';
import type { FetchFn, ProjectCard } from '@ebrain-lab/weaver-github';
import { actionId, executeActions, planReconcile, type ExecuteContext, type ReconcileInput } from '../src';

const url = (n: number) => `https://github.com/me/Weaver/issues/${n}`;

const card = (n: number, extra: Partial<ProjectCard> = {}): ProjectCard => {
  const state = extra.state ?? 'open';
  const labels = extra.labels ?? ['task', 'status:in-progress'];
  return {
    repository: 'me/Weaver',
    number: n,
    title: `[TASK-0${n}] Card ${n}`,
    url: url(n),
    state,
    labels,
    assignees: [],
    taskId: `TASK-0${n}`,
    updatedAt: '2026-10-31T00:00:00Z',
    placement: placeIssue({ state, labels }),
    ...extra,
  };
};

const task = (id: string, extra = '') => `---\nid: ${id}\ntype: task\ntitle: ${id} title\nrequirement: REQ-001\nrepository: me/Weaver\nassignee_type: agent\n${extra}---\n`;
const files = {
  'req.md': '---\nid: REQ-001\ntype: requirement\ntitle: First\nstatus: draft\nrepository: me/Weaver\n---\n\n## Tasks\n\n',
  'TASK-010.md': task('TASK-010', `issue: ${url(10)}\n`),
  'TASK-020.md': task('TASK-020', `issue: ${url(20)}\n`),
  'TASK-030.md': task('TASK-030', `issue: ${url(30)}\n`),
  'TASK-040.md': task('TASK-040', 'status: draft\n'),
  'TASK-041.md': task('TASK-041', 'issue: not-a-url\n'),
};
const artifacts = loadWorkspace(Object.entries(files).map(([path, text]) => ({ path, text }))).artifacts;

/** Only TASK-010, whose card agrees with it. */
const quiet = loadWorkspace([{ path: 'TASK-010.md', text: task('TASK-010', `issue: ${url(10)}\n`) }, { path: 'req.md', text: files['req.md'] }]).artifacts;

const pull = (extra: Partial<MergedPull> = {}): MergedPull => ({
  repository: 'me/Weaver', number: 50, title: 'feat: ten (TASK-010)', url: 'https://github.com/me/Weaver/pull/50', branch: 'feat/task-010', closes: [], ...extra,
});

/** A fetch that answers the comment list of any Issue and records the other calls. */
function rest(comments: unknown = [], status = 200) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  const fetchFn = (async (url: string, init?: { method?: string; body?: string }) => {
    calls.push({ method: init?.method ?? 'GET', url, ...(init?.body ? { body: JSON.parse(init.body) } : {}) });
    const ok = status < 400;
    if (url.includes('/labels/') && (init?.method ?? 'GET') === 'GET') return { ok, status, json: async () => ({ name: decodeURIComponent(url.split('/').pop()!), archived_at: null }) };
    const issue = /\/repos\/([^/]+)\/([^/]+)\/issues\/(\d+)$/.exec(url);
    return { ok, status, json: async () => (url.includes('/comments') && (init?.method ?? 'GET') === 'GET' ? comments : { number: issue ? Number(issue[3]) : 20, title: 'Issue', html_url: issue ? `https://github.com/${issue[1]}/${issue[2]}/issues/${issue[3]}` : url, state: 'open', labels: [], assignees: [] }) };
  }) as unknown as FetchFn;
  return { fetchFn, calls };
}

const input = (overrides: Partial<ReconcileInput> = {}): ReconcileInput => ({
  token: 't',
  login: 'me',
  locale: 'en',
  project: { owner: 'me', number: 1 },
  repositories: ['me/Weaver'],
  statusOptions: ['Todo', 'In Progress'],
  cards: [card(10, { boardStatus: 'Todo' }), card(30, { state: 'closed', labels: ['task', 'status:review'], boardStatus: 'Done' })],
  artifacts,
  pulls: [pull()],
  now: new Date('2026-11-01T00:00:00Z'),
  freshSetupMatches: async () => true,
  freshWorkspaceComplete: async () => true,
  fetchFn: rest().fetchFn,
  ...overrides,
});

describe('planReconcile', () => {
  it('offers a confirmed label-only repair for an eligible closed Issue and detects stale observations', async () => {
    const rules = defaultProcess().columns;
    const policy = { pullRequest: 'optional' as const, closingPullRequest: false, exceptions: false };
    let labels = ['task', 'status:backlog'];
    let board = 'Done';
    let writes = 0;
    let evidenceMode: 'none' | 'closing' | 'incomplete' = 'none';
    let driftAfterWrite = false;
    const options = ['Todo', 'In Progress', 'Done'];
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (!request.query.includes('items(first:100')) throw new Error('unexpected Project write');
      return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: options.map((name) => ({ name })) }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'selected-item', fieldValueByName: { name: board }, content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: 'Card', url: url(10), state: 'CLOSED', labels: { nodes: labels.map((name) => ({ name })), pageInfo: { hasNextPage: false } }, assignees: { nodes: [], pageInfo: { hasNextPage: false } } } }] } } } } }) };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const fetchFn = (async (address: string, init?: { method?: string; body?: string }) => {
      if (init?.method === 'PUT') { writes++; labels = JSON.parse(init.body!).labels; if (driftAfterWrite) board = 'Todo'; return { ok: true, status: 200, json: async () => [] }; }
      if (address.includes('/timeline')) return { ok: evidenceMode !== 'incomplete', status: evidenceMode === 'incomplete' ? 500 : 200, headers: { get: () => null }, json: async () => evidenceMode === 'closing' ? [{ event: 'cross-referenced', source: { issue: { number: 50, title: 'Implementation', html_url: 'https://github.com/me/Weaver/pull/50', repository_url: 'https://api.github.com/repos/me/Weaver', pull_request: {} } } }] : [] };
      if (address.endsWith('/pulls/50')) return { ok: true, status: 200, json: async () => ({ state: 'closed', merged_at: '2026-11-29T00:00:00Z', body: 'Closes #10', head: { sha: 'abc' } }) };
      if (address.includes('/check-runs?')) return { ok: true, status: 200, json: async () => ({ total_count: 1, check_runs: [{ status: 'completed', conclusion: 'success' }] }) };
      if (address.includes('/status?')) return { ok: true, status: 200, json: async () => ({ state: 'success', total_count: 0, statuses: [] }) };
      if (address.endsWith('/graphql')) return { ok: true, status: 200, json: async () => ({ data: { repository: { pullRequest: { closingIssuesReferences: { nodes: [{ number: 10, repository: { nameWithOwner: 'me/Weaver' } }], pageInfo: { hasNextPage: false, endCursor: null } } } } } }) };
      if (address.includes('/labels/')) return { ok: true, status: 200, json: async () => ({ name: decodeURIComponent(address.split('/').pop()!), archived_at: null }) };
      return { ok: true, status: 200, json: async () => ({ number: 10, title: 'Card', html_url: url(10), state: 'closed', labels, assignees: [] }) };
    }) as unknown as FetchFn;
    const snapshot = card(10, { state: 'closed', labels, boardStatus: board, boardStatusRead: true, projectItemId: 'selected-item', placement: placeIssue({ state: 'closed', labels }, rules) });
    const common = { artifacts: quiet, cards: [snapshot], pulls: [], workspaceComplete: true, projectMembershipComplete: true, rulesFor: () => rules, freshRulesFor: async () => rules, evidenceFor: () => policy, freshEvidenceFor: async () => policy, statusOptions: options, fetch, fetchFn };
    const action = (await planReconcile(input(common))).actions.find((a) => a.kind === 'issue.label');
    expect(action?.finding).toMatchObject({ kind: 'board-status-differs', url: url(10) });
    for (const changes of [
      { workspaceComplete: false }, { projectMembershipComplete: false }, { statusOptions: undefined },
      { cards: [{ ...snapshot, boardStatusRead: false }] },
      { cards: [{ ...snapshot, projectItemId: undefined }] },
      { rulesFor: () => ({ ...rules, source: 'board-status' as const }) },
    ]) {
      const refused = await planReconcile(input({ ...common, ...changes }));
      expect(refused.actions.filter((entry) => entry.kind === 'issue.label')).toEqual([]);
    }
    const korean = (await planReconcile(input({ ...common, locale: 'ko' }))).actions.find((entry) => entry.kind === 'issue.label');
    expect(formatNotice(korean!.summary, 'ko')).toContain('status:verified');
    const declined = await executeActions([action!], { locale: 'en', approved: new Set(), interactive: true, ask: async () => false, log: { append: async () => {} }, actor: 'test', now: () => new Date(), note: () => {} });
    expect(declined[0].outcome).toBe('declined'); expect(writes).toBe(0);
    board = 'Todo'; await expect(action!.run()).rejects.toThrow(); expect(writes).toBe(0);
    board = 'Done'; await action!.run(); expect(labels).toEqual(['status:verified', 'task']); expect(writes).toBe(1);
    await expect(action!.run()).rejects.toThrow(); expect(writes).toBe(1);
    const strict = await planReconcile(input({ ...common, evidenceFor: () => defaultProcess().evidence }));
    expect(strict.actions.filter((entry) => entry.kind === 'issue.label')).toEqual([]);
    labels = ['task', 'status:backlog'];
    evidenceMode = 'closing';
    const strictPolicy = defaultProcess().evidence;
    const required = { ...common, evidenceFor: () => strictPolicy, freshEvidenceFor: async () => strictPolicy };
    const closingAction = (await planReconcile(input(required))).actions.find((entry) => entry.kind === 'issue.label');
    expect(closingAction).toBeDefined();
    evidenceMode = 'incomplete'; await expect(closingAction!.run()).rejects.toThrow(); expect(writes).toBe(1);
    evidenceMode = 'closing'; driftAfterWrite = true;
    await expect(closingAction!.run()).rejects.toThrow(); expect(writes).toBe(2); expect(board).toBe('Todo');
    labels = ['task', 'status:backlog']; board = 'Done'; driftAfterWrite = false;
    const withException = loadWorkspace([{ path: 'TASK-010.md', text: task('TASK-010', `issue: ${url(10)}\nevidence_exception: Reviewed retrospective work\n`) }]).artifacts;
    let exception = 'Reviewed retrospective work';
    const exceptionPlan = await planReconcile(input({ ...common, artifacts: withException, evidenceFor: () => strictPolicy, freshEvidenceFor: async () => strictPolicy, freshTaskException: async () => ({ issue: url(10), evidenceException: exception }) }));
    const exceptionAction = exceptionPlan.actions.find((entry) => entry.kind === 'issue.label');
    expect(formatNotice(exceptionAction!.reason, 'en')).toContain(exception);
    exception = 'changed'; await expect(exceptionAction!.run()).rejects.toThrow(); expect(writes).toBe(2);
  });
  it('sorts what the Overview reports into actions and a report, following the DEC-012 table', async () => {
    const plan = await planReconcile(input());
    expect(plan.actions.map((a) => `${a.kind} ${a.target}`).sort()).toEqual([
      'board.status me/Weaver#10',
      'issue.comment me/Weaver#10',
      'project.add me/Weaver#20',
    ]);
    const reported = plan.reports.map((r) => `${r.tier}:${r.kind}:${r.subject}`).sort();
    expect(reported).toContain('proposed:task-without-issue:TASK-040');
    expect(reported).toContain('report:broken-issue-link:TASK-041');
    expect(plan.reports.every((r) => !r.automated)).toBe(true);
  });

  it('associates each repair with the specific finding that produced it', async () => {
    const plan = await planReconcile(input());
    const status = plan.actions.find((action) => action.kind === 'board.status');
    const comment = plan.actions.find((action) => action.kind === 'issue.comment');
    expect(status?.finding).toMatchObject({ kind: 'board-status-differs', url: url(10) });
    expect(comment?.finding).toMatchObject({ kind: 'merged-pr-not-linked', url: pull().url });
    expect(status?.finding).not.toEqual(comment?.finding);
  });

  it('offers a selected missing-label repair only for the exact eligible finding', async () => {
    const rules = defaultProcess().columns;
    const item = card(10, { labels: ['task'], state: 'open', boardStatus: 'Todo', boardStatusRead: true, projectItemId: 'selected-item', placement: placeIssue({ state: 'open', labels: ['task'] }, rules) });
    const common = { artifacts: quiet, cards: [item], pulls: [], workspaceComplete: true, projectMembershipComplete: true, rulesFor: () => rules, freshRulesFor: async () => rules, statusOptions: ['Todo', 'In Progress', 'Done'] };
    const none = await planReconcile(input(common));
    expect(none.actions.filter((a) => a.kind === 'issue.label')).toEqual([]);
    const selected = await planReconcile(input({ ...common, choice: { issueUrl: url(10), column: 'Backlog' } }));
    expect(selected.actions.filter((a) => a.kind === 'issue.label')).toHaveLength(1);
    expect(selected.actions.find((a) => a.kind === 'issue.label')?.finding).toMatchObject({ kind: 'status-source-needs-decision', url: url(10) });
    const unavailableLabel = await planReconcile(input({ ...common, choice: { issueUrl: url(10), column: 'Backlog' }, fetchFn: rest([], 404).fetchFn }));
    expect(unavailableLabel.actions.filter((a) => a.kind === 'issue.label')).toEqual([]);
    expect(unavailableLabel.reports.find((r) => r.kind === 'status-source-needs-decision')?.message).toContain('could not be confirmed');
    const incompleteLabel = (async () => ({ ok: true, status: 200, json: async () => ({ name: 'status:backlog' }) })) as unknown as FetchFn;
    const noArchiveState = await planReconcile(input({ ...common, choice: { issueUrl: url(10), column: 'Backlog' }, fetchFn: incompleteLabel }));
    expect(noArchiveState.actions.filter((a) => a.kind === 'issue.label')).toEqual([]);
    const unreadWorkspace = await planReconcile(input({ ...common, workspaceComplete: false, choice: { issueUrl: url(10), column: 'Backlog' } }));
    expect(unreadWorkspace.actions.filter((a) => a.kind === 'issue.label')).toEqual([]);
    expect(unreadWorkspace.reports).toContainEqual(expect.objectContaining({ kind: 'workspace-invalid' }));
    const unknownCardFile = await planReconcile(input({ ...common, artifacts: quiet.filter((artifact) => artifact.kind !== 'task'), workspaceComplete: false, choice: { issueUrl: url(10), column: 'Backlog' } }));
    expect(unknownCardFile.reports).toContainEqual(expect.objectContaining({ kind: 'card-file-unknown', url: url(10) }));
    expect(unknownCardFile.reports).toContainEqual(expect.objectContaining({ kind: 'status-source-needs-decision', url: url(10) }));
    expect(unknownCardFile.actions.filter((a) => a.kind === 'issue.label')).toEqual([]);
    const unreadMembership = await planReconcile(input({ ...common, projectMembershipComplete: false, choice: { issueUrl: url(10), column: 'Backlog' } }));
    expect(unreadMembership.actions.filter((a) => a.kind === 'issue.label')).toEqual([]);
    for (const choice of [{ issueUrl: url(11), column: 'Backlog' as const }, { issueUrl: url(10), column: 'In progress' as const }, { issueUrl: url(10), column: 'Verified' as const }]) {
      const plan = await planReconcile(input({ ...common, choice }));
      expect(plan.actions.filter((a) => a.kind === 'issue.label')).toEqual([]);
    }
  });

  it('checks fresh Issue and selected Project before an approved label-only write and verifies it', async () => {
    const rules = defaultProcess().columns;
    let labels = ['task'];
    let board = 'Todo';
    let writes = 0;
    let driftAfterWrite = false;
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (!request.query.includes('items(first:100')) throw new Error('unexpected Project mutation');
      return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: [{ name: 'Todo' }, { name: 'In Progress' }, { name: 'Done' }] }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'selected-item', fieldValueByName: { name: board }, content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: 'Card', url: url(10), state: 'OPEN', labels: { nodes: labels.map((name) => ({ name })), pageInfo: { hasNextPage: false } }, assignees: { nodes: [], pageInfo: { hasNextPage: false } } } }] } } } } }) };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const fetchFn = (async (address: string, init?: { method?: string; body?: string }) => {
      if (init?.method === 'POST') { writes++; labels = [...labels, ...JSON.parse(init.body!).labels]; if (driftAfterWrite) board = 'In Progress'; return { ok: true, status: 200, json: async () => [] }; }
      if (address.includes('/labels/')) return { ok: true, status: 200, json: async () => ({ name: decodeURIComponent(address.split('/').pop()!), archived_at: null }) };
      return { ok: true, status: 200, json: async () => ({ number: 10, title: 'Card', html_url: url(10), state: 'open', labels, assignees: [] }) };
    }) as unknown as FetchFn;
    const snapshot = card(10, { labels: ['task'], boardStatus: 'Todo', boardStatusRead: true, projectItemId: 'selected-item', placement: placeIssue({ state: 'open', labels: ['task'] }, rules) });
    const makePlan = () => planReconcile(input({ artifacts: quiet, cards: [snapshot], pulls: [], workspaceComplete: true, projectMembershipComplete: true, rulesFor: () => rules, freshRulesFor: async () => rules, statusOptions: ['Todo', 'In Progress', 'Done'], choice: { issueUrl: url(10), column: 'Backlog' }, fetch, fetchFn }));
    const action = (await makePlan()).actions.find((a) => a.kind === 'issue.label')!;
    const declined = await executeActions([action], { locale: 'en', approved: new Set(), interactive: true, ask: async () => false, log: { append: async () => {} }, actor: 'test', now: () => new Date(), note: () => {} });
    expect(declined[0].outcome).toBe('declined'); expect(writes).toBe(0);
    board = 'In Progress';
    await expect(action.run()).rejects.toThrow(); expect(writes).toBe(0);
    board = 'Todo';
    await action.run();
    expect(writes).toBe(1); expect(labels).toEqual(['task', 'status:backlog']);
    await expect(action.run()).rejects.toThrow(); expect(writes).toBe(1);
    labels = ['task']; driftAfterWrite = true;
    await expect(action.run()).rejects.toThrow(); expect(writes).toBe(2);
  });

  it('sets only a selected board-sourced missing status and detects automation drift', async () => {
    const rules = { ...defaultProcess().columns, source: 'board-status' as const, board: { Queue: 'Backlog' as const, Working: 'In progress' as const } };
    let board: string | undefined;
    let issueState = 'open';
    let driftAfterWrite = false;
    let mutations = 0;
    const options = ['Queue', 'Working'];
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (request.query.includes('items(first:100')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: options.map((name) => ({ name })) }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'selected-item', fieldValueByName: board ? { name: board } : null, content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: 'Card', url: url(10), state: issueState.toUpperCase(), labels: { nodes: [{ name: 'task' }], pageInfo: { hasNextPage: false } }, assignees: { nodes: [], pageInfo: { hasNextPage: false } } } }] } } } } }) };
      if (request.query.includes('field(name:$f)')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { id: 'PROJECT', field: { id: 'FIELD', options: [{ id: 'OPTION', name: 'Queue' }] } } } } }) };
      mutations++; expect(request.variables).toMatchObject({ p: 'PROJECT', i: 'selected-item', o: 'OPTION' }); board = 'Queue'; if (driftAfterWrite) issueState = 'closed';
      return { ok: true, status: 200, json: async () => ({ data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: 'selected-item' } } } }) };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const fetchFn = (async (_url: string, init?: { method?: string }) => {
      if (init?.method) throw new Error('unexpected Issue mutation');
      return { ok: true, status: 200, json: async () => ({ number: 10, title: 'Card', html_url: url(10), state: issueState, labels: ['task'], assignees: [] }) };
    }) as unknown as FetchFn;
    const snapshot = card(10, { labels: ['task'], boardStatusRead: true, projectItemId: 'selected-item', placement: placeIssue({ state: 'open', labels: ['task'] }, rules) });
    const common = { artifacts: quiet, cards: [snapshot], pulls: [], workspaceComplete: true, projectMembershipComplete: true, rulesFor: () => rules, freshRulesFor: async () => rules, statusOptions: options, choice: { issueUrl: url(10), column: 'Backlog' as const }, fetch, fetchFn };
    const action = (await planReconcile(input(common))).actions.find((a) => a.kind === 'board.status-choice');
    expect(action).toBeDefined();
    await action!.run(); expect(board).toBe('Queue'); expect(mutations).toBe(1); expect(issueState).toBe('open');
    await expect(action!.run()).rejects.toThrow(); expect(mutations).toBe(1);
    board = undefined; driftAfterWrite = true;
    await expect(action!.run()).rejects.toThrow(); expect(mutations).toBe(2); expect(issueState).toBe('closed');
  });

  it('never plans to close an Issue, commit, or move a card to Verified that is still open', async () => {
    const plan = await planReconcile(input());
    for (const action of plan.actions) {
      expect(['project.add', 'board.status', 'issue.comment', 'card.move']).toContain(action.kind);
    }
    const moves = plan.actions.filter((a) => a.kind === 'card.move');
    expect(moves).toEqual([]);
    expect(plan.reports.some((r) => r.kind === 'closed-without-verified')).toBe(true);
  });

  it('does not plan a Project status write for an open Issue labeled Verified', async () => {
    for (const boardStatus of [undefined, 'Todo', 'In Progress']) {
      const openVerified = card(10, { state: 'open', labels: ['task', 'status:verified'], boardStatus, boardStatusRead: true });
      const plan = await planReconcile(input({ artifacts: quiet, cards: [openVerified], pulls: [], rulesFor: () => defaultProcess().columns, statusOptions: ['Todo', 'In Progress', 'Done'] }));
      expect(openVerified.placement.gaps).toContainEqual({ code: 'gap.open-but-verified' });
      expect(plan.actions.filter((action) => action.kind === 'board.status')).toEqual([]);
    }
  });

  it('does not comment again when the note is already on the Issue, and reports it when comments cannot be read', async () => {
    const marked = await planReconcile(input({ fetchFn: rest([{ body: 'x <!-- weaver:pull-50 -->' }]).fetchFn }));
    expect(marked.actions.some((a) => a.kind === 'issue.comment')).toBe(false);

    const unreadable = await planReconcile(input({ fetchFn: rest([], 500).fetchFn }));
    expect(unreadable.actions.some((a) => a.kind === 'issue.comment')).toBe(false);
    expect(unreadable.reports.some((r) => r.kind === 'merged-pr-not-linked' && r.tier === 'proposed')).toBe(true);
  });

  it('only reports a board that is ahead of its label, and brings a board that is behind up to it', async () => {
    const ahead = await planReconcile(input({ artifacts: quiet, cards: [card(10, { labels: ['task', 'status:backlog'], boardStatus: 'In Progress' })], pulls: [pull({ closes: [10] })] }));
    expect(ahead.actions).toEqual([]);
    expect(ahead.reports.map((r) => r.kind)).toContain('board-status-differs');

    const behind = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo' })], pulls: [pull({ closes: [10] })] }));
    expect(behind.actions.map((a) => a.kind)).toEqual(['board.status']);
  });

  it('shows the observed custom Issue label in status plans and reports in both languages', async () => {
    const rules = defaultProcess().columns;
    rules.labels['In progress'] = 'work:active';
    rules.labels.Backlog = 'work:queued';
    const labels = ['task', 'work:active'];
    for (const locale of ['en', 'ko'] as const) {
      const behind = card(10, { labels, boardStatus: 'Todo', boardStatusRead: true, placement: placeIssue({ state: 'open', labels }, rules) });
      const plan = await planReconcile(input({ artifacts: quiet, cards: [behind], pulls: [], locale, rulesFor: () => rules }));
      const action = plan.actions.find((item) => item.kind === 'board.status');
      expect(action?.summary.args).toMatchObject({ label: 'work:active', board: 'Todo', status: 'In Progress' });
      expect(formatNotice(action!.summary, locale)).toContain('work:active');

      const missing = { ...behind, boardStatus: undefined };
      const missingPlan = await planReconcile(input({ artifacts: quiet, cards: [missing], pulls: [], locale, rulesFor: () => rules }));
      const missingAction = missingPlan.actions.find((item) => item.kind === 'board.status');
      expect(formatNotice(missingAction!.summary, locale)).toContain('work:active');

      const aheadLabels = ['task', rules.labels.Backlog];
      const ahead = card(10, { labels: aheadLabels, boardStatus: 'In Progress', placement: placeIssue({ state: 'open', labels: aheadLabels }, rules) });
      const review = await planReconcile(input({ artifacts: quiet, cards: [ahead], pulls: [], locale, rulesFor: () => rules }));
      expect(review.reports.find((item) => item.kind === 'board-status-differs')?.message).toContain(rules.labels.Backlog);
    }
  });

  it('plans one Project addition for two tasks sharing an Issue and reports the association', async () => {
    const shared = loadWorkspace([{ path: 'TASK-010.md', text: task('TASK-010', `issue: ${url(10)}\n`) }, { path: 'TASK-011.md', text: task('TASK-011', `issue: ${url(10)}\n`) }]).artifacts;
    const plan = await planReconcile(input({ artifacts: shared, cards: [], pulls: [] }));
    expect(plan.actions.filter((a) => a.kind === 'project.add')).toHaveLength(1);
    expect(plan.reports.map((r) => r.kind)).toContain('shared-issue');
    const unknown = await planReconcile(input({ artifacts: shared, cards: [], pulls: [], projectMembershipComplete: false }));
    expect(unknown.actions).toEqual([]);
    expect(unknown.reports.map((r) => r.kind)).toContain('issue-project-unknown');
  });

  it('rechecks the task link and Project membership before adding and verifies the result', async () => {
    const rules = defaultProcess().columns;
    let present = false;
    let membershipUnknown = false;
    let additions = 0;
    let taskLink = url(10);
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (request.query.includes('items(first:100')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Board', items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: membershipUnknown ? [{ content: null }] : present ? [{ id: 'ITEM', fieldValueByName: null, content: { __typename: 'Issue', number: 10, title: 'Card', url: url(10), state: 'OPEN', repository: { nameWithOwner: 'me/Weaver' }, labels: { pageInfo: { hasNextPage: false }, nodes: [] }, assignees: { pageInfo: { hasNextPage: false }, nodes: [] } } }] : [] } } } } }) };
      if (request.query.includes('resource(url')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { id: 'P' } }, resource: { id: 'I' } } }) };
      additions += 1; present = true;
      return { ok: true, status: 200, json: async () => ({ data: { addProjectV2ItemById: { item: { id: 'ITEM' } } } }) };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, freshTaskIssue: async () => taskLink, fetch }));
    const action = plan.actions.find((a) => a.kind === 'project.add')!;
    taskLink = url(99);
    await expect(action.run()).rejects.toThrow();
    expect(additions).toBe(0);
    taskLink = url(10); membershipUnknown = true;
    await expect(action.run()).rejects.toThrow();
    expect(additions).toBe(0);
    membershipUnknown = false;
    await action.run();
    expect(additions).toBe(1);
    await action.run();
    expect(additions).toBe(1);
  });

  it('reports an uncertain result when Project addition changes Issue state through automation', async () => {
    const rules = defaultProcess().columns;
    let present = false;
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (request.query.includes('items(first:100')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Board', items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: present ? [{ id: 'ITEM', fieldValueByName: null, content: { __typename: 'Issue', number: 10, title: 'Card', url: url(10), state: 'CLOSED', repository: { nameWithOwner: 'me/Weaver' }, labels: { pageInfo: { hasNextPage: false }, nodes: [] }, assignees: { pageInfo: { hasNextPage: false }, nodes: [] } } }] : [] } } } } }) };
      if (request.query.includes('resource(url')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { id: 'P' } }, resource: { id: 'I' } } }) };
      present = true;
      return { ok: true, status: 200, json: async () => ({ data: { addProjectV2ItemById: { item: { id: 'ITEM' } } } }) };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const fetchFn = (async () => ({ ok: true, status: 200, json: async () => ({ number: 10, title: 'Card', html_url: url(10), state: present ? 'closed' : 'open', labels: [], assignees: [] }) })) as unknown as FetchFn;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, freshTaskIssue: async () => url(10), fetch, fetchFn }));
    await expect(plan.actions.find((a) => a.kind === 'project.add')!.run()).rejects.toThrow();
    expect(present).toBe(true);
  });

  it('does not propose adding an Issue that could not be read', async () => {
    const unreadable = rest([], 403);
    const plan = await planReconcile(input({ artifacts, cards: [], pulls: [], fetchFn: unreadable.fetchFn }));
    expect(plan.actions.filter((a) => a.kind === 'project.add')).toEqual([]);
    expect(plan.reports.map((r) => r.kind)).toContain('issue-unavailable');
  });

  it('does not offer a Project addition when the response names a different Issue', async () => {
    const fetchFn = (async () => ({ ok: true, status: 200, json: async () => ({ number: 10, title: 'Issue', html_url: 'https://github.com/other/repo/issues/10', state: 'open', labels: [], assignees: [] }) })) as unknown as FetchFn;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [], pulls: [], fetchFn }));
    expect(plan.actions.filter((action) => action.kind === 'project.add')).toEqual([]);
    expect(plan.reports.map((report) => report.kind)).toContain('issue-unavailable');
  });

  it('proposes setting a confirmed missing board Status and refuses an unreadable process', async () => {
    const rules = defaultProcess().columns;
    const missing = card(10, { boardStatusRead: true });
    const plan = await planReconcile(input({ artifacts: quiet, cards: [missing], pulls: [], rulesFor: () => rules, statusOptions: ['Todo', 'In Progress', 'Done'] }));
    expect(plan.actions.map((a) => a.kind)).toContain('board.status');
    const unavailable = await planReconcile(input({ artifacts: quiet, cards: [missing], pulls: [], rulesFor: () => undefined, unavailableRepositories: ['me/Weaver'] }));
    expect(unavailable.actions).toEqual([]);
    expect(unavailable.reports.map((r) => r.kind)).toContain('process-unavailable');
  });

  it('reports missing and conflicting Project status on closed Issues without proposing a status write', async () => {
    const rules = defaultProcess().columns;
    for (const boardStatus of [undefined, 'Todo']) {
      const closed = card(10, { state: 'closed', labels: ['status:review'], boardStatusRead: true, boardStatus });
      const plan = await planReconcile(input({ artifacts: quiet, cards: [closed], pulls: [], rulesFor: () => rules }));
      expect(plan.actions.some((action) => action.kind === 'board.status')).toBe(false);
      const report = plan.reports.find((item) => item.kind === (boardStatus ? 'board-status-differs' : 'board-status-missing'));
      expect(report?.message).toContain('is closed');
    }
  });

  it('uses an explicit projection to compare known options and refuses unknown ordering', async () => {
    const rules = parseProcess('process.yaml', 'columns:\n  projection:\n    Backlog: Backlog\n    In progress: Working\n').process.columns;
    const behind = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Backlog' })], pulls: [], rulesFor: () => rules, statusOptions: ['Backlog', 'Working'] }));
    expect(behind.actions.map((a) => a.kind)).toContain('board.status');
    const unknown = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo' })], pulls: [], rulesFor: () => rules, statusOptions: ['Backlog', 'Todo', 'Working'] }));
    expect(unknown.actions).toEqual([]);
    expect(unknown.reports.map((r) => r.kind)).toContain('board-status-differs');
    const absentOption = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Backlog' })], pulls: [], rulesFor: () => rules, statusOptions: ['Backlog'] }));
    expect(absentOption.actions).toEqual([]);
  });

  it('does not offer a status write when Project options were not read', async () => {
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo' })], pulls: [], statusOptions: undefined }));
    expect(plan.actions.some((action) => action.kind === 'board.status')).toBe(false);
    expect(plan.reports.find((report) => report.kind === 'board-status-differs')?.message).toContain('could not be read');
    const korean = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo' })], pulls: [], statusOptions: undefined, locale: 'ko' }));
    expect(korean.reports.find((report) => report.kind === 'board-status-differs')?.message).toContain('읽지 못해');
    const missing = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo' })], pulls: [], statusOptions: ['Todo'] }));
    expect(missing.actions.some((action) => action.kind === 'board.status')).toBe(false);
    expect(missing.reports.find((report) => report.kind === 'board-status-differs')?.message).toContain('no Status option named In Progress');
    const missingKorean = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo' })], pulls: [], statusOptions: ['Todo'], locale: 'ko' }));
    expect(missingKorean.reports.find((report) => report.kind === 'board-status-differs')?.message).toContain('In Progress라는 Status 선택지가 없습니다');
  });

  it('binds approval to the selected Project and observed Issue facts', async () => {
    const rules = defaultProcess().columns;
    const base = { artifacts: quiet, pulls: [], rulesFor: () => rules, statusOptions: ['Todo', 'In Progress', 'Done'] };
    const first = await planReconcile(input({ ...base, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'one' })] }));
    const changed = await planReconcile(input({ ...base, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'two' })] }));
    expect(actionId(first.actions[0])).not.toBe(actionId(changed.actions[0]));
    const other = await planReconcile(input({ ...base, project: { owner: 'other', number: 1 }, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'one' })] }));
    expect(actionId(first.actions[0])).not.toBe(actionId(other.actions[0]));
  });

  it('binds status and Project-add approval to the repository scope', async () => {
    const rules = defaultProcess().columns;
    const base = { artifacts: quiet, pulls: [], rulesFor: () => rules, statusOptions: ['Todo', 'In Progress', 'Done'] };
    const status = await planReconcile(input({ ...base, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'ITEM' })] }));
    const widerStatus = await planReconcile(input({ ...base, repositories: ['me/Weaver', 'me/Other'], cards: [card(10, { boardStatus: 'Todo', projectItemId: 'ITEM' })] }));
    expect(actionId(status.actions[0])).not.toBe(actionId(widerStatus.actions[0]));
    const add = await planReconcile(input({ ...base, cards: [] }));
    const widerAdd = await planReconcile(input({ ...base, repositories: ['me/Weaver', 'me/Other'], cards: [] }));
    expect(actionId(add.actions.find((a) => a.kind === 'project.add')!)).not.toBe(actionId(widerAdd.actions.find((a) => a.kind === 'project.add')!));
  });

  it('updates only the selected Project after a fresh read, then verifies it', async () => {
    const rules = defaultProcess().columns;
    let boardStatus = 'Todo';
    const calls: { query: string; variables: Record<string, unknown> }[] = [];
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body); calls.push(request);
      let body: unknown;
      if (request.query.includes('items(first:100')) {
        body = { data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: [{ name: 'Todo' }, { name: 'In Progress' }] }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'selected-item', fieldValueByName: { name: boardStatus }, content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: '[TASK-010] Card', url: url(10), state: 'OPEN', labels: { nodes: [{ name: 'task' }, { name: 'status:in-progress' }], pageInfo: { hasNextPage: false } }, assignees: { pageInfo: { hasNextPage: false }, nodes: [] } } }] } } } } };
      } else if (request.query.includes('field(name:$f)')) {
        body = { data: { repositoryOwner: { projectV2: { id: 'selected-project', field: { id: 'status', options: [{ id: 'progress', name: 'In Progress' }] } } } } };
      } else {
        boardStatus = 'In Progress'; body = { data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: 'selected-item' } } } };
      }
      return { ok: true, status: 200, json: async () => body };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'selected-item' })], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, fetch }));
    const action = plan.actions.find((a) => a.kind === 'board.status');
    expect(action).toBeDefined();
    await action!.run();
    expect(calls.find((call) => call.query.includes('updateProjectV2ItemFieldValue'))?.variables).toMatchObject({ p: 'selected-project', i: 'selected-item', o: 'progress' });
    expect(calls.filter((call) => call.query.includes('items(first:100'))).toHaveLength(2);
  });

  it('refuses to update a replacement Project item after approval', async () => {
    const rules = defaultProcess().columns;
    let writes = 0;
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (request.query.includes('items(first:100')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: [{ name: 'Todo' }, { name: 'In Progress' }] }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'new-item', fieldValueByName: { name: 'Todo' }, content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: '[TASK-010] Card', url: url(10), state: 'OPEN', labels: { nodes: [{ name: 'task' }, { name: 'status:in-progress' }], pageInfo: { hasNextPage: false } }, assignees: { pageInfo: { hasNextPage: false }, nodes: [] } } }] } } } } }) };
      writes += 1; throw new Error('unexpected write');
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'old-item' })], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, fetch }));
    await expect(plan.actions.find((a) => a.kind === 'board.status')!.run()).rejects.toThrow();
    expect(writes).toBe(0);
  });

  it('refuses a missing Status repair when the fresh item Status field is unread', async () => {
    const rules = defaultProcess().columns;
    let writes = 0;
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (request.query.includes('items(first:100')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: [{ name: 'Todo' }, { name: 'In Progress' }] }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'selected-item', content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: '[TASK-010] Card', url: url(10), state: 'OPEN', labels: { nodes: [{ name: 'task' }, { name: 'status:in-progress' }], pageInfo: { hasNextPage: false } }, assignees: { pageInfo: { hasNextPage: false }, nodes: [] } } }] } } } } }) };
      writes += 1; throw new Error('unexpected write');
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatusRead: true, projectItemId: 'selected-item' })], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, fetch }));
    await expect(plan.actions.find((a) => a.kind === 'board.status')!.run()).rejects.toThrow();
    expect(writes).toBe(0);
  });

  it('reports an uncertain result when the post-write Project read fails', async () => {
    const rules = defaultProcess().columns;
    let projectReads = 0;
    let mutations = 0;
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (request.query.includes('items(first:100')) {
        projectReads += 1;
        if (projectReads > 1) throw new Error('network failure');
        return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: [{ name: 'Todo' }, { name: 'In Progress' }] }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'selected-item', fieldValueByName: { name: 'Todo' }, content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: '[TASK-010] Card', url: url(10), state: 'OPEN', labels: { nodes: [{ name: 'task' }, { name: 'status:in-progress' }], pageInfo: { hasNextPage: false } }, assignees: { pageInfo: { hasNextPage: false }, nodes: [] } } }] } } } } }) };
      }
      if (request.query.includes('field(name:$f)')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { id: 'selected-project', field: { id: 'status', options: [{ id: 'progress', name: 'In Progress' }] } } } } }) };
      mutations += 1;
      return { ok: true, status: 200, json: async () => ({ data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: 'selected-item' } } } }) };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'selected-item' })], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, fetch }));
    await expect(plan.actions.find((a) => a.kind === 'board.status')!.run()).rejects.toThrow();
    expect(mutations).toBe(1);
  });

  it('does not report success when an external automation changes the Issue after the Project write', async () => {
    const rules = defaultProcess().columns;
    let wrote = false;
    const fetch = (async (_url: string, init: { body: string }) => {
      const request = JSON.parse(init.body);
      if (request.query.includes('items(first:100')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { title: 'Selected', field: { options: [{ name: 'Todo' }, { name: 'In Progress' }] }, items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: 'selected-item', fieldValueByName: { name: wrote ? 'In Progress' : 'Todo' }, content: { __typename: 'Issue', repository: { nameWithOwner: 'me/Weaver' }, number: 10, title: '[TASK-010] Card', url: url(10), state: wrote ? 'CLOSED' : 'OPEN', labels: { nodes: [{ name: 'task' }, { name: 'status:in-progress' }], pageInfo: { hasNextPage: false } }, assignees: { pageInfo: { hasNextPage: false }, nodes: [] } } }] } } } } }) };
      if (request.query.includes('field(name:$f)')) return { ok: true, status: 200, json: async () => ({ data: { repositoryOwner: { projectV2: { id: 'selected-project', field: { id: 'status', options: [{ id: 'progress', name: 'In Progress' }] } } } } }) };
      wrote = true;
      return { ok: true, status: 200, json: async () => ({ data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: 'selected-item' } } } }) };
    }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'selected-item' })], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, fetch }));
    await expect(plan.actions.find((a) => a.kind === 'board.status')!.run()).rejects.toThrow();
    expect(wrote).toBe(true);
  });

  it('refuses status and card additions when the selected Project configuration changes', async () => {
    const rules = defaultProcess().columns;
    let requests = 0;
    const fetch = (async () => { requests += 1; throw new Error('unexpected request'); }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const status = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo', projectItemId: 'ITEM' })], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, freshSetupMatches: async () => false, fetch }));
    await expect(status.actions.find((a) => a.kind === 'board.status')!.run()).rejects.toThrow();
    const addition = await planReconcile(input({ artifacts: quiet, cards: [], pulls: [], rulesFor: () => rules, freshRulesFor: async () => rules, freshTaskIssue: async () => url(10), freshSetupMatches: async () => false, fetch }));
    await expect(addition.actions.find((a) => a.kind === 'project.add')!.run()).rejects.toThrow();
    expect(requests).toBe(0);
  });

  it('refuses a stale or unreadable process before writing a Project Status', async () => {
    const rules = defaultProcess().columns;
    let requests = 0;
    const fetch = (async () => { requests += 1; throw new Error('unexpected write'); }) as unknown as NonNullable<ReconcileInput['fetch']>;
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'Todo' })], pulls: [], rulesFor: () => rules, freshRulesFor: async () => undefined, fetch }));
    await expect(plan.actions.find((a) => a.kind === 'board.status')!.run()).rejects.toThrow();
    expect(requests).toBe(0);
  });

  it('is quiet when files, Issues, and the Project agree', async () => {
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'In Progress' })], pulls: [pull({ closes: [10] })] }));
    expect(plan.actions).toEqual([]);
    expect(plan.reports).toEqual([]);
  });

  it('lists stale cards as a report for a person, with no action', async () => {
    const plan = await planReconcile(input({ artifacts: quiet, cards: [card(10, { boardStatus: 'In Progress', updatedAt: '2026-09-01T00:00:00Z' })], pulls: [pull({ closes: [10] })] }));
    expect(plan.reports.filter((r) => r.kind === 'stale.idle')).toHaveLength(1);
    expect(plan.actions).toEqual([]);
  });

  it('gives the same approval ids in English and Korean', async () => {
    const en = await planReconcile(input());
    const ko = await planReconcile(input({ locale: 'ko' }));
    expect(en.actions.map(actionId)).toEqual(ko.actions.map(actionId));
  });

  it('runs each planned action only through the confirmation path, with the steward attribution on comments', async () => {
    const github = rest();
    const plan = await planReconcile(input({ fetchFn: github.fetchFn }));
    const comment = plan.actions.find((a) => a.kind === 'issue.comment');
    if (!comment) throw new Error('no comment action');
    const log: unknown[] = [];
    const ctx: ExecuteContext = {
      locale: 'en',
      approved: new Set([actionId(comment)]),
      interactive: false,
      ask: async () => false,
      log: { append: async (entry) => void log.push(entry) },
      actor: 'steward',
      onBehalfOf: 'me',
      now: () => new Date('2026-11-01T00:00:00Z'),
      note: () => undefined,
    };
    const results = await executeActions(plan.actions, ctx);
    expect(results.filter((r) => r.outcome === 'done').map((r) => r.kind)).toEqual(['issue.comment']);
    const posted = github.calls.find((c) => c.method === 'POST');
    expect((posted?.body as { body: string }).body).toContain('Made by the Weaver steward on behalf of @me.');
    expect((posted?.body as { body: string }).body).toContain('<!-- weaver:pull-50 -->');
    expect(log).toHaveLength(1);
  });
});

describe('planReconcile: the task contract (DEC-016)', () => {
  const contractFor = (section: string) => {
    const task = parseProcess('process.yaml', `task:\n${section}`).process.task as TaskContract;
    return () => task;
  };
  const owner = '  fields:\n    owner:\n      label: "owner:{value}"\n    level:\n      project-field: Level\n';
  const withOwner = loadWorkspace([
    { path: 'req.md', text: files['req.md'] },
    { path: 'TASK-010.md', text: task('TASK-010', `issue: ${url(10)}\nowner: alpha\nlevel: high\n`) },
  ], { declaredTaskFields: () => ['owner', 'level'] }).artifacts;
  const base = { artifacts: withOwner, pulls: [] as MergedPull[] };

  it('only reports a field that differs from its label or Project field; nothing is changed', async () => {
    const cards = [card(10, { boardStatus: 'In Progress', labels: ['task', 'status:in-progress', 'owner:beta'], fields: { Level: 'low' } })];
    const plan = await planReconcile(input({ ...base, cards, contractFor: contractFor(owner) }));
    expect(plan.actions).toEqual([]);
    expect(plan.reports.map((r) => `${r.tier}:${r.kind}:${r.subject}`)).toEqual(['report:task-field-differs:TASK-010', 'report:task-field-differs:TASK-010']);
    expect(plan.reports[0].message).toContain('"owner"');
    expect(plan.reports[0].path).toBe('TASK-010.md');
  });

  it('is quiet when the card agrees with the file, and without a contract', async () => {
    const agree = [card(10, { boardStatus: 'In Progress', labels: ['task', 'status:in-progress', 'owner:alpha'], fields: { Level: 'high' } })];
    expect((await planReconcile(input({ ...base, cards: agree, contractFor: contractFor(owner) }))).reports).toEqual([]);
    const differs = [card(10, { boardStatus: 'In Progress', labels: ['task', 'status:in-progress', 'owner:beta'] })];
    expect((await planReconcile(input({ ...base, cards: differs }))).reports).toEqual([]);
  });

  it('does not ask for a file for a card when the process lets a card be an Issue only', async () => {
    const lone = [card(10, { boardStatus: 'In Progress', labels: ['task', 'status:in-progress', 'owner:alpha'], fields: { Level: 'high' } }), card(99, { boardStatus: 'In Progress' })];
    const asks = await planReconcile(input({ ...base, cards: lone, contractFor: contractFor(`  require-file: true\n${owner}`) }));
    expect(asks.reports.some((r) => r.kind === 'card-without-file')).toBe(true);
    const light = await planReconcile(input({ ...base, cards: lone, contractFor: contractFor(`  require-file: false\n${owner}`) }));
    expect(light.reports.some((r) => r.kind === 'card-without-file')).toBe(false);
    expect(light.actions.some((a) => a.kind.includes('draft') || a.kind.includes('pull'))).toBe(false);
  });
});
