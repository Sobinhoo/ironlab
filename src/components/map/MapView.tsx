import { useEffect, useRef } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Edge,
  type Node,
  type NodeMouseHandler,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import {
  FileUp,
  Grid3x3,
  LayoutGrid,
  Magnet,
  Map as MapIcon,
  Maximize,
  Plus,
  Redo2,
  StickyNote,
  Undo2,
} from 'lucide-react';
import { ControlHubNode, ExpansionHubNode } from './HubNode';
import { MotorNode, ServoNode } from './ActuatorNode';
import { NoteNode } from './NoteNode';
import { mapThemeStyle, type MapTheme } from '../../app/mapTheme';

// Referências estáveis: o React Flow reaplica props novas a cada render, o que
// sobrescreveria um fitView pendente (a telemetria re-renderiza 4 vezes por segundo).
const FIT_VIEW_OPTIONS = { padding: 0.16, maxZoom: 1 };
const SNAP_GRID: [number, number] = [20, 20];
const PRO_OPTIONS = { hideAttribution: false };

const nodeTypes = {
  controlHub: ControlHubNode,
  expansionHub: ExpansionHubNode,
  motor: MotorNode,
  servo: ServoNode,
  note: NoteNode,
};

const NOTE_MINIMAP: Record<string, string> = {
  yellow: '#f6e27a',
  green: '#a8e6b1',
  blue: '#a9d4f5',
  pink: '#f5b5cf',
  orange: '#f7c08a',
};

function minimapColor(node: Node): string {
  if (node.type === 'note') return NOTE_MINIMAP[String(node.data.color)] ?? NOTE_MINIMAP.yellow;
  return node.type === 'motor' || node.type === 'servo' ? '#38cf86' : '#3b444d';
}

type Props = {
  nodes: Node[];
  edges: Edge[];
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onNodeClick: NodeMouseHandler;
  onPaneClick: () => void;
  onNodeDragStart: () => void;
  snapToGrid: boolean;
  gridVisible: boolean;
  minimap: boolean;
  onToggle: (key: 'snapToGrid' | 'gridVisible' | 'minimap') => void;
  onAddHub: () => void;
  onAddNote: () => void;
  onImport: () => void;
  onArrange: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  focusRequest: { id: string; seq: number } | null;
  fitRequest: number;
  /** Identidade do projeto aberto: ao mudar, o mapa é reenquadrado. */
  projectKey: string;
  showOnboarding: boolean;
  ftcConfigurationName: string | null;
  active: boolean;
  /** Cores escolhidas pela equipe (null = padrão IRONLab). */
  theme: MapTheme | null;
  teamName: string | null;
};

