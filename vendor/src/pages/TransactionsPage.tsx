import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api, { escrowApi } from "../services/api";
import { formatCurrency, formatDateTime } from "../utils/format";
import {
  PageHeader,
  Spinner,
  StatusBadge,
  EmptyState,
  SelectFilter,
  Field,
} from "../components/ui";
import type { EscrowTransaction } from "../types";

const TX_TYPES = [
  "DEPOSIT",
  "RELEASE",
  "HOLD",
  "REFUND",
  "WITHDRAWAL",
  "COMMISSION",
];
const TX_STATUSES = ["PENDING", "COMPLETED", "FAILED"];

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<EscrowTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [exporting, setExporting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await escrowApi.transactions({
        type: type || undefined,
        status: status || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        limit: 20,
      });
      setTransactions(res.data.data ?? []);
      setTotalPages(res.data.pagination?.totalPages ?? 1);
    } catch {
      toast.error("Failed to load transactions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, status, dateFrom, dateTo, page]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await api.get("/escrow/transactions/export", {
        params: {
          type: type || undefined,
          status: status || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          format: "csv",
        },
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Export downloaded");
    } catch {
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="Your escrow ledger with payment breakdowns"
        actions={
          <button
            className="btn-secondary"
            onClick={exportCsv}
            disabled={exporting}
          >
            {exporting ? "Exporting..." : "⬇ Export CSV"}
          </button>
        }
      />

      <div className="card mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <p className="text-xs text-gray-500 mb-1">Type</p>
            <SelectFilter value={type} onChange={(v) => { setPage(1); setType(v); }} options={TX_TYPES} />
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">Status</p>
            <SelectFilter value={status} onChange={(v) => { setPage(1); setStatus(v); }} options={TX_STATUSES} />
          </div>
          <Field label="From">
            <input
              type="date"
              className="input-field"
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
            />
          </Field>
          <Field label="To">
            <input
              type="date"
              className="input-field"
              value={dateTo}
              onChange={(e) => {
                setPage(1);
                setDateTo(e.target.value);
              }}
            />
          </Field>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : transactions.length === 0 ? (
        <div className="card">
          <EmptyState title="No transactions found" icon="🧾" />
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="table-header">Date</th>
                  <th className="table-header">Type</th>
                  <th className="table-header">Amount</th>
                  <th className="table-header">From → To</th>
                  <th className="table-header">Description</th>
                  <th className="table-header">Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id} className="border-b border-gray-100">
                    <td className="table-cell">{formatDateTime(t.createdAt)}</td>
                    <td className="table-cell">
                      <span className="badge badge-info">{t.type}</span>
                    </td>
                    <td className="table-cell font-medium">
                      {formatCurrency(t.amount)}
                    </td>
                    <td className="table-cell text-xs text-gray-500">
                      {t.fromParty || "—"} → {t.toParty || "—"}
                    </td>
                    <td className="table-cell text-sm">{t.description || "—"}</td>
                    <td className="table-cell">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <button
            className="btn-secondary px-3 py-1.5"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Prev
          </button>
          <span className="text-sm text-gray-500">
            Page {page} of {totalPages}
          </span>
          <button
            className="btn-secondary px-3 py-1.5"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
