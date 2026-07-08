import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, Wallet, ArrowDownLeft, ArrowUpRight, RotateCcw } from "lucide-react";
import { escrowApi } from "../services/api";
import type { EscrowTransaction, EscrowWallet } from "../types";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";

// Transaction types that represent money flowing INTO the customer's favour
// (refunds / credits) versus money leaving escrow (deposits / releases).
const CREDIT_TYPES = ["REFUND", "REFUND_CREDIT", "CREDIT"];

function txnIcon(type: string) {
  const t = type.toUpperCase();
  if (CREDIT_TYPES.some((c) => t.includes(c))) return <RotateCcw size={16} className="text-emerald-600" />;
  if (t.includes("RELEASE")) return <ArrowUpRight size={16} className="text-primary-600" />;
  return <ArrowDownLeft size={16} className="text-gray-500" />;
}

function txnLabel(type: string) {
  const t = type.toUpperCase();
  if (t.includes("DEPOSIT")) return "Deposit to Escrow";
  if (t.includes("RELEASE")) return "Released to Vendor";
  if (t.includes("REFUND")) return "Refund Processed";
  return type.replace(/_/g, " ");
}

export default function EscrowWalletPage() {
  const [wallet, setWallet] = useState<EscrowWallet | null>(null);
  const [txns, setTxns] = useState<EscrowTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([escrowApi.wallet(), escrowApi.transactions({ limit: 50 })])
      .then(([w, t]) => {
        if (w.status === "fulfilled") setWallet(w.value);
        if (t.status === "fulfilled") setTxns(t.value ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  const isCredit = (t: EscrowTransaction) => CREDIT_TYPES.some((c) => t.type.toUpperCase().includes(c));

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Wallet size={22} /> Escrow Wallet
        </h1>
        <p className="text-sm text-gray-500">Track money held safely until your services are delivered.</p>
      </div>

      {/* Balance summary */}
      <div className="card bg-gradient-to-br from-primary-600 to-indigo-700 text-white border-0">
        <p className="text-sm text-primary-100">Total Escrow Balance</p>
        <p className="text-3xl font-extrabold mt-1">{formatCurrency(wallet?.balance ?? 0)}</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <div className="bg-white/10 rounded-xl px-4 py-3">
            <p className="text-lg font-bold">{formatCurrency(wallet?.availableBalance ?? 0)}</p>
            <p className="text-xs text-primary-100">Available / Released</p>
          </div>
          <div className="bg-white/10 rounded-xl px-4 py-3">
            <p className="text-lg font-bold">{formatCurrency(wallet?.lockedBalance ?? 0)}</p>
            <p className="text-xs text-primary-100">Pending (in escrow)</p>
          </div>
        </div>
        <p className="text-[11px] text-primary-100 mt-4 flex items-center gap-1.5">
          <ShieldCheck size={13} /> Funds release to the vendor only after the service is delivered.
        </p>
      </div>

      {/* Transaction history */}
      <div className="card">
        <h2 className="font-semibold text-gray-900 mb-3">Transaction History</h2>
        {loading ? (
          <p className="text-sm text-gray-400 py-4">Loading…</p>
        ) : txns.length === 0 ? (
          <div className="text-center py-10 text-gray-400 text-sm">
            No escrow transactions yet.
            <Link to="/search" className="text-primary-600 ml-1">Make a booking →</Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {txns.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                    {txnIcon(t.type)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {t.description || txnLabel(t.type)}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {t.booking?.vendor?.businessName || "—"}
                      {t.booking?.bookingNumber ? ` · #${t.booking.bookingNumber}` : ""} · {formatDate(t.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-sm font-semibold ${isCredit(t) ? "text-emerald-600" : "text-gray-900"}`}>
                    {isCredit(t) ? "+" : "-"} {formatCurrency(Math.abs(t.amount))}
                  </p>
                  <span className={`badge ${statusBadgeClass(t.status)}`}>{t.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
