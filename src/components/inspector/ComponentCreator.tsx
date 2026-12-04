import { useState, type FormEvent } from 'react';
import { Cog, RotateCw, X } from 'lucide-react';
import type { ComponentType } from '../../app/types';
import type { ComponentDraft } from '../../app/useProject';
import { MODEL_OPTIONS, formatModel } from '../../lib/format';
import type { Advice } from '../../utils/portAdvisor';
import AdviceList from './AdviceList';

type Props = {
  type: ComponentType;
  port: number;
  hubName: string;
  initial?: Partial<ComponentDraft>;
  /** Conflitos e boas práticas para o que está sendo digitado. */
  advise?: (draft: ComponentDraft) => Advice[];
  onCreate: (draft: ComponentDraft) => void;
  onClose: () => void;
};

export default function ComponentCreator({ type, port, hubName, initial, advise, onCreate, onClose }: Props) {
  const [draft, setDraft] = useState<ComponentDraft>({
    name: initial?.name ?? '',
    configName: initial?.configName ?? '',
    model: initial?.model ?? (type === 'servo' ? 'Servo' : ''),
  });
  const code = `${type === 'motor' ? 'M' : 'S'}${port}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.name.trim()) return;
    onCreate(draft);
  }

  return (
    <aside className="inspector" aria-label={`Novo ${type === 'motor' ? 'motor' : 'servo'}`}>
      <header className="inspector__header">
        <span className="inspector__glyph" aria-hidden="true">
          {type === 'motor' ? <Cog /> : <RotateCw />}
        </span>
        <div className="inspector__heading">
          <h2>{type === 'motor' ? 'Novo motor' : 'Novo servo'}</h2>
          <p>
            <span className="port-chip">{code}</span> {hubName}
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Cancelar" title="Cancelar (Esc)" onClick={onClose}>
          <X />
        </button>
      </header>
      <div className="inspector__body">
        <form className="inspector__section form-grid" onSubmit={submit}>
          <label className="field">
            <span className="field__label">Nome do componente</span>
            <input
              className="input"
              required
              autoFocus
              value={draft.name}
              placeholder={type === 'motor' ? 'Ex.: Intake' : 'Ex.: Garra'}
              onChange={(event) => setDraft((d) => ({ ...d, name: event.target.value }))}
            />
          </label>
          <label className="field">
            <span className="field__label">Nome na configuração FTC</span>
            <input
              className="input"
              value={draft.configName}
              placeholder={type === 'motor' ? 'Ex.: intakeMotor' : 'Ex.: clawServo'}
              onChange={(event) => setDraft((d) => ({ ...d, configName: event.target.value }))}
            />
            <span className="field__hint">Igual ao usado no hardwareMap. Sem ele a telemetria não encontra o componente.</span>
          </label>
          {advise && <AdviceList advice={advise(draft)} />}
          <label className="field">
            <span className="field__label">Modelo</span>
            <select className="select" value={draft.model} onChange={(event) => setDraft((d) => ({ ...d, model: event.target.value }))}>
              {type === 'motor' && <option value="">Não informado</option>}
              {MODEL_OPTIONS[type].map((option) => (
                <option key={option} value={option}>
                  {formatModel(option, type)}
                </option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn--primary" disabled={!draft.name.trim()}>
              Adicionar {type === 'motor' ? 'motor' : 'servo'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
