import { useState, useEffect, useCallback } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import Pagination from "../components/Pagination";
import { Loading, Empty, PageHeader, FilterTabs } from "../components/States";
import { formatDate, statusBadgeClass } from "../utils/format";

const FILTERS = [
  { value: "", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "FLAGGED", label: "Flagged" },
  { value: "INACTIVE", label: "Hidden" },
];

function stars(n: number) {
  const r = Math.round(Number(n) || 0);
  return "★".repeat(r) + "☆".repeat(Math.max(0, 5 - r));
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [moderateTarget, setModerateTarget] = useState<any | null>(null);
  const [newStatus, setNewStatus] = useState("ACTIVE");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page, limit: 20 };
      if (status) params.status = status;
      const res = await admin.getReviews(params);
      setReviews(res.data.data || []);
      const p = res.data.pagination;
      setTotalPages(p?.totalPages || 1);
      setTotal(p?.total || 0);
    } catch {
      toast.error("Failed to load reviews");
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    load();
  }, [load]);

  const openModerate = (r: any) => {
    setModerateTarget(r);
    setNewStatus(r.status === "ACTIVE" ? "FLAGGED" : "ACTIVE");
    setNote("");
  };

  const submitModerate = async () => {
    if (!moderateTarget) return;
    setSubmitting(true);
    try {
      await admin.moderateReview(moderateTarget.id, newStatus, note.trim() || undefined);
      toast.success(`Review set to ${newStatus}`);
      setModerateTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to moderate");
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Permanently delete this review?")) return;
    try {
      await admin.deleteReview(id);
      toast.success("Review deleted");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete");
    }
  };

  return (
    <div>
      <PageHeader title="Reviews" subtitle="Moderate customer reviews" />

      <div className="mb-4">
        <FilterTabs options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Rating</th>
                <th className="table-header">Comment</th>
                <th className="table-header">By</th>
                <th className="table-header">Vendor / Service</th>
                <th className="table-header">Date</th>
                <th className="table-header">Status</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><Loading /></td></tr>
              ) : reviews.length === 0 ? (
                <tr><td colSpan={7}><Empty message="No reviews found" icon="⭐" /></td></tr>
              ) : (
                reviews.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell text-yellow-500 whitespace-nowrap" title={`${r.rating}/5`}>{stars(r.rating)}</td>
                    <td className="table-cell max-w-xs truncate" title={r.comment}>{r.comment || "—"}</td>
                    <td className="table-cell">{r.user?.name || "N/A"}</td>
                    <td className="table-cell">
                      <div className="text-sm">{r.vendor?.businessName || "N/A"}</div>
                      <div className="text-xs text-gray-500">{r.service?.name || ""}</div>
                    </td>
                    <td className="table-cell text-gray-500">{formatDate(r.createdAt)}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(r.status)}`}>{r.status}</span>
                    </td>
                    <td className="table-cell">
                      <div className="flex gap-3">
                        <button onClick={() => openModerate(r)} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                          Moderate
                        </button>
                        <button onClick={() => remove(r.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">
                          Delete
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

      <Modal
        open={!!moderateTarget}
        title="Moderate review"
        onClose={() => setModerateTarget(null)}
        footer={
          <>
            <button onClick={() => setModerateTarget(null)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submitModerate} className="btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : "Apply"}
            </button>
          </>
        }
      >
        {moderateTarget && (
          <div className="space-y-3">
            <div className="bg-gray-50 rounded-lg p-3 text-sm">
              <p className="text-yellow-500">{stars(moderateTarget.rating)}</p>
              <p className="text-gray-700 mt-1">{moderateTarget.comment || "No comment"}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">New status</label>
              <select className="input-field" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                <option value="ACTIVE">Active (visible)</option>
                <option value="FLAGGED">Flagged</option>
                <option value="INACTIVE">Hidden</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Moderation note (optional)</label>
              <textarea className="input-field" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
