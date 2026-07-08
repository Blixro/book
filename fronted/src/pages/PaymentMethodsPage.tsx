import { useEffect, useState } from "react";
import { CreditCard, Smartphone, Plus, Trash2, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";

// Saved payment methods are stored on-device only (no card data hits our
// servers). Actual charges always go through the Razorpay checkout at booking
// time — this screen just remembers your preferred handles for convenience.
interface PayMethod {
  id: string;
  type: "UPI" | "CARD";
  label: string; // UPI id or masked card
}

const KEY = "payment_methods";
const read = (): PayMethod[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};
const write = (m: PayMethod[]) => localStorage.setItem(KEY, JSON.stringify(m));

export default function PaymentMethodsPage() {
  const [methods, setMethods] = useState<PayMethod[]>(read());
  const [adding, setAdding] = useState<"UPI" | "CARD" | null>(null);
  const [upi, setUpi] = useState("");
  const [card, setCard] = useState("");

  useEffect(() => write(methods), [methods]);

  const addUpi = () => {
    if (!/^[\w.\-]+@[\w]+$/.test(upi.trim())) {
      toast.error("Enter a valid UPI ID (e.g. name@bank)");
      return;
    }
    setMethods((m) => [...m, { id: crypto.randomUUID(), type: "UPI", label: upi.trim() }]);
    setUpi("");
    setAdding(null);
    toast.success("UPI saved");
  };

  const addCard = () => {
    const digits = card.replace(/\s/g, "");
    if (digits.length < 12) {
      toast.error("Enter a valid card number");
      return;
    }
    setMethods((m) => [
      ...m,
      { id: crypto.randomUUID(), type: "CARD", label: `•••• •••• •••• ${digits.slice(-4)}` },
    ]);
    setCard("");
    setAdding(null);
    toast.success("Card saved");
  };

  const remove = (id: string) => setMethods((m) => m.filter((x) => x.id !== id));

  return (
    <div className="max-w-xl mx-auto px-4 py-6 space-y-5">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
        <CreditCard size={22} /> Payment Methods
      </h1>

      {methods.length === 0 && !adding && (
        <p className="text-sm text-gray-400">No saved payment methods yet.</p>
      )}

      <div className="space-y-2">
        {methods.map((m) => (
          <div key={m.id} className="card !p-4 flex items-center gap-3">
            {m.type === "UPI" ? (
              <Smartphone size={20} className="text-primary-600" />
            ) : (
              <CreditCard size={20} className="text-primary-600" />
            )}
            <div className="flex-1">
              <p className="text-sm font-medium text-gray-800">{m.label}</p>
              <p className="text-xs text-gray-400">{m.type === "UPI" ? "UPI ID" : "Card"}</p>
            </div>
            <button onClick={() => remove(m.id)} className="text-gray-400 hover:text-red-600">
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>

      {adding === "UPI" && (
        <div className="card space-y-3">
          <input className="input-field" placeholder="name@bank" value={upi} onChange={(e) => setUpi(e.target.value)} />
          <div className="flex gap-2">
            <button onClick={addUpi} className="btn-primary">Save UPI</button>
            <button onClick={() => setAdding(null)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}
      {adding === "CARD" && (
        <div className="card space-y-3">
          <input
            className="input-field"
            placeholder="Card number"
            inputMode="numeric"
            value={card}
            onChange={(e) => setCard(e.target.value)}
          />
          <div className="flex gap-2">
            <button onClick={addCard} className="btn-primary">Save Card</button>
            <button onClick={() => setAdding(null)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}

      {!adding && (
        <div className="flex gap-3">
          <button onClick={() => setAdding("UPI")} className="btn-outline inline-flex items-center gap-1.5 flex-1 justify-center">
            <Plus size={16} /> Add UPI
          </button>
          <button onClick={() => setAdding("CARD")} className="btn-outline inline-flex items-center gap-1.5 flex-1 justify-center">
            <Plus size={16} /> Add Card
          </button>
        </div>
      )}

      <p className="text-xs text-gray-400 flex items-center gap-1.5">
        <ShieldCheck size={13} /> Stored on your device only. Payments are processed securely via Razorpay at checkout.
      </p>
    </div>
  );
}
