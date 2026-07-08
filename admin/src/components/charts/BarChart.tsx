export interface BarChartDatum {
  label: string;
  value: number;
}

interface BarChartProps {
  data: BarChartDatum[];
  /** Bar fill colour (Tailwind not used inside SVG, so pass a CSS colour). */
  color?: string;
  height?: number;
  /** Formatter for the value tooltip / axis labels. */
  valueFormatter?: (v: number) => string;
}

/**
 * A dependency-free responsive bar chart rendered with plain SVG.
 * Suitable for category/revenue breakdowns on the admin dashboard.
 */
export default function BarChart({
  data,
  color = "#2563eb",
  height = 240,
  valueFormatter = (v) => String(v),
}: BarChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center text-gray-400 text-sm" style={{ height }}>
        No data to display
      </div>
    );
  }

  const max = Math.max(...data.map((d) => d.value), 1);
  const barAreaHeight = height - 40; // leave room for labels

  return (
    <div className="w-full">
      <div className="flex items-end gap-3 w-full" style={{ height }}>
        {data.map((d) => {
          const barHeight = Math.max((d.value / max) * barAreaHeight, 2);
          return (
            <div key={d.label} className="flex-1 flex flex-col items-center justify-end h-full">
              <span className="text-xs font-medium text-gray-600 mb-1">
                {valueFormatter(d.value)}
              </span>
              <div
                className="w-full rounded-t-md transition-all"
                style={{ height: barHeight, backgroundColor: color, minWidth: 8 }}
                title={`${d.label}: ${valueFormatter(d.value)}`}
              />
              <span className="text-xs text-gray-500 mt-2 text-center truncate w-full" title={d.label}>
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
