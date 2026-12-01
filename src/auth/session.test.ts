// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Session } from './authApi';
import { OFFLINE_GRACE_MS, offlineProfileFor, readStoredSession, storeCachedProfile, storeSession } from './session';

const session: Session = { access_token: 'a', refresh_token: 'r', expires_at: 100, user: { id: 'u1', email: 'a@b.c' } };
const profile = { id: 'u1', display_name: 'Ana', role: 'member' as const, active: true };

beforeEach(() => localStorage.clear());

describe('sessão local', () => {
  it('lê de volta apenas sessões bem formadas', () => {
    storeSession(session);
    expect(readStoredSession()).toEqual(session);
    localStorage.setItem('ironlab.auth.session.v1', '{"access_token":1}');
    expect(readStoredSession()).toBeNull();
  });
});

describe('acesso offline', () => {
  it('aceita o perfil validado recentemente da mesma conta', () => {
    storeCachedProfile({ userId: 'u1', profile, validatedAt: 1_000 });
    expect(offlineProfileFor(session, 1_000 + OFFLINE_GRACE_MS - 1)?.profile.display_name).toBe('Ana');
  });

  it('expira após o prazo, recusa outra conta e perfis suspensos', () => {
    storeCachedProfile({ userId: 'u1', profile, validatedAt: 0 });
    expect(offlineProfileFor(session, OFFLINE_GRACE_MS + 1)).toBeNull();
    storeCachedProfile({ userId: 'outra', profile, validatedAt: 0 });
    expect(offlineProfileFor(session, 10)).toBeNull();
    storeCachedProfile({ userId: 'u1', profile: { ...profile, active: false }, validatedAt: 0 });
    expect(offlineProfileFor(session, 10)).toBeNull();
  });
});
