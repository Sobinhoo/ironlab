import { describe, expect, it } from 'vitest';
import { buildTermsMigration } from './build-terms-migration.mjs';

const docs = [
  { kind: 'uso', version: '1.0', body: 'abc' },
  { kind: 'privacidade', version: '1.0', body: 'Política' },
  { kind: 'responsabilidade_tecnico', version: '1.0', body: 'Termo' },
];

describe('buildTermsMigration', () => {
  it('gera um insert por termo com o hash SHA-256 do texto exato', () => {
    const sql = buildTermsMigration(docs);
    expect(sql.match(/insert into public\.iron_terms_versions/g)).toHaveLength(3);
    expect(sql).toContain('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sql).toContain('$iron_terms$abc$iron_terms$');
  });

  it('desativa a versão anterior do mesmo tipo antes de inserir', () => {
    expect(buildTermsMigration(docs)).toContain("update public.iron_terms_versions set active = false where kind = 'uso' and active;");
  });

  it('recusa texto que contenha o delimitador', () => {
    expect(() => buildTermsMigration([{ kind: 'uso', version: '1.0', body: 'x $iron_terms$ y' }])).toThrow(/delimitador/);
  });

  it('recusa campos [PREENCHER] fora do modo minuta', () => {
    expect(() => buildTermsMigration([{ kind: 'uso', version: '1.0', body: 'Contato: [PREENCHER: e-mail]' }])).toThrow(/PREENCHER/);
  });

  it('no modo minuta aceita [PREENCHER] e marca a versão', () => {
    const sql = buildTermsMigration([{ kind: 'uso', version: '1.0', body: '[PREENCHER: e-mail]' }], { draft: true });
    expect(sql).toContain("'uso', '1.0-minuta'");
  });

  it('recusa tipo desconhecido', () => {
    expect(() => buildTermsMigration([{ kind: 'outro', version: '1.0', body: 'x' }])).toThrow(/tipo/);
  });
});
