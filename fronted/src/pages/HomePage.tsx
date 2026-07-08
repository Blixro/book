import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search as SearchIcon,
  MapPin,
  CalendarDays,
  Clock,
  Users,
  Star,
  ShieldCheck,
  Headphones,
  CreditCard,
  BadgeCheck,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Gift,
  Zap,
  ChevronRight,
  Utensils,
} from "lucide-react";
import { categoriesApi, vendorsApi, searchApi } from "../services/api";
import type { Category, Service, Vendor } from "../types";
import { formatCurrency } from "../utils/format";

// ---------------------------------------------------------------------------
// Static visual helpers
// ---------------------------------------------------------------------------

const CATEGORY_GRADIENTS: Record<string, string> = {
  "hotel-rooms": "from-sky-500 to-blue-600",
  "banquet-halls": "from-violet-500 to-purple-600",
  "salon-beauty": "from-pink-500 to-rose-600",
  "tent-house": "from-amber-500 to-orange-600",
  "photography-videography": "from-indigo-500 to-blue-700",
  "catering-services": "from-emerald-500 to-green-600",
  "dj-music": "from-fuchsia-500 to-pink-600",
  "farm-house": "from-lime-500 to-emerald-600",
  "pandit-priest": "from-orange-500 to-amber-600",
  "transport-baraat": "from-cyan-500 to-sky-600",
  "bar-bartending": "from-rose-500 to-red-600",
  "live-streaming": "from-red-500 to-rose-600",
  "cake-dessert": "from-pink-400 to-fuchsia-500",
  "sangeet-choreography": "from-purple-500 to-violet-700",
};

// ---------------------------------------------------------------------------
// Per-category search configuration. Selecting a category tab re-renders the
// search panel with exactly these fields, suggestions and price bands.
// ---------------------------------------------------------------------------

interface PriceBand {
  label: string;
  min?: number;
  max?: number;
}
interface CatSearchConfig {
  dateMode: "single" | "range"; // range = check-in / check-out (stays)
  showTime?: boolean;
  guests?: { label: string; suggestions: number[] };
  cuisine?: boolean; // Veg / Non-Veg / Both / Outside
  extra?: { key: string; label: string; options: string[] };
  priceUnit?: string; // shown next to price chips
  priceBands: PriceBand[];
}

const CUISINE_OPTIONS = ["Veg", "Non-Veg", "Both", "Outside Allowed"];

const DEFAULT_CONFIG: CatSearchConfig = {
  dateMode: "single",
  priceBands: [
    { label: "₹100 – 1,000", min: 100, max: 1000 },
    { label: "₹1,001 – 2,000", min: 1001, max: 2000 },
    { label: "₹2,001 – 5,000", min: 2001, max: 5000 },
    { label: "₹5,001 – 15,000", min: 5001, max: 15000 },
    { label: "₹15,000+", min: 15000 },
  ],
};

