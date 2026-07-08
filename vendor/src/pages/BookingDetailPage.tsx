import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { bookingApi } from "../services/api";
import { formatCurrency, formatDate, formatDateTime } from "../utils/format";
import {
  PageHeader,
  Spinner,
  StatusBadge,
  Modal,
  Field,
} from "../components/ui";
import type { Booking, PaymentMilestone } from "../types";

interface HistoryEntry {
  id: string;
  action: string;
  createdAt: string;
  newValues?: Record<string, unknown>;
}

// Next status options per current status (vendor-facing transitions).
const NEXT_STATUS: Record<string, string[]> = {
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED"],
};

export default function BookingDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [b, h] = await Promise.allSettled([
        bookingApi.get(id),
        bookingApi.history(id),
      ]);
      if (b.status === "fulfilled") setBooking(b.value.data.data);
      if (h.status === "fulfilled") setHistory(h.value.data.data ?? []);
    } catch {
      toast.error("Failed to load booking");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const accept = async () => {
    setBusy(true);
    try {
      await bookingApi.accept(id, note || undefined);
      toast.success("Booking accepted");
      setNote("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to accept");
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (!reason.trim()) {
      toast.error("Please provide a reason");
      return;
    }
    setBusy(true);
    try {
      await bookingApi.reject(id, reason);
      toast.success("Booking rejected");
      setRejectOpen(false);
      setReason("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to reject");
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (status: string) => {
    setBusy(true);
    try {
      await bookingApi.updateStatus(id, status, note || undefined);
      toast.success(`Marked ${status.toLowerCase()}`);
      setNote("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;
  if (!booking)
    return (
      <div className="card text-center py-12">
        Booking not found.{" "}
        <button className="text-primary-600" onClick={() => navigate("/bookings")}>
          Back
        </button>
      </div>
    );

  const milestones: PaymentMilestone[] =
    booking.paymentMilestones ?? booking.milestones ?? [];
  const bookingType = booking.bookingType || booking.type;
  const isPendingRequest =
    bookingType === "REQUEST" && booking.status === "PENDING";
  const nextStatuses = NEXT_STATUS[booking.status] ?? [];

  return (
    <div>
      <PageHeader
        title={`Booking ${booking.bookingNumber || ""}`}
        subtitle={booking.service?.name}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={booking.status} />
            <button className="btn-secondary" onClick={() => navigate("/bookings")}>
              Back
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Event details */}
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">Event Details</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Detail label="Event Type" value={booking.eventType || "—"} />
              <Detail label="Event Date" value={formatDate(booking.eventDate)} />
              <Detail label="Event Time" value={booking.eventTime || "—"} />
              <Detail label="Guests" value={String(booking.guestCount ?? "—")} />
              <Detail label="Booking Type" value={bookingType || "—"} />
              <Detail
                label="Payment Status"
                value={booking.paymentStatus || "—"}
              />
            </div>
            {booking.specialRequests && (
              <div className="mt-4">
                <p className="text-sm text-gray-500">Special Requests</p>
                <p className="text-sm text-gray-800">{booking.specialRequests}</p>
              </div>
            )}
          </div>

          {/* Pricing */}
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">Pricing</h3>
            <div className="space-y-2 text-sm">
              <Row label="Base Amount" value={formatCurrency(booking.baseAmount)} />
              <Row
                label="Discount"
                value={`- ${formatCurrency(booking.discountAmount)}`}
              />
              <Row label="Tax" value={formatCurrency(booking.taxAmount)} />
              <Row
                label="Platform Fee"
                value={formatCurrency(booking.platformFee)}
              />
              <div className="border-t border-gray-200 pt-2 flex justify-between font-semibold">
                <span>Total</span>
                <span>{formatCurrency(booking.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Milestones */}
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">
              Payment Milestones
            </h3>
            {milestones.length === 0 ? (
              <p className="text-sm text-gray-500">No milestones.</p>
            ) : (
              <div className="space-y-2">
                {milestones.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between border border-gray-100 rounded-lg p-3"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        Step {m.step}: {m.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {m.percentage}% · Due {formatDate(m.dueDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">
                        {formatCurrency(m.amount)}
                      </p>
                      <StatusBadge status={m.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* History */}
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">History</h3>
            {history.length === 0 ? (
              <p className="text-sm text-gray-500">No history yet.</p>
            ) : (
              <ol className="space-y-3">
                {history.map((h) => (
                  <li key={h.id} className="flex gap-3 text-sm">
                    <span className="w-2 h-2 rounded-full bg-primary-500 mt-1.5" />
                    <div>
                      <p className="font-medium text-gray-800">
                        {h.action.replace(/_/g, " ")}
                      </p>
                      <p className="text-xs text-gray-400">
                        {formatDateTime(h.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        {/* Sidebar: customer + actions */}
        <div className="space-y-6">
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">Customer</h3>
            <p className="font-medium">{booking.user?.name || "—"}</p>
            {booking.user?.phone && (
              <a
                href={`tel:${booking.user.phone}`}
                className="block text-sm text-primary-600 mt-1"
              >
                📞 {booking.user.phone}
              </a>
            )}
            {booking.user?.email && (
              <a
                href={`mailto:${booking.user.email}`}
                className="block text-sm text-primary-600 mt-1"
              >
                ✉️ {booking.user.email}
              </a>
            )}
          </div>

          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">Actions</h3>
            <Field label="Note to customer (optional)">
              <textarea
                className="input-field"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note for this update"
              />
            </Field>

            <div className="space-y-2 mt-3">
              {isPendingRequest && (
                <>
                  <button
                    className="btn-primary w-full"
                    onClick={accept}
                    disabled={busy}
                  >
                    Accept Request
                  </button>
                  <button
                    className="btn-danger w-full"
                    onClick={() => setRejectOpen(true)}
                    disabled={busy}
                  >
                    Reject Request
                  </button>
                </>
              )}
              {nextStatuses.map((s) => (
                <button
                  key={s}
                  className={
                    s === "CANCELLED"
                      ? "btn-danger w-full"
                      : "btn-primary w-full"
                  }
                  onClick={() => updateStatus(s)}
                  disabled={busy}
                >
                  Mark {s.replace(/_/g, " ")}
                </button>
              ))}
              {!isPendingRequest && nextStatuses.length === 0 && (
                <p className="text-sm text-gray-500">
                  No actions available for a {booking.status.toLowerCase()}{" "}
                  booking.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={rejectOpen}
        title="Reject Booking Request"
        onClose={() => setRejectOpen(false)}
        size="sm"
      >
        <Field label="Reason" required>
          <textarea
            className="input-field"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2 mt-4">
          <button className="btn-secondary" onClick={() => setRejectOpen(false)}>
            Cancel
          </button>
          <button className="btn-danger" onClick={reject} disabled={busy}>
            Confirm Reject
          </button>
        </div>
      </Modal>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-gray-500">{label}</p>
      <p className="font-medium text-gray-900">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900">{value}</span>
    </div>
  );
}
