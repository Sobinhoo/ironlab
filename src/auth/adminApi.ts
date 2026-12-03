/** Funções da Administração geral. Todas exigem admin_geral no servidor. */
import { callFunction, emailRedirectTarget, rpc, type Role, type Team, type TermsKind } from './authApi';

export type TeamRequest = {
  kind: 'team';
  id: string;
  created_at: string;
  team_name: string;
  ftc_number: number;
  season: string;
  founded_year: number;
  institution: string;
  institution_type: string;
  city: string;
  state: string;
  expected_students: number;
  student_age_bands: string[];
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  contact_relation: string;
  contact_relation_other: string | null;
  institution_authorized: string;
  intended_use: string;
  hardware: string[];
  hardware_other: string | null;
  how_found: string | null;
  message: string | null;
  terms_versions: string[];
  declarations: string[];
  accepted_at: string;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
};

export type SeatRequest = {
  kind: 'seats';
  id: string;
  created_at: string;
  team: Team;
  requested_by_name: string | null;
  requested_seats: number;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected';
};

export type AdminTeam = Team & {
  city: string;
  institution: string;
  created_at: string;
  tecnico: { id: string; display_name: string } | null;
};

export type AuditEntry = {
  id: number;
  action: string;
  created_at: string;
  actor: string | null;
  target_id?: string | null;
  target: string | null;
  team?: string | null;
  before_state?: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
};

export type AdminMember = { id: string; display_name: string; email: string; role: Role; active: boolean; pending: boolean };
export type TeamDetail = { team: Team; members: AdminMember[]; audit: AuditEntry[] };

export function listRequests(token: string, status: 'pending' | 'approved' | 'rejected' = 'pending'): Promise<(TeamRequest | SeatRequest)[]> {
  return rpc('iron_admin_list_requests', token, { p_status: status });
}

export function rejectRequest(token: string, id: string, note: string): Promise<void> {
  return rpc('iron_admin_reject_request', token, { p_id: id, p_note: note });
}

export async function approveTeamRequest(token: string, id: string, seatLimit: number): Promise<string> {
  const result = await callFunction<{ team_id: string }>('approve-team-request', token, {
    request_id: id,
    seat_limit: seatLimit,
    redirect_to: emailRedirectTarget(),
  });
  return result.team_id;
}

export function resolveSeatRequest(token: string, id: string, approve: boolean, newLimit?: number): Promise<void> {
  return rpc('iron_admin_resolve_seat_request', token, { p_id: id, p_approve: approve, p_new_limit: newLimit ?? null });
}

export function listTeams(token: string): Promise<AdminTeam[]> {
  return rpc('iron_admin_list_teams', token);
}

export function teamDetail(token: string, teamId: string): Promise<TeamDetail> {
  return rpc('iron_admin_team_detail', token, { p_team: teamId });
}

export function setSeatLimit(token: string, teamId: string, limit: number): Promise<void> {
  return rpc('iron_admin_set_seat_limit', token, { p_team: teamId, p_limit: limit });
}

export function setTeamStatus(token: string, teamId: string, status: 'active' | 'suspended'): Promise<void> {
  return rpc('iron_admin_set_team_status', token, { p_team: teamId, p_status: status });
}

export function transferMember(token: string, userId: string, teamId: string, role: 'tecnico' | 'estudante'): Promise<void> {
  return rpc('iron_admin_transfer_member', token, { p_user: userId, p_team: teamId, p_role: role });
}

export function setProfileActive(token: string, userId: string, active: boolean): Promise<void> {
  return rpc('iron_admin_set_profile_active', token, { p_user: userId, p_active: active });
}

export function publishTerms(token: string, kind: TermsKind, version: string, body: string): Promise<string> {
  return rpc('iron_admin_publish_terms', token, { p_kind: kind, p_version: version, p_body: body });
}

export function listAudit(token: string, teamId?: string): Promise<AuditEntry[]> {
  return rpc('iron_admin_list_audit', token, { p_limit: 200, p_team: teamId ?? null });
}

/** Convida o técnico de uma equipe (troca de técnico). */
export async function inviteTecnico(token: string, payload: { email: string; display_name: string; team_id: string }): Promise<void> {
  await callFunction('invite-member', token, { ...payload, role: 'tecnico', redirect_to: emailRedirectTarget() });
}

export { deleteMember } from './teamApi';

export type UnassignedAccount = { id: string; display_name: string; email: string; role: Role; active: boolean; created_at: string };

/** Contas sem equipe (as antigas, bloqueadas na migração, aguardando atribuição). */
export function listUnassigned(token: string): Promise<UnassignedAccount[]> {
  return rpc('iron_admin_list_unassigned', token);
}

export type AdminReportTeam = {
  id: string;
  name: string;
  ftc_number: number;
  institution: string;
  city: string;
  status: 'active' | 'suspended';
  seat_limit: number;
  created_at: string;
  approved_by: string | null;
  tecnico: string | null;
  students: number;
  students_active: number;
  robots: number;
  accesses: number;
  active_users: number;
  last_access: string | null;
};

export type AdminReportRequest = {
  id: string;
  team_name: string;
  ftc_number: number;
  institution: string;
  city: string;
  state: string;
  contact_name: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
};

export type AdminReportSeatRequest = {
  id: string;
  team: string | null;
  requested_seats: number;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  requested_by: string | null;
};

export type AdminReportData = {
  generated_at: string;
  generated_by: string;
  from: string;
  to: string;
  teams: AdminReportTeam[];
  requests: AdminReportRequest[];
  seat_requests: AdminReportSeatRequest[];
  audit: AuditEntry[];
  audit_total: number;
};

/** Relatório da Administração geral de um período. A geração fica registrada na auditoria. */
export function adminReport(token: string, from: Date, to: Date, includeViews: boolean): Promise<AdminReportData> {
  return rpc('iron_admin_report', token, { p_from: from.toISOString(), p_to: to.toISOString(), p_include_views: includeViews });
}
