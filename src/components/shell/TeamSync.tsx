import { CircleAlert, Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { initials } from '../../auth/AuthContext';
import { ROLE_LABELS, type Role } from '../../auth/authApi';
import type { TeamRobotState } from '../../app/useTeamRobot';
import { pluralize } from '../../lib/format';

const MAX_AVATARS = 3;

function describe(team: TeamRobotState): { tone: string; label: string; title: string; icon: 'ok' | 'busy' | 'off' | 'error' } {
  const status = team.status!;
  const pending = status.pending ? ` · ${pluralize(status.pending, 'alteração pendente', 'alterações pendentes')}` : '';
  switch (status.state) {
    case 'loading':
      return { tone: 'busy', label: 'Carregando', title: 'Buscando a versão da equipe…', icon: 'busy' };
    case 'sending':
    case 'pending':
      return { tone: 'busy', label: 'Enviando', title: `Enviando para a equipe${pending}`, icon: 'busy' };
    case 'offline':
      return {
        tone: 'off',
        label: status.pending ? `Offline · ${status.pending}` : 'Offline',
        title: `Sem conexão com o servidor. As edições ficam neste dispositivo e são enviadas ao reconectar${pending}. Clique para tentar agora.`,
        icon: 'off',
      };
    case 'error':
      return { tone: 'error', label: 'Erro', title: `${status.error ?? 'Não foi possível sincronizar.'} Clique para tentar de novo.`, icon: 'error' };
    default:
      return {
        tone: 'saved',
        label: 'Na equipe',
        title:
          team.channel === 'joined'
            ? 'Sincronizado com a equipe. Edições dos colegas aparecem em tempo real.'
            : 'Sincronizado com a equipe. Reconectando o tempo real…',
        icon: 'ok',
      };
  }
}

/** Situação da sincronização do robô da equipe e quem mais está nele. */
export function TeamSyncBadge({ team }: { team: TeamRobotState }) {
  if (!team.status) return null;
  const info = describe(team);
  const Icon = info.icon === 'ok' ? Cloud : info.icon === 'busy' ? RefreshCw : info.icon === 'off' ? CloudOff : CircleAlert;
  const actionable = info.icon === 'off' || info.icon === 'error';
  const extra = team.members.length - MAX_AVATARS;
  return (
    <span className="team-sync">
      <button
        type="button"
        className={`save-state save-state--${info.tone} team-sync__status`}
        title={info.title}
        aria-label={info.title}
        disabled={!actionable}
        onClick={team.retry}
      >
        <Icon aria-hidden="true" className={info.icon === 'busy' ? 'spin' : undefined} />
        <span>{info.label}</span>
      </button>
      {team.members.length > 0 && (
        <span className="presence" aria-label={`Também no robô: ${team.members.map((m) => m.name).join(', ')}`}>
          {team.members.slice(0, MAX_AVATARS).map((member) => (
            <span
              key={member.key}
              className="presence__avatar"
              title={`${member.name}${member.role in ROLE_LABELS ? ` (${ROLE_LABELS[member.role as Role]})` : ''} está neste robô`}
            >
              {initials(member.name)}
            </span>
          ))}
          {extra > 0 && <span className="presence__avatar presence__avatar--more">+{extra}</span>}
        </span>
      )}
    </span>
  );
}
