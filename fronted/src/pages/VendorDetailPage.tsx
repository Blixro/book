import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Star, MapPin, CalendarCheck, ShieldCheck, Clock } from "lucide-react";
import { vendorsApi } from "../services/api";
import { formatCurrency } from "../utils/format";
import ReviewList from "../components/ReviewList";
import type { Review, Service, Vendor } from "../types";

export default function VendorDetailPage() {
  const { id } = useParams();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    vendorsApi
      .getById(id)
      .then((v) => {
        setVendor(v);
        if (v.reviews) setReviews(v.reviews);
        return vendorsApi.getReviews(id).catch(() => v.reviews ?? []);
      })
      .then((revs) => setReviews(revs ?? []))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="text-center py-16 text-gray-500">Loading...</div>;
  if (!vendor) return <div className="text-center py-16 text-gray-500">Vendor not found</div>;

  const services: Service[] = vendor.services ?? [];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <Link to="/search" className="text-primary-600 hover:text-primary-800 text-sm mb-4 inline-block">
        &larr; Back to search
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-4">
        <div className="lg:col-span-2 space-y-6">
          <div className="card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">{vendor.businessName}</h1>
                <p className="text-gray-500 mt-1 inline-flex items-center gap-1">
                  <MapPin size={14} />
                  {vendor.city}
                  {vendor.state ? `, ${vendor.state}` : ""}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="inline-flex items-center gap-1 text-2xl font-bold text-yellow-500">
                  <Star size={20} className="fill-yellow-500" />
                  {Number(vendor.rating ?? 0).toFixed(1)}
                </div>
                <p className="text-sm text-gray-500">{vendor.reviewCount ?? reviews.length} reviews</p>
              </div>
            </div>
            {vendor.description && <p className="text-gray-600 mt-4">{vendor.description}</p>}
            <div className="flex flex-wrap items-center gap-4 mt-4 text-sm text-gray-600">
              {(vendor.totalBookings ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1">
                  <CalendarCheck size={15} /> {vendor.totalBookings} bookings completed
                </span>
              )}
              {(vendor.trustScore ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck size={15} /> Trust Score: {vendor.trustScore}/100
                </span>
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Services &amp; Pricing</h2>
            {services.length > 0 ? (
              <div className="space-y-4">
                {services.map((svc) => (
                  <Link
                    to={`/services/${svc.id}`}
                    key={svc.id}
                    className="block border border-gray-200 rounded-lg p-4 hover:border-primary-300 transition-colors"
                  >
                    <div className="flex justify-between items-start gap-3">
                      <div>
                        <h3 className="font-semibold text-gray-900">{svc.name}</h3>
                        <p className="text-sm text-gray-500">{svc.category?.name}</p>
                      </div>
                      <div className="text-right shrink-0">
                        {svc.basePrice != null && (
                          <p className="text-lg font-bold text-primary-600">
                            {formatCurrency(svc.discountedPrice ?? svc.basePrice)}
                          </p>
                        )}
                        {svc.discountedPrice != null &&
                          svc.basePrice != null &&
                          svc.discountedPrice < svc.basePrice && (
                            <p className="text-sm text-gray-400 line-through">
                              {formatCurrency(svc.basePrice)}
                            </p>
                          )}
                      </div>
                    </div>
                    {svc.description && <p className="text-sm text-gray-600 mt-2">{svc.description}</p>}
                    {svc.capacity && (
                      <p className="text-xs text-gray-400 mt-1">Capacity: {svc.capacity} guests</p>
                    )}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-gray-500">No services listed yet</p>
            )}
          </div>

          <div className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Reviews ({reviews.length})</h2>
            <ReviewList reviews={reviews} />
          </div>
        </div>

        <div className="space-y-6">
          <div className="card sticky top-24">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
            <div className="space-y-3">
              {services[0] ? (
                <>
                  <Link to={`/book/${services[0].id}`} className="btn-primary w-full text-center block">
                    Book Now
                  </Link>
                  <Link to={`/quote/${services[0].id}`} className="btn-outline w-full text-center block">
                    Request Quote
                  </Link>
                  <Link
                    to={`/site-visit/${services[0].id}`}
                    className="btn-secondary w-full text-center block inline-flex items-center justify-center gap-1.5"
                  >
                    <Clock size={16} /> Schedule Site Visit
                  </Link>
                </>
              ) : (
                <p className="text-sm text-gray-500">Select a service above to book or request a quote.</p>
              )}
            </div>
          </div>

          {vendor.branches && vendor.branches.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Branches</h3>
              {vendor.branches.map((b) => (
                <div key={b.id} className="mb-2 pb-2 border-b border-gray-100 last:border-0">
                  <p className="text-sm font-medium">{b.name}</p>
                  {b.address && <p className="text-xs text-gray-500">{b.address}</p>}
                  {b.phone && <p className="text-xs text-gray-500">{b.phone}</p>}
                </div>
              ))}
            </div>
          )}

          {vendor.documents && vendor.documents.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Verification</h3>
              {vendor.documents.map((d) => (
                <div key={d.type} className="flex items-center gap-2 text-sm mb-1">
                  <span>{d.isVerified ? "✅" : "⏳"}</span>
                  <span className="text-gray-600">{d.type}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
