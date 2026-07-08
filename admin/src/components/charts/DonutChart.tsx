export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  data: DonutSlice[];
  size?: number;
  thickness?: number;
}

/**
 * A dependency-free donut chart (SVG stroke-dasharray technique) with a legend.
 * Used for status distributions (e.g. bookings by status).
 */
export default function DonutChart({ data, size = 180, thickness = 28 }: DonutChartProps) {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  if (total === 0) {
    return (
      <div className="flex items-center justify-center text-gray-400 text-sm" style={{ height: size }}>
        No data to display
      </div>
    );
  }

  let offset = 0;

  return (
    <div className="flex items-center gap-6 flex-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <g transform={`rotate(-90 ${center} ${center})`}>
          {data.map((d) => {
            const fraction = d.value / total;
            const dash = fraction * circumference;
            const circle = (
              <circle
                key={d.label}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={d.color}
                strokeWidth={thickness}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
              >
                <title>{`${d.label}: ${d.value}`}</title>
              </circle>
            );
            offset += dash;
            return circle;
          })}
        </g>
        <text x={center} y={center - 4} textAnchor="middle" className="fill-gray-900" style={{ fontSize: 22, fontWeight: 700 }}>
          {total}
        </text>
        <text x={center} y={center + 16} textAnchor="middle" className="fill-gray-500" style={{ fontSize: 11 }}>
          Total
        </text>
      </svg>

      <div className="space-y-2">
        {data.map((d) => (
          <div key={d.label} className="flex items-center gap-2 text-sm">
            <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: d.color }} />
            <span className="text-gray-600">{d.label}</span>
            <span className="font-medium text-gray-900 ml-auto">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
