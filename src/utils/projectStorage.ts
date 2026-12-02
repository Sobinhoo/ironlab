import type { Edge, Node } from '@xyflow/react';
import { createId } from '../lib/ids';
import { readJSON, readString, removeKey, writeJSON, writeString } from '../lib/storage';

/** Projeto ativo. A chave antiga foi mantida para preservar dados existentes. */
export const STORAGE_KEY = 'ftc-electrical-lab-project';
/** Biblioteca local de projetos (todos os robôs deste dispositivo). */
export const LIBRARY_KEY = 'ironlab-project-library-v1';
/** Conta que recebeu os dados gravados antes da separação por conta (uma vez por dispositivo). */
export const LEGACY_MIGRATED_KEY = 'ironlab.legacyMigratedTo';

/**
 * Cada conta tem a própria biblioteca neste dispositivo: num computador
 * compartilhado do laboratório, quem entra não vê os robôs de outra conta.
 */
export function storageScope(userId: string): { libraryKey: string; projectKey: string; sessionsKey: string } {
  return {
    libraryKey: `${LIBRARY_KEY}:${userId}`,
    projectKey: `${STORAGE_KEY}:${userId}`,
    sessionsKey: `sessions-v1:${userId}`,
  };
}

/**
 * Move os dados gravados antes da separação por conta para a primeira conta
 * que entrar neste dispositivo. Acontece uma única vez; devolve true se moveu.
 */
/** A conta pode receber dados antigos se ninguém os recebeu antes, ou se foi ela. */
export function canClaimLegacy(userId: string): boolean {
  const owner = readString(LEGACY_MIGRATED_KEY, '');
  return owner === '' || owner === userId;
}

export function markLegacyClaimed(userId: string): void {
  writeString(LEGACY_MIGRATED_KEY, userId);
}

export function migrateLegacyStorage(userId: string): boolean {
  if (readString(LEGACY_MIGRATED_KEY, '')) return false;
  const legacyProject = readString(STORAGE_KEY, '');
  const legacyLibrary = readString(LIBRARY_KEY, '');
  if (!legacyProject && !legacyLibrary) return false;
  const scope = storageScope(userId);
  if (legacyProject && !readString(scope.projectKey, '')) writeString(scope.projectKey, legacyProject);
  if (legacyLibrary && !readString(scope.libraryKey, '')) writeString(scope.libraryKey, legacyLibrary);
  removeKey(STORAGE_KEY);
  removeKey(LIBRARY_KEY);
  writeString(LEGACY_MIGRATED_KEY, userId);
  return true;
}

export const SCHEMA_VERSION = 1;

export type MaintenanceType = 'problem' | 'maintenance' | 'inspection' | 'replacement';

export type MaintenanceStatus = 'open' | 'monitoring' | 'resolved';

export type RecordAuthor = { id: string; name: string };

export type MaintenanceRecord = {
  id: string;
  createdAt: string;
  type: MaintenanceType;
  title: string;
  description: string;
  status: MaintenanceStatus;
  resolvedAt?: string;
  /** Intervenção vinculada a uma ocorrência (opcional). */
  relatedIssueId?: string;
  /** Quem registrou. Ausente em registros anteriores à v0.31. */
  author?: RecordAuthor;
  /** Última mudança de situação. */
  updatedAt?: string;
  updatedBy?: RecordAuthor;
};

export type TelemetryRecord = {
  timestamp: string;
  encoderPosition?: number;
  velocity?: number;
  currentAmps?: number;
  power?: number;
};

export type EncoderData = {
  enabled: boolean;
  ticksPerRevolution?: number;
  currentPosition?: number;
  lastUpdated?: string;
};

export type ActuatorHistory = {
  actuatorId: string;
  encoder: EncoderData;
  telemetry: TelemetryRecord[];
  maintenance: MaintenanceRecord[];
};

export type RobotInfo = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Robô da equipe: editado por todos em tempo real (guardado também no servidor). */
  teamId?: string;
};

export type SavedProject = {
  schemaVersion: number;
  robot: RobotInfo;
  ftcConfigurationName: string | null;
  nodes: Node[];
  edges: Edge[];
  actuators: Record<string, ActuatorHistory>;
};

export type LibraryItem = {
  id: string;
  name: string;
  updatedAt: string;
  project: SavedProject;
};

export function createActuatorId(): string {
  return createId('actuator');
}

export function createRobotId(): string {
  return createId('robot');
}

export function createRecordId(): string {
  return createId('record');
}

