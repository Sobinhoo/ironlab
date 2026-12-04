import { describe, expect, it } from 'vitest';
import { customPeriod } from '../reports/period';
import {
  compareEntries,
  filterJournal,
  formatHours,
  formatMinutes,
  groupByMonth,
  journalCSV,
  totalMinutes,
  trimJournalForCache,
  upsertEntry,
} from './journal';
import type { JournalEntry } from './teamWorkApi';

let seq = 0;
function entry(patch: Partial<JournalEntry> = {}): JournalEntry {
  seq += 1;
  return {
    id: `e${seq}`,
    entry_date: '2026-12-04',
    category: 'reuniao',
    title: `Registro ${seq}`,
    goal: '',
    body: 'Texto',
    next_steps: '',
    minutes: null,
    participants: [],
    author_id: 'u1',
    author_name: 'Ana',
    created_at: `2026-12-04T1${seq % 10}:00:00Z`,
    updated_at: `2026-12-04T1${seq % 10}:00:00Z`,
    updated_by_name: null,
    reviewed_at: null,
    reviewed_by_name: null,
    ...patch,
  };
}

const noFilter = { period: null, category: 'all' as const, query: '', pendingReview: false };

describe('duração', () => {
  it('formata minutos e horas', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(90)).toBe('1 h 30 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(null)).toBe('—');
    expect(formatHours(90)).toBe('1,5 h');
    expect(formatHours(0)).toBe('0 h');
  });

  it('soma só as durações informadas', () => {
    expect(totalMinutes([entry({ minutes: 30 }), entry(), entry({ minutes: 45 })])).toBe(75);
  });
});

describe('ordem e meses', () => {
  it('mais recente primeiro; no mesmo dia, pela criação', () => {
    const old = entry({ entry_date: '2026-11-20' });
    const morning = entry({ created_at: '2026-12-04T09:00:00Z' });
    const evening = entry({ created_at: '2026-12-04T20:00:00Z' });
    expect([old, morning, evening].sort(compareEntries).map((e) => e.id)).toEqual([evening.id, morning.id, old.id]);
  });

  it('agrupa por mês com o total de minutos', () => {
    const groups = groupByMonth([
      entry({ entry_date: '2026-11-03', minutes: 60 }),
      entry({ entry_date: '2026-12-01', minutes: 30 }),
      entry({ entry_date: '2026-12-04', minutes: 45 }),
    ]);
    expect(groups.map((g) => [g.key, g.entries.length, g.minutes])).toEqual([
      ['2026-12', 2, 75],
      ['2026-11', 1, 60],
    ]);
    expect(groups[0].label).toMatch(/dezembro de 2026/i);
  });
});

describe('filtros', () => {
  it('o período usa o dia do calendário, sem fuso', () => {
    const first = entry({ entry_date: '2026-12-01' });
    const last = entry({ entry_date: '2026-12-31' });
    const outside = entry({ entry_date: '2027-01-01' });
    const period = customPeriod('2026-12-01', '2026-12-31');
    expect(filterJournal([first, last, outside], { ...noFilter, period })).toEqual([first, last]);
  });

  it('filtra categoria, revisão e busca sem acento', () => {
    const tested = entry({ category: 'testes', body: 'A garra segurou 8 de 10 vezes', reviewed_at: '2026-12-05T10:00:00Z' });
    const meeting = entry({ participants: [{ id: 'u3', name: 'Caio Música' }] });
    const all = [tested, meeting];
    expect(filterJournal(all, { ...noFilter, category: 'testes' })).toEqual([tested]);
    expect(filterJournal(all, { ...noFilter, pendingReview: true })).toEqual([meeting]);
    expect(filterJournal(all, { ...noFilter, query: 'GARRA' })).toEqual([tested]);
    expect(filterJournal(all, { ...noFilter, query: 'musica' })).toEqual([meeting]);
    expect(filterJournal(all, { ...noFilter, query: 'reunião' })).toEqual([meeting]);
  });
});

describe('exportação e cópia local', () => {
  it('CSV em ordem cronológica, com BOM e participantes', () => {
    const later = entry({ entry_date: '2026-12-04', title: 'Depois', minutes: 30, participants: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bia' }] });
    const earlier = entry({ entry_date: '2026-12-01', title: 'Antes "aspas"', category: 'testes' });
    const csv = journalCSV([later, earlier]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toContain('"data";"categoria";"titulo"');
    expect(lines[1]).toContain('"2026-12-01";"Testes";"Antes ""aspas"""');
    expect(lines[2]).toContain('"Depois"');
    expect(lines[2]).toContain('"Ana, Bia"');
    expect(lines[2]).toContain('"30"');
  });

  it('guarda só os 150 registros mais recentes', () => {
    const many = Array.from({ length: 160 }, (_, i) => entry({ entry_date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}` }));
    const trimmed = trimJournalForCache(many);
    expect(trimmed).toHaveLength(150);
    expect(trimmed[0].entry_date >= trimmed[149].entry_date).toBe(true);
  });

  it('upsert substitui pelo id ou acrescenta', () => {
    const a = entry();
    const b = entry();
    const changed = { ...a, title: 'Mudado' };
    expect(upsertEntry([a, b], changed)).toEqual([changed, b]);
    expect(upsertEntry([a], b)).toEqual([a, b]);
  });
});
