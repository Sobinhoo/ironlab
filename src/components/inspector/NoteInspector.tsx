import { useEffect, useRef, useState } from 'react';
import type { Node } from '@xyflow/react';
import { CalendarClock, Crosshair, StickyNote, Trash2, X } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import {
  NOTE_COLORS,
  NOTE_COLOR_LABEL,
  NOTE_MAX_LENGTH,
  dueLabel,
  dueState,
  noteData,
  type NotePatch,
} from '../../utils/notes';
import { Switch } from '../ui/primitives';

export type NoteTarget = { id: string; label: string; group: string };

type Props = {
  note: Node;
  targets: NoteTarget[];
  today: string;
  onChange: (patch: NotePatch) => void;
  onRemove: () => void;
  onClose: () => void;
  onFocusTarget: (id: string) => void;
};

/** Edição de uma nota do mapa. O texto é salvo ao sair do campo. */
export default function NoteInspector({ note, targets, today, onChange, onRemove, onClose, onFocusTarget }: Props) {
  const data = noteData(note);
  const [text, setText] = useState(data.text);
  const latest = useRef({ text, saved: data.text, onChange });
  useEffect(() => {
    latest.current = { text, saved: data.text, onChange };
  });
  // Texto pendente ao trocar de seleção (o painel desmonta) também é salvo.
  useEffect(
    () => () => {
      const { text: pending, saved, onChange: save } = latest.current;
      if (pending !== saved) save({ text: pending });
    },
    []
  );

  function commitText() {
    if (text !== data.text) onChange({ text });
  }

  const groups = [...new Set(targets.map((t) => t.group))];
  const targetExists = !data.targetId || targets.some((t) => t.id === data.targetId);
  const state = dueState(data, today);

  return (
    <aside className="inspector" aria-label="Nota do mapa">
      <header className="inspector__header">
        <span className={`inspector__glyph note-glyph note-glyph--${data.color}`} aria-hidden="true">
          <StickyNote />
        </span>
        <div className="inspector__heading">
          <h2>Nota</h2>
          <p>
            {data.author ? `${data.author.name} · ` : ''}
            {formatDateTime(data.createdAt)}
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Fechar nota" title="Fechar (Esc)" onClick={onClose}>
          <X />
        </button>
      </header>
      <div className="inspector__body">
        <section className="inspector__section form-grid">
          <label className="field">
            <span className="field__label">Texto</span>
            <textarea
              className="input textarea"
              rows={6}
              maxLength={NOTE_MAX_LENGTH}
              autoFocus={!data.text}
              placeholder="Ex.: Trocar o cabo do encoder do M2 antes do torneio."
              value={text}
              onChange={(event) => setText(event.target.value)}
              onBlur={commitText}
            />
            <span className="field__hint">
              {text.length}/{NOTE_MAX_LENGTH} · salva ao sair do campo
            </span>
          </label>

          <fieldset className="field note-colors">
            <legend className="field__label">Cor</legend>
            <div className="note-colors__row">
              {NOTE_COLORS.map((color) => (
                <label key={color} className={`note-swatch note-swatch--${color}`} title={NOTE_COLOR_LABEL[color]}>
                  <input
                    type="radio"
                    name={`note-color-${note.id}`}
                    checked={data.color === color}
                    onChange={() => onChange({ color })}
                  />
                  <span className="sr-only">{NOTE_COLOR_LABEL[color]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="field">
            <span className="field__label">Sobre</span>
            <span className="inline-form">
              <select
                className="select"
                value={targetExists ? data.targetId ?? '' : ''}
                onChange={(event) => onChange({ targetId: event.target.value })}
              >
                <option value="">Nota solta no mapa</option>
                {groups.map((group) => (
                  <optgroup key={group} label={group}>
                    {targets
                      .filter((t) => t.group === group)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              {data.targetId && targetExists && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Mostrar no mapa"
                  title="Mostrar no mapa"
                  onClick={() => onFocusTarget(data.targetId!)}
                >
                  <Crosshair />
                </button>
              )}
            </span>
            {!targetExists && <span className="field__error">O componente desta nota saiu do mapa.</span>}
          </label>

          <label className="field">
            <span className="field__label">Lembrete</span>
            <span className="inline-form">
              <input
                className="input"
                type="date"
                value={data.dueDate ?? ''}
                onChange={(event) => onChange({ dueDate: event.target.value })}
              />
              {data.dueDate && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => onChange({ dueDate: '' })}>
                  Sem data
                </button>
              )}
            </span>
            {data.dueDate && (
              <span className={`field__hint note-due note-due--${state}`}>
                <CalendarClock aria-hidden="true" /> {dueLabel(data, today)}
              </span>
            )}
          </label>

          <Switch
            checked={Boolean(data.done)}
            onChange={(done) => onChange({ done })}
            label="Concluída"
            description="Notas concluídas ficam apagadas no mapa e saem da contagem de lembretes."
          />

          {data.updatedBy && data.updatedAt && (
            <p className="subtle small">
              Última alteração: {data.updatedBy.name}, {formatDateTime(data.updatedAt)}
            </p>
          )}

          <div className="danger-zone">
            <div>
              <strong>Excluir nota</strong>
              <p>Você pode desfazer logo em seguida (Ctrl Z).</p>
            </div>
            <button type="button" className="btn btn--danger btn--sm" onClick={onRemove}>
              <Trash2 /> Excluir
            </button>
          </div>
        </section>
      </div>
    </aside>
  );
}
