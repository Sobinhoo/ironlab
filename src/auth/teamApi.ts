/** Funções da equipe (técnico e estudantes). As regras são conferidas no servidor. */
import type { MapTheme } from '../app/mapTheme';
import { callFunction, emailRedirectTarget, rpc, type Role, type Team } from './authApi';

/** pending: convidado que ainda não entrou no IRONLab (o convite expira em 7 dias). */
export type TeamMember = { id: string; display_name: string; role: Role; active: boolean; pending: boolean; email?: string };

export function listTeamMembers(token: string): Promise<TeamMember[]> {
  return rpc<TeamMember[]>('iron_team_members', token);
}

export function setStudentActive(token: string, userId: string, active: boolean): Promise<void> {
  return rpc<void>('iron_set_student_active', token, { p_user: userId, p_active: active });
}

/** Técnico define as cores do mapa da equipe (null volta ao padrão IRONLab). Devolve a equipe atualizada. */
export function setMapTheme(token: string, theme: MapTheme | null): Promise<Team> {
  return rpc<Team>('iron_team_set_map_theme', token, { p_theme: theme });
}

export function requestMoreSeats(token: string, seats: number, note: string): Promise<string> {
  return rpc<string>('iron_request_more_seats', token, { p_seats: seats, p_note: note });
}

/** Técnico convida um estudante para a própria equipe (vagas conferidas no servidor). */
export async function inviteStudent(token: string, payload: { email: string; display_name: string }): Promise<void> {
  await callFunction('invite-member', token, { ...payload, role: 'estudante', redirect_to: emailRedirectTarget() });
}

/** Reenvia o convite de quem ainda não entrou (o link anterior pode ter expirado). */
export async function resendInvite(token: string, email: string): Promise<void> {
  await callFunction('invite-member', token, { email, resend: true, redirect_to: emailRedirectTarget() });
}

/** Exclusão permanente (técnico: só estudantes da própria equipe; admin geral: qualquer conta não protegida). */
export async function deleteMember(token: string, userId: string): Promise<void> {
  await callFunction('delete-member', token, { user_id: userId });
}
