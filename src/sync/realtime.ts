/**
 * Cliente mínimo do Supabase Realtime (protocolo Phoenix, vsn 1.0.0) para o
 * canal privado de um robô: recebe as mudanças publicadas pelo banco e mostra
 * quem está editando (presença). Sem dependências: menos código de terceiros
 * rodando com a sessão do usuário.
 *
 * O acesso ao canal é decidido no servidor (RLS em realtime.messages): só
 * membros ativos da equipe dona do robô entram.
 */

export type PresenceMember = { key: string; name: string; role: string };

export type ChannelState = 'connecting' | 'joined' | 'closed' | 'error';

type Message = { topic: string; event: string; payload: Record<string, unknown>; ref: string | null; join_ref?: string | null };

type SocketLike = {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: ((event: unknown) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
};

export type RobotChannelOptions = {
  /** URL do projeto (https://<ref>.supabase.co). */
  url: string;
  apiKey: string;
  robotId: string;
  accessToken: string;
  presence: PresenceMember;
  onChanges(payload: unknown): void;
  onPresence(members: PresenceMember[]): void;
  onState(state: ChannelState, detail?: string): void;
  createSocket?: (url: string) => SocketLike;
  timers?: {
    setInterval(fn: () => void, ms: number): unknown;
    clearInterval(id: unknown): void;
    setTimeout(fn: () => void, ms: number): unknown;
    clearTimeout(id: unknown): void;
  };
};

const HEARTBEAT_MS = 25_000;
const RECONNECT_STEPS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const OPEN = 1;

export function realtimeUrl(url: string, apiKey: string): string {
  const base = url.replace(/\/+$/, '').replace(/^http/, 'ws');
  return `${base}/realtime/v1/websocket?apikey=${encodeURIComponent(apiKey)}&vsn=1.0.0`;
}

type Metas = Record<string, { metas?: Record<string, unknown>[] }>;

export function createRobotChannel(options: RobotChannelOptions) {
  const timers = options.timers ?? {
    setInterval: (fn: () => void, ms: number) => setInterval(fn, ms),
    clearInterval: (id: unknown) => clearInterval(id as ReturnType<typeof setInterval>),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>),
  };
  const createSocket = options.createSocket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike);
  const topic = `realtime:robot:${options.robotId}`;
  let socket: SocketLike | null = null;
  let token = options.accessToken;
  let ref = 0;
  let joinRef: string | null = null;
  let heartbeat: unknown = null;
  let reconnectTimer: unknown = null;
  let attempts = 0;
  let closed = false;
  let joined = false;
  const presence = new Map<string, Record<string, unknown>[]>();

  function send(event: string, payload: Record<string, unknown>, target = topic): string {
    const id = String(++ref);
    if (socket?.readyState === OPEN) {
      socket.send(JSON.stringify({ topic: target, event, payload, ref: id, join_ref: target === topic ? joinRef : null }));
    }
    return id;
  }

  function emitPresence(): void {
    const members: PresenceMember[] = [];
    for (const [key, metas] of presence) {
      const meta = metas.at(-1);
      if (!meta || key === options.presence.key) continue;
      members.push({ key, name: String(meta.name ?? 'Alguém da equipe'), role: String(meta.role ?? '') });
    }
    members.sort((a, b) => a.name.localeCompare(b.name));
    options.onPresence(members);
  }

  function applyPresenceState(state: Metas): void {
    presence.clear();
    for (const [key, value] of Object.entries(state)) presence.set(key, value.metas ?? []);
    emitPresence();
  }

  function applyPresenceDiff(diff: { joins?: Metas; leaves?: Metas }): void {
    for (const [key, value] of Object.entries(diff.leaves ?? {})) {
      const gone = new Set((value.metas ?? []).map((m) => m.phx_ref));
      const rest = (presence.get(key) ?? []).filter((m) => !gone.has(m.phx_ref));
      if (rest.length) presence.set(key, rest);
      else presence.delete(key);
    }
    for (const [key, value] of Object.entries(diff.joins ?? {})) {
      presence.set(key, [...(presence.get(key) ?? []), ...(value.metas ?? [])]);
    }
    emitPresence();
  }

  function stopHeartbeat(): void {
    if (heartbeat !== null) timers.clearInterval(heartbeat);
    heartbeat = null;
  }

  function scheduleReconnect(): void {
    if (closed || reconnectTimer !== null) return;
    const delay = RECONNECT_STEPS_MS[Math.min(attempts, RECONNECT_STEPS_MS.length - 1)];
    attempts++;
    reconnectTimer = timers.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  /** A conexão caiu ou nem chegou a abrir: limpa e agenda outra tentativa. */
  function dropped(current: SocketLike): void {
    if (socket !== current) return;
    socket = null;
    joined = false;
    stopHeartbeat();
    presence.clear();
    emitPresence();
    if (closed) options.onState('closed');
    else {
      options.onState('connecting');
      scheduleReconnect();
    }
  }

  function handle(message: Message): void {
    if (message.topic !== topic) return;
    const payload = message.payload ?? {};
    switch (message.event) {
      case 'phx_reply': {
        if (message.ref !== joinRef) return;
        if (payload.status === 'ok') {
          joined = true;
          attempts = 0;
          options.onState('joined');
          send('presence', { type: 'presence', event: 'track', payload: { name: options.presence.name, role: options.presence.role } });
        } else {
          const response = payload.response as { reason?: string } | undefined;
          options.onState('error', response?.reason ?? 'Sem acesso ao canal do robô.');
        }
        return;
      }
      case 'broadcast':
        if (payload.event === 'changes') options.onChanges(payload.payload);
        return;
      case 'presence_state':
        applyPresenceState(payload as Metas);
        return;
      case 'presence_diff':
        applyPresenceDiff(payload as { joins?: Metas; leaves?: Metas });
        return;
      case 'system':
        if (payload.status === 'error') options.onState('error', String(payload.message ?? 'Erro no canal do robô.'));
        return;
      case 'phx_error':
      case 'phx_close':
        joined = false;
        if (!closed) {
          options.onState('connecting');
          socket?.close();
        }
        return;
    }
  }

  function connect(): void {
    if (closed) return;
    options.onState('connecting');
    const current = createSocket(realtimeUrl(options.url, options.apiKey));
    socket = current;
    current.onopen = () => {
      if (socket !== current) return;
      joinRef = send('phx_join', {
        config: {
          broadcast: { ack: false, self: false },
          presence: { key: options.presence.key, enabled: true },
          postgres_changes: [],
          private: true,
        },
        access_token: token,
      });
      stopHeartbeat();
      heartbeat = timers.setInterval(() => send('heartbeat', {}, 'phoenix'), HEARTBEAT_MS);
    };
    current.onmessage = (event) => {
      if (socket !== current || typeof event.data !== 'string') return;
      try {
        handle(JSON.parse(event.data) as Message);
      } catch {
        /* mensagem malformada: ignora */
      }
    };
    current.onclose = () => dropped(current);
    // Falha ao abrir (ex.: o servidor ainda subindo): o navegador avisa com
    // "error" e depois "close", mas o WebSocket do Node avisa só com "error".
    // Sem tratar aqui, o canal ficaria parado em "conectando".
    current.onerror = () => {
      if (current.readyState === OPEN) return;
      dropped(current);
      try {
        current.close();
      } catch {
        /* já estava fechado */
      }
    };
  }

  connect();

  return {
    /** O token da sessão foi renovado: o servidor reavalia o acesso ao canal. */
    setAccessToken(next: string): void {
      token = next;
      if (joined) send('access_token', { access_token: next });
    },
    /** Força uma nova conexão agora (ex.: a rede voltou). */
    reconnect(): void {
      if (closed || joined) return;
      if (reconnectTimer !== null) timers.clearTimeout(reconnectTimer);
      reconnectTimer = null;
      attempts = 0;
      if (socket) socket.close();
      else connect();
    },
    close(): void {
      closed = true;
      if (reconnectTimer !== null) timers.clearTimeout(reconnectTimer);
      stopHeartbeat();
      if (joined) send('phx_leave', {});
      socket?.close();
      socket = null;
      options.onState('closed');
    },
  };
}

export type RobotChannel = ReturnType<typeof createRobotChannel>;
