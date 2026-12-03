import type { Node } from '@xyflow/react';
import type { Team } from '../auth/authApi';
import type { TeamMember } from '../auth/teamApi';
import { INTERVENTION_LABEL, INTERVENTION_STATUS, ISSUE_STATUS, type InterventionType } from '../components/inspector/records';
import { formatModel } from '../lib/format';
import { isActuatorNode, orderedHubs } from '../utils/mapLayout';
import type { ActuatorHistory, MaintenanceStatus, RobotInfo } from '../utils/projectStorage';
import { sessionMetrics, type TestSession } from '../utils/testSessions';
import { inPeriod, type ReportPeriod } from './period';

export type ReportSections = {
  summary: boolean;
  robot: boolean;
  sessions: boolean;
  maintenance: boolean;
  team: boolean;
};

export type TeamReportInput = {
  robot: RobotInfo;
  ftcConfigurationName: string | null;
  nodes: Node[];
  actuators: Record<string, ActuatorHistory>;
  sessions: TestSession[];
  /** true: só as sessões deste robô; false: todas as sessões deste dispositivo. */
  onlyThisRobot: boolean;
  team: Team | null;
  members: TeamMember[] | null;
  period: ReportPeriod;
  generatedAt: number;
  generatedBy: string;
};

export type ReportHub = { id: string; name: string; kind: 'Control Hub' | 'Expansion Hub'; motors: number; servos: number };

export type ReportComponent = {
  kind: 'motor' | 'servo';
  name: string;
  configName: string;
  hub: string;
  port: string;
  model: string;
  openIssues: number;
};

export type ReportSession = {
  label: string;
  robotName: string;
  startedAt: number;
  durationMs: number;
  source: 'Robô' | 'Simulador';
  voltageAvg: number | null;
  voltageMin: number | null;
  peakRpm: number | null;
  motors: number;
  alerts: string[];
};

export type ReportMotorUsage = { name: string; sessions: number; peakRpm: number; avgRpm: number; alertSessions: number };

export type ReportRecord = {
  createdAt: string;
  component: string;
  kind: string;
  title: string;
  description: string;
  status: string;
  resolved: boolean;
  isIssue: boolean;
  author: string;
  resolvedAt: string | null;
};

export type TeamReport = {
  period: ReportPeriod;
  generatedAt: number;
  generatedBy: string;
  robotName: string;
  configName: string | null;
  team: { name: string; ftcNumber: number; seats: string } | null;
  members: { name: string; role: string; status: string }[];
  hubs: ReportHub[];
  components: ReportComponent[];
  sessions: ReportSession[];
  motorUsage: ReportMotorUsage[];
  records: ReportRecord[];
  summary: {
    hubs: number;
    motors: number;
    servos: number;
    sessions: number;
    robotSessions: number;
    testTimeMs: number;
    sessionsWithAlerts: number;
    openIssues: number;
    issuesInPeriod: number;
    resolvedInPeriod: number;
    interventionsInPeriod: number;
  };
};

const ROLE_LABEL: Record<string, string> = { tecnico: 'Técnico', estudante: 'Estudante', admin_geral: 'Administração' };

function statusLabel(isIssue: boolean, status: MaintenanceStatus): string {
  return isIssue ? ISSUE_STATUS[status] : INTERVENTION_STATUS[status];
}

