import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Minus,
  Plus,
  Check,
  Users,
  BedDouble,
  ShieldCheck,
  Ticket,
  Star,
} from "lucide-react";
import toast from "react-hot-toast";
import { servicesApi } from "../services/api";
import { apiErrorMessage, formatCurrency } from "../utils/format";
import type { RoomTypeOption, Service } from "../types";

const GST_PERCENT = 18;

// Demo coupon codes (client-side estimate only — server applies the authoritative
// discount at checkout).
const COUPONS: Record<string, { type: "flat" | "pct"; value: number; label: string }> = {
  FIRST10: { type: "pct", value: 10, label: "10% off (first booking)" },
  WEEKEND20: { type: "pct", value: 20, label: "20% weekend off" },
  SAVE500: { type: "flat", value: 500, label: "₹500 off" },
};

function Stepper({
  label,
  hint,
  value,
  set,
  min,
  max,
}: {
  label: string;
  hint?: string;
  value: number;
  set: (n: number) => void;
  min: number;
  max: number;
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <div>
        <p className="text-sm font-medium text-gray-800">{label}</p>
        {hint && <p className="text-xs text-gray-400">{hint}</p>}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => set(Math.max(min, value - 1))}
          disabled={value <= min}
          className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 disabled:opacity-40"
        >
          <Minus size={15} />
        </button>
        <span className="w-6 text-center font-semibold">{value}</span>
        <button
          type="button"
          onClick={() => set(Math.min(max, value + 1))}
          disabled={value >= max}
          className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 disabled:opacity-40"
        >
          <Plus size={15} />
        </button>
      </div>
    </div>
  );
}

