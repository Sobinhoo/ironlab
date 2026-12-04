import { useMemo, useState } from 'react';
import type { Node } from '@xyflow/react';
import {
  CalendarClock,
  CheckCircle2,
  Cog,
  Crosshair,
  Lightbulb,
  OctagonAlert,
  Plus,
  RotateCw,
  StickyNote,
  TriangleAlert,
} from 'lucide-react';
import { formatModel } from '../../lib/format';
import { dueLabel, sortedNotes, type DueState } from '../../utils/notes';
import {
  GOOD_PRACTICES,
  LEVEL_LABEL,
  countIssues,
  portTable,
  suggestPort,
  type ComponentKind,
  type NodeMark,
  type PortIssue,
  type PortIssueLevel,
  type PortSlot,
} from '../../utils/portAdvisor';
import { EmptyState } from '../ui/primitives';

type Props = {
  nodes: Node[];
  issues: PortIssue[];
  marks: Map<string, NodeMark>;
  today: string;
  onOpenNode: (id: string) => void;
  onAddComponent: (hubId: string, type: ComponentKind, port: number) => void;
  onAddNote: () => void;
  onNoteDone: (id: string, done: boolean) => void;
};

type IssueFilter = 'all' | PortIssueLevel;
type NoteFilter = 'open' | 'done' | 'all';

const LEVEL_ICON: Record<PortIssueLevel, typeof OctagonAlert> = {
  error: OctagonAlert,
  warning: TriangleAlert,
  tip: Lightbulb,
};

function SlotRow({ slot, onOpen, onAdd }: { slot: PortSlot; onOpen: (id: string) => void; onAdd: () => void }) {
  if (!slot.node) {
    return (
      <li className="port-slot port-slot--free">
        <span className="port-chip">{slot.code}</span>
        <span className="subtle">Livre</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onAdd}>
          <Plus /> Adicionar
        </button>
      </li>
    );
  }
  const node = slot.node;
  const configName = String(node.data.configName ?? '').trim();
  const model = typeof node.data.model === 'string' ? node.data.model : undefined;
  const Icon = slot.mark ? LEVEL_ICON[slot.mark.level] : null;
  return (
    <li className={`port-slot${slot.mark ? ` port-slot--${slot.mark.level}` : ''}`}>
      <span className="port-chip">{slot.code}</span>
      <button type="button" className="port-slot__main" onClick={() => onOpen(node.id)} title="Abrir no mapa">
        <strong>{String(node.data.name ?? slot.code)}</strong>
        <small>
          {configName || <span className="text-warn">sem nome FTC</span>}
          {model ? ` · ${formatModel(model, slot.type)}` : ''}
        </small>
      </button>
      {Icon && slot.mark && (
        <span className={`port-slot__mark port-slot__mark--${slot.mark.level}`} title={slot.mark.titles.join('\n')}>
          <Icon aria-hidden="true" />
          <span className="sr-only">{slot.mark.titles.join('; ')}</span>
        </span>
      )}
    </li>
  );
}

const DUE_TONE: Record<DueState, string> = {
  overdue: 'pill--danger',
  today: 'pill--warn',
  soon: 'pill--info',
  later: '',
  none: '',
  done: 'pill--ok',
};

