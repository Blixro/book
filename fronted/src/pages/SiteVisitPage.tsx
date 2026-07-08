import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Plus, Trash2 } from "lucide-react";
import { servicesApi, siteVisitsApi } from "../services/api";
import { apiErrorMessage } from "../utils/format";
import type { Service, VisitSlot } from "../types";

const TIME_RANGES = [
  "09:00 - 11:00",
  "11:00 - 13:00",
  "13:00 - 15:00",
  "15:00 - 17:00",
  "17:00 - 19:00",
];

/** Site visit request form with preferred-slot selection (53.2). */
export default function SiteVisitPage() {
  const { serviceId } = useParams();
  const navigate = useNavigate();

  const [service, setService] = useState<Service | null>(null);
  const [slots, setSlots] = useState<VisitSlot[]>([{ date: "", timeRange: TIME_RANGES[0] }]);
  const [purpose, setPurpose] = useState("");
  const [requirements, setRequirements] = useState("");
  const [guestCount, setGuestCount] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!serviceId) return;
    servicesApi
      .getById(serviceId)
      .then(setService)
      .catch(() => undefined);
  }, [serviceId]);

  const updateSlot = (idx: number, patch: Partial<VisitSlot>) =>
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  const addSlot = () => {
    if (slots.length >= 3) {
      toast.error("Up to 3 preferred slots");
      return;
    }
    setSlots((prev) => [...prev, { date: "", timeRange: TIME_RANGES[0] }]);
  };
  const removeSlot = (idx: number) => setSlots((prev) => prev.filter((_, i) => i !== idx));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service || !serviceId) return;
    const validSlots = slots.filter((s) => s.date);
    if (validSlots.length === 0) {
      toast.error("Add at least one preferred slot");
      return;
    }
    setSubmitting(true);
    try {
      await siteVisitsApi.request({
        serviceId,
        preferredSlots: validSlots.map((s) => ({
          date: new Date(s.date).toISOString(),
          timeRange: s.timeRange,
        })),
        purpose: purpose.trim() || undefined,
        requirements: requirements.trim() || undefined,
        guestCount: guestCount ? Number(guestCount) : undefined,
        contact:
          contactName || contactPhone
            ? { name: contactName.trim() || undefined, phone: contactPhone.trim() || undefined }
            : undefined,
      });
      toast.success("Site visit requested!");
      navigate("/site-visits");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not request site visit"));
    } finally {
      setSubmitting(false);
    }
  };

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Schedule a Site Visit</h1>
      <p className="text-gray-500 mb-6">
        {service?.vendor?.businessName || "Vendor"} · {service?.name}
      </p>

      <div className="card">
        <form onSubmit={submit} className="space-y-5">
          <div>
            <label className="label">Preferred Slots</label>
            <div className="space-y-2">
              {slots.map((s, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <input
                    type="date"
                    min={today}
                    className="input-field"
                    value={s.date}
                    onChange={(e) => updateSlot(idx, { date: e.target.value })}
                  />
                  <select
                    className="input-field w-44"
                    value={s.timeRange}
                    onChange={(e) => updateSlot(idx, { timeRange: e.target.value })}
                  >
                    {TIME_RANGES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  {slots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSlot(idx)}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {slots.length < 3 && (
              <button type="button" onClick={addSlot} className="text-sm text-primary-600 inline-flex items-center gap-1 mt-2">
                <Plus size={14} /> Add another slot
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Purpose (optional)</label>
              <input
                className="input-field"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. Wedding venue tour"
              />
            </div>
            <div>
              <label className="label">Expected Guests (optional)</label>
              <input
                type="number"
                min={1}
                className="input-field"
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Contact Name (optional)</label>
              <input className="input-field" value={contactName} onChange={(e) => setContactName(e.target.value)} />
            </div>
            <div>
              <label className="label">Contact Phone (optional)</label>
              <input
                type="tel"
                className="input-field"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Requirements (optional)</label>
            <textarea
              className="input-field"
              rows={3}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="Anything specific you'd like to see..."
            />
          </div>

          <button type="submit" className="btn-primary w-full py-3" disabled={submitting}>
            {submitting ? "Requesting..." : "Request Site Visit"}
          </button>
        </form>
      </div>
    </div>
  );
}
