import { describe, expect, it } from 'vitest';
import type { Node } from '@xyflow/react';
import {
  analyzePorts,
  componentAdvice,
  countIssues,
  isDriveName,
  marksByNode,
  nameFormatProblem,
  portTable,
  suggestPort,
} from './portAdvisor';

const hub = (id: string, type: 'controlHub' | 'expansionHub', name: string, moduleAddress?: number): Node => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data: { hubId: id, name, ...(moduleAddress !== undefined ? { moduleAddress } : {}) },
});

const part = (hubId: string, type: 'motor' | 'servo', port: number, configName: string, name = configName): Node => ({
  id: `${hubId}-${type}-${port}`,
  type,
  position: { x: 0, y: 0 },
  data: { hubId, port, name, configName, actuatorId: `a-${hubId}-${type}-${port}` },
});

const CH = hub('control-hub', 'controlHub', 'Control Hub', 173);
const EH = hub('expansion-hub-2', 'expansionHub', 'Expansion Hub 2', 2);

describe('portAdvisor', () => {
  it('robô bem montado não tem conflitos', () => {
    const nodes = [
      CH,
      EH,
      part('control-hub', 'motor', 0, 'frontLeft'),
      part('control-hub', 'motor', 1, 'frontRight'),
      part('control-hub', 'motor', 2, 'backLeft'),
      part('control-hub', 'motor', 3, 'backRight'),
      part('expansion-hub-2', 'motor', 0, 'armMotor'),
      part('expansion-hub-2', 'servo', 0, 'clawServo'),
    ];
    expect(analyzePorts(nodes)).toEqual([]);
  });

  it('nome FTC repetido é conflito, mesmo com maiúsculas diferentes', () => {
    const nodes = [CH, EH, part('control-hub', 'motor', 0, 'armMotor'), part('expansion-hub-2', 'motor', 1, 'ArmMotor')];
    const issues = analyzePorts(nodes);
    const duplicate = issues.find((issue) => issue.code === 'duplicate-name');
    expect(duplicate?.level).toBe('error');
    expect(duplicate?.nodeIds).toHaveLength(2);
    expect(duplicate?.detail).toContain('Expansion Hub 2 · M1');
  });

  it('endereços de hub repetidos e componente sem hub são conflitos', () => {
    const issues = analyzePorts([
      CH,
      hub('expansion-hub-a', 'expansionHub', 'EH A', 2),
      hub('expansion-hub-b', 'expansionHub', 'EH B', 2),
      part('hub-removido', 'motor', 0, 'lift'),
    ]);
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(['hub-address', 'orphan']));
    expect(issues.filter((issue) => issue.level === 'error')).toHaveLength(2);
  });

  it('porta fora da faixa do hub é conflito', () => {
    const issues = analyzePorts([CH, part('control-hub', 'servo', 6, 'servoX')]);
    expect(issues.some((issue) => issue.code === 'port-range' && issue.level === 'error')).toBe(true);
  });

  it('sem nome FTC é alerta e formato ruim é dica', () => {
    const issues = analyzePorts([CH, part('control-hub', 'motor', 0, '', 'Intake'), part('control-hub', 'motor', 1, 'braço esquerdo')]);
    expect(issues.find((issue) => issue.code === 'missing-name')?.level).toBe('warning');
    expect(issues.find((issue) => issue.code === 'name-format')?.level).toBe('tip');
    expect(countIssues(issues)).toEqual({ error: 0, warning: 1, tip: 1 });
  });

  it('ordena do mais grave para o mais leve', () => {
    const issues = analyzePorts([CH, part('control-hub', 'motor', 0, 'a b'), part('control-hub', 'motor', 1, ''), part('control-hub', 'motor', 2, 'x'), part('control-hub', 'motor', 3, 'X')]);
    const levels = issues.map((issue) => issue.level);
    expect(levels).toEqual([...levels].sort((a, b) => ['error', 'warning', 'tip'].indexOf(a) - ['error', 'warning', 'tip'].indexOf(b)));
  });

  it('tração dividida entre hubs é alerta; tração toda no Expansion Hub vira dica', () => {
    const split = analyzePorts([CH, EH, part('control-hub', 'motor', 0, 'frontLeft'), part('expansion-hub-2', 'motor', 0, 'frontRight')]);
    expect(split.find((issue) => issue.code === 'drive-split')?.level).toBe('warning');

    const onExpansion = analyzePorts([CH, EH, part('expansion-hub-2', 'motor', 0, 'leftDrive'), part('expansion-hub-2', 'motor', 1, 'rightDrive')]);
    expect(onExpansion.find((issue) => issue.code === 'drive-on-expansion')?.level).toBe('tip');
    expect(onExpansion.some((issue) => issue.code === 'drive-split')).toBe(false);
  });

  it('cinco servos no mesmo hub geram dica de alimentação', () => {
    const servos = [0, 1, 2, 3, 4].map((port) => part('control-hub', 'servo', port, `servo${port}`));
    expect(analyzePorts([CH, ...servos]).some((issue) => issue.code === 'servo-crowded')).toBe(true);
  });

  it('reconhece nomes de tração comuns e ignora os demais', () => {
    for (const name of ['frontLeft', 'front_right', 'backLeftMotor', 'rearRight', 'leftFront', 'fl', 'RB', 'leftDrive', 'rightMotor', 'driveFL', 'tração esquerda']) {
      expect(isDriveName(name), name).toBe(true);
    }
    for (const name of ['armMotor', 'intake', 'liftLeft', 'leftLift', 'clawServo', '']) {
      expect(isDriveName(name), name).toBe(false);
    }
  });

  it('formato do nome FTC', () => {
    expect(nameFormatProblem('frontLeft')).toBeNull();
    expect(nameFormatProblem('arm_motor2')).toBeNull();
    expect(nameFormatProblem('arm motor')).toBe('tem espaços');
    expect(nameFormatProblem('braço')).toBe('tem acentos ou caracteres especiais');
    expect(nameFormatProblem('arm-motor')).toBe('tem símbolos');
    expect(nameFormatProblem('2motor')).toBe('começa com número');
  });

  it('marca componentes no mapa só com conflitos e alertas (não dicas)', () => {
    const nodes = [CH, part('control-hub', 'motor', 0, 'x'), part('control-hub', 'motor', 1, 'X'), part('control-hub', 'motor', 2, 'a b')];
    const marks = marksByNode(analyzePorts(nodes));
    expect(marks.get('control-hub-motor-0')?.level).toBe('error');
    expect(marks.has('control-hub-motor-2')).toBe(false);
  });

  it('tabela de portas mostra ocupação por hub', () => {
    const table = portTable([CH, EH, part('expansion-hub-2', 'servo', 3, 'claw')]);
    expect(table.map((h) => h.name)).toEqual(['Control Hub', 'Expansion Hub 2']);
    expect(table[0].motors).toHaveLength(4);
    expect(table[1].servos[3].node?.id).toBe('expansion-hub-2-servo-3');
    expect(table[1].servos[3].code).toBe('S3');
  });

  it('sugere porta: tração junto da tração; demais na primeira livre', () => {
    const nodes = [CH, EH, part('expansion-hub-2', 'motor', 0, 'frontLeft'), part('control-hub', 'motor', 0, 'arm')];
    expect(suggestPort(nodes, 'motor', 'frontRight')).toMatchObject({ hubId: 'expansion-hub-2', port: 1 });
    expect(suggestPort(nodes, 'motor', 'intake')).toMatchObject({ hubId: 'control-hub', port: 1 });
    expect(suggestPort([CH], 'motor', 'leftDrive')).toMatchObject({ hubId: 'control-hub', port: 0 });
    const full = [CH, ...[0, 1, 2, 3, 4, 5].map((port) => part('control-hub', 'servo', port, `s${port}`))];
    expect(suggestPort(full, 'servo')).toBeNull();
  });

  it('avisos do cadastro: nome repetido, formato, tração e servos', () => {
    const nodes = [CH, EH, part('control-hub', 'motor', 0, 'frontLeft'), ...[0, 1, 2, 3].map((port) => part('expansion-hub-2', 'servo', port, `s${port}`))];
    const repeated = componentAdvice(nodes, { hubId: 'expansion-hub-2', type: 'motor', port: 1, name: 'Roda', configName: 'FRONTLEFT' });
    expect(repeated[0].level).toBe('error');
    expect(repeated.some((a) => a.level === 'warning' && a.text.includes('Control Hub'))).toBe(true);

    const editingSelf = componentAdvice(nodes, {
      hubId: 'control-hub',
      type: 'motor',
      port: 0,
      name: 'Roda',
      configName: 'frontLeft',
      excludeId: 'control-hub-motor-0',
    });
    expect(editingSelf).toEqual([]);

    const servo = componentAdvice(nodes, { hubId: 'expansion-hub-2', type: 'servo', port: 4, name: 'Garra', configName: 'garra servo' });
    expect(servo.map((a) => a.level)).toEqual(['tip', 'tip']);
  });
});
