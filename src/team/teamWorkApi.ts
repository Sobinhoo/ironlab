/**
 * Trabalho em equipe no servidor: tarefas, diário de engenharia e progresso na
 * trilha de aprendizagem. As regras (equipe, papel, autoria) valem no banco;
 * aqui ficam só os tipos, os rótulos e as chamadas.
 */
import { rpc } from '../auth/authApi';

// ---------------------------------------------------------------- tarefas
export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'low' | 'normal' | 'high';
export type TaskArea = 'geral' | 'mecanica' | 'eletrica' | 'programacao' | 'estrategia' | 'divulgacao' | 'documentacao';

export type Task = {
  id: string;
  title: string;
  details: string;
  status: TaskStatus;
  priority: TaskPriority;
  area: TaskArea;
  assignee_id: string | null;
  assignee_name: string | null;
  due_on: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  updated_by_name: string | null;
  done_at: string | null;
};

export type TaskDraft = {
  id?: string;
  title: string;
  details: string;
  status: TaskStatus;
  priority: TaskPriority;
  area: TaskArea;
  assignee_id: string | null;
  due_on: string | null;
  /** Versão aberta para edição: o servidor recusa se outra pessoa alterou antes. */
  updated_at?: string;
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'A fazer',
  doing: 'Em andamento',
  done: 'Concluídas',
};

export const TASK_STATUS_ORDER: TaskStatus[] = ['todo', 'doing', 'done'];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Baixa',
  normal: 'Normal',
  high: 'Alta',
};

export const TASK_AREA_LABELS: Record<TaskArea, string> = {
  geral: 'Geral',
  mecanica: 'Mecânica',
  eletrica: 'Elétrica',
  programacao: 'Programação',
  estrategia: 'Estratégia',
  divulgacao: 'Divulgação',
  documentacao: 'Documentação',
};

export function listTasks(token: string): Promise<Task[]> {
  return rpc<Task[]>('iron_tasks_list', token);
}

export function saveTask(token: string, draft: TaskDraft): Promise<Task> {
  return rpc<Task>('iron_task_save', token, { p_task: draft });
}

export function moveTask(token: string, id: string, status: TaskStatus): Promise<Task> {
  return rpc<Task>('iron_task_move', token, { p_task: id, p_status: status });
}

export function deleteTask(token: string, id: string): Promise<void> {
  return rpc<void>('iron_task_delete', token, { p_task: id });
}

// ---------------------------------------------------------------- diário
export type JournalCategory = 'reuniao' | 'projeto' | 'construcao' | 'programacao' | 'testes' | 'competicao' | 'divulgacao' | 'outro';

export type JournalEntry = {
  id: string;
  entry_date: string;
  category: JournalCategory;
  title: string;
  goal: string;
  body: string;
  next_steps: string;
  minutes: number | null;
  participants: { id: string; name: string }[];
  author_id: string | null;
  author_name: string | null;
  created_at: string;
  updated_at: string;
  updated_by_name: string | null;
  reviewed_at: string | null;
  reviewed_by_name: string | null;
};

export type JournalDraft = {
  id?: string;
  entry_date: string;
  category: JournalCategory;
  title: string;
  goal: string;
  body: string;
  next_steps: string;
  minutes: number | null;
  participants: string[];
  updated_at?: string;
};

export const JOURNAL_CATEGORY_LABELS: Record<JournalCategory, string> = {
  reuniao: 'Reunião',
  projeto: 'Projeto',
  construcao: 'Construção',
  programacao: 'Programação',
  testes: 'Testes',
  competicao: 'Competição',
  divulgacao: 'Divulgação',
  outro: 'Outro',
};

export function listJournal(token: string): Promise<JournalEntry[]> {
  return rpc<JournalEntry[]>('iron_journal_list', token);
}

export function saveJournalEntry(token: string, draft: JournalDraft): Promise<JournalEntry> {
  return rpc<JournalEntry>('iron_journal_save', token, { p_entry: draft });
}

export function deleteJournalEntry(token: string, id: string): Promise<void> {
  return rpc<void>('iron_journal_delete', token, { p_entry: id });
}

export function reviewJournalEntry(token: string, id: string, reviewed: boolean): Promise<JournalEntry> {
  return rpc<JournalEntry>('iron_journal_review', token, { p_entry: id, p_reviewed: reviewed });
}

// ---------------------------------------------------------------- trilha
export type LessonProgress = {
  lesson_id: string;
  best_score: number;
  last_score: number;
  attempts: number;
  passed_at: string | null;
  updated_at: string;
};

export type MemberProgress = {
  id: string;
  display_name: string;
  role: 'tecnico' | 'estudante';
  active: boolean;
  progress: LessonProgress[];
};

/** Nota mínima para concluir uma lição. */
export const PASSING_SCORE = 70;

export function myLearning(token: string): Promise<LessonProgress[]> {
  return rpc<LessonProgress[]>('iron_learning_mine', token);
}

export function recordLesson(token: string, lessonId: string, score: number): Promise<LessonProgress[]> {
  return rpc<LessonProgress[]>('iron_learning_record', token, { p_lesson: lessonId, p_score: Math.round(score) });
}

export function teamLearning(token: string): Promise<MemberProgress[]> {
  return rpc<MemberProgress[]>('iron_learning_team', token);
}
