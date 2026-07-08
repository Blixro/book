import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, Wand2, Star, RefreshCw } from "lucide-react";
import { categoriesApi, searchApi } from "../services/api";
import type { Category, Service } from "../types";
import { formatCurrency } from "../utils/format";

// Rules-based "smart" planner. Splits the budget across the key wedding
// categories using sensible weights, then pulls the best-rated real vendor in
// each category that fits its slice — giving a ready-to-book plan.
const WEIGHTS: { slug: string; label: string; icon: string; weight: number }[] = [
  { slug: "banquet-halls", label: "Banquet Hall", icon: "🏛️", weight: 0.3 },
  { slug: "catering-services", label: "Catering", icon: "🍽️", weight: 0.25 },
  { slug: "decoration", label: "Decoration", icon: "🎨", weight: 0.1 },
  { slug: "photography-videography", label: "Photography", icon: "📸", weight: 0.12 },
  { slug: "dj-music", label: "DJ / Music", icon: "🎵", weight: 0.08 },
  { slug: "salon-beauty", label: "Makeup", icon: "💄", weight: 0.07 },
];

interface PlanRow {
  label: string;
  icon: string;
  allocated: number;
  service: Service | null;
}

export default function AIPlannerPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [eventType, setEventType] = useState("Wedding");
  const [guests, setGuests] = useState(200);
  const [city, setCity] = useState("");
  const [budget, setBudget] = useState(1000000);
  const [plan, setPlan] = useState<PlanRow[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    categoriesApi.getAll().then(setCategories).catch(() => undefined);
  }, []);

  const generate = async () => {
    setLoading(true);
    setPlan(null);
    const slugToId = new Map(categories.map((c) => [c.slug, c.id]));
    const rows = await Promise.all(
      WEIGHTS.map(async (w) => {
        const allocated = Math.round((budget * w.weight) / 1000) * 1000;
        const categoryId = slugToId.get(w.slug);
        let service: Service | null = null;
        if (categoryId) {
          try {
            const r = await searchApi.services({
              categoryId,
              maxPrice: allocated,
              sort: "rating",
              limit: 1,
              city: city || undefined,
            });
            service = r.results?.[0] ?? null;
          } catch {
            service = null;
          }
        }
        return { label: w.label, icon: w.icon, allocated, service };
      })
    );
    setPlan(rows);
    setLoading(false);
  };

  const planTotal = plan?.reduce((s, r) => s + (r.service?.basePrice ?? r.allocated), 0) ?? 0;

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Sparkles size={22} className="text-primary-600" /> AI Event Planner
        </h1>
        <p className="text-sm text-gray-500">
          Tell us your event and budget — we'll build a smart plan with the best vendors.
        </p>
      </div>

      {/* Input */}
      <div className="card grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Event Type</label>
          <select className="input-field" value={eventType} onChange={(e) => setEventType(e.target.value)}>
            {["Wedding", "Engagement", "Reception", "Birthday", "Corporate"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">City</label>
          <input className="input-field" placeholder="e.g. Patna" value={city} onChange={(e) => setCity(e.target.value)} />
        </div>
        <div>
          <label className="label">Guests</label>
          <input type="number" className="input-field" value={guests} onChange={(e) => setGuests(Number(e.target.value))} />
        </div>
        <div>
          <label className="label">Total Budget</label>
          <input type="number" className="input-field" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
        </div>
        <button
          onClick={generate}
          disabled={loading}
          className="sm:col-span-2 bg-ai-gradient text-white py-3 rounded-xl font-semibold inline-flex items-center justify-center gap-2 transition-all hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
        >
          {loading ? <RefreshCw size={18} className="animate-spin" /> : <Wand2 size={18} />}
          {loading ? "Building your plan…" : "Generate Smart Plan"}
        </button>
      </div>

      {/* Result */}
      {plan && (
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">
              Recommended Plan for {guests} guests
            </h2>
            <button onClick={generate} className="text-xs text-primary-600 inline-flex items-center gap-1">
              <RefreshCw size={13} /> Regenerate
            </button>
          </div>
          {plan.map((r) => (
            <div key={r.label} className="border border-gray-200 rounded-xl p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-800 flex items-center gap-1.5">
                  <span>{r.icon}</span> {r.label}
                </span>
                <span className="text-xs text-gray-500">Budget: {formatCurrency(r.allocated)}</span>
              </div>
              {r.service ? (
                <Link to={`/services/${r.service.id}`} className="flex items-center gap-3 mt-2 group">
                  <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-primary-100 to-indigo-100 overflow-hidden flex items-center justify-center shrink-0">
                    {r.service.media?.photos?.[0]?.thumbnail ? (
                      <img src={r.service.media.photos[0].thumbnail} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-bold text-primary-500/60">{r.service.name.charAt(0)}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate group-hover:text-primary-600">{r.service.name}</p>
                    <p className="text-xs text-gray-500 inline-flex items-center gap-1">
                      <Star size={11} className="text-yellow-500 fill-yellow-500" />
                      {Number(r.service.rating ?? 0).toFixed(1)} • from {formatCurrency(r.service.basePrice ?? 0)}
                    </p>
                  </div>
                </Link>
              ) : (
                <p className="text-xs text-gray-400 mt-2">No vendor found in this budget — try increasing the budget.</p>
              )}
            </div>
          ))}
          <div className="border-t border-gray-100 pt-3 flex items-center justify-between">
            <span className="text-sm text-gray-500">Estimated plan total</span>
            <span className="text-lg font-bold text-primary-600">{formatCurrency(planTotal)}</span>
          </div>
          <p className="text-[11px] text-gray-400">
            💡 Suggestions are generated from live vendor ratings and your budget. Tap a vendor to view & book.
          </p>
        </div>
      )}
    </div>
  );
}
