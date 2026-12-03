import { useEffect, useMemo, useState } from 'react';
import type { Node } from '@xyflow/react';
import { FileDown, Printer, TriangleAlert } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { listTeamMembers, type TeamMember } from '../../auth/teamApi';
import { formatDateTime, formatDuration, formatNumber } from '../../lib/format';
import { fileSlug, toCSV } from '../../reports/csv';
import { customPeriod, periodLabel, presetPeriod, seasonOf, toDateInput, type PeriodPreset } from '../../reports/period';
import { ReportDocument, ReportSection, ReportStats, ReportTable } from '../../reports/ReportDocument';
import { usePrint } from '../../reports/usePrint';
import { buildTeamReport, type ReportSections, type TeamReport } from '../../reports/teamReport';
import type { ActuatorHistory, RobotInfo } from '../../utils/projectStorage';
import { downloadFile, type TestSession } from '../../utils/testSessions';

type Props = {
  robot: RobotInfo;
  ftcConfigurationName: string | null;
  nodes: Node[];
  actuators: Record<string, ActuatorHistory>;
  sessions: TestSession[];
};

const SECTION_LABELS: Record<keyof ReportSections, string> = {
  summary: 'Resumo',
  robot: 'Ficha do robô',
  sessions: 'Sessões de telemetria',
  maintenance: 'Manutenção',
  team: 'Equipe',
};

const volts = (v: number | null) => (v === null ? '—' : `${formatNumber(v, 2)} V`);

export function TeamReportBody({ report, sections }: { report: TeamReport; sections: ReportSections }) {
  const s = report.summary;
  return (
    <>
      {sections.summary && (
        <ReportSection title="Resumo">
          <ReportStats
            items={[
              ['hubs', s.hubs],
              ['motores', s.motors],
              ['servos', s.servos],
              ['sessões de teste', s.sessions],
              ['tempo de teste', s.testTimeMs ? formatDuration(s.testTimeMs) : '—'],
              ['sessões com alerta', s.sessionsWithAlerts],
              ['ocorrências registradas', s.issuesInPeriod],
              ['ocorrências resolvidas', s.resolvedInPeriod],
              ['intervenções', s.interventionsInPeriod],
              ['ocorrências abertas hoje', s.openIssues],
            ]}
          />
        </ReportSection>
      )}

      {sections.robot && (
        <ReportSection title="Ficha do robô" note={report.configName ? `Configuração FTC: ${report.configName}` : undefined}>
          <ReportTable
            head={['Hub', 'Tipo', 'Motores', 'Servos']}
            numeric={[2, 3]}
            rows={report.hubs.map((h) => [h.name, h.kind, h.motors, h.servos])}
            empty="Nenhum hub no mapa."
          />
          <ReportTable
            head={['Componente', 'Nome FTC', 'Hub', 'Porta', 'Modelo', 'Ocorrências abertas']}
            numeric={[5]}
            rows={report.components.map((c) => [c.name, c.configName || '—', c.hub, c.port, c.model, c.openIssues || '—'])}
            empty="Nenhum motor ou servo no mapa."
          />
        </ReportSection>
      )}

      {sections.sessions && (
        <ReportSection title="Sessões de telemetria" note={`${report.sessions.length} no período`}>
          <ReportTable
            head={['Data', 'Teste', 'Origem', 'Duração', 'Pico de RPM', 'Bateria média', 'Bateria mínima', 'Alertas']}
            numeric={[3, 4, 5, 6]}
            rows={report.sessions.map((x) => [
              formatDateTime(x.startedAt),
              x.label,
              x.source,
              formatDuration(x.durationMs),
              x.peakRpm === null ? '—' : formatNumber(x.peakRpm),
              volts(x.voltageAvg),
              volts(x.voltageMin),
              x.alerts.length ? x.alerts.join(', ') : '—',
            ])}
            empty="Nenhuma sessão gravada no período."
          />
          {report.motorUsage.length > 0 && (
            <ReportTable
              head={['Motor', 'Sessões', 'RPM médio', 'Pico de RPM', 'Sessões com alerta']}
              numeric={[1, 2, 3, 4]}
              rows={report.motorUsage.map((m) => [m.name, m.sessions, formatNumber(m.avgRpm), formatNumber(m.peakRpm), m.alertSessions || '—'])}
            />
          )}
        </ReportSection>
      )}

      {sections.maintenance && (
        <ReportSection title="Manutenção" note={`${report.records.length} registros no período`}>
          <ReportTable
            head={['Data', 'Componente', 'Tipo', 'Registro', 'Situação', 'Por']}
            rows={report.records.map((r) => [
              formatDateTime(r.createdAt),
              r.component,
              r.kind,
              <>
                <strong>{r.title}</strong>
                {r.description && <span className="report__desc">{r.description}</span>}
              </>,
              r.resolvedAt && r.resolved ? `${r.status} em ${formatDateTime(r.resolvedAt)}` : r.status,
              r.author,
            ])}
            empty="Nenhuma ocorrência ou intervenção no período."
          />
        </ReportSection>
      )}

      {sections.team && (
        <ReportSection title="Equipe" note={report.team?.seats}>
          <ReportTable
            head={['Nome', 'Papel', 'Situação']}
            rows={report.members.map((m) => [m.name, m.role, m.status])}
            empty="Lista de membros indisponível (sem conexão com o servidor)."
          />
        </ReportSection>
      )}
    </>
  );
}

