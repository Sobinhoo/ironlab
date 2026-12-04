import { AGE_BANDS, CONTACT_RELATIONS, HARDWARE, INSTITUTION_AUTHORIZED, INSTITUTION_TYPES } from '../../supabase/functions/_shared/teamRequest';

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function label<T extends Record<string, string>>(map: T, key: string | null | undefined): string {
  return key && key in map ? map[key as keyof T] : key ?? '—';
}

export const LABELS = { AGE_BANDS, CONTACT_RELATIONS, HARDWARE, INSTITUTION_AUTHORIZED, INSTITUTION_TYPES };

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Nomes legíveis das ações registradas na auditoria. */
export const AUDIT_ACTIONS: Record<string, string> = {
  'team.approve': 'Equipe aprovada',
  'team.status': 'Situação da equipe alterada',
  'team.seat_limit': 'Limite de vagas alterado',
  'team.map_theme': 'Cores do mapa alteradas',
  'team_request.reject': 'Pedido de adesão recusado',
  'seat_request.create': 'Pedido de vagas',
  'seat_request.approve': 'Pedido de vagas aprovado',
  'seat_request.reject': 'Pedido de vagas recusado',
  'profile.invite': 'Convite enviado',
  'profile.delete': 'Conta excluída',
  'profile.active': 'Acesso suspenso/reativado',
  'profile.transfer': 'Conta transferida',
  'terms.accept': 'Termos aceitos',
  'terms.publish': 'Nova versão de termo',
  'profile.invite_expired': 'Convite expirado',
  'admin.view_team': 'Administração abriu a equipe',
  'admin.view_requests': 'Administração consultou pedidos',
  'admin.view_unassigned': 'Administração consultou contas sem equipe',
  'admin.report': 'Relatório da administração gerado',
};
