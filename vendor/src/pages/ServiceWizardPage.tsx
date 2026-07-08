import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { serviceApi, categoryApi, vendorApi } from "../services/api";
import { SERVICE_TYPES, SERVICE_TYPE_LIST } from "../lib/serviceTypes";
import type { VendorType } from "../types";
import { PageHeader, Field, Spinner } from "../components/ui";
import AmenitySelector from "../components/AmenitySelector";

interface Category {
  id: string;
  name: string;
}

const STEPS = ["Service Type", "Basics", "Amenities", "Pricing", "Review"];

export default function ServiceWizardPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allowedTypes, setAllowedTypes] = useState<VendorType[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [serviceType, setServiceType] = useState<VendorType | "">("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amenities, setAmenities] = useState<string[]>([]);
  const [pricingModel, setPricingModel] = useState("FIXED");
  const [basePrice, setBasePrice] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [cats, profile] = await Promise.all([
          categoryApi.list(false),
          vendorApi.getProfile(),
        ]);
        setCategories(cats.data.data ?? []);
        // A vendor may only create services for the business types enabled on
        // their account.
        setAllowedTypes(profile.data.data.businessTypes ?? []);
      } catch {
        toast.error("Failed to load wizard data");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const meta = serviceType ? SERVICE_TYPES[serviceType] : null;

  const next = () => {
    if (step === 0 && !serviceType) {
      toast.error("Select a service type");
      return;
    }
    if (step === 1 && (!name || !categoryId)) {
      toast.error("Service name and category are required");
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };
  const back = () => setStep((s) => Math.max(s - 1, 0));

  const create = async () => {
    setSaving(true);
    try {
      const res = await serviceApi.create({
        serviceType,
        name,
        description: description || undefined,
        categoryId,
        amenities: amenities.map((a) => ({ name: a })),
        pricing: {
          pricingModel,
          basePrice: basePrice ? Number(basePrice) : 0,
          currency: "INR",
        },
        availability: { mode: "CALENDAR" },
      });
      toast.success("Service created as draft");
      navigate(`/services/${res.data.data.id}`);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create service");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;

  const selectableTypes =
    allowedTypes.length > 0
      ? SERVICE_TYPE_LIST.filter((s) => allowedTypes.includes(s.type))
      : SERVICE_TYPE_LIST;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Create Service"
        subtitle="Guided setup for your listing"
        actions={
          <button className="btn-secondary" onClick={() => navigate("/services")}>
            Cancel
          </button>
        }
      />

      {/* Steps */}
      <div className="flex items-center justify-between mb-8">
        {STEPS.map((label, i) => (
          <div key={label} className="flex-1 flex items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                i <= step
                  ? "bg-primary-500 text-white"
                  : "bg-gray-200 text-gray-500"
              }`}
            >
              {i + 1}
            </div>
            <span
              className={`ml-2 text-xs hidden sm:inline ${
                i <= step ? "text-gray-900 font-medium" : "text-gray-400"
              }`}
            >
              {label}
            </span>
            {i < STEPS.length - 1 && (
              <div className="flex-1 h-0.5 bg-gray-200 mx-2" />
            )}
          </div>
        ))}
      </div>

      <div className="card">
        {step === 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {selectableTypes.map((s) => (
              <button
                key={s.type}
                type="button"
                onClick={() => setServiceType(s.type)}
                className={`p-4 rounded-xl border text-left transition-colors ${
                  serviceType === s.type
                    ? "border-primary-500 bg-primary-50"
                    : "border-gray-200 hover:border-primary-300"
                }`}
              >
                <div className="text-2xl">{s.icon}</div>
                <p className="font-medium text-gray-900 mt-1">{s.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{s.blurb}</p>
              </button>
            ))}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <Field label="Service Name" required>
              <input
                className="input-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`e.g. ${meta?.label} package`}
              />
            </Field>
            <Field label="Category" required>
              <select
                className="input-field"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Select a category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Description">
              <textarea
                className="input-field"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what makes your service stand out"
              />
            </Field>
          </div>
        )}

        {step === 2 && meta && (
          <AmenitySelector
            suggestions={meta.amenities}
            value={amenities}
            onChange={setAmenities}
          />
        )}

        {step === 3 && (
          <div className="space-y-4">
            <Field label="Pricing Model">
              <select
                className="input-field"
                value={pricingModel}
                onChange={(e) => setPricingModel(e.target.value)}
              >
                <option value="FIXED">Fixed price</option>
                <option value="PER_PLATE">Per plate</option>
                <option value="PER_HOUR">Per hour</option>
                <option value="PER_DAY">Per day</option>
                <option value="PACKAGE">Package</option>
                <option value="QUOTE">Quote based</option>
              </select>
            </Field>
            <Field
              label="Base / Starting Price (₹)"
              hint="Detailed per-room / per-hall pricing is configured after creation."
            >
              <input
                type="number"
                className="input-field"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
              />
            </Field>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 text-sm">
            <Row label="Type" value={meta?.label ?? "—"} />
            <Row label="Name" value={name} />
            <Row
              label="Category"
              value={categories.find((c) => c.id === categoryId)?.name ?? "—"}
            />
            <Row label="Amenities" value={`${amenities.length} selected`} />
            <Row
              label="Pricing"
              value={`${pricingModel}${
                basePrice ? ` · ₹${basePrice}` : ""
              }`}
            />
            <p className="text-gray-500 pt-2">
              The service is created as a <strong>draft</strong>. Add photos and
              advanced configuration next, then activate it.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between mt-8">
          {step > 0 ? (
            <button className="btn-secondary" onClick={back}>
              Back
            </button>
          ) : (
            <span />
          )}
          {step < STEPS.length - 1 ? (
            <button className="btn-primary" onClick={next}>
              Continue
            </button>
          ) : (
            <button className="btn-primary" onClick={create} disabled={saving}>
              {saving ? "Creating..." : "Create service"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-gray-100 pb-2">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium text-gray-900">{value}</span>
    </div>
  );
}
