/**
 * Peças de tela comuns às áreas da equipe (Tarefas, Diário e Trilha): quem pode
 * usar, aviso de conexão e responsável.
 */
import type { ReactNode } from 'react';
import { CloudOff, RefreshCw, TriangleAlert, UserRound } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { formatDateTime, formatRelative } from '../../lib/format';
import type { SyncState } from '../../team/useServerData';
import { EmptyState } from '../ui/primitives';

/**
 * Áreas que pertencem a uma equipe: fora de uma (Administração geral) ou sem
 * servidor (modo de desenvolvimento) aparece uma explicação no lugar.
 */
export function TeamWorkGate({
  title,
  icon,
  lead,
  children,
}: {
  title: string;
  icon: ReactNode;
  lead: string;
  children: ReactNode;
}) {
  const auth = useAuth();
  if (auth.mode === 'dev' || !auth.accessToken) {
    return (
      <div className="view">
        <ViewTitle title={title} lead={lead} />
        <EmptyState icon={icon} title="Disponível com a conta da equipe">
          Esta área guarda os dados no servidor do IRONLab para toda a equipe ver. Entre com a sua conta para usar.
        </EmptyState>
      </div>
    );
  }
  if (!auth.team) {
    return (
      <div className="view">
        <ViewTitle title={title} lead={lead} />
        <EmptyState icon={icon} title="Área de cada equipe">
          {auth.isAdminGeral
            ? 'A Administração geral não participa do trabalho das equipes. Cada equipe vê só o que é dela.'
            : 'Sua conta ainda não faz parte de uma equipe. Quando o técnico aprovar a sua entrada, esta área aparece.'}
        </EmptyState>
      </div>
    );
  }
  return <>{children}</>;
}

function ViewTitle({ title, lead }: { title: string; lead: string }) {
  return (
    <header className="view__header">
      <div>
        <h1 className="view__title">{title}</h1>
        <p className="view__lead">{lead}</p>
      </div>
    </header>
  );
}

/** Aviso de conexão: sem internet mostra a cópia do aparelho, só para consulta. */
export function SyncNotice({ data, what }: { data: SyncState; what: string }) {
  if (data.offline) {
    return (
      <div className="callout callout--warn sync-notice" role="status">
        <CloudOff />
        <span>
          <strong>Sem conexão com o servidor.</strong>{' '}
          {data.syncedAt
            ? `Mostrando ${what} como estava em ${formatDateTime(data.syncedAt)}, salvo neste aparelho. Para criar ou alterar, conecte-se à internet.`
            : `Ainda não há uma cópia de ${what} neste aparelho. Conecte-se à internet para carregar.`}
        </span>
        <button type="button" className="btn btn--sm sync-notice__action" onClick={() => void data.reload()}>
          Tentar de novo
        </button>
      </div>
    );
  }
  if (data.error) {
    return (
      <div className="callout callout--danger sync-notice" role="alert">
        <TriangleAlert />
        <span>{data.error}</span>
        <button type="button" className="btn btn--sm sync-notice__action" onClick={() => void data.reload()}>
          Tentar de novo
        </button>
      </div>
    );
  }
  return null;
}

/** "Atualizado há 2 min" com o botão de atualizar agora. */
export function SyncStamp({ data }: { data: SyncState }) {
  const relative = data.syncedAt ? formatRelative(data.syncedAt) : null;
  const label = !relative
    ? 'Carregando…'
    : /^(agora|há|ontem)/.test(relative)
      ? `Atualizado ${relative}`
      : `Atualizado em ${relative}`;
  return (
    <span className="sync-stamp">
      <span className="subtle small">{label}</span>
      <button
        type="button"
        className="icon-btn icon-btn--sm"
        aria-label="Atualizar agora"
        title="Atualizar agora (atualiza sozinho a cada 30 s)"
        onClick={() => void data.reload()}
      >
        <RefreshCw />
      </button>
    </span>
  );
}

/** Responsável: iniciais num círculo pequeno e o primeiro nome. */
export function MemberChip({ name }: { name: string | null }) {
  if (!name) {
    return (
      <span className="member-chip member-chip--empty">
        <UserRound aria-hidden="true" />
        Sem responsável
      </span>
    );
  }
  const parts = name.trim().split(/\s+/);
  const short = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
  return (
    <span className="member-chip" title={name}>
      <span className="member-chip__avatar" aria-hidden="true">
        {(parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '')}
      </span>
      {short}
    </span>
  );
}
