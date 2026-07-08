import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { CalendarDays, Users, Check, Ticket } from "lucide-react";
import { bookingsApi, servicesApi } from "../services/api";
import type { CreateBookingPayload } from "../services/api";
import { apiErrorMessage, formatCurrency } from "../utils/format";
import { estimateMilestones } from "../utils/milestones";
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
const TIME_SLOTS = ["Morning", "Afternoon", "Evening", "Night"];
const TAX_PERCENT = 18;
const PLATFORM_FEE_PERCENT = 10;

// Demo coupon codes (client-side estimate only — server applies the
// authoritative discount at checkout).
const COUPONS: Record<string, { type: "flat" | "pct"; value: number; label: string }> = {
  FIRST10: { type: "pct", value: 10, label: "10% off (first booking)" },
  WEEKEND20: { type: "pct", value: 20, label: "20% weekend off" },
  SAVE500: { type: "flat", value: 500, label: "₹500 off" },
};

/** Booking form: event details, customization, pricing breakdown, milestone plan (52.1). */
export default function BookingPage() {
  const { serviceId } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Event details
  const [eventType, setEventType] = useState("Wedding");
  const [eventDate, setEventDate] = useState("");
  const [eventTime, setEventTime] = useState("Evening");
  const [guestCount, setGuestCount] = useState(100);
  const [specialRequests, setSpecialRequests] = useState("");

  // Customization
  const [roomId, setRoomId] = useState("");
  const [foodMenuId, setFoodMenuId] = useState("");
  const [decorationId, setDecorationId] = useState("");
  const [addOns, setAddOns] = useState<string[]>([]);

  // Coupon
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);

  useEffect(() => {
    if (!serviceId) return;
    setLoading(true);
    servicesApi
      .getById(serviceId)
      .then(setService)
      .catch((err) => toast.error(apiErrorMessage(err, "Service not found")))
      .finally(() => setLoading(false));
  }, [serviceId]);

  // Preselect room + guests when arriving from the Room Detail page.
  useEffect(() => {
    if (!service) return;
    const roomParam = params.get("room");
    const list = service.rooms ?? service.roomTypes ?? [];
    if (roomParam && list.some((r) => r.id === roomParam)) setRoomId(roomParam);
    const adults = Number(params.get("adults") || 0);
    const children = Number(params.get("children") || 0);
    if (adults + children > 0) setGuestCount(adults + children);
    const pkg = params.get("package");
    if (pkg) {
      const list2 = service.vendorPackages ?? [];
      const match = list2.find((p) => p.id === pkg);
      if (match) setSpecialRequests((s) => s || `Selected package: ${match.name}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service]);

  const rooms = service?.rooms ?? service?.roomTypes ?? [];
  const foodMenus = service?.foodMenus ?? [];
  const decorations = service?.decorationPackages ?? [];
  // `pricing` is a JSON object on most services; only treat it as add-on rows
  // when the backend actually returns an array (guards against a runtime crash).
  const addOnOptions = Array.isArray(service?.pricing) ? service.pricing : [];

  const toggleAddOn = (id: string) =>
    setAddOns((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    if (COUPONS[code]) {
      setCoupon(code);
      toast.success(`Coupon applied: ${COUPONS[code].label}`);
    } else {
      setCoupon(null);
      toast.error("Invalid coupon code");
    }
  };

  const pricing = useMemo(() => {
    const base = service?.discountedPrice ?? service?.basePrice ?? 0;
    const room = rooms.find((r) => r.id === roomId);
    const menu = foodMenus.find((m) => m.id === foodMenuId);
    const decoration = decorations.find((d) => d.id === decorationId);
    const selectedAddOns = addOnOptions.filter((a) => addOns.includes(a.id));

    const roomAmount = room?.price ?? 0;
    // Food menus are charged per plate × guest count.
    const foodAmount = menu ? menu.perPlatePrice * guestCount : 0;
    const decorationAmount = decoration?.price ?? 0;
    const addOnAmount = selectedAddOns.reduce((sum, a) => sum + (a.price || 0), 0);

    const baseAmount = base + roomAmount + foodAmount + decorationAmount + addOnAmount;
    let discountAmount = 0;
    if (coupon && COUPONS[coupon]) {
      const c = COUPONS[coupon];
      discountAmount = c.type === "pct" ? Math.round((baseAmount * c.value) / 100) : c.value;
    }
    discountAmount = Math.min(discountAmount, baseAmount);
    const taxable = baseAmount - discountAmount;
    const taxAmount = Math.round((taxable * TAX_PERCENT) / 100);
    const platformFee = Math.round((taxable * PLATFORM_FEE_PERCENT) / 100);
    const total = taxable + taxAmount + platformFee;

    return {
      base,
      roomAmount,
      foodAmount,
      decorationAmount,
      addOnAmount,
      baseAmount,
      discountAmount,
      taxAmount,
      platformFee,
      total,
      lines: [
        { label: "Base service", amount: base },
        ...(roomAmount ? [{ label: `Room: ${room?.name}`, amount: roomAmount }] : []),
        ...(foodAmount
          ? [{ label: `Food (${menu?.name}) × ${guestCount} plates`, amount: foodAmount }]
          : []),
        ...(decorationAmount ? [{ label: `Decoration: ${decoration?.name}`, amount: decorationAmount }] : []),
        ...selectedAddOns.map((a) => ({ label: a.name, amount: a.price })),
      ],
    };
  }, [service, rooms, foodMenus, decorations, addOnOptions, roomId, foodMenuId, decorationId, addOns, guestCount, coupon]);

  const milestones = useMemo(() => estimateMilestones(pricing.total), [pricing.total]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service || !serviceId) return;
    if (!eventDate) {
      toast.error("Please select an event date");
      return;
    }
    setSubmitting(true);
    try {
      const customizations: Record<string, unknown> = {};
      if (roomId) customizations.roomType = roomId;
      if (foodMenuId) customizations.foodMenu = foodMenuId;
      if (decorationId) customizations.decorationPackage = decorationId;
      if (addOns.length) customizations.addOns = addOns;

      const payload: CreateBookingPayload = {
        vendorId: service.vendorId,
        serviceId,
        bookingType: "INSTANT",
        eventType,
        eventDate: new Date(eventDate).toISOString(),
        eventTime,
        guestCount,
        baseAmount: pricing.baseAmount,
        discountAmount: pricing.discountAmount || undefined,
        taxPercent: TAX_PERCENT,
        platformFeePercent: PLATFORM_FEE_PERCENT,
        specialRequests: specialRequests.trim() || undefined,
        customizations: Object.keys(customizations).length ? customizations : undefined,
      };

      const booking = await bookingsApi.create(payload);
      toast.success("Booking created! Complete the advance payment to confirm.");
      navigate(`/bookings/${booking.id}/pay`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Booking failed"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="text-center py-16 text-gray-500">Loading...</div>;
  if (!service) return <div className="text-center py-16 text-gray-500">Service not found</div>;

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Book {service.name}</h1>
      <p className="text-gray-500 mb-6">{service.vendor?.businessName}</p>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Event details */}
          <section className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Event Details</h2>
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
              <div>
                <label className="label">Time Slot</label>
                <select className="input-field" value={eventTime} onChange={(e) => setEventTime(e.target.value)}>
                  {TIME_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative">
                <label className="label">Number of Guests</label>
                <Users size={16} className="absolute left-3 top-[38px] text-gray-400" />
                <input
                  type="number"
                  min={1}
                  className="input-field pl-9"
                  value={guestCount}
                  onChange={(e) => setGuestCount(Math.max(1, Number(e.target.value) || 0))}
                  required
                />
              </div>
            </div>
          </section>

          {/* Customization */}
          {(rooms.length > 0 || foodMenus.length > 0 || decorations.length > 0 || addOnOptions.length > 0) && (
            <section className="card space-y-5">
              <h2 className="text-lg font-semibold text-gray-900">Customize Your Booking</h2>

              {rooms.length > 0 && (
                <Selectable
                  title="Room Type"
                  options={rooms.map((r) => ({
                    id: r.id,
                    name: r.name,
                    sub: r.description,
                    price: r.price,
                  }))}
                  selectedId={roomId}
                  onSelect={(id) => setRoomId((prev) => (prev === id ? "" : id))}
                />
              )}

              {foodMenus.length > 0 && (
                <Selectable
                  title="Food Menu (per plate)"
                  options={foodMenus.map((m) => ({
                    id: m.id,
                    name: m.name,
                    sub: m.type,
                    price: m.perPlatePrice,
                    priceSuffix: "/plate",
                  }))}
                  selectedId={foodMenuId}
                  onSelect={(id) => setFoodMenuId((prev) => (prev === id ? "" : id))}
                />
              )}

              {decorations.length > 0 && (
                <Selectable
                  title="Decoration Package"
                  options={decorations.map((d) => ({
                    id: d.id,
                    name: d.name,
                    sub: d.tier || d.description,
                    price: d.price,
                  }))}
                  selectedId={decorationId}
                  onSelect={(id) => setDecorationId((prev) => (prev === id ? "" : id))}
                />
              )}

              {addOnOptions.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Add-ons</p>
                  <div className="space-y-2">
                    {addOnOptions.map((a) => (
                      <label
                        key={a.id}
                        className={`flex items-center justify-between border rounded-lg px-3 py-2 cursor-pointer ${
                          addOns.includes(a.id) ? "border-primary-400 bg-primary-50" : "border-gray-200"
                        }`}
                      >
                        <span className="flex items-center gap-2 text-sm text-gray-700">
                          <input
                            type="checkbox"
                            checked={addOns.includes(a.id)}
                            onChange={() => toggleAddOn(a.id)}
                          />
                          {a.name}
                        </span>
                        <span className="text-sm font-medium text-gray-900">{formatCurrency(a.price)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Special requests */}
          <section className="card">
            <label className="label">Special Requests (optional)</label>
            <textarea
              className="input-field"
              rows={3}
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              placeholder="Any special requirements..."
            />
          </section>
        </div>

        {/* Pricing + milestones */}
        <div className="space-y-6">
          <section className="card sticky top-20">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Pricing Breakdown</h2>
            <dl className="space-y-2 text-sm">
              {pricing.lines.map((l, i) => (
                <div key={i} className="flex justify-between">
                  <dt className="text-gray-500">{l.label}</dt>
                  <dd className="text-gray-800">{formatCurrency(l.amount)}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-gray-100 pt-2">
                <dt className="text-gray-500">Subtotal</dt>
                <dd className="text-gray-800">{formatCurrency(pricing.baseAmount)}</dd>
              </div>
              {pricing.discountAmount > 0 && (
                <div className="flex justify-between text-green-600">
                  <dt>Coupon ({coupon})</dt>
                  <dd>- {formatCurrency(pricing.discountAmount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-gray-500">Taxes ({TAX_PERCENT}%)</dt>
                <dd className="text-gray-800">{formatCurrency(pricing.taxAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Platform fee ({PLATFORM_FEE_PERCENT}%)</dt>
                <dd className="text-gray-800">{formatCurrency(pricing.platformFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold">
                <dt>Total</dt>
                <dd className="text-primary-600">{formatCurrency(pricing.total)}</dd>
              </div>
            </dl>

            {/* Coupon */}
            <div className="mt-4 border-t border-gray-100 pt-4">
              <p className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                <Ticket size={15} /> Have a coupon?
              </p>
              <div className="flex gap-2">
                <input
                  className="input-field py-2"
                  placeholder="e.g. FIRST10"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                />
                <button type="button" onClick={applyCoupon} className="btn-secondary shrink-0">
                  Apply
                </button>
              </div>
              {coupon && (
                <p className="text-xs text-green-600 mt-1.5">
                  ✓ {COUPONS[coupon].label} applied.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setCoupon(null);
                      setCouponInput("");
                    }}
                    className="text-gray-400 underline"
                  >
                    Remove
                  </button>
                </p>
              )}
            </div>

            {milestones.length > 0 && (
              <div className="mt-5">
                <p className="text-sm font-medium text-gray-700 mb-2">Milestone Payment Plan</p>
                <div className="space-y-2">
                  {milestones.map((m) => (
                    <div key={m.step} className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary-100 text-primary-700 text-xs mr-1.5">
                          {m.step}
                        </span>
                        {m.name} <span className="text-gray-400">({m.dueLabel})</span>
                      </span>
                      <span className="text-gray-900 font-medium">
                        {formatCurrency(m.amount)}
                        <span className="text-gray-400 font-normal ml-1">{m.percentage}%</span>
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
                  <Check size={12} /> First milestone is due now to confirm your booking.
                </p>
              </div>
            )}

            <button type="submit" className="btn-primary w-full py-3 mt-5" disabled={submitting}>
              {submitting ? "Processing..." : "Continue to Payment"}
            </button>
            <p className="text-xs text-gray-400 text-center mt-2">
              By booking you agree to our terms and conditions.
            </p>
          </section>
        </div>
      </form>
    </div>
  );
}

function Selectable({
  title,
  options,
  selectedId,
  onSelect,
}: {
  title: string;
  options: Array<{ id: string; name: string; sub?: string; price: number; priceSuffix?: string }>;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-gray-700 mb-2">{title}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onSelect(o.id)}
            className={`text-left border rounded-lg px-3 py-2 transition-colors ${
              selectedId === o.id ? "border-primary-400 bg-primary-50" : "border-gray-200 hover:border-gray-300"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-gray-900">{o.name}</span>
              <span className="text-sm text-primary-600 font-semibold">
                {formatCurrency(o.price)}
                {o.priceSuffix}
              </span>
            </div>
            {o.sub && <p className="text-xs text-gray-500 mt-0.5">{o.sub}</p>}
          </button>
        ))}
      </div>
    </div>
  );
}
