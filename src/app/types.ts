export type LiveStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'waiting'
  | 'stale'
  | 'error';

export type TelemetrySource = 'hub' | 'simulator';

export type ViewId =
  | 'map'
  | 'ports'
  | 'telemetry'
  | 'sessions'
  | 'maintenance'
  | 'tasks'
  | 'journal'
  | 'learning'
  | 'report'
  | 'install';

export type SheetId = 'projects' | 'settings' | 'help';

export type ComponentType = 'motor' | 'servo';

/** Situação de um atuador do mapa em relação à telemetria recebida. */
export type ActuatorLiveState = 'live' | 'missing' | 'unnamed' | 'duplicate' | 'offline';

export const STATUS_LABEL: Record<LiveStatus, string> = {
  idle: 'Desconectado',
  connecting: 'Conectando',
  connected: 'Conectado',
  reconnecting: 'Reconectando',
  waiting: 'Aguardando OpMode',
  stale: 'Telemetria parada',
  error: 'Erro de conexão',
};

export type StatusTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral';

export const STATUS_TONE: Record<LiveStatus, StatusTone> = {
  idle: 'neutral',
  connecting: 'info',
  connected: 'ok',
  reconnecting: 'warn',
  waiting: 'info',
  stale: 'warn',
  error: 'danger',
};
