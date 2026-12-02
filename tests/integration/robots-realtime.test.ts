/**
 * Canal privado do robô no Realtime local: membro da equipe recebe as mudanças
 * publicadas pelo banco e vê quem está editando; alguém de outra equipe não entra.
 * Requer o Supabase local com o Realtime (`npm run db:start`).
 */
import { execSync } from 'node:child_process';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createRobotChannel, type ChannelState, type PresenceMember } from '../../src/sync/realtime';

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
const robotId = `robot-rt-${tag}`;
const created: string[] = [];
const teams: string[] = [];

async function createTeam(n: number): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.iron_teams (name, ftc_number, institution, city, seat_limit) values ($1, $2, 'E', 'C', 5) returning id`,
    [`RT ${n}`, 700000 + ((tag + n) % 90000)],
  );
  teams.push(rows[0].id);
  return rows[0].id;
}

async function member(teamId: string, i: number, name: string): Promise<{ id: string; token: string }> {
  const email = `rt-${tag}-${i}@teste.dev`;
  const password = `Senha-${tag}-${i}`;
  const res = await fetch(`${API}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  const user = (await res.json()) as { id: string };
  created.push(user.id);
  await admin.query(`insert into public.profiles (id, display_name, role, active, team_id) values ($1, $2, 'estudante', true, $3)
                     on conflict (id) do update set display_name = excluded.display_name, role = excluded.role, active = true, team_id = excluded.team_id`,
    [user.id, name, teamId]);
  await admin.query(
    `insert into public.iron_terms_acceptances (user_id, terms_version_id)
     select $1, v.id from public.iron_terms_versions v where v.active and v.kind = any (public.iron_required_kinds('estudante'))
     on conflict do nothing`,
    [user.id],
  );
  const login = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const session = (await login.json()) as { access_token: string };
  return { id: user.id, token: session.access_token };
}

async function rpc(token: string, fn: string, args: unknown): Promise<unknown> {
  const res = await fetch(`${API}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${await res.text()}`);
  return res.json();
}

function until<T>(check: () => T | undefined, ms = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const value = check();
      if (value !== undefined) resolve(value);
      else if (Date.now() - started > ms) reject(new Error('tempo esgotado'));
      else setTimeout(tick, 50);
    };
    tick();
  });
}

let a: { id: string; token: string };
let b: { id: string; token: string };
let outsider: { id: string; token: string };

beforeAll(async () => {
  await admin.connect();
  const teamA = await createTeam(1);
  const teamB = await createTeam(2);
  a = await member(teamA, 1, 'Ana');
  b = await member(teamA, 2, 'Beto');
  outsider = await member(teamB, 3, 'Fora');
  await rpc(a.token, 'iron_robot_create', {
    p_id: robotId,
    p_name: 'Robô RT',
    p_entities: { 'meta:robot': { name: 'Robô RT' }, 'node:m1': { id: 'm1', position: { x: 0, y: 0 } } },
  });
});

afterAll(async () => {
  await admin.query('delete from public.iron_robots where id = $1', [robotId]);
  for (const id of created) {
    await fetch(`${API}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
  }
  await admin.query('delete from public.iron_teams where id = any($1)', [teams]);
  await admin.end();
});

function open(user: { id: string; token: string }, name: string) {
  const changes: unknown[] = [];
  const presence: PresenceMember[][] = [];
  const states: { state: ChannelState; detail?: string }[] = [];
  const channel = createRobotChannel({
    url: API,
    apiKey: ANON,
    robotId,
    accessToken: user.token,
    presence: { key: user.id, name, role: 'estudante' },
    onChanges: (p) => changes.push(p),
    onPresence: (m) => presence.push(m),
    onState: (state, detail) => states.push({ state, detail }),
  });
  return { channel, changes, presence, states };
}

it('membro recebe as mudanças do banco e vê quem está no robô', async () => {
  const ca = open(a, 'Ana');
  const cb = open(b, 'Beto');
  try {
    await until(() => (ca.states.some((s) => s.state === 'joined') && cb.states.some((s) => s.state === 'joined') ? true : undefined));
    await until(() => (cb.presence.at(-1)?.some((m) => m.name === 'Ana') ? true : undefined));
    await rpc(a.token, 'iron_robot_push', {
      p_robot: robotId,
      p_ops: [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 42 } } }],
    });
    const payload = (await until(() => cb.changes.at(-1))) as { seq: number; by: string; entities: { id: string; data: unknown }[] };
    expect(payload.seq).toBe(2);
    expect(payload.by).toBe(a.id);
    expect(payload.entities[0]).toMatchObject({ id: 'm1', data: { position: { x: 42, y: 0 } } });
  } finally {
    ca.channel.close();
    cb.channel.close();
  }
});

it('alguém de outra equipe não entra no canal', async () => {
  const co = open(outsider, 'Fora');
  try {
    const failure = await until(() => co.states.find((s) => s.state === 'error'));
    expect(failure.detail).toBeTruthy();
    expect(co.states.some((s) => s.state === 'joined')).toBe(false);
  } finally {
    co.channel.close();
  }
});