/** Monta o relatório da equipe a partir dos dados locais. Função pura, sem rede. */
export function buildTeamReport(input: TeamReportInput): TeamReport {
  const { period } = input;
  const hubsOrdered = orderedHubs(input.nodes);
  const actuators = input.nodes.filter(isActuatorNode);
  const hubIndex = new Map(hubsOrdered.map((hub, i) => [hub.id, i]));
  const hubName = (id: unknown) => {
    const hub = hubsOrdered.find((h) => h.id === id);
    return hub ? String(hub.data.name ?? hub.id) : '—';
  };

  const openByActuator = new Map<string, number>();
  for (const [id, history] of Object.entries(input.actuators)) {
    openByActuator.set(
      id,
      (history.maintenance ?? []).filter((r) => r.type === 'problem' && r.status !== 'resolved').length
    );
  }

  const hubs: ReportHub[] = hubsOrdered.map((hub) => ({
    id: hub.id,
    name: String(hub.data.name ?? hub.id),
    kind: hub.type === 'controlHub' ? 'Control Hub' : 'Expansion Hub',
    motors: actuators.filter((n) => n.type === 'motor' && n.data.hubId === hub.id).length,
    servos: actuators.filter((n) => n.type === 'servo' && n.data.hubId === hub.id).length,
  }));

  const components: ReportComponent[] = actuators
    .map((node) => {
      const kind = node.type === 'servo' ? 'servo' : 'motor';
      const port = Number(node.data.port ?? 0);
      return {
        sortHub: hubIndex.get(String(node.data.hubId)) ?? 99,
        sortPort: port,
        kind,
        name: String(node.data.name ?? ''),
        configName: String(node.data.configName ?? ''),
        hub: hubName(node.data.hubId),
        port: `${kind === 'motor' ? 'M' : 'S'}${port}`,
        model: formatModel(typeof node.data.model === 'string' ? node.data.model : undefined, kind),
        openIssues: openByActuator.get(String(node.data.actuatorId)) ?? 0,
      } as const;
    })
    .sort((a, b) => a.sortHub - b.sortHub || (a.kind === b.kind ? 0 : a.kind === 'motor' ? -1 : 1) || a.sortPort - b.sortPort)
    .map(({ sortHub: _h, sortPort: _p, ...rest }) => rest);

  const chosen = input.sessions
    .filter((s) => inPeriod(s.startedAt, period))
    .filter((s) => !input.onlyThisRobot || s.robotId === input.robot.id)
    .sort((a, b) => a.startedAt - b.startedAt);

  const usage = new Map<string, { name: string; sessions: number; peak: number; rpmSum: number; rpmCount: number; alerts: number }>();
  const sessions: ReportSession[] = chosen.map((s) => {
    const metrics = sessionMetrics(s);
    const alerted = new Set(metrics.alerts.map((a) => a.trim().toLowerCase()));
    for (const motor of metrics.motors) {
      const key = motor.name.trim().toLowerCase();
      const current = usage.get(key) ?? { name: motor.name, sessions: 0, peak: 0, rpmSum: 0, rpmCount: 0, alerts: 0 };
      current.sessions++;
      current.peak = Math.max(current.peak, motor.peakRpm);
      current.rpmSum += motor.avgRpm * motor.samples;
      current.rpmCount += motor.samples;
      if (alerted.has(key)) current.alerts++;
      usage.set(key, current);
    }
    return {
      label: s.label,
      robotName: s.robotName,
      startedAt: s.startedAt,
      durationMs: Math.max(0, metrics.durationMs),
      source: s.source === 'simulator' ? 'Simulador' : 'Robô',
      voltageAvg: metrics.voltageAvg,
      voltageMin: metrics.voltageMin,
      peakRpm: metrics.motors.length ? Math.max(...metrics.motors.map((m) => m.peakRpm)) : null,
      motors: metrics.motors.length,
      alerts: metrics.alerts,
    };
  });

  const motorUsage: ReportMotorUsage[] = [...usage.values()]
    .map((u) => ({
      name: u.name,
      sessions: u.sessions,
      peakRpm: u.peak,
      avgRpm: u.rpmCount ? u.rpmSum / u.rpmCount : 0,
      alertSessions: u.alerts,
    }))
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, 'pt-BR'));

  const nameByActuator = new Map<string, string>();
  for (const node of actuators) {
    const kind = node.type === 'servo' ? 'S' : 'M';
    nameByActuator.set(String(node.data.actuatorId), `${String(node.data.name ?? '')} (${hubName(node.data.hubId)} ${kind}${Number(node.data.port ?? 0)})`);
  }

  const records: ReportRecord[] = [];
  let openIssues = 0;
  for (const [actuatorId, history] of Object.entries(input.actuators)) {
    for (const record of history.maintenance ?? []) {
      const isIssue = record.type === 'problem';
      if (isIssue && record.status !== 'resolved') openIssues++;
      const touched = inPeriod(record.createdAt, period) || inPeriod(record.resolvedAt, period);
      if (!touched) continue;
      records.push({
        createdAt: record.createdAt,
        component: nameByActuator.get(actuatorId) ?? 'Componente removido do mapa',
        kind: isIssue ? 'Ocorrência' : INTERVENTION_LABEL[record.type as InterventionType] ?? record.type,
        title: record.title,
        description: record.description,
        status: statusLabel(isIssue, record.status),
        resolved: record.status === 'resolved',
        isIssue,
        author: record.author?.name ?? '—',
        resolvedAt: record.resolvedAt ?? null,
      });
    }
  }
  records.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const members = (input.members ?? [])
    .map((m) => ({
      name: m.display_name,
      role: ROLE_LABEL[m.role] ?? m.role,
      status: m.pending ? 'Convite pendente' : m.active ? 'Ativo' : 'Suspenso',
      order: m.role === 'tecnico' ? 0 : 1,
    }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR'))
    .map(({ order: _o, ...rest }) => rest);

  return {
    period,
    generatedAt: input.generatedAt,
    generatedBy: input.generatedBy,
    robotName: input.robot.name,
    configName: input.ftcConfigurationName,
    team: input.team
      ? {
          name: input.team.name,
          ftcNumber: input.team.ftc_number,
          seats: `${input.team.seats_used} de ${input.team.seat_limit} vagas de estudante`,
        }
      : null,
    members,
    hubs,
    components,
    sessions,
    motorUsage,
    records,
    summary: {
      hubs: hubs.length,
      motors: components.filter((c) => c.kind === 'motor').length,
      servos: components.filter((c) => c.kind === 'servo').length,
      sessions: sessions.length,
      robotSessions: sessions.filter((s) => s.source === 'Robô').length,
      testTimeMs: sessions.reduce((sum, s) => sum + s.durationMs, 0),
      sessionsWithAlerts: sessions.filter((s) => s.alerts.length > 0).length,
      openIssues,
      issuesInPeriod: records.filter((r) => r.isIssue && inPeriod(r.createdAt, period)).length,
      resolvedInPeriod: records.filter((r) => r.isIssue && r.resolved && inPeriod(r.resolvedAt, period)).length,
      interventionsInPeriod: records.filter((r) => !r.isIssue && inPeriod(r.createdAt, period)).length,
    },
  };
}
