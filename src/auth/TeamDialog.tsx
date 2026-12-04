import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { LoaderCircle, PlusCircle, RefreshCw, Search, Trash2, UserPlus } from 'lucide-react';
import Dialog from '../components/ui/Dialog';
import { useConfirm, useToast } from '../components/ui/feedbackContext';
import { normalizeSearch } from '../lib/format';
import { fetchMe, ROLE_LABELS, type Profile, type Team } from './authApi';
import { initials } from './AuthContext';
import MapThemeEditor from './MapThemeEditor';
import { deleteMember, inviteStudent, listTeamMembers, requestMoreSeats, resendInvite, setStudentActive, type TeamMember } from './teamApi';

type Props = {
  token: string;
  me: Profile;
  team: Team;
  onClose: () => void;
  /** Equipe atualizada no servidor (vagas, cores do mapa): o app passa a usar estes dados. */
  onTeamChanged?: (team: Team) => void;
};

/**
 * "Minha equipe". Técnico: convida, suspende e exclui estudantes e pede mais
 * vagas. Estudante: consulta (nomes e papéis). As regras valem no servidor;
 * a interface só evita cliques inválidos.
 */
export default function TeamDialog({ token, me, team: initialTeam, onClose, onTeamChanged }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const isTecnico = me.role === 'tecnico';
  const [team, setTeam] = useState<Team>(initialTeam);
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [invite, setInvite] = useState({ name: '', email: '' });
  const [inviting, setInviting] = useState(false);
  const [seatForm, setSeatForm] = useState<{ seats: string; note: string } | null>(null);

  const applyTeam = useCallback(
    (next: Team) => {
      setTeam(next);
      onTeamChanged?.(next);
    },
    [onTeamChanged]
  );

  const load = useCallback(async () => {
    setError('');
    try {
      const [rows, fresh] = await Promise.all([listTeamMembers(token), fetchMe(token)]);
      setMembers(rows);
      if (fresh.team) applyTeam(fresh.team);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a equipe.');
    }
  }, [token, applyTeam]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTeamMembers(token), fetchMe(token)])
      .then(([rows, fresh]) => {
        if (cancelled) return;
        setMembers(rows);
        if (fresh.team) applyTeam(fresh.team);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Não foi possível carregar a equipe.');
      });
    return () => {
      cancelled = true;
    };
  }, [token, applyTeam]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return (members ?? []).filter((m) => !q || normalizeSearch(`${m.display_name} ${m.email ?? ''}`).includes(q));
  }, [members, query]);

  const seatsUsed = members ? members.filter((m) => m.role === 'estudante').length : team.seats_used;
  const full = seatsUsed >= team.seat_limit;

  async function toggle(member: TeamMember) {
    setBusyId(member.id);
    try {
      await setStudentActive(token, member.id, !member.active);
      setMembers((list) => list?.map((m) => (m.id === member.id ? { ...m, active: !m.active } : m)) ?? list);
      toast({ title: member.active ? `${member.display_name} suspenso` : `${member.display_name} reativado`, tone: 'success' });
    } catch (err) {
      toast({ title: 'Alteração não aplicada', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  }

  async function resend(member: TeamMember) {
    if (!member.email) return;
    setBusyId(member.id);
    try {
      await resendInvite(token, member.email);
      toast({ title: 'Convite reenviado', description: member.email, tone: 'success' });
    } catch (err) {
      toast({ title: 'Convite não reenviado', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  }

  async function remove(member: TeamMember) {
    const ok = await confirm({
      title: `Excluir ${member.display_name}?`,
      description:
        'A conta será removida permanentemente e a vaga ficará livre. Os registros de manutenção feitos por essa pessoa continuam no histórico. Para apenas bloquear o acesso, use Suspender.',
      confirmLabel: 'Excluir permanentemente',
      tone: 'danger',
      requireText: member.display_name,
    });
    if (!ok) return;
    setBusyId(member.id);
    try {
      await deleteMember(token, member.id);
      setMembers((list) => list?.filter((m) => m.id !== member.id) ?? list);
      toast({ title: 'Estudante excluído', description: member.display_name, tone: 'success' });
    } catch (err) {
      toast({ title: 'Não foi possível excluir', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  }

  async function sendInvite(event: FormEvent) {
    event.preventDefault();
    setInviting(true);
    try {
      await inviteStudent(token, { email: invite.email.trim(), display_name: invite.name.trim() });
      toast({ title: 'Convite enviado', description: `${invite.email.trim()} vai receber um e-mail para definir a senha.`, tone: 'success' });
      setInvite({ name: '', email: '' });
      void load();
    } catch (err) {
      toast({ title: 'Convite não enviado', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    } finally {
      setInviting(false);
    }
  }

  async function sendSeatRequest(event: FormEvent) {
    event.preventDefault();
    if (!seatForm) return;
    try {
      await requestMoreSeats(token, Number(seatForm.seats), seatForm.note.trim());
      toast({ title: 'Pedido de vagas enviado', description: 'A Administração do IRONLab vai analisar.', tone: 'success' });
      setSeatForm(null);
    } catch (err) {
      toast({ title: 'Pedido não enviado', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    }
  }

  return (
    <Dialog
      title={`${team.name} · FTC ${team.ftc_number}`}
      description={`${seatsUsed} de ${team.seat_limit} vagas de estudante ocupadas.`}
      size="lg"
      onClose={onClose}
      headerAction={
        <button type="button" className="icon-btn" aria-label="Atualizar lista" title="Atualizar lista" onClick={() => void load()}>
          <RefreshCw />
        </button>
      }
    >
      <div className="members">
        {error && (
          <p className="auth-form__notice auth-form__notice--danger" role="alert">
            {error}
          </p>
        )}

        <div className="seat-meter" aria-label={`${seatsUsed} de ${team.seat_limit} vagas ocupadas`}>
          <span style={{ width: `${team.seat_limit ? Math.min(100, (seatsUsed / team.seat_limit) * 100) : 100}%` }} />
        </div>

        <div className="members__toolbar">
          <div className="input-group members__search">
            <Search className="members__search-icon" aria-hidden="true" />
            <input
              className="input"
              placeholder={isTecnico ? 'Buscar por nome ou e-mail' : 'Buscar por nome'}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Buscar integrantes"
            />
          </div>
        </div>

        {!members && !error && (
          <p className="muted members__loading">
            <LoaderCircle className="spinner" /> Carregando…
          </p>
        )}

        {members && (
          <ul className="members__list">
            {filtered.map((member) => {
              const manageable = isTecnico && member.role === 'estudante';
              const busy = busyId === member.id;
              return (
                <li key={member.id} className={`member${member.active ? '' : ' member--suspended'}`}>
                  <span className="avatar" aria-hidden="true">
                    {initials(member.display_name)}
                  </span>
                  <div className="member__who">
                    <strong>
                      {member.display_name}
                      {member.id === me.id && <span className="pill">você</span>}
                      {member.pending && <span className="pill pill--warn">convite pendente</span>}
                    </strong>
                    <small>
                      {ROLE_LABELS[member.role]}
                      {member.email ? ` · ${member.email}` : ''}
                      {member.active ? '' : ' · acesso suspenso'}
                    </small>
                  </div>
                  {manageable && (
                    <div className="member__actions">
                      {member.pending && (
                        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => void resend(member)} title="O convite expira em 7 dias sem uso">
                          Reenviar convite
                        </button>
                      )}
                      <button type="button" className="btn btn--sm" disabled={busy} onClick={() => void toggle(member)}>
                        {member.active ? 'Suspender' : 'Reativar'}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--sm member__delete"
                        aria-label={`Excluir ${member.display_name}`}
                        title="Excluir permanentemente"
                        disabled={busy}
                        onClick={() => void remove(member)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
            {!filtered.length && <li className="muted members__empty">Nenhum integrante encontrado.</li>}
          </ul>
        )}

        {isTecnico && (
          <form className="members__invite" onSubmit={sendInvite}>
            <h3 className="section-title">
              Convidar estudante{' '}
              <small>
                {full
                  ? 'Todas as vagas estão ocupadas. Peça mais vagas à Administração.'
                  : 'Antes de convidar um menor de idade, confirme a autorização dos pais com a escola. O convite chega por e-mail.'}
              </small>
            </h3>
            <div className="members__invite-grid members__invite-grid--two">
              <input
                className="input"
                required
                maxLength={120}
                placeholder="Nome"
                aria-label="Nome do estudante"
                value={invite.name}
                disabled={full}
                onChange={(event) => setInvite((v) => ({ ...v, name: event.target.value }))}
              />
              <input
                className="input"
                required
                type="email"
                placeholder="E-mail do estudante"
                aria-label="E-mail do estudante"
                value={invite.email}
                disabled={full}
                onChange={(event) => setInvite((v) => ({ ...v, email: event.target.value }))}
              />
              <button type="submit" className="btn btn--primary" disabled={inviting || full} title={full ? 'Peça mais vagas à Administração' : undefined}>
                {inviting ? <LoaderCircle className="spinner" /> : <UserPlus />}
                Convidar
              </button>
            </div>
          </form>
        )}

        {isTecnico &&
          (seatForm ? (
            <form className="members__invite" onSubmit={sendSeatRequest}>
              <h3 className="section-title">Pedir mais vagas</h3>
              <div className="members__invite-grid members__invite-grid--two">
                <input
                  className="input"
                  required
                  type="number"
                  min={1}
                  max={200}
                  placeholder="Quantas vagas a mais"
                  aria-label="Quantidade de vagas"
                  value={seatForm.seats}
                  onChange={(event) => setSeatForm((f) => f && { ...f, seats: event.target.value })}
                />
                <input
                  className="input"
                  maxLength={500}
                  placeholder="Motivo (opcional)"
                  aria-label="Motivo"
                  value={seatForm.note}
                  onChange={(event) => setSeatForm((f) => f && { ...f, note: event.target.value })}
                />
                <button type="submit" className="btn btn--primary">
                  Enviar pedido
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={() => setSeatForm({ seats: '', note: '' })}>
              <PlusCircle /> Pedir mais vagas
            </button>
          ))}

        <MapThemeEditor
          key={JSON.stringify(team.map_theme ?? null)}
          token={token}
          team={team}
          canEdit={isTecnico}
          onSaved={applyTeam}
        />
      </div>
    </Dialog>
  );
}
