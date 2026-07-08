import { useState, useEffect, useCallback } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import Pagination from "../components/Pagination";
import { Loading, Empty, PageHeader } from "../components/States";
import { formatCurrency, formatDate, formatDateTime, statusBadgeClass } from "../utils/format";

export default function DisputesPage() {
  const [disputes, setDisputes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [detail, setDetail] = useState<any | null>(null);
  const [escrow, setEscrow] = useState<{ lockedAmount: number } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [resolution, setResolution] = useState<"REFUND_USER" | "RELEASE_VENDOR">("REFUND_USER");
  const [refundAmount, setRefundAmount] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDisputes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await admin.getDisputes({ page, limit: 20 });
      const d = res.data.data;
      setDisputes(d.disputes || []);
      setTotalPages(d.totalPages || 1);
      setTotal(d.total || 0);
    } catch {
      toast.error("Failed to load disputes");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadDisputes();
  }, [loadDisputes]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setDetail({ id });
    setResolution("REFUND_USER");
    setRefundAmount("");
    setNote("");
    try {
      const res = await admin.getDispute(id);
      setDetail(res.data.data.booking);
      setEscrow(res.data.data.escrow);
    } catch {
      toast.error("Failed to load dispute detail");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const resolve = async () => {
    if (!detail?.id) return;
    setSubmitting(true);
    try {
      await admin.resolveDispute(detail.id, {
        resolution,
        refundAmount: resolution === "REFUND_USER" && refundAmount ? Number(refundAmount) : undefined,
        note: note.trim() || undefined,
      });
      toast.success("Dispute resolved");
      setDetail(null);
      loadDisputes();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Resolution failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader title="Disputes" subtitle="Review and resolve disputed bookings" />

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Booking</th>
                <th className="table-header">Customer</th>
                <th className="table-header">Vendor</th>
                <th className="table-header">Amount</th>
                <th className="table-header">Raised</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><Loading /></td></tr>
              ) : disputes.length === 0 ? (
                <tr><td colSpan={6}><Empty message="No active disputes" icon="⚖️" /></td></tr>
              ) : (
                disputes.map((d) => (
                  <tr key={d.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{d.bookingNumber}</td>
                    <td className="table-cell">{d.user?.name || "N/A"}</td>
                    <td className="table-cell">{d.vendor?.businessName || "N/A"}</td>
                    <td className="table-cell">{formatCurrency(d.totalAmount)}</td>
                    <td className="table-cell text-gray-500">{formatDate(d.updatedAt)}</td>
                    <td className="table-cell">
                      <button onClick={() => openDetail(d.id)} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                        Review & Resolve
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>

      <Modal
        open={!!detail}
        title={`Dispute · ${detail?.bookingNumber || ""}`}
        onClose={() => setDetail(null)}
        maxWidth="max-w-2xl"
        footer={
          !detailLoading && (
            <>
              <button onClick={() => setDetail(null)} className="btn-secondary" disabled={submitting}>Cancel</button>
              <button onClick={resolve} className="btn-primary" disabled={submitting}>
                {submitting ? "Resolving..." : "Resolve Dispute"}
              </button>
            </>
          )
        }
      >
        {detailLoading ? (
          <Loading />
        ) : detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Detail label="Customer" value={detail.user?.name} />
              <Detail label="Vendor" value={detail.vendor?.businessName} />
              <Detail label="Total Amount" value={formatCurrency(detail.totalAmount)} />
              <Detail label="Locked in Escrow" value={formatCurrency(escrow?.lockedAmount)} />
            </div>

            {Array.isArray(detail.cancellationRequests) && detail.cancellationRequests.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-3">
                <h4 className="font-semibold text-gray-900 text-sm mb-2">Cancellation / Dispute Requests</h4>
                {detail.cancellationRequests.map((c: any) => (
                  <div key={c.id} className="text-sm text-gray-600 border-b border-gray-100 py-1">
                    <span className="font-medium">{c.reason || c.status}</span>
                    <span className="text-xs text-gray-400 ml-2">{formatDateTime(c.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(detail.escrowTransactions) && detail.escrowTransactions.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 text-sm mb-2">Escrow Ledger</h4>
                <div className="space-y-1">
                  {detail.escrowTransactions.map((t: any) => (
                    <div key={t.id} className="flex justify-between text-sm border-b border-gray-100 py-1">
                      <span>{t.transactionType || t.type}</span>
                      <span>{formatCurrency(t.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-gray-200 pt-4">
              <h4 className="font-semibold text-gray-900 text-sm mb-2">Resolution</h4>
              <div className="flex gap-3 mb-3">
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="resolution" checked={resolution === "REFUND_USER"} onChange={() => setResolution("REFUND_USER")} />
                  Refund customer
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="resolution" checked={resolution === "RELEASE_VENDOR"} onChange={() => setResolution("RELEASE_VENDOR")} />
                  Release to vendor
                </label>
              </div>
              {resolution === "REFUND_USER" && (
                <div className="mb-3">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Refund amount (optional)</label>
                  <input
                    type="number"
                    className="input-field"
                    placeholder={`Default: ${formatCurrency(escrow?.lockedAmount)}`}
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                  />
                </div>
              )}
              <label className="block text-sm font-medium text-gray-700 mb-1">Resolution note</label>
              <textarea className="input-field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        ) : null}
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
