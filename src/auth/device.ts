/**
 * Identificação do aparelho para o limite de aparelhos por conta.
 *
 * O identificador é aleatório, fica só neste navegador/aplicativo e não serve
 * para entrar na conta: o servidor guarda apenas o hash dele, ligado à sessão
 * do Supabase Auth. Apagar os dados do navegador gera um aparelho novo.
 */
import { isDesktopApp } from '../lib/platform';
import { readString, writeString } from '../lib/storage';

export type DeviceApp = 'web' | 'desktop' | 'pwa';

export type DeviceInfo = { key: string; label: string; app: DeviceApp };

const DEVICE_KEY = 'ironlab.device.v1';
const KEY_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export const DEVICE_APP_LABELS: Record<DeviceApp, string> = {
  web: 'Navegador',
  desktop: 'App para computador',
  pwa: 'App instalado',
};

/** Sem armazenamento local (modo privado), o identificador vale enquanto a página estiver aberta. */
let memoryKey: string | null = null;

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 bytes aleatórios em base64url (43 caracteres). */
export function newDeviceKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

export function isValidDeviceKey(value: string): boolean {
  return KEY_PATTERN.test(value);
}

export function deviceKey(): string {
  const stored = readString(DEVICE_KEY, '');
  if (isValidDeviceKey(stored)) return stored;
  if (memoryKey) return memoryKey;
  const key = newDeviceKey();
  if (!writeString(DEVICE_KEY, key)) memoryKey = key;
  return key;
}

function systemName(ua: string): string {
  if (/Windows/i.test(ua)) return 'Windows';
  if (/iPhone|iPod/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/CrOS/i.test(ua)) return 'Chromebook';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Aparelho';
}

function browserName(ua: string): string {
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Firefox\/|FxiOS/.test(ua)) return 'Firefox';
  if (/CriOS|Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Navegador';
}

/** Nome legível do aparelho, ex.: "Windows · Chrome" ou "App IRONLab · Windows". */
export function deviceLabel(ua: string, app: DeviceApp): string {
  const system = systemName(ua);
  if (app === 'desktop') return `App IRONLab · ${system}`;
  if (app === 'pwa') return `${system} · IRONLab instalado`;
  return `${system} · ${browserName(ua)}`;
}

/** Resumo de um user agent para o histórico de acessos (ex.: "Android · Chrome"). */
export function userAgentSummary(ua: string | null | undefined): string {
  if (!ua) return 'Aparelho desconhecido';
  return `${systemName(ua)} · ${browserName(ua)}`;
}

export function deviceApp(): DeviceApp {
  if (isDesktopApp()) return 'desktop';
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return 'pwa';
  } catch {
    /* navegadores antigos sem matchMedia */
  }
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return 'pwa';
  return 'web';
}

export function currentDevice(): DeviceInfo {
  const app = deviceApp();
  return { key: deviceKey(), label: deviceLabel(navigator.userAgent, app), app };
}
