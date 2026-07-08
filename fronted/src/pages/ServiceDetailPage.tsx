import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Star,
  Check,
  X,
  MapPin,
  CalendarCheck,
  Heart,
  Phone,
  MessageCircle,
  Package as PackageIcon,
  ShieldCheck,
  ChevronRight,
  ChevronDown,
  BedDouble,
  Users,
  Utensils,
  Sparkles,
  Scale,
  IndianRupee,
  Navigation,
} from "lucide-react";
import toast from "react-hot-toast";
import { servicesApi, searchApi } from "../services/api";
import { apiErrorMessage, formatCurrency } from "../utils/format";
import PhotoGallery from "../components/PhotoGallery";
import AvailabilityCalendar from "../components/AvailabilityCalendar";
import ReviewList from "../components/ReviewList";
import { wishlist } from "../utils/wishlist";
import { compare } from "../utils/compare";
import type { Review, Service, VendorPackageItem } from "../types";

const UNIT_LABEL: Record<string, string> = {
  PER_PLATE: "per plate",
  PER_NIGHT: "per night",
  PER_DAY: "per day",
  PER_EVENT: "per event",
  PER_PERSON: "per person",
  FIXED: "",
};

export default function ServiceDetailPage() {
  const { id } = useParams();
  const [service, setService] = useState<Service | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [similar, setSimilar] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [inCompare, setInCompare] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    window.scrollTo(0, 0);
    servicesApi
      .getById(id)
      .then((svc) => {
        setService(svc);
        if (svc.category?.id) {
          searchApi
            .services({ categoryId: svc.category.id, limit: 6 })
            .then((r) => setSimilar((r.results ?? []).filter((s) => s.id !== svc.id).slice(0, 4)))
            .catch(() => undefined);
        }
        return servicesApi.getReviews(id).catch(() => [] as Review[]);
      })
      .then((revs) => setReviews(revs ?? []))
      .catch((err) => setError(apiErrorMessage(err, "Service not found")))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setSaved(wishlist.has(id));
    return wishlist.subscribe(() => setSaved(wishlist.has(id)));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setInCompare(compare.has(id));
    return compare.subscribe(() => setInCompare(compare.has(id)));
  }, [id]);

  const pricingObj = useMemo(
    () => (service?.pricing && !Array.isArray(service.pricing) ? (service.pricing as Record<string, unknown>) : null),
    [service]
  );

  if (loading) return <div className="text-center py-16 text-gray-500">Loading...</div>;
  if (error || !service)
    return <div className="text-center py-16 text-gray-500">{error || "Service not found"}</div>;

  const amenities = service.amenities || [];
  const policies = (service.policies || {}) as Record<string, unknown>;
  const price = service.discountedPrice ?? service.basePrice;
  const packages = service.vendorPackages ?? [];
  const roomList = service.rooms ?? service.roomTypes ?? [];
  const foodMenus = service.foodMenus ?? [];
  const decorations = service.decorationPackages ?? [];
  const priceTiers = service.priceTiers ?? [];
  const unit = pricingObj?.unit ? String(pricingObj.unit) : "";
  const maxPrice = pricingObj?.maxPrice != null ? Number(pricingObj.maxPrice) : undefined;

  const toggleSave = () => {
    const photo = service.media?.photos?.[0]?.thumbnail || service.media?.photos?.[0]?.url;
    wishlist.toggle({
      id: service.id,
      kind: "service",
      name: service.name,
      price: price ?? null,
      rating: service.rating ?? null,
      city: service.vendor?.city ?? null,
      image: photo ?? null,
    });
  };

  const toggleCompare = () => {
    const photo = service.media?.photos?.[0]?.thumbnail || service.media?.photos?.[0]?.url;
    const added = compare.toggle({
      id: service.id,
      name: service.name,
      price: price ?? null,
      rating: service.rating ?? null,
      reviewCount: service.reviewCount ?? null,
      city: service.vendor?.city ?? null,
      image: photo ?? null,
      category: service.category?.name ?? null,
      featured: service.featured,
    });
    if (!added && !compare.has(service.id)) {
      toast.error("You can compare up to 3 items");
    } else if (added) {
      toast.success("Added to compare");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 pb-24 lg:pb-6">
      <Link to="/results" className="text-primary-600 hover:text-primary-800 text-sm mb-4 inline-block">
        &larr; Back to results
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-2">
        <div className="lg:col-span-2 space-y-6">
          <PhotoGallery
            photos={service.media?.photos}
            virtualTours={service.media?.virtualTours}
            name={service.name}
          />

          {/* Header */}
          <div className="card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  {service.featured && <span className="badge badge-warning">🔥 Featured</span>}
                  <span className="badge badge-info">{service.category?.name}</span>
                </div>
                <h1 className="text-2xl font-bold text-gray-900 mt-2">{service.name}</h1>
                <p className="text-gray-500 mt-1">
                  {service.vendor?.businessName}
                  {service.vendor?.city && (
                    <span className="inline-flex items-center gap-1 ml-2">
                      <MapPin size={14} /> {service.vendor.city}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0">
                <button
                  onClick={toggleSave}
                  className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50"
                  aria-label="Save"
                >
                  <Heart size={17} className={saved ? "text-rose-500 fill-rose-500" : "text-gray-400"} />
                </button>
                <div className="inline-flex items-center gap-1 text-lg font-bold text-yellow-500">
                  <Star size={18} className="fill-yellow-500" />
                  {Number(service.rating ?? 0).toFixed(1)}
                </div>
                <p className="text-xs text-gray-500">{service.reviewCount ?? reviews.length} reviews</p>
              </div>
            </div>
            {service.description && <p className="text-gray-600 mt-4">{service.description}</p>}
          </div>

          {/* Pricing details (per-plate / hall rent / package tiers) */}
          {(priceTiers.length > 0 || price != null) && (
            <div className="card">
              <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <IndianRupee size={18} /> Pricing
              </h2>
              <div className="divide-y divide-gray-100">
                {price != null && (
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-sm text-gray-700">Starting price</span>
                    <span className="text-sm font-semibold text-gray-900">
                      {formatCurrency(price)}
                      {unit && <span className="text-xs font-normal text-gray-400"> {unit}</span>}
                    </span>
                  </div>
                )}
                {priceTiers.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2.5">
                    <span className="text-sm text-gray-700">{t.name}</span>
                    <span className="text-sm font-semibold text-gray-900">{formatCurrency(t.price)}</span>
                  </div>
                ))}
              </div>
              <Link
                to={`/book/${service.id}`}
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-800"
              >
                View dynamic price breakdown <ChevronRight size={15} />
              </Link>
            </div>
          )}

          {/* Room types (hotels) */}
          {roomList.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <BedDouble size={18} /> Room Types ({roomList.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {roomList.map((r) => (
                  <Link
                    key={r.id}
                    to={`/services/${service.id}/rooms/${r.id}`}
                    className="border border-gray-200 rounded-xl p-4 hover:border-primary-300 hover:shadow-sm transition-all block"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-gray-900">{r.name}</h3>
                      {r.capacity != null && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-gray-600 bg-gray-100 rounded-full px-2 py-0.5">
                          <Users size={11} /> {r.capacity}
                        </span>
                      )}
                    </div>
                    {r.description && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{r.description}</p>}
                    <div className="flex items-center justify-between mt-3">
                      <p className="text-primary-600 font-bold">
                        {formatCurrency(r.price)}
                        <span className="text-xs font-normal text-gray-400"> /night</span>
                      </p>
                      <span className="text-sm text-primary-600 font-medium inline-flex items-center gap-0.5">
                        Select <ChevronRight size={14} />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Packages */}
          {packages.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <PackageIcon size={18} /> Packages ({packages.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {packages.map((p) => (
                  <PackageCard key={p.id} pkg={p} serviceId={service.id} />
                ))}
              </div>
            </div>
          )}

          {/* Food Menu */}
          {foodMenus.length > 0 && <FoodMenuSection menus={foodMenus} />}

          {/* Decoration Options */}
          {decorations.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Sparkles size={18} /> Decoration Options
              </h2>
              <div className="space-y-3">
                {decorations.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-3 border border-gray-200 rounded-xl px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-gray-900">{d.name}</p>
                        {d.tier && <span className="badge badge-info shrink-0">{d.tier}</span>}
                      </div>
                      {d.description && <p className="text-xs text-gray-500 mt-0.5">{d.description}</p>}
                    </div>
                    <span className="text-primary-600 font-bold whitespace-nowrap">{formatCurrency(d.price)}</span>
                  </div>
                ))}
              </div>
              <Link
                to={`/book/${service.id}`}
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-800"
              >
                Customize decoration in booking <ChevronRight size={15} />
              </Link>
            </div>
          )}

          {/* Amenities */}
          {amenities.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Amenities & Features</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {amenities.map((a, i) => (
                  <div key={a.id || i} className="flex items-center gap-2 text-sm text-gray-700">
                    {a.available === false ? (
                      <X size={16} className="text-gray-300" />
                    ) : (
                      <Check size={16} className="text-green-500" />
                    )}
                    <span className={a.available === false ? "text-gray-400 line-through" : ""}>{a.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Policies */}
          {Object.keys(policies).length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Policies</h2>
              <dl className="space-y-2">
                {Object.entries(policies).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-4 text-sm">
                    <dt className="text-gray-500 capitalize shrink-0">{key.replace(/([A-Z])/g, " $1")}</dt>
                    <dd className="text-gray-800 text-right">{String(value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {/* Reviews */}
          <div className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Reviews ({reviews.length})</h2>
            <ReviewList reviews={reviews} />
          </div>

          {/* Location */}
          <div className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <MapPin size={18} /> Location
            </h2>
            {service.vendor?.city && (
              <p className="text-sm text-gray-600 mb-3">
                {service.vendor.businessName}
                {service.vendor.city ? `, ${service.vendor.city}` : ""}
              </p>
            )}
            <div className="rounded-xl overflow-hidden border border-gray-200">
              <iframe
                title="Location map"
                className="w-full h-56 border-0"
                loading="lazy"
                src="https://www.openstreetmap.org/export/embed.html?bbox=68,8,97,37&layer=mapnik"
              />
            </div>
            <div className="grid grid-cols-3 gap-3 mt-3">
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${service.vendor?.businessName ?? service.name} ${service.vendor?.city ?? ""}`.trim()
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary inline-flex items-center justify-center gap-1.5 text-sm"
              >
                <Navigation size={15} /> Directions
              </a>
              <button
                onClick={() => toast("Vendor contact will be shared after booking")}
                className="btn-secondary inline-flex items-center justify-center gap-1.5 text-sm"
              >
                <Phone size={15} /> Call
              </button>
              <button
                onClick={() => toast("Chat with the vendor is opening soon")}
                className="btn-secondary inline-flex items-center justify-center gap-1.5 text-sm"
              >
                <MessageCircle size={15} /> Chat
              </button>
            </div>
          </div>

          {/* Similar */}
          {similar.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Similar Options</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {similar.map((s) => {
                  const photo = s.media?.photos?.[0]?.thumbnail || s.media?.photos?.[0]?.url;
                  return (
                    <Link key={s.id} to={`/services/${s.id}`} className="group">
                      <div className="h-24 rounded-xl bg-gradient-to-br from-primary-100 to-indigo-100 overflow-hidden flex items-center justify-center">
                        {photo ? (
                          <img src={photo} alt={s.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        ) : (
                          <span className="text-2xl font-bold text-primary-500/60">{s.name.charAt(0)}</span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-gray-800 mt-1 truncate">{s.name}</p>
                      {s.basePrice != null && (
                        <p className="text-xs text-primary-600 font-semibold">{formatCurrency(s.basePrice)}</p>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="card lg:sticky lg:top-20">
            {price != null && (
              <div className="mb-4">
                <p className="text-sm text-gray-500">Starting from</p>
                <p className="text-2xl font-bold text-primary-600">
                  {formatCurrency(price)}
                  {unit && <span className="text-sm font-normal text-gray-400"> {unit}</span>}
                </p>
                {maxPrice != null && maxPrice > Number(price) && (
                  <p className="text-xs text-gray-400">up to {formatCurrency(maxPrice)}</p>
                )}
              </div>
            )}
            <div className="space-y-3">
              <Link to={`/book/${service.id}`} className="btn-primary w-full text-center block">
                Book Now
              </Link>
              <Link to={`/quote/${service.id}`} className="btn-outline w-full text-center block">
                Request Quote
              </Link>
              <Link
                to={`/site-visit/${service.id}`}
                className="btn-secondary w-full text-center block inline-flex items-center justify-center gap-1.5"
              >
                <CalendarCheck size={16} /> Schedule Site Visit
              </Link>
              <button
                onClick={toggleCompare}
                className={`w-full text-center inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 font-semibold border-2 transition-all ${
                  inCompare
                    ? "border-primary-500 bg-primary-50 text-primary-600"
                    : "border-gray-200 text-gray-700 hover:bg-gray-50"
                }`}
              >
                <Scale size={16} /> {inCompare ? "Added to Compare" : "Compare"}
              </button>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  onClick={() => toast("Chat with the vendor is opening soon")}
                  className="border border-gray-200 rounded-lg py-2 text-sm inline-flex items-center justify-center gap-1.5 hover:bg-gray-50"
                >
                  <MessageCircle size={15} /> Chat
                </button>
                <button
                  onClick={() => toast("Vendor contact will be shared after booking")}
                  className="border border-gray-200 rounded-lg py-2 text-sm inline-flex items-center justify-center gap-1.5 hover:bg-gray-50"
                >
                  <Phone size={15} /> Call
                </button>
              </div>
            </div>
            <p className="text-[11px] text-gray-400 mt-3 flex items-center gap-1.5">
              <ShieldCheck size={13} /> Payment held in escrow until service is delivered
            </p>
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Availability</h3>
            <AvailabilityCalendar serviceId={service.id} />
          </div>
        </div>
      </div>

      {/* Sticky bottom action bar (mobile) */}
      <div className="lg:hidden fixed bottom-16 inset-x-0 z-40 bg-white border-t border-gray-200 px-4 py-2.5 flex items-center gap-3">
        <div className="shrink-0">
          <p className="text-[11px] text-gray-500 leading-none">From</p>
          <p className="text-lg font-bold text-primary-600 leading-tight">
            {price != null ? formatCurrency(price) : "—"}
          </p>
        </div>
        <Link to={`/book/${service.id}`} className="btn-primary flex-1 text-center">
          Book Now
        </Link>
        <Link to={`/quote/${service.id}`} className="btn-outline px-4 text-center">
          Quote
        </Link>
        <button
          onClick={toggleCompare}
          aria-label={inCompare ? "Remove from compare" : "Add to compare"}
          className={`w-11 h-11 shrink-0 rounded-xl border-2 flex items-center justify-center ${
            inCompare ? "border-primary-500 bg-primary-50 text-primary-600" : "border-gray-200 text-gray-600"
          }`}
        >
          <Scale size={18} />
        </button>
      </div>
    </div>
  );
}

function PackageCard({ pkg, serviceId }: { pkg: VendorPackageItem; serviceId: string }) {
  const [open, setOpen] = useState(false);
  const inclusions = pkg.inclusions ?? [];
  const shown = open ? inclusions : inclusions.slice(0, 4);
  return (
    <div className="border border-gray-200 rounded-xl p-4 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-900">{pkg.name}</h3>
        {pkg.tier && <span className="badge badge-info shrink-0">{pkg.tier}</span>}
      </div>
      <p className="text-primary-600 font-bold text-lg mt-1">
        {formatCurrency(Number(pkg.price))}
        {pkg.priceUnit && pkg.priceUnit !== "FIXED" && (
          <span className="text-xs font-normal text-gray-400"> {UNIT_LABEL[pkg.priceUnit] ?? ""}</span>
        )}
      </p>
      {pkg.description && <p className="text-xs text-gray-500 mt-1">{pkg.description}</p>}

      {inclusions.length > 0 && (
        <ul className="mt-3 space-y-1.5 flex-1">
          {shown.map((inc, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-gray-600">
              <Check size={14} className="text-green-500 mt-0.5 shrink-0" />
              <span>
                <span className="font-medium text-gray-700">{inc.item}</span>
                {inc.detail ? `: ${inc.detail}` : ""}
              </span>
            </li>
          ))}
          {inclusions.length > 4 && (
            <li>
              <button onClick={() => setOpen((o) => !o)} className="text-xs text-primary-600 inline-flex items-center gap-0.5">
                {open ? "Show less" : `+${inclusions.length - 4} more`} <ChevronRight size={12} />
              </button>
            </li>
          )}
        </ul>
      )}

      <Link
        to={`/book/${serviceId}?package=${encodeURIComponent(pkg.id)}`}
        className="btn-primary text-center text-sm mt-3"
      >
        Select Package
      </Link>
    </div>
  );
}

function FoodMenuSection({ menus }: { menus: NonNullable<Service["foodMenus"]> }) {
  const [open, setOpen] = useState(false);
  const shown = open ? menus : menus.slice(0, 2);
  return (
    <div className="card">
      <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <Utensils size={18} /> Food Menu
      </h2>
      <div className="space-y-3">
        {shown.map((m) => (
          <div key={m.id} className="flex items-center justify-between gap-3 border border-gray-200 rounded-xl px-4 py-3">
            <div>
              <p className="font-medium text-gray-900">{m.name}</p>
              {m.type && <p className="text-xs text-gray-500 mt-0.5">{m.type}</p>}
              {m.minimumOrder != null && (
                <p className="text-[11px] text-gray-400 mt-0.5">Min order: {m.minimumOrder} plates</p>
              )}
            </div>
            <span className="text-primary-600 font-bold whitespace-nowrap">
              {formatCurrency(m.perPlatePrice)}
              <span className="text-xs font-normal text-gray-400"> /plate</span>
            </span>
          </div>
        ))}
      </div>
      {menus.length > 2 && (
        <button
          onClick={() => setOpen((o) => !o)}
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-800"
        >
          {open ? "Show less" : "View Full Menu"}{" "}
          <ChevronDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    </div>
  );
}
