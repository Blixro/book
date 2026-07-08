import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Pagination from "../components/Pagination";
import { Loading, Empty, PageHeader, FilterTabs } from "../components/States";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";

const FILTERS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "DISPUTED", label: "Disputed" },
];

export default function BookingsPage() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    loadBookings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, page]);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const params: any = { page, limit: 20 };
      if (filter) params.status = filter;
      const res = await admin.getBookings(params);
      setBookings(res.data.data.bookings || []);
      setTotal(res.data.data.total || 0);
    } catch {
      toast.error("Failed to load bookings");
    } finally {
      setLoading(false);
    }
  };

  const filtered = bookings.filter((b) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.bookingNumber?.toLowerCase().includes(q) ||
      b.user?.name?.toLowerCase().includes(q) ||
      b.vendor?.businessName?.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div>
      <PageHeader title="Bookings" subtitle="View and manage all platform bookings" />

      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <FilterTabs options={FILTERS} value={filter} onChange={(v) => { setFilter(v); setPage(1); }} />
        <input
          className="input-field w-full sm:w-64"
          placeholder="Search booking no / customer / vendor..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Booking No</th>
                <th className="table-header">Customer</th>
                <th className="table-header">Vendor</th>
                <th className="table-header">Event Date</th>
                <th className="table-header">Amount</th>
                <th className="table-header">Payment</th>
                <th className="table-header">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><Loading /></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7}><Empty message="No bookings found" icon="📅" /></td></tr>
              ) : (
                filtered.map((b) => (
                  <tr
                    key={b.id}
                    className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer"
                    onClick={() => navigate(`/bookings/${b.id}`)}
                  >
                    <td className="table-cell font-medium text-primary-600">{b.bookingNumber}</td>
                    <td className="table-cell">{b.user?.name || "N/A"}</td>
                    <td className="table-cell">{b.vendor?.businessName || "N/A"}</td>
                    <td className="table-cell text-gray-500">{formatDate(b.eventDate)}</td>
                    <td className="table-cell">{formatCurrency(b.totalAmount)}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(b.paymentStatus)}`}>{b.paymentStatus || "—"}</span>
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(b.status)}`}>{b.status}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>
    </div>
  );
}
