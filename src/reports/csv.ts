/** CSV para o Excel em português: BOM, ponto e vírgula e aspas em tudo. */
export function toCSV(header: string[], rows: (string | number | null | undefined)[][]): string {
  const quote = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  return '﻿' + [header, ...rows].map((row) => row.map(quote).join(';')).join('\r\n');
}

/** Nome de arquivo seguro a partir de um texto livre. */
export function fileSlug(text: string, fallback = 'relatorio'): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return slug || fallback;
}
