import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchHubTelemetry,
  isValidIPv4,
  isValidPort,
  type LiveMotor,
  type LiveServo,
} from '../services/hubTelemetry';
import { createSimulator, type Simulator, type SimulatorTarget } from '../services/telemetrySimulator';
import {
  evaluateMotorDiagnostics,
  type DiagnosticAlert,
  type DiagnosticSettings,
} from '../utils/motorDiagnostics';
import type { LiveStatus, TelemetrySource } from './types';

export type HistoryPoint = { time: number; ticks: number; rpm: number };
export type VoltagePoint = { time: number; value: number };

export type TelemetryLogEntry = {
  id: number;
  time: number;
  tone: 'info' | 'ok' | 'warn' | 'error';
  message: string;
};

/** Uma leitura nova e válida, entregue aos consumidores (ex.: gravação de sessão). */
export type TelemetryReading = {
  time: number;
  motors: LiveMotor[];
  servos: LiveServo[];
  voltage: number | null;
  alerts: Record<string, DiagnosticAlert>;
};

type Options = {
  source: TelemetrySource;
  hubIp: string;
  hubPort: string;
  diagnosticSettings: DiagnosticSettings;
  simulatorTargets: SimulatorTarget[];
  onReading?: (reading: TelemetryReading) => void;
  /** Conexão perdida ou encerrada: sessões em gravação devem ser fechadas. */
  onLost?: () => void;
};

const MOTOR_HISTORY = 80;
const VOLTAGE_HISTORY = 240;
const LOG_LIMIT = 200;
const REQUEST_TIMEOUT_MS = 4500;

