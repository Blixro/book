import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import Pagination from "../components/Pagination";
import { Loading, Empty, PageHeader, FilterTabs } from "../components/States";
import { formatCurrency, statusBadgeClass } from "../utils/format";

const FILTERS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "REJECTED", label: "Rejected" },
];

export default function VendorsPage() {
  const [vendors, setVendors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [suspendTarget, setSuspendTarget] = useState<any | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadVendors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, page]);

  const loadVendors = async () => {
    setLoading(true);
    try {
      const params: any = { page, limit: 20 };
      if (filter) params.status = filter;
      const res = await admin.getVendors(params);
      setVendors(res.data.data.vendors || []);
      setTotal(res.data.data.total || 0);
    } catch {
      toast.error("Failed to load vendors");
    } finally {
      setLoading(false);
    }
  };

  const activate = async (id: string) => {
    try {
      await admin.activateVendor(id);
      toast.success("Vendor activated");
      loadVendors();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to activate");
    }
  };

  const submitSuspend = async () => {
    if (!suspendTarget) return;
    setSubmitting(true);
    try {
      await admin.suspendVendor(suspendTarget.id, suspendReason.trim() || undefined);
      toast.success("Vendor suspended");
      setSuspendTarget(null);
      setSuspendReason("");
      loadVendors();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to suspend");
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = vendors.filter((v) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      v.businessName?.toLowerCase().includes(q) ||
      v.user?.name?.toLowerCase().includes(q) ||
      v.user?.phone?.includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div>
      <PageHeader
        title="Vendors"
        subtitle="Manage all registered vendors"
        actions={
          <Link to="/vendors/approvals" className="btn-primary text-sm">
            Pending Approvals
          </Link>
        }
      />

      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <FilterTabs options={FILTERS} value={filter} onChange={(v) => { setFilter(v); setPage(1); }} />
        <input
          className="input-field w-full sm:w-64"
          placeholder="Search name / phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Business Name</th>
                <th className="table-header">Owner</th>
                <th className="table-header">Phone</th>
                <th className="table-header">Rating</th>
                <th className="table-header">Bookings</th>
                <th className="table-header">Revenue</th>
                <th className="table-header">Status</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8}><Loading /></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8}><Empty message="No vendors found" icon="🏪" /></td></tr>
              ) : (
                filtered.map((v) => (
                  <tr key={v.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{v.businessName}</td>
                    <td className="table-cell">{v.user?.name || "N/A"}</td>
                    <td className="table-cell">{v.user?.phone || "N/A"}</td>
                    <td className="table-cell">{v.rating ? `${Number(v.rating).toFixed(1)} ⭐` : "—"}</td>
                    <td className="table-cell">{v._count?.bookings ?? v.totalBookings ?? 0}</td>
                    <td className="table-cell">{formatCurrency(v.totalRevenue)}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(v.status)}`}>{v.status}</span>
                    </td>
                    <td className="table-cell">
                      <div className="flex gap-3">
                        <Link to={`/vendors/${v.id}`} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                          View
                        </Link>
                        {v.status === "APPROVED" && (
                          <button onClick={() => { setSuspendTarget(v); setSuspendReason(""); }} className="text-red-600 hover:text-red-800 text-sm font-medium">
                            Suspend
                          </button>
                        )}
                        {v.status === "SUSPENDED" && (
                          <button onClick={() => activate(v.id)} className="text-green-600 hover:text-green-800 text-sm font-medium">
                            Activate
                          </button>
                        )}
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
        open={!!suspendTarget}
        title="Suspend vendor"
        onClose={() => setSuspendTarget(null)}
        footer={
          <>
            <button onClick={() => setSuspendTarget(null)} className="btn-secondary" disabled={submitting}>
              Cancel
            </button>
            <button onClick={submitSuspend} className="btn-danger" disabled={submitting}>
              {submitting ? "Suspending..." : "Confirm Suspend"}
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600 mb-3">
          Suspend <strong>{suspendTarget?.businessName}</strong>? They will be unable to receive new bookings.
        </p>
        <textarea
          className="input-field"
          rows={3}
          placeholder="Reason (optional, shown to vendor)"
          value={suspendReason}
          onChange={(e) => setSuspendReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}
