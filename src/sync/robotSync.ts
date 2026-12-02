/**
 * Sincronização de um robô da equipe (differential sync com "sombra").
 *
 * - `shadow`: última versão confirmada pelo servidor, com o seu `seq`.
 * - `local`: o que está na tela (inclui edições ainda não enviadas).
 * - Enviar: diferença shadow → local, uma requisição por vez.
 * - Receber: aplica as entidades do servidor na sombra e reaplica as edições
 *   locais pendentes por cima (rebase). A exclusão vence.
 * Sombra e seq ficam no armazenamento do dispositivo, então edições feitas
 * offline sobrevivem a fechar o app e são enviadas ao reconectar.
 */
import { canonicalJson, diffEntities, entityKey, rebase, type EntityKind, type EntityMap, type EntityOp, type JsonObject } from './entities';

export type ServerEntity = { kind: EntityKind; id: string; data: JsonObject | null; deleted: boolean; rev: number };
export type ServerChanges = { seq: number; entities: ServerEntity[] };

export type RobotTransport = {
  pull(robotId: string, since: number): Promise<ServerChanges>;
  push(robotId: string, ops: EntityOp[]): Promise<ServerChanges>;
};

export type SyncState = 'loading' | 'synced' | 'pending' | 'sending' | 'offline' | 'error';
export type SyncStatus = { state: SyncState; pending: number; error?: string };

export type RobotSyncOptions = {
  robotId: string;
  /** Chave no armazenamento do dispositivo (por conta e por robô). */
  storageKey: string;
  transport: RobotTransport;
  storage: { get(key: string): string | null; set(key: string, value: string): void };
  /** Estado a mostrar na tela depois de receber mudanças do servidor. */
  onRemote(entities: EntityMap): void;
  onStatus(status: SyncStatus): void;
  schedule?: (fn: () => void, ms: number) => unknown;
  isNetworkError?: (error: unknown) => boolean;
};

export type RobotSync = ReturnType<typeof createRobotSync>;

const FLUSH_DELAY_MS = 300;
const RETRY_DELAY_MS = 5_000;
/** Limite do servidor por gravação; o restante vai na próxima. */
const MAX_OPS = 500;

/** Sem rede, servidor fora do ar (5xx, projeto pausado) ou limite de requisições: tenta de novo depois. */
function defaultIsNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as { status?: number }).status ?? 0;
  return error.name === 'NetworkError' || (error as { network?: boolean }).network === true || status >= 500 || status === 429;
}

/** Grava a sombra logo após criar o robô no servidor ("Enviar para a equipe"). */
export function storeShadow(storage: RobotSyncOptions['storage'], key: string, entities: EntityMap, seq: number): void {
  storage.set(key, JSON.stringify({ seq, shadow: entities }));
}

/** Chave da sombra no dispositivo: por conta e por robô. */
export function shadowKey(userId: string, robotId: string): string {
  return `robot-sync-v1:${userId}:${robotId}`;
}

