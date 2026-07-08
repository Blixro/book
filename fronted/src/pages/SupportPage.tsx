import { useEffect, useState } from "react";
import { LifeBuoy, ChevronDown, Phone, Plus, Ticket } from "lucide-react";
import toast from "react-hot-toast";
import { supportApi, type SupportTicket } from "../services/api";
import { apiErrorMessage, formatDate, statusBadgeClass } from "../utils/format";

const FAQS = [
  { q: "How does milestone payment work?", a: "For larger bookings the total is split into 2-6 milestones (advance, preparation, pre-event, post-event). You pay each milestone before its due date; funds stay in escrow until the service is delivered." },
  { q: "Is my payment safe?", a: "Yes. All payments are held in a secure escrow wallet and released to the vendor only after the milestone/service is completed, protecting both sides." },
  { q: "What is the cancellation policy?", a: "Typically: 48+ hours before — 100% refund, 24-48 hours — 50%, under 24 hours — no refund. Exact terms are shown on each service's detail page." },
  { q: "Can I request a site visit before booking?", a: "Yes — on a venue's detail page tap “Schedule Site Visit”, pick up to 3 preferred slots, and the vendor confirms one." },
  { q: "How do I get a custom quote?", a: "Use “Request Quote” on a service, share your requirements and budget. The vendor sends a quote you can negotiate before accepting." },
  { q: "How do refunds work?", a: "Eligible refunds (per the cancellation policy) are auto-calculated and returned to your original payment method from the escrow wallet." },
];

const CATEGORIES = ["Booking", "Payment", "Refund", "Vendor Issue", "Account", "Other"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export default function SupportPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState("MEDIUM");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    supportApi
      .listTickets()
      .then((d) => setTickets(Array.isArray(d) ? d : d?.tickets ?? []))
      .catch(() => undefined);
  };
  useEffect(load, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      toast.error("Please fill subject and description");
      return;
    }
    setSubmitting(true);
    try {
      await supportApi.createTicket({ subject, description, category, priority });
      toast.success("Ticket raised — our team will reach out soon");
      setSubject("");
      setDescription("");
      setShowForm(false);
      load();
    } catch (e) {
      toast.error(apiErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
        <LifeBuoy size={22} /> Help & Support
      </h1>

      {/* Quick contact */}
      <div className="grid grid-cols-2 gap-3">
        <a href="tel:18001234567" className="card !p-4 text-center hover:shadow-md transition-shadow">
          <Phone size={20} className="mx-auto text-primary-600 mb-1" />
          <p className="text-sm font-semibold">Call Support</p>
          <p className="text-xs text-gray-500">1800-123-4567</p>
        </a>
        <button onClick={() => setShowForm((s) => !s)} className="card !p-4 text-center hover:shadow-md transition-shadow">
          <Plus size={20} className="mx-auto text-primary-600 mb-1" />
          <p className="text-sm font-semibold">Raise a Ticket</p>
          <p className="text-xs text-gray-500">Get help by email</p>
        </button>
      </div>

      {/* Raise ticket form */}
      {showForm && (
        <form onSubmit={submit} className="card space-y-3">
          <h2 className="font-semibold text-gray-900">Raise a Ticket</h2>
          <input className="input-field" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <select className="input-field" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select className="input-field" value={priority} onChange={(e) => setPriority(e.target.value)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <textarea
            className="input-field min-h-[100px]"
            placeholder="Describe your issue..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
          <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-60">
            {submitting ? "Submitting…" : "Submit Ticket"}
          </button>
        </form>
      )}

      {/* My tickets */}
      {tickets.length > 0 && (
        <div className="card">
          <h2 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Ticket size={18} /> My Tickets
          </h2>
          <div className="divide-y divide-gray-100">
            {tickets.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{t.subject}</p>
                  <p className="text-xs text-gray-400">
                    #{t.ticketNumber} • {formatDate(t.createdAt)}
                  </p>
                </div>
                <span className={`badge ${statusBadgeClass(t.status)} shrink-0`}>{t.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FAQs */}
      <div className="card">
        <h2 className="font-semibold text-gray-900 mb-2">Frequently Asked Questions</h2>
        <div className="divide-y divide-gray-100">
          {FAQS.map((f, i) => (
            <div key={i} className="py-1">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between py-2 text-left"
              >
                <span className="text-sm font-medium text-gray-800">{f.q}</span>
                <ChevronDown
                  size={16}
                  className={`text-gray-400 transition-transform ${openFaq === i ? "rotate-180" : ""}`}
                />
              </button>
              {openFaq === i && <p className="text-sm text-gray-500 pb-3">{f.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
