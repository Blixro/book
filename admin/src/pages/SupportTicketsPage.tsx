import { useState, useEffect, useCallback } from "react";
import { admin } from "../services/api";
import { useAuth } from "../App";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import Pagination from "../components/Pagination";
import { Loading, Empty, PageHeader, FilterTabs } from "../components/States";
import { formatDateTime, statusBadgeClass } from "../utils/format";

const FILTERS = [
  { value: "", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CLOSED", label: "Closed" },
];

const STATUS_OPTIONS = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

export default function SupportTicketsPage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [detail, setDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reply, setReply] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page, limit: 20 };
      if (status) params.status = status;
      const res = await admin.getTickets(params);
      setTickets(res.data.data || []);
      const p = res.data.pagination;
      setTotalPages(p?.totalPages || 1);
      setTotal(p?.total || 0);
    } catch {
      toast.error("Failed to load tickets");
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setDetail({ id });
    setReply("");
    try {
      const res = await admin.getTicket(id);
      setDetail(res.data.data);
    } catch {
      toast.error("Failed to load ticket");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshDetail = async () => {
    if (!detail?.id) return;
    const res = await admin.getTicket(detail.id);
    setDetail(res.data.data);
  };

  const assignToMe = async () => {
    if (!detail?.id || !user?.id) return;
    setSubmitting(true);
    try {
      await admin.assignTicket(detail.id, user.id);
      toast.success("Ticket assigned to you");
      await refreshDetail();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to assign");
    } finally {
      setSubmitting(false);
    }
  };

  const changeStatus = async (newStatus: string) => {
    if (!detail?.id) return;
    setSubmitting(true);
    try {
      await admin.updateTicketStatus(detail.id, newStatus);
      toast.success(`Ticket ${newStatus}`);
      await refreshDetail();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update status");
    } finally {
      setSubmitting(false);
    }
  };

  const sendReply = async () => {
    if (!detail?.id || !reply.trim()) return;
    setSubmitting(true);
    try {
      await admin.replyTicket(detail.id, reply.trim());
      setReply("");
      await refreshDetail();
      toast.success("Reply sent");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to send reply");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader title="Support Tickets" subtitle="Manage customer support requests" />

      <div className="mb-4">
        <FilterTabs options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Ticket No</th>
                <th className="table-header">Subject</th>
                <th className="table-header">Customer</th>
                <th className="table-header">Priority</th>
                <th className="table-header">Messages</th>
                <th className="table-header">Status</th>
                <th className="table-header">Updated</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><Loading /></td></tr>
              ) : tickets.length === 0 ? (
                <tr><td colSpan={7}><Empty message="No tickets found" icon="🎫" /></td></tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.id} className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer" onClick={() => openDetail(t.id)}>
                    <td className="table-cell font-medium text-primary-600">{t.ticketNumber}</td>
                    <td className="table-cell max-w-xs truncate" title={t.subject}>{t.subject}</td>
                    <td className="table-cell">{t.user?.name || "N/A"}</td>
                    <td className="table-cell">{t.priority || "—"}</td>
                    <td className="table-cell">{t._count?.messages ?? 0}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(t.status)}`}>{t.status}</span>
                    </td>
                    <td className="table-cell text-gray-500">{formatDateTime(t.updatedAt)}</td>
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
        title={detail?.ticketNumber ? `Ticket · ${detail.ticketNumber}` : "Ticket"}
        onClose={() => setDetail(null)}
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <Loading />
        ) : detail ? (
          <div className="space-y-4">
            <div>
              <h4 className="font-semibold text-gray-900">{detail.subject}</h4>
              <p className="text-sm text-gray-500">
                {detail.user?.name} · {detail.category} · {detail.priority}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <span className={`badge ${statusBadgeClass(detail.status)}`}>{detail.status}</span>
              <button onClick={assignToMe} className="btn-secondary text-xs" disabled={submitting}>
                Assign to me
              </button>
              {STATUS_OPTIONS.filter((s) => s !== detail.status).map((s) => (
                <button key={s} onClick={() => changeStatus(s)} className="btn-secondary text-xs" disabled={submitting}>
                  Set {s.replace(/_/g, " ")}
                </button>
              ))}
            </div>

            <div className="border border-gray-200 rounded-lg max-h-64 overflow-y-auto p-3 space-y-3 bg-gray-50">
              {(detail.messages || []).length === 0 ? (
                <p className="text-sm text-gray-500">No messages yet.</p>
              ) : (
                (detail.messages || []).map((m: any) => (
                  <div key={m.id} className={`text-sm ${m.senderRole === "USER" ? "" : "text-right"}`}>
                    <div className={`inline-block rounded-lg px-3 py-2 ${m.internal ? "bg-yellow-100" : m.senderRole === "USER" ? "bg-white border border-gray-200" : "bg-primary-100"}`}>
                      <p className="text-gray-800">{m.message}</p>
                      <p className="text-[10px] text-gray-400 mt-1">
                        {m.senderRole}{m.internal ? " · internal" : ""} · {formatDateTime(m.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div>
              <textarea className="input-field" rows={3} placeholder="Type a reply..." value={reply} onChange={(e) => setReply(e.target.value)} />
              <div className="flex justify-end mt-2">
                <button onClick={sendReply} className="btn-primary text-sm" disabled={submitting || !reply.trim()}>
                  {submitting ? "Sending..." : "Send Reply"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