/** Área Portas: ocupação, conflitos, sugestões, lembretes e boas práticas. */
export default function PortsView({ nodes, issues, marks, today, onOpenNode, onAddComponent, onAddNote, onNoteDone }: Props) {
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('all');
  const [noteFilter, setNoteFilter] = useState<NoteFilter>('open');
  const table = useMemo(() => portTable(nodes, marks), [nodes, marks]);
  const counts = countIssues(issues);
  const notes = useMemo(() => sortedNotes(nodes, today), [nodes, today]);
  const openNotes = notes.filter((n) => n.state !== 'done');
  const dueNow = openNotes.filter((n) => n.state === 'overdue' || n.state === 'today').length;
  const visibleNotes = notes.filter((n) => (noteFilter === 'all' ? true : noteFilter === 'done' ? n.state === 'done' : n.state !== 'done'));
  const visibleIssues = issues.filter((issue) => issueFilter === 'all' || issue.level === issueFilter);

  const used = (type: ComponentKind) => table.reduce((sum, hub) => sum + (type === 'motor' ? hub.motors : hub.servos).filter((s) => s.node).length, 0);
  const total = (type: ComponentKind) => table.reduce((sum, hub) => sum + (type === 'motor' ? hub.motors : hub.servos).length, 0);

  const suggestions = [
    { title: 'Próximo motor de tração', suggestion: suggestPort(nodes, 'motor', 'frontLeft'), icon: <Cog /> },
    { title: 'Próximo motor (outros mecanismos)', suggestion: suggestPort(nodes, 'motor', ''), icon: <Cog /> },
    { title: 'Próximo servo', suggestion: suggestPort(nodes, 'servo', ''), icon: <RotateCw /> },
  ];

  const hubLabel = (targetId: string | undefined) => {
    if (!targetId) return null;
    const target = nodes.find((node) => node.id === targetId);
    if (!target) return 'componente removido';
    return String(target.data.name ?? target.id);
  };

  return (
    <div className="view ports-view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Portas</h1>
          <p className="view__lead">Ocupação das portas, conflitos, sugestões de ligação e lembretes da equipe para este robô.</p>
        </div>
        <div className="view__actions">
          <button type="button" className="btn" onClick={onAddNote}>
            <StickyNote /> Nova nota no mapa
          </button>
        </div>
      </header>

      <section className="stat-row" aria-label="Resumo das portas">
        <div className="stat">
          <span className="stat__value tabular">
            {used('motor')}/{total('motor')}
          </span>
          <span className="stat__label">portas de motor ocupadas</span>
        </div>
        <div className="stat">
          <span className="stat__value tabular">
            {used('servo')}/{total('servo')}
          </span>
          <span className="stat__label">portas de servo ocupadas</span>
        </div>
        <div className={`stat${counts.error ? ' stat--danger' : ''}`}>
          <span className="stat__value tabular">{counts.error}</span>
          <span className="stat__label">{counts.error === 1 ? 'conflito' : 'conflitos'}</span>
        </div>
        <div className={`stat${dueNow ? ' stat--warn' : ''}`}>
          <span className="stat__value tabular">{openNotes.length}</span>
          <span className="stat__label">
            {openNotes.length === 1 ? 'lembrete aberto' : 'lembretes abertos'}
            {dueNow ? ` · ${dueNow} para hoje ou atrasados` : ''}
          </span>
        </div>
      </section>

      <section className="ports-section" aria-labelledby="ports-alerts">
        <div className="ports-section__head">
          <h2 className="section-title" id="ports-alerts">
            Alertas <small>{issues.length ? `${issues.length} no total` : 'tudo certo'}</small>
          </h2>
          <div className="segmented" role="group" aria-label="Filtrar alertas">
            <button type="button" aria-pressed={issueFilter === 'all'} onClick={() => setIssueFilter('all')}>
              Todos
            </button>
            <button type="button" aria-pressed={issueFilter === 'error'} onClick={() => setIssueFilter('error')}>
              Conflitos {counts.error ? `(${counts.error})` : ''}
            </button>
            <button type="button" aria-pressed={issueFilter === 'warning'} onClick={() => setIssueFilter('warning')}>
              Atenção {counts.warning ? `(${counts.warning})` : ''}
            </button>
            <button type="button" aria-pressed={issueFilter === 'tip'} onClick={() => setIssueFilter('tip')}>
              Dicas {counts.tip ? `(${counts.tip})` : ''}
            </button>
          </div>
        </div>
        {issues.length === 0 ? (
          <EmptyState icon={<CheckCircle2 />} title="Nenhum conflito encontrado">
            Nomes FTC únicos, endereços de hub diferentes e tração bem distribuída. Continue assim.
          </EmptyState>
        ) : visibleIssues.length === 0 ? (
          <p className="subtle">Nenhum alerta deste tipo.</p>
        ) : (
          <ul className="issue-list">
            {visibleIssues.map((issue) => {
              const Icon = LEVEL_ICON[issue.level];
              const target = issue.nodeIds[0];
              return (
                <li key={issue.id} className={`issue issue--${issue.level}`}>
                  <span className="issue__icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <div className="issue__body">
                    <span className="issue__level">{LEVEL_LABEL[issue.level]}</span>
                    <strong>{issue.title}</strong>
                    <p>{issue.detail}</p>
                  </div>
                  {target && (
                    <button type="button" className="btn btn--sm" onClick={() => onOpenNode(target)}>
                      <Crosshair /> Ver no mapa
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="ports-section" aria-labelledby="ports-table">
        <h2 className="section-title" id="ports-table">
          Mapa de portas <small>Clique num componente para abrir a ficha</small>
        </h2>
        {table.length === 0 ? (
          <p className="subtle">Nenhum hub no mapa. Importe a configuração do robô ou adicione um hub.</p>
        ) : (
          <div className="hub-ports-grid">
            {table.map((hub) => (
              <article key={hub.id} className="hub-ports">
                <header className="hub-ports__head">
                  <strong>{hub.name}</strong>
                  <span className="subtle small">
                    {[
                      hub.name === (hub.control ? 'Control Hub' : 'Expansion Hub') ? '' : hub.control ? 'Control Hub' : 'Expansion Hub',
                      hub.address !== null ? `endereço ${hub.address}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <button type="button" className="icon-btn icon-btn--sm" aria-label={`Ver ${hub.name} no mapa`} title="Ver no mapa" onClick={() => onOpenNode(hub.id)}>
                    <Crosshair />
                  </button>
                </header>
                <div className="hub-ports__cols">
                  <div>
                    <h3 className="hub-ports__title">Motores</h3>
                    <ul className="port-slots">
                      {hub.motors.map((slot) => (
                        <SlotRow key={slot.code} slot={slot} onOpen={onOpenNode} onAdd={() => onAddComponent(hub.id, 'motor', slot.port)} />
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="hub-ports__title">Servos</h3>
                    <ul className="port-slots">
                      {hub.servos.map((slot) => (
                        <SlotRow key={slot.code} slot={slot} onOpen={onOpenNode} onAdd={() => onAddComponent(hub.id, 'servo', slot.port)} />
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="ports-section" aria-labelledby="ports-suggestions">
        <h2 className="section-title" id="ports-suggestions">
          Sugestões de porta
        </h2>
        <div className="suggestion-grid">
          {suggestions.map(({ title, suggestion, icon }) => (
            <div key={title} className="suggestion">
              <span className="suggestion__icon" aria-hidden="true">
                {icon}
              </span>
              <div className="suggestion__body">
                <span className="subtle small">{title}</span>
                {suggestion ? (
                  <>
                    <strong>
                      {suggestion.hubName} · <span className="port-chip">{`${suggestion.type === 'motor' ? 'M' : 'S'}${suggestion.port}`}</span>
                    </strong>
                    <small className="subtle">{suggestion.reason}</small>
                  </>
                ) : (
                  <strong>Sem porta livre</strong>
                )}
              </div>
              {suggestion && (
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => onAddComponent(suggestion.hubId, suggestion.type, suggestion.port)}
                >
                  <Plus /> Usar
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="ports-section" aria-labelledby="ports-notes">
        <div className="ports-section__head">
          <h2 className="section-title" id="ports-notes">
            Lembretes <small>Notas flutuantes do mapa</small>
          </h2>
          <div className="segmented" role="group" aria-label="Filtrar lembretes">
            <button type="button" aria-pressed={noteFilter === 'open'} onClick={() => setNoteFilter('open')}>
              Abertos
            </button>
            <button type="button" aria-pressed={noteFilter === 'done'} onClick={() => setNoteFilter('done')}>
              Concluídos
            </button>
            <button type="button" aria-pressed={noteFilter === 'all'} onClick={() => setNoteFilter('all')}>
              Todos
            </button>
          </div>
        </div>
        {notes.length === 0 ? (
          <EmptyState
            icon={<StickyNote />}
            title="Nenhuma nota no mapa"
            actions={
              <button type="button" className="btn btn--primary btn--sm" onClick={onAddNote}>
                <StickyNote /> Criar a primeira nota
              </button>
            }
          >
            Notas são lembretes que ficam no mapa, perto das portas: “trocar o cabo do M2”, “conferir o servo da garra antes
            da partida”. Use a data para não esquecer.
          </EmptyState>
        ) : visibleNotes.length === 0 ? (
          <p className="subtle">Nenhuma nota neste filtro.</p>
        ) : (
          <ul className="note-list">
            {visibleNotes.map(({ node, data, state }) => (
              <li key={node.id} className={`note-row${state === 'done' ? ' is-done' : ''}`}>
                <input
                  type="checkbox"
                  className="note-row__check"
                  checked={state === 'done'}
                  aria-label={state === 'done' ? 'Reabrir nota' : 'Concluir nota'}
                  onChange={(event) => onNoteDone(node.id, event.target.checked)}
                />
                <span className={`note-dot note-dot--${data.color}`} aria-hidden="true" />
                <div className="note-row__main">
                  <strong>{data.text.trim() || 'Nota vazia'}</strong>
                  <small className="subtle">
                    {data.targetId ? `Sobre ${hubLabel(data.targetId)}` : 'Nota solta no mapa'}
                    {data.author ? ` · ${data.author.name}` : ''}
                  </small>
                </div>
                {data.dueDate && (
                  <span className={`pill ${DUE_TONE[state]}`}>
                    <CalendarClock aria-hidden="true" /> {dueLabel(data, today)}
                  </span>
                )}
                <button type="button" className="icon-btn icon-btn--sm" aria-label="Ver nota no mapa" title="Ver no mapa" onClick={() => onOpenNode(node.id)}>
                  <Crosshair />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ports-section" aria-labelledby="ports-practices">
        <h2 className="section-title" id="ports-practices">
          Boas práticas de ligação
        </h2>
        <div className="practice-grid">
          {GOOD_PRACTICES.map((practice, index) => (
            <article key={practice.id} className="practice">
              <span className="practice__number tabular">{String(index + 1).padStart(2, '0')}</span>
              <strong>{practice.title}</strong>
              <p>{practice.text}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
