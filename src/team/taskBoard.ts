/**
 * Regras do quadro de tarefas que não dependem da tela: ordem dos cartões,
 * situação do prazo e filtros. A ordem é sempre calculada (não existe posição
 * manual), então todos da equipe veem o quadro igual.
 */
import { normalizeSearch } from '../lib/format';
import { dueLabel as noteDueLabel, dueState as noteDueState } from '../utils/notes';
import { TASK_AREA_LABELS, type Task, type TaskArea, type TaskPriority, type TaskStatus } from './teamWorkApi';

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, normal: 1, low: 2 };

export type DueState = 'overdue' | 'today' | 'soon' | 'later';

/** Situação do prazo (as mesmas regras dos lembretes do mapa); concluídas e sem prazo não têm. */
export function dueState(task: Pick<Task, 'due_on' | 'status'>, today: string): DueState | null {
  if (!task.due_on || task.status === 'done') return null;
  const state = noteDueState({ dueDate: task.due_on, done: false }, today);
  return state === 'none' || state === 'done' ? null : state;
}

/** "Vence hoje", "Atrasada há 3 dias"… (mesmo texto dos lembretes do mapa). */
export function dueLabel(task: Pick<Task, 'due_on' | 'status'>, today: string): string | null {
  if (!task.due_on || task.status === 'done') return null;
  return noteDueLabel({ dueDate: task.due_on, done: false }, today);
}

/**
 * Abertas: prioridade, depois o prazo mais próximo (sem prazo por último), depois
 * a mais antiga. Concluídas: a concluída mais recentemente primeiro.
 */
export function compareTasks(a: Task, b: Task): number {
  if (a.status === 'done' && b.status === 'done') {
    return (b.done_at ?? '').localeCompare(a.done_at ?? '') || b.updated_at.localeCompare(a.updated_at);
  }
  const priority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (priority) return priority;
  if (a.due_on !== b.due_on) {
    if (!a.due_on) return 1;
    if (!b.due_on) return -1;
    return a.due_on.localeCompare(b.due_on);
  }
  return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
}

export function groupByStatus(tasks: Task[]): Record<TaskStatus, Task[]> {
  const groups: Record<TaskStatus, Task[]> = { todo: [], doing: [], done: [] };
  for (const task of tasks) groups[task.status]?.push(task);
  for (const list of Object.values(groups)) list.sort(compareTasks);
  return groups;
}

export type TaskFilter = {
  /** Só as tarefas de que esta conta é responsável. */
  mineOf: string | null;
  area: TaskArea | 'all';
  query: string;
};

export function filterTasks(tasks: Task[], filter: TaskFilter): Task[] {
  const q = normalizeSearch(filter.query);
  return tasks.filter((task) => {
    if (filter.mineOf && task.assignee_id !== filter.mineOf) return false;
    if (filter.area !== 'all' && task.area !== filter.area) return false;
    if (!q) return true;
    const haystack = `${task.title} ${task.details} ${task.assignee_name ?? ''} ${task.created_by_name ?? ''} ${TASK_AREA_LABELS[task.area] ?? ''}`;
    return normalizeSearch(haystack).includes(q);
  });
}

/** Contagens para o resumo do quadro. */
export function boardSummary(tasks: Task[], today: string, userId: string | null) {
  let open = 0;
  let overdue = 0;
  let mine = 0;
  for (const task of tasks) {
    if (task.status === 'done') continue;
    open += 1;
    if (dueState(task, today) === 'overdue') overdue += 1;
    if (userId && task.assignee_id === userId) mine += 1;
  }
  return { open, overdue, mine };
}

/**
 * Cópia guardada no aparelho: todas as abertas e as 60 concluídas mais recentes
 * (o quadro pode juntar centenas de concluídas ao longo da temporada).
 */
export function trimTasksForCache(tasks: Task[]): Task[] {
  const done = tasks
    .filter((task) => task.status === 'done')
    .sort(compareTasks)
    .slice(0, 60);
  return [...tasks.filter((task) => task.status !== 'done'), ...done];
}

/** Aplica a versão do servidor (cria ou substitui). */
export function upsertTask(tasks: Task[], task: Task): Task[] {
  const index = tasks.findIndex((item) => item.id === task.id);
  if (index < 0) return [...tasks, task];
  const next = tasks.slice();
  next[index] = task;
  return next;
}
