import { describe, expect, it } from 'vitest';
import { defaultProcess, statusResolutionChoices } from '../src';

describe('status resolution choices', () => {
  const rules = defaultProcess().columns;
  const base = { rules, state: 'open' as const, labels: ['task'], boardStatus: 'Todo', boardStatusRead: true, workspaceComplete: true, projectMembershipComplete: true, projectItemKnown: true, statusOptions: ['Todo', 'In Progress', 'Done'] };
  it('only permits adding an absent label when the selected projection already agrees', () => {
    const choices = statusResolutionChoices(base);
    expect(choices.find((c) => c.column === 'Backlog')).toMatchObject({ label: rules.labels.Backlog, projectStatus: 'Todo', availability: 'label-only' });
    expect(choices.find((c) => c.column === 'In progress')).toMatchObject({ availability: 'manual', reason: 'decision' });
    expect(choices.find((c) => c.column === 'Verified')).toMatchObject({ availability: 'manual', reason: 'verification' });
  });
  it('keeps existing conflicting labels and closed Issues manual', () => {
    expect(statusResolutionChoices({ ...base, labels: ['status:backlog'] }).every((c) => c.availability !== 'label-only')).toBe(true);
    expect(statusResolutionChoices({ ...base, state: 'closed' }).every((c) => c.availability !== 'label-only')).toBe(true);
  });
  it('rejects missing options, ambiguous labels and unread status', () => {
    expect(statusResolutionChoices({ ...base, workspaceComplete: false }).every((c) => c.reason === 'incomplete')).toBe(true);
    expect(statusResolutionChoices({ ...base, projectMembershipComplete: false }).every((c) => c.reason === 'incomplete')).toBe(true);
    expect(statusResolutionChoices({ ...base, boardStatusRead: false }).every((c) => c.reason === 'unread')).toBe(true);
    const custom = { ...rules, labels: { ...rules.labels, Ready: rules.labels.Backlog } };
    expect(statusResolutionChoices({ ...base, rules: custom }).find((c) => c.column === 'Backlog')?.reason).toBe('mapping');
    expect(statusResolutionChoices({ ...base, statusOptions: ['Other'] }).find((c) => c.column === 'Backlog')?.reason).toBe('mapping');
  });
  it('allows a unique configured board choice only when the authoritative field is empty', () => {
    const boardRules = { ...rules, source: 'board-status' as const, board: { Queue: 'Backlog' as const, Working: 'In progress' as const } };
    const missing = statusResolutionChoices({ ...base, rules: boardRules, boardStatus: undefined, statusOptions: ['Queue', 'Working'] });
    expect(missing.find((c) => c.column === 'Backlog')).toMatchObject({ availability: 'board-only', projectStatus: 'Queue' });
    expect(statusResolutionChoices({ ...base, rules: boardRules, boardStatus: 'Working', statusOptions: ['Queue', 'Working'] }).every((c) => c.availability !== 'board-only')).toBe(true);
    expect(statusResolutionChoices({ ...base, rules: boardRules, state: 'closed', boardStatus: undefined, statusOptions: ['Queue', 'Working'] }).every((c) => c.availability !== 'board-only')).toBe(true);
  });

  it('does not guess or write board-source choices', () => {
    const boardRules = { ...rules, source: 'board-status' as const, board: { Queue: 'Backlog' as const, Waiting: 'Backlog' as const } };
    expect(statusResolutionChoices({ ...base, rules: boardRules, statusOptions: ['Queue', 'Waiting'] }).find((c) => c.column === 'Backlog')?.reason).toBe('mapping');
  });
});
