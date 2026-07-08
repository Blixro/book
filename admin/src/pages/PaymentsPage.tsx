import { useState, useEffect } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import StatCard from "../components/StatCard";
import { Loading, Empty, PageHeader, FilterTabs } from "../components/States";
import { formatCurrency, formatDateTime, statusBadgeClass, downloadCsv, rowsToCsv } from "../utils/format";

const FILTERS = [
  { value: "", label: "All" },
  { value: "PAID", label: "Paid" },
  { value: "PENDING", label: "Pending" },
  { value: "PARTIAL", label: "Partial" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "FAILED", label: "Failed" },
];

export default function PaymentsPage() {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    loadPayments();
  }, []);

  const loadPayments = async () => {
    setLoading(true);
    try {
      const res = await admin.getPayments();
      setPayments(res.data.data || []);
    } catch {
      toast.error("Failed to load payments");
    } finally {
      setLoading(false);
    }
  };

  const filtered = payments.filter((p) => {
    if (filter && p.status !== filter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.orderId?.toLowerCase().includes(q) ||
      p.gatewayPaymentId?.toLowerCase().includes(q) ||
      p.booking?.bookingNumber?.toLowerCase().includes(q) ||
      p.booking?.vendor?.businessName?.toLowerCase().includes(q)
    );
  });

  const totalCaptured = payments
    .filter((p) => p.status === "PAID")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const refunded = payments
    .filter((p) => p.status === "REFUNDED")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const failedCount = payments.filter((p) => p.status === "FAILED").length;

  const exportCsv = () => {
    if (filtered.length === 0) return;
    downloadCsv(
      "payments.csv",
      rowsToCsv(
        filtered.map((p) => ({
          orderId: p.orderId,
          gatewayPaymentId: p.gatewayPaymentId || "",
          vendor: p.booking?.vendor?.businessName || "",
          amount: p.amount,
          method: p.paymentMethod || p.gateway || "",
          status: p.status,
          createdAt: p.createdAt,
        }))
      )
    );
    toast.success("Payments exported");
  };

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle="All payment transactions across the platform"
        actions={<button onClick={exportCsv} className="btn-secondary text-sm">Export CSV</button>}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <StatCard label="Captured" value={formatCurrency(totalCaptured)} icon="💳" color="bg-green-500" />
        <StatCard label="Refunded" value={formatCurrency(refunded)} icon="↩️" color="bg-orange-500" />
        <StatCard label="Failed" value={failedCount} icon="⚠️" color="bg-rose-500" />
      </div>

      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <FilterTabs options={FILTERS} value={filter} onChange={setFilter} />
        <input
          className="input-field w-full sm:w-72"
          placeholder="Search order / txn / vendor..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="table-header">Order ID</th>
                <th className="table-header">Txn / Gateway</th>
                <th className="table-header">Vendor</th>
                <th className="table-header">Amount</th>
                <th className="table-header">Method</th>
                <th className="table-header">Status</th>
                <th className="table-header">Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><Loading /></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7}><Empty message="No payments found" icon="💳" /></td></tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-mono text-xs">{p.orderId || "N/A"}</td>
                    <td className="table-cell font-mono text-xs text-gray-500">{p.gatewayPaymentId || "—"}</td>
                    <td className="table-cell">{p.booking?.vendor?.businessName || "N/A"}</td>
                    <td className="table-cell font-medium">{formatCurrency(p.amount)}</td>
                    <td className="table-cell">{p.paymentMethod || p.gateway || "N/A"}</td>
                    <td className="table-cell">
                      <span className={`badge ${statusBadgeClass(p.status)}`}>{p.status}</span>
                    </td>
                    <td className="table-cell text-gray-500">{formatDateTime(p.createdAt)}</td>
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
