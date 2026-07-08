import { useEffect, useState } from "react";
import { Gift, Copy, Check, Share2, Users, IndianRupee } from "lucide-react";
import toast from "react-hot-toast";
import { referralsApi, type ReferralDashboard } from "../services/api";
import { apiErrorMessage, formatCurrency } from "../utils/format";

export default function ReferralPage() {
  const [data, setData] = useState<ReferralDashboard | null>(null);
  const [reward, setReward] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [applyCode, setApplyCode] = useState("");

  useEffect(() => {
    referralsApi.getDashboard().then(setData).catch(() => undefined);
    referralsApi
      .getCode()
      .then((c) => setReward(c.reward.description))
      .catch(() => undefined);
  }, []);

  const code = data?.code ?? "";
  const shareText = `Use my code ${code} on ApnaDemand and we both get rewarded on your first booking! https://apnademand.com`;

  const copy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      toast.success("Code copied");
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const share = () => {
    if (navigator.share) {
      navigator.share({ title: "ApnaDemand", text: shareText }).catch(() => undefined);
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank");
    }
  };

  const apply = async () => {
    if (!applyCode.trim()) return;
    try {
      await referralsApi.apply(applyCode.trim().toUpperCase());
      toast.success("Referral code applied!");
      setApplyCode("");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not apply code"));
    }
  };

  const s = data?.summary;

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
        <Gift size={22} className="text-emerald-600" /> Refer & Earn
      </h1>

      {/* Code card */}
      <div className="rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white p-6">
        <p className="text-emerald-50 text-sm">Your referral code</p>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-3xl font-extrabold tracking-wider">{code || "••••••"}</span>
          <button onClick={copy} className="bg-white/20 rounded-lg p-2 hover:bg-white/30">
            {copied ? <Check size={18} /> : <Copy size={18} />}
          </button>
        </div>
        <p className="text-emerald-50 text-xs mt-3">{reward}</p>
        <div className="flex gap-2 mt-4">
          <button onClick={share} className="bg-white text-emerald-600 font-semibold px-4 py-2 rounded-lg text-sm inline-flex items-center gap-1.5">
            <Share2 size={15} /> Share
          </button>
          <button
            onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank")}
            className="bg-white/15 text-white font-medium px-4 py-2 rounded-lg text-sm"
          >
            WhatsApp
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card text-center !p-4">
          <Users size={18} className="mx-auto text-primary-600 mb-1" />
          <p className="text-xl font-bold text-gray-900">{s?.totalReferred ?? 0}</p>
          <p className="text-xs text-gray-500">Referred</p>
        </div>
        <div className="card text-center !p-4">
          <Check size={18} className="mx-auto text-green-600 mb-1" />
          <p className="text-xl font-bold text-gray-900">{s?.completed ?? 0}</p>
          <p className="text-xs text-gray-500">Completed</p>
        </div>
        <div className="card text-center !p-4">
          <IndianRupee size={18} className="mx-auto text-amber-600 mb-1" />
          <p className="text-xl font-bold text-gray-900">{formatCurrency(s?.totalEarned ?? 0)}</p>
          <p className="text-xs text-gray-500">Earned</p>
        </div>
      </div>

      {/* Apply a code */}
      <div className="card">
        <h2 className="font-semibold text-gray-900 mb-2">Have a referral code?</h2>
        <div className="flex gap-2">
          <input
            className="input-field uppercase"
            placeholder="Enter code"
            value={applyCode}
            onChange={(e) => setApplyCode(e.target.value)}
          />
          <button onClick={apply} className="btn-primary shrink-0">Apply</button>
        </div>
      </div>

      {/* History */}
      <div className="card">
        <h2 className="font-semibold text-gray-900 mb-3">Referral History</h2>
        {!data || data.referrals.length === 0 ? (
          <p className="text-sm text-gray-400">No referrals yet. Share your code to start earning!</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {data.referrals.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium text-gray-800">{r.referee?.name ?? "Friend"}</p>
                  <p className="text-xs text-gray-400">{new Date(r.createdAt).toLocaleDateString("en-IN")}</p>
                </div>
                <div className="text-right">
                  <span className={`badge ${r.rewardCredited ? "badge-success" : "badge-warning"}`}>
                    {r.rewardCredited ? "Credited" : r.status}
                  </span>
                  {r.rewardAmount > 0 && (
                    <p className="text-xs text-gray-500 mt-1">{formatCurrency(r.rewardAmount)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
