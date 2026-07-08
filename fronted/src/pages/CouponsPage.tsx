import { useState } from "react";
import { Ticket, Copy, Check } from "lucide-react";
import toast from "react-hot-toast";

interface Coupon {
  code: string;
  title: string;
  detail: string;
  color: string;
}

const COUPONS: Coupon[] = [
  { code: "FIRST10", title: "10% OFF First Booking", detail: "Valid on your first confirmed booking. Max ₹2,000.", color: "from-primary-500 to-indigo-600" },
  { code: "WEEKEND20", title: "20% OFF Weekend Stays", detail: "On hotel rooms for Fri-Sun check-ins. Max ₹1,500.", color: "from-rose-500 to-pink-600" },
  { code: "BANQUET5", title: "5% OFF Banquet Halls", detail: "On banquet bookings above ₹1,00,000.", color: "from-violet-500 to-purple-600" },
  { code: "FREEVISIT", title: "Free Site Visit", detail: "Complimentary site visit this week on select venues.", color: "from-emerald-500 to-teal-600" },
];

export default function CouponsPage() {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (code: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(code);
      toast.success(`${code} copied`);
      setTimeout(() => setCopied(null), 1500);
    });
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
        <Ticket size={22} /> My Coupons
      </h1>
      <p className="text-sm text-gray-500">Apply these codes at checkout to save on your bookings.</p>

      <div className="space-y-3">
        {COUPONS.map((c) => (
          <div key={c.code} className={`rounded-2xl bg-gradient-to-r ${c.color} text-white p-5 relative overflow-hidden`}>
            <div className="absolute -right-6 -bottom-6 w-28 h-28 rounded-full bg-white/10" />
            <div className="relative flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-lg">{c.title}</p>
                <p className="text-white/80 text-xs mt-1">{c.detail}</p>
              </div>
              <button
                onClick={() => copy(c.code)}
                className="bg-white/95 text-gray-900 font-bold px-3 py-2 rounded-lg text-sm inline-flex items-center gap-1.5 shrink-0"
              >
                {copied === c.code ? <Check size={15} /> : <Copy size={15} />}
                {c.code}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
