import { describe, expect, it } from 'vitest';
import { deviceLabel, isValidDeviceKey, newDeviceKey, userAgentSummary } from './device';

const UA = {
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  windowsEdge:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidSamsung:
    'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  linuxFirefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

describe('identificador do aparelho', () => {
  it('gera 43 caracteres base64url aceitos pelo servidor', () => {
    const key = newDeviceKey();
    expect(key).toHaveLength(43);
    expect(isValidDeviceKey(key)).toBe(true);
    expect(newDeviceKey()).not.toBe(key);
  });

  it('recusa valores fora do formato', () => {
    expect(isValidDeviceKey('curta')).toBe(false);
    expect(isValidDeviceKey('a'.repeat(31))).toBe(false);
    expect(isValidDeviceKey(`${'a'.repeat(40)}/+=`)).toBe(false);
    expect(isValidDeviceKey('a'.repeat(129))).toBe(false);
  });
});

describe('nome do aparelho', () => {
  it('combina sistema e navegador', () => {
    expect(deviceLabel(UA.windowsChrome, 'web')).toBe('Windows · Chrome');
    expect(deviceLabel(UA.windowsEdge, 'web')).toBe('Windows · Edge');
    expect(deviceLabel(UA.androidChrome, 'web')).toBe('Android · Chrome');
    expect(deviceLabel(UA.androidSamsung, 'web')).toBe('Android · Samsung Internet');
    expect(deviceLabel(UA.iphoneSafari, 'web')).toBe('iPhone · Safari');
    expect(deviceLabel(UA.iphoneChrome, 'web')).toBe('iPhone · Chrome');
    expect(deviceLabel(UA.macSafari, 'web')).toBe('Mac · Safari');
    expect(deviceLabel(UA.linuxFirefox, 'web')).toBe('Linux · Firefox');
  });

  it('identifica o app instalado e o app para computador', () => {
    expect(deviceLabel(UA.windowsEdge, 'desktop')).toBe('App IRONLab · Windows');
    expect(deviceLabel(UA.androidChrome, 'pwa')).toBe('Android · IRONLab instalado');
  });

  it('resume o user agent do histórico', () => {
    expect(userAgentSummary(UA.iphoneSafari)).toBe('iPhone · Safari');
    expect(userAgentSummary(null)).toBe('Aparelho desconhecido');
    expect(userAgentSummary('curl/8.0')).toBe('Aparelho · Navegador');
  });
});