const CATEGORY_SEARCH_CONFIG: Record<string, CatSearchConfig> = {
  "banquet-halls": {
    dateMode: "single",
    guests: { label: "Guests", suggestions: [100, 200, 300, 500, 800] },
    cuisine: true,
    priceUnit: "/event",
    priceBands: [
      { label: "Under ₹50K", max: 50000 },
      { label: "₹50K – 1L", min: 50000, max: 100000 },
      { label: "₹1L – 2L", min: 100000, max: 200000 },
      { label: "₹2L – 4L", min: 200000, max: 400000 },
      { label: "₹4L+", min: 400000 },
    ],
  },
  "hotel-rooms": {
    dateMode: "range",
    guests: { label: "Guests & Rooms", suggestions: [1, 2, 4, 6] },
    priceUnit: "/night",
    priceBands: [
      { label: "Under ₹1,000", max: 1000 },
      { label: "₹1,000 – 2,000", min: 1000, max: 2000 },
      { label: "₹2,000 – 5,000", min: 2000, max: 5000 },
      { label: "₹5,000 – 15,000", min: 5000, max: 15000 },
      { label: "₹15,000+", min: 15000 },
    ],
  },
  "salon-beauty": {
    dateMode: "single",
    showTime: true,
    extra: { key: "for", label: "Service For", options: ["Bridal", "Party", "Groom", "Mehndi"] },
    priceBands: [
      { label: "Under ₹1,000", max: 1000 },
      { label: "₹1,000 – 3,000", min: 1000, max: 3000 },
      { label: "₹3,000 – 8,000", min: 3000, max: 8000 },
      { label: "₹8,000 – 20,000", min: 8000, max: 20000 },
      { label: "₹20,000+", min: 20000 },
    ],
  },
  "tent-house": {
    dateMode: "single",
    guests: { label: "Guests", suggestions: [100, 200, 400, 700, 1000] },
    priceUnit: "/event",
    priceBands: [
      { label: "Under ₹40K", max: 40000 },
      { label: "₹40K – 80K", min: 40000, max: 80000 },
      { label: "₹80K – 2L", min: 80000, max: 200000 },
      { label: "₹2L+", min: 200000 },
    ],
  },
  "photography-videography": {
    dateMode: "single",
    extra: { key: "type", label: "Package", options: ["Basic", "Wedding", "Cinematic", "Pre-Wedding"] },
    priceUnit: "/event",
    priceBands: [
      { label: "Under ₹25K", max: 25000 },
      { label: "₹25K – 65K", min: 25000, max: 65000 },
      { label: "₹65K – 1.5L", min: 65000, max: 150000 },
      { label: "₹1.5L+", min: 150000 },
    ],
  },
  "catering-services": {
    dateMode: "single",
    guests: { label: "Plates", suggestions: [50, 100, 150, 300, 500] },
    cuisine: true,
    priceUnit: "/plate",
    priceBands: [
      { label: "Under ₹500", max: 500 },
      { label: "₹500 – 1,000", min: 500, max: 1000 },
      { label: "₹1,000 – 2,000", min: 1000, max: 2000 },
      { label: "₹2,000+", min: 2000 },
    ],
  },
  "dj-music": {
    dateMode: "single",
    showTime: true,
    extra: { key: "setup", label: "Setup", options: ["DJ Only", "DJ + Lights", "Live Band", "Dhol"] },
    priceUnit: "/event",
    priceBands: [
      { label: "Under ₹25K", max: 25000 },
      { label: "₹25K – 55K", min: 25000, max: 55000 },
      { label: "₹55K – 1.5L", min: 55000, max: 150000 },
      { label: "₹1.5L+", min: 150000 },
    ],
  },
  "farm-house": {
    dateMode: "range",
    guests: { label: "Guests", suggestions: [50, 150, 400, 800] },
    priceUnit: "/day",
    priceBands: [
      { label: "Under ₹55K", max: 55000 },
      { label: "₹55K – 1.2L", min: 55000, max: 120000 },
      { label: "₹1.2L – 3L", min: 120000, max: 300000 },
      { label: "₹3L+", min: 300000 },
    ],
  },
  "pandit-priest": {
    dateMode: "single",
    showTime: true,
    extra: { key: "pooja", label: "Pooja Type", options: ["Wedding", "Griha Pravesh", "Satyanarayan", "Havan"] },
    priceBands: [
      { label: "Under ₹5K", max: 5000 },
      { label: "₹5K – 10K", min: 5000, max: 10000 },
      { label: "₹10K – 20K", min: 10000, max: 20000 },
    ],
  },
  "transport-baraat": {
    dateMode: "single",
    extra: { key: "fleet", label: "Fleet", options: ["Car", "Tempo Traveller", "AC Bus", "Baraat Fleet"] },
    priceBands: [
      { label: "Under ₹10K", max: 10000 },
      { label: "₹10K – 30K", min: 10000, max: 30000 },
      { label: "₹30K – 80K", min: 30000, max: 80000 },
      { label: "₹80K+", min: 80000 },
    ],
  },
  "bar-bartending": {
    dateMode: "single",
    guests: { label: "Guests", suggestions: [50, 100, 200, 400] },
    priceBands: [
      { label: "Under ₹20K", max: 20000 },
      { label: "₹20K – 40K", min: 20000, max: 40000 },
      { label: "₹40K – 80K", min: 40000, max: 80000 },
    ],
  },
  "live-streaming": {
    dateMode: "single",
    showTime: true,
    extra: { key: "platform", label: "Platform", options: ["YouTube", "Facebook", "Private Link"] },
    priceBands: [
      { label: "Under ₹10K", max: 10000 },
      { label: "₹10K – 25K", min: 10000, max: 25000 },
      { label: "₹25K – 50K", min: 25000, max: 50000 },
    ],
  },
  "cake-dessert": {
    dateMode: "single",
    extra: { key: "size", label: "Cake Size", options: ["1 kg", "2 kg", "3 kg", "5 kg+"] },
    priceBands: [
      { label: "Under ₹5K", max: 5000 },
      { label: "₹5K – 10K", min: 5000, max: 10000 },
      { label: "₹10K – 20K", min: 10000, max: 20000 },
      { label: "₹20K+", min: 20000 },
    ],
  },
  "sangeet-choreography": {
    dateMode: "single",
    extra: { key: "perf", label: "Performances", options: ["1-2 Dances", "3-4 Dances", "5-6 Dances", "Full Show"] },
    priceBands: [
      { label: "Under ₹10K", max: 10000 },
      { label: "₹10K – 20K", min: 10000, max: 20000 },
      { label: "₹20K – 40K", min: 20000, max: 40000 },
      { label: "₹40K+", min: 40000 },
    ],
  },
};

