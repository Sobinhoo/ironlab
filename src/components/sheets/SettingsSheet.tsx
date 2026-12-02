import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_DIAGNOSTICS, type Preferences, type Theme } from '../../app/usePreferences';
import { isLocalIPv4, isValidIPv4, isValidPort } from '../../services/hubTelemetry';
import Dialog from '../ui/Dialog';
import { Field, Switch } from '../ui/primitives';

type Props = {
  prefs: Preferences;
  onPrefs: (patch: Partial<Preferences>) => void;
  connected: boolean;
  focus?: 'diagnostics' | null;
  onClose: () => void;
};

function parseDecimal(value: string): number {
  return Number(value.replace(',', '.'));
}

export default function SettingsSheet({ prefs, onPrefs, connected, focus, onClose }: Props) {
  const [battery, setBattery] = useState({ warning: String(prefs.batteryWarning), critical: String(prefs.batteryCritical) });
  const [rules, setRules] = useState({
    minPower: String(prefs.diagnostics.minPower),
    maxRpm: String(prefs.diagnostics.maxRpm),
    seconds: String(prefs.diagnostics.durationMs / 1000),
  });

  const warning = parseDecimal(battery.warning);
  const critical = parseDecimal(battery.critical);
  const batteryError =
    !Number.isFinite(warning) || !Number.isFinite(critical)
      ? 'Use números, como 12,5.'
      : critical >= warning
        ? 'O limite crítico precisa ser menor que o de aviso.'
        : warning > 16 || critical < 8
          ? 'Use valores entre 8 V e 16 V.'
          : '';

  const minPower = parseDecimal(rules.minPower);
  const maxRpm = parseDecimal(rules.maxRpm);
  const seconds = parseDecimal(rules.seconds);
  const rulesError =
    !(minPower > 0 && minPower <= 1)
      ? 'A potência mínima vai de 0,05 a 1.'
      : !(maxRpm >= 0)
        ? 'O RPM máximo não pode ser negativo.'
        : !(seconds >= 0.5 && seconds <= 30)
          ? 'A duração vai de 0,5 s a 30 s.'
          : '';

  return (
    <Dialog title="Preferências" description="Salvas neste dispositivo." variant="sheet" onClose={onClose}>
      <div className="sheet-stack">
        <section className="sheet-section">
          <h3 className="section-title">Mapa</h3>
          <Switch label="Mostrar grade" checked={prefs.gridVisible} onChange={(value) => onPrefs({ gridVisible: value })} />
          <Switch
            label="Grade magnética"
            description="Encaixa os componentes a cada 20 px ao arrastar."
            checked={prefs.snapToGrid}
            onChange={(value) => onPrefs({ snapToGrid: value })}
          />
          <Switch label="Minimapa" checked={prefs.minimap} onChange={(value) => onPrefs({ minimap: value })} />
        </section>

        <section className="sheet-section">
          <h3 className="section-title">Aparência</h3>
          <div className="segmented segmented--block" role="group" aria-label="Tema">
            {(
              [
                ['dark', 'Grafite (padrão)'],
                ['contrast', 'Alto contraste'],
              ] as [Theme, string][]
            ).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={prefs.theme === value} onClick={() => onPrefs({ theme: value })}>
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="sheet-section">
          <h3 className="section-title">
            Comunicação com o Control Hub {connected && <small>Desconecte para alterar.</small>}
          </h3>
          <div className="form-row">
            <Field label="Endereço IP" error={prefs.hubIp && !isValidIPv4(prefs.hubIp) ? 'IPv4 inválido.' : prefs.hubIp && !isLocalIPv4(prefs.hubIp) ? 'Use um endereço da rede local (ex.: 192.168.43.1).' : undefined}>
              <input
                className="input"
                value={prefs.hubIp}
                disabled={connected}
                inputMode="decimal"
                onChange={(event) => onPrefs({ hubIp: event.target.value })}
              />
            </Field>
            <Field label="Porta HTTP" error={prefs.hubPort && !isValidPort(prefs.hubPort) ? 'Porta inválida.' : undefined}>
              <input
                className="input"
                value={prefs.hubPort}
                disabled={connected}
                inputMode="numeric"
                onChange={(event) => onPrefs({ hubPort: event.target.value })}
              />
            </Field>
          </div>
          <p className="field__hint">
            O Control Hub cria a rede Wi-Fi do robô e responde em 192.168.43.1. A porta é a do OpMode de telemetria.
          </p>
        </section>

        <section className="sheet-section">
          <h3 className="section-title">Alertas de bateria</h3>
          <div className="form-row">
            <Field label="Aviso abaixo de (V)">
              <input className="input" inputMode="decimal" value={battery.warning} onChange={(event) => setBattery((b) => ({ ...b, warning: event.target.value }))} />
            </Field>
            <Field label="Crítico abaixo de (V)">
              <input className="input" inputMode="decimal" value={battery.critical} onChange={(event) => setBattery((b) => ({ ...b, critical: event.target.value }))} />
            </Field>
          </div>
          {batteryError && <span className="field__error">{batteryError}</span>}
          <div className="button-row">
            <button
              type="button"
              className="btn btn--sm"
              disabled={Boolean(batteryError) || (warning === prefs.batteryWarning && critical === prefs.batteryCritical)}
              onClick={() => onPrefs({ batteryWarning: warning, batteryCritical: critical })}
            >
              Aplicar limites
            </button>
          </div>
          <p className="field__hint">Tensão instantânea não equivale a estado de carga. Use os limites como referência operacional.</p>
        </section>

        <section className={`sheet-section${focus === 'diagnostics' ? ' sheet-section--focus' : ''}`}>
          <h3 className="section-title">Regras de diagnóstico</h3>
          <p className="field__hint">
            Um motor é sinalizado quando recebe potência alta mas quase não gira por um tempo: sinal de travamento, transmissão
            solta ou encoder desconectado.
          </p>
          <div className="form-row">
            <Field label="Potência mínima (0 a 1)">
              <input className="input" inputMode="decimal" value={rules.minPower} onChange={(event) => setRules((r) => ({ ...r, minPower: event.target.value }))} />
            </Field>
            <Field label="RPM máximo">
              <input className="input" inputMode="decimal" value={rules.maxRpm} onChange={(event) => setRules((r) => ({ ...r, maxRpm: event.target.value }))} />
            </Field>
            <Field label="Duração (s)">
              <input className="input" inputMode="decimal" value={rules.seconds} onChange={(event) => setRules((r) => ({ ...r, seconds: event.target.value }))} />
            </Field>
          </div>
          {rulesError && <span className="field__error">{rulesError}</span>}
          <div className="button-row">
            <button
              type="button"
              className="btn btn--sm"
              disabled={Boolean(rulesError)}
              onClick={() => onPrefs({ diagnostics: { minPower, maxRpm, durationMs: Math.round(seconds * 1000) } })}
            >
              Aplicar regras
            </button>
            <button
              type="button"
              className="btn btn--sm btn--ghost"
              onClick={() => {
                setRules({
                  minPower: String(DEFAULT_DIAGNOSTICS.minPower),
                  maxRpm: String(DEFAULT_DIAGNOSTICS.maxRpm),
                  seconds: String(DEFAULT_DIAGNOSTICS.durationMs / 1000),
                });
                onPrefs({ diagnostics: DEFAULT_DIAGNOSTICS });
              }}
            >
              <RotateCcw /> Restaurar padrão
            </button>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
