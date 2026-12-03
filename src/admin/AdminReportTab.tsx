import { useState } from 'react';
import { FileDown, LoaderCircle, Printer } from 'lucide-react';
import { adminReport, type AdminReportData } from '../auth/adminApi';
import { fileSlug, toCSV } from '../reports/csv';
import { customPeriod, presetPeriod, seasonOf, toDateInput, type PeriodPreset, type ReportPeriod } from '../reports/period';
import { ReportDocument, ReportSection, ReportStats, ReportTable } from '../reports/ReportDocument';
import { usePrint } from '../reports/usePrint';
import { downloadFile } from '../utils/testSessions';
import { AUDIT_ACTIONS, dateTime, errorMessage } from './format';

const REQUEST_STATUS: Record<string, string> = { pending: 'Aguardando', approved: 'Aprovado', rejected: 'Recusado' };
const TEAM_STATUS: Record<string, string> = { active: 'Ativa', suspended: 'Suspensa' };

function inRange(iso: string, period: ReportPeriod): boolean {
  const ms = Date.parse(iso);
  return ms >= period.from && ms < period.to;
}

export function AdminReportBody({ data, period }: { data: AdminReportData; period: ReportPeriod }) {
  const joined = data.teams.filter((t) => inRange(t.created_at, period));
  const decided = data.requests.filter((r) => r.reviewed_at && inRange(r.reviewed_at, period));
  const received = data.requests.filter((r) => inRange(r.created_at, period));
  return (
    <>
      <ReportSection title="Resumo">
        <ReportStats
          items={[
            ['equipes no IRONLab', data.teams.length],
            ['equipes ativas', data.teams.filter((t) => t.status === 'active').length],
            ['equipes que entraram', joined.length],
            ['pedidos recebidos', received.length],
            ['pedidos aprovados', decided.filter((r) => r.status === 'approved').length],
            ['pedidos recusados', decided.filter((r) => r.status === 'rejected').length],
            ['estudantes', data.teams.reduce((n, t) => n + t.students, 0)],
            ['acessos no período', data.teams.reduce((n, t) => n + t.accesses, 0)],
            ['registros de auditoria', data.audit_total],
          ]}
        />
      </ReportSection>

      <ReportSection title="Equipes que entraram no período">
        <ReportTable
          head={['Data', 'Equipe', 'FTC', 'Instituição', 'Cidade', 'Técnico', 'Aprovada por']}
          numeric={[2]}
          rows={joined.map((t) => [dateTime(t.created_at), t.name, t.ftc_number, t.institution, t.city, t.tecnico ?? '—', t.approved_by ?? '—'])}
          empty="Nenhuma equipe entrou no período."
        />
      </ReportSection>

      <ReportSection title="Todas as equipes" note="Vagas, robôs e acessos no período">
        <ReportTable
          head={['Equipe', 'FTC', 'Situação', 'Técnico', 'Estudantes', 'Vagas', 'Robôs', 'Acessos', 'Pessoas', 'Último acesso']}
          numeric={[1, 4, 5, 6, 7, 8]}
          rows={data.teams.map((t) => [
            t.name,
            t.ftc_number,
            TEAM_STATUS[t.status] ?? t.status,
            t.tecnico ?? '—',
            `${t.students_active}/${t.students}`,
            t.seat_limit,
            t.robots,
            t.accesses,
            t.active_users,
            t.last_access ? dateTime(t.last_access) : '—',
          ])}
          empty="Nenhuma equipe cadastrada."
        />
        <p className="report__note">Estudantes: ativos/total. Pessoas: contas diferentes que entraram no período.</p>
      </ReportSection>

      <ReportSection title="Pedidos de adesão" note="Recebidos ou analisados no período">
        <ReportTable
          head={['Recebido', 'Equipe', 'FTC', 'Cidade', 'Responsável', 'Situação', 'Analisado', 'Por', 'Motivo']}
          numeric={[2]}
          rows={data.requests.map((r) => [
            dateTime(r.created_at),
            r.team_name,
            r.ftc_number,
            `${r.city}/${r.state}`,
            r.contact_name,
            REQUEST_STATUS[r.status] ?? r.status,
            r.reviewed_at ? dateTime(r.reviewed_at) : '—',
            r.reviewed_by ?? '—',
            r.review_note ?? '—',
          ])}
          empty="Nenhum pedido no período."
        />
      </ReportSection>

      {data.seat_requests.length > 0 && (
        <ReportSection title="Pedidos de vagas">
          <ReportTable
            head={['Data', 'Equipe', 'Pedido por', 'Vagas', 'Situação']}
            numeric={[3]}
            rows={data.seat_requests.map((s) => [dateTime(s.created_at), s.team ?? '—', s.requested_by ?? '—', s.requested_seats, REQUEST_STATUS[s.status] ?? s.status])}
          />
        </ReportSection>
      )}

      <ReportSection
        title="Auditoria"
        note={data.audit_total > data.audit.length ? `${data.audit.length} mais recentes de ${data.audit_total}` : `${data.audit_total} registros`}
      >
        <ReportTable
          head={['Data', 'Ação', 'Quem', 'Sobre', 'Equipe']}
          rows={data.audit.map((a) => [dateTime(a.created_at), AUDIT_ACTIONS[a.action] ?? a.action, a.actor ?? '—', a.target ?? '—', a.team ?? '—'])}
          empty="Nenhum registro no período."
        />
      </ReportSection>
    </>
  );
}

