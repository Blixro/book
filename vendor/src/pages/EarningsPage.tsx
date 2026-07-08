import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { escrowApi, settlementApi } from "../services/api";
import { formatCurrency, formatDate } from "../utils/format";
import { PageHeader, Spinner, StatCard, StatusBadge, EmptyState } from "../components/ui";
import type { EscrowWallet, Settlement, SettlementPreview } from "../types";

export default function EarningsPage() {
  const [wallet, setWallet] = useState<EscrowWallet | null>(null);
  const [preview, setPreview] = useState<SettlementPreview | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [w, p, s] = await Promise.allSettled([
        escrowApi.wallet(),
        settlementApi.preview(),
        settlementApi.list({ limit: 10 }),
      ]);
      if (w.status === "fulfilled") setWallet(w.value.data.data);
      if (p.status === "fulfilled") setPreview(p.value.data.data);
      if (s.status === "fulfilled") setSettlements(s.value.data.data ?? []);
      if (w.status === "rejected" && p.status === "rejected")
        toast.error("Failed to load earnings");
      setLoading(false);
    })();
  }, []);

  if (loading) return <Spinner />;

  // Lifetime payouts = sum of completed settlement net amounts.
  const settledTotal = settlements
    .filter((s) => s.status === "COMPLETED")
    .reduce((sum, s) => sum + Number(s.netAmount ?? 0), 0);

  return (
    <div>
      <PageHeader
        title="Earnings"
        subtitle="Your escrow balance, commissions and payouts"
        actions={
          <Link to="/settlements" className="btn-primary">
            Request Settlement
          </Link>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-8">
        <StatCard
          label="Available Balance"
          value={formatCurrency(wallet?.availableBalance ?? 0)}
          icon="💵"
          color="bg-green-500"
        />
        <StatCard
          label="Locked (in escrow)"
          value={formatCurrency(wallet?.lockedBalance ?? 0)}
          icon="🔒"
          color="bg-amber-500"
        />
        <StatCard
          label="Settle-able Now"
          value={formatCurrency(preview?.netAmount ?? 0)}
          icon="📤"
          color="bg-blue-500"
          hint={preview ? `${preview.releaseCount} releases` : undefined}
        />
        <StatCard
          label="Lifetime Payouts"
          value={formatCurrency(settledTotal)}
          icon="🏦"
          color="bg-purple-500"
        />
      </div>

      {preview && (
        <div className="card mb-6">
          <h3 className="font-semibold text-gray-900 mb-3">
            Next Settlement Breakdown
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
            <Metric label="Gross Revenue" value={formatCurrency(preview.revenue)} />
            <Metric
              label="Commission"
              value={`- ${formatCurrency(preview.commissionAmount)}`}
            />
            <Metric
              label={`GST (${preview.rates?.gstRatePercent ?? 18}%)`}
              value={`- ${formatCurrency(preview.gstAmount)}`}
            />
            <Metric
              label={`TDS (${preview.rates?.tdsRatePercent ?? 1}%)`}
              value={`- ${formatCurrency(preview.tdsAmount)}`}
            />
            <Metric
              label="Net Payable"
              value={formatCurrency(preview.netAmount)}
              strong
            />
          </div>
        </div>
      )}

      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">Settlement History</h3>
          <Link to="/settlements" className="text-sm text-primary-600">
            View all
          </Link>
        </div>
        {settlements.length === 0 ? (
          <EmptyState title="No settlements yet" icon="🏦" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="table-header">Date</th>
                  <th className="table-header">Revenue</th>
                  <th className="table-header">Commission</th>
                  <th className="table-header">Net</th>
                  <th className="table-header">Status</th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((s) => (
                  <tr key={s.id} className="border-b border-gray-100">
                    <td className="table-cell">{formatDate(s.createdAt)}</td>
                    <td className="table-cell">{formatCurrency(s.amount)}</td>
                    <td className="table-cell">
                      {formatCurrency(s.commissionAmount)}
                    </td>
                    <td className="table-cell font-medium">
                      {formatCurrency(s.netAmount)}
                    </td>
                    <td className="table-cell">
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div>
      <p className="text-gray-500">{label}</p>
      <p className={`${strong ? "text-lg font-bold text-green-600" : "font-medium text-gray-900"}`}>
        {value}
      </p>
    </div>
  );
}
