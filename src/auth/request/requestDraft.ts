/**
 * Rascunho do pedido de adesão, salvo só neste dispositivo para não perder o
 * preenchimento. Termos aceitos e declarações não são guardados: precisam ser
 * marcados de novo no envio.
 */
import type { TeamRequestInput } from '../../../supabase/functions/_shared/teamRequest';
import { readJSON, removeKey, writeJSON } from '../../lib/storage';

export const DRAFT_KEY = 'ironlab.teamRequest.draft.v1';

export type RequestDraft = Partial<TeamRequestInput>;

export function loadDraft(): RequestDraft {
  const value = readJSON<unknown>(DRAFT_KEY, {});
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as RequestDraft;
}

export function saveDraft(draft: RequestDraft): void {
  const { declarations: _declarations, termsVersions: _terms, ...rest } = draft;
  writeJSON(DRAFT_KEY, rest);
}

export function clearDraft(): void {
  removeKey(DRAFT_KEY);
}
