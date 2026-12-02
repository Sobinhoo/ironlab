import { describe, expect, it } from 'vitest';
import { applyChanges, entityKey, mergePatch, type EntityMap, type EntityOp, type JsonObject } from './entities';
import { createRobotSync, type RobotTransport, type ServerEntity, type SyncStatus } from './robotSync';

/** Servidor em memória com as mesmas regras do banco (merge patch, exclusão vence, seq). */
function fakeServer(initial: EntityMap) {
  let seq = 1;
  const rows = new Map<string, ServerEntity>();
  for (const [key, data] of Object.entries(initial)) {
    const [kind, ...rest] = key.split(':');
    rows.set(key, { kind: kind as ServerEntity['kind'], id: rest.join(':'), data, deleted: false, rev: 1 });
  }
  const listeners: ((p: { seq: number; entities: ServerEntity[] }) => void)[] = [];
  let offline = false;
  const transport: RobotTransport = {
    async pull(_robot, since) {
      if (offline) throw Object.assign(new Error('offline'), { network: true });
      const entities = [...rows.values()].filter((e) => e.rev > since && (since > 0 || !e.deleted));
      return { seq, entities };
    },
    async push(_robot, ops: EntityOp[]) {
      if (offline) throw Object.assign(new Error('offline'), { network: true });
      seq += 1;
      for (const op of ops) {
        const key = entityKey(op.kind, op.id);
        const current = rows.get(key);
        if (op.op === 'delete') {
          if (current && !current.deleted) rows.set(key, { ...current, deleted: true, data: null, rev: seq });
        } else if (current?.deleted) continue;
        else rows.set(key, { kind: op.kind, id: op.id, data: mergePatch(current?.data ?? {}, op.patch) as JsonObject, deleted: false, rev: seq });
      }
      const changed = [...rows.values()].filter((e) => e.rev === seq);
      for (const l of listeners) l({ seq, entities: changed });
      return { seq, entities: changed };
    },
  };
  return {
    transport,
    onBroadcast: (l: (p: { seq: number; entities: ServerEntity[] }) => void) => listeners.push(l),
    setOffline: (v: boolean) => (offline = v),
    state: () => Object.fromEntries([...rows.entries()].filter(([, e]) => !e.deleted).map(([k, e]) => [k, e.data as JsonObject])),
  };
}

function memoryStorage() {
  const data = new Map<string, string>();
  return { get: (k: string) => data.get(k) ?? null, set: (k: string, v: string) => void data.set(k, v) };
}

const base: EntityMap = {
  'meta:robot': { name: 'Robô' },
  'node:m1': { id: 'm1', position: { x: 0, y: 0 }, data: { name: 'a' } },
};

function client(server: ReturnType<typeof fakeServer>, storage = memoryStorage()) {
  const remote: EntityMap[] = [];
  const statuses: SyncStatus[] = [];
  const sync = createRobotSync({
    robotId: 'robot-1',
    storageKey: 'k',
    transport: server.transport,
    storage,
    onRemote: (entities) => remote.push(entities),
    onStatus: (s) => statuses.push(s),
    schedule: () => undefined,
  });
  server.onBroadcast((p) => void sync.receive(p));
  return { sync, remote, statuses, storage };
}

