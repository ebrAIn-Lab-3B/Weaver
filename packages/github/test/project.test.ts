import { describe, expect, it } from 'vitest';
import { formatNotice } from '@ebrain-lab/weaver-markdown';
import { readProject, type Fetch } from '../src';

const issue = (repository: string, number: number, extra: Record<string, unknown> = {}) => ({
  fieldValueByName: { name: 'Todo' },
  content: {
    __typename: 'Issue',
    number,
    title: `Issue ${number}`,
    url: `https://github.com/${repository}/issues/${number}`,
    state: 'OPEN',
    repository: { nameWithOwner: repository },
    labels: { pageInfo: { hasNextPage: false }, nodes: [{ name: 'status:backlog' }] },
    assignees: { pageInfo: { hasNextPage: false }, nodes: [] },
    ...extra,
  },
});

const page = (nodes: unknown[], next: string | null) => ({
  data: {
    repositoryOwner: {
      projectV2: { title: 'Board', items: { pageInfo: { hasNextPage: next !== null, endCursor: next }, nodes } },
    },
  },
});

/** Answers with the given pages in order and remembers what was asked. */
function fake(...replies: { status?: number; body: unknown }[]) {
  const asked: { variables: { c: string | null } }[] = [];
  const fetchImpl: Fetch = async (_url, init) => {
    asked.push(JSON.parse(init.body));
    const reply = replies[asked.length - 1];
    return { ok: (reply.status ?? 200) < 400, status: reply.status ?? 200, json: async () => reply.body };
  };
  return { fetchImpl, asked };
}

const project = { owner: 'me', number: 1 };

