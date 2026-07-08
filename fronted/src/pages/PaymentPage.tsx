import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { QRCode } from "antd";
import {
  CheckCircle2,
  XCircle,
  CreditCard,
  Loader2,
  Download,
  Share2,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { bookingsApi, paymentsApi } from "../services/api";
import { openRazorpayCheckout } from "../utils/razorpay";
import { useAppSelector } from "../store/hooks";
import { apiErrorMessage, formatCurrency, formatDate, statusBadgeClass } from "../utils/format";
import type { Booking, PaymentMilestone } from "../types";

type Phase = "loading" | "select" | "processing" | "success" | "failure";

/** Payment page with Razorpay modal, success/failure handling, confirmation (52.2). */
export default function PaymentPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user);

  const [booking, setBooking] = useState<Booking | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>(params.get("milestoneId") || "");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBooking = () => {
    if (!id) return;
    bookingsApi
      .getById(id)
      .then((b) => {
        setBooking(b);
        const pending = (b.milestones || []).find((m) => m.status === "PENDING" || m.status === "OVERDUE");
        setSelectedMilestoneId((cur) => cur || pending?.id || "");
        setPhase("select");
      })
      .catch((err) => {
        setErrorMsg(apiErrorMessage(err, "Could not load booking"));
        setPhase("failure");
      });
  };

  useEffect(() => {
    loadBooking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const milestones = booking?.milestones || [];
  const selectedMilestone = useMemo<PaymentMilestone | undefined>(
    () => milestones.find((m) => m.id === selectedMilestoneId),
    [milestones, selectedMilestoneId]
  );

  const pay = async () => {
    if (!booking || !selectedMilestone) {
      toast.error("Select a milestone to pay");
      return;
    }
    setPhase("processing");
    setErrorMsg(null);
    try {
      const order = await paymentsApi.createOrder({
        bookingId: booking.id,
        milestoneId: selectedMilestone.id,
      });

      const handshake = await openRazorpayCheckout({
        key: order.keyId,
        amount: Math.round(order.amount * 100),
        currency: order.currency || "INR",
        name: "ApnaDemand",
        description: `${selectedMilestone.name} - ${booking.vendor?.businessName ?? "Booking"}`,
        order_id: order.razorpayOrderId,
        prefill: {
          name: user?.name,
          email: user?.email,
          contact: user?.phone,
        },
        notes: { bookingId: booking.id, milestoneId: selectedMilestone.id },
        theme: { color: "#6366f1" },
      });

      await paymentsApi.verify({
        paymentId: order.paymentId,
        razorpayOrderId: handshake.razorpay_order_id,
        razorpayPaymentId: handshake.razorpay_payment_id,
        razorpaySignature: handshake.razorpay_signature,
      });

      toast.success("Payment successful!");
      loadBooking();
      setPhase("success");
    } catch (err) {
      const reason = (err as Error)?.message;
      if (reason === "dismissed") {
        toast("Payment cancelled");
        setPhase("select");
        return;
      }
      if (reason === "unavailable") {
        setErrorMsg("Payment gateway could not be loaded. Please check your connection and try again.");
      } else {
        setErrorMsg(apiErrorMessage(err, "Payment failed. No amount was charged."));
      }
      setPhase("failure");
    }
  };

  if (phase === "loading") return <div className="text-center py-16 text-gray-500">Loading...</div>;

  if (phase === "success") {
    const ref = booking?.bookingNumber || booking?.id || "";
    return (
      <div className="max-w-lg mx-auto px-4 py-8">
        <div className="card text-center animate-fade-in">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
            style={{ backgroundImage: "var(--success-gradient)" }}
          >
            <CheckCircle2 size={34} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Payment Successful!</h1>
          <p className="text-gray-500 mt-1">🎉 Your booking is confirmed.</p>

          {/* QR ticket */}
          <div className="mt-5 inline-flex flex-col items-center gap-2 bg-gray-50 rounded-2xl px-6 py-5">
            <QRCode value={`APNADEMAND:${ref}`} size={132} bordered={false} />
            <p className="text-xs text-gray-500">Show this at check-in</p>
            {ref && <p className="text-sm font-semibold text-gray-900">Booking #{ref}</p>}
          </div>

          {/* Details */}
          <div className="border border-gray-200 rounded-xl p-4 mt-5 text-left text-sm space-y-1.5">
            <Row label="Vendor" value={booking?.vendor?.businessName} />
            <Row label="Event" value={`${booking?.eventType ?? "-"} · ${formatDate(booking?.eventDate)}`} />
            {booking?.guestCount != null && <Row label="Guests" value={`${booking.guestCount}`} />}
            <Row label="Total amount" value={formatCurrency(booking?.totalAmount)} />
            <Row label="Paid so far" value={formatCurrency(booking?.paidAmount)} />
          </div>

          {/* Milestone tracker */}
          {milestones.length > 0 && (
            <div className="border border-gray-200 rounded-xl p-4 mt-4 text-left">
              <p className="text-sm font-semibold text-gray-900 mb-2">Milestone Tracker</p>
              <ol className="space-y-2">
                {milestones.map((m) => (
                  <li key={m.id} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-gray-700">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                          m.status === "PAID" ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {m.status === "PAID" ? "✓" : m.step}
                      </span>
                      {m.name}
                    </span>
                    <span className="text-gray-900 font-medium">{formatCurrency(m.amount)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* What's next */}
          <div className="bg-primary-50 rounded-xl p-4 mt-4 text-left text-sm">
            <p className="font-semibold text-gray-900 mb-1">What's next</p>
            <ul className="space-y-1 list-disc list-inside text-gray-600">
              <li>Carry a valid ID proof for your event/check-in.</li>
              <li>Vendor contact will be shared on your booking page.</li>
              <li>Remaining milestones can be paid anytime before due dates.</li>
            </ul>
          </div>

          <p className="text-[11px] text-gray-400 mt-3 flex items-center gap-1.5 justify-center">
            <ShieldCheck size={13} /> Funds held safely in escrow until service delivery.
          </p>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-3 mt-5">
            <button onClick={() => downloadInvoice(booking)} className="btn-secondary inline-flex items-center justify-center gap-1.5">
              <Download size={16} /> Invoice
            </button>
            <button onClick={() => shareWhatsApp(booking)} className="btn-secondary inline-flex items-center justify-center gap-1.5">
              <Share2 size={16} /> Share
            </button>
            <Link to={`/bookings/${booking?.id}`} className="btn-primary text-center">
              View Booking
            </Link>
            <Link to="/my-bookings" className="btn-outline text-center">
              My Bookings
            </Link>
          </div>
          <Link to="/support" className="mt-4 text-sm text-primary-600 inline-flex items-center justify-center gap-1.5">
            <Phone size={14} /> Need help? Contact support
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "failure") {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="card text-center">
          <XCircle size={56} className="text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900">Payment Failed</h1>
          <p className="text-gray-500 mt-1">{errorMsg || "Something went wrong with your payment."}</p>
          <div className="flex gap-3 mt-6">
            <button onClick={() => setPhase("select")} className="btn-primary flex-1">
              Try Again
            </button>
            <Link to="/my-bookings" className="btn-secondary flex-1 text-center">
              My Bookings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Complete Payment</h1>
      <p className="text-gray-500 mb-6">
        {booking?.vendor?.businessName} · {booking?.eventType} · {formatDate(booking?.eventDate)}
      </p>

      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Select a Milestone</h2>
        {milestones.length === 0 ? (
          <p className="text-sm text-gray-500">No payment milestones found for this booking.</p>
        ) : (
          <div className="space-y-2">
            {milestones.map((m) => {
              const payable = m.status === "PENDING" || m.status === "OVERDUE";
              return (
                <label
                  key={m.id}
                  className={`flex items-center justify-between border rounded-lg px-3 py-3 ${
                    !payable
                      ? "border-gray-100 bg-gray-50 opacity-70"
                      : selectedMilestoneId === m.id
                        ? "border-primary-400 bg-primary-50 cursor-pointer"
                        : "border-gray-200 cursor-pointer hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="milestone"
                      disabled={!payable}
                      checked={selectedMilestoneId === m.id}
                      onChange={() => setSelectedMilestoneId(m.id)}
                    />
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {m.name} <span className="text-gray-400">({m.percentage}%)</span>
                      </p>
                      <p className="text-xs text-gray-500">Due {formatDate(m.dueDate)}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900">{formatCurrency(m.amount)}</p>
                    <span className={`badge ${statusBadgeClass(m.status)}`}>{m.status}</span>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        {selectedMilestone && (
          <div className="mt-5 border-t border-gray-100 pt-4">
            <div className="flex justify-between text-base font-bold">
              <span>Amount to pay</span>
              <span className="text-primary-600">{formatCurrency(selectedMilestone.amount)}</span>
            </div>
          </div>
        )}

        <button
          onClick={pay}
          className="btn-primary w-full py-3 mt-5 inline-flex items-center justify-center gap-2"
          disabled={phase === "processing" || !selectedMilestone}
        >
          {phase === "processing" ? (
            <>
              <Loader2 size={18} className="animate-spin" /> Processing...
            </>
          ) : (
            <>
              <CreditCard size={18} /> Pay {selectedMilestone ? formatCurrency(selectedMilestone.amount) : ""}
            </>
          )}
        </button>
        <p className="text-xs text-gray-400 text-center mt-2">Secured by Razorpay</p>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900 text-right">{value}</span>
    </div>
  );
}

/** Build a printable HTML invoice and trigger a client-side download. */
function downloadInvoice(booking: Booking | null) {
  if (!booking) return;
  const ref = booking.bookingNumber || booking.id;
  const rows = (booking.milestones || [])
    .map(
      (m) =>
        `<tr><td>${m.name} (${m.percentage}%)</td><td>${m.status}</td><td style="text-align:right">${formatCurrency(
          m.amount
        )}</td></tr>`
    )
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${ref}</title>
  <style>body{font-family:Inter,Arial,sans-serif;color:#0f172a;padding:32px;max-width:720px;margin:auto}
  h1{color:#4f46e5;margin:0 0 4px}.muted{color:#64748b}table{width:100%;border-collapse:collapse;margin-top:16px}
  td,th{padding:8px 4px;border-bottom:1px solid #e2e8f0;font-size:14px;text-align:left}
  .total{font-weight:800;font-size:18px;color:#4f46e5}.box{background:#f8fafc;border-radius:12px;padding:16px;margin-top:16px}</style>
  </head><body>
  <h1>ApnaDemand</h1><p class="muted">Tax Invoice / Booking Receipt</p>
  <div class="box"><b>Booking #${ref}</b><br/>
  Vendor: ${booking.vendor?.businessName ?? "-"}<br/>
  Event: ${booking.eventType ?? "-"} on ${formatDate(booking.eventDate)}<br/>
  Guests: ${booking.guestCount ?? "-"}</div>
  <table><tr><th>Description</th><th>Status</th><th style="text-align:right">Amount</th></tr>${rows}</table>
  <table><tr><td>Base amount</td><td></td><td style="text-align:right">${formatCurrency(booking.baseAmount)}</td></tr>
  <tr><td>Taxes</td><td></td><td style="text-align:right">${formatCurrency(booking.taxAmount)}</td></tr>
  <tr><td>Platform fee</td><td></td><td style="text-align:right">${formatCurrency(booking.platformFee)}</td></tr>
  <tr><td class="total">Total</td><td></td><td style="text-align:right" class="total">${formatCurrency(
    booking.totalAmount
  )}</td></tr>
  <tr><td>Paid so far</td><td></td><td style="text-align:right">${formatCurrency(booking.paidAmount)}</td></tr></table>
  <p class="muted" style="margin-top:24px">Thank you for booking with ApnaDemand. Payment is held in escrow until service delivery.</p>
  </body></html>`;
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ApnaDemand-Invoice-${ref}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Open WhatsApp with a pre-filled booking confirmation message. */
function shareWhatsApp(booking: Booking | null) {
  if (!booking) return;
  const ref = booking.bookingNumber || booking.id;
  const text = `✅ Booking confirmed on ApnaDemand!\nBooking #${ref}\n${
    booking.vendor?.businessName ?? ""
  }\n${booking.eventType ?? "Event"} on ${formatDate(booking.eventDate)}\nAmount paid: ${formatCurrency(
    booking.paidAmount
  )}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
}
