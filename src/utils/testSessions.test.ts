import { describe, expect, it } from 'vitest';
import { buildSessionCSV, sessionMetrics, type TestSession } from './testSessions';

const session: TestSession = {
  id: 'teste-1',
  robotId: 'robot-1',
  robotName: 'Robô "A"',
  label: 'Antes do ajuste',
  startedAt: 1_000,
  endedAt: 4_000,
  samples: [
    {
      time: 1_000,
      voltage: 12.8,
      motors: [{ name: 'frontLeft', port: 0, rpm: 100, ticks: 10, power: 0.5 }],
      alerts: [],
    },
    {
      time: 2_000,
      voltage: null,
      motors: [{ name: 'frontLeft', port: 0, rpm: -200, ticks: 30, power: null }],
      alerts: ['frontleft'],
    },
    { time: 3_000, voltage: 12.4, motors: [], alerts: [] },
  ],
};

describe('sessionMetrics', () => {
  it('calcula médias absolutas, picos e ignora ausências', () => {
    const metrics = sessionMetrics(session);
    expect(metrics.voltageAvg).toBeCloseTo(12.6);
    expect(metrics.voltageMin).toBe(12.4);
    expect(metrics.durationMs).toBe(3_000);
    expect(metrics.motors).toEqual([
      { name: 'frontLeft', avgRpm: 150, peakRpm: 200, avgPower: 0.5, samples: 2 },
    ]);
  });

  it('exibe alertas com o nome original do motor', () => {
    expect(sessionMetrics(session).alerts).toEqual(['frontLeft']);
  });
});

describe('buildSessionCSV', () => {
  it('gera CSV com BOM, ponto e vírgula e aspas escapadas', () => {
    const csv = buildSessionCSV(session);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toContain('"data_hora";"sessao";"robo"');
    expect(lines[1]).toContain('"Robô ""A"""');
    expect(lines).toHaveLength(4);
    expect(lines[3]).toContain('"12.4"');
  });
});