describe('readProject', () => {
  it('rejects missing, incomplete, or paginated assignees instead of reporting an empty list', async () => {
    for (const assignees of [undefined, { nodes: [] }, { pageInfo: { hasNextPage: true }, nodes: [{ login: 'me' }] }]) {
      const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { assignees })], null) });
      expect(await readProject('t', project, undefined, fetchImpl)).toMatchObject({ ok: false, error: { code: 'project.pagination-incomplete' } });
    }
  });

  it('reports malformed Project pages and labels without throwing or treating them as complete', async () => {
    for (const body of [null, { errors: [null] }, page([null], null), page([issue('me/Weaver', 1, { assignees: { pageInfo: { hasNextPage: false }, nodes: [null] } })], null)]) {
      const { fetchImpl } = fake({ body });
      const result = await readProject('t', project, undefined, fetchImpl);
      expect(result.ok).toBe(false);
    }
    for (const labels of [{ pageInfo: { hasNextPage: false }, nodes: [null] }, { pageInfo: { hasNextPage: false }, nodes: [{}] }]) {
      const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { labels })], null) });
      expect(await readProject('t', project, undefined, fetchImpl)).toMatchObject({ ok: false, error: { code: 'project.labels-incomplete' } });
    }
    const invalidTitle = fake({ body: page([issue('me/Weaver', 1, { title: null })], null) });
    expect(await readProject('t', project, undefined, invalidTitle.fetchImpl)).toMatchObject({ ok: true, read: { membershipComplete: false, cards: [] } });
    const unknownContent = fake({ body: page([{ content: { __typename: 'Unexpected' } }], null) });
    expect(await readProject('t', project, undefined, unknownContent.fetchImpl)).toMatchObject({ ok: true, read: { membershipComplete: false, cards: [] } });
  });

  it('marks malformed PR connections incomplete without throwing during a Project read', async () => {
    const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { closedByPullRequestsReferences: { totalCount: 1, nodes: null }, timelineItems: { totalCount: 0, nodes: null } })], null) });
    const result = await readProject('t', project, undefined, fetchImpl);
    expect(result.ok && result.read.cards[0].pullsIncomplete).toBe(true);
  });

  it('marks Project membership incomplete when a card URL disagrees with its Issue identity', async () => {
    for (const url of ['https://github.com/other/repo/issues/1', 'https://github.com/me/Weaver/issues/2', 'https://github.com/me/Weaver/pull/1']) {
      const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { url })], null) });
      expect(await readProject('t', project, undefined, fetchImpl)).toMatchObject({ ok: true, read: { membershipComplete: false, cards: [], skipped: 1 } });
    }
    const valid = fake({ body: page([issue('me/Weaver', 1, { url: 'https://github.com/ME/weaver/issues/1/' })], null) });
    expect(await readProject('t', project, undefined, valid.fetchImpl)).toMatchObject({ ok: true, read: { membershipComplete: true, cards: [{ number: 1 }] } });
  });
  it('reads the Issues of every repository when no list is given', async () => {
    const { fetchImpl } = fake({ body: page([issue('me/a', 1), issue('other/b', 2)], null) });
    const result = await readProject('t', project, undefined, fetchImpl);
    expect(result.ok && result.read.cards.map((c) => c.repository)).toEqual(['me/a', 'other/b']);
    expect(result.ok && result.read.skipped).toBe(0);
  });

  it('turns Issues of registered repositories into cards', async () => {
    const { fetchImpl } = fake({
      body: page(
        [
          issue('me/Weaver', 61, {
            title: '[TASK-029] Verify access',
            state: 'CLOSED',
            labels: { pageInfo: { hasNextPage: false }, nodes: [{ name: 'task' }, { name: 'status:verified' }] },
            assignees: { pageInfo: { hasNextPage: false }, nodes: [{ login: 'me' }] },
          }),
        ],
        null,
      ),
    });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    expect(result.ok && result.read.title).toBe('Board');
    const card = result.ok ? result.read.cards[0] : undefined;
    expect(card).toMatchObject({
      repository: 'me/Weaver',
      number: 61,
      state: 'closed',
      boardStatus: 'Todo',
      taskId: 'TASK-029',
      assignees: ['me'],
      placement: { column: 'Verified', gaps: [] },
    });
  });

  it('marks membership unknown for inaccessible or incomplete Project item identities', async () => {
    const { fetchImpl } = fake({ body: page([{ content: null }, { fieldValueByName: null, content: { __typename: 'Issue', number: 1 } }], null) });
    const result = await readProject('t', project, undefined, fetchImpl);
    expect(result.ok && result.read.membershipComplete).toBe(false);
  });

  it('does not infer that an Issue is open when its state is missing', async () => {
    const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { state: null })], null) });
    const result = await readProject('t', project, undefined, fetchImpl);
    expect(result.ok && result.read.membershipComplete).toBe(false);
    expect(result.ok && result.read.cards).toEqual([]);
  });

  it('distinguishes a null Status from a missing or malformed item field', async () => {
    const base = issue('me/Weaver', 1);
    const { fieldValueByName: _value, ...missing } = base;
    const body = page([missing, { ...base, fieldValueByName: {} }, { ...base, fieldValueByName: null }, base], null);
    Object.assign(body.data.repositoryOwner.projectV2, { field: { options: [{ name: 'Todo' }] } });
    const result = await readProject('t', project, undefined, fake({ body }).fetchImpl);
    expect(result.ok && result.read.cards.map((card) => card.boardStatusRead)).toEqual([false, false, true, true]);
    expect(result.ok && result.read.cards.map((card) => card.boardStatus)).toEqual([undefined, undefined, undefined, 'Todo']);
  });

  it('fails closed when the Issue label connection is truncated', async () => {
    const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { labels: { nodes: [], pageInfo: { hasNextPage: true } } })], null) });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    expect(result).toMatchObject({ ok: false, error: { code: 'project.labels-incomplete' } });
  });

  it('refuses Project and label connections with missing page metadata', async () => {
    const missingLabels = fake({ body: page([issue('me/Weaver', 1, { labels: { nodes: [] } })], null) });
    expect(await readProject('t', project, undefined, missingLabels.fetchImpl)).toMatchObject({ ok: false, error: { code: 'project.labels-incomplete' } });
    const missingPage = page([], null);
    delete (missingPage.data.repositoryOwner.projectV2.items as { pageInfo?: unknown }).pageInfo;
    expect(await readProject('t', project, undefined, fake({ body: missingPage }).fetchImpl)).toMatchObject({ ok: false, error: { code: 'project.pagination-incomplete' } });
  });

  it('follows the cursor until the last page', async () => {
    const { fetchImpl, asked } = fake(
      { body: page([issue('me/Weaver', 1), issue('me/Weaver', 2)], 'cursor-1') },
      { body: page([issue('me/Weaver', 3)], null) },
    );
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    expect(result.ok && result.read.cards.map((c) => c.number)).toEqual([1, 2, 3]);
    expect(asked.map((a) => a.variables.c)).toEqual([null, 'cursor-1']);
  });

  it('refuses a Project read when the Status options change between pages', async () => {
    const first = page([issue('me/Weaver', 1)], 'cursor-1');
    const second = page([issue('me/Weaver', 2)], null);
    Object.assign(first.data.repositoryOwner.projectV2, { field: { options: [{ name: 'Todo' }] } });
    Object.assign(second.data.repositoryOwner.projectV2, { field: { options: [{ name: 'Backlog' }] } });
    const { fetchImpl } = fake({ body: first }, { body: second });
    expect(await readProject('t', project, undefined, fetchImpl)).toMatchObject({ ok: false, error: { code: 'project.changed-during-read' } });
  });

  it('refuses repeated or absent pagination cursors', async () => {
    const repeated = fake({ body: page([], 'same') }, { body: page([], 'same') });
    expect(await readProject('t', project, undefined, repeated.fetchImpl)).toMatchObject({ ok: false, error: { code: 'project.pagination-incomplete' } });
    const missing = page([], null);
    missing.data.repositoryOwner.projectV2.items.pageInfo.hasNextPage = true;
    expect(await readProject('t', project, undefined, fake({ body: missing }).fetchImpl)).toMatchObject({ ok: false, error: { code: 'project.pagination-incomplete' } });
  });

  it('keeps only registered repositories, ignoring case, and counts what it left out', async () => {
    const { fetchImpl } = fake({
      body: page(
        [
          issue('Me/WEAVER', 1),
          issue('me/other', 2),
          { fieldValueByName: null, content: { __typename: 'PullRequest' } },
          { fieldValueByName: null, content: null },
        ],
        null,
      ),
    });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    expect(result.ok && result.read.cards.map((c) => c.number)).toEqual([1]);
    expect(result.ok && result.read.skipped).toBe(3);
  });

  it('places cards with the label rules and shows gaps', async () => {
    const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { state: 'CLOSED' })], null) });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    const card = result.ok ? result.read.cards[0] : undefined;
    expect(card?.placement.column).toBe('Review');
    expect(card?.placement.gaps.map((g) => g.code)).toEqual(['gap.closed-without-verified']);
  });

  it('reads when the Issue last changed and how many pull requests refer to it', async () => {
    const { fetchImpl } = fake({
      body: page(
        [
          issue('me/Weaver', 1, {
            updatedAt: '2026-10-31T15:17:24Z',
            closedByPullRequestsReferences: { totalCount: 1 },
            timelineItems: { totalCount: 2 },
          }),
          issue('me/Weaver', 2),
        ],
        null,
      ),
    });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    const cards = result.ok ? result.read.cards : [];
    expect(cards[0]).toMatchObject({ updatedAt: '2026-10-31T15:17:24Z', pullCount: 3 });
    // An answer without those fields leaves them out rather than guessing zero.
    expect(cards[1] && 'updatedAt' in cards[1]).toBe(false);
    expect(cards[1] && 'pullCount' in cards[1]).toBe(false);
    expect(cards[0].pullsIncomplete).toBe(true);
    expect(cards[1].pullsIncomplete).toBe(true);
  });

  it('reads the pull requests themselves, open first, a pull request of both lists once, and nothing that is not a pull request (DEC-022)', async () => {
    const pull = (number: number, state: string) => ({ number, url: `https://github.com/me/Weaver/pull/${number}`, title: `PR ${number}`, state });
    const { fetchImpl } = fake({
      body: page(
        [
          issue('me/Weaver', 1, {
            closedByPullRequestsReferences: { totalCount: 2, nodes: [pull(5, 'MERGED'), pull(8, 'OPEN')] },
            timelineItems: {
              totalCount: 3,
              nodes: [{ source: pull(8, 'OPEN') }, { source: pull(9, 'CLOSED') }, { source: { number: 3, url: 'https://github.com/me/Weaver/issues/3', title: 'an Issue', state: 'OPEN' } }, { source: {} }, null],
            },
          }),
          issue('me/Weaver', 2, { closedByPullRequestsReferences: { totalCount: 0, nodes: [] }, timelineItems: { totalCount: 0, nodes: [] } }),
          issue('me/Weaver', 3),
        ],
        null,
      ),
    });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    const cards = result.ok ? result.read.cards : [];
    // Open first, then the ones that close the Issue, then the newest (TASK-114): #5 closes it, #9 only refers.
    expect(cards[0].pulls?.map((p) => `${p.number}:${p.state}`)).toEqual(['8:open', '5:merged', '9:closed']);
    expect(cards[0].pulls?.map((p) => p.closes === true)).toEqual([true, true, false]);
    expect(cards[0].pulls?.[0]).toMatchObject({ url: 'https://github.com/me/Weaver/pull/8', title: 'PR 8' });
    // No pull request, or an answer without the lists: no `pulls` at all, not an empty list.
    expect('pulls' in cards[1]).toBe(false);
    expect('pulls' in cards[2]).toBe(false);
    expect(cards[1].pullsIncomplete).toBeUndefined();
    expect(cards[2].pullsIncomplete).toBe(true);
  });

  it('distinguishes a complete larger reference list from one beyond the query limit', async () => {
    const events = Array.from({ length: 23 }, () => ({ source: {} }));
    const complete = issue('me/Weaver', 1, { closedByPullRequestsReferences: { totalCount: 0, nodes: [] }, timelineItems: { totalCount: 23, nodes: events } });
    const truncated = issue('me/Weaver', 2, { closedByPullRequestsReferences: { totalCount: 0, nodes: [] }, timelineItems: { totalCount: 101, nodes: Array.from({ length: 100 }, () => ({ source: {} })) } });
    const { fetchImpl } = fake({ body: page([complete, truncated], null) });
    const result = await readProject('t', project, undefined, fetchImpl);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.read.cards[0].pullsIncomplete).toBeUndefined();
    expect(result.read.cards[1].pullsIncomplete).toBe(true);
  });

  it('asks for the pull requests in the same query, and adds no request', async () => {
    const { fetchImpl, asked } = fake({ body: page([issue('me/Weaver', 1)], null) });
    await readProject('t', project, ['me/Weaver'], fetchImpl);
    expect(asked).toHaveLength(1);
    const query = (asked[0] as unknown as { query: string }).query;
    expect(query).toContain('closedByPullRequestsReferences(last:100');
    expect(query).toContain('timelineItems(last:100');
    expect(query).toContain('nodes{number url title state}');
    expect(query).toContain('CrossReferencedEvent');
  });

  it('keeps same-number PRs from different repositories distinct in Project cards', async () => {
    const close = { number: 5, url: 'https://github.com/me/Weaver/pull/5', title: 'Closes', state: 'MERGED' };
    const mention = { number: 5, url: 'https://github.com/other/repo/pull/5', title: 'Mentions', state: 'MERGED' };
    const { fetchImpl } = fake({ body: page([issue('me/Weaver', 1, { closedByPullRequestsReferences: { totalCount: 1, nodes: [close] }, timelineItems: { totalCount: 1, nodes: [{ source: mention }] } })], null) });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.read.cards[0].pulls).toEqual([
      expect.objectContaining({ url: close.url, closes: true }),
      expect.not.objectContaining({ url: close.url }),
    ]);
    expect(result.read.cards[0].pulls?.find((pull) => pull.url === mention.url)?.closes).toBeUndefined();
  });

  it('omits board status and task id when absent', async () => {
    const { fetchImpl } = fake({ body: page([{ ...issue('me/Weaver', 1), fieldValueByName: null }], null) });
    const result = await readProject('t', project, ['me/Weaver'], fetchImpl);
    const card = result.ok ? result.read.cards[0] : undefined;
    expect(card && 'boardStatus' in card).toBe(false);
    expect(card && 'taskId' in card).toBe(false);
  });

  it('sends the token and the project number', async () => {
    let seen: { headers: Record<string, string>; body: string } | undefined;
    const fetchImpl: Fetch = async (_url, init) => {
      seen = init;
      return { ok: true, status: 200, json: async () => page([], null) };
    };
    await readProject('secret', { owner: 'my-org', number: 7 }, ['my-org/app'], fetchImpl);
    expect(seen?.headers.Authorization).toBe('Bearer secret');
    expect(JSON.parse(seen?.body ?? '{}').variables).toMatchObject({ o: 'my-org', n: 7 });
  });

  describe('failures come back as notices', () => {
    const code = async (reply: { status?: number; body: unknown }) => {
      const result = await readProject('t', project, ['me/Weaver'], fake(reply).fetchImpl);
      return result.ok ? 'ok' : result.error.code;
    };
    it('401 means the sign-in was rejected', async () => {
      expect(await code({ status: 401, body: {} })).toBe('project.unauthorized');
    });
    it('a missing owner or project is not found', async () => {
      expect(await code({ body: { data: { repositoryOwner: null } } })).toBe('project.not-found');
      expect(
        await code({
          body: { data: { repositoryOwner: { projectV2: null } }, errors: [{ type: 'NOT_FOUND', message: 'x' }] },
        }),
      ).toBe('project.not-found');
    });
    it('a missing scope is named', async () => {
      expect(
        await code({ body: { errors: [{ type: 'INSUFFICIENT_SCOPES', message: 'needs read:project scope' }] } }),
      ).toBe('project.missing-scope');
    });
    it('rate limits and forbidden access are told apart', async () => {
      expect(await code({ body: { errors: [{ type: 'RATE_LIMITED', message: 'slow down' }] } })).toBe(
        'project.rate-limited',
      );
      expect(await code({ status: 403, body: {} })).toBe('project.forbidden');
    });
    it('a server error or a broken body is unreachable', async () => {
      expect(await code({ status: 502, body: {} })).toBe('project.unreachable');
      const broken: Fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new Error('bad json');
        },
      });
      const result = await readProject('t', project, ['me/Weaver'], broken);
      expect(!result.ok && result.error.code).toBe('project.unreachable');
    });
    it('a network failure does not throw', async () => {
      const down: Fetch = async () => {
        throw new Error('offline');
      };
      const result = await readProject('t', project, ['me/Weaver'], down);
      expect(!result.ok && result.error.code).toBe('project.unreachable');
    });
    it('stops when the Project is endless', async () => {
      let pageNumber = 0;
      const endless: Fetch = async () => ({ ok: true, status: 200, json: async () => page([], `cursor-${++pageNumber}`) });
      const result = await readProject('t', project, ['me/Weaver'], endless);
      expect(!result.ok && result.error.code).toBe('project.too-large');
    });
  });

  it('has a readable message in English and Korean for every failure', () => {
    const names = ['unreachable', 'unauthorized', 'missing-scope', 'forbidden', 'not-found', 'rate-limited', 'too-large'];
    for (const name of names) {
      for (const locale of ['en', 'ko'] as const) {
        const text = formatNotice({ code: `project.${name}` as never, args: { owner: 'me', number: 1, pages: 50 } }, locale);
        expect(text).not.toBe(`project.${name}`);
        expect(text).not.toMatch(/\{\w+\}/);
      }
    }
  });
});

