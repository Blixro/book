import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Wallet, Bell, Receipt, ArrowRight } from "lucide-react";
import { bookingsApi, escrowApi, notificationsApi } from "../services/api";
import { useAppSelector } from "../store/hooks";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";
import type { Booking, EscrowWallet, NotificationItem, PaymentMilestone } from "../types";

interface DueMilestone extends PaymentMilestone {
  booking: Booking;
}

export default function DashboardPage() {
  const user = useAppSelector((s) => s.auth.user);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [wallet, setWallet] = useState<EscrowWallet | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([
      bookingsApi.getMyBookings(),
      escrowApi.wallet(),
      notificationsApi.list({ limit: 5 }),
    ]).then(([b, w, n]) => {
      if (b.status === "fulfilled") setBookings(b.value);
      if (w.status === "fulfilled") setWallet(w.value);
      if (n.status === "fulfilled") setNotifications(n.value.notifications || []);
      setLoading(false);
    });
  }, []);

  const now = Date.now();

  const upcoming = useMemo(
    () =>
      bookings
        .filter((b) => b.eventDate && new Date(b.eventDate).getTime() >= now && b.status !== "CANCELLED")
        .sort((a, b) => new Date(a.eventDate!).getTime() - new Date(b.eventDate!).getTime())
        .slice(0, 5),
    [bookings, now]
  );

  const summary = useMemo(() => {
    const total = bookings.length;
    const confirmed = bookings.filter((b) => b.status === "CONFIRMED").length;
    const pending = bookings.filter((b) => b.status === "PENDING").length;
    const completed = bookings.filter((b) => b.status === "COMPLETED").length;
    return { total, confirmed, pending, completed };
  }, [bookings]);

  const dueMilestones = useMemo<DueMilestone[]>(() => {
    const out: DueMilestone[] = [];
    bookings.forEach((b) => {
      (b.milestones || []).forEach((m) => {
        if (m.status === "PENDING" || m.status === "OVERDUE") out.push({ ...m, booking: b });
      });
    });
    return out
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
      .slice(0, 5);
  }, [bookings]);

  if (loading) return <Loading />;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900">Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
      <p className="text-gray-500 mb-6">Here's an overview of your event bookings</p>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <SummaryCard label="Total Bookings" value={summary.total} icon={<Receipt size={20} />} />
        <SummaryCard label="Confirmed" value={summary.confirmed} icon={<CalendarClock size={20} />} accent="text-green-600" />
        <SummaryCard label="Pending" value={summary.pending} icon={<Bell size={20} />} accent="text-yellow-600" />
        <SummaryCard
          label="Wallet Balance"
          value={formatCurrency(wallet?.availableBalance ?? 0)}
          icon={<Wallet size={20} />}
          accent="text-primary-600"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming bookings */}
        <div className="lg:col-span-2 space-y-6">
          <section className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Upcoming Bookings</h2>
              <Link to="/my-bookings" className="text-sm text-primary-600 hover:text-primary-800 flex items-center gap-1">
                View all <ArrowRight size={14} />
              </Link>
            </div>
            {upcoming.length === 0 ? (
              <EmptyState message="No upcoming bookings" cta={{ to: "/search", label: "Find Vendors" }} />
            ) : (
              <div className="space-y-3">
                {upcoming.map((b) => (
                  <Link
                    key={b.id}
                    to={`/bookings/${b.id}`}
                    className="flex items-center justify-between border border-gray-200 rounded-lg p-3 hover:border-primary-300 transition-colors"
                  >
                    <div>
                      <p className="font-medium text-gray-900">{b.vendor?.businessName || "Vendor"}</p>
                      <p className="text-sm text-gray-500">
                        {b.eventType} &middot; {formatDate(b.eventDate)} &middot; {b.guestCount || 0} guests
                      </p>
                    </div>
                    <span className={`badge ${statusBadgeClass(b.status)}`}>{b.status}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Payment reminders */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Payment Reminders</h2>
            {dueMilestones.length === 0 ? (
              <p className="text-sm text-gray-500">You're all caught up. No pending payments.</p>
            ) : (
              <div className="space-y-3">
                {dueMilestones.map((m) => {
                  const overdue = m.status === "OVERDUE" || new Date(m.dueDate).getTime() < now;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between border border-gray-200 rounded-lg p-3"
                    >
                      <div>
                        <p className="font-medium text-gray-900">{m.name}</p>
                        <p className="text-sm text-gray-500">
                          {m.booking.vendor?.businessName} &middot; Due {formatDate(m.dueDate)}
                          {overdue && <span className="text-red-600 ml-1">(overdue)</span>}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-gray-900">{formatCurrency(m.amount)}</p>
                        <Link
                          to={`/bookings/${m.booking.id}/pay?milestoneId=${m.id}`}
                          className="text-xs text-primary-600 hover:text-primary-800"
                        >
                          Pay now
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Notifications */}
        <section className="card h-fit">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Notifications</h2>
          {notifications.length === 0 ? (
            <p className="text-sm text-gray-500">No notifications yet</p>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div key={n.id} className={`p-3 rounded-lg ${n.read ? "bg-gray-50" : "bg-primary-50"}`}>
                  <p className="text-sm font-medium text-gray-900">{n.title}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  accent = "text-gray-900",
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="card !p-4">
      <div className="flex items-center justify-between">
        <span className="text-gray-400">{icon}</span>
      </div>
      <p className={`text-2xl font-bold mt-2 ${accent}`}>{value}</p>
      <p className="text-sm text-gray-500">{label}</p>
    </div>
  );
}

function EmptyState({ message, cta }: { message: string; cta: { to: string; label: string } }) {
  return (
    <div className="text-center py-8">
      <p className="text-gray-500 mb-3">{message}</p>
      <Link to={cta.to} className="btn-primary">
        {cta.label}
      </Link>
    </div>
  );
}

function Loading() {
  return <div className="text-center py-16 text-gray-500">Loading your dashboard...</div>;
}
