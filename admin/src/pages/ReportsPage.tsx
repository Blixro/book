import { useState, useEffect, useCallback } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import StatCard from "../components/StatCard";
import BarChart, { BarChartDatum } from "../components/charts/BarChart";
import { Loading, Empty, PageHeader } from "../components/States";
import { formatCurrency, formatNumber, isoDaysAgo, downloadCsv, rowsToCsv } from "../utils/format";

interface RevenueReport {
  period: { start: string; end: string };
  summary: {
    totalRevenue: number;
    totalCommission: number;
    netToVendors: number;
    transactions: number;
  };
  byServiceType: { serviceType: string; revenue: number; bookings: number }[];
  byCategory: { category: string; revenue: number; bookings: number }[];
}

const PERIODS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last year" },
];

export default function ReportsPage() {
  const [report, setReport] = useState<RevenueReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("30");

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await admin.getRevenueReport({ startDate: isoDaysAgo(parseInt(period)) });
      setReport(res.data.data);
    } catch {
      toast.error("Failed to load revenue report");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportCsv = () => {
    if (!report) return;
    const rows = report.byCategory.map((c) => ({
      category: c.category,
      revenue: c.revenue,
      bookings: c.bookings,
    }));
    downloadCsv(`revenue-by-category-${period}d.csv`, rowsToCsv(rows));
    toast.success("Report exported");
  };

  if (loading) return <Loading label="Loading revenue report..." />;
  if (!report) return <Empty message="No revenue data available" icon="🧾" />;

  const categoryBars: BarChartDatum[] = report.byCategory.map((c) => ({
    label: c.category,
    value: c.revenue,
  }));
  const serviceTypeBars: BarChartDatum[] = report.byServiceType.map((s) => ({
    label: s.serviceType,
    value: s.revenue,
  }));

  return (
    <div>
      <PageHeader
        title="Revenue Reports"
        subtitle="Revenue, commission and category breakdowns"
        actions={
          <>
            <select className="input-field w-auto" value={period} onChange={(e) => setPeriod(e.target.value)}>
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
            <button onClick={exportCsv} className="btn-secondary text-sm">Export CSV</button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        <StatCard label="Total Revenue" value={formatCurrency(report.summary.totalRevenue)} icon="💰" color="bg-green-500" />
        <StatCard label="Commission Earned" value={formatCurrency(report.summary.totalCommission)} icon="🪙" color="bg-indigo-500" />
        <StatCard label="Net To Vendors" value={formatCurrency(report.summary.netToVendors)} icon="🏪" color="bg-blue-500" />
        <StatCard label="Transactions" value={formatNumber(report.summary.transactions)} icon="🧾" color="bg-purple-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Revenue by Category</h3>
          <BarChart data={categoryBars} valueFormatter={formatCurrency} color="#16a34a" />
        </div>
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Revenue by Service Type</h3>
          <BarChart data={serviceTypeBars} valueFormatter={formatCurrency} color="#6366f1" />
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        <h3 className="text-lg font-semibold text-gray-900 px-6 pt-5">Commission Breakdown by Category</h3>
        <div className="overflow-x-auto mt-3">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-y border-gray-200">
                <th className="table-header">Category</th>
                <th className="table-header">Bookings</th>
                <th className="table-header">Revenue</th>
                <th className="table-header">Share</th>
              </tr>
            </thead>
            <tbody>
              {report.byCategory.length === 0 ? (
                <tr><td colSpan={4}><Empty message="No category revenue in this period" /></td></tr>
              ) : (
                report.byCategory.map((c) => (
                  <tr key={c.category} className="border-b border-gray-100">
                    <td className="table-cell font-medium">{c.category}</td>
                    <td className="table-cell">{formatNumber(c.bookings)}</td>
                    <td className="table-cell">{formatCurrency(c.revenue)}</td>
                    <td className="table-cell">
                      {report.summary.totalRevenue > 0
                        ? `${((c.revenue / report.summary.totalRevenue) * 100).toFixed(1)}%`
                        : "0%"}
                    </td>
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