export function createEmptyHistory(actuatorId: string): ActuatorHistory {
  return { actuatorId, encoder: { enabled: false }, telemetry: [], maintenance: [] };
}

/** Validação estrutural de um projeto vindo do armazenamento ou de um arquivo. */
export function isSavedProject(value: unknown): value is SavedProject {
  if (!value || typeof value !== 'object') return false;
  const project = value as Partial<SavedProject>;
  return (
    project.schemaVersion === SCHEMA_VERSION &&
    Array.isArray(project.nodes) &&
    Array.isArray(project.edges) &&
    !!project.robot &&
    typeof project.robot.id === 'string'
  );
}

/** Aceita projetos de versões anteriores e completa campos opcionais. */
export function coerceProject(value: unknown): SavedProject | null {
  if (!isSavedProject(value)) return null;
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    robot: {
      id: value.robot.id,
      name: typeof value.robot.name === 'string' && value.robot.name.trim() ? value.robot.name : 'Robô sem nome',
      createdAt: typeof value.robot.createdAt === 'string' ? value.robot.createdAt : now,
      updatedAt: typeof value.robot.updatedAt === 'string' ? value.robot.updatedAt : now,
      ...(typeof value.robot.teamId === 'string' && value.robot.teamId ? { teamId: value.robot.teamId } : {}),
    },
    ftcConfigurationName:
      typeof value.ftcConfigurationName === 'string' ? value.ftcConfigurationName : null,
    nodes: value.nodes,
    edges: value.edges,
    actuators:
      value.actuators && typeof value.actuators === 'object' && !Array.isArray(value.actuators)
        ? value.actuators
        : {},
  };
}

/** Remove estado transitório do React Flow antes de persistir. */
function cleanNodes(nodes: Node[]): Node[] {
  return nodes.map((node) => {
    const { selected: _selected, dragging: _dragging, ...rest } = node;
    void _selected;
    void _dragging;
    return rest;
  });
}

export function normalizeProject(project: SavedProject): SavedProject {
  return {
    ...project,
    nodes: cleanNodes(project.nodes),
    edges: project.edges.map((edge) => {
      const { selected: _selected, ...rest } = edge;
      void _selected;
      return rest;
    }),
  };
}

/** Lança erro quando o navegador recusa a gravação. */
export function saveProject(userId: string, project: SavedProject): void {
  if (!writeJSON(storageScope(userId).projectKey, normalizeProject(project))) {
    throw new Error('Armazenamento do navegador cheio ou bloqueado.');
  }
}

export function loadProject(userId: string): SavedProject | null {
  const parsed = readJSON<unknown>(storageScope(userId).projectKey, null);
  if (parsed === null) return null;
  const project = coerceProject(parsed);
  if (!project) console.warn('Projeto salvo incompatível com esta versão.');
  return project;
}

export function deleteSavedProject(userId: string): void {
  removeKey(storageScope(userId).projectKey);
}

export function loadLibrary(userId: string): LibraryItem[] {
  const data = readJSON<unknown>(storageScope(userId).libraryKey, []);
  if (!Array.isArray(data)) return [];
  const items: LibraryItem[] = [];
  for (const raw of data) {
    if (!raw || typeof raw !== 'object') continue;
    const project = coerceProject((raw as Partial<LibraryItem>).project);
    if (!project) continue;
    // Itens antigos ("Salvar como") podiam ter id diferente do robô; o robô manda.
    items.push({
      id: project.robot.id,
      name: project.robot.name,
      updatedAt: project.robot.updatedAt,
      project,
    });
  }
  // Sem duplicatas de robô: fica a versão mais recente.
  const seen = new Set<string>();
  return items
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
}

export function saveLibrary(userId: string, items: LibraryItem[]): boolean {
  return writeJSON(storageScope(userId).libraryKey, items);
}

/** Insere ou atualiza o projeto na biblioteca, mais recente primeiro. */
export function upsertLibrary(items: LibraryItem[], project: SavedProject): LibraryItem[] {
  const entry: LibraryItem = {
    id: project.robot.id,
    name: project.robot.name,
    updatedAt: project.robot.updatedAt,
    project: normalizeProject(project),
  };
  const rest = items.filter((item) => item.id !== entry.id);
  return [entry, ...rest];
}

/** Cópia independente com nova identidade de robô. */
export function cloneProjectAs(project: SavedProject, name: string): SavedProject {
  const now = new Date().toISOString();
  const copy = structuredClone(normalizeProject(project));
  copy.robot = { id: createRobotId(), name, createdAt: now, updatedAt: now };
  return copy;
}
