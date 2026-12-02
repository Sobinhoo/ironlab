import { describe, expect, it } from 'vitest';
import { fetchHubTelemetry, isLocalIPv4, isValidIPv4, isValidPort, parseHubPayload } from './hubTelemetry';

describe('parseHubPayload', () => {
  it('aceita a resposta de espera do OpMode', () => {
    expect(parseHubPayload({ status: 'waiting' })).toMatchObject({ status: 'waiting', motors: [], timestamp: null });
  });

  it('normaliza motores e servos válidos e descarta inválidos', () => {
    const result = parseHubPayload({
      status: 'running',
      timestamp: 1733000000000,
      batteryVoltage: 12.6,
      monitor: { profile: 'lab' },
      motors: [
        { name: 'frontLeft', port: 0, ticks: 10, ticksPerSecond: 2, ticksPerRev: 537.7, rpm: 30, power: 0.4, extra: true },
        { name: 'semPotencia', port: 1, ticks: 1, ticksPerSecond: 0, ticksPerRev: 28, rpm: 0, power: 'x' },
        { name: 'quebrado', port: 2, ticks: 'NaN' },
      ],
      servos: [
        { name: 'claw', port: 0, type: 'standard', position: 0.5 },
        { name: 'roller', port: 1, type: 'continuous', power: -0.3 },
        { name: 'semValor', port: 2, type: 'standard' },
      ],
    });
    expect(result.profile).toBe('lab');
    expect(result.motors).toEqual([
      { name: 'frontLeft', port: 0, ticks: 10, ticksPerSecond: 2, ticksPerRev: 537.7, rpm: 30, power: 0.4 },
      { name: 'semPotencia', port: 1, ticks: 1, ticksPerSecond: 0, ticksPerRev: 28, rpm: 0 },
    ]);
    expect(result.servos.map((s) => s.name)).toEqual(['claw', 'roller']);
    expect(result.voltage).toBe(12.6);
  });

  it('não inventa timestamp ausente', () => {
    expect(parseHubPayload({ status: 'running', motors: [] }).timestamp).toBeNull();
  });

  it('recusa estados desconhecidos e listas ausentes', () => {
    expect(() => parseHubPayload({ status: 'ok' })).toThrow(/Estado desconhecido/);
    expect(() => parseHubPayload({ status: 'running' })).toThrow(/motores/);
    expect(() => parseHubPayload(null)).toThrow(/JSON inválida/);
  });
});

describe('validação de endereço', () => {
  it('valida IPv4 e porta', () => {
    expect(isValidIPv4('192.168.43.1')).toBe(true);
    expect(isValidIPv4('192.168.43')).toBe(false);
    expect(isValidIPv4('256.1.1.1')).toBe(false);
    expect(isValidPort('8765')).toBe(true);
    expect(isValidPort('0')).toBe(false);
    expect(isValidPort('70000')).toBe(false);
  });
});

describe('isLocalIPv4', () => {
  it('aceita endereços da rede local e do próprio computador', () => {
    for (const ip of ['192.168.43.1', '192.168.49.1', '10.0.0.5', '172.16.0.1', '172.31.255.254', '127.0.0.1', '169.254.10.20']) {
      expect(isLocalIPv4(ip)).toBe(true);
    }
  });

  it('recusa endereços da internet e formatos inválidos', () => {
    for (const ip of ['8.8.8.8', '172.32.0.1', '172.15.0.1', '1.2.3.4', '192.169.0.1', 'evil.com', '', '192.168.1']) {
      expect(isLocalIPv4(ip)).toBe(false);
    }
  });
});

describe('fetchHubTelemetry fora da rede local', () => {
  it('nem tenta conectar a um endereço da internet', async () => {
    await expect(fetchHubTelemetry('8.8.8.8', 80, new AbortController().signal)).rejects.toThrow(/rede local/);
  });
});
