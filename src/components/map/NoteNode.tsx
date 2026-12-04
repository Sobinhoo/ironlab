import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { CalendarClock, CheckCircle2, Link2 } from 'lucide-react';
import type { DueState, NoteColor } from '../../utils/notes';

type NoteNodeData = {
  text?: string;
  color?: NoteColor;
  done?: boolean;
  author?: { name?: string };
  targetLabel?: string | null;
  dueState?: DueState;
  dueText?: string;
};

/** Nota flutuante do mapa (lembrete). Clique para editar no painel lateral. */
export const NoteNode = memo(function NoteNode({ data, selected }: NodeProps) {
  const note = data as NoteNodeData;
  const text = note.text?.trim() ?? '';
  const firstName = note.author?.name?.trim().split(/\s+/)[0];
  return (
    <div
      className={[
        'note-card',
        `note-card--${note.color ?? 'yellow'}`,
        note.done ? 'is-done' : '',
        note.dueState === 'overdue' || note.dueState === 'today' ? 'is-due' : '',
        selected ? 'is-selected' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {note.targetLabel && (
        <span className="note-card__target" title={`Sobre: ${note.targetLabel}`}>
          <Link2 aria-hidden="true" /> {note.targetLabel}
        </span>
      )}
      <p className={`note-card__text${text ? '' : ' is-empty'}`}>{text || 'Nota vazia. Clique para escrever.'}</p>
      {(note.dueText || note.done || firstName) && (
        <div className="note-card__foot">
          {note.done ? (
            <span className="note-card__due">
              <CheckCircle2 aria-hidden="true" /> Concluída
            </span>
          ) : note.dueText ? (
            <span className={`note-card__due note-card__due--${note.dueState ?? 'none'}`}>
              <CalendarClock aria-hidden="true" /> {note.dueText}
            </span>
          ) : (
            <span />
          )}
          {firstName && <span className="note-card__author">{firstName}</span>}
        </div>
      )}
    </div>
  );
});
