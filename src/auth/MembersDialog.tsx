import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { LoaderCircle, RefreshCw, Search, Trash2, UserPlus } from 'lucide-react';
import Dialog from '../components/ui/Dialog';
import { useConfirm, useToast } from '../components/ui/feedbackContext';
import { normalizeSearch } from '../lib/format';
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  deleteMember,
  inviteMember,
  listProfiles,
  updateProfile,
  type Profile,
  type Role,
} from './authApi';
import { initials } from './AuthContext';

type Props = {
  token: string;
  me: Profile;
  onClose: () => void;
};

const ASSIGNABLE: Role[] = ['viewer', 'member', 'mentor', 'admin'];

/**
 * Gestão de integrantes. A autorização real está no banco (RLS + trigger
 * profile_guard) e nas Edge Functions; a interface apenas evita ações inválidas.
 */
export default function MembersDialog({ token, me, onClose }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const [members, setMembers] = useState<Profile[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [invite, setInvite] = useState({ name: '', email: '', role: 'member' as Role });
  const [inviting, setInviting] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setMembers(await listProfiles(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os integrantes.');
    }
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    listProfiles(token)
      .then((rows) => {
        if (!cancelled) setMembers(rows);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Não foi possível carregar os integrantes.');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return (members ?? []).filter((m) => !q || normalizeSearch(`${m.display_name} ${ROLE_LABELS[m.role]}`).includes(q));
  }, [members, query]);

  const activeCount = members?.filter((m) => m.active).length ?? 0;

  // Mesmas regras do banco: ninguém altera o proprietário nem a própria conta.
  function canManage(target: Profile): boolean {
    if (target.role === 'owner' || target.id === me.id) return false;
    return me.role === 'owner' || me.role === 'admin';
  }

  // Exclusão de administradores: somente o proprietário (regra da função delete-member).
  function canDelete(target: Profile): boolean {
    return canManage(target) && (me.role === 'owner' || target.role !== 'admin');
  }

  async function change(target: Profile, patch: Partial<Profile>, success: string) {
    setBusyId(target.id);
    try {
      await updateProfile(token, target.id, patch);
      setMembers((current) => current?.map((m) => (m.id === target.id ? { ...m, ...patch } : m)) ?? current);
      toast({ title: success, tone: 'success' });
    } catch (err) {
      toast({ title: 'Alteração não aplicada', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  }

  async function remove(target: Profile) {
    const ok = await confirm({
      title: `Excluir ${target.display_name}?`,
      description:
        'A conta será removida permanentemente do Supabase Auth, junto com o perfil. Esta ação não pode ser desfeita. Para apenas bloquear o acesso, use Suspender.',
      confirmLabel: 'Excluir permanentemente',
      tone: 'danger',
      requireText: target.display_name,
    });
    if (!ok) return;
    setBusyId(target.id);
    try {
      await deleteMember(token, target.id);
      setMembers((current) => current?.filter((m) => m.id !== target.id) ?? current);
      toast({ title: 'Integrante excluído', description: target.display_name, tone: 'success' });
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
      await inviteMember(token, { email: invite.email.trim(), display_name: invite.name.trim(), role: invite.role });
      toast({
        title: 'Convite enviado',
        description: `${invite.email.trim()} vai receber um e-mail para definir a senha.`,
        tone: 'success',
      });
      setInvite({ name: '', email: '', role: 'member' });
      void load();
    } catch (err) {
      toast({ title: 'Convite não enviado', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    } finally {
      setInviting(false);
    }
  }

  return (
    <Dialog
      title="Integrantes e acessos"
      description={
        members
          ? `${members.length} ${members.length === 1 ? 'conta' : 'contas'}, ${activeCount} ${activeCount === 1 ? 'ativa' : 'ativas'}.`
          : 'Carregando integrantes…'
      }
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

        <div className="members__toolbar">
          <div className="input-group members__search">
            <Search className="members__search-icon" aria-hidden="true" />
            <input
              className="input"
              placeholder="Buscar por nome ou função"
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
              const manageable = canManage(member);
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
                    </strong>
                    <small>{member.active ? ROLE_DESCRIPTIONS[member.role] : 'Acesso suspenso'}</small>
                  </div>
                  <select
                    className="select member__role"
                    aria-label={`Função de ${member.display_name}`}
                    value={member.role}
                    disabled={!manageable || busy}
                    onChange={(event) =>
                      void change(member, { role: event.target.value as Role }, `Função de ${member.display_name} atualizada`)
                    }
                  >
                    {member.role === 'owner' && <option value="owner">{ROLE_LABELS.owner}</option>}
                    {ASSIGNABLE.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                  <div className="member__actions">
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={!manageable || busy}
                      onClick={() =>
                        void change(
                          member,
                          { active: !member.active },
                          member.active ? `${member.display_name} suspenso` : `${member.display_name} reativado`
                        )
                      }
                    >
                      {member.active ? 'Suspender' : 'Reativar'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm member__delete"
                      aria-label={`Excluir ${member.display_name}`}
                      title={canDelete(member) ? 'Excluir permanentemente' : 'Sem permissão para excluir esta conta'}
                      disabled={!canDelete(member) || busy}
                      onClick={() => void remove(member)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </li>
              );
            })}
            {!filtered.length && <li className="muted members__empty">Nenhum integrante encontrado.</li>}
          </ul>
        )}

        <form className="members__invite" onSubmit={sendInvite}>
          <h3 className="section-title">
            Convidar integrante <small>O convite chega por e-mail; a pessoa define a própria senha.</small>
          </h3>
          <div className="members__invite-grid">
            <input
              className="input"
              required
              maxLength={120}
              placeholder="Nome"
              aria-label="Nome do integrante"
              value={invite.name}
              onChange={(event) => setInvite((v) => ({ ...v, name: event.target.value }))}
            />
            <input
              className="input"
              required
              type="email"
              placeholder="E-mail"
              aria-label="E-mail do integrante"
              value={invite.email}
              onChange={(event) => setInvite((v) => ({ ...v, email: event.target.value }))}
            />
            <select
              className="select"
              aria-label="Função"
              value={invite.role}
              onChange={(event) => setInvite((v) => ({ ...v, role: event.target.value as Role }))}
            >
              {ASSIGNABLE.filter((role) => role !== 'admin' || me.role === 'owner').map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn--primary" disabled={inviting}>
              {inviting ? <LoaderCircle className="spinner" /> : <UserPlus />}
              Convidar
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
