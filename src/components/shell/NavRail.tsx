import { Fragment, useCallback, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  Cable,
  CircleHelp,
  Cpu,
  Ellipsis,
  EthernetPort,
  FileText,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  NotebookPen,
  Settings,
  SquareKanban,
  Wrench,
} from 'lucide-react';
import type { SheetId, ViewId } from '../../app/types';
import { VIEW_META, type ViewMeta } from '../../app/views';
import { useDismiss } from '../ui/useDismiss';

type Props = {
  view: ViewId;
  onView: (view: ViewId) => void;
  onSheet: (sheet: SheetId) => void;
  telemetryAlert: boolean;
  recording: boolean;
  openIssues: number;
  /** Conflitos de porta (nome repetido, endereço de hub repetido…). */
  portConflicts: number;
  /** Lembretes atrasados ou para hoje. */
  dueReminders: number;
};

const ICONS: Record<ViewId, ReactNode> = {
  map: <Cable />,
  ports: <EthernetPort />,
  telemetry: <Activity />,
  sessions: <FlaskConical />,
  maintenance: <Wrench />,
  tasks: <SquareKanban />,
  journal: <NotebookPen />,
  learning: <GraduationCap />,
  report: <FileText />,
  install: <Cpu />,
};

const SHEETS: { id: SheetId; label: string; title: string; icon: ReactNode }[] = [
  { id: 'projects', label: 'Projetos', title: 'Projetos e robôs', icon: <FolderOpen /> },
  { id: 'help', label: 'Ajuda', title: 'Ajuda (?)', icon: <CircleHelp /> },
  { id: 'settings', label: 'Ajustes', title: 'Preferências', icon: <Settings /> },
];

export default function NavRail({ view, onView, onSheet, telemetryAlert, recording, openIssues, portConflicts, dueReminders }: Props) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const closeMore = useCallback(() => setMoreOpen(false), []);
  useDismiss(moreRef, moreOpen, closeMore);

  function count(value: number, label: string, tone: 'warn' | 'danger' = 'warn') {
    return (
      <span className={`rail__count${tone === 'danger' ? ' rail__count--danger' : ''}`} aria-label={label}>
        {value > 9 ? '9+' : value}
      </span>
    );
  }

  function badge(id: ViewId) {
    if (id === 'telemetry' && telemetryAlert) return <span className="rail__badge rail__badge--warn" aria-label="alerta ativo" />;
    if (id === 'sessions' && recording) return <span className="rail__badge rail__badge--rec" aria-label="gravando" />;
    if (id === 'maintenance' && openIssues > 0) return count(openIssues, `${openIssues} ocorrências abertas`);
    if (id === 'ports' && portConflicts > 0) {
      return count(portConflicts, `${portConflicts} ${portConflicts === 1 ? 'conflito' : 'conflitos'} de porta`, 'danger');
    }
    if (id === 'ports' && dueReminders > 0) {
      return count(dueReminders, `${dueReminders} ${dueReminders === 1 ? 'lembrete' : 'lembretes'} para hoje ou atrasados`);
    }
    return null;
  }

  const secondary = VIEW_META.filter((meta) => !meta.primaryOnMobile);
  const secondaryActive = secondary.some((meta) => meta.id === view);
  const secondaryAttention = secondary.some((meta) => badge(meta.id) !== null);

  function renderItem(meta: ViewMeta) {
    return (
      <button
        key={meta.id}
        type="button"
        className={`rail__item${meta.primaryOnMobile ? '' : ' rail__item--secondary'}`}
        aria-current={view === meta.id ? 'page' : undefined}
        title={`${meta.label} (${meta.key})`}
        onClick={() => onView(meta.id)}
      >
        <span className="rail__icon">
          {ICONS[meta.id]}
          {badge(meta.id)}
        </span>
        <span className="rail__label">{meta.label}</span>
      </button>
    );
  }

  return (
    <nav className="rail" aria-label="Áreas do IRONLab">
      <div className="rail__group rail__group--views">
        {VIEW_META.map((meta, index) => (
          <Fragment key={meta.id}>
            {index > 0 && VIEW_META[index - 1].group !== meta.group && <span className="rail__sep" aria-hidden="true" />}
            {renderItem(meta)}
          </Fragment>
        ))}
        <div className="rail__more" ref={moreRef}>
          <button
            type="button"
            className="rail__item"
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            aria-current={secondaryActive ? 'page' : undefined}
            onClick={() => setMoreOpen((open) => !open)}
          >
            <span className="rail__icon">
              <Ellipsis />
              {secondaryAttention && <span className="rail__badge rail__badge--warn" aria-label="há avisos em outras áreas" />}
            </span>
            <span className="rail__label">Mais</span>
          </button>
          {moreOpen && (
            <div className="popover rail__menu" role="menu" aria-label="Mais áreas">
              <div className="menu">
                {secondary.map((meta) => (
                  <button
                    key={meta.id}
                    type="button"
                    role="menuitem"
                    className="menu__item"
                    aria-current={view === meta.id ? 'page' : undefined}
                    onClick={() => {
                      setMoreOpen(false);
                      onView(meta.id);
                    }}
                  >
                    {ICONS[meta.id]} {meta.label}
                    {badge(meta.id) && <span className="rail__menu-badge">{badge(meta.id)}</span>}
                  </button>
                ))}
                <div className="menu__separator" />
                {SHEETS.map((sheet) => (
                  <button
                    key={sheet.id}
                    type="button"
                    role="menuitem"
                    className="menu__item"
                    onClick={() => {
                      setMoreOpen(false);
                      onSheet(sheet.id);
                    }}
                  >
                    {sheet.icon} {sheet.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="rail__group rail__group--bottom">
        {SHEETS.map((sheet) => (
          <button key={sheet.id} type="button" className="rail__item" title={sheet.title} onClick={() => onSheet(sheet.id)}>
            <span className="rail__icon">{sheet.icon}</span>
            <span className="rail__label">{sheet.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
