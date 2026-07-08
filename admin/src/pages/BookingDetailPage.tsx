import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import { Loading, Empty } from "../components/States";
import { formatCurrency, formatDateTime, formatDate, statusBadgeClass } from "../utils/format";

export default function BookingDetailPage() {
  const { id } = useParams();
  const [booking, setBooking] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [escrowTxns, setEscrowTxns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [releaseTarget, setReleaseTarget] = useState<any | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await admin.getBooking(id);
      setBooking(res.data.data);
      const [h, e] = await Promise.allSettled([
        admin.getBookingHistory(id),
        admin.getBookingEscrowTransactions(id),
      ]);
      if (h.status === "fulfilled") setHistory(h.value.data.data || []);
      if (e.status === "fulfilled") {
        const d = e.value.data.data;
        setEscrowTxns(Array.isArray(d) ? d : d?.transactions || []);
      }
    } catch {
      toast.error("Failed to load booking");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const releaseMilestone = async () => {
    if (!releaseTarget) return;
    setSubmitting(true);
    try {
      await admin.releaseEscrowMilestone(releaseTarget.id);
      toast.success("Milestone funds released to vendor");
      setReleaseTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Release failed");
    } finally {
      setSubmitting(false);
    }
  };

  const submitRefund = async () => {
    if (!id || !refundReason.trim()) {
      toast.error("A refund reason is required");
      return;
    }
    setSubmitting(true);
    try {
      const amt = refundAmount ? Number(refundAmount) : undefined;
      await admin.refundEscrow(id, refundReason.trim(), amt);
      toast.success("Refund processed");
      setRefundOpen(false);
      setRefundReason("");
      setRefundAmount("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Refund failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loading />;
  if (!booking) return <Empty message="Booking not found" icon="📅" />;

  const milestones = booking.paymentMilestones || [];

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <Link to="/bookings" className="text-primary-600 hover:text-primary-800 text-sm">
          &larr; Back to Bookings
        </Link>
        <div className="flex items-center gap-2">
          <span className={`badge ${statusBadgeClass(booking.status)}`}>{booking.status}</span>
          <button onClick={() => { setRefundOpen(true); setRefundReason(""); setRefundAmount(""); }} className="btn-danger text-sm">
            Refund
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="card">
            <h2 className="text-xl font-bold text-gray-900 mb-4">{booking.bookingNumber}</h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Detail label="Customer" value={booking.user?.name} />
              <Detail label="Customer Phone" value={booking.user?.phone} />
              <Detail label="Vendor" value={booking.vendor?.businessName} />
              <Detail label="Service" value={booking.service?.name} />
              <Detail label="Service Type" value={booking.serviceType} />
              <Detail label="Booking Type" value={booking.bookingType} />
              <Detail label="Event Type" value={booking.eventType} />
              <Detail label="Event Date" value={formatDate(booking.eventDate)} />
              <Detail label="Event Time" value={booking.eventTime} />
              <Detail label="Guest Count" value={booking.guestCount ? String(booking.guestCount) : "N/A"} />
              <Detail label="Payment Status" value={booking.paymentStatus} />
              <Detail label="Payment Method" value={booking.paymentMethod} />
            </div>
            {booking.specialRequests && (
              <div className="mt-4">
                <span className="text-gray-500 text-sm">Special Requests</span>
                <p className="mt-1 text-sm">{booking.specialRequests}</p>
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Payment Milestones & Escrow</h3>
            {milestones.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="table-header">Step</th>
                      <th className="table-header">Name</th>
                      <th className="table-header">Amount</th>
                      <th className="table-header">Due</th>
                      <th className="table-header">Status</th>
                      <th className="table-header">Escrow</th>
                    </tr>
                  </thead>
                  <tbody>
                    {milestones.map((m: any) => (
                      <tr key={m.id} className="border-b border-gray-100">
                        <td className="table-cell">{m.step}</td>
                        <td className="table-cell">{m.name}</td>
                        <td className="table-cell">{formatCurrency(m.amount)}</td>
                        <td className="table-cell text-gray-500">{formatDate(m.dueDate)}</td>
                        <td className="table-cell">
                          <span className={`badge ${statusBadgeClass(m.status)}`}>{m.status}</span>
                        </td>
                        <td className="table-cell">
                          {m.status === "PAID" ? (
                            <button onClick={() => setReleaseTarget(m)} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                              Release
                            </button>
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-gray-500">No milestones for this booking.</p>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Escrow Ledger</h3>
            {escrowTxns.length > 0 ? (
              <div className="space-y-2">
                {escrowTxns.map((t: any) => (
                  <div key={t.id} className="flex items-center justify-between py-2 border-b border-gray-100 text-sm">
                    <div>
                      <span className="font-medium">{t.transactionType || t.type}</span>
                      <span className="text-gray-500 ml-2">{t.description}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span>{formatCurrency(t.amount)}</span>
                      <span className={`badge ${statusBadgeClass(t.status)}`}>{t.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No escrow transactions recorded.</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Amount Breakdown</h3>
            <Row label="Base" value={formatCurrency(booking.baseAmount)} />
            <Row label="Discount" value={`- ${formatCurrency(booking.discountAmount)}`} />
            <Row label="Tax" value={formatCurrency(booking.taxAmount)} />
            <Row label="Platform Fee" value={formatCurrency(booking.platformFee)} />
            <div className="border-t border-gray-200 mt-2 pt-2">
              <Row label="Total" value={formatCurrency(booking.totalAmount)} bold />
            </div>
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">History</h3>
            {history.length > 0 ? (
              <ol className="relative border-l border-gray-200 ml-2 space-y-4">
                {history.map((h: any) => (
                  <li key={h.id} className="ml-4">
                    <span className="absolute -left-1.5 w-3 h-3 bg-primary-500 rounded-full" />
                    <p className="text-sm font-medium text-gray-900">{(h.action || "").replace(/_/g, " ")}</p>
                    <p className="text-xs text-gray-500">{formatDateTime(h.createdAt)}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-gray-500">No history recorded.</p>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={!!releaseTarget}
        title="Release escrow funds"
        onClose={() => setReleaseTarget(null)}
        footer={
          <>
            <button onClick={() => setReleaseTarget(null)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={releaseMilestone} className="btn-primary" disabled={submitting}>
              {submitting ? "Releasing..." : "Confirm Release"}
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600">
          Release escrowed funds for milestone <strong>{releaseTarget?.name}</strong> ({formatCurrency(releaseTarget?.amount)})
          to the vendor, net of commission, GST and TDS. This cannot be undone.
        </p>
      </Modal>

      <Modal
        open={refundOpen}
        title="Refund booking"
        onClose={() => setRefundOpen(false)}
        footer={
          <>
            <button onClick={() => setRefundOpen(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submitRefund} className="btn-danger" disabled={submitting}>
              {submitting ? "Processing..." : "Process Refund"}
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600 mb-3">
          Refund the customer from escrowed funds. Leave amount blank to use the cancellation-policy amount.
        </p>
        <label className="block text-sm font-medium text-gray-700 mb-1">Amount (optional)</label>
        <input
          type="number"
          className="input-field mb-3"
          placeholder="e.g. 5000"
          value={refundAmount}
          onChange={(e) => setRefundAmount(e.target.value)}
        />
        <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
        <textarea className="input-field" rows={3} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} />
      </Modal>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <span className="text-gray-500">{label}</span>
      <p className="font-medium text-gray-900">{value || "N/A"}</p>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between py-1 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className={bold ? "font-bold text-gray-900" : "text-gray-700"}>{value}</span>
    </div>
  );
}
