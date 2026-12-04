/**
 * Análise das portas do robô (funções puras): conflitos, boas práticas e
 * sugestões de porta. Nada aqui altera o mapa; o resultado só orienta a equipe.
 *
 * Níveis:
 *  - error: impede o robô de funcionar como esperado (nome repetido, endereço de
 *    hub repetido, componente sem hub, porta inexistente);
 *  - warning: funciona, mas atrapalha a leitura ao vivo ou o desempenho;
 *  - tip: boa prática recomendada.
 */
import type { Node } from '@xyflow/react';
import { isActuatorNode, orderedHubs } from './mapLayout';

export type PortIssueLevel = 'error' | 'warning' | 'tip';

export type PortIssueCode =
  | 'duplicate-name'
  | 'missing-name'
  | 'name-format'
  | 'hub-address'
  | 'orphan'
  | 'port-range'
  | 'drive-split'
  | 'drive-on-expansion'
  | 'servo-crowded';

export type PortIssue = {
  /** Estável entre análises (código + componentes envolvidos). */
  id: string;
  level: PortIssueLevel;
  code: PortIssueCode;
  title: string;
  detail: string;
  /** Componentes ou hubs envolvidos (para "Ver no mapa"). */
  nodeIds: string[];
  hubId?: string;
};

export type ComponentKind = 'motor' | 'servo';

export const PORT_COUNT: Record<ComponentKind, number> = { motor: 4, servo: 6 };

const LEVEL_RANK: Record<PortIssueLevel, number> = { error: 3, warning: 2, tip: 1 };

export const LEVEL_LABEL: Record<PortIssueLevel, string> = {
  error: 'Conflito',
  warning: 'Atenção',
  tip: 'Boa prática',
};

export function portCode(type: ComponentKind, port: number): string {
  return `${type === 'motor' ? 'M' : 'S'}${port}`;
}

