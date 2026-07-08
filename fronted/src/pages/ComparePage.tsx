import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Star, X, Scale, Trophy } from "lucide-react";
import { compare, type CompareItem } from "../utils/compare";
import { formatCurrency } from "../utils/format";

export default function ComparePage() {
  const [items, setItems] = useState<CompareItem[]>(compare.all());
  useEffect(() => compare.subscribe(() => setItems(compare.all())), []);

  const prices = items.map((i) => Number(i.price ?? 0)).filter((n) => n > 0);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;
  const ratings = items.map((i) => Number(i.rating ?? 0));
  const bestRating = ratings.length ? Math.max(...ratings) : 0;

  const rows: { label: string; render: (i: CompareItem) => React.ReactNode }[] = [
    {
      label: "Price",
      render: (i) => {
        const p = Number(i.price ?? 0);
        const tag =
          p > 0 && p === minPrice ? "🟢 Best Value" : p > 0 && p === maxPrice ? "🔴 Highest" : "";
        return (
          <div>
            <p className="font-bold text-primary-600">{i.price != null ? formatCurrency(p) : "—"}</p>
            {tag && <p className="text-[11px] text-gray-500">{tag}</p>}
          </div>
        );
      },
    },
    {
      label: "Rating",
      render: (i) => (
        <span className="inline-flex items-center gap-1 text-sm">
          <Star size={13} className="text-yellow-500 fill-yellow-500" />
          {Number(i.rating ?? 0).toFixed(1)}
          {Number(i.rating ?? 0) === bestRating && bestRating > 0 && (
            <Trophy size={13} className="text-amber-500" />
          )}
        </span>
      ),
    },
    { label: "Reviews", render: (i) => <span className="text-sm">{i.reviewCount ?? 0}</span> },
    { label: "Category", render: (i) => <span className="text-sm">{i.category ?? "—"}</span> },
    { label: "City", render: (i) => <span className="text-sm">{i.city ?? "—"}</span> },
    {
      label: "Featured",
      render: (i) => (i.featured ? "✅" : "❌"),
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-1 flex items-center gap-2">
        <Scale size={22} /> Compare
      </h1>
      <p className="text-sm text-gray-500 mb-6">{items.length} of 3 selected</p>

      {items.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Scale size={40} className="mx-auto mb-3 opacity-40" />
          <p>Nothing to compare yet.</p>
          <Link to="/search" className="text-primary-600 text-sm mt-2 inline-block">
            Browse services and tap “Compare” →
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[520px]">
            <thead>
              <tr>
                <th className="w-28" />
                {items.map((i) => (
                  <th key={i.id} className="p-2 align-top">
                    <div className="card !p-3 relative">
                      <button
                        onClick={() => compare.remove(i.id)}
                        className="absolute top-1.5 right-1.5 text-gray-400 hover:text-red-600"
                      >
                        <X size={15} />
                      </button>
                      <div className="h-20 rounded-lg bg-gradient-to-br from-primary-100 to-indigo-100 overflow-hidden flex items-center justify-center mb-2">
                        {i.image ? (
                          <img src={i.image} alt={i.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xl font-bold text-primary-500/60">{i.name.charAt(0)}</span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-gray-900 line-clamp-2 text-left">{i.name}</p>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-gray-100">
                  <td className="p-2 text-xs font-medium text-gray-500 uppercase">{row.label}</td>
                  {items.map((i) => (
                    <td key={i.id} className="p-2 text-center">
                      {row.render(i)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-gray-100">
                <td />
                {items.map((i) => (
                  <td key={i.id} className="p-2 text-center">
                    <Link to={`/services/${i.id}`} className="btn-primary text-xs px-3 py-1.5 inline-block">
                      View
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          <button onClick={() => compare.clear()} className="text-sm text-red-600 mt-4">
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
