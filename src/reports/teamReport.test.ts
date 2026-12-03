import { describe, expect, it } from 'vitest';
import type { Node } from '@xyflow/react';
import { buildTeamReport, type TeamReportInput } from './teamReport';
import { customPeriod, presetPeriod, seasonOf } from './period';
import { toCSV, fileSlug } from './csv';
import type { TestSession } from '../utils/testSessions';

const nodes: Node[] = [
  { id: 'eh', type: 'expansionHub', position: { x: 0, y: 0 }, data: { name: 'Expansion Hub 2' } },
  { id: 'ch', type: 'controlHub', position: { x: 0, y: 0 }, data: { name: 'Control Hub' } },
  { id: 'm1', type: 'motor', position: { x: 0, y: 0 }, data: { actuatorId: 'a1', hubId: 'ch', name: 'Esquerda', configName: 'left', port: 1, model: 'goBILDA5202SeriesMotor' } },
  { id: 'm0', type: 'motor', position: { x: 0, y: 0 }, data: { actuatorId: 'a0', hubId: 'ch', name: 'Direita', configName: 'right', port: 0 } },
  { id: 's0', type: 'servo', position: { x: 0, y: 0 }, data: { actuatorId: 'a2', hubId: 'eh', name: 'Garra', configName: 'claw', port: 0 } },
];

const period = customPeriod('2026-11-01', '2026-11-30')!;
const at = (day: number, hour = 10) => new Date(2026, 10, day, hour).getTime();

function session(id: string, robotId: string, day: number, alerts: string[] = [], source?: 'hub' | 'simulator'): TestSession {
  return {
    id,
    robotId,
    robotName: robotId === 'r1' ? 'Robô 01' : 'Outro',
    label: `Teste ${id}`,
    startedAt: at(day),
    endedAt: at(day) + 60_000,
    source,
    samples: [
      { time: at(day), voltage: 12.8, motors: [{ name: 'left', port: 1, rpm: 300, ticks: 0, power: 0.5 }], alerts: [] },
      { time: at(day) + 1000, voltage: 12.2, motors: [{ name: 'left', port: 1, rpm: -400, ticks: 10, power: 0.9 }], alerts },
    ],
  };
}