/** Pedidos externos (paleta, telemetria, manutenção) para enquadrar um nó. */
function ViewportController({ focusRequest, fitRequest, projectKey }: Pick<Props, 'focusRequest' | 'fitRequest' | 'projectKey'>) {
  const flow = useReactFlow();
  const lastProject = useRef(projectKey);
  useEffect(() => {
    if (lastProject.current === projectKey) return;
    lastProject.current = projectKey;
    const timer = window.setTimeout(() => {
      void flow.fitView({ ...FIT_VIEW_OPTIONS, duration: 300 });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [projectKey, flow]);
  useEffect(() => {
    if (!focusRequest) return;
    const timer = window.setTimeout(() => {
      void flow.fitView({ nodes: [{ id: focusRequest.id }], duration: 450, maxZoom: 1.25, padding: 0.6 });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [focusRequest, flow]);
  useEffect(() => {
    if (!fitRequest) return;
    const timer = window.setTimeout(() => {
      void flow.fitView({ ...FIT_VIEW_OPTIONS, duration: 450 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [fitRequest, flow]);
  return null;
}

export default function MapView(props: Props) {
  const {
    nodes,
    edges,
    snapToGrid,
    gridVisible,
    minimap,
    onToggle,
    canUndo,
    canRedo,
    showOnboarding,
    ftcConfigurationName,
    active,
    theme,
    teamName,
  } = props;

  return (
    <div
      className={`map${active ? '' : ' map--inactive'}${theme ? ' map--team-theme' : ''}${minimap ? ' map--minimap' : ''}`}
      inert={!active}
      style={mapThemeStyle(theme)}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={props.onNodesChange}
        onEdgesChange={props.onEdgesChange}
        onNodeClick={props.onNodeClick}
        onPaneClick={props.onPaneClick}
        onNodeDragStart={props.onNodeDragStart}
        deleteKeyCode={null}
        nodesConnectable={false}
        edgesFocusable={false}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        snapToGrid={snapToGrid}
        snapGrid={SNAP_GRID}
        minZoom={0.2}
        maxZoom={2}
        proOptions={PRO_OPTIONS}
      >
        {gridVisible && <Background variant={BackgroundVariant.Dots} gap={20} size={1.3} />}
        <Controls position="bottom-left" showInteractive={false} />
        {minimap && (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            ariaLabel="Minimapa do robô"
            nodeBorderRadius={4}
            nodeColor={minimapColor}
          />
        )}
        <ViewportController focusRequest={props.focusRequest} fitRequest={props.fitRequest} projectKey={props.projectKey} />
      </ReactFlow>

      <div className="map-toolbar" role="toolbar" aria-label="Ferramentas do mapa">
        <button type="button" className="btn btn--sm" onClick={props.onAddHub}>
          <Plus /> Expansion Hub
        </button>
        <button type="button" className="btn btn--sm" onClick={props.onImport}>
          <FileUp /> Importar configuração
        </button>
        <button type="button" className="btn btn--sm" onClick={props.onAddNote} title="Nota flutuante (lembrete) no centro do mapa">
          <StickyNote /> Nota
        </button>
        <span className="map-toolbar__divider" />
        <button type="button" className="icon-btn" aria-label="Desfazer" title="Desfazer (Ctrl+Z)" disabled={!canUndo} onClick={props.onUndo}>
          <Undo2 />
        </button>
        <button type="button" className="icon-btn" aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)" disabled={!canRedo} onClick={props.onRedo}>
          <Redo2 />
        </button>
        <span className="map-toolbar__divider" />
        <button type="button" className="icon-btn" aria-label="Organizar automaticamente" title="Organizar automaticamente" onClick={props.onArrange}>
          <LayoutGrid />
        </button>
        <FitButton />
        <button
          type="button"
          className="icon-btn"
          aria-label="Mostrar grade"
          title="Mostrar grade"
          aria-pressed={gridVisible}
          onClick={() => onToggle('gridVisible')}
        >
          <Grid3x3 />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Grade magnética"
          title="Grade magnética (encaixe de 20 px)"
          aria-pressed={snapToGrid}
          onClick={() => onToggle('snapToGrid')}
        >
          <Magnet />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Minimapa"
          title="Minimapa"
          aria-pressed={minimap}
          onClick={() => onToggle('minimap')}
        >
          <MapIcon />
        </button>
      </div>

      {showOnboarding && (
        <div className="map-onboarding">
          <strong>Monte o mapa do robô</strong>
          <p>
            Clique em <span className="map-onboarding__plus">+</span> numa porta do Control Hub para cadastrar um motor ou
            servo, ou importe a configuração salva no Robot Controller.
          </p>
          <button type="button" className="btn btn--sm btn--primary" onClick={props.onImport}>
            <FileUp /> Importar configuração
          </button>
        </div>
      )}

      {ftcConfigurationName && (
        <div className="map-config" title="Configuração FTC importada">
          Configuração FTC: <strong>{ftcConfigurationName}</strong>
        </div>
      )}

      {/* Identidade fixa: não muda com as cores da equipe. */}
      <div className="map-credit">
        <strong>IRONLab</strong> · <span className="map-credit__wide">um projeto da </span>
        <span className="map-credit__maker">IronHide</span>
        <span className="map-credit__wide"> · FTC 26956</span>
        {theme && teamName && <span className="map-credit__wide map-credit__team"> · cores da equipe {teamName}</span>}
      </div>
    </div>
  );
}

function FitButton() {
  const flow = useReactFlow();
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label="Enquadrar o robô"
      title="Enquadrar o robô (F)"
      onClick={() => void flow.fitView({ ...FIT_VIEW_OPTIONS, duration: 400 })}
    >
      <Maximize />
    </button>
  );
}
