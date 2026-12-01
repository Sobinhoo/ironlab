import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import type { MaintenanceRecord, MaintenanceStatus, MaintenanceType } from '../../utils/projectStorage';
import { EmptyState } from '../ui/primitives';
import { useConfirm } from '../ui/feedbackContext';
import {
  INTERVENTION_LABEL,
  INTERVENTION_STATUS,
  ISSUE_STATUS,
  statusTone,
  type InterventionType,
} from './records';

type Kind = 'issue' | 'intervention';

type ListProps = {
  kind: Kind;
  records: MaintenanceRecord[];
  issues: MaintenanceRecord[];
  onStatus: (id: string, status: MaintenanceStatus) => void;
  onDelete: (id: string) => void;
};

export function RecordList({ kind, records, issues, onStatus, onDelete }: ListProps) {
  const confirm = useConfirm();
  const labels = kind === 'issue' ? ISSUE_STATUS : INTERVENTION_STATUS;
  if (!records.length) {
    return (
      <EmptyState title={kind === 'issue' ? 'Nenhuma ocorrência registrada' : 'Nenhuma intervenção registrada'}>
        {kind === 'issue'
          ? 'Registre sintomas assim que aparecerem: ruídos, travamentos, leituras estranhas do encoder.'
          : 'Inspeções, reparos e trocas ficam aqui, com data e responsável.'}
      </EmptyState>
    );
  }
  return (
    <ul className="records">
      {records.map((record) => {
        const related = record.relatedIssueId ? issues.find((issue) => issue.id === record.relatedIssueId) : undefined;
        return (
          <li key={record.id} className={`record record--${record.status}`}>
            <div className="record__head">
              <strong>{record.title}</strong>
              <span className={`pill ${statusTone(record.status)}`}>{labels[record.status]}</span>
            </div>
            <div className="record__meta">
              {kind === 'intervention' && <span>{INTERVENTION_LABEL[record.type as InterventionType] ?? record.type}</span>}
              <span>{formatDateTime(record.createdAt)}</span>
              {record.author && <span>por {record.author.name}</span>}
            </div>
            {record.description && <p className="record__text">{record.description}</p>}
            {related && (
              <p className="record__related">
                Ocorrência relacionada: <strong>{related.title}</strong>
              </p>
            )}
            {record.resolvedAt && (
              <p className="record__resolved">
                {kind === 'issue' ? 'Resolvida' : 'Concluída'} em {formatDateTime(record.resolvedAt)}
                {record.updatedBy && record.status === 'resolved' ? ` por ${record.updatedBy.name}` : ''}
              </p>
            )}
            <div className="record__actions">
              <select
                className="select record__status"
                aria-label={`Situação de ${record.title}`}
                value={record.status}
                onChange={(event) => onStatus(record.id, event.target.value as MaintenanceStatus)}
              >
                {(Object.keys(labels) as MaintenanceStatus[]).map((status) => (
                  <option key={status} value={status}>
                    {labels[status]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label={`Excluir ${record.title}`}
                title="Excluir registro"
                onClick={async () => {
                  const ok = await confirm({
                    title: kind === 'issue' ? 'Excluir esta ocorrência?' : 'Excluir este registro de manutenção?',
                    description: `"${record.title}" será removido do histórico do atuador.`,
                    confirmLabel: 'Excluir',
                    tone: 'danger',
                  });
                  if (ok) onDelete(record.id);
                }}
              >
                <Trash2 />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

type FormProps = {
  kind: Kind;
  issues: MaintenanceRecord[];
  onSubmit: (input: { type: MaintenanceType; title: string; description: string; relatedIssueId?: string }) => void;
};

export function RecordForm({ kind, issues, onSubmit }: FormProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<InterventionType>('inspection');
  const [related, setRelated] = useState('');
  const [open, setOpen] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    onSubmit({
      type: kind === 'issue' ? 'problem' : type,
      title,
      description,
      ...(kind === 'intervention' && related ? { relatedIssueId: related } : {}),
    });
    setTitle('');
    setDescription('');
    setRelated('');
    setOpen(false);
  }

  if (!open) {
    return (
      <button type="button" className="btn btn--block record-add" onClick={() => setOpen(true)}>
        <Plus /> {kind === 'issue' ? 'Registrar ocorrência' : 'Registrar intervenção'}
      </button>
    );
  }

  return (
    <form className="record-form" onSubmit={submit}>
      {kind === 'intervention' && (
        <label className="field">
          <span className="field__label">Tipo</span>
          <select className="select" value={type} onChange={(event) => setType(event.target.value as InterventionType)}>
            {(Object.keys(INTERVENTION_LABEL) as InterventionType[]).map((value) => (
              <option key={value} value={value}>
                {INTERVENTION_LABEL[value]}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span className="field__label">Título</span>
        <input
          className="input"
          required
          autoFocus
          maxLength={100}
          value={title}
          placeholder={kind === 'issue' ? 'Ex.: motor travando ao subir o braço' : 'Ex.: troca do cabo do encoder'}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label className="field">
        <span className="field__label">{kind === 'issue' ? 'O que foi observado' : 'O que foi feito'}</span>
        <textarea
          className="textarea"
          rows={3}
          value={description}
          placeholder={kind === 'issue' ? 'Sintomas, quando acontece, em qual OpMode…' : 'Peças, ajustes, testes depois da intervenção…'}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      {kind === 'intervention' && issues.length > 0 && (
        <label className="field">
          <span className="field__label">Ocorrência relacionada (opcional)</span>
          <select className="select" value={related} onChange={(event) => setRelated(event.target.value)}>
            <option value="">Nenhuma</option>
            {issues.map((issue) => (
              <option key={issue.id} value={issue.id}>
                {issue.title}
              </option>
            ))}
          </select>
          <span className="field__hint">Vincular não resolve a ocorrência automaticamente.</span>
        </label>
      )}
      <div className="record-form__actions">
        <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>
          Cancelar
        </button>
        <button type="submit" className="btn btn--primary" disabled={!title.trim()}>
          Registrar
        </button>
      </div>
    </form>
  );
}