const base: TeamReportInput = {
  robot: { id: 'r1', name: 'Robô 01', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-11-20T00:00:00Z' },
  ftcConfigurationName: 'robo-2026',
  nodes,
  actuators: {
    a1: {
      actuatorId: 'a1',
      encoder: { enabled: false },
      telemetry: [],
      maintenance: [
        { id: 'p1', createdAt: new Date(at(5)).toISOString(), type: 'problem', title: 'Ruído', description: 'Faz barulho', status: 'resolved', resolvedAt: new Date(at(9)).toISOString(), author: { id: 'u', name: 'Ana' } },
        { id: 'p2', createdAt: new Date(at(12)).toISOString(), type: 'problem', title: 'Aquece', description: '', status: 'open' },
        { id: 'i1', createdAt: new Date(at(9)).toISOString(), type: 'replacement', title: 'Troca da caixa', description: '', status: 'resolved' },
        { id: 'old', createdAt: '2025-01-01T00:00:00Z', type: 'inspection', title: 'Antiga', description: '', status: 'resolved' },
      ],
    },
  },
  sessions: [session('a', 'r1', 3), session('b', 'r1', 20, ['left'], 'simulator'), session('c', 'r2', 21), session('d', 'r1', 1 + 40)],
  onlyThisRobot: true,
  team: { id: 't', name: 'IronHide', ftc_number: 26956, status: 'active', seat_limit: 10, seats_used: 2 },
  members: [
    { id: '2', display_name: 'Zé', role: 'estudante', active: true, pending: false },
    { id: '1', display_name: 'Téc', role: 'tecnico', active: true, pending: false },
    { id: '3', display_name: 'Bia', role: 'estudante', active: false, pending: true },
  ],
  period,
  generatedAt: at(30),
  generatedBy: 'Téc',
};

describe('buildTeamReport', () => {
  it('lista hubs (Control Hub primeiro) e componentes por hub, tipo e porta', () => {
    const r = buildTeamReport(base);
    expect(r.hubs.map((h) => [h.name, h.motors, h.servos])).toEqual([
      ['Control Hub', 2, 0],
      ['Expansion Hub 2', 0, 1],
    ]);
    expect(r.components.map((c) => `${c.hub}/${c.port}/${c.name}`)).toEqual([
      'Control Hub/M0/Direita',
      'Control Hub/M1/Esquerda',
      'Expansion Hub 2/S0/Garra',
    ]);
    expect(r.components[1].openIssues).toBe(1);
  });

  it('filtra sessões pelo período e pelo robô', () => {
    const r = buildTeamReport(base);
    expect(r.sessions.map((s) => s.label)).toEqual(['Teste a', 'Teste b']);
    expect(r.summary.robotSessions).toBe(1);
    expect(r.summary.sessionsWithAlerts).toBe(1);
    expect(r.sessions[0].peakRpm).toBe(400);
    expect(r.sessions[0].voltageMin).toBe(12.2);
    const all = buildTeamReport({ ...base, onlyThisRobot: false });
    expect(all.sessions).toHaveLength(3);
  });

  it('agrega o uso de cada motor entre as sessões', () => {
    const r = buildTeamReport(base);
    expect(r.motorUsage).toEqual([{ name: 'left', sessions: 2, peakRpm: 400, avgRpm: 350, alertSessions: 1 }]);
  });

  it('traz só registros de manutenção do período e conta ocorrências abertas de todo o histórico', () => {
    const r = buildTeamReport(base);
    expect(r.records.map((x) => x.title)).toEqual(['Ruído', 'Troca da caixa', 'Aquece']);
    expect(r.records[0].component).toBe('Esquerda (Control Hub M1)');
    expect(r.records[1].kind).toBe('Substituição');
    expect(r.summary).toMatchObject({ openIssues: 1, issuesInPeriod: 2, resolvedInPeriod: 1, interventionsInPeriod: 1 });
  });

  it('lista o técnico primeiro e mostra a situação de cada membro', () => {
    const r = buildTeamReport(base);
    expect(r.members).toEqual([
      { name: 'Téc', role: 'Técnico', status: 'Ativo' },
      { name: 'Bia', role: 'Estudante', status: 'Convite pendente' },
      { name: 'Zé', role: 'Estudante', status: 'Ativo' },
    ]);
    expect(r.team?.seats).toBe('2 de 10 vagas de estudante');
  });
});

describe('períodos', () => {
  it('temporada FTC vai de setembro a agosto', () => {
    expect(seasonOf(new Date(2026, 11, 3)).label).toBe('2026–2027');
    expect(seasonOf(new Date(2027, 2, 1)).label).toBe('2026–2027');
    expect(seasonOf(new Date(2026, 7, 31)).label).toBe('2025–2026');
  });

  it('a temporada atual termina hoje (inclusive)', () => {
    const p = presetPeriod('season', new Date(2026, 11, 3, 15));
    expect(new Date(p.from)).toEqual(new Date(2026, 8, 1));
    expect(new Date(p.to)).toEqual(new Date(2026, 11, 4));
  });

  it('período personalizado inclui o último dia e recusa datas invertidas', () => {
    expect(customPeriod('2026-11-30', '2026-11-01')).toBeNull();
    expect(customPeriod('2026-11-01', 'x')).toBeNull();
    const p = customPeriod('2026-11-01', '2026-11-01')!;
    expect(p.to - p.from).toBe(86_400_000);
  });
});

describe('csv', () => {
  it('usa BOM, ponto e vírgula e escapa aspas', () => {
    expect(toCSV(['a', 'b'], [['x"y', 2]])).toBe('﻿"a";"b"\r\n"x""y";"2"');
  });
  it('gera nomes de arquivo sem acentos', () => {
    expect(fileSlug('Relatório da Temporada 2026–2027')).toBe('relatorio-da-temporada-2026-2027');
  });
});
