import { useState, useEffect, useCallback } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import StatCard from "../components/StatCard";
import BarChart, { BarChartDatum } from "../components/charts/BarChart";
import DonutChart, { DonutSlice } from "../components/charts/DonutChart";
import { Loading, Empty, PageHeader } from "../components/States";
import { formatCurrency, formatNumber, isoDaysAgo, downloadCsv, rowsToCsv } from "../utils/format";

interface VendorRow {
  vendorId: string;
  businessName: string;
  status: string;
  revenue: number;
  rating: number;
  reviewCount: number;
  totalBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  completionRate: number;
  avgResponseHours: number | null;
}

interface Summary {
  totalBookings: number;
  totalRevenue: number;
  totalVendors: number;
  totalUsers: number;
  bookingsByStatus: Record<string, number>;
}

const PERIODS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last year" },
];

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b",
  confirmed: "#10b981",
  completed: "#6366f1",
  cancelled: "#ef4444",
};

export default function AnalyticsPage() {
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("90");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const startDate = isoDaysAgo(parseInt(period));
      const [v, s] = await Promise.allSettled([
        admin.getVendorReport({ startDate, limit: 20 }),
        admin.getReports({ startDate }),
      ]);
      if (v.status === "fulfilled") setVendors(v.value.data.data.vendors || []);
      if (s.status === "fulfilled") setSummary(s.value.data.data);
    } catch {
      toast.error("Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const exportVendors = () => {
    if (vendors.length === 0) return;
    downloadCsv(
      `vendor-performance-${period}d.csv`,
      rowsToCsv(
        vendors.map((v) => ({
          vendor: v.businessName,
          status: v.status,
          revenue: v.revenue,
          rating: v.rating,
          reviews: v.reviewCount,
          totalBookings: v.totalBookings,
          completed: v.completedBookings,
          cancelled: v.cancelledBookings,
          completionRate: v.completionRate,
          avgResponseHours: v.avgResponseHours ?? "",
        }))
      )
    );
    toast.success("Vendor report exported");
  };

  if (loading) return <Loading label="Loading analytics..." />;

  const bookingTrend: BarChartDatum[] = summary
    ? Object.entries(summary.bookingsByStatus || {}).map(([k, v]) => ({ label: k, value: Number(v) }))
    : [];

  const statusDonut: DonutSlice[] = summary
    ? Object.entries(summary.bookingsByStatus || {}).map(([k, v]) => ({
        label: k,
        value: Number(v),
        color: STATUS_COLORS[k] || "#9ca3af",
      }))
    : [];

  return (
    <div>
      <PageHeader
        title="Analytics & Reporting"
        subtitle="Vendor performance, booking trends and user behaviour"
        actions={
          <>
            <select className="input-field w-auto" value={period} onChange={(e) => setPeriod(e.target.value)}>
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
            <button onClick={exportVendors} className="btn-secondary text-sm">Export Vendors</button>
          </>
        }
      />

      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
          <StatCard label="Bookings" value={formatNumber(summary.totalBookings)} icon="📅" color="bg-purple-500" />
          <StatCard label="Revenue" value={formatCurrency(summary.totalRevenue)} icon="💰" color="bg-green-500" />
          <StatCard label="Vendors" value={formatNumber(summary.totalVendors)} icon="🏪" color="bg-blue-500" />
          <StatCard label="Users" value={formatNumber(summary.totalUsers)} icon="👥" color="bg-cyan-500" />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Booking Trends by Status</h3>
          <BarChart data={bookingTrend} color="#6366f1" valueFormatter={formatNumber} />
        </div>
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Booking Distribution</h3>
          <DonutChart data={statusDonut} />
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <h3 className="text-lg font-semibold text-gray-900 px-6 pt-5">Vendor Performance</h3>
        <div className="overflow-x-auto mt-3">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-y border-gray-200">
                <th className="table-header">Vendor</th>
                <th className="table-header">Revenue</th>
                <th className="table-header">Rating</th>
                <th className="table-header">Bookings</th>
                <th className="table-header">Completion</th>
                <th className="table-header">Avg Response</th>
              </tr>
            </thead>
            <tbody>
              {vendors.length === 0 ? (
                <tr><td colSpan={6}><Empty message="No vendor activity in this period" icon="📈" /></td></tr>
              ) : (
                vendors.map((v) => (
                  <tr key={v.vendorId} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium">{v.businessName}</td>
                    <td className="table-cell">{formatCurrency(v.revenue)}</td>
                    <td className="table-cell">{v.rating ? `${Number(v.rating).toFixed(1)} ⭐ (${v.reviewCount})` : "—"}</td>
                    <td className="table-cell">
                      {v.totalBookings} <span className="text-xs text-gray-400">({v.completedBookings}✓ / {v.cancelledBookings}✕)</span>
                    </td>
                    <td className="table-cell">{v.completionRate}%</td>
                    <td className="table-cell">{v.avgResponseHours != null ? `${v.avgResponseHours}h` : "—"}</td>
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
