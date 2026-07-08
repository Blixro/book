import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { availabilityApi } from "../services/api";

type DayState = "available" | "blocked" | "unknown";

/**
 * Month availability calendar (Task 51.3). Reads the service availability
 * calendar from the backend and shades dates that are blocked/unavailable.
 * Degrades gracefully when the endpoint is unavailable (all days "unknown").
 */
export default function AvailabilityCalendar({ serviceId }: { serviceId: string }) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  const monthKey = `${cursor.getFullYear()}-${cursor.getMonth()}`;

  useEffect(() => {
    const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1).toISOString().split("T")[0];
    const to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).toISOString().split("T")[0];
    setLoaded(false);
    availabilityApi
      .calendar(serviceId, { from, to })
      .then((data: unknown) => {
        const set = new Set<string>();
        const list = Array.isArray(data)
          ? data
          : ((data as { days?: unknown[] })?.days ?? []);
        (list as Array<Record<string, unknown>>).forEach((entry) => {
          const date = String(entry.date ?? "").split("T")[0];
          const available = entry.available;
          const status = entry.status;
          if (date && (available === false || status === "BLOCKED" || status === "UNAVAILABLE")) {
            set.add(date);
          }
        });
        setBlocked(set);
      })
      .catch(() => setBlocked(new Set()))
      .finally(() => setLoaded(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, monthKey]);

  const cells = useMemo(() => {
    const firstDay = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const leading = firstDay.getDay();
    const out: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < leading; i++) out.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = new Date(cursor.getFullYear(), cursor.getMonth(), d).toISOString().split("T")[0];
      out.push({ day: d, iso });
    }
    return out;
  }, [cursor]);

  const todayIso = new Date().toISOString().split("T")[0];

  const dayState = (iso: string): DayState => {
    if (blocked.has(iso)) return "blocked";
    return loaded ? "available" : "unknown";
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          className="p-1.5 text-gray-500 hover:text-gray-800"
          aria-label="Previous month"
        >
          <ChevronLeft size={18} />
        </button>
        <span className="font-medium text-gray-900">
          {cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
        </span>
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          className="p-1.5 text-gray-500 hover:text-gray-800"
          aria-label="Next month"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs text-gray-400 mb-1">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, i) => {
          if (!cell) return <span key={`e-${i}`} />;
          const state = dayState(cell.iso);
          const isPast = cell.iso < todayIso;
          return (
            <div
              key={cell.iso}
              className={`aspect-square flex items-center justify-center text-sm rounded-md ${
                isPast
                  ? "text-gray-300"
                  : state === "blocked"
                    ? "bg-red-50 text-red-400 line-through"
                    : "bg-green-50 text-green-700"
              }`}
            >
              {cell.day}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-green-50 border border-green-200" /> Available
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-red-50 border border-red-200" /> Booked
        </span>
      </div>
    </div>
  );
}
