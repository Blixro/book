import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { serviceApi, vendorApi } from "../services/api";
import { SERVICE_STATUSES } from "../lib/serviceTypes";
import { SERVICE_TYPE_LABELS } from "../types";
import type { ServiceSummary, VendorType } from "../types";
import {
  PageHeader,
  Spinner,
  StatusBadge,
  EmptyState,
  SelectFilter,
} from "../components/ui";

export default function ServicesPage() {
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const profile = await vendorApi.getProfile();
      const vendorId = profile.data.data.id;
      const res = await serviceApi.list({ vendorId, limit: 100 });
      setServices(res.data.data.services ?? []);
    } catch {
      toast.error("Failed to load services");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = async (svc: ServiceSummary) => {
    const next = svc.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await serviceApi.update(svc.id, { status: next });
      toast.success(`Service ${next.toLowerCase()}`);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  };

  const filtered = statusFilter
    ? services.filter((s) => s.status === statusFilter)
    : services;

  return (
    <div>
      <PageHeader
        title="My Services"
        subtitle="Create and manage your service listings"
        actions={
          <Link to="/services/new" className="btn-primary">
            + New Service
          </Link>
        }
      />

      <div className="flex items-center gap-3 mb-4">
        <span className="text-sm text-gray-500">Status</span>
        <SelectFilter
          value={statusFilter}
          onChange={setStatusFilter}
          options={SERVICE_STATUSES}
        />
      </div>

      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            title="No services yet"
            description="Create your first listing with the guided wizard."
            icon="🛎️"
            action={
              <Link to="/services/new" className="btn-primary">
                Create a service
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((s) => {
            const cover = s.media?.photos?.[0];
            return (
              <div key={s.id} className="card p-0 overflow-hidden flex flex-col">
                <div className="h-36 bg-gray-100 flex items-center justify-center">
                  {cover ? (
                    <img
                      src={cover.thumbnail || cover.url}
                      alt={s.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-4xl">
                      {SERVICE_TYPE_LABELS[s.serviceType as VendorType]
                        ? "🛎️"
                        : "🛎️"}
                    </span>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-gray-900">{s.name}</h3>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {SERVICE_TYPE_LABELS[s.serviceType as VendorType] ||
                      s.serviceType}
                  </p>
                  {s.description && (
                    <p className="text-sm text-gray-600 mt-2 line-clamp-2">
                      {s.description}
                    </p>
                  )}
                  <div className="flex items-center gap-3 mt-3 text-xs text-gray-500">
                    {s.featured && <span>⭐ Featured</span>}
                    <span>{s.reviewCount ?? 0} reviews</span>
                  </div>
                  <div className="flex gap-2 mt-4 pt-3 border-t border-gray-100">
                    <button
                      className="btn-secondary flex-1 text-sm"
                      onClick={() => navigate(`/services/${s.id}`)}
                    >
                      Manage
                    </button>
                    <button
                      className="btn-secondary text-sm"
                      onClick={() => toggleStatus(s)}
                    >
                      {s.status === "ACTIVE" ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
