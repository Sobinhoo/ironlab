/**
 * Edição simultânea: dois membros da equipe gravam ao mesmo tempo, em conexões
 * distintas, campos diferentes do mesmo motor e motores diferentes. Nada se perde
 * e os seq são únicos e sequenciais. Requer o Supabase local (`npm run db:start`).
 */
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';

const DB_URL = process.env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const admin = new pg.Client({ connectionString: DB_URL });
const tag = Date.now();
const robotId = `robot-conv-${tag}`;
let teamId = '';
const users: string[] = [];

async function createMember(role: 'tecnico' | 'estudante', i: number): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                             raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $1, '',
             now(), '{}', '{}', now(), now()) returning id`,
    [`conv-${tag}-${i}@teste.dev`],
  );
  const id = rows[0].id;
  await admin.query(`insert into public.profiles (id, display_name, role, active, team_id) values ($1, $2, $3, true, $4)`, [id, `Membro ${i}`, role, teamId]);
  await admin.query(
    `insert into public.iron_terms_acceptances (user_id, terms_version_id)
     select $1, v.id from public.iron_terms_versions v where v.active and v.kind = any (public.iron_required_kinds($2::public.iron_role))`,
    [id, role],
  );
  users.push(id);
  return id;
}

async function asUser(userId: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: DB_URL });
  await client.connect();
  await client.query(`select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)`,
    [JSON.stringify({ sub: userId, role: 'authenticated' }), userId]);
  await client.query('set role authenticated');
  return client;
}

beforeAll(async () => {
  await admin.connect();
  const team = await admin.query<{ id: string }>(
    `insert into public.iron_teams (name, ftc_number, institution, city, seat_limit) values ('Conv', $1, 'E', 'C', 5) returning id`,
    [800000 + (tag % 90000)],
  );
  teamId = team.rows[0].id;
  const tec = await createMember('tecnico', 0);
  const c = await asUser(tec);
  await c.query(`select public.iron_robot_create($1, 'Robô', $2)`, [robotId, JSON.stringify({
    'meta:robot': { name: 'Robô' },
    'node:m1': { id: 'm1', type: 'motor', position: { x: 0, y: 0 }, data: { name: 'a', port: 0 } },
  })]);
  await c.end();
  await createMember('estudante', 1);
});

afterAll(async () => {
  await admin.query('delete from public.iron_robots where id = $1', [robotId]);
  await admin.query('delete from public.audit_logs where team_id = $1', [teamId]);
  await admin.query('delete from public.iron_terms_acceptances where user_id = any($1::uuid[])', [users]);
  await admin.query('delete from auth.users where id = any($1::uuid[])', [users]);
  await admin.query('delete from public.iron_teams where id = $1', [teamId]);
  await admin.end();
});

it('gravações simultâneas de duas pessoas se combinam sem perder nada', async () => {
  const [a, b] = await Promise.all(users.map(asUser));
  const pushes: Promise<unknown>[] = [];
  for (let i = 0; i < 10; i += 1) {
    pushes.push(a.query(`select public.iron_robot_push($1, $2)`, [robotId, JSON.stringify([
      { kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: i } } },
      { kind: 'node', id: `a${i}`, op: 'patch', patch: { id: `a${i}`, type: 'motor', position: { x: i, y: 1 }, data: {} } },
    ])]));
    pushes.push(b.query(`select public.iron_robot_push($1, $2)`, [robotId, JSON.stringify([
      { kind: 'node', id: 'm1', op: 'patch', patch: { data: { [`campo${i}`]: true } } },
      { kind: 'record', id: `r${i}`, op: 'patch', patch: { id: `r${i}`, actuatorId: 'm1', title: `Ocorrência ${i}` } },
    ])]));
  }
  await Promise.all(pushes);
  const { rows } = await a.query<{ state: { seq: number; entities: { kind: string; id: string; data: Record<string, unknown> }[] } }>(
    `select public.iron_robot_pull($1, 0) as state`, [robotId]);
  await Promise.all([a.end(), b.end()]);
  const state = rows[0].state;
  expect(state.seq).toBe(21);
  const m1 = state.entities.find((e) => e.id === 'm1')!.data as { data: Record<string, unknown> };
  for (let i = 0; i < 10; i += 1) expect(m1.data[`campo${i}`]).toBe(true);
  expect(m1.data.name).toBe('a');
  expect(state.entities.filter((e) => e.kind === 'node' && e.id.startsWith('a'))).toHaveLength(10);
  expect(state.entities.filter((e) => e.kind === 'record')).toHaveLength(10);
});
