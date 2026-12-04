import { useCallback, useEffect, useRef, useState } from 'react';
import { useEdgesState, useNodesState, type Edge, type Node } from '@xyflow/react';
import type { FTCConfiguration } from '../utils/ftcLogParser';
import {
  arrangeNodes,
  componentPosition,
  hubPosition,
  isActuatorNode,
  isHubNode,
  type XY,
} from '../utils/mapLayout';
import {
  SCHEMA_VERSION,
  cloneProjectAs,
  coerceProject,
  createActuatorId,
  createEmptyHistory,
  createRecordId,
  createRobotId,
  loadLibrary,
  loadProject,
  migrateLegacyStorage,
  saveLibrary,
  saveProject,
  upsertLibrary,
  type ActuatorHistory,
  type LibraryItem,
  type MaintenanceRecord,
  type MaintenanceStatus,
  type MaintenanceType,
  type RecordAuthor,
  type RobotInfo,
  type SavedProject,
} from '../utils/projectStorage';
import { downloadFile } from '../utils/testSessions';
import { createNoteNode, isNoteNode, noteData, patchNote, type NoteColor, type NotePatch } from '../utils/notes';
import { removeKey } from '../lib/storage';
import { applyChanges, diffEntities, fromEntities, toEntities, type EntityMap, type EntityOp } from '../sync/entities';
import { shadowKey } from '../sync/robotSync';
import type { ComponentType } from './types';

type Snapshot = { nodes: Node[]; edges: Edge[]; ftcConfigurationName: string | null };

export type SaveState = {
  status: 'idle' | 'saved' | 'error';
  at: number | null;
  error: string;
};

export type ComponentDraft = { name: string; configName: string; model?: string };

export type ImportSummary = { hubs: number; motors: number; servos: number; reused: number };

const HISTORY_LIMIT = 60;
const AUTOSAVE_DELAY_MS = 400;

function createInitialNodes(): Node[] {
  return [
    {
      id: 'control-hub',
      type: 'controlHub',
      position: hubPosition(0),
      data: { hubId: 'control-hub', name: 'Control Hub', source: 'manual' },
    },
  ];
}

function createBlankProject(name: string): SavedProject {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    robot: { id: createRobotId(), name, createdAt: now, updatedAt: now },
    ftcConfigurationName: null,
    nodes: createInitialNodes(),
    edges: [],
    actuators: {},
  };
}

function nextRobotName(library: LibraryItem[]): string {
  const names = new Set(library.map((item) => item.name.trim().toLowerCase()));
  for (let n = library.length + 1; ; n++) {
    const candidate = `Robô ${String(n).padStart(2, '0')}`;
    if (!names.has(candidate.toLowerCase())) return candidate;
  }
}

function freeHubSlot(nodes: Node[]): XY {
  const hubs = nodes.filter(isHubNode);
  for (let index = hubs.length; index < hubs.length + 20; index++) {
    const candidate = hubPosition(index);
    const busy = hubs.some(
      (hub) => Math.abs(hub.position.x - candidate.x) < 600 && Math.abs(hub.position.y - candidate.y) < 400
    );
    if (!busy) return candidate;
  }
  return hubPosition(hubs.length);
}

/** Mantém o que o React Flow calcula na tela (seleção, medidas) ao trocar um nó pelo vindo do servidor. */
function keepTransient<T extends Node | Edge>(incoming: T[], current: T[]): T[] {
  const byId = new Map(current.map((item) => [item.id, item]));
  return incoming.map((item) => {
    const previous = byId.get(item.id) as (T & { measured?: unknown; dragging?: boolean }) | undefined;
    if (!previous) return item;
    const merged = { ...item } as T & { measured?: unknown; dragging?: boolean };
    if (previous.selected !== undefined) merged.selected = previous.selected;
    if (previous.measured !== undefined) merged.measured = previous.measured;
    if (previous.dragging !== undefined) merged.dragging = previous.dragging;
    return JSON.stringify(merged) === JSON.stringify(previous) ? previous : merged;
  });
}

