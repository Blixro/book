import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { CalendarDays, Users } from "lucide-react";
import { quotesApi, servicesApi } from "../services/api";
import { apiErrorMessage } from "../utils/format";
import type { Service } from "../types";

const EVENT_TYPES = [
  "Wedding",
  "Engagement",
  "Birthday",
  "Anniversary",
  "Corporate",
  "Party",
  "Reception",
  "Other",
];

/** Quote request form (53.1). */
export default function QuotePage() {
  const { serviceId } = useParams();
  const navigate = useNavigate();

  const [service, setService] = useState<Service | null>(null);
  const [eventType, setEventType] = useState("Wedding");
  const [eventDate, setEventDate] = useState("");
  const [guestCount, setGuestCount] = useState(100);
  const [budget, setBudget] = useState("");
  const [requirements, setRequirements] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!serviceId) return;
    servicesApi
      .getById(serviceId)
      .then(setService)
      .catch(() => undefined);
  }, [serviceId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service || !serviceId) return;
    if (!eventDate) {
      toast.error("Please select an event date");
      return;
    }
    setSubmitting(true);
    try {
      const req = await quotesApi.request({
        vendorId: service.vendorId,
        serviceId,
        eventType,
        eventDate: new Date(eventDate).toISOString(),
        guestCount,
        budget: budget ? Number(budget) : undefined,
        requirements: requirements.trim() || undefined,
      });
      toast.success("Quote request sent to the vendor!");
      navigate(`/quotes/${req.id}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to send quote request"));
    } finally {
      setSubmitting(false);
    }
  };

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Request a Quote</h1>
      <p className="text-gray-500 mb-6">
        from {service?.vendor?.businessName || "Vendor"} · {service?.name}
      </p>

      <div className="card">
        <form onSubmit={submit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Event Type</label>
              <select className="input-field" value={eventType} onChange={(e) => setEventType(e.target.value)}>
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative">
              <label className="label">Event Date</label>
              <CalendarDays size={16} className="absolute left-3 top-[38px] text-gray-400" />
              <input
                type="date"
                min={today}
                className="input-field pl-9"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </div>
            <div className="relative">
              <label className="label">Expected Guests</label>
              <Users size={16} className="absolute left-3 top-[38px] text-gray-400" />
              <input
                type="number"
                min={1}
                className="input-field pl-9"
                value={guestCount}
                onChange={(e) => setGuestCount(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div>
              <label className="label">Budget (₹, optional)</label>
              <input
                type="number"
                min={0}
                className="input-field"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="Your budget range"
              />
            </div>
          </div>
          <div>
            <label className="label">Requirements</label>
            <textarea
              className="input-field"
              rows={4}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="Describe your requirements in detail..."
              required
            />
          </div>
          <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
            {submitting ? "Sending..." : "Send Quote Request"}
          </button>
        </form>
      </div>
    </div>
  );
}
