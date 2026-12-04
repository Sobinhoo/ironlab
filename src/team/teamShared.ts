/**
 * Funções comuns às áreas da equipe (Tarefas, Diário e Trilha): chave da cópia
 * local, mensagens de erro e a lista de integrantes.
 */
import { useMemo } from 'react';
import { AuthError, NetworkError } from '../auth/authApi';
import { useAuth, type AuthContextValue } from '../auth/AuthContext';
import { listTeamMembers, type TeamMember } from '../auth/teamApi';
import { useServerData } from './useServerData';

/** Chave da cópia local: separa conta e equipe. */
export function cacheKeyFor(auth: Pick<AuthContextValue, 'profile' | 'team'>, name: string): string {
  return `${name}.${auth.profile.id}.${auth.team?.id ?? 'sem-equipe'}`;
}

/** Texto para a pessoa a partir de um erro do servidor. */
export function errorText(error: unknown): string {
  if (error instanceof NetworkError) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  if (error instanceof AuthError || error instanceof Error) return error.message;
  return 'Algo deu errado. Tente de novo.';
}

/** Outra pessoa salvou antes (o servidor recusou a versão antiga). */
export function isConflict(error: unknown): boolean {
  return error instanceof AuthError && error.hint === 'conflict';
}

/**
 * Integrantes da equipe em ordem alfabética; `members` são os ativos, inclusive
 * quem ainda não entrou pela primeira vez (convite pendente).
 */
export function useTeamMembers(): { members: TeamMember[]; all: TeamMember[] } {
  const auth = useAuth();
  const result = useServerData<TeamMember[]>({
    cacheKey: cacheKeyFor(auth, 'members'),
    token: auth.accessToken,
    load: listTeamMembers,
    intervalMs: 120_000,
    // O e-mail não precisa ficar guardado no aparelho.
    trimCache: (rows) => rows.map((member) => ({ ...member, email: undefined })),
  });
  return useMemo(() => {
    const all = [...(result.data ?? [])].sort((a, b) => a.display_name.localeCompare(b.display_name, 'pt-BR'));
    return { all, members: all.filter((member) => member.active) };
  }, [result.data]);
}
