import { useState, useEffect } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import { Loading, Empty, PageHeader } from "../components/States";
import { formatDateTime, downloadCsv, rowsToCsv } from "../utils/format";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const res = await admin.getAuditLogs();
      setLogs(res.data.data || []);
    } catch {
      toast.error("Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  };

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.action?.toLowerCase().includes(q) ||
      l.entityType?.toLowerCase().includes(q) ||
      l.entityId?.toLowerCase().includes(q)
    );
  });

  const exportCsv = () => {
    if (filtered.length === 0) return;
    downloadCsv(
      "audit-logs.csv",
      rowsToCsv(
        filtered.map((l) => ({
          action: l.action,
          entityType: l.entityType,
          entityId: l.entityId,
          userId: l.userId,
          ipAddress: l.ipAddress,
          createdAt: l.createdAt,
        }))
      )
    );
    toast.success("Audit logs exported");
  };

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        subtitle="Trail of administrative actions"
        actions={<button onClick={exportCsv} className="btn-secondary text-sm">Export CSV</button>}
      />

      <div className="mb-4">
        <input
          className="input-field w-full sm:w-80"
          placeholder="Search by action / entity..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Action</th>
                <th className="table-header">Entity</th>
                <th className="table-header">Entity ID</th>
                <th className="table-header">Actor</th>
                <th className="table-header">IP</th>
                <th className="table-header">Time</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><Loading /></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6}><Empty message="No audit logs found" icon="📜" /></td></tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{(l.action || "").replace(/_/g, " ")}</td>
                    <td className="table-cell">{l.entityType || "—"}</td>
                    <td className="table-cell font-mono text-xs text-gray-500">{l.entityId || "—"}</td>
                    <td className="table-cell font-mono text-xs text-gray-500">{l.userId || "system"}</td>
                    <td className="table-cell text-gray-500">{l.ipAddress || "—"}</td>
                    <td className="table-cell text-gray-500">{formatDateTime(l.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
