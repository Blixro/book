import { useState } from "react";
import { ThumbsUp } from "lucide-react";
import toast from "react-hot-toast";
import { reviewsApi } from "../services/api";
import { formatDate } from "../utils/format";
import StarRating from "./StarRating";
import type { Review } from "../types";

/** Review display with helpful voting (Task 53.3). */
export default function ReviewList({ reviews }: { reviews: Review[] }) {
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Record<string, boolean>>({});

  const markHelpful = async (id: string) => {
    if (voted[id]) return;
    setVoted((v) => ({ ...v, [id]: true }));
    try {
      const res = await reviewsApi.markHelpful(id);
      setVotes((v) => ({ ...v, [id]: res.helpfulCount }));
    } catch {
      setVoted((v) => ({ ...v, [id]: false }));
      toast.error("Could not register your vote");
    }
  };

  if (reviews.length === 0) {
    return <p className="text-gray-500 text-sm">No reviews yet. Be the first to review.</p>;
  }

  return (
    <div className="space-y-5">
      {reviews.map((r) => {
        const helpfulCount = votes[r.id] ?? r.helpfulCount ?? 0;
        return (
          <div key={r.id} className="border-b border-gray-100 pb-5 last:border-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center font-semibold text-sm">
                  {r.user?.name?.charAt(0).toUpperCase() || "U"}
                </span>
                <div>
                  <p className="text-sm font-medium text-gray-900">{r.user?.name || "Anonymous"}</p>
                  <p className="text-xs text-gray-400">{formatDate(r.createdAt)}</p>
                </div>
              </div>
              <StarRating value={r.rating} readOnly size={16} />
            </div>

            {r.comment && <p className="text-sm text-gray-600 mt-3">{r.comment}</p>}

            {r.photos && r.photos.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {r.photos.map((url, i) => (
                  <img key={`${url}-${i}`} src={url} alt="" className="w-20 h-20 object-cover rounded-lg" />
                ))}
              </div>
            )}

            {r.response && (
              <div className="mt-3 bg-gray-50 rounded-lg p-3">
                <p className="text-xs font-medium text-gray-700">Response from vendor</p>
                <p className="text-sm text-gray-600 mt-1">{r.response}</p>
              </div>
            )}

            <button
              onClick={() => markHelpful(r.id)}
              disabled={voted[r.id]}
              className={`mt-3 inline-flex items-center gap-1.5 text-sm ${
                voted[r.id] ? "text-primary-600" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              <ThumbsUp size={14} /> Helpful{helpfulCount > 0 ? ` (${helpfulCount})` : ""}
            </button>
          </div>
        );
      })}
    </div>
  );
}
