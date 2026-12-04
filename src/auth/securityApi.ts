/** Aparelhos conectados, histórico de acessos e eventos de segurança da própria conta. */
import { rpc } from './authApi';
import type { DeviceApp, DeviceInfo } from './device';

export type Device = {
  id: string;
  label: string;
  app: DeviceApp;
  created_at: string;
  last_seen_at: string;
  /** IP do último uso (só para a própria conta). */
  ip: string | null;
  /** Aparelho desta sessão. */
  current: boolean;
  /** Usado nos últimos 30 dias (conta no limite). */
  active: boolean;
};

export type CheckinResult =
  | { status: 'ok'; device_id: string; limit: number }
  | { status: 'limit'; limit: number; devices: Device[] }
  | { status: 'revoked' };

export type MyDevices = { limit: number; devices: Device[] };

export type AccessEntry = {
  at: string;
  ip: string | null;
  user_agent: string | null;
  device: string | null;
  app: DeviceApp | null;
  current: boolean;
};

export type SecurityEvent = {
  at: string;
  action: string;
  /** Feito pela própria pessoa (ou pelo sistema) e não pela Administração. */
  by_self: boolean;
  details: Record<string, unknown> | null;
};

export type AccessLog = { mfa: boolean; accesses: AccessEntry[]; events: SecurityEvent[] };

/** Registra este aparelho na sessão atual (ou atualiza o "visto por último"). */
export function deviceCheckin(token: string, device: DeviceInfo): Promise<CheckinResult> {
  return rpc<CheckinResult>('iron_device_checkin', token, { p_key: device.key, p_label: device.label, p_app: device.app });
}

export function myDevices(token: string): Promise<MyDevices> {
  return rpc<MyDevices>('iron_my_devices', token);
}

export function revokeMyDevice(token: string, deviceId: string): Promise<void> {
  return rpc<void>('iron_revoke_my_device', token, { p_device: deviceId });
}

/** Desconecta todos os outros aparelhos da conta. Devolve quantos foram desconectados. */
export function revokeMyOtherDevices(token: string): Promise<number> {
  return rpc<number>('iron_revoke_my_other_devices', token);
}

/** Ao sair: libera a vaga deste aparelho. Melhor esforço. */
export async function deviceSignout(token: string): Promise<void> {
  try {
    await rpc<void>('iron_device_signout', token);
  } catch {
    /* sem rede ou sessão já encerrada: a vaga se libera em 30 dias sem uso */
  }
}

export function myAccessLog(token: string): Promise<AccessLog> {
  return rpc<AccessLog>('iron_my_access_log', token);
}
