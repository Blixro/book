import { useState } from "react";
import toast from "react-hot-toast";
import { X } from "lucide-react";
import { reviewsApi } from "../services/api";
import { apiErrorMessage } from "../utils/format";
import StarRating from "./StarRating";
import type { Review } from "../types";

const CATEGORY_DIMENSIONS = [
  { key: "service", label: "Service" },
  { key: "value", label: "Value for Money" },
  { key: "cleanliness", label: "Cleanliness" },
  { key: "amenities", label: "Amenities" },
] as const;

/**
 * Review submission form (Task 53.3). Tied to a COMPLETED booking. Supports an
 * overall rating, optional per-category ratings, a comment and photo URLs.
 */
export default function ReviewForm({
  bookingId,
  onSubmitted,
  onClose,
}: {
  bookingId: string;
  onSubmitted?: (review: Review) => void;
  onClose?: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [categoryRatings, setCategoryRatings] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photoInput, setPhotoInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const addPhoto = () => {
    const url = photoInput.trim();
    if (!url) return;
    if (photoUrls.length >= 10) {
      toast.error("Up to 10 photos allowed");
      return;
    }
    setPhotoUrls((p) => [...p, url]);
    setPhotoInput("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      toast.error("Please select an overall rating");
      return;
    }
    setSubmitting(true);
    try {
      const review = await reviewsApi.create({
        bookingId,
        rating,
        categoryRatings: Object.keys(categoryRatings).length ? categoryRatings : undefined,
        comment: comment.trim() || undefined,
        photos: photoUrls.length ? photoUrls : undefined,
      });
      toast.success("Thanks for your review!");
      onSubmitted?.(review);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not submit review"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Write a Review</h3>
        {onClose && (
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={18} />
          </button>
        )}
      </div>

      <div>
        <p className="label">Overall Rating</p>
        <StarRating value={rating} onChange={setRating} size={28} />
      </div>

      <div>
        <p className="label">Rate by Category (optional)</p>
        <div className="grid grid-cols-2 gap-3">
          {CATEGORY_DIMENSIONS.map((d) => (
            <div key={d.key} className="flex items-center justify-between">
              <span className="text-sm text-gray-600">{d.label}</span>
              <StarRating
                size={16}
                value={categoryRatings[d.key] || 0}
                onChange={(v) => setCategoryRatings((p) => ({ ...p, [d.key]: v }))}
              />
            </div>
          ))}
        </div>
      </div>

      <div>
        <label className="label">Your Review</label>
        <textarea
          className="input-field"
          rows={4}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Share details of your experience..."
        />
      </div>

      <div>
        <label className="label">Add Photos (optional)</label>
        <div className="flex gap-2">
          <input
            className="input-field"
            placeholder="Photo URL"
            value={photoInput}
            onChange={(e) => setPhotoInput(e.target.value)}
          />
          <button type="button" onClick={addPhoto} className="btn-secondary shrink-0">
            Add
          </button>
        </div>
        {photoUrls.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {photoUrls.map((url, i) => (
              <div key={`${url}-${i}`} className="relative">
                <img src={url} alt="" className="w-16 h-16 object-cover rounded-lg" />
                <button
                  type="button"
                  onClick={() => setPhotoUrls((p) => p.filter((_, idx) => idx !== i))}
                  className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <button type="submit" className="btn-primary w-full py-2.5" disabled={submitting}>
        {submitting ? "Submitting..." : "Submit Review"}
      </button>
    </form>
  );
}
