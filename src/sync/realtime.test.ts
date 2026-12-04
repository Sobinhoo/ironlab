import { describe, expect, it } from 'vitest';
import { createRobotChannel, realtimeUrl, type ChannelState, type PresenceMember } from './realtime';

class FakeSocket {
  readyState = 0;
  sent: { topic: string; event: string; payload: Record<string, unknown>; ref: string }[] = [];
  onopen: ((e: unknown) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    this.onclose?.({});
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(event: string, payload: unknown, ref: string | null = null) {
    this.onmessage?.({ data: JSON.stringify({ topic: 'realtime:robot:r1', event, payload, ref }) });
  }
  join(ok = true) {
    const join = this.sent.find((m) => m.event === 'phx_join')!;
    this.receive('phx_reply', ok ? { status: 'ok', response: {} } : { status: 'error', response: { reason: 'Unauthorized' } }, join.ref);
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const timeouts: (() => void)[] = [];
  const changes: unknown[] = [];
  const presence: PresenceMember[][] = [];
  const states: ChannelState[] = [];
  const channel = createRobotChannel({
    url: 'https://abc.supabase.co',
    apiKey: 'anon',
    robotId: 'r1',
    accessToken: 'tok-1',
    presence: { key: 'me', name: 'Eu', role: 'estudante' },
    onChanges: (p) => changes.push(p),
    onPresence: (m) => presence.push(m),
    onState: (s) => states.push(s),
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    timers: {
      setInterval: () => 0,
      clearInterval: () => undefined,
      setTimeout: (fn) => timeouts.push(fn),
      clearTimeout: () => undefined,
    },
  });
  return { channel, sockets, timeouts, changes, presence, states };
}

describe('createRobotChannel', () => {
  it('monta a URL do Realtime a partir do endereço do projeto', () => {
    expect(realtimeUrl('https://abc.supabase.co/', 'k y')).toBe('wss://abc.supabase.co/realtime/v1/websocket?apikey=k%20y&vsn=1.0.0');
  });

  it('entra no canal privado com o token, anuncia presença e entrega as mudanças', () => {
    const t = setup();
    const socket = t.sockets[0];
    socket.open();
    const join = socket.sent[0];
    expect(join).toMatchObject({ topic: 'realtime:robot:r1', event: 'phx_join', payload: { access_token: 'tok-1', config: { private: true } } });
    socket.join();
    expect(t.states.at(-1)).toBe('joined');
    expect(socket.sent.at(-1)).toMatchObject({ event: 'presence', payload: { event: 'track', payload: { name: 'Eu' } } });
    socket.receive('broadcast', { event: 'changes', payload: { seq: 2, entities: [] } });
    expect(t.changes).toEqual([{ seq: 2, entities: [] }]);
  });

  it('mostra quem está no robô (sem você) e atualiza quando alguém sai', () => {
    const t = setup();
    t.sockets[0].open();
    t.sockets[0].join();
    t.sockets[0].receive('presence_state', {
      me: { metas: [{ phx_ref: 'a', name: 'Eu' }] },
      u2: { metas: [{ phx_ref: 'b', name: 'Beto', role: 'estudante' }] },
    });
    expect(t.presence.at(-1)).toEqual([{ key: 'u2', name: 'Beto', role: 'estudante' }]);
    t.sockets[0].receive('presence_diff', { joins: {}, leaves: { u2: { metas: [{ phx_ref: 'b' }] } } });
    expect(t.presence.at(-1)).toEqual([]);
  });

  it('recusa de acesso vira estado de erro', () => {
    const t = setup();
    t.sockets[0].open();
    t.sockets[0].join(false);
    expect(t.states.at(-1)).toBe('error');
  });

  it('reconecta sozinho quando a conexão cai e envia o token renovado', () => {
    const t = setup();
    t.sockets[0].open();
    t.sockets[0].join();
    t.channel.setAccessToken('tok-2');
    expect(t.sockets[0].sent.at(-1)).toMatchObject({ event: 'access_token', payload: { access_token: 'tok-2' } });
    t.sockets[0].close();
    expect(t.states.at(-1)).toBe('connecting');
    t.timeouts.shift()!();
    t.sockets[1].open();
    expect(t.sockets[1].sent[0]).toMatchObject({ event: 'phx_join', payload: { access_token: 'tok-2' } });
  });

  it('falha ao abrir avisada só com "error" (sem "close") também tenta de novo', () => {
    // O WebSocket do Node não dispara "close" quando o handshake falha (ex.: 502).
    const t = setup();
    t.sockets[0].readyState = 3;
    t.sockets[0].onerror?.({});
    expect(t.states.at(-1)).toBe('connecting');
    expect(t.timeouts).toHaveLength(1);
    t.timeouts.shift()!();
    expect(t.sockets).toHaveLength(2);
    t.sockets[1].open();
    expect(t.sockets[1].sent[0]).toMatchObject({ event: 'phx_join', payload: { access_token: 'tok-1' } });
  });

  it('"error" seguido de "close" agenda uma reconexão só', () => {
    const t = setup();
    t.sockets[0].readyState = 3;
    t.sockets[0].onerror?.({});
    t.sockets[0].onclose?.({});
    expect(t.timeouts).toHaveLength(1);
  });

  it('"error" com a conexão aberta espera o "close" para reconectar', () => {
    const t = setup();
    t.sockets[0].open();
    t.sockets[0].join();
    t.sockets[0].onerror?.({});
    expect(t.states.at(-1)).toBe('joined');
    expect(t.timeouts).toHaveLength(0);
    t.sockets[0].close();
    expect(t.states.at(-1)).toBe('connecting');
    expect(t.timeouts).toHaveLength(1);
  });

  it('fechar não reconecta', () => {
    const t = setup();
    t.sockets[0].open();
    t.sockets[0].join();
    t.channel.close();
    expect(t.states.at(-1)).toBe('closed');
    expect(t.timeouts).toHaveLength(0);
  });
});
