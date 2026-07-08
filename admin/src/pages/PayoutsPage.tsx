import { useState, useEffect, useCallback } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import StatCard from "../components/StatCard";
import { Loading, Empty, PageHeader, FilterTabs } from "../components/States";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";

const FILTERS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "PROCESSING", label: "Processing" },
  { value: "COMPLETED", label: "Completed" },
  { value: "FAILED", label: "Failed" },
];

export default function PayoutsPage() {
  const [payouts, setPayouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  const [processTarget, setProcessTarget] = useState<any | null>(null);
  const [transferRef, setTransferRef] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await admin.getPayouts();
      setPayouts(res.data.data || []);
    } catch {
      toast.error("Failed to load payouts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const process = async () => {
    if (!processTarget) return;
    setSubmitting(true);
    try {
      await admin.processPayout(processTarget.id, transferRef.trim() || undefined);
      toast.success("Payout processed");
      setProcessTarget(null);
      setTransferRef("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to process payout");
    } finally {
      setSubmitting(false);
    }
  };

  const visible = filter ? payouts.filter((p) => p.status === filter) : payouts;

  const pendingTotal = payouts
    .filter((p) => p.status === "PENDING")
    .reduce((sum, p) => sum + Number(p.netAmount || 0), 0);
  const completedTotal = payouts
    .filter((p) => p.status === "COMPLETED")
    .reduce((sum, p) => sum + Number(p.netAmount || 0), 0);

  return (
    <div>
      <PageHeader title="Payouts" subtitle="Process vendor payouts from completed settlements" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <StatCard label="Pending Payouts" value={formatCurrency(pendingTotal)} icon="⏳" color="bg-orange-500" />
        <StatCard label="Completed Payouts" value={formatCurrency(completedTotal)} icon="✅" color="bg-green-500" />
        <StatCard label="Total Records" value={payouts.length} icon="💸" color="bg-blue-500" />
      </div>

      <div className="mb-4">
        <FilterTabs options={FILTERS} value={filter} onChange={setFilter} />
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Vendor</th>
                <th className="table-header">Gross</th>
                <th className="table-header">Commission</th>
                <th className="table-header">TDS</th>
                <th className="table-header">GST</th>
                <th className="table-header">Net Amount</th>
                <th className="table-header">Requested</th>
                <th className="table-header">Status</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9}><Loading /></td></tr>
              ) : visible.length === 0 ? (
                <tr><td colSpan={9}><Empty message="No payouts found" icon="💸" /></td></tr>
              ) : (
                visible.map((p) => (
                  <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{p.vendor?.businessName || "N/A"}</td>
                    <td className="table-cell">{formatCurrency(p.amount)}</td>
                    <td className="table-cell text-red-600">- {formatCurrency(p.commissionAmount)}</td>
                    <td className="table-cell text-red-600">- {formatCurrency(p.tdsAmount)}</td>
                    <td className="table-cell text-red-600">- {formatCurrency(p.gstAmount)}</td>
                    <td className="table-cell font-semibold text-green-600">{formatCurrency(p.netAmount)}</td>
                    <td className="table-cell text-gray-500">{formatDate(p.createdAt)}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(p.status)}`}>{p.status}</span>
                    </td>
                    <td className="table-cell">
                      {p.status === "PENDING" || p.status === "PROCESSING" ? (
                        <button onClick={() => { setProcessTarget(p); setTransferRef(""); }} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                          Process
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">
                          {p.transferReference ? `Ref: ${p.transferReference}` : "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={!!processTarget}
        title="Process payout"
        onClose={() => setProcessTarget(null)}
        footer={
          <>
            <button onClick={() => setProcessTarget(null)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={process} className="btn-primary" disabled={submitting}>
              {submitting ? "Processing..." : "Confirm Payout"}
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600 mb-3">
          Pay <strong>{formatCurrency(processTarget?.netAmount)}</strong> to{" "}
          <strong>{processTarget?.vendor?.businessName}</strong> and mark this payout completed.
        </p>
        <label className="block text-sm font-medium text-gray-700 mb-1">Transfer reference (optional)</label>
        <input
          className="input-field"
          placeholder="Bank / UTR reference"
          value={transferRef}
          onChange={(e) => setTransferRef(e.target.value)}
        />
      </Modal>
    </div>
  );
}
