import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  PartyPopper,
  CalendarDays,
  Wallet,
  Plus,
  MessageCircle,
  ChevronRight,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { bookingsApi } from "../services/api";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";
import type { Booking } from "../types";

const BUDGET_KEY = "event_total_budget";

export default function EventPlannerPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalBudget, setTotalBudget] = useState<number>(
    Number(localStorage.getItem(BUDGET_KEY) || 1000000)
  );

  useEffect(() => {
    bookingsApi
      .getMyBookings()
      .then((b) => setBookings(b ?? []))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const saveBudget = (n: number) => {
    setTotalBudget(n);
    localStorage.setItem(BUDGET_KEY, String(n));
  };

  const stats = useMemo(() => {
    const active = bookings.filter((b) => b.status !== "CANCELLED");
    const spent = active.reduce((s, b) => s + Number(b.paidAmount ?? 0), 0);
    const committed = active.reduce(
      (s, b) => s + (Number(b.totalAmount ?? 0) - Number(b.paidAmount ?? 0)),
      0
    );
    const remaining = Math.max(0, totalBudget - spent - committed);
    return { spent, committed, remaining, count: active.length };
  }, [bookings, totalBudget]);

  // Timeline: event dates + next pending milestone per booking.
  const timeline = useMemo(() => {
    const items: { date: string; label: string }[] = [];
    for (const b of bookings) {
      if (b.status === "CANCELLED") continue;
      if (b.eventDate) items.push({ date: b.eventDate, label: `🎉 ${b.vendor?.businessName ?? "Event"} — ${b.eventType ?? "Event"}` });
      const nextM = (b.milestones ?? [])
        .filter((m) => m.status === "PENDING" || m.status === "OVERDUE")
        .sort((a, c) => new Date(a.dueDate).getTime() - new Date(c.dueDate).getTime())[0];
      if (nextM) items.push({ date: nextM.dueDate, label: `💰 ${nextM.name} — ${formatCurrency(Number(nextM.amount))}` });
    }
    return items.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 8);
  }, [bookings]);

  const pct = (n: number) => (totalBudget > 0 ? Math.min(100, Math.round((n / totalBudget) * 100)) : 0);

  // Progress = confirmed services out of all (non-cancelled) services.
  const progress = useMemo(() => {
    const active = bookings.filter((b) => b.status !== "CANCELLED");
    const done = active.filter((b) =>
      ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(b.status)
    ).length;
    const total = active.length;
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [bookings]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <PartyPopper size={22} className="text-rose-500" /> Event Planner
        </h1>
        <p className="text-sm text-gray-500">Track all your services, budget and timeline in one place.</p>
      </div>

      {/* Progress */}
      {progress.total > 0 && (
        <div className="card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">
              {progress.done} of {progress.total} services confirmed
            </span>
            <span className="text-sm font-bold text-primary-600">{progress.pct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${progress.pct}%`, backgroundImage: "var(--primary-gradient)" }}
            />
          </div>
        </div>
      )}

      {/* Budget summary */}
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <Wallet size={18} /> Budget
          </h2>
          <Link to="/budget-planner" className="text-xs text-primary-600 inline-flex items-center gap-0.5">
            Plan budget <ChevronRight size={13} />
          </Link>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-gray-500">Total:</span>
          <input
            type="number"
            value={totalBudget}
            onChange={(e) => saveBudget(Number(e.target.value))}
            className="w-40 px-3 py-1.5 rounded-lg border border-gray-200 outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <div className="space-y-2">
          <Bar label="Spent" value={stats.spent} pct={pct(stats.spent)} color="bg-primary-600" />
          <Bar label="Committed" value={stats.committed} pct={pct(stats.committed)} color="bg-amber-500" />
          <Bar label="Remaining" value={stats.remaining} pct={pct(stats.remaining)} color="bg-emerald-500" />
        </div>
      </div>

      {/* Services */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-900">Your Services ({stats.count})</h2>
          <Link to="/search" className="text-xs text-primary-600 inline-flex items-center gap-0.5">
            <Plus size={13} /> Add service
          </Link>
        </div>
        {loading ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : bookings.length === 0 ? (
          <div className="text-center py-8 text-gray-400 text-sm">
            No services booked yet.
            <Link to="/search" className="text-primary-600 ml-1">Start planning →</Link>
          </div>
        ) : (
          <div className="space-y-2">
            {bookings.map((b) => {
              const nextM = (b.milestones ?? [])
                .filter((m) => m.status === "PENDING" || m.status === "OVERDUE")
                .sort((a, c) => new Date(a.dueDate).getTime() - new Date(c.dueDate).getTime())[0];
              return (
                <div key={b.id} className="border border-gray-200 rounded-xl p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 truncate">
                        {b.service?.name ?? b.vendor?.businessName ?? "Service"}
                      </p>
                      <p className="text-xs text-gray-500">
                        {b.service?.category?.name ?? b.eventType ?? "Booking"} • {formatCurrency(Number(b.totalAmount ?? 0))}
                      </p>
                    </div>
                    <span className={`badge ${statusBadgeClass(b.status)} shrink-0`}>{b.status}</span>
                  </div>
                  {nextM && (
                    <p className="text-xs text-amber-600 mt-1 flex items-center gap-1">
                      <Clock size={12} /> Next: {nextM.name} — {formatCurrency(Number(nextM.amount))} by {formatDate(nextM.dueDate)}
                    </p>
                  )}
                  <div className="flex gap-2 mt-2">
                    <Link to={`/bookings/${b.id}`} className="text-xs text-primary-600">View details</Link>
                    <Link to={`/chat/${b.id}`} className="text-xs text-primary-600 inline-flex items-center gap-0.5">
                      <MessageCircle size={12} /> Chat
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Timeline */}
      {timeline.length > 0 && (
        <div className="card">
          <h2 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <CalendarDays size={18} /> Timeline
          </h2>
          <div className="relative pl-5">
            <div className="absolute left-1.5 top-1 bottom-1 w-px bg-gray-200" />
            {timeline.map((t, i) => (
              <div key={i} className="relative mb-3">
                <span className="absolute -left-[14px] top-1 w-3 h-3 rounded-full bg-primary-600 border-2 border-white" />
                <p className="text-xs text-gray-400">{formatDate(t.date)}</p>
                <p className="text-sm text-gray-800">{t.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Bar({ label, value, pct, color }: { label: string; value: number; pct: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-gray-500">{label}</span>
        <span className="font-medium text-gray-800">{formatCurrency(value)} ({pct}%)</span>
      </div>
      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
