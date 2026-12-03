import type { ReactNode } from 'react';
import { Activity, Cable, CircleHelp, Cpu, FileText, FlaskConical, FolderOpen, Settings, Wrench } from 'lucide-react';
import type { SheetId, ViewId } from '../../app/types';

type Props = {
  view: ViewId;
  onView: (view: ViewId) => void;
  onSheet: (sheet: SheetId) => void;
  telemetryAlert: boolean;
  recording: boolean;
  openIssues: number;
};

type Item = { id: ViewId; label: string; icon: ReactNode; key: string };

const ITEMS: Item[] = [
  { id: 'map', label: 'Mapa', icon: <Cable />, key: '1' },
  { id: 'telemetry', label: 'Telemetria', icon: <Activity />, key: '2' },
  { id: 'sessions', label: 'Sessões', icon: <FlaskConical />, key: '3' },
  { id: 'maintenance', label: 'Manutenção', icon: <Wrench />, key: '4' },
  { id: 'report', label: 'Relatório', icon: <FileText />, key: '5' },
  { id: 'install', label: 'Instalação', icon: <Cpu />, key: '6' },
];

export default function NavRail({ view, onView, onSheet, telemetryAlert, recording, openIssues }: Props) {
  function badge(id: ViewId) {
    if (id === 'telemetry' && telemetryAlert) return <span className="rail__badge rail__badge--warn" aria-label="alerta ativo" />;
    if (id === 'sessions' && recording) return <span className="rail__badge rail__badge--rec" aria-label="gravando" />;
    if (id === 'maintenance' && openIssues > 0) {
      return (
        <span className="rail__count" aria-label={`${openIssues} ocorrências abertas`}>
          {openIssues > 9 ? '9+' : openIssues}
        </span>
      );
    }
    return null;
  }

  return (
    <nav className="rail" aria-label="Áreas do IRONLab">
      <div className="rail__group">
        {ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="rail__item"
            aria-current={view === item.id ? 'page' : undefined}
            title={`${item.label} (${item.key})`}
            onClick={() => onView(item.id)}
          >
            <span className="rail__icon">
              {item.icon}
              {badge(item.id)}
            </span>
            <span className="rail__label">{item.label}</span>
          </button>
        ))}
      </div>
      <div className="rail__group rail__group--bottom">
        <button type="button" className="rail__item" title="Projetos e robôs" onClick={() => onSheet('projects')}>
          <span className="rail__icon">
            <FolderOpen />
          </span>
          <span className="rail__label">Projetos</span>
        </button>
        <button type="button" className="rail__item" title="Ajuda (?)" onClick={() => onSheet('help')}>
          <span className="rail__icon">
            <CircleHelp />
          </span>
          <span className="rail__label">Ajuda</span>
        </button>
        <button type="button" className="rail__item" title="Preferências" onClick={() => onSheet('settings')}>
          <span className="rail__icon">
            <Settings />
          </span>
          <span className="rail__label">Ajustes</span>
        </button>
      </div>
    </nav>
  );
}
