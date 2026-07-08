import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { settlementApi } from "../services/api";
import { formatCurrency, formatDate } from "../utils/format";
import {
  PageHeader,
  Spinner,
  StatCard,
  StatusBadge,
  EmptyState,
  Modal,
  Field,
} from "../components/ui";
import type { Settlement, SettlementPreview } from "../types";

export default function SettlementsPage() {
  const [preview, setPreview] = useState<SettlementPreview | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestOpen, setRequestOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // bank override
  const [overrideBank, setOverrideBank] = useState(false);
  const [accountHolder, setAccountHolder] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [bankName, setBankName] = useState("");
  const [note, setNote] = useState("");

  // statement viewer
  const [statement, setStatement] = useState<any | null>(null);

  const load = async () => {
    const [p, s] = await Promise.allSettled([
      settlementApi.preview(),
      settlementApi.list({ limit: 50 }),
    ]);
    if (p.status === "fulfilled") setPreview(p.value.data.data);
    if (s.status === "fulfilled") setSettlements(s.value.data.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const submitRequest = async () => {
    setBusy(true);
    try {
      const payload: Record<string, unknown> = { note: note || undefined };
      if (overrideBank) {
        payload.bankDetails = {
          accountHolder,
          accountNumber,
          ifsc: ifsc.toUpperCase(),
          bankName,
        };
        payload.saveBankDetails = true;
      }
      await settlementApi.request(payload);
      toast.success("Settlement requested");
      setRequestOpen(false);
      setNote("");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to request settlement");
    } finally {
      setBusy(false);
    }
  };

  const viewStatement = async (id: string) => {
    try {
      const res = await settlementApi.statement(id);
      setStatement(res.data.data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Statement unavailable");
    }
  };

  if (loading) return <Spinner />;

  const canRequest = preview?.canRequest && (preview?.netAmount ?? 0) > 0;

  return (
    <div>
      <PageHeader
        title="Settlements"
        subtitle="Request payouts and track their status"
        actions={
          <button
            className="btn-primary"
            onClick={() => setRequestOpen(true)}
            disabled={!canRequest}
            title={canRequest ? "" : "No settle-able funds available"}
          >
            Request Settlement
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
        <StatCard
          label="Available Balance"
          value={formatCurrency(preview?.availableBalance ?? 0)}
          icon="💵"
          color="bg-green-500"
        />
        <StatCard
          label="Settle-able Net"
          value={formatCurrency(preview?.netAmount ?? 0)}
          icon="📤"
          color="bg-blue-500"
        />
        <StatCard
          label="Releases"
          value={preview?.releaseCount ?? 0}
          icon="🔓"
          color="bg-amber-500"
        />
      </div>

      <div className="card">
        <h3 className="font-semibold text-gray-900 mb-4">Settlement Requests</h3>
        {settlements.length === 0 ? (
          <EmptyState title="No settlement requests yet" icon="🏦" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="table-header">Date</th>
                  <th className="table-header">Revenue</th>
                  <th className="table-header">Deductions</th>
                  <th className="table-header">Net</th>
                  <th className="table-header">Status</th>
                  <th className="table-header">Reference</th>
                  <th className="table-header"></th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((s) => (
                  <tr key={s.id} className="border-b border-gray-100">
                    <td className="table-cell">{formatDate(s.createdAt)}</td>
                    <td className="table-cell">{formatCurrency(s.amount)}</td>
                    <td className="table-cell">
                      {formatCurrency(
                        Number(s.commissionAmount ?? 0) +
                          Number(s.gstAmount ?? 0) +
                          Number(s.tdsAmount ?? 0)
                      )}
                    </td>
                    <td className="table-cell font-medium">
                      {formatCurrency(s.netAmount)}
                    </td>
                    <td className="table-cell">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="table-cell text-xs">
                      {s.transferReference || "—"}
                    </td>
                    <td className="table-cell">
                      <button
                        className="text-primary-600 text-sm"
                        onClick={() => viewStatement(s.id)}
                      >
                        Statement
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Request modal */}
      <Modal
        open={requestOpen}
        title="Request Settlement"
        onClose={() => setRequestOpen(false)}
      >
        <div className="space-y-4">
          <div className="bg-gray-50 rounded-lg p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Net payable</span>
              <span className="font-semibold">
                {formatCurrency(preview?.netAmount ?? 0)}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Drawn from released escrow funds for completed bookings.
            </p>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={overrideBank}
              onChange={(e) => setOverrideBank(e.target.checked)}
            />
            Use different bank details (otherwise on-file details are used)
          </label>

          {overrideBank && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Account Holder">
                <input
                  className="input-field"
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                />
              </Field>
              <Field label="Account Number">
                <input
                  className="input-field"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                />
              </Field>
              <Field label="IFSC">
                <input
                  className="input-field uppercase"
                  value={ifsc}
                  onChange={(e) => setIfsc(e.target.value)}
                />
              </Field>
              <Field label="Bank Name">
                <input
                  className="input-field"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                />
              </Field>
            </div>
          )}

          <Field label="Note (optional)">
            <textarea
              className="input-field"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setRequestOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={submitRequest} disabled={busy}>
              {busy ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Statement viewer */}
      <Modal
        open={!!statement}
        title="Settlement Statement"
        onClose={() => setStatement(null)}
        size="lg"
      >
        {statement && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Settlement ID</span>
              <span className="font-mono text-xs">{statement.settlementId}</span>
            </div>
            {statement.summary && (
              <div className="border border-gray-200 rounded-lg divide-y">
                <Line label="Total Revenue" value={statement.summary.totalRevenue} />
                <Line label="Commission" value={statement.summary.totalCommission} />
                <Line label="GST on Commission" value={statement.summary.gstOnCommission} />
                <Line label="TDS Withheld" value={statement.summary.tdsWithheld} />
                <Line label="Net Payable" value={statement.summary.netPayable} strong />
              </div>
            )}
            {Array.isArray(statement.lineItems) && statement.lineItems.length > 0 && (
              <div>
                <p className="font-medium text-gray-800 mt-2 mb-1">Line Items</p>
                <ul className="text-xs text-gray-600 space-y-1 max-h-48 overflow-y-auto">
                  {statement.lineItems.map((li: any, i: number) => (
                    <li key={i} className="flex justify-between">
                      <span>{li.bookingNumber || li.bookingId || `Item ${i + 1}`}</span>
                      <span>{formatCurrency(li.netAmount ?? li.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function Line({
  label,
  value,
  strong,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between px-3 py-2">
      <span className="text-gray-500">{label}</span>
      <span className={strong ? "font-bold text-green-600" : "text-gray-900"}>
        {formatCurrency(value)}
      </span>
    </div>
  );
}
