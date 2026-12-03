/** Período de um relatório: [from, to) em milissegundos. */
export type ReportPeriod = { from: number; to: number };

export type PeriodPreset = 'season' | '30d' | '90d' | 'all' | 'custom';

/**
 * Temporada FTC: começa em setembro e vai até agosto do ano seguinte.
 * Em 3/12/2026, a temporada é 2026–2027 (1/9/2026 a 31/8/2027).
 */
export function seasonOf(now: Date): { label: string; from: Date; to: Date } {
  const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    label: `${startYear}–${startYear + 1}`,
    from: new Date(startYear, 8, 1),
    to: new Date(startYear + 1, 8, 1),
  };
}

/** Data local "aaaa-mm-dd" (para <input type="date">). */
export function toDateInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Início do dia local de "aaaa-mm-dd"; null se inválida. */
export function fromDateInput(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

const DAY = 86_400_000;

export function presetPeriod(preset: Exclude<PeriodPreset, 'custom'>, now: Date): ReportPeriod {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() + DAY;
  if (preset === 'season') {
    const season = seasonOf(now);
    return { from: season.from.getTime(), to: Math.min(season.to.getTime(), end) };
  }
  if (preset === '30d') return { from: end - 30 * DAY, to: end };
  if (preset === '90d') return { from: end - 90 * DAY, to: end };
  return { from: new Date(2020, 0, 1).getTime(), to: end };
}

/** Período de datas digitadas (a data final entra inteira). */
export function customPeriod(fromInput: string, toInput: string): ReportPeriod | null {
  const from = fromDateInput(fromInput);
  const to = fromDateInput(toInput);
  if (from === null || to === null || to < from) return null;
  return { from, to: to + DAY };
}

export function inPeriod(value: string | number | null | undefined, period: ReportPeriod): boolean {
  if (value === null || value === undefined) return false;
  const ms = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(ms) && ms >= period.from && ms < period.to;
}

export function periodLabel(period: ReportPeriod): string {
  const fmt = (ms: number) => new Date(ms).toLocaleDateString('pt-BR');
  return `${fmt(period.from)} a ${fmt(period.to - 1)}`;
}
