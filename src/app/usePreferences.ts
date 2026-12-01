import { useCallback, useEffect, useState } from 'react';
import { readBoolean, readJSON, readNumber, readString, writeJSON, writeString } from '../lib/storage';
import type { DiagnosticSettings } from '../utils/motorDiagnostics';
import type { TelemetrySource } from './types';

export type Theme = 'dark' | 'contrast';

export type Preferences = {
  hubIp: string;
  hubPort: string;
  source: TelemetrySource;
  snapToGrid: boolean;
  gridVisible: boolean;
  minimap: boolean;
  theme: Theme;
  batteryWarning: number;
  batteryCritical: number;
  diagnostics: DiagnosticSettings;
};

/** Chaves antigas preservadas para não perder configurações existentes. */
const KEYS = {
  hubIp: 'ftc-electrical-lab-ip',
  hubPort: 'ftc-electrical-lab-http-port',
  source: 'ironlab-telemetry-source',
  snapToGrid: 'ironlab-snap',
  gridVisible: 'ironlab-grid',
  minimap: 'ironlab-minimap',
  theme: 'ironlab-theme',
  batteryWarning: 'ironlab-warning',
  batteryCritical: 'ironlab-critical',
  diagnostics: 'ironlab-diagnostics-v1',
} as const;

export const DEFAULT_DIAGNOSTICS: DiagnosticSettings = { minPower: 0.5, maxRpm: 5, durationMs: 3000 };

function sanitizeDiagnostics(value: unknown): DiagnosticSettings {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<DiagnosticSettings>;
  const minPower = Number(v.minPower);
  const maxRpm = Number(v.maxRpm);
  const durationMs = Number(v.durationMs);
  return {
    minPower: Number.isFinite(minPower) && minPower > 0 && minPower <= 1 ? minPower : DEFAULT_DIAGNOSTICS.minPower,
    maxRpm: Number.isFinite(maxRpm) && maxRpm >= 0 ? maxRpm : DEFAULT_DIAGNOSTICS.maxRpm,
    durationMs: Number.isFinite(durationMs) && durationMs >= 500 ? durationMs : DEFAULT_DIAGNOSTICS.durationMs,
  };
}

export function loadPreferences(): Preferences {
  const theme = readString(KEYS.theme, 'dark');
  const source = readString(KEYS.source, 'hub');
  return {
    hubIp: readString(KEYS.hubIp, '192.168.43.1'),
    hubPort: readString(KEYS.hubPort, '8765'),
    source: source === 'simulator' ? 'simulator' : 'hub',
    snapToGrid: readBoolean(KEYS.snapToGrid, false),
    gridVisible: readBoolean(KEYS.gridVisible, true),
    minimap: readBoolean(KEYS.minimap, false),
    theme: theme === 'contrast' ? 'contrast' : 'dark',
    batteryWarning: readNumber(KEYS.batteryWarning, 12.5),
    batteryCritical: readNumber(KEYS.batteryCritical, 11.5),
    diagnostics: sanitizeDiagnostics(readJSON<unknown>(KEYS.diagnostics, DEFAULT_DIAGNOSTICS)),
  };
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', theme === 'contrast' ? '#000000' : '#0e1113');
}

function persist(prefs: Preferences): void {
  writeString(KEYS.hubIp, prefs.hubIp);
  writeString(KEYS.hubPort, prefs.hubPort);
  writeString(KEYS.source, prefs.source);
  writeString(KEYS.snapToGrid, String(prefs.snapToGrid));
  writeString(KEYS.gridVisible, String(prefs.gridVisible));
  writeString(KEYS.minimap, String(prefs.minimap));
  writeString(KEYS.theme, prefs.theme);
  writeString(KEYS.batteryWarning, String(prefs.batteryWarning));
  writeString(KEYS.batteryCritical, String(prefs.batteryCritical));
  writeJSON(KEYS.diagnostics, prefs.diagnostics);
}

export function usePreferences() {
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences);

  useEffect(() => {
    persist(prefs);
  }, [prefs]);

  useEffect(() => {
    applyTheme(prefs.theme);
  }, [prefs.theme]);

  const update = useCallback((patch: Partial<Preferences>) => {
    setPrefs((current) => ({ ...current, ...patch }));
  }, []);

  return [prefs, update] as const;
}

export type BatteryLevel = 'unknown' | 'good' | 'warning' | 'critical';

export function batteryLevel(
  voltage: number | null,
  warning: number,
  critical: number
): BatteryLevel {
  if (voltage === null) return 'unknown';
  if (voltage < critical) return 'critical';
  if (voltage < warning) return 'warning';
  return 'good';
}
