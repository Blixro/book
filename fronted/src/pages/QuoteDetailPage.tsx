import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Plus, Trash2, CalendarDays, Users } from "lucide-react";
import { quotesApi } from "../services/api";
import { apiErrorMessage, formatCurrency, formatDate, statusBadgeClass } from "../utils/format";
import type { Quote, QuoteItem, QuoteRequest } from "../types";

/** Quote detail: itemized pricing, history, counter-offer, acceptance (53.1). */
export default function QuoteDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [request, setRequest] = useState<QuoteRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCounter, setShowCounter] = useState(false);
  const [accepting, setAccepting] = useState(false);

  const load = () => {
    if (!id) return;
    setLoading(true);
    quotesApi
      .getById(id)
      .then(setRequest)
      .catch((err) => toast.error(apiErrorMessage(err, "Could not load quote")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const quotes = useMemo(
    () => [...(request?.quotes || [])].sort((a, b) => a.version - b.version),
    [request]
  );
  const latest = quotes[quotes.length - 1];
  const canNegotiate =
    request?.status === "QUOTED" || request?.status === "NEGOTIATING";
  const vendorQuotePending = latest?.issuedBy === "VENDOR" && canNegotiate;

  const accept = async () => {
    if (!request || !latest) return;
    setAccepting(true);
    try {
      const res = await quotesApi.accept(request.id, { quoteId: latest.id });
      toast.success("Quote accepted! Proceed to payment.");
      if (res.booking?.id) navigate(`/bookings/${res.booking.id}/pay`);
      else load();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not accept quote"));
    } finally {
      setAccepting(false);
    }
  };

  if (loading) return <div className="text-center py-16 text-gray-500">Loading...</div>;
  if (!request) return <div className="text-center py-16 text-gray-500">Quote not found</div>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <Link to="/quotes" className="text-primary-600 hover:text-primary-800 text-sm mb-4 inline-block">
        &larr; My Quotes
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{request.vendor?.businessName || "Quote"}</h1>
          <p className="text-gray-500">{request.service?.name}</p>
        </div>
        <span className={`badge ${statusBadgeClass(request.status)}`}>{request.status}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Request summary */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Your Request</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <Field icon={<CalendarDays size={14} />} label="Event Date" value={formatDate(request.eventDate)} />
              <Field icon={<Users size={14} />} label="Guests" value={String(request.guestCount ?? "-")} />
              <Field label="Event Type" value={request.eventType || "-"} />
              {request.budget != null && <Field label="Budget" value={formatCurrency(request.budget)} />}
              {request.expiresAt && <Field label="Expires" value={formatDate(request.expiresAt)} />}
            </div>
            {request.requirements && (
              <p className="text-sm text-gray-600 mt-3 border-t border-gray-100 pt-3">{request.requirements}</p>
            )}
          </section>

          {/* Quote history */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Quote History</h2>
            {quotes.length === 0 ? (
              <p className="text-sm text-gray-500">
                Waiting for the vendor to respond with a quote. You'll be notified when it arrives.
              </p>
            ) : (
              <div className="space-y-5">
                {quotes.map((q) => (
                  <QuoteCard key={q.id} quote={q} isLatest={q.id === latest?.id} />
                ))}
              </div>
            )}
          </section>

          {showCounter && latest && (
            <CounterOfferForm
              requestId={request.id}
              base={latest}
              onClose={() => setShowCounter(false)}
              onSubmitted={() => {
                setShowCounter(false);
                load();
              }}
            />
          )}
        </div>

        {/* Actions */}
        <div className="space-y-6">
          <section className="card sticky top-20 space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">Actions</h2>
            {latest ? (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Latest quote (v{latest.version})</span>
                  <span className="font-bold text-primary-600">{formatCurrency(latest.total)}</span>
                </div>
                {vendorQuotePending && (
                  <>
                    <button onClick={accept} className="btn-primary w-full" disabled={accepting}>
                      {accepting ? "Accepting..." : "Accept Quote"}
                    </button>
                    <button onClick={() => setShowCounter(true)} className="btn-outline w-full">
                      Make Counter-Offer
                    </button>
                  </>
                )}
                {latest.issuedBy === "USER" && canNegotiate && (
                  <p className="text-sm text-gray-500">
                    Your counter-offer was sent. Awaiting the vendor's response.
                  </p>
                )}
                {request.status === "ACCEPTED" && (
                  <p className="text-sm text-green-600">This quote has been accepted.</p>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-500">No quote yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function QuoteCard({ quote, isLatest }: { quote: Quote; isLatest: boolean }) {
  return (
    <div className={`border rounded-lg p-4 ${isLatest ? "border-primary-300" : "border-gray-200"}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-gray-900">Version {quote.version}</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
            by {quote.issuedBy === "VENDOR" ? "Vendor" : "You"}
          </span>
        </div>
        <span className={`badge ${statusBadgeClass(quote.status)}`}>{quote.status}</span>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-gray-400 text-left">
            <th className="font-normal pb-1">Item</th>
            <th className="font-normal pb-1 text-center">Qty</th>
            <th className="font-normal pb-1 text-right">Unit</th>
            <th className="font-normal pb-1 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {quote.items.map((it, i) => (
            <tr key={it.id || i} className="border-t border-gray-50">
              <td className="py-1.5 text-gray-700">
                {it.name}
                {it.description && <span className="block text-xs text-gray-400">{it.description}</span>}
              </td>
              <td className="py-1.5 text-center text-gray-600">{it.quantity}</td>
              <td className="py-1.5 text-right text-gray-600">{formatCurrency(it.unitPrice)}</td>
              <td className="py-1.5 text-right text-gray-800">
                {formatCurrency(it.total ?? it.unitPrice * it.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-3 space-y-1 text-sm border-t border-gray-100 pt-2">
        <Row label="Subtotal" value={formatCurrency(quote.subtotal)} />
        {quote.discount ? <Row label="Discount" value={`- ${formatCurrency(quote.discount)}`} /> : null}
        <Row label="Taxes" value={formatCurrency(quote.taxes)} />
        <div className="flex justify-between font-bold">
          <dt>Total</dt>
          <dd className="text-primary-600">{formatCurrency(quote.total)}</dd>
        </div>
      </dl>
      {quote.notes && <p className="text-xs text-gray-500 mt-2">{quote.notes}</p>}
      {quote.validUntil && (
        <p className="text-xs text-gray-400 mt-1">Valid until {formatDate(quote.validUntil)}</p>
      )}
    </div>
  );
}

function CounterOfferForm({
  requestId,
  base,
  onClose,
  onSubmitted,
}: {
  requestId: string;
  base: Quote;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [items, setItems] = useState<QuoteItem[]>(
    base.items.map((it) => ({
      name: it.name,
      description: it.description,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
    }))
  );
  const [discount, setDiscount] = useState(base.discount || 0);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const updateItem = (idx: number, patch: Partial<QuoteItem>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  const addItem = () =>
    setItems((prev) => [...prev, { name: "", quantity: 1, unitPrice: 0 }]);
  const removeItem = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx));

  const subtotal = items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  const estimatedTotal = Math.max(0, subtotal - discount);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = items.filter((it) => it.name.trim());
    if (cleaned.length === 0) {
      toast.error("Add at least one item");
      return;
    }
    setSubmitting(true);
    try {
      await quotesApi.counter(requestId, {
        items: cleaned.map((it) => ({
          name: it.name.trim(),
          description: it.description?.trim() || undefined,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
        discount: discount || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success("Counter-offer sent");
      onSubmitted();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send counter-offer"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Make a Counter-Offer</h2>
      <form onSubmit={submit} className="space-y-3">
        {items.map((it, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <input
              className="input-field col-span-5 py-1.5"
              placeholder="Item"
              value={it.name}
              onChange={(e) => updateItem(idx, { name: e.target.value })}
            />
            <input
              type="number"
              min={1}
              className="input-field col-span-2 py-1.5"
              placeholder="Qty"
              value={it.quantity}
              onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) || 0 })}
            />
            <input
              type="number"
              min={0}
              className="input-field col-span-3 py-1.5"
              placeholder="Unit ₹"
              value={it.unitPrice}
              onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) || 0 })}
            />
            <span className="col-span-1 text-xs text-gray-500 text-right">
              {formatCurrency(it.quantity * it.unitPrice)}
            </span>
            <button
              type="button"
              onClick={() => removeItem(idx)}
              className="col-span-1 text-gray-400 hover:text-red-500 flex justify-center"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        <button type="button" onClick={addItem} className="text-sm text-primary-600 inline-flex items-center gap-1">
          <Plus size={14} /> Add item
        </button>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
          <label className="text-sm text-gray-600">Discount (₹)</label>
          <input
            type="number"
            min={0}
            className="input-field w-32 py-1.5"
            value={discount}
            onChange={(e) => setDiscount(Number(e.target.value) || 0)}
          />
        </div>
        <div className="flex justify-between text-sm font-bold">
          <span>Your offer total</span>
          <span className="text-primary-600">{formatCurrency(estimatedTotal)}</span>
        </div>

        <div>
          <label className="label">Note to vendor (optional)</label>
          <textarea
            className="input-field"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Explain your counter-offer..."
          />
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" className="btn-primary flex-1" disabled={submitting}>
            {submitting ? "Sending..." : "Send Counter-Offer"}
          </button>
        </div>
      </form>
    </section>
  );
}

function Field({ icon, label, value }: { icon?: React.ReactNode; label: string; value: string }) {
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-gray-800">{value}</dd>
    </div>
  );
}
