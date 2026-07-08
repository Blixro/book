import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { CalendarDays, Users, Clock, Pencil, XCircle, Star, MessageCircle, Phone, FileText, Download } from "lucide-react";
import { bookingsApi } from "../services/api";
import { apiErrorMessage, formatCurrency, formatDate, formatDateTime, statusBadgeClass } from "../utils/format";
import ReviewForm from "../components/ReviewForm";
import type { Booking, BookingHistoryEntry } from "../types";

/** Booking detail: timeline, milestone status, modification + cancellation (52.3). */
export default function BookingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [history, setHistory] = useState<BookingHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModify, setShowModify] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [showReview, setShowReview] = useState(false);

  const load = () => {
    if (!id) return;
    setLoading(true);
    bookingsApi
      .getById(id)
      .then((b) => {
        setBooking(b);
        return bookingsApi.getHistory(id).catch(() => [] as BookingHistoryEntry[]);
      })
      .then((h) => setHistory(h ?? []))
      .catch((err) => toast.error(apiErrorMessage(err, "Could not load booking")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <div className="text-center py-16 text-gray-500">Loading...</div>;
  if (!booking) return <div className="text-center py-16 text-gray-500">Booking not found</div>;

  const milestones = booking.milestones || [];
  const canModify = booking.status === "PENDING" || booking.status === "CONFIRMED";
  const canCancel = booking.status === "PENDING" || booking.status === "CONFIRMED";
  const canReview = booking.status === "COMPLETED";
  const nextPayable = milestones.find((m) => m.status === "PENDING" || m.status === "OVERDUE");

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <Link to="/my-bookings" className="text-primary-600 hover:text-primary-800 text-sm mb-4 inline-block">
        &larr; My Bookings
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{booking.vendor?.businessName || "Booking"}</h1>
          <p className="text-gray-500">
            {booking.service?.name}
            {booking.bookingNumber && <span className="ml-2 text-gray-400">#{booking.bookingNumber}</span>}
          </p>
        </div>
        <span className={`badge ${statusBadgeClass(booking.status)}`}>{booking.status}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Event details */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Event Details</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <Detail icon={<CalendarDays size={15} />} label="Date" value={formatDate(booking.eventDate)} />
              <Detail icon={<Clock size={15} />} label="Time" value={booking.eventTime || "-"} />
              <Detail icon={<Users size={15} />} label="Guests" value={String(booking.guestCount ?? "-")} />
              <Detail label="Event Type" value={booking.eventType || "-"} />
              <Detail label="Booking Type" value={booking.bookingType || "-"} />
              <Detail label="Payment" value={booking.paymentStatus || "-"} />
            </div>
            {booking.specialRequests && (
              <div className="mt-4 text-sm">
                <p className="text-gray-500">Special Requests</p>
                <p className="text-gray-800">{booking.specialRequests}</p>
              </div>
            )}
          </section>

          {/* Milestones */}
          <section className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Payment Milestones</h2>
              {nextPayable && (
                <Link
                  to={`/bookings/${booking.id}/pay?milestoneId=${nextPayable.id}`}
                  className="btn-primary py-1.5 text-sm"
                >
                  Pay {formatCurrency(nextPayable.amount)}
                </Link>
              )}
            </div>
            {milestones.length === 0 ? (
              <p className="text-sm text-gray-500">No milestones for this booking.</p>
            ) : (
              <ol className="space-y-3">
                {milestones.map((m) => (
                  <li key={m.id} className="flex items-center justify-between border border-gray-100 rounded-lg p-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                          m.status === "PAID"
                            ? "bg-green-100 text-green-700"
                            : m.status === "OVERDUE"
                              ? "bg-red-100 text-red-700"
                              : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {m.step}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {m.name} <span className="text-gray-400">({m.percentage}%)</span>
                        </p>
                        <p className="text-xs text-gray-500">
                          Due {formatDate(m.dueDate)}
                          {m.paidAt && ` · Paid ${formatDate(m.paidAt)}`}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">{formatCurrency(m.amount)}</p>
                      <span className={`badge ${statusBadgeClass(m.status)}`}>{m.status}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Timeline */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Booking Timeline</h2>
            {history.length === 0 ? (
              <p className="text-sm text-gray-500">No activity recorded yet.</p>
            ) : (
              <ol className="relative border-l border-gray-200 ml-2 space-y-5">
                {history.map((h) => (
                  <li key={h.id} className="ml-5">
                    <span className="absolute -left-[7px] w-3.5 h-3.5 rounded-full bg-primary-500 border-2 border-white" />
                    <p className="text-sm font-medium text-gray-900">{h.action}</p>
                    {(h.fromStatus || h.toStatus) && (
                      <p className="text-xs text-gray-500">
                        {h.fromStatus ? `${h.fromStatus} → ` : ""}
                        {h.toStatus}
                      </p>
                    )}
                    {h.note && <p className="text-xs text-gray-600 mt-0.5">{h.note}</p>}
                    <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(h.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {showReview && (
            <section className="card">
              <ReviewForm
                bookingId={booking.id}
                onSubmitted={() => {
                  setShowReview(false);
                  toast.success("Review submitted");
                }}
                onClose={() => setShowReview(false)}
              />
            </section>
          )}
        </div>

        {/* Sidebar: summary + actions */}
        <div className="space-y-6">
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Payment Summary</h2>
            <dl className="space-y-2 text-sm">
              <Summary label="Base amount" value={formatCurrency(booking.baseAmount)} />
              {booking.discountAmount ? <Summary label="Discount" value={`- ${formatCurrency(booking.discountAmount)}`} /> : null}
              <Summary label="Taxes" value={formatCurrency(booking.taxAmount)} />
              <Summary label="Platform fee" value={formatCurrency(booking.platformFee)} />
              <div className="flex justify-between border-t border-gray-200 pt-2 font-bold">
                <dt>Total</dt>
                <dd className="text-primary-600">{formatCurrency(booking.totalAmount)}</dd>
              </div>
              <Summary label="Paid" value={formatCurrency(booking.paidAmount)} />
            </dl>
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">Vendor & Support</h2>
            <p className="text-sm text-gray-600">
              {booking.vendor?.businessName || "Vendor"}
              {booking.vendor?.city ? ` · ${booking.vendor.city}` : ""}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Link
                to={`/chat/${booking.id}`}
                className="btn-secondary inline-flex items-center justify-center gap-1.5 text-sm"
              >
                <MessageCircle size={15} /> Chat
              </Link>
              <button
                onClick={() => toast("Vendor's direct number is shared after advance payment.")}
                className="btn-secondary inline-flex items-center justify-center gap-1.5 text-sm"
              >
                <Phone size={15} /> Call
              </button>
            </div>
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <FileText size={18} /> Agreement
            </h2>
            <p className="text-sm text-gray-500">
              Your booking agreement is generated automatically once the advance is paid.
            </p>
            <button
              onClick={() => downloadAgreement(booking)}
              className="btn-outline w-full inline-flex items-center justify-center gap-1.5"
            >
              <Download size={16} /> Download Agreement
            </button>
          </section>

          <section className="card space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">Actions</h2>
            {canModify && (
              <button onClick={() => setShowModify(true)} className="btn-secondary w-full inline-flex items-center justify-center gap-2">
                <Pencil size={16} /> Modify Booking
              </button>
            )}
            {canReview && (
              <button onClick={() => setShowReview(true)} className="btn-primary w-full inline-flex items-center justify-center gap-2">
                <Star size={16} /> Write a Review
              </button>
            )}
            {canCancel && (
              <button
                onClick={() => setShowCancel(true)}
                className="btn-outline w-full inline-flex items-center justify-center gap-2 !border-red-400 !text-red-600 hover:!bg-red-50"
              >
                <XCircle size={16} /> Cancel Booking
              </button>
            )}
            {!canModify && !canCancel && !canReview && (
              <p className="text-sm text-gray-500">No actions available for this booking.</p>
            )}
          </section>
        </div>
      </div>

      {showModify && (
        <ModifyModal
          booking={booking}
          onClose={() => setShowModify(false)}
          onSaved={() => {
            setShowModify(false);
            load();
          }}
        />
      )}
      {showCancel && (
        <CancelModal
          bookingId={booking.id}
          onClose={() => setShowCancel(false)}
          onCancelled={() => {
            setShowCancel(false);
            toast.success("Cancellation requested");
            navigate("/my-bookings");
          }}
        />
      )}
    </div>
  );
}

function downloadAgreement(booking: Booking) {
  const ref = booking.bookingNumber || booking.id;
  const ms = (booking.milestones || [])
    .map((m) => `<li>${m.name} (${m.percentage}%) — ${formatCurrency(m.amount)}, due ${formatDate(m.dueDate)} [${m.status}]</li>`)
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Agreement ${ref}</title>
  <style>body{font-family:Inter,Arial,sans-serif;color:#0f172a;padding:32px;max-width:760px;margin:auto;line-height:1.6}
  h1{color:#4f46e5}h2{margin-top:24px;font-size:16px}.muted{color:#64748b}</style></head><body>
  <h1>ApnaDemand — Booking Agreement</h1>
  <p class="muted">Booking #${ref} · Generated ${new Date().toLocaleDateString("en-IN")}</p>
  <h2>Parties</h2>
  <p>Customer and <b>${booking.vendor?.businessName ?? "Vendor"}</b>${booking.vendor?.city ? `, ${booking.vendor.city}` : ""}.</p>
  <h2>Event</h2>
  <p>${booking.eventType ?? "-"} on ${formatDate(booking.eventDate)} at ${booking.eventTime ?? "-"} for ${
    booking.guestCount ?? "-"
  } guests.</p>
  <h2>Financials</h2>
  <p>Total contract value: <b>${formatCurrency(booking.totalAmount)}</b> (incl. taxes & platform fee). Paid so far: ${formatCurrency(
    booking.paidAmount
  )}.</p>
  <h2>Payment Milestones</h2><ul>${ms}</ul>
  <h2>Terms</h2>
  <p class="muted">Payments are held in escrow and released to the vendor on service delivery. Cancellations follow the vendor's published policy. This document is a system-generated summary of the booking.</p>
  </body></html>`;
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ApnaDemand-Agreement-${ref}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function Detail({ icon, label, value }: { icon?: React.ReactNode; label: string; value: string }) {
  return (
    <div>
      <p className="text-gray-500 inline-flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p className="text-gray-900 font-medium mt-0.5">{value}</p>
    </div>
  );
}

function Summary({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-gray-800">{value}</dd>
    </div>
  );
}

function ModifyModal({
  booking,
  onClose,
  onSaved,
}: {
  booking: Booking;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [eventDate, setEventDate] = useState(booking.eventDate ? booking.eventDate.split("T")[0] : "");
  const [eventTime, setEventTime] = useState(booking.eventTime || "Evening");
  const [guestCount, setGuestCount] = useState(booking.guestCount ?? 0);
  const [specialRequests, setSpecialRequests] = useState(booking.specialRequests || "");
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await bookingsApi.modify(booking.id, {
        eventDate: eventDate ? new Date(eventDate).toISOString() : undefined,
        eventTime,
        guestCount,
        specialRequests: specialRequests.trim() || undefined,
      });
      toast.success("Booking updated");
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update booking"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Modify Booking" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="label">Event Date</label>
          <input type="date" className="input-field" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
        </div>
        <div>
          <label className="label">Time Slot</label>
          <select className="input-field" value={eventTime} onChange={(e) => setEventTime(e.target.value)}>
            {["Morning", "Afternoon", "Evening", "Night"].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Guests</label>
          <input
            type="number"
            min={1}
            className="input-field"
            value={guestCount}
            onChange={(e) => setGuestCount(Number(e.target.value) || 0)}
          />
        </div>
        <div>
          <label className="label">Special Requests</label>
          <textarea
            className="input-field"
            rows={3}
            value={specialRequests}
            onChange={(e) => setSpecialRequests(e.target.value)}
          />
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" className="btn-primary flex-1" disabled={saving}>
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CancelModal({
  bookingId,
  onClose,
  onCancelled,
}: {
  bookingId: string;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Please provide a reason");
      return;
    }
    setSubmitting(true);
    try {
      await bookingsApi.cancel(bookingId, reason.trim());
      onCancelled();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not cancel booking"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Cancel Booking" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-600">
          Cancellation may be subject to the vendor's cancellation policy. Refunds are processed per policy terms.
        </p>
        <div>
          <label className="label">Reason for cancellation</label>
          <textarea
            className="input-field"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Tell us why you're cancelling..."
            required
          />
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Keep Booking
          </button>
          <button
            type="submit"
            className="btn-primary flex-1 !bg-red-500 hover:!bg-red-600"
            disabled={submitting}
          >
            {submitting ? "Cancelling..." : "Confirm Cancellation"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-gray-900 mb-4">{title}</h3>
        {children}
      </div>
    </div>
  );
}
