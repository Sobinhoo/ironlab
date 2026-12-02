import { describe, expect, it } from 'vitest';
import { buildTermsMigration, formatVigencia } from './build-terms-migration.mjs';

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

describe('data de vigência e revisão jurídica', () => {
  const doc = (body: string) => [{ kind: 'uso', version: '1.0', body }];

  it('preenche a data de vigência no dia da publicação', () => {
    const sql = buildTermsMigration(doc('Vigente a partir de [PREENCHER: data].'), { vigencia: '2027-02-01' });
    expect(sql).toContain('Vigente a partir de 1 de fevereiro de 2027.');
  });

  it('recusa data inválida', () => {
    expect(() => formatVigencia('01/02/2027')).toThrow(/inválida/);
  });

  it('a versão final recusa avisos da revisão jurídica', () => {
    expect(() => buildTermsMigration(doc('texto\n> ⚠ Verificar: prazo'))).toThrow(/revisão jurídica/);
    expect(() => buildTermsMigration(doc('Versão 1.0 · minuta para revisão jurídica'))).toThrow(/revisão jurídica/);
  });
});
