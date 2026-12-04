import { describe, expect, it } from 'vitest';
import { eventDetail, groupAccesses } from './accessHistory';
import type { AccessEntry } from './securityApi';

const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function entry(at: string, extra: Partial<AccessEntry> = {}): AccessEntry {
  return { at, ip: '200.1.2.3', user_agent: ua, device: null, app: null, current: false, ...extra };
}

describe('groupAccesses', () => {
  it('junta aberturas seguidas do mesmo aparelho e rede no mesmo dia', () => {
    const groups = groupAccesses([
      entry('2026-12-04T18:00:00Z', { current: true }),
      entry('2026-12-04T15:00:00Z'),
      entry('2026-12-04T13:00:00Z'),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      at: '2026-12-04T18:00:00Z',
      since: '2026-12-04T13:00:00Z',
      count: 3,
      current: true,
      device: 'Windows · Chrome',
    });
  });

  it('separa por aparelho, rede e dia', () => {
    const groups = groupAccesses([
      entry('2026-12-04T18:00:00Z', { device: 'Android · Chrome' }),
      entry('2026-12-04T17:00:00Z'),
      entry('2026-12-04T16:00:00Z', { ip: '177.9.9.9' }),
      entry('2026-12-01T16:00:00Z', { ip: '177.9.9.9' }),
    ]);
    expect(groups.map((g) => [g.device, g.ip, g.count])).toEqual([
      ['Android · Chrome', '200.1.2.3', 1],
      ['Windows · Chrome', '200.1.2.3', 1],
      ['Windows · Chrome', '177.9.9.9', 1],
      ['Windows · Chrome', '177.9.9.9', 1],
    ]);
  });
});

describe('eventDetail', () => {
  it('mostra o aparelho e quem fez', () => {
    expect(eventDetail({ at: '', action: 'device.revoke', by_self: false, details: { label: 'iPhone · Safari', app: 'web' } })).toBe(
      'iPhone · Safari · pela Administração do IRONLab'
    );
    expect(eventDetail({ at: '', action: 'device.revoke_others', by_self: true, details: { count: 2 } })).toBe('2 aparelhos');
    expect(eventDetail({ at: '', action: 'device.refused', by_self: true, details: { label: 'Linux · Firefox', limit: 3 } })).toBe(
      'Linux · Firefox · limite de 3'
    );
    expect(eventDetail({ at: '', action: 'mfa.enable', by_self: true, details: null })).toBe('');
  });
});
