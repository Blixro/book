import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Wallet, AlertTriangle } from "lucide-react";
import { formatCurrency } from "../utils/format";

const KEY = "budget_planner";
const TOTAL_KEY = "event_total_budget";

interface Row {
  key: string;
  label: string;
  icon: string;
  amount: number;
  color: string;
}

const DEFAULT_ROWS: Row[] = [
  { key: "banquet", label: "Banquet Hall", icon: "🏛️", amount: 250000, color: "#8b5cf6" },
  { key: "catering", label: "Catering", icon: "🍽️", amount: 150000, color: "#10b981" },
  { key: "decoration", label: "Decoration", icon: "🎨", amount: 80000, color: "#f59e0b" },
  { key: "photography", label: "Photography", icon: "📸", amount: 50000, color: "#6366f1" },
  { key: "makeup", label: "Makeup", icon: "💄", amount: 30000, color: "#ec4899" },
  { key: "tent", label: "Tent House", icon: "⛺", amount: 60000, color: "#f97316" },
  { key: "dj", label: "DJ / Music", icon: "🎵", amount: 20000, color: "#d946ef" },
  { key: "transport", label: "Transport", icon: "🚗", amount: 30000, color: "#06b6d4" },
  { key: "misc", label: "Miscellaneous", icon: "🎁", amount: 30000, color: "#64748b" },
];

export default function BudgetPlannerPage() {
  const [total, setTotal] = useState<number>(Number(localStorage.getItem(TOTAL_KEY) || 1000000));
  const [rows, setRows] = useState<Row[]>(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) {
        const amounts = JSON.parse(saved) as Record<string, number>;
        return DEFAULT_ROWS.map((r) => ({ ...r, amount: amounts[r.key] ?? r.amount }));
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_ROWS;
  });

  useEffect(() => {
    const amounts: Record<string, number> = {};
    rows.forEach((r) => (amounts[r.key] = r.amount));
    localStorage.setItem(KEY, JSON.stringify(amounts));
  }, [rows]);

  const saveTotal = (n: number) => {
    setTotal(n);
    localStorage.setItem(TOTAL_KEY, String(n));
  };

  const allocated = useMemo(() => rows.reduce((s, r) => s + r.amount, 0), [rows]);
  const unallocated = total - allocated;
  const setAmount = (key: string, amount: number) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, amount: Math.max(0, amount) } : r)));

  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Wallet size={22} /> Budget Planner
        </h1>
        <Link to="/event-planner" className="text-xs text-primary-600">← Back to Event Planner</Link>
      </div>

      {/* Total */}
      <div className="card">
        <label className="label">Total Budget</label>
        <input
          type="number"
          value={total}
          onChange={(e) => saveTotal(Number(e.target.value))}
          className="input-field text-lg font-bold"
        />
        {/* Stacked allocation bar */}
        <div className="h-4 rounded-full overflow-hidden flex mt-3 bg-gray-100">
          {rows.map((r) =>
            r.amount > 0 ? (
              <div key={r.key} style={{ width: `${pct(r.amount)}%`, background: r.color }} title={`${r.label}: ${formatCurrency(r.amount)}`} />
            ) : null
          )}
        </div>
        <div className="flex justify-between text-xs mt-2">
          <span className="text-gray-500">Allocated: <b className="text-gray-800">{formatCurrency(allocated)}</b> ({pct(allocated)}%)</span>
          <span className={unallocated < 0 ? "text-red-600" : "text-emerald-600"}>
            {unallocated < 0 ? "Over by " : "Unallocated: "}
            {formatCurrency(Math.abs(unallocated))}
          </span>
        </div>
        {unallocated < 0 && (
          <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
            <AlertTriangle size={13} /> Allocation exceeds your total budget. Reduce some categories.
          </p>
        )}
      </div>

      {/* Category allocations */}
      <div className="card space-y-4">
        <h2 className="font-semibold text-gray-900">Allocation by Category</h2>
        {rows.map((r) => (
          <div key={r.key}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm text-gray-700 flex items-center gap-1.5">
                <span>{r.icon}</span> {r.label}
              </span>
              <span className="text-sm font-medium text-gray-800">
                {formatCurrency(r.amount)} <span className="text-xs text-gray-400">({pct(r.amount)}%)</span>
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={total}
              step={5000}
              value={Math.min(r.amount, total)}
              onChange={(e) => setAmount(r.key, Number(e.target.value))}
              className="w-full"
              style={{ accentColor: r.color }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
