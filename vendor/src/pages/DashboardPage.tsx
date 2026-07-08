import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  vendorApi,
  bookingApi,
  quoteApi,
  escrowApi,
} from "../services/api";
import { formatCurrency, formatDate } from "../utils/format";
import { PageHeader, StatCard, Spinner, StatusBadge, EmptyState } from "../components/ui";
import MonthCalendar from "../components/MonthCalendar";
import type {
  Booking,
  VendorProfile,
  EscrowWallet,
  PaymentMilestone,
} from "../types";

export default function DashboardPage() {
  const [profile, setProfile] = useState<VendorProfile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [pendingQuotes, setPendingQuotes] = useState(0);
  const [wallet, setWallet] = useState<EscrowWallet | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [p, b, q, w] = await Promise.allSettled([
          vendorApi.getProfile(),
          bookingApi.vendorBookings(),
          quoteApi.listRequests({ status: "PENDING", limit: 1 }),
          escrowApi.wallet(),
        ]);
        if (p.status === "fulfilled") setProfile(p.value.data.data);
        if (b.status === "fulfilled") setBookings(b.value.data.data ?? []);
        if (q.status === "fulfilled")
          setPendingQuotes(q.value.data.pagination?.total ?? 0);
        if (w.status === "fulfilled") setWallet(w.value.data.data);
      } catch {
        toast.error("Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Revenue = sum of total amounts on completed/confirmed bookings.
  const revenue = useMemo(
    () =>
      bookings
        .filter((b) => ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(b.status))
        .reduce((sum, b) => sum + Number(b.totalAmount ?? 0), 0),
    [bookings]
  );

  // Index event dates for the calendar.
  const eventsByDate = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of bookings) {
      if (!b.eventDate) continue;
      const iso = new Date(b.eventDate).toISOString().slice(0, 10);
      const arr = map.get(iso) ?? [];
      arr.push(b);
      map.set(iso, arr);
    }
    return map;
  }, [bookings]);

  // Upcoming payment milestones across all bookings (the payment timeline).
  const upcomingMilestones = useMemo(() => {
    const rows: (PaymentMilestone & { booking: Booking })[] = [];
    for (const b of bookings) {
      for (const m of b.paymentMilestones ?? b.milestones ?? []) {
        if (m.status === "PENDING" || m.status === "OVERDUE") {
          rows.push({ ...m, booking: b });
        }
      }
    }
    return rows
      .sort(
        (a, b) =>
          new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
      )
      .slice(0, 6);
  }, [bookings]);

  if (loading) return <Spinner />;

  const recent = [...bookings]
    .sort(
      (a, b) =>
        new Date(b.createdAt ?? 0).getTime() -
        new Date(a.createdAt ?? 0).getTime()
    )
    .slice(0, 8);

  return (
    <div>
      <PageHeader
        title={`Welcome, ${profile?.businessName || "Vendor"}`}
        subtitle="Here is your business overview"
      />

      {profile && profile.status !== "APPROVED" && (
        <div
          className={`rounded-xl p-4 mb-6 border ${
            profile.status === "PENDING"
              ? "bg-yellow-50 border-yellow-200 text-yellow-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <p className="font-medium">
            {profile.status === "PENDING"
              ? "⏳ Your account is pending admin approval."
              : profile.status === "REJECTED"
              ? "❌ Your registration was rejected."
              : "⚠️ Your account is suspended."}
          </p>
          {profile.rejectionReason && (
            <p className="text-sm mt-1">Reason: {profile.rejectionReason}</p>
          )}
          {profile.status === "PENDING" && (
            <p className="text-sm mt-1">
              You can set up your services now; they go live once approved.
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-8">
        <StatCard
          label="Total Bookings"
          value={profile?.totalBookings ?? bookings.length}
          icon="📅"
          color="bg-blue-500"
        />
        <StatCard
          label="Revenue"
          value={formatCurrency(revenue)}
          icon="💰"
          color="bg-green-500"
        />
        <StatCard
          label="Pending Quotes"
          value={pendingQuotes}
          icon="💬"
          color="bg-amber-500"
        />
        <StatCard
          label="Escrow Balance"
          value={formatCurrency(wallet?.availableBalance ?? 0)}
          icon="🏦"
          color="bg-purple-500"
          hint={wallet ? `Locked ${formatCurrency(wallet.lockedBalance)}` : undefined}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent bookings */}
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Recent Bookings
            </h2>
            <Link to="/bookings" className="text-sm text-primary-600">
              View all
            </Link>
          </div>
          {recent.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="table-header">Customer</th>
                    <th className="table-header">Event Date</th>
                    <th className="table-header">Amount</th>
                    <th className="table-header">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((b) => (
                    <tr
                      key={b.id}
                      className="border-b border-gray-100 hover:bg-gray-50"
                    >
                      <td className="table-cell font-medium">
                        <Link to={`/bookings/${b.id}`} className="text-primary-600">
                          {b.user?.name || "N/A"}
                        </Link>
                      </td>
                      <td className="table-cell">{formatDate(b.eventDate)}</td>
                      <td className="table-cell">
                        {formatCurrency(b.totalAmount)}
                      </td>
                      <td className="table-cell">
                        <StatusBadge status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No bookings yet" icon="📭" />
          )}
        </div>

        {/* Payment timeline */}
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Payment Timeline
          </h2>
          {upcomingMilestones.length > 0 ? (
            <ol className="space-y-4">
              {upcomingMilestones.map((m) => (
                <li key={m.id} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary-500 mt-1.5" />
                    <span className="flex-1 w-px bg-gray-200" />
                  </div>
                  <div className="pb-1">
                    <p className="text-sm font-medium text-gray-800">
                      {m.name} · {formatCurrency(m.amount)}
                    </p>
                    <p className="text-xs text-gray-500">
                      Due {formatDate(m.dueDate)} ·{" "}
                      {m.booking.user?.name || "Customer"}
                    </p>
                    <StatusBadge status={m.status} />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState
              title="No upcoming payments"
              description="Milestone due dates will appear here."
              icon="🧾"
            />
          )}
        </div>
      </div>

      {/* Event calendar */}
      <div className="card mt-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Event Calendar
        </h2>
        <MonthCalendar
          renderDay={(day) => {
            const events = eventsByDate.get(day.iso) ?? [];
            return events.slice(0, 2).map((e) => (
              <div
                key={e.id}
                className="text-[10px] truncate bg-primary-100 text-primary-700 rounded px-1"
                title={`${e.user?.name ?? ""} · ${e.eventType ?? ""}`}
              >
                {e.eventTime || "Event"}
              </div>
            ));
          }}
        />
      </div>
    </div>
  );
}
