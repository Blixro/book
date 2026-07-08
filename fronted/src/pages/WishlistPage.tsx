import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, Trash2, Star } from "lucide-react";
import { wishlist, type WishItem } from "../utils/wishlist";
import { formatCurrency } from "../utils/format";

export default function WishlistPage() {
  const [items, setItems] = useState<WishItem[]>(wishlist.all());

  useEffect(() => wishlist.subscribe(() => setItems(wishlist.all())), []);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Heart size={22} className="text-rose-500" /> Saved
          </h1>
          <p className="text-sm text-gray-500">{items.length} saved item{items.length === 1 ? "" : "s"}</p>
        </div>
        {items.length > 0 && (
          <button
            onClick={() => wishlist.clear()}
            className="text-sm text-red-600 hover:text-red-700 inline-flex items-center gap-1.5"
          >
            <Trash2 size={15} /> Clear all
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Heart size={40} className="mx-auto mb-3 opacity-40" />
          <p>No saved items yet</p>
          <Link to="/search" className="text-primary-600 text-sm mt-2 inline-block">
            Explore venues & services →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {items.map((it) => (
            <div key={it.id} className="card !p-0 overflow-hidden group">
              <Link to={it.kind === "vendor" ? `/vendors/${it.id}` : `/services/${it.id}`}>
                <div className="relative h-32 bg-gradient-to-br from-primary-100 to-indigo-100 flex items-center justify-center overflow-hidden">
                  {it.image ? (
                    <img src={it.image} alt={it.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-3xl font-bold text-primary-500/60">{it.name.charAt(0)}</span>
                  )}
                </div>
              </Link>
              <div className="p-3">
                <Link
                  to={it.kind === "vendor" ? `/vendors/${it.id}` : `/services/${it.id}`}
                  className="font-semibold text-gray-900 text-sm truncate block hover:text-primary-600"
                >
                  {it.name}
                </Link>
                <div className="flex items-center justify-between mt-1">
                  <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                    <Star size={12} className="text-yellow-500 fill-yellow-500" />
                    {Number(it.rating ?? 0).toFixed(1)}
                  </span>
                  {it.price != null && (
                    <span className="text-primary-600 font-bold text-sm">{formatCurrency(it.price)}</span>
                  )}
                </div>
                <button
                  onClick={() => wishlist.remove(it.id)}
                  className="mt-2 w-full text-xs text-red-600 hover:bg-red-50 rounded-lg py-1.5 inline-flex items-center justify-center gap-1"
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
