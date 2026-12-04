import { useCallback, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  CircleAlert,
  CloudOff,
  FlaskConical,
  LogOut,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { initials, useAuth } from '../../auth/AuthContext';
import { ROLE_LABELS } from '../../auth/authApi';
import { STATUS_LABEL, STATUS_TONE, type TelemetrySource } from '../../app/types';
import type { BatteryLevel, Preferences } from '../../app/usePreferences';
import type { SaveState } from '../../app/useProject';
import type { Telemetry } from '../../app/useTelemetry';
import { formatClock, formatNumber } from '../../lib/format';
import { useDismiss } from '../ui/useDismiss';
import type { TeamRobotState } from '../../app/useTeamRobot';
import { TeamSyncBadge } from './TeamSync';

type Props = {
  robotName: string;
  saveState: SaveState;
  team: TeamRobotState;
  onOpenProjects: () => void;
  onOpenPalette: () => void;
  telemetry: Telemetry;
  prefs: Preferences;
  onPrefs: (patch: Partial<Preferences>) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  battery: BatteryLevel;
  connectionOpen: boolean;
  setConnectionOpen: (open: boolean) => void;
};

export default function TopBar(props: Props) {
  const { telemetry, saveState } = props;
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <img src="/branding/ironlab-logo.png" alt="IRONLab" className="topbar__logo" />
      </div>

      <div className="topbar__project">
        <button type="button" className="project-switch" onClick={props.onOpenProjects} title="Projetos e robôs">
          <span className="project-switch__name">{props.robotName || 'Robô sem nome'}</span>
          <ChevronDown aria-hidden="true" />
        </button>
        {props.team.status && saveState.status !== 'error' ? (
          <TeamSyncBadge team={props.team} />
        ) : (
        <span
          className={`save-state save-state--${saveState.status}`}
          title={
            saveState.status === 'error'
              ? saveState.error
              : saveState.at
                ? `Salvo neste dispositivo às ${formatClock(saveState.at)}`
                : 'Salvamento automático neste dispositivo'
          }
        >
          {saveState.status === 'error' ? <CircleAlert aria-hidden="true" /> : <Check aria-hidden="true" />}
          <span>{saveState.status === 'error' ? 'Erro ao salvar' : 'Salvo'}</span>
        </span>
        )}
      </div>

      <button type="button" className="command-trigger" onClick={props.onOpenPalette}>
        <Search aria-hidden="true" />
        <span className="command-trigger__text">Buscar comandos e componentes</span>
        <span className="command-trigger__keys" aria-hidden="true">
          <kbd className="kbd">{isMac ? '⌘' : 'Ctrl'}</kbd>
          <kbd className="kbd">K</kbd>
        </span>
      </button>

      <div className="topbar__status">
        <ConnectionControl {...props} />
        <span
          className={`battery-pill battery-pill--${props.battery}`}
          title="Tensão medida pelo hub. Não é a porcentagem de carga."
        >
          <Zap aria-hidden="true" />
          <span className="tabular">
            {telemetry.status === 'connected' && telemetry.voltage !== null ? `${formatNumber(telemetry.voltage, 2)} V` : '— V'}
          </span>
        </span>
        <AccountMenu />
      </div>
    </header>
  );
}