export function useTelemetry(options: Options) {
  const { source, hubIp, hubPort, diagnosticSettings, simulatorTargets } = options;

  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<LiveStatus>('idle');
  const [message, setMessage] = useState('');
  const [motors, setMotors] = useState<LiveMotor[]>([]);
  const [servos, setServos] = useState<LiveServo[]>([]);
  const [voltage, setVoltage] = useState<number | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [profile, setProfile] = useState<'light' | 'lab' | null>(null);
  const [history, setHistory] = useState<Record<string, HistoryPoint[]>>({});
  const [voltageHistory, setVoltageHistory] = useState<VoltagePoint[]>([]);
  const [diagnostics, setDiagnostics] = useState<Record<string, DiagnosticAlert>>({});
  const [log, setLog] = useState<TelemetryLogEntry[]>([]);

  // Valores lidos dentro do laço de polling sem reiniciá-lo.
  const settingsRef = useRef(diagnosticSettings);
  const targetsRef = useRef(simulatorTargets);
  const onReadingRef = useRef(options.onReading);
  const onLostRef = useRef(options.onLost);
  useEffect(() => {
    settingsRef.current = diagnosticSettings;
    targetsRef.current = simulatorTargets;
    onReadingRef.current = options.onReading;
    onLostRef.current = options.onLost;
  });

  const timersRef = useRef<Record<string, number>>({});
  const activeAlertsRef = useRef<Set<string>>(new Set());
  const logIdRef = useRef(0);
  const simulatorRef = useRef<Simulator | null>(null);

  const appendLog = useCallback((tone: TelemetryLogEntry['tone'], text: string) => {
    logIdRef.current += 1;
    const entry: TelemetryLogEntry = { id: logIdRef.current, time: Date.now(), tone, message: text };
    setLog((previous) => [...previous.slice(-(LOG_LIMIT - 1)), entry]);
  }, []);

  const clearLog = useCallback(() => setLog([]), []);

  const clearReadings = useCallback((includeHistory: boolean) => {
    timersRef.current = {};
    activeAlertsRef.current = new Set();
    setMotors([]);
    setServos([]);
    setVoltage(null);
    setUpdatedAt(null);
    setDiagnostics({});
    if (includeHistory) setHistory({});
  }, []);

  const connect = useCallback((): boolean => {
    if (source === 'hub') {
      if (!isValidPort(hubPort)) {
        setStatus('error');
        setMessage('Informe uma porta HTTP válida (1 a 65535).');
        return false;
      }
      if (!isValidIPv4(hubIp)) {
        setStatus('error');
        setMessage('Informe um endereço IPv4 válido, como 192.168.43.1.');
        return false;
      }
    }
    setStatus('connecting');
    setMessage('');
    clearReadings(true);
    setVoltageHistory([]);
    setLatencyMs(null);
    setProfile(null);
    appendLog('info', `Conectando a ${source === 'simulator' ? 'simulador' : `${hubIp.trim()}:${Number(hubPort)}`}…`);
    setEnabled(true);
    return true;
  }, [source, hubIp, hubPort, appendLog, clearReadings]);

  const disconnect = useCallback(() => {
    setEnabled(false);
    setStatus('idle');
    setMessage('');
    clearReadings(true);
    setVoltageHistory([]);
    setLatencyMs(null);
    setProfile(null);
    onLostRef.current?.();
    appendLog('info', 'Desconectado.');
  }, [appendLog, clearReadings]);

  useEffect(() => {
    if (!enabled) return;

    const port = Number(hubPort);
    const label = source === 'simulator' ? 'simulador' : `${hubIp.trim()}:${port}`;
    let cancelled = false;
    let retryTimer: number | undefined;
    let lastTimestamp: number | null = null;
    let lastTimestampSeenAt = 0;
    let activeController: AbortController | null = null;
    let consecutiveFailures = 0;
    let pollingDelay = 1000; // Conservador até conhecer o perfil da ponte.
    let lastStatus: LiveStatus | null = 'connecting';

    function transition(next: LiveStatus, text: string, tone: TelemetryLogEntry['tone'], logText?: string) {
      setStatus(next);
      setMessage(text);
      if (next !== lastStatus) {
        lastStatus = next;
        appendLog(tone, logText ?? text);
      }
    }

    async function poll() {
      if (cancelled) return;
      const controller = new AbortController();
      activeController = controller;
      const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const started = performance.now();
      try {
        const data =
          source === 'simulator'
            ? await simulator.read(controller.signal)
            : await fetchHubTelemetry(hubIp, port, controller.signal);
        if (cancelled) return;

        // Tempo HTTP da própria leitura (não é intensidade do Wi-Fi).
        const elapsed = performance.now() - started;
        setLatencyMs((previous) =>
          previous === null ? Math.round(elapsed) : Math.round(previous * 0.7 + elapsed * 0.3)
        );
        consecutiveFailures = 0;
        pollingDelay = data.profile === 'lab' ? 250 : 1000;
        setProfile(data.profile);
        const now = Date.now();

        // O servidor pode continuar online depois de o OpMode parar.
        // Não confundir HTTP disponível com telemetria ativa.
        if (data.status === 'waiting' || data.timestamp === null) {
          lastTimestamp = null;
          lastTimestampSeenAt = 0;
          transition(
            'waiting',
            data.status === 'waiting'
              ? 'Control Hub acessível. Aguardando o OpMode iniciar a coleta.'
              : 'Servidor acessível, mas não enviou timestamp válido. Aguardando novas leituras.',
            'warn'
          );
          clearReadings(false);
          return;
        }

        // A ponte pode devolver o mesmo snapshot várias vezes. Não registrar de novo.
        if (data.timestamp === lastTimestamp) {
          if (now - lastTimestampSeenAt > Math.max(3500, pollingDelay * 4)) {
            transition(
              'stale',
              'Servidor acessível, mas o timestamp não mudou. Verifique se o OpMode está ativo.',
              'warn'
            );
            clearReadings(false);
            return;
          }
          transition('connected', '', 'ok', `Telemetria recebida de ${label}.`);
          return;
        }

        lastTimestamp = data.timestamp;
        lastTimestampSeenAt = now;
        const volts =
          typeof data.voltage === 'number' && Number.isFinite(data.voltage) && data.voltage > 0
            ? data.voltage
            : null;

        const { alerts, timers } = evaluateMotorDiagnostics(
          data.motors,
          settingsRef.current,
          timersRef.current,
          now
        );
        timersRef.current = timers;
        const active = new Set(Object.keys(alerts).filter((key) => alerts[key].active));
        for (const key of active) {
          if (!activeAlertsRef.current.has(key)) {
            const motor = data.motors.find((m) => m.name.trim().toLowerCase() === key);
            appendLog('warn', `Possível travamento em ${motor?.name ?? key}: potência alta e RPM baixo.`);
          }
        }
        activeAlertsRef.current = active;

        setDiagnostics(alerts);
        setMotors(data.motors);
        setServos(data.servos);
        setVoltage(volts);
        setUpdatedAt(now);
        transition('connected', '', 'ok', `Telemetria recebida de ${label}.`);
        setHistory((previous) => {
          const next = { ...previous };
          for (const motor of data.motors) {
            const key = motor.name.trim().toLowerCase();
            next[key] = [...(next[key] ?? []), { time: now, ticks: motor.ticks, rpm: motor.rpm }].slice(
              -MOTOR_HISTORY
            );
          }
          return next;
        });
        if (volts !== null) {
          setVoltageHistory((previous) => [...previous.slice(-(VOLTAGE_HISTORY - 1)), { time: now, value: volts }]);
        }
        onReadingRef.current?.({ time: now, motors: data.motors, servos: data.servos, voltage: volts, alerts });
      } catch (error) {
        if (cancelled) return;
        // Nunca mostrar dados antigos como se o Control Hub ainda estivesse conectado.
        lastTimestamp = null;
        lastTimestampSeenAt = 0;
        consecutiveFailures += 1;
        pollingDelay = Math.min(5000, 1000 * Math.pow(2, Math.min(consecutiveFailures - 1, 3)));
        clearReadings(true);
        setLatencyMs(null);
        onLostRef.current?.();
        const text = error instanceof Error ? error.message : 'Falha de conexão';
        const awaitingOpMode = text.includes('ainda não enviou leituras válidas');
        if (awaitingOpMode) {
          transition('waiting', 'Servidor acessível. Aguardando iniciar o OpMode de telemetria.', 'warn');
        } else {
          transition(
            'reconnecting',
            error instanceof DOMException && error.name === 'AbortError'
              ? 'Tempo limite da requisição. Tentando novamente automaticamente.'
              : `${text}. Nova tentativa automática em ${pollingDelay / 1000} s.`,
            'error'
          );
        }
      } finally {
        window.clearTimeout(timeout);
        if (activeController === controller) activeController = null;
        if (!cancelled) retryTimer = window.setTimeout(() => void poll(), pollingDelay);
      }
    }

    // connect() já validou o endereço; os campos ficam bloqueados enquanto conectado.
    if (source === 'hub' && (!isValidPort(hubPort) || !isValidIPv4(hubIp))) return;
    const simulator = simulatorRef.current ?? (simulatorRef.current = createSimulator(() => targetsRef.current));
    if (source === 'simulator') simulator.reset();
    void poll();

    return () => {
      cancelled = true;
      activeController?.abort();
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [enabled, source, hubIp, hubPort, appendLog, clearReadings]);

  return {
    enabled,
    status,
    message,
    motors,
    servos,
    voltage,
    updatedAt,
    latencyMs,
    profile,
    history,
    voltageHistory,
    diagnostics,
    log,
    connect,
    disconnect,
    clearLog,
  };
}

export type Telemetry = ReturnType<typeof useTelemetry>;
