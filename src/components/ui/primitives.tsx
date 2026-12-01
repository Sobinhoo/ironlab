import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
      {error ? <span className="field__error">{error}</span> : hint ? <span className="field__hint">{hint}</span> : null}
    </label>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
}) {
  return (
    <label className="switch">
      <span className="switch__text">
        <span>{label}</span>
        {description && <small>{description}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

export type TabItem<T extends string> = { id: T; label: ReactNode; count?: number };

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const index = items.findIndex((item) => item.id === value);
    const next = items[(index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
    onChange(next.id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  }
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={listRef} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          id={`${baseId}-${item.id}`}
          data-tab={item.id}
          aria-selected={item.id === value}
          tabIndex={item.id === value ? 0 : -1}
          className="tab"
          onClick={() => onChange(item.id)}
        >
          {item.label}
          {item.count ? <span className="tab__count">{item.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  actions,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon && <div className="empty__icon">{icon}</div>}
      <div className="empty__title">{title}</div>
      {children && <div className="empty__text">{children}</div>}
      {actions && <div className="empty__actions">{actions}</div>}
    </div>
  );
}

/** Linha de tendência compacta. Lacunas nunca viram zero. */
export function Sparkline({
  values,
  height = 36,
  tone = 'accent',
  symmetric = false,
  label,
}: {
  values: number[];
  height?: number;
  tone?: 'accent' | 'warn' | 'info';
  symmetric?: boolean;
  label: string;
}) {
  const width = 240;
  if (values.length < 2) {
    return (
      <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={label}>
        <line x1="0" x2={width} y1={height / 2} y2={height / 2} stroke="var(--c-line-strong)" strokeDasharray="3 4" />
      </svg>
    );
  }
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (symmetric) {
    const extent = Math.max(1, Math.abs(min), Math.abs(max));
    min = -extent;
    max = extent;
  } else if (max - min < 1e-6) {
    min -= 1;
    max += 1;
  }
  const pad = 2;
  const x = (i: number) => (i / (values.length - 1)) * width;
  const y = (v: number) => pad + ((max - v) / (max - min)) * (height - pad * 2);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const color = tone === 'warn' ? 'var(--c-warn)' : tone === 'info' ? 'var(--c-info)' : 'var(--c-accent-text)';
  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      height={height}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {symmetric && (
        <line x1="0" x2={width} y1={y(0)} y2={y(0)} stroke="var(--c-line-strong)" strokeDasharray="3 4" />
      )}
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Potência comandada de −1 a 1, desenhada a partir do centro. */
export function PowerBar({ value, label }: { value: number | null | undefined; label: string }) {
  const v = typeof value === 'number' && Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
  const left = v >= 0 ? 50 : 50 + v * 50;
  const width = Math.abs(v) * 50;
  return (
    <div
      className="power-bar"
      role="meter"
      aria-label={label}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Number(v.toFixed(2))}
    >
      <div
        className={`power-bar__fill${v < 0 ? ' power-bar__fill--reverse' : ''}`}
        style={{ left: `${left}%`, width: `${width}%` }}
      />
    </div>
  );
}

export function LevelBar({ value, label }: { value: number | null | undefined; label: string }) {
  const v = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return (
    <div className="level-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={1} aria-valuenow={v}>
      <div className="level-bar__fill" style={{ width: `${v * 100}%` }} />
    </div>
  );
}
