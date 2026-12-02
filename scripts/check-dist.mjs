#!/usr/bin/env node
/**
 * Confere o build antes de distribuir (web e desktop). Falha se encontrar:
 * - chave secreta do Supabase (JWT com role service_role ou chave sb_secret_);
 * - mapas de código-fonte (.map), que entregariam o código original;
 * - o atalho de login do modo de desenvolvimento.
 *
 *   node scripts/check-dist.mjs [pasta]   (padrão: dist)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const JWT = /eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/g;

function decodePayload(segment) {
  try {
    return JSON.parse(Buffer.from(segment.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

/** @param {string} name @param {string} text @returns {string[]} */
export function problemsIn(name, text) {
  const problems = [];
  if (name.endsWith('.map')) problems.push(`${name}: mapa de código-fonte no build`);
  if (/sourceMappingURL=/.test(text)) problems.push(`${name}: referência a mapa de código-fonte`);
  if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(text)) problems.push(`${name}: chave secreta do Supabase (sb_secret_)`);
  for (const match of text.matchAll(JWT)) {
    const payload = decodePayload(match[1]);
    if (payload && payload.role !== 'anon') problems.push(`${name}: JWT com papel "${payload.role}" (só a chave anon pode ir no app)`);
  }
  if (text.includes('Desenvolvimento local') && text.includes('dev-local')) {
    problems.push(`${name}: atalho de login do modo de desenvolvimento`);
  }
  return problems;
}

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? 'dist';
  const files = walk(dir).filter((file) => /\.(js|mjs|html|css|map|json|txt)$/.test(file));
  const problems = files.flatMap((file) => problemsIn(file, readFileSync(file, 'utf8')));
  if (problems.length) {
    console.error('Build recusado:\n- ' + problems.join('\n- '));
    process.exit(1);
  }
  console.log(`Build conferido: ${files.length} arquivos, nenhum segredo, mapa de código ou atalho de desenvolvimento.`);
}