describe('createRobotSync', () => {
  it('na primeira abertura baixa o estado completo do servidor', async () => {
    const server = fakeServer(base);
    const c = client(server);
    await c.sync.start(null);
    expect(c.remote.at(-1)).toEqual(base);
    expect(c.statuses.at(-1)?.state).toBe('synced');
  });

  it('envia só o que mudou e fica sincronizado', async () => {
    const server = fakeServer(base);
    const c = client(server);
    await c.sync.start(null);
    c.sync.setLocal(applyChanges(base, [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 9 } } }]));
    await c.sync.flush();
    expect(server.state()['node:m1']).toMatchObject({ position: { x: 9, y: 0 } });
    expect(c.statuses.at(-1)).toMatchObject({ state: 'synced', pending: 0 });
  });

  it('duas pessoas editando ao mesmo tempo convergem para o mesmo estado', async () => {
    const server = fakeServer(base);
    const a = client(server);
    const b = client(server);
    await a.sync.start(null);
    await b.sync.start(null);
    a.sync.setLocal(applyChanges(base, [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 50 } } }]));
    b.sync.setLocal(applyChanges(base, [{ kind: 'node', id: 'm1', op: 'patch', patch: { data: { name: 'leftFront' } } }]));
    await Promise.all([a.sync.flush(), b.sync.flush()]);
    await Promise.all([a.sync.flush(), b.sync.flush()]);
    const expected = { id: 'm1', position: { x: 50, y: 0 }, data: { name: 'leftFront' } };
    expect(server.state()['node:m1']).toEqual(expected);
    expect(a.sync.current()['node:m1']).toEqual(expected);
    expect(b.sync.current()['node:m1']).toEqual(expected);
  });

  it('edições offline ficam pendentes e são enviadas ao reconectar', async () => {
    const server = fakeServer(base);
    const c = client(server);
    await c.sync.start(null);
    server.setOffline(true);
    c.sync.setLocal(applyChanges(base, [{ kind: 'node', id: 'm2', op: 'patch', patch: { id: 'm2', position: { x: 1, y: 1 } } }]));
    await c.sync.flush();
    expect(c.statuses.at(-1)).toMatchObject({ state: 'offline', pending: 1 });
    server.setOffline(false);
    await c.sync.flush();
    expect(server.state()['node:m2']).toBeTruthy();
    expect(c.statuses.at(-1)).toMatchObject({ state: 'synced', pending: 0 });
  });

  it('reabrir com sombra salva preserva edições pendentes e recebe o que mudou no servidor', async () => {
    const server = fakeServer(base);
    const storage = memoryStorage();
    const first = client(server, storage);
    await first.sync.start(null);
    // Edição feita offline e guardada só no dispositivo; depois o app é fechado.
    const localEdited = applyChanges(base, [{ kind: 'node', id: 'm1', op: 'patch', patch: { data: { name: 'offline' } } }]);
    server.setOffline(true);
    first.sync.setLocal(localEdited);
    await first.sync.flush();
    first.sync.stop();
    server.setOffline(false);
    // Enquanto isso, outra pessoa moveu o motor.
    const other = client(server);
    await other.sync.start(null);
    other.sync.setLocal(applyChanges(base, [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 77 } } }]));
    await other.sync.flush();
    // Reabre o app com o estado local salvo.
    const again = client(server, storage);
    await again.sync.start(null);
    await again.sync.flush();
    expect(server.state()['node:m1']).toMatchObject({ position: { x: 77 }, data: { name: 'offline' } });
    expect(again.remote.at(-1)?.['node:m1']).toMatchObject({ position: { x: 77 }, data: { name: 'offline' } });
  });

  it('reabrir com a biblioteca desatualizada não desfaz mudanças recebidas dos colegas', async () => {
    const server = fakeServer(base);
    const storage = memoryStorage();
    const first = client(server, storage);
    await first.sync.start(null);
    const other = client(server);
    await other.sync.start(null);
    other.sync.setLocal(applyChanges(base, [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 77 } } }]));
    await other.sync.flush(); // `first` recebe e grava a sombra; o app fecha antes de salvar a biblioteca
    first.sync.stop();
    const again = client(server, storage);
    await again.sync.start(base); // biblioteca ainda com a versão antiga
    await again.sync.flush();
    expect(server.state()['node:m1']).toMatchObject({ position: { x: 77 } });
  });

  it('a ordem das chaves devolvida pelo banco não gera alterações pendentes', async () => {
    const withList: EntityMap = { ...base, 'actuator:a1': { actuatorId: 'a1', telemetry: [{ timestamp: 't', velocity: 1 }] } };
    const server = fakeServer({ ...base, 'actuator:a1': { telemetry: [{ velocity: 1, timestamp: 't' }], actuatorId: 'a1' } });
    const c = client(server);
    await c.sync.start(null);
    c.sync.setLocal(withList);
    expect(c.statuses.at(-1)).toMatchObject({ state: 'synced', pending: 0 });
  });

  it('erro 5xx do servidor é tratado como sem conexão (tenta de novo)', async () => {
    const server = fakeServer(base);
    const c = client(server);
    await c.sync.start(null);
    const push = server.transport.push;
    server.transport.push = async () => {
      throw Object.assign(new Error('Servidor respondeu HTTP 503.'), { status: 503 });
    };
    c.sync.setLocal(applyChanges(base, [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 3 } } }]));
    await c.sync.flush();
    expect(c.statuses.at(-1)).toMatchObject({ state: 'offline', pending: 1 });
    server.transport.push = push;
    await c.sync.flush();
    expect(c.statuses.at(-1)).toMatchObject({ state: 'synced', pending: 0 });
  });

  it('um buraco na sequência dispara um pull', async () => {
    const server = fakeServer(base);
    const c = client(server);
    await c.sync.start(null);
    await c.sync.receive({ seq: 5, entities: [] }); // perdeu as mudanças 2–4
    expect(c.statuses.at(-1)?.state).toBe('synced');
  });
});
