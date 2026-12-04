import { createContext, useContext } from 'react';
import type { Profile, Team } from './authApi';

export type AuthMode = 'online' | 'offline' | 'dev';

export type AuthContextValue = {
  profile: Profile;
  email: string | null;
  /** online: validado agora; offline: perfil em cache (sem internet); dev: sem Supabase. */
  mode: AuthMode;
  /** Equipe da conta (null para a Administração geral). */
  team: Team | null;
  isAdminGeral: boolean;
  isTecnico: boolean;
  signOut: () => void;
  /** "Minha equipe": técnico gerencia, estudante consulta. */
  openTeam: () => void;
  /** Painel da Administração geral. */
  openAdmin: () => void;
  /** Pedidos aguardando a Administração geral (0 para os demais). */
  pendingRequests: number;
  /** "Minha conta", opcionalmente numa aba (conta, segurança ou acessos). */
  openAccount: (tab?: 'conta' | 'seguranca' | 'acessos') => void;
  /** Token da sessão para as chamadas ao servidor (null no modo de desenvolvimento). */
  accessToken: string | null;
  /** Técnico ou Administração sem verificação em duas etapas: o app recomenda ativar. */
  securityNudge: boolean;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth precisa estar dentro de <AuthGate>.');
  return value;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return (first + last).toUpperCase();
}
