import { describe, expect, it } from 'vitest';
import { formatRelative } from './format';

describe('formatRelative', () => {
  const now = new Date(2026, 11, 4, 15, 30).getTime();

  it('mostra minutos e horas do mesmo dia', () => {
    expect(formatRelative(now - 20_000, now)).toBe('agora');
    expect(formatRelative(now - 5 * 60_000, now)).toBe('há 5 min');
    expect(formatRelative(now - 3 * 3_600_000, now)).toBe('há 3 h');
  });

  it('mostra "ontem" com o horário e, depois, a data', () => {
    expect(formatRelative(new Date(2026, 11, 3, 22, 5).getTime(), now)).toBe('ontem às 22:05');
    expect(formatRelative(new Date(2026, 11, 1, 9, 0).getTime(), now)).toBe('01/12/2026');
  });

  it('usa "—" sem data válida', () => {
    expect(formatRelative(null, now)).toBe('—');
    expect(formatRelative('inválida', now)).toBe('—');
  });
});
