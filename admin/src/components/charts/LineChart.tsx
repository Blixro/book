export interface LineChartDatum {
  label: string;
  value: number;
}

interface LineChartProps {
  data: LineChartDatum[];
  color?: string;
  height?: number;
  valueFormatter?: (v: number) => string;
}

/**
 * A dependency-free responsive line/area chart rendered with plain SVG.
 * Used for revenue trends (daily / weekly / monthly) on the dashboard.
 */
export default function LineChart({
  data,
  color = "#2563eb",
  height = 240,
  valueFormatter = (v) => String(v),
}: LineChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center text-gray-400 text-sm" style={{ height }}>
        No data to display
      </div>
    );
  }

  const width = 600;
  const padding = { top: 20, right: 16, bottom: 28, left: 16 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const max = Math.max(...data.map((d) => d.value), 1);
  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;

  const points = data.map((d, i) => {
    const x = padding.left + i * stepX;
    const y = padding.top + innerH - (d.value / max) * innerH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padding.top + innerH).toFixed(1)}` +
    ` L ${points[0].x.toFixed(1)} ${(padding.top + innerH).toFixed(1)} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none">
      <defs>
        <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#lineFill)" />
      <path d={linePath} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      {points.map((p) => (
        <g key={p.label}>
          <circle cx={p.x} cy={p.y} r={3.5} fill={color}>
            <title>{`${p.label}: ${valueFormatter(p.value)}`}</title>
          </circle>
          <text x={p.x} y={height - 8} textAnchor="middle" className="fill-gray-500" style={{ fontSize: 10 }}>
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
