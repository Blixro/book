import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Users, ArrowRight } from "lucide-react";
import { quotesApi } from "../services/api";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";
import type { QuoteRequest, QuoteRequestStatus } from "../types";

const FILTERS: Array<{ value: "ALL" | QuoteRequestStatus; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "QUOTED", label: "Quoted" },
  { value: "NEGOTIATING", label: "Negotiating" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "REJECTED", label: "Rejected" },
  { value: "EXPIRED", label: "Expired" },
];

/** Quote request list with status and history (53.1). */
export default function QuotesPage() {
  const [requests, setRequests] = useState<QuoteRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<"ALL" | QuoteRequestStatus>("ALL");

  useEffect(() => {
    quotesApi
      .list()
      .then(setRequests)
      .catch(() => setRequests([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => (status === "ALL" ? requests : requests.filter((r) => r.status === status)),
    [requests, status]
  );

  const latestTotal = (r: QuoteRequest) => {
    const quotes = r.quotes || [];
    if (quotes.length === 0) return undefined;
    return quotes[quotes.length - 1].total;
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">My Quote Requests</h1>

      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map((f) => (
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
      </div>

      {loading ? (
        <p className="text-center py-8 text-gray-500">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-gray-500 mb-4">No quote requests found</p>
          <Link to="/search" className="btn-primary">
            Find Vendors
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((r) => {
            const total = latestTotal(r);
            return (
              <Link key={r.id} to={`/quotes/${r.id}`} className="card block hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">{r.vendor?.businessName || "Vendor"}</h3>
                    <p className="text-sm text-gray-500">{r.service?.name || r.eventType}</p>
                  </div>
                  <span className={`badge ${statusBadgeClass(r.status)}`}>{r.status}</span>
                </div>
                <div className="grid grid-cols-3 gap-4 mt-3 text-sm text-gray-600">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays size={14} className="text-gray-400" /> {formatDate(r.eventDate)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users size={14} className="text-gray-400" /> {r.guestCount ?? "-"}
                  </span>
                  {total != null && <span className="text-gray-900 font-medium">{formatCurrency(total)}</span>}
                </div>
                <div className="flex items-center justify-between mt-3">
                  <p className="text-xs text-gray-400">
                    {r.quotes?.length || 0} quote{(r.quotes?.length || 0) === 1 ? "" : "s"} · requested{" "}
                    {formatDate(r.createdAt)}
                  </p>
                  <span className="text-sm text-primary-600 inline-flex items-center gap-1">
                    View <ArrowRight size={14} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
