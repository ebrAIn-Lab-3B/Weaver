import { KANBAN_COLUMNS, PROJECT_STATUS_FOR_COLUMN, type ColumnRules, type KanbanColumn } from './kanban';

/** A configured choice is descriptive until a separate executor validates and approves it. */
export interface StatusChoice {
  column: KanbanColumn;
  label?: string;
  projectStatus?: string;
  issueState: 'open' | 'closed';
  availability: 'label-only' | 'board-only' | 'manual' | 'unavailable';
  reason: 'ready' | 'decision' | 'closed' | 'verification' | 'unread' | 'mapping' | 'status-conflict' | 'board-source' | 'incomplete';
}

/** Deterministic choices; never invent a board option or silently reverse a conflicting state. */
export function statusResolutionChoices(input: {
  rules: ColumnRules;
  state: 'open' | 'closed';
  labels: readonly string[];
  boardStatus?: string;
  boardStatusRead: boolean;
  statusOptions?: readonly string[];
  workspaceComplete: boolean;
  projectMembershipComplete: boolean;
  projectItemKnown: boolean;
}): StatusChoice[] {
  const { rules } = input;
  const configuredLabels = Object.values(rules.labels);
  const currentLabels = input.labels.filter((label) => configuredLabels.includes(label));
  return KANBAN_COLUMNS.map((column): StatusChoice => {
    const label = rules.source === 'labels' ? rules.labels[column] : undefined;
    const options = rules.source === 'labels'
      ? [rules.projection === undefined ? PROJECT_STATUS_FOR_COLUMN[column] : rules.projection[column]].filter((x): x is string => Boolean(x))
      : Object.keys(rules.board).filter((status) => rules.board[status] === column);
    const projectStatus = options.length === 1 ? options[0] : undefined;
    const base = { column, ...(label ? { label } : {}), ...(projectStatus ? { projectStatus } : {}), issueState: column === 'Verified' ? 'closed' as const : 'open' as const };
    if (!input.workspaceComplete || !input.projectMembershipComplete || !input.projectItemKnown) return { ...base, availability: 'unavailable', reason: 'incomplete' };
    if (!input.boardStatusRead || !input.statusOptions) return { ...base, availability: 'unavailable', reason: 'unread' };
    if (!projectStatus || input.statusOptions.filter((option) => option === projectStatus).length !== 1 || (label && configuredLabels.filter((x) => x === label).length !== 1)) return { ...base, availability: 'unavailable', reason: 'mapping' };
    if (input.state === 'closed') return { ...base, availability: 'manual', reason: 'closed' };
    if (column === 'Verified') return { ...base, availability: 'manual', reason: 'verification' };
    if (rules.source === 'board-status') return input.boardStatus === undefined ? { ...base, availability: 'board-only', reason: 'ready' } : { ...base, availability: 'manual', reason: 'board-source' };
    if (currentLabels.length) return { ...base, availability: 'manual', reason: 'status-conflict' };
    if (input.boardStatus !== projectStatus) return { ...base, availability: 'manual', reason: 'decision' };
    return { ...base, availability: 'label-only', reason: 'ready' };
  });
}
