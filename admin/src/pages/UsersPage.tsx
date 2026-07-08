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
  { value: "BLOCKED", label: "Blocked" },
  { value: "INACTIVE", label: "Inactive" },
];

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [blockTarget, setBlockTarget] = useState<any | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page, limit: 20 };
      if (status) params.status = status;
      if (search.trim()) params.search = search.trim();
      const res = await admin.getUsers(params);
      const d = res.data.data;
      setUsers(d.users || []);
      setTotalPages(d.totalPages || 1);
      setTotal(d.total || 0);
    } catch {
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => {
    load();
  }, [load]);

  const submitBlock = async () => {
    if (!blockTarget) return;
    setSubmitting(true);
    try {
      await admin.blockUser(blockTarget.id, blockReason.trim() || undefined);
      toast.success("User blocked");
      setBlockTarget(null);
      setBlockReason("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to block");
    } finally {
      setSubmitting(false);
    }
  };

  const unblock = async (id: string) => {
    try {
      await admin.unblockUser(id);
      toast.success("User unblocked");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to unblock");
    }
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  return (
    <div>
      <PageHeader title="Users" subtitle="Search, filter and manage platform users" />

      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <FilterTabs options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <form onSubmit={onSearch} className="flex gap-2">
          <input
            className="input-field w-full sm:w-64"
            placeholder="Search name / email / phone..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <button type="submit" className="btn-secondary text-sm">Search</button>
        </form>
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Name</th>
                <th className="table-header">Phone</th>
                <th className="table-header">Email</th>
                <th className="table-header">Bookings</th>
                <th className="table-header">Status</th>
                <th className="table-header">Joined</th>
                <th className="table-header">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><Loading /></td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={7}><Empty message="No users found" icon="👥" /></td></tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{u.name}</td>
                    <td className="table-cell">{u.phone}</td>
                    <td className="table-cell">{u.email || "N/A"}</td>
                    <td className="table-cell">{u._count?.bookings || 0}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(u.status)}`}>{u.status}</span>
                    </td>
                    <td className="table-cell text-gray-500">{formatDate(u.createdAt)}</td>
                    <td className="table-cell">
                      {u.status === "BLOCKED" ? (
                        <button onClick={() => unblock(u.id)} className="text-green-600 hover:text-green-800 text-sm font-medium">
                          Unblock
                        </button>
                      ) : (
                        <button onClick={() => { setBlockTarget(u); setBlockReason(""); }} className="text-red-600 hover:text-red-800 text-sm font-medium">
                          Block
                        </button>
                      )}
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
        open={!!blockTarget}
        title="Block user"
        onClose={() => setBlockTarget(null)}
        footer={
          <>
            <button onClick={() => setBlockTarget(null)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submitBlock} className="btn-danger" disabled={submitting}>
              {submitting ? "Blocking..." : "Confirm Block"}
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-600 mb-3">
          Block <strong>{blockTarget?.name}</strong>? They will be unable to sign in or place bookings.
        </p>
        <textarea className="input-field" rows={3} placeholder="Reason (optional)" value={blockReason} onChange={(e) => setBlockReason(e.target.value)} />
      </Modal>
    </div>
  );
}
