import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ReactFlowProvider, useStoreApi, type NodeMouseHandler } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Activity,
  Cable,
  CircleHelp,
  CircleStop,
  Cog,
  Cpu,
  Download,
  EthernetPort,
  FilePlus2,
  FileText,
  FileUp,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Grid3x3,
  LayoutGrid,
  LogOut,
  Magnet,
  Map as MapIcon,
  Maximize,
  NotebookPen,
  Play,
  PlugZap,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Settings,
  StickyNote,
  SquareKanban,
  SunMoon,
  Undo2,
  Unplug,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from './auth/AuthContext';
import { buildLiveIndex, decorateEdges, decorateNodes, keyOf, pendingCounts, resolveLive, simulatorTargetsFrom } from './app/mapModel';
import type { ComponentType, SheetId, ViewId } from './app/types';
import { useHotkeys } from './app/useHotkeys';
import { VIEWS, viewForKey, viewMeta } from './app/views';
import { normalizeMapTheme } from './app/mapTheme';
import { batteryLevel, usePreferences } from './app/usePreferences';
import { useProject, type ComponentDraft } from './app/useProject';
import { useTeamRobot } from './app/useTeamRobot';
import { useSessions } from './app/useSessions';
import { useTelemetry } from './app/useTelemetry';
import ActuatorInspector from './components/inspector/ActuatorInspector';
import ComponentCreator from './components/inspector/ComponentCreator';
import HubInspector from './components/inspector/HubInspector';
import NoteInspector, { type NoteTarget } from './components/inspector/NoteInspector';
import MapView from './components/map/MapView';
import CommandPalette, { type Command } from './components/shell/CommandPalette';
import NavRail from './components/shell/NavRail';
import StatusBar from './components/shell/StatusBar';
import TopBar from './components/shell/TopBar';
import HelpSheet from './components/sheets/HelpSheet';
import InstallView from './components/views/InstallView';
import JournalView from './components/views/JournalView';
import LearningView from './components/views/LearningView';
import PortsView from './components/views/PortsView';
import ReportView from './components/views/ReportView';
import ProjectsSheet from './components/sheets/ProjectsSheet';
import SettingsSheet from './components/sheets/SettingsSheet';
import { useConfirm, useToast } from './components/ui/feedbackContext';
import MaintenanceView from './components/views/MaintenanceView';
import SessionsView from './components/views/SessionsView';
import TasksView from './components/views/TasksView';
import TelemetryView from './components/views/TelemetryView';
import { readString, writeString } from './lib/storage';
import { parseFTCLog } from './utils/ftcLogParser';
import { isActuatorNode, isHubNode, orderedHubs, type XY } from './utils/mapLayout';
import {
  NOTE_WIDTH,
  isNoteNode,
  noteData,
  notePositionNear,
  openNotesByTarget,
  reminderCounts,
  todayKey,
  type NotePatch,
} from './utils/notes';
import { analyzePorts, componentAdvice, countIssues, marksByNode, portCode } from './utils/portAdvisor';
import type { TestSession } from './utils/testSessions';

const VIEW_KEY = 'ironlab-view';
const REMINDED_KEY = 'ironlab-reminded';

type Creating = { hubId: string; type: ComponentType; port: number; initial?: Partial<ComponentDraft> };

/** Data local de hoje; muda sozinha à meia-noite (conferida a cada minuto). */
function useToday(): string {
  const [today, setToday] = useState(() => todayKey());
  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayKey()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return today;
}

function useNow(active: boolean, interval = 500): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [active, interval]);
  return now;
}

