import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, LoaderCircle, Pause, Play, Save, UserPlus } from 'lucide-react';
import { useConfirm, useToast } from '../components/ui/feedbackContext';
import { ROLE_LABELS } from '../auth/authApi';
import { initials } from '../auth/AuthContext';
import {
  inviteTecnico,
  listTeams,
  listUnassigned,
  setProfileActive,
  setSeatLimit,
  setTeamStatus,
  teamDetail,
  transferMember,
  type AdminTeam,
  type TeamDetail,
  type UnassignedAccount,
} from '../auth/adminApi';
import { AUDIT_ACTIONS, dateTime, errorMessage } from './format';

function TransferControl({
  teams,
  onTransfer,
}: {
  teams: AdminTeam[];
  onTransfer: (teamId: string, role: 'tecnico' | 'estudante') => void;
}) {
  const [team, setTeam] = useState('');
  const [role, setRole] = useState<'tecnico' | 'estudante'>('estudante');
  return (
    <span className="admin__transfer">
      <select className="select" aria-label="Equipe de destino" value={team} onChange={(e) => setTeam(e.target.value)}>
        <option value="">Mover para…</option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name} · FTC {t.ftc_number}
          </option>
        ))}
      </select>
      <select className="select" aria-label="Papel" value={role} onChange={(e) => setRole(e.target.value as 'tecnico' | 'estudante')}>
        <option value="estudante">Estudante</option>
        <option value="tecnico">Técnico</option>
      </select>
      <button type="button" className="btn btn--sm" disabled={!team} onClick={() => onTransfer(team, role)}>
        Mover
      </button>
    </span>
  );
}

