import { CircleAlert, HardDrive } from 'lucide-react';
import type { SaveState } from '../../app/useProject';
import type { LiveStatus } from '../../app/types';
import { APP_VERSION } from '../../lib/ids';
import { formatAge, formatClock, formatTimer, pluralize } from '../../lib/format';

type Props = {
  saveState: SaveState;
  ftcConfigurationName: string | null;
  hubs: number;
  motors: number;
  servos: number;
  openIssues: number;
  status: LiveStatus;
  updatedAt: number | null;
  recordingSince: number | null;
  now: number;
  onOpenMaintenance: () => void;
  onOpenSessions: () => void;
};

export default function StatusBar(props: Props) {
  const { saveState } = props;
  return (
    <footer className="statusbar">
      <span className={`statusbar__item${saveState.status === 'error' ? ' text-danger' : ''}`} title={saveState.error || undefined}>
        {saveState.status === 'error' ? <CircleAlert aria-hidden="true" /> : <HardDrive aria-hidden="true" />}
        {saveState.status === 'error'
          ? 'Erro ao salvar neste dispositivo'
          : saveState.at
            ? `Salvo neste dispositivo às ${formatClock(saveState.at)}`
            : 'Salvamento automático neste dispositivo'}
      </span>
      {props.ftcConfigurationName && <span className="statusbar__item statusbar__optional">Configuração FTC {props.ftcConfigurationName}</span>}
      <span className="statusbar__item statusbar__optional">
        {pluralize(props.hubs, 'hub', 'hubs')}, {pluralize(props.motors, 'motor', 'motores')}, {pluralize(props.servos, 'servo', 'servos')}
      </span>
      {props.openIssues > 0 && (
        <button type="button" className="statusbar__item statusbar__link text-warn" onClick={props.onOpenMaintenance}>
          {pluralize(props.openIssues, 'ocorrência aberta', 'ocorrências abertas')}
        </button>
      )}
      <span className="statusbar__spacer" />
      {props.recordingSince !== null && (
        <button type="button" className="statusbar__item statusbar__link" onClick={props.onOpenSessions}>
          <span className="dot dot--danger dot--pulse" /> Gravando {formatTimer(props.now - props.recordingSince)}
        </button>
      )}
      {props.status === 'connected' && props.updatedAt !== null && (
        <span className="statusbar__item tabular statusbar__optional">Leitura há {formatAge(Math.max(0, props.now - props.updatedAt))}</span>
      )}
      <span className="statusbar__item subtle">v{APP_VERSION}</span>
    </footer>
  );
}
