/**
 * Notas do mapa: lembretes flutuantes que a equipe prende perto das portas.
 * Cada nota é um nó do mapa (tipo "note"); por isso é salva com o projeto e
 * sincronizada com o robô da equipe sem mudanças no servidor.
 */
import type { Node } from '@xyflow/react';
import { createId } from '../lib/ids';
import type { RecordAuthor } from './projectStorage';
import type { XY } from './mapLayout';

export const NOTE_COLORS = ['yellow', 'green', 'blue', 'pink', 'orange'] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

export const NOTE_COLOR_LABEL: Record<NoteColor, string> = {
  yellow: 'Amarela',
  green: 'Verde',
  blue: 'Azul',
  pink: 'Rosa',
  orange: 'Laranja',
};

export const NOTE_MAX_LENGTH = 600;
export const NOTE_WIDTH = 210;

export type NoteData = {
  text: string;
  color: NoteColor;
  /** Componente ou hub a que a nota se refere. */
  targetId?: string;
  /** Data do lembrete (AAAA-MM-DD, horário local). */
  dueDate?: string;
  done?: boolean;
  author?: RecordAuthor;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: RecordAuthor;
};

export type NotePatch = Partial<Pick<NoteData, 'text' | 'color' | 'targetId' | 'dueDate' | 'done'>>;

export function isNoteNode(node: Node): boolean {
  return node.type === 'note';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Dados da nota com valores padrão (tolerante a dados antigos ou incompletos). */
export function noteData(node: Node): NoteData {
  const data = node.data as Partial<NoteData>;
  return {
    text: typeof data.text === 'string' ? data.text : '',
    color: NOTE_COLORS.includes(data.color as NoteColor) ? (data.color as NoteColor) : 'yellow',
    ...(typeof data.targetId === 'string' && data.targetId ? { targetId: data.targetId } : {}),
    ...(typeof data.dueDate === 'string' && DATE_RE.test(data.dueDate) ? { dueDate: data.dueDate } : {}),
    ...(data.done ? { done: true } : {}),
    ...(data.author ? { author: data.author } : {}),
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date(0).toISOString(),
    ...(data.updatedAt ? { updatedAt: data.updatedAt } : {}),
    ...(data.updatedBy ? { updatedBy: data.updatedBy } : {}),
  };
}

export function createNoteNode(
  position: XY,
  input: { text?: string; color?: NoteColor; targetId?: string; dueDate?: string },
  author?: RecordAuthor,
  now = new Date()
): Node {
  const data: NoteData = {
    text: (input.text ?? '').slice(0, NOTE_MAX_LENGTH),
    color: input.color ?? 'yellow',
    ...(input.targetId ? { targetId: input.targetId } : {}),
    ...(input.dueDate && DATE_RE.test(input.dueDate) ? { dueDate: input.dueDate } : {}),
    ...(author ? { author } : {}),
    createdAt: now.toISOString(),
  };
  return { id: createId('note'), type: 'note', position, data };
}

/** Aplica uma alteração; campos vazios removem o valor (o servidor guarda só o que existe). */
export function patchNote(data: NoteData, patch: NotePatch, by?: RecordAuthor, now = new Date()): NoteData {
  const next: NoteData = { ...data };
  if (patch.text !== undefined) next.text = patch.text.slice(0, NOTE_MAX_LENGTH);
  if (patch.color !== undefined && NOTE_COLORS.includes(patch.color)) next.color = patch.color;
  if (patch.targetId !== undefined) {
    if (patch.targetId) next.targetId = patch.targetId;
    else delete next.targetId;
  }
  if (patch.dueDate !== undefined) {
    if (patch.dueDate && DATE_RE.test(patch.dueDate)) next.dueDate = patch.dueDate;
    else delete next.dueDate;
  }
  if (patch.done !== undefined) {
    if (patch.done) next.done = true;
    else delete next.done;
  }
  next.updatedAt = now.toISOString();
  if (by) next.updatedBy = by;
  return next;
}

/** Data local no formato AAAA-MM-DD. */
export function todayKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Dias de `from` até `to` (datas AAAA-MM-DD); negativo se `to` é anterior. */
export function daysBetween(from: string, to: string): number {
  const parse = (value: string) => {
    const [y, m, d] = value.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((parse(to) - parse(from)) / 86_400_000);
}

export type DueState = 'none' | 'done' | 'overdue' | 'today' | 'soon' | 'later';

export function dueState(data: Pick<NoteData, 'dueDate' | 'done'>, today: string): DueState {
  if (data.done) return 'done';
  if (!data.dueDate) return 'none';
  const days = daysBetween(today, data.dueDate);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 3) return 'soon';
  return 'later';
}

export function formatDueDate(value: string): string {
  const [y, m, d] = value.split('-');
  return `${d}/${m}/${y}`;
}

/** "Vence hoje", "Atrasada há 2 dias", "Vence amanhã", "Vence em 12/12/2026". */
export function dueLabel(data: Pick<NoteData, 'dueDate' | 'done'>, today: string): string {
  if (!data.dueDate) return '';
  const days = daysBetween(today, data.dueDate);
  if (data.done) return `Concluída · ${formatDueDate(data.dueDate)}`;
  if (days < -1) return `Atrasada há ${-days} dias`;
  if (days === -1) return 'Atrasada desde ontem';
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  return `Vence em ${formatDueDate(data.dueDate)}`;
}

export type ReminderCounts = { open: number; overdue: number; today: number };

/** Lembretes em aberto: total, atrasados e para hoje. */
export function reminderCounts(nodes: Node[], today: string): ReminderCounts {
  const counts: ReminderCounts = { open: 0, overdue: 0, today: 0 };
  for (const node of nodes) {
    if (!isNoteNode(node)) continue;
    const state = dueState(noteData(node), today);
    if (state === 'done') continue;
    counts.open++;
    if (state === 'overdue') counts.overdue++;
    if (state === 'today') counts.today++;
  }
  return counts;
}

const DUE_ORDER: Record<DueState, number> = { overdue: 0, today: 1, soon: 2, later: 3, none: 4, done: 5 };

/** Lista de notas para a área Portas: atrasadas e de hoje primeiro. */
export function sortedNotes(nodes: Node[], today: string): { node: Node; data: NoteData; state: DueState }[] {
  return nodes
    .filter(isNoteNode)
    .map((node) => {
      const data = noteData(node);
      return { node, data, state: dueState(data, today) };
    })
    .sort(
      (a, b) =>
        DUE_ORDER[a.state] - DUE_ORDER[b.state] ||
        (a.data.dueDate ?? '9999').localeCompare(b.data.dueDate ?? '9999') ||
        b.data.createdAt.localeCompare(a.data.createdAt)
    );
}

/** Notas abertas por componente (para o selo no cartão do mapa). */
export function openNotesByTarget(nodes: Node[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (!isNoteNode(node)) continue;
    const data = noteData(node);
    if (!data.targetId || data.done) continue;
    counts.set(data.targetId, (counts.get(data.targetId) ?? 0) + 1);
  }
  return counts;
}

/** Posição de uma nova nota ao lado de um nó (à direita dos cartões, acima dos hubs). */
export function notePositionNear(node: Node | undefined, fallback: XY): XY {
  if (!node) return fallback;
  if (node.type === 'controlHub' || node.type === 'expansionHub') {
    return { x: node.position.x + 540, y: node.position.y - 40 };
  }
  return { x: node.position.x + 250, y: node.position.y - 20 };
}
