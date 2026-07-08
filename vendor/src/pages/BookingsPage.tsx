import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { bookingApi } from "../services/api";
import { BOOKING_STATUSES } from "../lib/serviceTypes";
import { formatCurrency, formatDate } from "../utils/format";
import {
  PageHeader,
  Spinner,
  StatusBadge,
  EmptyState,
  SelectFilter,
} from "../components/ui";
import MonthCalendar from "../components/MonthCalendar";
import type { Booking } from "../types";

export default function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"list" | "calendar">("list");
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const res = await bookingApi.vendorBookings();
      setBookings(res.data.data ?? []);
    } catch {
      toast.error("Failed to load bookings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = status
    ? bookings.filter((b) => b.status === status)
    : bookings;

  const eventsByDate = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of filtered) {
      if (!b.eventDate) continue;
      const iso = new Date(b.eventDate).toISOString().slice(0, 10);
      const arr = map.get(iso) ?? [];
      arr.push(b);
      map.set(iso, arr);
    }
    return map;
  }, [filtered]);

  return (
    <div>
      <PageHeader
        title="Bookings"
        subtitle="Manage all your event bookings"
        actions={
          <div className="flex rounded-lg border border-gray-300 overflow-hidden">
            <button
              className={`px-3 py-2 text-sm ${
                view === "list" ? "bg-primary-500 text-white" : "bg-white"
              }`}
              onClick={() => setView("list")}
            >
              List
            </button>
            <button
              className={`px-3 py-2 text-sm ${
                view === "calendar" ? "bg-primary-500 text-white" : "bg-white"
              }`}
              onClick={() => setView("calendar")}
            >
              Calendar
            </button>
          </div>
        }
      />

      <div className="flex items-center gap-3 mb-4">
        <span className="text-sm text-gray-500">Status</span>
        <SelectFilter value={status} onChange={setStatus} options={BOOKING_STATUSES} />
        <span className="text-sm text-gray-400">
          {filtered.length} booking{filtered.length === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <Spinner />
      ) : view === "calendar" ? (
        <div className="card">
          <MonthCalendar
            onDayClick={(d) => {
              const list = eventsByDate.get(d.iso);
              if (list?.length) navigate(`/bookings/${list[0].id}`);
            }}
            renderDay={(day) => {
              const list = eventsByDate.get(day.iso) ?? [];
              return list.slice(0, 3).map((b) => (
                <div
                  key={b.id}
                  className="text-[10px] truncate bg-primary-100 text-primary-700 rounded px-1"
                  title={`${b.user?.name ?? ""} · ${b.status}`}
                >
                  {b.user?.name || b.bookingNumber || "Booking"}
                </div>
              ));
            }}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState title="No bookings found" icon="📅" />
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="table-header">Booking #</th>
                  <th className="table-header">Customer</th>
                  <th className="table-header">Service</th>
                  <th className="table-header">Event Date</th>
                  <th className="table-header">Amount</th>
                  <th className="table-header">Type</th>
                  <th className="table-header">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr
                    key={b.id}
                    className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer"
                    onClick={() => navigate(`/bookings/${b.id}`)}
                  >
                    <td className="table-cell font-mono text-xs">
                      {b.bookingNumber || b.id.slice(0, 8)}
                    </td>
                    <td className="table-cell">
                      {b.user?.name || "N/A"}
                      <br />
                      <span className="text-xs text-gray-400">
                        {b.user?.phone}
                      </span>
                    </td>
                    <td className="table-cell">{b.service?.name || "—"}</td>
                    <td className="table-cell">{formatDate(b.eventDate)}</td>
                    <td className="table-cell">
                      {formatCurrency(b.totalAmount)}
                    </td>
                    <td className="table-cell">
                      <span className="badge badge-info">
                        {b.bookingType || b.type || "—"}
                      </span>
                    </td>
                    <td className="table-cell">
                      <StatusBadge status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
