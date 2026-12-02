#!/usr/bin/env node
/**
 * Gera a migração que publica os termos de docs/termos/ em iron_terms_versions.
 *
 *   npm run terms:build                          → versão final, vigente a partir de hoje
 *   npm run terms:build -- --vigencia=2027-02-01 → versão final com outra data de vigência
 *   npm run terms:build -- --draft               → minuta: aceita pendências e publica "1.0-minuta"
 *
 * A data de vigência ([PREENCHER: data]) é preenchida aqui, no dia da publicação.
 * A versão final recusa qualquer outro [PREENCHER], avisos "⚠ Verificar" e a
 * marca "minuta para revisão jurídica" (remova-os depois da revisão do advogado).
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

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "2026-12-02" → "2 de dezembro de 2026" */
export function formatVigencia(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  const month = match ? Number(match[2]) : 0;
  const day = match ? Number(match[3]) : 0;
  if (!match || month < 1 || month > 12 || day < 1 || day > 31) throw new Error(`Data de vigência inválida: ${iso} (use AAAA-MM-DD).`);
  return `${day} de ${MONTHS[month - 1]} de ${match[1]}`;
}

/** @param {{kind: string, version: string, body: string}[]} docs @param {{draft?: boolean, vigencia?: string}} [options] */
export function buildTermsMigration(docs, options = {}) {
  if (options.vigencia) {
    const date = formatVigencia(options.vigencia);
    docs = docs.map((doc) => ({ ...doc, body: doc.body.replaceAll('[PREENCHER: data]', date) }));
  }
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
    if (!options.draft && (doc.body.includes('⚠ Verificar') || doc.body.includes('minuta para revisão jurídica'))) {
      throw new Error(`O texto de ${doc.kind} ainda tem avisos da revisão jurídica ("⚠ Verificar" ou "minuta"). Remova-os depois da revisão ou use --draft.`);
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
  const vigenciaArg = process.argv.find((arg) => arg.startsWith('--vigencia='))?.slice('--vigencia='.length);
  const vigencia = draft ? vigenciaArg : vigenciaArg ?? new Date().toISOString().slice(0, 10);
  const docs = TERMS_SOURCES.map((s) => ({ kind: s.kind, version: s.version, body: readFileSync(s.path, 'utf8') }));
  writeFileSync(MIGRATION_PATH, buildTermsMigration(docs, { draft, vigencia }));
  console.log(`Migração escrita em ${MIGRATION_PATH}${draft ? ' (minuta)' : ''}.`);
}
