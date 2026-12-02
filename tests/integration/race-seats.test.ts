/**
 * Corrida de vagas: 5 convites simultâneos, em 5 conexões distintas, para uma
 * equipe com 1 vaga livre → exatamente 1 sucesso. Requer o Supabase local
 * (`npm run db:start`) e roda com `npm run test:integration`.
 */
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';

const DB_URL = process.env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const admin = new pg.Client({ connectionString: DB_URL });
let teamId = '';
let actorId = '';
const invitees: string[] = [];

async function createUser(client: pg.Client, email: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                             raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $1, '',
             now(), '{}', '{}', now(), now()) returning id`,
    [email],
  );
  return rows[0].id;
}

beforeAll(async () => {
  await admin.connect();
  const tag = Date.now();
  actorId = await createUser(admin, `race-admin-${tag}@teste.dev`);
  await admin.query(`insert into public.profiles (id, display_name, role, active) values ($1, 'Admin corrida', 'admin_geral', true)`, [actorId]);
  const team = await admin.query<{ id: string }>(
    `insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
     values ('Equipe Corrida', $1, 'Escola', 'Cidade', 1) returning id`,
    [900000 + (tag % 90000)],
  );
  teamId = team.rows[0].id;
  for (let i = 0; i < 5; i += 1) invitees.push(await createUser(admin, `race-${tag}-${i}@teste.dev`));
});

afterAll(async () => {
  await admin.query('delete from auth.users where id = any($1::uuid[])', [[...invitees, actorId]]);
  await admin.query('delete from public.audit_logs where team_id = $1', [teamId]);
  await admin.query('delete from public.iron_teams where id = $1', [teamId]);
  await admin.end();
});

it('cinco convites simultâneos para a última vaga: exatamente um sucesso', async () => {
  const attempts = invitees.map(async (userId, i) => {
    const client = new pg.Client({ connectionString: DB_URL });
    await client.connect();
    try {
      await client.query('set role service_role');
      await client.query(`select public.iron_svc_add_member($1, $2, $3, 'estudante', $4)`, [actorId, userId, `Aluno ${i}`, teamId]);
    } finally {
      await client.end();
    }
  });
  const results = await Promise.allSettled(attempts);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
  expect(fulfilled).toHaveLength(1);
  expect(rejected).toHaveLength(4);
  for (const r of rejected) expect(String(r.reason?.message)).toMatch(/vagas livres/);
  const { rows } = await admin.query<{ n: number }>(
    `select count(*)::int as n from public.profiles where team_id = $1 and role = 'estudante'`, [teamId]);
  expect(rows[0].n).toBe(1);
});
