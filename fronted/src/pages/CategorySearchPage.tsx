import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  MapPin,
  CalendarDays,
  Clock,
  Users,
  Minus,
  Plus,
  Search as SearchIcon,
  Utensils,
} from "lucide-react";
import { categoriesApi } from "../services/api";
import type { Category } from "../types";
import { formatCurrency } from "../utils/format";

// ---------------------------------------------------------------------------
// Per-category search form configuration
// ---------------------------------------------------------------------------

interface CatConfig {
  title: string;
  dateMode: "single" | "range";
  showTime?: boolean;
  timeSlots?: string[]; // when present, time is a slot chooser (Day/Evening/Full Day)
  eventType?: boolean;
  guests?: { label: string };
  occupancy?: boolean; // adults / children / rooms steppers
  foodPref?: boolean;
  items?: string[];
  menuTypes?: string[];
  liveCounters?: string[];
  equipment?: string[];
  genres?: string[];
  packageTiers?: boolean;
  styles?: string[];
  serviceTypeOptions?: string[];
  homeService?: boolean;
  genderPref?: boolean;
  budget: { min: number; max: number; step: number; unit?: string };
}

const EVENT_TYPES = ["Wedding", "Engagement", "Birthday", "Reception", "Corporate", "Anniversary", "Other"];

const CONFIG: Record<string, CatConfig> = {
  "hotel-rooms": {
    title: "Book a Room",
    dateMode: "range",
    showTime: true,
    occupancy: true,
    budget: { min: 500, max: 20000, step: 100, unit: "per night" },
  },
  "banquet-halls": {
    title: "Book a Banquet Hall",
    dateMode: "range",
    eventType: true,
    timeSlots: ["Morning", "Evening", "Full Day"],
    guests: { label: "Guest Count" },
    foodPref: true,
    budget: { min: 50000, max: 5000000, step: 10000, unit: "total budget" },
  },
  "salon-beauty": {
    title: "Book Makeup / Salon",
    dateMode: "single",
    showTime: true,
    serviceTypeOptions: ["Bridal Makeup", "Party Makeup", "Groom", "Mehndi", "Regular"],
    homeService: true,
    genderPref: true,
    budget: { min: 1000, max: 50000, step: 500, unit: "budget" },
  },
  "tent-house": {
    title: "Book Tent House",
    dateMode: "range",
    eventType: true,
    guests: { label: "Guest Count" },
    items: ["Tent / Shamiana", "Chairs & Tables", "Stage / Dias", "Lighting", "Catering Setup"],
    budget: { min: 18000, max: 600000, step: 5000, unit: "total budget" },
  },
  "photography-videography": {
    title: "Book Photographer",
    dateMode: "single",
    eventType: true,
    packageTiers: true,
    styles: ["Candid", "Traditional", "Cinematic", "Drone"],
    budget: { min: 10000, max: 500000, step: 5000, unit: "budget" },
  },
  "catering-services": {
    title: "Book Catering",
    dateMode: "single",
    eventType: true,
    guests: { label: "Guest Count" },
    menuTypes: ["North Indian", "South Indian", "Chinese", "Continental"],
    liveCounters: ["Dosa Counter", "Chaat Counter", "Pasta Counter"],
    foodPref: true,
    budget: { min: 200, max: 5000, step: 50, unit: "per plate" },
  },
  "dj-music": {
    title: "Book DJ / Music",
    dateMode: "single",
    eventType: true,
    showTime: true,
    equipment: ["Sound System", "Lighting", "LED Wall", "Smoke Machine"],
    genres: ["Bollywood", "Punjabi", "EDM", "Retro"],
    budget: { min: 5000, max: 350000, step: 5000, unit: "budget" },
  },
  "farm-house": {
    title: "Book Farm House",
    dateMode: "range",
    eventType: true,
    guests: { label: "Guest Count" },
    budget: { min: 25000, max: 1200000, step: 5000, unit: "per day" },
  },
  "pandit-priest": {
    title: "Book Pandit / Priest",
    dateMode: "single",
    showTime: true,
    serviceTypeOptions: ["Wedding", "Griha Pravesh", "Satyanarayan", "Havan"],
    budget: { min: 3000, max: 25000, step: 500, unit: "budget" },
  },
  "transport-baraat": {
    title: "Book Transport / Baraat",
    dateMode: "single",
    serviceTypeOptions: ["Car", "Tempo Traveller", "AC Bus", "Baraat Fleet"],
    budget: { min: 8000, max: 150000, step: 2000, unit: "budget" },
  },
  "bar-bartending": {
    title: "Book Bar & Bartending",
    dateMode: "single",
    guests: { label: "Guest Count" },
    budget: { min: 15000, max: 75000, step: 2500, unit: "budget" },
  },
  "live-streaming": {
    title: "Book Live Streaming",
    dateMode: "single",
    showTime: true,
    serviceTypeOptions: ["YouTube", "Facebook", "Private Link"],
    budget: { min: 8000, max: 45000, step: 1000, unit: "budget" },
  },
  "cake-dessert": {
    title: "Order Cake & Dessert",
    dateMode: "single",
    serviceTypeOptions: ["1 kg", "2 kg", "3 kg", "5 kg+"],
    budget: { min: 3500, max: 45000, step: 500, unit: "budget" },
  },
  "sangeet-choreography": {
    title: "Book Choreography",
    dateMode: "single",
    serviceTypeOptions: ["1-2 Dances", "3-4 Dances", "5-6 Dances", "Full Show"],
    budget: { min: 8000, max: 75000, step: 1000, unit: "budget" },
  },
};