/** Equipes, vagas, situação, membros e contas sem equipe. */
export default function TeamsTab({ token }: { token: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [teams, setTeams] = useState<AdminTeam[] | null>(null);
  const [unassigned, setUnassigned] = useState<UnassignedAccount[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<TeamDetail | null>(null);
  const [limit, setLimit] = useState('');
  const [invite, setInvite] = useState({ name: '', email: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTeams(token), listUnassigned(token)])
      .then(([rows, loose]) => {
        if (cancelled) return;
        setTeams(rows);
        setUnassigned(loose);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err, 'Não foi possível carregar as equipes.'));
      });
    return () => {
      cancelled = true;
    };
  }, [token, reload]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    teamDetail(token, selected)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setLimit(String(d.team.seat_limit));
      })
      .catch((err: unknown) => {
        if (!cancelled) toast({ title: 'Equipe não carregada', description: errorMessage(err, ''), tone: 'danger' });
      });
    return () => {
      cancelled = true;
    };
  }, [token, selected, reload, toast]);

  async function act(run: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await run();
      toast({ title: success, tone: 'success' });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Ação não concluída', description: errorMessage(err, ''), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function toggleTeam() {
    if (!detail) return;
    const suspend = detail.team.status === 'active';
    if (suspend) {
      const ok = await confirm({
        title: `Suspender ${detail.team.name}?`,
        description: 'Todos os integrantes perdem o acesso até a reativação. Nenhum dado é apagado.',
        confirmLabel: 'Suspender equipe',
        tone: 'danger',
      });
      if (!ok) return;
    }
    await act(() => setTeamStatus(token, detail.team.id, suspend ? 'suspended' : 'active'), suspend ? 'Equipe suspensa' : 'Equipe reativada');
  }

  function sendInvite(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    void act(
      () => inviteTecnico(token, { email: invite.email.trim(), display_name: invite.name.trim(), team_id: detail.team.id }),
      'Convite de técnico enviado'
    ).then(() => setInvite({ name: '', email: '' }));
  }

  if (error) return <p className="auth-form__notice auth-form__notice--danger">{error}</p>;
  if (!teams) return <p className="muted"><LoaderCircle className="spinner" /> Carregando equipes…</p>;

  if (selected && detail && detail.team.id === selected) {
    const hasTecnico = detail.members.some((m) => m.role === 'tecnico' && m.active);
    return (
      <section className="admin__detail">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setSelected(null); setDetail(null); }}>
          <ArrowLeft /> Todas as equipes
        </button>
        <h3 className="section-title">
          {detail.team.name} · FTC {detail.team.ftc_number}{' '}
          <span className={`pill ${detail.team.status === 'active' ? 'pill--accent' : 'pill--warn'}`}>
            {detail.team.status === 'active' ? 'Ativa' : 'Suspensa'}
          </span>
        </h3>

        <div className="admin__actions">
          <label className="field admin__seats">
            <span className="field__label">Vagas ({detail.team.seats_used} ocupadas)</span>
            <input className="input" type="number" min={detail.team.seats_used} max={200} value={limit} onChange={(e) => setLimit(e.target.value)} />
          </label>
          <button type="button" className="btn" disabled={busy || Number(limit) === detail.team.seat_limit} onClick={() => void act(() => setSeatLimit(token, detail.team.id, Number(limit)), 'Limite de vagas atualizado')}>
            <Save /> Salvar vagas
          </button>
          <button type="button" className={`btn ${detail.team.status === 'active' ? 'btn--danger' : ''}`} disabled={busy} onClick={() => void toggleTeam()}>
            {detail.team.status === 'active' ? <><Pause /> Suspender equipe</> : <><Play /> Reativar equipe</>}
          </button>
        </div>

        <h4 className="admin__subtitle">Integrantes</h4>
        <ul className="members__list">
          {detail.members.map((m) => (
            <li key={m.id} className={`member${m.active ? '' : ' member--suspended'}`}>
              <span className="avatar" aria-hidden="true">
                {initials(m.display_name)}
              </span>
              <div className="member__who">
                <strong>{m.display_name}</strong>
                <small>{ROLE_LABELS[m.role]} · {m.email}{m.active ? '' : ' · suspenso'}{m.pending ? ' · convite pendente' : ''}</small>
              </div>
              <div className="member__actions">
                <button type="button" className="btn btn--sm" disabled={busy} onClick={() => void act(() => setProfileActive(token, m.id, !m.active), m.active ? 'Conta suspensa' : 'Conta reativada')}>
                  {m.active ? 'Suspender' : 'Reativar'}
                </button>
                <TransferControl teams={teams.filter((t) => t.id !== detail.team.id)} onTransfer={(team, role) => void act(() => transferMember(token, m.id, team, role), 'Conta transferida')} />
              </div>
            </li>
          ))}
        </ul>

        {!hasTecnico && (
          <form className="members__invite" onSubmit={sendInvite}>
            <h3 className="section-title">
              Convidar técnico <small>A equipe está sem técnico ativo.</small>
            </h3>
            <div className="members__invite-grid members__invite-grid--two">
              <input className="input" required maxLength={120} placeholder="Nome" aria-label="Nome do técnico" value={invite.name} onChange={(e) => setInvite((v) => ({ ...v, name: e.target.value }))} />
              <input className="input" required type="email" placeholder="E-mail" aria-label="E-mail do técnico" value={invite.email} onChange={(e) => setInvite((v) => ({ ...v, email: e.target.value }))} />
              <button type="submit" className="btn btn--primary" disabled={busy}>
                <UserPlus /> Convidar
              </button>
            </div>
          </form>
        )}

        <h4 className="admin__subtitle">Auditoria da equipe</h4>
        <ul className="admin__audit">
          {detail.audit.map((a) => (
            <li key={a.id}>
              <span>{dateTime(a.created_at)}</span>
              <strong>{AUDIT_ACTIONS[a.action] ?? a.action}</strong>
              <small>{[a.actor, a.target].filter(Boolean).join(' → ')}</small>
            </li>
          ))}
          {!detail.audit.length && <li className="muted">Sem registros.</li>}
        </ul>
      </section>
    );
  }

  return (
    <div className="admin__teams">
      <div className="admin__table-wrap">
        <table className="admin__table">
          <thead>
            <tr>
              <th>Equipe</th>
              <th>FTC</th>
              <th>Cidade</th>
              <th>Técnico</th>
              <th>Vagas</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((t) => (
              <tr key={t.id} onClick={() => setSelected(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(t.id)}>
                <td><strong>{t.name}</strong></td>
                <td>{t.ftc_number}</td>
                <td>{t.city}</td>
                <td>{t.tecnico?.display_name ?? <span className="pill pill--warn">sem técnico</span>}</td>
                <td>{t.seats_used}/{t.seat_limit}</td>
                <td>{t.status === 'active' ? 'Ativa' : <span className="pill pill--warn">Suspensa</span>}</td>
              </tr>
            ))}
            {!teams.length && (
              <tr>
                <td colSpan={6} className="muted">Nenhuma equipe aprovada ainda.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {unassigned.length > 0 && (
        <section>
          <h4 className="admin__subtitle">Contas sem equipe ({unassigned.length})</h4>
          <p className="subtle">Contas anteriores às equipes. Ficam bloqueadas até você atribuir uma equipe e um papel.</p>
          <ul className="members__list">
            {unassigned.map((u) => (
              <li key={u.id} className="member member--suspended">
                <span className="avatar" aria-hidden="true">
                  {initials(u.display_name)}
                </span>
                <div className="member__who">
                  <strong>{u.display_name}</strong>
                  <small>{u.email}</small>
                </div>
                <div className="member__actions">
                  <TransferControl teams={teams} onTransfer={(team, role) => void act(() => transferMember(token, u.id, team, role), 'Conta atribuída e reativada')} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
