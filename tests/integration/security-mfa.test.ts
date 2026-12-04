/**
 * Segurança com o Supabase Auth de verdade: registro de aparelho ligado à sessão
 * (claim session_id), verificação em duas etapas (TOTP) com o nível aal2 no JWT,
 * renovação mantendo o nível e aparelho desconectado perdendo a sessão.
 * Requer o Supabase local (`npm run db:start`) com TOTP habilitado no config.toml.
 */
import { createHmac } from 'node:crypto';
import { execSync } from 'node:child_process';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';

function status(): string {
  try {
    return execSync('supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return execSync('npx -y supabase@2 status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  }
}

const env = Object.fromEntries(
  status()
    .split('\n')
    .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .map((m) => [m[1], m[2]]),
);
const API = env.API_URL;
const ANON = env.ANON_KEY;
const SERVICE = env.SERVICE_ROLE_KEY;
const DB_URL = process.env.DB_URL ?? env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const admin = new pg.Client({ connectionString: DB_URL });
const tag = Date.now();
const email = `seg-${tag}@teste.dev`;
const password = `Senha-${tag}-segura`;
let userId = '';
let teamId = '';

type Session = { access_token: string; refresh_token: string };

/** RFC 6238 (TOTP, SHA-1, 6 dígitos, 30 s) para gerar o código como o aplicativo autenticador. */
function totp(secret: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of secret.replace(/=+$/, '').toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) continue;
    value = ((value << 5) | index) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hmac = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

function claims(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>;
}

async function auth(path: string, init: { method?: string; token?: string; body?: unknown } = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${API}/auth/v1/${path}`, {
    method: init.method ?? 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${init.token ?? ANON}`, 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? (JSON.parse(text) as Record<string, unknown>) : {} };
}

async function login(): Promise<Session> {
  const { status: code, body } = await auth('token?grant_type=password', { body: { email, password } });
  expect(code).toBe(200);
  return body as unknown as Session;
}

async function rpc(token: string, fn: string, args: Record<string, unknown> = {}): Promise<{ status: number; body: Record<string, unknown> & { hint?: string } }> {
  const res = await fetch(`${API}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}

const checkin = (token: string, key: string, label: string) => rpc(token, 'iron_device_checkin', { p_key: key, p_label: label, p_app: 'web' });

beforeAll(async () => {
  await admin.connect();
  const team = await admin.query<{ id: string }>(
    `insert into public.iron_teams (name, ftc_number, institution, city, seat_limit, device_limit)
     values ('Equipe Segurança', $1, 'Escola', 'Cidade', 5, 2) returning id`,
    [600000 + (tag % 90000)],
  );
  teamId = team.rows[0].id;
  const res = await fetch(`${API}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  userId = ((await res.json()) as { id: string }).id;
  await admin.query(
    `insert into public.profiles (id, display_name, role, active, team_id) values ($1, 'Técnica Segura', 'tecnico', true, $2)
     on conflict (id) do update set role = 'tecnico', active = true, team_id = excluded.team_id`,
    [userId, teamId],
  );
  await admin.query(
    `insert into public.iron_terms_acceptances (user_id, terms_version_id)
     select $1, v.id from public.iron_terms_versions v where v.active and v.kind = any (public.iron_required_kinds('tecnico'))
     on conflict do nothing`,
    [userId],
  );
});

afterAll(async () => {
  await admin.query('delete from auth.users where id = $1', [userId]);
  await admin.query('delete from public.audit_logs where team_id = $1 or target_id = $2', [teamId, userId]);
  await admin.query('delete from public.iron_teams where id = $1', [teamId]);
  await admin.end();
});