export default function RoomDetailPage() {
  const { id, roomId } = useParams();
  const navigate = useNavigate();

  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);

  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [rooms, setRooms] = useState(1);
  const [extras, setExtras] = useState<string[]>([]);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    window.scrollTo(0, 0);
    servicesApi
      .getById(id)
      .then(setService)
      .catch((err) => toast.error(apiErrorMessage(err, "Service not found")))
      .finally(() => setLoading(false));
  }, [id]);

  const roomList: RoomTypeOption[] = service?.rooms ?? service?.roomTypes ?? [];
  const room = useMemo(() => roomList.find((r) => r.id === roomId), [roomList, roomId]);
  const maxOccupancy = room?.capacity ?? 4;
  const addOns = service?.pricing ?? [];
  const amenities = (service?.amenities ?? []).filter((a) => a.available !== false);
  const policies = (service?.policies ?? {}) as Record<string, unknown>;

  const toggleExtra = (key: string) =>
    setExtras((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));

  const pricing = useMemo(() => {
    const roomPrice = room?.price ?? 0;
    const roomTotal = roomPrice * rooms;
    const extrasTotal = addOns
      .filter((a) => extras.includes(a.id))
      .reduce((s, a) => s + (a.price || 0), 0);
    const subtotal = roomTotal + extrasTotal;

    let discount = 0;
    if (coupon && COUPONS[coupon]) {
      const c = COUPONS[coupon];
      discount = c.type === "pct" ? Math.round((subtotal * c.value) / 100) : c.value;
    }
    const taxable = Math.max(0, subtotal - discount);
    const gst = Math.round((taxable * GST_PERCENT) / 100);
    const total = taxable + gst;
    return { roomTotal, extrasTotal, subtotal, discount, gst, total };
  }, [room, rooms, addOns, extras, coupon]);

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (COUPONS[code]) {
      setCoupon(code);
      toast.success(`Coupon applied: ${COUPONS[code].label}`);
    } else {
      toast.error("Invalid coupon code");
    }
  };

  const proceed = () => {
    if (!id || !room) return;
    navigate(`/book/${id}?room=${encodeURIComponent(room.id)}&rooms=${rooms}&adults=${adults}&children=${children}`);
  };

  if (loading) return <div className="text-center py-16 text-gray-500">Loading...</div>;
  if (!service || !room)
    return (
      <div className="text-center py-16 text-gray-500">
        Room not found.{" "}
        <Link to={`/services/${id}`} className="text-primary-600">
          Back to property
        </Link>
      </div>
    );

  const groupFits = adults <= maxOccupancy;

  return (
    <div className="max-w-3xl mx-auto px-4 py-4 md:py-6 pb-28">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2 truncate">
            <BedDouble size={20} className="text-primary-600 shrink-0" /> {room.name}
          </h1>
          <p className="text-sm text-gray-500 truncate">{service.name} · {service.vendor?.city}</p>
        </div>
      </div>

      {/* Room facts */}
      <section className="card">
        <h2 className="font-semibold text-gray-900 mb-2">Room Details</h2>
        <div className="grid grid-cols-2 gap-y-1.5 text-sm">
          <span className="text-gray-500">Price</span>
          <span className="text-right font-semibold text-primary-600">
            {formatCurrency(room.price)}/night
          </span>
          <span className="text-gray-500">Max occupancy</span>
          <span className="text-right text-gray-800">{maxOccupancy} guests</span>
          {room.description && (
            <>
              <span className="text-gray-500">About</span>
              <span className="text-right text-gray-800">{room.description}</span>
            </>
          )}
        </div>
      </section>

      {/* Occupancy */}
      <section className="card mt-4">
        <h2 className="font-semibold text-gray-900 flex items-center gap-1.5">
          <Users size={17} /> Occupancy
        </h2>
        <Stepper label="Adults" value={adults} set={setAdults} min={1} max={maxOccupancy} />
        <Stepper label="Children" hint="Under 12 years" value={children} set={setChildren} min={0} max={maxOccupancy} />
        <Stepper label="Rooms" value={rooms} set={setRooms} min={1} max={10} />
        <p className={`text-xs mt-1 flex items-center gap-1 ${groupFits ? "text-emerald-600" : "text-amber-600"}`}>
          <Check size={12} /> {groupFits ? "Perfect for your group!" : `This room fits up to ${maxOccupancy} adults.`}
        </p>
      </section>

      {/* Amenities */}
      {amenities.length > 0 && (
        <section className="card mt-4">
          <h2 className="font-semibold text-gray-900 mb-3">Amenities</h2>
          <div className="grid grid-cols-2 gap-2">
            {amenities.map((a, i) => (
              <div key={a.id || i} className="flex items-center gap-2 text-sm text-gray-700">
                <Check size={15} className="text-emerald-500 shrink-0" /> {a.name}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Extra services */}
      {addOns.length > 0 && (
        <section className="card mt-4">
          <h2 className="font-semibold text-gray-900 mb-2">Extra Services</h2>
          <div className="space-y-2">
            {addOns.map((a) => (
              <label
                key={a.id}
                className={`flex items-center justify-between border rounded-lg px-3 py-2 cursor-pointer ${
                  extras.includes(a.id) ? "border-primary-400 bg-primary-50" : "border-gray-200"
                }`}
              >
                <span className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={extras.includes(a.id)} onChange={() => toggleExtra(a.id)} />
                  {a.name}
                </span>
                <span className="text-sm font-medium text-gray-900">+{formatCurrency(a.price)}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      {/* Coupon */}
      <section className="card mt-4">
        <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-1.5">
          <Ticket size={17} /> Apply Coupon
        </h2>
        <div className="flex gap-2">
          <input
            className="input-field"
            placeholder="e.g. FIRST10"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
          />
          <button onClick={applyCoupon} className="btn-secondary shrink-0">
            Apply
          </button>
        </div>
        <p className="text-xs text-gray-400 mt-1">Try: FIRST10, WEEKEND20, SAVE500 · final discount confirmed at checkout</p>
      </section>

      {/* Pricing */}
      <section className="card mt-4">
        <h2 className="font-semibold text-gray-900 mb-3">Price Summary</h2>
        <dl className="space-y-1.5 text-sm">
          <Line label={`${rooms} room${rooms > 1 ? "s" : ""} × ${formatCurrency(room.price)}`} value={formatCurrency(pricing.roomTotal)} />
          {pricing.extrasTotal > 0 && <Line label="Extra services" value={formatCurrency(pricing.extrasTotal)} />}
          <Line label="Subtotal" value={formatCurrency(pricing.subtotal)} divider />
          {pricing.discount > 0 && <Line label={`Coupon (${coupon})`} value={`- ${formatCurrency(pricing.discount)}`} green />}
          <Line label={`GST (${GST_PERCENT}%)`} value={formatCurrency(pricing.gst)} />
          <Line label="Total" value={formatCurrency(pricing.total)} bold />
        </dl>
        {pricing.discount > 0 && (
          <p className="text-xs text-emerald-600 mt-2">💡 You save {formatCurrency(pricing.discount)}!</p>
        )}
      </section>

      {/* Policies */}
      {Object.keys(policies).length > 0 && (
        <section className="card mt-4">
          <h2 className="font-semibold text-gray-900 mb-2">House Rules & Policies</h2>
          <dl className="space-y-1.5 text-sm">
            {Object.entries(policies).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-gray-500 capitalize shrink-0">{k.replace(/([A-Z])/g, " $1")}</dt>
                <dd className="text-gray-800 text-right">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <Link
        to={`/services/${id}`}
        className="mt-4 inline-flex items-center gap-1 text-sm text-primary-600"
      >
        <Star size={13} /> See full property details & reviews
      </Link>

      <p className="text-[11px] text-gray-400 mt-3 flex items-center gap-1.5">
        <ShieldCheck size={13} /> Payment held in escrow until check-out is complete.
      </p>

      {/* Sticky book bar */}
      <div className="fixed bottom-16 md:bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 px-4 py-2.5 pb-safe">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <div className="shrink-0">
            <p className="text-[11px] text-gray-500 leading-none">Total</p>
            <p className="text-lg font-bold text-primary-600 leading-tight">{formatCurrency(pricing.total)}</p>
          </div>
          <button onClick={proceed} className="btn-primary flex-1">
            Book This Room
          </button>
        </div>
      </div>
    </div>
  );
}

function Line({
  label,
  value,
  bold,
  green,
  divider,
}: {
  label: string;
  value: string;
  bold?: boolean;
  green?: boolean;
  divider?: boolean;
}) {
  return (
    <div
      className={`flex justify-between ${divider ? "border-t border-gray-100 pt-1.5" : ""} ${
        bold ? "border-t border-gray-200 pt-2 text-base font-bold" : ""
      }`}
    >
      <dt className={green ? "text-emerald-600" : bold ? "text-gray-900" : "text-gray-500"}>{label}</dt>
      <dd className={green ? "text-emerald-600" : bold ? "text-primary-600" : "text-gray-800"}>{value}</dd>
    </div>
  );
}