const getConfig = (slug: string): CatSearchConfig =>
  CATEGORY_SEARCH_CONFIG[slug] ?? DEFAULT_CONFIG;

const STATS = [
  { value: "2,400+", label: "Venues" },
  { value: "50K+", label: "Bookings" },
  { value: "120+", label: "Cities" },
  { value: "4.8★", label: "Rating" },
];

const HOW_IT_WORKS = [
  { icon: SearchIcon, title: "Search", text: "Find venues & vendors" },
  { icon: TrendingUp, title: "Compare", text: "Check prices & reviews" },
  { icon: CalendarDays, title: "Book", text: "Secure your slot" },
  { icon: Sparkles, title: "Enjoy", text: "Celebrate your event" },
];

const TRUST = [
  { icon: BadgeCheck, title: "Verified", text: "All vendors" },
  { icon: ShieldCheck, title: "Free Cancellation", text: "Up to 24hrs" },
  { icon: Headphones, title: "24/7 Support", text: "Always here" },
  { icon: CreditCard, title: "Secure Pay", text: "100% safe" },
];

const TESTIMONIALS = [
  {
    initials: "RK",
    name: "Rahul Kumar",
    meta: "Wedding • 500 guests",
    quote:
      "ApnaDemand made our wedding planning so easy! Found the perfect banquet hall within budget.",
    place: "Grand Palace Banquet, Noida",
  },
  {
    initials: "SP",
    name: "Sneha Patel",
    meta: "Birthday Party • 150 guests",
    quote:
      "Amazing DJ and catering service! Everything was perfectly arranged. Will definitely use again.",
    place: "Royal Garden Lawn, Lucknow",
  },
  {
    initials: "AM",
    name: "Amit Mishra",
    meta: "Corporate Event • 800 guests",
    quote:
      "Booked the entire package — hall, catering, and photography. Saved so much time and money!",
    place: "City Convention Center, Delhi",
  },
];