describe('readProject: Project fields of a task contract (DEC-016)', () => {
  it('asks for nothing extra and puts no fields on the cards when none are named', async () => {
    let query = '';
    const fetchImpl: Fetch = async (_url, init) => {
      query = JSON.parse(init.body).query;
      return { ok: true, status: 200, json: async () => page([issue('me/a', 1)], null) };
    };
    const result = await readProject('t', project, undefined, fetchImpl);
    expect(query).not.toContain('f0:');
    expect(result.ok && result.read.cards[0]).not.toHaveProperty('fields');
  });

  it('reads the named fields, single select or text, and leaves out a field with no value', async () => {
    let query = '';
    const fetchImpl: Fetch = async (_url, init) => {
      query = JSON.parse(init.body).query;
      const nodes = [
        { ...issue('me/a', 1), f0: { name: 'high' }, f1: { text: 'waiting' }, f2: null },
        issue('me/a', 2),
      ];
      return { ok: true, status: 200, json: async () => page(nodes, null) };
    };
    const result = await readProject('t', project, undefined, fetchImpl, ['Level', 'Blocker "x"', 'Empty']);
    expect(query).toContain('f0:fieldValueByName(name:"Level")');
    expect(query).toContain('f1:fieldValueByName(name:"Blocker \\"x\\"")');
    const cards = result.ok ? result.read.cards : [];
    expect(cards[0].fields).toEqual({ Level: 'high', 'Blocker "x"': 'waiting' });
    expect(cards[0].fieldsRead).toEqual({ Level: true, 'Blocker "x"': true, Empty: true });
    expect(cards[1].fields).toEqual({});
    expect(cards[1].fieldsRead).toEqual({ Level: false, 'Blocker "x"': false, Empty: false });
  });
});
