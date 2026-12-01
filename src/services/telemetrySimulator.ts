import type { HubTelemetry, LiveMotor, LiveServo } from './hubTelemetry';

/**
 * Simulador da ponte HTTP do Control Hub. Gera o mesmo JSON que o robô envia,
 * para treinar a equipe, demonstrar o IRONLab e testar diagnósticos sem hardware.
 * Os valores são sintéticos: nunca devem ser confundidos com medições reais.
 */

export type SimulatorTarget = {
  kind: 'motor' | 'servo';
  name: string;
  port: number;
  model?: string;
};

export type SimulatorOptions = {
  now?: () => number;
  random?: () => number;
  /** Tempo inicial em que o "OpMode" ainda não começou. */
  warmupMs?: number;
  /** Latência simulada da rede, em ms. */
  latencyMs?: [number, number];
};

export type Simulator = {
  read(signal: AbortSignal): Promise<HubTelemetry>;
  reset(): void;
};

type MotorSpec = { maxRpm: number; ticksPerRev: number };

const MOTOR_SPECS: Record<string, MotorSpec> = {
  goBILDA5202SeriesMotor: { maxRpm: 312, ticksPerRev: 537.7 },
  goBILDA5201SeriesMotor: { maxRpm: 223, ticksPerRev: 753.2 },
  RevRobotics20HDHexMotor: { maxRpm: 300, ticksPerRev: 560 },
  RevRobotics40HDHexMotor: { maxRpm: 150, ticksPerRev: 1120 },
  RevRoboticsCoreHexMotor: { maxRpm: 125, ticksPerRev: 288 },
  RevRoboticsUltraplanetaryHDHexMotor: { maxRpm: 300, ticksPerRev: 560 },
};
const DEFAULT_SPEC: MotorSpec = { maxRpm: 312, ticksPerRev: 537.7 };

export const DEFAULT_SIMULATOR_TARGETS: SimulatorTarget[] = [
  { kind: 'motor', name: 'frontLeft', port: 0, model: 'goBILDA5202SeriesMotor' },
  { kind: 'motor', name: 'frontRight', port: 1, model: 'goBILDA5202SeriesMotor' },
  { kind: 'motor', name: 'backLeft', port: 2, model: 'goBILDA5202SeriesMotor' },
  { kind: 'motor', name: 'backRight', port: 3, model: 'goBILDA5202SeriesMotor' },
  { kind: 'motor', name: 'armMotor', port: 0, model: 'RevRobotics40HDHexMotor' },
  { kind: 'servo', name: 'clawServo', port: 0, model: 'Servo' },
  { kind: 'servo', name: 'intakeServo', port: 1, model: 'ContinuousRotationServo' },
];

const STALL_CYCLE_S = 45;
const STALL_START_S = 18;
const STALL_LENGTH_S = 6;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Leitura cancelada.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException('Leitura cancelada.', 'AbortError'));
    }
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function createSimulator(
  getTargets: () => SimulatorTarget[],
  options: SimulatorOptions = {}
): Simulator {
  const now = options.now ?? (() => Date.now());
  const random = options.random ?? Math.random;
  const warmupMs = options.warmupMs ?? 1500;
  const [minLatency, maxLatency] = options.latencyMs ?? [8, 26];

  let startedAt = now();
  let lastReadAt: number | null = null;
  const ticks = new Map<string, number>();

  function reset() {
    startedAt = now();
    lastReadAt = null;
    ticks.clear();
  }

  function targets(): SimulatorTarget[] {
    const list = getTargets().filter((t) => t.name.trim().length > 0);
    const source = list.length ? list : DEFAULT_SIMULATOR_TARGETS;
    const seen = new Set<string>();
    return source.filter((t) => {
      const key = `${t.kind}:${t.name.trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function snapshot(): HubTelemetry {
    const time = now();
    if (time - startedAt < warmupMs) {
      return { status: 'waiting', motors: [], servos: [], voltage: null, timestamp: null, profile: null };
    }
    const t = (time - startedAt - warmupMs) / 1000;
    const dt = lastReadAt === null ? 0 : Math.min(2, (time - lastReadAt) / 1000);
    lastReadAt = time;

    const all = targets();
    const motorTargets = all.filter((target) => target.kind === 'motor');
    const servoTargets = all.filter((target) => target.kind === 'servo');
    const stallIndex = motorTargets.length > 1 ? 1 : 0;
    const cycle = t % STALL_CYCLE_S;
    const stalling = cycle >= STALL_START_S && cycle < STALL_START_S + STALL_LENGTH_S;

    let powerSum = 0;
    const motors: LiveMotor[] = motorTargets.map((target, index) => {
      const spec = MOTOR_SPECS[target.model ?? ''] ?? DEFAULT_SPEC;
      const seed = hash(target.name);
      const period = 7 + seed * 5;
      let power = Math.sin((2 * Math.PI * t) / period + seed * Math.PI * 2) * 0.82;
      if (Math.abs(power) < 0.06) power = 0;
      let rpm = power * spec.maxRpm * (0.9 + random() * 0.05);
      if (stalling && index === stallIndex) {
        power = 0.78;
        rpm = random() * 1.6;
      }
      power = round(power, 2);
      rpm = round(rpm, 1);
      powerSum += Math.abs(power);
      const key = target.name.toLowerCase();
      const ticksPerSecond = (rpm / 60) * spec.ticksPerRev;
      const nextTicks = Math.round((ticks.get(key) ?? Math.round(seed * 4000)) + ticksPerSecond * dt);
      ticks.set(key, nextTicks);
      return {
        name: target.name,
        port: target.port,
        ticks: nextTicks,
        ticksPerSecond: round(ticksPerSecond, 1),
        ticksPerRev: spec.ticksPerRev,
        rpm,
        power,
      };
    });

    const servos: LiveServo[] = servoTargets.map((target) => {
      const seed = hash(target.name);
      const wave = Math.sin((2 * Math.PI * t) / (4 + seed * 3) + seed * 6);
      if (target.model === 'ContinuousRotationServo') {
        return { name: target.name, port: target.port, type: 'continuous', power: round(wave * 0.8, 2) };
      }
      return { name: target.name, port: target.port, type: 'standard', position: round(0.5 + wave * 0.35, 3) };
    });

    // Descarga em dente de serra (troca de bateria a cada ~7 min) + queda sob carga.
    const average = motors.length ? powerSum / motors.length : 0;
    const base = 13.25 - ((t * 0.004) % 1.6);
    const voltage = round(base - average * 0.45 + (random() - 0.5) * 0.04, 2);

    return { status: 'running', timestamp: time, profile: 'lab', motors, servos, voltage };
  }

  return {
    reset,
    async read(signal) {
      await wait(minLatency + random() * (maxLatency - minLatency), signal);
      return snapshot();
    },
  };
}
