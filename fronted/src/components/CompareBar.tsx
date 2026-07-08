import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Scale, X } from "lucide-react";
import { compare, type CompareItem } from "../utils/compare";

/**
 * Floating bar that appears whenever the user has services queued for
 * comparison. Hidden on the compare page itself.
 */
export default function CompareBar() {
  const [items, setItems] = useState<CompareItem[]>(compare.all());
  const location = useLocation();

  useEffect(() => compare.subscribe(() => setItems(compare.all())), []);

  if (items.length === 0 || location.pathname === "/compare") return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 inset-x-0 z-40 px-4 pointer-events-none">
      <div className="max-w-md mx-auto bg-gray-900 text-white rounded-2xl shadow-xl px-4 py-3 flex items-center gap-3 pointer-events-auto">
        <Scale size={18} className="shrink-0" />
        <span className="text-sm flex-1">
          {items.length} selected to compare
        </span>
        <button onClick={() => compare.clear()} className="text-gray-400 hover:text-white" aria-label="Clear">
          <X size={16} />
        </button>
        <Link to="/compare" className="bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium px-4 py-1.5 rounded-lg">
          Compare
        </Link>
      </div>
    </div>
  );
}
