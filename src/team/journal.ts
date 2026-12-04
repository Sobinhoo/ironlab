/**
 * Diário de engenharia: ordem, agrupamento por mês, filtros e exportação.
 * As datas do diário são dias do calendário ("aaaa-mm-dd"), sem fuso horário.
 */
import { normalizeSearch } from '../lib/format';
import { toCSV } from '../reports/csv';
import { fromDateInput, type ReportPeriod } from '../reports/period';
import { JOURNAL_CATEGORY_LABELS, type JournalCategory, type JournalEntry } from './teamWorkApi';

/** Mais recente primeiro (pela data do registro e, no mesmo dia, pela criação). */
export function compareEntries(a: JournalEntry, b: JournalEntry): number {
  return b.entry_date.localeCompare(a.entry_date) || b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id);
}

/** "dezembro de 2026" a partir de "2026-12-04". */
export function monthLabel(entryDate: string): string {
  const [y, m] = entryDate.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

/** "qui., 4/12" — dia do registro para a lista. */
export function dayLabel(entryDate: string): { day: string; weekday: string } {
  const [y, m, d] = entryDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    day: String(d),
    weekday: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
  };
}

/** "04/12/2026" a partir de "2026-12-04". */
export function formatEntryDate(entryDate: string): string {
  const [y, m, d] = entryDate.split('-');
  return `${d}/${m}/${y}`;
}

/** 90 → "1 h 30 min"; 45 → "45 min"; 120 → "2 h". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const min = minutes % 60;
  if (!h) return `${min} min`;
  return min ? `${h} h ${min} min` : `${h} h`;
}

/** Soma das durações em horas, com uma casa ("12,5 h"). */
export function formatHours(minutes: number): string {
  const hours = minutes / 60;
  return `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`;
}

export type MonthGroup = { key: string; label: string; entries: JournalEntry[]; minutes: number };

export function groupByMonth(entries: JournalEntry[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();
  for (const entry of [...entries].sort(compareEntries)) {
    const key = entry.entry_date.slice(0, 7);
    let group = groups.get(key);
    if (!group) {
      group = { key, label: monthLabel(entry.entry_date), entries: [], minutes: 0 };
      groups.set(key, group);
    }
    group.entries.push(entry);
    group.minutes += entry.minutes ?? 0;
  }
  return [...groups.values()];
}

export type JournalFilter = {
  period: ReportPeriod | null;
  category: JournalCategory | 'all';
  query: string;
  /** Só os que ainda não foram revisados pelo técnico. */
  pendingReview: boolean;
};

export function entryInPeriod(entry: JournalEntry, period: ReportPeriod): boolean {
  const day = fromDateInput(entry.entry_date);
  return day !== null && day >= period.from && day < period.to;
}

export function filterJournal(entries: JournalEntry[], filter: JournalFilter): JournalEntry[] {
  const q = normalizeSearch(filter.query);
  return entries.filter((entry) => {
    if (filter.period && !entryInPeriod(entry, filter.period)) return false;
    if (filter.category !== 'all' && entry.category !== filter.category) return false;
    if (filter.pendingReview && entry.reviewed_at) return false;
    if (!q) return true;
    const haystack = [
      entry.title,
      entry.goal,
      entry.body,
      entry.next_steps,
      entry.author_name ?? '',
      JOURNAL_CATEGORY_LABELS[entry.category] ?? '',
      ...entry.participants.map((p) => p.name),
    ].join(' ');
    return normalizeSearch(haystack).includes(q);
  });
}

export function totalMinutes(entries: JournalEntry[]): number {
  return entries.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0);
}

/** Tabela do diário para o Excel, em ordem cronológica. */
export function journalCSV(entries: JournalEntry[]): string {
  const rows = [...entries].sort((a, b) => -compareEntries(a, b));
  return toCSV(
    [
      'data',
      'categoria',
      'titulo',
      'objetivo',
      'o_que_foi_feito',
      'proximos_passos',
      'duracao_min',
      'participantes',
      'autor',
      'revisado_por',
      'revisado_em',
      'criado_em',
      'atualizado_em',
    ],
    rows.map((entry) => [
      entry.entry_date,
      JOURNAL_CATEGORY_LABELS[entry.category] ?? entry.category,
      entry.title,
      entry.goal,
      entry.body,
      entry.next_steps,
      entry.minutes ?? '',
      entry.participants.map((p) => p.name).join(', '),
      entry.author_name,
      entry.reviewed_by_name,
      entry.reviewed_at,
      entry.created_at,
      entry.updated_at,
    ])
  );
}

/** Cópia guardada no aparelho: os 150 registros mais recentes. */
export function trimJournalForCache(entries: JournalEntry[]): JournalEntry[] {
  return [...entries].sort(compareEntries).slice(0, 150);
}

export function upsertEntry(entries: JournalEntry[], entry: JournalEntry): JournalEntry[] {
  const index = entries.findIndex((item) => item.id === entry.id);
  if (index < 0) return [...entries, entry];
  const next = entries.slice();
  next[index] = entry;
  return next;
}
