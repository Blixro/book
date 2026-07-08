import { useState, useEffect, useCallback } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import { Loading, Empty, PageHeader, FilterTabs } from "../components/States";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";

const FILTERS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "PROCESSING", label: "Processing" },
  { value: "COMPLETED", label: "Completed" },
  { value: "FAILED", label: "Failed" },
];

export default function SettlementsPage() {
  const [settlements, setSettlements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  const [processTarget, setProcessTarget] = useState<any | null>(null);
  const [transferRef, setTransferRef] = useState("");
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (filter) params.status = filter;
      const res = await admin.getSettlements(params);
      // The settlements list endpoint may return an array or { settlements }.
      const d = res.data.data;
      setSettlements(Array.isArray(d) ? d : d?.settlements || []);
    } catch {
      // Fall back to the payouts endpoint (same underlying settlements).
      try {
        const res = await admin.getPayouts();
        setSettlements(res.data.data || []);
      } catch {
        toast.error("Failed to load settlements");
      }
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const process = async () => {
    if (!processTarget) return;
    setSubmitting(true);
    try {
      await admin.processSettlement(processTarget.id, transferRef.trim() || undefined);
      toast.success("Settlement processed");
      setProcessTarget(null);
      setTransferRef("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Processing failed");
    } finally {
      setSubmitting(false);
    }
  };

  const reject = async () => {
    if (!rejectTarget || !rejectReason.trim()) {
      toast.error("A reason is required");
      return;
    }
    setSubmitting(true);
    try {
      await admin.rejectSettlement(rejectTarget.id, rejectReason.trim());
      toast.success("Settlement rejected");
      setRejectTarget(null);
      setRejectReason("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Rejection failed");
    } finally {
      setSubmitting(false);
    }
  };

  const visible = filter ? settlements.filter((s) => s.status === filter) : settlements;

  return (
    <div>
      <PageHeader title="Settlements" subtitle="Review and process vendor settlement requests" />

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
                <th className="table-header">Net Payable</th>
                <th className="table-header">Requested</th>
                <th className="table-header">Status</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8}><Loading /></td></tr>
              ) : visible.length === 0 ? (
                <tr><td colSpan={8}><Empty message="No settlements found" icon="🏦" /></td></tr>
              ) : (
                visible.map((s) => (
                  <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{s.vendor?.businessName || "N/A"}</td>
                    <td className="table-cell">{formatCurrency(s.amount)}</td>
                    <td className="table-cell text-red-600">- {formatCurrency(s.commissionAmount)}</td>
                    <td className="table-cell text-red-600">- {formatCurrency(s.tdsAmount)}</td>
                    <td className="table-cell font-semibold text-green-600">{formatCurrency(s.netAmount)}</td>
                    <td className="table-cell text-gray-500">{formatDate(s.createdAt)}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(s.status)}`}>{s.status}</span>
                    </td>
                    <td className="table-cell">
                      {s.status === "PENDING" ? (
                        <div className="flex gap-3">
                          <button onClick={() => { setProcessTarget(s); setTransferRef(""); }} className="text-green-600 hover:text-green-800 text-sm font-medium">
                            Approve
                          </button>
                          <button onClick={() => { setRejectTarget(s); setRejectReason(""); }} className="text-red-600 hover:text-red-800 text-sm font-medium">
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">
                          {s.transferReference ? `Ref: ${s.transferReference}` : "—"}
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
        title="Process settlement"
        onClose={() => setProcessTarget(null)}
        footer={
          <>
            <button onClick={() => setProcessTarget(null)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={process} className="btn-primary" disabled={submitting}>
              {submitting ? "Processing..." : "Approve & Process"}
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600 mb-3">
          Process settlement of <strong>{formatCurrency(processTarget?.netAmount)}</strong> to{" "}
          <strong>{processTarget?.vendor?.businessName}</strong>. This debits the vendor wallet and initiates the bank transfer.
        </p>
        <label className="block text-sm font-medium text-gray-700 mb-1">Transfer reference (optional)</label>
        <input
          className="input-field"
          placeholder="Leave blank for automated transfer"
          value={transferRef}
          onChange={(e) => setTransferRef(e.target.value)}
        />
      </Modal>

      <Modal
        open={!!rejectTarget}
        title="Reject settlement"
        onClose={() => setRejectTarget(null)}
        footer={
          <>
            <button onClick={() => setRejectTarget(null)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={reject} className="btn-danger" disabled={submitting}>
              {submitting ? "Rejecting..." : "Confirm Reject"}
            </button>
          </>
        }
      >
        <textarea className="input-field" rows={3} placeholder="Reason for rejection..." value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
      </Modal>
    </div>
  );
}
