import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { serviceApi } from "../services/api";
import { SERVICE_TYPES, ADVANCED_CONFIG_LABELS } from "../lib/serviceTypes";
import { SERVICE_TYPE_LABELS } from "../types";
import type { ServiceSummary, VendorType, Photo } from "../types";
import { PageHeader, Spinner, Tabs, StatusBadge, Field } from "../components/ui";
import MediaUploader from "../components/MediaUploader";
import AmenitySelector from "../components/AmenitySelector";
import RoomTypesConfig from "../components/config/RoomTypesConfig";
import BanquetHallsConfig from "../components/config/BanquetHallsConfig";
import FoodMenusConfig from "../components/config/FoodMenusConfig";
import DecorationPackagesConfig from "../components/config/DecorationPackagesConfig";
import ServiceAnalytics from "../components/config/ServiceAnalytics";

export default function ServiceDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [service, setService] = useState<ServiceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("overview");

  // editable basics
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [amenities, setAmenities] = useState<string[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await serviceApi.get(id);
      const svc: ServiceSummary = res.data.data;
      setService(svc);
      setName(svc.name);
      setDescription(svc.description ?? "");
      setAmenities(
        Array.isArray(svc.amenities)
          ? svc.amenities.map((a: any) => a.name).filter(Boolean)
          : []
      );
      setPhotos(svc.media?.photos ?? []);
    } catch {
      toast.error("Failed to load service");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const meta = useMemo(
    () => (service ? SERVICE_TYPES[service.serviceType as VendorType] : null),
    [service]
  );

  const saveBasics = async () => {
    setSaving(true);
    try {
      await serviceApi.update(id, { name, description });
      await serviceApi.setAmenities(id, {
        amenities: amenities.map((a) => ({ name: a })),
      });
      toast.success("Service updated");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (status: string) => {
    try {
      await serviceApi.update(id, { status });
      toast.success(`Service ${status.toLowerCase()}`);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to change status");
    }
  };

  if (loading) return <Spinner />;
  if (!service)
    return (
      <div className="card text-center py-12">
        Service not found.{" "}
        <button className="text-primary-600" onClick={() => navigate("/services")}>
          Back to services
        </button>
      </div>
    );

  const advanced = (meta?.advancedConfigs ?? []).filter((c) => c !== "NONE");

  const tabs = [
    { key: "overview", label: "Overview" },
    { key: "media", label: "Media" },
    ...advanced.map((c) => ({ key: c, label: ADVANCED_CONFIG_LABELS[c] })),
    { key: "analytics", label: "Analytics" },
  ];

  return (
    <div>
      <PageHeader
        title={service.name}
        subtitle={`${
          SERVICE_TYPE_LABELS[service.serviceType as VendorType] ||
          service.serviceType
        }`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={service.status} />
            {service.status !== "ACTIVE" ? (
              <button
                className="btn-primary"
                onClick={() => changeStatus("ACTIVE")}
              >
                Activate
              </button>
            ) : (
              <button
                className="btn-secondary"
                onClick={() => changeStatus("INACTIVE")}
              >
                Deactivate
              </button>
            )}
            <button className="btn-secondary" onClick={() => navigate("/services")}>
              Back
            </button>
          </div>
        }
      />

      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <div className="card">
        {tab === "overview" && (
          <div className="space-y-5">
            <Field label="Service Name">
              <input
                className="input-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Description">
              <textarea
                className="input-field"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Amenities</p>
              <AmenitySelector
                suggestions={meta?.amenities ?? []}
                value={amenities}
                onChange={setAmenities}
              />
            </div>
            <button className="btn-primary" onClick={saveBasics} disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        )}

        {tab === "media" && (
          <MediaUploader serviceId={id} photos={photos} onChange={setPhotos} />
        )}

        {tab === "ROOM_TYPES" && <RoomTypesConfig serviceId={id} />}
        {tab === "BANQUET_HALLS" && <BanquetHallsConfig serviceId={id} />}
        {tab === "FOOD_MENUS" && <FoodMenusConfig serviceId={id} />}
        {tab === "DECORATION_PACKAGES" && (
          <DecorationPackagesConfig serviceId={id} />
        )}

        {tab === "analytics" && <ServiceAnalytics service={service} />}
      </div>
    </div>
  );
}
