/** Formatação pt-BR compartilhada. Ausência de dado é sempre "—", nunca zero. */

const numberFormats = new Map<number, Intl.NumberFormat>();

function numberFormat(digits: number): Intl.NumberFormat {
  let format = numberFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    numberFormats.set(digits, format);
  }
  return format;
}

export const EMPTY = '—';

export function formatNumber(
  value: number | null | undefined,
  digits = 0
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY;
  }
  return numberFormat(digits).format(value);
}

export function formatDateTime(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return EMPTY;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return EMPTY;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return date.toLocaleDateString('pt-BR');
}

export function formatClock(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return EMPTY;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** 74_000 → "1 min 14 s" */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return EMPTY;
  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours} h ${minutes} min`;
  if (minutes > 0) return `${minutes} min ${seconds} s`;
  return `${seconds} s`;
}

/** 74_000 → "01:14" (cronômetro) */
export function formatTimer(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatAge(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return EMPTY;
  if (ms < 1000) return `${formatNumber(ms / 1000, 1)} s`;
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`;
  return formatDuration(ms);
}

/** "agora", "há 5 min", "há 3 h", "ontem às 14:05" ou a data (para "último uso"). */
export function formatRelative(value: string | number | null | undefined, now = Date.now()): string {
  if (value === null || value === undefined) return EMPTY;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return EMPTY;
  const diff = Math.max(0, now - time);
  if (diff < 60_000) return 'agora';
  if (diff < 3_600_000) return `há ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000 && new Date(time).getDate() === new Date(now).getDate()) {
    return `há ${Math.floor(diff / 3_600_000)} h`;
  }
  const clock = new Date(time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (new Date(time).toDateString() === yesterday.toDateString()) return `ontem às ${clock}`;
  return formatDate(time);
}

export function pluralize(
  count: number,
  singular: string,
  plural: string
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

const MODEL_NAMES: Record<string, string> = {
  RevRoboticsCoreHexMotor: 'REV Core Hex',
  RevRobotics40HDHexMotor: 'REV HD Hex 40:1',
  RevRobotics20HDHexMotor: 'REV HD Hex 20:1',
  RevRoboticsUltraplanetaryHDHexMotor: 'REV HD Hex + UltraPlanetary',
  goBILDA5201SeriesMotor: 'goBILDA 5201',
  goBILDA5202SeriesMotor: 'goBILDA 5202/3/4',
  NeveRest20Gearmotor: 'AndyMark NeveRest 20',
  NeveRest40Gearmotor: 'AndyMark NeveRest 40',
  NeveRest60Gearmotor: 'AndyMark NeveRest 60',
  'NeveRest3.7v1Gearmotor': 'AndyMark NeveRest 3.7',
  TetrixMotor: 'TETRIX TorqueNADO',
  Matrix12vMotor: 'MATRIX 12V',
  Motor: 'Motor genérico',
  Servo: 'Servo',
  ContinuousRotationServo: 'Servo de rotação contínua',
};

/** Modelos oferecidos no cadastro manual (valores iguais aos da configuração FTC). */
export const MODEL_OPTIONS: Record<'motor' | 'servo', string[]> = {
  motor: [
    'goBILDA5202SeriesMotor',
    'goBILDA5201SeriesMotor',
    'RevRobotics20HDHexMotor',
    'RevRobotics40HDHexMotor',
    'RevRoboticsUltraplanetaryHDHexMotor',
    'RevRoboticsCoreHexMotor',
    'NeveRest40Gearmotor',
    'TetrixMotor',
    'Motor',
  ],
  servo: ['Servo', 'ContinuousRotationServo'],
};

/** Nome legível do modelo informado na configuração FTC. */
export function formatModel(model: string | undefined, kind: 'motor' | 'servo'): string {
  if (!model) return kind === 'motor' ? 'Modelo não informado' : 'Servo';
  return MODEL_NAMES[model] ?? model;
}

/** Remove acentos e caixa para buscas. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
