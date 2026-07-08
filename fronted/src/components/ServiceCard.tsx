import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Star, MapPin, Award, Heart, Scale, Users, Check } from "lucide-react";
import { formatCurrency } from "../utils/format";
import { wishlist } from "../utils/wishlist";
import { compare } from "../utils/compare";
import type { Service } from "../types";

const mainPhoto = (service: Service): string | undefined => {
  const photos = service.media?.photos;
  if (!photos || photos.length === 0) return undefined;
  const main = photos.find((p) => p.category === "MAIN") || photos[0];
  return main.thumbnail || main.url;
};

const SERVICE_TYPE_LABEL: Record<string, string> = {
  HOTEL: "Hotel / Rooms",
  BANQUET_HALL: "Banquet Hall",
  SALON: "Salon / Makeup",
  TENT_HOUSE: "Tent House",
  PHOTOGRAPHY: "Photography",
  CATERING: "Catering",
  DJ_MUSIC: "DJ / Music",
};

/** Up to `n` available amenity names for the quick feature chips. */
const topAmenities = (service: Service, n = 3): string[] =>
  (service.amenities || [])
    .filter((a) => a.available !== false)
    .slice(0, n)
    .map((a) => a.name);

export default function ServiceCard({ service, view = "grid" }: { service: Service; view?: "grid" | "list" }) {
  const photo = mainPhoto(service);
  const price = service.discountedPrice ?? service.basePrice;
  const city = service.vendor?.city;

  if (view === "list") {
    return (
      <Link to={`/services/${service.id}`} className="card hover:shadow-md transition-shadow flex gap-4">
        <Thumb photo={photo} name={service.name} className="w-40 h-28 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold text-gray-900 truncate">{service.name}</h3>
              <p className="text-sm text-gray-500 truncate">{service.vendor?.businessName}</p>
            </div>
            {service.featured && <FeaturedBadge />}
          </div>
          <Meta service={service} city={city} />
          <Features service={service} />
          {service.description && (
            <p className="text-sm text-gray-600 mt-2 line-clamp-2">{service.description}</p>
          )}
          {price != null && (
            <div className="mt-2 flex items-end justify-between gap-2">
              <p className="text-lg font-bold text-primary-600">
                {formatCurrency(price)} <span className="text-xs font-normal text-gray-400">onwards</span>
              </p>
              <span className="btn-primary !py-1.5 !px-4 text-sm">Book</span>
            </div>
          )}
        </div>
      </Link>
    );
  }

  return (
    <Link to={`/services/${service.id}`} className="card !p-0 overflow-hidden hover:shadow-md transition-shadow">
      <div className="relative">
        <Thumb photo={photo} name={service.name} className="w-full h-44" rounded={false} />
        {service.featured && (
          <span className="absolute top-2 left-2">
            <FeaturedBadge />
          </span>
        )}
        <SaveButton service={service} photo={photo} price={price} city={city} />
        <CompareButton service={service} photo={photo} price={price} city={city} />
      </div>
      <div className="p-4">
        <h3 className="font-semibold text-gray-900 truncate">{service.name}</h3>
        <p className="text-sm text-gray-500 truncate">{service.vendor?.businessName}</p>
        <Meta service={service} city={city} />
        <Features service={service} />
        {price != null && (
          <div className="mt-2 flex items-end justify-between gap-2">
            <p className="text-lg font-bold text-primary-600">
              {formatCurrency(price)} <span className="text-xs font-normal text-gray-400">onwards</span>
            </p>
            <span className="btn-primary !py-1.5 !px-4 text-sm">Book</span>
          </div>
        )}
      </div>
    </Link>
  );
}

