import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_SAMPLES,
  MAX_SESSIONS,
  createSessionStore,
  type SessionSample,
  type TestSession,
} from '../utils/testSessions';
import type { TelemetrySource } from './types';
import type { TelemetryReading } from './useTelemetry';

const SAMPLE_INTERVAL_MS = 1000;

/** @param userId conta logada: cada conta tem as próprias sessões neste dispositivo. */
export function useSessions(userId: string) {
  const [store] = useState(() => createSessionStore(userId));
  const [sessions, setSessions] = useState<TestSession[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [active, setActive] = useState<TestSession | null>(null);
  const [label, setLabel] = useState('Teste de motores');

  const activeRef = useRef<TestSession | null>(null);
  const lastSampleRef = useRef(0);
  const skipSaveRef = useRef(true);

  useEffect(() => {
    let cancelled = false;
    store
      .load()
      .then((list) => {
        if (cancelled) return;
        skipSaveRef.current = true;
        setSessions(list);
        setLoaded(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStorageError(
          error instanceof Error ? `Não foi possível ler as sessões salvas: ${error.message}` : 'Falha ao ler sessões.'
        );
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [store]);

  useEffect(() => {
    if (!loaded) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    let cancelled = false;
    store
      .save(sessions)
      .then(() => {
        if (!cancelled) setStorageError('');
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setStorageError(
            error instanceof Error ? error.message : 'Não foi possível salvar as sessões neste dispositivo.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sessions, loaded, store]);

  const begin = useCallback(
    (robot: { id: string; name: string }, source: TelemetrySource): TestSession | null => {
      if (activeRef.current) return null;
      const now = Date.now();
      const session: TestSession = {
        id: `teste-${now.toString(36)}`,
        robotId: robot.id,
        robotName: robot.name,
        label: label.trim() || 'Teste de motores',
        startedAt: now,
        endedAt: null,
        samples: [],
        source,
      };
      lastSampleRef.current = 0;
      activeRef.current = session;
      setActive(session);
      return session;
    },
    [label]
  );

  /** Encerra a gravação. Sessões sem nenhuma amostra são descartadas. */
  const finish = useCallback((): { session: TestSession; kept: boolean } | null => {
    const running = activeRef.current;
    if (!running) return null;
    const finished: TestSession = { ...running, endedAt: Date.now() };
    activeRef.current = null;
    setActive(null);
    const kept = finished.samples.length > 0;
    if (kept) setSessions((previous) => [finished, ...previous].slice(0, MAX_SESSIONS));
    return { session: finished, kept };
  }, []);

  const record = useCallback((reading: TelemetryReading) => {
    const running = activeRef.current;
    if (!running || reading.time - lastSampleRef.current < SAMPLE_INTERVAL_MS) return;
    lastSampleRef.current = reading.time;
    const sample: SessionSample = {
      time: reading.time,
      voltage: reading.voltage,
      motors: reading.motors.map((m) => ({
        name: m.name,
        port: m.port,
        rpm: m.rpm,
        ticks: m.ticks,
        power: typeof m.power === 'number' && Number.isFinite(m.power) ? m.power : null,
      })),
      alerts: Object.entries(reading.alerts)
        .filter(([, alert]) => alert.active)
        .map(([name]) => name),
    };
    const updated: TestSession = { ...running, samples: [...running.samples, sample].slice(-MAX_SAMPLES) };
    activeRef.current = updated;
    setActive(updated);
  }, []);

  const remove = useCallback((id: string) => {
    setSessions((previous) => previous.filter((session) => session.id !== id));
  }, []);

  const restore = useCallback((session: TestSession) => {
    setSessions((previous) =>
      [session, ...previous.filter((s) => s.id !== session.id)]
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, MAX_SESSIONS)
    );
  }, []);

  const rename = useCallback((id: string, nextLabel: string) => {
    const clean = nextLabel.trim();
    if (!clean) return;
    setSessions((previous) => previous.map((s) => (s.id === id ? { ...s, label: clean } : s)));
  }, []);

  return {
    sessions,
    loaded,
    storageKind: store.kind,
    storageError,
    active,
    label,
    setLabel,
    begin,
    finish,
    record,
    remove,
    restore,
    rename,
  };
}

export type Sessions = ReturnType<typeof useSessions>;
