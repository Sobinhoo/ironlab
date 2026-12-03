import type { ReactNode } from 'react';
import { periodLabel, type ReportPeriod } from './period';

/**
 * Folha do relatório. A identidade do IRONLab e da equipe IronHide fica fixa no
 * cabeçalho e no rodapé, qualquer que seja a equipe que gera o relatório.
 */
export function ReportDocument({
  kind,
  title,
  subtitle,
  period,
  generatedAt,
  generatedBy,
  meta,
  children,
}: {
  kind: string;
  title: string;
  subtitle?: string;
  period: ReportPeriod;
  generatedAt: number;
  generatedBy: string;
  meta?: [string, ReactNode][];
  children: ReactNode;
}) {
  const generated = new Date(generatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <article className="report">
      <header className="report__brand">
        <img src="/branding/ironlab-logo.png" alt="IRONLab" className="report__logo" />
        <div className="report__brand-text">
          <span>{kind}</span>
          <small>Um projeto da equipe IronHide · FTC 26956</small>
        </div>
      </header>
      <div className="report__accent" />
      <div className="report__head">
        <h1 className="report__title">{title}</h1>
        {subtitle && <p className="report__subtitle">{subtitle}</p>}
        <dl className="report__meta">
          <div>
            <dt>Período</dt>
            <dd>{periodLabel(period)}</dd>
          </div>
          {meta?.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div>
            <dt>Gerado em</dt>
            <dd>
              {generated} por {generatedBy}
            </dd>
          </div>
        </dl>
      </div>
      <div className="report__body">{children}</div>
      <footer className="report__footer">
        Gerado pelo IRONLab em {generated}. O IRONLab é desenvolvido e mantido pela equipe IronHide (FTC 26956), de
        Fortaleza (CE).
      </footer>
    </article>
  );
}

export function ReportSection({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="report__section">
      <h2>
        {title}
        {note && <small>{note}</small>}
      </h2>
      {children}
    </section>
  );
}

export function ReportStats({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="report__stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dd>{value}</dd>
          <dt>{label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function ReportTable({
  head,
  rows,
  empty = 'Nada no período.',
  numeric = [],
}: {
  head: string[];
  rows: ReactNode[][];
  empty?: string;
  /** Índices das colunas numéricas (alinhadas à direita). */
  numeric?: number[];
}) {
  if (!rows.length) return <p className="report__empty">{empty}</p>;
  return (
    <table className="report__table">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={h} className={numeric.includes(i) ? 'num' : undefined}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r}>
            {row.map((cell, i) => (
              <td key={i} className={numeric.includes(i) ? 'num' : undefined}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