function Features({ service }: { service: Service }) {
  const typeLabel = service.serviceType ? SERVICE_TYPE_LABEL[service.serviceType] : undefined;
  const amenities = topAmenities(service);
  if (!service.capacity && !typeLabel && amenities.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-2">
      {service.capacity ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-600 bg-gray-100 rounded-full px-2 py-0.5">
          <Users size={11} /> {service.capacity}
        </span>
      ) : null}
      {typeLabel && (
        <span className="text-[11px] font-medium text-primary-600 bg-primary-50 rounded-full px-2 py-0.5">
          {typeLabel}
        </span>
      )}
      {amenities.map((a) => (
        <span
          key={a}
          className="inline-flex items-center gap-1 text-[11px] text-gray-600 bg-gray-100 rounded-full px-2 py-0.5"
        >
          <Check size={10} className="text-emerald-500" /> {a}
        </span>
      ))}
    </div>
  );
}

function Meta({ service, city }: { service: Service; city?: string }) {
  return (
    <div className="flex items-center gap-3 mt-2 text-sm text-gray-500">
      <span className="inline-flex items-center gap-1">
        <Star size={14} className="text-yellow-500 fill-yellow-500" />
        {Number(service.rating ?? 0).toFixed(1)}
        {service.reviewCount != null && <span className="text-gray-400">({service.reviewCount})</span>}
      </span>
      {city && (
        <span className="inline-flex items-center gap-1 truncate">
          <MapPin size={14} /> {city}
        </span>
      )}
    </div>
  );
}

function FeaturedBadge() {
  return (
    <span className="badge badge-warning inline-flex items-center gap-1">
      <Award size={12} /> Featured
    </span>
  );
}

function SaveButton({
  service,
  photo,
  price,
  city,
}: {
  service: Service;
  photo?: string;
  price?: number | null;
  city?: string;
}) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setSaved(wishlist.has(service.id));
    return wishlist.subscribe(() => setSaved(wishlist.has(service.id)));
  }, [service.id]);

  return (
    <button
      type="button"
      aria-label={saved ? "Remove from saved" : "Save"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        wishlist.toggle({
          id: service.id,
          kind: "service",
          name: service.name,
          price: price ?? null,
          rating: service.rating ?? null,
          city: city ?? null,
          image: photo ?? null,
        });
      }}
      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow hover:bg-white"
    >
      <Heart size={16} className={saved ? "text-rose-500 fill-rose-500" : "text-gray-500"} />
    </button>
  );
}

function CompareButton({
  service,
  photo,
  price,
  city,
}: {
  service: Service;
  photo?: string;
  price?: number | null;
  city?: string;
}) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(compare.has(service.id));
    return compare.subscribe(() => setOn(compare.has(service.id)));
  }, [service.id]);

  return (
    <button
      type="button"
      aria-label={on ? "Remove from compare" : "Add to compare"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const added = compare.toggle({
          id: service.id,
          name: service.name,
          price: price ?? null,
          rating: service.rating ?? null,
          reviewCount: service.reviewCount ?? null,
          city: city ?? null,
          image: photo ?? null,
          category: service.category?.name ?? null,
          featured: service.featured,
        });
        if (!added && !compare.has(service.id)) {
          toast.error("You can compare up to 3 items");
        }
      }}
      className="absolute top-12 right-2 w-8 h-8 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow hover:bg-white"
    >
      <Scale size={15} className={on ? "text-primary-600" : "text-gray-500"} />
    </button>
  );
}

function Thumb({
  photo,
  name,
  className,
  rounded = true,
}: {
  photo?: string;
  name: string;
  className: string;
  rounded?: boolean;
}) {
  if (photo) {
    return (
      <img
        src={photo}
        alt={name}
        className={`${className} object-cover ${rounded ? "rounded-lg" : ""}`}
        loading="lazy"
      />
    );
  }
  return (
    <div
      className={`${className} ${rounded ? "rounded-lg" : ""} bg-gradient-to-br from-primary-100 to-primary-200 flex items-center justify-center text-primary-600 font-bold text-2xl`}
    >
      {name.charAt(0)}
    </div>
  );
}