export default function ReportView({ robot, ftcConfigurationName, nodes, actuators, sessions }: Props) {
  const auth = useAuth();
  /** Momento de referência do relatório; renovado ao gerar o PDF. */
  const [now, setNow] = useState(() => new Date());
  const [preset, setPreset] = useState<PeriodPreset>('season');
  const [fromInput, setFromInput] = useState(() => toDateInput(presetPeriod('season', new Date()).from));
  const [toInput, setToInput] = useState(() => toDateInput(Date.now()));
  const [onlyThisRobot, setOnlyThisRobot] = useState(true);
  const [sections, setSections] = useState<ReportSections>({ summary: true, robot: true, sessions: true, maintenance: true, team: true });
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const { print, portal } = usePrint();

  const token = auth.accessToken;
  const hasTeam = Boolean(auth.team);
  useEffect(() => {
    if (!token || !hasTeam) return;
    let cancelled = false;
    listTeamMembers(token)
      .then((rows) => !cancelled && setMembers(rows))
      .catch(() => !cancelled && setMembers(null));
    return () => {
      cancelled = true;
    };
  }, [token, hasTeam]);

  const period = useMemo(
    () => (preset === 'custom' ? customPeriod(fromInput, toInput) : presetPeriod(preset, now)),
    [preset, fromInput, toInput, now]
  );

  const report = useMemo(
    () =>
      period
        ? buildTeamReport({
            robot,
            ftcConfigurationName,
            nodes,
            actuators,
            sessions,
            onlyThisRobot,
            team: auth.team,
            members,
            period,
            generatedAt: now.getTime(),
            generatedBy: auth.profile.display_name,
          })
        : null,
    [robot, ftcConfigurationName, nodes, actuators, sessions, onlyThisRobot, auth.team, auth.profile.display_name, members, period, now]
  );

  const season = seasonOf(now);
  const teamLabel = auth.team ? `${auth.team.name} · FTC ${auth.team.ftc_number}` : null;
  const slug = fileSlug(`${auth.team?.name ?? robot.name}-${preset === 'season' ? season.label : 'periodo'}`);

  function exportCSV(kind: 'sessions' | 'maintenance' | 'components') {
    if (!report) return;
    if (kind === 'sessions') {
      downloadFile(
        toCSV(
          ['data_hora', 'teste', 'robo', 'origem', 'duracao_s', 'pico_rpm', 'bateria_media_v', 'bateria_minima_v', 'alertas'],
          report.sessions.map((x) => [
            new Date(x.startedAt).toISOString(),
            x.label,
            x.robotName,
            x.source,
            Math.round(x.durationMs / 1000),
            x.peakRpm === null ? '' : Math.round(x.peakRpm),
            x.voltageAvg?.toFixed(2),
            x.voltageMin?.toFixed(2),
            x.alerts.join(' | '),
          ])
        ),
        `ironlab-sessoes-${slug}.csv`,
        'text/csv;charset=utf-8'
      );
    } else if (kind === 'maintenance') {
      downloadFile(
        toCSV(
          ['data_hora', 'componente', 'tipo', 'titulo', 'descricao', 'situacao', 'resolvido_em', 'registrado_por'],
          report.records.map((r) => [r.createdAt, r.component, r.kind, r.title, r.description, r.status, r.resolvedAt, r.author])
        ),
        `ironlab-manutencao-${slug}.csv`,
        'text/csv;charset=utf-8'
      );
    } else {
      downloadFile(
        toCSV(
          ['componente', 'nome_ftc', 'tipo', 'hub', 'porta', 'modelo', 'ocorrencias_abertas'],
          report.components.map((c) => [c.name, c.configName, c.kind === 'motor' ? 'Motor' : 'Servo', c.hub, c.port, c.model, c.openIssues])
        ),
        `ironlab-componentes-${fileSlug(robot.name)}.csv`,
        'text/csv;charset=utf-8'
      );
    }
  }

  const document_ =
    report && period ? (
      <ReportDocument
        kind="Relatório da temporada"
        title={auth.team?.name ?? robot.name}
        subtitle={auth.team ? `Equipe FTC ${auth.team.ftc_number} · Robô ${robot.name}` : 'Ficha do robô, testes e manutenção'}
        period={period}
        generatedAt={report.generatedAt}
        generatedBy={report.generatedBy}
        meta={[['Sessões', onlyThisRobot ? 'Só deste robô' : 'Todos os robôs deste dispositivo']]}
      >
        <TeamReportBody report={report} sections={sections} />
      </ReportDocument>
    ) : null;

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Relatório</h1>
          <p className="view__lead">
            Tudo o que a equipe registrou na temporada: ficha do robô, sessões de telemetria, manutenção e equipe. Gere um
            PDF para imprimir ou entregar, ou baixe as tabelas em CSV.
          </p>
        </div>
        <div className="view__actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!report}
            onClick={() => {
              setNow(new Date());
              print();
            }}
          >
            <Printer /> Gerar PDF
          </button>
        </div>
      </header>

      <section className="report-controls" aria-label="Opções do relatório">
        <label className="field">
          <span className="field__label">Período</span>
          <select className="select" value={preset} onChange={(e) => setPreset(e.target.value as PeriodPreset)}>
            <option value="season">Temporada {season.label} (até hoje)</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="90d">Últimos 90 dias</option>
            <option value="all">Todo o histórico</option>
            <option value="custom">Escolher datas</option>
          </select>
        </label>
        {preset === 'custom' && (
          <>
            <label className="field">
              <span className="field__label">De</span>
              <input className="input" type="date" value={fromInput} onChange={(e) => setFromInput(e.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Até</span>
              <input className="input" type="date" value={toInput} onChange={(e) => setToInput(e.target.value)} />
            </label>
          </>
        )}
        <fieldset className="report-controls__sections">
          <legend className="field__label">Seções</legend>
          {(Object.keys(SECTION_LABELS) as (keyof ReportSections)[]).map((key) => (
            <label key={key} className="check">
              <input
                type="checkbox"
                checked={sections[key]}
                onChange={(e) => setSections((prev) => ({ ...prev, [key]: e.target.checked }))}
              />
              {SECTION_LABELS[key]}
            </label>
          ))}
          <label className="check">
            <input type="checkbox" checked={onlyThisRobot} onChange={(e) => setOnlyThisRobot(e.target.checked)} />
            Só sessões deste robô
          </label>
        </fieldset>
        <div className="report-controls__csv">
          <span className="field__label">Tabelas em CSV (Excel)</span>
          <div className="button-row">
            <button type="button" className="btn btn--sm" disabled={!report} onClick={() => exportCSV('sessions')}>
              <FileDown /> Sessões
            </button>
            <button type="button" className="btn btn--sm" disabled={!report} onClick={() => exportCSV('maintenance')}>
              <FileDown /> Manutenção
            </button>
            <button type="button" className="btn btn--sm" disabled={!report} onClick={() => exportCSV('components')}>
              <FileDown /> Componentes
            </button>
          </div>
        </div>
      </section>

      {!period && (
        <div className="callout callout--warn">
          <TriangleAlert />
          <span>Confira as datas: a data final precisa ser igual ou depois da inicial.</span>
        </div>
      )}
      {period && (
        <p className="subtle small report-hint">
          {teamLabel ? `${teamLabel} · ` : ''}
          {periodLabel(period)}. As sessões ficam guardadas neste dispositivo: gere o relatório no computador onde a equipe
          grava os testes. Na janela de impressão, escolha <strong>Salvar como PDF</strong>.
        </p>
      )}

      {document_ && <div className="report-preview">{document_}</div>}
      {document_ && portal(document_)}
    </div>
  );
}