function kindOf(node: Node): ComponentKind {
  return node.type === 'servo' ? 'servo' : 'motor';
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const nameKey = (name: string) => name.trim().toLowerCase();

/** Problema de formato num nome FTC, ou null se estiver bom. */
export function nameFormatProblem(name: string): string | null {
  const value = name.trim();
  if (!value) return null;
  if (/\s/.test(value)) return 'tem espaços';
  if (/[^ -~]/.test(value)) return 'tem acentos ou caracteres especiais';
  if (/[^A-Za-z0-9_]/.test(value)) return 'tem símbolos';
  if (/^[0-9]/.test(value)) return 'começa com número';
  if (value.length > 30) return 'é muito longo';
  return null;
}

const DRIVE_PATTERNS = [
  /(front|back|rear)(left|right)/,
  /(left|right)(front|back|rear)/,
  /^(fl|fr|bl|br|lf|rf|lb|rb|lr|rr)(motor|drive|wheel)?$/,
  /drive/,
  /wheel/,
  /^(left|right)(motor)?$/,
  /tracao/,
];

/** Nome típico de motor de tração (frontLeft, leftDrive, fl, rightMotor…). */
export function isDriveName(name: string): boolean {
  const value = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  return value.length > 0 && DRIVE_PATTERNS.some((pattern) => pattern.test(value));
}

function isDriveMotor(node: Node): boolean {
  return node.type === 'motor' && (isDriveName(text(node.data.configName)) || isDriveName(text(node.data.name)));
}

type HubInfo = { id: string; name: string; control: boolean; address: number | null };

function hubInfos(nodes: Node[]): HubInfo[] {
  return orderedHubs(nodes).map((hub) => ({
    id: hub.id,
    name: text(hub.data.name) || (hub.type === 'controlHub' ? 'Control Hub' : 'Expansion Hub'),
    control: hub.type === 'controlHub',
    address: typeof hub.data.moduleAddress === 'number' ? hub.data.moduleAddress : null,
  }));
}

/** "frontLeft (Control Hub · M0)". */
export function describeComponent(node: Node, hubName: string): string {
  const name = text(node.data.configName) || text(node.data.name) || portCode(kindOf(node), Number(node.data.port ?? 0));
  return `${name} (${hubName} · ${portCode(kindOf(node), Number(node.data.port ?? 0))})`;
}

function listNames(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

/** Todos os conflitos e recomendações do mapa, do mais grave ao mais leve. */
export function analyzePorts(nodes: Node[]): PortIssue[] {
  const hubs = hubInfos(nodes);
  const hubById = new Map(hubs.map((hub) => [hub.id, hub]));
  const actuators = nodes.filter(isActuatorNode);
  const hubName = (id: unknown) => hubById.get(String(id ?? ''))?.name ?? 'hub removido';
  const issues: PortIssue[] = [];

  // Componentes sem hub ou em porta inexistente.
  for (const node of actuators) {
    const kind = kindOf(node);
    const port = Number(node.data.port);
    if (!hubById.has(String(node.data.hubId ?? ''))) {
      issues.push({
        id: `orphan:${node.id}`,
        level: 'error',
        code: 'orphan',
        title: `${text(node.data.name) || 'Componente'} sem hub`,
        detail: 'O hub deste componente não está mais no mapa. Remova o componente ou cadastre-o de novo numa porta livre.',
        nodeIds: [node.id],
      });
    }
    if (!Number.isInteger(port) || port < 0 || port >= PORT_COUNT[kind]) {
      issues.push({
        id: `port-range:${node.id}`,
        level: 'error',
        code: 'port-range',
        title: `Porta inexistente: ${text(node.data.name) || kind}`,
        detail: `Hubs REV têm portas ${kind === 'motor' ? 'M0 a M3' : 'S0 a S5'}. Confira a configuração do robô.`,
        nodeIds: [node.id],
      });
    }
  }

  // Nomes FTC repetidos (o hardwareMap e a leitura ao vivo não sabem qual usar).
  const byName = new Map<string, Node[]>();
  for (const node of actuators) {
    const key = nameKey(text(node.data.configName));
    if (!key) continue;
    byName.set(key, [...(byName.get(key) ?? []), node]);
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const name = text(group[0].data.configName);
    issues.push({
      id: `duplicate-name:${group.map((node) => node.id).sort().join(',')}`,
      level: 'error',
      code: 'duplicate-name',
      title: `Nome FTC repetido: ${name}`,
      detail: `${listNames(group.map((node) => describeComponent(node, hubName(node.data.hubId))))} usam o mesmo nome. Cada dispositivo da configuração precisa de um nome único (maiúsculas e minúsculas não diferenciam aqui).`,
      nodeIds: group.map((node) => node.id),
    });
  }

  // Endereços de hub repetidos no barramento RS485.
  const byAddress = new Map<number, HubInfo[]>();
  for (const hub of hubs) {
    if (hub.address === null) continue;
    byAddress.set(hub.address, [...(byAddress.get(hub.address) ?? []), hub]);
  }
  for (const [address, group] of byAddress) {
    if (group.length < 2) continue;
    issues.push({
      id: `hub-address:${address}`,
      level: 'error',
      code: 'hub-address',
      title: `Endereço ${address} repetido`,
      detail: `${listNames(group.map((hub) => hub.name))} têm o mesmo endereço. Hubs ligados entre si precisam de endereços diferentes; altere pelo REV Hardware Client.`,
      nodeIds: group.map((hub) => hub.id),
      hubId: group[0].id,
    });
  }

  // Sem nome FTC: a telemetria não encontra o componente.
  for (const node of actuators) {
    if (text(node.data.configName)) continue;
    issues.push({
      id: `missing-name:${node.id}`,
      level: 'warning',
      code: 'missing-name',
      title: `${text(node.data.name) || 'Componente'} sem nome FTC`,
      detail: `${hubName(node.data.hubId)} · ${portCode(kindOf(node), Number(node.data.port ?? 0))}. Sem o nome usado no hardwareMap, a leitura ao vivo não encontra este componente.`,
      nodeIds: [node.id],
      hubId: String(node.data.hubId ?? ''),
    });
  }

  // Tração dividida entre hubs.
  const drive = actuators.filter(isDriveMotor);
  const driveHubs = [...new Set(drive.map((node) => String(node.data.hubId ?? '')))].filter((id) => hubById.has(id));
  if (driveHubs.length > 1) {
    issues.push({
      id: `drive-split:${drive.map((node) => node.id).sort().join(',')}`,
      level: 'warning',
      code: 'drive-split',
      title: 'Motores de tração em hubs diferentes',
      detail: `${listNames(drive.map((node) => describeComponent(node, hubName(node.data.hubId))))}. Cada hub é lido separadamente: com a tração dividida, as rodas recebem comandos e leituras em momentos diferentes. Deixe os motores de tração no mesmo hub.`,
      nodeIds: drive.map((node) => node.id),
    });
  }

  // Tração toda no Expansion Hub com o Control Hub livre.
  const control = hubs.find((hub) => hub.control);
  if (control && drive.length > 0 && driveHubs.length === 1 && driveHubs[0] !== control.id) {
    const freeOnControl =
      PORT_COUNT.motor -
      actuators.filter((node) => node.type === 'motor' && String(node.data.hubId) === control.id).length;
    if (freeOnControl >= drive.length) {
      issues.push({
        id: `drive-on-expansion:${driveHubs[0]}`,
        level: 'tip',
        code: 'drive-on-expansion',
        title: 'Tração pode ir para o Control Hub',
        detail: `Os motores de tração estão em ${hubName(driveHubs[0])} e o ${control.name} tem ${freeOnControl} portas de motor livres. O Control Hub fala com as próprias portas sem passar pelo cabo RS485, o que deixa o laço do OpMode mais rápido.`,
        nodeIds: drive.map((node) => node.id),
        hubId: driveHubs[0],
      });
    }
  }

  // Muitos servos no mesmo hub.
  for (const hub of hubs) {
    const servos = actuators.filter((node) => node.type === 'servo' && String(node.data.hubId) === hub.id);
    if (servos.length < 5) continue;
    issues.push({
      id: `servo-crowded:${hub.id}`,
      level: 'tip',
      code: 'servo-crowded',
      title: `${servos.length} servos em ${hub.name}`,
      detail: 'As portas de servo do hub dividem a mesma alimentação. Com servos de alto torque, distribua entre os hubs ou use um Servo Power Module (REV).',
      nodeIds: servos.map((node) => node.id),
      hubId: hub.id,
    });
  }

  // Formato dos nomes FTC.
  for (const node of actuators) {
    const name = text(node.data.configName);
    const problem = nameFormatProblem(name);
    if (!problem) continue;
    issues.push({
      id: `name-format:${node.id}`,
      level: 'tip',
      code: 'name-format',
      title: `Nome FTC “${name}” ${problem}`,
      detail: 'Prefira nomes curtos com letras, números e _, sem espaços nem acentos (ex.: frontLeft, armMotor). O nome precisa ser idêntico no código, no Driver Station e no IRONLab.',
      nodeIds: [node.id],
      hubId: String(node.data.hubId ?? ''),
    });
  }

  return issues.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
}

export type IssueCounts = Record<PortIssueLevel, number>;

export function countIssues(issues: PortIssue[]): IssueCounts {
  const counts: IssueCounts = { error: 0, warning: 0, tip: 0 };
  for (const issue of issues) counts[issue.level]++;
  return counts;
}

export type NodeMark = { level: PortIssueLevel; titles: string[] };

/**
 * Pior nível por componente (só conflitos e alertas: dicas ficam na área Portas
 * para não poluir o mapa).
 */
export function marksByNode(issues: PortIssue[]): Map<string, NodeMark> {
  const marks = new Map<string, NodeMark>();
  for (const issue of issues) {
    if (issue.level === 'tip') continue;
    for (const id of issue.nodeIds) {
      const current = marks.get(id);
      if (!current) marks.set(id, { level: issue.level, titles: [issue.title] });
      else {
        current.titles.push(issue.title);
        if (LEVEL_RANK[issue.level] > LEVEL_RANK[current.level]) current.level = issue.level;
      }
    }
  }
  return marks;
}

export type PortSlot = {
  type: ComponentKind;
  port: number;
  code: string;
  node: Node | null;
  mark: NodeMark | null;
};

export type HubPorts = {
  id: string;
  name: string;
  control: boolean;
  address: number | null;
  motors: PortSlot[];
  servos: PortSlot[];
};

/** Tabela de portas de cada hub, na ordem do mapa. */
export function portTable(nodes: Node[], marks: Map<string, NodeMark> = new Map()): HubPorts[] {
  const actuators = nodes.filter(isActuatorNode);
  return hubInfos(nodes).map((hub) => {
    const slots = (type: ComponentKind) =>
      Array.from({ length: PORT_COUNT[type] }, (_, port) => {
        const node =
          actuators.find((n) => n.type === type && String(n.data.hubId) === hub.id && Number(n.data.port) === port) ?? null;
        return { type, port, code: portCode(type, port), node, mark: node ? marks.get(node.id) ?? null : null };
      });
    return { ...hub, motors: slots('motor'), servos: slots('servo') };
  });
}

export type PortSuggestion = { hubId: string; hubName: string; type: ComponentKind; port: number; reason: string };

/**
 * Melhor porta livre para o próximo componente. Tração vai para o hub que já tem
 * tração (ou o Control Hub); os demais, para o primeiro hub com porta livre.
 */
export function suggestPort(nodes: Node[], type: ComponentKind, nameHint = ''): PortSuggestion | null {
  const hubs = hubInfos(nodes);
  const actuators = nodes.filter(isActuatorNode);
  const freePorts = (hubId: string) =>
    Array.from({ length: PORT_COUNT[type] }, (_, port) => port).filter(
      (port) => !actuators.some((n) => n.type === type && String(n.data.hubId) === hubId && Number(n.data.port) === port)
    );

  if (type === 'motor' && isDriveName(nameHint)) {
    const driveHub = actuators.find(isDriveMotor)?.data.hubId;
    const preferred = [
      ...hubs.filter((hub) => hub.id === driveHub),
      ...hubs.filter((hub) => hub.control && hub.id !== driveHub),
      ...hubs.filter((hub) => hub.id !== driveHub && !hub.control),
    ];
    for (const hub of preferred) {
      const port = freePorts(hub.id)[0];
      if (port === undefined) continue;
      const reason =
        hub.id === driveHub
          ? 'Junto dos outros motores de tração.'
          : hub.control
            ? 'Tração no Control Hub: leitura mais rápida.'
            : 'Primeiro hub com porta de motor livre.';
      return { hubId: hub.id, hubName: hub.name, type, port, reason };
    }
    return null;
  }

  for (const hub of hubs) {
    const port = freePorts(hub.id)[0];
    if (port !== undefined) {
      return { hubId: hub.id, hubName: hub.name, type, port, reason: 'Primeira porta livre, na ordem dos hubs.' };
    }
  }
  return null;
}

export type Advice = { level: PortIssueLevel; text: string };

/**
 * Avisos imediatos ao cadastrar ou editar um componente (antes de salvar).
 * `excludeId` ignora o próprio componente na edição.
 */
export function componentAdvice(
  nodes: Node[],
  input: { hubId: string; type: ComponentKind; port: number; name: string; configName: string; excludeId?: string }
): Advice[] {
  const advice: Advice[] = [];
  const hubs = hubInfos(nodes);
  const hubName = (id: unknown) => hubs.find((hub) => hub.id === String(id ?? ''))?.name ?? 'hub removido';
  const others = nodes.filter((node) => isActuatorNode(node) && node.id !== input.excludeId);
  const configName = input.configName.trim();

  if (configName) {
    const clash = others.find((node) => nameKey(text(node.data.configName)) === nameKey(configName));
    if (clash) {
      advice.push({
        level: 'error',
        text: `“${configName}” já é usado por ${describeComponent(clash, hubName(clash.data.hubId))}. Cada dispositivo precisa de um nome único.`,
      });
    }
    const problem = nameFormatProblem(configName);
    if (problem) {
      advice.push({ level: 'tip', text: `O nome ${problem}. Prefira letras, números e _ (ex.: frontLeft).` });
    }
  }

  const drive = input.type === 'motor' && (isDriveName(configName) || isDriveName(input.name));
  if (drive) {
    const otherDrive = others.filter(isDriveMotor);
    const elsewhere = otherDrive.find((node) => String(node.data.hubId) !== input.hubId);
    if (elsewhere) {
      advice.push({
        level: 'warning',
        text: `Os outros motores de tração estão em ${hubName(elsewhere.data.hubId)}. Mantenha a tração no mesmo hub.`,
      });
    } else {
      const control = hubs.find((hub) => hub.control);
      const target = hubs.find((hub) => hub.id === input.hubId);
      if (control && target && !target.control) {
        const free = PORT_COUNT.motor - others.filter((n) => n.type === 'motor' && String(n.data.hubId) === control.id).length;
        if (free > 0) {
          advice.push({
            level: 'tip',
            text: `Motor de tração rende melhor no ${control.name} (${free} ${free === 1 ? 'porta livre' : 'portas livres'}).`,
          });
        }
      }
    }
  }

  if (input.type === 'servo') {
    const servos = others.filter((n) => n.type === 'servo' && String(n.data.hubId) === input.hubId).length;
    if (servos >= 4) {
      advice.push({
        level: 'tip',
        text: `${hubName(input.hubId)} já tem ${servos} servos. Servos de alto torque podem precisar de outro hub ou de um Servo Power Module.`,
      });
    }
  }
  return advice;
}

export type GoodPractice = { id: string; title: string; text: string };

/** Boas práticas de ligação mostradas na área Portas. */
export const GOOD_PRACTICES: GoodPractice[] = [
  {
    id: 'unique-names',
    title: 'Um nome único por dispositivo',
    text: 'Use o mesmo nome no código (hardwareMap), na configuração do Driver Station e no IRONLab. Nomes curtos, sem espaços nem acentos: frontLeft, armMotor, clawServo.',
  },
  {
    id: 'drive-same-hub',
    title: 'Tração no mesmo hub',
    text: 'Os motores das rodas devem ficar juntos, de preferência no Control Hub. Assim as leituras dos encoders chegam no mesmo instante e o robô anda reto.',
  },
  {
    id: 'label-cables',
    title: 'Etiquete os cabos com a porta',
    text: 'Uma etiqueta “M0”, “S3” em cada ponta evita trocar motores de porta depois de uma desmontagem. Confira com o mapa antes de ligar o robô.',
  },
  {
    id: 'encoder-cables',
    title: 'Encoder ligado junto do motor',
    text: 'O cabo do encoder vai na porta de encoder com o mesmo número da porta do motor. Encoder solto ou trocado é a causa mais comum de RPM zerado ou invertido.',
  },
  {
    id: 'cable-routing',
    title: 'Cabos presos e longe de partes móveis',
    text: 'Prenda os cabos com abraçadeiras, deixe uma folga perto dos conectores e afaste-os de engrenagens, correntes e rodas.',
  },
  {
    id: 'hub-addresses',
    title: 'Endereços de hub diferentes',
    text: 'Com mais de um hub ligado pelo cabo RS485, cada um precisa de um endereço próprio. Ajuste pelo REV Hardware Client e importe a configuração de novo.',
  },
  {
    id: 'servo-mode',
    title: 'Servo no modo certo',
    text: 'Servo posicional e servo de rotação contínua são configurados de formas diferentes. Confira o tipo na configuração antes de testar.',
  },
  {
    id: 'reimport',
    title: 'Mudou a configuração? Importe de novo',
    text: 'Depois de alterar a configuração no Driver Station, importe o arquivo no IRONLab. O histórico de manutenção de cada atuador é preservado.',
  },
  {
    id: 'power-check',
    title: 'Confira a energia antes de cada partida',
    text: 'Bateria carregada, conectores de energia firmes e chave liga/desliga acessível. Conexões frouxas causam quedas de energia no meio da partida.',
  },
];