const DEFAULT_CONFIG: CatConfig = {
  title: "Search",
  dateMode: "single",
  budget: { min: 1000, max: 200000, step: 1000, unit: "budget" },
};

const todayPlus = (d: number) => {
  const x = new Date();
  x.setDate(x.getDate() + d);
  return x.toISOString().slice(0, 10);
};

// ---------------------------------------------------------------------------
// Small UI helpers
// ---------------------------------------------------------------------------

function Stepper({
  label,
  hint,
  value,
  set,
  min = 0,
  max = 20,
}: {
  label: string;
  hint?: string;
  value: number;
  set: (n: number) => void;
  min?: number;
  max?: number;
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
          className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 disabled:opacity-40"
          disabled={value <= min}
        >
          <Minus size={15} />
        </button>
        <span className="w-6 text-center font-semibold">{value}</span>
        <button
          type="button"
          onClick={() => set(Math.min(max, value + 1))}
          className="w-8 h-8 rounded-full border border-gray-300 flex items-center justify-center text-gray-600 disabled:opacity-40"
          disabled={value >= max}
        >
          <Plus size={15} />
        </button>
      </div>
    </div>
  );
}

const chip = (active: boolean) =>
  `px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
    active
      ? "bg-primary-600 text-white border-primary-600"
      : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-primary-50 hover:text-primary-600"
  }`;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function CategorySearchPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const cfg = CONFIG[slug] ?? DEFAULT_CONFIG;

  const [categories, setCategories] = useState<Category[]>([]);
  const category = useMemo(() => categories.find((c) => c.slug === slug), [categories, slug]);

  // Shared fields
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(todayPlus(1));
  const [endDate, setEndDate] = useState(todayPlus(2));
  const [time, setTime] = useState("18:00");
  const [timeSlot, setTimeSlot] = useState(cfg.timeSlots?.[0] ?? "");
  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [guests, setGuests] = useState(200);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [rooms, setRooms] = useState(1);
  const [foodPref, setFoodPref] = useState("Veg + Non-Veg");
  const [serviceType, setServiceType] = useState(cfg.serviceTypeOptions?.[0] ?? "");
  const [packageTier, setPackageTier] = useState("Premium");
  const [homeService, setHomeService] = useState(true);
  const [gender, setGender] = useState("Female");
  const [multi, setMulti] = useState<Record<string, boolean>>({});
  const [budget, setBudget] = useState(cfg.budget.max);
  const [recent, setRecent] = useState<Array<{ label: string; url: string }>>([]);

  useEffect(() => {
    categoriesApi.getAll().then(setCategories).catch(() => undefined);
  }, []);

  // Load recent searches for this category.
  const recentKey = `recent_search_${slug}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(recentKey);
      setRecent(raw ? JSON.parse(raw) : []);
    } catch {
      setRecent([]);
    }
  }, [recentKey]);

  const toggleMulti = (k: string) => setMulti((m) => ({ ...m, [k]: !m[k] }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const sp = new URLSearchParams();
    if (category) sp.set("categoryId", category.id);
    if (location.trim()) sp.set("city", location.trim());
    sp.set("date", date);
    if (cfg.dateMode === "range") sp.set("endDate", endDate);
    if (cfg.showTime) sp.set("time", time);
    if (cfg.timeSlots) sp.set("slot", timeSlot);
    if (cfg.eventType) sp.set("eventType", eventType);
    if (cfg.guests) sp.set("guests", String(guests));
    if (cfg.occupancy) {
      sp.set("adults", String(adults));
      sp.set("children", String(children));
      sp.set("rooms", String(rooms));
    }
    if (cfg.foodPref) sp.set("food", foodPref);
    if (cfg.serviceTypeOptions) sp.set("type", serviceType);
    if (cfg.packageTiers) sp.set("package", packageTier);
    if (cfg.homeService) sp.set("homeService", String(homeService));
    if (cfg.genderPref) sp.set("gender", gender);
    const chosen = Object.entries(multi).filter(([, v]) => v).map(([k]) => k);
    if (chosen.length) sp.set("features", chosen.join(","));
    sp.set("maxPrice", String(budget));
    const url = `/results?${sp.toString()}`;

    // Persist a friendly recent-search entry for this category.
    const parts = [location.trim(), cfg.guests ? `${guests} guests` : "", cfg.eventType ? eventType : ""].filter(Boolean);
    const label = parts.join(" • ") || cfg.title;
    try {
      const next = [{ label, url }, ...recent.filter((r) => r.url !== url)].slice(0, 5);
      localStorage.setItem(recentKey, JSON.stringify(next));
    } catch {
      /* ignore */
    }

    navigate(url);
  };

  const isHotel = slug === "hotel-rooms";
  const startLabel = isHotel ? "📅 Check-in" : "📅 Start Date";
  const endLabel = isHotel ? "📅 Check-out" : "📅 End Date";

  return (
    <div className="max-w-3xl mx-auto px-4 py-4 md:py-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-xl md:text-2xl font-bold text-gray-900 flex items-center gap-2">
          <span className="text-2xl">{category?.icon}</span> {cfg.title}
        </h1>
      </div>

      <form onSubmit={submit} className="card space-y-5">
        {/* Location + Event type (2-col on desktop) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label">📍 Location</label>
            <div className="relative">
              <MapPin size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="input-field pl-10"
                placeholder="City / Area (e.g. Patna, Bihar)"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
          </div>
          {cfg.eventType && (
            <div>
              <label className="label">🎉 Event Type</label>
              <select className="input-field" value={eventType} onChange={(e) => setEventType(e.target.value)}>
                {EVENT_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">{cfg.dateMode === "range" ? startLabel : "📅 Date"}</label>
            <div className="relative">
              <CalendarDays size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input type="date" className="input-field pl-10" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          {cfg.dateMode === "range" ? (
            <div>
              <label className="label">{endLabel}</label>
              <div className="relative">
                <CalendarDays size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="date" className="input-field pl-10" min={date} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>
          ) : cfg.showTime ? (
            <div>
              <label className="label">⏰ Time</label>
              <div className="relative">
                <Clock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="time" className="input-field pl-10" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>
          ) : null}
        </div>

        {/* Range mode also wants a check-out time */}
        {cfg.dateMode === "range" && cfg.showTime && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">⏰ Check-in time</label>
              <input type="time" className="input-field" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
        )}

        {/* Time slots (Day/Evening/Full Day) */}
        {cfg.timeSlots && (
          <div>
            <label className="label">⏰ Event Time</label>
            <div className="flex flex-wrap gap-2">
              {cfg.timeSlots.map((s) => (
                <button key={s} type="button" onClick={() => setTimeSlot(s)} className={chip(timeSlot === s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Occupancy (rooms) */}
        {cfg.occupancy && (
          <div className="border border-gray-100 rounded-xl p-3">
            <p className="label flex items-center gap-1.5">
              <Users size={15} /> Guests & Rooms
            </p>
            <Stepper label="Adults" value={adults} set={setAdults} min={1} max={20} />
            <Stepper label="Children" hint="Under 12 years" value={children} set={setChildren} min={0} max={10} />
            <Stepper label="Rooms" value={rooms} set={setRooms} min={1} max={10} />
          </div>
        )}

        {/* Guest count */}
        {cfg.guests && (
          <div>
            <label className="label flex items-center gap-1.5">
              <Users size={15} /> {cfg.guests.label}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={50}
                max={5000}
                step={50}
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="flex-1 accent-primary-600"
              />
              <span className="w-16 text-right font-semibold text-primary-600">{guests}</span>
            </div>
          </div>
        )}

        {/* Food preference */}
        {cfg.foodPref && (
          <div>
            <label className="label flex items-center gap-1.5">
              <Utensils size={15} /> Food Preference
            </label>
            <div className="flex flex-wrap gap-2">
              {["Veg Only", "Veg + Non-Veg", "Jain", "Outside Allowed"].map((f) => (
                <button key={f} type="button" onClick={() => setFoodPref(f)} className={chip(foodPref === f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Service type chips (salon/pandit/transport/cake/etc.) */}
        {cfg.serviceTypeOptions && (
          <div>
            <label className="label">Type</label>
            <div className="flex flex-wrap gap-2">
              {cfg.serviceTypeOptions.map((t) => (
                <button key={t} type="button" onClick={() => setServiceType(t)} className={chip(serviceType === t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Package tiers (photography) */}
        {cfg.packageTiers && (
          <div>
            <label className="label">📦 Package</label>
            <div className="flex flex-wrap gap-2">
              {["Basic", "Standard", "Premium", "Luxury"].map((t) => (
                <button key={t} type="button" onClick={() => setPackageTier(t)} className={chip(packageTier === t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Multi-select feature groups (items / menu / counters / equipment / genres / styles) */}
        {(["items", "menuTypes", "liveCounters", "equipment", "genres", "styles"] as const).map((key) => {
          const list = cfg[key];
          if (!list) return null;
          const labels: Record<string, string> = {
            items: "⛺ Items Needed",
            menuTypes: "🍽️ Menu Type",
            liveCounters: "🥘 Live Counters",
            equipment: "🎛️ Equipment",
            genres: "🎶 Music Genre",
            styles: "🎨 Style",
          };
          return (
            <div key={key}>
              <label className="label">{labels[key]}</label>
              <div className="flex flex-wrap gap-2">
                {list.map((it) => (
                  <button key={it} type="button" onClick={() => toggleMulti(it)} className={chip(!!multi[it])}>
                    {it}
                  </button>
                ))}
              </div>
            </div>
          );
        })}

        {/* Home service + gender (salon) */}
        {cfg.homeService && (
          <div className="flex items-center justify-between">
            <span className="label !mb-0">🏠 Home Service</span>
            <div className="flex gap-2">
              {["Yes", "No"].map((v) => (
                <button key={v} type="button" onClick={() => setHomeService(v === "Yes")} className={chip(homeService === (v === "Yes"))}>
                  {v}
                </button>
              ))}
            </div>
          </div>
        )}
        {cfg.genderPref && (
          <div className="flex items-center justify-between">
            <span className="label !mb-0">👤 Artist Gender</span>
            <div className="flex gap-2">
              {["Female", "Male", "Any"].map((g) => (
                <button key={g} type="button" onClick={() => setGender(g)} className={chip(gender === g)}>
                  {g}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Budget */}
        <div>
          <label className="label">💰 Max Budget ({cfg.budget.unit})</label>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={cfg.budget.min}
              max={cfg.budget.max}
              step={cfg.budget.step}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="flex-1 accent-primary-600"
            />
            <span className="w-24 text-right font-semibold text-primary-600">{formatCurrency(budget)}</span>
          </div>
        </div>

        <button
          type="submit"
          className="w-full text-white py-3.5 rounded-xl font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          style={{ backgroundImage: "linear-gradient(135deg, #f97316, #ea580c)", boxShadow: "0 6px 20px rgba(249,115,22,0.4)" }}
        >
          <SearchIcon size={18} /> Search {category?.name ?? ""}
        </button>
      </form>

      <Link to="/" className="text-sm text-primary-600 mt-4 inline-block">
        ← Back to home
      </Link>

      {recent.length > 0 && (
        <div className="mt-6">
          <p className="text-sm font-semibold text-gray-700 mb-2">Recent Searches</p>
          <div className="space-y-2">
            {recent.map((r, i) => (
              <button
                key={i}
                onClick={() => navigate(r.url)}
                className="w-full text-left flex items-center gap-2 border border-gray-200 rounded-xl px-3 py-2.5 hover:border-primary-300 hover:bg-primary-50/40 transition-colors"
              >
                <Clock size={15} className="text-gray-400 shrink-0" />
                <span className="text-sm text-gray-700 truncate">{r.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
