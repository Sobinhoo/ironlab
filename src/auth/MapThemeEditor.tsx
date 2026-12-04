import { useState } from 'react';
import { Check, LoaderCircle, OctagonAlert, RotateCcw } from 'lucide-react';
import {
  DEFAULT_MAP_THEME,
  MAP_THEME_KEYS,
  MAP_THEME_LABEL,
  MAP_THEME_PRESETS,
  mapThemeStyle,
  normalizeMapTheme,
  presetFor,
  sameTheme,
  themeProblems,
  type MapTheme,
} from '../app/mapTheme';
import { useToast } from '../components/ui/feedbackContext';
import type { Team } from './authApi';
import { setMapTheme } from './teamApi';

type Props = {
  token: string;
  team: Team;
  canEdit: boolean;
  onSaved: (team: Team) => void;
};

/** Prévia do mapa com as cores escolhidas (o crédito da IronHide é fixo). */
export function MapThemePreview({ theme, teamName }: { theme: MapTheme; teamName: string }) {
  return (
    <div className="theme-preview" style={mapThemeStyle(theme)} aria-hidden="true">
      <div className="theme-preview__stage">
        <svg className="theme-preview__cables" width="300" height="170" viewBox="0 0 300 170">
          <path d="M140 52 C 162 52, 162 76, 184 76" />
          <path d="M140 118 C 162 118, 162 100, 184 100" />
        </svg>
        <div className="theme-preview__card is-selected" style={{ top: 30, left: 12 }}>
          <strong>Intake</strong>
          <span className="port-chip">M0</span>
        </div>
        <div className="theme-preview__card" style={{ top: 96, left: 12 }}>
          <strong>Braço</strong>
          <span className="port-chip">M1</span>
        </div>
        <div className="theme-preview__hub" style={{ top: 44, left: 184 }}>
          <span>{teamName}</span>
          <i className="is-on" />
          <i className="is-on" />
          <i />
          <i />
        </div>
      </div>
      <span className="theme-preview__credit">
        <strong>IRONLab</strong> · por IronHide
      </span>
    </div>
  );
}

/** "Cores do mapa" na janela Minha equipe. Só o técnico salva; estudantes veem a prévia. */
export default function MapThemeEditor({ token, team, canEdit, onSaved }: Props) {
  const toast = useToast();
  const saved = normalizeMapTheme(team.map_theme);
  const [draft, setDraft] = useState<MapTheme>(saved ?? DEFAULT_MAP_THEME);
  const [saving, setSaving] = useState(false);
  const problems = themeProblems(draft);
  const activePreset = presetFor(draft);
  const target = activePreset?.id === 'ironlab' ? null : draft;
  const changed = !sameTheme(target, saved);

  async function save(theme: MapTheme | null) {
    setSaving(true);
    try {
      const updated = await setMapTheme(token, theme);
      onSaved(updated);
      setDraft(normalizeMapTheme(updated.map_theme) ?? DEFAULT_MAP_THEME);
      toast({
        title: theme ? 'Cores do mapa salvas' : 'Mapa de volta às cores do IRONLab',
        description: 'Valem para toda a equipe. Os colegas veem as novas cores ao abrir o IRONLab de novo.',
        tone: 'success',
      });
    } catch (err) {
      toast({ title: 'Cores não salvas', description: err instanceof Error ? err.message : undefined, tone: 'danger' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="theme-editor" aria-labelledby="theme-editor-title">
      <h3 className="section-title" id="theme-editor-title">
        Cores do mapa{' '}
        <small>
          Valem só para o mapa da sua equipe. A marca IRONLab, a identidade da IronHide e as cores de estado (verde ao vivo,
          âmbar alerta, vermelho falha) não mudam.
        </small>
      </h3>
      <div className="theme-editor__body">
        <MapThemePreview theme={draft} teamName={team.name} />
        {canEdit ? (
          <div className="theme-editor__controls">
            <div className="theme-presets" role="radiogroup" aria-label="Paletas prontas">
              {MAP_THEME_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={activePreset?.id === preset.id}
                  className="theme-preset"
                  disabled={saving}
                  onClick={() => setDraft(preset.theme)}
                >
                  <span className="theme-preset__swatch" aria-hidden="true">
                    <span style={{ background: preset.theme.background }} />
                    <span style={{ background: preset.theme.card }} />
                    <span style={{ background: preset.theme.accent }} />
                  </span>
                  {preset.name}
                  {activePreset?.id === preset.id && <Check className="theme-preset__check" aria-hidden="true" />}
                </button>
              ))}
            </div>
            <div className="theme-fields">
              {MAP_THEME_KEYS.map((key) => (
                <label key={key} className="theme-field">
                  <input
                    type="color"
                    value={draft[key]}
                    disabled={saving}
                    onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value.toLowerCase() }))}
                  />
                  <span>{MAP_THEME_LABEL[key]}</span>
                  <code>{draft[key]}</code>
                </label>
              ))}
            </div>
            {problems.length > 0 && (
              <ul className="advice-list" role="alert">
                {problems.map((problem) => (
                  <li key={problem} className="advice advice--error">
                    <OctagonAlert aria-hidden="true" />
                    <span>{problem}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="theme-editor__actions">
              <button
                type="button"
                className="btn btn--primary"
                disabled={!changed || problems.length > 0 || saving}
                onClick={() => void save(target)}
              >
                {saving ? <LoaderCircle className="spinner" /> : <Check />} Salvar cores
              </button>
              {saved && (
                <button type="button" className="btn btn--ghost" disabled={saving} onClick={() => void save(null)}>
                  <RotateCcw /> Voltar ao padrão IRONLab
                </button>
              )}
              {changed && (
                <button type="button" className="btn btn--ghost" disabled={saving} onClick={() => setDraft(saved ?? DEFAULT_MAP_THEME)}>
                  Descartar
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="muted theme-editor__readonly">
            {saved ? `Paleta da equipe: ${presetFor(saved)?.name ?? 'personalizada'}.` : 'A equipe usa as cores padrão do IRONLab.'} Só o
            técnico altera as cores do mapa.
          </p>
        )}
      </div>
    </section>
  );
}
