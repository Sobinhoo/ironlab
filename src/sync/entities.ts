/**
 * Robô ↔ entidades, diferenças e mesclagem (funções puras).
 *
 * Um robô da equipe é guardado no servidor como um conjunto de entidades
 * (`meta:robot`, `node:<id>`, `edge:<id>`, `actuator:<id>`, `record:<id>`).
 * As mudanças viajam como merge patch JSON (RFC 7386) por entidade: edições
 * em entidades ou campos diferentes se combinam; no mesmo campo vale a última
 * aceita pelo servidor; uma exclusão vence edições concorrentes.
 *
 * Limitação conhecida do RFC 7386: `null` num patch significa "apagar a chave".
 * Valores `null` dentro das entidades são tratados como ausentes.
 */
import type { Edge, Node } from '@xyflow/react';
import {
  SCHEMA_VERSION,
  createEmptyHistory,
  type ActuatorHistory,
  type MaintenanceRecord,
  type RobotInfo,
  type SavedProject,
} from '../utils/projectStorage';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };
export type EntityKind = 'meta' | 'node' | 'edge' | 'actuator' | 'record';
/** Chave `kind:id` → dados da entidade. */
export type EntityMap = Record<string, JsonObject>;
export type EntityOp =
  | { kind: EntityKind; id: string; op: 'patch'; patch: JsonObject }
  | { kind: EntityKind; id: string; op: 'delete' };

const KINDS: readonly EntityKind[] = ['meta', 'node', 'edge', 'actuator', 'record'];
/** Campos que o React Flow recalcula a cada interação: não são sincronizados. */
const TRANSIENT_NODE_KEYS = ['selected', 'dragging', 'measured', 'resizing'];
const TRANSIENT_EDGE_KEYS = ['selected'];

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Cópia JSON: remove `undefined`, funções e protótipos. */
function plain<T>(value: T): Json {
  return JSON.parse(JSON.stringify(value ?? null)) as Json;
}

export function entityKey(kind: EntityKind, id: string): string {
  return `${kind}:${id}`;
}

export function splitKey(key: string): { kind: EntityKind; id: string } {
  const at = key.indexOf(':');
  const kind = key.slice(0, at) as EntityKind;
  if (at < 1 || !KINDS.includes(kind)) throw new Error(`Chave de entidade inválida: ${key}`);
  return { kind, id: key.slice(at + 1) };
}

/** JSON com as chaves em ordem: o banco (jsonb) devolve os objetos com outra ordem. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    isObject(inner)
      ? Object.fromEntries(Object.keys(inner).sort().map((key) => [key, inner[key]]))
      : inner
  );
}

function deepEqual(a: Json | undefined, b: Json | undefined): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

/** RFC 7386: aplica `patch` sobre `target`. */
export function mergePatch(target: Json | undefined, patch: Json): Json {
  if (!isObject(patch)) return patch;
  const result: JsonObject = isObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else result[key] = mergePatch(result[key], value);
  }
  return result;
}

/** O menor merge patch que leva `a` até `b`. */
export function createMergePatch(a: JsonObject, b: JsonObject): JsonObject {
  const patch: JsonObject = {};
  for (const key of Object.keys(a)) if (!(key in b) || b[key] === null) patch[key] = null;
  for (const [key, value] of Object.entries(b)) {
    if (value === null) continue;
    const before = a[key];
    if (deepEqual(before, value)) continue;
    if (isObject(before) && isObject(value)) {
      const sub = createMergePatch(before, value);
      if (Object.keys(sub).length) patch[key] = sub;
    } else {
      patch[key] = value;
    }
  }
  return patch;
}

function without(object: object, keys: readonly string[]): JsonObject {
  const copy = plain(object) as JsonObject;
  for (const key of keys) delete copy[key];
  return copy;
}

