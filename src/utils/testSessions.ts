import { idbDelete, idbGet, idbSet, isIndexedDbAvailable } from '../lib/idb';
import { readJSON, removeKey, writeJSON } from '../lib/storage';
import { canClaimLegacy, markLegacyClaimed, storageScope } from './projectStorage';

export type SessionSample = {
  time: number;
  voltage: number | null;
  motors: { name: string; port: number; rpm: number; ticks: number; power: number | null }[];
  alerts: string[];
};

export type TestSession = {
  id: string;
  robotId: string;
  robotName: string;
  label: string;
  startedAt: number;
  endedAt: number | null;
  samples: SessionSample[];
  /** Origem dos dados: robô real ou simulador. Ausente em sessões antigas. */
  source?: 'hub' | 'simulator';
};

/** Chave antiga (localStorage), migrada automaticamente para o IndexedDB. */
export const SESSION_KEY = 'ftc-electrical-lab-sessions-v021';
/** Chave das sessões antes da separação por conta. */
const LEGACY_IDB_KEY = 'sessions-v1';
export const MAX_SESSIONS = 50;
export const MAX_SAMPLES = 1800; // 30 minutos, uma amostra por segundo

function isSession(value: unknown): value is TestSession {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<TestSession>;
  return typeof s.id === 'string' && typeof s.startedAt === 'number' && Array.isArray(s.samples);
}

function sanitize(list: unknown): TestSession[] {
  return Array.isArray(list) ? list.filter(isSession).slice(0, MAX_SESSIONS) : [];
}

/** Leitura síncrona do formato antigo. */
export function loadLegacySessions(): TestSession[] {
  return sanitize(readJSON<unknown>(SESSION_KEY, []));
}

export type SessionStore = {
  load(): Promise<TestSession[]>;
  save(sessions: TestSession[]): Promise<void>;
  kind: 'indexeddb' | 'localstorage';
};

/**
 * IndexedDB quando disponível (capacidade de centenas de MB); senão o
 * localStorage. Cada conta tem as próprias sessões; as gravadas antes da
 * separação por conta vão para a primeira conta que entrar neste dispositivo.
 */
export function createSessionStore(userId: string): SessionStore {
  const scopedKey = storageScope(userId).sessionsKey;
  const localKey = `${SESSION_KEY}:${userId}`;

  /** Sessões antigas (localStorage) que esta conta pode receber; remove a origem. */
  function claimLegacyLocal(): TestSession[] {
    if (!canClaimLegacy(userId)) return [];
    const legacy = loadLegacySessions();
    if (legacy.length) {
      removeKey(SESSION_KEY);
      markLegacyClaimed(userId);
    }
    return legacy;
  }

  if (!isIndexedDbAvailable()) {
    return {
      kind: 'localstorage',
      load: async () => {
        const own = sanitize(readJSON<unknown>(localKey, null));
        if (own.length || readJSON<unknown>(localKey, null) !== null) return own;
        const legacy = claimLegacyLocal();
        if (legacy.length) writeJSON(localKey, legacy);
        return legacy;
      },
      save: async (sessions) => {
        if (!writeJSON(localKey, sessions)) {
          throw new Error('Armazenamento do navegador cheio. Exporte os testes em CSV e exclua os antigos.');
        }
      },
    };
  }
  return {
    kind: 'indexeddb',
    load: async () => {
      const stored = await idbGet<unknown>(scopedKey);
      if (stored !== undefined) return sanitize(stored);
      let legacy: TestSession[] = [];
      if (canClaimLegacy(userId)) {
        const oldIdb = await idbGet<unknown>(LEGACY_IDB_KEY);
        legacy = [...sanitize(oldIdb), ...claimLegacyLocal()].slice(0, MAX_SESSIONS);
        if (oldIdb !== undefined) {
          await idbDelete(LEGACY_IDB_KEY);
          markLegacyClaimed(userId);
        }
      }
      await idbSet(scopedKey, legacy);
      return legacy;
    },
    save: (sessions) => idbSet(scopedKey, sessions),
  };
}

export type MotorSessionStats = {
  name: string;
  avgRpm: number;
  peakRpm: number;
  avgPower: number | null;
  samples: number;
};

export function sessionMetrics(session: TestSession) {
  const motorStats = new Map<
    string,
    { name: string; rpmSum: number; rpmPeak: number; powerSum: number; powerCount: number; count: number }
  >();
  const alertSet = new Set<string>();
  let voltageSum = 0;
  let voltageCount = 0;
  let voltageMin: number | null = null;
  for (const sample of session.samples) {
    if (sample.voltage !== null) {
      voltageSum += sample.voltage;
      voltageCount++;
      voltageMin = voltageMin === null ? sample.voltage : Math.min(voltageMin, sample.voltage);
    }
    for (const alert of sample.alerts) alertSet.add(alert);
    for (const motor of sample.motors) {
      const key = motor.name.trim().toLowerCase();
      const current = motorStats.get(key) ?? {
        name: motor.name,
        rpmSum: 0,
        rpmPeak: 0,
        powerSum: 0,
        powerCount: 0,
        count: 0,
      };
      current.rpmSum += Math.abs(motor.rpm);
      current.rpmPeak = Math.max(current.rpmPeak, Math.abs(motor.rpm));
      current.count++;
      if (motor.power !== null) {
        current.powerSum += Math.abs(motor.power);
        current.powerCount++;
      }
      motorStats.set(key, current);
    }
  }
  const motors: MotorSessionStats[] = [...motorStats.values()].map((m) => ({
    name: m.name,
    avgRpm: m.rpmSum / m.count,
    peakRpm: m.rpmPeak,
    avgPower: m.powerCount ? m.powerSum / m.powerCount : null,
    samples: m.count,
  }));
  // Os alertas são gravados com a chave normalizada; exibimos o nome original.
  const displayName = (key: string) => motorStats.get(key)?.name ?? key;
  return {
    voltageAvg: voltageCount ? voltageSum / voltageCount : null,
    voltageMin,
    alerts: [...alertSet].map(displayName),
    motors,
    durationMs: (session.endedAt ?? session.samples.at(-1)?.time ?? session.startedAt) - session.startedAt,
  };
}

export function buildSessionCSV(session: TestSession): string {
  const quote = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const rows: string[][] = [
    ['data_hora', 'sessao', 'robo', 'motor', 'porta', 'rpm', 'ticks', 'potencia_comandada', 'tensao_bateria_v', 'alertas'],
  ];
  for (const sample of session.samples) {
    const base = [new Date(sample.time).toISOString(), session.label, session.robotName];
    const voltage = sample.voltage?.toString() ?? '';
    const alerts = sample.alerts.join(' | ');
    if (!sample.motors.length) rows.push([...base, '', '', '', '', '', voltage, alerts]);
    for (const motor of sample.motors) {
      rows.push([
        ...base,
        motor.name,
        String(motor.port),
        String(motor.rpm),
        String(motor.ticks),
        motor.power?.toString() ?? '',
        voltage,
        alerts,
      ]);
    }
  }
  // BOM + ponto e vírgula: abre corretamente no Excel em português.
  return '﻿' + rows.map((row) => row.map(quote).join(';')).join('\r\n');
}

export function downloadFile(content: BlobPart, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSessionCSV(session: TestSession): void {
  const slug = session.label.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'sessao';
  downloadFile(buildSessionCSV(session), `ironlab-${slug}-${session.id}.csv`, 'text/csv;charset=utf-8');
}
