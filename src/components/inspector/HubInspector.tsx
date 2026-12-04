import { useState, type FormEvent } from 'react';
import type { Node } from '@xyflow/react';
import { Cpu, Plus, StickyNote, Trash2, X } from 'lucide-react';
import type { ActuatorLiveState, ComponentType } from '../../app/types';
import { formatModel, pluralize } from '../../lib/format';

type Props = {
  hub: Node;
  components: Node[];
  states: Map<string, ActuatorLiveState>;
  onRename: (name: string) => void;
  onRemove: () => void;
  onClose: () => void;
  onAddNote?: () => void;
  onSelectComponent: (id: string) => void;
  onAddComponent: (type: ComponentType, port: number) => void;
};

const DOT: Record<ActuatorLiveState, string> = {
  live: 'dot--ok',
  missing: 'dot--danger',
  duplicate: 'dot--danger',
  unnamed: 'dot--warn',
  offline: '',
};

export default function HubInspector({
  hub,
  components,
  states,
  onRename,
  onRemove,
  onClose,
  onAddNote,
  onSelectComponent,
  onAddComponent,
}: Props) {
  const name = String(hub.data.name ?? 'Hub');
  const [draft, setDraft] = useState(name);
  const isControl = hub.type === 'controlHub';
  const moduleAddress = typeof hub.data.moduleAddress === 'number' ? hub.data.moduleAddress : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (draft.trim() && draft.trim() !== name) onRename(draft);
  }

  function row(type: ComponentType, port: number) {
    const component = components.find((c) => c.type === type && Number(c.data.port) === port);
    const code = `${type === 'motor' ? 'M' : 'S'}${port}`;
    if (!component) {
      return (
        <li key={code} className="port-row port-row--free">
          <span className="port-chip">{code}</span>
          <span className="subtle">Livre</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onAddComponent(type, port)}>
            <Plus /> Adicionar
          </button>
        </li>
      );
    }
    const state = states.get(component.id) ?? 'offline';
    return (
      <li key={code} className="port-row">
        <span className="port-chip">{code}</span>
        <button type="button" className="port-row__link" onClick={() => onSelectComponent(component.id)}>
          <strong>{String(component.data.name ?? code)}</strong>
          <small>
            {String(component.data.configName ?? '') || 'Sem nome FTC'}
            {component.data.model ? `, ${formatModel(String(component.data.model), type)}` : ''}
          </small>
        </button>
        {DOT[state] && <span className={`dot ${DOT[state]}`} aria-label={state === 'live' ? 'Ao vivo' : 'Sem leitura'} />}
      </li>
    );
  }

  const motors = components.filter((c) => c.type === 'motor').length;
  const servos = components.filter((c) => c.type === 'servo').length;

  return (
    <aside className="inspector" aria-label={`Hub ${name}`}>
      <header className="inspector__header">
        <span className="inspector__glyph" aria-hidden="true">
          <Cpu />
        </span>
        <div className="inspector__heading">
          <h2>{name}</h2>
          <p>
            {isControl ? 'REV Control Hub' : 'REV Expansion Hub'}
            {moduleAddress !== null ? `, endereço ${moduleAddress}` : ''}
          </p>
        </div>
        {onAddNote && (
          <button type="button" className="icon-btn" aria-label="Adicionar nota sobre este hub" title="Adicionar nota (lembrete)" onClick={onAddNote}>
            <StickyNote />
          </button>
        )}
        <button type="button" className="icon-btn" aria-label="Fechar" title="Fechar (Esc)" onClick={onClose}>
          <X />
        </button>
      </header>
      <div className="inspector__body">
        <section className="inspector__section">
          <form className="form-grid" onSubmit={submit}>
            <label className="field">
              <span className="field__label">Nome do hub</span>
              <span className="inline-form">
                <input className="input" value={draft} onChange={(event) => setDraft(event.target.value)} />
                <button type="submit" className="btn" disabled={!draft.trim() || draft.trim() === name}>
                  Salvar
                </button>
              </span>
            </label>
          </form>

          <h3 className="section-title">
            Portas de motor <small>{pluralize(motors, 'ocupada', 'ocupadas')} de 4</small>
          </h3>
          <ul className="port-list">{[0, 1, 2, 3].map((port) => row('motor', port))}</ul>

          <h3 className="section-title">
            Portas de servo <small>{pluralize(servos, 'ocupada', 'ocupadas')} de 6</small>
          </h3>
          <ul className="port-list">{[0, 1, 2, 3, 4, 5].map((port) => row('servo', port))}</ul>

          {!isControl && (
            <div className="danger-zone">
              <div>
                <strong>Remover este Expansion Hub</strong>
                <p>
                  {components.length
                    ? `Os ${components.length} componentes ligados a ele saem do mapa; o histórico deles é preservado.`
                    : 'Nenhum componente ligado a ele.'}
                </p>
              </div>
              <button type="button" className="btn btn--danger btn--sm" onClick={onRemove}>
                <Trash2 /> Remover
              </button>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
