import { formatNumber } from '../../lib/format';
import type { TestSession } from '../../utils/testSessions';

export type ChartMetric = 'rpm' | 'voltage';

type Point = { time: number; value: number };

/**
 * Série temporal de uma sessão. Quando a amostragem para (ou falta dado), a
 * linha é interrompida: ausência nunca é desenhada como zero.
 */
export default function SessionChart({
  session,
  metric,
  motorName,
}: {
  session: TestSession;
  metric: ChartMetric;
  motorName?: string;
}) {
  const width = 860;
  const height = 220;
  const left = 52;
  const right = 16;
  const top = 14;
  const bottom = 30;
  const samples = session.samples;
  const points = samples.map((sample) => {
    if (metric === 'voltage') {
      return { time: sample.time, value: typeof sample.voltage === 'number' && Number.isFinite(sample.voltage) ? sample.voltage : null };
    }
    const motor = sample.motors.find((m) => m.name === motorName);
    return { time: sample.time, value: motor && Number.isFinite(motor.rpm) ? motor.rpm : null };
  });
  const valid = points.filter((p): p is Point => p.value !== null);
  if (!valid.length) return <p className="subtle small">Sem leituras válidas para este gráfico.</p>;

  const first = samples[0].time;
  const last = samples[samples.length - 1].time;
  const duration = Math.max(1000, last - first);
  const minValue = Math.min(...valid.map((p) => p.value));
  const maxValue = Math.max(...valid.map((p) => p.value));
  const spread = Math.max(metric === 'voltage' ? 0.2 : 1, maxValue - minValue);
  const yMin = minValue - spread * 0.12;
  const yMax = maxValue + spread * 0.12;
  const x = (t: number) => left + ((t - first) / duration) * (width - left - right);
  const y = (v: number) => top + ((yMax - v) / (yMax - yMin)) * (height - top - bottom);

  const segments: Point[][] = [];
  let current: Point[] = [];
  const maxGap = 2500;
  for (const p of points) {
    if (p.value === null) {
      if (current.length) segments.push(current);
      current = [];
      continue;
    }
    if (current.length && p.time - current[current.length - 1].time > maxGap) {
      segments.push(current);
      current = [];
    }
    current.push({ time: p.time, value: p.value });
  }
  if (current.length) segments.push(current);

  const ticks = [0, 1, 2, 3, 4];
  const color = metric === 'voltage' ? 'var(--c-warn)' : 'var(--c-accent-text)';
  const label = metric === 'voltage' ? 'Tensão da bateria ao longo da sessão' : `RPM de ${motorName} ao longo da sessão`;

  return (
    <figure className="session-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
        {ticks.map((i) => {
          const value = yMin + ((yMax - yMin) * i) / 4;
          return (
            <g key={`y${i}`}>
              <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} className="session-chart__grid" />
              <text x={left - 8} y={y(value) + 4} textAnchor="end" className="session-chart__label">
                {formatNumber(value, metric === 'voltage' ? 2 : 0)}
              </text>
            </g>
          );
        })}
        {ticks.map((i) => (
          <text key={`x${i}`} x={left + (i / 4) * (width - left - right)} y={height - 8} textAnchor="middle" className="session-chart__label">
            {Math.round((i * duration) / 4000)} s
          </text>
        ))}
        {segments.map((segment, i) =>
          segment.length > 1 ? (
            <polyline
              key={i}
              fill="none"
              stroke={color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={segment.map((p) => `${x(p.time).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}
            />
          ) : (
            <circle key={i} cx={x(segment[0].time)} cy={y(segment[0].value)} r="3" fill={color} />
          )
        )}
      </svg>
      <figcaption className="subtle small">
        {valid.length} leituras válidas de {samples.length} amostras. Lacunas indicam dado ausente ou intervalo acima de 2,5 s.
      </figcaption>
    </figure>
  );
}
