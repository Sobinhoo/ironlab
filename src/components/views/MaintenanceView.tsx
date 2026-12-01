import { useMemo, useState } from 'react';
import type { Node } from '@xyflow/react';
import { Crosshair, Search, Wrench } from 'lucide-react';
import { formatDateTime, normalizeSearch } from '../../lib/format';
import { isActuatorNode } from '../../utils/mapLayout';
import type { ActuatorHistory, MaintenanceRecord, MaintenanceStatus } from '../../utils/projectStorage';
import { INTERVENTION_LABEL, INTERVENTION_STATUS, ISSUE_STATUS, statusTone, type InterventionType } from '../inspector/records';
import { EmptyState } from '../ui/primitives';

type Props = {
  nodes: Node[];
  actuators: Record<string, ActuatorHistory>;
  hubName: (hubId: unknown) => string;
  onOpenComponent: (nodeId: string) => void;
  onStatus: (actuatorId: string, recordId: string, status: MaintenanceStatus) => void;
};

type Row = {
  record: MaintenanceRecord;
  actuatorId: string;
  node: Node | undefined;
};

export default function MaintenanceView({ nodes, actuators, hubName, onOpenComponent, onStatus }: Props) {
  const [scope, setScope] = useState<'pending' | 'all'>('pending');
  const [kind, setKind] = useState<'all' | 'issues' | 'interventions'>('all');
  const [query, setQuery] = useState('');

  const byActuator = useMemo(() => {
    const map = new Map<string, Node>();
    for (const node of nodes.filter(isActuatorNode)) {
      if (typeof node.data.actuatorId === 'string') map.set(node.data.actuatorId, node);
    }
    return map;
  }, [nodes]);

  const rows = useMemo(() => {
    const all: Row[] = [];
    for (const [actuatorId, history] of Object.entries(actuators)) {
      for (const record of history.maintenance ?? []) {
        all.push({ record, actuatorId, node: byActuator.get(actuatorId) });
      }
    }
    return all.sort((x, y) => y.record.createdAt.localeCompare(x.record.createdAt));
  }, [actuators, byActuator]);

  const counts = {
    issues: rows.filter((r) => r.record.type === 'problem' && r.record.status !== 'resolved').length,
    interventions: rows.filter((r) => r.record.type !== 'problem' && r.record.status !== 'resolved').length,
    resolved: rows.filter((r) => r.record.status === 'resolved').length,
  };

  const q = normalizeSearch(query);
  const visible = rows.filter(({ record, node }) => {
    if (scope === 'pending' && record.status === 'resolved') return false;
    if (kind === 'issues' && record.type !== 'problem') return false;
    if (kind === 'interventions' && record.type === 'problem') return false;
    if (!q) return true;
    const haystack = `${record.title} ${record.description} ${node?.data.name ?? ''} ${node?.data.configName ?? ''} ${record.author?.name ?? ''}`;
    return normalizeSearch(haystack).includes(q);
  });

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Manutenção</h1>
          <p className="view__lead">Ocorrências e intervenções de todos os atuadores deste robô.</p>
        </div>
      </header>

      <section className="stat-row" aria-label="Resumo">
        <div className="stat">
          <span className="stat__value tabular">{counts.issues}</span>
          <span className="stat__label">{counts.issues === 1 ? 'ocorrência aberta' : 'ocorrências abertas'}</span>
        </div>
        <div className="stat">
          <span className="stat__value tabular">{counts.interventions}</span>
          <span className="stat__label">{counts.interventions === 1 ? 'intervenção pendente' : 'intervenções pendentes'}</span>
        </div>
        <div className="stat">
          <span className="stat__value tabular">{counts.resolved}</span>
          <span className="stat__label">{counts.resolved === 1 ? 'registro concluído' : 'registros concluídos'}</span>
        </div>
      </section>

      <div className="filters">
        <div className="segmented" role="group" aria-label="Situação">
          <button type="button" aria-pressed={scope === 'pending'} onClick={() => setScope('pending')}>
            Pendentes
          </button>
          <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
            Todos
          </button>
        </div>
        <div className="segmented" role="group" aria-label="Tipo">
          <button type="button" aria-pressed={kind === 'all'} onClick={() => setKind('all')}>
            Tudo
          </button>
          <button type="button" aria-pressed={kind === 'issues'} onClick={() => setKind('issues')}>
            Ocorrências
          </button>
          <button type="button" aria-pressed={kind === 'interventions'} onClick={() => setKind('interventions')}>
            Intervenções
          </button>
        </div>
        <div className="input-group filters__search">
          <Search className="filters__search-icon" aria-hidden="true" />
          <input
            className="input"
            placeholder="Buscar por título, componente ou autor"
            aria-label="Buscar registros"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<Wrench />} title="Nenhum registro ainda">
          Abra a ficha de um motor ou servo no mapa para registrar ocorrências e intervenções. Elas aparecem aqui, juntas.
        </EmptyState>
      ) : visible.length === 0 ? (
        <p className="subtle">Nenhum registro com esses filtros.</p>
      ) : (
        <ul className="maintenance-list">
          {visible.map(({ record, actuatorId, node }) => {
            const issue = record.type === 'problem';
            const labels = issue ? ISSUE_STATUS : INTERVENTION_STATUS;
            const code = node ? `${node.type === 'servo' ? 'S' : 'M'}${Number(node.data.port ?? 0)}` : null;
            return (
              <li key={record.id} className="maintenance-item">
                <span className={`maintenance-item__type maintenance-item__type--${issue ? 'issue' : 'intervention'}`}>
                  {issue ? 'Ocorrência' : INTERVENTION_LABEL[record.type as InterventionType] ?? record.type}
                </span>
                <div className="maintenance-item__main">
                  <strong>{record.title}</strong>
                  <small>
                    {node ? (
                      <>
                        {String(node.data.name ?? '')} <span className="port-chip">{code}</span> {hubName(node.data.hubId)}
                      </>
                    ) : (
                      'Componente fora do mapa (histórico preservado)'
                    )}
                  </small>
                </div>
                <div className="maintenance-item__meta">
                  <span>{formatDateTime(record.createdAt)}</span>
                  {record.author && <span>por {record.author.name}</span>}
                </div>
                <select
                  className={`select select--pill ${statusTone(record.status)}`}
                  aria-label={`Situação de ${record.title}`}
                  value={record.status}
                  onChange={(event) => onStatus(actuatorId, record.id, event.target.value as MaintenanceStatus)}
                >
                  {(Object.keys(labels) as MaintenanceStatus[]).map((status) => (
                    <option key={status} value={status}>
                      {labels[status]}
                    </option>
                  ))}
                </select>
                {node ? (
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={`Abrir ficha de ${String(node.data.name ?? '')}`}
                    title="Abrir ficha no mapa"
                    onClick={() => onOpenComponent(node.id)}
                  >
                    <Crosshair />
                  </button>
                ) : (
                  <span className="icon-btn icon-btn--sm" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
