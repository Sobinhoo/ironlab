import { describe, expect, it } from 'vitest';
import { isDesktopApp, normalizeWebUrl, requestAccessUrl } from './platform';

describe('normalizeWebUrl', () => {
  it('aceita só origens HTTPS e descarta o caminho', () => {
    expect(normalizeWebUrl('https://ironlab-sand.vercel.app')).toBe('https://ironlab-sand.vercel.app');
    expect(normalizeWebUrl(' https://ironlab-sand.vercel.app/qualquer/coisa?x=1 ')).toBe('https://ironlab-sand.vercel.app');
  });

  it('recusa endereços vazios, inválidos ou sem HTTPS', () => {
    expect(normalizeWebUrl(undefined)).toBe('');
    expect(normalizeWebUrl('')).toBe('');
    expect(normalizeWebUrl('ironlab-sand.vercel.app')).toBe('');
    expect(normalizeWebUrl('http://ironlab-sand.vercel.app')).toBe('');
    expect(normalizeWebUrl('javascript:alert(1)')).toBe('');
  });
});

describe('isDesktopApp', () => {
  it('reconhece as origens do Tauri', () => {
    expect(isDesktopApp({ protocol: 'tauri:', hostname: 'localhost' })).toBe(true);
    expect(isDesktopApp({ protocol: 'http:', hostname: 'tauri.localhost' })).toBe(true);
  });

  it('não confunde o site nem o servidor de desenvolvimento com o desktop', () => {
    expect(isDesktopApp({ protocol: 'https:', hostname: 'ironlab-sand.vercel.app' })).toBe(false);
    expect(isDesktopApp({ protocol: 'http:', hostname: 'localhost' })).toBe(false);
  });
});

describe('requestAccessUrl', () => {
  it('aponta para o formulário de adesão do site', () => {
    expect(requestAccessUrl('https://ironlab-sand.vercel.app')).toBe('https://ironlab-sand.vercel.app/?solicitar');
  });

  it('fica vazio quando o site não foi configurado no build', () => {
    expect(requestAccessUrl('')).toBe('');
  });
});
