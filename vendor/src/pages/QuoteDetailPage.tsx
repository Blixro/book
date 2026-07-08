import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { quoteApi } from "../services/api";
import { formatCurrency, formatDate, formatDateTime } from "../utils/format";
import { PageHeader, Spinner, StatusBadge, Field } from "../components/ui";
import type { Quote, QuoteRequest, QuoteItem } from "../types";

interface LineItem {
  name: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

interface TimelineEntry {
  type?: string;
  label?: string;
  at?: string;
  createdAt?: string;
  version?: number;
}

const blankLine = (): LineItem => ({
  name: "",
  description: "",
  quantity: "1",
  unitPrice: "",
});

export default function QuoteDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState<
    (QuoteRequest & { versions?: Quote[]; timeline?: TimelineEntry[] }) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [lines, setLines] = useState<LineItem[]>([blankLine()]);
  const [discount, setDiscount] = useState("");
  const [taxPercent, setTaxPercent] = useState("18");
  const [validityDays, setValidityDays] = useState("7");
  const [notes, setNotes] = useState("");

  const load = async () => {
    try {
      const res = await quoteApi.getRequest(id);
      setRequest(res.data.data);
    } catch {
      toast.error("Failed to load quote request");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const versions: Quote[] = request?.versions ?? request?.quotes ?? [];
  const latestActive = useMemo(
    () =>
      [...versions]
        .filter((q) => q.status === "ACTIVE")
        .sort((a, b) => b.version - a.version)[0] ?? null,
    [versions]
  );
  // If the customer made the last active offer, the vendor responds with a
  // counter-offer; otherwise they submit a fresh quote.
  const isCounter = latestActive?.issuedBy === "USER";
  const canAcceptCustomerOffer = latestActive?.issuedBy === "USER";

  const totals = useMemo(() => {
    const subtotal = lines.reduce(
      (s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0),
      0
    );
    const disc = Number(discount || 0);
    const taxable = Math.max(0, subtotal - disc);
    const taxes = (taxable * Number(taxPercent || 0)) / 100;
    return { subtotal, disc, taxes, total: taxable + taxes };
  }, [lines, discount, taxPercent]);

  const isTerminal =
    request &&
    ["ACCEPTED", "REJECTED", "EXPIRED"].includes(request.status);

  const setLine = (i: number, k: keyof LineItem, v: string) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, [k]: v } : l)));

  const submit = async () => {
    const items = lines
      .filter((l) => l.name.trim() && Number(l.unitPrice) > 0)
      .map((l) => ({
        name: l.name.trim(),
        description: l.description || undefined,
        quantity: Number(l.quantity || 1),
        unitPrice: Number(l.unitPrice),
      }));
    if (items.length === 0) {
      toast.error("Add at least one line item with a price");
      return;
    }
    const payload = {
      items,
      discount: discount ? Number(discount) : undefined,
      taxPercent: taxPercent ? Number(taxPercent) : undefined,
      validityDays: validityDays ? Number(validityDays) : undefined,
      notes: notes || undefined,
    };
    setBusy(true);
    try {
      if (isCounter) {
        await quoteApi.counter(id, payload);
        toast.success("Counter-offer sent");
      } else {
        await quoteApi.submitQuote(id, payload);
        toast.success("Quote sent");
      }
      setLines([blankLine()]);
      setNotes("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to send quote");
    } finally {
      setBusy(false);
    }
  };

  const acceptCustomerOffer = async () => {
    if (!latestActive) return;
    setBusy(true);
    try {
      await quoteApi.accept(id, { quoteId: latestActive.id });
      toast.success("Offer accepted — booking created");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to accept");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;
  if (!request)
    return (
      <div className="card text-center py-12">
        Quote request not found.{" "}
        <button className="text-primary-600" onClick={() => navigate("/quotes")}>
          Back
        </button>
      </div>
    );

  return (
    <div>
      <PageHeader
        title={`Quote · ${request.user?.name || "Customer"}`}
        subtitle={request.service?.name}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={request.status} />
            <button className="btn-secondary" onClick={() => navigate("/quotes")}>
              Back
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Request details */}
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">Request Details</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Detail label="Event Type" value={request.eventType || "—"} />
              <Detail label="Event Date" value={formatDate(request.eventDate)} />
              <Detail
                label="Guests"
                value={String(request.guestCount ?? "—")}
              />
              <Detail label="Budget" value={formatCurrency(request.budget)} />
            </div>
            {request.requirements && (
              <div className="mt-4">
                <p className="text-sm text-gray-500">Requirements</p>
                <p className="text-sm text-gray-800">{request.requirements}</p>
              </div>
            )}
          </div>

          {/* Quote builder */}
          {!isTerminal && (
            <div className="card">
              <h3 className="font-semibold text-gray-900 mb-3">
                {isCounter ? "Send Counter-offer" : "Build Quote"}
              </h3>
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2 text-xs text-gray-500 font-medium px-1">
                  <span className="col-span-4">Item</span>
                  <span className="col-span-4">Description</span>
                  <span className="col-span-1">Qty</span>
                  <span className="col-span-2">Unit ₹</span>
                  <span className="col-span-1" />
                </div>
                {lines.map((l, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      className="input-field col-span-4"
                      placeholder="e.g. Decoration"
                      value={l.name}
                      onChange={(e) => setLine(i, "name", e.target.value)}
                    />
                    <input
                      className="input-field col-span-4"
                      placeholder="Details"
                      value={l.description}
                      onChange={(e) => setLine(i, "description", e.target.value)}
                    />
                    <input
                      type="number"
                      className="input-field col-span-1"
                      value={l.quantity}
                      onChange={(e) => setLine(i, "quantity", e.target.value)}
                    />
                    <input
                      type="number"
                      className="input-field col-span-2"
                      value={l.unitPrice}
                      onChange={(e) => setLine(i, "unitPrice", e.target.value)}
                    />
                    <button
                      className="col-span-1 text-red-500 text-lg"
                      onClick={() =>
                        setLines((ls) =>
                          ls.length > 1 ? ls.filter((_, idx) => idx !== i) : ls
                        )
                      }
                      aria-label="Remove line"
                    >
                      &times;
                    </button>
                  </div>
                ))}
                <button
                  className="text-primary-600 text-sm"
                  onClick={() => setLines((ls) => [...ls, blankLine()])}
                >
                  + Add line item
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 mt-4">
                <Field label="Discount (₹)">
                  <input
                    type="number"
                    className="input-field"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                </Field>
                <Field label="Tax (%)">
                  <input
                    type="number"
                    className="input-field"
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(e.target.value)}
                  />
                </Field>
                <Field label="Validity (days)">
                  <input
                    type="number"
                    className="input-field"
                    value={validityDays}
                    onChange={(e) => setValidityDays(e.target.value)}
                  />
                </Field>
              </div>

              <Field label="Notes" className="mt-3">
                <textarea
                  className="input-field"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>

              <div className="border-t border-gray-200 mt-4 pt-3 space-y-1 text-sm">
                <Row label="Subtotal" value={formatCurrency(totals.subtotal)} />
                <Row label="Discount" value={`- ${formatCurrency(totals.disc)}`} />
                <Row label="Taxes" value={formatCurrency(totals.taxes)} />
                <div className="flex justify-between font-semibold text-base">
                  <span>Total</span>
                  <span>{formatCurrency(totals.total)}</span>
                </div>
              </div>

              <div className="flex gap-2 mt-4">
                <button
                  className="btn-primary"
                  onClick={submit}
                  disabled={busy}
                >
                  {isCounter ? "Send Counter-offer" : "Send Quote"}
                </button>
                {canAcceptCustomerOffer && (
                  <button
                    className="btn-secondary"
                    onClick={acceptCustomerOffer}
                    disabled={busy}
                  >
                    Accept customer's offer ({formatCurrency(latestActive?.total)})
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Negotiation history / versions */}
        <div className="space-y-6">
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">Quote Versions</h3>
            {versions.length === 0 ? (
              <p className="text-sm text-gray-500">No quotes yet.</p>
            ) : (
              <div className="space-y-3">
                {[...versions]
                  .sort((a, b) => b.version - a.version)
                  .map((v) => (
                    <div
                      key={v.id}
                      className="border border-gray-200 rounded-lg p-3"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-medium text-sm">
                          v{v.version} · {v.issuedBy}
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                      <p className="text-sm mt-1 font-semibold">
                        {formatCurrency(v.total)}
                      </p>
                      <p className="text-xs text-gray-400">
                        {formatDate(v.validUntil)} validity
                      </p>
                      {Array.isArray(v.items) && v.items.length > 0 && (
                        <ul className="text-xs text-gray-500 mt-2 space-y-0.5">
                          {(v.items as QuoteItem[]).slice(0, 4).map((it, idx) => (
                            <li key={idx}>
                              {it.name} × {it.quantity} —{" "}
                              {formatCurrency(
                                it.total ?? it.unitPrice * it.quantity
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>

          {request.timeline && request.timeline.length > 0 && (
            <div className="card">
              <h3 className="font-semibold text-gray-900 mb-3">
                Negotiation Timeline
              </h3>
              <ol className="space-y-3">
                {request.timeline.map((t, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="w-2 h-2 rounded-full bg-primary-500 mt-1.5" />
                    <div>
                      <p className="font-medium text-gray-800">
                        {(t.label || t.type || "Update").replace(/_/g, " ")}
                      </p>
                      <p className="text-xs text-gray-400">
                        {formatDateTime(t.at || t.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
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