it('aparelhos, verificação em duas etapas e sessões com o Supabase Auth real', async () => {
  // 1. Login (aal1) com session_id no JWT: o aparelho fica ligado à sessão.
  const first = await login();
  expect(claims(first.access_token).session_id).toEqual(expect.any(String));
  expect(claims(first.access_token).aal).toBe('aal1');
  expect((await checkin(first.access_token, 'a'.repeat(43), 'Windows · Chrome')).body.status).toBe('ok');
  expect((await rpc(first.access_token, 'iron_team_members')).status).toBe(200);

  // 2. Segundo aparelho entra; o terceiro esbarra no limite da equipe (2).
  const second = await login();
  expect((await checkin(second.access_token, 'b'.repeat(43), 'Android · Chrome')).body.status).toBe('ok');
  const third = await login();
  const barred = await checkin(third.access_token, 'c'.repeat(43), 'iPhone · Safari');
  expect(barred.body.status).toBe('limit');
  expect((barred.body.devices as unknown[]).length).toBe(2);

  // 3. Desconectar o segundo aparelho apaga a sessão dele: o refresh token morre.
  const devices = (await rpc(first.access_token, 'iron_my_devices')).body.devices as { id: string; label: string }[];
  const android = devices.find((d) => d.label === 'Android · Chrome');
  expect((await rpc(first.access_token, 'iron_revoke_my_device', { p_device: android?.id })).status).toBeLessThan(300);
  const dead = await auth('token?grant_type=refresh_token', { body: { refresh_token: second.refresh_token } });
  expect(dead.status).toBeGreaterThanOrEqual(400);
  const revoked = await rpc(second.access_token, 'iron_team_members');
  expect(revoked.status).toBe(403);
  expect(revoked.body.hint).toBe('device_revoked');
  // Com a vaga livre, o terceiro aparelho entra.
  expect((await checkin(third.access_token, 'c'.repeat(43), 'iPhone · Safari')).body.status).toBe('ok');

  // 4. Ativa a verificação em duas etapas: o código confirmado eleva a sessão para aal2.
  const enroll = await auth('factors', { token: first.access_token, body: { factor_type: 'totp', friendly_name: 'Teste', issuer: 'IRONLab' } });
  expect(enroll.status).toBe(200);
  const factorId = enroll.body.id as string;
  const secret = (enroll.body.totp as { secret: string }).secret;
  const challenge = await auth(`factors/${factorId}/challenge`, { token: first.access_token, body: {} });
  const wrong = await auth(`factors/${factorId}/verify`, {
    token: first.access_token,
    body: { challenge_id: challenge.body.id, code: totp(secret) === '000000' ? '111111' : '000000' },
  });
  expect(wrong.status).toBeGreaterThanOrEqual(400);
  const challenge2 = await auth(`factors/${factorId}/challenge`, { token: first.access_token, body: {} });
  const verified = await auth(`factors/${factorId}/verify`, { token: first.access_token, body: { challenge_id: challenge2.body.id, code: totp(secret) } });
  expect(verified.status).toBe(200);
  const strong = verified.body as unknown as Session;
  expect(claims(strong.access_token).aal).toBe('aal2');
  expect(claims(strong.access_token).session_id).toBe(claims(first.access_token).session_id);

  // A sessão antiga (aal1) é recusada pelas funções do app; a nova funciona.
  const pending = await rpc(first.access_token, 'iron_team_members');
  expect(pending.status).toBe(403);
  expect(pending.body.hint).toBe('mfa_required');
  expect((await rpc(strong.access_token, 'iron_team_members')).status).toBe(200);
  const me = await rpc(strong.access_token, 'iron_me');
  expect(me.body.security).toEqual({ mfa: true, aal: 'aal2' });

  // A renovação mantém o nível aal2; o aparelho continua o mesmo.
  const renewed = await auth('token?grant_type=refresh_token', { body: { refresh_token: strong.refresh_token } });
  expect(renewed.status).toBe(200);
  expect(claims(renewed.body.access_token as string).aal).toBe('aal2');
  expect((await checkin(renewed.body.access_token as string, 'a'.repeat(43), 'Windows · Chrome')).body.status).toBe('ok');

  // Novo login só com a senha: iron_me pede o código e o registro do aparelho espera.
  const fresh = await login();
  expect((await rpc(fresh.access_token, 'iron_me')).body.security).toEqual({ mfa: true, aal: 'aal1' });
  expect((await checkin(fresh.access_token, 'd'.repeat(43), 'Linux · Firefox')).body.hint).toBe('mfa_required');
  const audit = await admin.query<{ action: string }>(`select action from public.audit_logs where target_id = $1 and action = 'mfa.enable'`, [userId]);
  expect(audit.rows).toHaveLength(1);

  // 5. Desativar exige aal2; depois disso, a senha volta a bastar.
  expect((await auth(`factors/${factorId}`, { method: 'DELETE', token: fresh.access_token })).status).toBeGreaterThanOrEqual(400);
  const removed = await auth(`factors/${factorId}`, { method: 'DELETE', token: renewed.body.access_token as string });
  expect(removed.status).toBe(200);
  const again = await login();
  expect((await rpc(again.access_token, 'iron_me')).body.security).toEqual({ mfa: false, aal: 'aal1' });

  // 6. "Sair" libera a vaga do aparelho e encerra só aquela sessão.
  expect((await rpc(renewed.body.access_token as string, 'iron_device_signout')).status).toBeLessThan(300);
  const logout = await fetch(`${API}/auth/v1/logout?scope=local`, {
    method: 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${renewed.body.access_token as string}` },
  });
  expect(logout.status).toBe(204);
  const remaining = await admin.query<{ n: number }>(
    `select count(*)::int as n from public.iron_devices where user_id = $1 and revoked_at is null`,
    [userId],
  );
  expect(remaining.rows[0].n).toBe(1);
});