const todayPlus = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function HomePage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [trending, setTrending] = useState<Service[]>([]);
  const [budget, setBudget] = useState<Service[]>([]);

  useEffect(() => {
    categoriesApi.getAll().then(setCategories).catch(() => undefined);
    vendorsApi
      .getAll({ limit: 8 })
      .then((list) => setVendors(list.slice(0, 8)))
      .catch(() => undefined);
    searchApi
      .services({ sort: "rating", limit: 8 })
      .then((r) => setTrending(r.results ?? []))
      .catch(() => undefined);
    searchApi
      .services({ maxPrice: 50000, sort: "price_asc", limit: 4 })
      .then((r) => setBudget(r.results ?? []))
      .catch(() => undefined);
  }, []);

  const topVendors = useMemo(
    () => [...vendors].sort((a, b) => Number(b.rating ?? 0) - Number(a.rating ?? 0)).slice(0, 4),
    [vendors]
  );

  return (
    <div className="pb-4">
      {/* ============================ HERO ============================ */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-600 via-primary-700 to-indigo-800 text-white">
        <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_20%_20%,white_1px,transparent_1px)] [background-size:28px_28px]" />
        <div className="relative max-w-7xl mx-auto px-4 pt-10 pb-8 md:pt-14 md:pb-14">
          <div className="text-center max-w-3xl mx-auto">
            <span className="inline-flex items-center gap-2 bg-white/15 backdrop-blur px-4 py-1.5 rounded-full text-xs md:text-sm font-medium mb-5">
              <Sparkles size={14} /> Halls • Catering • Photography • DJ & More
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold leading-tight mb-3">
              Plan Your Perfect Event ✨
            </h1>
            <p className="text-primary-100 text-sm md:text-lg mb-7">
              2,400+ Venues • 50,000+ Happy Customers • Across 120+ Cities
            </p>
          </div>

          <CategorySearch categories={categories} navigate={navigate} />

          {/* Stats */}
          <div className="grid grid-cols-4 gap-3 max-w-3xl mx-auto mt-8">
            {STATS.map((s) => (
              <div key={s.label} className="text-center">
                <p className="text-xl md:text-3xl font-extrabold">{s.value}</p>
                <p className="text-[11px] md:text-sm text-primary-100">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================== FLASH SALE ====================== */}
      <div className="max-w-7xl mx-auto px-4 -mt-5 relative z-10">
        <div className="bg-gradient-to-r from-amber-400 to-orange-500 text-white rounded-2xl px-5 py-4 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <Zap size={22} className="shrink-0" />
            <div>
              <p className="font-bold text-sm md:text-base">50% OFF on First Booking!</p>
              <p className="text-[11px] md:text-xs text-amber-50">Limited time offer • Ends soon</p>
            </div>
          </div>
          <Link
            to="/search"
            className="bg-white text-orange-600 text-xs md:text-sm font-semibold px-4 py-2 rounded-lg hover:bg-orange-50 transition-colors whitespace-nowrap"
          >
            Book Now
          </Link>
        </div>
      </div>

      {/* ====================== CATEGORIES ====================== */}
      <Section title="Browse Categories" actionTo="/search" actionLabel="See All">
        <div className="grid grid-cols-4 md:grid-cols-7 gap-3 md:gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/category/${cat.slug}`}
              className="group flex flex-col items-center gap-2 text-center"
            >
              <span
                className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br ${
                  CATEGORY_GRADIENTS[cat.slug] || "from-primary-500 to-primary-700"
                } text-white text-2xl md:text-3xl flex items-center justify-center shadow-md group-hover:scale-105 transition-transform`}
              >
                {cat.icon || "📋"}
              </span>
              <span className="text-[11px] md:text-sm font-medium text-gray-700 leading-tight">
                {cat.name}
              </span>
            </Link>
          ))}
          {categories.length === 0 &&
            Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <span className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gray-100 animate-pulse" />
                <span className="h-3 w-12 bg-gray-100 rounded animate-pulse" />
              </div>
            ))}
        </div>
      </Section>

      {/* ====================== TOP RATED VENDORS ====================== */}
      <Section title="Top Rated Vendors" actionTo="/search" actionLabel="View All" subtitle="Best photographers, caterers, DJs and more">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {topVendors.map((v) => (
            <Link key={v.id} to={`/vendors/${v.id}`} className="card !p-4 hover:shadow-md transition-shadow">
              <div className="w-full h-24 rounded-xl bg-gradient-to-br from-primary-100 to-indigo-100 flex items-center justify-center text-2xl font-bold text-primary-600 mb-3">
                {v.businessName?.charAt(0) || "V"}
              </div>
              <h3 className="font-semibold text-gray-900 text-sm truncate">{v.businessName}</h3>
              <p className="text-xs text-gray-500 truncate">{v.city || "India"}</p>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="inline-flex items-center gap-1 text-gray-700">
                  <Star size={13} className="text-yellow-500 fill-yellow-500" />
                  {Number(v.rating ?? 0).toFixed(1)}
                </span>
                <span className="text-gray-400">{v.totalBookings ?? v._count?.bookings ?? 0} booked</span>
              </div>
            </Link>
          ))}
          {topVendors.length === 0 && (
            <p className="text-gray-400 col-span-full text-center py-8">Loading vendors…</p>
          )}
        </div>
      </Section>

      {/* ====================== TRENDING SERVICES ====================== */}
      {trending.length > 0 && (
        <Section title="Trending Now" actionTo="/search" actionLabel="View All" subtitle="Most booked services this week">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {trending.slice(0, 4).map((s) => (
              <ServiceMiniCard key={s.id} service={s} badge="Trending" />
            ))}
          </div>
        </Section>
      )}

      {/* ====================== WEDDING PACKAGE CTA ====================== */}
      <div className="max-w-7xl mx-auto px-4 my-10">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-rose-500 via-pink-600 to-fuchsia-600 text-white p-6 md:p-10">
          <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/10" />
          <div className="relative">
            <span className="text-xs font-semibold bg-white/20 px-3 py-1 rounded-full">
              💍 WEDDING SEASON SPECIAL
            </span>
            <h3 className="text-2xl md:text-3xl font-bold mt-3">Complete Wedding Package</h3>
            <p className="text-pink-50 mt-2 text-sm md:text-base">
              Hall + Catering + DJ + Photography starting at{" "}
              <span className="font-bold">{formatCurrency(299999)}</span>
            </p>
            <Link
              to="/packages/build"
              className="inline-flex items-center gap-2 bg-white text-pink-600 font-semibold px-5 py-2.5 rounded-xl mt-5 hover:bg-pink-50 transition-colors"
            >
              Explore Packages <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>

      {/* ====================== BUDGET DEALS ====================== */}
      {budget.length > 0 && (
        <Section title="Budget Friendly Deals" actionTo="/results?maxPrice=50000" actionLabel="View All" subtitle="Great venues under ₹50,000">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {budget.slice(0, 4).map((s) => (
              <ServiceMiniCard key={s.id} service={s} badge="Deal" />
            ))}
          </div>
        </Section>
      )}

      {/* ====================== HOW IT WORKS ====================== */}
      <Section title="How It Works">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {HOW_IT_WORKS.map((step, i) => (
            <div key={step.title} className="card text-center !p-5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-primary-100 text-primary-600 flex items-center justify-center mb-3">
                <step.icon size={22} />
              </div>
              <p className="text-xs text-primary-600 font-semibold">Step {i + 1}</p>
              <h4 className="font-semibold text-gray-900 mt-1">{step.title}</h4>
              <p className="text-xs text-gray-500 mt-1">{step.text}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* ====================== TRUST BADGES ====================== */}
      <div className="max-w-7xl mx-auto px-4 mt-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white rounded-2xl border border-gray-200 p-4 md:p-6">
          {TRUST.map((t) => (
            <div key={t.title} className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <t.icon size={20} />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900">{t.title}</p>
                <p className="text-xs text-gray-500">{t.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ====================== TESTIMONIALS ====================== */}
      <Section title="Customer Stories" subtitle="Real experiences from our happy customers">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TESTIMONIALS.map((t) => (
            <div key={t.name} className="card !p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center font-semibold">
                  {t.initials}
                </div>
                <div>
                  <p className="font-semibold text-gray-900 text-sm">{t.name}</p>
                  <p className="text-xs text-gray-500">{t.meta}</p>
                </div>
                <div className="ml-auto flex text-yellow-500">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} size={13} className="fill-yellow-500" />
                  ))}
                </div>
              </div>
              <p className="text-sm text-gray-600 italic">"{t.quote}"</p>
              <p className="text-xs text-gray-400 mt-3 flex items-center gap-1">
                <MapPin size={12} /> {t.place}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* ====================== REFER & EARN ====================== */}
      <div className="max-w-7xl mx-auto px-4 my-10">
        <div className="rounded-3xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Gift size={26} />
            </div>
            <div>
              <h3 className="text-xl font-bold">Refer & Earn ₹500</h3>
              <p className="text-emerald-50 text-sm">
                Invite friends and get ₹500 on their first booking
              </p>
            </div>
          </div>
          <Link
            to="/dashboard"
            className="bg-white text-emerald-600 font-semibold px-6 py-2.5 rounded-xl hover:bg-emerald-50 transition-colors"
          >
            Invite Now
          </Link>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dynamic category-aware search widget
// ---------------------------------------------------------------------------

function CategorySearch({
  categories,
  navigate,
}: {
  categories: Category[];
  navigate: (to: string) => void;
}) {
  // "" => All categories
  const [slug, setSlug] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(todayPlus(1));
  const [endDate, setEndDate] = useState(todayPlus(2));
  const [time, setTime] = useState("18:00");
  const [guests, setGuests] = useState<number | "">("");
  const [cuisine, setCuisine] = useState("");
  const [extra, setExtra] = useState("");
  const [priceIdx, setPriceIdx] = useState<number | null>(null);

  const cfg = getConfig(slug);
  const slugToId = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.slug, c.id));
    return m;
  }, [categories]);

  // Switching category resets the category-specific selections so the panel
  // "auto changes" cleanly for the new category.
  const selectCategory = (next: string) => {
    setSlug(next);
    setGuests("");
    setCuisine("");
    setExtra("");
    setPriceIdx(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const sp = new URLSearchParams();
    const id = slug ? slugToId.get(slug) : undefined;
    if (id) sp.set("categoryId", id);
    if (location.trim()) sp.set("city", location.trim());
    if (date) sp.set("date", date);
    if (cfg.dateMode === "range" && endDate) sp.set("endDate", endDate);
    if (cfg.showTime && time) sp.set("time", time);
    if (cfg.guests && guests) sp.set("guests", String(guests));
    if (cfg.cuisine && cuisine) sp.set("cuisine", cuisine);
    if (cfg.extra && extra) sp.set(cfg.extra.key, extra);
    if (priceIdx != null) {
      const band = cfg.priceBands[priceIdx];
      if (band.min != null) sp.set("minPrice", String(band.min));
      if (band.max != null) sp.set("maxPrice", String(band.max));
    }
    navigate(`/results?${sp.toString()}`);
  };

  const chipBase =
    "px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors border";
  const chipOn = "bg-primary-600 text-white border-primary-600";
  const chipOff = "bg-gray-50 text-gray-600 border-gray-200 hover:bg-primary-50 hover:text-primary-600";

  return (
    <div className="bg-white rounded-2xl shadow-2xl p-3 md:p-5 max-w-5xl mx-auto text-gray-900">
      {/* Category tabs */}
      <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => selectCategory("")}
          className={`${chipBase} ${slug === "" ? chipOn : chipOff}`}
        >
          All Categories
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => selectCategory(c.slug)}
            className={`${chipBase} inline-flex items-center gap-1 ${slug === c.slug ? chipOn : chipOff}`}
          >
            <span>{c.icon}</span>
            {c.name}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-3">
        {/* Primary row: location + date(s) + time */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-4 relative">
            <MapPin size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="w-full pl-10 pr-3 py-3 rounded-xl bg-gray-50 border border-gray-200 outline-none focus:ring-2 focus:ring-primary-500"
              placeholder="Location / City"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          {cfg.dateMode === "range" ? (
            <>
              <div className="md:col-span-3 relative">
                <CalendarDays size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="date"
                  className="w-full pl-10 pr-2 py-3 rounded-xl bg-gray-50 border border-gray-200 outline-none focus:ring-2 focus:ring-primary-500"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  aria-label="Check-in / From date"
                />
              </div>
              <div className="md:col-span-3 relative">
                <CalendarDays size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="date"
                  className="w-full pl-10 pr-2 py-3 rounded-xl bg-gray-50 border border-gray-200 outline-none focus:ring-2 focus:ring-primary-500"
                  value={endDate}
                  min={date}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="Check-out / To date"
                />
              </div>
            </>
          ) : (
            <div className={`relative ${cfg.showTime ? "md:col-span-4" : "md:col-span-5"}`}>
              <CalendarDays size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="date"
                className="w-full pl-10 pr-2 py-3 rounded-xl bg-gray-50 border border-gray-200 outline-none focus:ring-2 focus:ring-primary-500"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Event date"
              />
            </div>
          )}

          {cfg.showTime && (
            <div className="md:col-span-2 relative">
              <Clock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="time"
                className="w-full pl-10 pr-2 py-3 rounded-xl bg-gray-50 border border-gray-200 outline-none focus:ring-2 focus:ring-primary-500"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                aria-label="Time"
              />
            </div>
          )}

          <button
            type="submit"
            className={`${
              cfg.dateMode === "range" || cfg.showTime ? "md:col-span-2" : "md:col-span-3"
            } text-white py-3 rounded-xl font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]`}
            style={{ backgroundImage: "linear-gradient(135deg, #f97316, #ea580c)", boxShadow: "0 6px 20px rgba(249,115,22,0.4)" }}
          >
            <SearchIcon size={18} /> Search
          </button>
        </div>

        {/* Guests + suggestions */}
        {cfg.guests && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <Users size={15} /> {cfg.guests.label}:
            </span>
            {cfg.guests.suggestions.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGuests(g)}
                className={`${chipBase} ${guests === g ? chipOn : chipOff}`}
              >
                {g}
                {cfg.priceUnit === "/plate" ? " plates" : "+"}
              </button>
            ))}
            <input
              type="number"
              min={1}
              placeholder="Custom"
              value={guests}
              onChange={(e) => setGuests(e.target.value ? Number(e.target.value) : "")}
              className="w-24 px-3 py-1.5 rounded-full bg-gray-50 border border-gray-200 text-xs outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
        )}

        {/* Cuisine (food categories) */}
        {cfg.cuisine && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
              <Utensils size={15} /> Cuisine:
            </span>
            {CUISINE_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCuisine(cuisine === c ? "" : c)}
                className={`${chipBase} ${cuisine === c ? chipOn : chipOff}`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {/* Category-specific extra select */}
        {cfg.extra && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-gray-500">{cfg.extra.label}:</span>
            {cfg.extra.options.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setExtra(extra === o ? "" : o)}
                className={`${chipBase} ${extra === o ? chipOn : chipOff}`}
              >
                {o}
              </button>
            ))}
          </div>
        )}

        {/* Price bands (category-specific) */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-gray-500">
            Price {cfg.priceUnit ? <span className="text-gray-400">{cfg.priceUnit}</span> : null}:
          </span>
          {cfg.priceBands.map((b, i) => (
            <button
              key={b.label}
              type="button"
              onClick={() => setPriceIdx(priceIdx === i ? null : i)}
              className={`${chipBase} ${priceIdx === i ? chipOn : chipOff}`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Local presentational components
// ---------------------------------------------------------------------------

function Section({
  title,
  subtitle,
  actionTo,
  actionLabel,
  children,
}: {
  title: string;
  subtitle?: string;
  actionTo?: string;
  actionLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="max-w-7xl mx-auto px-4 mt-10">
      <div className="flex items-end justify-between mb-4">
        <div>
          <h2 className="text-lg md:text-2xl font-bold text-gray-900">{title}</h2>
          {subtitle && <p className="text-xs md:text-sm text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        {actionTo && (
          <Link
            to={actionTo}
            className="text-xs md:text-sm text-primary-600 hover:text-primary-800 font-medium inline-flex items-center gap-0.5 shrink-0"
          >
            {actionLabel || "View All"} <ChevronRight size={15} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function ServiceMiniCard({ service, badge }: { service: Service; badge?: string }) {
  const photo = service.media?.photos?.[0]?.thumbnail || service.media?.photos?.[0]?.url;
  const price = service.discountedPrice ?? service.basePrice;
  return (
    <Link to={`/services/${service.id}`} className="card !p-0 overflow-hidden hover:shadow-md transition-shadow group">
      <div className="relative h-36 bg-gradient-to-br from-primary-100 to-indigo-100 flex items-center justify-center overflow-hidden">
        {photo ? (
          <img
            src={photo}
            alt={service.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          />
        ) : (
          <span className="text-3xl font-bold text-primary-500/60">
            {service.name?.charAt(0) || "S"}
          </span>
        )}
        {badge && (
          <span className="absolute top-2 left-2 bg-white/90 text-primary-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
            {badge}
          </span>
        )}
      </div>
      <div className="p-3">
        <h3 className="font-semibold text-gray-900 text-sm truncate">{service.name}</h3>
        <div className="flex items-center gap-1 text-xs text-gray-500 mt-1">
          <Star size={12} className="text-yellow-500 fill-yellow-500" />
          {Number(service.rating ?? 0).toFixed(1)}
          {service.reviewCount != null && <span>({service.reviewCount})</span>}
        </div>
        {price != null && (
          <p className="text-primary-600 font-bold text-sm mt-1">{formatCurrency(price)}</p>
        )}
      </div>
    </Link>
  );
}
