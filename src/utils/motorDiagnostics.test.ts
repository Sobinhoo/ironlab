import { describe, expect, it } from 'vitest';
import { evaluateMotorDiagnostics } from './motorDiagnostics';

const settings = { minPower: 0.5, maxRpm: 5, durationMs: 3000 };

describe('evaluateMotorDiagnostics', () => {
  it('só ativa o alerta depois da duração configurada', () => {
    const motor = [{ name: 'Arm', rpm: 1, power: 0.8 }];
    const first = evaluateMotorDiagnostics(motor, settings, {}, 1000);
    expect(first.alerts.arm).toMatchObject({ active: false, since: 1000 });

    const later = evaluateMotorDiagnostics(motor, settings, first.timers, 4100);
    expect(later.alerts.arm.active).toBe(true);
  });

  it('zera o temporizador quando o motor volta a girar', () => {
    const stalled = evaluateMotorDiagnostics([{ name: 'arm', rpm: 0, power: 0.9 }], settings, {}, 0);
    const moving = evaluateMotorDiagnostics([{ name: 'arm', rpm: 120, power: 0.9 }], settings, stalled.timers, 5000);
    expect(moving.alerts).toEqual({});
    expect(moving.timers).toEqual({});
  });

  it('ignora motores sem potência informada ou com potência baixa', () => {
    const result = evaluateMotorDiagnostics(
      [
        { name: 'semPotencia', rpm: 0 },
        { name: 'parado', rpm: 0, power: 0.1 },
      ],
      settings,
      {},
      0
    );
    expect(result.alerts).toEqual({});
  });

  it('considera potência negativa (sentido reverso)', () => {
    const result = evaluateMotorDiagnostics([{ name: 'lift', rpm: -2, power: -0.7 }], settings, { lift: 0 }, 3500);
    expect(result.alerts.lift.active).toBe(true);
  });
});
