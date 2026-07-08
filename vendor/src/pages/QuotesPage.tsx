import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { quoteApi } from "../services/api";
import { QUOTE_REQUEST_STATUSES } from "../lib/serviceTypes";
import { formatCurrency, formatDate } from "../utils/format";
import {
  PageHeader,
  Spinner,
  StatusBadge,
  EmptyState,
  SelectFilter,
} from "../components/ui";
import type { QuoteRequest } from "../types";

export default function QuotesPage() {
  const [requests, setRequests] = useState<QuoteRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const res = await quoteApi.listRequests({ status: status || undefined, limit: 100 });
      setRequests(res.data.data ?? []);
    } catch {
      toast.error("Failed to load quote requests");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return (
    <div>
      <PageHeader
        title="Quote Requests"
        subtitle="Respond to customer enquiries and negotiate"
      />

      <div className="flex items-center gap-3 mb-4">
        <span className="text-sm text-gray-500">Status</span>
        <SelectFilter
          value={status}
          onChange={setStatus}
          options={QUOTE_REQUEST_STATUSES}
        />
      </div>

      {loading ? (
        <Spinner />
      ) : requests.length === 0 ? (
        <div className="card">
          <EmptyState title="No quote requests" icon="💬" />
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((q) => {
            const latest = q.quotes && q.quotes.length > 0 ? q.quotes[q.quotes.length - 1] : null;
            return (
              <div
                key={q.id}
                className="card cursor-pointer hover:border-primary-300"
                onClick={() => navigate(`/quotes/${q.id}`)}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {q.user?.name || "Customer"}
                      <span className="text-sm font-normal text-gray-400 ml-2">
                        {q.service?.name}
                      </span>
                    </h3>
                    <p className="text-sm text-gray-500 mt-0.5">
                      {q.eventType || "Event"} · {formatDate(q.eventDate)}
                    </p>
                  </div>
                  <StatusBadge status={q.status} />
                </div>
                {q.requirements && (
                  <p className="text-sm text-gray-600 mt-2 line-clamp-2">
                    {q.requirements}
                  </p>
                )}
                <div className="flex flex-wrap gap-4 mt-3 text-sm text-gray-500">
                  {q.budget != null && (
                    <span>Budget: {formatCurrency(q.budget)}</span>
                  )}
                  {q.guestCount != null && <span>Guests: {q.guestCount}</span>}
                  {latest && (
                    <span className="text-primary-600 font-medium">
                      Latest quote v{latest.version}: {formatCurrency(latest.total)}
                    </span>
                  )}
                  {q.expiresAt && (
                    <span>Expires {formatDate(q.expiresAt)}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
