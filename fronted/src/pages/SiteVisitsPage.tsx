import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { CalendarDays, Clock, Phone, MapPin, User as UserIcon } from "lucide-react";
import { siteVisitsApi } from "../services/api";
import { apiErrorMessage, formatDate, statusBadgeClass } from "../utils/format";
import StarRating from "../components/StarRating";
import type { SiteVisit } from "../types";

/** Site visit list with status, vendor contact, and post-visit feedback (53.2). */
export default function SiteVisitsPage() {
  const [visits, setVisits] = useState<SiteVisit[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    siteVisitsApi
      .myVisits()
      .then(setVisits)
      .catch(() => setVisits([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <p className="text-center py-16 text-gray-500">Loading...</p>;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">My Site Visits</h1>

      {visits.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-gray-500 mb-4">No site visits scheduled yet</p>
          <Link to="/search" className="btn-primary">
            Find Vendors
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {visits.map((v) => (
            <VisitCard key={v.id} visit={v} onChanged={load} />
          ))}
        </div>
      )}
    </div>
  );
}

function VisitCard({ visit, onChanged }: { visit: SiteVisit; onChanged: () => void }) {
  const [showFeedback, setShowFeedback] = useState(false);
  const slots = visit.preferredSlots?.slots || [];
  const confirmed = visit.confirmedSlot;

  return (
    <div className="card">
      <div className="flex justify-between items-start gap-3">
        <div>
          <h3 className="font-semibold text-gray-900">{visit.vendor?.businessName || "Vendor"}</h3>
          <p className="text-sm text-gray-500">{visit.service?.name}</p>
        </div>
        <span className={`badge ${statusBadgeClass(visit.status)}`}>{visit.status}</span>
      </div>

      {/* Confirmed slot + contact */}
      {confirmed?.slot ? (
        <div className="mt-4 bg-green-50 rounded-lg p-3 text-sm space-y-1">
          <p className="font-medium text-green-800 inline-flex items-center gap-1">
            <CalendarDays size={14} /> {formatDate(confirmed.slot.date)} · {confirmed.slot.timeRange}
          </p>
          {confirmed.meetingAddress && (
            <p className="text-gray-600 inline-flex items-center gap-1">
              <MapPin size={14} /> {confirmed.meetingAddress}
            </p>
          )}
          {confirmed.contactName && (
            <p className="text-gray-600 inline-flex items-center gap-1">
              <UserIcon size={14} /> {confirmed.contactName}
            </p>
          )}
          {confirmed.contactPhone && (
            <p className="text-gray-600 inline-flex items-center gap-1">
              <Phone size={14} /> {confirmed.contactPhone}
            </p>
          )}
        </div>
      ) : slots.length > 0 ? (
        <div className="mt-4 text-sm">
          <p className="text-gray-500 mb-1">Preferred slots</p>
          <div className="flex flex-wrap gap-2">
            {slots.map((s, i) => (
              <span key={i} className="inline-flex items-center gap-1 text-xs bg-gray-100 px-2 py-1 rounded-full text-gray-600">
                <Clock size={12} /> {formatDate(s.date)} · {s.timeRange}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {visit.preferredSlots?.purpose && (
        <p className="text-sm text-gray-600 mt-3">Purpose: {visit.preferredSlots.purpose}</p>
      )}

      {/* Post-visit feedback */}
      {visit.status === "COMPLETED" && (
        <div className="mt-4 border-t border-gray-100 pt-4">
          {showFeedback ? (
            <FeedbackForm
              visitId={visit.id}
              onClose={() => setShowFeedback(false)}
              onSubmitted={() => {
                setShowFeedback(false);
                onChanged();
              }}
            />
          ) : (
            <button onClick={() => setShowFeedback(true)} className="btn-secondary">
              Leave Post-Visit Feedback
            </button>
          )}
        </div>
      )}

      <p className="text-xs text-gray-400 mt-3">Requested {formatDate(visit.createdAt)}</p>
    </div>
  );
}

function FeedbackForm({
  visitId,
  onClose,
  onSubmitted,
}: {
  visitId: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [interested, setInterested] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      toast.error("Please rate your visit");
      return;
    }
    setSubmitting(true);
    try {
      await siteVisitsApi.feedback(visitId, {
        rating,
        comment: comment.trim() || undefined,
        interestedInBooking: interested,
      });
      toast.success("Thanks for your feedback!");
      onSubmitted();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not submit feedback"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <p className="label">How was your visit?</p>
        <StarRating value={rating} onChange={setRating} size={24} />
      </div>
      <textarea
        className="input-field"
        rows={2}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Share your experience..."
      />
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={interested} onChange={(e) => setInterested(e.target.checked)} />
        I'm interested in booking this vendor
      </label>
      <div className="flex gap-3">
        <button type="button" onClick={onClose} className="btn-secondary flex-1">
          Cancel
        </button>
        <button type="submit" className="btn-primary flex-1" disabled={submitting}>
          {submitting ? "Submitting..." : "Submit Feedback"}
        </button>
      </div>
    </form>
  );
}
