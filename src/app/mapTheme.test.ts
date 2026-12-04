import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAP_THEME,
  MAP_THEME_PRESETS,
  contrast,
  mapThemeStyle,
  normalizeMapTheme,
  presetFor,
  sameTheme,
  themeProblems,
} from './mapTheme';

describe('cores do mapa da equipe', () => {
  it('todas as paletas prontas passam na verificação de leitura', () => {
    for (const preset of MAP_THEME_PRESETS) expect(themeProblems(preset.theme), preset.name).toEqual([]);
  });

  it('aceita só cinco cores #rrggbb e normaliza para minúsculas', () => {
    expect(normalizeMapTheme({ ...DEFAULT_MAP_THEME, accent: '#16AC6D' })).toEqual(DEFAULT_MAP_THEME);
    expect(normalizeMapTheme({ ...DEFAULT_MAP_THEME, accent: 'verde' })).toBeNull();
    expect(normalizeMapTheme({ background: '#000000' })).toBeNull();
    expect(normalizeMapTheme(null)).toBeNull();
    expect(normalizeMapTheme(['#000000'])).toBeNull();
  });

  it('recusa fundo claro, cabos invisíveis e destaque parecido com as cores de estado', () => {
    expect(themeProblems({ ...DEFAULT_MAP_THEME, background: '#f5f5f5' }).join(' ')).toMatch(/fundo do mapa/);
    expect(themeProblems({ ...DEFAULT_MAP_THEME, card: '#dddddd' }).join(' ')).toMatch(/cartões/);
    expect(themeProblems({ ...DEFAULT_MAP_THEME, cable: '#0b0d0f' }).join(' ')).toMatch(/cabos/);
    expect(themeProblems({ ...DEFAULT_MAP_THEME, accent: '#e53935' }).join(' ')).toMatch(/vermelho/);
    expect(themeProblems({ ...DEFAULT_MAP_THEME, accent: '#f2a93b' }).join(' ')).toMatch(/âmbar/);
    expect(themeProblems({ ...DEFAULT_MAP_THEME, accent: '#1a1f23' }).join(' ')).toMatch(/destaque/);
  });

  it('identifica a paleta pronta e gera variáveis só quando há tema', () => {
    expect(presetFor(null)?.id).toBe('ironlab');
    expect(presetFor(MAP_THEME_PRESETS[1].theme)?.id).toBe(MAP_THEME_PRESETS[1].id);
    expect(presetFor({ ...DEFAULT_MAP_THEME, grid: '#202020' })).toBeNull();
    expect(sameTheme(null, null)).toBe(true);
    expect(mapThemeStyle(null)).toBeUndefined();
    const style = mapThemeStyle(MAP_THEME_PRESETS[1].theme) as Record<string, string>;
    expect(style['--c-canvas']).toBe(MAP_THEME_PRESETS[1].theme.background);
    expect(style['--c-accent']).toBe(MAP_THEME_PRESETS[1].theme.accent);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 0);
  });
});