/** Aplica nas versões do desfazer as mudanças que vieram de outras pessoas (nós e cabos). */
function rebaseSnapshot(snap: Snapshot, ops: EntityOp[], robot: RobotInfo): Snapshot {
  const graph = ops.filter((op) => op.kind === 'node' || op.kind === 'edge');
  if (!graph.length) return snap;
  const base = toEntities({ schemaVersion: SCHEMA_VERSION, robot, ftcConfigurationName: null, nodes: snap.nodes, edges: snap.edges, actuators: {} });
  const next = fromEntities(applyChanges(base, graph), robot);
  return { ...snap, nodes: next.nodes, edges: next.edges };
}

/** @param userId conta logada: cada conta tem a própria biblioteca neste dispositivo. */
export function useProject(userId: string) {
  const [initial] = useState<SavedProject>(() => {
    migrateLegacyStorage(userId);
    return loadProject(userId) ?? createBlankProject('Robô 01');
  });
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [robot, setRobot] = useState<RobotInfo>(initial.robot);
  const [actuators, setActuators] = useState<Record<string, ActuatorHistory>>(initial.actuators);
  const [ftcConfigurationName, setFtcConfigurationName] = useState<string | null>(
    initial.ftcConfigurationName
  );
  const [library, setLibrary] = useState<LibraryItem[]>(() => loadLibrary(userId));
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle', at: null, error: '' });
  const [historyCounts, setHistoryCounts] = useState({ past: 0, future: 0 });

  // Última versão confirmada do estado, para ações fora do ciclo de render.
  const stateRef = useRef({ nodes, edges, robot, actuators, ftcConfigurationName });
  useEffect(() => {
    stateRef.current = { nodes, edges, robot, actuators, ftcConfigurationName };
  });
  const libraryRef = useRef(library);
  const pastRef = useRef<Snapshot[]>([]);
  const futureRef = useRef<Snapshot[]>([]);

  const commitLibrary = useCallback((next: LibraryItem[]): boolean => {
    libraryRef.current = next;
    setLibrary(next);
    return saveLibrary(userId, next);
  }, [userId]);

  const buildProject = useCallback((): SavedProject => {
    const s = stateRef.current;
    return {
      schemaVersion: SCHEMA_VERSION,
      robot: { ...s.robot, updatedAt: new Date().toISOString() },
      ftcConfigurationName: s.ftcConfigurationName,
      nodes: s.nodes,
      edges: s.edges,
      actuators: s.actuators,
    };
  }, []);

  const persist = useCallback(
    (project: SavedProject): boolean => {
      try {
        saveProject(userId, project);
      } catch (error) {
        setSaveState({
          status: 'error',
          at: Date.now(),
          error: error instanceof Error ? error.message : 'Falha ao salvar o projeto.',
        });
        return false;
      }
      const libraryOk = commitLibrary(upsertLibrary(libraryRef.current, project));
      setSaveState(
        libraryOk
          ? { status: 'saved', at: Date.now(), error: '' }
          : {
              status: 'error',
              at: Date.now(),
              error: 'Projeto salvo, mas a biblioteca local está cheia. Exporte e exclua projetos antigos.',
            }
      );
      return libraryOk;
    },
    [commitLibrary, userId]
  );

  // Salvamento automático: 400 ms após a última alteração (inclusive arrastes).
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      persist({
        schemaVersion: SCHEMA_VERSION,
        robot: { ...robot, updatedAt: new Date().toISOString() },
        ftcConfigurationName,
        nodes,
        edges,
        actuators,
      });
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [nodes, edges, robot, actuators, ftcConfigurationName, persist]);

  const saveNow = useCallback(() => persist(buildProject()), [persist, buildProject]);

  // ---------------------------------------------------------------- desfazer
  const snapshot = useCallback((): Snapshot => {
    const s = stateRef.current;
    return { nodes: s.nodes, edges: s.edges, ftcConfigurationName: s.ftcConfigurationName };
  }, []);
  const syncHistoryCounts = useCallback(
    () => setHistoryCounts({ past: pastRef.current.length, future: futureRef.current.length }),
    []
  );

  const checkpoint = useCallback(() => {
    pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), snapshot()];
    futureRef.current = [];
    syncHistoryCounts();
  }, [snapshot, syncHistoryCounts]);

  const applySnapshot = useCallback(
    (snap: Snapshot) => {
      setNodes(snap.nodes);
      setEdges(snap.edges);
      setFtcConfigurationName(snap.ftcConfigurationName);
    },
    [setNodes, setEdges]
  );

  const undo = useCallback((): boolean => {
    const previous = pastRef.current.at(-1);
    if (!previous) return false;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, snapshot()];
    applySnapshot(previous);
    syncHistoryCounts();
    return true;
  }, [applySnapshot, snapshot, syncHistoryCounts]);

  const redo = useCallback((): boolean => {
    const next = futureRef.current.at(-1);
    if (!next) return false;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, snapshot()];
    applySnapshot(next);
    syncHistoryCounts();
    return true;
  }, [applySnapshot, snapshot, syncHistoryCounts]);

  const resetHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    syncHistoryCounts();
  }, [syncHistoryCounts]);

  // ------------------------------------------------------------ componentes
  const addComponent = useCallback(
    (hubId: string, type: ComponentType, port: number, draft: ComponentDraft): string | null => {
      const s = stateRef.current;
      const componentId = `${hubId}-${type}-${port}`;
      if (!draft.name.trim() || s.nodes.some((node) => node.id === componentId)) return null;
      const hub = s.nodes.find((node) => node.id === hubId);
      const actuatorId = createActuatorId();
      checkpoint();
      const node: Node = {
        id: componentId,
        type,
        position: componentPosition(hub?.position ?? hubPosition(0), type, port),
        data: {
          actuatorId,
          hubId,
          source: 'manual',
          name: draft.name.trim(),
          configName: draft.configName.trim(),
          port,
          ...(draft.model ? { model: draft.model } : {}),
        },
      };
      const edge: Edge = {
        id: `cable-${componentId}`,
        source: hubId,
        sourceHandle: `${type}-${port}`,
        target: componentId,
        type: 'smoothstep',
      };
      setActuators((previous) => ({ ...previous, [actuatorId]: createEmptyHistory(actuatorId) }));
      setNodes((previous) => [...previous, node]);
      setEdges((previous) => [...previous, edge]);
      return componentId;
    },
    [checkpoint, setNodes, setEdges]
  );

  const updateComponent = useCallback(
    (nodeId: string, patch: Partial<ComponentDraft>) => {
      checkpoint();
      setNodes((previous) =>
        previous.map((node) => {
          if (node.id !== nodeId) return node;
          const data = { ...node.data };
          if (patch.name !== undefined) data.name = patch.name.trim();
          if (patch.configName !== undefined) data.configName = patch.configName.trim();
          if (patch.model !== undefined) {
            if (patch.model) data.model = patch.model;
            else delete data.model;
          }
          return { ...node, data };
        })
      );
    },
    [checkpoint, setNodes]
  );

  /** O histórico de manutenção é preservado pela identidade do atuador. */
  const removeComponent = useCallback(
    (nodeId: string) => {
      checkpoint();
      setNodes((previous) => previous.filter((node) => node.id !== nodeId));
      setEdges((previous) => previous.filter((edge) => edge.target !== nodeId && edge.source !== nodeId));
    },
    [checkpoint, setNodes, setEdges]
  );

  // ------------------------------------------------------------------- hubs
  const addExpansionHub = useCallback((): string => {
    const s = stateRef.current;
    let number = 1;
    while (s.nodes.some((node) => node.id === `expansion-hub-${number}`)) number++;
    const hubId = `expansion-hub-${number}`;
    checkpoint();
    setNodes((previous) => [
      ...previous,
      {
        id: hubId,
        type: 'expansionHub',
        position: freeHubSlot(previous),
        data: { hubId, name: `Expansion Hub ${number}`, source: 'manual' },
      },
    ]);
    return hubId;
  }, [checkpoint, setNodes]);

  const renameHub = useCallback(
    (hubId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      checkpoint();
      setNodes((previous) =>
        previous.map((node) => (node.id === hubId ? { ...node, data: { ...node.data, name: clean } } : node))
      );
    },
    [checkpoint, setNodes]
  );

  /** Remove um Expansion Hub e os componentes ligados a ele. Retorna quantos. */
  const removeHub = useCallback(
    (hubId: string): number => {
      const s = stateRef.current;
      const hub = s.nodes.find((node) => node.id === hubId);
      if (!hub || hub.type !== 'expansionHub') return -1;
      const children = s.nodes.filter((node) => isActuatorNode(node) && node.data.hubId === hubId);
      const removed = new Set([hubId, ...children.map((child) => child.id)]);
      checkpoint();
      setNodes((previous) => previous.filter((node) => !removed.has(node.id)));
      setEdges((previous) => previous.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target)));
      return children.length;
    },
    [checkpoint, setNodes, setEdges]
  );

  const arrange = useCallback(() => {
    checkpoint();
    setNodes((previous) => arrangeNodes(previous));
  }, [checkpoint, setNodes]);

  /** Marca o início de um arraste para que o movimento possa ser desfeito. */
  const beginMove = useCallback(() => checkpoint(), [checkpoint]);

  // ----------------------------------------------------- importação FTC
  const importConfiguration = useCallback(
    (configuration: FTCConfiguration): ImportSummary => {
      const s = stateRef.current;
      checkpoint();
      const importedNodes: Node[] = [];
      const importedEdges: Edge[] = [];
      const nextHistory = { ...s.actuators };
      const usedActuators = new Set<string>();
      let reused = 0;

      // Control Hub primeiro, para ocupar a primeira posição da linha.
      const hubs = [...configuration.hubs].sort((a, b) => {
        const aControl = a.name.toLowerCase().includes('control hub');
        const bControl = b.name.toLowerCase().includes('control hub');
        return aControl === bControl ? 0 : aControl ? -1 : 1;
      });

      const existingActuators = s.nodes.filter(isActuatorNode);

      hubs.forEach((hub, slot) => {
        const isControlHub = hub.name.toLowerCase().includes('control hub');
        const hubId = isControlHub ? 'control-hub' : `expansion-hub-${hub.moduleAddress}`;
        const oldHub = s.nodes.find((node) => node.id === hubId);
        const hubNode: Node = {
          id: hubId,
          type: isControlHub ? 'controlHub' : 'expansionHub',
          position: oldHub?.position ?? hubPosition(slot),
          data: { ...oldHub?.data, hubId, name: hub.name, moduleAddress: hub.moduleAddress, source: 'ftc-import' },
        };
        importedNodes.push(hubNode);

        // Preserva a identidade (e o histórico) dos atuadores já cadastrados:
        // 1º pelo nome FTC no mesmo hub; 2º pela mesma porta; senão, nova identidade.
        const byName = (type: ComponentType, name: string) =>
          existingActuators.find(
            (node) =>
              node.type === type &&
              node.data.hubId === hubId &&
              String(node.data.configName ?? '') === name &&
              typeof node.data.actuatorId === 'string' &&
              !usedActuators.has(node.data.actuatorId)
          );
        const byPort = (type: ComponentType, port: number) =>
          existingActuators.find(
            (node) =>
              node.type === type &&
              node.data.hubId === hubId &&
              Number(node.data.port) === port &&
              typeof node.data.actuatorId === 'string' &&
              !usedActuators.has(node.data.actuatorId)
          );

        const resolved = new Map<number, string>();
        hub.components.forEach((component, index) => {
          const match = byName(component.type, component.name);
          if (match) {
            resolved.set(index, String(match.data.actuatorId));
            usedActuators.add(String(match.data.actuatorId));
          }
        });
        hub.components.forEach((component, index) => {
          if (resolved.has(index)) return;
          const match = byPort(component.type, component.port);
          if (match) {
            resolved.set(index, String(match.data.actuatorId));
            usedActuators.add(String(match.data.actuatorId));
          }
        });

        hub.components.forEach((component, index) => {
          const existing = resolved.get(index);
          const actuatorId = existing ?? createActuatorId();
          if (existing) reused++;
          if (!nextHistory[actuatorId]) nextHistory[actuatorId] = createEmptyHistory(actuatorId);
          const componentId = `${hubId}-${component.type}-${component.port}`;
          const oldNode = existingActuators.find((node) => node.data.actuatorId === actuatorId);
          importedNodes.push({
            id: componentId,
            type: component.type,
            position: oldNode?.position ?? componentPosition(hubNode.position, component.type, component.port),
            data: {
              actuatorId,
              hubId,
              source: 'ftc-import',
              name: component.name,
              configName: component.name,
              port: component.port,
              model: component.model,
              moduleAddress: component.moduleAddress,
            },
          });
          importedEdges.push({
            id: `cable-${componentId}`,
            source: hubId,
            sourceHandle: `${component.type}-${component.port}`,
            target: componentId,
            type: 'smoothstep',
          });
        });
      });

      // As notas do mapa não fazem parte da configuração FTC: continuam onde estavam.
      setNodes([...importedNodes, ...s.nodes.filter(isNoteNode)]);
      setEdges(importedEdges);
      setActuators(nextHistory);
      setFtcConfigurationName(configuration.name);

      const components = configuration.hubs.flatMap((hub) => hub.components);
      return {
        hubs: configuration.hubs.length,
        motors: components.filter((c) => c.type === 'motor').length,
        servos: components.filter((c) => c.type === 'servo').length,
        reused,
      };
    },
    [checkpoint, setNodes, setEdges]
  );

  // ----------------------------------------------------------------- notas
  const addNote = useCallback(
    (
      position: XY,
      input: { text?: string; color?: NoteColor; targetId?: string; dueDate?: string },
      author?: RecordAuthor
    ): string => {
      checkpoint();
      const node = createNoteNode(position, input, author);
      setNodes((previous) => [...previous, node]);
      return node.id;
    },
    [checkpoint, setNodes]
  );

  const updateNote = useCallback(
    (noteId: string, patch: NotePatch, by?: RecordAuthor) => {
      checkpoint();
      setNodes((previous) =>
        previous.map((node) =>
          node.id === noteId && isNoteNode(node) ? { ...node, data: patchNote(noteData(node), patch, by) } : node
        )
      );
    },
    [checkpoint, setNodes]
  );

  const removeNote = useCallback(
    (noteId: string) => {
      checkpoint();
      setNodes((previous) => previous.filter((node) => node.id !== noteId));
    },
    [checkpoint, setNodes]
  );

  // ------------------------------------------------------------- registros
  const addRecord = useCallback(
    (
      actuatorId: string,
      input: { type: MaintenanceType; title: string; description: string; relatedIssueId?: string },
      author?: RecordAuthor
    ) => {
      if (!input.title.trim()) return;
      const record: MaintenanceRecord = {
        id: createRecordId(),
        createdAt: new Date().toISOString(),
        type: input.type,
        title: input.title.trim(),
        description: input.description.trim(),
        status: 'open',
        ...(input.relatedIssueId ? { relatedIssueId: input.relatedIssueId } : {}),
        ...(author ? { author } : {}),
      };
      setActuators((previous) => {
        const history = previous[actuatorId] ?? createEmptyHistory(actuatorId);
        return { ...previous, [actuatorId]: { ...history, maintenance: [...history.maintenance, record] } };
      });
    },
    []
  );

  const setRecordStatus = useCallback(
    (actuatorId: string, recordId: string, status: MaintenanceStatus, by?: RecordAuthor) => {
      const now = new Date().toISOString();
      setActuators((previous) => {
        const history = previous[actuatorId];
        if (!history) return previous;
        return {
          ...previous,
          [actuatorId]: {
            ...history,
            maintenance: history.maintenance.map((record) =>
              record.id !== recordId
                ? record
                : {
                    ...record,
                    status,
                    resolvedAt: status === 'resolved' ? record.resolvedAt ?? now : undefined,
                    updatedAt: now,
                    ...(by ? { updatedBy: by } : {}),
                  }
            ),
          },
        };
      });
    },
    []
  );

  const deleteRecord = useCallback((actuatorId: string, recordId: string) => {
    setActuators((previous) => {
      const history = previous[actuatorId];
      if (!history) return previous;
      return {
        ...previous,
        [actuatorId]: { ...history, maintenance: history.maintenance.filter((record) => record.id !== recordId) },
      };
    });
  }, []);

  // -------------------------------------------------------------- projetos
  const loadIntoState = useCallback(
    (project: SavedProject) => {
      setRobot(project.robot);
      setNodes(project.nodes);
      setEdges(project.edges);
      setActuators(project.actuators);
      setFtcConfigurationName(project.ftcConfigurationName);
      resetHistory();
    },
    [setNodes, setEdges, resetHistory]
  );

  /** O projeto atual já fica salvo na biblioteca antes de trocar. */
  const newProject = useCallback(
    (name?: string): SavedProject => {
      saveNow();
      const project = createBlankProject(name?.trim() || nextRobotName(libraryRef.current));
      loadIntoState(project);
      return project;
    },
    [saveNow, loadIntoState]
  );

  const openProject = useCallback(
    (id: string): boolean => {
      if (id === stateRef.current.robot.id) return true;
      const item = libraryRef.current.find((entry) => entry.id === id);
      if (!item) return false;
      saveNow();
      loadIntoState(item.project);
      return true;
    },
    [saveNow, loadIntoState]
  );

  const duplicateProject = useCallback(
    (name: string): SavedProject => {
      const copy = cloneProjectAs(buildProject(), name.trim() || `${stateRef.current.robot.name} (cópia)`);
      commitLibrary(upsertLibrary(libraryRef.current, copy));
      return copy;
    },
    [buildProject, commitLibrary]
  );

  const deleteProject = useCallback(
    (id: string): LibraryItem | null => {
      if (id === stateRef.current.robot.id) return null;
      const item = libraryRef.current.find((entry) => entry.id === id) ?? null;
      if (item) commitLibrary(libraryRef.current.filter((entry) => entry.id !== id));
      if (item?.project.robot.teamId) removeKey(shadowKey(userId, id));
      return item;
    },
    [commitLibrary, userId]
  );

  const restoreProject = useCallback(
    (item: LibraryItem) => {
      commitLibrary(upsertLibrary(libraryRef.current, item.project));
    },
    [commitLibrary]
  );

  const renameRobot = useCallback((name: string) => {
    setRobot((current) => ({ ...current, name }));
  }, []);

  const exportProject = useCallback(() => {
    const project = buildProject();
    const slug = project.robot.name.replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '') || 'robo';
    downloadFile(JSON.stringify(project, null, 2), `${slug}.ironlab.json`, 'application/json');
  }, [buildProject]);

  /** Importa um .ironlab.json. Se o robô já existir aqui, entra como cópia. */
  const importProject = useCallback(
    async (file: File): Promise<SavedProject> => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error('O arquivo não é um JSON válido.');
      }
      const project = coerceProject(parsed);
      if (!project) throw new Error('Arquivo de projeto inválido ou de uma versão incompatível.');
      const exists =
        project.robot.id === stateRef.current.robot.id ||
        libraryRef.current.some((item) => item.id === project.robot.id);
      // Um arquivo exportado de um robô da equipe entra como robô local.
      const incoming =
        exists || project.robot.teamId ? cloneProjectAs(project, `${project.robot.name} (importado)`) : project;
      saveNow();
      loadIntoState(incoming);
      return incoming;
    },
    [saveNow, loadIntoState]
  );

  // ------------------------------------------------------- robô da equipe
  /** Estado vindo do servidor (já com as edições locais pendentes por cima). Não mexe no desfazer. */
  const applyRemote = useCallback(
    (map: EntityMap) => {
      const s = stateRef.current;
      const current = toEntities(buildProject());
      const ops = diffEntities(current, map);
      if (!ops.length) return;
      const next = fromEntities(map, s.robot);
      const nodesNext = keepTransient(next.nodes, s.nodes);
      const edgesNext = keepTransient(next.edges, s.edges);
      stateRef.current = { ...s, nodes: nodesNext, edges: edgesNext, actuators: next.actuators, ftcConfigurationName: next.ftcConfigurationName };
      setNodes(nodesNext);
      setEdges(edgesNext);
      setActuators(next.actuators);
      setFtcConfigurationName(next.ftcConfigurationName);
      if (next.robot.name !== s.robot.name) setRobot((robotNow) => ({ ...robotNow, name: next.robot.name }));
      pastRef.current = pastRef.current.map((snap) => rebaseSnapshot(snap, ops, s.robot));
      futureRef.current = futureRef.current.map((snap) => rebaseSnapshot(snap, ops, s.robot));
    },
    [buildProject, setNodes, setEdges]
  );

  /** Entidades do estado atual (o que vai para o servidor). */
  const currentEntities = useCallback((): EntityMap => toEntities(buildProject()), [buildProject]);

  const linkToTeam = useCallback((teamId: string) => {
    setRobot((current) => ({ ...current, teamId }));
  }, []);

  /** Deixa de sincronizar: o robô continua só neste dispositivo. */
  const unlinkFromTeam = useCallback(() => {
    removeKey(shadowKey(userId, stateRef.current.robot.id));
    setRobot((current) => {
      const { teamId: _teamId, ...rest } = current;
      void _teamId;
      return rest;
    });
  }, [userId]);

  /** Abre um robô da equipe; sem cópia neste dispositivo, o conteúdo chega do servidor. */
  const openTeamRobot = useCallback(
    (robotId: string, name: string, teamId: string) => {
      if (robotId === stateRef.current.robot.id) return;
      saveNow();
      const item = libraryRef.current.find((entry) => entry.id === robotId);
      const now = new Date().toISOString();
      const project: SavedProject = item
        ? { ...item.project, robot: { ...item.project.robot, teamId } }
        : {
            schemaVersion: SCHEMA_VERSION,
            robot: { id: robotId, name, createdAt: now, updatedAt: now, teamId },
            ftcConfigurationName: null,
            nodes: [],
            edges: [],
            actuators: {},
          };
      loadIntoState(project);
    },
    [saveNow, loadIntoState]
  );

  return {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    robot,
    actuators,
    ftcConfigurationName,
    library,
    saveState,
    canUndo: historyCounts.past > 0,
    canRedo: historyCounts.future > 0,
    undo,
    redo,
    saveNow,
    beginMove,
    addComponent,
    updateComponent,
    removeComponent,
    addExpansionHub,
    renameHub,
    removeHub,
    arrange,
    importConfiguration,
    addNote,
    updateNote,
    removeNote,
    addRecord,
    setRecordStatus,
    deleteRecord,
    newProject,
    openProject,
    duplicateProject,
    deleteProject,
    restoreProject,
    renameRobot,
    exportProject,
    importProject,
    applyRemote,
    currentEntities,
    linkToTeam,
    unlinkFromTeam,
    openTeamRobot,
  };
}

export type Project = ReturnType<typeof useProject>;