export function createRobotSync(options: RobotSyncOptions) {
  const schedule = options.schedule ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const isNetworkError = options.isNetworkError ?? defaultIsNetworkError;
  let shadow: EntityMap | null = null;
  let seq = 0;
  let local: EntityMap | null = null;
  let inflight: Promise<void> | null = null;
  let offline = false;
  let error: string | undefined;
  let stopped = false;
  let flushTimer = false;

  function pending(): number {
    return shadow && local ? diffEntities(shadow, local).length : 0;
  }

  function emit(): void {
    const count = pending();
    const state: SyncState = !shadow
      ? offline ? 'offline' : 'loading'
      : inflight ? 'sending' : offline ? 'offline' : error ? 'error' : count ? 'pending' : 'synced';
    options.onStatus({ state, pending: count, ...(error ? { error } : {}) });
  }

  /**
   * Sombra e edições pendentes são gravadas juntas: ao reabrir, o que estava na
   * tela é comparado com a sombra certa (nunca desfaz mudanças de colegas).
   */
  let persistedAt = 0;
  function persist(): void {
    if (!shadow) return;
    persistedAt = Date.now();
    options.storage.set(options.storageKey, JSON.stringify({ seq, shadow, local: local ?? shadow }));
  }

  function applyServer(changes: ServerChanges): void {
    // Resposta atrasada (outra busca já trouxe uma versão mais nova).
    if (shadow && changes.seq < seq) return;
    const base = shadow ?? {};
    const next: EntityMap = { ...base };
    for (const entity of changes.entities) {
      const key = entityKey(entity.kind, entity.id);
      if (entity.deleted || !entity.data) delete next[key];
      else next[key] = entity.data;
    }
    const rebased = rebase(base, local ?? base, next);
    shadow = next;
    seq = Math.max(seq, changes.seq);
    const changed = canonicalJson(rebased) !== canonicalJson(local);
    if (changed) local = rebased;
    persist();
    if (changed) options.onRemote(rebased);
  }

  function handleError(failure: unknown): void {
    if (isNetworkError(failure)) {
      offline = true;
      schedule(() => void flush(), RETRY_DELAY_MS);
    } else {
      error = failure instanceof Error ? failure.message : 'Não foi possível sincronizar o robô.';
    }
  }

  async function pullAndApply(): Promise<void> {
    const changes = await options.transport.pull(options.robotId, seq);
    offline = false;
    error = undefined;
    applyServer(changes);
  }

  /** Abre o robô. `fromDevice`: o estado salvo neste dispositivo (pode ter edições offline). */
  async function start(fromDevice: EntityMap | null): Promise<void> {
    const stored = options.storage.get(options.storageKey);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as { seq: number; shadow: EntityMap; local?: EntityMap };
        shadow = parsed.shadow;
        seq = parsed.seq;
        local = parsed.local ?? fromDevice ?? parsed.shadow;
        options.onRemote(local);
      } catch {
        shadow = null;
      }
    }
    try {
      if (shadow) {
        await pullAndApply();
      } else {
        const changes = await options.transport.pull(options.robotId, 0);
        offline = false;
        shadow = {};
        local = null;
        applyServer(changes);
        if (local === null) {
          local = { ...shadow };
          options.onRemote(local);
        }
      }
    } catch (failure) {
      handleError(failure);
    }
    emit();
  }

  function setLocal(entities: EntityMap): void {
    local = entities;
    // Guarda as edições pendentes no dispositivo (no máximo a cada 250 ms).
    if (Date.now() - persistedAt > 250) persist();
    emit();
    if (!flushTimer) {
      flushTimer = true;
      schedule(() => {
        flushTimer = false;
        persist();
        void flush();
      }, FLUSH_DELAY_MS);
    }
  }

  async function flush(): Promise<void> {
    if (stopped) return;
    if (inflight) {
      await inflight;
      return flush();
    }
    if (!shadow) {
      emit();
      return;
    }
    const ops = diffEntities(shadow, local ?? shadow).slice(0, MAX_OPS);
    if (!ops.length) {
      offline = false;
      emit();
      return;
    }
    persist();
    const sentFrom = seq;
    inflight = (async () => {
      try {
        const result = await options.transport.push(options.robotId, ops);
        offline = false;
        error = undefined;
        if (result.seq <= seq) {
          // Já aplicado pela transmissão em tempo real.
        } else if (result.seq === sentFrom + 1 && seq === sentFrom) {
          applyServer(result);
        } else {
          await pullAndApply();
        }
      } catch (failure) {
        handleError(failure);
      }
    })();
    emit();
    await inflight;
    inflight = null;
    emit();
    if (!offline && !error && pending() > 0 && ops.length === MAX_OPS) await flush();
  }

  /** Mudanças publicadas no canal do robô. */
  async function receive(changes: ServerChanges): Promise<void> {
    if (!shadow || stopped || changes.seq <= seq) return;
    try {
      if (changes.seq === seq + 1) applyServer(changes);
      else await pullAndApply();
    } catch (failure) {
      handleError(failure);
    }
    emit();
  }

  /** Busca o que mudou (ex.: o canal reconectou e pode ter perdido transmissões) e envia o pendente. */
  async function refresh(): Promise<void> {
    if (!shadow || stopped) return;
    try {
      await pullAndApply();
    } catch (failure) {
      handleError(failure);
    }
    emit();
    await flush();
  }

  return {
    start,
    refresh,
    setLocal,
    flush,
    receive,
    current: (): EntityMap => local ?? shadow ?? {},
    /** Grava agora as edições pendentes (ex.: a página vai fechar). */
    save: () => {
      if (!stopped) persist();
    },
    seq: () => seq,
    stop: () => {
      stopped = true;
    },
  };
}
