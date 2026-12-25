import type { RatePoint } from '../utils/types';

interface SparklineProps {
  code: string;
  points: RatePoint[];
}

export default function Sparkline({ code, points }: SparklineProps) {
  if (points.length < 2) return null;

  const width = 76;
  const height = 20;
  const pad = 2;

  const values = points.map((p) => p.rate);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const polylinePoints = points
    .map((p, i) => {
      const x = pad + (i / (points.length - 1)) * (width - pad * 2);
      const y = height - pad - ((p.rate - min) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const first = values[0];
  const last = values[values.length - 1];
  const deltaPct = first > 0 ? ((last - first) / first) * 100 : 0;
  const formattedDelta = `${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(2)}%`;

  const strokeColor =
    deltaPct > 0.01
      ? 'stroke-emerald-600 dark:stroke-emerald-400'
      : deltaPct < -0.01
        ? 'stroke-rose-600 dark:stroke-rose-400'
        : 'stroke-gray-400 dark:stroke-gray-500';

  const textColor =
    deltaPct > 0.01
      ? 'text-emerald-600 dark:text-emerald-400'
      : deltaPct < -0.01
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-gray-500 dark:text-gray-400';

  const tooltip = `30d ${code}: min ${min.toFixed(4)} / max ${max.toFixed(4)} (${formattedDelta})`;

  return (
    <div
      className="flex items-center gap-1.5 flex-shrink-0"
      title={tooltip}
      data-testid={`sparkline-${code}`}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`30-day trend for ${code}: ${formattedDelta}`}
        className="overflow-visible"
      >
        <polyline
          fill="none"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
          className={strokeColor}
        />
      </svg>
      <span className={`text-[11px] font-semibold tabular-nums ${textColor}`}>
        {formattedDelta}
      </span>
    </div>
  );
}
