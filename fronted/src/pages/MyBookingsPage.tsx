import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Users, ArrowRight } from "lucide-react";
import { bookingsApi } from "../services/api";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";
import type { Booking, BookingStatus } from "../types";

const STATUS_FILTERS: Array<{ value: "ALL" | BookingStatus; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

/** My Bookings list with status / time filters (52.3). */
export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<"ALL" | BookingStatus>("ALL");
  const [timeframe, setTimeframe] = useState<"all" | "upcoming" | "past">("all");

  useEffect(() => {
    bookingsApi
      .getMyBookings()
      .then(setBookings)
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  }, []);

  const now = Date.now();

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (status !== "ALL" && b.status !== status) return false;
      if (timeframe !== "all" && b.eventDate) {
        const t = new Date(b.eventDate).getTime();
        if (timeframe === "upcoming" && t < now) return false;
        if (timeframe === "past" && t >= now) return false;
      }
      return true;
    });
  }, [bookings, status, timeframe, now]);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">My Bookings</h1>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setStatus(f.value)}
            className={`text-sm px-3 py-1.5 rounded-full border ${
              status === f.value
                ? "bg-primary-500 text-white border-primary-500"
                : "border-gray-200 text-gray-600 hover:border-gray-300"
            }`}
          >
            {f.label}
          </button>
        ))}
        <select
          className="input-field w-auto py-1.5 ml-auto"
          value={timeframe}
          onChange={(e) => setTimeframe(e.target.value as typeof timeframe)}
        >
          <option value="all">All dates</option>
          <option value="upcoming">Upcoming</option>
          <option value="past">Past</option>
        </select>
      </div>

      {loading ? (
        <p className="text-center py-8 text-gray-500">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-gray-500 mb-4">No bookings match your filters</p>
          <Link to="/search" className="btn-primary">
            Find Vendors
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const nextPayable = (b.milestones || []).find(
              (m) => m.status === "PENDING" || m.status === "OVERDUE"
            );
            return (
              <div key={b.id} className="card block">
                <Link to={`/bookings/${b.id}`} className="block hover:opacity-90 transition-opacity">
                  <div className="flex justify-between items-start gap-3">
                    <div>
                      <h3 className="font-semibold text-gray-900">{b.vendor?.businessName || "Vendor"}</h3>
                      <p className="text-sm text-gray-500">{b.service?.name || b.eventType}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-bold text-gray-900">{formatCurrency(b.totalAmount)}</p>
                      {b.paidAmount != null && (
                        <p className="text-xs text-gray-500">Paid: {formatCurrency(b.paidAmount)}</p>
                      )}
                      <span className={`badge mt-1 ${statusBadgeClass(b.status)}`}>{b.status}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mt-4 text-sm text-gray-600">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays size={14} className="text-gray-400" /> {formatDate(b.eventDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users size={14} className="text-gray-400" /> {b.guestCount ?? "-"} guests
                    </span>
                    <span className="text-gray-400">{b.eventType}</span>
                  </div>

                  {b.milestones && b.milestones.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <div className="flex flex-wrap gap-2">
                        {b.milestones.map((m) => (
                          <span
                            key={m.id}
                            className={`text-xs px-2 py-1 rounded-full ${
                              m.status === "PAID"
                                ? "bg-green-100 text-green-700"
                                : m.status === "OVERDUE"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-gray-100 text-gray-500"
                            }`}
                          >
                            {m.name}: {formatCurrency(m.amount)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Link>

                {/* Inline quick actions */}
                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                  {b.bookingNumber && <p className="text-xs text-gray-400">Booking #{b.bookingNumber}</p>}
                  <div className="flex items-center gap-2 ml-auto">
                    {nextPayable && (
                      <Link
                        to={`/bookings/${b.id}/pay?milestoneId=${nextPayable.id}`}
                        className="btn-primary !py-1.5 !px-3 text-xs"
                      >
                        Pay {formatCurrency(nextPayable.amount)}
                      </Link>
                    )}
                    {b.status === "COMPLETED" && (
                      <Link to={`/bookings/${b.id}`} className="btn-outline !py-1.5 !px-3 text-xs">
                        Rate Now
                      </Link>
                    )}
                    <Link
                      to={`/bookings/${b.id}`}
                      className="text-sm text-primary-600 inline-flex items-center gap-1"
                    >
                      Details <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