/** Divide o projeto em entidades sincronizáveis. */
export function toEntities(project: SavedProject): EntityMap {
  const map: EntityMap = {};
  const meta: JsonObject = { name: project.robot.name };
  if (project.ftcConfigurationName) meta.ftcConfigurationName = project.ftcConfigurationName;
  map[entityKey('meta', 'robot')] = meta;
  for (const node of project.nodes) map[entityKey('node', node.id)] = without(node, TRANSIENT_NODE_KEYS);
  for (const edge of project.edges) map[entityKey('edge', edge.id)] = without(edge, TRANSIENT_EDGE_KEYS);
  for (const history of Object.values(project.actuators)) {
    const { maintenance, ...rest } = history;
    map[entityKey('actuator', history.actuatorId)] = plain(rest) as JsonObject;
    for (const record of maintenance) {
      map[entityKey('record', record.id)] = { ...(plain(record) as JsonObject), actuatorId: history.actuatorId };
    }
  }
  return map;
}

const HUB_TYPES = new Set(['controlHub', 'expansionHub']);

/** Remonta o projeto a partir das entidades (ordem estável: hubs primeiro). */
export function fromEntities(map: EntityMap, robot: RobotInfo): SavedProject {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const actuators: Record<string, ActuatorHistory> = {};
  const records: (MaintenanceRecord & { actuatorId: string })[] = [];
  let meta: JsonObject = {};
  for (const [key, data] of Object.entries(map)) {
    const { kind } = splitKey(key);
    if (kind === 'meta') meta = data;
    else if (kind === 'node') nodes.push(data as unknown as Node);
    else if (kind === 'edge') edges.push(data as unknown as Edge);
    else if (kind === 'actuator') {
      const history = data as unknown as Omit<ActuatorHistory, 'maintenance'>;
      actuators[history.actuatorId] = { ...createEmptyHistory(history.actuatorId), ...history, maintenance: [] };
    } else records.push(data as unknown as MaintenanceRecord & { actuatorId: string });
  }
  records.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  for (const { actuatorId, ...record } of records) {
    actuators[actuatorId] ??= createEmptyHistory(actuatorId);
    actuators[actuatorId].maintenance.push(record);
  }
  const rank = (node: Node) => (HUB_TYPES.has(node.type ?? '') ? 0 : 1);
  nodes.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  edges.sort((a, b) => a.id.localeCompare(b.id));
  return {
    schemaVersion: SCHEMA_VERSION,
    robot: { ...robot, name: typeof meta.name === 'string' ? meta.name : robot.name },
    ftcConfigurationName: typeof meta.ftcConfigurationName === 'string' ? meta.ftcConfigurationName : null,
    nodes,
    edges,
    actuators,
  };
}

/** Operações que levam `before` até `after`. */
export function diffEntities(before: EntityMap, after: EntityMap): EntityOp[] {
  const ops: EntityOp[] = [];
  for (const [key, data] of Object.entries(after)) {
    const { kind, id } = splitKey(key);
    const patch = key in before ? createMergePatch(before[key], data) : data;
    if (Object.keys(patch).length) ops.push({ kind, id, op: 'patch', patch });
  }
  for (const key of Object.keys(before)) {
    if (!(key in after)) ops.push({ ...splitKey(key), op: 'delete' });
  }
  return ops;
}

/**
 * Aplica operações. Patches em chaves de `options.deleted` são ignorados
 * (a exclusão vence edições concorrentes).
 */
export function applyChanges(map: EntityMap, ops: EntityOp[], options: { deleted?: Set<string> } = {}): EntityMap {
  const next: EntityMap = { ...map };
  for (const op of ops) {
    const key = entityKey(op.kind, op.id);
    if (op.op === 'delete') delete next[key];
    else if (!options.deleted?.has(key)) next[key] = mergePatch(next[key], op.patch) as JsonObject;
  }
  return next;
}

/**
 * Reaplica as edições locais pendentes (diferença entre `shadow` e `local`)
 * sobre o novo estado do servidor (`remote`).
 */
export function rebase(shadow: EntityMap, local: EntityMap, remote: EntityMap): EntityMap {
  const deletedRemotely = new Set(Object.keys(shadow).filter((key) => !(key in remote)));
  return applyChanges(remote, diffEntities(shadow, local), { deleted: deletedRemotely });
}