/** Relatório da Administração geral: equipes, adesões, pedidos, acessos e auditoria. */
export default function AdminReportTab({ token }: { token: string }) {
  const [preset, setPreset] = useState<PeriodPreset>('season');
  const [fromInput, setFromInput] = useState(() => toDateInput(presetPeriod('season', new Date()).from));
  const [toInput, setToInput] = useState(() => toDateInput(Date.now()));
  const [includeViews, setIncludeViews] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ data: AdminReportData; period: ReportPeriod } | null>(null);
  const { print, portal } = usePrint();
  const [season] = useState(() => seasonOf(new Date()));

  async function generate() {
    const period = preset === 'custom' ? customPeriod(fromInput, toInput) : presetPeriod(preset, new Date());
    if (!period) {
      setError('Confira as datas: a data final precisa ser igual ou depois da inicial.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await adminReport(token, new Date(period.from), new Date(period.to), includeViews);
      setResult({ data, period });
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível gerar o relatório.'));
    } finally {
      setLoading(false);
    }
  }

  function csv(kind: 'teams' | 'requests' | 'audit') {
    if (!result) return;
    const { data } = result;
    const stamp = fileSlug(`${toDateInput(result.period.from)}-a-${toDateInput(result.period.to - 1)}`);
    if (kind === 'teams') {
      downloadFile(
        toCSV(
          ['equipe', 'ftc', 'instituicao', 'cidade', 'situacao', 'entrou_em', 'aprovada_por', 'tecnico', 'estudantes', 'estudantes_ativos', 'vagas', 'robos', 'acessos_no_periodo', 'pessoas_no_periodo', 'ultimo_acesso'],
          data.teams.map((t) => [t.name, t.ftc_number, t.institution, t.city, TEAM_STATUS[t.status], t.created_at, t.approved_by, t.tecnico, t.students, t.students_active, t.seat_limit, t.robots, t.accesses, t.active_users, t.last_access])
        ),
        `ironlab-equipes-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    } else if (kind === 'requests') {
      downloadFile(
        toCSV(
          ['recebido_em', 'equipe', 'ftc', 'instituicao', 'cidade', 'uf', 'responsavel', 'situacao', 'analisado_em', 'analisado_por', 'motivo'],
          data.requests.map((r) => [r.created_at, r.team_name, r.ftc_number, r.institution, r.city, r.state, r.contact_name, REQUEST_STATUS[r.status], r.reviewed_at, r.reviewed_by, r.review_note])
        ),
        `ironlab-pedidos-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    } else {
      downloadFile(
        toCSV(
          ['data_hora', 'acao', 'codigo', 'quem', 'sobre', 'equipe', 'detalhes'],
          data.audit.map((a) => [a.created_at, AUDIT_ACTIONS[a.action] ?? a.action, a.action, a.actor, a.target, a.team, a.after_state ? JSON.stringify(a.after_state) : ''])
        ),
        `ironlab-auditoria-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
    }
  }

  const doc = result ? (
    <ReportDocument
      kind="Relatório da Administração geral"
      title="IRONLab · visão geral"
      subtitle="Equipes, adesões, acessos e auditoria"
      period={result.period}
      generatedAt={Date.parse(result.data.generated_at)}
      generatedBy={result.data.generated_by}
      meta={[['Consultas da administração', includeViews ? 'Incluídas' : 'Fora da auditoria']]}
    >
      <AdminReportBody data={result.data} period={result.period} />
    </ReportDocument>
  ) : null;

  return (
    <div className="admin__report">
      <div className="report-controls">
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
        <label className="check">
          <input type="checkbox" checked={includeViews} onChange={(e) => setIncludeViews(e.target.checked)} />
          Incluir as consultas da administração na auditoria
        </label>
        <div className="button-row">
          <button type="button" className="btn btn--primary" disabled={loading} onClick={() => void generate()}>
            {loading ? <LoaderCircle className="spinner" /> : null} {result ? 'Gerar de novo' : 'Gerar relatório'}
          </button>
          <button type="button" className="btn" disabled={!result} onClick={print}>
            <Printer /> Gerar PDF
          </button>
        </div>
      </div>
      {result && (
        <div className="button-row">
          <span className="field__label">CSV (Excel):</span>
          <button type="button" className="btn btn--sm" onClick={() => csv('teams')}>
            <FileDown /> Equipes
          </button>
          <button type="button" className="btn btn--sm" onClick={() => csv('requests')}>
            <FileDown /> Pedidos
          </button>
          <button type="button" className="btn btn--sm" onClick={() => csv('audit')}>
            <FileDown /> Auditoria
          </button>
        </div>
      )}
      <p className="muted small">
        Sem e-mails, telefones nem IPs: o relatório pode ser impresso e repassado. Cada geração fica registrada na auditoria.
      </p>
      {error && <p className="auth-form__notice auth-form__notice--danger">{error}</p>}
      {doc && <div className="report-preview">{doc}</div>}
      {doc && portal(doc)}
    </div>
  );
}