function ConnectionControl(props: Props) {
  const { telemetry, prefs, connectionOpen, setConnectionOpen } = props;
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setConnectionOpen(false), [setConnectionOpen]);
  useDismiss(ref, connectionOpen, close);
  const tone = STATUS_TONE[telemetry.status];
  const busy = telemetry.status === 'connecting' || telemetry.status === 'reconnecting';
  const httpsBlocked = prefs.source === 'hub' && typeof window !== 'undefined' && window.location.protocol === 'https:';

  return (
    <div className="popover-anchor" ref={ref}>
      <button
        type="button"
        className={`connection-pill connection-pill--${tone}`}
        aria-expanded={connectionOpen}
        aria-haspopup="dialog"
        onClick={() => setConnectionOpen(!connectionOpen)}
      >
        <span className={`dot dot--${tone}${busy ? ' dot--pulse' : ''}`} />
        <span className="connection-pill__label">
          {telemetry.enabled && prefs.source === 'simulator' && telemetry.status === 'connected' ? 'Simulador' : STATUS_LABEL[telemetry.status]}
        </span>
        {telemetry.status === 'connected' && telemetry.latencyMs !== null && (
          <span className="connection-pill__latency tabular">{telemetry.latencyMs} ms</span>
        )}
      </button>
      {connectionOpen && (
        <div className="popover connection-panel" role="dialog" aria-label="Conexão com o robô">
          <div className="connection-panel__head">
            <strong>Conexão com o robô</strong>
            <span className={`pill pill--${tone}`}>{STATUS_LABEL[telemetry.status]}</span>
          </div>
          <div className="segmented segmented--block" role="group" aria-label="Fonte da telemetria">
            {(
              [
                ['hub', 'Control Hub'],
                ['simulator', 'Simulador'],
              ] as [TelemetrySource, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={prefs.source === value}
                disabled={telemetry.enabled}
                onClick={() => props.onPrefs({ source: value })}
              >
                {value === 'simulator' && <FlaskConical />}
                {label}
              </button>
            ))}
          </div>
          {prefs.source === 'hub' ? (
            <div className="connection-panel__fields">
              <label className="field">
                <span className="field__label">Endereço IP</span>
                <input
                  className="input"
                  value={prefs.hubIp}
                  disabled={telemetry.enabled}
                  inputMode="decimal"
                  placeholder="192.168.43.1"
                  onChange={(event) => props.onPrefs({ hubIp: event.target.value })}
                />
              </label>
              <label className="field connection-panel__port">
                <span className="field__label">Porta HTTP</span>
                <input
                  className="input"
                  value={prefs.hubPort}
                  disabled={telemetry.enabled}
                  inputMode="numeric"
                  placeholder="8765"
                  onChange={(event) => props.onPrefs({ hubPort: event.target.value })}
                />
              </label>
            </div>
          ) : (
            <p className="subtle small">
              Gera leituras sintéticas para os motores e servos do mapa, com bateria descarregando e um travamento simulado a
              cada 45 s. Ideal para treinar a equipe sem o robô.
            </p>
          )}
          {httpsBlocked && !telemetry.enabled && (
            <div className="callout callout--warn">
              <CircleAlert />
              <span>
                Esta página usa HTTPS e o navegador bloqueia HTTP para o robô. Use o app desktop ou abra por http://localhost.
              </span>
            </div>
          )}
          {telemetry.message && (
            <p className={`connection-panel__message connection-panel__message--${tone}`} role="status">
              {telemetry.message}
            </p>
          )}
          {telemetry.status === 'connected' && (
            <p className="subtle small">
              {telemetry.motors.length} {telemetry.motors.length === 1 ? 'motor' : 'motores'} e {telemetry.servos.length}{' '}
              {telemetry.servos.length === 1 ? 'servo' : 'servos'} transmitindo. Tempo de resposta HTTP, não intensidade do Wi-Fi.
            </p>
          )}
          {telemetry.enabled ? (
            <button type="button" className="btn btn--block" onClick={props.onDisconnect}>
              Desconectar
            </button>
          ) : (
            <button type="button" className="btn btn--primary btn--block" onClick={props.onConnect}>
              {prefs.source === 'simulator' ? 'Iniciar simulador' : 'Conectar'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div className="popover-anchor" ref={ref}>
      <button
        type="button"
        className="account-button"
        aria-label={`Conta de ${auth.profile.display_name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="avatar">{initials(auth.profile.display_name)}</span>
        {auth.mode === 'offline' && <CloudOff className="account-button__badge" aria-label="Offline" />}
        {auth.mode !== 'offline' && auth.securityNudge && (
          <span className="account-button__dot" title="Ative a verificação em duas etapas" aria-label="Ative a verificação em duas etapas" />
        )}
      </button>
      {open && (
        <div className="popover account-menu" role="menu">
          <div className="account-menu__head">
            <strong>{auth.profile.display_name}</strong>
            <span>{auth.email}</span>
            {auth.team && <span className="subtle">{auth.team.name} · FTC {auth.team.ftc_number}</span>}
            <span className="account-menu__role">
              <span className="pill pill--accent">{ROLE_LABELS[auth.profile.role]}</span>
              {auth.mode === 'offline' && <span className="pill pill--warn">Offline</span>}
              {auth.mode === 'dev' && <span className="pill pill--info">Desenvolvimento</span>}
            </span>
          </div>
          <div className="menu">
            <button type="button" role="menuitem" className="menu__item" onClick={run(() => auth.openAccount())}>
              <User /> Minha conta
            </button>
            {auth.securityNudge && (
              <button
                type="button"
                role="menuitem"
                className="menu__item menu__item--warn"
                onClick={run(() => auth.openAccount('seguranca'))}
              >
                <ShieldAlert /> Ativar verificação em duas etapas
              </button>
            )}
            {auth.team && (
              <button type="button" role="menuitem" className="menu__item" onClick={run(auth.openTeam)}>
                <Users /> Minha equipe
              </button>
            )}
            {auth.isAdminGeral && (
              <button type="button" role="menuitem" className="menu__item" onClick={run(auth.openAdmin)}>
                <ShieldCheck /> Administração
                {auth.pendingRequests > 0 && <span className="pill pill--warn">{auth.pendingRequests}</span>}
              </button>
            )}
            {auth.mode === 'online' && (
              <span className="menu__note">
                <ShieldCheck aria-hidden="true" /> Sessão verificada
              </span>
            )}
            <div className="menu__separator" />
            <button type="button" role="menuitem" className="menu__item menu__item--danger" onClick={run(auth.signOut)}>
              <LogOut /> Sair
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
