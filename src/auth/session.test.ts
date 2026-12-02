// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Me, Session } from './authApi';
import { OFFLINE_GRACE_MS, offlineProfileFor, readStoredSession, storeCachedProfile, storeSession } from './session';

const session: Session = { access_token: 'a', refresh_token: 'r', expires_at: 100, user: { id: 'u1', email: 'a@b.c' } };
const me: Me = {
  profile: { id: 'u1', display_name: 'Ana', role: 'estudante', active: true, protected: false },
  team: { id: 't1', name: 'IronHide', ftc_number: 12345, status: 'active', seat_limit: 10, seats_used: 4 },
  pending_terms: [],
};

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
  it('offline_allowed_within_grace: aceita a conta validada recentemente', () => {
    storeCachedProfile({ userId: 'u1', me, validatedAt: 1_000 });
    expect(offlineProfileFor(session, 1_000 + OFFLINE_GRACE_MS - 1)?.me.profile.display_name).toBe('Ana');
  });

  it('expira após o prazo, recusa outra conta e contas suspensas', () => {
    storeCachedProfile({ userId: 'u1', me, validatedAt: 0 });
    expect(offlineProfileFor(session, OFFLINE_GRACE_MS + 1)).toBeNull();
    storeCachedProfile({ userId: 'outra', me, validatedAt: 0 });
    expect(offlineProfileFor(session, 10)).toBeNull();
    storeCachedProfile({ userId: 'u1', me: { ...me, profile: { ...me.profile, active: false } }, validatedAt: 0 });
    expect(offlineProfileFor(session, 10)).toBeNull();
  });

  it('offline_denied_when_team_suspended', () => {
    storeCachedProfile({ userId: 'u1', me: { ...me, team: { ...me.team!, status: 'suspended' } }, validatedAt: 0 });
    expect(offlineProfileFor(session, 10)).toBeNull();
  });

  it('offline_denied_with_pending_terms', () => {
    const pending = [{ id: 'x', kind: 'uso' as const, version: '2.0', sha256: 'a' }];
    storeCachedProfile({ userId: 'u1', me: { ...me, pending_terms: pending }, validatedAt: 0 });
    expect(offlineProfileFor(session, 10)).toBeNull();
  });

  it('ignora o formato antigo do cache (antes das equipes)', () => {
    localStorage.setItem('ironlab.auth.profile.v2', JSON.stringify({ userId: 'u1', profile: me.profile, validatedAt: 0 }));
    expect(offlineProfileFor(session, 10)).toBeNull();
  });
});
