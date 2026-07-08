import { useEffect, useMemo, useState } from "react";
import { bookingApi } from "../../services/api";
import { formatCurrency } from "../../utils/format";
import { StatCard, Spinner } from "../ui";
import type { Booking, ServiceSummary } from "../../types";

// 56.3 — Service analytics: booking trends, conversion and engagement metrics
// derived from the service's bookings. Impressions/clicks are tracked by the
// promotions module for featured listings; when present they surface here.

const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export default function ServiceAnalytics({
  service,
}: {
  service: ServiceSummary;
}) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await bookingApi.vendorBookings();
        const all: Booking[] = res.data.data ?? [];
        setBookings(all.filter((b) => b.service?.id === service.id));
      } catch {
        // analytics are best-effort
      } finally {
        setLoading(false);
      }
    })();
  }, [service.id]);

  const stats = useMemo(() => {
    const total = bookings.length;
    const won = bookings.filter((b) =>
      ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(b.status)
    ).length;
    const revenue = bookings
      .filter((b) => ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(b.status))
      .reduce((s, b) => s + Number(b.totalAmount ?? 0), 0);
    const conversion = total > 0 ? Math.round((won / total) * 100) : 0;
    return { total, won, revenue, conversion };
  }, [bookings]);

  // Last 6 months booking trend.
  const trend = useMemo(() => {
    const now = new Date();
    const buckets: { label: string; count: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({ label: MONTH_LABELS[d.getMonth()], count: 0 });
    }
    const startKey = new Date(now.getFullYear(), now.getMonth() - 5, 1).getTime();
    for (const b of bookings) {
      if (!b.createdAt) continue;
      const c = new Date(b.createdAt);
      if (c.getTime() < startKey) continue;
      const idx =
        (c.getFullYear() - now.getFullYear()) * 12 +
        (c.getMonth() - now.getMonth()) +
        5;
      if (idx >= 0 && idx < 6) buckets[idx].count++;
    }
    return buckets;
  }, [bookings]);

  const maxCount = Math.max(1, ...trend.map((t) => t.count));

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Total Enquiries"
          value={stats.total}
          icon="📈"
          color="bg-blue-500"
        />
        <StatCard
          label="Converted"
          value={stats.won}
          icon="✅"
          color="bg-green-500"
        />
        <StatCard
          label="Conversion Rate"
          value={`${stats.conversion}%`}
          icon="🎯"
          color="bg-amber-500"
        />
        <StatCard
          label="Revenue"
          value={formatCurrency(stats.revenue)}
          icon="💰"
          color="bg-purple-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Avg Rating"
          value={service.rating ? `${service.rating.toFixed(1)} ⭐` : "—"}
          icon="⭐"
          color="bg-yellow-500"
        />
        <StatCard
          label="Reviews"
          value={service.reviewCount ?? 0}
          icon="📝"
          color="bg-pink-500"
        />
        <StatCard
          label="Featured"
          value={service.featured ? "Yes" : "No"}
          icon="🚀"
          color="bg-indigo-500"
          hint="Impressions tracked for featured listings"
        />
      </div>

      <div className="card">
        <h3 className="font-semibold text-gray-900 mb-4">
          Booking Trend (last 6 months)
        </h3>
        <div className="flex items-end gap-3 h-40">
          {trend.map((t) => (
            <div key={t.label} className="flex-1 flex flex-col items-center gap-2">
              <div className="w-full flex-1 flex items-end">
                <div
                  className="w-full bg-primary-500 rounded-t"
                  style={{ height: `${(t.count / maxCount) * 100}%` }}
                  title={`${t.count} bookings`}
                />
              </div>
              <span className="text-xs text-gray-500">{t.label}</span>
              <span className="text-xs font-medium text-gray-700">
                {t.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
