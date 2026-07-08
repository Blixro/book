import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import StatCard from "../components/StatCard";
import LineChart from "../components/charts/LineChart";
import DonutChart, { DonutSlice } from "../components/charts/DonutChart";
import { Loading, Empty, PageHeader } from "../components/States";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";

interface DashboardData {
  stats: {
    totalUsers: number;
    activeUsers: number;
    totalVendors: number;
    activeVendors: number;
    pendingVendors: number;
    pendingPayouts: number;
    openTickets: number;
    totalBookings: number;
    totalRevenue: number;
    commissionEarned: number;
  };
  revenue: { today: number; weekly: number; monthly: number; allTime: number };
  bookingsByStatus: Record<string, number>;
  recentBookings: any[];
  recentPayments: any[];
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "#f59e0b",
  CONFIRMED: "#10b981",
  IN_PROGRESS: "#3b82f6",
  COMPLETED: "#6366f1",
  CANCELLED: "#ef4444",
  DISPUTED: "#dc2626",
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const res = await admin.getDashboard();
      setData(res.data.data);
    } catch {
      toast.error("Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loading label="Loading dashboard..." />;
  if (!data) return <Empty message="No dashboard data available" />;

  const { stats, revenue, bookingsByStatus } = data;

  const revenueTrend = [
    { label: "Today", value: revenue.today },
    { label: "This Week", value: revenue.weekly },
    { label: "This Month", value: revenue.monthly },
    { label: "All Time", value: revenue.allTime },
  ];

  const donutData: DonutSlice[] = Object.entries(bookingsByStatus || {}).map(([k, v]) => ({
    label: k,
    value: Number(v),
    color: STATUS_COLORS[k] || "#9ca3af",
  }));

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Platform overview at a glance" />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        <StatCard label="Total Users" value={stats.totalUsers} icon="👥" color="bg-blue-500" hint={`${stats.activeUsers} active`} />
        <StatCard label="Total Vendors" value={stats.totalVendors} icon="🏪" color="bg-green-500" hint={`${stats.activeVendors} approved`} />
        <StatCard label="Total Bookings" value={stats.totalBookings} icon="📅" color="bg-purple-500" />
        <StatCard label="Total Revenue" value={formatCurrency(stats.totalRevenue)} icon="💰" color="bg-yellow-500" />
        <StatCard label="Commission Earned" value={formatCurrency(stats.commissionEarned)} icon="🪙" color="bg-indigo-500" />
        <StatCard label="Pending Vendors" value={stats.pendingVendors} icon="⏳" color="bg-orange-500" />
        <StatCard label="Pending Payouts" value={stats.pendingPayouts} icon="🏦" color="bg-rose-500" />
        <StatCard label="Open Tickets" value={stats.openTickets} icon="🎫" color="bg-cyan-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="card lg:col-span-2">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Revenue Trend</h2>
          <LineChart data={revenueTrend} valueFormatter={formatCurrency} />
        </div>
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Bookings by Status</h2>
          <DonutChart data={donutData} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Recent Bookings</h2>
            <Link to="/bookings" className="text-sm text-primary-600 hover:text-primary-800">
              View all
            </Link>
          </div>
          {data.recentBookings && data.recentBookings.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="table-header">Booking</th>
                    <th className="table-header">Customer</th>
                    <th className="table-header">Amount</th>
                    <th className="table-header">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentBookings.map((b: any) => (
                    <tr key={b.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="table-cell font-medium">
                        <Link to={`/bookings/${b.id}`} className="text-primary-600 hover:underline">
                          {b.bookingNumber}
                        </Link>
                      </td>
                      <td className="table-cell">{b.user?.name || "N/A"}</td>
                      <td className="table-cell">{formatCurrency(b.totalAmount)}</td>
                      <td className="table-cell">
                        <span className={`badge ${statusBadgeClass(b.status)}`}>{b.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty message="No bookings yet" icon="📅" />
          )}
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Recent Payments</h2>
            <Link to="/payments" className="text-sm text-primary-600 hover:text-primary-800">
              View all
            </Link>
          </div>
          {data.recentPayments && data.recentPayments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="table-header">Vendor</th>
                    <th className="table-header">Amount</th>
                    <th className="table-header">Status</th>
                    <th className="table-header">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentPayments.map((p: any) => (
                    <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="table-cell">{p.vendor?.businessName || p.booking?.bookingNumber || "N/A"}</td>
                      <td className="table-cell">{formatCurrency(p.amount)}</td>
                      <td className="table-cell">
                        <span className={`badge ${statusBadgeClass(p.status)}`}>{p.status}</span>
                      </td>
                      <td className="table-cell text-gray-500">{formatDate(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty message="No payments yet" icon="💳" />
          )}
        </div>
      </div>
    </div>
  );
}
