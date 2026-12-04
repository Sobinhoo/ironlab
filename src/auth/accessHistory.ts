/** Agrupamento do histórico de acessos e textos dos eventos de segurança (sem React, testável). */
import { userAgentSummary } from './device';
import type { AccessEntry, SecurityEvent } from './securityApi';

export type AccessGroup = {
  /** Acesso mais recente do grupo. */
  at: string;
  /** Primeiro acesso do grupo (igual a `at` quando há um só). */
  since: string;
  device: string;
  ip: string | null;
  current: boolean;
  count: number;
};

function sameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/**
 * Junta acessos seguidos do mesmo aparelho, mesma rede e mesmo dia (cada vez que
 * o app abre conta um acesso). A lista chega do mais recente para o mais antigo.
 */
export function groupAccesses(entries: AccessEntry[]): AccessGroup[] {
  const groups: AccessGroup[] = [];
  for (const entry of entries) {
    const device = entry.device ?? userAgentSummary(entry.user_agent);
    const last = groups[groups.length - 1];
    if (last && last.device === device && last.ip === entry.ip && sameDay(last.since, entry.at)) {
      last.since = entry.at;
      last.count += 1;
      last.current = last.current || entry.current;
      continue;
    }
    groups.push({ at: entry.at, since: entry.at, device, ip: entry.ip, current: entry.current, count: 1 });
  }
  return groups;
}

/** Detalhe curto de um evento de segurança (aparelho envolvido, quantidade…). */
export function eventDetail(event: SecurityEvent): string {
  const parts: string[] = [];
  const details = event.details ?? {};
  if (typeof details.label === 'string' && details.label) parts.push(details.label);
  if (typeof details.count === 'number') parts.push(`${details.count} ${details.count === 1 ? 'aparelho' : 'aparelhos'}`);
  if (typeof details.limit === 'number') parts.push(`limite de ${details.limit}`);
  if (!event.by_self) parts.push('pela Administração do IRONLab');
  return parts.join(' · ');
}
