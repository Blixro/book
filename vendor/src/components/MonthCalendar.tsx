import { useMemo, useState } from "react";

// ---------------------------------------------------------------------------
// Lightweight month calendar grid. Renders a navigable month and decorates
// each day via the `renderDay` callback (used for booking events and
// availability blocks). Dependency-free — no date library required.
// ---------------------------------------------------------------------------

export interface CalendarDay {
  date: Date;
  iso: string; // YYYY-MM-DD
  inMonth: boolean;
  isToday: boolean;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function isoOf(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function MonthCalendar({
  renderDay,
  onMonthChange,
  onDayClick,
}: {
  renderDay?: (day: CalendarDay) => React.ReactNode;
  onMonthChange?: (year: number, month: number) => void;
  onDayClick?: (day: CalendarDay) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  const days: CalendarDay[] = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    const todayIso = isoOf(new Date());
    const out: CalendarDay[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      out.push({
        date: d,
        iso: isoOf(d),
        inMonth: d.getMonth() === month,
        isToday: isoOf(d) === todayIso,
      });
    }
    return out;
  }, [cursor]);

  const move = (delta: number) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    setCursor(next);
    onMonthChange?.(next.getFullYear(), next.getMonth());
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <button className="btn-secondary px-3 py-1.5" onClick={() => move(-1)}>
          ‹ Prev
        </button>
        <h3 className="font-semibold text-gray-900">
          {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
        </h3>
        <button className="btn-secondary px-3 py-1.5" onClick={() => move(1)}>
          Next ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-gray-500 mb-1">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => (
          <button
            key={d.iso}
            type="button"
            onClick={() => onDayClick?.(d)}
            className={`min-h-[68px] rounded-lg border p-1 text-left align-top transition-colors ${
              d.inMonth ? "bg-white" : "bg-gray-50 text-gray-300"
            } ${
              d.isToday ? "border-primary-500" : "border-gray-200"
            } hover:border-primary-400`}
          >
            <div className="text-xs font-medium">{d.date.getDate()}</div>
            <div className="space-y-0.5 mt-0.5">{renderDay?.(d)}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
