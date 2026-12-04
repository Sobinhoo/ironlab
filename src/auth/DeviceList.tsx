import type { ReactNode } from 'react';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { formatDate, formatRelative } from '../lib/format';
import { DEVICE_APP_LABELS, type DeviceApp } from './device';

export type DeviceRowData = {
  id: string;
  label: string;
  app: DeviceApp;
  created_at: string;
  last_seen_at: string;
  active: boolean;
  current?: boolean;
  /** IP completo (só na própria conta). */
  ip?: string | null;
  /** Rede aproximada, com o fim do IP mascarado (visão da Administração). */
  network?: string | null;
};

function DeviceIcon({ label }: { label: string }) {
  if (/iPad/i.test(label)) return <Tablet />;
  if (/iPhone|Android/i.test(label)) return <Smartphone />;
  return <Monitor />;
}

/** Lista de aparelhos conectados a uma conta, com uma ação opcional por linha. */
export function DeviceList({
  devices,
  action,
  empty = 'Nenhum aparelho conectado.',
}: {
  devices: DeviceRowData[];
  action?: (device: DeviceRowData) => ReactNode;
  empty?: string;
}) {
  return (
    <ul className="device-list">
      {devices.map((device) => {
        const address = device.ip ? `IP ${device.ip}` : device.network ? `rede ${device.network}` : '';
        return (
          <li key={device.id} className={`device${device.active ? '' : ' device--idle'}`}>
            <span className="device__icon" aria-hidden="true">
              <DeviceIcon label={device.label} />
            </span>
            <div className="device__who">
              <strong>
                {device.label}
                {device.current && <span className="pill pill--accent">Este aparelho</span>}
              </strong>
              <small>
                {DEVICE_APP_LABELS[device.app] ?? 'Aparelho'} · último uso {formatRelative(device.last_seen_at)}
                {address && ` · ${address}`}
              </small>
              <small>
                Conectado desde {formatDate(device.created_at)}
                {!device.active && ' · sem uso há mais de 30 dias (não conta no limite)'}
              </small>
            </div>
            {action && <div className="device__action">{action(device)}</div>}
          </li>
        );
      })}
      {!devices.length && <li className="device device--empty">{empty}</li>}
    </ul>
  );
}
