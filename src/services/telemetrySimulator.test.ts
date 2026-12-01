import { describe, expect, it } from 'vitest';
import { evaluateMotorDiagnostics } from '../utils/motorDiagnostics';
import { parseHubPayload } from './hubTelemetry';
import { createSimulator, type SimulatorTarget } from './telemetrySimulator';

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

const targets: SimulatorTarget[] = [
  { kind: 'motor', name: 'frontLeft', port: 0, model: 'goBILDA5202SeriesMotor' },
  { kind: 'motor', name: 'armMotor', port: 1, model: 'RevRobotics40HDHexMotor' },
  { kind: 'servo', name: 'claw', port: 0, model: 'Servo' },
  { kind: 'motor', name: '', port: 2 },
];

describe('createSimulator', () => {
  it('começa aguardando o OpMode e depois transmite', async () => {
    const time = clock();
    const sim = createSimulator(() => targets, { now: time.now, random: () => 0.5, latencyMs: [0, 0], warmupMs: 1000 });
    const signal = new AbortController().signal;
    expect((await sim.read(signal)).status).toBe('waiting');
    time.advance(1500);
    const running = await sim.read(signal);
    expect(running.status).toBe('running');
    expect(running.timestamp).toBe(time.now());
    // Componentes sem nome FTC não aparecem, como no robô real.
    expect(running.motors.map((m) => m.name)).toEqual(['frontLeft', 'armMotor']);
    expect(running.servos).toEqual([expect.objectContaining({ name: 'claw', type: 'standard' })]);
  });

  it('gera um JSON que a validação real aceita', async () => {
    const time = clock();
    const sim = createSimulator(() => targets, { now: time.now, latencyMs: [0, 0], warmupMs: 0 });
    time.advance(10);
    const payload = await sim.read(new AbortController().signal);
    const parsed = parseHubPayload({ ...payload, batteryVoltage: payload.voltage, monitor: { profile: payload.profile } });
    expect(parsed.motors).toHaveLength(2);
    expect(typeof parsed.voltage).toBe('number');
  });

  it('simula um travamento detectável pelo diagnóstico', async () => {
    const time = clock();
    const sim = createSimulator(() => targets, { now: time.now, random: () => 0.5, latencyMs: [0, 0], warmupMs: 0 });
    const signal = new AbortController().signal;
    let timers: Record<string, number> = {};
    let active = false;
    // Avança até o meio da janela de travamento (18 s a 24 s do ciclo).
    for (let t = 0; t <= 23_000; t += 250) {
      time.advance(250);
      const reading = await sim.read(signal);
      const result = evaluateMotorDiagnostics(reading.motors, { minPower: 0.5, maxRpm: 5, durationMs: 3000 }, timers, time.now());
      timers = result.timers;
      active = active || Boolean(result.alerts.armmotor?.active);
    }
    expect(active).toBe(true);
  });

  it('respeita o cancelamento da leitura', async () => {
    const sim = createSimulator(() => targets, { latencyMs: [50, 50] });
    const controller = new AbortController();
    const pending = sim.read(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
