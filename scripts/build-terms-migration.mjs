#!/usr/bin/env node
/**
 * Gera a migração que publica os termos de docs/termos/ em iron_terms_versions.
 *
 *   npm run terms:build            → exige textos finais (sem [PREENCHER])
 *   npm run terms:build -- --draft → minuta: aceita [PREENCHER] e publica "1.0-minuta"
 *
 * O hash SHA-256 é calculado sobre o texto UTF-8 exato; o banco confere o mesmo
 * hash (teste pgTAP terms_v1_hash_matches).
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DELIMITER = '$iron_terms$';
const KINDS = new Set(['uso', 'privacidade', 'responsabilidade_tecnico']);

export const TERMS_SOURCES = [
  { kind: 'uso', version: '1.0', path: 'docs/termos/termos-de-uso.md' },
  { kind: 'privacidade', version: '1.0', path: 'docs/termos/politica-de-privacidade.md' },
  { kind: 'responsabilidade_tecnico', version: '1.0', path: 'docs/termos/termo-de-responsabilidade-do-tecnico.md' },
];

export const MIGRATION_PATH = 'supabase/migrations/20261203000600_iron_terms_v1.sql';

/** @param {{kind: string, version: string, body: string}[]} docs @param {{draft?: boolean}} [options] */
export function buildTermsMigration(docs, options = {}) {
  const lines = [
    '-- Gerado por scripts/build-terms-migration.mjs a partir de docs/termos/. Não edite à mão.',
    options.draft ? '-- MINUTA: contém campos [PREENCHER]. Gere de novo sem --draft antes da produção.' : '-- Versão final.',
    'begin;',
  ];
  for (const doc of docs) {
    if (!KINDS.has(doc.kind)) throw new Error(`Termo de tipo desconhecido: ${doc.kind}`);
    if (doc.body.includes(DELIMITER)) throw new Error(`O texto de ${doc.kind} contém o delimitador ${DELIMITER}.`);
    if (!options.draft && doc.body.includes('[PREENCHER')) {
      throw new Error(`O texto de ${doc.kind} ainda tem campos [PREENCHER]. Complete-os ou use --draft.`);
    }
    const version = options.draft ? `${doc.version}-minuta` : doc.version;
    const sha = createHash('sha256').update(doc.body, 'utf8').digest('hex');
    lines.push(
      `update public.iron_terms_versions set active = false where kind = '${doc.kind}' and active;`,
      `insert into public.iron_terms_versions (kind, version, body_md, sha256, active)`,
      `values ('${doc.kind}', '${version}', ${DELIMITER}${doc.body}${DELIMITER}, '${sha}', true);`,
    );
  }
  lines.push('commit;', '');
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const draft = process.argv.includes('--draft');
  const docs = TERMS_SOURCES.map((s) => ({ kind: s.kind, version: s.version, body: readFileSync(s.path, 'utf8') }));
  writeFileSync(MIGRATION_PATH, buildTermsMigration(docs, { draft }));
  console.log(`Migração escrita em ${MIGRATION_PATH}${draft ? ' (minuta)' : ''}.`);
}