function Workspace() {
  const auth = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [prefs, updatePrefs] = usePreferences();
  const project = useProject(auth.profile.id);
  const team = useTeamRobot(project, {
    userId: auth.profile.id,
    displayName: auth.profile.display_name,
    role: auth.profile.role,
    teamId: auth.team?.id ?? null,
    accessToken: auth.accessToken,
  });
  const sessions = useSessions(auth.profile.id);

  const simulatorTargets = useMemo(() => simulatorTargetsFrom(project.nodes), [project.nodes]);
  const telemetry = useTelemetry({
    source: prefs.source,
    hubIp: prefs.hubIp,
    hubPort: prefs.hubPort,
    diagnosticSettings: prefs.diagnostics,
    simulatorTargets,
    onReading: sessions.record,
    onLost: () => {
      const result = sessions.finish();
      if (!result) return;
      toast(
        result.kept
          ? { title: 'Gravação encerrada', description: 'A conexão caiu. A sessão foi salva com as amostras recebidas.', tone: 'warning' }
          : { title: 'Gravação descartada', description: 'A conexão caiu antes da primeira amostra.', tone: 'warning' }
      );
    },
  });

  const [view, setViewState] = useState<ViewId>(() => {
    const saved = readString(VIEW_KEY, 'map') as ViewId;
    return VIEWS.includes(saved) ? saved : 'map';
  });
  const setView = useCallback((next: ViewId) => {
    setViewState(next);
    writeString(VIEW_KEY, next);
  }, []);
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const [settingsFocus, setSettingsFocus] = useState<'diagnostics' | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState<Creating | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ id: string; seq: number } | null>(null);
  const [fitRequest, setFitRequest] = useState(0);
  const importRef = useRef<HTMLInputElement>(null);
  const now = useNow(telemetry.enabled || sessions.active !== null);
  const today = useToday();
  const flowStore = useStoreApi();
  // Nós confirmados no último commit: a ficha da nota salva texto pendente ao
  // desmontar e não deve recriar uma nota que acabou de sair do mapa.
  const nodesRef = useRef(project.nodes);
  useLayoutEffect(() => {
    nodesRef.current = project.nodes;
  });

  const connected = telemetry.status === 'connected';
  const teamMapTheme = auth.team?.map_theme;
  const mapTheme = useMemo(() => normalizeMapTheme(teamMapTheme), [teamMapTheme]);
  const author = useMemo(() => ({ id: auth.profile.id, name: auth.profile.display_name }), [auth.profile]);

  // ------------------------------------------------------------ derivados
  const hubName = useCallback(
    (hubId: unknown) => {
      const hub = project.nodes.find((node) => node.id === hubId);
      return hub ? String(hub.data.name ?? hub.id) : String(hubId ?? '');
    },
    [project.nodes]
  );

  const openCreator = useCallback(
    (hubId: string, type: ComponentType, port: number, initial?: Partial<ComponentDraft>) => {
      setSelectedId(null);
      setCreating({ hubId, type, port, initial });
    },
    []
  );

  const onPortClick = useCallback(
    (hubId: string, type: ComponentType, port: number) => {
      const existing = project.nodes.find(
        (node) => isActuatorNode(node) && node.data.hubId === hubId && node.type === type && Number(node.data.port) === port
      );
      if (existing) {
        setCreating(null);
        setSelectedId(existing.id);
      } else {
        openCreator(hubId, type, port);
      }
    },
    [project.nodes, openCreator]
  );

  const portIssues = useMemo(() => analyzePorts(project.nodes), [project.nodes]);
  const portMarks = useMemo(() => marksByNode(portIssues), [portIssues]);
  const portConflicts = countIssues(portIssues).error;
  const noteCounts = useMemo(() => openNotesByTarget(project.nodes), [project.nodes]);
  const reminders = useMemo(() => reminderCounts(project.nodes, today), [project.nodes, today]);

  const liveIndex = useMemo(() => buildLiveIndex(telemetry.motors, telemetry.servos), [telemetry.motors, telemetry.servos]);
  const decorated = useMemo(
    () =>
      decorateNodes(project.nodes, {
        connected,
        index: liveIndex,
        diagnostics: telemetry.diagnostics,
        actuators: project.actuators,
        onPortClick,
        selectedId: view === 'map' && !creating ? selectedId : null,
        marks: portMarks,
        noteCounts,
        today,
      }),
    [
      project.nodes,
      connected,
      liveIndex,
      telemetry.diagnostics,
      project.actuators,
      onPortClick,
      view,
      creating,
      selectedId,
      portMarks,
      noteCounts,
      today,
    ]
  );
  const flowEdges = useMemo(() => decorateEdges(project.edges, decorated.states), [project.edges, decorated.states]);

  const actuatorNodes = project.nodes.filter(isActuatorNode);
  const hubCount = project.nodes.filter(isHubNode).length;
  const openIssues = Object.values(project.actuators).reduce((sum, history) => sum + pendingCounts(history).issues, 0);
  const activeAlerts = connected && Object.values(telemetry.diagnostics).some((alert) => alert.active);
  const battery = batteryLevel(connected ? telemetry.voltage : null, prefs.batteryWarning, prefs.batteryCritical);
  const selectedNode = selectedId ? project.nodes.find((node) => node.id === selectedId) : undefined;

  useEffect(() => {
    document.title = `${project.robot.name || 'Robô'} — IRONLab`;
  }, [project.robot.name]);

  // Lembretes vencidos: um aviso por robô e por dia neste dispositivo, só ao
  // abrir o robô (ou na virada do dia), nunca por uma nota criada agora.
  const dueReminders = reminders.overdue + reminders.today;
  const reminderWindow = useRef<{ key: string; until: number } | null>(null);
  useEffect(() => {
    const key = `${project.robot.id}:${today}`;
    if (reminderWindow.current?.key !== key) reminderWindow.current = { key, until: Date.now() + 6000 };
    if (dueReminders === 0 || Date.now() > reminderWindow.current.until) return;
    if (readString(REMINDED_KEY, '') === key) return;
    writeString(REMINDED_KEY, key);
    const parts = [
      reminders.overdue ? `${reminders.overdue} ${reminders.overdue === 1 ? 'atrasada' : 'atrasadas'}` : '',
      reminders.today ? `${reminders.today} para hoje` : '',
    ].filter(Boolean);
    toast({
      title: dueReminders === 1 ? 'Há um lembrete para você' : `Há ${dueReminders} lembretes para você`,
      description: `Notas do mapa: ${parts.join(' e ')}.`,
      tone: 'warning',
      action: { label: 'Ver lembretes', onClick: () => setView('ports') },
    });
  }, [dueReminders, reminders.overdue, reminders.today, project.robot.id, today, toast, setView]);

  // Avisa antes de fechar a janela durante uma gravação.
  const recording = sessions.active !== null;
  useEffect(() => {
    if (!recording) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Navegadores antigos exigem returnValue para mostrar o aviso.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [recording]);

  // --------------------------------------------------------------- ações
  const openComponent = useCallback(
    (nodeId: string) => {
      setView('map');
      setCreating(null);
      setSelectedId(nodeId);
      setFocusRequest({ id: nodeId, seq: Date.now() });
    },
    [setView]
  );

  function connect() {
    if (!telemetry.connect()) setConnectionOpen(true);
  }

  function stopRecording() {
    const result = sessions.finish();
    if (!result) return;
    toast(
      result.kept
        ? {
            title: 'Sessão salva',
            description: `${result.session.label}: ${result.session.samples.length} amostras.`,
            tone: 'success',
            action: { label: 'Ver', onClick: () => setView('sessions') },
          }
        : { title: 'Sessão descartada', description: 'Nenhuma amostra foi gravada.', tone: 'warning' }
    );
  }

  function disconnect() {
    stopRecording();
    telemetry.disconnect();
  }

  function startRecording() {
    if (!connected) {
      toast({ title: 'Conecte ao robô ou ao simulador para gravar', tone: 'warning' });
      return;
    }
    const session = sessions.begin(project.robot, prefs.source);
    if (session) toast({ title: 'Gravação iniciada', description: session.label });
  }

  function deleteSession(session: TestSession) {
    sessions.remove(session.id);
    toast({ title: 'Sessão excluída', description: session.label, action: { label: 'Desfazer', onClick: () => sessions.restore(session) } });
  }

  function createComponent(draft: ComponentDraft) {
    if (!creating) return;
    const id = project.addComponent(creating.hubId, creating.type, creating.port, draft);
    if (!id) {
      toast({ title: 'Esta porta já está ocupada', tone: 'warning' });
      return;
    }
    const code = `${creating.type === 'motor' ? 'M' : 'S'}${creating.port}`;
    setCreating(null);
    setSelectedId(id);
    toast({ title: `${draft.name.trim()} adicionado`, description: `${hubName(creating.hubId)}, porta ${code}.`, tone: 'success' });
  }

  function removeComponent(nodeId: string) {
    const node = project.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    project.removeComponent(nodeId);
    setSelectedId(null);
    toast({
      title: `${String(node.data.name ?? 'Componente')} removido do mapa`,
      description: 'O histórico de manutenção foi preservado.',
      action: { label: 'Desfazer', onClick: () => project.undo() },
    });
  }

  async function removeHub(hubId: string) {
    const hub = project.nodes.find((n) => n.id === hubId);
    if (!hub) return;
    if (hub.type === 'controlHub') {
      toast({ title: 'O Control Hub não pode ser removido', description: 'Ele é o centro do sistema elétrico do robô.', tone: 'warning' });
      return;
    }
    const children = project.nodes.filter((n) => isActuatorNode(n) && n.data.hubId === hubId).length;
    const name = String(hub.data.name ?? 'Expansion Hub');
    const ok =
      children === 0 ||
      (await confirm({
        title: `Remover ${name}?`,
        description: `${children} ${children === 1 ? 'componente ligado a ele também sai' : 'componentes ligados a ele também saem'} do mapa. O histórico de manutenção é preservado e você pode desfazer.`,
        confirmLabel: 'Remover',
        tone: 'danger',
      }));
    if (!ok) return;
    project.removeHub(hubId);
    setSelectedId(null);
    toast({ title: `${name} removido`, action: { label: 'Desfazer', onClick: () => project.undo() } });
  }

  function removeSelected() {
    if (!selectedNode) return;
    if (isActuatorNode(selectedNode)) removeComponent(selectedNode.id);
    else if (isHubNode(selectedNode)) void removeHub(selectedNode.id);
    else if (isNoteNode(selectedNode)) removeNote(selectedNode.id);
  }

  /** Centro da área visível do mapa, em coordenadas do mapa. */
  function mapCenter(): XY {
    const { width, height, transform } = flowStore.getState();
    const [x, y, zoom] = transform;
    if (!width || !height || !zoom) return { x: 0, y: 0 };
    return { x: (width / 2 - x) / zoom - NOTE_WIDTH / 2, y: (height / 2 - y) / zoom - 60 };
  }

  /** Nova nota no centro do mapa ou ao lado do componente indicado. */
  function addNote(targetId?: string) {
    const target = targetId ? project.nodes.find((node) => node.id === targetId) : undefined;
    const center = mapCenter();
    const stagger = (project.nodes.filter(isNoteNode).length % 5) * 24;
    const position = target ? notePositionNear(target, center) : { x: center.x + stagger, y: center.y + stagger };
    const id = project.addNote(position, { targetId: target?.id }, author);
    setView('map');
    setCreating(null);
    setSelectedId(id);
    if (target) setFocusRequest({ id: target.id, seq: Date.now() });
  }

  function updateNote(noteId: string, patch: NotePatch) {
    if (!nodesRef.current.some((node) => node.id === noteId)) return;
    project.updateNote(noteId, patch, author);
  }

  function removeNote(noteId: string) {
    const node = project.nodes.find((n) => n.id === noteId);
    if (!node) return;
    project.removeNote(noteId);
    setSelectedId(null);
    const text = noteData(node).text.trim();
    toast({
      title: 'Nota excluída',
      description: text ? (text.length > 60 ? `${text.slice(0, 60)}…` : text) : undefined,
      action: { label: 'Desfazer', onClick: () => project.undo() },
    });
  }

  const noteTargets = useMemo<NoteTarget[]>(() => {
    const targets: NoteTarget[] = [];
    for (const hub of orderedHubs(project.nodes)) {
      const group = String(hub.data.name ?? 'Hub');
      targets.push({ id: hub.id, label: `${group} (hub inteiro)`, group });
      for (const node of project.nodes) {
        if (!isActuatorNode(node) || node.data.hubId !== hub.id) continue;
        const code = portCode(node.type === 'servo' ? 'servo' : 'motor', Number(node.data.port ?? 0));
        targets.push({ id: node.id, label: `${String(node.data.name ?? code)} · ${code}`, group });
      }
    }
    return targets;
  }, [project.nodes]);

  function addHub() {
    const id = project.addExpansionHub();
    setView('map');
    setCreating(null);
    setSelectedId(id);
    setFocusRequest({ id, seq: Date.now() });
    toast({ title: 'Expansion Hub adicionado', description: 'Renomeie e confira o endereço na ficha do hub.', tone: 'success' });
  }

  function arrange() {
    project.arrange();
    setFitRequest((n) => n + 1);
    toast({ title: 'Mapa organizado', action: { label: 'Desfazer', onClick: () => project.undo() } });
  }

  async function importFtcFile(file: File) {
    try {
      const configuration = parseFTCLog(await file.text());
      const summary = project.importConfiguration(configuration);
      setSelectedId(null);
      setCreating(null);
      setView('map');
      setFitRequest((n) => n + 1);
      toast({
        title: `Configuração “${configuration.name}” importada`,
        description: `${summary.hubs} ${summary.hubs === 1 ? 'hub' : 'hubs'}, ${summary.motors} motores e ${summary.servos} servos${
          summary.reused ? `; ${summary.reused} históricos preservados` : ''
        }.`,
        tone: 'success',
        action: { label: 'Desfazer', onClick: () => project.undo() },
      });
    } catch (error) {
      toast({
        title: 'Importação recusada',
        description: error instanceof Error ? error.message : 'Arquivo inválido.',
        tone: 'danger',
      });
    }
  }

  function addFromReading(kind: ComponentType, name: string, port: number) {
    const free = orderedHubs(project.nodes).find(
      (hub) =>
        !project.nodes.some(
          (n) => isActuatorNode(n) && n.data.hubId === hub.id && n.type === kind && Number(n.data.port) === port
        )
    );
    const code = `${kind === 'motor' ? 'M' : 'S'}${port}`;
    if (!free) {
      toast({ title: `Nenhum hub com a porta ${code} livre`, description: 'Libere a porta ou ajuste o nome FTC de um componente existente.', tone: 'warning' });
      return;
    }
    setView('map');
    openCreator(free.id, kind, port, { name, configName: name });
    setFocusRequest({ id: free.id, seq: Date.now() });
  }

  function save() {
    if (project.saveNow()) toast({ title: 'Projeto salvo neste dispositivo', tone: 'success', durationMs: 2500 });
    else toast({ title: 'Não foi possível salvar', description: project.saveState.error, tone: 'danger' });
  }

  function openSettings(focus: 'diagnostics' | null = null) {
    setSettingsFocus(focus);
    setSheet('settings');
  }

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    setCreating(null);
    setSelectedId(node.id);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedId(null);
    setCreating(null);
  }, []);

  useHotkeys({
    palette: () => setPaletteOpen(true),
    save,
    undo: () => {
      if (view === 'map' && !project.undo()) toast({ title: 'Nada para desfazer', durationMs: 1800 });
    },
    redo: () => {
      if (view === 'map') project.redo();
    },
    remove: () => {
      if (view === 'map') removeSelected();
    },
    fit: () => {
      if (view === 'map') setFitRequest((n) => n + 1);
    },
    view: (key) => {
      const next = viewForKey(key);
      if (next) setView(next);
    },
    help: () => setSheet('help'),
    escape: () => {
      if (connectionOpen) return;
      if (creating) setCreating(null);
      else if (selectedId) setSelectedId(null);
    },
  });

  // ------------------------------------------------------------ comandos
  const commands = useMemo<Command[]>(() => {
    if (!paletteOpen) return [];
    const go = (id: ViewId, title: string, icon: ReactNode, keywords?: string): Command => ({
      id: `go-${id}`,
      group: 'Navegação',
      title,
      keywords,
      hint: viewMeta(id).key,
      icon,
      run: () => setView(id),
    });
    const list: Command[] = [
      go('map', 'Ir para o mapa elétrico', <Cable />),
      go('ports', 'Ir para as portas (conflitos, sugestões e lembretes)', <EthernetPort />, 'notas boas práticas nome repetido'),
      go('telemetry', 'Ir para a telemetria', <Activity />),
      go('sessions', 'Ir para as sessões de teste', <FlaskConical />),
      go('maintenance', 'Ir para a manutenção', <Wrench />),
      go('tasks', 'Ir para as tarefas da equipe (quadro)', <SquareKanban />, 'kanban afazeres responsavel prazo'),
      go('journal', 'Ir para o diário de engenharia', <NotebookPen />, 'caderno portfolio registro reuniao'),
      go('learning', 'Ir para a trilha de aprendizagem (lições e quiz)', <GraduationCap />, 'curso aula estudar treino'),
      go('report', 'Gerar relatório da temporada (PDF ou CSV)', <FileText />),
      go('install', 'Instalar a ponte no robô (Android Studio, OnBotJava, Blocos)', <Cpu />),
    ];
    if (telemetry.enabled) {
      list.push({ id: 'disconnect', group: 'Robô', title: 'Desconectar', icon: <Unplug />, run: disconnect });
    } else {
      list.push(
        {
          id: 'connect-hub',
          group: 'Robô',
          title: 'Conectar ao Control Hub',
          keywords: 'wifi telemetria',
          hint: `${prefs.hubIp}:${prefs.hubPort}`,
          icon: <PlugZap />,
          run: () => {
            updatePrefs({ source: 'hub' });
            setConnectionOpen(true);
          },
        },
        {
          id: 'connect-sim',
          group: 'Robô',
          title: 'Iniciar o simulador de telemetria',
          keywords: 'demo treino teste',
          icon: <FlaskConical />,
          run: () => {
            updatePrefs({ source: 'simulator' });
            setConnectionOpen(true);
          },
        }
      );
    }
    if (sessions.active) {
      list.push({ id: 'rec-stop', group: 'Robô', title: 'Encerrar e salvar a gravação', icon: <CircleStop />, run: stopRecording });
    } else if (connected) {
      list.push({ id: 'rec-start', group: 'Robô', title: 'Iniciar gravação de sessão', icon: <Play />, run: startRecording });
    }
    list.push(
      { id: 'add-hub', group: 'Mapa', title: 'Adicionar Expansion Hub', icon: <Plus />, run: addHub },
      { id: 'add-note', group: 'Mapa', title: 'Nova nota no mapa', keywords: 'lembrete post-it recado', icon: <StickyNote />, run: () => addNote() },
      { id: 'import-ftc', group: 'Mapa', title: 'Importar configuração FTC', keywords: 'log robot controller xml', icon: <FileUp />, run: () => importRef.current?.click() },
      { id: 'arrange', group: 'Mapa', title: 'Organizar o mapa automaticamente', icon: <LayoutGrid />, run: arrange },
      {
        id: 'fit',
        group: 'Mapa',
        title: 'Enquadrar o robô',
        hint: 'F',
        icon: <Maximize />,
        run: () => {
          setView('map');
          setFitRequest((n) => n + 1);
        },
      },
      { id: 'undo', group: 'Mapa', title: 'Desfazer', hint: 'Ctrl Z', icon: <Undo2 />, disabled: !project.canUndo, run: () => project.undo() },
      { id: 'redo', group: 'Mapa', title: 'Refazer', hint: 'Ctrl Shift Z', icon: <Redo2 />, disabled: !project.canRedo, run: () => project.redo() },
      { id: 'grid', group: 'Mapa', title: prefs.gridVisible ? 'Ocultar a grade' : 'Mostrar a grade', icon: <Grid3x3 />, run: () => updatePrefs({ gridVisible: !prefs.gridVisible }) },
      { id: 'snap', group: 'Mapa', title: prefs.snapToGrid ? 'Desligar a grade magnética' : 'Ligar a grade magnética', icon: <Magnet />, run: () => updatePrefs({ snapToGrid: !prefs.snapToGrid }) },
      { id: 'minimap', group: 'Mapa', title: prefs.minimap ? 'Ocultar o minimapa' : 'Mostrar o minimapa', icon: <MapIcon />, run: () => updatePrefs({ minimap: !prefs.minimap }) },
      { id: 'save', group: 'Projeto', title: 'Salvar agora', hint: 'Ctrl S', icon: <Save />, run: save },
      { id: 'projects', group: 'Projeto', title: 'Abrir projetos', icon: <FolderOpen />, run: () => setSheet('projects') },
      {
        id: 'new-robot',
        group: 'Projeto',
        title: 'Novo robô',
        icon: <FilePlus2 />,
        run: () => {
          const created = project.newProject();
          setSelectedId(null);
          setCreating(null);
          toast({ title: `${created.robot.name} criado`, description: 'O projeto anterior continua salvo em Projetos.', tone: 'success' });
        },
      },
      { id: 'export', group: 'Projeto', title: 'Exportar o projeto (JSON)', icon: <Download />, run: project.exportProject }
    );
    for (const item of project.library) {
      if (item.id === project.robot.id) continue;
      list.push({
        id: `open-${item.id}`,
        group: 'Projetos',
        title: `Abrir ${item.name}`,
        icon: <FolderOpen />,
        run: () => {
          project.openProject(item.id);
          setSelectedId(null);
          setCreating(null);
          toast({ title: `${item.name} aberto` });
        },
      });
    }
    for (const node of project.nodes) {
      if (isActuatorNode(node)) {
        const code = `${node.type === 'servo' ? 'S' : 'M'}${Number(node.data.port ?? 0)}`;
        list.push({
          id: `node-${node.id}`,
          group: 'Componentes',
          title: String(node.data.name ?? code),
          keywords: `${String(node.data.configName ?? '')} ${node.type} ${code}`,
          hint: `${code}, ${hubName(node.data.hubId)}`,
          icon: node.type === 'servo' ? <RotateCw /> : <Cog />,
          run: () => openComponent(node.id),
        });
      } else if (isHubNode(node)) {
        list.push({
          id: `node-${node.id}`,
          group: 'Componentes',
          title: String(node.data.name ?? node.id),
          keywords: 'hub',
          icon: <Cpu />,
          run: () => openComponent(node.id),
        });
      } else if (isNoteNode(node)) {
        const data = noteData(node);
        const text = data.text.trim() || 'Nota vazia';
        list.push({
          id: `node-${node.id}`,
          group: 'Notas',
          title: text.length > 70 ? `${text.slice(0, 70)}…` : text,
          keywords: `nota lembrete ${data.done ? 'concluída' : ''}`,
          icon: <StickyNote />,
          run: () => openComponent(node.id),
        });
      }
    }
    list.push(
      { id: 'settings', group: 'Aplicativo', title: 'Preferências', icon: <Settings />, run: () => openSettings() },
      { id: 'rules', group: 'Aplicativo', title: 'Regras de diagnóstico', keywords: 'travamento alerta', icon: <Activity />, run: () => openSettings('diagnostics') },
      {
        id: 'theme',
        group: 'Aplicativo',
        title: prefs.theme === 'contrast' ? 'Usar o tema grafite' : 'Usar alto contraste',
        icon: <SunMoon />,
        run: () => updatePrefs({ theme: prefs.theme === 'contrast' ? 'dark' : 'contrast' }),
      },
      { id: 'help', group: 'Aplicativo', title: 'Ajuda e atalhos', hint: '?', icon: <CircleHelp />, run: () => setSheet('help') },
      { id: 'account', group: 'Conta', title: 'Minha conta', icon: <User />, run: () => auth.openAccount() }
    );
    if (auth.team) list.push({ id: 'team', group: 'Conta', title: 'Minha equipe', icon: <Users />, run: auth.openTeam });
    if (auth.isAdminGeral) list.push({ id: 'admin', group: 'Conta', title: 'Administração', icon: <Users />, run: auth.openAdmin });
    list.push({ id: 'signout', group: 'Conta', title: 'Sair', icon: <LogOut />, run: auth.signOut });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recalculado ao abrir a paleta
  }, [paletteOpen]);

  // ------------------------------------------------------------ inspetor
  let inspector = null;
  if (view === 'map' && creating) {
    inspector = (
      <ComponentCreator
        key={`${creating.hubId}-${creating.type}-${creating.port}`}
        type={creating.type}
        port={creating.port}
        hubName={hubName(creating.hubId)}
        initial={creating.initial}
        advise={(draft) =>
          componentAdvice(project.nodes, {
            hubId: creating.hubId,
            type: creating.type,
            port: creating.port,
            name: draft.name,
            configName: draft.configName,
          })
        }
        onCreate={createComponent}
        onClose={() => setCreating(null)}
      />
    );
  } else if (view === 'map' && selectedNode && isActuatorNode(selectedNode)) {
    const live = resolveLive(selectedNode, connected, liveIndex);
    const actuatorId = typeof selectedNode.data.actuatorId === 'string' ? selectedNode.data.actuatorId : '';
    const kind = selectedNode.type === 'servo' ? 'servo' : 'motor';
    inspector = (
      <ActuatorInspector
        key={selectedNode.id}
        node={selectedNode}
        hubName={hubName(selectedNode.data.hubId)}
        history={project.actuators[actuatorId]}
        live={live}
        status={telemetry.status}
        updatedAt={telemetry.updatedAt}
        rpmHistory={live.motor ? telemetry.history[keyOf(live.motor.name)] ?? [] : []}
        alert={live.motor ? telemetry.diagnostics[keyOf(live.motor.name)] : undefined}
        availableNames={(kind === 'motor' ? telemetry.motors : telemetry.servos).map((item) => item.name)}
        onUpdate={(patch) => {
          project.updateComponent(selectedNode.id, patch);
          toast({ title: 'Alterações salvas', tone: 'success', durationMs: 2500 });
        }}
        advise={(draft) =>
          componentAdvice(project.nodes, {
            hubId: String(selectedNode.data.hubId ?? ''),
            type: kind,
            port: Number(selectedNode.data.port ?? 0),
            name: draft.name,
            configName: draft.configName,
            excludeId: selectedNode.id,
          })
        }
        onAddNote={() => addNote(selectedNode.id)}
        onRemove={() => removeComponent(selectedNode.id)}
        onClose={() => setSelectedId(null)}
        onConnect={() => setConnectionOpen(true)}
        onAddRecord={(input) => {
          project.addRecord(actuatorId, input, author);
          toast({ title: input.type === 'problem' ? 'Ocorrência registrada' : 'Intervenção registrada', tone: 'success', durationMs: 2500 });
        }}
        onRecordStatus={(recordId, status) => project.setRecordStatus(actuatorId, recordId, status, author)}
        onDeleteRecord={(recordId) => project.deleteRecord(actuatorId, recordId)}
      />
    );
  } else if (view === 'map' && selectedNode && isHubNode(selectedNode)) {
    inspector = (
      <HubInspector
        key={selectedNode.id}
        hub={selectedNode}
        components={actuatorNodes.filter((node) => node.data.hubId === selectedNode.id)}
        states={decorated.states}
        onRename={(name) => project.renameHub(selectedNode.id, name)}
        onRemove={() => void removeHub(selectedNode.id)}
        onClose={() => setSelectedId(null)}
        onAddNote={() => addNote(selectedNode.id)}
        onSelectComponent={(id) => {
          setSelectedId(id);
          setFocusRequest({ id, seq: Date.now() });
        }}
        onAddComponent={(type, port) => openCreator(selectedNode.id, type, port)}
      />
    );
  } else if (view === 'map' && selectedNode && isNoteNode(selectedNode)) {
    const noteId = selectedNode.id;
    inspector = (
      <NoteInspector
        key={noteId}
        note={selectedNode}
        targets={noteTargets}
        today={today}
        onChange={(patch) => updateNote(noteId, patch)}
        onRemove={() => removeNote(noteId)}
        onClose={() => setSelectedId(null)}
        onFocusTarget={(id) => setFocusRequest({ id, seq: Date.now() })}
      />
    );
  }

  return (
    <div className="app">
      <TopBar
        robotName={project.robot.name}
        saveState={project.saveState}
        team={team}
        onOpenProjects={() => setSheet('projects')}
        onOpenPalette={() => setPaletteOpen(true)}
        telemetry={telemetry}
        prefs={prefs}
        onPrefs={updatePrefs}
        onConnect={connect}
        onDisconnect={disconnect}
        battery={battery}
        connectionOpen={connectionOpen}
        setConnectionOpen={setConnectionOpen}
      />
      <NavRail
        view={view}
        onView={setView}
        onSheet={(next) => (next === 'settings' ? openSettings() : setSheet(next))}
        telemetryAlert={activeAlerts}
        recording={recording}
        openIssues={openIssues}
        portConflicts={portConflicts}
        dueReminders={dueReminders}
      />
      <main className="workspace">
        <div className={`workspace__map${inspector ? ' has-inspector' : ''}`}>
          <MapView
            nodes={decorated.nodes}
            edges={flowEdges}
            onNodesChange={project.onNodesChange}
            onEdgesChange={project.onEdgesChange}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            onNodeDragStart={project.beginMove}
            snapToGrid={prefs.snapToGrid}
            gridVisible={prefs.gridVisible}
            minimap={prefs.minimap}
            onToggle={(key) => updatePrefs({ [key]: !prefs[key] })}
            onAddHub={addHub}
            onAddNote={() => addNote()}
            onImport={() => importRef.current?.click()}
            onArrange={arrange}
            canUndo={project.canUndo}
            canRedo={project.canRedo}
            onUndo={() => project.undo()}
            onRedo={() => project.redo()}
            focusRequest={focusRequest}
            fitRequest={fitRequest}
            projectKey={project.robot.id}
            showOnboarding={actuatorNodes.length === 0}
            ftcConfigurationName={project.ftcConfigurationName}
            active={view === 'map'}
            theme={mapTheme}
            teamName={auth.team?.name ?? null}
          />
          {inspector}
        </div>
        {view !== 'map' && (
          <div className="workspace__view">
            {view === 'ports' && (
              <PortsView
                nodes={project.nodes}
                issues={portIssues}
                marks={portMarks}
                today={today}
                onOpenNode={openComponent}
                onAddComponent={(hubId, type, port) => {
                  setView('map');
                  openCreator(hubId, type, port);
                  setFocusRequest({ id: hubId, seq: Date.now() });
                }}
                onAddNote={() => addNote()}
                onNoteDone={(id, done) => project.updateNote(id, { done }, author)}
              />
            )}
            {view === 'telemetry' && (
              <TelemetryView
                telemetry={telemetry}
                nodes={project.nodes}
                source={prefs.source}
                hubAddress={`${prefs.hubIp}:${prefs.hubPort}`}
                batteryWarning={prefs.batteryWarning}
                batteryCritical={prefs.batteryCritical}
                diagnosticSettings={prefs.diagnostics}
                now={now}
                onConnect={() => setConnectionOpen(true)}
                onDisconnect={disconnect}
                onOpenComponent={openComponent}
                onAddFromReading={addFromReading}
                onEditRules={() => openSettings('diagnostics')}
              />
            )}
            {view === 'sessions' && (
              <SessionsView
                sessions={sessions}
                status={telemetry.status}
                now={now}
                onStart={startRecording}
                onStop={stopRecording}
                onDelete={deleteSession}
                onConnect={() => setConnectionOpen(true)}
              />
            )}
            {view === 'report' && (
              <ReportView
                robot={project.robot}
                ftcConfigurationName={project.ftcConfigurationName}
                nodes={project.nodes}
                actuators={project.actuators}
                sessions={sessions.sessions}
              />
            )}
            {view === 'tasks' && <TasksView />}
            {view === 'journal' && <JournalView />}
            {view === 'learning' && <LearningView />}
            {view === 'install' && (
              <InstallView hubAddress={`${prefs.hubIp}:${prefs.hubPort}`} onConnect={() => setConnectionOpen(true)} />
            )}
            {view === 'maintenance' && (
              <MaintenanceView
                nodes={project.nodes}
                actuators={project.actuators}
                hubName={hubName}
                onOpenComponent={openComponent}
                onStatus={(actuatorId, recordId, status) => project.setRecordStatus(actuatorId, recordId, status, author)}
              />
            )}
          </div>
        )}
      </main>
      <StatusBar
        saveState={project.saveState}
        ftcConfigurationName={project.ftcConfigurationName}
        hubs={hubCount}
        motors={actuatorNodes.filter((n) => n.type === 'motor').length}
        servos={actuatorNodes.filter((n) => n.type === 'servo').length}
        openIssues={openIssues}
        status={telemetry.status}
        updatedAt={telemetry.updatedAt}
        recordingSince={sessions.active?.startedAt ?? null}
        now={now}
        onOpenMaintenance={() => setView('maintenance')}
        onOpenSessions={() => setView('sessions')}
      />

      <input
        ref={importRef}
        type="file"
        accept=".txt,.log,.xml"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importFtcFile(file);
        }}
      />

      {sheet === 'projects' && (
        <ProjectsSheet
          project={project}
          team={team}
          onClose={() => {
            setSheet(null);
            setSelectedId(null);
            setCreating(null);
          }}
        />
      )}
      {sheet === 'settings' && (
        <SettingsSheet prefs={prefs} onPrefs={updatePrefs} connected={telemetry.enabled} focus={settingsFocus} onClose={() => setSheet(null)} />
      )}
      {sheet === 'help' && <HelpSheet log={telemetry.log} onClearLog={telemetry.clearLog} onClose={() => setSheet(null)} />}
      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}
