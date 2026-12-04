/**
 * Cores do mapa por equipe. O técnico escolhe; vale só para o mapa da equipe.
 * O tema troca variáveis de cor dentro do mapa e nada mais: a marca IRONLab,
 * a identidade da IronHide e as cores de estado (verde ao vivo, âmbar atenção,
 * vermelho falha) continuam fixas.
 */
import type { CSSProperties } from 'react';

export type MapTheme = {
  /** Fundo do mapa. */
  background: string;
  /** Pontos da grade. */
  grid: string;
  /** Cabos sem leitura ao vivo. */
  cable: string;
  /** Fundo dos cartões e da barra do mapa. */
  card: string;
  /** Destaque da equipe: seleção, portas ocupadas e botões ativos. */
  accent: string;
};

export const MAP_THEME_KEYS = ['background', 'grid', 'cable', 'card', 'accent'] as const;

export const MAP_THEME_LABEL: Record<keyof MapTheme, string> = {
  background: 'Fundo do mapa',
  grid: 'Pontos da grade',
  cable: 'Cabos',
  card: 'Cartões',
  accent: 'Destaque da equipe',
};

export const DEFAULT_MAP_THEME: MapTheme = {
  background: '#0a0c0e',
  grid: '#20262c',
  cable: '#3b444d',
  card: '#13171a',
  accent: '#16ac6d',
};

export type MapThemePreset = { id: string; name: string; theme: MapTheme };

export const MAP_THEME_PRESETS: MapThemePreset[] = [
  { id: 'ironlab', name: 'IRONLab (padrão)', theme: DEFAULT_MAP_THEME },
  {
    id: 'marinho',
    name: 'Azul-marinho',
    theme: { background: '#07101c', grid: '#16263b', cable: '#34506f', card: '#0e1a2b', accent: '#4a9dff' },
  },
  {
    id: 'oceano',
    name: 'Oceano',
    theme: { background: '#061314', grid: '#122a2c', cable: '#2c5558', card: '#0c1e20', accent: '#2cc6c9' },
  },
  {
    id: 'roxo',
    name: 'Roxo',
    theme: { background: '#0e0a16', grid: '#211a31', cable: '#4a3a66', card: '#161022', accent: '#a47bff' },
  },
  {
    id: 'vinho',
    name: 'Vinho',
    theme: { background: '#12080c', grid: '#311a22', cable: '#5c2f3b', card: '#1c0e13', accent: '#ff6fa0' },
  },
  {
    id: 'amarelo',
    name: 'Amarelo',
    theme: { background: '#100e05', grid: '#29240f', cable: '#5a4f22', card: '#1a170a', accent: '#ffd60a' },
  },
  {
    id: 'grafite',
    name: 'Grafite',
    theme: { background: '#111111', grid: '#262626', cable: '#4d4d4d', card: '#1a1a1a', accent: '#e0e0e0' },
  },
];

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

/** Tema válido (cinco cores #rrggbb) ou null. Tolera dados antigos ou incompletos. */
export function normalizeMapTheme(value: unknown): MapTheme | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const theme = {} as MapTheme;
  for (const key of MAP_THEME_KEYS) {
    if (!isHexColor(record[key])) return null;
    theme[key] = (record[key] as string).toLowerCase();
  }
  return theme;
}

export function sameTheme(a: MapTheme | null, b: MapTheme | null): boolean {
  if (!a || !b) return a === b;
  return MAP_THEME_KEYS.every((key) => a[key].toLowerCase() === b[key].toLowerCase());
}

export function presetFor(theme: MapTheme | null): MapThemePreset | null {
  return MAP_THEME_PRESETS.find((preset) => sameTheme(preset.theme, theme ?? DEFAULT_MAP_THEME)) ?? null;
}

function channels(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Luminância relativa (WCAG 2). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Matiz (0–360) e saturação (0–1) no modelo HSL. */
function hueSaturation(hex: string): { hue: number; saturation: number; lightness: number } {
  const [r, g, b] = channels(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  if (max === min) return { hue: 0, saturation: 0, lightness };
  const d = max - min;
  const saturation = lightness > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hue = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue *= 60;
  return { hue, saturation, lightness };
}

const TEXT = '#e8edf0';
const DANGER = '#f2595e';
const WARN = '#f2a93b';

/**
 * Problemas que deixariam o mapa ilegível ou confundiriam as cores de estado.
 * Vazio = pode salvar.
 */
export function themeProblems(theme: MapTheme): string[] {
  const problems: string[] = [];
  if (contrast(TEXT, theme.background) < 7) problems.push('O fundo do mapa está claro demais: os nomes dos hubs ficariam difíceis de ler.');
  if (contrast(TEXT, theme.card) < 7) problems.push('O fundo dos cartões está claro demais para o texto branco.');
  if (contrast(theme.cable, theme.background) < 1.5) problems.push('Os cabos quase não aparecem sobre esse fundo.');
  if (contrast(theme.grid, theme.background) < 1.15) problems.push('A grade quase não aparece sobre esse fundo.');
  if (contrast(theme.accent, theme.card) < 3) problems.push('O destaque da equipe precisa aparecer bem sobre os cartões.');
  const accent = hueSaturation(theme.accent);
  if (accent.saturation > 0.35) {
    const near = (target: string, range: number) => {
      const other = hueSaturation(target).hue;
      const distance = Math.min(Math.abs(accent.hue - other), 360 - Math.abs(accent.hue - other));
      return distance <= range;
    };
    if (near(DANGER, 16)) problems.push('O destaque ficou parecido com o vermelho de conflitos e falhas. Escolha outra cor.');
    else if (near(WARN, 10)) problems.push('O destaque ficou parecido com o âmbar de alertas. Escolha outra cor.');
  }
  return problems;
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Mistura duas cores (t = 0 → a, t = 1 → b). */
function mix(a: string, b: string, t: number): string {
  const ca = channels(a);
  const cb = channels(b);
  const out = ca.map((c, i) => Math.round(c + (cb[i] - c) * t));
  return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Variáveis de cor aplicadas só dentro do mapa (null = padrão IRONLab). */
export function mapThemeStyle(theme: MapTheme | null): CSSProperties | undefined {
  if (!theme) return undefined;
  const accentText = luminance(theme.accent) < 0.35 ? mix(theme.accent, '#ffffff', 0.35) : theme.accent;
  return {
    '--c-canvas': theme.background,
    '--c-grid-dot': theme.grid,
    '--c-cable': theme.cable,
    '--c-panel': theme.card,
    '--c-raised': mix(theme.card, '#ffffff', 0.05),
    '--c-hover': mix(theme.card, '#ffffff', 0.09),
    '--c-line': mix(theme.card, '#ffffff', 0.1),
    '--c-line-strong': mix(theme.card, '#ffffff', 0.17),
    '--c-accent': theme.accent,
    '--c-accent-hover': mix(theme.accent, '#ffffff', 0.15),
    '--c-accent-text': accentText,
    '--c-accent-soft': rgba(theme.accent, 0.16),
    '--c-accent-line': rgba(theme.accent, 0.45),
    '--c-on-accent': luminance(theme.accent) > 0.3 ? '#0b0d0f' : '#ffffff',
  } as CSSProperties;
}
