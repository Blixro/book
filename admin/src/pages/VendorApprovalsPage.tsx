import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import Pagination from "../components/Pagination";
import { Loading, Empty, PageHeader } from "../components/States";
import { formatDate } from "../utils/format";

export default function VendorApprovalsPage() {
  const [vendors, setVendors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [selected, setSelected] = useState<any | null>(null);
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const loadPending = async () => {
    setLoading(true);
    try {
      const res = await admin.getPendingVendors({ page, limit: 20 });
      const d = res.data.data;
      setVendors(d.vendors || []);
      setTotalPages(d.totalPages || 1);
      setTotal(d.total || 0);
    } catch {
      toast.error("Failed to load pending vendors");
    } finally {
      setLoading(false);
    }
  };

  const approve = async (id: string) => {
    setSubmitting(true);
    try {
      await admin.approveVendor(id);
      toast.success("Vendor approved");
      setSelected(null);
      loadPending();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Approval failed");
    } finally {
      setSubmitting(false);
    }
  };

  const submitReject = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast.error("A rejection reason is required");
      return;
    }
    setSubmitting(true);
    try {
      await admin.rejectVendor(rejectTarget.id, rejectReason.trim());
      toast.success("Vendor rejected");
      setRejectTarget(null);
      setRejectReason("");
      setSelected(null);
      loadPending();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Rejection failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader title="Vendor Approvals" subtitle="Review and action vendors awaiting approval" />

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Business</th>
                <th className="table-header">Owner</th>
                <th className="table-header">Contact</th>
                <th className="table-header">Type</th>
                <th className="table-header">Requested</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><Loading /></td></tr>
              ) : vendors.length === 0 ? (
                <tr><td colSpan={6}><Empty message="No pending vendor applications" icon="✅" /></td></tr>
              ) : (
                vendors.map((v) => (
                  <tr key={v.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{v.businessName}</td>
                    <td className="table-cell">{v.user?.name || "N/A"}</td>
                    <td className="table-cell">
                      <div className="text-sm">{v.user?.phone || "N/A"}</div>
                      <div className="text-xs text-gray-500">{v.user?.email || ""}</div>
                    </td>
                    <td className="table-cell">
                      {Array.isArray(v.businessTypes) ? v.businessTypes.join(", ") : v.businessType || "N/A"}
                    </td>
                    <td className="table-cell text-gray-500">{formatDate(v.createdAt)}</td>
                    <td className="table-cell">
                      <div className="flex gap-3">
                        <button onClick={() => setSelected(v)} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                          Review
                        </button>
                        <button onClick={() => approve(v.id)} className="text-green-600 hover:text-green-800 text-sm font-medium">
                          Approve
                        </button>
                        <button onClick={() => { setRejectTarget(v); setRejectReason(""); }} className="text-red-600 hover:text-red-800 text-sm font-medium">
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>

      {/* Review modal: details + documents */}
      <Modal
        open={!!selected}
        title={selected?.businessName || "Vendor details"}
        onClose={() => setSelected(null)}
        maxWidth="max-w-2xl"
        footer={
          selected && (
            <>
              <button onClick={() => { setRejectTarget(selected); setRejectReason(""); }} className="btn-danger" disabled={submitting}>
                Reject
              </button>
              <button onClick={() => approve(selected.id)} className="btn-primary" disabled={submitting}>
                {submitting ? "Working..." : "Approve"}
              </button>
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Detail label="Owner" value={selected.user?.name} />
              <Detail label="Phone" value={selected.user?.phone} />
              <Detail label="Email" value={selected.user?.email} />
              <Detail label="GST Number" value={selected.gstNumber} />
              <Detail label="PAN Number" value={selected.panNumber} />
              <Detail label="Registration No" value={selected.registrationNumber} />
              <Detail
                label="Business Types"
                value={Array.isArray(selected.businessTypes) ? selected.businessTypes.join(", ") : selected.businessType}
              />
              <Detail label="Requested" value={formatDate(selected.createdAt)} />
            </div>

            <div>
              <h4 className="font-semibold text-gray-900 mb-2">Documents</h4>
              {Array.isArray(selected.documents) && selected.documents.length > 0 ? (
                <div className="space-y-2">
                  {selected.documents.map((doc: any) => (
                    <div key={doc.id || doc.type} className="flex items-center justify-between border border-gray-200 rounded-lg px-3 py-2">
                      <span className="text-sm font-medium">{doc.type}</span>
                      {doc.url ? (
                        <a href={doc.url} target="_blank" rel="noreferrer" className="text-primary-600 text-sm hover:underline">
                          View document
                        </a>
                      ) : (
                        <span className="text-xs text-gray-400">No file</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">No documents uploaded.</p>
              )}
            </div>

            <Link to={`/vendors/${selected.id}`} className="text-sm text-primary-600 hover:underline">
              Open full vendor profile →
            </Link>
          </div>
        )}
      </Modal>

      {/* Reject reason modal */}
      <Modal
        open={!!rejectTarget}
        title="Reject vendor application"
        onClose={() => setRejectTarget(null)}
        footer={
          <>
            <button onClick={() => setRejectTarget(null)} className="btn-secondary" disabled={submitting}>
              Cancel
            </button>
            <button onClick={submitReject} className="btn-danger" disabled={submitting}>
              {submitting ? "Rejecting..." : "Confirm Reject"}
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600 mb-3">
          Provide a reason for rejecting <strong>{rejectTarget?.businessName}</strong>. The vendor will be notified.
        </p>
        <textarea
          className="input-field"
          rows={4}
          placeholder="Reason for rejection..."
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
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
